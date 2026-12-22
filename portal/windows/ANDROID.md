# Android virtual devices on Windows

The Android picker starts an existing Android Virtual Device (AVD) on this PC. It never installs an SDK, accepts licenses, creates a virtual device, transfers cookies or submits credentials. The virtual device has its own local apps and storage. Choosing a portal profile does not change an AVD's hardware or partition its data.

1. Install [Android Studio](https://developer.android.com/studio). Use the SDK Manager to install Android Emulator and a supported Android system image. Check the host virtualization requirements in [Google's setup guide](https://developer.android.com/studio/run/emulator).
2. On the Android Studio welcome screen choose **More Actions → Virtual Device Manager**. [Create a virtual device](https://developer.android.com/studio/run/managing-avds). For Play Store access, choose a compatible device and image. Use a distinct AVD for each Android storage area you need to keep independent.
3. In the Windows companion, open Android virtual devices and refresh the list. Select a device and confirm its name before starting. Wait for the Android home screen. A start request alone cannot confirm a successful boot.
4. Open the browser inside Android, install another from its official store if needed, and sign in at [Silent MultiProfile](https://multiprofile.silentbot.online/login). Select or assign a profile in **Devices**. The browser inside Android is a separate signed-in session. Sign out of it when finished. Close the emulator window to stop the AVD.

## Discovery and compatibility

The picker checks `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `D:\Android\Sdk` and the local Windows user's Android SDK directory. Only local fixed-drive paths with no linked directories and a Windows-verifiable Google LLC signature qualify. If an SDK distribution lacks that signature, use Android Studio Device Manager. Do not disable Windows security checks. Refresh after installing components. Restart the launcher after changing SDK environment variables.

The picker uses the standalone SDK commands `emulator.exe -list-avds` and `emulator.exe -avd NAME`. [Google's command reference](https://developer.android.com/studio/run/emulator-commandline) marks the standalone tool deprecated. Use Android Studio Device Manager if those commands are unavailable. The picker accepts simple AVD identifiers up to 128 characters containing ASCII letters, digits, underscores, dots and hyphens, with a letter, digit or underscore first. It checks the list again before launch. It never sends local AVD names to the portal.

## Verification scope

The offline self-test checks parsing, deduplication and invalid-name rejection. It does not boot Android. The build machine did not have an installed Emulator package or configured AVD. Emulator launch, Android browser availability, storage separation and Android sign-in need verification on a machine with a supported SDK.
