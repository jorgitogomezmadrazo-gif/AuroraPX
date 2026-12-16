/* Disguise site.
 * Until you search for "Aurora", the whole page is covered by a made-up cancer-care charity site
 * ("Northfield Cancer Care Network" is an invented name). Searching "Aurora" there plays a short demo
 * video and then opens the Home screen. Settings > Search turns it on/off and can hide Aurora again.
 * Runs before the page paints (no defer) so Aurora never flashes first. */
(function () {
  'use strict';
  var root = document.documentElement;
  var NAME = 'Northfield Cancer Care Network';
  var TITLE = NAME + ' | Information, support and care';
  var ICON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#0f766e"/><path d="M16 7c4 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2-6 6-10Z" fill="#fff"/></svg>');
  var get = function (s, k) { try { return s.getItem(k); } catch (e) { return null; } };
  var put = function (s, k, v) { try { s.setItem(k, v); } catch (e) {} };
  var on = function () { return get(localStorage, 'au-dsg') !== '0'; };
  var unlocked = function () { return get(sessionStorage, 'au-dsg-open') === '1'; };
  var ov = null, saved = null, keep = 0, inro = false;

  var CSS = '' +
    'html.au-dsgon{overflow:hidden!important}' +
    '#au-dsg,#au-dsg *{box-sizing:border-box}' +
    '#au-dsg{position:fixed;inset:0;z-index:2147483000;overflow:auto;background:#f6faf9;color:#10302d;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-overflow-scrolling:touch}' +
    '#au-dsg a{color:inherit;text-decoration:none}' +
    '.au-dsg-top{background:#0b3d3a;color:#cfeeea;font-size:13px;padding:7px 20px;display:flex;gap:18px;justify-content:flex-end;flex-wrap:wrap}' +
    '.au-dsg-nav{display:flex;align-items:center;gap:26px;padding:14px 24px;background:#fff;border-bottom:1px solid #dcebe8;flex-wrap:wrap}' +
    '.au-dsg-logo{display:flex;align-items:center;gap:10px;font-weight:700;font-size:19px;color:#0b3d3a;line-height:1.1}' +
    '.au-dsg-logo small{display:block;font-weight:500;font-size:12px;color:#4d7b76;letter-spacing:.02em}' +
    '.au-dsg-links{display:flex;gap:22px;margin-left:auto;font-size:15px;color:#27514d;flex-wrap:wrap}' +
    '.au-dsg-links a:hover{color:#0f766e}' +
    '.au-dsg-hero{background:linear-gradient(135deg,#e3f3f0,#f3f9f7 60%,#eaf4ee);padding:56px 24px 46px;text-align:center;border-bottom:1px solid #dcebe8}' +
    '.au-dsg-hero h1{margin:0 auto 10px;max-width:720px;font-size:clamp(28px,5vw,44px);line-height:1.15;color:#0b3d3a;font-weight:750}' +
    '.au-dsg-hero p{margin:0 auto 26px;max-width:620px;color:#3d6762;font-size:17px}' +
    '.au-dsg-form{display:flex;max-width:640px;margin:0 auto;background:#fff;border:2px solid #0f766e;border-radius:14px;overflow:hidden;box-shadow:0 8px 24px rgba(15,118,110,.12)}' +
    '.au-dsg-form input{flex:1;min-width:0;border:0;outline:0;padding:15px 18px;font:inherit;color:#10302d;background:transparent}' +
    '.au-dsg-form button{border:0;background:#0f766e;color:#fff;font:inherit;font-weight:600;padding:0 24px;cursor:pointer}' +
    '.au-dsg-form button:hover{background:#0b5f58}' +
    '.au-dsg-chips{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:16px;font-size:14px;color:#3d6762}' +
    '.au-dsg-chips a{padding:5px 13px;border:1px solid #b9d9d4;border-radius:99px;background:#fff;cursor:pointer}' +
    '.au-dsg-chips a:hover{border-color:#0f766e;color:#0f766e}' +
    '.au-dsg-res{max-width:760px;margin:26px auto 0;text-align:left}' +
    '.au-dsg-res h3{margin:0 0 10px;font-size:15px;color:#3d6762;font-weight:600}' +
    '.au-dsg-item{display:block;background:#fff;border:1px solid #dcebe8;border-radius:12px;padding:13px 16px;margin:0 0 10px;cursor:pointer}' +
    '.au-dsg-item:hover{border-color:#0f766e}' +
    '.au-dsg-item b{display:block;color:#0b3d3a}' +
    '.au-dsg-item span{color:#4d7b76;font-size:14.5px}' +
    '.au-dsg-note{background:#fff7e6;border:1px solid #f0dca8;color:#6b5314;border-radius:10px;padding:10px 14px;margin:0 0 12px;font-size:14px}' +
    '.au-dsg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:18px;max-width:1040px;margin:38px auto;padding:0 24px}' +
    '.au-dsg-card{background:#fff;border:1px solid #dcebe8;border-radius:16px;padding:22px}' +
    '.au-dsg-card i{display:grid;place-items:center;width:42px;height:42px;border-radius:12px;background:#e3f3f0;color:#0f766e;font-style:normal;font-size:20px;margin-bottom:12px}' +
    '.au-dsg-card h2{margin:0 0 6px;font-size:18px;color:#0b3d3a}' +
    '.au-dsg-card p{margin:0;color:#4d7b76;font-size:15px}' +
    '.au-dsg-band{background:#0b3d3a;color:#d6f1ed;text-align:center;padding:34px 24px}' +
    '.au-dsg-band h2{margin:0 0 6px;font-size:22px;color:#fff}' +
    '.au-dsg-band p{margin:0;opacity:.85}' +
    '.au-dsg-foot{padding:22px 24px;color:#5d8782;font-size:13px;text-align:center}' +
    /* intro video */
    '#au-dsg-intro{position:fixed;inset:0;z-index:2147483001;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:20px;background:radial-gradient(1000px 600px at 50% 0,#0f3a2e,#040a09);color:#e8fff6;font-family:system-ui,sans-serif;opacity:0;transition:opacity .45s}' +
    '#au-dsg-intro.au-dsg-in{opacity:1}' +
    '#au-dsg-intro h2{margin:0;font-size:26px;letter-spacing:.03em}' +
    '#au-dsg-intro video{width:min(960px,100%);max-height:62vh;border-radius:16px;background:#000;box-shadow:0 24px 70px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.1)}' +
    '.au-dsg-btns{display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:center}' +
    '.au-dsg-btns button{border:0;border-radius:12px;padding:11px 22px;font:600 15px system-ui,sans-serif;cursor:pointer;background:rgba(255,255,255,.12);color:#e8fff6}' +
    '.au-dsg-btns button.au-dsg-go{background:#3be0a8;color:#03261b}' +
    '.au-dsg-btns a{font-size:13px;color:#8fc4b2;cursor:pointer;text-decoration:underline}' +
    '@media (max-width:640px){.au-dsg-links{margin-left:0;gap:14px}.au-dsg-top{justify-content:center}.au-dsg-hero{padding:38px 16px 34px}}';

  var PAGES = [
    ['Understanding a diagnosis', 'Plain-language guides to the questions people often have at the start.', 'diagnosis understanding guide stage types questions'],
    ['Preparing for appointments', 'Checklists and question lists to bring to visits with your care team.', 'appointment visit doctor prepare questions team'],
    ['Support groups and counselling', 'Meet others, in person or online, and find trained counsellors.', 'support group counselling counseling emotional mental talk'],
    ['Screening information', 'What screening is, who is invited and how to ask your doctor.', 'screening check checkup early test'],
    ['Information for caregivers', 'Practical help and breaks for family members and carers.', 'caregiver carer family help respite'],
    ['Nutrition and wellbeing', 'Everyday guidance on eating, rest and staying active.', 'nutrition food diet eating exercise wellbeing sleep'],
    ['Practical and financial help', 'Transport, insurance questions and local assistance programmes.', 'insurance cost financial money transport practical'],
    ['Research and clinical trials explained', 'How studies work and how to ask whether one could be right for you.', 'research trial trials study clinical'],
    ['Events and volunteering', 'Community events, walks and ways to give your time.', 'event events volunteer walk community']
  ];

  var HTML = '' +
    '<div class="au-dsg-top"><span>Helpline: 1-800-555-0142 (weekdays)</span><a>Find a centre</a><a>Español</a></div>' +
    '<nav class="au-dsg-nav"><div class="au-dsg-logo"><svg width="38" height="38" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#0f766e"/><path d="M16 7c4 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2-6 6-10Z" fill="#fff"/></svg><div>Northfield<small>Cancer Care Network</small></div></div>' +
    '<div class="au-dsg-links"><a>Patients &amp; families</a><a>Screening</a><a>Support</a><a>Research</a><a>Get involved</a><a>About us</a></div></nav>' +
    '<header class="au-dsg-hero"><h1>Information and support, whenever you need it</h1><p>Guides, local services and a friendly helpline for people affected by cancer, and for the people who care about them.</p>' +
    '<form class="au-dsg-form" id="au-dsg-form" autocomplete="off"><input id="au-dsg-q" type="search" name="q" placeholder="Search for support, screening, services..." aria-label="Search this site" autocapitalize="off" spellcheck="false"><button type="submit">Search</button></form>' +
    '<div class="au-dsg-chips" id="au-dsg-chips"><span>Popular:</span><a data-q="screening">Screening</a><a data-q="support groups">Support groups</a><a data-q="caregivers">Caregivers</a><a data-q="appointments">Appointments</a></div>' +
    '<div class="au-dsg-res" id="au-dsg-res" hidden></div></header>' +
    '<section class="au-dsg-grid"><div class="au-dsg-card"><i>&#9825;</i><h2>Talk to someone</h2><p>Our helpline team can listen, share information and point you to local services.</p></div>' +
    '<div class="au-dsg-card"><i>&#9776;</i><h2>Guides and checklists</h2><p>Easy-to-read information you can save, print or share with family.</p></div>' +
    '<div class="au-dsg-card"><i>&#9679;</i><h2>Find support near you</h2><p>Groups, centres and community programmes across the region.</p></div></section>' +
    '<section class="au-dsg-band"><h2>You do not have to do this alone</h2><p>Call the helpline or send us a message and we will get back to you.</p></section>' +
    '<footer class="au-dsg-foot">&copy; Northfield Cancer Care Network. This site gives general information and does not replace advice from your own care team.</footer>';

  function setIcon() {
    var head = document.head || root;
    [].forEach.call(document.querySelectorAll('link[rel~="icon"],link[rel="shortcut icon"]'), function (l) { if (l.id !== 'au-dsg-ico') { l.setAttribute('data-dsg-off', l.getAttribute('rel')); l.setAttribute('rel', 'x-off'); } });
    var ic = document.getElementById('au-dsg-ico');
    if (!ic) { ic = document.createElement('link'); ic.id = 'au-dsg-ico'; ic.rel = 'icon'; ic.href = ICON; head.appendChild(ic); }
  }
  function cloak() { if (document.title !== TITLE) document.title = TITLE; if (document.head) setIcon(); }
  function uncloak() {
    var ic = document.getElementById('au-dsg-ico'); if (ic) ic.remove();
    [].forEach.call(document.querySelectorAll('link[data-dsg-off]'), function (l) { l.setAttribute('rel', l.getAttribute('data-dsg-off')); l.removeAttribute('data-dsg-off'); });
    if (saved !== null) document.title = saved;
  }
  var esc = function (s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function results(q) {
    var box = ov.querySelector('#au-dsg-res'), t = q.toLowerCase().trim();
    if (!t) { box.hidden = true; box.innerHTML = ''; return; }
    var words = t.split(/\s+/), hits = PAGES.filter(function (p) {
      var hay = (p[0] + ' ' + p[1] + ' ' + p[2]).toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) > -1; }) || words.some(function (w) { return w.length > 3 && hay.indexOf(w) > -1; });
    });
    box.hidden = false;
    box.innerHTML = '<h3>' + (hits.length ? hits.length + ' result' + (hits.length > 1 ? 's' : '') : 'No results') + ' for "' + esc(q) + '"</h3>' +
      hits.map(function (p) { return '<a class="au-dsg-item"><b>' + esc(p[0]) + '</b><span>' + esc(p[1]) + '</span></a>'; }).join('') +
      (hits.length ? '' : '<div class="au-dsg-item"><span>Try a different word, or call our helpline.</span></div>');
  }

  function lock() {
    if (ov) return;
    saved = document.title || ''; if (saved === TITLE) saved = '';
    ov = document.createElement('div'); ov.id = 'au-dsg'; ov.setAttribute('role', 'main'); ov.innerHTML = HTML;
    if (!document.getElementById('au-dsg-css')) { var st = document.createElement('style'); st.id = 'au-dsg-css'; st.textContent = CSS; (document.head || root).appendChild(st); }
    root.appendChild(ov); root.classList.add('au-dsgon');
    ov.addEventListener('keydown', function (e) { e.stopPropagation(); }, false);
    ov.addEventListener('keyup', function (e) { e.stopPropagation(); }, false);
    ov.querySelector('#au-dsg-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var q = ov.querySelector('#au-dsg-q').value;
      if (/aurora/i.test(q)) enter(); else results(q);
    });
    ov.addEventListener('click', function (e) {
      var t = e.target, el = t && t.closest ? t.closest('[data-q]') : null;
      if (el) { var q = el.getAttribute('data-q'); ov.querySelector('#au-dsg-q').value = q; results(q); return; }
      var it = t && t.closest ? t.closest('.au-dsg-item') : null;
      if (it && it.querySelector('b')) { var r = ov.querySelector('#au-dsg-res'); if (!r.querySelector('.au-dsg-note')) r.insertAdjacentHTML('afterbegin', '<div class="au-dsg-note">This page is being updated. Please check back soon.</div>'); }
    });
    cloak(); keep = setInterval(cloak, 1000);
    [].forEach.call(document.querySelectorAll('audio,video'), function (m) { try { m.pause(); } catch (e) {} });
    if (document.body) document.body.setAttribute('inert', '');
  }
  function reveal() {
    if (ov) { ov.remove(); ov = null; }
    clearInterval(keep); keep = 0; uncloak();
    root.classList.remove('au-dsgon');
    if (document.body) document.body.removeAttribute('inert');
    var i = document.getElementById('au-dsg-intro'); if (i) { i.classList.remove('au-dsg-in'); setTimeout(function () { i.remove(); }, 480); }
    inro = false;
    try { window.dispatchEvent(new CustomEvent('au-go-home')); } catch (e) {}
  }
  function demoSrc() { var d = document.getElementById('au-dsg-data'); return d ? d.getAttribute('data-demo') : ''; }
  function enter() {
    if (inro) return; put(sessionStorage, 'au-dsg-open', '1');
    var src = demoSrc();
    if (!src || get(localStorage, 'au-dsg-vid') === '0') { reveal(); return; }
    inro = true;
    var i = document.createElement('div'); i.id = 'au-dsg-intro';
    i.innerHTML = '<h2>Aurora</h2><video id="au-dsg-vid" muted playsinline autoplay preload="auto"></video><div class="au-dsg-btns"><button type="button" class="au-dsg-go">Enter Aurora</button><button type="button" class="au-dsg-skip">Skip</button><a class="au-dsg-never">Don\'t show this again</a></div>';
    root.appendChild(i);
    var v = i.querySelector('video'), done = false;
    var fin = function () { if (done) return; done = true; try { v.pause(); } catch (e) {} reveal(); };
    v.addEventListener('ended', fin); v.addEventListener('error', function () { setTimeout(fin, 300); });
    i.querySelector('.au-dsg-go').onclick = fin; i.querySelector('.au-dsg-skip').onclick = fin;
    i.querySelector('.au-dsg-never').onclick = function () { put(localStorage, 'au-dsg-vid', '0'); paint(); fin(); };
    v.src = src; var p = v.play(); if (p && p.catch) p.catch(function () { /* autoplay blocked: the buttons still work */ });
    requestAnimationFrame(function () { i.classList.add('au-dsg-in'); });
  }

  /* ---- settings switches ---- */
  function paint() {
    [].forEach.call(document.querySelectorAll('[data-dsgtog]'), function (c) { c.checked = on(); });
    [].forEach.call(document.querySelectorAll('[data-dsgvid]'), function (c) { c.checked = get(localStorage, 'au-dsg-vid') !== '0'; });
  }
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || !t.hasAttribute) return;
    if (t.hasAttribute('data-dsgtog')) { put(localStorage, 'au-dsg', t.checked ? '1' : '0'); paint(); }
    else if (t.hasAttribute('data-dsgvid')) { put(localStorage, 'au-dsg-vid', t.checked ? '1' : '0'); paint(); }
  });
  document.addEventListener('click', function (e) {
    var t = e.target, b = t && t.closest ? t.closest('[data-dsglock]') : null;
    if (b) { e.preventDefault(); hideNow(); }
  });
  function hideNow() {
    if (!on()) { put(localStorage, 'au-dsg', '1'); paint(); }
    try { sessionStorage.removeItem('au-dsg-open'); } catch (e) {}
    lock();
  }
  window.auDisguise = { lock: hideNow, enabled: on, open: unlocked };

  if (on() && !unlocked()) lock();
  document.addEventListener('DOMContentLoaded', function () {
    if (ov && document.body) document.body.setAttribute('inert', '');
    paint(); [600, 1800, 4500].forEach(function (ms) { setTimeout(paint, ms); });
    if (ov) { var q = ov.querySelector('#au-dsg-q'); if (q && !('ontouchstart' in window)) try { q.focus(); } catch (e) {} }
  });
})();
