// محرك بؤرة للهاتف: التكبير التلقائي على اللمسات ودوائر اللمس والخلفية وإطار الهاتف
(function () {
  const FPS = 60;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  const BG = [
    { n: 'أخضر', s: ['#0f2a1e', '#24553f', '#3f8a63'] },
    { n: 'ذهبي', s: ['#5a3d0e', '#c8963e', '#f2d38a'] },
    { n: 'نعناع', s: ['#cfe6d8', '#eef5f0', '#ffffff'] },
    { n: 'ليل', s: ['#0b0f0d', '#1d2622', '#33443b'] },
    { n: 'سماء', s: ['#0b2a4a', '#1d6fb8', '#7cc6f5'] },
    { n: 'غروب', s: ['#4a1530', '#c2410c', '#f59e0b'] },
    { n: 'بنفسج', s: ['#24123f', '#6d28d9', '#c4b5fd'] },
    { n: 'رمل', s: ['#e8dcc4', '#f5efe2', '#fffaf0'] }
  ];

  function defaults(ev, dur) {
    const portrait = (ev.videoH || 2400) >= (ev.videoW || 1080);
    return {
      aspect: portrait ? '9:16' : '16:9', bg: 0, padding: 0.08, radius: 40, shadow: 0.6, frame: 'dark',
      zoom: { auto: true, scale: 1.9, trans: 0.7, follow: true },
      taps: { show: true, color: '#F2C14E', size: 1, style: 'ripple' },
      fx: { motion3d: false, angle: 14, pitch: 0, dir: 'auto', tilt: 'zoom', blur: true, spot: 'off', spotSize: 0.2, spotDim: 0.55,
        laser: false, laserColor: '#ff3b30', laserSize: 1, lens: false, lensType: 'normal', lensLook: 'glass', lensSize: 0.2, lensPower: 1.8 },
      path: [],
      segments: [], trim: { start: 0, end: dur }, exportRes: 1080
    };
  }
  function autoSegments(ev, s, dur) {
    const ts = (ev.touches || []).filter(c => c.t >= 0 && c.t <= dur).sort((a, b) => a.t - b.t);
    const groups = []; let g = null;
    for (const c of ts) {
      if (g && c.t - g.last < 2.6) { g.last = c.t; }
      else { g && groups.push(g); g = { first: c.t, last: c.t, fx: c.x, fy: c.y }; }
    }
    g && groups.push(g);
    const out = [];
    for (const x of groups) {
      const seg = { id: 'a' + Math.round(x.first * 1000), start: Math.max(0, x.first - 0.6), end: Math.min(dur, x.last + 1.7), scale: s.zoom.scale, fx: x.fx, fy: x.fy, auto: true };
      const p = out[out.length - 1];
      if (p && seg.start - p.end < 0.9) p.end = Math.max(p.end, seg.end); else out.push(seg);
    }
    return out.filter(x => x.end - x.start >= 1.2);
  }


  // مسار الكاميرا محسوب مسبقًا لكل إطار
  function buildPath(ev, s, dur) {
    const n = Math.ceil(dur * FPS) + 2;
    const P = { n, cx: new Float32Array(n), cy: new Float32Array(n), cs: new Float32Array(n), w: new Float32Array(n) };
    const segs = s.segments.slice().sort((a, b) => a.start - b.start);
    const ts = (ev.touches || []).slice().sort((a, b) => a.t - b.t);
    const T = clamp(s.zoom.trans, 0.25, 1.6), dt = 1 / FPS, k = 1 - Math.exp(-dt * 4.2);
    let cx = .5, cy = .5, ti = 0;
    for (let i = 0; i < n; i++) {
      const t = i * dt;
      while (ti < ts.length && ts[ti].t <= t) ti++;
      let w = 0, seg = null;
      for (const g of segs) {
        if (t < g.start || t > g.end) continue;
        const tt = Math.min(T, (g.end - g.start) / 2);
        const ww = easeIO(clamp((t - g.start) / tt, 0, 1)) * easeIO(clamp((g.end - t) / tt, 0, 1));
        if (ww >= w) { w = ww; seg = g; }
      }
      const z = seg ? 1 + (seg.scale - 1) * w : 1;
      let tx = cx, ty = cy;
      if (seg) {
        tx = seg.fx; ty = seg.fy;
        if (s.zoom.follow) for (let j = ti - 1; j >= 0 && ts[j].t >= seg.start - 0.6; j--) { if (ts[j].t <= t) { tx = ts[j].x; ty = ts[j].y; break; } }
      }
      if (w < 0.02) { cx = tx; cy = ty; } else { cx += (tx - cx) * k; cy += (ty - cy) * k; }
      const hx = 0.5 / z, hy = 0.5 / z;
      P.cs[i] = z; P.w[i] = w; P.cx[i] = clamp(cx, hx, 1 - hx); P.cy[i] = clamp(cy, hy, 1 - hy);
    }
    return P;
  }
  const bgCache = { k: '', c: null };
  function background(ctx, W, H, s) {
    const key = W + 'x' + H + ':' + s.bg;
    if (bgCache.k !== key) {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      const p = BG[s.bg] || BG[0];
      const lg = g.createLinearGradient(0, H, W, 0); p.s.forEach((x, i) => lg.addColorStop(i / (p.s.length - 1), x));
      g.fillStyle = lg; g.fillRect(0, 0, W, H);
      const R = Math.max(W, H);
      [[W * .85, H * .1, 'rgba(255,255,255,.28)'], [W * .1, H * .95, 'rgba(0,0,0,.25)']].forEach(([x, y, col]) => {
        const rg = g.createRadialGradient(x, y, 0, x, y, R * .6); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
      });
      bgCache.k = key; bgCache.c = c;
    }
    ctx.drawImage(bgCache.c, 0, 0);
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${clamp(a, 0, 1)})`; }

  function outSize(aspect, res, vw, vh) {
    const m = { '9:16': [9, 16], '1:1': [1, 1], '16:9': [16, 9], '4:5': [4, 5], 'source': [vw, vh] };
    const [a, b] = m[aspect] || m['9:16'];
    let W, H; if (a <= b) { W = res; H = Math.round(res * b / a); } else { H = res; W = Math.round(res * a / b); }
    return { W: W - W % 2, H: H - H % 2 };
  }
  // أثر اللمسة بأنواعه
  function tapFx(c, x, y, d, base, style, color, sc) {
    if (d < 0) { const a = 1 + d / 0.18; c.beginPath(); c.arc(x, y, base * (1.15 - .15 * a), 0, Math.PI * 2); c.fillStyle = hexA(color, .35 * a); c.fill(); return; }
    const k = d / 0.7, e = 1 - Math.pow(1 - k, 3);
    if (d < 0.22) { c.beginPath(); c.arc(x, y, base * .9, 0, Math.PI * 2); c.fillStyle = hexA(color, .55 * (1 - d / 0.22)); c.fill(); c.lineWidth = 3 * sc; c.strokeStyle = hexA('#ffffff', .9 * (1 - d / .22)); c.stroke(); }
    if (style === 'pulse') { c.beginPath(); c.arc(x, y, base * (.6 + 1.4 * e), 0, Math.PI * 2); c.fillStyle = hexA(color, .4 * (1 - k)); c.fill(); return; }
    if (style === 'double') {
      for (const off of [0, .16]) { const kk = clamp((d - off) / .5, 0, 1); if (kk <= 0 || kk >= 1) continue; const ee = 1 - Math.pow(1 - kk, 3);
        c.beginPath(); c.arc(x, y, base * (.5 + 1.7 * ee), 0, Math.PI * 2); c.lineWidth = Math.max(2, 5 * sc * (1 - kk)); c.strokeStyle = hexA(color, 1 - kk); c.stroke(); }
      return;
    }
    if (style === 'burst') {
      c.save(); c.translate(x, y); c.lineCap = 'round'; c.strokeStyle = hexA(color, 1 - k); c.lineWidth = Math.max(2, 5 * sc * (1 - k));
      for (let r = 0; r < 8; r++) { const an = r * Math.PI / 4; c.beginPath(); c.moveTo(Math.cos(an) * base * (.7 + e), Math.sin(an) * base * (.7 + e)); c.lineTo(Math.cos(an) * base * (1.2 + 1.3 * e), Math.sin(an) * base * (1.2 + 1.3 * e)); c.stroke(); }
      c.restore(); return;
    }
    c.beginPath(); c.arc(x, y, base * (.6 + 1.6 * e), 0, Math.PI * 2);
    c.lineWidth = Math.max(2, 6 * sc * (1 - k)); c.strokeStyle = hexA(color, 1 - k); c.stroke();
  }

  let off = null, offC = null;
  function offscreen(w, h) { if (!off) { off = document.createElement('canvas'); offC = off.getContext('2d'); } if (off.width !== w || off.height !== h) { off.width = w; off.height = h; } offC.clearRect(0, 0, w, h); return offC; }

  // الهاتف كاملًا (الإطار والشاشة واللمسات) في إحداثيات محلية تبدأ من (0,0)
  function drawPhone(c, ox, oy, fw, fh, bez, rad, t, o) {
    const { video, ev, s, P } = o, sc = o.sc;
    const vw = video.videoWidth || ev.videoW || 1080, vh = video.videoHeight || ev.videoH || 2400;
    const i = clamp(Math.round(t * FPS), 0, P.n - 1), z = P.cs[i], cx = P.cx[i], cy = P.cy[i];
    const sw = vw / z, sh = vh / z, sx = cx * vw - sw / 2, sy = cy * vh - sh / 2;
    const fx = ox + bez, fy = oy + bez;
    if (bez) {
      const fc = { dark: ['#2a2f2c', '#0c0e0d'], light: ['#ffffff', '#dfe5e1'], gold: ['#f2d38a', '#a87a2a'] }[s.frame] || ['#222', '#000'];
      const lg = c.createLinearGradient(ox, oy, ox + fw + bez * 2, oy + fh + bez * 2); lg.addColorStop(0, fc[0]); lg.addColorStop(1, fc[1]);
      rr(c, ox, oy, fw + bez * 2, fh + bez * 2, rad + bez); c.fillStyle = lg; c.fill();
      c.save(); rr(c, ox + 1.5, oy + 1.5, fw + bez * 2 - 3, fh + bez * 2 - 3, rad + bez - 1.5); c.strokeStyle = s.frame === 'light' ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.18)'; c.lineWidth = 2 * sc; c.stroke(); c.restore();
    }
    c.save(); rr(c, fx, fy, fw, fh, rad); c.clip();
    c.fillStyle = '#000'; c.fillRect(fx, fy, fw, fh);
    c.imageSmoothingQuality = 'high';
    if (video.readyState >= 2) {
      // تمويه الحركة: مزج موضع سابق للكاميرا مع الحالي أثناء التكبير والتنقل
      const j = Math.max(0, i - 3), zj = P.cs[j];
      const mv = Math.abs(zj - z) / z + Math.abs(P.cx[j] - cx) * z + Math.abs(P.cy[j] - cy) * z;
      const bl = s.fx && s.fx.blur ? clamp(mv * 5, 0, .5) : 0;
      if (bl > .03) {
        const swj = vw / zj, shj = vh / zj;
        c.drawImage(video, P.cx[j] * vw - swj / 2, P.cy[j] * vh - shj / 2, swj, shj, fx, fy, fw, fh);
        c.globalAlpha = 1 - bl;
      }
      c.drawImage(video, sx, sy, sw, sh, fx, fy, fw, fh); c.globalAlpha = 1;
    }
    const toX = nx => fx + ((nx * vw - sx) / sw) * fw, toY = ny => fy + ((ny * vh - sy) / sh) * fh;
    // بقعة الضوء حول آخر لمسة
    if (s.fx && s.fx.spot !== 'off') {
      const amt = s.fx.spot === 'always' ? 1 : P.w[i];
      let last = null; for (const c2 of ev.touches || []) { if (c2.t <= t + .1) last = c2; else break; }
      if (amt > .01 && last && t - last.t < 3) {
        const x = toX(last.x), y = toY(last.y), R = fh * s.fx.spotSize * Math.sqrt(z) / 1.2;
        const g = c.createRadialGradient(x, y, R * .7, x, y, R * 1.4); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${s.fx.spotDim * amt})`);
        c.fillStyle = g; c.fillRect(fx, fy, fw, fh);
      }
    }
    if (s.taps.show) {
      const base = 34 * sc * s.taps.size * Math.sqrt(z);
      for (const tc of ev.touches || []) { const d = t - tc.t; if (d < -0.18 || d > 0.7) continue; tapFx(c, toX(tc.x), toY(tc.y), d, base, s.taps.style || 'ripple', s.taps.color, sc); }
    }
    c.restore();
    if (bez) { c.beginPath(); c.arc(fx + fw / 2, fy + 22 * sc, 9 * sc, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,.85)'; c.fill(); }
    return i;
  }

  // ---------- المؤشر: مسار يدوي مرسوم في المحرر، وإلا فانزلاق تلقائي بين اللمسات ----------
  function bsearch(arr, t) { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; }
  function autoPtr(ev, t) {
    const ts = ev._ts || (ev._ts = (ev.touches || []).slice().sort((a, b) => a.t - b.t));
    if (!ts.length) return null;
    const ai = bsearch(ts, t), a = ai >= 0 ? ts[ai] : null, b = ts[ai + 1] || null;
    const near = () => { const d = b.t - t; return d < .6 ? { x: b.x, y: b.y, a: 1 - d / .6 } : null; };
    const rest = () => t < a.t + 3 ? { x: a.x, y: a.y, a: clamp((a.t + 3 - t) / .5, 0, 1) } : null;
    if (!a) return near();
    if (!b) return rest();
    const gap = b.t - a.t;
    if (gap > 4) return rest() || near();
    const tr = Math.min(.7, gap * .6), k = easeIO(clamp((t - (b.t - tr)) / tr, 0, 1));
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, a: 1 };
  }
  function manPtr(path, t) {
    if (!path || !path.length) return null;
    const i = bsearch(path, t); if (i < 0) return null;
    const p = path[i], n = path[i + 1];
    if (n && n.s === p.s) { const k = (t - p.t) / Math.max(.001, n.t - p.t); return { x: p.x + (n.x - p.x) * k, y: p.y + (n.y - p.y) * k, a: 1 }; }
    const d = t - p.t; return d < .5 ? { x: p.x, y: p.y, a: 1 - d / .5 } : null;
  }
  // موضع المؤشر على الإطار النهائي بالبكسل
  function pointer(t, o, W, H) {
    const m = manPtr(o.s.path, t); if (m) return { x: m.x * W, y: m.y * H, a: m.a };
    const a = autoPtr(o.ev, t); if (!a) return null;
    const q = o.map(a.x, a.y); return { x: q[0], y: q[1], a: a.a };
  }

  // مؤشر الليزر: نقطة متوهجة بذيل يخبو
  function laser(ctx, W, H, t, o) {
    const f = o.s.fx, col = f.laserColor || '#ff3b30', r = 9 * o.sc * (f.laserSize || 1), N = 16, pts = [];
    for (let k = 0; k <= N; k++) { const p = pointer(t - k * .018, o, W, H); if (!p) break; pts.push(p); }
    if (!pts.length) return;
    ctx.save(); ctx.lineCap = 'round';
    for (let k = pts.length - 1; k > 0; k--) {
      const a = pts[k], b = pts[k - 1], g = 1 - k / N;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineWidth = r * (.5 + 1.4 * g); ctx.strokeStyle = hexA(col, .6 * g * b.a); ctx.stroke();
    }
    const p = pts[0], G = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
    G.addColorStop(0, hexA(col, .95 * p.a)); G.addColorStop(.3, hexA(col, .45 * p.a)); G.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = G; ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, p.y, r * .9, 0, Math.PI * 2); ctx.fillStyle = hexA(col, p.a); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, p.y, r * .45, 0, Math.PI * 2); ctx.fillStyle = hexA('#ffffff', .95 * p.a); ctx.fill();
    ctx.restore();
  }

  // المكبّرة: عادية أو عين السمكة، بلا إطار أو زجاجية أو بمقبض أو بمقبض ويد
  let lz = null, lzC = null;
  function lens(ctx, W, H, t, o) {
    const f = o.s.fx, p = pointer(t, o, W, H); if (!p || p.a <= .01) return;
    const R = Math.round(Math.min(W, H) * clamp(f.lensSize || .2, .08, .4)), M = clamp(f.lensPower || 1.8, 1.2, 4), x = p.x, y = p.y, look = f.lensLook || 'glass';
    if (!lz) { lz = document.createElement('canvas'); lzC = lz.getContext('2d'); }
    if (lz.width !== R * 2) { lz.width = lz.height = R * 2; }
    lzC.clearRect(0, 0, R * 2, R * 2); lzC.drawImage(ctx.canvas, x - R, y - R, R * 2, R * 2, 0, 0, R * 2, R * 2);
    const disk = (rad, m) => { ctx.save(); ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(lz, R - R / m, R - R / m, 2 * R / m, 2 * R / m, x - R, y - R, 2 * R, 2 * R); ctx.restore(); };
    ctx.save(); ctx.globalAlpha = p.a; ctx.imageSmoothingQuality = 'high';
    const hand = look === 'hand', handle = hand || look === 'handle', hw = R * .11, ang = Math.PI / 4;
    if (handle) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = R * .12; ctx.shadowOffsetY = R * .05;
      let g = ctx.createLinearGradient(0, -hw, 0, hw); g.addColorStop(0, '#4a3524'); g.addColorStop(.45, '#2a1d12'); g.addColorStop(1, '#120b06');
      rr(ctx, R * 1.14, -hw, R * 1.3, hw * 2, hw); ctx.fillStyle = g; ctx.fill(); ctx.shadowColor = 'transparent';
      g = ctx.createLinearGradient(0, -hw, 0, hw); g.addColorStop(0, '#ffe29a'); g.addColorStop(.5, '#F2B632'); g.addColorStop(1, '#a87a2a');
      rr(ctx, R * .98, -hw * .8, R * .22, hw * 1.6, hw * .3); ctx.fillStyle = g; ctx.fill();
      rr(ctx, R * 2.3, -hw * 1.05, R * .1, hw * 2.1, hw * .4); ctx.fillStyle = g; ctx.fill();
      ctx.restore();
    }
    if (look !== 'bare') { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = R * .2; ctx.shadowOffsetY = R * .07; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore(); }
    if (f.lensType === 'fisheye') { const N = 56; for (let k = 0; k < N; k++) { const u = 1 - (k + .5) / N; disk(R * (1 - k / N), M - (M - 1) * u * u); } }
    else disk(R, M);
    if (look !== 'bare') { // زجاج: تظليل الحافة واللمعة والحلقة المعدنية
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.clip();
      let g = ctx.createRadialGradient(x, y, R * .62, x, y, R); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,25,40,.3)'); ctx.fillStyle = g; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
      g = ctx.createRadialGradient(x - R * .42, y - R * .48, 0, x - R * .42, y - R * .48, R * .8); g.addColorStop(0, 'rgba(255,255,255,.42)'); g.addColorStop(.5, 'rgba(255,255,255,.08)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
      ctx.beginPath(); ctx.arc(x, y, R * .86, Math.PI * .08, Math.PI * .42); ctx.lineWidth = R * .035; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();
      ctx.restore();
      const rw = R * .1; g = ctx.createLinearGradient(x - R, y - R, x + R, y + R);
      g.addColorStop(0, '#ffffff'); g.addColorStop(.3, '#aab3b9'); g.addColorStop(.55, '#f1f4f5'); g.addColorStop(1, '#5d676d');
      ctx.beginPath(); ctx.arc(x, y, R - rw / 2 + rw * .35, 0, Math.PI * 2); ctx.lineWidth = rw; ctx.strokeStyle = g; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, R + rw * .85, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, R * .012); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, R - rw * .15, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.stroke();
    }
    if (hand) { // قبضة يد تمسك المقبض: ساعد وكُمّ، ثم القبضة بأصابعها، ثم الإبهام ممتدًّا نحو العدسة
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      const ol = 'rgba(150,95,60,.8)', hh = hw * 2.5; ctx.lineWidth = Math.max(1, R * .016); ctx.lineJoin = 'round';
      let g = ctx.createLinearGradient(0, -hh, 0, hh); g.addColorStop(0, '#f6cfaa'); g.addColorStop(1, '#d99f74');
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = R * .14; ctx.shadowOffsetY = R * .05;
      rr(ctx, R * 2.15, -hh * .82, R * 3, hh * 1.64, hh * .4); ctx.fillStyle = g; ctx.fill();
      rr(ctx, R * 1.42, -hh, R * 1.0, hh * 2, hh * .62); ctx.fill(); ctx.restore();
      rr(ctx, R * 2.75, -hh * .95, R * 3, hh * 1.9, hh * .25); ctx.fillStyle = '#1f2a33'; ctx.fill();
      rr(ctx, R * 2.68, -hh * .98, R * .16, hh * 1.96, hh * .12); ctx.fillStyle = '#f4f6f7'; ctx.fill();
      rr(ctx, R * 1.42, -hh, R * 1.0, hh * 2, hh * .62); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = ol; ctx.stroke();
      ctx.beginPath(); for (let k = 1; k < 4; k++) { const fx0 = R * 1.42 + k * R * .25; ctx.moveTo(fx0, -hh * .15); ctx.quadraticCurveTo(fx0 - R * .03, hh * .5, fx0, hh * .98); } ctx.stroke();
      ctx.save(); ctx.translate(R * 1.62, -hh * .78); ctx.rotate(.16); rr(ctx, -R * .42, -hw * .95, R * .82, hw * 1.9, hw * .95); ctx.fillStyle = '#f8d6b4'; ctx.fill(); ctx.stroke();
      rr(ctx, -R * .39, -hw * .6, R * .17, hw * 1.2, hw * .5); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill(); ctx.restore();
      ctx.restore();
    }
    ctx.restore();
  }

  function draw(ctx, W, H, t, o) {
    const { video, ev, s, P } = o, f = s.fx || {};
    const vw = video.videoWidth || ev.videoW || 1080, vh = video.videoHeight || ev.videoH || 2400;
    background(ctx, W, H, s);
    const sc = Math.min(W, H) / 1080; o.sc = sc;
    const bez = s.frame === 'none' ? 0 : 16 * sc;
    const pad = Math.min(W, H) * s.padding + bez;
    const aw = W - pad * 2, ah = H - pad * 2, ar = vw / vh;
    let fw = aw, fh = aw / ar; if (fh > ah) { fh = ah; fw = ah * ar; }
    fw = Math.round(fw); fh = Math.round(fh);
    const fx = (W - fw) / 2, fy = (H - fh) / 2;
    const rad = (s.frame === 'none' ? s.radius : Math.max(s.radius, 46)) * sc;
    const i = clamp(Math.round(t * FPS), 0, P.n - 1);
    const z = P.cs[i], sw = vw / z, sh = vh / z, sx = P.cx[i] * vw - sw / 2, sy = P.cy[i] * vh - sh / 2;
    const loc = (nx, ny) => [bez + ((nx * vw - sx) / sw) * fw, bez + ((ny * vh - sy) / sh) * fh];
    // مقدار الميل: مع التكبير أو دائمًا، واتجاهه: تلقائي نحو التركيز أو زاوية يمنى أو يسرى
    const amt = f.motion3d ? (o.force3d || f.tilt === 'always' ? 1 : P.w[i]) : 0;
    const dirK = f.dir === 'right' ? 1 : f.dir === 'left' ? -1 : (clamp((P.cx[i] - .5) * 8, -1, 1) || 1);
    const th = (f.angle || 0) * Math.PI / 180 * amt * dirK, ph = (f.pitch || 0) * Math.PI / 180 * amt;
    const PW = fw + bez * 2, PH = fh + bez * 2, px = fx - bez, py = fy - bez;
    const shadow = c => { if (s.shadow > 0) { c.shadowColor = `rgba(0,0,0,${.25 + s.shadow * .35})`; c.shadowBlur = 80 * s.shadow * sc; c.shadowOffsetY = 26 * s.shadow * sc; } };
    if (Math.abs(th) < .002 && Math.abs(ph) < .002) {
      ctx.save(); shadow(ctx); rr(ctx, px, py, PW, PH, rad + bez); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
      drawPhone(ctx, px, py, fw, fh, bez, rad, t, o);
      o.map = (nx, ny) => { const l = loc(nx, ny); return [px + l[0], py + l[1]]; };
    } else {
      // حركة ثلاثية الأبعاد: دوران حول المحورين بمنظور حقيقي، فتميل الزاوية كلها لا الجانب وحده
      const c2 = offscreen(Math.ceil(PW), Math.ceil(PH));
      drawPhone(c2, 0, 0, fw, fh, bez, rad, t, o);
      const sT = Math.sin(th), cT = Math.cos(th), sP = Math.sin(ph), cP = Math.cos(ph), D = Math.max(PW, PH) * 1.8;
      let shrink = 1;
      const proj = (lx, ly) => { const u = lx - PW / 2, v = ly - PH / 2, k = D / (D + u * sT + v * sP) * shrink; return { x: W / 2 + u * cT * k, y: H / 2 + v * cP * k }; };
      let hx = 1, hy = 1; for (const [a, b] of [[0, 0], [PW, 0], [0, PH], [PW, PH]]) { const q = proj(a, b); hx = Math.max(hx, Math.abs(q.x - W / 2)); hy = Math.max(hy, Math.abs(q.y - H / 2)); }
      shrink = Math.min(1 - .1 * amt, W * .485 / hx, H * .485 / hy);
      const ins = (rad + bez) * .32, q0 = proj(ins, ins), q1 = proj(PW - ins, ins), q2 = proj(PW - ins, PH - ins), q3 = proj(ins, PH - ins);
      ctx.save(); shadow(ctx); ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y); ctx.lineTo(q3.x, q3.y); ctx.closePath(); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fill(); ctx.restore();
      const NX = 20, NY = clamp(Math.round(NX * PH / PW), 10, 40), ow = off.width, oh = off.height;
      ctx.save(); ctx.imageSmoothingQuality = 'high';
      for (let r = 0; r < NY; r++) {
        const y0 = Math.round(r * oh / NY), y1 = Math.round((r + 1) * oh / NY), ch = y1 - y0, shh = Math.min(ch + 1, oh - y0);
        for (let k = 0; k < NX; k++) {
          const x0 = Math.round(k * ow / NX), x1 = Math.round((k + 1) * ow / NX), cw = x1 - x0, sww = Math.min(cw + 1, ow - x0);
          const a = proj(x0, y0), b = proj(x1, y0), c = proj(x0, y1);
          ctx.setTransform((b.x - a.x) / cw, (b.y - a.y) / cw, (c.x - a.x) / ch, (c.y - a.y) / ch, a.x, a.y);
          ctx.drawImage(off, x0, y0, sww, shh, 0, 0, sww, shh);
        }
      }
      ctx.restore();
      o.map = (nx, ny) => { const l = loc(nx, ny), q = proj(l[0], l[1]); return [q.x, q.y]; };
    }
    if (f.lens) lens(ctx, W, H, t, o);
    if (f.laser) laser(ctx, W, H, t, o);
  }

  window.Engine = { FPS, BG, defaults, autoSegments, buildPath, draw, outSize };
})();
