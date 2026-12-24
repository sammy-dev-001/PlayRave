# PlayRave Project Tracker

This document tracks current project status, architectural fixes, upcoming features, known issues, and roadmaps so context is never lost across sessions.

---

## 🚀 Recent Accomplishments & Deployed Updates

- **Socket Desync Architecture Fixes (Audit PDF Implementation):**
  - **P0 Fix 1 — Stale-Disconnect & Superseded Socket Races:** Rewrote `SessionManager.bindSocket()` to atomically swap socket pointers first, cancel pending disconnect grace timers, mark old sockets as `superseded: true`, notify clients with `'session-superseded'`, and disconnect stale sockets cleanly. Stale disconnect events from superseded sockets are safely ignored.
  - **P0 Fix 2 — Engine.IO Heartbeats & Volatile Watchdog:** Tuned server heartbeats (`pingInterval: 10000ms`, `pingTimeout: 10000ms`), enabled Socket.IO `connectionStateRecovery` with a 2-minute buffer, set `transports: ['websocket']` on mobile to eliminate polling churn, and converted client ping to a volatile watchdog calling `socket.io.engine?.close()` on 2 missed ACKs to trigger immediate reconnection.
  - **P0 Fix 3 — Cross-Platform Wake Watchdog (`LifecycleWatchdog.js`):** Replaced dead Web Locks with a unified, debounced wake-up engine hooking into `AppState` (native) and `visibilitychange`, `pageshow`, `focus`, `online`, and `resume` (web). On wake, verifies socket health via 2.5s volatile ping and immediately resurrects dead/zombie connections.
  - **P1 Fix 4 — Monotonic Versioning & Idempotent Actions:** Implemented monotonic `stateVersion` tracking in `GameRouter.js`, `ScrabbleEngine.js`, and `LudoEngine.js`. Game move submissions now include unique client `actionId`s deduplicated on the server to prevent double-moves from network retries.
  - **P1 Fix 5 — Hybrid HTTP Snapshot & Action Fallback (The BGA Pattern):** Implemented `GET /api/rooms/:roomId/state?sinceVersion=N` (returns 204 if up-to-date; full snapshot if drifted) and `POST /api/rooms/:roomId/actions` (idempotent HTTP fallback if WebSocket move ACK times out). Integrated version gap detection and a gentle 12s foreground safety poll in `useGameDisconnectHandler.js`.
  - **P2 Fix 6 — Graceful Drain on Render Shutdown:** Configured `io.close()` with a 25-second timeout inside `handleShutdown()` in `index.js` to beat Render's 30s SIGKILL limit, ensuring active players reconnect seamlessly without hanging until the process is abruptly killed.
- **Scrabble Mobile Viewport Header Readjustment:**
  - Redesigned the top score strip in `OnlineScrabbleScreen.js`. Implemented responsive flex scaling (`scoreStripContentSpread`, `playerScoreChipFlexible`, and `playerScoreChipCompact`) so that when 3 or 4 players are in a match, all player names and scores fit across mobile screens without cutting off the 3rd or 4th player.
- **Never Have I Ever, Truth or Dare, & Would You Rather Expansions:**
  - Expanded question libraries across all categories and ensured every session starts from a randomized index.
- **Memory Chain Fix:**
  - Fixed sequence generation to ensure replicated flow strictly uses board elements.
- **Home Screen Party Utilities & Micro-Games:**
  - Enhanced 3D Coin Flip with Best-of-3 mode and tactile haptics.
  - Live Audience Poll and Spin & Win Giveaway Wheel.
