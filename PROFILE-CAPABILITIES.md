# Silent MultiProfile 1.1.0 · Capability and test record

[Live site](https://multiprofile.silentbot.online/) · [Downloads](https://multiprofile.silentbot.online/downloads) · [Release files](https://github.com/Silentbot-online/Silent-MultiProfile/tree/ecdd8f1e795d07fca118b62514892c9e7b24b2c6) · [Installation guide](BROWSER-CENTER.md)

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
| Workspace settings | Account-level starting page, quick profile preset, sorting, density, motion, shortcut and export preferences. | Open **Settings**, save a change, then open a new workspace page on another signed-in device. |
| Built-in add-ons | Profile review checks metadata locally. The download checker hashes a selected file locally and compares it with the portal manifest. | Disable or re-enable each add-on under Settings. Use the Windows source ZIP to check a release. |
| Desktop controls | The Windows user can save zoom, private browsing by default and optional profile closure when returning to Workspace. | Use the desktop Settings sidebar to preview choices and save, revert or restore defaults. |
| Connection checks | Devices shows an on-demand IP report and supports comparison with a saved expected IP for 1–20 owned profiles. Browsing continues on the device's existing network. | Select profile IDs, save a comparison address, then run Check my IP. Select the IDs again to edit or clear. |
| Team and privacy controls | User-level authorization and account activity are available. A separate OS account is advisable when people share a PC. | Keep sign-ins private. Do not transfer cookies, authentication codes or credentials through profiles. |

## Release evidence

[Build and test run](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50990507349) · [Checksums](https://github.com/Silentbot-online/Silent-MultiProfile/blob/ecdd8f1e795d07fca118b62514892c9e7b24b2c6/BROWSER-CENTER-SHA256SUMS.txt) · [Roadmap](portal/ROADMAP.md)

Build a920de37cae9da16eaa1d7206e1e88b029359231 produced the artifacts at ecdd8f1e795d07fca118b62514892c9e7b24b2c6. The version stays at 1.1.0. Identify the release by its checksum.

| Check | Result |
| --- | --- |
| Portal build | All 72 Node tests passed. The workflow validated the 149-file source archive. The checked Hostinger bundle has 100 entries, including the Windows downloads. |
| Browser workflows | Chrome layout checks passed at four viewport sizes. Desktop and phone workflows exercised verification with captured mail, sign-in, MFA and recovery, profile changes, account settings, private CSV export, download comparison, multi-ID save, IPv6 editing, cancellation and clearing. |
| Windows | The build extracted the embedded portal icon from both executables. Clean setup, upgrade, uninstall, WebView2, Windows settings and WinGet queries passed on CI runners. Chrome, Edge, Brave, Firefox and Opera each passed the separate browser reopen test. |
| Isolated Hostinger staging | Deployment `01a29c74-1949-734b-9485-f48c74784b90` passed HTTPS and the isolated MySQL and mail-capture suite with exit code 0. Single and bulk network reference changes, IPv6, clearing, CSRF rejection and cross-account rejection without partial writes passed. |
| Live Hostinger | Deployment `01a29c75-0285-7039-85f8-78e20e023051` passed schema, SMTP, download package and public HTTPS checks with bundle `58a8f40b2230`. Production readiness checks do not verify delivery to a recipient’s inbox. |

## After publication

[Independent release checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50991567762) passed in all five jobs.

- The live portal passed 28 response checks covering public pages, downloads, API health, access restrictions and an expected 404. JavaScript and CSS matched the release, including asset references from five pages.
- The live connection endpoint reported a **hosting relay**. The address could be the gateway. The portal makes no claim that it identifies a device or an individual.
- The live Windows setup and both ZIPs matched the release manifest. A Windows runner opened the downloaded portable build, loaded the live portal, tested workspace navigation, changed desktop settings, opened and closed the WebView2 view and queried six packages.
- WinGet downloaded Chrome, Edge, Firefox, Brave, Opera and the WebView2 runtime. All six passed signature and publisher checks. The download test did not install or upgrade those packages. The Silent MultiProfile binaries remain unsigned.
- Firefox and WebKit passed account layout, navigation, directory and download UI checks at four viewport sizes each against the packaged app. The phone sizes represent browser viewports. Physical phone installations were outside this test.

## File integrity

| File | SHA-256 |
| --- | --- |
| Silent-MultiProfile-Browser-Center-Source.zip | `dbcab2896e5c1294049c911bd197c0f5c9e7f7c350f2ba895a475fdfcedcc9e7` |
| MultiProfile-1.1.0-Browser-Center-Hostinger.zip | `ea57640373ffeb061be5e33ff636c144e2d9da3182d06b8ee010eb90a76ea46e` |
| portal-windows-source-1.1.0.zip | `fb77726a3e70119f9ce902bfa99d45afb05066cf3bf611fdb98d5bf23bf3d8b9` |
| portal-windows-preview-1.1.0.zip | `042a73b9bce7184921662d98ded2c87adb067f9c03f1655aaa94132251ab502a` |
| Silent-MultiProfile-Setup-1.1.0.exe | `dc0ae0f977d66c6906b125d1e5488c86e2159631fb4f531a87c5790c0ef61331` |

Expected addresses are optional account data. The connection check reports what the portal observes for the current request. A relay may show a gateway. An address comparison cannot establish the origin of a device, control another device or confirm a particular route. The browser keeps the current network. Only manually saved references are persisted by this feature. Both new settings and network reference tables are created on demand. No production database restore was performed.

## Remaining work

1. Sign and timestamp Windows releases with a verified publisher certificate. Extend testing to client Windows editions, restricted accounts and high DPI displays. Check updates on physical iOS and Android devices.
2. Add a validated XLSX format for non-sensitive profile fields. Introduce custom preset storage and permission checks before supporting team-owned records. Define membership roles, invitation expiry, access revocation, audit retention and an identity provider for SSO.
3. Specify device recovery, key ownership and backup recovery before adopting end-to-end encrypted sync. A local PIN, full temporary-folder cleanup, a content blocker and an independent telemetry review are separate future work.

The production build has no managed proxy service, IP reputation subscription, local remote-control server, simulated device identities or session import. Saving a browser preference does not download software automatically. Separate data folders do not guarantee network isolation.
