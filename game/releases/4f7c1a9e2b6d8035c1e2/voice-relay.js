// voice.js (storm-release-1117 R14): voice chat between players, ALWAYS through a relay (TURN), so it works behind strict
// routers and no player ever sees another player's IP address. Stand-alone ES module: no import, no global, nothing
// runs until createVoice() is called. Behaviour kept from menu-game/voice.js (the approved old menu): push to talk by
// default (hold V), the mic asked for only when needed, a mic on screen, voices fade with distance in the plaza, one
// connection per person heard, the smaller id calls. New: relay only, voice OFF until the player turns it on, open mic
// as a setting, device choice, volume per player, mute one / mute all, reconnect, credentials refreshed before expiry.
//
//   const V = createVoice({ credentials: (ask) => api.call('POST', '/api/voice/credentials', ask)   (menu copy: through api.js, session.js) })
//   V.use(createMatchVoice({ socket, matchId, selfId }))   // or createPlazaVoice({...}), or V.use(null) to leave
//   V.enable(true)          the player's switch (asks the mic NOW, never before; opts in for this match / the plaza)
//   V.setMode('ptt'|'open') V.setKey('KeyV') V.press(on)   V.devices() V.setDevice(id)
//   V.setVolume(id, 0..1)   V.mute(id, on) V.muteAll(on)   V.state()  V.stats()  V.onChange(fn)  V.destroy()
//
// A transport (createMatchVoice / createPlazaVoice below) carries the set-up messages; the core never talks to a
// server except through it and through opts.credentials. Plain language: VOICE.md. Mounting: INTEGRATE.md.

const PREF_KEY = 'rs-voice-v1';
const DEFAULTS = { on: false, mode: 'ptt', key: 'KeyV', device: '', volumes: {}, muted: [], muteAll: false, master: 1 };
const MAX_KBPS_OUT = 32;            // what we send: Opus voice at most 32 kbit/s (the bill: VOICE.md)
const FLOOD_KBPS_IN = 160;          // a peer sending more than this for 3 checks in a row is dropped for a minute
const STATS_MS = 2000;              // one getStats per peer every 2 s (off the frame loop)
const NEAR = 14, FAR = 58;          // plaza units: full volume inside NEAR, silent beyond FAR (as menu-game/voice.js)
const isRelay = (c) => typeof c === 'string' && / typ relay( |$)/.test(c);
const relaySdp = (sdp) => sdp.split(/\r?\n/).filter((l) => !/^a=candidate:/.test(l) || isRelay(l.slice(2))).join('\r\n');
const rid = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return Array.from(a, (b) => (b & 63).toString(36).padStart(2, '0')).join('').slice(0, 20); };
const clamp01 = (x) => Math.max(0, Math.min(1, Number.isFinite(+x) ? +x : 0));

function localPrefs() {
  let p = { ...DEFAULTS };
  try { p = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; } catch { }
  p.on = false;   // voice is OFF at every page load until the player turns it on (and, in a match, both players do)
  return { get: (k) => p[k], set: (k, v) => { p[k] = v; try { const { on, ...keep } = p; localStorage.setItem(PREF_KEY, JSON.stringify(keep)); } catch { } } };
}

