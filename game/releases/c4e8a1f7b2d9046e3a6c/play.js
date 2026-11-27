// Everything after the menu: ranked and friendly series, practice, pause and the HUD. The screens and their look are
// menu-game's (the match sheets, the vote and the wheel, the round result, Victory / Defeat with the Elo count-up, the
// practice cards, the pause menu, the keystrokes box). storm-release-1117: every match is the lobby's (ranked.js on the
// real lobby path, exactly as the old live page); nothing here decides a round, a winner or an Elo, and there are no
// stand-in opponents. Practice is unchanged (the build's own runs, on this device).
//   - Match found: the lobby's 30 s (ready_deadline); the opponent stays hidden until you accept (the lobby's rule); the
//     Normal/Blitz vote while the lobby has it open; the wheel when the lobby says modeHow 'wheel'.
//   - Get ready: the lobby's 10 s to the round (started), Skip (both skip: sooner), chat (the lobby allows it until the
//     round starts and after the series).
//   - The round: the build runs it; your metres from the build, theirs from the room's 'score' messages. Crash first
//     and you wait for theirs ("Run saved · Waiting for ..."); the build ends a run that passes theirs ("Passed").
//   - Between rounds and at the end: the lobby's results (rounds, roundWins, winner, deltas, ratings).
//   - Pause: the menu over the running game (no pause in a ranked round, as live); Forfeit asks first, then the lobby's
//     forfeit route. Leaving the page mid-round forfeits it with a beacon, as live.
import { api } from './api.js';
import { S, refreshMe, refreshProfile } from './session.js';
import { createRanked } from './ranked.js';
import { renderPlayerName, badgeSnapshot } from './badges.js';
import { shownRank, progress } from './ranks.js';
import { characterOf } from './characters.js';
import { on } from './features.js';
import { decodeLevel, encodeLevel, bestFor, withRun } from './level-code.js';
const $ = s => document.querySelector(s);
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));
const MN = () => window.__menu, GM = () => window.__game;
const P = window.__play = {};
const fmt = n => Math.round(n || 0).toLocaleString();
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ESC[c]);

let state = 'idle';            // idle, search, found, match, practice, result, leaving
let PR = null, paused = false, timers = [], tick = 0, practiceSerial = 0, practiceStarting = false;
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const clear = () => { timers.forEach(clearTimeout); timers = []; clearInterval(tick); rivalStop(); };   // R36: and the ghost
P.state = () => state;

// ---------------------------------------------------------------- the lobby path (ranked.js) and the build (game.js)
const gamePort = { go: c => GM()?.ranked.go(c), target: (id, m) => GM()?.ranked.target(id, m), leave: () => GM()?.ranked.leave(), listen: fn => { const t = setInterval(() => { if (GM()?.ranked) { clearInterval(t); GM().ranked.listen(fn); } }, 50); } };
const R = createRanked({ api, lobbySocket: S.socket, game: gamePort, me: () => S.me?.id, rivalPose: () => on('rivalGhost'), wsTicket: () => api.wsTicket() });   // R36: lane + y on progress while the ghost is on
P.ranked = R;
addEventListener('pagehide', () => { try { R.beaconForfeit(); } catch (e) { } });

// ---------------------------------------------------------------- the curtain
async function cover(fn, fast) {
  const c = $('#curtain'); c.classList.toggle('fast', !!fast); c.classList.add('on'); await wait(fast ? 130 : 260);
  try { await fn(); } catch (e) { console.warn(e); }
  c.classList.remove('on'); await wait(fast ? 160 : 320);
}

// ---------------------------------------------------------------- players, as the lobby says them
const WORD = /^[A-Za-z0-9_-]{1,24}$/;
const rankImg = t => 'ranks/' + (t === 'Grand Champion' || t === 'Grand Master' ? 'grand-champion-ruby-v1.webp' : (['Bronze', 'Silver', 'Gold', 'Diamond', 'Champion'].includes(t) ? t : 'Unranked') + '.png');
const looks = new Map();   // player id -> {skin, back, aura, head, trail} (GET /api/shop/look/:id: owned items only; trail: R69)
function lookOf(id) {
  if (!id || id === 'opponent') return null;
  if (!looks.has(id)) { looks.set(id, null); api.playerLook(id).then(l => { looks.set(id, l); if (M && state !== 'match') redraw(); }).catch(() => { }); }
  return looks.get(id);
}
// R69 (owner, 21 Nov: "make sure the accept screen looks fine with all that stuff"): the cards draw every slot: cape or
// wings, aura, trail, hat. A lobby without the trail slot keeps a trail in `aura`: it is read as the trail there.
const TRAIL_LOOPS = new Set(['lane-echo', 'step-ripple', 'rail-sparks']);
const HEADLESS = new Set(['headless', 'headless-holly']);   // R69: hats that take the head away (the card uses the headless runner picture); plain Headless draws no hat
function person(p) {   // a lobby player -> what the match sheets draw
  const mine = p.id === S.me?.id, l = mine ? { skin: S.skin, back: S.inv?.equipped || 'none', aura: S.inv?.aura || 'none', head: S.inv?.head || 'none', trail: S.inv?.trail } : lookOf(p.id);
  const a0 = l?.aura || 'none', legacyTrail = TRAIL_LOOPS.has(a0) && !l?.trail;
  return { ...badgeSnapshot(p), id: p.id, name: p.name, elo: p.rating, tier: p.anonymous ? 'Unranked' : shownRank(p), me: mine, hidden: !!p.anonymous,
    character: characterOf(l?.skin), back: l?.back || 'none', aura: legacyTrail ? 'none' : a0, trail: legacyTrail ? a0 : (l?.trail || 'none'), head: on('headSlot') && WORD.test(l?.head || '') ? l.head : 'none' };
}
const plainSrc = p => `art/characters/${p.character || 'nova'}.png`;
// 18 Nov (owner: "the accept screen is messed up like the aura looks bad"): the two trails (Lane Echo, Step Ripple) are
// motion effects; as a still on the match cards Lane Echo is a washed-out second runner beside the real one. The cards
// show the runner without a trail; capes, hats and the real auras (bats, petals) stay.
// Then (owner: "youre gonna fix the bats looking weird like the auras looking weird"): no aura of any kind on the match
// cards: an aura is a moving effect and its still (bats frozen in the air, a pale copy, rings) reads as a mistake there.
// R44 (20 Nov, owner: "no we need auras" / "the auras you had were good just the bats i noticed were messed up"): back to
// the game's own rendered look WITH the aura (art/fronts/<character>/<cape>__<aura>.webp) for every aura that has one;
// the Bat aura alone uses the picture without the aura plus bats moving around it (gx.css "gx-bat"), so none hang frozen.
// An aura id with no rendered picture: the runner without an aura (no imitation).
// R45 (20 Nov, owner: "it just doesnt look like the way it is in game ... auras we need to work on"; he rejected both a
// page-drawn imitation and the game's still pictures): every aura is a short MOVING loop rendered by the game's own aura
// code (storm-release-1117/r45: R45Pictures.Loops in the editor, loops.py): art/aura-loops/<character>/<aura>.webp, 2 s
// at 24 fps, transparent, on the card's own framing (the front camera of art/fronts, the runner standing in the same idle
// pose), cut to one box per aura (gx.css .gx-aura-<aura>, from r45/aura-loops/boxes.json). It lies over the runner picture
// WITHOUT an aura (art/fronts/<character>/<cape>__none.webp); what passes behind the runner is already hidden in the loop.
// Lane Echo: a lane-change echo once a second (left, then right) as the game draws it; Step Ripple: rings at the feet in a
// step rhythm. Potato / reduced motion: the loop's first frame (<aura>-still.webp).
// 20 Nov (main chat): the owner has NOT approved auras on the cards yet: all of it sits behind the switch cardAuras
// (features.js on for the preview, release/make.mjs off) until he does.
const LOOP_AURAS = new Set(['bat-black', 'sakura', 'lane-echo', 'step-ripple', 'snow-globe', 'rail-sparks', 'astral']);   // astral-c: + astral   // R69: + snow-globe, rail-sparks
const LOOP_CHARS = new Set(['ace', 'dash', 'finn', 'ghoul', 'grim', 'hex', 'milo', 'moss', 'nova', 'pulse', 'remy', 'scout']);   // art/aura-loops/<character>
const shownAura = () => 'none';   // the runner picture never carries an aura now (the loop does)
const lookSrc = p => { const b = WORD.test(p.back || '') ? p.back : 'none'; return `art/${HEADLESS.has(p.head) ? 'headless/fronts' : 'fronts'}/${p.character || 'nova'}/${b}__${shownAura(p)}.webp`; };
// R69: when a picture is missing: the headless one -> the runner's own; a cape with no card picture (clover, storm-bolt,
// ember, frost were sold before the card had pictures for them) -> the Locker's picture of it -> the plain runner
const lookFallback = p => { const b = WORD.test(p.back || '') ? p.back : 'none', ch = p.character || 'nova'; return [HEADLESS.has(p.head) ? `art/fronts/${ch}/${b}__none.webp` : '', b !== 'none' ? `art/looks/${ch}/${b}__none.webp` : '', plainSrc(p)].filter(Boolean).join('|'); };
const nextSrc = "const l=(this.dataset.fb||'').split('|');const n=l.shift();this.dataset.fb=l.join('|');if(n)this.src=n;else this.onerror=null";
// R69: the hat as its own layer over the runner picture (art/hat-layers/fronts/<hat>.webp: the hat alone, rendered by the game
// from the card's own camera; one picture per hat, since every character has the same body)
const gxHat = p => p.head && p.head !== 'none' && p.head !== 'headless' && WORD.test(p.head) ? `<img class="gx-hat" src="art/hat-layers/fronts/${p.head}.webp" alt="" aria-hidden="true" onerror="this.remove()">` : '';   // R16: WebP, 600x800 (drawn up to 468 CSS px tall); the screen shows only its two runners
const gxAuraLoop = (p, id = p.aura) => {
  const ch = p.character || 'nova'; if (!on('cardAuras') || !LOOP_AURAS.has(id) || !LOOP_CHARS.has(ch)) return '';
  const base = `art/aura-loops/${ch}/${id}`, still = document.documentElement.classList.contains('potato');
  return `<span class="gx-aura gx-aura-loop" data-aura="${id}" aria-hidden="true"><picture><source media="(prefers-reduced-motion: reduce)" srcset="${base}-still.webp"><img class="gx-aura-${id}" src="${base}${still ? '-still' : ''}.webp" alt="" onerror="this.closest('.gx-aura').remove()"></picture></span>`;
};
const gxTrailLoop = p => TRAIL_LOOPS.has(p.trail) ? gxAuraLoop(p, p.trail) : '';   // R69: the trail's own loop, under the aura's
function gxPlayer(p, side, o = {}) {
  const hidden = !!p.hidden;
  const stage = hidden ? `<span class="gx-look"><img class="gx-char mystery" src="art/characters/nova.png" alt=""><span class="gx-mystery" aria-label="Opponent hidden until you accept">?</span></span>`
    : `<span class="gx-look"><img class="gx-char${o.dim ? ' dim' : ''}" src="${lookSrc(p)}" data-aura="${shownAura(p)}" data-fb="${lookFallback(p)}" alt="" onerror="${nextSrc}">${gxHat(p)}${gxTrailLoop(p)}${gxAuraLoop(p)}</span>${o.say ? `<span class="gx-bubble" role="status">${esc(o.say)}</span>` : ''}`;
  return `<div class="gx-player gx-${side}${o.dim ? ' is-dim' : ''}${hidden ? ' is-hidden' : ''}${p.me ? ' gx-me' : ''}" data-pn="${esc(p.name)}"><div class="gx-stage">${stage}</div>
    <strong class="gx-name">${hidden ? '???' : renderPlayerName(p)}</strong>
    <span class="gx-rank">${hidden ? '<img src="ranks/Unranked.png" alt="">??? · ???? Elo' : `<img src="${rankImg(p.tier)}" alt="">${esc(p.tier)} · ${fmt(p.elo)} Elo`}</span>${o.child || ''}</div>`;
}

