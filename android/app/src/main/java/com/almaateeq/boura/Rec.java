package com.almaateeq.boura;

import android.graphics.Rect;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** حالة التسجيل المشتركة بين الخدمة وتتبّع اللمس والواجهة. */
public final class Rec {
    private Rec() {}

    public static volatile boolean recording = false;
    public static volatile boolean paused = false;
    public static volatile String currentId = null;
    static long startMs = 0, pausedAt = 0, pausedTotal = 0;
    static int screenW = 1080, screenH = 2400;
    private static final JSONArray touches = new JSONArray();

    static synchronized void begin(String id, int sw, int sh) {
        currentId = id; screenW = sw; screenH = sh;
        startMs = SystemClock.elapsedRealtime(); pausedTotal = 0; paused = false;
        while (touches.length() > 0) touches.remove(0);
        recording = true;
    }

    static synchronized double now() {
        long n = paused ? pausedAt : SystemClock.elapsedRealtime();
        return (n - startMs - pausedTotal) / 1000.0;
    }

    static synchronized void setPaused(boolean p) {
        if (p && !paused) { paused = true; pausedAt = SystemClock.elapsedRealtime(); }
        else if (!p && paused) { paused = false; pausedTotal += SystemClock.elapsedRealtime() - pausedAt; }
    }

    /** يسجّل لمسة على عنصر: مركزه وحجمه نسبةً إلى الشاشة. */
    static synchronized void touch(String type, Rect r) {
        if (!recording || paused || r == null || r.width() <= 0 || r.height() <= 0) return;
        try {
            double t = now();
            JSONObject o = new JSONObject();
            o.put("t", Math.round(t * 1000) / 1000.0);
            o.put("x", r.exactCenterX() / screenW);
            o.put("y", r.exactCenterY() / screenH);
            o.put("w", (double) r.width() / screenW);
            o.put("h", (double) r.height() / screenH);
            o.put("k", type);
            // تجاهل الحدث المكرر على العنصر نفسه خلال 150ms
            if (touches.length() > 0) {
                JSONObject last = touches.getJSONObject(touches.length() - 1);
                if (t - last.getDouble("t") < 0.15 && Math.abs(last.getDouble("x") - o.getDouble("x")) < 0.01
                        && Math.abs(last.getDouble("y") - o.getDouble("y")) < 0.01) return;
            }
            touches.put(o);
        } catch (JSONException ignored) {}
    }

    static synchronized JSONArray end() {
        recording = false; paused = false;
        JSONArray copy = new JSONArray();
        for (int i = 0; i < touches.length(); i++) copy.put(touches.opt(i));
        return copy;
    }
}
