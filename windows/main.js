// بؤرة — مسجّل الشاشة بالتكبير التلقائي وتأثيرات المؤشر
const { app, BrowserWindow, ipcMain, desktopCapturer, screen, session, dialog, shell, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

let uio = null;
try { uio = require('uiohook-napi'); } catch (e) { console.warn('uiohook unavailable', e.message); }

app.commandLine.appendSwitch('enable-features', 'WebCodecs');
const isWin = process.platform === 'win32';

// دوال ويندوز لمعرفة مكان نافذة التطبيق المسجَّل ومتابعتها
let win32 = null;
if (isWin) {
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll'), dwm = koffi.load('dwmapi.dll');
    const RECT = koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
    const GetWindowRect = user32.func('bool __stdcall GetWindowRect(intptr hWnd, _Out_ RECT *r)');
    const IsIconic = user32.func('bool __stdcall IsIconic(intptr hWnd)');
    const IsWindow = user32.func('bool __stdcall IsWindow(intptr hWnd)');
    const ShowWindow = user32.func('bool __stdcall ShowWindow(intptr hWnd, int cmd)');
    const SetForegroundWindow = user32.func('bool __stdcall SetForegroundWindow(intptr hWnd)');
    const DwmGetWindowAttribute = dwm.func('long __stdcall DwmGetWindowAttribute(intptr hWnd, uint32 attr, _Out_ RECT *r, uint32 cb)');
    win32 = {
      rect(h) {
        const r = {};
        if (DwmGetWindowAttribute(h, 9, r, 16) !== 0 && !GetWindowRect(h, r)) return null;
        const pr = { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top };
        try { return screen.screenToDipRect(null, pr); } catch { return pr; }
      },
      alive: h => IsWindow(h), minimized: h => IsIconic(h),
      focus(h) { try { if (IsIconic(h)) ShowWindow(h, 9); SetForegroundWindow(h); } catch {} }
    };
  } catch (e) { console.warn('koffi unavailable', e.message); }
}
const hwndOf = id => { const m = /^window:(\d+):/.exec(id || ''); return m ? Number(m[1]) : 0; };

let mainWin = null, toolbarWin = null, countdownWin = null;
let pendingSourceId = null; // للمعالج getDisplayMedia

// ---------- مسارات ----------
function projectsRoot() {
  const p = path.join(app.getPath('videos'), 'بؤرة');
  fs.mkdirSync(p, { recursive: true });
  return p;
}
function ffmpegPath() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'bin', isWin ? 'ffmpeg.exe' : 'ffmpeg');
  if (isWin) return path.join(__dirname, 'build', 'ffmpeg.exe');
  try { return require('ffmpeg-static'); } catch { return 'ffmpeg'; }
}
function runFfmpeg(args, onProgress) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath(), ['-y', '-hide_banner', ...args], { windowsHide: true });
    let err = '';
    p.stderr.on('data', d => {
      const s = d.toString(); err += s; if (err.length > 20000) err = err.slice(-10000);
      const m = s.match(/time=(\d+):(\d+):(\d+\.\d+)/);
      if (m && onProgress) onProgress(+m[1] * 3600 + +m[2] * 60 + +m[3]);
    });
    p.on('error', reject);
    p.on('close', code => code === 0 ? resolve() : reject(new Error('ffmpeg: ' + err.slice(-600))));
  });
}

// ---------- النوافذ ----------
function createMain() {
  mainWin = new BrowserWindow({
    width: 1280, height: 820, minWidth: 720, minHeight: 520,
    backgroundColor: '#0b0805', title: 'بؤرة ' + app.getVersion(), show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, backgroundThrottling: false }
  });
  mainWin.loadFile(path.join(__dirname, 'src', 'home.html'));
  mainWin.once('ready-to-show', () => mainWin.show());
  if (process.env.BU2RA_TEST) {
    const [page, out, wait] = process.env.BU2RA_TEST.split('|');
    if (page) mainWin.loadURL(pathToFileURL(path.join(__dirname, 'src', page.split('?')[0])).href + (page.includes('?') ? '?' + page.split('?')[1] : ''));
    mainWin.webContents.on('console-message', (_e, _l, m) => console.log('[page]', m));
    setTimeout(async () => { const img = await mainWin.webContents.capturePage(); fs.writeFileSync(out, img.toPNG()); app.quit(); }, +wait || 4000);
  }
  mainWin.on('closed', () => { mainWin = null; app.quit(); });
}

