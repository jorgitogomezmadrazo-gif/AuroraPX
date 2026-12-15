/* Music page (aurora://music). A Cherri-style player on the x8rr/music server:
   Browse, Search, Your Library (liked songs, playlists, your taste), album and artist pages, a bottom player bar,
   a full-screen Now Playing view (blurred cover, synced lyrics, equalizer, queue).
   Everything goes through Aurora's /api/music relay (src/server/music). Classes are `cm-*` on purpose: aurora-manga.css
   owns `am-*`, and both sheets are on the same page. The toolbar's now-playing island (frame.js) talks to this page
   through window.__auMusic (state, toggle, next, prev, seek, mute, open) and the au-music-state / au-music-tick events. */
(function () {
  var pane = document.getElementById('au-music');
  if (!pane) return;
  var EP = (pane.getAttribute('data-endpoint') || '').replace(/\/+$/, '');

  // ---------- tiny helpers ----------
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  var store = {
    get: function (k, d) { try { var v = JSON.parse(localStorage.getItem('au-music-' + k)); return v == null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('au-music-' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var api = function (path) {
    return fetch(EP + path).then(function (r) {
      if (r.ok) return r.json();
      return r.json().catch(function () { return {}; }).then(function (j) { throw new Error((j && j.error) || ('HTTP ' + r.status)); });
    });
  };
  // artwork goes through the server's cache; if that fails the original address is tried
  var art = function (u) { return u ? EP + '/api/music/art?u=' + encodeURIComponent(u) : ''; };
  var imgTag = function (u, cls) {
    /* small covers get their size inline too, so a missing stylesheet rule can never blow one up to full width */
    var lock = (cls === 'cm-rimg' || cls === 'cm-bimg') ? ' style="width:42px;height:42px;max-width:42px;flex:none;object-fit:cover"' : ' style="max-width:100%"';
    return '<img class="' + (cls || '') + '"' + lock + ' loading="lazy" decoding="async" alt="" src="' + esc(art(u)) + '" data-raw="' + esc(u || '') + '">';
  };
  pane.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IMG' && t.dataset.raw && !t.dataset.tried) { t.dataset.tried = '1'; t.src = t.dataset.raw; }
    else if (t && t.tagName === 'IMG') t.style.visibility = 'hidden';
  }, true);
  var ic = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zM9.5 12 18 6v12z" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M16 6h2v12h-2zM6 18V6l8.5 6z" fill="currentColor"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
    lib: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4v16M9 4v16M14 6l5 14-3 1-5-14z"/></svg>',
    queue: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h13M3 12h13M3 18h8M18 14v6l4-3z"/></svg>',
    lyrics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>',
    eq: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    flame: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.2-.2-4.2 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.5-2.4 1.5-3.5.3.8 1 1.5 2 1.5z"/></svg>',
    disc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    chevl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    chevr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>'
  };
  var EQBARS = '<span class="cm-eq" aria-hidden="true"><i></i><i></i><i></i></span>';

  // ---------- layout ----------
  pane.innerHTML =
    '<div class="cm-app">' +
    '<aside class="cm-side">' +
    '<div class="cm-brand">Music</div>' +
    '<nav class="cm-nav">' +
    '<button data-nav="browse" class="cm-on">' + ic.home + '<span>Browse</span></button>' +
    '<button data-nav="search">' + ic.search + '<span>Search</span></button>' +
    '<button data-nav="library">' + ic.lib + '<span>Your Library</span></button>' +
    '</nav>' +
    '<div class="cm-plhead"><span>Playlists</span><button id="cm-newpl" title="New playlist" aria-label="New playlist">' + ic.plus + '</button></div>' +
    '<div class="cm-pls" id="cm-pls"></div>' +
    '</aside>' +
    '<main class="cm-main" id="cm-main"><div class="cm-top"><button id="cm-back" class="cm-icon" title="Back" aria-label="Back">' + ic.back + '</button><div class="cm-search"><span>' + ic.search + '</span><input id="cm-q" type="text" placeholder="What do you want to listen to?" spellcheck="false" autocomplete="off"></div></div><div class="cm-view" id="cm-view"></div></main>' +
    '<div class="cm-bar" id="cm-bar">' +
    '<div class="cm-now" id="cm-bnow"></div>' +
    '<div class="cm-ctl">' +
    '<div class="cm-btns">' +
    '<button id="cm-shuf" class="cm-icon" title="Shuffle" aria-label="Shuffle">' + ic.shuffle + '</button>' +
    '<button id="cm-prev" class="cm-icon" title="Previous" aria-label="Previous">' + ic.prev + '</button>' +
    '<button id="cm-pp" class="cm-pp" title="Play / pause" aria-label="Play or pause">' + ic.play + '</button>' +
    '<button id="cm-next" class="cm-icon" title="Next" aria-label="Next">' + ic.next + '</button>' +
    '<button id="cm-rep" class="cm-icon" title="Repeat" aria-label="Repeat">' + ic.repeat + '</button>' +
    '</div>' +
    '<div class="cm-seek"><span id="cm-cur">0:00</span><input id="cm-seek" type="range" min="0" max="1000" value="0" aria-label="Seek"><span id="cm-dur">0:00</span></div>' +
    '</div>' +
    '<div class="cm-right">' +
    '<button id="cm-bq" class="cm-icon" title="Queue" aria-label="Queue">' + ic.queue + '</button>' +
    '<span class="cm-volico">' + ic.vol + '</span><input id="cm-vol" type="range" min="0" max="100" value="80" aria-label="Volume">' +
    '</div>' +
    '</div>' +
    '<section class="cm-full" id="cm-full" hidden>' +
    '<div class="cm-fbg" id="cm-fbg"></div>' +
    '<div class="cm-ftop"><button id="cm-fclose" class="cm-icon" title="Close" aria-label="Close">' + ic.down + '</button>' +
    '<div class="cm-ftabs"><button data-ft="lyrics" title="Lyrics" aria-label="Lyrics">' + ic.lyrics + '</button><button data-ft="eq" title="Equalizer" aria-label="Equalizer">' + ic.eq + '</button><button data-ft="queue" title="Queue" aria-label="Queue">' + ic.queue + '</button></div></div>' +
    '<div class="cm-fbody"><div class="cm-fleft" id="cm-fleft"></div><div class="cm-fside" id="cm-fside"></div></div>' +
    '</section>' +
    '<div class="cm-toast" id="cm-toast" role="status"></div>' +
    '</div>';
  var $ = function (id) { return document.getElementById(id); };
  var main = $('cm-main'), viewEl = $('cm-view'), q = $('cm-q');
  var audio = new Audio(); audio.preload = 'auto';
  audio.volume = store.get('vol', 0.8); $('cm-vol').value = Math.round(audio.volume * 100);

  var toastT;
  var toast = function (m) { var t = $('cm-toast'); t.textContent = m; t.classList.add('cm-show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('cm-show'); }, 2600); };

  // ---------- state ----------
  var S = {
    queue: store.get('queue', []), idx: store.get('idx', -1), shuffle: store.get('shuffle', false), repeat: store.get('repeat', 0),
    liked: store.get('liked', []), pls: store.get('pls', {}), recent: store.get('recent', []),
    plays: store.get('plays', {}), tplays: store.get('tplays', {}),   // artist / song -> { n, name | t }, for "Your taste"
    hist: [], view: null, fside: 'lyrics', lyr: null, lyrKey: ''
  };
  var cur = function () { return S.queue[S.idx] || null; };
  var persist = function () { store.set('queue', S.queue.slice(0, 200)); store.set('idx', S.idx); store.set('liked', S.liked); store.set('pls', S.pls); store.set('recent', S.recent.slice(0, 30)); store.set('plays', S.plays); store.set('tplays', S.tplays); };
  var tid = function (t) { return String(t.id); };
  var isLiked = function (t) { return S.liked.some(function (x) { return tid(x) === tid(t); }); };
  var slim = function (t) { return { id: t.id, title: t.title, artist: t.artist, artistId: t.artistId, album: t.album, albumId: t.albumId, artwork: t.artwork, duration: t.duration, isrc: t.isrc, source: t.source, explicit: t.explicit }; };
  var tracksById = {};   // tracks currently on screen, by data-t index key
  var reg = function (list) { return list.map(function (t) { var k = 't' + Math.random().toString(36).slice(2, 9); tracksById[k] = t; return k; }); };

  // ---------- rendering ----------
  var trackRow = function (t, k, n, ctx) {
    return '<div class="cm-row' + nowCls(t) + '" data-k="' + k + '" data-ctx="' + ctx + '" data-tid="' + esc(tid(t)) + '">' +
      '<span class="cm-n">' + (n != null ? n : '') + EQBARS + '</span>' + imgTag(t.artwork, 'cm-rimg') +
      '<div class="cm-rmeta"><b>' + esc(t.title) + (t.explicit ? ' <i class="cm-e">E</i>' : '') + '</b><small>' + esc(t.artist || '') + '</small></div>' +
      '<span class="cm-ralb">' + (t.albumId ? '<a data-album="' + t.albumId + '">' + esc(t.album || '') + '</a>' : esc(t.album || '')) + '</span>' +
      '<button class="cm-heart' + (isLiked(t) ? ' cm-on' : '') + '" data-like="' + k + '" title="Like" aria-label="Like">' + ic.heart + '</button>' +
      '<span class="cm-rdur">' + fmt(t.duration) + '</span>' +
      '<button class="cm-icon cm-rmore" data-more="' + k + '" title="More" aria-label="More">' + ic.more + '</button></div>';
  };
  var albumCard = function (a) {
    return '<div class="cm-card" role="button" tabindex="0" data-album="' + a.id + '">' + imgTag(a.cover, 'cm-cimg') + '<b>' + esc(a.title) + '</b><small>' + esc((a.artist && a.artist.name) || '') + (a.releaseDate ? ' · ' + esc(String(a.releaseDate).slice(0, 4)) : '') + '</small></div>';
  };
  var trackCard = function (t, k, ctx) {
    return '<div class="cm-card' + nowCls(t) + '" role="button" tabindex="0" data-k="' + k + '" data-ctx="' + ctx + '" data-tid="' + esc(tid(t)) + '">' + imgTag(t.artwork, 'cm-cimg') + EQBARS +
      '<button class="cm-cmore" data-more="' + k + '" title="More" aria-label="More">' + ic.more + '</button><b>' + esc(t.title) + '</b><small>' + esc(t.artist || '') + '</small></div>';
  };
  var artistCard = function (a) {
    return '<div class="cm-card cm-art" role="button" tabindex="0" data-artist="' + a.id + '">' + imgTag(a.picture, 'cm-cimg cm-round') + '<b>' + esc(a.name) + '</b><small>Artist</small></div>';
  };
  // the song that is playing gets the pink border / title / equalizer (nowCls at render time, markNow when it changes)
  var nowCls = function (t) { var c = S.queue[S.idx]; return c && t && tid(c) === tid(t) ? ' cm-nowp' : ''; };
  var markNow = function () {
    var c = S.queue[S.idx], id = c ? tid(c) : null;
    Array.prototype.forEach.call(pane.querySelectorAll('[data-tid]'), function (el) { el.classList.toggle('cm-nowp', el.getAttribute('data-tid') === id); });
  };
  var cover = function (list, cls) {
    list = list || [];
    var arts = list.filter(function (t) { return t && t.artwork; });
    if (arts.length >= 4) return '<div class="' + cls + ' cm-mosaic">' + arts.slice(0, 4).map(function (t) { return imgTag(t.artwork, ''); }).join('') + '</div>';
    if (arts.length) return imgTag(arts[0].artwork, cls);
    return '<div class="' + cls + ' cm-plart">' + ic.note + '</div>';
  };
  var spinner = '<div class="cm-load"><i></i></div>';
  var empty = function (m) { return '<div class="cm-empty">' + esc(m) + '</div>'; };
  var failed = function (e) { return '<div class="cm-empty">Could not load this.<br>' + esc(e && e.message || e) + '</div>'; };
  var ctxLists = {};   // ctx id -> array of tracks, so a row click queues the whole list
  var setCtx = function (name, list) { ctxLists[name] = list; };

  // ---------- views ----------
  var ROWS = [['hits', 'Top Hits'], ['pop', 'Pop'], ['hiphop', 'Hip-Hop'], ['indie', 'Indie'], ['rock', 'Rock'], ['rnb', 'R&B'], ['latin', 'Latin'], ['electronic', 'Electronic'], ['kpop', 'K-Pop'], ['chill', 'Chill']];
  var shelf = function (title, inner, icon) {
    return '<section class="cm-shelf"><div class="cm-shead">' + (icon || '') + '<h2>' + esc(title) + '</h2><div class="cm-arrows"><button data-scroll="-1" aria-label="Scroll left">' + ic.chevl + '</button><button data-scroll="1" aria-label="Scroll right">' + ic.chevr + '</button></div></div><div class="cm-hscroll">' + inner + '</div></section>';
  };
  var ROWICON = { hits: ic.flame, pop: ic.spark, hiphop: ic.flame, indie: ic.spark, rock: ic.flame, rnb: ic.spark, latin: ic.flame, electronic: ic.spark, kpop: ic.spark, chill: ic.spark };
  var views = {
    browse: function () {
      var token = ++navToken;
      viewEl.innerHTML = spinner;
      var recent = S.recent.length ? (function () {
        var ks = reg(S.recent); setCtx('recent', S.recent);
        return shelf('Recently played', S.recent.slice(0, 14).map(function (t, i) { return trackCard(t, ks[i], 'recent'); }).join(''), ic.clock);
      })() : '';
      return api('/api/music/browse').then(function (b) {
        if (token !== navToken) return;
        var html = recent;
        if (b.albums && b.albums.length) html += shelf('New albums', b.albums.map(albumCard).join(''), ic.disc);
        ROWS.forEach(function (r) {
          var list = (b.rows && b.rows[r[0]]) || [];
          if (!list.length) return;
          setCtx('row-' + r[0], list);
          var ks = reg(list);
          html += shelf(r[1], list.map(function (t, i) { return trackCard(t, ks[i], 'row-' + r[0]); }).join(''), ROWICON[r[0]]);
        });
        viewEl.innerHTML = '<h1 class="cm-h1">Browse</h1>' + (html || empty('Nothing to show yet.'));
      }).catch(function (e) { if (token === navToken) viewEl.innerHTML = '<h1 class="cm-h1">Browse</h1>' + recent + failed(e); });
    },
    search: function (arg) {
      var token = ++navToken, term = String(arg || '').trim();
      q.value = term;
      if (!term) { viewEl.innerHTML = '<h1 class="cm-h1">Search</h1>' + empty('Start typing to search.'); return; }
      viewEl.innerHTML = '<h1 class="cm-h1">Results for “' + esc(term) + '”</h1>' + spinner;
      return api('/api/music/search?limit=30&q=' + encodeURIComponent(term)).then(function (r) {
        if (token !== navToken) return;
        var html = '<h1 class="cm-h1">Results for “' + esc(term) + '”</h1>';
        if (r.artists && r.artists.length) html += shelf('Artists', r.artists.map(artistCard).join(''));
        if (r.albums && r.albums.length) html += shelf('Albums', r.albums.map(albumCard).join(''));
        var items = r.items || [];
        setCtx('search', items);
        /* phones have no hover, so get the top two results ready as soon as they show */
        setTimeout(function () { if (typeof warm === 'function') items.slice(0, 2).forEach(function (t, i) { setTimeout(function () { warm(t); }, i * 700); }); }, 400);
        var ks = reg(items);
        html += '<section class="cm-shelf"><h2>Tracks</h2>' + (items.length ? '<div class="cm-list">' + items.map(function (t, i) { return trackRow(t, ks[i], i + 1, 'search'); }).join('') + '</div>' : empty('No tracks found.')) + '</section>';
        viewEl.innerHTML = html;
      }).catch(function (e) { if (token === navToken) viewEl.innerHTML = '<h1 class="cm-h1">Search</h1>' + failed(e); });
    },
    library: function () {
      var names = Object.keys(S.pls);
      var html = '<h1 class="cm-h1">Your Library</h1><div class="cm-actions"><button class="cm-pill cm-hot" id="cm-lib-new">' + ic.plus + ' Create playlist</button></div>';
      html += '<div class="cm-hscroll cm-libcards"><div class="cm-card" role="button" tabindex="0" data-view="liked"><div class="cm-cimg cm-likedart">' + ic.heart + '</div><b>Liked Songs</b><small>' + S.liked.length + ' songs</small></div>' +
        names.map(function (n) { return '<div class="cm-card" role="button" tabindex="0" data-view="pl:' + esc(n) + '">' + cover(S.pls[n], 'cm-cimg') + '<b>' + esc(n) + '</b><small>' + S.pls[n].length + ' songs</small></div>'; }).join('') + '</div>';
      if (S.recent.length) {
        setCtx('recent', S.recent); var ks = reg(S.recent);
        html += shelf('Recently played', S.recent.slice(0, 14).map(function (t, i) { return trackCard(t, ks[i], 'recent'); }).join(''), ic.clock);
      }
      // your taste: what you play most (counted on this device)
      var top = function (obj) { return Object.keys(obj).map(function (k) { return obj[k]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 5); };
      var ta = top(S.plays), ts = top(S.tplays);
      var trows = function (list, name) { return list.map(function (x) { return '<div class="cm-trow"><b>' + esc(name(x)) + '</b><span>' + x.n + (x.n === 1 ? ' play' : ' plays') + '</span></div>'; }).join(''); };
      html += '<section class="cm-shelf"><div class="cm-sechead"><h2>' + ic.spark + 'Your taste</h2>' + (ta.length ? '<button class="cm-pill cm-soft" id="cm-clearhist">Clear listening history</button>' : '') + '</div>' +
        (ta.length ? '<div class="cm-taste"><div><h3>Top artists</h3>' + trows(ta, function (x) { return x.name; }) + '</div><div><h3>Top songs</h3>' + trows(ts, function (x) { return x.t.title; }) + '</div></div>'
          : '<div class="cm-tnone">Play a few songs and your top artists and songs will show up here.</div>') + '</section>';
      setCtx('liked', S.liked);
      var lk = S.liked.slice(0, 10), lks = reg(lk);
      html += '<section class="cm-shelf"><div class="cm-sechead"><h2>' + ic.heart + 'Liked Songs <em>' + S.liked.length + '</em></h2>' + (S.liked.length > 10 ? '<button class="cm-pill" data-view="liked">See all</button>' : '') + '</div>' +
        (lk.length ? '<div class="cm-list">' + lk.map(function (t, i) { return trackRow(t, lks[i], i + 1, 'liked'); }).join('') + '</div>' : '<div class="cm-empty">Nothing here yet. Heart a track to save it.</div>') + '</section>';
      viewEl.innerHTML = html;
    },
    liked: function () { listPage('Liked Songs', S.liked, 'liked', 'Songs you hearted will show up here.'); },
    pl: function (name) {
      var list = S.pls[name];
      if (!list) { viewEl.innerHTML = empty('That playlist is gone.'); return; }
      listPage(name, list, 'pl:' + name, 'This playlist is empty. Use ••• on any song to add it.', name);
    },
    album: function (id) {
      var token = ++navToken; viewEl.innerHTML = spinner;
      return api('/api/music/album/' + encodeURIComponent(id)).then(function (r) {
        if (token !== navToken) return;
        var a = r.album || {}, tracks = r.tracks || [];
        setCtx('album-' + id, tracks); var ks = reg(tracks);
        var total = tracks.reduce(function (s, t) { return s + (t.duration || 0); }, 0);
        viewEl.innerHTML = '<div class="cm-hero">' + imgTag(a.cover, 'cm-himg') + '<div><small>' + esc(a.type || 'Album') + '</small><h1>' + esc(a.title) + '</h1>' +
          '<p>' + (a.artist && a.artist.id ? '<a data-artist="' + a.artist.id + '">' + esc(a.artist.name) + '</a>' : esc((a.artist && a.artist.name) || '')) + (a.releaseDate ? ' · ' + esc(String(a.releaseDate).slice(0, 4)) : '') + ' · ' + tracks.length + ' songs, ' + Math.round(total / 60) + ' min</p>' +
          '<div class="cm-actions"><button class="cm-pill cm-hot" data-playall="album-' + id + '">' + ic.play + ' Play</button><button class="cm-pill" data-shuf="album-' + id + '">' + ic.shuffle + ' Shuffle</button></div></div></div>' +
          '<div class="cm-list">' + tracks.map(function (t, i) { return trackRow(t, ks[i], i + 1, 'album-' + id); }).join('') + '</div>';
      }).catch(function (e) { if (token === navToken) viewEl.innerHTML = failed(e); });
    },
    artist: function (id) {
      var token = ++navToken; viewEl.innerHTML = spinner;
      return api('/api/music/artist/' + encodeURIComponent(id)).then(function (r) {
        if (token !== navToken) return;
        var a = r.artist || {}, tracks = r.tracks || [];
        setCtx('artist-' + id, tracks); var ks = reg(tracks);
        viewEl.innerHTML = '<div class="cm-hero">' + imgTag(a.picture, 'cm-himg cm-round') + '<div><small>Artist</small><h1>' + esc(a.name) + '</h1><div class="cm-actions"><button class="cm-pill cm-hot" data-playall="artist-' + id + '">' + ic.play + ' Play</button><button class="cm-pill" data-shuf="artist-' + id + '">' + ic.shuffle + ' Shuffle</button></div></div></div>' +
          (tracks.length ? '<section class="cm-shelf"><h2>Popular</h2><div class="cm-list">' + tracks.slice(0, 8).map(function (t, i) { return trackRow(t, ks[i], i + 1, 'artist-' + id); }).join('') + '</div></section>' : '') +
          (r.albums && r.albums.length ? shelf('Albums', r.albums.map(albumCard).join('')) : '') +
          (r.eps && r.eps.length ? shelf('Singles & EPs', r.eps.map(albumCard).join('')) : '');
      }).catch(function (e) { if (token === navToken) viewEl.innerHTML = failed(e); });
    }
  };
  var listPage = function (title, list, ctx, none, plName) {
    setCtx(ctx, list); var ks = reg(list);
    viewEl.innerHTML = '<div class="cm-hero"><div class="cm-himg ' + (ctx === 'liked' ? 'cm-likedart' : 'cm-plart') + '">' + (ctx === 'liked' ? ic.heart : ic.note) + '</div><div><small>' + (ctx === 'liked' ? 'Playlist' : 'Your playlist') + '</small><h1>' + esc(title) + '</h1><p>' + list.length + ' songs</p>' +
      '<div class="cm-actions"><button class="cm-pill cm-hot" data-playall="' + esc(ctx) + '">' + ic.play + ' Play</button><button class="cm-pill" data-shuf="' + esc(ctx) + '">' + ic.shuffle + ' Shuffle</button>' +
      (plName ? '<button class="cm-pill" id="cm-delpl" data-name="' + esc(plName) + '">Delete</button>' : '') + '</div></div></div>' +
      (list.length ? '<div class="cm-list">' + list.map(function (t, i) { return trackRow(t, ks[i], i + 1, ctx); }).join('') + '</div>' : empty(none));
  };

  // ---------- navigation ----------
  var navToken = 0;
  var show = function (name, arg, noHist) {
    if (!noHist && S.view) S.hist.push(S.view);
    if (S.hist.length > 40) S.hist.shift();
    S.view = [name, arg];
    Array.prototype.forEach.call(pane.querySelectorAll('.cm-nav button'), function (b) {
      var on = b.getAttribute('data-nav') === (name === 'search' ? 'search' : name === 'library' || name === 'liked' || name === 'pl' ? 'library' : name === 'browse' ? 'browse' : '');
      b.classList.toggle('cm-on', on);
    });
    main.scrollTop = 0; viewEl.scrollTop = 0;
    $('cm-back').style.visibility = S.hist.length ? 'visible' : 'hidden';
    views[name](arg);
  };
  var goBack = function () { var p = S.hist.pop(); if (p) show(p[0], p[1], true); };
  $('cm-back').onclick = goBack;
  Array.prototype.forEach.call(pane.querySelectorAll('.cm-nav button'), function (b) {
    b.onclick = function () { var n = b.getAttribute('data-nav'); if (n === 'search') { show('search', ''); q.focus(); } else show(n); };
  });
  var qT;
  q.addEventListener('input', function () {
    clearTimeout(qT);
    qT = setTimeout(function () { var v = q.value.trim(); if (v) { if (S.view && S.view[0] === 'search') { S.view = ['search', v]; views.search(v); } else show('search', v); } }, 350);
  });
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { clearTimeout(qT); var v = q.value.trim(); if (v) show('search', v); } });

  var renderPls = function () {
    var names = Object.keys(S.pls);
    $('cm-pls').innerHTML = '<button data-view="liked"><span class="cm-plth cm-likedart">' + ic.heart + '</span><span>Liked Songs</span></button>' +
      names.map(function (n) { var f = S.pls[n].filter(function (t) { return t && t.artwork; })[0]; return '<button data-view="pl:' + esc(n) + '"><span class="cm-plth">' + (f ? imgTag(f.artwork, '') : ic.note) + '</span><span>' + esc(n) + '</span></button>'; }).join('');
  };
  renderPls();
  $('cm-pls').addEventListener('click', function (e) { var b = e.target.closest('[data-view]'); if (b) openView(b.getAttribute('data-view')); });
  var openView = function (v) { if (v === 'liked') show('liked'); else if (v.indexOf('pl:') === 0) show('pl', v.slice(3)); };
  var newPlaylist = function (first) {
    var n = (window.prompt('Playlist name') || '').trim().slice(0, 40);
    if (!n) return null;
    if (!S.pls[n]) S.pls[n] = [];
    if (first) S.pls[n].push(slim(first));
    persist(); renderPls();
    if (S.view && S.view[0] === 'library') views.library();
    return n;
  };
  $('cm-newpl').onclick = function () { newPlaylist(); };

  // ---------- context menu ----------
  var menu = null;
  var closeMenu = function () { if (menu) { menu.remove(); menu = null; } };
  var openMenu = function (btn, items) {
    closeMenu();
    menu = document.createElement('div'); menu.className = 'cm-menu';
    items.forEach(function (it) {
      if (it === '-') { menu.appendChild(document.createElement('hr')); return; }
      var b = document.createElement('button'); b.textContent = it[0]; b.onclick = function (e) { e.stopPropagation(); closeMenu(); it[1](); }; menu.appendChild(b);
    });
    pane.querySelector('.cm-app').appendChild(menu);
    var r = btn.getBoundingClientRect(), pr = pane.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(r.right - pr.left - 200, pr.width - 216)) + 'px';
    menu.style.top = Math.min(r.bottom - pr.top + 4, pr.height - menu.offsetHeight - 8) + 'px';
  };
  document.addEventListener('click', function (e) { if (menu && !menu.contains(e.target)) closeMenu(); });
  var trackMenu = function (btn, t) {
    var items = [
      ['Play next', function () { insertNext(t); toast('Playing next'); }],
      ['Add to queue', function () { S.queue.push(slim(t)); persist(); drawQueue(); toast('Added to queue'); }],
      [isLiked(t) ? 'Remove from Liked Songs' : 'Add to Liked Songs', function () { toggleLike(t); }],
      '-'
    ];
    Object.keys(S.pls).forEach(function (n) { items.push(['Add to ' + n, function () { S.pls[n].push(slim(t)); persist(); toast('Added to ' + n); }]); });
    items.push(['New playlist…', function () { if (newPlaylist(t)) toast('Playlist created'); }]);
    if (t.albumId) items.push('-', ['Go to album', function () { show('album', t.albumId); closeFull(); }]);
    if (t.artistId) items.push(['Go to artist', function () { show('artist', t.artistId); closeFull(); }]);
    openMenu(btn, items);
  };

  // ---------- clicks inside the page ----------
  var playList = function (name, start, shuffle) {
    var list = ctxLists[name] || [];
    if (!list.length) return;
    S.queue = list.map(slim);
    S.shuffle = !!shuffle || S.shuffle;
    if (shuffle) S.shuffle = true;
    var i = start != null ? start : (S.shuffle ? Math.floor(Math.random() * S.queue.length) : 0);
    playAt(i); syncModes();
  };
  viewEl.addEventListener('click', function (e) {
    var t = e.target;
    var sc = t.closest('[data-scroll]');
    if (sc) { var hs = sc.closest('.cm-shelf').querySelector('.cm-hscroll'); if (hs) hs.scrollBy({ left: Number(sc.getAttribute('data-scroll')) * Math.max(200, hs.clientWidth * 0.8), behavior: 'smooth' }); return; }
    if (t.closest('#cm-clearhist')) { S.recent = []; S.plays = {}; S.tplays = {}; persist(); toast('Listening history cleared'); views.library(); return; }
    var a = t.closest('[data-album]'); if (a && !t.closest('.cm-heart,.cm-rmore')) { e.stopPropagation(); show('album', a.getAttribute('data-album')); return; }
    a = t.closest('[data-artist]'); if (a) { show('artist', a.getAttribute('data-artist')); return; }
    a = t.closest('[data-view]'); if (a) { openView(a.getAttribute('data-view')); return; }
    a = t.closest('[data-like]'); if (a) { e.stopPropagation(); var tt = tracksById[a.getAttribute('data-like')]; if (tt) toggleLike(tt); return; }
    a = t.closest('[data-more]'); if (a) { e.stopPropagation(); var tm = tracksById[a.getAttribute('data-more')]; if (tm) trackMenu(a, tm); return; }
    a = t.closest('[data-playall]'); if (a) { playList(a.getAttribute('data-playall'), null, false); return; }
    a = t.closest('[data-shuf]'); if (a) { playList(a.getAttribute('data-shuf'), null, true); return; }
    if (t.closest('#cm-lib-new')) { newPlaylist(); return; }
    a = t.closest('#cm-delpl'); if (a) { var n = a.getAttribute('data-name'); if (window.confirm('Delete playlist "' + n + '"?')) { delete S.pls[n]; persist(); renderPls(); show('library'); } return; }
    a = t.closest('[data-k]'); if (a) {
      var trk = tracksById[a.getAttribute('data-k')], ctx = a.getAttribute('data-ctx'), list = ctxLists[ctx] || [trk];
      if (!trk) return;
      var idx = list.findIndex(function (x) { return tid(x) === tid(trk); });
      S.queue = list.map(slim); playAt(idx < 0 ? 0 : idx);
    }
  });
  viewEl.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('cm-card')) { e.preventDefault(); e.target.click(); }
  });
  var toggleLike = function (t) {
    if (isLiked(t)) S.liked = S.liked.filter(function (x) { return tid(x) !== tid(t); });
    else S.liked.unshift(slim(t));
    persist();
    Array.prototype.forEach.call(pane.querySelectorAll('.cm-heart'), function (h) {
      var tt = tracksById[h.getAttribute('data-like')]; if (tt) h.classList.toggle('cm-on', isLiked(tt));
    });
    syncLike(); renderPls();
    if (S.view && S.view[0] === 'liked') views.liked();
  };

  // ---------- playback ----------
  var altN = 0;   // 0 = first server; each retry asks the music server to start on a different download server
  var streamUrl = function (t, path) {
    var p = new URLSearchParams({ id: String(t.id) });
    if (altN && !path) p.set('alt', String(altN));
    if (t.isrc) p.set('isrc', t.isrc);
    if (t.source) p.set('source', t.source);
    if (t.title) p.set('title', t.title);
    if (t.artist) p.set('artist', t.artist);
    if (t.duration) p.set('duration', String(t.duration));
    return EP + '/api/music/' + (path || 'stream') + '?' + p;
  };
  // Ask the server to match + download a track ahead of time so pressing play is instant.
  var warmed = {};
  var warm = function (t) {
    if (!t || !t.id) return;
    var k = tid(t); if (warmed[k]) return; warmed[k] = 1;
    var n = Object.keys(warmed); if (n.length > 200) delete warmed[n[0]];
    try { fetch(streamUrl(t, 'warm'), { mode: 'no-cors' }).catch(function () {}); } catch (e) {}
  };
  var warmAhead = function () {
    for (var d = 1; d <= 2; d++) { var q = S.queue[S.idx + d]; if (q) warm(q); }
  };
  var hoverT = 0;
  var warmFrom = function (e) {
    var el = e.target.closest && e.target.closest('[data-k]'); if (!el) return;
    var trk = tracksById[el.getAttribute('data-k')]; if (!trk) return;
    clearTimeout(hoverT); hoverT = setTimeout(function () { warm(trk); }, e.type === 'pointerdown' ? 0 : 150);
  };
  pane.addEventListener('pointerover', warmFrom);
  pane.addEventListener('pointerdown', warmFrom);
  var order = [];   // shuffled play order (indexes into the queue)
  var skipBad = 0, retried = false;
  var playAt = function (i) {
    if (i < 0 || i >= S.queue.length) return;
    S.idx = i; var t = cur();
    retried = false; altN = 0; tries = 0; audio.src = streamUrl(t);
    audio.play().catch(function () {});
    armWatch(i);
    setTimeout(warmAhead, 1500);
    ensureCtx();
    S.recent = [slim(t)].concat(S.recent.filter(function (x) { return tid(x) !== tid(t); })).slice(0, 30);
    var ak = String(t.artistId || t.artist || ''), ar = S.plays[ak] || (S.plays[ak] = { n: 0, name: t.artist || 'Unknown' }); ar.n++;
    var tr = S.tplays[tid(t)] || (S.tplays[tid(t)] = { n: 0, t: slim(t) }); tr.n++;
    if (Object.keys(S.tplays).length > 120) { var keep = Object.keys(S.tplays).sort(function (a, b) { return S.tplays[b].n - S.tplays[a].n; }).slice(0, 80), nt = {}; keep.forEach(function (k) { nt[k] = S.tplays[k]; }); S.tplays = nt; }
    persist(); drawNow(); drawQueue(); loadLyrics(t); markNow();
    announce('track');
    window.dispatchEvent(new CustomEvent('au-activity', { detail: { source: 'music', detail: t.title + (t.artist ? ' – ' + t.artist : '') } }));
    mediaSession(t);
  };
  var nextIdx = function (dir) {
    var n = S.queue.length; if (!n) return -1;
    if (S.shuffle && dir > 0) {
      if (n === 1) return 0;
      var j; do { j = Math.floor(Math.random() * n); } while (j === S.idx);
      return j;
    }
    var i = S.idx + dir;
    if (i >= n) return S.repeat === 2 ? 0 : -1;
    if (i < 0) return S.repeat === 2 ? n - 1 : 0;
    return i;
  };
  var insertNext = function (t) { S.queue.splice(S.idx + 1, 0, slim(t)); persist(); drawQueue(); };
  var next = function () { var i = nextIdx(1); if (i >= 0) playAt(i); else { audio.pause(); } };
  var prev = function () { if (audio.currentTime > 4) { audio.currentTime = 0; return; } var i = nextIdx(-1); if (i >= 0) playAt(i); };
  var toggle = function () { if (!cur()) return; if (!audio.getAttribute('src')) { playAt(S.idx); return; } if (audio.paused) audio.play().catch(function () {}); else audio.pause(); };
  $('cm-pp').onclick = toggle; $('cm-next').onclick = next; $('cm-prev').onclick = prev;
  var syncModes = function () {
    $('cm-shuf').classList.toggle('cm-on', !!S.shuffle);
    $('cm-rep').classList.toggle('cm-on', S.repeat > 0);
    $('cm-rep').title = S.repeat === 1 ? 'Repeat one' : S.repeat === 2 ? 'Repeat all' : 'Repeat';
    $('cm-rep').dataset.mode = S.repeat === 1 ? '1' : '';
    store.set('shuffle', S.shuffle); store.set('repeat', S.repeat);
    drawFull();
  };
  $('cm-shuf').onclick = function () { S.shuffle = !S.shuffle; syncModes(); };
  $('cm-rep').onclick = function () { S.repeat = (S.repeat + 1) % 3; syncModes(); };
  $('cm-bq').onclick = function () { openFull('queue'); };
  var volPaint = function () { var v = $('cm-vol'); v.style.setProperty('--v', v.value + '%'); };
  $('cm-vol').oninput = function () { audio.volume = this.value / 100; store.set('vol', audio.volume); volPaint(); };
  volPaint();
  var seeking = false;
  $('cm-seek').oninput = function () { seeking = true; if (audio.duration) $('cm-cur').textContent = fmt(this.value / 1000 * audio.duration); };
  $('cm-seek').onchange = function () { if (audio.duration) audio.currentTime = this.value / 1000 * audio.duration; seeking = false; };
  audio.addEventListener('play', function () { setPP(); });
  audio.addEventListener('pause', function () { setPP(); });
  audio.addEventListener('ended', function () { if (S.repeat === 1) { audio.currentTime = 0; audio.play(); } else next(); });
  // Switch to another download server when a song fails or just takes too long.
  var tries = 0, watchT = 0;
  var tryOtherServer = function () {
    var t = cur(); if (!t) return false;
    if (tries >= 3) return false;
    tries++; altN = tries; var i = S.idx;
    toast(tries === 1 ? 'Switching to another server for “' + t.title + '”…' : 'Trying server ' + (tries + 1) + ' for “' + t.title + '”…');
    setTimeout(function () { if (S.idx !== i) return; audio.src = streamUrl(t); audio.play().catch(function () {}); armWatch(i); }, 500);
    return true;
  };
  // If nothing is playing after 25 s the server is stuck or blocked: move to the next one instead of waiting.
  var armWatch = function (i) {
    clearTimeout(watchT);
    watchT = setTimeout(function () {
      if (S.idx !== i) return;
      if (audio.readyState >= 3 || audio.currentTime > 0) return;
      if (!tryOtherServer()) { toast('Could not load “' + (cur() ? cur().title : 'this song') + '”.'); }
    }, 25000);
  };
  audio.addEventListener('error', function () {
    var t = cur(); if (!t || !audio.src) return;
    clearTimeout(watchT);
    if (tryOtherServer()) return;
    toast('Could not play “' + t.title + '”' + (skipBad < 1 ? ', trying the next song.' : '. All servers failed, try again in a minute.'));
    if (skipBad++ < 1) setTimeout(next, 600);
  });
  audio.addEventListener('waiting', function () { var t = cur(); if (t) pane.classList.add('cm-loading'); });
  audio.addEventListener('canplay', function () { pane.classList.remove('cm-loading'); });
  audio.addEventListener('playing', function () { skipBad = 0; clearTimeout(watchT); pane.classList.remove('cm-loading'); });
  audio.addEventListener('timeupdate', function () {
    var d = audio.duration || (cur() && cur().duration) || 0;
    if (!seeking) { $('cm-seek').value = d ? audio.currentTime / d * 1000 : 0; $('cm-cur').textContent = fmt(audio.currentTime); }
    $('cm-dur').textContent = fmt(d);
    $('cm-seek').style.setProperty('--p', (d ? audio.currentTime / d * 100 : 0) + '%');
    if (fullOpen) { fullTime(d); lyricTick(); }
  });
  var setPP = function () {
    var playing = !audio.paused;
    $('cm-pp').innerHTML = playing ? ic.pause : ic.play;
    pane.classList.toggle('cm-playing', playing);
    var fp = $('cm-fpp'); if (fp) fp.innerHTML = playing ? ic.pause : ic.play;
  };
  var mediaSession = function (t) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist || '', album: t.album || '', artwork: t.artwork ? [{ src: art(t.artwork), sizes: '512x512' }] : [] });
      navigator.mediaSession.setActionHandler('play', function () { audio.play(); });
      navigator.mediaSession.setActionHandler('pause', function () { audio.pause(); });
      navigator.mediaSession.setActionHandler('previoustrack', prev);
      navigator.mediaSession.setActionHandler('nexttrack', next);
    } catch (e) {}
  };

  // bottom bar track info
  var drawNow = function () {
    var t = cur();
    $('cm-bar').classList.toggle('cm-empty-bar', !t);
    if (!t) { $('cm-bnow').innerHTML = '<div class="cm-nonow">Nothing playing</div>'; return; }
    $('cm-bnow').innerHTML = imgTag(t.artwork, 'cm-bimg') + '<div class="cm-bmeta"><b>' + esc(t.title) + '</b><small>' + esc(t.artist || '') + '</small></div><button class="cm-heart' + (isLiked(t) ? ' cm-on' : '') + '" id="cm-blike" title="Like" aria-label="Like">' + ic.heart + '</button>';
    $('cm-blike').onclick = function (e) { e.stopPropagation(); toggleLike(t); };
    $('cm-dur').textContent = fmt(t.duration);
    drawFull();
  };
  var syncLike = function () { var b = $('cm-blike'); if (b && cur()) b.classList.toggle('cm-on', isLiked(cur())); var f = $('cm-flike'); if (f && cur()) f.classList.toggle('cm-on', isLiked(cur())); };
  $('cm-bnow').onclick = function (e) { if (cur() && !e.target.closest('.cm-heart')) openFull(); };

  // ---------- full-screen Now Playing ----------
  var fullOpen = false;
  var fullTime = function (d) {
    var s = $('cm-fseek'); if (!s) return;
    if (!s._drag) s.value = d ? audio.currentTime / d * 1000 : 0;
    $('cm-fcur').textContent = fmt(audio.currentTime); $('cm-fdur').textContent = fmt(d);
    s.style.setProperty('--p', (d ? audio.currentTime / d * 100 : 0) + '%');
  };
  var openFull = function (tab) {
    if (!cur()) return;
    if (tab) S.fside = tab;
    fullOpen = true; $('cm-full').hidden = false; pane.classList.add('cm-fullon');
    drawFull();
  };
  var closeFull = function () { fullOpen = false; $('cm-full').hidden = true; pane.classList.remove('cm-fullon'); };
  $('cm-fclose').onclick = closeFull;
  Array.prototype.forEach.call(pane.querySelectorAll('[data-ft]'), function (b) { b.onclick = function () { S.fside = b.getAttribute('data-ft'); drawFull(); }; });
  var drawFull = function () {
    if (!fullOpen) return;
    var t = cur(); if (!t) { closeFull(); return; }
    $('cm-fbg').style.backgroundImage = t.artwork ? 'url("' + art(t.artwork).replace(/"/g, '%22') + '"), url("' + String(t.artwork).replace(/"/g, '%22') + '")' : '';
    $('cm-fleft').innerHTML = imgTag(t.artwork, 'cm-fimg') +
      '<div class="cm-ftitle"><div><b>' + esc(t.title) + '</b><small>' + (t.artistId ? '<a data-fartist="' + t.artistId + '">' + esc(t.artist) + '</a>' : esc(t.artist || '')) + '</small></div><button class="cm-heart' + (isLiked(t) ? ' cm-on' : '') + '" id="cm-flike" title="Like" aria-label="Like">' + ic.heart + '</button></div>' +
      (t.album ? '<div class="cm-falb">' + esc(t.album) + '</div>' : '') +
      '<div class="cm-seek cm-fseekrow"><span id="cm-fcur">0:00</span><input id="cm-fseek" type="range" min="0" max="1000" value="0" aria-label="Seek"><span id="cm-fdur">0:00</span></div>' +
      '<div class="cm-btns cm-fbtns"><button class="cm-icon' + (S.shuffle ? ' cm-on' : '') + '" id="cm-fshuf" aria-label="Shuffle">' + ic.shuffle + '</button><button class="cm-icon" id="cm-fprev" aria-label="Previous">' + ic.prev + '</button><button class="cm-pp" id="cm-fpp" aria-label="Play or pause">' + (audio.paused ? ic.play : ic.pause) + '</button><button class="cm-icon" id="cm-fnext" aria-label="Next">' + ic.next + '</button><button class="cm-icon' + (S.repeat ? ' cm-on' : '') + '" id="cm-frep" data-mode="' + (S.repeat === 1 ? '1' : '') + '" aria-label="Repeat">' + ic.repeat + '</button></div>';
    $('cm-flike').onclick = function () { toggleLike(t); };
    $('cm-fpp').onclick = toggle; $('cm-fnext').onclick = next; $('cm-fprev').onclick = prev;
    $('cm-fshuf').onclick = function () { S.shuffle = !S.shuffle; syncModes(); };
    $('cm-frep').onclick = function () { S.repeat = (S.repeat + 1) % 3; syncModes(); };
    var fs = $('cm-fseek');
    fs.oninput = function () { fs._drag = true; var d = audio.duration || t.duration || 0; $('cm-fcur').textContent = fmt(fs.value / 1000 * d); };
    fs.onchange = function () { if (audio.duration) audio.currentTime = fs.value / 1000 * audio.duration; fs._drag = false; };
    var fa = $('cm-fleft').querySelector('[data-fartist]'); if (fa) fa.onclick = function () { show('artist', fa.getAttribute('data-fartist')); closeFull(); };
    Array.prototype.forEach.call(pane.querySelectorAll('[data-ft]'), function (b) { b.classList.toggle('cm-on', b.getAttribute('data-ft') === S.fside); });
    fullTime(audio.duration || t.duration || 0);
    drawSide();
  };
  var drawSide = function () {
    var el = $('cm-fside');
    if (S.fside === 'lyrics') drawLyrics(el);
    else if (S.fside === 'eq') drawEq(el);
    else drawQueue(el);
  };

  // ---------- lyrics (lrclib via the relay) ----------
  var parseLrc = function (txt) {
    var out = [];
    String(txt || '').split(/\r?\n/).forEach(function (line) {
      var m = /^((?:\[\d+:\d+(?:\.\d+)?\])+)(.*)$/.exec(line.trim()); if (!m) return;
      var text = m[2].trim();
      m[1].replace(/\[(\d+):(\d+(?:\.\d+)?)\]/g, function (_x, mm, ss) { out.push([Number(mm) * 60 + Number(ss), text]); return ''; });
    });
    return out.sort(function (a, b) { return a[0] - b[0]; });
  };
  var loadLyrics = function (t) {
    var key = tid(t); S.lrcKey = key; S.lyr = { loading: true };
    drawSideIfLyrics();
    var p = new URLSearchParams({ title: t.title || '', artist: t.artist || '', album: t.album || '', duration: String(t.duration || 0) });
    api('/lyrics?' + p).then(function (r) {
      if (S.lrcKey !== key) return;
      var lines = parseLrc(r.synced);
      S.lyr = lines.length ? { lines: lines } : r.plain ? { plain: r.plain } : { none: true };
      S.lyrAt = -1; drawSideIfLyrics();
    }).catch(function () { if (S.lrcKey === key) { S.lyr = { none: true }; drawSideIfLyrics(); } });
  };
  var drawSideIfLyrics = function () { if (fullOpen && S.fside === 'lyrics') drawSide(); };
  var drawLyrics = function (el) {
    var L = S.lyr || {};
    el.className = 'cm-fside cm-lyr';
    if (L.loading) el.innerHTML = '<div class="cm-lmsg">Loading lyrics…</div>';
    else if (L.lines) el.innerHTML = '<div class="cm-lines" id="cm-lines">' + L.lines.map(function (l, i) { return '<p data-i="' + i + '">' + esc(l[1] || '♪') + '</p>'; }).join('') + '</div>';
    else if (L.plain) el.innerHTML = '<div class="cm-lines cm-plain">' + esc(L.plain).replace(/\n/g, '<br>') + '</div>';
    else el.innerHTML = '<div class="cm-lmsg">No lyrics found for this song.</div>';
    S.lyrAt = -1; lyricTick(true);
    var lines = $('cm-lines');
    if (lines) lines.onclick = function (e) { var p = e.target.closest('p[data-i]'); if (p && S.lyr && S.lyr.lines) audio.currentTime = S.lyr.lines[+p.getAttribute('data-i')][0]; };
  };
  var lyricTick = function (force) {
    if (S.fside !== 'lyrics' || !S.lyr || !S.lyr.lines) return;
    var L = S.lyr.lines, t = audio.currentTime + 0.25, i = -1;
    for (var k = 0; k < L.length; k++) { if (L[k][0] <= t) i = k; else break; }
    if (i === S.lyrAt && !force) return;
    S.lyrAt = i;
    var box = $('cm-lines'); if (!box) return;
    var old = box.querySelector('.cm-cur'); if (old) old.classList.remove('cm-cur');
    var p = box.querySelector('p[data-i="' + i + '"]');
    if (p) { p.classList.add('cm-cur'); var host = $('cm-fside'); host.scrollTo({ top: p.offsetTop - host.clientHeight / 2 + p.clientHeight / 2, behavior: force ? 'auto' : 'smooth' }); }
  };

  // ---------- queue ----------
  var drawQueue = function (el) {
    el = el || (fullOpen && S.fside === 'queue' ? $('cm-fside') : null);
    if (!el) return;
    el.className = 'cm-fside cm-qpane';
    var html = '<div class="cm-qhead"><b>Queue</b><button class="cm-pill" id="cm-qclear">Clear</button></div>';
    html += S.queue.map(function (t, i) {
      return '<div class="cm-qrow' + (i === S.idx ? ' cm-cur' : '') + '" data-qi="' + i + '">' + imgTag(t.artwork, 'cm-rimg') + '<div class="cm-rmeta"><b>' + esc(t.title) + '</b><small>' + esc(t.artist || '') + '</small></div><span class="cm-rdur">' + fmt(t.duration) + '</span><button class="cm-icon" data-qdel="' + i + '" aria-label="Remove">×</button></div>';
    }).join('') || '<div class="cm-lmsg">The queue is empty.</div>';
    el.innerHTML = html;
    var cl = $('cm-qclear'); if (cl) cl.onclick = function () { var c = cur(); S.queue = c ? [slim(c)] : []; S.idx = c ? 0 : -1; persist(); drawQueue(); };
    el.onclick = function (e) {
      var d = e.target.closest('[data-qdel]');
      if (d) { var i = +d.getAttribute('data-qdel'); S.queue.splice(i, 1); if (i < S.idx) S.idx--; else if (i === S.idx) { S.idx = Math.min(S.idx, S.queue.length - 1); if (S.queue.length) playAt(S.idx); else audio.pause(); } persist(); drawQueue(); return; }
      var r = e.target.closest('[data-qi]'); if (r) playAt(+r.getAttribute('data-qi'));
    };
    var c = el.querySelector('.cm-cur'); if (c) el.scrollTop = Math.max(0, c.offsetTop - 80);
  };

  // ---------- equalizer (10 bands, Web Audio) ----------
  var BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  var PRESETS = {
    'Flat': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'Bass Boost': [7, 6, 5, 3, 1, 0, 0, 0, 0, 0], 'Bass Reducer': [-7, -6, -4, -2, 0, 0, 0, 0, 0, 0],
    'Treble Boost': [0, 0, 0, 0, 0, 1, 3, 5, 6, 7], 'Treble Reducer': [0, 0, 0, 0, 0, -1, -3, -5, -6, -7], 'Vocal Boost': [-2, -2, -1, 1, 4, 4, 3, 1, 0, -1],
    'Loudness': [6, 4, 0, 0, -1, 0, -1, 0, 4, 2], 'Rock': [5, 4, 2, -1, -2, -1, 2, 4, 5, 5], 'Pop': [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2],
    'Classical': [4, 3, 2, 2, -1, -1, 0, 2, 3, 4], 'Jazz': [3, 2, 1, 2, -1, -1, 0, 1, 2, 3], 'Electronic': [5, 4, 1, 0, -2, 2, 1, 1, 4, 5]
  };
  var EQ = store.get('eq', { on: true, preset: 'Flat', g: PRESETS.Flat.slice() });
  var actx = null, filters = [];
  var ensureCtx = function () {
    if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      actx = new AC();
      var src = actx.createMediaElementSource(audio), node = src;
      filters = BANDS.map(function (f, i) {
        var b = actx.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === BANDS.length - 1 ? 'highshelf' : 'peaking';
        b.frequency.value = f; b.Q.value = 1.1; b.gain.value = 0; node.connect(b); node = b; return b;
      });
      node.connect(actx.destination);
      applyEq();
    } catch (e) { actx = null; }
  };
  var applyEq = function () { filters.forEach(function (b, i) { b.gain.value = EQ.on ? EQ.g[i] : 0; }); store.set('eq', EQ); };
  var drawEq = function (el) {
    el.className = 'cm-fside cm-eqpane';
    el.innerHTML = '<div class="cm-qhead"><b>Equalizer</b><label class="cm-sw"><input type="checkbox" id="cm-eqon"' + (EQ.on ? ' checked' : '') + '><i></i></label></div>' +
      '<select id="cm-eqpre" class="cm-select">' + Object.keys(PRESETS).map(function (n) { return '<option' + (n === EQ.preset ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '<option' + (EQ.preset === 'Custom' ? ' selected' : '') + '>Custom</option></select>' +
      '<div class="cm-bands">' + BANDS.map(function (f, i) { return '<div class="cm-band"><input type="range" orient="vertical" min="-12" max="12" step="0.5" value="' + EQ.g[i] + '" data-b="' + i + '" aria-label="' + f + ' Hz"><small>' + (f >= 1000 ? f / 1000 + 'k' : f) + '</small></div>'; }).join('') + '</div>';
    $('cm-eqon').onchange = function () { EQ.on = this.checked; applyEq(); };
    $('cm-eqpre').onchange = function () { var n = this.value; if (PRESETS[n]) { EQ.g = PRESETS[n].slice(); EQ.preset = n; applyEq(); drawEq(el); } };
    Array.prototype.forEach.call(el.querySelectorAll('[data-b]'), function (r) {
      r.oninput = function () { EQ.g[+r.getAttribute('data-b')] = +r.value; EQ.preset = 'Custom'; $('cm-eqpre').value = 'Custom'; applyEq(); };
    });
  };

  // ---------- keyboard ----------
  document.addEventListener('keydown', function (e) {
    if (!pane.classList.contains('au-on')) return;
    var tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag) && e.target.type !== 'range') return;
    if (e.key === ' ') { e.preventDefault(); toggle(); }
    else if (e.key === 'ArrowRight' && e.shiftKey) next();
    else if (e.key === 'ArrowLeft' && e.shiftKey) prev();
    else if (e.key === 'Escape') { if (fullOpen) closeFull(); else closeMenu(); }
  });


  // ---------- toolbar island bridge ----------
  // The now-playing island lives in the toolbar (frame.js). It reads this page's player through window.__auMusic and
  // redraws on au-music-state (track / play / pause / mute) and au-music-tick (about 4x a second while playing).
  function musicState() {
    var t = cur();
    return {
      has: !!t && !!audio.getAttribute('src'),
      playing: !!t && !audio.paused && !!audio.getAttribute('src'),
      title: t ? t.title || '' : '', artist: t ? t.artist || '' : '', album: t ? t.album || '' : '',
      art: t && t.artwork ? art(t.artwork) : '', rawArt: t ? t.artwork || '' : '',
      cur: audio.currentTime || 0, dur: audio.duration || (t && t.duration) || 0,
      muted: !!audio.muted, onPage: pane.classList.contains('au-on')
    };
  }
  function announce(kind) {
    try { window.dispatchEvent(new CustomEvent('au-music-state', { detail: { kind: kind || 'state', state: musicState() } })); } catch (e) {}
  }
  var lastTick = 0;
  audio.addEventListener('timeupdate', function () {
    var now = Date.now(); if (now - lastTick < 240) return; lastTick = now;
    try { window.dispatchEvent(new CustomEvent('au-music-tick', { detail: { cur: audio.currentTime || 0, dur: audio.duration || 0 } })); } catch (e) {}
  });
  ['play', 'pause', 'loadedmetadata', 'volumechange', 'emptied'].forEach(function (ev) { audio.addEventListener(ev, function () { announce(ev); }); });
  window.__auMusic = {
    state: musicState,
    toggle: toggle, next: next, prev: prev,
    seek: function (t) { if (isFinite(t) && audio.getAttribute('src')) { audio.currentTime = Math.max(0, t); } },
    toggleMute: function () { audio.muted = !audio.muted; },
    open: function () { var go = document.querySelector('[data-go="view:music"]'); if (go) go.click(); }
  };

  // ---------- start ----------
  // restore the queue (paused) so the bar shows what was last playing
  if (!(S.queue.length && S.idx >= 0 && S.queue[S.idx])) S.idx = -1;
  syncModes(); drawNow(); setPP();
  var started = false;
  var start = function () { if (started) return; started = true; show('browse'); };
  if (pane.classList.contains('au-on')) start();
  new MutationObserver(function () { if (pane.classList.contains('au-on')) start(); announce('page'); }).observe(pane, { attributes: true, attributeFilter: ['class'] });
  announce('init');
})();
