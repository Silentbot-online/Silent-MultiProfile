# Windows setup release · 22 December 2026

Silent MultiProfile 1.1.0 keeps the existing web version, landing page and initial sign-in design. This release introduces the setup executable and retains the portable companion for users who choose their own folder. The Windows and web sources, CI, setup guide, download checks and release tools are included. The Windows preview is unsigned.

## Local verification

- Clean offline npm install from the lockfile with Node 22.24.0, dependency check, TypeScript, Vite build, syntax validation, 48 of 48 tests and bundled view checks passed.
- The package builder verified both ZIPs, the installer header, three manifest hashes, Windows source contents, compiled asset references and web archive contents.
- The Windows installer compiled with the installed .NET Framework compiler. Cabinet round-trip, launcher digest, embedded payload self-test and native Windows package verification passed. No installation changes were made to the developer workstation.
- The launcher payload SHA-256 is `6613eddc563e7f6f52992a84ed653a43e76e27887535e0291dc87480a8cf5e91`. The portable and installed copies use the same companion.

## Release files

| Download | SHA-256 |
| --- | --- |
| Silent-MultiProfile-Setup-1.1.0.exe | `52d5e0bab0b0162089e2635912747616705ae89e09b8985047feb862ccf2ebb7` |
| portal-windows-preview-1.1.0.zip | `f499783a4ee871b0c2f5573cdf55efd7997c4d1baac7fc08272601c90d6b866f` |
| portal-windows-source-1.1.0.zip | `ebff05514224ac9376cc677244abfab9680c943671bc1a51058c041b80e98f40` |
| MultiProfile-1.1.0-Windows-Setup-Hostinger.zip | `1bc22fd45c0f4556de877929a9e2eef758f113899fa8f3723395206515bf5c3e` |

## Hosted tests

The [Windows and Chrome workflow](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50939477640) ran on the release branch.

- A clean Windows runner cancelled setup and confirmed that no installation remained. It installed the release EXE, verified the executable and Start menu link, opened and closed the application, repaired the installation and uninstalled it. An unrelated test file survived. A separate compilation and offline checks also passed.
- Chrome 159.0.8154.58 tested public navigation, consent, legal links, download contents and layout at widths 1660, 820, 390 and 320 pixels. The desktop and phone viewports additionally completed registration, captured email verification, authenticator enrollment, backup login, recovery and sign-out against a fresh MySQL database. These were Chrome viewport tests on Linux.
- The Ubuntu build passed 48 tests and the dependency audit reported zero vulnerabilities at the time of the run. The separate Hostinger staging run used an isolated database and private TLS mail capture. It verified device assignment and revocation, profile creation, changes, batch rollback, account isolation, recovery, authenticator replay prevention and activity history. It exited with zero failures.

## Production

Hostinger completed the Node 22 promotion. The database schema, SMTP handshake and download checks passed. HTTPS checks confirmed the home, login, account and download shells, bundle digest prefix `1c7ed66ca9b6`, API health, anonymous account denial, release catalogue and all three download attachments and digests. No production database restore or account changes were part of this release.

## Remaining verification

The installer and launcher do not carry a verified publisher signature. The hosted sign-in test used the web portal, an isolated test account and captured mail. Native Windows sign-in to a customer account, delivery to a real mailbox, physical phone behavior and every Windows edition remain unverified. The [release roadmap](../ROADMAP.md) records the remaining work.
