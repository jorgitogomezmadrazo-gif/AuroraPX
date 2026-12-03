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
  $('#au-mirror-btn').onclick = function () {
    var m = $('#mirror-links-menu');
    if (m && m.showPopover) { try { m.showPopover(); } catch (e) {} }
  };
  $('#au-close').onclick = function () { setDrawer(false); }; scrim.onclick = function () { setDrawer(false); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setDrawer(false); });

  /* ---- clock ---- */
  var clock = $('#au-clock');
  var tick = function () {
    var d = new Date();
    clock.textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' · ' +
      d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  };
  tick(); setInterval(tick, 15000);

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
  var COLORS = ['#ff4d5e', '#ffd34d', '#4ade80', '#38bdf8', '#c084fc', '#ff9f43'];
  var lights = function (el, up) {
    var w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; var n = Math.max(8, Math.round(w / 38));
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    var pts = [], d = '';
    for (var i = 0; i <= n; i++) {
      var x = (w / n) * i, sag = Math.sin((i / n) * Math.PI);
      var y = up ? h * 0.62 + sag * h * 0.22 : h * 0.38 - sag * h * 0.22;
      pts.push([x, y]); d += (i ? ' L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    var wire = document.createElementNS(ns, 'path'); wire.setAttribute('d', d); wire.setAttribute('fill', 'none'); wire.setAttribute('stroke', 'rgba(70,120,95,.9)'); wire.setAttribute('stroke-width', '1.6');
    svg.appendChild(wire);
    pts.forEach(function (p, i) {
      if (i === 0 || i === n) return;
      var c = COLORS[(i * 7 + (up ? 0 : 3)) % COLORS.length];
      var g = document.createElementNS(ns, 'g'); g.setAttribute('class', 'au-bulb'); g.style.animationDelay = ((i * 0.37) % 2.4).toFixed(2) + 's';
      var glow = document.createElementNS(ns, 'circle'); glow.setAttribute('cx', p[0]); glow.setAttribute('cy', p[1] + (up ? -4 : 4)); glow.setAttribute('r', 6); glow.setAttribute('fill', c); glow.setAttribute('opacity', '.28');
      var bulb = document.createElementNS(ns, 'ellipse'); bulb.setAttribute('cx', p[0]); bulb.setAttribute('cy', p[1] + (up ? -4 : 4)); bulb.setAttribute('rx', 2.6); bulb.setAttribute('ry', 3.8); bulb.setAttribute('fill', c);
      g.append(glow, bulb); svg.appendChild(g);
    });
    el.textContent = ''; el.appendChild(svg);
  };
  var drawLights = function () { lights($('.au-ltop'), true); lights($('.au-lbot'), false); };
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
})();
    
