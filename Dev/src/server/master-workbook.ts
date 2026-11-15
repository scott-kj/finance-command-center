// ─────────────────────────────────────────────────────────────
// server/master-workbook.ts — local.db → Reference_Data_Master.xlsx
//
// Single builder used by:
//   • GET  /api/setup/export        (download a copy)
//   • POST /api/setup/write-master  (commit to the master workbook on disk)
//
// Only the nine managed sheets are rewritten. Any other sheet in the
// existing workbook (Client_Discovery, README …) is preserved as-is.
// Column names match domain/workbook.ts (and domain/investments.ts for
// Investment_Portfolio) exactly, so what is written can always be re-imported.
// ─────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';
import * as fs from 'fs';
import * as path from 'path';
import { eq } from 'drizzle-orm';
import { db, ensureDatabaseSchema } from '@/db';
import * as schema from '@/db/schema';
import { buildInvestmentSheet } from '@/domain/portfolio-sheet';
import { backupFile, resolveMasterWorkbookPath } from './paths';

const MANAGED_SHEETS = ['Properties', 'Invoice_Fees', 'Assets_Liabilities', 'Transactions', 'Insurance_Policies', 'Tax_Deductions', 'Milestones', 'User_Assumptions', 'Investment_Portfolio'] as const;

/**
 * Absolute path of the master workbook: the file chosen in /user-setup
 * (userSettings.masterWorkbookPath) or APP_DATA_DIR/Ref File/Reference_Data_Master.xlsx.
 */
export async function masterWorkbookPath(): Promise<string> {
  await ensureDatabaseSchema();
  const [row] = await db.select({ p: schema.userSettings.masterWorkbookPath }).from(schema.userSettings).where(eq(schema.userSettings.id, 'current_user'));
  return resolveMasterWorkbookPath(row?.p);
}

/** Persist the user's chosen workbook path (null = back to the default location). */
export async function setMasterWorkbookPath(p: string | null): Promise<string> {
  await ensureDatabaseSchema();
  const now = new Date().toISOString();
  await db
    .insert(schema.userSettings)
    .values({ id: 'current_user', masterWorkbookPath: p, updatedAt: now })
    .onConflictDoUpdate({ target: schema.userSettings.id, set: { masterWorkbookPath: p, updatedAt: now } });
  return resolveMasterWorkbookPath(p);
}

const blank = (v: unknown) => (v === null || v === undefined ? '' : v);

