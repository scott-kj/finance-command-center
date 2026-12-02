// ─────────────────────────────────────────────────────────────
// domain/engine/cashflow.ts — 2. Monthly cash flow
//
// Reference-month schedule from the Transactions ledger, with rent and mortgage
// superseded by the Properties sheet.
// Pure, deterministic, side-effect free; see docs/FORMULAS.md.
// ─────────────────────────────────────────────────────────────

import type { Transaction } from '../types';
import type { NormalizedProperty } from '../normalize';
import { safeDiv, type DataWarning, type Ratio } from './shared';

export interface CashflowLine {
  category: string;
  amount: number;
  /** share of gross inflow (income lines) or of gross outflow (expense lines), decimal */
  share: number;
}

export interface MonthlyCashflow {
  /** YYYY-MM of the ledger month used as the monthly schedule, or null when the ledger is empty */
  referenceMonth: string | null;
  earnedIncome: number;
  salaryIncome: number;
  sideIncome: number;
  otherEarnedIncome: number;
  /** Contract rent from the Properties sheet */
  grossRentalRevenue: number;
  mortgageExpense: number;
  netRentalCashFlow: number;
  livingExpenses: number;
  insuranceExpenses: number;
  otherExpenses: number;
  dcaInvestments: number;
  grossInflow: number;
  /** living + insurance + other + mortgage (excludes DCA, which is capital retained) */
  grossOutflow: number;
  /** inflow − outflow − DCA: cash left after all commitments */
  liquidSurplus: number;
  /** (surplus + DCA) / inflow — total capital retained, decimal */
  savingsRate: Ratio;
  /** surplus / inflow — decimal */
  liquidSurplusRate: Ratio;
  incomeLines: CashflowLine[];
  expenseLines: CashflowLine[];
  /** Every ledger row tagged with its `scheduleRole`, plus derived rent/mortgage rows from Properties */
  ledger: Transaction[];
  /** How many rows fell into each role — lets the UI explain the schedule */
  scheduleCounts: { current: number; carried: number; superseded: number; ignored: number; derived: number };
  warnings: DataWarning[];
}

const RENT_CATEGORIES = new Set(['rental', 'real estate rent', 'rent']);
const MORTGAGE_CATEGORIES = new Set(['mortgage', 'real estate mortgage', 'mortgage & condo fees']);

function isRentRow(t: Transaction): boolean {
  const cat = String(t.category).toLowerCase();
  const d = t.description.toLowerCase();
  return RENT_CATEGORIES.has(cat) || d.includes('rental income') || d.includes('rent inflow');
}
function isMortgageRow(t: Transaction): boolean {
  const cat = String(t.category).toLowerCase();
  const d = t.description.toLowerCase();
  return MORTGAGE_CATEGORIES.has(cat) || d.includes('mortgage');
}

/**
 * The Transactions sheet is a monthly schedule, not a full history. Rules:
 *  • Reference month = the latest `YYYY-MM` present in the ledger.
 *  • Rows dated in the reference month are counted ('current').
 *  • Recurring rows from earlier months are carried forward ('carried') unless a row with the same
 *    category + description exists in the reference month — so adding one new row for a new month
 *    never wipes out the salary, living costs or DCA recorded the month before.
 *  • Non-recurring rows from earlier months are ignored ('ignored').
 *  • Rent and mortgage rows are advisory: the canonical schedule comes from the Properties sheet.
 *    They are kept in the ledger marked 'superseded' with the amount that replaced them.
 */
function rowKey(t: Transaction): string {
  return `${t.type}|${String(t.category).toLowerCase()}|${t.description.trim().toLowerCase()}`;
}

/**
 * Monthly cash flow for the reference month (latest YYYY-MM in the ledger). Recurring rows from
 * earlier months are carried forward; rent and mortgage come from Properties and supersede ledger rows.
 * Returns gross inflow/outflow, surplus, savings rate, the decorated ledger and reconciliation warnings.
 */
