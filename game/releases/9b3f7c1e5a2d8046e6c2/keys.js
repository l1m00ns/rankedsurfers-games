// Key bindings, sound and display options for the game (local): kept in this browser, sent to the game as its
// preferences (the game's own Preferences: Unity KeyCode numbers). Click a key in Settings, press the new one; Esc cancels.
//   stretch       stretched resolution: the 3D view is drawn at a narrower shape and stretched to fill the screen, so
//                 everything looks wider. stretchAspect is that shape as a number (4:3 is 1.333), set by a preset or the
//                 slider: 1.00 up to the screen's own shape, never wider (stretchMax below), so it only ever narrows the view.
//                 stretchKey toggles it at any time, also in a run, without a word on screen; it is not bound to any key
//                 until the player picks one (owner, 2026-11-13: "F2 is a weird toggle"; R74, 22 Nov: "unbinded by default").
//   fps           0 follows the screen's refresh (smoothest), a number caps the frame rate, -1 is unlimited
//   rivals        the other runners of a match: ghost, marker or off (camera motion is always on: no setting)
//   voice, pttKey push-to-talk voice chat (voice.js)       voiceVolume  how loud other players are (0..100)
//   look          how fast the view turns when you drag it in the station (5..100; 50 is the default)
// owner, 18 Nov evening: Quality starts on High ("virtually no difference between high and low"; Resolution and Potato do the work).
// A phone or tablet (touch as the main pointer) keeps Auto, which lowers the picture by itself when the frame rate is low.
const PHONE = (() => { try { return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; } catch (e) { return false; } })();
const DEF = { up: 119, down: 115, left: 97, right: 100, up2: 273, down2: 274, left2: 276, right2: 275, resetKey: 114, audio: true, music: false, showFps: false, keystrokes: true, quality: PHONE ? 'auto' : 'high',
  stretch: false, stretchAspect: 1.333, stretchKey: 0, fps: 0, rivals: 'ghost', voice: true, pttKey: 118, voiceVolume: 100, look: 50, volume: 100, radio: false, trainSound: true, resolution: 100, lobbySound: true, cameraShake: true, weather: true, speedLines: true, timeOfDay: 'changing', autoSkip: false, useKey: 101, placesKey: 109,
  chatKey: 13, emote1Key: 49, emote2Key: 50, emote3Key: 51, emote4Key: 52, jumpKey: 32, runKey: 304, cursorKey: 308, lookKey: 99,
  flyKey: 102, emoteModKey: 53 };   // R46 (staffPerks): staff only, shown in Settings only for them: F toggles fly, 5 the celebration   // 18 Nov: every lobby key is a setting (Enter, 1-4, Space, Shift, Alt, C)   // 18 Nov: lobbySound (the lobby's own background sound), useKey (E) and placesKey (M) in the lobby   // trainSound: R16 (unity-batch TrainSound), on by default   // radio: R16 (radio-mount.js), off until the player turns it on