- **Local Play Expansions:**
  - Built Local Math Blitz (Solo 60s Time Attack + 2-Player Split-Screen Duel).
  - Resolved Math Blitz & Button Mash Split-Screen Blank Screen on Web: Fixed `#root` in `frontend/public/index.html` to `display: flex; flex-direction: column;` so React Navigation `NativeStackView` stack containers propagate full viewport height on Web, added explicit `flexBasis: 'auto'` and `minHeight: '100vh'` guards on split-screen containers (`LocalMathBlitzScreen.js`, `LocalButtonMashScreen.js`), separated countdown/gameover overlays cleanly, and switched `sw.js`/`service-worker.js` HTML/JS caching to network-first to eliminate stale bundle caches. Added safe parameter guards in `MathBlitzScreen.js`.
  - Built Local The Imposter (Pass-and-play) & expanded/rebalanced word pairs (removed synonym pairs across frontend & backend, added Weather & Nature + Professions categories, added bidirectional deduplication and randomized word-polarity assignment).
  - Built Local Button Mash (2-Player split-screen) and fixed wall-clock playing timer accuracy (eliminated tap-triggered `useEffect` interval resets, added timestamp anchoring and ref-backed tap tallies).
  - Filtered single-player VS-AI games (`whot-ai`, `connect-four`, `checkers`, `scrabble`, `tic-tac-toe`) out of `LocalGameSelectionScreen` when 2+ local players are active, and upgraded Local Ludo (`LudoDifficultyScreen.js`, `LudoVsAIScreen.js`) to support 1-4 human pass-and-play seats with automatic corner color assignment and AI bot fill for empty seats.
  - Enabled 2-player local pass-and-play support for `tic-tac-toe` (`LocalTicTacToeScreen.js`), `connect-four` (`ConnectFourScreen.js`), and `checkers` (`CheckersVsAIScreen.js`) when exactly 2 players are in `LocalPartySetup` (shown only for 1P vs AI or 2P local parties, hidden for 3+ player parties).
  - Refactored Ludo board UI & tokens (`LudoBoardUI.js`, `LudoVsAIScreen.js`, `OnlineLudoScreen.js`) to match the neon rave aesthetic using `react-native-svg` and `expo-linear-gradient`: midnight-ultraviolet glassmorphic track tiles (`#070714`–`#0D0B21` with `#2B1E54` borders), vibrant gradient-filled home-stretch tiles, double-lined neon corner bases with geometric equalizer lines and color-matched 2×2 circular pads, 4-way converging SVG center triangles with nested neon chevrons, SVG safe stars & entry arrows, and glowing 5-point SVG star tokens with native-driver movable pulse highlights.
  - Fixed iPhone 11 mobile browser Start Party button visibility (`LocalPartySetupScreen.js`, `NeonContainer.js`, `index.html`, and related screens) by replacing `100vh` with dynamic `100%`/`100dvh` flex sizing and `minHeight: 0`, removing web `KeyboardAvoidingView`, and making `LocalMathBlitzScreen.js` split-screen duel responsive to compact viewport heights.
  - Optimized local party games for 4+ players: enforced `minPlayers`/`maxPlayers` filtering in `LocalGameSelectionScreen.js`, replaced `LocalTriviaScreen.js` overlapping corner buzzers with a non-overlapping 2–8 player Buzzer Dock (`maxPlayers: 8`), expanded `MemoryMatch` to 8 players, and added scrollable layouts on multi-player results/turns (`SpeedCategoriesScreen.js`, `MemoryChainScreen.js`, `WouldYouRatherScreen.js`, `RealTalkScreen.js`, `LocalCharadesScreen.js`).
  - Upgraded project to Expo SDK 58 (`expo@^58.1.0`, React `19.3.0`, React Native `0.88.1`) for Expo Go compatibility: migrated `SoundService.js` & `app.config.js` from removed `expo-av` to `expo-audio`, added Expo Go lazy-load guard around `react-native-agora` in `VoiceService.native.js`, installed `@expo/vector-icons` explicitly, raised `ios.deploymentTarget` to `16.4`, and updated `tsconfig.json` for TypeScript 6.
- **Online Multiplayer Ludo:**
  - Authoritative `LudoEngine.js` + `OnlineLudoScreen.js` with responsive neon board aesthetics, Android/iOS safe-area nav avoidance (`useSafeAreaInsets`), neon dot-pip `OnlineDie`, and 4-stage tabletop roll-out dice physics synchronized across all connected players.
