// A word on screen when the floor turns (owner, 2026-11-14: "a little cool animation or shake when the floor is lava,
// nothing that pauses the game"). The game decides when (StormMoments) and jolts the camera; this page slides a banner
// across and the run goes on. Lava and flood stretches are still switched off unless the address says ?hazards=on.
//   hazard      { kind: 'lava' | 'flood', on: true }
// (The "Perfect!" words for near-missed coins were removed again the same day: the owner did not want them.)
const root = document.documentElement;
let layer = null;
function host() {
  if (!layer) { layer = document.createElement('div'); layer.id = 'moments'; layer.setAttribute('aria-hidden', 'true'); document.body.appendChild(layer); }
  return layer;
}
function hazard(m) {
  if (!root.classList.contains('ingame')) return;
  const h = host(); h.querySelector('.mo-floor')?.remove(); if (!m.on) return;
  const el = document.createElement('div'); el.className = 'mo-floor ' + (m.kind === 'flood' ? 'flood' : 'lava');
  el.innerHTML = `<b>${m.kind === 'flood' ? 'The flood is coming' : 'The floor is lava'}</b><span>Get up high</span>`;
  h.appendChild(el); setTimeout(() => el.remove(), 2600);
}
const fromGame = e => e.source === window || (e.origin === location.origin && !!e.source && e.source === document.getElementById('game')?.contentWindow);   // 18 Nov hotfix: on the real site the game is in its own frame
addEventListener('message', e => {
  if (!fromGame(e)) return; const m = e.data && e.data.source === 'ranked-game' && e.data.event; if (!m) return;
  if (m.type === 'hazard') hazard(m);
});
// for checks: window.__moments.floor('lava')
window.__moments = { floor: kind => hazard({ kind, on: true }) };