export function createVoice(opts = {}) {
  const RTC = opts.RTCPeerConnection || globalThis.RTCPeerConnection;
  const media = opts.mediaDevices || globalThis.navigator?.mediaDevices;
  const prefs = opts.prefs || localPrefs();
  const extMuted = opts.isMuted || (() => false);     // the menu's mute list (plaza card Mute), by account id
  let levelOf = opts.levelOf || null;                 // plaza: (id) -> distance in plaza units, or null if not near (R35: setLevelOf)
  const log = opts.log || (() => { });
  const listeners = [];
  const V = {
    on: false, local: false, error: '', why: '', transport: null, members: [], peers: new Map(), track: null, stream: null,
    pressed: false, live: false, cred: null, early: [], refreshTimer: 0, statsTimer: 0, blocked: new Map(), counters: { offers: 0, restarts: 0, refreshes: 0, droppedCandidates: 0, floods: 0, reconnects: 0 },
  };
  const changed = () => { for (const f of listeners) { try { f(api.state()); } catch (e) { } } paint(); };

  // ---- the microphone: asked only when the player turns voice on (or picks another device while on)
  async function microphone() {
    if (V.track && V.track.readyState === 'live') return V.track;
    if (!media?.getUserMedia) throw Object.assign(new Error('no media'), { name: 'NotFoundError' });
    const dev = prefs.get('device');
    const stream = await media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(dev ? { deviceId: { exact: dev } } : {}) }, video: false });
    const track = stream.getAudioTracks()[0];
    V.stream = stream; V.track = track;
    track.addEventListener('ended', () => { if (V.track === track) { V.track = null; V.error = 'The microphone stopped.'; sending(); } });
    return track;
  }
  function releaseMic() { if (V.track) { try { V.track.stop(); } catch { } } V.track = null; V.stream = null; }
  const micError = (e) => e && e.name === 'NotAllowedError' ? 'Microphone blocked. Allow it for this page to talk.' : e && e.name === 'NotFoundError' ? 'No microphone found.' : 'The microphone could not start.';

  // ---- sending: the track goes to every peer only while the mic is live (push-to-talk held, or open mic)
  function sending() {
    const live = V.on && !!V.track && !V.error && (prefs.get('mode') === 'open' || V.pressed);
    for (const p of V.peers.values()) if (p.sender) { const want = live && !isMuted(p.id) ? V.track : null; if (p.sent !== want) { p.sent = want; p.sender.replaceTrack(want).catch(() => { }); } }
    if (live !== V.live) { V.live = live; V.transport?.talk(live); }
    changed();
  }

  // ---- credentials: asked through opts.credentials with what the transport needs (match id, plaza ticket)
  async function getCred() {
    let c;
    const ask = await V.transport.ask();
    try { c = await opts.credentials(ask); }
    catch (e) { throw Object.assign(new Error(e?.message || 'credentials'), { status: e?.status || 0 }); }
    if (c && c.local === true) { V.local = true; c.iceServers = []; return c; }
    if (!c || !Array.isArray(c.iceServers) || !c.iceServers.length) throw Object.assign(new Error(c?.error || 'No relay'), { status: c?.status || 0 });
    V.local = false;
    // relay URLs only, whatever came back
    c.iceServers = c.iceServers.map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => /^turns?:/i.test(u) && !/:53(\?|$)/.test(u)) })).filter((s) => s.urls.length && s.username && s.credential);
    if (!c.iceServers.length) throw Object.assign(new Error('No relay'), { status: 502 });
    return c;
  }
  const config = () => ({ iceServers: V.local ? [] : V.cred.iceServers, iceTransportPolicy: V.local ? 'all' : 'relay', bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require' });
  function scheduleRefresh() {
    clearTimeout(V.refreshTimer);
    if (!V.cred) return;
    const at = Number(V.cred.refreshAt) || (Number(V.cred.expiresAt) - 60e3);
    V.refreshTimer = setTimeout(refresh, Math.max(5e3, at - Date.now()));
  }
  async function refresh() {
    if (!V.on || !V.transport) return;
    try {
      V.cred = await getCred(); V.counters.refreshes++;
      V.transport.credentials?.(V.cred);
      for (const p of V.peers.values()) { try { p.pc.setConfiguration(config()); p.pc.restartIce(); V.counters.restarts++; } catch (e) { log('voice refresh', e); } }
      scheduleRefresh();
    } catch (e) {
      if (e.status === 403 || e.status === 404 || e.status === 409) return stopFor(e.status === 403 ? (e.message || 'Voice chat is off for this account.') : '', e.status === 403 ? 'refused' : 'over');
      V.refreshTimer = setTimeout(refresh, 10e3);   // the relay or the lobby is down: try again soon; the old one still works until it expires
    }
  }

  // ---- one connection per person heard; relay only; the smaller id calls (perfect negotiation for restarts)
  function connect(id) {
    if (V.peers.has(id) || !V.on || !V.cred || (V.blocked.get(id) || 0) > Date.now()) return;
    const pc = new RTC(config());
    const p = { id, pc, sender: null, sent: null, audio: null, polite: String(V.transport.selfId) > String(id), makingOffer: false, ignoreOffer: false, pendingIce: [],
      talking: false, level: levelOf ? 0 : 1, inKbps: 0, lastIn: null, flood: 0, downAt: 0, restarts: [], made: Date.now() };
    V.peers.set(id, p);
    pc.onicecandidate = (e) => {
      if (!e.candidate || !e.candidate.candidate) return;
      if (!V.local && !isRelay(e.candidate.candidate)) { V.counters.droppedCandidates++; return; }   // relay mode never leaks host addresses
      V.transport.send(id, { ice: e.candidate.toJSON() });
    };
    pc.onnegotiationneeded = async () => {
      try { p.makingOffer = true; await pc.setLocalDescription(); V.counters.offers++; V.transport.send(id, { sdp: { type: pc.localDescription.type, sdp: V.local ? pc.localDescription.sdp : relaySdp(pc.localDescription.sdp) } }); }
      catch (e) { log('voice offer', e); } finally { p.makingOffer = false; }
    };
    pc.ontrack = (e) => {
      const audio = p.audio || new Audio(); audio.autoplay = true; audio.srcObject = e.streams[0] || new MediaStream([e.track]); p.audio = audio;
      volumeOf(p); audio.play().catch(() => { });
      changed();
    };
    pc.oniceconnectionstatechange = () => watch(p);
    pc.onconnectionstatechange = () => { watch(p); changed(); };
    if (!p.polite) { const tx = pc.addTransceiver('audio', { direction: 'sendrecv' }); p.sender = tx.sender; capBitrate(p); sendTo(p); }
    changed();
  }
  function sendTo(p) { const want = V.live && !isMuted(p.id) ? V.track : null; p.sent = want; p.sender?.replaceTrack(want).catch(() => { }); }
  function capBitrate(p) {
    try { const prm = p.sender.getParameters(); prm.encodings = prm.encodings?.length ? prm.encodings : [{}]; prm.encodings[0].maxBitrate = MAX_KBPS_OUT * 1000; p.sender.setParameters(prm).catch(() => { }); } catch { }
  }
  // reconnect: ICE restart on "disconnected" (after 3 s) or "failed"; after 3 restarts in a minute, a fresh connection
  function watch(p) {
    if (V.peers.get(p.id) !== p) return;
    const st = p.pc.iceConnectionState, cs = p.pc.connectionState;
    if (st === 'connected' || st === 'completed') { p.downAt = 0; return; }
    if (st === 'disconnected' && !p.downAt) { p.downAt = Date.now(); setTimeout(() => { if (V.peers.get(p.id) === p && p.pc.iceConnectionState === 'disconnected') restart(p); }, 3000); }
    if (st === 'failed' || cs === 'failed') restart(p);
  }
  function restart(p) {
    const now = Date.now();
    p.restarts = p.restarts.filter((t) => now - t < 60e3);
    if (p.restarts.length >= 3) { const id = p.id; drop(id); V.counters.reconnects++; setTimeout(() => { if (V.on && V.members.includes(id)) connect(id); }, 2000 + Math.random() * 2000); return; }
    p.restarts.push(now); V.counters.restarts++;
    try { p.pc.restartIce(); } catch (e) { log('voice restart', e); }
  }
  async function onRtc(from, d) {
    if (!V.on || !V.members.includes(from)) return;
    if (!V.cred) { if (V.early.length < 200) V.early.push([from, d]); return; }   // the other side was faster: kept until our relay credentials are here
    if (!V.peers.has(from)) connect(from);
    const p = V.peers.get(from); if (!p) return;
    const pc = p.pc;
    try {
      if (d.sdp) {
        const desc = { type: d.sdp.type, sdp: V.local ? String(d.sdp.sdp || '') : relaySdp(String(d.sdp.sdp || '')) };
        const collision = desc.type === 'offer' && (p.makingOffer || pc.signalingState !== 'stable');
        p.ignoreOffer = !p.polite && collision;
        if (p.ignoreOffer) return;
        await pc.setRemoteDescription(desc);
        if (desc.type === 'offer') {
          if (!p.sender) { const tx = pc.getTransceivers().find((t) => t.receiver.track?.kind === 'audio') || pc.getTransceivers()[0]; if (tx) { tx.direction = 'sendrecv'; p.sender = tx.sender; capBitrate(p); sendTo(p); } }
          await pc.setLocalDescription();
          V.transport.send(from, { sdp: { type: pc.localDescription.type, sdp: V.local ? pc.localDescription.sdp : relaySdp(pc.localDescription.sdp) } });
        }
        for (const c of p.pendingIce.splice(0)) await pc.addIceCandidate(c).catch(() => { });
      } else if (d.ice) {
        if (!V.local && !isRelay(d.ice.candidate)) { V.counters.droppedCandidates++; return; }
        if (!pc.remoteDescription) { p.pendingIce.push(d.ice); return; }
        await pc.addIceCandidate(d.ice).catch((e) => { if (!p.ignoreOffer) log('voice ice', e); });
      }
    } catch (e) { log('voice signalling', e); }
  }
  function drop(id) {
    const p = V.peers.get(id); if (!p) return;
    V.peers.delete(id);
    try { p.pc.close(); } catch { }
    if (p.audio) { try { p.audio.pause(); } catch { } p.audio.srcObject = null; }
  }
  const closeAll = () => { for (const id of [...V.peers.keys()]) drop(id); };

  // ---- hearing: volume per player, mute one, mute all, distance in the plaza
  const isMuted = (id) => (prefs.get('muted') || []).includes(String(id)) || !!extMuted(String(id));
  function volumeOf(p) {
    if (!p.audio) return;
    const per = clamp01((prefs.get('volumes') || {})[p.id] ?? 1), master = clamp01(prefs.get('master') ?? 1);
    p.audio.volume = prefs.get('muteAll') || isMuted(p.id) ? 0 : clamp01(master * per * p.level);
    p.audio.muted = p.audio.volume === 0;
  }
  // light work only: distance fades every 250 ms (no audio graph, nothing in the frame loop); stats every 2 s
  let fadeTimer = 0;
  function fade() {
    for (const p of V.peers.values()) {
      if (levelOf) {
        const d = levelOf(p.id), want = d == null ? 0 : Math.pow(clamp01(1 - (d - NEAR) / (FAR - NEAR)), 1.3);
        p.level = Math.abs(want - p.level) < .02 ? want : p.level + (want - p.level) * .45;
      }
      volumeOf(p);
    }
  }
  async function poll() {
    for (const p of [...V.peers.values()]) {
      try {
        const r = await p.pc.getStats(); let bytes = 0, level = 0, pair = null; const cands = {};
        r.forEach((s) => {
          if (s.type === 'inbound-rtp' && s.kind === 'audio') { bytes += s.bytesReceived || 0; level = Math.max(level, s.audioLevel || 0); }
          if (s.type === 'candidate-pair' && (s.nominated || s.selected) && s.state === 'succeeded') pair = s;
          if (s.type === 'local-candidate' || s.type === 'remote-candidate') cands[s.id] = s;
        });
        const t = Date.now();
        if (p.lastIn) { p.inKbps = (bytes - p.lastIn.bytes) * 8 / Math.max(1, t - p.lastIn.t); }
        p.lastIn = { bytes, t }; p.heardLevel = level;
        p.path = pair ? { local: cands[pair.localCandidateId]?.candidateType, remote: cands[pair.remoteCandidateId]?.candidateType } : null;
        // a page sending far more than voice (a modified page trying to run up the relay bill): dropped for a minute
        if (p.inKbps > FLOOD_KBPS_IN) { if (++p.flood >= 3) { V.counters.floods++; V.blocked.set(p.id, Date.now() + 60e3); drop(p.id); } } else p.flood = 0;
        // never let anything but the relay carry audio: a direct path would show an address
        if (!V.local && p.path && (p.path.local !== 'relay' || p.path.remote !== 'relay')) { log('voice: non-relay path, dropped', p.path); drop(p.id); }
      } catch { }
    }
    changed();
  }

  // ---- the transport's events
  const handlers = {
    members(ids) {
      V.members = [...new Set((ids || []).map(String))].filter((id) => id !== String(V.transport?.selfId));
      for (const id of [...V.peers.keys()]) if (!V.members.includes(id)) drop(id);
      if (V.on && V.cred) for (const id of V.members) if (!V.peers.has(id) && String(V.transport.selfId) < id) connect(id);   // the smaller id calls
      changed();
    },
    async ready() {   // the transport says: voice may start (both opted in / the plaza let us in) -> credentials, then members
      if (!V.on || V.cred || V.asking) return;
      V.asking = true;
      try { V.cred = await getCred(); V.transport?.credentials?.(V.cred); scheduleRefresh(); V.error = ''; handlers.members(V.members); for (const [f, d] of V.early.splice(0)) await onRtc(f, d); }
      catch (e) {
        if (e.status === 403) stopFor(e.message || 'Voice chat is off for this account.', 'refused');
        else if (e.status === 404 || e.status === 409) { V.why = e.status === 404 ? 'over' : 'waiting'; changed(); }   // the match is over / the other player is not in (yet): the next state says
        else { V.why = 'relay'; V.error = 'The voice relay did not answer. Trying again...'; setTimeout(() => { V.error = ''; handlers.ready(); }, 8000); changed(); } }
      finally { V.asking = false; }
    },
    rtc: (from, d) => onRtc(String(from), d),
    talk(from, on) { const p = V.peers.get(String(from)); if (p) { p.talking = !!on; changed(); } },
    end(why) { closeAll(); V.members = []; V.cred = null; V.early = []; clearTimeout(V.refreshTimer); V.why = why || 'ended'; changed(); },
    state(s) { V.why = s?.why || ''; V.peer = s || null; changed(); },
  };
  function stopFor(text, why) { api.enable(false); V.error = text || ''; V.why = why || ''; changed(); }

  // ---- the talk key and the on-screen mic ---------------------------------------------------------------------------
  const typingIn = (e) => { const t = e.target; return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '')); };
  const onDown = (e) => { if (!V.on || prefs.get('mode') !== 'ptt' || e.repeat || (window.__keys?.typingIn?.(e) ?? typingIn(e)) || window.__keys?.waiting?.() || window.__keys?.settingsOpen?.() || e.code !== prefs.get('key')) return; e.preventDefault(); api.press(true); };
  const onUp = (e) => { if (V.pressed && e.code === prefs.get('key')) api.press(false); };
  const onBlur = () => { if (V.pressed) api.press(false); };
  const onVis = () => { if (document.hidden && V.pressed) api.press(false); };
  let mic = null;
  if (opts.mount !== false && typeof document !== 'undefined') {
    addEventListener('keydown', onDown, true); addEventListener('keyup', onUp, true); addEventListener('blur', onBlur); document.addEventListener('visibilitychange', onVis);
    mic = document.createElement('button'); mic.type = 'button'; mic.className = 'rs-voice-mic'; mic.hidden = true; mic.setAttribute('aria-live', 'polite');
    mic.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg><span class="rs-voice-label"></span>';
    const hold = (on) => (e) => { e.preventDefault(); if (prefs.get('mode') !== 'ptt') return; if (on) { try { mic.setPointerCapture(e.pointerId); } catch { } } api.press(on); };
    mic.addEventListener('pointerdown', hold(true)); mic.addEventListener('pointerup', hold(false)); mic.addEventListener('pointercancel', hold(false)); mic.addEventListener('contextmenu', (e) => e.preventDefault());
    (opts.mount || document.body).appendChild(mic);
    if (!document.getElementById('rs-voice-css')) {
      const st = document.createElement('style'); st.id = 'rs-voice-css';
      st.textContent = '.rs-voice-mic{position:fixed;left:16px;bottom:16px;z-index:50;display:flex;gap:8px;align-items:center;padding:8px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:rgba(10,14,22,.72);color:#dfe6ee;font:600 13px/1 system-ui,sans-serif;touch-action:none;user-select:none}'
        + '.rs-voice-mic.live{background:#d3262e;border-color:#ff8a8f;color:#fff;box-shadow:0 0 0 3px rgba(211,38,46,.35)}.rs-voice-mic.live .rs-voice-label::before{content:"\\25CF  "}'
        + '.rs-voice-mic.heard:not(.live){border-color:#7fd3a0}.rs-voice-mic.error{background:#4a2a10;border-color:#d08a40}';
      document.head.appendChild(st);
    }
  }
  function paint() {
    if (!mic) return;
    const show = V.on || !!V.error;
    mic.hidden = !show; if (!show) return;
    const others = V.peers.size, key = String(prefs.get('key') || 'KeyV').replace(/^Key|^Digit/, ''), heard = [...V.peers.values()].some((p) => p.talking);
    mic.classList.toggle('live', V.live); mic.classList.toggle('error', !!V.error); mic.classList.toggle('heard', heard);
    mic.dataset.live = V.live ? '1' : '0';
    const label = V.error ? V.error : V.live ? 'Mic live' + (prefs.get('mode') === 'open' ? ' (open mic)' : '') : !V.cred ? (V.why === 'refused' ? 'Voice off' : V.transport?.kind === 'match' ? 'Voice on · waiting for the other player' : 'Voice on · connecting') : !others ? 'Voice on · nobody in voice near you' : prefs.get('mode') === 'open' ? 'Voice on' : (key === 'None' ? 'Hold this to talk · ' : 'Hold ' + key + ' to talk · ') + others + (others === 1 ? ' player' : ' players');
    mic.querySelector('.rs-voice-label').textContent = label;
    mic.title = V.live ? 'Your microphone is live: others hear you' : label;
  }

  // ---- the public face
  const api = {
    use(t) {
      if (V.transport === t) return;
      if (V.transport) { try { V.transport.stop(); } catch { } }
      closeAll(); V.members = []; V.cred = null; clearTimeout(V.refreshTimer); V.transport = t || null;
      if (t) { t.start(handlers); if (V.on) t.join(true); }
      changed();
    },
    async enable(on) {
      on = !!on;
      if (on === V.on) return true;
      if (on) {
        if (!RTC) { V.error = 'Voice chat does not work in this browser.'; changed(); return false; }
        V.error = '';
        try { await microphone(); } catch (e) { V.error = micError(e); changed(); return false; }
        V.on = true; prefs.set('on', true);
        if (!fadeTimer) fadeTimer = setInterval(fade, 250);
        if (!V.statsTimer) V.statsTimer = setInterval(poll, STATS_MS);
        V.transport?.join(true);
      } else {
        V.on = false; prefs.set('on', false); V.pressed = false;
        V.transport?.join(false);
        closeAll(); V.cred = null; clearTimeout(V.refreshTimer); releaseMic();
        clearInterval(fadeTimer); fadeTimer = 0; clearInterval(V.statsTimer); V.statsTimer = 0;
      }
      sending();
      return true;
    },
    clearError() { if (V.error) { V.error = ''; changed(); } },   // R27: voice-mount clears an old error when a match ends
    setMode(m) { prefs.set('mode', m === 'open' ? 'open' : 'ptt'); V.pressed = false; sending(); },
    setKey(code) { if (typeof code === 'string' && /^[A-Za-z0-9]{1,24}$/.test(code)) prefs.set('key', code); changed(); },
    press(on) { V.pressed = !!on && V.on; sending(); },
    async devices() { try { return (await media.enumerateDevices()).filter((d) => d.kind === 'audioinput').map((d) => ({ id: d.deviceId, label: d.label || 'Microphone' })); } catch { return []; } },
    async setDevice(id) {
      prefs.set('device', String(id || ''));
      if (!V.on) return true;
      const old = V.track; V.track = null;
      try { await microphone(); } catch (e) { V.track = old; V.error = micError(e); changed(); return false; }
      if (old) { try { old.stop(); } catch { } }
      for (const p of V.peers.values()) p.sent = undefined;
      sending(); return true;
    },
    setVolume(id, v) { const all = { ...(prefs.get('volumes') || {}) }; all[String(id)] = clamp01(v); prefs.set('volumes', all); const p = V.peers.get(String(id)); if (p) volumeOf(p); changed(); },
    volume: (id) => clamp01((prefs.get('volumes') || {})[String(id)] ?? 1),
    mute(id, on) {
      id = String(id); const list = new Set(prefs.get('muted') || []);
      if (on) list.add(id); else list.delete(id);
      prefs.set('muted', [...list].slice(-500));
      // muted: you hear nothing from them and send nothing to them (the connection stays, so unmute is instant); in the
      // plaza the presence service is told too and stops pairing the two of you
      const p = V.peers.get(id); if (p) volumeOf(p);
      V.transport?.muted?.([...list]);
      sending();
    },
    isMuted,
    // R35: the lobby fades voices with distance (null = full volume, as in a match); the transport now in use
    setLevelOf(fn) { levelOf = typeof fn === 'function' ? fn : null; for (const p of V.peers.values()) { if (!levelOf) p.level = 1; volumeOf(p); } },
    current: () => V.transport,
    muteAll(on) { prefs.set('muteAll', !!on); for (const p of V.peers.values()) volumeOf(p); changed(); },
    state() {
      return { on: V.on, live: V.live, kind: V.transport?.kind || null, mode: prefs.get('mode'), key: prefs.get('key'), error: V.error, why: V.why, ready: !!V.cred, muteAll: !!prefs.get('muteAll'),
        peers: [...V.peers.values()].map((p) => ({ id: p.id, state: p.pc.connectionState, ice: p.pc.iceConnectionState, talking: p.talking, level: p.level, volume: p.audio ? p.audio.volume : null, inKbps: Math.round(p.inKbps * 10) / 10, path: p.path || null })),
        members: V.members.slice(), counters: { ...V.counters } };
    },
    async stats() {   // for tests and the settings screen: bytes, audio level, the candidate types of the path in use
      const out = [];
      for (const p of V.peers.values()) {
        const r = await p.pc.getStats(); const o = { id: p.id, bytesSent: 0, bytesReceived: 0, packetsSent: 0, packetsReceived: 0, audioLevel: 0, local: null, remote: null, relayUrl: null };
        const c = {}; let pair = null;
        r.forEach((s) => { if (s.type === 'outbound-rtp' && s.kind === 'audio') { o.bytesSent += s.bytesSent || 0; o.packetsSent += s.packetsSent || 0; } if (s.type === 'inbound-rtp' && s.kind === 'audio') { o.bytesReceived += s.bytesReceived || 0; o.packetsReceived += s.packetsReceived || 0; o.audioLevel = Math.max(o.audioLevel, s.audioLevel || 0); o.audioEnergy = (o.audioEnergy || 0) + (s.totalAudioEnergy || 0); }
          if (s.type === 'candidate-pair' && s.state === 'succeeded' && (s.nominated || s.selected)) pair = s; if (s.type === 'local-candidate' || s.type === 'remote-candidate') c[s.id] = s; });
        if (pair) { o.local = c[pair.localCandidateId]?.candidateType || null; o.remote = c[pair.remoteCandidateId]?.candidateType || null; o.relayUrl = c[pair.localCandidateId]?.url || null; o.localAddress = c[pair.localCandidateId]?.address || null; o.remoteAddress = c[pair.remoteCandidateId]?.address || null; }
        out.push(o);
      }
      return out;
    },
    onChange(fn) { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
    destroy() { api.enable(false); api.use(null); if (mic) { mic.remove(); removeEventListener('keydown', onDown, true); removeEventListener('keyup', onUp, true); removeEventListener('blur', onBlur); document.removeEventListener('visibilitychange', onVis); } },
  };
  return api;
}

