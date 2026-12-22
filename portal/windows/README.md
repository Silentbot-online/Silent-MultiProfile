# Silent MultiProfile for Windows 1.1.0

This is a WinForms companion for the web portal at [multiprofile.silentbot.online](https://multiprofile.silentbot.online/). It needs Windows with .NET Framework 4.8 and an existing verified portal account. It saves browser data on the PC. Profile records and the current session selection are stored in your portal account.

## Windows setup and portable use

[Download setup](https://multiprofile.silentbot.online/downloads) for the per-user installer. The setup program and companion are unsigned previews. Compare the complete SHA-256 shown on the site with the result of `Get-FileHash -Algorithm SHA256 -LiteralPath .\Silent-MultiProfile-Setup-1.1.0.exe` from the download directory. If the values differ or your security settings prevent installation, stop. Follow setup and open **Silent MultiProfile** from Start. Use Windows Settings → Apps → Installed apps to uninstall. Removing the app leaves browser data on this PC.

To keep the companion on a different drive such as D, use the portable ZIP and follow steps 1 and 2 below. For an installed copy start with step 3. Use a single copy at a time.

1. Obtain the Windows package from [Downloads](https://multiprofile.silentbot.online/downloads) if available, or build the reviewed source locally. The preview executable has no Authenticode publisher signature. Verify its origin and checksum before running it. Do not bypass Windows warnings or organizational security rules.
2. Extract the package to a permanent folder you control, for example `D:\Apps\SilentMultiProfile`. Open `Silent-MultiProfile-Windows.exe` as a normal user. **Create shortcut** adds an optional Desktop link pointing to that copy. Leave the executable in place.
3. Use the portal to register, verify your email, and create a profile. Enter the portal email and password in the companion and select **Sign in**. Browser and desktop sign-ins are separate. If a profile is missing, check the account number, archive state and **Refresh**.
4. The profile list shows your saved profile IDs and names. Pick a profile and check its homepage host and platform preferences. Use **Select here** to pin it to this desktop sign-in. **Clear selection** unpins it. **Refresh** reloads the selection and profiles from the server.
5. The browser picker lists verified installations and versions. When the preferred browser is absent, explicitly choose another installed browser or use **Download page** for Chrome, Edge, Firefox, Brave or Opera. Complete the publisher's setup, then press **Rescan browsers**. Use **Update help** to check an existing version. Safari and Samsung Browser have publisher guidance only. These are local installations. A browser preference alone never installs software.
6. Phone and tablet profiles suggest a narrow or tablet-sized starting window. Choose another size if needed. These are window sizes, not mobile operating systems. Complete the vendor installation and any required setup in the installed browser first. The companion asks Chromium browsers to skip the introductory screen for each new workspace folder. Press **Open browser**. The app rechecks your session and saved profile, then requests a new local browser window. A changed or archived profile requires review. Check the actual browser window for successful startup. Older browser instances and Windows may override size requests. Firefox may require closing earlier windows for this same profile first.
7. **Check for updates** opens the release page. This release keeps version 1.1.0. Compare package hashes to distinguish builds. Sign out and close the app before installing an update or replacing the portable copy. The app has no silent updater.
8. Sign out at the end of a session. A normal close attempts logout, but an interrupted connection or shutdown can leave an active server session. Use **Devices** on the web portal to revoke it. Revocation blocks future authenticated operations in the companion. Separate browser windows and their local data remain on this PC.

## Authenticator and sign-out

Enable two-step verification in the portal's Account section and keep the recovery codes in a safe place. After the portal accepts your password, the companion prompts for a six-digit authenticator code or a single unused recovery code. Choose **Verify and sign in**. If the code is rejected, check the time on your authenticator device and use a fresh code. A successful recovery sign-in consumes that recovery code.

The companion holds the masked password during the two-minute challenge so it can resubmit the sign-in with the code over HTTPS. **Start over** clears the password and code. Expiration clears both fields. Closing the app also ends the local prompt. The app does not write the password or verification code to a settings file or log. A request already sent can finish after the local prompt expires.

When the main window is available, press **Ctrl+Shift+L** or select **Sign out** to hide the account details immediately and request server sign-out. A fresh portal sign-in is required to access profiles again. If the server cannot confirm sign-out, use **Devices** on the web portal to revoke that session. For privacy across all apps including already open browser windows, use the Windows lock screen.

## Device and storage boundaries

The companion uses installed Windows browsers. Window sizing is approximate and never changes hardware, browser identity, networking or the OS. For a real Android emulator, see [Android virtual devices](ANDROID.md). Safari, Samsung Internet and iOS apps cannot be launched as native Windows browsers through this picker.

Discovery looks under Program Files, Program Files (x86) and the current user's LocalAppData. Windows checks the executable's Authenticode signature using cached URL data, publisher and product name. Unsupported locations, linked paths, unverifiable signatures or absent browsers stay out of the picker. No installed software list is sent to the portal.

Each local browser receives a distinct persistent data directory under `%LOCALAPPDATA%\SilentMultiProfile\BrowserData\account-{account-id}\profile-{profile-id}\{browser}`. A selection change does not migrate browser data. Data separation by folder is intended to prevent accidental profile mixing. Anyone with access to the same Windows account may be able to read these folders. Use separate Windows logins for different people. Browser sync and organizational policies can also affect isolation. Keep passwords and private tokens out of profile URLs, which Windows passes to the local browser as an argument.

Authentication uses only the fixed HTTPS portal API. Session and CSRF cookies stay in the companion's memory. The app does not import website cookies, collect third-party credentials or transfer browser sessions. Normal browser storage and credentials that you separately save in the launched browser are subject to its own policies.

## Remove the portable app

Use **Remove shortcut** if available. After restarting the app, choose **Create shortcut** once to detect a matching existing shortcut, then **Remove shortcut**. The companion leaves unrelated shortcuts alone. Close the companion and remove the portable folder you selected. Back up browser data separately. Removing the program does not erase the browser folders or remote profiles.

## Build and test

From this windows folder in PowerShell, on a trusted source checkout with the .NET Framework compiler installed, run the following commands.

```powershell
.\build.ps1
.\setup\build.ps1 -LauncherPath (Resolve-Path '.\dist\Silent-MultiProfile-Windows.exe').Path -OutputDirectory (Join-Path $PWD 'dist')
.\dist\Silent-MultiProfile-Windows.exe --self-test | Out-String
.\dist\Silent-MultiProfile-Windows.exe --list-browsers | Out-String
.\dist\Silent-MultiProfile-Windows.exe --check-live | Out-String
$LASTEXITCODE
```

The build compiles the five .cs files, invokes the offline self-test, and prints the executable SHA-256 and signature status. The compiler may generate a different assembly identifier on rebuild. Verify checksums against the specific artifact distributed. The offline self-test exercises the form, user and profile response parsing, secure cookie handling, fixed API targets, URL and argument validation, directory uniqueness, emulator name parsing and health response classification. It does not call production. Browser discovery returns 0 if an installation passes verification, 3 if none do. The live health check returns 0 only when both API health endpoints answer successfully. Code 1 means readiness could not be confirmed. Unknown arguments return 2.

## Manual isolation exercise

Use a disposable Windows account and two synthetic profiles without existing browser data. Do not use personal profile directories. This exercise needs Node 22 for the optional local page.

1. Run `node SamplePage.mjs --self-test` to verify page serving. Start `node SamplePage.mjs`. The page listens only on the IPv4 loopback interface and stores a random test marker in local storage and a short-lived test cookie.
2. Set both synthetic profile homepages to `http://127.0.0.1:39871/`. Launch A, confirm the page reports a matching cookie and record A's marker. Close that browser. Launch B with the same browser and confirm a different marker.
3. Reopen A within 30 minutes and confirm A's original marker returns and the cookie still matches. Repeat with a second browser. Clear both test markers from each test window, close the browsers, and stop the page server with Ctrl+C.
4. Revoke the desktop session in the web portal. **Refresh** or **Open browser** must require a new sign-in. Verify the missing-browser, archived-profile and disconnected-network states separately.

## Authentication verification scope

The offline tests check challenge handling without an authenticated session, verification submissions including leading zeroes and recovery codes, missing session and CSRF cookies, time-limited masked controls and clearing fields on cancellation. They use synthetic responses and never call the live portal. Verify the signed-in desktop flow separately on a dedicated test account before relying on it. Check that a rejected code allows retry, a valid code unlocks the profile list, a used recovery code is rejected and sign-out removes the session. Check the release evidence for the exact build and browsers tested.
