// trades.js: trades between friends as OFFERS on the lobby (replaces the old live trade window). You pick what you
// give and what you ask for from what the lobby says each of you owns (GET /api/trades/inventory/me|:id), send it
// (POST /api/trades), and the friend accepts or declines later; you can cancel your own. The lobby moves the items
// and checks everything (friends only, copies younger than 3 days wait, at most 5 open offers).
// Shown in the Friends panel: offers to you, your offers, and the "Trade" button on each friend.
import { api } from './api.js';
import { S, refreshInv } from './session.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MN = () => window.__menu;
const name = (id) => MN()?.cosName?.(id) || id;
const lines = (list) => list.length ? list.map((l) => (l.count > 1 ? l.count + '× ' : '') + esc(name(l.item))).join(', ') : 'nothing';
// What is traded, as PICTURES (owner, 18 Nov: "needs ui or visuals to see easier whats being traded"): the Locker's own
// item pictures with the name under each, "You get" on the left, "You give" on the right.
const art = (id, cls = '') => `<span class="tv-art${cls}">${MN()?.cosArt?.(id) || ''}</span>`;
const pics = (list) => list.length ? list.map((l) => `<span class="tv-item" title="${esc(name(l.item))}">${art(l.item)}<b>${esc(name(l.item))}${l.count > 1 ? ' ×' + l.count : ''}</b></span>`).join('') : '<span class="tv-none">Nothing</span>';
const tradeVisual = (get, give) => `<div class="trade-vis"><div class="tv-side"><span class="lbl-s">You get</span><div class="tv-items">${pics(get)}</div></div><span class="tv-swap" aria-hidden="true">⇄</span><div class="tv-side"><span class="lbl-s">You give</span><div class="tv-items">${pics(give)}</div></div></div>`;
const T = { list: null, busy: false, note: '', draft: null };
const refreshFriendsPanel = () => { if (MN()?.openId === 'friends') MN().openPanel('friends', true); };

let known = null;   // the open offers to me seen at the last load (null until the first load): a NEW one gets a short notice
export async function loadTrades() {
  if (T.busy) return; T.busy = true;
  try { T.list = (await api.trades()).trades || []; T.note = ''; } catch (e) { T.list ||= []; T.note = e.message; }
  T.busy = false;
  const toMe = T.list.filter((t) => t.status === 'open' && !t.mine);
  if (known) for (const t of toMe) if (!known.has(t.id)) MN()?.notice?.(String(t.from?.name || 'A friend') + ' sent you a trade offer. Open the bell or Friends to answer.');
  known = new Set(toMe.map((t) => t.id));
  refreshFriendsPanel(); S.emit('trades');   // menu.js redraws the open notifications list
}
S.on('friends', () => loadTrades());   // the lobby says `social` on a new offer or an answer: session.js asks again, so do we
S.on('signed-out', () => { T.list = null; T.draft = null; known = null; });

/** A trade offer in the notifications list (owner, 18 Nov, live: a notice "sent you a trade offer" with nothing to see or
 *  press). -> { html (what is traded, escaped), buttons (Accept / Decline while the offer is open) }. p = the notice's
 *  payload { tradeId, give, ask }; the trade list decides whether it is still open. */
export function tradeNote(p) {
  if (!T.list && !T.busy) loadTrades();
  const id = String(p?.tradeId || ''), t = (T.list || []).find((x) => x.id === id);
  const arr = (x) => (Array.isArray(x) ? x.filter((l) => l && typeof l.item === 'string') : []);
  const give = arr(t ? t.give : p?.give), ask = arr(t ? t.ask : p?.ask);
  const open = !!t && t.status === 'open' && !t.mine;
  return { html: tradeVisual(give, ask) + (t && t.status !== 'open' ? `<small>Trade ${esc(t.status)}</small>` : !t && T.list ? '<small>No longer open</small>' : ''),
    buttons: open ? `<button class="btn sm gold" data-trade="accept:${esc(id)}">Accept</button><button class="btn sm" data-trade="decline:${esc(id)}">Decline</button>` : '' };
}

/** The trades part of the Friends panel. */
export function tradesHTML() {
  if (!T.list && !T.busy) loadTrades();
  const open = (T.list || []).filter((t) => t.status === 'open');
  const toMe = open.filter((t) => !t.mine), mine = open.filter((t) => t.mine);
  const done = (T.list || []).filter((t) => t.status !== 'open').slice(0, 5);
  const card = (t, buttons) => `<div class="frow trade-row"><div class="grow"><b>${esc(t.mine ? 'To ' + t.to.name : 'From ' + t.from.name)}</b>${t.mine ? tradeVisual(t.ask, t.give) : tradeVisual(t.give, t.ask)}</div>${buttons}</div>`;
  return (T.note ? `<p class="rs-shop-status" role="status">${esc(T.note)}</p>` : '')
    + (toMe.length ? `<div class="lbl-s" style="margin:0 0 8px">Trade offers</div><div class="stag" style="margin-bottom:16px">${toMe.map((t) => card(t, `<button class="btn sm gold" data-trade="accept:${esc(t.id)}">Accept</button><button class="btn sm" data-trade="decline:${esc(t.id)}">Decline</button>`)).join('')}</div>` : '')
    + (mine.length ? `<div class="lbl-s" style="margin:0 0 8px">Your offers</div><div class="stag" style="margin-bottom:16px">${mine.map((t) => card(t, `<button class="btn sm" data-trade="cancel:${esc(t.id)}">Cancel</button>`)).join('')}</div>` : '')
    + (done.length ? `<div class="lbl-s" style="margin:0 0 8px">Recent trades</div><div class="stag" style="margin-bottom:16px">${done.map((t) => card(t, `<span class="chip">${esc(t.status)}</span>`)).join('')}</div>` : '');
}
/** The button on a friend's row. */
export const tradeButton = (f) => `<button class="btn sm" data-trade-with="${esc(f.player.id)}" data-tname="${esc(f.player.name)}">Trade</button>`;

