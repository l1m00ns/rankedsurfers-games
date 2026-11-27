// Local replays: every Play is a seeded run whose frames the game sends (about 10 a second: position, lane, height,
// pose, camera, animation). They are kept in this browser (IndexedDB), the last 80 runs.
// Why 80 (it was 20): a custom game can be first to 10, which is up to 19 rounds, and each round keeps two runs,
// yours and the other player's (`of`: whose run it is, when it is not yours). 20 would drop a long match's first
// rounds before it ended; 80 holds two such matches. A run is about 150 KB a minute.
const DB = 'rs-replays', STORE = 'runs';
export const KEEP = 80;
// which runs go when there are more than `keep`: the oldest (keys count up)
export const expired = (keys, keep = KEEP) => keys.length > keep ? [...keys].sort((a, b) => a - b).slice(0, keys.length - keep) : [];
function open() {
  return new Promise((ok, bad) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
  });
}
function tx(db, mode) { return db.transaction(STORE, mode).objectStore(STORE); }
const req = r => new Promise((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
export async function saveReplay(rec) {
  const db = await open(); const id = await req(tx(db, 'readwrite').add(rec));
  const all = await req(tx(db, 'readonly').getAllKeys()), old = expired(all);
  if (old.length) { const st = tx(db, 'readwrite'); for (const k of old) st.delete(k); }
  return id;
}
export async function listReplays() {
  const db = await open(); const all = await req(tx(db, 'readonly').getAll());
  return all.map(r => ({ id: r.id, when: r.when, mode: r.mode, meters: r.meters, n: r.frames.length, vs: r.vs, round: r.round, practice: !!r.practice, of: r.of || '', level: r.level || '', matchId: r.matchId || '' })).reverse();   // matchId: a ranked round's id (storm-release-1117)
}
export async function getReplay(id) { const db = await open(); return req(tx(db, 'readonly').get(Number(id))); }