// ---------------------------------------------------------------- the series as the lobby says it
// M: { v (the newest view), mine, theirs (persons), say, dots, voted, spun }
let M = null;
const myId = () => S.me?.id;
const oppOf = v => (v.players || []).find(p => p.id !== myId()) || { id: 'opponent', name: 'Opponent', anonymous: true };
const subOf = v => window.__custom?.isCustom(v) ? window.__custom.sub(v) : (v.mode === 'friendly' ? 'Unranked 1v1' : v.mode === 'coins' ? 'Coins 1v1' : 'Ranked duel') + ' · first to ' + (v.winsRequired || 3) + (v.blitz === true ? ' · Blitz' : v.blitz === false ? ' · Normal' : v.mode === 'coins' ? ' · Coins' : '');
function score(v) { const o = oppOf(v); return [v.roundWins?.[myId()] || 0, v.roundWins?.[o.id] || v.roundWins?.opponent || 0]; }
function dots(v) { return (v.rounds || []).filter(r => ['round_complete', 'complete', 'void'].includes(r.status) && (r.winner || r.status === 'round_complete')).map(r => !r.winner ? 'd' : r.winner === myId() ? 'w' : 'l'); }
const gxScore = v => { const [a, b] = score(v); return `<div class="gx-score"><b>${a}<i>–</i>${b}</b><ol class="gx-dots" aria-label="Rounds">${dots(v).map((d, i) => `<li class="${d}" title="Round ${i + 1}"></li>`).join('')}</ol></div>`; };
const serverNow = () => Date.now() + R.offset;

// R38 (19 Nov): the series was accepted on another page of this account (ranked.js R.elsewhere): this page plays none of
// it; its match card goes and the menu says where the match is.
function playedElsewhere() {
  R.done(); clear(); closePause(); state = 'idle'; M = null; $('#overlay').innerHTML = ''; $('#hud').innerHTML = ''; root.classList.remove('ingame'); ingame(false); MN()?.setPlay('idle');
  MN()?.notice?.('This match is being played in another tab or on another device.');
}
R.on('view', v => {
  if (!S.me) return;
  if (R.elsewhere?.(v)) { if (M && M.series === (v.seriesId || v.id)) playedElsewhere(); return; }
  if (state === 'practice' || state === 'leaving') { if (['ready', 'running'].includes(v.status)) { /* a match while practising: the lobby wins */ P.exit(() => R.take(v)); } return; }
  if (v.status === 'cancelled') { if (M && M.v.id === v.id) cancelled(v); return; }
  if (!M || M.series !== (v.seriesId || v.id)) { if (!['ready', 'running'].includes(v.status)) { if (state === 'result' && M) { M.v = v; drawResult(); } return; } startSeries(v); }
  const before = M.v; M.v = v;
  if (v.status === 'ready') { state = 'found'; MN().setPlay('found'); renderFound(); return; }
  if (v.status === 'running') {
    enterMatch();
    const startedRun = GM()?.rankedRun && GM()?.matchId === v.id;
    // skipfix (26 Nov, players: "I hear the game playing and me dying, but I see this until the round is over"): a round this
    // page has already started (M.went) never gets its countdown card again. A late answer (the Skip request's own answer after
    // the lobby's socket word, its clock from before the start) still said "not started": the card came back over the run and
    // getReady sent the game back to the lobby in the middle of it.
    if (serverNow() < v.started && M.went !== v.id) { if (before.id !== v.id || !$('.gx-sheet') || before.status !== 'running') getReady(v); else drawGetReady(v); }
    else if (!startedRun && !v.results?.[myId()]) { /* ranked.js starts the round; the overlay goes as the run begins */ }
    if (v.results?.[myId()] && !v.results?.[oppOf(v).id]) waitPill(v);
    roundOnScreen();
    return;
  }
  if (['complete', 'void'].includes(v.status)) seriesOver(v);
});
R.on('round-start', v => { if (!M || M.v.id !== v.id) return; M.went = v.id; clearInterval(tick); if (paused) closePause(); $('#overlay').innerHTML = '';   /* R56: a menu opened in the countdown never covers the run */ M.opp = 0; hud(); matchLoop(); rivalStart(v); roundOnScreen(); });
// skipfix guard: whenever the page learns that its run of this round is going (the game is in this round's run, no result of
// yours yet: on 'round-start', on each view and on each frame of the run), every between-rounds and menu layer is closed,
// whatever drew it: the round / match card, the mode wheel, a Menu panel opened before the run (a pause of THIS run, PB.live,
// stays: R56), a menu panel, and the menu itself (the page's in-game state). Nothing is drawn; it only takes away.
function roundOnScreen() {
  const v = M?.v, g = GM();
  if (!v || state !== 'match' || !g?.rankedRun || !g.inRun || g.matchId !== v.id || v.results?.[myId()]) return;
  if ($('#overlay').firstChild) { clearInterval(tick); $('#overlay').innerHTML = ''; }
  for (const w of document.querySelectorAll('.rs-wheel')) w.remove();
  if (paused && !PB.live) closePause();
  if (root.classList.contains('panel-open')) MN().closePanel();
  if (!root.classList.contains('ingame')) root.classList.add('ingame');
}
R.on('frame', f => { roundOnScreen(); try { window.dispatchEvent(new CustomEvent('rs:frame', { detail: { ...f, matchId: M?.v?.id || null } })); } catch (e) { } });
R.on('room', m => { if (m.type === 'score' && M && m.matchId === M.v.id && m.playerId !== myId()) { M.opp = Math.max(M.opp || 0, Math.round(m.meters || 0)); drawHud(); } });
R.on('room', m => rivalRoom(m));   // R36

