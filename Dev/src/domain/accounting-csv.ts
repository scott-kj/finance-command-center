import type { AccountingImportRow } from './accounting';

export type AccountingCsvResult = {
  rows: AccountingImportRow[];
  warnings: string[];
  errors: string[];
};

const REQUIRED_HEADERS = ['date', 'category', 'amount', 'currency', 'wallet'];
const TYPES = new Set(['income', 'expense', 'transfer', 'adjustment', 'review']);
const REVIEW_CATEGORIES = new Set([
  'paid', 'withdrawal', 'debt', 'loan', 'debt collection', 'repayment',
  'car loan', 'investment',
]);

/** CSV/TSV reader with quoted delimiters, escaped quotes, and multiline fields. */
function readRecords(text: string, delimiter: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  let closedQuote = false;
  const endField = () => { record.push(field); field = ''; closedQuote = false; };
  const endRecord = () => {
    endField();
    if (record.some(value => value.trim() !== '')) records.push(record);
    record = [];
  };
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') { field += '"'; index += 1; }
        else { quoted = false; closedQuote = true; }
      } else field += char;
      continue;
    }
    if (char === delimiter) { endField(); continue; }
    if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      endRecord();
      continue;
    }
    if (closedQuote) throw new Error('Unexpected text after a closing quote.');
    if (char === '"') {
      if (field !== '') throw new Error('Unexpected quote in an unquoted field.');
      quoted = true;
    } else field += char;
  }
  if (quoted) throw new Error('A quoted field is missing its closing quote.');
  if (field !== '' || record.length > 0 || closedQuote) endRecord();
  return records;
}

