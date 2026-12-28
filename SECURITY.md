# Security

## Supported versions

The latest Android release (currently v0.7.2) is the supported version.

## Reporting

Please report vulnerabilities privately to the repository maintainer (GitHub
profile `Flanchan-Tech`) rather than opening a public issue with exploit details.
No bug bounty is offered.

## Secrets and signing

- Android signing material belongs in `platforms/android/keystore.properties`
  and a keystore file; both are gitignored. See `platforms/android/keystore.properties.example`.
- The demo keystore that existed in early local builds had its password shown in
  an older README. **Do not publish or use that key for public releases.** Generate
  a new keystore and keep it in a password manager or GitHub Actions Secrets.
- The repository should not contain API tokens, personal local paths, or game
  installation files. `_research/`, `_qa/`, `release/*.apk` and build outputs are ignored.

## Game-installation safety

Starport Android/Web is read-only with respect to the game installation. The
future Windows desktop app may offer local 42Kit injection and `user.cfg`
editing; any such feature must:

1. require explicit user action and show a diff,
2. back up files and provide one-click restore,
3. never modify game memory or bypass anti-cheat/online checks,
4. never upload local game logs or saves without consent.
