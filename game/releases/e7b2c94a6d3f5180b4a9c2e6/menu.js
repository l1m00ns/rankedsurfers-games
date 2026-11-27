// Reverse Surfers menu on real accounts (storm-release-1117). The look and the screens are the approved menu's
// (storm-fable/menu-game, with the Storm build behind it through game.js); every person and every number comes from the
// pinned live lobby (session.js and api.js, taken from own-game-1116/front). Nothing here invents a player, an Elo, an
// item you own or a result. What is on, and what waits for a lobby route: features.js. Notes: MENU.md.
import { odometer } from './fx.js';
import { api } from './api.js';
import { S, start as startSession, refreshInv, refreshFriends, refreshNotes, refreshOnline, refreshProfile, refreshMe, signOut } from './session.js';
import { rankArt, shownRank, progress, rankRows, placementsNeeded } from './ranks.js';
import { CHARACTERS, characterOf, numberOf, characterName as charName } from './characters.js';
import { on } from './features.js';
import { renderPlayerName } from './badges.js';
import { passBannerClass, passTitle } from './pass.js';   // R16: banner and title on profile cards, only while features.js pass is on
import { pixelLoading } from './loading-pixel.js';   // qpage (25 Nov): the loading picture the owner accepted (pixel art)
const PASS_LOOK = on('pass');
import './signin.js';
import { tradesHTML, tradeButton, tradeNote } from './trades.js';
import { EXTRA_BACK, EXTRA_AURA, EXTRA_HEAD, EXTRA_TRAIL } from './extras.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const root = document.documentElement, q = new URLSearchParams(location.search);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));
const ease = 'cubic-bezier(.22,1,.36,1)', slow = 'cubic-bezier(.65,0,.35,1)';
const fmt = n => Math.round(Number(n) || 0).toLocaleString('en-US');
function escapeHTML(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const ago = w => { const s = (Date.now() - w) / 1000; return s < 90 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; };

// ---------- Original art ----------
let uid = 0;
const shade = (h, t) => { const n = [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)); return '#' + n.map(v => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t).toString(16).padStart(2, '0')).join(''); };
// Rank pictures: our own (ranks.js, one line picks the set), never the old ones
function badge(tier = 'Unranked', size) { return `<img class="rb" src="${rankArt(tier)}" alt="${escapeHTML(tier)}" draggable="false"${size ? ` style="width:${size}px;height:${size}px"` : ''}>`; }
function cape(a, b, mark = 'bolt') {
  const i = 'c' + (++uid);
  const em = { bolt: `<path d="M104 70 L88 104 H100 L92 132 L116 96 H104 L112 70 Z" fill="${b}"/>`, ring: `<g fill="none" stroke="${b}" stroke-width="4"><circle cx="100" cy="108" r="22"/><circle cx="100" cy="108" r="11"/></g>`, star: `<path d="M100 82 L107 101 L127 101 L111 113 L117 132 L100 120 L83 132 L89 113 L73 101 L93 101 Z" fill="${b}"/>`, wave: `<path d="M74 112 Q87 98 100 112 T126 112" fill="none" stroke="${b}" stroke-width="5" stroke-linecap="round"/><path d="M74 126 Q87 112 100 126 T126 126" fill="none" stroke="${b}" stroke-width="5" stroke-linecap="round" opacity=".6"/>` }[mark];
  return `<svg viewBox="0 0 200 240" aria-hidden="true"><defs><linearGradient id="${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(a, .15)}"/><stop offset="1" stop-color="${shade(a, -.3)}"/></linearGradient><linearGradient id="${i}s" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".3" stop-color="#fff" stop-opacity=".1"/><stop offset=".55" stop-color="#000" stop-opacity=".18"/><stop offset=".8" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient></defs>
    <path d="M66 26 Q100 12 134 26 L176 206 Q158 222 140 212 Q120 228 100 214 Q80 228 60 212 Q42 222 24 206 Z" fill="${shade(b, -.2)}"/>
    <path d="M70 24 Q100 12 130 24 L168 202 Q152 214 138 206 Q119 220 100 208 Q81 220 62 206 Q48 214 32 202 Z" fill="url(#${i})"/><path d="M70 24 Q100 12 130 24 L168 202 Q152 214 138 206 Q119 220 100 208 Q81 220 62 206 Q48 214 32 202 Z" fill="url(#${i}s)"/>
    ${em}<path d="M62 22 Q100 4 138 22 Q100 34 62 22 Z" fill="${shade(a, .3)}" stroke="${b}" stroke-opacity=".6"/></svg>`;
}

// ---------- You: a view on what the lobby says (session.js) ----------
const ME = { id: null, name: '', tier: 'Unranked', elo: 0, rank: null, w: 0, l: 0, best: 0, totalMeters: 0, placements: 0 };
function syncMe() {
  const m = S.me, p = S.profile;
  if (!m) { Object.assign(ME, { canBan: false, id: null, name: '', tier: 'Unranked', elo: 0, rank: null, w: 0, l: 0, best: 0, totalMeters: 0, placements: 0 }); return; }
  Object.assign(ME, { id: m.id, name: m.name, elo: m.rating, tier: shownRank(m), rank: m.position, placements: m.placements, role: m.role,
    isCreator: !!m.isCreator, isSupporter: !!m.isSupporter, seasonBadges: m.seasonBadges || [], isModerator: m.isModerator === true || ['moderator', 'admin'].includes(m.role), canBan: m.canBan === true,   // R16: the lobby's word (GET /api/me: canBan for moderators, admins and ban staff), never a page flag
    w: p?.ranked?.wins ?? m.wins ?? 0, l: p?.ranked?.losses ?? m.losses ?? 0, best: p?.bestDistance ?? 0, totalMeters: p?.totalDistance ?? 0 });
}

// A hidden tab should not keep twelve decorative CSS animations ticking. Browsers throttle them, but paused is cheaper
// and there is no visible difference: everything resumes on the first frame back.
const syncPageHidden = () => root.classList.toggle('rs-page-hidden', document.hidden);
document.addEventListener('visibilitychange', syncPageHidden); syncPageHidden();

// ---------- The world (stand-in for the game picture) ----------
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const cloudG = (cx, cy, s) => { const n = 5 + Math.floor(rnd() * 4), w = 140 * s; let r = `<ellipse cx="${cx}" cy="${cy + 18 * s}" rx="${w}" ry="${26 * s}" fill="#fff"/>`;
  for (let i = 0; i < n; i++) { const t = i / (n - 1) - .5, rr = (34 + rnd() * 34) * s * (1 - Math.abs(t) * .9); r += `<circle cx="${cx + t * w * 1.6 + (rnd() - .5) * 16 * s}" cy="${cy - rr * .35 + (rnd() - .5) * 10 * s}" r="${rr}" fill="#fff"/>`; } return r; };
const clouds = (n, smin, smax, blur) => { let r = ''; for (let i = 0; i < n; i++) { const sc = smin + rnd() * (smax - smin); r += cloudG(220 + i * (1960 / Math.max(1, n - 1)) + (rnd() - .5) * 140, 170 + rnd() * 110, sc); } const s = `<svg viewBox="0 0 2400 420" preserveAspectRatio="xMidYMid slice" style="overflow:visible;filter:blur(${blur}px)">${r}</svg>`; return s + s; };
const sea = () => { let r = ''; for (let x = -40; x < 1660; x += 60 + rnd() * 50) r += `<circle cx="${x}" cy="${220 + rnd() * 50}" r="${70 + rnd() * 60}" fill="#fff"/><circle cx="${x + 30}" cy="${270 + rnd() * 30}" r="${60 + rnd() * 40}" fill="#e2efff"/>`; const s = `<svg viewBox="0 0 1600 300" preserveAspectRatio="none" style="overflow:visible;filter:blur(6px)">${r}<rect x="0" y="270" width="1600" height="40" fill="#f4f9ff"/></svg>`; return s + s; };
$('#world').innerHTML = `<div class="lay skyg"></div><div class="lay sun" data-d=".1"></div><div class="lay rays"></div>
  <div class="lay k1" data-d=".2"><div class="drift" style="--dur:300s">${clouds(7, .35, .7, 7)}</div></div>
  <div class="lay k2" data-d=".55"><div class="drift" style="--dur:190s">${clouds(4, .6, 1.2, 4)}</div></div>
  <div class="lay glow" data-d=".7"></div>
  <div class="lay sea" data-d=".9"><div class="drift" style="--dur:230s">${sea()}</div></div><div class="lay shade"></div>`;
if (!reduce) { let mx = 0, my = 0, px = 0, py = 0, raf = 0; const lays = $$('#world [data-d]');
  // Only animate while the pointer is still coasting. The old loop kept writing five transforms every frame even with the
  // mouse untouched (and after the sign-in card appeared): a menu sitting still should cost no frame work at all.
  const draw = () => { raf = 0; if (root.classList.contains('game-up') || document.hidden) return;
    px += (mx - px) * .04; py += (my - py) * .04; for (const l of lays) { const d = +l.dataset.d; l.style.transform = `translate(${-px * d * 34}px, ${-py * d * 16}px)`; }
    if (Math.abs(mx - px) + Math.abs(my - py) > .0008) raf = requestAnimationFrame(draw); };
  const wake = () => { if (!raf && !root.classList.contains('game-up') && !document.hidden) raf = requestAnimationFrame(draw); };
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; wake(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else wake(); }); }
// FPS (26 Nov, fps/FPS.md): the world above is only a stand-in until the game is shown. The game's frame covers all of it from
// then on (storm.html's body is opaque and so is the game's canvas), but the browser still drew every layer and ran its endless
// animations under the frame, every frame: on an integrated graphics chip that was more than half of each frame (Intel UHD 750,
// Low, 1080p, in a run: 39 -> 87 fps). So 1.2 s after 'ready' (the frame's .9 s fade-in is over) the page is marked game-up:
// its layers are no longer drawn (menu.css) and the parallax above stops. Nothing visible changes. Never with ?nogame.
if (!q.has('nogame')) { let upT = 0; const up = () => { if (!upT && root.classList.contains('ready')) upT = setTimeout(() => root.classList.add('game-up'), 1200); };
  new MutationObserver(up).observe(root, { attributes: true, attributeFilter: ['class'] }); up(); }

// ---------- Static UI pieces ----------
const DISCORD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M19.3 5.3A16.6 16.6 0 0 0 15.2 4l-.5 1a15.3 15.3 0 0 0-5.4 0l-.5-1a16.6 16.6 0 0 0-4.1 1.3C2.1 9.2 1.4 13 1.7 16.7a16.7 16.7 0 0 0 5 2.5l1.1-1.7a10.8 10.8 0 0 1-1.7-.8l.4-.3a11.9 11.9 0 0 0 11 0l.4.3-1.7.8 1.1 1.7a16.6 16.6 0 0 0 5-2.5c.4-4.3-.7-8-3-11.4ZM8.5 14.4c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm7 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg>';
$('#logo').innerHTML = `<span class="lock"><a class="dc" href="https://discord.gg/PJYvUd7usb" target="_blank" rel="noopener" aria-label="Join our Discord">${DISCORD}</a><span class="nm">Reverse Surfers</span></span>`;
$$('.menu button').forEach((b, i) => b.style.setProperty('--n', i));
// cut modes leave the switch (features.js)
if (!on('twoVsTwo')) $('.mode [data-mode="2v2"]')?.remove();
if (!on('customGames')) $('.mode [data-mode="Custom"]')?.remove();   // Custom = a friend challenge (play.js)
const modeBox = $('.mode'), pill = modeBox.querySelector('.pill');
const placePill = () => { const o = modeBox.querySelector('.on'); if (!o) return; pill.style.width = o.offsetWidth + 'px'; pill.style.transform = `translateX(${o.offsetLeft - 4}px)`; };
addEventListener('resize', () => placePill());
modeBox.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled || (window.__play && window.__play.state() !== 'idle')) return; modeBox.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); placePill(); });

// ---------- Locker: what you own, from the lobby (/api/shop/inventory); wearing goes back to it ----------
// The pictures the menu has. An item you own that the menu has no picture for still shows (plain card, its name).
const BACK = [['cape', 'RS Cape', '#141821', '#ffffff', 'bolt'], ['eclipse', 'Eclipse Wings'], ['portal', 'Portal Cape', '#2a0f5e', '#7ff5ff', 'ring'],
  ['night-black', "Piroxx's cape (black)", '#0d0f16', '#9fb4ff', 'star'], ['night-white', "Piroxx's cape (white)", '#f2f4f8', '#2b3550', 'star'],
  ['tinso-gold', "Tinso's cape", '#111111', '#f5c542', 'bolt'], ['podium-gold', 'Tournament #1 cape', '#7a5200', '#ffe28c', 'star'], ['podium-silver', 'Tournament #2 cape', '#6b7380', '#f2f5fa', 'star'],
  ['japan-neon', 'Neon Tokyo cape', '#1a1033', '#ff5fa8', 'wave'], ['godsave', '#godsavetheanticheat', '#0b0b0b', '#e8e8e8', 'ring'],
  ['thunderhead', 'Thunderhead'], ['aurora', 'Aurora'], ['last-train', 'Last Train'], ['lighthouse', 'Lighthouse'], ['nebula', 'Nebula'], ['glitch', 'Glitch'],
  ['clover', 'Lucky Clover cape'], ['storm-bolt', 'Storm Bolt'], ['ember', 'Ember'], ['frost', 'Frost'],
  ['night-line', 'Night Line'], ['deep-reef', 'Deep Reef'], ['big-swell', 'Big Swell'], ['first-snow', 'First Snow'], ['magma-core', 'Magma Core'], ['prism', 'Prism'], ['starfall', 'Starfall']];   // astral-c: + Starfall (sold 25 Nov)   // R69: six new capes (names are working names: the owner names them)   // 18 Nov: sold on the live site 8 to 16 Nov; the menu had no entry for them
