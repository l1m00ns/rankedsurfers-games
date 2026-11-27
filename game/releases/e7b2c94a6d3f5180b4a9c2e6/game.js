// The real game behind the menu. It loads the Storm build full-screen under the menu, tells the menu when it is really
// ready (the game says "loaded", then a moment for its world to stand), starts runs, reports the distance, and wears
// what the account wears (the Locker, from the lobby: menu.js calls G.wear). What happens around the runs (matches,
// practice, pause) is play.js; a ranked round on the lobby path is ranked.js, which talks to the build through G.ranked.
// storm-release-1117: wearing is no longer kept in this browser (ownership is the lobby's); G.ranked added; the live
// page's page-integrity stamp (window.Rd6e6f2d75f550c9493, live-page/integrity-35f932c3fdc5416424fd.js) is installed
// as arena.html installs it, so every ranked frame carries the page part 'pg' the server reads.
import { saveReplay, listReplays } from './replays.js';
// The game-file hash (wh): hashes the wasm bytes the loader hands to Unity and passes the hash to the game, which seals
// it into every ranked frame. Same module and call as the live game page (seal/page/game-wh.patch.txt).
const startupProfile = { attach() { } };   // release: storm.html hashes the game file and hands it over on 'go'
const GAME_PAGE = '/game/releases/e7b2c94a6d3f5180b4a9c2e6/storm.html';
// release: the page-integrity stamp runs in storm.html (the game alone in its document, as arena.html)
// Capturing the mouse (the lobby's look-around). A browser refuses to capture it again for about a second after the
// player let it go with Esc. The game asked anyway, the refusal went unanswered, and Unity put up an error box
// ("Pointer lock cannot be acquired immediately after the user has exited the lock", owner, 2026-11-15) and left the
// mouse visible. Here the refusal is taken quietly and the capture is asked for once more a little later.
if (typeof Element !== 'undefined' && Element.prototype.requestPointerLock && !Element.prototype.__rsLock) {
  const ask = Element.prototype.requestPointerLock; Element.prototype.__rsLock = true; let again = 0;
  const later = el => { clearTimeout(again); again = setTimeout(() => { if (!document.pointerLockElement && document.hasFocus()) { try { const p = ask.call(el); if (p && p.catch) p.catch(() => { }); } catch (e) { } } }, 1300); };
  Element.prototype.requestPointerLock = function (...a) {
    try { const p = ask.apply(this, a); if (p && p.catch) p.catch(() => later(this)); return p; } catch (e) { later(this); }
  };
  document.addEventListener('pointerlockerror', e => e.stopImmediatePropagation(), true);
}
const world = document.getElementById('world');
const canvas = document.createElement('iframe'); canvas.id = 'game'; canvas.title = 'Reverse Surfers game'; canvas.tabIndex = -1; canvas.setAttribute('allow', 'autoplay; fullscreen; gamepad'); world.appendChild(canvas);
const focusGame = () => { try { HTMLElement.prototype.focus.call(canvas); canvas.contentWindow.__rsGame?.focus(); } catch (e) { } };
// The game asks the graphics card for one number (how many samples the frame it draws into has) on every frame. That
// question cannot be answered until the card has finished everything it was sent, so each time the graphics process
// stalled, the whole page stood still with it: measured 2026-11-15 in the menu and the lobby, a freeze of 115 to 140 ms
// every 3 to 4 seconds (owner: "the lobby mouse is freezing and flicking a lot"). The answer only changes when a frame
// buffer is built or changed, so it is asked once per frame buffer and remembered: 3 questions instead of 1,900 in 26 s,
// and no frame over 28 ms. Looks and rules are untouched.
function rememberSamples(gl) {
  const SAMPLES = 0x80A9, FRAMEBUFFER = 0x8D40, DRAW_FRAMEBUFFER = 0x8CA9, known = new Map(); let drawInto = null, w = canvas.width, h = canvas.height;
  const ask = gl.getParameter.bind(gl), bind = gl.bindFramebuffer.bind(gl);
  gl.bindFramebuffer = (target, buffer) => { if (target === FRAMEBUFFER || target === DRAW_FRAMEBUFFER) drawInto = buffer; return bind(target, buffer); };
  for (const name of ['renderbufferStorageMultisample', 'renderbufferStorage', 'framebufferRenderbuffer', 'framebufferTexture2D', 'framebufferTextureLayer', 'deleteFramebuffer', 'deleteRenderbuffer', 'texStorage2D', 'texImage2D']) {
    if (typeof gl[name] !== 'function') continue; const real = gl[name].bind(gl); gl[name] = (...a) => { known.clear(); return real(...a); };
  }
  gl.getParameter = name => {
    if (name !== SAMPLES) return ask(name);
    if (canvas.width !== w || canvas.height !== h) { w = canvas.width; h = canvas.height; known.clear(); }
    const key = drawInto || canvas; if (!known.has(key)) known.set(key, ask(name)); return known.get(key);
  };
  canvas.addEventListener('webglcontextlost', () => known.clear()); canvas.addEventListener('webglcontextrestored', () => known.clear());
}
if (typeof canvas.getContext === 'function') { const real = canvas.getContext.bind(canvas); let done = null; canvas.getContext = (type, attributes) => { const gl = real(type, attributes); if (gl && gl !== done && /^webgl/.test(type) && !new URLSearchParams(location.search).has('asksamples')) { done = gl; try { rememberSamples(gl); } catch (e) { console.warn(e); } } return gl; }; }
const G = window.__game = { instance: null, ready: false, meters: 0, inRun: false, onEnd: null, saved: Promise.resolve(null), generation: 0, timeScale: 1 };
let finishTimer = 0, fallbackTimer = 0;
function cancelRunCallbacks() { clearTimeout(finishTimer); clearTimeout(fallbackTimer); G.generation++; }
function recordDistance() {
  if (G.distanceRecorded || !G.sawRun) return;
  G.distanceRecorded = true;
  window.__menu?.recordDistance?.(Math.max(0, Math.floor(G.meters)));
}
function beginRun() {
  recordDistance(); cancelRunCallbacks();
  G.distanceRecorded = false; G.meters = 0; G.inRun = true; G.sawRun = false; G.ended = false; G.rankedRun = false; G.endReason = '';
  G.lastReplay = null; G.saved = Promise.resolve(null); G.startedAt = performance.now();
  G.matchId = 'local-' + Date.now() + '-' + G.generation;
}

