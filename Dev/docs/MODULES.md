# Modules

Every screen reads one payload — `GET /api/portfolio/unified` — produced by the pure engine in `src/domain/engine/*` and assembled by `src/domain/snapshot.ts`. This page lists, per module, what it takes in, which engine function computes it, what it shows and which files are involved. Formulas are in [FORMULAS.md](FORMULAS.md); columns in [DATA_MODEL.md](DATA_MODEL.md); layers in [ARCHITECTURE.md](ARCHITECTURE.md).

| Module | Route | Page | Engine entry points |
|---|---|---|---|
| Command Center | `/` | `src/app/page.tsx` | `buildPortfolioSnapshot` (everything), `simulateNetWorth`, `yearTargetReached`, `optimizeCapitalAllocation` |
| Cash Flow | `/cashflow` | `src/app/cashflow/page.tsx` | `computeMonthlyCashflow` |
| Asset & Liability | `/assets-liabilities` | `src/app/assets-liabilities/page.tsx` | `computeBalanceSheet` |
| Real Estate Portfolio | `/portfolio` | `src/app/portfolio/page.tsx` | `computeRealEstate`, `splitInvoice` |
| Investments | `/investments` | `src/app/investments/page.tsx` | `computeBalanceSheet`, `computeProjections`, `computeInvestments`, `simulateNetWorth`, `calculateGPFProjection`, `calculateDCAProjection` |
| Insurance | `/insurance` | `src/app/insurance/page.tsx` | `computeInsurance` |
| Tax Planning | `/tax-planning` | `src/app/tax-planning/page.tsx` | `computeTaxEstimate`, `computeProgressiveTax` |
| User Setup | `/user-setup` | `src/app/user-setup/page.tsx` | `workbookToSnapshotInput`, `record-schemas.ts`, `finance-engine.ts` (Simulation studio), `computeInvestments` (Investment links) |
| User guide | `/guide` | `src/app/guide/page.tsx` | renders `docs/USER_GUIDE.md` / `USER_GUIDE.th.md` with `marked` |
| (legacy) | `/simulations` | `src/app/simulations/page.tsx` | redirects to `/user-setup` |

Shared plumbing: `src/components/AppShell.tsx` (sidebar, top bar, mobile nav from `src/components/layout/nav.ts`), `src/components/ClientProviders.tsx` (`PortfolioProvider`, `ThemeProvider`), `src/components/LockGate.tsx`, `src/components/SystemBanner.tsx`, `src/components/ui/PageState.tsx` (loading / empty / error states and the `WarningStrip`), `src/components/ui/DataSourceBadge.tsx` (source file, last import, *Reload*).

## Command Center

**Inputs** — the whole snapshot.

**Calculations** — `src/domain/snapshot.ts → buildPortfolioSnapshot` assembles every section; `liquidRunwayMonths = liquidCash ÷ grossOutflow`; `src/domain/engine/projections.ts → simulateNetWorth` produces the baseline path from `Projections.params` on the server and, in the browser, every what-if scenario (`yearTargetReached` for the target year); `src/domain/quant-allocator.ts → optimizeCapitalAllocation` turns DSCR, cost of debt, tax headroom and the calendar month into a surplus split. Badge bands (DSCR, LTV, savings rate, runway, leverage) come from `src/components/ui/tone.ts`.

**Outputs / components** —
- *00 Position today*: `src/components/dashboard/NetWorthHero.tsx` (net worth, leverage badge, `StackBar.tsx` composition with the debt-claimed overlay, 10-year sparkline, flush breakdown strip, target progress and required CAGR), `KpiGrid.tsx` (monthly liquid surplus, liquidity runway, property DSCR, net rental cash flow), `WarningStrip`.
- *01 Where capital sits*: `AssetAllocationChart.tsx` (doughnut, ex-real-estate mix bar, overall / investable yield), `WealthProjection.tsx` with `NetWorthSimulator.tsx` (Simulate panel: sliders on `Slider.tsx`, scenario vs baseline chart, target line, year reached; nothing persisted).
- *02 This month's cash*: `CashFlowBar.tsx` (inflow composition, *Where it goes* bar), `SurplusDeployment.tsx` (recommendation as `MeterRow`s).
- *03 Property portfolio*: `PropertyCard.tsx` per unit (spec grid, 12-month collection sparkline against contract rent).

