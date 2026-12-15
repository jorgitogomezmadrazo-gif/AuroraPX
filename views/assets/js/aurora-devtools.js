/* Aurora developer tools: a DevTools-style panel (Eruda: Console, Elements, Network, Resources, Sources, Info)
 * opened inside the website you are viewing. Opened from the launcher ("Developer tools"), which fires `au-devtools`.
 * Eruda is loaded from the jsDelivr CDN the first time it is needed (it is not bundled, so no new npm package). */
(function () {
  'use strict';
  var SRC = 'https://cdn.jsdelivr.net/npm/eruda';
  var toastEl, toastT;
  function say(m) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.setAttribute('role', 'status');
      toastEl.style.cssText = 'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:2147483000;max-width:88vw;padding:10px 16px;border-radius:999px;background:rgba(20,22,32,.92);color:#fff;font:600 13px/1.3 system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.4);transition:opacity .25s;opacity:0;pointer-events:none;text-align:center';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = m; toastEl.style.opacity = '1';
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.style.opacity = '0'; }, 3200);
  }
  function siteWindow() {
    try {
      var t = window.$auTabs; if (!t) return null;
      var id = t.activeId(); if (id == null) return null;
      var w = t.win(id); if (!w || !w.document || !w.document.documentElement) return null;
      var info = t.info(id); if (info && !info.url) return null;   /* a blank or Home tab has no page to inspect */
      return w;
    } catch (e) { return null; }
  }
  var loading = false;
  function open(w) {
    try {
      if (!w.eruda._isInit) w.eruda.init({ defaults: { displaySize: 55, transparency: 0.95, theme: 'Dark' } });
      w.eruda.show(); w.__auDev = 1;
    } catch (e) { say('Developer tools could not start on this page'); }
  }
  function toggle() {
    var w = siteWindow();
    if (!w) { say('Open a website first, then the developer tools can inspect it'); return; }
    if (w.__auDev && w.eruda) { try { w.eruda.destroy(); } catch (e) {} w.__auDev = 0; return; }
    if (w.eruda) { open(w); return; }
    if (loading) return;
    loading = true; say('Loading developer tools…');
    var d = w.document, s = d.createElement('script'), done = false, timer;
    var finish = function (ok) {
      if (done) return; done = true; loading = false; clearTimeout(timer);
      if (ok && w.eruda) open(w); else say('Developer tools could not load on this page. Some sites block extra scripts.');
    };
    s.src = SRC;
    s.onload = function () { finish(true); };
    s.onerror = function () { finish(false); };
    timer = setTimeout(function () { finish(!!w.eruda); }, 12000);
    try { (d.head || d.documentElement).appendChild(s); } catch (e) { finish(false); }
  }
  window.addEventListener('au-devtools', toggle);
  window.auToggleDevtools = toggle;
})();
