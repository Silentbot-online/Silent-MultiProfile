# Silent MultiProfile architecture

The signed-in /dashboard/settings page uses a separate preferences service. The client applies account choices when a workspace loads and uses an allowlisted sign-in destination. Settings never contain URLs or credentials. A composite key binds settings to both numeric account ID and UUID. Server-side transactions recheck the session and account before saving. The optional download checker calls /api/releases and compares a local SHA-256 digest without uploading the file.

The Node entry point is `src/backend/index.mjs`. The HTTP handler in `src/backend/app.mjs` routes JSON requests and serves an explicit list of Vite assets from `dist`. The browser UI comes from `src/frontend`, `src/pages` and `src/components`. Build with `npm run build` before starting the server.

```mermaid
flowchart TD
    Browser[Mobile or desktop browser] -->|HTTPS| Portal[Portal and JSON API]
    Portal -->|Prepared statements| DB[(MySQL)]
    Portal -->|Verification and recovery| Mail[SMTP over TLS]
    Mail --> Inbox[Account inbox]
    Inbox -->|Single-use link| Browser
```

The public site includes /, /about, /contact, /privacy and /terms. Account pages include /login, /register, /forgot-password, /resend-verification, /verify-email and /reset-password. The /dashboard shell loads authenticated data for profiles, devices, account and activity. /dashboard/admin requires administrator access for its data.

## HTTP interface

JSON requests that change state require `Content-Type: application/json`. Use the HTTPS origin in `APP_URL`. Send the session cookie with authenticated requests. For authenticated changes, send the CSRF cookie and its matching `X-CSRF-Token` header. The UI includes `X-Portal-Account` after loading the account to detect cross-tab sign-in changes. Server authorization uses the session.

| Method | Route | Input or result |
| --- | --- | --- |
| GET | /api/live | Process and release |
| GET | /api/health | Database, schema, SMTP readiness |
| POST | /api/register | name, email, password, agree=true |
| POST | /api/verify | token |
| POST | /api/resend-verification | email |
| POST | /api/login | email, password, then code for MFA accounts |
| POST | /api/forgot | email |
| POST | /api/reset | token, password, plus an unused backup code if enrolled |
| GET | /api/me | Signed-in account |
| GET | /api/connection | Uncached current request diagnostic only. No destination or query accepted. Relay hints never affect authorization. |
| GET | /api/account/network-references | Saved comparison addresses for the current account's active profiles |
| PUT | /api/account/network-references | Atomically set one IP address or clear it with null on 1–20 owned profile IDs, with session and CSRF checks |
| GET | /api/account/preferences | Account-scoped settings and revision, defaults if absent |
| PUT | /api/account/preferences | Validate all ten choices plus revision, return 409 on conflicts and audit successful changes |
| POST | /api/logout | End current session |
| PUT | /api/account | name |
| POST | /api/account/password | currentPassword, password. Signs out all sessions |
| GET | /api/account/activity | Pages of 25 actions with category and cursor filters |
| GET | /api/profiles | Active profiles. Use ?archived=1 for archived profiles and their session-bound deleteToken values |
| POST | /api/profiles | Create an owned profile with an optional expectedIp string |
| POST | /api/profiles/batch | Create 1–20 validated profile records in one transaction |
| POST | /api/profiles/tags | Add or remove one hashtag from the notes of 1–20 active profiles belonging to this user |
| PUT | /api/profiles/:id | Update an active profile |
| DELETE | /api/profiles/:id | Archive an active profile and clear its portal session assignments |
| POST | /api/profiles/:id/restore | Restore without automatically selecting |
| POST | /api/profiles/:id/delete | Permanently delete one owned, archived profile after confirmation |
| GET | /api/devices | Active portal sessions, current session first |
| PUT | /api/devices/:id | label, up to 48 characters. Empty label restores the default |
| DELETE | /api/devices/:id | End one owned session |
| DELETE | /api/devices/others | Keep current session and end all other portal sessions |
| PUT | /api/devices/current/profile | profileId as a positive integer or null to clear |
| GET | /api/admin/stats | Account and active profile totals, latest 30 audit actions |

Use the exact device ID returned by the list. The API also accepts /api/sessions for /api/devices, the /api/auth/ prefix, and the aliases verify-email, forgot-password and reset-password.

## Data and scope

