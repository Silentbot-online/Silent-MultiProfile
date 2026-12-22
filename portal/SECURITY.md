# Security and operational limits

## Identity and session handling

- Keep database and mail credentials in the hosting environment. Exclude populated environment files, dumps, private keys and reset links from source, logs and public assets. Restrict database connections to required hosts. Rotate exposed credentials and update the hosting environment together.
- New passwords use bcrypt at cost 12. The verifier also supports legacy scrypt hashes. New passwords require at least 12 characters and at most 72 UTF-8 bytes.
- The portal issues seven-day sessions. Production cookies use Secure, SameSite=Lax and the __Host- prefix. The session cookie is HttpOnly. The client reads the separate CSRF cookie to construct its request header. MySQL stores digests of session, CSRF and email tokens.
- Verification expires in 24 hours and password recovery in one hour. A successful use invalidates outstanding codes for that purpose. Changing or resetting a password ends all sessions for the affected account and invalidates pending password resets.
- Only active users can start a session. An account already requiring another service’s second factor remains blocked unless it has an active enrollment from this portal. Do not clear an existing two_factor_enabled flag to enable sign-in. The primary role in users.role_id determines access. Only admin and super_admin can retrieve administrative statistics.
- Login and other public account submissions have per-process limits by peer address and route. Password changes also use the user ID. A reverse proxy can group clients under one address. Configure shared edge limits for multiple instances.
- Resend and recovery return generic responses. Registration may reveal an existing account through a 409 response. A 502 after signup means a pending account may exist. Use resend after resolving delivery problems.

## Privacy

A device is an active portal sign-in. Browser family, operating system and form factor are estimates derived from the reported user agent. They can be inaccurate. The session payload stores those categories, optional label, selected profile ID, approximate activity time and CSRF digest. Activity refreshes on authenticated requests at roughly two-minute intervals. Revocation prevents subsequent authenticated requests. Previously displayed data can remain visible until a refresh or navigation.

Profile notes and URLs are stored in MySQL. Avoid storing secrets there or in device labels. Audit records contain account identifiers, action names and timestamps. Archiving retains profile data. Revoking a session leaves audit history intact. The landing page requests fonts from Google. Hosting and third-party services may record request metadata.

Use the same authenticated SMTP mailbox for sender and login. Use implicit TLS on 465 or STARTTLS on 587. The readiness check caches SMTP verification for up to a minute. Verify real inbox delivery separately.

## Isolated integration test

Run `node tests/staging.mjs` only on a disposable Linux staging host with Node 22, OpenSSL, private Unix socket support, installed dependencies and a completed build. The test writes synthetic accounts, profiles, sessions and audit rows. Discard its isolated data after testing.

1. Set NODE_ENV to production for secure cookie behavior. Use an HTTPS APP_URL on a single subdomain of hostingersite.com. Set SMP_STAGE to mpqa1222.
2. Provide isolated DB_HOST, DB_PORT and DB_PASSWORD. DB_NAME and DB_USER must match each other and follow u followed by digits and the suffix _mpqa1222. Never use production credentials. Leave SMTP variables unset for the initial degraded-readiness check.
3. The runner loads database/schema.sql and database/seed.sql only into an empty staging database. It validates the schema and starts a child process with a temporary TLS certificate and a local test SMTP receiver. The suite uses synthetic addresses and private sockets. No public QA route is exposed.
4. Require a zero exit code and the final QA PASS complete line. A runner startup message alone does not establish success. Review each failing step before release. Staging does not prove live delivery, browser rendering or physical device compatibility.

Keep tests/stage-entry.mjs confined to isolated staging. The production start command is `npm start` with entry `src/backend/index.mjs`. Use `npm run db:check` for read-only compatibility checks with the existing database. Preserve backups and test a separate restore before making schema changes.

## Windows preview

The ZIP includes an unsigned executable. Compare its ZIP digest with independently saved release evidence. A digest verifies bytes and does not establish publisher identity. Keep operating system protections enabled. The desktop session is held in process memory. Browser data under the Windows user account remains after portal sign-out, revocation or profile archival. Separate browser data folders do not protect against other programs running as the same Windows user. Do not share a Windows login across unrelated accounts. Use only approved browser installers and Android SDK images.

## Authenticator app and recovery

The account owner initiates setup with the current password, saves the eight backup codes and enters a fresh authenticator code to activate. A pending setup expires after ten minutes and is bound to the initiating sign-in. Cancelling removes the details from the screen. A new setup replaces the pending record. A confirmed enrollment, authenticated removal or successful password change ends existing sessions. New sessions for enrolled accounts must match the enrollment generation.

The app uses six-digit TOTP with 30-second time steps and a one-step clock tolerance. A row lock prevents repeated acceptance of the same time step. Five incorrect codes trigger a ten-minute account-level pause. The authenticator key is wrapped using the password, a fresh salt, scrypt and AES-256-GCM with the account UUID as associated data. This protects stored keys, but the server processes them during verification. This is not end-to-end encryption of the workspace. Only digests of the eight random single-use backup codes are retained.

To change the password while enrolled, enter the current password and a new authenticator code. If the password was lost, use the emailed password-reset token plus an unused backup code. Successful recovery removes that enrollment and ends every session. Set up the authenticator again. If the authenticator is lost but the password is known, use a backup code to sign in and another to disable the old setup. Keep unused backup codes available. No support override or recovery by email alone is built in for enrolled users.

The updated Windows preview supports both challenge types. Ctrl+Shift+L clears the launcher view and initiates sign-out. The user must lock Windows to protect other running applications. It does not close independent browser windows or act as a PIN lock.