let P; try { P = Object.assign({}, DEF, JSON.parse(localStorage.getItem('rs-keys') || '{}')); } catch (e) { P = Object.assign({}, DEF); }
P.audio = P.audio !== false; // Preserve an explicit mute, including across mobile reloads.
// 19 Nov: a browser that draws WITHOUT the graphics card (a software renderer) cannot run the game at High ("under 22 fps
// at 800x600"). Looked at once at the start, on the real site only (the local test browsers draw in software on purpose;
// ?soft forces it for a test). A player who never chose a quality then starts in Potato, and gets one line saying why.
let SOFT = false;
try {
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname), forced = new URLSearchParams(location.search).has('soft');
  if (forced) SOFT = true;
  else if (!local) { const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'), x = g && g.getExtension('WEBGL_debug_renderer_info');
    SOFT = /SwiftShader|llvmpipe|Basic Render|Software/i.test(x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL) || '') : ''); try { g?.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) { } }
  // R68 (owner, 21 Nov: Potato no longer lowers the resolution, "people can do that themselves manually"): such a browser
  // also starts with the Resolution setting at 50 %, as it starts in Potato: it shows in Settings and the player can change
  // it (kept like any setting once the player saves one). Only while the player never chose a resolution, and only while
  // the browser draws without the graphics card (with hardware acceleration turned on it starts at 100 % again).
  if (SOFT) { let saved = {}; try { saved = JSON.parse(localStorage.getItem('rs-keys') || '{}') || {}; } catch (e) { } if (saved.quality === undefined) P.quality = 'potato';
    if (saved.resolution === undefined) P.resolution = 50;
    setTimeout(() => { try { note('Your browser is drawing the game without the graphics card. Turn on hardware acceleration in the browser settings for a smooth game.'); } catch (e) { } }, 7000); }
} catch (e) { }
// Stretched resolution came back (R74; owner, 22 Nov: "add a strech res button that you can also drag ... bind toggle strech
// res and make it unbinded by default dont show a notification"); it had been taken out on 15 Nov. Off by default: a copy
// saved before it came back (v below 3) starts with it off and with no key. volume: how loud the game is, 0 to 100.
P.lobbySound = false;   // owner, 18 Nov ("honestly maybe just remove the lobby sound"): the lobby's own background sound is always off; its Settings switch is gone (the radio is the lobby's music)
for (const [k, d] of [['useKey', 101], ['placesKey', 109], ['pttKey', 118], ['chatKey', 13], ['emote1Key', 49], ['emote2Key', 50], ['emote3Key', 51], ['emote4Key', 52], ['jumpKey', 32], ['runKey', 304], ['cursorKey', 308], ['lookKey', 99], ['flyKey', 102], ['emoteModKey', 53]]) if (!Number.isInteger(P[k]) || P[k] < 0) P[k] = d;
P.trainSound = true;   // owner, 18 Nov: train sounds cannot be turned off (the switch left Settings); a saved "off" is ignored
if (!(P.v >= 3)) { P.stretch = false; P.stretchKey = 0; P.v = 3; }   // R74: saved before stretch came back (an old F2 default, an old "on"): off, no key
// qpage (owner, 25 Nov: "theres like so many different settings"): ONE Camera shake switch (it was "Screen shake" and "Camera
// shake on lane change") and ONE Weather switch (it was Weather and Lightning); Sky extras is no switch any more (the game
// shows them except in Potato); Time of day is new (changing, day or night). A copy saved before (v below 4): either old
// switch off turns the new one off (the player asked for less shake / no lightning flash, so that stays). The old keys
// (cameraSide, lightning, skyLife) stay in the saved copy untouched and unused, so an older page still reads its own.
if (!(P.v >= 4)) { P.cameraShake = P.cameraShake !== false && P.cameraSide !== false; P.weather = P.weather !== false && P.lightning !== false; P.v = 4; }
P.cameraShake = P.cameraShake !== false; P.weather = P.weather !== false; P.speedLines = P.speedLines !== false;
if (!['changing', 'day', 'night'].includes(P.timeOfDay)) P.timeOfDay = 'changing';
P.stretch = P.stretch === true; P.stretchKey = Number.isInteger(P.stretchKey) && P.stretchKey > 0 ? P.stretchKey : 0;
P.volume = Number.isFinite(Number(P.volume)) ? Math.max(0, Math.min(100, Math.round(Number(P.volume)))) : 100;
const ASPECT = { '4:3': 1.333, '5:4': 1.25, '16:10': 1.6 };   // presets; an older saved copy holds one of these names
const aspectOf = v => { const n = ASPECT[v] || Number(v); return Number.isFinite(n) && n > 0 ? Math.max(1, Math.min(2.4, Math.round(n * 1000) / 1000)) : 1.333; };
P.stretchAspect = aspectOf(P.stretchAspect); delete P.camera;
// R74: the screen's own shape = the game's box, width / height (the canvas here, the game page's frame in the release).
// Stretch may only narrow the 3D view and stretch it to fill: the shape sent is 1.00 at least and never wider than the
// screen (no extra field of view, in ranked or anywhere), so the slider ends at the screen's shape. A screen taller than
// wide (a phone held upright) has no room for it: stretch is not sent there. The release's game page clamps it again.
const screenShape = () => { try { const b = document.getElementById('game')?.getBoundingClientRect(), w = b && b.width > 0 ? b.width : innerWidth, h = b && b.height > 0 ? b.height : innerHeight; return w / Math.max(1, h); } catch (e) { return 16 / 9; } };
const stretchMax = () => Math.max(1, Math.min(2.4, Math.floor(screenShape() * 100) / 100));
const stretchSent = () => { const s = screenShape(); return { on: P.stretch && s >= 1, aspect: Math.max(1, Math.min(aspectOf(P.stretchAspect), Math.floor(Math.min(2.4, s) * 1000) / 1000)) }; };
let sentShape = 0;   // the screen's shape when the stretch was last sent (a resize sends it again, below)
if (!['ghost', 'marker', 'off'].includes(P.rivals)) P.rivals = 'ghost';
// resolution (owner, 18 Nov): the most the game is drawn at, 100 / 75 / 50 % of full. Quality may still draw lower (Low 75 %, Auto when slow).
P.resolution = [100, 75, 50].includes(Number(P.resolution)) ? Number(P.resolution) : 100;
P.look = Number.isFinite(+P.look) ? Math.max(5, Math.min(100, Math.round(+P.look))) : 50;
P.fps = Number.isFinite(+P.fps) ? (+P.fps < 0 ? -1 : +P.fps === 0 ? 0 : Math.max(30, Math.min(1000, Math.round(+P.fps)))) : 0;
const CODE = { ArrowUp: 273, ArrowDown: 274, ArrowRight: 275, ArrowLeft: 276, Space: 32, Enter: 13, Tab: 9, Backspace: 8, ShiftLeft: 304, ShiftRight: 303, ControlLeft: 306, ControlRight: 305, AltLeft: 308, AltRight: 307,
  Backquote: 96, Minus: 45, Equal: 61, BracketLeft: 91, BracketRight: 93, Backslash: 92, Semicolon: 59, Quote: 39, Comma: 44, Period: 46, Slash: 47, CapsLock: 301 };