**Files** — `src/app/page.tsx`, `src/components/dashboard/*`.

## Cash Flow

**Inputs** — `transactions` (sheet `Transactions`; one reference month, recurring rows carried forward), `properties` (rent and mortgage schedule).

**Calculations** — `src/domain/engine/cashflow.ts → computeMonthlyCashflow`: earned income by category, contract rent and mortgage from Properties (ledger rent/mortgage rows are advisory and marked `superseded`), living / insurance / other expenses, DCA, gross inflow and outflow, liquid surplus, savings rate, `scheduleRole` per ledger row, `scheduleCounts`, reconciliation warnings.

**Outputs** — inflow / outflow / surplus strip with savings-rate and liquid-surplus-rate badges (`surplusBand`), composition meters (income engines, expense breakdown), real-estate contribution (contract rent, mortgage, net), the ledger with type filters (All / Income / Expense / Investment / Transfer) and a deep link to *Edit records → Monthly ledger* (`/user-setup?tab=records&table=transactions`).

**Files** — `src/app/cashflow/page.tsx`.

## Asset & Liability

**Inputs** — `assets` (sheet `Assets_Liabilities`), `properties` (market values override the asset rows for income units).

**Calculations** — `src/domain/engine/balance-sheet.ts → computeBalanceSheet`: totals, net worth, debt-to-asset, equity multiplier, liquidity tiers, allocation (with and without real estate), concentration and HHI, overall and holdings yield, weighted average cost of debt, property reconciliation warnings; `liquidRunwayMonths` from the snapshot.

**Outputs** — totals strip, ratio strip (debt-to-asset with `leverageBand`, equity multiplier, HHI, cost of debt), liquidity-tier meters, allocation by category, asset table (value, rate, effective growth, notes) and liability table (balance, rate).

**Files** — `src/app/assets-liabilities/page.tsx`.

## Real Estate Portfolio

**Inputs** — `properties`, `rental_fees` (sheet `Invoice_Fees`, joined by room → unit → id suffix in `normalize.ts`), profile weights (`re_*_weight`), the stored `asset_valuation_models` row (cap rate and reserve the last quant run applied).

**Calculations** — `src/domain/engine/real-estate.ts → computeRealEstate` (per unit `computeUnitMetrics` / `computeUnitCollections`, exported helper `splitInvoice`): collections (months tracked, occupancy, trailing-12, latest vs contract, implied utilities), empirical vacancy with the default fallback, NOI, DSCR, cap rate, LTV, debt yield, cash-on-cash, blended valuation, portfolio aggregates, `collectionsByPeriod`.

**Outputs** — `src/components/portfolio/PropertyKPIBar.tsx` (portfolio strip; `dscrBadge` / `ltvBadge` wrap `tone.ts`), per-unit cards with DSCR / cap-rate badges and equity meter, `src/components/portfolio/RentalRevenueChart.tsx` (line chart: one line per room, *All rooms (total)*, optional *Contract rent*; *Invoice total* / *Rent only* measure; room chips; presets all / 12m / 24m / YTD / calendar year; from / to month), the sortable collection table with rent and utilities per invoice.

**Files** — `src/app/portfolio/page.tsx`, `src/components/portfolio/*`.

## Investments

**Inputs** — `assets` (non-real-estate categories), `transactions` (Investment rows), `investment_holdings` (sheet `Investment_Portfolio` incl. `industry`; replaced by `Investment_Portfolio_Summary.xlsx` when present and newer), `user_settings` (return, inflation, ages).

**Calculations** — `computeBalanceSheet` (`allocationExRealEstate`, `overallYield`, `holdingsYield`, per-asset `effectiveGrowthRate` + `growthSource`); `src/domain/engine/projections.ts → computeProjections` (GPF and DCA flows from the ledger, GPF rate with `gpfReturnSource`, `simulateNetWorth` baseline, `calculateGPFProjection`, `calculateDCAProjection`); `src/domain/engine/investments.ts → computeInvestments` (holding ⇄ asset ⇄ ledger links by symbol, brokerage cash, industry exposure with HHI, integrity warnings); `src/domain/holdings.ts → deriveHolding / portfolioTotals` (cost, market value, unrealised P/L in THB with FX).