function createToolbar(display) {
  const w = 300, h = 64;
  const b = display.workArea;
  toolbarWin = new BrowserWindow({
    width: w, height: h, x: Math.round(b.x + (b.width - w) / 2), y: b.y + b.height - h - 24,
    frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: false,
    focusable: true, hasShadow: false, title: 'بؤرة — يسجّل',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
  });
  toolbarWin.setAlwaysOnTop(true, 'screen-saver');
  toolbarWin.setContentProtection(true); // لا يظهر في الفيديو
  toolbarWin.loadFile(path.join(__dirname, 'src', 'toolbar.html'));
}

function showCountdown(display, seconds) {
  return new Promise(resolve => {
    if (!seconds) return resolve();
    const b = display.bounds;
    countdownWin = new BrowserWindow({
      x: b.x, y: b.y, width: b.width, height: b.height, frame: false, transparent: true,
      alwaysOnTop: true, skipTaskbar: true, focusable: false, hasShadow: false,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
    });
    countdownWin.setIgnoreMouseEvents(true);
    countdownWin.setAlwaysOnTop(true, 'screen-saver');
    countdownWin.setContentProtection(true);
    countdownWin.loadFile(path.join(__dirname, 'src', 'countdown.html'), { query: { s: String(seconds) } });
    setTimeout(() => { if (countdownWin) { countdownWin.close(); countdownWin = null; } resolve(); }, seconds * 1000 + 150);
  });
}

// ---------- إطار حول ما يُسجَّل (لا يظهر في الفيديو) ----------
let frameWin = null, frameTimer = null, frameHideT = null, extraFrames = [];
function unionOf(list) {
  const x = Math.min(...list.map(b => b.x)), y = Math.min(...list.map(b => b.y));
  const r = Math.max(...list.map(b => b.x + b.width)), btm = Math.max(...list.map(b => b.y + b.height));
  return { x, y, width: r - x, height: btm - y };
}
function targetBounds(t) {
  if (t.kind === 'window') return win32 ? win32.rect(t.hwnd) : null;
  if (t.kind === 'multi') return unionOf(t.displays.map(d => d.bounds));
  return t.display.bounds;
}
function frameWindow(rect, mode, label, isWin) {
  const w = new BrowserWindow({
    ...rect, frame: false, transparent: true, resizable: false, movable: false, focusable: false,
    skipTaskbar: true, hasShadow: false, alwaysOnTop: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
  });
  w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, 'screen-saver'); w.setContentProtection(true);
  w.loadFile(path.join(__dirname, 'src', 'frame.html'), { query: { mode, label: label || '', win: isWin ? '1' : '0' } });
  w.once('ready-to-show', () => !w.isDestroyed() && w.showInactive());
  return w;
}
function showFrame(t, mode, label) {
  clearTimeout(frameHideT);
  extraFrames.forEach(w => !w.isDestroyed() && w.close()); extraFrames = [];
  if (t.kind === 'multi') {
    // إطار على كل شاشة
    if (frameWin && !frameWin.isDestroyed()) frameWin.close();
    frameWin = frameWindow(t.displays[0].bounds, mode, label || 'كل الشاشات', false);
    extraFrames = t.displays.slice(1).map(d => frameWindow(d.bounds, mode, label || 'كل الشاشات', false));
    return;
  }
  const b = targetBounds(t);
  if (!b) return;
  const pad = t.kind === 'window' ? 8 : 0;
  const rect = { x: Math.round(b.x - pad), y: Math.round(b.y - pad), width: Math.round(b.width + pad * 2), height: Math.round(b.height + pad * 2) };
  if (!frameWin || frameWin.isDestroyed()) {
    frameWin = new BrowserWindow({
      ...rect, frame: false, transparent: true, resizable: false, movable: false, focusable: false,
      skipTaskbar: true, hasShadow: false, alwaysOnTop: true, show: false,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
    });
    frameWin.setIgnoreMouseEvents(true);
    frameWin.setAlwaysOnTop(true, 'screen-saver');
    frameWin.setContentProtection(true);
    frameWin.loadFile(path.join(__dirname, 'src', 'frame.html'), { query: { mode, label: label || '', win: t.kind === 'window' ? '1' : '0' } });
    frameWin.once('ready-to-show', () => frameWin && frameWin.showInactive());
  } else {
    frameWin.setBounds(rect);
    frameWin.webContents.send('frame-mode', { mode, label });
    frameWin.showInactive();
  }
  clearInterval(frameTimer);
  if (t.kind === 'window' && win32) {
    // يتبع النافذة إن تحركت أو صغُرت
    frameTimer = setInterval(() => {
      if (!frameWin || frameWin.isDestroyed()) return clearInterval(frameTimer);
      if (!win32.alive(t.hwnd)) return frameWin.hide();
      if (win32.minimized(t.hwnd)) { frameWin.hide(); return; }
      const r = win32.rect(t.hwnd); if (!r) return;
      const nb = { x: Math.round(r.x - pad), y: Math.round(r.y - pad), width: Math.round(r.width + pad * 2), height: Math.round(r.height + pad * 2) };
      const ob = frameWin.getBounds();
      if (nb.x !== ob.x || nb.y !== ob.y || nb.width !== ob.width || nb.height !== ob.height) frameWin.setBounds(nb);
      if (!frameWin.isVisible()) frameWin.showInactive();
    }, 50);
  }
}
function hideFrame(delay) {
  clearTimeout(frameHideT);
  frameHideT = setTimeout(() => { clearInterval(frameTimer); if (frameWin && !frameWin.isDestroyed()) frameWin.close(); frameWin = null; extraFrames.forEach(w => !w.isDestroyed() && w.close()); extraFrames = []; }, delay || 0);
}

