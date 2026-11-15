# Formulas — every figure the engine produces

This document describes implemented formulas, not independently verified current tax rules or investment forecasts. All metrics are produced by the pure engine in `src/domain/engine/` from normalised inputs (`src/domain/normalize.ts`) and assembled into one `PortfolioSnapshot` by `src/domain/snapshot.ts`. Components format and lay out; they never compute money. Tests: `tests/engine.test.ts`, `tests/tax-planning.test.ts`, `tests/workbook-reconcile.test.ts`, `tests/investments-integrity.test.ts`, `tests/investments.test.ts`, `tests/calculations.test.ts`, `tests/monte-carlo.test.ts`, `tests/baseline.test.ts`.

Conventions: all money in THB as JavaScript numbers (no rounding inside the engine except where noted); all ratios are **decimals** (0.0315 = 3.15 %); a ratio whose denominator is zero is **`null`** (`safeDiv` in `engine/shared.ts`) and renders as "—"; rounding happens in `src/components/ui/formatters.ts` (`formatTHB` to the baht, `formatPct` to 1 dp by default).

Normalisation that every section relies on (`normalize.ts`): free-text asset categories map to the canonical buckets Cash / Investment / Retirement / Gold / Cooperative / Real Estate / Other (`Cash & Bank` → Cash, `Pension` → Retirement, `Investments` → Investment, …); liabilities are magnitudes; `toRateDecimal` accepts `3.15` or `0.0315` (anything > 1 is a percentage); `toGrowthDecimal` accepts `5` or `0.05` (|n| > 1 is a percentage, sign kept); `effectiveGrowthRate` = `growthRate` when ≠ 0, else `interestRate` when > 0, else 0, with `growthSource` ∈ {`growth_rate`, `interest_rate`, `none`} (always 0 / `none` for liabilities); an asset row is an income property when its id suffix or name matches a property's room / unit / id suffix (`matchAssetToProperty`); rental fees resolve to a property by room number → unit number → id suffix.

## 1. Balance sheet — `engine/balance-sheet.ts → computeBalanceSheet(assets, properties)`

| Field | Formula | Notes |
|---|---|---|
| `totalAssets` | Σ asset rows (type = Asset) **except** income-property rows + Σ `Properties.market_value` | A matched asset row is skipped and the property value used; mismatch > ฿0.5 → `PROPERTY_VALUE_MISMATCH`. A second row matching the same property → `DUPLICATE_PROPERTY_ASSET` (ignored). A property with no asset row is still counted (`PROPERTY_WITHOUT_ASSET_ROW`). |
| `totalLiabilities` | Σ `currentValue` of rows with type = Liability | magnitudes |
| `netWorth` | `totalAssets − totalLiabilities` | |
| `debtToAssetRatio` | `totalLiabilities ÷ totalAssets` | null when assets = 0 |
| `equityMultiplier` | `totalAssets ÷ netWorth` | null when netWorth ≤ 0 |
| `tiers` | `liquidCash` = Σ Cash; `semiLiquid` = Σ Investment + Retirement + Gold + Cooperative + Other; `illiquid` = Σ Real Estate | |
| `allocation[]` | per category: `value`, `count`, `weight = value ÷ totalAssets`, sorted by value desc | weights sum to 1 |
| `allocationExRealEstate[]`, `totalAssetsExRealEstate` | the same slices without Real Estate; `weight = value ÷ totalAssetsExRealEstate` where `totalAssetsExRealEstate = totalAssets − Σ Real Estate` | weights 0 when nothing but real estate |
| `overallYield` | `[Σ(effectiveGrowthRate × value) over non-property asset rows + Σ(monthlyRent × 12) over properties] ÷ totalAssets` | properties enter at gross rental yield × value = annual rent; null when totalAssets = 0 |
| `holdingsYield` | `Σ(effectiveGrowthRate × value) over non-real-estate asset rows ÷ totalAssetsExRealEstate` | null when no non-real-estate assets |
| `concentration` | the largest slice: `{ category, weight }` | |
| `hhi` | `Σ weight²` over `allocation` | (0, 1] |
| `weightedAvgCostOfDebt` | `Σ(interestRate × balance) ÷ Σ balance` over liabilities with rate > 0 | null when no interest-bearing debt |
| `liabilities[]` | `{ id, name, category, balance, interestRate }` sorted by balance desc | |
| `reconciledProperties[]` | `{ propertyId, assetId, assetValue, propertyValue }` per property | |

