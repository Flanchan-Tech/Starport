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
- Build from the new platform layout:

```powershell
# from the repository root
npm install
npm run cap:sync
$env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-25.0.5.102-hotspot"
$env:ANDROID_HOME = "D:\Android\sdk"
cd platforms/android
.\gradlew.bat assembleRelease --no-daemon
```

Release notes and prior versions should be attached to GitHub Releases rather
than committed to this directory.