BACK.push(...EXTRA_BACK);
const DRAWN = new Set(['thunderhead', 'aurora', 'last-train', 'lighthouse', 'nebula', 'glitch', 'clover', 'storm-bolt', 'ember', 'frost', 'night-line', 'deep-reef', 'big-swell', 'first-snow', 'magma-core', 'prism', 'starfall']);   // art/capes/<id>.png
const AURA = [['bat-black', 'Bat aura', '#2a1838', '#b58cff'], ['sakura', 'Sakura aura', '#ffd1e3', '#ff7fb0'], ['lane-echo', 'Lane Echo', '#123a5e', '#7fd8ff'], ['step-ripple', 'Step Ripple', '#1d4a3a', '#8ff0c4'],
  ['snow-globe', 'Snow Globe', '#cfe6ff', '#ffffff'], ['rail-sparks', 'Rail Sparks', '#3a1a08', '#ffb347'], ['astral', 'Astral', '#403399', '#9e6bff']];   // astral-c: + Astral (sold 25 Nov)   // R69: a new aura and a new trail (working names)
AURA.push(...EXTRA_AURA);
const AURA_IDS = new Set(['bat-black', 'sakura', 'lane-echo', 'step-ripple', 'snow-globe', 'rail-sparks', 'astral']);   // the lobby's aura slot (RS_AURA_SLOT)
for (const [id] of EXTRA_AURA) AURA_IDS.add(id);
for (const [id] of EXTRA_TRAIL) AURA_IDS.add(id);
// owner, 18 Nov: Lane Echo and Step Ripple are movement effects and get their own Locker section, "Trail". The lobby keeps
// ONE slot for both kinds (wearing a trail takes the aura off and the other way round) until it gets a slot of its own.
const TRAIL_IDS = new Set(['lane-echo', 'step-ripple', 'rail-sparks', ...EXTRA_TRAIL.map(([id]) => id)]);   // R69: the lobby's trail slot (RS_TRAIL_SLOT, piece r69wear); before it, these share the aura slot
// the head slot (release 1, RS_HEAD_SLOT): no pictures yet, a plain card with the name
const HEAD = [['storm-crown', 'Storm Crown'], ['signal-helmet', 'Signal Helmet'], ['coin-halo', 'Coin Halo'], ['rail-spike-crown', 'Rail Spike Crown'],
  ['pulse-cans', 'Pulse Cans'], ['lightning-rod', 'Lightning Rod'], ['night-conductor', 'Night Conductor'], ['gale-beanie', 'Gale Beanie'],
  ['headless', 'Headless'], ['headless-holly', 'Headless Holly'], ...EXTRA_HEAD];   // R69 (working names): the head is gone; Headless Holly (December): a holiday hat floats where it was   // 18 Nov: these four have lobby ids since 17 Nov (wearable when owned, not sold)