const send = obj => { try { G.instance && canvas.contentWindow.postMessage(Object.assign({ source: 'ranked-site' }, obj), location.origin); } catch (e) { console.warn(e); } };   // release: through the game page, as live (its honeypots see every command)
// The cheat menu's speed slider: storm.html scales performance.now in its iframe, which changes Unity's frame delta.
G.speed = (value) => { const v = Math.max(.1, Math.min(10, Number(value) || 1)); G.timeScale = v; send({ type: 'time-scale', value: v }); return v; };
const wearMsg = (method, value) => { try { G.instance && G.instance.SendMessage('Saturn cape preview installer', method, String(value)); } catch (e) { console.warn(e); } };

// A run on a seed (a match round, or a practice free run): a new random seed each time, and the game sends a frame about
// ten times a second, which this page keeps as the run's replay.
// look (level codes, 2026-11-15): a practice level's own place and weather, { zone, season, code }. See levelLook below.
// R54 (21 Nov, owner: "so optimized it feels like doom ... on all devices"): a practice run's seed is picked one start
// ahead (the same random pick as before, one start earlier) and the next one is told to the game ('Storm edition'
// AheadSeed, looks only), which builds that start's scenery while it waits, so the start (and every R) shows it at once
// instead of building it in its first frames. The run still gets its seed with its own start, as before; ranked rounds
// (their seed is the server's) are not touched.
let aheadSeed = 0;
const tellAhead = (seed) => { try { G.instance && G.ready && G.instance.SendMessage('Storm edition', 'AheadSeed', String(seed >>> 0)); } catch (e) { } };
const pickSeed = () => { const s = aheadSeed || ((Math.random() * 4294967295) >>> 0) || 1; aheadSeed = ((Math.random() * 4294967295) >>> 0) || 1; tellAhead(aheadSeed); return s; };
G.play = (mode, round = 1, vs = null, practice = false, seed = 0, look = null) => {
  beginRun();
  look = practice && look ? { zone: String(look.zone || ''), season: String(look.season || ''), code: String(look.code || '') } : null;
  levelLook(look);
  if (practice && seed) tellAhead(seed);   // R54: a level's practice: its next start has the same seed
  G.rec = { seed: seed || (practice ? pickSeed() : ((Math.random() * 4294967295) >>> 0) || 1), mode: mode === 'Blitz' ? 'blitz' : 'normal', when: Date.now(), loadout: Object.assign({}, G.loadout), frames: [], round, vs, practice };
  if (look) { G.rec.look = { zone: look.zone, season: look.season }; G.rec.level = look.code; }
  send({ type: 'go', matchId: G.matchId, seed: G.rec.seed, round, mode: mode === 'Blitz' ? 'blitz' : 'ranked', practice: !!practice }); focusGame();   // practice: no pause budget, no stall rule, a quick start
};
// The other runner crashed at this distance: the game ends your run as soon as you pass it ("Passed"), as in ranked.
G.target = meters => send({ type: 'target', matchId: G.matchId, target: Math.ceil(meters) });
// A practice course (Four coins, Barrier clip, Three-lane coins): the game's own practice runs (not recorded).
G.practice = (name, options = {}) => { beginRun(); G.rec = null; levelLook(null); send({ type: 'practice', practiceMode: name, mode: options.blitz ? 'blitz' : 'normal', seed: pickSeed(), matchId: G.matchId }); focusGame(); };   // R54: pickSeed (above)
// Back to the start (the menu covers this with its curtain): works after a match round, a practice run, or a crash.
G.lobby = () => { recordDistance(); cancelRunCallbacks(); G.inRun = false; G.rankedRun = false; G.ended = true; G.rec = null; G.onEnd = null; G.onFrame = null; levelLook(null); send({ type: 'leave' }); window.__radio?.placeChanged(); };   // radio: R16
// A level's look: SendMessage('Storm edition', 'LevelLook', '{"zone":"city","season":"dusk"}'), empty strings for "as
// the seed decides". The game holds it until told otherwise, so every other way of starting a run (a match round, a
// free run, a drill) and going back to the lobby clear it first with '{}': a level's look never reaches a match.
// The clearing message is only sent while a look is held: the game's LevelLook also overrides the ?season= and ?zone=
// test switches, and a page that never played a level must leave those alone.
// Time of day (qpage, owner 25 Nov: "a weather and a time/day setting switch where like time can stop changing"; Settings,
// keys.js): Day or Night holds that sky for every run (practice and match rounds alike) through the same LevelLook ('sunny'
// = a clear day, 'night' = a clear night); Changing leaves the run's own order of weathers and times. Not in the lobby and
// the station (they are always a bright day). Looks only, like the level looks. With today's game build a held sky is also
// dry (no rain, snow or storm): the next build keeps the weather and only stops the clock (qpage/QPAGE.md).
let lookHeld = false, timeLook = '';
G.timeOfDay = (v) => { const want = v === 'day' ? 'sunny' : v === 'night' ? 'night' : ''; if (want === timeLook) return; timeLook = want; if (G.inRun) levelLook(null); };
function levelLook(look) {
  if (!look && timeLook && G.inRun) look = { zone: '', season: timeLook };
  if (!look && !lookHeld) return;
  lookHeld = !!look;
  send({ type: 'level-look', look: look ? { zone: look.zone, season: look.season } : {} });
}
// The game's own pause (it only pauses a run that is going): practice, and since R56 a ranked run too (RankedPauseRule).
G.freeze = on => send({ type: 'settings-state', open: !!on });
// R56: input focus back to the game after the pause menu (the release's game page also focuses its canvas on settings-state)
G.focus = () => { try { HTMLElement.prototype.focus.call(canvas, { preventScroll: true }); canvas.contentWindow?.__rsGame?.focus?.(); } catch (e) { } };
// A round decided before you crash (everyone on the other side crashed): the run is over for the match.
G.stop = () => end();
G.replays = []; G.lastReplay = null;
G.refreshReplays = () => listReplays().then(l => { G.replays = l; }).catch(e => console.warn(e));
G.refreshReplays();
// Another runner's recorded run, kept beside your own (a custom game keeps both sides of every round).
G.keepReplay = rec => saveReplay(rec).then(id => { G.refreshReplays(); return id; }).catch(e => { console.warn(e); return null; });
// The run is over: keep the crash on screen (no jump back to the start here; the menu decides when, under its curtain).
function end() {
  if (!G.inRun || G.ended) return; G.ended = true; G.inRun = false;
  recordDistance(); clearTimeout(fallbackTimer);
  const generation = G.generation, meters = G.meters;
  const rec = G.rec; G.rec = null; G.lastReplay = null;
  if (rec) {
    rec.meters = G.meters;
    G.saved = rec.frames.length > 5 ? saveReplay(rec).then(id => { if (generation === G.generation) G.lastReplay = id; G.refreshReplays(); return id; }).catch(e => { console.warn(e); return null; }) : Promise.resolve(null);
  } else G.saved = Promise.resolve(null);
  const f = G.onEnd; G.onEnd = null;
  finishTimer = setTimeout(() => { if (generation === G.generation) f?.(meters); }, 700);
}

