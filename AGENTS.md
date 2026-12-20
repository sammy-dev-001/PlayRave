# AGENTS.md

## Layout / real entrypoints

- Two independent npm apps, no root workspace: `frontend/` (Expo RN + react-native-web) and `backend/` (Express + Socket.IO). Install and run them separately; the README only covers frontend install.
- Frontend boot: `frontend/index.js` → `App.js` → `src/navigation/AppNavigator.js` → `src/navigation/groups/*`. Screens live in `src/screens/`, shared UI in `src/components/`.
- Backend boot: `backend/src/index.js` is a thin gateway (REST + sockets only). Flow: `src/socket/socketGateway.js` → `src/managers/GameRouter.js` → `src/games/*Engine.js`. REST routes are in `src/routes/*`. Keep game rules out of `index.js`.
- Engines return instruction objects (`broadcast`, `emit`, `schedule`, `schedule-ai`, arrays of instructions); `GameRouter.executeInstruction()` performs all socket I/O. Moves should carry a client `actionId` (server dedupes per room); `room.stateVersion` is incremented centrally and stamped on broadcasts.
- `backend/_backup_v1/` is a stale copy of managers — do not edit or mirror changes into it.
- `shared/contracts/` exists but is not imported by either app; treat it as documentation, not enforced types.

## Commands

```bash
cd frontend
npm install
npm start              # expo start; press w for web
npm run web            # expo start --web
npm run lint           # eslint src/
npm run format:check   # prettier --check src/
npm run typecheck      # tsc --noEmit
npm run build:web      # expo export

cd backend
npm install
npm run dev            # nodemon src/index.js, default port 4000
npm test               # jest; 2 suites of colocated src/**/*.test.js
npx jest src/games/ScrabbleEngine.test.js --runInBand
```

- Frontend has no test script; backend has no lint/format/typecheck scripts. No CI workflows or pre-commit hooks are configured, so run the relevant checks manually.
- `npm run update:preview` / `update:production` in frontend require a trailing update message argument.

## Environment / deployment gotchas

- Backend needs `backend/.env`: `MONGODB_URI`, `JWT_SECRET`, `PORT`, `NODE_ENV` (loaded via `dotenv` in `src/db.js`). Without Mongo, DB-backed features degrade; local socket/health routes still start.
- Three different backend URL paths exist: Socket.IO uses `EXPO_PUBLIC_BACKEND_URL` (`frontend/src/services/socket.js`, checked first); REST uses `Constants.expoConfig.extra.apiUrl` from `app.config.js` via `src/services/api.js`; voice chat uses `EXPO_PUBLIC_API_URL` in `VoiceService.*.js` with its own hardcoded Render fallback. Changing one env var does **not** retarget all clients.
- To point a local frontend at a local backend, comment out `EXPO_PUBLIC_BACKEND_URL` in `frontend/.env` and restart Expo with `-c`; socket.js then auto-detects the LAN IP from Expo's debugger host. REST still resolves via `app.config.js` (`APP_ENV`, default `localhost:4000`).
- `app.config.js` is a function whose `APP_ENV` selects API/socket URLs; `frontend/eas.json` sets `APP_ENV` per build profile. Vercel web builds inject `EXPO_PUBLIC_BACKEND_URL` from the **root** `vercel.json`; a second, different `frontend/vercel.json` also exists — confirm which Vercel project is active before editing.
- `.easignore` excludes `backend/`, `shared/`, `docs/`, `audio/`, root markdown/PDF, and native folders; EAS native builds regenerate native projects from `app.config.js` (CNG/prebuild).
- `backend/src/index.js` has an explicit CORS allowlist (Vercel hosts + localhost ports): add new web origins there.
- Backend shutdown handler allows 25s before forced exit to beat Render's SIGKILL; don't shorten without replacing the state-save/reconnect flow.

## Adding a game

- Online game requires touching four places: engine + `engineRegistry` in `backend/src/managers/GameRouter.js`, `OnlineGamesRegistry` in `frontend/src/data/GameRegistry.ts`, a `Stack.Screen` in `frontend/src/navigation/groups/OnlinePlayGroup.js`, and a case in `frontend/src/utils/gameNavigation.js` (shared by Lobby and rejoin paths).
- Local game requires `LocalGamesRegistry`, a screen in `LocalPlayGroup.js`, and `LocalGameSelectionScreen.js` (`AI_COMPATIBLE_GAMES`, `minPlayers`/`maxPlayers` filters). The registry comment claiming to be the single source of truth is inaccurate — navigation is manual.
- All game events should go through the `game-action` envelope (`{ roomId, eventName, payload, actionId }`) with an ack callback; raw events are only a legacy bridge in `socketGateway.js`.

## Platform / asset quirks

- `VoiceService.native.js` vs `.web.js` are resolved by Metro extensions. Expo Go cannot load `react-native-agora`; native code is lazy-guarded — never import that SDK unguarded at module scope.
- Scrabble dictionaries are full: client lazy-loads `src/data/scrabble-words.json` with `twl06-words.json` fallback; server uses the `sowpods` package via `backend/src/data/scrabbleWords.js`. README's "truncated to 5,000 words" note is stale; don't re-truncate.
- Web PWA caches are served from `frontend/public/service-worker.js` and `sw.js` (HTML/JS network-first). `frontend/src/service-worker.js` is a separate Workbox source file. `frontend/public/index.html` `#root` flex/`100dvh` sizing is required for split-screen local games on short viewports.
- `metro.config.js` adds `.txt` to asset extensions; `babel.config.js` runs `react-native-reanimated/plugin`. Don't remove either when touching dictionaries or animations.
- `PROJECT_TRACKER.md`, `analysis_results.md`, `product_audit.md`, and the audit PDF are planning/status notes, not executable truth; verify against code before acting on them.

## Core Engineering Rules (Strict)
1. **Server-Authoritative Game Logic:** All win conditions, score calculations, timers, and anti-cheat validations MUST run on the Node.js server—never trust client-side state for game outcomes.
2. **Synchronized Socket Events:** Whenever adding, renaming, or changing payloads for a WebSocket/Socket.io event, update BOTH the server listener/emitter and the React client handler in the same task.
3. **Game Isolation:** Keep each game's state machine, rules, and UI components modular and isolated so adding or editing one game never breaks other games or the main lobby.
4. **Memory & Listener Cleanup:**
   - In React: Always clean up socket listeners (`socket.off`) and `requestAnimationFrame` / intervals inside `useEffect` return functions.
   - In Node.js: Always destroy game loops, clear `setInterval` timers, and delete room state from memory when all players disconnect or a match ends.
5. **No Secrets in Code:** Never hardcode API keys, database URIs, or JWT secrets. Reference `.env` variables only.

## Development Workflow for AI Agents
- **Before Coding:** Read existing socket event schemas and room state structures before proposing changes.
- **Minimal Diffs:** Modify only the files relevant to the requested game or feature. Do not refactor unrelated games unless explicitly asked.
- **Verification:** After making changes, check for syntax/type errors and confirm that client/server event payloads match.