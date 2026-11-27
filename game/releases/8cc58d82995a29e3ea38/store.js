// The Shop and the Support (donate) page, copied from reversesurfers.local: the Shop page and its PayChoice
// (assets/shop-v1/rs-shop-*.mjs) and the Support page (assets/game-anticheat-*.js, SupportPage / CryptoPayment).
// Existing server payment contracts are retained; checkout needs the deployed backend and its configured keys.
//   Shop     Card · Apple Pay · Google Pay (Stripe), PayPal (/shop-checkout.html), Crypto (Solana). An item you own can be
//            bought again: "Owned ×N", "another for $X" (the server allows copies).
//   Support  $3 minimum ($3 / $5 / $10 / Custom). PayPal & cards (/support-checkout.html), Crypto (SOL).
// Every call goes through api.js (the release and shop headers, one place for errors). What you own comes from the
// lobby (/api/shop/inventory, session.js), never from this browser.
// The capes show on the runner, taken from the game (art/looks, made by tools/looks).
import { checkoutAmount, donationDollars } from './donation-amount.js';
import { api } from './api.js';
import { S as session, refreshInv } from './session.js';
import { timeLeft } from './countdown.js';
import { topDonor } from './badges.js';   // R16: number 1 on the supporter list: the gold diamond
// R16: the Support page's "Top supporters" table shows rank, name and the donated amount exactly as menu-game did (owner's
// decision, 17 Nov night); row 1 has the gold diamond. No amount anywhere else (the badge itself never carries one).
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const money = c => '$' + (c / 100).toFixed(2);
const uuid = () => (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'r' + Date.now() + Math.random().toString(16).slice(2);
const X = '<button class="x" data-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
const head = t => `<div class="ph"><h2>${t}</h2>${X}</div>`;

// ---------------------------------------------------------------- the lobby's shop list and what you own
// (the new Storm capes are not in the lobby's list yet: FRONT.md, "lobby changes")
let config = null, configAt = 0, status = '';
let clockOffset = 0;   // the lobby's clock minus ours, from the shop answer's `now`
const LOAD_FAIL = 'The shop could not load. Please try again shortly.';
const loadConfig = async () => {
  // R71: a loaded list clears only its own error, never a checkout message ("Payment confirmed" set while the list was loading)
  try { config = await api.shopConfig(); configAt = Date.now(); clockOffset = Number.isFinite(config.now) ? config.now - Date.now() : 0; if (status === LOAD_FAIL) status = ''; }
  catch { config = { items: [] }; status = LOAD_FAIL; }
  if (session.signedIn && !session.inv) await refreshInv();
};
// R71: an open Shop is drawn again when what you own changes (after a purchase: "Owned") and when the checkout check ends
const reShop = () => { if ($('#panel')?.dataset.id === 'shop' && document.documentElement.classList.contains('panel-open')) window.__menu?.openPanel('shop', true); };
session.on('inv', reShop);
// R28, 18 Nov after the release: the lobby still names Lane Echo / Step Ripple "... aura"; the menu shows "trail" (display only, ids and slot unchanged)
const TRAIL_IDS = new Set(['lane-echo', 'step-ripple']);
const items = () => (config?.items || []).map(it => TRAIL_IDS.has(it.grants?.[0]) ? { ...it, name: String(it.name).replace(/\baura\b/gi, m => m[0] === 'A' ? 'Trail' : 'trail') } : it);
const AURA_IDS = new Set(['bat-black', 'sakura', 'lane-echo', 'step-ripple', 'astral']);   // astral-c: + astral (the aura slot: the Shop's "Wear it" sends slot aura)
const HEAD_IDS = new Set(['storm-crown', 'signal-helmet', 'coin-halo', 'rail-spike-crown', 'headless', 'headless-holly']);   // the head slot (release 1); R71: + R69's two headless hat-slot items (build 12 sells Headless)
const slotOf = g => AURA_IDS.has(g) ? 'aura' : HEAD_IDS.has(g) ? 'head' : 'back';
// what you own: copies per item from the lobby (one per paid order or grant); a bundle counts its fewest copies
const copies = it => session.inv ? Math.max(0, Math.min(...it.grants.map(g => session.inv.copies?.[g] ?? (session.inv.owned?.includes(g) ? 1 : 0)))) : 0;
const owns = it => copies(it) > 0;
const copiesLabel = it => copies(it) > 1 ? ' ×' + copies(it) : '';
// R71: wearing an item = each of its items in its own slot: a bundle of a hat and a cape (Headless + Magma Core) is worn
// whole; of two items for one slot (Cape + Eclipse Wings) the first, as before. A trail is read from the lobby's own trail
// slot when it has one (R69's r69wear: inv.trail).
const wearList = it => { const seen = new Set(); return (it.grants || []).filter(g => !seen.has(slotOf(g)) && seen.add(slotOf(g))); };
const wornAs = g => { const v = session.inv; return TRAIL_IDS.has(g) && 'trail' in v ? v.trail : ({ aura: v.aura, head: v.head, back: v.equipped })[slotOf(g)]; };
const wearing = it => !!session.inv && wearList(it).every(g => wornAs(g) === g);
// the art: the runner wearing it, taken from the game (art/looks). The animated versions (tools/looks/make_anim.py) wait
// for a calm lobby idle: the old warm-up idle bends and jogs, so the frames never show the runner standing.
// R16: one picture rule (menu.js itemArt): the runner wearing it, else the item's shop picture, else the cape texture, else a
// neutral tile of its kind; a picture that fails turns neutral (no broken image icon)
// R71 (owner, 21 Nov: the Headless + Magma Core bundle): a bundle's full price = its items' own prices on sale now, shown
// struck through after its price, as the live Shop did (rs-shop-*.mjs full(); store.css .rs-tile-price s / .rs-modal-price s)
const fullCents = it => (it.grants || []).length > 1 ? items().filter(x => x.grants?.length === 1 && it.grants.includes(x.grants[0])).reduce((a, x) => a + x.cents, 0) : 0;
const priceHTML = it => money(it.cents) + (fullCents(it) > it.cents ? `<s>${money(fullCents(it))}</s>` : '');
// R71: a bundle of a headless hat and a cape: the headless runner wearing that cape (R69's art/headless/looks, the Locker's
// own picture), else the runner wearing the cape, else the neutral tile. Every other item: as before.
const HEADLESS = new Set(['headless', 'headless-holly']);
const bundleLook = it => { const h = it?.grants?.find(g => HEADLESS.has(g)), b = it?.grants?.find(g => slotOf(g) === 'back'); if (!h || !b || it.grants.length !== 2 || !/^[a-z0-9-]+$/.test(b)) return ''; const ch = window.__menu.myCharacter();
  return `<img class="look" data-src="art/headless/looks/${ch}/${b}__none.webp" alt="" decoding="async" onerror="if(this.dataset.f){window.__menu&&window.__menu.artFail(this,'item')}else{this.dataset.f=1;this.src='art/looks/${ch}/${b}__none.webp'}">`; };
// astral-c (owner, 25 Nov: the Starfall + Astral bundle): a bundle of a cape and an aura: the runner wearing both (the Locker's own
// picture art/looks for the tile, art/looks-full for the item window), else the runner wearing the cape. Every other item: as before.
const bundleAuraLook = (it, full) => { const b = it?.grants?.find(g => slotOf(g) === 'back' && !HEADLESS.has(g)), a = it?.grants?.find(g => slotOf(g) === 'aura'); if (!b || !a || it.grants.length !== 2 || !/^[a-z0-9-]+$/.test(b) || !/^[a-z0-9-]+$/.test(a)) return ''; const ch = window.__menu.myCharacter(), dir = full ? 'looks-full' : 'looks';
  return `<img class="look" data-src="art/${dir}/${ch}/${b}__${a}.webp" alt="" decoding="async" onerror="if(this.dataset.f){window.__menu&&window.__menu.artFail(this,'item')}else{this.dataset.f=1;this.src='art/${dir}/${ch}/${b}__none.webp'}">`; };
const art = (id, cls) => { const it = items().find(x => x.id === id), g = it ? it.grants[0] : id; return `<div class="${cls} rs-look">${bundleAuraLook(it, cls === 'rs-modal-art') || bundleLook(it) || window.__menu.itemArt(g, slotOf(g) === 'head' ? 'hat' : TRAIL_IDS.has(g) ? 'trail' : slotOf(g) === 'aura' ? 'aura' : 'cape', { full: cls === 'rs-modal-art' })}</div>`; };
// the live countdown: every [data-until] on the page, once a second, from the lobby's end time
const ends = it => it.until ? `<span class="rs-tile-ends" data-until="${Number(it.until)}">${timeLeft(it.until, Date.now() + clockOffset) ? 'Ends in ' + timeLeft(it.until, Date.now() + clockOffset) : 'Ended'}</span>` : '';
setInterval(() => {
  const now = Date.now() + clockOffset;
  let expiredTile = false;
  for (const el of document.querySelectorAll('[data-until]')) {
    const t = timeLeft(el.dataset.until, now);
    el.textContent = t ? 'Ends in ' + t : 'Ended';
    if (Number(el.dataset.until) <= now && el.closest('[data-item]')) expiredTile = true;
  }
  if (expiredTile) reShop();
}, 1000);

function shopHTML() {
  const now = Date.now() + clockOffset;
  const onSale = items().filter(it => !it.until || it.until > now);
  const empty = config && !config.catalogChanged && !onSale.length && status !== LOAD_FAIL;
  return head('Shop') + `<div class="tabs" style="margin-bottom:18px"><button class="on">Shop</button><button class="soon" disabled title="Coming soon">Market<em>Soon</em></button></div>
    ${status ? `<p class="rs-shop-status" role="status">${esc(status)}</p>` : ''}
    <div class="rs-grid stag">${empty ? '<div class="rs-tile-art rs-tile-name rs-drop-note" role="status">New drop this weekend</div>' : onSale.map(p => `<button class="rs-tile" data-item="${esc(p.id)}">${art(p.id, 'rs-tile-art')}<span class="rs-tile-name">${esc(p.name)}</span>${ends(p)}${owns(p) ? `<span class="rs-tile-price owned">Owned${copiesLabel(p)}</span>` : `<span class="rs-tile-price">${priceHTML(p)}</span>`}</button>`).join('')}</div>`;
}

// ---------------------------------------------------------------- the item window (rs-shop L248-L256) + PayChoice (L173-L193)
let open = null, trigger = null, pay = null;
function modal(it) {
  open = it; pay = { step: 'choose', busy: false, crypto: null, note: '', copied: false, error: '', requestId: uuid() };
  $('#rs-modal')?.remove();
  const b = document.createElement('div'); b.id = 'rs-modal'; b.className = 'rs-modal-backdrop'; document.body.appendChild(b);
  drawModal(); b.querySelector('button,a')?.focus();
  window.__game?.tryOn?.(it.grants?.[0]);   // the item on your real runner while its window is open (unity-menu.js)
}
function payHTML(it) {
  const c = config || {};
  if (pay.step === 'crypto') return `<div class="rs-pay rs-pay-crypto"><b>Pay with Solana</b>
    ${pay.crypto ? `<p class="rs-pay-amount">Send exactly <strong>${esc(pay.crypto.cryptoAmount)} SOL</strong></p>
      <div class="rs-pay-address"><code>${esc(pay.crypto.recipient)}</code><button type="button" class="text-button" data-pay="copy">${pay.copied ? 'Copied' : 'Copy'}</button></div>
      <div class="rs-pay-row"><a class="button light" href="${esc(pay.crypto.paymentUri)}">Open wallet</a><button type="button" class="button yellow" data-pay="check"${pay.busy ? ' disabled' : ''}>Check payment</button></div>
      <p class="rs-modal-note">Send the exact amount: it identifies your order. Quote valid for 60 minutes.</p>` : '<p class="rs-modal-note">Getting a quote…</p>'}
    ${pay.note ? `<p class="rs-modal-note" role="status">${esc(pay.note)}</p>` : ''}
    <button type="button" class="text-button" data-pay="other">Other payment methods</button></div>`;
  const any = c.stripe?.enabled || c.paypal?.enabled || c.crypto?.enabled;
  return `<div class="rs-pay">${c.stripe?.enabled ? `<button type="button" class="button yellow" data-pay="stripe"${pay.busy ? ' disabled' : ''}>${pay.busy ? 'Opening checkout…' : 'Card · Apple Pay · Google Pay'}</button>` : ''}
    ${c.paypal?.enabled ? `<a class="button light rs-pay-link" href="/shop-checkout.html?item=${encodeURIComponent(it.id)}">PayPal</a>` : ''}
    ${c.crypto?.enabled ? '<button type="button" class="button light" data-pay="sol">Crypto (Solana)</button>' : ''}
    ${any ? '' : '<p class="rs-modal-note">Checkout is not open yet.</p>'}</div>`;
}
function drawModal() {
  const b = $('#rs-modal'); if (!b || !open) return; const it = open, own = owns(it);
  b.innerHTML = `<section class="rs-modal" role="dialog" aria-modal="true" aria-label="${esc(it.name)}"><button class="rs-modal-close" aria-label="Close" data-pay="close">×</button>
    ${art(it.id, 'rs-modal-art')}
    <div class="rs-modal-side"><h2>${esc(it.name)}</h2>${ends(it)}
      ${own ? `<div class="rs-modal-price owned">Owned${copiesLabel(it)}<span style="opacity:.75;font-weight:500"> · another for ${money(it.cents)}</span></div>` : `<div class="rs-modal-price">${priceHTML(it)}</div>`}
      ${own ? `<div style="display:grid;gap:8px"><button class="button yellow" data-pay="wear"${wearing(it) ? ' disabled' : ''}>${wearing(it) ? 'Wearing' : 'Wear it'}</button>${payHTML(it)}</div>` : payHTML(it)}
      ${pay.error ? `<p class="rs-modal-note" role="alert">${esc(pay.error)}</p>` : ''}</div></section>`;
}
function closeModal() { open = null; $('#rs-modal')?.remove(); window.__game?.tryOn?.(null); requestAnimationFrame(() => trigger && trigger.focus && trigger.focus()); }
async function stripe() {
  pay.error = ''; pay.busy = true; drawModal();
  try { const o = await api.order(open.id, 'stripe', pay.requestId); const u = new URL(o.url); if (u.origin !== 'https://checkout.stripe.com') throw Error('Invalid checkout address.'); location.assign(u.href); }
  catch (e) { pay.error = e.message; pay.busy = false; drawModal(); }
}
async function sol() {
  pay.error = ''; pay.step = 'crypto'; drawModal();
  try { pay.crypto = await api.order(open.id, 'crypto', pay.requestId); }
  catch (e) { pay.error = e.message; pay.step = 'choose'; }
  drawModal();
}
async function check() {
  pay.error = ''; pay.busy = true; drawModal();
  try { const v = await api.checkOrder(pay.crypto.id); if (v.status === 'paid') { pay.note = 'Payment confirmed.'; refreshInv(); } else pay.note = v.status === 'confirming' ? 'Payment seen. Waiting for confirmation…' : 'Not received yet. It can take a minute after you send it.'; }
  catch (e) { pay.error = e.message; } finally { pay.busy = false; drawModal(); }
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-item]'); if (t) { trigger = t; const it = items().find(x => x.id === t.dataset.item); if (it) modal(it); return; }
  const b = $('#rs-modal'); if (!b) return;
  if (e.target === b) return closeModal();
  const a = e.target.closest('[data-pay]')?.dataset.pay; if (!a) return;
  if (a === 'close') closeModal();
  else if (a === 'wear') { wearList(open).reduce((p, g) => p.then(() => api.equip(g, slotOf(g))), Promise.resolve()).then(v => {   /* R71: a bundle: each item in its slot */ session.inv = v; session.emit('inv', v); drawModal(); window.__menu?.openPanel('shop', true); }).catch(x => { pay.error = x.message; drawModal(); }); }
  else if (a === 'stripe') stripe();
  else if (a === 'sol') sol();
  else if (a === 'check') check();
  else if (a === 'copy') { navigator.clipboard?.writeText(pay.crypto.recipient); pay.copied = true; drawModal(); }
  else if (a === 'other') { pay.step = 'choose'; pay.note = ''; drawModal(); }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && $('#rs-modal')) { e.preventDefault(); e.stopImmediatePropagation(); closeModal(); } }, true);
