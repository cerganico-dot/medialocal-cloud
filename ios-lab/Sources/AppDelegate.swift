import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = BrowserController()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

final class BrowserController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let toolbar = UIStackView()
    private let back = UIButton(type: .system)
    private let home = UIButton(type: .system)
    private let live = UIButton(type: .system)
    private let status = UILabel()
    private let webView: WKWebView
    private let resources = Bundle.main.resourceURL!.appendingPathComponent("WebResources", isDirectory: true)
    
    init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = .all
        webView = WKWebView(frame: .zero, configuration: config)
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) is not supported") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.accessibilityIdentifier = "embedded-browser"
        for (button, label, identifier, action) in [
            (back, "Atrás", "browser-back", #selector(goBack)),
            (home, "Inicio", "browser-home", #selector(goHome)),
            (live, "MediaLocal", "browser-live", #selector(goLive))
        ] {
            button.setTitle(label, for: .normal)
            button.accessibilityIdentifier = identifier
            button.addTarget(self, action: action, for: .touchUpInside)
            toolbar.addArrangedSubview(button)
        }
        toolbar.axis = .horizontal
        toolbar.distribution = .fillEqually
        status.font = .preferredFont(forTextStyle: .caption1)
        status.adjustsFontForContentSizeCategory = true
        status.text = "WebKit local · laboratorio"
        status.textAlignment = .center
        status.accessibilityIdentifier = "browser-status"
        let stack = UIStackView(arrangedSubviews: [toolbar, status, webView])
        stack.axis = .vertical
        stack.spacing = 6
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            stack.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor),
            toolbar.heightAnchor.constraint(equalToConstant: 44)
        ])
        #if targetEnvironment(simulator)
        if ProcessInfo.processInfo.arguments.contains("--privacy-smoke") {
            loadPrivacyFixture(block: true)
        } else if ProcessInfo.processInfo.arguments.contains("--privacy-control") {
            loadPrivacyFixture(block: false)
        } else {
            goHome()
        }
        #else
        goHome()
        #endif
    }
    #if targetEnvironment(simulator)
    private func loadPrivacyFixture(block: Bool) {
        let address = URL(string: "http://localhost:18555/?mode=" + (block ? "blocked" : "control"))!
        let start = { [weak self] in self?.webView.load(URLRequest(url: address)) }
        guard block else { _ = start(); return }
        // Deliberately narrow, self-owned local fixture; no external sites or media.
        let rules = #"[{"trigger":{"url-filter":"^http://localhost:18555/tracker[.]svg","resource-type":["image"]},"action":{"type":"block"}}]"#
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "medialocal-local-fixture", encodedContentRuleList: rules) { [weak self] list, error in
            DispatchQueue.main.async {
                guard let self = self, error == nil, let list = list else {
                    self?.status.text = "Error de reglas de prueba"
                    return
                }
                self.webView.configuration.userContentController.add(list)
                _ = start()
            }
        }
    }
    #endif
    @objc private func goBack() { if webView.canGoBack { webView.goBack() } }
    @objc private func goHome() {
        let entry = resources.appendingPathComponent("index.html")
        webView.loadFileURL(entry, allowingReadAccessTo: resources)
    }
    @objc private func goLive() {
        // Only after the user's explicit action. CI never taps this button.
        let address = URL(string: "https://cerganico-dot.github.io/medialocal-cloud/")!
        webView.load(URLRequest(url: address))
    }
    private func allowed(_ url: URL?) -> Bool {
        guard let url = url else { return false }
        if url.scheme?.lowercased() == "https" { return true }
        #if targetEnvironment(simulator)
        if url.scheme == "http" && url.host == "localhost" && url.port == 18555 &&
            (ProcessInfo.processInfo.arguments.contains("--privacy-smoke") ||
             ProcessInfo.processInfo.arguments.contains("--privacy-control")) { return true }
        #endif
        if url.isFileURL {
            return url.standardizedFileURL.path.hasPrefix((resources.standardizedFileURL.path as NSString).standardizingPath + "/")
        }
        return url.absoluteString == "about:blank"
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(allowed(navigationAction.request.url) ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if allowed(navigationAction.request.url) {
            // Keep user-opened links in this app, not in another browser.
            webView.load(navigationAction.request)
        }
        return nil
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        back.isEnabled = webView.canGoBack
        if let url = webView.url {
            status.text = url.isFileURL ? "WebKit local · laboratorio" : (url.host ?? "WebKit")
        }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        status.text = "No se pudo abrir el contenido"
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        status.text = "No se pudo cargar el sitio"
    }
}
