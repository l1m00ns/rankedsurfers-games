// mobile.js (R16, 17 Nov): what a phone needs beyond mobile.css. Swipes in a run are NOT made here: the Storm build reads
// touches itself (Game.HandleControls, the old swipe game's own code: RecordInput + HandleSwipe, the same call the keys
// make), so a swipe takes the keyboard's path inside the game, with no page step in between. This file only keeps the
// browser out of the way and the fields in view:
//   - no context menu / callout on a long press on the game, no Safari pinch gesture on the page;
//   - the on-screen keyboard: --kb (its height) and html.kb-open while it is up (visualViewport), and a focused field is
//     scrolled into view inside its panel.
// It adds listeners only; it replaces no browser function (the live page-integrity check looks for replaced natives).
const root = document.documentElement;
const world = document.getElementById('world');
world?.addEventListener('contextmenu', (e) => e.preventDefault());
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });   // Safari pinch
const vv = window.visualViewport;
const typing = () => { const a = document.activeElement; return !!(a && a.matches && a.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, [contenteditable="true"]')); };
function keyboard() {
  if (!vv) return;
  const kb = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
  root.style.setProperty('--kb', kb + 'px');
  root.classList.toggle('kb-open', kb > 80 && typing());
}
vv?.addEventListener('resize', keyboard); vv?.addEventListener('scroll', keyboard);
document.addEventListener('focusin', (e) => {
  if (!typing()) return;
  keyboard();
  // after the keyboard has come up: the field into view inside its scrolling panel (fixed boxes follow --kb in mobile.css)
  setTimeout(() => { keyboard(); try { e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { } }, 350);
});
document.addEventListener('focusout', () => setTimeout(keyboard, 50));