/** Build the managed sheets from the database. */
async function buildManagedSheets(): Promise<Record<(typeof MANAGED_SHEETS)[number], XLSX.WorkSheet>> {
  await ensureDatabaseSchema();
  const [props, fees, assets, txs, insurance, tax, milestones, settings, holdings] = await Promise.all([
    db.select().from(schema.properties),
    db.select().from(schema.rentalFees),
    db.select().from(schema.assets),
    db.select().from(schema.transactions),
    db.select().from(schema.insurancePolicies),
    db.select().from(schema.taxDeductions),
    db.select().from(schema.milestones),
    db.select().from(schema.userSettings),
    db.select().from(schema.investmentHoldings),
  ]);
  const u = settings.find((s) => s.id === 'current_user') ?? settings[0] ?? null;

  return {
    Properties: XLSX.utils.json_to_sheet(
      props.sort((a, b) => a.id.localeCompare(b.id)).map((p) => ({
        id: p.id, unit_number: p.unitNumber, room_number: blank(p.roomNumber), name: p.name, status: p.status,
        purchase_price: p.purchasePrice, market_value: p.marketValue, outstanding_loan: p.outstandingLoan,
        monthly_rent: p.monthlyRent, monthly_mortgage: p.monthlyMortgage, tenant_name: blank(p.tenantName), lease_expiry: blank(p.leaseExpiry),
      })),
      { header: ['id', 'unit_number', 'room_number', 'name', 'status', 'purchase_price', 'market_value', 'outstanding_loan', 'monthly_rent', 'monthly_mortgage', 'tenant_name', 'lease_expiry'] },
    ),
    Invoice_Fees: XLSX.utils.json_to_sheet(
      fees.sort((a, b) => b.period.localeCompare(a.period) || a.unitNumber.localeCompare(b.unitNumber)).map((f) => ({
        id: f.id, room_number: f.unitNumber, period: f.period, amount: f.amount, rent_amount: blank(f.rentAmount), utilities_amount: blank(f.utilitiesAmount),
        status: f.status, tenant_name: blank(f.tenantName), payment_date: blank(f.paymentDate), notes: blank(f.notes),
      })),
      { header: ['id', 'room_number', 'period', 'amount', 'rent_amount', 'utilities_amount', 'status', 'tenant_name', 'payment_date', 'notes'] },
    ),
    Assets_Liabilities: XLSX.utils.json_to_sheet(
      assets.map((a) => ({
        id: a.id, name: a.name, type: a.type, category: a.category,
        // Liabilities are written negative to match the owner's original convention; the importer accepts either sign.
        value: a.type === 'Liability' ? -Math.abs(a.currentValue) : a.currentValue,
        purchase_value: a.purchaseValue, growth_rate: a.growthRate ?? 0,
        interest_rate: a.interestRate ?? 0, notes: blank(a.notes),
      })),
      { header: ['id', 'name', 'type', 'category', 'value', 'purchase_value', 'growth_rate', 'interest_rate', 'notes'] },
    ),
    Transactions: XLSX.utils.json_to_sheet(
      txs.sort((a, b) => b.date.localeCompare(a.date)).map((t) => ({
        id: t.id, description: t.description, date: t.date, type: t.type, category: t.category, amount: t.amount,
        account: blank(t.account), recurring: t.recurring ? 'Yes' : 'No', notes: blank(t.notes),
      })),
      { header: ['id', 'description', 'date', 'type', 'category', 'amount', 'account', 'recurring', 'notes'] },
    ),
    Insurance_Policies: XLSX.utils.json_to_sheet(
      insurance.map((i) => ({
        id: i.id, policy_name: i.policyName, provider: i.provider, type: i.type, coverage: i.coverage, annual_premium: i.annualPremium,
        status: i.status, beneficiary: i.beneficiary, start_date: i.startDate, maturity_date: i.maturityDate, tax_deductible: i.taxDeductible ? 'Yes' : 'No',
      })),
      { header: ['id', 'policy_name', 'provider', 'type', 'coverage', 'annual_premium', 'status', 'beneficiary', 'start_date', 'maturity_date', 'tax_deductible'] },
    ),
    Tax_Deductions: XLSX.utils.json_to_sheet(
      tax.map((t) => ({
        id: t.id, item: t.item, tax_year: t.taxYear, category: t.category, amount: t.amount, max_deductible: t.maxDeductible,
        claimed: t.claimed ? 'Yes' : 'No', document_ref: blank(t.documentRef),
      })),
      { header: ['id', 'item', 'tax_year', 'category', 'amount', 'max_deductible', 'claimed', 'document_ref'] },
    ),
    Milestones: XLSX.utils.json_to_sheet(
      milestones.sort((a, b) => a.targetYear - b.targetYear).map((m) => ({
        id: m.id, milestone: m.milestone, phase: m.phase, target_year: m.targetYear, target_age: m.targetAge,
        target_net_worth: m.targetNetWorth, status: m.status, key_actions: blank(m.keyActions),
      })),
      { header: ['id', 'milestone', 'phase', 'target_year', 'target_age', 'target_net_worth', 'status', 'key_actions'] },
    ),
    // Written from the database verbatim — no defaults, so the sheet always mirrors the Profile page.
    User_Assumptions: XLSX.utils.json_to_sheet(
      [
        ['name', u?.name],
        ['current_age', u?.currentAge],
        ['target_retirement_age', u?.targetRetirementAge],
        ['life_expectancy', u?.lifeExpectancy],
        ['target_net_worth', u?.targetNetWorth],
        ['target_monthly_passive_income', u?.targetMonthlyPassiveIncome],
        ['assumed_inflation_rate', u?.assumedInflationRate],
        ['assumed_market_return', u?.assumedMarketReturn],
        ['assumed_market_volatility', u?.assumedMarketVolatility],
        ['re_cap_rate_weight', u?.reCapRateWeight],
        ['re_comp_weight', u?.reCompWeight],
        ['re_book_weight', u?.reBookWeight],
      ].map(([field, value]) => ({ field, value: blank(value) })),
      { header: ['field', 'value'] },
    ),
    // Sectioned layout with live formulas (funds → stocks → cash → portfolio total); see domain/investments.ts.
    Investment_Portfolio: buildInvestmentSheet(holdings, { asOf: holdings.map((h) => h.asOf ?? '').sort().pop() || undefined }),
  };
}

/**
 * Carry over columns the database does not model (e.g. institution, account_number,
 * maturity_date) from the existing sheet, matched by `id`, so hand-entered detail survives a write.
 */
