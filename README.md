# Ludo Game Frontend

Player-facing frontend for the Ludo backend (`../server`). Built per `../FRONTEND_AGENT_GUIDE.md`.

**Stack:** Vite + React + TypeScript, RTL (`dir="rtl"`, `lang="fa"`), bundled **Vazirmatn** variable font (SIL OFL), plain CSS with design tokens. One codebase: runs in any modern browser and is wrapped with **Capacitor** for the Android project in `android/`.

**Current milestone:** Milestone 7 — Platform polish & delivery (with main-menu bug/idea feedback wired to the backend + donation link). All planned milestones (0–7) are implemented.

## Milestone 7 features

- **Admin notifications (bell window + forced important modal)**:
  - Backend: `admin_notifications` + `notification_reads` tables (migration `0010_admin_notifications`), player `GET /notifications` + `POST /notifications/{id}/read` (120/min), admin `GET/POST /admin/notifications` + `DELETE /admin/notifications/{id}` (broadcast to all or target one `target_player_id`), admin panel **Notifications** tab composer/list/delete, live push over `/ws/direct/{player_id}` as `{"type":"notification","notification":{...}}`, account-deletion cleanup, `tests/test_notifications.py`.
  - Frontend store (`src/lib/notificationStore.ts`): loads on login / online / focus + 30s polling fallback; merges direct-WS pushes live; optimistic read/ack with server persistence.
  - **Bell icon next to the chat icon** (`NotificationBell.tsx` in `Topbar.tsx`, plus a labeled «اعلانها» button next to «چت بازی» in `GamePage.tsx`) with unread count badge; opens the floating notifications window (`NotificationCenter.tsx`) listing priority tag (مهم/اطلاعیه), title, message, Jalali timestamp and unread style. Opening the window marks normal unread notices as read.
  - **Important/forced notifications**: unread `priority: "important"` notices automatically show a non-dismissible modal (z-index above all modals, works on every page including in-game) with «اعلان مهم», title, message, timestamp and «متوجه شدم» acknowledge button; stays queued/visible until acknowledged (persisted via `POST /notifications/{id}/read`), so it does not reappear after reload once acknowledged.
- **Main-menu feedback button** (`MenuPage.tsx` + `FeedbackModal.tsx`): new «پشتیبانی و همکاری» section with «گزارش خطا / ارائه ایده» (opens a Persian modal) and «حمایت مالی» (anchor to `https://daramet.com/amirhab`, `target="_blank"`, `rel="noopener noreferrer"`).
  - Modal: category toggle «گزارش خطا» / «ارائه ایده», labeled textarea (max ۲۰۰۰ chars, live Persian digit counter, placeholder examples), client validation for empty message, `POST /feedback` with `{category, message}`, loading spinner, success toast («گزارش خطا ارسال شد…» / «ایده‌ات ثبت شد…»), Persian error mapping + live 429 Retry-After countdown disabling submit.
  - Backend (this milestone allowed backend changes): new `FeedbackItem` model/table `feedback_items`, migration `0009_user_feedback`, `POST /feedback` (auth, 10/h rate limit), admin `GET/PATCH /admin/feedback`, admin panel **Feedback** tab, overview `feedback.open` count, feedback included in account export and removed on account deletion, `tests/test_feedback.py`.
- **No sound added**, per request (no audio assets/code; animations remain visual-only).
- **Persian copy audit**: scanned all `.tsx` visible text/attributes; no English UI strings remain (only LTR examples like `ali@example.com` / `sara` and usernames in `dir="ltr"`; account export copy no longer says JSON). Persian digits/Jalali formatting maintained across existing screens, new counter uses Persian digits.
- **Platform hardening**:
  - `NetworkStatus.tsx`: offline/online toasts («اتصال اینترنت قطع شد.» / «اتصال اینترنت دوباره برقرار شد.»).
  - `ErrorBoundary.tsx`: Persian recovery card with reload/back-to-menu if a render error occurs.
  - `index.html` + `public/manifest.webmanifest`: web app manifest (RTL, fa, standalone, portrait, theme `#070b16`), mobile/apple web-app meta; existing `viewport-fit=cover` preserved.
  - Safe-area padding for topbar and mobile game stage; chat/DM composers already use `env(safe-area-inset-bottom)`.
  - Escape now also cancels square-target card picking; Escape closes modals/chat (used by Android back handling).
- **Android (Capacitor) integration**:
  - Installed `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/app`, `@capacitor/keyboard`; added `capacitor.config.json` (`appId: ir.amirhab.ludo`, `appName: لودو`, `webDir: dist`, `androidScheme: https`, Keyboard resize `body` + `resizeOnFullScreen`).
  - Generated `android/` project: app name «لودو», package `ir.amirhab.ludo`, `INTERNET` permission, `supportsRtl="true"`, portrait orientation, `windowSoftInputMode="adjustResize"`, minSdk 26 / targetSdk 37 (Capacitor 9 defaults).
  - `NativePlatform.tsx`: Android hardware back button closes top overlay (modal / chat popup / square-picking bar) via Escape, otherwise navigates back in history, and exits only from root screens (`/`, `/menu`, `/login`, `/register`, `/forgot`). Keyboard resize mode `body`. No-op in normal web browsers.
  - npm scripts: `cap:sync` (`npm run build && npx cap sync android`), `cap:open` (`npx cap open android`), `cap:run`.
- **Web manifest & PWA meta** ready; build stays compact (~132 KB gz JS + ~14.3 KB gz CSS).

## Milestone 6 features