## 2. Monthly cash flow — `engine/cashflow.ts → computeMonthlyCashflow(transactions, properties, asOf)`

The Transactions sheet is a **monthly schedule**, not a history.

- `referenceMonth` = latest `YYYY-MM` present in the ledger (null when empty).
- Rows dated in that month are `current`. Recurring rows from earlier months are `carried` (newest occurrence wins) unless a row with the same `type|category|description` exists in the reference month → `CARRIED_RECURRING_ROWS` (info). Non-recurring earlier rows are `ignored` → `MULTI_MONTH_LEDGER` (info).
- Rent rows (category in {rental, real estate rent, rent} or description containing "rental income" / "rent inflow") and mortgage rows (category in {mortgage, real estate mortgage, mortgage & condo fees} or description containing "mortgage") are advisory: they stay in the ledger as `superseded` with `supersededBy` = the Properties total. `LEDGER_RENT_MISMATCH` / `LEDGER_MORTGAGE_MISMATCH` (warning) when the ledger sum differs from Properties by more than ฿0.5.
- One `derived` rent row and one `derived` mortgage row per property (dated the 1st of the reference month) are appended for display.

| Field | Formula |
|---|---|
| `salaryIncome`, `sideIncome`, `otherEarnedIncome`, `earnedIncome` | Σ Income rows (schedule rows, rent rows excluded) by category `Salary`, `Side Income`, the rest, and all |
| `grossRentalRevenue` | Σ `Properties.monthly_rent` |
| `mortgageExpense` | Σ `Properties.monthly_mortgage` |
| `netRentalCashFlow` | `grossRentalRevenue − mortgageExpense` |
| `livingExpenses`, `insuranceExpenses`, `otherExpenses` | Σ Expense rows by category `Living`, `Insurance`, the rest (mortgage rows excluded) |
| `dcaInvestments` | Σ \|amount\| of Investment rows |
| `grossInflow` | `earnedIncome + grossRentalRevenue` |
| `grossOutflow` | `livingExpenses + insuranceExpenses + otherExpenses + mortgageExpense` (DCA excluded — capital retained) |
| `liquidSurplus` | `grossInflow − grossOutflow − dcaInvestments` |
| `savingsRate` | `(liquidSurplus + dcaInvestments) ÷ grossInflow` |
| `liquidSurplusRate` | `liquidSurplus ÷ grossInflow` |
| `incomeLines[]` / `expenseLines[]` | per category `{ amount, share }` with `share = amount ÷ grossInflow` (or `÷ grossOutflow`), plus a `Rental (contract)` / `Mortgage` line from Properties, sorted desc |
| `scheduleCounts` | counts of `current`, `carried`, `superseded`, `ignored`, `derived` rows |

Snapshot-level: `liquidRunwayMonths = tiers.liquidCash ÷ grossOutflow` (`snapshot.ts`).

## 3. Real estate — `engine/real-estate.ts → computeRealEstate(properties, fees, assumptions, asOf)`

Assumptions (`DEFAULT_RE_ASSUMPTIONS`, overridable from the profile weights and the stored `asset_valuation_models` row): default vacancy 4.2 %, operating expense ฿600 per unit per month, maintenance reserve 5 % of gross rent, market cap rate 5.25 %, blended weights 0.4 / 0.4 / 0.2, minimum 6 months of history before empirical vacancy is used. Weights that do not sum to 1 are re-normalised (`RE_WEIGHTS_NOT_NORMALISED`). Fee rows with no property → `ORPHAN_RENTAL_FEES`.

### `splitInvoice(fee, contractRent)` → `{ rent, utilities, itemised, shortfall }`

```
itemised (rentAmount set):   rent = rentAmount;  utilities = utilitiesAmount ?? max(0, amount − rentAmount);  shortfall = max(0, contract − rentAmount)
un-itemised, amount ≥ contract (contract > 0):   rent = contract;  utilities = amount − contract;  shortfall = 0
un-itemised, otherwise:      rent = amount;  utilities = 0;  shortfall = max(0, contract − amount)
```

### Per-unit collections (`UnitCollections`)

