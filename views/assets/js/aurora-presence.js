/* Aurora presence: tells the chat server what you are doing on Aurora so the member
 * list can show it ("Playing Slope", "Reading Berserk", "Chatting in #general").
 *
 * Only the rough activity is shared: which page you are on, the name of the game or
 * manga you opened, and the chat channel you are in. Website addresses and anything you
 * browse in the proxy are never sent. Signed-in members can switch it off (Members
 * panel, the menu next to the title); then others only see that you are online.
 * Nothing is sent for guests. */
(function () {
  'use strict';
  var gate = document.getElementById('au-gate');
  if (!gate) return;
  var API = (gate.getAttribute('data-endpoint') || '/api/accounts').replace(/\/+$/, '');
  var SHARE_KEY = 'au-share-activity';
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage can be blocked */ } }
  };

  var view = 'home';
  var detail = {};
  var share = store.get(SHARE_KEY) !== '0';
  var lastInput = Date.now();
  var lastBody = '';
  var wait = 0;

  var signedIn = function () {
    var a = window.auAccount && window.auAccount.state();
    return !!(a && a.user && a.user.profileDone);
  };
  var inVoice = function () { return !!(window.auVoice && window.auVoice.state().joined); };
  // Away: tab in the background or no clicks or keys for 5 minutes. Talking in voice counts as active.
  var away = function () { return !inVoice() && (document.hidden || Date.now() - lastInput > 300000); };

  function body() {
    var wantsDetail = view === 'games' || view === 'music' || view === 'manga' || view === 'chat';
    return JSON.stringify({ view: view, detail: wantsDetail && detail[view] != null ? detail[view] : '', share: share, away: away() });
  }
  function send(extra) {
    if (!signedIn()) return;
    var text = extra || body();
    if (!extra) lastBody = text;
    try {
      fetch(API + '/chat/presence', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: Object.assign({ 'Content-Type': 'application/json' }, (window.auAccount && window.auAccount.headers ? window.auAccount.headers({}) : {})), body: text }).catch(function () { /* offline */ });
    } catch (e) { /* ignore */ }
  }
  // Changes go out after a short pause, so flipping through pages sends one message.
  function changed() {
    clearTimeout(wait);
    wait = setTimeout(function () { if (body() !== lastBody) send(); }, 1200);
  }

  window.addEventListener('au-view-change', function (e) { view = String(e.detail || 'home'); changed(); });
  window.addEventListener('au-activity', function (e) {
    var d = e.detail || {};
    if (!d.source) return;
    detail[d.source] = d.detail == null ? null : d.detail;
    changed();
  });
  window.addEventListener('au-account', function () { lastBody = ''; if (signedIn()) send(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) changed(); else send(); });
  var bump = function () {
    var was = Date.now() - lastInput > 300000;
    lastInput = Date.now();
    if (was) send();
  };
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (name) { window.addEventListener(name, bump, { passive: true }); });
  window.addEventListener('pagehide', function () { send(JSON.stringify({ offline: true })); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) send(); });
  setInterval(function () { if (signedIn()) send(); }, 25000);
  // The idle switch happens between heartbeats too.
  setInterval(function () { if (signedIn() && body() !== lastBody) send(); }, 30000);

  window.auPresence = {
    shares: function () { return share; },
    setShare: function (on) {
      share = !!on;
      store.set(SHARE_KEY, share ? '1' : '0');
      send();
    },
    view: function () { return view; }
  };
})();
