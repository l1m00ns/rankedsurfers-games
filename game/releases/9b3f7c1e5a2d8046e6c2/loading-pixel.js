// loading-pixel.js (qpage, 25 Nov 2026): the loading picture the owner accepted (S/loading/pixel.html, "pixel art"): a dusk sky
// in the style of the Starfall cape, twinkling stars, a shooting star now and then, pine hills, a small night train on a viaduct,
// the name, a bar of the load progress and its percent. Used by menu.js (the load-in, #intro) and, as the same text, by the game
// page release/src/storm.html (#loading, when the game page is seen without the menu's load-in). No text is written anywhere:
// the name and the number are drawn pixels; the words under the bar are the menu's own.
// How it stays light: one small canvas (the short side about 180 art pixels), every art pixel exactly k device pixels (k a
// whole number), so it is crisp at any size and shape; the sky and the name are worked out once per size; each picture is
// written into one pixel buffer and put on the canvas in one call, up to 15 pictures a second, and each one only when the page
// is idle (requestIdleCallback, at the latest after 250 ms): while the game's loading keeps the page busy, the picture waits for
// it, never the other way round. None while the tab is hidden or the picture is covered.
// pixelLoading(canvas, { progress, phase, still, covered, alive, layout }): progress() 0..1 (the bar, read every picture),
// phase() '' | 'prep' | 'done' (how fast the bar moves to a new value, as the menu's bar did: .6 s, 16 s, .25 s), still (reduced
// motion: one still picture, redrawn only when the bar changes), covered() (skip drawing), alive() (false: stop for good),
// layout({ wordsTop, art }) (where the words under the bar go, in CSS pixels from the top of the box; one art pixel in CSS
// pixels, so the words can grow with the picture on a big screen). Returns { stop }.
// ---- scene (the same text is in release/src/storm.html; qpage/tools/scene-same.mjs checks it)
function pixelLoading(cv, opt) {
  const g = cv.getContext('2d', { alpha: false }); if (!g) return { stop() { } };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const pack = (c) => (255 << 24 | Math.round(c[2]) << 16 | Math.round(c[1]) << 8 | Math.round(c[0])) >>> 0;
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const SKY = ['#05071a', '#070a22', '#0a0d2c', '#0e1037', '#141343', '#1b164f', '#24195b', '#2f1c67', '#3c1f71', '#4b227a', '#5c2681', '#6f2b87', '#84338a', '#9a3e8b', '#af4a8b', '#c25a8a', '#d36d88', '#e28386', '#ee9a88', '#f6b08e'].map((h) => pack(hex(h)));
  const WHITE = [255, 255, 255], COOL = hex('#cfe0ff'), WARM = hex('#ffe9c4'), ROSE = hex('#ffc4e4'), INK = [10, 6, 32];
  const FAR = pack(hex('#3b1c5e')), RIM = pack(hex('#6a2f7c')), NEAR = pack(hex('#140a2a')), DECK = pack(hex('#1d0f3a')), PEACH = pack(hex('#f6b08e')), GOLD = pack(hex('#ffd58a')), BARBG = pack([20, 10, 42]), W1 = pack(WHITE), INK1 = pack(INK), WARM1 = pack(WARM);
  const FONT = { R: '11110,10001,10001,11110,10100,10010,10001', A: '01110,10001,10001,11111,10001,10001,10001', N: '10001,11001,10101,10011,10001,10001,10001', K: '10001,10010,10100,11000,10100,10010,10001', E: '11111,10000,10000,11110,10000,10000,11111', D: '11110,10001,10001,10001,10001,10001,11110', S: '01111,10000,10000,01110,00001,00001,11110', U: '10001,10001,10001,10001,10001,10001,01110', F: '11111,10000,10000,11110,10000,10000,10000', V: '10001,10001,10001,10001,10001,01010,00100',
    0: '01110,10001,10011,10101,11001,10001,01110', 1: '00100,01100,00100,00100,00100,00100,01110', 2: '01110,10001,00001,00010,00100,01000,11111', 3: '11110,00001,00001,01110,00001,00001,11110', 4: '00010,00110,01010,10010,11111,00010,00010', 5: '11111,10000,11110,00001,00001,10001,01110', 6: '00110,01000,10000,11110,10001,10001,01110', 7: '11111,00001,00010,00100,01000,01000,01000', 8: '01110,10001,10001,01110,10001,10001,01110', 9: '01110,10001,10001,01111,00001,00010,01100', '%': '11001,11010,00010,00100,01000,01011,10011' };
  for (const c of Object.keys(FONT)) FONT[c] = FONT[c].split(',');
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], TRAIL = []; for (let i = 0; i <= 16; i++) { const q = i / 16; TRAIL.push(q < .25 ? mix(WHITE, WARM, q / .25) : mix(WARM, ROSE, (q - .25) / .75)); }
  const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let LW = 0, LH = 0, HOR = 0, sky = null, px = null, img = null, stars = [], barCol = [], name = null, timer = 0, idleId = 0, stopped = false, t0 = performance.now(), dirty = true, lastP = -1;
  let shown = -1, from = 0, to = -1, at = 0, dur = 0, curve = null;
  // the box: every art pixel is k device pixels (a whole number), the short side about 180 art pixels
  function fit() {
    // The picture always covers the viewport (menu #intro, game #loading), so
    // use the viewport size: reading clientWidth here forced layout before the
    // page finished loading and made Firefox warn about a flash of unstyled content.
    const w = innerWidth, h = innerHeight, r = devicePixelRatio || 1;
    const wd = Math.round(w * r), hd = Math.round(h * r), k = Math.max(1, Math.round(Math.min(wd, hd) / 180));
    LW = Math.max(120, Math.ceil(wd / k)); LH = Math.max(120, Math.ceil(hd / k)); HOR = Math.round(LH * .74);
    cv.width = LW; cv.height = LH; const left = Math.round((wd - LW * k) / 2) / r, top = Math.round((hd - LH * k) / 2) / r;
    cv.style.width = LW * k / r + 'px'; cv.style.height = LH * k / r + 'px'; cv.style.left = left + 'px'; cv.style.top = top + 'px';
    img = g.createImageData(LW, LH); px = new Uint32Array(img.data.buffer); sky = new Uint32Array(LW * LH);
    // the sky, worked out once: banded and dithered like the Starfall cape
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const t = Math.min(1, y / HOR), band = Math.max(0, 1 - Math.abs(y - (LH * .12 + .34 * x)) / 1.06 / (LH * .1));
      const v = Math.pow(t, 1.3) * (SKY.length - 1) + band * 1.7 * (1 - t), i = Math.floor(v); sky[y * LW + x] = SKY[Math.min(SKY.length - 1, v - i > (BAYER[y & 3][x & 3] + .5) / 16 ? i + 1 : i)];
    }
    const rr = rng(20261125); stars = [];
    for (let n = 0; n < Math.round(LW * LH / 330); n++) { const big = n % 13 === 0, s = { x: 2 + Math.floor(rr() * (LW - 4)), y: 2 + Math.floor(rr() * (HOR - 22)), big, mid: !big && n % 4 === 0, sp: .6 + rr() * 1.8, ph: rr() * 6.28, tint: rr() < .55 ? COOL : rr() < .7 ? WARM : ROSE }; s.c1 = mix(s.tint, WHITE, .4); s.c2 = mix(s.tint, WHITE, .5); stars.push(s); }
    const bw = Math.min(128, LW - 44); barCol = []; for (let x = 0; x < bw; x++) barCol.push(pack(mix(hex('#ffd58a'), hex('#ff9a7a'), x / Math.max(1, bw - 2))));
    // the name, worked out once: which pixels are its shadow (1) and which its letters (2), drawn as before into a blank buffer
    { const keep = px; px = new Uint32Array(LW * LH); const k = LW >= 100 ? 2 : 1, cy = Math.round(LH * .3), word = 'REVERSE SURFERS';
      if (tw(word, k) <= LW - 16) { const x = Math.round((LW - tw(word, k)) / 2); text(word, x + k, cy + k, k, 1); text(word, x, cy, k, 2); }
      else for (const [i, w] of ['REVERSE', 'SURFERS'].entries()) { const x = Math.round((LW - tw(w, k)) / 2), y = cy - 8 * k + i * 9 * k; text(w, x + k, y + k, k, 1); text(w, x, y, k, 2); }
      const ink = [], white = []; for (let i = 0; i < px.length; i++) if (px[i] === 1) ink.push(i); else if (px[i] === 2) white.push(i);
      name = { ink: Int32Array.from(ink), white: Int32Array.from(white) }; px = keep; }
    if (opt.layout) opt.layout({ wordsTop: top + (LH - 27 + 10) * k / r, art: k / r });   // 3 art pixels under the bar's frame; one art pixel in CSS pixels
    dirty = true;
  }
  const rect = (x, y, w, h, c) => {
    x = Math.round(x); y = Math.round(y); const x0 = Math.max(0, x), x1 = Math.min(LW, x + w), y0 = Math.max(0, y), y1 = Math.min(LH, y + h); if (x1 <= x0) return;
    if (x1 - x0 === 1) { for (let i = y0 * LW + x0, e = y1 * LW; i < e; i += LW) px[i] = c; } else for (let j = y0; j < y1; j++) px.fill(c, j * LW + x0, j * LW + x1);
  };
  const dot = (x, y, c, a) => {
    if (a <= 0) return; x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= LW || y >= LH) return; a = Math.min(1, a);
    const i = y * LW + x, d = px[i], r = d & 255, gg = d >> 8 & 255, b = d >> 16 & 255;
    px[i] = (255 << 24 | Math.round(b + (c[2] - b) * a) << 16 | Math.round(gg + (c[1] - gg) * a) << 8 | Math.round(r + (c[0] - r) * a)) >>> 0;
  };
  const text = (str, x, y, k, c) => { for (let i = 0; i < str.length; i++) { const rows = FONT[str[i]]; if (rows) for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (rows[r][q] === '1') rect(x + (i * 6 + q) * k, y + r * k, k, k, c); } };
  const tw = (str, k) => (str.length * 6 - 1) * k;
  const hills = (X) => Math.round(HOR + 19 - (4.5 * Math.sin(X * .035 + 3.9) + 2 * Math.sin(X * .095 + .4)));
  function draw(t, p) {
    px.set(sky);
    for (const s of stars) {
      const b = .5 + .5 * Math.sin(t * s.sp + s.ph);
      if (s.big) { dot(s.x, s.y, WHITE, 1); const a = .35 + .65 * b; for (const [dx, dy] of DIRS) { dot(s.x + dx, s.y + dy, s.c1, .85 * a); dot(s.x + dx * 2, s.y + dy * 2, s.tint, .5 * a * a); } }
      else dot(s.x, s.y, s.mid ? s.c2 : s.tint, s.mid ? .55 + .45 * b : .2 + .4 * b);
    }
    // a shooting star every few seconds, each on its own path
    const n = Math.floor(t / 3.6), u = (t - n * 3.6) / .75;
    if (u < 1) { const r = rng(n * 7919 + 13), x0 = LW * (.35 + r() * .6), y0 = LH * (.05 + r() * .22), len = LW * .16 + 20, hx = x0 - u * len, hy = y0 + u * len * .9, life = Math.min(1, u * 4) * Math.min(1, (1 - u) * 3);
      for (let i = 16; i >= 0; i--) dot(hx + i * .75, hy - i * .68, TRAIL[i], Math.pow(1 - i / 16, 1.1) * life);
      for (const [dx, dy] of DIRS) dot(hx + dx, hy + dy, WARM, .7 * life); }
    // far hills, slowly drifting
    const sf = t * 1.6, sn = t * 4;
    for (let x = 0; x < LW; x++) { const X = x + sf, top = Math.round(HOR - (6.5 * Math.sin(X * .045 + .4) + 3.5 * Math.sin(X * .11 + 1.9) + 1.5 * Math.sin(X * .23))); rect(x, top, 1, HOR + 28 - top, FAR); rect(x, top, 1, 1, RIM); }
    // the viaduct and its night train
    const dy = HOR + 7; rect(0, dy, LW, 2, DECK);
    for (let x = -(Math.floor(sf) % 22); x < LW; x += 22) { rect(x, dy + 2, 2, 19, DECK); rect(x - 1, dy + 2, 4, 1, DECK); }
    const span = LW + 70, tx = LW - ((t * 19) % span);
    for (let c = 0; c < 3; c++) { const cx = tx + c * 17; rect(cx, dy - 6, 16, 6, NEAR); rect(cx + 1, dy - 7, 14, 1, NEAR); for (let w = 0; w < 3; w++) rect(cx + 2 + w * 5, dy - 5, 2, 2, GOLD); }
    rect(tx - 5, dy - 5, 5, 5, NEAR); rect(tx - 4, dy - 6, 3, 1, NEAR); rect(tx - 5, dy - 3, 1, 1, GOLD);   // one lamp ON the nose, the windows' gold (26 Nov, owner: three pixels floated ahead of the train)
    // near hills and pines (they cover every row from HOR + 26 down, so the far hills and the piers above stop at HOR + 27)
    for (let x = 0; x < LW; x++) { const top = hills(x + sn); rect(x, top, 1, LH - top, NEAR); }
    for (let k = Math.floor(sn / 23) - 1; k < Math.floor((sn + LW) / 23) + 2; k++) {
      const r = rng(k * 131 + 7), X = k * 23 + Math.floor(r() * 12), x = Math.round(X - sn), h = 6 + Math.floor(r() * 8), base = hills(X) + 1;
      for (let i = 0; i < h; i++) { const w = i === 0 ? 0 : Math.min(3, Math.floor((i + 1) / 2) - ((i % 4) === 3 ? 1 : 0)); rect(x - w, base - h + i, w * 2 + 1, 1, NEAR); }
    }
    // the name, the bar, the percent
    for (const i of name.ink) px[i] = INK1; for (const i of name.white) px[i] = W1;
    const bw = Math.min(128, LW - 44), bx = Math.round((LW - bw) / 2), by = LH - 27;
    rect(bx - 2, by - 2, bw + 4, 9, INK1); rect(bx - 1, by - 1, bw + 2, 7, PEACH); rect(bx, by, bw, 5, BARBG);
    const fw = Math.round((bw - 2) * p); for (let x = 0; x < fw; x++) rect(bx + 1 + x, by + 1, 1, 3, barCol[x]);
    if (fw > 1) rect(bx + fw, by + 1, 1, 3, W1);
    const pc = Math.round(p * 100) + '%'; text(pc, Math.round((LW - tw(pc, 1)) / 2) + 1, by - 11, 1, INK1); text(pc, Math.round((LW - tw(pc, 1)) / 2), by - 12, 1, WARM1);
    g.putImageData(img, 0, 0);
  }
  // the bar moves to a new value the way the menu's bar did (CSS: .6 s, the 16 s creep while the world is prepared, .25 s at the end)
  const bez = (x1, y1, x2, y2) => (u) => { let s = u; for (let i = 0; i < 6; i++) { const x = 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s - u, d = 3 * (1 - s) * (1 - s) * x1 + 6 * (1 - s) * s * (x2 - x1) + 3 * s * s * (1 - x2); if (Math.abs(x) < 1e-4 || !d) break; s = Math.min(1, Math.max(0, s - x / d)); } return 3 * (1 - s) * (1 - s) * s * y1 + 3 * (1 - s) * s * s * y2 + s * s * s; };
  const SOON = bez(.22, 1, .36, 1), CREEP = bez(.12, .62, .3, 1);
  function bar(now) {
    let want = Number(opt.progress && opt.progress()); want = Number.isFinite(want) ? Math.max(0, Math.min(1, want)) : .04;
    if (shown < 0 || opt.still) { shown = to = want; return shown; }
    if (want !== to) { const ph = opt.phase ? opt.phase() : ''; from = shown; to = want; at = now; dur = ph === 'done' ? 250 : ph === 'prep' ? 16000 : 600; curve = ph === 'prep' ? CREEP : SOON; }
    const u = dur ? Math.min(1, (now - at) / dur) : 1; shown = u >= 1 ? to : from + (to - from) * curve(u); return shown;
  }
  // each picture waits for an idle moment of the page (at most 250 ms): the game's loading work always goes first
  const idle = typeof requestIdleCallback === 'function' ? (f) => requestIdleCallback(f, { timeout: 250 }) : (f) => setTimeout(f, 0);
  const unidle = (id) => { if (typeof cancelIdleCallback === 'function') cancelIdleCallback(id); else clearTimeout(id); };
  function tick() {
    timer = 0; if (stopped) return;
    if ((opt.alive && !opt.alive()) || !cv.isConnected) { stop(); return; }
    if (document.hidden || (opt.covered && opt.covered())) { timer = setTimeout(tick, 400); return; }   // nothing to see: nothing drawn
    idleId = idle(paint);
  }
  function paint() {
    idleId = 0; if (stopped) return;
    const now = performance.now(), p = bar(now);
    if (opt.still) { if (dirty || p !== lastP) { draw(2, p); dirty = false; lastP = p; } timer = setTimeout(tick, 250); return; }
    draw((now - t0) / 1000, p); dirty = false; lastP = p; timer = setTimeout(tick, 1000 / 15);
  }
  const onResize = () => { if (stopped) return; fit(); clearTimeout(timer); unidle(idleId); idleId = 0; timer = 0; paint(); };
  function stop() { stopped = true; clearTimeout(timer); unidle(idleId); timer = idleId = 0; removeEventListener('resize', onResize); }
  addEventListener('resize', onResize); fit();
  if ((opt.alive && !opt.alive()) || (opt.covered && opt.covered())) tick(); else paint();   // the first picture at once (no empty frame)
  return { stop };
}
// ---- end scene
export { pixelLoading };