// ---------------------------------------------------------------- R36: the other runner, drawn in your world
// The game draws the ghost itself (StormRivals on 'Storm edition': RivalsSet, RivalFrame, RivalDone, RivalsClear; the
// Settings choice ghost / marker / off is the game's, from keys.js RivalsShow). This page only says where they are, ten
// times a second, from what the room tells it: their metres ('score', about every 2 s), and from rooms with RIVAL_STATE=on
// their lane and height on that 'score' and each key the room accepted from them ('rival': L/R lane, U jump, D roll).
// Between two words the metres go on at their last speed (never backwards, at most 2.5 s past the last word); without the
// rooms part the ghost runs in the middle lane. Nothing of this reaches the room or decides anything.
var RV = { on: false };   // var: clear() may run before this line is reached
const storm = (method, value) => { try { GM()?.instance?.SendMessage('Storm edition', method, typeof value === 'string' ? value : JSON.stringify(value)); } catch (e) { } };
function rivalStart(v) {
  rivalStop();
  if (!on('rivalGhost') || !M || state !== 'match') return;
  const op = person(oppOf(v));
  Object.assign(RV, { on: true, mid: v.id, opId: op.id, id: 'rival-' + String(op.id || 'opponent').slice(0, 40), t0: performance.now(), m: 0, at: 0, speed: 0, shown: 0, lane: 0, y: 0.8, baseY: 0.8, act: null, done: false, frames: 0 });
  storm('RivalsSet', { rivals: [{ id: RV.id, name: op.hidden ? 'Opponent' : op.name || 'Opponent', character: op.character || 'nova', team: 1 }], show: window.__keys?.get('rivals') || 'ghost' });
  RV.timer = setInterval(rivalTick, 100);
}
function rivalStop() { if (!RV || !RV.on) return; clearInterval(RV.timer); RV.on = false; storm('RivalsClear', ''); }
function rivalRoom(m) {
  if (!RV || !RV.on || !m || m.matchId !== RV.mid || m.playerId === myId()) return;
  const now = performance.now();
  if (m.type === 'score' && Number.isFinite(m.meters)) {
    if (RV.at && m.meters >= RV.m && now > RV.at) RV.speed = Math.min(60, (m.meters - RV.m) / ((now - RV.at) / 1000));
    else if (!RV.at) RV.speed = Math.min(60, m.meters / Math.max(1, (now - RV.t0) / 1000));
    RV.m = Math.max(RV.m, m.meters); RV.at = now;
    if (Number.isInteger(m.lane) && m.lane >= -1 && m.lane <= 1) RV.lane = m.lane;
    if (Number.isFinite(m.y)) RV.baseY = m.y;
  } else if (m.type === 'rival' && typeof m.key === 'string') {
    if (m.key === 'L') RV.lane = Math.max(-1, RV.lane - 1);
    else if (m.key === 'R') RV.lane = Math.min(1, RV.lane + 1);
    else if (m.key === 'U') RV.act = { clip: 'jump', at: now, s: 0.75 };
    else if (m.key === 'D') RV.act = { clip: 'roll', at: now, s: 0.55 };
  }
}
function rivalTick() {
  if (!RV.on || !M || M.v.id !== RV.mid || state !== 'match') return rivalStop();
  const now = performance.now(), res = M.v.results?.[RV.opId];
  if (res && !RV.done) { RV.done = true; RV.m = Math.max(0, +res.meters || 0); RV.shown = RV.m; }
  if (!RV.done) RV.shown = Math.max(RV.shown, RV.m + (RV.at ? RV.speed * Math.min(2.5, (now - RV.at) / 1000) : 0));
  RV.y += (RV.baseY - RV.y) * 0.5;
  let clip = 'run', phase = 0, y = RV.y;
  const a = RV.act, u = a ? (now - a.at) / 1000 / a.s : 1;
  if (a && u < 1 && !RV.done) { clip = a.clip; phase = u; if (a.clip === 'jump') y += 15 * Math.sin(Math.PI * u); } else RV.act = null;
  storm('RivalFrame', { id: RV.id, t: +((now - RV.t0) / 1000).toFixed(3), m: RV.shown, y, lane: RV.lane, clip, phase, hx: false, x: 0, hz: false, z: 0 });
  RV.frames++;
  if (RV.done) { storm('RivalDone', { id: RV.id, m: RV.m, t: 0 }); clearInterval(RV.timer); }
}
P.rival = () => ({ on: RV.on, frames: RV.frames || 0, m: RV.shown || 0, lane: RV.lane || 0, done: !!RV.done });   // tests
R.on('notice', t => MN()?.notice?.(t));

R.on('connection', event => {
  let box = document.querySelector('#hud [data-room-contact]');
  if (event.state === 'clear' || M?.v?.id !== event.id) { if (box?.dataset.round === event.id) box.remove(); return; }
  if (!box) {
    box=document.createElement('div'); box.className='banner glass'; box.dataset.roomContact='1';
    box.setAttribute('role','status'); $('#hud').appendChild(box);
  }
  box.dataset.round=event.id;
  box.textContent=event.state==='stopped' ? 'Run stopped. Waiting for the room’s result. ' : 'Reconnecting · checking your run… ';
  const check=document.createElement('button'); check.type='button'; check.textContent='Check connection';
  check.onclick=()=>R.recheckConnection(); box.appendChild(check);
});

R.on('upload-error', e => MN()?.notice?.('Saving run interrupted: ' + e.message));
R.on('recovering', n => { if (n === 2) MN()?.notice?.('Starting your round again. If your game crashes, reload the page: your run keeps the distance you reached.'); });
S.on('match-chat', m => { if (!M || !m.message) return; const mine = m.message.player_id === myId(); if (!mine && chatMuted()) return; say(m.message.name, m.message.text); });
S.on('signed-out', () => { if (state !== 'idle') { R.done(); clear(); closePause(); state = 'idle'; M = null; $('#overlay').innerHTML = ''; $('#hud').innerHTML = ''; root.classList.remove('ingame'); ingame(false); MN()?.setPlay('idle'); } });
// on load: a match you are already in (a reload in the middle) is taken up again, as live
S.on('signed-in', () => { R.status().catch(() => { }); });

function startSeries(v) {
  clear(); closePause(); MN().closePanel();
  M = { series: v.seriesId || v.id, v, say: {}, voted: null, spun: false, first: v.id, opp: 0 };
  if (v.status === 'ready' && v.modeVote?.open && !v.modeVote.mine) { const want = MN().mode() === 'Blitz' ? 'blitz' : 'normal'; M.voted = want; R.vote(want).catch(() => { }); }
}
function enterMatch() { if (state === 'match') return; state = 'match'; root.classList.add('ingame'); MN().closePanel(); MN().setPlay('idle'); ingame(true); }
P.refreshCard = () => { if (M && state === 'found') renderFound(); };   // 18 Nov: custom.js, when the room learns its series after the card was drawn
function redraw() { if (!M) return; if (state === 'found') renderFound(); else if (state === 'match' && serverNow() < M.v.started) drawGetReady(M.v); else if (state === 'result') drawResult(); }