- **Local & VS AI Ludo Upgrades (`LudoDifficultyScreen.js`, `LudoVsAIScreen.js`):**
  - Added `2 Houses (1v1)` vs `1 House (4-Way)` mode for both solo vs AI and 2-player local pass-and-play (8 tokens to win in 1v1, zero bots for 2 humans) with owner-aware captures/blockades.
  - Added interactive 2×2 corner mini-board house picker + **Side-by-Side (Face-to-Face)** default (`Pink & Green` bottom vs `Cyan & Yellow` top) and **Diagonal** presets.
  - Added corner-docked / edge-centered Dice Trays (zero board shift, rotated 180° on the top edge for 2-human face-to-face play) and 4-stage tabletop roll-out physics animation (arc toss, counter-spin, face tumble, damped double bounce + haptics, readable hold, and smooth return glide) with Reduce Motion fallback.
- **Scrabble Full-Board Fit, Desktop Rack Fix, Docked Controls, & Back-Nav Fix:**
  - Measured exact board viewport via `onLayout` and removed nested board `ScrollView`s in `OnlineScrabbleScreen.js` and `ScrabbleScreen.js` so all 15×15 cells fit on mobile and desktop at once.
  - Rewrote `DraggableRack.js` with tile-content fingerprinting (`letter:value`), active-drag-only transforms, and `blur`/`pointercancel` cleanup so desktop tiles never vanish.
  - Docked compact Chat (with unread badge), Mic (`VoiceChatPanel compact`), and Sound/Music (`MuteButton`) cleanly in the Scrabble header via `InGameOverlay.js` (`hideVoiceButton`, `hideMinimizedChatButton`, controlled chat state) so nothing blocks the board.
  - Fixed React Navigation 7 local-game exit stack loop (`ScoreboardScreen.js`, `ScrabbleScreen.js`, `LudoVsAIScreen.js`, `LocalGameSelectionScreen.js`) using `popTo`/`replace` and an explicit `LocalGameSelection` back handler.
- **Active-Game Voice/Mic Fixes (`VoiceService.native.js`, `VoiceService.web.js`, `VoiceChatPanel.js`, `VoiceToggle.js`):**
  - Made `toggleMute()` synchronous/boolean-safe, implemented native `rejoinChannel()` and `restartMicTrack()`, added Android `RECORD_AUDIO` runtime permission checks, added pub-sub UI sync, wrapped recovery in `try/finally`, unified channel names (`playrave-${roomId}`), and updated Render fallback URLs.
- **Non-Host Active-Match Rejoin Fix (`roomManager.js`, `GameRouter.js`, `socketGateway.js`, `HomeScreen.js`, `JoinScreen.js`, `LobbyScreen.js`):**
  - Extended `RoomManager.joinRoom` / `_findExistingPlayer` to match returning players by `userId`, `previousUserId`, or exact `playerName` before `isAway` flips; added `GameRouter.rebindPlayerUserId()` so active game engines preserve hands/turns/scores if a returning player's `userId` changed; added membership-aware `check-room` (`canPlayerRejoin`) and cleared stale `LAST_SESSION` on intentional leave/kick. Added `roomManager.test.js` (7/7 backend Jest suites, 32/32 tests passing).
- **Server-Authoritative Party Tools & Local SVG QR (`PartyToolsManager.js`, `LivePollModal.js`, `GiveawayWheelModal.js`, `QRCodeModal.js`):**
  - Built server-authoritative `PartyToolsManager.js` (unit-tested in `PartyToolsManager.test.js`) with live Socket.IO rooms for Live Poll and Spin & Win, plus offline fallback and pure-SVG local QR generation (`qrcode-generator`).
  - Updated both Live Poll and Spin & Win to start completely blank by default (draft poll builder + optional templates; empty wheel + Clear/Shuffle + goes live once 2+ entries are added).
- **Liquid Glass Redesign, OTA Update UX, & Android Icon Reliability:**
  - Implemented OTA-compatible Liquid Glass material system across 43 frontend files (optical rims, Android zero-blur scroll optimization, Reduce Transparency/Motion support, SVG radial glows, uniform rounded Android borders).
  - Added in-app `"Update ready — Restart"` banner (`OTAUpdateManager.js`) and active Update ID readout in `SettingsScreen.js`; preloaded `Ionicons`, `Feather`, and `MaterialCommunityIcons` fonts in `App.js` (`useFonts` + per-family retry guard) to prevent blank vector icons after Android OTA reloads.
  - Added desktop web frosted sticky `TopHeader`, missing-name modal + `HapticService.error()` validation on both Host & Join flows (`HomeScreen.js`, `JoinScreen.js`), game Favorites/Recents filters (`GameGridCard.js`), and connection slow/timeout Retry/Cancel overlays.
