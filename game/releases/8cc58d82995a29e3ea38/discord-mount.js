// discord-mount.js (R16, from discord/page/INTEGRATE.md): the Discord bits of the menu, ONLY while features.js
// `discord` is on (off until the Discord bot Worker and the lobby's Discord part are deployed). Off: nothing loads.
//   1. Profile settings: the "Discord" card (discord/discord-entry.js) under the profile card, signed in only.
//   3. Sign-in card: "Forgot your password? Reset it with Discord" -> /reset-password.
// (2. account-notice notifications are drawn by menu.js noteRow always: they are the player's warning that someone
//  linked or reset the account. 4. Discord badges: badges.js, behind the same switch.)
// The two pages (/link-discord, /reset-password) are discord/*.html; the site must serve them at those two root paths
// (dev-server.mjs does), with /discord-pages.js and /discord-pages.css. Nothing may be put at /discord/* on the site:
// that path is the bot Worker's.
import { on } from './features.js';
// The local mirror has no Discord bot or lobby part. Ask the local server once instead of drawing buttons that lead to a
// page this server does not serve (the old reset link did exactly that on the sign-in card).
let localNoDiscord = false;
if (['127.0.0.1', 'localhost'].includes(location.hostname)) {
  try { const j = await fetch('/__local/info', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null); localNoDiscord = j?.localPreview === true && j.discord === false; } catch {}
}
if (on('discord') && !localNoDiscord) {
  const { discordEntry } = await import('./discord/discord-entry.js');
  let adding = false, scheduled = false;
  const profileCard = async () => {
    const p = document.getElementById('panel');
    if (adding || !p || p.dataset.id !== 'profile' || !window.__menu?.ME?.id || p.querySelector('.discord-entry')) return;
    adding = true;
    try { const card = await discordEntry();
      // local preview on this PC: say plainly that Discord is not connected here (a real site has no /__local/info: 404)
      if (['127.0.0.1', 'localhost'].includes(location.hostname)) { const j = await fetch('/__local/info').then((r) => r.ok ? r.json() : null).catch(() => null); if (j && j.localPreview === true && j.discord === false) { const n = document.createElement('p'); n.className = 'lbl-s discord-local'; n.textContent = 'Local preview: Discord is not connected on this PC.'; card.append(n); } }
      if (p.dataset.id === 'profile' && !p.querySelector('.discord-entry')) (p.querySelector('.profile-identity') || p.lastElementChild)?.after(card); }
    finally { adding = false; }
  };
  const signinLink = () => {
    const card = document.querySelector('#signin .signin'); if (!card || card.querySelector('.discord-reset')) return;
    const p = document.createElement('p'); p.className = 'lbl-s discord-reset';
    const a = document.createElement('a'); a.href = '/reset-password'; a.textContent = 'Forgot your password? Reset it with Discord';
    p.append(a); card.append(p);
  };
  // One check per frame at most: the panel and the sign-in card redraw often, and the old observer ran two DOM lookups on
  // every single mutation of the whole page while the lobby loaded.
  const sync = () => { if (scheduled) return; scheduled = true; requestAnimationFrame(() => { scheduled = false; profileCard(); signinLink(); }); };
  new MutationObserver(sync).observe(document.body, { childList: true, subtree: true });
  sync();
}
