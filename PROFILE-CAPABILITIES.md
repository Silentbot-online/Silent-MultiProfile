# Silent MultiProfile 1.1.0 · Capability and test record

[Live site](https://multiprofile.silentbot.online/) · [Downloads](https://multiprofile.silentbot.online/downloads) · [Release files](https://github.com/Silentbot-online/Silent-MultiProfile/tree/eafbd133f3ada20c65bbb6fa279fcc59ec811a21) · [Installation guide](BROWSER-CENTER.md)

## What is available

| Area | Scope | How to check |
| --- | --- | --- |
| Profile organization | Save device and browser preferences. Use quick presets, note tags, sorting, archive and restore. | In Profiles, select a platform. Check the available browser choices and save a profile. Add a tag to selected active profiles. Filter by that tag, refresh, then select it again. |
| Bulk changes | Apply one tag to 1–20 active profiles in one transaction. Import up to 20 CSV or JSON records. Export checked rows or the filtered list to CSV. | Choose the sample CSV under Multiple. Preview the records before creating them. Check the selection count before exporting. Keep exported notes and homepages private. |
| Account and device management | Verified email, password reset, authenticator codes, one-use backup codes, activity history and session revocation. | Under Account, store recovery codes privately before enabling the authenticator. Under Devices, inspect the session list and revoke obsolete sign-ins. |
| Sync | A signed-in account retrieves its saved records and assignments from MySQL. Each browser's data stays on the PC. | On a second signed-in device, refresh and check the profile assignment. Sign in to third-party services independently. |
| Windows workspace | The unsigned Windows x64 launcher starts the saved browser in its own window. The local data folder belongs to the Windows user, portal account, profile and browser. | Press Play for an installed browser. Choose Setup → Open in app for the separate Edge WebView2 view. |
| Browser setup | Scan installed versions and request WinGet installation or updates for Chrome, Edge, Brave, Opera, Firefox and the WebView2 runtime. | Choose **Browser setup**, select a package, check its version and review any prompts before installation. Use **Rescan PC** to confirm the installed version. |
| Mobile and other platforms | Six platform filters and seven browser entries. The web directory links to publishers. The desktop app shows platform-specific instructions. Safari and Samsung Browser require manual setup. | Use the phone or tablet itself to install, update and open its browser. A smaller desktop window only changes layout. |
| Workspace settings | Account-level starting page, quick profile preset, sorting, density, motion, shortcut and export preferences. | Open **Settings**, save a change, then open a new workspace page on another signed-in device. |
| Built-in add-ons | Profile review checks metadata locally. The download checker hashes a selected file locally and compares it with the portal manifest. | Disable or re-enable each add-on under Settings. Use the Windows source ZIP to check a release. |
| Desktop controls | The Windows user can save zoom, private browsing by default and optional profile closure when returning to Workspace. | Use the desktop Settings sidebar to preview choices and save, revert or restore defaults. |
| Connection checks | Devices shows an on-demand IP report and supports comparison with a saved expected IP for 1–20 owned profiles. Browsing continues on the device's existing network. | Select profile IDs, save a comparison address, then run Check my IP. Select the IDs again to edit or clear. |
| Personal presets | Store 20 named configurations. The Quick selector, profile editor, configuration picker and Multiple use the same list. | Open **My presets**. Choose a device type, platform and browser. Save, then create a profile. Rename or remove the preset and inspect the saved profile. |
| Pins | Mark up to 20 favorites on your account. They appear before other profiles independently of the current device assignment. | Pin one profile, filter by **Pinned only**, refresh, then check on another signed-in device. |
| Optional add-ons | Layout check measures this window locally. Tag shortcuts displays the eight most frequent tags from saved profile notes. | Install or remove either tool from Settings. Visit Devices or Profiles. Account settings sync on reload. |
| Windows responsive preview | Phone and tablet widths fit within the window. Rotate switches widths. Full width restores the entire page area. | Choose **Open in app**, then **Preview**. Switch widths and reset while staying on the same page. |
| Team and privacy controls | User-level authorization and account activity are available. A separate OS account is advisable when people share a PC. | Keep sign-ins private. Do not transfer cookies, authentication codes or credentials through profiles. |

## Release evidence

[Build and test run](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51053366959) · [Checksums](https://github.com/Silentbot-online/Silent-MultiProfile/blob/eafbd133f3ada20c65bbb6fa279fcc59ec811a21/BROWSER-CENTER-SHA256SUMS.txt) · [Windows setup guide](portal/windows/README.md)

Source commit `e89685af93e874caae7ff193bee0b03fcd098951` produced the release at `eafbd133f3ada20c65bbb6fa279fcc59ec811a21`. Both the launcher and installer retain version 1.1.0. Compare the SHA-256 checksum before installing.

### Browser checks on GitHub-hosted Windows workers

| Browser | Installed executable version | First opens | Reopens |
| --- | --- | --- | --- |
| Brave | 159.1.101.67 | 3/3 | 3/3 |
| Opera | 142.0.6098.45 | 3/3 | 3/3 |
| Edge | 159.0.4402.55 | 3/3 | 3/3 |
| Chrome | 159.0.8154.59 | 3/3 | 3/3 |
| Firefox | 162.0.0.3 | 3/3 | 3/3 |

Each worker used the packaged launcher's selection parser and launch method. The local test page checked a different cookie and local storage value for each of three test profiles across two synthetic accounts. All 30 page checks passed. The Firefox test closed the window before reopening. Other browsers could reuse running processes. These checks use disposable profiles and do not inspect personal browsing data.

Separate tests covered the web controls, profile refresh, stale selections, unauthenticated requests and the WebView2 message bridge for all five browser choices. The shell diagnostic verified sign-out and private mode blocking. The signed-in portal tests ran with a test database and captured mail. No customer account was used for an end-to-end launch.

### Build and deployment

- All 78 Node tests passed with none skipped. Chrome exercised four sizes and signed-in account and profile workflows on desktop and phone layouts.
- Windows tests verified the original icon, installer cancellation, clean install, same-version upgrade, first launch, repair, uninstall and preservation of an unrelated file.
- The 154-file source archive contains byte-identical copies of all 105 deployment files. All 18 Windows source entries matched the source archive.
- Hostinger staging build `01a29daf-18ce-77be-82aa-c84b7d2013ad` passed readiness, HTTPS and isolated database and captured-mail tests with exit code 0.
- Production build `01a29db0-ec56-7af9-856d-1aeff28024d5` passed schema, SMTP, package and HTTPS checks with JavaScript bundle `ccf283b39e52`. SMTP readiness does not establish delivery to a recipient. No production database restore or migration was performed.

## After publication

[Independent release checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51055782616)

- All 30 public HTTP checks returned the expected status and response type. The production JavaScript and CSS matched the deployed archive, including their references on five pages.
- A fresh Windows worker downloaded the three files from production, verified the sizes and digests, and launched the portable executable against the live portal. The five browser messages, sign-out, private mode guard, embedded profile view, and responsive preview controls passed.
- WinGet returned package details for all five browsers and WebView2. The independent download job verified the publisher signatures of all six vendor installers. This check did not install or update those packages on a personal computer. Silent MultiProfile itself remains an unsigned preview.
- Firefox and WebKit passed the archive’s public account, download and browser directory checks at four viewport sizes per engine. These are browser layout checks. They do not establish physical mobile device compatibility.

## File integrity

| File | SHA-256 |
| --- | --- |
| Silent-MultiProfile-Browser-Center-Source.zip | `f870701e9fffa61bcb865fe13b368b12e507a52d47e76927005cf6c94a41d522` |
| MultiProfile-1.1.0-Browser-Center-Hostinger.zip | `f7a68a5b962eef89d914ecb45fca5624dc2d29cda56d3a2741071bbc28945cdc` |
| portal-windows-source-1.1.0.zip | `191ae9a3cbb092b0b473b2575f9f245327652843945d6c26c2633fa20b7c4ef8` |
| portal-windows-preview-1.1.0.zip | `49741931107ff08662e3476e65db05338c6bf71f8f43b9390b8f5b2158f400a3` |
| Silent-MultiProfile-Setup-1.1.0.exe | `a9a54199630a7a0410b29bdae2a5ab4098ef9c005a76fc88917c87021a694816` |

The portable launcher and setup payload have SHA-256 `9608b2e4437c2929f06802f9091bd489065b8f48c1917518ace60d3b67f530a0`.

## Remaining work

1. Sign and timestamp Windows releases with a verified publisher certificate. Extend testing to client Windows editions, restricted accounts and high DPI displays. Check updates on physical iOS and Android devices.
2. Add a validated XLSX format for non-sensitive profile fields. Add permission checks before supporting team-owned records. Define membership roles, invitation expiry, access revocation, audit retention and an identity provider for SSO.
3. Specify device recovery, key ownership and backup recovery before adopting end-to-end encrypted sync. A local PIN, full temporary-folder cleanup, a content blocker and an independent telemetry review are separate future work.

The production build has no managed proxy service, IP reputation subscription, local remote-control server, simulated device identities or session import. Saving a browser preference does not download software automatically. Separate data folders do not guarantee network isolation.