// ==== transports ====================================================================================================
/**
 * Match voice over the lobby's existing /ws (menu/lobby-socket.js). Both players must opt in (each match); the lobby
 * passes the set-up on only to the other player of this match. socket: { on(type, fn) -> off, socket() -> WebSocket }
 */
export function createMatchVoice({ socket, matchId, selfId }) {
  const sid = rid();
  let H = null, wanted = false, offs = [], cur = matchId, series = null, them = null, themSid = null, ready = false;
  const raw = (m) => { const ws = socket.socket?.(); if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ type: 'voice', matchId: cur, ...m })); return true; } return false; };
  const t = {
    kind: 'match', selfId: String(selfId), sid,
    ask: () => ({ scope: 'match', matchId: cur }),
    start(h) {
      H = h;
      offs.push(socket.on('voice', (m) => {
        if (!m || (m.matchId && m.matchId !== cur && m.series !== series && m.series !== cur)) return;
        if (m.op === 'state') {
          series = m.series || series; them = m.other ? String(m.other) : them; H.state(m);
          if (m.me && m.sid && m.sid !== sid) { H.end('elsewhere'); return; }    // this player opted in from another tab
          const on = !!m.on && wanted;
          if (on && !ready) { ready = true; themSid = m.themSid; H.members([them]); H.ready(); }
          else if (on && ready && m.themSid !== themSid) { themSid = m.themSid; H.end('reconnect'); ready = true; H.members([them]); H.ready(); }   // the other page reloaded
          else if (!on && ready) { ready = false; themSid = null; H.end(m.why || 'off'); }
        } else if (m.op === 'rtc' && ready && String(m.from) === them && m.sid === themSid) H.rtc(m.from, m.data);
        else if (m.op === 'talk' && ready && String(m.from) === them) H.talk(m.from, m.on);
        else if (m.op === 'end') { ready = false; themSid = null; H.end(m.why); }
      }));
      offs.push(socket.on('open', () => { if (wanted) raw({ op: 'opt', on: true, sid }); else raw({ op: 'state' }); }));   // the line came back
      raw({ op: 'state' });
    },
    join(on) { wanted = !!on; raw(on ? { op: 'opt', on: true, sid } : { op: 'opt', on: false }); if (!on && ready) { ready = false; H?.end('off'); } },
    send(to, data) { if (ready && String(to) === them) raw({ op: 'rtc', sid, data }); },
    talk(on) { if (ready) raw({ op: 'talk', sid, on }); },
    setMatch(id) { cur = id; },   // a new round of the same series: same voice
    stop() { if (wanted) raw({ op: 'opt', on: false }); wanted = false; ready = false; for (const f of offs) { try { f(); } catch { } } offs = []; },
  };
  return t;
}

