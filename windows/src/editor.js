const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const api = window.bu2ra, E = window.Engine;
const dir = new URLSearchParams(location.search).get('dir');
const vid = $('#vid'), camv = $('#camv'), cv = $('#cv'), ctx = cv.getContext('2d', { alpha: false });
let proj, ev, S, P, G, dur = 0, hasCam = false, selId = null, exporting = false;
let videos = [], extras = []; // الشاشة الأولى وما بعدها
const undoStack = [];

function toast(msg, bad) { const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 4000); }
const fmtT = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(1).padStart(4, '0'); };

// ---------------- التحميل ----------------
async function init() {
  try { proj = await api.loadProject(dir); } catch (e) { toast('تعذّر فتح التسجيل', true); return; }
  ev = proj.events; hasCam = !!proj.cameraUrl;
  $('#pname').textContent = ev.sourceName ? proj.name + ' — ' + ev.sourceName : proj.name;
  vid.src = proj.screenUrl;
  if (hasCam) camv.src = proj.cameraUrl;
  // الشاشات الإضافية عند التسجيل على أكثر من شاشة
  videos = [{ el: vid, off: 0 }];
  (proj.extraUrls || []).forEach((u, k) => {
    const v = document.createElement('video'); v.src = u; v.muted = true; v.preload = 'auto'; v.playsInline = true;
    extras.push({ el: v, off: (ev.offsets && ev.offsets[k + 1]) || 0 }); videos.push(extras[extras.length - 1]);
  });
  await Promise.all(extras.map(x => new Promise(r => { x.el.onloadeddata = r; x.el.onerror = r; setTimeout(r, 4000); })));
  await new Promise((res, rej) => { vid.onloadedmetadata = res; vid.onerror = () => rej(new Error('video')); }).catch(() => toast('تعذّر قراءة ملف الفيديو', true));
  dur = isFinite(vid.duration) && vid.duration > 0 ? vid.duration : ev.duration;
  const D0 = E.defaultSettings({ duration: dur });
  S = proj.settings || D0;
  S.fx = Object.assign({}, D0.fx, S.fx || {}); S.path = S.path || [];
  S.cursor = Object.assign({}, D0.cursor, S.cursor || {});
  S.trim.end = Math.min(S.trim.end || dur, dur);
  if (!proj.settings && ev.prefs) {
    const pr = ev.prefs;
    S.zoom.auto = pr.autoZoom !== false;
    if (pr.smooth === false) S.cursor.smooth = 0;
    if (pr.zoomScale) S.zoom.scale = pr.zoomScale;
    if (pr.trans) S.zoom.trans = pr.trans;
    if (pr.smoothVal != null && pr.smooth !== false) S.cursor.smooth = pr.smoothVal;
    if (pr.cursorSize) S.cursor.size = pr.cursorSize;
    if (pr.exportQ) S.exportQ = pr.exportQ;
    if (pr.follow === false) S.zoom.follow = false;
    if (pr.cursorStyle) S.cursor.style = pr.cursorStyle;
    if (pr.click) S.cursor.click = pr.click;
    if (pr.keys === false) S.keys.show = false;
    if (pr.hideSys === false) S.cursor.show = false; // مؤشر ويندوز موجود في الفيديو، فلا نرسم ثانيًا
    if (pr.bg === false) { S.padding = 0; S.radius = 0; S.shadow = 0; }
    if (pr.fmt) S.exportFmt = pr.fmt;
    if (pr.motion3d) S.fx.motion3d = true;
    if (pr.blur === false) { S.fx.blurCam = false; S.fx.blurCursor = false; }
    if (pr.spot) S.fx.spot = 'zoom';
    if (pr.laser) S.fx.laser = true;
    if (pr.lens) S.fx.lens = true;
    if (pr.sound) S.cursor.sound = true;
  }
  if (!proj.settings && S.zoom.auto) S.segments = E.autoSegments(ev, S, dur);
  $('#pinfo').innerHTML = `<span dir="ltr">${fmtT(dur)}</span> · <span dir="ltr">${vid.videoWidth}×${vid.videoHeight}</span> · ${(ev.clicks || []).length} نقرة` + (extras.length ? ` · ${extras.length + 1} شاشات` : '');
  G = E.geometry(ev, videos);
  if (!hasCam) { $('#noCam').hidden = false; $('#camCtl').hidden = true; }
  if (ev.hookOk === false || !(ev.clicks || []).length) toast('لم تُلتقط نقرات في هذا التسجيل؛ أضف التكبير يدويًا بزر «تكبير هنا»');
  rebuild(); bindUI(); syncUI(); sizeCanvas(); renderTimeline();
  const qt = new URLSearchParams(location.search).get('t');
  vid.currentTime = qt ? +qt : (S.trim.start || 0);
  if (new URLSearchParams(location.search).get('tab')) switchTab(new URLSearchParams(location.search).get('tab'));
  $('#loading').remove();
  if (new URLSearchParams(location.search).get('export')) { openExport(); runExport(); }
  requestAnimationFrame(loop);
}

