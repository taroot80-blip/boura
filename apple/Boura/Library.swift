import AVFoundation
import UIKit

/// مكتبة التسجيلات داخل مجلد التطبيق: Documents/rec/<id>/{screen.mp4|mov, events.json, project.json, thumb.jpg}
enum Library {
    static let root: URL = {
        let d = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("rec", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()

    static let exports: URL = {
        let d = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Boura", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()

    /// المعرّف أرقام وحروف وشرطة فقط، فلا يخرج المسار عن مجلد المكتبة
    static func dir(_ id: String) -> URL? {
        guard !id.isEmpty, id.range(of: "^[A-Za-z0-9_-]+$", options: .regularExpression) != nil else { return nil }
        return root.appendingPathComponent(id, isDirectory: true)
    }

    static func video(in d: URL) -> URL? {
        for n in ["screen.mp4", "screen.mov", "screen.m4v"] {
            let u = d.appendingPathComponent(n)
            if FileManager.default.fileExists(atPath: u.path) { return u }
        }
        return nil
    }

    static func readJSON(_ u: URL) -> [String: Any]? {
        guard let d = try? Data(contentsOf: u) else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }

    static func list() -> [[String: Any]] {
        let fm = FileManager.default
        let ids = ((try? fm.contentsOfDirectory(atPath: root.path)) ?? []).sorted(by: >)
        var out: [[String: Any]] = []
        for id in ids {
            guard let d = dir(id), let v = video(in: d) else { continue }
            let at = (try? fm.attributesOfItem(atPath: v.path)) ?? [:]
            var o: [String: Any] = ["id": id]
            o["size"] = (at[.size] as? NSNumber)?.int64Value ?? 0
            o["time"] = Int64(((at[.modificationDate] as? Date) ?? Date()).timeIntervalSince1970 * 1000)
            if let e = readJSON(d.appendingPathComponent("events.json")) {
                o["duration"] = e["duration"] as? Double ?? 0
                o["touches"] = (e["touches"] as? [Any])?.count ?? 0
            }
            o["thumb"] = fm.fileExists(atPath: d.appendingPathComponent("thumb.jpg").path)
            if let p = readJSON(d.appendingPathComponent("project.json")), let t = p["title"] as? String { o["title"] = t }
            out.append(o)
        }
        return out
    }

    static func load(_ id: String) -> [String: Any]? {
        guard let d = dir(id), let v = video(in: d), let e = readJSON(d.appendingPathComponent("events.json")) else { return nil }
        var o: [String: Any] = ["id": id, "events": e]
        if let p = readJSON(d.appendingPathComponent("project.json")) { o["settings"] = p }
        o["url"] = "\(AppSchemeHandler.origin)/rec/\(id)/\(v.lastPathComponent)"
        return o
    }

    static func save(_ id: String, json: String) {
        guard let d = dir(id), FileManager.default.fileExists(atPath: d.path) else { return }
        try? json.data(using: .utf8)?.write(to: d.appendingPathComponent("project.json"), options: .atomic)
    }

    static func remove(_ id: String) {
        guard let d = dir(id) else { return }
        try? FileManager.default.removeItem(at: d)
    }

    /// ينسخ فيديو تسجيل الشاشة إلى المكتبة ويجهّز بياناته وصورته المصغّرة. يعيد المعرّف أو nil.
    static func importVideo(from src: URL) -> String? {
        let ext = src.pathExtension.lowercased()
        guard ["mp4", "mov", "m4v"].contains(ext) else { return nil }
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyyMMdd-HHmmss"
        let id = "r" + f.string(from: Date())
        guard let d = dir(id) else { return nil }
        let fm = FileManager.default
        do {
            try fm.createDirectory(at: d, withIntermediateDirectories: true)
            let dst = d.appendingPathComponent("screen." + ext)
            try fm.copyItem(at: src, to: dst)
            let asset = AVURLAsset(url: dst)
            guard let track = asset.tracks(withMediaType: .video).first else { throw CocoaError(.fileReadCorruptFile) }
            let size = track.naturalSize.applying(track.preferredTransform)
            let duration = CMTimeGetSeconds(asset.duration)
            guard duration.isFinite, duration > 0 else { throw CocoaError(.fileReadCorruptFile) }
            let events: [String: Any] = [
                "duration": duration, "videoW": Int(abs(size.width).rounded()), "videoH": Int(abs(size.height).rounded()),
                "touches": [Any](), "imported": true,
            ]
            try JSONSerialization.data(withJSONObject: events).write(to: d.appendingPathComponent("events.json"), options: .atomic)
            let gen = AVAssetImageGenerator(asset: asset)
            gen.appliesPreferredTrackTransform = true
            gen.maximumSize = CGSize(width: 480, height: 480)
            if let cg = try? gen.copyCGImage(at: CMTime(seconds: min(1, duration / 2), preferredTimescale: 600), actualTime: nil),
               let jpg = UIImage(cgImage: cg).jpegData(compressionQuality: 0.8) {
                try? jpg.write(to: d.appendingPathComponent("thumb.jpg"), options: .atomic)
            }
            return id
        } catch {
            try? fm.removeItem(at: d)
            return nil
        }
    }
}