- **In-game chat corner popup** (`GamePage.tsx` + `MessageBubble.tsx`): «چت بازی» button in the game actions row with an unread badge. History loads from `GET /games/{id}/chat?limit=50` when the game opens (so incoming messages while the popup is closed still raise unread); bubbles are RTL with sender name/color dot, clock time and per-message ⋯ actions.
  - The popup is anchored to the bottom-left corner of the board itself (inside `.board-wrap`, compact ~58% of board width/height on mobile, max 300×320px on desktop). It is **not modal**: there is no backdrop, the rest of the board and all controls stay visible and clickable, so players can keep rolling, moving pieces, and playing cards while reading/sending chat; only the covered corner is obscured. Escape or the ✕ button closes it.
  - Live messages via the game WebSocket: `{"type":"chat",…}` appends/dedupes by id, `{"type":"chat_deleted",…}` removes by id, and chat-related `{"type":"error",…}` responses (rate limit with `retry_after`, invalid/too long, chat disabled) are mapped to Persian notices with live cooldown disabling the send button.
  - Sending uses the game WebSocket `{"type":"chat","message":…}` when connected and falls back to `POST /games/{id}/chat`; both paths dedupe against the WS broadcast. 500-character limit with maxLength input; text is cleared on send and kept on error.
  - Chat-disabled handling: a 403 `chat is disabled by the administrator` (history/send) or WS error hides messages/composer and shows «چت توسط مدیر غیرفعال شده است.».
- **Message actions** (`MessageActionsModal.tsx`): long-press (550ms), right-click, or the ⋯ button on any chat/DM bubble opens «گزینه‌های پیام» with a preview:
  - «گزارش پیام» → reason form (client validation for empty/500 max, `POST /reports`), success toast «پیام گزارش شد.» and Persian duplicate (409)/own message/other errors inside the modal.
  - «حذف پیام» → confirmation modal → `DELETE /games/{id}/chat/{message_id}` for own game messages **or any message when you are the game host** (smallest `player_index`), and `DELETE /players/{my}/messages/{other}/{message_id}` for own DMs; success toast «پیام حذف شد.» and immediate removal (plus `chat_deleted` WS for game chat).
- **Direct messages page** (`/messages`, `MessagesPage.tsx`):
  - Conversation sidebar persisted per player in `localStorage` (`src/lib/dmStore.ts`): avatar, display name, last message preview, relative clock/Jalali date, unread badge, active highlight; contact names resolved via `GET /players/{id}` when missing.
  - «گفت‌وگوی جدید» modal (`NewDmModal.tsx`): search by username (`GET /players/by-username/{username}`, self-check + username validation + 429 countdown) or pick from your friends list, then open the thread.
  - Thread: history `GET /players/{my}/messages/{other}?limit=50`, REST send `POST /players/{my}/messages/{other}` with 500-char limit, 429 countdown, blocked («بین شما و این بازیکن مسدودسازی وجود دارد.») and chat-disabled errors; auto-scroll; Enter to send.
  - Realtime: `DirectSocketListener` (mounted globally in `App.tsx` while authenticated) keeps `/ws/direct/{player_id}?ticket=…` connected with reconnect backoff; incoming `direct_message` frames update the store/unread counters, lookup unknown sender profiles, and append live into the open thread.
  - Unread indicators: red count badges on the topbar messages icon, the «پیام‌ها» menu tile, the sidebar list and the in-game chat button; opening a conversation or the popup clears them.
  - Mobile-first layout: 2-pane on desktop, single-pane list/thread with back button under 860px; internal message scrolling with composer anchored above the safe-area inset.
- **Navigation**: menu «پیام‌ها» tile is now active (`/messages`); topbar gains a messages link with unread count; `GamePage` chat button available in active, finished, and forfeited states.

## Milestone 5 features

- **Card catalogue** (`src/lib/cards.ts`): all 20 cards with Persian names, Persian descriptions and target types (`none` / `player` / `square`) exactly per `FRONTEND_AGENT_GUIDE.md §1`.
- **Card hand panel** on the game screen: 4 mini cards from your own `hand` (colored top stripe + short target tag: ساده/حریف/خانه), gems counter, «تعویض (۱۰ جم)» button. Cards are only enabled on your turn in an active game (disabled while pending, after winner, or when out), so hand/target selection is only available on your turn.
- **Card description sheet**: tapping a card opens a Persian modal with its full description, target-type badge and action:
  - **none target** cards → «اجرای کارت» directly.
  - **player target** cards → opponent picker list (avatars, names, colors; excludes self/forfeited), select + «اجرای کارت» (`target_player_id`).
  - **square target** cards → closes the sheet and enters board square-picking mode: all 52 shared-track cells become clickable overlays on the board, a floating Persian bar shows the card name / selected square (0–51) with «اجرای کارت» / «انصراف»; sends `target_square`.
  - Every play calls `POST /games/{id}/play-card` and replaces state with the returned state; errors are shown in Persian inside the sheet/bar.
- **Reroll cards**: confirmation modal explains the 10-gem cost and shows current gems; confirms via `POST /games/{id}/reroll-cards`, updates state, reloads `GET /auth/me` to refresh the session gem balance (displayed in the hand header), toast «کارتهای جدید کشیده شد.»; insufficient gems / 429 handled in Persian.
- **Active effects UI** (`src/lib/effects.ts`): horizontally scrollable status chips in the game controls for:
  - global: roadblocks (with square numbers), black hole square, shared roll (value + remaining turns), dice lock (number + turns), sudden death countdown;
  - player timed effects: Reverse Gear, Friction Zero, Reverse Dice, Cursed Six, Bouncing Wall per player with remaining turns;
  - pending effects: Extra Dice, Reverse Direction, Blockade, Safe Passage, Parasite Ready, Toll Penalty;
  - toll booths, tether chains (player ↔ player), parasites (rider on host).
