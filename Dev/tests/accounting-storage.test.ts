import { afterAll, describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const previousDataDir = process.env.APP_DATA_DIR;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fcc-accounting-'));
process.env.APP_DATA_DIR = temp;
afterAll(async () => {
  const { closeDatabase } = await import('@/db');
  closeDatabase();
  if (previousDataDir === undefined) delete process.env.APP_DATA_DIR;
  else process.env.APP_DATA_DIR = previousDataDir;
  try { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch { /* Windows driver may retain the temporary file lock */ }
});

const csv = 'Id\tDate\tCategory\tAmount\tCurrency\tNote\tWallet\n1\t01/01/2026\tSalary\t100.00\tTHB\tTest income\tCash\n2\t02/01/2026\tFood\t-10.01\tTHB\tSame purchase\tCash\n3\t02/01/2026\tFood\t-10.01\tTHB\tSame purchase\tCash\n4\t03/01/2026\tPaid\t30.00\tTHB\t\tCard';
const bytes = new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(csv, 'utf16le')]));

describe('accounting persistence', () => {
  it('imports UTF16 history atomically, preserves identical rows, and skips a repeated file', async () => {
    const service = await import('@/server/accounting');
    const preview = await service.previewAccountingImport(bytes);
    expect(preview).toMatchObject({ totalRows: 4, newRows: 4, duplicateRows: 0, reviewCount: 1, errors: [] });
    expect(preview.totals).toEqual([{ currency: 'THB', inflowMinor: 13000, outflowMinor: 2002, netMinor: 10998 }]);
    expect(await service.commitAccountingImport(bytes, preview.fingerprint)).toMatchObject({ imported: 4, duplicates: 0, walletsCreated: 2, updated: 0 });
    expect(await service.commitAccountingImport(bytes, preview.fingerprint)).toMatchObject({ imported: 0, duplicates: 4, walletsCreated: 0, updated: 0 });
    const data = await service.loadAccounting();
    expect(data.transactions).toHaveLength(4);
    expect(data.summary).toMatchObject({ incomeMinor: 10000, expenseMinor: 2002, netMinor: 7998, reviewCount: 1 });
    expect(data.wallets.reduce((n, wallet) => n + wallet.balanceMinor, 0)).toBe(10998);
  });
  it('retains manual corrections on reimport and persists across connection restart', async () => {
    const service = await import('@/server/accounting');
    const imported = (await service.loadAccounting()).transactions.find((row) => row.type === 'review')!;
    await service.saveAccountingTransaction({ id: imported.id, type: 'income', category: 'Refund' }, true);
    const preview = await service.previewAccountingImport(bytes);
    await service.commitAccountingImport(bytes, preview.fingerprint);
    const { closeDatabase } = await import('@/db');
    closeDatabase();
    const data = await service.loadAccounting();
    expect(data.transactions.find((row) => row.id === imported.id)).toMatchObject({ category: 'Refund', type: 'income' });
    expect(data.transactions).toHaveLength(4);
  });
  it('keeps both transfer wallet effects consistent through create, edit and delete', async () => {
    const service = await import('@/server/accounting');
    const source = await service.createAccountingWallet({ name: 'Source', currency: 'THB', openingBalanceMinor: 10000 });
    const destination = await service.createAccountingWallet({ name: 'Destination', currency: 'THB' });
    const transfer = await service.saveAccountingTransaction({ date: '2026-01-03', type: 'transfer', amountMinor: -2500, walletId: source.id, transferWalletId: destination.id, category: 'Transfer' });
    let data = await service.loadAccounting({ walletId: source.id });
    expect(data.summary.netMinor).toBe(0);
    expect(data.wallets.find((w) => w.id === source.id)?.balanceMinor).toBe(7500);
    expect(data.wallets.find((w) => w.id === destination.id)?.balanceMinor).toBe(2500);
    await service.saveAccountingTransaction({ id: transfer.id, amountMinor: -1000 }, true);
    data = await service.loadAccounting();
    expect(data.wallets.find((w) => w.id === destination.id)?.balanceMinor).toBe(1000);
    await service.deleteAccountingTransaction(transfer.id);
    data = await service.loadAccounting();
    expect(data.wallets.find((w) => w.id === source.id)?.balanceMinor).toBe(10000);
    expect(data.wallets.find((w) => w.id === destination.id)?.balanceMinor).toBe(0);
  });
  it('enriches matching CSV history with workbook metadata without duplicating or losing it on a later CSV import', async () => {
    const service = await import('@/server/accounting');
    const enriched = new TextEncoder().encode('Id,Date,Category,Amount,Currency,Note,Wallet,With,Event,Members,Exclude from report\n99,01/01/2026,Salary,100.00,THB,Test income,Cash,Person A,Project,Member A,true');
    const preview = await service.previewAccountingImport(enriched);
    expect(preview).toMatchObject({ newRows: 0, duplicateRows: 1, updatedRows: 1 });
    expect(await service.commitAccountingImport(enriched, preview.fingerprint)).toMatchObject({ imported: 0, duplicates: 1, updated: 1 });
    const basePreview = await service.previewAccountingImport(bytes);
    expect(basePreview.updatedRows).toBe(0);
    await service.commitAccountingImport(bytes, basePreview.fingerprint);
    const data = await service.loadAccounting();
    expect(data.transactions).toHaveLength(4);
    expect(data.transactions.find((row) => row.category === 'Salary')).toMatchObject({ withPerson: 'Person A', event: 'Project', members: 'Member A', excludeFromReport: true });
    expect(data.summary.excludedCount).toBe(1);
  });
  it('allows an imported review to be classified as an existing unlinked transfer without inventing another leg', async () => {
    const service = await import('@/server/accounting');
    const before = await service.loadAccounting();
    const row = before.transactions.find((item) => item.category === 'Refund')!;
    await service.saveAccountingTransaction({ id: row.id, type: 'transfer', transferWalletId: null }, true);
    const after = await service.loadAccounting();
    expect(after.transactions).toHaveLength(before.transactions.length);
    expect(after.wallets.map((w) => w.balanceMinor)).toEqual(before.wallets.map((w) => w.balanceMinor));
    expect(after.transactions.find((item) => item.id === row.id)).toMatchObject({ type: 'transfer', transferWalletId: null });
  });
  it('preserves manually edited report exclusions and metadata on repeat imports', async () => {
    const service = await import('@/server/accounting');
    const row = (await service.loadAccounting()).transactions.find((item) => item.category === 'Salary')!;
    await service.saveAccountingTransaction({ id: row.id, excludeFromReport: false, withPerson: 'My corrected name' }, true);
    const enriched = new TextEncoder().encode('Id,Date,Category,Amount,Currency,Note,Wallet,With,Event,Members,Exclude from report\n99,01/01/2026,Salary,100.00,THB,Test income,Cash,Person A,Project,Member A,true');
    const preview = await service.previewAccountingImport(enriched);
    expect(preview).toMatchObject({ newRows: 0, updatedRows: 0, protectedRows: 1 });
    expect(preview.warnings.some((warning) => warning.includes('Your edits will be preserved'))).toBe(true);
    expect(await service.commitAccountingImport(enriched, preview.fingerprint)).toMatchObject({ imported: 0, updated: 0, protectedRows: 1 });
    expect((await service.loadAccounting()).transactions.find((item) => item.id === row.id)).toMatchObject({ excludeFromReport: false, withPerson: 'My corrected name' });
  });
  it('rejects invalid wallets and changed import files without writing', async () => {
    const service = await import('@/server/accounting');
    const before = await service.loadAccounting();
    await expect(service.saveAccountingTransaction({ date: '2026-01-01', type: 'expense', amountMinor: -100, walletId: 'missing', category: 'Food' })).rejects.toThrow('wallet not found');
    const source = before.wallets.find((w) => w.name === 'Source')!;
    const usd = await service.createAccountingWallet({ name: 'USD', currency: 'USD' });
    await expect(service.saveAccountingTransaction({ date: '2026-01-01', type: 'transfer', amountMinor: -100, walletId: source.id, transferWalletId: usd.id, category: 'Transfer' })).rejects.toThrow('same currency');
    await expect(service.commitAccountingImport(bytes, 'different')).rejects.toThrow('changed');
    expect((await service.loadAccounting()).transactions).toHaveLength(before.transactions.length);
  });
  it('reimports its own exported manual and edited transactions without duplicating transfer legs', async () => {
    const service = await import('@/server/accounting');
    const { accountingCsv } = await import('@/domain/accounting');
    const initial = await service.loadAccounting();
    const source = initial.wallets.find((wallet) => wallet.name === 'Source')!;
    const destination = initial.wallets.find((wallet) => wallet.name === 'Destination')!;
    await service.saveAccountingTransaction({ date: '2026-02-01', type: 'income', amountMinor: 5000, walletId: source.id, category: 'Manual income' });
    await service.saveAccountingTransaction({ date: '2026-02-02', type: 'transfer', amountMinor: -1000, walletId: source.id, transferWalletId: destination.id, category: 'Transfer' });
    const before = await service.loadAccounting();
    const exported = new TextEncoder().encode(accountingCsv(before));
    const preview = await service.previewAccountingImport(exported);
    expect(preview.errors).toEqual([]);
    expect(preview.newRows).toBe(0);
    expect(preview.duplicateRows).toBe(before.transactions.length + 1);
    expect(await service.commitAccountingImport(exported, preview.fingerprint)).toMatchObject({ imported: 0, updated: 0 });
    const after = await service.loadAccounting();
    expect(after.transactions).toHaveLength(before.transactions.length);
    expect(after.wallets.map((wallet) => wallet.balanceMinor)).toEqual(before.wallets.map((wallet) => wallet.balanceMinor));
  });
  it('retains the original source wallet identity after a display rename', async () => {
    const service = await import('@/server/accounting');
    const before = await service.loadAccounting();
    const cash = before.wallets.find((wallet) => wallet.name === 'Cash')!;
    await service.updateAccountingWallet({ id: cash.id, name: 'Everyday cash' });
    const incremental = new TextEncoder().encode('Id,Date,Category,Amount,Currency,Note,Wallet\n100,05/01/2026,Food,-1.00,THB,New source row,Cash');
    const preview = await service.previewAccountingImport(incremental);
    expect(preview.walletsToCreate).toEqual([]);
    expect(await service.commitAccountingImport(incremental, preview.fingerprint)).toMatchObject({ imported: 1, walletsCreated: 0 });
    const after = await service.loadAccounting();
    expect(after.wallets).toHaveLength(before.wallets.length);
    expect(after.transactions.find((row) => row.note === 'New source row')?.walletId).toBe(cash.id);
    expect(after.wallets.find((wallet) => wallet.id === cash.id)).toMatchObject({ name: 'Everyday cash', balanceMinor: cash.balanceMinor - 100 });
  });
  it('requires an unlocked PIN for GET and export, and rejects cross-origin writes', async () => {
    const { db } = await import('@/db');
    const { userSettings } = await import('@/db/schema');
    const { hashPin } = await import('@/domain/pin');
    await db.insert(userSettings).values({ id: 'current_user', pinEnabled: true, pinHash: hashPin('1234'), updatedAt: new Date().toISOString() }).onConflictDoUpdate({ target: userSettings.id, set: { pinEnabled: true, pinHash: hashPin('1234') } });
    const route = await import('@/app/api/accounting/route');
    const exportRoute = await import('@/app/api/accounting/export/route');
    expect((await route.GET(new Request('http://localhost/api/accounting'))).status).toBe(401);
    expect((await exportRoute.GET(new Request('http://localhost/api/accounting/export'))).status).toBe(401);
    const walletRoute = await import('@/app/api/accounting/wallets/route');
    expect((await walletRoute.POST(new Request('http://localhost/api/accounting/wallets', { method: 'POST', headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' }, body: '{}' }))).status).toBe(403);
  }, 30_000);
});
