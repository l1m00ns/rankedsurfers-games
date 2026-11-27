// i18n.js (R55, 21 Nov 2026; owner: "make it so that the website goes to french if the user is detected as french or maybe
// some type of thing that lets you change language"). English and French.
//
// How it works. The page's source stays in English (every anchor in release/make.mjs keeps matching). This module keeps
// the French words (i18n-fr.js: an exact-match table keyed by the English text, plus a few patterns for sentences that hold
// a number or a name) and translates what is DRAWN: text nodes and the attributes placeholder / aria-label / title / alt.
// A MutationObserver translates everything the page draws later, before the browser paints (no flash of English). The
// English of each node is remembered, so switching language takes effect at once with no reload, in both directions.
//   - Language: the saved choice (Settings -> Language, kept in the same place as the other preferences: localStorage
//     'rs-keys', key "lang") wins; with none saved it is French when the browser's first language starts with "fr".
//   - Only behind the page switch features.js "french". Off: this module does nothing at all.
//   - Never translated: player names, chat text, anything inside [data-no-i18n] or [translate=no] (SKIP below).
//   - Text that comes from the server (lobby errors, notices) is NOT changed there: the same exact-match table holds the
//     known sentences; anything not in the table stays English.
//   window.__i18n = { lang(), set(l), t(en), en(fr), on(fn) }
import { on as feature } from './features.js';
import { FR, PATTERNS } from './i18n-fr.js';

const ENABLED = feature('french');
const KEY = 'rs-keys';
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}').lang; return v === 'fr' || v === 'en' ? v : ''; } catch (e) { return ''; } };
const detect = () => { try { const l = (navigator.languages && navigator.languages[0]) || navigator.language || ''; return /^fr(?![a-z])/i.test(l) ? 'fr' : 'en'; } catch (e) { return 'en'; } };
let lang = ENABLED ? (read() || detect()) : 'en';
const listeners = [];

// ---- the words
const TABLE = new Map(Object.entries(FR));
let BACK = null;   // French -> English, for the few places where the page reads its own text back (modes.js)
const cache = new Map();
const fill = (tpl, m) => tpl.replace(/\$(\d)/g, (_, i) => m[+i] ?? '');
function lookup(s, depth = 0) {
  if (TABLE.has(s)) return TABLE.get(s);
  if (depth < 3 && s.includes(' · ')) {   // "Round 2 vs Bob · 5 min ago": each part on its own first (a name never swallows the time)
    const parts = s.split(' · '), out = parts.map((p) => tr(p, depth + 1));
    if (out.some((p, i) => p !== parts[i])) return out.join(' · ');
  }
  for (const [re, to] of PATTERNS) { const m = re.exec(s); if (m) return typeof to === 'function' ? to(m, (x) => tr(x, depth + 1)) : fill(to, m); }
  if (depth < 3) {   // "Unranked ·", "· Blitz", "Ranked 1v1. Normal or Blitz, by vote.": the pieces on their own
    const lead = /^(·|-|–|—|\+) (.+)$/.exec(s), tail = /^(.+) (·|-|–|—|:)$/.exec(s);
    if (lead) { const r = tr(lead[2], depth + 1); if (r !== lead[2]) return lead[1] + ' ' + r; }
    if (tail) { const r = tr(tail[1], depth + 1); if (r !== tail[1]) return r + ' ' + tail[2]; }
    if (/\. \S/.test(s)) {
      const parts = s.split(/(?<=\.) /), out = parts.map((p) => { let r = tr(p, depth + 1); if (r === p && p.endsWith('.')) { const q = tr(p.slice(0, -1), depth + 1); if (q !== p.slice(0, -1)) r = q + '.'; } return r; });
      if (out.some((p, i) => p !== parts[i])) return out.join(' ');
    }
  }
  return undefined;
}
function tr(s, depth = 0) {   // s: text without outer spaces, inner spaces collapsed
  if (depth === 0 && cache.has(s)) return cache.get(s);
  const r = lookup(s, depth) ?? s;
  if (depth === 0) { if (cache.size > 4000) cache.clear(); cache.set(s, r); }
  return r;
}
const SPLIT = /^(\s*)([\s\S]*?)(\s*)$/;
function translate(raw) {   // any string, keeps its outer spaces
  const m = SPLIT.exec(raw); if (!m[2]) return raw;
  const out = tr(m[2].replace(/\s+/g, ' '));
  return out === m[2] || out === m[2].replace(/\s+/g, ' ') ? raw : m[1] + out + m[3];
}

// ---- the DOM
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'CODE', 'PRE', 'TITLE', 'SVG']);
const SKIP = '[data-no-i18n],[translate="no"],.player-label,.gx-bubble,.hub-bubble,.hub-log li:not(.system),.hub-log li:not(.system) *,.chat-text,.rs-chat-text';
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const textOf = new WeakMap();   // text node -> { en, fr }
const attrOf = new WeakMap();   // element -> { attr: { en, fr } }
const skipped = (el) => { try { return !!(el && (SKIP_TAGS.has(el.tagName) || (el.closest && el.closest(SKIP)))); } catch (e) { return false; } };