- **Board markers** (`LudoBoard.tsx`): concrete roadblock block marker and purple black-hole swirl marker drawn on track squares from `global_effects`; mine positions remain hidden (`landmines` ignored).
- **Layout**: hand strip and effects row are integrated into the existing board-centric no-scroll layout (grid auto-shrinks the board via container-query sizing; verified `scrollHeight === innerHeight`).

## Milestone 4 features

- **15×15 Ludo board** (`LudoBoard.tsx` + `boardLayout.ts`): all 52 shared-track cells mapped to the backend `START_INDEX`/`TRACK_LENGTH` order, four 6×6 colored bases with 4 slots each, 5-cell home columns per player, center home, safe/start squares marked with ★, and all pieces positioned from `state.players[].pieces` step semantics (`-1` base, `0..50` shared track, `51..55` home column, `56` finished in center clusters). Stacked pieces fan out on shared cells.
- **Pieces interaction**: movable pieces of the local player pulse/highlight when a die is selected; tapping a movable piece sends `POST /games/{id}/move {piece_index, die}`. Client legal-move highlighting mirrors backend core rules (`gameRules.ts`): base exit, exact finish, direction, Reverse Gear, Bouncing Wall, roadblocks.
- **Dice & turn controls**: «رول تاس» (`POST /games/{id}/roll`, only on your turn and when no move is pending), dice display with selection when `state.last_roll` has multiple dice, auto-selected single die, «پاس کردن نوبت» (`POST /games/{id}/pass`), and server-authoritative state replacement after every action. Feedback toasts for capture and reaching home.
- **Turn timer**: countdown from `turn_started_at` + `turn_timeout_seconds` with a draining color bar (red under 15s); when it hits zero the client resyncs state; WS `turn_timeout` events also trigger resync.
- **WebSocket + polling sync**: game WebSocket (`/auth/ws-ticket` → `/games/{id}/ws?ticket=…`, reconnect backoff) handles `game_state`, `turn_timeout`, and status; a 1.5s `GET /games/{id}` polling fallback (paused while the tab is hidden) keeps both players in sync even without server-pushed action broadcasts, with a version guard against stale responses.
- **Players panel**: names resolved via cached lobby data / `GET /players/{id}` (self from session), colors by index (سبز/قرمز/آبی/زرد), current-turn highlight and «نوبت» badge, «تو» marker, winner/forfeited badges, per-piece status dots, and finished-piece count.
- **Winner modal & finished state** (Persian): opens when `state.winner` is set (even on opening an already-finished game), shows the winner name and «تبریک! تو بردی!» for the local winner; finished card offers «بازگشت به بازیها» and «حذف بازی» (`DELETE /games/{id}`) behind a confirmation dialog.
- **Leave / forfeit**: active games show only «ترک بازی (تسلیم)» with the confirmation modal (`POST /games/{id}/forfeit`), then return to `/lobbies`; no back/escape button on the game screen. Forfeited players see an «خارج از بازی» state if they open the URL.
- Card UI arrived in Milestone 5 (hand/card sheet/targeting/reroll/effects).

## Milestone 3 features

- **Quick match (بازی سریع)** — menu hero button, menu tile and lobbies page button open a modal to pick ۲/۳/۴ players; `POST /games/random` joins a waiting public lobby of that size or creates a new public one, auto-starting when full. Shows Persian errors + «مشاهده بازی‌های من» when the player is already in another game.
- **One game per player** — the menu/lobbies flow reflects the backend rule: when the player has a waiting lobby or active game, a banner offers «رفتن به اتاق / رفتن به بازی» and create / quick-match / join buttons are disabled. Backend also enforces this on every endpoint.
- **Leaving = out completely** — waiting-room «ترک اتاق» and active-game «ترک بازی (تسلیم)» both require a Persian confirmation modal (`DELETE /games/{id}` for waiting, `POST /games/{id}/forfeit` for active). The waiting room and active game pages no longer show a back button, so there is no silent way to leave while staying in the game.

- **Lobbies page** (`/lobbies`, reachable from the menu tiles «بازی جدید» / «اتاقها» and the hero button):
  - Create-lobby modal: max players (۲/۳/۴), public vs private; `POST /games/open`.
  - Join by code form (`POST /games/join`, case-insensitive code validation); navigates to the waiting room, or straight to the game screen if joining auto-started the game (`auto_started`).
  - Public waiting-lobby list (`GET /games/lobby`) with **auto refresh every 3s** + manual refresh button, host name, player count, join code, عضویت / ورود به اتاق depending on membership.
  - «بازی‌های من» list (`GET /games`) with waiting / active / finished status badges, Jalali timestamps, join code for waiting rooms, and resume buttons (ورود به اتاق / ادامه بازی / مشاهده نتیجه); refreshes every 5s + manual refresh.
- **Waiting room** (`/lobby/:gameId`):
  - Loads `GET /games/{id}`; if the game already started it redirects to `/game/:id`.
  - Shows room visibility, player count, join code with **copy-to-clipboard** (with fallback), player slots with colored index labels (سبز/قرمز/آبی/زرد), host badge (smallest `player_index`), «تو» marker, and empty slots up to `max_players`.
  - Host-only «شروع بازی» (`POST /games/{id}/start`, disabled below 2 players); non-host sees «در انتظار شروع بازی توسط میزبان…».
  - «ترک اتاق» (`DELETE /games/{id}`), handling both `left_lobby` and `deleted`.
  - Updates via **game WebSocket** (`POST /auth/ws-ticket` → `wss://…/games/{id}/ws?ticket=…`, fresh ticket per connect, reconnect backoff 1s→15s, ping every 25s) **plus 2s polling fallback**; both navigate to the game screen as soon as the game becomes active.