// ---------- تتبع الفأرة ----------
const track = {
  on: false, paused: false, start: 0, pausedAt: 0, pausedTotal: 0,
  display: null, target: null, bounds: null, baseBounds: null, moves: [], clicks: [], keys: [], timer: null, lastX: -1, lastY: -1
};
function tNow() { return (Date.now() - track.start - track.pausedTotal) / 1000; }
function norm(pt) {
  const b = track.bounds || track.display.bounds;
  return { x: (pt.x - b.x) / b.width, y: (pt.y - b.y) / b.height };
}
const keyNames = {};
if (uio) for (const [k, v] of Object.entries(uio.UiohookKey)) keyNames[v] = k;

function onMouseDown(e) {
  if (!track.on || track.paused) return;
  let pt = { x: e.x, y: e.y };
  try { if (isWin) pt = screen.screenToDipPoint(pt); } catch {}
  const n = norm(pt);
  // في وضع التطبيق الواحد: تُهمل النقرات خارج نافذته
  if (track.target && track.target.kind === 'window' && (n.x < 0 || n.x > 1 || n.y < 0 || n.y > 1)) return;
  track.clicks.push({ t: tNow(), x: n.x, y: n.y, b: e.button });
}
function onKeyDown(e) {
  if (!track.on || track.paused) return;
  const name = keyNames[e.keycode];
  if (!name || /^(Ctrl|Alt|Shift|Meta)/.test(name)) return;
  const mods = [];
  if (e.ctrlKey) mods.push('Ctrl'); if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift'); if (e.metaKey) mods.push('Win');
  track.keys.push({ t: tNow(), k: name, m: mods });
}
if (uio) {
  uio.uIOhook.on('mousedown', onMouseDown);
  uio.uIOhook.on('keydown', onKeyDown);
}
let hookStarted = false;
function startHook() {
  if (!uio || hookStarted) return;
  try { uio.uIOhook.start(); hookStarted = true; } catch (e) { console.warn('hook start failed', e.message); }
}
function stopHook() {
  if (!uio || !hookStarted) return;
  try { uio.uIOhook.stop(); } catch {} hookStarted = false;
}

