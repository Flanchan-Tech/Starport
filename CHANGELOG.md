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