// A ranked round on the lobby path (ranked.js): the same 'go' the live page sends (with the integrity6 challenge), the
// other runner's distance as 'target', and every event of the build passed on as it came (run-start, input, frame,
// finish). The round's frames are also kept as a local replay, as for every run.
const rankedListeners = [];
G.ranked = {
  go(cmd) {
    beginRun(); G.matchId = cmd.matchId; G.rankedRun = true; window.__radio?.placeChanged(); levelLook(null); startupProfile.attach(G.instance);   // radio: R16 (INTEGRATE.md 4)
    G.rec = { seed: cmd.seed, mode: cmd.mode === 'blitz' ? 'blitz' : 'normal', when: Date.now(), loadout: Object.assign({}, G.loadout), frames: [], round: cmd.round, vs: G.rankedVs || null, practice: false, matchId: cmd.matchId };
    send(Object.assign({ type: 'go' }, cmd)); focusGame();
  },
  target(matchId, metres) { if (matchId === G.matchId) send({ type: 'target', matchId, target: Math.ceil(Number(metres)) }); },
  leave() { if (G.rankedRun) { G.rankedRun = false; G.lobby(); } },
  listen(fn) { rankedListeners.push(fn); },
};
// What is worn: what the account wears, from the lobby (menu.js calls G.wear after every inventory answer). Nothing about
// ownership is kept in this browser. Back slot: a cape or the Eclipse wings; aura slot: its own.
const characters = ['nova', 'dash', 'pulse', 'ace', 'scout', 'finn', 'grim', 'ghoul', 'remy', 'milo', 'hex', 'moss'];   // Kite was taken out on 2026-11-14 (owner: too blocky); a saved Kite becomes Nova
G.loadout = { back: 'none', aura: 'none', character: 'nova', head: 'none', trail: 'none' };
G.wear = (back, aura, character, head, trail) => {   // R69: + the trail, a slot of its own
  if (back != null) G.loadout.back = back; if (aura != null) G.loadout.aura = aura; if (head != null) G.loadout.head = head; if (trail != null) G.loadout.trail = trail;
  if (characters.includes(character)) G.loadout.character = character;
  const b = G.loadout.back;
  send({ type: 'wear', back: b, aura: G.loadout.aura, head: G.loadout.head || 'none', trail: G.loadout.trail || 'none', character: G.loadout.character });   // release: the game page wears only what the lobby says you own (as live); R69/R71: + the trail slot
};

