import { sqliteTable, text, real, integer, unique, index } from 'drizzle-orm/sqlite-core';

// Historical cash ledger, intentionally independent of the workbook planning schedule.
export const accountingWallets = sqliteTable('accounting_wallets', {
  id: text('id').primaryKey(), name: text('name').notNull(), currency: text('currency').notNull(),
  importName: text('import_name'),
  openingBalanceMinor: integer('opening_balance_minor').notNull().default(0), createdAt: text('created_at').notNull(),
}, (table) => [unique('accounting_wallet_name_currency').on(table.name, table.currency), unique('accounting_wallet_import_currency').on(table.importName, table.currency)]);

export const accountingTransactions = sqliteTable('accounting_transactions', {
  id: text('id').primaryKey(), date: text('date').notNull(), type: text('type').notNull(),
  amountMinor: integer('amount_minor').notNull(), walletId: text('wallet_id').notNull().references(() => accountingWallets.id),
  transferWalletId: text('transfer_wallet_id').references(() => accountingWallets.id),
  category: text('category').notNull(), note: text('note').notNull().default(''), source: text('source').notNull(),
  withPerson: text('with_person').notNull().default(''), event: text('event').notNull().default(''),
  members: text('members').notNull().default(''), excludeFromReport: integer('exclude_from_report', { mode: 'boolean' }).notNull().default(false),
  metadataEdited: integer('metadata_edited', { mode: 'boolean' }).notNull().default(false),
  importKey: text('import_key').unique(), createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
}, (table) => [index('accounting_transactions_date').on(table.date), index('accounting_transactions_wallet').on(table.walletId)]);

// ─────────────────────────────────────────────────────────────
// schema.ts — Normalized Relational SQLite Schema (v3.0 Reference Master)
//
// Not declared here: `app_meta` (key/value store holding schema_version).
// It is created and read only through raw SQL in src/db/migrate.ts and is
// listed as a system table by scripts/generate-data-model-doc.ts.
// ─────────────────────────────────────────────────────────────

// 1. Properties (Reference_Data_Master.xlsx source of truth)
export const properties = sqliteTable('properties', {
  id: text('id').primaryKey(), // e.g. 'prop-example-901'
  name: text('name').notNull(),
  unitNumber: text('unit_number').notNull().unique(), // e.g. '9001'
  roomNumber: text('room_number').unique(), // e.g. '901'
  status: text('status').notNull(), // 'Rented' | 'Vacant' | 'Owner-Occupied'
  purchasePrice: real('purchase_price').notNull(),
  marketValue: real('market_value').notNull(),
  outstandingLoan: real('outstanding_loan').notNull(),
  monthlyRent: real('monthly_rent').notNull(),
  monthlyMortgage: real('monthly_mortgage').notNull(),
  netCashFlow: real('net_cash_flow').notNull(), // computed: monthlyRent - monthlyMortgage
  tenantName: text('tenant_name'),
  leaseExpiry: text('lease_expiry'),
  equityPercent: real('equity_percent'),
  syncedAt: text('synced_at').notNull(),
});

// 2. Rental Fee Records / Invoice_Fees (Reference_Data_Master.xlsx & Invoice.xlsx)
export const rentalFees = sqliteTable(
  'rental_fees',
  {
    id: text('id').primaryKey(),
    propertyId: text('property_id').references(() => properties.id),
    unitNumber: text('unit_number').notNull(), // e.g. '901' or '9001'
    period: text('period').notNull(), // e.g., '2026-06'
    amount: real('amount').notNull(), // total invoiced / collected (rent + pass-through utilities)
    rentAmount: real('rent_amount'), // rent portion when itemised; null = unknown
    utilitiesAmount: real('utilities_amount'), // electricity/water/internet portion when itemised
    status: text('status').notNull(), // 'Paid' | 'Vacant' | 'Partial' | 'Pending'
    tenantName: text('tenant_name'),
    paymentDate: text('payment_date'),
    notes: text('notes'),
    source: text('source').default('excel'), // 'excel' | 'manual'
    syncedAt: text('synced_at').notNull(),
  },
  (table) => ({
    unq: unique().on(table.unitNumber, table.period),
  })
);

