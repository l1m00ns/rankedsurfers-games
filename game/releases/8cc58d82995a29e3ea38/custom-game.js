// custom-game.js: the Custom game (room code) on the lobby's custom routes, DOM-free like ranked.js, so a Node stand-in
// page drives the same code the menu runs. The panel (custom.js) draws it; the match itself is the menu's usual ranked.js /
// play.js flow (accept, countdown, rounds, result): a custom game is an unranked series to the lobby.
//
//   GET  /api/custom                  {room}            your room, or null (also tells the lobby you are still here)
//   POST /api/custom {wins, mode, build, client}        make a room: first to 1..10, 'normal' | 'blitz'; one per creator
//   POST /api/custom/join {code, build, client}         {room, match}: the match waits for both to accept (30 s)
//   POST /api/custom/again                              {room, match?}: rematch; it starts when both asked
//   POST /api/custom/leave                              leave the room (the creator closes it)
//   /ws {type:'custom', room|null, closed?, why?}        the room changed (lobby-socket.js passes it on by type)
// room: { code, wins, mode, role:'host'|'guest', stage:'open'|'accept'|'playing'|'over', with:{id,name}|null, seriesId,
//         matchId, again, theirAgain, expiresAt }
export const FIRST_TO = [1, 2, 3, 5, 7, 10];
export const roomCode = (v) => { const s = typeof v === 'string' ? v.replace(/\s+/g, '').toUpperCase() : ''; return /^[A-HJKMNP-Z2-9]{5}$/.test(s) ? s : ''; };
// the five calls, in api.js's style (INTEGRATE.md puts the same lines into api.js; the stand-in test uses this)
export function customCalls(call, BUILD, CLIENT) {
  return {
    customRoom: () => call('GET', '/api/custom'),
    customCreate: (wins, mode) => call('POST', '/api/custom', { wins, mode: mode === 'blitz' ? 'blitz' : 'normal', build: BUILD, client: CLIENT }),
    customJoin: (code) => call('POST', '/api/custom/join', { code: String(code || '').slice(0, 16), build: BUILD, client: CLIENT }),
    customAgain: () => call('POST', '/api/custom/again', {}),
    customLeave: () => call('POST', '/api/custom/leave', {}),
  };
}

/**
 * createCustomGame({ api, lobbySocket, ranked, store, timers })
 *   api          api.js's object with the five custom calls (customRoom, customCreate, customJoin, customAgain, customLeave)
 *   lobbySocket  lobby-socket.js: .on('custom' | 'match' | 'open')
 *   ranked       ranked.js: .take(view) hands a match view to the usual series flow
 *   store        localStorage-like (the picked first-to and speed are remembered, as in the approved menu); optional
 */
export function createCustomGame(o) {
  const { api, ranked } = o, store = o.store || null, T = o.timers || { set: (f, ms) => setTimeout(f, ms), clear: (t) => clearTimeout(t) };
  const listeners = {}, emit = (k, d) => { for (const f of listeners[k] || []) { try { f(d); } catch (e) { console.warn(e); } } };
  const C = { room: null, note: '', closed: null, pick: { wins: 3, mode: 'normal' }, busy: false };
  try { const s = JSON.parse(store?.getItem('rs-custom-pick') || '{}'); if (FIRST_TO.includes(s.wins)) C.pick.wins = s.wins; if (s.mode === 'blitz') C.pick.mode = 'blitz'; } catch { /* none */ }
  let poll = 0;
  function set(room, note) {
    const had = C.room;
    C.room = room || null; if (note !== undefined) C.note = note;
    if (had && !room) C.closed = had.code;
    // while you have a room, look at it every 4 s: the lobby applies expiry, a declined accept or the other player leaving
    // when someone looks, and an open room stays open while its creator is here
    T.clear(poll); poll = C.room && ['open', 'accept', 'over'].includes(C.room.stage) ? T.set(() => refresh().catch(() => { }), 4000) : 0;
    emit('change', C);
  }
  async function refresh() { const x = await api.customRoom(); set(x?.room || null); return C.room; }
  async function run(fn) {
    if (C.busy) return null; C.busy = true; emit('change', C);
    try { return await fn(); } catch (e) { C.note = String(e?.message || 'That did not work.').slice(0, 120); emit('change', C); return null; } finally { C.busy = false; emit('change', C); }
  }
  C.on = (k, fn) => { (listeners[k] ||= []).push(fn); return () => { listeners[k] = listeners[k].filter((f) => f !== fn); }; };
  C.refresh = () => refresh().catch(() => null);
  C.choose = (wins, mode) => {
    if (C.room) return;
    if (FIRST_TO.includes(wins)) C.pick.wins = wins;
    if (mode === 'normal' || mode === 'blitz') C.pick.mode = mode;
    try { store?.setItem('rs-custom-pick', JSON.stringify(C.pick)); } catch { /* private window */ }
    emit('change', C);
  };
  C.create = () => run(async () => { const x = await api.customCreate(C.pick.wins, C.pick.mode); C.closed = null; set(x.room, ''); return x.room; });
  C.join = (typed) => {
    const code = roomCode(typed);
    if (!code) { C.note = 'A code is 5 letters or digits.'; emit('change', C); return Promise.resolve(null); }
    return run(async () => { const x = await api.customJoin(code); set(x.room, ''); if (x.match) ranked.take(x.match); return x.room; });
  };
  C.again = () => run(async () => { const x = await api.customAgain(); set(x.room, ''); if (x.match) ranked.take(x.match); return x.room; });
  C.leave = () => { const had = C.room; set(null, ''); C.closed = null; return had ? api.customLeave().catch(() => null) : Promise.resolve(null); };
  // is this match view a custom game (the room's series)? Also true for the lobby's own word once a round runs.
  C.isCustom = (v) => !!v && (v.modeHow === 'custom' || (!!C.room && !!C.room.seriesId && (v.seriesId || v.id) === C.room.seriesId));
  o.lobbySocket?.on?.('custom', (m) => { if (m.room) set(m.room); else if (C.room && (!m.closed || m.closed === C.room.code)) set(null, m.why || ''); });
  o.lobbySocket?.on?.('open', () => { if (C.room) refresh().catch(() => { }); });
  // the lobby's views (ranked.js): a custom series that ended or was not accepted -> look at the room (rematch, reopened)
  o.ranked?.on?.('view', (v) => { if (C.isCustom(v) && ['complete', 'void', 'cancelled'].includes(v.status)) refresh().catch(() => { }); });
  return C;
}
