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

## How the release was tested

- [Build and installer checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51081003507) covered 86 Node tests, clean Windows setup, a custom folder, a same-version upgrade, repair and removal. Windows setup remains an unsigned preview.
- [Dashboard navigation](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51083383342) covered seven member destinations, eight administrator destinations, four screen widths, guide links, Overview shortcuts, setup buttons and sign-out. Account tests used disposable users and a separate database.
- [Production checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51082597278) covered the two installer hashes, the public page assets and 34 HTTP checks. Chrome, Edge, Firefox, Brave and Opera opened the live start page on Windows.
- [Android preview checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/51082597240) verified the signed APK and exercised installation, live sign-in screen display, reinstallation and removal on an Android 15 emulator. Testing the Windows device picker and physical phones remains separate work.

## Next milestones

These are proposed release checks. Dates and additional features are uncommitted.

| Priority | Work | Completion criterion |
| --- | --- | --- |
| 1 | Windows publisher signing | Setup and application signatures verify against a trusted publisher certificate and timestamp. |
| 2 | Device coverage | Test the Windows Android picker through a complete Android boot. Exercise real phones, high-DPI screens and restricted Windows accounts. |
| 3 | Browser updates | Verify each supported browser update from a previous installed version, including cancellation, repair and rescan. |
| 4 | Data portability | Extend import validation to spreadsheets and check that invalid rows leave saved data unchanged. |
| 5 | Team workspaces | Define roles and test invitations, access revocation and account boundaries before enabling shared records. |

## Report a problem

[Contact support](https://multiprofile.silentbot.online/contact) with your operating system, browser, the screen you opened and steps to reproduce the issue. Keep account-specific details out of public GitHub posts. Never send passwords, verification codes or private keys.
