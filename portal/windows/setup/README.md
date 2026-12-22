# Silent MultiProfile Setup for Windows x64

Setup installs the unsigned 1.1.0 desktop preview for the current Windows user. It needs Windows x64 with .NET Framework 4.8 and Windows Installer. **Microsoft Edge WebView2 Evergreen Runtime** is required to display the portal and profile pages. The installer includes the application's SDK components. It does not install the runtime, full browsers or WinGet.

## Verify and install

1. Obtain `Silent-MultiProfile-Setup-1.1.0.exe` and the SHA-256 for the same build from a trusted release. In the download folder run the command below. Stop if the full digest differs, the source is uncertain or your Windows policy blocks unsigned software. A checksum by itself cannot verify the publisher.
2. Close all copies of the app. Run Setup under your own Windows account. Keep the default, choose **Browse...** or type a parent folder. Check the displayed destination, then choose **Install** or **Cancel**.
3. Choose **Open app** to start now or **Done** to finish. You can reopen **Silent MultiProfile** from Start. Sign in under **Workspace**. Follow the [desktop guide](../README.md) to open a saved profile, manage local software or inspect SDK license notices.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\Silent-MultiProfile-Setup-1.1.0.exe
```

Setup defaults to `%LOCALAPPDATA%\Programs\Silent MultiProfile`. To use drive D, select a private folder you can write to, such as `D:\Apps`. Setup creates `D:\Apps\Silent MultiProfile`. The destination must be new and on a fixed local drive. Avoid shared, redirected or linked folders. **Use default** resets the selection. Browser profiles and settings stay in your Windows account’s local application data folder.

## Upgrade or repair

Close the current profile, sign out and exit the app. Verify the new setup package even if both builds say 1.1.0. Open Setup and choose **Repair or update**. Reopen from Start. Confirm that **Workspace** and **Browser setup** appear.

Updates and repairs keep the original installation location. To change drives, uninstall the managed copy through Windows Settings and install again. Leave any unrelated files in place and choose a fresh destination.

**Play** opens in the app by default. Choose **Selected browser** above the profile list to request the installed Windows browser. Chrome, Edge, Firefox, Brave and Opera open in separate windows. **Setup → Open in app** uses Microsoft Edge WebView2. Each choice keeps its data separately on the PC. The launcher reuses existing folders for the same account, profile and browser. Close separate windows yourself before signing out.

## Troubleshooting

| Symptom | Next action |
| --- | --- |
| Workspace could not start | Choose **Runtime setup**, select **WebView2** and check its installed version. Install or update it if available. Restart the app. If necessary use Microsoft's [Evergreen Runtime installer](https://developer.microsoft.com/microsoft-edge/webview2/). |
| Verified desktop components could not load | Check that the current user's local application data directory is writable on a fixed drive. Redirected paths and linked folders can fail validation. Repair from a verified installer. If the problem persists, ask your administrator to inspect the SDK cache. Do not substitute DLLs from another program. |
| WinGet unavailable or package unavailable | Check Microsoft App Installer, publisher support and organizational policy. Only the WebView2 runtime powers the embedded pages. A complete Chrome, Firefox or Edge installation cannot replace it. |
| Portal offline or sign-in unavailable | Use **Settings → Check services**, confirm network access and try **Reload workspace**. If necessary sign in to the portal from another device and revoke the affected session under **Devices**. |
| Setup cannot confirm ownership or reports a conflicting shortcut | Check **Installed apps**, the existing destination and the Start menu shortcut. Close running copies and use the original verified installer for repair if Windows requests it. Preserve unrelated files. |
| Windows requests a restart | Save your work and restart before opening the app or trying another installation. |

## Uninstall

Close the app and choose **Settings → Apps → Installed apps → Silent MultiProfile → Uninstall** in Windows. Windows Installer removes its executable, installation record and Start menu shortcut. Portal records, portable copies, SDK cache, local profile folders, downloaded files and separately installed browsers remain. See [Storage and privacy](../README.md#storage-and-privacy) before deciding what to retain.

## Build the installer

Start in the Windows source folder containing `DesktopShell.cs` and the `setup` subfolder. Use PowerShell on Windows x64 with the .NET Framework compiler, Windows Installer automation, `makecab.exe` and `expand.exe`. Use the [offline SDK build command](../README.md#build-from-the-windows-source-folder) instead of the first command when needed.

```powershell
.\build.ps1
$launcher = (Resolve-Path -LiteralPath '.\dist\Silent-MultiProfile-Windows.exe').Path
.\setup\build.ps1 -LauncherPath $launcher -OutputDirectory (Join-Path $PWD 'dist')
Get-FileHash -Algorithm SHA256 -LiteralPath .\dist\Silent-MultiProfile-Setup-1.1.0.exe
```

The build checks the launcher identity, verifies the compressed payload, embeds a per-user MSI and runs the setup executable's package integrity check. Each rebuilt MSI has a new package identifier. Distribute the exact tested files with their own checksums.

Use `setup\ci-install.ps1` only on a clean GitHub-hosted Windows runner. It exercises cancellation, installation, first launch, repair and uninstall while checking that an unrelated file survives. The clean test also checks a custom parent path containing spaces, the shortcut and registry location, repair and uninstall. The optional `-PreviousInstaller` path exercises the pinned earlier build. Use `-ExpectedLauncherHash` to compare the installed executable with the reviewed launcher payload. These checks are separate from portal sign-in, runtime navigation and native browser installation tests.