function rebuild() { P = E.buildPath(ev, S, dur, G); }
let saveT = null;
function changed(opts = {}) {
  if (opts.path !== false) rebuild();
  if (opts.tl !== false) renderTimeline();
  clearTimeout(saveT); saveT = setTimeout(() => api.saveSettings({ dir, settings: S }), 500);
}
function pushUndo() { undoStack.push(JSON.stringify(S)); if (undoStack.length > 60) undoStack.shift(); $('#undo').disabled = false; }
function undo() { if (!undoStack.length) return; S = JSON.parse(undoStack.pop()); $('#undo').disabled = !undoStack.length; syncUI(); sizeCanvas(); changed(); }

// ---------------- اللوحة ----------------
function sizeCanvas() {
  // دقة المعاينة تتبع حجم النافذة: 720 للنوافذ العادية و1080 للشاشات الكبيرة
  const st = cv.parentElement, big = Math.min(st.clientWidth, st.clientHeight) * (window.devicePixelRatio || 1) > 950;
  const { W, H } = E.outputSize(S.aspect, big ? 1080 : 720, vid.videoWidth, vid.videoHeight);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
}
let tiltPv = 0; // أثناء تحريك منزلق الزاوية تظهر الإمالة كاملة حتى خارج التكبير
function draw(t) { E.drawFrame(ctx, cv.width, cv.height, t, { videos, cam: hasCam ? camv : null, ev, s: S, P, camOffset: ev.camOffset, force3d: performance.now() < tiltPv }); }

function loop() {
  if (!exporting) {
    const t = vid.currentTime;
    if (!vid.paused && t >= S.trim.end - 0.02) { vid.pause(); camv.pause(); vid.currentTime = S.trim.end; setPlayIcon(); }
    if (hasCam) syncCam(t, !vid.paused);
    syncExtras(t, !vid.paused);
    if (!vid.paused) clickSounds(t);
    draw(t);
    $('#time').textContent = fmtT(t - S.trim.start) + ' / ' + fmtT(S.trim.end - S.trim.start);
    placePlayhead(t);
  }
  requestAnimationFrame(loop);
}
function syncExtras(t, playing) {
  for (const x of extras) {
    const et = t - x.off; if (et < 0) continue;
    if (Math.abs(x.el.currentTime - et) > 0.15) x.el.currentTime = et;
    if (playing && x.el.paused) x.el.play().catch(() => {}); else if (!playing && !x.el.paused) x.el.pause();
  }
}
// صوت النقر: نقرة قصيرة عند كل نقرة في الفيديو (تُسمع وتُصدَّر)
let lastSoundT = -1;
function clickSounds(t) {
  if (!S.cursor.sound || !actx) { lastSoundT = t; return; }
  if (lastSoundT < 0 || t < lastSoundT || t - lastSoundT > 0.5) { lastSoundT = t; return; }
  for (const c of ev.clicks || []) if (c.t > lastSoundT && c.t <= t) tickSound();
  lastSoundT = t;
}
function tickSound() {
  const n = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(1900, n); o.frequency.exponentialRampToValueAtTime(700, n + 0.05);
  g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(0.35, n + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, n + 0.07);
  o.connect(g); g.connect(sfxOut); o.start(n); o.stop(n + 0.09);
}
function syncCam(t, playing) {
  const ct = t - (ev.camOffset || 0);
  if (ct < 0) return;
  if (Math.abs(camv.currentTime - ct) > 0.2) camv.currentTime = ct;
  if (playing && camv.paused) camv.play().catch(() => {}); else if (!playing && !camv.paused) camv.pause();
}

// ---------------- الصوت ----------------
let actx = null, gainOut = null, expDest = null, sfxOut = null;
function ensureAudio() {
  if (actx) return; actx = new AudioContext();
  const src = actx.createMediaElementSource(vid);
  gainOut = actx.createGain(); src.connect(gainOut); gainOut.connect(actx.destination);
  expDest = actx.createMediaStreamDestination(); src.connect(expDest);
  sfxOut = actx.createGain(); sfxOut.connect(expDest); sfxOut.connect(actx.destination);
}

function setPlayIcon() { $('#play').textContent = vid.paused ? '▶' : '❚❚'; }
function togglePlay() {
  if (exporting) return; ensureAudio(); actx.resume();
  if (vid.paused) { if (vid.currentTime >= S.trim.end - 0.05 || vid.currentTime < S.trim.start) vid.currentTime = S.trim.start; vid.play(); }
  else { vid.pause(); camv.pause(); extras.forEach(x => x.el.pause()); }
  setPlayIcon();
}

