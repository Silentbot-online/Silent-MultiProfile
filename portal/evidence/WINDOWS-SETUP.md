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

See the release branch checks for hosted test results. Promotion is pending verification of this candidate.