- **Full Scrabble Lexicon:**
  - Expanded dictionary to 267,751 official tournament words across client and server.
- **Mobile Vector Icons Fix & Home Header Simplification:**
  - Solved missing icons after Android OTA updates by routing `@expo/vector-icons` on native to an SVG-first `VectorIcons.native.js` backed by 332 extracted glyph paths (`iconSvgPaths.js`) plus fresh checksum-rebuilt `.ttf` fallbacks (`PlayRaveIonicons.ttf`, `PlayRaveFeather.ttf`, `PlayRaveMaterialCommunityIcons.ttf`) and decoupled Google Fonts from icon font loading in `App.js`.
  - Simplified Home screen profile header (`ProfileSection.js`, `HomeScreen.js`): removed the `LVL 1 ROOKIE` badge and merged the duplicate guest name input directly into the tappable glass username pill.
- **Offline Sound Assets Bundling (`SoundService.js` + `assets/sounds/`):**
  - Replaced all remote `cdn.freesound.org` SFX and music URLs (including 6 dead 404 CDN links and 2 previously empty slots: `elimination` & `countdown`) with 12 verified, CC0 public-domain MP3 files bundled locally (~192 KB total) for 100% offline audio reliability.
- **Ayo / Oware (West African Mancala — Online & Local):**
  - Built server-authoritative `AyoEngine.js` (Abapa rules: counter-clockwise sowing, 12+ skip-origin full laps, backwards 2/3 chain captures, Grand Slam protection, mandatory feeding, 25-seed win & 24–24 draw, tournament pairing with AI bye, and forfeit cleanup on disconnect) + 8 Jest unit tests in `AyoEngine.test.js` (8/8 backend suites, 41/41 tests passing).
  - Built theme-aware `AyoBoardUI.js` (glowing carved pits, deterministic seed clusters, counter-clockwise flow guides, capture flashes, perspective flip), `ayoRules.js` (shared Abapa rules + Easy/Medium/Hard alpha-beta AI), `AyoDifficultyScreen.js`, `AyoVsAIScreen.js` (1P vs AI + 2P Pass-and-Play), `OnlineAyoScreen.js` (`game-action` envelope + animated move trail), and custom neon artwork (`game_ayo.webp`).
- **Full-Resolution WebP Image Optimization (`assets/images/`, `GameIcon.js`, `themes.js`):**
  - Converted all 33 game cards (`game_*.png` + `game_ayo.jpg`) and `neon_background.png` to full native resolution WebP (`quality=90, method=6`), cutting image payload from **44.99 MB → 3.54 MB (-92.1%)** with zero dark-gradient banding and full desktop/retina sharpness while preserving `icon.png`, `adaptive-icon.png`, `splash-icon.png`, and `favicon.png` as PNGs.
- **Online Ludo 1:1 Parity Upgrade (`LudoEngine.js`, `LudoEngine.test.js`, `OnlineLudoScreen.js`):**
  - Rebuilt Online Ludo to match Local Ludo 1:1: **2 dice per turn** with selectable die order, **Double-6 (`[6, 6]`) bonus roll**, **Kamikaze Capture** (victim returns to yard & attacker crowns home immediately), **2-House 1v1 mode** (8 tokens per player: Pink & Green vs Cyan & Yellow) for 2-player online rooms (1 house each for 3–4 players), owner-aware blockades, edge-docked dual-dice trays, 4-stage 2-dice tabletop roll-out physics, `InGameOverlay` chat/voice, and 6 new Jest tests (`9/9` backend suites, `47/47` tests passing).
