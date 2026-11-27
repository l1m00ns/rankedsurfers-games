// signin.js: the sign-in and sign-up page, in the menu's own look (glass card, gold button, the same fields). It shows
// whenever the lobby says you are signed out (401), and goes away once you are in. The lobby's own rules: sign-up
// name 3-16 letters, numbers or underscores; sign-in name 3-20; password 8-128. The Turnstile check shows only when
// the lobby's /api/config gives a site key (never on the local staging).
import { S, signIn, signUp } from './session.js';
import { on } from './features.js';
// R34 paid unban (switch paidUnban, off by default): loaded only when on; off, this page is today's
const paidUnban = () => import('./paid-unban.js');
let returned = false;

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const root = document.documentElement;
let tab = 'in', busy = false, note = '', token = '', widget = null;

function html() {
  const up = tab === 'up';
  return `<section class="signin glass" role="dialog" aria-modal="true" aria-label="${up ? 'Create account' : 'Sign in'}">
    <div class="si-brand"><b>Reverse Surfers</b></div>
    <div class="tabs si-tabs"><button type="button" class="${up ? '' : 'on'}" data-si-tab="in">Sign in</button><button type="button" class="${up ? 'on' : ''}" data-si-tab="up">Create account</button></div>
    <form id="si-form" class="si-form" novalidate>
      <label class="lbl-s" for="si-name">Name</label>
      <label class="field"><input id="si-name" name="username" autocomplete="username" maxlength="${up ? 16 : 20}" spellcheck="false" autocapitalize="off" required></label>
      ${up ? '<p class="si-rule">3–16 letters, numbers or underscores.</p>' : ''}
      <label class="lbl-s" for="si-pass">Password</label>
      <label class="field"><input id="si-pass" type="password" name="password" autocomplete="${up ? 'new-password' : 'current-password'}" maxlength="128" required></label>
      ${up ? '<p class="si-rule">At least 8 characters.</p>' : ''}
      ${up && S.config?.turnstileSiteKey ? '<div id="si-check" class="si-check"></div>' : ''}
      <p class="si-note${note ? ' on' : ''}" role="alert">${esc(note)}</p>
      <button class="btn gold si-go" type="submit"${busy ? ' disabled' : ''}>${busy ? (up ? 'Creating…' : 'Signing in…') : (up ? 'Create account' : 'Sign in')}</button>
    </form></section>`;
}
function draw(keep) {
  let host = $('#signin');
  if (!host) { host = document.createElement('div'); host.id = 'signin'; document.body.appendChild(host); }
  const name = $('#si-name')?.value || '';
  host.innerHTML = html();
  if (keep) $('#si-name').value = name;
  if (tab === 'up' && S.config?.turnstileSiteKey) turnstile();
  setTimeout(() => (name && keep ? $('#si-pass') : $('#si-name'))?.focus(), 30);
}

// Cloudflare Turnstile, loaded only when the lobby asks for it (it gives a site key)
function turnstile() {
  token = '';
  const put = () => { try { widget = window.turnstile.render('#si-check', { sitekey: S.config.turnstileSiteKey, action: 'signup',   // 19 Nov, CRITICAL: the lobby only takes a check made for the action "signup" (as the old site sent); without it EVERY sign-up was refused ("Security check expired or failed") since the release
      callback: (t) => { token = t; }, 'expired-callback': () => { token = ''; }, 'error-callback': () => { token = ''; } }); } catch (e) { /* shown again on the next try */ } };
  if (window.turnstile) return put();
  if (!document.getElementById('cf-turnstile')) {
    const s = document.createElement('script'); s.id = 'cf-turnstile'; s.async = true;
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.onload = put; document.head.appendChild(s);
  }
}

export function showSignIn(message) {
  note = message || ''; busy = false;
  root.classList.add('signed-out');
  draw();
  if (on('paidUnban') && !returned && /[?&]paid_unban=/.test(location.search)) {   // back from the unban card checkout
    returned = true;
    paidUnban().then((m) => m.returnNote()).then((t) => { if (t && $('#si-form')) { note = t; const n = $('.si-note'); if (n) { n.textContent = t; n.classList.add('on'); } } }).catch(() => {});
  }
}
export function hideSignIn() { root.classList.remove('signed-out'); $('#signin')?.remove(); note = ''; }

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-si-tab]'); if (!t) return;
  tab = t.dataset.siTab; note = ''; draw(true);
});
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'si-form') return;
  e.preventDefault(); if (busy) return;
  const name = $('#si-name').value.trim(), password = $('#si-pass').value, up = tab === 'up';
  const button = (b) => { busy = b; const g = $('.si-go'); if (g) { g.disabled = b; g.textContent = b ? (up ? 'Creating…' : 'Signing in…') : (up ? 'Create account' : 'Sign in'); } };
  const fail = (text) => { note = text; button(false); const n = $('.si-note'); if (n) { n.textContent = text; n.classList.add('on'); } };
  if (!(up ? /^[A-Za-z0-9_]{3,16}$/ : /^[A-Za-z0-9_]{3,20}$/).test(name)) return fail(up ? 'Use 3–16 letters, numbers or underscores.' : 'Enter your name.');
  if (password.length < 8 || password.length > 128) return fail(up ? 'Use at least 8 characters.' : 'Enter your password.');
  if (up && S.config?.turnstileSiteKey && !token) return fail('Please complete the check.');
  note = ''; button(true); $('.si-note')?.classList.remove('on');
  try { if (up) await signUp(name, password, token || undefined); else await signIn(name, password); hideSignIn(); }
  catch (err) {
    if (widget !== null && window.turnstile) { try { window.turnstile.reset(widget); } catch (x) { /* gone */ } token = ''; }
    if (!up && on('paidUnban') && err.status === 403 && err.data?.code === 'BANNED' && err.data.unban?.ticket) {   // banned, with an unban offer
      try { const m = await paidUnban(); button(false); m.showBanned(err.data.unban, name, (t) => showSignIn(t)); return; } catch (x) { /* show today's message */ }
    }
    fail(err.message);
  }
});

S.on('signed-out', () => showSignIn());
