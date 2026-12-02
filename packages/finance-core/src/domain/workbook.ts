// ─────────────────────────────────────────────────────────────
// domain/workbook.ts — Reference_Data_Master.xlsx → validated rows.
//
// Used by /api/setup/upload (import) and by tests (reconciliation)
// so there is exactly one definition of what a valid workbook is.
// ─────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';
import { z } from 'zod';
import type { SnapshotInput } from './snapshot';
import { toNumber } from './normalize';

export interface ImportIssue {
  severity: 'error' | 'warning' | 'info';
  sheet: string;
  row?: number;
  message: string;
}

const yesNo = z.union([z.boolean(), z.string(), z.number()]).optional().transform((v) => v === true || v === 1 || String(v).trim().toLowerCase() === 'yes' || String(v).trim().toLowerCase() === 'true');
const money = z.union([z.number(), z.string()]).optional().transform((v, ctx) => {
  if (v === undefined || v === '') return 0;
  const value = toNumber(v, NaN);
  if (!Number.isFinite(value)) { ctx.addIssue({ code: 'custom', message: 'Expected a finite number' }); return z.NEVER; }
  return value;
});
const optionalMoney = z.union([z.number(), z.string()]).optional().transform((v, ctx) => {
  if (v === undefined || v === '') return undefined;
  const value = toNumber(v, NaN);
  if (!Number.isFinite(value)) { ctx.addIssue({ code: 'custom', message: 'Expected a finite number' }); return z.NEVER; }
  return value;
});
const str = z.union([z.string(), z.number()]).optional().transform((v) => (v === undefined || v === null ? '' : String(v).trim()));
const isoDate = str.refine((s) => s === '' || /^\d{4}-\d{2}-\d{2}/.test(s), { message: 'Expected YYYY-MM-DD' });
const period = str.refine((s) => /^\d{4}-\d{2}$/.test(s), { message: 'Expected YYYY-MM' });

const PropertyRow = z.object({
  id: str.pipe(z.string().min(1)),
  name: str.pipe(z.string().min(1)),
  unit_number: str,
  room_number: str,
  status: str,
  purchase_price: money,
  market_value: money.pipe(z.number().min(0)),
  outstanding_loan: money.pipe(z.number().min(0)),
  monthly_rent: money.pipe(z.number().min(0)),
  monthly_mortgage: money.pipe(z.number().min(0)),
  tenant_name: str,
  lease_expiry: isoDate,
});

const FeeRow = z.object({
  id: str.pipe(z.string().min(1)),
  property_id: str,
  room_number: str,
  unit_number: str,
  period,
  amount: money.pipe(z.number().min(0)),
  rent_amount: optionalMoney.transform((v) => v ?? null),
  utilities_amount: optionalMoney.transform((v) => v ?? null),
  status: str,
  tenant_name: str,
  payment_date: isoDate,
  notes: str,
});

const AssetRow = z.object({
  id: str.pipe(z.string().min(1)),
  name: str.pipe(z.string().min(1)),
  type: str.transform((s) => s || 'Asset').pipe(z.enum(['Asset', 'Liability'])),
  category: str,
  value: optionalMoney,
  current_value: optionalMoney,
  purchase_value: optionalMoney,
  cost_value: optionalMoney,
  growth_rate: money,
  interest_rate: money,
  institution: str,
  account_number: str,
  notes: str,
  maturity_date: str,
  last_updated: isoDate,
});

const TxnRow = z.object({
  id: str.pipe(z.string().min(1)),
  description: str.pipe(z.string().min(1)),
  date: isoDate.pipe(z.string().min(10)),
  type: str.transform((s) => s || 'Expense').pipe(z.enum(['Income', 'Expense', 'Investment', 'Transfer'])),
  category: str,
  amount: money,
  account: str,
  recurring: yesNo,
  notes: str,
});

const InsRow = z.object({
  id: str.pipe(z.string().min(1)),
  policy_name: str.pipe(z.string().min(1)),
  provider: str,
  type: str,
  coverage: money.pipe(z.number().min(0)),
  annual_premium: money.pipe(z.number().min(0)),
  status: str,
  beneficiary: str,
  start_date: isoDate,
  maturity_date: isoDate,
  tax_deductible: yesNo,
});

