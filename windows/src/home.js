const $ = s => document.querySelector(s);
const api = window.bu2ra;
let sources = [], selected = null, countdown = 3, srcKind = 'screen';
const prefs = Object.assign({ hideSys: true, autoZoom: true, follow: true, trans: 0.75, smooth: true, motion3d: false, blur: true, spot: false, laser: false, lens: false, sound: false, keys: true, bg: true, zoomScale: 2, smoothVal: 0.65, cursorSize: 1.6, fps: 60, exportQ: 'mid', cursorStyle: 'light', click: 'ripple', fmt: 'mp4', frame: true }, JSON.parse(localStorage.prefs || '{}'));
if (prefs.ripple === false && !localStorage.migr) { prefs.click = 'none'; } localStorage.migr = 1;
const savePrefs = () => localStorage.prefs = JSON.stringify(prefs);

function toast(msg, bad) {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 4200);
}

// شرارات الخلفية
(() => { const sc = $('.scene'); for (let i = 0; i < 14; i++) { const s = document.createElement('div'); s.className = 'spark'; s.style.left = Math.random() * 100 + '%'; s.style.top = 30 + Math.random() * 70 + '%'; s.style.animationDelay = (Math.random() * 7) + 's'; sc.appendChild(s); } })();

const slim = s => ({ kind: s.kind, id: s.id, displayId: s.displayId, name: s.name, ids: s.ids, displayIds: s.displayIds });
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let needAccess = false;
async function loadSources() {
  needAccess = false;
  try { sources = await api.getSources(); needAccess = api.platform === 'darwin' && !sources.some(s => s.kind === 'screen') && await api.screenAccess() !== 'granted'; } catch (e) { $('#screens').innerHTML = '<div class="empty">تعذّر الوصول إلى الشاشات. أعد فتح البرنامج.</div>'; return; }
  renderSources();
}
function renderSources() {
  const box = $('#screens'); box.innerHTML = '';
  const list = sources.filter(s => s.kind === srcKind);
  // بطاقة «كل الشاشات معًا» حين توجد أكثر من شاشة
  const scr = sources.filter(s => s.kind === 'screen');
  if (srcKind === 'screen' && scr.length > 1) list.unshift({ kind: 'multi', id: 'multi', name: 'كل الشاشات معًا', ids: scr.map(s => s.id), displayIds: scr.map(s => s.displayId), thumbs: scr.map(s => s.thumb), w: scr.length });
  if (needAccess) {
    // ماك يحجب الشاشات عن البرنامج حتى يُمنح إذن تسجيل الشاشة، ولا يسري الإذن إلا بعد إعادة الفتح
    selected = null;
    box.innerHTML = '<div class="empty" style="grid-column:1/-1"><b>بؤرة تحتاج إذن «تسجيل الشاشة» من ماك.</b><br>افتح الإعدادات، فعّل «بؤرة» في قائمة تسجيل الشاشة، ثم اخرج من البرنامج وافتحه من جديد.<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn sm" id="accOpen">افتح إعدادات تسجيل الشاشة</button><button class="btn sm ghost" id="accQuit">⏻ خروج لإعادة الفتح</button></div></div>';
    $('#accOpen').onclick = () => api.openScreenSettings();
    $('#accQuit').onclick = () => api.quit();
    return;
  }
  if (!list.length) { box.innerHTML = `<div class="empty">${srcKind === 'window' ? 'لا توجد تطبيقات مفتوحة. افتح التطبيق الذي تريد تسجيله ثم اضغط ↻.' : 'لم تُعثر على شاشات.'}</div>`; return; }
  let n = 0;
  list.forEach((s, i) => {
    const el = document.createElement('div'); el.className = 'scr' + (s.kind === 'window' ? ' win' : ''); el.tabIndex = 0; el.style.animationDelay = (i * 50) + 'ms';
    const title = s.kind === 'screen' ? (s.primary ? 'الشاشة الرئيسية' : 'شاشة ' + (++n)) : esc(s.name);
    const pic = s.kind === 'multi' ? `<div class="multi">${s.thumbs.map(t => `<img src="${t}" alt="">`).join('')}</div>` : `<img src="${s.thumb}" alt="">`;
    el.innerHTML = `${pic}<div class="nm"><b>${s.icon ? `<img class="ico" src="${s.icon}" alt="">` : ''}<span>${title}</span></b>${s.kind === 'screen' ? `<span class="dim" dir="ltr">${s.w}×${s.h}</span>` : s.kind === 'multi' ? `<span class="dim">${s.w} شاشات · يتبع الفأرة</span>` : ''}</div>`;
    el.onclick = () => { select(s, el); api.previewTarget(slim(s)); };
    el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') el.onclick(); };
    box.appendChild(el);
    if (selected && selected.id === s.id) select(s, el);
  });
  if (!selected || selected.kind !== srcKind || !list.some(s => s.id === selected.id)) {
    const first = list.find(s => s.primary) || list.find(s => s.kind !== 'multi') || list[0];
    select(first, [...box.children][list.indexOf(first)]);
  }
}
function select(s, el) { selected = s; document.querySelectorAll('.scr').forEach(x => x.classList.toggle('sel', x === el)); $('#go').textContent = s.kind === 'window' ? '● سجّل هذا التطبيق' : s.kind === 'multi' ? '● سجّل الشاشات كلها' : '● ابدأ التسجيل'; }
document.querySelectorAll('#srcTabs button').forEach(b => b.onclick = async () => {
  srcKind = b.dataset.k; document.querySelectorAll('#srcTabs button').forEach(x => x.classList.toggle('on', x === b));
  await loadSources();
});
$('#refresh').onclick = loadSources;
// خروج نهائي: يُسأل المستخدم إن كان تسجيل جارٍ حتى لا يضيع
$('#quit').onclick = () => { if (rec && !confirm('يوجد تسجيل جارٍ. الخروج الآن يضيّعه. أتخرج؟')) return; api.quit(); };
window.addEventListener('focus', () => { if (!rec) loadSources(); });

