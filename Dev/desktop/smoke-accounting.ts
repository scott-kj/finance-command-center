import type { BrowserWindow } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

// Synthetic release fixtures only. This helper runs solely behind --smoke-test.
const PREFIX = 'FCC smoke: ';
const CHECKING = `${PREFIX}Checking`;
const RESERVE = `${PREFIX}Reserve`;
const IMPORTED = `${PREFIX}Imported`;
const DATE = '2026-12-01';
const IMPORT_TEXT = [
  'Id\tDate\tCategory\tAmount\tCurrency\tNote\tWallet',
  `1\t01/12/2026\tFood\t-12.34\tTHB\tSynthetic duplicate expense\t${IMPORTED}`,
  `2\t01/12/2026\tFood\t-12.34\tTHB\tSynthetic duplicate expense\t${IMPORTED}`,
  `3\t01/12/2026\tPaid\t200.00\tTHB\tSynthetic payment requiring review\t${IMPORTED}`,
  `4\t01/12/2026\tOther Income\t50.00\tTHB\tInitial Balance\t${IMPORTED}`,
].join('\r\n');

interface Wallet { id: string; name: string; currency: string; openingBalanceMinor: number; balanceMinor: number }
interface Transaction { id: string; walletId: string; transferWalletId: string | null; amountMinor: number; type: string; category: string; note: string }
interface Ledger {
  wallets: Wallet[]; transactions: Transaction[];
  summary: { incomeMinor: number; expenseMinor: number; netMinor: number; reviewCount: number; reviewMinor: number; adjustmentMinor: number; transferMinor: number; transactionCount: number };
}
interface Preview { totalRows: number; newRows: number; duplicateRows: number; reviewCount: number; fingerprint: string; errors: string[] }
interface ImportResult { imported: number; duplicates: number; walletsCreated: number }

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`accounting: ${message}`);
}

