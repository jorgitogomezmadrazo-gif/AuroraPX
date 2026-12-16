/* Aurora Manga (aurora://manga). Talks to the manga API (src/server/manga: MangaDex + MangaPill),
   shows carousels, a series page and a scrolling reader, and remembers the chapter and page you
   stopped at (localStorage, this browser only). Markup: src/client/pages/AuroraMangaPane.tsx. */
(function () {
  var pane = document.getElementById('au-manga');
  if (!pane) return;
  var EP = (pane.getAttribute('data-endpoint') || '').replace(/\/+$/, '');
  var $ = function (id) { return document.getElementById(id); };
  var main = $('am-main'), scroller = $('am-scroll'), qIn = $('am-q'), srcSel = $('am-src');
  var reader = $('am-reader'), pagesBox = $('am-pages');
  var HKEY = 'au-manga-history', FKEY = 'au-manga-follow', SKEY = 'au-manga-source', ZKEY = 'au-manga-fit';

  /* ---- saved data ---- */
  var load = function (k) { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } };
  var save = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var hist = load(HKEY), follow = load(FKEY);
  var keyOf = function (s) { return s.src + ':' + s.id; };
  try { var sv = localStorage.getItem(SKEY); if (sv === 'pill' || sv === 'mangadex') srcSel.value = sv; } catch (e) {}

  /* ---- helpers ---- */
  var el = function (tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  var ago = function (t) {
    var s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
  };
  var api = function (path) {
    return fetch(EP + path).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  };
  var enc = encodeURIComponent;
  var encPath = function (id) { return id.split('/').map(enc).join('/'); };
  var src = function () { return srcSel.value; };

  /* the two sources, same shapes */
  var SRC = {
    mangadex: {
      list: function (q, next) { return '/mangadex/search?title=' + enc(q) + '&offset=' + (next || 0); },
      latest: function (next) { return '/mangadex/latest?offset=' + (next || 0); },
      detail: function (id) { return '/mangadex/' + id; },
      chapters: function (id, off) { return '/mangadex/' + id + '/chapters?offset=' + (off || 0); },
      pages: function (cid) { return '/mangadex/chapter/' + cid + '/pages'; }
    },
    pill: {
      list: function (q, next) { return '/pill/search?title=' + enc(q) + '&page=' + (next || 1); },
      latest: function () { return '/pill/search'; },
      detail: function (id) { return '/pill/title/' + encPath(id); },
      chapters: function (id) { return '/pill/title/' + encPath(id) + '/chapters'; },
      pages: function (cid) { return '/pill/chapter/' + encPath(cid) + '/pages'; }
    }
  };

  /* ---- cards and rows ---- */
  var pct = function (h) {
    var t = h.chapterTotal || 1;
    var frac = h.pages ? Math.min(1, h.page / h.pages) : 0;
    return Math.max(0, Math.min(100, Math.round(((h.chapterIdx + frac) / t) * 100)));
  };
  var card = function (s, opts) {
    opts = opts || {};
    var b = el('button', 'am-card');
    b.type = 'button'; b.title = s.title;
    var c = el('span', 'am-cover');
    if (s.cover) { var img = el('img'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.src = s.cover; c.append(img); }
    if (opts.hist) { var r = el('span', 'am-ring', pct(opts.hist) + '%'); r.style.setProperty('--p', pct(opts.hist)); c.append(r); }
    b.append(c);
    if (opts.hist) {
      var h = opts.hist, m = el('span', 'am-meta');
      m.append(el('span', '', 'Ch.' + (h.chapterNum || h.chapterIdx + 1) + '/' + (h.lastNum || h.chapterTotal)
        + (h.pages ? ' · p.' + h.page + '/' + h.pages : '')), el('span', '', ago(h.at)));
      b.append(m);
    }
    b.append(el('span', 'am-name', s.title));
    b.onclick = function () { openSeries(s, !!opts.hist); };
    return b;
  };
  var section = function (title, items, mk, onAll) {
    var sec = el('section', 'am-sec'), head = el('div', 'am-sechead'), row = el('div', 'am-row');
    head.append(el('h2', '', title));
    if (onAll) { var all = el('button', 'am-link', 'View all'); all.type = 'button'; all.onclick = onAll; head.append(all); }
    var arrows = el('div', 'am-arrows');
    [['fa-chevron-left', -1], ['fa-chevron-right', 1]].forEach(function (a) {
      var bt = el('button', 'am-round'); bt.type = 'button'; bt.setAttribute('aria-label', a[1] < 0 ? 'Scroll left' : 'Scroll right');
      var i = el('i', 'fas ' + a[0]); i.setAttribute('aria-hidden', 'true'); bt.append(i);
      bt.onclick = function () { row.scrollBy({ left: a[1] * row.clientWidth * 0.85, behavior: 'smooth' }); };
      arrows.append(bt);
    });
    head.append(arrows);
    items.forEach(function (s) { row.append(mk(s)); });
    sec.append(head, row);
    return sec;
  };
  var sortedHist = function () {
    return Object.keys(hist).map(function (k) { return hist[k]; }).sort(function (a, b) { return b.at - a.at; });
  };
  var asSeries = function (h) { return { src: h.src, id: h.id, title: h.title, cover: h.cover }; };

  /* ---- views ---- */
  var token = 0;
  var scrollTop = function () { scroller.scrollTop = 0; };

  var showHome = function () {
    var my = ++token;
    main.textContent = '';
    scrollTop();
    var hs = sortedHist();
    if (hs.length) main.append(section('Reading History', hs, function (h) { return card(asSeries(h), { hist: h }); }, function () { showGrid('Reading History', hs.map(asSeries), hs); }));
    var fs = Object.keys(follow).map(function (k) { return follow[k]; });
    if (fs.length) main.append(section('Followed Titles', fs, function (s) { return card(s, { hist: hist[keyOf(s)] }); }, function () { showGrid('Followed Titles', fs); }));
    var slot = el('div'); slot.append(el('div', 'am-status', 'Loading…')); main.append(slot);
    var S = SRC[src()], cur = src();
    api(S.latest()).then(function (d) {
      if (my !== token) return;
      slot.textContent = '';
      var items = (d.items || []).map(function (s) { s.src = cur; return s; });
      if (!items.length) { slot.append(el('div', 'am-status', 'Nothing here right now.')); return; }
      slot.append(section('Latest Updates', items, function (s) { return card(s); }, function () { showGrid('Latest Updates', null, null, { q: '' }); }));
    }).catch(function () { if (my === token) { slot.textContent = ''; slot.append(el('div', 'am-status', 'Could not reach ' + (cur === 'pill' ? 'MangaPill' : 'MangaDex') + '. Try the other source.')); } });
  };

  /* a grid: a fixed list (history, followed) or a search with "Load more" */
  var showGrid = function (title, fixed, histList, search) {
    var my = ++token;
    main.textContent = '';
    scrollTop();
    var sec = el('section', 'am-sec'), head = el('div', 'am-sechead'), grid = el('div', 'am-grid'), status = el('div', 'am-status');
    head.append(el('h2', '', title)); sec.append(head, status, grid); main.append(sec);
    if (fixed) {
      if (!fixed.length) status.textContent = 'Nothing here yet.';
      fixed.forEach(function (s, i) { grid.append(card(s, { hist: (histList && histList[i]) || hist[keyOf(s)] })); });
      return;
    }
    var cur = src(), S = SRC[cur], next = null, more = null;
    var run = function () {
      status.textContent = 'Loading…';
      if (more) more.remove();
      var p = search.q ? S.list(search.q, next) : (cur === 'mangadex' ? S.list('', next) : S.latest(next));
      api(p).then(function (d) {
        if (my !== token) return;
        status.textContent = '';
        var items = d.items || [];
        items.forEach(function (s) { s.src = cur; grid.append(card(s)); });
        if (!grid.children.length) status.textContent = 'No results.';
        next = d.next;
        if (next != null && items.length) {
          more = el('button', 'am-more', 'Load more'); more.type = 'button'; more.onclick = run; sec.append(more);
        }
      }).catch(function () { if (my === token) status.textContent = 'Could not load results. Try again or switch source.'; });
    };
    run();
  };

  /* series page */
  var cache = {};
  var openSeries = function (s, resume) {
    var my = ++token;
    main.textContent = '';
    scrollTop();
    var wrap = el('div', 'am-status', 'Loading…'); main.append(wrap);
    var S = SRC[s.src], k = keyOf(s);
    var chapsP = cache[k] ? Promise.resolve(cache[k]) : (function () {
      var all = [];
      var page = function (off) {
        return api(S.chapters(s.id, off)).then(function (d) {
          all = all.concat(d.chapters || []);
          if (s.src === 'mangadex' && d.total > off + 500 && off < 2500) return page(off + 500);
          return all;
        });
      };
      return page(0).then(function (a) { cache[k] = a; return a; });
    })();
    Promise.all([api(S.detail(s.id)), chapsP]).then(function (res) {
      if (my !== token) return;
      var d = res[0], chaps = res[1];
      if (resume && hist[k] && chaps.length) { continueReading(s, chaps); return; }
      main.textContent = '';
      var det = el('div', 'am-detail'), cv = el('span', 'am-cover'), info = el('div', 'am-info');
      var cover = d.cover || s.cover;
      if (cover) { var im = el('img'); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.src = cover; cv.append(im); }
      info.append(el('h1', '', d.title || s.title));
      var sub = [d.status, d.year, (d.authors || []).join(', ')].filter(Boolean).join(' · ');
      if (sub) info.append(el('div', 'am-sub', sub));
      var tags = el('div', 'am-tags'); (d.tags || []).forEach(function (t) { tags.append(el('span', '', t)); });
      info.append(tags);
      if (d.description) info.append(el('div', 'am-desc', d.description));
      var btns = el('div', 'am-btns'), h = hist[k];
      var go = el('button', 'am-btn am-main', h ? 'Continue · Ch.' + (h.chapterNum || h.chapterIdx + 1) + (h.pages ? ' p.' + h.page : '') : 'Start reading');
      go.type = 'button'; go.disabled = !chaps.length;
      go.onclick = function () { h ? continueReading(s, chaps) : openChapter(s, chaps, 0, 1); };
      var fb = el('button', 'am-btn'); fb.type = 'button';
      var paint = function () { fb.textContent = follow[k] ? 'Following ✓' : 'Follow'; };
      fb.onclick = function () {
        if (follow[k]) delete follow[k]; else follow[k] = { src: s.src, id: s.id, title: d.title || s.title, cover: s.cover || d.cover };
        save(FKEY, follow); paint();
      };
      paint(); btns.append(go, fb); info.append(btns);
      det.append(cv, info);
      var sec = el('section', 'am-sec'), head = el('div', 'am-sechead');
      head.append(el('h2', '', chaps.length + ' chapters')); sec.append(head);
      var list = el('div', 'am-chaps');
      if (!chaps.length) sec.append(el('div', 'am-status', 'No English chapters are available for this title.'));
      chaps.forEach(function (c, i) {
        var b = el('button', 'am-chap'); b.type = 'button';
        b.append(el('span', '', 'Chapter ' + (c.chapter || i + 1) + (c.title ? ' · ' + c.title : '')));
        if (h && i < h.chapterIdx) b.classList.add('am-read');
        if (h && i === h.chapterIdx) { b.classList.add('am-cur'); b.append(el('small', '', h.pages ? 'p.' + h.page + '/' + h.pages : 'reading')); }
        else if (c.pages) b.append(el('small', '', c.pages + ' p.'));
        b.onclick = function () { openChapter(s, chaps, i, h && i === h.chapterIdx ? h.page : 1); };
        list.append(b);
      });
      sec.append(list);
      main.append(det, sec);
    }).catch(function () { if (my === token) { main.textContent = ''; main.append(el('div', 'am-status', 'Could not load this title. It may be unavailable on this source.')); } });
  };
  var continueReading = function (s, chaps) {
    var h = hist[keyOf(s)];
    var i = Math.min(Math.max(h.chapterIdx, 0), chaps.length - 1);
    openChapter(s, chaps, i, h.page || 1);
  };

  /* ---- reader ---- */
  var cur = null; // { s, chaps, idx, imgs, ready }
  var rafLock = false;
  var record = function (page) {
    if (!cur) return;
    var c = cur.chaps[cur.idx], last = cur.chaps[cur.chaps.length - 1];
    hist[keyOf(cur.s)] = {
      src: cur.s.src, id: cur.s.id, title: cur.s.title, cover: cur.s.cover,
      chapterId: c.id, chapterIdx: cur.idx, chapterNum: c.chapter || String(cur.idx + 1),
      chapterTotal: cur.chaps.length, lastNum: last.chapter || String(cur.chaps.length),
      page: page, pages: cur.imgs.length, at: Date.now()
    };
    save(HKEY, hist);
  };
  var currentPage = function () {
    var top = pagesBox.getBoundingClientRect().top, mid = pagesBox.clientHeight * 0.35, n = 1;
    for (var i = 0; i < cur.imgs.length; i++) {
      if (cur.imgs[i].getBoundingClientRect().top - top <= mid) n = i + 1; else break;
    }
    return n;
  };
  var onScroll = function () {
    if (!cur || !cur.ready || rafLock) return;
    rafLock = true;
    requestAnimationFrame(function () {
      rafLock = false;
      if (!cur || !cur.ready) return;
      var p = currentPage();
      $('am-rpage').textContent = p + '/' + cur.imgs.length;
      record(p);
    });
  };
  pagesBox.addEventListener('scroll', onScroll);

  /* page size: fit width (default; capped on wide screens), full width, or fit height (a whole page on screen) */
  var FITS = [['width', 'Fit width'], ['full', 'Full width'], ['height', 'Fit height']];
  var fit = 'width';
  try { var zf = localStorage.getItem(ZKEY); if (zf === 'full' || zf === 'height') fit = zf; } catch (e) {}
  var applyFit = function () {
    FITS.forEach(function (f) { pagesBox.classList.toggle('am-fit-' + f[0], f[0] === fit); });
    $('am-rfit').textContent = FITS.filter(function (f) { return f[0] === fit; })[0][1];
  };
  $('am-rfit').onclick = function () {
    var keep = cur && cur.ready ? currentPage() : 1;
    fit = FITS[(FITS.map(function (f) { return f[0]; }).indexOf(fit) + 1) % FITS.length][0];
    try { localStorage.setItem(ZKEY, fit); } catch (e) {}
    applyFit();
    if (cur && cur.imgs[keep - 1]) cur.imgs[keep - 1].scrollIntoView();
  };
  applyFit();

  var openChapter = function (s, chaps, idx, startPage) {
    var c = chaps[idx], my = ++token;
    cur = { s: s, chaps: chaps, idx: idx, imgs: [], ready: false };
    reader.hidden = false;
    pagesBox.textContent = '';
    pagesBox.append(el('div', 'am-status', 'Loading pages…'));
    $('am-rtitle').textContent = s.title + ' · Chapter ' + (c.chapter || idx + 1);
    window.dispatchEvent(new CustomEvent('au-activity', { detail: { source: 'manga', detail: s.title } }));
    $('am-rpage').textContent = '';
    $('am-rprev').disabled = idx <= 0;
    $('am-rnext').disabled = idx >= chaps.length - 1;
    api(SRC[s.src].pages(c.id)).then(function (d) {
      if (my !== token || !cur) return;
      var urls = d.pages || [];
      pagesBox.textContent = '';
      if (!urls.length) { pagesBox.append(el('div', 'am-status', 'This chapter has no readable pages.')); return; }
      var start = Math.min(Math.max(startPage || 1, 1), urls.length);
      var waits = [];
      urls.forEach(function (u, i) {
        var im = el('img', 'am-ld'); im.alt = 'Page ' + (i + 1); im.decoding = 'async'; im.referrerPolicy = 'no-referrer';
        var done = function (e) { e.target.classList.remove('am-ld'); };
        im.addEventListener('load', done); im.addEventListener('error', done);
        if (i < start + 1) {
          im.loading = 'eager';
          if (i < start) waits.push(new Promise(function (ok) { im.addEventListener('load', ok); im.addEventListener('error', ok); setTimeout(ok, 8000); }));
        } else im.loading = 'lazy';
        im.src = u;
        cur.imgs.push(im); pagesBox.append(im);
      });
      var end = el('div', 'am-end');
      var nb = el('button', 'am-btn am-main', idx < chaps.length - 1 ? 'Next chapter' : 'Back to title'); nb.type = 'button';
      nb.onclick = function () { if (idx < chaps.length - 1) step(1); else closeReader(); };
      end.append(nb); pagesBox.append(end);
      Promise.all(waits).then(function () {
        if (my !== token || !cur) return;
        if (start > 1) cur.imgs[start - 1].scrollIntoView(); else pagesBox.scrollTop = 0;
        cur.ready = true;
        $('am-rpage').textContent = start + '/' + urls.length;
        record(start);
      });
    }).catch(function () { if (my === token) { pagesBox.textContent = ''; pagesBox.append(el('div', 'am-status', 'Could not load this chapter.')); } });
  };
  var step = function (d) {
    if (!cur) return;
    var i = cur.idx + d;
    if (i < 0 || i >= cur.chaps.length) return;
    openChapter(cur.s, cur.chaps, i, 1);
  };
  var closeReader = function () {
    var s = cur && cur.s;
    if (cur && cur.ready) record(currentPage());
    cur = null; ++token;
    reader.hidden = true; pagesBox.textContent = '';
    window.dispatchEvent(new CustomEvent('au-activity', { detail: { source: 'manga', detail: null } }));
    if (s) openSeries(s, false); else showHome();
  };
  $('am-rback').onclick = closeReader;
  $('am-rprev').onclick = function () { step(-1); };
  $('am-rnext').onclick = function () { step(1); };

  /* ---- top bar ---- */
  $('am-logo').onclick = showHome;
  $('am-hist').onclick = function () { var hs = sortedHist(); showGrid('Reading History', hs.map(asSeries), hs); };
  $('am-fol').onclick = function () { showGrid('Followed Titles', Object.keys(follow).map(function (k) { return follow[k]; })); };
  qIn.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var q = qIn.value.trim();
    if (q) showGrid('Results for “' + q + '”', null, null, { q: q }); else showHome();
  });
  srcSel.onchange = function () {
    try { localStorage.setItem(SKEY, src()); } catch (e) {}
    var q = qIn.value.trim();
    if (q) showGrid('Results for “' + q + '”', null, null, { q: q }); else showHome();
  };

  /* open on first visit; refresh Home when you come back so History is current */
  var started = false;
  window.addEventListener('au-view-change', function (e) {
    if (e.detail !== 'manga') return;
    if (!started) { started = true; showHome(); }
    else { hist = load(HKEY); follow = load(FKEY); }
  });
})();
