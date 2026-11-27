// radio.js: the radio panel (R11, storm-release-1117). Music through the official YouTube and SoundCloud players.
//
//   OFF by default. While off there is nothing on the page at all (no panel, no listener, no timer).
//   Switched on (Settings): the panel shows, still with nothing from YouTube or SoundCloud. Their script and player
//   load only when the player presses Play (a click: the browsers' autoplay rule and the embed rules both want that).
//   Before Play the card is one row; the player (200 x 200, YouTube's minimum) appears under it only once Play is pressed.
//   The player stays visible while it plays (YouTube: at least 200 x 200, nothing over it). Hiding the panel pauses it,
//   and so does switching to another tab (no background playback). It never keeps the keyboard: a click in the
//   player hands the keys straight back to the game.
//   Links are data: radio-core.js checks them and rebuilds the address from the checked ids only.
//   Nothing is sent to our server; "My link" stays in this browser (localStorage 'rs-radio').
//
//   import { createRadio } from './radio/radio.js';
//   const radio = createRadio({ stations: await (await fetch('radio/stations.json')).json() });
//   radio.setEnabled(true | false);   // the Settings switch
// See INTEGRATE.md.
import { parseLink, youtubeSrc, soundcloudSrc, readStations, readSaved, writeSaved } from './radio-core.js';

const YT_API = 'https://www.youtube.com/iframe_api';
const SC_API = 'https://w.soundcloud.com/player/api.js';
const LOAD_TIMEOUT = 15000;
// With no video shown the player cannot say why it does not start (an ad, a notice): the row says it and points at "Show video".
export const NOT_STARTED = 'YouTube has not started this track (an ad or a notice may be showing). Open "more" and press "Show video" to see it.';
const UPCOMING_WAIT = 6000;   // how long a list entry may stay "unstarted" with no length before it is skipped
const YT_ERRORS = {
  2: 'That video id is not valid.', 5: 'This video cannot play in the browser player.', 100: 'That video was removed or is private.',
  101: 'The owner of this video does not allow it to play on other sites.', 150: 'The owner of this video does not allow it to play on other sites.',
  153: 'YouTube did not get the site\'s address (Referer). Check the page\'s Referrer-Policy.'
};
// Least rights that still play (checked in Chrome, see RADIO.md): scripts and its own origin (it is another site, so
// that does not let it reach ours), pop-ups so its title and logo links still open YouTube / SoundCloud in a new tab.
export const SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox';
export const ALLOW = 'autoplay; encrypted-media';
// The site's pages are "cross-origin isolated" (Cross-Origin-Embedder-Policy: require-corp + Cross-Origin-Opener-Policy:
// same-origin, for the game). Under that policy a browser refuses a frame from another site unless that site opts in
// (YouTube and SoundCloud do not) or the frame is "credentialless": Chrome and Edge 110+ then load it as a fresh, signed-out
// visitor (no YouTube cookies in the frame). Firefox and Safari have no credentialless frame, so there the player cannot
// load on such a page and the radio says so instead of showing an empty box. On a page without those headers nothing
// changes. (R24, checked in Chrome on the local release site 18 Nov 2026: STATIONS-2026-11-18.md.)
export const isolatedPage = W => { try { return W.crossOriginIsolated === true; } catch { return false; } };
export const frameRefusedHere = W => { try { return isolatedPage(W) && !(W.HTMLIFrameElement && 'credentialless' in W.HTMLIFrameElement.prototype); } catch { return false; } };
export const NEEDS_CHROMIUM = 'The radio needs Chrome or Edge: this browser does not let the music player load on this site.';

