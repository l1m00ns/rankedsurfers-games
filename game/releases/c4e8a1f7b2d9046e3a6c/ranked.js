// ranked.js: a ranked or friendly series on the REAL lobby path, exactly as the old live page does it (read from
// base/site-files: the home script game-anticheat-899f908642ab2cee2b2d.js, game-events-31e15b3c81447e5afa23.mjs,
// task6-site-adapter-c6d8a134823c2b926d29.mjs, and the game page arena.html of release bc9c5131b11fe7a938c6).
// No DOM here: play.js draws the screens, game.js is the Storm build. Node tests drive this file with a stand-in game.
//
//   queue        POST /api/queue {build:'storm-20261117', client:'rs-20261117', mode}, GET /api/queue every 8 s while searching
//   match found  /ws {type:'match'} or the queue answer; POST /matches/:id/ready | /decline | /mode-vote {vote}
//   countdown    view.status 'running', started = +10 s; POST /matches/:id/skip (both: sooner)
//   the room     WebSocket /match-ws/:id (reconnect 3 s); from started: POST /matches/:id/claim {token}
//   the run      game 'go' {matchId, seed, round, mode, integrity6}; 'target' {matchId, target: their metres or -1}
//                game 'run-start' -> room socket {type:'run-start', matchId, token, t, z, v2}
//                game 'input'     -> room socket {type:'input', matchId, token, input:{seq,t,key,v2}}
//                game 'frame'     -> every 20th: {type:'progress', matchId, token, frame:{seq,t,m}};
//                                    batches of <=100 (split above 180 KB): {type:'telemetry', requestId, matchId, frames,
//                                    token} on the room socket, ack {type:'ack', requestId} within 4 s (1 s when urgent),
//                                    else POST /matches/:id/telemetry {frames, token}
//                game 'finish'    -> POST /matches/:id/finish {reason, token} (after the frames)
//   leaving      POST /matches/:id/forfeit {token} (the pause menu's Forfeit) and navigator.sendBeacon on pagehide (as live)
//   the end      the lobby's views: round_complete -> the next round's view; complete | void with deltas and ratings
// The token is one per tab (sessionStorage 'rs-run-token'), as live. Frames are passed on as the build makes them; the
// only changes are the live page's: an oversized i6 is dropped, a pose of 16 numbers whose 16th is not 0.5..4 is cut to
// 15, and 'away' is set on frames sent while the page was hidden.
export const BUILD = 'storm-20261117', CLIENT = 'rs-20261117';   // release: the ids from release/make.mjs (storm)
const TERMINAL = ['complete', 'void', 'cancelled'];
const uuid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));

// task6-site-adapter: the integrity6 challenge, checked the same way before it goes to the game
const HEX32 = /^[0-9a-f]{32}$/, small = (v) => typeof v === 'string' && v.length > 0 && v.length <= 128;
export function readIntegrity6Challenge(value, matchId, playerId) {
  try {
    if (!value || typeof value !== 'object' || Array.isArray(value) || value.v !== 1 || !small(matchId) || !small(playerId) || value.matchId !== matchId || value.playerId !== playerId
      || !HEX32.test(typeof value.id === 'string' ? value.id : '') || !HEX32.test(typeof value.key === 'string' ? value.key : '') || !small(value.build) || /[\r\n]/.test(value.build)) return null;
    return { v: 1, id: value.id, key: value.key, matchId, playerId, build: value.build };
  } catch { return null; }
}
export function withIntegrity6Go(payload, challenge, matchId, playerId) {
  const next = { ...payload }; delete next.integrity6;
  if (next.matchId !== matchId) return next;
  const safe = readIntegrity6Challenge(challenge, matchId, playerId); if (safe) next.integrity6 = safe;
  return next;
}
export function normalizeIntegrity6Frame(event) {
  if (!event || event.type !== 'frame' || !Object.prototype.hasOwnProperty.call(event, 'i6')) return event;
  if (typeof event.i6 === 'string' && event.i6.length <= 1024 && new TextEncoder().encode(event.i6).byteLength <= 1024) return event;
  const copy = { ...event }; delete copy.i6; return copy;
}
export function splitFrames(f, max = 18e4) {
  let parts = [f];
  for (let k = 0; k < 7; k++) { let again = false; parts = parts.flatMap((p) => { if (p.length > 1 && JSON.stringify(p).length > max) { again = true; const h = Math.ceil(p.length / 2); return [p.slice(0, h), p.slice(h)]; } return [p]; }); if (!again) break; }
  return parts;
}
// 19 Nov (R38): sessionStorage is read INSIDE the try. As a default parameter it was read outside it, so a browser that
// refuses storage (it throws) stopped play.js at createRanked and no match could start at all.
export function runToken(store) {
  try { const s = store === undefined ? globalThis.sessionStorage : store; let t = s.getItem('rs-run-token'); if (!/^[a-f0-9-]{36}$/.test(t || '')) { t = uuid(); s.setItem('rs-run-token', t); } return t; } catch { return uuid(); }
}

