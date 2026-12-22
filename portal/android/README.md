# Silent MultiProfile for Android 1.1.0

**Android preview.** The Android package is `online.silentbot.multiprofile`. The dashboard build keeps version name 1.1.0 and uses version code 10101, up from 10100. It targets API 36 with a minimum of API 28 (Android 9). A current Android System WebView and an Internet connection are required. The APK requests only the Internet permission.

## Local build

Run `./build.ps1` in this folder using PowerShell on Windows. The defaults use the Android SDK in `D:\Android\Sdk`, platform `android-36.1`, build tools `36.0.0`, and the JBR in `C:\Program Files\Android\Android Studio\jbr`. Override the locations with `-Sdk` and `-Jdk`. Keep `../public/icon-192.png` alongside this project.

The script tests the URL boundaries, menu destinations and stale confirmations, compiles the resources and app, converts Java bytecode to DEX, aligns the APK, checks package metadata and prints SHA-256. Each run creates a separate directory under `build/`. No signing key is read or generated. An unsigned APK cannot be installed as a release.

## Navigation

The exported launcher always loads [Sign in](https://multiprofile.silentbot.online/login). Login, verification, the dashboard and logout are handled by the existing HTTPS portal. The Android app does not store a separate password. Website cookies and local storage can persist on the device. Sign out before sharing the device.

### Dashboard menu

After signing in, tap **Menu** beside **Reload**. The header identifies the current section. Choose **Overview**, **Profiles**, **Devices**, **Connection check**, **Browsers**, **Account**, **Activity** or **Settings**. Administrators can open **Administration** from the portal's role-based navigation.

Choosing the current section closes the menu without reloading. For another destination, tap **Stay here** to keep your draft or **Open** to continue. The app always asks because it cannot inspect unsaved fields. Save edits before using **Back** or **Reload**. The app discards a pending menu choice if its source page changes. The menu stays hidden during sign-in, on public pages, in external previews and on loading errors.

### External previews

Tap a profile homepage directly to preview an external HTTPS site. The preview has its own process and WebView data directory separate from the portal. **All external previews share the same preview storage on this device.** Closing a preview returns to the workspace and does not erase that storage. This feature does not emulate a device or launch the selected desktop browser.

The app blocks cleartext traffic, credentials in URLs, unverified TLS connections, non-standard ports, file and content URLs, new windows, external downloads and permission requests. On Android 10 or newer you can confirm an APK update from the official portal to save it in Downloads. Installation is a separate user action. There is no native JavaScript bridge. Automatic external redirects are blocked in the workspace. Save a profile first, then tap its homepage directly. Use Back to navigate the current view, Close to leave a preview, and Reload to retry a page.

## Published package

Decode `release.apk.b64` as Base64 to obtain the signed APK. Check SHA256SUMS before installing. The SHA-256 fingerprint of the Android signing certificate is `a6a2ed279e6e2d58902dd58d8f50f14f4997623fd812e4a865f619176813eb15`. The private key is stored outside the repository.

## Release checks

1. Keep the publisher's Android signing key outside the repository. Use the same owner-controlled certificate for subsequent APK updates and a higher version code for new builds.
2. Sign the aligned artifact using the Android SDK release process. Run `apksigner verify --verbose --print-certs` on the signed output and compare its signing certificate fingerprint to the independently approved fingerprint. Hash the signed output separately.
3. Test clean installation, upgrade from code 10100, login, MFA, reset, sign-out, dashboard access, Back, preview boundaries, display insets, rotation, network failures and recovery on supported Android devices or emulators. In Profiles, start a draft and open Menu. Select Devices and choose Stay here. Confirm that the draft remains intact. Repeat with Open and check the destination, then open Connection check. Verify that signing out hides Menu.
4. Enable a public download only after verifying the final signed bytes and the app's behavior. The Android workflow runs the signed package on an emulator. A device test is still recommended.

[Android signing documentation](https://developer.android.com/studio/publish/app-signing) · [APK verification](https://developer.android.com/tools/apksigner)
