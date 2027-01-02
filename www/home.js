const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let opts = Object.assign({ mic: true, bubble: true, countdown: 3, quality: 1080, fps: 60 }, JSON.parse(JSON.parse(Boura.state()).opts || '{}'));
opts.fx = Object.assign({ autoZoom: true, follow: true, taps: true, motion3d: false, blur: true, spot: false, laser: false, lens: false, zoom: 1.9, speed: 0.7, tap: 'ripple', tapSize: 1, frame: 'dark', q: 'mid', fmt: 'mp4' }, opts.fx || {});
const FSEGS = [['#pZoom', 'zoom', Number], ['#pSpeed', 'speed', Number], ['#pTap', 'tap', String], ['#pTapSize', 'tapSize', Number], ['#pFrame', 'frame', String], ['#pQ', 'q', String], ['#pFmt', 'fmt', String]];
const FHINT = { mp4: 'hMp4', hevc: 'hHevc', webm: 'hWebm', av1: 'hAv1' };
const saveOpts = () => Boura.saveOpts(JSON.stringify(opts));

function bindSeg(id, key) {
  const box = $(id);
  const sync = () => box.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === opts[key]));
  box.querySelectorAll('button').forEach(b => b.onclick = () => { tick(); opts[key] = +b.dataset.v; sync(); saveOpts(); });
  sync();
}
// المؤثرات قبل التسجيل
function syncFx() {
  document.querySelectorAll('#chips button').forEach(b => b.classList.toggle('on', !!opts.fx[b.dataset.k]));
  FSEGS.forEach(([id, k, cv]) =>
    document.querySelectorAll(id + ' button').forEach(b => b.classList.toggle('on', cv(b.dataset.v) === opts.fx[k])));
  $('#fmtHint').textContent = T(FHINT[opts.fx.fmt] || 'hMp4');
}
document.querySelectorAll('#chips button').forEach(b => b.onclick = () => { tick(); opts.fx[b.dataset.k] = !opts.fx[b.dataset.k]; saveOpts(); syncFx(); });
FSEGS.forEach(([id, k, cv]) =>
  document.querySelectorAll(id + ' button').forEach(b => b.onclick = () => { tick(); opts.fx[k] = cv(b.dataset.v); saveOpts(); syncFx(); }));
syncFx();
$('#ver').textContent = appVersion ? 'v' + appVersion : '';
bindSeg('#oCd', 'countdown'); bindSeg('#oQ', 'quality'); bindSeg('#oFps', 'fps');
$('#oMic').checked = opts.mic; $('#oBubble').checked = opts.bubble;
$('#oMic').onchange = () => { opts.mic = $('#oMic').checked; saveOpts(); };
$('#oBubble').onchange = () => { opts.bubble = $('#oBubble').checked; saveOpts(); };

function stateBtn(on, onClick) {
  if (on) return '<span class="ok">✓ ' + T('enabled') + '</span>';
  return `<button class="btn mint sm shine" data-act="${onClick}">${T('enable')}</button>`;
}
function refresh() {
  const s = JSON.parse(Boura.state());
  $('#sMic').innerHTML = stateBtn(s.mic && s.notif, 'perms');
  const touchAvail = s.touchAvail !== false; // نسخة Google Play بلا تتبّع اللمسات
  const tr = $('#sTouch').closest('.row'); if (tr) tr.style.display = touchAvail ? '' : 'none';
  // مؤثرات تعتمد على مواضع اللمس تُخفى حين لا يتوفر تتبّع اللمسات
  document.querySelectorAll('#chips [data-k="autoZoom"],#chips [data-k="follow"],#chips [data-k="taps"]').forEach(b => b.style.display = touchAvail ? '' : 'none');
  document.querySelectorAll('[data-t="f1"],[data-t="f2"]').forEach(e => { const f = e.closest('.feat'); if (f) f.style.display = touchAvail ? '' : 'none'; });
  $('#sTouch').innerHTML = touchAvail ? stateBtn(s.touch, 'touch') : '';
  $('#sBubble').innerHTML = stateBtn(s.overlay, 'overlay');
  const need = touchAvail ? [s.mic && s.notif, s.touch, s.overlay] : [s.mic && s.notif, s.overlay];
  const n = need.filter(Boolean).length;
  $('#setupN').textContent = n + '/' + need.length;
  $('#setupT').textContent = n === need.length ? T('setupDone') : T('setup');
  $$('[data-act]').forEach(b => b.onclick = () => { tick(); act(b.dataset.act); });
}
function act(a) {
  if (a === 'perms') Boura.requestPerms();
  else if (a === 'overlay') Boura.openOverlay();
  else if (a === 'touch') touchGuide();
}
function touchGuide() {
  const sh = sheet(`<h3>${T('touchTitle')}</h3><p>${T('touchWhy')}</p>
    <ol class="steps"><li>${T('touchS1')}</li><li>${T('touchS2')}</li><li>${T('touchS3')}</li></ol>
    <div class="note">${T('touchNote')}</div>
    <div style="display:flex;gap:10px;margin-top:6px"><button class="btn gold" style="flex:1" id="goT">${T('openSettings')}</button><button class="btn mint" id="goI">${T('appInfo')}</button></div>`);
  sh.querySelector('#goT').onclick = () => { Boura.openTouch(); sh.close(); };
  sh.querySelector('#goI').onclick = () => { Boura.openAppInfo(); };
}
window.onResumeApp = () => { refresh(); if (!$('#pLib').hidden) loadLib(); };
window.onCaptureDenied = () => toast(T('captureDenied'), true);

