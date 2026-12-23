# Silent MultiProfile web portal 1.1.0

This is the web release for multiprofile.silentbot.online, derived from the verified 1.0.5 Hostinger upload. The Enterprise label on the homepage is the supplied brand text. The API and package versions identify the deployed code.

## Workspace settings

Use the [settings guide](ROADMAP.md#configure-your-workspace) to customize the initial page, profile presets, layout, CSV privacy and built-in tools. Settings persist in a dedicated account table created on the first valid save. The Windows sidebar stores local device preferences separately.

## Windows workspace

Use the [workflow and roadmap](ROADMAP.md) to install this unsigned x64 preview or extract the portable ZIP on D. The [Windows source guide](windows/README.md) covers the WebView2 SDK, native setup, recovery and signing. The app hosts the portal and one separate profile view. The optional WinGet panel manages local packages independently of profile browsing. No existing table is altered by this update.

## Run

Use Node 22 and npm. Set the variables described in .env.example in the server process. For local work use NODE_ENV=development and APP_URL=http://127.0.0.1:3000. Provide a dedicated test database and mailbox to exercise full account flows. Without them, the public pages still work and readiness returns HTTP 503. The server never reads an environment file implicitly.

```sh
npm ci --ignore-scripts
npm run check:deps
npm run check
npm start
```

For a private local .env file, use `node --env-file=.env src/backend/index.mjs` in place of npm start. Never point local or CI tests at production. Read DEPLOYMENT.md for database preparation, smoke checks, promotion and rollback. The optional Windows source and its build steps are in windows/. The [Windows setup release](evidence/WINDOWS-SETUP.md) retains version 1.1.0. See [the installation and verification plan](ROADMAP.md) for current scope and next steps.

## Workspace

- Review the Terms of Service and Privacy Policy and check the required agreement. Register, confirm the single-use email code or link and sign in. Request a fresh code if necessary.
- Create a profile with a name, optional homepage and notes, and a preferred device, platform and browser. Search, edit, select, archive and restore your own records.
- Use Browsers to select a saved profile and assign it to a session belonging to your account. Refresh on that device. An assignment never opens another user's screen or launches a program remotely.
- Use /downloads for the Windows setup EXE, portable ZIP, source, individual checksums, official browser links and mobile setup instructions. The optional unsigned Windows app opens supported installed browsers with separate local data directories. Android virtual devices require a working local SDK and an existing virtual device.
- Devices lists signed-in browser sessions. Rename a session, sign one out or keep only this session. A selected profile belongs to that session. Archiving it clears the selection.
- Account and Activity show account settings and recent actions. Changing or resetting the password ends signed-in sessions. Administrators have an additional server-authorized overview.

Opening a saved homepage on the web uses a regular browser tab. Storage, cookies and third-party logins follow that browser's rules. The portal does not provide an isolated desktop runtime, hardware emulation or a proxy network.

## Project map

See ARCHITECTURE.md for the route map. The HTML entry is index.html. Vite bundles src/frontend, src/pages and src/components into dist/. The Node entry is src/backend/index.mjs. Database checks, security helpers and business logic are in src/database, src/middleware and src/services. SQL scripts are under database/. SECURITY.md describes data handling and staging safeguards. See evidence/ for the scope of completed verification.

## Creating and managing profiles

Go to Profiles. With Quick enabled, select a preset, choose New profile and enter a name. Browse configurations searches presets, supported signed-in sessions and the account's own saved configurations. Choosing a row copies the device type, platform and browser. Save profile keeps you in the portal. Save & open first saves the record, then navigates this regular browser tab to its HTTP or HTTPS homepage. The optional Windows companion is the path for separate local browser folders.

Multiple creates up to 200 profile records per request. Use Generate names or select CSV, JSON or a single-sheet XLSX workbook up to 2 MB. Download the XLSX template for the supported layout. Use text cells without formulas, macros or external links. Batches above 20 require a second confirmation. Review the preview before submission. Supported columns are name, homepage, device_type, os, browser and notes. Only name is required. Never supply account credentials, cookies or private links. Files are parsed on the device. Only approved fields are sent when you confirm.

Search and sort by name, creation or modification date. Filter by device and platform. Archive and restore work on one or more records. Batch creation is transactional. Archive and restore send separate requests and report the count confirmed if interrupted.

## Team collaboration

Open **Team** and choose **Invite**. Enter a project name, the recipient's verified email, a role and up to 200 active profiles. Review what is shared before generating the invitation. Send the one-time code privately to the recipient. No automatic email is sent. The recipient signs in with the matching address, opens **Team**, selects **Join** and submits the code within seven days. Only the code hash is stored. Each account may own 25 active or pending shares and join 25 projects.

Viewers can inspect the shared profile names, IDs, browsers, operating systems and device types. Contributors can also edit a project note. Both parties see each other's email. Keep names and shared notes free of secrets. Shares exclude cookies, credentials, local browser storage, homepages, IP addresses and private notes. Members cannot launch, transfer or change the owner's personal profiles. Use **Refresh** to see updates. Revoke, leave and role changes require confirmation. Archive removes the profile from all shares, including pending ones. Restore keeps it private.

The server uses migration 006 to create one additional InnoDB table on the first invitation. It never changes existing user, session or profile columns. Keep that table in backups. A rollback can leave it in place, but suspend further sharing until the team-aware server handles archive operations again.

## Tags and CSV export

Write a tag such as `#design` or `#কাজ` in the profile notes. Start a tag at the beginning of a line or after a space. Click a tag to filter the list. Selecting `#work` will exclude `#workshop`. You can combine a tag with a device, platform or text filter. Tags stay in your saved notes across signed-in devices.

Select up to 200 active profiles, type one label and choose **Add tag** or **Remove tag**. A label can contain 1–48 letters, numbers, combining marks, underscores and hyphens. Start with a letter or number. The server checks the complete selection before saving. If a selected profile has been archived or a note would exceed 2,000 characters, the batch stays unchanged.

**Export CSV** downloads checked records, or all matching rows when none are checked, up to 200 at once. The file includes names, homepages, device types, platforms, browsers and notes. Keep it private. The export excludes internal IDs and sign-in data. Formula-like cells receive a leading apostrophe for spreadsheet safety. When importing again, review these cells and split the file into batches of up to 200 unique names. Import creates records and never updates existing profiles.

## Account security and activity

Open Account and select Set up authenticator. Use a manual time-based entry in your authenticator app and store all eight recovery codes securely. Confirm with a current code. Wait for a fresh code to sign in. After changing passwords or disabling protection, sign in again on the devices you still use. Update the Windows preview from /downloads before enabling MFA.

Activity can be filtered by profile activity or account and security events. Newer and Older page through your own history. Export page CSV exports the current page only with UTC timestamps.