**Outputs** — header strip (liquid cash, semi-liquid holdings, monthly investing, savings rate, overall yield with the holdings-only figure), then:
- *01 Allocation by category*: `src/components/investments/AllocationPanel.tsx` + `AllocationPie.tsx`, `HoldingsTable.tsx` (all balance-sheet rows, category chips, effective growth + source, *Linked* badge, *Portfolio P/L*).
- *02 Stock, Equity & Fund*: StatStrip (invested, cost basis, unrealised P/L, funds vs stocks, monthly DCA), `EquityHoldingsTable.tsx` (sortable: symbol, units, avg cost → price, cost, market value, weight, inline P/L bar, DCA/mo, linked asset), `WeightPanel.tsx`, `IndustryPanel.tsx` (pie + table, top industry, HHI).
- *03 Retirement projection*: `RetirementEstimate.tsx` (StatStrip with sparklines: GPF balance, GPF monthly, DCA monthly, projected in N years, in today's money), GPF panel with the rate source badge, DCA panel, `DcaSchedulePanel.tsx` (ledger Investment rows with GPF / DCA badges; `isGpfRow` matches `gpf|กบข`), `RetirementSimulator.tsx` (sliders → `simulateNetWorth` in the browser; chart and 5-year table).

**Files** — `src/app/investments/page.tsx`, `src/components/investments/*`; sync audit in `sync_log`.

## Insurance

**Inputs** — `insurance_policies` (sheet `Insurance_Policies`), cash flow (earned income, gross inflow), balance sheet (liabilities, liquid cash), real-estate market value.

**Calculations** — `src/domain/engine/insurance.ts → computeInsurance`: active policies (Active / Paid-Up), life & CI / property / health cover, coverage need (10 × annual earned income + liabilities − liquid cash), gap and ratio, property coverage ratio, total and tax-deductible premium, premium burden, policies maturing within 12 months.

**Outputs** — coverage strip with adequacy badges, premium strip, coverage map (tiles per type), maturing-soon list, policy table (provider, type, coverage, premium, status, maturity, deductible flag).

**Files** — `src/app/insurance/page.tsx`.

## Tax Planning

**Inputs** — `tax_deductions` (sheet `Tax_Deductions`; rows of the latest `tax_year`), cash flow (annualised earned income and contract rent).

**Calculations** — `src/domain/engine/tax.ts → computeTaxEstimate`: employment income less the 50 % expense deduction capped at ฿100,000; rental income less the 30 % standard expense; each allowance capped at its ceiling; `computeProgressiveTax` over `THAI_PIT_BRACKETS`; effective and marginal rate, bracket ceiling and room to the next bracket; per-row `used` / `headroom` / `utilisation`. The page lists the decorated rows individually with their category (`groupDeductionsByCategory` exists in the engine but is exercised only by tests).

**Outputs** — estimated tax, effective rate, marginal rate and allowance-headroom stats; computation ladder (income → expenses → allowances → taxable → tax); bracket position; deductions-utilisation meters per row with claimed / unclaimed state.

**Files** — `src/app/tax-planning/page.tsx`; tests `tests/tax-planning.test.ts`.

## User Setup

The only place data enters or leaves the app. Tabs and their code:

| Tab | Component | Routes |
|---|---|---|
| Upload workbook | `src/app/user-setup/components/ExcelUploadDropzone.tsx` | `POST /api/setup/upload`, `GET /api/setup/template`, `GET /api/setup/export` |
| Edit records | `DataGridEditor.tsx` with `grid/table-defs.ts` (fields, kinds, options per table), `grid/GridField.tsx` (cell editors), `grid/grid-utils.ts` (sort, search, filter helpers) | `GET/POST/PATCH/DELETE /api/setup/records`, `GET/POST /api/setup/investments/sync`, `POST /api/setup/investments/import`, `POST /api/setup/write-master` |
| Profile & simulations | `ProfileAssumptionsForm.tsx`, `SimulationStudio.tsx` (`src/domain/finance-engine.ts → simulateRetirementTrajectory`, `simulateDSCRScenario`, `simulateSurplusAllocation`, all in the browser) | `GET/PATCH /api/setup/profile` |
| Data quality | warnings grouped by severity (page), `InvestmentLinksPanel.tsx` (from `snapshot.investments`), `MasterSyncCheck.tsx` (workbook ↔ database row counts) | `POST /api/setup/investments/reconcile`, `GET /api/setup/diff-master`, `POST /api/setup/write-master` |
| Workbook & security | `WorkbookAndSecurity.tsx` | `GET/PUT /api/setup/workbook`, `GET /api/setup/export-all`, `POST/DELETE /api/auth/pin` |
| First run (`?firstRun=1`) | `FirstRunWizard.tsx` | `POST /api/setup/first-run` |

Deep links: `/user-setup?tab=records&table=<name>`, `?tab=assumptions`, `?tab=quality`, `?tab=workbook`.

## API routes

All routes are under `src/app/api`, declare `runtime = 'nodejs'`, answer `{ success, data?, error?, timestamp }` and, when mutating, call `requireUnlocked` first (marked **PIN** below). `/api/data/*`, `/api/quant/*` and `/api/jobs` were removed in 1.3.0; the UI never called them.

| Route | Methods | Purpose | Server code |
|---|---|---|---|
| `/api/health` | GET | bootstrap status and issues, version, schema version, first-run flag, data layout, log file, job queue counts | `src/server/bootstrap.ts`, `jobs/queue.ts`, `logger.ts` |
| `/api/portfolio/unified` | GET | the full `PortfolioSnapshot` + `summary` + `allocationRecommendation` | `src/server/portfolio.ts` |
| `/api/kpis` | GET, POST **PIN** | cached `kpi_snapshots` row (or live figures); queue a recompute | `src/domain/kpi.ts`, `jobs/index.ts` |
| `/api/setup/upload` | POST **PIN** | multipart workbook import; rejects on any row error | `src/domain/workbook.ts`, `src/db/persist-snapshot-input.ts` |
| `/api/setup/first-run` | POST **PIN** | register an existing workbook or import the template | `src/server/master-workbook.ts` |
| `/api/setup/records` | GET, POST, PATCH, DELETE **PIN** | rows of the eight editable tables | `src/domain/record-schemas.ts` |
| `/api/setup/profile` | GET, PATCH **PIN** | `user_settings` profile and assumptions | — |
| `/api/setup/template` | GET | blank template workbook download | `src/domain/template-workbook.ts` |
| `/api/setup/export` | GET | current data as `Reference_Data_Master_<date>.xlsx` | `src/server/master-workbook.ts` |
| `/api/setup/export-all` | GET | zip of `local.db`, workbooks, recent backups, manifest | `src/server/export-all.ts`, `zip.ts` |
| `/api/setup/write-master` | POST **PIN** | Save to Master Data (backup, rebuild nine sheets, atomic write) | `src/server/master-workbook.ts` |
| `/api/setup/diff-master` | GET | per-table row counts workbook vs database | `src/server/master-diff.ts` |
| `/api/setup/workbook` | GET, PUT **PIN** | current workbook path and status; choose a file or return to default | `src/server/master-workbook.ts`, `paths.ts` |
| `/api/setup/investments/sync` | GET, POST **PIN** (`?force=true`) | broker-summary status; import when newer (or forced), reconcile, rewrite the sheet | `src/server/investment-sync.ts` |
| `/api/setup/investments/import` | POST **PIN** | reload holdings from the workbook's `Investment_Portfolio` sheet | `src/server/investments.ts`, `src/domain/portfolio-sheet.ts` |
| `/api/setup/investments/reconcile` | POST **PIN** | push portfolio values into the linked asset rows | `src/server/investment-reconcile.ts` |
| `/api/setup/theme` | GET, PUT | colour scheme mirror (`user_settings.theme`) | — |
| `/api/auth/status` | GET | PIN enabled? session unlocked? | `src/server/auth.ts` |
| `/api/auth/unlock` | POST | verify PIN, issue session cookie (5 failures → 5-minute lockout) | `src/server/auth.ts`, `src/domain/pin.ts` |
| `/api/auth/lock` | POST | drop the session | `src/server/auth.ts` |
| `/api/auth/pin` | POST, DELETE | set / change (`{ newPin, currentPin? }`) / remove (`{ currentPin }`) the PIN — guarded by the current PIN rather than the session; setting one also unlocks the current session | `src/server/auth.ts` |

Desktop IPC (not HTTP): `desktop:pickFile`, `desktop:openDataFolder`, `desktop:appVersion` (`desktop/preload.ts`, `src/lib/desktop.ts`).
