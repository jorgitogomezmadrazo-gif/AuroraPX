/* Games page (aurora://games). Shows the covers of a game list and runs a game inside the page.
   The gn-math and daknux sources use the PS5-Net2 library:
   - "gn-math": the html games. The catalog (850 games: name, author, page file name) and the covers are
     kept on this server (vendor/ps5), so the list and covers show without waiting for GitHub. Each game
     page is read from the gn-math/html repository.
   - "daknux": the json games, read live from daknux's zones.json, with pages from daknux/html and
     covers from daknux/covers (the same way PS5-Net2 does it).
   Selenite and Polar are unchanged. */
(function () {
  var pane = document.getElementById('au-games');
  if (!pane) return;
  // Files come through this server first (GitHub, then jsDelivr's mirrors), because jsDelivr
  // refuses some game repositories (HTTP 403). If the server cannot be reached, the page falls back
  // to jsDelivr directly.
  var JSD = 'https://cdn.jsdelivr.net/';
  var EP = (pane.getAttribute('data-endpoint') || '').replace(/\/+$/, '');
  var RELAY = EP ? EP + '/cdn/' : '';
  var ZONES_DK = [(RELAY || JSD) + 'gh/daknux/assets@latest/zones.json', (RELAY || JSD) + 'gh/daknux/assets@main/zones.json'];
  var HTML_REPO = 'gh/gn-math/html@main';     // the gn-math game pages
  var COVER_REPO = 'gh/gn-math/covers@main';  // the gn-math covers (fallback when the server has none)
  var DK_HTML = 'gh/daknux/html@main';        // the daknux game pages
  var DK_COVERS = 'gh/daknux/covers@main';    // the daknux covers
  var CDN = RELAY || JSD;
  var LIST = 'https://data.jsdelivr.com/v1/packages/';
  // Source names are just the names. "polar" lists come from this server (the Polar game list, grouped
  // by the site each game is hosted on); Selenite is read from data/games.json in its GitLab repository.
  var SELENITE = 'gl/skysthelimit.dev/selenite@main';
  var POLAR = ['GameMonetize', 'GameDistribution', 'GamePix', 'Y8', 'HTMLGames', 'Famobi', 'MadKidGames', 'OnlineGames', 'PlayKovo', 'GameZipper', 'NITE'];
  var SOURCES = [
    { name: 'gn-math', mode: 'ps5' },
    { name: 'daknux', mode: 'dk' },
    { name: 'Selenite', mode: 'selenite' },
    { name: 'Polar', mode: 'polar', key: 'all' },
    { name: 'Chicken Kings Vault', mode: 'cvault', group: 'More sources' },
    { name: 'gmshelf ckv', mode: 'gmshelf', repo: 'gmshelf/ckv', file: 'ckv.json', covers: 'covers', group: 'More sources' },
    { name: 'gmshelf ugs', mode: 'gmshelf', repo: 'gmshelf/ugs', file: 'ugs.json', covers: 'covers', group: 'More sources' },
    { name: 'gmshelf truffled', mode: 'gmshelf', repo: 'gmshelf/truffled', file: 'truffled.json', covers: 'covers', group: 'More sources' },
    { name: 'gmshelf seraph', mode: 'gmshelf', repo: 'gmshelf/seraph', file: 'seraph.json', covers: 'covers', group: 'More sources' }
  ].concat(POLAR.map(function (n) { return { name: n, mode: 'polar', key: n.toLowerCase(), group: 'Polar sources' }; }));
  var $ = function (id) { return document.getElementById(id); };
  var grid = $('ag-grid'), status = $('ag-status'), srcSel = $('ag-source'), search = $('ag-search');
  var allBtn = $('ag-all'), favBtn = $('ag-favs'), more = $('ag-more');
  var view = $('ag-view'), player = $('ag-player'), frame = $('ag-frame');
  var cache = {}, list = [], shown = 0, onlyFavs = false, blobUrl = null, curGame = null;
  var CHUNK = 60;

  var favs = {};
  try { favs = JSON.parse(localStorage.getItem('au-game-favs') || '{}'); } catch (e) {}
  var saveFavs = function () { try { localStorage.setItem('au-game-favs', JSON.stringify(favs)); } catch (e) {} };
  var favKey = function (g) { return srcSel.value + ':' + g.id; };
  
  var groups = {};
  SOURCES.forEach(function (s, i) {
    var o = document.createElement('option'); o.value = String(i); o.textContent = s.name;
    var parent = srcSel;
    if (s.group) {
      parent = groups[s.group];
      if (!parent) { parent = groups[s.group] = document.createElement('optgroup'); parent.label = s.group; srcSel.append(parent); }
    }
    parent.append(o);
  });

  var matches = function () {
    var q = search.value.trim().toLowerCase();
    return list.filter(function (g) {
      if (q && g.name.toLowerCase().indexOf(q) < 0) return false;
      if (onlyFavs && !favs[favKey(g)]) return false;
      return true;
    });
  };
  var cur = [];
  var starHTML = function (on) { return '<i class="' + (on ? 'fas' : 'far') + ' fa-star"></i>'; };
  // favorite or un-favorite a game, and keep every star (grid and player) in step
  var toggleFav = function (g) {
    var k = favKey(g);
    if (favs[k]) delete favs[k]; else favs[k] = 1;
    saveFavs();
    var on = Boolean(favs[k]);
    Array.prototype.forEach.call(grid.children, function (c) {
      if (c.dataset.k !== k) return;
      var h = c.querySelector('.ag-heart');
      if (h) { h.classList.toggle('ag-on', on); h.innerHTML = starHTML(on); }
    });
    if (curGame && favKey(curGame) === k) syncPillStar();
    return on;
  };
  var card = function (g, idx) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ag-card'; b.title = g.name; b.dataset.k = favKey(g);
    var img = document.createElement('img');
    img.alt = ''; img.loading = idx < 24 ? 'eager' : 'lazy'; img.decoding = 'async'; img.src = g.cover;
    var alts = (g.covers || []).slice();
    img.onerror = function () {
      if (alts.length) { img.src = alts.shift(); return; }
      var f = document.createElement('div'); f.className = 'ag-fb'; f.textContent = g.name.charAt(0).toUpperCase(); img.replaceWith(f);
    };
    var n = document.createElement('span'); n.className = 'ag-name'; n.textContent = g.name;
    var h = document.createElement('span'); h.className = 'ag-heart' + (favs[favKey(g)] ? ' ag-on' : '');
    h.innerHTML = starHTML(Boolean(favs[favKey(g)]));
    h.onclick = function (e) {
      e.stopPropagation();
      toggleFav(g);
      if (onlyFavs) render();
    };
    b.append(img, n, h);
    b.onclick = function () { play(g); };
    return b;
  };
  var more_ = function () {
    var end = Math.min(cur.length, shown + CHUNK);
    var frag = document.createDocumentFragment();
    for (var i = shown; i < end; i++) frag.append(card(cur[i], i));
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
  var direct = function (u) { return RELAY && u.indexOf(RELAY) === 0 ? JSD + u.slice(RELAY.length) : null; };
  // fetch, and if the server's copy fails, try jsDelivr directly
  var fget = function (u) {
    var ok = function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r; };
    return fetch(u).then(ok).catch(function (e) {
      var d = direct(u);
      if (!d) throw e;
      return fetch(d).then(ok);
    });
  };
  var getJSON = function (u) { return fget(u).then(function (r) { return r.json(); }); };
  // zones.json is edited by hand upstream, and sometimes ships with a typo (a missing "}" or a stray
  // comma). One typo used to make every game list fail. If the file does not parse, it is read one
  // game at a time and only the broken game is repaired or skipped.
  var closeUp = function (t) {
    t = t.replace(/[\s,\]]+$/, '');
    var st = [], str = false, esc = false;
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
      if (c === '"') str = true;
      else if (c === '{' || c === '[') st.push(c);
      else if (c === '}' || c === ']') st.pop();
    }
    if (str) t += '"';
    t = t.replace(/,\s*$/, '');
    while (st.length) t += st.pop() === '{' ? '}' : ']';
    return t;
  };
  var parseZones = function (text) {
    try { var j = JSON.parse(text); if (Array.isArray(j)) return j; } catch (e) {}
    var starts = [], re = /^[ \t]{0,4}\{[ \t]*\r?$/gm, m;
    while ((m = re.exec(text))) starts.push(m.index);
    var out = [];
    starts.forEach(function (at, i) {
      var chunk = text.slice(at, i + 1 < starts.length ? starts[i + 1] : text.length);
      var g = null;
      try { g = JSON.parse(chunk.replace(/[\s,\]]+$/, '')); } catch (e) {
        try { g = JSON.parse(closeUp(chunk)); } catch (e2) {}
      }
      if (g && typeof g === 'object' && !Array.isArray(g)) out.push(g);
    });
    return out;
  };
  var zonesP = {}, filesP = null;
  // try each address in turn (the daknux list has two)
  var zones = function (urls) {
    var key = urls.join('|');
    return zonesP[key] || (zonesP[key] = urls.reduce(function (p, u) {
      return p.catch(function () {
        return fget(u).then(function (r) { return r.text(); }).then(function (text) {
          var rows = parseZones(text).filter(function (g) { return g && g.name && g.url && g.id !== -2 && g.id !== -1; });
          if (!rows.length) throw new Error('empty list');
          return rows;
        });
      });
    }, Promise.reject(new Error('no address'))).catch(function (e) { delete zonesP[key]; throw e; }));
  };
  var repoFiles = function (repo) {
    var jsd = LIST + repo + '?structure=flat';
    return (EP ? getJSON(EP + '/list/' + repo).catch(function () { return getJSON(jsd); }) : getJSON(jsd)).then(function (j) {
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
    // gn-math (PS5-Net2 html games): catalog and covers come from this server, pages from gn-math/html
    if (mode === 'ps5') {
      var htmlBase = CDN + HTML_REPO + '/', coverBase = CDN + COVER_REPO + '/';
      var cat = EP ? getJSON(EP + '/ps5/catalog') : Promise.reject(new Error('needs the Aurora server'));
      return cat.then(function (rows) {
        var out = [];
        (Array.isArray(rows) ? rows : []).forEach(function (r) {
          if (!r || r[0] == null || !r[3]) return;
          var file = String(r[3]);
          if (!/^[\w.-]+$/.test(file)) return;
          out.push({
            id: r[0], gid: String(r[0]), name: String(r[1] || 'Game'),
            cover: r[4] ? EP + '/ps5/cover/' + r[0] + '.webp' : coverBase + r[0] + '.png',
            url: htmlBase + file
          });
        });
        if (!out.length) throw new Error('empty');
        out.sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
        return out;
      });
    }
    // daknux (PS5-Net2 json games): zones.json read live; {HTML_URL}/ and {COVER_URL}/ point at the daknux repos
    var dkHtml = CDN + DK_HTML + '/', dkCovers = CDN + DK_COVERS + '/';
    return zones(ZONES_DK).then(function (dk) {
      var out = [];
      dk.forEach(function (g) {
        var url = String(g.url), name = String(g.name);
        if (g.id < 0 || name.indexOf('[!]') === 0 || url.indexOf('{HTML_URL}/') !== 0) return;
        var file = url.slice(11);
        if (!/^[\w.-]+$/.test(file)) return;
        var cover = typeof g.cover === 'string' ? g.cover.replace('{COVER_URL}/', dkCovers) : '';
        out.push({ id: g.id, name: name, cover: cover, url: dkHtml + file });
      });
      if (!out.length) throw new Error('empty');
      out.sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
      return out;
    });
  };

  // ---- Chicken Kings Vault (WanoCapy/ChickenKingsVault): games.js holds the whole list as html
  // (<a class="game-link" href="gamefiles/x.html"><img src="gameimages/x.png"><div>Name</div></a>) ----
  var seg = function (v) { return encodeURIComponent(String(v)); };
  var safePath = function (p) {
    p = String(p || '').replace(/^\/+/, '').split('?')[0];
    return p && !/(^|\/)\.\.?(\/|$)/.test(p) ? p : '';
  };
  var buildCvault = function () {
    if (!EP) return Promise.reject(new Error('needs the Aurora server'));
    var repo = 'gh/WanoCapy/ChickenKingsVault@main', cdn = EP + '/cdn/' + repo + '/', play = EP + '/play/' + repo + '/';
    return fget(cdn + 'games.js').then(function (r) { return r.text(); }).then(function (text) {
      var a = text.indexOf('`'), b = text.lastIndexOf('`');
      if (a < 0 || b <= a) throw new Error('empty');
      var doc = new DOMParser().parseFromString(text.slice(a + 1, b), 'text/html');
      var out = [], seen = {};
      Array.prototype.forEach.call(doc.querySelectorAll('a.game-link'), function (el) {
        var href = safePath(el.getAttribute('href')), img = el.querySelector('img'), d = el.querySelector('div');
        var cover = img ? safePath(img.getAttribute('src')) : '';
        if (!href || !/\.html?$/i.test(href) || seen[href]) return;
        seen[href] = 1;
        out.push({
          id: href, name: String((d && d.textContent) || href).trim(),
          cover: cover ? cdn + cover.split('/').map(seg).join('/') : '',
          url: play + href.split('/').map(seg).join('/'), play: true
        });
      });
      if (!out.length) throw new Error('empty');
      return out;
    });
  };

  // ---- gmshelf lists (github.com/gmshelf): <repo>.json is a list of { name, img, url } with paths from
  // the repository root. Games run from the server's /play route, so their own files load with real
  // types. Where the list has no cover (a placeholder), covers/<game folder or file>.<ext> is tried. ----
  var buildGmshelf = function (src) {
    if (!EP) return Promise.reject(new Error('needs the Aurora server'));
    var repo = 'gh/' + src.repo + '@main', cdn = EP + '/cdn/' + repo + '/', play = EP + '/play/' + repo + '/';
    return getJSON(cdn + src.file).then(function (j) {
      var rows = Array.isArray(j) ? j : (j && j.games) || [];
      var out = [];
      rows.forEach(function (e) {
        var url = e && safePath(e.url);
        if (!url || !e.name) return;
        var parts = url.split('/'), key = /^index\.html?$/i.test(parts[parts.length - 1]) && parts.length > 2 ? parts[parts.length - 2] : parts[parts.length - 1].replace(/\.[^.]+$/, '');
        var img = e.img && !/placeholder/i.test(e.img) ? safePath(e.img) : '';
        var covers = [];
        if (img) covers.push(cdn + img.split('/').map(seg).join('/'));
        ['webp', 'jpg', 'png', 'jpeg'].forEach(function (x) { covers.push(cdn + src.covers + '/' + seg(key) + '.' + x); });
        out.push({ id: url, name: String(e.name), cover: covers.shift(), covers: covers, url: play + url.split('/').map(seg).join('/'), play: true });
      });
      if (!out.length) throw new Error('empty');
      return out;
    });
  };

  // ---- Polar: a list of embeddable games, kept on this server ----
  var buildPolar = function (key) {
    if (!EP) return Promise.reject(new Error('needs the Aurora server'));
    return getJSON(EP + '/polar/' + key).then(function (rows) {
      var out = [];
      (Array.isArray(rows) ? rows : []).forEach(function (r) {
        if (!r || !r[0] || !r[2]) return;
        out.push({ id: r[2], name: String(r[0]), cover: r[1] || '', url: String(r[2]), external: true });
      });
      if (!out.length) throw new Error('empty');
      return out;
    });
  };

  // ---- Selenite: data/games.json and data/apps.json in the GitLab repository. Each entry is
  // { name, image, directory }. Selenite keeps the games in semag/<directory>/ and the apps in
  // sppa/<directory>/ (page: index.html, cover: <image>). Games come first, then the apps. ----
  var buildSelenite = function () {
    if (!EP) return Promise.reject(new Error('needs the Aurora server'));
    var cdn = EP + '/cdn/' + SELENITE + '/', play = EP + '/play/' + SELENITE + '/';
    var seg = function (v) { return encodeURIComponent(String(v)); };
    var read = function (file, folder) {
      return getJSON(cdn + 'data/' + file).then(function (arr) {
        var out = [];
        (Array.isArray(arr) ? arr : []).forEach(function (e) {
          if (!e || !e.name || !e.directory) return;
          var dir = String(e.directory).replace(/^\/+|\/+$/g, '');
          if (!dir || /(^|\/)\.\.?(\/|$)/.test(dir)) return;
          var base = folder + '/' + dir.split('/').map(seg).join('/') + '/';
          out.push({
            id: folder + '/' + dir,
            name: String(e.name),
            cover: e.image ? cdn + base + String(e.image).split('/').map(seg).join('/') : '',
            url: play + base + 'index.html',
            play: true
          });
        });
        return out;
      });
    };
    return Promise.all([
      read('games.json', 'semag'),
      read('apps.json', 'sppa').catch(function () { return []; })   // the apps are a bonus: games still load without them
    ]).then(function (r) {
      var out = r[0].concat(r[1]);
      if (!out.length) throw new Error('empty');
      return out;
    });
  };

  // ---- loading: the list is fetched in the background as soon as the page opens (so it is ready
  // before Games is), kept in this browser, and shown from there instantly next time ----
  var STORE = 'au-games-list-v3:';
  var readStore = function (name) {
    try { var j = JSON.parse(localStorage.getItem(STORE + name) || 'null'); return Array.isArray(j) && j.length ? j : null; } catch (e) { return null; }
  };
  var writeStore = function (name, l) { try { localStorage.setItem(STORE + name, JSON.stringify(l)); } catch (e) {} };
  var pend = {};
  var fetchList = function (i) {
    var src = SOURCES[i];
    return pend[i] || (pend[i] = (src.mode === 'polar' ? buildPolar(src.key) : src.mode === 'selenite' ? buildSelenite() : src.mode === 'cvault' ? buildCvault() : src.mode === 'gmshelf' ? buildGmshelf(src) : build(src.mode)).then(function (l) {
      cache[i] = l;
      if (src.mode !== 'polar') writeStore(src.name, l);
      return l;
    }).catch(function (e) { delete pend[i]; throw e; }));
  };
  var load = function () {
    var i = Number(srcSel.value), src = SOURCES[i];
    if (cache[i]) { list = cache[i]; render(); return; }
    var saved = src.mode === 'polar' ? null : readStore(src.name);
    if (saved) {
      // show the saved copy right away, then quietly refresh it
      cache[i] = list = saved; render();
      fetchList(i).then(function (l) {
        if (Number(srcSel.value) === i && l.length !== saved.length && view.scrollTop < 40 && player.hidden) { list = l; render(); }
      }).catch(function () {});
      return;
    }
    list = []; grid.textContent = ''; status.textContent = 'Loading games…';
    fetchList(i).then(function (l) {
      if (Number(srcSel.value) === i) { list = l; render(); }
    }).catch(function (e) {
      if (Number(srcSel.value) === i) status.textContent = 'Could not load the game list (' + (e && e.message ? e.message : 'blocked') + '). It may be blocked on this network.';
    });
  };
  // start fetching the first list now, while the page is idle
  (window.requestIdleCallback || function (f) { return setTimeout(f, 300); })(function () {
    var i = Number(srcSel.value);
    if (!cache[i] && SOURCES[i] && SOURCES[i].mode !== 'polar') fetchList(i).catch(function () {});
  });
  // the first Games visit might already have happened before the script ran
  if (pane.classList.contains('au-on')) load();

  // ---- the player: the game fills the whole page, with a small floating bar on top
  // (Back, title, favorite, reload, fullscreen) ----
  var pill = document.createElement('div');
  pill.className = 'ag-pill';
  var backBtn = $('ag-back'), titleEl = $('ag-title'), fullBtn = $('ag-full');
  var pfav = document.createElement('button'), prel = document.createElement('button');
  pfav.type = prel.type = 'button';
  pfav.id = 'ag-pfav'; pfav.title = pfav.ariaLabel = 'Favorite';
  prel.id = 'ag-reload'; prel.title = prel.ariaLabel = 'Reload game';
  prel.innerHTML = '<i class="fas fa-redo-alt" aria-hidden="true"></i>';
  backBtn.innerHTML = '<i class="fas fa-arrow-left" aria-hidden="true"></i><span>Back</span>';
  fullBtn.innerHTML = '<i class="fas fa-expand" aria-hidden="true"></i>';
  pill.append(backBtn, titleEl, pfav, prel, fullBtn);
  player.append(pill);
  var favIcon = favBtn.querySelector('i'); if (favIcon) favIcon.className = 'far fa-star';
  var syncPillStar = function () {
    var on = Boolean(curGame && favs[favKey(curGame)]);
    pfav.classList.toggle('ag-on', on); pfav.innerHTML = starHTML(on);
  };
  pfav.onclick = function () { if (curGame) toggleFav(curGame); };
  prel.onclick = function () { if (curGame) play(curGame); };
  fullBtn.onclick = function () { var el = player.requestFullscreen ? player : frame; if (el.requestFullscreen) el.requestFullscreen(); };

  var play = function (g) {
    curGame = g; syncPillStar();
    // an embeddable game from another site (the Polar lists): open it as a normal tab, so it loads
    // through the proxy like any other site
    if (g.external && !/^https:\/\/cdn\.htmlgames\.com\/embed\.js\?/i.test(g.url)) { window.dispatchEvent(new CustomEvent('au-open', { detail: g.url })); return; }
    // HTMLGames hands out a small script that draws the game: run it in the player
    if (g.external) {
      $('ag-title').textContent = g.name;
      window.dispatchEvent(new CustomEvent('au-activity', { detail: { source: 'games', detail: g.name } }));
      view.hidden = true; player.hidden = false;
      frame.removeAttribute('src');
      frame.srcdoc = '<!doctype html><body style="margin:0;background:#000;display:flex;align-items:center;justify-content:center;min-height:100vh"><script src="' + g.url.replace(/"/g, '%22') + '"><\/script>';
      return;
    }
    // a multi-file game served by this server (Selenite): it loads straight into the player
    if (g.play) {
      $('ag-title').textContent = g.name;
      window.dispatchEvent(new CustomEvent('au-activity', { detail: { source: 'games', detail: g.name } }));
      view.hidden = true; player.hidden = false;
      frame.removeAttribute('srcdoc');
      frame.src = g.url;
      return;
    }
    // not a game page (for example a Discord invite): open it as a normal tab
    if (!/\.html?($|\?)/i.test(g.url)) { window.dispatchEvent(new CustomEvent('au-open', { detail: g.url })); return; }
    $('ag-title').textContent = g.name;
    window.dispatchEvent(new CustomEvent('au-activity', { detail: { source: 'games', detail: g.name } }));
    view.hidden = true; player.hidden = false;
    frame.removeAttribute('src');
    fget(g.url).catch(function (e) {
      // the page may have been renamed in the repository: look up its real file name
      if (!g.gid) throw e;
      return files().then(function (f) {
        var h = pick(f.html[g.gid], baseName(g.url));
        if (!h) throw e;
        return fget(CDN + HTML_REPO + '/' + h);
      });
    }).then(function (r) { return r.text(); }).then(function (html) {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      frame.src = blobUrl;
    }).catch(function (e) { frame.srcdoc = '<body style="background:#000;color:#8ea298;font:15px system-ui;padding:24px">Could not load this game (' + String(e && e.message || e).replace(/</g, '') + ').<br><br>' + g.url.replace(/</g, '') + '</body>'; });
  };
  var stop = function () {
    frame.removeAttribute('src'); frame.removeAttribute('srcdoc');
    if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
    player.hidden = true; view.hidden = false; curGame = null;
    window.dispatchEvent(new CustomEvent('au-activity', { detail: { source: 'games', detail: null } }));
  };
  $('ag-back').onclick = stop;
  // leaving the Games page stops the game
  window.addEventListener('au-view-change', function (e) { if (e.detail !== 'games') stop(); else if (!list.length && !cache[srcSel.value]) load(); });

  allBtn.onclick = function () { onlyFavs = false; allBtn.classList.add('ag-on'); favBtn.classList.remove('ag-on'); render(); };
  favBtn.onclick = function () { onlyFavs = true; favBtn.classList.add('ag-on'); allBtn.classList.remove('ag-on'); render(); };
  srcSel.onchange = load;
  var t = 0;
  search.oninput = function () { clearTimeout(t); t = setTimeout(render, 150); };
})();