function doText(n) {
  const el = n.parentElement; if (!el || skipped(el)) return;
  const o = textOf.get(n), d = n.data;
  if (o && o.fr === d) return;   // our own write
  const fr = translate(d);
  if (fr === d) { if (o) textOf.delete(n); return; }
  textOf.set(n, { en: d, fr }); n.data = fr;
}
const NOATTR = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT']);
const skippedAttr = (el) => { try { return NOATTR.has(el.tagName) || !!(el.closest && el.closest(SKIP)); } catch (e) { return false; } };   // an <input placeholder> is translated; its value never
function doAttr(el, a) {
  if (skippedAttr(el)) return;
  const v = el.getAttribute(a); if (v == null) return;
  let rec = attrOf.get(el); const o = rec && rec[a];
  if (o && o.fr === v) return;
  const fr = translate(v);
  if (fr === v) { if (o) delete rec[a]; return; }
  if (!rec) attrOf.set(el, rec = {}); rec[a] = { en: v, fr }; el.setAttribute(a, fr);
}
function doTree(root) {
  if (root.nodeType === 3) { doText(root); return; }
  if (root.nodeType !== 1) return;
  if (skippedAttr(root)) return;
  for (const a of ATTRS) if (root.hasAttribute(a)) doAttr(root, a);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => n.nodeType === 1 && skippedAttr(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) doText(n); else for (const a of ATTRS) if (n.hasAttribute(a)) doAttr(n, a); }
}
function undoAll() {
  const w = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) { const o = textOf.get(n); if (o && n.data === o.fr) n.data = o.en; textOf.delete(n); }
    else { const rec = attrOf.get(n); if (rec) { for (const a of Object.keys(rec)) if (n.getAttribute(a) === rec[a].fr) n.setAttribute(a, rec[a].en); attrOf.delete(n); } }
  }
}
let observer = null;
function watch() {
  if (observer || typeof MutationObserver === 'undefined') return;
  observer = new MutationObserver((recs) => {
    const fr = lang === 'fr'; let again = false;
    for (const r of recs) {
      if (r.type === 'childList') for (const n of r.addedNodes) { if (fr) doTree(n); if (n.nodeType === 1 && (n.matches('[data-lang]') || n.querySelector('[data-lang]'))) again = true; }
      else if (!fr) continue;
      else if (r.type === 'characterData') doText(r.target);
      else if (r.target.getAttribute(r.attributeName) != null) doAttr(r.target, r.attributeName);
    }
    if (again) mark();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
function mark() {   // the language buttons in Settings
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-lang]').forEach((b) => { const on = b.dataset.lang === lang; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
}
function run() { if (!document.documentElement) return; watch(); mark(); if (lang === 'fr') doTree(document.documentElement); else undoAll(); }

// ---- the choice
function set(l) {
  if (!ENABLED || (l !== 'fr' && l !== 'en')) return;
  const was = lang; lang = l;
  try { if (window.__keys && window.__keys.set) window.__keys.set('lang', l); else { const p = JSON.parse(localStorage.getItem(KEY) || '{}'); p.lang = l; localStorage.setItem(KEY, JSON.stringify(p)); } } catch (e) { }
  if (l !== was) { run(); for (const f of listeners) try { f(l); } catch (e) { } }
  mark();
}
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-lang]'); if (b) set(b.dataset.lang); });
addEventListener('storage', (e) => { if (e.key === KEY && ENABLED) { const l = read() || detect(); if (l !== lang) { lang = l; run(); for (const f of listeners) try { f(l); } catch (x) { } } } });   // another tab changed it
addEventListener('rs-pref', () => mark());   // a Settings panel was drawn again

window.__i18n = {
  enabled: ENABLED,
  lang: () => lang,
  set,
  t: (en) => lang === 'fr' ? translate(String(en)) : String(en),
  en: (txt) => { if (!BACK) { BACK = new Map(); for (const [k, v] of TABLE) if (!BACK.has(v)) BACK.set(v, k); } const m = SPLIT.exec(String(txt)); return BACK.get(m[2]) ?? String(txt); },
  on: (fn) => { listeners.push(fn); },
  // what is still English on screen (for the tests and the coverage crawl): text and attributes with letters that the table did not change
  missing: (root = document.body) => {
    const out = new Set(), seen = (el) => { for (let x = el; x && x.nodeType === 1; x = x.parentElement) { const st = getComputedStyle(x); if (st.display === 'none' || st.visibility === 'hidden') return false; } return true; };
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 3) { const el = n.parentElement, o = textOf.get(n); if (!el || skipped(el) || (o && o.fr === n.data) || !/[A-Za-z]{2,}/.test(n.data) || !seen(el)) continue; out.add(n.data.replace(/\s+/g, ' ').trim()); }
      else if (!skippedAttr(n)) for (const a of ATTRS) { const v = n.getAttribute(a), o = attrOf.get(n); if (v && !(o && o[a] && o[a].fr === v) && /[A-Za-z]{2,}/.test(v) && seen(n)) out.add('[' + a + '] ' + v); }
    }
    return [...out];
  },
};
export const t = (en) => window.__i18n.t(en);
export const current = () => lang;
if (ENABLED) {
  // translate at once, and again when the page has finished its first draw
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', run, { once: true }); watch(); } else run();
  mark();
}