// ---------------- الخط الزمني ----------------
const tl = $('#tl');
const pxPerSec = () => tl.clientWidth / dur;
const xToT = x => Math.max(0, Math.min(dur, x / pxPerSec()));
function placePlayhead(t) { $('#ph').style.left = (t * pxPerSec()) + 'px'; }

function renderTimeline() {
  const w = tl.clientWidth, pps = w / dur;
  // المسطرة
  const step = [1, 2, 5, 10, 15, 30, 60, 120].find(s => s * pps > 70) || 300;
  let h = ''; for (let t = 0; t <= dur; t += step) h += `<span style="left:${t * pps}px">${fmtT(t).replace(/\.\d$/, '')}</span>`;
  $('#ruler').innerHTML = h;
  // النقرات
  const lc = $('#laneClicks'); lc.querySelectorAll('.ck').forEach(e => e.remove());
  (ev.clicks || []).forEach(c => { const e = document.createElement('i'); e.className = 'ck'; e.style.left = c.t * pps + 'px'; lc.appendChild(e); });
  // التكبير
  const lz = $('#laneZoom'); lz.querySelectorAll('.zs').forEach(e => e.remove());
  S.segments.forEach(g => {
    const e = document.createElement('div'); e.className = 'zs' + (g.id === selId ? ' sel' : '') + (g.auto ? '' : ' man');
    e.style.left = g.start * pps + 'px'; e.style.width = Math.max(14, (g.end - g.start) * pps) + 'px';
    e.innerHTML = `<span class="h a"></span>${(g.end - g.start) * pps > 56 ? '🔍 ×' + g.scale.toFixed(1) : ''}<span class="h b"></span>`;
    e.dataset.id = g.id; lz.appendChild(e);
  });
  // القص
  $('#shadeL').style.width = S.trim.start * pps + 'px';
  $('#shadeR').style.width = (dur - S.trim.end) * pps + 'px';
  $('#trimL').style.left = S.trim.start * pps + 'px';
  $('#trimR').style.left = S.trim.end * pps + 'px';
  renderSegPanel();
}

function renderSegPanel() {
  const box = $('#segBox'); const g = S.segments.find(x => x.id === selId);
  if (!g) {
    box.innerHTML = S.segments.length ? `<div class="empty">في الفيديو ${S.segments.length} مقطع تكبير. انقر أحدها في الخط الزمني لتعديله.</div>` : '<div class="empty">لا يوجد تكبير بعد. ضع المؤشر حيث تريد واضغط «تكبير هنا».</div>';
    return;
  }
  box.innerHTML = `<div class="hd"><b>المقطع المحدد</b><span class="dim" dir="ltr">${fmtT(g.start)} – ${fmtT(g.end)}</span></div>
    <div class="field"><label>درجة تكبيره <output>×${g.scale.toFixed(1)}</output></label><input type="range" id="segScale" min="1.2" max="4" step="0.1" value="${g.scale}"></div>
    <div class="row2"><button class="btn sm" id="segFocus">🎯 ركّز على مكان المؤشر الحالي</button><button class="btn sm danger" id="segDel">حذف</button></div>`;
  const r = $('#segScale'); setRangeFill(r);
  r.onpointerdown = pushUndo;
  r.oninput = () => { g.scale = +r.value; r.previousElementSibling.querySelector('output').textContent = '×' + g.scale.toFixed(1); setRangeFill(r); g.auto = false; changed({ tl: false }); };
  r.onchange = () => renderTimeline();
  $('#segDel').onclick = () => deleteSel();
  $('#segFocus').onclick = () => { pushUndo(); const c = E.rawCursor(ev.moves || [], vid.currentTime); g.fx = c.x; g.fy = c.y; g.auto = false; changed(); };
}
function deleteSel() { const i = S.segments.findIndex(x => x.id === selId); if (i < 0) return; pushUndo(); S.segments.splice(i, 1); selId = null; changed(); }

function addZoomHere() {
  pushUndo();
  const t = vid.currentTime, c = E.rawCursor(ev.moves || [], t);
  let start = Math.max(0, t - 0.3), end = Math.min(dur, t + 3);
  const g = { id: 'm' + Date.now(), start, end, scale: S.zoom.scale, fx: c.x, fy: c.y, auto: false };
  S.segments = S.segments.filter(x => x.end <= start || x.start >= end); S.segments.push(g);
  S.segments.sort((a, b) => a.start - b.start); selId = g.id; switchTab('zoom'); changed();
}

