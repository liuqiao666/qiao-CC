const promptInput = document.getElementById('promptInput')
const sendBtn = document.getElementById('sendBtn')
const clearBtn = document.getElementById('clearBtn')
const runningHint = document.getElementById('runningHint')
const healthText = document.getElementById('healthText')
const sessionList = document.getElementById('sessionList')
const sessionSummary = document.getElementById('sessionSummary')
const messageList = document.getElementById('messageList')
const newSessionBtn = document.getElementById('newSessionBtn')
const exportSessionBtn = document.getElementById('exportSessionBtn')
const renameSessionBtn = document.getElementById('renameSessionBtn')
const deleteSessionBtn = document.getElementById('deleteSessionBtn')
const chatTitle = document.getElementById('chatTitle')
const chatMeta = document.getElementById('chatMeta')
const topbarRuntime = document.getElementById('topbarRuntime')
const topbarWorkspaceBadge = document.getElementById('topbarWorkspaceBadge')
const topbarMeta = document.getElementById('topbarMeta')
const workspacePath = document.getElementById('workspacePath')
const sessionStats = document.getElementById('sessionStats')
const consoleState = document.getElementById('consoleState')
const consoleRuntime = document.getElementById('consoleRuntime')
const consoleWorkspace = document.getElementById('consoleWorkspace')
const consoleSession = document.getElementById('consoleSession')
const attachBtn = document.getElementById('attachBtn')
const fileInput = document.getElementById('fileInput')
const attachmentList = document.getElementById('attachmentList')
const attachmentHint = document.getElementById('attachmentHint')
const composerMode = document.getElementById('composerMode')
const composerSessionState = document.getElementById('composerSessionState')
const dropZone = document.getElementById('dropZone')

const STORAGE_KEY = 'claude-code-web-client-sessions-v3'
const ACTIVE_KEY = 'claude-code-web-client-active-session-v3'
const markdownCache = new Map()
const MAX_ATTACHMENT_SIZE = 200 * 1024
const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'js', 'ts', 'tsx', 'jsx', 'json', 'yml', 'yaml',
  'css', 'scss', 'less', 'html', 'xml', 'java', 'kt', 'py', 'rb', 'go',
  'rs', 'c', 'cc', 'cpp', 'h', 'hpp', 'sh', 'zsh', 'bash', 'sql', 'toml',
  'ini', 'env', 'csv', 'log',
])

let pendingAttachments = []
let runtimeInfo = {
  model: 'gpt-5.4',
  baseUrl: 'https://api.codexzh.com/v1',
  workspace: '',
}

function setConsoleStatus(text, state = 'ready') {
  consoleState.textContent = text
  consoleState.dataset.state = state
}

function randomId() {
  return Math.random().toString(36).slice(2, 10)
}

function getWorkspaceName(path) {
  if (!path) return 'workspace'
  return path.split(/[\\/]/).filter(Boolean).pop() || path
}

function formatTimestamp(value) {
  if (!value) return '--'
  return new Date(value).toLocaleString()
}

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function createSession() {
  return {
    id: randomId(),
    title: '新会话',
    claudeSessionId: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
  }
}

function readSessions() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

function writeSessions(nextSessions) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSessions))
}

function getActiveSessionId() {
  return localStorage.getItem(ACTIVE_KEY)
}

function setActiveSessionId(sessionId) {
  localStorage.setItem(ACTIVE_KEY, sessionId)
}

let sessions = readSessions()
if (!sessions.length) {
  sessions = [createSession()]
  writeSessions(sessions)
}

let activeSessionId = getActiveSessionId() || sessions[0].id
if (!sessions.some((session) => session.id === activeSessionId)) {
  activeSessionId = sessions[0].id
}
setActiveSessionId(activeSessionId)

function getActiveSession() {
  return sessions.find((session) => session.id === activeSessionId)
}

function getMessageTimestamp(message) {
  return message.createdAt || message.updatedAt || Date.now()
}

function updateSession(sessionId, updater) {
  sessions = sessions.map((session) =>
    session.id === sessionId ? updater(session) : session,
  )
  writeSessions(sessions)
}

function renderUserContent(text) {
  return escapeHtml(text).replaceAll('\n', '<br />')
}