export function computeMonthlyCashflow(transactions: Transaction[], properties: NormalizedProperty[], asOf: Date): MonthlyCashflow {
  const warnings: DataWarning[] = [];
  const months = Array.from(new Set(transactions.map((t) => t.date.slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m)))).sort();
  const referenceMonth = months.length > 0 ? months[months.length - 1] : null;

  const currentRows = referenceMonth ? transactions.filter((t) => t.date.startsWith(referenceMonth)) : transactions;
  const currentKeys = new Set(currentRows.map(rowKey));
  const carried: Transaction[] = [];
  const ignored: Transaction[] = [];
  const seenCarried = new Set<string>();
  // newest first so the most recent occurrence of a recurring item is the one carried
  const earlier = referenceMonth ? transactions.filter((t) => !t.date.startsWith(referenceMonth)).sort((a, b) => b.date.localeCompare(a.date)) : [];
  for (const t of earlier) {
    const k = rowKey(t);
    if (t.recurring && !currentKeys.has(k) && !seenCarried.has(k)) {
      seenCarried.add(k);
      carried.push(t);
    } else {
      ignored.push(t);
    }
  }
  if (carried.length > 0) {
    warnings.push({
      code: 'CARRIED_RECURRING_ROWS',
      severity: 'info',
      message: `${carried.length} recurring item(s) carried forward into ${referenceMonth} from earlier months (no ${referenceMonth} row found): ${carried.map((t) => t.description).slice(0, 4).join(', ')}${carried.length > 4 ? '…' : ''}.`,
      context: { ids: carried.map((t) => t.id) },
    });
  }
  if (ignored.length > 0) {
    warnings.push({ code: 'MULTI_MONTH_LEDGER', severity: 'info', message: `${ignored.length} non-recurring row(s) from months before ${referenceMonth} are not part of the monthly schedule.`, context: { months, ids: ignored.map((t) => t.id) } });
  }

  const scheduleRows = [...currentRows.map((t) => ({ ...t, scheduleRole: 'current' as const })), ...carried.map((t) => ({ ...t, scheduleRole: 'carried' as const }))];
  const rentRows = scheduleRows.filter((t) => t.type === 'Income' && isRentRow(t));
  const mortgageRows = scheduleRows.filter((t) => t.type === 'Expense' && isMortgageRow(t));
  const base = scheduleRows.filter((t) => !(t.type === 'Income' && isRentRow(t)) && !(t.type === 'Expense' && isMortgageRow(t)));

  const ledgerRent = rentRows.reduce((s, t) => s + Math.abs(t.amount), 0);
  const ledgerMortgage = mortgageRows.reduce((s, t) => s + Math.abs(t.amount), 0);
  const propertySchedule = properties.length > 0;
  const grossRentalRevenue = propertySchedule ? properties.reduce((s, p) => s + p.monthlyRent, 0) : ledgerRent;
  const mortgageExpense = propertySchedule ? properties.reduce((s, p) => s + p.monthlyMortgage, 0) : ledgerMortgage;
  if (properties.length > 0 && rentRows.length > 0 && Math.abs(ledgerRent - grossRentalRevenue) > 0.5) {
    warnings.push({ code: 'LEDGER_RENT_MISMATCH', severity: 'warning', message: `Transactions sheet rent (฿${ledgerRent.toLocaleString()}) differs from Properties sheet rent (฿${grossRentalRevenue.toLocaleString()}); Properties used.` });
  }
  if (properties.length > 0 && mortgageRows.length > 0 && Math.abs(ledgerMortgage - mortgageExpense) > 0.5) {
    warnings.push({ code: 'LEDGER_MORTGAGE_MISMATCH', severity: 'warning', message: `Transactions sheet mortgage (฿${ledgerMortgage.toLocaleString()}) differs from Properties sheet mortgage (฿${mortgageExpense.toLocaleString()}); Properties used.` });
  }

  const incomeBy = new Map<string, number>();
  const expenseBy = new Map<string, number>();
  let dcaInvestments = 0;
  for (const t of base) {
    const amt = Math.abs(t.amount);
    if (t.type === 'Income') incomeBy.set(t.category, (incomeBy.get(t.category) ?? 0) + amt);
    else if (t.type === 'Expense') expenseBy.set(t.category, (expenseBy.get(t.category) ?? 0) + amt);
    else if (t.type === 'Investment') dcaInvestments += amt;
  }

  const salaryIncome = incomeBy.get('Salary') ?? 0;
  const sideIncome = incomeBy.get('Side Income') ?? 0;
  const earnedIncome = Array.from(incomeBy.values()).reduce((s, v) => s + v, 0);
  const otherEarnedIncome = earnedIncome - salaryIncome - sideIncome;

  const livingExpenses = expenseBy.get('Living') ?? 0;
  const insuranceExpenses = expenseBy.get('Insurance') ?? 0;
  const nonMortgageExpenses = Array.from(expenseBy.values()).reduce((s, v) => s + v, 0);
  const otherExpenses = nonMortgageExpenses - livingExpenses - insuranceExpenses;

  const grossInflow = earnedIncome + grossRentalRevenue;
  const grossOutflow = nonMortgageExpenses + mortgageExpense;
  const liquidSurplus = grossInflow - grossOutflow - dcaInvestments;

  const incomeLines: CashflowLine[] = [
    ...Array.from(incomeBy.entries()).map(([category, amount]) => ({ category, amount, share: grossInflow > 0 ? amount / grossInflow : 0 })),
    ...(grossRentalRevenue > 0 ? [{ category: propertySchedule ? 'Rental (contract)' : 'Rental (ledger)', amount: grossRentalRevenue, share: grossInflow > 0 ? grossRentalRevenue / grossInflow : 0 }] : []),
  ].sort((a, b) => b.amount - a.amount);
  const expenseLines: CashflowLine[] = [
    ...Array.from(expenseBy.entries()).map(([category, amount]) => ({ category, amount, share: grossOutflow > 0 ? amount / grossOutflow : 0 })),
    ...(mortgageExpense > 0 ? [{ category: 'Mortgage', amount: mortgageExpense, share: grossOutflow > 0 ? mortgageExpense / grossOutflow : 0 }] : []),
  ].sort((a, b) => b.amount - a.amount);

  // Ledger for display: every user row (with its schedule role) + one derived rent & mortgage row per property.
  const stamp = referenceMonth ? `${referenceMonth}-01` : asOf.toISOString().slice(0, 10);
  const perPropertyRent = properties.length > 0 ? grossRentalRevenue : 0;
  const perPropertyMortgage = properties.length > 0 ? mortgageExpense : 0;
  const ledger: Transaction[] = [
    ...base,
    ...rentRows.map((t) => propertySchedule ? { ...t, scheduleRole: 'superseded' as const, supersededBy: perPropertyRent } : t),
    ...mortgageRows.map((t) => propertySchedule ? { ...t, scheduleRole: 'superseded' as const, supersededBy: perPropertyMortgage } : t),
    ...ignored.map((t) => ({ ...t, scheduleRole: 'ignored' as const })),
  ];
  for (const p of properties) {
    const room = p.roomNumber ?? p.unitNumber;
    if (p.monthlyMortgage > 0) {
      ledger.push({ id: `re-mortgage-${p.id}`, description: `${p.name} — Mortgage (Room ${room})`, date: stamp, type: 'Expense', category: 'Mortgage', amount: -p.monthlyMortgage, account: 'Properties sheet', recurring: true, notes: 'Derived from Properties.monthly_mortgage', scheduleRole: 'derived' });
    }
    if (p.monthlyRent > 0) {
      ledger.push({ id: `re-rent-${p.id}`, description: `${p.name} — Contract Rent (Room ${room})`, date: stamp, type: 'Income', category: 'Rental', amount: p.monthlyRent, account: 'Properties sheet', recurring: true, notes: 'Derived from Properties.monthly_rent', scheduleRole: 'derived' });
    }
  }
  ledger.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

  return {
    referenceMonth,
    earnedIncome,
    salaryIncome,
    sideIncome,
    otherEarnedIncome,
    grossRentalRevenue,
    mortgageExpense,
    netRentalCashFlow: grossRentalRevenue - mortgageExpense,
    livingExpenses,
    insuranceExpenses,
    otherExpenses,
    dcaInvestments,
    grossInflow,
    grossOutflow,
    liquidSurplus,
    savingsRate: safeDiv(liquidSurplus + dcaInvestments, grossInflow),
    liquidSurplusRate: safeDiv(liquidSurplus, grossInflow),
    incomeLines,
    expenseLines,
    ledger,
    scheduleCounts: {
      current: ledger.filter((t) => t.scheduleRole === 'current').length,
      carried: ledger.filter((t) => t.scheduleRole === 'carried').length,
      superseded: ledger.filter((t) => t.scheduleRole === 'superseded').length,
      ignored: ledger.filter((t) => t.scheduleRole === 'ignored').length,
      derived: ledger.filter((t) => t.scheduleRole === 'derived').length,
    },
    warnings,
  };
}
