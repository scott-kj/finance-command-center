import { z } from 'zod';

export const ACCOUNTING_TYPES = ['income', 'expense', 'transfer', 'adjustment', 'review'] as const;
export type AccountingType = typeof ACCOUNTING_TYPES[number];
export interface AccountingWallet {
  id: string; name: string; currency: string; openingBalanceMinor: number; balanceMinor: number;
}
export interface AccountingTransaction {
  id: string; date: string; type: AccountingType; amountMinor: number; walletId: string;
  transferWalletId: string | null; category: string; note: string; source: string; createdAt: string;
  withPerson: string; event: string; members: string; excludeFromReport: boolean;
}
export interface AccountingImportRow {
  sourceId: string; date: string; wallet: string; currency: string; category: string; note: string;
  amountMinor: number; type: AccountingType; occurrence: number;
  withPerson?: string; event?: string; members?: string; excludeFromReport?: boolean;
  nativeId?: string;
}
export interface AccountingFilters {
  month?: string; walletId?: string; currency?: string; type?: string; category?: string; q?: string;
}
export interface AccountingSummary {
  incomeMinor: number; expenseMinor: number; netMinor: number; transferMinor: number;
  adjustmentMinor: number; reviewMinor: number; reviewCount: number; excludedCount: number; transactionCount: number;
}
export interface AccountingData {
  wallets: AccountingWallet[]; transactions: AccountingTransaction[]; months: string[];
  currencies: string[]; categories: string[]; currency: string; summary: AccountingSummary;
  monthly: { month: string; incomeMinor: number; expenseMinor: number; netMinor: number }[];
  spending: { category: string; amountMinor: number }[];
}
export interface AccountingImportPreview {
  totalRows: number; newRows: number; duplicateRows: number; updatedRows: number; protectedRows: number; walletsToCreate: { name: string; currency: string }[];
  warnings: string[]; errors: string[]; reviewCount: number; dateFrom: string | null; dateTo: string | null;
  totals: { currency: string; inflowMinor: number; outflowMinor: number; netMinor: number }[];
  sample: AccountingImportRow[]; fingerprint: string;
}

/** Ledger precision is hundredths of the wallet currency, with no implicit FX conversion. */
const minor = z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000);
export function isAccountingDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1900 || year > 2200) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
export const accountingWalletSchema = z.object({
  name: z.string().trim().min(1).max(100), currency: z.string().regex(/^[A-Z]{3}$/),
  openingBalanceMinor: minor.default(0),
});
export const accountingTransactionSchema = z.object({
  date: z.string().refine(isAccountingDate, 'Enter a valid date'), type: z.enum(ACCOUNTING_TYPES),
  amountMinor: minor.refine((n) => n !== 0, 'Amount must not be zero'), walletId: z.string().min(1),
  transferWalletId: z.string().min(1).nullable().optional().default(null),
  category: z.string().trim().min(1).max(150), note: z.string().max(5000).default(''),
  withPerson: z.string().max(1000).default(''), event: z.string().max(1000).default(''),
  members: z.string().max(1000).default(''), excludeFromReport: z.boolean().default(false),
}).superRefine((value, ctx) => {
  if (value.type === 'income' && value.amountMinor <= 0) ctx.addIssue({ code: 'custom', path: ['amountMinor'], message: 'Income must be positive' });
  if (value.type === 'expense' && value.amountMinor >= 0) ctx.addIssue({ code: 'custom', path: ['amountMinor'], message: 'Expense must be negative' });
  if (value.transferWalletId && value.type !== 'transfer') ctx.addIssue({ code: 'custom', path: ['transferWalletId'], message: 'Only a transfer can have a destination wallet' });
  if (value.transferWalletId === value.walletId) ctx.addIssue({ code: 'custom', path: ['transferWalletId'], message: 'Choose a different destination wallet' });
  if (value.transferWalletId && value.amountMinor >= 0) ctx.addIssue({ code: 'custom', path: ['amountMinor'], message: 'A linked transfer must debit its source wallet' });
});
/** Calculate classified cash flow independently from wallet balances. @devonly */
export function accountingSummary(rows: AccountingTransaction[]): AccountingSummary {
  const out: AccountingSummary = { incomeMinor: 0, expenseMinor: 0, netMinor: 0, transferMinor: 0, adjustmentMinor: 0, reviewMinor: 0, reviewCount: 0, excludedCount: 0, transactionCount: rows.length };
  for (const row of rows) {
    if (row.excludeFromReport) { out.excludedCount++; continue; }
    if (row.type === 'review') { out.reviewCount++; out.reviewMinor += row.amountMinor; }
    if (row.type === 'income') out.incomeMinor += row.amountMinor;
    else if (row.type === 'expense') out.expenseMinor -= row.amountMinor;
    else if (row.type === 'transfer') out.transferMinor += Math.abs(row.amountMinor);
    else if (row.type === 'adjustment') out.adjustmentMinor += row.amountMinor;
  }
  out.netMinor = out.incomeMinor - out.expenseMinor;
  return out;
}

