/* Reverse Surfers — split deployment config.
 *
 * Vercel serves this static site and proxies /api/* to the Render backend
 * (vercel.json), so the session cookie is first-party and is sent on every
 * request. RS_API_BASE is still REQUIRED at build time: it is the Render
 * origin used for the direct WebSocket (with a 60 s ticket) and for /sfx.
 *
 * On localhost (or any *.local host) everything stays same-origin, so the
 * all-in-one `node server.mjs` setup keeps working without configuration.
 */
(function () {
  var PROD = '__RS_API_BASE__';
  if (/^__.*__$/.test(PROD)) PROD = '';   // build step did not run
  var host = location.hostname;
  var local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' ||
    host === '0.0.0.0' || /\.local$/i.test(host);
  // API calls go to this origin. Production uses the Vercel /api rewrite
  // (same origin); localhost uses the all-in-one server.
  var base = '';
  // Direct Render origin for the WebSocket and /sfx. Empty on localhost.
  var backend = local ? '' : PROD;
  // Explicit escape hatch (staging deployments, tests): direct API too.
  if (typeof window.__RS_API_BASE__ === 'string') {
    base = String(window.__RS_API_BASE__).replace(/\/+$/, '');
    backend = base;
  }
  base = String(base || '').replace(/\/+$/, '');
  backend = String(backend || '').replace(/\/+$/, '');

  window.RS_API_BASE = base;
  window.RS_BACKEND_ORIGIN = backend;
  window.RS_SOCKET_ORIGIN = backend ? backend.replace(/^http/i, 'ws') : '';
  window.RS_URL = function (path) { return base + path; };
  window.RS_MEDIA_URL = function (path) { return (backend || base) + path; };
  window.RS_WS_URL = function (path) {
    var origin = window.RS_SOCKET_ORIGIN ||
      ((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    return origin + path;
  };
})();
