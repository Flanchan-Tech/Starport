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

- NSIS installer: `release/starport-0.7.2-windows-x64-setup.exe` — 27,193,233 bytes (about 25.9 MiB)
  - SHA-256 `d73c2317b8e2e8d1cee640f3d599f60881e4dc40660f5f29e7afc658ee56bc89`
- Portable zip: `release/starport-0.7.2-windows-x64-portable.zip` — 28,227,652 bytes (contains `starport.exe` + `LICENSE.txt`)
  - SHA-256 `18655e4187c0fec3c03a054923657de6543844a5272e5ea4559ffd32d6a8a366`
- Built on 2027-01-01 from `platforms/windows` with Tauri 2.13.1; default window 1360×860, minimum 1100×720; requires WebView2 Runtime. This rebuild includes the native game tools: read-only `Game.log` 航行日志 (sessions, route events, vehicles, loadout/claims) and 游戏汉化 (42Kit full / both / half / original download, validation, backup, injection into `global.ini` + `user.cfg` with restore).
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
