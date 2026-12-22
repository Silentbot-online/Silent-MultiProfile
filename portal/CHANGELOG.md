# Changes

## Workspace settings update, December 22, 2026

- Added account-synced startup, new profile, layout and export choices, plus switchable profile review and local file verification.
- Added a revision check to prevent silent overwrites and an account activity entry for changes.
- Windows can retain reading size and opt-in private browsing and close-on-return choices per Windows account.
- Kept release number 1.1.0. Use the release checksums to distinguish installers.

## Windows installation update, December 22, 2026

- Added a per-user installer for the existing Windows companion and a portable copy for a user-selected drive.
- Publish setup, portable and source downloads with separate hashes. The release check covers the file contents served over HTTPS.
- Retained version 1.1.0, public home, initial sign-in design and database schema from the account security update.

## Account security update, December 22, 2026

- Retained 1.1.0 and the initial home and sign-in designs.
- Added optional authenticator verification, recovery codes, encrypted enrollment storage, session invalidation and authenticated security activity export.
- Updated the unsigned Windows preview to handle the second-factor challenge and immediate sign-out.

## Profile management update, December 22, 2026

- Added a responsive profile table, searchable configuration picker, Quick presets, save and open, filters and bulk archive and restore.
- Added transactional CSV and JSON profile creation with a preview and controlled name generation.
- Retained 1.1.0 and the existing database and public pages. See evidence/PROFILE-UPDATE.md for the current package.

## Browser setup update, December 22, 2026

- Kept 1.1.0, the public home and login screens and the existing database schema.
- Added device presets, session assignments for the signed-in account and the browser catalogue.
- Added the portable unsigned Windows preview, its source and checksums, local browser discovery and an Android virtual-device picker.
- Expanded negative authorization tests, staging workflows and download integrity checks.

## 1.1.0 · 22 December 2026

- Restored the SilentBot artwork and public layout from the supplied references. Added a sticky navigation bar, four summary tiles, six feature cards, final signup panel, contact links and responsive footer. Descriptions reflect the implemented workflows.
- Kept the split sign-in page and direct links for registration, recovery and verification. Linked About, Contact, Privacy and Terms.
- Added profile preferences, search and filtering, archive and restore, and selection per signed-in browser. Added session naming, revocation, account updates, password changes and recent activity.
- Added database compatibility checks and synthetic account tests with a private TLS mailbox. Added distinct readiness, liveness and version checks and error handling for failed saves and email.
- Reorganized 1.0.5 source into frontend, pages, components, backend, middleware, services and database. Added a locked Vite build, TypeScript configuration check, browser entry checks, CI and optional Windows companion source.

No production SQL migration is part of this release.

The sign-in form links to Terms & Conditions and the four-part Privacy Policy. New accounts require agreement. A versioned consent event is saved in the same transaction as account creation. Existing users keep their accounts.
