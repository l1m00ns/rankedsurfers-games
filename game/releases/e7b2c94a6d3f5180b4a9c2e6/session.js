// session.js: who you are and what the lobby says about you, kept in one place for every screen. Everything here comes
// from api.js (the lobby) and is asked again when the lobby's live line (lobby-socket.js) says it changed. Nothing is
// kept in browser storage: a reload asks the lobby again.
//   S.me        GET /api/me            (name, rating, rank, placements, position, badges...)   null = signed out
//   S.profile   GET /api/profile       (ranked W/L, best and total distance, season peak)
//   S.config    GET /api/config        (rank names and limits, placements, season, Turnstile site key)
//   S.inv       GET /api/shop/inventory  {owned, equipped, copies, aura}
//   S.skin      GET /api/shop/look/<me> .skin  (the character number, characters.js)
//   S.friends, S.challenges   GET /api/friends      S.notes   GET /api/notifications
//   S.online    GET /api/online        S.season  GET /api/season
// Events (S.on): 'me' 'profile' 'inv' 'friends' 'notes' 'online' 'season' 'signed-in' 'signed-out' 'match'
// 'match-chat' 'notice' (a short text for the player) 'ready' (the first answer is in, signed in or not).
import { api } from './api.js';
import { createLobbySocket } from './lobby-socket.js';
import { setRanks } from './ranks.js';

const listeners = {};
export const S = {
  me: null, profile: null, config: null, inv: null, skin: 0, friends: [], challenges: [], notes: [], online: null, season: null,
  signedIn: null, ready: false, socket: null, clockOffset: 0,
  on(kind, fn) { (listeners[kind] ||= []).push(fn); return () => { listeners[kind] = listeners[kind].filter((f) => f !== fn); }; },
  emit(kind, data) { for (const fn of listeners[kind] || []) { try { fn(data); } catch (e) { console.warn(e); } } },
  /** server time now (ms), from the lobby's own clock fields */
  now() { return Date.now() + S.clockOffset; },
};
const say = (text) => S.emit('notice', text);

// ---- one place for the lobby's refusals (api.js tells us)
api.on('auth', () => signedOut());
api.on('update', () => S.emit('update', 'A new version is out. Reload the page to play.'));
api.on('busy', (e) => say(e.message));
api.on('down', (e) => say(e.message));

const socket = S.socket = createLobbySocket({ ticket: () => api.wsTicket() });
socket.on('match', (m) => { if (m.match) { if (Number.isFinite(m.match.serverNow)) S.clockOffset = m.match.serverNow - Date.now(); S.emit('match', m.match); } });
socket.on('match-chat', (m) => S.emit('match-chat', m));
socket.on('social', () => { refreshFriends(); refreshNotes(); });
socket.on('notification', () => refreshNotes());
socket.on('profile-changed', () => { refreshMe(); refreshInv(); });
socket.on('rating-correction', () => { refreshMe(); });
socket.on('account-deleted', () => signedOut());
socket.on('elsewhere', () => say('Reverse Surfers is open in another tab.'));
socket.on('open', () => { if (S.signedIn) { refreshFriends(); refreshNotes(); refreshOnline(); } });

function signedOut() {
  if (S.signedIn === false) return;
  S.signedIn = false; S.me = null; S.profile = null; S.inv = null; S.friends = []; S.challenges = []; S.notes = [];
  socket.stop();
  S.emit('signed-out');
}

