// api.js: every call the menu makes to the lobby, in one place. No screen calls fetch by itself.
//
// Same origin, the session cookie (HttpOnly, the page never sees it), the release header on every call, and the shop
// header on shop calls. One place for errors: each failed call throws an ApiError with the lobby's own text, and also
// tells the listeners (api.on):
//   'auth'    401 on anything but sign-in / sign-up        -> the menu shows the sign-in page
//   'update'  409 UPDATE_REQUIRED (this page is too old)   -> the menu says "reload"
//   'busy'    429 (too many requests, a queue cooldown)    -> the lobby's text
//   'down'    503 (season starting, capacity, lobby away)  -> the lobby's text
// Works in a browser (the default `api`) and in Node (createApi with a fetch that keeps cookies, for the tests).
// Routes marked (own-game lobby only) exist only in work/claude/own-game-1116/lobby/release1.part.mjs: their screens are
// behind a switch in features.js, off by default (MENU.md, "needs the lobby additions").
// storm-release-1117: the PINNED LIVE lobby (7c9da7bb), the values the old live page sends (game-anticheat-899f9086...js)
export const RELEASE = 'site-storm-20261117';   // X-Ranked-Release: the lobby refuses queue and challenges without it
export const BUILD = 'storm-20261117';            // the game version the lobby pairs on (GAME_VERSION)
export const CLIENT = 'rs-20261117';          // the page id POST /api/queue checks (RS_CLIENT_ID)
export const SHOP_ROTATION = 'capes-20261113';  // the lobby's catalogue mark; a newer one is picked up by shopConfig()

export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code || null; }
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const enc = (id) => { if (!ID.test(String(id))) throw new ApiError('Bad id', 400); return String(id); };
const uuid = () => (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16));

/**
 * createApi({ base, fetch, headers })
 *   base     '' in a page (same origin); 'http://127.0.0.1:port' in Node
 *   fetch    the fetch to use (Node tests pass one that keeps a cookie jar and sends Origin)
 *   headers  extra headers on every call (Node tests: none needed beyond what their fetch adds)
 */
