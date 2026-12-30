const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const E = window.Engine, id = new URLSearchParams(location.search).get('id');
const vid = $('#vid'), cv = $('#cv'), ctx = cv.getContext('2d', { alpha: false });
let proj, ev, S, P, dur = 0, sel = null, exporting = false;

async function init() {
  proj = JSON.parse(Boura.load(id) || 'null');
  if (!proj) { toast(T('expFail'), true); return; }
  ev = proj.events;
  const openVid = src => new Promise(r => { vid.onloadedmetadata = () => r(true); vid.onerror = () => r(false); vid.src = src; vid.load(); });
  let ok = await openVid(proj.url);
  if (!ok) { // احتياط: إن تعذّر الفتح بالتدفق المجزّأ نحمّل الملف كاملًا
    try { const b = await (await fetch(proj.url)).blob(); ok = await openVid(URL.createObjectURL(b)); } catch {}
  }
  vid.onloadedmetadata = vid.onerror = null;
  if (!ok) { $('#loading').innerHTML = '<span>' + T('vidFail') + '</span>'; toast(T('vidFail'), true); return; }
  dur = isFinite(vid.duration) && vid.duration > 0 ? vid.duration : (ev.duration || 1);
  const D0 = E.defaults(ev, dur);
  S = proj.settings || D0;
  S.fx = Object.assign({}, D0.fx, S.fx || {}); S.path = S.path || []; S.taps = Object.assign({}, D0.taps, S.taps || {});
  if (!proj.settings) { // المؤثرات المختارة قبل التسجيل
    try {
      const fx = (JSON.parse(JSON.parse(Boura.state()).opts || '{}').fx) || {};
      if (fx.autoZoom === false) S.zoom.auto = false;
      if (fx.follow === false) S.zoom.follow = false;
      if (fx.taps === false) S.taps.show = false;
      if (fx.zoom) S.zoom.scale = fx.zoom; if (fx.speed) S.zoom.trans = fx.speed;
      if (fx.tap) S.taps.style = fx.tap; if (fx.frame) S.frame = fx.frame;
      if (fx.tapSize) S.taps.size = fx.tapSize; if (fx.q) S.exportQ = fx.q; if (fx.fmt) S.exportFmt = fx.fmt;
      S.fx.motion3d = !!fx.motion3d; S.fx.blur = fx.blur !== false; S.fx.spot = fx.spot ? 'zoom' : 'off'; S.fx.laser = !!fx.laser; S.fx.lens = !!fx.lens;
    } catch {}
  }
  S.trim.end = Math.min(S.trim.end || dur, dur);
  if (!proj.settings && S.zoom.auto) S.segments = E.autoSegments(ev, S, dur);
  const df = new Intl.DateTimeFormat(getLang() === 'en' ? 'en' : 'ar', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  const ts = id.match(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)/);
  $('#ttl').textContent = S.title || (ts ? df.format(new Date(+ts[1], ts[2] - 1, +ts[3], +ts[4], +ts[5])) : id);
  $('#info').innerHTML = `<span class="ltr">${fmtD(dur)}</span> · ${(ev.touches || []).length} ${T('taps')}`;
  if (!(ev.touches || []).length) setTimeout(() => toast(T('noTouches')), 600);
  rebuild(); bind(); sync(); size(); renderTl();
  vid.currentTime = Math.max(0.05, S.trim.start);
  vid.addEventListener('seeked', () => draw(vid.currentTime), { once: true });
  $('#loading').remove();
  requestAnimationFrame(loop);
}

