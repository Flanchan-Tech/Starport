# Third-party notices

## Project license

Starport's original code, documentation, and other original content are
licensed under the Creative Commons Attribution-NonCommercial 4.0 International
License (CC BY-NC 4.0). See [`LICENSE`](../LICENSE) and
<https://creativecommons.org/licenses/by-nc/4.0/>.

Third-party components, data, community localizations, fonts, images, and
Star Citizen game assets listed below remain under their own licenses or
rights and are not relicensed by the project.

## opencc-js

This app bundles opencc-js for Simplified → Traditional Chinese conversion at runtime.

```
MIT License

Copyright (c) 2020-2021 The nk2028 Project

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Source: <https://github.com/nk2028/opencc-js>

## Windows desktop dependencies

The Windows desktop shell under `platforms/windows` uses:

- **Tauri 2** (MIT OR Apache-2.0) and `@tauri-apps/api` / `@tauri-apps/cli`
  (MIT OR Apache-2.0) — <https://github.com/tauri-apps/tauri>
- **reqwest** (MIT OR Apache-2.0), **base64** (MIT OR Apache-2.0) and
  **open** (MIT) Rust crates for the native HTTP bridge and external-link
  opening.
- **Microsoft Edge WebView2 Runtime** (system component; redistributed under
  Microsoft's terms, not bundled with the source tree).

Their license texts remain with the respective packages and are not changed
by Starport's CC BY-NC 4.0 license.

## Translation drafts

English and Japanese UI translation drafts were produced with the public
MyMemory Translation API during development, then overridden and adjusted for
Star Citizen terminology. The app does not call MyMemory at runtime.

## Game data and community sources

Star Citizen game data is referenced from community projects: erkul.games for
ship/equipment catalogues, Star Citizen Wiki API for blueprints, missions,
legacy ships and mining item fields, and UEX API 2.0 for item, commodity,
terminal and common trade-route data. The v0.7.0 trade snapshot is derived
from UEX `commodities_routes` / `terminals` / `commodities` (2026-12-24); the
v0.7.0 mining gear snapshot combines UEX item prices with Star Citizen Wiki
API mining-laser/module/gadget fields (2026-12-24). The v0.6.1 Wikelo
Emporium exchange list (76 active entries, patch 5.0, updated
2026-12-21) comes from [SeekND/Wikelo](https://github.com/SeekND/Wikelo); only
the data fields needed for the in-app reference are bundled, and the
repository's README provides no separate licence file. Vehicle and item names,
images, and game text remain the property of Cloud Imperium Rights LLC / RSI. The v0.7.2 Home roadmap reads RSI's public Release View endpoint (`/api/roadmap/v1/boards/1`), and the crowdfunding milestone reads the community Star Citizen Wiki API's `stats` endpoint, which aggregates RSI crowdfunding statistics. The v0.7.1 Chinese display-name and description map is derived from the community 42Kit bilingual `global.ini` (<https://ini.42kit.com/both/global.ini>) with the original English `global.ini` used for key alignment; it is an unofficial community localization, not a CIG-provided translation. See [`findings/chinese-localization.md`](findings/chinese-localization.md).
This is an unofficial, non-commercial fan project and is not endorsed by or
affiliated with Cloud Imperium Games.
