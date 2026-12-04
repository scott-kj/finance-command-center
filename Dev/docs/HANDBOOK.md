# Finance Command Center handbook

This handbook takes you from installation to a repeatable monthly workflow. For every screen and field, use the [detailed English guide](USER_GUIDE.md) or [คู่มือภาษาไทย](USER_GUIDE.th.md).

## Install and open

1. Visit [GitHub Releases](https://github.com/scott-kj/finance-command-center/releases).
2. Choose a release with a Windows x64 installer under **Assets**, named `Finance-Command-Center-Setup-<version>-x64.exe`. The automatic source-code ZIP is for developers.
3. Read the release notes and compare the downloaded installer's SHA-256 to its `SHA256SUMS.txt`. In PowerShell, run `Get-FileHash -Algorithm SHA256 -LiteralPath '.\Finance-Command-Center-Setup-<version>-x64.exe'`, replacing the version in the filename.
4. Run the installer, choose the installation folder and open the app from its shortcut. It installs for your Windows user account.

Builds are unsigned unless the release says otherwise. Windows may show a publisher or reputation warning; a matching checksum checks file integrity, not publisher identity. If Windows blocks the application, review the release source and your organization's device policy before deciding how to proceed.

Windows x64 is the public release target. macOS/Linux packaging remains experimental and is not covered by these installation instructions.

## Set up your first workbook

Choose **Start from the template** to explore the sample data. The sample rows have IDs beginning `sample-`; remove or replace them before entering your own finances. Keep the template's sheet names and column headers intact.

Choose **Use my existing workbook** only for a workbook in that format. A bank statement or unrelated spreadsheet is not a direct substitute. Take a backup before importing: an import replaces the app's input tables. Fix any reported sheet/row errors and try again; a failed validation does not import a partial workbook.

The app manages properties, rent collections, assets and liabilities, a monthly ledger, insurance, tax deductions, milestones, assumptions and investment holdings. The investment sheet is populated through the investment workflow; see [the workbook reference](USER_GUIDE.md#the-master-workbook).

## Understand the two copies of your data

| Action | Result |
|---|---|
| Import a workbook | Reads and validates workbook rows, then replaces the database input tables. |
| Edit records or profile in the app | Saves the change in the local database and recomputes the dashboard. |
| Save to Master Data | Writes managed database sheets back to the selected workbook, with a workbook backup first. |
| Export workbook | Downloads a workbook copy of the current data. |
| Export all data | Creates a private ZIP containing database, workbooks, recent backups and a manifest. |

An edit in the app does not automatically update all workbook sheets. A manual edit in Excel does not automatically update the working database. Choose the direction deliberately: import when the workbook is authoritative; **Save to Master Data** when the app is authoritative. Close Excel before writing back.

Investment-summary sync is a separate operation. It can replace holdings, update linked asset values and rewrite the investment sheet. Back up first, check which file is being used and review the resulting links.

## A monthly routine

1. **Back up.** Use **File → Export all data…** and save the ZIP outside the app's data folder.
2. **Update inputs.** In **Setup & roadmap**, update assets, debt, rent collections and changed policies or assumptions. Keep one current monthly schedule for planning. Record actual daily transactions in **Accounting**.
3. **Review investments.** If using a supported broker-summary workbook, place it beside the master workbook and sync. Check **Data quality → Investment links** for missing or mismatched asset rows before accepting totals.
4. **Resolve data warnings.** Check duplicate property entries, property-to-balance-sheet links, rent versus utility amounts, and investment discrepancies.
5. **Review the dashboard.** Compare cash flow and debt service with your records. Use simulations to explore assumptions; they do not save changes to your underlying records.
6. **Save and verify.** Use **Save to Master Data**, reopen the workbook and spot-check changed rows. Export a new backup after finishing.

## Choose the right page

| Page | Use it to inspect |
|---|---|
| Overview | Net worth, liquidity, monthly surplus, property performance and projections. |
| Cash Flow | The reference-month income/outflow schedule and its property contribution. |
| Accounting | Actual income and expenses, wallet balances, transfers, history and imports. |
| Balance Sheet | Assets, liabilities, concentration and liquidity tiers. |
| Real Estate | Rent collections, mortgage coverage, debt and valuation assumptions by property. |
| Investments | Holdings, allocations, linked balances and retirement scenarios. |
| Insurance | Recorded coverage and premiums against the app's coverage model. |
| Tax Planning | The tax estimate computed from entered income and allowances. |
| Setup & roadmap | Imports, record editing, assumptions, data checks, workbook location and PIN settings. |

The app computes values from your inputs. It does not connect to live bank balances, broker prices or current tax-law feeds.

## Daily accounting and historical imports

Open **Accounting** to record income, expenses, transfers or balance adjustments. Create a wallet for each cash account, bank account or credit card. Wallet balances are opening balances plus recorded movements; they are not live bank balances. A negative credit-card wallet can represent money owed. Opening balances apply before the first recorded transaction.

Choose a month, wallet and currency to inspect the dashboard and transactions. The first view uses the latest month in the ledger. Search or category/type filters narrow the displayed results. Income minus expenses is the reported net; transfers, adjustments and entries awaiting review are excluded. Wallet balances include the entire recorded history and opening balances, regardless of the month filter.

Use **Import history** to select a Money Lover export. Comma-separated UTF-8 and tab-separated UTF-16 files are supported, with columns `Id`, `Date`, `Category`, `Amount`, `Currency`, `Note`, `Wallet`. Money Lover dates use day/month/year. Review the date range, wallets, totals, duplicate count and errors before confirming. Invalid files are not partially imported. Reimporting the same unchanged source skips records already imported; repeated transactions within a source file are preserved. A changed source row may be a new entry, so inspect the preview when importing corrected exports.

Detailed XLSX exports are also supported. Only the `Transactions` sheet is imported; the `Income` and `Expense` sheets are summary reports and are not extra transactions. The importer preserves `With`, `Event`, `Members` and `Exclude from report`. Excluded entries still affect wallet balances but do not contribute to income/expense reports. Importing the richer workbook after a matching CSV enriches its metadata instead of duplicating the ledger. Prefer the detailed workbook when both are available.

Manual edits to report exclusions or people/event metadata are protected when a source is imported again; the preview identifies protected matches. Renaming a wallet keeps its source import association. CSVs exported by this app identify their original transactions, so importing the same export into the same ledger does not add manual transactions or transfers twice. A CSV report does not contain wallet opening balances; use the full database backup for recovery.

Ambiguous card settlements, debt and investment entries are marked **Review**. Filter to these entries and edit their classification after checking the source. A statement cannot reliably identify every transfer or repayment from category names alone. Review categories and notes before relying on income/expense totals. Do not create a linked transfer for an imported pair unless its existing legs have been reconciled; doing both would count the wallet movement twice.

Use a linked transfer to move money between two wallets in the same currency. Cross-currency conversion is not automatic. Reports never add different currencies together. The ledger uses two decimal places per currency.

Accounting saves in `local.db` and survives workbook replacement. **Save to Master Data** and workbook exports do not include this ledger. Use Accounting's CSV export for transaction reports and **Export all data** for a complete backup with wallet settings and history.

## Find and protect your data

Use **File → Open data folder** to find the active location. New Windows installations use `%APPDATA%\finance-command-center`. An existing 1.4.1 custom folder remains active if it contains the database; 1.4.2 does not relocate it automatically.

The folder contains `local.db`, the default `Ref File/` workbook folder, `backups/`, logs and desktop settings. A workbook you choose elsewhere stays at its chosen location. A folder synchronized by OneDrive or another service follows that service's settings; the app does not manage cloud synchronization.

Keep export ZIPs private: they include financial data and local paths. The app keeps rolling automatic backups, so they are not a substitute for separate backups you retain yourself. Close the app before making a manual folder copy; copy the complete folder rather than only a database file while the app is running.

## Recover or move to another computer

There is no automatic restore wizard. Preserve the current installation before restoring anything.

1. Quit the app on both computers. Keep an untouched copy of the entire current data folder and the chosen workbook.
2. Extract a known-good export to a separate recovery folder. Keep the ZIP unchanged. Confirm the backup's app/schema version before using it with an older app.
3. Install a compatible version on the destination computer, launch once to identify its data folder, then quit.
4. Preserve the destination's complete data folder. Restore `local.db` from the export into a clean data folder, without mixing it with stale SQLite `-wal` or `-shm` files. Restore the workbook separately; the export places workbooks in `workbooks/`.
5. Start the app, choose the restored workbook in **Workbook & security**, and compare counts and key totals before making new edits. The database may still reference the old computer's workbook path until you change it.

For schema rollback, use a database backup compatible with the older version; installing an old executable does not undo a schema change. A backup also restores its saved PIN settings.

**Forgotten PIN:** do not delete `local.db`. Quit and preserve the entire data folder first. There is no built-in PIN recovery. A known-good backup from before the PIN was enabled can be inspected in a separate recovery installation; it will lack later edits. If needed, ask the maintainer for recovery guidance using the app version and a description only. Never upload your database, workbook, PIN or export to a public issue.

## Update safely

Export a backup, close the app and download the newer Windows installer from [Releases](https://github.com/scott-kj/finance-command-center/releases). Read its migration notes, check the checksum and install. **Help → Check for updates…** requests release metadata; when an update is available, **Open downloads** opens GitHub Releases. Downloading and installation are manual. Confirm the version in **Help → About** and verify your data after restarting.

Uninstalling the Windows application preserves its data folder. Back up first anyway, especially before moving or deleting any remaining files yourself.

## Limits and privacy

- This is a local, single-user desktop tool. Do not expose its Next.js server or API to the internet or a shared network.
- The optional PIN limits in-app access and edits; it does not encrypt files. A person or program with filesystem access may read them.
- Only a supported broker-summary spreadsheet layout is parsed. There is no general broker integration or automatic market-price feed.
- Tax estimates reflect implemented formulas and entered assumptions. Confirm applicable rules for the tax year independently before filing or making tax decisions.
- Projections, allocation suggestions and stress tests are assumption-driven calculations, not forecasts or promised returns.
- The repository and template contain sample material. Keep real data, screenshots, logs and exports out of public issues and pull requests.

For troubleshooting, see the [detailed guide](USER_GUIDE.md#troubleshooting). Include your version and reproducible steps in an issue; use invented data.