- **Game screen placeholder** (`/game/:gameId`): shows the game status, players with colors, turn/winner/forfeited indicators, resolved display names, and join code — the full board/dice/cards arrive in Milestone 4. A finished game shows the winner banner.
- **Main menu**: «بازی سریع», «اتاق‌ها» and «دوستان» tiles active (پیام‌ها became active in Milestone 6).
- **Reusable WebSocket helper** (`src/lib/gameSocket.ts`) ready for Milestone 4.

## Milestone 2 features

- **Main menu** (`/menu`): active tiles for **دوستان** and **پروفایل**; upcoming tiles (بازی جدید / اتاق‌ها / پیام‌ها) remain «به‌زودی» until Milestones 3–6.
- **Friends screen** (`/friends`, reachable from the menu tile and hero button):
  - Search a player by username (`GET /players/by-username/{username}`) and view an inline public profile card with action buttons.
  - Incoming friend requests with accept / reject and view profile (`GET /players/{id}/friends/requests`, `POST .../accept`, `POST .../reject`).
  - Friends list with profile view and remove friend (`DELETE .../friends/{friend_id}`) behind a confirmation dialog.
  - Blocked list (`GET/POST/DELETE .../blocks`) and muted list (`GET/POST/DELETE .../mutes`) with unblock / unmute.
  - Sending a friend request to a blocked player shows the mapped Persian error (403 `cannot add a blocked player`).
  - Sorting/display: avatars with deterministic colored initials, Persian display names, `@username` in LTR, Jalali dates (`isoToJalaliDisplay`).
- **Public profile modal**: lookup by player ID (`GET /players/{player_id}`) from friend/request rows; shows display name, username, email/phone verified badges, friend status, and block/mute/unblock/unmute actions (with «درخواست دوستی» when opened from search).
- **Account data export** (profile page): `GET /auth/export` downloads `ludo-account-export.json` with Persian success toast and rate-limit aware error handling.
- **Account deletion / contact change**: already present from Milestone 1 (typed password + confirmation modal, code-verified email/phone change).

## Milestone 1 features

- **Boot / session restore** (`BootGate` + `restoreSession`): at startup, validates a saved session by rotating the refresh token (`POST /auth/refresh`) and confirming via `GET /auth/me`; shows the branded splash while checking and an offline retry screen on network failure.
- **Auth screens** (RTL, Persian UI):
  - `/login` — login with username / email / phone + password, show/hide password, inline validation, Persian errors.
  - `/register` — username, optional display name, email and/or phone (at least one required), password + repeat; validates client-side and maps 409/422 errors; on success redirects to login with a Persian notice about the verification code that was sent.
  - `/forgot` — request a 6-digit reset code by email/phone, then reset password (code + new password). Resend / edit identifier supported.
- **Session store** (`src/lib/session.ts`): persists only `refresh_token`, `refresh_expires_at` and the basic player profile in `localStorage` (never passwords); the access token stays in memory. Single-flight refresh-token rotation (`POST /auth/refresh`) on 401 and proactively before expiry (`SessionKeeper`). If refresh is rejected the session is cleared and the app returns to login.
- **API client** (`src/lib/api.ts`): single `apiRequest` helper with `Authorization: Bearer` injection, automatic 401 → refresh → retry once, `Retry-After` handling for 429 with live Persian countdown, timeout handling, and Persian error normalization (401/403/404/409/422/429/5xx/network). No raw English backend messages are shown.
- **Main menu** (`/menu`): greeting with display name, Jalali date (e.g. «امروز، ۱۱ دی ۱۴۰۵»), gem/coin chips, verification warning banner if email/phone is unverified, active profile tile, and «به‌زودی» placeholder tiles for the next milestones (بازی جدید / اتاق‌ها / دوستان / پیام‌ها), logout.
- **Profile** (`/profile`):
  - Identity card (avatar initial, display name, @username, gems, coins).
  - Contact channels (email / phone): verified badges, verify current contact (`POST /auth/verification/request` → `verify`), change/add email or phone with 6-digit code (`POST /auth/contact/change/request` → `verify`), resend code, cancel. Phone input is normalized to `+98…` and displayed with Persian digits.
  - Username and display name are **read-only for now** (owner disabled profile edits until a later plan; `accountInfo` editing UI was removed).
  - Change password (`POST /auth/change-password`), reports revoked sessions.
  - Logout (`POST /auth/logout`, best-effort, local session cleared either way).
  - Delete account (`DELETE /auth/me`) behind a password field **and** a confirmation modal with a Persian warning.
- **Persian utilities**: Persian ↔ Latin digit conversion, number formatting, dependency-free Gregorian→Jalali date conversion (`formatJalali`, `formatJalaliDateTime`, `isoToJalaliDisplay`), validators and phone normalization.
- **UX**: toast notifications, loading spinners on buttons, disabled states while pending, distinct hover/focus/disabled styles, accessible labels/alerts, responsive layout (portrait mobile through desktop), reduced-motion support.

## Folder structure (everything under `frontend/`)

