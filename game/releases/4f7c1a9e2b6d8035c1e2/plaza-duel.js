// plaza-duel.js (R29, 18 Nov; owner on live: "why cant you request to 1v1 players in lobby?"): a 1v1 invite to ANY player
// in the walk-around lobby, PAGE ONLY (the lobby's challenge route stays friends-only; nothing on a server changes).
// Built on two things that exist: the room-code Custom game (custom.js / custom-game.js, window.__custom) and the
// lobby's chat (plaza-presence.js P.say). Friends keep their own 1v1 (the friend challenge) on their card.
//   inviter  a stranger's card -> "1v1": a custom room (first to 3, Normal) is made, then ONE chat line says
//            "[1v1] <me> invites <them>: room <CODE> #<their player id>"; a note "Invite sent ... Waiting 30 s" with
//            Cancel (closes the room). No join in 30 s: the room is closed.
//   invited  that line, with MY id, from a player in this room I have not muted: no chat line, no bubble; a card
//            "<sender> wants a 1v1 (first to 3)" with Join / Decline for 30 s. Join = the custom join by code (then the
//            custom game's usual Accept). Decline = invites from that sender are ignored for 5 minutes.
//   others   nothing: an invite line is never shown as chat or as a bubble, to the inviter, the invited or anyone else
//            (19 Nov, owner on live: "why does this show in chat?": it showed the room code and the player id to all).
// Limits: one invite every 20 s per inviter; one invite card at a time; the same sender again within 60 s is ignored.
// Everything in the line is untrusted text from another player: the strict pattern below only, names go in with
// textContent, the sender's name shown is the service's (m.name), never the name written in the line.
import { roomCode } from './custom-game.js';

export const INVITE = /^\[1v1\] .{1,40} invites .{1,40}: room ([A-HJ-NP-Z2-9]{5}) #([0-9a-f-]{8,64})$/;
export const inviteText = (from, to, code, id) => `[1v1] ${clip(from)} invites ${clip(to)}: room ${code} #${id}`;
const clip = (s) => String(s || 'player').replace(/\s+/g, ' ').trim().slice(0, 40) || 'player';
const WAIT = 30000, EVERY = 20000, REPEAT = 60000, DECLINED = 5 * 60000;

/**
 * mountDuel({ H, PR, hud, S, playerCard, closeCard })
 *   H        window.__hub (H.on, H.peers, H.isMuted, H.notice)     PR  the presence (PR.id, PR.say)
 *   hud      the lobby HUD element (the notes live in it, so they go with it)
 *   returns  { cardButton(p) -> html, chat(m) -> 'show' | 'nobubble' | 'hide' }
 */