// المؤثرات قبل التسجيل: كل مجموعة في مربع، تُحفظ وتُطبَّق تلقائيًا على الفيديو
const SEGS = [['#pZoom', 'zoomScale', Number], ['#pTrans', 'trans', Number], ['#pSmooth', 'smoothVal', Number], ['#pSize', 'cursorSize', Number], ['#pCur', 'cursorStyle', String], ['#pClick', 'click', String], ['#pFps', 'fps', Number], ['#pQ', 'exportQ', String], ['#pFmt', 'fmt', String]];
const FMT_HINT = { mp4: 'H.264 — يعمل في كل الأجهزة والمواقع', hevc: 'H.265 — نحو نصف حجم MP4 بالجودة نفسها', webm: 'VP9 — صغير ومناسب للمواقع', av1: 'AV1 — أصغر حجم، وتحويله أبطأ', mov: 'MOV — لبرامج المونتاج', gif: 'GIF — صورة متحركة بلا صوت', webp: 'WebP — متحركة أصغر بكثير من GIF' };
function syncChips() {
  document.querySelectorAll('#feat .chip').forEach(c => c.classList.toggle('on', !!prefs[c.dataset.k]));
  SEGS.forEach(([id, k, cv]) =>
    document.querySelectorAll(id + ' button').forEach(b => b.classList.toggle('on', cv(b.dataset.v) === prefs[k])));
  $('#frameOn').checked = prefs.frame;
  $('#fmtHint').textContent = FMT_HINT[prefs.fmt] || '';
}
document.querySelectorAll('#feat .chip').forEach(c => c.onclick = () => {
  prefs[c.dataset.k] = !prefs[c.dataset.k]; savePrefs(); syncChips();
  toast(`${c.textContent}: ${prefs[c.dataset.k] ? 'مفعّل' : 'مطفأ'}`);
});
SEGS.forEach(([id, k, cv]) =>
  document.querySelectorAll(id + ' button').forEach(b => b.onclick = () => { prefs[k] = cv(b.dataset.v); savePrefs(); syncChips(); }));
$('#frameOn').onchange = () => { prefs.frame = $('#frameOn').checked; savePrefs(); };
syncChips();

async function loadDevices() {
  try { const t = await navigator.mediaDevices.getUserMedia({ audio: true }); t.getTracks().forEach(x => x.stop()); } catch {}
  const devs = await navigator.mediaDevices.enumerateDevices();
  const mics = devs.filter(d => d.kind === 'audioinput'), cams = devs.filter(d => d.kind === 'videoinput');
  $('#micSel').innerHTML = mics.map(d => `<option value="${d.deviceId}">${d.label || 'ميكروفون'}</option>`).join('') || '<option value="">لا يوجد ميكروفون</option>';
  $('#camSel').innerHTML = cams.map(d => `<option value="${d.deviceId}">${d.label || 'كاميرا'}</option>`).join('') || '<option value="">لا توجد كاميرا</option>';
}

let camPreview = null;
async function updateCamPreview() {
  if (camPreview) { camPreview.getTracks().forEach(t => t.stop()); camPreview = null; }
  const v = $('#camPrev');
  if (!$('#cam').checked) { v.style.display = 'none'; return; }
  try {
    camPreview = await navigator.mediaDevices.getUserMedia({ video: { deviceId: $('#camSel').value || undefined, width: 1280, height: 720 } });
    v.srcObject = camPreview; v.style.display = 'block'; v.play();
  } catch { toast('تعذّر تشغيل الكاميرا؛ تأكد أنها موصولة وغير مستخدمة في برنامج آخر', true); $('#cam').checked = false; $('#camBox').hidden = true; }
}

