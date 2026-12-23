# Silent MultiProfile for Windows 1.1.0

**Unsigned preview for Windows x64.** In the [portal](https://multiprofile.silentbot.online/), choose a saved profile and press **Play**. Play opens in the application by default with Microsoft Edge WebView2. Use **Open profiles in → Selected browser** to request Chrome, Edge, Firefox, Brave or Opera in a separate window. The choice is per account for this workspace session. If you already have an earlier 1.1.0 build, close it and choose **Repair or update** in the new installer.

## Start using the app

Use **Back** and **Forward** under **Workspace** to move through the portal pages you visited. The shortcuts are **Alt+Left** and **Alt+Right**. Each button is available when the workspace is visible and has a page in that direction. Use **Workspace** to return from Browser setup or Settings. Profile view has its own navigation controls.

Choose **Team** below the history controls while Workspace is visible. The launcher asks before leaving the current page. **No** keeps the page and any unsaved edits. **Yes** opens the portal's Team page in the same workspace. Sign in if prompted. The portal checks access. Selecting Team while already there keeps your current form. The shortcut is unavailable in Profile view, Browser setup and Settings.

1. Use Windows x64 with .NET Framework 4.8, Microsoft Edge WebView2 Evergreen Runtime and a writable local application data folder. Portal access requires an internet connection.
2. Compare the package SHA-256 with the checksum for the same release. To install, run the verified setup file, select **Install** and choose **Open app**. For portable use, obtain the verified ZIP from the GitHub release branch and extract it to a new folder such as `D:\Apps\SilentMultiProfile` and start `Silent-MultiProfile-Windows.exe`. Use one copy at a time. Respect Windows security warnings and your organization's software policy.
3. In **Workspace**, sign in or register and verify your email. Complete two-step verification if enabled. In **Profiles**, choose **New profile**, enter a name and optionally a homepage, then save.
4. Choose your opening mode in Profiles. Select the saved browser and choose **Save & open** or press **Play** on its row. If the launcher cannot verify the browser, it opens **Browser setup**. Install or rescan the selected browser and retry. Close a running Firefox window for that profile before reopening it.
5. To stay in the app, choose **Setup → Open in app**. Use Preview to fit Compact phone (320 × 640), Phone (390 × 844), Large phone (430 × 932), Tablet (768 × 1024) or Desktop (1366 × 768) in the embedded view. Rotate swaps the requested width and height. Enlarge the window if prompted. Reset restores your reading size. Check the rendered area at /start under Compare preview sizes. This is a WebView2 layout test. For Android apps, choose Android devices in the sidebar and follow [the Android Virtual Device guide](ANDROID.md). A mobile preset launched in an installed Windows browser still runs that Windows browser. Safari and Samsung Internet have no native Windows action.
6. Close any separate browser windows yourself before leaving a shared PC. Signing out, returning to Workspace and closing the launcher do not close installed browsers. Use **Close profile** for the embedded view and sign out in **Workspace**.

Leave **Homepage** empty to open [IP and device details](https://multiprofile.silentbot.online/start) when launching a profile. This works in the app and in each of the five supported Windows browsers. The start URL carries no account or profile ID. The connection and device information comes from the current request and the browser that opened the page. Saving your own homepage opens that address directly. Clear it and save to restore the default. This setting applies to profile launches only and leaves the browser’s new-tab preferences alone.

Use **Settings → Reload workspace** after a web update. Embedded views block external app links and disable saved-password prompts and general autofill. A normal web session uses the current browser. It cannot select another installed browser.

## Install or update software

Under **Browser setup**, choose Chrome, Edge, Firefox, Brave, Opera or WebView2. **Rescan PC** refreshes the local inventory. **Check version** queries the Microsoft WinGet source. It may not list an update already offered by the publisher.

- Choose **Download** or **Download update** and wait for the app to verify the package hash and publisher. Keep the app open. If WinGet provides a series of byte counts, the app can show speed. Otherwise it displays download status only.
- Choose **Install downloaded file** or discard the staged package. Review Windows and publisher prompts yourself. Leave the app open until the operation finishes. Rescan afterward and restart the app after a runtime change.
- If WinGet or its source cannot be verified, review Microsoft App Installer or use the publisher's official installer. A local scan can miss alternate installation paths and unverifiable binaries. Safari and Samsung Browser require separate setup on their supported devices.

**Settings → App updates** opens the portal downloads page for the desktop app itself. Use the account download checker or the GitHub checksums to distinguish builds that share version 1.1.0. To update a portable copy, close it and extract the new package to a different folder. Setup manages only installed copies.

## Desktop preferences

Choose **Settings** in the Windows sidebar. These preferences apply to the embedded views for all portal accounts using the same Windows user on this PC. Either private setting blocks launching persistent installed-browser profiles. Use **Setup → Open in app** to open privately.

| Control | Behavior |
| --- | --- |
| **Reading size** | Use **Smaller** or **Larger** in 5% steps from 75% to 150%. **Reset** selects 100%. Saving changes both embedded views. |
| **Always open profiles in private mode** | Start each newly opened profile in private mode. This cannot convert an already open profile. Close it and reopen it to use the saved choice. |
| **Close profile when returning to Workspace** | Close the profile instead of keeping it available to resume. This also applies when returning from setup or using the workspace reload and update controls. Save work on the site first. |
| **Save settings** | Apply and store these three preferences for future launches. |
| **Revert** | Discard pending changes and show the last saved settings. |
| **Restore defaults** | Select 100% reading size and turn off both options. Choose **Save settings** to apply. |

**One-time privacy** takes effect immediately for the next profile only. It is unavailable when the saved default is already private. If a settings file cannot be read, the app enables private browsing for new profiles until you review and save the preferences. If saving fails, check disk space and folder access. The last active values remain in effect.

## Storage and privacy

| Location | Contents |
| --- | --- |
| Portal account | Saved profile names, homepages, device and browser preferences, notes and assignments |
| `%LOCALAPPDATA%\SilentMultiProfile\Embedded\Settings\preferences-v1.json` | Reading size, private browsing default and close-on-return choice |
| `%LOCALAPPDATA%\SilentMultiProfile\Embedded\Portal` | WebView2 working folder for the private portal view |
| `%LOCALAPPDATA%\SilentMultiProfile\Embedded\A<account-id>-P<profile-id>` | Local website data for that profile in regular mode |
| `%LOCALAPPDATA%\SilentMultiProfile\BrowserData\account-<id>\profile-<id>\<browser>` | Local data for one installed browser, portal account and profile. Switching back to a previous choice reuses its folder. |
| `%LOCALAPPDATA%\SilentBot\MultiProfile\WebView2Sdk\` | Verified SDK components extracted from the executable |

**Settings → Use private browsing for the next profile** applies to the next successful open. This leaves existing regular browsing data and downloaded files in place. The app does not copy sessions from installed browsers. Older external-browser folders remain separate. Moving the portable executable to another drive leaves these local folders where they are. Use separate Windows accounts for different people.

**Settings → Reading size** changes zoom in both views. It does not emulate a mobile device. Use **Settings → Check services** to check portal and account-service connectivity. If the workspace cannot start, choose **Runtime setup**, check WebView2 and restart the app after installation. The Windows source ZIP includes a troubleshooting guide in `setup/README.md`.

## Build from the Windows source folder

Keep PortalIcon.ps1 and public/icon-192.png with the extracted sources. The app and setup compile a multi-size icon from the existing web icon. Builds check the embedded artwork and ask Windows to extract the executable icon.

Use a PowerShell session on Windows x64 with the .NET Framework 4.8 compiler, `curl.exe` for online retrieval and a trusted source checkout. Start in the folder containing `DesktopShell.cs`. Choose either build command.

```powershell
.\build.ps1
```

For an offline build, supply the original [Microsoft.Web.WebView2 1.0.4402.50 package](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50).

```powershell
.\build.ps1 -WebView2Package 'D:\Packages\microsoft.web.webview2.1.0.4402.50.nupkg'
```

The build checks the supplied package, local NuGet cache or official HTTPS download against the pinned SHA-256 in `build.ps1`. It compiles the x64 executable in `dist`, runs the offline self-test and prints the artifact checksum and signature status. The executable embeds the SDK's Core and WinForms libraries, x64 native loader, license and notices. Read **Settings → SDK license and notices** for Microsoft's terms. The Evergreen Runtime is installed separately.

## Verification

Run only the checks you need from the Windows source folder. Piping the GUI executable to `Out-String` waits for completion in PowerShell. Inspect `$LASTEXITCODE` after each command.

```powershell
$app = '.\dist\Silent-MultiProfile-Windows.exe'
& $app --self-test | Out-String
& $app --list-browsers | Out-String
& $app --check-packages Firefox | Out-String
& $app --check-live | Out-String
& $app --test-shell | Out-String
```

- `--self-test` checks local controls and exercises preference persistence, defaults, range limits and malformed values in a unique temporary directory. It leaves saved settings alone. `--list-browsers` returns 3 when it finds no verified supported native browser.
- `--check-packages Firefox` checks availability through WinGet without requesting installation. `--check-live` probes the portal's liveness and readiness endpoints.
- `--test-shell` opens a visible window and exercises the Team button with an automatic cancellation. It checks that the login page remains open, then goes to Downloads, back to login and forward to Downloads without signing in. It checks the software panel and a separate private test view, including that workspace navigation is disabled on both. It tests reading size and both workspace return modes using in-memory preferences. It needs WebView2 and an interactive Windows desktop.

Verify authenticated behavior separately with a dedicated test account. Save and open two test profiles, confirm their regular browsing data remains separate on reopening, then check a private open and sign-out. Test software changes only on a disposable PC or test VM.

## Local native profile-browser candidate (not a released update)

The profile view now provides Forward navigation and explicit per-profile bookmarks (Save current page, Open, Remove). The URL must be HTTP(S), without credentials, query or fragment, to avoid persisting session-bearing links. Maximum 100 bookmarks, stored in a validated, atomic local JSON file inside the account/profile working folder; private sessions do not offer bookmarks. No new portal permissions, browser impersonation, or external service requests were added.

Run the diagnostic only in an isolated Windows QA workspace with adequate free space. Assign TEMP and TMP to a dedicated directory on the test drive before running:

    Silent-MultiProfile-Windows.exe --test-profile-storage

This diagnostic uses distinct synthetic profiles and local virtual HTTPS pages, not a real account. On the test machine, the rebuilt candidate compiled and passed the existing offline self-test; separate profile cookies, localStorage and bookmark separation passed. Bookmark persistence after reopening passed but the browser cookie/localStorage persistence check failed in the synthetic fixture twice. Do not claim persistent sessions or deploy this build until that gate is investigated and retested. The binary is unsigned; multiple tabs, arbitrary site downloads and real-device compatibility are not new verified features.
Follow-up source-only diagnostic refinement explicitly waits for WebView2 BrowserProcessExited before reopening, asserts regular mode and exact runtime data folder, and uses the cookie manager with an explicit persistent expiration. This revised diagnostic is not locally compiled or executed; run on a clean Windows CI host before accepting it.

## In-app browser tabs (source-only candidate)
The profile view adds a bounded strip (12 tabs maximum), New tab, Close tab, and selection. Each tab uses the selected profile's existing WebView2 environment and controller profile settings, including InPrivate mode; another profile or sign-out disposes every tab. The workspace portal stays separate. Only direct user-initiated allowed HTTP(S)/about:blank popup targets open a new independent tab; scripted/background or unsafe targets are denied, and no site receives an opener handle. Navigation and bookmarks act on the selected tab. New tabs and popup tabs do not launch a different browser engine. The offline profile-storage diagnostic now exercises real tab creation, selected-state sharing, switching, closing, private mode, and profile disposal; run on an adequately provisioned clean CI Windows runner. This source has not been compiled or executed locally because the C drive is critically low. No arbitrary downloads/fullscreen or signed release newly verified.
## Native local Profile Manager (candidate; source only)
The desktop Profile manager displays only real open WebView2 controllers: selected profile ID, actual runtime version, regular/private mode, per-tab origin and controller state, selectable rows, responsive viewport and Resume. Stop closes all tabs and clears local lifecycle indicators after confirmation; it does not delete profile data or change the saved record. Start page in new tab uses the official embedded workspace start page without navigating the previous tab away. Maximize/restore is a genuine native window operation. Open saved profiles navigates the established authenticated workspace after checking current origin and explicit confirmation before leaving an unsaved page. Installed browsers remain verified separate windows selected through the existing saved profile workflow; Browser setup and Android devices are existing real controls, not new installations or emulators. The local panel does not invent profile names or claim state of remote or external sessions. No session credentials or profile inventory are copied. The extended synthetic WebView2 diagnostic checks actual rows, profile ID, controller status, selecting/resuming an actual tab with a responsive preset, and Stop disposal/reset. Source-only until compiled and tested on clean Windows CI; no installer or live update is produced here.
## Local site permissions (source-only candidate)
The embedded profile browser handles actual WebView2 permission requests for site notifications, camera, microphone and location with a native origin-labelled, default-No one-request dialog. The requesting HTTPS origin must match the current top-level origin; the actual selected tab and app must be in the foreground and the request must have user gesture. The private authenticated portal controller and the official portal origin remain excluded. Background, stale, HTTP/cross-origin/unsupported requests are denied. The app does not save new permissions to the profile (SavesInProfile=false). Notifications use WebView2's genuine nonpersistent notification UI only for the next matching foreground notification after explicit consent; unapproved notifications are suppressed. Push/service-worker notifications are not supported by WebView2. Windows privacy settings remain authoritative; a permitted camera/mic stream can continue until the site stops or the tab closes. Deterministic offline policy tests exercise supported kinds, origin and foreground restrictions, unsupported kind and stale/declined decisions. No actual device permissions were requested or used during this source-only review. Clean CI and manual Windows OS/device verification remain required.
Before any initial app-owned portal or local-profile navigation the candidate converts only persisted Allow permission entries to Default (ask) after matching the exact configured user-data folder, preserving Deny, cookies and storage. If inspection/reset/verification fails, the controller does not navigate. The existing synthetic profile diagnostic seeds a synthetic Allow and Deny, verifies the former is cleared and the latter retained, without requesting OS/device access. No actual owner browsing state was accessed during review.

### Operation recorder (local QA fixture only)

The native Operation recorder uses an explicit synthetic preview with desktop/tablet/phone sizing, portrait/landscape and local panel visibility. Record, pause, resume, stop and save named local workflows, search, rename or delete the saved record and review one-pass playback. Leaving the recorder pauses capture. The app records only seven allowlisted fixture operations, never a website, browser input, URL, account, clipboard, external request or OS action. Playback always resets the synthetic fixture; it cannot repeat or operate in the background. A maximum of 50 locally saved workflows with 100 steps each is enforced. Malformed saved data disables changes; writes use a temporary file and replace the prior file atomically. No import facility is offered. Only local workflow names and allowlisted operations are saved.
 
The Windows --self-test now exercises the same fixture controller methods for recording/pause/resume/stop, local JSON persistence, reset and replay, search, rename, deletion and invalid operation rejection. It does not access real user accounts, websites or devices. Build and clean-host runtime evidence are required separately.
The real-window --test-profile-storage path additionally clicks native recorder buttons and verifies visible fixture replay and saved-record deletion. Review confirmation is simulated for the synthetic diagnostic only; normal playback requires the explicit review prompt.

### Concurrent local Windows profiles

Unlike the earlier single-view lifecycle, opening a different saved profile within the same authenticated account now retains the first profile's independent live WebView2 controllers and app-owned directory. Use Profile manager / Running profiles / Switch profile to resume the actual browser tabs, selected viewport and bookmarks. Stop a selected profile to close its controllers without deleting saved account/profile records or regular browsing data. Sign-out, another authenticated account, close-on-return or application exit closes all retained profiles. Private and regular instances of the same profile cannot be silently interchanged. Background profile permission requests, popups and download starts are denied; only the selected foreground browser may request supported site/device permissions. The runtime remains the installed Microsoft Edge WebView2 engine; no other embedded engine or proxy routing is claimed.

Controller admission checks actual available physical memory and has a 64-controller technical ceiling across the app (not a fixed per-profile mobile tab cap). It does not promise that a given machine can sustain 64 controllers; when memory is low, close a local profile or tab. The diagnostic exercises simultaneous separate synthetic profile state, native running-profile selection, restoration, independent cookies/localStorage, and complete cleanup. The offline policy test exercises resource-admission branches. Clean CI, signed packaging and physical-device compatibility checks remain separate release gates.

### Test Connection (Windows native, selected profile)

Use the native Profile view / Test Connection button to check the system network used by that profile's actual WebView2 environment. The optional Expected IP is a temporary comparison reference, not a network setting and not a replacement for the cloud portal's saved reference. A dedicated private diagnostic controller in the same existing environment makes one fixed first-party GET to /api/connection. No arbitrary address, account credential, original tab history, page script or profile cookie is captured. Redirects, non-JSON or oversized responses, invalid address/source, no-store failure, timeouts and unsupported requests fail closed. Other navigation, popup, download, authentication and device permission requests are blocked. A profile/tab switch discards a pending result. The reported IP is labeled server peer, relay-reported (not independent route proof), local observation, or unavailable. Reachability is not claimed for arbitrary sites and an expected-IP match is only a reference comparison.

System network may include OS-managed routing. There is no per-profile proxy override configured; no fake proxy/IP assignment UI is provided. The desktop diagnostic tests the same runtime environment against disposable synthetic HTTP loopback listeners, verifying a valid JSON report, expected reference match, HTTP failure, malformed address and blocked redirect. The offline self-test covers invalid/IP response parsing. Production API reachability and physical-device routing remain distinct tests. No deployment or signed installer is included by these source changes.
