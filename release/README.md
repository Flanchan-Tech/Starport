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

- NSIS installer: `release/starport-0.7.2-windows-x64-setup.exe` — 26,667,058 bytes (about 25.4 MiB)
  - SHA-256 `2f5b5e2577604b54a71a438a55dc3606d90e41bff71af3fdd2946bfb0249febc`
- Portable zip: `release/starport-0.7.2-windows-x64-portable.zip` — 27,435,226 bytes (contains `starport.exe` + `LICENSE.txt`)
  - SHA-256 `4315b099eb62e2a8cb91371af75036ac435c9f9b0aecabb342af1d25b9bff1d4`
- Built on 2026-12-29 from `platforms/windows` with Tauri 2.13.1; default window 1360×860, minimum 1100×720; requires WebView2 Runtime.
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
