// pass-mount.js (R16, pass/screens/INTEGRATE.md steps 2-3): the RS Pass screen (pass.js) and its stylesheet load ONLY
// while features.js `pass` is on (it needs the pass lobby with PASS_ENABLED=on). Off, or on a lobby without the pass, the
// menu's own "Soon" card shows exactly as before (pass.js falls back to it on 404 / 503 and until the lobby answers).
import { on } from './features.js';
if (on('pass')) {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'pass.css'; document.head.appendChild(css);
  const [{ installPass }, { api }] = await Promise.all([import('./pass.js'), import('./api.js')]);
  installPass(window.__menu, api);
}
