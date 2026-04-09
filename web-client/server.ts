import { existsSync } from 'fs'
import { join } from 'path'
import hljs from 'highlight.js/lib/common'
import { Marked, Renderer } from 'marked'

const PORT = Number(process.env.CLAUDE_CODE_WEB_PORT || 4317)
const ROOT_DIR = process.cwd()
const WEB_DIR = join(ROOT_DIR, 'web-client')

type NormalizedStreamEvent =
  | { type: 'session'; sessionId: string; model?: string; baseUrl?: string }
  | { type: 'delta'; text: string }
  | { type: 'result'; sessionId: string; output: string; raw?: unknown }
  | { type: 'error'; error: string }

function json(data: unknown, init?: ResponseInit): Response {
  return Response.json(data, init)
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    return (await request.json()) as Record<string, unknown>
  } catch {
    return {}
  }
}

function getClientConfig() {
  return {
    model: process.env.ANTHROPIC_MODEL || 'gpt-5.4',
    baseUrl: process.env.OPENAI_BASE_URL || 'https://api.codexzh.com/v1',
    workspace: ROOT_DIR,
  }
}

const renderer = new Renderer()

renderer.code = ({ text, lang }) => {
  const language = lang && hljs.getLanguage(lang) ? lang : 'plaintext'
  const highlighted =
    language === 'plaintext'
      ? escapeHtml(text)
      : hljs.highlight(text, { language }).value

  return `<pre><code class="hljs language-${language}">${highlighted}</code></pre>`
}

renderer.html = ({ text }) => {
  return `<pre class="raw-html-block">${escapeHtml(text)}</pre>`
}

renderer.link = ({ href, title, tokens }) => {
  const label = markedInstance.parser.parseInline(tokens)
  const safeHref = escapeHtml(href)
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
  return `<a href="${safeHref}" target="_blank" rel="noreferrer"${titleAttr}>${label}</a>`
}

const markedInstance = new Marked({
  gfm: true,
  breaks: true,
  renderer,
})

function renderMarkdown(text: string): string {
  return markedInstance.parse(text) as string
}

function buildCliArgs(prompt: string, sessionId?: string) {
  const args = [join(ROOT_DIR, 'run-codexzh.sh')]

  if (sessionId) {
    args.push('--resume', sessionId)
  }

  args.push(
    '-p',
    prompt,
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
  )

  return args
}

function normalizeCliLine(line: string): NormalizedStreamEvent | null {
  if (!line.trim()) return null

  let parsed: any
  try {
    parsed = JSON.parse(line)
  } catch {
    return null
  }

  if (parsed?.type === 'system' && parsed?.subtype === 'init') {
    return {
      type: 'session',
      sessionId: parsed.session_id,
      model: parsed.model,
      baseUrl: process.env.OPENAI_BASE_URL || 'https://api.codexzh.com/v1',
    }
  }

  if (
    parsed?.type === 'stream_event' &&
    parsed?.event?.type === 'content_block_delta' &&
    parsed?.event?.delta?.type === 'text_delta'
  ) {
    return {
      type: 'delta',
      text: parsed.event.delta.text || '',
    }
  }

  if (parsed?.type === 'result') {
    if (parsed?.is_error) {
      return {
        type: 'error',
        error:
          parsed?.errors?.join('\n') ||
          parsed?.result ||
          'Claude Code 执行失败。',
      }
    }

    return {
      type: 'result',
      sessionId: parsed.session_id,
      output: parsed.result || '',
      raw: parsed,
    }
  }

  return null
}

function streamHeaders() {
  return {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  }
}

async function createChatStream(prompt: string, sessionId?: string): Promise<Response> {
  const cliPath = join(ROOT_DIR, 'run-codexzh.sh')
  if (!existsSync(cliPath)) {
    return new Response(
      `${JSON.stringify({ type: 'error', error: '未找到 run-codexzh.sh，请先确认项目已正确初始化。' })}\n`,
      { status: 500, headers: streamHeaders() },
    )
  }

  const proc = Bun.spawn(buildCliArgs(prompt, sessionId), {
    cwd: ROOT_DIR,
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      ...process.env,
      PATH: `${process.env.HOME}/.bun/bin:${process.env.PATH || ''}`,
    },
  })

  const stderrPromise = new Response(proc.stderr).text()
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()

  const stream = new ReadableStream({
    async start(controller) {
      let buffer = ''

      if (!proc.stdout) {
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({ type: 'error', error: 'CLI 没有输出流。' })}\n`,
          ),
        )
        controller.close()
        return
      }

      const reader = proc.stdout.getReader()

      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            const event = normalizeCliLine(line)
            if (!event) continue
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
          }
        }

        if (buffer.trim()) {
          const event = normalizeCliLine(buffer)
          if (event) {
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
          }
        }

        const exitCode = await proc.exited
        if (exitCode !== 0) {
          const stderr = (await stderrPromise).trim()
          controller.enqueue(
            encoder.encode(
              `${JSON.stringify({
                type: 'error',
                error: stderr || `CLI 执行失败，退出码：${exitCode}`,
              })}\n`,
            ),
          )
        }
      } catch (error) {
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({
              type: 'error',
              error: error instanceof Error ? error.message : String(error),
            })}\n`,
          ),
        )
      } finally {
        controller.close()
      }
    },
    cancel() {
      proc.kill()
    },
  })

  return new Response(stream, { headers: streamHeaders() })
}