async function request<T>(serverUrl: string, route: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${serverUrl}/api/accounting${route}`, { ...init, signal: AbortSignal.timeout(5_000) });
  const body = await response.json() as { success?: boolean; data?: T };
  check(response.ok && body.success && body.data !== undefined, `${init.method ?? 'GET'} ${route || '/'} failed (HTTP ${response.status})`);
  return body.data;
}

function json(body: unknown): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

function importForm(mode: 'preview' | 'confirm', fingerprint?: string): RequestInit {
  const form = new FormData();
  // Exercise the actual Money Lover UTF-16 BOM decoding path with invented rows.
  const buffer = Buffer.from(`\uFEFF${IMPORT_TEXT}`, 'utf16le');
  form.set('file', new Blob([new Uint8Array(buffer)], { type: 'text/tab-separated-values' }), 'synthetic-accounting.tsv');
  form.set('mode', mode);
  if (fingerprint) form.set('fingerprint', fingerprint);
  return { method: 'POST', body: form };
}

function verifyLedger(ledger: Ledger): void {
  check(ledger.wallets.length === 3 && ledger.transactions.length === 7, 'fixture wallet/transaction counts changed');
  const balances = new Map(ledger.wallets.map(wallet => [wallet.name, wallet.balanceMinor]));
  check(balances.get(CHECKING) === 275_000, 'checking balance does not include the transfer debit');
  check(balances.get(RESERVE) === 50_000, 'reserve balance does not include the transfer credit');
  check(balances.get(IMPORTED) === 22_532, 'import balance must include repeated expenses, review and adjustment');
  check(ledger.wallets.reduce((sum, wallet) => sum + wallet.balanceMinor, 0) === 347_532, 'combined wallet balance does not reconcile');
  const summary = ledger.summary;
  check(summary.incomeMinor === 250_000 && summary.expenseMinor === 47_468 && summary.netMinor === 202_532, 'income/spending must exclude transfers, review and adjustments');
  check(summary.reviewCount === 1 && summary.reviewMinor === 20_000, 'unclassified import was not kept for review');
  check(summary.adjustmentMinor === 5_000 && summary.transferMinor === 30_000 && summary.transactionCount === 7, 'adjustment/transfer totals changed');
  const transfer = ledger.transactions.find(row => row.type === 'transfer');
  const source = ledger.wallets.find(wallet => wallet.name === CHECKING);
  const target = ledger.wallets.find(wallet => wallet.name === RESERVE);
  check(transfer?.walletId === source?.id && transfer?.transferWalletId === target?.id && transfer?.amountMinor === -30_000, 'linked transfer was not persisted');
  check(ledger.transactions.filter(row => row.note === 'Synthetic duplicate expense').length === 2, 'legitimate duplicate source rows were lost');
}

/** Run twice against the same scratch directory to verify packaged restart persistence. */
export async function smokeAccountingApi(serverUrl: string): Promise<void> {
  let ledger = await request<Ledger>(serverUrl, '?month=all&currency=THB');
  // Never operate on an existing personal ledger, even if a smoke environment was misconfigured.
  check(ledger.wallets.every(wallet => [CHECKING, RESERVE, IMPORTED].includes(wallet.name) && wallet.currency === 'THB'), 'refusing to change a non-smoke ledger');
  const restarted = ledger.wallets.length > 0 || ledger.transactions.length > 0;
  if (restarted) {
    verifyLedger(ledger);
    console.log('[smoke-test] accounting restart persistence verified');
  } else {
    const checking = await request<Wallet>(serverUrl, '/wallets', json({ name: CHECKING, currency: 'THB', openingBalanceMinor: 100_000 }));
    const reserve = await request<Wallet>(serverUrl, '/wallets', json({ name: RESERVE, currency: 'THB', openingBalanceMinor: 20_000 }));
    for (const transaction of [
      { type: 'income', amountMinor: 250_000, category: 'Salary', note: 'Synthetic income', transferWalletId: null },
      { type: 'expense', amountMinor: -45_000, category: 'Groceries', note: 'Synthetic expense', transferWalletId: null },
      { type: 'transfer', amountMinor: -30_000, category: 'Transfer', note: 'Synthetic linked transfer', transferWalletId: reserve.id },
    ]) await request(serverUrl, '/transactions', json({ ...transaction, date: DATE, walletId: checking.id }));
    const preview = await request<Preview>(serverUrl, '/import', importForm('preview'));
    check(preview.errors.length === 0 && preview.totalRows === 4 && preview.newRows === 4 && preview.duplicateRows === 0 && preview.reviewCount === 1, 'fresh UTF-16 import preview is incorrect');
    const imported = await request<ImportResult>(serverUrl, '/import', importForm('confirm', preview.fingerprint));
    check(imported.imported === 4 && imported.duplicates === 0 && imported.walletsCreated === 1, 'fresh import counts are incorrect');
    ledger = await request<Ledger>(serverUrl, '?month=all&currency=THB');
    verifyLedger(ledger);
    console.log('[smoke-test] accounting synthetic wallets, transactions and UTF-16 import verified');
  }
  const preview = await request<Preview>(serverUrl, '/import', importForm('preview'));
  check(preview.errors.length === 0 && preview.newRows === 0 && preview.duplicateRows === 4, 'repeat import preview is not idempotent');
  const repeated = await request<ImportResult>(serverUrl, '/import', importForm('confirm', preview.fingerprint));
  check(repeated.imported === 0 && repeated.duplicates === 4 && repeated.walletsCreated === 0, 'repeat import created extra records');
  verifyLedger(await request<Ledger>(serverUrl, '?month=all&currency=THB'));
  console.log('[smoke-test] accounting balances, classifications and repeat-import protection verified');
}

export async function captureAccountingSmoke(win: BrowserWindow, serverUrl: string, overviewPng: string): Promise<void> {
  await win.webContents.loadURL(`${serverUrl}/accounting`);
  const end = Date.now() + 8_000;
  let ready = false;
  while (Date.now() < end) {
    check(!win.isDestroyed(), 'window closed while loading the dashboard');
    ready = await win.webContents.executeJavaScript('location.pathname === "/accounting" && Boolean(document.querySelector(\'[data-accounting-ready="true"]\'))') as boolean;
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  check(ready, 'dashboard did not finish loading');
  await new Promise(resolve => setTimeout(resolve, 500));
  const image = await win.webContents.capturePage();
  check(!image.isEmpty(), 'captured an empty accounting window');
  const png = /\.png$/i.test(overviewPng) ? overviewPng.replace(/\.png$/i, '-accounting.png') : `${overviewPng}-accounting.png`;
  fs.mkdirSync(path.dirname(png), { recursive: true });
  fs.writeFileSync(png, image.toPNG());
  console.log(`[smoke-test] accounting screenshot ${png} (${image.getSize().width}x${image.getSize().height})`);
}
