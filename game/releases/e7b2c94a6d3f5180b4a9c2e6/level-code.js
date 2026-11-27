// Level codes (owner, 2026-11-15: "custom levels"). A track is fully decided by its seed, so a level is a seed, a
// speed, a place and a weather, and it fits in a short text that can be read aloud, typed and checked:
//
//     RS-Y8CMDE2-B-CI-DU
//        |    |  |  |  +-- weather: AN any, SU sunny, DA dawn, MI mist, RA rain, ST storm, SN snow, FR frost,
//        |    |  |  |               SE sunset, DU dusk, NI night, AU aurora
//        |    |  |  +----- place:   AN any, ME meadow, CI city, HA harbour, MO mountains, DE desert, WO works
//        |    |  +-------- speed:   N normal, B blitz
//        |    +----------- two check characters
//        +---------------- the seed, five characters (1 to 28,629,150)
//
// The seed and the check use 31 characters that cannot be mistaken for each other when read aloud: A-Z without I, L
// and O, and 2-9 (the same ones as a custom game's room code). The check is a sum modulo the prime 953 of the five
// seed characters, each with its own weight, and of the speed, place and weather counted together as one number
// (speed + 2 x place + 14 x weather, 0 to 167). So any one wrong character, any two neighbouring seed characters
// swapped, and any other speed, place or weather on the same seed always change it. Decoding is strict: the exact shape, known place and weather, a seed in
// range, the right check; lower case and spaces around it are the only things forgiven. Anything else is no level.
export const LEVEL_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LEVEL_SEEDS = 31 ** 5 - 1;
// [what the game is told, the two letters in a code, the word on the page]; '' means "as the seed decides"
export const PLACES = [['', 'AN', 'Any place'], ['meadow', 'ME', 'Meadow'], ['city', 'CI', 'City'], ['harbour', 'HA', 'Harbour'], ['mountains', 'MO', 'Mountains'], ['desert', 'DE', 'Desert'], ['works', 'WO', 'Works']];
export const WEATHERS = [['', 'AN', 'Any weather'], ['sunny', 'SU', 'Sunny'], ['dawn', 'DA', 'Dawn'], ['mist', 'MI', 'Mist'], ['rain', 'RA', 'Rain'], ['storm', 'ST', 'Storm'], ['snow', 'SN', 'Snow'], ['frost', 'FR', 'Frost'], ['sunset', 'SE', 'Sunset'], ['dusk', 'DU', 'Dusk'], ['night', 'NI', 'Night'], ['aurora', 'AU', 'Aurora']];
const WEIGHTS = [3, 31, 7, 211, 59], PRIME = 953, N = LEVEL_CHARS.length;
const digits = (v, n) => { const d = []; for (let i = 0; i < n; i++) { d.unshift(v % N); v = Math.floor(v / N); } return d; };
const check = (d, blitz, place, weather) => (41 + d.reduce((s, v, i) => s + WEIGHTS[i] * v, 0) + 5 * ((blitz ? 1 : 0) + 2 * place + 14 * weather)) % PRIME;
export const validSeed = v => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= LEVEL_SEEDS;
const indexOf = (table, id) => table.findIndex(row => row[0] === (id || ''));
// a level as one object: { seed, blitz, zone, season }; null when a part is not one
export function level(seed, blitz, zone, season) {
  return validSeed(seed) && indexOf(PLACES, zone) >= 0 && indexOf(WEATHERS, season) >= 0 ? { seed, blitz: !!blitz, zone: zone || '', season: season || '' } : null;
}
export function encodeLevel(l) {
  const ok = l && level(l.seed, l.blitz, l.zone, l.season); if (!ok) return '';
  const p = indexOf(PLACES, ok.zone), w = indexOf(WEATHERS, ok.season), d = digits(ok.seed, 5), c = check(d, ok.blitz, p, w);
  return 'RS-' + [...d, ...digits(c, 2)].map(v => LEVEL_CHARS[v]).join('') + '-' + (ok.blitz ? 'B' : 'N') + '-' + PLACES[p][1] + '-' + WEATHERS[w][1];
}
export function decodeLevel(text) {
  const m = typeof text === 'string' && /^RS-([A-HJKMNP-Z2-9]{7})-([NB])-([A-Z]{2})-([A-Z]{2})$/.exec(text.trim().toUpperCase()); if (!m) return null;
  const v = [...m[1]].map(ch => LEVEL_CHARS.indexOf(ch)), p = PLACES.findIndex(row => row[1] === m[3]), w = WEATHERS.findIndex(row => row[1] === m[4]); if (p < 0 || w < 0) return null;
  const seed = v.slice(0, 5).reduce((s, d) => s * N + d, 0), blitz = m[2] === 'B';
  if (!validSeed(seed) || check(v.slice(0, 5), blitz, p, w) !== v[5] * N + v[6]) return null;
  return { seed, blitz, zone: PLACES[p][0], season: WEATHERS[w][0] };
}
// "New level": any seed a code can hold
export const randomSeed = (random = Math.random) => 1 + Math.min(LEVEL_SEEDS - 1, Math.floor(random() * LEVEL_SEEDS));
// "Today's level": the same for everyone on the same day (the date in UTC): its seed, a place and a weather of its
// own, normal speed. FNV-1a over the date's text; nothing here is secret.
const hash = text => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
export const dayKey = (date = new Date()) => date.toISOString().slice(0, 10);
export function dailyLevel(date = new Date()) {
  const key = dayKey(date);
  return { seed: 1 + hash('RS level ' + key) % LEVEL_SEEDS, blitz: false, zone: PLACES[1 + hash('RS place ' + key) % (PLACES.length - 1)][0], season: WEATHERS[1 + hash('RS weather ' + key) % (WEATHERS.length - 1)][0] };
}
// Your best distance per code, the last 50 codes you played, newest first: [[code, metres], ...] (kept in localStorage)
export const LEVEL_BESTS = 50;
export const cleanBests = list => (Array.isArray(list) ? list : []).filter(e => Array.isArray(e) && typeof e[0] === 'string' && decodeLevel(e[0]) && Number.isFinite(e[1]) && e[1] >= 0).map(e => [e[0], Math.floor(e[1])]).slice(0, LEVEL_BESTS);
export const bestFor = (list, code) => { const e = cleanBests(list).find(x => x[0] === code); return e ? e[1] : 0; };
export function withRun(list, code, metres) {
  const all = cleanBests(list); if (!decodeLevel(code)) return all;
  const had = all.find(e => e[0] === code), best = Math.max(had ? had[1] : 0, Math.max(0, Math.floor(Number(metres) || 0)));
  return [[code, best], ...all.filter(e => e[0] !== code)].slice(0, LEVEL_BESTS);
}