const NAME = { 273: '↑', 274: '↓', 275: '→', 276: '←', 32: 'Space', 13: 'Enter', 9: 'Tab', 8: 'Back', 304: 'Shift', 303: 'R Shift', 306: 'Ctrl', 305: 'R Ctrl', 308: 'Alt', 307: 'R Alt',
  96: '`', 45: '-', 61: '=', 91: '[', 93: ']', 92: '\\', 59: ';', 39: "'", 44: ',', 46: '.', 47: '/', 301: 'Caps', 2000: 'Wheel ↑', 2001: 'Wheel ↓' };   // 2000 / 2001: the scroll wheel (WHEEL_BINDS below)
function unityCode(e) {
  if (CODE[e.code]) return CODE[e.code];
  if (/^Key[A-Z]$/.test(e.code)) return e.code.charCodeAt(3) + 32;   // a..z -> 97..122
  if (/^Digit[0-9]$/.test(e.code)) return e.code.charCodeAt(5);     // 0..9 -> 48..57
  const f = /^F([1-9]|1[0-2])$/.exec(e.code); if (f) return 281 + Number(f[1]);   // F1..F12 -> 282..293
  return 0;
}
const name = c => NAME[c] || (c >= 97 && c <= 122 ? String.fromCharCode(c - 32) : c >= 48 && c <= 57 ? String.fromCharCode(c) : c >= 282 && c <= 293 ? 'F' + (c - 281) : c ? '?' : '–');
function save() { try { localStorage.setItem('rs-keys', JSON.stringify(P)); } catch (e) { } }
let qualityInstance = null, appliedQuality = null, extrasInstance = null, appliedRivals = null, appliedLook = null, appliedTrain = null, appliedLobbySound = null, appliedHubKeys = null;
const soundEnabled = () => P.audio && !new URLSearchParams(location.search).has('mute');
const soundButton = document.createElement('button');
soundButton.id = 'sound-enable'; soundButton.className = 'sound-enable glass'; soundButton.type = 'button';
// (owner, 2026-11-15: a button that says "Turn sound on" looks unprofessional. It only shows while the player has sound off; now a small speaker icon.)
soundButton.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>'; soundButton.title = 'Sound is off'; soundButton.setAttribute('aria-label', 'Turn game sound on');
document.body.appendChild(soundButton);
function refreshSound() {
  const enabled = soundEnabled(); soundButton.hidden = true;   /* (owner, 2026-11-16: no sound button on the page at all; sound is managed in Settings) */
  document.querySelectorAll('[data-pref="audio"]').forEach(el => el.classList.toggle('on', enabled));
}
// Other parts of the page (voice, the station's tips) follow a changed preference.
const announce = (key, value) => { try { dispatchEvent(new CustomEvent('rs-pref', { detail: { key, value } })); } catch (e) { } };
function setPreference(key, value) {
  P[key] = value;
  if (key === 'audio' && value) {
    const url = new URL(location.href); url.searchParams.delete('mute');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }
  save(); apply();
  announce(key, value);
}
// release (QUALITY.md, seal/SEAL.md section 9): what Auto / High / Low / Potato do, in ONE place.
// Page: the game page's render resolution as reversesurfers.local did it (High 100 %, Low 75 %, Potato 35 %, Auto = the live
// RenderBudget stepping down when frames stay slow and back up when they recover). Game (the seal builder's final names):
// SetQuality 'auto' | 'high' | 'low' (no level hides anything; the game's Auto steps down and back up); Potato = 'low' +
// the potato preference (above: flat textures, the live ApplyPotato).
const GAME_QUALITY = { auto: 'auto', high: 'high', low: 'low', potato: 'low' };
function applyQuality(G, q, percent) {
  if (!Object.hasOwn(GAME_QUALITY, q)) q = 'auto';
  if (G.resolution) G.resolution(q, percent);
  const game = GAME_QUALITY[q];
  if (qualityInstance !== G.instance || appliedQuality !== game) { try { G.instance.SendMessage('Storm edition', 'SetQuality', game); qualityInstance = G.instance; appliedQuality = game; } catch (e) { } }
}function apply() {
  refreshSound();
  document.documentElement?.classList.toggle('stretched', !!P.stretch);
  // 18 Nov (owner: a school Chromebook at 10 fps WITH potato): potato also takes the PAGE's own costs away (menu.css
  // html.potato: no blur behind panels, no soft shadows, no endless animations), not only the game's
  document.documentElement?.classList.toggle('potato', P.quality === 'potato');
  const G = window.__game; if (!G || !G.instance) return;
  // Authored weather and movement use the sound mixer; the retired music stays disabled.
  // The stretch key is the page's (below), so it also works while the page, not the game, has the keyboard.
  // Potato (storm-release-1117): the build's own potato preference (flat textures) plus its Low quality
  // R43: a number cap is kept by the page (game.js preMainLoop skips frames on the screen's beat), not by Unity: Unity's
  // timer loop (used for any cap that does not divide the refresh) reached only ~125 fps here, so 144 / 240 / Own fell below Screen
  window.__fpsCap = P.fps > 0 ? P.fps : 0;
  const st = stretchSent(); sentShape = screenShape();   // R74: stretch clamped to the screen's shape (above)
  const prefs = { pageOwnsEscape: true, keys: false, hitmarkers: false, hitboxes: false, music: false, audio: soundEnabled(), guard: true, stretch: st.on, showFps: P.showFps, potato: P.quality === 'potato', unlimitedFps: P.fps < 0, fpsLimit: 0,
    stretchAspect: st.aspect, masterVolume: P.volume, musicVolume: 0, up: P.up, down: P.down, left: P.left, right: P.right, up2: P.up2, down2: P.down2, left2: P.left2, right2: P.right2,
    menuKey: 0, resetKey: 0, hitboxKey: 0, hitmarkerKey: 0, keysKey: 0, guardKey: 0, stretchKey: 0, fpsKey: 0 };
  G.prefs(prefs);   // release: through the game page (it checks every value and clamps the stretch)
  if (!G.ready) return;   // R27: the game's 'Storm edition' object exists from ready on. An earlier call (the first click while loading) sent into nothing and marked the values as sent; game.js calls this again at ready
  // Unrelated key/sound changes must not restart Auto's measured frame sample.
  applyQuality(G, P.quality || 'auto', P.resolution);
  // LOCAL PREVIEW (the game inside this page; in the release the game page sets its own resolution, G.resolution): the
  // Resolution setting 100 / 75 / 50 % and the page half of Quality (Low 75 %; Potato 100 % since 21 Nov: owner, it keeps full
  // resolution and only takes textures and effects away), through the pixel ratio Unity reads for its canvas every frame. Owner, 18 Nov.
  if (!G.resolution) { try { const M = G.instance.Module; if (!(M.__rsBase > 0)) M.__rsBase = M.devicePixelRatio || 1; M.devicePixelRatio = M.__rsBase * Math.min({ low: 0.75, potato: 1 }[P.quality] || 1, (P.resolution || 100) / 100); } catch (e) { } }
  if (extrasInstance !== G.instance || appliedRivals !== P.rivals) { try { G.instance.SendMessage('Storm edition', 'RivalsShow', P.rivals); appliedRivals = P.rivals; } catch (e) { } }
  if (extrasInstance !== G.instance || appliedLook !== P.look) { try { G.instance.SendMessage('Storm edition', 'HubLook', String(P.look)); appliedLook = P.look; } catch (e) { } }
  // R16 (unity-batch/UNITY-BATCH.md): the train sounds switch; the game does not remember it, so it is sent at ready and on change
  if (extrasInstance !== G.instance || appliedTrain !== P.trainSound) { try { G.instance.SendMessage('Storm edition', 'TrainSound', 'on'); appliedTrain = P.trainSound;   /* always on (owner, 18 Nov) */ } catch (e) { } }
  // owner, 18 Nov: the lobby's own background sound can be switched off (to hear players); sent at ready and on change, like TrainSound
  if (extrasInstance !== G.instance || appliedLobbySound !== P.lobbySound) { try { G.instance.SendMessage('Storm edition', 'LobbySound', P.lobbySound === false ? 'off' : 'on'); appliedLobbySound = P.lobbySound; } catch (e) { } }
  // owner, 18 Nov: the lobby's game-owned keys (jump, run, cursor while held, mouse look on/off) as Unity KeyCode numbers; 0 = no key
  { const hubKeys = JSON.stringify({ jump: P.jumpKey | 0, run: P.runKey | 0, cursor: P.cursorKey | 0, look: P.lookKey | 0 });
    if (extrasInstance !== G.instance || appliedHubKeys !== hubKeys) { try { G.instance.SendMessage('Storm edition', 'HubKeys', hubKeys); appliedHubKeys = hubKeys; } catch (e) { } } }
  // The look switches (qpage, owner 25 Nov), each one game receiver or two, all on 'Storm edition' (game builds 9 and later):
  //   Camera shake  SetCameraShake (19 Nov: no shake of any kind) + SetCameraSide (R31: no bank or jolt from a lane change)
  //   Weather       SetWeather (R45: no rain, snowflakes, blowing leaves) + SetLightning (R45: no bolt, flash, thunder)
  //   Speed lines   SetSpeedLines (R45)
  // As before, each is sent only once the player has switched it OFF (and back to 'on' after that), so a build that does not
  // know one is never sent it while the switch is untouched. Sky extras (SetSkyLife) is never sent: the game's default (on),
  // which Potato takes away by itself. Time of day: game.js G.timeOfDay (the game's LevelLook, see there).
  for (const [pref, method] of FX) {
    const want = P[pref] === false ? 'off' : 'on';
    if ((want === 'off' || appliedFx[method]) && (extrasInstance !== G.instance || appliedFx[method] !== want)) { try { G.instance.SendMessage('Storm edition', method, want); appliedFx[method] = want; } catch (e) { } }
  }
  G.timeOfDay?.(P.timeOfDay);
  extrasInstance = G.instance;
}
const FX = [['cameraShake', 'SetCameraShake'], ['cameraShake', 'SetCameraSide'], ['weather', 'SetWeather'], ['weather', 'SetLightning'], ['speedLines', 'SetSpeedLines']], appliedFx = {};
const BINDS = ['up', 'down', 'left', 'right', 'up2', 'down2', 'left2', 'right2', 'resetKey', 'pttKey', 'stretchKey', 'useKey', 'placesKey', 'chatKey', 'emote1Key', 'emote2Key', 'emote3Key', 'emote4Key', 'jumpKey', 'runKey', 'cursorKey', 'lookKey', 'flyKey', 'emoteModKey'];   // R46: the last two only for staff (staffPerks)
const MOVEMENT_BINDS = ['up','down','left','right','up2','down2','left2','right2'];
const SHARED_BINDS = new Set([...MOVEMENT_BINDS,'pttKey','stretchKey']);
// R27 stays: a run key may also be one of the lobby keys the game itself reads beside walking (HubKeys: Jump, Run, Show
// cursor, Mouse look). Space is Jump in a run and Jump in the lobby for many players, Shift is Roll and Run. The lobby keys
// the page handles (Use, Places, Chat, the emotes) may not be a movement key: there the page did two things, or dropped the emote.
const HUB_GAME_BINDS = new Set(['jumpKey','runKey','cursorKey','lookKey']);
const runAndHub = (a,b) => MOVEMENT_BINDS.includes(a)&&HUB_GAME_BINDS.has(b);
const overlap = (a,b) => !runAndHub(a,b)&&!runAndHub(b,a)&&(SHARED_BINDS.has(a)||SHARED_BINDS.has(b)||(a==='resetKey')===(b==='resetKey'));
// The two staff shortcuts (R46) have a row in Settings only for staff. Where the row is not drawn they belong to nobody:
// they reserve no key (F and 5 stay free for every player) and give way to any other shortcut.
const STAFF_BINDS = ['flyKey','emoteModKey'];
const unseenStaff = k => STAFF_BINDS.includes(k)&&!document.querySelector('[data-bind="'+k+'"]');
const takenBy = (key,code,against=BINDS) => against.filter(k=>k!==key&&P[k]===code&&overlap(key,k));
const bindingConflict = (key,code,against=BINDS) => takenBy(key,code,against).length>0;
function typingIn(e) {
  if (e?.isComposing) return true;
  const element=e?.composedPath?.()[0] ?? e?.target;
  if (element?.closest?.('input, textarea, select')||element?.isContentEditable===true) return true;
  const editable=element?.closest?.('[contenteditable]')?.getAttribute?.('contenteditable')?.toLowerCase();
  return editable===''||editable==='true'||editable==='plaintext-only';
}
const settingsOpen = () => !!document.querySelector('#pause[data-view="settings"]') ||
  (document.documentElement.classList.contains?.('panel-open') && !!document.querySelector('#panel [data-bind]'));
