// The "Link Discord" entry for the menu's Profile settings, and the renderer for the lobby's "account-notice"
// notifications. Stand-alone: the menu builder imports it (see INTEGRATE.md); nothing here edits the menu.
//   import { discordEntry, accountNoticeText } from './discord-entry.js';
//   el.append(await discordEntry());            // a card: "Discord: linked to X" / "Link Discord", opens /link-discord
//   accountNoticeText(note)                     // -> {title, text} as plain strings for a notification with kind 'account-notice'
// All server text is set with textContent (a Discord name is typed by a player).

export async function discordStatus(fetchImpl = (...a) => fetch(...a)) {
  try {
    const r = await fetchImpl((globalThis.RS_URL || (p => p))('/api/discord'), { credentials: 'include', cache: 'no-store' });
    if (r.status === 401) return { signedIn: false };
    if (!r.ok) return { signedIn: true, error: true };
    return { signedIn: true, ...(await r.json()) };
  } catch { return { signedIn: true, error: true }; }
}

export async function discordEntry({ doc = document, fetchImpl } = {}) {
  const s = await discordStatus(fetchImpl);
  const card = doc.createElement('div');
  card.className = 'card discord-entry';
  const h = doc.createElement('h3'); h.textContent = 'Discord';
  const p = doc.createElement('p'); p.className = 'lbl-s';
  const a = doc.createElement('a'); a.className = 'btn sm'; a.href = '/link-discord';
  if (!s.signedIn) { p.textContent = 'Sign in to link Discord.'; a.hidden = true; }
  else if (s.error) { p.textContent = 'Discord status not available right now.'; a.textContent = 'Open'; }
  else if (s.linked) { p.textContent = 'Linked to ' + s.discordName + '.'; a.textContent = 'Manage'; }
  else { p.textContent = 'Show your rank in the server, get the booster badge, and reset your password through Discord.'; a.textContent = 'Link Discord'; }
  card.append(h, p, a);
  return card;
}

/** A notification of kind 'account-notice' (payload {title, text}) as plain strings, capped. */
export function accountNoticeText(note) {
  let p = note && note.payload;
  if (typeof p === 'string') { try { p = JSON.parse(p); } catch { p = null; } }
  return { title: String(p?.title || 'Account notice').slice(0, 80), text: String(p?.text || '').slice(0, 400) };
}
