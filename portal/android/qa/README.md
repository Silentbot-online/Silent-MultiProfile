# Android profile isolation acceptance (CI only)

The previous compile/manifest tests prove stable slot identity and distinct processes, not runtime browser-state isolation. This harness runs the actual native launcher, HTTPS-link interception, profile selection dialog, and unmodified WebView initialization/lifecycle. It builds a **test-only package** online.silentbot.multiprofile.qa from the candidate source in a temporary runner directory, changing the portal HOST to 127.0.0.1 and the strict QA-only authority to exact loopback hosts on port 8443, using a temporary certificate authority in the QA manifest. All HTTPS requests use normal certificate/hostname validation. The temporary CA signs a SAN-matched fixture leaf; it is not installed into the emulator or production app. The production APK, historical b64, owner signing key, server account, portal, and release numbers are untouched.

## CI runner contract

- Fresh, disposable Android emulator (API 28+; use API 35 or 36 for standard QA), Linux runner with hardware acceleration and no real device attached.
- SDK platform android-36.1, build-tools 36.0.0, platform-tools, current emulator, Android System WebView available. Set ANDROID_HOME and use JDK 17+, Python 3.10+, OpenSSL. The primary build job may already install these.
- Start a stock emulator, wait until boot is complete and unlock it. Run:

    python3 android/qa/profile_emulator_qa.py

From an extracted archive with the app in its root, run this from that root. For a repository carrying an archive, extract the exact candidate first. A build-only check is available with --build-only; this is not an isolation result. No physical Android device is accepted. The script fails if the QA package is already installed or port 8443 is already reverse-forwarded; it never replaces an existing mapping or account.

## Deterministic workflow

The fixture listens on a random local host port, reachable from the ephemeral emulator over adb reverse TCP 8443. The portal fixture is https://127.0.0.1:8443/login; its user-gesture link goes to https://localhost:8443/probe. The test checks the precise activity selection labels and fixture network report, not screenshots or static assertions alone. Write a distinct synthetic cookie and localStorage marker in slots 1–4, requiring both to be absent before initial write. Use the native Close control, force-stop to terminate all target processes, and reopen in order 4, 2, 1, 3. Check pre-load cookie and storage markers plus the browser's transmitted cookie header for each slot, and require the corresponding actual process to be running. All activity launches use the app launcher and actual chooser. Android's standard TLS, HTTPS, URL boundary, external preview restrictions, and sign-in surface logic remain in place. No credentials, business data, production requests, network proxies or TLS bypass.

Pass means all eight fixture stages finish with expected distinct markers and named process, and install/cleanup succeed. It does not establish cloud-account association, arbitrary WebView compatibility, browser automation, cache semantics, or signed release readiness. Do not publish the QA APK, CA or key. If an emulator blocks reverse port 8443 or its WebView does not expose the link to UIAutomator, the run is BLOCKED; fix the fixture/runner and rerun, never bypass TLS or infer PASS.

## Status

Harness generated at review 10103; Python syntax check passed. No emulator is connected to the Windows host. Runtime test has not run yet; CI execution and review remain necessary.

## In-place upgrade and recovery gate

Supply a separately verified untouched 10102 Android source directory (exact previously released source, not the modified 10103 candidate):

    python3 android/qa/profile_emulator_qa.py --baseline /path/to/exact-10102/android

The script enforces baseline versionCode 10102 and candidate versionCode 10103. It builds both under the same disposable test package, using the same ephemeral CI signing key and QA-only CA. It installs 10102, records synthetic portal cookie/localStorage and old shared preview cookie/localStorage markers, closes the preview, force-stops, and performs adb install -r of 10103 without clearing app data. It checks that portal fixture cookie/localStorage persists, then requires all four previously unused local profile slots to see neither old shared-preview marker. It verifies each new slot persists separate markers after restarts. This does NOT prove live portal sign-in continuity (the only account-like evidence is synthetic cookie/localStorage), old data deletion, or production key compatibility. The old shared directory is deliberately not opened or deleted by 10103.

Production gate: the owner's signing fingerprint must match the independently verified 10102 signing certificate, and 10103 must be validated on a supported device. For already upgraded devices, rollback to 10102 is not a normal install because versionCode decreases; prepare a reviewed forward-fix with a higher versionCode and the same production signer, preserving application data. Never instruct owners to uninstall, clear data, downgrade via ADB or bypass platform update checks.

The baseline optional test has passed Python syntax inspection only, not emulator execution. The default workflow fragment tests clean installation; add --baseline with the exact extracted source to run the upgrade gate.

CI run 51226005769 booted Android 15 and built the QA APK, but Android denied the privileged adb reverse TCP port 443. The harness now uses exact nonprivileged TCP 8443 for both synthetic HTTPS origins only. The production Navigation source, TLS validation and signer are unchanged; runtime remains pending a rerun.

CI run 51227274046 verified the synthetic portal HTTPS report, but native UIAutomator did not expose the fixture link in 35 seconds. The fixture now renders one prominent full-WebView link with an explicit accessible name and DOM focus report. Native input uses a strict visible-label match; if unavailable, only a verified fixture focus report and actual foreground QA MainActivity permit a real tap in the unique WebView or Android Enter key input. Each slot entry refreshes the synthetic portal and validates its report. The native slot chooser and controlled HTTPS browser report still determine acceptance. Diagnostic UI labels are allowlisted/redacted; no raw screenshot or account data is captured. Source-only matcher, bounds/redaction, keyboard fallback and foreground guard passed; runtime remains pending CI retry.

## Review 10104 native workspace acceptance

The 10104 test-only APK preserves the 10102 synthetic upgrade and four isolated controlled Close/restart checks from the successful 10103 suite. It additionally configures slot 1 via native UI, renames it QA-Slot-1, saves a controlled loopback TLS homepage, restarts the process and verifies its saved name/homepage. The native Open control must launch the same slot process with its existing slot1 cookie/localStorage. Native Go then loads a second controlled HTTPS path; Back and Forward must update the visible address; Close returns to the portal. The fixture does not publish the QA APK; the real app still permits only its original strict HTTPS authority policy. This new suite has source-only syntax validation, not a new emulator pass until CI completes.

## Review 10105 optional profile-save notifications
The disposable Android 15 emulator harness retains all earlier profile isolation/workspace checks, exercises actual native user permission denial and subsequent allow, verifies a real notification record after a profile save, then disables it and verifies cancellation/no post after opt-out. No permission grant is injected, no production data or real app signing keys are used. OS settings revocation and pre-13 channel UI remain separate device QA gates. Source-only changes until CI runs.

## Review 10106 five-task capability acceptance
The disposable Android emulator verifies five independent normal Close/restart storage partitions, upgrades synthetic 10102, and tests five task records retained after native Profiles switches, then restores slot 1 in the same process, verifies its fixture cookie/localStorage and closes it. Physical memory pressure may evict tasks; no perpetual background guarantee. No added browser engines, proxy override, signing or live deployment.
