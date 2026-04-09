import AppKit
import Foundation
import WebKit
import Network

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
  private var window: NSWindow!
  private var webView: WKWebView!
  private var serverProcess: Process?
  private var selectedPort: Int = 4317
  private var rootDirectory: URL!
  private var loadingLabel: NSTextField!
  private var loadingIndicator: NSProgressIndicator!
  private var healthTimer: Timer?
  private var hasLoadedApp = false
  private var needsInitialSessionReset = true

  func applicationDidFinishLaunching(_ notification: Notification) {
    if let configuredRoot = Bundle.main.object(forInfoDictionaryKey: "ClaudeCodeProjectRoot") as? String,
       !configuredRoot.isEmpty {
      rootDirectory = URL(fileURLWithPath: configuredRoot)
    } else {
      rootDirectory = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
    }
    selectedPort = findAvailablePort(start: 4317, attempts: 20) ?? 4317
    needsInitialSessionReset = shouldResetSessionsOnFirstLaunch()

    setupWindow()
    startServer()
    startHealthPolling()
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
    true
  }

  func applicationWillTerminate(_ notification: Notification) {
    healthTimer?.invalidate()
    stopServer()
  }

  private func setupWindow() {
    let rect = NSRect(x: 0, y: 0, width: 1420, height: 920)
    window = NSWindow(
      contentRect: rect,
      styleMask: [.titled, .closable, .miniaturizable, .resizable],
      backing: .buffered,
      defer: false
    )
    window.center()
    window.title = "Claude Code"
    window.minSize = NSSize(width: 1080, height: 720)

    let contentView = NSView(frame: rect)
    contentView.wantsLayer = true
    contentView.layer?.backgroundColor = NSColor(
      calibratedRed: 0.06,
      green: 0.06,
      blue: 0.06,
      alpha: 1
    ).cgColor

    let config = WKWebViewConfiguration()
    config.preferences.setValue(true, forKey: "developerExtrasEnabled")
    config.websiteDataStore = .default()

    webView = WKWebView(frame: contentView.bounds, configuration: config)
    webView.navigationDelegate = self
    webView.uiDelegate = self
    webView.autoresizingMask = [.width, .height]
    webView.isHidden = true

    loadingIndicator = NSProgressIndicator(frame: NSRect(x: 0, y: 0, width: 32, height: 32))
    loadingIndicator.style = .spinning
    loadingIndicator.controlSize = .regular
    loadingIndicator.startAnimation(nil)
    loadingIndicator.translatesAutoresizingMaskIntoConstraints = false

    loadingLabel = NSTextField(labelWithString: "正在启动 Claude Code 本地应用…")
    loadingLabel.textColor = NSColor(
      calibratedRed: 0.89,
      green: 0.82,
      blue: 0.75,
      alpha: 1
    )
    loadingLabel.font = .systemFont(ofSize: 15, weight: .medium)
    loadingLabel.translatesAutoresizingMaskIntoConstraints = false

    contentView.addSubview(webView)
    contentView.addSubview(loadingIndicator)
    contentView.addSubview(loadingLabel)

    NSLayoutConstraint.activate([
      loadingIndicator.centerXAnchor.constraint(equalTo: contentView.centerXAnchor),
      loadingIndicator.centerYAnchor.constraint(equalTo: contentView.centerYAnchor, constant: -18),
      loadingLabel.topAnchor.constraint(equalTo: loadingIndicator.bottomAnchor, constant: 14),
      loadingLabel.centerXAnchor.constraint(equalTo: contentView.centerXAnchor),
    ])

    window.contentView = contentView
    window.makeKeyAndOrderFront(nil)
  }

  private func startServer() {
    let scriptURL = rootDirectory.appendingPathComponent("run-codexzh-web.sh")
    guard FileManager.default.fileExists(atPath: scriptURL.path) else {
      loadingLabel.stringValue = "未找到 run-codexzh-web.sh，无法启动本地服务。"
      return
    }

    let process = Process()
    process.currentDirectoryURL = rootDirectory
    process.executableURL = URL(fileURLWithPath: "/bin/zsh")
    process.arguments = [scriptURL.path]

    var env = ProcessInfo.processInfo.environment
    env["CLAUDE_CODE_WEB_PORT"] = String(selectedPort)
    env["PATH"] = "\(NSHomeDirectory())/.bun/bin:\(env["PATH"] ?? "")"
    process.environment = env

    do {
      try process.run()
      serverProcess = process
    } catch {
      loadingLabel.stringValue = "本地服务启动失败：\(error.localizedDescription)"
    }
  }

  private func stopServer() {
    if let process = serverProcess, process.isRunning {
      process.terminate()
      process.waitUntilExit()
    }
    serverProcess = nil
  }

  private func startHealthPolling() {
    healthTimer?.invalidate()
    healthTimer = Timer.scheduledTimer(withTimeInterval: 0.6, repeats: true) { [weak self] _ in
      self?.checkHealth()
    }
    checkHealth()
  }

  private func checkHealth() {
    let healthURL = URL(string: "http://127.0.0.1:\(selectedPort)/api/health")!
    var request = URLRequest(url: healthURL)
    request.timeoutInterval = 1.5

    URLSession.shared.dataTask(with: request) { [weak self] data, response, error in
      guard let self else { return }
      guard error == nil,
            let httpResponse = response as? HTTPURLResponse,
            httpResponse.statusCode == 200,
            let data
      else {
        DispatchQueue.main.async {
          self.loadingLabel.stringValue = "正在连接本地服务…"
        }
        return
      }

      if self.hasLoadedApp { return }
      self.hasLoadedApp = true

      DispatchQueue.main.async {
        self.healthTimer?.invalidate()
        self.loadingIndicator.stopAnimation(nil)
        self.loadingIndicator.isHidden = true
        self.loadingLabel.isHidden = true
        self.webView.isHidden = false
        self.loadApp()

        if let payload = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let model = payload["model"] as? String {
          self.window.subtitle = model
        }
      }
    }.resume()
  }

  private func loadApp() {
    let baseURL = URL(string: "http://127.0.0.1:\(selectedPort)/")!
    if !needsInitialSessionReset {
      webView.load(URLRequest(url: baseURL))
      return
    }

    let html = """
    <!doctype html>
    <html lang="zh-CN">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Claude Code</title>
        <style>
          html, body { height: 100%; margin: 0; background: #10100f; color: #f2eee6; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
          .loading { display:flex; align-items:center; justify-content:center; height:100%; opacity: .9; }
        </style>
      </head>
      <body>
        <div class="loading">正在加载应用界面…</div>
        <script>
          localStorage.removeItem('claude-code-web-client-sessions-v2');
          localStorage.removeItem('claude-code-web-client-active-session-v2');
          localStorage.removeItem('claude-code-web-client-sessions-v3');
          localStorage.removeItem('claude-code-web-client-active-session-v3');
          location.replace('/');
        </script>
      </body>
    </html>
    """
    webView.loadHTMLString(html, baseURL: baseURL)
    markSessionResetDone()
  }

  private func shouldResetSessionsOnFirstLaunch() -> Bool {
    let marker = sessionResetMarkerURL()
    return !FileManager.default.fileExists(atPath: marker.path)
  }

  private func markSessionResetDone() {
    let marker = sessionResetMarkerURL()
    try? FileManager.default.createDirectory(
      at: marker.deletingLastPathComponent(),
      withIntermediateDirectories: true,
      attributes: nil
    )
    FileManager.default.createFile(atPath: marker.path, contents: Data(), attributes: nil)
  }

  private func sessionResetMarkerURL() -> URL {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
    return base
      .appendingPathComponent("ClaudeCodeWebApp", isDirectory: true)
      .appendingPathComponent(".session-reset-done", isDirectory: false)
  }

  private func findAvailablePort(start: Int, attempts: Int) -> Int? {
    for port in start..<(start + attempts) {
      if isPortAvailable(port) {
        return port
      }
    }
    return nil
  }

  private func isPortAvailable(_ port: Int) -> Bool {
    do {
      let listener = try NWListener(using: .tcp, on: NWEndpoint.Port(rawValue: UInt16(port))!)
      listener.cancel()
      return true
    } catch {
      return false
    }
  }

  func webView(
    _ webView: WKWebView,
    runJavaScriptAlertPanelWithMessage message: String,
    initiatedByFrame frame: WKFrameInfo,
    completionHandler: @escaping () -> Void
  ) {
    let alert = NSAlert()
    alert.messageText = "提示"
    alert.informativeText = message
    alert.addButton(withTitle: "确定")
    alert.beginSheetModal(for: window) { _ in
      completionHandler()
    }
  }

  func webView(
    _ webView: WKWebView,
    runJavaScriptConfirmPanelWithMessage message: String,
    initiatedByFrame frame: WKFrameInfo,
    completionHandler: @escaping (Bool) -> Void
  ) {
    let alert = NSAlert()
    alert.messageText = "确认"
    alert.informativeText = message
    alert.addButton(withTitle: "确定")
    alert.addButton(withTitle: "取消")
    alert.beginSheetModal(for: window) { response in
      completionHandler(response == .alertFirstButtonReturn)
    }
  }

  func webView(
    _ webView: WKWebView,
    runJavaScriptTextInputPanelWithPrompt prompt: String,
    defaultText: String?,
    initiatedByFrame frame: WKFrameInfo,
    completionHandler: @escaping (String?) -> Void
  ) {
    let alert = NSAlert()
    alert.messageText = "输入"
    alert.informativeText = prompt
    alert.addButton(withTitle: "确定")
    alert.addButton(withTitle: "取消")

    let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 24))
    input.stringValue = defaultText ?? ""
    alert.accessoryView = input

    alert.beginSheetModal(for: window) { response in
      if response == .alertFirstButtonReturn {
        completionHandler(input.stringValue)
      } else {
        completionHandler(nil)
      }
    }
  }
}

let application = NSApplication.shared
let delegate = AppDelegate()
application.setActivationPolicy(.regular)
application.delegate = delegate
application.run()
