import { createHash, randomUUID } from 'crypto';
import { eq } from 'drizzle-orm';
import { db, ensureDatabaseSchema } from '@/db';
import { accountingWallets, accountingTransactions } from '@/db/schema';
import {
  accountingWalletSchema, accountingTransactionSchema, buildAccountingData,
  type AccountingFilters, type AccountingTransaction, type AccountingImportRow, type AccountingImportPreview,
} from '@/domain/accounting';
import { parseAccountingFile } from '@/domain/accounting-file';

export class AccountingError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
function hash(value: string) { return createHash('sha256').update(value).digest('hex'); }
function importKey(row: AccountingImportRow): string {
  // Source IDs are export-local. Occurrence keeps legitimate identical rows while reimports stay idempotent.
  return hash(JSON.stringify([row.date, row.wallet, row.currency, row.category, row.note, row.amountMinor, row.occurrence]));
}
function walletKey(name: string, currency: string) { return JSON.stringify([name, currency]); }

export async function loadAccounting(filters: AccountingFilters = {}) {
  await ensureDatabaseSchema();
  const [wallets, transactions] = await Promise.all([db.select().from(accountingWallets), db.select().from(accountingTransactions)]);
  return buildAccountingData(wallets, transactions as AccountingTransaction[], filters);
}

export async function createAccountingWallet(input: unknown) {
  const value = accountingWalletSchema.parse(input);
  await ensureDatabaseSchema();
  const existing = await db.select().from(accountingWallets);
  if (existing.some((wallet) => (wallet.name === value.name || wallet.importName === value.name) && wallet.currency === value.currency)) throw new AccountingError('A wallet with that name or imported source name and currency already exists', 409);
  const row = { ...value, id: randomUUID(), createdAt: new Date().toISOString() };
  await db.insert(accountingWallets).values(row);
  return { ...row, balanceMinor: row.openingBalanceMinor };
}

export async function updateAccountingWallet(input: Record<string, unknown>) {
  await ensureDatabaseSchema();
  if (typeof input.id !== 'string') throw new AccountingError('Wallet ID is required');
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(accountingWallets).where(eq(accountingWallets.id, input.id as string));
    if (!current) throw new AccountingError('Wallet not found', 404);
    if (input.currency !== undefined && input.currency !== current.currency) throw new AccountingError('Wallet currency cannot be changed; create another wallet');
    const value = accountingWalletSchema.parse({ ...current, ...input, currency: current.currency });
    const wallets = await tx.select().from(accountingWallets);
    if (wallets.some((w) => w.id !== current.id && (w.name === value.name || w.importName === value.name) && w.currency === value.currency)) throw new AccountingError('A wallet with that name or imported source name and currency already exists', 409);
    await tx.update(accountingWallets).set(value).where(eq(accountingWallets.id, current.id));
    return { ...current, ...value };
  });
}

export async function saveAccountingTransaction(input: Record<string, unknown>, editing = false) {
  await ensureDatabaseSchema();
  return db.transaction(async (tx) => {
    let current: typeof accountingTransactions.$inferSelect | undefined;
    if (editing) {
      if (typeof input.id !== 'string') throw new AccountingError('Transaction ID is required');
      [current] = await tx.select().from(accountingTransactions).where(eq(accountingTransactions.id, input.id));
      if (!current) throw new AccountingError('Transaction not found', 404);
    }
    const value = accountingTransactionSchema.parse({ ...current, ...input });
    const wallets = await tx.select().from(accountingWallets);
    const source = wallets.find((w) => w.id === value.walletId);
    if (!source) throw new AccountingError('Source wallet not found', 404);
    if (value.transferWalletId) {
      const destination = wallets.find((w) => w.id === value.transferWalletId);
      if (!destination) throw new AccountingError('Destination wallet not found', 404);
      if (destination.currency !== source.currency) throw new AccountingError('Transfers must use wallets with the same currency');
    } else if (value.type === 'transfer' && current?.source !== 'import') {
      throw new AccountingError('Choose a destination wallet for this transfer');
    }
    const now = new Date().toISOString();
    if (current) {
      const metadataEdited = current.metadataEdited || value.withPerson !== current.withPerson || value.event !== current.event
        || value.members !== current.members || value.excludeFromReport !== current.excludeFromReport;
      await tx.update(accountingTransactions).set({ ...value, metadataEdited, updatedAt: now }).where(eq(accountingTransactions.id, current.id));
      return { ...current, ...value, metadataEdited, updatedAt: now };
    }
    const row = { ...value, id: randomUUID(), source: 'manual', importKey: null, createdAt: now, updatedAt: now };
    await tx.insert(accountingTransactions).values(row);
    return row;
  });
}