// Ready only when the game is: it says "loaded" once its lobby is playable; then a moment for the world around the
// runner to finish standing up. The page stays behind its loading curtain until then (no early reveal).
let loadedAt = 0;
function ready() {
  if (G.ready || !G.instance) return; G.ready = true;
  document.getElementById('game-load-error')?.remove();
  G.wear(); setTimeout(() => G.wear(), 1500);   // once more after the runner model has settled
  window.__keys && window.__keys.apply();       // key bindings and sound (keys.js)
  window.rsGameReady && window.rsGameReady();
  if (!aheadSeed) aheadSeed = ((Math.random() * 4294967295) >>> 0) || 1; tellAhead(aheadSeed);   // R54: the first practice start's scenery, built in the menu / lobby
  drawnP = worldDrawn();
}
// The world drawn before the loading screen goes (26 Nov, owner: "after the game loads ... the game loads without the map
// rendered and then renders with the map rendered"). The station's plains (its houses and trees: the game's HubWarm) came on
// plaza-station.js's own 1.5 s timer, often after the loading screen had gone, and their first frames are long (meshes and
// shaders going to the graphics card). Now the plains are asked for at 'loaded' and again here (window.rsWarmHub, plaza-station.js;
// the game builds them once), and the menu keeps its loading screen (menu.js intro) until G.drawn: the game page has put on
// what is worn (storm.html can wait for the lobby's inventory first) and the game has then drawn 3 frames in a row at its own
// pace (each under 150 ms, under half the longest frame since ready, or under 1.5x its usual frame since ready, so a device
// that is slow all the time is not held for it). Never longer than 4 s after ready: a slow device shows what it has.
// G.drawnInfo says how it ended (for checks).
let drawnP = null;
G.drawn = () => drawnP || Promise.resolve(false);
function worldDrawn() {
  return new Promise((done) => {
    const t0 = performance.now();
    const frames = () => { try { return (canvas.contentWindow && canvas.contentWindow.__gameFrames) ?? window.__gameFrames ?? 0; } catch (e) { return window.__gameFrames || 0; } };   // storm.html's count in the release, this page's here
    const worn = () => { try { const g = canvas.contentWindow && canvas.contentWindow.__rsGame; return !g || !!g.state.lastWear; } catch (e) { return true; } };
    let seen = -1, at = 0, longest = 0, quick = 0, over = false; const gaps = [];
    const end = (ok) => { if (over) return; over = true; clearTimeout(cap); G.drawnInfo = { ok, ms: Math.round(performance.now() - t0), frames: gaps.length, longest: Math.round(longest) }; done(ok); };
    const cap = setTimeout(() => end(false), 4000);
    const step = () => {
      if (over) return;
      if (G.viewer) return end(true);   // a replay opened from the address: the station is not what is shown
      const now = performance.now(), f = frames();
      if (seen < 0) { if (worn()) { seen = f; at = now; } }
      else if (f > seen) { const gap = now - at; seen = f; at = now; longest = Math.max(longest, gap); gaps.push(gap); const usual = [...gaps].sort((x, y) => x - y)[(gaps.length - 1) >> 1];
        quick = gap < Math.max(150, longest / 2, usual * 1.5) ? quick + 1 : 0; if (quick >= 3) return end(true); }
      requestAnimationFrame(step);
    };
    try { window.rsWarmHub && window.rsWarmHub(); } catch (e) { }
    requestAnimationFrame(step);
  });
}