async function getRenderedMarkdown(text) {
  if (!text) return ''
  if (markdownCache.has(text)) {
    return markdownCache.get(text)
  }

  const response = await fetch('/api/render-markdown', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  const data = await response.json()
  const html = data.html || ''
  markdownCache.set(text, html)
  return html
}

function renderSessions() {
  sessionList.innerHTML = ''
  sessionSummary.textContent = `${sessions.length} 个会话`

  sessions
    .slice()
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .forEach((session) => {
      const messageCount = session.messages?.length || 0
      const badge = session.claudeSessionId
        ? `进行中 · ${messageCount}`
        : `${messageCount} 条`
      const button = document.createElement('button')
      button.className = `session-item${session.id === activeSessionId ? ' active' : ''}`
      button.innerHTML = `
        <div class="session-item-row">
          <div class="session-item-title">${escapeHtml(session.title || '新会话')}</div>
          <div class="session-item-badge">${escapeHtml(badge)}</div>
        </div>
        <div class="session-item-meta">${new Date(session.updatedAt).toLocaleString()}</div>
      `
      button.addEventListener('click', () => {
        activeSessionId = session.id
        setActiveSessionId(session.id)
        pendingAttachments = []
        renderAll()
      })
      sessionList.appendChild(button)
    })
}

function renderSessionStats() {
  const session = getActiveSession()
  if (!session) return

  const turnCount = Math.ceil((session.messages?.length || 0) / 2)
  const remoteState = session.claudeSessionId ? '已连接' : '空闲'

  sessionStats.innerHTML = `
    <div class="stats-row"><span>状态</span><strong>${escapeHtml(remoteState)}</strong></div>
    <div class="stats-row"><span>消息</span><strong>${String(session.messages?.length || 0)}</strong></div>
    <div class="stats-row"><span>轮次</span><strong>${String(turnCount)}</strong></div>
    <div class="stats-row"><span>更新</span><strong>${escapeHtml(formatTimestamp(session.updatedAt))}</strong></div>
  `
}

function createAttachmentSummary(attachments = []) {
  if (!attachments.length) return ''
  return attachments.map((item) => `附件：${item.name}`).join('\n')
}

function renderMessageAttachments(attachments = []) {
  if (!attachments.length) return ''
  return `
    <div class="message-attachments">
      ${attachments
        .map(
          (item) => `<span class="attachment-chip readonly">${escapeHtml(item.name)}</span>`,
        )
        .join('')}
    </div>
    <div class="message-attachment-details">
      ${attachments
        .map((item) => {
          const content = item.content ? escapeHtml(item.content) : '（未保存内容）'
          return `
            <details class="attachment-detail">
              <summary>${escapeHtml(item.name)}</summary>
              <pre class="attachment-preview">${content}</pre>
            </details>
          `
        })
        .join('')}
    </div>
  `
}

function enhanceCodeBlocks(container) {
  const blocks = container.querySelectorAll('pre')
  blocks.forEach((block) => {
    if (block.dataset.enhanced === '1') return
    block.dataset.enhanced = '1'

    const code = block.querySelector('code')
    if (!code) return

    const wrapper = document.createElement('div')
    wrapper.className = 'code-block-wrap'
    block.parentNode.insertBefore(wrapper, block)
    wrapper.appendChild(block)

    const copyBtn = document.createElement('button')
    copyBtn.type = 'button'
    copyBtn.className = 'copy-code-btn'
    copyBtn.textContent = '复制'
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent || '')
        const prev = copyBtn.textContent
        copyBtn.textContent = '已复制'
        setTimeout(() => {
          copyBtn.textContent = prev
        }, 1200)
      } catch {
        copyBtn.textContent = '复制失败'
        setTimeout(() => {
          copyBtn.textContent = '复制'
        }, 1200)
      }
    })
    wrapper.appendChild(copyBtn)
  })
}

function createMessageNode(message) {
  const wrapper = document.createElement('div')
  wrapper.className = `message ${message.role}`

  const roleWrap = document.createElement('div')
  roleWrap.className = 'message-role-wrap'

  const role = document.createElement('div')
  role.className = 'message-role'
  role.textContent = message.role === 'user' ? '你' : 'Claude Code'

  const meta = document.createElement('div')
  meta.className = 'message-meta'
  meta.textContent = formatTimestamp(getMessageTimestamp(message))

  roleWrap.appendChild(role)
  roleWrap.appendChild(meta)

  const attachmentsHtml =
    message.role === 'user' ? renderMessageAttachments(message.attachments) : ''

  const content = document.createElement('div')
  content.className = 'message-content'

  if (message.role === 'user') {
    content.innerHTML = `${attachmentsHtml}${renderUserContent(message.content || '')}`
  } else if (message.streaming) {
    content.innerHTML = `<div class="streaming-raw">${renderUserContent(message.content || '')}<span class="stream-cursor">▋</span></div>`
  } else {
    content.dataset.markdown = message.content || ''
    content.innerHTML = `<div class="rendering-placeholder">${renderUserContent(message.content || '')}</div>`
    void getRenderedMarkdown(message.content || '').then((html) => {
      if (content.dataset.markdown === (message.content || '')) {
        content.innerHTML = html || '<span class="empty-markdown">（空回复）</span>'
        enhanceCodeBlocks(content)
      }
    })
  }

  wrapper.appendChild(roleWrap)
  wrapper.appendChild(content)
  return wrapper
}

