# Contributing

Starport is a non-official Star Citizen companion app. Please keep contributions
platform-neutral unless they live under `platforms/`.

## Setup

Requirements:

- Node.js **22.12+** (CI uses Node 24)
- Python 3.11+ only for data/localization build tools

```powershell
npm install
npm run dev       # http://127.0.0.1:5173
npm run typecheck
npm run build
```

## Repository map

- `src/` — shared React/TypeScript app used by Android and the planned Windows shell
- `platforms/android/` — Capacitor Android native project
- `platforms/windows/` — Tauri 2 scaffold (not yet compiled; requires Rust)
- `tools/` — data fetchers/builders, 42Kit localization updater, source audit
- `tests/` — browser and native WebView QA scripts
- `docs/` — status, data sources, audit, architecture, QA

## Data and localization

```powershell
python tools/update_game_localization.py          # 42Kit both + original -> game-zh.json
python tools/update_game_localization.py --check  # only report if 42Kit changed
node tools/audit_sources.mjs                      # read-only source health check
```

- Do not hand-edit `src/i18n/game-zh.json`; rebuild it from the community files.
- Build tools write raw caches to `_research/`, which is gitignored.
- `src/datasets/*.json` are bundled snapshots. Only erkul ships/equipment and
  the lightweight home counters update automatically at runtime; see
  `docs/AUTO_UPDATE_AUDIT.md` before claiming a dataset is auto-updated.

## Tests

Run from the repository root. Browser tests use local Edge; native tests require
an installed APK, `adb forward`, and a CDP port. See `docs/QA.md` for the full
list and current results. Typical checks:

```powershell
node tests/qa-home-v04.mjs
node tests/qa-home-feeds-v072.mjs
node tests/qa-game-zh-v071.mjs
node tests/smoke.mjs
```

## Security and data rules

- Never commit signing keystores, passwords, `keystore.properties`, tokens,
  personal filesystem paths, or game installation files.
- Do not modify files under a Star Citizen installation in this repository's
  tools or tests; game-side writes belong to the future Windows feature and
  require explicit user action, backup and restore support.
- Do not add runtime downloads of executable code or unlicensed assets.
- Third-party data keeps its original attribution; see `docs/THIRD_PARTY_NOTICES.md` and `docs/DATA_SOURCES.md`.

## License

By contributing, you agree that your contributions to Starport's original
code, documentation, and other original content are licensed under the
Creative Commons Attribution-NonCommercial 4.0 International License
(CC BY-NC 4.0), the same license as the project; see [`LICENSE`](LICENSE).
Third-party data and assets keep their own licenses and are not relicensed by
your contribution.