| Field | Formula |
|---|---|
| `records` | the unit's fee rows, newest first |
| `monthsTracked`, `occupiedMonths` | count of records; count with status ≠ Vacant and amount > 0 |
| `occupancyRate`, `empiricalVacancyRate` | `occupied ÷ tracked`, `1 − occupied ÷ tracked` — null with no history (never assumed 100 %) |
| `totalCollected`, `trailing12Collected` | Σ amount over all records; over records within the last 12 calendar months of `asOf` |
| `latestPeriod`, `latestAmount`, `latestStatus` | from the newest record |
| `latestVsContract` | `splitInvoice(latest).rent − contractRent` (null when no record or latest is Vacant) |
| `latestIsItemised` | whether the latest record had `rentAmount` |
| `latestImpliedUtilities` | un-itemised latest record: `utilities` when > 0, else null |
| `totalUtilities`, `totalImpliedUtilities` | Σ utilities over itemised / over un-itemised non-vacant records |

### Per-unit metrics (`UnitMetrics`)

| Field | Formula | Null when |
|---|---|---|
| `equity` | `marketValue − outstandingLoan` | |
| `equityPercent` | `equity ÷ marketValue` | value = 0 |
| `unrealizedGain`, `unrealizedGainPercent` | `marketValue − purchasePrice`; `÷ purchasePrice` | purchase = 0 |
| `grossYield` | `rent × 12 ÷ marketValue` | value = 0 |
| `netCashFlow` | `rent − mortgage` (monthly) | |
| `grossRentCoverage` | `rent ÷ mortgage` (**not** DSCR) | mortgage = 0 |
| `vacancyRateUsed`, `vacancySource` | `clamp(empiricalVacancy, 0, 0.5)` when `monthsTracked ≥ 6` (`empirical`), else the default (`default`) | |
| `annualNOI` | `max(0, rent×12 × (1 − vacancy) − opex×12 − rent×12 × reserve)` | |
| `dscr` | `annualNOI ÷ (mortgage × 12)` | no debt service |
| `capRate` | `annualNOI ÷ marketValue` | |
| `ltv` | `outstandingLoan ÷ marketValue` | |
| `debtYield` | `annualNOI ÷ outstandingLoan` | loan = 0 |
| `cashOnCashReturn` | `(annualNOI − mortgage × 12) ÷ equity` | equity ≤ 0 |
| `blendedValuation` | `directCap = NOI ÷ marketCapRate` (else marketValue); `comparable = marketValue`; `book = purchasePrice` (else marketValue); `blended = w₁·directCap + w₂·comparable + w₃·book` | analytic only — never the balance-sheet basis |

Notes per unit: `COLLECTION_VS_CONTRACT` (info) when `|latestVsContract| > max(฿500, 10 % of rent)`; `UTILITIES_IMPLAUSIBLE` (info) when `latestImpliedUtilities > 50 % of contract rent`.

### Portfolio (`RealEstatePortfolio`)

`totalMarketValue`, `totalOutstandingLoan`, `totalMonthlyRent`, `totalMonthlyMortgage`, `totalAnnualNOI` are sums; `totalEquity = value − loan`; `equityPercent = equity ÷ value`; `totalNetCashFlow = rent − mortgage`; `grossRentCoverage = rent ÷ mortgage`; `dscr = ΣNOI ÷ (Σmortgage × 12)`; `capRate = ΣNOI ÷ value`; `ltv = loan ÷ value`; `grossYield = rent × 12 ÷ value`; `totalBlendedValue = Σ blended`; `occupancyRate = Σoccupied ÷ Σtracked` over units with history (null when none); `trailing12Collected = Σ`; `rentedCount` = units with status Rented; `collectionsByPeriod[]` per `YYYY-MM`: `total = Σ amount`, `rent` / `utilities` = Σ of `splitInvoice` (0 for Vacant rows), `contractRent = Σ monthly_rent` of units with a record in that period — this feeds the rent-collection chart (*Invoice total* = `total`, *Rent only* = `rent`).

## 4. Freedom — `engine/freedom.ts → computeFreedom(netWorth, milestones, settingsTarget, assumedReturn, asOf)`