let drag = null;
tl.addEventListener('pointerdown', e => {
  if (exporting) return;
  const r = tl.getBoundingClientRect(), x = e.clientX - r.left, t = xToT(x);
  const zs = e.target.closest('.zs');
  if (e.target.id === 'trimL' || e.target.id === 'trimR') { pushUndo(); drag = { kind: e.target.id }; }
  else if (zs) {
    const g = S.segments.find(s => s.id === zs.dataset.id); selId = g.id; pushUndo();
    const mode = e.target.classList.contains('a') ? 'a' : e.target.classList.contains('b') ? 'b' : 'move';
    drag = { kind: 'seg', g, mode, t0: t, s0: g.start, e0: g.end }; renderTimeline();
  } else { drag = { kind: 'seek' }; if (e.target.closest('.lane.zooms')) { selId = null; renderTimeline(); } vid.currentTime = t; }
  tl.setPointerCapture(e.pointerId);
});
tl.addEventListener('pointermove', e => {
  if (!drag) return;
  const r = tl.getBoundingClientRect(), t = xToT(e.clientX - r.left);
  if (drag.kind === 'seek') vid.currentTime = t;
  else if (drag.kind === 'trimL') { S.trim.start = Math.min(t, S.trim.end - 0.5); vid.currentTime = S.trim.start; renderTimeline(); }
  else if (drag.kind === 'trimR') { S.trim.end = Math.max(t, S.trim.start + 0.5); vid.currentTime = S.trim.end; renderTimeline(); }
  else if (drag.kind === 'seg') {
    const g = drag.g, d = t - drag.t0, others = S.segments.filter(x => x !== g);
    const minS = Math.max(0, ...others.filter(x => x.end <= drag.s0 + 0.01).map(x => x.end));
    const maxE = Math.min(dur, ...others.filter(x => x.start >= drag.e0 - 0.01).map(x => x.start));
    if (drag.mode === 'move') { const len = drag.e0 - drag.s0; g.start = Math.max(minS, Math.min(maxE - len, drag.s0 + d)); g.end = g.start + len; }
    else if (drag.mode === 'a') g.start = Math.max(minS, Math.min(g.end - 0.8, drag.s0 + d));
    else g.end = Math.min(maxE, Math.max(g.start + 0.8, drag.e0 + d));
    g.auto = false; changed();
  }
});
tl.addEventListener('pointerup', () => { if (drag && drag.kind !== 'seek') changed(); drag = null; });