// A key pressed in a text field belongs to the page. The game listens to every key on the page and cancels it: in a
// text field no letter appeared, Backspace did nothing and Enter never sent (owner, 2026-11-15: chat "cant enter").
// Its keypress listener comes before anything the page can add later, so that event only loses its cancel here (this
// file runs long before the game starts); a keydown stops before the game's listener, so typing W does not walk the
// runner. Key releases still go through (a key held when the field took the keyboard must not stay held).
window.addEventListener('keypress', e => { if (typingIn(e)) e.preventDefault = () => { }; }, true);
document.addEventListener('keydown', e => {
  if (!typingIn(e)) {
    if (settingsOpen() && e.key !== 'Escape') e.stopPropagation();
    return;
  }
  if (e.key === 'Escape' && e.target.matches?.('input, textarea')) { e.target.blur(); document.querySelector('#game')?.focus(); }   // Escape leaves the field
  e.stopPropagation();
}, true);
window.__keys = { get: k => k === 'audio' ? soundEnabled() : P[k], set: setPreference, name, code: unityCode, apply, waiting: () => !!(waiting && waiting.isConnected), isReset: e => !!P.resetKey && !e.ctrlKey && !e.metaKey && !e.altKey && unityCode(e) === P.resetKey,
  is: (k, e) => !!P[k] && !e.ctrlKey && !e.metaKey && !e.altKey && unityCode(e) === P[k], typingIn, settingsOpen, aspects: Object.entries(ASPECT).map(([label, value]) => [value, label]), stretchMax };