$('#rec').onclick = () => {
  tick();
  const s = JSON.parse(Boura.state());
  if (s.platform === 'apple') { Boura.startRecording(JSON.stringify(opts)); return; }
  if (opts.mic && !s.mic) { Boura.requestPerms(); return; }
  if (s.touchAvail !== false && !s.touch && !sessionStorage.touchAsked) { sessionStorage.touchAsked = 1; touchGuide(); return; }
  Boura.startRecording(JSON.stringify(opts));
};

// التبويبات
function show(p) {
  $$('.page').forEach(x => { x.hidden = x.id !== p; if (x.id === p) { x.classList.remove('view'); void x.offsetWidth; x.classList.add('view'); } });
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.p === p));
  if (p === 'pLib') loadLib();
}
$$('#tabs button').forEach(b => b.onclick = () => { tick(); show(b.dataset.p); });
window.onBack = () => { if ($('#pRec').hidden) { show('pRec'); return true; } return false; };

function loadLib() {
  const list = JSON.parse(Boura.list());
  const box = $('#libBox');
  if (!list.length) { box.innerHTML = `<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 9l5 3-5 3z"/></svg><div>${T('libEmpty')}</div></div>`; return; }
  const df = new Intl.DateTimeFormat(getLang() === 'en' ? 'en' : 'ar', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  box.innerHTML = '<div class="lib">' + list.map((r, i) => `<div class="item" data-id="${r.id}" style="animation-delay:${i * 45}ms">
    ${r.thumb ? `<img class="th" src="../rec/${r.id}/thumb.jpg" alt="">` : '<div class="th"></div>'}
    <span class="dur num ltr">${fmtD(r.duration)}</span><button class="del" aria-label="${T('del')}">✕</button>
    <div class="meta"><b>${r.title || df.format(r.time)}</b><small><span class="num">${r.touches || 0}</span> ${T('taps')} · <span class="num">${(r.size / 1048576).toFixed(0)}</span> MB</small></div></div>`).join('') + '</div>';
  $$('.item').forEach(el => {
    el.onclick = () => { tick(); location.href = 'editor.html?id=' + el.dataset.id; };
    el.querySelector('.del').onclick = e => { e.stopPropagation(); if (confirm(T('delQ'))) { Boura.remove(el.dataset.id); el.style.transition = 'transform .25s, opacity .25s'; el.style.transform = 'scale(.8)'; el.style.opacity = 0; setTimeout(loadLib, 260); } };
  });
}

// اللغة
$$('#langSeg button').forEach(b => {
  b.classList.toggle('on', b.dataset.v === getLang());
  b.onclick = () => { tick(); Boura.setLang(b.dataset.v); applyLang(b.dataset.v); $$('#langSeg button').forEach(x => x.classList.toggle('on', x === b)); refresh(); };
});

refresh();
if (location.hash === '#lib') show('pLib');
