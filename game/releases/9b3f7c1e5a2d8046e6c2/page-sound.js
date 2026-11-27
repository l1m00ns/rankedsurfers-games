// page-sound.js (R10 sound pass, storm-release-1117). A classic script: load it in <head>, BEFORE game.js creates the
// Unity instance, because part 1 has to be in place when Unity makes its AudioContext.
//   1. A master limiter on every AudioContext the page makes (Unity's included): every Unity voice connects to
//      context.destination, which here is the input of a limiter (DynamicsCompressor, -3 dBFS, ratio 20, 3 ms / 250 ms)
//      and a trim that takes back the compressor's built-in make-up gain (the Web Audio spec adds about +1.7 dB for these
//      settings). Nothing gets louder; only an overload is held down.
//   2. Tells the game which screen is showing (SendMessage 'Storm edition' 'SoundScene'): the lobby bed plays only on the
//      lobby, never in a match's get-ready / between rounds, on the result card, or under a replay.
//   3. Soft page sounds: menu clicks, switches, a panel opening, the round countdown (3-2-1-Go), round won/lost,
//      Victory/Defeat. Read from play.js's own overlay (no change to play.js). Follows the menu's Sound switch, its volume
//      and ?mute, exactly as the game does.
//   4. window.__sound.moves('today' | 'A' | 'B'): which movement-sound set the game plays (kept in this browser).
// No libraries, no network beyond the page's own audio/ files.
(function () {
  'use strict';
  // ------------------------------------------------------------ 1. master limiter
  const Native = window.AudioContext || window.webkitAudioContext;
  if (Native && !Native.__rsLimited) {
    const realDest = Object.getOwnPropertyDescriptor((window.BaseAudioContext || Native).prototype, 'destination');
    class Limited extends Native {
      constructor(...args) {
        super(...args);
        try {
          const out = realDest.get.call(this), input = this.createGain(), unity = this.createGain(), comp = this.createDynamicsCompressor(), trim = this.createGain();
          comp.threshold.value = -3; comp.knee.value = 0; comp.ratio.value = 20; comp.attack.value = 0.003; comp.release.value = 0.25;
          trim.gain.value = 0.821;   // -1.71 dB: the spec's make-up gain for threshold -3, ratio 20 is (2.85 dB) * 0.6
          input.connect(unity); unity.connect(comp); comp.connect(trim); trim.connect(out);
          unityGainNode = unity; unity.gain.value = wantedUnityGain;
          Object.defineProperty(this, 'destination', { value: input, configurable: true });
          this.__rsLimiter = comp; this.__rsOut = out; this.__rsUnityGain = unity;
        } catch (e) { console.warn('page-sound limiter', e); }
      }
    }
    Limited.__rsLimited = true;
    window.AudioContext = Limited; if (window.webkitAudioContext) window.webkitAudioContext = Limited;
  }
  let unityGainNode = null, wantedUnityGain = 1;
  const viewer = /\/(replay|watch|live)\.html$/.test(location.pathname);
  if (viewer) return;   // the replay views only need the limiter (their game knows it is a replay from its address)

  // ------------------------------------------------------------ settings, as keys.js keeps them
  const muted = () => { const k = window.__keys; return new URLSearchParams(location.search).has('mute') || (k && k.get('audio') === false); };
  const volume = () => { const k = window.__keys, v = k ? Number(k.get('volume')) : 100; return Number.isFinite(v) ? Math.max(0, Math.min(1, v / 100)) : 1; };
  const VOL = { click: 0.2, toggle_on: 0.2, toggle_off: 0.2, open: 0.15, tick: 0.45, go: 0.55, win: 0.55, loss: 0.5 };   // mix-preview.mjs MIX.page
  const FILES = { click: 'ui_click', toggle_on: 'ui_toggle_on', toggle_off: 'ui_toggle_off', open: 'ui_open', tick: 'ui_tick', go: 'ui_go', win: 'ui_win', loss: 'ui_loss' };
  const SFX_V = 'wav2';   // one bump when the Wav files replace the old ones, so a cached page still fetches the new audio

  // ------------------------------------------------------------ 3. page sounds (own small context, made on the first gesture)
  let ctx = null; const buffers = {}; let loading = null;
  function ensure() {
    if (ctx || !Native) return;
    try { ctx = new window.AudioContext(); } catch (e) { return; }
    loading = Promise.all(Object.entries(FILES).map(([k, f]) => fetch('audio/' + f + '.wav?v=' + SFX_V).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => ctx.decodeAudioData(b)).then(d => { buffers[k] = d; }).catch(() => { })));
  }
  function play(kind) {
    if (muted() || !ctx) return;
    const b = buffers[kind]; if (!b) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => { });
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = (VOL[kind] || 0.2) * volume();
    s.connect(g); g.connect(ctx.destination); s.start();
  }
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, ensure, { capture: true, passive: true });
  // buttons: a soft click on press; a switch says on or off after the menu has flipped it; opening a panel a soft swish
  document.addEventListener('click', e => {
    const t = e.target && e.target.closest ? e.target.closest('button, [data-pref], [data-open], a.btn, [role="button"]') : null;
    if (!t || t.disabled) return;
    if (t.matches('[data-pref]')) { setTimeout(() => play(t.classList.contains('on') ? 'toggle_on' : 'toggle_off'), 0); return; }
    if (t.matches('[data-open]')) { play('open'); return; }
    play('click');
  }, true);

  // the round countdown and the outcomes, from play.js's overlay
  let lastCount = '', lastOutcome = null;
  const watch = () => {
    const n = document.getElementById('gx-n'), c = n ? n.textContent.trim() : '';
    if (c !== lastCount) { if (c === 'Go') play('go'); else if (/^[123]$/.test(c)) play('tick'); lastCount = c; }
    const o = document.querySelector('#overlay .gx-overlay'), title = o && o.querySelector('.gx-outcome');
    if (title && o !== lastOutcome) { lastOutcome = o; if (o.classList.contains('is-win')) play('win'); else if (o.classList.contains('is-loss')) play('loss'); }
    if (!o) lastOutcome = null;
  };
  let lastFound = null;
  const watchFound = () => {
    const o = document.querySelector('#overlay .gx-overlay');
    if (o && o !== lastFound && !o.classList.contains('is-win') && !o.classList.contains('is-loss')) playPack('match', 1, 1);
    lastFound = o;
  };
  const startWatch = () => { const ov = document.getElementById('overlay'); if (ov) { const mo = new MutationObserver(() => { watch(); watchFound(); }); mo.observe(ov, { childList: true, subtree: true, characterData: true }); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startWatch); else startWatch();

  // ------------------------------------------------------------ 5. the Wav SFX pack (the folder wav/)
  // The menu's own UI sounds above are the Wav pack, cut to length by tools. During a run this pack also carries the movement:
  // footsteps, jump, roll, land, coin, crash. While it is on, the Unity mix is turned down for those events (the page-side
  // unity gain in the game's own AudioContext), so the old run sounds do not play twice.
  const PACK = {
    jump: 'jump', roll: 'roll', land: 'land', coin: 'coin', crash: 'crash', fall: 'fall',
    stepL: 'step-left', stepR: 'step-right', swish: 'swish', stumble: 'stumble', match: 'match', rankup: 'rankup',
  };
  const PACK_VOL = { jump: .55, roll: .5, land: .45, coin: .55, crash: .72, fall: .55, stepL: .22, stepR: .22, swish: .35, stumble: .5, match: .38, rankup: .42 };
  const PACK_KEY = 'rs-sfx-pack';
  let packOn = true; try { packOn = localStorage.getItem(PACK_KEY) !== 'off'; } catch (e) { }
  const packBuffers = {}, packLoading = {};
  const RUN = { matchId: '', clip: '', coins: 0, active: false, timer: 0, side: 0 };
  async function loadPack(name) {
    if (packBuffers[name]) return packBuffers[name];
    if (packLoading[name]) return packLoading[name];
    if (!ctx) return null;
    packLoading[name] = fetch('audio/pack/' + name + '.wav?v=' + SFX_V).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => ctx.decodeAudioData(b)).then(d => { packBuffers[name] = d; return d; }).catch(() => null);
    return packLoading[name];
  }
  function playPack(name, rate = 1, volume = 1) {
    if (!packOn || muted()) return;
    ensure(); if (!ctx) return;
    if (!PACK[name]) return;
    const b = packBuffers[PACK[name]];
    if (!b) { loadPack(PACK[name]); return; }
    if (ctx.state === 'suspended') ctx.resume().catch(() => { });
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; s.playbackRate.value = Math.max(.5, Math.min(2, rate));
    g.gain.value = (PACK_VOL[name] || .3) * volume * volumeLevel();
    s.connect(g); g.connect(ctx.destination); s.start();
  }
  const volumeLevel = () => { const k = window.__keys, v = k ? Number(k.get('volume')) : 100; return Number.isFinite(v) ? Math.max(0, Math.min(1, v / 100)) : 1; };
  const stopSteps = () => { if (RUN.timer) { clearInterval(RUN.timer); RUN.timer = 0; } };
  const startSteps = () => {
    if (RUN.timer || !packOn || muted()) return;
    RUN.timer = setInterval(() => {
      if (!RUN.active || RUN.clip !== 'run' || muted()) return;
      RUN.side = 1 - RUN.side;
      playPack(RUN.side ? 'stepR' : 'stepL', .94 + Math.random() * .12, .9);
    }, 165);
  };
  addEventListener('rs:run-frame', (e) => {
    const m = e.detail || {}; if (!m) return;
    if (m.matchId && m.matchId !== RUN.matchId) { RUN.matchId = m.matchId; RUN.coins = 0; RUN.clip = ''; }
    const clip = String(m.clip || '');
    if (clip && clip !== RUN.clip) {
      if (clip === 'jump') playPack('jump', .98 + Math.random() * .04);
      else if (clip === 'roll') playPack('roll');
      else if (RUN.clip === 'jump' || RUN.clip === 'roll') playPack('land', .98 + Math.random() * .04);
      else if (clip === 'stumble') playPack('stumble');
    }
    const coins = Number(m.coins) || 0;
    if (coins > RUN.coins) playPack('coin', .98 + Math.random() * .04, Math.min(1, .5 + (coins - RUN.coins) * .1));
    RUN.coins = Math.max(RUN.coins, coins);
    RUN.clip = clip; RUN.active = true;
    if (clip === 'run') startSteps(); else stopSteps();
  });
  addEventListener('rs:run-end', () => {
    stopSteps(); if (!RUN.active) return; RUN.active = false;
    playPack('crash', 1, .9); setTimeout(() => { RUN.clip = ''; }, 250);
  });
  // The page owns the game's AudioContext destination through this gain. Only a run is replaced; the lobby beds, train
  // and weather keep the game's own mix. The iframe has its own page-sound.js: its window.__sound.setUnityGain is the hook.
  function syncUnityGain() {
    if (!window.__game) return;   // inside the game page there is no parent __game: never overwrite the parent's choice
    const mute = packOn && !!window.__game.inRun;
    try { document.getElementById('game')?.contentWindow?.__sound?.setUnityGain?.(mute ? 0 : 1); } catch (e) { }
  }
  addEventListener('rs-pref', (e) => { if (e.detail?.key === 'audio') syncUnityGain(); });
  setInterval(syncUnityGain, 250);
  window.__sfx = {
    names: Object.keys(PACK),
    play: (name, opt = {}) => playPack(name, opt.rate || 1, opt.volume ?? 1),
    async preview(path, volume = .55) {
      ensure(); if (!ctx) return false;
      try { const r = await fetch((window.RS_MEDIA_URL || window.RS_URL || (p => p))('/sfx/' + String(path).split('/').map(encodeURIComponent).join('/'))); if (!r.ok) return false; const b = await ctx.decodeAudioData(await r.arrayBuffer()); const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = Math.max(0, Math.min(1, volume)) * volumeLevel(); s.connect(g); g.connect(ctx.destination); s.start(); return true; } catch { return false; }
    },
    manifest: () => fetch('/sfx-manifest.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
    get enabled() { return packOn; },
    set enabled(v) { packOn = !!v; try { localStorage.setItem(PACK_KEY, packOn ? 'on' : 'off'); } catch (e) { } if (!packOn) stopSteps(); syncUnityGain(); },
    async preload() { ensure(); const names = Object.values(PACK); await Promise.all(names.map(loadPack)); return names.filter(n => !!packBuffers[n]).length; },
    get loaded() { return Object.keys(packBuffers); },
  };

  // ------------------------------------------------------------ 2. which screen (the game's SoundScene) and 4. the movement set
  let sentScene = null, sentInst = null, sentMoves = null;
  const MOVES_KEY = 'rs-sound-moves';
  // R16 (owner, 17 Nov): keep TODAY's movement sounds. The page sends 'today' unless a tester picked a set with
  // __sound.moves(...); the Unity side's DefaultMoves should say "today" too when it is applied (INTEGRATED.md).
  const DEFAULT_MOVES = 'today';
  const savedMoves = () => { try { return localStorage.getItem(MOVES_KEY) || DEFAULT_MOVES; } catch (e) { return DEFAULT_MOVES; } };
  function scene() {
    const G = window.__game, P = window.__play, st = P && P.state ? P.state() : 'idle';
    if (G && G.viewer) return 'replay';
    if (st === 'idle' || st === 'search') return 'lobby';
    if (st === 'found' || st === 'match') return 'match';
    if (st === 'result' || st === 'leaving') return 'result';
    return '';   // practice: the game knows (run, then the crash card)
  }
  setInterval(() => {
    const G = window.__game, inst = G && G.ready && G.instance; if (!inst) return;
    const s = scene(), m = savedMoves();
    try {
      if (s !== sentScene || inst !== sentInst) { inst.SendMessage('Storm edition', 'SoundScene', s); sentScene = s; }
      if (m && (m !== sentMoves || inst !== sentInst)) { inst.SendMessage('Storm edition', 'SoundMoves', m); sentMoves = m; }
      sentInst = inst;
    } catch (e) { }
  }, 250);
  window.__sound = {
    play,
    moves(set) { try { if (set) localStorage.setItem(MOVES_KEY, set); else localStorage.removeItem(MOVES_KEY); } catch (e) { } sentMoves = null; },
    scene,
    setUnityGain(v) {
      const gain = Math.max(0, Math.min(1, Number(v)));
      if (Math.abs(gain - wantedUnityGain) < .001) return;
      wantedUnityGain = gain;
      if (!unityGainNode) return;   // Unity has not made its AudioContext yet: the value is kept and applied in the wrapper
      try { unityGainNode.gain.setTargetAtTime(gain, (unityGainNode.context?.currentTime || 0), .02); } catch (e) { unityGainNode.gain.value = gain; }
    },
  };
})();
