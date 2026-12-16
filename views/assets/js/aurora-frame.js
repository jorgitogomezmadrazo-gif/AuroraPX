/* Aurora tab panel on the browsing page. frame.js creates and closes the
   tabs; this adds the shortcut icons, the hide-panel button and the close
   animation on top of it. */
(function () {
  var side = document.getElementById('au-tabs');
  var list = document.getElementById('tab-list');
  var host = document.getElementById('tab-frames');
  var toggles = [document.getElementById('au-panel-toggle'), document.getElementById('au-panel-toggle2')].filter(Boolean);
  var fab = document.getElementById('au-tabs-fab');
  var scrim = document.getElementById('au-tabs-scrim');
  var count = document.getElementById('au-tabs-count');
  var newTab = document.getElementById('new-tab');
  var sc = document.getElementById('au-tabs-sc');
  if (!side || !list || !host) return;

  /* root-level state classes (see aurora-frame.css): one cheap class per state instead of :root:has() selectors */
  var rootEl = document.documentElement, rootRaf = 0;
  var syncRoot = function () {
    rootRaf = 0;
    var has = function (id, cls) { var e = document.getElementById(id); return !!(e && e.classList.contains(cls)); };
    rootEl.classList.toggle('au-rc', has('au-tabs', 'au-collapsed'));
    rootEl.classList.toggle('au-ro', has('au-tabs', 'au-open'));
    rootEl.classList.toggle('au-hn', has('au-home', 'au-on'));
    rootEl.classList.toggle('au-mo', has('au-music', 'au-on'));
  };
  var queueRoot = function () { if (!rootRaf) rootRaf = requestAnimationFrame(syncRoot); };
  ['au-tabs', 'au-home', 'au-music'].forEach(function (id) {
    var e = document.getElementById(id);
    if (e) new MutationObserver(queueRoot).observe(e, { attributes: true, attributeFilter: ['class'] });
  });
  syncRoot();

  var narrow = function () { return window.matchMedia('(max-width: 800px)').matches; };

  /* ---- hide / show the panel ---- */
  var KEY = 'au-tabs-hidden';
  var remember = function (v) { try { localStorage.setItem(KEY, v); } catch (e) {} };
  try { if (localStorage.getItem(KEY) === '1') side.classList.add('au-collapsed'); } catch (e) {}
  var sync = function () {
    var hidden = narrow() ? !side.classList.contains('au-open') : side.classList.contains('au-collapsed');
    var label = hidden ? 'Show tab panel' : 'Hide tab panel';
    toggles.forEach(function (t) {
      t.classList.toggle('au-on', hidden && t === toggles[0]);
      t.setAttribute('aria-pressed', String(hidden));
      t.title = label;
      t.setAttribute('aria-label', label);
    });
  };
  var flip = function () {
    if (narrow()) side.classList.toggle('au-open');
    else { side.classList.toggle('au-collapsed'); remember(side.classList.contains('au-collapsed') ? '1' : '0'); }
    sync();
  };
  toggles.forEach(function (t) { t.onclick = flip; });
  if (fab) fab.onclick = flip;
  if (scrim) scrim.onclick = function () { side.classList.remove('au-open'); sync(); };
  window.addEventListener('resize', sync);
  sync();

  /* ---- shortcut icons (the same ones as the Aurora home page) ---- */
  var DEFAULTS = [
    ['YouTube', 'https://www.youtube.com'], ['Discord', 'https://discord.com/app'], ['Google', 'https://www.google.com'],
    ['Spotify', 'https://open.spotify.com'], ['Instagram', 'https://www.instagram.com'], ['Reddit', 'https://www.reddit.com']
  ];
  var custom = [];
  try { custom = JSON.parse(localStorage.getItem('au-custom') || '[]'); } catch (e) {}
  var host_ = function (u) { try { return new URL(u).hostname; } catch (e) { return ''; } };
  var open = function (url) { window.dispatchEvent(new CustomEvent('au-open', { detail: url })); };
  var draw = function () {
    sc.textContent = '';
    DEFAULTS.map(function (d) { return { n: d[0], u: d[1] }; })
      .concat(custom.map(function (c) { return { n: c.n, u: c.u }; }))
      .forEach(function (t) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'au-sc'; b.title = t.n;
        var img = document.createElement('img');
        img.alt = ''; img.setAttribute('data-au-host', host_(t.u)); img.src = 'https://icons.duckduckgo.com/ip3/' + host_(t.u) + '.ico';
        img.onerror = function () { var f = document.createElement('span'); f.className = 'au-sc-fb'; f.textContent = t.n.charAt(0).toUpperCase(); img.replaceWith(f); };
        b.append(img);
        b.onclick = function () { open(t.u); if (narrow()) { side.classList.remove('au-open'); sync(); } };
        sc.append(b);
      });
    var add = document.createElement('button');
    add.type = 'button'; add.className = 'au-sc au-sc-add'; add.title = 'Add a shortcut'; add.textContent = '+';
    add.onclick = function () {
      var u = prompt('Site address (for example example.com):'); if (!u) return;
      if (!/^[a-z]+:\/\//i.test(u)) u = 'https://' + u;
      var n = prompt('Name:', host_(u).replace(/^www\./, '')) || host_(u);
      custom.push({ n: n, u: u });
      try { localStorage.setItem('au-custom', JSON.stringify(custom)); } catch (e) {}
      draw();
    };
    sc.append(add);
    try { if (window.auTheme && window.auTheme.outlineSync) window.auTheme.outlineSync(); } catch (e) {}
  };
  if (sc) draw();

  /* ---- navigation: the panel's arrows press the toolbar's buttons ---- */
  var press = function (from, to) {
    var f = document.getElementById(from), t = document.getElementById(to);
    if (f && t) f.onclick = function () { t.click(); };
  };
  press('au-nav-back', 'omnibar-back');
  press('au-nav-forward', 'omnibar-forward');
  press('au-nav-reload', 'omnibar-reload');
  var closeBtn = document.getElementById('au-close-tab');
  if (closeBtn) closeBtn.onclick = function () {
    var x = list.querySelector('.tab-chip-active .tab-chip-close');
    if (x) x.click();
  };
  var openWin = document.getElementById('au-open-win');
  if (openWin) openWin.onclick = function () { window.open(location.href, '_blank'); };

  /* ---- tab animations ---- */
  var pulse = function () {
    host.classList.remove('au-reveal');
    void host.offsetWidth;
    host.classList.add('au-reveal');
    setTimeout(function () { host.classList.remove('au-reveal'); }, 520);
  };
  var bypass = false;
  // When the loading screen goes away the page sharpens in from a blur.
  (function () {
    var ld = document.querySelector('.loader');
    if (!ld || !window.MutationObserver) return;
    var was = ld.classList.contains('loader-active');
    new MutationObserver(function () {
      var now = ld.classList.contains('loader-active');
      if (was && !now) pulse();
      was = now;
    }).observe(ld, { attributes: true, attributeFilter: ['class'] });
  })();

  /* ---- Home tab: the Aurora home screen shown inside this same page ---- */
  var home = document.getElementById('au-home');
  var gamesPane = document.getElementById('au-games');
  var musicPane = document.getElementById('au-music');
  var mangaPane = document.getElementById('au-manga');
  var extPane = document.getElementById('au-ext');
  var chatPane = document.getElementById('au-chat');
  var acctPane = document.getElementById('au-acct');
  var homeRow = document.getElementById('au-home-tab');
  var homeWrap = document.getElementById('au-home-wrap');
  var homeX = document.getElementById('au-home-x');
  var tbHome = document.getElementById('au-tb-home');
  var view = 'home';
  // view is 'home' (Aurora home), 'games' (aurora://games) or 'site' (a tab)
  var setView = function (v) {
    if (!home) return;
    var changed = v !== view;
    view = v;
    home.classList.toggle('au-on', v === 'home');
    if (gamesPane) gamesPane.classList.toggle('au-on', v === 'games');
    if (musicPane) musicPane.classList.toggle('au-on', v === 'music');
    if (mangaPane) mangaPane.classList.toggle('au-on', v === 'manga');
    if (extPane) extPane.classList.toggle('au-on', v === 'extensions');
    if (chatPane) chatPane.classList.toggle('au-on', v === 'chat');
    if (acctPane) acctPane.classList.toggle('au-on', v === 'account');
    side.classList.toggle('au-home-mode', v !== 'site');
    document.documentElement.classList.toggle('au-vs', v === 'site'); /* floating windows: only the site view shows the full-size tab */
    if (homeRow) homeRow.classList.toggle('au-active', v === 'home');
    if (v === 'home' && homeWrap) homeWrap.classList.remove('au-home-gone');
    var gb = document.querySelector('#au-dock [data-go="view:games"]');
    if (gb) gb.classList.toggle('au-active', v === 'games');
    var mub = document.querySelector('#au-dock [data-go="view:music"]');
    if (mub) mub.classList.toggle('au-active', v === 'music');
    var mb = document.querySelector('#au-dock [data-go="view:manga"]');
    if (mb) mb.classList.toggle('au-active', v === 'manga');
    var cb = document.querySelector('#au-dock [data-go="view:chat"]');
    if (cb) cb.classList.toggle('au-active', v === 'chat');
    var eb = document.querySelector('#au-dock [data-go="view:extensions"]');
    if (eb) eb.classList.toggle('au-active', v === 'extensions');
    if (v === 'home') document.title = 'Aurora';
    if (v === 'games') document.title = 'Games';
    if (v === 'music') document.title = 'Music';
    if (v === 'manga') document.title = 'Aurora Manga';
    if (v === 'extensions') document.title = 'Extensions';
    if (v === 'chat') document.title = 'Aurora Chat';
    if (v === 'account') document.title = 'Account';
    if (changed || v === 'games' || v === 'music' || v === 'manga' || v === 'extensions' || v === 'chat' || v === 'account') window.dispatchEvent(new CustomEvent('au-view-change', { detail: v }));
  };
  var setHome = function (on) { setView(on ? 'home' : 'site'); };
  var goHome = function () {
    setHome(true);
    if (narrow()) { side.classList.remove('au-open'); sync(); }
  };
  // The cat wakes up the second you press it, then you land on Home.
  var wake = function (btn) {
    btn.classList.add('au-woke');
    setTimeout(goHome, 380);
    setTimeout(function () { btn.classList.remove('au-woke'); }, 1100);
  };
  if (homeRow) homeRow.onclick = function () { wake(homeRow); };
  window.addEventListener('au-go-home', goHome);
  window.addEventListener('au-close-panel', function () { if (narrow()) { side.classList.remove('au-open'); sync(); } });
  if (tbHome) tbHome.onclick = function () { wake(tbHome); };
  // Home can be closed like any other tab. With site tabs open it folds away and you land on the open site;
  // with nothing else open a fresh Home takes its place. Home, the toolbar home button or "+ New Tab" bring it back.
  if (homeX && homeWrap) homeX.onclick = function (e) {
    e.stopPropagation(); e.preventDefault();
    if (homeWrap.classList.contains('au-closing')) return;
    var sites = list.querySelectorAll('.tab-chip:not([hidden])').length;
    homeWrap.classList.add('au-closing');
    setTimeout(function () {
      homeWrap.classList.remove('au-closing');
      if (sites && window.$auReady) {
        homeWrap.classList.add('au-home-gone');
        if (view === 'home') setHome(false);
      } else {
        homeWrap.classList.add('au-fresh');
        setTimeout(function () { homeWrap.classList.remove('au-fresh'); }, 320);
        setHome(true);
      }
    }, 280);
  };
  // While the browser engine is still loading, stay on Home and say so (the click is kept and runs when ready).
  var toast = function (msg) {
    var t = document.getElementById('au-toast');
    if (!t) { t = document.createElement('div'); t.id = 'au-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('au-show');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('au-show'); }, 2600);
  };
  window.addEventListener('au-open', function () {
    if (window.$auReady) setHome(false);
    else toast('Still loading… your page will open in a moment.');
  });
  window.addEventListener('au-site-shown', function () { setHome(false); });
  // aurora://games, aurora://movies, aurora://home (from the address bar or the buttons)
  window.addEventListener('au-view', function (e) {
    var v = e.detail;
    if (v === 'games') setView('games');
    else if (v === 'music') setView('music');
    else if (v === 'manga') setView('manga');
    else if (v === 'extensions') setView('extensions');
    else if (v === 'chat') setView('chat');
    else if (v === 'account') setView('account');
    else if (v === 'home') setView('home');
    else if (v === 'movies') { if (window.$auReady) setView('site'); else toast('Still loading… Movies will open in a moment.'); }
    if (narrow()) { side.classList.remove('au-open'); sync(); }
  });
  window.addEventListener('au-started', function (e) { setHome(!(e.detail && e.detail.site)); });
  setHome(!window.$auSite);
  if (/^#?\/?games$/i.test(location.hash)) setView('games');
  if (/^#?\/?music$/i.test(location.hash)) setView('music');
  if (/^#?\/?manga$/i.test(location.hash)) setView('manga');
  if (/^#?\/?chat$/i.test(location.hash)) setView('chat');
  if (/^#?\/?account$/i.test(location.hash)) setView('account');

  // "+ New Tab" opens the Home tab with the search bar ready.
  side.addEventListener('click', function (e) {
    var nt = e.target.closest('#new-tab');
    if (!nt) return;
    e.stopPropagation();
    e.preventDefault();
    goHome();
    if (!narrow()) { var i = document.getElementById('au-search-input'); if (i) setTimeout(function () { i.focus(); }, 60); }
  }, true);

  // Closing: the row folds away and the page blurs out, then frame.js closes the tab.
  list.addEventListener('click', function (e) {
    var btn = e.target.closest('.tab-chip-close');
    if (!btn || bypass) return;
    var chip = btn.closest('.tab-chip');
    if (!chip || chip.classList.contains('au-closing')) return;
    e.stopPropagation();
    e.preventDefault();
    var wasActive = chip.classList.contains('tab-chip-active');
    chip.classList.add('au-closing');
    if (wasActive) host.classList.add('au-fade-out');
    setTimeout(function () {
      bypass = true;
      btn.click();
      bypass = false;
      host.classList.remove('au-fade-out');
      goHome();
    }, 280);
  }, true);

  // Switching: the new page sharpens in.
  list.addEventListener('click', function (e) {
    var open_ = e.target.closest('.tab-chip-open');
    if (!open_ || bypass) return;
    var chip = open_.closest('.tab-chip');
    setHome(false);
    if (chip && !chip.classList.contains('tab-chip-active')) pulse();
    if (narrow()) { side.classList.remove('au-open'); sync(); }
  }, true);

  /* ---- split view: press the split button, then click a second tab ---- */
  var splitBtn = document.getElementById('au-split');
  var hint = document.getElementById('au-split-hint');
  var picking = false, splitOn = false;
  var paintSplit = function () {
    if (!splitBtn) return;
    splitBtn.classList.toggle('au-on', splitOn);
    splitBtn.classList.toggle('au-pick', picking);
    splitBtn.setAttribute('aria-pressed', String(splitOn || picking));
    splitBtn.title = splitOn ? 'Close split view' : 'Split view';
    side.classList.toggle('au-picking', picking);
    if (hint) hint.hidden = !picking;
  };
  var stopPick = function () { picking = false; paintSplit(); };
  if (splitBtn) splitBtn.onclick = function () {
    if (splitOn) { window.dispatchEvent(new CustomEvent('au-split-off')); return; }
    if (picking) { stopPick(); return; }
    if (home && home.classList.contains('au-on')) return;
    picking = true; paintSplit();
    if (narrow()) { side.classList.add('au-open'); sync(); }
  };
  window.addEventListener('au-split-state', function (e) { splitOn = Boolean(e.detail && e.detail.on); picking = false; paintSplit(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && picking) stopPick(); });
  list.addEventListener('click', function (e) {
    if (!picking) return;
    var chip = e.target.closest('.tab-chip');
    if (!chip) return;
    e.stopPropagation(); e.preventDefault();
    if (chip.classList.contains('tab-chip-active')) { stopPick(); return; }
    window.dispatchEvent(new CustomEvent('au-split-pick', { detail: chip }));
    stopPick();
    if (narrow()) { side.classList.remove('au-open'); sync(); }
  }, true);

  var update = function () { if (count) count.textContent = String(list.children.length || 1); };
  new MutationObserver(update).observe(list, { childList: true });
  update();

  /* ---- bottom button grid ---- */
  var dock = document.getElementById('au-dock');
  var dockToggle = document.getElementById('au-dock-toggle');
  if (dockToggle) dockToggle.onclick = function () {
    var on = dock.classList.toggle('au-dock-open');
    dockToggle.querySelector('.au-dock-label').textContent = on ? 'Collapse' : 'Expand';
    dockToggle.classList.toggle('au-up', on);
    try { localStorage.setItem('au-dock-open', on ? '1' : '0'); } catch (e) {}
  };
  try { if (localStorage.getItem('au-dock-open') === '1' && dockToggle) dockToggle.click(); } catch (e) {}
  if (dock) dock.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-go]');
    if (!b) return;
    var go = b.getAttribute('data-go');
    if (go.indexOf('view:') === 0) window.dispatchEvent(new CustomEvent('au-view', { detail: go.slice(5) }));
    else if (go.indexOf('url:') === 0) window.dispatchEvent(new CustomEvent('au-open', { detail: go.slice(4) }));
    else if (go === 'blox') window.open(b.getAttribute('data-href') || '/blox/', '_blank');
    else if (go === 'apps') window.open(document.querySelector('.au-foot a') ? document.querySelector('.au-foot a').href : '/apps', '_blank');
    else if (go === 'mirrors') { var m = document.getElementById('mirror-links-menu'); if (m && m.showPopover) m.showPopover(); }
    else if (go === 'settings') { if (window.auOpenSettings) window.auOpenSettings(); }
    if (narrow() && go !== 'settings') { side.classList.remove('au-open'); sync(); }
  });
})();

/* Rail extras: the star opens the launcher, and the rail names the device you are on and shows the time. */
(function () {
  var star = document.getElementById('au-star-btn');
  if (star) star.addEventListener('click', function () { window.dispatchEvent(new CustomEvent('au-launcher')); });

  var ua = navigator.userAgent || '', uad = navigator.userAgentData || null;
  var coarse = false; try { coarse = matchMedia('(pointer:coarse)').matches; } catch (e) {}
  var label = 'Desktop';
  if (/iPhone|iPod/.test(ua)) label = 'iPhone';
  else if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) label = 'iPad';
  else if (/Android/.test(ua)) label = /Mobile/.test(ua) ? 'Android phone' : 'Android tablet';
  else if (/CrOS/.test(ua)) label = 'Chromebook';
  else if (/Windows/.test(ua)) label = 'Windows PC';
  else if (/Mac/.test(ua)) label = 'Mac';
  else if (/Linux|X11/.test(ua)) label = 'Linux PC';
  else if (coarse) label = 'Mobile';
  var el = document.getElementById('au-rail-label');
  var setLabel = function (t) { if (el) { el.textContent = t; el.title = t; } };
  setLabel(label);
  /* the browser can say more (the phone model, Windows 11) when it is asked */
  if (uad && uad.getHighEntropyValues) {
    uad.getHighEntropyValues(['model', 'platformVersion']).then(function (h) {
      if (uad.platform === 'Android' && h.model) setLabel(h.model);
      else if (uad.platform === 'Windows' && h.platformVersion) setLabel(parseInt(h.platformVersion, 10) >= 13 ? 'Windows 11 PC' : 'Windows 10 PC');
    }).catch(function () {});
  }

  var hh = document.getElementById('au-rc-h'), mm = document.getElementById('au-rc-m'), ap = document.getElementById('au-rc-a');
  var tick = function () {
    var d = new Date(), h = d.getHours();
    if (hh) hh.textContent = String(h % 12 || 12).padStart(2, '0');
    if (mm) mm.textContent = String(d.getMinutes()).padStart(2, '0');
    if (ap) ap.textContent = h < 12 ? 'am' : 'pm';
  };
  tick(); setInterval(tick, 15000);
})();