$('#mic').onchange = () => $('#micBox').hidden = !$('#mic').checked;
$('#cam').onchange = () => { $('#camBox').hidden = !$('#cam').checked; updateCamPreview(); };
$('#camSel').onchange = updateCamPreview;
document.querySelectorAll('#cd button').forEach(b => b.onclick = () => { countdown = +b.dataset.v; document.querySelectorAll('#cd button').forEach(x => x.classList.toggle('on', x === b)); });
$('#openFolder').onclick = () => api.openFolder();

async function loadRecent() {
  const list = await api.listProjects(); const box = $('#recent');
  if (!list.length) { box.innerHTML = '<div class="empty">لا توجد تسجيلات بعد. اختر شاشة واضغط «ابدأ التسجيل».</div>'; return; }
  const fmt = new Intl.DateTimeFormat('ar', { dateStyle: 'medium', timeStyle: 'short' });
  box.innerHTML = '';
  list.forEach(p => {
    const el = document.createElement('div'); el.className = 'proj';
    const d = Math.round(p.duration || 0);
    el.innerHTML = `<div class="pth">${p.thumb ? `<img src="${p.thumb}" alt="">` : '<i>▶</i>'}<span class="pd" dir="ltr">${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}</span></div><b>${p.name}</b><small>${fmt.format(p.time)} · ${(p.size / 1048576).toFixed(1)} م.ب</small><button class="del" title="احذف التسجيل" aria-label="احذف التسجيل">✕</button>`;
    el.onclick = () => openEditor(p.dir);
    el.querySelector('.del').onclick = async e => { e.stopPropagation(); if (confirm('تُنقل هذه التسجيلة إلى سلة المحذوفات. متابعة؟')) { await api.deleteProject(p.dir); loadRecent(); } };
    box.appendChild(el);
  });
}
function openEditor(dir) { location.href = 'editor.html?dir=' + encodeURIComponent(dir); }

// ---------------- التسجيل ----------------
let rec = null;
function pickMime(list) { return list.find(m => MediaRecorder.isTypeSupported(m)) || ''; }

async function startRecording() {
  if (!selected) return toast(needAccess ? 'امنح بؤرة إذن «تسجيل الشاشة» من إعدادات ماك ثم أعد فتحها' : 'اختر شاشة أولًا', true);
  const btn = $('#go'); btn.disabled = true;
  if (camPreview) { camPreview.getTracks().forEach(t => t.stop()); camPreview = null; }
  try {
    await api.prepareRecording({ source: slim(selected), countdown, frame: prefs.frame });
    const cursorMode = prefs.hideSys ? 'never' : 'always';
    const display = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: prefs.fps, max: prefs.fps }, cursor: cursorMode },
      audio: $('#sysAudio').checked
    });
    // الشاشات الإضافية (تسجيل كل الشاشات معًا)
    const extraStreams = [];
    if (selected.kind === 'multi') {
      for (const id of selected.ids.slice(1)) {
        api.setPendingSource(id);
        extraStreams.push(await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 60, max: 60 }, cursor: cursorMode }, audio: false }));
      }
    }
    const tracks = [display.getVideoTracks()[0]];
    const ctx = new AudioContext(); const dest = ctx.createMediaStreamDestination(); let hasAudio = false;
    if (display.getAudioTracks().length) { ctx.createMediaStreamSource(new MediaStream(display.getAudioTracks())).connect(dest); hasAudio = true; }
    let micStream = null;
    if ($('#mic').checked && $('#micSel').value) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: $('#micSel').value, noiseSuppression: true, echoCancellation: true, autoGainControl: true } });
        ctx.createMediaStreamSource(micStream).connect(dest); hasAudio = true;
      } catch { toast('لم يُفتح الميكروفون؛ سيكمل التسجيل بدونه', true); }
    }
    if (hasAudio) tracks.push(dest.stream.getAudioTracks()[0]);
    const s = display.getVideoTracks()[0].getSettings();
    const px = (s.width || 1920) * (s.height || 1080);
    const mr = new MediaRecorder(new MediaStream(tracks), {
      mimeType: pickMime(['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']),
      videoBitsPerSecond: Math.round(Math.min(40e6, Math.max(8e6, px * 60 * 0.12))), audioBitsPerSecond: 160000
    });
    let camStream = null, camRec = null;
    if ($('#cam').checked && $('#camSel').value) {
      try {
        camStream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: $('#camSel').value, width: 1280, height: 720, frameRate: 30 } });
        camRec = new MediaRecorder(camStream, { mimeType: pickMime(['video/webm;codecs=vp8', 'video/webm']), videoBitsPerSecond: 4e6 });
      } catch { toast('لم تُفتح الكاميرا؛ سيكمل التسجيل بدونها', true); }
    }
    const extraRecs = extraStreams.map(st => {
      const es = st.getVideoTracks()[0].getSettings();
      const r = new MediaRecorder(st, { mimeType: pickMime(['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']), videoBitsPerSecond: Math.round(Math.min(30e6, Math.max(6e6, (es.width || 1920) * (es.height || 1080) * 60 * 0.1))) });
      const o = { r, st, chunks: [], t0: 0 }; r.ondataavailable = e => e.data.size && o.chunks.push(e.data); r.onstart = () => { o.t0 = Date.now(); }; return o;
    });
    rec = { mr, camRec, extraRecs, chunks: [], camChunks: [], display, micStream, camStream, ctx, paused: false, t0: 0, camT0: 0, pausedMs: 0, pausedAt: 0, w: s.width, h: s.height };
    mr.ondataavailable = e => e.data.size && rec.chunks.push(e.data);
    if (camRec) camRec.ondataavailable = e => e.data.size && rec.camChunks.push(e.data);
    mr.onstart = () => { rec.t0 = Date.now(); api.recordingStarted(rec.t0); };
    if (camRec) camRec.onstart = () => { rec.camT0 = Date.now(); };
    display.getVideoTracks()[0].onended = () => stopRecording();
    if (camRec) camRec.start(1000);
    extraRecs.forEach(o => o.r.start(1000));
    mr.start(1000);
  } catch (e) {
    console.error(e); toast('تعذّر بدء التسجيل: ' + (e.message || e), true);
    await api.cancelRecording(); btn.disabled = false; rec = null;
  }
}