function carryOverExtraColumns(existing: XLSX.WorkSheet | undefined, fresh: XLSX.WorkSheet): XLSX.WorkSheet {
  if (!existing) return fresh;
  const oldRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(existing, { defval: undefined });
  const newRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(fresh, { defval: '' });
  if (newRows.length === 0 || oldRows.length === 0 || !('id' in newRows[0])) return fresh;
  const newCols = new Set(Object.keys(newRows[0]));
  const extraCols: string[] = [];
  for (const r of oldRows) for (const k of Object.keys(r)) if (!newCols.has(k) && !extraCols.includes(k)) extraCols.push(k);
  if (extraCols.length === 0) return fresh;
  const byId = new Map(oldRows.map((r) => [String(r.id), r]));
  const merged = newRows.map((r) => {
    const old = byId.get(String(r.id));
    const out: Record<string, unknown> = { ...r };
    for (const k of extraCols) out[k] = old?.[k] ?? '';
    return out;
  });
  return XLSX.utils.json_to_sheet(merged, { header: [...Object.keys(newRows[0]), ...extraCols] });
}

/** Merge managed sheets into `base` (an existing workbook or a new one), preserving every other sheet. */
function mergeIntoWorkbook(base: XLSX.WorkBook | null, sheets: Awaited<ReturnType<typeof buildManagedSheets>>): XLSX.WorkBook {
  const wb = base ?? XLSX.utils.book_new();
  for (const name of MANAGED_SHEETS) {
    // User_Assumptions is a field/value list and Investment_Portfolio is sectioned — neither is a flat id-keyed table.
    const ws = name === 'User_Assumptions' || name === 'Investment_Portfolio' ? sheets[name] : carryOverExtraColumns(wb.Sheets[name], sheets[name]);
    if (wb.SheetNames.includes(name)) wb.Sheets[name] = ws;
    else XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return wb;
}

/** Full workbook as a buffer (for download). Uses the on-disk master as the base when it exists. */
export async function buildMasterWorkbookBuffer(): Promise<Buffer> {
  const MASTER_PATH = await masterWorkbookPath();
  const base = fs.existsSync(MASTER_PATH) ? XLSX.read(fs.readFileSync(MASTER_PATH), { type: 'buffer' }) : null;
  const wb = mergeIntoWorkbook(base, await buildManagedSheets());
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export interface WriteMasterResult {
  path: string;
  backupPath: string | null;
  sheetsWritten: string[];
  preservedSheets: string[];
  bytes: number;
}

/**
 * Load the on-disk master (or a new workbook), let `mutate` change it, then back up the
 * old file and write the result atomically (temp file + rename) so a crash never leaves
 * a truncated master. Shared by the full commit and the single-sheet writers.
 */
async function commitMaster(mutate: (wb: XLSX.WorkBook) => void | Promise<void>, sheetsWritten: readonly string[]): Promise<WriteMasterResult> {
  const MASTER_PATH = await masterWorkbookPath();
  const exists = fs.existsSync(MASTER_PATH);
  const wb = exists ? XLSX.read(fs.readFileSync(MASTER_PATH), { type: 'buffer' }) : XLSX.utils.book_new();
  await mutate(wb);
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  // Timestamped copy into APP_DATA_DIR/backups before every master write.
  const backupPath = exists ? backupFile(MASTER_PATH) : null;
  fs.mkdirSync(path.dirname(MASTER_PATH), { recursive: true });
  const tmp = `${MASTER_PATH}.tmp`;
  fs.writeFileSync(tmp, buffer);
  fs.renameSync(tmp, MASTER_PATH);
  return {
    path: MASTER_PATH,
    backupPath,
    sheetsWritten: [...sheetsWritten],
    preservedSheets: wb.SheetNames.filter((n) => !sheetsWritten.includes(n)),
    bytes: buffer.length,
  };
}

/** Commit the database to the master workbook on disk (backup first). */
export async function writeMasterWorkbook(): Promise<WriteMasterResult> {
  const sheets = await buildManagedSheets();
  return commitMaster((wb) => { mergeIntoWorkbook(wb, sheets); }, MANAGED_SHEETS);
}

/**
 * Rewrite only the Investment_Portfolio sheet from `holdings`, leaving every other
 * sheet untouched. Used by the Investment_Portfolio_Summary sync so a startup sync
 * never overwrites sheets the user may be editing by hand.
 */
export async function writeInvestmentSheetToMaster(holdings: Parameters<typeof buildInvestmentSheet>[0], asOf?: string): Promise<WriteMasterResult> {
  const ws = buildInvestmentSheet(holdings, { asOf });
  return commitMaster((wb) => {
    if (wb.SheetNames.includes('Investment_Portfolio')) wb.Sheets.Investment_Portfolio = ws;
    else XLSX.utils.book_append_sheet(wb, ws, 'Investment_Portfolio');
  }, ['Investment_Portfolio']);
}