- **Color Rush / Multi-Screen `userId` Score Fix & Music Toggle Resume Fix:**
  - Fixed persistent `userId` vs `socket.id` score/standings matching across `ColorRushScreen.js` (+ `ColorRushEngine.js`), `MathBlitzScreen.js`, `ButtonMashScreen.js`, `NeonTapResultsScreen.js`, `LieDetectorScreen.js`, `MVPVotingScreen.js`, `TeamSetupScreen.js`, and `PlaylistSetupScreen.js`.
  - Fixed `SoundService.toggleMusicMute()` losing `currentMusicName` after `stopMusic()` by tracking `lastRequestedMusic`.
- **Three New Flagship Games — Snakes & Ladders, Wavelength, & Nigerian Draft (10×10):**
  - **Snakes & Ladders (`SnakesLaddersEngine.js`, `SnakesLaddersBoardUI.js`, `SnakesLaddersSetupScreen.js`, `SnakesLaddersScreen.js`, `OnlineSnakesLaddersScreen.js`):** 10×10 zig-zag neon board with custom SVG laser ladders & curvy plasma serpents, tabletop dice roll-out physics, step-by-step hop & portal glide animations, exact-100 bounce-back, 6-bonus / triple-6 forfeit, Online 2–4P + Local 1–4P (with 1–3 AI bots or Pass-and-Play).
  - **Wavelength (`WavelengthEngine.js`, `WavelengthDial.js`, `OnlineWavelengthScreen.js`, `LocalWavelengthScreen.js`):** Anti-cheat server-authoritative Psychic spectrum game (target angle stripped from guesser network payloads until reveal), interactive touch/mouse SVG semicircle dial with 2-3-4-3-2 bullseye wedges, precision +/- fine-tuning, multi-player reveal pins, Online 2–10P + Local 2–10P Pass-and-Play + 1P Solo AI Psychic Challenge.
  - **Nigerian Draft 10×10 (`DraftEngine.js`, `DraftBoardUI.js`, `DraftDifficultyScreen.js`, `DraftVsAIScreen.js`, `OnlineDraftScreen.js`):** Authentic 10×10 International Draughts (20 pieces each, backward captures by men, long-range Flying Kings, mandatory maximum-capture rule, end-of-turn-only king promotion), perspective-flipped 10×10 board with SVG jump trajectories, Online 1v1/Tournament + Local 1P vs Easy/Medium/Hard alpha-beta AI + 2P Pass-and-Play.
  - Added 3 full-resolution 1024×1024 WebP artworks (`game_snakes_ladders.webp`, `game_wavelength.webp`, `game_draft.webp`) and 3 new Jest suites (`12/12` backend suites, `60/60` tests passing).
- **Motion, Interaction & Liquid Glass Experience Polish:**
  - Built shared `reduceMotion`-aware 60fps primitives (`MotionPrimitives.js`: `TactilePressable`, `AnimatedEntrance`, `AnimatedNumber`, `GlassSheetModal`).
  - Added fluid native-stack screen transitions (`AppNavigator.js`), subtle screen entrance lift (`NeonContainer.js`), and staggered entrances on `HomeScreen.js` and `SettingsScreen.js`.
  - Brought Liquid Glass surfaces to life (`GlassView.js`: opt-in subtle `ambientLight` diagonal reflection drift + `pressed` specular highlight wash; kept all Android Fabric zero-elevation & uniform-border protections intact).
  - Upgraded `ConfirmModal.js`, `QRCodeModal.js`, `ErrorToast.js`, `NeonButton.js` (real `ActivityIndicator`), `GameGridCard.js` (spring press + heart bounce), `BackButton.js`, and Home/Lobby/Profile cards.
  - Redesigned Connection Status Banner (`ConnectionUIContext.js`, `ConnectionStatusOverlay.js`, `ConnectionStatusDot.js`): swipe-to-dismiss with spring/bounce-away exit, hidden completely when connected ("normal connectivity is invisible"), Red/Amber pulsing dot right beside the `OnlineLobbyCard` flash icon (and non-Home headers during outages only), 1-tap restore, Retry button, auto-hide on recovery, and zero interference with background reconnection.
  - Fixed functional controls: bidirectional `SoundService`/`HapticService` pub-sub sync (with `AsyncStorage` persistence for haptics) across Settings & headers, controlled Settings username with Save + `Saved ✓` feedback, removed dead gear button in `PlayerList.js`, added 4 missing game entries in `CurrentGameCard.js`, tap-to-copy room code in `HeaderIcons.js`, offline SVG `QRCodeModal` in `LobbyScreen.js`, search clear (`✕`) buttons on game selection screens, real bundled audio in `Soundboard.js`, disabled button visual states, and `onRequestClose` handlers on 8 victory modals.

