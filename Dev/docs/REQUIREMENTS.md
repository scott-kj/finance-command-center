# Requirements specification

Software requirements for Finance Command Center for version 1.4.2 (desktop). This document describes the current feature set only; history is in [../CHANGELOG.md](../CHANGELOG.md) and [../VERSIONS.md](../VERSIONS.md).

## 1. Purpose and scope

A single user maintains one Excel workbook, `Reference_Data_Master.xlsx`, describing their properties, rent collections, assets and liabilities, monthly cash-flow schedule, insurance policies, tax allowances, milestones, assumptions and broker holdings. The application imports that workbook into a local SQLite database, computes the figures in [FORMULAS.md](FORMULAS.md) (balance sheet, cash flow, real-estate NOI / DSCR / valuation, insurance adequacy, Thai personal income tax, deterministic projections, investment integrity, a Monte Carlo cash-flow forecast and a surplus-deployment suggestion) and presents them in seven dashboard pages plus a setup area. The application runs entirely on the user's computer.

Out of scope: multi-user access, cloud sync, bank or broker API connections, transaction-level bookkeeping, authoritative tax filing.

## 2. Actors and environment

- **Owner** — the only user; may view, edit and export everything.
- **Platforms** — Windows x64 is the public release target. macOS/Linux packaging is experimental. Development and CI use Node 22.
- **Data** — new Windows profiles use the OS app-data folder; an existing 1.4.1 custom profile is retained if it has a database. Development uses `Dev/` unless `APP_DATA_DIR` is set. The chosen workbook may live elsewhere.

## 3. Functional requirements

### 3.1 Data intake and editing
- FR-1 The app shall import `Reference_Data_Master.xlsx` with the nine managed sheets `Properties`, `Invoice_Fees`, `Assets_Liabilities`, `Transactions`, `Insurance_Policies`, `Tax_Deductions`, `Milestones`, `User_Assumptions`, `Investment_Portfolio`; unknown sheets and columns are preserved when writing back.
- FR-2 Every row shall be validated; a workbook with any row-level error (including duplicate ids) shall be rejected as a whole and the errors reported with sheet and row.
- FR-3 Import shall replace the input tables atomically (one transaction) and record the import in `sync_log`.
- FR-4 The user shall be able to choose which workbook file the app uses (native file picker); the path is persisted. On first launch with no workbook the app shall offer an existing workbook or the bundled template.
- FR-5 When `Investment_Portfolio_Summary.xlsx` exists next to the master workbook and is newer than the last sync, the app shall import its holdings on start and on demand (with a force option), keep the user-maintained `name` / `industry` / `notes`, update the linked asset rows, and rewrite only the `Investment_Portfolio` sheet.
- FR-6 Rows of the eight editable tables shall be editable in the app (create, update, delete) with field validation; the grid shall offer per-column sort, free-text search and per-column filters (plus Month on the ledger and Year on rental collections); edits trigger a recompute.
- FR-7 Growth rate shall be entered as a percentage (5 = 5 %); decimal values from older workbooks shall keep working.
- FR-8 "Save to Master Data" shall write all managed sheets back to the workbook, taking a timestamped backup first and writing atomically; it shall report clearly when the workbook is locked by Excel or OneDrive.
- FR-9 The app shall export the current data as a workbook and as a zip archive (`local.db`, workbooks, recent backups, manifest).
- FR-10 The profile (name, ages, targets, inflation, market return, valuation weights) shall be editable in the app.

### 3.2 Calculations (see FORMULAS.md)
- FR-11 Balance sheet: totals, net worth, debt-to-asset, equity multiplier, liquidity tiers, allocation with and without real estate, concentration / HHI, overall and holdings yield, weighted cost of debt; income-property values come from `Properties`.
- FR-12 Monthly cash flow for the reference month with carried recurring rows; property rent / mortgage schedules override ledger rows.
- FR-13 Real estate per unit: collections with rent / utilities split, occupancy / vacancy, NOI, DSCR, cap rate, LTV, debt yield, cash-on-cash, blended valuation with user weights; collections by period for the history chart.
- FR-14 Insurance: cover, need, gap, ratio, premium burden, deductible premium, maturing policies.
- FR-15 Tax Planning: Thai progressive PIT estimate for the latest tax year with expense deductions, capped allowances, marginal / effective rates, headroom and per-row utilisation.
- FR-16 Projections: a deterministic nominal and real net-worth path to retirement from one shared `simulateNetWorth` function; GPF and DCA projections; GPF rate resolved from the Retirement asset with the source reported; freedom-target progress and required CAGR.
- FR-17 Investment integrity: holdings linked to asset rows and ledger DCA rows by symbol, brokerage-cash check, industry exposure with HHI, and the corresponding warning codes.
- FR-18 Monte Carlo: a 10,000-path, 36-month cash-flow simulation producing P10 / P50 / P90 surplus, VaR / CVaR 99 and a cash-buffer recommendation, run by the nightly job and stored.
- FR-19 Surplus deployment recommendation from DSCR, cost of debt, tax headroom and month of year.
- FR-20 The baseline invariants in §6 shall hold for the documented baseline fixture.