async function runPrompt(prompt: string, sessionId?: string): Promise<{
  ok: boolean
  output: string
  sessionId?: string
  error?: string
}> {
  const response = await createChatStream(prompt, sessionId)
  const text = await response.text()
  const lines = text.split('\n').filter(Boolean)
  let output = ''
  let currentSessionId = sessionId

  for (const line of lines) {
    const event = JSON.parse(line) as NormalizedStreamEvent
    if (event.type === 'session') {
      currentSessionId = event.sessionId
    } else if (event.type === 'delta') {
      output += event.text
    } else if (event.type === 'result') {
      output = event.output || output
      currentSessionId = event.sessionId
    } else if (event.type === 'error') {
      return { ok: false, output, sessionId: currentSessionId, error: event.error }
    }
  }

  return {
    ok: true,
    output,
    sessionId: currentSessionId,
  }
}

const fetchHandler = async (request: Request) => {
  const url = new URL(request.url)

  if (request.method === 'GET' && url.pathname === '/api/health') {
    return json({ ok: true, ...getClientConfig() })
  }

  if (request.method === 'POST' && url.pathname === '/api/chat') {
    const body = await readJsonBody(request)
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
    const sessionId =
      typeof body.sessionId === 'string' && body.sessionId.trim()
        ? body.sessionId.trim()
        : undefined

    if (!prompt) {
      return json(
        { ok: false, error: '请输入问题后再发送。' },
        { status: 400 },
      )
    }

    const result = await runPrompt(prompt, sessionId)
    return json(result, { status: result.ok ? 200 : 500 })
  }

  if (request.method === 'POST' && url.pathname === '/api/chat/stream') {
    const body = await readJsonBody(request)
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
    const sessionId =
      typeof body.sessionId === 'string' && body.sessionId.trim()
        ? body.sessionId.trim()
        : undefined

    if (!prompt) {
      return new Response(
        `${JSON.stringify({ type: 'error', error: '请输入问题后再发送。' })}\n`,
        { status: 400, headers: streamHeaders() },
      )
    }

    return await createChatStream(prompt, sessionId)
  }

  if (request.method === 'GET' && url.pathname === '/app.js') {
    return new Response(Bun.file(join(WEB_DIR, 'app.js')), {
      headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
    })
  }

  if (request.method === 'GET' && url.pathname === '/highlight.css') {
    return new Response(
      Bun.file(
        join(
          ROOT_DIR,
          'node_modules',
          'highlight.js',
          'styles',
          'an-old-hope.min.css',
        ),
      ),
      {
        headers: { 'Content-Type': 'text/css; charset=utf-8' },
      },
    )
  }

  if (request.method === 'GET' && url.pathname === '/styles.css') {
    return new Response(Bun.file(join(WEB_DIR, 'styles.css')), {
      headers: { 'Content-Type': 'text/css; charset=utf-8' },
    })
  }

  if (request.method === 'POST' && url.pathname === '/api/render-markdown') {
    const body = await readJsonBody(request)
    const text = typeof body.text === 'string' ? body.text : ''
    return json({
      ok: true,
      html: renderMarkdown(text),
    })
  }

  if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    return new Response(Bun.file(join(WEB_DIR, 'index.html')), {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }

  return new Response('Not Found', { status: 404 })
}

async function startServer() {
  for (let candidate = PORT; candidate < PORT + 20; candidate += 1) {
    try {
      return Bun.serve({
        hostname: '127.0.0.1',
        port: candidate,
        fetch: fetchHandler,
      })
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? (error as { code?: string }).code
          : undefined

      if (code === 'EADDRINUSE') {
        continue
      }

      throw error
    }
  }

  throw new Error(`无法启动网页客户端：${PORT} 到 ${PORT + 19} 端口均被占用。`)
}

const server = await startServer()

console.log(`Claude Code Web Client 已启动：http://127.0.0.1:${server.port}`)
