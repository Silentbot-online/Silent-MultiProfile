# Silent MultiProfile for Windows

This is a portable Windows companion for the Silent MultiProfile web portal, not the Electron profile manager. It opens the fixed HTTPS portal in your default browser. A manual status check queries only the two public gateway endpoints. It never reads or stores credentials and does not manage browser profiles, sessions, proxies, or automation. Existing cookies remain in the default browser and are not shared with the desktop companion.

## Build and verify

On a supported Windows 10 or 11 machine with .NET Framework 4.8 enabled, run `powershell -NoProfile -File .\build.ps1`. This builds `dist\Silent-MultiProfile-Windows.exe`, runs a self-test (URL restrictions, status classification, and WinForms setup), and prints the SHA-256 and Authenticode status. No third-party dependencies, build secrets, or administrator privileges are required. `--check-live` separately checks the two endpoints over HTTPS; its nonzero exit code means live availability was not verified.

## Distribution gate

This is an unsigned preview and not a production installer. Before a public Windows release, sign the artifact using the organization's approved Authenticode identity, verify the signature and final checksum, and manually test default-browser launching, visual layout, live status, and portal login on clean Windows 10 and 11 test systems. The live web deployment and login are independent; a green gateway check does not prove database schema, sign-in, mail delivery, or profile management work.

## Shared website sign-in
Launching the companion opens the official /login in a Microsoft Edge app window when available, otherwise in the default browser. The companion never prompts for, collects, stores or submits credentials. The website serves login and authentication. Use --status for the existing service status checks. This build is an unsigned preview, not a signed installer.