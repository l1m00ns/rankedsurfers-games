// countdown.js: "Ends in ..." for a shop item, from the lobby's end time (`until`, ms) and the lobby's clock.
//   timeLeft(until, now)  -> '2d 4h' | '3h 12m' | '4m 09s' | '' (ended)
export function timeLeft(until, now) {
  const ms = Number(until) - Number(now);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
  return d > 0 ? d + 'd ' + h + 'h' : h > 0 ? h + 'h ' + m + 'm' : m + 'm ' + String(r).padStart(2, '0') + 's';
}