// back from Stripe: /?view=shop&shop_order=<id> is checked every 2 s, up to 15 times (rs-shop L214-L221)
(function returnFromCheckout() {
  const q = new URLSearchParams(location.search), id = q.get('shop_order');
  if (q.get('checkout') === 'cancelled') status = 'Checkout cancelled. No payment was made.';
  if (!id) return;
  let tries = 0; status = 'Confirming your payment…';
  const tick = async () => { try { const v = await api.checkOrder(id); if (v.status === 'paid') { status = 'Payment confirmed. Your item is in your Locker.'; refreshInv(); history.replaceState(null, '', '/?view=shop'); reShop(); return; } } catch { } if (++tries < 15) setTimeout(tick, 2000); else { status = 'Payment not confirmed yet. If you paid, it will appear shortly; reopen the Shop to check.'; reShop(); } };
  tick();
})();

// ---------------------------------------------------------------- Support (the site's SupportPage yn + CryptoPayment gn)
const COINS = [{ id: 'SOL', name: 'Solana', network: 'Solana' }];
const STATUS = { pending: 'Waiting for payment', confirming: 'Payment found · waiting for confirmations', paid: 'Payment confirmed', expired: 'Quote expired', review: 'Payment needs review' };
const S = { stripe: null, cardNote: '', cfg: null, coin: 'SOL', amount: '3', custom: false, orders: [], busy: false, error: '', top: [], req: null, loaded: false };
const DIAMOND = '<svg class="supporter-badge" width="16" height="16" viewBox="0 0 20 20" role="img" aria-label="Supporter" style="flex-shrink:0;vertical-align:middle"><title>Supporter</title><path d="M4.5 3h11L19 7.5 10 18 1 7.5Z" fill="#36b6ec"/><path d="M4.5 3 7 7.5H1ZM15.5 3 13 7.5H19Z" fill="#75d6fb"/><path d="M4.5 3h11L13 7.5H7Z" fill="#b8edff"/><path d="m10 3 3 4.5H7Z" fill="#effbff"/><path d="M1 7.5h6L10 18Z" fill="#2198d4"/><path d="M19 7.5h-6L10 18Z" fill="#1185c7"/><path d="M7 7.5h6L10 18Z" fill="#59ccf7"/></svg>';
const HEART = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
const EXT = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>';
const CHECK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const SOL = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6.2 16.3a.7.7 0 0 1 .5-.2h13.6c.3 0 .5.4.3.6l-2.8 2.8a.7.7 0 0 1-.5.2H3.7c-.3 0-.5-.4-.3-.6Zm0-11.6a.7.7 0 0 1 .5-.2h13.6c.3 0 .5.4.3.6l-2.8 2.8a.7.7 0 0 1-.5.2H3.7c-.3 0-.5-.4-.3-.6Zm11.6 5.8a.7.7 0 0 0-.5-.2H3.7c-.3 0-.5.4-.3.6l2.8 2.8a.7.7 0 0 0 .5.2h13.6c.3 0 .5-.4.3-.6Z" fill="currentColor"/></svg>';
const meName = () => (window.__menu && window.__menu.ME && window.__menu.ME.name) || 'YourName';
function supportLoad() {
  if (S.loaded) return; S.loaded = true;
  const re = () => { if ($('#panel')?.dataset.id === 'support' && document.documentElement.classList.contains('panel-open')) window.__menu?.openPanel('support', true); };
  api.supportStripeConfig().then(c => { S.stripe = c; re(); }).catch(() => { S.stripe = { enabled: false }; re(); });
  api.supportConfig().then(c => { S.cfg = c; re(); }).catch(e => { S.error = e.message; re(); });
  api.supportOrders().then(d => { const orders = d.orders || []; S.orders = [...S.orders.filter(o => o.provider === 'stripe' && !orders.some(n => n.id === o.id)), ...orders]; re(); }).catch(() => { });
  api.supportLeaderboard().then(d => { S.top = d.players || []; re(); }).catch(() => { });
}
function orderHTML(t) {   // the crypto payment card (gn); the live page also draws the payment QR code
  const live = t.status === 'pending' && Date.now() < t.expires;
  const currency = t.currency || (t.provider === 'stripe' ? 'USD' : '');
  return `<article id="support-payment-${esc(t.id)}" class="direct-payment ${esc(t.status)}"><div class="direct-payment-heading"><strong>${money(t.amountCents)}${currency ? ` <span>· ${esc(currency)}</span>` : ''}</strong><p role="status">${t.status === 'paid' ? DIAMOND : ''}${STATUS[t.status] || 'Waiting for verification'}</p></div>
    ${live ? `<div class="direct-payment-layout"><div class="direct-instructions"><h3>Send exactly</h3><div class="direct-copy"><code>${esc(t.cryptoAmount)} ${esc(t.currency)}</code></div><p>Network: <strong>${esc(t.network)}</strong></p>
      <div class="direct-address"><label>Receiving address</label><div class="direct-copy"><code>${esc(t.recipient)}</code></div></div><a class="button yellow direct-wallet" href="${esc(t.paymentUri)}">Open wallet${EXT}</a></div></div>
      <p class="direct-important">Keep every decimal. This exact amount links the donation to your account. Pay network fees separately.</p>` : ''}
    ${t.status !== 'paid' ? `<div class="direct-checks"><button class="support-check" data-sup="check:${esc(t.id)}">Check payment</button></div>` : ''}</article>`;
}
function supportHTML() {
  supportLoad();
  const c = S.cfg, card = S.stripe;
  return head('Support') + `<section class="support-page support-modern">
    <header class="support-page-heading"><p>Keep Reverse Surfers running.</p></header>
    <div class="support-page-body">
      <div class="support-checkout"><div class="support-amount-area"><label for="support-amount">Choose your amount · USD</label><div class="support-amount"><span>$</span><input id="support-amount" inputmode="decimal" value="${esc(S.amount)}" aria-describedby="support-minimum"></div>
        <div class="support-amounts">${[3,5,10].map(b=>`<button aria-pressed="${!S.custom && Number(S.amount)===b}" data-sup="amt:${b}">$${b}</button>`).join('')}<button aria-pressed="${S.custom}" data-sup="custom">Custom</button></div><p class="support-network" id="support-minimum">${c ? donationDollars(c.minimumCents) + ' minimum · ' : ''}One-time donation</p></div>
        <div class="support-reward"><span class="support-reward-example"><span class="player-name"><span>${esc(meName())}</span>${DIAMOND}</span></span><p>Your permanent supporter badge.</p></div></div>
      <div class="support-methods">
        <article class="support-method support-card-method"><div class="support-method-heading"><h2>Card & wallets</h2><span class="support-secure">Stripe</span></div><p>Apple Pay · Google Pay</p><button class="button yellow support-create" data-sup="stripe"${S.busy || !card?.enabled ? ' disabled' : ''}>${S.busy ? 'Opening checkout…' : 'Continue with card'}${EXT}</button>${card && !card.enabled ? '<small>Card payments are unavailable.</small>' : ''}</article>
        ${c?.paypal?.enabled ? '<article class="support-method"><div class="support-method-heading"><h2>PayPal</h2></div><button class="button light support-create" data-sup="paypal">Continue with PayPal'+EXT+'</button></article>' : ''}
        ${c?.enabled ? `<article class="support-method"><div class="support-method-heading"><h2>Crypto</h2><span class="support-secure">Solana · SOL</span></div><button class="button light support-create" data-sup="create"${S.busy ? ' disabled' : ''}>Get payment details</button></article>` : ''}
      </div>
      ${S.cardNote ? `<p class="support-message" role="status">${esc(S.cardNote)}</p>` : ''}
      ${S.error ? `<p class="support-error" role="alert">${esc(S.error)}</p>` : ''}
      <p class="support-disclosure">Your name and donation total appear in Top supporters.</p>
      ${S.top.length ? `<section id="top-supporters" class="donor-preview"><header><h2>Top supporters</h2><span>All time</span></header><table><thead><tr><th>#</th><th>Supporter</th><th>Donated</th></tr></thead><tbody>${S.top.map((v,i)=>`<tr><td>${i+1}</td><td><span class="player-name">${esc(v.name)}${i===0?topDonor():DIAMOND}</span></td><td>${(v.totalCents/100).toLocaleString("en-US",{style:"currency",currency:"USD"})}</td></tr>`).join('')}</tbody></table></section>` : ''}
      ${S.orders.length ? `<div class="support-payments"><h2>Your payments</h2>${S.orders.map(orderHTML).join('')}</div>` : ''}
    </div></section>`;
}
const reSupport = () => { const inp = $('#support-amount'), pos = inp && document.activeElement === inp ? inp.selectionStart : null; if ($('#panel')?.dataset.id === 'support' && document.documentElement.classList.contains('panel-open')) window.__menu?.openPanel('support', true); if (pos != null) { const n = $('#support-amount'); n && (n.focus(), n.setSelectionRange(pos, pos)); } };
document.addEventListener('input', e => { if (e.target.id === 'support-amount') { S.amount = e.target.value; S.custom = true; $$sync(); } });
function $$sync() { document.querySelectorAll('.support-amounts button').forEach(b => { const v = b.dataset.sup; b.setAttribute('aria-pressed', v === 'custom' ? String(S.custom) : String(!S.custom && Number(S.amount) === Number(v.slice(4)))); }); }
function validAmount(limits) {
  const result = checkoutAmount(S.amount,limits);
  if (result.error) throw Error(result.error);
  return result.amountCents;
}
async function supportStripe() {
  if (S.busy || !S.stripe?.enabled) return;
  let amount;
  try { amount = validAmount(S.stripe); } catch (e) { S.error = e.message; return reSupport(); }
  S.busy = true; S.error = ''; S.cardNote = ''; reSupport();
  try {
    const key = 'rs-support-stripe-rid:' + amount;
    let requestId; try { requestId = sessionStorage.getItem(key); } catch {}
    if (!requestId) { requestId = uuid(); try { sessionStorage.setItem(key, requestId); } catch {} }
    const order = await api.supportStripeOrder({ amountCents: amount, requestId });
    const url = new URL(order.url);
    if (url.origin !== 'https://checkout.stripe.com') throw Error('Invalid checkout address. Please try again.');
    location.assign(url.href);
  } catch (e) { S.error = e.message; S.busy = false; reSupport(); }
}
function supportPaypal() {
  try { const amount = validAmount(S.cfg?.paypal); location.assign('/support-checkout.html?amount=' + encodeURIComponent((amount / 100).toFixed(2))); }
  catch (e) { S.error = e.message; reSupport(); }
}
async function supportReturn() {
  const q = new URLSearchParams(location.search), id = q.get('stripe_order');
  if (!id) { if (q.get('view') === 'support' && q.get('checkout') === 'cancelled') S.cardNote = 'Checkout cancelled. You can try again whenever you like.'; return; }
  S.cardNote = 'Confirming your card payment…';
  for (let n = 0; n < 8; n++) {
    try {
      const order = await api.supportStripeCheck(id);
      if (order.status === 'paid') {
        S.cardNote = 'Payment confirmed. Thank you for supporting Reverse Surfers!';
        S.orders = [order, ...S.orders.filter(o => o.id !== order.id)];
        try { sessionStorage.removeItem('rs-support-stripe-rid:' + order.amountCents); } catch {}
        history.replaceState(null, '', '/?view=support'); reSupport(); return;
      }
      if (order.status === 'expired') { S.cardNote = 'This checkout has expired. Start a new checkout to continue.'; reSupport(); return; }
    } catch (e) { S.error = e.message; reSupport(); return; }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  S.cardNote = 'Your payment is still processing. Your badge appears after the server confirms it.'; reSupport();
}
supportReturn();
async function createOrder() {   // the site's N(): $3 minimum, one request id per amount and coin
  if (S.busy) return;
  let B;
  try { B = validAmount(S.cfg); } catch (e) { S.error = e.message; return reSupport(); }
  const sig = meName() + ':' + S.coin + ':' + B; if (!S.req || S.req.signature !== sig) S.req = { signature: sig, id: uuid() };
  S.busy = true; S.error = ''; reSupport();
  try { const z = await api.supportOrder({ currency: S.coin, amountCents: B, requestId: S.req.id }); S.orders = [z, ...S.orders.filter(x => x.id !== z.id)]; }
  catch (z) { S.error = z.message; } finally { S.busy = false; reSupport(); }
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-sup]')?.dataset.sup; if (!a) return;
  if (a.startsWith('amt:')) { S.amount = a.slice(4); S.custom = false; S.error = ''; reSupport(); }
  else if (a === 'custom') { S.custom = true; reSupport(); const n = $('#support-amount'); n && (n.focus(), n.select()); }
  else if (a.startsWith('coin:')) { S.coin = a.slice(5); S.error = ''; reSupport(); }
  else if (a === 'stripe') supportStripe();
  else if (a === 'paypal') supportPaypal();
  else if (a === 'create') createOrder();
  else if (a.startsWith('check:')) { const id = a.slice(6); api.supportCheck(id).then(z => { S.orders = S.orders.map(x => x.id === z.id ? z : x); reSupport(); }).catch(z => { S.error = z.message; reSupport(); }); }
});

// ---------------------------------------------------------------- into the menu
function install() {
  const M = window.__menu; if (!M || !M.PANELS) return setTimeout(install, 50);
  M.PANELS.shop = () => { if (!config) loadConfig().then(() => { if ($('#panel')?.dataset.id === 'shop' && document.documentElement.classList.contains('panel-open')) M.openPanel('shop', true); }); return shopHTML(); };
  M.PANELS.support = supportHTML;
  if (new URLSearchParams(location.search).get('view') === 'support' || new URLSearchParams(location.search).has('stripe_order')) M.openPanel('support');
  if (new URLSearchParams(location.search).get('view') === 'shop') M.openPanel('shop');
}
install();
