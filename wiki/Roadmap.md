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
2. To compare later, choose **Check IP** on a profile or open [Devices](https://multiprofile.silentbot.online/dashboard/devices) and choose **Check my IP**. Filter the list by name, ID or comparison result. Select up to 20 profiles and choose **Save expected IP** or **Clear saved IP**. Review the selected IDs before confirming. A gateway or network change can affect the result. This setting does not reroute traffic.
3. Use **Multiple** to preview a CSV or JSON file and fix flagged rows before saving. Each batch accepts up to 20 records. Choose a saved preset for repeat work. Tags, pinned rows and filters help find profiles again.
4. To hide a profile, choose **Archive** and confirm. Open **Archived** and choose **Restore** to bring it back.
5. For permanent removal, open **Archived**, select **Delete** beside the profile, check the name and type the complete ID, including P- and any leading zeroes. Choose **Cancel** to stop. Only the owner can choose **Delete permanently**. This removes the saved profile, pin, device assignments and expected IP. You cannot undo it. Account activity and browser files already on devices remain.

## Find your way around

- **Web** — Use the section links on Devices, Account and Browsers. Open **Guide** for setup steps. Only administrators see Administration.
- **Windows** — In the workspace, use **Back** and **Forward** or Alt+Left and Alt+Right. **This app** uses WebView2. **Selected browser** opens a separate browser window.
- **Android** — On dashboard pages, tap **Menu**. Choose **Stay here** if you need to save a draft first. The signed APK upgrades build 10100 to 10101. The displayed version remains 1.1.0.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| **Different address** | Check the approved network for this device, then run **Check my IP** again. A mismatch alone cannot tell you why the address changed. Leave the expected address unchanged until you verify it. |
| **No saved IP** | Choose the active profile and enter the address approved for the project. Save only after reviewing the selected IDs. |
| Missing **Delete** button | Open **Archived** in the account that owns the profile. If another session changed the record, reload and check the ID and name again. |
| A browser is unavailable | On Windows, choose **Browser setup**, download the supported package, review the installer and choose **Rescan PC**. Use the device itself for mobile browser setup. |
| A phone preview looks different from the device | The desktop preview tests window dimensions and rotation. Check touch, sensors and platform behavior on a real device. |

[Get the Windows or Android preview](https://multiprofile.silentbot.online/downloads) · [Check release files](https://github.com/Silentbot-online/Silent-MultiProfile/blob/0309d450a31a119e757d0de3045a63c06dcd6e38/BROWSER-CENTER-SHA256SUMS.txt)

## How the release was tested

- [Build and installer checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51180514992) covered 100 Node tests, clean Windows setup, a custom folder, a same-version upgrade, repair and removal. Windows setup remains an unsigned preview.
- [Dashboard navigation](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51181342829) covered seven member destinations, eight administrator destinations, four screen widths, section links, setup buttons and sign-out. We used disposable accounts and separate databases for account changes and permanent deletion tests.
- [Production checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51181982616) covered the two installer hashes, the published assets and public routes. Chrome, Edge, Firefox, Brave and Opera opened the live start page on Windows.
- [Android preview checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51179830816) verified the signed APK, upgrade, fresh installation, display of the live login form, reinstallation and removal on an Android 15 emulator. The Windows device picker and physical phones still need separate end-to-end tests.

## Next milestones

These are proposed release checks. Dates and additional features are uncommitted.

| Priority | Work | Completion criterion |
| --- | --- | --- |
| 1 | Windows publisher signing | Setup and application signatures verify against a trusted publisher certificate and timestamp. |
| 2 | Device coverage | Test the Windows Android picker through a complete Android boot. Exercise real phones, high-DPI screens and restricted Windows accounts. |
| 3 | Browser updates | Verify each supported browser update from a previous installed version, including cancellation, repair and rescan. |
| 4 | Data portability | Extend import validation to spreadsheets and check that invalid rows leave saved data unchanged. |
| 5 | Team workspaces | Define roles and test invitations, access revocation and account boundaries before enabling shared records. |
| 6 | Account recovery and sync | Verify device recovery, key backup and restored access before offering encrypted browser data sync. |
| 7 | Larger batches | Measure validation, cancellation, retry behavior and partial failure recovery before increasing the 20-record limit. |

## Report a problem

[Contact support](https://multiprofile.silentbot.online/contact) with your operating system, browser, the screen you opened and steps to reproduce the issue. Keep account-specific details out of public GitHub posts. Never send passwords, verification codes or private keys.