// ---------------- ربط الأدوات ----------------
function setRangeFill(r) { const p = (r.value - r.min) / (r.max - r.min) * 100; r.style.setProperty('--p', p + '%'); }
function bindRange(id, get, set, fmt, opts) {
  const r = $('#' + id), o = $('#' + id + 'O');
  r.onpointerdown = pushUndo;
  r.oninput = () => { set(+r.value); if (o) o.textContent = fmt(+r.value); setRangeFill(r); changed(opts); };
  r._sync = () => { r.value = get(); if (o) o.textContent = fmt(+r.value); setRangeFill(r); };
}
function bindSwitch(id, get, set, opts) { const c = $('#' + id); c.onchange = () => { pushUndo(); set(c.checked); changed(opts); }; c._sync = () => c.checked = get(); }
function bindOpts(id, get, set, after) {
  const box = $('#' + id); box.querySelectorAll('button').forEach(b => b.onclick = () => { pushUndo(); set(b.dataset.v); box._sync(); after && after(); changed(); });
  box._sync = () => box.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === get()));
}
const COLORS = ['#F2B632', '#ffffff', '#EF4444', '#22C55E', '#38BDF8', '#14B8A6', '#c084fc', '#f472b6'];
function bindSwatches(id, get, set) {
  const box = $('#' + id); box.innerHTML = COLORS.map(c => `<button data-v="${c}" style="background:${c}" aria-label="${c}"></button>`).join('');
  box.querySelectorAll('button').forEach(b => b.onclick = () => { pushUndo(); set(b.dataset.v); box._sync(); changed({ path: false, tl: false }); });
  box._sync = () => box.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v.toLowerCase() === get().toLowerCase()));
}
const NP = { path: false, tl: false };
function bindUI() {
  // التكبير
  bindSwitch('zAuto', () => S.zoom.auto, v => { S.zoom.auto = v; if (v) S.segments = [...S.segments.filter(g => !g.auto), ...E.autoSegments(ev, S, dur).filter(a => !S.segments.some(g => !g.auto && g.start < a.end && g.end > a.start))].sort((a, b) => a.start - b.start); else S.segments = S.segments.filter(g => !g.auto); });
  bindRange('zScale', () => S.zoom.scale, v => { S.zoom.scale = v; S.segments.forEach(g => { if (g.auto) g.scale = v; }); }, v => '×' + v.toFixed(1));
  bindRange('zTrans', () => S.zoom.trans, v => S.zoom.trans = v, v => v.toFixed(2) + ' ث');
  bindSwitch('zFollow', () => S.zoom.follow, v => S.zoom.follow = v);
  $('#regen').onclick = () => { pushUndo(); S.segments = E.autoSegments(ev, S, dur); S.zoom.auto = true; selId = null; syncUI(); changed(); toast(S.segments.length ? `أُنشئ ${S.segments.length} مقطع تكبير` : 'لا توجد نقرات كافية لإنشاء تكبير'); };
  // المؤشر
  bindSwitch('cShow', () => S.cursor.show, v => S.cursor.show = v, NP);
  bindOpts('cStyle', () => S.cursor.style, v => S.cursor.style = v);
  bindRange('cSize', () => S.cursor.size, v => S.cursor.size = v, v => '×' + v.toFixed(1), NP);
  bindRange('cSmooth', () => S.cursor.smooth, v => S.cursor.smooth = v, v => Math.round(v * 100) + '٪', { tl: false });
  bindOpts('cClick', () => S.cursor.click, v => S.cursor.click = v);
  bindSwatches('cClickColor', () => S.cursor.clickColor, v => S.cursor.clickColor = v);
  bindSwitch('cHalo', () => S.cursor.halo, v => S.cursor.halo = v, NP);
  bindSwatches('cHaloColor', () => S.cursor.haloColor, v => S.cursor.haloColor = v);
  bindSwitch('cIdle', () => S.cursor.hideIdle, v => S.cursor.hideIdle = v, { tl: false });
  bindSwitch('kShow', () => S.keys.show, v => S.keys.show = v, NP);
  bindSwitch('cSound', () => S.cursor.sound, v => { S.cursor.sound = v; if (v) { ensureAudio(); actx.resume(); tickSound(); } }, NP);
  // المؤثرات
  bindSwitch('fx3d', () => S.fx.motion3d, v => S.fx.motion3d = v, NP);
  const pv = () => tiltPv = performance.now() + 1200;
  bindRange('fxAng', () => S.fx.angle, v => { S.fx.angle = v; pv(); }, v => v + '°', NP);
  bindRange('fxPit', () => S.fx.pitch, v => { S.fx.pitch = v; pv(); }, v => (v > 0 ? '+' : '') + v + '°', NP);
  bindOpts('fxDir', () => S.fx.dir, v => { S.fx.dir = v; pv(); });
  bindOpts('fxTilt', () => S.fx.tilt, v => S.fx.tilt = v);
  // الليزر والمكبّرة
  bindSwitch('lzOn', () => S.fx.laser, v => S.fx.laser = v, NP);
  bindSwatches('lzColor', () => S.fx.laserColor, v => { S.fx.laserColor = v; S.fx.laser = true; $('#lzOn').checked = true; });
  bindRange('lzSize', () => S.fx.laserSize, v => S.fx.laserSize = v, v => '×' + v.toFixed(1), NP);
  bindSwitch('lnOn', () => S.fx.lens, v => S.fx.lens = v, NP);
  bindOpts('lnType', () => S.fx.lensType, v => S.fx.lensType = v);
  bindOpts('lnLook', () => S.fx.lensLook, v => S.fx.lensLook = v);
  bindRange('lnSize', () => S.fx.lensSize, v => S.fx.lensSize = v, v => Math.round(v * 100) + '٪', NP);
  bindRange('lnPow', () => S.fx.lensPower, v => S.fx.lensPower = v, v => '×' + v.toFixed(1), NP);
  $('#pDraw').onclick = () => arm(!armed);
  $('#pClear').onclick = () => { pushUndo(); S.path = []; changed(NP); };
  bindPath();
  bindSwitch('fxBlurCam', () => S.fx.blurCam, v => S.fx.blurCam = v, NP);
  bindSwitch('fxBlurCur', () => S.fx.blurCursor, v => S.fx.blurCursor = v, NP);
  bindOpts('fxSpot', () => S.fx.spot, v => S.fx.spot = v);
  bindRange('fxSpotSize', () => S.fx.spotSize, v => S.fx.spotSize = v, v => Math.round(v * 100) + '٪', NP);
  bindRange('fxSpotDim', () => S.fx.spotDim, v => S.fx.spotDim = v, v => Math.round(v * 100) + '٪', NP);
  // الخلفية
  const bg = $('#bgGrid');
  bg.innerHTML = E.BG_PRESETS.map((p, i) => `<button data-i="${i}" title="${p.name}" style="background:linear-gradient(45deg,${p.stops.join(',')})"></button>`).join('');
  bg.querySelectorAll('button').forEach(b => b.onclick = () => { pushUndo(); S.bg = { ...S.bg, type: 'preset', preset: +b.dataset.i }; bg._sync(); changed(NP); });
  bg._sync = () => bg.querySelectorAll('button').forEach(b => b.classList.toggle('on', S.bg.type === 'preset' && +b.dataset.i === S.bg.preset));
  $('#bgColorUse').onclick = () => { pushUndo(); S.bg = { ...S.bg, type: 'color', color: $('#bgColor').value }; bg._sync(); changed(NP); };
  $('#bgColor').oninput = () => { if (S.bg.type === 'color') { S.bg.color = $('#bgColor').value; changed(NP); } };
  bindRange('pad', () => S.padding, v => S.padding = v, v => Math.round(v * 100) + '٪', NP);
  bindRange('rad', () => S.radius, v => S.radius = v, v => v + ' بكسل', NP);
  bindRange('sh', () => S.shadow, v => S.shadow = v, v => Math.round(v * 100) + '٪', NP);
  bindOpts('aspect', () => S.aspect, v => S.aspect = v, sizeCanvas);
  // الكاميرا
  bindSwitch('camShow', () => S.camera.show, v => S.camera.show = v, NP);
  bindOpts('camShape', () => S.camera.shape, v => S.camera.shape = v);
  bindRange('camSize', () => S.camera.size, v => S.camera.size = v, v => Math.round(v * 100) + '٪', NP);
  bindOpts('camPos', () => S.camera.pos, v => S.camera.pos = v);
  // التبويبات
  $$('.tabs button').forEach(b => b.onclick = () => switchTab(b.dataset.tab));
  // الأزرار
  $('#play').onclick = togglePlay;
  $('#toStart').onclick = () => { vid.currentTime = S.trim.start; };
  $('#addZoom').onclick = addZoomHere;
  $('#undo').onclick = undo;
  $('#back').onclick = () => { api.saveSettings({ dir, settings: S }); location.href = 'home.html'; };
  $('#folder').onclick = () => api.openFolder(dir);
  $('#exportBtn').onclick = openExport;
  vid.onplay = vid.onpause = setPlayIcon;
  window.addEventListener('resize', () => { sizeCanvas(); renderTimeline(); });
  document.addEventListener('keydown', e => {
    if (e.target.matches('input[type=text],input[type=number],select')) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') deleteSel();
    else if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo(); }
    else if (e.code === 'KeyZ') addZoomHere();
    else if (e.key === 'ArrowLeft') vid.currentTime = Math.max(0, vid.currentTime - (e.shiftKey ? 1 : 1 / 30));
    else if (e.key === 'ArrowRight') vid.currentTime = Math.min(dur, vid.currentTime + (e.shiftKey ? 1 : 1 / 30));
  });
}
// ---------------- رسم مسار المؤشر يدويًا (لليزر والمكبّرة) ----------------
let armed = false, stroke = null;
function arm(v) {
  armed = v; const st = cv.parentElement; st.classList.toggle('arm', v);
  st.querySelectorAll('.armTip').forEach(x => x.remove());
  if (v) { const tip = document.createElement('div'); tip.className = 'armTip'; tip.textContent = 'اسحب بالفأرة على المعاينة'; st.appendChild(tip); if (!S.fx.laser && !S.fx.lens) { S.fx.laser = true; syncUI(); changed(NP); } }
  $('#pDraw').textContent = v ? '■ أوقف الرسم' : '✎ ارسم المسار';
}
function bindPath() {
  const at = e => { const r = cv.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) }; };
  const put = e => {
    const p = at(e), t = vid.currentTime, l = stroke.pts[stroke.pts.length - 1];
    if (l && t - l.t < .012) { l.x = p.x; l.y = p.y; } else stroke.pts.push({ t, x: +p.x.toFixed(4), y: +p.y.toFixed(4), s: stroke.id });
    // المسار الجديد يحلّ محلّ القديم في المدة نفسها، ويبقى الكل مرتبًا بالزمن
    const a = stroke.pts[0].t, b = stroke.pts[stroke.pts.length - 1].t;
    S.path = S.path.filter(q => q.s !== stroke.id && (q.t < a || q.t > b)).concat(stroke.pts).sort((x, y) => x.t - y.t);
  };
  const end = () => {
    if (!stroke) return; const st = stroke; stroke = null; if (!vid.paused) togglePlay();
    if (st.pts.length < 2) S.path = S.path.filter(q => q.s !== st.id);
    changed(NP);
  };
  cv.addEventListener('pointerdown', e => {
    if (!armed || exporting) return; e.preventDefault(); pushUndo();
    if (vid.currentTime >= S.trim.end - .1) vid.currentTime = S.trim.start;
    stroke = { id: Date.now(), pts: [] }; put(e);
    cv.setPointerCapture(e.pointerId); if (vid.paused) togglePlay();
  });
  cv.addEventListener('pointermove', e => { if (stroke) put(e); });
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}
function switchTab(n) { $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === n)); $$('.tab').forEach(t => t.hidden = t.id !== 'tab-' + n); }
function syncUI() { $$('input,.opts,.swatches,#bgGrid').forEach(el => el._sync && el._sync()); $('#bgColor').value = S.bg.color || '#1a120b'; }