```
frontend/
├── index.html                     # lang=fa dir=rtl, manifest/meta
├── package.json / package-lock.json
├── vite.config.ts
├── tsconfig.json
├── capacitor.config.json          # Capacitor Android config (ir.amirhab.ludo / لودو / dist)
├── android/                       # Generated Capacitor Android project (sync with `npm run cap:sync`)
├── .env.example                   # VITE_API_BASE_URL=https://ludo.amirhab.ir
├── public/
│   ├── favicon.svg
│   └── manifest.webmanifest
└── src/
    ├── main.tsx                   # entry; imports Vazirmatn + styles.css
    ├── App.tsx                    # router: /, /login, /register, /forgot, /menu, /profile, /friends, /messages, /lobbies, /lobby/:id, /game/:id
    ├── styles.css                 # design tokens, RTL layout, components, responsive rules
    ├── lib/
    │   ├── config.ts              # single API base URL (VITE_API_BASE_URL) + WS origin
    │   ├── api.ts                 # fetch wrapper, refresh rotation, authApi/gamesApi/chatApi/socialApi
    │   ├── session.ts             # session store + localStorage persistence
    │   ├── gameSocket.ts          # game + direct WebSocket connectors (ticket, reconnect backoff, ping)
    │   ├── dmStore.ts             # persistent DM conversations/unread store + incoming listeners
    │   ├── notificationStore.ts   # admin notifications store (fetch/poll/WS/read-ack)
    │   ├── messages.ts            # message merge/dedupe + clock/date formatting helpers
    │   ├── game.ts                # lobby/game-state type guard + player colors
    │   ├── boardLayout.ts         # 15×15 track/home/base/finished coordinate mapping
    │   ├── gameRules.ts           # client-side legal-piece highlighting helper
    │   ├── cards.ts               # Persian card names/descriptions/target types
    │   ├── effects.ts             # active-effect chip builder from GameState
    │   ├── errors.ts              # Persian error mapping + rate-limit messages + chat/DM errors
    │   ├── persian.ts             # Persian/Latin digits, number formatting
    │   ├── jalali.ts              # Gregorian→Jalali conversion + formatting
    │   ├── validators.ts          # username/email/phone/password validation + normalization
    │   └── types.ts               # API data types
    ├── components/
    │   ├── AuthLayout.tsx         # split hero + form layout, login/register tabs
    │   ├── BootGate/Guards.tsx    # boot splash, session keeper, RequireAuth, GuestOnly
    │   ├── DirectSocketListener.tsx  # global direct-message WS while signed in
    │   ├── MessageBubble.tsx      # RTL chat bubble + long-press/context/⋯ actions trigger
    │   ├── MessageActionsModal.tsx   # report reason / delete confirm / errors modal
    │   ├── NewDmModal.tsx         # new DM by username search or friends list
    │   ├── FeedbackModal.tsx      # bug report / idea modal → POST /feedback
    │   ├── NotificationBell.tsx   # bell button next to chat icon (topbar + in-game)
    │   ├── NotificationCenter.tsx # notifications window + forced important modal
    │   ├── ErrorBoundary.tsx      # Persian fallback screen for render errors
    │   ├── NativePlatform.tsx     # Capacitor Android back button + keyboard resize
    │   ├── NetworkStatus.tsx      # offline/online Persian toasts
    │   ├── SplashScreen.tsx       # branded splash / offline retry
    │   ├── Banner.tsx             # success/error/warning/info banner
    │   ├── ApiErrorNote.tsx       # error banner + Retry-After countdown hook
    │   ├── Field.tsx              # labeled input with hint/error + password reveal
    │   ├── Modal.tsx              # accessible dialog (Escape/overlay close)
    │   ├── Toast.tsx              # toast provider + hook
    │   ├── Icons.tsx / Logo.tsx   # inline SVG icons and Ludo logo
    │   ├── Avatar.tsx / Topbar.tsx / QuickMatchModal.tsx
    │   ├── friends/PublicProfileView.tsx
    │   ├── game/LudoBoard.tsx     # board grid, bases, home columns, pieces, markers, square picker
    │   └── profile/               # ContactChannels, ChangePassword, AccountData, DeleteAccount
    └── pages/                     # SplashPage, LoginPage, RegisterPage, ForgotPage, MenuPage, ProfilePage, FriendsPage, MessagesPage, LobbiesPage, LobbyRoomPage, GamePage
```

## Configure the backend URL

One place — `frontend/.env` (see `.env.example`):

```
VITE_API_BASE_URL=https://ludo.amirhab.ir
```

- No trailing slash. Defaults to `https://ludo.amirhab.ir` when unset.
- WebSocket origin derives from the same host (`https` → `wss`) via `WS_BASE_URL` in `src/lib/config.ts` (for Milestone 3+).
- For local development against a local backend use e.g. `VITE_API_BASE_URL=http://127.0.0.1:8000`.

## Run locally

Requires Node 24+ for the Capacitor CLI (web-only build works on modern Node 20+; developed with Node 26 / npm 11).

```bash
cd frontend
npm install
npm run dev          # http://127.0.0.1:5173
```

Production build:

```bash
npm run build        # tsc typecheck + Vite build → dist/
npm run preview      # serve dist/ locally on http://127.0.0.1:4173
```

The build is compact (~130 KB gzipped JS + ~13.6 KB gzipped CSS + ~110 KB Vazirmatn woff2 split by unicode-range).

## Deploying the web build

Static files in `dist/`; **no additional server is required** — the existing VPS + Caddy can serve them.

**Important (CORS):** in local dev the browser origin is `http://127.0.0.1:5173`, and in production it will be your site origin. The backend's `ALLOWED_ORIGINS` env / admin setting must include the exact origin, otherwise API calls fail with a CORS error (the UI shows «خطا در ارتباط با سرور. دوباره تلاش کنید.»). This is backend **configuration**, not a code change.

### Option A — Subdomain (recommended, zero risk to the API host)

