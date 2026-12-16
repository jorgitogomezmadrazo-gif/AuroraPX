/* Aurora Account: the button under the dock, its menu, and the Account page
 * (aurora://account). Uses window.auAccount (aurora-accounts.js) for state and
 * the same /api/accounts server as the chat. Card colors are saved in this
 * browser only. */
(function () {
  'use strict';
  var pane = document.getElementById('au-acct');
  var root = document.getElementById('aa-root');
  var btn = document.getElementById('au-acct-btn');
  var menu = document.getElementById('au-acct-menu');
  if (!pane || !root || !btn || !menu) return;

  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage can be blocked */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  var acct = function () { return window.auAccount ? window.auAccount.state() : { user: null, perms: [] }; };
  var user = function () { var u = acct().user; return u && u.profileDone ? u : null; };
  var go = function (view) { window.dispatchEvent(new CustomEvent('au-view', { detail: view })); };
  var API = (pane.getAttribute('data-endpoint') || '/api/accounts').replace(/\/+$/, '');

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      // class and id go through className / .id on purpose: the build renames CSS
      // classes and ids and rewrites exactly these forms. A setAttribute(k, v) with a
      // variable key is not rewritten, which left this whole page unstyled.
      if (k === 'class') n.className = v;
      else if (k === 'id') n.id = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'value') n.value = v;
      else if (k === 'checked') n.checked = !!v;
      else if (k === 'selected') n.selected = !!v;
      else if (k === 'style') n.setAttribute('style', v);
      else if (k.slice(0, 2) === 'on') n[k] = v;
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function call(method, path, body, raw) {
    function once() {
      var o = { method: method, credentials: 'same-origin', headers: window.auAccount && window.auAccount.headers ? window.auAccount.headers({}) : {} };
      if (raw) { o.headers['Content-Type'] = raw.type || 'application/octet-stream'; o.body = raw; }
      else if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
      return fetch(API + path, o).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d }; });
      });
    }
    return once().then(function (r) { return window.auAccount && window.auAccount.recover ? window.auAccount.recover(r, once) : r; });
  }
  function imgUrl(id) { return API + '/chat/img/' + id; }
  function paintAvatar(node, u) {
    if (u.avatar) { node.style.background = 'center / cover no-repeat url("' + imgUrl(u.avatar) + '")'; node.textContent = ''; node.classList.remove('aa-letter'); }
    else { node.style.background = hueColor(u); node.textContent = initial(u); node.classList.add('aa-letter'); }
  }
  function initial(u) { return ((u.display || u.username || '?').trim().charAt(0) || '?').toUpperCase(); }
  function hueColor(u) { return 'hsl(' + (u.hue || 160) + ' 70% 55%)'; }

  /* ---- saved look (this browser only) ---- */
  var DEFAULT_LOOK = { top: '#14b8a6', bottom: '#0d2b24', nameMode: 'solid', nameA: '#ffffff', nameB: '#4ade80', glow: false, font: 'default' };
  function loadLook(u) {
    // The look lives on your account now. An older one saved in this browser is used until you save again.
    if (u && u.look) return Object.assign({}, DEFAULT_LOOK, u.look);
    try { return Object.assign({}, DEFAULT_LOOK, JSON.parse(store.get('au-acct-look') || '{}')); } catch (e) { return Object.assign({}, DEFAULT_LOOK); }
  }
  var FONTS = { 'default': 'inherit', rounded: '"Plus Jakarta Sans", "Rethink Sans", system-ui, sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: '"Source Code Pro", ui-monospace, monospace', cursive: '"Comic Sans MS", "Segoe Script", cursive' };
  function nameStyle(look) {
    var s = 'font-family:' + (FONTS[look.font] || 'inherit') + ';';
    if (look.nameMode === 'gradient') s += 'background:linear-gradient(90deg,' + look.nameA + ',' + look.nameB + ');-webkit-background-clip:text;background-clip:text;color:transparent;';
    else s += 'color:' + look.nameA + ';';
    if (look.glow) s += 'text-shadow:0 0 12px ' + (look.nameMode === 'gradient' ? look.nameB : look.nameA) + ';';
    return s;
  }

  /* ---- the button under the dock ---- */
  function paintButton() {
    var u = user();
    var av = document.getElementById('au-acct-av');
    var name = document.getElementById('au-acct-name');
    var sub = document.getElementById('au-acct-sub');
    if (!av) return;
    if (u) {
      paintAvatar(av, u);
      name.textContent = u.display || u.username;
      sub.textContent = '@' + u.username;
    } else {
      av.classList.remove('aa-letter');
      av.style.background = '';
      av.innerHTML = '<svg class="au-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4.5-7 8-7s7 2 8 7"/></svg>';
      name.textContent = 'Account';
      sub.textContent = 'Sign in';
    }
  }

  function closeMenu() { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
  function item(label, hint, run, danger) {
    return el('button', { type: 'button', role: 'menuitem', class: 'aa-mi' + (danger ? ' aa-danger' : ''), onclick: function () { closeMenu(); run(); } }, [
      el('span', { text: label }), hint ? el('small', { text: hint }) : null
    ]);
  }
  function openMenu() {
    var u = user();
    menu.textContent = '';
    if (u) {
      menu.appendChild(el('div', { class: 'aa-mhead' }, [
        (function () { var a = el('span', { class: 'aa-mav' }); paintAvatar(a, u); return a; })(),
        el('div', {}, [el('b', { text: u.display || u.username }), el('small', { text: '@' + u.username })])
      ]));
      menu.appendChild(item('Profile', 'Your card and look', function () { go('account'); showSection('top'); }));
      menu.appendChild(item('Account settings', 'Username, password, email', function () { go('account'); showSection('account'); }));
      menu.appendChild(item('Aurora Chat', 'Channels and members', function () { go('chat'); }));
      menu.appendChild(el('div', { class: 'aa-msep' }));
      menu.appendChild(item('Sign out', '', function () { if (window.auAccount) window.auAccount.signOut(); }, true));
    } else {
      menu.appendChild(el('div', { class: 'aa-mhead' }, [el('div', {}, [el('b', { text: 'Not signed in' }), el('small', { text: 'Sign in to chat and keep a profile' })])]));
      menu.appendChild(item('Sign in or create account', '', function () { if (window.auAccount) window.auAccount.open(); }));
      menu.appendChild(item('Browse Aurora Chat', 'Read-only as a guest', function () { go('chat'); }));
    }
    var r = btn.getBoundingClientRect();
    menu.hidden = false;
    var h = menu.offsetHeight, w = Math.max(r.width, 230);
    var top = r.top - h - 8;
    if (top < 8) top = Math.min(r.bottom + 8, window.innerHeight - h - 8);
    menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
    menu.style.top = Math.max(8, top) + 'px';
    menu.style.minWidth = w + 'px';
    btn.setAttribute('aria-expanded', 'true');
    var first = menu.querySelector('.aa-mi'); if (first) first.focus({ preventScroll: true });
  }
  btn.addEventListener('click', function (e) { e.stopPropagation(); if (menu.hidden) openMenu(); else closeMenu(); });
  document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { closeMenu(); btn.focus(); } });
  window.addEventListener('resize', closeMenu);


  /* ---- the page (Cherri-style profile) ---- */
  var wantSection = 'top';
  var viewing = null; // a username while looking at a public profile
  var openedAt = Date.now();
  function showSection(which) {
    wantSection = which;
    setTimeout(function () {
      var t = which === 'account' ? document.getElementById('aa-sec-account') : pane;
      if (!t) return;
      if (which === 'account') t.scrollIntoView({ block: 'start' }); else pane.scrollTop = 0;
    }, 60);
  }

  function btnEl(label, run, kind) { return el('button', { type: 'button', class: 'aa-btn' + (kind ? ' aa-' + kind : ''), text: label, onclick: run }); }
  function note(text, good) { return el('p', { class: 'aa-note' + (good ? ' aa-good' : ''), role: 'status', text: text || '' }); }
  function setNote(n, text, good) { n.textContent = text; n.classList.toggle('aa-good', !!good); }
  /* a settings row: title + hint on the left, controls on the right */
  function row(title, hint, controls, extra) {
    return el('div', { class: 'aa-row' }, [
      el('div', { class: 'aa-rt' }, [el('b', { text: title }), hint ? el('small', { text: hint }) : null]),
      controls ? el('div', { class: 'aa-rc' }, Array.isArray(controls) ? controls : [controls]) : null,
      extra || null
    ]);
  }
  function section(title, kids, id) { return el('section', { class: 'aa-sec', id: id }, [el('h2', { text: title })].concat(kids)); }
  function when(ms) { return ms ? new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).toLowerCase() : ''; }

  /* the profile card: banner strip on top of the gradient, avatar, name, handle, bio */
  function bannerCss(banner) {
    if (!banner) return '';
    if (banner.indexOf('img:') === 0) return 'center / cover no-repeat url("' + imgUrl(banner.slice(4)) + '")';
    return banner;
  }
  function buildCard(u, look, opts) {
    opts = opts || {};
    var av = el('span', { class: 'aa-cav' }); paintAvatar(av, u);
    var strip = el('div', { class: 'aa-cban', id: opts.live ? 'aa-cban' : null, style: u.banner ? 'background:' + bannerCss(u.banner) : '' });
    var card = el('div', { class: 'aa-card', id: opts.live ? 'aa-card' : null, style: 'background:linear-gradient(180deg,' + look.top + ',' + look.bottom + ')' }, [
      strip,
      av,
      el('div', { class: 'aa-cbody' }, [
        el('div', { class: 'aa-cname', id: opts.live ? 'aa-cname' : null, style: nameStyle(look), text: u.display || u.username }),
        el('div', { class: 'aa-chandle', text: '@' + u.username + (u.pronouns ? ' · ' + u.pronouns : '') }),
        u.roles && u.roles.length ? el('div', { class: 'aa-roles' }, u.roles.map(function (r) { return el('span', { class: 'aa-role', style: 'color:' + (r.color || ''), text: r.badge || r.name }); })) : null,
        u.bio ? el('div', { class: 'aa-bio', text: u.bio }) : null
      ])
    ]);
    return card;
  }
  function statusLine(text) {
    var t = el('small', { id: 'aa-elapsed', text: '0:00 elapsed' });
    return el('div', { class: 'aa-active' }, [
      el('span', { class: 'aa-ring', 'aria-hidden': 'true' }),
      el('div', {}, [el('small', { class: 'aa-cap', text: 'ACTIVE IN' }), el('b', { text: text }), t])
    ]);
  }
  setInterval(function () {
    var t = document.getElementById('aa-elapsed'); if (!t) return;
    var s = Math.floor((Date.now() - openedAt) / 1000);
    t.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' elapsed';
  }, 1000);

  /* an inline editor that swaps a row's button for a field */
  function inlineEditor(box, opts) {
    function view() { box.textContent = ''; box.appendChild(btnEl(opts.button, edit)); if (opts.extra) opts.extra.forEach(function (b) { box.appendChild(b); }); }
    function edit() {
      box.textContent = '';
      var input = opts.multiline
        ? el('textarea', { class: 'aa-in aa-ta', maxlength: String(opts.max), rows: '3', 'aria-label': opts.label, value: opts.value() })
        : el('input', { class: 'aa-in', type: opts.type || 'text', maxlength: String(opts.max), 'aria-label': opts.label, value: opts.value(), placeholder: opts.placeholder || '' });
      var msg = note('');
      box.appendChild(input);
      box.appendChild(btnEl('Save', function () {
        opts.save(input.value).then(function (r) {
          if (!r.ok) { setNote(msg, r.data.error || 'Could not save.'); return; }
          if (window.auAccount) window.auAccount.refresh();
        });
      }, 'primary'));
      box.appendChild(btnEl('Cancel', view));
      box.appendChild(msg);
      input.focus();
    }
    view();
    return box;
  }

  function pickImage(kind, msg) {
    var f = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp', hidden: true });
    f.onchange = function () {
      var file = f.files && f.files[0];
      if (!file) return;
      if (file.size > 3 * 1024 * 1024) { setNote(msg, 'Pictures can be 3 MB at most.'); return; }
      setNote(msg, 'Uploading…', true);
      call('POST', '/account/image?as=' + kind, undefined, file).then(function (r) {
        if (!r.ok) { setNote(msg, r.data.error || 'Could not upload that.'); return; }
        setNote(msg, '', true);
        if (window.auAccount) window.auAccount.refresh();
      }).catch(function () { setNote(msg, 'Could not reach the server.'); });
    };
    document.body.appendChild(f);
    f.click();
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 60000);
  }
  function saveProfile(patch) { return call('POST', '/account/profile', patch); }

  function drawPublic(name) {
    root.textContent = '';
    root.appendChild(el('div', { class: 'aa-back' }, [btnEl('‹ Back', function () { viewing = null; draw(); }, 'ghost')]));
    var holder = el('div', { class: 'aa-pubwrap' }, [el('p', { class: 'aa-meta', text: 'Loading…' })]);
    root.appendChild(holder);
    call('GET', '/profile/view/' + encodeURIComponent(name)).then(function (r) {
      holder.textContent = '';
      if (!r.ok) { holder.appendChild(el('p', { class: 'aa-meta', text: r.data.error || 'Could not load that profile.' })); return; }
      var p = r.data.user;
      var look = Object.assign({}, DEFAULT_LOOK, p.look || {});
      var me = user();
      holder.appendChild(el('div', { class: 'aa-pub' }, [
        el('div', {}, [buildCard(p, look)]),
        el('div', { class: 'aa-pubside' }, [
          el('div', { class: 'aa-pubtop' }, [me && me.id === p.id ? btnEl('Edit profile', function () { viewing = null; draw(); }) : null]),
          statusLine(p.online ? 'Online now' : 'Offline'),
          p.bio ? el('div', { class: 'aa-about' }, [el('small', { class: 'aa-cap', text: 'ABOUT' }), el('p', { text: p.bio })]) : null,
          el('p', { class: 'aa-meta', text: 'Joined ' + when(p.joined) })
        ])
      ]));
    }).catch(function () { holder.textContent = 'Could not reach the server.'; });
  }

  function draw() {
    var u = user();
    root.textContent = '';
    if (viewing) { drawPublic(viewing); return; }
    if (!u) {
      root.appendChild(el('h1', { class: 'aa-h1', text: 'Account' }));
      root.appendChild(el('div', { class: 'aa-empty' }, [
        el('p', { text: acct().user ? 'Finish creating your profile to use your account.' : 'Sign in to see your profile, change your name and password, and chat with everyone.' }),
        btnEl(acct().user ? 'Finish profile' : 'Sign in or create account', function () { if (window.auAccount) window.auAccount.open(); }, 'primary')
      ]));
      return;
    }
    var look = loadLook(u);
    var draft = Object.assign({}, look);

    root.appendChild(el('div', { class: 'aa-top' }, [
      el('h1', { class: 'aa-h1', text: 'Profile' }),
      el('div', { class: 'aa-acts' }, [
        btnEl('View public profile', function () { viewing = u.username; draw(); }),
        btnEl('Browse members', function () {
          go('chat');
          setTimeout(function () { var b = document.getElementById('ac-members-btn'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); }, 150);
        })
      ])
    ]));
    root.appendChild(el('p', { class: 'aa-meta', text: 'account #' + u.id + (u.joined ? ' · joined ' + when(u.joined) : '') }));

    /* the card and what you are doing */
    root.appendChild(el('div', { class: 'aa-cardwrap' }, [buildCard(u, look, { live: true }), statusLine('On your profile')]));

    /* Profile rows */
    var nameBox = inlineEditor(el('div', { class: 'aa-inline' }), {
      button: 'Change', label: 'Display name', max: 24, value: function () { return u.display || u.username; },
      save: function (v) { return call('POST', '/account/display', { display: v }); }
    });
    var avMsg = note('');
    var avBox = el('div', { class: 'aa-inline' }, [
      btnEl('Change', function () { pickImage('avatar', avMsg); }),
      u.avatar ? btnEl('Remove', function () { saveProfile({ avatar: null }).then(function () { if (window.auAccount) window.auAccount.refresh(); }); }, 'ghost') : null
    ]);
    var banMsg = note('');
    var bannerColor = el('input', { type: 'color', class: 'aa-color', 'aria-label': 'Banner color', value: /^#[0-9a-f]{6}$/i.test(u.banner || '') ? u.banner : '#5865f2', hidden: true });
    var banBox = el('div', { class: 'aa-inline' }, [
      btnEl('Upload image', function () { pickImage('banner', banMsg); }),
      btnEl('Set color', function () {
        if (bannerColor.hidden) { bannerColor.hidden = false; setNote(banMsg, 'Pick a color, then press Save.', true); setSave.hidden = false; }
        else { bannerColor.hidden = true; setSave.hidden = true; setNote(banMsg, ''); }
      }),
      bannerColor,
      (function () { return null; })()
    ]);
    var setSave = btnEl('Save', function () {
      saveProfile({ banner: bannerColor.value }).then(function (r) { if (!r.ok) { setNote(banMsg, r.data.error || 'Could not save.'); return; } if (window.auAccount) window.auAccount.refresh(); });
    }, 'primary');
    setSave.hidden = true;
    banBox.appendChild(setSave);
    if (u.banner) banBox.appendChild(btnEl('Remove', function () { saveProfile({ banner: null }).then(function () { if (window.auAccount) window.auAccount.refresh(); }); }, 'ghost'));
    var bioBox = inlineEditor(el('div', { class: 'aa-inline' }), {
      button: 'Change', label: 'Bio', max: 190, multiline: true, value: function () { return u.bio || ''; },
      save: function (v) { return saveProfile({ bio: v }); }
    });
    var proBox = inlineEditor(el('div', { class: 'aa-inline' }), {
      button: u.pronouns ? 'Change' : 'Add', label: 'Pronouns', max: 20, placeholder: 'they/them', value: function () { return u.pronouns || ''; },
      save: function (v) { return saveProfile({ pronouns: v }); }
    });
    root.appendChild(section('Profile', [el('div', { class: 'aa-list' }, [
      row('Display name', u.display || u.username, nameBox),
      row('Avatar', 'Applies as soon as you pick a picture.', avBox, avMsg),
      row('Banner', 'A color is saved when you press Save. An uploaded image applies as soon as you pick it.', banBox, banMsg),
      row('Bio', u.bio || 'Nothing here yet.', bioBox),
      row('Pronouns', u.pronouns || 'Not set', proBox)
    ])]));

    /* Appearance */
    function preview() {
      var c = document.getElementById('aa-card'); if (c) c.style.background = 'linear-gradient(180deg,' + draft.top + ',' + draft.bottom + ')';
      var sw = document.getElementById('aa-swatch'); if (sw) sw.style.background = 'linear-gradient(180deg,' + draft.top + ',' + draft.bottom + ')';
      var n = document.getElementById('aa-cname'); if (n) n.setAttribute('style', nameStyle(draft));
      var pn = document.getElementById('aa-prevname'); if (pn) pn.setAttribute('style', nameStyle(draft));
    }
    function color(key, label) {
      var input = el('input', { type: 'color', class: 'aa-color', value: draft[key], 'aria-label': label, oninput: function () { draft[key] = input.value; preview(); } });
      return el('label', { class: 'aa-colorlab' }, [input, el('span', { text: label })]);
    }
    function persist(msg, then) {
      saveProfile({ look: draft }).then(function (r) {
        if (!r.ok) { setNote(msg, r.data.error || 'Could not save.'); return; }
        store.set('au-acct-look', JSON.stringify(draft));
        setNote(msg, 'Saved.', true);
        if (then) then();
        if (window.auAccount) window.auAccount.refresh();
      });
    }
    var cardMsg = note('', true);
    var gradBlock = el('div', { class: 'aa-block' }, [
      el('b', { text: 'Profile card gradient' }),
      el('small', { text: 'Two colors, top to bottom. Shown behind your profile card.' }),
      el('div', { class: 'aa-line' }, [
        el('span', { class: 'aa-swatch', id: 'aa-swatch', style: 'background:linear-gradient(180deg,' + draft.top + ',' + draft.bottom + ')' }),
        el('div', { class: 'aa-colors' }, [color('top', 'Top'), color('bottom', 'Bottom')]),
        el('span', { class: 'aa-grow' }),
        el('div', { class: 'aa-stack' }, [
          btnEl('Save', function () { persist(cardMsg); }, 'primary'),
          btnEl('Clear', function () { draft.top = DEFAULT_LOOK.top; draft.bottom = DEFAULT_LOOK.bottom; persist(cardMsg, draw); }, 'ghost')
        ])
      ]),
      cardMsg
    ]);

    var seg = el('div', { class: 'aa-seg', role: 'group', 'aria-label': 'Username style' });
    function segBtn(mode, label) {
      return el('button', { type: 'button', class: draft.nameMode === mode ? 'aa-on' : '', text: label, 'aria-pressed': draft.nameMode === mode ? 'true' : 'false', onclick: function () { draft.nameMode = mode; paintSeg(); preview(); } });
    }
    var colorB = color('nameB', 'Right'); colorB.id = 'aa-colorB';
    function paintSeg() {
      seg.textContent = '';
      seg.appendChild(segBtn('solid', 'Solid color'));
      seg.appendChild(segBtn('gradient', 'Gradient'));
      colorB.hidden = draft.nameMode !== 'gradient';
    }
    var fontSel = el('select', { class: 'aa-in', 'aria-label': 'Font', onchange: function () { draft.font = fontSel.value; preview(); } },
      [['default', 'Default'], ['rounded', 'Rounded'], ['serif', 'Serif'], ['mono', 'Monospace'], ['cursive', 'Gochi Hand (handwritten)']].map(function (f) {
        return el('option', { value: f[0], text: f[1], selected: draft.font === f[0] });
      }));
    var glow = el('input', { type: 'checkbox', checked: draft.glow, onchange: function () { draft.glow = glow.checked; preview(); } });
    var styleMsg = note('', true);
    var styleBlock = el('div', { class: 'aa-block' }, [
      el('b', { text: 'Username style' }),
      el('small', { text: 'Applied to your display name in chat and profile cards.' }),
      el('div', { class: 'aa-prev' }, [el('span', { id: 'aa-prevname', style: nameStyle(draft), text: u.display || u.username })]),
      seg,
      el('div', { class: 'aa-line' }, [color('nameA', 'Left'), colorB]),
      el('label', { class: 'aa-check' }, [glow, el('span', { text: 'Add glow' })]),
      el('label', { class: 'aa-field' }, [el('small', { text: 'Font' }), fontSel]),
      el('div', { class: 'aa-line aa-end' }, [
        btnEl('Reset', function () { ['nameMode', 'nameA', 'nameB', 'glow', 'font'].forEach(function (k) { draft[k] = DEFAULT_LOOK[k]; }); persist(styleMsg, draw); }, 'ghost'),
        btnEl('Save', function () { persist(styleMsg); }, 'primary')
      ]),
      styleMsg
    ]);
    paintSeg();
    root.appendChild(section('Appearance', [el('div', { class: 'aa-list' }, [gradBlock, styleBlock])]));

    /* Account */
    var pwBox = el('div', { class: 'aa-inline' });
    function pwView() { pwBox.textContent = ''; pwBox.appendChild(btnEl(u.hasPassword ? 'Change' : 'Set password', pwEdit)); }
    function pwEdit() {
      pwBox.textContent = '';
      var cur = u.hasPassword ? el('input', { class: 'aa-in', type: 'password', placeholder: 'Current password', autocomplete: 'current-password' }) : null;
      var next = el('input', { class: 'aa-in', type: 'password', placeholder: 'New password (' + (acct().minPassword || 12) + '+ characters)', autocomplete: 'new-password' });
      var msg = note('');
      if (cur) pwBox.appendChild(cur);
      pwBox.appendChild(next);
      pwBox.appendChild(btnEl('Save', function () {
        call('POST', '/account/password', { current: cur ? cur.value : '', password: next.value }).then(function (r) {
          setNote(msg, r.ok ? 'Password changed. Other devices were signed out.' : (r.data.error || 'Could not change it.'), r.ok);
          if (r.ok) setTimeout(function () { if (window.auAccount) window.auAccount.refresh(); }, 1200);
        });
      }, 'primary'));
      pwBox.appendChild(btnEl('Cancel', pwView));
      pwBox.appendChild(msg);
    }
    pwView();
    root.appendChild(section('Account', [el('div', { class: 'aa-list' }, [
      row('Username', '@' + u.username + ' · set when you created your profile', null),
      row('Password', u.viaGoogle && !u.hasPassword ? 'You sign in with Google. You can also set a password.' : '••••••••••••', pwBox),
      row('Email', u.email, null),
      row('Roles', u.roles && u.roles.length ? u.roles.map(function (r) { return r.name; }).join(', ') : 'Member', null),
      row('Stay signed in', 'You stay signed in for 180 days and it renews every time you visit.', null),
      row('Log out', 'Signs you out on this device only.', btnEl('Log out', function () { if (window.auAccount) window.auAccount.signOut(); }, 'danger'))
    ])], 'aa-sec-account'));

    if (wantSection === 'account') showSection('account');
  }

  /* ---- keep everything in sync with the account state ---- */
  function sync() { paintButton(); draw(); }
  window.addEventListener('au-account', sync);
  window.addEventListener('au-view-change', function (e) {
    if (e.detail === 'account') { openedAt = Date.now(); viewing = null; if (window.auAccount) window.auAccount.refresh().then(draw); else draw(); }
  });
  if (window.auAccount) window.auAccount.onChange(sync); else sync();
})();
