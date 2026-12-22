# Profile management verification, 22 December 2026

This file describes the current web package. BROWSER-UPDATE.md records the earlier Windows update, which remains in this package. The Windows preview and source are the same bytes verified in [the Windows and Linux check](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50931826933).

## Release identity

| Package | SHA-256 |
| --- | --- |
| MultiProfile-1.1.0-Profiles-Hostinger.zip | 5aaf0201a09636dd90e0441ccc07d7c7c36c2625d82a4edb46e02964ff57ffc3 |
| portal-windows-preview-1.1.0.zip | 3963a5ee87a86468199f72236280e05e4e60b6f0782a79e047c79455fff63311 |
| portal-windows-source-1.1.0.zip | f77cf8431c037ce7d816ddbe45d3d8d61bf9e417563feeef1169527f5b27b90d |
| MultiProfile-1.1.0-Browser-Setup-Hostinger.zip (previous release) | 85ba8be5ccbd491966a7706d1542d32ef9f4244e103830807775a6d6049bf07c |

The package version remains 1.1.0. No changes were made to the database schema, production environment settings, account entry pages, homepage or dependency lock. The production entry is src/backend/index.mjs. The staging-only startup runner must never be used for production.

## Test results

- A clean Node 22.24.0 installation from the locked dependency cache passed dependency loading, TypeScript configuration, Vite, 37 JavaScript syntax checks, 34 tests, the bundled views check and ZIP content verification.
- The Hostinger staging suite passed with an isolated database, test accounts and a TLS mail capture service. QA exit 0 included registration, login, verification, password recovery, two-session profile selection, authorization, CSRF, expiry, revocation, invalid batch with no partial writes, ordered IDs and 20 Unicode profile records. SMTP capture does not establish delivery to a real inbox.
- The Windows runner compiled the launcher. The exact downloaded preview passed offline checks, live readiness and signed browser discovery. Chrome and Edge opened an owned loopback test page using the preview's launch method. Two synthetic accounts and three different account/profile combinations received separate cookie and local storage markers. Reopening the first profile returned its original markers. No customer cookies or external website sessions were used.
- Live HTTPS readiness and liveness succeeded. The release endpoint returned the expected 1.1.0 and Windows digests. The public home and login text and measured control positions matched the previous release in desktop Chrome.
- In the signed-in portal, configuration search selected Android tablet, Android and Samsung Internet. Both the editor and import panel fit a 390-pixel viewport. A generated three-row preview was cancelled. One disposable, unassigned Windows profile was created on production, reloaded, edited to use Edge on a laptop and saved using Save & open. The requested downloads page loaded. Search confirmed the saved changes. The test profile was archived. No other record was edited.

## Limits

The Windows preview is unsigned. The desktop account form, Firefox, Brave, Android Emulator, physical mobile devices and Apple Simulator were not tested end to end. Browser isolation tests cover the stated cookie and local storage behavior only. Profiles launched in a normal web tab use that browser's current storage. The service does not alter fingerprints or provide remote debugging access to user sessions.
