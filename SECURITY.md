# Security and privacy

Finance Command Center is a local, single-user desktop application. Its HTTP server is intended to listen only on loopback. Do not expose it through a public host, router port forward, tunnel, or shared network service.

The optional PIN is a convenience lock. It does not encrypt the database, workbook, backups, or exports, and is not a security boundary against other users or software with access to the computer. Use operating-system account protection and disk encryption for sensitive data. Cloud sync applies only if you place data in a synced folder or retain a previously configured one.

Import only workbooks you trust. Keep independent backups and close the app before copying its complete data folder. Export ZIP files and logs may contain private financial information and local paths; do not attach them to public issues.

For a security issue, use GitHub's **Report a vulnerability** option if available. If private reporting is unavailable, open an issue asking for a private reporting channel, without exploit details, personal records, credentials, or identifying logs. Ordinary bug reports should reproduce the problem with invented data.

Run `node scripts/check-public-files.mjs` from the repository root before pushing. The check detects common private file types and credential patterns; it does not establish that arbitrary financial examples, images, or Git history are safe to publish. Review those separately.
