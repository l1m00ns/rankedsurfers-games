// Custom game (owner, 2026-11-15: "custom games where people can have 10games in one match"; 2026-11-17: "why is custom game
// why does it just say challenge a friend"): the fourth mode again, the room-code game of the approved menu
// (storm-fable/menu-game custom.js), now on the real lobby (custom-game.js, the lobby's /api/custom routes).
// One small panel: First to 1, 2, 3, 5, 7 or 10, Normal or Blitz, Create (a code to pass on), or type a code and Join.
// The match itself is the menu's usual flow (play.js + ranked.js): accept, countdown, rounds, result; the result screen's
// Rematch asks the room (both must ask). Always unranked. Watching is off (owner). The friend challenge stays in Friends.
import { api } from './api.js';
import { S } from './session.js';
import { createCustomGame, roomCode } from './custom-game.js';
import { panelHtml, rematchState, customSub } from './custom-view.js';
const $ = (s) => document.querySelector(s), root = document.documentElement;
const MN = () => window.__menu, PL = () => window.__play;
let store = null; try { store = localStorage; } catch (e) { /* private window */ }
const R = () => PL()?.ranked;
const C = createCustomGame({ api, lobbySocket: S.socket, ranked: { take: (v) => R()?.take(v) }, store });
let typed = '';
window.__custom = {
  state: C, isCustom: C.isCustom, sub: customSub,
  open: () => { if (PL() && PL().state() !== 'idle') return; C.note = ''; C.refresh(); MN()?.openPanel('custom'); },
  again: () => C.again(), leave: () => C.leave(), rematch: () => rematchState(C), drawRematch: () => drawRematch(),
};

const shown = () => $('#panel')?.dataset.id === 'custom' && root.classList.contains('panel-open');
function refresh() {
  if (!shown()) return;
  const field = $('[data-custom-code]'), typing = field && document.activeElement === field, at = typing ? field.selectionStart : null;
  MN()?.openPanel('custom', true);
  if (typing) { const f = $('[data-custom-code]'); if (f) { f.focus(); try { f.setSelectionRange(at, at); } catch (e) { } } }
}
function install() { const panels = MN()?.PANELS; if (!panels) return false; panels.custom = () => panelHtml(C, typed); return true; }
if (!install()) { const t = setInterval(() => { if (install()) clearInterval(t); }, 50); }

// the result screen of a custom game: Rematch follows the room (play.js draws the button; this keeps it current)
function drawRematch() {
  const b = $('[data-pa="custom-rematch"]'), note = $('#gx-rematch'); if (!b && !note) return;
  const st = rematchState(C);
  if (b) { b.disabled = st.disabled; b.textContent = st.label; }
  if (note) note.textContent = st.note;
}
// the joiner did not accept (or left): the creator's room is open again with the same code -> its panel comes back
let stage = null, seriesSeen = null;
C.on('change', () => {
  const now = C.room?.stage || null;
  // 18 Nov: the room can learn its series a moment AFTER "Match found" is drawn; the card's heading then follows
  // (it said "Unranked 1v1" until the next lobby update). Only the heading is swapped, the card stays.
  const series = C.room?.seriesId || null; if (series !== seriesSeen) { seriesSeen = series; if (series) PL()?.refreshCard?.(); }
  if (stage === 'accept' && now === 'open' && C.room.role === 'host') setTimeout(() => { if (C.room?.stage === 'open' && (!PL() || PL().state() === 'idle')) MN()?.openPanel('custom'); }, 2700);
  stage = now; refresh(); drawRematch();
});
// the lobby's views: a custom series that ended or was not accepted -> look at the room again (rematch, reopened room)
const hook = setInterval(() => {
  if (!R()) return; clearInterval(hook);
  R().on('view', (v) => { if (C.isCustom(v) && ['complete', 'void', 'cancelled'].includes(v.status)) C.refresh(); });
  // 18 Nov: a match arrives while my room does not know its series yet: look at the room at once (not at the next 4 s
  // look), once per match, so the card's heading is right within a moment
  let asked = null;
  R().on('view', (v) => { if (v && v.status === 'ready' && C.room && !C.room.seriesId && asked !== v.id) { asked = v.id; C.refresh().catch(() => { }); } });
}, 50);
S.on?.('signed-out', () => { C.leave(); });

document.addEventListener('click', (e) => {
  const first = e.target.closest('[data-custom-first]'), speed = e.target.closest('[data-custom-speed]');
  if (first || speed) { if (first) C.choose(+first.dataset.customFirst); if (speed) C.choose(undefined, speed.dataset.customSpeed); return; }
  const a = e.target.closest('[data-custom]')?.dataset.custom; if (!a) return;
  if (a === 'create') C.create();
  else if (a === 'copy') copy(e.target.closest('button'));
  else if (a === 'close') C.leave();
});
document.addEventListener('submit', (e) => { if (e.target.closest?.('[data-custom-join]')) { e.preventDefault(); if (PL() && PL().state() !== 'idle') return; C.join($('[data-custom-code]')?.value ?? typed); } });
// the code field takes only what a code is made of (a pasted code may come with spaces around it)
document.addEventListener('input', (e) => {
  const f = e.target.closest?.('[data-custom-code]'); if (!f) return;
  const v = f.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); if (f.value !== v) f.value = v;
  typed = v;
});
async function copy(button) {
  const code = C.room?.code; if (!code) return;
  let ok = false;
  try { await navigator.clipboard.writeText(code); ok = true; } catch (e) { }
  if (!ok) { try { const t = document.createElement('textarea'); t.value = code; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove(); } catch (e) { } }
  if (button?.isConnected) { button.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(() => { if (button.isConnected) button.textContent = 'Copy'; }, 1400); }
}
// a room waiting for its second player closes when its creator starts something else (a practice run, a ranked search):
// whoever joins then would find nobody there (the lobby closes it too, on its next look)
// (only a practice run or a ranked search: 'found' and 'match' are this room's own match arriving)
setInterval(() => { const r = C.room, P = PL(); if (r && P && r.role === 'host' && r.stage === 'open' && ['practice', 'search'].includes(P.state())) C.leave(); }, 500);
export { C as customGame, roomCode };