function parseDate(value: string): string | null {
  let year: number, month: number, day: number;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const local = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (iso) [, year, month, day] = iso.map(Number);
  else if (local) [, day, month, year] = local.map(Number);
  else return null;
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseMinor(value: string): number | null {
  const match = /^([+-]?)(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return null;
  const minor = Number(match[2]) * 100 + Number((match[3] ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(minor) || minor === 0 || minor > 1_000_000_000_000) return null;
  return match[1] === '-' ? -minor : minor;
}

/** Keeps the source ledger intact; only explicit classifications change cash-flow type. */
export function parseAccountingCsv(input: string): AccountingCsvResult {
  const result: AccountingCsvResult = { rows: [], warnings: [], errors: [] };
  const text = input.replace(/^\uFEFF/, '');
  if (text.includes('\0')) return { ...result, errors: ['The file encoding was not decoded correctly. Export UTF-8 or UTF-16 CSV/TSV.'] };
  let records: string[][];
  try {
    const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
    records = readRecords(text, firstLine.includes('\t') ? '\t' : ',');
  } catch (error) {
    return { ...result, errors: [error instanceof Error ? error.message : 'Unable to read the delimited file.'] };
  }
  if (records.length < 2) return { ...result, errors: ['The file must contain a header and at least one transaction.'] };
  const headers = records[0].map(value => value.trim().toLowerCase());
  if (new Set(headers).size !== headers.length) result.errors.push('The file contains duplicate column headings.');
  for (const name of REQUIRED_HEADERS) if (!headers.includes(name)) result.errors.push(`Missing required column: ${name}.`);
  if (result.errors.length) return result;
  const ids = new Set<string>();
  const occurrences = new Map<string, number>();
  let ambiguous = 0;
  let adjustments = 0;
  let duplicates = 0;
  for (let index = 1; index < records.length; index += 1) {
    const fields = records[index];
    const label = `Row ${index + 1}`;
    if (fields.length !== headers.length) { result.errors.push(`${label}: expected ${headers.length} columns, received ${fields.length}.`); continue; }
    const field = (name: string) => fields[headers.indexOf(name)]?.trim() ?? '';
    const date = parseDate(field('date'));
    const amountMinor = parseMinor(field('amount'));
    const wallet = field('wallet');
    const category = field('category');
    const currency = field('currency').toUpperCase();
    // Notes remain verbatim, including intentional newlines and surrounding whitespace.
    const note = fields[headers.indexOf('note')] ?? '';
    const providedId = field('id');
    const sourceId = providedId || `row-${index}`;
    const explicitType = field('type').toLowerCase();
    const metadata: Pick<AccountingImportRow, 'withPerson' | 'event' | 'members' | 'excludeFromReport' | 'nativeId'> = {};
    for (const [column, key] of [['with', 'withPerson'], ['event', 'event'], ['members', 'members']] as const) {
      if (headers.includes(column)) metadata[key] = fields[headers.indexOf(column)] ?? '';
    }
    const issues: string[] = [];
    // Source IDs in third-party exports are usually row numbers, never native ledger identities.
    if (fields[headers.indexOf('format')] === 'Finance Command Center 1') {
      const nativeId = field('source transaction id');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(nativeId)) {
        issues.push('Source transaction id must be a UUID for Finance Command Center exports');
      } else metadata.nativeId = nativeId.toLowerCase();
    }
    if (headers.includes('exclude from report')) {
      const excluded = field('exclude from report').toLowerCase();
      if (['✅', 'true', '1'].includes(excluded)) metadata.excludeFromReport = true;
      else if (['', 'false', '0'].includes(excluded)) metadata.excludeFromReport = false;
      else issues.push('Exclude from report must be blank, ✅, true, false, 1, or 0');
    }
    for (const key of ['withPerson', 'event', 'members'] as const) {
      if ((metadata[key]?.length ?? 0) > 1000) issues.push(`${key} must be at most 1000 characters`);
    }
    if (!date) issues.push('Date must be a real date between 1900 and 2200 in DD/MM/YYYY or YYYY-MM-DD format');
    if (amountMinor === null) issues.push('Amount must be nonzero, within the safe range of 10,000,000,000 currency units, with at most two decimal places and no thousands separators');
    if (!wallet) issues.push('Wallet is required');
    if (wallet.length > 100) issues.push('Wallet must be at most 100 characters');
    if (!category) issues.push('Category is required');
    if (category.length > 150) issues.push('Category must be at most 150 characters');
    if (note.length > 5000) issues.push('Note must be at most 5000 characters');
    if (!/^[A-Z]{3}$/.test(currency)) issues.push('Currency must be a three-letter code');
    if (ids.has(sourceId)) issues.push('Id is duplicated');
    ids.add(sourceId);
    if (explicitType && !TYPES.has(explicitType)) issues.push('Type must be income, expense, transfer, adjustment, or review');
    if (explicitType === 'income' && amountMinor !== null && amountMinor < 0) issues.push('Income must have a positive amount');
    if (explicitType === 'expense' && amountMinor !== null && amountMinor > 0) issues.push('Expense must have a negative amount');
    if (issues.length || date === null || amountMinor === null) { result.errors.push(`${label}: ${issues.join('; ')}.`); continue; }
    const normalizedCategory = category.toLowerCase();
    const balance = /^(initial balance|adjust balance|balance adjustment|opening balance)$/i.test(note.trim())
      || /^(initial balance|balance adjustment|opening balance|adjustment)$/i.test(category);
    const transfer = /^(incoming transfer|outgoing transfer|transfer)$/i.test(category);
    const needsReview = REVIEW_CATEGORIES.has(normalizedCategory) || /\bdeposit\b/i.test(category)
      || /\b(transferred|transfer|received from|send to)\b/i.test(note)
      || (normalizedCategory === 'bills & utilities' && /^(ktc|the one)$/i.test(note.trim()));
    const type: AccountingImportRow['type'] = explicitType
      ? explicitType as AccountingImportRow['type']
      : balance ? 'adjustment' : transfer ? 'transfer' : needsReview ? 'review' : amountMinor > 0 ? 'income' : 'expense';
    if (!explicitType && balance) adjustments += 1;
    if (type === 'review') ambiguous += 1;
    const fingerprint = JSON.stringify([date, wallet, currency, category, note, amountMinor]);
    const occurrence = (occurrences.get(fingerprint) ?? 0) + 1;
    occurrences.set(fingerprint, occurrence);
    if (occurrence > 1) duplicates += 1;
    result.rows.push({ sourceId, date, wallet, currency, category, note, amountMinor, type, occurrence, ...metadata });
  }
  if (ambiguous) result.warnings.push(`${ambiguous} transactions may be card payments, transfers, borrowing, lending, or investments. They affect wallet balances but are excluded from income and spending until you classify them.`);
  if (adjustments) result.warnings.push(`${adjustments} explicit opening balances or balance adjustments are classified as adjustments and excluded from income and spending.`);
  if (duplicates) result.warnings.push(`${duplicates} repeated transactions with distinct source rows are preserved. Reimport protection uses each repeated occurrence.`);
  // A malformed file is rejected atomically, so a correction cannot cause a partial import.
  if (result.errors.length) result.rows = [];
  return result;
}
