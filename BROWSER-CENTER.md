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
4. Choose **Workspace** to return, or **Profile view** to resume. Opening another profile replaces the current view. Use **Close profile** and sign out before leaving a shared PC.
5. **Settings** adjusts reading size and offers private browsing for the next profile. Check services, reload the workspace, review the runtime and open the downloads page there. Save edits before reloading or navigating away.

In-app profiles use Edge WebView2 with separate local folders by account and profile. Browser preferences organize profiles. They do not swap the embedded engine, run a mobile OS, add browser extensions or copy existing sign-ins into the app.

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
