# Security and privacy

This repository contains a local desktop app and a separate cloud web beta. Their storage and access boundaries differ.

## Desktop app

The desktop app in `Dev/` is a local, single-user application. Its HTTP server is intended to listen only on loopback. Do not expose it through a public host, router port forward, tunnel, or shared network service.

The optional PIN is a convenience lock. It does not encrypt the database, workbook, backups, or exports, and is not a security boundary against other users or software with access to the computer. Use operating-system account protection and disk encryption for sensitive data. Cloud sync applies only if you place data in a synced folder or retain a previously configured one.

Import only workbooks you trust. Keep independent backups and close the app before copying its complete data folder. Export ZIP files and logs may contain private financial information and local paths; do not attach them to public issues.

## Cloud web beta

The app in `Web/` uses Google sign-in through Supabase and an invitation allowlist. Supabase stores account identity and financial inputs explicitly saved by the user. Database reads check ownership, invitation and active-session status; writes pass through a validating Edge Function and a revision check. The desktop server and PIN are not part of this deployment. Operators must finish the [web launch checks](Web/README.md#required-launch-checks) and [backend configuration](supabase/README.md#deployment) before onboarding users.

Cloud data is not end-to-end encrypted. Service administrators may access it through administrative systems. Keep service-role keys, Google client secrets, database credentials and backup passphrases out of browser bundles and the repository. Only the Supabase URL and publishable key belong in the frontend's public build environment.

Excel files are parsed in the browser; the original file is not uploaded. Parsed financial records reach the cloud when the user saves. Drafts remain in tab memory and can be lost when the tab closes or reloads. The browser retains the login session and language preference. Excel and JSON downloads contain readable financial data, including unsaved edits, so store them privately. Account deletion removes the live account and workspace; provider and operator backups follow their retention procedures.

The beta does not guarantee availability or recovery. User exports and the operator's encrypted backups serve different recovery needs. Follow the [backend operations and recovery guidance](supabase/README.md#operations), including the pending hosted recovery check, and the [web privacy and limits](Web/README.md#privacy-data-and-beta-limits).

## Reporting and publication

For a security issue, use GitHub's **Report a vulnerability** option if available. If private reporting is unavailable, open an issue asking for a private reporting channel, without exploit details, personal records, credentials, or identifying logs. Ordinary bug reports should reproduce the problem with invented data.

Run `node scripts/check-public-files.mjs` from the repository root before pushing. The check detects common private file types and credential patterns; it does not establish that arbitrary financial examples, images, or Git history are safe to publish. Review those separately.
