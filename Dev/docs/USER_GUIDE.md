# Finance Command Center — User guide

Finance Command Center is a desktop app that reads your `Reference_Data_Master.xlsx` and shows your net worth, monthly cash flow, balance sheet, rental-property performance, investment portfolio, insurance cover, an estimate of your Thai personal income tax and a net-worth projection you can experiment with. Core calculations work offline. Version 1.4.2 uses the normal Windows app-data folder for new users and retains an existing 1.4.1 custom folder when it contains a database. Start with the [handbook](HANDBOOK.md) for a shorter walkthrough.

Contents: [Install](#install) · [First run](#first-run) · [The master workbook](#the-master-workbook) · [User Setup](#user-setup) · [Dashboard pages](#dashboard-pages) · [Light and dark mode](#light-and-dark-mode) · [Backups, export and where data lives](#backups-export-and-where-data-lives) · [Updating](#updating) · [Uninstalling](#uninstalling) · [Troubleshooting](#troubleshooting)

## Install

Download the Windows x64 installer from [GitHub Releases](https://github.com/scott-kj/finance-command-center/releases), read its release notes and compare its SHA-256 with the published checksum. Run the installer and launch the app from its shortcut; installation is per user.

Builds are unsigned unless the release says otherwise. Windows may show a publisher warning. Review the source and your device policy before proceeding; a checksum verifies file integrity, not publisher identity. macOS and Linux build configurations are experimental and are not supported installation targets in this release.

See the [handbook installation steps](HANDBOOK.md#install-and-open).

## First run

The first time you start the app it asks how to set up your data:

- **Use my existing workbook** — pick the `Reference_Data_Master.xlsx` you already keep (a OneDrive folder is fine). The file stays where it is; the app reads it and, when you press *Save to Master Data*, writes back to it.
- **Start from the template** — creates a workbook with sample rows inside your data folder. Open it in Excel, replace the sample rows (their ids start with `sample-`) and upload it, or edit rows in *Edit records*.

After the import the Overview opens. You can switch workbook at any time in *User Setup → Workbook & security* or with *File → Open master workbook…*.

## The master workbook

`Reference_Data_Master.xlsx` has nine managed sheets. Column names must match the template exactly; extra columns and extra sheets are preserved when the app writes the file.

| Sheet | One row per… | Key columns |
|---|---|---|
| `Properties` | income property (condo unit) | `unit_number` (title deed), `room_number` (physical room used by invoices), `market_value`, `outstanding_loan`, `monthly_rent`, `monthly_mortgage` |
| `Invoice_Fees` | room and month (`YYYY-MM`) | `room_number`, `period`, `amount` (invoice total), optional `rent_amount` / `utilities_amount` when itemised, `status` (Paid / Partial / Pending / Vacant) |
| `Assets_Liabilities` | balance-sheet line | `type` (Asset / Liability), `category` (Cash, Investment, Retirement, Gold, Cooperative, Real Estate, …), `value`, `interest_rate` (% p.a.), `growth_rate` (% p.a.) |
| `Transactions` | monthly schedule line for ONE reference month | `type` (Income / Expense / Investment / Transfer), `category`, `amount` (expenses negative), `recurring` |
| `Insurance_Policies` | policy | `type`, `coverage`, `annual_premium`, `status`, `tax_deductible` |
| `Tax_Deductions` | allowance per tax year | `tax_year`, `category`, `amount` (contributed), `max_deductible` (ceiling), `claimed` |
| `Milestones` | net-worth milestone | `target_year`, `target_age`, `target_net_worth`, `status` |
| `User_Assumptions` | field / value pairs | name, ages, targets, inflation, market return, valuation weights |
| `Investment_Portfolio` | fund / stock / cash wallet | written by the app from the broker summary; editable in *Edit records → Investment portfolio*; carries the `industry` column |

Rent and mortgage rows in `Transactions` are advisory — the schedule always comes from `Properties`. A blank template can be downloaded from *User Setup → Upload workbook*.

## Accounting

The **Accounting** page records actual daily transactions in a separate local ledger. It provides income, expense and net totals, monthly trends, spending by category, a searchable transaction table and wallets. The latest recorded month opens by default. Change month, wallet, currency or the table filters to inspect history.

Create wallets and set opening balances before the first recorded transaction. Add or edit income, expenses, transfers and adjustments. Linked transfers affect both wallets and require a shared currency; they do not count as income or spending. Wallet balances cover all recorded dates. Reports show one currency at a time without automatic conversion.

Choose **Import history**, select a Money Lover CSV/TSV export and review its preview before confirming. The importer supports UTF-8/UTF-16, Thai text and day/month/year dates, preserves repeated source transactions and skips unchanged records already imported. Invalid files must be corrected before importing. Uncertain payments, debt and investment movements enter **Review**, affecting wallet balances while excluded from income/expense totals. Filter to Review and edit each classification after checking the source.

CSV export contains the selected transaction report; linked transfers export both wallet legs. Full backup/export includes the database and wallet settings. Accounting does not change the Cash Flow planning schedule, net-worth figures or tax estimates, and is not written into the master workbook. See the [daily accounting workflow](HANDBOOK.md#daily-accounting-and-historical-imports).

For detailed XLSX exports, the importer reads `Transactions` and preserves people, event, members and the source's **Exclude from report** flag. Summary sheets are not imported as transactions. Matching CSV entries receive the extra metadata without duplicate rows. Use the exclusion checkbox when editing a transaction to control reporting independently of its wallet movement.

## User Setup

Open **Setup & roadmap** in the sidebar to reach User Setup.

Five tabs. The optional PIN displays an unlock screen and gates edits. It is not file encryption or a network security boundary.

### Upload workbook
Drag the workbook onto the drop zone (or click it). Every row is checked first; if any row has an error nothing is imported and the errors are listed with sheet and row number. On success the counts per sheet are shown and every page refreshes. The panel also offers the blank template and an export of the current data as a workbook.

### Edit records
Eight tables: **Properties**, **Rental collections**, **Assets & liabilities**, **Monthly ledger**, **Insurance policies**, **Tax deductions**, **Milestones** and **Investment portfolio**. Click *Edit* on a row to change it, *+ Add row* to create one, *Delete* (then *Confirm delete*) to remove it. Every change is validated, saved to the database and recomputed immediately. The database is the working copy — press **Save to Master Data** to write all nine sheets back to the workbook (a backup of the previous file is taken automatically).

**Finding rows.** Click a column header to sort (again for descending, a third time to clear). The search box matches any visible column; the filter drop-downs narrow by category, type, status, unit and other list-type columns. The Monthly ledger also gets a *Month* filter and Rental collections a *Year* filter. Sorting, searching and filtering only change what is displayed; *Add*, edit and delete always act on the underlying rows.

**Assets & liabilities — growth rate.** *Growth rate (% p.a.)* is typed as a percentage: `5` means 5 % a year (older workbooks holding `0.05` still work). When a row has no growth rate the app uses its *interest rate* instead (deposits, GPF, cooperative shares); the Investments page shows which one was used. Leave both blank for an asset you do not expect to grow.

**Investment portfolio — broker summary sync.** Put `Investment_Portfolio_Summary.xlsx` (the report exported by your broker) in the same folder as the master workbook. On every start, and when you press **Sync from summary** (*Re-sync from summary* forces it), the app imports its holdings when the file is newer than the last sync, replaces the Investment portfolio rows and rewrites only the `Investment_Portfolio` sheet. **Import from master** reloads the rows from the workbook's `Investment_Portfolio` sheet instead (after editing that sheet by hand in Excel). After every sync the linked Assets & liabilities rows are updated to the new market values (see *Data quality → Investment links*).

**Investment portfolio — Industry / sector.** A free-text column (for example *Technology*, *Semiconductors*, *Broad market*) that feeds the *Holdings by industry* chart on the Investments page. The broker file does not carry it, so what you type survives every sync; it is written to the `Investment_Portfolio` sheet as an `industry` column and read back on import. Cost, market value and P/L columns are computed and cannot be edited.

### Profile & simulations
Your name, ages, retirement target, passive-income target, inflation, expected market return and the three real-estate valuation weights (they must sum to 1). Saving recomputes every page.

Below it is the **Simulation studio**, which never saves anything:

- **Roadmap & trajectory** — your milestones from the workbook, then a deterministic net-worth trajectory with sliders for target retirement age, monthly contribution to investments, assumed market return and inflation. It reports the nominal and inflation-adjusted net worth at retirement and the age at which the long-term target is reached.
- **Stress test & surplus** — a *Real-estate DSCR stress test* (vacancy rate, maintenance reserve, mortgage-rate shock → stressed DSCR, NOI and net cash flow with a Comfortable / Adequate / Tight / Negative label) and a *Monthly surplus allocation* that splits your liquid surplus between investing, mortgage prepayment and a cash buffer over a chosen horizon, showing the investment value, interest avoided and buffer built.

### Data quality
Notes raised while computing your figures, grouped by severity (errors, warnings, notes), the **Investment links** panel, and the *Workbook ↔ website database* comparison, which counts rows per table on both sides and offers *Write website → workbook* (the same action as *Save to Master Data*).

**Investment links.** The same money appears in three places — the `Investment_Portfolio` holdings, the `Assets_Liabilities` row that carries it on the balance sheet, and the DCA row in the monthly ledger. The app links them by symbol: an asset row or ledger row whose name mentions the holding's symbol (for example *K-ASIAX* or *SCBNDQ(A)*) belongs to that holding. The panel lists every holding with its linked rows and the value difference, the totals (Σ linked asset rows, Σ portfolio, difference, monthly DCA) and raises notes such as `HOLDING_WITHOUT_ASSET_ROW` (the holding is missing from net worth), `HOLDING_VALUE_MISMATCH` (the two values disagree), `ASSET_WITHOUT_HOLDING`, `DCA_WITHOUT_HOLDING` and the brokerage-cash equivalents. Press **Sync assets from portfolio** to copy the portfolio's market value and cost into the linked asset rows. Unlinked rows are never invented — add an Investment asset row whose name contains the symbol, or fix the name, and the link appears.

**Rent vs utilities.** Invoice totals normally exceed the contract rent because electricity, water and internet are billed on the same invoice. A total at or above the contract rent is read as rent plus pass-through utilities, so `COLLECTION_VS_CONTRACT` appears only when an itemised rent differs from the contract or the total falls short. `UTILITIES_IMPLAUSIBLE` flags an invoice more than half the rent above the contract — usually a double payment or a typo; itemise `rent_amount` / `utilities_amount` on the row if the amount is right.

### Workbook & security
- **Master workbook** — the path, whether the file exists and when it was modified; *Choose workbook…* opens a native file picker; *Back to default location* returns to `Ref File/` inside the data folder; *Open data folder*; *Export all data (.zip)*.
- **PIN lock** — optional 4–12-digit PIN. When enabled the app shows an unlock screen every time it starts and refuses edits until unlocked; the lock button in the top bar locks immediately. Five wrong attempts pause unlocking for five minutes. The PIN is stored as a salted hash; it does not encrypt files. If you forget it, preserve the complete data folder and follow the [recovery guidance](HANDBOOK.md#recover-or-move-to-another-computer). Do not delete the database.

## Dashboard pages

Every page reads the same figures, so a number is identical wherever it appears. The *Reload* button next to the data-source badge forces a refresh.

### Overview
A summary of your position followed by three numbered sections, each with a one-line explanation under its title.

- **Your position today** — net worth with a leverage badge, a composition bar (liquid / semi-liquid / property, with the part claimed by debt shaded), a 10-year net-worth sparkline, progress to the long-term target and the required growth rate, then the four numbers that decide the month: monthly liquid surplus, liquidity runway (months of outflow covered by cash), property DSCR and net rental cash flow. Data-quality notes that affect these figures follow.
- **01 Where capital sits** — asset allocation by category with an *Ex-real-estate mix* bar and the overall / investable yields, and **Projected net worth vs target** with the **Simulate** panel (below).
- **02 This month's cash** — where the inflow comes from, a *Where it goes* bar (inflow → outflow → DCA → surplus) and the suggested deployment of the surplus as meters (cash reserve, mortgage prepayment, tax-shield top-up, market DCA). The suggestion is a rule-based heuristic, not advice.
- **03 Property portfolio** — one card per unit with the same figures as the Real Estate page and a 12-month collection sparkline against the contract rent.

**Simulate.** The projection chart starts from your data. Press *Simulate* to open sliders for market return, real-estate growth, inflation, monthly DCA, monthly GPF contribution, GPF return, extra monthly debt repayment, annual contribution growth (salary progression applied to DCA and GPF), horizon and the net-worth target. The chart then shows the scenario against the baseline, the target line and the year the target is reached; each slider notes the value from your data. Nothing is saved — *Reset to data* returns to the baseline and your profile assumptions are unchanged.

### Cash Flow
Inflow / outflow / surplus for the reference month (the latest month in the ledger) with the savings rate and liquid surplus rate; composition by category (income engines, expense breakdown); the real-estate contribution (contract rent, mortgage expense, net rental cash flow); and the transaction ledger with type filters. Rows marked *superseded* are rent or mortgage lines replaced by the property schedule; *carried* rows are recurring items brought forward from an earlier month; *derived* rows are the rent and mortgage lines generated from `Properties`.

### Balance sheet
Totals (assets, liabilities, net worth, liquid runway, debt-to-asset, equity multiplier, category concentration, weighted average cost of debt), the three liquidity tiers, allocation by category, and the asset and liability tables with rates and notes. Income properties are carried at the `Properties` market value; a mismatching asset row raises `PROPERTY_VALUE_MISMATCH`.

### Real estate
Portfolio totals (market value, debt, equity share, monthly net), then one card per unit with market value, loan, equity, rent, mortgage, DSCR, cap rate, LTV, occupancy and the latest collection versus contract. Below, the **rent collection history**:

- a line chart with one line per room, an *All rooms (total)* line and an optional *Contract rent* line;
- the *Invoice total* / *Rent only* switch (rent only strips the utilities part);
- room chips to show or hide rooms;
- period presets (all time, last 12 or 24 months, this year, a calendar year) and a from / to month;
- the collection table with rent and utilities itemised per invoice.

### Investments
A header strip (liquid cash, semi-liquid holdings, monthly investing, savings rate and **Overall yield p.a.** — the value-weighted expected return of everything you own: income properties at their gross rental yield, other assets at their growth or interest rate; the holdings-only figure excludes real estate) followed by three sections:

- **01 Allocation by category** — meters and a doughnut of your non-real-estate assets, and the *All holdings* table of every balance-sheet row with its effective growth p.a. and source, a *Portfolio P/L* column for rows linked to a broker holding, and category chips to filter it.
- **02 Stock, Equity & Fund** — the Investment Portfolio funds and stocks: invested value, cost basis, unrealised P/L, funds vs stocks and the monthly DCA that feeds them; a sortable table (symbol, units, average cost → price, cost, market value, weight, P/L with an inline bar, DCA per month, linked asset row); the *Weight* panel with each holding's share; and *Holdings by industry* with the top industry and an HHI concentration score.
- **03 Retirement projection** — GPF balance and contribution, non-GPF DCA, the projected total in N years (nominal and in today's money) with sparklines; the GPF panel shows the rate used and its source (the Retirement asset's growth rate, else its interest rate, else the 7.25 % default); the DCA panel; the *Monthly DCA schedule* with a GPF / DCA badge per ledger row; and the **Retirement simulator** (horizon, GPF contribution and return, monthly DCA, market return, inflation, contribution growth) with a chart and a 5-year table. Like the Command Center simulator it saves nothing.

### Insurance
Life & critical-illness cover versus the coverage need, the gap and ratio, total annual premium, premium burden, tax-deductible premium and property cover; a coverage map by policy type; policies maturing within 12 months; and the policy table.

### Tax Planning
Estimated personal income tax for the latest tax year in `Tax_Deductions`: estimated tax, effective and marginal rate, allowance headroom; the computation ladder (income → expenses → allowances → taxable income → tax); bracket position with the room to the next bracket; and utilisation meters for every deduction with unclaimed headroom highlighted. It is an estimate for planning, not a filing.

## Light and dark mode

The app opens in dark mode. The sun / moon button in the top bar is available at every window width and switches to light mode and back. Both themes use translucent glass panels, with an opaque fallback when transparency is unavailable. The choice is remembered on this computer and in the database, so it survives a cleared browser profile, and charts redraw in the new colours immediately.

## Backups, export and where data lives

Use *File → Open data folder* to find the active location. New Windows installs use `%APPDATA%\finance-command-center`. Version 1.4.2 keeps an existing 1.4.1 custom data folder when it contains `local.db`; it does not automatically relocate the data. A selected workbook can live elsewhere. Cloud-synchronized folders follow the synchronization service's settings.

- `local.db` — the database (working copy of your data).
- `Ref File/Reference_Data_Master.xlsx` — default workbook location (unless you chose another file); `Investment_Portfolio_Summary.xlsx` — optional broker export, looked for next to the master workbook.
- `backups/` — automatic copies: the database before every app upgrade that changes the schema, the workbook before every *Save to Master Data* and every sync that rewrites the `Investment_Portfolio` sheet (the last 30 of each are kept).
- `logs/` — `app-<date>.log` (application log), `server.out.log` (server output, desktop only).
- **Export all data** (*Workbook & security* or *File → Export all data…*) — a zip with the database, the workbooks, recent backups and a manifest. Treat this ZIP as private. Before moving or restoring data, preserve the complete current folder and follow the [handbook recovery steps](HANDBOOK.md#recover-or-move-to-another-computer). Do not mix a restored database with stale WAL/SHM sidecars.

## Updating

Export a backup and close the app before installing a new Windows version. Read the release's migration notes. The data folder is retained; if a schema step is needed the app backs up the database before applying it.

*Help → Check for updates…* requests GitHub release metadata. When an update is available, **Open downloads** opens the release page for manual download and installation. There is no automatic downloading or installation. *Help → About* shows the installed version. See [VERSIONS.md](../VERSIONS.md).

## Uninstalling

On Windows, use *Settings → Apps → Finance Command Center → Uninstall*. The app preserves its data folder. Keep a separate backup before removing any files yourself.

## Troubleshooting

| Problem | What to do |
|---|---|
| The app opens with "The app server could not start" | Open the data folder → `logs/server.out.log` and `app-<date>.log`. Common causes: another copy still running (Task Manager → end `Finance Command Center`), an antivirus blocking loopback ports, a database problem. Preserve the folder before any recovery; use the [handbook](HANDBOOK.md#recover-or-move-to-another-computer). |
| A yellow **Startup problem** banner | Startup finished but one step failed (for example the broker summary could not be read). The banner names the step and the log file; the rest of the app keeps working. |
| "The workbook is open in Excel or locked by OneDrive" | Close the workbook in Excel (and let OneDrive finish syncing), then press *Save to Master Data* again. The database already holds your change. |
| Upload rejected with row errors | Fix the listed rows in Excel (typical: text in a number cell, missing `id`, renamed sheet or column, dates not `YYYY-MM-DD`). Download the template to compare headers. |
| Numbers look wrong or stale | *User Setup → Data quality* explains every reconciliation. Check the reference month in `Transactions`, then *Upload workbook* again or press *Sync from summary* in Edit records. *Reload* on any page forces a recompute. |
| Property value differs between pages | `Properties.market_value` wins over the `Assets_Liabilities` row; `PROPERTY_VALUE_MISMATCH` names the row to fix. |
| A holding's value differs between the Investments page and the balance sheet | *Data quality → Investment links → Sync assets from portfolio*, or edit the asset row by hand. |
| Forgot the PIN | Do not delete the database. Quit, preserve the entire data folder and follow [recovery guidance](HANDBOOK.md#recover-or-move-to-another-computer). There is no built-in PIN recovery. |
| "Cannot find module '@libsql/win32-x64-msvc'" in `server.out.log` | The build predates the native-binding fix (1.0.1) — install a current build. |
| Where are the logs? | Data folder → `logs/`, or *Help → Open logs*. |
| Thai text shows boxes | The bundled Prompt font failed to load — reinstall the app; report the version and a redacted error excerpt, never the full private logs. |

## Privacy and calculation limits

The app is for local single-user use. Do not expose its API publicly. Files and exports are not encrypted by the PIN. Tax estimates and projections reflect the entered data and implemented assumptions, not live legal or market updates. Confirm applicable rules before tax decisions. Keep real financial records and unredacted screenshots out of public issues.