- `target` = largest `Milestones.target_net_worth`, else `user_settings.target_net_worth`, else 0 (`targetSource` ∈ milestone / settings / none); `targetYear` from that milestone.
- `progress = max(0, netWorth ÷ target)` (unclamped above 1); `remaining = max(0, target − netWorth)`.
- `requiredCAGR = (target ÷ netWorth)^(1 ÷ yearsLeft) − 1` with `yearsLeft = targetYear − year(asOf) − month(asOf) ÷ 12`; null unless netWorth > 0, target > 0, yearsLeft > 0.
- `yearsAtAssumedReturn = ln(target ÷ netWorth) ÷ ln(1 + r)` when target > netWorth > 0 and r > 0; 0 when already reached; else null.
- `milestones[]` decorated with `progress = netWorth ÷ targetNetWorth` and `reached`; `nextMilestone` = first not reached.

## 5. Thai personal income tax — `engine/tax.ts → computeTaxEstimate(cashflow, deductions)` (an estimate, labelled as such)

- `taxYear` = max `tax_year` in the deductions; only that year's rows are used (`NO_TAX_DEDUCTIONS` when none).
- `assessableEmploymentIncome = earnedIncome × 12`; `employmentExpenseDeduction = min(50 %, ฿100,000)`.
- `assessableRentalIncome = grossRentalRevenue × 12`; `rentalExpenseDeduction = 30 %`.
- Per row: `used = clamp(amount, 0, maxDeductible)`, `headroom = max(0, maxDeductible − amount)`, `utilisation = used ÷ maxDeductible`; `allowancesClaimed = Σ used`, `allowanceHeadroom = Σ headroom`.
- `netTaxableIncome = max(0, assessable − expense deductions − allowancesClaimed)`.
- `computeProgressiveTax(netTaxable)` over `THAI_PIT_BRACKETS`: 0 % to ฿150k, 5 % to 300k, 10 % to 500k, 15 % to 750k, 20 % to 1M, 25 % to 2M, 30 % to 5M, 35 % above → `estimatedTax`, `marginalRate`, `bracketCeiling`.
- `effectiveRate = tax ÷ totalAssessableIncome`; `roomToNextBracket = bracketCeiling − netTaxableIncome` (Infinity in the top bracket).
- `groupDeductionsByCategory(rows)` → `{ amount, max, claimed }` per category (exercised only by tests; the Tax Planning page lists the decorated rows individually).

Known limitations: no spouse / child / parent allowances beyond the rows supplied, no withholding credit, no SSF/RMF interaction rules.

## 6. Insurance — `engine/insurance.ts → computeInsurance(policies, cashflow, balance, realEstateValue, asOf, incomeReplacementYears = 10)`

- `activePolicies` = status Active or Paid-Up.
- `lifeAndCICoverage` = Σ coverage of Life + Critical Illness; `propertyCoverage` = Σ Property; `healthCoverage` = Σ Health.
- `totalAnnualPremium` = Σ premiums; `taxDeductiblePremium` = Σ premiums of policies flagged deductible.
- `coverageNeed = max(0, earnedIncome × 12 × 10 + totalLiabilities − liquidCash)`; `coverageGap = max(0, need − lifeAndCI)`; `coverageRatio = lifeAndCI ÷ need`.
- `propertyCoverageRatio = propertyCoverage ÷ realEstateValue`; `premiumBurden = totalAnnualPremium ÷ (grossInflow × 12)`.
- `expiringWithinMonths[]` = active policies whose maturity is ≤ 12 months away, with `monthsToMaturity`.

## 7. Projections — `engine/projections.ts`

### `computeProjections(balance, cashflow, assets, opts, asOf)` → `Projections`

- `horizonYears` = `opts.horizonYears`, else `targetAge − currentAge` when both known and positive, else 30.
- GPF asset = first Asset row in category Retirement. `gpfMonthly` = Σ |amount| of Investment rows (current / carried) whose description matches `/gpf|กบข/i`; `dcaMonthly = max(0, dcaInvestments − gpfMonthly)`.
- GPF return resolution (`assumptions.gpfReturn`, `gpfReturnSource`): `opts.gpfReturn` → `override`; else the GPF asset's `effectiveGrowthRate` when > 0 — `asset_growth_rate` if it came from `growth_rate`, `asset_interest_rate` if from `interest_rate`; else `DEFAULT_GPF_RETURN = 7.25 %` → `default`. The snapshot passes no override.
- `params` (`NetWorthSimulationParams`): `liquid = liquidCash + semiLiquid − gpfBalance`, `realEstate = illiquid`, `gpf = gpfBalance`, `liabilities = totalLiabilities`, `dcaMonthly`, `gpfMonthly`, `extraDebtPaymentMonthly = 0`, `marketReturn = assumedMarketReturn`, `gpfReturn`, `realEstateGrowth = opts.realEstateGrowth ?? 3 %`, `inflation`, `contributionGrowth = 0`.
- `netWorthPath = simulateNetWorth(params)`; `gpf = calculateGPFProjection(gpfBalance, gpfMonthly, gpfReturn, horizon)` when a GPF asset exists; `dca = calculateDCAProjection(dcaMonthly, marketReturn, horizon)` when `dcaMonthly > 0`.

