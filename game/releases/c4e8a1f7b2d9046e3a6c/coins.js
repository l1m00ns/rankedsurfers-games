// Coins mode HUD. The actual picking happens in the game; this only shows the wallet and what the current run collected.
// The balance and the run counter are both stored by the local backend (users.coins / completed match awards).
(() => {
  if (window.__coins) return;
  let balance = 0, collected = 0, matchId = null;
  const el = document.createElement('div');
  el.id = 'rs-coins-hud';
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<span class="rs-coin-dot" aria-hidden="true"></span><b data-coins-balance>0</b><small data-coins-run>coins</small>';
  document.body.appendChild(el);
  const css = document.createElement('style');
  css.textContent = `#rs-coins-hud{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));z-index:11;display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:999px;border:1px solid rgba(255,215,94,.5);background:rgba(24,20,8,.72);color:#ffe9a6;font:700 13px/1 system-ui,sans-serif;backdrop-filter:blur(8px);pointer-events:none;transition:opacity .2s}
  #rs-coins-hud .rs-coin-dot{width:13px;height:13px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3b0,#ffd75e 42%,#d99b12);box-shadow:0 0 12px rgba(255,215,94,.65),inset 0 -2px 0 rgba(150,90,0,.35)}
  #rs-coins-hud small{color:#c9b879;font-size:10px;font-weight:600}
  #rs-coins-hud.run{border-color:#ffe28c;box-shadow:0 0 22px rgba(255,215,94,.25)}
  @media(prefers-reduced-motion:reduce){#rs-coins-hud{transition:none}}`;
  document.head.appendChild(css);
  const draw = () => {
    el.querySelector('[data-coins-balance]').textContent = Number(balance || 0).toLocaleString('en-US');
    const run = el.querySelector('[data-coins-run]');
    run.textContent = collected > 0 ? `+${collected} this run` : 'coins';
    el.classList.toggle('run', collected > 0);
  };
  async function load() {
    try { const r = await fetch((window.RS_URL || (p => p))('/api/me'), { credentials: 'include', cache: 'no-store' }); if (!r.ok) return; const j = await r.json(); balance = Math.max(0, Number(j.coins) || 0); draw(); } catch { }
  }
  addEventListener('rs:frame', e => {
    const f = e.detail || {};
    if (window.__menu?.mode?.() !== 'Coins') return;
    if (f.matchId && f.matchId !== matchId) { matchId = f.matchId; collected = 0; }
    const c = Number(f.coins) || 0;
    if (c > collected) { collected = c; draw(); }
  });
  load(); setInterval(load, 20000);
  window.__coins = { load, get balance() { return balance; }, get collected() { return collected; } };
})();
