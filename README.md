# Ludo Game Frontend

Player-facing web and Android client for the Ludo game backend (FastAPI, deployed at `https://ludo.amirhab.ir` on the production VPS at `/home/ludo/ludo`, systemd service `ludo`, listening on `127.0.0.1:8000`). The UI is Persian and RTL.

## Features

- **Auth & session**: login (username/email/phone), registration, forgot/reset password, refresh-token rotation (access token kept in memory; refresh token + basic profile persisted in `localStorage`), automatic 401 refresh/retry, session restore at boot, rate-limit countdowns and Persian error messages.
- **Profile & account**: email/phone verification and contact change with 6-digit codes, change password, logout, account data export (`GET /auth/export`), and password-confirmed account deletion.
- **Friends & social**: username search, friend requests (accept/reject), friends list, blocks and mutes, public profile view, message reporting (`POST /reports`).
- **Chat & DMs**: in-game chat popup backed by the game WebSocket plus REST fallback; direct messages page (`/messages`) with conversation list, new-DM search, message delete/report, and live incoming DMs over `/ws/direct/{player_id}`.
- **Lobbies & matchmaking**: public/private lobbies, join by code, public waiting-lobby list, "my games", quick match (2–4 players), waiting room with host start, one-game-per-player rule, leave/forfeit confirmations.
- **Gameplay**: 15×15 board, dice rolling, legal-move highlighting, 20 cards (no-target/player-target/square-target), card reroll for gems, active effects display, turn timer, winner modal, forfeit/delete game. Game WebSocket (`/games/{id}/ws` with single-use `/auth/ws-ticket`) receives personalized `game_state` pushes after `start`, `roll`, `move`, `pass`, `forfeit`, `play-card`, and `reroll-cards`; a 1.5 s polling fallback remains for resilience.
- **Feedback & notifications**: main-menu bug report/idea modal (`POST /feedback`) and donation link; admin notifications via `GET /notifications`, `POST /notifications/{id}/read` and live direct-WS `notification` frames, with unread bell/count, notification window, and forced important-notification modal.
- **Platform polish**: bundled Vazirmatn font, Persian/Jalali formatting, PWA manifest and icons, offline/online toasts, error boundary, safe-area layout, and a Capacitor Android wrapper.

## Tech stack & requirements

- **Web**: Vite 8, React 19, TypeScript 7 (strict), React Router 7, plain CSS with design tokens, Capacitor 9 for Android.
- **Node.js**: modern Node 20+ for web dev/build; Node 24+ for the Capacitor CLI (developed with Node 26 / npm 11).
- **Android only**: JDK 21 and Android SDK Platform 37 + Build-Tools + Platform-Tools (`ANDROID_HOME` or `android/local.properties`), or Android Studio.

## Project structure

```
.
├── index.html
├── package.json / package-lock.json
├── vite.config.ts / tsconfig.json
├── capacitor.config.json          # appId ir.amirhab.ludo, webDir dist
├── .env.example                   # env template
├── .env.production                # committed public production API URL
├── deploy/
│   ├── deploy_web.sh              # build + publish to /var/www/ludo
│   ├── Caddyfile.same-origin.example
│   └── Caddyfile.subdomain.example
├── public/                        # favicon.svg, manifest.webmanifest
├── android/                       # generated Capacitor Android project
└── src/
    ├── main.tsx / App.tsx / styles.css
    ├── pages/                     # auth, menu, profile, friends, messages, lobbies, game
    ├── components/                # UI, board, notifications, feedback, native helpers
    └── lib/                       # config, api, session, sockets, stores, rules, i18n utils
```

## Quick start

```bash
npm ci
printf 'VITE_API_BASE_URL=http://127.0.0.1:8000\n' > .env.local
npm run dev
```

The backend must allow the dev origin `http://127.0.0.1:5173` in its `ALLOWED_ORIGINS` (production path: `/home/ludo/ludo/.env`).

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server on `http://127.0.0.1:5173` |
| `npm run build` | TypeScript check + Vite production build to `dist/` |
| `npm run preview` | Serve `dist/` locally on `http://127.0.0.1:4173` |
| `npm run typecheck` | TypeScript check only |
| `npm run cap:sync` | Build web + `npx cap sync android` |
| `npm run cap:open` / `npm run cap:run` | Open / run the Android project |