// ------------------------------------------------------------------ loading the two official player scripts
function loadScript(W, D, src, ready, done) {
  return new Promise((resolve, reject) => {
    const now = ready(); if (now) return resolve(now);
    let settled = false, timer = 0;
    const finish = (err, val) => { if (settled) return; settled = true; W.clearTimeout(timer); err ? reject(err) : resolve(val); };
    done(v => finish(null, v));
    const old = [...(D.head?.children || [])].find(s => s.tagName === 'SCRIPT' && s.getAttribute('src') === src);
    if (!old) {
      const s = D.createElement('script');
      s.setAttribute('src', src); s.async = true;
      s.addEventListener('error', () => finish(Error('blocked')));
      (D.head || D.documentElement).appendChild(s);
    }
    timer = W.setTimeout(() => finish(Error('timeout')), LOAD_TIMEOUT);
  });
}
export const loaders = {
  youtube(W, D) {
    return loadScript(W, D, YT_API, () => W.YT && W.YT.Player ? W.YT : null, ok => {
      const prev = W.onYouTubeIframeAPIReady;
      W.onYouTubeIframeAPIReady = () => { try { prev && prev(); } catch { } ok(W.YT); };
    });
  },
  soundcloud(W, D) {
    let poll = 0;
    return loadScript(W, D, SC_API, () => W.SC && W.SC.Widget ? W.SC : null, ok => {
      poll = W.setInterval(() => { if (W.SC && W.SC.Widget) { W.clearInterval(poll); ok(W.SC); } }, 50);
      W.setTimeout(() => W.clearInterval(poll), LOAD_TIMEOUT + 100);
    });
  }
};

// ------------------------------------------------------------------ the two players, behind one small interface
function frame(W, D, src, title) {
  const f = D.createElement('iframe');
  if (isolatedPage(W)) f.setAttribute('credentialless', '');   // before the address is set: it decides how the frame loads
  f.setAttribute('title', title);
  f.setAttribute('sandbox', SANDBOX);
  f.setAttribute('allow', ALLOW);
  f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');   // YouTube needs the site's address (RMF)
  f.setAttribute('tabindex', '-1');
  f.setAttribute('src', src);
  f.className = 'rr-frame';
  return f;
}
async function youtubePlayer(env, box, link, cb) {
  const YT = await env.load.youtube(env.W, env.D);
  const f = frame(env.W, env.D, youtubeSrc(link, { origin: env.origin, host: env.youtubeHost, autoplay: !env.silent }), 'YouTube player');
  box.appendChild(f);
  let errorsInRow = 0, dead = false, waits = 0, stuck = 0, autoplayBlocked = false;
  return new Promise((resolve, reject) => {
    // A list entry that has not started yet (a scheduled premiere on top of a channel's uploads) never plays and raises no
    // error: the player just stays "unstarted" with no length. Move on to the next entry (at most 5 in a row). A video the
    // browser would not autoplay has a length and is left alone ("Press Play to start.").
    const watch = () => {
      env.W.clearTimeout(stuck); if (!link.list || dead) return;
      stuck = env.W.setTimeout(() => {
        try {
          if (dead || autoplayBlocked || p.getPlayerState() !== -1) return;
          if (!(Number(p.getDuration()) > 0)) { if (++waits <= 5) { cb.note('This one has not started yet. Skipping it.'); p.nextVideo(); watch(); } }
          else if (!env.videoShown()) cb.note(NOT_STARTED);   // it has a length but does not start, and nobody can see why
        } catch { }
      }, UPCOMING_WAIT);
    };
    const t = env.W.setTimeout(() => { dead = true; reject(Error('no-player')); }, LOAD_TIMEOUT);   // the frame never answered
    const p = new YT.Player(f, { events: {
      onReady: () => { env.W.clearTimeout(t); if (dead) return; try { p.setVolume(cb.volume()); if (env.silent) { p.mute(); p.playVideo(); } } catch { } watch(); resolve(api); },   // silent: starts only once muted
      onStateChange: e => { const s = { '-1': 'idle', 0: 'ended', 1: 'playing', 2: 'paused', 3: 'buffering', 5: 'idle' }[e.data] || 'idle'; if (s === 'playing') { errorsInRow = 0; waits = 0; autoplayBlocked = false; } if (e.data === -1) watch(); cb.state(s); },
      onAutoplayBlocked: () => { autoplayBlocked = true; cb.state('blocked'); },
      onError: e => {
        const msg = YT_ERRORS[e.data] || 'YouTube could not play this.';
        if (link.list && ++errorsInRow <= 5) { cb.note(msg + ' Skipping it.'); env.W.setTimeout(() => { try { p.nextVideo(); } catch { } }, 800); return; }
        cb.error(msg);
      }
    } });
    const api = {
      iframe: f, multi: !!link.list,
      play: () => p.playVideo(), pause: () => p.pauseVideo(), next: () => p.nextVideo(), volume: v => p.setVolume(v),
      time: async () => Number(p.getCurrentTime()) || 0,
      level: async () => ({ volume: p.getVolume(), muted: p.isMuted() }),
      destroy: () => { dead = true; env.W.clearTimeout(stuck); try { p.destroy(); } catch { } f.remove(); }
    };
  });
}
async function soundcloudPlayer(env, box, link, cb) {
  const SC = await env.load.soundcloud(env.W, env.D);
  const f = frame(env.W, env.D, soundcloudSrc(link, { autoplay: !env.silent }), 'SoundCloud player');
  box.appendChild(f);
  return new Promise((resolve, reject) => {
    let ready = false;
    const t = env.W.setTimeout(() => reject(Error('no-player')), LOAD_TIMEOUT);
    const w = SC.Widget(f), E = SC.Widget.Events;
    w.bind(E.READY, () => { env.W.clearTimeout(t); ready = true; try { w.setVolume(cb.volume()); if (env.silent) w.play(); } catch { } resolve(api); });   // silent: starts only at volume 0
    w.bind(E.PLAY, () => cb.state('playing'));
    w.bind(E.PAUSE, () => cb.state('paused'));
    w.bind(E.FINISH, () => cb.state('ended'));
    w.bind(E.ERROR, () => { if (!ready) { env.W.clearTimeout(t); reject(Error('sc-error')); } else cb.error('SoundCloud could not play this (removed, private or blocked here).'); });
    const api = {
      iframe: f, multi: !!link.multi,
      play: () => w.play(), pause: () => w.pause(), next: () => w.next(), volume: v => w.setVolume(v),
      time: () => new Promise(r => { try { w.getPosition(ms => r((Number(ms) || 0) / 1000)); } catch { r(0); } }),
      level: () => new Promise(r => { try { w.getVolume(v => r({ volume: Number(v), muted: Number(v) === 0 })); } catch { r(null); } }),
      destroy: () => { try { [E.READY, E.PLAY, E.PAUSE, E.FINISH, E.ERROR].forEach(x => w.unbind(x)); } catch { } f.remove(); }
    };
  });
}