function beginTracking(startMs) {
  track.on = true; track.paused = false; track.start = startMs; track.pausedTotal = 0;
  track.moves = []; track.clicks = []; track.keys = [];
  startHook();
  track.bounds = track.baseBounds = targetBounds(track.target) || track.display.bounds;
  track.timer = setInterval(() => {
    if (track.paused) return;
    if (track.target.kind === 'window') { const r = targetBounds(track.target); if (r && r.width > 0) track.bounds = r; }
    const p = screen.getCursorScreenPoint();
    const n = norm(p);
    track.moves.push([+tNow().toFixed(3), +n.x.toFixed(5), +n.y.toFixed(5)]);
  }, 1000 / 60);
}
function endTracking() {
  clearInterval(track.timer); track.on = false; stopHook();
  hideFrame();
  const b = track.baseBounds || track.display.bounds;
  let multi = {};
  if (track.target.kind === 'multi') {
    const u = b;
    multi = { union: { width: u.width, height: u.height }, layout: track.target.displays.map(d => ({ x: (d.bounds.x - u.x) / u.width, y: (d.bounds.y - u.y) / u.height, w: d.bounds.width / u.width, h: d.bounds.height / u.height })) };
  }
  return {
    ...multi,
    moves: track.moves, clicks: track.clicks, keys: track.keys,
    display: { width: b.width, height: b.height, scale: track.display.scaleFactor }, target: track.target.kind,
    hookOk: hookStarted || !!uio
  };
}

// ---------- IPC ----------
ipcMain.handle('get-sources', async () => {
  const displays = screen.getAllDisplays();
  let sources = [];
  // في ماك يفشل الجلب أو يعود فارغًا حين لا يُمنح إذن تسجيل الشاشة؛ الواجهة تعرض حينها طريقة منحه
  try { sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 480, height: 270 }, fetchWindowIcons: true }); } catch (e) { if (process.platform !== 'darwin') throw e; }
  const out = [];
  let si = 0;
  for (const s of sources) {
    if (s.id.startsWith('screen:')) {
      const d = displays.find(d => String(d.id) === String(s.display_id)) || displays[si] || displays[0]; si++;
      out.push({ kind: 'screen', id: s.id, name: s.name, displayId: d.id, thumb: s.thumbnail.toDataURL(), w: d.size.width, h: d.size.height, primary: d.id === screen.getPrimaryDisplay().id });
    } else {
      if (!s.name || s.name === 'بؤرة' || s.name.startsWith('بؤرة') || s.thumbnail.isEmpty()) continue;
      const sz = s.thumbnail.getSize();
      out.push({ kind: 'window', id: s.id, name: s.name, thumb: s.thumbnail.toDataURL(), icon: s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toDataURL() : null, w: sz.width, h: sz.height });
    }
  }
  return out;
});

function makeTarget(src) {
  if (src.kind === 'multi') {
    const all = screen.getAllDisplays();
    const displays = (src.displayIds || []).map(id => all.find(d => d.id === id)).filter(Boolean);
    return { kind: 'multi', displays, display: screen.getPrimaryDisplay(), name: 'كل الشاشات' };
  }
  if (src.kind === 'window') {
    const hwnd = hwndOf(src.id);
    const r = win32 ? win32.rect(hwnd) : null;
    const display = r ? screen.getDisplayMatching(r) : screen.getPrimaryDisplay();
    return { kind: 'window', hwnd, display, name: src.name };
  }
  const display = screen.getAllDisplays().find(d => d.id === src.displayId) || screen.getPrimaryDisplay();
  return { kind: 'screen', display, name: src.name };
}

// معاينة: إطار ذهبي يومض حول الشاشة أو التطبيق المختار
ipcMain.on('preview-target', (_e, src) => {
  try {
    const t = makeTarget(src);
    if (t.kind === 'window' && !win32) return;
    showFrame(t, 'preview', src.kind === 'window' ? 'سيُسجَّل هذا التطبيق' : src.kind === 'multi' ? 'ستُسجَّل الشاشات كلها' : 'ستُسجَّل هذه الشاشة');
    hideFrame(1800);
  } catch {}
});

