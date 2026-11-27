// radio-core.js: the parts of the radio that touch no page (link checks, embed addresses, the stations file).
// Pure functions, so node tests run them directly. radio.js is the panel and the two players.
//
// A link is DATA: it is parsed, checked against the real YouTube / SoundCloud hosts and id shapes, and only the ids
// that passed are used to build a NEW address. The text the player pasted is never put into the page or a URL as-is.

export const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
export const SC_HOSTS = new Set(['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com']);
export const YT_VIDEO = /^[A-Za-z0-9_-]{11}$/;
// Playlist ids: PL (playlists), OLAK5uy_ (albums), UU (a channel's uploads), FL, RD (mixes). Liked lists (LL) are private.
export const YT_LIST = /^(?:PL|OL|UU|FL|RD)[A-Za-z0-9_-]{10,62}$/;
const SC_SEG = /^[A-Za-z0-9_-]{1,100}$/;
const SC_SECRET = /^s-[A-Za-z0-9]{3,40}$/;
// soundcloud.com/<this> is a site page, not an artist
const SC_RESERVED = new Set(['discover', 'search', 'stream', 'you', 'upload', 'settings', 'pages', 'terms-of-use', 'charts', 'messages', 'notifications', 'people', 'tags', 'feed', 'signin', 'login', 'logout', 'imprint', 'jobs', 'mobile', 'popular', 'connect', 'oauth', 'player', 'widget', 'api', 'apps', 'premium', 'go', 'artists', 'creators', 'for', 'help']);
export const MAX_LINK = 400;

const no = reason => ({ ok: false, reason });

