// ─────────────────────────────────────────────────────────────
// db/migrate.ts — how schema changes reach user machines.
//
// The SQL history in src/db/migrations/ (drizzle-kit) documents the schema.
// At runtime, however, we do not ship drizzle-kit: this file applies an
// ordered list of idempotent steps and records the reached version in
// `app_meta.schema_version`. Before any pending step runs, local.db is
// copied to APP_DATA_DIR/backups/.
//
// To add a migration: append a step to STEPS (never edit an earlier one),
// mirror the change in schema.ts, and run `npm run db:generate` so the
// drizzle-kit history stays in sync.
// ─────────────────────────────────────────────────────────────

import type { Client } from '@libsql/client';
import * as fs from 'fs';
import { backupFile, dbPath } from '@/server/paths';
import { log } from '@/server/logger';

interface Step {
  version: number;
  name: string;
  statements: string[];
  /** Statements allowed to fail (e.g. ALTER ADD COLUMN when the column exists). */
  tolerant?: string[];
}

const BASE_TABLES = [
  `CREATE TABLE IF NOT EXISTS properties (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, unit_number TEXT NOT NULL UNIQUE, room_number TEXT UNIQUE, status TEXT NOT NULL,
    purchase_price REAL NOT NULL, market_value REAL NOT NULL, outstanding_loan REAL NOT NULL, monthly_rent REAL NOT NULL,
    monthly_mortgage REAL NOT NULL, net_cash_flow REAL NOT NULL, tenant_name TEXT, lease_expiry TEXT, equity_percent REAL, synced_at TEXT NOT NULL);`,
  `CREATE TABLE IF NOT EXISTS rental_fees (
    id TEXT PRIMARY KEY, property_id TEXT REFERENCES properties(id), unit_number TEXT NOT NULL, period TEXT NOT NULL, amount REAL NOT NULL,
    rent_amount REAL, utilities_amount REAL, status TEXT NOT NULL, tenant_name TEXT, payment_date TEXT, notes TEXT, source TEXT DEFAULT 'excel',
    synced_at TEXT NOT NULL, UNIQUE(unit_number, period));`,
  `CREATE TABLE IF NOT EXISTS assets (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, type TEXT NOT NULL, current_value REAL NOT NULL, purchase_value REAL NOT NULL,
    growth_rate REAL DEFAULT 0, interest_rate REAL DEFAULT 0, last_updated TEXT, notes TEXT, synced_at TEXT NOT NULL);`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY, description TEXT NOT NULL, date TEXT NOT NULL, type TEXT NOT NULL, category TEXT NOT NULL, amount REAL NOT NULL,
    account TEXT, recurring INTEGER DEFAULT 0, source TEXT DEFAULT 'excel', notes TEXT, synced_at TEXT NOT NULL);`,
  `CREATE TABLE IF NOT EXISTS insurance_policies (
    id TEXT PRIMARY KEY, policy_name TEXT NOT NULL, provider TEXT NOT NULL, type TEXT NOT NULL, coverage REAL NOT NULL, annual_premium REAL NOT NULL,
    status TEXT NOT NULL, beneficiary TEXT NOT NULL DEFAULT 'Self', start_date TEXT NOT NULL DEFAULT '2026-01-01', maturity_date TEXT NOT NULL DEFAULT '2050-01-01',
    tax_deductible INTEGER DEFAULT 0, synced_at TEXT NOT NULL);`,
  `CREATE TABLE IF NOT EXISTS tax_deductions (
    id TEXT PRIMARY KEY, item TEXT NOT NULL, tax_year INTEGER NOT NULL, category TEXT NOT NULL, amount REAL NOT NULL, max_deductible REAL NOT NULL,
    claimed INTEGER DEFAULT 0, document_ref TEXT, synced_at TEXT NOT NULL);`,
  `CREATE TABLE IF NOT EXISTS milestones (
    id TEXT PRIMARY KEY, milestone TEXT NOT NULL, phase TEXT NOT NULL, target_year INTEGER NOT NULL, target_age INTEGER NOT NULL,
    target_net_worth REAL NOT NULL, status TEXT NOT NULL, key_actions TEXT, synced_at TEXT NOT NULL);`,
  `CREATE TABLE IF NOT EXISTS investment_holdings (
    id TEXT PRIMARY KEY, section TEXT NOT NULL, symbol TEXT NOT NULL, name TEXT, currency TEXT NOT NULL DEFAULT 'THB', units REAL NOT NULL DEFAULT 0,
    avg_cost_ccy REAL NOT NULL DEFAULT 0, price_ccy REAL NOT NULL DEFAULT 0, exchange_rate_thb REAL NOT NULL DEFAULT 1, account_no TEXT, as_of TEXT,
    notes TEXT, synced_at TEXT NOT NULL);`,
  `CREATE TABLE IF NOT EXISTS kpi_snapshots (
    id TEXT PRIMARY KEY, total_gross_inflow REAL NOT NULL, total_gross_outflow REAL NOT NULL, monthly_surplus REAL NOT NULL, gross_rental_revenue REAL NOT NULL,
    total_mortgage_expense REAL NOT NULL, net_rental_cash_flow REAL NOT NULL, living_expenses REAL NOT NULL, dca_investments REAL NOT NULL,
    total_net_worth REAL NOT NULL, total_assets REAL NOT NULL, total_liabilities REAL NOT NULL, debt_to_asset_ratio REAL NOT NULL, dscr REAL NOT NULL,
    cap_rate REAL NOT NULL, occupancy_rate REAL NOT NULL, computed_at TEXT NOT NULL, excel_synced_at TEXT);`,
  `CREATE TABLE IF NOT EXISTS sync_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, db_name TEXT, status TEXT NOT NULL, records INTEGER DEFAULT 0, error TEXT,
    started_at TEXT NOT NULL, ended_at TEXT);`,
  `CREATE TABLE IF NOT EXISTS portfolio_snapshots (
    id TEXT PRIMARY KEY, timestamp TEXT NOT NULL, total_assets REAL NOT NULL, total_liabilities REAL NOT NULL, net_worth REAL NOT NULL,
    liquid_assets REAL NOT NULL, illiquid_assets REAL NOT NULL, portfolio_cap_rate REAL NOT NULL, portfolio_dscr REAL NOT NULL, portfolio_ltv REAL NOT NULL,
    sharpe_ratio_3yr REAL, synced_at TEXT NOT NULL);`,
  `CREATE INDEX IF NOT EXISTS idx_portfolio_snapshots_time ON portfolio_snapshots(timestamp);`,
  `CREATE TABLE IF NOT EXISTS asset_valuation_models (
    id TEXT PRIMARY KEY, asset_id TEXT NOT NULL, valuation_method TEXT NOT NULL, assumed_cap_rate REAL NOT NULL, assumed_growth_rate REAL NOT NULL,
    empirical_vacancy_rate REAL NOT NULL, maintenance_reserve_pct REAL NOT NULL, beta_to_market REAL DEFAULT 0.35, volatility_annualized REAL DEFAULT 0.06,
    last_calculated_at TEXT NOT NULL);`,
  `CREATE TABLE IF NOT EXISTS cashflow_forecasts (
    id TEXT PRIMARY KEY, simulation_type TEXT NOT NULL, horizon_months INTEGER NOT NULL, p10_surplus REAL NOT NULL, p50_surplus REAL NOT NULL,
    p90_surplus REAL NOT NULL, var_99 REAL NOT NULL, cvar_99 REAL NOT NULL, recommended_cash_buffer REAL NOT NULL, generated_at TEXT NOT NULL);`,
  `CREATE TABLE IF NOT EXISTS user_settings (
    id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT 'Executive User', current_age INTEGER NOT NULL DEFAULT 27, target_retirement_age INTEGER NOT NULL DEFAULT 55,
    life_expectancy INTEGER NOT NULL DEFAULT 85, target_net_worth REAL NOT NULL DEFAULT 15000000, target_monthly_passive_income REAL NOT NULL DEFAULT 100000,
    assumed_inflation_rate REAL NOT NULL DEFAULT 0.03, assumed_market_return REAL NOT NULL DEFAULT 0.08, assumed_market_volatility REAL NOT NULL DEFAULT 0.142,
    re_cap_rate_weight REAL NOT NULL DEFAULT 0.40, re_comp_weight REAL NOT NULL DEFAULT 0.40, re_book_weight REAL NOT NULL DEFAULT 0.20,
    data_source_file TEXT, data_source_uploaded_at TEXT, updated_at TEXT NOT NULL);`,
  `CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT);`,
];

/** Columns added over time to databases created before they existed (all tolerant). */
const LEGACY_COLUMNS = [
  'ALTER TABLE rental_fees ADD COLUMN rent_amount REAL;',
  'ALTER TABLE rental_fees ADD COLUMN utilities_amount REAL;',
  'ALTER TABLE properties ADD COLUMN room_number TEXT;',
  'ALTER TABLE properties ADD COLUMN net_cash_flow REAL;',
  'ALTER TABLE properties ADD COLUMN tenant_name TEXT;',
  'ALTER TABLE properties ADD COLUMN lease_expiry TEXT;',
  'ALTER TABLE properties ADD COLUMN equity_percent REAL;',
  'ALTER TABLE properties ADD COLUMN synced_at TEXT;',
  'ALTER TABLE rental_fees ADD COLUMN property_id TEXT;',
  'ALTER TABLE rental_fees ADD COLUMN tenant_name TEXT;',
  'ALTER TABLE rental_fees ADD COLUMN payment_date TEXT;',
  'ALTER TABLE rental_fees ADD COLUMN notes TEXT;',
  "ALTER TABLE rental_fees ADD COLUMN source TEXT DEFAULT 'excel';",
  'ALTER TABLE rental_fees ADD COLUMN synced_at TEXT;',
  'ALTER TABLE assets ADD COLUMN growth_rate REAL DEFAULT 0;',
  'ALTER TABLE assets ADD COLUMN interest_rate REAL DEFAULT 0;',
  'ALTER TABLE assets ADD COLUMN last_updated TEXT;',
  'ALTER TABLE assets ADD COLUMN notes TEXT;',
  'ALTER TABLE assets ADD COLUMN synced_at TEXT;',
  'ALTER TABLE transactions ADD COLUMN recurring INTEGER DEFAULT 0;',
  "ALTER TABLE transactions ADD COLUMN source TEXT DEFAULT 'excel';",
  'ALTER TABLE transactions ADD COLUMN notes TEXT;',
  'ALTER TABLE transactions ADD COLUMN synced_at TEXT;',
  "ALTER TABLE insurance_policies ADD COLUMN beneficiary TEXT DEFAULT 'Self';",
  "ALTER TABLE insurance_policies ADD COLUMN start_date TEXT DEFAULT '2026-01-01';",
  "ALTER TABLE insurance_policies ADD COLUMN maturity_date TEXT DEFAULT '2050-01-01';",
  'ALTER TABLE insurance_policies ADD COLUMN tax_deductible INTEGER DEFAULT 0;',
  'ALTER TABLE insurance_policies ADD COLUMN synced_at TEXT;',
  'ALTER TABLE tax_deductions ADD COLUMN claimed INTEGER DEFAULT 0;',
  'ALTER TABLE tax_deductions ADD COLUMN document_ref TEXT;',
  'ALTER TABLE tax_deductions ADD COLUMN synced_at TEXT;',
  'ALTER TABLE milestones ADD COLUMN key_actions TEXT;',
  'ALTER TABLE milestones ADD COLUMN synced_at TEXT;',
  'ALTER TABLE kpi_snapshots ADD COLUMN excel_synced_at TEXT;',
  'ALTER TABLE user_settings ADD COLUMN data_source_file TEXT;',
  'ALTER TABLE user_settings ADD COLUMN data_source_uploaded_at TEXT;',
  'ALTER TABLE user_settings ADD COLUMN updated_at TEXT;',
];

/** Data-integrity normalisation that is safe to re-run on every boot. */
const NORMALISE = [
  `UPDATE assets SET current_value = ABS(current_value) WHERE current_value < 0;`,
  `UPDATE assets SET purchase_value = ABS(purchase_value) WHERE purchase_value < 0;`,
  `UPDATE rental_fees SET property_id = (
      SELECT p.id FROM properties p
      WHERE p.room_number = rental_fees.unit_number
         OR p.unit_number = rental_fees.unit_number
         OR p.id = rental_fees.unit_number
         OR (instr(p.id, '-') > 0 AND substr(p.id, length(rtrim(p.id, replace(p.id, '-', ''))) + 1) = rental_fees.unit_number)
      LIMIT 1)
    WHERE property_id IS NULL OR property_id NOT IN (SELECT id FROM properties);`,
];

/** Ordered, append-only migration history. Exported for scripts/generate-data-model-doc.ts. @devonly */
export const STEPS: Step[] = [
  { version: 1, name: 'reference-master-v3 (13 tables + investment_holdings)', statements: BASE_TABLES, tolerant: LEGACY_COLUMNS },
  {
    version: 2,
    name: 'desktop runtime: PIN lock, workbook path, app_meta',
    statements: [],
    tolerant: [
      'ALTER TABLE user_settings ADD COLUMN pin_hash TEXT;',
      'ALTER TABLE user_settings ADD COLUMN pin_enabled INTEGER NOT NULL DEFAULT 0;',
      'ALTER TABLE user_settings ADD COLUMN master_workbook_path TEXT;',
      'ALTER TABLE user_settings ADD COLUMN locale TEXT NOT NULL DEFAULT \'en\';',
    ],
  },
  {
    version: 3,
    name: 'investment holdings: industry column; theme preference',
    statements: [],
    tolerant: [
      'ALTER TABLE investment_holdings ADD COLUMN industry TEXT;',
      "ALTER TABLE user_settings ADD COLUMN theme TEXT NOT NULL DEFAULT 'dark';",
    ],
  },
];

STEPS.push({
  version: 4,
  name: 'personal accounting: wallets and historical cash ledger',
  statements: [
    `CREATE TABLE IF NOT EXISTS accounting_wallets (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, currency TEXT NOT NULL, import_name TEXT, opening_balance_minor INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL, CONSTRAINT accounting_wallet_name_currency UNIQUE(name, currency), CONSTRAINT accounting_wallet_import_currency UNIQUE(import_name, currency));`,
    `CREATE TABLE IF NOT EXISTS accounting_transactions (
      id TEXT PRIMARY KEY, date TEXT NOT NULL, type TEXT NOT NULL, amount_minor INTEGER NOT NULL,
      wallet_id TEXT NOT NULL REFERENCES accounting_wallets(id), transfer_wallet_id TEXT REFERENCES accounting_wallets(id),
      category TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', source TEXT NOT NULL, import_key TEXT UNIQUE,
      with_person TEXT NOT NULL DEFAULT '', event TEXT NOT NULL DEFAULT '', members TEXT NOT NULL DEFAULT '', exclude_from_report INTEGER NOT NULL DEFAULT 0,
      metadata_edited INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL);`,
    `CREATE INDEX IF NOT EXISTS accounting_transactions_date ON accounting_transactions(date);`,
    `CREATE INDEX IF NOT EXISTS accounting_transactions_wallet ON accounting_transactions(wallet_id);`,
  ],
});

export const CURRENT_SCHEMA_VERSION = STEPS[STEPS.length - 1].version;

async function readVersion(client: Client): Promise<number> {
  try {
    const r = await client.execute(`SELECT value FROM app_meta WHERE key = 'schema_version'`);
    const v = Number(r.rows[0]?.value ?? 0);
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0; // app_meta does not exist yet → pre-versioned database
  }
}

async function writeVersion(client: Client, v: number) {
  await client.execute({ sql: `INSERT INTO app_meta (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, args: [String(v)] });
}