ipcMain.handle('prepare-recording', async (_e, { source, countdown, frame }) => {
  pendingSourceId = source.kind === 'multi' ? source.ids[0] : source.id;
  const t = makeTarget(source);
  track.target = t; track.display = t.display; track.showFrame = frame !== false;
  hideFrame();
  mainWin.minimize();
  await new Promise(r => setTimeout(r, 350));
  if (t.kind === 'window' && win32) { win32.focus(t.hwnd); await new Promise(r => setTimeout(r, 250)); }
  await showCountdown(t.display, countdown);
  return true;
});

ipcMain.on('set-progress', (_e, p) => { if (mainWin) mainWin.setProgressBar(p < 0 ? -1 : p); });
// ماك: حالة إذن تسجيل الشاشة وفتح إعداده، والخروج النهائي من البرنامج
ipcMain.handle('screen-access', () => {
  if (process.platform !== 'darwin') return 'granted';
  try { return require('electron').systemPreferences.getMediaAccessStatus('screen'); } catch { return 'unknown'; }
});
ipcMain.on('open-screen-settings', () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'));
ipcMain.on('quit-app', () => app.quit());
ipcMain.on('get-version', e => { e.returnValue = app.getVersion(); });
ipcMain.on('set-pending-source', (e, id) => { pendingSourceId = id; e.returnValue = true; });
ipcMain.on('recording-started', (_e, startMs) => {
  beginTracking(startMs);
  createToolbar(track.display);
  if (track.showFrame) showFrame(track.target, 'rec', track.target.kind === 'window' ? track.target.name : track.target.kind === 'multi' ? 'كل الشاشات' : '');
});
ipcMain.on('toolbar-cmd', (_e, cmd) => { if (mainWin) mainWin.webContents.send('toolbar-cmd', cmd); });
ipcMain.on('rec-pause', (_e, paused) => {
  if (paused && !track.paused) { track.paused = true; track.pausedAt = Date.now(); }
  else if (!paused && track.paused) { track.paused = false; track.pausedTotal += Date.now() - track.pausedAt; }
  if (toolbarWin) toolbarWin.webContents.send('paused', paused);
  [frameWin, ...extraFrames].forEach(w => w && !w.isDestroyed() && w.webContents.send('frame-mode', { mode: paused ? 'paused' : 'rec' }));
});

// حفظ التسجيل: الشاشة + الكاميرا + الحركة
ipcMain.handle('save-recording', async (_e, { screenBuf, extraBufs, camBuf, meta }) => {
  const events = endTracking();
  if (toolbarWin) { toolbarWin.close(); toolbarWin = null; }
  const stamp = new Date();
  const name = `تسجيل ${stamp.getFullYear()}-${String(stamp.getMonth() + 1).padStart(2, '0')}-${String(stamp.getDate()).padStart(2, '0')} ${String(stamp.getHours()).padStart(2, '0')}.${String(stamp.getMinutes()).padStart(2, '0')}.${String(stamp.getSeconds()).padStart(2, '0')}`;
  const dir = path.join(projectsRoot(), name);
  fs.mkdirSync(dir, { recursive: true });
  const raw = path.join(dir, 'raw.webm');
  fs.writeFileSync(raw, Buffer.from(screenBuf));
  // إعادة تغليف لتصبح قابلة للتقديم والتأخير بدقة
  try { await runFfmpeg(['-i', raw, '-c', 'copy', path.join(dir, 'screen.webm')]); fs.unlinkSync(raw); }
  catch { fs.renameSync(raw, path.join(dir, 'screen.webm')); }
  for (let k = 0; k < (extraBufs || []).length; k++) {
    const rw = path.join(dir, `raw${k + 2}.webm`), out = path.join(dir, `screen${k + 2}.webm`);
    fs.writeFileSync(rw, Buffer.from(extraBufs[k]));
    try { await runFfmpeg(['-i', rw, '-c', 'copy', out]); fs.unlinkSync(rw); } catch { fs.renameSync(rw, out); }
  }
  if (camBuf) {
    const rc = path.join(dir, 'rawcam.webm');
    fs.writeFileSync(rc, Buffer.from(camBuf));
    try { await runFfmpeg(['-i', rc, '-c', 'copy', path.join(dir, 'camera.webm')]); fs.unlinkSync(rc); }
    catch { fs.renameSync(rc, path.join(dir, 'camera.webm')); }
  }
  fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify({ ...events, ...meta }));
  try { await runFfmpeg(['-ss', '0.6', '-i', path.join(dir, 'screen.webm'), '-frames:v', '1', '-vf', 'scale=360:-2', path.join(dir, 'thumb.jpg')]); } catch {}
  if (mainWin) { mainWin.restore(); mainWin.focus(); }
  return dir;
});

