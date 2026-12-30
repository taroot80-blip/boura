// أربع لوحات عرض يتنقل بينها زر واحد
(function () {
  const T = [['gold', 'الذهبي'], ['tasweeq', 'التسويقي'], ['dark', 'الداكن'], ['light', 'الفاتح']];
  const qs = new URLSearchParams(location.search);
  let cur = qs.get('theme') || localStorage.theme || 'gold';
  // المظهر: تكيفي يتبع وضع ويندوز (داكن/فاتح) أو يدوي بزر اللوحات الأربع
  const DARKS = ['gold', 'dark'], mq = matchMedia('(prefers-color-scheme: dark)');
  let mode = qs.get('mode') || localStorage.themeMode || 'manual';
  const autoTheme = () => mq.matches ? (localStorage.themeDark || 'gold') : (localStorage.themeLight || 'tasweeq');
  const apply = () => {
    if (mode === 'auto') cur = autoTheme();
    document.documentElement.dataset.theme = cur; document.querySelectorAll('.themeBtn span').forEach(s => s.textContent = (T.find(t => t[0] === cur) || T[0])[1]);
    document.querySelectorAll('.tm2 button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  };
  apply();
  const flash = () => { document.documentElement.style.transition = 'none'; document.body.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); };
  // زر اللوحات: في التلقائي يبدّل لوحة الوضع الحالي فقط (داكنتان أو فاتحتان)، وفي اليدوي يدور على الأربع
  window.cycleTheme = () => {
    const set = mode === 'auto' ? T.filter(t => DARKS.includes(t[0]) === mq.matches) : T;
    cur = set[(set.findIndex(t => t[0] === cur) + 1) % set.length][0]; localStorage.theme = cur; localStorage[DARKS.includes(cur) ? 'themeDark' : 'themeLight'] = cur;
    flash(); apply();
  };
  window.setThemeMode = m => { mode = m === 'auto' ? 'auto' : 'manual'; localStorage.themeMode = mode; if (mode === 'manual') cur = localStorage.theme || cur; flash(); apply(); };
  mq.addEventListener('change', apply);
  // الخطوط المعتمدة: القاهرة وتجوال والمراعي وشانغا وأميري والنسخ والمسيري ومركزي
  const FONTS = [['cairo', 'القاهرة', 'Cairo'], ['tajawal', 'تجوال', 'Tajawal'], ['almarai', 'المراعي', 'Almarai'], ['changa', 'شانغا', 'Changa'],
    ['amiri', 'أميري', 'Amiri'], ['noto', 'النسخ', 'Noto Naskh Arabic'], ['el', 'المسيري', 'El Messiri'], ['markazi', 'مركزي', 'Markazi Text']];
  let font = new URLSearchParams(location.search).get('font') || localStorage.font || 'cairo';
  const applyFont = () => {
    document.documentElement.dataset.font = font;
    const f = FONTS.find(x => x[0] === font) || FONTS[0];
    document.querySelectorAll('.fontBtn span').forEach(s => s.textContent = f[1]);
  };
  applyFont();
  function openFonts(btn) {
    document.querySelectorAll('.fontMenu').forEach(m => m.remove());
    const m = document.createElement('div'); m.className = 'fontMenu';
    m.innerHTML = FONTS.map(f => `<button data-f="${f[0]}" class="${f[0] === font ? 'on' : ''}" style="font-family:'${f[2]}',Cairo"><span>${f[1]} — بؤرة</span><small>${f[2]}</small></button>`).join('');
    document.body.appendChild(m);
    const r = btn.getBoundingClientRect();
    m.style.top = (r.bottom + 8) + 'px';
    m.style.left = Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, r.left + r.width / 2 - m.offsetWidth / 2)) + 'px';
    m.querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); font = b.dataset.f; localStorage.font = font; applyFont(); m.remove(); window.dispatchEvent(new Event('resize')); });
    setTimeout(() => document.addEventListener('click', function close(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('click', close); } }), 0);
  }
  document.addEventListener('DOMContentLoaded', () => {
    apply(); applyFont();
    document.querySelectorAll('.themeBtn').forEach(b => b.onclick = window.cycleTheme);
    document.querySelectorAll('.tm2 button').forEach(b => b.onclick = () => window.setThemeMode(b.dataset.mode));
    document.querySelectorAll('.fontBtn').forEach(b => b.onclick = e => { e.stopPropagation(); openFonts(b); });
    if (new URLSearchParams(location.search).get('fontmenu')) setTimeout(() => openFonts(document.querySelector('.fontBtn')), 300);
  });
})();