### `simulateNetWorth(p)` → `ProjectionPoint[]` (shared with the in-browser simulators)

For each year `y = 0 … horizonYears` the point is recorded **before** that year's compounding:

```
netWorth_y     = liquid + realEstate + gpf − liabilities            (rounded)
realNetWorth_y = netWorth_y ÷ (1 + inflation)^y
point carries liquid, realEstate, gpf, liabilities (rounded)
12 × {  liquid      = (liquid + dca) × (1 + marketReturn ÷ 12)
        gpf         = (gpf + gpfMonthly) × (1 + gpfReturn ÷ 12)
        liabilities = max(0, liabilities − extraDebtPaymentMonthly) }
realEstate  ×= 1 + realEstateGrowth
dca         ×= 1 + contributionGrowth          (salary progression, yearly)
gpfMonthly  ×= 1 + contributionGrowth
```

Liabilities are otherwise held flat (no amortisation modelled). `yearTargetReached(path, target)` = first point with nominal `netWorth ≥ target` (null when target ≤ 0 or never reached).

### `calculateGPFProjection(balance, monthly, annualReturn, years)` and `calculateDCAProjection(monthly, annualReturn, years)`

Monthly compounding with the contribution added before the month's return: `b = (b + c) × (1 + r ÷ 12)` twelve times per year. GPF: `futureValue`, `totalContributions` (opening balance + Σ contributions), `totalReturns = futureValue − totalContributions`, `yearlyBreakdown[{ year, balance, contributions, returns }]`. DCA: `futureValue`, `totalInvested`, `totalReturns`, `yearlyBreakdown[{ year, portfolioValue, totalInvested, returns }]`. All rounded to the baht.

## 8. Investment integrity — `engine/investments.ts → computeInvestments(holdings, assets, ledger)`

Holdings first pass through `src/domain/holdings.ts`: `normalizeHoldingInput` (Cash wallets: cost and price = 1, units = balance) then `deriveHolding`: `fx = exchangeRateThb > 0 ? exchangeRateThb : 1`; `costAmountCcy = units × avgCostCcy`; `marketValueCcy = units × priceCcy`; `costAmountThb = costAmountCcy × fx`; `marketValueThb = marketValueCcy × fx`; `unrealizedPlThb = marketValueThb − costAmountThb`; `unrealizedPlPct = unrealizedPlThb ÷ costAmountThb` (0 when cost = 0); rounded to 2 dp. `portfolioTotals`: `funds`, `stocks`, `cash`, `total`, `costThb` and `unrealizedPlThb` over non-cash rows, `unrealizedPlPct = pl ÷ cost`.

| Step | Rule |
|---|---|
| Ordering | funds, then stocks, then cash; within a section by market value desc |
| Symbol tokens | the trimmed `symbol` and the same with any parenthesised suffix removed (`SCBNDQ(A)` → `SCBNDQ`); tokens shorter than 3 characters are dropped |
| `mentionsSymbol(text, symbol)` | case-insensitive whole-token match: the token must be bounded by start/end or a non-alphanumeric character (`K-ASIAX` matches "K-ASIAX fund", not "K-ASIAXX") |
| Asset link | for each non-cash holding, the first unused `Investment`-category asset row whose `name + notes` mentions the symbol; each asset row links at most once; `valueDifference = asset.currentValue − marketValueThb` |
| Ledger link | every unused Investment ledger row (current / carried) whose description mentions the symbol; `monthlyDca = Σ |amount|` |
| `assetsWithoutHolding` | Investment asset rows no holding claimed |
| `ledgerRowsWithoutHolding` | unclaimed Investment rows, excluding those matching `/gpf|กบข|สหกรณ์|coop|cooperative/i` |
| Brokerage cash | when the portfolio has Cash wallets, the `Cash` asset row whose name/notes matches `/broker|wallet|port|พอร์ต/i`; `cash.valueDifference = asset − Σ wallets` |
| `reconciliation` | `assetsValue` = Σ Investment asset rows; `holdingsValue = funds + stocks`; `difference` = Σ linked asset values − Σ linked holding values; `linkedCount`, `holdingCount` |
| Industry exposure | funds + stocks only; blank industry → `Unclassified`; `byIndustry[{ industry, value, weight = value ÷ investedValue, count, symbols }]` sorted desc; `industryConcentration = { industry, weight }` of the top **classified** industry and `hhi = Σ weight²` over all industries (Unclassified included); `unclassifiedWeight` |

