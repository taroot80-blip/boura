// اللغة والجسر مع أندرويد (ومحاكاة له عند فتح الصفحات في متصفح للتجربة)
(function () {
  const STR = {
    tagline: ['سجّل شاشتك، وكبّر ما يهمّ بانتقال ناعم', 'Record your screen, then zoom where it matters'],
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
    noTouches: ['لم تُلتقط لمسات في هذا التسجيل. أضف التكبير يدويًا من المحرر.', 'No taps were captured in this recording. Add zooms manually in the editor.'],
    expT: ['صدّر الفيديو', 'Export video'], expRes: ['الدقة', 'Resolution'], expGo: ['ابدأ التصدير', 'Start export'],
    expInfo: ['يُصدَّر بسرعة التشغيل العادية؛ أبقِ الشاشة مفتوحة حتى ينتهي.', 'Exports in real time — keep the screen on until it finishes.'],
    exporting: ['يصدّر…', 'Exporting…'],
    fxT: ['المؤثرات في الفيديو', 'Video effects'],
    step1: ['١ · رسم المؤثرات', '1 · Rendering'], step2: ['٢ · الحفظ في المعرض', '2 · Saving'], elapsed: ['المنقضي', 'Elapsed'], remain: ['المتبقي تقريبًا', 'Remaining'],
    lTapSize: ['حجم دوائر اللمس', 'Ripple size'], small: ['صغير', 'Small'], medium: ['متوسط', 'Medium'], large: ['كبير', 'Large'],
    lFmt: ['صيغة التصدير', 'Export format'], lQ: ['جودة التصدير', 'Export quality'], qHigh: ['عالية', 'High'], qMid: ['متوازنة', 'Balanced'], qSmall: ['حجم صغير', 'Small file'],
    hMp4: ['H.264 — يعمل في كل الأجهزة', 'H.264 — plays everywhere'], hHevc: ['H.265 — نحو نصف الحجم بالجودة نفسها', 'H.265 — about half the size'],
    hWebm: ['VP9 — صغير ومناسب للمواقع', 'VP9 — small, web-friendly'], hAv1: ['AV1 — أصغر حجم', 'AV1 — smallest file'],
    notSup: ['غير مدعوم في هذا الهاتف، سيُصدَّر MP4', 'Not supported here; MP4 will be used'], fxD: ['اختر قبل التسجيل، ويمكن تعديلها بعده', 'Pick before recording; edit later'],
    cAuto: ['تكبير تلقائي', 'Auto-zoom'], cFollow: ['تتبّع اللمسات', 'Follow taps'], cTaps: ['دوائر اللمس', 'Tap ripples'], c3d: ['حركة ثلاثية الأبعاد', '3D motion'],
    cBlur: ['تمويه الحركة', 'Motion blur'], cSpot: ['بقعة الضوء', 'Spotlight'], cShadow: ['ظل', 'Shadow'],
    lZoom: ['درجة التكبير', 'Zoom'], lSpeed: ['سرعة الانتقال', 'Speed'], fast: ['سريع', 'Fast'], mid: ['متوسط', 'Medium'], calm: ['هادئ', 'Calm'],
    lTap: ['أثر اللمسة', 'Tap effect'], sRipple: ['دوائر', 'Ripple'], sDouble: ['موجتان', 'Double'], sPulse: ['نبضة', 'Pulse'], sBurst: ['شرارة', 'Burst'],
    tFx: ['المؤثرات', 'Effects'], angle: ['زاوية الميلان', 'Tilt angle'], spotOff: ['بلا', 'Off'], spotZoom: ['أثناء التكبير', 'While zoomed'], spotAlways: ['دائمًا', 'Always'],
    spotSize: ['حجم البقعة', 'Spot size'], theme: ['اللوحة', 'Theme'], version: ['الإصدار', 'Version'],
    thTasweeq: ['التسويقي', 'Marketing'], thGold: ['الذهبي', 'Gold'], thDark: ['الداكن', 'Dark'], thLight: ['الفاتح', 'Light'], saving: ['يحفظ في المعرض…', 'Saving to gallery…'],
    saved: ['حُفظ في المعرض: الأفلام/Boura ✓', 'Saved to Movies/Boura ✓'], share: ['شارك', 'Share'], open: ['افتح', 'Open'], done: ['تمّ', 'Done'],
    cLaser: ['مؤشر ليزر', 'Laser pointer'], cLens: ['مكبّرة', 'Magnifier'], tPtr: ['المؤشر', 'Pointer'],
    tiltDir: ['جهة الميلان', 'Tilt side'], dAuto: ['تلقائي', 'Auto'], dRight: ['الزاوية اليمنى', 'Right corner'], dLeft: ['الزاوية اليسرى', 'Left corner'],
    tiltWhen: ['متى يميل', 'Tilt when'], pitch: ['ميل الزاوية لأعلى وأسفل', 'Corner tilt up/down'],
    laserColor: ['لون الليزر', 'Laser colour'], laserSize: ['حجم الليزر', 'Laser size'],
    lensType: ['نوع العدسة', 'Lens type'], lNormal: ['عادية', 'Normal'], lFish: ['عين السمكة', 'Fisheye'],
    lensLook: ['شكل المكبّرة', 'Magnifier look'], lkBare: ['تكبير فقط', 'Zoom only'], lkGlass: ['زجاجية', 'Glass'], lkHandle: ['بمقبض', 'Handle'], lkHand: ['مقبض ويد', 'Handle + hand'],
    lensSize: ['حجم المكبّرة', 'Magnifier size'], lensPower: ['قوة التكبير', 'Magnification'],
    pathDraw: ['ارسم مسار المؤشر بإصبعك', 'Draw the pointer path'], pathStop: ['أوقف الرسم', 'Stop drawing'], pathClear: ['امسح المسار', 'Clear path'],
    pathHint: ['المؤشر يتبع لمساتك تلقائيًا. ولمسار خاص: اضغط «ارسم» ثم حرّك إصبعك على المعاينة، والفيديو يمشي ما دام إصبعك عليها.', 'The pointer follows your taps. For a custom path, press Draw and drag on the preview; the video plays while your finger is down.'],
    pathOn: ['حرّك إصبعك على المعاينة', 'Drag on the preview'],
    modeAuto: ['تلقائي', 'Auto'], modeMan: ['يدوي', 'Manual'], modeAutoOn: ['المظهر يتبع وضع الجهاز الداكن والفاتح', 'Theme follows the device'], modeManOn: ['المظهر يدوي: اختر اللوحة بزرّها', 'Manual theme: pick with the palette button'],
    cancel: ['إلغاء', 'Cancel'], expFail: ['تعذّر التصدير', 'Export failed'], vidFail: ['تعذّر فتح هذا التسجيل. أعد التسجيل من جديد.', 'This recording could not be opened. Please record again.'], trimHint: ['اسحب المقبضين الذهبيين للقص', 'Drag the gold handles to trim'],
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
      state: () => JSON.stringify({ version: '1.5.0', mic: true, notif: true, overlay: true, touch: mock.touch, touchAvail: localStorage.touchAvail !== '0', recording: false, lang: localStorage.lang || 'ar', opts: localStorage.opts || '{}' }),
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
  // أجهزة أبل: لا تسجيل من داخل التطبيق، بل يُستورد تسجيل مسجّل الجهاز
  if (st.platform === 'apple') {
    document.documentElement.classList.add('apple');
    Object.assign(STR, {
      tagline: ['استورد تسجيل شاشتك، وكبّر ما يهمّ بانتقال ناعم', 'Import your screen recording, then zoom where it matters'],
      record: ['استورد تسجيل شاشة', 'Import a screen recording'],
      h1: ['سجّل شاشتك بمسجّل الجهاز (مركز التحكم، أو ⇧⌘5 في ماك).', 'Record your screen with the system recorder (Control Center, or ⇧⌘5 on Mac).'],
      h2: ['اضغط «استورد تسجيل شاشة» واختر التسجيل.', 'Tap “Import a screen recording” and pick it.'],
      saved: ['حُفظ في ملفات التطبيق: بؤرة/Boura ✓', 'Saved to the app’s files: Boura ✓']
    });
  }
  applyLang(st.lang);
  // اللوحات الأربع والخطوط
  const THEMES = ['tasweeq', 'gold', 'dark', 'light'], TN = { tasweeq: 'thTasweeq', gold: 'thGold', dark: 'thDark', light: 'thLight' };
  const FONTS = [['tajawal', 'تجوال', 'Tajawal'], ['cairo', 'القاهرة', 'Cairo'], ['almarai', 'المراعي', 'Almarai'], ['changa', 'شانغا', 'Changa'], ['amiri', 'أميري', 'Amiri'], ['noto', 'النسخ', 'Noto Naskh Arabic'], ['el', 'المسيري', 'El Messiri'], ['markazi', 'مركزي', 'Markazi Text']];
  let theme = localStorage.theme || 'tasweeq', font = localStorage.font || 'tajawal';
  // المظهر: تكيفي يتبع وضع الجهاز (داكن/فاتح) أو يدوي بزر اللوحات الأربع
  const DARKS = ['gold', 'dark'], mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  let mode = localStorage.themeMode || 'manual', sysDark = 'dark' in st ? !!st.dark : !!(mq && mq.matches);
  const autoTheme = () => sysDark ? (localStorage.themeDark || 'dark') : (localStorage.themeLight || 'tasweeq');
  const applyLook = () => {
    if (mode === 'auto') theme = autoTheme();
    document.documentElement.dataset.theme = theme; document.documentElement.dataset.font = font;
    document.querySelectorAll('[data-themename]').forEach(e => e.textContent = T(TN[theme]));
    document.querySelectorAll('[data-fontname]').forEach(e => e.textContent = (FONTS.find(f => f[0] === font) || FONTS[0])[1]);
    document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  };
  // زر اللوحات: في الوضع التكيفي يغيّر لوحة الوضع الحالي فقط (داكنتان أو فاتحتان)، وفي اليدوي يدور على الأربع
  window.cycleTheme = () => {
    if (mode === 'auto') { const set = sysDark ? DARKS : THEMES.filter(x => !DARKS.includes(x)); theme = set[(set.indexOf(theme) + 1) % set.length]; }
    else theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    localStorage.theme = theme; localStorage[DARKS.includes(theme) ? 'themeDark' : 'themeLight'] = theme;
    applyLook(); try { Boura.vibrate(12); } catch {}
  };
  window.setThemeMode = m => { mode = m === 'auto' ? 'auto' : 'manual'; localStorage.themeMode = mode; if (mode === 'manual') theme = localStorage.theme || theme; applyLook(); toast(T(mode === 'auto' ? 'modeAutoOn' : 'modeManOn')); try { Boura.vibrate(12); } catch {} };
  window.onUiMode = d => { sysDark = !!d; applyLook(); };
  if (mq && !('dark' in st)) mq.addEventListener('change', e => window.onUiMode(e.matches));
  window.openFonts = () => {
    document.querySelectorAll('.fontMenu').forEach(m => m.remove());
    const m = document.createElement('div'); m.className = 'fontMenu';
    m.innerHTML = FONTS.map(f => `<button data-f="${f[0]}" class="${f[0] === font ? 'on' : ''}" style="font-family:'${f[2]}'"><span>${f[1]} — بؤرة</span><small>${f[2]}</small></button>`).join('');
    document.body.appendChild(m);
    const prev = window.onBack; window.onBack = () => { m.remove(); window.onBack = prev; return true; };
    m.querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); font = b.dataset.f; localStorage.font = font; applyLook(); m.remove(); window.onBack = prev; });
    setTimeout(() => document.addEventListener('click', function cl(ev) { if (!m.contains(ev.target)) { m.remove(); window.onBack = prev; document.removeEventListener('click', cl); } }), 0);
  };
  applyLook(); document.addEventListener('DOMContentLoaded', applyLook);
  window.appVersion = st.version || '';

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
