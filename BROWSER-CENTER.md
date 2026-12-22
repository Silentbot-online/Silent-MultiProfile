# Silent MultiProfile 1.1.0 • Windows workspace

Use the files from one release commit. Compare SHA-256 with [BROWSER-CENTER-SHA256SUMS.txt](BROWSER-CENTER-SHA256SUMS.txt). Windows packages are **unsigned previews**. If Windows or your organization blocks unsigned apps, keep the protection in place.

| Purpose | File |
| --- | --- |
| Install or update for this Windows user | [Silent-MultiProfile-Setup-1.1.0.exe](portal/downloads/Silent-MultiProfile-Setup-1.1.0.exe) |
| Run from a chosen folder such as D:\Apps | [portal-windows-preview-1.1.0.zip](portal/downloads/portal-windows-preview-1.1.0.zip) |
| Inspect or rebuild the Windows app | [portal-windows-source-1.1.0.zip](portal/downloads/portal-windows-source-1.1.0.zip) |
| Full portal, server, Windows source, schema, tests and built assets | [Silent-MultiProfile-Browser-Center-Source.zip](Silent-MultiProfile-Browser-Center-Source.zip) |
| Node deployment with prebuilt assets | [MultiProfile-1.1.0-Browser-Center-Hostinger.zip](MultiProfile-1.1.0-Browser-Center-Hostinger.zip) |


## Install or update