const rebuild = () => P = E.buildPath(ev, S, dur);
let saveT;
function changed(o = {}) { if (o.path !== false) rebuild(); if (o.tl !== false) renderTl(); clearTimeout(saveT); saveT = setTimeout(() => Boura.save(id, JSON.stringify(S)), 400); }
// دقة المعاينة تتبع حجم المساحة: 720 للهاتف و1080 للتابلت والآيباد
function size() {
  const st = cv.parentElement, big = Math.min(st.clientWidth, st.clientHeight) * (window.devicePixelRatio || 1) > 950;
  const { W, H } = E.outSize(S.aspect, big ? 1080 : 720, vid.videoWidth, vid.videoHeight);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
}
let tiltPv = 0; // أثناء تحريك منزلق الزاوية تظهر الإمالة كاملة حتى خارج التكبير
function draw(t) { E.draw(ctx, cv.width, cv.height, t, { video: vid, ev, s: S, P, force3d: performance.now() < tiltPv }); }

function loop() {
  if (!exporting) {
    const t = vid.currentTime;
    if (!vid.paused && t >= S.trim.end - 0.02) { vid.pause(); vid.currentTime = S.trim.end; }
    draw(t);
    $('#tm').textContent = fmtT(t - S.trim.start) + ' / ' + fmtT(S.trim.end - S.trim.start);
    $('#ph').style.left = (t / dur * 100) + '%';
    $('#play').textContent = vid.paused ? '▶' : '❚❚';
  }
  requestAnimationFrame(loop);
}

let actx, gOut, expDest;
function audio() {
  if (actx) return; actx = new AudioContext();
  const src = actx.createMediaElementSource(vid);
  gOut = actx.createGain(); src.connect(gOut); gOut.connect(actx.destination);
  expDest = actx.createMediaStreamDestination(); src.connect(expDest);
}
function togglePlay() {
  if (exporting) return; audio(); actx.resume(); tick();
  if (vid.paused) { if (vid.currentTime >= S.trim.end - 0.05 || vid.currentTime < S.trim.start) vid.currentTime = S.trim.start; vid.play(); }
  else vid.pause();
}

// ---------- الخط الزمني ----------
const tl = $('#tl');
const pct = t => (t / dur * 100) + '%';
function renderTl() {
  const w = tl.clientWidth, pps = w / dur;
  const step = [1, 2, 5, 10, 15, 30, 60].find(s => s * pps > 48) || 120;
  let h = ''; for (let t = 0; t <= dur + .01; t += step) h += `<span style="left:${pct(t)}">${fmtD(t)}</span>`;
  $('#ruler').innerHTML = h;
  $('#lTaps').innerHTML = (ev.touches || []).map(c => `<i class="tk" style="left:${pct(c.t)}"></i>`).join('');
  $('#lZoom').innerHTML = S.segments.map(g => `<div class="zs${g.auto ? '' : ' man'}${g.id === sel ? ' sel' : ''}" data-id="${g.id}" style="left:${pct(g.start)};width:${pct(g.end - g.start)}"><span class="h a"></span>${(g.end - g.start) * pps > 50 ? '×' + g.scale.toFixed(1) : ''}<span class="h b"></span></div>`).join('');
  $('#shL').style.width = pct(S.trim.start); $('#shR').style.width = pct(dur - S.trim.end);
  $('#trL').style.left = pct(S.trim.start); $('#trR').style.left = pct(S.trim.end);
  segBox();
}
function segBox() {
  const g = S.segments.find(x => x.id === sel), box = $('#segBox');
  if (!g) { box.innerHTML = `<p class="hint">${S.segments.length ? `<b class="num">${S.segments.length}</b> ${T('segN')} — ${T('segHint')}` : T('noSegs')}</p>`; return; }
  box.innerHTML = `<label><span>${T('selSeg')}</span><output class="num">×${g.scale.toFixed(1)}</output></label><input type="range" id="gS" min="1.2" max="4" step="0.1" value="${g.scale}">
  <div style="display:flex;gap:8px;margin-top:8px"><button class="btn mint sm" style="flex:1" id="gF">${T('focusHere')}</button><button class="btn red sm" id="gD">${T('del')}</button></div>`;
  const r = $('#gS'); fill(r);
  r.oninput = () => { g.scale = +r.value; g.auto = false; r.previousElementSibling.querySelector('output').textContent = '×' + g.scale.toFixed(1); fill(r); changed({ tl: false }); };
  r.onchange = renderTl;
  $('#gD').onclick = () => { tick(); S.segments = S.segments.filter(x => x !== g); sel = null; changed(); };
  $('#gF').onclick = () => { tick(); const t = vid.currentTime; const last = (ev.touches || []).filter(c => c.t <= t).pop(); if (last) { g.fx = last.x; g.fy = last.y; g.auto = false; changed(); } };
}
function addZoom() {
  tick();
  const t = vid.currentTime, last = (ev.touches || []).filter(c => c.t <= t + 0.5).pop();
  const start = Math.max(0, t - 0.3), end = Math.min(dur, t + 3);
  const g = { id: 'm' + Date.now(), start, end, scale: S.zoom.scale, fx: last ? last.x : .5, fy: last ? last.y : .5, auto: false };
  S.segments = S.segments.filter(x => x.end <= start || x.start >= end).concat(g).sort((a, b) => a.start - b.start);
  sel = g.id; tab('zoom'); changed();
}

