package com.almaateeq.boura;

import android.accessibilityservice.AccessibilityService;
import android.graphics.Rect;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

/**
 * يعرف مكان العنصر الملموس أثناء التسجيل فقط (حدود الزر أو الحقل)،
 * ولا يقرأ النصوص ولا يحفظ أي محتوى.
 */
public class TouchService extends AccessibilityService {
    public static volatile boolean running = false;
    private long lastTextMs = 0;

    @Override protected void onServiceConnected() { running = true; }
    @Override public boolean onUnbind(android.content.Intent i) { running = false; return super.onUnbind(i); }
    @Override public void onDestroy() { running = false; super.onDestroy(); }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        if (!Rec.recording || Rec.paused || e == null) return;
        if (getPackageName().contentEquals(e.getPackageName() == null ? "" : e.getPackageName())) return;
        String k;
        switch (e.getEventType()) {
            case AccessibilityEvent.TYPE_VIEW_CLICKED: k = "tap"; break;
            case AccessibilityEvent.TYPE_VIEW_LONG_CLICKED: k = "hold"; break;
            case AccessibilityEvent.TYPE_VIEW_FOCUSED: k = "focus"; break;
            case AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED: {
                long n = System.currentTimeMillis();
                if (n - lastTextMs < 900) return; // حدث واحد لكل دفعة كتابة
                lastTextMs = n; k = "type"; break;
            }
            default: return;
        }
        AccessibilityNodeInfo src = e.getSource();
        if (src == null) return;
        Rect r = new Rect();
        src.getBoundsInScreen(r);
        Rec.touch(k, r);
    }

    @Override public void onInterrupt() {}
}
