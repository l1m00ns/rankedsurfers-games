// server-replay.js (R16): replays the LOBBY keeps, for the viewer (watch.html). Pure functions, no fetch here.
//
// The lobby's routes (joined/candidate-lobby.mjs, the same routes the old page used):
//   GET  /api/matches/:id/replays        signed in; a player of the match, or staff (moderator, admin, ban rights).
//                                        Every run of every round: {roundNumber, player_id, player, seed, blitz, frames,
//                                        result, cosmetics:{back, recorded}, outdatedBuild, analysis, flags}.
//                                        Not a player and not staff: 404 "Replay not found".
//   POST /api/matches/:id/replay-share   a player, after the series: {replayId: "RS-XXXXX-XXXXX-XXXXX-XXXXX"}; 410 when
//                                        the runs are gone ("Replay evidence is no longer available").
//   GET  /api/shared-replays/:code       signed out too: {shareId, match:{players(public card), results, rounds}, runs}
//                                        (no analysis, no flags); 404 unknown code; 410 expired.
// Runs are kept 6 hours (REPLAY_KEEP_MS), longer when the series is reported, banned by the anticheat or shared. After the
// prune /replays still answers, with empty frames: that is "no longer available" here too.
//
// What a player sees: the runs, the names, the results. The anticheat's analysis and flags are shown ONLY to staff
// (staffRows below is used only when /api/me says moderator or admin). The lobby sends them to the players of the
// match as well (its answer, not changed here): the viewer simply never draws them for a player.
export const CODE = /^RS-(?:[A-F0-9]{5}-){3}[A-F0-9]{5}$/;
// a replay id, or a whole link with ?replay=<id> (as the old page accepted); null when it is not one
export function replayCode(text) {
  let s = String(text ?? '').trim();
  if (/^https?:\/\//i.test(s)) { try { s = new URL(s).searchParams.get('replay') || ''; } catch { return null; } }
  s = s.toUpperCase();
  return CODE.test(s) ? s : null;
}
export const MATCH_ID = /^[A-Za-z0-9_-]{1,64}$/;
import { recordedLook } from './issued-looks.js';
const playable = (r) => Array.isArray(r?.frames) && r.frames.length >= 2 && Number.isInteger(r.seed) && r.seed > 0;
// runs (either route) -> what the viewer plays. me: your player id or ''. Rounds in order; in each, your run first.
export function viewerData(runs, { me = '', names = {} } = {}) {
  const list = Array.isArray(runs) ? runs : [];
  const nameOf = (r) => String(r?.player?.name || names[r?.player_id] || 'Player');
  const play = [], byRound = new Map();
  for (const r of list) {
    if (!playable(r)) continue;
    const { back, aura, trail, head } = recordedLook(r.cosmetics?.recorded === true ? r.cosmetics : null);
    // R69 (lobby piece r69wear): the whole look kept with the run: character, aura, trail, hat (older runs: the cape only)
    const skin = Number(r.cosmetics?.skin), character = Number.isInteger(skin) && skin >= 0 && skin < 12 ? skin : null;
    const i = play.push({ seed: r.seed, blitz: r.blitz === true, frames: r.frames, back, aura, trail, head, skin: character, meters: Number(r.result?.meters) || 0 }) - 1;
    const n = Number(r.roundNumber) || 1;
    if (!byRound.has(n)) byRound.set(n, []);
    byRound.get(n).push({ name: nameOf(r), src: 'srv:' + i, me: !!me && r.player_id === me, playerId: String(r.player_id || ''), meters: Number(r.result?.meters) || 0, reason: String(r.result?.reason || '') });
  }
  const rounds = [...byRound.entries()].sort((a, b) => a[0] - b[0]).map(([number, views]) => ({ number, views: views.sort((a, b) => +b.me - +a.me) }));
  const ids = [...new Set(list.map((r) => r.player_id).filter(Boolean))];
  const players = ids.map((id) => ({ id, name: nameOf(list.find((r) => r.player_id === id)) }));
  const blitz = list.some((r) => r.blitz === true);
  return { rounds, play, players, empty: !rounds.length, outdated: list.some((r) => r.outdatedBuild === true && playable(r)), blitz,
    title: (blitz ? 'Blitz' : 'Normal') + (players.length === 2 ? ' · ' + players[0].name + ' vs ' + players[1].name : '') };
}
// staff only: per round and player, the result, the movement numbers and the flags the lobby returned
export function staffRows(runs) {
  return (Array.isArray(runs) ? runs : []).map((r) => {
    const a = r.analysis && typeof r.analysis === 'object' ? r.analysis : {};
    const num = (v) => Number.isFinite(+v) ? +v : null;
    return {
      round: Number(r.roundNumber) || 1, name: String(r.player?.name || 'Player'), playerId: String(r.player_id || ''),
      meters: num(r.result?.meters), reason: String(r.result?.reason || ''), frames: Array.isArray(r.frames) ? r.frames.length : 0,
      duration: num(a.duration), distance: num(a.distance), inputs: num(a.inputCount), laneChanges: num(a.laneChanges),
      averageSpeed: num(a.averageSpeed), peakSpeed: num(a.peakSpeed),
      flags: (Array.isArray(r.flags) ? r.flags : []).map((f) => ({ code: String(f.code || ''), count: Number(f.count) || 1 })),
      signals: (Array.isArray(a.flags) ? a.flags : []).map((f) => ({ code: String(f.code || f.type || ''), detail: String(f.detail || '') })),
    };
  }).sort((x, y) => x.round - y.round);
}
// the lobby's refusals, in words a player understands
export function replayError(e, { share = false } = {}) {
  const s = e?.status;
  if (s === 410 || /no longer available|expired/i.test(e?.message || '')) return 'This replay is no longer available. Replays are kept for 6 hours after a match unless the match was shared or reported.';
  if (s === 401) return 'Sign in to watch this replay.';
  if (s === 404) return share ? 'This replay link is not valid, or the replay was removed.' : 'Only the players of this match and staff can watch this replay.';
  if (s === 409) return 'This replay can be watched once the match has finished.';
  return 'This replay could not load. Close it and try again.';
}