// ---------------------------------------------------------------- queue, match found, accept
P.queue = async (mode) => {
  if (state === 'search') return P.cancel();
  if (state !== 'idle' || !S.me) return;
  if (mode === 'Custom' && on('customGames')) return on('customRooms') && window.__custom ? window.__custom.open() : customPanel();   // the room-code game (custom.js); off: a friend challenge
  if (!['Normal', 'Blitz', 'Coins'].includes(mode)) mode = 'Normal';
  MN().closePanel(); $('#overlay').innerHTML = '';
  try {
    const q = await R.status().catch(() => null);
    if (q && typeof q.oneQueue === 'boolean') window.__modes?.setOne?.(q.oneQueue);   // 18 Nov: the picker shows what the lobby does (one queue = one "Ranked" choice, the mode by vote)
    if (q && q.cooldownUntil > Date.now()) { const left = Math.ceil((q.cooldownUntil - Date.now()) / 1000); MN().setPlay('cooldown', left, 'Queue cooldown'); later(() => { if (state === 'idle') MN().setPlay('idle'); }, 2400); return; }
    if (q?.match && ['ready', 'running'].includes(q.match.status)) return;   // taken up by the view
    state = 'search'; const t0 = Date.now();
    const draw = () => { if (state === 'search') MN().setPlay('search', Math.floor((Date.now() - t0) / 1000)); }; draw(); tick = setInterval(draw, 1000);
    // as live: one queue on (few players online) -> 'any' and the mode is voted; else the mode you picked
    await R.queue(q?.oneQueue ? 'any' : mode === 'Blitz' ? 'blitz' : mode === 'Coins' ? 'coins' : 'normal');
  } catch (e) { clear(); state = 'idle'; MN().setPlay('cooldown', 0, e.message); later(() => { if (state === 'idle') MN().setPlay('idle'); }, 2600); }
};
R.on('queue', q => { if (state === 'search' && q && q.queued === false && !q.match) { clear(); state = 'idle'; MN().setPlay('idle'); } });
P.cancel = async () => { clear(); state = 'idle'; MN().setPlay('idle'); $('#overlay').innerHTML = ''; try { await R.cancel(); } catch (e) { } };
P.takeView = v => R.take(v);   // a challenge accepted from Friends or the bell
// 18 Nov, after the release (owner on the live site: the accept screen "flickers a bunch"): a match card used to be built
// again from nothing on every update from the lobby (each vote, each Ready, each chat line): the whole screen faded in
// again, both runners slid in again and their pictures were loaded again (11 times in 8 s in a two-player replay).
// Now a card that is already on screen (same key) stays; only its small parts that differ are swapped.
const CARD_PARTS = ['.gx-sub', '.gx-title', '.gx-left .gx-look', '.gx-right .gx-look','.gx-left .gx-ready', '.gx-right .gx-ready', '.gx-left .gx-dist', '.gx-right .gx-dist', '.gx-left .gx-bubble', '.gx-right .gx-bubble', '.gx-score', '.rs-vote', '.gx-foot', '.gx-chatbar'];
function card(html, key) {
  const host = $('#overlay'), cur = host.firstElementChild;
  if (!cur || !cur.classList.contains('gx-overlay') || cur.dataset.card !== key) { host.innerHTML = html; if (host.firstElementChild) host.firstElementChild.dataset.card = key; return; }
  const t = document.createElement('template'); t.innerHTML = html; const next = t.content.firstElementChild; if (!next) return;
  for (const sel of CARD_PARTS) {
    const a = cur.querySelector(sel), b = next.querySelector(sel);
    if (a && b) {
      if (sel === '.gx-chatbar') { if (a.className !== b.className) a.className = b.className; continue; }   // never replace a field someone is typing in
      if (sel === '.gx-foot' && b.dataset.k) { if (a.dataset.k !== b.dataset.k) a.replaceWith(b); continue; }   // the accept bar keeps counting; swapped only when its kind changes
      if (a.outerHTML !== b.outerHTML) a.replaceWith(b);
    } else if (a && !b) a.remove();
    else if (!a && b) {
      const side = sel.startsWith('.gx-left') ? '.gx-left' : sel.startsWith('.gx-right') ? '.gx-right' : '';
      if (sel.endsWith('.gx-bubble')) cur.querySelector(side + ' .gx-stage')?.appendChild(b);
      else if (side) cur.querySelector(side)?.appendChild(b);
      else if (sel === '.rs-vote') cur.querySelector('.gx-foot')?.before(b);
      else cur.querySelector('.gx-sheet')?.appendChild(b);
    }
  }
}
function renderFound() {
  const v = M.v, me = person((v.players || []).find(p => p.id === myId()) || S.me), op = person(oppOf(v));
  const accepted = (v.ready || []).includes(myId()), theirs = (v.ready || []).some(id => id !== myId());
  clearInterval(tick);
  const chip = (ok) => `<span class="gx-ready${ok ? ' on' : ''}">${ok ? 'Ready' : 'Accepting…'}</span>`;
  const mv = v.modeVote, cur = mv?.mine || M.voted;
  const vote = mv?.open ? `<div class="rs-vote" role="group" aria-label="Vote for the match mode"><span class="rs-vote-k">Vote the mode</span><div class="rs-vote-row">${[['normal', 'Normal'], ['blitz', 'Blitz']].map(([x, l]) => `<button type="button" class="rs-vote-b${cur === x ? ' on ' + x : ''}" data-vote="${x}">${l}</button>`).join('')}</div></div>` : '';
  const left = () => Math.max(0, (v.ready_deadline || 0) - serverNow());
  const foot = accepted ? `<span class="gx-wait">Waiting for ${op.hidden ? 'your opponent' : esc(op.name)}…</span>`
    : `<div class="gx-accept-time" id="gx-acc"><span>Accept in ${Math.ceil(left() / 1000)}s</span><i><b style="width:100%"></b></i></div><button class="gx-btn gx-primary" data-pa="accept">Accept</button><button class="gx-btn gx-quiet" data-pa="decline">Decline</button>`;
  card(`<div class="gx-overlay" role="dialog" aria-modal="true" aria-label="Match found"><section class="gx-sheet">
    <header class="gx-head"><span class="gx-sub">${subOf(v)}</span><h2 class="gx-title">Match found</h2></header>
    <div class="gx-duel">${gxPlayer(me, 'left', { child: chip(accepted), say: M.say[me.name] })}<span class="gx-vs" aria-hidden="true">VS</span>${gxPlayer(op, 'right', { child: chip(theirs), say: M.say[op.name] })}</div>
    ${vote}<footer class="gx-foot" data-k="${accepted ? 'wait' : 'accept'}">${foot}</footer>${v.mode === 'friendly' ? chatBar() : ''}</section></div>`, 'found:' + (v.seriesId || v.id) + ':' + (op.hidden ? 'hidden' : 'shown'));
  tick = setInterval(() => {
    const ms = left(), bar = $('#gx-acc b'), lab = $('#gx-acc span');
    if (bar) bar.style.width = Math.max(0, Math.min(100, ms / 150)) + '%';   // full until 15 s are left, as on the site
    if (lab) lab.textContent = 'Accept in ' + Math.ceil(ms / 1000) + 's';
  }, 100);
}
function cancelled(v) {
  clear(); R.done(); const mineAccepted = (v.ready || []).includes(myId());
  if (v.cancelReason === 'no-load') {
    closePause(); GM()?.lobby?.();
    state = 'idle'; M = null; $('#overlay').innerHTML = ''; root.classList.remove('ingame'); ingame(false);
    MN().setPlay(v.missedLoad || v.mode === 'friendly' ? 'idle' : 'requeue');
    MN().notice(v.missedLoad ? "Your game didn't load. Match cancelled, no Elo change." : "Opponent didn't load. Match cancelled, no Elo change.");
    return;
  }
  state = 'idle'; M = null; $('#overlay').innerHTML = ''; root.classList.remove('ingame'); ingame(false);
  MN().setPlay('cooldown', mineAccepted ? 0 : 30, mineAccepted ? 'Opponent did not accept' : 'Match not accepted'); later(() => { if (state === 'idle') MN().setPlay('idle'); }, 2600);
}
P.accept = async () => { if (!M || state !== 'found') return; try { await R.accept(); } catch (e) { MN().notice(e.message); } };
// 18 Nov (R29 found it): the lobby's "match cancelled" can arrive BEFORE the decline request answers; M is then already
// gone and reading M.v threw (an error popup on the page). The match is taken before the wait.
async function decline() { if (!M) return; const v = M.v; try { await R.decline(); } catch (e) { MN().notice(e.message); } if (M && M.v && M.v.id === v.id && state === 'found') cancelled({ ...M.v, ready: [] }); }
async function wheel(v) {   // the site's mode wheel, when the lobby says the wheel decided
  const w = document.createElement('div'); w.className = 'rs-wheel'; w.innerHTML = '<span>The wheel decides</span><b></b>'; ($('.gx-sheet') || document.body).appendChild(w);
  const b = w.querySelector('b'), t0 = performance.now(); let k = 0;
  while (performance.now() - t0 < 1800) { b.textContent = k++ % 2 ? 'Blitz' : 'Normal'; await wait(60 + k * 7); }
  b.textContent = v.blitz ? 'Blitz' : 'Normal'; w.classList.add('done'); await wait(800); w.remove();
}
document.addEventListener('click', e => { const v = e.target.closest('[data-vote]'); if (v && M && state === 'found') { M.voted = v.dataset.vote; R.vote(M.voted).catch(x => MN().notice(x.message)); renderFound(); } });

// chat: the lobby's match chat (before round 1 and after the series on the live lobby); quick replies, mute (as the site)
const CHAT_ICON = { on: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z', off: 'M4 4l16 16M9.5 5.4A8 8 0 0 1 20.4 15M17.6 18.3A8 8 0 0 1 9.4 19.1L4 20l1-4.6A8 8 0 0 1 6 7.4' };
const chatMuted = () => { try { return localStorage.getItem('rs-chat-muted') === '1'; } catch (e) { return false; } };
const chatBar = () => { const off = chatMuted(); return `<form class="gx-chatbar${off ? ' is-muted' : ''}" data-chat><button type="button" class="gx-mute" data-chat-mute aria-pressed="${off}" title="${off ? 'Chat muted: press to turn chat back on' : 'Mute chat'}" aria-label="${off ? 'Unmute chat' : 'Mute chat'}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${off ? CHAT_ICON.off : CHAT_ICON.on}"/></svg></button><input maxlength="240" placeholder="${off ? 'Chat muted' : 'Say something…'}"${off ? ' disabled' : ''} aria-label="Message your opponent" data-chat-in>${off ? '' : `<div class="gx-quicks">${['gg', 'gr', 'gl', 'wp'].map(q => `<button type="button" class="gx-quick" data-quick="${q}">${q}</button>`).join('')}</div>`}</form>`; };
const chatOpen = v => v && (v.status === 'ready' && v.mode === 'friendly' || v.status === 'running' && serverNow() < v.started || ['complete', 'void'].includes(v.status) || (on('chatBetweenRounds') && v.status === 'running'));
function say(name, text) {
  if (!M || !text) return;
  M.say[name] = text;
  const st = document.querySelector(`[data-pn="${CSS.escape(name)}"] .gx-stage`); if (!st) return;
  st.querySelector('.gx-bubble')?.remove();
  const b = document.createElement('span'); b.className = 'gx-bubble'; b.setAttribute('role', 'status'); b.textContent = text; st.appendChild(b);
  setTimeout(() => { b.remove(); if (M && M.say[name] === text) delete M.say[name]; }, 6000);
}
async function chatOut(text) {
  text = String(text || '').trim().slice(0, 240); if (!text || !M) return;
  if (!chatOpen(M.v)) { MN().notice('Chat opens before each round and after the match.'); return; }
  // 18 Nov (owner, live: "after the game is done chat stops working"): on the result card the match object has already let
  // go of its match (R.done), so R.chat sent nothing at all; the card's own match id is used there
  try { if (R.view) await R.chat(text); else if (M.v?.id) await api.chat(M.v.id, text); } catch (e) { MN().notice(e.message); }   // your own line comes back on the live line (match-chat)
}
document.addEventListener('click', e => { const q = e.target.closest('[data-quick]'); if (q) chatOut(q.dataset.quick); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-chat-mute]'); if (!b) return;
  try { localStorage.setItem('rs-chat-muted', chatMuted() ? '0' : '1'); } catch (x) { }
  if (chatMuted()) document.querySelectorAll('.gx-player:not(.gx-me) .gx-bubble').forEach(n => n.remove());
  const f = b.closest('[data-chat]'); if (f) f.outerHTML = chatBar();
});
document.addEventListener('submit', e => { const f = e.target.closest('[data-chat]'); if (!f) return; e.preventDefault(); const i = f.querySelector('[data-chat-in]'); chatOut(i.value); i.value = ''; });
document.addEventListener('keydown', e => { if (e.target && e.target.closest && e.target.closest('[data-chat-in]')) e.stopPropagation(); }, true);