let drag = null;
const tAt = e => { const r = tl.getBoundingClientRect(); return Math.max(0, Math.min(dur, (e.clientX - r.left) / r.width * dur)); };
tl.addEventListener('pointerdown', e => {
  if (exporting) return;
  const t = tAt(e), zs = e.target.closest('.zs');
  if (e.target.id === 'trL' || e.target.id === 'trR') drag = { k: e.target.id };
  else if (zs) {
    const g = S.segments.find(x => x.id === zs.dataset.id); sel = g.id; tick();
    drag = { k: 'seg', g, m: e.target.classList.contains('a') ? 'a' : e.target.classList.contains('b') ? 'b' : 'move', t0: t, s0: g.start, e0: g.end, moved: false };
    renderTl();
  } else { drag = { k: 'seek' }; if (e.target.closest('.lane.zooms')) { sel = null; renderTl(); } vid.currentTime = t; }
  tl.setPointerCapture(e.pointerId);
});
tl.addEventListener('pointermove', e => {
  if (!drag) return; const t = tAt(e);
  if (drag.k === 'seek') vid.currentTime = t;
  else if (drag.k === 'trL') { S.trim.start = Math.min(t, S.trim.end - 0.5); vid.currentTime = S.trim.start; renderTl(); }
  else if (drag.k === 'trR') { S.trim.end = Math.max(t, S.trim.start + 0.5); vid.currentTime = S.trim.end; renderTl(); }
  else {
    const g = drag.g, d = t - drag.t0; if (Math.abs(d) * tl.clientWidth / dur < 4 && !drag.moved) return; drag.moved = true;
    const others = S.segments.filter(x => x !== g);
    const minS = Math.max(0, ...others.filter(x => x.end <= drag.s0 + .01).map(x => x.end));
    const maxE = Math.min(dur, ...others.filter(x => x.start >= drag.e0 - .01).map(x => x.start));
    if (drag.m === 'move') { const L = drag.e0 - drag.s0; g.start = Math.max(minS, Math.min(maxE - L, drag.s0 + d)); g.end = g.start + L; }
    else if (drag.m === 'a') g.start = Math.max(minS, Math.min(g.end - .8, drag.s0 + d));
    else g.end = Math.min(maxE, Math.max(g.start + .8, drag.e0 + d));
    g.auto = false; changed();
  }
});
tl.addEventListener('pointerup', () => { if (drag && drag.k !== 'seek') changed(); drag = null; });

