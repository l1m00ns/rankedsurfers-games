// version-watch.js (main chat, 18 Nov 2026, after the release). Owner: "force refresh players if you know how to do that
// without refresh looping". A page that stays open after a new site version went live keeps running the OLD files (and
// the old release's paths answer 410 from then on). This module notices the new version and reloads the page ONCE, at a
// moment that costs the player nothing.
//   - which version am I: the release id in this file's own address (/game/releases/<20 hex>/version-watch.js). On the
//     local preview there is no such id: the module does nothing.
//   - which version is live: the home page (/) names it; asked without the browser cache, about every 2 minutes and when
//     the tab is looked at again. No new server route.
//   - when to reload: only while the player is idle on the home screen: not in a match, a search, a practice run, the
//     walk-around lobby, with a panel or a card open, or while typing. Until then a small note says an update is ready.
//   - never a loop: the id it reloaded for is kept for this tab (sessionStorage). If the page comes back and is STILL not
//     that version (a cache in between), it does not reload again: it shows a note with a Reload button instead.
const MY = (/\/game\/releases\/([0-9a-f]{20})\//.exec(import.meta.url) || [])[1] || '';
const KEY = 'rs-reloaded-for', EVERY = 120000;
const W = window.__versionWatch = { my: MY, live: '', pending: '', checks: 0, reloads: 0, note: null };
const idle = () => {
  const P = window.__play, root = document.documentElement, a = document.activeElement;
  if (!P || P.state() !== 'idle') return false;
  if (window.__hub?.on || root.classList.contains('ingame') || root.classList.contains('panel-open')) return false;
  if (document.getElementById('overlay')?.children.length || window.__game?.viewer) return false;
  if (a && a.matches && a.matches('input, textarea, select, [contenteditable="true"]')) return false;
  return true;
};
function note(text, button) {
  if (!W.note) { const n = W.note = document.createElement('div'); n.className = 'version-note glass'; n.setAttribute('role', 'status');
    n.style.cssText = 'position:fixed;left:50%;top:max(14px,env(safe-area-inset-top));transform:translateX(-50%);z-index:60;padding:10px 16px;border-radius:999px;font:600 14px/1.2 system-ui,sans-serif;display:flex;gap:12px;align-items:center;max-width:calc(100vw - 32px)';
    document.body.appendChild(n); }
  W.note.textContent = text;
  if (button) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm gold'; b.textContent = 'Reload'; b.addEventListener('click', () => location.reload()); W.note.appendChild(b); }
}
function act() {
  if (!W.pending || W.pending === MY) return;
  let done = ''; try { done = sessionStorage.getItem(KEY) || ''; } catch (e) { }
  if (done === W.pending) { note('A new version is ready.', true); return; }   // already reloaded once for this version and still old: no second automatic reload
  if (!idle()) { note('Update ready. It loads when you are back on the home screen.'); return; }
  try { sessionStorage.setItem(KEY, W.pending); } catch (e) { note('A new version is ready.', true); return; }   // no way to remember = no automatic reload
  W.reloads++; location.reload();
}
async function check() {
  if (!MY) return 'no id';
  W.checks++;
  try {
    const r = await fetch('/?v=' + Date.now().toString(36), { cache: 'no-store', credentials: 'omit' }); if (!r.ok) return 'http ' + r.status;
    const id = (/\/game\/releases\/([0-9a-f]{20})\//.exec(await r.text()) || [])[1] || ''; if (!id) return 'no id on the home page';
    W.live = id; if (id !== MY) { W.pending = id; act(); return 'newer: ' + id; }
    return 'current';
  } catch (e) { return 'offline'; }
}
W.check = check; W.act = act; W.idle = idle;
if (MY) {
  setTimeout(check, 45000 + Math.random() * 30000);
  setInterval(() => { if (!document.hidden) check(); }, EVERY + Math.random() * 20000);
  setInterval(() => { if (W.pending) act(); }, 4000);   // waiting for the idle moment
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}
