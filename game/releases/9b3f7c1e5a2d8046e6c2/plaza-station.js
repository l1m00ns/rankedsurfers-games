// plaza-station.js (R7, storm-release-1117): the walk-around station behind the menu, with real signed-in players.
// This is menu-game's hub.js (work/claude/storm-fable/menu-game/hub.js, the menu the owner approved) with the SAME
// look and behaviour (the station the game draws, Explore, movement, camera, names over heads, bubbles, emotes, place
// names, player cards with Mute, the sky climb clock, the things to find, touch stick) and its network part replaced:
// the other players come from the presence service (plaza-presence.js -> /presence, Worker rs-presence), who they are
// comes from the lobby's signed ticket, never from a page. The Storm build's side is the bridge hub.js already used
// (SendMessage 'Storm edition' HubEnter / HubPeers / HubEmote / HubTravel ..., events hub / hub-me / hub-near ...).
// Loaded only when features.js has `plaza` on (fable.js). What differs from menu-game, and why: PLAZA.md.
//   move   your movement keys          run     Shift          jump   Space        look    drag, wheel to zoom
//   chat   Enter                       greet  1 wave, 2 cheer, 3 dance, 4 sit          rooms  the Room chip
//   use    E at the trading post, the locker, the shop or the leaderboard
//   people click a player (or E next to them): their card, with 1v1 / Trade (friends) or Add friend, Wave, Mute, Report
//   climb  the sky climb is timed: the clock starts when you leave its first step and stops on the deck at the top
//   back   Esc
// Voice (R35): only with features.js `plazaVoice` (and `voice`) on: a Voice switch in the dock, OFF at every visit; the presence
// service picks who hears whom (the nearest 4 in earshot). Off: no switch, no talk key, no mic (voice-relay.js mountPlazaVoice).
// With no presence service (or no ticket) you still get the station to yourself.
import { createPresence } from './plaza-presence.js';
import { api } from './api.js';
import { S } from './session.js';
import { on } from './features.js';
import { characterOf } from './characters.js';
import { renderPlayerName } from './badges.js';   // 18 Nov: badges beside names in the lobby too
import { mountDuel } from './plaza-duel.js';   // R29: a 1v1 invite to any player in the lobby (page only)
import { mountPlazaVoice } from './voice-relay.js';   // R35: lobby voice (plazaVoice)