// ---------- الأدوات ----------
function fill(r) { r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%'); }
function range(idn, get, set, fmt, o) {
  const r = $('#' + idn), out = $('#' + idn + 'O');
  r.oninput = () => { set(+r.value); out && (out.textContent = fmt(+r.value)); fill(r); changed(o); };
  r._s = () => { r.value = get(); out && (out.textContent = fmt(+r.value)); fill(r); };
}
function sw(idn, get, set, o) { const c = $('#' + idn); c.onchange = () => { tick(); set(c.checked); changed(o); }; c._s = () => c.checked = get(); }
function seg(idn, get, set, after) { const b = $('#' + idn); b.querySelectorAll('button').forEach(x => x.onclick = () => { tick(); set(x.dataset.v); b._s(); after && after(); changed({ tl: false }); }); b._s = () => b.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === get())); }
const NP = { path: false, tl: false };
function bind() {
  sw('zAuto', () => S.zoom.auto, v => { S.zoom.auto = v; S.segments = v ? S.segments.filter(g => !g.auto).concat(E.autoSegments(ev, S, dur).filter(a => !S.segments.some(g => !g.auto && g.start < a.end && g.end > a.start))).sort((a, b) => a.start - b.start) : S.segments.filter(g => !g.auto); });
  range('zScale', () => S.zoom.scale, v => { S.zoom.scale = v; S.segments.forEach(g => g.auto && (g.scale = v)); }, v => '×' + v.toFixed(1));
  range('zTrans', () => S.zoom.trans, v => S.zoom.trans = v, v => v.toFixed(2) + (getLang() === 'en' ? 's' : ' ث'), { tl: false });
  sw('zFollow', () => S.zoom.follow, v => S.zoom.follow = v, { tl: false });
  $('#regen').onclick = () => { tick(); S.segments = E.autoSegments(ev, S, dur); S.zoom.auto = true; sel = null; sync(); changed(); };
  sw('tShow', () => S.taps.show, v => S.taps.show = v, NP);
  seg('tStyle', () => S.taps.style, v => S.taps.style = v);
  sw('fx3d', () => S.fx.motion3d, v => S.fx.motion3d = v, NP);
  const pv = () => tiltPv = performance.now() + 1200;
  range('fxAng', () => S.fx.angle, v => { S.fx.angle = v; pv(); }, v => v + '°', NP);
  range('fxPit', () => S.fx.pitch, v => { S.fx.pitch = v; pv(); }, v => (v > 0 ? '+' : '') + v + '°', NP);
  seg('fxDir', () => S.fx.dir, v => { S.fx.dir = v; pv(); });
  seg('fxTilt', () => S.fx.tilt, v => S.fx.tilt = v);
  sw('lzOn', () => S.fx.laser, v => S.fx.laser = v, NP);
  const lcols = ['#ff3b30', '#22C55E', '#38BDF8', '#F2B632', '#c084fc', '#ffffff'];
  const lc = $('#lzColor'); lc.innerHTML = lcols.map(c => `<button data-v="${c}" style="background:${c}"></button>`).join('');
  lc.querySelectorAll('button').forEach(b => b.onclick = () => { tick(); S.fx.laserColor = b.dataset.v; S.fx.laser = true; sync(); changed(NP); });
  lc._s = () => lc.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === S.fx.laserColor));
  range('lzSize', () => S.fx.laserSize, v => S.fx.laserSize = v, v => '×' + v.toFixed(1), NP);
  sw('lnOn', () => S.fx.lens, v => S.fx.lens = v, NP);
  seg('lnType', () => S.fx.lensType, v => S.fx.lensType = v);
  seg('lnLook', () => S.fx.lensLook, v => S.fx.lensLook = v);
  range('lnSize', () => S.fx.lensSize, v => S.fx.lensSize = v, v => Math.round(v * 100) + '%', NP);
  range('lnPow', () => S.fx.lensPower, v => S.fx.lensPower = v, v => '×' + v.toFixed(1), NP);
  $('#pDraw').onclick = () => { tick(); arm(!armed); };
  $('#pClear').onclick = () => { tick(); S.path = []; changed(NP); };
  bindPath();
  sw('fxBlur', () => S.fx.blur, v => S.fx.blur = v, NP);
  seg('fxSpot', () => S.fx.spot, v => S.fx.spot = v);
  range('fxSize', () => S.fx.spotSize, v => S.fx.spotSize = v, v => Math.round(v * 100) + '%', NP);
  const cols = ['#F2C14E', '#ffffff', '#22C55E', '#38BDF8', '#EF4444', '#c084fc', '#1d2622'];
  const tc = $('#tColor'); tc.innerHTML = cols.map(c => `<button data-v="${c}" style="background:${c}"></button>`).join('');
  tc.querySelectorAll('button').forEach(b => b.onclick = () => { tick(); S.taps.color = b.dataset.v; tc._s(); changed(NP); });
  tc._s = () => tc.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === S.taps.color));
  range('tSize', () => S.taps.size, v => S.taps.size = v, v => '×' + v.toFixed(1), NP);
  const bg = $('#bgs'); bg.innerHTML = E.BG.map((p, i) => `<button data-i="${i}" style="background:linear-gradient(45deg,${p.s.join(',')})" aria-label="${p.n}"></button>`).join('');
  bg.querySelectorAll('button').forEach(b => b.onclick = () => { tick(); S.bg = +b.dataset.i; bg._s(); changed(NP); });
  bg._s = () => bg.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.i === S.bg));
  range('pad', () => S.padding, v => S.padding = v, v => Math.round(v * 100) + '%', NP);
  range('sh', () => S.shadow, v => S.shadow = v, v => Math.round(v * 100) + '%', NP);
  seg('asp', () => S.aspect, v => S.aspect = v, size);
  seg('frm', () => S.frame, v => S.frame = v);
  range('rad', () => S.radius, v => S.radius = v, v => v + '', NP);
  $$('.ptabs button').forEach(b => b.onclick = () => { tick(); tab(b.dataset.p); });
  $('#play').onclick = togglePlay; $('#add').onclick = addZoom; $('#exp').onclick = openExport;
  $('#back').onclick = () => { Boura.save(id, JSON.stringify(S)); location.href = 'index.html#lib'; };
  window.addEventListener('resize', () => { size(); renderTl(); });
}
function tab(p) { $$('.ptabs button').forEach(b => b.classList.toggle('on', b.dataset.p === p)); $$('.pane').forEach(x => x.hidden = x.id !== 'p-' + p); }
function sync() { $$('input,.seg,.sw2,.bgs').forEach(e => e._s && e._s()); }
window.onBack = () => { if (exporting) return true; if (armed) { arm(false); return true; } Boura.save(id, JSON.stringify(S)); location.href = 'index.html#lib'; return true; };