// ---------------- التصدير ----------------
let expFmt, expRes, expQ, expCancel = false;
// صيغ التصدير مع وصف قصير يساعد على الاختيار
const FMT = [
  ['mp4', 'MP4', 'H.264 · يعمل في كل مكان', ''], ['hevc', 'H.265', 'نصف الحجم بنفس الجودة', 'الأفضل'],
  ['webm', 'WebM', 'VP9 · صغير للويب', ''], ['av1', 'AV1', 'أصغر حجم · تحويل أبطأ', ''],
  ['mov', 'MOV', 'لبرامج المونتاج', ''], ['gif', 'GIF', 'صورة متحركة', ''],
  ['webp', 'WebP', 'متحركة أصغر من GIF', ''], ['mp3', 'MP3', 'الصوت وحده', '']];
function openExport() {
  if (!vid.paused) togglePlay();
  expFmt = S.exportFmt || 'mp4'; expRes = S.exportRes || 1080; expQ = S.exportQ || 'mid';
  $('#fmt').innerHTML = FMT.map(f => `<button data-v="${f[0]}">${f[1]}<small>${f[2]}</small>${f[3] ? `<em>${f[3]}</em>` : ''}</button>`).join('');
  const syncE = () => {
    $$('#fmt button').forEach(b => b.classList.toggle('on', b.dataset.v === expFmt));
    $$('#qual button').forEach(b => b.classList.toggle('on', b.dataset.v === expQ));
    $$('#res button').forEach(b => b.classList.toggle('on', +b.dataset.v === expRes));
    const { W, H } = E.outputSize(S.aspect, expRes, vid.videoWidth, vid.videoHeight);
    $('#expInfo').textContent = `${W}×${H} · المدة ${fmtT(S.trim.end - S.trim.start)}. يُصدَّر الفيديو بسرعة تشغيله العادية، فلا تصغّر النافذة حتى ينتهي.` + (expFmt === 'av1' ? ' تحويل AV1 يأخذ وقتًا أطول لكنه يعطي أصغر ملف.' : expFmt === 'gif' || expFmt === 'webp' ? ' الصورة المتحركة تُصغَّر أبعادها وإطاراتها حسب الجودة.' : '');
  };
  $$('#fmt button').forEach(b => b.onclick = () => { expFmt = b.dataset.v; syncE(); });
  $$('#res button').forEach(b => b.onclick = () => { expRes = +b.dataset.v; syncE(); });
  $$('#qual button').forEach(b => b.onclick = () => { expQ = b.dataset.v; syncE(); });
  syncE(); $('#prog').hidden = true; $('#expGo').disabled = false; $('#expGo').hidden = false; $('#expCancel').textContent = 'إلغاء'; $('#fmt').parentElement.hidden = $('#res').parentElement.hidden = $('#qual').parentElement.hidden = false;
  $('#exportModal').hidden = false;
  $('#expCancel').onclick = () => { if (exporting) { expCancel = true; } else $('#exportModal').hidden = true; };
  $('#expGo').onclick = runExport;
}