/** Check one pasted or configured link. Returns { ok, kind, ... } or { ok: false, reason } (a short sentence for the player). */
export function parseLink(input, depth = 0) {
  if (typeof input !== 'string') return no('Paste a YouTube or SoundCloud link.');
  const s = input.trim();
  if (!s) return no('Paste a YouTube or SoundCloud link.');
  if (s.length > MAX_LINK) return no('That link is too long.');
  // nothing but a plain URL: no spaces, quotes, angle brackets, backslashes or control characters (so no pasted HTML)
  if (/[\s"'<>`\\{}|^\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(s)) return no('Paste only the link (no embed code or spaces).');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(s);
  let text = s;
  if (scheme) {
    const sc = scheme[1].toLowerCase();
    if (sc !== 'https' && sc !== 'http') return no('Only YouTube and SoundCloud links work here.');
    if (!/^https?:\/\//i.test(s)) return no('That is not a web link.');
  } else {
    if (s.startsWith('/') || s.startsWith('.')) return no('Only YouTube and SoundCloud links work here.');
    text = 'https://' + s;
  }
  let u; try { u = new URL(text); } catch { return no('That is not a web link.'); }
  if (u.username || u.password) return no('Only YouTube and SoundCloud links work here.');
  if (u.port) return no('Only YouTube and SoundCloud links work here.');
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (YT_HOSTS.has(host)) return parseYouTube(u, host);
  if (SC_HOSTS.has(host)) return parseSoundCloudPage(u);
  if (host === 'api.soundcloud.com') return parseSoundCloudApi(u);
  if (host === 'w.soundcloud.com' && depth === 0) {   // a pasted widget address: check the link inside it
    if (u.pathname.replace(/\/+$/, '') !== '/player') return no('That SoundCloud link is not a track, playlist or artist.');
    const inner = u.searchParams.get('url');
    const r = inner ? parseLink(inner, 1) : no('That SoundCloud link is not a track, playlist or artist.');
    return r.ok && r.kind === 'soundcloud' ? r : no('That SoundCloud link is not a track, playlist or artist.');
  }
  if (host === 'on.soundcloud.com') return no('Open that short SoundCloud link once and paste the full address.');
  return no('Only YouTube and SoundCloud links work here.');
}

function parseYouTube(u, host) {
  const parts = u.pathname.split('/').filter(Boolean);
  let video = null, list = u.searchParams.get('list');
  if (host === 'youtu.be') video = parts[0] || null;
  else if (parts[0] === 'watch') video = u.searchParams.get('v');
  else if (['embed', 'live', 'shorts', 'v'].includes(parts[0]) && parts[1] && parts[1] !== 'videoseries') video = parts[1];
  else if (parts[0] === 'playlist' || (parts[0] === 'embed' && parts[1] === 'videoseries')) video = null;
  else if (parts.length === 0 && list) video = null;
  else return no('That YouTube link is not a video, live stream or playlist.');
  if (video != null && !YT_VIDEO.test(video)) return no('That YouTube video id does not look right.');
  if (list != null && list !== '' && !YT_LIST.test(list)) {
    if (!video) return no('That YouTube playlist id does not look right.');
    list = null;   // a watch link with an odd list: keep just the video
  }
  if (!list) list = null;
  if (!video && !list) return no('That YouTube link is not a video, live stream or playlist.');
  const q = new URLSearchParams(); if (video) q.set('v', video); if (list) q.set('list', list);
  const canonical = video ? `https://www.youtube.com/watch?${q}` : `https://www.youtube.com/playlist?list=${list}`;
  return { ok: true, kind: 'youtube', video, list, canonical };
}

function parseSoundCloudPage(u) {
  const parts = u.pathname.split('/').filter(Boolean);
  if (!parts.length || parts.length > 4) return no('That SoundCloud link is not a track, playlist or artist.');
  if (!parts.every(p => SC_SEG.test(p))) return no('That SoundCloud link does not look right.');
  if (SC_RESERVED.has(parts[0].toLowerCase())) return no('That SoundCloud link is not a track, playlist or artist.');
  let ok = false, set = false;
  if (parts.length === 1) ok = true;                                                     // an artist (their tracks)
  else if (parts.length === 2) { ok = parts[1] !== 'sets'; set = false; }                // a track (or tracks/albums/popular-tracks/likes pages)
  else if (parts.length === 3) { if (parts[1] === 'sets') { ok = true; set = true; } else ok = SC_SECRET.test(parts[2]); }   // a playlist, or a private track link
  else { ok = parts[1] === 'sets' && SC_SECRET.test(parts[3]); set = ok; }               // a private playlist link
  if (!ok) return no('That SoundCloud link is not a track, playlist or artist.');
  const canonical = 'https://soundcloud.com/' + parts.join('/');
  return { ok: true, kind: 'soundcloud', url: canonical, canonical, multi: set || parts.length === 1 || ['tracks', 'albums', 'popular-tracks', 'likes', 'reposts'].includes(parts[1]) };
}

function parseSoundCloudApi(u) {
  const m = /^\/(tracks|playlists|users)\/(\d{1,15})\/?$/.exec(u.pathname);
  if (!m) return no('That SoundCloud link is not a track, playlist or artist.');
  const canonical = `https://api.soundcloud.com/${m[1]}/${m[2]}`;
  return { ok: true, kind: 'soundcloud', url: canonical, canonical, multi: m[1] !== 'tracks' };
}

/** The YouTube player's address (built from checked ids only). Parameters as on developers.google.com/youtube/player_parameters. */
export function youtubeSrc(link, { origin, host = 'www.youtube.com', autoplay = true } = {}) {
  if (!link || link.kind !== 'youtube') throw Error('not a youtube link');
  if (host !== 'www.youtube.com' && host !== 'www.youtube-nocookie.com') throw Error('bad host');
  const q = new URLSearchParams({ enablejsapi: '1', autoplay: autoplay ? '1' : '0', playsinline: '1', disablekb: '1' });
  if (origin && /^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(origin)) q.set('origin', origin);
  if (link.list) { q.set('list', link.list); q.set('listType', 'playlist'); }
  return `https://${host}/embed/${link.video ? link.video : 'videoseries'}?${q}`;
}

/** The SoundCloud widget's address. Parameters as on developers.soundcloud.com/docs/api/html5-widget. */
export function soundcloudSrc(link, { autoplay = true } = {}) {
  if (!link || link.kind !== 'soundcloud') throw Error('not a soundcloud link');
  const q = new URLSearchParams({ url: link.url, auto_play: autoplay ? 'true' : 'false', buying: 'false', download: 'false', sharing: 'false', show_artwork: 'true', show_user: 'true' });
  return `https://w.soundcloud.com/player/?${q}`;
}

export const MODES = ['visible', 'pause', 'unload'];
const cleanName = (n, i) => String(n ?? '').replace(/[\u0000-\u001f\u007f-\u009f<>]/g, '').trim().slice(0, 40) || `Station ${i + 1}`;

/** Read stations.json (already parsed). Bad entries are dropped with a warning, never thrown. */
export function readStations(json) {
  const warnings = [], out = [];
  const j = json && typeof json === 'object' ? json : {};
  const kinds = { youtube: j.kinds?.youtube !== false, soundcloud: j.kinds?.soundcloud === true };
  const duringRanked = MODES.includes(j.duringRanked) ? j.duringRanked : 'unload';
  const duringPractice = MODES.includes(j.duringPractice) ? j.duringPractice : 'visible';
  const youtubeHost = j.youtubeHost === 'www.youtube-nocookie.com' ? 'www.youtube-nocookie.com' : 'www.youtube.com';
  const list = Array.isArray(j.stations) ? j.stations.slice(0, 12) : [];
  list.forEach((s, i) => {
    if (!s || typeof s !== 'object') { warnings.push(`station ${i + 1}: not an entry`); return; }
    const name = cleanName(s.name, i);
    const kind = s.kind === 'youtube' || s.kind === 'soundcloud' ? s.kind : null;
    if (!kind) { warnings.push(`${name}: kind must be youtube or soundcloud`); return; }
    const many = Array.isArray(s.links) && s.links.length > 0;   // "links": [...] = several lists for one station (radio.js picks one at Play); else the one "link"
    if (s.placeholder === true && !s.link && !many) { out.push({ name, kind, placeholder: true, link: null }); return; }
    const links = [];
    for (const one of many ? s.links.slice(0, 8) : [s.link]) {
      const r = parseLink(one);
      if (!r.ok) { warnings.push(`${name}: ${r.reason}`); continue; }
      if (r.kind !== kind) { warnings.push(`${name}: the link is ${r.kind}, the entry says ${kind}`); continue; }
      if (!links.some(x => x.canonical === r.canonical)) links.push(r);
    }
    if (!links.length) return;
    if (!kinds[kind]) { warnings.push(`${name}: ${kind} is switched off in stations.json`); return; }
    out.push({ name, kind, placeholder: false, link: links[0], links });
  });
  // showVideo: false (default, the owner's decision of 18 Nov 2026) keeps the player frame out of sight; true shows it at 200 x 200
  return { stations: out, warnings, kinds, duringRanked, duringPractice, youtubeHost, showVideo: j.showVideo === true };
}

/** What the player keeps on this device (localStorage 'rs-radio'): on, volume, station, their own link (re-checked on read).
 *  The station is remembered by its link ("at"), not by its place in the list, so the owner can reorder stations.json
 *  without moving returning players to another station (R24, 18 Nov 2026: Drum and bass became the first station).
 *  "station" is still written: -1 means "My link"; for a list station radio.js looks "at" up in the list. */
export function readSaved(raw, kinds = { youtube: true, soundcloud: false }) {
  let j = {}; try { j = JSON.parse(raw || '{}') || {}; } catch { j = {}; }
  const vol = Number(j.volume);
  const my = typeof j.my === 'string' ? parseLink(j.my) : null;
  return {
    on: j.on === true,
    volume: Number.isFinite(vol) ? Math.max(0, Math.min(100, Math.round(vol))) : 60,
    station: Number.isInteger(j.station) && j.station >= -1 && j.station < 12 ? j.station : 0,
    at: typeof j.at === 'string' && j.at.length <= MAX_LINK && /^https:\/\/[\x21-\x7e]+$/.test(j.at) ? j.at : null,
    my: my && my.ok && kinds[my.kind] ? my : null
  };
}
export const writeSaved = s => JSON.stringify({ on: !!s.on, volume: s.volume, station: s.station, at: typeof s.at === 'string' ? s.at : null, my: s.my ? s.my.canonical : null });

/** The Content-Security-Policy parts the site needs for the radio (for the release builder). */
export const CSP = {
  'script-src': ['https://www.youtube.com', 'https://w.soundcloud.com'],
  'frame-src': ['https://www.youtube.com', 'https://www.youtube-nocookie.com', 'https://w.soundcloud.com']
};
