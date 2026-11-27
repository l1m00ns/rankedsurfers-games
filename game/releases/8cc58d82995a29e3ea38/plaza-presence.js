// plaza-presence.js (R7): the walk-around station's line to the presence service (storm-release-1117/plaza/presence-worker,
// Worker rs-presence). No screen here: plaza-station.js draws it. Copied from own-game-1116/front/presence.js (its
// protocol code) and extended with what R7 adds to the service: the room list and joining a room, the friend list,
// the sealed chat log for a report, and the ban push.
// Who you are (name, rank, look) is in a ticket the LOBBY signs (GET /api/presence/ticket, 120 s); the page never says
// it. The socket is opened as new WebSocket(url, ['rsp1', ticket]); every (re)connect asks for a fresh ticket; after a
// look change, and when the service says `ticket-due`, a fresh ticket goes over the open socket (`ticket`).
// Names, ranks and looks of others come ONLY from the service's `peer` messages. Voice (R35, plazaVoice): room/talk/rtc/
// voice-off/vpass-due (and welcome) go out as 'voice' to voice-relay.js; voiceSend(m) sends; nothing happens unless voice is on.
//
//   const P = createPresence({ api })            P.start()  P.stop()
//   P.on(kind, fn)   'welcome' 'peer' 'left' 'moved' 'chat' 'typing' 'notice' 'online' 'replaced' 'banned' 'state' 'closed' 'rooms'
//   P.here(on)   walking the station or not (sent at once, and again on every welcome)
//   P.move({x, y, z, yaw, s, e})   at most 10 a second; unchanged spots are sent once every 2 s
//   P.say(text)   P.typing(on)   P.travel()   P.refreshTicket()   (after a look change)
//   P.celebrate()   R46: a staff member starts the room's celebration ('celebrate' to all, or 'celebrate-wait' {s} to the asker)
//   P.friends(ids)   your accepted friends from the lobby (the room list marks a friend only when they list you too)
//   P.rooms() -> Promise<{list, max}|null>    P.join(roomId)  (reconnects into that room; '' = any)
//   P.sealFor(playerId) -> Promise<string|null>   the room's recent lines you saw, sealed for the lobby's report route
//   P.mute(id) P.unmute(id) P.isMuted(id)   (kept on this device; a muted player's lines and marks are not shown)
//   P.me  P.id  P.plaza  P.asked  P.peers (Map id -> { card, at, typing })  P.lines (the last 60 lines heard)
// Works in a page and in Node (the tests pass WebSocket, wsArgs and getTicket).
const POS_EVERY = 100, POS_IDLE = 2000, MAX_LINES = 60;
const WAITS = [500, 1000, 2000, 4000, 8000, 15000];
const MUTE_KEY = 'rs-plaza-muted';
const ROOM = /^r\d{1,2}-\d{1,2}$/;

function loadMutes() { try { return new Set(JSON.parse(localStorage.getItem(MUTE_KEY) || '[]').filter((x) => typeof x === 'string').slice(0, 500)); } catch { return new Set(); } }
function saveMutes(set) { try { localStorage.setItem(MUTE_KEY, JSON.stringify([...set].slice(-500))); } catch { /* this device only */ } }

export function presenceUrl(origin) {
  const from = origin || (typeof location !== 'undefined' ? location.origin : '');
  return from.replace(/^http/, 'ws') + '/presence';
}

