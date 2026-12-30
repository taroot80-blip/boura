// محرك بؤرة: يحسب مسار الكاميرا والمؤشر ويرسم الإطار
(function () {
  const FPS = 60;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  const BG_PRESETS = [
    { name: 'كهرمان', stops: ['#2a1606', '#7a4a10', '#f2b632'], blobs: ['rgba(255,214,120,.55)', 'rgba(120,60,10,.6)'] },
    { name: 'ليل الصحراء', stops: ['#0b0805', '#2a1d12', '#4d3519'], blobs: ['rgba(242,182,50,.35)', 'rgba(20,184,166,.2)'] },
    { name: 'فيروز', stops: ['#032a2a', '#0e6b66', '#14b8a6'], blobs: ['rgba(180,255,240,.35)', 'rgba(3,30,40,.6)'] },
    { name: 'غروب', stops: ['#3b0d2b', '#b33b3b', '#f59e0b'], blobs: ['rgba(255,200,120,.5)', 'rgba(80,10,60,.5)'] },
    { name: 'سماء', stops: ['#0b1a3a', '#1d4ed8', '#38bdf8'], blobs: ['rgba(180,230,255,.45)', 'rgba(10,20,60,.5)'] },
    { name: 'بنفسج', stops: ['#1a0b2e', '#5b21b6', '#c084fc'], blobs: ['rgba(240,200,255,.4)', 'rgba(30,10,60,.6)'] },
    { name: 'زمرد', stops: ['#052e16', '#15803d', '#86efac'], blobs: ['rgba(220,255,220,.4)', 'rgba(5,40,20,.6)'] },
    { name: 'فحمي', stops: ['#0a0a0a', '#1f1f1f', '#3a3a3a'], blobs: ['rgba(255,255,255,.12)', 'rgba(0,0,0,.5)'] }
  ];


  function defaultSettings(ev) {
    return {
      aspect: '16:9', bg: { type: 'preset', preset: 0, color: '#1a120b' },
      padding: 0.07, radius: 18, shadow: 0.7,
      cursor: { show: true, style: 'light', size: 1.6, smooth: 0.65, halo: false, haloColor: '#F2B632', click: 'ripple', clickColor: '#F2B632', hideIdle: true, sound: false },
      zoom: { auto: true, scale: 2.0, trans: 0.75, follow: true },
      fx: { motion3d: false, angle: 14, pitch: 0, dir: 'auto', tilt: 'zoom', blurCam: true, blurCursor: true, spot: 'off', spotSize: 0.22, spotDim: 0.55,
        laser: false, laserColor: '#EF4444', laserSize: 1, lens: false, lensType: 'normal', lensLook: 'glass', lensSize: 0.2, lensPower: 1.8 },
      path: [],
      segments: [], camera: { show: true, shape: 'circle', size: 0.24, pos: 'bl' },
      keys: { show: true },
      trim: { start: 0, end: ev.duration },
      exportRes: 1080, exportFmt: 'mp4'
    };
  }

  // ---------- هندسة المشهد: شاشة واحدة أو عدة شاشات ----------
  // كل الإحداثيات نسبية إلى «سطح» يجمع الشاشات كلها (0..1)
  function geometry(ev, videos) {
    const v0 = videos[0].el;
    const A = (v0.videoWidth || ev.videoW || 1920) / (v0.videoHeight || ev.videoH || 1080);
    const layout = ev.layout && ev.layout.length ? ev.layout : [{ x: 0, y: 0, w: 1, h: 1 }];
    const ratio = ev.union ? ev.union.height / ev.union.width : 1 / A; // UH/UW
    const bases = layout.map(d => ({ cx: d.x + d.w / 2, cy: d.y + d.h / 2, h: Math.max(d.h, d.w / (ratio * A)) }));
    return { A, ratio, layout, bases };
  }
  function displayAt(G, x, y, prev) {
    for (let i = 0; i < G.layout.length; i++) { const d = G.layout[i]; if (x >= d.x && x <= d.x + d.w && y >= d.y && y <= d.y + d.h) return i; }
    return prev || 0;
  }


  // ---------- المقاطع التلقائية من النقرات ----------
  function autoSegments(ev, s, dur) {
    const clicks = (ev.clicks || []).filter(c => c.t >= 0 && c.t <= dur).sort((a, b) => a.t - b.t);
    const segs = [];
    let cur = null;
    for (const c of clicks) {
      if (cur && c.t - cur.last < 3.0) { cur.last = c.t; cur.n++; }
      else { if (cur) segs.push(cur); cur = { first: c.t, last: c.t, n: 1, fx: c.x, fy: c.y }; }
    }
    if (cur) segs.push(cur);
    let out = segs.map((g, i) => ({ id: 'a' + i + '_' + Math.round(g.first * 100), start: Math.max(0, g.first - 0.55), end: Math.min(dur, g.last + 1.8), scale: s.zoom.scale, fx: g.fx, fy: g.fy, auto: true }));
    const merged = [];
    for (const g of out) {
      const p = merged[merged.length - 1];
      if (p && g.start - p.end < 1.0) { p.end = Math.max(p.end, g.end); }
      else merged.push(g);
    }
    return merged.filter(g => g.end - g.start >= 1.2);
  }

  // ---------- مؤشر الفأرة الخام ----------
  function rawCursor(moves, t) {
    if (!moves.length) return { x: .5, y: .5 };
    let lo = 0, hi = moves.length - 1;
    if (t <= moves[0][0]) return { x: moves[0][1], y: moves[0][2] };
    if (t >= moves[hi][0]) return { x: moves[hi][1], y: moves[hi][2] };
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (moves[m][0] <= t) lo = m; else hi = m; }
    const a = moves[lo], b = moves[hi], k = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
    return { x: lerp(a[1], b[1], k), y: lerp(a[2], b[2], k) };
  }

  // ---------- المسار المحسوب مسبقًا لكل إطار ----------
  function buildPath(ev, s, dur, G) {
    const n = Math.ceil(dur * FPS) + 2;
    const F = () => new Float32Array(n);
    const P = { n, cx: F(), cy: F(), hn: F(), w: F(), z: F(), mx: F(), my: F(), mo: F(), down: F(), G };
    const moves = ev.moves || [];
    const k = lerp(45, 7, clamp(s.cursor.smooth, 0, 1));
    const dt = 1 / FPS, a = 1 - Math.exp(-dt * k);
    const segs = s.segments.slice().sort((x, y) => x.start - y.start);
    const T = clamp(s.zoom.trans, 0.2, 2);
    const camK = 1 - Math.exp(-dt * 3.4), baseK = 1 - Math.exp(-dt * 5);
    let mx = null, my = null, cx = 0, cy = 0, idle = 0, op = 1, lastRaw = null, act = 0, bcx = 0, bcy = 0, bh = 1;
    const clicks = ev.clicks || []; let ci = 0;
    for (let i = 0; i < n; i++) {
      const t = i * dt;
      const r = rawCursor(moves, t);
      if (mx === null) { mx = r.x; my = r.y; }
      mx += (r.x - mx) * a; my += (r.y - my) * a;
      if (lastRaw) { const d = Math.hypot(r.x - lastRaw.x, r.y - lastRaw.y); idle = d > 0.0008 ? 0 : idle + dt; }
      lastRaw = r;
      while (ci < clicks.length && clicks[ci].t < t - 0.3) ci++;
      if (ci < clicks.length && Math.abs(clicks[ci].t - t) < 0.3) idle = 0;
      const targetOp = s.cursor.hideIdle && idle > 2.2 ? 0 : 1;
      op += (targetOp - op) * (1 - Math.exp(-dt * (targetOp ? 14 : 5)));
      P.mx[i] = mx; P.my[i] = my; P.mo[i] = op;
      let dn = 0;
      for (let j = Math.max(0, ci - 1); j < Math.min(clicks.length, ci + 2); j++) { const d = t - clicks[j].t; if (d > -0.05 && d < 0.22) dn = Math.max(dn, 1 - Math.abs(d - 0.06) / 0.18); }
      P.down[i] = clamp(dn, 0, 1);
      // الشاشة النشطة (حيث المؤشر) وقاعدتها
      act = displayAt(G, mx, my, act);
      const B = G.bases[act], D = G.layout[act];
      if (i === 0) { bcx = B.cx; bcy = B.cy; bh = B.h; }
      else { bcx += (B.cx - bcx) * baseK; bcy += (B.cy - bcy) * baseK; bh += (B.h - bh) * baseK; }
      // التكبير
      let w = 0, seg = null;
      for (const g of segs) {
        if (t < g.start - 0.001 || t > g.end + 0.001) continue;
        const tt = Math.min(T, (g.end - g.start) / 2);
        const ww = easeIO(clamp((t - g.start) / tt, 0, 1)) * easeIO(clamp((g.end - t) / tt, 0, 1));
        if (ww >= w) { w = ww; seg = g; }
      }
      const z = seg ? 1 + (seg.scale - 1) * w : 1;
      const hn = bh / z, wn = hn * G.ratio * G.A;
      let tx = bcx, ty = bcy, inPhase = false;
      if (seg && w > 0.001) {
        const fx = seg.fx != null ? seg.fx : rawCursor(moves, seg.start).x, fy = seg.fy != null ? seg.fy : rawCursor(moves, seg.start).y;
        inPhase = t - seg.start < Math.min(T, (seg.end - seg.start) / 2);
        if (s.zoom.follow && !inPhase) {
          // منطقة ميتة: لا تتحرك الكاميرا إن بقي المؤشر قريبًا من المركز
          const dz = wn * 0.22, dzy = hn * 0.22;
          tx = Math.abs(mx - cx) > dz ? mx - Math.sign(mx - cx) * dz : cx;
          ty = Math.abs(my - cy) > dzy ? my - Math.sign(my - cy) * dzy : cy;
        } else { tx = fx; ty = fy; }
        // داخل الشاشة النشطة فقط
        tx = wn >= D.w ? D.x + D.w / 2 : clamp(tx, D.x + wn / 2, D.x + D.w - wn / 2);
        ty = hn >= D.h ? D.y + D.h / 2 : clamp(ty, D.y + hn / 2, D.y + D.h - hn / 2);
      }
      if (i === 0) { cx = tx; cy = ty; }
      else if (inPhase) { cx = tx; cy = ty; }
      else if (w < 0.02) { cx += (bcx - cx) * Math.max(baseK, camK); cy += (bcy - cy) * Math.max(baseK, camK); if (Math.abs(bcx - cx) < 1e-4) cx = bcx; if (Math.abs(bcy - cy) < 1e-4) cy = bcy; }
      else { cx += (tx - cx) * camK; cy += (ty - cy) * camK; }
      P.cx[i] = cx; P.cy[i] = cy; P.hn[i] = hn; P.w[i] = w; P.z[i] = z;
    }
    return P;
  }

  function frameIndex(P, t) { return clamp(Math.round(t * FPS), 0, P.n - 1); }

  // ---------- الرسم ----------
  const bgCache = { key: '', canvas: null };
  function drawBackground(ctx, W, H, s) {
    const key = W + 'x' + H + JSON.stringify(s.bg);
    if (bgCache.key !== key) {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      if (s.bg.type === 'color') { g.fillStyle = s.bg.color; g.fillRect(0, 0, W, H); }
      else {
        const p = BG_PRESETS[s.bg.preset] || BG_PRESETS[0];
        const lg = g.createLinearGradient(0, H, W, 0);
        p.stops.forEach((c2, i) => lg.addColorStop(i / (p.stops.length - 1), c2));
        g.fillStyle = lg; g.fillRect(0, 0, W, H);
        const R = Math.max(W, H);
        [[W * .82, H * .15, R * .55, p.blobs[0]], [W * .12, H * .92, R * .6, p.blobs[1]]].forEach(([x, y, r, col]) => {
          const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = rg; g.fillRect(0, 0, W, H);
        });
        // حبيبات خفيفة
        const img = g.getImageData(0, 0, W, H), d = img.data;
        for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 7; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
        g.putImageData(img, 0, 0);
      }
      bgCache.key = key; bgCache.canvas = c;
    }
    ctx.drawImage(bgCache.canvas, 0, 0);
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }


  const ARROW = [[0, 0], [0, 16.5], [4, 12.8], [6.6, 18.6], [9.2, 17.4], [6.7, 11.8], [12, 11.8]];
  function drawCursor(ctx, x, y, size, style, pressScale, alpha) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(size / 18 * pressScale, size / 18 * pressScale);
    if (style === 'dot' || style === 'ring') {
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, style === 'ring' ? 9 : 7, 0, Math.PI * 2);
      if (style === 'dot') { ctx.fillStyle = 'rgba(242,182,50,.95)'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); }
      else { ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); }
    } else {
      ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 1.6;
      ctx.beginPath(); ARROW.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.closePath();
      ctx.fillStyle = style === 'dark' ? '#111' : style === 'gold' ? '#F2B632' : '#fff'; ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.lineJoin = 'round'; ctx.lineWidth = 1.4; ctx.strokeStyle = style === 'dark' ? '#fff' : '#111'; ctx.stroke();
    }
    ctx.restore();
  }

  // تأثير النقر بأنواعه
  function drawClick(ctx, x, y, d, curH, style, color) {
    const k = d / 0.6, e = 1 - Math.pow(1 - k, 3);
    if (style === 'pulse') {
      ctx.beginPath(); ctx.arc(x, y, curH * (0.5 + 1.4 * e), 0, Math.PI * 2); ctx.fillStyle = hexA(color, (1 - k) * 0.45); ctx.fill();
    } else if (style === 'double') {
      for (const off of [0, 0.15]) { const kk = clamp((d - off) / 0.45, 0, 1); if (kk <= 0 || kk >= 1) continue; const ee = 1 - Math.pow(1 - kk, 3);
        ctx.beginPath(); ctx.arc(x, y, curH * (0.3 + 1.8 * ee), 0, Math.PI * 2); ctx.strokeStyle = hexA(color, (1 - kk) * .95); ctx.lineWidth = Math.max(2, curH * 0.13 * (1 - kk)); ctx.stroke(); }
      return;
    } else if (style === 'burst') {
      ctx.save(); ctx.translate(x, y); ctx.strokeStyle = hexA(color, 1 - k); ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2, curH * 0.12 * (1 - k));
      for (let r = 0; r < 8; r++) { const an = r * Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(an) * curH * (0.5 + e), Math.sin(an) * curH * (0.5 + e)); ctx.lineTo(Math.cos(an) * curH * (0.9 + 1.4 * e), Math.sin(an) * curH * (0.9 + 1.4 * e)); ctx.stroke(); }
      ctx.restore(); return;
    }
    ctx.beginPath(); ctx.arc(x, y, curH * (0.4 + 1.9 * e), 0, Math.PI * 2);
    ctx.strokeStyle = hexA(color, (1 - k) * 0.95); ctx.lineWidth = Math.max(2, curH * 0.16 * (1 - k)); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, curH * 0.9 * e, 0, Math.PI * 2); ctx.fillStyle = hexA(color, (1 - k) * 0.25); ctx.fill();
  }

  const KEY_AR = { Enter: 'Enter ↵', Escape: 'Esc', Backspace: '⌫', Tab: 'Tab ⇥', Space: 'Space', Delete: 'Del', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };
  function keyLabel(k) {
    let n = KEY_AR[k.k] || k.k.replace(/^Numpad/, 'Num ');
    if (n.length === 1) n = n.toUpperCase();
    return [...k.m, n].join(' + ');
  }


  // ---------- الرسم ----------
  let off = null, offCtx = null;
  function offscreen(w, h) {
    if (!off) { off = document.createElement('canvas'); offCtx = off.getContext('2d'); }
    if (off.width !== w || off.height !== h) { off.width = w; off.height = h; }
    return offCtx;
  }

  // يرسم ما تراه الكاميرا (مستطيل view) من الشاشات داخل مستطيل الوجهة
  function drawView(c, videos, G, left, top, wn, hn, dx, dy, dw, dh, alpha) {
    c.globalAlpha = alpha;
    for (let k = 0; k < videos.length; k++) {
      const v = videos[k].el, d = G.layout[k] || G.layout[0];
      if (!v || v.readyState < 2) continue;
      const x0 = Math.max(left, d.x), y0 = Math.max(top, d.y), x1 = Math.min(left + wn, d.x + d.w), y1 = Math.min(top + hn, d.y + d.h);
      if (x1 <= x0 || y1 <= y0) continue;
      const vw = v.videoWidth, vh = v.videoHeight;
      const sx = (x0 - d.x) / d.w * vw, sy = (y0 - d.y) / d.h * vh, sw = (x1 - x0) / d.w * vw, sh = (y1 - y0) / d.h * vh;
      c.drawImage(v, sx, sy, sw, sh, dx + (x0 - left) / wn * dw, dy + (y0 - top) / hn * dh, (x1 - x0) / wn * dw, (y1 - y0) / hn * dh);
    }
    c.globalAlpha = 1;
  }

  // المحتوى داخل الإطار: الشاشة والمؤشر والمؤثرات (في إحداثيات محلية 0..fw)
  function drawContent(c, fw, fh, t, i, opt, rad) {
    const { videos, ev, s, P } = opt, G = P.G;
    const hn = P.hn[i], wn = hn * G.ratio * G.A, left = P.cx[i] - wn / 2, top = P.cy[i] - hn / 2;
    c.save(); rr(c, 0, 0, fw, fh, rad); c.clip();
    c.fillStyle = '#000'; c.fillRect(0, 0, fw, fh);
    c.imageSmoothingQuality = 'high';
    // تمويه حركة الكاميرا: طبقة من موضع سابق تمتزج بالحالي
    const j = Math.max(0, i - 3);
    const mv = Math.abs(P.hn[j] - hn) / hn + (Math.abs(P.cx[j] - P.cx[i]) / wn + Math.abs(P.cy[j] - P.cy[i]) / hn);
    const blur = s.fx && s.fx.blurCam ? clamp(mv * 6, 0, 0.55) : 0;
    if (blur > 0.03) {
      const hj = P.hn[j], wj = hj * G.ratio * G.A;
      drawView(c, videos, G, P.cx[j] - wj / 2, P.cy[j] - hj / 2, wj, hj, 0, 0, fw, fh, 1);
      drawView(c, videos, G, left, top, wn, hn, 0, 0, fw, fh, 1 - blur);
    } else drawView(c, videos, G, left, top, wn, hn, 0, 0, fw, fh, 1);
    const toX = nx => (nx - left) / wn * fw, toY = ny => (ny - top) / hn * fh;
    // حجم المؤشر: 20 نقطة من الشاشة الحقيقية مضروبة في الحجم المختار
    const UH = ev.union ? ev.union.height : ((ev.display && ev.display.height) || 1080);
    const curH = 20 * s.cursor.size * fh / (hn * UH);
    // بقعة الضوء حول المؤشر
    const spotOn = s.fx && s.fx.spot !== 'off';
    if (spotOn) {
      const amt = s.fx.spot === 'always' ? 1 : P.w[i];
      if (amt > 0.01) {
        const x = toX(P.mx[i]), y = toY(P.my[i]), R = fh * s.fx.spotSize;
        const g = c.createRadialGradient(x, y, R * 0.75, x, y, R * 1.35);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${s.fx.spotDim * amt})`);
        c.fillStyle = g; c.fillRect(0, 0, fw, fh);
      }
    }
    if (s.cursor.click !== 'none') {
      for (const cl of ev.clicks || []) { const d = t - cl.t; if (d < 0 || d > 0.6) continue; drawClick(c, toX(cl.x), toY(cl.y), d, curH, s.cursor.click, s.cursor.clickColor); }
    }
    if (s.cursor.show && P.mo[i] > 0.01) {
      const x = toX(P.mx[i]), y = toY(P.my[i]);
      if (s.cursor.halo) {
        const rg = c.createRadialGradient(x, y, 0, x, y, curH * 1.7);
        rg.addColorStop(0, hexA(s.cursor.haloColor, .42 * P.mo[i])); rg.addColorStop(.6, hexA(s.cursor.haloColor, .2 * P.mo[i])); rg.addColorStop(1, hexA(s.cursor.haloColor, 0));
        c.fillStyle = rg; c.beginPath(); c.arc(x, y, curH * 1.7, 0, Math.PI * 2); c.fill();
      }
      // تمويه حركة المؤشر: أطياف خلفه حين يسرع
      if (s.fx && s.fx.blurCursor) {
        const sp = Math.hypot(toX(P.mx[i]) - toX(P.mx[Math.max(0, i - 2)]), toY(P.my[i]) - toY(P.my[Math.max(0, i - 2)]));
        if (sp > curH * 0.6) for (let g = 5; g >= 1; g--) { const q = Math.max(0, i - g); drawCursor(c, toX(P.mx[q]), toY(P.my[q]), curH, s.cursor.style, 1, P.mo[i] * 0.12 * (6 - g)); }
      }
      drawCursor(c, x, y, curH, s.cursor.style, 1 - 0.18 * P.down[i], P.mo[i]);
    }
    c.restore();
  }

  // ---------- الليزر والمكبّرة: يتبعان مؤشر الفأرة أو مسارًا يُرسم في المحرر ----------
  function bsearch(arr, t) { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; }
  function manPtr(path, t) {
    if (!path || !path.length) return null;
    const i = bsearch(path, t); if (i < 0) return null;
    const p = path[i], n = path[i + 1];
    if (n && n.s === p.s) { const k = (t - p.t) / Math.max(.001, n.t - p.t); return { x: p.x + (n.x - p.x) * k, y: p.y + (n.y - p.y) * k, a: 1 }; }
    const d = t - p.t; return d < .5 ? { x: p.x, y: p.y, a: 1 - d / .5 } : null;
  }
  // موضع المؤشر على الإطار النهائي بالبكسل: المسار المرسوم باليد، وإلا فمؤشر الفأرة الناعم
  function pointer(t, o, W, H) {
    const m = manPtr(o.s.path, t); if (m) return { x: m.x * W, y: m.y * H, a: m.a };
    if (t < 0) return null;
    const P = o.P, i = frameIndex(P, t), q = o.map(P.mx[i], P.my[i]); return { x: q[0], y: q[1], a: 1 };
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

  function drawFrame(ctx, W, H, t, opt) {
    const { ev, s, P, cam } = opt, G = P.G, f = s.fx || {};
    drawBackground(ctx, W, H, s);
    const pad = Math.min(W, H) * s.padding;
    const aw = W - pad * 2, ah = H - pad * 2;
    let fw = aw, fh = aw / G.A; if (fh > ah) { fh = ah; fw = ah * G.A; }
    fw = Math.round(fw); fh = Math.round(fh);
    const fx = (W - fw) / 2, fy = (H - fh) / 2, sc = W / 1920, rad = s.radius * sc;
    opt.sc = Math.min(W, H) / 1080;
    const i = frameIndex(P, t);
    const hn = P.hn[i], wn = hn * G.ratio * G.A, left = P.cx[i] - wn / 2, top = P.cy[i] - hn / 2;
    const loc = (nx, ny) => [(nx - left) / wn * fw, (ny - top) / hn * fh];
    // حركة ثلاثية الأبعاد: مقدارها مع التكبير أو دائمًا، واتجاهها تلقائي نحو التركيز أو زاوية يمنى أو يسرى
    const amt = f.motion3d ? (opt.force3d || f.tilt === 'always' ? 1 : P.w[i]) : 0;
    const D0 = G.layout[displayAt(G, P.mx[i], P.my[i])];
    const dirK = f.dir === 'right' ? 1 : f.dir === 'left' ? -1 : (clamp((P.cx[i] - (D0.x + D0.w / 2)) / D0.w * 8, -1, 1) || 1);
    const th = (f.angle || 0) * Math.PI / 180 * amt * dirK, ph = (f.pitch || 0) * Math.PI / 180 * amt;
    const shadow = c => { if (s.shadow > 0) { c.shadowColor = `rgba(0,0,0,${0.35 + s.shadow * 0.35})`; c.shadowBlur = 70 * s.shadow * sc; c.shadowOffsetY = 22 * s.shadow * sc; } };
    if (Math.abs(th) < 0.002 && Math.abs(ph) < 0.002) {
      if (s.shadow > 0) { ctx.save(); shadow(ctx); rr(ctx, fx, fy, fw, fh, rad); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore(); }
      ctx.save(); ctx.translate(fx, fy); drawContent(ctx, fw, fh, t, i, opt, rad); ctx.restore();
      opt.map = (nx, ny) => { const l = loc(nx, ny); return [fx + l[0], fy + l[1]]; };
    } else {
      // دوران حول المحورين بمنظور حقيقي، فتميل الزاوية كلها لا الجانب وحده
      const c2 = offscreen(fw, fh); c2.clearRect(0, 0, fw, fh); drawContent(c2, fw, fh, t, i, opt, rad);
      const sT = Math.sin(th), cT = Math.cos(th), sP = Math.sin(ph), cP = Math.cos(ph), D = Math.max(fw, fh) * 1.8;
      let shrink = 1;
      const proj = (lx, ly) => { const u = lx - fw / 2, v = ly - fh / 2, k = D / (D + u * sT + v * sP) * shrink; return { x: W / 2 + u * cT * k, y: H / 2 + v * cP * k }; };
      let hx = 1, hy = 1; for (const [a, b] of [[0, 0], [fw, 0], [0, fh], [fw, fh]]) { const q = proj(a, b); hx = Math.max(hx, Math.abs(q.x - W / 2)); hy = Math.max(hy, Math.abs(q.y - H / 2)); }
      shrink = Math.min(1 - 0.1 * amt, W * .485 / hx, H * .485 / hy);
      if (s.shadow > 0) {
        const ins = rad * .32, q0 = proj(ins, ins), q1 = proj(fw - ins, ins), q2 = proj(fw - ins, fh - ins), q3 = proj(ins, fh - ins);
        ctx.save(); shadow(ctx); ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y); ctx.lineTo(q3.x, q3.y); ctx.closePath(); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
      }
      const NY = 20, NX = clamp(Math.round(NY * fw / fh), 10, 44);
      ctx.save(); ctx.imageSmoothingQuality = 'high';
      for (let r = 0; r < NY; r++) {
        const y0 = Math.round(r * fh / NY), y1 = Math.round((r + 1) * fh / NY), ch = y1 - y0, shh = Math.min(ch + 1, fh - y0);
        for (let k = 0; k < NX; k++) {
          const x0 = Math.round(k * fw / NX), x1 = Math.round((k + 1) * fw / NX), cw = x1 - x0, sww = Math.min(cw + 1, fw - x0);
          const a = proj(x0, y0), b = proj(x1, y0), c = proj(x0, y1);
          ctx.setTransform((b.x - a.x) / cw, (b.y - a.y) / cw, (c.x - a.x) / ch, (c.y - a.y) / ch, a.x, a.y);
          ctx.drawImage(off, x0, y0, sww, shh, 0, 0, sww, shh);
        }
      }
      ctx.restore();
      opt.map = (nx, ny) => { const l = loc(nx, ny), q = proj(l[0], l[1]); return [q.x, q.y]; };
    }
    const o2 = { s, P, map: opt.map, sc: opt.sc };
    if (f.lens) lens(ctx, W, H, t, o2);
    if (f.laser) laser(ctx, W, H, t, o2);

    // الاختصارات
    if (s.keys.show && ev.keys && ev.keys.length) {
      let show = null;
      for (let j = ev.keys.length - 1; j >= 0; j--) {
        const k = ev.keys[j]; if (k.t > t) continue; if (t - k.t > 1.3) break;
        if (k.m.length || KEY_AR[k.k] || /^F\d+$/.test(k.k)) { show = k; break; }
      }
      if (show) {
        const age = t - show.t, al = Math.min(1, age / 0.12) * Math.min(1, (1.3 - age) / 0.25);
        const label = keyLabel(show); ctx.save(); ctx.globalAlpha = al;
        ctx.font = `700 ${Math.round(30 * sc)}px Cairo, Segoe UI`; ctx.direction = 'ltr';
        const tw = ctx.measureText(label).width, ph = 58 * sc, pw = tw + 44 * sc;
        const px = W / 2 - pw / 2, py = fy + fh - ph - 30 * sc + (1 - Math.min(1, age / 0.18)) * 14 * sc;
        ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 24 * sc;
        rr(ctx, px, py, pw, ph, 14 * sc); ctx.fillStyle = 'rgba(20,14,9,.88)'; ctx.fill(); ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(242,182,50,.6)'; ctx.lineWidth = 1.5 * sc; ctx.stroke();
        ctx.fillStyle = '#fff5e0'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(label, W / 2, py + ph / 2 + 2 * sc);
        ctx.restore();
      }
    }

    // كاميرا الوجه
    if (cam && s.camera.show && cam.readyState >= 2) {
      const ct = t - (opt.camOffset || 0);
      if (ct >= 0) {
        const d = Math.min(W, H) * s.camera.size, m = Math.min(W, H) * 0.045;
        const x = s.camera.pos.includes('l') ? m : W - m - d, y = s.camera.pos.includes('t') ? m : H - m - d;
        const cw = cam.videoWidth, ch = cam.videoHeight, side = Math.min(cw, ch);
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 40 * sc; ctx.shadowOffsetY = 12 * sc;
        ctx.beginPath(); if (s.camera.shape === 'circle') ctx.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2); else rr(ctx, x, y, d, d, d * 0.18);
        ctx.fillStyle = '#000'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.clip();
        ctx.translate(x + d, y); ctx.scale(-1, 1);
        ctx.drawImage(cam, (cw - side) / 2, (ch - side) / 2, side, side, 0, 0, d, d);
        ctx.restore();
        ctx.save(); ctx.beginPath(); if (s.camera.shape === 'circle') ctx.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2); else rr(ctx, x, y, d, d, d * 0.18);
        ctx.strokeStyle = 'rgba(242,182,50,.85)'; ctx.lineWidth = 4 * sc; ctx.stroke(); ctx.restore();
      }
    }
  }

  function hexA(hex, a) {
    const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a, 0, 1)})`;
  }

  function outputSize(aspect, res, vw, vh) {
    const map = { '16:9': [16, 9], '9:16': [9, 16], '1:1': [1, 1], '4:3': [4, 3], 'source': [vw, vh] };
    const [a, b] = map[aspect] || map['16:9'];
    let W, H; if (a >= b) { H = res; W = Math.round(res * a / b); } else { W = res; H = Math.round(res * b / a); }
    return { W: W - W % 2, H: H - H % 2 };
  }


  window.Engine = { FPS, BG_PRESETS, defaultSettings, autoSegments, buildPath, drawFrame, outputSize, rawCursor, geometry };
})();
