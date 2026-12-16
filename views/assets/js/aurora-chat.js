/* Aurora Chat (aurora://chat). Draws what the server allows: channels in collapsible
 * categories, voice channels, messages, replies, reactions, image uploads, slash
 * commands, a member list that shows what people are doing, "more actions" menus, and
 * the staff admin panel. Message text is only ever set with textContent, never as HTML.
 * Voice calls live in aurora-voice.js and the activity reporting in aurora-presence.js. */
(function () {
  'use strict';
  var root = document.getElementById('au-chat');
  if (!root) return;
  var API = (root.getAttribute('data-endpoint') || '/api/accounts').replace(/\/+$/, '');
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else if (k === 'value') n.value = v;
      else if (k === 'checked') n.checked = !!v;
      else if (k === 'style') n.setAttribute('style', v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  };
  function loadMap(key) {
    try { var v = JSON.parse(store.get(key) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
  }
  function api(method, path, body, raw) {
    function once() {
      var opts = { method: method, credentials: 'same-origin', headers: (window.auAccount && window.auAccount.headers ? window.auAccount.headers({}) : {}) };
      if (raw) { opts.headers['Content-Type'] = raw.type || 'application/octet-stream'; opts.body = raw; }
      else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
      return fetch(API + path, opts).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
      });
    }
    return once().then(function (r) { return window.auAccount && window.auAccount.recover ? window.auAccount.recover(r, once) : r; });
  }

  var S = {
    channels: [], reactions: [], cur: 0, rev: 0, order: [], msgs: {}, nodes: {}, last: {},
    read: loadMap('ac-read'), replyTo: null, att: null, query: '', timer: 0, active: false, canSend: false, loading: false, notices: [], more: false,
    voice: {}, collapsed: loadMap('ac-collapsed'), muted: loadMap('ac-chmuted'), blocked: loadMap('ac-blocked'), reveal: {},
    navSig: '', voiceSig: '', membersSig: '', mTimer: 0, want: 0
  };
  var acct = function () { return window.auAccount ? window.auAccount.state() : { user: null, perms: [] }; };
  var can = function (p) { return acct().perms.indexOf(p) !== -1 || acct().perms.indexOf('admin') !== -1; };
  var isStaff = function () { return can('manage_roles') || can('view_audit') || can('ban') || can('manage_channels') || can('delete_others') || can('mute'); };
  var signedIn = function () { var u = acct().user; return !!(u && u.profileDone); };
  var narrow = function () { return window.innerWidth <= 800; };

  /* ---- icons (drawn as SVG, styled by the CSS) ---- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  var ICONS = {
    dots: ['M5 12h.01M12 12h.01M19 12h.01'],
    chevron: ['m6 9 6 6 6-6'],
    x: ['M6 6l12 12M18 6 6 18'],
    check: ['m5 12 5 5 9-10'],
    plus: ['M12 5v14M5 12h14'],
    smile: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M8.500 14a4 4 0 0 0 7 0', 'M9 9.500h.01M15 9.500h.01'],
    reply: ['M9 14 4 9l5-5', 'M4 9h10a6 6 0 0 1 6 6v3'],
    copy: ['M9 9h10v11H9z', 'M5 15V4h10'],
    at: ['M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z', 'M16 12v1.500a2.500 2.500 0 0 0 5 0V12a9 9 0 1 0-3.500 7.100'],
    user: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21c.6-4 3.500-6 8-6s7.400 2 8 6'],
    block: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M5.600 5.600l12.800 12.800'],
    flag: ['M5 21V4', 'M5 4h12l-2 4 2 4H5'],
    hash: ['M5 9h14M5 15h14M10 4 8 20M16 4l-2 16'],
    trash: ['M4 7h16', 'M10 11v6M14 11v6', 'M6 7l1 13h10l1-13', 'M9 7V4h6v3'],
    bell: ['M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2z', 'M10 21h4'],
    belloff: ['M6 16v-5a6 6 0 0 1 .8-3', 'M18 11v5l2 2H8', 'M10 21h4', 'M3 3l18 18'],
    edit: ['M4 20h4L19 9l-4-4L4 16v4z'],
    eye: ['M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
    eyeoff: ['M3 3l18 18', 'M10.600 6.100A9.700 9.700 0 0 1 12 6c6.500 0 10 6 10 6a17 17 0 0 1-3 3.600', 'M6.600 7.600A16 16 0 0 0 2 12s3.500 7 10 7a9.700 9.700 0 0 0 4.400-1']
  };
  function icon(name) {
    var defs = ICONS[name];
    if (!defs) return window.auVoice ? window.auVoice.icon(name) : document.createTextNode('');
    var s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    defs.forEach(function (d) { var p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', d); s.appendChild(p); });
    return s;
  }
  var CH_ICONS = { casino: '\u{1F3B2}' };
  function chIcon(c) {
    if (c.kind === 'voice') return icon('speaker');
    if (c.kind === 'announce') return document.createTextNode('\u{1F4E3}');
    return document.createTextNode(CH_ICONS[c.name] || '#');
  }

  /* ---- small renderers ---- */
  function avatar(user, size) {
    var a = el('span', { class: 'ac-av', style: 'background:hsl(' + (user ? user.hue : 160) + ' 45% 38%);width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.45) + 'px' });
    if (user && user.avatar) {
      a.style.background = 'center / cover no-repeat url("' + API + '/chat/img/' + user.avatar + '")';
      a.setAttribute('aria-label', (user.display || user.username || '') + ' avatar');
      return a;
    }
    a.textContent = user ? (user.display || user.username || '?').charAt(0).toUpperCase() : 'A';
    return a;
  }
  function badge(b) {
    return el('span', { class: 'ac-badge', style: '--b:' + b.color, title: b.name, text: b.badge });
  }
  var URL_RE = /(https?:\/\/[^\s<>"']+)/g;
  function richText(text) {
    var frag = document.createDocumentFragment();
    String(text).split(URL_RE).forEach(function (part, i) {
      if (i % 2 === 1) {
        var trimmed = part.replace(/[.,!?)\]]+$/, '');
        frag.appendChild(el('a', { href: trimmed, target: '_blank', rel: 'noopener noreferrer nofollow', text: trimmed }));
        if (trimmed.length < part.length) frag.appendChild(document.createTextNode(part.slice(trimmed.length)));
      } else if (part) frag.appendChild(document.createTextNode(part));
    });
    return frag;
  }
  function timeOf(ms) { return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  function dayKey(ms) { var d = new Date(ms); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function dayLabel(ms) {
    var d = new Date(ms), t = new Date();
    if (dayKey(ms) === dayKey(t.getTime())) return 'Today';
    if (dayKey(ms) === dayKey(t.getTime() - 86400000)) return 'Yesterday';
    return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  }
  var toastTimer = 0;
  function toast(text, ms) {
    var t = $('ac-toast');
    t.textContent = text;
    t.classList.add('ac-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('ac-show'); }, ms || 2400);
  }
  function copy(text, what) {
    var done = function () { toast((what || 'Text') + ' copied'); };
    var fallback = function () {
      var t = el('textarea', { style: 'position:fixed;top:0;left:0;opacity:0' });
      t.value = text;
      document.body.appendChild(t);
      t.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('Could not copy that'); }
      document.body.removeChild(t);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }

  /* ---- "more actions" menu ---- */
  function closeMenu() {
    var m = $('ac-ctx');
    if (!m.hidden) { m.hidden = true; m.textContent = ''; }
  }
  // items: { label, icon, danger, run } | { sep: true } | { emojis: [...], pick: fn }.
  // `anchor` is the button that opened it; `point` is where a right-click happened.
  function openMenu(items, anchor, point) {
    var m = $('ac-ctx');
    m.textContent = '';
    items.forEach(function (it) {
      if (!it) return;
      if (it.sep) { m.appendChild(el('div', { class: 'ac-ctxsep' })); return; }
      if (it.emojis) {
        var strip = el('div', { class: 'ac-ctxemo' });
        it.emojis.forEach(function (e) {
          strip.appendChild(el('button', { type: 'button', title: 'React', 'aria-label': 'React ' + e, text: e, onclick: function () { closeMenu(); it.pick(e); } }));
        });
        m.appendChild(strip);
        return;
      }
      m.appendChild(el('button', { type: 'button', role: 'menuitem', class: 'ac-ctxi' + (it.danger ? ' ac-warn' : ''), onclick: function () { closeMenu(); it.run(); } }, [
        it.icon ? icon(it.icon) : el('span', { class: 'ac-ctxgap' }),
        el('span', { text: it.label })
      ]));
    });
    m.hidden = false;
    var pr = root.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight, left, top;
    if (point) { left = point.x - pr.left; top = point.y - pr.top; }
    else {
      var r = anchor.getBoundingClientRect();
      left = (r.left - pr.left) < pr.width / 2 ? r.left - pr.left : r.right - pr.left - mw;
      top = r.bottom - pr.top + 4;
      if (top + mh > pr.height - 8) top = r.top - pr.top - mh - 4;
    }
    m.style.left = Math.max(8, Math.min(left, pr.width - mw - 8)) + 'px';
    m.style.top = Math.max(8, Math.min(top, pr.height - mh - 8)) + 'px';
    var first = m.querySelector('button');
    if (first && !point) first.focus();
  }

  /* ---- dialogs (profile card, report) ---- */
  function closeDialog() { var d = $('ac-dialog'); d.hidden = true; d.textContent = ''; }
  function openDialog(card) {
    var d = $('ac-dialog');
    d.textContent = '';
    d.appendChild(card);
    d.hidden = false;
  }
  function dialogHead(title) {
    return el('div', { class: 'ac-mhead' }, [el('h3', { text: title }), el('button', { type: 'button', class: 'ac-x', 'aria-label': 'Close', onclick: closeDialog }, [icon('x')])]);
  }
  function mention(user) {
    if ($('ac-compose').hidden) { toast('You cannot send messages in this channel.'); return; }
    var input = $('ac-input'), v = input.value;
    input.value = v + (v && !/\s$/.test(v) ? ' ' : '') + '@' + user.username + ' ';
    input.focus();
    autoGrow();
  }
  function isBlocked(id) { return !!S.blocked[id]; }
  function toggleBlock(user) {
    if (S.blocked[user.id]) { delete S.blocked[user.id]; toast('Unblocked ' + user.display); }
    else { S.blocked[user.id] = 1; toast('Blocked ' + user.display + '. You will not see their messages or hear them in voice.'); }
    store.set('ac-blocked', JSON.stringify(S.blocked));
    if (window.auVoice) window.auVoice.setBlocked(S.blocked);
    renderMessages();
    S.membersSig = '';
    if (!$('ac-memberpane').hidden) loadMembers();
  }
  function showProfile(id, fallback) {
    var card = el('div', { class: 'ac-modal ac-pcard' }, [dialogHead('Profile'), el('p', { class: 'ac-muted ac-pbody', text: 'Loading…' })]);
    openDialog(card);
    api('GET', '/chat/user?id=' + id).then(function (r) {
      var m = r.ok ? r.data.member : fallback;
      if (!m) { card.lastChild.textContent = (r.data && r.data.error) || 'Could not load this profile.'; return; }
      drawProfile(card, m);
    });
  }
  function drawProfile(card, m) {
    var me = acct().user, mine = !!(me && me.id === m.id);
    var top = m.roles && m.roles[0] ? m.roles[0] : null;
    var status = m.online === undefined ? '' : m.online ? (m.activity || 'Online') : 'Offline';
    var body = el('div', { class: 'ac-pbody' }, [
      el('div', { class: 'ac-pid' }, [
        el('span', { class: 'ac-avwrap' }, [avatar(m, 72), m.online === undefined ? null : el('i', { class: 'ac-st' + (m.online ? ' ac-live' : '') })]),
        el('div', { class: 'ac-pname' }, [
          el('b', { text: m.display, style: 'color:' + (m.color || (top ? top.color : '')) }),
          el('small', { text: '@' + m.username })
        ])
      ])
    ]);
    if (m.badges && m.badges.length) body.appendChild(el('div', { class: 'ac-pbadges' }, m.badges.map(badge)));
    if (status) body.appendChild(el('div', { class: 'ac-pstatus' }, [el('span', { text: status }), m.voice ? el('span', { text: ' · ' }) : null, m.voice ? icon('speaker') : null, m.voice ? el('span', { text: m.voice }) : null]));
    if (m.roles && m.roles.length) {
      body.appendChild(el('div', { class: 'ac-ptitle', text: 'Roles' }));
      body.appendChild(el('div', { class: 'ac-proles' }, m.roles.map(function (r) { return el('span', { class: 'ac-role', style: '--b:' + r.color, text: r.name }); })));
    }
    if (m.joined) {
      body.appendChild(el('div', { class: 'ac-ptitle', text: 'Aurora member since' }));
      body.appendChild(el('div', { text: new Date(m.joined).toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' }) }));
    }
    var btns = el('div', { class: 'ac-btns ac-pbtns' });
    if (signedIn()) btns.appendChild(el('button', { type: 'button', class: 'ac-primary', text: 'Mention', onclick: function () { closeDialog(); mention(m); } }));
    if (signedIn() && !mine) btns.appendChild(el('button', { type: 'button', class: 'ac-mini', text: isBlocked(m.id) ? 'Unblock' : 'Block', onclick: function () { toggleBlock(m); closeDialog(); } }));
    body.appendChild(btns);
    card.lastChild.replaceWith(body);
  }
  var REPORT_REASONS = ['Spam or advertising', 'Harassment or bullying', 'Hate speech', 'Sexual content', 'Sharing personal information', 'Something else'];
  function reportDialog(m) {
    var chosen = REPORT_REASONS[0];
    var details = el('input', { placeholder: 'Anything else the mods should know? (optional)', maxlength: 120 });
    var msg = el('div', { class: 'ac-aerr', id: 'ac-rerr' });
    var list = el('div', { class: 'ac-reasons' });
    REPORT_REASONS.forEach(function (label, i) {
      list.appendChild(el('label', {}, [el('input', { type: 'radio', name: 'ac-reason', checked: i === 0, onchange: function () { chosen = label; } }), label]));
    });
    var send = el('button', { type: 'button', class: 'ac-primary', text: 'Send report', onclick: function () {
      send.disabled = true;
      api('POST', '/chat/report', { id: m.id, reason: chosen + (details.value.trim() ? ': ' + details.value.trim() : '') }).then(function (r) {
        send.disabled = false;
        if (!r.ok) { msg.textContent = r.data.error || 'Could not send the report.'; return; }
        closeDialog();
        toast('Thanks. The moderators will take a look.');
      });
    } });
    openDialog(el('div', { class: 'ac-modal ac-rcard' }, [
      dialogHead('Report message'),
      el('div', { class: 'ac-pbody' }, [
        el('blockquote', { class: 'ac-rquote', text: (m.user ? m.user.display + ': ' : '') + (m.content || (m.att ? '[image]' : '')).slice(0, 160) }),
        el('div', { class: 'ac-ptitle', text: 'Why are you reporting it?' }), list,
        el('label', { class: 'ac-form' }, [details]), msg,
        el('div', { class: 'ac-btns' }, [send, el('button', { type: 'button', class: 'ac-mini', text: 'Cancel', onclick: closeDialog })])
      ])
    ]));
  }

  /* ---- channels ---- */
  function chanById(id) { for (var i = 0; i < S.channels.length; i++) if (S.channels[i].id === id) return S.channels[i]; return null; }
  function unreadOf(c) { return !S.muted[c.id] && c.id !== S.cur && (S.last[c.id] || c.last || 0) > (S.read[c.id] || 0); }
  function voiceUsers(c) {
    var v = window.auVoice ? window.auVoice.state() : null;
    return v && v.joined && v.ch === c.id ? v.members : (S.voice[c.id] || []);
  }
  function toggleCat(cat) {
    if (S.collapsed[cat]) delete S.collapsed[cat]; else S.collapsed[cat] = 1;
    store.set('ac-collapsed', JSON.stringify(S.collapsed));
    renderChannels();
  }
  function markRead(c) {
    var top = S.last[c.id] || c.last || 0;
    if (top) { S.read[c.id] = top; store.set('ac-read', JSON.stringify(S.read)); }
  }
  function chanMenu(c, anchor, point) {
    var v = window.auVoice ? window.auVoice.state() : null;
    var items = [
      { label: 'Mark as read', icon: 'check', run: function () { markRead(c); renderChannels(); } },
      { label: S.muted[c.id] ? 'Unmute channel' : 'Mute channel', icon: S.muted[c.id] ? 'bell' : 'belloff', run: function () {
        if (S.muted[c.id]) delete S.muted[c.id]; else S.muted[c.id] = 1;
        store.set('ac-chmuted', JSON.stringify(S.muted));
        renderChannels();
      } }
    ];
    if (c.kind === 'voice' && signedIn()) {
      if (v && v.joined && v.ch === c.id) items.unshift({ label: 'Disconnect', icon: 'hangup', danger: true, run: function () { window.auVoice.leave(); } });
      else items.unshift({ label: 'Join voice', icon: 'speaker', run: function () { openChannel(c.id); closeSide(); joinVoice(c); } });
    }
    items.push({ sep: true }, { label: 'Copy channel ID', icon: 'copy', run: function () { copy(String(c.id), 'Channel ID'); } });
    if (can('manage_channels')) items.push({ label: 'Edit channel', icon: 'edit', run: function () { openAdmin({ tab: 'channels', channelId: c.id }); } });
    openMenu(items, anchor, point);
  }
  function catMenu(cat, anchor) {
    var items = [
      { label: 'Mark all as read', icon: 'check', run: function () { S.channels.forEach(function (c) { if (c.category === cat) markRead(c); }); renderChannels(); } },
      { label: S.collapsed[cat] ? 'Expand category' : 'Collapse category', icon: 'chevron', run: function () { toggleCat(cat); } }
    ];
    if (can('manage_channels')) items.push({ sep: true }, { label: 'Create channel here', icon: 'plus', run: function () { openAdmin({ tab: 'channels', newIn: cat }); } });
    openMenu(items, anchor);
  }
  function clickChannel(c) {
    openChannel(c.id);
    closeSide();
    if (c.kind === 'voice') joinVoice(c);
  }
  function joinVoice(c) {
    if (!window.auVoice) { toast('Voice is not available here.'); return; }
    if (!signedIn()) { if (window.auAccount) window.auAccount.open(); return; }
    window.auVoice.join(c.id, c.name);
  }
  function renderChannels() {
    var nav = $('ac-channels');
    var vs = window.auVoice ? window.auVoice.state() : null;
    var sig = JSON.stringify([
      S.channels.map(function (c) { return [c.id, c.name, c.kind, c.locked ? 1 : 0, unreadOf(c) ? 1 : 0, voiceUsers(c).map(function (u) { return [u.id, u.display, u.muted ? 1 : 0, u.deaf ? 1 : 0]; })]; }),
      S.cur, S.collapsed, S.muted, vs && vs.joined ? vs.ch : 0
    ]);
    if (sig === S.navSig) return;
    S.navSig = sig;
    var keep = nav.scrollTop;
    nav.textContent = '';
    var groups = {}, order = [];
    S.channels.forEach(function (c) { if (!groups[c.category]) { groups[c.category] = []; order.push(c.category); } groups[c.category].push(c); });
    order.forEach(function (cat) {
      var closed = !!S.collapsed[cat];
      nav.appendChild(el('div', { class: 'ac-cathead' + (closed ? ' ac-closed' : '') }, [
        el('button', { type: 'button', class: 'ac-catbtn', 'aria-expanded': closed ? 'false' : 'true', onclick: function () { toggleCat(cat); } }, [icon('chevron'), el('span', { text: cat })]),
        el('button', { type: 'button', class: 'ac-dots', title: 'More actions', 'aria-label': 'Options for ' + cat, onclick: function (e) { e.stopPropagation(); catMenu(cat, e.currentTarget); } }, [icon('dots')])
      ]));
      groups[cat].forEach(function (c) {
        var unread = unreadOf(c), users = c.kind === 'voice' ? voiceUsers(c) : [];
        if (closed && c.id !== S.cur && !unread && !users.length) return;
        var wrap = el('div', { class: 'ac-chwrap' });
        wrap.appendChild(el('div', { class: 'ac-chrow' + (c.id === S.cur ? ' ac-on' : '') + (unread ? ' ac-unread' : '') + (S.muted[c.id] ? ' ac-quiet' : ''), 'data-id': c.id, oncontextmenu: function (e) { e.preventDefault(); chanMenu(c, null, { x: e.clientX, y: e.clientY }); } }, [
          el('button', { type: 'button', class: 'ac-ch', onclick: function () { clickChannel(c); } }, [
            el('span', { class: 'ac-chico' }, [chIcon(c)]),
            el('span', { class: 'ac-chname', text: c.name }),
            c.locked ? el('span', { class: 'ac-lock', text: '\u{1F512}', title: 'Locked' }) : null,
            el('i', { class: 'ac-dot' })
          ]),
          el('button', { type: 'button', class: 'ac-dots', title: 'More actions', 'aria-label': 'Options for #' + c.name, onclick: function (e) { e.stopPropagation(); chanMenu(c, e.currentTarget); } }, [icon('dots')])
        ]));
        if (users.length) {
          wrap.appendChild(el('div', { class: 'ac-vlist' }, users.map(function (u) {
            return el('div', { class: 'ac-vu', 'data-uid': u.id, onclick: function () { showProfile(u.id, u); } }, [
              avatar(u, 22),
              el('span', { class: 'ac-vuname', style: 'color:' + (u.color || ''), text: u.display }),
              u.deaf ? icon('headphonesoff') : (u.muted ? icon('micoff') : null)
            ]);
          })));
        }
        nav.appendChild(wrap);
      });
    });
    nav.scrollTop = keep;
    paintSpeaking();
  }
  function renderMe() {
    var box = $('ac-me');
    box.textContent = '';
    var u = acct().user;
    if (!u || !u.profileDone) {
      box.appendChild(el('div', { class: 'ac-guestchip' }, [
        avatar(null, 34),
        el('div', { class: 'ac-mename' }, [el('b', { text: 'Guest' }), el('small', { text: 'Read-only' })]),
        el('button', { type: 'button', class: 'ac-mini', text: 'Sign in', onclick: function () { if (window.auAccount) window.auAccount.open(); } })
      ]));
      return;
    }
    var top = u.roles && u.roles.length ? u.roles[0] : null;
    box.appendChild(el('div', { class: 'ac-guestchip' }, [
      avatar(u, 34),
      el('div', { class: 'ac-mename' }, [el('b', { text: u.display, style: top ? 'color:' + top.color : '' }), el('small', { text: '@' + u.username })]),
      isStaff() ? el('button', { type: 'button', class: 'ac-mini', title: 'Admin panel', text: '⚙', onclick: function () { openAdmin(); } }) : null,
      el('button', { type: 'button', class: 'ac-mini', title: 'Sign out', text: 'Sign out', onclick: function () { window.auAccount.signOut(); } })
    ]));
  }
  function loadChannels() {
    return api('GET', '/chat/channels').then(function (r) {
      if (!r.ok) return;
      S.channels = r.data.channels || [];
      if (r.data.storageWarning && !S.warned) { S.warned = true; toast(r.data.storageWarning, 15000); }
      S.reactions = r.data.reactions || [];
      S.voice = r.data.voice || {};
      S.channels.forEach(function (c) { if (c.last) S.last[c.id] = c.last; });
      if (!chanById(S.cur)) {
        var pick = S.want ? chanById(S.want) : null;
        S.want = 0;
        S.channels.forEach(function (c) { if (!pick && (c.name === 'general' || c.name === 'rules')) pick = c; });
        pick = pick || S.channels[0];
        if (pick) { openChannel(pick.id); return; }
      }
      renderChannels();
    });
  }
  function openChannel(id) {
    var c = chanById(id);
    if (!c) return;
    S.cur = id; S.rev = 0; S.order = []; S.msgs = {}; S.notices = []; S.replyTo = null; S.more = false; S.reveal = {};
    Object.keys(S.nodes).forEach(function (k) { if (S.nodes[k].parentNode) S.nodes[k].parentNode.removeChild(S.nodes[k]); });
    S.nodes = {};
    $('ac-title').textContent = c.name;
    $('ac-hash').textContent = '';
    $('ac-hash').appendChild(chIcon(c));
    $('ac-topic').textContent = c.topic || '';
    $('ac-input').placeholder = 'Message #' + c.name + '  ·  /help for commands';
    $('ac-search').value = ''; S.query = '';
    $('ac-list').textContent = '';
    $('ac-empty').hidden = true;
    renderReply();
    renderChannels();
    renderVoicePanel();
    window.dispatchEvent(new CustomEvent('au-activity', { detail: { source: 'chat', detail: id } }));
    poll(true);
  }

  /* ---- messages ---- */
  var blockedMsg = function (m) { return !!(m.user && S.blocked[m.user.id] && !S.reveal[m.id]); };
  function sig(m, compact) { return JSON.stringify([m.content, m.reactions, m.reply, m.user && m.user.display, m.user && m.user.badges, m.att, m.kind, compact, canDelete(m), blockedMsg(m), signedIn()]); }
  function canDelete(m) {
    var u = acct().user;
    if (!u || m.kind === 'sys') return false;
    return (m.user && m.user.id === u.id) || can('delete_others');
  }
  function buildMessage(m, compact) {
    var mine = acct().user;
    if (m.kind === 'sys') {
      return el('div', { class: 'ac-msg ac-sys', 'data-id': m.id }, [
        el('span', { class: 'ac-sysname', text: 'Aurora' }),
        el('span', { class: 'ac-systext', text: m.content }),
        el('span', { class: 'ac-time', text: timeOf(m.created) })
      ]);
    }
    if (blockedMsg(m)) {
      return el('div', { class: 'ac-msg ac-blockedmsg', 'data-id': m.id }, [
        el('span', { class: 'ac-systext', text: 'Message from a blocked user' }),
        el('button', { type: 'button', class: 'ac-mini', text: 'Show', onclick: function () { S.reveal[m.id] = 1; renderMessages(); } })
      ]);
    }
    var body = el('div', { class: 'ac-body' });
    if (!compact) {
      var head = el('div', { class: 'ac-head' }, [el('span', { class: 'ac-name', style: 'color:' + (m.user ? m.user.color : ''), text: m.user ? m.user.display : 'deleted user', onclick: m.user ? function () { showProfile(m.user.id, m.user); } : null })]);
      if (m.user) m.user.badges.forEach(function (b) { head.appendChild(badge(b)); });
      head.appendChild(el('span', { class: 'ac-time', text: timeOf(m.created) }));
      body.appendChild(head);
    }
    if (m.reply) {
      body.appendChild(el('div', { class: 'ac-reply', onclick: function () { jump(m.reply.id); } }, [el('b', { text: '↳ ' + m.reply.name }), el('span', { text: ' ' + m.reply.text })]));
    }
    if (m.content) {
      var txt = el('div', { class: 'ac-text' + (m.kind === 'me' ? ' ac-me-text' : '') });
      if (m.kind === 'me') txt.appendChild(document.createTextNode('* ' + (m.user ? m.user.display : '') + ' '));
      txt.appendChild(richText(m.content));
      body.appendChild(txt);
    }
    if (m.att) {
      var img = el('img', { class: 'ac-img', src: API + '/chat/img/' + m.att, loading: 'lazy', alt: 'Uploaded image', onclick: function () { lightbox(API + '/chat/img/' + m.att); } });
      body.appendChild(img);
    }
    if (m.reactions && m.reactions.length) {
      var rr = el('div', { class: 'ac-reacts' });
      m.reactions.forEach(function (r) {
        rr.appendChild(el('button', { type: 'button', class: 'ac-react' + (r.me ? ' ac-mine' : ''), onclick: function () { react(m.id, r.e); } }, [r.e + ' ', el('b', { text: String(r.n) })]));
      });
      body.appendChild(rr);
    }
    var acts = el('div', { class: 'ac-acts' });
    if (mine && mine.profileDone && can('react')) acts.appendChild(el('button', { type: 'button', title: 'Add reaction', 'aria-label': 'Add reaction', onclick: function (e) { e.stopPropagation(); emojiPop(e.currentTarget, m.id); } }, [icon('smile')]));
    if (mine && mine.profileDone) acts.appendChild(el('button', { type: 'button', title: 'Reply', 'aria-label': 'Reply', onclick: function () { setReply(m); } }, [icon('reply')]));
    acts.appendChild(el('button', { type: 'button', title: 'More actions', 'aria-label': 'More actions', onclick: function (e) { e.stopPropagation(); msgMenu(m, e.currentTarget); } }, [icon('dots')]));
    var row = el('div', { class: 'ac-msg' + (compact ? ' ac-compact' : '') + (m.reply ? ' ac-hasreply' : ''), 'data-id': m.id }, [
      compact ? el('span', { class: 'ac-side-time', text: timeOf(m.created).replace(/\s?[ap]\.?m\.?$/i, '') }) : avatar(m.user, 38), body, acts
    ]);
    return row;
  }
  function msgMenu(m, anchor, point) {
    var me = acct().user, items = [];
    var own = !!(me && m.user && m.user.id === me.id);
    var quick = ['\u{1F44D}', '❤️', '\u{1F602}', '\u{1F525}'].filter(function (e) { return S.reactions.indexOf(e) !== -1; });
    var rowEl = anchor ? anchor.closest('.ac-msg') : null;
    if (signedIn() && can('react') && m.kind !== 'sys') {
      if (quick.length) items.push({ emojis: quick, pick: function (e) { react(m.id, e); } });
      items.push({ label: 'Add reaction', icon: 'smile', run: function () {
        emojiPop(anchor || { left: point.x, right: point.x, top: point.y, bottom: point.y }, m.id);
      } });
    }
    if (signedIn()) items.push({ label: 'Reply', icon: 'reply', run: function () { setReply(m); } });
    if (m.content) items.push({ label: 'Copy text', icon: 'copy', run: function () { copy(m.content, 'Text'); } });
    if (signedIn() && m.user) items.push({ label: 'Mention', icon: 'at', run: function () { mention(m.user); } });
    if (signedIn() && m.user) items.push({ label: 'View profile', icon: 'user', run: function () { showProfile(m.user.id, m.user); } });
    if (signedIn() && m.user && !own) {
      items.push({ sep: true });
      items.push({ label: isBlocked(m.user.id) ? 'Unblock user' : 'Block user', icon: 'block', run: function () { toggleBlock(m.user); } });
      items.push({ label: 'Report message', icon: 'flag', danger: true, run: function () { reportDialog(m); } });
    }
    items.push({ sep: true });
    items.push({ label: 'Copy message ID', icon: 'hash', run: function () { copy(String(m.id), 'Message ID'); } });
    if (canDelete(m)) items.push({ label: 'Delete message', icon: 'trash', danger: true, run: function () { del(m.id); } });
    if (rowEl) rowEl.classList.add('ac-tap');
    openMenu(items, anchor, point);
  }
  function jump(id) {
    var n = S.nodes[id];
    if (!n) return;
    n.scrollIntoView({ block: 'center', behavior: 'smooth' });
    n.classList.add('ac-flash');
    setTimeout(function () { n.classList.remove('ac-flash'); }, 1400);
  }
  function renderMessages() {
    var list = $('ac-list'), scroll = $('ac-scroll');
    var near = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 140;
    var wanted = [], seen = {};
    var q = S.query.toLowerCase();
    var prev = null, prevDay = '';
    S.order.forEach(function (id) {
      var m = S.msgs[id];
      if (!m || m.deleted) return;
      if (q && (m.content || '').toLowerCase().indexOf(q) === -1) return;
      var dk = dayKey(m.created);
      if (!q && dk !== prevDay) {
        var did = 'd' + dk;
        var dn = S.nodes[did] || (S.nodes[did] = el('div', { class: 'ac-day' }, [el('span', { text: dayLabel(m.created) })]));
        wanted.push(dn); seen[did] = 1;
        prevDay = dk; prev = null;
      }
      var compact = !q && !!prev && prev.user && m.user && prev.user.id === m.user.id && prev.kind !== 'sys' && m.kind !== 'sys' && !m.reply && !blockedMsg(m) && !blockedMsg(prev) && (m.created - prev.created) < 300000;
      var s = sig(m, compact);
      var node = S.nodes[id];
      if (!node || node.getAttribute('data-sig') !== s) {
        node = buildMessage(m, compact);
        node.setAttribute('data-sig', s);
        S.nodes[id] = node;
      }
      seen[id] = 1;
      wanted.push(node);
      prev = m;
    });
    Object.keys(S.nodes).forEach(function (k) {
      if (!seen[k]) { var n = S.nodes[k]; if (n.parentNode) n.parentNode.removeChild(n); if (k.charAt(0) !== 'd') delete S.nodes[k]; }
    });
    S.notices.forEach(function (n, i) { var key = 'n' + i; seen[key] = 1; wanted.push(S.nodes[key] || (S.nodes[key] = n)); });
    wanted.forEach(function (n, i) { if (list.children[i] !== n) list.insertBefore(n, list.children[i] || null); });
    while (list.children.length > wanted.length) list.removeChild(list.lastChild);
    $('ac-empty').hidden = wanted.length > 0 || S.loading;
    $('ac-older').hidden = !S.more || !!q;
    if (near) scroll.scrollTop = scroll.scrollHeight;
  }
  function addNotice(text) {
    var n = el('div', { class: 'ac-msg ac-notice' }, [el('span', { class: 'ac-sysname', text: 'Only you can see this' }), el('pre', { class: 'ac-systext', text: text })]);
    S.notices = [n];
    delete S.nodes.n0;
    renderMessages();
    var s = $('ac-scroll'); s.scrollTop = s.scrollHeight;
  }
  function merge(msgs) {
    msgs.forEach(function (m) {
      if (!S.msgs[m.id]) { S.msgs[m.id] = m; S.order.push(m.id); } else S.msgs[m.id] = m;
    });
    S.order.sort(function (a, b) { return a - b; });
  }

  /* ---- polling ---- */
  var pollSeq = 0;
  function poll(first) {
    clearTimeout(S.timer);
    if (!S.active || !S.cur) return;
    var seq = ++pollSeq, ch = S.cur, rev = S.rev;
    if (first) { S.loading = true; }
    api('GET', '/chat/poll?ch=' + ch + '&rev=' + rev).then(function (r) {
      if (seq !== pollSeq || ch !== S.cur) return;
      S.loading = false;
      if (r.ok) {
        var d = r.data;
        var wasFirst = rev === 0;
        merge(d.messages || []);
        S.rev = d.rev;
        if (wasFirst) S.more = (d.messages || []).length >= 60;
        Object.keys(d.last || {}).forEach(function (k) { S.last[k] = d.last[k]; });
        S.voice = d.voice || {};
        S.canSend = !!(d.channel && d.channel.canSend);
        S.why = (d.channel && d.channel.why) || '';
        // The page thinks you are signed in but the server did not recognise this
        // request: re-check once instead of showing a misleading "cannot send".
        var me = acct().user;
        if (me && d.me !== undefined && d.me !== me.id && !S.resyncing) {
          S.resyncing = true;
          window.auAccount.refresh().then(function () { S.resyncing = false; });
        }
        var c = chanById(ch);
        if (c && d.channel) { c.locked = d.channel.locked; c.slowmode = d.channel.slowmode; c.canSend = S.canSend; }
        markCurrentRead();
        renderMessages();
        renderComposer(d.channel);
        renderChannels();
        renderVoicePanel();
        if (wasFirst) { var s = $('ac-scroll'); s.scrollTop = s.scrollHeight; }
      } else if (r.status === 403) {
        loadChannels();
      }
      S.timer = setTimeout(function () { poll(false); }, document.hidden ? 8000 : 2000);
    }).catch(function () {
      S.loading = false;
      S.timer = setTimeout(function () { poll(false); }, 5000);
    });
  }
  function markCurrentRead() {
    var top = 0;
    S.order.forEach(function (id) { if (id > top && S.msgs[id] && !S.msgs[id].deleted) top = id; });
    if (top && S.read[S.cur] !== top) { S.read[S.cur] = top; store.set('ac-read', JSON.stringify(S.read)); }
  }

  /* ---- voice panel (top of a voice channel), voice bar (sidebar) ---- */
  function paintSpeaking() {
    var sp = window.auVoice ? window.auVoice.state().speaking : {};
    Array.prototype.forEach.call(root.querySelectorAll('[data-uid]'), function (n) {
      n.classList.toggle('ac-speaking', !!sp[n.getAttribute('data-uid')]);
    });
  }
  function vbtn(name, label, off, run, extra) {
    return el('button', { type: 'button', class: 'ac-vbtn' + (off ? ' ac-off' : '') + (extra ? ' ' + extra : ''), title: label, 'aria-label': label, 'aria-pressed': off ? 'true' : 'false', onclick: run }, [icon(name)]);
  }
  function renderVoicePanel() {
    var box = $('ac-voice'), c = chanById(S.cur);
    if (!c || c.kind !== 'voice') { if (!box.hidden) { box.hidden = true; box.textContent = ''; S.voiceSig = ''; } return; }
    var v = window.auVoice ? window.auVoice.state() : null;
    var here = !!(v && v.joined && v.ch === c.id);
    var users = here ? v.members : (S.voice[c.id] || []);
    var key = JSON.stringify([c.id, here, v && [v.joined, v.joining, v.muted, v.deaf, v.error, v.note, v.listen, v.states], users.map(function (u) { return [u.id, u.display, u.muted, u.deaf]; }), signedIn()]);
    if (key === S.voiceSig && !box.hidden) { paintSpeaking(); return; }
    S.voiceSig = key;
    box.hidden = false;
    box.textContent = '';
    box.appendChild(el('div', { class: 'ac-vhead' }, [icon('speaker'), el('b', { text: c.name }), el('span', { class: 'ac-vcount', text: users.length ? users.length + (users.length === 1 ? ' person' : ' people') + ' here' : 'Nobody is here yet' })]));
    if (users.length) {
      box.appendChild(el('div', { class: 'ac-vtiles' }, users.map(function (u) {
        var link = here && v.me !== u.id && v.states[u.id] && v.states[u.id] !== 'connected' ? v.states[u.id] === 'failed' ? 'Can’t connect' : 'Connecting…' : '';
        return el('div', { class: 'ac-vtile', 'data-uid': u.id, onclick: function () { showProfile(u.id, u); } }, [
          el('span', { class: 'ac-vring' }, [avatar(u, 60)]),
          el('span', { class: 'ac-vname', style: 'color:' + (u.color || ''), text: u.display }),
          u.deaf ? icon('headphonesoff') : (u.muted ? icon('micoff') : null),
          link ? el('small', { class: 'ac-vlink', text: link }) : null
        ]);
      })));
    }
    var ctl = el('div', { class: 'ac-vctl' });
    if (!window.auVoice || !window.auVoice.supported()) {
      ctl.appendChild(el('span', { class: 'ac-vnote', text: 'Voice calls are not supported by this browser.' }));
    } else if (here) {
      ctl.appendChild(vbtn(v.muted ? 'micoff' : 'mic', v.listen ? 'No microphone' : v.muted ? 'Unmute' : 'Mute', v.muted, function () { window.auVoice.toggleMute(); }));
      ctl.appendChild(vbtn(v.deaf ? 'headphonesoff' : 'headphones', v.deaf ? 'Undeafen' : 'Deafen', v.deaf, function () { window.auVoice.toggleDeaf(); }));
      ctl.appendChild(vbtn('hangup', 'Disconnect', false, function () { window.auVoice.leave(); }, 'ac-hang'));
    } else if (signedIn()) {
      var joining = v && v.joining;
      ctl.appendChild(el('button', { type: 'button', class: 'ac-primary ac-vjoin', disabled: joining, text: joining ? 'Joining…' : (v && v.joined ? 'Move here' : 'Join voice'), onclick: function () { joinVoice(c); } }));
      ctl.appendChild(el('span', { class: 'ac-vnote', text: 'Your microphone is used while you are connected. Everyone in the channel can hear you.' }));
    } else {
      ctl.appendChild(el('button', { type: 'button', class: 'ac-primary ac-vjoin', text: 'Sign in to join', onclick: function () { if (window.auAccount) window.auAccount.open(); } }));
    }
    box.appendChild(ctl);
    if (v && v.error) box.appendChild(el('div', { class: 'ac-verr', role: 'alert', text: v.error }));
    else if (here && v.note) box.appendChild(el('div', { class: 'ac-vnote', text: v.note }));
    paintSpeaking();
  }
  function renderVbar() {
    var bar = $('ac-vbar');
    var v = window.auVoice ? window.auVoice.state() : null;
    if (!v || !v.joined) { bar.hidden = true; bar.textContent = ''; return; }
    bar.hidden = false;
    bar.textContent = '';
    bar.appendChild(el('button', { type: 'button', class: 'ac-vbname', title: 'Open the voice channel', onclick: function () { openChannel(v.ch); closeSide(); } }, [
      el('b', { text: 'Voice connected' }), el('small', { text: '#' + v.name })
    ]));
    bar.appendChild(vbtn(v.muted ? 'micoff' : 'mic', v.listen ? 'No microphone' : v.muted ? 'Unmute' : 'Mute', v.muted, function () { window.auVoice.toggleMute(); }));
    bar.appendChild(vbtn(v.deaf ? 'headphonesoff' : 'headphones', v.deaf ? 'Undeafen' : 'Deafen', v.deaf, function () { window.auVoice.toggleDeaf(); }));
    bar.appendChild(vbtn('hangup', 'Disconnect', false, function () { window.auVoice.leave(); }, 'ac-hang'));
  }

  /* ---- composer ---- */
  function renderComposer(info) {
    var u = acct().user, lock = $('ac-lockbar'), form = $('ac-compose');
    lock.textContent = '';
    var c = chanById(S.cur);
    if (!u || !u.profileDone) {
      lock.hidden = false;
      lock.appendChild(el('span', { text: 'Create an account to chat.' }));
      lock.appendChild(el('button', { type: 'button', class: 'ac-cta', text: 'Sign in or create account', onclick: function () { window.auAccount.open(); } }));
      form.hidden = true;
      return;
    }
    if (!S.canSend) {
      var why = S.why || (u.mutedUntil && u.mutedUntil > Date.now() ? 'You are muted right now.' : (acct().lockdown ? 'Chat is in lockdown.' : (info && info.locked ? 'This channel is locked.' : (c && c.kind === 'announce' ? 'Only staff can post here.' : 'You cannot send messages here.'))));
      lock.hidden = false;
      lock.appendChild(el('span', { text: why }));
      form.hidden = true;
      return;
    }
    lock.hidden = true;
    form.hidden = false;
  }
  function renderReply() {
    var bar = $('ac-replybar');
    bar.textContent = '';
    if (!S.replyTo) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.appendChild(el('span', { text: 'Replying to ' }));
    bar.appendChild(el('b', { text: S.replyTo.user ? S.replyTo.user.display : 'Aurora' }));
    bar.appendChild(el('button', { type: 'button', class: 'ac-x', text: '✕', 'aria-label': 'Cancel reply', onclick: function () { S.replyTo = null; renderReply(); } }));
  }
  function setReply(m) { S.replyTo = m; renderReply(); $('ac-input').focus(); }
  function renderAtt() {
    var bar = $('ac-attbar');
    bar.textContent = '';
    if (!S.att) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.appendChild(el('img', { src: S.att.preview, alt: 'Attached image' }));
    bar.appendChild(el('span', { text: S.att.uploading ? 'Uploading…' : 'Image ready' }));
    bar.appendChild(el('button', { type: 'button', class: 'ac-x', text: '✕', 'aria-label': 'Remove image', onclick: function () { S.att = null; renderAtt(); } }));
  }
  function err(text) {
    var e = $('ac-err');
    e.textContent = text || '';
    clearTimeout(err.t);
    if (text) err.t = setTimeout(function () { e.textContent = ''; }, 5000);
  }
  function send() {
    var input = $('ac-input'), text = input.value.trim();
    if (!text && !(S.att && S.att.id)) return;
    if (S.att && S.att.uploading) { err('Wait for the image to finish uploading.'); return; }
    var body = { ch: S.cur, content: text };
    if (S.replyTo) body.reply = S.replyTo.id;
    if (S.att && S.att.id) body.att = S.att.id;
    input.value = ''; autoGrow();
    api('POST', '/chat/send', body).then(function (r) {
      if (!r.ok) { err(r.data.error || 'Could not send.'); if (r.status !== 429) input.value = text; autoGrow(); return; }
      S.replyTo = null; S.att = null; renderReply(); renderAtt(); err('');
      if (r.data.notice) addNotice(r.data.notice);
      poll(false);
    }).catch(function () { err('Could not reach Aurora.'); input.value = text; autoGrow(); });
  }
  function autoGrow() {
    var t = $('ac-input');
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight, 140) + 'px';
  }
  function react(id, emoji) {
    api('POST', '/chat/react', { id: id, emoji: emoji }).then(function (r) { if (!r.ok) err(r.data.error); poll(false); });
  }
  function del(id) {
    api('POST', '/chat/delete', { id: id }).then(function (r) { if (!r.ok) err(r.data.error); poll(false); });
  }
  // `anchor` is an element, or a plain { left, right, top, bottom } box for a right-click.
  function emojiPop(anchor, id) {
    var pop = $('ac-emoji');
    pop.textContent = '';
    S.reactions.forEach(function (e) {
      pop.appendChild(el('button', { type: 'button', text: e, onclick: function () { pop.hidden = true; react(id, e); } }));
    });
    pop.hidden = false;
    var r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor, pr = root.getBoundingClientRect();
    pop.style.top = Math.max(8, Math.min(r.bottom - pr.top + 4, pr.height - 120)) + 'px';
    pop.style.left = Math.max(8, Math.min(r.left - pr.left - 100, pr.width - 230)) + 'px';
  }
  function lightbox(src) {
    var lb = $('ac-lightbox');
    lb.querySelector('img').src = src;
    lb.hidden = false;
  }
  function upload(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) { err('Choose a PNG, JPEG, GIF or WebP image.'); return; }
    if (file.size > 3 * 1024 * 1024) { err('Images can be 3 MB at most.'); return; }
    S.att = { uploading: true, preview: URL.createObjectURL(file) };
    renderAtt();
    var mine = S.att;
    api('POST', '/chat/upload', undefined, file).then(function (r) {
      if (S.att !== mine) return;
      if (!r.ok) { S.att = null; renderAtt(); err(r.data.error || 'Upload failed.'); return; }
      mine.uploading = false; mine.id = r.data.id; renderAtt();
    }).catch(function () { S.att = null; renderAtt(); err('Upload failed.'); });
  }

  /* ---- members ---- */
  function setMembers(open, remember) {
    var pane = $('ac-memberpane');
    pane.hidden = !open;
    root.classList.toggle('ac-showmembers', open);
    $('ac-members-btn').setAttribute('aria-pressed', open ? 'true' : 'false');
    $('ac-mscrim').classList.toggle('ac-open', open);
    if (remember && !narrow()) store.set('ac-members', open ? '1' : '0');
    clearInterval(S.mTimer);
    if (open) {
      S.membersSig = '';
      loadMembers();
      S.mTimer = setInterval(function () { if (S.active && !document.hidden) loadMembers(); }, 15000);
    }
  }
  function membersWanted() {
    var pref = store.get('ac-members');
    return narrow() ? false : pref === null ? window.innerWidth > 1000 : pref === '1';
  }
  function activityLine(m) {
    if (!m.online) return '';
    var parts = [];
    parts.push(m.activity || 'Online');
    return parts.join(' · ');
  }
  function memberMenu(m, anchor, point) {
    var me = acct().user, mine = !!(me && me.id === m.id), items = [];
    items.push({ label: 'View profile', icon: 'user', run: function () { showProfile(m.id, m); } });
    if (signedIn()) items.push({ label: 'Mention', icon: 'at', run: function () { mention(m); } });
    items.push({ label: 'Copy username', icon: 'copy', run: function () { copy(m.username, 'Username'); } });
    if (signedIn() && !mine) items.push({ label: isBlocked(m.id) ? 'Unblock user' : 'Block user', icon: 'block', run: function () { toggleBlock(m); } });
    if (can('mute') && !mine && m.voice && me && m.rank < me.rank) {
      items.push({ sep: true });
      items.push({ label: 'Disconnect from voice', icon: 'hangup', danger: true, run: function () {
        api('POST', '/voice/disconnect', { userId: m.id }).then(function (r) { toast(r.ok ? 'Disconnected ' + m.display : (r.data.error || 'Could not do that')); loadMembers(); });
      } });
    }
    if (isStaff() && !mine) items.push({ label: 'Open admin panel', icon: 'edit', run: function () { openAdmin(); } });
    openMenu(items, anchor, point);
  }
  function memberRow(m) {
    var line = activityLine(m);
    var sub = m.voice ? [line, m.voice] : [line];
    var row = el('div', { class: 'ac-member' + (m.online ? '' : ' ac-off') + (isBlocked(m.id) ? ' ac-blocked' : ''), 'data-id': m.id, tabindex: '0', onclick: function () { showProfile(m.id, m); }, oncontextmenu: function (e) { e.preventDefault(); memberMenu(m, null, { x: e.clientX, y: e.clientY }); }, onkeydown: function (e) { if (e.key === 'Enter') showProfile(m.id, m); } }, [
      el('span', { class: 'ac-avwrap' }, [avatar(m, 34), el('i', { class: 'ac-st' + (m.online ? ' ac-live' : '') })]),
      el('div', { class: 'ac-minfo' }, [
        el('div', { class: 'ac-mline' }, [el('span', { class: 'ac-mn', style: 'color:' + m.color, text: m.display }), m.badges[0] ? badge(m.badges[0]) : null]),
        line || m.voice ? el('div', { class: 'ac-mact' }, [
          el('span', { text: line }),
          m.voice ? el('span', { class: 'ac-mvoice', title: 'In voice' }, [icon('speaker'), el('span', { text: m.voice })]) : null
        ]) : null
      ]),
      el('button', { type: 'button', class: 'ac-dots', title: 'More actions', 'aria-label': 'More actions for ' + m.display, onclick: function (e) { e.stopPropagation(); memberMenu(m, e.currentTarget); } }, [icon('dots')])
    ]);
    return row;
  }
  function loadMembers() {
    var list = $('ac-mlist');
    if (!signedIn()) { list.textContent = ''; list.appendChild(el('div', { class: 'ac-cat', text: 'Sign in to see members' })); $('ac-mtitle').textContent = 'Members'; S.membersSig = ''; return; }
    api('GET', '/chat/members').then(function (r) {
      if (!r.ok) return;
      var members = r.data.members || [];
      var key = JSON.stringify([members, S.blocked]);
      if (key === S.membersSig) return;
      S.membersSig = key;
      var online = members.filter(function (m) { return m.online; });
      var off = members.filter(function (m) { return !m.online; });
      var groups = [], byName = {};
      online.forEach(function (m) {
        var name = m.top ? m.top.name : 'Online';
        if (!byName[name]) { byName[name] = { name: name, rank: m.top ? m.top.rank : 0, items: [] }; groups.push(byName[name]); }
        byName[name].items.push(m);
      });
      groups.sort(function (a, b) { return b.rank - a.rank; });
      if (off.length) groups.push({ name: 'Offline', rank: -1, items: off });
      $('ac-mtitle').textContent = 'Members — ' + online.length + ' online';
      var keep = list.scrollTop;
      list.textContent = '';
      groups.forEach(function (g) {
        list.appendChild(el('div', { class: 'ac-cat', text: g.name + ' — ' + g.items.length }));
        g.items.forEach(function (m) { list.appendChild(memberRow(m)); });
      });
      list.scrollTop = keep;
    });
  }
  function membersMenu(anchor) {
    var shares = window.auPresence ? window.auPresence.shares() : true;
    var items = [];
    if (window.auPresence && signedIn()) items.push({ label: shares ? 'Hide what I’m doing' : 'Show what I’m doing', icon: shares ? 'eyeoff' : 'eye', run: function () {
      window.auPresence.setShare(!shares);
      toast(shares ? 'Others now see only that you are online.' : 'Others can see what you are doing on Aurora.');
      setTimeout(loadMembers, 600);
    } });
    items.push({ label: 'Refresh list', icon: 'check', run: function () { S.membersSig = ''; loadMembers(); } });
    items.push({ sep: true }, { label: 'Close member list', icon: 'x', run: function () { setMembers(false, true); } });
    openMenu(items, anchor);
  }

  /* ---- side panels (mobile) ---- */
  function closeSide() { $('ac-side').classList.remove('ac-open'); $('ac-scrim').classList.remove('ac-open'); }

  /* ---- admin panel ---- */
  var A = { tab: 'roles', data: null, editRole: null, editChan: null, filter: '' };
  var PERM_LABELS = {
    send: 'Send messages', attach: 'Upload images', react: 'Add reactions', post_readonly: 'Post in read-only channels', delete_others: 'Delete others’ messages',
    mute: 'Mute, warn, slowmode, clear', kick: 'Kick', ban: 'Ban and unban', manage_channels: 'Manage channels', manage_roles: 'Manage roles',
    view_staff: 'See staff channels', bypass_slowmode: 'Bypass slowmode and lockdown', view_audit: 'Audit log and emails', admin: 'Everything (admin)'
  };
  var canReports = function () { return can('delete_others') || can('mute') || can('view_audit'); };
  // opts: { tab, channelId } opens that tab (and that channel's editor); { tab: 'channels', newIn } starts a new channel in a category
  function openAdmin(opts) {
    var o = opts && opts.tab ? opts : {};
    var box = $('ac-admin');
    box.hidden = false;
    A.tab = o.tab || (can('manage_roles') ? 'roles' : (canReports() ? 'reports' : (can('ban') ? 'members' : 'audit')));
    A.editRole = null; A.editChan = null;
    box.textContent = '';
    box.appendChild(el('div', { class: 'ac-modal' }, [el('p', { text: 'Loading…' })]));
    api('GET', '/admin/overview').then(function (r) {
      if (!r.ok) { box.hidden = true; err(r.data.error || 'Staff only.'); return; }
      A.data = r.data;
      if (o.channelId) {
        var found = r.data.channels.filter(function (c) { return c.id === o.channelId; })[0];
        if (found) A.editChan = JSON.parse(JSON.stringify(found));
      } else if (o.newIn) {
        A.editChan = { name: '', category: o.newIn, kind: 'text', topic: '', public_read: 0, staff: 0, readonly: 0, slowmode: 0, overrides: [] };
      }
      drawAdmin();
    });
  }
  function adminAction(path, body) {
    return api('POST', path, body).then(function (r) {
      if (!r.ok) { adminError(r.data.error || 'That did not work.'); return false; }
      A.data = r.data; adminError(''); drawAdmin(); loadChannels(); return true;
    });
  }
  function adminError(t) { var e = document.getElementById('ac-aerr'); if (e) e.textContent = t; }
  function drawAdmin() {
    var box = $('ac-admin'), d = A.data;
    box.textContent = '';
    var tabs = el('div', { class: 'ac-tabs' });
    var openReports = d.reports ? d.reports.length : 0;
    [['reports', 'Reports' + (openReports ? ' (' + openReports + ')' : ''), canReports()], ['roles', 'Roles', can('manage_roles')], ['members', 'Members', true], ['channels', 'Channels', can('manage_channels')], ['audit', 'Audit log', can('view_audit')]].forEach(function (t) {
      if (!t[2]) return;
      tabs.appendChild(el('button', { type: 'button', class: A.tab === t[0] ? 'ac-on' : '', text: t[1], onclick: function () { A.tab = t[0]; A.editRole = null; A.editChan = null; drawAdmin(); } }));
    });
    var modal = el('div', { class: 'ac-modal' }, [
      el('div', { class: 'ac-mhead' }, [el('h3', { text: 'Chat admin' }), el('button', { type: 'button', class: 'ac-x', text: '✕', 'aria-label': 'Close', onclick: function () { box.hidden = true; } })]),
      tabs, el('div', { class: 'ac-aerr', id: 'ac-aerr' })
    ]);
    var body = el('div', { class: 'ac-mbody' });
    if (A.tab === 'reports') drawReports(body, d);
    else if (A.tab === 'roles') drawRoles(body, d);
    else if (A.tab === 'members') drawMembers(body, d);
    else if (A.tab === 'channels') drawChannels(body, d);
    else drawAudit(body, d);
    modal.appendChild(body);
    box.appendChild(modal);
  }
  function drawReports(body, d) {
    var list = d.reports || [];
    if (!list.length) body.appendChild(el('p', { class: 'ac-muted', text: 'No open reports. Nice and quiet.' }));
    list.forEach(function (r) {
      body.appendChild(el('div', { class: 'ac-report' }, [
        el('div', { class: 'ac-rhead' }, [el('b', { text: '#' + (r.channel || 'deleted') }), el('small', { text: new Date(r.created).toLocaleString() })]),
        el('div', { class: 'ac-rwho', text: (r.reporter ? '@' + r.reporter : 'Someone') + ' reported ' + (r.author ? '@' + r.author : 'a message') + ': ' + r.reason }),
        el('blockquote', { class: 'ac-rquote', text: r.snapshot || '(no text)' }),
        el('div', { class: 'ac-btns' }, [
          can('delete_others') ? el('button', { type: 'button', class: 'ac-danger', text: 'Delete message', onclick: function () {
            api('POST', '/chat/delete', { id: r.messageId }).then(function (x) {
              if (!x.ok && x.status !== 404) { adminError(x.data.error || 'You cannot delete that message.'); return; }
              adminAction('/admin/report/resolve', { id: r.id });
            });
          } }) : null,
          el('button', { type: 'button', class: 'ac-mini', text: 'Resolve', onclick: function () { adminAction('/admin/report/resolve', { id: r.id }); } })
        ])
      ]));
    });
  }
  function drawRoles(body, d) {
    var mine = acct().user ? acct().user.rank : 0;
    if (!A.editRole) {
      body.appendChild(el('button', { type: 'button', class: 'ac-primary', text: 'New role', onclick: function () { A.editRole = { name: '', color: '#a78bfa', badge: '', rank: 20, perms: ['send', 'attach', 'react'] }; drawAdmin(); } }));
      d.roles.forEach(function (r) {
        body.appendChild(el('div', { class: 'ac-arow' }, [
          el('span', { class: 'ac-swatch', style: 'background:' + r.color }),
          el('b', { text: r.name }), r.badge ? badge(r) : null,
          el('small', { text: 'rank ' + r.rank + ' · ' + (r.perms.indexOf('admin') !== -1 ? 'all permissions' : r.perms.length + ' permissions') }),
          el('span', { class: 'ac-grow' }),
          r.name !== 'Owner' && (r.rank < mine || can('admin')) ? el('button', { type: 'button', class: 'ac-mini', text: 'Edit', onclick: function () { A.editRole = JSON.parse(JSON.stringify(r)); drawAdmin(); } }) : null
        ]));
      });
      return;
    }
    var e = A.editRole;
    var name = el('input', { value: e.name, placeholder: 'Role name', maxlength: 30 });
    var color = el('input', { type: 'color', value: e.color });
    var bdg = el('input', { value: e.badge, placeholder: 'Badge text (optional)', maxlength: 14 });
    var rank = el('input', { type: 'number', value: e.rank, min: 1, max: 99 });
    var perms = el('div', { class: 'ac-perms' });
    var boxes = {};
    d.perms.forEach(function (p) {
      boxes[p] = el('input', { type: 'checkbox', checked: e.perms.indexOf(p) !== -1 });
      perms.appendChild(el('label', {}, [boxes[p], PERM_LABELS[p] || p]));
    });
    body.appendChild(el('div', { class: 'ac-form' }, [
      el('label', {}, ['Name', name]), el('label', {}, ['Colour', color]), el('label', {}, ['Badge', bdg]), el('label', {}, ['Rank (1 to 99, higher is stronger)', rank]), perms,
      el('div', { class: 'ac-btns' }, [
        el('button', { type: 'button', class: 'ac-primary', text: 'Save role', onclick: function () {
          adminAction('/admin/role/save', { id: e.id, name: name.value, color: color.value, badge: bdg.value, rank: Number(rank.value), perms: d.perms.filter(function (p) { return boxes[p].checked; }) }).then(function (ok) { if (ok) A.editRole = null, drawAdmin(); });
        } }),
        e.id && !e.builtin ? el('button', { type: 'button', class: 'ac-danger', text: 'Delete', onclick: function () { if (confirm('Delete the ' + e.name + ' role?')) adminAction('/admin/role/delete', { id: e.id }).then(function (ok) { if (ok) A.editRole = null, drawAdmin(); }); } }) : null,
        el('button', { type: 'button', class: 'ac-mini', text: 'Cancel', onclick: function () { A.editRole = null; drawAdmin(); } })
      ])
    ]));
  }
  function drawMembers(body, d) {
    var mine = acct().user ? acct().user.rank : 0;
    var search = el('input', { class: 'ac-asearch', placeholder: 'Find a member', value: A.filter });
    body.appendChild(search);
    var list = el('div', {});
    body.appendChild(list);
    function fill() {
      list.textContent = '';
      var f = search.value.toLowerCase();
      A.filter = search.value;
      d.users.filter(function (u) { return !f || (u.username || '').toLowerCase().indexOf(f) !== -1 || (u.email || '').toLowerCase().indexOf(f) !== -1; }).slice(0, 80).forEach(function (u) {
        var manageable = u.rank < mine && !(acct().user && u.id === acct().user.id);
        var row = el('div', { class: 'ac-arow ac-wrap' }, [
          el('b', { text: '@' + u.username }), u.email ? el('small', { text: u.email }) : null,
          u.banned ? el('span', { class: 'ac-flag', text: 'BANNED' }) : null, u.muted ? el('span', { class: 'ac-flag', text: 'MUTED' }) : null,
          el('span', { class: 'ac-grow' })
        ]);
        if (manageable && can('manage_roles')) {
          var wrap = el('span', { class: 'ac-roleset' });
          d.roles.forEach(function (r) {
            if (r.name === 'Owner' || r.rank >= mine) return;
            var cb = el('input', { type: 'checkbox', checked: u.roles.indexOf(r.id) !== -1, onchange: function () {
              var ids = d.roles.filter(function (x) { return u.roles.indexOf(x.id) !== -1 && x.id !== r.id; }).map(function (x) { return x.id; });
              if (cb.checked) ids.push(r.id);
              adminAction('/admin/user/roles', { userId: u.id, roleIds: ids });
            } });
            wrap.appendChild(el('label', { style: '--b:' + r.color }, [cb, r.name]));
          });
          row.appendChild(wrap);
        }
        if (manageable && can('ban')) {
          row.appendChild(el('button', { type: 'button', class: u.banned ? 'ac-mini' : 'ac-danger', text: u.banned ? 'Unban' : 'Ban', onclick: function () {
            var reason = u.banned ? '' : (prompt('Reason for the ban (optional)') || '');
            if (!u.banned && reason === null) return;
            adminAction('/admin/user/ban', { userId: u.id, ban: !u.banned, reason: reason });
          } }));
        }
        list.appendChild(row);
      });
    }
    search.addEventListener('input', fill);
    fill();
  }
  function tri(sel) { return sel.value === '' ? null : Number(sel.value); }
  function drawChannels(body, d) {
    if (!A.editChan) {
      body.appendChild(el('button', { type: 'button', class: 'ac-primary', text: 'New channel', onclick: function () { A.editChan = { name: '', category: 'social', kind: 'text', topic: '', public_read: 0, staff: 0, readonly: 0, slowmode: 0, overrides: [] }; drawAdmin(); } }));
      d.channels.forEach(function (c) {
        body.appendChild(el('div', { class: 'ac-arow' }, [
          el('b', { text: (c.kind === 'voice' ? '🔊 ' : '#') + c.name }), el('small', { text: c.category + (c.staff ? ' · staff' : '') + (c.readonly ? ' · read-only' : '') + (c.public_read ? ' · public' : '') }), el('span', { class: 'ac-grow' }),
          el('button', { type: 'button', class: 'ac-mini', text: 'Edit', onclick: function () { A.editChan = JSON.parse(JSON.stringify(c)); drawAdmin(); } })
        ]));
      });
      return;
    }
    var e = A.editChan;
    var name = el('input', { value: e.name, maxlength: 30, placeholder: 'channel-name' });
    var cat = el('input', { value: e.category, maxlength: 24 });
    var topic = el('input', { value: e.topic, maxlength: 120 });
    var kind = el('select', {}, [el('option', { value: 'text', text: 'Text' }), el('option', { value: 'voice', text: 'Voice (talk in a call)' }), el('option', { value: 'announce', text: 'Announcements' })]);
    kind.value = e.kind;
    var flags = {};
    [['public_read', 'Guests can read it'], ['staff', 'Staff only'], ['readonly', 'Read-only (needs "post in read-only")']].forEach(function (f) {
      flags[f[0]] = el('input', { type: 'checkbox', checked: !!e[f[0]] });
    });
    var slow = el('input', { type: 'number', min: 0, max: 3600, value: e.slowmode });
    var ov = el('div', { class: 'ac-ovr' });
    var sels = [];
    d.roles.forEach(function (r) {
      var cur = e.overrides.filter(function (o) { return o.role === r.id; })[0] || { view: null, send: null };
      function mk(v) { var s = el('select', {}, [el('option', { value: '', text: 'Default' }), el('option', { value: '1', text: 'Allow' }), el('option', { value: '0', text: 'Deny' })]); s.value = v === null || v === undefined ? '' : String(v); return s; }
      var v = mk(cur.view), s = mk(cur.send);
      sels.push({ role: r.id, v: v, s: s });
      ov.appendChild(el('div', { class: 'ac-ovrow' }, [el('b', { style: 'color:' + r.color, text: r.name }), el('label', {}, ['See', v]), el('label', {}, ['Send', s])]));
    });
    body.appendChild(el('div', { class: 'ac-form' }, [
      el('label', {}, ['Name', name]), el('label', {}, ['Category', cat]), el('label', {}, ['Topic', topic]), el('label', {}, ['Type', kind]),
      el('label', {}, [flags.public_read, 'Guests can read it']), el('label', {}, [flags.staff, 'Staff only']), el('label', {}, [flags.readonly, 'Read-only (needs "post in read-only channels")']),
      el('label', {}, ['Slowmode (seconds)', slow]),
      el('h4', { text: 'Role overrides' }), ov,
      el('div', { class: 'ac-btns' }, [
        el('button', { type: 'button', class: 'ac-primary', text: 'Save channel', onclick: function () {
          adminAction('/admin/channel/save', { id: e.id, name: name.value, category: cat.value, topic: topic.value, kind: kind.value, public_read: flags.public_read.checked, staff: flags.staff.checked, readonly: flags.readonly.checked, slowmode: Number(slow.value) || 0,
            overrides: sels.map(function (x) { return { role: x.role, view: tri(x.v), send: tri(x.s) }; }).filter(function (o) { return o.view !== null || o.send !== null; }) }).then(function (ok) { if (ok) A.editChan = null, drawAdmin(); });
        } }),
        e.id ? el('button', { type: 'button', class: 'ac-danger', text: 'Delete', onclick: function () { if (confirm('Delete #' + e.name + ' and all its messages?')) adminAction('/admin/channel/delete', { id: e.id }).then(function (ok) { if (ok) A.editChan = null, drawAdmin(); }); } }) : null,
        el('button', { type: 'button', class: 'ac-mini', text: 'Cancel', onclick: function () { A.editChan = null; drawAdmin(); } })
      ])
    ]));
  }
  function drawAudit(body, d) {
    if (!d.audit.length) body.appendChild(el('p', { class: 'ac-muted', text: 'Nothing logged yet.' }));
    d.audit.forEach(function (a) {
      body.appendChild(el('div', { class: 'ac-arow ac-wrap' }, [el('small', { text: new Date(a.created).toLocaleString() }), el('b', { text: a.action }), el('span', { text: (a.actor || 'system') + (a.target ? ' → ' + a.target : '') }), a.detail ? el('small', { text: a.detail }) : null]));
    });
  }

  /* ---- wiring ---- */
  $('ac-compose').addEventListener('submit', function (e) { e.preventDefault(); send(); });
  $('ac-input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    if (e.key === 'Escape') { S.replyTo = null; renderReply(); }
  });
  $('ac-input').addEventListener('input', autoGrow);
  $('ac-input').addEventListener('paste', function (e) {
    var items = (e.clipboardData && e.clipboardData.files) || [];
    if (items.length && /^image\//.test(items[0].type)) { e.preventDefault(); upload(items[0]); }
  });
  $('ac-attach').addEventListener('click', function () { $('ac-file').click(); });
  $('ac-file').addEventListener('change', function (e) { upload(e.target.files[0]); e.target.value = ''; });
  $('ac-search').addEventListener('input', function (e) { S.query = e.target.value.trim(); renderMessages(); });
  $('ac-menu').addEventListener('click', function () { $('ac-side').classList.toggle('ac-open'); $('ac-scrim').classList.toggle('ac-open'); });
  $('ac-scrim').addEventListener('click', closeSide);
  $('ac-members-btn').addEventListener('click', function () { setMembers($('ac-memberpane').hidden, true); });
  $('ac-mclose').addEventListener('click', function () { setMembers(false, true); });
  $('ac-mscrim').addEventListener('click', function () { setMembers(false, true); });
  $('ac-mmenu').addEventListener('click', function (e) { e.stopPropagation(); membersMenu(e.currentTarget); });
  $('ac-older').addEventListener('click', function () {
    var first = S.order[0];
    if (!first) return;
    api('GET', '/chat/history?ch=' + S.cur + '&before=' + first).then(function (r) {
      if (!r.ok) return;
      var s = $('ac-scroll'), h = s.scrollHeight;
      merge(r.data.messages);
      S.more = !!r.data.more;
      renderMessages();
      s.scrollTop = s.scrollHeight - h;
    });
  });
  $('ac-list').addEventListener('click', function (e) {
    var row = e.target.closest('.ac-msg');
    if (!row || e.target.closest('a, button, img')) return;
    var was = row.classList.contains('ac-tap');
    Array.prototype.forEach.call($('ac-list').querySelectorAll('.ac-tap'), function (n) { n.classList.remove('ac-tap'); });
    if (!was) row.classList.add('ac-tap');
  });
  // Right-click (or long-press on some devices) on a message opens the same menu as the three dots.
  $('ac-list').addEventListener('contextmenu', function (e) {
    if (e.target.closest('a, img')) return;
    var row = e.target.closest('.ac-msg');
    var m = row ? S.msgs[row.getAttribute('data-id')] : null;
    if (!m || m.deleted) return;
    e.preventDefault();
    msgMenu(m, null, { x: e.clientX, y: e.clientY });
  });
  $('ac-scroll').addEventListener('scroll', closeMenu, { passive: true });
  window.addEventListener('resize', closeMenu);
  $('ac-ctx').addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    var items = Array.prototype.slice.call($('ac-ctx').querySelectorAll('button')), i = items.indexOf(document.activeElement);
    e.preventDefault();
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  });
  $('ac-lightbox').addEventListener('click', function () { $('ac-lightbox').hidden = true; });
  $('ac-admin').addEventListener('click', function (e) { if (e.target === $('ac-admin')) $('ac-admin').hidden = true; });
  $('ac-dialog').addEventListener('click', function (e) { if (e.target === $('ac-dialog')) closeDialog(); });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('#ac-emoji')) $('ac-emoji').hidden = true;
    if (!e.target.closest('#ac-ctx')) {
      closeMenu();
      Array.prototype.forEach.call($('ac-list').querySelectorAll('.ac-msg.ac-tap'), function (n) { if (!n.contains(e.target)) n.classList.remove('ac-tap'); });
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!$('ac-ctx').hidden) { closeMenu(); return; }
    $('ac-emoji').hidden = true; $('ac-lightbox').hidden = true;
    if (!$('ac-dialog').hidden) { closeDialog(); return; }
    if (!$('ac-admin').hidden) $('ac-admin').hidden = true;
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.active) poll(false); });

  function activate(on) {
    S.active = on;
    if (!on) { clearTimeout(S.timer); clearInterval(S.mTimer); closeMenu(); return; }
    if (!window.auAccount) return;
    window.auAccount.refresh().then(function () {
      renderMe();
      S.cur = 0;
      S.navSig = '';
      setMembers(membersWanted(), false);
      loadChannels();
    });
  }
  window.addEventListener('au-view-change', function (e) { activate(e.detail === 'chat'); });
  // The little voice pill on other pages asks to come back to the voice channel.
  window.addEventListener('au-chat-open', function (e) {
    S.want = Number(e.detail) || 0;
    if (S.active && S.want && chanById(S.want)) { openChannel(S.want); S.want = 0; }
  });
  window.addEventListener('au-account', function () {
    renderMe();
    if (S.active) { S.cur = 0; S.navSig = ''; loadChannels(); if (!$('ac-memberpane').hidden) { S.membersSig = ''; loadMembers(); } }
  });
  if (window.auVoice) {
    window.auVoice.setBlocked(S.blocked);
    window.auVoice.onChange(function () {
      renderVoicePanel();
      renderVbar();
      renderChannels();
      paintSpeaking();
    });
  }
  if (root.classList.contains('au-on')) activate(true);
  renderMe();
})();
