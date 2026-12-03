/* Extensions: the aurora://extensions page and the toolbar icons.
   The extension engine (Sapphire) connects through window.$auExt.backend, an
   object with these methods (all may return a Promise):
     list()                -> [{ id, name, version, mv, icon, enabled, description }]
     install(buffer, name) -> installs a .crx/.zip (ArrayBuffer)
     installFromStore(id)  -> installs from the Chrome Web Store (optional)
     setEnabled(id, on), remove(id), openPopup(id) (optional)
     onChange(callback)    -> call callback when the list changes (optional)
   Without a backend the page still opens and explains that the engine is not connected. */
(function () {
  var pane = document.getElementById('au-ext');
  if (!pane) return;
  var $ = function (id) { return document.getElementById(id); };
  var FEATURED = [
    { id: 'eimadpbcbfnmbkopoojfekhnkhdbieeh', name: 'Dark Reader', rate: '4.3', desc: 'Dark mode for every website. Take care of your eyes.' },
    { id: 'clngdbkpkpeebahjckkjfobafhncgmne', name: 'Stylus', rate: '4.6', desc: 'Redesign the web with Stylus, a user styles manager.' },
    { id: 'dhdgffkkebhmkfjojejmpbldmpobfkfo', name: 'Tampermonkey', rate: '4.8', desc: 'Change the web at will with userscripts.' },
    { id: 'nffaoalbilbmmfgbnbgppjihopabppdk', name: 'Video Speed Controller', rate: '4.1', desc: 'Speed up, slow down, advance and rewind HTML5 video.' },
    { id: 'ddkjiahejlhfcafbddmgiahcphecmpfh', name: 'uBlock Origin Lite', rate: '4.5', desc: 'An efficient content blocker. Blocks ads, trackers and more.' },
    { id: 'bhlhnicpbhignbdhedgjhgdocnmhomnp', name: 'ColorZilla', rate: '4.7', desc: 'Advanced Eyedropper, Color Picker, Gradient Generator.' }
  ];
  var MAX_ICONS = 4;
  var items = [];
  var backend = function () { return window.$auExt && window.$auExt.backend; };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  var icon = function (item, cls) {
    var box = el('span', cls);
    if (item.icon) { var i = el('img'); i.alt = ''; i.src = item.icon; i.onerror = function () { box.textContent = ''; box.append(puzzle()); }; box.append(i); }
    else box.append(puzzle());
    return box;
  };
  var puzzle = function () { var i = el('i', 'fas fa-puzzle-piece'); return i; };

  /* ---- toolbar ---- */
  var bar = $('au-ext-bar'), icons = $('au-ext-icons'), more = $('au-ext-more'), menu = $('au-ext-menu');
  var closeMenu = function () { if (menu) menu.hidden = true; };
  var openExt = function (it) {
    closeMenu();
    var b = backend();
    if (b && b.openPopup) b.openPopup(it.id);
  };
  var renderBar = function () {
    if (!bar) return;
    var on = items.filter(function (i) { return i.enabled !== false; });
    bar.hidden = on.length === 0;
    icons.textContent = '';
    on.slice(0, MAX_ICONS).forEach(function (it) {
      var b = el('button'); b.type = 'button'; b.title = it.name;
      b.append(icon(it, 'au-ext-i')); b.onclick = function () { openExt(it); };
      icons.append(b);
    });
    var rest = on.slice(MAX_ICONS);
    more.hidden = rest.length === 0;       // the arrow only shows with more than 4
    menu.textContent = '';
    rest.forEach(function (it) {
      var b = el('button', 'au-ext-item'); b.type = 'button';
      b.append(icon(it, 'au-ext-i'), el('span', '', it.name)); b.onclick = function () { openExt(it); };
      menu.append(b);
    });
    if (rest.length) menu.append(el('div', 'au-ext-sep'));
    var m = el('button', 'au-ext-item au-ext-manage', 'Manage extensions'); m.type = 'button';
    m.onclick = function () { closeMenu(); window.dispatchEvent(new CustomEvent('au-view', { detail: 'extensions' })); };
    menu.append(m);
  };
  if (more) more.onclick = function (e) { e.stopPropagation(); menu.hidden = !menu.hidden; };
  document.addEventListener('click', function (e) { if (menu && !menu.hidden && !bar.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  /* ---- page ---- */
  var note = $('ae-note');
  var say = function (msg) { note.textContent = msg; note.hidden = !msg; };
  var installed = function (f) { return items.some(function (i) { return i.name.toLowerCase() === f.name.toLowerCase(); }); };
  var renderPage = function () {
    var b = backend();
    say(b ? '' : (window.$auExtError ? 'The extension engine could not start: ' + (window.$auExtError.message || window.$auExtError) : 'The extension engine is still starting…'));
    $('ae-load').disabled = !b;
    var feat = $('ae-featured'); feat.textContent = '';
    FEATURED.forEach(function (f) {
      var c = el('div', 'ae-card'), ico = el('span', 'ae-ico'); ico.append(puzzle());
      var meta = el('div', 'ae-meta'), n = el('div', 'ae-name'); n.append(document.createTextNode(f.name)); n.append(el('span', 'ae-rate', '★ ' + f.rate));
      meta.append(n, el('div', 'ae-desc', f.desc));
      var btn = el('button', 'ae-pill'); btn.type = 'button';
      if (installed(f)) { btn.textContent = '✓ Added'; btn.disabled = true; }
      else {
        btn.textContent = 'Add'; btn.disabled = !(b && b.installFromStore); if (btn.disabled) btn.title = 'Store install is not available yet. Download the .crx and use Load .crx / .zip.';
        btn.onclick = function () {
          btn.disabled = true; btn.textContent = 'Adding…';
          Promise.resolve(b.installFromStore(f.id)).then(refresh).catch(function (e) { btn.textContent = 'Add'; btn.disabled = false; say('Could not add ' + f.name + ': ' + (e && e.message || e)); });
        };
      }
      c.append(ico, meta, btn); feat.append(c);
    });
    var list = $('ae-installed'); list.textContent = '';
    $('ae-count').textContent = String(items.length);
    if (!items.length) list.append(el('div', 'ae-empty', 'No extensions installed yet.'));
    items.forEach(function (it) {
      var c = el('div', 'ae-card'), meta = el('div', 'ae-meta');
      meta.append(el('div', 'ae-name', it.name), el('div', 'ae-desc', (it.version ? 'v' + it.version : '') + (it.mv ? ' · MV' + it.mv : '')));
      var tog = el('button', 'ae-pill' + (it.enabled === false ? ' ae-off' : ''), it.enabled === false ? 'Off' : 'On'); tog.type = 'button';
      tog.onclick = function () { Promise.resolve(b && b.setEnabled(it.id, it.enabled === false)).then(refresh); };
      var del = el('button', 'ae-trash'); del.type = 'button'; del.title = 'Remove'; del.innerHTML = '<i class="far fa-trash-alt"></i>';
      del.onclick = function () { Promise.resolve(b && b.remove(it.id)).then(refresh); };
      c.append(icon(it, 'ae-ico'), meta, tog, del); list.append(c);
    });
  };
  $('ae-load').onclick = function () { $('ae-file').click(); };
  $('ae-file').onchange = function () {
    var f = this.files && this.files[0], b = backend();
    this.value = '';
    if (!f || !b) return;
    f.arrayBuffer().then(function (buf) { return b.install(buf, f.name); }).then(refresh).catch(function (e) { say('Could not install ' + f.name + ': ' + (e && e.message || e)); });
  };

  var refresh = function () {
    var b = backend();
    return Promise.resolve(b ? b.list() : []).then(function (l) { items = Array.isArray(l) ? l : []; }).catch(function () { items = []; }).then(function () { renderBar(); renderPage(); });
  };
  /* ---- the engine: Sapphire, loaded on demand and connected to the tabs ---- */
  var popup = null;
  var hidePopup = function () {
    if (!popup) return;
    try { if (window.$auSapphire) window.$auSapphire.unmountExtensionPopup(popup.frame); } catch (e) {}
    popup.box.remove(); popup = null;
  };
  var showPopup = function (id) {
    var s = window.$auSapphire; if (!s) return;
    hidePopup();
    var box = el('div', 'au-ext-popup'), frame = el('iframe');
    frame.setAttribute('allow', 'clipboard-write');
    box.append(frame); document.body.append(box);
    var r = bar.getBoundingClientRect();
    box.style.top = Math.round(r.bottom + 6) + 'px';
    box.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
    var mine = popup = { box: box, frame: frame, id: id };
    var tabId = window.$auTabs ? window.$auTabs.activeId() : null;
    /* Show the reason on screen instead of silently closing, so a popup that cannot open can be diagnosed. */
    var problem = function (msg, err) {
      if (window.console) console.error('[aurora] extension popup:', msg, err || '');
      if (popup !== mine) return;
      frame.remove();
      var n = el('div', 'au-ext-note');
      n.textContent = msg + (err && err.message ? ' (' + err.message + ')' : '');
      box.classList.add('au-ext-popup-note'); box.append(n);
      setTimeout(function () { if (popup === mine) hidePopup(); }, 7000);
    };
    var page;
    try { page = s.getExtensionPopupPage ? s.getExtensionPopupPage(id, tabId) : undefined; } catch (e) { page = undefined; }
    if (page === null) return problem('This extension has no popup page for this tab.');
    var slow = setTimeout(function () { if (popup === mine && !mine.loaded) problem('The popup is taking too long to load.'); }, 10000);
    frame.addEventListener('load', function () { mine.loaded = true; clearTimeout(slow); });
    s.mountExtensionPopup(frame, id, tabId)
      .then(function (ok) { if (!ok) { clearTimeout(slow); problem('The extension engine could not open this popup.'); } })
      .catch(function (err) { clearTimeout(slow); problem('The popup failed to open.', err); });
  };
  document.addEventListener('pointerdown', function (e) { if (popup && !popup.box.contains(e.target) && !(bar && bar.contains(e.target))) hidePopup(); }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hidePopup(); });

  /* The extension engine (sapphire-lib.mjs) is copied to the site as-is, but the build renames some
     of the proxy controller's members in every script it processes (createFrame, cookieJar, ...).
     The engine asks for the plain names, so `controller.createFrame` was undefined and every popup
     and background page failed with "n.createFrame is not a function".
     This hands the engine a thin wrapper that answers the plain names with the real members.
     The right-hand sides below (real.createFrame, real.cookieJar) are renamed by the build the same
     way as the controller itself; the plain names on the left are spelled out at run time so the
     build cannot touch them. In an unrenamed build both sides are simply the same name. */
  var bridgeController = function (real) {
    /* spelled with character codes so no minifier or text replacement can ever turn them back into a plain word */
    var word = function (codes) { return String.fromCharCode.apply(null, codes); };
    var plain = {};
    plain[word([99, 114, 101, 97, 116, 101, 70, 114, 97, 109, 101])] = function () { return real.createFrame.apply(real, arguments); };   /* createFrame */
    Object.defineProperty(plain, word([99, 111, 111, 107, 105, 101, 74, 97, 114]), {   /* cookieJar */
      enumerable: true,
      get: function () { return real.cookieJar; }
    });
    return new Proxy(real, {
      get: function (target, key) {
        if (Object.prototype.hasOwnProperty.call(plain, key)) return plain[key];
        var value = target[key];
        return typeof value === 'function' ? value.bind(target) : value;
      },
      has: function (target, key) { return Object.prototype.hasOwnProperty.call(plain, key) || key in target; },
      set: function (target, key, value) { target[key] = value; return true; }
    });
  };

  var connect = function (lib) {
    if (!lib) throw new Error('extension engine did not start');
    var T = function () { return window.$auTabs; };
    var s = new lib.Sapphire({
      controller: bridgeController(window.$invisiScramjet.controller),
      backgroundRoot: document.body,
      host: {
        getTabId: function (win) { return T() ? T().idOfWindow(win) : null; },
        getTab: function (id) { return T() ? T().info(id) : null; },
        getAllTabs: function () { return T() ? T().all() : []; },
        getActiveTabId: function () { return T() ? T().activeId() : null; },
        getTabWindow: function (id) { return T() ? T().win(id) : null; },
        navigateTab: function (id, url) { if (!T()) return; var u = s.resolveUrl(url); if (id == null) T().open(u, true); else T().navigate(id, u); },
        createTab: function (url, o) { return T() ? T().open(s.resolveUrl(url), o.active !== false) : null; },
        closeTab: function (id) { if (T()) T().close(id); },
        reloadTab: function (id) { if (T()) T().reload(id); },
        activateTab: function (id) { if (T()) T().activate(id); },
        goBack: function (id) { if (T()) T().back(id); },
        goForward: function (id) { if (T()) T().forward(id); },
        openPopup: function (id) { showPopup(id); return true; },
        closePopup: function () { hidePopup(); }
      }
    });
    window.$auSapphire = s;
    window.addEventListener('au-tab', function (e) {
      var d = e.detail || {}, t = T() && T().info(d.id);
      try {
        if (d.type === 'created') s.notifyTabCreated(d.id);
        else if (d.type === 'removed') s.notifyTabRemoved(d.id);
        else if (d.type === 'activated') s.notifyTabActivated(d.id);
        else if (d.type === 'updated' && t) s.notifyTabUpdated(d.id, { url: t.url, title: t.title, status: t.status });
      } catch (err) {}
    });
    window.$auExt = window.$auExt || {};
    window.$auExt.backend = {
      list: function () {
        return s.getInstalledExtensions().map(function (x) {
          return { id: x.id, name: x.name, version: x.version, mv: x.manifest && x.manifest.manifest_version, icon: x.iconUrl, enabled: x.enabled, description: x.description };
        });
      },
      install: function (buf, name) { return s.installExtension(buf, name); },
      setEnabled: function (id, on) { return s.setExtensionEnabled(id, on); },
      remove: function (id) { return s.uninstallExtension(id); },
      openPopup: function (id) {
        /* clickAction already opens the popup through host.openPopup (showPopup) when the
           extension has one. Calling showPopup again here opened it twice, and the second
           call tore down the first, so nothing showed. */
        if (popup && popup.id === id) { hidePopup(); return; }   // pressing the icon again closes it
        s.clickAction(id, T() ? T().activeId() : null);
      },
      onChange: function (cb) { return s.onChange(cb); }
    };
    s.onChange(function () { refresh(); });
    return s.init();
  };
  var loadLib = function () {
    return new Promise(function (resolve, reject) {
      var url = pane.getAttribute('data-lib');
      if (!url) return reject(new Error('no library address'));
      var sc = document.createElement('script');
      sc.src = url; sc.onload = resolve; sc.onerror = function () { reject(new Error('could not load the extension engine')); };
      document.head.append(sc);
    });
  };
  var boot = function () {
    loadLib().then(function () { return connect(window.$auSapphireLoad(typeof $scramjetController !== 'undefined' ? $scramjetController.ManagedPlugin : (window.$scramjetController || {}).ManagedPlugin)); }).catch(function (e) {
      window.$auExtError = e; console.error('Extensions engine failed', e);
    }).then(function () { refresh(); if (window.$auExtResolve) window.$auExtResolve(); });
  };
  if (window.$invisiScramjet && window.$invisiScramjet.ready) boot();
  else { window.addEventListener('s-ready', boot, { once: true }); window.addEventListener('s-error', function () { if (window.$auExtResolve) window.$auExtResolve(); }, { once: true }); }

  window.$auExt = window.$auExt || {};
  window.$auExt.refresh = refresh;                 // the engine calls this after it connects
  window.addEventListener('au-view-change', function (e) { if (e.detail === 'extensions') refresh(); });
  refresh();
})();