const HEAD_IDS = new Set(HEAD.map(([id]) => id));   // every other owned item is worn on the back
const HEADLESS = new Set(['headless', 'headless-holly']);   // R69: hats that take the head away (headless runner pictures, art/headless)
const NO_HAT_DRAWN = new Set(['headless']);   // R69: plain Headless: nothing is drawn in the head's place (no hat layer)
const wingsArt = () => `<svg viewBox="0 0 200 160" aria-hidden="true"><path d="M100 70 C70 20 20 18 6 40 C30 44 40 60 44 74 C26 76 18 90 16 104 C40 96 70 98 100 86 Z" fill="#20243a"/><path d="M100 70 C130 20 180 18 194 40 C170 44 160 60 156 74 C174 76 182 90 184 104 C160 96 130 98 100 86 Z" fill="#20243a"/><circle cx="100" cy="78" r="9" fill="#ffb347"/></svg>`;
const auraArt = (a, b) => `<svg viewBox="0 0 160 160" aria-hidden="true"><defs><radialGradient id="au${a.slice(1)}"><stop offset="0" stop-color="${b}" stop-opacity=".9"/><stop offset="1" stop-color="${a}" stop-opacity="0"/></radialGradient></defs><circle cx="80" cy="80" r="70" fill="url(#au${a.slice(1)})"/></svg>`;
const noneArt = () => `<svg viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r="44" fill="none" stroke="rgba(16,42,78,.25)" stroke-width="6"/><path d="M52 108 L108 52" stroke="rgba(16,42,78,.25)" stroke-width="6"/></svg>`;
const plainArt = () => `<svg viewBox="0 0 160 160" aria-hidden="true"><rect x="38" y="30" width="84" height="100" rx="16" fill="rgba(16,42,78,.08)" stroke="rgba(16,42,78,.22)" stroke-width="4"/></svg>`;
// names of items the menu has no entry for: from the lobby's shop list (items and retired items), else the id
let shopNames = {};
async function loadShopNames() {   // R28, 18 Nov after the release: the lobby still names the two trails "... aura"; shown as "trail"
  try { const c = await api.shopConfig(); for (const it of [...(c.items || []), ...(c.retiredItems || [])]) for (const g of it.grants || []) if (!shopNames[g] || (it.grants.length === 1)) shopNames[g] = TRAIL_IDS.has(g) ? String(it.name).replace(/\baura\b/gi, m => m[0] === 'A' ? 'Trail' : 'trail') : it.name; } catch (e) { /* the id is shown */ }
}
const known = id => BACK.some(x => x[0] === id) || AURA.some(x => x[0] === id);
const cosName = id => { if (!id || id === 'none') return 'Nothing'; const c = BACK.find(x => x[0] === id) || AURA.find(x => x[0] === id) || HEAD.find(x => x[0] === id); return c ? c[1] : shopNames[id] || id; };
const myCharacter = () => characterOf(S.skin);
// R16 (coordinator: the shipped size): the runner pictures are WebP at the size the menu draws them at 2x (dev/make-webp.py):
// art/looks = 360x480 for tiles, the Locker and the match-found card; art/looks-full = 600x800 for the Shop's item window
// only. Every one loads only when it is on screen: data-src, set to src by the on-screen loader below.
const look = (back, aura, character = myCharacter(), full = false) => {
  const id = character, capeId = BACK.some(([b]) => b === back) ? back : 'none', auraId = AURA.some(([a]) => a === aura) ? aura : 'none';
  return `<img class="look" data-src="art/${full ? 'looks-full' : 'looks'}/${id}/${capeId}__${auraId}.webp" alt="" decoding="async" onerror="if(this.dataset.f){window.__menu&&window.__menu.artFail(this,'item')}else{this.dataset.f=1;this.src='art/characters/${id}.png'}">`;
};
// R69 (owner, 21 Nov: "make sure you can also wear a hat while wearing a trail, while wearing an aura, while wearing a
// cape"): the runner as worn, EVERY slot. The Locker's picture of the cape or wings with the aura (art/looks), then the
// trail and the hat as layers of the same size over it (art/trail-layers/looks/<character>/<trail>.webp and
// art/hat-layers/looks/<hat>.webp: the game's own rendering from the Locker's camera, the hat one picture for every
// character since they share one body). A headless hat: the headless runner (art/headless/looks). A missing picture
// falls back step by step (headless -> the runner's own -> the plain character); a missing layer is left out.
const NEXT_SRC = "const l=(this.dataset.fb||'').split('|');const n=l.shift();this.dataset.fb=l.join('|');if(n)this.src=n;else{this.onerror=null;window.__menu&&window.__menu.artFail(this,'item')}";
const lookLayer = src => `<img class="look-layer" data-src="${src}" alt="" decoding="async" onerror="this.remove()">`;
const lookStack = (back, aura, head, trail, character = myCharacter()) => {
  const capeId = BACK.some(([b]) => b === back) ? back : 'none', auraId = AURA.some(([a]) => a === aura) && !TRAIL_IDS.has(aura) ? aura : 'none';
  const hat = HEAD_IDS.has(head) && on('headSlot') ? head : 'none', tr = TRAIL_IDS.has(trail) ? trail : 'none', headless = HEADLESS.has(hat);
  const pic = `art/looks/${character}/${capeId}__${auraId}.webp`, fb = [headless ? pic : '', `art/characters/${character}.png`].filter(Boolean).join('|');
  return `<span class="look-stack"><img class="look" data-src="${headless ? `art/headless/looks/${character}/${capeId}__${auraId}.webp` : pic}" data-fb="${fb}" alt="" decoding="async" onerror="${NEXT_SRC}">${tr !== 'none' ? lookLayer(`art/trail-layers/looks/${character}/${tr}.webp`) : ''}${hat !== 'none' && !NO_HAT_DRAWN.has(hat) ? lookLayer(`art/hat-layers/looks/${hat}.webp`) : ''}</span>`;
};
// R69: what an account wears, slot by slot, from the lobby's inventory answer (a lobby without the trail slot keeps a trail in `aura`)
const wornOf = inv => { const a = inv?.aura || 'none', trailSlot = !!inv && 'trail' in inv; return { back: inv?.equipped || 'none', aura: TRAIL_IDS.has(a) ? 'none' : a, trail: trailSlot ? (inv.trail || 'none') : (TRAIL_IDS.has(a) ? a : 'none'), head: inv?.head || 'none', trailSlot }; };
const cosArtDrawn = id => { if (!id || id === 'none') return noneArt(); if (DRAWN.has(id)) return `<img src="art/capes/${id}.png" alt="">`; if (id === 'eclipse') return wingsArt(); const a = AURA.find(x => x[0] === id); if (a) return auraArt(a[2], a[3]); const c = BACK.find(x => x[0] === id); return c && c[2] ? cape(c[2], c[3], c[4]) : plainArt(); };
// R16 (owner: "some thumbnails aren't there"): ONE picture rule for every item, used by the Locker, the Shop, the item
// window and the RS Pass track. In order: the runner wearing it (art/looks, as the capes always were); else the item's
// own shop picture (art/hats, art/auras: storm-release-1117/art, ids mapped as unity-batch/UNITY-BATCH.md section 2);
// else the cape's own texture cut to a cape; else a NEUTRAL tile (the kind's icon on the tile background): no product
// picture is invented. Any picture that fails to load turns into the neutral tile (never a broken image icon).
const LOOK_BACKS = new Set(['cape', 'eclipse', 'portal', 'night-black', 'night-white', 'tinso-gold', 'podium-gold', 'podium-silver', 'japan-neon', 'godsave', 'thunderhead', 'aurora', 'last-train', 'lighthouse', 'nebula', 'glitch', 'clover', 'storm-bolt', 'ember', 'frost', 'night-line', 'deep-reef', 'big-swell', 'first-snow', 'magma-core', 'prism', 'starfall']);   // astral-c: + Starfall   // R69: + the six new capes   // + the four older capes, rendered on the runner 18 Nov (qa/p3/looks, R23)   // art/looks/<character>/<id>__none.png (nebula, glitch: unity-batch/shop-pictures, R18)
const LOOK_AURAS = new Set(['bat-black', 'sakura', 'lane-echo', 'step-ripple', 'snow-globe', 'rail-sparks', 'astral']);   // astral-c: + Astral   // R69: + the two new ones   // art/looks/<character>/none__<id>.png (the two new ones shown mid-run, R18)
// hats on the runner (R18's front camera, so the hat reads): art/looks/<character>/hat__<id>.png, else the head shot
// art/hats/<id>.png, else the neutral tile. LOBBY ids only (storm-crown, signal-helmet; UNITY-BATCH.md section 2). The
// four art-only hats (pulse-cans, lightning-rod, night-conductor, gale-beanie) have pictures here but no lobby id: they
// are in no list of the menu, so nothing offers them, until plaza/MENU-NOTE.md lists them.
const LOOK_HATS = new Set(['storm-crown', 'signal-helmet', 'coin-halo', 'rail-spike-crown', 'pulse-cans', 'lightning-rod', 'night-conductor', 'gale-beanie', 'headless', 'headless-holly']);
const hatLook = (id, character = myCharacter(), full = false) => `<img class="look" data-src="art/${full ? 'looks-full' : 'looks'}/${character}/hat__${id}.webp" alt="" decoding="async" onerror="if(this.dataset.f){window.__menu&&window.__menu.artFail(this,'hat')}else{this.dataset.f=1;this.src='art/hats/${id}.webp'}">`;
const ART_FILE = { 'storm-crown': 'art/hats/storm-crown.webp', 'signal-helmet': 'art/hats/signal-helmet.webp', 'coin-halo': 'art/hats/coin-halo.webp', 'rail-spike-crown': 'art/hats/rail-spike-crown.webp', 'pulse-cans': 'art/hats/pulse-cans.webp', 'lightning-rod': 'art/hats/lightning-rod.webp', 'night-conductor': 'art/hats/night-conductor.webp', 'gale-beanie': 'art/hats/gale-beanie.webp', 'lane-echo': 'art/auras/lane-echo.png', 'step-ripple': 'art/auras/step-ripple.png' };
const KIND_ICON = {
  cape: '<path d="M60 44h40l14 72-34-14-34 14z"/><path d="M60 44c6 8 34 8 40 0"/>',
  aura: '<circle cx="80" cy="80" r="16"/><circle cx="80" cy="80" r="32" opacity=".55"/><circle cx="80" cy="80" r="48" opacity=".3"/>',
  trail: '<circle cx="80" cy="80" r="16"/><circle cx="80" cy="80" r="32" opacity=".55"/><circle cx="80" cy="80" r="48" opacity=".3"/>',   // R28, 18 Nov after the release: Lane Echo / Step Ripple are trails, not auras (display only; the lobby slot is still `aura`)
  hat: '<path d="M44 102h72"/><path d="M54 102c0-26 10-42 26-42s26 16 26 42"/><path d="M66 74h28"/>',
  emote: '<circle cx="80" cy="80" r="36"/><path d="M64 90c8 10 24 10 32 0"/><path d="M68 72h.1M92 72h.1"/>',
  badge: '<path d="M80 40l11 22 24 4-17 17 4 24-22-12-22 12 4-24-17-17 24-4z"/>',
  color: '<path d="M80 40c22 26 32 40 32 56a32 32 0 0 1-64 0c0-16 10-30 32-56z"/>',
  item: '<rect x="50" y="50" width="60" height="60" rx="14"/>',
};
const kindOf = id => TRAIL_IDS.has(id) ? 'trail' : AURA_IDS.has(id) ? 'aura' : HEAD_IDS.has(id) ? 'hat' : 'cape';
const neutralArt = (kind = 'item') => `<svg class="art-neutral k-${kind}" viewBox="0 0 160 160" role="img" aria-label="${kind}"><rect x="8" y="8" width="144" height="144" rx="28" fill="rgba(42,108,212,.08)" stroke="rgba(42,108,212,.18)" stroke-width="3"/><g fill="none" stroke="rgba(16,42,78,.55)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${KIND_ICON[kind] || KIND_ICON.item}</g></svg>`;
let capeClip = 0;
const capeTexture = id => { const k = 'cc' + (++capeClip); return `<svg viewBox="0 0 160 160" aria-hidden="true"><defs><clipPath id="${k}"><path d="M48 22h64l22 120-54-22-54 22z"/></clipPath></defs><image href="art/capes/${id}.png" x="20" y="18" width="120" height="128" preserveAspectRatio="xMidYMid slice" clip-path="url(#${k})"/><path d="M48 22h64l22 120-54-22-54 22z" fill="none" stroke="rgba(16,42,78,.25)" stroke-width="3"/></svg>`; };
const artImg = (src, kind) => `<img class="item-pic" data-src="${src}" alt="" decoding="async" onerror="window.__menu&&window.__menu.artFail(this,'${kind}')">`;
function artFail(img, kind) { try { const t = document.createElement('template'); t.innerHTML = neutralArt(kind); img.replaceWith(t.content.firstChild); } catch (e) { img.remove(); } }
const hasItemArt = id => !!id && id !== 'none' && (LOOK_BACKS.has(id) || LOOK_AURAS.has(id) || LOOK_HATS.has(id) || !!ART_FILE[id] || DRAWN.has(id));
function itemArt(id, kind, opt = {}) {   // opt.full: the item window's large picture
  if (!id || id === 'none') return noneArt();
  kind = kind || kindOf(id);
  if (LOOK_BACKS.has(id)) return look(id, 'none', myCharacter(), !!opt.full);
  if (LOOK_AURAS.has(id)) return look('none', id, myCharacter(), !!opt.full);
  if (LOOK_HATS.has(id)) return hatLook(id, myCharacter(), !!opt.full);
  if (ART_FILE[id]) return artImg(ART_FILE[id], kind);
  if (DRAWN.has(id)) return capeTexture(id);
  return neutralArt(kind);
}
const cosArt = id => {
  const c = BACK.find(x => x[0] === id), a = AURA.find(x => x[0] === id);
  if (c && c[2] && !hasItemArt(id)) return cape(c[2], c[3], c[4]);
  if (a && a[2] && !hasItemArt(id)) return auraArt(a[2], a[3]);
  return itemArt(id);
};
// R16: the on-screen loader. A picture with data-src gets its src only when it is on screen (an IntersectionObserver with
// no margin: what is clipped by a panel's scroll or below the screen is not requested). Pictures added later (a panel
// opening, a redraw) are found by a MutationObserver. Every browser the site supports has both (see INTEGRATED.md).
const lazyIO = typeof IntersectionObserver === 'function' ? new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { const i = e.target; lazyIO.unobserve(i); if (i.dataset.src) { i.src = i.dataset.src; i.removeAttribute('data-src'); } } }) : null;
const lazyAdd = i => { if (lazyIO) lazyIO.observe(i); else { i.src = i.dataset.src; i.removeAttribute('data-src'); } };
const lazyScan = n => { if (n.nodeType !== 1) return; if (n.matches('img[data-src]')) lazyAdd(n); for (const i of n.querySelectorAll('img[data-src]')) lazyAdd(i); };
new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) lazyScan(n); }).observe(document.documentElement, { childList: true, subtree: true });
lazyScan(document.documentElement);
function characterCards() {
  const selected = myCharacter();
  return `<div class="lbl-s locker-sec">Character</div><div class="locker-characters stag">${CHARACTERS.map(([id, name]) => `<button type="button" class="character-card ${selected === id ? 'on' : ''}" data-character="${id}" aria-pressed="${selected === id}"><img src="art/characters/${id}.png" alt="" loading="lazy"><span>${name}</span></button>`).join('')}</div>`;
}
let lockerNote = '';
function locker() {
  if (!S.inv) { refreshInv().then(() => openPanel('locker', true)); return head('Locker') + '<div class="card st"><span class="lbl-s">Loading what you own…</span></div>'; }
  const inv = S.inv, owned = inv.owned || [];
  const backs = ['none', ...owned.filter(i => !AURA_IDS.has(i) && !HEAD_IDS.has(i))], auras = ['none', ...owned.filter(i => AURA_IDS.has(i) && !TRAIL_IDS.has(i))], trails = ['none', ...owned.filter(i => TRAIL_IDS.has(i))], heads = ['none', ...owned.filter(i => HEAD_IDS.has(i))];
  // R69: the trail has its own lobby slot (piece r69wear: inv.trail); on a lobby without it, one slot and two sections as before
  const W0 = wornOf(inv), auraWorn = W0.aura, trailWorn = W0.trail, trailSlot = W0.trailSlot ? 'trail' : 'aura';
  const names = [W0.back, auraWorn, trailWorn, on('headSlot') ? W0.head : 'none'].filter(x => x && x !== 'none');
  const card = (slot, id, worn, none = '') => `<div class="card item ${worn === id ? 'on' : ''}${known(id) || HEAD_IDS.has(id) || id === 'none' ? '' : ' plain'}"${id === 'none' && worn === 'none' ? '' : ` data-wear="${slot}:${escapeHTML(id)}"`}><div class="art">${cosArt(id)}</div><b>${escapeHTML(id === 'none' ? (none || (slot === 'aura' ? 'No aura' : slot === 'head' ? 'No hat' : 'Nothing')) : cosName(id))}</b><div class="row">${worn === id ? '<span class="eq">Equipped</span>' : `<span class="owned">${id === 'none' ? 'Take off' : 'Owned' + ((inv.copies?.[id] || 0) > 1 ? ' ×' + inv.copies[id] : '')}</span>`}</div></div>`;
  return head('Locker') + characterCards() + `<div class="card st stag locker-preview"><div class="lp-art">${lookStack(W0.back, auraWorn, W0.head, trailWorn)}</div><div class="lp-text"><span class="lbl-s">${charName(myCharacter())}</span><b class="lp-names">${names.length ? names.map(x => `<span>${escapeHTML(cosName(x))}</span>`).join('') : escapeHTML(cosName('none'))}</b></div></div>
    ${lockerNote ? `<p class="rs-shop-status" role="status">${escapeHTML(lockerNote)}</p>` : ''}
    <div class="lbl-s locker-sec">Cape</div><div class="grid g4 stag" style="margin-bottom:18px">${backs.map(id => card('back', id, inv.equipped)).join('')}</div>
    <div class="lbl-s locker-sec">Aura</div><div class="grid g4 stag" style="margin-bottom:18px">${auras.map(id => card('aura', id, auraWorn)).join('')}</div>
    <div class="lbl-s locker-sec">Trail</div><div class="grid g4 stag" style="margin-bottom:18px">${trails.map(id => card(trailSlot, id, trailWorn, 'No trail')).join('')}</div>
    ${on('headSlot') ? `<div class="lbl-s locker-sec">Hat</div><div class="grid g4 stag">${heads.map(id => card('head', id, inv.head || 'none')).join('')}</div>` : ''}
    ${''/* R7 (owner, 17 Nov: "remove this part"): the line "Items you buy in the Shop show up here." under an empty Locker is gone */}`;
}
document.addEventListener('click', async e => {
  const character = e.target.closest('[data-character]');
  if (character) { const n = numberOf(character.dataset.character); const old = S.skin; S.skin = n; openPanel('locker', true); try { await api.setSkin(n); lockerNote = ''; } catch (x) { S.skin = old; lockerNote = x.message; } wearNow(); openPanel('locker', true); return; }
  const eq = e.target.closest('[data-wear]');
  if (eq) { const [slot, id] = eq.dataset.wear.split(':'); try { S.inv = await api.equip(id, slot); lockerNote = ''; S.emit('inv', S.inv); } catch (x) { lockerNote = x.message; } if (openId === 'locker') openPanel('locker', true); if (openId === 'shop') openPanel('shop', true); }
});