// ---------------------------------------------------------------- making an offer
async function openOffer(id, who) {
  T.draft = { id, who, mine: null, theirs: null, give: {}, ask: {}, note: 'Loading what you both own…', busy: false };
  drawOffer();
  try {
    const [m, t] = await Promise.all([api.tradeInventory('me'), api.tradeInventory(id)]);
    const free = (c, p) => Object.fromEntries(Object.entries(c.copies || {}).map(([k, n]) => [k, n - ((p || {})[k] || 0)]).filter(([, n]) => n > 0));
    T.draft.mine = free(m, m.promised); T.draft.theirs = free(t); T.draft.held = Object.keys(m.held || {}).length; T.draft.note = '';
  } catch (e) { T.draft.note = e.message; }
  drawOffer();
}
function side(title, own, pick, key) {
  const ids = Object.keys(own || {});
  return `<div class="trade-side"><span class="lbl-s">${title}</span>${ids.length ? ids.map((it) => `<div class="kv trade-item${pick[it] ? ' picked' : ''}"><span class="ti-name">${art(it, ' sm')}<span>${esc(name(it))} <small>(${own[it]})</small></span></span><span class="trade-count"><button type="button" class="btn sm" data-tcount="${key}:${esc(it)}:-1" aria-label="Less">−</button><b>${pick[it] || 0}</b><button type="button" class="btn sm" data-tcount="${key}:${esc(it)}:1" aria-label="More">+</button></span></div>`).join('') : '<small class="lbl-s">Nothing to trade</small>'}</div>`;
}
function drawOffer() {
  const d = T.draft; if (!d) { document.querySelector('#overlay').innerHTML = ''; return; }
  document.querySelector('#overlay').innerHTML = `<div class="found glass trade-offer" role="dialog" aria-label="Trade with ${esc(d.who)}"><span class="lbl-s">Trade offer</span><h3>${esc(d.who)}</h3>
    <div class="trade-sides">${side('You give', d.mine, d.give, 'give')}${side('You get', d.theirs, d.ask, 'ask')}</div>
    ${d.held ? '<p class="lbl-s">Items bought in the last 3 days can be traded after 3 days.</p>' : ''}
    <p class="lbl-s" id="tr-note" role="status">${esc(d.note)}</p>
    <div class="acts"><button class="btn" data-trade-close>Cancel</button><button class="btn gold" data-trade-send${d.busy ? ' disabled' : ''}>Send offer</button></div></div>`;
}
const toLines = (o) => Object.entries(o).filter(([, n]) => n > 0).map(([item, count]) => ({ item, count }));

document.addEventListener('click', async (e) => {
  const w = e.target.closest('[data-trade-with]'); if (w) { e.stopPropagation(); return openOffer(w.dataset.tradeWith, w.dataset.tname || ''); }
  const c = e.target.closest('[data-tcount]');
  if (c && T.draft) { const [key, it, step] = c.dataset.tcount.split(':'); const pool = key === 'give' ? T.draft.mine : T.draft.theirs, pick = T.draft[key]; pick[it] = Math.max(0, Math.min(pool[it] || 0, (pick[it] || 0) + Number(step))); return drawOffer(); }
  if (e.target.closest('[data-trade-close]')) { T.draft = null; return drawOffer(); }
  if (e.target.closest('[data-trade-send]') && T.draft && !T.draft.busy) {
    const d = T.draft; d.busy = true; d.note = ''; drawOffer();
    try { await api.tradeOffer(d.id, toLines(d.give), toLines(d.ask)); T.draft = null; drawOffer(); MN()?.notice?.('Offer sent'); loadTrades(); }
    catch (x) { d.busy = false; d.note = x.message; drawOffer(); }
    return;
  }
  const a = e.target.closest('[data-trade]');
  if (a) {
    e.stopPropagation(); a.disabled = true;
    const [action, id] = a.dataset.trade.split(':');
    try { const t = await api.tradeAnswer(id, action); T.note = action === 'accept' ? (t.status === 'completed' ? 'Trade done. The items are in your Locker.' : 'Trade ' + t.status) : ''; if (action === 'accept') refreshInv(); }
    catch (x) { T.note = x.message; }
    if (T.note && MN()?.openId !== 'friends') MN()?.notice?.(T.note);   // answered from the notifications list: say what happened there too
    loadTrades();
  }
}, true);