function togglePause() {
  if (!rec) return;
  rec.paused = !rec.paused;
  if (rec.paused) { rec.mr.pause(); rec.camRec && rec.camRec.pause(); rec.extraRecs.forEach(o => o.r.pause()); rec.pausedAt = Date.now(); }
  else { rec.mr.resume(); rec.camRec && rec.camRec.resume(); rec.extraRecs.forEach(o => o.r.resume()); rec.pausedMs += Date.now() - rec.pausedAt; }
  api.setPaused(rec.paused);
}

function stopRec(r) { return new Promise(res => { if (!r || r.state === 'inactive') return res(); r.onstop = res; r.stop(); }); }

async function stopRecording(cancel) {
  if (!rec || rec.stopping) return; const r = rec; r.stopping = true;
  if (r.paused) { r.pausedMs += Date.now() - r.pausedAt; }
  const duration = (Date.now() - r.t0 - r.pausedMs) / 1000;
  await Promise.all([stopRec(r.mr), stopRec(r.camRec), ...r.extraRecs.map(o => stopRec(o.r))]);
  r.display.getTracks().forEach(t => t.stop());
  r.extraRecs.forEach(o => o.st.getTracks().forEach(t => t.stop()));
  r.micStream && r.micStream.getTracks().forEach(t => t.stop());
  r.camStream && r.camStream.getTracks().forEach(t => t.stop());
  r.ctx.close(); rec = null;
  if (cancel) { await api.cancelRecording(); $('#go').disabled = false; toast('أُلغي التسجيل'); return; }
  document.body.insertAdjacentHTML('beforeend', '<div class="toast" id="saving">جارٍ حفظ التسجيل وتجهيز المحرر…</div>');
  const screenBuf = await new Blob(r.chunks, { type: 'video/webm' }).arrayBuffer();
  const camBuf = r.camChunks.length ? await new Blob(r.camChunks, { type: 'video/webm' }).arrayBuffer() : null;
  const extraBufs = await Promise.all(r.extraRecs.map(o => new Blob(o.chunks, { type: 'video/webm' }).arrayBuffer()));
  try {
    const dir = await api.saveRecording({ screenBuf, extraBufs, camBuf, meta: {
      offsets: [0, ...r.extraRecs.map(o => (o.t0 - r.t0) / 1000)], duration, camOffset: r.camT0 ? (r.camT0 - r.t0) / 1000 : 0, videoW: r.w, videoH: r.h, prefs, sourceName: selected.kind === 'window' ? selected.name : '' } });
    openEditor(dir);
  } catch (e) { toast('تعذّر حفظ التسجيل: ' + e.message, true); $('#go').disabled = false; }
}

api.on('toolbar-cmd', cmd => { if (cmd === 'stop') stopRecording(); else if (cmd === 'pause') togglePause(); else if (cmd === 'cancel') stopRecording(true); });
$('#go').onclick = startRecording;

loadSources(); loadDevices(); loadRecent();

try { $('#ver').textContent = 'الإصدار ' + api.version; document.title = 'بؤرة ' + api.version; } catch {}
