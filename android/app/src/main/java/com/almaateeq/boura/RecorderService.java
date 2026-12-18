package com.almaateeq.boura;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.MediaMetadataRetriever;
import android.media.MediaRecorder;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.WindowManager;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** خدمة التسجيل: تلتقط الشاشة والميكروفون إلى MP4 وتدير الفقاعة العائمة والإشعار. */
public class RecorderService extends Service {
    static final String CH = "boura_rec";
    static final int NID = 77;
    static final String A_START = "start", A_STOP = "stop", A_PAUSE = "pause", A_RESUME = "resume";

    private MediaProjection projection;
    private VirtualDisplay display;
    private MediaRecorder recorder;
    private Bubble bubble;
    private File dir;
    private boolean mic;
    private int vw, vh;
    private final Handler h = new Handler(Looper.getMainLooper());
    private boolean started = false;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent in, int flags, int startId) {
        String a = in == null ? null : in.getAction();
        if (A_START.equals(a)) start(in);
        else if (A_STOP.equals(a)) stop();
        else if (A_PAUSE.equals(a)) pause(true);
        else if (A_RESUME.equals(a)) pause(false);
        return START_NOT_STICKY;
    }

    private void start(Intent in) {
        if (started) return;
        started = true;
        mic = in.getBooleanExtra("mic", true) && Perm.hasMic(this);
        int quality = in.getIntExtra("quality", 1080);
        int fps = in.getIntExtra("fps", 60);
        int countdown = in.getIntExtra("countdown", 3);
        boolean wantBubble = in.getBooleanExtra("bubble", true);
        lang = in.getStringExtra("lang");
        if (lang == null) lang = "ar";

        channel();
        int type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
        if (mic) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
        try {
            startForeground(NID, notif(false), type);
        } catch (Exception e) {
            // إن رُفض نوع الميكروفون نكمل بلا صوت
            mic = false;
            startForeground(NID, notif(false), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        }

        int code = in.getIntExtra("code", 0);
        Intent data = in.getParcelableExtra("data");
        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        try {
            projection = mpm.getMediaProjection(code, data);
        } catch (Exception e) { fail(t("تعذّر بدء التقاط الشاشة", "Could not start screen capture")); return; }
        if (projection == null) { fail(t("لم يُمنح إذن التقاط الشاشة", "Screen capture was not allowed")); return; }
        projection.registerCallback(new MediaProjection.Callback() {
            @Override public void onStop() { h.post(RecorderService.this::stop); }
        }, h);

        // أبعاد الشاشة الحقيقية
        WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        Rect b = wm.getMaximumWindowMetrics().getBounds();
        int sw = b.width(), sh = b.height();
        DisplayMetrics dm = getResources().getDisplayMetrics();

        String id = new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date());
        dir = new File(getFilesDir(), "rec/" + id);
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();

        int[] tries = quality <= 0 ? new int[]{Math.min(sw, sh), 1080, 720} : new int[]{quality, 1080, 720};
        Exception last = null;
        for (int q : tries) {
            try { prepare(sw, sh, q, fps, dm.densityDpi); last = null; break; }
            catch (Exception e) { last = e; releaseRecorder(); }
        }
        if (last != null || recorder == null) { fail(t("هذا الهاتف لم يقبل إعدادات التسجيل", "This phone rejected the recording settings")); return; }

        final String fid = id;
        Runnable go = () -> {
            try {
                display = projection.createVirtualDisplay("boura", vw, vh, dm.densityDpi,
                        DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, recorder.getSurface(), null, null);
                recorder.start();
                Rec.begin(fid, sw, sh);
                if (bubble != null) bubble.startTimer();
                updateNotif();
            } catch (Exception e) { fail(t("تعذّر بدء التسجيل", "Recording failed to start")); }
        };
        if (wantBubble && Settings.canDrawOverlays(this)) {
            bubble = new Bubble(this, lang, new Bubble.Listener() {
                @Override public void onStop() { stop(); }
                @Override public void onPause(boolean p) { pause(p); }
            });
            bubble.show();
            bubble.countdown(countdown, go);
        } else {
            h.postDelayed(go, countdown * 1000L);
        }
    }

    private String lang = "ar";
    private String t(String ar, String en) { return "en".equals(lang) ? en : ar; }

    private void prepare(int sw, int sh, int q, int fps, int dpi) throws Exception {
        float s = Math.min(1f, (float) q / Math.min(sw, sh));
        vw = Math.round(sw * s / 16f) * 16;
        vh = Math.round(sh * s / 16f) * 16;
        recorder = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(this) : new MediaRecorder();
        if (mic) recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
        recorder.setVideoSource(MediaRecorder.VideoSource.SURFACE);
        recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
        recorder.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
        recorder.setVideoSize(vw, vh);
        recorder.setVideoFrameRate(fps);
        recorder.setVideoEncodingBitRate((int) Math.min(24_000_000L, (long) vw * vh * fps / 10));
        if (mic) {
            recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            recorder.setAudioEncodingBitRate(160_000);
            recorder.setAudioSamplingRate(48_000);
        }
        recorder.setOutputFile(new File(dir, "screen.mp4").getAbsolutePath());
        recorder.prepare();
    }

    private void pause(boolean p) {
        if (recorder == null || !Rec.recording) return;
        try {
            if (p && !Rec.paused) { recorder.pause(); Rec.setPaused(true); }
            else if (!p && Rec.paused) { recorder.resume(); Rec.setPaused(false); }
        } catch (Exception ignored) {}
        if (bubble != null) bubble.setPaused(Rec.paused);
        updateNotif();
    }

    private boolean stopping = false;
    private void stop() {
        if (stopping) return;
        stopping = true;
        boolean wasRecording = Rec.recording;
        double duration = Rec.now();
        JSONArray touches = Rec.end();
        if (bubble != null) { bubble.hide(); bubble = null; }
        boolean ok = false;
        try { if (recorder != null && wasRecording) { recorder.stop(); ok = true; } } catch (Exception ignored) {}
        releaseRecorder();
        if (display != null) { display.release(); display = null; }
        if (projection != null) { try { projection.stop(); } catch (Exception ignored) {} projection = null; }
        String id = dir == null ? null : dir.getName();
        if (ok && id != null) {
            try {
                JSONObject ev = new JSONObject();
                ev.put("touches", touches);
                ev.put("duration", duration);
                ev.put("videoW", vw); ev.put("videoH", vh);
                ev.put("screenW", Rec.screenW); ev.put("screenH", Rec.screenH);
                ev.put("touchTracking", TouchService.running);
                ev.put("mic", mic);
                write(new File(dir, "events.json"), ev.toString());
                thumb();
            } catch (Exception ignored) {}
            openEditor(id);
        } else if (dir != null) {
            deleteDir(dir);
            if (wasRecording) Toast.makeText(this, t("التسجيل قصير جدًا ولم يُحفظ", "Recording too short; not saved"), Toast.LENGTH_LONG).show();
        }
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void thumb() {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(new File(dir, "screen.mp4").getAbsolutePath());
            Bitmap bm = r.getFrameAtTime(500_000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            if (bm != null) {
                Bitmap sm = Bitmap.createScaledBitmap(bm, 270, Math.round(270f * bm.getHeight() / bm.getWidth()), true);
                try (FileOutputStream o = new FileOutputStream(new File(dir, "thumb.jpg"))) { sm.compress(Bitmap.CompressFormat.JPEG, 82, o); }
            }
        } catch (Exception ignored) {
        } finally { try { r.release(); } catch (Exception ignored) {} }
    }

    private void openEditor(String id) {
        Intent i = new Intent(this, MainActivity.class).putExtra("open", id)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        try { startActivity(i); } catch (Exception ignored) {}
        // إشعار احتياطي إن منع النظام فتح التطبيق من الخلفية
        PendingIntent pi = PendingIntent.getActivity(this, 2, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new Notification.Builder(this, CH).setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(t("التسجيل جاهز ✓", "Recording ready ✓"))
                .setContentText(t("المس لفتحه في المحرر وإضافة التكبير", "Tap to open it in the editor"))
                .setContentIntent(pi).setAutoCancel(true).build();
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NID + 1, n);
    }

    private void fail(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
        Rec.end();
        if (bubble != null) { bubble.hide(); bubble = null; }
        releaseRecorder();
        if (projection != null) { try { projection.stop(); } catch (Exception ignored) {} }
        if (dir != null) deleteDir(dir);
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void releaseRecorder() {
        if (recorder != null) { try { recorder.reset(); recorder.release(); } catch (Exception ignored) {} recorder = null; }
    }

    private void channel() {
        NotificationChannel c = new NotificationChannel(CH, t("التسجيل", "Recording"), NotificationManager.IMPORTANCE_LOW);
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(c);
    }

    private Notification notif(boolean live) {
        PendingIntent stop = PendingIntent.getService(this, 10, new Intent(this, RecorderService.class).setAction(A_STOP), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent pr = PendingIntent.getService(this, 11, new Intent(this, RecorderService.class).setAction(Rec.paused ? A_RESUME : A_PAUSE), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = new Notification.Builder(this, CH).setSmallIcon(R.drawable.ic_stat).setOngoing(true)
                .setContentTitle(live ? (Rec.paused ? t("التسجيل متوقف مؤقتًا", "Recording paused") : t("بؤرة تسجّل الشاشة", "Boura is recording")) : t("يستعد للتسجيل…", "Getting ready…"))
                .setContentText(t("أنهِ التسجيل من هنا أو من الفقاعة", "Stop here or from the bubble"))
                .setColor(0xFF2D6A4F);
        if (live) {
            b.setUsesChronometer(!Rec.paused).setWhen(System.currentTimeMillis() - (long) (Rec.now() * 1000));
            b.addAction(new Notification.Action.Builder(null, Rec.paused ? t("متابعة", "Resume") : t("إيقاف مؤقت", "Pause"), pr).build());
            b.addAction(new Notification.Action.Builder(null, t("إنهاء وحفظ", "Stop & save"), stop).build());
        }
        return b.build();
    }

    private void updateNotif() { ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NID, notif(true)); }

    static void write(File f, String s) throws Exception {
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(s.getBytes("UTF-8")); }
    }

    static void deleteDir(File d) {
        File[] fs = d.listFiles();
        if (fs != null) for (File f : fs) { if (f.isDirectory()) deleteDir(f); else //noinspection ResultOfMethodCallIgnored
            f.delete(); }
        //noinspection ResultOfMethodCallIgnored
        d.delete();
    }

    @Override public void onDestroy() {
        if (Rec.recording) stop();
        super.onDestroy();
    }
}
