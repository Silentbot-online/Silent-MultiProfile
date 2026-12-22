# Silent MultiProfile Setup for Windows

This folder builds the per-user installer for the 1.1.0 Windows companion. The installer and launcher are unsigned previews. Use a Windows PC with .NET Framework 4.8 and Windows Installer. A separate browser must already be installed to open browser windows. A portal sign-in needs an internet connection and a verified account.

## Install and sign in

1. Download Silent-MultiProfile-Setup-1.1.0.exe from [Downloads](https://multiprofile.silentbot.online/downloads). In PowerShell run the command below from the download folder. Compare the full SHA-256 with the published value. Stop if the hashes differ or your Windows security policy blocks installation.
2. Close any running copy. Open Setup as your normal user and review the destination. Select **Install** or **Cancel**. Setup uses Windows Installer and adds a **Silent MultiProfile** link to your Start menu. No separate download or administrator access is requested.
3. Select **Open app** or choose **Done** to open it later from Start. Use your verified email and password. If enabled, enter an authenticator code or one unused backup code.
4. Choose an existing profile or create a new one in the web portal. Refresh the companion, choose a supported locally installed browser, and select **Open browser**. If a browser is missing, install it from its publisher, finish its setup and rescan.

~~~powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\Silent-MultiProfile-Setup-1.1.0.exe
~~~

The default location is %LOCALAPPDATA%\Programs\Silent MultiProfile. For a portable installation on another drive, extract the separate preview ZIP to your own folder, for example D:\Apps\SilentMultiProfile. Do not extract the portable ZIP into the managed installation directory.

## Repair and removal

Close the companion. Reopen a verified copy of Setup and select **Repair or update** to reinstall the same Windows product. Setup checks the existing launcher against its installation record. If it finds an unrelated installation, changed executable or redirected location, it stops. Review the destination before taking further action. A missing Windows Installer source may require running the original verified Setup again.

To remove the installed program, close it and use Windows **Settings → Apps → Installed apps → Silent MultiProfile → Uninstall**. Windows Installer removes its own executable, installation record and Start menu shortcut. Keep backups of local browser data. Browser workspaces, any manually created shortcuts, portable copies, and records in the web portal are managed separately.

## Build from source

From the repository root run the following commands in PowerShell with the 64-bit .NET Framework compiler and standard Windows Installer tools available. The first command uses the exact checked preview ZIP in the repository. The alternative commands compile the launcher from reviewed source and package that local build. In the standalone Windows source archive, start in the extracted folder and omit the windows path component.

~~~powershell
.\windows\setup\build.ps1 -OutputDirectory .\dist\setup

# Alternative build from the Windows sources
.\windows\build.ps1
.\windows\setup\build.ps1 -LauncherPath .\windows\dist\Silent-MultiProfile-Windows.exe -OutputDirectory .\dist\setup
~~~

Setup embeds a compressed MSI with a per-user installation scope. The build checks the launcher identity, round-trips the cabinet, and runs the setup executable with --self-test to check its embedded package. The output SHA-256 changes when rebuilt because each MSI has a fresh package identifier. Publish the final reviewed binary and its own digest together. A matching checksum alone does not authenticate the publisher.

The ci-install.ps1 integration test is intended only for a clean GitHub-hosted Windows runner. Pass -Installer with the exact packaged EXE. It exercises the Cancel, Install, Open app, Repair and Done controls, checks the installed file and shortcut, runs the launcher's offline checks and verifies removal while preserving an unrelated test file. No live account is required. Check the completed job results for actual coverage.

## Release roadmap

- For each package, verify the embedded payload and execute the install, repair and uninstall test on a disposable Windows image.
- Before wider distribution, test accessibility, high DPI, restricted accounts and an upgrade from a prior installer. Verify portal sign-in and sign-out with an authorized test account.
- When a publisher certificate is available, sign the launcher before packaging, sign and timestamp the final installer, then publish the new checksums and verification evidence. Require a separate migration plan for a future version change.
