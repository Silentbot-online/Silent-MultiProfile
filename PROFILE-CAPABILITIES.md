# Silent MultiProfile 1.1.0 · Capability and test record

[Live site](https://multiprofile.silentbot.online/) · [Downloads](https://multiprofile.silentbot.online/downloads) · [Release files](https://github.com/Silentbot-online/Silent-MultiProfile/tree/23ca78a764fc015758b9c9d935fd72fbfba232ca) · [Installation guide](BROWSER-CENTER.md)

## What is available

| Area | Scope | How to check |
| --- | --- | --- |
| Profile organization | Save device and browser preferences. Use quick presets, note tags, sorting, archive and restore. | In Profiles, select a platform. Check the available browser choices and save a profile. Add a tag to selected active profiles. Filter by that tag, refresh, then select it again. |
| Bulk changes | Apply one tag to 1–20 active profiles in one transaction. Import up to 20 CSV or JSON records. Export checked rows or the filtered list to CSV. | Choose the sample CSV under Multiple. Preview the records before creating them. Check the selection count before exporting. Keep exported notes and homepages private. |
| Account and device management | Verified email, password reset, authenticator codes, one-use backup codes, activity history and session revocation. | Under Account, store recovery codes privately before enabling the authenticator. Under Devices, inspect the session list and revoke obsolete sign-ins. |
| Sync | A signed-in account retrieves its saved records and assignments from MySQL. Each browser's data stays on the PC. | On a second signed-in device, refresh and check the profile assignment. Sign in to third-party services independently. |
| Windows workspace | The unsigned x64 preview opens profiles in Edge WebView2 by default. Each installed browser has a local folder for the Windows user, portal account and profile. | Use **This app** to stay inside the workspace or **Selected browser** to start Chrome, Edge, Firefox, Brave or Opera in its own window. |
| Android preview | A signed APK for Android 9+ uses System WebView. Portal and external preview data use separate directories. All external previews share one storage area. | Open the app, sign in and check your profile list. Sign out before sharing the device. |
| Browser setup | Scan installed versions and request WinGet downloads or updates for Chrome, Edge, Brave, Opera, Firefox and the WebView2 runtime. | Choose **Browser setup**, select a package, check its version and use **Download** or **Download update**. When publisher verification succeeds, choose **Install downloaded file** and review the prompts. Use **Rescan PC** to confirm the installed version. |
| Mobile and other platforms | Six platform filters and seven browser entries. The public download page offers two installers. The desktop app shows platform-specific instructions. Safari and Samsung Browser require manual setup. | Use the phone or tablet itself to install, update and open its browser. A smaller desktop window only changes layout. |
| Workspace settings | Account-level starting page, quick profile preset, sorting, density, motion, shortcut and export preferences. | Open **Settings**, save a change, then open a new workspace page on another signed-in device. |
| Built-in add-ons | Profile review checks metadata locally. The download checker hashes a selected file locally and compares it with the portal manifest. | Disable or re-enable each add-on under Settings. Check the Windows setup EXE or Android APK against the release. |
| Desktop controls | The Windows user can save zoom, private browsing by default and optional profile closure when returning to Workspace. | Use the desktop Settings sidebar to preview choices and save, revert or restore defaults. |
| Connection checks | Devices shows an on-demand IP report and supports comparison with a saved expected IP for 1–20 owned profiles. Browsing continues on the device's existing network. | Select profile IDs, save a comparison address, then run Check my IP. Select the IDs again to edit or clear. |
| Personal presets | Store 20 named configurations. The Quick selector, profile editor, configuration picker and Multiple use the same list. | Open **My presets**. Choose a device type, platform and browser. Save, then create a profile. Rename or remove the preset and inspect the saved profile. |
| Pins | Mark up to 20 favorites on your account. They appear before other profiles independently of the current device assignment. | Pin one profile, filter by **Pinned only**, refresh, then check on another signed-in device. |
| Optional add-ons | Layout check measures this window locally. Tag shortcuts displays the eight most frequent tags from saved profile notes. | Install or remove either tool from Settings. Visit Devices or Profiles. Account settings sync on reload. |
| Windows responsive preview | Phone and tablet widths fit within the window. Rotate switches widths. Full width restores the entire page area. | Choose **Open in app**, then **Preview**. Switch widths and reset while staying on the same page. |
| Team and privacy controls | User-level authorization and account activity are available. A separate OS account is advisable when people share a PC. | Keep sign-ins private. Do not transfer cookies, authentication codes or credentials through profiles. |

## Release evidence

[Build and Windows tests](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51066001111) · [Signed APK on Android 15](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51065942688) · [Release checksums](https://github.com/Silentbot-online/Silent-MultiProfile/blob/23ca78a764fc015758b9c9d935fd72fbfba232ca/BROWSER-CENTER-SHA256SUMS.txt) · [Live checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51067759524)

- Build 3572b0d8e3ec produced the installers at 23ca78a764fc. Version 1.1.0 is unchanged. Match the published files by hash. The Windows EXE is unsigned. Android is signed with the MultiProfile app key.
- Clean installation, same-version upgrade, custom location with spaces, first launch, shortcuts, repair and uninstall passed on hosted Windows workers. User files left in the install folders survived the uninstall tests.
- Three test profiles over two test accounts opened and reopened in each of Chrome, Edge, Firefox, Brave and Opera on Windows. The tests used a local page and checked persistence and separation. External browser windows must be closed separately.
- The Android 15 emulator installed the signed preview, displayed the live sign-in form, reinstalled the APK and removed it. The Android preview needs network access and a current System WebView. No claim of coverage on physical phones or every OS version.
- The portal passed its Node tests and Chrome checks. Staging used a separate database and a test mail capture to exercise registration, recovery, two-step verification, profile changes, devices, authorization and settings. No production database migration or restore was required.
- Hostinger production deployment 01a29de5-4f6d-721c-a27e-19de0d5359b1 uses the same Node payload as staging 01a29de3-f764-7168-9795-7b3ec17f8a37. Both packages have their own public URL. The Node package excludes the two legacy Windows archives.
- All 33 live route checks, installer hashes, both retired ZIP URLs, live Windows startup, WinGet package checks and the Firefox and WebKit layout checks passed. Testing the publisher files does not establish every vendor upgrade path or desktop configuration.

- [Android test against this production release](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51067169839) passed on Android 15. Both GET and HEAD for the two removed archive URLs returned HTTP 404.

## Release follow-up

1. Keep the previous installer and portal package together for rollback. Never restore an older production database for this code-only release.
2. Secure an offline recovery copy of the Android signing key outside this repository. Keep the certificate identity stable and increase the Android version code for the next release.
3. Keep platform permissions and download consent in place. WebView2 is required for the workspace. The app includes the SDK libraries and loader. The runtime and Windows App Installer are installed separately.

## Remaining work

1. Sign and timestamp Windows releases with a verified publisher certificate. Extend testing to client Windows editions, restricted accounts and high DPI displays. Check updates on physical iOS and Android devices.
2. Add a validated XLSX format for non-sensitive profile fields. Add permission checks before supporting team-owned records. Define membership roles, invitation expiry, access revocation, audit retention and an identity provider for SSO.
3. Specify device recovery, key ownership and backup recovery before adopting end-to-end encrypted sync. A local PIN, full temporary-folder cleanup, a content blocker and an independent telemetry review are separate future work.

The production build has no managed proxy service, IP reputation subscription, local remote-control server, simulated device identities or session import. Saving a browser preference does not download software automatically. Separate data folders do not guarantee network isolation.