// 3. Assets & Liabilities (Reference_Data_Master.xlsx source of truth)
export const assets = sqliteTable('assets', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  type: text('type').notNull(), // 'Asset' | 'Liability'
  currentValue: real('current_value').notNull(),
  purchaseValue: real('purchase_value').notNull(),
  growthRate: real('growth_rate').default(0),
  interestRate: real('interest_rate').default(0), // % p.a. — loan rate for liabilities, yield for deposits
  lastUpdated: text('last_updated'),
  notes: text('notes'),
  syncedAt: text('synced_at').notNull(),
});

// 4. Transactions (Reference_Data_Master.xlsx source of truth)
export const transactions = sqliteTable('transactions', {
  id: text('id').primaryKey(),
  description: text('description').notNull(),
  date: text('date').notNull(),
  type: text('type').notNull(), // 'Income' | 'Expense' | 'Investment' | 'Transfer'
  category: text('category').notNull(),
  amount: real('amount').notNull(),
  account: text('account'),
  recurring: integer('recurring', { mode: 'boolean' }).default(false),
  source: text('source').default('excel'), // 'computed' | 'excel' | 'manual'
  notes: text('notes'),
  syncedAt: text('synced_at').notNull(),
});

// 5. Insurance Policies (Reference_Data_Master.xlsx source of truth)
export const insurancePolicies = sqliteTable('insurance_policies', {
  id: text('id').primaryKey(),
  policyName: text('policy_name').notNull(),
  provider: text('provider').notNull(),
  type: text('type').notNull(), // 'Life' | 'Health' | 'Property' | 'Motor' | 'Critical Illness'
  coverage: real('coverage').notNull(),
  annualPremium: real('annual_premium').notNull(),
  status: text('status').notNull(), // 'Active' | 'Lapsed' | 'Paid-Up' | 'Surrendered'
  beneficiary: text('beneficiary').notNull(),
  startDate: text('start_date').notNull(),
  maturityDate: text('maturity_date').notNull(),
  taxDeductible: integer('tax_deductible', { mode: 'boolean' }).default(false),
  syncedAt: text('synced_at').notNull(),
});

// 6. Tax Deductions (Reference_Data_Master.xlsx source of truth)
export const taxDeductions = sqliteTable('tax_deductions', {
  id: text('id').primaryKey(),
  item: text('item').notNull(),
  taxYear: integer('tax_year').notNull(),
  category: text('category').notNull(),
  amount: real('amount').notNull(),
  maxDeductible: real('max_deductible').notNull(),
  claimed: integer('claimed', { mode: 'boolean' }).default(false),
  documentRef: text('document_ref'),
  syncedAt: text('synced_at').notNull(),
});

// 7. Freedom Milestones (Reference_Data_Master.xlsx source of truth)
export const milestones = sqliteTable('milestones', {
  id: text('id').primaryKey(),
  milestone: text('milestone').notNull(),
  phase: text('phase').notNull(),
  targetYear: integer('target_year').notNull(),
  targetAge: integer('target_age').notNull(),
  targetNetWorth: real('target_net_worth').notNull(),
  status: text('status').notNull(), // 'Achieved' | 'In Progress' | 'Upcoming'
  keyActions: text('key_actions'), // JSON string of string[]
  syncedAt: text('synced_at').notNull(),
});

