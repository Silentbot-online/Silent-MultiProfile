# Silent MultiProfile 1.1.0 · Capability and test record

[Live site](https://multiprofile.silentbot.online/) · [Downloads](https://multiprofile.silentbot.online/downloads) · [Release files](https://github.com/Silentbot-online/Silent-MultiProfile/tree/d2a40a559b2fa8b9a383c727e46e2eb721f636e6) · [Installation guide](BROWSER-CENTER.md)

## What is available

| Area | Scope | How to check |
| --- | --- | --- |
| Profile organization | Save device and browser preferences. Use quick presets, note tags, sorting, archive and restore. | In Profiles, select a platform. Check the available browser choices and save a profile. Add a tag to selected active profiles. Filter by that tag, refresh, then select it again. |
| Bulk changes | Apply one tag to 1–20 active profiles in one transaction. Import up to 20 CSV or JSON records. Export checked rows or the filtered list to CSV. | Choose the sample CSV under Multiple. Preview the records before creating them. Check the selection count before exporting. Keep exported notes and homepages private. |
| Account and device management | Verified email, password reset, authenticator codes, one-use backup codes, activity history and session revocation. | Under Account, store recovery codes privately before enabling the authenticator. Under Devices, inspect the session list and revoke obsolete sign-ins. |
| Sync | A signed-in account retrieves its saved records and assignments from MySQL. Each browser's data stays on the PC. | On a second signed-in device, refresh and check the profile assignment. Sign in to third-party services independently. |
| Windows workspace | The unsigned x64 preview opens the portal and one Edge WebView2 profile in the same window. Profile folders are local to the Windows user and separated by portal account and profile. | Sign in, choose a saved profile, then choose **Open in app**. Return with **Workspace**, resume with **Profile view**, or choose **Close profile**. |
| Browser setup | Scan installed versions and request WinGet installation or updates for Chrome, Edge, Brave, Opera, Firefox and the WebView2 runtime. | Choose **Browser setup**, select a package, check its version and review any prompts before installation. Use **Rescan PC** to confirm the installed version. |
| Mobile and other platforms | Six platform filters and seven browser entries. The web directory links to publishers. The desktop app shows platform-specific instructions. Safari and Samsung Browser require manual setup. | Use the phone or tablet itself to install, update and open its browser. A smaller desktop window only changes layout. |
| Team and privacy controls | User-level authorization and account activity are available. A separate OS account is advisable when people share a PC. | Keep sign-ins private. Do not transfer cookies, authentication codes or credentials through profiles. |

## Verification on December 22, 2026

The public version remains 1.1.0. The [immutable release files](https://github.com/Silentbot-online/Silent-MultiProfile/tree/d2a40a559b2fa8b9a383c727e46e2eb721f636e6) have new digests. Compare your installer to [BROWSER-CENTER-SHA256SUMS.txt](BROWSER-CENTER-SHA256SUMS.txt) before choosing **Repair or update**. The replacement setup EXE has SHA-256 `9ed8fa6874f4e3006ce876b17eb35d09c7fdeb8aa8f2a1aad9cad470dfe3c88e`.

- [Build and installer checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50983525173) passed all ten jobs. The release passed 61 Node tests, including profile handling and desktop message validation. Chrome tested desktop, tablet and two phone widths. Desktop and phone-width tests exercised registration, email verification, MFA, backup access, password reset, profile editing, tags, CSV export and device assignment with isolated MySQL and captured mail.
- Disposable Windows runners tested installer cancellation, clean installation, upgrade from the previous 1.1.0 build, opening, repair and removal. Separate browser tests used the retained native launch code with local fixtures for Chrome, Edge, Firefox, Opera and Brave. Only WebView2 runs embedded inside the app.
- The complete source ZIP contained 137 files. The 89 files in the Node deployment ZIP matched their source entries byte for byte. Hostinger staging checked the database in isolation and exited with code 0. Production accepted the identical ZIP. Startup checks passed for database schema, SMTP connectivity and release files. Live mailbox delivery was not tested in this release.
- [Independent release verification](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50984549581) passed all five jobs. It checked 24 public routes and responses, compared JS and CSS on five pages and exercised the archive in Firefox and WebKit at four widths. Windows fetched all three live downloads, verified their digests and launched the portable app. The WebView2 diagnostic checked the public portal, setup navigation, returning to the workspace and opening and closing a separate unprivileged view.
- The Windows runner queried the six packages in the app. A separate WinGet check downloaded all six and validated publisher signatures. These checks do not establish that every interactive installer or upgrade will complete on every PC. Windows policy, installed versions and publisher prompts still apply.

No production database restore or schema migration was performed. See [rollback instructions](portal/DEPLOYMENT.md). The portal keeps its existing home and login designs.

## Remaining work

1. Sign and timestamp Windows releases with a verified publisher certificate. Extend testing to client Windows editions, restricted accounts and high DPI displays. Check updates on physical iOS and Android devices.
2. Add a validated XLSX format for non-sensitive profile fields. Introduce custom preset storage and permission checks before supporting team-owned records. Define membership roles, invitation expiry, access revocation, audit retention and an identity provider for SSO.
3. Specify device recovery, key ownership and backup recovery before adopting end-to-end encrypted sync. A local PIN, full temporary-folder cleanup, a content blocker and an independent telemetry review are separate future work.

The production build has no managed proxy service, IP reputation subscription, local remote-control server, simulated device identities or session import. Saving a browser preference does not download software automatically. Separate data folders do not guarantee network isolation.