## Configuration

The only frontend setting is the public build-time variable `VITE_API_BASE_URL` (no trailing slash):

- **Production**: the committed `.env.production` sets `VITE_API_BASE_URL=https://ludo.amirhab.ir`, so `npm run build` works with no manual env edits. Never put secrets in `VITE_*` values; they are embedded in the bundle.
- **Local dev**: create git-ignored `.env.local` with `VITE_API_BASE_URL=http://127.0.0.1:8000`. Production builds use the mode-specific `.env.production`; use `.env.production.local` (ignored) or an inline env var for a one-off build override.
- **WebSocket URL**: derived from the same API base in `src/lib/config.ts` (`https` → `wss`, `http` → `ws`); there is no separate WS variable. Paths are `/games/{id}/ws` and `/ws/direct/{player_id}` with tickets from `/auth/ws-ticket`.
- `.env`, `.env.local`, and `.env.*.local` are git-ignored. `.env.production` contains only public values and is committed.

## Production deployment (same-origin, recommended)

Serve the app and API from `https://ludo.amirhab.ir`: Caddy serves `dist/` from `/var/www/ludo` with SPA fallback and proxies backend paths to `127.0.0.1:8000`. No extra domain, certificate, or CORS change is needed.

### 1. Build and publish on the VPS

From the repo root on the VPS:

```bash
git pull --ff-only
npm ci
npm run build
sudo ./deploy/deploy_web.sh --skip-build
```

