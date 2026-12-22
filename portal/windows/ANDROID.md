# Android virtual devices on Windows

The Android picker starts an existing Android Virtual Device (AVD) on this PC. It never installs an SDK, accepts licenses, creates a virtual device, transfers cookies or submits credentials. The virtual device has its own local apps and storage. Choosing a portal profile does not change an AVD's hardware or partition its data.

1. Install [Android Studio](https://developer.android.com/studio). Use the SDK Manager to install Android Emulator and a supported Android system image. Check the host virtualization requirements in [Google's setup guide](https://developer.android.com/studio/run/emulator).
2. On the Android Studio welcome screen choose **More Actions → Virtual Device Manager**. [Create a virtual device](https://developer.android.com/studio/run/managing-avds). For Play Store access, choose a compatible device and image. Use a distinct AVD for each Android storage area you need to keep independent.
3. In the Windows companion, choose **Android devices**, then **Refresh devices**. Select an existing AVD. Where available, the panel shows the Android API level, configured pixel dimensions and memory. The emulator may apply different settings at runtime.
4. Choose **Start selected device**, confirm the name and wait for the Android home screen. While the panel stays open, it watches only the launcher it started. The panel reports if that process exits. A successful launch does not establish that Android booted, and an exit can mean that the launcher handed control to another process. Close the panel to return to the workspace without stopping the virtual device.
5. Open the browser inside Android, install another from its official store if needed, and sign in at [Silent MultiProfile](https://multiprofile.silentbot.online/login). Select or assign a profile in **Devices**. The browser inside Android is a separate signed-in session. Sign out of it when finished. Close the emulator window to stop the AVD.

## Discovery and compatibility

The picker checks `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `D:\Android\Sdk` and the local Windows user's Android SDK directory. Only local fixed-drive paths with no linked directories and a Windows-verifiable Google LLC signature qualify. If an SDK distribution lacks that signature, use Android Studio Device Manager. Do not disable Windows security checks. Refresh after installing components. Restart the launcher after changing SDK environment variables.

The picker uses the standalone SDK commands `emulator.exe -list-avds` and `emulator.exe -avd NAME`. [Google's command reference](https://developer.android.com/studio/run/emulator-commandline) marks the standalone tool deprecated. Use Android Studio Device Manager if those commands are unavailable. The picker accepts simple AVD identifiers up to 128 characters containing ASCII letters, digits, underscores, dots and hyphens, with a letter, digit or underscore first. It checks the list again before launch. It never sends local AVD names to the portal.

## Local metadata

The picker looks for a local AVD directory under `ANDROID_AVD_HOME`, otherwise the `avd` directory under `ANDROID_EMULATOR_HOME`, `ANDROID_USER_HOME` or the current user's default `.android` folder. It reads only a matching descriptor and configuration on a fixed drive. It does not follow relocated device paths or links. Files over 64 KiB and unexpected values are ignored. The panel shows numeric settings only and never posts these details to the portal. If a device has no readable details, verify its configuration in Android Studio. Missing metadata does not authorize or prevent a launch.

If device discovery times out, finish any active SDK update and refresh. If a launch exits with an error, check for an already running instance and confirm that the system image and hardware acceleration are available in Android Studio.

## Verification scope

The offline self-test checks device names, deduplication, metadata parsing, duplicate fields, size limits and invalid values. It does not boot Android. Emulator launch, Android browser availability, storage separation and Android sign-in need verification on a machine with a supported SDK.
