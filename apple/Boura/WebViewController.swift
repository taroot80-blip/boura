import AVKit
import PhotosUI
import UIKit
import UniformTypeIdentifiers
import WebKit

/// يعرض واجهة بؤرة (الصفحة الرئيسية والمحرر) من ملفات التطبيق، ويصلها بالنظام:
/// استيراد تسجيلات الشاشة، المكتبة، حفظ الفيديو المصدَّر ومشاركته.
final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate,
    PHPickerViewControllerDelegate, UIDocumentPickerDelegate {

    private var web: WKWebView!
    private var exports: [String: URL] = [:]
    private let defaults = UserDefaults.standard

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "LaunchBackground")

        guard let webDir = Bundle.main.url(forResource: "Web", withExtension: nil) else {
            assertionFailure("مجلد Web غير موجود في الحزمة")
            return
        }
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(AppSchemeHandler(web: webDir), forURLScheme: AppSchemeHandler.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.addUserScript(
            WKUserScript(source: Self.bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: view.topAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])
        loadHome()
    }

    private func loadHome() {
        guard let url = URL(string: AppSchemeHandler.origin + "/www/index.html") else { return }
        web.load(URLRequest(url: url))
    }

    private func js(_ code: String) { web.evaluateJavaScript(code, completionHandler: nil) }

    // MARK: - حواف الجهاز والوضع الداكن

    private func pushInsets() {
        let i = view.safeAreaInsets
        js("window.setInsets&&setInsets(\(Int(i.top.rounded())),\(Int(i.bottom.rounded())))")
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        pushInsets()
    }

    override func traitCollectionDidChange(_ previous: UITraitCollection?) {
        super.traitCollectionDidChange(previous)
        if previous?.userInterfaceStyle != traitCollection.userInterfaceStyle {
            js("window.onUiMode&&onUiMode(\(traitCollection.userInterfaceStyle == .dark))")
        }
    }

    // MARK: - الجسر مع الصفحة

    /// الواجهة تستدعي window.Boura استدعاءً متزامنًا كما في أندرويد، فنوفّره عبر prompt الذي يجيب عنه النظام فورًا.
    private static let bridge = """
    (() => {
      const call = (m, a) => { const r = prompt('boura:' + JSON.stringify({ m, a })); return r ? JSON.parse(r) : undefined; };
      window.Boura = new Proxy({}, { get: (_, m) => (...a) => call(m, a) });
    })();
    """

    private static func json(_ v: Any) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: v, options: [.fragmentsAllowed]) else { return "null" }
        return String(data: d, encoding: .utf8) ?? "null"
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        guard prompt.hasPrefix("boura:"), frame.isMainFrame, frame.request.url?.scheme == AppSchemeHandler.scheme,
              let d = String(prompt.dropFirst(6)).data(using: .utf8),
              let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any],
              let m = o["m"] as? String else {
            #if DEBUG
            if prompt.hasPrefix("boura:") { SelfTest.note("bridge call unreadable, length \(prompt.count)") }
            #endif
            return completionHandler(nil)
        }
        let result = handle(m, o["a"] as? [Any] ?? [])
        completionHandler(result.map(Self.json))
    }

    private func handle(_ m: String, _ a: [Any]) -> Any? {
        let s0 = a.first as? String
        switch m {
        case "state":
            let info = Bundle.main.infoDictionary
            let state: [String: Any] = [
                "platform": "apple", "mic": true, "notif": true, "overlay": true, "touch": false, "touchAvail": false,
                "recording": false, "lang": defaults.string(forKey: "lang") ?? "ar",
                "opts": defaults.string(forKey: "opts") ?? "{}",
                "dark": traitCollection.userInterfaceStyle == .dark,
                "version": info?["CFBundleShortVersionString"] as? String ?? "",
            ]
            return Self.json(state)
        case "setLang":
            if let v = s0 { defaults.set(v, forKey: "lang") }
        case "saveOpts":
            if let v = s0 { defaults.set(v, forKey: "opts") }
        case "startRecording":
            DispatchQueue.main.async { self.chooseVideo() }
        case "list":
            return Self.json(Library.list())
        case "load":
            guard let id = s0, let p = Library.load(id) else { return "null" }
            return Self.json(p)
        case "save":
            if let id = s0, a.count > 1, let j = a[1] as? String { Library.save(id, json: j) }
        case "remove":
            if let id = s0 { Library.remove(id) }
        case "exportBegin":
            let t = "x" + UUID().uuidString
            let f = FileManager.default.temporaryDirectory.appendingPathComponent(t + ".bin")
            guard FileManager.default.createFile(atPath: f.path, contents: nil) else { return "" }
            exports[t] = f
            return t
        case "exportChunk":
            guard let t = s0, let f = exports[t], a.count > 1, let b64 = a[1] as? String,
                  let data = Data(base64Encoded: b64, options: .ignoreUnknownCharacters),
                  let fh = try? FileHandle(forWritingTo: f) else {
                #if DEBUG
                let b = a.count > 1 ? a[1] as? String : nil
                SelfTest.note("chunk rejected: token \(s0.flatMap { exports[$0] } != nil) len \(b?.count ?? -1) decodes \(b.flatMap { Data(base64Encoded: $0, options: .ignoreUnknownCharacters) } != nil)")
                #endif
                return false
            }
            defer { try? fh.close() }
            do {
                try fh.seekToEnd()
                try fh.write(contentsOf: data)
                return true
            } catch {
                #if DEBUG
                SelfTest.note("chunk write failed: \(error)")
                #endif
                return false
            }
        case "exportEnd":
            guard let t = s0, let f = exports.removeValue(forKey: t) else { return "" }
            let name = (a.count > 1 ? a[1] as? String : nil) ?? "Boura"
            let mime = (a.count > 2 ? a[2] as? String : nil) ?? "video/mp4"
            return finishExport(f, name: name, mime: mime)
        case "share":
            if let u = exportURL(s0) { DispatchQueue.main.async { self.share(u) } }
        case "openVideo":
            if let u = exportURL(s0) { DispatchQueue.main.async { self.play(u) } }
        case "vibrate":
            #if !targetEnvironment(macCatalyst)
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            #endif
        case "keepScreenOn":
            UIApplication.shared.isIdleTimerDisabled = (a.first as? Bool) ?? false
        default:
            break // requestPerms وopenOverlay وopenTouch وopenAppInfo لا تلزم هنا
        }
        return nil
    }

    // MARK: - استيراد تسجيل شاشة

    private func chooseVideo() {
        #if targetEnvironment(macCatalyst)
        pickFromFiles()
        #else
        let sheet = UIAlertController(title: "استيراد تسجيل شاشة", message: "سجّل شاشتك بمسجّل الجهاز أولًا، ثم اختر التسجيل.", preferredStyle: .actionSheet)
        sheet.addAction(UIAlertAction(title: "من الصور", style: .default) { _ in self.pickFromPhotos() })
        sheet.addAction(UIAlertAction(title: "من الملفات", style: .default) { _ in self.pickFromFiles() })
        sheet.addAction(UIAlertAction(title: "إلغاء", style: .cancel))
        anchor(sheet.popoverPresentationController)
        present(sheet, animated: true)
        #endif
    }

    private func anchor(_ p: UIPopoverPresentationController?) {
        guard let p = p else { return }
        p.sourceView = view
        p.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        p.permittedArrowDirections = []
    }

    private func pickFromPhotos() {
        var c = PHPickerConfiguration()
        c.filter = .videos
        c.selectionLimit = 1
        let p = PHPickerViewController(configuration: c)
        p.delegate = self
        present(p, animated: true)
    }

    private func pickFromFiles() {
        let p = UIDocumentPickerViewController(forOpeningContentTypes: [.movie], asCopy: true)
        p.delegate = self
        present(p, animated: true)
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let item = results.first?.itemProvider, item.hasItemConformingToTypeIdentifier(UTType.movie.identifier) else { return }
        toast("يُنسخ التسجيل…")
        item.loadFileRepresentation(forTypeIdentifier: UTType.movie.identifier) { [weak self] url, _ in
            // الملف المؤقت يُحذف عند الخروج من هذا النداء، فننسخه قبل ذلك
            guard let url = url else { DispatchQueue.main.async { self?.importDone(nil) }; return }
            let id = Library.importVideo(from: url)
            DispatchQueue.main.async { self?.importDone(id) }
        }
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let url = urls.first else { return }
        importFile(url)
    }

    func importFile(_ url: URL) {
        toast("يُنسخ التسجيل…")
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let id = Library.importVideo(from: url)
            DispatchQueue.main.async { self?.importDone(id) }
        }
    }

    private func importDone(_ id: String?) {
        #if DEBUG
        SelfTest.note("import -> \(id ?? "nil")")
        #endif
        guard let id = id else { return toast("تعذّر فتح هذا الفيديو. اختر ملف MP4 أو MOV.", error: true) }
        js("location.href='editor.html?id=\(id)'")
    }

    private func toast(_ text: String, error: Bool = false) {
        js("window.toast&&toast(\(Self.json(text)),\(error))")
    }

    // MARK: - التصدير والمشاركة

    private func finishExport(_ tmp: URL, name: String, mime: String) -> String {
        let fm = FileManager.default
        let ext = mime.contains("webm") ? "webm" : "mp4"
        let safe = name.components(separatedBy: CharacterSet(charactersIn: "/\\:\0\n")).joined(separator: "-")
        var dst = Library.exports.appendingPathComponent(safe + "." + ext)
        var n = 2
        while fm.fileExists(atPath: dst.path) {
            dst = Library.exports.appendingPathComponent("\(safe)-\(n).\(ext)")
            n += 1
        }
        do { try fm.moveItem(at: tmp, to: dst) } catch { return "" }
        return dst.lastPathComponent
    }

    /// الواجهة تعيد إلينا اسم الملف فقط، فلا نفتح إلا ما في مجلد التصدير
    private func exportURL(_ name: String?) -> URL? {
        guard let name = name, !name.isEmpty, !name.contains("/"), !name.contains("..") else { return nil }
        let u = Library.exports.appendingPathComponent(name)
        return FileManager.default.fileExists(atPath: u.path) ? u : nil
    }

    private func share(_ file: URL) {
        #if targetEnvironment(macCatalyst)
        present(UIDocumentPickerViewController(forExporting: [file], asCopy: true), animated: true)
        #else
        let s = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        anchor(s.popoverPresentationController)
        present(s, animated: true)
        #endif
    }

    private func play(_ file: URL) {
        let p = AVPlayerViewController()
        p.player = AVPlayer(url: file)
        present(p, animated: true) { p.player?.play() }
    }

    // MARK: - نوافذ الصفحة (alert و confirm)

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "حسنًا", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "إلغاء", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "نعم", style: .destructive) { _ in completionHandler(true) })
        present(a, animated: true)
    }

    // MARK: - التنقل

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.scheme == AppSchemeHandler.scheme || url.scheme == "about" || url.scheme == "blob" { return decisionHandler(.allow) }
        decisionHandler(.cancel)
        if ["https", "http", "mailto"].contains(url.scheme?.lowercased() ?? "") { UIApplication.shared.open(url) }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pushInsets()
        #if DEBUG
        SelfTest.pageLoaded(in: self, web: web)
        #endif
    }

    #if DEBUG
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        SelfTest.note("didFail \(error)")
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        SelfTest.note("didFailProvisional \(error)")
    }
    #endif

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        #if DEBUG
        SelfTest.note("web process terminated")
        #endif
        loadHome()
    }
}
