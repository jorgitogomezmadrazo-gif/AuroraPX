/* Search engine picker: replaces the plain drop-down in the Home search bar and in Settings > Search with a list that
   shows each engine's icon, a radio dot for the one in use and a scrollbar when the list is long.
   The real <select class="search-engine-list"> stays in the page (hidden) as the source of truth, so the saved setting
   and everything that reads it keep working; choosing an engine sets it and fires its normal "change" event. */
(function () {
  var NAMES = { Brave: 'Brave Search', YouTube: 'YouTube', Wikipedia: 'Wikipedia' };
  var HOSTS = {
    DuckDuckGo: 'duckduckgo.com', Google: 'google.com', Bing: 'bing.com', Brave: 'search.brave.com', Startpage: 'startpage.com',
    Yahoo: 'search.yahoo.com', Ecosia: 'ecosia.org', Qwant: 'qwant.com', Yandex: 'yandex.com', Mojeek: 'mojeek.com',
    Perplexity: 'perplexity.ai', YouTube: 'youtube.com', Wikipedia: 'wikipedia.org'
  };
  var CARET = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var selects = [].slice.call(document.getElementsByClassName('search-engine-list')).filter(function (s) { return s.tagName === 'SELECT'; });
  if (!selects.length) return;
  var ui = [], menu = null, menuFor = null;

  var el = function (tag, cls, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
  var label = function (v) { return NAMES[v] || v; };
  function icon(v, parent) {
    var wrap = el('span', 'au-eng-ic', parent), h = HOSTS[v];
    var letter = function () { wrap.textContent = (v || '?').charAt(0).toUpperCase(); wrap.classList.add('au-eng-letter'); };
    if (!h) { letter(); return wrap; }
    var i = el('img', '', wrap); i.alt = ''; i.draggable = false; i.src = 'https://icons.duckduckgo.com/ip3/' + h + '.ico';
    i.onerror = function () { wrap.textContent = ''; letter(); };
    return wrap;
  }
  var options = function (sel) { return [].slice.call(sel.options).map(function (o) { return { v: o.value, def: o.defaultSelected }; }); };
  var current = function (sel) { return sel.value; };

  function paint(u) {
    var v = current(u.sel), opt = options(u.sel).filter(function (o) { return o.v === v; })[0] || { v: v, def: false };
    u.btn.textContent = '';
    icon(v, u.btn);
    var t = el('span', 'au-eng-name', u.btn); t.textContent = u.chip ? label(v) : label(v) + (opt.def ? ' (Default)' : '');
    var c = el('span', 'au-eng-caret', u.btn); c.innerHTML = CARET;
    if (u.cap) u.cap.textContent = 'Active: ' + label(v) + (opt.def ? ' (Default)' : '');
  }
  function paintAll() { ui.forEach(paint); }

  function closeMenu() {
    if (menu) { menu.remove(); menu = null; }
    if (menuFor) { menuFor.btn.setAttribute('aria-expanded', 'false'); menuFor.btn.classList.remove('au-eng-open'); menuFor = null; }
  }
  function choose(u, v) {
    selects.forEach(function (s) { if (s !== u.sel) s.value = v; });
    u.sel.value = v;
    u.sel.dispatchEvent(new Event('change', { bubbles: true }));
    closeMenu(); paintAll();
  }
  function openMenu(u) {
    if (menuFor === u) { closeMenu(); return; }
    closeMenu();
    menuFor = u; u.btn.setAttribute('aria-expanded', 'true'); u.btn.classList.add('au-eng-open');
    var cur = current(u.sel);
    menu = el('div', 'au-eng-menu' + (u.chip ? ' au-eng-menu-chip' : ''), document.body);
    menu.setAttribute('role', 'listbox');
    options(u.sel).forEach(function (o) {
      var r = el('button', 'au-eng-row' + (o.v === cur ? ' au-eng-on' : ''), menu); r.type = 'button';
      r.setAttribute('role', 'option'); r.setAttribute('aria-selected', o.v === cur ? 'true' : 'false');
      icon(o.v, r);
      var n = el('span', 'au-eng-rn', r); n.textContent = label(o.v) + (o.def ? ' (Default)' : '');
      el('span', 'au-eng-radio', r);
      r.onclick = function () { choose(u, o.v); };
    });
    var b = u.btn.getBoundingClientRect(), vh = window.innerHeight, vw = window.innerWidth;
    var w = u.chip ? Math.max(260, b.width) : b.width;
    menu.style.width = Math.min(w, vw - 16) + 'px';
    menu.style.left = Math.max(8, Math.min(b.left, vw - Math.min(w, vw - 16) - 8)) + 'px';
    var room = vh - b.bottom - 14, up = room < 220 && b.top > room;
    var mh = Math.min(menu.scrollHeight, 300, Math.max(140, (up ? b.top : room) - 12));
    menu.style.maxHeight = mh + 'px';
    if (up) menu.style.bottom = (vh - b.top + 6) + 'px'; else menu.style.top = (b.bottom + 6) + 'px';
    var on = menu.querySelector('.au-eng-on'); if (on) menu.scrollTop = Math.max(0, on.offsetTop - 60);
  }

  selects.forEach(function (sel) {
    var chip = Boolean(sel.parentNode && sel.parentNode.classList && sel.parentNode.classList.contains('au-bar'));
    var u = { sel: sel, chip: chip };
    var wrap = el('div', 'au-eng' + (chip ? ' au-eng-chipwrap' : ''));
    if (!chip) { u.cap = el('div', 'au-eng-cap', wrap); }
    u.btn = el('button', 'au-eng-btn' + (chip ? ' au-eng-chip' : ''), wrap); u.btn.type = 'button';
    u.btn.setAttribute('aria-haspopup', 'listbox'); u.btn.setAttribute('aria-expanded', 'false');
    u.btn.setAttribute('aria-label', sel.getAttribute('aria-label') || 'Search engine');
    u.btn.onclick = function (e) { e.preventDefault(); e.stopPropagation(); openMenu(u); };
    sel.parentNode.insertBefore(wrap, sel);
    sel.classList.add('au-eng-native');
    sel.setAttribute('tabindex', '-1'); sel.setAttribute('aria-hidden', 'true');
    ui.push(u); paint(u);
  });

  document.addEventListener('pointerdown', function (e) {
    if (!menu) return;
    if (menu.contains(e.target) || (menuFor && menuFor.btn.contains(e.target))) return;
    closeMenu();
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
  window.addEventListener('resize', closeMenu);
  window.addEventListener('scroll', function (e) { if (menu && e.target && menu.contains(e.target)) return; closeMenu(); }, true);
  /* the saved setting is applied to the real select a moment after load and when another tab changes it */
  [300, 1200, 3000].forEach(function (ms) { setTimeout(paintAll, ms); });
  window.addEventListener('storage', function () { setTimeout(paintAll, 50); });
  selects.forEach(function (s) { s.addEventListener('change', paintAll); });
  document.addEventListener('visibilitychange', paintAll);
  window.auEngine = { refresh: paintAll };
})();
