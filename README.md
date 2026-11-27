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

`deploy-config.js` picks the API origin at runtime:

| Page host | API |
| --- | --- |
| `localhost`, `127.0.0.1`, `*.local` | same origin (the all-in-one local server) |
| anything else | the Render URL baked by `RS_API_BASE` (build fails if unset) |

All HTTP calls go through `api.js` (or `RS_URL(path)` for the few direct fetches) and both
WebSockets through `RS_WS_URL(path)`. The backend must run with `RS_CROSS_SITE=1`, otherwise
the session cookie is `SameSite=Lax` and cross-site calls arrive signed out.

### Custom domain (recommended for Safari/Firefox)

Browsers that block third-party cookies need both apps on one registrable domain:

- `game.example.com` → Vercel
- `api.example.com` → Render
- Vercel: `RS_API_BASE=https://api.example.com`
- Render: `RS_ALLOWED_ORIGINS=https://game.example.com`, `RS_PUBLIC_ORIGIN=https://game.example.com`

The cookie then belongs to `example.com` and is first-party.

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

- `index.html` — menu shell; scripts under `game/releases/8cc58d82995a29e3ea38/`.
- `game/releases/8cc58d82995a29e3ea38/storm.html` + `storm-37ca5580b6005e46/` — Unity build
  (`game.data.unityweb`, wasm, bundles).
- `game/releases/8cc58d82995a29e3ea38/audio/` — 8 UI sounds and `pack/` (12 run sounds).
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
