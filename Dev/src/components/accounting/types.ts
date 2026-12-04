import type { AccountingType } from '@/domain/accounting';
export type { AccountingType as EntryType, AccountingWallet as Wallet, AccountingTransaction as Entry, AccountingData } from '@/domain/accounting';

export const ENTRY_LABELS: Record<AccountingType, string> = {
  income: 'Income', expense: 'Expense', transfer: 'Transfer', adjustment: 'Adjustment', review: 'Needs review',
};
export function money(value: number, currency: string): string {
  return new Intl.NumberFormat('en-GB', {style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2}).format(value / 100);
}
export function monthName(month: string, short = false): string {
  return new Date(`${month}-01T12:00:00`).toLocaleDateString('en-GB', { month: short ? 'short' : 'long', year: 'numeric' });
}
export function dateName(date: string): string {
  return new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
}
export function localDate(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function minorFromInput(value: string): number | null {
  if (!/^-?\d+(\.\d{1,2})?$/.test(value.trim())) return null;
  const result = Math.round(Number(value) * 100);
  return Number.isSafeInteger(result) ? result : null;
}
