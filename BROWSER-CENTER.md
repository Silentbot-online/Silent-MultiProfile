# Silent MultiProfile 1.1.0 • Browser Center

Use the files from one release commit. Compare SHA-256 with [BROWSER-CENTER-SHA256SUMS.txt](BROWSER-CENTER-SHA256SUMS.txt). Windows packages are **unsigned previews**. If Windows or your organization blocks unsigned apps, keep the protection in place.

| Purpose | File |
| --- | --- |
| Install or update for this Windows user | [Silent-MultiProfile-Setup-1.1.0.exe](portal/downloads/Silent-MultiProfile-Setup-1.1.0.exe) |
| Run from a chosen folder such as D:\Apps | [portal-windows-preview-1.1.0.zip](portal/downloads/portal-windows-preview-1.1.0.zip) |
| Inspect or rebuild the Windows app | [portal-windows-source-1.1.0.zip](portal/downloads/portal-windows-source-1.1.0.zip) |
| Full portal, server, Windows source, schema, tests and built assets | [Silent-MultiProfile-Browser-Center-Source.zip](Silent-MultiProfile-Browser-Center-Source.zip) |
| Node deployment with prebuilt assets | [MultiProfile-1.1.0-Browser-Center-Hostinger.zip](MultiProfile-1.1.0-Browser-Center-Hostinger.zip) |

### Organize saved profiles

Open [Profile management](https://multiprofile.silentbot.online/dashboard/profiles) and save a profile with `#work` in its notes. Filter by a tag using its button or the Tag menu. To update several profiles, check 1–20 active rows, enter the label and choose **Add tag** or **Remove tag**. A tag change is saved in the existing note and follows your signed-in account. If the group includes an unavailable record or a note would exceed its limit, the operation leaves the whole group unchanged.

**Export CSV** saves the checked rows or, if none are checked, all matching rows in the current sort order. The CSV includes names, homepages, device types, platforms, preferred browsers and notes. Keep this file private. Import accepts CSV or JSON in batches of up to 20 and creates new records. Browser storage, credentials and sign-in sessions stay out of the export fields.

### Set up a browser

1. Sign into the portal and choose **Profiles → New profile**. Choose a platform and a compatible browser, then save the profile. On the **Browsers** page you can assign it to a signed-in device. Refresh that device to see the assignment.
2. On Windows, close the old companion. Run the verified setup file and choose **Install** or **Repair or update**. For portable use, extract the portable archive into a new folder on D and launch the executable there. Do not run both copies together.
3. Choose **Download page** to open the publisher's site for Chrome, Edge, Firefox, Brave or Opera. Finish the publisher's installation on this PC. Use **Update help** for an existing installation. After updating or installing, restart that browser if required, then choose **Rescan browsers** to display the verified local versions.
4. Sign in to the companion with your verified account, complete the authenticator step if enabled, then select your profile and browser. Choose **Open browser**. A website assignment never starts software on a remote device.
5. For phones and tablets, use the store or operating system link from **Downloads**. Open the browser on that device and sign in. Safari and Samsung Browser use manual setup. A mobile-sized desktop window only previews layout.

### Deployment and evidence

Only the release branch contains these packages. A green package job records a tested GitHub upload. Check the remote files and health separately after a Hostinger promotion. Follow [DEPLOYMENT.md](portal/DEPLOYMENT.md) to test, promote or roll back the Node application. Keep the existing private environment and database. The root gateway is a separate application.

See [ROADMAP.md](portal/ROADMAP.md), the [Windows guide](portal/windows/README.md) and the [workflow](.github/workflows/verify-portal-windows-setup.yml). Hosted tests exercise real Windows browsers with synthetic data on a local page, a clean installation and a same-version update. The email checks use a private test inbox. They cannot certify a particular user device, external mail delivery or third-party browser auto-updates.

### Results for the December 22 Browser Center packages

The [release checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50979872930) produced [the files at this commit](https://github.com/Silentbot-online/Silent-MultiProfile/tree/ba958615dd3b8cabdf7bbfb12aa466323edd1fa0). All ten jobs passed. The site version stays at 1.1.0. The new installer has SHA-256 `cc98910e7caf7ab4328d0a9bc985aa2d160141868eb6fd6f0fd3679405d87816`.

| Windows browser | Tested executable version | Verified on a hosted Windows runner |
| --- | --- | --- |
| Chrome | 159.0.8154.59 | Installed copy verified and opened |
| Edge | 159.0.4402.55 | Installed copy verified and opened |
| Firefox | 162.0.0.3 | Installed copy verified, closed and reopened |
| Brave | 159.1.101.67 | Publisher download, signature, installation and launch |
| Opera | 142.0.6098.45 | Publisher download, signature, installation and launch |

Each browser opened four local test pages. The checks compared a short-lived cookie and local storage for two synthetic users and two profile IDs, then revisited the first workspace. Only Firefox required closing the process before reopening. Separate windows or folders do not establish a security boundary between people sharing a Windows sign-in.

The Windows installer passed clean install and same-version upgrade from the previous setup, cancellation, shortcut, first launch, repair and uninstall. All 59 portal tests passed. The browser tests used local MySQL, captured mail and Chrome at four viewport sizes. They covered signup, verification, MFA, backup codes, password reset, profile editing and device assignment on desktop and phone layouts.

The [production baseline](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50958032533) checked the prior upload. All 24 checks passed, including API health and exact prior download hashes. The latest rollout kept the same version string. The Hostinger ZIP contains 89 files that match the 134-file project source. Staging completed 23 checks with synthetic accounts, including 20-profile tag edits, cross-account rejection and rejection of a batch that would overflow one note.

Production readiness verified the schema, SMTP connection and downloadable packages. An HTTPS check confirmed the bundle identifier `8f17a5f4590f`, anonymous authorization responses and the installer and ZIP hashes. This does not verify arrival in a real mailbox. See [public release checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/workflows/verify-browser-center-archives.yml) for independent comparisons with the uploaded build.