// ---------------------------------------------------------------- get ready (round 1) and between rounds: the lobby's 10 s
async function getReady(v) {
  clear(); $('#hud').innerHTML = ''; GM()?.lobby?.();
  if (v.id === M.first && v.modeHow === 'wheel' && !M.spun) { M.spun = true; M.wheeling = true; drawGetReady(v); try { await wheel(v); } finally { M.wheeling = false; } }   // AUTO SKIP (R45): never during the wheel
  // skipfix: both pressed Skip while the wheel turned, so the round began under it (1 s after the second Skip, the wheel takes
  // 2.6 s): the card is not drawn again over the running round, and nothing is left counting
  if (!M || state !== 'match' || M.v.id !== v.id || M.went === v.id) return;
  drawGetReady(v);
  tick = setInterval(() => {
    if (!M || state !== 'match' || M.v.id !== v.id) return clearInterval(tick);
    const left = Math.ceil((M.v.started - serverNow()) / 1000), b = $('#gx-n');
    if (b && b.textContent !== String(left > 0 ? left : 'Go')) { b.textContent = left > 0 ? left : 'Go'; b.classList.toggle('go', left <= 0); }
  }, 200);
}
function drawGetReady(v) {
  const prev = (v.rounds || []).filter(r => r.id !== v.id && ['round_complete', 'complete'].includes(r.status)).at(-1);
  const me = person((v.players || []).find(p => p.id === myId()) || S.me), op = person(oppOf(v));
  const dist = (p, r, best) => r ? `<b class="gx-dist${best ? ' best' : ''}">${fmt(r.results?.[p.id]?.meters)} m</b>` : '';
  const won = prev && prev.winner === myId(), drawn = prev && !prev.winner, n = (v.roundNumber || 1) - 1;
  const left = Math.max(0, Math.ceil((v.started - serverNow()) / 1000)), skipped = (v.skipVotes || []).includes(myId());
  // 19 Nov (owner's ticket: "they force their meters to 0 m ... the game says it's a draw"): a round the lobby replays
  // because one player's game never started (its no-start rule) is not a draw: say what happened and to whom.
  const noStart = drawn && Object.values(prev.results || {}).some(r => r && r.voided === 'no-start');   // the lobby marks both results
  const out = noStart ? Object.entries(prev.results || {}).find(([, r]) => r && r.reason === 'disconnect')?.[0] : null;
  const replayed = !!out, why = !replayed ? '' : out === myId() ? 'Your game did not start, so the round is played again.' : 'Your opponent\'s game did not start, so the round is played again.';
  const pauseOut = prev && prev.results?.[myId()]?.reason === 'pauseafk' ? 'Out of pause time: your run ended at ' + fmt(prev.results[myId()].meters) + ' m' : '';   // R56: the game's 15 s pause rule ended your run
  card(`<div class="gx-overlay ${!prev || drawn ? '' : won ? 'is-win' : 'is-loss'}" role="dialog" aria-modal="true" aria-label="Round ${v.roundNumber || 1}"><section class="gx-sheet">
    <header class="gx-head"><span class="gx-sub">${subOf(v)}</span><h2 class="gx-title${prev ? ' gx-outcome' : ''}">${prev ? 'Round ' + n + (replayed ? ' · Replayed' : drawn ? ' · Draw' : won ? ' won' : ' lost') : 'Get ready'}</h2>${replayed ? `<p class="gx-note" data-replayed>${why}</p>` : ''}${pauseOut ? `<p class="gx-note" data-pauseafk>${pauseOut}</p>` : ''}</header>
    <div class="gx-duel">${gxPlayer(me, 'left', { say: M.say[me.name], child: dist(me, prev, won) })}${gxScore(v)}${gxPlayer(op, 'right', { say: M.say[op.name], child: dist(op, prev, prev && !won && !drawn) })}</div>
    <footer class="gx-foot"><span class="gx-wait">Round ${v.roundNumber || 1} starts in</span><b class="gx-count${prev ? ' small' : ''}" id="gx-n">${left || 'Go'}</b>${v.skipAvailable ? `<button class="gx-btn gx-primary" data-pa="skip"${skipped ? ' disabled' : ''}>${skipped ? 'Waiting for opponent…' : 'Skip'}</button><label class="gx-auto" title="Skip every countdown automatically"><input type="checkbox" data-autoskip${autoSkipOn() ? ' checked' : ''}>Auto</label>` : ''}</footer>${chatOpen(v) ? chatBar() : ''}</section></div>`, 'ready:' + v.id + ':' + (v.roundNumber || 1));
  autoSkip(v);
}
// AUTO SKIP (R45, owner 20 Nov: "a checkmark next to skip you can toggle to automatically skip every time ... and your choice
// stays"): "Auto" beside Skip on the countdown card (the pref autoSkip, saved with the other settings, default off). On:
// the page presses this player's Skip itself once per round as soon as the card is up (the same call as the button; the
// round still starts early only when both have skipped), never while the first round's mode wheel turns, never on the
// match-found card (only drawGetReady calls it). The card's partial update keeps the box: its checked state is drawn from the
// pref, which is saved the moment it is clicked.
const autoSkipOn = () => window.__keys?.get('autoSkip') === true;
function pressSkip(v) {
  if (!M || M.skippedFor === v.id) return; M.skippedFor = v.id;
  const b = $('[data-pa="skip"]'); if (b) { b.disabled = true; b.textContent = 'Waiting for opponent…'; }
  R.skip().catch(x => { M.skippedFor = null; MN().notice(x.message); });
}
function autoSkip(v) {
  if (!autoSkipOn() || !M || M.wheeling || state !== 'match' || !v.skipAvailable || (v.skipVotes || []).includes(myId()) || serverNow() >= v.started) return;
  pressSkip(v);
}
document.addEventListener('change', e => {
  const c = e.target.closest?.('[data-autoskip]'); if (!c) return;
  window.__keys?.set('autoSkip', !!c.checked); if (c.checked && M?.v) autoSkip(M.v);
});
function waitPill(v) {
  let pill = $('#hud .waitpill:not(.loadwait)'); if (!pill) { pill = document.createElement('div'); pill.className = 'waitpill'; $('#hud').appendChild(pill); }
  const mine = v.results?.[myId()];
  const waiting = 'Waiting for ' + oppOf(v).name + ' to finish…';
  if (mine?.reason === 'disconnect') pill.textContent = 'Disconnected · room recorded ' + Math.max(0,Math.floor(mine.meters || 0)) + ' m. ' + waiting;
  else if (mine?.reason === 'opponent_disconnect' || mine?.reason === 'quit') pill.textContent = 'Round ended. ' + waiting;
  else pill.textContent = (mine ? 'Run saved · ' : 'Saving run · ') + waiting;
}
function showLoadCountdown() {
  if (!M) return;
  const time = serverNow(); if (time < (M.loadTick || 0)) return; M.loadTick = time + 250;
  const v = M.v, active = v.status === 'running' && v.load_deadline && !v.results?.[oppOf(v).id] && !(M.opp > 0);
  let pill = $('#hud .loadwait');
  const saved = $('#hud .waitpill:not(.loadwait)'); if (saved) saved.hidden = !!active && time <= v.load_deadline + 10000;
  if (!active) { pill?.remove(); return; }
  const left = Math.max(0, Math.ceil((v.load_deadline - serverNow()) / 1000));
  if (!left && serverNow() > v.load_deadline + 10000) { pill?.remove(); return; }
  if (!pill) { pill = document.createElement('div'); pill.className = 'waitpill loadwait'; $('#hud').appendChild(pill); }
  const text = 'Waiting for opponent ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  if (pill.dataset.countdown !== text) { pill.dataset.countdown = text; pill.textContent = text; }
}

// ---------------------------------------------------------------- the round: the HUD follows the build and the room
function matchLoop() { if (state !== 'match' || !M) return; drawHud(); showLoadCountdown(); requestAnimationFrame(matchLoop); }
const banner = (html, ms) => { const b = document.createElement('div'); b.className = 'banner glass'; b.innerHTML = html; $('#hud').appendChild(b); if (ms) setTimeout(() => b.remove(), ms); return b; };

