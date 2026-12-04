# Changelog

## [1.5.0] — 2026-12-05

- Add Accounting for daily income, expenses, wallet transfers and balance adjustments, with a monthly dashboard, spending categories and searchable history.
- Import Money Lover XLSX and CSV/TSV exports, including UTF-16 and Thai text, with validation, a preview and repeat-import protection that preserves repeated source transactions. Detailed workbooks preserve report exclusions, people, events and members; matching CSV history can be enriched without duplicate transactions.
- Flag ambiguous payments, debt and investment movements for review. Review entries affect wallet balances but stay out of income and expense reports until classified.
- Store the ledger independently of the workbook planning schedule. Workbook imports and cash-flow forecasts do not replace or double-count accounting history. Export the ledger to CSV or use the full database backup.
- Add schema version 4 with accounting tables; existing profiles migrate on startup. Currency reports are separate; linked transfers require the same currency.

This source version targets Windows x64. Local builds are unsigned; publication status is shown on GitHub Releases.

## [1.4.3] — 2026-11-15

- Use consistent hyphenated release filenames so GitHub assets, update metadata and checksum filenames agree. Application behavior and database schema are unchanged.

## [1.4.2] — 2026-11-15

### Changed

- Prepared the first public source snapshot with MIT licensing, a user handbook, publishing guideline and contribution guide.
- New Windows users use the standard per-user app-data folder. Existing 1.4.1 custom data folders remain in use when a database is present; no automatic relocation runs.
- Development and production-server commands bind to loopback.
- Explicit update checks use the public GitHub repository. Downloads and installation remain manual.
- The release workflow targets Windows x64 and checks fresh packaged startup and restart before publishing.
- Public examples, fixtures and documentation use synthetic material. Private runtime files and private repository history are excluded.
- Recovery guidance preserves the database and warns about unsaved workbook changes.
- Updated production dependencies, including Next.js 15.5.29, SheetJS 0.20.3 and Zod 4.6.7. Partial record edits preserve omitted values under Zod 4.
- Encoded SQLite file URLs correctly for paths containing spaces, percent signs or hash characters.
- Restricted desktop navigation to the app origin and HTTP(S) external links.

### Compatibility

Database schema remains version 3. Workbook format and financial calculation behavior are unchanged. Builds are unsigned unless release assets explicitly state otherwise. macOS/Linux build configuration is experimental.

## Earlier private development versions

The public repository starts with 1.4.2. Earlier releases listed below describe project history; their original Git commits and personal deployment artifacts are not included.

| Version | Date | Main change |
|---|---|---|
| 1.4.1 | 2026-09-29 | Custom Windows data-folder relocation with copy verification and retention of the old profile. |
| 1.4.0 | 2026-09-29 | Glass surfaces, portfolio state/navigation cleanup, stricter API responses and project documentation. |
| 1.3.0 | 2026-08-27 | Financial engine split into modules; legacy routes removed; shared client helpers and documentation. |
| 1.2.0 | 2026-08-27 | Investments and overview layouts reorganized; shared UI components. |
| 1.1.0 | 2026-08-27 | Simulation controls, investment reconciliation, industry data, collection history, grid filters and light mode; schema 3. |
| 1.0.1 | 2026-08-27 | Windows SQLite native-binding packaging fix. |
| 1.0.0 | 2026-08-26 | Electron desktop application, local storage, first-run setup, PIN, backups/export and schema 2. |
