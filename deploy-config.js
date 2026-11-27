/* Reverse Surfers — split deployment config.
 *
 * This site is static (Vercel). The authoritative API and both WebSocket
 * endpoints live on Render. `scripts/build-config.mjs` writes the API origin
 * from the REQUIRED RS_API_BASE environment variable; no other file changes.
 *
 * On localhost (or any *.local host) the API stays same-origin, so the
 * all-in-one `node server.mjs` setup keeps working without configuration.
 */
(function () {
  var PROD = '__RS_API_BASE__';
  if (/^__.*__$/.test(PROD)) PROD = '';   // build step did not run
  var host = location.hostname;
  var local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' ||
    host === '0.0.0.0' || /\.local$/i.test(host);
  var base = local ? '' : PROD;
  // Explicit escape hatch (staging deployments, tests).
  if (typeof window.__RS_API_BASE__ === 'string') base = window.__RS_API_BASE__;
  base = String(base || '').replace(/\/+$/, '');

  window.RS_API_BASE = base;
  window.RS_SOCKET_ORIGIN = base ? base.replace(/^http/i, 'ws') : '';
  window.RS_URL = function (path) { return base + path; };
  window.RS_WS_URL = function (path) {
    var origin = window.RS_SOCKET_ORIGIN ||
      ((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    return origin + path;
  };
})();