const $ = s => document.querySelector(s), root = document.documentElement;
const GM = () => window.__game, PL = () => window.__play, MN = () => window.__menu, K = () => window.__keys;
const game = (method, value = '') => { try { GM()?.instance?.SendMessage('Storm edition', method, String(value)); return true; } catch (e) { return false; } };
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }, esc = v => String(v ?? '').replace(/[&<>"']/g, c => ESC[c]);
const PR = createPresence({ api });
const H = window.__hub = { on: false, peers: new Map(), near: '', me: { x: 0, y: 0, z: 0 }, waiting: '', listeners: [], presence: PR };
let gameNear = '';
const emit = (what, data) => { for (const f of H.listeners) { try { f(what, data); } catch (e) { console.warn(e); } } };
H.onChange = f => H.listeners.push(f);
{ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'plaza-station.css'; document.head.appendChild(l); }

// name over the place, a second line, what E does there (owner, 2026-11-13: fewer words)
const PLACES = {
  'duel': ['Ring', '1v1 with a friend', 'Ring'], 'lounge': ['Campfire', '', ''], 'stage': ['Dance floor', '', ''],
  'trade': ['Market', '', 'Trade'], 'board': ['Leaderboard', '', 'Leaderboard'], 'locker': ['Locker', '', 'Locker'], 'shop': ['Shop', '', 'Shop'], 'mill': ['Windmill', '', ''],
  'climb': ['Sky climb', '', ''], 'summit': ['Top', '', ''], 'yard': ['Train yard', '', ''], 'park': ['Bounce park', '', ''], 'garden': ['Pillar garden', '', ''], 'isles': ['Islands', '', ''], 'peak': ['Peak', '', ''],
};
const EMOTES = [['wave', 'Wave', '<path d="M7 11V6a1.5 1.5 0 0 1 3 0v4m0-1V4.5a1.5 1.5 0 0 1 3 0V10m0-.5V6a1.5 1.5 0 0 1 3 0v6m0-2a1.5 1.5 0 0 1 3 0v4a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-3l-3-5a1.6 1.6 0 0 1 2.6-1.8L7 14"/>'],
  ['cheer', 'Cheer', '<path d="M12 3l2.3 5.3 5.7.5-4.3 3.8 1.3 5.6L12 15.3 7 18.2l1.3-5.6L4 8.8l5.7-.5z"/>'],
  ['dance', 'Dance', '<circle cx="12" cy="4.5" r="2"/><path d="M12 7v6m0 0l-3 7m3-7l4 6M6 9l6 1 5-3"/>'],
  ['sit', 'Sit', '<path d="M6 4v9h8l3 7M6 13v7m4-7V9"/>']];
const REASONS = ['Abusive chat', 'Abusive name', 'Suspected cheating', 'Other'];
const VOICE_REASON = 'Abusive voice';   // R35: shown while lobby voice is on; goes to the lobby's voice report route (no audio is ever recorded)
const roomName = id => { const m = /^r(\d+)-(\d+)$/.exec(id || ''); return m ? 'Room ' + (m[1] === '0' ? m[2] : (Number(m[1]) + 1) + '-' + m[2]) : 'Room'; };

// ---------------------------------------------------------------- the HUD (menu-game's, plus the Room chip and its list)
const hud = document.createElement('div'); hud.id = 'hubhud'; hud.hidden = true;
hud.innerHTML = `<div class="hub-top"><button class="hub-back glass" data-hub="exit" aria-label="Back to the menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>Menu</span><kbd>Esc</kbd></button>
    <span class="chip hub-count"><i class="dot live"></i><b>1</b>&nbsp;here</span><button class="chip hub-room" data-hub="rooms" aria-label="Rooms"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10l8-6 8 6v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg><b>Room</b></button><button class="chip hub-finds" data-hub="finds" aria-label="Places found"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.6 6 .7-4.4 4.2 1.1 6L12 16.6 6.7 19.5l1.1-6L3.4 9.3l6-.7z"/></svg><b>0/7</b></button><button class="chip hub-go" data-hub="places" aria-label="Places"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg><b>Places</b><kbd data-key="placesKey">M</kbd></button><span class="chip hub-timer" hidden><b></b></span></div>
  <nav class="hub-places glass" hidden aria-label="Go to a place">${[['home', 'Station'], ['trade', 'Market'], ['board', 'Leaderboard'], ['locker', 'Locker'], ['shop', 'Shop'], ['duel', 'Ring'], ['lounge', 'Campfire'], ['stage', 'Dance floor'], ['mill', 'Windmill'], ['climb', 'Sky climb'], ['yard', 'Train yard'], ['park', 'Bounce park'], ['garden', 'Pillar garden'], ['isles', 'Islands']].map(([id, name]) => `<button data-go="${id}">${name}</button>`).join('')}</nav>
  <nav class="hub-places hub-rooms glass" hidden aria-label="Rooms"></nav>
  <aside class="hub-board glass" hidden aria-label="Sky climb best time"><b>Sky climb</b><ol></ol><span></span></aside>
  <section class="hub-chat" aria-label="Station chat"><ol class="hub-log" aria-live="polite"></ol>
    <form class="hub-say glass" data-hub-chat><input maxlength="240" placeholder="Enter to chat" aria-label="Say something" autocomplete="off" enterkeyhint="send"></form></section>
  <nav class="hub-dock glass" aria-label="Greetings">${EMOTES.map(([id, label, path], i) => `<button data-emote="${id}" title="${label}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg><kbd data-key="emote${i + 1}Key">${i + 1}</kbd></button>`).join('')}<span class="hub-mic-slot" hidden></span></nav>
  <button class="hub-prompt glass" data-hub="use" hidden><kbd data-key="useKey">E</kbd><span></span></button>
  <div class="hub-stick" hidden aria-hidden="true"><i></i></div><button class="hub-jump glass" type="button" hidden aria-label="Jump"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V6M6 11l6-6 6 6"/></svg></button>
  <div class="hub-tips glass" hidden><span><kbd data-key="up">W</kbd><kbd data-key="left">A</kbd><kbd data-key="down">S</kbd><kbd data-key="right">D</kbd> move</span><span><kbd data-key="runKey">Shift</kbd> run</span><span><kbd data-key="jumpKey">Space</kbd> jump</span><span>Click, then the mouse looks</span><span><kbd data-key="cursorKey">Alt</kbd> cursor</span><span><kbd data-key="placesKey">M</kbd> places</span><span><kbd data-key="chatKey">Enter</kbd> chat</span><span>Click a player</span></div>`;
document.body.appendChild(hud);
const tagLayer = document.createElement('div'); tagLayer.id = 'tags'; tagLayer.setAttribute('aria-hidden', 'true'); document.body.appendChild(tagLayer);
const log = hud.querySelector('.hub-log'), sayForm = hud.querySelector('[data-hub-chat]'), sayInput = sayForm.querySelector('input'), prompt = hud.querySelector('.hub-prompt'), count = hud.querySelector('.hub-count b'), timerChip = hud.querySelector('.hub-timer'), findChip = hud.querySelector('.hub-finds'), boardEl = hud.querySelector('.hub-board');
const roomChip = hud.querySelector('.hub-room b'), roomList = hud.querySelector('.hub-rooms');
H.micSlot = hud.querySelector('.hub-mic-slot');   // voice hook: R35 lobby voice draws its switch here when plazaVoice is on

// The main menu's way in: a button under the navigation, and a hint. (The keys work without it.)
const explore = document.createElement('button'); explore.className = 'hub-explore'; explore.type = 'button'; explore.dataset.hub = 'enter';
explore.innerHTML = '<span class="he-keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span class="he-text"><b>Explore</b></span>';
document.getElementById('ui')?.appendChild(explore);

// ---------------------------------------------------------------- names over heads (the game says where, every frame)
const tags = new Map(); let frame = 0;
function tagFor(id) {
  let t = tags.get(id); if (t) return t;
  const el = document.createElement('div'); el.className = 'tag';
  if (id.startsWith('s:')) { const p = PLACES[id.slice(2)] || ['', '', '']; el.classList.add('place'); el.dataset.place = id.slice(2); el.innerHTML = `<b>${esc(p[0])}</b>${p[1] ? `<small>${esc(p[1])}</small>` : ''}`; }
  else { el.classList.add(id === 'me' ? 'self' : 'player'); el.innerHTML = '<span class="tag-bubble" hidden></span><span class="tag-name"></span>' + (id === 'me' ? '' : '<i class="tag-hit"></i>'); }
  if (id.startsWith('p:')) { el.dataset.hub = 'profile'; el.dataset.id = id.slice(2); el.setAttribute('role', 'button'); }   // click a player: their card
  tagLayer.appendChild(el); t = { el, seen: 0, bubbleTimer: 0, shown: false }; tags.set(id, t);
  if (id.startsWith('p:')) nameTag(id);
  return t;
}
// 18 Nov (owner: "badges arent showing up everywhere"): the lobby ticket carries a player's badges as a short list (creator,
// supporter, top-supporter, moderator, season-<place>): drawn beside the name on the tag, in chat and on the card
// R50: + the Discord badge words 'booster' (the RS Client gem) and 'bug-finder', drawn as the profile draws them
const peerName = p => renderPlayerName({ id: p.id, name: p.n, badges: Array.isArray(p.bd) ? p.bd : [], seasonBadges: (Array.isArray(p.bd) ? p.bd : []).filter(b => /^season-\d{1,3}$/.test(b)).map(b => ({ position: Number(b.slice(7)) })), discordBadges: (Array.isArray(p.bd) ? p.bd : []).filter(b => b === 'booster' || b === 'bug-finder') });
function nameTag(id) {
  const t = tags.get(id), p = H.peers.get(id.slice(2)); if (!t || !p) return;
  const n = t.el.querySelector('.tag-name');
  n.innerHTML = `${p.r && MN()?.badge ? MN().badge(p.r, 18) : ''}${peerName(p)}<i class="tag-mic" aria-hidden="true"></i>`;
  t.el.classList.toggle('talking', !!H.talking?.has(p.id) && !H.isMuted(p)); t.el.classList.toggle('muted', H.isMuted(p)); t.el.classList.toggle('typing', !!p.typing);
  t.el.setAttribute('aria-label', p.n + ', open card');
}
window.__stormTags = text => {
  frame++;
  if (text) {
    const w = innerWidth, h = innerHeight;
    for (const part of text.split(';')) {
      if (!part) continue; const [id, x, y, d] = part.split('|'), t = tagFor(id), dist = +d;
      t.seen = frame;
      const place = id.charCodeAt(0) === 115, k = Math.max(place ? .62 : .7, Math.min(place ? 1.25 : 1.1, (place ? 60 : 36) / dist));
      // R51: the style is written only when it changes (a still camera no longer restyles every tag every frame)
      const tf = `translate3d(${(+x * w).toFixed(1)}px,${(+y * h).toFixed(1)}px,0) translate(-50%,-100%) scale(${k.toFixed(3)})`, op = place ? Math.max(0, Math.min(1, (130 - dist) / 35)).toFixed(2) : '1';
      if (t.tf !== tf) { t.tf = tf; t.el.style.transform = tf; }
      if (t.op !== op) { t.op = op; t.el.style.opacity = op; }
      // the body under a player's name can be clicked too (owner: "I can't click on people"): as tall on screen as they are
      if (!place && id !== 'me') { const tall = Math.round(Math.min(520, 11.6 / dist * h * 1.123) / k); if (Math.abs(tall - (t.tall || 0)) > 3) { t.tall = tall; t.el.style.setProperty('--tall', tall + 'px'); } }
      if (!t.shown) { t.shown = true; t.el.classList.add('on'); }
    }
  }
  for (const [id, t] of tags) if (t.seen !== frame && t.shown) { t.shown = false; t.el.classList.remove('on'); if (!H.on && id !== 'me') { t.el.remove(); tags.delete(id); } }
};
function bubble(tagId, text) {
  const t = tagFor(tagId), b = t.el.querySelector('.tag-bubble'); if (!b) return;
  b.textContent = text; b.hidden = false; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  clearTimeout(t.bubbleTimer); t.bubbleTimer = setTimeout(() => { b.hidden = true; }, Math.min(9000, 3200 + text.length * 60));
}

// ---------------------------------------------------------------- chat (the service's limits: the live match chat's 240 characters and 1.2 s)
function line(name, text, mine, system, id) {
  const li = document.createElement('li'); if (mine) li.className = 'mine'; if (system) li.className = 'system';
  li.innerHTML = system ? `<span>${esc(text)}</span>` : `<b${id && !mine ? ` data-hub="profile" data-id="${esc(id)}" role="button"` : ''}>${id && H.peers.get(String(id)) ? peerName(H.peers.get(String(id))) : mine && S.me ? renderPlayerName({ ...S.me, name: name }) : esc(name)}</b><span>${esc(text)}</span>`;
  log.appendChild(li); while (log.children.length > 40) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
  setTimeout(() => li.classList.add('old'), 14000);
}
H.notice = text => line('', text, false, true);
function say(text) {
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 240); if (!text) return;
  if (!PR.say(text)) { line(S.me?.name || 'You', text, true); bubble('me', text); }   // no service: you still see your own line
}
sayForm.addEventListener('submit', e => { e.preventDefault(); say(sayInput.value); sayInput.value = ''; sayInput.blur(); $('#game')?.focus(); });
sayInput.addEventListener('focus', () => { game('HubTyping', '1'); hud.classList.add('typing'); PR.typing(true); });
sayInput.addEventListener('blur', () => { game('HubTyping', '0'); hud.classList.remove('typing'); PR.typing(false); });
// Mute on a player's card: what they write (and their typing mark) is not shown, from now on. Kept on this device by
// account id (names can change; plaza-presence.js 'rs-plaza-muted').
H.isMuted = p => !!p && PR.isMuted(p.id);
// R29: the lobby 1v1 invite (plaza-duel.js): a line for me becomes an invite card ('hide'); for everyone else it is an
// ordinary sentence without a bubble ('nobubble')
// R35: lobby voice. Off unless features.js plazaVoice AND voice are on (session.js window.__voice); scope 'near' = anyone near
// who ALSO turned voice on (both opt in, as in a match); 'friends' = mutual friends only
const PV = on('plazaVoice') && window.__voice ? mountPlazaVoice({ V: window.__voice, presence: PR, hub: H, slot: H.micSlot, selfId: () => S.me?.id || PR.id, ticket: () => api.presenceTicket(), keys: { get: k => K()?.get?.(k) }, scope: 'near',
  setTalking: (id, talking) => { const t = tags.get('p:' + id); if (t) t.el.classList.toggle('talking', talking && !PR.isMuted(id)); } }) : null;
H.voice = PV;
const duel = on('lobbyDuel') ? mountDuel({ H, PR, hud, S, playerCard: (p, note) => playerCard(p, note), closeCard: () => closeCard() }) : { chat: () => 'show', cardButton: () => '' };   // main chat, 18 Nov: behind its own switch (off in the release until its test is green)
// ---------------------------------------------------------------- R46 staff perks (features.js staffPerks; not announced)
// Staff = the lobby's own flag (GET /api/me isModerator: role moderator / admin or ban staff), never a name list. The
// presence service trusts only the staff claim the lobby signs into the ticket; this page only shows the keys.
// Fly: flyKey toggles (the game's HubFly; Jump = up, Run = down while flying). Celebrate: emoteModKey asks the service,
// which sends 'celebrate' to everyone in the room; each page tells its game (HubCelebrate) unless the player has Sky
// extras off, Potato, or reduced motion: then only a line in the lobby chat (no flash, no fireworks).
const STAFF_ON = on('staffPerks');
const isStaff = () => STAFF_ON && S.me?.isModerator === true;
window.__staff = isStaff;   // fable.js: the staff keys row in Settings
let flying = false;
const setFly = v => { v = !!v; if (flying === v) return; flying = v; game('HubFly', v ? '1' : '0'); H.notice(v ? 'Fly on' : 'Fly off'); };
const quietShow = () => { const k = K(); let reduced = false; try { reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { } return reduced || k?.get('quality') === 'potato'; };   // qpage: Sky extras is no switch any more (it follows Quality)
if (STAFF_ON) {
  PR.on('celebrate', c => {
    if (!H.on) return;
    if (c.mine) game('HubEmote', 'cheer');   // the moderator cheers while the show runs
    if (quietShow()) { H.notice(c.name + ' started a celebration'); return; }
    game('HubCelebrate', JSON.stringify({ x: c.x, y: c.y, z: c.z, t: 0, seed: c.seed }));
  });
  PR.on('celebrate-wait', w => H.notice('Wait ' + w.s + ' s'));
}
PR.on('chat', m => { if (!H.on) return; const how = duel.chat(m); if (how === 'hide') return; line(m.name, m.text, m.mine, false, m.id); if (how !== 'nobubble') bubble(m.mine ? 'me' : 'p:' + m.id, m.text); });
PR.on('notice', m => { if (H.on) H.notice(m.text); else K()?.note?.(m.text); });

// ---------------------------------------------------------------- other players (cards from the service's 'peer', places from its 'hub' batches)
let friendIds = new Set();
function syncFriends() {
  friendIds = new Set((S.friends || []).filter(f => f.status === 'accepted' && f.player?.id).map(f => String(f.player.id)));
  PR.friends([...friendIds]);
  for (const p of H.peers.values()) { const f = friendIds.has(p.id) ? 1 : 0; if (f !== p.f) { p.f = f; if ($('#hubcard')?.dataset.id === p.id) playerCard(p); } }
}
S.on('friends', syncFriends);
const lookOf = card => ({ n: card.n, r: card.r, el: card.el, pl: card.pl, bd: card.bd || [], c: /^\d+$/.test(card.c) ? characterOf(Number(card.c)) : (card.c || 'nova'), b: card.b || 'none', a: card.a || 'none', h: card.h || 'none' });
// The game draws everyone it was told about in its last list and lets a runner go 2.5 s after it was last listed
// (StormHub.HubPeers), so the whole list goes to it on every change and twice a second while you walk.
let peersQueued = false;
// 19 Nov (players: "26 fps", "less than 20 fps"; R31 measured on an RTX 3060 Ti: lobby alone 183 fps, 8 players with capes
// 53, 30 players 29): every other player's cape costs the game processor time each frame. Until a game build makes far
// capes cheap, only the NEAREST few players are sent with cape / aura / hat; the others run plain. The 40 sent are the
// 40 nearest (was: the first 40). A player stays dressed until two places behind the limit, so nobody flips at the edge.
const dressLimit = () => ({ potato: 2, low: 4 }[window.__keys?.get?.('quality')] ?? 6);
let dressed = new Set();
function pushPeers() {
  peersQueued = false; if (!H.on) return;
  const me = H.me || { x: 0, z: 0 }, k = dressLimit(), next = new Set();
  const near = [...H.peers.values()].filter(p => p.at).map(p => ({ p, d: (p.at.x - (me.x || 0)) ** 2 + (p.at.z - (me.z || 0)) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 40);
  near.forEach((o, i) => { if (i < k || (i < k + 2 && dressed.has(o.p.id))) next.add(o.p.id); });
  dressed = next;
  const list = near.map(({ p }) => { const on = next.has(p.id); return { id: p.id, n: p.n, c: p.c, s: p.at.s, e: p.at.e, b: on ? p.b : 'none', a: on ? p.a : 'none', h: on ? (p.h || 'none') : 'none', x: p.at.x, y: p.at.y, z: p.at.z, yaw: p.at.yaw }; });
  game('HubPeers', JSON.stringify({ peers: list }));
}
const queuePeers = () => { if (!peersQueued) { peersQueued = true; setTimeout(pushPeers, 40); } };
setInterval(() => { if (H.on) pushPeers(); }, 500);
PR.on('peer', ({ card, me }) => {
  if (me) return;
  const was = H.peers.get(card.id), p = Object.assign(was || { id: card.id, at: null, v: 0, typing: false }, lookOf(card), { f: friendIds.has(card.id) ? 1 : 0 });
  H.peers.set(card.id, p);
  if (!H.on) return;
  if (!was) line('', p.n + ' walked in', false, true);
  nameTag('p:' + p.id);
  count.textContent = String(H.peers.size + 1);
  if ($('#hubcard')?.dataset.id === p.id) playerCard(p);
  queuePeers(); emit('peers');
});
PR.on('moved', ({ id, me, at }) => { if (me) return; const p = H.peers.get(id); if (!p) return; p.at = { x: at.x, y: at.y, z: at.z, yaw: at.yaw, s: at.s, e: at.e || '' }; queuePeers(); });
PR.on('left', ({ id }) => {
  const p = H.peers.get(id); if (!p) return;
  H.peers.delete(id);
  if (H.on) line('', p.n + ' left', false, true);
  const t = tags.get('p:' + id); if (t) { t.el.remove(); tags.delete('p:' + id); }
  if ($('#hubcard')?.dataset.id === id) closeCard();
  count.textContent = String(H.peers.size + 1);
  queuePeers(); emit('peers');
});
PR.on('typing', ({ id, on: typing }) => { const p = H.peers.get(id); if (p) { p.typing = typing; nameTag('p:' + id); } });
PR.on('closed', () => { H.peers.clear(); if (H.on) { game('HubPeers', '{"peers":[]}'); count.textContent = '1'; for (const [id, t] of tags) if (id.startsWith('p:')) { t.el.remove(); tags.delete(id); } } });
PR.on('welcome', m => {
  roomChip.textContent = roomName(m.plaza);
  if (H.on && m.asked && m.asked !== m.plaza) H.notice(roomName(m.asked) + ' is full. You are in ' + roomName(m.plaza) + '.');
  else if (H.on && joining) H.notice('You are in ' + roomName(m.plaza) + '.');
  joining = false;
  if (!roomList.hidden) drawRooms();
});
PR.on('banned', () => { if (H.on) H.notice('You were removed from the lobby.'); else K()?.note?.('You were removed from the lobby.'); });
PR.on('replaced', () => { if (H.on) H.notice('The lobby is open in another tab. Others are not shown here.'); });
PR.on('rooms', () => {});

// ---------------------------------------------------------------- rooms: who is where, and joining one (R7)
let joining = false, roomsAt = 0;
async function drawRooms(fresh) {
  if (fresh || Date.now() - roomsAt > 5000) {
    roomList.innerHTML = '<span class="hub-rooms-note">Looking…</span>';
    const r = PR.state === 'on' ? await PR.rooms() : null; roomsAt = Date.now();
    if (!r) { roomList.innerHTML = '<span class="hub-rooms-note">' + (PR.state === 'on' ? 'Try again in a moment.' : 'Other players are not shown right now.') + '</span>'; return; }
    H.rooms = r;
  }
  const r = H.rooms; if (!r) return;
  roomList.innerHTML = r.list.map(x => `<div class="hub-room-row${x.you ? ' you' : ''}"><span><b>${esc(roomName(x.id))}</b><small>${x.n} of ${r.max || 40}${x.friends.length ? ' · ' + x.friends.map(f => esc(f.n)).join(', ') : ''}</small></span>${x.you ? '<em>You</em>' : `<button class="btn sm${x.friends.length ? ' gold' : ''}" data-room="${esc(x.id)}"${x.n >= (r.max || 40) ? ' disabled' : ''}>Join</button>`}</div>`).join('') || '<span class="hub-rooms-note">No rooms</span>';
}

// ---------------------------------------------------------------- what is in reach, and using it
function setNear(id) {
  H.near = id || '';
  let text = '';
  if (H.near.startsWith('s:')) text = (PLACES[H.near.slice(2)] || [])[2] || '';
  else if (H.near.startsWith('p:')) { const p = H.peers.get(H.near.slice(2)); text = p ? p.n : ''; }
  prompt.hidden = !text; if (text) prompt.querySelector('span').textContent = text;
  emit('near', H.near);
}
function use() {
  const id = H.near; if (!id || !H.on) return;
  if (id.startsWith('p:')) { const p = H.peers.get(id.slice(2)); if (p) playerCard(p); return; }
  const place = id.slice(2), M = MN();
  // the ring: menu-game's line-ups ran on its stand-in hub; on real accounts a 1v1 is a friend challenge (the lobby's)
  if (place === 'duel') { if (on('customRooms') && window.__custom) window.__custom.open(); else H.notice('The ring: open a friend\'s card and press 1v1.'); }   // owner, 18 Nov ("whats the point of the ring now"): the Ring opens the 1v1 room screen (make a room and share its code, or join by code)
  else if (place === 'trade') M?.openPanel('friends');   // trades are offers between friends, in Friends
  else if (place === 'board') M?.openPanel('leaderboard');
  else if (place === 'locker') M?.openPanel('locker');
  else if (place === 'shop') M?.openPanel('shop');
}
// Another player's card (click them, or E next to them): who they are, and what you can do together. Trading and a
// 1v1 are for friends (the lobby's rule), so a stranger's card offers "Add friend".
function playerCard(p, note) {
  closeCard();
  const muted = H.isMuted(p), friend = !!p.f, who = p.c || 'nova';
  const c = document.createElement('div'); c.id = 'hubcard'; c.className = 'glass'; c.dataset.id = p.id; c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', p.n + ', card');
  c.innerHTML = `<div class="hc-who"><span class="hc-look"><img src="art/characters/${esc(who)}.png" alt=""></span>
      <div><b>${peerName(p)}</b><small class="hc-rank">${p.r && MN()?.badge ? MN().badge(p.r, 18) : ''}<span>${esc(p.r || 'Unranked')}${p.el ? ' · ' + Number(p.el).toLocaleString() + ' Elo' : ''}</span></small>${friend ? '<small class="hc-friend">Friend</small>' : ''}</div>
      <button class="x" data-hub="card-close" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="hc-acts">${friend ? `<button class="btn gold" data-hub="duel" data-id="${esc(p.id)}">1v1</button><button class="btn" data-trade-with="${esc(p.id)}" data-tname="${esc(p.n)}" data-hub="card-close">Trade</button>` : `<button class="btn gold" data-hub="friend" data-id="${esc(p.id)}">Add friend</button>${duel.cardButton(p)}`}<button class="btn" data-hub="wave">Wave</button><button class="btn" data-hub="mute" data-id="${esc(p.id)}" aria-pressed="${muted}">${muted ? 'Unmute' : 'Mute'}</button>${on('plazaReports') ? `<button class="btn" data-hub="report-open" data-id="${esc(p.id)}">Report</button>` : ''}</div>
    ${note ? `<p class="hc-note" role="status">${esc(note)}</p>` : ''}`;
  document.body.appendChild(c);
}
function reportForm(p) {
  const c = $('#hubcard'); if (!c || c.dataset.id !== p.id) return;
  c.querySelector('.hc-report')?.remove();
  const f = document.createElement('form'); f.className = 'hc-report'; f.dataset.id = p.id;
  f.innerHTML = `<div class="hc-reasons" role="radiogroup" aria-label="Reason">${(PV?.on() ? [VOICE_REASON, ...REASONS] : REASONS).map((r, i) => `<label><input type="radio" name="hc-reason" value="${esc(r)}"${i === 0 ? ' checked' : ''}><span>${esc(r)}</span></label>`).join('')}</div>
    <input class="hc-detail" maxlength="300" placeholder="What happened (optional)" aria-label="What happened">
    <div class="hc-acts"><button class="btn gold" type="submit">Send report</button><button class="btn" type="button" data-hub="report-cancel">Cancel</button></div>
    <small class="hc-fine">The last lines of this room's chat go with it, for the moderators only.</small>`;
  c.appendChild(f); f.querySelector('.hc-detail').focus();
}
let reportBusy = false;
async function sendReport(form) {
  if (reportBusy) return; reportBusy = true;
  const id = form.dataset.id, p = H.peers.get(id) || { id, n: 'player' };
  const reason = form.querySelector('input[name="hc-reason"]:checked')?.value || 'Other', typed = form.querySelector('.hc-detail').value.trim();
  const theirs = [...PR.lines].reverse().find(l => l.id === id);
  form.querySelector('button[type="submit"]').disabled = true;
  try {
    if (reason === VOICE_REASON) {   // R35: a voice report (the lobby adds what it knows; there is no recording)
      await api.call('POST', '/api/reports/voice', { playerId: id, reason: VOICE_REASON, detail: typed || 'Reported from lobby voice.' });
      playerCard(p, 'Report sent. Thank you.'); return;
    }
    const seal = PR.state === 'on' ? await PR.sealFor(id) : null;   // the room's recent lines, readable only by the lobby
    const r = await api.plazaReport({ playerId: id, reason, detail: typed || 'Reported in the lobby.', ...(theirs ? { context: { text: theirs.text.slice(0, 240) } } : {}), ...(seal ? { seal } : {}) });
    playerCard(p, 'Report sent. Thank you.' + (r?.log ? ' The chat log went with it.' : ''));
  } catch (e) { playerCard(p, e.message || 'The report could not be sent.'); }
  finally { reportBusy = false; }
}
const closeCard = () => $('#hubcard')?.remove();

// ---------------------------------------------------------------- the sky climb's clock (your own best, on this device)
// The game says when you stand on the first step ("ready"), when you leave it ("go") and when you reach the deck ("top").
const CLIMB = { x: -114, z: 214 }; let climbFrom = 0, climbArmed = false, climbTick = 0;
const clockText = ms => { const s = ms / 1000, m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(1).padStart(4, '0'); };
const climbBest = () => { let v = 0; try { v = +(localStorage.getItem('rs-climb-best') || 0); } catch (e) { } return v > 0 ? v : 0; };
function climbShow(text) { timerChip.hidden = !text; if (text) timerChip.querySelector('b').textContent = text; }
function climbStop() { climbFrom = 0; climbArmed = false; clearInterval(climbTick); climbShow(''); }
function climb(at) {
  if (at === 'ready') { climbStop(); climbArmed = true; const best = climbBest(); climbShow(best ? 'Best ' + clockText(best) : 'Sky climb'); }
  else if (at === 'go' && climbArmed) { climbArmed = false; climbFrom = performance.now(); clearInterval(climbTick); climbTick = setInterval(() => { if (climbFrom) climbShow(clockText(performance.now() - climbFrom)); }, 100); }
  else if (at === 'top' && climbFrom) {
    const ms = performance.now() - climbFrom, best = climbBest(), record = !best || ms < best; climbStop();
    if (record) { try { localStorage.setItem('rs-climb-best', String(Math.round(ms))); } catch (e) { } }
    H.notice('Sky climb: ' + clockText(ms) + (record ? ' · new best' : ' · best ' + clockText(best))); game('HubEmote', 'cheer');
  }
}
// The board by the gate at the foot of the tower and on the deck: your own best (menu-game's shared board ran on its
// stand-in hub; the presence service does not carry one).
function boardDraw() {
  const best = climbBest();
  boardEl.querySelector('ol').innerHTML = '';
  boardEl.querySelector(':scope > span').textContent = best ? 'Your best ' + clockText(best) : 'Start on the gold step';
}
function boardNear(m) {
  const show = (m.y < 12 && Math.hypot(m.x - CLIMB.x, m.z - (CLIMB.z - 15)) < 26) || (m.y > 150 && Math.hypot(m.x + 150, m.z - 250) < 26);
  if (boardEl.hidden === show) { boardEl.hidden = !show; if (show) boardDraw(); }
}

// ---------------------------------------------------------------- things to find: the top of every climb
// id, name, where (x, y, z in the plains' own measure) and how close counts. Kept in this browser.
const FINDS = [['roof', 'Rooftop chest', 72, 42.6, 88, 7], ['summit', 'Sky deck', -150, 164.2, 250, 16], ['peak', 'Island peak', 0, 66.8, 488, 14], ['park', 'Bounce tower', 186, 145.8, 14, 10],
  ['garden', 'Tallest pillar', -220, 29.1, 77.6, 4.4], ['crane', 'Crane', 178, 33.8, 268, 6], ['westroof', 'Long roof', -72, 21.9, 88, 6]];
let found = new Set(); try { found = new Set(JSON.parse(localStorage.getItem('rs-finds') || '[]').filter(id => FINDS.some(f => f[0] === id))); } catch (e) { }
function findsShow() { findChip.querySelector('b').textContent = found.size + '/' + FINDS.length; findChip.classList.toggle('all', found.size >= FINDS.length); }
function findsCheck(m) {
  if (m.s === 'jump' || m.s === 'fall' || found.size >= FINDS.length) return;
  for (const [id, name, x, y, z, r] of FINDS) {
    if (found.has(id) || Math.abs(m.y - y) > 3.2 || Math.hypot(m.x - x, m.z - z) > r) continue;
    found.add(id); try { localStorage.setItem('rs-finds', JSON.stringify([...found])); } catch (e) { }
    findsShow(); H.notice('Found ' + found.size + ' of ' + FINDS.length + ': ' + name + (found.size >= FINDS.length ? ' · that is all of them' : '')); game('HubEmote', 'cheer'); emit('find', id);
  }
}
findsShow();

// ---------------------------------------------------------------- in and out
// The presence socket is open only while you are in the station (and 30 s after, so a quick look at a panel does not
// cost a new ticket): a menu that is only open costs the plaza nothing.
let stopTimer = 0;
const canEnter = () => !H.on && GM()?.ready && ['idle', 'search'].includes(PL()?.state() || '') && !root.classList.contains('ingame') && !root.classList.contains('panel-open') && !$('#overlay')?.children.length && !GM()?.viewer;
H.enter = () => {
  if (!canEnter() || !game('HubEnter')) return false;
  H.wanted = true; return true;   // the game answers with a 'hub' event once the camera is on its way
};
function entered() {
  if (H.on) return; H.on = true; H.wanted = false;
  root.classList.add('hub'); hud.hidden = false; MN()?.closePanel(); setNear('');
  clearTimeout(stopTimer);
  PR.here(true);
  if (S.me && !PR.wanted) { syncFriends(); PR.start(); }
  count.textContent = String(H.peers.size + 1);
  if (!S.me) H.notice('Sign in to see the others here.');
  { const k = K(); if (k) { hud.querySelectorAll('[data-key]').forEach(x => { x.textContent = k.name(k.get(x.dataset.key)); }); chatHint(); } }   // 18 Nov: the hints show the player's own keys
  let seenTips = false; try { seenTips = !!localStorage.getItem('rs-hub-tips2'); } catch (e) { }
  if (!seenTips) { const tips = hud.querySelector('.hub-tips'); tips.hidden = false; setTimeout(() => { tips.classList.add('gone'); setTimeout(() => { tips.hidden = true; }, 600); }, 9000); try { localStorage.setItem('rs-hub-tips2', '1'); } catch (e) { } }
  const held = document.activeElement; if (held && held !== document.body && held.blur && !held.matches?.('#game')) held.blur();   // a menu button must not keep the keyboard: Space is jump here
  $('#game')?.focus(); emit('on');
  if (STAFF_ON) { flying = false; game('HubStaff', isStaff() ? '1' : '0'); }   // R46: the game lets the Fly key work only after this
  queuePeers();
}
function left() {
  if (!H.on) return; H.on = false; H.wanted = false; flying = false;   // R46: the game ends fly itself on leaving
  root.classList.remove('hub'); hud.hidden = true; closeCard(); sayInput.blur(); gameNear = ''; H.me = { x: 0, y: 0, z: 0 }; setNear('');
  PR.here(false);
  clearTimeout(stopTimer); stopTimer = setTimeout(() => { if (!H.on) PR.stop(); }, 30000);
  H.peers.clear(); window.__stormTags(''); for (const [id, t] of tags) { t.el.remove(); tags.delete(id); }
  climbStop(); boardEl.hidden = true; hud.querySelector('.hub-places').hidden = true; roomList.hidden = true;
  emit('off');
}
S.on('signed-out', () => { PR.stop(); H.peers.clear(); });
S.on('inv', () => { if (PR.state === 'on') PR.refreshTicket(); });   // a new look: a fresh ticket shows it to the room
// Leaving on purpose: a quick dip to dark covers the runner going back to the pad.
H.exit = async (instant) => {
  if (!H.on) return;
  const c = $('#curtain');
  if (c && !instant) { c.classList.add('fast', 'on'); await new Promise(r => setTimeout(r, 140)); }
  game('HubExit'); left();
  if (c && !instant) { await new Promise(r => setTimeout(r, 120)); c.classList.remove('on'); }
};
let lastTravel = -Infinity;
const fromGame = e => e.source === window || (e.origin === location.origin && !!e.source && e.source === document.getElementById('game')?.contentWindow);   // 18 Nov hotfix: on the real site the game is in its own frame
addEventListener('message', e => {
  if (!fromGame(e)) return; const m = e.data && e.data.source === 'ranked-game' && e.data.event; if (!m) return;
  if (m.type === 'hub') { if (m.on) entered(); else left(); }
  else if (m.type === 'hub-me') {
    H.me = m; PR.move({ x: m.x, y: m.y, z: m.z, yaw: m.yaw, s: m.s, e: m.e }); emit('me', m);
    setNear(gameNear === H.near ? H.near : gameNear);
    if (climbFrom && m.y < 1 && Math.hypot(m.x - CLIMB.x, m.z - CLIMB.z) > 80) climbStop();   // back on the grass, far from the tower: that climb is over
    boardNear(m); findsCheck(m);
  }
  else if (m.type === 'hub-course') climb(m.at);
  else if (m.type === 'hub-near') { gameNear = m.id || ''; setNear(gameNear); }
  else if (m.type === 'hub-bounce') emit('bounce');
});
// The plains are built once the lobby stands, so they are there behind the menu.
let warm = 0; const warmUp = setInterval(() => { if (GM()?.ready && (game('HubWarm') || ++warm > 20)) { if (++warm > 6) clearInterval(warmUp); } }, 1500);
// 26 Nov (owner: the houses and trees popped in after the loading screen): game.js also asks for them when the game says
// 'loaded' and at ready, so they are built and drawn before the loading screen goes (game.js G.drawn); the game builds them once.
window.rsWarmHub = () => game('HubWarm');
// A run or a match starting anywhere takes you out of the station at once (the game does the same on its side).
setInterval(() => { if (H.on && (root.classList.contains('ingame') || !['idle', 'search'].includes(PL()?.state() || 'idle'))) { game('HubExit'); left(); } }, 200);

// ---------------------------------------------------------------- touch: a stick to walk, a button to jump (drag the view to look)
const stick = hud.querySelector('.hub-stick'), knob = stick.querySelector('i'), jumpBtn = hud.querySelector('.hub-jump');
const touch = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
stick.hidden = jumpBtn.hidden = !touch; if (touch) { hud.classList.add('touch'); sayInput.placeholder = 'Tap to chat'; }
let stickId = null, stickV = { x: 0, y: 0 }, stickTimer = 0, wantJump = false;
const sendStick = () => game('HubStick', JSON.stringify({ x: stickV.x, y: stickV.y, lookX: 0, lookY: 0, jump: wantJump, sprint: Math.hypot(stickV.x, stickV.y) > .92 })) && (wantJump = false);
function stickMove(e) {
  const r = stick.getBoundingClientRect(), max = r.width / 2 - 14; let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); const d = Math.hypot(dx, dy) || 1;
  if (d > max) { dx *= max / d; dy *= max / d; }
  knob.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`; stickV = { x: +(dx / max).toFixed(3), y: +(-dy / max).toFixed(3) };
}
stick.addEventListener('pointerdown', e => { e.preventDefault(); stickId = e.pointerId; try { stick.setPointerCapture(e.pointerId); } catch (x) { } stickMove(e); clearInterval(stickTimer); stickTimer = setInterval(sendStick, 80); sendStick(); });
stick.addEventListener('pointermove', e => { if (e.pointerId === stickId) stickMove(e); });
const stickEnd = e => { if (e.pointerId !== stickId) return; stickId = null; stickV = { x: 0, y: 0 }; knob.style.transform = ''; clearInterval(stickTimer); sendStick(); };
stick.addEventListener('pointerup', stickEnd); stick.addEventListener('pointercancel', stickEnd);
jumpBtn.addEventListener('pointerdown', e => { e.preventDefault(); wantJump = true; sendStick(); });

// ---------------------------------------------------------------- keys and clicks
// R27: the chat field names the player's own Chat key
const chatHint = () => { const k = K(); if (k && sayInput) sayInput.placeholder = k.get('chatKey') ? k.name(k.get('chatKey')) + ' to chat' : 'Chat'; };
addEventListener('rs-pref', chatHint);
const moveKey = e => ['up', 'down', 'left', 'right', 'up2', 'down2', 'left2', 'right2'].some(k => K()?.is(k, e));
addEventListener('keydown', e => {
  const keys = K(); if (!keys || keys.waiting()) return;
  if (keys.typingIn(e)) { if (e.key === 'Escape' && e.target === sayInput) { e.preventDefault(); e.stopPropagation(); sayInput.blur(); $('#game')?.focus(); } return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!H.on) {
    const nativeButton=(e.key==='Enter'||e.code==='Space')&&e.target?.closest?.('button, a, [role="button"]');
    if (!nativeButton&&!e.repeat&&moveKey(e)&&canEnter()) H.enter();
    return;
  }
  if (root.classList.contains('panel-open') || $('#overlay')?.children.length) return;   // a panel or a trade offer is up: its own keys
  // Space is jump and the movement keys walk: none of them may press a button of the page that happens to hold the keyboard.
  if ((e.code === 'Space' || keys.is('jumpKey', e) || moveKey(e)) && e.target?.closest?.('button, a, [role="button"]')) { e.preventDefault(); e.target.blur?.(); $('#game')?.focus(); }
  if (keys.is('chatKey', e) || (keys.get('chatKey') === 13 && e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) sayInput.focus(); return; }   // 18 Nov: the Chat key is a setting (default Enter, both Enter keys); R27: a held key opens it once
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if ($('#hubcard')) closeCard(); else if (!roomList.hidden) roomList.hidden = true; else H.exit(); return; }
  if (e.repeat) return;
  if (keys.is('useKey', e)) { e.preventDefault(); use(); return; }   // 18 Nov: the Use key is a setting (default E)
  if (isStaff() && keys.is('flyKey', e)) { e.preventDefault(); setFly(!flying); return; }   // R46: staff only
  if (isStaff() && keys.is('emoteModKey', e)) { e.preventDefault(); if (!PR.celebrate()) H.notice('Not connected to the lobby'); return; }
  const n = [1, 2, 3, 4].find(i => keys.is('emote' + i + 'Key', e)); if (n && !moveKey(e)) { game('HubEmote', EMOTES[n - 1][0]); return; }   // 18 Nov: the emote keys are settings (default 1-4)
}, true);
document.addEventListener('submit', e => { const f = e.target.closest?.('.hc-report'); if (f) { e.preventDefault(); sendReport(f); } });
document.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go && H.on) {   // the service allows one jump to a place every 10 s (it has no list of places): the page waits too
    hud.querySelector('.hub-places').hidden = true; $('#game')?.focus();
    if (performance.now() - lastTravel < 10500) { H.notice('Wait a moment before you travel again.'); return; }
    lastTravel = performance.now(); PR.travel(); game('HubTravel', go.dataset.go); return;
  }
  const room = e.target.closest('[data-room]');
  if (room && H.on) { roomList.hidden = true; joining = true; H.notice('Going to ' + roomName(room.dataset.room) + '…'); PR.join(room.dataset.room); $('#game')?.focus(); return; }
  const a = e.target.closest('[data-hub]')?.dataset.hub, em = e.target.closest('[data-emote]');
  if (em && H.on) { game('HubEmote', em.dataset.emote); $('#game')?.focus(); return; }
  if (!a) return;
  if (a === 'enter') H.enter(); else if (a === 'exit') H.exit(); else if (a === 'use') { use(); $('#game')?.focus(); }
  else if (a === 'card-close') closeCard();
  else if (a === 'places') { const list = hud.querySelector('.hub-places'); list.hidden = !list.hidden; roomList.hidden = true; }
  else if (a === 'rooms') { roomList.hidden = !roomList.hidden; hud.querySelector('.hub-places').hidden = true; if (!roomList.hidden) drawRooms(true); }
  else if (a === 'finds') { const left = FINDS.filter(f => !found.has(f[0])).map(f => f[1]); H.notice(left.length ? 'Still to find: ' + left.join(', ') : 'You found all ' + FINDS.length + '.'); $('#game')?.focus(); }
  else if (a === 'profile') { const p = H.peers.get(e.target.closest('[data-id]').dataset.id); if (p && H.on) playerCard(p); }
  else if (a === 'mute') {
    const b = e.target.closest('[data-id]'), id = b.dataset.id, p = H.peers.get(id), muteNow = !PR.isMuted(id);
    if (muteNow) PR.mute(id); else PR.unmute(id);
    b.textContent = muteNow ? 'Unmute' : 'Mute'; b.setAttribute('aria-pressed', String(muteNow));
    const t = tags.get('p:' + id); if (muteNow && t) { const bb = t.el.querySelector('.tag-bubble'); if (bb) bb.hidden = true; }
    if (p) nameTag('p:' + id);
  }
  else if (a === 'friend') {
    const id = e.target.closest('[data-id]').dataset.id, p = H.peers.get(id);
    api.addFriend(id).then(() => { if (p) playerCard(p, 'Friend request sent.'); }, x => { if (p) playerCard(p, x.message); });
  }
  else if (a === 'duel') {   // a 1v1 with a friend: the lobby's friend challenge (Custom mode), first to 3
    const id = e.target.closest('[data-id]').dataset.id, p = H.peers.get(id);
    api.challenge(id, MN()?.mode?.() === 'Blitz' ? 'blitz' : 'normal').then(() => { closeCard(); H.notice('1v1 sent to ' + (p?.n || 'your friend') + '. It starts when they accept.'); }, x => { if (p) playerCard(p, x.message); });
  }
  else if (a === 'report-open') { const p = H.peers.get(e.target.closest('[data-id]').dataset.id); if (p) reportForm(p); }
  else if (a === 'report-cancel') e.target.closest('.hc-report')?.remove();
  else if (a === 'wave') { closeCard(); game('HubEmote', 'wave'); $('#game')?.focus(); }
});
// No browser menu on a right click over the game: the right button turns the view (owner: "the right click is a bit annoying").
addEventListener('contextmenu', e => { if (e.target.closest?.('#game') || (H.on && !K()?.typingIn(e))) e.preventDefault(); });
// Typing anywhere on the page (a panel's search box, the report form) must not walk the runner.
document.addEventListener('focusin', e => { if (H.on && e.target !== sayInput && K()?.typingIn(e)) game('HubTyping', '1'); });
document.addEventListener('focusout', e => { if (H.on && e.target !== sayInput && K()?.typingIn(e)) game('HubTyping', '0'); });
if (new URLSearchParams(location.search).has('hub')) { const t = setInterval(() => { if (H.on) clearInterval(t); else H.enter(); }, 800); }

// ---------------------------------------------------------------- the mouse: the game looks around with it; the page gets it back when it needs it
let cursorFree = null;
setInterval(() => {
  if (!H.on) { cursorFree = null; return; }
  const free = !!($('#hubcard') || $('#overlay')?.children.length || !hud.querySelector('.hub-places').hidden || !roomList.hidden || root.classList.contains('panel-open') || document.activeElement === sayInput);
  if (free !== cursorFree) { cursorFree = free; game('HubCursor', free ? '1' : '0'); }
}, 150);
// Alt gives the cursor back for as long as it is held (the game reads the key). Browsers also take a lone Alt as "go to
// the browser's own menu", which would take the keyboard away from the game: not while you are in the lobby.
for (const type of ['keydown', 'keyup']) addEventListener(type, e => { if (H.on && e.key === 'Alt' && !K()?.typingIn(e)) e.preventDefault(); }, true);
addEventListener('keydown', e => {
  if (!H.on || K()?.waiting() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const typing = K()?.typingIn(e);
  if (!typing && !root.classList.contains('panel-open') && !$('#overlay')?.children.length && window.__keys?.is('placesKey', e)) {   /* R27: not under an open panel or a trade offer */   /* 18 Nov: the Places key is a setting (default M) */ const list = hud.querySelector('.hub-places'); list.hidden = !list.hidden; roomList.hidden = true; e.preventDefault(); }
});