/**
 * createRanked({ api, lobbySocket, game, me, WebSocket, wsUrl, hidden, beacon, log })
 *   api          createApi() (api.js): .call(method, path, body)
 *   lobbySocket  createLobbySocket() (lobby-socket.js): .on('match'), .socket() for telemetry as live (optional)
 *   game         { go(cmd), target(matchId, metres), leave(), listen(fn) }: the Storm build (game.js), or a stand-in
 *   me           () => your player id
 */
export function createRanked(o) {
  const { api, game } = o;
  const W = o.WebSocket || globalThis.WebSocket;
  const getWsTicket = o.wsTicket || null;
  const wsUrl = o.wsUrl || ((p) => typeof globalThis.RS_WS_URL === 'function'
    ? globalThis.RS_WS_URL(p)
    : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + p);
  const hidden = o.hidden || (() => typeof document !== 'undefined' && document.hidden);
  const log = o.log || (() => {});
  const listeners = {};
  const emit = (k, d) => { for (const fn of listeners[k] || []) { try { fn(d); } catch (e) { console.warn(e); } } };
  const R = { view: null, queued: null, token: o.token || runToken(), offset: 0, sent: [], stats: { telemetry: 0, telemetryHttp: 0, frames: 0, progress: 0, inputs: 0, starts: 0, finishes: 0, claims: 0 } };
  const me = () => o.me();
  const now = () => Date.now() + R.offset;
  const post = (p, b = {}) => api.call('POST', '/api' + p, b);

  // 19 Nov (R38; player: "on my phone and chromebook ... the rest of the rounds keeps saying the game is already open in
  // another tab when its not"). Every open page of an account gets the lobby's match views, and each one started the
  // rounds by itself: a page left open and idle (the PC at home, a second tab) claimed each round first, and the page the
  // player was using was refused ("This run is already open in another tab"). A page now stays out of a series only when
  // it SAW the acceptance happen elsewhere: it had the match-found view without you in `ready`, then you were ready (or it
  // was running) although nobody pressed Accept on this page. Every other way in is as before (accepted here, a reload in
  // the middle, a challenge or a custom game that arrives already accepted).
  const series = new Map();   // series id -> 'open' (seen, you not ready yet) | 'here' | 'elsewhere'
  let acceptedHere = '';
  const sidOf = (v) => v.seriesId || v.id;
  function owner(v) {
    const sid = sidOf(v), k = series.get(sid), ready = (v.ready || []).includes(me());
    if (k === 'here' || k === 'elsewhere') return k;
    if (acceptedHere === sid) { series.set(sid, 'here'); return 'here'; }
    if (v.status === 'ready' && !ready) { series.set(sid, 'open'); return 'open'; }
    if (k === 'open') { series.set(sid, 'elsewhere'); keepAlive(false); log('series accepted on another page', sid.slice(0, 8)); return 'elsewhere'; }
    series.set(sid, 'here'); return 'here';
  }
  R.elsewhere = (v) => !!v && series.get(sidOf(v)) === 'elsewhere';

  // ---- the upload queue (the live page's Qn): one at a time, in order; a refusal (4xx but 429) stops it for this run
  const Q = { items: [], failed: null, running: false, epoch: 0 };
  function enqueue(pathName, body) {
    if (Q.failed) return Promise.reject(Q.failed);
    if (Q.items.length >= 300) { Q.failed = Object.assign(Error('The connection has been unavailable too long to save this run.'), { status: 413 }); return Promise.reject(Q.failed); }
    if (pathName.endsWith('/finish')) for (const it of Q.items) if (it.path.endsWith('/telemetry')) { it.urgent = true; it.expedite?.(); }
    const p = new Promise((resolve, reject) => Q.items.push({ path: pathName, body: { ...body, token: R.token }, resolve, reject }));
    p.catch(() => {}); if (!Q.running) drain(Q.epoch); return p;
  }
  async function drain(epoch) {
    Q.running = true; let retries = 0;
    while (epoch === Q.epoch && Q.items.length) {
      const it = Q.items[0];
      try { const r = await upload(it); if (epoch !== Q.epoch) break; Q.items.shift(); if (it.path.endsWith('/telemetry') && room?.contact && it.path.split('/')[2]===room.id) room.contact.ackAt=Date.now(); it.resolve(r); retries = 0; }
      catch (e) {
        if (epoch !== Q.epoch) break;
        if (e.status && e.status < 500 && e.status !== 429) { Q.failed = e; for (const x of Q.items.splice(0)) x.reject(e); emit('upload-error', e); log('upload stopped', e.status, e.message); refusedRun(); break; }
        emit('upload-retry', e); await new Promise((r) => setTimeout(r, Math.min(6000, 1000 * 2 ** Math.min(retries++, 3))));
      }
    }
    if (epoch === Q.epoch) Q.running = false;
  }
  function resetQueue() { Q.epoch++; Q.running = false; Q.failed = null; for (const x of Q.items.splice(0)) x.reject(Error('reset')); }
  async function upload(it) {
    const mid = it.path.split('/')[2];
    if (it.path.endsWith('/telemetry')) {
      const s = socketFor(mid);
      if (s) { try { const r = await socketTelemetry(s, mid, it.body.frames, it.body.token, it); R.stats.telemetry++; return r; } catch (e) { if (e.status && e.status < 500 && e.status !== 429) throw e; } }
      R.stats.telemetryHttp++;
    }
    for (let attempt = 0; ; attempt++) {
      try { return await post(it.path, it.body); }
      catch (e) { if (attempt >= 4 || e.status && e.status < 500 && e.status !== 429) throw e; await new Promise((r) => setTimeout(r, Math.min(6000, 1000 * 2 ** attempt))); }
    }
  }
  function socketTelemetry(socket, matchId, frames, token, it) {
    return new Promise((resolve, reject) => {
      const requestId = uuid(), started = Date.now(); let timer, settled = false;
      const clean = () => { clearTimeout(timer); socket.removeEventListener('message', message); socket.removeEventListener('close', closed); it.expedite = null; };
      const fail = (e) => { if (settled) return; settled = true; clean(); reject(e); };
      const closed = () => fail(Error('Socket closed'));
      const message = (ev) => { let v; try { v = JSON.parse(ev.data); } catch { return; } if (v.type !== 'ack' || v.requestId !== requestId || settled) return;
        if (v.error) return fail(Object.assign(Error(v.error), { status: v.status })); settled = true; clean(); resolve(v.result); };
      const arm = () => { if (settled) return; clearTimeout(timer); const t = it.urgent ? 1000 : 4000; timer = setTimeout(() => fail(Error('Socket acknowledgment timed out')), Math.max(0, t - (Date.now() - started))); };
      it.expedite = arm; arm(); socket.addEventListener('message', message); socket.addEventListener('close', closed);
      try { socket.send(JSON.stringify({ type: 'telemetry', requestId, matchId, frames, token })); } catch (e) { fail(e); }
    });
  }

  // ---- the room socket (/match-ws/<round id>), one per running round, reopened 3 s after a drop
  let room = null;   // { id, ws, alive, timer }

  // Follow the room until its owner acknowledges telemetry and the lobby confirms this round is current.
  // A new socket alone is not a receipt. Keep the existing ordered upload queue so HTTP can finish a batch.
  // The rooms take a run's delayed frames as long as the round runs (telemetry has no age limit) and score a silent runner
  // as disconnected only 45 s after his last accepted upload (20 s once they saw his socket close; rooms rsAbsentMs), at
  // their next alarm (at most 10 s later). The page cannot tell which of the two applies, so it stops the game for silence
  // only after 56 s without an acknowledged upload (45 + 10 + 1 s margin). A result the room sends, or a refused upload,
  // still stops it at once.
  const CONTACT_STOP_MS = 56000;
  function endContact(r) {
    if (!r?.contact) return;
    clearTimeout(r.contact.timer); r.contact.request?.abort(); r.contact = null;
    emit('connection', { id:r.id, state:'clear' });
  }
  function checkContact(r) {
    const c=r?.contact;
    if (!c || !r.alive || room !== r || R.view?.id !== r.id) return;
    if (!c.pending) {
      c.pending=true;
      const request=c.request=new AbortController(), timer=setTimeout(()=>request.abort(),5000);
      Promise.resolve().then(()=>api.call('GET','/api/matches/'+r.id,undefined,{quiet:true,signal:request.signal})).then(view=>{
        if (room!==r || r.contact!==c || R.view?.id!==r.id || !view || sidOf(view)!==sidOf(R.view)) return;
        if (view.id!==r.id && start?.id===r.id && start.sent && !start.finished) game.leave();
        take(view);
        if (room!==r || r.contact!==c) return;
        if (view.id===r.id && view.status==='running' && !view.results?.[me()]) c.viewAt=Date.now();
        else endContact(r);
      }).catch(()=>{}).finally(()=>{clearTimeout(timer); c.pending=false; c.request=null;});
    }
    if (!r.contact || room!==r) return;
    const playing=start?.id===r.id && start.sent && !start.finished && start.frames>0;
    if (!playing) c.at=Date.now();   // nothing can run unseen before the game's first frame: a slow load is not a dead run
    if (playing && !c.stopped) flush();   // feed the acknowledgement clock on every check through whatever path still works
    if (!c.stopped && playing && Date.now()-Math.max(c.ackAt,c.at)>CONTACT_STOP_MS) {
      flush(); c.stopped=true; start.contactStopped=true; clearTimeout(start.timer); game.leave();
      emit('connection',{id:r.id,state:'stopped'});
    }
    if (!c.stopped && r.ws?.readyState===1 && c.viewAt && (c.ackAt || !playing)) { endContact(r); return; }
    clearTimeout(c.timer); c.timer=setTimeout(()=>checkContact(r),c.stopped ? 5000 : 2000);
  }
  function lostContact(r) {
    if (!r.alive || room!==r || R.view?.id!==r.id || R.view.results?.[me()]) return;
    if (!r.contact) {
      r.contact={at:Date.now(),ackAt:0,viewAt:0,pending:false,stopped:false,timer:0};
      emit('connection',{id:r.id,state:'checking'}); flush();
    }
    checkContact(r);
  }
  // A refused upload (4xx) ends what can be saved of this run: stop the game as for an unseen run and follow the room until
  // its result, which the page then shows (the distance the room recorded). A finished run is left alone.
  function refusedRun() {
    const r=room;
    if (!r?.alive || !start || start.id!==r.id || !start.sent || start.finished || !start.frames || start.contactStopped) return;
    if (R.view?.id!==r.id || R.view.results?.[me()]) return;
    if (!r.contact) r.contact={at:Date.now(),ackAt:0,viewAt:0,pending:false,stopped:false,timer:0};
    r.contact.stopped=true; start.contactStopped=true; clearTimeout(start.timer); game.leave();
    emit('connection',{id:r.id,state:'stopped'}); checkContact(r);
  }
  R.recheckConnection = () => { if (room?.contact) checkContact(room); };

  function openRoom(v) {
    if (room && room.id === v.id) return;
    closeRoom();
    const r = room = { id: v.id, ws: null, alive: true, timer: 0 };
    const open = async () => {
      if (!r.alive) return;
      let ticket = '';
      if (getWsTicket) {
        try { const t = await getWsTicket(); ticket = typeof t === 'string' ? t : (t && t.ticket) || ''; }
        catch (e) { if (r.alive) r.timer = setTimeout(open, 3000); return; }
        if (!r.alive) return;
      }
      const socketUrl = wsUrl(v.matchSocket);
      const target = ticket ? socketUrl + (socketUrl.includes('?') ? '&' : '?') + 'ticket=' + encodeURIComponent(ticket) : socketUrl;
      let ws; try { ws = new W(target, ...(o.wsArgs ? o.wsArgs() : [])); } catch (e) { r.timer = setTimeout(open, 3000); return; }
      ws.matchId = v.id; r.ws = ws;
      ws.addEventListener('message', (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type !== 'ack') emit('room', m); });
      ws.addEventListener('close', () => { if (r.ws === ws) r.ws = null; if (r.alive) { lostContact(r); r.timer = setTimeout(open, 3000); } });
      ws.addEventListener('open', () => { if (r.contact) checkContact(r); if (start && start.id === v.id && start.runStart) sendSocket(start.runStart); });
    };
    open();
  }
  function closeRoom() { const r = room; room = null; if (!r) return; r.alive = false; endContact(r); clearTimeout(r.timer); try { r.ws?.close(); } catch {} }
  function socketFor(mid) { const ws = room && room.id === mid ? room.ws : null; if (ws && ws.readyState === 1) return ws; const l = o.lobbySocket?.socket?.(); return l && l.readyState === 1 ? l : null; }
  function sendSocket(msg) { const s = socketFor(msg.matchId); if (!s) return false; try { s.send(JSON.stringify(msg)); return true; } catch { return false; } }

  // ---- one round: claim at the start, then 'go' to the game; frames from the game go to the room
  let start = null;   // { id, claimed, sent, frames, challenge, timer, runStart, flushTag, finished, wasHidden }
  let frames = [];
  function flush() {
    const mid = start?.id; if (!mid || !frames.length) return;
    const batch = frames.splice(0, 100);
    for (const p of splitFrames(batch)) enqueue('/matches/' + mid + '/telemetry', { frames: p }).catch(() => {});
  }
  function beginRound(v) {
    const mine = me();
    if (start && start.id === v.id) return;
    clearTimeout(start?.timer);
    const s = start = { id: v.id, claimed: false, sent: false, frames: 0, challenge: readIntegrity6Challenge(v.integrity6, v.id, mine), timer: 0, tries: 0, recoveries: 0, finished: false };
    const alive = () => !s.contactStopped && start === s && R.view?.id === s.id && R.view.status === 'running' && !R.view.results?.[mine];
    const go = () => {
      if (!alive() || s.frames > 0) return;
      s.sent = true; resetQueue(); frames = [];
      const cmd = withIntegrity6Go({ matchId: s.id, seed: R.view.seed, round: R.view.roundNumber || 1, mode: R.view.blitz ? 'blitz' : 'ranked' }, s.challenge, s.id, mine);
      game.go(cmd); log('go', cmd.matchId, cmd.round, cmd.mode, !!cmd.integrity6);
      emit('round-start', R.view);
      clearTimeout(s.timer); s.timer = setTimeout(watch, 3500);
    };
    const watch = () => {   // the live page's recovery: the game did not start the run -> ask again (at most 12 times)
      if (!alive() || s.frames > 0) return;
      if (hidden()) { s.timer = setTimeout(watch, 1000); return; }
      if (s.recoveries >= 12) return;
      s.recoveries++; emit('recovering', s.recoveries);
      if (s.recoveries >= 2) { game.leave(); clearTimeout(s.timer); s.timer = setTimeout(go, 750); return; }
      go();
    };
    const attempt = async () => {
      s.waiting = false;
      if (!alive()) return;
      if (!s.claimed) {
        try {
          const x = await enqueueClaim(s.id); R.stats.claims++;
          if (!alive()) return;
          take(x);
          if (x.status !== 'running' || x.results?.[mine]) { game.leave(); return; }
          s.challenge = readIntegrity6Challenge(x.integrity6, s.id, mine) || s.challenge; s.claimed = true;
        } catch (e) {
          if (!alive()) return;
          const fatal = e.status === 409 && /another tab|does not own/i.test(e.message || '');
          emit('notice', 'Could not start this run: ' + e.message + (fatal ? '' : ' Retrying…'));
          if (!fatal && ++s.tries < 8) s.timer = setTimeout(attempt, Math.min(4000, 500 * 2 ** s.tries));
          return;
        }
      }
      go();
    };
    // 19 Nov 2026: both players pressed Skip -> the lobby / rooms move the start EARLIER; the wait follows it (as the old
    // page did). Only while still waiting for the start (nothing claimed or sent yet) and only to an earlier time.
    s.at = v.started || 0; s.waiting = true;
    s.earlier = (at) => {
      if (start !== s || !s.waiting || !(Number.isFinite(at) && at > 0 && at < s.at)) return;
      s.at = at; clearTimeout(s.timer); s.timer = setTimeout(attempt, Math.max(0, at - now()));
    };
    s.timer = setTimeout(attempt, Math.max(0, s.at - now()));
  }
  async function enqueueClaim(mid) {   // claim goes straight out (live: zt(), with retries on 5xx/429), not through the queue
    for (let attempt = 0; ; attempt++) {
      try { return await post('/matches/' + mid + '/claim', { token: R.token }); }
      catch (e) { if (attempt >= 4 || e.status && e.status < 500 && e.status !== 429) throw e; await new Promise((r) => setTimeout(r, Math.min(6000, 1000 * 2 ** attempt))); }
    }
  }
  // what the build says during a run (game.js passes the build's own events here)
  game.listen((ev) => {
    if (!ev || !start || start.contactStopped || !R.view) return;
    const L = normalizeIntegrity6Frame(ev);
    if (L.type === 'frame') {
      if (L.matchId !== start.id) return;
      if (start.wasHidden || hidden()) L.away = true; start.wasHidden = hidden();
      if (Array.isArray(L.pose) && L.pose.length > 15 && !(L.pose[15] >= 0.5 && L.pose[15] <= 4)) L.pose = L.pose.slice(0, 15);
      start.frames++; R.stats.frames++; frames.push(L);
      if (L.seq % 20 === 0 && sendSocket({ type: 'progress', matchId: start.id, token: R.token, frame: o.rivalPose?.() ? { seq: L.seq, t: L.t, m: L.m, lane: L.lane, y: L.y } : { seq: L.seq, t: L.t, m: L.m } })) R.stats.progress++;
      const rsTag = L.rs ? start.id + '|' + L.rs : '';
      if (frames.length >= 100 || start.flushNext || (rsTag && start.flushTag !== rsTag)) { start.flushNext = false; if (rsTag) start.flushTag = rsTag; flush(); }
      emit('frame', L);
    } else if (L.type === 'run-start' || L.type === 'input') {
      if (L.type === 'run-start') { start.runStart = { type: 'run-start', matchId: start.id, token: R.token, t: L.t, z: L.z, ...(L.v2 ? { v2: L.v2 } : {}) }; R.stats.starts++; }
      let sent = false;
      if (start.runStart) sent = sendSocket(start.runStart);
      if (L.type === 'input') { sent = sendSocket({ type: 'input', matchId: start.id, token: R.token, input: { seq: L.seq, t: L.t, key: L.key, ...(L.v2 ? { v2: L.v2 } : {}) } }) && sent; R.stats.inputs++; }
      if (!sent) start.flushNext = true;
    } else if (L.type === 'finish') {
      if (start.finished) return; start.finished = true;
      scheduleCheck(R.view, 5000);
      flush(); R.stats.finishes++;
      const mid = start.id;
      enqueue('/matches/' + mid + '/finish', { reason: L.reason }).then((x) => { take(x); emit('finished', { matchId: mid, view: x }); }).catch((e) => emit('notice', 'Your run could not be saved: ' + e.message));
    }
  });

  // ---- every view of the lobby goes through here
  const begun = new Set();   // series ids that have had a running round on this page
  const closedRounds = new Set();
  let checkTimer = 0, checkId = '', reading = '', opponentStarted = '';
  const stopCheck = () => { clearTimeout(checkTimer); checkTimer = 0; checkId = ''; };
  function scheduleCheck(v, delay) {
    if (checkTimer && checkId === v.id) return;
    stopCheck(); checkId = v.id;
    checkTimer = setTimeout(() => { checkTimer = 0; reconcile(v.id); }, Math.max(0, delay));
  }
  async function reconcile(id) {
    const pending = () => R.view?.id === id && ['ready', 'running'].includes(R.view.status);
    if (!id || reading === id || !pending()) return;
    reading = id;
    try {
      const view = await api.call('GET', '/api/matches/' + id);
      if (pending()) take(view);
    } catch { /* Retry after a dropped connection. The server decides the outcome. */ }
    finally {
      if (reading === id) reading = '';
      if (pending() && (R.view.status === 'ready' || opponentStarted !== id || start?.finished || R.view.results?.[me()])) {
        const left = (R.view.status === 'ready' ? R.view.ready_deadline : R.view.load_deadline || 0) - now();
        scheduleCheck(R.view, left > 0 ? left + 100 : left > -11000 ? 2000 : 15000);
      }
    }
  }
  o.lobbySocket?.on?.('open', () => reconcile(R.view?.id));
  function opponentEvent(m) {
    if (m?.type === 'score' && m.matchId === R.view?.id && m.playerId !== me() && m.meters > 0) opponentStarted = m.matchId;
  }
  o.lobbySocket?.on?.('score', opponentEvent);
  (listeners.room ||= []).push(opponentEvent);
  function take(v) {
    if (!v || typeof v !== 'object' || !v.id) return;
    if (closedRounds.has(v.id)) return;
    if (Number.isFinite(v.serverNow)) R.offset = v.serverNow - Date.now();
    const old = R.view;
    if (old && old.id === v.id && old.status !== v.status && TERMINAL.includes(old.status) && !TERMINAL.includes(v.status)) return;   // an old answer after the end
    // 19 Nov (owner: "sometimes the accept screen shows while you're actually in the round"): a match-found view that
    // arrives AFTER the series started is a late answer (the accept's own answer, or a queue poll, overtaken by the
    // socket's 'running' view on a slow connection). A series never goes back to 'ready': drop it.
    { const sid = v.seriesId || v.id;
      if (v.status === 'ready' && begun.has(sid)) { log('late match-found view dropped', String(v.id).slice(0, 8)); return; }
      if (v.status === 'running') { if (begun.size > 50) begun.clear(); begun.add(sid); } }
    R.view = v;
    if (TERMINAL.includes(v.status)) {
      stopCheck();
      closedRounds.add(v.id);
      if (closedRounds.size > 64) closedRounds.delete(closedRounds.values().next().value);
    } else if (v.status === 'ready' && (old?.id !== v.id || old?.status !== 'ready')) {
      scheduleCheck(v, Math.max(1000, (v.ready_deadline || now() + 30000) - now() + 100));
    } else if (v.status === 'running' && (old?.id !== v.id || old?.status !== 'running')) {
      stopCheck();
      scheduleCheck(v, Math.max(1000, (v.load_deadline || now() + 60000) - now() + 100));
    }
    const mine = me();
    const away = ['ready', 'running'].includes(v.status) && owner(v) === 'elsewhere';   // R38: played on another page
    if (v.status === 'running' && away) closeRoom();
    else if (v.status === 'running') {
      if (v.matchSocket) openRoom(v);
      if (!v.results?.[mine] && (!start || start.id !== v.id)) beginRound(v);
      else if (start && start.id === v.id) start.earlier?.(v.started);
      // the other runner crashed at this distance: the game ends your run as you pass it ("Passed")
      const opp = (v.players || []).find((p) => p.id !== mine);
      if (start && start.id === v.id) game.target(v.id, v.results?.[opp?.id]?.meters ?? -1);
    } else if (v.status !== 'ready') closeRoom();
    if (start && start.id === v.id && (TERMINAL.includes(v.status) || v.results?.[mine])) {
      if (!start.contactStopped && !start.finished) { clearTimeout(start.timer); start.contactStopped=true; game.leave(); }
      if (room?.id===v.id) endContact(room);
    }
    if (old?.id !== v.id || old?.status !== v.status) log('view', v.id.slice(0, 8), v.status, 'round', v.roundNumber, JSON.stringify(v.roundWins || {}));
    emit('view', v);
  }
  o.lobbySocket?.on?.('match', (m) => { if (m.match) take(m.match); });

  // ---- what the menu asks
  let keep = 0;
  function keepAlive(on) {
    clearInterval(keep); keep = 0;
    if (on) keep = setInterval(async () => { try { const q = await api.call('GET', '/api/queue'); R.queued = q; emit('queue', q); if (q.match) take(q.match); else if (!q.queued) keepAlive(false); } catch (e) { /* told by api.js */ } }, 8000);
  }
  R.on = (k, fn) => { (listeners[k] ||= []).push(fn); return () => { listeners[k] = listeners[k].filter((f) => f !== fn); }; };
  R.queue = async (mode = 'normal') => {
    const q = await api.call('POST', '/api/queue', { build: BUILD, client: CLIENT, mode: ['normal', 'blitz', 'any', 'coins'].includes(mode) ? mode : 'normal' });
    R.queued = q; keepAlive(!!q.queued); emit('queue', q); if (q.match) take(q.match); return q;
  };
  R.cancel = async () => { keepAlive(false); try { await api.call('DELETE', '/api/queue'); } finally { R.queued = null; emit('queue', { queued: false }); } };
  R.status = async () => { const q = await api.call('GET', '/api/queue'); R.queued = q; if (q.match) take(q.match); return q; };
  R.accept = async () => { const v = R.view; if (!v) return; acceptedHere = sidOf(v); take(await post('/matches/' + v.id + '/ready')); keepAlive(false); };
  R.decline = async () => { const v = R.view; if (!v) return; await post('/matches/' + v.id + '/decline'); keepAlive(false); R.view = null; };
  R.vote = async (vote) => { const v = R.view; if (!v) return; take(await post('/matches/' + v.id + '/mode-vote', { vote: vote === 'blitz' ? 'blitz' : 'normal' })); };
  R.skip = async () => { const v = R.view; if (!v) return; take(await post('/matches/' + v.id + '/skip', {})); };
  R.chat = (text) => { const v = R.view; if (!v) return Promise.resolve(null); return post('/matches/' + v.id + '/chat', { text: String(text).slice(0, 240), id: uuid() }); };
  R.forfeit = async () => {   // the pause menu's Forfeit: the same call as the live page's pagehide beacon
    const v = R.view; if (!v || v.status !== 'running') return null;
    game.leave();
    try { const x = await post('/matches/' + v.id + '/forfeit', { token: R.token }); take(x); return x; } catch (e) { emit('notice', e.message); return null; }
  };
  R.match = async (id) => { const x = await api.call('GET', '/api/matches/' + id); take(x); return x; };
  R.take = take;
  R.done = () => { stopCheck(); clearTimeout(start?.timer); start = null; frames = []; closeRoom(); R.view = null; };
  // pagehide, as live: a running round you have not finished and that started is forfeited with a beacon
  R.beaconForfeit = () => {
    const v = R.view, mine = me();
    if (!v || v.status !== 'running' || v.results?.[mine] || !start || start.id !== v.id || !start.frames) return false;
    return (o.beacon || ((u, b) => navigator.sendBeacon(u, b)))('/api/matches/' + v.id + '/forfeit', typeof Blob !== 'undefined' ? new Blob([JSON.stringify({ token: R.token })], { type: 'application/json' }) : JSON.stringify({ token: R.token }));
  };
  return R;
}
