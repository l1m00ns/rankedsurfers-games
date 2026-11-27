// custom-view.js: what the Custom game panel and the custom result screen show, as plain functions of the state (no DOM),
// so the stand-in test checks the very markup the menu draws. The look is the approved menu's (storm-fable/menu-game
// custom.js and play.js): First to 1 2 3 5 7 10 and Speed Normal / Blitz as tab rows, Create, the code with Copy, a Close
// button, a code field and Join; the result screen's Rematch. Watching is off (owner): no Watch button.
import { FIRST_TO } from './custom-game.js';
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }, esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const SPEEDS = [['normal', 'Normal'], ['blitz', 'Blitz']];
const X = '<button class="x" data-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
// C: createCustomGame's state; typed: what is in the code field
export function panelHtml(C, typed = '') {
  const r = C.room, first = r ? r.wins : C.pick.wins, speed = r ? r.mode : C.pick.mode, lock = r ? ' disabled' : '';
  const row = (label, attr, options, on) => `<div class="srow t"><span>${label}</span><span class="qtabs" role="group" aria-label="${label}">${options.map(([v, l]) => `<button type="button" class="${v === on ? 'on' : ''}" ${attr}="${v}" aria-pressed="${v === on}"${lock}>${l}</button>`).join('')}</span></div>`;
  const wait = !r ? '' : r.stage === 'open' ? 'Waiting for a player' : r.stage === 'accept' ? esc(r.with?.name || '') + ' joined' : r.stage === 'playing' ? 'Playing ' + esc(r.with?.name || '') : 'Match over';
  const room = r ? `<div class="cg-room"><b class="cg-code" aria-label="Room code">${esc(r.code)}</b><button type="button" class="btn sm" data-custom="copy">Copy</button><span class="cg-wait" role="status">${wait}</span><button type="button" class="btn sm" data-custom="close">Close</button></div>`
    : `<button type="button" class="btn gold cg-create" data-custom="create"${C.busy ? ' disabled' : ''}>Create</button>`;
  return `<div class="ph"><h2>Custom game</h2>${X}</div>
    <div class="srows cg">${row('First to', 'data-custom-first', FIRST_TO.map((n) => [n, String(n)]), first)}${row('Speed', 'data-custom-speed', SPEEDS, speed)}</div>
    ${room}
    <form class="cg-join" data-custom-join><label class="field"><input name="code" maxlength="12" placeholder="Code" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Room code" data-custom-code value="${esc(typed)}"></label><button class="btn gold" type="submit"${C.busy ? ' disabled' : ''}>Join</button></form>
    <p class="cg-note" role="status">${esc(C.note)}</p>`;
}
// the line under the result title, and the Rematch button's state (the approved menu's drawRematch)
export function rematchState(C) {
  const r = C.room, vs = esc(r?.with?.name || 'your opponent');
  if (!r || r.stage !== 'over') return { disabled: true, label: 'Room closed', note: '' };
  if (r.again) return { disabled: true, label: 'Waiting for ' + vs + '…', note: '' };
  return { disabled: false, label: 'Rematch', note: r.theirAgain ? vs + ' wants a rematch' : '' };
}
// "Custom game · first to 10 · Blitz" (the approved menu's matchSub)
export const customSub = (v) => 'Custom game · first to ' + (v.winsRequired || 3) + (v.blitz === true ? ' · Blitz' : '');