// ---------- رسم مسار المؤشر يدويًا (لليزر والمكبّرة) ----------
let armed = false, stroke = null;
function arm(v) {
  armed = v; const st = cv.parentElement; st.classList.toggle('arm', v);
  st.querySelectorAll('.armTip').forEach(x => x.remove());
  if (v) { const tip = document.createElement('div'); tip.className = 'armTip'; tip.textContent = T('pathOn'); st.appendChild(tip); if (!S.fx.laser && !S.fx.lens) { S.fx.laser = true; sync(); changed(NP); } }
  $('#pDraw').textContent = T(v ? 'pathStop' : 'pathDraw');
}
function bindPath() {
  // موضع الإصبع على الإطار النهائي (0..1) مع مراعاة احتواء اللوحة داخل مساحتها
  const at = e => { const r = cv.getBoundingClientRect(), k = Math.min(r.width / cv.width, r.height / cv.height), w = cv.width * k, h = cv.height * k;
    return { x: Math.max(0, Math.min(1, (e.clientX - r.left - (r.width - w) / 2) / w)), y: Math.max(0, Math.min(1, (e.clientY - r.top - (r.height - h) / 2) / h)) }; };
  const put = e => {
    const p = at(e), t = vid.currentTime, l = stroke.pts[stroke.pts.length - 1];
    if (l && t - l.t < .012) { l.x = p.x; l.y = p.y; } else stroke.pts.push({ t, x: +p.x.toFixed(4), y: +p.y.toFixed(4), s: stroke.id });
    // المسار الجديد يحلّ محلّ القديم في المدة نفسها، ويبقى الكل مرتبًا بالزمن
    const a = stroke.pts[0].t, b = stroke.pts[stroke.pts.length - 1].t;
    S.path = S.path.filter(q => q.s !== stroke.id && (q.t < a || q.t > b)).concat(stroke.pts).sort((x, y) => x.t - y.t);
  };
  const end = () => {
    if (!stroke) return; const st = stroke; stroke = null; vid.pause();
    if (st.pts.length < 2) S.path = S.path.filter(q => q.s !== st.id);
    changed(NP);
  };
  cv.addEventListener('pointerdown', e => {
    if (!armed || exporting) return; e.preventDefault(); audio(); actx.resume();
    if (vid.currentTime >= S.trim.end - .1) vid.currentTime = S.trim.start;
    stroke = { id: Date.now(), pts: [] }; put(e);
    cv.setPointerCapture(e.pointerId); vid.play();
  });
  cv.addEventListener('pointermove', e => { if (stroke) put(e); });
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  vid.addEventListener('pause', () => stroke && end());
}