function renderMessages() {
  const session = getActiveSession()
  if (!session) return

  composerSessionState.textContent = session.claudeSessionId ? '继续会话' : '新会话'

  chatTitle.textContent = session.title || '新会话'
  chatMeta.textContent = session.claudeSessionId
    ? `已连接会话：${session.claudeSessionId.slice(0, 8)}…`
    : '尚未建立远端会话'
  consoleSession.textContent = session.claudeSessionId
    ? `session ${session.claudeSessionId.slice(0, 8)}…`
    : '尚未建立远端会话'

  messageList.innerHTML = ''

  if (!session.messages.length) {
    messageList.innerHTML = `
      <div class="message-list-head">
        <div class="message-list-title">转录区</div>
        <div class="message-list-meta">Markdown 渲染 · 流式输出 · 本地 CLI</div>
      </div>
      <div class="empty-state">
        <div class="empty-state-title">Claude Code 网页运行台</div>
        <div class="empty-state-body">输入任务，或拖入代码文件后开始。</div>
        <div class="empty-state-tips">提示：Ctrl + Enter / ⌘ + Enter 立即运行</div>
      </div>
    `
    renderSessionStats()
    return
  }

  messageList.innerHTML = `
    <div class="message-list-head">
      <div class="message-list-title">转录区</div>
      <div class="message-list-meta">Markdown 渲染 · 流式输出 · 本地 CLI</div>
    </div>
  `

  session.messages.forEach((message) => {
    messageList.appendChild(createMessageNode(message))
  })

  messageList.scrollTop = messageList.scrollHeight
  renderSessionStats()
}

function renderAttachments() {
  attachmentList.innerHTML = ''
  attachmentHint.textContent = `附件：${pendingAttachments.length}`

  if (!pendingAttachments.length) return

  pendingAttachments.forEach((item) => {
    const chip = document.createElement('div')
    chip.className = 'attachment-chip'
    chip.innerHTML = `
      <span class="attachment-name">${escapeHtml(item.name)}</span>
      <button type="button" class="attachment-remove">×</button>
    `
    chip.querySelector('.attachment-remove').addEventListener('click', () => {
      pendingAttachments = pendingAttachments.filter((current) => current.id !== item.id)
      renderAttachments()
    })
    attachmentList.appendChild(chip)
  })
}

function renderAll() {
  renderSessions()
  renderMessages()
  renderAttachments()
}

async function refreshHealth() {
  try {
    const response = await fetch('/api/health')
    const data = await response.json()
    const workspace = data.workspace || ''
    runtimeInfo = {
      model: data.model || runtimeInfo.model,
      baseUrl: data.baseUrl || runtimeInfo.baseUrl,
      workspace,
    }
    healthText.textContent = `${runtimeInfo.model} · ${runtimeInfo.baseUrl}`
    workspacePath.textContent = workspace || '未获取到工作目录'
    topbarMeta.textContent = `${getWorkspaceName(workspace)} · ${runtimeInfo.model}`
    topbarRuntime.textContent = runtimeInfo.model
    topbarWorkspaceBadge.textContent = getWorkspaceName(workspace)
    consoleRuntime.textContent = runtimeInfo.model
    consoleWorkspace.textContent = getWorkspaceName(workspace)
    composerMode.textContent = '本地 CLI'
    setConsoleStatus('就绪', 'ready')
  } catch {
    healthText.textContent = '服务未连接，请先启动本地网页客户端'
    workspacePath.textContent = '未连接'
    topbarMeta.textContent = '离线'
    topbarRuntime.textContent = '离线'
    topbarWorkspaceBadge.textContent = '工作区'
    consoleRuntime.textContent = '离线'
    consoleWorkspace.textContent = '工作区'
    composerMode.textContent = '离线'
    setConsoleStatus('离线', 'offline')
  }
}

