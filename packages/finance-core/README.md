# Finance core

One financial engine and workbook codec for the desktop and web applications. Source under `src/domain` is the original desktop engine; desktop imports are compatibility reexports.

- `@finance/core`: snapshot calculation, validated workspace types, empty/demo data and workbook/JSON backup helpers.
- `@finance/core/validation`: Zod-only schema and validation for browser and Edge Function use. This entry does not import SheetJS or Node APIs.
- `@finance/core/workbook`: Excel import/export. Call the parser in a terminable browser worker.
- `@finance/core/domain/*`: compatibility exports used by the desktop application.

`validateWorkspace` returns whitelisted input data and throws for invalid values. It removes desktop PINs, filesystem paths, cached calculations and unknown fields. Limits are 10,000 records in total and 1 MiB of compact UTF-8 JSON. File parsing also limits input workbooks to 10 MiB and 500,000 expanded cells; the caller must enforce a worker timeout.

`parseWorkbook` returns a candidate `{ input, issues, counts, sheetsFound }`; it never writes data. Import replaces every supported collection, so missing optional worksheets clear that collection. `exportWorkbook` writes the nine supported sheets; it does not preserve source macros, unrecognized columns or extra worksheets. Extra worksheets produce preview warnings. Stable rental property IDs, asset valuation dates, per-holding exchange rates and explicit zero cost values are retained. JSON backups use compact JSON, preserve all validated workspace fields and carry an explicit schema version.

Financial relationships follow the existing desktop engine:

- Property market values contribute to assets once; matching real-estate asset rows are reconciled against the property value. Property loan balances support property analysis. Debt must also exist as a Liability row to contribute to net worth.
- Holdings are reconciled with Investment assets by symbols in asset names or notes. Holdings do not directly add to net worth. The web editor previews updates to matching asset values and cost bases before applying them to the draft; unmatched holdings require an asset entry. Brokerage cash is matched separately to a Cash asset whose name or notes identifies a broker or wallet.
- With properties present, their rent and mortgage schedules are authoritative for cash flow. Otherwise corresponding ledger rows are counted. Rental collections support property analysis; insurance premiums and tax records do not automatically create ledger expenses. Cash flow represents a reference-month schedule rather than a bank statement.

Desktop installs this package through `file:../packages/finance-core` with `install-links=true`. After changing core source, run `npm ci` inside `Dev` to refresh that installed package before desktop checks; an ordinary `npm install` can retain the old copied package. Root workspace consumers use the live shared source.
