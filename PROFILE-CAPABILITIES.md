# Silent MultiProfile 1.1.0 · Capability and test record

[Live site](https://multiprofile.silentbot.online/) · [Downloads](https://multiprofile.silentbot.online/downloads) · [Release files](https://github.com/Silentbot-online/Silent-MultiProfile/tree/ba958615dd3b8cabdf7bbfb12aa466323edd1fa0) · [Installation guide](BROWSER-CENTER.md)

## What is available

| Area | Scope | How to check |
| --- | --- | --- |
| Profile organization | Save device and browser preferences. Use quick presets, note tags, sorting, archive and restore. | In Profiles, select a platform. Check the available browser choices and save a profile. Add a tag to selected active profiles. Filter by that tag, refresh, then select it again. |
| Bulk changes | Apply one tag to 1–20 active profiles in one transaction. Import up to 20 CSV or JSON records. Export checked rows or the filtered list to CSV. | Choose the sample CSV under Multiple. Preview the records before creating them. Check the selection count before exporting. Keep exported notes and homepages private. |
| Account and device management | Verified email, password reset, authenticator codes, one-use backup codes, activity history and session revocation. | Under Account, store recovery codes privately before enabling the authenticator. Under Devices, inspect the session list and revoke obsolete sign-ins. |
| Sync | A signed-in account retrieves its saved records and assignments from MySQL. Each browser's data stays on the PC. | On a second signed-in device, refresh and check the profile assignment. Sign in to third-party services independently. |
| Windows | Unsigned setup and portable builds. The companion checks local installations and opens the chosen supported browser with a separate local data directory. | Compare the SHA-256 first. Use **Rescan browsers** after a vendor install or update. Check the browser version before launch. |
| Mobile and other platforms | Six platform filters and seven browser entries. Publisher and app-store links vary by platform. Safari and Samsung Browser require manual setup. | Use the phone or tablet itself to install, update and open its browser. A smaller desktop window only changes layout. |
| Team and privacy controls | User-level authorization and account activity are available. A separate OS account is advisable when people share a PC. | Keep sign-ins private. Do not transfer cookies, authentication codes or credentials through profiles. |

## Verification on December 22, 2026

- [Build and installer tests](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50979872930) passed 59 Node tests, a clean install, a same-version upgrade and a browser launch matrix covering Chrome, Edge, Firefox, Opera and Brave. Standard desktop and phone-width account tests used isolated MySQL and captured mail.
- The final 89-file deployment archive matched the 134-file source package. Staging reported 23 passes and exit code 0. Tests included ownership, expired sessions, request forgery protection, unauthorized selection and overflow handling.
- [Independent public checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50980417104) compared the live application and styles with the approved ZIP. The 24 HTTP checks included API readiness, anonymous access denial and hashes for all three Windows files. Firefox and WebKit passed public navigation, download integrity and directory tests at four viewport sizes against the extracted archive. Production reported a successful SMTP handshake. Real inbox delivery remains unverified.
- The web portal kept its existing version, homepage and login designs. The database did not require a migration. [Rollback instructions](portal/DEPLOYMENT.md) preserve account data.

## Remaining work

1. Sign and timestamp Windows releases with a verified publisher certificate. Extend testing to client Windows editions, restricted accounts and high DPI displays. Check updates on physical iOS and Android devices.
2. Add a validated XLSX format for non-sensitive profile fields. Introduce custom preset storage and permission checks before supporting team-owned records. Define membership roles, invitation expiry, access revocation, audit retention and an identity provider for SSO.
3. Specify device recovery, key ownership and backup recovery before adopting end-to-end encrypted sync. A local PIN, disposable sessions, a content blocker and an independent telemetry review are separate future work.

The production build has no managed proxy service, IP reputation subscription, local remote-control server, simulated device identities or session import. Saving a browser preference does not download software automatically. Separate data folders do not guarantee network isolation.
