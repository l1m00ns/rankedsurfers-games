# Reverse Surfers — games (frontend)

Static web client for Reverse Surfers: the glass menu, the Unity WebGL build, cosmetics,
replays, the 300-feature cheat menu and the WAV sound pack. Deployed on **Vercel**; the
authoritative API and WebSockets live in **`rankedsurfers-backend`** on Render.

Everything here is static. There is no framework and no runtime dependency.

## Deploy on Vercel

1. Push this repository to GitHub.
2. In Vercel: **Add New → Project**, import the repo.
3. Vercel reads `vercel.json`:
   - build command: `node scripts/build-config.mjs`
   - output directory: `.`
   - COOP/COEP headers for Unity, immutable cache for `/game/releases/`.
4. **Required:** set `RS_API_BASE` to the Render service origin in
   **Settings → Environment Variables** (Production and Preview), e.g.
   `https://rankedsurfers-backend.onrender.com`. The build fails with an explicit
   message if it is missing; redeploy after changing it.
5. In Render, set `RS_PUBLIC_ORIGIN` to the Vercel production URL so credentialed CORS and
   the service landing JSON point at the right site.

`vercel.json` proxies `/api/*` to Render, so every HTTP call is same-origin and the
`HttpOnly` session cookie is first-party in every browser. `deploy-config.js` uses the
current origin for `RS_URL` / `api.js`; `RS_API_BASE` (required at build time) is the
direct Render origin used for `/sfx` and the WebSocket.

| Page host | API | WebSocket and `/sfx` |
| --- | --- | --- |
| `localhost`, `127.0.0.1`, `*.local` | same origin (the all-in-one local server) | same origin |
| anything else | same origin (`/api` rewrite) | the Render origin from `RS_API_BASE` |

Vercel does not relay the WebSocket `Upgrade` request, so the page asks
`/api/ws-ticket` (same-origin, cookie-authenticated) and opens
`wss://<render>/ws?ticket=...` directly. The ticket expires after 60 seconds and is
signed with `RS_SECRET` (or a per-process secret when it is not set).

`RS_CROSS_SITE=1` is not needed for the Vercel deployment anymore; it remains useful for a
direct cross-origin API client. Custom domains are optional: the session cookie never
leaves the Vercel origin.

If the Render service URL changes, update both `RS_API_BASE` and the `/api` rewrite
destination in `vercel.json`: the rewrite is static configuration, not an environment
variable.

## Local run (split, two origins)

Run the backend on one port and point a static server at this folder:

```bash
# terminal 1 — backend
cd ../rankedsurfers-backend
RS_CROSS_SITE=1 RS_DATA_DIR=/tmp/rs-data npm start   # http://localhost:8123

# terminal 2 — this folder, any static server with COOP/COEP
npx serve . -l 8200
```

For the all-in-one setup, run the backend with `RS_SITE=/absolute/path/to/this/folder`; it
serves the site and the API from the same origin, no config needed.

## What is served

- `index.html` — menu shell; scripts under `game/releases/e7b2c94a6d3f5180b4a9c2e6/`.
- `game/releases/e7b2c94a6d3f5180b4a9c2e6/storm.html` + `storm-37ca5580b6005e46/` — Unity build
  (`game.data.unityweb`, wasm, bundles).
- `game/releases/e7b2c94a6d3f5180b4a9c2e6/audio/` — 8 UI sounds and `pack/` (12 run sounds).
- `sfx-manifest.json` — the 187 WAVs available in the Sound Lab, served by Render `/sfx/*`.
- `watch.html` / `replay.html` — replay viewer.
- `shop-checkout.html`, `support-checkout.html` — checkout shells (payments disabled).

`/game/releases/` is served `immutable` for a year: after editing a file there, bump the
`?v=` query in `index.html` (currently `wav2`) or use a new release folder.

## Checks

```bash
npm run check     # syntax of the config + build script
RS_API_BASE=https://api.example.com npm run build   # Vercel build
RS_ALLOW_SAME_ORIGIN=1 npm run build                # same-origin only
```

The deployed API has a 10 s request timeout and the loading picture gives the
lobby at most 8 s after the game is built (30 s absolute), so a sleeping or
unreachable backend opens the menu instead of freezing at 97 %.

## Licence

Archive/reconstruction project. Game assets and the original game belong to their authors.
Do not redistribute publicly without permission.
