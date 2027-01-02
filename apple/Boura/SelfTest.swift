#if DEBUG
import WebKit

/// فحص آلي في نسخة التجربة فقط: يُشغَّل حين يُعطى مسار فيديو في متغير البيئة BOURA_SELFTEST،
/// فيستورده ويفتحه في المحرر ويجرّب التسجيل من اللوحة والحفظ، ثم يكتب النتيجة في Documents/selftest.json.
enum SelfTest {
    private static var stage = 0

    static func pageLoaded(in vc: WebViewController, web: WKWebView) {
        guard let path = ProcessInfo.processInfo.environment["BOURA_SELFTEST"], !path.isEmpty else { return }
        let page = web.url?.lastPathComponent ?? ""
        NSLog("BOURA-SELFTEST loaded %@ stage %d", web.url?.absoluteString ?? "-", stage)
        if stage == 0, page == "index.html" {
            stage = 1
            vc.importFile(URL(fileURLWithPath: path))
        } else if stage == 1, page == "editor.html" {
            stage = 2
            DispatchQueue.main.asyncAfter(deadline: .now() + 6) { run(web) }
        }
    }

    static func note(_ text: String) { NSLog("BOURA-SELFTEST %@", text) }

    private static func write(_ text: String) {
        NSLog("BOURA-SELFTEST result %@", text)
        let f = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("selftest.json")
        try? text.data(using: .utf8)?.write(to: f)
    }

    private static func run(_ web: WKWebView) {
        let body = """
        const out = { err: null };
        try {
          out.dur = vid.duration; out.vw = vid.videoWidth; out.vh = vid.videoHeight; out.ready = vid.readyState;
          out.cv = [cv.width, cv.height]; out.mr = !!window.MediaRecorder; out.cap = !!cv.captureStream;
          out.rvfc = !!vid.requestVideoFrameCallback; out.mime = pickMime('mp4').mime || null;
          try { cv.toDataURL(); out.tainted = false; } catch (e) { out.tainted = String(e); }
          const mr = new MediaRecorder(cv.captureStream(30), out.mime ? { mimeType: out.mime } : {});
          const ch = []; mr.ondataavailable = e => e.data.size && ch.push(e.data);
          mr.start(500);
          try { await vid.play(); } catch (e) { out.playErr = String(e); }
          await new Promise(r => setTimeout(r, 2500));
          await new Promise(r => { mr.onstop = r; mr.stop(); });
          vid.pause(); out.t = vid.currentTime;
          const blob = new Blob(ch, { type: out.mime || 'video/mp4' }); out.recBytes = blob.size;
          const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result.slice(fr.result.indexOf(',') + 1)); fr.onerror = rej; fr.readAsDataURL(blob.slice(0, blob.size)); });
          out.sizes = {};
          for (const n of [1000, 60000, 300000, 1400000]) { const k = Boura.exportBegin(); out.sizes[n] = String(Boura.exportChunk(k, 'QUJD'.repeat(n / 4))); Boura.exportEnd(k, 'size-' + n, 'video/mp4'); }
          out.b64len = b64.length; out.b64ok = /^[A-Za-z0-9+/]*={0,2}$/.test(b64);
          const tok = Boura.exportBegin(); out.chunk = Boura.exportChunk(tok, b64); out.uri = Boura.exportEnd(tok, 'selftest', out.mime || 'video/mp4');
          out.list = JSON.parse(Boura.list()).length; out.state = JSON.parse(Boura.state()).platform;
        } catch (e) { out.err = String(e); }
        return JSON.stringify(out);
        """
        web.callAsyncJavaScript(body, arguments: [:], in: nil, in: .page) { result in
            switch result {
            case .success(let v): write((v as? String) ?? "{\"err\":\"no result\"}")
            case .failure(let e): write("{\"err\":\"js failure\",\"detail\":\(String(reflecting: String(describing: e)))}")
            }
        }
    }
}
#endif
