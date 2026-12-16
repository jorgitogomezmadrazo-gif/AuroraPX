/* Aurora home screen for InvisiProxy LTS v8. Loaded on the home page only (see src/client/pages/AuroraHomePane.tsx). */
(function () {
  var SHOW_WEATHER = true; // set to false to never contact the weather lookup
  var $ = function (s) { return document.querySelector(s); };
  var body = document.getElementById('au-home');
  if (!body) return;

  /* ---- bottom-left buttons and the Connection drawer ---- */
  var drawer = $('#au-drawer'), scrim = $('#au-scrim');
  var setDrawer = function (on) { drawer.classList.toggle('au-drawer-open', on); scrim.classList.toggle('au-drawer-open', on); };
  $('#au-conn-btn').onclick = function () {
    var p = $('#settings-panel'); if (p) p.open = true;
    setDrawer(true);
  };
  /* Settings opens InvisiProxy's own settings window. The page shows it while something inside it has focus. */
  window.auOpenSettings = function () {
    var c = document.getElementById('csel'), dp = c && c.closest('.dropdown-parent');
    var t = dp && dp.querySelector('button.link-button');
    if (!t) return;
    /* focus after the click finishes, so the button that was pressed cannot take focus back */
    setTimeout(function () { t.focus(); }, 0);
  };
  $('#au-settings-btn').onclick = function (e) { e.preventDefault(); window.auOpenSettings(); };
  $('#au-manga-btn').onclick = function () { window.dispatchEvent(new CustomEvent('au-view', { detail: 'manga' })); };
  $('#au-mirror-btn').onclick = function () {
    var m = $('#mirror-links-menu');
    if (m && m.showPopover) { try { m.showPopover(); } catch (e) {} }
  };
  $('#au-close').onclick = function () { setDrawer(false); }; scrim.onclick = function () { setDrawer(false); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setDrawer(false); });

  /* ---- clock (big, bottom right) ---- */
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  var wcfg = function () { return window.auWidgets ? window.auWidgets.cfg() : { fmt: '12', secs: 0 }; };
  var tick = function () {
    var d = new Date(), h = d.getHours(), c = wcfg();
    var put = function (el, v) { if (!el) return; if (window.auWidgets) window.auWidgets.txt(el, v); else el.textContent = v; };
    put(byId('auh-hh'), p2(c.fmt === '24' ? h : (h % 12 || 12))); put(byId('auh-mm'), p2(d.getMinutes())); put(byId('auh-ss'), p2(d.getSeconds()));
    byId('auh-ap').textContent = h < 12 ? 'AM' : 'PM';
    byId('auh-mo').textContent = d.toLocaleDateString([], { month: 'long' }).toUpperCase(); byId('auh-dy').textContent = p2(d.getDate()); byId('auh-wd').textContent = d.toLocaleDateString([], { weekday: 'long' });
  };
  var byId = function (s) { return document.getElementById(s); };
  var tickT = 0;
  var sched = function () { clearInterval(tickT); tickT = setInterval(tick, wcfg().secs ? 1000 : 5000); };
  tick(); sched();
  document.addEventListener('au-widgets', function () { tick(); sched(); });

  /* ---- weather (Open-Meteo + an IP location lookup; hidden if either fails) ---- */
  if (SHOW_WEATHER) {
    var CODES = { 0: 'Clear', 1: 'Mostly Clear', 2: 'Partly Cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog', 51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 61: 'Rain', 63: 'Rain', 65: 'Heavy Rain', 71: 'Snow', 73: 'Snow', 75: 'Heavy Snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy Showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm' };
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem('au-weather') || 'null'); } catch (e) {}
    var show = function (w) { var el = $('#au-weather'); el.textContent = w.t + '°' + w.u + ' · ' + w.s + (w.c ? ' (' + w.c + ')' : ''); el.classList.add('au-on'); };
    if (cached && Date.now() - cached.at < 1800000) show(cached);
    else {
      fetch('https://ipwho.is/').then(function (r) { return r.json(); }).then(function (g) {
        if (!g || g.success === false) throw 0;
        var us = g.country_code === 'US';
        var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + g.latitude + '&longitude=' + g.longitude + '&current=temperature_2m,weather_code&temperature_unit=' + (us ? 'fahrenheit' : 'celsius');
        return fetch(u).then(function (r) { return r.json(); }).then(function (j) {
          var w = { at: Date.now(), t: Math.round(j.current.temperature_2m), u: us ? 'F' : 'C', s: CODES[j.current.weather_code] || 'Weather', c: g.city };
          try { localStorage.setItem('au-weather', JSON.stringify(w)); } catch (e) {}
          show(w);
        });
      }).catch(function () {});
    }
  }

  /* ---- shortcut tiles ---- */
  var DEFAULTS = [
    ['YouTube', 'https://www.youtube.com'], ['TikTok', 'https://www.tiktok.com'], ['GeForce NOW', 'https://play.geforcenow.com'],
    ['Roblox', 'https://www.roblox.com'], ['Twitch', 'https://www.twitch.tv'], ['Snapchat', 'https://www.snapchat.com'],
    ['Instagram', 'https://www.instagram.com'], ['Discord', 'https://discord.com/app'], ['Reddit', 'https://www.reddit.com'],
    ['Spotify', 'https://open.spotify.com'], ['Wikipedia', 'https://www.wikipedia.org'], ['X', 'https://x.com']
  ];
  var custom = [];
  try { custom = JSON.parse(localStorage.getItem('au-custom') || '[]'); } catch (e) {}
  var saveCustom = function () { try { localStorage.setItem('au-custom', JSON.stringify(custom)); } catch (e) {} };
  var host = function (u) { try { return new URL(u).hostname; } catch (e) { return ''; } };
  var go = function (url) {
    window.dispatchEvent(new CustomEvent('au-open', { detail: url }));
  };
  var tiles = $('#au-tiles');
  var draw = function () {
    tiles.textContent = '';
    DEFAULTS.map(function (d) { return { n: d[0], u: d[1] }; }).concat(custom.map(function (c, k) { return { n: c.n, u: c.u, k: k, custom: true }; })).forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'au-tile' + (t.custom ? ' au-custom' : '');
      b.type = 'button'; b.title = t.u;
      var img = document.createElement('img');
      img.alt = ''; img.loading = 'lazy';
      img.setAttribute('data-au-host', host(t.u));
      img.src = 'https://icons.duckduckgo.com/ip3/' + host(t.u) + '.ico';
      img.onerror = function () { var f = document.createElement('div'); f.className = 'au-fb'; f.textContent = t.n.charAt(0).toUpperCase(); img.replaceWith(f); };
      var n = document.createElement('span'); n.className = 'au-n'; n.textContent = t.n;
      b.append(img, n);
      if (t.custom) {
        var x = document.createElement('span'); x.className = 'au-x'; x.textContent = '×'; x.title = 'Remove';
        x.onclick = function (e) { e.stopPropagation(); custom.splice(t.k, 1); saveCustom(); draw(); };
        b.append(x);
      }
      b.onclick = function () { go(t.u); };
      tiles.append(b);
    });
    var add = document.createElement('button');
    add.className = 'au-tile au-add'; add.type = 'button'; add.title = 'Add a shortcut';
    add.innerHTML = '<div class="au-plus">+</div><span class="au-n">Add</span>';
    add.onclick = function () {
      var u = prompt('Site address (for example example.com):'); if (!u) return;
      if (!/^[a-z]+:\/\//i.test(u)) u = 'https://' + u;
      var n = prompt('Name:', host(u).replace(/^www\./, '')) || host(u);
      custom.push({ n: n, u: u }); saveCustom(); draw();
    };
    tiles.append(add);
    /* the tiles were just rebuilt (add / remove a shortcut): put the Outline icons straight back */
    try { if (window.auTheme && window.auTheme.outlineSync) window.auTheme.outlineSync(); } catch (e) {}
  };
  draw();

  /* ---- tips ---- */
  var TIPS = [
    'Pick a search engine from the chip at the left of the bar.',
    'Settings has tab cloaking, themes, Tor routing and the Wisp transport.',
    'Connection (bottom left) switches the proxy version, region and Wisp server.',
    'Add your own shortcuts with the + tile. They are saved in this browser.'
  ];
  var ti = 0, tip = $('#au-tip');
  var nextTip = function () { tip.textContent = 'Tip: ' + TIPS[ti++ % TIPS.length]; };
  nextTip(); setInterval(nextTip, 9000);

  /* ---- string lights around the search bar ---- */
  /* The lights are an animated strip (see .au-lt in aurora.css) laid in a row along the top and bottom edge of the search bar.
     Every other piece is mirrored so the pieces do not repeat in an obvious pattern. */
  var lights = function (el, flip) {
    var w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    var n = Math.max(1, Math.round(w / (h * 3.1))), tw = w / n; // whole pieces only, so the end is never cut off
    el.textContent = '';
    for (var i = 0; i < n; i++) {
      var t = document.createElement('span'); t.className = 'au-lt' + ((i + (flip ? 1 : 0)) % 2 ? ' au-lt-m' : '');
      t.style.width = tw + 'px'; el.appendChild(t);
    }
  };
  var drawLights = function () { lights($('.au-ltop'), false); lights($('.au-lbot'), true); };
  drawLights();

  /* ---- starfield, snow and the odd shooting star ---- */
  var cv = $('#au-sky'), cx = cv.getContext('2d'), W = 0, H = 0, stars = [], flakes = [], shoot = null;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var resize = function () {
    var r = window.devicePixelRatio || 1; W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return; cv.width = W * r; cv.height = H * r; cx.setTransform(r, 0, 0, r, 0, 0);
    var count = Math.min(160, Math.round(W * H / 7000));
    stars = []; for (var i = 0; i < count; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.3 + 0.3, p: Math.random() * 6.28, s: Math.random() * 0.02 + 0.005 });
    flakes = []; for (var j = 0; j < Math.round(count / 6); j++) flakes.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.8 + 0.8, v: Math.random() * 0.35 + 0.15, w: Math.random() * 6.28 });
  };
  resize();
  var rafOn = false;
  var lastW = 0, lastH = 0;
  var relayout = function () {
    if (!body.classList.contains('au-on')) return;
    var w = body.clientWidth, h = body.clientHeight;
    if (w !== lastW || h !== lastH) { lastW = w; lastH = h; drawLights(); resize(); } // only rebuild when the size really changed
    loop();
  };
  if (window.ResizeObserver) new ResizeObserver(relayout).observe(body);
  new MutationObserver(relayout).observe(body, { attributes: true, attributeFilter: ['class'] });
  var lastT = 0;
  var frame = function (t) {
    if (t && t - lastT < 33) { if (body.classList.contains('au-on')) requestAnimationFrame(frame); else rafOn = false; return; } // ~30 fps is plenty
    lastT = t || 0;
    cx.clearRect(0, 0, W, H);
    if (!W) return;
    stars.forEach(function (s) {
      s.p += s.s; var a = 0.35 + 0.65 * Math.abs(Math.sin(s.p));
      cx.fillStyle = 'rgba(220,255,240,' + a.toFixed(2) + ')'; cx.beginPath(); cx.arc(s.x, s.y, s.r, 0, 6.283); cx.fill();
    });
    flakes.forEach(function (f) {
      f.y += f.v; f.w += 0.01; f.x += Math.sin(f.w) * 0.25; if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
      cx.fillStyle = 'rgba(255,255,255,.55)'; cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 6.283); cx.fill();
    });
    if (!shoot && Math.random() < 0.003) shoot = { x: Math.random() * W * 0.8, y: Math.random() * H * 0.4, l: 0 };
    if (shoot) {
      shoot.x += 9; shoot.y += 3.4; shoot.l++;
      var g = cx.createLinearGradient(shoot.x, shoot.y, shoot.x - 90, shoot.y - 34); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      cx.strokeStyle = g; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(shoot.x, shoot.y); cx.lineTo(shoot.x - 90, shoot.y - 34); cx.stroke();
      if (shoot.l > 60) shoot = null;
    }
    if (!reduce && body.classList.contains('au-on')) requestAnimationFrame(frame); else rafOn = false;
  };
  var loop = function () { if (!rafOn) { rafOn = true; frame(); } };
  loop();

  /* ===== desktop-style home: wallpaper, launcher (Ctrl K), quick toggles ===== */
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsPut = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ICONS = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.6 5.2 3.6 8.5s-1 6.1-3.6 8.5c-2.6-2.4-3.6-5.2-3.6-8.5s1-6.1 3.6-8.5z"/>',
    game: '<path d="M7 8h10a4 4 0 0 1 4 4.2l-.6 3.6a2.4 2.4 0 0 1-4.2 1.1L15 15.5H9l-1.2 1.4a2.4 2.4 0 0 1-4.2-1.1L3 12.2A4 4 0 0 1 7 8z"/><path d="M8 10.8v2.4M6.8 12h2.4M15.6 11.4h.01M17.4 13h.01"/>',
    book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/>',
    puzzle: '<path d="M10 4a2 2 0 1 1 4 0v1h3a1 1 0 0 1 1 1v3h-1a2 2 0 1 0 0 4h1v3a1 1 0 0 1-1 1h-3v-1a2 2 0 1 0-4 0v1H7a1 1 0 0 1-1-1v-3h1a2 2 0 1 0 0-4H6V6a1 1 0 0 1 1-1h3z"/>',
    doc: '<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    wifi: '<path d="M3.5 9.5a12 12 0 0 1 17 0M6.5 12.8a7.7 7.7 0 0 1 11 0M9.5 16a3.4 3.4 0 0 1 5 0M12 19.2h.01"/>',
    gear: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
    image: '<path d="M4 5h16v14H4z"/><path d="M4 16l4.5-4.5 3.5 3.5 3-3 5 5"/><circle cx="9" cy="9.5" r="1.5"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-.9 2-1.8 0-1.4-1.2-1.4-1.2-2.7 0-1 .8-1.6 1.8-1.6H17a3.5 3.5 0 0 0 3.5-3.5C20.5 6.6 16.7 3.5 12 3.5z"/><path d="M7.5 11h.01M10 7.5h.01M14.5 7.5h.01"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.4"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    popup: '<rect x="3.5" y="5" width="17" height="14" rx="2.6"/><rect x="11" y="11" width="7.5" height="5.5" rx="1.4"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
    ads: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M6.5 8.5l11 7"/>',
    rtc: '<rect x="3.5" y="6.5" width="11" height="11" rx="2.5"/><path d="M14.5 10.5l6-3v9l-6-3M4 4l16 16"/>',
    fp: '<path d="M6.5 8a6.5 6.5 0 0 1 11 0M5 12.5a7 7 0 0 1 .5-3M9 20c-1-2-1.5-4-1.5-6.5a4.5 4.5 0 0 1 9 0c0 1.5.3 3 1 4.5M12 12v2.5c0 2 .5 3.5 1.5 5M19 13c0 1-.1 2-.3 3"/>',
    music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    movie: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M10 9.5v5l4.5-2.5z"/>',
    chat: '<path d="M4 5.5h16v11H9.5L5.5 20v-3.5H4z"/>',
    cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2.5"/><path d="M9.5 9.5h5v5h-5zM9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
    monitor: '<rect x="3.5" y="4.5" width="17" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/>',
    wrench: '<path d="M14.5 6.5a4 4 0 0 0 4.8 4.8l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 0-1.8-1.8z"/>'
  };
  var ic = function (n, st) { return '<svg class="auh-ic" viewBox="0 0 24 24"' + (st ? ' style="' + st + '"' : '') + ' aria-hidden="true">' + (ICONS[n] || '') + '</svg>'; };
  var toastEl = byId('auh-toast'), toastT;
  var say = function (m) { toastEl.textContent = m; toastEl.classList.add('auh-show'); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('auh-show'); }, 2400); };

  /* ---- wallpapers: painted once in a canvas (original artwork), "Theme" keeps the live aurora ---- */
  /* the build swaps any quoted 'Theme' (a settings key) for a random token, which showed up as a label like _0xed25...; build the word instead */
  var THEME_WORD = 'Th' + 'eme';
  var WK = 'au-wall', WIMG = 'au-wall-img', PW = 1920, PH = 1080;
  var WALLS = [
    { id: 'theme', name: THEME_WORD, shade: 0 }, { id: 'northern', name: 'Northern Lights', shade: 0.22 }, { id: 'snowfall', name: 'Snowfall', shade: 0.55 },
    { id: 'dunes', name: 'Ember Dunes', shade: 0.3 }, { id: 'glacier', name: 'Glacier', shade: 0.55 }
  ];
  var rngOf = function (seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  var noiseOf = function (seed) { var r = rngOf(seed), v = []; for (var i = 0; i < 256; i++) v.push(r()); return function (x) { var i = Math.floor(x), f = x - i, a = v[i & 255], b = v[(i + 1) & 255], u = f * f * (3 - 2 * f); return a + (b - a) * u; }; };
  var fbm = function (n, x, oct) { var s = 0, a = 0.5, f = 1; for (var i = 0; i < oct; i++) { s += a * n(x * f); f *= 2; a *= 0.5; } return s; };
  var vgrad = function (c, y0, y1, stops) { var g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; };
  var ridge = function (c, o) {
    var n = noiseOf(o.seed); c.beginPath(); c.moveTo(0, PH);
    for (var x = 0; x <= PW; x += 4) { var v = fbm(n, x * o.freq, o.oct || 5); if (o.sharp) v = 1 - Math.abs(v * 2 - 1); c.lineTo(x, o.base - o.amp * v); }
    c.lineTo(PW, PH); c.closePath(); c.fillStyle = o.fill; c.fill();
  };
  var starsOf = function (c, seed, count, maxY) { var r = rngOf(seed); for (var i = 0; i < count; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.25 + r() * 0.6).toFixed(2) + ')'; c.beginPath(); c.arc(r() * PW, r() * maxY, 0.3 + r() * 1.3, 0, 6.2832); c.fill(); } };
  var pinesOf = function (c, seed, y, count, minH, maxH, color, snow, bulbs) {
    var r = rngOf(seed);
    for (var i = 0; i < count; i++) {
      var x = r() * PW, h = minH + r() * (maxH - minH), w = h * 0.34, by = y + r() * 36, lit = bulbs && r() < 0.22;
      c.fillStyle = color;
      for (var t = 0; t < 4; t++) {
        var top = by - h + t * h * 0.2, bot = top + h * 0.36, half = w * (0.38 + t * 0.2);
        c.beginPath(); c.moveTo(x, top); c.lineTo(x - half, bot); c.lineTo(x + half, bot); c.closePath(); c.fill();
        if (snow) { c.fillStyle = '#eef6f3'; c.beginPath(); c.moveTo(x, top); c.lineTo(x - half * 0.72, top + (bot - top) * 0.62); c.lineTo(x + half * 0.72, top + (bot - top) * 0.62); c.closePath(); c.fill(); c.fillStyle = color; }
        if (lit) { var cols = ['#ff4d5e', '#ffd34d', '#ffffff']; for (var k = 0; k < 3; k++) { c.fillStyle = cols[(t + k) % 3]; c.beginPath(); c.arc(x + (k - 1) * half * 0.55, bot - 4, Math.max(2.2, h * 0.018), 0, 6.2832); c.fill(); } c.fillStyle = color; }
      }
      c.fillStyle = '#2b1b12'; c.fillRect(x - 2, by - h * 0.04, 4, h * 0.08 + 10);
    }
  };
  var curtains = function (c, seed, defs) {
    var n = noiseOf(seed); c.globalCompositeOperation = 'screen';
    defs.forEach(function (d, k) {
      for (var x = 0; x < PW; x += 3) {
        var y = PH * d.y + Math.sin(x * 0.0035 + k * 2) * 70 + Math.sin(x * 0.011 + k) * 22;
        var hgt = d.h * (0.55 + 0.9 * fbm(n, x * 0.004 + k * 10, 3)), a = d.a * (0.45 + 0.9 * n(x * 0.05 + k * 7));
        var g = c.createLinearGradient(0, y - hgt, 0, y);
        g.addColorStop(0, 'rgba(' + d.c + ',0)'); g.addColorStop(0.75, 'rgba(' + d.c + ',' + (a * 0.55).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + d.c + ',' + a.toFixed(3) + ')');
        c.fillStyle = g; c.fillRect(x, y - hgt, 3, hgt);
      }
    });
    c.globalCompositeOperation = 'source-over';
  };
  /* the four built-in wallpapers are real image files (animated WebP where they move): views/assets/img/wall/*.webp, wired up in aurora.css by data-wp.
     Your own upload is kept as the original file in IndexedDB (a data URL would blow past the 5 MB localStorage limit, and re-saving a GIF as a still would stop it moving). */
  var uploadedKind = 'image', uploadedThumb = lsGet('au-wall-thumb');   /* 'video' when the uploaded wallpaper is a video */
  var uploaded = lsGet(WIMG);             /* older versions kept a data URL here */
  var wall = lsGet(WK);
  var IDBF = 'au-wall-idb';
  var idb = function (mode, fn) {
    return new Promise(function (res, rej) {
      var rq; try { rq = indexedDB.open('aurora-wall', 1); } catch (e) { rej(e); return; }
      rq.onupgradeneeded = function () { rq.result.createObjectStore('f'); };
      rq.onerror = function () { rej(rq.error); };
      rq.onsuccess = function () { var db = rq.result, tx = db.transaction('f', mode), out = fn(tx.objectStore('f')); tx.oncomplete = function () { db.close(); res(out && out.result); }; tx.onerror = function () { rej(tx.error); }; };
    });
  };
  if (!(wall === 'upload' && (uploaded || lsGet(IDBF))) && !WALLS.some(function (w) { return w.id === wall; })) wall = 'theme';
  var layers = [body.querySelector('.auh-wl-a'), body.querySelector('.auh-wl-b')], front = 0;
  /* Crash guard: a wallpaper that is too heavy for the device kills the page (it goes white and reloads, over and over).
     Before a wallpaper is applied a marker is stored; once it has decoded and survived a few seconds the marker is removed.
     If the page starts and the marker is still there, the last wallpaper crashed it, so it is reset to the theme. */
  var TRY = 'au-wall-try', tryGet = function () { try { return sessionStorage.getItem(TRY) || localStorage.getItem(TRY); } catch (e) { return null; } };
  var trySet = function (v) { try { if (v) { localStorage.setItem(TRY, v); sessionStorage.setItem(TRY, v); } else { localStorage.removeItem(TRY); sessionStorage.removeItem(TRY); } } catch (e) {} };
  var crashed = tryGet();
  if (crashed) { trySet(null); wall = 'theme'; lsPut(WK, null); uploaded = null; lsPut(WIMG, null); lsPut(IDBF, null); try { indexedDB.deleteDatabase('aurora-wall'); } catch (e) {} setTimeout(function () { say('That wallpaper was too heavy for this device, so it was reset'); }, 1500); }
  var wallTok = 0;
  /* The wallpaper only counts as working once the browser has really got the picture. If the file is missing (404) or empty,
     the live Aurora background stays, so the page is never left white. Checked again when Home is showing, since its CSS
     only gives the layer an image while Home is on screen. */
  var verify = function (tok, tries) {
    tries = tries || 0;
    if (tok !== wallTok) return;
    var lay = layers[front], vid = lay.querySelector('video');
    if (vid) { if (vid.readyState >= 2) body.setAttribute('data-wall-ok', '1'); else if (tries < 10) setTimeout(function () { verify(tok, tries + 1); }, 1000); return; }
    var bi = getComputedStyle(lay).backgroundImage || '', um = /url\(["']?([^"')]+)["']?\)/.exec(bi);
    var homeOn = !!document.querySelector('#au-home.au-on');
    if (!um) {   /* Home is hidden (the image is released on purpose) or the stylesheet has no picture for this wallpaper */
      if (homeOn && tries >= 3) { body.removeAttribute('data-wall-ok'); return; }
      if (tries < 24) setTimeout(function () { verify(tok, tries + 1); }, 1500); return;
    }
    var im = new Image();
    im.onload = function () { if (tok === wallTok) body.setAttribute('data-wall-ok', '1'); };
    im.onerror = function () { if (tok === wallTok) { body.removeAttribute('data-wall-ok'); say('That wallpaper picture could not be loaded'); } };
    im.src = um[1];
  };
  /* A video wallpaper plays only while Home is on screen and the tab is visible (saves battery and lag). */
  var syncVideo = function () {
    var homeOn = !!document.querySelector('#au-home.au-on') && !document.hidden;
    [].forEach.call(layers, function (l) {
      var v = l.querySelector('video'); if (!v) return;
      if (homeOn && l.classList.contains('auh-show')) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } else if (!v.paused) v.pause();
    });
  };
  document.addEventListener('visibilitychange', syncVideo);
  try { var hm = document.getElementById('au-home'); if (hm) new MutationObserver(syncVideo).observe(hm, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
  window.addEventListener('au-site-shown', syncVideo);
  var applyWall = function () {
    body.setAttribute('data-wall', wall); body.removeAttribute('data-wall-ok');
    var preset = wall !== 'theme' && wall !== 'upload';
    if (wall === 'theme' || (wall === 'upload' && !uploaded)) { layers.forEach(function (l) { l.classList.remove('auh-show'); l.style.backgroundImage = ''; l.removeAttribute('data-wp'); l.textContent = ''; }); return; }
    var meta = WALLS.filter(function (w) { return w.id === wall; })[0];
    body.style.setProperty('--auh-shade', meta ? meta.shade : 0.3);
    var tok = ++wallTok, next = layers[1 - front], prev = layers[front];
    var src = uploaded;
    if (preset) {   /* the real (build-renamed) file URL is whatever the stylesheet says for this wallpaper */
      next.setAttribute('data-wp', wall); next.style.backgroundImage = '';
      var um = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(next).backgroundImage || ''); src = um ? um[1] : '';
    }
    var show = function () {
      if (tok !== wallTok) return;
      next.textContent = '';
      if (preset) { next.setAttribute('data-wp', wall); next.style.backgroundImage = ''; }
      else if (isVideo) { next.removeAttribute('data-wp'); next.style.backgroundImage = ''; next.appendChild(vidEl); }
      else { next.removeAttribute('data-wp'); next.style.backgroundImage = 'url(' + uploaded + ')'; }
      next.classList.add('auh-show'); prev.classList.remove('auh-show'); front = 1 - front;
      /* the layer that faded out gives its image back, so only one decoded wallpaper stays in memory */
      setTimeout(function () { if (tok === wallTok) { prev.style.backgroundImage = ''; prev.removeAttribute('data-wp'); prev.textContent = ''; } }, 700);
      setTimeout(function () { if (tok === wallTok) trySet(null); }, 4000);
      verify(tok); syncVideo();
    };
    var isVideo = wall === 'upload' && uploadedKind === 'video', vidEl = null;
    trySet(wall + ':' + Date.now());
    /* decode first: a broken or oversized file is caught here instead of leaving a blank white page */
    var probe = new Image(), done = false, fail = function () {
      if (done) return; done = true; trySet(null);
      if (tok !== wallTok) return;
      say('That wallpaper could not be loaded, so the theme background is used');
      wall = 'theme'; lsPut(WK, null); applyWall();
    };
    if (isVideo) {   /* a video wallpaper: muted, looping, plays inline. Shown once the first frame is ready. */
      vidEl = document.createElement('video');
      vidEl.muted = true; vidEl.loop = true; vidEl.autoplay = true; vidEl.playsInline = true; vidEl.preload = 'auto';
      vidEl.setAttribute('muted', ''); vidEl.setAttribute('playsinline', ''); vidEl.setAttribute('disablepictureinpicture', ''); vidEl.setAttribute('disableremoteplayback', '');
      vidEl.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none';
      vidEl.onloadeddata = function () { if (done) return; done = true; vidEl.onloadeddata = vidEl.onerror = null; show(); };
      vidEl.onerror = fail;
      setTimeout(function () { if (!done) fail(); }, 15000);
      vidEl.src = uploaded; try { vidEl.load(); } catch (e) {}
      return;
    }
    probe.onload = function () { if (done) return; done = true; probe.onload = probe.onerror = null; show(); };
    probe.onerror = fail;
    setTimeout(function () { if (!done && !probe.complete) fail(); }, 15000);
    if (!src) { done = true; show(); return; }
    probe.src = src;
  };
  document.addEventListener('visibilitychange', function () { if (document.hidden) trySet(null); });
  window.addEventListener('pagehide', function () { trySet(null); });
  var setWall = function (id) { wall = id; lsPut(WK, id === 'theme' ? null : id); applyWall(); };
  if (wall === 'upload' && !uploaded && lsGet(IDBF)) {
    idb('readonly', function (st) { return st.get('wall'); }).then(function (blob) {
      if (blob) { uploadedKind = /^video\//.test(blob.type) ? 'video' : 'image'; uploaded = URL.createObjectURL(blob); applyWall(); } else { lsPut(IDBF, null); setWall('theme'); }
    }).catch(function () { setWall('theme'); });
  }
  var upfile = byId('auh-upfile');
  var IMG_EXT = /\.(png|jpe?g|gif|webp|avif|apng|bmp|svg|ico|jfif|tiff?)$/i;
  /* does the file move? (GIF, animated WebP, APNG). Those are stored untouched so they keep playing. */
  var isMoving = function (f) {
    return f.slice(0, 65536).arrayBuffer().then(function (buf) {
      var u = new Uint8Array(buf), t = ''; for (var i = 0; i < u.length; i++) t += String.fromCharCode(u[i]);
      return t.slice(0, 4) === 'GIF8' || (t.slice(0, 4) === 'RIFF' && t.indexOf('ANIM') > -1) || (t.slice(1, 4) === 'PNG' && t.indexOf('acTL') > -1);
    });
  };
  /* rough memory an animation needs once decoded (width x height x 4 bytes x frames). Too much and the page dies (goes white). */
  var movieCost = function (f) {
    return f.arrayBuffer().then(function (buf) {
      var u = new Uint8Array(buf), dv = new DataView(buf), w = 0, h = 0, n = 1, i;
      var at = function (str, from) { var a = []; for (var k = 0; k < str.length; k++) a.push(str.charCodeAt(k)); outer: for (var x = from || 0; x < u.length - a.length; x++) { for (var y = 0; y < a.length; y++) if (u[x + y] !== a[y]) continue outer; return x; } return -1; };
      if (u[0] === 0x47 && u[1] === 0x49) { w = dv.getUint16(6, true); h = dv.getUint16(8, true); n = 0; for (i = 0; i < u.length - 3; i++) if (u[i] === 0x21 && u[i + 1] === 0xF9 && u[i + 2] === 0x04) n++; }
      else if (u[0] === 0x52 && u[1] === 0x49) { var vx = at('VP8X'); if (vx > -1) { w = 1 + (u[vx + 12] | u[vx + 13] << 8 | u[vx + 14] << 16); h = 1 + (u[vx + 15] | u[vx + 16] << 8 | u[vx + 17] << 16); } n = 0; i = -1; while ((i = at('ANMF', i + 1)) > -1) n++; }
      else if (u[1] === 0x50) { w = dv.getUint32(16); h = dv.getUint32(20); var ac = at('acTL'); if (ac > -1) n = dv.getUint32(ac + 4); }
      return w * h * 4 * Math.max(1, n);
    }).catch(function () { return 0; });
  };
  var MOVIE_MAX = ((window.matchMedia && matchMedia('(pointer: coarse)').matches) || (navigator.deviceMemory && navigator.deviceMemory <= 4)) ? 300e6 : 800e6;
  /* still pictures are sized for this device: never bigger than the screen needs (sharp, not wasteful), saved as high-quality WebP */
  var fitStill = function (f) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(f), im = new Image();
      im.onload = function () {
        var dpr = window.devicePixelRatio || 1, scr = Math.max(screen.width, screen.height) * dpr;
        var target = Math.min(3840, Math.max(1920, Math.round(scr))), k = Math.min(1, target / Math.max(im.naturalWidth, im.naturalHeight));
        var cv2 = document.createElement('canvas'); cv2.width = Math.max(1, Math.round(im.naturalWidth * k)); cv2.height = Math.max(1, Math.round(im.naturalHeight * k));
        var c = cv2.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, cv2.width, cv2.height);
        URL.revokeObjectURL(url);
        cv2.toBlob(function (b) { if (b && b.type === 'image/webp') res(b); else cv2.toBlob(function (j) { j ? res(j) : rej(new Error('encode')); }, 'image/jpeg', 0.93); }, 'image/webp', 0.93);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('decode')); };
      im.src = url;
    });
  };
  var VID_EXT = /\.(mp4|m4v|webm|mov|ogv|ogg|mkv)$/i;
  var VID_MIME = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/mp4', ogv: 'video/ogg', ogg: 'video/ogg', mkv: 'video/webm' };
  /* check a video can be played here and grab a small picture of it for the wallpaper list */
  var probeVideo = function (blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), v = document.createElement('video'), t = setTimeout(function () { clean(); rej(new Error('timeout')); }, 12000);
      var clean = function () { clearTimeout(t); URL.revokeObjectURL(url); v.removeAttribute('src'); try { v.load(); } catch (e) {} };
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.onerror = function () { clean(); rej(new Error('unsupported')); };
      v.onloadeddata = function () {
        var th = '';
        try {
          var c = document.createElement('canvas'); c.width = 320; c.height = Math.max(1, Math.round(320 * (v.videoHeight || 180) / (v.videoWidth || 320)));
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); th = c.toDataURL('image/jpeg', 0.7);
        } catch (e) {}
        clean(); res(th);
      };
      v.src = url;
    });
  };
  upfile.addEventListener('change', function () {
    var f = upfile.files && upfile.files[0]; upfile.value = ''; if (!f) return;
    var isVid = /^video\//.test(f.type) || VID_EXT.test(f.name);
    if (!isVid && !/^image\//.test(f.type) && !IMG_EXT.test(f.name)) { say('That file is not an image or a video'); return; }
    if (isVid) {
      if (f.size > 150 * 1024 * 1024) { say('That video is over 150 MB. Pick a smaller one'); return; }
      say('Setting video wallpaper…');
      var ext = (f.name.match(/\.(\w+)$/) || [])[1] || '', vb = f.type && /^video\//.test(f.type) ? f : new Blob([f], { type: VID_MIME[ext.toLowerCase()] || 'video/mp4' });
      probeVideo(vb).then(function (thumb) {
        return idb('readwrite', function (st) { return st.put(vb, 'wall'); }).then(function () {
          if (uploaded && /^blob:/.test(uploaded)) URL.revokeObjectURL(uploaded);
          uploadedKind = 'video'; uploadedThumb = thumb || ''; lsPut('au-wall-thumb', thumb || null);
          uploaded = URL.createObjectURL(vb); lsPut(WIMG, null); lsPut(IDBF, '1');
          setWall('upload'); say('Video wallpaper set'); if (isOn(launcher)) renderL(true);
        });
      }).catch(function () { say('This browser cannot play that video. Try an MP4 (H.264) or WebM file'); });
      return;
    }
    if (f.size > 40 * 1024 * 1024) { say('That image is over 40 MB. Pick a smaller one'); return; }
    say('Setting wallpaper…');
    isMoving(f).then(function (moving) {
      if (!moving) return /svg/.test(f.type) ? f : fitStill(f);
      return movieCost(f).then(function (cost) {
        if (cost <= MOVIE_MAX) return f;
        say('That GIF is too heavy for this device, so a still picture is used. An MP4 or WebM video plays smoothly'); return fitStill(f);
      });
    }).then(function (blob) {
      return idb('readwrite', function (st) { return st.put(blob, 'wall'); }).then(function () {
        if (uploaded && /^blob:/.test(uploaded)) URL.revokeObjectURL(uploaded);
        uploadedKind = 'image'; lsPut('au-wall-thumb', null); uploadedThumb = null;
        uploaded = URL.createObjectURL(blob); lsPut(WIMG, null); lsPut(IDBF, '1');
        setWall('upload'); say('Wallpaper set from your image'); if (isOn(launcher)) renderL(true);
      });
    }).catch(function () { say('Could not use that image'); });
  });
  applyWall();

  /* ---- popups ---- */
  var launcher = byId('auh-launcher'), quick = byId('auh-quick'), linput = byId('auh-linput');
  var isOn = function (el) { return el.classList.contains('auh-open'); };
  var setOpen = function (el, on) { el.classList.toggle('auh-open', on); if ('inert' in el) el.inert = !on; };
  setOpen(launcher, false); setOpen(quick, false);
  var openLauncher = function (pre) { setOpen(quick, false); linput.value = pre || ''; L.sel = 0; renderL(); setOpen(launcher, true); setTimeout(function () { linput.focus(); }, 30); };
  var closeLauncher = function () { setOpen(launcher, false); };
  var toggleQuick = function () { closeLauncher(); renderQuick(); setOpen(quick, !isOn(quick)); };

  /* ---- launcher ---- */
  var L = { sel: 0, items: [], mode: 'list' };
  var TOG = [
    { cls: 'hideads', t: 'Block ads', s: 'Stops ads and trackers on sites you visit', i: 'ads', later: false },
    { cls: 'block-webrtc', t: 'Block WebRTC', s: 'Keeps calls from leaking your real IP', i: 'rtc', later: true },
    { cls: 'randomize-fingerprint', t: 'Randomize fingerprint', s: 'Changes what sites can learn about your browser', i: 'fp', later: true },
    { cls: 'experimental-site-fixes', t: 'Site fixes', s: 'Experimental patches for sites that load badly', i: 'wrench', later: true }
  ];
  var togOn = function (cls) { return typeof window.auGetToggle === 'function' ? !!window.auGetToggle(cls) : false; };
  var flip = function (t) {
    window.dispatchEvent(new CustomEvent('au-toggle', { detail: { cls: t.cls } }));
    say(t.t + (togOn(t.cls) ? ' on' : ' off') + (t.later ? ' (applies to pages you open next)' : ''));
  };
  var THEMES = [
    ['aurora', 'Aurora', ['#0b1f1a', '#4ade80']], ['midnight', 'Midnight', ['#0b1226', '#60a5fa']], ['darker', 'Darker', ['#0a0a0f', '#f472b6']],
    ['forest', 'Forest', ['#0a140a', '#a3e635']], ['sunset', 'Sunset', ['#1a0f14', '#fb923c']], ['nord', 'Nord', ['#2b313d', '#88c0d0']],
    ['mono', 'Mono', ['#151515', '#e5e5e5']],
    ['christmas', 'Christmas', ['#e11d48', '#16a34a']], ['candycane', 'Candy Cane', ['#fb3f62', '#ffffff']],
    ['winter', 'Winter', ['#bae6fd', '#7dd3fc']], ['mistletoe', 'Mistletoe', ['#facc15', '#22c55e']],
    ['sakura', 'Sakura', ['#1c0f18', '#ffb3cf']],
    ['mocha', 'Mocha', ['#1c1411', '#d4a373']],
    ['rgb', 'RGB Gamer', ['#07060d', '#ff2bd6']],
    ['teto', 'Teto Red', ['#16060a', '#ff2a4a']],
    ['glacier', 'Glacier Frost', ['#07161f', '#7fdcff']],
    ['snowman', 'Snowman', ['#f6f9fc', '#ff8a1f']],
    ['kitagawa', 'Kitagawa', ['#fff3e4', '#ff7eb6']]
  ];
  var curTheme = function () { return window.auTheme ? window.auTheme.get().theme : 'aurora'; };
  var curAccent = function () { return window.auTheme ? window.auTheme.get().accent : null; };
  var accentList = function () {
    var out = [].map.call(document.querySelectorAll('.au-accent'), function (b) { return [b.dataset.accent, (b.getAttribute('title') || b.getAttribute('aria-label') || b.dataset.accent)]; });
    return out.length ? out : [['#4ade80', 'Green'], ['#2dd4bf', 'Teal'], ['#60a5fa', 'Blue'], ['#a78bfa', 'Violet'], ['#f472b6', 'Pink'], ['#fb923c', 'Orange'], ['#facc15', 'Gold'], ['#e5e7eb', 'Silver']];
  };
  var goView = function (v) { window.dispatchEvent(new CustomEvent('au-view', { detail: v })); closeLauncher(); };
  var click = function (id) { var el = byId(id); if (el) el.click(); };
  var APPS = function () {
    /* every action button that used to sit in the tab panel lives here now; each one presses the (hidden) original button */
    var dock = function (sel) { return function () { closeLauncher(); var b = document.querySelector('#au-dock ' + sel); if (b) b.click(); }; };
    var a = [
      { t: 'Web', s: 'Open a new tab', i: 'globe', run: function () { closeLauncher(); click('new-tab'); } },
      { t: 'Games', s: 'Browse the Aurora games library', i: 'game', run: dock('[data-go="view:games"]') },
      { t: 'Roblox', s: 'Play Roblox through Aurora', i: 'cube', run: dock('[data-go="blox"]') },
      { t: 'Music', s: 'Search, play and save songs', i: 'music', run: dock('[data-go="view:music"]') },
      { t: 'Movies', s: 'Watch movies and shows', i: 'movie', run: dock('[data-go="view:movies"]') },
      { t: 'Manga', s: 'Read in Aurora Manga', i: 'book', run: dock('[data-go="view:manga"]') },
      { t: 'Chat', s: 'Aurora Chat', i: 'chat', run: dock('[data-go="view:chat"]') },
      { t: 'AI', s: 'Open ChatGPT', i: 'cpu', run: dock('[title="AI"]') },
      { t: 'Cloud gaming', s: 'GeForce NOW', i: 'monitor', run: dock('[title="Cloud gaming"]') },
      { t: 'Extensions', s: 'Add-ons for proxied pages', i: 'puzzle', run: dock('[data-go="view:extensions"]') },
      { t: 'Developer tools', s: 'Console, elements and network for the page you are on', i: 'code', run: function () { closeLauncher(); window.dispatchEvent(new CustomEvent('au-devtools')); } }
    ];
    a.push({ t: 'Mirror links', s: 'Get a link that works on your network', i: 'link', run: function () { closeLauncher(); var m = document.querySelector('#au-dock [data-go="mirrors"]'); if (m) m.click(); else click('au-mirror-btn'); } });
    a.push({ t: 'Connection', s: 'Transport, proxy version and region', i: 'wifi', run: function () { closeLauncher(); click('au-conn-btn'); } });
    a.push({ t: 'Settings', s: 'Themes, privacy, cloaking and more', i: 'gear', run: function () { closeLauncher(); window.auOpenSettings && window.auOpenSettings(); } });
    return a;
  };
  var CMDS = function () {
    var c = [
      { key: 'wallpaper', t: 'Wallpaper', s: 'Change the wallpaper', i: 'image', pick: 'wallpaper' },
      { key: 'theme', t: THEME_WORD, s: 'Pick a theme, including the Christmas ones', i: 'palette', pick: 'theme' },
      { key: 'accent', t: 'Accent', s: 'Change the accent colour', i: 'palette', pick: 'accent' },
      { key: 'hide', t: 'Hide Aurora', s: 'Cover everything with the disguise site again', i: 'lock', run: function () { closeLauncher(); if (window.auDisguise) window.auDisguise.lock(); } },
      { key: 'float', t: 'Floating window', s: 'Open a site in a small window on top of Aurora', i: 'popup', run: function () { closeLauncher(); window.dispatchEvent(new CustomEvent('au-fw-pick')); } },
      { key: 'glass', t: 'Liquid Glass', s: 'Frosted glass panels, works with any theme', i: 'sparkle', run: function () {
        if (!window.auTheme) return;
        window.auTheme.setStyle(document.documentElement.getAttribute('data-au-style') === 'glass' ? '' : 'glass');
        renderL(true);
      } },
      { key: 'light', t: 'Light / dark', s: 'Switch your theme between dark and light mode', i: 'sun', run: function () {
        if (!window.auTheme) return;
        window.auTheme.setMode(document.documentElement.getAttribute('data-au-tone') === 'light' ? 'dark' : 'light');
        renderL(true);
      } }
    ];
    if (window.auFloat && !window.auFloat.enabled()) c = c.filter(function (x) { return x.key !== 'float'; });
    TOG.forEach(function (t) { c.push({ key: t.cls, t: t.t, s: t.s, i: t.i, tog: t }); });
    c.push({ key: 'settings', t: 'Settings', s: 'Open settings', i: 'gear', run: function () { closeLauncher(); window.auOpenSettings && window.auOpenSettings(); } });
    return c;
  };
  var PICK = {
    wallpaper: function () {
      var l = WALLS.map(function (w) { return { k: 'w', id: w.id, t: w.name, cur: wall === w.id }; });
      if (uploaded) l.push({ k: 'w', id: 'upload', t: 'Your wallpaper', cur: wall === 'upload' });
      l.push({ k: 'up', t: 'Upload image or video' });
      return l;
    },
    theme: function () { return THEMES.map(function (t) { return { k: 't', id: t[0], t: t[1], s: THEME_WORD, dots: t[2], cur: curTheme() === t[0] }; }); },
    accent: function () { return [{ k: 'a', id: null, t: 'Theme default', s: 'Uses the theme’s own colours', dots: ['#888888'], cur: !curAccent() }].concat(accentList().map(function (a) { return { k: 'a', id: a[0], t: a[1], s: a[0].toUpperCase(), dots: [a[0]], cur: (curAccent() || '').toLowerCase() === a[0].toLowerCase() }; })); }
  };
  var engineName = function () { var s = body.querySelector('.search-engine-list'); return s && s.selectedOptions && s.selectedOptions[0] ? s.selectedOptions[0].textContent : 'the web'; };
  var looksUrl = function (s) { return /^(https?:\/\/)?[^\s\/]+\.[a-z]{2,}(\/\S*)?$/i.test(s); };
  var itemsFor = function (raw) {
    L.mode = 'list';
    if (raw.charAt(0) === '>') {
      var q = raw.slice(1).trim().toLowerCase();
      if (PICK[q]) { L.mode = q; return PICK[q](); }
      return CMDS().filter(function (c) { return !q || c.key.indexOf(q) > -1 || c.t.toLowerCase().indexOf(q) > -1; }).map(function (c) { return { k: 'c', c: c }; });
    }
    var s = raw.trim(), ql = s.toLowerCase();
    var items = APPS().filter(function (a) { return !ql || (a.t + ' ' + a.s).toLowerCase().indexOf(ql) > -1; }).map(function (a) { return { k: 'app', a: a }; });
    if (ql) [].forEach.call(document.querySelectorAll('#au-tiles .au-tile:not(.au-add)'), function (tile) {
      var n = (tile.querySelector('.au-n') || {}).textContent || '';
      if (n.toLowerCase().indexOf(ql) > -1) items.push({ k: 'app', a: { t: n, s: tile.title, i: 'globe', run: function () { closeLauncher(); tile.click(); } } });
    });
    if (s) {
      var search = { k: looksUrl(s) ? 'url' : 'q', q: s };
      if (search.k === 'url') items.unshift(search);
      else {
        /* a title that starts with what you typed wins; the search comes right after it */
        var lead = items.filter(function (it) { return it.a.t.toLowerCase().indexOf(ql) === 0; });
        items = lead.concat([search], items.filter(function (it) { return lead.indexOf(it) < 0; }));
      }
    }
    return items;
  };
  var rowHtml = function (it, n) {
    /* Each opening tag is one complete literal: the build renames CSS classes, and it can only
     * rename a class="..." that sits whole inside one string (not one glued from pieces). */
    var open = n === L.sel ? '<button type="button" class="auh-lr auh-sel"' : '<button type="button" class="auh-lr"';
    var at = ' role="option" data-n="' + n + '" aria-selected="' + (n === L.sel) + '"';
    var tx = function (t, s) { return '<span class="auh-tx"><div class="auh-t">' + esc(t) + '</div>' + (s ? '<div class="auh-s">' + esc(s) + '</div>' : '') + '</span>'; };
    var ck = function (on) { return on ? '<span class="auh-ck">' + ic('check') + '</span>' : ''; };
    if (it.k === 'app') return open + at + '><span class="auh-gl">' + ic(it.a.i) + '</span>' + tx(it.a.t, it.a.s) + '</button>';
    if (it.k === 'q') return open + at + '><span class="auh-gl">' + ic('search') + '</span>' + tx('Search ' + engineName() + ' for “' + it.q + '”', 'Opens in a new tab') + '</button>';
    if (it.k === 'url') return open + at + '><span class="auh-gl">' + ic('globe') + '</span>' + tx('Open ' + it.q, 'Opens in a new tab through Aurora') + '</button>';
    if (it.k === 'c') return open + at + '><span class="auh-gl">' + ic(it.c.i) + '</span>' + tx(it.c.t, it.c.s) + (it.c.tog ? ck(togOn(it.c.tog.cls)) : '') + '</button>';
    if (it.k === 't' || it.k === 'a') return open + at + '><span class="auh-dots">' + it.dots.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</span>' + tx(it.t, it.s) + ck(it.cur) + '</button>';
    return '';
  };
  var wallCard = function (it, n) {
    var on = n === L.sel;
    var open = it.cur
      ? (on ? '<button type="button" class="auh-wc auh-sel auh-cur"' : '<button type="button" class="auh-wc auh-cur"')
      : (on ? '<button type="button" class="auh-wc auh-sel"' : '<button type="button" class="auh-wc"');
    var at = ' role="option" data-n="' + n + '" aria-selected="' + (n === L.sel) + '"';
    if (it.k === 'up') return open + at + '><div class="auh-th">' + ic('upload', 'width:24px;height:24px') + '</div>' + esc(it.t) + '</button>';
    var st = it.id === 'theme' ? 'background-image:radial-gradient(120% 90% at 50% 0%,var(--au-bg2),var(--au-bg0));' : (it.id === 'upload' ? (uploadedKind === 'video' ? (uploadedThumb ? 'background-image:url(' + uploadedThumb + ')' : 'background-image:radial-gradient(120% 90% at 50% 0%,var(--au-bg2),var(--au-bg0))') : 'background-image:url(' + uploaded + ')') : '');
    return open + at + '><div class="auh-th"' + (it.id !== 'theme' && it.id !== 'upload' ? ' data-wp="' + it.id + '"' : '') + ' style="' + st + '"></div>' + esc(it.t) + '</button>';
  };
  var rows = byId('auh-lrows');
  var renderL = function (keep) {
    var raw = linput.value, top = rows.scrollTop;
    L.items = itemsFor(raw); if (L.sel >= L.items.length) L.sel = Math.max(0, L.items.length - 1);
    byId('auh-lclear').hidden = !raw;
    if (!L.items.length) { rows.className = 'auh-lrows'; rows.innerHTML = '<div class="auh-empty">Nothing matches. Type &gt; to see commands.</div>'; return; }
    rows.className = L.mode === 'wallpaper' ? 'auh-lrows auh-strip' : 'auh-lrows';
    rows.innerHTML = L.items.map(L.mode === 'wallpaper' ? wallCard : rowHtml).join('');
    if (keep) rows.scrollTop = top; else { var s = rows.querySelector('[data-n="' + L.sel + '"]'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  };
  var runItem = function (it) {
    if (!it) return;
    if (it.k === 'app') { it.a.run(); return; }
    if (it.k === 'q' || it.k === 'url') {
      var inp = byId('au-search-input'), go = body.querySelector('.au-go'); closeLauncher();
      if (inp && go) { inp.value = it.q; go.click(); }
      return;
    }
    if (it.k === 'c') {
      var c = it.c;
      if (c.pick) { linput.value = '>' + c.pick; L.sel = 0; renderL(); return; }
      if (c.tog) { flip(c.tog); renderL(true); return; }
      c.run(); return;
    }
    if (it.k === 'w') { setWall(it.id); renderL(true); return; }
    if (it.k === 'up') { upfile.click(); return; }
    if (it.k === 't') { if (window.auTheme) window.auTheme.setTheme(it.id); renderL(true); return; }
    if (it.k === 'a') { if (window.auTheme) { if (it.id) window.auTheme.setAccent(it.id); else window.auTheme.setTheme(curTheme()); } renderL(true); }
  };
  linput.addEventListener('input', function () { L.sel = 0; renderL(); });
  byId('auh-lclear').addEventListener('click', function () { linput.value = ''; L.sel = 0; renderL(); linput.focus(); });
  rows.addEventListener('click', function (e) { var b = e.target.closest('[data-n]'); if (b) runItem(L.items[+b.getAttribute('data-n')]); });
  rows.addEventListener('mousemove', function (e) {
    var b = e.target.closest('[data-n]'); if (!b || +b.getAttribute('data-n') === L.sel) return;
    L.sel = +b.getAttribute('data-n');
    [].forEach.call(rows.querySelectorAll('[data-n]'), function (r) { var on = +r.getAttribute('data-n') === L.sel; r.classList.toggle('auh-sel', on); r.setAttribute('aria-selected', on); });
  });
  linput.addEventListener('keydown', function (e) {
    var strip = L.mode === 'wallpaper', n = L.items.length;
    if (e.key === 'ArrowDown' || (strip && e.key === 'ArrowRight')) { e.preventDefault(); L.sel = n ? (L.sel + 1) % n : 0; renderL(); }
    else if (e.key === 'ArrowUp' || (strip && e.key === 'ArrowLeft')) { e.preventDefault(); L.sel = n ? (L.sel - 1 + n) % n : 0; renderL(); }
    else if (e.key === 'Enter') { e.preventDefault(); runItem(L.items[L.sel]); }
  });

  /* ---- quick toggles ---- */
  var renderQuick = function () {
    byId('auh-qlist').innerHTML = TOG.map(function (t) {
      return '<div class="auh-qt"><span class="auh-gl">' + ic(t.i) + '</span><span class="auh-tx"><div class="auh-t">' + esc(t.t) + '</div><div class="auh-s">' + esc(t.s) + '</div></span>' +
        '<button type="button" class="auh-sw" role="switch" aria-checked="' + togOn(t.cls) + '" aria-label="' + esc(t.t) + '" data-tog="' + t.cls + '"><i></i></button></div>';
    }).join('');
    var nm = THEMES.filter(function (t) { return t[0] === curTheme(); })[0];
    byId('auh-qsum').textContent = 'Theme: ' + (nm ? nm[1] : 'Aurora');
  };
  byId('auh-qlist').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tog]'); if (!b) return;
    var t = TOG.filter(function (x) { return x.cls === b.getAttribute('data-tog'); })[0]; if (t) { flip(t); renderQuick(); }
  });
  byId('auh-qconn').addEventListener('click', function () { setOpen(quick, false); click('au-conn-btn'); });
  byId('auh-qset').addEventListener('click', function () { setOpen(quick, false); window.auOpenSettings && window.auOpenSettings(); });
  byId('auh-quick-btn').addEventListener('click', toggleQuick);
  byId('auh-launch-btn').addEventListener('click', function () { isOn(launcher) ? closeLauncher() : openLauncher(); });
  byId('auh-hint').addEventListener('click', function () { openLauncher(); });
  window.addEventListener('au-launcher', function () { isOn(launcher) ? closeLauncher() : openLauncher(); });
  window.auOpenLauncher = function () { openLauncher(); };
  if (/Mac|iPhone|iPad/.test(navigator.platform || '')) [].forEach.call(body.querySelectorAll('.auh-kk'), function (k) { k.textContent = '⌘'; });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); isOn(launcher) ? closeLauncher() : openLauncher(); return; }
    if (e.key === 'Escape') { if (isOn(launcher)) closeLauncher(); else if (isOn(quick)) setOpen(quick, false); }
  });
  document.addEventListener('pointerdown', function (e) {
    if (isOn(launcher) && !launcher.contains(e.target) && !e.target.closest('#auh-hint,#auh-launch-btn,#au-star-btn')) closeLauncher();
    if (isOn(quick) && !quick.contains(e.target) && !e.target.closest('#auh-quick-btn')) setOpen(quick, false);
  });
  /* leaving the home screen closes anything still open */
  new MutationObserver(function () { if (!body.classList.contains('au-on')) { setOpen(quick, false); } }).observe(body, { attributes: true, attributeFilter: ['class'] });
})();
