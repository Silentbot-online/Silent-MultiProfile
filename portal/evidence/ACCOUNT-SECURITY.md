# Account security release · 22 December 2026

Silent MultiProfile 1.1.0 at https://multiprofile.silentbot.online

This record covers the account security update. The earlier files in this directory describe earlier builds. The public version, landing page and initial sign-in design remain unchanged.

## What changed

- Optional authenticator setup uses the account password, a manual time-based secret, eight one-time recovery codes and a current six-digit code. Keep the recovery codes offline. Activation ends existing sessions. Wait for the next code before signing in again.
- Protected accounts can sign in using the password and either a new authenticator code or one unused recovery code. An email password reset also requires a backup code and turns off the authenticator. Enroll again after recovery.
- Account activity shows the signed-in user's events, with filters and a CSV download for the current page. The Windows preview can answer second-factor prompts. Ctrl+Shift+L initiates sign-out of the companion. It does not close external browsers or lock Windows.
- The startup check provisions one InnoDB table, smp_portal_mfa_v1, if missing. The migration is in database/migrations/002-portal-mfa.sql. No production restore, account enrollment, password change or test-user creation was performed for this update.

## Verification

| Check | Observation |
| --- | --- |
| Local clean install | npm ci from the lockfile and locally cached packages, using Node 22.24.0 on Windows |
| Local build | Dependency loading, TypeScript, Vite, 45 module syntax checks, 46 of 46 tests and view checks passed |
| Windows preview | Compiled and passed offline tests. The executable extracted from the distributed ZIP also returned 0 from its self-test. Authenticode status was NotSigned. |
| Staging | Isolated MySQL and test mail capture. The runner exited 0 on the same ZIP used for production. It covered registration, verification, device assignments, cross-account denial, profile CRUD, batch rollback, expiry, session revocation and password recovery. |
| Staging security | Enrollment expiry, session binding, failed-attempt cooldown, replay rejection, one-time recovery codes, password change, authorized disable, recovery and activity history passed. Existing second-factor flags without this portal's enrollment remained protected. |
| Production | Hostinger completed the Node deployment. Schema, SMTP connection and package checks passed. The read-only HTTPS check verified the home, login and account shell, the served JavaScript hash, liveness, readiness, anonymous access denial on /api/me and both Windows download hashes. |

No interactive sign-in was performed in the new production build. The production mail check verified the SMTP connection only. Mail delivery to a real inbox, GUI automation, signing, browser-specific compatibility and hosted GitHub Actions were not verified in this run.

## Artifact identity

| Artifact | SHA-256 |
| --- | --- |
| MultiProfile-1.1.0-Account-Security-Hostinger.zip | `f1d2d198cc0a2a824fd03e68c8c9d58cf7a04f0b85ddc2a6c522cbc58afb7ab7` |
| portal-windows-preview-1.1.0.zip | `73f7e8b21fa0d0df3e411f139fd58f36533374055c5fa855f6d7d86009818a61` |
| portal-windows-source-1.1.0.zip | `098bb6a28d7c178e01ed960f53455d38fcceaeb61e73ea0d4297574c07176ab3` |
| Silent-MultiProfile-Windows.exe | `6613eddc563e7f6f52992a84ed653a43e76e27887535e0291dc87480a8cf5e91` |

The published web bundle hash starts with `d705a1fce003`. The deployment ZIP contains the application, compiled output and Windows downloads. The source archive also contains the Windows project, release tooling, workflow, environment template and documentation. Store server secrets separately and follow DEPLOYMENT.md for recovery.
