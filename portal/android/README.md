# Silent MultiProfile for Android 1.1.0

**Unsigned Android review candidate.** The Android package is `online.silentbot.multiprofile`. This build keeps version name 1.1.0 and uses version code 10106, up from review 10105 and published 10102. It targets API 36 with a minimum of API 28 (Android 9). A current Android System WebView and an Internet connection are required. The APK requests Internet and opt-in Android notification permissions. No camera, microphone, location, contacts or broad storage access.

## Local build

Run `./build.ps1` in this folder using PowerShell on Windows. The defaults use the Android SDK in `D:\Android\Sdk`, platform `android-36.1`, build tools `36.0.0`, and the JBR in `C:\Program Files\Android\Android Studio\jbr`. Override the locations with `-Sdk` and `-Jdk`. Keep `../public/icon-192.png` alongside this project.

The script tests URL boundaries, menu destinations, stale confirmations and metadata import rules. It then compiles the resources and app, converts Java bytecode to DEX, aligns the APK, checks package metadata and prints SHA-256. Each run creates a separate directory under `build/`. No signing key is read or generated. An unsigned APK cannot be installed as a release.

## Navigation

The exported launcher always loads [Sign in](https://multiprofile.silentbot.online/login). Login, verification, the dashboard and logout are handled by the existing HTTPS portal. The Android app does not store a separate password. Website cookies and local storage can persist on the device. Sign out before sharing the device.

### Dashboard menu

After signing in, tap **Menu** beside **Reload**. The header identifies the current section. Choose **Overview**, **Profiles**, **Devices**, **Connection check**, **Browsers**, **Team**, **Account**, **Activity** or **Settings**. The portal checks team permissions. Administrators can open **Administration** from the portal's role-based navigation.

Choosing the current section closes the menu without reloading. For another destination, tap **Stay here** to keep your draft or **Open** to continue. The app always asks because it cannot inspect unsaved fields. Save edits before using **Back** or **Reload**. The app discards a pending menu choice if its source page changes. The menu stays hidden during sign-in, on public pages, in external previews and on loading errors.

### Import a local profile file

1. In **Profiles** or **Overview**, open the bulk profile import and select **Browse files**. Use a file containing profile metadata only. Exclude credentials, session cookies and private tokens.
2. Confirm **Choose file** in the Android prompt. In the system document picker, select one local XLSX, CSV or JSON file of at most 2,000,000 bytes. Use **Cancel** or Back to return without selecting a file.
3. Review the portal's validation results and selected rows before saving. The portal has its own checks on supported fields, workbook contents and batch size.

The app requires the official HTTPS workspace and the original page to remain open. Reloading, leaving that page or closing the app cancels any pending selection. Android file access is limited to a system picker document with a readable temporary grant. No storage permission or persistent grant is requested. File name, MIME type and size are checked before the file is returned to WebView. If a provider cannot report a file size, save a copy in Downloads and try again. External previews and other portal sections cannot request this picker.

### External previews

Tap a saved profile homepage, then explicitly choose one of five persistent device-only local browsing slots. Each slot runs in a distinct non-exported Android process with a distinct WebView data/cache directory suffix, configured before any WebView operation. Cookies and local storage are separated by the Android WebView platform; no shared fallback is used. Close returns to the portal; select the same slot to reuse its data. Local slot selection is not linked to a server profile ID or portal account, and is not synced across devices. Treat each local slot as belonging to a single person on that Android user; use separate Android users for shared devices. Existing shared preview data is not migrated or deleted. This feature does not emulate devices or launch another browser. Runtime cookie/cache/localStorage isolation and persistence must be tested on a real device before release.

The app blocks cleartext traffic, credentials in URLs, unverified TLS connections, non-standard ports, file and content URLs, new windows, external downloads and permission requests. On Android 10 or newer you can confirm an APK update from the official portal to save it in Downloads. Installation is a separate user action. There is no native JavaScript bridge. Automatic external redirects are blocked in the workspace. Save a profile first, then tap its homepage directly. Use Back to navigate the current view, Close to leave a preview, and Reload to retry a page.

## Previous published package (unchanged)

The bundled historical `release.apk.b64` is the prior published versionCode 10102 signed APK, not this candidate. Decode it as Base64 only when verifying the previous release. Check SHA256SUMS before installing. The SHA-256 fingerprint of the Android signing certificate is `a6a2ed279e6e2d58902dd58d8f50f14f4997623fd812e4a865f619176813eb15`. The private key is stored outside the repository.

## Release checks

1. Keep the publisher's Android signing key outside the repository. Use the same owner-controlled certificate for subsequent APK updates and a higher version code for new builds.
2. Sign the aligned artifact using the Android SDK release process. Run `apksigner verify --verbose --print-certs` on the signed output and compare its signing certificate fingerprint to the independently approved fingerprint. Hash the signed output separately.
3. Test clean installation, upgrade from code 10101, login, MFA, reset, sign-out, dashboard access, Back, preview boundaries, display insets, rotation, network failures and recovery on supported Android devices or emulators. In Profiles, start a draft and open Menu. Select Devices and choose Stay here. Confirm that the draft remains intact. Repeat with Open and check the destination, then open Connection check and Team. Verify that signing out hides Menu.
4. On a test account, cancel the native prompt and the document picker separately. Select one valid file of each supported format, inspect the import preview and cancel before saving. Check oversized, mislabeled and unavailable documents. Ensure previews cannot open the picker and stale results cannot cross a reload.
5. Enable a public download only after verifying the final signed bytes and the app's behavior. The Android workflow runs the signed package on an emulator. A device test is still recommended.

[Android signing documentation](https://developer.android.com/studio/publish/app-signing) · [APK verification](https://developer.android.com/tools/apksigner)

### Local profile acceptance (release gate)
Use an authorized controlled HTTPS test page on a supported Android device. Launch the same URL in local profile 1, set a test cookie and localStorage marker, close it, and launch profile 2: neither marker should appear. Repeat with distinct markers in profiles 2-5, reopen each and verify persistence after process restart. Check native slot title, TLS/URL guards, portal login remains separate, cancellation leaves the portal unchanged, and old shared preview data remains inaccessible. No signed 10106 APK or device evidence is included. Platform reference: https://developer.android.com/reference/android/webkit/WebView#setDataDirectorySuffix(java.lang.String)

## Native local browser workspace

- The portal still opens its existing sign-in page. The Local browser profiles button offers an independent device-only first-run setup; it does not authenticate, sync, or impersonate any cloud account.
- Configure each of five fixed profiles with a display name and optional HTTPS homepage. Save stores only those two metadata values in Android's private app preferences. A homepage must be an external HTTPS URL without embedded credentials, nonstandard ports, query or fragment. Editing preserves the same slot and existing browser storage.
- The workspace displays the actual available Android System WebView version, configured/not-configured status, Configure and Open. Open is available for a valid saved homepage or an empty browser address field. Explicit Open launches its persistent isolated local browser process. Portal profile links continue to offer five separate slot choices, and their dynamic links are not saved automatically.
- In the native browser view, use Back, Forward, the HTTPS address field and Go; history actions are actual WebView navigation. Close flushes cookies before returning to the portal. No emulator, fabricated device mode, remote control, bulk automation or external-browser impersonation is available.
- Local metadata and browser slots are device-only, not account-associated or cloud-synced. A meta edit does not reset cookies. Use separate Android user accounts for different people. No delete/reset control is included because intentional browser-data deletion is a separate destructive workflow.
- 10106 local unsigned JDK/D8/aapt2/zipalign build and policy/unit checks passed; native UI and persistence regression require the exact 10106 emulator QA before signing. No owner signature or live publication has been performed.
## Profile save notifications (10105 review)
The native local browser workspace offers optional notifications after a successful local profile settings save. Android 13+ requests notification permission only when the user selects Enable profile save notifications. Deny, disable, or revoke OS permission to stop notices. Android 9-12 uses a low-priority notification channel. The generic notification contains no profile name, URL, account, cookie, or browsing data, is local-only, and hidden on lock screens. No WebView page can grant this permission. The feature and 10105 remain review-only until exact runtime QA and signing gates pass.

## Five local browser tasks (10106 review)
Five fixed isolated WebView processes/tasks preserve existing slots 1-4 and add slot 5. Open launches a configured page or an empty address field without a network request. Profiles returns to the existing portal task without closing the browser. Open the same slot to resume its current view, use Close for a synchronous cookie flush and task removal; Android may reclaim paused processes, so task retention is not a guarantee of permanent background execution. Existing cookie/localStorage persistence is distinct from history durability. Runtime is genuine installed Android System WebView, not Chrome/Firefox, no proxy override or device identity changes. Review candidate only; 10106 independent five-slot and retained task QA remain required.
