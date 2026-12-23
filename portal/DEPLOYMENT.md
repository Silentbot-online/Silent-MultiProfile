# Deploy and recover

## Identify the release

The version remains 1.1.0. Identify this Browser Center build by the file hashes in BROWSER-CENTER-SHA256SUMS.txt beside the release ZIPs. The earlier Windows setup evidence covers the previous installer. On the first valid settings save, database/migrations/003-portal-preferences.sql creates only smp_portal_preferences_v1 if absent. The database user needs CREATE for that operation, or an administrator can pre-provision this single table. Normal sign-in and preference reads never create it. The first valid non-empty network save can also create smp_portal_network_refs_v1 with database/migrations/004-network-reference.sql. Both tables are independent of the existing profile schema. Preserve both tables during rollback. The account security release introduced an InnoDB table for portal authenticator settings. The server creates it if absent on database initialization using database/migrations/002-portal-mfa.sql. Existing table definitions and environment variables stay in place. No data restore is part of deployment.

The downloads folder includes the setup EXE, companion ZIP and source ZIP. Use those verified files unchanged for a web-only build. To publish a newly compiled preview, use Windows PowerShell from the full project root. Review the resulting hashes and run the Windows tests in a clean Windows account before promotion. Recompiling a binary can change the digest.

```powershell
.\windows\build.ps1
$launcher = (Resolve-Path '.\windows\dist\Silent-MultiProfile-Windows.exe').Path
$output = Join-Path $PWD 'windows\dist'
.\windows\setup\build.ps1 -LauncherPath $launcher -OutputDirectory $output
python release-tools/windows-downloads.py --setup (Join-Path $output 'Silent-MultiProfile-Setup-1.1.0.exe')
```

The source package includes the installer code. The installer and companion are unsigned previews. Publish every updated hash alongside the artifact. Do not attach a previous digest to a rebuilt executable.

## Build the web artifact

Use the release branch or extract the source archive into an empty directory. Use Node 22.24.0 and its npm. Run from the folder containing package.json. The Node runtime dependencies are mysql2, bcryptjs and nodemailer. TypeScript checks the Vite configuration, and the JavaScript files have separate syntax and behavior tests.

```sh
npm ci --ignore-scripts
npm run check:deps
npm run check
python release-tools/package.py
```

The packager writes MultiProfile-1.1.0-Browser-Center-Hostinger.zip beside the project. The active repository workflow is `.github/workflows/production.yml`; it runs on `release/**` pushes or manual dispatch. It builds the Windows packages, tests the portal with Node 22.24.0, runs the database-backed browser checks, audits runtime dependencies, and publishes a `web-production-candidate` artifact containing the Hostinger ZIP, source ZIP, Windows and Android downloads, manifest, and SHA-256 list. The workflow does not deploy or access production credentials. Download the artifact and run `sha256sum -c BROWSER-CENTER-SHA256SUMS.txt` from its root before promotion. Publishing to Hostinger remains a separate, reviewed operation. Only the Hostinger ZIP belongs in the Node.js application deployment; never upload the repository root or the full source archive.

### Verify the candidate

1. Download the setup file, portable ZIP and Windows source ZIP from the same release revision. Compare their hashes against the matching list or downloads/manifest.json.
2. On a disposable Windows account, test a clean installation and **Repair or update** with the previous preview. Close all copies first. Confirm the installed executable matches launcherSha256 in downloads/manifest.json. Each updated Windows build is an unsigned preview.
3. Exercise the installed app with --test-shell and the six read-only --check-packages checks on Windows. Test one signed-in workspace with two separate non-sensitive profiles and test a private session. Keep browser setup opt-in. Catalog queries, tests of the older native launch code and actual installation of a publisher package are separate checks. Check external installers on disposable PCs before adding platform support claims.
4. On staging, verify the browser search, update guides, profile editing, platform restrictions, assignment, and all four downloadable files. Promote the exact same archive. Verify production checksums before pointing users to the new installer.

## Data and private configuration

