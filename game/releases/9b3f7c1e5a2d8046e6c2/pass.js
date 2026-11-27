// MENU COPY (R16, 17 Nov) of pass/screens/pass.js. Changes, all marked R16: no pass on the lobby (404 or 503) or not loaded
// yet = the menu's own "Soon" card exactly as before; the look editor shows only the first version's parts (name colour,
// name style, banner, title); banner and title helpers for the profile cards; a LOCAL PREVIEW button (only on
// 127.0.0.1 / localhost AND only when this PC's dev-server answers /__local/info) that gives the signed-in test account one
// month through the pass's own owner grant inside the dev server's in-memory world. A real lobby has no such route (404).
// The RS Pass screen for the Storm menu (R8). Stand-alone: it gets the menu's `api` (api.js: api.call) and `window.__menu`
// when installed, and draws into the menu's panel like store.js does (PANELS.pass). Every number and every "owned" comes
// from the lobby (GET /api/pass); the page never decides what anyone has. Nothing random. Look: menu.css / fable.css /
// store.css classes plus pass.css (prefix rp-).
//   installPass(window.__menu, api)                  in the menu (INTEGRATE.md)
//   createPassScreen({ call, providers, go, redraw })  the parts, for the test page
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (c) => '$' + (c / 100).toFixed(2);
const day = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const uuid = () => (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16));
const X = '<button class="x" data-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
// R16 (owner: "the rs pass ui looks a bit weird"): a reward shows its real picture where one exists (the menu's one picture
// rule, menu.js itemArt: the runner wearing it, the item's shop picture, a cape texture), a name colour as its colour, the
// RS Pass Elite badge as the RS Pass badge; every other reward as a neutral tile of its kind, tinted by its track. Which
// rewards have no art is listed in INTEGRATED.md (a content gap, not hidden).
const ELITE_ART = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 6.5A1.5 1.5 0 0 1 3.5 5h13A1.5 1.5 0 0 1 18 6.5V8a2 2 0 0 0 0 4v1.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 13.5V12a2 2 0 0 0 0-4Z" fill="#f3b33f"/><path d="M6.4 12.6V7.4h1.9c1 0 1.6.5 1.6 1.4 0 .7-.4 1.1-1 1.3l1.2 2.5H9l-1-2.3h-.5v2.3Zm1.1-3.1h.7c.4 0 .6-.2.6-.6s-.2-.6-.6-.6h-.7ZM12.6 12.7c-.8 0-1.4-.3-1.8-.8l.6-.7c.3.4.7.6 1.2.6.4 0 .6-.2.6-.4 0-.3-.2-.4-.8-.6-.8-.2-1.4-.6-1.4-1.4 0-.8.7-1.4 1.6-1.4.7 0 1.2.2 1.6.6l-.6.7c-.3-.3-.6-.4-1-.4-.3 0-.5.2-.5.4s.2.4.8.5c.9.3 1.4.6 1.4 1.4 0 .9-.7 1.5-1.7 1.5Z" fill="#2a1a00"/></svg>';
// R28, 18 Nov after the release: Lane Echo / Step Ripple read "trail", not "aura" (display only)
const isTrail = r => r.id === 'lane-echo' || r.id === 'step-ripple', trailText = r => isTrail(r) ? String(r.name).replace(/\baura\b/gi, m => m[0] === 'A' ? 'Trail' : 'trail') : r.name;
const KIND_WORD = { color: 'Name colour', badge: 'Badge', emote: 'Emote', hat: 'Hat', aura: 'Aura', cape: 'Cape' };
export function rewardArt(r) {
  const M = globalThis.window && window.__menu;
  if (r.kind === 'color') return { art: `<span class="rp-swatch" style="background:${esc(COLORS[r.id] || '#f3b33f')}"></span>`, real: true };
  if (r.id === 'pass-elite') return { art: `<span class="rp-pic">${ELITE_ART}</span>`, real: true };
  if (M && M.hasItemArt && M.hasItemArt(r.id)) return { art: `<span class="rp-pic">${M.itemArt(r.id, r.kind)}</span>`, real: true };
  return { art: `<span class="rp-pic">${M && M.neutralArt ? M.neutralArt(r.kind) : ''}</span>`, real: false };
}
function tile(r, lane, step, can, prevTrack, locked) {
  const state = r.claimed ? '<span class="rp-done">Claimed</span>' : can ? `<button class="btn sm gold" data-pass-claim="${lane}:${step}${prevTrack ? ':' + esc(prevTrack) : ''}">Claim</button>` : locked ? '<span class="rp-lock">Pass only</span>' : '<span class="rp-lock" aria-hidden="true"></span>';   // R16: the step number is already on top
  return `<div class="rp-tile ${lane}${r.claimed ? ' claimed' : ''}${can ? ' ready' : ''}${r.reached ? '' : ' far'}" title="${esc(trailText(r))}"><span class="rp-n">Step ${step}</span>${rewardArt(r).art}<b>${esc(trailText(r))}</b><small>${esc(isTrail(r) ? 'Trail' : KIND_WORD[r.kind] || r.kind)}</small>${state}</div>`;
}
const COIN_NAMES = { SOL: 'Solana', ETH: 'Ethereum', BTC: 'Bitcoin' };
const COLORS = { 'color-gold': '#f3b33f', 'color-sky': '#2a9df4', 'color-mint': '#22b07d', 'color-coral': '#ff6f61', 'color-violet': '#8a5cf6', 'color-ice': '#5cc8f0', 'color-lava': '#ff4d1a', 'color-rose': '#ff5fa2' };

