import { describe, expect, it } from 'vitest';
import { parseAccountingCsv } from '../src/domain/accounting-csv';

const header = 'Id\tDate\tCategory\tAmount\tCurrency\tNote\tWallet';

describe('accounting CSV import', () => {
  it('recognizes native identities only behind the exact export marker', () => {
    const uuid = '12345678-1234-4234-8234-123456789abc';
    const native = parseAccountingCsv(`${header}\tFormat\tSource transaction id\nsource\t01/01/2025\tFood\t-100\tTHB\t\tCash\tFinance Command Center 1\t${uuid}`);
    expect(native.rows[0].nativeId).toBe(uuid);
    const thirdParty = parseAccountingCsv(`${header}\tFormat\tSource transaction id\n${uuid}\t01/01/2025\tFood\t-100\tTHB\t\tCash\tOther exporter\t${uuid}`);
    expect(thirdParty.rows[0]).not.toHaveProperty('nativeId');
    const generic = parseAccountingCsv(`${header}\n${uuid}\t01/01/2025\tFood\t-100\tTHB\t\tCash`);
    expect(generic.rows[0]).not.toHaveProperty('nativeId');
  });

  it('permits two native transfer legs to share one transaction identity', () => {
    const uuid = '12345678-1234-4234-8234-123456789abc';
    const parsed = parseAccountingCsv(`${header}\tType\tFormat\tSource transaction id\n${uuid}\t01/01/2025\tTransfer\t-100\tTHB\t\tCash\ttransfer\tFinance Command Center 1\t${uuid}\n${uuid}:destination\t01/01/2025\tTransfer\t100\tTHB\t\tBank\ttransfer\tFinance Command Center 1\t${uuid}`);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows.map(row => row.nativeId)).toEqual([uuid, uuid]);
  });

  it.each(['', '1234', 'not-a-uuid'])('rejects invalid native identity %s', nativeId => {
    const parsed = parseAccountingCsv(`${header}\tFormat\tSource transaction id\n1\t01/01/2025\tFood\t-100\tTHB\t\tCash\tFinance Command Center 1\t${nativeId}`);
    expect(parsed.rows).toEqual([]);
    expect(parsed.errors.join(' ')).toContain('must be a UUID');
  });
  it('reads Money Lover tab exports, BOM, exact satang, Unicode, and day-first dates', () => {
    const parsed = parseAccountingCsv(`\uFEFF${header}\r\n1\t29/02/2024\tCafé\t-10.29\tTHB\tกาแฟ\tCash\r\n2\t01/03/2024\tSalary\t20000.00\tTHB\t\tBank\r\n`);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toEqual([
      { sourceId: '1', date: '2024-02-29', category: 'Café', amountMinor: -1029, currency: 'THB', note: 'กาแฟ', wallet: 'Cash', type: 'expense', occurrence: 1 },
      { sourceId: '2', date: '2024-03-01', category: 'Salary', amountMinor: 2000000, currency: 'THB', note: '', wallet: 'Bank', type: 'income', occurrence: 1 },
    ]);
  });

  it('parses quoted commas, escaped quotes, newlines, and explicit export types', () => {
    const parsed = parseAccountingCsv('Date,Category,Amount,Currency,Note,Wallet,Type,Id\r\n2025-01-02,"Food, dining",-12.34,THB,"Lunch with ""friend""\nand coffee",Cash,expense,export-1');
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows[0]).toMatchObject({ date: '2025-01-02', category: 'Food, dining', note: 'Lunch with "friend"\nand coffee', amountMinor: -1234, sourceId: 'export-1' });
  });

  it('preserves legitimate duplicate rows with stable occurrence indices', () => {
    const parsed = parseAccountingCsv(`${header}\n1\t01/01/2025\tFood\t-100\tTHB\t\tCash\n2\t01/01/2025\tFood\t-100\tTHB\t\tCash`);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows.map(row => row.occurrence)).toEqual([1, 2]);
    expect(parsed.warnings.join(' ')).toContain('1 repeated transactions');
  });

  it('does not turn card payments, debt, or vague notes into invented transfers', () => {
    const parsed = parseAccountingCsv(`${header}\n1\t01/01/2025\tPaid\t100\tTHB\tReceived from Bank\tCard\n2\t01/01/2025\tBills & Utilities\t-100\tTHB\tTransferred to Card\tBank\n3\t01/01/2025\tDebt\t1000\tTHB\t\tBank`);
    expect(parsed.rows.map(row => row.type)).toEqual(['review', 'review', 'review']);
    expect(parsed.warnings.join(' ')).toContain('3 transactions may be');
  });

  it('recognizes explicit adjustments before transfer category and honors explicit types', () => {
    const parsed = parseAccountingCsv(`${header}\tType\n1\t01/01/2025\tOutgoing transfer\t-100\tTHB\tAdjust Balance\tBank\t\n2\t01/01/2025\tTransfer\t-20\tTHB\t\tBank\t\n3\t01/01/2025\tOther Income\t50\tTHB\tInitial Balance\tCash\tincome`);
    expect(parsed.rows.map(row => row.type)).toEqual(['adjustment', 'transfer', 'income']);
  });

  it.each([
    ['31/02/2025', '-10', 'real date'],
    ['29/02/2023', '-10', 'real date'],
    ['2025-13-01', '-10', 'real date'],
    ['1899-12-31', '-10', '1900 and 2200'],
    ['2201-01-01', '-10', '1900 and 2200'],
    ['01/01/2025', '1.001', 'two decimal'],
    ['01/01/2025', 'NaN', 'two decimal'],
    ['01/01/2025', '1e3', 'two decimal'],
    ['01/01/2025', '0', 'nonzero'],
    ['01/01/2025', '90071992547409.92', 'safe range'],
    ['01/01/2025', '10000000000.01', 'safe range'],
  ])('rejects invalid date/amount %s %s atomically', (date, amount, error) => {
    const parsed = parseAccountingCsv(`${header}\n1\t01/01/2025\tFood\t-10\tTHB\t\tCash\n2\t${date}\tFood\t${amount}\tTHB\t\tCash`);
    expect(parsed.rows).toEqual([]);
    expect(parsed.errors.join(' ')).toContain(error);
  });

  it('rejects duplicate source ids and contradictory explicit sign', () => {
    const parsed = parseAccountingCsv(`${header}\tType\n1\t01/01/2025\tFood\t-10\tTHB\t\tCash\texpense\n1\t02/01/2025\tFood\t-10\tTHB\t\tCash\tincome`);
    expect(parsed.rows).toEqual([]);
    expect(parsed.errors.join(' ')).toContain('Id is duplicated');
    expect(parsed.errors.join(' ')).toContain('Income must have a positive amount');
  });

  it('flags generic deposits without depending on private category names', () => {
    const parsed = parseAccountingCsv(`${header}\n1\t01/01/2025\tRental Deposit\t100\tTHB\t\tCash`);
    expect(parsed.rows[0].type).toBe('review');
  });

  it('enforces the same text limits as manual transactions', () => {
    const parsed = parseAccountingCsv(`${header}\n1\t01/01/2025\t${'c'.repeat(151)}\t-10\tTHB\t${'n'.repeat(5001)}\t${'w'.repeat(101)}`);
    expect(parsed.rows).toEqual([]);
    expect(parsed.errors.join(' ')).toContain('Wallet must be at most 100 characters');
    expect(parsed.errors.join(' ')).toContain('Category must be at most 150 characters');
    expect(parsed.errors.join(' ')).toContain('Note must be at most 5000 characters');
  });

  it('rejects malformed quoting, missing columns, wrong column count, and undecoded UTF16', () => {
    expect(parseAccountingCsv('Date,Category\n2025-01-01,Food').errors.join(' ')).toContain('Missing required column');
    expect(parseAccountingCsv(`${header}\n1\t01/01/2025\tFood\t-1\tTHB\t"unclosed\tCash`).errors.join(' ')).toContain('closing quote');
    expect(parseAccountingCsv(`${header}\n1\t01/01/2025\tFood\t-1\tTHB\t\tCash\textra`).errors.join(' ')).toContain('expected 7 columns');
    expect(parseAccountingCsv('I\0d\0').errors.join(' ')).toContain('encoding');
  });
});
