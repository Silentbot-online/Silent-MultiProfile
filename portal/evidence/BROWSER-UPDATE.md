# Browser setup verification, 22 December 2026

This same-version build keeps the application at 1.1.0. The other evidence files in this directory refer to the previous release. Distinguish these two packages by their names and checksums.

## Live and staging results

- Local Windows build used Node 22.24.0, the pinned lockfile and a clean npm ci with the offline package cache. Dependency loading, TypeScript configuration, Vite production output, 31 JavaScript module syntax checks, all 24 tests and the additional bundled views check passed.
- The isolated Hostinger staging runner used its own database and TLS mail capture. The runner reported QA PASS complete and exit 0. It covered registration, terms, verification, resend, recovery, login, role checks, account edits, expiry and revocation. It tested authorized device assignment, changing and clearing the assignment, cross-account denial, stale sessions, CSRF, profile editing, archiving, restoration, four device types, seven browser preferences and six platforms.
- The initial browser update used the same web code as this package under src/backend/index.mjs. The only server archive changes since then are the two Windows ZIPs and their manifest. No production database migration, restore or seed was run. Live /api/live reported 1.1.0, /api/health reported ok and /api/releases matched the ZIP metadata below. Readiness checks connectivity and the SMTP handshake. New live inbox delivery was not tested for this update.
- Chrome at 1680 px showed the same homepage and login text and matching positions for visible headings, form controls and footer as before publication. The launcher's page and authenticated browser setup fit 390 px and desktop viewports. Checked iOS and Android filters, profile/device pickers and iPhone, MacBook, Android tablet and Android phone presets. Cancelled the live form without saving. Downloaded the live Windows source and checked its SHA-256.

## Desktop test scope

The unsigned .NET Framework preview compiled, passed its offline tests and detected vendor-signed Chrome 159.0.8154.112 and Edge 159.0.4402.72 on the Windows build machine. The loopback sample server self-test passed. The local build shell could not resolve the live host and --check-live returned 1. Chrome independently reached production successfully. On a separate Windows runner, the published executable passed --self-test, --check-live and --list-browsers. Both live downloads matched SHA-256. The Linux job passed the clean build, package comparison and runtime audit. Two tests of the previous preview timed out when navigating with a fresh Chrome profile. The updated build requests Chromium to omit the first-run screen and lets the local storage test serve requests throughout launch. See the new CI run for the result. The CI-only integration scripts in release-tools check the exact preview and live packages on a disposable Windows runner. See the corresponding Actions run for independent results.

Interactive Windows login, Firefox, Brave, Android boot, iOS Simulator, physical mobile compatibility and third-party browser installations are outside the verified local results. No Android Emulator or configured virtual device was available. The Windows browser picker uses detected installations. A web selection saves a preference. It does not install software or operate a remote device.

## SHA-256

| File | SHA-256 |
| --- | --- |
| MultiProfile-1.1.0-Browser-Setup-Hostinger.zip | 85ba8be5ccbd491966a7706d1542d32ef9f4244e103830807775a6d6049bf07c |
| portal-windows-source-1.1.0.zip | f77cf8431c037ce7d816ddbe45d3d8d61bf9e417563feeef1169527f5b27b90d |
| portal-windows-preview-1.1.0.zip | 3963a5ee87a86468199f72236280e05e4e60b6f0782a79e047c79455fff63311 |
| Silent-MultiProfile-Windows.exe | 8e880fb8e25bde67ab100fd0ab24d6447098b5de04c8d072725da675144f3d66 |
| MultiProfile-1.1.0-Hostinger.zip (previous build) | 5cf22af651c0ad97646278d96cacc836c3bd3b9fa477665e8212a68345ead243 |
