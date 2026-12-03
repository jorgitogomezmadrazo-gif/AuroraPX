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

  function setTheme(id) { put(T_KEY, id === 'aurora' ? null : id); put(A_KEY, null); state = paint(); sync(); }
  function setAccent(hex) { put(A_KEY, hex); state = paint(); sync(); }
  window.auTheme = { setTheme: setTheme, setAccent: setAccent, get: function () { return state; } };

  var names = {};
  function sync() {
    var cur = document.getElementById('au-accent-cur');
    if (cur) cur.textContent = names[state.theme] || state.theme;
    document.querySelectorAll('.au-theme').forEach(function (b) { b.classList.toggle('is-on', b.dataset.theme === state.theme); });
    document.querySelectorAll('.au-accent').forEach(function (b) { b.classList.toggle('is-on', !!state.accent && b.dataset.accent.toLowerCase() === state.accent.toLowerCase()); });
    var reset = document.getElementById('au-accent-reset');
    if (reset) reset.hidden = !state.accent;
  }

  function ready() {
    var win = document.querySelector('.settings-content.au-set');
    if (!win) return;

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
    sync();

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
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
