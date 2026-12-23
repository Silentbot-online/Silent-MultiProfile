## Device testing

The embedded Windows browser offers five layout targets with rotation and reset. Compare measured dimensions at /start. Use Android devices to launch an existing local Android Virtual Device using a verified Android SDK. Android runs in its own window. Device profiles do not rewrite the browser engine, operating system or network identity.

Next steps include physical device testing, accessibility review at additional scale factors, and end-to-end testing on PCs with a compatible Android SDK. Android Studio and system image setup remain separate.

## Workspace navigation and layout

- The portal, Android WebView and Windows workspace share the signed-in pages. Overview reports setup from real preferences and account state. A chosen browser is a preference, never proof of installation.
- Use Guide from any workspace page to review the steps. Use Back to return to an open editor. Settings includes section shortcuts and the same account-level choices across devices.
- Profiles now support browser filtering alongside search, platform, tags and pinned profiles. In the editor, narrow configurations by source and browser. Bulk import requires a preview.
- Before broadening distribution, sign the Windows build, test physical phones and expand OS coverage. Team roles and shared workspaces remain future work.

# Silent MultiProfile 1.1.0 release roadmap

## From the homepage to a running profile

1. Explore the [interactive dashboard tour](https://multiprofile.silentbot.online/#showcase). It uses sample records. Sign in to see your own workspace.
2. Choose [Windows or Android](https://multiprofile.silentbot.online/#downloads). Install, sign in and open Profiles. The dashboard in the browser is also available without installing an app.
3. Leave the homepage empty and choose **Save & open**, or use **Play** on a saved profile. The [start page](https://multiprofile.silentbot.online/start) shows the IP as seen by the portal, the connection source, browser family, device type, window size, language and time zone. Hide, reveal, copy or refresh the address. A gateway may report a shared IP. Browser labels are estimates. The page sends no profile name, account ID or device report with its address check.
4. Enter an HTTPS homepage in Edit to launch that page instead. Clear it to restore the default. Web and Android users stay in the current browser or app. Windows users choose **This app** for WebView2 or **Selected browser** for an installed browser in its own window.

## Six modular domains

Open [Features](https://multiprofile.silentbot.online/#features) and expand **How it works** on any card. The six diagrams use example data. They never read an account or run a connection check on the homepage.

| Domain | Destination |
| --- | --- |
| Authentication | Sign in with an existing account |
| Verification | Confirm an email using its code |
| Profiles & Devices | Create or edit a profile, then assign it to a device |
| Communication | Request a new verification email |
| Administration | Review your account activity |
| Maintenance | Check your current connection and device |

## Presets, pins and optional add-ons

1. In [Profiles](https://multiprofile.silentbot.online/dashboard/profiles), choose **My presets**. Give your preset a name and select a device, platform and browser. Saving enables Quick with that preset for the current view. The named configuration stays in your account. Settings still controls the built-in preset selected on a fresh visit.
2. Choose **New profile** or **Multiple** to use the preset. In the editor, type a tag and choose **Add tag** or press Enter. Select a tag chip to remove it. **Reset** restores the form. Save to apply changes. Editing or removing a preset never rewrites existing profiles.
3. **Pin** keeps a favorite first on your signed-in devices. Check **Pinned only** to hide the rest. **Select** assigns a profile to this sign-in. Checkboxes select rows for bulk changes. The account accepts up to 20 pins and 20 custom presets. Archived profiles stay hidden. Refresh before retrying if another session changed your list.
4. Under [Settings → Optional add-ons](https://multiprofile.silentbot.online/dashboard/settings#tool-catalog), choose **Install** or **Remove**. These controls change account access to bundled tools immediately. No external script, browser extension or system service is installed. Tag shortcuts filters by the eight most frequent tags. Layout check reports the current window dimensions and orientation under Devices without transmitting the measurements.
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
| Download checker | Select a downloaded Windows EXE or Android APK inside Settings. Compare it with the current release. No selected file is uploaded. | Current device |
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

## Start on Windows

1. Open [Downloads](https://multiprofile.silentbot.online/downloads). Choose **Download setup** to install for the signed-in Windows user. For a folder on D, choose **Portable ZIP** and extract it to a new directory on that drive.
2. Compare the file's SHA-256 with the full value on the site. Both Windows packages are unsigned previews. Stop if the checksum differs or local security policy blocks an unsigned program.
3. Choose **Install** and then **Open app**. The installed copy is also available from Start. The portable copy runs from its extracted folder.
4. In **Workspace**, create or sign in to your account. Complete email verification or the authenticator challenge when prompted. The app opens a private sign-in session. For recovery mail, use your usual mailbox.
5. Under **Profiles**, choose **New profile**, enter a name, platform and optional homepage, then save. Choose **Open in app** to use the profile. The profile uses Edge WebView2 regardless of the saved platform and browser preference. Enter a web address in the lower bar if you did not set a homepage.
6. Choose **Workspace** to return without closing the profile. Choose **Profile view** to go back. Only one profile is open at a time. **Close profile** finishes browsing. Sign out before leaving the PC. **Devices** lets you manage portal sessions.

## Browser setup

1. From the sidebar choose **Browser setup**. Pick Chrome, Edge, Firefox, Opera, Brave or WebView2. Choose **Check version** to query the Windows package catalog. To reach the same panel from a Windows card, open its guide, then select **Windows setup**.
2. Choose **Download** or **Download update**. After verification choose **Install downloaded file**. Review Windows and publisher prompts. Choose **Rescan PC** after completing setup. No web page has authority to install software. Availability depends on Microsoft App Installer, the Microsoft WinGet source, your PC and your account permissions.
3. Use **Settings** to adjust viewing size, start the next profile in private mode or check services. Installing a browser does not change the engine of the embedded view or add its extensions. Private mode leaves previously saved files intact.
4. From a regular browser, **Downloads** offers setup instructions in the same page. Use the appropriate device for Safari, mobile installations and OS updates. A device assignment is a reference to a signed-in session. It never starts software remotely.

## Organize profiles

Use tags in notes to group work by client or project. Select active profiles to add or remove a tag together. Export the current selection or matching rows as UTF-8 CSV. For an offline review, save the file in a private folder outside the application and website. Revoke old sessions under **Devices**.

## Update and recovery

- Before repair, sign out and close the companion. Use **Repair or update** with a verified current setup package. Compare file hashes when the public version is the same.
- Use **Settings → Apps → Installed apps** to uninstall. Browser data stays on the PC. The web account remains available. For a portable copy, remove its shortcut and retire only the extracted app files.
- If setup is blocked, leave device security controls in place. Review the [Windows build instructions](windows/README.md) with your administrator. The [installer source](windows/setup/) is part of the Windows source ZIP.

## Release checks

| Stage | Acceptance condition |
| --- | --- |
| Build | Lockfile installation, type checks, Vite bundle, HTTP tests and archive integrity agree |
| Web | Chrome checks cover the account and download screens at desktop and mobile widths |
| Windows | A clean hosted runner cancels, installs, opens the app, repairs and uninstalls it, preserving an unrelated file |
| Staging | Isolated database and captured mail pass registration, recovery, authenticator, profile and device tests |
| Production | Hostinger serves the tested bundle, passes health checks, denies anonymous account access and returns the verified EXE and APK and denies both retired ZIP URLs |

See [previous Windows release evidence](evidence/WINDOWS-SETUP.md) for the observed results and gaps. The [deployment guide](DEPLOYMENT.md) describes code rollback without restoring user data.

## Further work

1. Use a verified publisher certificate and timestamp each executable before promoting the Windows preview to a signed release.
2. Expand clean-device testing across supported Windows editions and display scaling settings. Record tested browser versions and installer upgrade paths.
3. Add workspace roles, invitation management and independent access reviews before offering shared workspaces. Review recovery procedures and storage boundaries before introducing new sync options.
