// ranks.js: rank names, Elo limits and pictures. Names and limits come from the lobby (/api/config `ranks` and
// `placements`); nothing here decides anyone's rank: a player's rank is the `rank` field the lobby sends.
// storm-release-1117: the pictures are menu-game's own (ranks/), the look the owner approved; front's crest set is not
// copied (MENU.md: the other way). Grand Master (the #1 Grand Champion) uses menu-game's number-one picture.
const SLUG = { 'Unranked': 'unranked', 'Bronze': 'bronze', 'Silver': 'silver', 'Gold': 'gold', 'Diamond': 'diamond', 'Champion': 'champion', 'Grand Champion': 'grand-champion', 'Grand Master': 'grand-master' };
const PICTURE = { 'Grand Champion': 'grand-champion-ruby-v1.webp', 'Grand Master': 'number-one-v1.webp' };
export const rankArt = (name) => 'ranks/' + (PICTURE[name] || (SLUG[name] ? name : 'Unranked') + '.png');

let table = [], placements = 5;
/** Take the lobby's table (from /api/config). */
export function setRanks(ranks, place) {
  if (Array.isArray(ranks)) table = ranks.filter((r) => r && typeof r.name === 'string' && Number.isFinite(r.min)).map((r) => ({ name: r.name, min: r.min, max: r.max ?? null, top: r.top || null }));
  if (Number.isFinite(place)) placements = place;
}
export const ranksKnown = () => table.length > 0;
export const placementsNeeded = () => placements;

/** The name the menu shows: the lobby's rank, and "Grand Master" for the #1 Grand Champion (as the live site). */
export function shownRank(p) {
  if (!p) return 'Unranked';
  const r = typeof p.rank === 'string' && SLUG[p.rank] ? p.rank : 'Unranked';
  return r === 'Grand Champion' && p.position === 1 ? 'Grand Master' : r;
}

/** Progress to the next rank, from the lobby's limits: { next, need, fill 0..100 } (next null at the top). */
export function progress(p) {
  if (!p || !table.length) return { next: null, need: 0, fill: 0 };
  if ((p.placements ?? 0) < placements) return { next: 'Placed', need: placements - (p.placements ?? 0), fill: Math.round(100 * (p.placements ?? 0) / placements), placing: true };
  const plain = table.filter((r) => !r.top).sort((a, b) => a.min - b.min);
  const cur = [...plain].reverse().find((r) => p.rating >= r.min) || plain[0];
  const next = plain.find((r) => r.min > p.rating);
  if (!next) return { next: null, need: 0, fill: 100 };
  return { next: next.name, need: next.min - p.rating, fill: Math.max(0, Math.min(100, Math.round(100 * (p.rating - cur.min) / Math.max(1, next.min - cur.min)))) };
}

/** Rows for the Ranks panel: [name, line], from the lobby's table. */
export function rankRows() {
  const fmt = (n) => Number(n).toLocaleString('en-US');
  const rows = [['Unranked', 'First ' + placements + ' matches']];
  for (const r of table) rows.push([r.name, r.top ? fmt(r.min) + '+ Elo · top ' + r.top : r.max === null ? fmt(r.min) + '+ Elo' : fmt(r.min) + ' – ' + fmt(r.max) + ' Elo']);
  if (table.some((r) => r.name === 'Grand Champion')) rows.push(['Grand Master', '#1 in the world']);
  return rows;
}