---

## ⚡ New Feature Focus: Home Screen Party Utilities & Micro-Games
Quick-access, low-friction party tools anchored directly at the bottom of the **Home Screen**:

### 1. 🪙 Quick Coin Flip
- **Concept:** Instant 50/50 decision maker for bets, who-goes-first, or tiebreakers.
- **Features:** 3D animated coin flip with sound effects and haptic feedback. Instant result without creating an online room, with an optional "Best of 3" toggle.

### 2. 🎡 Spin & Win (Giveaway Wheel of Names)
- **Concept:** Room-based dynamic giveaway / selection wheel.
- **Flow:**
  1. Host taps **Spin & Win** to open a room (generates link + QR code).
  2. Anyone who joins via link or QR code is automatically added as a colorful named wedge on the wheel in real-time.
  3. Host can also manually type extra names/options if desired.
  4. Host spins the wheel: physics deceleration, clicking tick sound, confetti explosion, and dramatic winner announcement synchronized across all connected screens.

### 3. 📊 Live Audience Poll
- **Concept:** Instant live interactive voting with bar chart visualization.
- **Flow:**
  1. Host creates a poll question with 2–6 custom options (or picks a quick party template).
  2. Players join instantly via QR code or link on their phones.
  3. Real-time voting with live neon bar charts animating percentages and vote counts as they arrive.
  4. Host can reveal/hide live results, lock voting, and highlight the winning choice.

---

## 🚧 Current Priorities & Roadmap Workstreams

### 1. 🧮 Local Mode Expansions (Offline & Party Pass-and-Play)
- [x] **Local Math Blitz / Math Quiz:**
  - **Solo 60-Second Blitz / Time Attack:** Dynamic difficulty (Easy/Medium/Hard), combo multiplier streaks (x1–x4), custom neon keypad, sound/haptic cues, and local high score tracking via AsyncStorage.
  - **Pass & Play / 2-Player Split-Screen Duel:** Two players facing opposite ends of the screen, racing head-to-head to solve equations with wrong-answer penalty delay and first-to-10 win condition.
- [x] **Local The Imposter (Undercover / Spyfall):**
  - Pass-the-phone confidential word distribution with hold-to-reveal privacy cards, 100+ curated word pairs across 10 categories (including Naija/Afro Vibes and Pop Culture), interrogation timer with first-speaker selection, voting/accusation, and Imposter last-guess redemption.
- [x] **Local Button Mash:**
  - 2-player split-screen rapid tapping duel featuring Tug of War plasma beam, 10s Speed Blitz, and First to 100 Target Race, plus Solo CPS Drill with performance tiers (Sloth to Godlike).
- [ ] **Local Word Rush & Type Race:**
  - Offline solo anagram and typing speed challenges.

### 2. 🎲 Ludo Evolution (Board Redesign & Online Multiplayer)
- [x] **Ludo Board Aesthetics & Modern Layout:**
  - Responsive dynamic viewport scaling (`Math.min(SW - 16, SH - 240, 460)`) preventing mobile cramped layout; neon-illuminated corner bases, high-contrast tracks, glowing star safe zones, and center crown badge.
- [x] **Online Multiplayer Ludo:**
  - Full authoritative backend `LudoEngine.js` (2–4 players, balanced diagonal seats, dice rolls, 3-consecutive-sixes forfeiture, token captures with bonus rolls, home column runs, and winner rankings).
  - Frontend `OnlineLudoScreen.js` with animated dice physics, glowing movable token ripple animations, live 4-player HUD score pips, and auto-rejoin disconnect resilience.

