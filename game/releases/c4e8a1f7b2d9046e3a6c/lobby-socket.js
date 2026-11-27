// lobby-socket.js: the lobby's live line (GET /ws, same origin, the session cookie). It only tells the menu that
// something changed; the menu then asks api.js again. Messages the lobby sends:
//   connected · match {match: view} · match-chat {matchId, message} · notification {notification} · social ·
//   profile-changed · rating-correction · account-deleted
// Reconnects by itself (1 s, 2 s, 4 s ... at most 15 s), except when the lobby closed it because the same account
// opened it in another tab (4000) or the session ended (1008): then it says so and waits for start() again.
// Works in a browser and in Node (the tests pass a WebSocket with the cookie and Origin headers).
// `ticket` (optional) returns a fresh, short-lived ticket for a socket on
// another origin: the page asks its same-origin /api/ws-ticket and puts the
// result in the socket URL. Without it the session cookie authenticates.
export function createLobbySocket(options = {}) {
  const defaultUrl = () => typeof globalThis.RS_WS_URL === 'function'
    ? globalThis.RS_WS_URL('/ws')
    : (typeof location !== 'undefined' ? (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host : '') + '/ws';
  const url = options.url || defaultUrl();
  const W = options.WebSocket || globalThis.WebSocket;
  const getTicket = options.ticket || null;
  const makeArgs = options.wsArgs || (() => []);            // Node: () => [{ headers: { cookie, origin } }]
  const listeners = {};
  let ws = null, wanted = false, tries = 0, timer = 0, state = 'off', lastClose = null, opening = false;

  function emit(kind, data) { for (const fn of listeners[kind] || []) { try { fn(data); } catch (e) { console.warn(e); } } for (const fn of listeners['*'] || []) { try { fn(kind, data); } catch (e) { console.warn(e); } } }

  async function open() {
    clearTimeout(timer);
    if (!wanted || opening) return;
    opening = true;
    state = 'connecting';
    let ticket = '';
    if (getTicket) {
      try {
        const t = await getTicket();
        ticket = typeof t === 'string' ? t : (t && t.ticket) || '';
      } catch (e) { opening = false; if (wanted) later(); return; }
      if (!wanted) { opening = false; return; }
    }
    const target = ticket ? url + (url.includes('?') ? '&' : '?') + 'ticket=' + encodeURIComponent(ticket) : url;
    let sock;
    try { sock = new W(target, ...makeArgs()); } catch (e) { opening = false; return later(); }
    opening = false;
    ws = sock;
    sock.onopen = () => { if (ws !== sock) return; tries = 0; state = 'on'; emit('open'); };
    sock.onmessage = (ev) => {
      if (ws !== sock) return;
      let msg; try { msg = JSON.parse(String(ev.data)); } catch { return; }
      if (!msg || typeof msg.type !== 'string') return;
      emit(msg.type, msg);
    };
    sock.onerror = () => {};
    sock.onclose = (ev) => {
      if (ws !== sock) return;
      ws = null; state = 'off'; lastClose = { code: ev.code, reason: ev.reason || '' };
      emit('close', lastClose);
      if (ev.code === 4000 || ev.code === 1008) { wanted = false; emit(ev.code === 4000 ? 'elsewhere' : 'expired', lastClose); return; }
      later();
    };
  }
  function later() {
    if (!wanted) return;
    const wait = Math.min(15000, 1000 * Math.pow(2, Math.min(4, tries++)));
    timer = setTimeout(open, wait);
  }

  return {
    on(kind, fn) { (listeners[kind] ||= []).push(fn); return () => { listeners[kind] = listeners[kind].filter((f) => f !== fn); }; },
    start() { if (wanted && ws) return; wanted = true; tries = 0; open(); },
    stop() { wanted = false; clearTimeout(timer); const s = ws; ws = null; state = 'off'; if (s) { try { s.close(1000); } catch { /* gone */ } } },
    socket() { return ws; },   // the open line itself: the live page sends a run's telemetry here when the room socket is down
    get state() { return state; },
    get lastClose() { return lastClose; },
  };
}