export async function deleteAccountingTransaction(id: unknown) {
  if (typeof id !== 'string' || !id) throw new AccountingError('Transaction ID is required');
  await ensureDatabaseSchema();
  const removed = await db.delete(accountingTransactions).where(eq(accountingTransactions.id, id)).returning({ id: accountingTransactions.id });
  if (!removed.length) throw new AccountingError('Transaction not found', 404);
  return { id };
}

function importedMetadata(row: AccountingImportRow) {
  const values: { withPerson?: string; event?: string; members?: string; excludeFromReport?: boolean } = {};
  if (row.withPerson !== undefined) values.withPerson = row.withPerson;
  if (row.event !== undefined) values.event = row.event;
  if (row.members !== undefined) values.members = row.members;
  if (row.excludeFromReport !== undefined) values.excludeFromReport = row.excludeFromReport;
  return values;
}

export async function previewAccountingImport(bytes: Uint8Array, filename = 'transactions.csv'): Promise<AccountingImportPreview> {
  await ensureDatabaseSchema();
  let parsed: ReturnType<typeof parseAccountingFile>;
  try { parsed = parseAccountingFile(bytes, filename); }
  catch { throw new AccountingError('Could not read the file. Use a Money Lover XLSX, UTF-8 CSV or UTF-16 TSV export.'); }
  const [wallets, transactions] = await Promise.all([db.select().from(accountingWallets), db.select().from(accountingTransactions)]);
  const existingByKey = new Map(transactions.map((row) => [row.importKey, row]));
  const existingIds = new Set(transactions.map((row) => row.id));
  const existingWallets = new Set(wallets.map((wallet) => walletKey(wallet.importName ?? wallet.name, wallet.currency)));
  const newWallets = new Map<string, { name: string; currency: string }>();
  const totals = new Map<string, { currency: string; inflowMinor: number; outflowMinor: number; netMinor: number }>();
  let duplicateRows = 0; let updatedRows = 0; let protectedRows = 0;
  for (const row of parsed.rows) {
    const nativeExists = !!row.nativeId && existingIds.has(row.nativeId);
    const existing = existingByKey.get(importKey(row));
    if (nativeExists) duplicateRows++;
    else if (existing) {
      duplicateRows++;
      if (Object.entries(importedMetadata(row)).some(([key, value]) => existing[key as keyof typeof existing] !== value)) {
        if (existing.metadataEdited) protectedRows++; else updatedRows++;
      }
    }
    const key = walletKey(row.wallet, row.currency);
    if (!nativeExists && !existing && !existingWallets.has(key)) newWallets.set(key, { name: row.wallet, currency: row.currency });
    const total = totals.get(row.currency) ?? { currency: row.currency, inflowMinor: 0, outflowMinor: 0, netMinor: 0 };
    if (row.amountMinor > 0) total.inflowMinor += row.amountMinor; else total.outflowMinor -= row.amountMinor;
    total.netMinor += row.amountMinor;
    totals.set(row.currency, total);
  }
  const dates = parsed.rows.map((row) => row.date).sort();
  return {
    totalRows: parsed.rows.length, newRows: parsed.rows.length - duplicateRows, duplicateRows, updatedRows, protectedRows,
    walletsToCreate: [...newWallets.values()], warnings: [...parsed.warnings, ...(protectedRows ? [`${protectedRows} matching record(s) have details or report exclusions you edited. Your edits will be preserved instead of replacing them with file metadata.`] : [])], errors: parsed.errors,
    reviewCount: parsed.rows.filter((row) => row.type === 'review').length,
    dateFrom: dates[0] ?? null, dateTo: dates[dates.length - 1] ?? null,
    totals: [...totals.values()], sample: parsed.rows.slice(0, 8), fingerprint: hash(Buffer.from(bytes).toString('base64')),
  };
}

