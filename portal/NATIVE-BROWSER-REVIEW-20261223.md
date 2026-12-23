# Native integrated browser review — 2026-12-23

This is a **source-only review branch**, based on release commit `020db89c0eba4c647ff32125c39784b233864b2b`. It does not replace the production deployment, archived release ZIP, installer manifest, or release signatures.

## Verified baseline
- Hostinger current deployment identifies 020db89c, completed; release 1.1.0 health and downloads return HTTP 200. Eight authenticated API routes correctly returned HTTP 401 anonymously.
- Exact live Windows preview: 544,768 bytes, SHA-256 `5d7fdba38453f16f7a2950caf8785046b0a53214e8ebc503791903e8b52b7347`; unsigned preview, not publisher signed.
- Exact live Android 10102: 61,934 bytes, SHA-256 `13f03792e810d22acd92aefe1ca9b790806801c06640a33d052bf31e6a58a16d`; verified APK Signature Scheme v3 and expected published certificate fingerprint.
- Current source archive matches SHA-256 `278f30105b5db7a36d7fba7c2730d83dedd46bd8d8fa8e4bf2b81842c8d56b7a`. Node 22.24.0 clean install, typecheck, production build, 68 syntax-checked modules and 112/112 unit tests passed; npm runtime audit reported zero findings at check time. No production data was modified or restored.

## Candidate scope and gates
- Windows: native WebView2 profile Forward navigation and per-profile bookmarks, disabled in private browsing; cross-profile cookie/localStorage and bookmarks were isolated in local real-engine tests. Reopening failed to recover the test cookie/localStorage in two local runs. A refined diagnostic waits for process shutdown and uses an explicit persistent cookie; this refined diagnostic has not yet been run successfully. A failed persistence gate blocks release. No Windows signing.
- Android: 1.1.0 review versionCode 10103 uses four distinct non-exported processes and directory suffixes for device-local browser slots, separate from the portal. These slots are **not** account-bound cloud profile sync. Existing dashboard navigation/import controls preserved. Unsigned build, URL/slot tests, metadata and ZIP alignment passed. SHA-256 `6843a8cbde3831dbbb65fe4f01481b7277bb88e444c3541c978bec586a4b147c`. Real-device/session-persistence and publisher signature upgrade acceptance are still required.
- Review CI only compiles and tests; it never installs unapproved release binaries, uploads public installer artifacts, signs releases, changes production or modifies the published downloads manifest. Native app tabs, full supported browsing capability, account-bound Android profiles and secure cross-device synchronization remain separate unverified work. Keep the existing site and database intact until each required gate passes.
- After successful tests: verify the exact release signer and signing chain with the owner-controlled signing process, rehearse clean installation/upgrade and rollback on staging, then promote and verify production. The existing Hostinger backup is listed but no restore was rehearsed.
