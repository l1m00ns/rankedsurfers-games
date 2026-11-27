// render-budget.js (R49, 20 Nov; R54, 21 Nov): the release's OWN copy of the live RenderBudget (live/render-budget.js = the
// old site's bc9c5131 file, still shipped byte for byte and hash-checked by make.mjs, no longer imported by storm.html).
// Owner: "optimize the game to work well even on high on a lot of devices" (R49) and, 21 Nov, "we need to really optimize
// the fps to work really well like constantly just perfect ... on all devices" (reports/PROPOSAL-steady-fps-2026-11-21.md).
// R49 had 10 % steps every 2 s window: on a slow graphics chip every change of the drawing buffer froze the picture while it
// built its screen-sized buffers again, and on a slow PROCESSOR it went down to the floor for nothing (R51: a 4x slowed
// processor took High to 65 % with no gain). R54:
//  1. Settle early, in as few changes as possible. Two slow windows in a row (their MIDDLE frame over 22 ms: a few freezes
//     of seconds, or a burst of loading, no longer decide alone) step once, straight to the size the frames should fit in (the cost of a frame on a fill-
//     bound chip follows the pixels: scale * sqrt(16.7 / ms), at least 10 % lower, in 5 % steps, never under the floor);
//     at most three steps down a session (a step taken back does not count).
//  2. Only when drawing is what is slow. The page tells the budget how long the game's own frame loop ran in each frame:
//     when it fills the frame (70 % or more, one game frame per screen frame) the processor is the limit and fewer pixels
//     cannot help: no step (and none for 20 s). Without that reading (FPS cap Max: the game runs back to back), or when the
//     reading says the chip, the step is tried and kept only if the next two windows are on average 15 % faster than the
//     slow ones before it; else it is taken back and not tried again for 60 s (then 2, 4 ... up to 10 minutes).
//  3. Long hysteresis upwards: back up 10 % only after 60 s in a row of frames under 18.5 ms, and at least 60 s after the
//     last change; a step up that has to come down again within 30 s doubles that wait (up to 10 minutes): no flipping.
//  4. After any change the next 1.5 s are not measured (the frames that rebuild the buffers are not a sign of anything).
// A good PC (frames under 22 ms) never leaves 100 %, as before. Floors as before: Auto 50 %, High 65 % (storm.html).
const WINDOW = 2000, MIN_FRAMES = 12, SLOW = 22, TARGET = 16.7, LONGEST = 1500, SETTLE = 1500, GAIN = .85, CPU_SHARE = .7, CPU_WAIT = 20000, SLOW_RUN = 2,
  HOLD = 60000, HOLD_MAX = 600000, UP_AFTER = 60000, UP_FAST = 18.5, UP_STEP = .1, MAX_DOWNS = 3;
const middle = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
export class RenderBudget {
  constructor() { this.enabled = false; this.ceiling = 1; this.floor = .5; this.scale = 1; this.changes = 0; this.fresh(); }
  fresh() { this.upAt = 0; this.slowRun = 0; this.tried = null; this.holdUntil = 0; this.holdFor = HOLD; this.cpuUntil = 0; this.goodSince = 0; this.downs = 0; this.upWait = UP_AFTER; this.lastChange = 0; this.cpuBound = false; this.reset(); }
  reset() { this.last = 0; this.elapsed = 0; this.deltas = []; this.busy = []; this.games = 0; this.settle = 2000; this.goodSince = 0; }
  configure(enabled, ceiling = 1, floor = .5) {
    const max = Number.isFinite(ceiling) ? Math.max(.5, Math.min(1.5, ceiling)) : 1;
    const min = Math.min(max, Number.isFinite(floor) ? Math.max(.5, floor) : .5);
    if (this.enabled === enabled && this.ceiling === max && this.floor === min) return;
    this.enabled = enabled; this.ceiling = max; this.floor = min; this.scale = max; this.fresh();
  }
  // now: this screen frame's time; busy: ms the game's own loop ran since the last call (-1: not known); games: game frames since
  sample(now, visible = true, busy = -1, games = 1) {
    if (!this.enabled || !visible) { this.reset(); return this.scale; }
    if (!this.last) { this.last = now; return this.scale; }
    const delta = now - this.last; this.last = now;
    if (delta <= 0 || delta > LONGEST) { this.elapsed = 0; this.deltas = []; this.busy = []; this.games = 0; this.goodSince = 0; return this.scale; }
    if (this.settle > 0) { this.settle -= delta; return this.scale; }
    this.elapsed += delta; this.deltas.push(delta); if (busy >= 0) this.busy.push(Math.min(1, busy / delta)); this.games += games;
    if (this.elapsed < WINDOW || this.deltas.length < MIN_FRAMES && this.elapsed < 4 * WINDOW) return this.scale;
    const ms = middle(this.deltas), share = this.busy.length * 2 >= this.deltas.length ? middle(this.busy) : -1, perFrame = this.games / this.deltas.length;
    this.elapsed = 0; this.deltas = []; this.busy = []; this.games = 0;
    return this.judge(now, ms, share, perFrame);
  }
  judge(now, ms, share, perFrame) {
    const was = this.scale;
    if (this.tried) {   // the two windows after a step down: did it help? (the better one counts)
      const t = this.tried; t.seen.push(ms);
      if (t.seen.length < 2) return this.scale;
      this.tried = null;
      if ((t.seen[0] + t.seen[1]) / 2 > t.ms * GAIN) { this.scale = t.from; this.downs--; this.holdUntil = now + this.holdFor; this.holdFor = Math.min(this.holdFor * 2, HOLD_MAX); }
      else this.holdFor = HOLD;
    } else if (ms > SLOW) {
      this.goodSince = 0; this.slowRun++;
      this.cpuBound = share >= CPU_SHARE && perFrame <= 1.2;   // the game's own loop fills the frame: the processor is the limit
      if (this.cpuBound) { this.cpuUntil = now + CPU_WAIT; this.slowRun = 0; }
      else if (this.slowRun >= SLOW_RUN && now >= this.holdUntil && now >= this.cpuUntil && this.downs < MAX_DOWNS) {
        const fit = this.scale * Math.sqrt(TARGET / ms), next = Math.max(this.floor, Math.floor(Math.min(fit, this.scale - .1) * 20 + 1e-9) / 20);
        if (next < this.scale) { if (this.upAt && now - this.upAt < 30000) this.upWait = Math.min(this.upWait * 2, HOLD_MAX); this.upAt = 0; this.tried = { from: this.scale, ms: Math.min(ms, this.lastSlow || ms), seen: [] }; this.scale = next; this.downs++; this.slowRun = 0; }
      }
    } else if (ms <= UP_FAST && this.scale < this.ceiling) {
      this.slowRun = 0;
      if (!this.goodSince) this.goodSince = now;
      if (now - this.goodSince >= this.upWait && now - this.lastChange >= this.upWait) {
        this.scale = Math.min(this.ceiling, Math.round((this.scale + UP_STEP) * 100) / 100); this.goodSince = 0; this.upAt = now;
      }
    } else { this.goodSince = 0; this.slowRun = 0; }
    if (ms > SLOW) this.lastSlow = ms;
    if (this.scale !== was) { this.settle = SETTLE; this.lastChange = now; this.changes++; }
    return this.scale;
  }
}