async function runExport() {
  S.exportFmt = expFmt; S.exportRes = expRes; S.exportQ = expQ; changed({ path: false, tl: false });
  $('#qual').parentElement.hidden = true;
  ensureAudio(); await actx.resume();
  const { W, H } = E.outputSize(S.aspect, expRes, vid.videoWidth, vid.videoHeight);
  const oc = document.createElement('canvas'); oc.width = W; oc.height = H; const octx = oc.getContext('2d', { alpha: false });
  exporting = true; expCancel = false;
  $('#expGo').disabled = true; $('#expGo').hidden = true; $('#expCancel').textContent = 'أوقف التصدير'; $('#prog').hidden = false; $('#fmt').parentElement.hidden = $('#res').parentElement.hidden = true;
  // مؤشر التقدّم: نسبة ومرحلة ووقت منقضٍ ومتبقٍ، ويظهر أيضًا على أيقونة البرنامج في شريط المهام
  const FNAME = { mp4: 'MP4', hevc: 'H.265', webm: 'WebM', av1: 'AV1', mov: 'MOV', gif: 'GIF', webp: 'WebP', mp3: 'MP3' }[expFmt] || 'MP4';
  const W1 = { mp4: .75, mov: .75, mp3: .85, hevc: .5, webm: .5, gif: .55, webp: .5, av1: .35 }[expFmt] || .7; // نصيب مرحلة الرسم
  const t0 = performance.now(); let phase = 1, phaseT0 = t0;
  const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const steps = n => ['#st1', '#st2', '#st3'].forEach((id, k) => { $(id).classList.toggle('on', k + 1 === n); $(id).classList.toggle('done', k + 1 < n); });
  const setP = (p, stage) => {
    p = Math.max(0, Math.min(1, p));
    $('#progBar').style.width = (p * 100) + '%';
    $('#progPct').textContent = Math.round(p * 100) + '٪';
    if (stage) $('#progStage').textContent = stage;
    const el = (performance.now() - t0) / 1000;
    $('#progEl').textContent = mmss(el);
    $('#progEta').textContent = p > 0.03 && p < 1 ? mmss(el * (1 - p) / p) : (p >= 1 ? '0:00' : '—');
    api.setProgress && api.setProgress(p >= 1 ? -1 : p);
    document.title = p >= 1 ? 'بؤرة' : `بؤرة — يصدّر ${Math.round(p * 100)}٪`;
  };
  steps(1); setP(0, 'رسم المؤثرات على الفيديو…');
  vid.pause(); camv.pause();
  vid.currentTime = S.trim.start; await new Promise(r => vid.onseeked = () => { vid.onseeked = null; r(); });
  if (hasCam) { camv.currentTime = Math.max(0, S.trim.start - (ev.camOffset || 0)); }
  extras.forEach(x => { x.el.currentTime = Math.max(0, S.trim.start - x.off); });
  await new Promise(r => setTimeout(r, 300));
  lastSoundT = -1;
  const fps = 60;
  const stream = oc.captureStream(fps);
  const tracks = [...stream.getVideoTracks()];
  if (expFmt !== 'gif') expDest.stream.getAudioTracks().forEach(t => tracks.push(t));
  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  const mr = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, videoBitsPerSecond: Math.round(W * H * fps * 0.15), audioBitsPerSecond: 192000 });
  const chunks = []; mr.ondataavailable = e => e.data.size && chunks.push(e.data);
  gainOut.gain.value = 0; if (sfxOut) try { sfxOut.disconnect(actx.destination); } catch {}
  E.drawFrame(octx, W, H, S.trim.start, { videos, cam: hasCam ? camv : null, ev, s: S, P, camOffset: ev.camOffset });
  mr.start(500);
  const len = S.trim.end - S.trim.start;
  let done = false;
  const onFrame = () => {
    if (done) return;
    const t = vid.currentTime;
    if (hasCam) syncCam(t, true);
    syncExtras(t, true); clickSounds(t);
    E.drawFrame(octx, W, H, t, { videos, cam: hasCam ? camv : null, ev, s: S, P, camOffset: ev.camOffset });
    draw(t); placePlayhead(t);
    const r = Math.min(1, (t - S.trim.start) / len);
    setP(r * W1, 'رسم المؤثرات على الفيديو…');
    $('#progFr').textContent = `الإطار ${Math.round(r * len * fps)} من ${Math.round(len * fps)}`;
    if (t >= S.trim.end - 0.01 || vid.ended || expCancel) { finish(); return; }
    if (vid.requestVideoFrameCallback) vid.requestVideoFrameCallback(onFrame); else requestAnimationFrame(onFrame);
  };
  // إطار احتياطي حتى لو توقف الفيديو عن إرسال إطارات (صورة ثابتة)
  const keepAlive = setInterval(() => { if (!done) { const t = vid.currentTime; E.drawFrame(octx, W, H, t, { videos, cam: hasCam ? camv : null, ev, s: S, P, camOffset: ev.camOffset }); if (t >= S.trim.end - 0.01 || vid.ended) finish(); } }, 1000 / 30);
  let finishing = null;
  function finish() {
    if (finishing) return; done = true; clearInterval(keepAlive);
    finishing = (async () => {
      vid.pause(); camv.pause(); extras.forEach(x => x.el.pause()); gainOut.gain.value = 1; try { sfxOut.connect(actx.destination); } catch {}
      await new Promise(r => { mr.onstop = r; mr.stop(); });
      if (expCancel) { exporting = false; $('#exportModal').hidden = true; api.setProgress && api.setProgress(-1); document.title = 'بؤرة'; toast('أُلغي التصدير'); return; }
      steps(2); $('#progFr').textContent = '';
      setP(W1, 'اختر مكان حفظ الملف…');
      const off = api.on('export-progress', s => {
        if (s < 0) return;
        $('#progFr').textContent = `${mmss(Math.min(s, len))} من ${mmss(len)}`;
        setP(W1 + (1 - W1) * Math.min(1, s / len), `التحويل إلى ${FNAME}…`);
      });
      try {
        const buf = await new Blob(chunks, { type: 'video/webm' }).arrayBuffer();
        const out = await api.exportVideo({ buf, format: expFmt, quality: expQ, defaultName: proj.name, fps, width: W });
        steps(3); setP(1, 'تمّ الحفظ ✓');
        if (!out) api.setProgress && api.setProgress(-1);
        if (out) { toast(`حُفظ الملف ✓ — ${(out.size / 1048576).toFixed(1)} م.ب`); api.reveal(out.path); }
      } catch (e) { toast('تعذّر التصدير: ' + e.message, true); api.setProgress && api.setProgress(-1); document.title = 'بؤرة'; }
      off(); exporting = false; $('#exportModal').hidden = true;
    })();
  }
  await vid.play();
  if (vid.requestVideoFrameCallback) vid.requestVideoFrameCallback(onFrame); else requestAnimationFrame(onFrame);
}

init();