ipcMain.handle('cancel-recording', () => {
  hideFrame();
  if (track.on) endTracking();
  if (toolbarWin) { toolbarWin.close(); toolbarWin = null; }
  if (mainWin) { mainWin.restore(); mainWin.focus(); }
});

ipcMain.handle('list-projects', () => {
  const root = projectsRoot();
  return fs.readdirSync(root, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(root, d.name, 'screen.webm')))
    .map(d => {
      const st = fs.statSync(path.join(root, d.name, 'screen.webm'));
      const th = path.join(root, d.name, 'thumb.jpg');
      let dur = 0; try { dur = JSON.parse(fs.readFileSync(path.join(root, d.name, 'events.json'), 'utf8')).duration || 0; } catch {}
      return { name: d.name, dir: path.join(root, d.name), time: st.mtimeMs, size: st.size, duration: dur, thumb: fs.existsSync(th) ? pathToFileURL(th).href : null };
    })
    .sort((a, b) => b.time - a.time).slice(0, 12);
});

ipcMain.handle('load-project', (_e, dir) => {
  const ev = JSON.parse(fs.readFileSync(path.join(dir, 'events.json'), 'utf8'));
  let settings = null;
  const sp = path.join(dir, 'project.json');
  if (fs.existsSync(sp)) settings = JSON.parse(fs.readFileSync(sp, 'utf8'));
  const toUrl = f => pathToFileURL(path.join(dir, f)).href;
  return {
    dir, name: path.basename(dir), events: ev, settings,
    screenUrl: toUrl('screen.webm'),
    cameraUrl: fs.existsSync(path.join(dir, 'camera.webm')) ? toUrl('camera.webm') : null,
    extraUrls: [2, 3, 4, 5].map(k => `screen${k}.webm`).filter(f => fs.existsSync(path.join(dir, f))).map(toUrl)
  };
});
ipcMain.handle('save-settings', (_e, { dir, settings }) => {
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(settings));
  return true;
});
ipcMain.handle('delete-project', async (_e, dir) => {
  if (!dir.startsWith(projectsRoot())) return false;
  await shell.trashItem(dir).catch(() => fs.rmSync(dir, { recursive: true, force: true }));
  return true;
});
ipcMain.handle('open-folder', (_e, dir) => shell.openPath(dir || projectsRoot()));

