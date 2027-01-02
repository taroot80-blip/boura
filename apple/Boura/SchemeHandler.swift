import WebKit

/// يخدّم صفحات التطبيق وفيديوهات المكتبة من أصل واحد (boura://app) مع دعم الطلبات الجزئية (Range) اللازمة لتقديم الفيديو وترجيعه.
final class AppSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "boura"
    static let origin = "boura://app"

    private let web: URL
    private var live = Set<ObjectIdentifier>()
    private let queue = DispatchQueue(label: "boura.files", qos: .userInitiated)

    init(web: URL) { self.web = web }

    private static let types: [String: String] = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
        "json": "application/json", "woff2": "font/woff2", "ttf": "font/ttf", "png": "image/png", "jpg": "image/jpeg",
        "svg": "image/svg+xml", "mp4": "video/mp4", "m4v": "video/mp4", "mov": "video/quicktime", "webm": "video/webm",
    ]

    /// /www/... من حزمة التطبيق، و/rec/... من مكتبة التسجيلات؛ ولا شيء خارجهما
    private func resolve(_ url: URL) -> URL? {
        let parts = url.path.split(separator: "/", omittingEmptySubsequences: true).map(String.init)
        guard let first = parts.first, parts.count > 1, !parts.contains("..") else { return nil }
        let base: URL
        switch first {
        case "www": base = web
        case "rec": base = Library.root
        default: return nil
        }
        let file = parts.dropFirst().reduce(base) { $0.appendingPathComponent($1) }.standardizedFileURL
        guard file.path.hasPrefix(base.standardizedFileURL.path + "/") else { return nil }
        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: file.path, isDirectory: &isDir), !isDir.boolValue else { return nil }
        return file
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let file = resolve(url),
              let total = (try? FileManager.default.attributesOfItem(atPath: file.path))?[.size] as? NSNumber else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let size = total.int64Value
        var start: Int64 = 0, end = size - 1, status = 200
        if let r = task.request.value(forHTTPHeaderField: "Range"), r.hasPrefix("bytes="), size > 0 {
            let p = r.dropFirst(6).split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
            if p.count == 2 {
                if p[0].isEmpty, let n = Int64(p[1]) {            // آخر n بايت
                    start = max(0, size - n)
                } else if let a = Int64(p[0]) {
                    start = a
                    if let b = Int64(p[1]) { end = min(b, size - 1) }
                }
                guard start <= end, start < size else {
                    let h = ["Content-Range": "bytes */\(size)", "Access-Control-Allow-Origin": "*"]
                    if let resp = HTTPURLResponse(url: url, statusCode: 416, httpVersion: "HTTP/1.1", headerFields: h) {
                        task.didReceive(resp)
                        task.didFinish()
                    } else {
                        task.didFailWithError(URLError(.badServerResponse))
                    }
                    return
                }
                status = 206
            }
        }
        let length = max(0, end - start + 1)
        var headers = [
            "Content-Type": Self.types[file.pathExtension.lowercased()] ?? "application/octet-stream",
            "Content-Length": String(length), "Accept-Ranges": "bytes",
            "Access-Control-Allow-Origin": "*", "Cache-Control": "no-cache",
        ]
        if status == 206 { headers["Content-Range"] = "bytes \(start)-\(end)/\(size)" }
        guard let resp = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else {
            task.didFailWithError(URLError(.badServerResponse))
            return
        }
        let key = ObjectIdentifier(task)
        live.insert(key)
        task.didReceive(resp)
        // القراءة على دفعات في الخلفية، والتسليم على الخيط الرئيسي ما دام الطلب قائمًا
        queue.async { [weak self] in
            guard let self = self else { return }
            var failed = false
            if length > 0 {
                do {
                    let fh = try FileHandle(forReadingFrom: file)
                    defer { try? fh.close() }
                    try fh.seek(toOffset: UInt64(start))
                    var left = length
                    while left > 0 {
                        let chunk = try autoreleasepool { try fh.read(upToCount: Int(min(left, 512 * 1024))) } ?? Data()
                        if chunk.isEmpty { break }
                        left -= Int64(chunk.count)
                        var alive = true
                        DispatchQueue.main.sync {
                            alive = self.live.contains(key)
                            if alive { task.didReceive(chunk) }
                        }
                        if !alive { return }
                    }
                } catch {
                    failed = true
                }
            }
            DispatchQueue.main.sync {
                guard self.live.remove(key) != nil else { return }
                if failed { task.didFailWithError(URLError(.cannotOpenFile)) } else { task.didFinish() }
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        live.remove(ObjectIdentifier(task))
    }
}
