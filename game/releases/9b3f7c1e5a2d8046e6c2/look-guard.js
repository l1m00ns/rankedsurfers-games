// look-guard.js (release R6): the old live page's look guard, ported line by line from the live shop module
// (assets/shop-v1/rs-shop-03450b07ba93be081dad.mjs: verifyLook, checkLookKey, checkFetch, scanForTool, sendLook's key
// upkeep) onto the menu's own inventory (session.js S.inv; every change of it is an 'inv' event, the old commitInventory).
// Same signal names, same thresholds, same timings, same route (POST /api/client-signals with the release header).
// The lobby counts 'inventory-forged' and 'look-key-forged' per page load and bans on the second (RS_CLIENT_MOD_BAN_AFTER),
// so nothing here may fire for an honest page: the checks only run 4 s after an inventory change, against a fresh read
// through a clean frame, and are dropped if the inventory changed again meanwhile (as the old page).
import { S } from './session.js';
import { RELEASE } from './api.js';   // the page's release id (release/make.mjs puts the ids in api.js)
const LOOK_TOOL = /rs look unlock|look unlock|tout est poss[ée]d[ée]/i;
const LOOK_KEY = 'rs-owner-equipment-v1';
const BACKS = ['portal', 'cape', 'night-black', 'night-white', 'tinso-gold', 'japan-neon', 'godsave', 'clover', 'storm-bolt', 'ember', 'frost', 'podium-gold', 'podium-silver'];
const signalled = new Set();
let pristine = null, pristineWin = null, equipMismatch = 0, keyForged = 0, realOwned = null, verifyTimer = null, revision = 0;
function pristineFetch() {
  if (pristine !== null) return pristine;
  try { const f = document.createElement('iframe'); f.style.display = 'none'; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; document.documentElement.appendChild(f); pristineWin = f.contentWindow; pristine = f.contentWindow.fetch.bind(f.contentWindow); } catch { pristine = false; }
  return pristine;
}
const lookItem = (a) => a === 'wings' ? 'eclipse' : a;
function sendLook() {   // the old page's upkeep of the look key: an existing key always holds what is really worn
  const back = S.inv?.equipped || 'none';
  try {
    if (S.inv && (localStorage.getItem(LOOK_KEY) || keyForged)) localStorage.setItem(LOOK_KEY, JSON.stringify({ accessory: BACKS.includes(back) ? back : back === 'eclipse' ? 'wings' : 'none', wingDesign: back === 'eclipse' ? 'eclipse' : 'classic' }));
  } catch {}
}
function checkLookKey() {
  if (!realOwned || !pristineWin) return;
  try {
    const raw = pristineWin.localStorage.getItem(LOOK_KEY); if (!raw) return;
    const a = JSON.parse(raw)?.accessory;
    if (!a || a === 'none' || realOwned.includes(lookItem(a))) { keyForged = 0; return; }
    if (++keyForged >= 2) lookSignal('look-key-forged', a);
    sendLook();
  } catch {}
}
setInterval(() => { if (!document.hidden) checkLookKey(); }, 15000);
function checkFetch() {
  try { const nat = pristineWin?.Function?.prototype?.toString; if (nat && !/\[native code\]/.test(nat.call(window.fetch))) lookSignal('fetch-hooked', ''); } catch {}
}
function lookSignal(name, detail, items) {
  if (signalled.has(name) || !S.inv) return; signalled.add(name);
  const f = pristineFetch() || fetch;
  try { f((globalThis.RS_URL || (p => p))('/api/client-signals'), { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-Ranked-Release': RELEASE }, body: JSON.stringify({ signals: [{ signal: name, detail: String(detail || '').slice(0, 80), items }] }) }).catch(() => {}); } catch {}
}
async function verifyLook() {
  const f = pristineFetch(), shown = S.inv, rev = revision;
  if (!f || !shown) return;
  try {
    const r = await f((globalThis.RS_URL || (p => p))('/api/shop/inventory'), { credentials: 'include', headers: { 'X-Ranked-Release': RELEASE } });
    if (!r.ok) return; const real = await r.json();
    if (rev !== revision || shown !== S.inv) return;
    if (!Array.isArray(real.owned) || typeof real.equipped !== 'string') return;
    realOwned = real.owned; checkFetch(); checkLookKey();
    const extra = (S.inv?.owned || []).filter((i) => !(real.owned || []).includes(i));
    if (extra.length) lookSignal('inventory-forged', extra.join(','), extra.slice(0, 128));
    if ((S.inv?.equipped || 'none') !== (real.equipped || 'none')) { if (++equipMismatch >= 2) lookSignal('equipped-forged', S.inv?.equipped); } else equipMismatch = 0;
  } catch {}
}
S.on('inv', () => { revision++; realOwned = null; keyForged = 0; equipMismatch = 0; sendLook(); clearTimeout(verifyTimer); if (S.inv) verifyTimer = setTimeout(verifyLook, 4000); });
S.on('signed-out', () => { revision++; clearTimeout(verifyTimer); });
function scanForTool(node) {
  try { const t = (node?.textContent || '').slice(0, 4000), hit = t.match(LOOK_TOOL); if (hit) lookSignal('look-unlock-panel', hit[0]); } catch {}
}
try { new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) scanForTool(n); }).observe(document.documentElement, { childList: true, subtree: true }); } catch {}
setTimeout(() => scanForTool(document.body), 5000);
export const lookGuard = { get state() { return { realOwned, equipMismatch, keyForged, signalled: [...signalled] }; } };