Profile input includes name, homepage, notes, browser, os and device_type. Use the supported choices in `src/services/profiles.mjs`. Name is required, with a maximum of 140 characters. Notes allow 2,000 characters. Use an HTTP or HTTPS homepage without embedded credentials. A profile stores preferences. Selecting it updates the current session only. The portal does not create browser containers, transfer cookies or control remote hardware.

The account service uses users, roles, user_roles, sessions, email_verifications, password_resets, profiles, audit_logs and smp_portal_mfa_v1. The database checks live in `src/database/schema.mjs`. Device metadata uses the existing sessions.payload column. See SECURITY.md for storage limits and staging isolation.

Registration requires agree=true or the HTML checkbox value on. Account creation, role mapping, verification proof, account event and terms.accepted.2026-12-22 are written in one transaction. Opening a policy link does not submit the form. Existing accounts are never marked as having accepted retroactively.

## Browser and device setup

The authenticated workspace at /dashboard/browsers pairs a profile with a session. PUT /api/devices/{sessionId}/profile accepts a profileId integer or null. The server validates CSRF, then checks the requesting session, active target and profile ownership under database locks. The target can be current or a session belonging to the signed-in account. The selected ID lives in the existing session payload and is loaded on refresh.

GET /api/releases returns version and file metadata for /downloads. The service verifies filenames, sizes and SHA-256 against downloads/manifest.json before listing and serving the Windows setup executable and Android APK. The two retired ZIP download URLs return HTTP 404. The portal never receives a workstation's list of installed applications. The Windows client reads the same profile and session API over HTTPS. Only the desktop user can initiate a browser or emulator launch.

## Expected addresses

For a single new profile, leave `expectedIp` blank or omit it to skip the comparison address. An IPv4 or IPv6 literal is normalized and saved with the profile in one transaction. An invalid address returns HTTP 400 before insertion. The existing migration 004 creates the optional reference table on first use, outside the write transaction. Change or clear existing addresses under Devices. The diagnostic compares the current request with the saved reference. Saving an address never changes routing or contacts that address.

## Archive and permanent removal

Archiving preserves the profile and its comparison address for restoration. A repeated archive request leaves the record intact. To remove a profile permanently, open the archive in the same session, confirm the displayed profile ID, then send `confirmId` as a positive integer and the corresponding `deleteToken` from the archived record to its delete endpoint. Only these two fields are accepted.

The service checks the active owner, session and CSRF token. The confirmation covers one archived record and the account's latest archive or restore event. A new sign-in or a changed archive requires a fresh confirmation. A malformed confirmation returns 400, an unavailable or active profile returns 404 and a stale confirmation returns 409. Refresh before retrying.

On success, the transaction removes the portal record, its saved IP comparison, its pin and any portal session assignments. A pin removal also advances the tools revision. The activity log retains a `profile.deleted` event without the profile name or address. The portal cannot remove a device's browser files. Existing backups and activity history remain subject to their own retention policies.

## Profile import

POST /api/profiles/batch accepts a profiles array of 1 to 20 records. Only the six documented text fields are accepted. The server reads a maximum 384,000 bytes for this endpoint, validates the whole request, locks the authenticated account and session and writes profiles and their audit entries in one transaction. HTTP 201 returns ok, count and ids in input order. After an interrupted response, refresh and verify the list before retrying. The UI never imports browser sessions, credentials or fingerprint data.

## Authenticator enrollment

Use POST /api/account/mfa/setup with the current password. Save the returned secret and codes privately. POST /api/account/mfa/enable with the password and code to confirm. POST /api/account/mfa/disable requires the password and a fresh authenticator code or unused recovery code. All three endpoints require a current session, same-origin JSON and valid CSRF header. The user object returned by /api/me includes mfa and recoveryRemaining. HTTP 200 with requiresSecondFactor=true during login or reset is an intermediate challenge. It issues no session and does not complete the operation. Resubmit with the additional code.

GET /api/account/activity supports category values all, security and profiles. Use the returned nextCursor for older entries. A cursor is resolved only inside the authenticated account.

## Account profile tools

GET /api/account/profile-tools returns {revision,pins,presets,addons}. PUT replaces this one account record after validating the same shape, current revision, active sign-in, CSRF token and ownership. The account comes from the session. A stale revision returns 409 and unavailable profile IDs return 404. Neither case writes a partial change. A preset contains name, device_type, os and browser. Only tags and layout are accepted as add-on identifiers. Only their activation state is saved. No downloaded scripts are run. Pins order favorites before the selected sort and remain independent of current-device assignments.
