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
      fx: { motion3d: false, angle: 12, blur: true, spot: 'off', spotSize: 0.2, spotDim: 0.55 },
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

  function draw(ctx, W, H, t, o) {
    const { video, ev, s, P } = o;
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
    const ang = s.fx && s.fx.motion3d ? s.fx.angle * Math.PI / 180 * P.w[i] : 0;
    const PW = fw + bez * 2, PH = fh + bez * 2, px = fx - bez, py = fy - bez;
    const shadow = c => { if (s.shadow > 0) { c.shadowColor = `rgba(0,0,0,${.25 + s.shadow * .35})`; c.shadowBlur = 80 * s.shadow * sc; c.shadowOffsetY = 26 * s.shadow * sc; } };
    if (Math.abs(ang) < .002) {
      ctx.save(); shadow(ctx); rr(ctx, px, py, PW, PH, rad + bez); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
      drawPhone(ctx, px, py, fw, fh, bez, rad, t, o);
      return;
    }
    // حركة ثلاثية الأبعاد: ميلان منظوري نحو مكان التركيز
    const c2 = offscreen(Math.ceil(PW), Math.ceil(PH));
    drawPhone(c2, 0, 0, fw, fh, bez, rad, t, o);
    const th = ang * (P.cx[i] >= .5 ? 1 : -1), D = PW * 1.8, N = 90, shrink = 1 - .1 * P.w[i], cy = py + PH / 2;
    const proj = x => { const u = x - PW / 2, k = D / (D + u * Math.sin(th)) * shrink; return { x: px + PW / 2 + u * Math.cos(th) * k, s: k }; };
    const L = proj(0), R = proj(PW);
    ctx.save(); shadow(ctx); ctx.beginPath(); ctx.moveTo(L.x, cy - PH / 2 * L.s); ctx.lineTo(R.x, cy - PH / 2 * R.s); ctx.lineTo(R.x, cy + PH / 2 * R.s); ctx.lineTo(L.x, cy + PH / 2 * L.s); ctx.closePath(); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fill(); ctx.restore();
    for (let k = 0; k < N; k++) {
      const x0 = k * PW / N, x1 = (k + 1) * PW / N, a = proj(x0), b = proj(x1), sm = (a.s + b.s) / 2;
      ctx.drawImage(off, x0, 0, x1 - x0, PH, a.x, cy - PH / 2 * sm, b.x - a.x + .6, PH * sm);
    }
  }

  window.Engine = { FPS, BG, defaults, autoSegments, buildPath, draw, outSize };
})();
