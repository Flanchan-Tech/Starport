# Release artifacts

Binary release files are intentionally ignored by git (see the repository
`.gitignore`). Build them locally or attach them to a GitHub Release.

## Android v0.7.2

- Local artifact in this workspace: `release/starport-0.7.2-android.apk`
- SHA-256: see `release/starport-0.7.2-android.apk.sha256` (`79e7b6a17a89eb89b6401b07ddf47dc62ba631de2dc944bec950ce6228d5d30e`)
- Size: 26,968,986 bytes
- `versionCode 13`, `versionName 0.7.2`, `applicationId com.starport.companion`
- Rebuilt on 2026-12-29 with the Android debug signing config; APK Signature Scheme v2 verifies. Certificate: `C=US, O=Android, CN=Android Debug` (certificate SHA-256 `2d094f9518592578faddfb4d9fd3113190bfe5baa31ffe18b7fdfe7a008e9b61`).
- Published as a GitHub Release asset on <https://github.com/Flanchan-Tech/Starport/releases/tag/v0.7.2> together with the `.sha256` file. The APK is debug-signed: it is suitable for sideloading and testing, not as proof of publisher identity.

## Windows v0.7.2 (Tauri 2 + WebView2)

- NSIS installer: `release/starport-0.7.2-windows-x64-setup.exe` — 27,382,352 bytes (about 26.1 MiB)
  - SHA-256 `77a0d5452fe85dfcae144976f6890071efb29e993163b17f41dd30265dd756a4`
- Portable zip: `release/starport-0.7.2-windows-x64-portable.zip` — 28,518,464 bytes (contains `starport.exe` + `LICENSE.txt`)
  - SHA-256 `e6a44196a6a3bc4b7b36ce2e9d2711bd9a14a30c0018e767216883f03262ee0c`
- Built on 2027-01-01 from `platforms/windows` with Tauri 2.13.1; default window 1360×860, minimum 1100×720; requires WebView2 Runtime. This rebuild includes: read-only `Game.log` 航行日志 (sessions, route events, vehicles, loadout/claims); 游戏汉化 (42Kit full / both / half / original download, validation, backup, injection into `global.ini` + `user.cfg` with restore); 游戏设置 (whitelisted `user.cfg` editing with diff preview, backup/restore and running-game guard); 全局搜索悬浮窗 (customizable global hotkeys, frosted-glass overlay over ships/blueprints/items/commodities/missions); and 舰载娱乐系统 (independent always-on-top resizable mini browser with auto-hiding toolbar on blur, click-through lock, cookie-preserving cache clear, and resource release on close).
- Published as GitHub Release assets on <https://github.com/Flanchan-Tech/Starport/releases/tag/v0.7.2>; `.sha256` files are attached too.
- **Unsigned**: neither the installer nor `starport.exe` has a code-signing certificate. SmartScreen may warn about an unknown publisher; verify SHA-256 before running.
- Build from source:

```powershell
# from the repository root
npm install
npm run desktop:build
# artifacts:
#   platforms/windows/src-tauri/target/release/starport.exe
#   platforms/windows/src-tauri/target/release/bundle/nsis/Starport_0.7.2_x64-setup.exe
```

Release notes and prior versions should be attached to GitHub Releases rather
than committed to this directory.
