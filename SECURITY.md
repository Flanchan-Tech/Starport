# Security

## Supported versions

The latest Android release (currently v0.7.2) is the supported version.

## Reporting

Please report vulnerabilities privately to the repository maintainer (GitHub
profile `Flanchan-Tech`) rather than opening a public issue with exploit details.
No bug bounty is offered.

## Secrets and signing

- Public Android builds (v0.7.2) are signed with the standard Android **debug
  keystore** (`signingConfigs.debug`). The debug key is a shared, publicly known
  test key: it is suitable for sideloading and testing but provides no proof of
  publisher identity. Do not rely on it for trust or integrity guarantees.
- If the project moves to a private release key, keep the keystore and
  `keystore.properties` local or in GitHub Actions Secrets; both are gitignored.
  Never commit signing material. See `platforms/android/keystore.properties.example`
  and `docs/GITHUB_READINESS.md`.
- The legacy demo keystore from early local builds had its password shown in an
  older README. **Do not publish or reuse that key.** It is no longer referenced
  by the build.
- The repository should not contain API tokens, personal local paths, or game
  installation files. `_research/`, `_qa/`, `release/*.apk` and build outputs are ignored.

## Windows desktop

- Windows builds (`platforms/windows`, Tauri 2 + WebView2) are currently
  **unsigned**: verify the SHA-256 published in GitHub Releases before running
  an installer or the portable exe. SmartScreen may show an unknown-publisher
  warning.
- The desktop shell's `http_request` command only performs HTTPS GET requests
  and returns response bytes to the app; it does not write local files or
  accept arbitrary schemes. External links are opened with the system browser
  via `open_external` and are limited to http(s) URLs.
- Future Windows native features (game directory detection, 42Kit injection,
  `user.cfg` editing, `game.log` parsing) must be explicit, local, backed up
  and reversible. They must never modify game memory or bypass anti-cheat.

## Game-installation safety

Starport Android/Web is read-only with respect to the game installation. The
future Windows desktop app may offer local 42Kit injection and `user.cfg`
editing; any such feature must:

1. require explicit user action and show a diff,
2. back up files and provide one-click restore,
3. never modify game memory or bypass anti-cheat/online checks,
4. never upload local game logs or saves without consent.
