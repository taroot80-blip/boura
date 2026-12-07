package com.almaateeq.boura;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.OvershootInterpolator;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Locale;

/** فقاعة عائمة صغيرة: عدّ تنازلي ثم مؤقّت، وتنفتح بلمسة على «إيقاف مؤقت» و«إنهاء». */
class Bubble {
    interface Listener { void onStop(); void onPause(boolean pause); }

    private final Context c;
    private final WindowManager wm;
    private final Listener l;
    private final String lang;
    private final Handler h = new Handler(Looper.getMainLooper());
    private LinearLayout root;
    private TextView dot, time, pauseBtn, stopBtn, big;
    private WindowManager.LayoutParams lp;
    private boolean open = false, paused = false;
    private final Typeface font;

    Bubble(Context c, String lang, Listener l) {
        this.c = c; this.l = l; this.lang = lang;
        wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
        Typeface f;
        try { f = Typeface.createFromAsset(c.getAssets(), "www/fonts/Tajawal-Bold.ttf"); } catch (Exception e) { f = Typeface.DEFAULT_BOLD; }
        font = f;
    }

    private int dp(float v) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics())); }
    private String t(String ar, String en) { return "en".equals(lang) ? en : ar; }

    private TextView pill(String s, int bg, int fg) {
        TextView v = new TextView(c);
        v.setText(s); v.setTextColor(fg); v.setTypeface(font); v.setTextSize(14); v.setGravity(Gravity.CENTER);
        v.setPadding(dp(14), 0, dp(14), 0); v.setMinHeight(dp(40));
        GradientDrawable g = new GradientDrawable(); g.setColor(bg); g.setCornerRadius(dp(20)); v.setBackground(g);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(40));
        p.setMarginStart(dp(6)); v.setLayoutParams(p);
        return v;
    }

    void show() {
        root = new LinearLayout(c);
        root.setOrientation(LinearLayout.HORIZONTAL);
        root.setGravity(Gravity.CENTER_VERTICAL);
        root.setPadding(dp(8), dp(6), dp(8), dp(6));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xE6173A2B); bg.setCornerRadius(dp(26)); bg.setStroke(dp(1), 0x88C8963E);
        root.setBackground(bg);
        root.setElevation(dp(8));

        big = new TextView(c);
        big.setTypeface(font); big.setTextColor(0xFFF2C14E); big.setTextSize(30); big.setGravity(Gravity.CENTER);
        big.setLayoutParams(new LinearLayout.LayoutParams(dp(56), dp(56)));
        root.addView(big);

        dot = new TextView(c);
        dot.setText("●"); dot.setTextColor(0xFFEF4444); dot.setTextSize(14); dot.setVisibility(View.GONE);
        root.addView(dot);
        time = new TextView(c);
        time.setTypeface(font); time.setTextColor(Color.WHITE); time.setTextSize(15);
        time.setPadding(dp(6), 0, dp(4), 0); time.setVisibility(View.GONE);
        root.addView(time);
        pauseBtn = pill(t("إيقاف مؤقت", "Pause"), 0xFF2D6A4F, Color.WHITE);
        stopBtn = pill(t("■ إنهاء", "■ Stop"), 0xFFEF4444, Color.WHITE);
        pauseBtn.setVisibility(View.GONE); stopBtn.setVisibility(View.GONE);
        root.addView(pauseBtn); root.addView(stopBtn);
        pauseBtn.setOnClickListener(v -> { paused = !paused; l.onPause(paused); });
        stopBtn.setOnClickListener(v -> l.onStop());

        lp = new WindowManager.LayoutParams(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        int sw = c.getResources().getDisplayMetrics().widthPixels;
        lp.x = sw - dp(96); lp.y = dp(140);
        drag();
        wm.addView(root, lp);
        root.setScaleX(.6f); root.setScaleY(.6f); root.setAlpha(0f);
        root.animate().scaleX(1).scaleY(1).alpha(1).setDuration(320).setInterpolator(new OvershootInterpolator(1.6f)).start();
    }

    private void drag() {
        root.setOnTouchListener(new View.OnTouchListener() {
            float sx, sy; int ox, oy; boolean moved;
            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN: sx = e.getRawX(); sy = e.getRawY(); ox = lp.x; oy = lp.y; moved = false; return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = e.getRawX() - sx, dy = e.getRawY() - sy;
                        if (Math.abs(dx) + Math.abs(dy) > dp(6)) moved = true;
                        if (moved) { lp.x = ox + (int) dx; lp.y = oy + (int) dy; wm.updateViewLayout(root, lp); }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!moved && time.getVisibility() == View.VISIBLE) toggle();
                        else if (moved) snap();
                        return true;
                }
                return false;
            }
        });
    }

    private void snap() {
        int sw = c.getResources().getDisplayMetrics().widthPixels;
        int target = lp.x + root.getWidth() / 2 < sw / 2 ? dp(8) : sw - root.getWidth() - dp(8);
        ValueAnimator a = ValueAnimator.ofInt(lp.x, target);
        a.setDuration(260); a.setInterpolator(new OvershootInterpolator(1.2f));
        a.addUpdateListener(an -> { if (root == null) return; lp.x = (int) an.getAnimatedValue(); try { wm.updateViewLayout(root, lp); } catch (Exception ignored) {} });
        a.start();
    }

    private void toggle() {
        open = !open;
        pauseBtn.setVisibility(open ? View.VISIBLE : View.GONE);
        stopBtn.setVisibility(open ? View.VISIBLE : View.GONE);
        if (open) for (View v : new View[]{pauseBtn, stopBtn}) { v.setScaleX(.7f); v.setScaleY(.7f); v.animate().scaleX(1).scaleY(1).setDuration(220).setInterpolator(new OvershootInterpolator(2f)).start(); }
        h.post(this::snap);
        if (open) h.postDelayed(() -> { if (open) toggle(); }, 5000);
    }

    void countdown(int n, Runnable then) {
        if (n <= 0) { big.setVisibility(View.GONE); then.run(); return; }
        big.setText(String.format(Locale.US, "%d", n));
        big.setScaleX(1.6f); big.setScaleY(1.6f); big.setAlpha(0f);
        big.animate().scaleX(1).scaleY(1).alpha(1).setDuration(380).setInterpolator(new OvershootInterpolator(2f)).start();
        h.postDelayed(() -> countdown(n - 1, then), 1000);
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (root == null) return;
            int s = (int) Math.max(0, Rec.now());
            time.setText(String.format(Locale.US, "%02d:%02d", s / 60, s % 60));
            dot.setAlpha(paused ? 1f : (dot.getAlpha() > .5f ? .25f : 1f));
            h.postDelayed(this, 500);
        }
    };

    void startTimer() {
        big.setVisibility(View.GONE);
        dot.setVisibility(View.VISIBLE); time.setVisibility(View.VISIBLE);
        h.post(tick);
        h.post(this::snap);
    }

    void setPaused(boolean p) {
        paused = p;
        pauseBtn.setText(p ? t("متابعة ▶", "Resume ▶") : t("إيقاف مؤقت", "Pause"));
        dot.setTextColor(p ? 0xFFF2C14E : 0xFFEF4444);
    }

    void hide() {
        h.removeCallbacksAndMessages(null);
        if (root != null) { try { wm.removeView(root); } catch (Exception ignored) {} root = null; }
    }
}