Or let the script do everything (requires `node`/`npm` in root's `PATH`):

```bash
sudo ./deploy/deploy_web.sh
```

`deploy/deploy_web.sh` is idempotent and executable. It runs `npm ci` + `npm run build` (or uses existing `dist/` with `--skip-build`), fails clearly if Node/npm or build output is missing, and replaces `/var/www/ludo` cleanly with `root:root` ownership, directories `755` and files `644`. If Caddy is installed and `/etc/caddy/Caddyfile` exists, it validates the config and reloads Caddy when the `caddy` service is active; it never edits the Caddyfile and contains no secrets. Use `--skip-caddy` to skip that step.

### 2. Merge the Caddy site block

```bash
sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak.$(date +%Y%m%d-%H%M%S)
sudo nano /etc/caddy/Caddyfile
```

Keep the server's existing global options block (including `trusted_proxies`) and the existing TLS line for `ludo.amirhab.ir` (ArvanCloud origin cert or Caddy automatic HTTPS). Replace the `ludo.amirhab.ir` site block with `deploy/Caddyfile.same-origin.example`, adding your existing TLS line where indicated. The example includes:

- SPA fallback (`try_files {path} /index.html`) from `/var/www/ludo`, with immutable caching for `/assets/*` and `/favicon.svg` and `no-cache` for `index.html`/SPA routes.
- Security headers and `reverse_proxy 127.0.0.1:8000` for `/auth/*`, `/games`, `/games/*`, `/players`, `/players/*`, `/ws/*`, `/feedback`, `/notifications`, `/notifications/*`, `/reports`, `/reports/*`, `/health`, `/admin`, `/admin/*`, `/docs`, `/docs/*`, `/openapi.json`, `/redoc`, and legacy `/gems*`/`/coins*`.
- `/admin` still proxies to the backend; frontend SPA routes (`/`, `/login`, `/register`, `/forgot`, `/menu`, `/profile`, `/friends`, `/messages`, `/lobbies`, `/lobby/:id`, `/game/:id`) do not collide with API paths.

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Note: the backend's `/home/ludo/ludo/deploy/setup_production.sh` overwrites `/etc/caddy/Caddyfile`; re-apply this site block if the backend installer is re-run.

### 3. Verify

```bash
curl -fsS https://ludo.amirhab.ir/health
curl -fsS https://ludo.amirhab.ir/ | grep -q '<div id="root">'
curl -fsS https://ludo.amirhab.ir/login | grep -q '<div id="root">'
curl -sI https://ludo.amirhab.ir/ | grep -i '^cache-control: no-cache'
curl -s -o /dev/null -w '%{http_code}\n' https://ludo.amirhab.ir/notifications   # 401 = proxied to backend
curl -fsS https://ludo.amirhab.ir/openapi.json >/dev/null
asset=$(grep -o '/assets/[^"]*\.js' /var/www/ludo/index.html | head -n1)
curl -sI "https://ludo.amirhab.ir${asset}" | grep -i '^cache-control: public, max-age=31536000, immutable'
```

### Update and rollback

Update: `git pull --ff-only`, then rebuild and publish as in step 1; static updates take effect immediately without a Caddy reload. The publish step replaces the whole `/var/www/ludo` tree, so stale hashed assets are removed.

Rollback: check out the previous good commit, rebuild, and publish with `sudo ./deploy/deploy_web.sh --skip-build` (or run `sudo ./deploy/deploy_web.sh`). If the Caddyfile was changed, restore its backup, then run `sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy`.

## Optional subdomain deployment (`play.amirhab.ir`)

Only if you want a separate frontend host instead of same-origin:

1. Point a DNS A/AAAA record for `play.amirhab.ir` to the VPS (or use ArvanCloud with an origin certificate). Publish the frontend with `sudo ./deploy/deploy_web.sh`.
2. Add the `play.amirhab.ir` site block from `deploy/Caddyfile.subdomain.example` to `/etc/caddy/Caddyfile` alongside the existing `ludo.amirhab.ir` block, preserving the global options block and the TLS setup (automatic HTTPS or the origin cert `tls` line).
3. Add `https://play.amirhab.ir` to `ALLOWED_ORIGINS` in `/home/ludo/ludo/.env` (keep existing origins, e.g. comma-separated) and restart the backend:

```bash
sudo systemctl restart ludo
```

4. Validate and reload Caddy:

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

The committed `.env.production` still points API/WebSocket calls at `https://ludo.amirhab.ir`, so no rebuild is needed just to host the app on the subdomain. This option requires the backend CORS update; re-apply the block if `/home/ludo/ludo/deploy/setup_production.sh` is re-run.

## Android build (Capacitor)

The Android project is in `android/` (app id `ir.amirhab.ludo`, name «لودو», portrait, minSdk 26, target/compile SDK 37, RTL, `adjustResize`, `INTERNET`). Requires Node 24+ for Capacitor CLI, JDK 21, and Android SDK 37.

```bash
npm run cap:sync                  # builds dist/ and syncs into android/
cd android
./gradlew assembleDebug           # APK: app/build/outputs/apk/debug/app-debug.apk
./gradlew bundleRelease           # AAB: app/build/outputs/bundle/release/app-release.aab
```

`VITE_API_BASE_URL` is baked in at build time (default from `.env.production`: `https://ludo.amirhab.ir`; production uses HTTPS/WSS only because `allowMixedContent` is false). To target another API for a test build, set it via `.env.production.local` (git-ignored) or an inline env var, then re-run `npm run cap:sync`. For local HTTP testing on a device, use a debug network-security config or an HTTPS tunnel.

**Release signing warning**: generate a keystore outside version control (e.g. `keytool -genkeypair -v -keystore ludo-release.keystore -alias ludo -keyalg RSA -keysize 2048 -validity 10000`), configure `signingConfigs.release` in `android/app/build.gradle` via an untracked `keystore.properties`, and never commit keystores, passwords, or `keystore.properties` (the repo ignores `*.keystore`, `*.jks`, and `keystore.properties`). Back up the keystore safely—losing it prevents Play Store updates. Replace the placeholder launcher icon in `android/app/src/main/res/mipmap-*` before store submission.

## Known limitations

- **DM list/unread is client-side**: conversation list, last-message preview, and unread counts live in `localStorage` per player (`ludo.dm.v1:<player_id>`); there is no backend conversation-list or read-receipt endpoint. Live incoming DMs arrive only while the app is open (the direct WebSocket stays connected globally while signed in).
- **Single-tab refresh**: refresh-token rotation is single-flight within one tab; concurrent refreshes across multiple tabs are not synchronized.
- **No sound**: intentionally not implemented; animations are visual only and respect reduced motion.
- **Manual checks still pending**: final two-account end-to-end validation on the live production backend, and Android device checks (hardware back button, soft-keyboard resize, safe areas/notches, release signing/AAB install) on a machine with the Android SDK and a real device.