1. Build: `npm run build`, copy `dist/` to the VPS (e.g. `/var/www/ludo`).
2. Add a Caddy site `play.amirhab.ir` with `root * /var/www/ludo`, `encode zstd gzip`, `file_server`, and SPA fallback (`try_files {path} /index.html`) so `/login`, `/profile`, … work on reload.
3. Set the backend env `ALLOWED_ORIGINS` to include `https://play.amirhab.ir` (comma-separated with existing origins) and restart the backend service.
4. ArvanCloud: cache static assets (`/assets/*` hashed filenames), keep cache bypass for API paths.

### Option B — Same origin

Serve `dist/` at `/` from Caddy and reverse-proxy only the API paths (`/auth/*`, `/games/*`, `/players/*`, `/ws/*`, `/reports`, `/feedback`, `/health`, `/admin*`, `/docs`, `/openapi.json`, `/gems`, `/coins`) to `127.0.0.1:8000`. No CORS configuration needed; make sure SPA routes do not collide with backend paths (the app uses `/login`, `/register`, `/forgot`, `/menu`, `/profile`, `/friends`, `/messages`, `/lobbies`, `/lobby/:id`, `/game/:id`).

## Android build (Capacitor)

The Capacitor Android project is already generated in `frontend/android/` (app id `ir.amirhab.ludo`, app name «لودو», portrait, `adjustResize`, `INTERNET`, RTL support, minSdk 26 / target/compile SDK 37 from Capacitor 9). The app bundles `dist/` locally, so only API/WS traffic goes to the backend — keep `VITE_API_BASE_URL` on HTTPS/WSS (`https://ludo.amirhab.ir` by default).

**Prerequisites (on the build machine):** Node 24+, JDK 21 (Capacitor 9 / Android Gradle Plugin requirement), Android Studio with Android SDK Platform 37 + Build-Tools + Platform-Tools (`ANDROID_HOME` or `android/local.properties`).

```bash
cd frontend
npm install
npm run build                # writes dist/ (uses VITE_API_BASE_URL at build time)
npx cap sync android         # or: npm run cap:sync
npx cap open android         # or build from CLI below
```

CLI builds (from `frontend/android/`):

```bash
./gradlew assembleDebug      # debug APK: app/build/outputs/apk/debug/app-debug.apk
./gradlew bundleRelease      # release AAB: app/build/outputs/bundle/release/app-release.aab
```

**Release signing (keystore — do NOT commit it):**

```bash
keytool -genkeypair -v -keystore ludo-release.keystore -alias ludo \
  -keyalg RSA -keysize 2048 -validity 10000
```

- Keep `ludo-release.keystore`, passwords and `keystore.properties` outside version control (never commit them; back them up safely — losing the keystore prevents store updates).
- Configure signing either in Android Studio (**Build → Generate Signed Bundle / APK → Android App Bundle**) or by adding a `signingConfigs.release` block in `android/app/build.gradle` that reads `keystore.properties` (store path/passwords in that untracked file). Do not hard-code secrets in Gradle files.
- Replace the placeholder launcher icon in `android/app/src/main/res/mipmap-*` (adaptive icon) before store submission.
- If you change `VITE_API_BASE_URL`, rebuild and re-run `npx cap sync android`. For local HTTP testing on a device use a debug network-security config or HTTPS tunnel; production stays HTTPS/WSS only (`allowMixedContent: false`).
- Android hardware back: closes modals/chat/square picker first via Escape, then `history.back()`, and only exits from root screens (`/`, `/menu`, `/login`, `/register`, `/forgot`). Keyboard: `adjustResize` + Keyboard plugin `body` resize; verify portrait/safe areas/chat composer on a real phone.

## Verified in this environment

- `npm run build` passes (TypeScript 7 + Vite 8), TypeScript `--strict`.
- Browser-tested (Chromium via OpenCode browser) against a local mock matching the backend contract:
  - boot → login navigation, empty-form validation, login error mapping (401 invalid credentials), 429 countdown (button disabled, message counts down, re-enabled), 
  - register → success banner with prefilled username, forgot-password step 1 → step 2 → login flash,
  - login → menu (date chip today «۱۱ دی ۱۴۰۵», gem/coin chips, unverified warning banner), profile: edit display name, verify email, change phone with `09…` → `+98…` normalization, change password with revoked-session message, logout, delete-account modal,
  - session restore after reload (refresh rotation + `/auth/me`) with only `refresh_token`, `refresh_expires_at`, `player` in `localStorage`.