// 7b. Investment Portfolio holdings (Reference_Data_Master.xlsx › Investment_Portfolio)
// One row per fund / stock / cash wallet. Market values and P/L are derived
// (see domain/investments.ts) — only inputs are stored.
export const investmentHoldings = sqliteTable('investment_holdings', {
  id: text('id').primaryKey(),
  section: text('section').notNull(), // 'Fund' | 'Stock' | 'Cash'
  symbol: text('symbol').notNull(), // fund code, ticker, or wallet name
  name: text('name'),
  currency: text('currency').notNull().default('THB'), // 'THB' | 'USD'
  units: real('units').notNull().default(0), // units / shares / cash balance (in currency)
  avgCostCcy: real('avg_cost_ccy').notNull().default(0), // per unit, in currency (1 for cash)
  priceCcy: real('price_ccy').notNull().default(0), // NAV / market price, in currency (1 for cash)
  exchangeRateThb: real('exchange_rate_thb').notNull().default(1), // 1 unit of currency → THB
  accountNo: text('account_no'),
  industry: text('industry'), // sector exposure, free text (v3)
  asOf: text('as_of'), // YYYY-MM-DD the price was taken
  notes: text('notes'),
  syncedAt: text('synced_at').notNull(),
});

// 8. KPI Snapshots (Materialized — rebuilt on every sync)
export const kpiSnapshots = sqliteTable('kpi_snapshots', {
  id: text('id').primaryKey(), // default: 'current'
  totalGrossInflow: real('total_gross_inflow').notNull(),
  totalGrossOutflow: real('total_gross_outflow').notNull(),
  monthlySurplus: real('monthly_surplus').notNull(),
  grossRentalRevenue: real('gross_rental_revenue').notNull(),
  totalMortgageExpense: real('total_mortgage_expense').notNull(),
  netRentalCashFlow: real('net_rental_cash_flow').notNull(),
  livingExpenses: real('living_expenses').notNull(),
  dcaInvestments: real('dca_investments').notNull(),
  totalNetWorth: real('total_net_worth').notNull(),
  totalAssets: real('total_assets').notNull(),
  totalLiabilities: real('total_liabilities').notNull(),
  debtToAssetRatio: real('debt_to_asset_ratio').notNull(),
  dscr: real('dscr').notNull(), // grossRentalRevenue / totalMortgageExpense
  capRate: real('cap_rate').notNull(),
  occupancyRate: real('occupancy_rate').notNull(),
  computedAt: text('computed_at').notNull(),
  excelSyncedAt: text('excel_synced_at'),
});

// 9. Sync Log (audit trail)
export const syncLog = sqliteTable('sync_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  source: text('source').notNull(), // 'excel' | 'cron' | 'manual'
  dbName: text('db_name'),
  status: text('status').notNull(), // 'success' | 'partial' | 'failed'
  records: integer('records').default(0),
  error: text('error'),
  startedAt: text('started_at').notNull(),
  endedAt: text('ended_at'),
});

// ─────────────────────────────────────────────────────────────
// Quantitative Wealth Management Schemas (v3.0)
// ─────────────────────────────────────────────────────────────

/**
 * 10. Portfolio Time-Series Snapshots (Daily / Monthly aggregated state)
 * Captures historical performance and structural shift over time.
 */
export const portfolioSnapshots = sqliteTable('portfolio_snapshots', {
  id: text('id').primaryKey(), // e.g. '2026-07-01'
  timestamp: text('timestamp').notNull(),
  totalAssets: real('total_assets').notNull(),
  totalLiabilities: real('total_liabilities').notNull(),
  netWorth: real('net_worth').notNull(),
  liquidAssets: real('liquid_assets').notNull(),
  illiquidAssets: real('illiquid_assets').notNull(),
  portfolioCapRate: real('portfolio_cap_rate').notNull(), // Weighted average cap rate
  portfolioDSCR: real('portfolio_dscr').notNull(), // Aggregate Debt Service Coverage
  portfolioLTV: real('portfolio_ltv').notNull(), // Aggregate Loan to Value
  sharpeRatio3Yr: real('sharpe_ratio_3yr'), // Calculated risk-adjusted return
  syncedAt: text('synced_at').notNull(),
}, (table) => ({
  timeIdx: index('idx_portfolio_snapshots_time').on(table.timestamp),
}));

/**
 * 11. Asset Valuation & Risk Assumptions
 * Stores financial engineering parameters per asset unit.
 */