export function createPassScreen({ call, providers = async () => ({}), go = (u) => location.assign(u), redraw = () => {}, soon = null, localCall = null }) {
  const S = { local: false, v: null, off: false, error: '', note: '', busy: false, confirmCancel: false, pay: null, prov: {}, requestId: uuid() };
  async function load() {
    try { S.v = await call('GET', '/api/pass', undefined, { quiet: true }); S.off = false; S.error = ''; }
    catch (e) { if (e.status === 503 || e.status === 404) { S.off = true; S.v = null; } else S.error = e.message; }   // R16: no pass route on this lobby = off too
    try { S.prov = await providers() || {}; } catch { S.prov = {}; }
    redraw();
  }
  function track(t, prev, active) {
    const n = t.steps.length, locked = !active;
    const free = t.steps.map((s) => tile(s.free, 'free', s.step, s.free.reached && !s.free.claimed, prev, false)).join('');
    const pass = t.steps.map((s) => tile(s.pass, 'pass', s.step, s.pass.reached && !s.pass.claimed && active, prev, locked && !s.pass.claimed)).join('');
    return `<div class="rp-trackwrap" data-at="start"><button type="button" class="rp-arrow l" data-rp-scroll="-1" aria-label="Earlier steps"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
      <div class="rp-scroll" tabindex="0" aria-label="${esc(t.name)} rewards"><div class="rp-rows" style="--n:${n}">
        <div class="rp-rh"><span><b>Free</b> <small>everyone</small></span></div>${free}
        <div class="rp-rh pass${locked ? ' locked' : ''}"><span><b>RS Pass</b> <small>${locked ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg> Locked: these unlock while the RS Pass is active' : 'active'}</small></span></div>${pass}
      </div></div><button type="button" class="rp-arrow r" data-rp-scroll="1" aria-label="Later steps"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>`;
  }
  // the ways to pay the lobby reports (GET /api/pass `methods`): card = monthly subscription (Apple Pay / Google Pay inside
  // Stripe's checkout); PayPal and each crypto coin = one month, no renewal
  function buy(v, label) {
    const m = v.methods || {}, coins = m.crypto || [];
    if (!v.canBuyMonth && v.active) return `<span class="rp-q">Paid ${v.maxAheadMonths} months ahead: the most you can.</span>`;
    return `${label ? `<span class="rp-q">${esc(label)}</span>` : ''}${m.paypal ? '<a class="btn sm" href="/shop-checkout.html?pass=month">One month · PayPal</a>' : ''}${coins.map((c) => `<button class="btn sm" data-pass="month-crypto:${esc(c)}">One month · ${esc(COIN_NAMES[c] || c)}</button>`).join('')}`;
  }
  function status(v) {
    const sub = v.subscription, m = v.methods || {};
    if (v.active) {
      const renewNow = !v.renews && v.renewFrom && v.now >= v.renewFrom;
      // R16: one compact line while active (the tracks come right after it)
      return `<div class="card rp-status on compact"><div><b>Active until ${day(v.activeUntil)} · ${v.renews ? 'renews' : 'runs out'}</b>
        <small>${sub && v.renews && sub.status === 'past_due' ? 'Payment failed: Stripe tries again. Update your card in the Stripe email. · ' : ''}${v.discountPct}% off in the Shop</small></div>
      ${sub && !sub.cancelAtPeriodEnd && v.renews ? (S.confirmCancel ? `<div class="rp-acts"><span class="rp-q">You keep it until ${day(v.activeUntil)}.</span><button class="btn sm" data-pass="cancel-yes"${S.busy ? ' disabled' : ''}>Cancel renewal</button><button class="btn sm gold" data-pass="cancel-no">Keep</button></div>` : '<div class="rp-acts"><button class="btn sm" data-pass="cancel">Cancel renewal</button></div>') : ''}
      ${sub && sub.cancelAtPeriodEnd ? '<div class="rp-acts"><button class="btn sm gold" data-pass="resume">Turn renewal back on</button></div>' : ''}
      ${renewNow ? `<div class="rp-acts">${m.card && !sub ? `<button class="btn sm gold" data-pass="subscribe">Renew every month · card</button>` : ''}${buy(v, 'Renew:')}</div>` : ''}</div>`;
    }
    return `<div class="card rp-status"><div><span class="lbl-s">RS Pass · ${money(v.priceCents)} a month</span><b>The pass track, the RS Pass badge and your look, ${v.discountPct}% off in the Shop</b>
        <small>Items you claim are yours to keep. Nothing random.</small></div>
      <div class="rp-acts">${m.card ? `<button class="btn gold" data-pass="subscribe"${S.busy ? ' disabled' : ''}>${S.busy ? 'Opening checkout…' : 'Every month · Card, Apple Pay, Google Pay'}</button>` : ''}${buy(v)}
        ${!m.card && !m.paypal && !(m.crypto || []).length ? '<span class="rp-q">Checkout is not open yet.</span>' : ''}</div></div>`;
  }
  // the look others see while the pass is active: every choice from the lobby's fixed lists (never free text)
  const LOOK_NAMES = { nameStyle: 'Name style', banner: 'Banner', title: 'Title', bubble: 'Chat bubble', frame: 'Lobby frame', emote: 'Emote wheel slot' };
  function lookEditor(v) {
    const o = v.lookOptions, l = v.look; if (!o || !l) return '';
    const label = (k, x) => k === 'title' ? (x.name || 'None') : String(x).replace(/^emote-/, '').replace(/-/g, ' ');
    const row = (k) => `<div class="rp-look-row"><span class="lbl-s">${LOOK_NAMES[k]}</span><div>${o[k].map((x) => { const id = typeof x === 'string' ? x : x.id; return `<button class="btn sm${l[k] === id ? ' on' : ''}" data-pass-look="${k}:${esc(id)}">${esc(label(k, x))}</button>`; }).join('')}</div></div>`;
    const colours = v.colors.length ? `<div class="rp-look-row"><span class="lbl-s">Name colour</span><div class="rp-colors">${v.colors.map((c) => `<button class="rp-c${v.nameColor === c.id ? ' on' : ''}" style="background:${esc(c.hex)}" data-pass-color="${esc(c.id)}" aria-label="${esc(c.id.replace('color-', ''))}"></button>`).join('')}<button class="btn sm${v.nameColor ? '' : ' on'}" data-pass-color="none">None</button></div></div>` : '';
    // R16: the first version shows name colour, name style, banner and title; chat bubble, frame and emote slot come later
    return `<div class="rp-look"><div class="rp-look-head"><span class="lbl-s">Your look${v.active ? ' · other players see it' : ' · shows while the RS Pass is active'}</span></div>
      ${previewCard(v)}${colours}${['nameStyle', 'banner', 'title'].filter((k) => Array.isArray(o[k])).map(row).join('')}</div>`;
  }
  // the player's own name card as others would see it, redrawn on every choice (and shown while a choice is hovered)
  function previewCard(v, over = {}) {
    const l = { ...v.look, ...over }, colour = over.color !== undefined ? over.color : v.nameColor;
    const hex = colour && colour !== 'none' ? (v.colors.find((c) => c.id === colour)?.hex || COLORS[colour]) : null;
    const name = esc(globalThis.window?.__menu?.ME?.name || 'You');
    const titles = (v.lookOptions?.title || []).map((x) => typeof x === 'string' ? { id: x, name: x } : x), t = titles.find((x) => x.id === l.title);
    const ns = ['gradient', 'outline', 'glow'].includes(l.nameStyle) ? ' rp-ns-' + l.nameStyle : '';
    const banner = ['dawn', 'tide', 'grid', 'storm'].includes(l.banner) ? ' rp-banner rp-banner-' + l.banner : '';
    return `<div class="rp-preview card${banner}" data-rp-preview><span class="lbl-s">Preview</span><span class="player-name"><span class="player-label${ns}"${hex ? ` style="color:${esc(hex)};--rp-name:${esc(hex)}"` : ''}>${name}</span><span class="name-badges">${passBadge({ isPass: true })}</span></span>${t && t.id !== 'none' ? `<span class="rp-title">${esc(t.name)}</span>` : ''}</div>`;
  }
  function payBox() {
    const c = S.pay; if (!c) return '';
    return `<div class="card rp-pay"><b>One month with ${esc(COIN_NAMES[c.currency] || c.currency || 'crypto')}</b>${c.cryptoAmount ? `<p>Send exactly <strong>${esc(c.cryptoAmount)} ${esc(c.currency || '')}</strong> to</p><code>${esc(c.recipient)}</code>
      <div class="rp-acts"><a class="btn sm" href="${esc(c.paymentUri)}">Open wallet</a><button class="btn sm gold" data-pass="check"${S.busy ? ' disabled' : ''}>Check payment</button><button class="btn sm" data-pass="pay-close">Close</button></div>
      <small>The exact amount identifies your order. Quote valid for 60 minutes.</small>` : '<small>Getting a quote…</small>'}</div>`;
  }
  function html() {
    const head = '<div class="ph"><h2>RS Pass</h2>' + X + '</div>';
    if (S.off && soon) return soon();   // R16: exactly the menu's own Soon card
    if (S.off) return head + '<div class="card st rp-soon"><b>Soon</b></div>';
    const v = S.v; if (!v) return head + (S.error ? `<p class="rs-shop-status" role="alert">${esc(S.error)}</p>` : '<div class="card st rp-soon"><span class="lbl-s">Loading…</span></div>');
    const t = v.track, step = Math.min(t.steps.length, Math.floor(t.xp / v.stepXp)), pstep = Math.min(t.steps.length, Math.floor(t.passXp / v.stepXp));
    const next = step < t.steps.length ? (step + 1) * v.stepXp - t.xp : 0, pct = Math.min(100, (t.xp % v.stepXp) / v.stepXp * 100);
    const r = v.rules;
    const local = S.local ? `<div class="rp-local"><button class="btn sm" data-pass="local-month"${S.busy ? ' disabled' : ''}>Local preview: give this test account one month</button><small>This PC only: no payment exists here; it uses the pass's owner grant in the local test world. reversesurfers.local has no such button.</small></div>` : '';
    return head + `${S.note ? `<p class="rs-shop-status" role="status">${esc(S.note)}</p>` : ''}${S.error ? `<p class="rs-shop-status rp-err" role="alert">${esc(S.error)}</p>` : ''}
      ${status(v)}${payBox()}
      <div class="rp-progress"><div class="rp-p-top"><b>Step ${step}</b> <span>of ${t.steps.length}</span> <span class="lbl-s">${esc(t.name)}${t.seasonEndsAt ? ' · ends ' + day(t.seasonEndsAt) : ''}</span></div>
        <div class="rp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct.toFixed(1)}%"></i></div>
        <small>${step < t.steps.length ? next + ' XP to step ' + (step + 1) : 'Track complete'} · ${t.xp.toLocaleString()} XP${v.active ? '' : ' · the RS Pass row moves while the pass is active'}</small></div>
      ${track(t, null, v.active)}
      ${lookEditor(v)}
      ${v.previous ? `<div class="rp-prev"><span class="lbl-s">${esc(v.previous.name)} · claim what you reached until ${day(v.previous.claimUntil)}</span>${track(v.previous, v.previous.id, v.active)}</div>` : ''}
      <p class="rp-rules">Ranked series: ${r.played} XP played, +${r.win} won, +${r.firstWin} first win of the day. Counts when both players run ${r.minMeters} m, up to ${r.perOpponentPerDay} series a day against the same player and ${r.perDay} a day. Friendlies and forfeits give nothing.</p>
      ${local}`;
  }
  async function act(fn) { S.error = ''; S.busy = true; redraw(); try { await fn(); } catch (e) { S.error = e.message; } finally { S.busy = false; redraw(); } }
  async function handle(e) {
    const c = e.target.closest('[data-pass-claim]'), col = e.target.closest('[data-pass-color]'), lk = e.target.closest('[data-pass-look]'), a = e.target.closest('[data-pass]')?.dataset.pass;
    if (!c && !col && !lk && !a) return false;
    e.preventDefault?.();
    if (c) { const [lane, step, tr] = c.dataset.passClaim.split(':'); await act(async () => { const r = await call('POST', '/api/pass/claim', tr ? { lane, step: +step, track: tr } : { lane, step: +step }); S.v = r; S.note = 'Claimed: ' + r.claimed.name + '.'; }); }
    else if (lk) { const [k, ...rest] = lk.dataset.passLook.split(':'); await act(async () => { S.v = await call('POST', '/api/pass/style', { [k]: rest.join(':') }); S.note = ''; }); }
    else if (col) await act(async () => { S.v = await call('POST', '/api/pass/style', { color: col.dataset.passColor }); S.note = ''; });
    else if (a === 'subscribe') await act(async () => { const r = await call('POST', '/api/pass/subscribe', { requestId: S.requestId }); const u = new URL(r.url); if (u.origin !== 'https://checkout.stripe.com') throw new Error('Invalid checkout address.'); go(u.href); });
    else if (a === 'cancel') { S.confirmCancel = true; redraw(); }
    else if (a === 'cancel-no') { S.confirmCancel = false; redraw(); }
    else if (a === 'cancel-yes' || a === 'resume') await act(async () => { const r = await call('POST', a === 'resume' ? '/api/pass/resume' : '/api/pass/cancel', {}); S.confirmCancel = false; S.note = r.note; poll(5); });
    else if (a?.startsWith('month-crypto')) { const coin = a.split(':')[1] || 'SOL'; await act(async () => { S.pay = { currency: coin }; redraw(); S.pay = await call('POST', '/api/pass/month', { provider: 'crypto', coin, requestId: uuid() }); }); }
    else if (a === 'check') await act(async () => { const r = await call('POST', '/api/shop/orders/' + encodeURIComponent(S.pay.id) + '/check', {}); S.note = r.status === 'paid' ? 'Payment confirmed. Your pass is on.' : r.status === 'confirming' ? 'Payment seen. Waiting for confirmation…' : 'Not received yet. It can take a minute after you send it.'; if (r.status === 'paid') { S.pay = null; await load(); } });
    else if (a === 'pay-close') { S.pay = null; redraw(); }
    else if (a === 'local-month' && S.local && localCall) await act(async () => { await localCall(); S.note = 'Local preview: one month given to this test account.'; await load(); });   // R16
    return true;
  }
  // after Stripe's checkout or a cancel: the lobby changes only when Stripe's event arrives, so look again a few times
  function poll(n, want) { let k = 0; const tick = async () => { await load(); if ((want && want(S.v)) || ++k >= n) return; setTimeout(tick, 2000); }; setTimeout(tick, 2000); }
  function returned(search) {
    const q = new URLSearchParams(search);
    if (q.get('checkout') === 'cancelled') S.note = 'Checkout cancelled. No payment was made.';
    if (q.get('pass_sub')) { S.note = 'Confirming your pass…'; poll(15, (v) => { if (v?.active) { S.note = 'Your RS Pass is on.'; return true; } return false; }); }
  }
  return { S, load, html, handle, returned, preview: previewCard };
}

