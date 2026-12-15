/* Aurora accounts: the sign-in card shown on the first visit, plus the account state
 * the rest of the page uses (window.auAccount). Talks to src/server/accounts.
 * Guests (flag "au-guest" in this browser) can use everything except the chat room. */
(function () {
  'use strict';
  var gate = document.getElementById('au-gate');
  if (!gate) return;
  var API = (gate.getAttribute('data-endpoint') || '/api/accounts').replace(/\/+$/, '');
  var $ = function (id) { return document.getElementById(id); };
  var GUEST_KEY = 'au-guest';
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage can be blocked */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };

  var state = { user: null, perms: [], google: null, lockdown: false, minPassword: 12, ready: false };
  var listeners = [];

  /* Backup for the cookie: the server hands back a session token when you sign in, and
   * it is sent as a header too. Browsers that drop or partition cookies (cloaked tabs,
   * school Chromebooks that clear cookies, in-app browsers) stay signed in this way. */
  var SESSION_KEY = 'au-session';
  function authHeaders(h) {
    var t = store.get(SESSION_KEY);
    if (t && /^[0-9a-f]{64}$/.test(t)) (h = h || {})['x-aurora-session'] = t;
    return h || {};
  }
  function api(method, path, body) {
    var opts = { method: method, credentials: 'same-origin', headers: authHeaders({}) };
    if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch(API + path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
    });
  }

  /* One empty answer from /me (a server restart, a dropped request, a proxy hiccup) must not
   * throw away the saved login token: that is what made people look signed out for good.
   * The token is only forgotten after two empty answers in a row, or when you sign out. */
  var misses = 0;
  /* GET /me, asked a second time after a short pause when it says "nobody" although a login
   * token is saved, so a single dropped answer never signs anyone out. */
  function check() {
    return api('GET', '/me').then(function (r) {
      if (!(r.ok && !r.data.user && store.get(SESSION_KEY))) return r;
      return new Promise(function (done) { setTimeout(done, 800); }).then(function () { return api('GET', '/me'); });
    });
  }
  function setMe(data) {
    if (data.session) { store.set(SESSION_KEY, data.session); misses = 0; }
    else if (data.user) misses = 0;
    else if (store.get(SESSION_KEY) && ++misses >= 2) { store.del(SESSION_KEY); misses = 0; }
    state.user = data.user || null;
    state.perms = data.perms || [];
    state.google = data.google || null;
    state.lockdown = !!data.lockdown;
    state.minPassword = data.minPassword || 12;
    state.ready = true;
    listeners.forEach(function (fn) { try { fn(state); } catch (e) { /* a listener must not break the others */ } });
    window.dispatchEvent(new CustomEvent('au-account', { detail: state }));
  }

  /* ---- clock + date on the card ---- */
  var DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  var MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  function tick() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    $('ax-hh').textContent = String(h % 12 || 12).padStart(2, '0');
    $('ax-mm').textContent = String(m).padStart(2, '0');
    $('ax-ap').textContent = h < 12 ? 'AM' : 'PM';
    $('ax-date').textContent = DAYS[d.getDay()] + ' • ' + MONTHS[d.getMonth()] + ' ' + d.getDate();
  }
  tick();
  setInterval(tick, 5000);

  /* ---- steps ---- */
  var steps = ['email', 'pass', 'reset', 'profile', 'help'];
  var current = 'email';
  var email = '';
  var mode = 'signin'; // or 'create'
  var busy = false;

  function show(step) {
    current = step;
    steps.forEach(function (s) { $('ax-' + s).hidden = s !== step; });
    $('ax-wait').hidden = true;
    var card = $('ax-card');
    card.setAttribute('data-step', step);
    var focus = { email: 'ax-email-in', pass: 'ax-pass-in', profile: 'ax-username', reset: 'ax-reset-code' }[step];
    if (focus) setTimeout(function () { var el = $(focus); if (el) el.focus({ preventScroll: true }); }, 30);
  }
  function msg(id, text, good) {
    var el = $(id);
    el.textContent = text || '';
    el.classList.toggle('ax-good', !!good);
  }
  function working(on) {
    busy = on;
    gate.classList.toggle('ax-busy', on);
  }
  function setAvatar(letter) {
    var el = $('ax-avatar-text');
    if (letter) { el.textContent = letter.toUpperCase(); el.classList.add('ax-letter'); }
  }
  function resetAvatar() {
    var el = $('ax-avatar-text');
    el.classList.remove('ax-letter');
    el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4.5-7 8-7s7 2 8 7"/></svg>';
  }

  function openGate(step) {
    setWantCreate(false);
    gate.hidden = false;
    document.documentElement.classList.add('ax-open');
    resetAvatar();
    if (step) show(step);
    else show('email');
  }
  function closeGate() {
    gate.hidden = true;
    document.documentElement.classList.remove('ax-open');
  }

  function goPassword(forCreate) {
    mode = forCreate ? 'create' : 'signin';
    $('ax-who-email').textContent = email;
    $('ax-pass-user').value = email;
    var input = $('ax-pass-in');
    input.value = '';
    input.placeholder = forCreate ? 'Choose a password' : 'Enter your password';
    input.setAttribute('autocomplete', forCreate ? 'new-password' : 'current-password');
    $('ax-pass-hint').textContent = forCreate ? 'Use at least ' + state.minPassword + ' characters.' : '';
    $('ax-pass-hint').hidden = !forCreate;
    $('ax-pass').querySelector('.ax-go').setAttribute('aria-label', forCreate ? 'Create account' : 'Sign in');
    msg('ax-pass-msg', '');
    setAvatar(email.charAt(0));
    show('pass');
  }

  function emailValue() {
    var v = $('ax-email-in').value.trim().toLowerCase();
    return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v) ? v : '';
  }

  /* The email step is either "sign in" (the default) or "create". The link under the
   * card flips between the two, so signing in never turns into making another account. */
  var wantCreate = false;
  function setWantCreate(on) {
    wantCreate = !!on;
    $('ax-email-in').placeholder = wantCreate ? 'Email for your new account' : 'Enter your email';
    $('ax-email').querySelector('.ax-go').setAttribute('aria-label', wantCreate ? 'Create account' : 'Sign in');
    $('ax-create').textContent = wantCreate ? 'Sign in instead' : 'Create an account';
    $('ax-email').setAttribute('data-mode', wantCreate ? 'create' : 'signin');
  }

  function checkEmail() {
    var v = emailValue();
    if (!v) { msg('ax-email-msg', 'Enter a valid email address.'); $('ax-email-in').focus(); return; }
    if (busy) return;
    msg('ax-email-msg', '');
    working(true);
    api('POST', '/check', { email: v }).then(function (r) {
      working(false);
      if (!r.ok) { msg('ax-email-msg', r.data.error || 'Could not reach Aurora. Try again.'); return; }
      email = v;
      if (r.data.exists && r.data.google) { msg('ax-email-msg', 'That account uses Google. Press Continue with Google.'); return; }
      if (wantCreate) {
        if (r.data.exists) {
          // Already has an account: sign in instead of failing or duplicating.
          setWantCreate(false);
          goPassword(false);
          msg('ax-pass-msg', 'You already have an account. Enter your password to sign in.', true);
        } else goPassword(true);
      } else if (r.data.exists) {
        goPassword(false);
      } else {
        msg('ax-email-msg', 'No account with that email yet. Press "Create an account" below.');
      }
    }).catch(function () { working(false); msg('ax-email-msg', 'Could not reach Aurora. Try again.'); });
  }

  function afterAuth(data) {
    setMe(data);
    store.del(GUEST_KEY);
    if (state.user && !state.user.profileDone) { openGate('profile'); return; }
    closeGate();
  }

  $('ax-email').addEventListener('submit', function (e) { e.preventDefault(); checkEmail(); });
  $('ax-create').addEventListener('click', function () {
    setWantCreate(!wantCreate);
    msg('ax-email-msg', '');
    $('ax-email-in').focus();
  });
  $('ax-back').addEventListener('click', function () { msg('ax-pass-msg', ''); resetAvatar(); setWantCreate(mode === 'create'); show('email'); });
  /* Close (X, Escape, or a click on the blurred background). Someone who is not signed in
   * is treated as a guest, so the card does not pop up again on every page load. */
  function dismiss() {
    if (busy) return;
    if (!state.user) store.set(GUEST_KEY, '1');
    closeGate();
    window.dispatchEvent(new CustomEvent('au-account', { detail: state }));
  }
  $('ax-close').addEventListener('click', dismiss);
  gate.querySelector('.ax-wall').addEventListener('click', dismiss);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !gate.hidden) dismiss(); });
  $('ax-guest').addEventListener('click', function () {
    store.set(GUEST_KEY, '1');
    closeGate();
    window.dispatchEvent(new CustomEvent('au-account', { detail: state }));
  });
  $('ax-blocked').addEventListener('click', function () { show('help'); });
  $('ax-help-back').addEventListener('click', function () { show('email'); });

  $('ax-pass').addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    var password = $('ax-pass-in').value;
    if (!password) { msg('ax-pass-msg', mode === 'create' ? 'Choose a password.' : 'Enter your password.'); return; }
    if (mode === 'create' && password.length < state.minPassword) { msg('ax-pass-msg', 'Use at least ' + state.minPassword + ' characters.'); return; }
    msg('ax-pass-msg', '');
    working(true);
    api('POST', mode === 'create' ? '/signup' : '/login', { email: email, password: password, remember: $('ax-remember').checked }).then(function (r) {
      working(false);
      if (!r.ok) {
        if (r.status === 409 && mode === 'create') { setWantCreate(false); goPassword(false); msg('ax-pass-msg', 'You already have an account. Enter your password to sign in.', true); return; }
        msg('ax-pass-msg', r.data.error || 'Something went wrong. Try again.'); return;
      }
      afterAuth(r.data);
    }).catch(function () { working(false); msg('ax-pass-msg', 'Could not reach Aurora. Try again.'); });
  });

  /* forgot password: a one-time code (emailed when the server can send mail, otherwise from a staff member), then a new password */
  function startReset(resend) {
    if (busy || !email) return;
    working(true);
    api('POST', '/forgot', { email: email }).then(function (r) {
      working(false);
      if (!r.ok) { msg('ax-pass-msg', r.data.error || 'Could not reach Aurora. Try again.'); if (!resend) return; msg('ax-reset-msg', r.data.error || 'Could not reach Aurora. Try again.'); return; }
      $('ax-reset-email').textContent = email;
      $('ax-reset-note').textContent = r.data.mail
        ? 'If that email has an account, we sent a code to it. It works for 30 minutes.'
        : 'Email reset is not set up here. Ask a staff member on Aurora (or the site owner) for a reset code, then enter it below.';
      $('ax-reset-hint').textContent = 'New password: at least ' + state.minPassword + ' characters.';
      if (!resend) { $('ax-reset-code').value = ''; $('ax-reset-pass').value = ''; msg('ax-reset-msg', ''); setAvatar(email.charAt(0)); show('reset'); }
      else msg('ax-reset-msg', r.data.mail ? 'A new code is on its way.' : 'Ask staff for a new code.', true);
    }).catch(function () { working(false); msg('ax-reset-msg', 'Could not reach Aurora. Try again.'); });
  }
  $('ax-forgot').addEventListener('click', function () { startReset(false); });
  $('ax-reset-resend').addEventListener('click', function () { startReset(true); });
  $('ax-reset-back').addEventListener('click', function () { goPassword(false); });
  $('ax-reset').addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    var code = $('ax-reset-code').value.trim(), password = $('ax-reset-pass').value;
    if (!code) { msg('ax-reset-msg', 'Enter the reset code.'); return; }
    if (password.length < state.minPassword) { msg('ax-reset-msg', 'Use at least ' + state.minPassword + ' characters.'); return; }
    msg('ax-reset-msg', '');
    working(true);
    api('POST', '/reset', { email: email, code: code, password: password, remember: $('ax-remember').checked }).then(function (r) {
      working(false);
      if (!r.ok) { msg('ax-reset-msg', r.data.error || 'Something went wrong. Try again.'); return; }
      afterAuth(r.data);
    }).catch(function () { working(false); msg('ax-reset-msg', 'Could not reach Aurora. Try again.'); });
  });

  /* profile */
  function profileReady() {
    var ok = /^[A-Za-z0-9_.]{3,20}$/.test($('ax-username').value) && $('ax-13').checked && $('ax-rules').checked;
    $('ax-profile-go').disabled = !ok;
  }
  ['ax-username', 'ax-13', 'ax-rules'].forEach(function (id) {
    $(id).addEventListener('input', profileReady);
    $(id).addEventListener('change', profileReady);
  });
  $('ax-profile').addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy || $('ax-profile-go').disabled) return;
    working(true);
    msg('ax-profile-msg', '');
    api('POST', '/profile', { username: $('ax-username').value, display: $('ax-display').value, over13: $('ax-13').checked, rules: $('ax-rules').checked }).then(function (r) {
      working(false);
      if (!r.ok) { msg('ax-profile-msg', r.data.error || 'Something went wrong. Try again.'); return; }
      afterAuth(r.data);
    }).catch(function () { working(false); msg('ax-profile-msg', 'Could not reach Aurora. Try again.'); });
  });

  /* Google sign-in (only offered when the server has GOOGLE_CLIENT_ID) */
  var gsiLoading = null;
  function loadGsi() {
    if (window.google && window.google.accounts) return Promise.resolve();
    if (gsiLoading) return gsiLoading;
    gsiLoading = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = resolve;
      s.onerror = function () { gsiLoading = null; reject(new Error('blocked')); };
      document.head.appendChild(s);
      setTimeout(function () { if (!(window.google && window.google.accounts)) { gsiLoading = null; reject(new Error('timeout')); } }, 9000);
    });
    return gsiLoading;
  }
  $('ax-google').addEventListener('click', function () {
    if (!state.google) return;
    $('ax-wait').hidden = false;
    loadGsi().then(function () {
      $('ax-wait').hidden = true;
      window.google.accounts.id.initialize({
        client_id: state.google,
        callback: function (resp) {
          working(true);
          api('POST', '/google', { credential: resp.credential }).then(function (r) {
            working(false);
            if (!r.ok) { msg('ax-email-msg', r.data.error || 'Google sign-in failed.'); return; }
            afterAuth(r.data);
          }).catch(function () { working(false); msg('ax-email-msg', 'Could not reach Aurora. Try again.'); });
        }
      });
      var holder = $('ax-google');
      var box = document.createElement('div');
      box.className = 'ax-gbtn';
      holder.replaceWith(box);
      window.google.accounts.id.renderButton(box, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', width: 280 });
    }).catch(function () {
      $('ax-wait').hidden = true;
      msg('ax-email-msg', 'Google did not load. It may be blocked on this network.');
      show('help');
    });
  });

  /* ---- the public API ---- */
  window.auAccount = {
    state: function () { return state; },
    has: function (perm) { return state.perms.indexOf(perm) !== -1; },
    api: api,
    headers: authHeaders,
    onChange: function (fn) { listeners.push(fn); if (state.ready) fn(state); },
    refresh: function () { return check().then(function (r) { if (r.ok) setMe(r.data); return state; }).catch(function () { return state; }); },
    /* A request answered "Sign in to do that" while the page still shows you signed in: ask the
     * server once more who you are and, if it knows you, run the request again. */
    recover: function (r, redo) {
      if (!r || r.status !== 401 || !state.user) return Promise.resolve(r);
      return window.auAccount.refresh().then(function () { return state.user ? redo() : r; });
    },
    open: function () { openGate('email'); },
    signOut: function () {
      return api('POST', '/logout', {}).then(function () {
        store.del(SESSION_KEY);
        return api('GET', '/me').then(function (r) { if (r.ok) setMe(r.data); store.del(GUEST_KEY); openGate('email'); });
      });
    }
  };

  /* ---- first visit ---- */
  check().then(function (r) {
    if (!r.ok) return;
    setMe(r.data);
    if (state.user) { if (!state.user.profileDone) openGate('profile'); return; }
    if (!store.get(GUEST_KEY)) openGate('email');
  }).catch(function () { /* the accounts API is not reachable (for example a static preview); stay out of the way */ });
})();
