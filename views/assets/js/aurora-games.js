/* Games page (aurora://games). Loads a game list (a "zones.json" file), shows
   the covers, and runs a game inside the page.
   To add another source, add an entry to SOURCES below:
     zones  = address of the zones.json list
     covers = replaces {COVER_URL} inside the list
     html   = replaces {HTML_URL} inside the list */
(function () {
  var pane = document.getElementById('au-games');
  if (!pane) return;
  var SOURCES = [
    {
      name: 'gn-math (zones.json)',
      zones: 'https://cdn.jsdelivr.net/gh/daknux/assets@latest/zones.json',
      covers: 'https://cdn.jsdelivr.net/gh/gn-math/covers@main',
      html: 'https://cdn.jsdelivr.net/gh/gn-math/html@main'
    },
    {
      name: 'gn-math (assets)',
      zones: 'https://cdn.jsdelivr.net/gh/gn-math/assets@main/zones.json',
      covers: 'https://cdn.jsdelivr.net/gh/gn-math/covers@main',
      html: 'https://cdn.jsdelivr.net/gh/gn-math/html@main'
    }
  ];
  var $ = function (id) { return document.getElementById(id); };
  var grid = $('ag-grid'), status = $('ag-status'), srcSel = $('ag-source'), search = $('ag-search');
  var allBtn = $('ag-all'), favBtn = $('ag-favs'), more = $('ag-more');
  var view = $('ag-view'), player = $('ag-player'), frame = $('ag-frame');
  var cache = {}, list = [], shown = 0, onlyFavs = false, blobUrl = null;
  var CHUNK = 60;

  var favs = {};
  try { favs = JSON.parse(localStorage.getItem('au-game-favs') || '{}'); } catch (e) {}
  var saveFavs = function () { try { localStorage.setItem('au-game-favs', JSON.stringify(favs)); } catch (e) {} };
  var favKey = function (g) { return srcSel.value + ':' + g.id; };
  var fill = function (u, src) { return String(u || '').replace('{COVER_URL}', src.covers).replace('{HTML_URL}', src.html); };

  SOURCES.forEach(function (s, i) { var o = document.createElement('option'); o.value = String(i); o.textContent = s.name; srcSel.append(o); });

  var matches = function () {
    var q = search.value.trim().toLowerCase();
    return list.filter(function (g) {
      if (q && g.name.toLowerCase().indexOf(q) < 0) return false;
      if (onlyFavs && !favs[favKey(g)]) return false;
      return true;
    });
  };
  var cur = [];
  var card = function (g) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ag-card'; b.title = g.name;
    var img = document.createElement('img');
    img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.src = g.cover;
    img.onerror = function () { var f = document.createElement('div'); f.className = 'ag-fb'; f.textContent = g.name.charAt(0).toUpperCase(); img.replaceWith(f); };
    var n = document.createElement('span'); n.className = 'ag-name'; n.textContent = g.name;
    var h = document.createElement('span'); h.className = 'ag-heart' + (favs[favKey(g)] ? ' ag-on' : '');
    h.innerHTML = '<i class="fas fa-heart"></i>';
    h.onclick = function (e) {
      e.stopPropagation();
      var k = favKey(g);
      if (favs[k]) delete favs[k]; else favs[k] = 1;
      saveFavs(); h.classList.toggle('ag-on', Boolean(favs[k]));
      if (onlyFavs) render();
    };
    b.append(img, n, h);
    b.onclick = function () { play(g); };
    return b;
  };
  var more_ = function () {
    var end = Math.min(cur.length, shown + CHUNK);
    var frag = document.createDocumentFragment();
    for (var i = shown; i < end; i++) frag.append(card(cur[i]));
    grid.append(frag); shown = end;
  };
  var render = function () {
    cur = matches(); grid.textContent = ''; shown = 0; more_();
    status.textContent = cur.length ? '' : (onlyFavs ? 'No favorites yet. Tap the heart on a game.' : 'No games found.');
  };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { if (e[0].isIntersecting && shown < cur.length) more_(); }, { root: view, rootMargin: '400px' }).observe(more);
  }

  var load = function () {
    var i = Number(srcSel.value), src = SOURCES[i];
    if (cache[i]) { list = cache[i]; render(); return; }
    list = []; grid.textContent = ''; status.textContent = 'Loading games…';
    fetch(src.zones).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      cache[i] = (Array.isArray(j) ? j : []).filter(function (g) { return g && g.name && g.url && g.id !== -2; }).map(function (g) {
        return { id: g.id, name: String(g.name), cover: fill(g.cover, src), url: fill(g.url, src) };
      });
      if (Number(srcSel.value) === i) { list = cache[i]; render(); }
    }).catch(function () {
      if (Number(srcSel.value) === i) status.textContent = 'Could not load this source (it may be blocked on this network). Try another source.';
    });
  };

  var play = function (g) {
    // not a game page (for example a Discord invite): open it as a normal tab
    if (!/\.html?($|\?)/i.test(g.url)) { window.dispatchEvent(new CustomEvent('au-open', { detail: g.url })); return; }
    $('ag-title').textContent = g.name;
    view.hidden = true; player.hidden = false;
    frame.removeAttribute('src');
    fetch(g.url).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (html) {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      frame.src = blobUrl;
    }).catch(function () { frame.srcdoc = '<body style="background:#000;color:#8ea298;font:15px system-ui;padding:24px">Could not load this game.</body>'; });
  };
  var stop = function () {
    frame.removeAttribute('src'); frame.removeAttribute('srcdoc');
    if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
    player.hidden = true; view.hidden = false;
  };
  $('ag-back').onclick = stop;
  $('ag-full').onclick = function () { if (frame.requestFullscreen) frame.requestFullscreen(); };
  // leaving the Games page stops the game
  window.addEventListener('au-view-change', function (e) { if (e.detail !== 'games') stop(); else if (!list.length && !cache[srcSel.value]) load(); });

  allBtn.onclick = function () { onlyFavs = false; allBtn.classList.add('ag-on'); favBtn.classList.remove('ag-on'); render(); };
  favBtn.onclick = function () { onlyFavs = true; favBtn.classList.add('ag-on'); allBtn.classList.remove('ag-on'); render(); };
  srcSel.onchange = load;
  var t = 0;
  search.oninput = function () { clearTimeout(t); t = setTimeout(render, 150); };
})();