Visit [Downloads](https://multiprofile.silentbot.online/downloads). The **unsigned x64 Windows preview** uses .NET Framework 4.8 and Microsoft Edge WebView2 Runtime. Compare checksums even if you already have version 1.1.0.

- To update, sign out, close the old app and run the verified setup. Choose **Repair or update**. For a new installation choose **Install**, then **Open app**.
- To run from D, extract the verified portable ZIP into a new folder there. Start **Silent-MultiProfile-Windows.exe**. Profile and runtime data still use local application data for your Windows account.
- Retain the previous setup while testing. See the [build instructions](portal/windows/README.md) and [recovery guide](portal/DEPLOYMENT.md).

## Use a profile

1. Choose **Workspace**. Sign in or register. Check your mailbox for verification and recovery. If you enabled two-step sign-in, use your authenticator or a recovery code.
2. Under **Profiles**, choose **New profile**. Enter a name and select a platform and browser. A homepage is optional in the desktop app. Assign a device if needed. Choose **Save** or **Save & open in app**.
3. For an existing entry choose **Open in app**. The top bar shows the current site. Enter an address in the bottom bar and choose **Go**. Use **Back** and **Reload** inside the view.
4. Choose **Workspace** to return, or **Profile view** to resume when close-on-return is off. Opening another profile replaces the current view. Use **Close profile** and sign out before leaving a shared PC.
5. **Settings** adjusts reading size and offers private browsing for the next profile. Check services, reload the workspace, review the runtime and open the downloads page there. Save edits before reloading or navigating away.

In-app profiles use Edge WebView2 with separate local folders by account and profile. Browser preferences organize profiles. They do not swap the embedded engine, run a mobile OS, add browser extensions or copy existing sign-ins into the app.

## Presets, pins and optional add-ons

1. In [Profiles](https://multiprofile.silentbot.online/dashboard/profiles), choose **My presets**. Give your preset a name and select a device, platform and browser. Saving enables Quick with that preset for the current view. The named configuration stays in your account. Settings still controls the built-in preset selected on a fresh visit.
2. Choose **New profile** or **Multiple** to use the preset. In the editor, type a tag and choose **Add tag** or press Enter. Select a tag chip to remove it. **Reset** restores the form. Save to apply changes. Editing or removing a preset never rewrites existing profiles.
3. **Pin** keeps a favorite first on your signed-in devices. Check **Pinned only** to hide the rest. **Select** assigns a profile to this sign-in. Checkboxes select rows for bulk changes. The account accepts up to 20 pins and 20 custom presets. Archived profiles stay hidden. Refresh before retrying if another session changed your list.
4. Under [Settings → Optional add-ons](https://multiprofile.silentbot.online/dashboard/settings#tool-catalog), choose **Install** or **Remove**. These controls change account access to bundled tools immediately. No external script, browser extension or system service is installed. Use Tag shortcuts to filter by the eight most frequent tags. Layout check reports the current window dimensions and orientation under Devices without transmitting the measurements.
5. On Windows, open one profile in the updated app. Select **Full width**, **Phone** or **Tablet** in Preview. **Rotate** switches between narrow and wide layouts where space permits. **Reset width** returns to full size. The real WebView2 page stays loaded. Sizes fit the available space, and browser zoom affects CSS width. A layout preview does not emulate a phone OS, hardware, user agent, location or network.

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
| Download checker | Select a downloaded setup EXE, portable ZIP or Windows source ZIP inside Settings. Compare it with the current release. No selected file is uploaded. | Current device |
| Windows reading size | Open the Windows sidebar Settings and set reading size, then save. | Windows user |
| Windows privacy | Choose private browsing by default or close the profile when returning to Workspace. Save settings. A private session does not erase old data or downloaded files. | Windows user |

The add-ons are included with the app. There is no third-party code loader. Open a new dashboard page on a second device to retrieve saved choices. Concurrent saves are checked against a revision. If a newer change is detected, reload the latest settings and apply your edits again.

If the settings service is unavailable, sign-in can continue. Until it recovers new profile exports omit notes and homepages. A release checksum confirms the selected bytes match the server copy. It cannot replace a Windows publisher signature.

## Device connection checks

1. Open **Devices**, then **Connection check**. Choose **Check my IP** for a new reading from the portal. The time and source are shown. A hosting relay can report a gateway. A local or unavailable result cannot establish a public IP. Comparisons are informational.
2. Choose profiles with the checkboxes or enter IDs such as P-0001, P-0002 and choose **Select IDs**. From **Profiles**, select up to 20 active rows and choose **IP check** to carry over those IDs. From a browser setup card use the connection link for a single profile.
3. Enter one expected IPv4 or IPv6 address, or choose **Use checked IP** when available. Choose **Save expected IP**, review the profile IDs and confirm. The account stores the expected address. No observed address is saved automatically by this tool. The tool never probes a destination or changes the network path.
4. Choose **Check my IP** after changing networks. All rows compare with this device’s latest request. For another device, sign in and check there. To edit or clear, select the desired IDs again. The close and archive workflows preserve references. Clear references before archiving if you want to remove them.
5. To open a single selected profile, choose **Open in app** on Windows. The profile continues to use the computer’s network connection. Prefer the device’s network controls when you need to change connections.

The installer and Windows app now use the web portal icon. Choose the installer with the matching checksum, close the running application and use **Repair or update** when upgrading. Windows can cache the old shortcut artwork.

## Manage software in the same window

| Control | Function |
| --- | --- |
| **Browser setup** | Scan standard Windows installation paths and display verified versions. |
| **Check version** | Query the Microsoft WinGet source and check for an upgrade when WinGet can match an installed package. |
| **Download and install** | Start WinGet installation for the chosen package. Complete any Windows and publisher prompts. |
| **Update** | Request a WinGet upgrade. Close the selected browser first. |
| **Rescan PC** | Refresh versions after Windows setup. Restart Silent MultiProfile after runtime setup. |
| **Return to workspace** | Go back without opening a browser tab. |

Windows packages include Chrome, Edge, Firefox, Brave, Opera and WebView2 Runtime. Microsoft App Installer, the standard WinGet source and the appropriate Windows permissions are required. The app does not accept license or elevation prompts for you.

The desktop app keeps setup guides inside the workspace. The regular web portal provides publisher and store links. Manage Safari, Samsung Browser and mobile installations on the target device. Websites requiring a popup, extension or external app may be unavailable in the embedded view.

[Capability and test record](PROFILE-CAPABILITIES.md) · [Roadmap](portal/ROADMAP.md) · [Windows setup source](portal/windows/setup/)
