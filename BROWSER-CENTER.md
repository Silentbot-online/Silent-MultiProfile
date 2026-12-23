# Silent MultiProfile 1.1.0 • Windows and Android installation

Use the files from one release commit. Compare SHA-256 with [BROWSER-CENTER-SHA256SUMS.txt](BROWSER-CENTER-SHA256SUMS.txt). Windows packages are **unsigned previews**. If Windows or your organization blocks unsigned apps, keep the protection in place.

| Purpose | File |
| --- | --- |
| Install or update for this Windows user | [Silent-MultiProfile-Setup-1.1.0.exe](portal/downloads/Silent-MultiProfile-Setup-1.1.0.exe) |
| Install the signed Android preview | [Silent-MultiProfile-1.1.0.apk](portal/downloads/Silent-MultiProfile-1.1.0.apk) |
| Run from a chosen folder such as D:\Apps | [portal-windows-preview-1.1.0.zip](portal/downloads/portal-windows-preview-1.1.0.zip) |
| Inspect or rebuild the Windows app | [portal-windows-source-1.1.0.zip](portal/downloads/portal-windows-source-1.1.0.zip) |
| Full portal, server, Android and Windows source, schema, tests and built assets | [Silent-MultiProfile-Browser-Center-Source.zip](Silent-MultiProfile-Browser-Center-Source.zip) |
| Node deployment with prebuilt assets | [MultiProfile-1.1.0-Browser-Center-Hostinger.zip](MultiProfile-1.1.0-Browser-Center-Hostinger.zip) |


## Dashboard preview and browser start page

