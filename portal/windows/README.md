# Silent MultiProfile for Windows 1.1.0

**Unsigned preview for Windows x64.** The app displays the [portal](https://multiprofile.silentbot.online/) and one saved profile at a time using Microsoft Edge WebView2. Chrome, Edge, Firefox, Brave and Opera are separate Windows applications. Installing one or choosing it in a portal profile does not change the in-app engine.

## Start using the app

1. Use Windows x64 with .NET Framework 4.8, Microsoft Edge WebView2 Evergreen Runtime and a writable local application data folder. Portal access requires an internet connection.
2. Compare the package SHA-256 with the checksum for the same release. To install, run the verified setup file, select **Install** and choose **Open app**. For portable use, extract the verified ZIP to a new folder such as `D:\Apps\SilentMultiProfile` and start `Silent-MultiProfile-Windows.exe`. Use one copy at a time. Respect Windows security warnings and your organization's software policy.
3. In **Workspace**, sign in or register and verify your email. Complete two-step verification if enabled. In **Profiles**, choose **New profile**, enter a name and optionally a homepage, then save.
4. Choose **Open in app** for a saved profile. If the profile has no homepage, enter an HTTP or HTTPS address in **Profile view** and press **Go**. Check the site shown above the page before entering data. **Back** goes through the site's history. **Reload** refreshes the page.
5. By default **Workspace** returns to the portal and **Profile view** resumes browsing. **Close profile** ends the current view. Opening another profile replaces it. Close your profile and sign out in **Workspace** before leaving a shared PC.

This release needs a matching version of the portal to display **Open in app**. Use **Settings → Reload workspace** after a web update. The app uses one view for a site, blocks external app links and disables saved-password prompts and general autofill. Some sites that require additional windows, installed extensions or external applications may not work.

## Install or update software

Under **Browser setup**, choose Chrome, Edge, Firefox, Brave, Opera or WebView2. **Rescan PC** refreshes the local inventory. **Check version** queries the Microsoft WinGet source. It may not list an update already offered by the publisher.

- For a missing package choose **Download and install**. For a recognized installation close that browser and choose **Update**.
- Review Windows and publisher prompts yourself. Leave the app open until the operation finishes. Rescan afterward and restart the app after a runtime change.
- If WinGet or its source cannot be verified, review Microsoft App Installer or use the publisher's official installer. A local scan can miss alternate installation paths and unverifiable binaries. Safari and Samsung Browser require separate setup on their supported devices.

**Settings → Updates and source** opens the portal downloads page for the desktop app itself. Use the checksums to distinguish builds that share version 1.1.0. To update a portable copy, close it and extract the new package to a different folder. Setup manages only installed copies.

## Desktop preferences

Choose **Settings** in the Windows sidebar. These preferences apply to all portal accounts using the same Windows user on this PC.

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
- `--test-shell` opens a visible window, uses the live login and downloads pages without signing in, checks the software panel, and opens a separate private local test view. It checks reading size and both workspace return modes using in-memory preferences. It needs WebView2 and an interactive Windows desktop.

Verify authenticated behavior separately with a dedicated test account. Save and open two test profiles, confirm their regular browsing data remains separate on reopening, then check a private open and sign-out. Test software changes only on a disposable PC or test VM.
