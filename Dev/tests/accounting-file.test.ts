import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { parseAccountingFile } from '../src/domain/accounting-file';

const header = ['Id', 'Date', 'Category', 'Amount', 'Currency', 'Wallet', 'Note', 'With', 'Event', 'Exclude from report', 'Members'];
function file(rows: unknown[][], customize?: (sheet: XLSX.WorkSheet, book: XLSX.WorkBook) => void) {
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([header, ...rows]);
  XLSX.utils.book_append_sheet(book, sheet, 'Transactions');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Category', 'Amount'], ['Food', 999]]), 'Expense');
  customize?.(sheet, book);
  return new Uint8Array(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
}

describe('accounting Excel and text exports', () => {
  it('reads Transactions only, dates, exact cents, metadata and source exclusions', () => {
    const parsed = parseAccountingFile(file([[1, 46005, 'Food', -12.34, 'THB', 'Cash', 'Lunch', 'Friend', 'Holiday', '✅', 'Family']]));
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]).toMatchObject({ sourceId: '1', date: '2025-12-14', amountMinor: -1234, withPerson: 'Friend', event: 'Holiday', members: 'Family', excludeFromReport: true });
    expect(parsed.warnings.join(' ')).toContain('only the Transactions');
  });

  it('preserves date-formatted text labels rather than serial numbers', () => {
    const parsed = parseAccountingFile(file([[1, '2026-01-01', 46333, -100, 'THB', 'Cash', 46333, null, null, null, null]], sheet => {
      sheet.C2.z = 'd-m'; sheet.G2.z = 'd-m';
    }));
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows[0]).toMatchObject({ category: '7-11', note: '7-11', excludeFromReport: false, withPerson: '', event: '', members: '' });
  });

  it('supports 1904 date workbooks', () => {
    const parsed = parseAccountingFile(file([[1, 1, 'Food', -1, 'THB', 'Cash']], (_sheet, book) => {
      book.Workbook = { WBProps: { date1904: true } };
    }));
    expect(parsed.rows[0].date).toBe('1904-01-02');
  });

  it('leaves missing CSV metadata undefined, and preserves explicitly provided false', () => {
    const basic = 'Id,Date,Category,Amount,Currency,Wallet,Note\n1,2026-01-01,Food,-1,THB,Cash,';
    const parsed = parseAccountingFile(new TextEncoder().encode(basic), 'test.csv');
    expect(parsed.rows[0]).not.toHaveProperty('excludeFromReport');
    const rich = parseAccountingFile(new TextEncoder().encode(`${basic.split('\n')[0]},Exclude from report\n${basic.split('\n')[1]},false`));
    expect(rich.rows[0].excludeFromReport).toBe(false);
  });

  it('handles UTF-16 BOM text exports', () => {
    const text = '\uFEFFId\tDate\tCategory\tAmount\tCurrency\tWallet\n1\t01/01/2026\tFood\t-1\tTHB\tCash';
    const bytes = new Uint8Array(Buffer.from(text, 'utf16le'));
    expect(parseAccountingFile(bytes, 'test.csv').rows[0].amountMinor).toBe(-100);
  });

  it('rejects formula cells, excess precision and invalid exclusion values', () => {
    expect(parseAccountingFile(file([[1, '2026-01-01', 'Food', -1, 'THB', 'Cash']], sheet => { sheet.D2.f = '1+1'; })).errors.join(' ')).toContain('formulas');
    expect(parseAccountingFile(file([[1, '2026-01-01', 'Food', -1.234, 'THB', 'Cash']])).errors.join(' ')).toContain('two decimal');
    expect(parseAccountingFile(file([[1, '2026-01-01', 'Food', -1, 'THB', 'Cash', '', '', '', 'maybe']])).errors.join(' ')).toContain('Exclude from report');
  });

  it('rejects summary-only and corrupt workbooks', () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Category', 'Amount'], ['Food', 1]]), 'Income');
    expect(parseAccountingFile(new Uint8Array(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }))).errors.join(' ')).toContain('Transactions worksheet');
    expect(parseAccountingFile(new Uint8Array([0x50, 0x4b, 0, 1]), 'broken.xlsx').errors).not.toHaveLength(0);
  });
});