// ---------------------------------------------------------------- the end of the series: the lobby's result
function seriesOver(v) {
  if (state === 'result' && M?.done) { M.v = v; drawResult(); return; }
  clear(); closePause(); R.done(); state = 'result'; M.v = v; M.done = true; ingame(false, true);
  const before = S.me?.rating;
  M.elo = { before, delta: v.deltas?.[myId()] };
  P.lastRounds = localRounds(v);
  $('#hud').innerHTML = ''; drawResult(true);
  // the last round's recording is saved a moment after its run ends: look again then
  Promise.resolve(GM()?.saved).then(() => GM()?.refreshReplays?.()).then(() => { if (M?.v === v && state === 'result') { P.lastRounds = localRounds(v); const w = $('[data-pa="watch-match"]'); if (w) w.disabled = !P.lastRounds; } }).catch(() => { });
  refreshMe().then(() => { refreshProfile(); MN().refreshMe(); });
}
function localRounds(v) {   // this series' rounds kept on this device (game.js keeps every ranked run as a local replay)
  const ids = new Set((v.rounds || []).map(r => r.id));
  const mine = (GM()?.replays || []).filter(r => ids.has(r.matchId)).sort((a, b) => a.round - b.round);
  return mine.length ? { title: subOf(v) + ' · vs ' + oppOf(v).name, rounds: mine.map(r => ({ views: [{ name: S.me.name, src: String(r.id), me: true }] })) } : null;
}
function drawResult(first) {
  const v = M.v, op = oppOf(v), me = person((v.players || []).find(p => p.id === myId()) || S.me), they = person(op);
  const voided = v.status === 'void', won = !voided && v.winner === myId();
  const forfeit = (v.rounds || []).some(r => Object.values(r.results || {}).some(x => ['quit', 'disconnect', 'opponent_disconnect', 'forfeit'].includes(x?.reason)));
  const d = v.deltas?.[myId()], ranked = v.mode !== 'friendly' && !voided && Number.isFinite(d), custom = !!window.__custom?.isCustom(v);
  const after = me.elo, tier = me.tier;
  $('#overlay').innerHTML = `<div class="gx-overlay ${voided ? '' : won ? 'is-win' : 'is-loss'}" role="dialog" aria-modal="true" aria-label="${voided ? 'No result' : won ? 'Victory' : 'Defeat'}"><section class="gx-sheet">
    <header class="gx-head"><span class="gx-sub">${custom ? window.__custom.sub(v) : v.mode === 'friendly' ? 'Unranked 1v1' : 'Ranked duel'}</span><h2 class="gx-title gx-outcome big">${voided ? 'No result' : won ? 'Victory' : 'Defeat'}</h2>${forfeit ? `<p class="gx-note">${won ? esc(op.name) + ' left the match' : 'Match forfeited'}</p>` : ''}${voided ? '<p class="gx-note">The lobby did not count this match.</p>' : ''}${v.results?.[myId()]?.reason === 'pauseafk' ? `<p class="gx-note" data-pauseafk>Out of pause time: your last run ended at ${fmt(v.results[myId()].meters)} m</p>` : ''}${custom ? '<p class="gx-note" id="gx-rematch" role="status"></p>' : ''}</header>
    <div class="gx-duel">${gxPlayer(me, 'left', { dim: !won, say: M.say[me.name] })}${gxScore(v)}${gxPlayer(they, 'right', { dim: won, say: M.say[they.name] })}</div>
    ${ranked ? `<div class="gx-elo"><img src="${rankImg(tier)}" alt=""><div class="gx-elo-main"><div class="gx-elo-row"><strong id="gx-elo-now">${esc(tier)} · ${fmt(after - d)}</strong><span class="gx-delta ${d >= 0 ? 'up' : 'down'}" id="gx-delta">${d >= 0 ? '+' : '−'}0 Elo</span></div><div class="gx-bar"><i id="gx-bar" style="width:0%"></i></div><small>${S.me?.placements < 5 ? 'Placement match' : 'Saved to your account'}</small></div></div>` : ''}
    <footer class="gx-foot">${custom ? '<button class="gx-btn gx-primary" data-pa="custom-rematch">Rematch</button>' : v.mode === 'friendly' ? '<button class="gx-btn gx-primary" data-pa="rematch">Rematch</button>' : '<button class="gx-btn gx-primary" data-pa="again">Find match</button>'}<button class="gx-btn" data-pa="watch-match"${P.lastRounds ? '' : ' disabled'}>Watch replay</button><button class="gx-btn" data-report="${esc(v.id)}" data-rname="${esc(op.name)}">Report</button><button class="gx-btn" data-pa="menu">Back to lobby</button></footer>${chatBar()}</section></div>`;
  if (custom) window.__custom.drawRematch();   // the room's rematch state (asked, they asked, room closed)
  if (ranked && first) setTimeout(() => {   // the rating counts up 650 ms in, over 950 ms (the site's useCount)
    const t0 = performance.now(), from = after - d;
    (function up(now) { const k = Math.min(1, (now - t0) / 950), x = Math.round(Math.abs(d) * (1 - Math.pow(1 - k, 3))), r = from + Math.sign(d) * x;
      if ($('#gx-delta')) $('#gx-delta').textContent = (d >= 0 ? '+' : '−') + x + ' Elo'; if ($('#gx-elo-now')) $('#gx-elo-now').textContent = tier + ' · ' + fmt(r); if ($('#gx-bar')) $('#gx-bar').style.width = Math.round(k * progress(S.me).fill) + '%';
      if (k < 1) requestAnimationFrame(up); })(t0);
  }, 650);
}

// ---------------------------------------------------------------- the Custom mode: a friend challenge (unranked)
function customPanel() {
  const friends = S.friends.filter(f => f.status === 'accepted');
  $('#overlay').innerHTML = `<div class="found glass duo-pick"><span class="lbl-s">Custom game · unranked</span><h3>Challenge a friend</h3>
    <div class="mates">${friends.map(f => `<button class="mate" data-challenge="${esc(f.player.id)}" data-cname="${esc(f.player.name)}"><span class="av">${esc((f.player.name || '?')[0].toUpperCase())}</span><span class="nm">${esc(f.player.name)}</span>${MN().badge(shownRank(f.player))}</button>`).join('') || '<span class="lbl-s nomate">Add a friend in Friends first</span>'}</div>
    <div class="acts"><button class="btn" data-pa="close">Cancel</button><button class="btn gold" data-open="friends">Friends</button></div></div>`;
}

// ---------------------------------------------------------------- practice: its own mode (unchanged from menu-game)
const PRACTICE = [['Free run', 'run'], ...(on('drills') ? [['Four coins', 'course'], ['Barrier clip', 'course'], ['Three-lane coins', 'course']] : [])];
P.modes = PRACTICE.map(x => x[0]);
const isRun = n => (PRACTICE.find(x => x[0] === n) || [])[1] === 'run';
const practiceLabel = p => p.level ? p.level.code : p.name + (p.blitz ? ' + Blitz' : '');
const levelBests = () => { try { return JSON.parse(localStorage.getItem('rs-level-best') || '[]'); } catch (e) { return []; } };
const bestKey = p => 'rs-best-' + (p.blitz && p.name === 'Free run' ? 'Blitz' : practiceLabel(p));
P.practice = async (name = 'Free run', options = {}) => {
  if (!['idle', 'practice'].includes(state) || practiceStarting || !GM()?.ready) return;
  if (name === 'Blitz') { name = 'Free run'; options = { ...options, blitz: true }; }
  if (!P.modes.includes(name)) name = 'Free run';
  MN().closePanel(); closePause();
  const fresh = state !== 'practice'; state = 'practice';
  const lv = on('levelCodes') && typeof options.level === 'string' ? decodeLevel(options.level) : null;
  if (lv) { name = 'Free run'; options = { ...options, blitz: lv.blitz }; }
  PR = { name, blitz: !!options.blitz, dead: false, level: lv ? { ...lv, code: encodeLevel(lv) } : null };
  PR.best = PR.level ? bestFor(levelBests(), PR.level.code) : +(localStorage.getItem(bestKey(PR)) || 0);
  try { localStorage.setItem('drill-real-preview-mode', name); } catch (e) { }
  root.classList.add('ingame'); $('#overlay').innerHTML = ''; $('#pmodes')?.remove(); ingame(true); hud(); hint();
  await startPractice(fresh);
};
async function startPractice(fresh) {
  const g = GM(); if (!g || !PR || practiceStarting) return;
  const serial = ++practiceSerial, practice = PR;
  practiceStarting = true; PR.dead = false; PR.newBest = false; deathCard();
  const valid = () => serial === practiceSerial && state === 'practice' && PR === practice;
  const go = () => {
    if (!valid()) return;
    g.onEnd = mt => { if (valid()) practiceOver(mt); };
    if (isRun(practice.name)) g.play(practice.blitz ? 'Blitz' : 'Normal', 1, null, true, practice.level ? practice.level.seed : 0, practice.level ? { zone: '', season: '', code: practice.level.code } : null);
    else g.practice(practice.name, { blitz: practice.blitz });
  };
  try { if (!fresh) g.onEnd = null; go(); await new Promise(resolve => setTimeout(resolve, 180)); }
  finally { if (serial === practiceSerial) practiceStarting = false; }
  if (valid()) practiceLoop(serial);
}
P.restart = () => { if (state === 'practice' && PR && !practiceStarting) { closePause(); return startPractice(false); } };
function practiceLoop(serial) { if (serial !== practiceSerial || state !== 'practice' || !PR || PR.dead) return; drawHud(); requestAnimationFrame(() => practiceLoop(serial)); }
function practiceOver(meters) {
  if (state !== 'practice' || !PR) return;
  closePause(); PR.dead = true; PR.last = meters || 0;
  if (PR.last > PR.best) { PR.best = PR.last; PR.newBest = true; if (!PR.level) { try { localStorage.setItem(bestKey(PR), PR.best); } catch (e) { } } } else PR.newBest = false;
  if (PR.level) { try { localStorage.setItem('rs-level-best', JSON.stringify(withRun(levelBests(), PR.level.code, PR.last))); } catch (e) { } }
  drawHud(); deathCard(true);
}
const resetName = () => window.__keys ? window.__keys.name(window.__keys.get('resetKey')) : 'R';
function deathCard(show) {
  $('#pdeath')?.remove(); if (!show || !PR) return;
  const d = document.createElement('div'); d.id = 'pdeath'; d.className = 'glass';
  d.innerHTML = `<div class="pd-l"><span class="lbl-s">${practiceLabel(PR)}</span><b>${fmt(PR.last)} m</b><small>${PR.newBest ? 'New best' : 'Best ' + fmt(PR.best) + ' m'}</small></div>
    <div class="pd-b"><button class="btn gold" data-pa="restart">Restart <kbd>${resetName()}</kbd></button>${isRun(PR.name) ? '<button class="btn" data-pa="watch-last">Watch</button>' : ''}<button class="btn" data-pa="practice-modes">Practice modes</button><button class="btn" data-pa="exit">Lobby</button></div>`;
  $('#hud').appendChild(d);
}
function hint() {
  const h = document.createElement('div'); h.className = 'phint'; h.innerHTML = `<kbd>${resetName()}</kbd> restart <span class="sep"></span> <kbd>Esc</kbd> pause`;
  $('#hud').appendChild(h); setTimeout(() => h.classList.add('gone'), 3500); setTimeout(() => h.remove(), 4500);
}

// ---------------------------------------------------------------- leaving
P.exit = async (andThen) => {
  if (state === 'leaving') return;
  practiceSerial++; practiceStarting = false;
  const wasMatch = state === 'match' && M && M.v.status === 'running';
  if (M && window.__custom?.isCustom(M.v)) window.__custom.leave();   // leaving a custom game (mid-match or from its result) leaves its room
  clear(); closePause(); state = 'leaving'; PR = null;
  if (wasMatch) await R.forfeit();   // leaving a running series loses it (the pause menu asks first)
  M = null; R.done();
  await cover(async () => {
    $('#overlay').innerHTML = ''; $('#hud').innerHTML = ''; ingame(false);
    if (GM()) { GM().onEnd = null; GM().lobby(); }
    root.classList.remove('ingame'); await wait(450);
  });
  state = 'idle'; MN().setPlay('idle');
  if (andThen) andThen();
};

