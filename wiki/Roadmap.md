[User guide](https://github.com/Silentbot-online/Silent-MultiProfile/wiki) · [Profiles and settings](https://github.com/Silentbot-online/Silent-MultiProfile/wiki/Profiles-and-settings) · [Installation and devices](https://github.com/Silentbot-online/Silent-MultiProfile/wiki/Installation-and-devices) · [Test record](https://github.com/Silentbot-online/Silent-MultiProfile/blob/release/portal-devices-1.1.0/PROFILE-CAPABILITIES.md)

## Available in 1.1.0

Open **How it works** on a [homepage illustration](https://multiprofile.silentbot.online/#features) for the steps, then use its action to continue. The illustrations use sample records. Your own data appears after you sign in.

| Workflow | Where to start |
| --- | --- |
| [Silent MultiProfile Authentication](https://multiprofile.silentbot.online/#authentication) | Sign in and configure your authenticator in Account. |
| [Silent MultiProfile Verification](https://multiprofile.silentbot.online/#verification) | Verify your email, resend a code or start password recovery. |
| [Silent MultiProfile Profiles & Devices](https://multiprofile.silentbot.online/#profiles-devices) | Set up a profile and assign it to a signed-in device. |
| [Silent MultiProfile Communication](https://multiprofile.silentbot.online/#communication) | Find help with account emails and choose a support channel. |
| [Silent MultiProfile Administration](https://multiprofile.silentbot.online/#administration) | Administrators can check account totals and audit activity. |
| [Silent MultiProfile Maintenance](https://multiprofile.silentbot.online/#maintenance) | Check a package against the release manifest and follow the setup guide. |

## Manage your profiles

1. In [Profiles](https://multiprofile.silentbot.online/dashboard/profiles), choose **New profile**. Select a device and browser, then enter a name. Leave **Expected IP** blank or enter an approved IPv4 or IPv6 address. **Check my IP** shows the address the portal sees for this request. **Use checked IP** copies it into the draft. Save to keep the profile and address together.
2. To compare later, choose **Check IP** on a profile or open [Devices](https://multiprofile.silentbot.online/dashboard/devices) and choose **Check my IP**. Filter the list by name, ID or comparison result. Select up to 200 profiles and choose **Save expected IP** or **Clear saved IP**. Review the selected IDs before confirming. A gateway or network change can affect the result. This setting does not reroute traffic.
3. Use **Multiple** to preview an XLSX, CSV or JSON file and fix flagged rows before saving. Each batch accepts up to 200 records. Choose a saved preset for repeat work. Tags, pinned rows and filters help find profiles again.
4. To hide a profile, choose **Archive** and confirm. Open **Archived** and choose **Restore** to bring it back.
5. For permanent removal, open **Archived**, select **Delete** beside the profile, check the name and type the complete ID, including P- and any leading zeroes. Choose **Cancel** to stop. Only the owner can choose **Delete permanently**. This removes the saved profile, pin, device assignments and expected IP. You cannot undo it. Account activity and browser files already on devices remain.

## Join a shared project

1. The owner opens [Team](https://multiprofile.silentbot.online/dashboard/team) and chooses **Invite**, enters a project name and the recipient's email address, selects a role and checks the profiles to include. A share can cover 1–200 profiles. Check all names and the recipient before choosing **Create invitation**.
2. Use **Copy code** and deliver it privately to the recipient. No automatic email is sent. The code works once, expires after seven days and disappears when you choose **Done**. Revoke the invitation if it was lost or sent to the wrong person.
3. The recipient signs in with the invited email, opens **Team**, chooses **Join**, enters the code and selects **Join project**. Both parties can see each other's email. Each account can own 25 active or pending shares and join 25 projects.
4. **Viewers** can read the shared project note, profile names, IDs, devices, operating systems and browsers. **Contributors** can also save changes to that note. Each shared project is between its owner and one recipient. Credentials, cookies, start pages, profile notes, IPs and saved browser data stay private. Members cannot launch or modify the owner’s browser profiles.
5. Choose **Refresh** to retrieve changes. Only the owner changes roles or revokes a share. Recipients can leave. Confirm the action. Archiving clears device assignments and removes the profile from all shares. If a project loses its last profile, the project and its note are deleted. Save any notes you need before archiving. Restoration keeps the profile private. The **Activity** page records team actions.

## Import and organize up to 200 profiles

- In **Profiles → Multiple**, download the XLSX template. Use one visible sheet with text cells. Remove formulas, macros, external links and credentials. The file size and submitted data are each limited to 2 MB. Review the marked rows and choose only the profiles you need. Batches over 20 have a second confirmation.
- Pages show up to 50 rows. Use **Select filtered**, check the selected count and review the tag or export before confirming. The limit for a single archive or restore action remains 20. Permanent deletion is always individual.
- In **Devices**, select the filtered profiles and use **Save expected IP** or **Clear saved IP**. Changing the list and clearing a saved address are different actions. Check the confirmation before saving.

## Find your way around

- **Web** — Use the section links on Devices, Account and Browsers. Open **Guide** for setup steps. Only administrators see Administration.
- **Windows** — Choose **Team** to access shares. In the workspace, use **Back** and **Forward** or Alt+Left and Alt+Right. **This app** uses WebView2. **Selected browser** opens a separate browser window.
- **Android** — On dashboard pages, tap **Menu**. Choose **Stay here** if you need to save a draft first. The signed APK upgrades build 10101 to 10102. The displayed version remains 1.1.0.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| **Different address** | Check the approved network for this device, then run **Check my IP** again. A mismatch alone cannot tell you why the address changed. Leave the expected address unchanged until you verify it. |
| **No saved IP** | Choose the active profile and enter the address approved for the project. Save only after reviewing the selected IDs. |
| Missing **Delete** button | Open **Archived** in the account that owns the profile. If another session changed the record, reload and check the ID and name again. |
| A browser is unavailable | On Windows, choose **Browser setup**, download the supported package, review the installer and choose **Rescan PC**. Use the device itself for mobile browser setup. |
| A phone preview looks different from the device | The desktop preview tests window dimensions and rotation. Check touch, sensors and platform behavior on a real device. |

[Get the Windows or Android preview](https://multiprofile.silentbot.online/downloads) · [Check release files](https://github.com/Silentbot-online/Silent-MultiProfile/blob/020db89c0eba4c647ff32125c39784b233864b2b/BROWSER-CENTER-SHA256SUMS.txt)

## How the release was tested

- [Build and installer checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51187992272) covered 112 Node tests, clean Windows setup, a custom folder, a same-version upgrade, repair and removal. Windows setup remains an unsigned preview.
- [Dashboard navigation](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51189041913) covered eight member destinations, nine administrator destinations, four screen widths, section links, setup buttons, draft protection, archive cancellation, activity export, password changes and sign-out. We used disposable accounts and separate databases for account changes and permanent deletion tests.
- [Production checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51189690334) included a 200-row XLSX import on a disposable test account, the two installer hashes, the published assets and public routes. Chrome, Edge, Firefox, Brave and Opera opened the live start page on Windows.
- [Android preview checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51184870141) verified the signed APK, upgrade, fresh installation, display of the live login form, reinstallation and removal on an Android 15 emulator. The Windows device picker and physical phones still need separate end-to-end tests.

## Next milestones

These are proposed release checks. Dates and additional features are uncommitted.

| Priority | Work | Completion criterion |
| --- | --- | --- |
| 1 | Windows publisher signing | Setup and application signatures verify against a trusted publisher certificate and timestamp. |
| 2 | Device coverage | Test the Windows Android picker through a complete Android boot. Exercise real phones, high-DPI screens and restricted Windows accounts. |
| 3 | Browser updates | Verify each supported browser update from a previous installed version, including cancellation, repair and rescan. |
| 4 | Mobile imports | Test the Android system file picker end to end on physical devices. |
| 5 | Team workspaces | Define access to shared folders and evaluate single sign-on before adding organization-wide roles. |
| 6 | Account recovery and sync | Verify device recovery, key backup and restored access before offering encrypted browser data sync. |
| 7 | Batch operations | Evaluate resumable imports over 200 records and conflict handling for edits by different sessions. |

## Report a problem

[Contact support](https://multiprofile.silentbot.online/contact) with your operating system, browser, the screen you opened and steps to reproduce the issue. Keep account-specific details out of public GitHub posts. Never send passwords, verification codes or private keys.