// On every player name (badges.js renderPlayerName): the lobby's `pass` field of a player card -> badge and colour.
export function passBadge(p) {
  return p && !p.anonymous && (p.isPass === true || p.pass?.badge === 'rs-pass') ? '<svg class="rp-name-badge" width="16" height="16" viewBox="0 0 20 20" role="img" aria-label="RS Pass" style="flex-shrink:0;vertical-align:middle"><title>RS Pass</title><path d="M2 6.5A1.5 1.5 0 0 1 3.5 5h13A1.5 1.5 0 0 1 18 6.5V8a2 2 0 0 0 0 4v1.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 13.5V12a2 2 0 0 0 0-4Z" fill="#f3b33f"/><path d="M6.4 12.6V7.4h1.9c1 0 1.6.5 1.6 1.4 0 .7-.4 1.1-1 1.3l1.2 2.5H9l-1-2.3h-.5v2.3Zm1.1-3.1h.7c.4 0 .6-.2.6-.6s-.2-.6-.6-.6h-.7ZM12.6 12.7c-.8 0-1.4-.3-1.8-.8l.6-.7c.3.4.7.6 1.2.6.4 0 .6-.2.6-.4 0-.3-.2-.4-.8-.6-.8-.2-1.4-.6-1.4-1.4 0-.8.7-1.4 1.6-1.4.7 0 1.2.2 1.6.6l-.6.7c-.3-.3-.6-.4-1-.4-.3 0-.5.2-.5.4s.2.4.8.5c.9.3 1.4.6 1.4 1.4 0 .9-.7 1.5-1.7 1.5Z" fill="#2a1a00"/></svg>' : '';
}
export function passNameStyle(p) { const c = p && !p.anonymous ? p.pass?.nameColor : null; return /^#[0-9a-f]{6}$/i.test(c || '') ? ' style="color:' + c + ';--rp-name:' + c + '"' : ''; }
// the name style as a class (pass.css): only the fixed list the lobby accepts
export function passNameClass(p) { const n = p && !p.anonymous ? p.pass?.nameStyle : null; return ['gradient', 'outline', 'glow'].includes(n) ? ' rp-ns-' + n : ''; }

export function installPass(M, api) {
  if (!M || !M.PANELS) return setTimeout(() => installPass(window.__menu, api), 50);
  const open = () => document.getElementById('panel')?.dataset.id === 'pass' && document.documentElement.classList.contains('panel-open');
  const soon = M.PANELS.pass;   // R16: the menu's own "Soon" card, shown until the lobby says the pass is on
  const LOCAL = ['127.0.0.1', 'localhost'].includes(location.hostname);
  const P = createPassScreen({
    call: (m, p, b, o) => api.call(m, p, b, o),
    redraw: () => { if (open()) M.openPanel('pass', true); },
    soon,
    // R16: local preview only (this PC's dev-server); a real site answers 404 and the button never shows
    localCall: LOCAL ? async () => { const r = await fetch('/__local/pass-month', { method: 'POST', credentials: 'same-origin' }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Local grant failed'); return r.json(); } : null,
  });
  if (LOCAL) fetch('/__local/info', { credentials: 'same-origin' }).then((r) => r.ok ? r.json() : null).then((j) => { if (j && j.localPreview === true && j.passGrant === true) { P.S.local = true; if (open()) M.openPanel('pass', true); } }).catch(() => {});
  let loadedAt = 0;   // reload when the panel opens again after 10 s (a claim or a payment elsewhere)
  M.PANELS.pass = () => { if (Date.now() - loadedAt > 1e4) { loadedAt = Date.now(); P.load(); } return P.S.v || P.S.error ? P.html() : soon(); };
  document.addEventListener('click', (e) => { if (open()) P.handle(e); });
  // R16: the track: arrows scroll it by a view, the fades follow where it is; hovering a look choice previews it
  const edges = (sc) => { const w = sc.closest('.rp-trackwrap'); if (!w) return; const atS = sc.scrollLeft < 4, atE = sc.scrollLeft + sc.clientWidth > sc.scrollWidth - 4; w.dataset.at = atS && atE ? 'both' : atS ? 'start' : atE ? 'end' : 'mid'; };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-rp-scroll]'); if (!b) return; const sc = b.closest('.rp-trackwrap')?.querySelector('.rp-scroll'); if (sc) sc.scrollBy({ left: Number(b.dataset.rpScroll) * sc.clientWidth * 0.8, behavior: 'smooth' }); });
  document.addEventListener('scroll', (e) => { if (e.target.classList?.contains('rp-scroll')) edges(e.target); }, true);
  new MutationObserver(() => { if (open()) document.querySelectorAll('#panel .rp-scroll').forEach(edges); }).observe(document.getElementById('panel') || document.body, { childList: true, subtree: true });
  const hover = (e, on) => { if (!open() || !P.S.v) return; const lk = e.target.closest?.('[data-pass-look]'), col = e.target.closest?.('[data-pass-color]'); if (!lk && !col) return; const box = document.querySelector('#panel [data-rp-preview]'); if (!box) return;
    const over = !on ? {} : lk ? { [lk.dataset.passLook.split(':')[0]]: lk.dataset.passLook.split(':').slice(1).join(':') } : { color: col.dataset.passColor };
    const t = document.createElement('template'); t.innerHTML = P.preview(P.S.v, over); box.replaceWith(t.content.firstChild); };
  document.addEventListener('mouseover', (e) => hover(e, true)); document.addEventListener('mouseout', (e) => hover(e, false));
  P.returned(location.search);
  if (new URLSearchParams(location.search).get('view') === 'pass') M.openPanel('pass');
  return P;
}

// R16: banner and title on the profile cards (first version). Only fixed ids; the text is a fixed map, never from the lobby.
const BANNERS = ['dawn', 'tide', 'grid', 'storm'];
const TITLES = { 'pass-holder': 'Pass Holder', 'lane-runner': 'Lane Runner', collector: 'Collector', elite: 'RS Pass Elite' };
export function passBannerClass(p) { const b = p && !p.anonymous && p.isPass !== false ? p.pass?.banner : null; return BANNERS.includes(b) ? ' rp-banner rp-banner-' + b : ''; }
export function passTitle(p) { const t = p && !p.anonymous && p.isPass !== false ? p.pass?.title : null; return TITLES[t] ? '<span class="rp-title">' + TITLES[t] + '</span>' : ''; }