Reconcile write (`src/server/investment-reconcile.ts`, not part of the engine): for every linked asset row `current_value ← marketValueThb` and `purchase_value ← costAmountThb` (skipped when within ฿0.005); the brokerage-cash row ← Σ wallets. Unlinked rows are reported, never created.

## 9. Capital allocation suggestion — `src/domain/quant-allocator.ts → optimizeCapitalAllocation`

Rule-based, evaluated in order on `surplus = max(0, monthlySurplus)`:

1. **EMERGENCY_RESERVE_BUILD** when `liquidCash < 70 % × recommendedCashBuffer`: reserve = `min(80 % surplus, deficit)`, the rest split 50 / 50 between mortgage prepayment and DCA.
2. **DELEVERAGE_PRIORITY** when `portfolioDSCR < 1.15` or the highest liability rate ≥ 5.5 %: 65 % prepayment, up to 20 % reserve (if a deficit remains), remainder DCA.
3. **TAX_SHIELD_MAXIMIZATION** in September–December with allowance headroom: tax top-up = `min(60 % surplus, headroom ÷ months left in the year)`, 45 % of the rest to prepayment, remainder DCA.
4. **BALANCED_GROWTH** otherwise: 35 % prepayment, tax top-up `min(25 % surplus, headroom ÷ 12)`, remainder DCA.

Inputs are engine outputs (`snapshot.ts`): liquid surplus, liquid cash, `recommendedCashBuffer` from the stored Monte Carlo forecast (else `6 × grossOutflow`), portfolio DSCR (99 when null), highest liability rate (else weighted cost of debt), marginal tax rate, allowance headroom, calendar month, assumed market return. It is a heuristic and is labelled as such in the UI.

## 10. Monte Carlo cash-flow forecast — `src/domain/monte-carlo.ts → runMonteCarlo` (run by the nightly `quant.compute` job, stored in `cashflow_forecasts`)

Defaults (`MC_DEFAULTS`): 10,000 paths, 36 months, mortgage-rate shock σ 0.5 % per month clamped to [−1.5 %, +3 %], repair probability 3 % per unit per month costing 1 month of rent, buffer rule 6 × CVaR99 + 3 × mortgage. Per month per path: each unit collects its rent with probability `1 − vacancy`; `net = earnedIncome + rentCollected − nonMortgageOutflow − mortgage × (1 + shock) − repairs`. Outputs: `p10` / `p50` / `p90` of the average monthly surplus per path; `var99` = the 1 % worst single-month deficit; `cvar99` = mean of that tail; `recommendedCashBuffer = cvar99 × 6 + mortgage × 3`. Seeded RNG available for tests (`seededRandom`).

## 11. Simulation studio — `src/domain/finance-engine.ts` (browser-side, nothing persisted)

- `simulateDSCRScenario`: `effectiveRent = grossRent × (1 − vacancy)`; `NOI = effectiveRent × (1 − maintenanceRate)`; `adjustedMortgage = max(0, mortgage + outstandingLoan × shock ÷ 12)`; `dscr = NOI ÷ adjustedMortgage` (null without debt service); `netCashFlow = NOI − adjustedMortgage`; status Comfortable (DSCR ≥ 1.3 or no debt) / Adequate (≥ 1.1) / Tight / Negative cash flow (net < 0 or DSCR < 1).
- `simulateSurplusAllocation`: the surplus is split by the three percentages (normalised to 100); `totalDCAValue = calculateDCAProjection(monthlyDCA, r, years).futureValue`; `totalMortgageInterestSaved = Σ_m prepay × ((1 + rate ÷ 12)^(monthsRemaining) − 1)`; `totalBufferAccumulated = monthlyBuffer × months`; `combinedNetBenefit` = the sum.
- `simulateRetirementTrajectory`: liquid compounds monthly with the contribution (`(liquid + dca) × (1 + r ÷ 12)`), real-estate equity grows yearly by the appreciation plus any principal paydown; `nominalNetWorth = liquid + reEquity`, `realNetWorth = nominal ÷ (1 + inflation)^y`; `freedomMilestoneAge` = first age where nominal ≥ target.