[Explore the dashboard](https://multiprofile.silentbot.online/#showcase), [download the app](https://multiprofile.silentbot.online/#downloads) or [read the roadmap](https://multiprofile.silentbot.online/#roadmap). Select a preview with your keyboard or pointer. The preview uses sample records. Your own data appears after sign-in.

If a profile has no homepage, **Play** and **Save & open** take you to [Connection & device](https://multiprofile.silentbot.online/start). The address check uses the portal's own connection endpoint. No profile or account identifiers are placed in the link. Browser family, operating system, device type, viewport, language and time zone are read on your device. They are estimates and can differ from a saved preference.

- Choose **Hide IP** before showing the page to others. The address stays hidden when you use **Refresh** on that page. Reopening the page shows the address again.
- Choose **Copy IP** when your browser permits clipboard access. A relay may show a gateway instead of your individual address.
- To use another start page, edit the profile, enter an HTTPS homepage and save. Clearing the homepage restores the default. The app never changes the default for your regular Windows browser.

## Homepage shortcuts

[Integrated Network Management](https://multiprofile.silentbot.online/#network-management) offers two ways to check your connection.

- **Check my connection** opens [Connection & device](https://multiprofile.silentbot.online/start). It shows the public address the portal receives. A gateway can affect the result.
- **Manage in Devices** opens [Connection check](https://multiprofile.silentbot.online/dashboard/devices#network) after sign-in. Select up to 200 of your active profiles and save one expected IPv4 or IPv6 address for comparison. Saving an address leaves your network connection unchanged. See [Device connection checks](#device-connection-checks) for details.

[One Workspace. Multiple Platforms.](https://multiprofile.silentbot.online/#platforms) groups 19 project examples by activity. Choose **Organize my profiles** to open [Profiles](https://multiprofile.silentbot.online/dashboard/profiles). Use names and tags to distinguish projects, such as storefront support and campaign reporting. The examples do not connect third-party accounts. Follow each platform’s permissions, security requirements and terms.

## Product pages

Each homepage workflow has a direct link. Open [Authentication](https://multiprofile.silentbot.online/#authentication), [Verification](https://multiprofile.silentbot.online/#verification), [Profiles and Devices](https://multiprofile.silentbot.online/#profiles-devices), [Communication](https://multiprofile.silentbot.online/#communication), [Administration](https://multiprofile.silentbot.online/#administration) or [Maintenance](https://multiprofile.silentbot.online/#maintenance).

[About](https://multiprofile.silentbot.online/about) and [Contact](https://multiprofile.silentbot.online/contact) include public page metadata and Markdown alternatives listed in the [public index](https://multiprofile.silentbot.online/llms.txt). The address, phone, operating hours and response goal are supplied by the publisher. Search engines independently determine indexing and ranking.

## Create, organize and remove profiles

1. In [Profiles](https://multiprofile.silentbot.online/dashboard/profiles), select **New profile**, choose a preset or choose the device type, platform and browser manually. **Quick** starts with your saved preset.
2. For the optional **Expected IP**, enter an approved address or choose **Check my IP**. If the portal reports a usable address, choose **Use checked IP** to copy it. Saving a new profile and its address is one transaction. Use **Check IP** beside an existing profile to change its reference under Devices.
3. For several profiles, choose **Multiple** and select an XLSX, CSV or JSON file with up to 200 records. Review any indicated lines, choose the rows to keep and check the count before saving. Organize work by project with tags and pins. Import only non-sensitive profile descriptions.
4. Select **Archive** on the row and confirm to remove a profile from active use. Archiving clears device assignments and removes access through Team. If a project loses its last profile, the project and its shared note are deleted. Copy any note you need before archiving. **Archived → Restore** returns the private profile. Reassign devices and create fresh invitations as needed.
5. To erase one portal record, open **Archived**, choose **Delete** and check the name. Type its complete ID, including P- and any leading zeroes. **Cancel** and Escape keep the record. **Delete permanently** removes the record, assignments, pins and saved address. It cannot be undone. Activity history and local browser files remain. Only the owner can confirm this action.

### Returning to your work

For Excel, start with **Multiple** and download the XLSX template. Keep one visible sheet, use text cells and include the name column. Avoid formulas, macros, external links and private data. The file and the reviewed request each have a 2 MB limit. At 21–200 records, choose **Review**, check the count and confirm. Filtering a large profile list does not move profiles. Use **Select filtered** for up to 200, review the selected count, then confirm the export or tag change. Archive and restore stay limited to 20 at a time. Open the Android app's Profiles page and choose a local document in the system picker. The Android build has no general storage permission.

## Team collaboration

Open **Team** and choose **Invite**. Enter a project name, the recipient's verified email, a role and up to 200 active profiles. Review what is shared before generating the invitation. Send the one-time code privately to the recipient. No automatic email is sent. The recipient signs in with the matching address, opens **Team**, selects **Join** and submits the code within seven days. Only the code hash is stored. Each account may own 25 active or pending shares and join 25 projects.

Viewers can inspect the shared profile names, IDs, browsers, operating systems and device types. Contributors can also edit a project note. Both parties see each other's email. Keep names and shared notes free of secrets. Shares exclude cookies, credentials, local browser storage, homepages, IP addresses and private notes. Members cannot launch, transfer or change the owner's personal profiles. Use **Refresh** to see updates. Revoke, leave and role changes require confirmation. Archive removes the profile from all shares, including pending ones. Restore keeps it private. When you cancel an archive request, the table keeps the current page, filters and checked rows.

The server uses migration 006 to create one additional InnoDB table on the first invitation. It never changes existing user, session or profile columns. Keep that table in backups. A rollback can leave it in place, but suspend further sharing until the team-aware server handles archive operations again.

## Desktop and mobile navigation

On Windows, use **Team** in the native sidebar to reach the sharing controls. Save a draft first or cancel navigation to keep it. On Windows, **Back** and **Forward** in the workspace sidebar use portal history. The shortcuts are Alt+Left and Alt+Right. A profile view has separate navigation. On Android build 10102, **Menu** is available on dashboard pages. Save any draft before switching sections. Choose **Stay here** to keep editing.

## Workspace guide

The [six illustrated workflows](https://multiprofile.silentbot.online/#features) use sample data. Each one has a direct action and a **How it works** disclosure. For an account-specific view, open the [dashboard](https://multiprofile.silentbot.online/dashboard).

1. In Overview, check the four setup steps. They reflect a saved profile, a selection on this sign-in, a recognized browser choice and two-factor authentication. The browser choice does not verify an installation.
2. In Profiles, use New profile, Quick or Multiple. Filter the list by system, browser, tag or name. In the editor, browse configurations by source and browser. Choosing a row copies preferences. It does not change the hardware.
3. Use Devices to assign a profile to a sign-in. Review Activity and configure an authenticator in Account.
4. Use the Settings shortcuts to choose your startup view and optional tools. Select **Guide** for instructions on each workspace page. **Back** returns you to a profile draft.
5. Windows and Android display the same signed-in portal. The Windows app also supports local browser selection. The Android app does not start a Windows browser.

## Windows setup

Visit [Downloads](https://multiprofile.silentbot.online/downloads). The **unsigned x64 Windows preview** uses .NET Framework 4.8 and Microsoft Edge WebView2 Runtime. Compare checksums even if you already have version 1.1.0.

- To update, sign out, close the old app and run the verified setup. Choose **Repair or update**. For a new installation choose **Install**, then **Open app**.
- Default destination is `%LOCALAPPDATA%\Programs\Silent MultiProfile`. For a new installation use **Browse...** to select a writable parent folder such as `D:\Apps`. Setup shows the destination before you install. Repairs and upgrades keep the installed location. Local settings remain with your Windows account.
- Retain the previous setup while testing. See the [build instructions](portal/windows/README.md) and [recovery guide](portal/DEPLOYMENT.md).

## Android preview

Use the APK on Android 9 or later with an up-to-date System WebView. Review the Android installation prompt and open Silent MultiProfile. Sign in to see the profiles for your account. Sign out before sharing a device. The profile homepage preview runs separately from the portal. External previews share one storage area on this device. Mobile previews do not run Windows browsers.

See the [Android build and signing notes](portal/android/README.md). The package name is `online.silentbot.multiprofile`. Retain the private signing key and its recovery material outside the repository. Check the signer certificate SHA-256 against `a6a2ed279e6e2d58902dd58d8f50f14f4997623fd812e4a865f619176813eb15`.

## Opening profiles on Windows

1. Under **Workspace**, sign in and finish two-step verification if prompted.
2. Choose **Profiles → Open profiles in**. **This app** uses Edge WebView2. **Selected browser** starts the selected installed application in a separate window. The choice lasts for this account in this workspace session. Go to **Profiles → New profile**. Enter a name, optional homepage and browser. Use **Save & open** to launch it. For existing profiles, press the play button beside the saved name.
3. Chrome, Edge, Firefox, Brave and Opera each use their own installed Windows application and a separate local folder per account and profile. Even with a mobile preset, the installed browser runs on this Windows PC.
4. If the app cannot verify the selected browser, it opens **Browser setup**. Install the browser or choose **Rescan PC**, then retry. Close an open Firefox window for the same profile before relaunching it.
5. To stay inside the workspace, choose **Setup → Open in app** on the profile row. This opens a separate Edge WebView2 view. Use **Workspace** to return, **Profile view** to resume or **Close profile** to end the view.
6. Close installed browser windows separately before leaving a shared computer. They remain open after you sign out of the portal. While a private browsing setting is enabled, the launcher blocks external launches. Choose **Open in app** for a private session.

The website alone uses the current browser. The Windows app verifies the selected installed browser again at launch. Close older copies of the application before updating.

## Presets, pins and optional add-ons

1. In [Profiles](https://multiprofile.silentbot.online/dashboard/profiles), choose **My presets**. Give your preset a name and select a device, platform and browser. Saving enables Quick with that preset for the current view. The named configuration stays in your account. Settings still controls the built-in preset selected on a fresh visit.
2. Choose **New profile** or **Multiple** to use the preset. In the editor, type a tag and choose **Add tag** or press Enter. Select a tag chip to remove it. **Reset** restores the form. Save to apply changes. Editing or removing a preset never rewrites existing profiles.
3. **Pin** keeps a favorite first on your signed-in devices. Check **Pinned only** to hide the rest. **Select** assigns a profile to this sign-in. Checkboxes select rows for bulk changes. The account accepts up to 20 pins and 20 custom presets. Archived profiles stay hidden. Refresh before retrying if another session changed your list.
4. Under [Settings → Optional add-ons](https://multiprofile.silentbot.online/dashboard/settings#tool-catalog), choose **Install** or **Remove**. These controls change account access to bundled tools immediately. No external script, browser extension or system service is installed. Use Tag shortcuts to filter by the eight most frequent tags. Layout check reports the current window dimensions and orientation under Devices without transmitting the measurements.
5. In **Setup → Open in app**, choose Compact phone, Phone, Large phone, Tablet or Desktop in Preview. Rotate swaps the width and height. Reset restores the reading zoom. Use [Compare preview sizes](https://multiprofile.silentbot.online/start) to check the reported CSS dimensions. The embedded engine remains WebView2.
6. For Android applications, choose **Android devices** in the Windows sidebar and follow the [Android Virtual Device guide](portal/windows/ANDROID.md). This requires a separately installed, trusted SDK and an existing virtual device. The emulator runs in its own window.

## Configure your workspace

Sign in and choose [Settings](https://multiprofile.silentbot.online/dashboard/settings) in the workspace. Use **Save settings** after making changes. **Revert** discards your edits. **Restore defaults** previews the original choices and takes effect only after saving.

| Area | Workflow | Scope |
| --- | --- | --- |
| Startup | Select the first page after sign-in. A direct link to another dashboard page takes priority. | Account |
| New profiles | Select a device preset, enable Quick and create a new profile. Disable Quick to choose manually. | Account, with temporary toolbar overrides |
| Profile order | Choose name, creation or modification order. Adjust the current view using Sort. | Account |
| Layout | Choose Compact or Comfortable and follow device motion settings or reduce animation. | Signed-in pages only |
| Overview shortcuts | Show or hide quick links to browser setup, add-ons and account security. | Account |
| Private profile exports | Blank homepages and notes in new CSV exports. Names and device preferences remain visible. Earlier files stay unchanged. | Account |
| Profile review | Expand Profile review in Overview or Profiles and edit an entry. The tool checks names and browser choices locally. A homepage is optional. | Active profiles in this account |
| Download checker | Select a downloaded setup EXE or Android APK inside Settings. Compare it with the current release. No selected file is uploaded. | Current device |
| Windows reading size | Open the Windows sidebar Settings and set reading size, then save. | Windows user |
| Windows privacy | Choose private browsing by default or close the profile when returning to Workspace. Save settings. A private session does not erase old data or downloaded files. | Windows user |

The add-ons are included with the app. There is no third-party code loader. Open a new dashboard page on a second device to retrieve saved choices. Concurrent saves are checked against a revision. If a newer change is detected, reload the latest settings and apply your edits again.

If the settings service is unavailable, sign-in can continue. Until it recovers new profile exports omit notes and homepages. A release checksum confirms the selected bytes match the server copy. It cannot replace a Windows publisher signature.

## Device connection checks

1. Open **Devices**, then **Connection check**. Choose **Check my IP** for a new reading from the portal. The time and source are shown. A hosting relay can report a gateway. A local or unavailable result cannot establish a public IP. Comparisons are informational.
2. Choose profiles with the checkboxes or enter IDs such as P-0001, P-0002 and choose **Select IDs**. From **Profiles**, select up to 200 active rows and choose **IP check** to carry over those IDs. From a browser setup card use the connection link for a single profile.
3. Enter one expected IPv4 or IPv6 address, or choose **Use checked IP** when available. Choose **Save expected IP**, review the profile IDs and confirm. The account stores the expected address. No observed address is saved automatically by this tool. The tool never probes a destination or changes the network path.
4. Choose **Check my IP** after changing networks. All rows compare with this device’s latest request. For another device, sign in and check there. To edit or clear, select the desired IDs again. The close and archive workflows preserve references. Clear references before archiving if you want to remove them.
5. To open a single selected profile, choose **Open in app** on Windows. The profile continues to use the computer’s network connection. Prefer the device’s network controls when you need to change connections.

The installer and Windows app now use the web portal icon. Choose the installer with the matching checksum, close the running application and use **Repair or update** when upgrading. Windows can cache the old shortcut artwork.

## Manage software in the same window

| Control | Function |
| --- | --- |
| **Browser setup** | Scan standard Windows installation paths and display verified versions. |
| **Check version** | Query the Microsoft WinGet source and check for an upgrade when WinGet can match an installed package. |
| **Download** or **Download update** | Keep the app open while WinGet retrieves the selected package. Speed is shown when the transfer reports enough byte counts. |
| **Install downloaded file** | After the package and publisher checks pass, close the browser you are updating and approve the installation. Follow any Windows or publisher prompts. |
| **Rescan PC** | Refresh versions after Windows setup. Restart Silent MultiProfile after runtime setup. |
| **Return to workspace** | Go back without opening a browser tab. |

Windows packages include Chrome, Edge, Firefox, Brave, Opera and WebView2 Runtime. Microsoft App Installer, the standard WinGet source and the appropriate Windows permissions are required. The app does not accept license or elevation prompts for you.

The desktop app keeps setup guides inside the workspace. The public Downloads page offers the Windows setup EXE and Android APK. Build archives and checksums remain in the repository. Manage Safari, Samsung Browser and mobile installations on the target device. Websites requiring a popup, extension or external app may be unavailable in the embedded view.

[Capability and test record](PROFILE-CAPABILITIES.md) · [Roadmap](portal/ROADMAP.md) · [Windows setup source](portal/windows/setup/)
