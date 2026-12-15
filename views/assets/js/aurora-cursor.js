/* Custom cursors (Settings > Appearance > Cursor).
 *
 * Each cursor set (Just Monika, Monika, Sayori, Natsuki, Yuri) is a group of small animated .webp pictures, one per cursor
 * state: arrow, link hand, text, busy, working, help, not allowed, crosshair, move and the four resize arrows. The picture
 * follows the mouse as a fixed <img> overlay (not a CSS cursor, because CSS cursors cannot animate and stop at 128 px), and
 * it switches picture by what the mouse is over, using the page's own `cursor` style, so links get the hand, text boxes the
 * text cursor, and so on.
 *   - the list of sets, files and hotspots comes from <meta name="au-cursor" data-sets='...'> (built from src/client/cursors.ts)
 *   - the real cursor is hidden ONLY after the arrow picture has loaded, so a broken image never leaves you with no cursor
 *   - a state a set does not have falls back to its arrow (resize arrows fall back to its move picture first)
 *   - over a proxied site the page never sees the mouse, so it listens inside each same-origin
 *     iframe and hides the real cursor there too (re-checked every 1.2 s)
 *   - clicking squishes the cursor a little; touch screens and "no hover" devices are left alone
 * Settings (localStorage): au-cursor = a set id (nothing saved = normal cursor), au-cursor-size = s | l (medium is the default).
 * It listens for the 'au-cursor' window event (sent by the Settings buttons) and for the storage event.
 * Everything is found by data-* attributes only, because the build renames classes and ids.
 */