// ---------- Player profiles (any player, by id: leaderboard, friends, history) ----------
let viewing = null;   // { id, name }
const profiles = new Map();   // id -> { at, data, look }
function playerPanel() {
  const v = viewing; if (!v) return head('Player');
  if (v.id === ME.id) return profileCard({ player: S.profile?.player || S.me, ...S.profile }, true);
  const c = profiles.get(v.id);
  if (!c || Date.now() - c.at > 30000) {
    Promise.all([api.playerProfile(v.id), api.playerLook(v.id).catch(() => null)]).then(([data, lk]) => { profiles.set(v.id, { at: Date.now(), data, look: lk }); if (openId === 'player' && viewing?.id === v.id) openPanel('player', true); })
      .catch(err => { profiles.set(v.id, { at: Date.now(), error: err.message }); if (openId === 'player') openPanel('player', true); });
    if (!c) return head(escapeHTML(v.name || 'Player')) + '<div class="card st"><span class="lbl-s">Loading…</span></div>';
  }
  if (c.error) return head(escapeHTML(v.name || 'Player')) + `<div class="card st"><span class="lbl-s">${escapeHTML(c.error)}</span></div>`;
  return profileCard(c.data, false, c.look);
}
function profileCard(d, mine, lk) {
  // R50: the profile answers carry the Discord badges at the TOP level (today's lobby); the card draws d.player
  const p0 = d.player || {}, p = !Array.isArray(p0.discordBadges) && Array.isArray(d.discordBadges) ? { ...p0, discordBadges: d.discordBadges } : p0, tier = shownRank(p), r = d.ranked || {};
  const f = S.friends.find(x => x.player?.id === p.id);
  const peak = d.seasons?.peak?.rating;
  const staff = !mine && ME.canBan === true && p.id && p.id !== ME.id;   // R16: moderator tools, rendered only for them
  const actions = (staff && !p.banned ? `<button class="btn danger" data-staff-ban="${escapeHTML(p.id)}" data-bname="${escapeHTML(p.name)}">Ban player</button>` : '') + (mine ? '' : `<button class="btn gold" data-challenge="${escapeHTML(p.id)}" data-cname="${escapeHTML(p.name)}"${f?.status === 'accepted' ? '' : ' disabled title="Friends only"'}>Challenge</button>${f ? `<button class="btn" disabled>${f.status === 'accepted' ? 'Friends' : 'Request sent'}</button>` : `<button class="btn" data-add-friend="${escapeHTML(p.id)}">Add friend</button>`}`);
  return head(renderPlayerName(p)) + `<div class="card st stag${PASS_LOOK ? passBannerClass(d.player ? { ...p, isPass: d.player.isPass } : p) : ''}" style="margin-bottom:14px;display:flex;flex-wrap:wrap;align-items:center;gap:16px">${badge(tier, 64)}<div style="flex:1"><b style="font-size:22px">${tier}</b>${PASS_LOOK ? passTitle(p) : ''}<div class="lbl-s">${p.placements >= placementsNeeded() ? fmt(p.rating) + ' Elo' : 'Placement ' + (p.placements || 0) + ' of ' + placementsNeeded()}</div></div>${lk ? `<div class="lp-art" style="width:72px">${(w => lookStack(w.back, w.aura, w.head, w.trail, characterOf(lk.skin)))(wornOf({ ...lk, equipped: lk.back }))}</div>` : ''}${actions}</div>
    <div class="grid g4 stag" style="margin-bottom:14px">${[['Win rate', r.matches ? Math.round((r.winRate || 0) * (r.winRate <= 1 ? 100 : 1)) + '%' : '–'], ['Matches', fmt(r.matches)], ['Best run', fmt(d.bestDistance) + ' m'], ['Peak', peak ? fmt(peak) : '–']].map(([k, v]) => `<div class="card st"><span class="lbl-s">${k}</span><b style="font-size:26px">${v}</b></div>`).join('')}</div>${staff ? staffHistoryHTML(p) : ''}`;
}
// ---------- R16: moderator tools on a player's profile (owner: "the mods i had only had a ban button when they clicked a
// players profile and also they could see their career and watch replays (which normal players shouldne be able to do)").
// Exactly the old site's two profile tools (base/site.mjs RSStaffBan, RSStaffHistory), on the lobby's own staff routes:
//   POST /api/staff/ban/:id {note}          -> {ok, already?, cancelled?, refund}; 403 "You cannot ban this account" (staff,
//                                              the owner, yourself), 403 "You cannot ban players", 429 daily limit
//   GET  /api/staff/players/:id/history     -> {player, matches:[{id, created, status, round, me, opponent, opp, won, delta,
//                                              replay, check}], next}; 403 "Not available" for anyone the lobby does not allow
// Watch opens the server replay viewer, whose staff view the lobby grants (/api/matches/:id/replays). No unban, no other
// account tools. None of this is in the page for a normal player (ME.canBan comes from GET /api/me).
const SH = new Map();   // player id -> { rows, next, busy, error }
function staffHistoryLoad(id, more) {
  const h = SH.get(id) || { rows: null, next: null, busy: false, error: '' }; if (h.busy) return; h.busy = true; SH.set(id, h);
  api.staffHistory(id, more ? h.next : null).then(x => { h.rows = more ? [...(h.rows || []), ...x.matches] : x.matches; h.next = x.next; h.error = ''; })
    .catch(e => { h.error = e.message; h.rows ||= []; }).finally(() => { h.busy = false; if (openId === 'player' && viewing?.id === id) openPanel('player', true); });
}
const checkWord = c => c == null ? '' : c === 'matched' ? 'Server check: matches' : c === 'Frames without inputs' ? 'Server check: frames without inputs' : String(c);
function staffHistoryHTML(p) {
  const h = SH.get(p.id); if (!h) { staffHistoryLoad(p.id); return '<div class="staff-history"><div class="lbl-s" style="margin:18px 0 10px">Previous games · staff</div><div class="card st"><span class="lbl-s">Loading…</span></div></div>'; }
  const when = t => { const d = new Date(t); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); };
  const row = m => { const res = m.status === 'running' ? '–' : m.status === 'void' ? '–' : m.won === true ? 'W' : m.won === false ? 'L' : 'D';
    const opp = m.opponent ? `<button class="player-link" data-player="${escapeHTML(m.opponent.id)}" data-pname="${escapeHTML(m.opponent.name)}">${escapeHTML(m.opponent.name)}</button>` : '?';
    const line = [when(m.created), m.status === 'running' ? 'playing now' : 'Round ' + (m.round || 1), m.me ? fmt(m.me.meters) + ' m' + (m.me.reason ? ' · ' + escapeHTML(m.me.reason) : '') : '', m.opp ? 'them ' + fmt(m.opp.meters) + ' m' : '', escapeHTML(checkWord(m.status === 'running' ? null : m.check))].filter(Boolean).join(' · ');
    return `<div class="mrow" data-staff-row><span class="res ${res === 'W' ? 'W' : 'L'}">${res}</span><div class="grow">${opp}<small>${line}</small></div>${m.delta == null ? '<span class="elo-d"></span>' : `<span class="elo-d ${m.delta > 0 ? 'up' : 'dn'}">${m.delta > 0 ? '+' : ''}${m.delta}</span>`}<button class="btn sm gold" data-watch-server="${escapeHTML(m.id)}"${m.replay && m.status !== 'running' ? '' : ' disabled title="No replay stored"'}>${m.replay ? 'Watch' : 'No replay'}</button></div>`; };
  return `<div class="staff-history"><div class="lbl-s" style="margin:18px 0 10px">Previous games · staff</div>${h.error ? `<p class="rs-shop-status" role="alert">${escapeHTML(h.error)}</p>` : ''}<div class="stag">${(h.rows || []).map(row).join('') || `<div class="card st"><span class="lbl-s">${h.busy ? 'Loading…' : 'No games yet.'}</span></div>`}</div>${h.next ? '<button class="btn" data-staff-more style="margin-top:10px">Show more</button>' : ''}</div>`;
}
document.addEventListener('click', e => { if (e.target.closest('[data-staff-more]') && viewing) staffHistoryLoad(viewing.id, true); });
// Ban: a confirm step that names the player and asks the reason (as the old button: at least 5 characters)
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-staff-ban]');
  if (b && ME.canBan) { const id = b.dataset.staffBan, name = b.dataset.bname || 'this player';
    $('#overlay').innerHTML = `<div class="found glass staff-ban" role="dialog" aria-modal="true" aria-label="Ban ${escapeHTML(name)}" data-ban-id="${escapeHTML(id)}" data-ban-name="${escapeHTML(name)}"><span class="lbl-s">Ban player</span><h3>Ban ${escapeHTML(name)}?</h3>
      <p class="lbl-s" style="text-transform:none;letter-spacing:0">Their match in progress is cancelled and everyone who lost Elo to them gets it back.</p>
      <label class="field"><textarea maxlength="500" rows="3" placeholder="Reason (at least 5 characters)" data-ban-note></textarea></label><p class="lbl-s" id="ban-note" role="status"></p>
      <div class="acts"><button class="btn" data-act="cancel-ban">Cancel</button><button class="btn danger" data-act="send-ban">Ban ${escapeHTML(name)}</button></div></div>`;
    $('[data-ban-note]')?.focus(); return; }
  const a = e.target.closest('[data-act="cancel-ban"],[data-act="send-ban"],[data-act="close-ban"]'); if (!a) return;
  const box = a.closest('.staff-ban'); if (!box) return;
  if (a.dataset.act !== 'send-ban') { $('#overlay').innerHTML = ''; return; }
  const name = box.dataset.banName, id = box.dataset.banId, note = (box.querySelector('[data-ban-note]')?.value || '').trim(), out = box.querySelector('#ban-note');
  if (note.length < 5) { out.textContent = 'Write a reason of at least 5 characters.'; return; }
  a.disabled = true; a.textContent = 'Banning…'; out.textContent = '';
  try {
    const x = await api.staffBan(id, note);
    out.textContent = x && x.already ? name + ' is already banned.' : 'Banned ' + name + '. Elo refunds are on their way' + (x && x.cancelled ? '; their match was cancelled.' : '.');
    box.querySelector('.acts').innerHTML = '<button class="btn" data-act="close-ban">Close</button>'; profiles.delete(id); SH.delete(id);
    if (openId === 'player' && viewing?.id === id) openPanel('player', true);
  } catch (x) { out.textContent = x.message; a.disabled = false; a.textContent = 'Ban ' + name; }
});
// Challenge a friend (a custom game): Normal or Blitz, first to 1..10 (friends only, unranked; the lobby's default is 3)
let chWins = 3;
function challenge(id, name) {
  $('#overlay').innerHTML = `<div class="found glass" data-who="${escapeHTML(id)}"><span class="lbl-s">Challenge</span><h3>${escapeHTML(name)}</h3>
    <div class="mode" role="group" aria-label="Mode" style="margin:14px auto"><button class="on" data-cmode="normal">Normal</button><button data-cmode="blitz">Blitz</button></div>
    ${on('firstToN') ? `<div class="kv ch-wins"><span>First to</span><span class="trade-count"><button type="button" class="btn sm" data-cwins="-1" aria-label="Fewer">−</button><b id="ch-wins">${chWins}</b><button type="button" class="btn sm" data-cwins="1" aria-label="More">+</button></span></div>` : '<div class="kv ch-wins"><span>First to</span><b>3</b></div>'}
    <p class="lbl-s" id="ch-note" role="status"></p>
    <div class="acts"><button class="btn" data-act="cancel-ch">Cancel</button><button class="btn gold" data-act="send-ch">Send challenge</button></div></div>`;
}
function notice(text) { if (window.__keys?.note) window.__keys.note(text); }
document.addEventListener('click', async e => {
  const cw = e.target.closest('[data-cwins]'); if (cw) { chWins = Math.max(1, Math.min(10, chWins + Number(cw.dataset.cwins))); const b = $('#ch-wins'); if (b) b.textContent = chWins; return; }
  const cm = e.target.closest('[data-cmode]'); if (cm) { cm.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === cm)); return; }
  const a = e.target.closest('[data-act]')?.dataset.act;
  if (a === 'cancel-ch') { $('#overlay').innerHTML = ''; return; }
  if (a === 'send-ch') {
    const md = $('#overlay [data-cmode].on')?.dataset.cmode || 'normal', who = $('#overlay [data-who]')?.dataset.who;
    try { await api.challenge(who, md, on('firstToN') ? chWins : undefined); $('#overlay').innerHTML = ''; notice('Challenge sent'); refreshFriends(); }
    catch (x) { const n = $('#ch-note'); if (n) n.textContent = x.message; }
    return;
  }
  const ch = e.target.closest('[data-challenge]'); if (ch) { e.stopPropagation(); if (!ch.disabled) challenge(ch.dataset.challenge, ch.dataset.cname || ''); return; }
  const du = e.target.closest('[data-duel]'); if (du) { e.stopPropagation(); challenge(du.dataset.duel, du.dataset.dname || ''); return; }
  const af = e.target.closest('[data-add-friend]'); if (af) { af.disabled = true; try { await api.addFriend(af.dataset.addFriend); af.textContent = 'Request sent'; refreshFriends(); } catch (x) { af.disabled = false; notice(x.message); } return; }
  const pl = e.target.closest('[data-player]'); if (pl && (!e.target.closest('button') || pl.matches('button'))) { viewing = { id: pl.dataset.player, name: pl.dataset.pname || '' }; openPanel('player', openId === 'player'); }
});

// ---------- Replays (on this device, as in menu-game): every ranked round and practice run is recorded by game.js and
// watched in the Storm viewer (watch.html). A series' rounds are found by their round ids.
const localOf = v => { const ids = new Set((v.rounds || []).map(r => r.id).concat(v.id)); return ((window.__game && window.__game.replays) || []).filter(r => ids.has(r.matchId)).sort((a, b) => (a.round || 0) - (b.round || 0)); };
function replayList() {
  const L = ((window.__game && window.__game.replays) || []).filter(r => !r.practice);
  const row = r => `<div class="mrow"><span class="res ${r.mode === 'blitz' ? 'L' : 'W'}">${r.mode === 'blitz' ? 'B' : 'N'}</span><div class="grow"><b>${(r.meters || 0).toLocaleString()} m</b><small>Round ${r.round || 1}${r.vs ? ' vs ' + escapeHTML(r.vs) : ''} · ${ago(r.when)}</small></div><button class="btn sm gold" data-watch-match="${r.id}">Watch</button></div>`;
  return `<div class="lbl-s" style="margin:22px 0 10px">Your replays · kept on this device</div><div class="stag">${L.length ? L.slice(0, 10).map(row).join('') : ''/* R7: no "... shows up here" line (owner); an empty list shows nothing */}</div>`;
}

