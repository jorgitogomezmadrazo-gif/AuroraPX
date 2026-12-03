/* Aurora themes and accents.
   - The theme is html[data-au-theme]; the accent is html[data-au-accent] + --au-accent.
   - Picking a theme clears the accent, so the theme shows its own exact colors.
   - The first half runs straight away (in <head>) so the page never flashes the wrong colors.
   - The second half wires the Appearance section and the sidebar of the Settings window. */
(function () {
  var root = document.documentElement;
  var T_KEY = 'au-theme', A_KEY = 'au-accent';
  var THEMES = ['aurora', 'midnight', 'darker', 'forest', 'sunset', 'nord', 'mono', 'light', 'christmas', 'candycane', 'winter', 'mistletoe'];
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var put = function (k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };

  /* dark text on light accents, white text on dark ones */
  var inkFor = function (hex) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.58 ? '#101418' : '#ffffff';
  };

  function paint() {
    var theme = get(T_KEY);
    if (THEMES.indexOf(theme) < 0) theme = 'aurora';
    var accent = get(A_KEY);
    if (!/^#[0-9a-f]{6}$/i.test(accent || '')) accent = null;
    root.setAttribute('data-au-theme', theme);
    /* the site's older stylesheets switch on .light */
    root.classList.toggle('light', theme === 'light');
    if (accent) {
      root.setAttribute('data-au-accent', accent);
      root.style.setProperty('--au-accent', accent);
      root.style.setProperty('--au-accent-ink', inkFor(accent));
    } else {
      root.removeAttribute('data-au-accent');
      root.style.removeProperty('--au-accent');
      root.style.removeProperty('--au-accent-ink');
    }
    return { theme: theme, accent: accent };
  }
  var state = paint();

  /* ---- icon tint: Off / Duotone / Flat ----
     html[data-au-tint] switches the CSS in aurora-theme.css on. Two SVG filters recolor
     favicons with the current accent. They are rebuilt whenever the theme or accent changes. */
  var TINT_KEY = 'au-tint', MODES = ['duo', 'flat'];
  var tint = get(TINT_KEY);
  if (MODES.indexOf(tint) < 0) tint = null;
  if (tint) root.setAttribute('data-au-tint', tint);
  var NS = 'http://www.w3.org/2000/svg';
  var rgbOf = function () {
    var v = (getComputedStyle(root).getPropertyValue('--au-accent') || '').trim();
    if (!/^#[0-9a-f]{6}$/i.test(v)) v = '#4ade80';
    var n = parseInt(v.slice(1), 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };
  function tintFilters() {
    if (!document.body) return;
    var a = rgbOf();
    var shade = a.map(function (c) { return c * 0.2; });             /* dark end of the duotone */
    var light = a.map(function (c) { return c + (1 - c) * 0.3; });   /* light end of the duotone */
    var f = function (n) { return +n.toFixed(4); };
    var duo = [0, 1, 2].map(function (i) {
      var d = light[i] - shade[i];
      return [f(d * 0.2126), f(d * 0.7152), f(d * 0.0722), 0, f(shade[i])].join(' ');
    }).concat('0 0 0 1 0').join('  ');
    var flat = [0, 1, 2].map(function (i) { return '0 0 0 0 ' + f(a[i]); }).concat('0 0 0 1 0').join('  ');
    var svg = document.getElementById('au-tint-svg');
    if (!svg) {
      svg = document.createElementNS(NS, 'svg');
      svg.id = 'au-tint-svg';
      svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
      svg.setAttribute('aria-hidden', 'true'); svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
      [['au-tint-duo', 'duo'], ['au-tint-flat', 'flat']].forEach(function (d) {
        var fl = document.createElementNS(NS, 'filter');
        fl.id = d[0]; fl.setAttribute('color-interpolation-filters', 'sRGB');
        var m = document.createElementNS(NS, 'feColorMatrix');
        m.setAttribute('type', 'matrix'); m.setAttribute('data-mode', d[1]);
        fl.appendChild(m); svg.appendChild(fl);
      });
      document.body.appendChild(svg);
    }
    svg.querySelector('[data-mode="duo"]').setAttribute('values', duo);
    svg.querySelector('[data-mode="flat"]').setAttribute('values', flat);
  }
  function setTint(mode) {
    tint = MODES.indexOf(mode) < 0 ? null : mode;
    put(TINT_KEY, tint);
    if (tint) root.setAttribute('data-au-tint', tint); else root.removeAttribute('data-au-tint');
    tintFilters(); sync();
  }

  function setTheme(id) { put(T_KEY, id === 'aurora' ? null : id); put(A_KEY, null); state = paint(); sync(); }
  function setAccent(hex) { put(A_KEY, hex); state = paint(); sync(); }
  /* repaint(): re-read the saved choices and apply them (the inline Settings script in the page calls this after a click) */
  function repaint() {
    state = paint();
    var m = get(TINT_KEY);
    tint = MODES.indexOf(m) < 0 ? null : m;
    if (tint) root.setAttribute('data-au-tint', tint); else root.removeAttribute('data-au-tint');
    tintFilters();
  }
  window.auTheme = { setTheme: setTheme, setAccent: setAccent, setTint: setTint, repaint: repaint, get: function () { return state; } };

  var names = {};
  function sync() {
    var cur = document.getElementById('au-accent-cur');
    if (cur) cur.textContent = names[state.theme] || state.theme;
    document.querySelectorAll('.au-theme').forEach(function (b) { b.classList.toggle('is-on', b.dataset.theme === state.theme); });
    document.querySelectorAll('.au-accent').forEach(function (b) { b.classList.toggle('is-on', !!state.accent && b.dataset.accent.toLowerCase() === state.accent.toLowerCase()); });
    var reset = document.getElementById('au-accent-reset');
    if (reset) reset.hidden = !state.accent;
    document.querySelectorAll('.au-tintopt').forEach(function (b) { b.classList.toggle('is-on', (b.dataset.tint || '') === (tint || '')); });
    try { tintFilters(); } catch (e) {}
  }

  /* Settings is set up in two independent steps, so a problem in one (for example the theme
     buttons) can never leave the sidebar and its sections dead. Errors are logged to the console. */
  function wireSidebar(win) {
    /* ---- sidebar ---- */
    var navs = [].slice.call(win.querySelectorAll('.au-set-nav button'));
    var panes = [].slice.call(win.querySelectorAll('.au-pane'));
    var main = win.querySelector('.au-set-main');
    var show = function (id) {
      navs.forEach(function (n) { n.classList.toggle('is-active', n.dataset.pane === id); n.setAttribute('aria-selected', n.dataset.pane === id); });
      panes.forEach(function (p) { p.classList.toggle('is-active', p.dataset.pane === id); });
      if (main) main.scrollTop = 0;
      try { sessionStorage.setItem('au-set-pane', id); } catch (e) {}
    };
    navs.forEach(function (n) { n.addEventListener('click', function () { show(n.dataset.pane); }); });
    var first = navs[0] && navs[0].dataset.pane, saved = null;
    try { saved = sessionStorage.getItem('au-set-pane'); } catch (e) {}
    show(navs.some(function (n) { return n.dataset.pane === saved; }) ? saved : first);

    /* ---- search ---- */
    var hay = function (c) { return (' ' + c.dataset.search + ' ' + c.textContent).toLowerCase().replace(/[^a-z0-9]+/g, ' '); };
    var box = win.querySelector('.au-set-search');
    if (box) box.addEventListener('input', function () {
      var q = box.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
      win.classList.toggle('is-searching', !!q);
      var any = false;
      panes.forEach(function (p) {
        var hits = 0;
        p.querySelectorAll('[data-search]').forEach(function (c) {
          var ok = !q || hay(c).indexOf(' ' + q) >= 0;
          c.classList.toggle('is-hidden', !ok);
          if (ok) hits++;
        });
        p.classList.toggle('is-empty', !!q && !hits);
        if (hits) any = true;
      });
      win.classList.toggle('has-none', !!q && !any);
      if (!q) show(win.querySelector('.au-set-nav button.is-active') ? win.querySelector('.au-set-nav button.is-active').dataset.pane : first);
    });
    win.classList.add('au-ready');
  }

  function wireTheme(win) {
    /* keep the window open: the page shows it while something inside has focus */
    win.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b && b.focus) b.focus();
    });

    document.querySelectorAll('.au-theme').forEach(function (b) {
      names[b.dataset.theme] = b.textContent.trim();
      b.addEventListener('click', function () { setTheme(b.dataset.theme); });
    });
    document.querySelectorAll('.au-accent').forEach(function (b) {
      b.addEventListener('click', function () { setAccent(b.dataset.accent); });
    });
    var reset = document.getElementById('au-accent-reset');
    if (reset) reset.addEventListener('click', function () { put(A_KEY, null); state = paint(); sync(); });
    document.querySelectorAll('.au-tintopt').forEach(function (b) {
      b.addEventListener('click', function () { setTint(b.dataset.tint); });
    });
    sync();
  }

  function ready() {
    var win = document.querySelector('[data-au-win]') || document.querySelector('.settings-content.au-set');
    if (!win) return;
    /* the inline script after the Settings window (SettingsWiring.tsx) already wired it; wiring twice would toggle things twice */
    if (win.getAttribute('data-wired') === '1') return;
    try { wireSidebar(win); } catch (e) { if (window.console) console.error('[aurora] settings sidebar failed:', e); }
    try { wireTheme(win); } catch (e) { if (window.console) console.error('[aurora] settings theme buttons failed:', e); }
  }
  /* the filters are needed on every page that shows favicons, even without the Settings window */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tintFilters); else tintFilters();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