// التصدير: يستقبل webm من المحرر ويحوّله
// صيغ التصدير: الامتداد ووصفه وأوامر التحويل حسب الجودة (عالية / متوازنة / صغيرة)
const FORMATS = {
  mp4:  { ext: 'mp4',  name: 'MP4 H.264' },
  hevc: { ext: 'mp4',  name: 'MP4 H.265' },
  webm: { ext: 'webm', name: 'WebM VP9' },
  av1:  { ext: 'mp4',  name: 'MP4 AV1' },
  mov:  { ext: 'mov',  name: 'MOV' },
  gif:  { ext: 'gif',  name: 'GIF' },
  webp: { ext: 'webp', name: 'WebP' },
  mp3:  { ext: 'mp3',  name: 'MP3' }
};
function ffArgs(format, quality, src, out, fps, width) {
  const q = { high: 0, mid: 1, small: 2 }[quality] ?? 1;
  const r = ['-r', String(fps || 60)];
  switch (format) {
    case 'hevc': return ['-i', src, '-c:v', 'libx265', '-preset', 'fast', '-crf', String([21, 25, 29][q]), '-tag:v', 'hvc1', '-x265-params', 'log-level=error', '-pix_fmt', 'yuv420p', ...r, '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out];
    case 'webm': return ['-i', src, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String([28, 33, 38][q]), '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', ...r, '-c:a', 'libopus', '-b:a', '128k', out];
    case 'av1':  return ['-i', src, '-c:v', 'libaom-av1', '-b:v', '0', '-crf', String([28, 34, 40][q]), '-cpu-used', '8', '-row-mt', '1', '-tiles', '2x2', '-pix_fmt', 'yuv420p', ...r, '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out];
    case 'mov':  return ['-i', src, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String([17, 20, 24][q]), '-pix_fmt', 'yuv420p', ...r, '-c:a', 'aac', '-b:a', '192k', out];
    case 'gif': { const w = Math.min(width || 960, [1280, 960, 640][q]);
      return ['-i', src, '-vf', `fps=${[20, 15, 12][q]},scale=${w}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${[256, 192, 128][q]}[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, out]; }
    case 'webp': { const w = Math.min(width || 1280, [1600, 1280, 854][q]);
      return ['-i', src, '-vf', `fps=${[24, 18, 14][q]},scale=${w}:-1:flags=lanczos`, '-c:v', 'libwebp', '-quality', String([85, 72, 58][q]), '-compression_level', '4', '-loop', '0', '-an', out]; }
    case 'mp3':  return ['-i', src, '-vn', '-c:a', 'libmp3lame', '-b:a', ['256k', '192k', '128k'][q], out];
    default:     return ['-i', src, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String([18, 22, 26][q]), '-pix_fmt', 'yuv420p', ...r, '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out];
  }
}
ipcMain.handle('export-video', async (e, { buf, format, quality, defaultName, fps, width }) => {
  const F = FORMATS[format] || FORMATS.mp4, ext = F.ext;
  const res = process.env.BU2RA_EXPORT_TO ? { canceled: false, filePath: process.env.BU2RA_EXPORT_TO + '.' + ext } : await dialog.showSaveDialog(mainWin, {
    title: 'احفظ الفيديو', defaultPath: path.join(app.getPath('videos'), `${defaultName}.${ext}`),
    filters: [{ name: F.name, extensions: [ext] }]
  });
  if (res.canceled) return null;
  const tmp = path.join(app.getPath('temp'), `bu2ra-${Date.now()}.webm`);
  fs.writeFileSync(tmp, Buffer.from(buf));
  const prog = s => e.sender.send('export-progress', s);
  prog(0); // بدأ التحويل بعد اختيار مكان الحفظ
  try { await runFfmpeg(ffArgs(format, quality, tmp, res.filePath, fps, width), prog); }
  finally { fs.unlink(tmp, () => {}); }
  let size = 0; try { size = fs.statSync(res.filePath).size; } catch {}
  return { path: res.filePath, size };
});
ipcMain.handle('reveal', (_e, f) => shell.showItemInFolder(f));

// ---------- التشغيل ----------
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(true));
  session.defaultSession.setDisplayMediaRequestHandler(async (req, cb) => {
    const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
    const src = sources.find(s => s.id === pendingSourceId) || sources[0];
    const o = { video: src }; if (isWin && req.audioRequested) o.audio = 'loopback';
    cb(o);
  }, { useSystemPicker: false });
  // ماك: اطلب إذن الميكروفون والكاميرا مسبقًا (تسجيل الشاشة يطلبه النظام عند أول تسجيل)
  if (process.platform === 'darwin') {
    try { const { systemPreferences } = require('electron'); systemPreferences.askForMediaAccess('microphone').catch(() => {}); systemPreferences.askForMediaAccess('camera').catch(() => {}); } catch {}
  }
  createMain();
  // اختصار عام لإيقاف التسجيل
  globalShortcut.register('Alt+Shift+S', () => { if (mainWin && track.on) mainWin.webContents.send('toolbar-cmd', 'stop'); });
  globalShortcut.register('Alt+Shift+P', () => { if (mainWin && track.on) mainWin.webContents.send('toolbar-cmd', 'pause'); });
});
app.on('will-quit', () => { globalShortcut.unregisterAll(); stopHook(); });
app.on('window-all-closed', () => app.quit());