(function () {
  'use strict';
  if (window.__auCursor) return;
  window.__auCursor = true;

  var SIZES = { s: 32, m: 48, l: 72 };   /* picture size in px (the pictures are square) */
  var HIDE_CSS = 'html[data-au-cursor-on],html[data-au-cursor-on] *{cursor:none !important}';
  var ON = 'data-au-cursor-on';
  /* what a CSS `cursor` value turns into */
  var MAP = {
    pointer: 'pointer', text: 'text', 'vertical-text': 'text', help: 'help', wait: 'wait', progress: 'progress',
    'not-allowed': 'notallowed', 'no-drop': 'notallowed', crosshair: 'crosshair',
    move: 'move', 'all-scroll': 'move', grab: 'move', grabbing: 'move', cell: 'crosshair',
    'ew-resize': 'ew', 'col-resize': 'ew', 'e-resize': 'ew', 'w-resize': 'ew',
    'ns-resize': 'ns', 'row-resize': 'ns', 'n-resize': 'ns', 's-resize': 'ns',
    'nwse-resize': 'nwse', 'nw-resize': 'nwse', 'se-resize': 'nwse',
    'nesw-resize': 'nesw', 'ne-resize': 'nesw', 'sw-resize': 'nesw',
    alias: 'pointer', copy: 'pointer', 'context-menu': 'default', 'zoom-in': 'pointer', 'zoom-out': 'pointer'
  };
  var RESIZE = { ew: 1, ns: 1, nwse: 1, nesw: 1 };
  var EDIT = 'input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]):not([type=image]):not([type=reset]),textarea,[contenteditable=""],[contenteditable="true"]';

  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function canHover() { try { return !window.matchMedia || window.matchMedia('(hover: hover) and (pointer: fine)').matches; } catch (e) { return true; } }

  var sets = null;
  function load() {
    if (sets) return sets;
    sets = {};
    try {
      var m = document.querySelector('meta[data-au-cursor]');
      var data = m && JSON.parse(m.getAttribute('data-sets') || '[]');
      for (var i = 0; data && i < data.length; i++) sets[data[i].id] = data[i];
    } catch (e) { /* no meta: no cursors */ }
    return sets;
  }

  var root = document.documentElement;
  var img = null, set = null, ok = false, state = 'default', loaded = {};
  var x = -200, y = -200, down = false, inside = true, hidden = false, lastTarget = null;
  var docs = [], hookTimer = 0, bound = false;

  /* ---------- overlay picture ---------- */
  function make() {
    if (img) return img;
    img = document.createElement('img');
    img.setAttribute('data-au-cursor-img', '1');
    img.alt = ''; img.draggable = false;
    img.setAttribute('aria-hidden', 'true');
    img.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;user-select:none;' +
      'max-width:none;margin:0;padding:0;border:0;opacity:0;will-change:transform;transform:translate3d(-200px,-200px,0)';
    (document.body || root).appendChild(img);
    return img;
  }
  function entry(st) {
    var s = set && set.states;
    if (!s) return null;
    if (s[st]) return s[st];
    if (RESIZE[st] && s.move) return s.move;
    return s.default || null;
  }
  function visible() { if (img) img.style.opacity = ok && inside && !hidden ? '1' : '0'; }
  /* one update per frame (not one per mouse event), and the picture size is remembered instead of measured (measuring forces a layout) */
  var raf = 0, pxSize = SIZES.m;
  function place() { if (!raf) raf = requestAnimationFrame(doPlace); }
  function doPlace() {
    raf = 0;
    if (!img || !set) return;
    var e = entry(state); if (!e) return;
    var px = pxSize;
    img.style.transformOrigin = (e.x * 100) + '% ' + (e.y * 100) + '%';
    img.style.transform = 'translate3d(' + Math.round(x - e.x * px) + 'px,' + Math.round(y - e.y * px) + 'px,0)' + (down ? ' scale(.86)' : '');
    visible();
  }
  function show(st) {
    var e = entry(st);
    if (!e || !img) return;
    state = st;
    if (img.getAttribute('data-st') !== e.url) { img.setAttribute('data-st', e.url); img.src = e.url; }
    place();
  }

  /* hide / restore the real cursor on this page and in the same-origin frames */
  function styleEl(doc) {
    try {
      if (!doc.getElementById('au-cursor-css')) {
        var s = doc.createElement('style'); s.id = 'au-cursor-css'; s.textContent = HIDE_CSS;
        (doc.head || doc.documentElement).appendChild(s);
      }
    } catch (e) {}
  }
  function hideReal(on) {
    var all = [document].concat(docs);
    for (var i = 0; i < all.length; i++) {
      try {
        var r = all[i].documentElement; if (!r) continue;
        if (on) { styleEl(all[i]); r.setAttribute(ON, '1'); } else r.removeAttribute(ON);
      } catch (e) {}
    }
  }

  /* what is the mouse over? Read the page's own cursor style with the hiding rule switched off for an instant
     (no repaint can happen in between, so nothing flickers). */
  function kind(t) {
    if (!t || t.nodeType !== 1) return 'default';
    var r = t.ownerDocument && t.ownerDocument.documentElement, was = r && r.hasAttribute(ON), css = '';
    try {
      if (was) r.removeAttribute(ON);
      css = (t.ownerDocument.defaultView || window).getComputedStyle(t).cursor || '';
    } catch (e) {} finally { if (was) r.setAttribute(ON, '1'); }
    var v = css.split(',').pop().trim().toLowerCase();
    if (v === 'none') return 'none';
    if (MAP[v]) return MAP[v];
    if (v === 'auto' || !v) {
      if (t.closest && t.closest(EDIT)) return 'text';
      /* like the browser: plain selectable text gets the text cursor */
      try {
        var cs = (t.ownerDocument.defaultView || window).getComputedStyle(t);
        if (cs.userSelect !== 'none' && cs.webkitUserSelect !== 'none') {
          for (var n = t.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.nodeValue)) return 'text';
        }
      } catch (e) {}
    }
    return 'default';
  }
  var kinds = (typeof WeakMap === 'function') ? new WeakMap() : null, kindClock = 0;
  function cachedKind(t) {
    var now = Date.now();
    if (!kinds || !t || t.nodeType !== 1) return kind(t);
    if (now - kindClock > 4000) { kinds = new WeakMap(); kindClock = now; }   /* page styles can change: forget now and then */
    var k = kinds.get(t);
    if (k === undefined) { k = kind(t); kinds.set(t, k); }
    return k;
  }
  function over(t) {
    if (t === lastTarget) return;
    lastTarget = t;
    var k = cachedKind(t);
    hidden = k === 'none';
    if (!hidden) show(k); else visible();
  }

  /* ---------- input ---------- */
  function onMove(px, py, target) { x = px; y = py; inside = true; over(target); place(); }
  function onMouseMove(e) { onMove(e.clientX, e.clientY, e.target); }
  function onDown() { down = true; place(); }
  function onUp() { down = false; place(); }
  function onLeave(e) { if (!e.relatedTarget) { inside = false; visible(); } }

  function hook() {
    var fr = document.querySelectorAll('iframe');
    for (var i = 0; i < fr.length; i++) {
      var f = fr[i], w = null;
      try { w = f.contentWindow; if (!w || !w.document || w.__auCur) continue; w.__auCur = 1; } catch (e) { continue; }
      (function (f, w) {
        try {
          docs.push(w.document);
          if (ok) { styleEl(w.document); w.document.documentElement.setAttribute(ON, '1'); }
          w.addEventListener('mousemove', function (e) {
            var r = f.getBoundingClientRect();
            var sx = r.width / (f.clientWidth || r.width || 1), sy = r.height / (f.clientHeight || r.height || 1);
            onMove(r.left + e.clientX * sx, r.top + e.clientY * sy, e.target);
          }, true);
          w.addEventListener('mousedown', onDown, true);
          w.addEventListener('mouseup', onUp, true);
          w.addEventListener('mouseleave', function () { inside = false; visible(); });
        } catch (e) { /* cross-origin or sandboxed: nothing to do */ }
      })(f, w);
    }
    /* forget frames that were closed or navigated away */
    docs = docs.filter(function (d) { try { return !!d.documentElement && !!d.defaultView; } catch (e) { return false; } });
  }
  function bind() {
    if (bound) return; bound = true;
    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('mouseup', onUp, true);
    window.addEventListener('blur', onUp);
    root.addEventListener('mouseleave', onLeave);
    hook(); hookTimer = setInterval(hook, 1200);
  }
  function unbind() {
    if (!bound) return; bound = false;
    document.removeEventListener('mousemove', onMouseMove, true);
    document.removeEventListener('mousedown', onDown, true);
    document.removeEventListener('mouseup', onUp, true);
    window.removeEventListener('blur', onUp);
    root.removeEventListener('mouseleave', onLeave);
    clearInterval(hookTimer);
  }

  /* ---------- apply the saved choice ---------- */
  function apply() {
    var s = load()[ls('au-cursor')];
    if (!s || !s.states || !s.states.default || !canHover()) {
      set = null; ok = false; hidden = false; lastTarget = null;
      hideReal(false); unbind();
      if (img) { img.style.opacity = '0'; img.removeAttribute('src'); img.removeAttribute('data-st'); }
      root.removeAttribute('data-au-cursor');
      return;
    }
    var el = make();
    var px = SIZES[ls('au-cursor-size')] || SIZES.m;
    el.style.width = px + 'px'; el.style.height = px + 'px'; pxSize = px;
    root.setAttribute('data-au-cursor', s.id);
    if (set !== s) {
      set = s; ok = false; lastTarget = null; state = 'default';
      hideReal(false);
      /* get every picture of the set ready, so switching never flashes; the real cursor goes away when the arrow is in */
      var order = ['default'].concat(Object.keys(s.states).filter(function (k) { return k !== 'default'; }));
      order.forEach(function (k) {
        var pre = new Image();
        if (k === 'default') {
          pre.onload = function () { if (set !== s) return; ok = true; show('default'); hideReal(true); };
          pre.onerror = function () { if (set !== s) return; ok = false; hideReal(false); visible(); };
        }
        pre.src = s.states[k].url;
      });
      bind();
    }
    bind(); place();
  }

  window.addEventListener('au-cursor', apply);
  window.addEventListener('storage', function (e) { if (!e.key || e.key.indexOf('au-cursor') === 0) apply(); });

  function start() { apply(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
