# Silent MultiProfile 1.1.0 release roadmap

## Start on Windows

1. Open [Downloads](https://multiprofile.silentbot.online/downloads). Choose **Download setup** to install for the signed-in Windows user. For a folder on D, choose **Portable ZIP** and extract it to a new directory on that drive.
2. Compare the file's SHA-256 with the full value on the site. Both Windows packages are unsigned previews. Stop if the checksum differs or local security policy blocks an unsigned program.
3. Choose **Install** and then **Open app**. The installed copy is also available from Start. The portable copy runs from its extracted folder.
4. [Create a portal account](https://multiprofile.silentbot.online/register), confirm the email and sign in. If you use an authenticator, have a fresh code available. Sign in to Windows and the web portal separately.
5. On the web, open **Profiles** and choose **New profile**. Save the name and your preferred platform, browser and optional homepage. Use **Refresh** in the companion, select that profile and choose an installed browser. The companion shows local availability. A profile preference does not install a browser.
6. Sign out of the companion. Use **Devices** on the web to revoke another session if the PC is unavailable. Close any open browser windows separately.

## Browser setup

1. Open **Downloads**. Search by browser name and select the platform on which you will browse. Use the linked publisher page or app store and follow **How to update**.
2. In **Profiles**, set the saved platform and browser. Use **Browser setup** to select an active device session and save the assignment. Refresh that device to view the assignment.
3. On Windows, install the browser from its publisher, finish first-run setup, then use **Rescan browsers**. The companion verifies Chrome, Edge, Firefox, Brave and Opera in supported locations. Select the browser, confirm its version and choose **Open browser**.
4. Other devices use their installed browser directly. A saved preference cannot install software or open a window on another device. The web portal's Open tab action shares the current browser's storage.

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
