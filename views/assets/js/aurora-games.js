/* Games page (aurora://games). Loads a game list (a "zones.json" file), shows
   the covers, and runs a game inside the page.
   Game names come from zones.json (daknux); the game pages and covers come from
   the gn-math repos (html, covers). File names are looked up in the repos so the
   list keeps working when files are renamed. */
(function () {
  var pane = document.getElementById('au-games');
  if (!pane) return;
  var ZONES = 'https://cdn.jsdelivr.net/gh/daknux/assets@latest/zones.json';
  var HTML_REPO = 'gh/gn-math/html@main';     // the game pages
  var COVER_REPO = 'gh/gn-math/covers@main';  // the cover pictures
  var CDN = 'https://cdn.jsdelivr.net/';
  var LIST = 'https://data.jsdelivr.com/v1/packages/';
  var SOURCES = [
    { name: 'gn-math (all html games)', mode: 'repo' },
    { name: 'daknux zones.json', mode: 'zones' }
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

  // ---- data: zones.json (names) + the gn-math repos (real file names) ----
  var getJSON = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + u); return r.json(); }); };
  var zonesP = null, filesP = null;
  var zones = function () {
    return zonesP || (zonesP = getJSON(ZONES).then(function (j) {
      return (Array.isArray(j) ? j : []).filter(function (g) { return g && g.name && g.url && g.id !== -2 && g.id !== -1; });
    }));
  };
  var repoFiles = function (repo) {
    return getJSON(LIST + repo + '?structure=flat').then(function (j) {
      return (j.files || []).map(function (f) { return f.name.replace(/^\//, ''); });
    });
  };
  var files = function () {
    return filesP || (filesP = Promise.all([repoFiles(HTML_REPO), repoFiles(COVER_REPO)]).then(function (r) {
      var group = function (names, ext) {
        var m = {}, re = new RegExp('^(-?\\d+)(?:-[^/]*)?\\.' + ext + '$', 'i');
        names.forEach(function (n) { var x = re.exec(n); if (x) (m[x[1]] = m[x[1]] || []).push(n); });
        return m;
      };
      return { html: group(r[0], 'html'), cover: group(r[1], '(?:png|jpe?g|webp|gif)'), htmlSet: new Set(r[0]), coverSet: new Set(r[1]) };
    }));
  };
  var pick = function (arr, want) {
    if (!arr || !arr.length) return '';
    if (want && arr.indexOf(want) >= 0) return want;
    return arr.slice().sort().pop();            // newest-looking suffix (-fix2 over -fix)
  };
  var baseName = function (u) { return String(u || '').split('/').pop().split('?')[0]; };

  var build = function (mode) {
    return Promise.all([zones().catch(function () { return []; }), files().catch(function () { return null; })]).then(function (r) {
      var z = r[0], f = r[1], out = [], seen = {};
      var htmlBase = CDN + HTML_REPO + '/', coverBase = CDN + COVER_REPO + '/';
      z.forEach(function (g) {
        var url = String(g.url), cover = String(g.cover || '');
        var external = /^https?:\/\//i.test(url) && url.indexOf('{HTML_URL}') < 0;
        var gid = String(g.id);
        if (!external && f) {
          var h = pick(f.html[gid], baseName(url));
          if (h) url = htmlBase + h; else url = url.replace('{HTML_URL}', htmlBase.slice(0, -1));
          var c = pick(f.cover[gid], baseName(cover));
          if (c) cover = coverBase + c; else cover = cover.replace('{COVER_URL}', coverBase.slice(0, -1));
        } else {
          url = url.replace('{HTML_URL}', htmlBase.slice(0, -1));
          cover = cover.replace('{COVER_URL}', coverBase.slice(0, -1));
        }
        seen[gid] = 1;
        if (mode === 'zones' || !f || f.html[gid] || external) out.push({ id: g.id, name: String(g.name), cover: cover, url: url });
      });
      if (mode === 'repo' && f) {
        // every other game page in the repo that the list does not name
        Object.keys(f.html).forEach(function (gid) {
          if (seen[gid]) return;
          var c = pick(f.cover[gid]);
          out.push({ id: gid, name: 'Game ' + gid, cover: c ? coverBase + c : '', url: htmlBase + pick(f.html[gid]) });
        });
      }
      if (!out.length) throw new Error('empty');
      return out;
    });
  };

  var load = function () {
    var i = Number(srcSel.value), src = SOURCES[i];
    if (cache[i]) { list = cache[i]; render(); return; }
    list = []; grid.textContent = ''; status.textContent = 'Loading games…';
    build(src.mode).then(function (l) {
      cache[i] = l;
      if (Number(srcSel.value) === i) { list = l; render(); }
    }).catch(function (e) {
      if (Number(srcSel.value) === i) status.textContent = 'Could not load the game list (' + (e && e.message ? e.message : 'blocked') + '). It may be blocked on this network.';
    });
  };

  var play = function (g) {
    // not a game page (for example a Discord invite): open it as a normal tab
    if (!/\.html?($|\?)/i.test(g.url)) { window.dispatchEvent(new CustomEvent('au-open', { detail: g.url })); return; }
    $('ag-title').textContent = g.name;
    view.hidden = true; player.hidden = false;
    frame.removeAttribute('src');
    fetch(g.url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(function (html) {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      frame.src = blobUrl;
    }).catch(function (e) { frame.srcdoc = '<body style="background:#000;color:#8ea298;font:15px system-ui;padding:24px">Could not load this game (' + String(e && e.message || e).replace(/</g, '') + ').<br><br>' + g.url.replace(/</g, '') + '</body>'; });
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