export async function commitAccountingImport(bytes: Uint8Array, fingerprint: string, filename = 'transactions.csv') {
  if (hash(Buffer.from(bytes).toString('base64')) !== fingerprint) throw new AccountingError('The file changed after preview. Preview it again.');
  const preview = await previewAccountingImport(bytes, filename);
  if (preview.errors.length) throw new AccountingError(preview.errors.join(' '));
  const parsed = parseAccountingFile(bytes, filename);
  if (!parsed.rows.length) throw new AccountingError('There are no transactions to import');
  return db.transaction(async (tx) => {
    const wallets = await tx.select().from(accountingWallets);
    const walletIds = new Map(wallets.map((wallet) => [walletKey(wallet.importName ?? wallet.name, wallet.currency), wallet.id]));
    const allTransactions = await tx.select().from(accountingTransactions);
    const existingIds = new Set(allTransactions.map((row) => row.id));
    const importedByKey = new Map(allTransactions.map((row) => [row.importKey, row]));
    let walletsCreated = 0; let imported = 0; let duplicates = 0; let updated = 0; let protectedRows = 0;
    const now = new Date().toISOString();
    for (const row of parsed.rows) {
      if (row.nativeId && existingIds.has(row.nativeId)) { duplicates++; continue; }
      const key = importKey(row);
      const existing = importedByKey.get(key);
      if (existing) {
        const metadata = importedMetadata(row);
        if (Object.entries(metadata).some(([field, value]) => existing[field as keyof typeof existing] !== value)) {
          if (existing.metadataEdited) protectedRows++;
          else {
            await tx.update(accountingTransactions).set({ ...metadata, updatedAt: now }).where(eq(accountingTransactions.id, existing.id));
            updated++;
          }
        }
        duplicates++; continue;
      }
      const wk = walletKey(row.wallet, row.currency);
      let walletId = walletIds.get(wk);
      if (!walletId) {
        if (wallets.some((wallet) => wallet.name === row.wallet && wallet.currency === row.currency)) throw new AccountingError(`The wallet name "${row.wallet}" is already linked to another imported source. Rename it before importing this distinct source.`);
        walletId = randomUUID();
        await tx.insert(accountingWallets).values({ id: walletId, name: row.wallet, importName: row.wallet, currency: row.currency, openingBalanceMinor: 0, createdAt: now });
        walletIds.set(wk, walletId); walletsCreated++;
      } else if (wallets.some((wallet) => wallet.id === walletId && !wallet.importName)) {
        await tx.update(accountingWallets).set({ importName: row.wallet }).where(eq(accountingWallets.id, walletId));
        const wallet = wallets.find((candidate) => candidate.id === walletId)!;
        wallet.importName = row.wallet;
      }
      const inserted = {
        id: randomUUID(), date: row.date, type: row.type, amountMinor: row.amountMinor, walletId, transferWalletId: null,
        category: row.category, note: row.note, source: 'import', importKey: key, createdAt: now, updatedAt: now,
        withPerson: row.withPerson ?? '', event: row.event ?? '', members: row.members ?? '', excludeFromReport: row.excludeFromReport ?? false,
        metadataEdited: false,
      };
      await tx.insert(accountingTransactions).values(inserted);
      importedByKey.set(key, inserted); imported++;
    }
    return { imported, duplicates, walletsCreated, updated, protectedRows };
  });
}