// ---------------------------------------------------------------- pause (Esc or the button)
// R56 (21 Nov, owner: "add the pausing thing back and the pause button make sure its not bugged and actually like
// everything pauses / unpauses correctly"): a ranked round REALLY pauses again, as on the old site. The page sends the
// game settings-state {open:true} (G.freeze), the game stops the run (Time.timeScale 0) and its own RankedPauseRule
// decides: 15 s of pause per run, counted across every pause; the last 5 s "UNPAUSE - LOSING IN N"; then the game ends
// the run itself (reason 'pauseafk', which reaches the lobby like any other end). The page decides nothing: it shows the
// same budget on the same real clock (a mirror), and it freezes only a live run: the countdown, the run-saved wait and
// the round cards open the menu without freezing or counting anything. One switch (setFreeze) keeps the page and the game
// in step: every way out (Resume, Esc, the button, the run ending under the menu, the round starting, Forfeit, leaving)
// unfreezes, and a run that still moves under a frozen menu (a 'go' that came in the same moment) is frozen again.
// Practice is as before (no budget). Switching tabs in a live ranked run pauses it (the game counts the time away, as a
// pause: a tab is no longer a free pause); practice is not paused by a tab switch (as before).
let practiceDraft = null, frozen = false;
const BUDGET = 15, WARN = 5;   // the game's RankedPauseRule (BudgetSeconds, WarnSeconds)
const PB = { id: null, used: 0, since: 0, timer: 0, live: false, m0: 0, again: 0, zeroAt: 0 };
const rankedRun = () => !!(state === 'match' && M && GM()?.rankedRun && GM().inRun && GM().matchId === M.v.id && !M.v.results?.[myId()]);
const liveRun = () => state === 'practice' ? !!(PR && !PR.dead && GM()?.inRun) : rankedRun();
const budgetLeft = () => Math.max(0, BUDGET - PB.used - (PB.since ? (performance.now() - PB.since) / 1000 : 0));
function setFreeze(on) {
  if (on === frozen) return; frozen = on;
  GM()?.freeze(on);
  if (on) { PB.m0 = GM()?.meters || 0; PB.again = 0; }
}
function budgetOpen() {   // the run's budget, as the game counts it: per round, from the moment the page froze it
  const id = M?.v?.id || null; if (PB.id !== id) Object.assign(PB, { id, used: 0, zeroAt: 0 });
  PB.since = performance.now(); PB.live = true;
}
function budgetClose() { if (PB.since) { PB.used += (performance.now() - PB.since) / 1000; PB.since = 0; } PB.live = false; }
function budgetText() { const left = budgetLeft(); return left <= WARN ? 'UNPAUSE · LOSING IN ' + Math.max(1, Math.ceil(left)) : Math.ceil(left) + ' s of pause left'; }
function pauseTick() {   // every 200 ms while the menu is open
  if (!paused) return stopTick();
  if (frozen && GM()?.inRun && (GM().meters || 0) > PB.m0 + 2 && PB.again < 3) { PB.again++; GM().freeze(false); GM().freeze(true); PB.m0 = GM().meters || 0; }   // still running under the menu: freeze again
  if (state === 'match' && PB.live) {
    if (!rankedRun()) { const out = GM()?.endReason === 'pauseafk'; closePause(); if (out) banner('Out of pause time · your run ended at ' + fmt(GM()?.meters) + ' m', 3600); return; }   // the run ended under the menu
    const left = budgetLeft();
    for (const el of document.querySelectorAll('#pause .pm-budget[data-budget]')) { const t = budgetText(); if (el.dataset.t !== t) { el.dataset.t = t; el.textContent = t; } el.classList.toggle('warn', left <= WARN); }   // written only when the English changes (the French layer translates what is written)
    // the game did not end the run 2.5 s (of the tab SHOWN) after the budget ran out (an old build): never stuck in a pause. Never
    // while the tab is hidden: the game draws no frame then, and ends the run on its first frame back (time away counts).
    if (document.hidden) PB.zeroAt = 0; else if (left <= 0 && !PB.zeroAt) PB.zeroAt = performance.now();
    if (PB.zeroAt && performance.now() - PB.zeroAt > 2500) { P.resume(); return; }
  }
}
function startTick() { clearInterval(PB.timer); PB.timer = setInterval(pauseTick, 200); }
const PAUSE_ICON = { pause: 'M9 6v12M15 6v12', play: 'M8 5.5v13l10.5-6.5z' };
function pauseButton(on) { const b = $('#pausebtn'); if (!b) return; b.classList.toggle('is-paused', on); b.setAttribute('aria-label', on ? 'Resume' : 'Pause'); b.title = on ? 'Resume (Esc)' : 'Pause (Esc)'; const p = b.querySelector('path'); if (p) p.setAttribute('d', on ? PAUSE_ICON.play : PAUSE_ICON.pause); }
function stopTick() { clearInterval(PB.timer); PB.timer = 0; }
P.pause = () => {
  if ((state !== 'match' && state !== 'practice') || practiceStarting) return;
  if (paused) return P.resume();
  paused = true;
  if (liveRun()) { setFreeze(true); if (state === 'match') budgetOpen(); }
  pauseMenu('main'); startTick(); pauseButton(true);
};
P.resume = () => { closePause(); focusGame(); };
const focusGame = () => { const g = GM(); if (g?.focus) g.focus(); else { const c = document.getElementById('game'); c && c.focus(); } };
P.practiceModes = () => {
  if (state !== 'practice' || !PR || practiceStarting) return;
  if (!paused) { paused = true; if (liveRun()) setFreeze(true); startTick(); pauseButton(true); }
  practiceDraft = { name: PR.name, blitz: PR.blitz };
  pauseMenu('modes');
};
// the game paused itself (its own pause screen: an Android back key, an app pause): the page follows, never half paused
P.gamePaused = () => { if (paused || !liveRun()) return; paused = true; frozen = true; PB.m0 = GM()?.meters || 0; PB.again = 0; if (state === 'match') budgetOpen(); pauseMenu('main'); startTick(); pauseButton(true); };
P.pauseState = () => { const cur = !!M && PB.id === M.v.id; return { paused, frozen, live: liveRun(), left: cur ? +budgetLeft().toFixed(2) : BUDGET, used: cur ? +(BUDGET - budgetLeft()).toFixed(2) : 0, round: PB.id, view: $('#pause')?.dataset.view || null }; };   // tests: this round's budget
function closePause() { const was = paused; paused = false; $('#pause')?.remove(); stopTick(); budgetClose(); pauseButton(false); if (frozen) setFreeze(false); else if (was && GM() && state === 'practice') GM().freeze(false); }
// a tab switch in a live ranked run pauses it: the game counts the time away (as the old game's app pause did)
document.addEventListener('visibilitychange', () => { if (document.hidden && !paused && rankedRun()) P.pause(); });
// R56: what the ranked menu says when no run of yours is going (nothing is frozen and nothing counts)
const menuWhy = () => !M ? '' : M.v.results?.[myId()] ? 'Your run is saved' : serverNow() < (M.v.started || 0) ? 'The round has not started yet' : 'No run is going';
function pauseMenu(view) {
  $('#pause')?.remove();
  const p = document.createElement('div'); p.id = 'pause'; p.className = 'game-pause-layer'; p.dataset.view = view;
  // R56: a frozen ranked run shows the game's budget on every view of the menu (the game's own warning sits under it)
  const budget = state === 'match' && PB.live ? `<span class="pm-budget${budgetLeft() <= WARN ? ' warn' : ''}" data-budget role="timer">${budgetText()}</span>` : '';
  let body;
  if (view === 'settings') body = `<section class="game-pause-panel wide"><div class="pm-h"><button class="gx-btn" data-pa="pm-back">Back</button><h2>Settings</h2><span></span></div>${budget}<div class="pm-set">${MN().settingsHTML()}</div></section>`;
  else if (view === 'modes' && state === 'practice') body = `<section class="game-pause-panel practice-mode-panel"><h2>Practice modes</h2>
      <div class="pm-modes" role="group" aria-label="Practice drill">${P.modes.map(n => `<button class="${practiceDraft.name === n ? 'on' : ''}" aria-pressed="${practiceDraft.name === n}" data-pmode="${n}">${n}</button>`).join('')}</div>
      <div class="pm-combine"><span aria-hidden="true">+</span><button class="${practiceDraft.blitz ? 'on' : ''}" data-pa="practice-blitz" aria-pressed="${practiceDraft.blitz}">Blitz <small>Full speed start</small></button></div>
      <p class="pm-preview">${practiceLabel(practiceDraft)}</p><div class="pm-acts"><button class="gx-btn gx-primary" data-pa="practice-start">Start practice</button><button class="gx-btn" data-pa="resume">Cancel</button></div></section>`;
  else if (view === 'forfeit') body = `<section class="game-pause-panel"><h2>Leave and lose the match?</h2><span class="pm-sub">The whole series goes to your opponent.</span>${budget}
      <div class="pm-acts"><button class="gx-btn pm-forfeit" data-pa="forfeit-yes">Forfeit</button><button class="gx-btn gx-primary" data-pa="resume">Keep playing</button></div></section>`;
  else if (state === 'practice') body = `<section class="game-pause-panel"><h2>${PR?.dead ? 'Practice' : 'Paused'}</h2><span class="pm-sub">${PR ? practiceLabel(PR) : ''}</span>
      <div class="pm-acts"><button class="gx-btn gx-primary" data-pa="${PR?.dead ? 'restart' : 'resume'}">${PR?.dead ? 'Run again' : 'Resume'}</button>${PR?.dead ? '' : `<button class="gx-btn" data-pa="restart">Restart <kbd>${resetName()}</kbd></button>`}<button class="gx-btn" data-pa="practice-modes">Practice modes</button><button class="gx-btn" data-pa="pm-settings">Settings</button><button class="gx-btn" data-pa="exit">Lobby</button></div></section>`;
  else if (PB.live) body = `<section class="game-pause-panel"><h2>Paused</h2>${budget}<span class="pm-sub">Your opponent keeps running</span>
      <div class="pm-acts"><button class="gx-btn gx-primary" data-pa="resume">Resume</button><button class="gx-btn" data-pa="pm-settings">Settings</button><button class="gx-btn pm-forfeit" data-pa="forfeit">Forfeit</button></div></section>`;
  else body = `<section class="game-pause-panel"><h2>Menu</h2><span class="pm-sub">${menuWhy()}</span>
      <div class="pm-acts"><button class="gx-btn gx-primary" data-pa="resume">Back</button><button class="gx-btn" data-pa="pm-settings">Settings</button><button class="gx-btn pm-forfeit" data-pa="forfeit">Forfeit</button></div></section>`;
  p.innerHTML = body; p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); p.setAttribute('aria-label', view === 'modes' ? 'Practice modes' : 'Pause menu'); document.body.appendChild(p); p.querySelector('button')?.focus();
}

