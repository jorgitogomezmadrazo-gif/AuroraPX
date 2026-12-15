/* Aurora voice (the voice channels in Aurora Chat).
 *
 * Calls are peer to peer WebRTC audio. The server only introduces people and passes
 * their connection messages along (src/server/accounts, /voice/*), and it does that
 * over plain HTTP polling so it still works on networks that block WebSockets. Audio
 * never goes through the server. A room holds up to 8 people.
 *
 * The person who joins last calls everyone already in the room, so two people never
 * call each other at the same time. window.auVoice is what aurora-chat.js uses; this
 * file also draws the small "voice connected" pill that shows while you are on
 * another page of Aurora. */
(function () {
  'use strict';
  var root = document.getElementById('au-chat');
  if (!root) return;
  var API = (root.getAttribute('data-endpoint') || '/api/accounts').replace(/\/+$/, '');
  var SVGNS = 'http://www.w3.org/2000/svg';
  var noop = function () {};

  /* ---- tiny helpers ---- */
  var ICONS = {
    mic: ['M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z', 'M19 11a7 7 0 0 1-14 0', 'M12 18v3'],
    micoff: ['M15 9.3V6a3 3 0 0 0-5.9-.8', 'M9 9v3a3 3 0 0 0 4.7 2.5', 'M19 11a7 7 0 0 1-1.2 3.9M5 11a7 7 0 0 0 11 5.7', 'M12 18v3', 'M3 3l18 18'],
    headphones: ['M4 15v-3a8 8 0 0 1 16 0v3', 'M4 15h3v5H5.5A1.5 1.5 0 0 1 4 18.500V15z', 'M20 15h-3v5h1.500a1.500 1.500 0 0 0 1.500-1.500V15z'],
    headphonesoff: ['M4 15v-3a8 8 0 0 1 13.500-5.800', 'M4 15h3v5H5.500A1.500 1.500 0 0 1 4 18.500V15z', 'M20 12v6.500a1.500 1.500 0 0 1-1.500 1.500H17v-5', 'M3 3l18 18'],
    hangup: ['M3 14.500c5-5 13-5 18 0l-2.200 2.300-3.300-1.500v-2.300a9 9 0 0 0-7 0v2.300l-3.300 1.500L3 14.500z'],
    speaker: ['M11 5 6.500 9H3v6h3.500L11 19V5z', 'M15.500 8.500a5 5 0 0 1 0 7', 'M18.500 5.500a9 9 0 0 1 0 13']
  };
  function icon(name) {
    var s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    (ICONS[name] || []).forEach(function (d) {
      var p = document.createElementNS(SVGNS, 'path');
      p.setAttribute('d', d);
      s.appendChild(p);
    });
    return s;
  }
  function h(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function api(method, path, body) {
    var opts = { method: method, credentials: 'same-origin', headers: (window.auAccount && window.auAccount.headers ? window.auAccount.headers({}) : {}) };
    if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch(API + path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
    });
  }

  /* ---- state ---- */
  var V = {
    ch: 0, name: '', me: 0, joined: false, joining: false, muted: false, deaf: false, premute: false,
    listen: false, note: '', error: '', members: [], speaking: {}, hold: {}, states: {}, peers: {}, early: {},
    stream: null, local: null, ice: [], timer: 0, meter: 0, fails: 0, blocked: {}, ctx: null
  };
  var listeners = [];
  var sendQueue = Promise.resolve();

  function snap() {
    return {
      joined: V.joined, joining: V.joining, ch: V.ch, name: V.name, me: V.me, muted: V.muted, deaf: V.deaf,
      listen: V.listen, note: V.note, error: V.error, members: V.members,
      speaking: Object.assign({}, V.speaking), states: Object.assign({}, V.states)
    };
  }
  function emit() {
    var s = snap();
    listeners.forEach(function (fn) { try { fn(s); } catch (e) { /* a listener must not break the others */ } });
    paintPill(s);
  }

  /* ---- audio: microphone, meters ---- */
  function getMic() {
    var md = navigator.mediaDevices;
    if (!md || !md.getUserMedia || !window.RTCPeerConnection)
      return Promise.reject(new Error('Voice needs a secure (https) connection and a browser that supports calls.'));
    return md.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false })
      .then(function (stream) { return { stream: stream, note: '' }; })
      .catch(function (e) {
        var name = e && e.name;
        if (name === 'NotAllowedError' || name === 'SecurityError')
          return { stream: null, note: 'Your microphone is blocked, so you can listen but not talk. Allow it in your browser’s site settings, then rejoin.' };
        if (name === 'NotFoundError' || name === 'OverconstrainedError')
          return { stream: null, note: 'No microphone was found, so you can listen but not talk.' };
        throw new Error('Could not start your microphone.');
      });
  }
  function stopStream(stream) {
    if (stream) stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* already stopped */ } });
  }
  function ensureCtx() {
    if (!V.ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (C) { try { V.ctx = new C(); } catch (e) { V.ctx = null; } }
    }
    if (V.ctx && V.ctx.state === 'suspended') V.ctx.resume().catch(noop);
    return V.ctx;
  }
  function analyser(stream) {
    var c = ensureCtx();
    if (!c) return null;
    try {
      var src = c.createMediaStreamSource(stream), an = c.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      return { an: an, src: src, buf: new Uint8Array(an.fftSize) };
    } catch (e) { return null; }
  }
  function level(a) {
    a.an.getByteTimeDomainData(a.buf);
    var sum = 0;
    for (var i = 0; i < a.buf.length; i++) { var v = (a.buf[i] - 128) / 128; sum += v * v; }
    return Math.sqrt(sum / a.buf.length);
  }
  function drop(a) { if (a) { try { a.src.disconnect(); } catch (e) { /* ignore */ } } }
  // Marks who is talking: loud enough now, or loud in the last third of a second.
  function tickMeter() {
    var now = Date.now(), next = {}, changed = false;
    if (V.local && !V.muted && level(V.local) > 0.03) V.hold[V.me] = now;
    Object.keys(V.peers).forEach(function (id) {
      var p = V.peers[id];
      if (p.meter && level(p.meter) > 0.03) V.hold[id] = now;
    });
    Object.keys(V.hold).forEach(function (id) { if (now - V.hold[id] < 350) next[id] = true; });
    var keys = Object.keys(next);
    if (keys.length !== Object.keys(V.speaking).length) changed = true;
    else keys.forEach(function (k) { if (!V.speaking[k]) changed = true; });
    if (changed) { V.speaking = next; emit(); }
  }

  /* ---- peers ---- */
  function signal(to, data) {
    var ch = V.ch;
    sendQueue = sendQueue.then(function () { return api('POST', '/voice/signal', { ch: ch, to: to, data: data }); }).catch(noop);
    return sendQueue;
  }
  function closePeer(id) {
    var p = V.peers[id];
    if (!p) return;
    delete V.peers[id];
    delete V.states[id];
    delete V.hold[id];
    drop(p.meter);
    try { p.pc.onicecandidate = p.pc.ontrack = p.pc.onconnectionstatechange = null; p.pc.close(); } catch (e) { /* ignore */ }
    if (p.audio) { p.audio.pause(); p.audio.srcObject = null; }
  }
  function applyMute(p) { if (p.audio) p.audio.muted = V.deaf || !!V.blocked[p.id]; }
  function attachRemote(p, stream) {
    if (!p.audio) { p.audio = new Audio(); p.audio.autoplay = true; }
    p.audio.srcObject = stream;
    applyMute(p);
    var play = p.audio.play();
    if (play && play.catch) play.catch(noop);
    if (!p.meter) p.meter = analyser(stream);
  }
  function connect(id, initiator) {
    closePeer(id);
    var pc = new RTCPeerConnection({ iceServers: V.ice });
    var p = { id: id, pc: pc, audio: null, meter: null, haveRemote: false, pending: (V.early[id] || []).splice(0) };
    V.peers[id] = p;
    V.states[id] = 'connecting';
    pc.onicecandidate = function (e) {
      if (e.candidate) signal(id, { type: 'candidate', candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate });
    };
    pc.ontrack = function (e) { attachRemote(p, e.streams && e.streams[0] ? e.streams[0] : new MediaStream([e.track])); };
    pc.onconnectionstatechange = function () {
      if (V.peers[id] !== p) return;
      V.states[id] = pc.connectionState;
      emit();
      // When a link fails, the person with the higher id calls again.
      if (pc.connectionState === 'failed' && V.me > id) setTimeout(function () { if (V.joined && V.peers[id] === p) connect(id, true); }, 1000);
    };
    if (V.stream) V.stream.getAudioTracks().forEach(function (t) { pc.addTrack(t, V.stream); });
    else if (initiator) pc.addTransceiver('audio', { direction: 'recvonly' });
    if (initiator) {
      pc.createOffer()
        .then(function (offer) { return pc.setLocalDescription(offer); })
        .then(function () { signal(id, { type: 'offer', sdp: pc.localDescription.sdp }); })
        .catch(noop);
    }
    return p;
  }
  function flush(p) {
    var list = p.pending.splice(0);
    list.forEach(function (c) { p.pc.addIceCandidate(c).catch(noop); });
  }
  function handleSignal(s) {
    var d = s.data || {}, id = s.from, p = V.peers[id];
    if (d.type === 'offer') {
      p = connect(id, false);
      p.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp })
        .then(function () { p.haveRemote = true; flush(p); return p.pc.createAnswer(); })
        .then(function (answer) { return p.pc.setLocalDescription(answer); })
        .then(function () { signal(id, { type: 'answer', sdp: p.pc.localDescription.sdp }); })
        .catch(noop);
    } else if (d.type === 'answer' && p) {
      p.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }).then(function () { p.haveRemote = true; flush(p); }).catch(noop);
    } else if (d.type === 'candidate' && d.candidate) {
      if (p && p.haveRemote) p.pc.addIceCandidate(d.candidate).catch(noop);
      else if (p) p.pending.push(d.candidate);
      else (V.early[id] = V.early[id] || []).push(d.candidate);
    }
  }

  /* ---- joining, polling, leaving ---- */
  function reset() {
    clearTimeout(V.timer);
    clearInterval(V.meter);
    Object.keys(V.peers).forEach(closePeer);
    stopStream(V.stream);
    drop(V.local);
    if (V.ctx) { try { V.ctx.close(); } catch (e) { /* ignore */ } V.ctx = null; }
    V.stream = null; V.local = null; V.joined = false; V.ch = 0; V.members = []; V.speaking = {}; V.hold = {};
    V.states = {}; V.early = {}; V.muted = false; V.deaf = false; V.premute = false; V.listen = false; V.fails = 0;
  }
  function dropped(message) {
    reset();
    V.error = message || 'You left the voice channel.';
    emit();
  }
  function poll() {
    if (!V.joined) return;
    var ch = V.ch;
    api('GET', '/voice/poll?ch=' + ch).then(function (r) {
      if (!V.joined || V.ch !== ch) return;
      if (r.status === 404 || r.status === 403 || (r.data && r.data.gone)) { dropped(r.data && r.data.error); return; }
      if (!r.ok) throw new Error('poll');
      V.fails = 0;
      V.members = r.data.members || [];
      var here = {};
      V.members.forEach(function (m) { here[m.id] = 1; });
      Object.keys(V.peers).forEach(function (id) { if (!here[id]) closePeer(id); });
      (r.data.signals || []).forEach(handleSignal);
      emit();
      V.timer = setTimeout(poll, 900);
    }).catch(function () {
      if (!V.joined) return;
      if (++V.fails >= 6) { dropped('Lost the connection to voice.'); return; }
      V.timer = setTimeout(poll, 2000);
    });
  }
  function leave() {
    var was = V.joined;
    reset();
    V.error = '';
    emit();
    return was ? api('POST', '/voice/leave', {}).catch(noop) : Promise.resolve();
  }
  function join(ch, name) {
    if (V.joining) return Promise.resolve(false);
    if (V.joined && V.ch === ch) return Promise.resolve(true);
    V.joining = true; V.error = ''; V.note = '';
    emit();
    var before = V.joined ? leave() : Promise.resolve();
    return before.then(getMic).then(function (mic) {
      return api('POST', '/voice/join', { ch: ch }).then(function (r) {
        if (!r.ok) { stopStream(mic.stream); throw new Error((r.data && r.data.error) || 'Could not join voice.'); }
        var d = r.data;
        V.ch = ch; V.name = name || ''; V.me = d.me; V.ice = d.ice || []; V.members = d.members || [];
        V.stream = mic.stream; V.listen = !mic.stream; V.note = mic.note; V.muted = V.listen; V.deaf = false;
        V.premute = false; V.fails = 0; V.joined = true; V.joining = false;
        if (V.stream) V.local = analyser(V.stream);
        V.meter = setInterval(tickMeter, 140);
        (d.peers || []).forEach(function (id) { connect(id, true); });
        V.timer = setTimeout(poll, 700);
        emit();
        return true;
      });
    }).catch(function (e) {
      V.joining = false;
      V.error = e && e.message ? e.message : 'Could not join voice.';
      emit();
      return false;
    });
  }
  function pushState() { if (V.joined) api('POST', '/voice/state', { ch: V.ch, muted: V.muted, deaf: V.deaf }).catch(noop); }
  function applyTracks() { if (V.stream) V.stream.getAudioTracks().forEach(function (t) { t.enabled = !V.muted; }); }
  function toggleMute() {
    if (!V.joined || V.listen) return;
    if (V.deaf) { V.deaf = false; Object.keys(V.peers).forEach(function (id) { applyMute(V.peers[id]); }); V.muted = false; }
    else V.muted = !V.muted;
    applyTracks(); pushState(); emit();
  }
  function toggleDeaf() {
    if (!V.joined) return;
    if (V.deaf) { V.deaf = false; V.muted = V.listen || V.premute; }
    else { V.deaf = true; V.premute = V.muted; V.muted = true; }
    Object.keys(V.peers).forEach(function (id) { applyMute(V.peers[id]); });
    applyTracks(); pushState(); emit();
  }
  function setBlocked(map) {
    V.blocked = map || {};
    Object.keys(V.peers).forEach(function (id) { applyMute(V.peers[id]); });
  }

  /* ---- the pill (shown while you are voice connected and not on the chat page) ---- */
  var pill = null, pillName = null, pillMic = null, pillDeaf = null;
  var chatOpen = function () { return root.classList.contains('au-on'); };
  function buildPill() {
    pillName = h('button', { type: 'button', class: 'av-name', title: 'Back to the voice channel', onclick: function () {
      window.dispatchEvent(new CustomEvent('au-view', { detail: 'chat' }));
      window.dispatchEvent(new CustomEvent('au-chat-open', { detail: V.ch }));
    } });
    pillMic = h('button', { type: 'button', class: 'av-btn', onclick: toggleMute });
    pillDeaf = h('button', { type: 'button', class: 'av-btn', onclick: toggleDeaf });
    pill = h('div', { class: 'av-pill', role: 'region', 'aria-label': 'Voice connected', hidden: true }, [
      pillName, pillMic, pillDeaf,
      h('button', { type: 'button', class: 'av-btn av-hang', title: 'Disconnect', 'aria-label': 'Disconnect', onclick: leave }, [icon('hangup')])
    ]);
    document.body.appendChild(pill);
  }
  function paintPill(s) {
    if (!s.joined) { if (pill) pill.hidden = true; return; }
    if (!pill) buildPill();
    pill.hidden = chatOpen();
    if (pill.hidden) return;
    pillName.textContent = '';
    pillName.appendChild(icon('speaker'));
    pillName.appendChild(h('span', { text: s.name || 'Voice' }));
    pillMic.textContent = ''; pillMic.appendChild(icon(s.muted ? 'micoff' : 'mic'));
    pillMic.title = s.listen ? 'No microphone' : s.muted ? 'Unmute' : 'Mute';
    pillMic.className = 'av-btn' + (s.muted ? ' av-off' : '');
    pillDeaf.textContent = ''; pillDeaf.appendChild(icon(s.deaf ? 'headphonesoff' : 'headphones'));
    pillDeaf.title = s.deaf ? 'Undeafen' : 'Deafen';
    pillDeaf.className = 'av-btn' + (s.deaf ? ' av-off' : '');
  }

  /* ---- wiring ---- */
  window.addEventListener('au-view-change', function () { paintPill(snap()); });
  window.addEventListener('au-account', function (e) {
    var st = e.detail;
    if (V.joined && !(st && st.user && st.user.profileDone)) leave();
  });
  window.addEventListener('pagehide', function () {
    if (!V.joined) return;
    try { fetch(API + '/voice/leave', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: Object.assign({ 'Content-Type': 'application/json' }, (window.auAccount && window.auAccount.headers ? window.auAccount.headers({}) : {})), body: '{}' }); } catch (e) { /* ignore */ }
  });

  window.auVoice = {
    supported: function () { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.RTCPeerConnection); },
    join: join,
    leave: leave,
    toggleMute: toggleMute,
    toggleDeaf: toggleDeaf,
    setBlocked: setBlocked,
    state: snap,
    icon: icon,
    onChange: function (fn) { listeners.push(fn); }
  };
})();