export function mountDuel({ H, PR, hud, S, playerCard, closeCard }) {
  const CU = () => window.__custom, PL = () => window.__play;
  const idle = () => (PL()?.state?.() || 'idle') === 'idle';
  let lastSent = -Infinity, waiting = null, card = null;
  const declined = new Map(), seen = new Map();   // sender id -> until / when
  const now = () => Date.now();

  // ---- the pill (both notes): built with textContent only
  function pill(kind, text, buttons) {
    const el = document.createElement('div'); el.className = 'lobby-duel glass ' + kind; el.setAttribute('role', kind === 'invite' ? 'alertdialog' : 'status');
    const t = document.createElement('div'); t.className = 'ld-text'; t.textContent = text; el.appendChild(t);
    for (const [label, cls, fn] of buttons) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm' + (cls ? ' ' + cls : ''); b.textContent = label; b.addEventListener('click', fn); el.appendChild(b); }
    hud.appendChild(el); return el;
  }
  function stopWaiting(text) { if (!waiting) return; clearTimeout(waiting.timer); waiting.el.remove(); waiting = null; if (text) H.notice(text); }
  function dropCard() { if (!card) return; clearTimeout(card.timer); card.el.remove(); card = null; }

  // ---- the card button (strangers only; plaza-station.js keeps the friend's own 1v1)
  function cardButton(p) {
    if (!p || p.f || !CU() || !S.me || !PR.id || p.id === PR.id || H.isMuted(p) || !idle()) return '';
    return `<button class="btn gold" data-lobby-duel="${String(p.id).replace(/[^0-9A-Za-z_-]/g, '')}">1v1</button>`;
  }
  async function invite(id) {
    const p = H.peers.get(id), C = CU()?.state; if (!p || !C) return;
    const back = (note) => playerCard(p, note);
    if (!S.me || !idle()) return back('You can invite when you are not in a search or a match.');
    const left = Math.ceil((lastSent + EVERY - now()) / 1000); if (left > 0) return back('Wait ' + left + ' s before another invite.');
    if (waiting) return back('You have an invite out already.');
    if (C.room) return back(C.room.role === 'host' && C.room.stage === 'open' ? 'Close your open Custom room first.' : 'You are in a Custom room already.');
    if (C.busy) return;
    lastSent = now();
    // the Custom panel's own create (custom-game.js C.create), with the defaults (first to 3, Normal) for this one room
    // and the player's remembered pick for the panel left as it was (C.create reads C.pick at once)
    const pick = C.pick; C.pick = { wins: 3, mode: 'normal' };
    const made = C.create(); C.pick = pick;
    const room = await made;
    if (!room?.code) { lastSent = -Infinity; return back(C.note || 'The room could not be made.'); }
    if (!PR.say(inviteText(S.me.name, p.n, room.code, p.id))) { C.leave(); return back('The lobby chat is not connected right now.'); }
    closeCard();
    const code = room.code;
    waiting = { code, el: pill('wait', 'Invite sent to ' + p.n + '. Waiting 30 s...', [['Cancel', '', () => { stopWaiting(); if (CU()?.state.room?.code === code) CU().leave(); }]]) };
    waiting.timer = setTimeout(() => { const r = CU()?.state.room; stopWaiting('No answer from ' + p.n + '. The room is closed.'); if (r?.code === code && r.stage === 'open') CU().leave(); }, WAIT);
  }
  // the room changed: someone joined (the custom game's Accept takes over), or it closed
  const hook = setInterval(() => {
    const C = CU()?.state; if (!C?.on) return; clearInterval(hook);
    C.on('change', () => { if (waiting && C.room?.code !== waiting.code) stopWaiting(); else if (waiting && C.room?.stage !== 'open') stopWaiting(); });
  }, 200);

  // ---- receiving
  function chat(m) {
    const x = typeof m?.text === 'string' ? INVITE.exec(m.text) : null; if (!x) return 'show';
    if (m.mine) return 'hide';   // the inviter has the "Invite sent" note
    const code = roomCode(x[1]), to = x[2], from = String(m.id || '');
    if (to !== String(PR.id || '') || !code) return 'hide';   // not for me: nothing to see
    const t = now();
    if ((declined.get(from) || 0) > t) return 'hide';              // declined: nothing from them for 5 minutes
    if (t - (seen.get(from) || -Infinity) < REPEAT) return 'hide';  // the same sender again within 60 s
    const p = H.peers.get(from);
    if (!p || H.isMuted(p) || PR.isMuted?.(from) || !CU() || !S.me || !idle() || card) return 'hide';   // no card can be shown now: still no raw line
    seen.set(from, t);
    const name = String(m.name || p.n || 'A player').slice(0, 40);
    const el = pill('invite', name + ' wants a 1v1 (first to 3)', [
      ['Join', 'gold', async () => {
        dropCard(); if (!idle()) return;
        const C = CU()?.state; if (!C) return;
        const r = await C.join(code);
        if (!r) H.notice(C.note || 'That room is closed.');
      }],
      ['Decline', '', () => { dropCard(); declined.set(from, now() + DECLINED); }],
    ]);
    card = { el, from, timer: setTimeout(dropCard, WAIT) };
    return 'hide';
  }
  // leaving the lobby takes the invite card with it (the waiting note stays in the HUD until its room is decided)
  H.onChange?.((what) => { if (what === 'off') dropCard(); });
  document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-lobby-duel]'); if (b && H.on) invite(b.dataset.lobbyDuel); });
  return { cardButton, chat, get card() { return card; }, get waiting() { return waiting; } };
}
