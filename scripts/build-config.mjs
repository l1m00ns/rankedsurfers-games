/* Vercel build step.
 *
 *   RS_API_BASE=https://api.example.com npm run build
 *
 * Rewrites the production API origin in deploy-config.js and extends the game
 * page CSP so the Unity document may reach the API and its WebSocket.
 */
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_BASE = 'https://rankedsurfers-backend.onrender.com';
const base = String(process.env.RS_API_BASE ?? DEFAULT_BASE).trim().replace(/\/+$/, '');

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
const gamePage = path.join(root, 'game/releases/8cc58d82995a29e3ea38/storm.html');
if (fs.existsSync(gamePage)) {
  const socket = base ? base.replace(/^http/i, 'ws') : '';
  const connect = ["'self'", 'blob:', 'data:', base, socket].filter(Boolean).join(' ');
  const html = fs.readFileSync(gamePage, 'utf8');
  const next = html.replace(/connect-src [^"]+/, `connect-src ${connect}`);
  if (next !== html) fs.writeFileSync(gamePage, next);
}

console.log(`API base: ${base || '(same origin)'}`);