function appendMessage(role, content, attachments = []) {
  const session = getActiveSession()
  if (!session) return null

  const message = {
    id: randomId(),
    role,
    content,
    attachments,
    createdAt: Date.now(),
    streaming: false,
  }

  updateSession(session.id, (current) => ({
    ...current,
    updatedAt: Date.now(),
    title:
      current.title === '新会话' && role === 'user'
        ? content.slice(0, 24) || '新会话'
        : current.title,
    messages: [...current.messages, message],
  }))

  renderAll()
  return message.id
}

function patchAssistantMessage(messageId, patch) {
  const session = getActiveSession()
  if (!session) return

  updateSession(session.id, (current) => ({
    ...current,
    updatedAt: Date.now(),
    claudeSessionId: patch.sessionId ?? current.claudeSessionId,
    messages: current.messages.map((message) =>
      message.id === messageId
        ? {
            ...message,
            content: patch.content ?? message.content,
            streaming:
              typeof patch.streaming === 'boolean'
                ? patch.streaming
                : message.streaming,
          }
        : message,
    ),
  }))

  renderAll()
}

function renameActiveSession() {
  const session = getActiveSession()
  if (!session) return

  const nextTitle = window.prompt('请输入新的会话名称：', session.title || '新会话')
  if (!nextTitle) return

  updateSession(session.id, (current) => ({
    ...current,
    title: nextTitle.trim() || current.title,
    updatedAt: Date.now(),
  }))

  renderAll()
}

function deleteActiveSession() {
  const session = getActiveSession()
  if (!session) return

  const confirmed = window.confirm(`确认删除会话“${session.title}”吗？`)
  if (!confirmed) return

  sessions = sessions.filter((item) => item.id !== session.id)
  if (!sessions.length) {
    sessions = [createSession()]
  }
  activeSessionId = sessions[0].id
  setActiveSessionId(activeSessionId)
  pendingAttachments = []
  writeSessions(sessions)
  renderAll()
}

