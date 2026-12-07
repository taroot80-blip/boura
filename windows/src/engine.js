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
      fx: { motion3d: false, angle: 12, blurCam: true, blurCursor: true, spot: 'off', spotSize: 0.22, spotDim: 0.55 },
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

  function drawFrame(ctx, W, H, t, opt) {
    const { ev, s, P, cam } = opt, G = P.G;
    drawBackground(ctx, W, H, s);
    const pad = Math.min(W, H) * s.padding;
    const aw = W - pad * 2, ah = H - pad * 2;
    let fw = aw, fh = aw / G.A; if (fh > ah) { fh = ah; fw = ah * G.A; }
    fw = Math.round(fw); fh = Math.round(fh);
    const fx = (W - fw) / 2, fy = (H - fh) / 2, sc = W / 1920, rad = s.radius * sc;
    const i = frameIndex(P, t);
    // حركة ثلاثية الأبعاد: ميلان منظوري نحو مكان التركيز أثناء التكبير
    const ang = s.fx && s.fx.motion3d ? (s.fx.angle * Math.PI / 180) * P.w[i] : 0;
    if (Math.abs(ang) < 0.002) {
      if (s.shadow > 0) { ctx.save(); ctx.shadowColor = `rgba(0,0,0,${0.35 + s.shadow * 0.35})`; ctx.shadowBlur = 70 * s.shadow * sc; ctx.shadowOffsetY = 22 * s.shadow * sc; rr(ctx, fx, fy, fw, fh, rad); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore(); }
      ctx.save(); ctx.translate(fx, fy); drawContent(ctx, fw, fh, t, i, opt, rad); ctx.restore();
    } else {
      const c2 = offscreen(fw, fh); c2.clearRect(0, 0, fw, fh); drawContent(c2, fw, fh, t, i, opt, rad);
      const G0 = P.G, hn = P.hn[i], wn = hn * G0.ratio * G0.A, D = G0.layout[displayAt(G0, P.mx[i], P.my[i])];
      const dir = (P.cx[i] - (D.x + D.w / 2)) >= 0 ? 1 : -1;
      const th = ang * dir, Dd = fw * 1.8, N = 96;
      const shrink = 1 - 0.1 * P.w[i]; // يصغر قليلًا حتى لا يخرج الطرف القريب عن الهامش
      const proj = x => { const u = x - fw / 2, sc2 = Dd / (Dd + u * Math.sin(th)) * shrink; return { x: fx + fw / 2 + u * Math.cos(th) * sc2, s: sc2 }; };
      const L = proj(0), R = proj(fw), cy = fy + fh / 2;
      if (s.shadow > 0) {
        ctx.save(); ctx.shadowColor = `rgba(0,0,0,${0.35 + s.shadow * 0.35})`; ctx.shadowBlur = 70 * s.shadow * sc; ctx.shadowOffsetY = 22 * s.shadow * sc;
        ctx.beginPath(); ctx.moveTo(L.x, cy - fh / 2 * L.s); ctx.lineTo(R.x, cy - fh / 2 * R.s); ctx.lineTo(R.x, cy + fh / 2 * R.s); ctx.lineTo(L.x, cy + fh / 2 * L.s); ctx.closePath(); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
      }
      for (let k = 0; k < N; k++) {
        const x0 = k * fw / N, x1 = (k + 1) * fw / N, a = proj(x0), b = proj(x1), sm = (a.s + b.s) / 2;
        ctx.drawImage(off, x0, 0, x1 - x0, fh, a.x, cy - fh / 2 * sm, b.x - a.x + 0.6, fh * sm);
      }
    }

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
