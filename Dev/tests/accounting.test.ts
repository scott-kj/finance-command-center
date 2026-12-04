import { describe, expect, it } from 'vitest';
import { accountingCsv, accountingTransactionSchema, buildAccountingData, type AccountingTransaction } from '@/domain/accounting';
import { parseAccountingCsv } from '@/domain/accounting-csv';

const wallets = [
  { id: 'cash', name: 'Cash', currency: 'THB', openingBalanceMinor: 10000 },
  { id: 'bank', name: 'Bank', currency: 'THB', openingBalanceMinor: 0 },
  { id: 'usd', name: 'USD', currency: 'USD', openingBalanceMinor: 0 },
];
const transaction = (values: Partial<AccountingTransaction>): AccountingTransaction => ({
  id: 'one', date: '2026-01-01', type: 'expense', amountMinor: -150, walletId: 'cash', transferWalletId: null,
  category: 'Food', note: '', source: 'manual', createdAt: '2026-01-01T00:00:00Z',
  withPerson: '', event: '', members: '', excludeFromReport: false, ...values,
});
const rows = [transaction({ id: 'salary', type: 'income', amountMinor: 50000 }), transaction({ id: 'food' }),
  transaction({ id: 'move', type: 'transfer', amountMinor: -5000, transferWalletId: 'bank' }),
  transaction({ id: 'debt', type: 'review', amountMinor: 90000 }),
  transaction({ id: 'balance', type: 'adjustment', amountMinor: -1000 }),
  transaction({ id: 'dollars', type: 'income', amountMinor: 99999, walletId: 'usd' }),
  transaction({ id: 'next', date: '2026-02-01', type: 'expense', amountMinor: -200 })];

describe('accounting calculations', () => {
  it('keeps transfers, review and adjustments out of income/expense while every movement affects wallets', () => {
    const data = buildAccountingData(wallets, rows, { month: '2026-01', currency: 'THB' });
    expect(data.summary).toMatchObject({ incomeMinor: 50000, expenseMinor: 150, netMinor: 49850, reviewCount: 1, reviewMinor: 90000, adjustmentMinor: -1000, transferMinor: 5000 });
    expect(data.wallets.find((w) => w.id === 'cash')?.balanceMinor).toBe(143650);
    expect(data.wallets.find((w) => w.id === 'bank')?.balanceMinor).toBe(5000);
    expect(data.wallets.find((w) => w.id === 'usd')?.balanceMinor).toBe(99999);
    expect(data.spending).toEqual([{ category: 'Food', amountMinor: 150 }]);
    expect(data.monthly).toHaveLength(1);
  });
  it('includes transfers for either wallet and keeps currencies separate', () => {
    const data = buildAccountingData(wallets, rows, { walletId: 'bank', currency: 'THB' });
    expect(data.transactions.map((r) => r.id)).toEqual(['move']);
    expect(data.summary.netMinor).toBe(0);
    expect(buildAccountingData(wallets, rows, { currency: 'USD' }).summary.incomeMinor).toBe(99999);
  });
  it('validates real dates, minor units, direction and transfer source/destination', () => {
    expect(accountingTransactionSchema.safeParse(transaction({ date: '2026-02-30' })).success).toBe(false);
    expect(accountingTransactionSchema.safeParse(transaction({ amountMinor: -0.1 })).success).toBe(false);
    expect(accountingTransactionSchema.safeParse(transaction({ type: 'income' })).success).toBe(false);
    expect(accountingTransactionSchema.safeParse(transaction({ type: 'transfer', transferWalletId: 'cash' })).success).toBe(false);
  });
  it('preserves explicitly excluded income in balances while omitting it from reports', () => {
    const excluded = transaction({ type: 'income', amountMinor: 20000, excludeFromReport: true, withPerson: 'Person A', event: 'Trip' });
    const data = buildAccountingData(wallets, [excluded], { q: 'Person A' });
    expect(data.transactions).toHaveLength(1);
    expect(data.summary).toMatchObject({ incomeMinor: 0, expenseMinor: 0, netMinor: 0, excludedCount: 1 });
    expect(data.wallets.find((w) => w.id === 'cash')?.balanceMinor).toBe(30000);
  });
  it('exports both linked transfer legs and preserves each wallet movement on reimport', () => {
    const data = buildAccountingData(wallets, [{ ...rows[2], id: '8da78a88-5a04-4ed7-9176-4283134dc688' }], { currency: 'THB' });
    const csv = accountingCsv(data);
    const parsed = parseAccountingCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows.map((r) => [r.wallet, r.amountMinor, r.type])).toEqual([['Cash', -5000, 'transfer'], ['Bank', 5000, 'transfer']]);
    expect(parsed.rows.reduce((sum, r) => sum + r.amountMinor, 0)).toBe(0);
  });
});
