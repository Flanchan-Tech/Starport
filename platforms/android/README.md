# Android shell

The Capacitor Android project moved here from the old root `android/` directory in the repository reorganization. The shared web app remains at the repository root.

## Build

From the repository root:

```powershell
npm install
npm run build
npx cap sync android
cd platforms/android
$env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-25.0.5.102-hotspot"
$env:ANDROID_HOME = "D:\Android\sdk"
.\gradlew.bat assembleRelease --no-daemon
```

Output: `platforms/android/app/build/outputs/apk/release/app-release.apk`.

`capacitor.config.ts` at the root contains `android.path: "platforms/android"`; `npx cap sync android` regenerates `capacitor.settings.gradle` with paths to the root `node_modules`.

## Signing and secrets

- `assembleRelease` currently signs with the standard Android debug keystore (`signingConfigs.debug`, certificate `C=US, O=Android, CN=Android Debug`). The v0.7.2 APK on GitHub Releases is debug-signed; the output is still `app/build/outputs/apk/release/app-release.apk`. Debug signing is for sideloading/testing and does not prove publisher identity.
- `keystore.properties` and `app/starport-release.keystore` are legacy local-only files (ignored by git). They are no longer referenced by the build. To use a private release key later, add a release signingConfig in `app/build.gradle`; template: `keystore.properties.example`. See [`docs/GITHUB_READINESS.md`](../../docs/GITHUB_READINESS.md).
- The old README exposed the demo keystore password. That key is not used for public builds and must not be reused for releases.
- `app/src/main/assets/public/` and generated Capacitor config files are ignored; `cap sync` recreates them after every web build.

## Native QA

The WebView CDP tests live in `tests/` (run from the repository root while the APK is installed). See [`docs/QA.md`](../../docs/QA.md).