// ------------------------------------------------------------------ the panel
function h(D, tag, cls, text) { const e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

/**
 * opts: stations (parsed stations.json) | window, document, storage (tests) | focusTarget() -> the game canvas
 *       place() -> 'menu' | 'lobby' | 'run' (default: from <html> classes ingame / hub) | isRanked() -> bool
 *       load: { youtube, soundcloud } (tests) | mountIn (default document.body)
 */
export function createRadio(opts = {}) {
  const W = opts.window || globalThis.window, D = opts.document || W.document;
  const store = opts.storage !== undefined ? opts.storage : (() => { try { return W.localStorage; } catch { return null; } })();
  const cfg = readStations(opts.stations);
  for (const w of cfg.warnings) { try { W.console?.warn('radio: ' + w); } catch { } }
  const read = () => { try { return store ? store.getItem('rs-radio') : null; } catch { return null; } };
  const saved = readSaved(read(), cfg.kinds);
  // a station's name tag for remembering it: its first link (a station with several lists keeps the same tag whichever list plays)
  const tag = st => st && st.links && st.links[0] ? st.links[0].canonical : st && st.link ? st.link.canonical : null;
  const save = () => { try { store && store.setItem('rs-radio', writeSaved({ ...S, at: S.station >= 0 ? tag(cfg.stations[S.station]) : null })); } catch { } };
  const S = { on: false, volume: saved.volume, station: saved.station, my: saved.my, status: 'idle', playing: false, message: '' };
  if (S.station === -1 && !S.my) S.station = 0;
  // A list station is remembered by its link, so reordering stations.json never moves a returning player to another
  // station. A choice saved before 18 Nov 2026 is only a place number, which may now be a different station: it falls
  // back to the first station, the owner's main one. A new player starts on the first station too.
  if (S.station !== -1) { const i = saved.at ? cfg.stations.findIndex(x => (x.links || (x.link ? [x.link] : [])).some(l => l.canonical === saved.at)) : -1; S.station = i >= 0 ? i : 0; }
  // menu copy (R16, owner 17 Nov): a PLACEHOLDER entry is never shown to players as a station. With no real station the
  // list says "No stations yet"; "My link" still works. The selection never rests on a placeholder.
  const real = () => cfg.stations.map((s, i) => i).filter(i => !cfg.stations[i].placeholder && cfg.stations[i].link);
  if (S.station !== -1 && !real().includes(S.station)) S.station = real()[0] ?? (S.my ? -1 : 0);
  // silent (tests on a PC where someone is listening): every player is held at volume 0 and muted, whatever the slider says
  // No video shown (the owner's decision of 18 Nov 2026, RADIO.md): the card stays one row while it plays; the frame is
  // in the page at its real size but clipped out of sight (radio.css). stations.json "showVideo": true, or "Show video"
  // under "more", shows the 200 x 200 player again.
  let video = !!cfg.showVideo;
  const env = { W, D, load: opts.load || loaders, origin: W.location?.origin, youtubeHost: cfg.youtubeHost, silent: !!opts.silent, videoShown: () => video };
  const level = () => env.silent ? 0 : S.volume;

  let el = null, ui = null, player = null, loading = null, place = 'menu', hidden = false, observer = null;
  let resumeAfterRun = false, resumeOnShow = false, gen = 0;
  const source = () => S.station === -1 ? (S.my ? { name: 'My link', kind: S.my.kind, link: S.my } : null) : cfg.stations[S.station] || null;
  const playable = s => !!(s && !s.placeholder && s.link);
  const focusGame = () => { try { const g = opts.focusTarget ? opts.focusTarget() : D.getElementById('game'); g && g.focus && g.focus({ preventScroll: true }); } catch { } };
  const announce = () => { try { W.dispatchEvent(new W.CustomEvent('rs-radio', { detail: { playing: S.playing, on: S.on } })); } catch { } };

  function setStatus(s) {
    S.status = s; const was = S.playing; S.playing = s === 'playing' || s === 'buffering';
    if (s === 'blocked') say('Press Play to start.');
    if (s === 'playing') say('');
    render(); if (was !== S.playing) announce();
  }
  function say(m) { S.message = m; if (ui) ui.msg.textContent = m; shape(); }

  // ---- building the card (textContent only: nothing a player typed is ever parsed as HTML)
  // The look (R24, 18 Nov 2026 evening; owner: "i dont want the video to just block view", "that simple look"): ONE row
  // before Play: Radio | station | Play | volume | more. No box before a player exists. After Play the official player
  // sits under the row at exactly 200 x 200 (YouTube's minimum), with Pause / Next / Stop / volume under it. The station
  // list and "more" (your own link, Open on YouTube) open INSIDE the card and push the player down: nothing is ever
  // drawn over the player, and it is never hidden while it plays.
  let openPart = '';   // '' | 'stations' | 'more'
  function open(part) { openPart = part; render(); }
  function build() {
    el = h(D, 'section', 'rs-radio glass'); el.id = 'rs-radio'; el.setAttribute('aria-label', 'Radio');
    const title = h(D, 'b', 'rr-title', 'Radio');
    const pick = h(D, 'button', 'rr-pick'), now = h(D, 'span', 'rr-now'); pick.type = 'button'; pick.append(now, h(D, 'span', 'rr-caret'));
    const icon = (cls, label) => { const b = h(D, 'button', 'rr-btn rr-ic ' + cls); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; return b; };
    const toggle = icon('rr-play', 'Play'), next = icon('rr-next', 'Next track'), stopB = icon('rr-stop', 'Stop and close the player'), more = icon('rr-more', 'More: your own link, open on YouTube');
    const vol = h(D, 'input', 'srange rr-vol'); vol.type = 'range'; vol.min = '0'; vol.max = '100'; vol.step = '1'; vol.value = String(S.volume); vol.setAttribute('aria-label', 'Radio volume');
    const list = h(D, 'div', 'rr-stations'); list.hidden = true;
    const screen = h(D, 'div', 'rr-screen'), empty = h(D, 'div', 'rr-empty');   // empty: only the marker the player code switches; it is never put on the page
    const extra = h(D, 'div', 'rr-extra'); extra.hidden = true;
    const form = h(D, 'form', 'rr-my'), input = h(D, 'input', 'rr-input'), use = h(D, 'button', 'rr-btn', 'Play link');
    input.type = 'url'; input.setAttribute('inputmode', 'url'); input.setAttribute('autocomplete', 'off'); input.setAttribute('spellcheck', 'false'); input.maxLength = 400;
    input.setAttribute('placeholder', cfg.kinds.soundcloud ? 'Your YouTube or SoundCloud link' : 'Your YouTube link'); input.setAttribute('aria-label', 'Your own link');
    use.type = 'submit'; form.append(input, use);
    const msg = h(D, 'p', 'rr-msg'); msg.setAttribute('role', 'status');
    const src = h(D, 'a', 'rr-src'); src.target = '_blank'; src.rel = 'noopener';
    const vid = h(D, 'button', 'rr-btn rr-video'); vid.type = 'button';
    extra.append(form, src, vid);
    el.append(title, pick, toggle, next, stopB, vol, more, list, extra, screen, msg);
    ui = { title, pick, now, screen, empty, toggle, next, stop: stopB, vol, more, list, extra, form, input, msg, src, vid };
    vid.addEventListener('pointerdown', e => e.preventDefault());
    vid.addEventListener('click', () => { video = !video; if (video && S.message === NOT_STARTED) say(''); render(); focusGame(); });

    // buttons never take the keyboard (pressing down on them would move focus off the game)
    for (const b of [pick, toggle, next, stopB, more]) b.addEventListener('pointerdown', e => e.preventDefault());
    pick.addEventListener('click', () => { open(openPart === 'stations' ? '' : 'stations'); focusGame(); });
    more.addEventListener('click', () => { open(openPart === 'more' ? '' : 'more'); focusGame(); });
    toggle.addEventListener('click', () => { S.playing ? pause() : play(); focusGame(); });
    next.addEventListener('click', () => { nextTrack(); focusGame(); });
    stopB.addEventListener('click', () => { stop(); focusGame(); });
    vol.addEventListener('input', () => setVolume(Number(vol.value)));
    vol.addEventListener('change', () => { if (place === 'run') focusGame(); });
    vol.addEventListener('pointerup', focusGame);
    form.addEventListener('submit', e => { e.preventDefault(); const ok = useLink(input.value); if (ok) { input.blur?.(); open(''); focusGame(); } });
    (opts.mountIn || D.body).appendChild(el);
    renderStations(); render();
  }
  function renderStations() {
    if (!ui) return;
    ui.list.textContent = '';
    const item = (text, i, cls) => {
      const b = h(D, 'button', 'rr-st' + (cls || ''), text); b.type = 'button'; b.dataset.i = String(i);
      b.addEventListener('pointerdown', e => e.preventDefault());
      b.addEventListener('click', () => { openPart = ''; select(i, true); render(); focusGame(); });
      ui.list.appendChild(b); return b;
    };
    if (!real().length) ui.list.appendChild(h(D, 'p', 'rr-none', 'No stations yet'));   // menu copy: placeholders are not listed
    cfg.stations.forEach((s, i) => { if (s.placeholder || !s.link) return; item(s.name, i); });
    if (S.my) item('My link', -1, ' mine');
  }
  // the card is a pill while it is one row, a rounded card as soon as anything sits under the row
  function shape() { if (el) el.classList.toggle('tall', !!openPart || !!S.message || (video && (!!player || !!loading))); }
  function render() {
    if (!el) return;
    const s = source();
    el.dataset.place = place; el.classList.toggle('hidden-player', hidden); el.classList.toggle('playing', S.playing);
    el.classList.toggle('has-player', !!player || !!loading); el.classList.toggle('show-video', video); shape();
    ui.screen.setAttribute('aria-hidden', String(!video)); ui.vid.textContent = video ? 'Hide video' : 'Show video';
    ui.now.textContent = playable(s) ? s.name : 'No stations yet';   // menu copy: never a placeholder's name
    ui.pick.setAttribute('aria-label', 'Station: ' + ui.now.textContent + '. Change station'); ui.pick.setAttribute('aria-expanded', String(openPart === 'stations'));
    ui.more.setAttribute('aria-expanded', String(openPart === 'more'));
    ui.list.hidden = openPart !== 'stations'; ui.extra.hidden = openPart !== 'more';
    const label = S.playing ? 'Pause' : 'Play'; ui.toggle.setAttribute('aria-label', label); ui.toggle.title = label; ui.toggle.disabled = !playable(s);
    ui.next.disabled = !playable(s); ui.stop.disabled = !(player || loading);
    for (const b of ui.list.children) b.classList.toggle('on', Number(b.dataset.i) === S.station);
    if (s && s.link) { ui.src.textContent = s.kind === 'youtube' ? 'Open on YouTube' : 'Open on SoundCloud'; ui.src.href = s.link.canonical; ui.src.hidden = false; }
    else { ui.src.textContent = ''; ui.src.hidden = true; ui.src.removeAttribute?.('href'); }
    // in a ranked run with "unload" the whole radio steps aside (no player frame on the page during the round)
    el.hidden = runMode() === 'unload';
  }
  const runMode = () => place !== 'run' ? 'menu' : (isRanked() ? cfg.duringRanked : cfg.duringPractice);
  const isRanked = () => { try { return opts.isRanked ? !!opts.isRanked() : !!W.__game?.rankedRun; } catch { return false; } };

  // ---- the player
  function drop() {
    gen++; loading = null;
    if (player) { const p = player; player = null; try { p.destroy(); } catch { } }
    W.removeEventListener('blur', onBlur);
    if (ui) ui.empty.hidden = false;
    setStatus('idle');
  }
  function start() {
    const s = source(); if (!playable(s)) { say('This station is empty: the owner has not picked it yet.'); return; }
    // a station with several lists (stations.json "links"): one of them, picked at random, each time it is started
    if (s.links && s.links.length > 1) s.link = s.links[Math.min(s.links.length - 1, Math.floor((opts.random || Math.random)() * s.links.length))];
    drop();
    if (!cfg.kinds[s.kind]) { say(s.kind === 'soundcloud' ? 'SoundCloud is switched off on this site.' : 'YouTube is switched off on this site.'); return; }
    const my = ++gen; hidden = false; if (ui) ui.empty.hidden = true;
    W.addEventListener('blur', onBlur);
    setStatus('loading'); say(s.kind === 'youtube' ? 'Loading YouTube…' : 'Loading SoundCloud…');
    const cb = { volume: level, state: st => { if (my === gen) setStatus(st); }, note: m => { if (my === gen) say(m); }, error: m => { if (my === gen) { say(m); setStatus('error'); } } };
    loading = (s.kind === 'youtube' ? youtubePlayer : soundcloudPlayer)(env, ui ? ui.screen : D.body, s.link, cb).then(p => {
      if (my !== gen) { p.destroy(); return; }
      loading = null; player = p; render();
      if (applyRun()) return;
      if (D.hidden) { resumeOnShow = true; try { p.pause(); } catch { } }
    }, e => {
      if (my !== gen) return;
      loading = null; [...(ui?.screen.children || [])].forEach(c => c !== ui.empty && c.remove()); if (ui) ui.empty.hidden = false;
      W.removeEventListener('blur', onBlur);
      say(e && e.message === 'blocked' ? 'Could not reach ' + (s.kind === 'youtube' ? 'YouTube' : 'SoundCloud') + ' (blocked or offline).'
        : e && e.message === 'sc-error' ? 'SoundCloud could not open this link (removed, private or blocked here).'
          : e && e.message === 'no-player' && frameRefusedHere(W) ? NEEDS_CHROMIUM   // the script came, the frame did not: this browser refused it under the site's isolation headers
            : 'The player did not answer. Try again or pick another station.');
      setStatus('error');
    });
    render();
  }
  function play() {
    if (!S.on) return;
    if (hidden) setHidden(false);
    if (player) { try { player.play(); } catch { } return; }
    if (!loading) start();
  }
  function pause() { resumeAfterRun = false; resumeOnShow = false; if (player) { try { player.pause(); } catch { } } }
  // Stop: the player leaves the page and the card is one row again (the way to get the video out of the view)
  function stop() { resumeAfterRun = false; resumeOnShow = false; drop(); say(''); render(); }
  function nextTrack() {
    if (player && player.multi) { try { player.next(); } catch { } return; }
    const n = cfg.stations.length; if (!n || !real().length) return;   // menu copy: never lands on a placeholder
    let i = S.station; for (let k = 0; k < n; k++) { i = (i + 1) % n; if (playable(cfg.stations[i])) break; }
    select(i, true);
  }
  function select(i, andPlay) {
    if (i === -1 ? !S.my : !cfg.stations[i]) return;
    S.station = i; save(); renderStations();
    if (andPlay && playable(source())) start(); else { drop(); render(); }
  }
  function useLink(text) {
    const r = parseLink(text);
    if (!r.ok) { say(r.reason); return false; }
    if (!cfg.kinds[r.kind]) { say(r.kind === 'soundcloud' ? 'SoundCloud links are switched off on this site.' : 'YouTube links are switched off on this site.'); return false; }
    S.my = r; if (ui) ui.input.value = ''; select(-1, true); return true;
  }
  function setVolume(v) { S.volume = Math.max(0, Math.min(100, Math.round(Number(v) || 0))); if (ui) ui.vol.value = String(S.volume); save(); if (player) { try { player.volume(level()); } catch { } } }
  function setHidden(v) { hidden = !!v; if (hidden) pause(); render(); }

  // ---- the keyboard: a click in the player moves focus into its frame; hand it back to the game at once
  function onBlur() { W.setTimeout(() => { if (player && D.activeElement === player.iframe) focusGame(); }, 0); }
  // ---- another tab: no background playback
  function onVisibility() {
    if (D.hidden) { if (S.playing && player) { resumeOnShow = true; try { player.pause(); } catch { } } }
    else if (resumeOnShow) { resumeOnShow = false; if (player && !hidden && runMode() !== 'pause') { try { player.play(); } catch { } } }
  }
  // ---- where the player sits: menu, lobby, run (and what a run does to it)
  const autoPlace = () => { const c = D.documentElement.classList; return c.contains('ingame') ? 'run' : c.contains('hub') ? 'lobby' : 'menu'; };
  function applyRun() {
    const m = runMode();
    if (m === 'pause' && S.playing && player) { resumeAfterRun = true; try { player.pause(); } catch { } return true; }
    if (m === 'unload' && (player || loading)) { resumeAfterRun = resumeAfterRun || S.playing || !!loading; drop(); return true; }
    return false;
  }
  // Called on every <html> class change; the menu also calls it when a ranked round starts or ends (INTEGRATE.md), so a
  // run that turns ranked without the class changing is still caught.
  let lastKey = 'menu|menu';
  function placeChanged() {
    const next = opts.place ? opts.place() : autoPlace();
    const wasRun = place === 'run'; place = next; if (place === 'run' && !wasRun) openPart = '';   // a run starting closes an open list once; in the run the row is the same as in the lobby (owner, 18 Nov)
    const key = place + '|' + runMode();
    if (key === lastKey) return;
    lastKey = key; render();
    if (place === 'run') { if (!applyRun() && resumeAfterRun && runMode() === 'visible') { resumeAfterRun = false; player ? player.play() : start(); } }
    else if (wasRun && resumeAfterRun) { resumeAfterRun = false; if (player) { try { player.play(); } catch { } } else start(); }
  }

  function setEnabled(on) {
    on = !!on; if (on === S.on) return;
    S.on = on; save();
    if (on) {
      build();
      D.addEventListener('visibilitychange', onVisibility);
      if (!opts.place && W.MutationObserver) { observer = new W.MutationObserver(placeChanged); observer.observe(D.documentElement, { attributes: true, attributeFilter: ['class'] }); }
      lastKey = ''; placeChanged(); render();
    } else {
      drop(); resumeAfterRun = resumeOnShow = false;
      D.removeEventListener('visibilitychange', onVisibility);
      if (observer) { observer.disconnect(); observer = null; }
      if (el) el.remove(); el = ui = null; openPart = ''; video = !!cfg.showVideo;
    }
    announce();
  }
  if (saved.on && opts.restore !== false) setEnabled(true);   // the panel comes back; the player still waits for Play

  return {
    setEnabled, play, pause, stop, next: nextTrack, select: i => select(i, true), useLink, setVolume, setHidden, placeChanged,
    get state() { return { on: S.on, playing: S.playing, status: S.status, station: S.station, volume: S.volume, place, hidden, message: S.message, hasPlayer: !!player, video, my: S.my ? S.my.canonical : null }; },
    time: () => player && player.time ? player.time() : Promise.resolve(0),   // seconds into the track (to prove playback without listening)
    get element() { return el; }, get player() { return player; }, config: cfg
  };
}