export const assetValuationModels = sqliteTable('asset_valuation_models', {
  id: text('id').primaryKey(),
  assetId: text('asset_id').notNull(), // Foreign key -> properties.id or assets.id
  valuationMethod: text('valuation_method').notNull(), // 'BLENDED' | 'CAP_RATE' | 'DCF'
  assumedCapRate: real('assumed_cap_rate').notNull(), // e.g. 0.0525
  assumedGrowthRate: real('assumed_growth_rate').notNull(), // e.g. 0.03
  empiricalVacancyRate: real('empirical_vacancy_rate').notNull(), // e.g. 0.042
  maintenanceReservePct: real('maintenance_reserve_pct').notNull(), // e.g. 0.08 of gross rent
  betaToMarket: real('beta_to_market').default(0.35),
  volatilityAnnualized: real('volatility_annualized').default(0.06),
  lastCalculatedAt: text('last_calculated_at').notNull(),
});

/**
 * 12. Monte Carlo Simulation Outputs
 * Stores pre-computed stochastic projections for instant dashboard rendering.
 */
export const cashflowForecasts = sqliteTable('cashflow_forecasts', {
  id: text('id').primaryKey(), // e.g. 'mc-36mo-202607'
  simulationType: text('simulation_type').notNull(), // 'MONTE_CARLO_10K' | 'DETERMINISTIC'
  horizonMonths: integer('horizon_months').notNull(), // e.g. 36
  percentile10Surplus: real('p10_surplus').notNull(), // Worst-case (P10) monthly average
  percentile50Surplus: real('p50_surplus').notNull(), // Expected (P50) monthly average
  percentile90Surplus: real('p90_surplus').notNull(), // Best-case (P90) monthly average
  valueAtRisk99: real('var_99').notNull(), // Maximum expected deficit at 99% confidence
  conditionalVaR99: real('cvar_99').notNull(), // Expected shortfall beyond VaR
  recommendedCashBuffer: real('recommended_cash_buffer').notNull(),
  generatedAt: text('generated_at').notNull(),
});

/**
 * 13. User Settings & Macro Assumptions (`user_settings`)
 * Stores executive user profile, retirement targets, and CFA quantitative assumptions.
 */
export const userSettings = sqliteTable('user_settings', {
  id: text('id').primaryKey(),                              // always 'current_user'
  name: text('name').notNull().default('Executive User'),
  currentAge: integer('current_age').notNull().default(27),
  targetRetirementAge: integer('target_retirement_age').notNull().default(55),
  lifeExpectancy: integer('life_expectancy').notNull().default(85),
  targetNetWorth: real('target_net_worth').notNull().default(15_000_000),
  targetMonthlyPassiveIncome: real('target_monthly_passive_income').notNull().default(100_000),
  assumedInflationRate: real('assumed_inflation_rate').notNull().default(0.03),
  assumedMarketReturn: real('assumed_market_return').notNull().default(0.08),
  assumedMarketVolatility: real('assumed_market_volatility').notNull().default(0.142),
  reCapRateWeight: real('re_cap_rate_weight').notNull().default(0.40),
  reCompWeight: real('re_comp_weight').notNull().default(0.40),
  reBookWeight: real('re_book_weight').notNull().default(0.20),
  dataSourceFile: text('data_source_file'),                 // filename of last uploaded Excel
  dataSourceUploadedAt: text('data_source_uploaded_at'),    // ISO timestamp of last upload
  pinHash: text('pin_hash'),                                // scrypt hash of the optional local PIN (server/pin.ts)
  pinEnabled: integer('pin_enabled', { mode: 'boolean' }).notNull().default(false),
  masterWorkbookPath: text('master_workbook_path'),         // absolute path chosen in /user-setup; null = APP_DATA_DIR/Ref File/
  locale: text('locale').notNull().default('en'),           // 'en' | 'th' — UI language preference
  theme: text('theme').notNull().default('dark'),           // 'dark' | 'light' — UI colour scheme (v3)
  updatedAt: text('updated_at').notNull(),
});