function exportActiveSession() {
  const session = getActiveSession()
  if (!session) return

  const lines = [
    `# ${session.title || '新会话'}`,
    '',
    `- 导出时间：${formatTimestamp(Date.now())}`,
    `- 创建时间：${formatTimestamp(session.createdAt)}`,
    `- 更新时间：${formatTimestamp(session.updatedAt)}`,
    `- Claude 会话：${session.claudeSessionId || '未建立'}`,
    '',
    '---',
    '',
  ]

  session.messages.forEach((message) => {
    lines.push(`## ${message.role === 'user' ? '用户' : 'Claude Code'}`)
    lines.push('')
    lines.push(message.content || '')
    lines.push('')

    if (message.attachments?.length) {
      lines.push('### 附件')
      lines.push('')
      message.attachments.forEach((attachment) => {
        lines.push(`#### ${attachment.name}`)
        lines.push('')
        lines.push('```')
        lines.push(attachment.content || '')
        lines.push('```')
        lines.push('')
      })
    }

    lines.push('---')
    lines.push('')
  })

  const blob = new Blob([lines.join('\n')], {
    type: 'text/markdown;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const safeTitle = (session.title || 'claude-code-session').replace(/[\\/:*?"<>|]/g, '-')
  a.href = url
  a.download = `${safeTitle}.md`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function normalizeExtension(name) {
  const parts = name.toLowerCase().split('.')
  return parts.length > 1 ? parts.pop() : ''
}

function canReadAsText(file) {
  if (file.type.startsWith('text/')) return true
  return TEXT_EXTENSIONS.has(normalizeExtension(file.name))
}

async function ingestFiles(fileList) {
  const files = Array.from(fileList)

  for (const file of files) {
    if (!canReadAsText(file)) {
      window.alert(`暂不支持该文件类型：${file.name}`)
      continue
    }

    if (file.size > MAX_ATTACHMENT_SIZE) {
      window.alert(`文件过大（超过 200KB）：${file.name}`)
      continue
    }

    try {
      const content = await file.text()
      pendingAttachments = [
        ...pendingAttachments,
        {
          id: randomId(),
          name: file.name,
          size: file.size,
          content,
        },
      ]
    } catch {
      window.alert(`读取文件失败：${file.name}`)
    }
  }

  renderAttachments()
}

function buildPromptWithAttachments(prompt, attachments) {
  if (!attachments.length) return prompt

  const attachmentBlocks = attachments
    .map((item) => {
      return [
        `文件名：${item.name}`,
        '文件内容：',
        '```',
        item.content,
        '```',
      ].join('\n')
    })
    .join('\n\n')

  return [
    prompt,
    '',
    '以下是本轮附带的文件内容，请结合它们一起回答：',
    '',
    attachmentBlocks,
  ].join('\n')
}

async function submitPrompt() {
  const prompt = promptInput.value.trim()
  if (!prompt) {
    promptInput.focus()
    return
  }

  const session = getActiveSession()
  if (!session) return

  const attachments = pendingAttachments.map((item) => ({
    id: item.id,
    name: item.name,
    size: item.size,
    content: item.content,
  }))
  const promptToSend = buildPromptWithAttachments(prompt, pendingAttachments)

  appendMessage('user', prompt, attachments)
  const assistantMessageId = appendMessage('assistant', '')
  promptInput.value = ''
  pendingAttachments = []
  renderAttachments()
  sendBtn.disabled = true
  runningHint.textContent = '正在流式输出…'
  composerMode.textContent = '流式输出'
  setConsoleStatus('输出中', 'streaming')

  try {
    const response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: promptToSend,
        sessionId: session.claudeSessionId,
      }),
    })

    if (!response.ok || !response.body) {
      throw new Error('流式请求失败')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let fullText = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        if (!line.trim()) continue
        const event = JSON.parse(line)

        if (event.type === 'session') {
          patchAssistantMessage(assistantMessageId, {
            sessionId: event.sessionId,
          })
        } else if (event.type === 'delta') {
          fullText += event.text || ''
          patchAssistantMessage(assistantMessageId, {
            content: fullText,
            streaming: true,
          })
        } else if (event.type === 'result') {
          fullText = event.output || fullText
          patchAssistantMessage(assistantMessageId, {
            content: fullText,
            sessionId: event.sessionId,
            streaming: false,
          })
        } else if (event.type === 'error') {
          patchAssistantMessage(assistantMessageId, {
            content: `请求失败：${event.error}`,
            streaming: false,
          })
        }
      }
    }
  } catch (error) {
    patchAssistantMessage(assistantMessageId, {
      content: `请求失败：${error.message || String(error)}`,
      streaming: false,
    })
  } finally {
    sendBtn.disabled = false
    runningHint.textContent = ''
    composerMode.textContent = '本地 CLI'
    setConsoleStatus('就绪', 'ready')
    promptInput.focus()
  }
}

function preventDefaults(event) {
  event.preventDefault()
  event.stopPropagation()
}

function bindDropZone() {
  ;['dragenter', 'dragover', 'dragleave', 'drop'].forEach((eventName) => {
    dropZone.addEventListener(eventName, preventDefaults)
  })

  ;['dragenter', 'dragover'].forEach((eventName) => {
    dropZone.addEventListener(eventName, () => {
      dropZone.classList.add('drag-over')
    })
  })

  ;['dragleave', 'drop'].forEach((eventName) => {
    dropZone.addEventListener(eventName, () => {
      dropZone.classList.remove('drag-over')
    })
  })

  dropZone.addEventListener('drop', async (event) => {
    const files = event.dataTransfer?.files
    if (files?.length) {
      await ingestFiles(files)
    }
  })
}

newSessionBtn.addEventListener('click', () => {
  const session = createSession()
  sessions = [session, ...sessions]
  activeSessionId = session.id
  setActiveSessionId(session.id)
  writeSessions(sessions)
  pendingAttachments = []
  renderAll()
  promptInput.focus()
})

exportSessionBtn.addEventListener('click', exportActiveSession)
renameSessionBtn.addEventListener('click', renameActiveSession)
deleteSessionBtn.addEventListener('click', deleteActiveSession)

attachBtn.addEventListener('click', () => fileInput.click())
fileInput.addEventListener('change', async (event) => {
  const files = event.target.files
  if (files?.length) {
    await ingestFiles(files)
    fileInput.value = ''
  }
})

sendBtn.addEventListener('click', submitPrompt)

clearBtn.addEventListener('click', () => {
  promptInput.value = ''
  pendingAttachments = []
  renderAttachments()
  promptInput.focus()
})

promptInput.addEventListener('keydown', (event) => {
  if (event.isComposing) {
    return
  }

  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault()
    submitPrompt()
    return
  }

  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    submitPrompt()
  }
})

bindDropZone()
renderAll()
refreshHealth()
promptInput.focus()