- Jalali converter spot-checked (2024‑03‑20 → ۱۴۰۳/۰۱/۰۱, 2025‑03‑21 → ۱۴۰۴/۰۱/۰۱, 2027‑01‑01 → ۱۴۰۵/۱۰/۱۱).
- **Milestone 2 browser-tested against the local mock backend:** friends page loads friends/requests/blocks/mutes, username search finds players, requesting friendship with a blocked player shows «امکان ارسال درخواست دوستی وجود ندارد…», unblocking works, sending/accepting a friend request updates lists, public profile modal shows verified badges and actions, mute/unmute works, friend removal works via the confirmation dialog, profile edit/verify flows still pass, and `GET /auth/export` downloads the JSON file with a success toast.
- **Admin notifications browser-tested against the local mock (mock extended with `/notifications`, `/notifications/{id}/read`, `/mock/admin-notification` direct-WS push):** seeded normal + important notices load on `/menu`; unread important «تعمیرات سرور» force-opens the modal immediately (bell badge ۲), «متوجه شدم» marks it read (badge ۱, read marker `...:2` persisted in mock, modal closes); bell icon appears next to the chat icon in the topbar (`.notif-bell` directly before `.topbar-msg-link`); clicking the bell opens the notifications window at `left:16px top:72px` with «مهم»/«اطلاعیه» tags, titles, messages, Jalali timestamps (`۱۲ دی ۱۴۰۵، ۰۰:۰۶`) and marks the remaining normal notice read (badge cleared, `...:1` persisted); live push of normal «پیام زنده» via `/mock/admin-notification {push:true}` increases badge to ۱ without forced modal and appears in the window (then marked read); live push of important «هشدار زنده» force-opens the modal (badge ۱), acknowledging clears it; on `/game/game-host-1` the game actions row shows «چت بازی» + «اعلانها» next to each other (`scrollHeight === innerHeight === 714`), opening the in-game bell shows `.notif-panel-game` at `12,12` with 4 items, and a live important push during the game force-opens the modal over the game and acknowledges cleanly; reloading `/menu` after acknowledgements shows no forced modal and no badge.
- **Milestone 7 browser-tested against the local mock backend:** main menu shows the «پشتیبانی و همکاری» section with «گزارش خطا / ارائه ایده» and «حمایت مالی»; donation anchor has `href=https://daramet.com/amirhab`, `target=_blank`, `rel="noopener noreferrer"`; feedback modal opens with «گزارش خطا» active / label «شرح مشکل», empty submit shows «شرح مشکل را بنویس.», switching to «ارائه ایده» changes label to «شرح ایده» and empty submit shows «شرح ایده‌ات را بنویس.», submitting «تست گزارش خطا از منوی اصلی» closes the modal with success toast «گزارش خطا ارسال شد. ممنون از کمکت!» and the item is stored in mock `/mock/feedback` (`{category:"bug", status:"open", player_id:...}`); reopening, choosing idea and submitting `__ratelimit__` shows «تعداد درخواست‌ها زیاد است. لطفاً بعد از ۵ ثانیه دوباره تلاش کنید.» with send disabled; simulated offline/online events show Persian toasts «اتصال اینترنت قطع شد.» and «اتصال اینترنت دوباره برقرار شد.»; copy-audit script over `src/**/*.tsx` shows no English UI strings (only LTR placeholders/examples); `npm run build` passes (~130 KB gz JS, 13.6 KB gz CSS); Capacitor `npx cap add android` + `npx cap sync android` succeed (Android SDK/Gradle build not available in this environment).
- **Milestone 6 browser-tested against the local mock backend (mock extended with HTTP chat/DM/report endpoints and a minimal WebSocket server for test-only live push in `%TEMP%/ludo-mock-server.mjs`, not in repo):** DM page loads with empty state; «گفت‌وگوی جدید» modal shows friends list, opening سارا loads seeded history (۲ messages) and sending «سلام سارا، این پیام از تست است.» appends a bubble, updates the sidebar preview and persists the DM store; live `/ws/direct` push from `/mock/incoming-dm` appends to the open thread and clears unread; username search `reza` shows the result card and starts an empty thread (sending works); blocked user `nazanin` send shows «بین شما و این بازیكن مسدودسازی وجود دارد.» with input kept; message actions on سارا's message offer «گزارش پیام» only, empty reason shows validation error, valid report shows toast «پیام گزارش شد.», duplicate report shows «این پیام را قبلاً گزارش کرده‌اید.» inside the modal; own DM actions offer «حذف پیام» → confirm → removed + toast; incoming DM while on `/menu` raises badges on the topbar link (`۱ پیام خوانده‌نشده`) and menu tile, sidebar contact shows unread ۱, opening the conversation clears unread and shows the message; direct WS live push verified (no polling for DMs).
- **Milestone 6 in-game chat browser-tested (live game WS to mock WS):** game screen still fits the viewport (`scrollHeight === innerHeight === 714` at 816×714); «چت بازی» button opens the corner popup (`.chat-popup` inside `.board-wrap`, `bottom/left` corner, 214.7px on a 370.1px board at 816×714) showing seeded history «سلام بچه‌ها! آماده‌اید بازی شروع بشه؟»; verified popup rect is inside the board rect, no `.chat-overlay` backdrop exists, board center point is outside the popup, and page scroll stays 714; `/mock/incoming-game-chat` push arrives live via game WS and increments the chat unread badge while closed; opening the popup clears the badge and shows the pushed message; sending «سلام! من آماده‌ام.» via WS appears in the popup and persists; auto-scroll keeps the newest bubble visible in the compact message area (`atBottom === true`); **while the popup stayed open**, clicking «رول تاس» rolled ۶, four base pieces became movable, clicking «مهره 1، کاربر آزمایشی» moved a piece (movable count 4 → 0), and the popup/messages remained open and intact — confirming the board and controls stay interactive; `__ws_ratelimit__` triggers the Persian «بعد از ۵ ثانیه…» banner with live countdown and disabled send, then recovers and clears on the next send; own message actions show only «حذف پیام» → confirm → removed + toast «پیام حذف شد.»; opponent message actions show «گزارش پیام» only (non-host) and report succeeds; in hosted finished game (`game-host-1`, player index 0) opponent message actions include «حذف پیام» and host deletion removes it with empty state; chat-disabled (`POST /mock/chat-enabled {enabled:false}`) makes the game popup show only «چت توسط مدیر غیرفعال شده است.» (no input/composer) and the DM thread show the page-level notice with composer hidden (no messages); re-enabling restores both. `npm run build` passes (~124 KB gz JS, 13 KB gz CSS).
- **Milestone 5 browser-tested against the local mock backend:** hand shows 4 cards + gems + reroll button and layout stays within viewport; extra-dice (none target) modal description → play → chip «تاس اضافه…» appears and card removed; blockade (player target) × modal → opponent picker → select سارا → confirm (confirm disabled until selected) → chip «محاصره سارا محمدی»; roadblock (square target) → 52 clickable track-cell overlays + floating bar → select «خانه ۱۲» → play → roadblock chip + concrete marker on board; black hole → chip «سیاهچاله: خانه ۲۰» + swirl marker; hand-empty state; reroll confirm modal (cost 10 gems, showed ۱۲۰) → new 4 cards, gems refreshed to ۱۱۰ via `/auth/me`; mock effect injection showed all 13 global/player/toll/tether/parasite chips; when turn forced to opponent all hand cards and roll button become disabled. `npm run build` passes (~117 KB gz JS, 11.4 KB CSS).
- **Milestone 4 browser-tested against the local mock backend:** game screen renders the 15×15 board with bases, home columns, stars, pieces and names; rolling a 6 highlights the 4 base pieces, moving one places it on the start square and keeps the turn (extra roll); rolling 2 then moving highlights only the on-board piece, moves it and passes the turn to the opponent with disabled roll/pass; timer counts down and resets per turn; forcing state via mock poll updates the board/players; pass-turn works; setting 3 finished + 1 piece on step 54 and rolling exact 2 opens the winner modal («بازی تمام شد! برنده: کاربر آزمایشی / تبریک! تو بردی!»), finished state shows the «حذف بازی» button and deleting the finished game (confirmed) returns to `/lobbies` unlocked; active game «ترک بازی (تسلیم)» confirm modal forfeits and returns unlocked. Build passes (~112 KB gz JS, 9.4 KB CSS).
- **Milestone 3 browser-tested against the local mock backend:** lobbies page lists public rooms + my games with polling; create-lobby modal (private, 4 players) navigates to the waiting room showing host badge, join code and 4 slots with start disabled at 1 player; copy-code works; leave lobby (with confirmation) returns to `/lobbies`; wrong join code shows «اتاق یا بازی پیدا نشد.»; quick match modal (2 players) joins a public 2-player room, auto-starts and navigates to `/game/:id`; quick match 4 joins a waiting 4-player room; joining by code to a 4-player room shows the non-host waiting state; starting a 2-player host room enables «شروع بازی» and navigates to the game screen; «بازی‌های من» lists active games with «ادامه بازی». With the mock enforcing one-game-per-player: being in a waiting room shows the lock banner and disables create/quick/join; active game has no back button, «ترک بازی (تسلیم)» opens a confirmation modal, forfeiting navigates to `/lobbies` and unlocks creating/joining; waiting room «ترک اتاق» also confirms first. (The mock has no WebSocket upgrade, so the WS client's reconnect/backoff ran against a failing endpoint while 2s polling supplied updates; WS still needs a live-backend check.)
- **Not verified against the live production backend:** browser fetch from `http://127.0.0.1:5173` was blocked by the production CORS policy (origin not in `ALLOWED_ORIGINS`) — expected until the site origin is added as described above. End-to-end testing with real accounts on the deployed site remains to be done.

## Notes / limitations

- `localStorage` holds the refresh token + basic profile (per guide; access token stays in memory). No passwords are stored.
- Multi-tab concurrent refresh is not synchronized across tabs yet (single-tab works; M1 scope).
- DM conversation list, last-message preview and unread counts live in `localStorage` per player (`ludo.dm.v1:<player_id>`); there is no backend endpoint listing conversations or read receipts, so unread is client-side and live incoming DMs only arrive while the app is open (the direct WS is kept connected globally while signed in). Chat-disabled status is discovered from chat endpoint 403/WS errors because there is no public config endpoint.
- Live WS chat/DM behavior in this environment was verified against the temporary test mock (minimal WS server), **not** the production backend; real-server checks (two accounts, `/games/{id}/ws`, `/ws/direct/{id}`, rate limits, admin chat-off, blocked/muted rules) remain in `BACKEND_NOTES.md`.
- **No sound**: intentionally not implemented this milestone (per owner request); visual animations only, with reduced-motion respected.
- Android APK/AAB was not built in this environment (no Android SDK/Android Studio installed); `android/` project generation and `cap sync` succeeded, and device checks for Android back button, soft-keyboard resize, safe areas/notches, and release signing remain to be done on a machine with the Android SDK.
- Backend feedback feature (`POST /feedback`, admin Feedback tab, migration `0009_user_feedback`) was verified against the temp mock only; `pytest`/`alembic upgrade head`/live checks on the backend machine are listed in `BACKEND_NOTES.md`.
- End-to-end testing with two real accounts on the production backend (web + Android) remains the final delivery check.

## Next steps (delivery checklist)

All planned milestones (0–7) are implemented. Remaining delivery tasks:
1. Backend: run `pip install -r requirements.txt`, `alembic upgrade head` (adds `feedback_items` + `admin_notifications` / `notification_reads`), `python -m pytest -q` (including `tests/test_feedback.py` and `tests/test_notifications.py`), restart the service; verify `POST /feedback`, the admin **Feedback** tab, and the admin **Notifications** tab (send normal + important to all/one player, check live push and forced modal on real clients).
2. Web: `npm run build`, deploy `frontend/dist` (Caddy SPA fallback + `ALLOWED_ORIGINS` including the site origin) and run the two-account end-to-end flow on production.
3. Android: on a machine with JDK 21 + Android SDK 37/Android Studio, `npm run cap:sync`, generate a release keystore (keep it out of git), build AAB/APK, replace placeholder launcher icon, and test portrait, back button, soft-keyboard chat input, and safe areas on a real device.
