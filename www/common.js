// اللغة والجسر مع أندرويد (ومحاكاة له عند فتح الصفحات في متصفح للتجربة)
(function () {
  const STR = {
    tagline: ['سجّل شاشتك، ويكبّر الفيديو تلقائيًا حيث تلمس', 'Record your screen — it zooms in wherever you tap'],
    record: ['ابدأ التسجيل', 'Start recording'],
    recording: ['يسجّل الآن…', 'Recording…'],
    setup: ['جهّز بؤرة مرة واحدة', 'One-time setup'],
    setupDone: ['كل شيء جاهز ✓', 'All set ✓'],
    pMic: ['الميكروفون والإشعارات', 'Microphone & notifications'],
    pMicD: ['لتسجيل صوتك وإظهار أزرار الإيقاف', 'For your voice and the stop controls'],
    pTouch: ['تتبّع اللمسات', 'Tap tracking'],
    pTouchD: ['ليعرف أين تلمس فيكبّر هناك', 'So it knows where to zoom'],
    pBubble: ['الفقاعة العائمة', 'Floating bubble'],
    pBubbleD: ['زر صغير لإنهاء التسجيل من أي مكان', 'A tiny stop button over any app'],
    enable: ['فعّل', 'Enable'], enabled: ['مفعّل', 'On'],
    options: ['إعدادات التسجيل', 'Recording options'],
    oMic: ['سجّل صوتي', 'Record my voice'], oBubble: ['أظهر الفقاعة', 'Show bubble'],
    countdown: ['العدّ قبل البدء', 'Countdown'], none: ['بلا', 'Off'],
    quality: ['الدقة', 'Quality'], native: ['الأصلية', 'Native'], fps: ['الإطارات', 'Frame rate'],
    tabRec: ['سجّل', 'Record'], tabLib: ['تسجيلاتي', 'Library'], tabAbout: ['بؤرة', 'About'],
    libEmpty: ['لا توجد تسجيلات بعد. اضغط «ابدأ التسجيل» ثم المس الأزرار في أي تطبيق.', 'No recordings yet. Tap “Start recording”, then use any app.'],
    taps: ['لمسة', 'taps'], del: ['حذف', 'Delete'], delQ: ['يُحذف هذا التسجيل نهائيًا. متابعة؟', 'Delete this recording permanently?'],
    captureDenied: ['لم يبدأ التسجيل لأن إذن التقاط الشاشة رُفض', 'Recording did not start: screen capture was declined'],
    touchTitle: ['فعّل «تتبّع اللمسات»', 'Turn on “Tap tracking”'],
    touchWhy: ['يعرف بؤرة مكان الزر الذي تلمسه أثناء التسجيل فقط، ليكبّر الفيديو عليه. لا يقرأ النصوص ولا يحفظ ما تكتبه.', 'Boura only reads where the tapped button is, while recording, to zoom there. It never reads or stores what you type.'],
    touchS1: ['اضغط «افتح الإعدادات» واختر «بؤرة: تتبّع اللمسات» من التطبيقات المثبّتة.', 'Tap “Open settings” and pick “Boura: Tap tracking” under installed apps.'],
    touchS2: ['شغّل المفتاح ووافق على التنبيه.', 'Turn it on and accept the prompt.'],
    touchS3: ['ارجع إلى بؤرة؛ ستجد الحالة «مفعّل».', 'Come back — it will show “On”.'],
    touchNote: ['إن ظهر المفتاح رماديًا مكتوبًا عليه «إعداد مقيّد»: افتح «معلومات التطبيق» ثم القائمة ⋮ في الأعلى واختر «السماح بالإعدادات المقيدة»، ثم أعد المحاولة.', 'If the switch is grey (“Restricted setting”): open App info → ⋮ menu → “Allow restricted settings”, then try again.'],
    openSettings: ['افتح الإعدادات', 'Open settings'], appInfo: ['معلومات التطبيق', 'App info'], later: ['لاحقًا', 'Later'],
    aboutT: ['تسجيل يشرح نفسه', 'Recordings that explain themselves'],
    f1: ['تكبير تلقائي على كل لمسة، بانتقال ناعم', 'Auto-zoom on every tap, smoothly'],
    f2: ['دوائر لمس واضحة يراها المشاهد', 'Clear tap ripples your viewers can follow'],
    f3: ['خلفيات وإطار هاتف أنيق جاهز للنشر', 'Backgrounds and a sleek phone frame'],
    f4: ['قصّ وتصدير بدقة 1080p للمشاركة فورًا', 'Trim and export 1080p, ready to share'],
    how: ['ثلاث خطوات', 'Three steps'],
    h1: ['اضغط «ابدأ التسجيل» واسمح بالتقاط الشاشة.', 'Tap “Start recording” and allow screen capture.'],
    h2: ['استعمل أي تطبيق كالمعتاد، وأنهِ من الفقاعة.', 'Use any app as usual; stop from the bubble.'],
    h3: ['عدّل التكبير في المحرر ثم صدّر وشارك.', 'Tweak zooms in the editor, export, share.'],
    lang: ['اللغة', 'Language'], by: ['تصميم وتطوير: محمد علي المعاتيق', 'Made by Mohammad Ali Almaateeq'],
    // المحرر
    back: ['رجوع', 'Back'], export: ['صدّر', 'Export'], loading: ['جارٍ تحميل التسجيل…', 'Loading recording…'],
    tZoom: ['التكبير', 'Zoom'], tTaps: ['اللمسات', 'Taps'], tBg: ['الخلفية', 'Background'], tFrame: ['الإطار', 'Frame'],
    autoZoom: ['تكبير تلقائي من اللمسات', 'Auto-zoom from taps'], zScale: ['درجة التكبير', 'Zoom level'], zSpeed: ['مدة الانتقال', 'Transition'],
    zFollow: ['انتقل بين اللمسات داخل التكبير', 'Pan between taps while zoomed'],
    regen: ['أعد التوليد من اللمسات', 'Rebuild from taps'], addZoom: ['＋ تكبير هنا', '＋ Zoom here'],
    segN: ['مقطع تكبير', 'zoom clips'], segHint: ['المس مقطعًا في الخط الزمني لتعديله', 'Tap a clip on the timeline to edit it'],
    noSegs: ['لا يوجد تكبير. حرّك المؤشر الأبيض واضغط «تكبير هنا».', 'No zooms yet. Move the playhead and tap “Zoom here”.'],
    selSeg: ['المقطع المحدد', 'Selected clip'], focusHere: ['ركّز على آخر لمسة', 'Focus on last tap'],
    showTaps: ['أظهر دوائر اللمس', 'Show tap ripples'], tapColor: ['لون الدوائر', 'Ripple color'], tapSize: ['حجم الدوائر', 'Ripple size'],
    padding: ['الهامش', 'Padding'], radius: ['استدارة الزوايا', 'Corner radius'], shadow: ['الظل', 'Shadow'], aspect: ['أبعاد الفيديو', 'Aspect ratio'],
    frame: ['إطار الهاتف', 'Phone frame'], fNone: ['بلا', 'None'], fDark: ['داكن', 'Dark'], fLight: ['فاتح', 'Light'], fGold: ['ذهبي', 'Gold'],
    original: ['الأصل', 'Original'],
    noTouches: ['لم تُلتقط لمسات في هذا التسجيل (تتبّع اللمسات كان مطفأ). أضف التكبير يدويًا.', 'No taps were captured (tap tracking was off). Add zooms manually.'],
    expT: ['صدّر الفيديو', 'Export video'], expRes: ['الدقة', 'Resolution'], expGo: ['ابدأ التصدير', 'Start export'],
    expInfo: ['يُصدَّر بسرعة التشغيل العادية؛ أبقِ الشاشة مفتوحة حتى ينتهي.', 'Exports in real time — keep the screen on until it finishes.'],
    exporting: ['يصدّر…', 'Exporting…'], saving: ['يحفظ في المعرض…', 'Saving to gallery…'],
    saved: ['حُفظ في المعرض: الأفلام/Boura ✓', 'Saved to Movies/Boura ✓'], share: ['شارك', 'Share'], open: ['افتح', 'Open'], done: ['تمّ', 'Done'],
    cancel: ['إلغاء', 'Cancel'], expFail: ['تعذّر التصدير', 'Export failed'], trimHint: ['اسحب المقبضين الذهبيين للقص', 'Drag the gold handles to trim'],
  };
  let lang = 'ar';
  window.T = k => (STR[k] || [k, k])[lang === 'en' ? 1 : 0];
  window.getLang = () => lang;
  window.applyLang = l => {
    lang = l === 'en' ? 'en' : 'ar';
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
    document.querySelectorAll('[data-t]').forEach(e => e.textContent = T(e.dataset.t));
  };

  // جسر وهمي للتجربة في المتصفح
  if (!window.Boura) {
    const mock = { lang: 'ar', opts: '{}', touch: false };
    window.Boura = {
      state: () => JSON.stringify({ mic: true, notif: true, overlay: true, touch: mock.touch, recording: false, lang: localStorage.lang || 'ar', opts: localStorage.opts || '{}' }),
      setLang: l => localStorage.lang = l, saveOpts: j => localStorage.opts = j,
      requestPerms() {}, openOverlay() {}, openTouch() { mock.touch = true; }, openAppInfo() {},
      startRecording() { toast('(تجربة) يبدأ التسجيل'); },
      list: () => JSON.stringify([{ id: 'demo', size: 3e7, time: Date.now(), duration: 14, touches: 6, thumb: true }]),
      load: id => { const x = new XMLHttpRequest(); x.open('GET', '../test/' + id + '/events.json', false); x.send(); let s = null; try { s = JSON.parse(localStorage['p_' + id]); } catch {} return JSON.stringify({ id, events: JSON.parse(x.responseText), settings: s, url: '../test/' + id + '/screen.mp4' }); },
      save: (id, j) => localStorage['p_' + id] = j, remove() {},
      exportBegin: () => 't', exportChunk: () => true, exportEnd: () => 'content://demo', share() {}, openVideo() {}, vibrate() {}, keepScreenOn() {}
    };
  }
  const st = JSON.parse(Boura.state());
  applyLang(st.lang);

  window.toast = (m, bad) => { document.querySelectorAll('.toast').forEach(t => t.remove()); const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 3800); };
  window.setInsets = (t, b) => { document.documentElement.style.setProperty('--top', t + 'px'); document.documentElement.style.setProperty('--bot', b + 'px'); };
  window.tick = () => { try { Boura.vibrate(12); } catch {} };
  window.fmtT = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(1).padStart(4, '0'); };
  window.fmtD = t => { t = Math.round(t || 0); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  window.sheet = (html, onClose) => {
    const bg = document.createElement('div'); bg.className = 'sheetBg';
    const sh = document.createElement('div'); sh.className = 'sheet'; sh.innerHTML = html;
    const close = () => { bg.remove(); sh.remove(); window.onBack = prevBack; onClose && onClose(); };
    const prevBack = window.onBack;
    window.onBack = () => { close(); return true; };
    bg.onclick = close; document.body.append(bg, sh); sh.close = close; return sh;
  };
})();
