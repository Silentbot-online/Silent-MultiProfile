# Silent MultiProfile 1.1.0 · Capability and test record

[Live site](https://multiprofile.silentbot.online/) · [Downloads](https://multiprofile.silentbot.online/downloads) · [Release files](https://github.com/Silentbot-online/Silent-MultiProfile/tree/98870c08abe7400780a04e4cd6a7184b8942de18) · [Installation guide](BROWSER-CENTER.md)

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
| Personal presets | Store 20 named configurations. The Quick selector, profile editor, configuration picker and Multiple use the same list. | Open **My presets**. Choose a device type, platform and browser. Save, then create a profile. Rename or remove the preset and inspect the saved profile. |
| Pins | Mark up to 20 favorites on your account. They appear before other profiles independently of the current device assignment. | Pin one profile, filter by **Pinned only**, refresh, then check on another signed-in device. |
| Optional add-ons | Layout check measures this window locally. Tag shortcuts displays the eight most frequent tags from saved profile notes. | Install or remove either tool from Settings. Visit Devices or Profiles. Account settings sync on reload. |
| Windows responsive preview | Phone and tablet widths fit within the window. Rotate switches widths. Full width restores the entire page area. | Choose **Open in app**, then **Preview**. Switch widths and reset while staying on the same page. |
| Team and privacy controls | User-level authorization and account activity are available. A separate OS account is advisable when people share a PC. | Keep sign-ins private. Do not transfer cookies, authentication codes or credentials through profiles. |

## Release evidence

[Build and test run](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50993873853) · [Checksums](https://github.com/Silentbot-online/Silent-MultiProfile/blob/98870c08abe7400780a04e4cd6a7184b8942de18/BROWSER-CENTER-SHA256SUMS.txt) · [Roadmap](portal/ROADMAP.md)

Build 1eeebfac17bc0fe3fe8467a8b68833dbf0319507 produced the artifacts at 98870c08abe7400780a04e4cd6a7184b8942de18. The version stays at 1.1.0. Identify the release by its checksum.

| Check | Result |
| --- | --- |
| Portal build | All 76 Node tests passed. The workflow validated the 154-file source archive. Each of the 105 files in the Hostinger ZIP matched its source archive counterpart byte for byte. |
| Chrome | Layout checks passed at four viewport sizes. Desktop and phone workflows exercised signup, verification with captured mail, MFA, recovery, device assignment, tags, private export, add-on installation and removal, profile creation from an edited preset, pinning, reload and preset removal. |
| Windows | Native checks covered both embedded icons, clean setup, same-version upgrade, repair, uninstall and WinGet queries. The WebView2 view switched between phone, tablet and full width without navigation. Chrome, Edge, Brave, Firefox and Opera passed separate reopen tests on CI runners. |
| Isolated Hostinger staging | Deployment `01a29d8e-3cab-76ed-9b45-f47a516af10d` passed HTTPS and the isolated MySQL and mail-capture suite with exit code 0. Tests covered ownership, revision conflicts, CSRF, rejection of archived IDs, network references and tags. |
| Live Hostinger | Deployment `01a29d8f-922e-71a1-87eb-ea4555219adb` passed schema, SMTP, download package and public HTTPS checks with bundle `18d2f075278b`. Production readiness checks do not verify delivery to a recipient’s inbox. |

## After publication

[Independent release checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51048773066) passed in all five jobs.

- All 30 production responses matched expectations. The signed-out profile tools API returned 401. The Devices page and health endpoint returned 200. JavaScript and CSS matched the release, including references from five live pages.
- The live connection report came from a hosting relay. It may identify a gateway rather than the device.
- All three Windows files matched their checksums. The published portable app loaded the live portal, tested setup and profile navigation, switched WebView2 between phone, tablet and full widths without leaving the page, and queried six packages.
- WinGet downloaded Chrome, Edge, Firefox, Brave, Opera and WebView2. The signed publisher and signature checks passed for all six downloads. That test did not install or upgrade them. The Silent MultiProfile releases themselves are unsigned previews.
- Firefox and WebKit passed the archived app’s account layout, navigation, browser directory and download tests at four viewport sizes each. These checks do not establish physical iPhone or Android compatibility.

## File integrity

| File | SHA-256 |
| --- | --- |
| Silent-MultiProfile-Browser-Center-Source.zip | `fad6835acfb4edab221cb3a217404e6f4462538a3e6a941b2fc733e7ff044e1b` |
| MultiProfile-1.1.0-Browser-Center-Hostinger.zip | `c9f0e24a975cf3c7accf4aac99e574e77d86c9f67c65c742593f39ae20957927` |
| portal-windows-source-1.1.0.zip | `44aeb9cebdc9217bdf6fde6bbf67c26268171ebce6f7aed4edf0e99645644dd5` |
| portal-windows-preview-1.1.0.zip | `5b9e89dbb5a531ca9dbe8e2302a0e285c3921364836cead5e0af3bdb8617da7d` |
| Silent-MultiProfile-Setup-1.1.0.exe | `a8a0e5ab368120a4c2738727432fa71dff59f8dda7eb83e6559b0af3fd9c43b4` |

Expected addresses are optional account data. The connection check reports what the portal observes for the current request. A relay may show a gateway. An address comparison cannot establish device identity or change a route. Account tools create their storage table on first save. No production database restore was performed.

## Remaining work

1. Sign and timestamp Windows releases with a verified publisher certificate. Extend testing to client Windows editions, restricted accounts and high DPI displays. Check updates on physical iOS and Android devices.
2. Add a validated XLSX format for non-sensitive profile fields. Add permission checks before supporting team-owned records. Define membership roles, invitation expiry, access revocation, audit retention and an identity provider for SSO.
3. Specify device recovery, key ownership and backup recovery before adopting end-to-end encrypted sync. A local PIN, full temporary-folder cleanup, a content blocker and an independent telemetry review are separate future work.

The production build has no managed proxy service, IP reputation subscription, local remote-control server, simulated device identities or session import. Saving a browser preference does not download software automatically. Separate data folders do not guarantee network isolation.
