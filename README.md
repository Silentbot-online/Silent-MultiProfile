# Silent MultiProfile

[Open the web portal](https://multiprofile.silentbot.online/) · [Build and test runs](https://github.com/Silentbot-online/Silent-MultiProfile/actions)

Silent MultiProfile separates the web account gateway from its desktop and mobile clients. This public template contains the Node.js web authentication gateway, its tests, and its CI workflow. It is **not** a copy of the live frontend or the Windows profile manager. A passing CI run does not mean the Hostinger app or a native client was deployed.

## Availability

| Component | What to expect |
| --- | --- |
| Web portal | The existing public site is separate from this repository. The gateway here must be tested against the correct staging frontend, database and mail configuration before live routing changes. |
| Windows | The [Windows companion preview](clients/windows/README.md) opens the portal and checks public gateway status. It is not a desktop profile manager or a signed production installer. Preview CI artifacts are for testing only. |
| Android and iPhone/iPad | Use the HTTPS web portal in your browser. The [mobile web install candidate](clients/mobile-web/README.md) is online-only and has not been deployed. No Play Store or App Store package is published. |
| Hostinger deployment | CI builds and tests this code. It does not update Hostinger, database schemas, app stores or release downloads. |

## Start here

Use Node.js 22 and npm from the repository root. To begin a separate project, select **Use this template** on GitHub.

```console
npm ci --ignore-scripts
npm run build
npm test
npm start
```

The gateway starts on loopback by default. Open `http://127.0.0.1:31870/api/live` to check that it responds. Without a database, `/api/health` should report **503**; that is expected. An anonymous request to `/api/auth/me` should report **401**. CI also checks route boundaries and audits runtime dependencies.

### Configure a private staging environment

Copy `.env.example` to `.env` locally, or set the equivalent variables in your hosting dashboard. Credentials belong in runtime secrets only.

| Setting | Purpose |
| --- | --- |
| `MP_SITE_ORIGIN` | Exact frontend origin. Use the real HTTPS origin in production. |
| `NODE_ENV` and `PORT` | Use `production` and the host-assigned port where applicable. |
| `DATABASE_URL` or `DB_*` | Use a least-privilege account for the matching staging schema. Keep database TLS verification on for remote hosts. |
| `SMTP_*` | Approved mail relay and sender. Keep TLS and certificate verification enabled. |
| `MP_ENABLE_PUBLIC_REGISTRATION` | Leave off until registration, verification, mail delivery and recovery have passed staging checks. |

This gateway does not provision tables or migrate an existing database. The health route proves connectivity only. It does not prove schema readiness, mail delivery, or valid user sessions. Do not point the live frontend at the gateway just because its process starts.

## Release checklist

1. Identify the active Hostinger deployment and verify its asset fingerprints. Back up the actual release and database; rehearse restoration. Keep the existing frontend and other routes unchanged.
2. Rehearse with a separate staging database and approved mail recipients. Route only the reviewed authentication and health endpoints through the existing supported HTTPS proxy. Keep the build root at the repository root.
3. Test signup and verification, recovery, sign-in, session persistence and sign-out with two synthetic users. Verify that neither account sees the other account's data. Confirm valid errors for unavailable database or mail services.
4. Verify the same candidate on Windows and Android/iOS browsers. A native release separately requires the actual app source, clean install and upgrade testing, a verified publisher signature, and release-specific checks before publishing. Use [Microsoft signing guidance](https://learn.microsoft.com/en-us/windows/msix/package/signing-package-overview), [Android App Signing](https://developer.android.com/studio/publish/app-signing), and [Apple TestFlight](https://developer.apple.com/testflight/) when preparing the respective packages.
5. Only publish downloads built from an identified commit with recorded tests and checksums. Smoke-test the actual production URLs and keep a path back to the previous release. Do not upload development binaries, source archives containing private data, or signing keys.

This template intentionally has no browser-launch API, remote desktop controls, session imports, production credentials, database exports, or automatic rollout.


## Interior portal candidate and mobile web
The [interior candidate](apps/interior/WORKFLOW-RELEASE-STATUS.md) is separate from the demo gateway and from the live homepage. It includes account and profile record routes, private SMTP configuration, and a disabled-by-default webhook delivery worker. Do not upload it into the public landing folder or switch the production domain to it without migration and rollback verification.
- Web: use Node 22 and run npm ci and npm run check under apps/interior. CI runs without production credentials and does not deploy.
- Mobile: the interior routes include an online-only install manifest and icons. This is a mobile web experience, not Android or iOS native packaging.
- Windows: clients/windows produces a separately tested unsigned companion preview. It does not add a browser engine, and it is not a signed installer or evidence that live account workflows are active.