// ---------- التصدير ----------
function openExport() {
  tick(); if (!vid.paused) vid.pause();
  let res = S.exportRes || 1080, fmt = S.exportFmt || 'mp4', q = S.exportQ || 'mid';
  const sh = sheet(`<h3>${T('expT')}</h3>
    <div class="f" style="border:0"><label style="font-weight:700;display:block;margin-bottom:6px">${T('expRes')}</label><div class="seg" id="eRes"><button data-v="720" class="num">720p</button><button data-v="1080" class="num">1080p</button></div></div>
    <div class="f" style="border:0"><label style="font-weight:700;display:block;margin-bottom:6px">${T('lFmt')}</label><div class="seg" id="eFmt" dir="ltr">${['mp4', 'hevc', 'webm', 'av1'].map(f => `<button data-v="${f}">${{ mp4: 'MP4', hevc: 'H.265', webm: 'WebM', av1: 'AV1' }[f]}</button>`).join('')}</div></div>
    <div class="f" style="border:0"><label style="font-weight:700;display:block;margin-bottom:6px">${T('lQ')}</label><div class="seg" id="eQ"><button data-v="high">${T('qHigh')}</button><button data-v="mid">${T('qMid')}</button><button data-v="small">${T('qSmall')}</button></div></div>
    <p id="eInfo"></p>
    <div class="rp" id="eRp" hidden>
      <div class="rpTop"><b id="ePct" class="num">0%</b><span id="eSt"></span></div>
      <div class="prog" id="eProg"><i></i></div>
      <div class="rpSteps"><span id="es1">${T('step1')}</span><span id="es2">${T('step2')}</span></div>
      <div class="rpMeta"><span>${T('elapsed')} <b id="eEl" class="num">0:00</b></span><span>${T('remain')} <b id="eEta" class="num">—</b></span><span id="eFr" class="num"></span></div>
    </div>
    <div style="display:flex;gap:10px;margin-top:12px" id="eAct"><button class="btn gold" style="flex:1" id="eGo">${T('expGo')}</button><button class="btn mint" id="eX">${T('cancel')}</button></div>`, () => { cancelled = true; });
  const syncR = () => { sh.querySelectorAll('#eRes button').forEach(b => b.classList.toggle('on', +b.dataset.v === res));
    sh.querySelectorAll('#eFmt button').forEach(b => { b.classList.toggle('on', b.dataset.v === fmt); b.style.opacity = pickMime(b.dataset.v).native ? 1 : .45; });
    sh.querySelectorAll('#eQ button').forEach(b => b.classList.toggle('on', b.dataset.v === q)); const { W, H } = E.outSize(S.aspect, res, vid.videoWidth, vid.videoHeight); sh.querySelector('#eInfo').innerHTML = `<span class="num ltr">${W}×${H}</span> · <span class="num ltr">${fmtD(S.trim.end - S.trim.start)}</span><br>${T('expInfo')}`; };
  sh.querySelectorAll('#eRes button').forEach(b => b.onclick = () => { res = +b.dataset.v; syncR(); });
  sh.querySelectorAll('#eFmt button').forEach(b => b.onclick = () => { fmt = b.dataset.v; if (!pickMime(fmt).native) toast(T('notSup')); syncR(); });
  sh.querySelectorAll('#eQ button').forEach(b => b.onclick = () => { q = b.dataset.v; syncR(); });
  syncR();
  sh.querySelector('#eX').onclick = () => sh.close();
  sh.querySelector('#eGo').onclick = () => { S.exportRes = res; S.exportFmt = fmt; S.exportQ = q; changed(NP); runExport(sh, res, fmt, q); };
}