## 12. Baseline invariants — `tests/fixtures/baseline.ts`, `tests/baseline.test.ts`, `npm run verify:baseline`

The synthetic baseline checks gross-rent coverage, rental net cash flow, total property market value, loan balance, equity, monthly liquid surplus and conservation of the allocated surplus. Expected values are defined by the synthetic inputs in the fixture and asserted in the tests.

## Data-quality warning codes

Every code emitted by `src/domain` (grep `code: '`). Severity: **error** — a figure could not be trusted; **warning** — a value was reconciled or is inconsistent; **info** — informational. All are merged into `snapshot.warnings` and shown in *User Setup → Data quality*; the ones that affect a page are also shown there.

| Code | Severity | Raised by | Meaning |
|---|---|---|---|
| `DUPLICATE_PROPERTY_ASSET` | warning | balance-sheet | More than one asset row maps to the same property; the extra row is ignored. |
| `PROPERTY_VALUE_MISMATCH` | warning | balance-sheet | The asset row's value differs from `Properties.market_value` by more than ฿0.5; the Properties value is used. |
| `PROPERTY_WITHOUT_ASSET_ROW` | info | balance-sheet | A property has no Assets_Liabilities row; valued from the Properties sheet. |
| `CARRIED_RECURRING_ROWS` | info | cashflow | Recurring rows from earlier months were carried into the reference month. |
| `MULTI_MONTH_LEDGER` | info | cashflow | Non-recurring rows from earlier months are not part of the monthly schedule. |
| `LEDGER_RENT_MISMATCH` | warning | cashflow | Ledger rent rows differ from the Properties rent total; Properties used. |
| `LEDGER_MORTGAGE_MISMATCH` | warning | cashflow | Ledger mortgage rows differ from the Properties mortgage total; Properties used. |
| `RE_WEIGHTS_NOT_NORMALISED` | warning | real-estate | Blended valuation weights did not sum to 1; normalised. |
| `ORPHAN_RENTAL_FEES` | warning | real-estate | Invoice rows match no property (room / unit / id). |
| `COLLECTION_VS_CONTRACT` | info | real-estate | Latest rent (itemised) or invoice (below contract) differs from the contract rent by more than max(฿500, 10 %). |
| `UTILITIES_IMPLAUSIBLE` | info | real-estate | The un-itemised latest invoice exceeds the contract rent by more than half the rent. |
| `NO_TAX_DEDUCTIONS` | info | tax | No Tax_Deductions rows; the estimate uses zero allowances. |
| `HOLDING_WITHOUT_ASSET_ROW` | warning | investments | A fund / stock has no linked Investment asset row — its value is missing from net worth. |
| `HOLDING_VALUE_MISMATCH` | warning | investments | Linked asset row and holding differ by more than ฿1. |
| `ASSET_WITHOUT_HOLDING` | info | investments | An Investment asset row is not backed by any holding (maintained by hand). |
| `DCA_WITHOUT_HOLDING` | info | investments | An Investment ledger row names no holding (GPF / cooperative rows exempt). |
| `BROKERAGE_CASH_WITHOUT_ASSET_ROW` | info | investments | Cash wallets exist but no Cash asset row mentions a brokerage wallet. |
| `BROKERAGE_CASH_MISMATCH` | warning | investments | Brokerage-cash asset row and Σ wallets differ by more than ฿1. |
| `HOLDINGS_WITHOUT_INDUSTRY` | info | investments | Some invested holdings have no industry set. |
| `INDUSTRY_CONCENTRATION` | info | investments | The top classified industry holds ≥ 50 % of invested holdings. |
| `AGE_INCONSISTENT` | warning | snapshot | `User_Assumptions` age and the first milestone's target age disagree by more than one year. |

The upload validator (`src/domain/workbook.ts`) is separate: it rejects the whole file on row-level schema errors and duplicate ids, and attaches non-fatal import notes to the response.
