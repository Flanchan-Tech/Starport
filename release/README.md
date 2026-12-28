# Release artifacts

Binary release files are intentionally ignored by git (see the repository
`.gitignore`). Build them locally or attach them to a GitHub Release.

## Android v0.7.2

- Local artifact in this workspace: `release/starport-0.7.2-android.apk`
- SHA-256: see `release/starport-0.7.2-android.apk.sha256` (`59663310c3755a37887ff64cae946b5b77fa870f68a77b71fe709452feeacd61`)
- Size: 26,968,818 bytes
- `versionCode 13`, `versionName 0.7.2`, `applicationId com.starport.companion`
- Rebuilt on 2026-12-28 from the relocated `platforms/android/` project; signature verifies with APK Signature Scheme v2.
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