const TaxRow = z.object({
  id: str.pipe(z.string().min(1)),
  item: str.pipe(z.string().min(1)),
  tax_year: money.pipe(z.number().int().min(2000)),
  category: str,
  amount: money.pipe(z.number().min(0)),
  max_deductible: optionalMoney.pipe(z.number().min(0).optional()),
  claimed: yesNo,
  document_ref: str,
});

const MilestoneRow = z.object({
  id: str.pipe(z.string().min(1)),
  milestone: str.pipe(z.string().min(1)),
  phase: str,
  target_year: money.pipe(z.number().int().min(2000)),
  target_age: money,
  target_net_worth: money.pipe(z.number().min(0)),
  status: str,
  key_actions: str,
});

function readSheet(wb: XLSX.WorkBook, names: string[]): { name: string; rows: Record<string, unknown>[] } | null {
  const name = names.find((n) => wb.SheetNames.includes(n));
  if (!name) return null;
  return { name, rows: XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name], { defval: undefined }) };
}

function parseRows<T>(sheet: { name: string; rows: Record<string, unknown>[] } | null, schema: z.ZodType<T>, requiredKey: string, issues: ImportIssue[]): T[] {
  if (!sheet) return [];
  const out: T[] = [];
  const seen = new Set<string>();
  sheet.rows.forEach((raw, i) => {
    // skip fully blank rows / section headers
    if (raw[requiredKey] === undefined || raw[requiredKey] === null || String(raw[requiredKey]).trim() === '') return;
    const res = schema.safeParse(raw);
    if (!res.success) {
      issues.push({ severity: 'error', sheet: sheet.name, row: i + 2, message: res.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ') });
      return;
    }
    const id = String((res.data as { id: string }).id);
    if (seen.has(id)) {
      issues.push({ severity: 'error', sheet: sheet.name, row: i + 2, message: `Duplicate id "${id}"` });
      return;
    }
    seen.add(id);
    out.push(res.data);
  });
  return out;
}

export interface WorkbookParseResult {
  input: SnapshotInput;
  issues: ImportIssue[];
  sheetsFound: string[];
  counts: Record<string, number>;
}

/**
 * Parse and validate the master workbook. Never throws on bad rows — each problem becomes an
 * ImportIssue with sheet/row so the user can fix the workbook. Cross-sheet reconciliation
 * warnings are also produced here (rent vs invoice, age vs milestones, liabilities vs loans).
 */
export function workbookToSnapshotInput(wb: XLSX.WorkBook, fileName: string): WorkbookParseResult {
  const issues: ImportIssue[] = [];

  const propSheet = readSheet(wb, ['Properties']);
  const feeSheet = readSheet(wb, ['Invoice_Fees', 'Rental_Fees']);
  const assetSheet = readSheet(wb, ['Assets_Liabilities']);
  const txnSheet = readSheet(wb, ['Transactions']);
  const insSheet = readSheet(wb, ['Insurance_Policies']);
  const taxSheet = readSheet(wb, ['Tax_Deductions']);
  const msSheet = readSheet(wb, ['Milestones']);
  const uaSheet = readSheet(wb, ['User_Assumptions']);

  for (const [name, s] of [['Properties', propSheet], ['Assets_Liabilities', assetSheet], ['Transactions', txnSheet]] as const) {
    if (!s) issues.push({ severity: 'warning', sheet: name, message: `Worksheet "${name}" not found` });
  }

  const properties = parseRows(propSheet, PropertyRow, 'id', issues);
  const rentalFees = parseRows(feeSheet, FeeRow, 'id', issues);
  const assets = parseRows(assetSheet, AssetRow, 'id', issues);
  const transactions = parseRows(txnSheet, TxnRow, 'id', issues);
  const insurancePolicies = parseRows(insSheet, InsRow, 'id', issues);
  const taxDeductions = parseRows(taxSheet, TaxRow, 'id', issues);
  const milestones = parseRows(msSheet, MilestoneRow, 'id', issues);

  // Unique unit/room numbers
  const unitSeen = new Set<string>();
  for (const p of properties) {
    for (const k of new Set([p.unit_number, p.room_number].filter(Boolean))) {
      if (unitSeen.has(k)) issues.push({ severity: 'error', sheet: 'Properties', message: `Unit/room number "${k}" appears on more than one property` });
      unitSeen.add(k);
    }
    if (p.outstanding_loan > p.market_value * 1.5) issues.push({ severity: 'warning', sheet: 'Properties', message: `${p.name}: outstanding loan exceeds 150% of market value` });
  }

  // Fee rows must reference a property
  const keys = new Set(properties.flatMap((p) => [p.id, p.unit_number, p.room_number, p.id.split('-').pop() ?? ''].filter(Boolean)));
  for (const f of rentalFees) {
    const k = f.room_number || f.unit_number;
    if (!keys.has(f.property_id || k)) issues.push({ severity: 'warning', sheet: feeSheet?.name ?? 'Invoice_Fees', message: `Fee ${f.id} references unknown room/unit "${k}"` });
  }
  // Invoice amount vs contract rent
  for (const p of properties) {
    const mine = rentalFees.filter((f) => (f.room_number || f.unit_number) === p.room_number || (f.room_number || f.unit_number) === p.unit_number).sort((a, b) => b.period.localeCompare(a.period));
    const latest = mine[0];
    const latestRent = latest ? (latest.rent_amount ?? latest.amount) : null;
    if (latest && latestRent !== null && latest.status !== 'Vacant' && Math.abs(latestRent - p.monthly_rent) > Math.max(500, p.monthly_rent * 0.1)) {
      issues.push({ severity: 'warning', sheet: 'Invoice_Fees', message: `${p.name}: latest invoice ${latest.rent_amount !== null ? 'rent' : 'total'} ฿${latestRent.toLocaleString()} (${latest.period}) vs Properties monthly_rent ฿${p.monthly_rent.toLocaleString()}` });
    }
  }
  // Mortgage liabilities vs property loans
  const loanTotal = properties.reduce((s, p) => s + p.outstanding_loan, 0);
  const mortgageLiab = assets.filter((a) => a.type === 'Liability' && /real estate|mortgage/i.test(a.category)).reduce((s, a) => s + Math.abs(a.current_value ?? a.value ?? 0), 0);
  if (properties.length > 0 && mortgageLiab > 0 && Math.abs(loanTotal - mortgageLiab) > 1) {
    issues.push({ severity: 'warning', sheet: 'Assets_Liabilities', message: `Mortgage liabilities (฿${mortgageLiab.toLocaleString()}) differ from Properties outstanding loans (฿${loanTotal.toLocaleString()})` });
  }
  // Ledger rent/mortgage vs Properties
  const ledgerRent = transactions.filter((t) => t.type === 'Income' && /rent/i.test(t.category + t.description)).reduce((s, t) => s + Math.abs(t.amount), 0);
  const contractRent = properties.reduce((s, p) => s + p.monthly_rent, 0);
  if (properties.length > 0 && ledgerRent > 0 && Math.abs(ledgerRent - contractRent) > 1) issues.push({ severity: 'warning', sheet: 'Transactions', message: `Rental rows total ฿${ledgerRent.toLocaleString()} but Properties monthly_rent totals ฿${contractRent.toLocaleString()}; Properties is authoritative` });

  // User_Assumptions (key/value)
  let userSettings: Record<string, unknown> | null = null;
  if (uaSheet) {
    const kv: Record<string, unknown> = {};
    for (const r of uaSheet.rows) {
      if (r.field !== undefined && r.value !== undefined) kv[String(r.field)] = r.value;
    }
    const n = (k: string) => {
      if (kv[k] === undefined || kv[k] === null || kv[k] === '') return undefined;
      const value = toNumber(kv[k], NaN);
      if (!Number.isFinite(value)) issues.push({ severity: 'error', sheet: 'User_Assumptions', message: `${k}: Expected a finite number` });
      return value;
    };
    userSettings = {
      name: kv.name !== undefined ? String(kv.name) : undefined,
      currentAge: n('current_age'),
      targetRetirementAge: n('target_retirement_age'),
      lifeExpectancy: n('life_expectancy'),
      targetNetWorth: n('target_net_worth'),
      targetMonthlyPassiveIncome: n('target_monthly_passive_income'),
      assumedInflationRate: n('assumed_inflation_rate'),
      assumedMarketReturn: n('assumed_market_return'),
      assumedMarketVolatility: n('assumed_market_volatility'),
      reCapRateWeight: n('re_cap_rate_weight'),
      reCompWeight: n('re_comp_weight'),
      reBookWeight: n('re_book_weight'),
      ...(kv.locale ? { locale: String(kv.locale) } : {}),
      ...(kv.theme ? { theme: String(kv.theme) } : {}),
      dataSourceFile: fileName,
    };
    const ws = (userSettings.reCapRateWeight as number | undefined) ?? 0.4;
    const wc = (userSettings.reCompWeight as number | undefined) ?? 0.4;
    const wbk = (userSettings.reBookWeight as number | undefined) ?? 0.2;
    if (Math.abs(ws + wc + wbk - 1) > 1e-6) issues.push({ severity: 'warning', sheet: 'User_Assumptions', message: `Blended valuation weights sum to ${(ws + wc + wbk).toFixed(2)}, expected 1.00` });
    const age = userSettings.currentAge as number | undefined;
    const first = [...milestones].sort((a, b) => a.target_year - b.target_year)[0];
    if (age !== undefined && first && first.target_age > 0) {
      const implied = age + (first.target_year - new Date().getFullYear());
      if (Math.abs(implied - first.target_age) > 1) issues.push({ severity: 'warning', sheet: 'Milestones', message: `Milestone "${first.milestone}" says age ${first.target_age} in ${first.target_year}, but User_Assumptions current_age ${age} implies ${implied}` });
    }
  }

  const input: SnapshotInput = {
    properties: properties.map((p) => ({ ...p, unitNumber: p.unit_number || p.id, roomNumber: p.room_number || null, purchasePrice: p.purchase_price, marketValue: p.market_value, outstandingLoan: p.outstanding_loan, monthlyRent: p.monthly_rent, monthlyMortgage: p.monthly_mortgage, tenantName: p.tenant_name || null, leaseExpiry: p.lease_expiry || null, status: p.status || 'Rented' })),
    rentalFees: rentalFees.map((f) => ({ ...f, propertyId: f.property_id || null, unitNumber: f.room_number || f.unit_number || 'Unknown', rentAmount: f.rent_amount, utilitiesAmount: f.utilities_amount, status: f.status || 'Paid', tenantName: f.tenant_name || null, paymentDate: f.payment_date || null, notes: f.notes || null })),
    assets: assets.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      category: a.category || 'Other',
      currentValue: Math.abs(a.current_value ?? a.value ?? 0),
      purchaseValue: Math.abs(a.purchase_value ?? a.cost_value ?? a.current_value ?? a.value ?? 0),
      growthRate: a.growth_rate,
      interestRate: a.interest_rate,
      lastUpdated: a.last_updated || null,
      notes: a.notes || [a.institution, a.account_number].filter(Boolean).join(' · ') || null,
    })),
    transactions: transactions.map((t) => ({ ...t, category: t.category || 'General', account: t.account || null, notes: t.notes || null })),
    insurancePolicies: insurancePolicies.map((i) => ({ id: i.id, policyName: i.policy_name, provider: i.provider || 'General', type: i.type || 'Life', coverage: i.coverage, annualPremium: i.annual_premium, status: i.status || 'Active', beneficiary: i.beneficiary || 'Self', startDate: i.start_date, maturityDate: i.maturity_date, taxDeductible: i.tax_deductible })),
    taxDeductions: taxDeductions.map((t) => ({ id: t.id, item: t.item, taxYear: t.tax_year, category: t.category || 'General', amount: t.amount, maxDeductible: t.max_deductible ?? t.amount, claimed: t.claimed, documentRef: t.document_ref || null })),
    milestones: milestones.map((m) => ({ id: m.id, milestone: m.milestone, phase: m.phase || '', targetYear: m.target_year, targetAge: m.target_age, targetNetWorth: m.target_net_worth, status: m.status || 'Upcoming', keyActions: m.key_actions || null })),
    userSettings,
  };

  return {
    input,
    issues,
    sheetsFound: wb.SheetNames,
    counts: {
      properties: properties.length,
      rentalFees: rentalFees.length,
      assets: assets.length,
      transactions: transactions.length,
      insurancePolicies: insurancePolicies.length,
      taxDeductions: taxDeductions.length,
      milestones: milestones.length,
      userAssumptions: userSettings ? 1 : 0,
    },
  };
}
