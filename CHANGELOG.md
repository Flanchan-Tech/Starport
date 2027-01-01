# Changelog

## v0.7.2 — 2026-12-25

- Home replaces the duplicated Windows preview with **Development Roadmap** (RSI
  Release View) and **Crowdfunding Milestones** (Star Citizen Wiki stats).
- Both use 6-hour local caches, manual refresh and retry-friendly fallbacks.
- Adds source audit tooling, 42Kit localization fetch/rebuild automation and repository
  preparation for Windows/GitHub (repository-only changes, 2026-12-28).
- Repository published at <https://github.com/Flanchan-Tech/Starport> with a
  feature/promo README, CI and dependency updates (2026-12-28).
- Project license set to **CC BY-NC 4.0** (`LICENSE`); the public v0.7.2 APK now
  uses Android debug signing and is distributed via GitHub Releases (2026-12-29).

## Windows desktop — 2026-12-29

- First Windows desktop release (**Tauri 2 + WebView2**) with full Android feature
  parity: home, ships, Wikelo, loadout lab, crafting, database, UEX codex, market,
  trade routes, mining solver, hangar, settings and global search.
- Desktop layout: persistent left sidebar, wide card grids, 12-column home,
  two-column settings/hangar, sticky calculator side rail and centered dialogs;
  default window 1360×860, minimum 1100×720. Android/Web mobile layout unchanged
  below the 1024px breakpoint.
- Native Rust bridge (`http_request` via reqwest/rustls) for CORS-free upstream
  sources, `open_external` for system-browser links, HashRouter on desktop,
  `Ctrl+K` / `Ctrl+,` shortcuts.
- NSIS installer `Starport_0.7.2_x64-setup.exe` and portable zip built and
  published as v0.7.2 release assets; Windows builds are currently **unsigned**.
- Desktop polish (2026-12-29): 240px rail; mobile-style utility bar removed from
  top-level pages; ship mode switch + search, market search + sort chips and
  database tabs + search aligned in shared desktop toolbars; ship cards become
  three-column vertical posters (at the default window) with equal-height rows;
  market/database lists use two columns; desktop hover states for cards.

## Windows game tools — 2027-01-01

- Native game installation detection (`detect_game_installations` /
  `inspect_game_installation`): scans common RSI locations on A–Z drives for
  LIVE / PTU / EPTU / HOTFIX / TECH-PREVIEW and accepts a validated manual path.
- **航行日志** (`/logbook`): read-only `Game.log` analysis in Rust — PU sessions,
  jurisdiction / monitored-space notifications, vehicle channel board/leave,
  driver-control release, internal transit, vehicle spawn/stow, loadout changes
  and insurance claims; vehicle activity summary. The page states that
  `Game.log` has no player world coordinates and the route is an event
  reconstruction, not a continuous track.
- **游戏汉化** (`/localization`): 42Kit full / both / half / original
  `global.ini` variants with streamed download, size + UTF-8 + key-count
  validation, cache reuse via HEAD `Content-Length`, progress events; backups
  of `global.ini` + `user.cfg` under the app data directory; atomic injection
  into `data\Localization\chinese_(simplified)\global.ini`; only the
  `g_language` line in `user.cfg` is replaced (comments, other settings, CRLF
  and `g_languageAudio` preserved); restore latest / per-backup with a
  pre-restore snapshot; injection and restore refuse while `StarCitizen.exe`
  is running.
- Windows-only sidebar group「游戏」, shared installation picker, new
  `game-tools.css`; web / Android show an explicit「仅 Windows 桌面版支持」
  fallback and never render native controls.
- Tests: Rust `cargo test` 7/7; browser fallback QA 16/16
  (`tests/qa-windows-game-tools.mjs`); sandbox end-to-end verification of all
  four variants, cache reuse, byte-identical restore, running-game guard and
  read-only E: hashes; sidebar fits 1100×720 (`scrollHeight=720`).

## Windows game tools hang fix — 2027-01-01

- **Root cause**: `check_game_running()` ran `tasklist.exe …` through
  `Command::output()` with no timeout. `tasklist.exe` goes through WMI
  (`framedynos.dll`); when WMI stalled, both `get_localization_state` (async)
  and `detect_game_installations` never returned. The logbook page's
  “正在解析 Game.log…” spinner was actually waiting on installation
  detection. `detect_game_installations`, `inspect_game_installation` and
  `analyze_game_log` also executed blocking work on the Tauri / WebView2 UI
  thread, freezing the whole window.
- **Fix**: replaced the `tasklist` subprocess with native Toolhelp process
  enumeration (`CreateToolhelp32Snapshot` / `Process32FirstW` /
  `Process32NextW`) wrapped in a 3-second hard timeout — no WMI, no child
  process, no redirected pipes. `detect_game_installations`,
  `inspect_game_installation` and `analyze_game_log` are now `async` commands
  running through `spawn_blocking`; localization state and game-settings
  read / preview / apply / restore also run on the blocking pool.
- Frontend: shared `withTimeout` guard (15 s installation detection and manual
  folder inspection, 20 s log / localization / settings reads) with retry
  actions, so a slow backend can no longer leave the game-tool pages spinning
  forever.