### 3. 📚 Game Integrity & Dictionary
- [x] **Full Scrabble Dictionary & Server-Side Validation:**
  - Expanded lexicon to the complete 267,751-word official tournament SOWPODS/TWL/CSW dictionary on both client (`scrabble-words.json`) and server (`backend/src/data/scrabbleWords.js`).
  - Synchronous lazy-loading fallback ensuring zero false rejections from unawaited dictionary promises in local and online games.

### 4. 🌐 Connection, Lobby & Social Quality of Life
- [x] **Socket Desync Architecture Fixes:**
  - Superseded socket protection, Engine.IO heartbeat tuning, volatile watchdog, cross-platform `LifecycleWatchdog`, monotonic `stateVersion`, and hybrid HTTP snapshot/action fallback.
- [x] **Rejoin In-App Reminder / Banner:**
  - Persistent, non-blocking glowing neon match banner at the top of the Home Screen powered by `useFocusEffect` to catch disconnections instantly on return.
  - Automatically persisted in `SocketService.setRoomData` across both hosts and guests for instant 1-tap "RESUME ▶" match re-entry.
- [ ] **Custom Room Names & Quick Filters:**
  - Tagging and filtering public lobbies by vibe (e.g., "Casual", "Spicy", "Competitive", "Speed").
- [x] **Offline Sound Assets Bundling:**
  - Downloaded and bundled all 12 SFX & music tracks locally in `assets/sounds/` (verified CC0 replacements for dead CDN URLs and empty `elimination`/`countdown` slots) for 100% offline audio reliability.

### 5. ♟️ Strategic & Heritage Additions
- [ ] **Chess (Online & Offline vs Stockfish/AI):**
  - 2-player turn-based board game with move validation, check/checkmate detection, and ELO ratings.
- [x] **Ayo / Oware (African Mancala):**
  - Iconic traditional 2-player seed-sowing strategy game (Abapa rules) implemented for Online 1v1/Tournament, Local 1P vs Easy/Medium/Hard AI, and Local 2P Pass-and-Play.

---

## 🎯 Immediate Action Items
- [x] Implement **Socket Desync Architecture Audit fixes** (P0-1, P0-2, P0-3, P1-4, P1-5, P2-6).
- [x] Fix **Scrabble mobile header view** to clearly show 3+ players and scores.
- [x] Build **Local Math Blitz / Math Quiz screen** (Solo 60s Time Attack + 2-Player Split-Screen Duel).
- [x] Register Local Math Blitz in `LocalGamesRegistry`, `LocalPlayGroup.js`, and `LocalGameSelectionScreen.js`.
- [x] Build **Local The Imposter** (Pass-and-play).
- [x] Build **Local Button Mash** (2-Player split-screen).
- [x] Redesign **Ludo Board layout & aesthetics**.
- [x] Build **Online Multiplayer Ludo** (`LudoEngine.js` + `OnlineLudoScreen.js`).
- [x] Upgrade **Scrabble & Word Rush Dictionary** to 267,751 words across client and server.
- [x] Implement **Home Screen Rejoin Banner & useFocusEffect detection** (fixed non-host active-match rejoin, `GameRouter.rebindPlayerUserId`, and membership-aware `check-room`).
- [x] Redesign **Liquid Glass theme** across app + fix Android icon font preloading (`App.js`).
- [x] Make **Live Poll & Spin & Win** server-authoritative (`PartyToolsManager.js`) with blank-start draft flows and local SVG QR codes.
- [x] Fix **Scrabble full 15×15 board fit, desktop rack vanish bug, docked header chat/mic, & local back-nav loop**.
- [x] Upgrade **Local & Online Ludo** with safe-area nav avoidance, 2-house 1v1 custom corner picker, face-to-face dice docks, and 4-stage roll-out dice animation.
- [x] Fix **Android OTA missing vector icons** (`VectorIcons.native.js` SVG-first renderer + fresh icon TTFs) and simplify Home header (`ProfileSection.js`).
- [x] Bundle **all offline sound assets** in `frontend/assets/sounds/` and replace all CDN URLs in `SoundService.js`.
- [x] Build **Ayo / Oware** end-to-end (Online `AyoEngine.js` + `OnlineAyoScreen.js`, Local 1P vs AI & 2P Pass-and-Play, custom artwork, and Jest unit tests).