1. For an empty isolated test database only, run `mysql -p -u TEST_USER TEST_DB < database/schema.sql` then `mysql -p -u TEST_USER TEST_DB < database/seed.sql` from a shell supporting input redirection. The dedicated staging runner can do both automatically on an empty database. Never run these bootstrap scripts against a populated site.
2. For an existing install retain the existing database and private Hostinger environment. Use `npm run db:check` with the target environment already loaded. The SQL in database/migrations/001-check-existing.sql is read-only. If checks fail, review the missing columns or role with an operator first. This release has no ALTER or destructive migration.
3. Use one authenticated SMTP_USER and matching SMTP_FROM and the corresponding mailbox secret in Hostinger. Use SMTP_PORT=465 and SMTP_SECURE=true for implicit TLS. APP_URL must be the precise HTTPS origin. Use NODE_ENV=production. Keep DB credentials and SMTP secrets out of Git, the ZIP and public_html. Never set SMP_STAGE on production.
4. Validate on the isolated host per SECURITY.md. The staging entry tests/stage-entry.mjs imports the production server and starts the one-time QA child. Keep the same archive when switching to the production entry. Never copy QA data to production.

## Publish

Use Hostinger's Node.js application deployment on multiprofile.silentbot.online. Upload the prebuilt Hostinger ZIP with package.json at the root. Select Other, Node 22, npm, entry src/backend/index.mjs and no build script or output directory override. npm start runs the same entry. The server serves only its allowlist from dist/ and owns /api/. Retain all private environment values. Never install the source as a public static directory. Check build completion and verify HTTPS directly.

```powershell
$env:SMOKE_BASE_URL='https://multiprofile.silentbot.online'
$env:SMOKE_EXPECT_DEGRADED='0'
npm.cmd run smoke
```

Expect /api/live to identify 1.1.0 and /api/health to report ok. The latter verifies schema, DB connectivity and an SMTP handshake. Confirm login and device pages in a browser. Real inbox delivery needs a separate approved mailbox check. For staging with external SMTP disabled use SMOKE_EXPECT_DEGRADED=1. For a local app without dependencies use the loopback origin and the same degraded setting.

## Readiness and rollback

On the configured live and staging hosts, startup checks the database and Windows packages. On production it also checks SMTP. One anonymous check then requests the configured HTTPS origin and compares the web bundle, release catalogue and all four downloads with local hashes. Inspect the readiness and HTTPS lines in the Node runtime log. This does not confirm delivery to an inbox.

Preserve the database, the MFA table and hosting settings. The rollback package is [MultiProfile-1.1.0-Browser-Center-Hostinger.zip](https://github.com/Silentbot-online/Silent-MultiProfile/raw/e04b9c8e0da51fdc6c3b4696a4f8fc57228ac3e3/MultiProfile-1.1.0-Browser-Center-Hostinger.zip) with SHA-256 d0a7325387e1215fb37eb36f77aaae8ee2f211da48e98b4979bbc8ba59ed44dc. It uses the same Node settings and supports existing authenticator enrollments. It contains the earlier setup and portable app. Rolling back the web app does not change copies already installed on a PC. Repeat health, access and download checks after reverting the web code. Never remove the MFA table, clear security flags or restore a stale database to roll code back.

## Profile tools release

Keep the previous Node ZIP and deployment ID before replacing the application. The first authorized profile tools save can create smp_portal_profile_tools_v1. Pre-provision with database/migrations/005-profile-tools.sql if CREATE is unavailable to the app. Reads do not provision storage. Test new and preexisting accounts in isolation. Require the profile tools, HTTPS and completion messages from tests/stage-entry.mjs. Start production only with src/backend/index.mjs. Verify /dashboard/devices, /dashboard/profiles, /dashboard/settings, anonymous 401 from /api/account/profile-tools, public health and all download hashes. If needed, redeploy the retained previous artifact with identical environment and leave the table intact. A rollback hides the controls but keeps the records. Updated Windows desktop controls require the new download even when the version label is unchanged.
