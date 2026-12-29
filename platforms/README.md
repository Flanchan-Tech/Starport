# Platforms

Starport keeps its shared React/Vite core at the repository root (`src/`, `public/`, `index.html`, `vite.config.ts`, `tsconfig.json`). Platform shells live here.

| Directory | Status | Role |
| --- | --- | --- |
| `platforms/android/` | Released (v0.7.2) | Capacitor Android native project. `capacitor.config.ts` sets `android.path = "platforms/android"`. |
| `platforms/windows/` | Desktop app (v0.7.2, 2026-12-29) | Tauri 2 + WebView2 shell; reuses root `dist/` and shares all Android/Web features with a desktop layout. Native game-file features are planned. |

- Android native build outputs, local SDK paths, signing keystores and `keystore.properties` are ignored by git.
- Windows native build outputs live under `platforms/windows/src-tauri/target/` and are ignored.
- Shared app code should stay platform-neutral. New platform-specific calls should go behind a small adapter in `src/lib/` rather than importing a desktop or mobile API directly in a page.