// Unity resumes its own AudioContext on touchstart/mousedown. Reapply its AudioListener
// preference in the same first gesture, without creating a second audio context or unmuting a saved choice.
let gestureInstance = null;
function applyGestureSound() {
  const instance = window.__game?.instance;
  if (!soundEnabled() || !instance || instance === gestureInstance) return;
  apply(); gestureInstance = instance;
}
for (const event of ['touchstart', 'mousedown', 'keydown']) addEventListener(event, applyGestureSound, { capture: true, passive: true });
refreshSound();
// Show FPS: the page's own counter (the game drew its counter in its old UI, which is gone)
const fpsEl = document.createElement('div'); fpsEl.id = 'fps'; document.body.appendChild(fpsEl);
// R43: the frames the GAME drew (game.js postMainLoop), not this page's requestAnimationFrame (always the screen's rate)
let fN = 0, fT = performance.now(), gN = -1, fRun = false;   // FPS (26 Nov): fRun: the counter's frame callback runs only while Show FPS is on
const gameFrames = () => { try { const f = document.getElementById('game'); return (f && f.contentWindow && f.contentWindow.__gameFrames) ?? window.__gameFrames; } catch (e) { return window.__gameFrames; } };   // release: the game runs in its own page (storm.html)
function fl(now) { if (!P.showFps) { fRun = false; return; } fN++; if (now - fT >= 500) { const g = gameFrames(), n = g >= 0 && gN >= 0 ? g - gN : fN; gN = g >= 0 ? g : -1; fpsEl.textContent = Math.round(n * 1000 / (now - fT)) + ' FPS'; fN = 0; fT = now; } requestAnimationFrame(fl); }
const fpsShow = () => { fpsEl.classList.toggle('on', !!P.showFps); if (P.showFps && !fRun) { fRun = true; fN = 0; gN = -1; fT = performance.now(); requestAnimationFrame(fl); } window.__play && window.__play.keystrokes && window.__play.keystrokes(); }; fpsShow();
// A short note in the middle of the screen, gone after a moment (the stretch key shows none: R74, owner "dont show a notification").
let noteTimer = 0;
function note(text, ms = 1400) {
  let n = document.getElementById('prefnote');
  if (!n) { n = document.createElement('div'); n.id = 'prefnote'; n.setAttribute('role', 'status'); document.body.appendChild(n); }
  n.textContent = text; n.classList.add('on'); clearTimeout(noteTimer); noteTimer = setTimeout(() => n.classList.remove('on'), ms);
}
window.__keys.note = note;
// One repair of what older Settings let through (a page shortcut on a movement key, two lobby shortcuts on one key). The
// staff shortcuts are looked at last, so they never take a key away from a shortcut the player can see. The shortcut that
// loses goes back to its default when that is free, otherwise it has no key; the player is told once, at the first click
// or key press (at load the loading screen is still over the page), and only when one of the visible shortcuts changed.
const checked = [];
let repaired = false, conflicts = false;
for (const key of [...BINDS.filter(k=>!STAFF_BINDS.includes(k)),...STAFF_BINDS]) {
  if (P[key]&&bindingConflict(key,P[key],checked)) {
    repaired=true;
    if (!STAFF_BINDS.includes(key)) conflicts=true;
    P[key]=DEF[key]&&!bindingConflict(key,DEF[key],checked)?DEF[key]:0;
  }
  checked.push(key);
}
if (repaired) save();
if (conflicts) {
  const tell = () => { removeEventListener('pointerdown', tell, true); removeEventListener('keydown', tell, true); note('Some saved shortcuts shared a key. Check their new assignments in Settings.', 6000); };
  addEventListener('pointerdown', tell, true); addEventListener('keydown', tell, true);
}
function refreshRows() {
  document.querySelectorAll('[data-bind]').forEach(x => { if (x !== waiting) x.textContent = name(P[x.dataset.bind]); });
  document.querySelectorAll('[data-pref]').forEach(x => x.classList.toggle('on', x.dataset.pref === 'audio' ? soundEnabled() : !!P[x.dataset.pref]));
  document.querySelectorAll('[data-choice]').forEach(x => x.classList.toggle('on', String(P[x.dataset.choice]) === x.dataset.value));
  document.querySelectorAll('[data-fps-custom]').forEach(x => { if (document.activeElement !== x) x.value = P.fps > 0 && ![60, 120, 144, 240].includes(P.fps) ? P.fps : ''; });
  document.querySelectorAll('[data-range]').forEach(x => { if (document.activeElement !== x) x.value = P[x.dataset.range]; });
  // R74: the slider ends at the screen's shape and shows what is used (the saved shape, or the screen's when that is narrower)
  const top = stretchMax(), used = Math.min(top, aspectOf(P.stretchAspect));
  document.querySelectorAll('[data-aspect]').forEach(x => { const max = String(Math.round(top * 100)); if (x.max !== max) x.max = max; x.disabled = top <= 1; if (document.activeElement !== x) x.value = Math.round(used * 100); });   // no room on a screen taller than wide
  document.querySelectorAll('[data-aspect-value]').forEach(x => { x.textContent = used.toFixed(2); });
  document.querySelectorAll('[data-choice="stretchAspect"]').forEach(x => { x.hidden = Number(x.dataset.value) > top + 1e-9; });   // a shape wider than the screen is not offered
  document.querySelectorAll('[data-shapes]').forEach(x => { x.hidden = !x.querySelector('[data-choice]:not([hidden])'); });
}
window.__keys.refresh = refreshRows;
let waiting = null;
// R27: give up a half-started key change (the cell shows its key again)
function cancelWait() { if (!waiting) return; if (waiting.isConnected) { waiting.textContent = name(P[waiting.dataset.bind]); waiting.classList.remove('wait'); } waiting = null; }
document.addEventListener('click', e => {
  if (e.target.closest('#sound-enable')) { setPreference('audio', true); return; }
  const b = e.target.closest('[data-bind]');
  if (waiting && waiting !== b) cancelWait();   // R27: clicking anything else (Done, another cell, the pause menu) ends a half-started change; it used to bind the next key pressed anywhere
  if (b) { waiting = b; b.classList.add('wait'); b.textContent = '…'; return; }
  const t = e.target.closest('[data-pref]'); if (t) { const k = t.dataset.pref; setPreference(k, k === 'audio' ? !soundEnabled() : !P[k]); t.classList.toggle('on', P[k]); fpsShow(); return; }
  const c = e.target.closest('[data-choice]'); if (c) { const k = c.dataset.choice, v = c.dataset.value; if (k === 'stretchAspect') P.stretch = true;   // R74: picking a shape turns stretch on
    setPreference(k, k === 'fps' || k === 'resolution' ? Number(v) : k === 'stretchAspect' ? aspectOf(v === 'native' ? innerWidth / Math.max(1, innerHeight) : v) : v); refreshRows(); return; }
  if (e.target.closest('[data-act="keys-reset"]')) { Object.assign(P, DEF); save(); apply(); fpsShow(); refreshRows(); announce('*'); }
});
document.addEventListener('change', e => {
  const f = e.target.closest('[data-fps-custom]');
  if (f) { const v = Math.round(Number(f.value)); setPreference('fps', Number.isFinite(v) && v >= 30 ? Math.min(1000, v) : 0); refreshRows(); return; }
});
document.addEventListener('input', e => {
  const a = e.target.closest('[data-aspect]'); if (a) { P.stretch = true; setPreference('stretchAspect', aspectOf(Math.min(Number(a.max) || 240, Number(a.value) || 133) / 100)); refreshRows(); return; }   // R74: dragging it turns stretch on
  const r = e.target.closest('[data-range]'); if (r) setPreference(r.dataset.range, Math.max(0, Math.min(100, Number(r.value) || 0)));
});
addEventListener('keydown', e => {
  if (!waiting) return;
  if (!waiting.isConnected) { waiting = null; return; }   // R27: its panel is gone (a match was found, the panel was closed): no change
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.key === 'Escape') { waiting.textContent = name(P[waiting.dataset.bind]); waiting.classList.remove('wait'); waiting = null; return; }
  if (e.key === 'Delete') { P[waiting.dataset.bind] = 0; waiting.textContent = name(0); waiting.classList.remove('wait'); waiting = null; save(); apply(); announce('*'); return; }   // Delete: no key for this
  const c = unityCode(e); if (!c) return;
  bindWaiting(c);
}, true);
// The half-started change takes c: a key, or a wheel direction (below).
function bindWaiting(c) {
  const key=waiting.dataset.bind;
  const taken=takenBy(key,c);
  if (taken.some(k=>!unseenStaff(k))) {
    cancelWait();
    note('That key is already assigned. Clear that shortcut first.', 2600);
    return;
  }
  for (const k of taken) P[k]=0;   // only a staff shortcut this player has no row for
  P[key]=c;
  cancelWait();
  save();
  apply();
  announce('*');
}
// Scroll wheel binds (owner, 23 Nov: "you cant bind scroll wheel up or down as binds which is bad"). The game already reads
// them: Bind.ScrollUp 2000 and Bind.ScrollDown 2001 (storm-fable Assets/Ranked/Bind.cs; the game's ValidKey keeps both), for
// the run's eight keys, which also walk in the lobby. The lobby's own keys and the page's keys stay keyboard keys: on their
// cells the wheel scrolls the panel as before. The rooms' replay check already allows a wheel jump that fills a frame with U.
const WHEEL_BINDS = ['up', 'down', 'left', 'right', 'up2', 'down2', 'left2', 'right2'];
addEventListener('wheel', e => {
  if (!waiting) return;
  if (!waiting.isConnected) { waiting = null; return; }
  if (!WHEEL_BINDS.includes(waiting.dataset.bind) || !e.deltaY) return;
  e.preventDefault(); e.stopImmediatePropagation();
  bindWaiting(e.deltaY < 0 ? 2000 : 2001);   // away from you = up, as the game reads the wheel
}, { capture: true, passive: false });
// The stretch key: handled here, before the game sees it, so it works in the menu, in the station and in a run alike.
// R74 (owner: "dont show a notification or anything when you toggle it"): it only switches; nothing is shown or played.
addEventListener('keydown', e => {
  if (waiting || e.repeat || typingIn(e) || !window.__keys.is('stretchKey', e)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  setPreference('stretch', !P.stretch); refreshRows();
}, true);
// R74: a changed window shape sends the stretch again (still never wider than the screen); the slider follows
let shapeTimer = 0;
addEventListener('resize', () => { clearTimeout(shapeTimer); shapeTimer = setTimeout(() => { if (P.stretch && Math.abs(screenShape() - sentShape) > 0.001) apply(); refreshRows(); }, 120); });
