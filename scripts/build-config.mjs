/* Vercel build step.
 *
 *   RS_API_BASE=https://api.example.com npm run build
 *
 * RS_API_BASE is REQUIRED on Vercel: this static site has no API of its own.
 * Set it in Project -> Settings -> Environment Variables (Production and
 * Preview), then redeploy. For a same-origin build (the all-in-one server),
 * set RS_ALLOW_SAME_ORIGIN=1 instead.
 *
 * Rewrites the API origin in deploy-config.js and extends the game page CSP so
 * the Unity document may reach the API and its WebSocket.
 */
import fs from 'node:fs';
import path from 'node:path';

const allowSameOrigin = /^(1|true|yes)$/i.test(String(process.env.RS_ALLOW_SAME_ORIGIN || ''));
const raw = String(process.env.RS_API_BASE || '').trim();
if (!raw && !allowSameOrigin) {
  console.error([
    '',
    'RS_API_BASE is missing.',
    'This frontend is static: it needs the URL of the Render backend.',
    '',
    '  Vercel -> Project -> Settings -> Environment Variables',
    '  RS_API_BASE = https://<your-service>.onrender.com',
    '',
    'Then redeploy. For a same-origin build only, set RS_ALLOW_SAME_ORIGIN=1.',
    '',
  ].join('\n'));
  process.exit(1);
}
const base = raw.replace(/\/+$/, '');
if (base && !/^https?:\/\/[^/]+$/i.test(base)) {
  console.error(`RS_API_BASE must be an origin like https://api.example.com (got "${base}")`);
  process.exit(1);
}

const root = process.cwd();
const configPath = path.join(root, 'deploy-config.js');
if (!fs.existsSync(configPath)) {
  console.error('deploy-config.js not found');
  process.exit(1);
}
let config = fs.readFileSync(configPath, 'utf8');
config = config.replace(/var PROD = '[^']*';/, `var PROD = '${base}';`);
fs.writeFileSync(configPath, config);

// The game document is deliberately locked down; allow only our API origin.
const gamePage = path.join(root, 'game/releases/e7b2c94a6d3f5180b4a9c2e6/storm.html');
if (fs.existsSync(gamePage)) {
  const socket = base ? base.replace(/^http/i, 'ws') : '';
  const connect = ["'self'", 'blob:', 'data:', base, socket].filter(Boolean).join(' ');
  const html = fs.readFileSync(gamePage, 'utf8');
  const next = html.replace(/connect-src [^"]+/, `connect-src ${connect}`);
  if (next !== html) fs.writeFileSync(gamePage, next);
}

console.log(`API base: ${base || '(same origin)'}`);