/**
 * Plaza voice over the presence service's socket (menu/plaza-presence.js). Needs the presence patch (VOICE.md, section
 * "Plaza"): the service chooses who hears whom (the nearest few in earshot) and passes set-up only between them.
 * presence: { send(obj), on(fn) -> off (every raw message), ticket() -> (a promise of) a current plaza ticket text }
 * scope: 'friends' (the default: only mutual friends near you) or 'near' (anyone near who is in voice) - a setting
 */
export function createPlazaVoice({ presence, selfId, scope = 'friends', mutedIds = () => [] }) {
  let H = null, off = null, wanted = false, pass = null, voiceMuted = [];
  // R35: the service is told BOTH mute lists (voice's own and the lobby card's rs-plaza-muted), at every join: a muted
  // player is never paired with you, either way, and never takes one of your few places
  const allMuted = () => [...new Set([...voiceMuted, ...(mutedIds() || [])].map(String))].slice(-200);
  const tellMutes = () => presence.send({ t: 'vmute', ids: allMuted() });
  const t = {
    kind: 'plaza', selfId: String(selfId),
    ask: async () => ({ scope: 'plaza', ticket: await presence.ticket() }),
    start(h) {
      H = h;
      off = presence.on((m) => {
        if (!m || typeof m.t !== 'string') return;
        if (m.t === 'room' && wanted) { H.members(m.members || []); }
        else if (m.t === 'rtc') H.rtc(m.from, m.data);
        else if (m.t === 'talk') H.talk(m.id, m.on);
        else if (m.t === 'voice-off') { pass = null; H.end(m.why || 'off'); if (m.why === 'off') wanted = false; else if (m.why === 'pass' && wanted) setTimeout(() => { if (wanted && !pass) H.ready(); }, 1500); }   // R35: a pass that ran out: ask once more (a refused account is turned off by the core)
        else if (m.t === 'welcome' && wanted && pass) { H.end('reconnect'); pass = null; H.ready(); }   // R35: a new socket knows nothing of our voice: new credentials, join again
      });
    },
    // the plaza takes voice only with a pass from the lobby (it comes with the credentials, renewed with them)
    join(on) { wanted = !!on; if (on) H?.ready(); else { pass = null; presence.send({ t: 'room', room: '' }); } },
    credentials(c) { if (!c?.pass || !wanted) return; const first = !pass; pass = c.pass; if (first) { tellMutes(); presence.send({ t: 'room', room: 'hub', pass, scope }); } else presence.send({ t: 'vpass', pass }); },
    send(to, data) { presence.send({ t: 'rtc', to: String(to), data }); },
    talk(on) { presence.send({ t: 'talk', on: !!on }); },
    muted(ids) { voiceMuted = (ids || []).map(String); tellMutes(); },
    mutesChanged: () => tellMutes(),
    stop() { if (wanted) presence.send({ t: 'room', room: '' }); wanted = false; pass = null; off?.(); off = null; },
  };
  return t;
}