### 3.3 Presentation
- FR-21 Pages: Command Center (sections 00–03 with the net-worth simulator), Cash Flow, Asset & Liability, Real Estate Portfolio (with the rent-collection history chart), Investments (allocation, equity holdings, retirement projection with simulator), Insurance, Tax Planning, User Setup (Upload, Edit records, Profile & simulations, Data quality, Workbook & security).
- FR-22 What-if simulators (net-worth, retirement, Simulation studio) shall run in the browser from the snapshot's own parameters and persist nothing.
- FR-23 Data-quality warnings from the engine shall be visible (count on the Data quality tab, list there, top notes on the pages they affect).
- FR-24 Startup problems shall be shown as an in-app banner with a pointer to the log file, never as a crash.
- FR-25 The in-app Help shall render the user guide (English and Thai).
- FR-26 The UI shall offer dark and light colour schemes; the choice persists in the browser and in the database.

### 3.4 Desktop shell
- FR-27 Single instance; the window remembers size and position.
- FR-28 Native menu with File (open workbook, data folder, export, user setup, quit), Edit, View (pages, reload, zoom, dev tools in development only), Window, Help (guides, updates, logs, about).
- FR-29 Optional PIN lock: set / change / remove in-app; when enabled the app shows an unlock screen on launch and rejects mutations until unlocked; five failures → five-minute lockout.
- FR-30 Graceful shutdown: running job completes, SQLite closes cleanly.
- FR-31 Explicit update check via `electron-updater` using GitHub release metadata; downloads and installation are manual.

### 3.5 Data safety
- FR-32 `local.db` shall be backed up before any schema migration; the workbook before any master write and any `Investment_Portfolio` rewrite; at most 30 copies per file kept.
- FR-33 Schema migrations shall be versioned (`app_meta.schema_version`), append-only and idempotent.
- FR-34 Logs shall rotate (daily / 5 MB, 14 files) and never contain PIN values.
- FR-35 The repository shall contain no personal data (`local.db`, `Ref File/`, `backups/`, `logs/` are ignored).

## 4. Non-functional requirements

- NFR-1 **Offline**: core financial features work offline; fonts are bundled. Explicit update checks and opening external links use the network. Installing dependencies and building may require network access.
- NFR-2 **Performance target**: responsive local calculations for ordinary personal workbooks. Measure API and simulation timings on representative hardware before publishing performance claims.
- NFR-3 **Privacy**: the database is local; a selected workbook can live outside APP_DATA_DIR. Exports are explicit and unencrypted. The Windows installer preserves the data folder during uninstall.
- NFR-4 **Packaging**: build a per-user Windows x64 NSIS installer from a clean checkout and smoke-test it. macOS/Linux targets require separate validation before support is claimed.
- NFR-5 **Quality gates**: `typecheck`, `lint`, `test`, `verify:baseline`, `audit:unused` pass in CI; no `any` in `src/`; every exported domain / server function documented; the layer rules in ARCHITECTURE.md hold.
- NFR-6 **Localisation**: UI labels bilingual (English primary, Thai secondary); user guide in English and Thai; Thai typography via the bundled Prompt font.
- NFR-7 **Accessibility targets**: keyboard navigation, adequate touch targets and legible contrast in both themes. These requirements are not an independent conformance certification.

## 5. Interfaces

HTTP (loopback only, JSON `{ success, data?, error?, timestamp }`); the full list with methods and PIN gating is in [MODULES.md](MODULES.md#api-routes).

| Route | Purpose |
|---|---|
| `/api/health` | bootstrap state, version, schema version, first-run flag, log file, job counts |
| `/api/portfolio/unified` | full engine snapshot + summary + recommendation |
| `/api/kpis` | cached KPI row / queue recompute |
| `/api/setup/{upload, first-run, records, profile, template, export, export-all, write-master, diff-master, workbook, theme}` | intake, editing, workbook management, theme |
| `/api/setup/investments/{sync, import, reconcile}` | broker-summary sync, sheet import, asset reconcile |
| `/api/auth/{status, unlock, lock, pin}` | PIN lock |

Desktop IPC: `desktop:pickFile`, `desktop:openDataFolder`, `desktop:appVersion`.

## 6. Baseline invariants (acceptance)

The synthetic baseline in `tests/fixtures/baseline.ts`, tested by `tests/baseline.test.ts` and `npm run verify:baseline`, covers:

- Gross-rent coverage of mortgage payments.
- Net rental cash flow.
- Total property market value and outstanding loan balance.
- Equity as market value minus debt.
- Monthly liquid surplus after outflows and investment contributions.
- Conservation of surplus across the allocation split.

Expected values are computed from the invented fixture inputs. The synthetic workbook fixture must also reconcile through the import path in `tests/workbook-reconcile.test.ts`.