let cancelled = false;
// الصيغة المطلوبة إن دعمها الهاتف، وإلا MP4
function pickMime(fmt) {
  const C = {
    mp4: ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'],
    hevc: ['video/mp4;codecs=hvc1.1.6.L120.B0,mp4a.40.2', 'video/mp4;codecs=hev1.1.6.L120.B0,mp4a.40.2', 'video/mp4;codecs=hvc1', 'video/mp4;codecs=hevc'],
    webm: ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp9'],
    av1: ['video/webm;codecs=av01.0.08M.08,opus', 'video/mp4;codecs=av01.0.08M.08,mp4a.40.2', 'video/webm;codecs=av1,opus']
  };
  const m = (C[fmt] || []).find(x => window.MediaRecorder && MediaRecorder.isTypeSupported(x));
  if (m) return { mime: m, native: true };
  return { mime: [...C.mp4, 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(x => window.MediaRecorder && MediaRecorder.isTypeSupported(x)), native: false };
}
async function runExport(sh, res, fmt, q) {
  cancelled = false; exporting = true; Boura.keepScreenOn(true);
  sh.querySelector('#eGo').disabled = true; sh.querySelector('#eRes').parentElement.hidden = true;
  // مؤشر التقدّم: نسبة ومرحلة ووقت منقضٍ ومتبقٍ
  const bar = sh.querySelector('#eProg'), st = sh.querySelector('#eSt'); sh.querySelector('#eRp').hidden = false; sh.querySelector('#eInfo').hidden = true;
  sh.querySelector('#eFmt').parentElement.hidden = sh.querySelector('#eQ').parentElement.hidden = true;
  sh.querySelector('#eGo').hidden = true;
  const t0 = performance.now(), mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const steps = n => ['#es1', '#es2'].forEach((id, k) => { sh.querySelector(id).classList.toggle('on', k + 1 === n); sh.querySelector(id).classList.toggle('done', k + 1 < n || n > 2); });
  const setP = (p, txt) => {
    p = Math.max(0, Math.min(1, p));
    bar.firstElementChild.style.width = (p * 100) + '%'; st.textContent = txt;
    sh.querySelector('#ePct').textContent = Math.round(p * 100) + '%';
    const el = (performance.now() - t0) / 1000;
    sh.querySelector('#eEl').textContent = mmss(el);
    sh.querySelector('#eEta').textContent = p > .03 && p < 1 ? mmss(el * (1 - p) / p) : (p >= 1 ? '0:00' : '—');
  };
  steps(1);
  audio(); await actx.resume();
  const { W, H } = E.outSize(S.aspect, res, vid.videoWidth, vid.videoHeight);
  const oc = document.createElement('canvas'); oc.width = W; oc.height = H; const octx = oc.getContext('2d', { alpha: false });
  vid.pause(); vid.currentTime = S.trim.start; await new Promise(r => vid.addEventListener('seeked', r, { once: true }));
  const fps = 30;
  const tracks = [...oc.captureStream(fps).getVideoTracks(), ...expDest.stream.getAudioTracks()];
  const mime = pickMime(fmt || 'mp4').mime;
  const bpp = { high: 0.24, mid: 0.13, small: 0.07 }[q || 'mid'] * (/hvc|hev|av01|av1|vp9/.test(mime) ? 0.6 : 1);
  const mr = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, videoBitsPerSecond: Math.round(W * H * fps * bpp), audioBitsPerSecond: q === 'small' ? 96000 : 160000 });
  const chunks = []; mr.ondataavailable = e => e.data.size && chunks.push(e.data);
  gOut.gain.value = 0;
  const len = S.trim.end - S.trim.start, opt = { video: vid, ev, s: S, P };
  E.draw(octx, W, H, S.trim.start, opt);
  mr.start(1000);
  let done = false;
  const frame = () => {
    if (done) return;
    const t = vid.currentTime; E.draw(octx, W, H, t, opt); draw(t);
    const p = Math.min(1, (t - S.trim.start) / len); setP(p * .9, T('exporting'));
    sh.querySelector('#eFr').textContent = `${mmss(t - S.trim.start)} / ${mmss(len)}`;
    if (t >= S.trim.end - 0.01 || vid.ended || cancelled) return finish();
    vid.requestVideoFrameCallback ? vid.requestVideoFrameCallback(frame) : requestAnimationFrame(frame);
  };
  const keep = setInterval(() => { if (!done) { E.draw(octx, W, H, vid.currentTime, opt); if (vid.currentTime >= S.trim.end - .01 || vid.ended || cancelled) finish(); } }, 1000 / fps);
  let fin = false;
  async function finish() {
    if (fin) return; fin = true; done = true; clearInterval(keep); vid.pause(); gOut.gain.value = 1;
    await new Promise(r => { mr.onstop = r; mr.stop(); });
    if (cancelled) { exporting = false; Boura.keepScreenOn(false); return; }
    steps(2); sh.querySelector('#eFr').textContent = ''; setP(.92, T('saving'));
    try {
      const blob = new Blob(chunks, { type: mime }), tok = Boura.exportBegin(), CH = 1 << 20;
      for (let o = 0; o < blob.size; o += CH) {
        const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result.slice(fr.result.indexOf(',') + 1)); fr.onerror = rej; fr.readAsDataURL(blob.slice(o, o + CH)); });
        if (!Boura.exportChunk(tok, b64)) throw new Error('chunk');
        setP(.92 + .08 * Math.min(1, (o + CH) / blob.size), T('saving'));
      }
      const uri = Boura.exportEnd(tok, 'Boura-' + id, mime);
      if (!uri) throw new Error('save');
      steps(3); setP(1, T('saved') + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB');
      Boura.vibrate(40);
      sh.querySelector('#eAct').innerHTML = `<button class="btn gold" style="flex:1" id="eSh">${T('share')}</button><button class="btn mint" id="eOp">${T('open')}</button><button class="btn ghost" id="eDn">${T('done')}</button>`;
      sh.querySelector('#eSh').onclick = () => Boura.share(uri);
      sh.querySelector('#eOp').onclick = () => Boura.openVideo(uri);
      sh.querySelector('#eDn').onclick = () => sh.close();
    } catch (e) { setP(0, T('expFail')); toast(T('expFail'), true); }
    exporting = false; Boura.keepScreenOn(false);
  }
  await vid.play();
  vid.requestVideoFrameCallback ? vid.requestVideoFrameCallback(frame) : requestAnimationFrame(frame);
}

init();