// ---------------------------------------------------------------- HUD top left: one row per runner, on glass
function ingame(onOff, keepHud) {
  const b = $('#pausebtn');
  if (b) { b.classList.toggle('on', !!onOff); b.classList.remove('modes'); b.setAttribute('aria-label', 'Pause'); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>'; b.title = 'Pause (Esc)'; }
  keystrokes(!!onOff);
  if (!onOff && !keepHud) $('#hud').innerHTML = '';
}
let ksOn = false;
function keystrokes(onOff) {
  const want = onOff && (!window.__keys || window.__keys.get('keystrokes') !== false);
  let k = $('#keystrokes');
  if (!want) { k?.remove(); ksOn = false; return; }
  if (!k) { k = document.createElement('div'); k.id = 'keystrokes'; k.setAttribute('aria-hidden', 'true'); document.body.appendChild(k); }
  const K = window.__keys, SHORT = { 273: 'UP', 274: 'DN', 276: 'LT', 275: 'RT', 2000: 'WUP', 2001: 'WDN' }, DEF = { up: 'W', left: 'A', down: 'S', right: 'D', up2: 'UP', left2: 'LT', down2: 'DN', right2: 'RT' };
  const nm = a => { if (!K) return DEF[a]; const c = K.get(a); return SHORT[c] || K.name(c); };
  const cell = [['up', 2, 1], ['left', 1, 2], ['down', 2, 2], ['right', 3, 2]];
  k.innerHTML = ['', '2'].map(s => `<div class="ks-set">${cell.map(([a, c, r]) => `<b data-k="${a + s}" style="grid-column:${c};grid-row:${r}">${esc(nm(a + s))}</b>`).join('')}</div>`).join('');
  ksOn = true; ksListen();
}
const KS = ['up', 'up2', 'down', 'down2', 'left', 'left2', 'right', 'right2'];
// Scroll binds (keys.js WHEEL_BINDS): the wheel has no key release, so its box lights for a moment (0.12 s, as the game's
// own overlay did). In the release the game has its own page in a frame (same site): the menu listens on that window too.
const ksWheelT = {}, ksHeard = new WeakSet();
function ksWheel(e) { if (!ksOn || !window.__keys || !e.deltaY) return; const c = e.deltaY < 0 ? 2000 : 2001;
  for (const x of KS) if (window.__keys.get(x) === c) { const b = $(`#keystrokes [data-k="${x}"]`); if (!b) continue; b.classList.add('on'); clearTimeout(ksWheelT[x]); ksWheelT[x] = setTimeout(() => b.classList.remove('on'), 120); } }
function ksListen() { for (const w of [window, document.getElementById('game')?.contentWindow]) { try { if (w && !ksHeard.has(w)) { w.addEventListener('wheel', ksWheel, { capture: true, passive: true }); ksHeard.add(w); } } catch (e) { } } }
function ksLight(e, onOff) { if (!ksOn || !window.__keys || (onOff && (window.__keys.typingIn?.(e) || window.__keys.waiting?.() || window.__keys.settingsOpen?.()))) return; const c = window.__keys.code(e); for (const x of KS) if (window.__keys.get(x) === c) $(`#keystrokes [data-k="${x}"]`)?.classList.toggle('on', onOff); }
addEventListener('keydown', e => ksLight(e, true), true);
addEventListener('keyup', e => ksLight(e, false), true);
P.keystrokes = () => keystrokes(state === 'match' || state === 'practice');
const hudRow = (p, id, cls) => '<div class="run-hud-score ' + cls + '" id="' + id + '"><span class="run-hud-name">' + renderPlayerName(p) + '</span><strong><span class="mv">0</span> <small>m</small></strong></div>';
function hud() {
  if (state === 'practice') { $('#hud').innerHTML = `<div class="run-hud" aria-label="Run scores">${hudRow({ ...badgeSnapshot(S.me || {}), name: S.me?.name || '' }, 'h0', 'own-score')}</div>`; return; }
  if (!M) return;
  const op = oppOf(M.v);
  $('#hud').innerHTML = `<div class="run-hud" aria-label="Run scores">${hudRow({ ...badgeSnapshot(S.me || {}), name: S.me?.name || '' }, 'h0', 'own-score')}${hudRow({ ...badgeSnapshot(op), name: op.name }, 'h1', 'opponent-score')}</div>`;
}
// R51: drawHud runs every frame; the page now touches the HUD only when a shown value changes (same text, same
// classes as before; the number is formatted only when the whole metre changes)
const hudLast = new WeakMap();
function hudPut(row, meters, out) {
  const m = Math.round(meters || 0), was = hudLast.get(row);
  if (was && was.m === m && was.out === out) return;
  if (!was || was.m !== m) row.querySelector('.mv').textContent = fmt(m);
  if (!was || was.out !== out) row.classList.toggle('is-out', out);
  hudLast.set(row, { m, out });
}
function drawHud() {
  if (state === 'practice' && PR) { const r = $('#h0'); if (!r) return; const g = GM(); hudPut(r, PR.dead ? PR.last : g ? g.meters : 0, !!PR.dead); return; }
  if (!M) return;
  const v = M.v, op = oppOf(v), mineDone = v.results?.[myId()], theirsDone = v.results?.[op.id];
  const a = $('#h0'), b = $('#h1');
  if (a) hudPut(a, mineDone ? mineDone.meters : GM()?.meters || 0, !!mineDone || !!(GM() && !GM().inRun && GM().sawRun));
  if (b) hudPut(b, theirsDone ? theirsDone.meters : M.opp || 0, !!theirsDone);
}

// ---------------------------------------------------------------- input
document.addEventListener('click', e => {
  const pm = e.target.closest('[data-pmode]'); if (pm) { const n = pm.dataset.pmode; if (state !== 'practice' || !practiceDraft || practiceStarting || !P.modes.includes(n)) return; practiceDraft.name = n; pauseMenu('modes'); return; }
  const wm = e.target.closest('[data-watch-match]'); if (wm && GM()) { GM().openReplay(wm.dataset.watchMatch.split(',')); return; }
  const a = e.target.closest('[data-pa]')?.dataset.pa; if (!a) return;
  if (a === 'accept') P.accept();
  else if (a === 'decline') decline();
  else if (a === 'close') { $('#overlay').innerHTML = ''; MN().lockModes?.(false); }
  else if (a === 'skip') { if (M?.v) pressSkip(M.v); else { const b = e.target.closest('button'); b.disabled = true; b.textContent = 'Waiting for opponent…'; R.skip().catch(x => MN().notice(x.message)); } }
  else if (a === 'again') { P.exit(() => P.queue(MN().mode())); }
  else if (a === 'custom-rematch') window.__custom?.again();
  else if (a === 'rematch') { const id = M?.v?.id; if (id) api.rematch(id).then(() => MN().notice('Rematch asked')).catch(x => MN().notice(x.message)); }
  else if (a === 'menu' || a === 'exit') P.exit();
  else if (a === 'restart') P.restart();
  else if (a === 'resume') P.resume();
  else if (a === 'pause') P.pause();
  else if (a === 'practice-modes') P.practiceModes();
  else if (a === 'practice-blitz' && practiceDraft) { practiceDraft.blitz = !practiceDraft.blitz; pauseMenu('modes'); }
  else if (a === 'practice-start' && practiceDraft) P.practice(practiceDraft.name, { blitz: practiceDraft.blitz });
  else if (a === 'forfeit') pauseMenu('forfeit');
  else if (a === 'forfeit-yes') { R.forfeit(); closePause(); }   // R56: the game leaves the run first (R.forfeit sends 'leave' at once), then the menu goes
  else if (a === 'pm-settings') pauseMenu('settings');
  else if (a === 'pm-back') pauseMenu('main');
  else if (a === 'watch-last') { const g = GM(), serial = practiceSerial; g?.saved.then(id => { if (id && serial === practiceSerial && PR?.dead) g.openReplay(id, { title: 'Practice' }); }); }
  else if (a === 'watch-match') { if (P.lastRounds && GM()) GM().openReplay(P.lastRounds, { sbs: false }); }
});
document.addEventListener('click', e => { if (e.target.closest('#pausebtn')) P.pause(); });
addEventListener('keydown', e => {
  if (window.__keys?.waiting?.() || window.__keys?.typingIn?.(e)) return;
  if (e.key === 'Escape' && (state === 'match' || state === 'practice')) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (GM()?.viewer) { GM().closeReplay(); return; }
    P.pause();
  }
}, true);