export interface MigrationReport {
  from: number;
  to: number;
  applied: string[];
  backupPath: string | null;
}

/**
 * Bring the database to CURRENT_SCHEMA_VERSION. Idempotent; safe to call on
 * every boot. Backs up local.db first when at least one step is pending.
 */
export async function runMigrations(client: Client): Promise<MigrationReport> {
  const logger = log('db');
  await client.execute('PRAGMA journal_mode = WAL;').catch(() => {});
  await client.execute('PRAGMA foreign_keys = OFF;').catch(() => {});

  const from = await readVersion(client);
  const pending = STEPS.filter((s) => s.version > from);
  const report: MigrationReport = { from, to: from, applied: [], backupPath: null };

  const hasTables = Number((await client.execute(`SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)).rows[0]?.n ?? 0) > 0;
  if (pending.length > 0 && hasTables && fs.existsSync(dbPath())) {
    // A copy of only local.db must include committed WAL pages before migration.
    const checkpoint = await client.execute('PRAGMA wal_checkpoint(FULL);');
    const state = checkpoint.rows[0];
    if (state && (Number(state.busy ?? 0) !== 0 || Number(state.log ?? 0) > Number(state.checkpointed ?? 0))) {
      throw new Error('Close other database connections before upgrading: a complete backup could not be created.');
    }
    report.backupPath = backupFile(dbPath());
    logger.info('backed up database before migration', { from, to: CURRENT_SCHEMA_VERSION, backup: report.backupPath });
  }

  for (const step of pending) {
    for (const sql of step.statements) await client.execute(sql);
    for (const sql of step.tolerant ?? []) {
      try { await client.execute(sql); } catch { /* column/table already present */ }
    }
    await writeVersion(client, step.version);
    report.to = step.version;
    report.applied.push(`${step.version}: ${step.name}`);
    logger.info('migration applied', { version: step.version, name: step.name });
  }

  for (const sql of NORMALISE) {
    try { await client.execute(sql); } catch (e) { logger.warn('normalise step failed', { sql: sql.slice(0, 60), error: String(e) }); }
  }
  return report;
}