export function buildAccountingData(wallets: Omit<AccountingWallet, 'balanceMinor'>[], rows: AccountingTransaction[], filters: AccountingFilters = {}): AccountingData {
  const currencies = Array.from(new Set(wallets.map((w) => w.currency))).sort();
  const currency = filters.currency || (currencies.includes('THB') ? 'THB' : currencies[0]) || 'THB';
  const walletById = new Map(wallets.map((w) => [w.id, w]));
  const balances = new Map(wallets.map((w) => [w.id, w.openingBalanceMinor]));
  for (const row of rows) {
    balances.set(row.walletId, (balances.get(row.walletId) ?? 0) + row.amountMinor);
    if (row.transferWalletId) balances.set(row.transferWalletId, (balances.get(row.transferWalletId) ?? 0) - row.amountMinor);
  }
  const query = filters.q?.trim().toLocaleLowerCase();
  const matching = rows.filter((row) => walletById.get(row.walletId)?.currency === currency
    && (!filters.walletId || row.walletId === filters.walletId || row.transferWalletId === filters.walletId)
    && (!filters.type || row.type === filters.type)
    && (filters.type !== 'review' || !row.excludeFromReport)
    && (!filters.category || row.category === filters.category)
    && (!query || `${row.note} ${row.category} ${row.withPerson} ${row.event} ${row.members} ${walletById.get(row.walletId)?.name ?? ''}`.toLocaleLowerCase().includes(query)));
  const filtered = matching.filter((row) => !filters.month || filters.month === 'all' || row.date.startsWith(filters.month));
  const months = Array.from(new Set(rows.map((row) => row.date.slice(0, 7)))).sort().reverse();
  const monthlyMap = new Map<string, AccountingTransaction[]>();
  for (const row of matching) {
    const month = row.date.slice(0, 7);
    const items = monthlyMap.get(month);
    if (items) items.push(row); else monthlyMap.set(month, [row]);
  }
  const endMonth = filters.month && filters.month !== 'all' ? filters.month : months[0];
  const monthly = [...monthlyMap].filter(([month]) => !endMonth || month <= endMonth).sort(([a], [b]) => a.localeCompare(b)).slice(-12)
    .map(([month, items]) => ({ month, ...accountingSummary(items) }));
  const spendingMap = new Map<string, number>();
  for (const row of filtered) if (row.type === 'expense' && !row.excludeFromReport) spendingMap.set(row.category, (spendingMap.get(row.category) ?? 0) - row.amountMinor);
  return {
    wallets: wallets.map((wallet) => ({ ...wallet, balanceMinor: balances.get(wallet.id) ?? wallet.openingBalanceMinor })),
    transactions: filtered.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)),
    currencies, currency, months, categories: Array.from(new Set(rows.map((r) => r.category))).sort(),
    summary: accountingSummary(filtered), monthly,
    spending: [...spendingMap].map(([category, amountMinor]) => ({ category, amountMinor })).sort((a, b) => b.amountMinor - a.amountMinor),
  };
}

/** Quote every field and neutralize spreadsheet formula prefixes in user-entered strings. */
export function accountingCsv(data: AccountingData): string {
  const wallets = new Map(data.wallets.map((w) => [w.id, w]));
  const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const safe = (value: string) => /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  const header = ['Id', 'Date', 'Category', 'Amount', 'Currency', 'Note', 'Wallet', 'Type', 'With', 'Event', 'Members', 'Exclude from report', 'Format', 'Source transaction id'];
  const rows: string[][] = [];
  for (const row of data.transactions) {
    const wallet = wallets.get(row.walletId)!;
    const metadata = [safe(row.withPerson), safe(row.event), safe(row.members), String(row.excludeFromReport), 'Finance Command Center 1', row.id];
    rows.push([row.id, row.date, safe(row.category), (row.amountMinor / 100).toFixed(2), wallet.currency, safe(row.note), safe(wallet.name), row.type, ...metadata]);
    // Export both wallet legs: importing this file preserves balances and avoids fabricating income.
    if (row.transferWalletId) {
      const destination = wallets.get(row.transferWalletId)!;
      rows.push([`${row.id}:destination`, row.date, safe(row.category), (-row.amountMinor / 100).toFixed(2), destination.currency, safe(row.note), safe(destination.name), row.type, ...metadata]);
    }
  }
  return '\uFEFF' + [header, ...rows].map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';
}
