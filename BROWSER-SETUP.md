# Silent MultiProfile 1.1.0 for Windows

[Download the unsigned preview](https://multiprofile.silentbot.online/downloads) · [Full project](Silent-MultiProfile-Windows-Setup-Source.zip) · [Node deployment ZIP](MultiProfile-1.1.0-Windows-Setup-Hostinger.zip) · [Checksums](WINDOWS-SETUP-SHA256SUMS.txt)

The current portal source is in [portal](portal/). The repository root still contains the separate gateway. Run the portal commands from the portal directory. Keep the existing Hostinger private environment and database in place.

- [Installing and using the Windows companion](portal/ROADMAP.md)
- [Building the installer](portal/windows/setup/README.md)
- [Deployment and code rollback](portal/DEPLOYMENT.md)
- [Release evidence](portal/evidence/WINDOWS-SETUP.md) and [hosted checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50939477640)

The Windows setup installs the app for the signed-in Windows account. The portable ZIP can be extracted to a folder on D. Both packages run the same launcher. Verify installer checksums before running any download. Follow local Windows security policy. A supported browser must be installed separately.

## Previous release

### Silent MultiProfile profile manager and browser update

[Previous profile release](Silent-MultiProfile-Profiles-Source.zip) · [Live downloads](https://multiprofile.silentbot.online/downloads) · [Browser setup](https://multiprofile.silentbot.online/dashboard/browsers)

The profile editor, batch creation and updated launcher were deployed with that release. The [Windows checks](https://github.com/Silentbot-online/Silent-MultiProfile/actions/runs/50931826933) verified cookie and local storage separation in Chrome and Edge. This update retains version 1.1.0 and the homepage, login and database schema. The earlier portal archive and the separate gateway are preserved. Extract the new archive to an empty directory. See README.md, DEPLOYMENT.md and evidence/PROFILE-UPDATE.md inside for build steps and test coverage. The Windows companion is an unsigned preview. Browser installation and Android SDK setup remain local user actions.

SHA-256 of Silent-MultiProfile-Profiles-Source.zip

`6c776e44c3e28605916aae76ccc51c964a88f786426d0a781055e81de266fc96`
