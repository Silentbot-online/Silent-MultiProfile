# Silent MultiProfile 1.1.0 • Browser Center

Use the files from one release commit. Compare SHA-256 with [BROWSER-CENTER-SHA256SUMS.txt](BROWSER-CENTER-SHA256SUMS.txt). Windows packages are **unsigned previews**. If Windows or your organization blocks unsigned apps, keep the protection in place.

| Purpose | File |
| --- | --- |
| Install or update for this Windows user | [Silent-MultiProfile-Setup-1.1.0.exe](portal/downloads/Silent-MultiProfile-Setup-1.1.0.exe) |
| Run from a chosen folder such as D:\Apps | [portal-windows-preview-1.1.0.zip](portal/downloads/portal-windows-preview-1.1.0.zip) |
| Inspect or rebuild the Windows app | [portal-windows-source-1.1.0.zip](portal/downloads/portal-windows-source-1.1.0.zip) |
| Full portal, server, Windows source, schema, tests and built assets | [Silent-MultiProfile-Browser-Center-Source.zip](Silent-MultiProfile-Browser-Center-Source.zip) |
| Node deployment with prebuilt assets | [MultiProfile-1.1.0-Browser-Center-Hostinger.zip](MultiProfile-1.1.0-Browser-Center-Hostinger.zip) |

### Set up a browser

1. Sign into the portal and choose **Profiles → New profile**. Choose a platform and a compatible browser, then save the profile. On the **Browsers** page you can assign it to a signed-in device. Refresh that device to see the assignment.
2. On Windows, close the old companion. Run the verified setup file and choose **Install** or **Repair or update**. For portable use, extract the portable archive into a new folder on D and launch the executable there. Do not run both copies together.
3. Choose **Download page** to open the publisher's site for Chrome, Edge, Firefox, Brave or Opera. Finish the publisher's installation on this PC. Use **Update help** for an existing installation. After updating or installing, restart that browser if required, then choose **Rescan browsers** to display the verified local versions.
4. Sign in to the companion with your verified account, complete the authenticator step if enabled, then select your profile and browser. Choose **Open browser**. A website assignment never starts software on a remote device.
5. For phones and tablets, use the store or operating system link from **Downloads**. Open the browser on that device and sign in. Safari and Samsung Browser use manual setup. A mobile-sized desktop window only previews layout.

### Deployment and evidence

Only the release branch contains these packages. A green package job records a tested GitHub upload. Check the remote files and health separately after a Hostinger promotion. Follow [DEPLOYMENT.md](portal/DEPLOYMENT.md) to test, promote or roll back the Node application. Keep the existing private environment and database. The root gateway is a separate application.

See [ROADMAP.md](portal/ROADMAP.md), the [Windows guide](portal/windows/README.md) and the [workflow](.github/workflows/verify-portal-windows-setup.yml). Hosted tests exercise real Windows browsers with synthetic data on a local page, a clean installation and a same-version update. The email checks use a private test inbox. They cannot certify a particular user device, external mail delivery or third-party browser auto-updates.
