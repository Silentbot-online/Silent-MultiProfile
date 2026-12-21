# Silent MultiProfile: mobile web app candidate

This is an online-only installation layer for the MultiProfile web portal. It is not an APK, iOS app, profile browser engine or standalone backend. No installer or store release is implied. It does not fix account creation or the live authentication API. No service worker is registered; the overlay does not intercept requests, run offline, cache portal credentials, change session boundaries or add any network destinations.

Run `node clients/mobile-web/verify.mjs` from the repository root to verify the included manifest, icons and HTTP fixture. This does not test real-device installation.

## Stage and verify

1. Back up the current entry document and retain its checksum. Confirm staging starts from the active portal entry and current assets. Copy only the files inside public/mp-install/ into the corresponding static document-root directory.
2. Merge head.fragment.html into the existing entry head only. If it already has a touch icon, keep the verified existing one or replace that tag deliberately; do not duplicate. Keep all script URLs, visual UI, existing login URLs and headers.
3. Serve the manifest as application/manifest+json and images as image/png; use HTTPS and verify no redirects to another origin. No changes to database, session configuration, login API, proxy routes or hot caches are required by this overlay.
4. Check staging in mobile Chrome and Safari. Open the installed app; verify the correct portal opens, mobile layout and keyboard work, and account login/logout/relaunch are sound with approved synthetic accounts. Verify existing browser behavior, no captured credentials and no service-worker registration introduced. Use browser menu Install / Add to Home Screen where available; Safari: Share → Add to Home Screen → Open as Web App.
5. Before production use, confirm real API readiness and approved deployment, then perform device smoke tests. Publish only this overlay and the narrow head merge; do not replace the source app. Roll back by restoring the original head and removing these newly added dedicated static files if necessary. Browser-installed icons may persist locally until users uninstall them.

Native Android/iOS releases are a distinct workstream: app source and platform SDKs, signing, authenticated endpoints, privacy information, real-device tests, and owner-controlled store access/review. A home-screen web app does not establish native parity.

References: https://web.dev/articles/install-criteria ; https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios ; https://developer.apple.com/app-store/review/guidelines/#minimum-functionality
