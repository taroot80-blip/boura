package com.almaateeq.boura;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {
    static final String HOST = "https://boura.app/";
    private static final int REQ_CAPTURE = 1, REQ_PERMS = 2;
    private WebView web;
    private JSONObject pendingOpts;
    private SharedPreferences prefs;
    private final Map<String, File> exports = new HashMap<>();
    private Ads ads;
    private android.widget.FrameLayout bannerSlot;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        InAppUpdates.attach(this);
        prefs = getSharedPreferences("boura", MODE_PRIVATE);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#f6f7f5"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "Boura");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serve(r); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (u.startsWith(HOST)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception ignored) {}
                return true;
            }
        });
        // مسافات النظام (الشريط العلوي والسفلي) تُمرَّر إلى الواجهة
        web.setOnApplyWindowInsetsListener((v, ins) -> {
            android.graphics.Insets i = ins.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            float d = getResources().getDisplayMetrics().density;
            // الشريط السفلي يقع تحت البانر، فلا تُضاف مسافته إلى الواجهة
            js("window.setInsets&&setInsets(" + Math.round(i.top / d) + ",0)");
            bannerSlot.setPadding(0, 0, 0, i.bottom);
            return ins;
        });
        getWindow().setDecorFitsSystemWindows(false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        bannerSlot = new android.widget.FrameLayout(this);
        bannerSlot.setBackgroundColor(Color.parseColor("#f6f7f5"));
        android.widget.LinearLayout root = new android.widget.LinearLayout(this);
        root.setOrientation(android.widget.LinearLayout.VERTICAL);
        root.addView(web, new android.widget.LinearLayout.LayoutParams(-1, 0, 1f));
        root.addView(bannerSlot, new android.widget.LinearLayout.LayoutParams(-1, -2));
        setContentView(root);
        ads = new Ads(this, bannerSlot, prefs);
        ads.start();
        String open = getIntent().getStringExtra("open");
        web.loadUrl(HOST + "www/" + (open != null ? "editor.html?id=" + open : "index.html"));
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String open = i.getStringExtra("open");
        if (open != null) web.loadUrl(HOST + "www/editor.html?id=" + open);
    }

    @Override protected void onResume() { super.onResume(); js("window.onResumeApp&&onResumeApp()"); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.onBack?onBack():false", v -> {
            if (!"true".equals(v)) { if (web.canGoBack()) web.goBack(); else finish(); }
        });
    }

    // وضع الجهاز الداكن أو الفاتح، للمظهر التكيفي
    boolean isNight() { return (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES; }
    @Override public void onConfigurationChanged(android.content.res.Configuration c) {
        super.onConfigurationChanged(c);
        js("window.onUiMode&&onUiMode(" + ((c.uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES) + ")");
    }

    void js(String code) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); }); }

    // ---------- الخادم المحلي ----------
    private WebResourceResponse serve(WebResourceRequest r) {
        String u = r.getUrl().toString();
        if (!u.startsWith(HOST)) return null;
        String path = Uri.decode(r.getUrl().getPath() == null ? "/" : r.getUrl().getPath()).substring(1);
        Map<String, String> hdr = new HashMap<>();
        hdr.put("Access-Control-Allow-Origin", "*");
        hdr.put("Cache-Control", "no-cache");
        try {
            if (path.startsWith("www/")) {
                InputStream in = getAssets().open(path);
                return new WebResourceResponse(mime(path), mime(path).startsWith("text") ? "utf-8" : null, 200, "OK", hdr, in);
            }
            if (path.startsWith("rec/")) {
                File f = new File(getFilesDir(), path);
                if (!f.getCanonicalPath().startsWith(new File(getFilesDir(), "rec").getCanonicalPath()) || !f.exists())
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", hdr, new ByteArrayInputStream(new byte[0]));
                long len = f.length(), start = 0, end = len - 1;
                String range = r.getRequestHeaders().get("Range");
                if (range == null) range = r.getRequestHeaders().get("range");
                hdr.put("Accept-Ranges", "bytes");
                if (range != null && range.startsWith("bytes=") && len > 0) {
                    String[] p = range.substring(6).split(",")[0].split("-", -1);
                    String a = p[0].trim(), z = p.length > 1 ? p[1].trim() : "";
                    if (a.isEmpty() && !z.isEmpty()) start = Math.max(0, len - Long.parseLong(z)); // آخر N بايت
                    else {
                        if (!a.isEmpty()) start = Long.parseLong(a);
                        if (!z.isEmpty()) end = Math.min(len - 1, Long.parseLong(z));
                    }
                    if (start > end) {
                        hdr.put("Content-Range", "bytes */" + len);
                        return new WebResourceResponse("text/plain", "utf-8", 416, "Range Not Satisfiable", hdr, new ByteArrayInputStream(new byte[0]));
                    }
                    hdr.put("Content-Range", "bytes " + start + "-" + end + "/" + len);
                    // مهم: WebView يتخطّى بنفسه بايتات البداية من التدفق (InputStreamReader::Seek في Chromium)،
                    // فنسلّمه الملف من أوله حتى نهاية المدى. تخطّيها هنا أيضًا يضاعف الإزاحة فيفشل
                    // فتح الفيديو (جدول moov في آخر ملف MediaRecorder) وتظهر المعاينة سوداء.
                    return new WebResourceResponse(mime(path), null, 206, "Partial Content", hdr, new Limited(new FileInputStream(f), end + 1));
                }
                hdr.put("Content-Length", String.valueOf(len));
                return new WebResourceResponse(mime(path), null, 200, "OK", hdr, new FileInputStream(f));
            }
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", hdr, new ByteArrayInputStream(new byte[0]));
        }
        return null;
    }

    static String mime(String p) {
        p = p.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg")) return "image/jpeg";
        if (p.endsWith(".mp4")) return "video/mp4";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    /** تدفق محدود بعدد بايتات من أول الملف، ويُخبر WebView بالحجم المتاح ليحسب المدى. */
    static class Limited extends InputStream {
        private final InputStream in; private long left;
        Limited(InputStream in, long n) { this.in = in; this.left = n; }
        @Override public int read() throws java.io.IOException { if (left <= 0) return -1; int b = in.read(); if (b >= 0) left--; return b; }
        @Override public int read(byte[] b, int o, int l) throws java.io.IOException {
            if (left <= 0) return -1; int n = in.read(b, o, (int) Math.min(l, left)); if (n > 0) left -= n; return n;
        }
        @Override public long skip(long n) throws java.io.IOException {
            if (n <= 0 || left <= 0) return 0; long k = in.skip(Math.min(n, left)); if (k > 0) left -= k; return k;
        }
        @Override public int available() { return (int) Math.min(left, Integer.MAX_VALUE); }
        @Override public void close() throws java.io.IOException { in.close(); }
    }

    // ---------- الأذونات والتسجيل ----------
    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_CAPTURE) return;
        if (res != RESULT_OK || data == null || pendingOpts == null) { js("window.onCaptureDenied&&onCaptureDenied()"); return; }
        JSONObject o = pendingOpts; pendingOpts = null;
        Intent i = new Intent(this, RecorderService.class).setAction(RecorderService.A_START)
                .putExtra("code", res).putExtra("data", data)
                .putExtra("mic", o.optBoolean("mic", true))
                .putExtra("bubble", o.optBoolean("bubble", true))
                .putExtra("countdown", o.optInt("countdown", 3))
                .putExtra("quality", o.optInt("quality", 1080))
                .putExtra("fps", o.optInt("fps", 60))
                .putExtra("lang", prefs.getString("lang", "ar"));
        startForegroundService(i);
        moveTaskToBack(true);
    }

    @Override public void onRequestPermissionsResult(int req, String[] p, int[] g) {
        super.onRequestPermissionsResult(req, p, g);
        js("window.onResumeApp&&onResumeApp()");
    }

    File recDir() { File d = new File(getFilesDir(), "rec"); //noinspection ResultOfMethodCallIgnored
        d.mkdirs(); return d; }

    static String read(File f) throws Exception {
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] b = new byte[(int) f.length()]; int o = 0, n;
            while (o < b.length && (n = in.read(b, o, b.length - o)) > 0) o += n;
            return new String(b, 0, o, StandardCharsets.UTF_8);
        }
    }

    class Bridge {
        @JavascriptInterface public String state() {
            try {
                JSONObject o = new JSONObject();
                o.put("mic", Perm.hasMic(MainActivity.this));
                o.put("notif", Perm.hasNotif(MainActivity.this));
                o.put("overlay", Settings.canDrawOverlays(MainActivity.this));
                o.put("touch", Perm.touchEnabled(MainActivity.this));
                o.put("touchAvail", BuildConfig.TOUCH);
                o.put("recording", Rec.recording);
                o.put("lang", prefs.getString("lang", "ar"));
                o.put("opts", prefs.getString("opts", "{}"));
                o.put("sdk", android.os.Build.VERSION.SDK_INT);
                o.put("model", android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL);
                try { o.put("dark", isNight()); } catch (Exception ignored) {}
                try { o.put("version", getPackageManager().getPackageInfo(getPackageName(), 0).versionName); } catch (Exception ignored) {}
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }
        @JavascriptInterface public void setLang(String l) { prefs.edit().putString("lang", l).apply(); }
        @JavascriptInterface public void saveOpts(String j) { prefs.edit().putString("opts", j).apply(); }
        @JavascriptInterface public void requestPerms() {
            runOnUiThread(() -> requestPermissions(android.os.Build.VERSION.SDK_INT >= 33
                    ? new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS}
                    : new String[]{Manifest.permission.RECORD_AUDIO}, REQ_PERMS));
        }
        @JavascriptInterface public void openOverlay() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))));
        }
        @JavascriptInterface public void openAppInfo() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))));
        }
        @JavascriptInterface public void openTouch() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        }
        @JavascriptInterface public void startRecording(String opts) {
            runOnUiThread(() -> {
                try { pendingOpts = new JSONObject(opts); } catch (Exception e) { pendingOpts = new JSONObject(); }
                MediaProjectionManager m = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
                startActivityForResult(m.createScreenCaptureIntent(), REQ_CAPTURE);
            });
        }
        @JavascriptInterface public String list() {
            JSONArray a = new JSONArray();
            File[] ds = recDir().listFiles();
            if (ds != null) {
                java.util.Arrays.sort(ds, (x, y) -> y.getName().compareTo(x.getName()));
                for (File d : ds) {
                    File v = new File(d, "screen.mp4");
                    if (!v.exists()) continue;
                    try {
                        JSONObject o = new JSONObject();
                        o.put("id", d.getName()); o.put("size", v.length()); o.put("time", v.lastModified());
                        File ev = new File(d, "events.json");
                        if (ev.exists()) { JSONObject e = new JSONObject(read(ev)); o.put("duration", e.optDouble("duration", 0)); o.put("touches", e.optJSONArray("touches") == null ? 0 : e.optJSONArray("touches").length()); }
                        o.put("thumb", new File(d, "thumb.jpg").exists());
                        File pj = new File(d, "project.json");
                        if (pj.exists()) o.put("title", new JSONObject(read(pj)).optString("title", ""));
                        a.put(o);
                    } catch (Exception ignored) {}
                }
            }
            return a.toString();
        }
        @JavascriptInterface public String load(String id) {
            try {
                File d = new File(recDir(), id);
                JSONObject o = new JSONObject();
                o.put("id", id);
                o.put("events", new JSONObject(read(new File(d, "events.json"))));
                File pj = new File(d, "project.json");
                if (pj.exists()) o.put("settings", new JSONObject(read(pj)));
                o.put("url", HOST + "rec/" + id + "/screen.mp4");
                return o.toString();
            } catch (Exception e) { return "null"; }
        }
        @JavascriptInterface public void save(String id, String json) {
            try { RecorderService.write(new File(new File(recDir(), id), "project.json"), json); } catch (Exception ignored) {}
        }
        @JavascriptInterface public void remove(String id) {
            File d = new File(recDir(), id);
            try { if (d.getCanonicalPath().startsWith(recDir().getCanonicalPath() + File.separator)) RecorderService.deleteDir(d); } catch (Exception ignored) {}
        }
        // التصدير على دفعات Base64 ثم الحفظ في «الأفلام/Boura»
        @JavascriptInterface public String exportBegin() {
            String t = "x" + System.nanoTime();
            File f = new File(getCacheDir(), t + ".bin");
            //noinspection ResultOfMethodCallIgnored
            f.delete();
            exports.put(t, f);
            return t;
        }
        @JavascriptInterface public boolean exportChunk(String t, String b64) {
            File f = exports.get(t); if (f == null) return false;
            try (FileOutputStream o = new FileOutputStream(f, true)) { o.write(Base64.decode(b64, Base64.DEFAULT)); return true; }
            catch (Exception e) { return false; }
        }
        @JavascriptInterface public String exportEnd(String t, String name, String mime) {
            File f = exports.remove(t); if (f == null) return "";
            try {
                String ext = mime.contains("mp4") ? ".mp4" : ".webm";
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.Video.Media.DISPLAY_NAME, name + ext);
                cv.put(MediaStore.Video.Media.MIME_TYPE, mime.contains("mp4") ? "video/mp4" : "video/webm");
                cv.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Boura");
                cv.put(MediaStore.Video.Media.IS_PENDING, 1);
                Uri uri = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, cv);
                if (uri == null) return "";
                try (OutputStream o = getContentResolver().openOutputStream(uri); FileInputStream in = new FileInputStream(f)) {
                    byte[] buf = new byte[1 << 16]; int n; while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
                }
                cv.clear(); cv.put(MediaStore.Video.Media.IS_PENDING, 0);
                getContentResolver().update(uri, cv, null, null);
                //noinspection ResultOfMethodCallIgnored
                f.delete();
                if (ads != null) ads.afterExport();
                return uri.toString();
            } catch (Exception e) { return ""; }
        }
        @JavascriptInterface public void share(String uri) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND).setType("video/*").putExtra(Intent.EXTRA_STREAM, Uri.parse(uri)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(i, null));
            });
        }
        @JavascriptInterface public void openVideo(String uri) {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse(uri), "video/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "—", Toast.LENGTH_SHORT).show(); }
            });
        }
        @JavascriptInterface public void vibrate(int ms) {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v != null) v.vibrate(VibrationEffect.createOneShot(ms, 80));
        }
        @JavascriptInterface public void keepScreenOn(boolean on) {
            runOnUiThread(() -> { if (on) getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
        }
    }
}
