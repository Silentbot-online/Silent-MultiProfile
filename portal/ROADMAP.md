# Silent MultiProfile 1.1.0 release roadmap

## Start on Windows

1. Open [Downloads](https://multiprofile.silentbot.online/downloads). Choose **Download setup** to install for the signed-in Windows user. For a folder on D, choose **Portable ZIP** and extract it to a new directory on that drive.
2. Compare the file's SHA-256 with the full value on the site. Both Windows packages are unsigned previews. Stop if the checksum differs or local security policy blocks an unsigned program.
3. Choose **Install** and then **Open app**. The installed copy is also available from Start. The portable copy runs from its extracted folder.
4. In **Workspace**, create or sign in to your account. Complete email verification or the authenticator challenge when prompted. The app opens a private sign-in session. For recovery mail, use your usual mailbox.
5. Under **Profiles**, choose **New profile**, enter a name, platform and optional homepage, then save. Choose **Open in app** to use the profile. The profile uses Edge WebView2 regardless of the saved platform and browser preference. Enter a web address in the lower bar if you did not set a homepage.
6. Choose **Workspace** to return without closing the profile. Choose **Profile view** to go back. Only one profile is open at a time. **Close profile** finishes browsing. Sign out before leaving the PC. **Devices** lets you manage portal sessions.

## Browser setup

1. From the sidebar choose **Browser setup**. Pick Chrome, Edge, Firefox, Opera, Brave or WebView2. Choose **Check version** to query the Windows package catalog. To reach the same panel from a Windows card, open its guide, then select **Windows setup**.
2. Choose **Download and install** for an absent package or **Update** for an existing one. Review Windows and publisher prompts. Choose **Rescan PC** after completing setup. No web page has authority to install software. Availability depends on Microsoft App Installer, the Microsoft WinGet source, your PC and your account permissions.
3. Use **Settings** to adjust viewing size, start the next profile in private mode or check services. Installing a browser does not change the engine of the embedded view or add its extensions. Private mode leaves previously saved files intact.
4. From a regular browser, **Downloads** offers publisher and app store links in the same tab. Use the appropriate device for Safari, mobile installations and OS updates. A device assignment is a reference to a signed-in session. It never starts software remotely.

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
| Production | Hostinger serves the tested bundle, passes health checks, denies anonymous account access and returns all three verified downloads |

See [previous Windows release evidence](evidence/WINDOWS-SETUP.md) for the observed results and gaps. The [deployment guide](DEPLOYMENT.md) describes code rollback without restoring user data.

## Further work

1. Use a verified publisher certificate and timestamp each executable before promoting the Windows preview to a signed release.
2. Expand clean-device testing across supported Windows editions and display scaling settings. Record tested browser versions and installer upgrade paths.
3. Add workspace roles, invitation management and independent access reviews before offering shared workspaces. Review recovery procedures and storage boundaries before introducing new sync options.
