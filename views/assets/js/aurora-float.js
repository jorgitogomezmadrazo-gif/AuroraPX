/* Floating windows: any tab can sit in a small window on top of Aurora (like Samsung's pop-up view).
   frame.js keeps the tab and its frame ($auTabs.openFloat / floatTab / frameEl); this file draws the window around it.
   Drag the handle to move, tap it for the buttons (more, minimise, open in full, close), pull a corner to resize.
   Minimise turns the window into a bubble: tap to bring it back, drag it to the Close pill to shut it.
   The tab frames sit in a closed shadow root inside #tab-frames, so the window's own parts (title strip, buttons, bubble)
   are drawn in #au-fw-layer, a sibling laid over the same area; the frame's styles are in tab-frames.css. */
(function () {
  var host = document.getElementById('tab-frames');
  if (!host) return;
  var layer = document.createElement('div');
  layer.id = 'au-fw-layer'; layer.hidden = true;
  document.body.appendChild(layer);
  var root = document.documentElement;
  var HB = 24, MINW = 240, MINH = 220, BUB = 54;
  var wins = {}, zTop = 100, openCount = 0, pickEl = null;
  var T = function () { return window.$auTabs; };

  var ICON = {
    more: '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="5" cy="12" r="1.9" fill="currentColor"/><circle cx="12" cy="12" r="1.9" fill="currentColor"/><circle cx="19" cy="12" r="1.9" fill="currentColor"/></svg>',
    min: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 12h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>',
    max: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>',
    reload: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    fade: '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>',
    pop: '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="3.5" y="5" width="17" height="14" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="11" y="11" width="7.5" height="5.5" rx="1.4" fill="currentColor"/></svg>'
  };

  var el = function (tag, cls, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
  var btn = function (parent, icon, title, fn) {
    var b = el('button', '', parent); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = icon;
    b.addEventListener('click', function (e) { e.stopPropagation(); fn(e); });
    return b;
  };
  var size = function () {
    var r = host.getBoundingClientRect(), s = layer.style;
    s.left = r.left + 'px'; s.top = r.top + 'px'; s.width = r.width + 'px'; s.height = r.height + 'px';
    return { w: r.width, h: r.height };
  };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var hostOf = function (u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  var memo = function () { try { return JSON.parse(localStorage.getItem('au-fw') || '{}'); } catch (e) { return {}; } };
  var remember = function (w) { try { localStorage.setItem('au-fw', JSON.stringify({ w: Math.round(w.w), h: Math.round(w.h) })); } catch (e) {} };

  /* a drag that is also a tap when it barely moves */
  function dragger(target, start, move, end) {
    target.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      var sx = e.clientX, sy = e.clientY, moved = false, st = start(e);
      try { target.setPointerCapture(e.pointerId); } catch (x) {}
      var mv = function (ev) {
        var dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moved && Math.abs(dx) + Math.abs(dy) > 5) moved = true;
        if (moved) move(dx, dy, ev, st);
      };
      var up = function (ev) {
        target.removeEventListener('pointermove', mv); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up);
        try { target.releasePointerCapture(e.pointerId); } catch (x) {}
        end(moved, ev, st);
      };
      target.addEventListener('pointermove', mv); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up);
      e.preventDefault();
    });
  }

  function place(w) {
    var c = w.chrome.style, f = w.ifr.style;
    c.left = f.left = w.x + 'px';
    c.top = w.y + 'px'; f.top = (w.y + HB) + 'px';
    c.width = f.width = w.w + 'px';
    c.height = w.h + 'px'; f.height = (w.h - HB) + 'px';
  }
  function zed(w) { w.ifr.style.zIndex = w.z; w.chrome.style.zIndex = w.z; }
  function raise(w) { if (w.z === zTop) return; zTop += 1; w.z = zTop; zed(w); }
  function paintOn() {
    var n = Object.keys(wins).length;
    root.classList.toggle('au-fwon', n > 0);
    layer.hidden = n === 0;
    sync();
  }
  /* with a window open, the full-size tabs show only on the site view (the layer sits above Home and the other pages) */
  function sync() {
    host.classList.toggle('au-fwhide', Object.keys(wins).length > 0 && !root.classList.contains('au-vs'));
  }

  function bar(w, on) {
    clearTimeout(w.timer);
    w.bar.classList.toggle('au-on', on);
    if (!on) w.bar2.classList.remove('au-on');
    else w.timer = setTimeout(function () { bar(w, false); }, 4200);
  }
  function keep(w) { if (w.bar.classList.contains('au-on')) bar(w, true); }

  function setLook(w) {
    var o = [1, 0.85, 0.65][w.op];
    w.ifr.style.opacity = o === 1 ? '' : String(o);
    w.handle.style.opacity = o === 1 ? '' : String(o);
  }

  function icon(w) {
    var h = hostOf((T().all().filter(function (t) { return t.id === w.id; })[0] || {}).url || '');
    w.bubble.textContent = '';
    var i = el('img', '', w.bubble); i.alt = ''; i.draggable = false;
    i.src = 'https://icons.duckduckgo.com/ip3/' + h + '.ico';
    i.onerror = function () { w.bubble.textContent = (h || '?').charAt(0).toUpperCase(); };
    w.bubble.title = h || 'Floating window';
  }

  function minimise(w) {
    if (w.min) return;
    var s = size();
    if (w.bx == null) { w.bx = s.w - BUB - 10; w.by = clamp(s.h * 0.45 + openCount * 8, 10, s.h - BUB - 10); }
    w.min = true; bar(w, false); icon(w);
    var cx = w.bx + BUB / 2, cy = w.by + BUB / 2;
    w.chrome.style.transformOrigin = (cx - w.x) + 'px ' + (cy - w.y) + 'px';
    w.ifr.style.transformOrigin = (cx - w.x) + 'px ' + (cy - w.y - HB) + 'px';
    w.chrome.classList.add('au-fw-min'); w.ifr.classList.add('au-fw-min');
    w.bubble.style.left = w.bx + 'px'; w.bubble.style.top = w.by + 'px';
    w.bubble.hidden = false; void w.bubble.offsetWidth; w.bubble.classList.add('au-on');
  }
  function restore(w) {
    if (!w.min) return;
    w.min = false;
    w.bubble.classList.remove('au-on'); w.bubble.hidden = true;
    w.chrome.classList.remove('au-fw-min'); w.ifr.classList.remove('au-fw-min');
    raise(w);
  }

  var zone = null;
  function zoneEl() {
    if (zone) return zone;
    zone = el('div', 'au-fw-zone', layer); zone.hidden = true;
    zone.innerHTML = '<span>' + ICON.x + '</span><b>Close</b>';
    return zone;
  }
  var overZone = function (cx, cy) {
    var r = zoneEl().getBoundingClientRect(), pad = 26;
    return cx > r.left - pad && cx < r.right + pad && cy > r.top - pad && cy < r.bottom + pad;
  };

  function close(w) { try { T().close(w.id); } catch (e) {} destroy(w.id); }
  function destroy(id) {
    var w = wins[id]; if (!w) { sync(); return; }
    delete wins[id]; clearTimeout(w.timer);
    [w.chrome, w.bubble].forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
    var f = w.ifr;
    if (f && f.isConnected) ['left', 'top', 'width', 'height', 'z-index', 'opacity', 'transform', 'transform-origin'].forEach(function (p) { f.style.removeProperty(p); });
    if (f) f.classList.remove('au-fw-min');
    paintOn();
  }

  var pend = {};
  /* where a new window goes by default (relative to the frame area) */
  function defaultGeo() {
    var s = size(), m = memo();
    var ww = clamp(m.w || 420, MINW, Math.max(MINW, s.w - 28)), hh = clamp(m.h || Math.round(s.h * 0.72), MINH, Math.max(MINH, s.h - 16));
    var off = (Object.keys(wins).length % 5) * 26;
    return { w: ww, h: hh, x: clamp(Math.round((s.w - ww) / 2) + (s.w > 600 ? off : (off % 2 ? 6 : -6)), 4, Math.max(4, s.w - ww - 4)), y: clamp(14 + off, 0, Math.max(0, s.h - hh)) };
  }
  var building = null;
  function build(id) {
    try { build0(id); } catch (err) {
      if (building) [building.chrome, building.bubble].forEach(function (e) { if (e && e.parentNode) e.parentNode.removeChild(e); });
      if (wins[id]) delete wins[id];
      var f = T() && T().frameEl(id); if (f) f.classList.remove('au-fwf');
      paintOn();
    }
    building = null;
  }
  function build0(id) {
    if (wins[id]) return;
    var f = T() && T().frameEl(id); if (!f) return;
    var g = pend[id] || defaultGeo(); delete pend[id];
    var w = { id: id, ifr: f, w: g.w, h: g.h, x: g.x, y: g.y, z: 0, op: 0, min: false, bx: null, by: null, timer: 0 };
    w.chrome = el('div', 'au-fw-chrome', layer);
    w.handle = el('div', 'au-fw-handle', w.chrome);
    w.bar = el('div', 'au-fw-bar', w.chrome);
    w.bar2 = el('div', 'au-fw-bar au-fw-bar2', w.chrome);
    w.bubble = el('div', 'au-fw-bubble', layer); w.bubble.hidden = true;
    building = w;
    ['tl', 'tr', 'bl', 'br'].forEach(function (c) {
      var g = el('div', 'au-fw-grip au-fw-' + c, w.chrome); g.setAttribute('data-c', c);
      dragger(g, function () { raise(w); return { x: w.x, y: w.y, w: w.w, h: w.h }; }, function (dx, dy, ev, st) {
        var sz = size(), nw = st.w, nh = st.h, nx = st.x, ny = st.y;
        if (c.charAt(1) === 'r') nw = clamp(st.w + dx, MINW, sz.w - st.x); else { nw = clamp(st.w - dx, MINW, st.x + st.w); nx = st.x + st.w - nw; }
        if (c.charAt(0) === 'b') nh = clamp(st.h + dy, MINH, sz.h - st.y); else { nh = clamp(st.h - dy, MINH, st.y + st.h); ny = st.y + st.h - nh; }
        w.x = nx; w.y = ny; w.w = nw; w.h = nh; place(w);
      }, function (moved) { if (moved) remember(w); });
    });
    /* top row: ⋯ minimise open-in-full close */
    btn(w.bar, ICON.more, 'More', function () { w.bar2.classList.toggle('au-on'); bar(w, true); });
    btn(w.bar, ICON.min, 'Minimise', function () { minimise(w); });
    btn(w.bar, ICON.max, 'Open in full', function () { try { T().activate(w.id); } catch (e) {} });
    btn(w.bar, ICON.x, 'Close', function () { close(w); }).className = 'au-fw-x';
    /* second row: reload, back, see-through */
    btn(w.bar2, ICON.reload, 'Reload', function () { T().reload(w.id); keep(w); });
    btn(w.bar2, ICON.back, 'Back', function () { T().back(w.id); keep(w); });
    btn(w.bar2, ICON.fade, 'See-through', function () { w.op = (w.op + 1) % 3; setLook(w); keep(w); });

    dragger(w.handle, function () { raise(w); return { x: w.x, y: w.y }; }, function (dx, dy, ev, st) {
      var sz = size();
      w.x = clamp(st.x + dx, 60 - w.w, sz.w - 60); w.y = clamp(st.y + dy, 0, sz.h - 40); place(w);
    }, function (moved) { if (!moved) bar(w, !w.bar.classList.contains('au-on')); else keep(w); });
    w.chrome.addEventListener('pointerdown', function () { raise(w); });

    dragger(w.bubble, function () { raise(w); zoneEl().hidden = false; return { x: w.bx, y: w.by }; }, function (dx, dy, ev, st) {
      var sz = size();
      w.bx = clamp(st.x + dx, 4, sz.w - BUB - 4); w.by = clamp(st.y + dy, 4, sz.h - BUB - 4);
      w.bubble.style.left = w.bx + 'px'; w.bubble.style.top = w.by + 'px';
      var r = w.bubble.getBoundingClientRect();
      zoneEl().classList.toggle('au-hot', overZone(r.left + r.width / 2, r.top + r.height / 2));
    }, function (moved) {
      var z = zoneEl(), r = w.bubble.getBoundingClientRect(), hot = moved && overZone(r.left + r.width / 2, r.top + r.height / 2);
      z.hidden = true; z.classList.remove('au-hot');
      if (hot) { close(w); return; }
      if (!moved) { restore(w); return; }
      var sz = size();
      w.bx = (w.bx + BUB / 2 < sz.w / 2) ? 8 : sz.w - BUB - 8; w.bubble.style.left = w.bx + 'px'; /* snap to the nearest edge */
    });

    wins[id] = w; w.z = (zTop += 3); zed(w); place(w); setLook(w);
    f.classList.add('au-fwf'); openCount++;
    f.style.transform = 'scale(0.92)'; f.style.opacity = '0'; w.chrome.classList.add('au-fw-min');
    w.chrome.style.transformOrigin = '50% 40%'; f.style.transformOrigin = '50% 40%';
    paintOn();
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      f.style.transform = ''; f.style.opacity = ''; w.chrome.classList.remove('au-fw-min');
      setLook(w); bar(w, true);
    }); });
  }

  window.addEventListener('au-fw-add', function (e) { build(e.detail); });
  window.addEventListener('au-fw-dock', function (e) { destroy(e.detail); });
  window.addEventListener('au-view-change', sync);
  window.addEventListener('au-tab', function (e) { if (e.detail && e.detail.type === 'removed') destroy(e.detail.id); });
  window.addEventListener('resize', function () {
    var s = size();
    Object.keys(wins).forEach(function (k) {
      var w = wins[k];
      w.w = clamp(w.w, MINW, Math.max(MINW, s.w)); w.h = clamp(w.h, MINH, Math.max(MINH, s.h));
      w.x = clamp(w.x, 60 - w.w, Math.max(0, s.w - 60)); w.y = clamp(w.y, 0, Math.max(0, s.h - 40)); place(w);
      if (w.min) { w.bx = clamp(w.bx, 4, s.w - BUB - 4); w.by = clamp(w.by, 4, s.h - BUB - 4); w.bubble.style.left = w.bx + 'px'; w.bubble.style.top = w.by + 'px'; }
    });
  });
  /* pressing inside a window's page brings that window to the front */
  window.addEventListener('blur', function () {
    setTimeout(function () {
      var a = document.activeElement;
      Object.keys(wins).forEach(function (k) { if (wins[k].ifr === a) raise(wins[k]); });
    }, 0);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pickEl) closePick(); });

  /* ---------- hold a site tab, drag, let go: it becomes a floating window ---------- */
  var HOLD = 650, hold = null, dragging = null;
  var upTo = function (n, stop, cls) { while (n && n !== stop) { if (n.classList && n.classList.contains(cls)) return n; n = n.parentNode; } return null; };
  function cancelHold() { if (hold) { clearTimeout(hold.t); if (hold.chip) hold.chip.classList.remove('au-fw-lift'); hold = null; } }
  function endDrag(drop) {
    var d = dragging; if (!d) return; dragging = null;
    document.removeEventListener('pointermove', d.mv, true); document.removeEventListener('pointerup', d.up, true); document.removeEventListener('pointercancel', d.cn, true);
    document.removeEventListener('touchmove', d.tm, true); document.removeEventListener('keydown', d.kd, true);
    d.chip.classList.remove('au-fw-lift'); d.box.remove(); root.classList.remove('au-fwdrag');
    if (drop) {
      var r = host.getBoundingClientRect();
      pend[d.id] = { w: d.gw, h: d.gh, x: Math.round(d.gx - r.left), y: Math.round(d.gy - r.top) };
      var ok = null; try { ok = T().floatTab(d.id); } catch (e) {}
      if (ok == null) delete pend[d.id];
    }
    /* swallow the click that follows the release so the tab is not opened as well */
    var kill = function (e) { e.stopPropagation(); e.preventDefault(); };
    document.addEventListener('click', kill, true); setTimeout(function () { document.removeEventListener('click', kill, true); }, 450);
  }
  function startDrag(id, chip, e) {
    var s = size(), g = defaultGeo(), r = host.getBoundingClientRect();
    var d = { id: id, chip: chip, gw: g.w, gh: g.h, gx: 0, gy: 0, sx: e.clientX, sy: e.clientY, moved: false };
    d.box = el('div', 'au-fw-drag', document.body);
    d.ghost = el('div', 'au-fw-ghost', d.box); d.ghost.style.width = g.w + 'px'; d.ghost.style.height = g.h + 'px';
    el('span', '', d.ghost).textContent = 'Let go to open as a floating window';
    d.cancel = el('div', 'au-fw-cancel', d.box); d.cancel.innerHTML = '<span>' + ICON.x + '</span><b>Cancel</b>';
    d.puck = el('div', 'au-fw-puck', d.box);
    var info = (T().all().filter(function (t) { return t.id === id; })[0]) || {}, h = hostOf(info.url || '');
    var pi = el('img', '', d.puck); pi.alt = ''; pi.draggable = false; pi.src = 'https://icons.duckduckgo.com/ip3/' + h + '.ico';
    pi.onerror = function () { d.puck.textContent = (h || '?').charAt(0).toUpperCase(); };
    var move = function (x, y) {
      if (Math.abs(x - d.sx) + Math.abs(y - d.sy) > 14) d.moved = true;
      d.gx = clamp(x - g.w / 2, r.left + 4, Math.max(r.left + 4, r.right - g.w - 4));
      d.gy = clamp(y - 40, r.top, Math.max(r.top, r.bottom - g.h));
      d.ghost.style.left = d.gx + 'px'; d.ghost.style.top = d.gy + 'px';
      d.puck.style.left = x + 'px'; d.puck.style.top = y + 'px';
      var cr = d.cancel.getBoundingClientRect(), over = x > cr.left - 14 && x < cr.right + 14 && y > cr.top - 14 && y < cr.bottom + 14;
      d.cancel.classList.toggle('au-hot', over); d.box.classList.toggle('au-fw-cancelling', over); d.over = over;
    };
    d.mv = function (ev) { move(ev.clientX, ev.clientY); ev.preventDefault(); };
    d.up = function (ev) { move(ev.clientX, ev.clientY); endDrag(!d.over && d.moved); };
    d.cn = function () { endDrag(false); };
    d.tm = function (ev) { ev.preventDefault(); };
    d.kd = function (ev) { if (ev.key === 'Escape') endDrag(false); };
    document.addEventListener('pointermove', d.mv, true); document.addEventListener('pointerup', d.up, true); document.addEventListener('pointercancel', d.cn, true);
    document.addEventListener('touchmove', d.tm, { capture: true, passive: false }); document.addEventListener('keydown', d.kd, true);
    dragging = d; root.classList.add('au-fwdrag');
    window.dispatchEvent(new CustomEvent('au-close-panel')); /* a phone's tab drawer slides away so the page is free to drop on */
    move(e.clientX, e.clientY);
    try { if (navigator.vibrate) navigator.vibrate(18); } catch (x) {}
  }
  var tabListEl = document.getElementById('tab-list');
  if (tabListEl) {
    tabListEl.addEventListener('pointerdown', function (e) {
      if (e.button > 0 || !enabled() || dragging) return;
      var chip = upTo(e.target, tabListEl, 'tab-chip');
      if (!chip || upTo(e.target, chip, 'tab-chip-close')) return;
      var chips = [].slice.call(tabListEl.children).filter(function (c) { return c.classList && c.classList.contains('tab-chip'); });
      var info = T() && T().all()[chips.indexOf(chip)];
      if (!info || !info.url || T().isFloat(info.id)) return;
      cancelHold();
      hold = { chip: chip, x: e.clientX, y: e.clientY, id: info.id };
      hold.t = setTimeout(function () {
        var hd = hold; hold = null; if (!hd) return;
        chip.classList.add('au-fw-lift');
        startDrag(hd.id, chip, { clientX: hd.x, clientY: hd.y });
      }, HOLD);
    });
    tabListEl.addEventListener('pointermove', function (e) {
      if (hold && Math.abs(e.clientX - hold.x) + Math.abs(e.clientY - hold.y) > 12) cancelHold();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { tabListEl.addEventListener(n, function () { if (!dragging) cancelHold(); }); });
    tabListEl.addEventListener('contextmenu', function (e) { if (hold || dragging) e.preventDefault(); });
  }

  /* ---------- the picker: what should go in the window ---------- */
  function toUrl(q) {
    q = q.trim(); if (!q) return '';
    try { if (typeof search === 'function') return search(q); } catch (e) {}
    if (/^https?:\/\//i.test(q)) return q;
    if (/^[^\s\/]+\.[a-z]{2,}(\/\S*)?$/i.test(q)) return 'https://' + q;
    return 'https://duckduckgo.com/?q=' + encodeURIComponent(q);
  }
  function closePick() { if (pickEl) { pickEl.remove(); pickEl = null; } }
  function openPick() {
    closePick();
    var t = T(); if (!t) return;
    pickEl = el('div', 'au-fw-pick', document.body);
    var scrim = el('div', 'au-fw-scrim', pickEl); scrim.onclick = closePick;
    var card = el('div', 'au-fw-card', pickEl);
    var head = el('div', 'au-fw-ph', card);
    el('b', '', head).textContent = 'Floating window';
    var x = el('button', 'au-fw-px', head); x.type = 'button'; x.innerHTML = ICON.x; x.setAttribute('aria-label', 'Close'); x.onclick = closePick;
    var form = el('form', 'au-fw-form', card);
    var input = el('input', '', form); input.type = 'text'; input.placeholder = 'Search or enter an address'; input.autocomplete = 'off'; input.spellcheck = false;
    var go = el('button', '', form); go.type = 'submit'; go.textContent = 'Open';
    var msg = el('div', 'au-fw-msg', card); msg.hidden = true;
    var fail = function () { msg.textContent = 'Too many tabs are open, close one first.'; msg.hidden = false; };
    form.onsubmit = function (e) {
      e.preventDefault();
      var u = toUrl(input.value); if (!u) return;
      if (t.openFloat(u) == null) { fail(); return; }
      closePick();
    };
    var tabs = [];
    try { tabs = t.all().filter(function (i) { return i.url && !t.isFloat(i.id); }); } catch (e) {}
    var onSite = root.classList.contains('au-vs');
    if (tabs.length) {
      el('div', 'au-fw-sec', card).textContent = 'Open tabs';
      var list = el('div', 'au-fw-list', card);
      tabs.forEach(function (i) {
        var r = el('button', 'au-fw-row', list); r.type = 'button';
        var im = el('img', '', r); im.alt = ''; im.src = 'https://icons.duckduckgo.com/ip3/' + hostOf(i.url) + '.ico'; im.onerror = function () { im.style.visibility = 'hidden'; };
        var tx = el('span', '', r); tx.textContent = i.title || hostOf(i.url);
        var sm = el('small', '', r); sm.textContent = (i.active && onSite ? 'This tab · ' : '') + hostOf(i.url);
        r.onclick = function () { if (t.floatTab(i.id) == null) { fail(); return; } closePick(); };
      });
    }
    var tileBox = document.getElementById('au-tiles');
    var tiles = tileBox ? [].slice.call(tileBox.children).filter(function (x) { return x.title && !x.classList.contains('au-add'); }) : [];
    if (tiles.length) {
      el('div', 'au-fw-sec', card).textContent = 'Quick sites';
      var grid = el('div', 'au-fw-grid', card);
      tiles.forEach(function (tile) {
        var u = tile.title;
        var b = el('button', 'au-fw-q', grid); b.type = 'button';
        var im = tile.getElementsByTagName('img')[0];
        if (im) { var c = el('img', '', b); c.alt = ''; c.src = im.src; c.onerror = function () { c.style.visibility = 'hidden'; }; }
        var nm = [].slice.call(tile.getElementsByTagName('*')).filter(function (x) { return x.classList.contains('au-n'); })[0];
        el('span', '', b).textContent = (nm && nm.textContent) || hostOf(u);
        b.onclick = function () { if (t.openFloat(u) == null) { fail(); return; } closePick(); };
      });
    }
    setTimeout(function () { input.focus(); }, 40);
  }

  /* on/off switch (Settings > Search): hides the button and the launcher command and blocks new windows */
  var enabled = function () { try { return localStorage.getItem('au-fw-on') !== '0'; } catch (e) { return true; } };
  var paintSwitch = function () {
    var on = enabled();
    root.setAttribute('data-au-fw', on ? '1' : '0');
    [].forEach.call(document.querySelectorAll('[data-fwtog]'), function (i) { i.checked = on; });
    if (!on) {
      closePick(); cancelHold();
      if (dragging) endDrag(false);
      /* switched off: floating windows that are still open go back to being ordinary tabs */
      Object.keys(wins).forEach(function (k) { try { T().unfloat(Number(k)); } catch (e) {} destroy(k); });
    }
  };
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute || !t.getAttribute('data-fwtog')) return;
    try { localStorage.setItem('au-fw-on', t.checked ? '1' : '0'); } catch (x) {}
    paintSwitch();
  });
  paintSwitch();
  var pickIfOn = function () { if (enabled()) openPick(); };
  window.addEventListener('au-fw-pick', pickIfOn);
  var fb = document.getElementById('au-float');
  if (fb) fb.addEventListener('click', pickIfOn);

  /* ---- video aware: a playing video floats when you leave its tab ---- */
  var autoOn = function () { try { return localStorage.getItem('au-fw-auto') !== '0'; } catch (e) { return true; } };
  var paintAuto = function () {
    var on = autoOn();
    [].forEach.call(document.querySelectorAll('[data-fwauto]'), function (i) { i.checked = on; });
  };
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute || !t.getAttribute('data-fwauto')) return;
    try { localStorage.setItem('au-fw-auto', t.checked ? '1' : '0'); } catch (x) {}
    paintAuto();
  });
  paintAuto();
  /* true when a real (visible, audible-or-not) video is playing in this page or in a same-origin frame inside it */
  var playingIn = function (w, depth) {
    var d;
    try { d = w.document; } catch (e) { return false; }
    if (!d) return false;
    try {
      var vs = d.querySelectorAll('video');
      for (var i = 0; i < vs.length; i++) {
        var v = vs[i];
        if (v.paused || v.ended || v.readyState < 3 || v.currentTime <= 0) continue;
        if (v.loop && v.muted) continue; /* decorative background loops */
        var r = v.getBoundingClientRect();
        if (r.width < 120 || r.height < 70) continue;
        return true;
      }
      if (depth < 3) {
        var fr = d.querySelectorAll('iframe');
        for (var j = 0; j < fr.length; j++) { try { if (fr[j].contentWindow && playingIn(fr[j].contentWindow, depth + 1)) return true; } catch (e) {} }
      }
    } catch (e) {}
    return false;
  };
  var lastPlay = null; /* {id, at}: the tab in front last time a video was seen playing */
  setInterval(function () {
    if (!enabled() || !autoOn() || document.hidden) return;
    var t = T(); if (!t || !t.activeId || !t.win) return;
    var id = t.activeId();
    if (id == null || !root.classList.contains('au-vs')) return;
    try { if (t.isFloat && t.isFloat(id)) return; } catch (e) {}
    if (playingIn(t.win(id), 0)) lastPlay = { id: id, at: Date.now() };
    else if (lastPlay && lastPlay.id === id) lastPlay = null;
  }, 1000);
  var floatPlaying = function () {
    var lp = lastPlay; lastPlay = null;
    if (!lp || !enabled() || !autoOn() || Date.now() - lp.at > 3500) return;
    var t = T();
    try { if (t.isFloat(lp.id)) return; t.floatTab(lp.id); } catch (e) {}
  };
  window.addEventListener('au-tab', function (e) {
    var d = e.detail || {};
    if (d.type === 'activated' && lastPlay && d.id !== lastPlay.id) floatPlaying();
    else if (d.type === 'removed' && lastPlay && d.id === lastPlay.id) lastPlay = null;
  });
  window.addEventListener('au-view-change', function (e) { if (e.detail !== 'site' && lastPlay) floatPlaying(); });
  window.auFloat = { pick: pickIfOn, enabled: enabled, has: function (id) { return Boolean(wins[id]); }, windows: function () { return Object.keys(wins).length; }, _playing: playingIn };
})();