export function createPresence(options = {}) {
  const W = options.WebSocket || globalThis.WebSocket;
  const wsArgs = options.wsArgs || (() => []);
  const getTicket = options.getTicket || (() => options.api.presenceTicket());
  const url = options.url || presenceUrl(options.origin);
  const listeners = {};
  const muted = options.mutes || loadMutes();
  const P = { me: null, id: null, plaza: null, asked: '', online: 0, peers: new Map(), lines: [], state: 'off', lastClose: null, lastNotice: null };
  let ws = null, wanted = false, tries = 0, timer = 0, lastPos = null, lastSent = '', lastSentAt = 0, posTimer = 0, here = false, friendIds = [], room = '';
  const waiting = { rooms: [], seal: new Map() };

  function emit(kind, data) { for (const fn of listeners[kind] || []) { try { fn(data); } catch (e) { console.warn(e); } } }
  function setState(s) { if (P.state !== s) { P.state = s; emit('state', s); } }
  const send = (m) => { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; };

  async function open() {
    clearTimeout(timer);
    if (!wanted) return;
    setState('connecting');
    let t;
    try { t = await getTicket(); } catch (e) { emit('notice', { why: 'ticket', text: e.message || 'The lobby is closed right now.' }); return later(e.status === 401 || e.status === 403 ? 'stop' : undefined); }
    if (!wanted) return;
    let sock;
    try { sock = new W(url + (room ? '?room=' + room : ''), ['rsp1', t.ticket], ...wsArgs()); } catch (e) { return later(); }
    ws = sock;
    sock.onopen = () => { if (ws === sock) tries = 0; };
    sock.onmessage = (ev) => { if (ws !== sock) return; let m; try { m = JSON.parse(String(ev.data)); } catch { return; } if (m && typeof m.t === 'string') heard(m); };
    sock.onerror = () => {};
    sock.onclose = (ev) => {
      if (ws !== sock) return;
      ws = null; P.lastClose = { code: ev.code, reason: ev.reason || '' };
      for (const id of [...P.peers.keys()]) { P.peers.delete(id); emit('left', { id }); }
      settleAll();
      setState('off'); emit('closed', P.lastClose);
      if (ev.code === 4001) { wanted = false; emit('replaced', {}); return; }   // opened in another tab
      if (ev.code === 4004) { wanted = false; emit('banned', {}); return; }     // R7: the lobby banned this account
      later();
    };
  }
  function later(stop) {
    if (!wanted) return;
    if (stop === 'stop') { wanted = false; setState('off'); return; }
    timer = setTimeout(open, WAITS[Math.min(tries++, WAITS.length - 1)]);
  }
  function settleAll() {
    for (const f of waiting.rooms.splice(0)) f(null);
    for (const [, fs] of waiting.seal) for (const f of fs) f(null);
    waiting.seal.clear();
  }

  function heard(m) {
    switch (m.t) {
      case 'welcome':
        P.id = String(m.id); P.me = m.me; P.plaza = m.plaza; P.asked = m.asked || ''; P.online = m.online | 0;
        setState('on'); emit('welcome', m); emit('voice', m);   // R35: a new socket (room change, reconnect): lobby voice joins again
        if (friendIds.length) send({ t: 'friends', ids: friendIds });
        if (here) send({ t: 'here', on: true });
        if (lastPos && here) { lastSent = ''; flushPos(); }
        break;
      case 'peer': {
        const card = m.p; if (!card || typeof card.id !== 'string') return;
        if (card.id === P.id) { P.me = card; emit('peer', { card, me: true }); return; }
        const old = P.peers.get(card.id);
        P.peers.set(card.id, { card, at: old?.at || null, typing: old?.typing || false });
        emit('peer', { card, me: false, changed: !!old });
        break;
      }
      case 'left': if (P.peers.delete(String(m.id))) emit('left', { id: String(m.id) }); break;
      case 'hub':
        for (const q of m.peers || []) {
          if (q.id === P.id) { emit('moved', { id: q.id, me: true, at: q }); continue; }
          const p = P.peers.get(q.id); if (!p) continue;
          p.at = { x: q.x, y: q.y, z: q.z, yaw: q.yaw, s: q.s, e: q.e || '' }; emit('moved', { id: q.id, at: p.at });
        }
        break;
      case 'chat': {
        const line = { id: String(m.id), name: m.name, text: m.text, mid: m.mid, at: m.at, mine: m.id === P.id };
        if (!line.mine && muted.has(line.id)) return;
        const p = P.peers.get(line.id); if (p) p.typing = false;
        P.lines.push(line); if (P.lines.length > MAX_LINES) P.lines.shift();
        emit('chat', line);
        break;
      }
      case 'typing': { const p = P.peers.get(String(m.id)); if (!p || muted.has(p.card.id)) return; p.typing = !!m.on; emit('typing', { id: p.card.id, on: p.typing }); break; }
      case 'notice': P.lastNotice = { why: m.why || '', text: m.text || '' }; emit('notice', P.lastNotice); break;
      case 'online': P.online = m.n | 0; emit('online', P.online); break;
      case 'replaced': emit('replaced', {}); break;
      case 'banned': emit('banned', {}); break;
      case 'ticket-due': refreshTicket(); break;
      case 'rooms': { const r = { list: Array.isArray(m.list) ? m.list : [], max: m.max | 0 }; emit('rooms', r); for (const f of waiting.rooms.splice(0)) f(r); break; }
      case 'report-seal': { const fs = waiting.seal.get(String(m.id)) || []; waiting.seal.delete(String(m.id)); for (const f of fs) f(typeof m.seal === 'string' ? m.seal : null); break; }
      // R35: lobby voice (features.js plazaVoice; voice-relay.js createPlazaVoice listens on 'voice'). Nobody listening = dropped as before
      case 'room': case 'rtc': case 'talk': case 'voice-off': case 'vpass-due': emit('voice', m); break;
      // R46 (staffPerks): a staff member's celebration, sent by the service to everyone in the room (the same seed for all);
      // 'celebrate-wait' only to the one who asked too soon (seconds left)
      case 'celebrate': if (typeof m.id === 'string' && [m.x, m.y, m.z, m.at, m.seed].every(Number.isFinite)) emit('celebrate', { id: m.id, name: String(m.n || 'A moderator').slice(0, 32), x: m.x, y: m.y, z: m.z, at: m.at, ms: Number(m.ms) || 6000, seed: m.seed | 0, mine: m.id === P.id }); break;
      case 'celebrate-wait': emit('celebrate-wait', { s: Math.max(1, m.s | 0) }); break;
      default: break;
    }
  }

  async function refreshTicket() {
    if (!ws || P.state !== 'on') return false;
    try { const t = await getTicket(); return send({ t: 'ticket', ticket: t.ticket }); } catch (e) { emit('notice', { why: 'ticket', text: e.message }); return false; }
  }

  // positions: at most one every 100 ms; the same spot again only every 2 s (cheaper for the plaza's bill)
  function flushPos() {
    posTimer = 0;
    if (!lastPos || P.state !== 'on' || !here) return;
    const text = JSON.stringify(lastPos), now = Date.now();
    if (text === lastSent && now - lastSentAt < POS_IDLE) return;
    if (send(lastPos)) { lastSent = text; lastSentAt = now; }
  }
  function move(p) {
    const r = (v) => Math.round(Number(v) * 100) / 100;
    lastPos = { t: 'pos', x: r(p.x), y: r(p.y), z: r(p.z), yaw: r(p.yaw || 0), s: p.s || 'idle', e: p.e || '' };
    if (!posTimer) posTimer = setTimeout(flushPos, Math.max(0, POS_EVERY - (Date.now() - lastSentAt)));
  }
  const wait = (list, ms) => new Promise((ok) => { const done = (v) => { clearTimeout(t); ok(v); }; const t = setTimeout(() => { const i = list.indexOf(done); if (i >= 0) list.splice(i, 1); ok(null); }, ms); list.push(done); });

  return Object.assign(P, {
    on(kind, fn) { (listeners[kind] ||= []).push(fn); return () => { listeners[kind] = listeners[kind].filter((f) => f !== fn); }; },
    start() { if (wanted) return; wanted = true; tries = 0; open(); },
    stop() { wanted = false; clearTimeout(timer); clearTimeout(posTimer); posTimer = 0; const s = ws; ws = null; if (s) { try { s.send(JSON.stringify({ t: 'here', on: false })); } catch { /* gone */ } try { s.close(1000); } catch { /* gone */ } } P.peers.clear(); settleAll(); setState('off'); },
    get wanted() { return wanted; },
    here(on) { on = !!on; if (on === here) return; here = on; send({ t: 'here', on }); if (on && lastPos) { lastSent = ''; flushPos(); } if (!on) P.peers.clear(); },
    move,
    say(text) { text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 240); return text ? send({ t: 'chat', text, where: 'hub' }) : false; },
    typing(on) { return send({ t: 'typing', on: !!on }); },
    travel() { return send({ t: 'travel' }); },
    celebrate() { return send({ t: 'celebrate' }); },   // R46: staff only (the service checks the ticket's staff claim)
    refreshTicket,
    friends(ids) { friendIds = [...new Set((ids || []).map(String).filter((x) => /^[A-Za-z0-9_-]{1,64}$/.test(x)))].slice(0, 200); send({ t: 'friends', ids: friendIds }); },
    rooms() { if (!send({ t: 'rooms' })) return Promise.resolve(null); return wait(waiting.rooms, 4000); },
    // a chosen room, or a friend's (from the room list): a new socket into it (a full room places you elsewhere: P.asked !== P.plaza)
    join(id) {
      room = ROOM.test(String(id || '')) ? String(id) : '';
      clearTimeout(timer);
      if (ws) { const s = ws; ws = null; try { s.close(1000); } catch { /* gone */ } }
      for (const pid of [...P.peers.keys()]) { P.peers.delete(pid); emit('left', { id: pid }); }
      settleAll(); setState('off');
      wanted = true; tries = 0; open();
    },
    sealFor(id) {
      id = String(id);
      if (!send({ t: 'report', id })) return Promise.resolve(null);
      const list = waiting.seal.get(id) || []; waiting.seal.set(id, list);
      return wait(list, 4000);
    },
    mute(id) { muted.add(String(id)); saveMutes(muted); P.lines = P.lines.filter((l) => l.id !== String(id)); const p = P.peers.get(String(id)); if (p) p.typing = false; emit('muted', { id: String(id), on: true }); },
    unmute(id) { muted.delete(String(id)); saveMutes(muted); emit('muted', { id: String(id), on: false }); },
    isMuted: (id) => muted.has(String(id)),
    get socket() { return ws; },
    voiceSend: (m) => send(m),   // R35: lobby voice messages (room, vpass, vmute, talk, rtc); the service checks every one
    mutedIds: () => [...muted],  // R35: the lobby's mute list, told to the service so a muted player is never paired
  });
}
