package com.almaateeq.boura;

import android.app.Activity;
import android.content.SharedPreferences;
import android.view.Gravity;
import android.widget.FrameLayout;

import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * إعلانات AdMob لبؤرة:
 * - موافقة UMP قبل أي طلب إعلان، وتصنيف المحتوى G.
 * - بانر أسفل الشاشة.
 * - إعلان بيني بعد اكتمال التصدير فقط (فاصل طبيعي)، مرة كل 3 دقائق على الأكثر،
 *   ولا يظهر عند فتح التطبيق أو الخروج منه.
 * - نافذة تقييم Google Play بعد نجاح التصدير الثاني، مرة واحدة.
 */
final class Ads {
    static final String BANNER = "ca-app-pub-3387103384174605/1982630965";      // boura_banner_home
    static final String INTERSTITIAL = "ca-app-pub-3387103384174605/9669549293"; // boura_interstitial_after_export
    private static final String T_BANNER = "ca-app-pub-3940256099942544/9214589741";
    private static final String T_INTER = "ca-app-pub-3940256099942544/1033173712";
    private static final long GAP_MS = 3 * 60 * 1000L;

    private final Activity act;
    private final FrameLayout slot;
    private final SharedPreferences prefs;
    private final AtomicBoolean started = new AtomicBoolean(false);
    private InterstitialAd inter;
    private long lastShown = 0;

    Ads(Activity a, FrameLayout bannerSlot, SharedPreferences p) { act = a; slot = bannerSlot; prefs = p; }

    private static boolean test() { return BuildConfig.DEBUG; }

    void start() {
        ConsentInformation ci = UserMessagingPlatform.getConsentInformation(act);
        ci.requestConsentInfoUpdate(act, new ConsentRequestParameters.Builder().build(),
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(act, err -> { if (ci.canRequestAds()) init(); }),
                err -> { if (ci.canRequestAds()) init(); });
        if (ci.canRequestAds()) init();
    }

    private void init() {
        if (!started.compareAndSet(false, true)) return;
        MobileAds.setRequestConfiguration(new RequestConfiguration.Builder()
                .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_G)
                .setTagForChildDirectedTreatment(RequestConfiguration.TAG_FOR_CHILD_DIRECTED_TREATMENT_UNSPECIFIED)
                .build());
        new Thread(() -> {
            MobileAds.initialize(act, s -> {});
            act.runOnUiThread(() -> { loadBanner(); loadInter(); });
        }).start();
    }

    private void loadBanner() {
        AdView v = new AdView(act);
        v.setAdUnitId(test() ? T_BANNER : BANNER);
        float d = act.getResources().getDisplayMetrics().density;
        int w = (int) (act.getResources().getDisplayMetrics().widthPixels / d);
        v.setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(act, w));
        v.setAdListener(new AdListener() {
            @Override public void onAdFailedToLoad(LoadAdError e) { slot.removeAllViews(); }
        });
        slot.removeAllViews();
        slot.addView(v, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER_HORIZONTAL));
        v.loadAd(new AdRequest.Builder().build());
    }

    private void loadInter() {
        InterstitialAd.load(act, test() ? T_INTER : INTERSTITIAL, new AdRequest.Builder().build(),
                new InterstitialAdLoadCallback() {
                    @Override public void onAdLoaded(InterstitialAd ad) { inter = ad; }
                    @Override public void onAdFailedToLoad(LoadAdError e) { inter = null; }
                });
    }

    /** يُستدعى بعد نجاح التصدير وحفظ الفيديو. */
    void afterExport() {
        act.runOnUiThread(() -> {
            int n = prefs.getInt("exports", 0) + 1;
            prefs.edit().putInt("exports", n).apply();
            if (n == 2 && !prefs.getBoolean("reviewAsked", false)) { askReview(); return; }
            long now = System.currentTimeMillis();
            if (inter == null || now - lastShown < GAP_MS) return;
            InterstitialAd ad = inter; inter = null;
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override public void onAdDismissedFullScreenContent() { loadInter(); }
                @Override public void onAdFailedToShowFullScreenContent(com.google.android.gms.ads.AdError e) { loadInter(); }
            });
            lastShown = now;
            ad.show(act);
        });
    }

    private void askReview() {
        prefs.edit().putBoolean("reviewAsked", true).apply();
        ReviewManager m = ReviewManagerFactory.create(act);
        m.requestReviewFlow().addOnCompleteListener(t -> {
            if (!t.isSuccessful()) return;
            ReviewInfo info = t.getResult();
            m.launchReviewFlow(act, info);
        });
    }
}