export function createApi(options = {}) {
  const base = options.base !== undefined ? options.base : String(globalThis.RS_API_BASE || '').replace(/\/+$/, '');
  const doFetch = options.fetch || ((...a) => globalThis.fetch(...a));
  const extra = options.headers || {};
  const listeners = {};
  let shopRotation = SHOP_ROTATION;
  // A dead or sleeping backend must never freeze the page: every request gives up.
  const timeoutMs = Number(options.timeoutMs ?? globalThis.RS_API_TIMEOUT_MS ?? 10000);

  function emit(kind, err) { for (const fn of listeners[kind] || []) { try { fn(err); } catch (e) { console.warn(e); } } }

  async function call(method, path, body, { shop = false, quiet = false, signal } = {}) {
    const headers = { 'X-Ranked-Release': RELEASE, ...extra };
    if (shop) headers['X-Ranked-Shop'] = shopRotation;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let r, timer = 0, limit = null;
    try {
      limit = new AbortController();
      timer = setTimeout(() => limit.abort(), timeoutMs);
      const merged = signal && typeof AbortSignal !== 'undefined' && AbortSignal.any
        ? AbortSignal.any([signal, limit.signal]) : limit.signal;
      r = await doFetch(base + path, { method, signal: merged, credentials: base ? 'include' : 'same-origin', cache: 'no-store', headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
      const timedOut = !!limit && limit.signal.aborted;
      const err = new ApiError(timedOut ? 'The server is not responding. Try again in a moment.' : 'No connection. Check your internet and try again.', 0);
      if (!quiet) emit('down', err);
      throw err;
    } finally {
      clearTimeout(timer);
    }
    let data = null;
    const text = await r.text();
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (r.ok) return data;
    const message = (data && typeof data.error === 'string' && data.error) || (r.status === 404 ? 'Not found' : 'Something went wrong. Try again.');
    const err = new ApiError(message, r.status, data && data.code);
    err.data = data;   // R34: the lobby's whole answer (the paid unban offer rides on the sign-in refusal)
    const auth = path.startsWith('/api/auth/');
    if (r.status === 401 && !auth) emit('auth', err);
    else if (r.status === 409 && err.code === 'UPDATE_REQUIRED') emit('update', err);
    else if (r.status === 429 && !quiet) emit('busy', err);
    else if (r.status === 503 && !quiet) emit('down', err);
    throw err;
  }
  const get = (p, o) => call('GET', p, undefined, o), post = (p, b = {}, o) => call('POST', p, b, o), del = (p, o) => call('DELETE', p, undefined, o);

  return {
    on(kind, fn) { (listeners[kind] ||= []).push(fn); return () => { listeners[kind] = listeners[kind].filter((f) => f !== fn); }; },
    call,

    // ---- the lobby's settings and public numbers
    config: () => get('/api/config'),                  // {version, ranks:[{name,min,max,top?}], placements, season, turnstileSiteKey, ...}
    online: () => get('/api/online', { quiet: true }), // {players, updatedAt}
    season: () => get('/api/season', { quiet: true }), // {id, name, started, endsAt, serverNow, starting}

    // ---- accounts
    register: (name, password, turnstileToken) => post('/api/auth/register', turnstileToken ? { name, password, turnstileToken } : { name, password }),
    login: (name, password) => post('/api/auth/login', { name, password }),
    logout: () => post('/api/auth/logout', {}),
    me: () => get('/api/me'),
    wsTicket: () => get('/api/ws-ticket', { quiet: true }),   // 60 s ticket for the direct Render socket
    profile: () => get('/api/profile'),
    changePassword: (password) => post('/api/account/password', { password }),
    deleteAccount: (password, confirmation) => post('/api/account/delete', { password, confirmation }),

    // ---- people
    playerProfile: (id) => get('/api/players/' + enc(id) + '/profile'),
    playerLook: (id) => get('/api/shop/look/' + enc(id), { quiet: true }),     // {skin, back, aura, head, trail (R69)}
    searchPlayers: (name) => post('/api/players/search', { name }),           // prefix, 12 rows (signed in)
    leaderboardPage: (offset = 0, limit = 100) => post('/api/leaderboard/page', { offset, limit }),
    leaderboardSearch: (name) => post('/api/leaderboard/search', { name }),
    friends: () => get('/api/friends'),                                       // {friends, challenges}
    addFriend: (playerId) => post('/api/friends', { playerId }),
    answerFriend: (friendshipId, accept) => post('/api/friends/' + enc(friendshipId) + '/respond', { accept: !!accept }),
    removeFriend: (friendshipId) => del('/api/friends/' + enc(friendshipId)),
    // a friend game: Normal or Blitz, first to 1..10 (the lobby's default is 3)
    challenge: (playerId, mode = 'normal', winsRequired) => post('/api/challenges', { playerId, mode: mode === 'blitz' ? 'blitz' : 'normal', ...(winsRequired === undefined ? {} : { winsRequired }) }),
    answerChallenge: (id, decision) => post('/api/challenges/' + enc(id) + '/respond', { decision }),   // accept | decline | cancel
    rematch: (matchId) => post('/api/matches/' + enc(matchId) + '/rematch', {}),
    // ---- custom games by room code (the custom lobby's /api/custom routes, storm-release-1117/custom)
    customRoom: () => get('/api/custom'),                                     // {room|null}; also: you are still here
    customCreate: (wins, mode) => post('/api/custom', { wins, mode: mode === 'blitz' ? 'blitz' : 'normal', build: BUILD, client: CLIENT }),
    customJoin: (code) => post('/api/custom/join', { code: String(code || '').slice(0, 16), build: BUILD, client: CLIENT }),   // {room, match}
    customAgain: () => post('/api/custom/again', {}),                         // {room, match?}: rematch once both asked
    customLeave: () => post('/api/custom/leave', {}),
    notifications: () => get('/api/notifications'),
    readNotification: (id) => post('/api/notifications/' + enc(id) + '/read', {}),
    report: (matchId, reason, detail) => post('/api/reports', { matchId, reason, detail }),
    pumpkin: () => get('/api/badges/pumpkin', { quiet: true }),
    rename: (name) => post('/api/profile/username', { name }),                // (plaza lobby candidate) {ok, name, previous, nextChange}
    renameInfo: () => get('/api/profile/username', { quiet: true }),          // (plaza lobby candidate, R7) {name, nextChange|null, everyDays}
    plazaReport: (body) => post('/api/reports/plaza', body),                  // (plaza lobby candidate, R7) {playerId, reason, detail, context?, seal?}

    // ---- the plaza: a signed ticket for the presence service (120 s)
    presenceTicket: () => get('/api/presence/ticket', { quiet: true }),       // (own-game lobby only) {ticket, exp}

    // ---- trades between friends: offers, not a live window
    trades: () => get('/api/trades'),                                         // {trades: [{id, from, to, give, ask, status, mine, created}]}
    tradeInventory: (id = 'me') => get('/api/trades/inventory/' + (id === 'me' ? 'me' : enc(id))),   // {copies, held, promised}
    tradeOffer: (to, give, ask) => post('/api/trades', { to, give, ask }),    // give/ask: [{item, count}]
    tradeAnswer: (id, action) => post('/api/trades/' + enc(id) + '/' + (['accept', 'decline', 'cancel'].includes(action) ? action : 'decline'), {}),

    // ---- replays of a whole series (kept 14 days): the key lists, re-run by the engine on the page
    matchReplays: (matchId) => call('GET', '/api/matches/' + enc(matchId) + '/replays'),   // the old replay route (frames per run)
    // (own-game lobby only)
    seriesReplay: (seriesId, share) => get('/api/series/' + enc(seriesId) + '/replay' + (share ? '?share=' + encodeURIComponent(share) : '')),
    replayShare: (matchId) => post('/api/matches/' + enc(matchId) + '/replay-share', {}),   // {replayId}
    // R16 moderator tools (the lobby allows them for moderators, admins and ban staff: GET /api/me canBan)
    staffBan: (id, note) => post('/api/staff/ban/' + enc(id), { note }),               // {ok, already?, cancelled?, refund}
    staffHistory: (id, before) => get('/api/staff/players/' + enc(id) + '/history' + (before ? '?before=' + encodeURIComponent(before) : '')),   // {player, matches, next}
    // R16 (server replays): a shared replay, signed out too: {shareId, match:{players(names), results, rounds}, runs[frames]}
    sharedReplay: (code) => get('/api/shared-replays/' + encodeURIComponent(String(code))),

    // ---- ranked play
    queueStatus: () => get('/api/queue'),                                     // {queued, mode, match, waiting, cooldownUntil, ...}
    queue: (mode = 'normal') => post('/api/queue', { build: BUILD, client: CLIENT, mode: ['normal', 'blitz', 'any'].includes(mode) ? mode : 'normal' }),
    leaveQueue: () => del('/api/queue'),
    match: (id) => get('/api/matches/' + enc(id)),
    accept: (id) => post('/api/matches/' + enc(id) + '/ready', {}),
    decline: (id) => post('/api/matches/' + enc(id) + '/decline', {}),
    vote: (id, vote) => post('/api/matches/' + enc(id) + '/mode-vote', { vote: vote === 'blitz' ? 'blitz' : 'normal' }),
    chat: (id, text) => post('/api/matches/' + enc(id) + '/chat', { text: String(text).slice(0, 240), id: uuid() }),
    history: (cursor) => get('/api/matches?page=1' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '')),

    // ---- shop and locker (ownership always from the lobby)
    async shopConfig() {
      let c = await get('/api/shop/config', { shop: true });
      // R71 (22 Nov): a page opened at /?view=shop (a Shop link, the return from card checkout) asks twice at once (menu.js
      // loadShopNames + the Shop): both get "catalogue changed" for the old mark; the one that finds the new mark already taken
      // must ask again too, or the Shop shows "Nothing on sale right now" while items are on sale. One retry, never a loop.
      if (c && c.catalogChanged && typeof c.rotation === 'string') { if (c.rotation !== shopRotation) shopRotation = c.rotation; c = await get('/api/shop/config', { shop: true }); }
      return c;
    },
    inventory: () => get('/api/shop/inventory', { shop: true }),              // {owned, equipped, copies, aura, head, trail (R69)}
    equip: (item, slot) => post('/api/shop/equip', slot === 'aura' || slot === 'head' || slot === 'trail' ? { item, slot } : { item }, { shop: true }),   // R69: + the trail slot
    setSkin: (skin) => post('/api/shop/skin', { skin }, { shop: true }),
    order: (item, provider, requestId) => post('/api/shop/orders', { item, provider, requestId }, { shop: true }),
    checkOrder: (id) => post('/api/shop/orders/' + enc(id) + '/check', {}, { shop: true }),

    // ---- support (donations)
    supportConfig: () => get('/api/support/config'),
    supportStripeConfig: () => get('/api/support/stripe/config'),
    supportOrders: () => get('/api/support/orders'),
    supportLeaderboard: () => get('/api/support/leaderboard'),
    supportOrder: (body) => post('/api/support/orders', body),
    supportCheck: (id) => post('/api/support/orders/' + enc(id) + '/check', {}),
    supportStripeOrder: (body) => post('/api/support/stripe/orders', body),
    supportStripeCheck: (id) => post('/api/support/stripe/orders/' + enc(id) + '/check', {}),
  };
}

// The page's one instance (same origin). Node tests make their own with createApi.
export const api = createApi();