// Replays open in watch.html (the rounds, and Side by side: every runner of a round in their own view, each its own
// copy of the game). Its views' games post to their pages, which watch.html serves; this game rests meanwhile.
// One id, a list of round ids, or a match: { title, rounds: [{ views: [{ name, src, me, team }] }] }.
G.viewer = null;
G.openReplay = (what, opt = {}) => {
  G.closeReplay(); send({ type: 'visibility', visible: false });
  const data = what && what.rounds ? what : { title: opt.title || 'Replay', rounds: (Array.isArray(what) ? what : String(what).split(',')).filter(Boolean).map(id => ({ views: [{ name: 'You', src: String(id), me: true }] })) };
  const m = btoa(unescape(encodeURIComponent(JSON.stringify(data))));
  const w = document.createElement('div'); w.id = 'replay-view';
  w.innerHTML = `<iframe src="watch.html?m=${encodeURIComponent(m)}${opt.sbs ? '&sbs' : ''}${location.search.includes('mute') ? '&mute' : ''}" allow="autoplay; fullscreen"></iframe><button class="x glass" aria-label="Close replay"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  w.querySelector('.x').onclick = G.closeReplay; document.body.appendChild(w); G.viewer = w.querySelector('iframe');
};
// Watching a custom game while it is played: live.html (its own connection to the service, two views of the game),
// opened over the menu like a replay; this game rests meanwhile.
G.openLive = code => {
  G.closeReplay(); send({ type: 'visibility', visible: false });
  const w = document.createElement('div'); w.id = 'replay-view';
  w.innerHTML = `<iframe src="live.html?code=${encodeURIComponent(code)}${location.search.includes('mute') ? '&mute' : ''}${location.search.includes('pump') ? '&pump' : ''}" allow="autoplay; fullscreen"></iframe><button class="x glass" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  w.querySelector('.x').onclick = G.closeReplay; document.body.appendChild(w); G.viewer = w.querySelector('iframe');
};
// R16 (server replays): a replay the lobby keeps, in the same viewer. what: { match: id } (Watch in Career; staff from a
// report's link) or { share: code } (a shared link, signed out too). watch.html asks the lobby itself (api.js); only the
// id or the code is in its address. Its views play frames only: they send no telemetry and are never a run (their
// events stop at the relay below and never reach ranked.js or the device replays).
G.openServerReplay = (what = {}) => {
  G.closeReplay(); send({ type: 'visibility', visible: false });
  const p = new URLSearchParams(); if (what.share !== undefined) p.set('share', String(what.share)); else p.set('match', String(what.match || ''));
  for (const k of ['mute', 'pump']) if (new URLSearchParams(location.search).has(k)) p.set(k, '');
  const w = document.createElement('div'); w.id = 'replay-view';
  w.innerHTML = `<iframe src="watch.html?${p.toString()}" allow="autoplay; fullscreen" title="Replay"></iframe><button class="x glass" aria-label="Close replay"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  w.querySelector('.x').onclick = G.closeReplay; document.body.appendChild(w); G.viewer = w.querySelector('iframe');
};
G.closeReplay = () => { const w = document.getElementById('replay-view'); if (w) { w.remove(); G.viewer = null; send({ type: 'visibility', visible: true }); }
  // R16: a replay opened from the address (/?replay=<code>, /?replay-match=<id>) is not opened again on reload
  const u = new URL(location.href); if (u.searchParams.has('replay') || u.searchParams.has('replay-match')) { u.searchParams.delete('replay'); u.searchParams.delete('replay-match'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } };
// R16: the old shared links (/?replay=<code>) open straight into the viewer, signed out too; a report's link for staff
// (/?replay-match=<match id>) opens once you are signed in (the lobby answers staff with the staff view; anyone else gets
// "only the players of this match and staff").
import('./features.js').then(({ on }) => {
  if (!on('serverReplays')) return;
  const p = new URLSearchParams(location.search);
  if (p.has('replay')) G.openServerReplay({ share: p.get('replay') || '' });
  else if (p.has('replay-match')) { const id = p.get('replay-match') || ''; const t = setInterval(() => { if (!window.__menu?.ME?.id) return; clearInterval(t); G.openServerReplay({ match: id }); }, 400); }
}).catch(() => { });
addEventListener('keydown', e => { if (e.key === 'Escape' && G.viewer) { e.preventDefault(); G.closeReplay(); } });

addEventListener('message', e => {
  if (G.viewer && e.source === G.viewer.contentWindow) { if (e.data && e.data.source === 'ranked-game') G.viewer.contentWindow.postMessage(e.data, location.origin); return; }
  if (e.source !== canvas.contentWindow) return;
  const m = e.data && e.data.source === 'ranked-game' && e.data.event; if (!m) return;
  // a ranked round: ranked.js gets every event of the build as it came (it filters frames by the round's id itself)
  if (G.rankedRun && ['frame', 'input', 'run-start', 'finish'].includes(m.type)) for (const fn of rankedListeners) { try { fn(m); } catch (x) { console.warn(x); } }
  // Lobby emits unscoped events after leave. Only the current run may update or finish a run.
  if (['run-hud', 'frame', 'finish', 'run-state'].includes(m.type) && (!G.matchId || m.matchId !== G.matchId)) return;
  if (m.type === 'loaded' && !loadedAt) { loadedAt = performance.now(); setTimeout(ready, 1500); try { window.rsWarmHub && window.rsWarmHub(); } catch (x) { } }   // 26 Nov: the station's plains now, behind the loading screen (G.drawn below)
  if (m.type === 'run-hud' && G.inRun) { if (typeof m.meters === 'number' && Number.isFinite(m.meters)) G.meters = Math.max(0, Math.floor(m.meters)); if (m.playing) G.sawRun = true; }
  if (m.type === 'frame' && G.rec) G.rec.frames.push({ t: m.t, m: m.m, y: m.y, lane: m.lane, coins: m.coins, input: m.input, pose: m.pose, clip: m.clip });
  // The Wav SFX pack (page-sound.js) follows the run's own animation clip and coin count, in practice and in matches.
  if (m.type === 'frame' && G.inRun) { try { window.dispatchEvent(new CustomEvent('rs:run-frame', { detail: m })); } catch (e) { } }
  if (m.type === 'frame' && G.onFrame && G.inRun) { try { G.onFrame(m); } catch (e) { console.warn(e); } }   // a duel passes your run on to the other player
  if ((m.type === 'run-hud' && m.finished) || m.type === 'finish') G.endReason = m.reason || G.endReason || '';   // R56: e.g. 'pauseafk' (the game's 15 s pause rule)
  if (['pause', 'settings'].includes(m.type)) window.__play?.gamePaused?.();   // R56: the game paused itself: the page follows (never half paused)
  if (m.type === 'finish') { try { window.dispatchEvent(new CustomEvent('rs:run-end', { detail: m })); } catch (x) { } try { canvas.contentWindow.__rsGame?.finish(); } catch (x) { } end(); }
  if (m.type === 'run-state' && G.inRun) {
    if (m.playing) { G.sawRun = true; clearTimeout(fallbackTimer); }
    else if (G.sawRun) {
      if (!G.rec) end();
      else { const generation = G.generation; clearTimeout(fallbackTimer); fallbackTimer = setTimeout(() => { if (generation === G.generation) end(); }, 2500); }
    }
  }
});

// R (the game's restart key) never reaches the game: practice restarts are the page's (play.js); in a match there is no
// restart. Except while a key is being bound in Settings (that listener needs it).
addEventListener('keydown', e => {
  if (window.__keys && window.__keys.waiting()) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;   // Ctrl+R still reloads the page
  const typing=window.__keys?.typingIn?.(e) ?? !!e.target?.closest?.('input, textarea, select, [contenteditable="true"]');
  if (typing || window.__keys?.settingsOpen?.() || G.viewer) return;
  if (!['practice','match'].includes(window.__play?.state())) return;
  if (window.__keys && window.__keys.isReset(e)) { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat && window.__play && window.__play.state() === 'practice') window.__play.restart(); }
}, true);

// load the Storm build (served from /Build by serve.mjs) at a capped pixel density: high-DPI screens drew 2-4x the pixels
const q = new URLSearchParams(location.search);
function loadFailed(error) {
  console.error(error); if (G.ready) return;
  let panel = document.getElementById('game-load-error');
  if (!panel) {
    panel = document.createElement('section'); panel.id = 'game-load-error'; panel.setAttribute('role', 'alert');
    panel.innerHTML = '<h2>The game could not load</h2><p>Please reload to try again.</p><button class="btn gold">Reload</button>';
    panel.querySelector('button').onclick = () => location.reload(); document.body.appendChild(panel);
  }
}
// release: the game page loads the build; this page waits for it (same readiness and errors as before)
canvas.addEventListener('load', () => {
  const page = canvas.contentWindow && canvas.contentWindow.__rsGame;
  if (!page) return loadFailed(new Error('Game page unavailable'));
  page.onProgress(progress => { const label = document.querySelector('#intro .ld span'); if (label) label.textContent = progress < 1 ? 'Loading ' + Math.round(progress * 100) + '%' : 'Preparing your world'; });
  // The watchdog starts here, not inside page.ready: a game page that never
  // resolves must show the error card instead of a loading bar forever.
  const watchdog = setTimeout(() => { if (!G.ready) loadFailed(new Error('Game readiness timed out')); }, 90000);
  page.ready.then(inst => {
    G.instance = window.__unity = inst; G.resolution(G.resMode || 'auto', G.resPercent); if (G.timeScale !== 1) G.speed(G.timeScale);
    if (loadedAt) ready();
  }, (e) => { clearTimeout(watchdog); loadFailed(e); });
});
// quality: the render resolution is the game page's (QUALITY.md); keys.js applyQuality calls this
G.resolution = (mode, percent) => { G.resMode = mode; if (percent !== undefined) G.resPercent = percent; try { canvas.contentWindow.postMessage({ source: 'ranked-site', type: 'resolution', mode, percent: G.resPercent }, location.origin); } catch (e) { } };   // percent: the Resolution setting (owner, 18 Nov)
// R74: the preferences go through the game page too (keys.js apply calls this): it forces what is forced and clamps stretched res
G.prefs = (prefs) => send({ type: 'prefs', prefs });
// keys pressed while this page has the keyboard still reach the game, as when the game shared this page
for (const type of ['keydown', 'keyup']) addEventListener(type, e => {
  if (!e.isTrusted || !G.instance || (window.__keys && window.__keys.typingIn(e))) return;
  try { const w = canvas.contentWindow, c = w.document.getElementById('game'); const x = new w.KeyboardEvent(type, { key: e.key, code: e.code, location: e.location, repeat: e.repeat, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey, bubbles: true, cancelable: true });
    for (const k of ['keyCode', 'which', 'charCode']) Object.defineProperty(x, k, { get: () => e[k] });
    if (!c.dispatchEvent(x)) e.preventDefault(); } catch (x) { }
});
if (!q.has('nogame')) { const gp = new URLSearchParams(location.search); gp.set('v', 'wav2'); canvas.src = GAME_PAGE + '?' + gp; }   // the version also busts the year-cached storm.html