/**
 * R35: voice in the walk-around lobby (features.js plazaVoice), page part. Everything is OFF until the player presses
 * the lobby's Voice switch (in the dock); leaving the lobby turns it off again (every visit asks again). Who hears whom
 * is chosen by the presence service (nearest LIMITS.voiceNear = 4 within earshot, both ways, scope, mutes); this only
 * draws the switch, the hold-to-talk button, who is talking on the name tags, and fades voices with distance.
 *   mountPlazaVoice({ V, presence: PR, hub: H, slot, selfId: () => id, ticket: () => api.presenceTicket(), keys, scope, setTalking(id, on) })
 *   -> { enable(on), cardNote(id), off() }
 * Settings > Voice chat off (keys.get('voice') === false): no switch at all and voice off. The talk key and Push to talk
 * / Open mic are the same settings as in a match (fable.js sets them on V).
 */
export function mountPlazaVoice({ V, presence: PR, hub: H, slot, selfId, ticket, keys = null, scope = 'near', setTalking = () => { } }) {
  if (!V || !PR || !slot) return null;
  let mine = null, busy = false, closedNote = '';
  const wanted = () => keys?.get?.('voice') !== false;
  const ours = () => !!mine && V.current?.() === mine;
  const btn = document.createElement('button'), talk = document.createElement('button');
  btn.type = talk.type = 'button';
  btn.className = 'mic plaza-voice'; btn.dataset.plazaVoice = ''; btn.setAttribute('aria-pressed', 'false');
  talk.className = 'mic plaza-talk'; talk.dataset.plazaTalk = ''; talk.hidden = true;
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
  const SLASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M4 4l16 16"/></svg>';
  slot.append(btn, talk); slot.hidden = false;
  const keyName = () => { const k = String(V.state().key || 'KeyV'); return k === 'None' ? '' : k.replace(/^Key|^Digit/, ''); };
  function paint() {
    const s = V.state(), on = s.on && ours(), show = wanted();
    btn.hidden = !show; slot.hidden = !show;
    btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', String(on)); btn.classList.toggle('error', !!s.error && ours());
    const n = on ? s.peers.length : 0;
    if (on) closedNote = '';
    // R35 (owner, 19 Nov: "make it look understandable"): one short line that says the state; the long reason is the tooltip
    const err = s.error && ours() ? s.error : '';
    const text = err ? (/blocked/i.test(err) ? 'Microphone blocked' : /no microphone/i.test(err) ? 'No microphone found' : 'Lobby voice: unavailable')
      : !on ? (closedNote ? 'Lobby voice: not open yet' : 'Lobby voice: off') : !s.ready ? 'Lobby voice: connecting' : n ? 'Lobby voice: on · ' + n + ' in range' : 'Lobby voice: on · nobody in range';
    btn.innerHTML = (on ? ICON : SLASH) + '<span class="mic-label">' + text + '</span>';
    btn.title = err ? err : closedNote ? closedNote : on ? 'Lobby voice is on: players near you who also turned it on hear you while you hold the talk key. Press to turn it off.' : 'Lobby voice is off. Press to talk with players near you (push to talk).';
    btn.classList.toggle('heard', on && s.peers.some((p) => p.talking));
    talk.hidden = !on || s.mode === 'open';
    talk.classList.toggle('live', on && s.live);
    talk.innerHTML = ICON + '<span class="mic-label">' + (s.live ? 'Mic live' : keyName() ? 'Hold ' + keyName() + ' to talk' : 'Hold to talk') + '</span>';
    const heard = new Set(on ? s.peers.filter((p) => p.talking).map((p) => p.id) : []);
    for (const id of H.talking || []) if (!heard.has(id)) setTalking(id, false);
    for (const id of heard) setTalking(id, true);
    H.talking = heard;
    document.documentElement.classList.toggle('plaza-voice-on', on);
  }
  async function enable(on) {
    if (busy) return; busy = true;
    try {
      if (on) {
        if (!wanted()) return;
        if (!ours()) {
          mine = createPlazaVoice({ presence: { send: (m) => PR.voiceSend(m), on: (fn) => PR.on('voice', fn), ticket: async () => (await ticket()).ticket }, selfId: String(selfId()), scope, mutedIds: () => PR.mutedIds() });
          V.use(mine);
          V.setLevelOf((id) => { const p = H.peers.get(String(id)); return p?.at ? Math.hypot(p.at.x - H.me.x, p.at.z - H.me.z) : 0; });
        }
        await V.enable(true);
      } else { if (ours()) { await V.enable(false); V.use(null); } if (mine) V.setLevelOf(null); mine = null; }
    } catch (e) { console.warn('lobby voice', e); } finally { busy = false; paint(); }
  }
  btn.addEventListener('click', () => { enable(!(V.state().on && ours())); document.getElementById('game')?.focus?.(); });
  const hold = (down) => (e) => { e.preventDefault(); if (!ours() || V.state().mode === 'open') return; if (down) { try { talk.setPointerCapture(e.pointerId); } catch { } } V.press(down); };
  talk.addEventListener('pointerdown', hold(true)); talk.addEventListener('pointerup', hold(false)); talk.addEventListener('pointercancel', hold(false)); talk.addEventListener('contextmenu', (e) => e.preventDefault());
  V.onChange(() => paint());
  // the presence Worker without PRESENCE_VOICE=on answers voice-off {why:'off'}: lobby voice turns itself off and says so
  PR.on('voice', (m) => { if (m?.t === 'voice-off' && m.why === 'off' && ours()) { enable(false).then(() => { closedNote = 'Voice is not open in the lobby yet.'; paint(); }); } });
  PR.on('muted', () => { if (ours()) mine.mutesChanged(); });   // the card's Mute: the service stops pairing you at once
  addEventListener('rs-pref', (e) => { const k = e.detail?.key; if (k === 'voice' || k === '*') { if (!wanted()) enable(false); paint(); } });
  H.onChange?.((what) => { if (what === 'off') enable(false); });   // leaving the lobby ends lobby voice (the next visit asks again)
  paint();
  return { enable, off: () => enable(false), on: () => V.state().on && ours() };
}