// R50: your own Discord badges (RS Client gem, bug finder). A lobby that does not put them on /api/me still sends them at
// the top level of your own /api/profile: copied onto S.me so your own name (account chip, chat, run HUD) draws them too.
const withDcBadges = me => me && !Array.isArray(me.discordBadges) && Array.isArray(S.profile?.discordBadges) && S.profile?.player?.id === me.id ? { ...me, discordBadges: S.profile.discordBadges } : me;
export async function refreshMe() {
  try { S.me = withDcBadges(await api.me()); S.emit('me', S.me); return S.me; } catch (e) { return null; }
}
export async function refreshProfile() {
  try { S.profile = await api.profile(); S.me = withDcBadges(S.me); S.emit('profile', S.profile); } catch (e) { /* told already */ }
  return S.profile;
}
export async function refreshInv() {
  try {
    const [inv, look] = await Promise.all([api.inventory(), S.me ? api.playerLook(S.me.id).catch(() => null) : null]);
    S.inv = inv; if (look && Number.isInteger(look.skin)) S.skin = look.skin;
    S.emit('inv', S.inv);
  } catch (e) { /* told already */ }
  return S.inv;
}
export async function refreshFriends() {
  try { const f = await api.friends(); S.friends = f.friends || []; S.challenges = f.challenges || []; S.emit('friends', S.friends); } catch (e) { /* told already */ }
}
export async function refreshNotes() {
  try { S.notes = await api.notifications(); S.emit('notes', S.notes); } catch (e) { /* told already */ }
}
export async function refreshOnline() {
  try { S.online = await api.online(); S.emit('online', S.online); } catch (e) { /* not shown */ }
  return S.online;
}
async function refreshSeason() {
  try { S.season = await api.season(); if (Number.isFinite(S.season.serverNow)) S.clockOffset = S.season.serverNow - Date.now(); S.emit('season', S.season); } catch (e) { /* not shown */ }
}

/** After sign-in (or on load with a session): everything about you, and the live line. */
async function signedIn(me) {
  S.me = me; S.signedIn = true;
  S.emit('me', S.me); S.emit('signed-in', S.me);
  socket.start();
  await Promise.all([refreshProfile(), refreshInv(), refreshFriends(), refreshNotes(), refreshOnline()]);
}

/** First load: the lobby's settings, then who you are (401: the sign-in page). */
export async function start() {
  // Ask both at once: with a sleeping backend, two sequential 10 s timeouts would
  // hold the loading screen for 20 s before it can show the menu.
  const configP = api.config().then((c) => { if (c) { S.config = c; setRanks(c.ranks, c.placements); } }, () => null);
  const meP = api.me().catch((e) => { if (e.status !== 401) say(e.message); return null; });
  refreshOnline(); refreshSeason();
  setInterval(refreshOnline, 60000); setInterval(refreshSeason, 300000);
  const [me] = await Promise.all([meP, configP]);
  // 'ready' means "the first answer is in", not "every profile call finished":
  // signedIn emits 'me' at once and refreshes the rest in the background.
  if (me) signedIn(me).catch(() => {});
  else if (S.signedIn !== false) { S.signedIn = false; S.emit('signed-out'); }
  S.ready = true; S.emit('ready');
}

export async function signIn(name, password) { const me = await api.login(name, password); await signedIn(await api.me().catch(() => me)); return me; }
export async function signUp(name, password, token) { const me = await api.register(name, password, token); await signedIn(await api.me().catch(() => me)); return me; }
export async function signOut() { try { await api.logout(); } catch (e) { /* signed out anyway */ } signedOut(); }

// R16 (voice/INTEGRATE.md 2): ONE voice object for the page, only while features.js `voice` is on (needs the voice lobby
// part with VOICE_RELAY=on and the relay). Off: null, and nothing of voice runs (no microphone is ever asked for).
// createVoice never starts on: the player turns it on, in a match each time (both players must).
import { createVoice } from './voice-relay.js';
import { on as featureOn } from './features.js';
export const V = featureOn('voice') ? createVoice({
  credentials: (ask) => api.call('POST', '/api/voice/credentials', ask),   // api.js adds X-Ranked-Release
  isMuted: (id) => { try { return JSON.parse(localStorage.getItem('rs-plaza-muted') || '[]').includes(id); } catch { return false; } },
}) : null;
if (V && typeof window !== 'undefined') window.__voice = V;
