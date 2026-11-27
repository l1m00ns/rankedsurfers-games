// Choosing a mode (owner, 2026-11-13: "easier to select gamemodes and easier to understand", then: fewer words, and
// practice belongs in its own tab, not next to ranked). The Normal / Blitz / 2v2 / Custom switch gets icons, one short
// line that says what the chosen mode is, and a Play button that says what it starts. Keys 1-5 pick a mode on the main menu.
// Practice lives in the Practice tab: one panel, one click per drill (the hover fly-out it replaced was fiddly).
// Nothing about how matches or practice run changes here: the same play.js calls are made as before.
import { on } from './features.js';
const $ = s => document.querySelector(s), root = document.documentElement;
const PL = () => window.__play, K = () => window.__keys, MN = () => window.__menu;
const MODES = [
  { id: 'Normal', name: 'Ranked 1v1', short: '1v1', play: 'Play Ranked 1v1', line: 'Race one player. First to 3.',
    icon: '<path d="M5 19l5-9 3 4 3-7 3 12"/><circle cx="10" cy="5.5" r="1.6"/>' },
  { id: 'Blitz', name: 'Blitz 1v1', short: 'Blitz', play: 'Play Blitz 1v1', line: 'The same race at top speed.',
    icon: '<path d="M13 3L5 13.5h5.5L9.5 21 18 10h-5.5z"/>' },
  { id: '2v2', name: '2v2', short: '2v2', play: 'Find a 2v2', line: 'You and a teammate against two.',
    icon: '<circle cx="8" cy="8" r="2.6"/><circle cx="16" cy="8" r="2.6"/><path d="M3.5 19c.5-3.4 2.3-5 4.5-5s4 1.6 4.5 5M11.5 19c.5-3.4 2.3-5 4.5-5s4 1.6 4.5 5"/>' },
  // 2026-11-15: a room with a code, first to 1-10 (custom.js); the Play button opens its panel
  // storm-release-1117/custom: the room-code game again (features.js customRooms); off: a friend challenge (first to 3)
  { id: 'Custom', name: 'Custom game', short: 'Custom', play: 'Custom game', line: on('customRooms') ? 'A room with a code. First to 1 to 10.' : 'Challenge a friend. Unranked.',
    icon: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>' },
  { id: 'Coins', name: 'Coins 1v1', short: 'Coins', play: 'Play Coins 1v1', line: 'Grab every coin. First to 3.',
    icon: '<circle cx="12" cy="12" r="8"/><path d="M12 7v10M9.5 9.2c.6-.8 1.5-1.2 2.5-1.2 1.7 0 3 .9 3 2.2 0 1.5-1.4 2.1-3 2.4-1.6.3-3 .9-3 2.4 0 1.3 1.3 2.2 3 2.2 1 0 1.9-.4 2.5-1.2"/>' },
];
const DRILLS = ['Free run', 'Four coins', 'Barrier clip', 'Three-lane coins'];
const box = $('.mode'), btn = $('#playbtn'), play = $('.play');
const SHOWN = MODES.filter(m => box && box.querySelector(`[data-mode="${m.id}"]`));   // release: only the modes on screen

if (box && btn && play) {
  for (const [i, m] of SHOWN.entries()) {
    const b = box.querySelector(`[data-mode="${m.id}"]`); if (!b) continue;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${m.icon}</svg><span>${m.short}</span><kbd aria-hidden="true">${i + 1}</kbd>`;
    b.setAttribute('aria-label', m.name + '. ' + m.line); b.title = m.name;
  }
  box.classList.add('rich'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', 'Game mode');
  const card = document.createElement('div'); card.className = 'modecard glass'; card.setAttribute('aria-live', 'polite');
  play.insertBefore(card, box);

  // one queue (few players online): 1v1 and Blitz become one "Ranked" choice; the mode is voted on the match-found card
  const ONE = { name: 'Ranked 1v1', short: 'Ranked', play: 'Play Ranked', line: 'Normal or Blitz, by vote.' };   /* short: the card must not grow on a 360 px phone (it covered the menu below it) */
  let oneQueue = false;
  const view = m => (oneQueue && m.id === 'Normal') ? { ...m, ...ONE } : m;
  const current = () => view(MODES.find(m => m.id === box.querySelector('.on')?.dataset.mode) || MODES[0]);
  const idle = () => !PL() || PL().state() === 'idle';
  function label() {   // the Play button says what it starts (the menu resets it to "Play" whenever it goes idle)
    const l = btn.querySelector('.lbl'); if (!l || btn.classList.contains('searching') || btn.children.length !== 1) return;
    const want = current().play;
    const now = window.__i18n ? window.__i18n.en(l.textContent) : l.textContent;   // R55: the label may be shown in French
    if (now !== want && (now === 'Play' || now === ONE.play || MODES.some(x => now === x.play) || now.startsWith('Start '))) l.textContent = want;
  }
  let shown = '';
  function draw(force) {
    const m = current();
    box.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.classList.contains('on'))));
    if (m.id + m.name + m.line !== shown || force) {
      shown = m.id + m.name + m.line;
      card.innerHTML = `<div class="mc-head"><b>${m.name}</b><span>${m.line}</span></div>`;
      card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap');
    }
    label();
    try { localStorage.setItem('rs-mode', m.id); } catch (e) { }
  }
  function set(id) {
    const b = box.querySelector(`[data-mode="${id}"]`); if (!b || b.disabled || !idle() || $('.duo-pick') || (oneQueue && id === 'Blitz')) return false;
    b.click(); draw(); return true;
  }
  function setOne(v) {
    v = !!v; if (v === oneQueue) return; oneQueue = v;
    const n = box.querySelector('[data-mode="Normal"]'), bz = box.querySelector('[data-mode="Blitz"]');
    if (bz) { if (v && bz.classList.contains('on') && idle()) n?.click(); bz.style.display = v ? 'none' : ''; }   // (style, not hidden: the switch's own display rule would win over the attribute)
    if (n) { const m = view(MODES[0]), sp = n.querySelector('span'); if (sp) sp.textContent = m.short; n.setAttribute('aria-label', m.name + '. ' + m.line); }
    box.classList.toggle('one-queue', v); draw(true); dispatchEvent(new Event('resize'));   // resize: the menu re-measures its highlight
    try { localStorage.setItem('rs-one-queue', v ? '1' : '0'); } catch (e) { }
  }
  // asked from the lobby: a little after the page is up, then once a minute while the home screen is showing and idle
  let answered = false;
  const askQueue = async () => { try { if (document.hidden || !idle() || !MN()?.ME?.id) return; const q = await PL()?.ranked?.status?.(); if (q && typeof q.oneQueue === 'boolean') { answered = true; setOne(q.oneQueue); } } catch (e) { } };
  // the last known answer at once (so the picker does not start as two queues and then merge), then the lobby's own word:
  // every 2 s until it has answered once (the first try can come before the sign-in is known), then once a minute
  try { if (localStorage.getItem('rs-one-queue') === '1') setTimeout(() => setOne(true), 0); } catch (e) { }
  const firstAsk = setInterval(() => { if (answered) clearInterval(firstAsk); else askQueue(); }, 2000); setInterval(askQueue, 60000);
  window.__modes = { set, get: () => current().id, list: MODES, one: () => oneQueue, setOne, askQueue };
  box.addEventListener('click', () => setTimeout(draw, 0));
  new MutationObserver(label).observe(btn, { childList: true, subtree: true, characterData: true });
  addEventListener('keydown', e => {
    const k = K(); if (!k || k.waiting() || k.typingIn(e) || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (window.__hub?.on || root.classList.contains('ingame') || root.classList.contains('panel-open') || $('#overlay')?.children.length || !idle()) return;
    const n = /^Digit([1-5])$/.exec(e.code); if (n && SHOWN[+n[1] - 1] && set(SHOWN[+n[1] - 1].id)) e.preventDefault();
  });
  // start where you left off
  let last = ''; try { last = localStorage.getItem('rs-mode') || ''; } catch (e) { }
  const first = box.querySelector(`[data-mode="${last}"]`);
  const begin = () => { if (first && !first.classList.contains('on')) first.click(); draw(true); dispatchEvent(new Event('resize')); };   // resize: the menu re-measures its highlight
  if (document.readyState === 'complete') setTimeout(begin, 0); else addEventListener('load', () => setTimeout(begin, 0));
  setTimeout(begin, 1200);   // once more after the menu's load-in has laid the switch out
}

// ---------------------------------------------------------------- the Practice tab: one panel, one click per drill
const pick = { blitz: false };
try { pick.blitz = !!JSON.parse(localStorage.getItem('rs-practice-pick') || '{}').blitz; } catch (e) { }
const bestOf = (name, blitz) => { let v = 0; try { v = +(localStorage.getItem('rs-best-' + (blitz && name === 'Free run' ? 'Blitz' : name + (blitz ? ' + Blitz' : ''))) || 0); } catch (e) { } return v; };
function practicePanel(base) {
  const head = (/^<div class="ph">[\s\S]*?<\/div>/.exec(base) || [''])[0];
  const recent = (/<div class="lbl-s" style="margin:22px 0 10px">Recent runs[\s\S]*$/.exec(base) || [''])[0].replace('Recent runs · kept on this device only', 'Recent runs').replace('style="margin:22px 0 10px"', 'style="margin:22px 0 10px" data-recent');
  return head + `<div class="pr-grid">${DRILLS.map(n => { const b = bestOf(n, pick.blitz); return `<button type="button" class="pr-card" data-practice-go="${n}"><b>${n}</b><small>${b ? 'Best ' + b.toLocaleString() + ' m' : 'Not run yet'}</small></button>`; }).join('')}</div>
    <div class="srow t pr-blitz"><span>Blitz speed</span><button class="tog${pick.blitz ? ' on' : ''}" data-practice-speed aria-label="Blitz speed"></button></div>` + recent;   // qpage (owner, 25 Nov): the Levels block is gone
}
function wire() {
  const panels = MN()?.PANELS; if (!panels) return false; if (panels.practice.__fable) return true;
  const base = panels.practice; panels.practice = () => practicePanel(base()); panels.practice.__fable = true; return true;
}
if (!wire()) { const t = setInterval(() => { if (wire()) clearInterval(t); }, 50); }
// The tab opens the panel (it used to start a free run at once and show a fly-out on hover).
document.addEventListener('click', e => {
  const tab = e.target.closest('[data-open="practice"]');
  if (tab) { e.preventDefault(); e.stopImmediatePropagation(); if (!PL() || PL().state() === 'idle') MN()?.openPanel('practice'); return; }
  const go = e.target.closest('[data-practice-go]');
  if (go) { e.preventDefault(); e.stopImmediatePropagation(); if (PL() && PL().state() === 'idle') { MN()?.closePanel(); PL().practice(go.dataset.practiceGo, { blitz: pick.blitz }); } return; }
  const speed = e.target.closest('[data-practice-speed]');
  if (speed) { e.preventDefault(); e.stopImmediatePropagation(); pick.blitz = !pick.blitz; try { localStorage.setItem('rs-practice-pick', JSON.stringify(pick)); } catch (x) { } MN()?.openPanel('practice', true); }
}, true);