// ---------- Leaderboard: the lobby's pages (100 a page), search by name ----------
const LB = { rows: null, offset: 0, hasMore: false, busy: false, query: '', found: null, error: '' };
async function lbLoad(more) {
  if (LB.busy) return; LB.busy = true;
  try { const p = await api.leaderboardPage(more ? LB.offset : 0, 100); LB.rows = more ? [...(LB.rows || []), ...p.players] : p.players; LB.offset = p.nextOffset ?? LB.rows.length; LB.hasMore = !!p.hasMore; LB.error = ''; }
  catch (e) { LB.error = e.message; LB.rows ||= []; }
  LB.busy = false; if (openId === 'leaderboard') openPanel('leaderboard', true);
}
async function lbSearch(name) {
  LB.query = name; if (name.length < 3) { LB.found = null; if (openId === 'leaderboard') openPanel('leaderboard', true); return; }
  try { LB.found = await api.leaderboardSearch(name); LB.error = ''; } catch (e) { LB.found = []; LB.error = e.message; }
  if (openId === 'leaderboard') openPanel('leaderboard', true);
}
const lrow = (p, pos) => `<div class="lrow" data-player="${escapeHTML(p.id)}" data-pname="${escapeHTML(p.name)}"><span class="p">${pos ?? '–'}</span><span class="nm">${badge(shownRank(p))}${renderPlayerName(p)}</span><span class="tr">${shownRank(p)}</span><span class="el">${fmt(p.rating)}</span><span class="wl">${fmt(p.wins)} / ${fmt(p.losses)}</span></div>`;
function leaderboardHTML() {
  if (!LB.rows && !LB.busy) lbLoad(false);
  const rows = LB.found || LB.rows || [], top = LB.found ? [] : rows.slice(0, 3), rest = LB.found ? rows : rows.slice(3);
  return head('Leaderboard') + `<div style="display:flex;gap:12px;margin-bottom:18px"><label class="field" style="flex:1"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input placeholder="Search players" value="${escapeHTML(LB.query)}" data-lb-search maxlength="16"></label><button class="btn" data-lb="refresh">Refresh</button></div>
    ${LB.error ? `<p class="rs-shop-status" role="status">${escapeHTML(LB.error)}</p>` : ''}
    ${top.length === 3 ? `<div class="podium stag">${[1, 0, 2].map(k => { const p = top[k]; return `<div class="card pod ${k === 0 ? 'p1' : ''}" data-player="${escapeHTML(p.id)}" data-pname="${escapeHTML(p.name)}"><span class="pl">#${k + 1}</span>${badge(shownRank(p))}<span class="n">${escapeHTML(p.name)}</span><span class="e">${fmt(p.rating)}</span></div>`; }).join('')}</div>` : ''}
    <div class="rows"><div class="lrow head"><span>#</span><span>Player</span><span style="text-align:right">Rank</span><span style="text-align:right">Elo</span><span style="text-align:right">W / L</span></div>
    <div class="stag">${(top.length === 3 ? rest : rows).map((p, i) => lrow(p, p.position ?? (LB.found ? null : i + 1 + (top.length === 3 ? 3 : 0)))).join('') || `<div class="card st"><span class="lbl-s">${LB.busy ? 'Loading…' : LB.found ? 'No player found' : 'No ranked players yet. Play ' + placementsNeeded() + ' matches to be listed.'}</span></div>`}</div>
    ${LB.hasMore && !LB.found ? '<button class="btn" data-lb="more" style="margin-top:10px">More</button>' : ''}
    ${ME.id ? `<div class="lrow me" style="margin-top:10px"><span class="p">${ME.rank ?? '–'}</span><span class="nm">${badge(ME.tier)}${escapeHTML(ME.name)}</span><span class="tr">${ME.tier}</span><span class="el">${fmt(ME.elo)}</span><span class="wl">${fmt(ME.w)} / ${fmt(ME.l)}</span></div>` : ''}</div>`;
}
let lbTimer = 0;
document.addEventListener('input', e => { const i = e.target.closest('[data-lb-search]'); if (!i) return; clearTimeout(lbTimer); const v = i.value.trim(); lbTimer = setTimeout(() => { lbSearch(v).then(() => { const n = $('[data-lb-search]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 350); });
document.addEventListener('click', e => { const b = e.target.closest('[data-lb]'); if (!b) return; if (b.dataset.lb === 'more') lbLoad(true); else { LB.found = null; LB.query = ''; lbLoad(false); } });

// ---------- Career: your matches from the lobby (/api/matches?page=1), and Report on a finished one ----------
const H = { list: null, cursor: null, busy: false, error: '' };
async function historyLoad(more) {
  if (H.busy) return; H.busy = true;
  try { const p = await api.history(more ? H.cursor : null); H.list = more ? [...(H.list || []), ...p.matches] : p.matches; H.cursor = p.nextCursor; H.error = ''; }
  catch (e) { H.error = e.message; H.list ||= []; }
  H.busy = false; if (openId === 'career') openPanel('career', true);
}
function historyRow(v) {
  const me = ME.id, opp = (v.players || []).find(p => p.id !== me) || { name: '?' };
  const mine = v.roundWins?.[me] ?? 0, theirs = v.roundWins?.[opp.id] ?? 0, friendly = v.mode === 'friendly';
  const won = v.status === 'complete' && v.winner === me, voided = v.status === 'void', d = v.deltas?.[me];
  const kind = (friendly ? 'Friendly' : v.blitz ? 'Blitz' : 'Normal') + (voided ? ' · no result' : '');
  return `<div class="mrow"><span class="res ${won ? 'W' : 'L'}">${voided ? '–' : won ? 'W' : 'L'}</span><div class="grow"><button class="player-link" data-player="${escapeHTML(opp.id)}" data-pname="${escapeHTML(opp.name)}">${escapeHTML(opp.name)}</button><small>${kind} · ${ago(v.finished || v.created)}</small></div><b style="font:300 22px var(--display)">${mine}–${theirs}</b>${friendly || voided || !Number.isFinite(d) ? '<span class="elo-d"></span>' : `<span class="elo-d ${d > 0 ? 'up' : 'dn'}">${d > 0 ? '+' : ''}${d}</span>`}${on('serverReplays') ? `<button class="btn sm gold" data-watch-server="${escapeHTML(v.id)}">Watch</button>` /* R16: the replay the lobby keeps (both runs); the device copies stay listed below */ : on('localReplays') && localOf(v).length ? `<button class="btn sm" data-watch-match="${localOf(v).map(r => r.id).join(',')}">Replay</button>` : ''}<button class="btn sm" data-report="${escapeHTML(v.id)}" data-rname="${escapeHTML(opp.name)}">Report</button></div>`;
}
function careerHTML() {
  if (!H.list && !H.busy) historyLoad(false);
  const r = S.profile?.ranked || {}, peak = S.profile?.seasons?.peak?.rating;
  const done = (H.list || []).filter(v => ['complete', 'void'].includes(v.status));
  return head('Career') + `<div class="grid g4 stag" style="margin-bottom:18px">${[['Win rate', r.matches ? Math.round((r.winRate || 0) * (r.winRate <= 1 ? 100 : 1)) + '%' : '–'], ['Matches', fmt(r.matches)], ['Best run', fmt(ME.best) + ' m'], ['Peak', peak ? fmt(peak) : '–']].map(([k, v]) => `<div class="card st"><span class="lbl-s">${k}</span><b>${v}</b></div>`).join('')}</div>
    ${H.error ? `<p class="rs-shop-status" role="status">${escapeHTML(H.error)}</p>` : ''}
    <div class="stag">${done.map(historyRow).join('') || (H.busy || !H.list ? '<div class="card st"><span class="lbl-s">Loading…</span></div>' : ''/* R7: no "... show up here" line (owner) */)}</div>
    ${H.cursor ? '<button class="btn" data-history-more style="margin-top:10px">More</button>' : ''}${on('localReplays') ? replayList() : ''}`;
}
document.addEventListener('click', e => { if (e.target.closest('[data-history-more]')) historyLoad(true); });
// R16: Watch a finished match from the lobby's copy (the viewer asks the lobby; gone after 6 hours unless shared or reported)
document.addEventListener('click', e => { const w = e.target.closest('[data-watch-server]'); if (w && window.__game?.openServerReplay) window.__game.openServerReplay({ match: w.dataset.watchServer }); });
// Report a finished match (the lobby: own matches, after the end; 1-2000 characters)
document.addEventListener('click', async e => {
  const r = e.target.closest('[data-report]');
  if (r) { $('#overlay').innerHTML = `<div class="found glass report" data-rid="${escapeHTML(r.dataset.report)}"><span class="lbl-s">Report</span><h3>${escapeHTML(r.dataset.rname || 'Match')}</h3>
      <div class="mode report-why" role="group" aria-label="Reason">${['Suspected cheating', 'Abusive name', 'Match issue', 'Other'].map((w, i) => `<button type="button" class="${i ? '' : 'on'}" data-rwhy="${w}">${w}</button>`).join('')}</div>
      <label class="field"><textarea maxlength="2000" rows="3" placeholder="What happened?" data-rdetail></textarea></label><p class="lbl-s" id="rp-note" role="status"></p>
      <div class="acts"><button class="btn" data-act="cancel-ch">Cancel</button><button class="btn gold" data-send-report>Send report</button></div></div>`; return; }
  const w = e.target.closest('[data-rwhy]'); if (w) { w.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === w)); return; }
  if (e.target.closest('[data-send-report]')) {
    const box = $('.report'), detail = box.querySelector('[data-rdetail]').value.trim(), why = box.querySelector('[data-rwhy].on')?.dataset.rwhy || 'Other';
    if (!detail) { $('#rp-note').textContent = 'Say in a few words what happened.'; return; }
    try { await api.report(box.dataset.rid, why, detail); $('#overlay').innerHTML = ''; notice('Report sent. Thank you.'); } catch (x) { $('#rp-note').textContent = x.message; }
  }
});

// ---------- Friends: the lobby's list; find by name, add, answer, remove, challenge ----------
let friendFind = null, friendQuery = '', friendNote = '';
function friendsHTML() {
  const accepted = S.friends.filter(f => f.status === 'accepted'), incoming = S.friends.filter(f => f.status === 'pending' && f.incoming), outgoing = S.friends.filter(f => f.status === 'pending' && !f.incoming);
  const chIn = S.challenges.filter(c => c.status === 'pending' && c.to?.id === ME.id), chOut = S.challenges.filter(c => c.status === 'pending' && c.from?.id === ME.id);
  const av = p => `<span class="av" style="width:44px;height:44px">${escapeHTML((p.name || '?')[0].toUpperCase())}</span>`;
  const row = (p, sub, buttons) => `<div class="frow" data-player="${escapeHTML(p.id)}" data-pname="${escapeHTML(p.name)}">${av(p)}<div class="grow"><b>${renderPlayerName(p)}</b><small>${sub}</small></div>${buttons}</div>`;
  return head('Friends') + `<form class="friend-find" style="display:flex;gap:12px;margin-bottom:14px" data-friend-find><label class="field" style="flex:1"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input placeholder="Add a friend by name" maxlength="16" value="${escapeHTML(friendQuery)}" data-friend-q></label><button class="btn gold" type="submit">Find</button></form>
    ${friendNote ? `<p class="rs-shop-status" role="status">${escapeHTML(friendNote)}</p>` : ''}
    ${friendFind ? `<div class="lbl-s" style="margin:0 0 8px">Found</div><div class="stag" style="margin-bottom:16px">${friendFind.length ? friendFind.map(p => row(p, shownRank(p), S.friends.some(f => f.player.id === p.id) ? '<button class="btn sm" disabled>Added</button>' : `<button class="btn sm gold" data-add-friend="${escapeHTML(p.id)}">Add</button>`)).join('') : '<div class="card st"><span class="lbl-s">No player found</span></div>'}</div>` : ''}
    ${chIn.length ? `<div class="lbl-s" style="margin:0 0 8px">Challenges</div><div class="stag" style="margin-bottom:16px">${chIn.map(c => row(c.from, (c.mode === 'blitz' ? 'Blitz' : 'Normal') + ' · first to ' + (c.winsRequired || 3), `<button class="btn sm gold" data-ch-answer="accept:${escapeHTML(c.id)}">Accept</button><button class="btn sm" data-ch-answer="decline:${escapeHTML(c.id)}">Decline</button>`)).join('')}</div>` : ''}
    ${on('trades') ? tradesHTML() : ''}
    ${incoming.length ? `<div class="lbl-s" style="margin:0 0 8px">Requests</div><div class="stag" style="margin-bottom:16px">${incoming.map(f => row(f.player, 'Wants to be friends', `<button class="btn sm gold" data-fr-answer="1:${escapeHTML(f.id)}">Accept</button><button class="btn sm" data-fr-answer="0:${escapeHTML(f.id)}">Decline</button>`)).join('')}</div>` : ''}
    <div class="stag">${accepted.map(f => { const sent = chOut.find(c => c.to?.id === f.player.id); return row(f.player, shownRank(f.player) + ' · ' + fmt(f.player.rating) + ' Elo', `${sent ? `<button class="btn sm" data-ch-answer="cancel:${escapeHTML(sent.id)}">Cancel challenge</button>` : `<button class="btn sm gold" data-challenge="${escapeHTML(f.player.id)}" data-cname="${escapeHTML(f.player.name)}">Challenge</button>`}${on('trades') ? tradeButton(f) : '<button class="btn sm soon" disabled title="Coming soon">Trade<em>Soon</em></button>'}<button class="btn sm" data-fr-remove="${escapeHTML(f.id)}" aria-label="Remove ${escapeHTML(f.player.name)}">Remove</button>`); }).join('') || (outgoing.length ? '' : '<div class="card st"><span class="lbl-s">Find a player by name to add them</span></div>')}
    ${outgoing.map(f => row(f.player, 'Request sent', `<button class="btn sm" data-fr-remove="${escapeHTML(f.id)}">Cancel</button>`)).join('')}</div>`;
}
document.addEventListener('submit', async e => {
  if (!e.target.closest('[data-friend-find]')) return;
  e.preventDefault();
  friendQuery = $('[data-friend-q]').value.trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(friendQuery)) { friendNote = 'Type at least 3 letters of the name.'; friendFind = null; return openPanel('friends', true); }
  try { friendFind = await api.searchPlayers(friendQuery); friendNote = ''; } catch (x) { friendFind = null; friendNote = x.message; }
  openPanel('friends', true);
});
document.addEventListener('click', async e => {
  const fa = e.target.closest('[data-fr-answer]'), fr = e.target.closest('[data-fr-remove]'), ca = e.target.closest('[data-ch-answer]');
  if (!fa && !fr && !ca) return;
  e.stopPropagation();
  try {
    if (fa) { const [yes, id] = fa.dataset.frAnswer.split(':'); await api.answerFriend(id, yes === '1'); }
    if (fr) await api.removeFriend(fr.dataset.frRemove);
    if (ca) { const [decision, id] = ca.dataset.chAnswer.split(':'); const r = await api.answerChallenge(id, decision); if (r.match) window.__play?.takeView(r.match); }
    friendNote = '';
  } catch (x) { friendNote = x.message; notice(x.message); }
  await refreshFriends(); refreshNotes();
}, true);
S.on('friends', () => { if (openId === 'friends') openPanel('friends', true); markFriendsDot(); });
function markFriendsDot() { const em = $('.menu [data-open="friends"] em.on'); if (em) em.style.display = S.friends.some(f => f.status === 'pending' && f.incoming) || S.challenges.some(c => c.status === 'pending' && c.to?.id === ME.id) ? '' : 'none'; }

// ---------- Panels ----------
const X = '<button class="x" data-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
const head = t => `<div class="ph"><h2>${t}</h2>${X}</div>`;
// Everyone really connected to the lobby right now, and a duel one click away. The lobby's /api/online is built from
// open sockets (bots never open one), so an empty lobby says so instead of showing a made-up number.
function onlineHTML() {
  const o = S.online, list = Array.isArray(o?.list) ? o.list : [], n = Number(o?.players), known = Number.isFinite(n);
  const others = list.filter(p => p && p.id && p.id !== ME.id);
  const rows = others.map(p => `<div class="frow"><span class="av" style="width:44px;height:44px">${escapeHTML((p.name || '?')[0].toUpperCase())}</span><div class="grow"><b>${escapeHTML(p.name)}</b><small>${escapeHTML(p.rank || 'Unranked')}${Number.isFinite(p.rating) ? ' · ' + fmt(p.rating) + ' Elo' : ''}</small></div><button class="btn sm gold" data-duel="${escapeHTML(p.id)}" data-dname="${escapeHTML(p.name)}">Duel</button></div>`).join('');
  const count = !known ? 'Checking…' : n ? `<b>${n}</b> online` : 'Nobody is online right now.';
  const empty = !known ? 'Checking who is online…' : n ? 'Nobody else is online right now. Invite a friend and they will show up here.' : 'Invite a friend and they will show up here.';
  return head('Players online') + `<p class="lbl-s" style="margin:0 0 14px">${count}</p>` + (others.length ? `<div class="stag">${rows}</div>` : `<div class="card st"><span class="lbl-s">${empty}</span></div>`);
}
const PANELS = {
  practice: () => { const runs = ((window.__game && window.__game.replays) || []).filter(r => r.practice).slice(0, 6);   // modes.js draws the drills and levels; recent runs are on this device
    return head('Practice') + (runs.length ? `<div class="lbl-s" style="margin:22px 0 10px">Recent runs · kept on this device only</div><div class="stag">${runs.map(r => `<div class="mrow"><span class="res W">${r.mode === 'blitz' ? 'B' : 'F'}</span><div class="grow"><b>${(r.meters || 0).toLocaleString()} m</b><small>${r.level ? escapeHTML(r.level) : r.mode === 'blitz' ? 'Blitz' : 'Free run'} · ${ago(r.when)}</small></div><button class="btn sm" data-watch-match="${r.id}">Watch</button></div>`).join('')}</div>` : ''); },
  locker: () => locker(),
  player: () => playerPanel(),
  shop: () => head('Shop'),           // store.js draws it
  leaderboard: () => leaderboardHTML(),
  tournaments: () => head('Tournaments') + `<div class="grid g2 stag"><div class="card st" style="background:linear-gradient(160deg,rgba(255,240,190,.95),rgba(255,255,255,.75))"><span class="lbl-s">27 Oct 2026</span><b style="font-size:40px">RS Cup #1</b><div class="kv" style="border:0"><span>Winner</span><b style="font-size:18px">RuskyUHQ</b></div></div>
    <div class="card st" style="place-content:center;text-align:center;border:2px dashed rgba(40,90,170,.2);background:rgba(255,255,255,.4)"><b style="font-size:26px">Next cup soon</b><a class="btn navy" style="margin:10px auto 0" href="https://discord.gg/PJYvUd7usb" target="_blank" rel="noopener">Discord</a></div></div>`,
  career: () => careerHTML(),
  pass: () => head('RS Pass') + '<div class="card st pass-soon" style="place-content:center;text-align:center;border:2px dashed rgba(40,90,170,.2);background:rgba(255,255,255,.4)"><b style="font-size:30px">Soon</b></div>',
  ranks: () => head('Ranks') + `<div class="grid g4 stag">${rankRows().map(([t, r]) => `<div class="card tier ${t === ME.tier ? 'cur' : ''}">${badge(t)}<b>${t}</b><small>${r}</small></div>`).join('')}</div>`,
  friends: () => friendsHTML(),
  online: () => onlineHTML(),
  profile: () => profileHTML(),
  settings: () => { const K = window.__keys, qq = K.get('quality') || 'auto';
    const keyRow = ([a, k1, k2]) => `<div class="srow"><span>${a}</span><kbd class="bind" data-bind="${k1}">${K.name(K.get(k1))}</kbd><kbd class="bind" data-bind="${k2}">${K.name(K.get(k2))}</kbd></div>`;
    const tog = (label, k) => `<div class="srow t"><span>${label}</span><button class="tog ${K.get(k) ? 'on' : ''}" data-pref="${k}"></button></div>`;
    return head('Settings') + `<div class="srows">${[['Jump', 'up', 'up2'], ['Roll', 'down', 'down2'], ['Left', 'left', 'left2'], ['Right', 'right', 'right2']].map(keyRow).join('')}
      <div class="srow"><span>Restart practice</span><kbd class="bind" data-bind="resetKey">${K.name(K.get('resetKey'))}</kbd><span></span></div>
      ${tog('Sound', 'audio')}
      <div class="srow t"><span>Quality</span><span class="qtabs">${[['auto', 'Auto'], ['high', 'High'], ['low', 'Low']].map(([v, l]) => `<button class="${qq === v ? 'on' : ''}" data-quality="${v}">${l}</button>`).join('')}</span></div>
      ${tog('Show FPS', 'showFps')}${tog('Keystrokes', 'keystrokes')}</div>
      <div class="settings-foot"><button class="btn sm" data-act="keys-reset">Reset to default</button><button class="btn sm gold" data-close>Done</button></div>`; },
};
let openId = null, panelEpoch = 0, panelMotion = null;
function openPanel(id, refresh) {
  hidePracticeModes();
  if (id === 'profile' && !refresh) refreshProfile().then(() => { if (openId === 'profile') openPanel('profile', true); });
  if (id === 'player' && !refresh && viewing?.id === ME.id) refreshProfile().then(() => { if (openId === 'player') openPanel('player', true); });   // R16: your own card fresh (the pass look may have changed)
  if (id === 'career' && !refresh) { H.list = null; }
  if (id === 'locker' && !refresh && S.signedIn) refreshInv();   // ownership may have changed (a purchase, a grant)
  if (id === 'leaderboard' && !refresh) { LB.rows = null; LB.found = null; LB.query = ''; }
  if ((id === 'locker' || id === 'shop') && !refresh && !Object.keys(shopNames).length) loadShopNames().then(() => { if (openId === id) openPanel(id, true); });
  if (root.classList.contains('ingame') || !PANELS[id]) return;
  if (id === 'online' && !refresh) refreshOnline().then(() => { if (openId === 'online') openPanel('online', true); });
  const epoch = ++panelEpoch;
  panelMotion?.cancel(); panelMotion = null;
  if (openId === id && refresh) { const p = $('#panel'); const top = p.scrollTop; p.innerHTML = PANELS[id](); p.scrollTop = top; return; }
  if (refresh) return;   // a late answer for a panel that is no longer open
  if (openId === id) return closePanel();
  const p = $('#panel'); const swap = !!openId;
  const fill = () => { p.dataset.id = id; p.innerHTML = PANELS[id](); p.scrollTop = 0; p.querySelectorAll('.stag').forEach(s => [...s.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 14)))); };
  openId = id; $$('.menu button').forEach(b => b.classList.toggle('on', b.dataset.open === id));
  if (swap && !reduce) { panelMotion = p.animate([{ opacity: 1, transform: 'none', filter: 'blur(0)' }, { opacity: 0, transform: 'translateY(16px) scale(.98)', filter: 'blur(8px)' }], { duration: 90, easing: ease }); panelMotion.finished.then(() => { if (epoch !== panelEpoch || openId !== id) return; fill(); panelMotion = p.animate([{ opacity: 0, transform: 'translateY(-10px) scale(.98)', filter: 'blur(8px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 160, easing: ease }); }).catch(() => {}); }
  else fill();
  root.classList.add('panel-open'); closeDrop();
}
function closePanel() { ++panelEpoch; panelMotion?.cancel(); panelMotion = null; openId = null; root.classList.remove('panel-open'); $$('.menu button').forEach(b => b.classList.remove('on')); }
document.addEventListener('click', e => {
  const o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); if (o.dataset.open === 'profile') viewing = null; return o.dataset.open === 'notifications' ? toggleDrop() : openPanel(o.dataset.open); }
  if (e.target.closest('[data-close]')) return closePanel();
  if (!e.target.closest('.drop')) closeDrop();
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !practicePicker) { closePanel(); closeDrop(); } });

// ---------- Notifications: the lobby's list (friend requests, challenges, ...) ----------
const NOTE_TEXT = { 'friend-request': 'wants to be friends', challenge: 'challenged you', 'trade-offer': 'sent you a trade offer', 'trade-result': 'answered your trade offer', 'rating-correction': 'Your rating was corrected', 'season-reward': 'Season reward' };
function noteRow(n) {
  // R16 (discord/page/INTEGRATE.md 2): the lobby's account notices (Discord linked, reset code asked, password changed,
  // unlinked) are the player's warning about their account: always shown, as text (escaped), title bold, text below.
  if (n.kind === 'account-notice') { let q = n.payload; if (typeof q === 'string') { try { q = JSON.parse(q); } catch { q = null; } } const title = String(q?.title || 'Account notice').slice(0, 80), text = String(q?.text || '').slice(0, 400); return `<div class="n${n.read_at ? ' read' : ''}"><span class="av" style="width:38px;height:38px;font-size:15px">!</span><div class="grow"><b>${escapeHTML(title)}</b><small>${escapeHTML(text)} · ${ago(n.created)}</small></div></div>`; }
  const p = n.payload || {}, who = p.sender?.name || p.fromName || (typeof p.from === 'string' ? p.from : p.from?.name) || (typeof p.by === 'string' ? p.by : p.by?.name) || '';
  let buttons = '';
  if (n.kind === 'friend-request' && p.status === 'pending') { const f = S.friends.find(x => x.id === p.requestId); if (f) buttons = `<button class="btn sm gold" data-fr-answer="1:${escapeHTML(f.id)}">Accept</button><button class="btn sm" data-fr-answer="0:${escapeHTML(f.id)}">Decline</button>`; }
  if (n.kind === 'challenge' && p.challenge?.status === 'pending') buttons = `<button class="btn sm gold" data-ch-answer="accept:${escapeHTML(p.challenge.id)}">Accept</button><button class="btn sm" data-ch-answer="decline:${escapeHTML(p.challenge.id)}">Decline</button>`;
  // 18 Nov (owner, live: a trade notice with nothing to see or press): what is traded, Accept / Decline while it is open, and View (Friends)
  let extra = '';
  if (n.kind === 'trade-offer' && on('trades')) { const tn = tradeNote(p); extra = tn.html; buttons = tn.buttons + '<button class="btn sm" data-open="friends">View</button>'; }
  const text = n.kind === 'challenge' ? 'challenged you to a ' + (p.challenge?.mode === 'blitz' ? 'Blitz' : 'Normal') + ' match' + (p.challenge && p.challenge.status !== 'pending' ? ' · ' + p.challenge.status : '') : NOTE_TEXT[n.kind] || n.kind.replace(/-/g, ' ');
  return `<div class="n${n.read_at ? ' read' : ''}"><span class="av" style="width:38px;height:38px;font-size:15px">${escapeHTML((who || 'R')[0].toUpperCase())}</span><div class="grow">${who ? `<b>${escapeHTML(who)}</b>` : ''}<small>${escapeHTML(text)} · ${ago(n.created)}</small>${extra}${buttons ? `<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">${buttons}</div>` : ''}</div></div>`;
}
S.on('trades', () => { const d = $('.drop'); if (d) d.innerHTML = dropHTML(); });   // 18 Nov: a trade answered or loaded: the open notifications list follows
function dropHTML() { const list = S.notes.slice(0, 20); return `<div class="lbl-s" style="padding:6px 12px 10px">Notifications</div>${list.length ? list.map(noteRow).join('') : '<div class="n"><small style="padding:4px 12px">Nothing new</small></div>'}`; }
function toggleDrop() {
  if ($('.drop')) return closeDrop();
  const d = document.createElement('div'); d.className = 'drop glass'; d.innerHTML = dropHTML(); document.body.appendChild(d);
  const unread = S.notes.filter(n => !n.read_at);
  Promise.all(unread.map(n => api.readNotification(n.id).catch(() => {}))).then(() => { if (unread.length) refreshNotes(); });
}
function closeDrop() { $('.drop')?.remove(); }
function drawBell() {
  const n = S.notes.filter(x => !x.read_at).length, b = $('.badge-n');
  if (b) { b.textContent = n > 9 ? '9+' : String(n); b.style.display = n ? '' : 'none'; }
  const d = $('.drop'); if (d) d.innerHTML = dropHTML();
}
S.on('notes', drawBell);

// ---------- Play: the button and the mode; the rest (queue, matches, practice, pause, HUD) is play.js ----------
const btn = $('#playbtn');
const mode = () => modeBox.querySelector('.on')?.dataset.mode || 'Normal';
const PLAY = () => window.__play;
btn.addEventListener('click', () => { const P = PLAY(); if (!P) return; if (!ME.id) return; P.queue(mode()); });
function lockModes(locked) {
  if (locked) hidePracticeModes();
  modeBox.querySelectorAll('button').forEach(b => { b.disabled = !!locked; b.setAttribute('aria-disabled', String(!!locked)); });
  modeBox.setAttribute('aria-label', locked ? 'Mode locked while finding a match' : 'Mode');
}
function setPlay(kind, secs, text) {   // the play button while searching (play.js drives it)
  lockModes(kind === 'search' || kind === 'found');
  if (kind === 'requeue') { btn.classList.remove('searching'); btn.innerHTML = '<span class="lbl">Play again</span>'; return; }
  if (kind === 'search') { btn.classList.add('searching'); const alone = (Number(S.online?.players) || 0) <= 1; btn.innerHTML = `<span class="ring"></span><span class="lbl">Searching ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}</span><span class="sub">${alone ? 'Nobody else online · Cancel' : 'Cancel'}</span>`; }
  else if (kind === 'found') { btn.classList.remove('searching'); btn.innerHTML = '<span class="lbl">Match found</span>'; }
  else if (kind === 'cooldown') { btn.classList.remove('searching'); btn.innerHTML = `<span class="lbl">${escapeHTML(text || 'Not yet')}</span>${secs > 0 ? `<span class="sub">You can queue again in ${secs}s</span>` : ''}`; }
  else { btn.classList.remove('searching'); btn.innerHTML = '<span class="lbl">Play</span>'; }
}
function backToMenu() { PLAY() && PLAY().exit(); }
function refreshMeUI() {
  syncMe();
  const name = $('.me .who b'), av = $('.me .av');
  if (name) { if (ME.id && S.me) name.innerHTML = renderPlayerName({ ...S.me, name: ME.name }); else name.textContent = ME.name || 'Sign in'; }   // 18 Nov: your badges beside your name in the account chip too
  if (av) av.textContent = (ME.name || '?')[0].toUpperCase();
  $('.me')?.setAttribute('aria-label', 'Profile settings for ' + (ME.name || 'you'));
  $('#rankbadge').innerHTML = badge(ME.tier);
  const rk = $('.rank .rk b'); if (rk) rk.textContent = ME.tier;
  const pr = progress(S.me), bar = $('.rank .bar i'); if (bar) bar.style.setProperty('--w', pr.fill + '%');
  $('.rank')?.setAttribute('title', pr.placing ? 'Placement ' + (S.me?.placements || 0) + ' of ' + placementsNeeded() : pr.next ? fmt(pr.need) + ' Elo to ' + pr.next : 'Top rank');
  const who = $('#me-meta') || $('.me .who > small'); if (who) who.innerHTML = `<span id="mebadge">${badge(ME.tier)}</span>${ME.tier} · <span id="meelo">${fmt(ME.elo)}</span> Elo`;
  if (openId === 'profile') openPanel('profile', true);
}
S.on('me', refreshMeUI); S.on('profile', refreshMeUI);
S.on('inv', () => { if (openId === 'locker') openPanel('locker', true); });
// online count: the lobby's REAL connected players (no snapshot, no bots)
function drawOnline() {
  const el = $('#online'); if (!el) return;
  const n = Number(S.online?.players), known = Number.isFinite(n);
  el.textContent = !known ? '—' : n === 0 ? 'Nobody' : String(n);
  el.closest('.online')?.classList.toggle('nobody', known && n === 0);
}
S.on('online', () => { drawOnline(); if (openId === 'online') openPanel('online', true); });
function drawSeason() {
  const s = S.season, chip = $('.season'); if (!chip) return;
  if (!s || !s.name) { chip.style.visibility = 'hidden'; return; }
  chip.style.visibility = '';
  const left = Math.max(0, (s.endsAt || 0) - S.now()), d = Math.floor(left / 864e5), h = Math.floor(left % 864e5 / 36e5), m = Math.floor(left % 36e5 / 6e4);
  chip.innerHTML = `<i class="dot gold"></i>${escapeHTML(s.name)} <span class="sep"></span><b id="season">${s.starting ? 'Starting' : d > 0 ? d + 'd ' + h + 'h' : h + 'h ' + m + 'm'}</b>`;
}
S.on('season', drawSeason); setInterval(drawSeason, 60000);
const settingsHTML = () => PANELS.settings().replace(/^<div class="ph">[\s\S]*?<\/div>/, '').replace('<button class="btn sm gold" data-close>Done</button>', '');
document.addEventListener('click', e => { const qb = e.target.closest('[data-quality]'); if (!qb || !window.__keys) return; window.__keys.set('quality', qb.dataset.quality); qb.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === qb)); });
window.__menu = { characters: CHARACTERS, lockModes, PANELS, look, itemArt, hasItemArt, neutralArt, artFail, openPanel, closePanel, backToMenu, setPlay, mode, badge, refreshMe: refreshMeUI, ME, cosArt, cosName, settingsHTML, escapeHTML, myCharacter, notice, openPlayer: (id, name) => { viewing = { id, name: name || '' }; openPanel('player', openId === 'player'); }, get openId() { return openId; } };

// ---------- Load-in: the name over a line of light; the frame opens once the lobby has answered ----------
// (as menu-game: the curtain stays until the Storm build says it is ready, and here also until the lobby has answered)
let gameReadyNow, buildReadyNow; const lobbyReady = new Promise(r => { gameReadyNow = r; }), buildReady = new Promise(r => { buildReadyNow = r; });
const gameReady = Promise.all([lobbyReady, buildReady]);
S.on('ready', () => gameReadyNow());
window.rsBuildReady = () => buildReadyNow();
if (q.has('nogame')) setTimeout(() => buildReadyNow(), Number(q.get('load') ?? 1500));
// qpage (25 Nov; owner: the pixel-art loading screen, S/loading/pixel.html, "the look he accepted"): while the game loads, a dusk
// sky with stars, a night train, the name, a bar of the REAL load progress (the game page's own: storm.html __rsGame.onProgress
// in the release, game.js here) and its percent (loading-pixel.js: one small canvas scaled up crisp, the name and the number
// are drawn pixels). At the end of the load "Preparing your world" creeps on until the game and the lobby are ready, then the
// picture fades and the menu is there. The words under the bar are this page's (translated like every other). Reduced
// motion: one still picture, the bar steps, no fade. (It replaces R56's surfer on a wave, its other look and the tips.)
function loaderHTML() { return '<canvas class="ld-px" aria-hidden="true"></canvas><p class="ld" aria-live="polite">Getting the track ready</p>'; }
// the bar: the real progress (0..1) fills to 86 %; at 1 the game is set up and "Preparing your world" creeps to 97 % (the
// picture's own 16 s ease, phase 'prep') until the game and the lobby are ready; then it fills and the picture goes
let loaderOn = null;
window.rsLoadProgress = (p) => loaderOn?.(p);   // game.js on this page
{ const hook = setInterval(() => { try { const g = document.getElementById('game')?.contentWindow?.__rsGame; if (g && g.onProgress) { clearInterval(hook); g.onProgress((p) => loaderOn?.(p)); } } catch (e) { } }, 120);   // the release: the game page
  gameReady.then(() => clearInterval(hook)); setTimeout(() => clearInterval(hook), 120000); }
function loaderBar(L) {
  let real = 0, prep = false; const set = (p) => L.style.setProperty('--p', p.toFixed(3)); set(0.04);
  loaderOn = (p) => {
    if (!(p >= 0)) return;
    if (p < 1) { if (p > real) { real = p; set(0.04 + 0.82 * real); } }
    else if (!prep) { prep = true; set(0.86); L.textContent = 'Preparing your world'; L.classList.add('prep'); requestAnimationFrame(() => requestAnimationFrame(() => set(0.97))); }
  };
  return () => { loaderOn = null; L.classList.remove('prep'); L.classList.add('done'); set(1); };
}
async function intro() {
  const I = document.createElement('div'); I.id = 'intro'; I.className = 'look-pixel';
  I.innerHTML = loaderHTML();
  document.body.appendChild(I);
  const L = I.querySelector('.ld'), full = loaderBar(L);
  const scene = pixelLoading(I.querySelector('.ld-px'), { progress: () => parseFloat(L.style.getPropertyValue('--p')), phase: () => L.classList.contains('done') ? 'done' : L.classList.contains('prep') ? 'prep' : '', still: reduce,
    layout: (o) => { I.style.setProperty('--ld-words', o.wordsTop.toFixed(1) + 'px'); I.style.setProperty('--ld-art', o.art.toFixed(3) + 'px'); } });
  // 26 Nov (owner: the world popped in after the loading screen): the picture stays, at "Preparing your world", until the game
  // has drawn the world around the runner too (game.js G.drawn: at most 4 s after the game's ready)
  // Never let a dead lobby hold the picture at 97 %: the game must be drawn,
  // then the lobby gets 8 s; a 30 s absolute cap ends the wait whatever happens.
  const drawn = () => Promise.resolve(window.__game?.drawn?.());
  const shown = Promise.race([
    gameReady.then(drawn),
    buildReady.then(() => wait(8000)).then(drawn),
    wait(30000).then(drawn),
  ]);
  let ready = false; shown.then(() => { ready = true; });
  await wait(1000);
  if (!ready) { L.classList.add('on'); await shown; full(); await wait(250); }
  if (reduce) { root.classList.add('ready'); placePill(); scene.stop(); I.remove(); return; }   // reduced motion: no fade, the menu at once
  L.classList.remove('on');
  root.classList.add('ready', 'build'); setTimeout(() => root.classList.remove('build'), 3200); placePill();
  setTimeout(() => { drawOnline(); if (ME.id) odometer($('#meelo'), ME.elo, { duration: 1800, delay: 200 }); }, 1000);
  const o = I.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: slow, fill: 'forwards' });
  // A hidden/background tab can leave animation.finished pending forever: never
  // keep the overlay (and the menu under it) hostage to an animation.
  await Promise.race([o.finished.catch(() => {}), wait(900)]);
  scene.stop(); I.remove();
}
if (q.has('nointro')) { gameReady.then(() => { root.classList.add('ready'); placePill(); }); } else intro();   // R56: reduced motion gets the intro too (still), not an empty screen
if (q.get('open')) gameReady.then(() => setTimeout(() => openPanel(q.get('open')), q.has('nointro') ? 300 : 1600));

// ---------- Profile settings: your account (rename: features.js `rename`, on with the plaza lobby candidate) ----------
function profileHTML() {
  if (!ME.id) return head('Profile settings') + '<div class="card profile-name"><h3>Signed out</h3></div>';
  return head('Profile settings') + `<div class="profile-identity card stag${PASS_LOOK ? passBannerClass(S.profile?.player || S.me) : ''}"><div class="profile-person">${badge(ME.tier, 56)}<div><h3>${renderPlayerName(PASS_LOOK && S.profile?.player ? { ...S.me, isPass: S.profile.player.isPass, pass: S.profile.player.pass } : S.me)}</h3>${PASS_LOOK ? passTitle(S.profile?.player || S.me) : ''}<span class="lbl-s">${ME.tier} · ${fmt(ME.elo)} Elo</span></div></div><div class="profile-distance" title="Completed matches saved to your account"><span class="lbl-s">Total distance</span><strong>${fmt(Math.floor(ME.totalMeters))}<small> m</small></strong></div></div>
  ${on('rename') ? renameHTML() : `<div class="profile-name card stag"><label>Username</label><p>${escapeHTML(ME.name)}</p></div>`}
  ${accountControlsHTML()}`;
}
// Rename: in Profile settings, where menu-game had it (its "Username" form, "Save username"), on the lobby's route (same
// rule as sign-up, once in 30 days: owner decision). R7: the form says BEFORE you try when you may rename next
// (GET /api/profile/username); the lobby's refusals are shown as the lobby says them.
// R16 (plaza/MENU-NOTE.md): the lobby now holds the name you leave (30 days, 90 for staff, creators, award holders and the
// top 100) and taking it back within 24 hours is an undo that does not count; GET /api/profile/username gives `held`.
let renameNote = '', renameError = false, renameBusy = false, renameNext = undefined, renameAsked = 0, renameHeld = null;
const renameDay = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const renameTime = t => new Date(t).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' });
function renameHTML() {
  if (renameNext === undefined && Date.now() - renameAsked > 3000) { renameAsked = Date.now(); api.renameInfo().then(r => { renameNext = r?.nextChange || null; renameHeld = Array.isArray(r?.held) && r.held[0] && r.held[0].until > Date.now() ? r.held[0] : null; refreshAccountControls(); }, () => { renameNext = null; }); }
  const undoOpen = !!(renameHeld && renameHeld.freeUndoUntil && renameHeld.freeUndoUntil > Date.now());
  const locked = renameNext && renameNext > Date.now() && !undoOpen;   // a free undo is allowed even while the next change waits
  const held = renameHeld ? `<p class="profile-hint profile-rename-held" role="status">Your old name <b>${escapeHTML(renameHeld.name)}</b> is kept for you until ${escapeHTML(renameDay(renameHeld.until))}.${undoOpen ? ` Changed your mind? Take it back before ${escapeHTML(renameTime(renameHeld.freeUndoUntil))} and it does not count.` : ''}</p>` : '';
  const when = (locked ? `<p class="profile-hint profile-rename-next" role="status">You can change your username again on <b>${escapeHTML(renameDay(renameNext))}</b>.</p>` : renameNext && renameNext > Date.now() ? `<p class="profile-hint profile-rename-next">Until ${escapeHTML(renameDay(renameNext))} you can only take your old name back.</p>` : '<p class="profile-hint profile-rename-next">You can change it now. After a change, the next one is 30 days later.</p>') + held;
  return `<form class="profile-name card stag" id="profile-rename-form"><label for="profile-rename">Username</label><div class="profile-name-row"><label class="field"><input id="profile-rename" maxlength="16" autocomplete="off" value="${escapeHTML(ME.name)}" pattern="[A-Za-z0-9_]{3,16}" required${locked ? ' disabled' : ''}></label><button class="btn sm gold" type="submit"${renameBusy || locked ? ' disabled' : ''}>${renameBusy ? 'Saving…' : 'Save username'}</button></div><p class="profile-hint">3–16 letters, numbers or underscores.</p>${when}${renameNote ? `<p class="profile-account-note ${renameError ? 'error' : ''}" role="${renameError ? 'alert' : 'status'}">${escapeHTML(renameNote)}</p>` : ''}</form>`;
}
document.addEventListener('submit', async e => {
  if (e.target.id !== 'profile-rename-form') return;
  e.preventDefault(); if (renameBusy || !ME.id) return;
  const name = $('#profile-rename').value.trim();
  renameBusy = true; renameNote = ''; renameError = false; refreshAccountControls();
  try { const r = await api.rename(name); renameNext = r.undo ? (r.nextChange ?? null) : (r.nextChange || renameNext); renameNote = r.unchanged ? 'That is your username already.' : r.undo ? 'Your old name is back. This did not count as a change.' : 'Username updated.' + (r.nextChange ? ' Next change: ' + renameDay(r.nextChange) + '.' : ''); renameNext = undefined; renameAsked = 0; renameHeld = null; await refreshMe(); }   // R16: ask again for the held name (MENU-NOTE)
  catch (x) { renameError = true; renameNote = x.message; if (x.status === 429) { renameNext = undefined; renameAsked = 0; } }
  finally { renameBusy = false; refreshAccountControls(); }
});
let accountPane = null, accountBusy = false, accountNote = '', accountError = false;
function accountControlsHTML() {
  const disabled = !ME.id || accountBusy;
  const form = accountPane === 'password' ? `<form id="profile-password-form" class="profile-account-form"><label for="profile-new-password">New password</label><input id="profile-new-password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required><label for="profile-confirm-password">Confirm new password</label><input id="profile-confirm-password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required><p>At least 8 characters. Your other devices will be signed out.</p><div class="profile-form-actions"><button class="btn sm" type="button" data-account="cancel">Cancel</button><button class="btn sm gold" type="submit"${accountBusy ? ' disabled' : ''}>${accountBusy ? 'Saving…' : 'Change password'}</button></div></form>` : accountPane === 'delete' ? `<form id="profile-delete-form" class="profile-account-form"><p>This permanently removes your login and public profile. Competitive and moderation records are retained.</p><label for="profile-delete-password">Current password</label><input id="profile-delete-password" type="password" autocomplete="current-password" maxlength="128" required><label for="profile-delete-confirmation">Type DELETE to confirm</label><input id="profile-delete-confirmation" autocomplete="off" pattern="DELETE" required><div class="profile-form-actions"><button class="btn sm" type="button" data-account="cancel">Cancel</button><button class="btn sm profile-danger" type="submit"${accountBusy ? ' disabled' : ''}>${accountBusy ? 'Deleting…' : 'Delete account'}</button></div></form>` : '';
  return `<section class="profile-security card stag"><div class="kv"><span>Password</span><button class="btn sm" data-account="password"${disabled ? ' disabled' : ''}>Change password</button></div><div class="kv"><span>Sign out</span><button class="btn sm" data-account="logout"${disabled ? ' disabled' : ''}>Sign out</button></div><div class="kv"><span>Delete account</span><button class="btn sm profile-danger" data-account="delete"${disabled || ME.role === 'admin' ? ' disabled' : ''}>Delete account</button></div>${form}${accountNote ? `<p class="profile-account-note ${accountError ? 'error' : ''}" role="${accountError ? 'alert' : 'status'}">${escapeHTML(accountNote)}</p>` : ''}</section>`;
}
const refreshAccountControls = () => { if (openId === 'profile') openPanel('profile', true); };
document.addEventListener('click', async e => {
  const action = e.target.closest('[data-account]')?.dataset.account;
  if (!action || accountBusy || !ME.id) return;
  accountNote = ''; accountError = false;
  if (action === 'cancel') accountPane = null;
  else if (action === 'password' || action === 'delete') accountPane = action;
  else if (action === 'logout') { accountBusy = true; refreshAccountControls(); await signOut(); accountBusy = false; closePanel(); }
  refreshAccountControls();
});
document.addEventListener('submit', async e => {
  if (!['profile-password-form', 'profile-delete-form'].includes(e.target.id)) return;
  e.preventDefault(); if (accountBusy || !ME.id) return;
  accountNote = ''; accountError = false;
  const deleting = e.target.id === 'profile-delete-form';
  const password = $(deleting ? '#profile-delete-password' : '#profile-new-password').value;
  const confirmation = $(deleting ? '#profile-delete-confirmation' : '#profile-confirm-password').value;
  if (deleting ? confirmation !== 'DELETE' || !password : password.length < 8 || password.length > 128 || password !== confirmation) {
    accountError = true; accountNote = deleting ? 'Enter your password and type DELETE to confirm.' : password !== confirmation ? 'The two passwords don’t match.' : 'Use 8–128 characters for your password.';
    refreshAccountControls(); return;
  }
  accountBusy = true; refreshAccountControls();
  try {
    if (deleting) { await api.deleteAccount(password, confirmation); await signOut(); closePanel(); }
    else { await api.changePassword(password); accountPane = null; accountNote = 'Password changed. Your other devices were signed out.'; }
  } catch (error) { accountError = true; accountNote = error.message; }
  finally { accountBusy = false; refreshAccountControls(); }
});

// ---------- Practice picker beside the menu: a free run, Normal or Blitz (drills are cut: features.js) ----------
const practiceSelection = { name: 'Free run', blitz: false };
const practiceTrigger = $('[data-open="practice"]'), practiceDisclosure = $('[data-practice-disclosure]');
let practicePicker = null, practiceCloseTimer = 0;
function practicePickerHTML() {
  return `<div class="practice-picker-head"><b>Practice</b><button class="practice-picker-close" data-practice-dismiss aria-label="Close practice modes">×</button></div>
    <div class="practice-drills" role="group" aria-label="Practice drill">${(window.__play?.modes || ['Free run']).map(name => `<button class="practice-choice ${practiceSelection.name === name ? 'on' : ''}" data-practice-choice="${name}" aria-pressed="${practiceSelection.name === name}"><span>${name}</span></button>`).join('')}</div>
    <div class="practice-combination"><span class="practice-selected">${practiceSelection.name}</span><span class="practice-connector" aria-hidden="true"></span><button class="practice-blitz ${practiceSelection.blitz ? 'on' : ''}" data-practice-blitz aria-pressed="${practiceSelection.blitz}">Blitz</button></div>
    <button class="btn gold practice-start" data-practice-start>Start ${practiceSelection.name}${practiceSelection.blitz ? ' + Blitz' : ''}</button>`;
}
function positionPracticePicker() {
  if (!practicePicker) return;
  const a = practiceTrigger.getBoundingClientRect(), p = practicePicker.getBoundingClientRect(), narrow = innerWidth < 760;
  practicePicker.style.left = Math.max(12, Math.min(narrow ? (innerWidth - p.width) / 2 : a.right + 16, innerWidth - p.width - 12)) + 'px';
  practicePicker.style.top = Math.max(12, Math.min(narrow ? a.top - p.height - 10 : a.top - 12, innerHeight - p.height - 12)) + 'px';
}
function hidePracticeModes() { clearTimeout(practiceCloseTimer); practicePicker?.remove(); practicePicker = null; practiceDisclosure?.setAttribute('aria-expanded', 'false'); }
function showPracticeModes() {
  if (root.classList.contains('ingame') || (window.__play && window.__play.state() !== 'idle')) return;
  if (!practicePicker) {
    practicePicker = document.createElement('section'); practicePicker.id = 'practice-picker'; practicePicker.className = 'practice-picker glass';
    practicePicker.setAttribute('role', 'dialog'); practicePicker.setAttribute('aria-label', 'Practice modes'); practicePicker.innerHTML = practicePickerHTML();
    document.body.appendChild(practicePicker);
    practicePicker.addEventListener('click', e => {
      e.stopPropagation();
      const ch = e.target.closest('[data-practice-choice]');
      if (ch) { practiceSelection.name = ch.dataset.practiceChoice; practicePicker.innerHTML = practicePickerHTML(); }
      else if (e.target.closest('[data-practice-blitz]')) { practiceSelection.blitz = !practiceSelection.blitz; practicePicker.innerHTML = practicePickerHTML(); }
      else if (e.target.closest('[data-practice-start]')) { const P = window.__play; hidePracticeModes(); if (P && P.state() === 'idle') P.practice(practiceSelection.name, { blitz: practiceSelection.blitz }); }
      else if (e.target.closest('[data-practice-dismiss]')) hidePracticeModes();
    });
  }
  practiceDisclosure?.setAttribute('aria-expanded', 'true'); positionPracticePicker();
}
practiceDisclosure?.addEventListener('click', e => { e.stopPropagation(); if (practicePicker) hidePracticeModes(); else showPracticeModes(); });
document.addEventListener('click', e => { if (!e.target.closest('#practice-picker') && !e.target.closest('[data-practice-disclosure]')) hidePracticeModes(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && practicePicker) { e.preventDefault(); hidePracticeModes(); } });
addEventListener('resize', positionPracticePicker);
window.__menu.showPracticeModes = showPracticeModes;
Object.defineProperty(window.__menu, 'practiceModes', { get: () => window.__play?.modes || ['Free run'] });

// ---------- Start: ask the lobby who you are ----------
S.on('signed-out', () => { window.__game?.wear?.('none', 'none', 'nova', 'none', 'none'); closePanel(); refreshMeUI(); drawBell(); });
S.on('signed-in', () => { refreshMeUI(); loadShopNames(); });
refreshMeUI(); drawBell();
// what the account wears goes to the build (game.js), after every inventory answer and character change
function wearNow() { const G = window.__game; if (!G || !G.wear || !S.inv) return; const w = wornOf(S.inv); G.wear(w.back, w.aura, myCharacter(), on('headSlot') ? w.head : 'none', w.trail); }   // R69: + the trail, its own slot
S.on('inv', wearNow);
window.rsGameReady = () => { wearNow(); window.rsBuildReady?.(); };   // game.js calls it once the build is ready
startSession();