- Tests: Rust `cargo test` **14/14** (added native process-enumeration and
  bounded-check tests); `npm run typecheck`; browser fallback **23/23**;
  desktop layout **25/25**; smoke. On the optimized QA build,
  `detect_game_installations` average dropped 235 → 16 ms, localization state
  336 → 106 ms and game-settings state 225 → 15 ms, with zero `tasklist`
  processes spawned; 100 concurrent / 84 heavy calls and 42 rapid route loads
  completed with no timeouts. Fake `StarCitizen.exe` guard verified for
  detection, localization state and settings, with localization injection
  refused. Production package loaded logbook / localization / settings via
  real mouse clicks while remaining responsive. Rebuilt release: setup
  `c2fc3420…` (27,427,796 bytes), portable `6738b85f…` (28,590,982 bytes),
  `starport.exe` `c3aa952b…` (38,789,120 bytes).

## Windows game settings, search overlay & entertainment — 2027-01-01

- **游戏设置** (`/game-settings`, Rust `game_settings.rs`): whitelist editing of
  11 common `user.cfg` CVars (`r_DisplayInfo`, `r_VSync`, `sys_MaxFPS`,
  `r_MotionBlur`, `r_Sharpening`, `r_SSDO`, `r_DepthOfField`, `r_Fullscreen`,
  `r_FullscreenWindow`, `r_Width`, `r_Height`); values can be left to game
  defaults; range / enum / step validation; diff preview with old/new lines and
  warnings (e.g. fullscreen + borderless both enabled); backup before writing
  under app data `game-tools/settings/backups/<rootHash>/`; rollback on
  failure; restore latest / individual backups with a pre-restore snapshot;
  every non-whitelisted line, comment, BOM and line ending preserved; writes
  refused while `StarCitizen.exe` is running.
- **Hotkeys + search overlay** (`overlay.rs`, `/overlay`): three configurable
  global shortcuts (defaults `Ctrl+Shift+Space` overlay, `Ctrl+Shift+E`
  entertainment, `Ctrl+Shift+L` click-through lock) via
  `tauri-plugin-global-shortcut`, persisted to `game-tools/overlay.json`,
  with recording UI, validation, duplicate detection and rollback to previous
  shortcuts when registration fails. The search overlay is a transparent,
  frameless, always-on-top 760×640 window with a dark frosted-glass panel,
  searching ships, blueprints, UEX items, commodities and missions through the
  shared `/search` index; arrow keys + Enter open the result in the main
  window, Esc / losing focus hides it, hotkey toggles visibility.
- **舰载娱乐系统** (`entertainment.rs`): one borderless always-on-top
  resizable native window with a lightweight local toolbar WebView
  (`entertainment.html`, independent Vite entry) and an external-page WebView
  (local start page `public/entertainment-start.html` with Bilibili /
  YouTube / bilibili FM / Bing / Twitch / NetEase Cloud Music shortcuts).
  Web content resizes with the window; losing focus hides the toolbar and lets
  the page fill the window; regaining focus restores it. Toolbar: back,
  forward, reload, start page, address bar, clear cache (WebView2
  `ClearBrowsingData` with `DISK_CACHE | CACHE_STORAGE`, preserving cookies
  and localStorage), click-through lock (`set_ignore_cursor_events`, hides
  toolbar while locked), minimize, close. Closing destroys the window and both
  WebView2 instances and resets state. Child WebViews inherit the main
  window's `additionalBrowserArgs` so WebView2 environment options match.
- UI: new sidebar entry「游戏设置」with two tabs; `src/lib/windowsTools.ts`,
  `src/lib/starportSearch.ts`, `GameSettingsPage.tsx`, `OverlaySearchPage.tsx`,
  `src/entertainment/*`, `entertainment.css`; desktop sidebar hides group
  captions and tightens rows at ≤820px height so 3 game entries still fit
  1100×720 (`scrollHeight=720`).
- Tests: Rust `cargo test` **12/12**; browser fallback QA **23/23**; desktop
  layout QA **25/25**; sandbox `user.cfg` preview/apply/restore + validation +
  running guard; real OS key injection verified all three global hotkeys;
  overlay search / Enter / Esc / blur / toggle; entertainment navigation,
  toolbar auto-hide (content 580↔620), resize, click-through lock, cache clear
  keeping cookies/localStorage, close destroying WebView2 and reopen fresh;
  system check confirmed `WS_EX_TOPMOST` on both floating windows; E: files
  unchanged. The test machine cannot start the game, so in-game fullscreen
  overlay display was not tested (exclusive fullscreen may cover topmost
  windows; borderless window is recommended).

## v0.7.1 — 2026-12-24

- 42Kit `global.ini` Chinese game-data map for missions, blueprints, ores, locations,
  ships, components and UEX items; Chinese search aliases and Traditional Chinese conversion.
- 8,653 English→Chinese entries; coverage report in `docs/findings/chinese-localization.md`.

## v0.7.0 — 2026-12-24

- UEX multi-stop / round-trip trade-route planner and mining laser solver with
  breakability curve and gear optimization.

## v0.6.x — 2026-12

- v0.6.2 SCM/NAV power modes, system/component switches, empty components and
  parallel power-plant efficiency.
- v0.6.1 Wikelo Emporium catalogue (76 active exchanges, dedicated ship views).
- v0.6.0 loadout management, `SP1:` share codes, shopping list and blueprint crafting simulator.

Earlier versions: four UI languages, ship encyclopedia, DPS calculator, UEX market,
home hero/status/events and data counters. Full details live in `README.md` and `docs/`.

Release APKs are distributed via GitHub Releases; binaries are not tracked.
