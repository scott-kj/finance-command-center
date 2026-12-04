import * as XLSX from 'xlsx';
import { parseAccountingCsv, type AccountingCsvResult } from './accounting-csv';

function failure(message: string): AccountingCsvResult { return { rows: [], warnings: [], errors: [message] }; }

/** Parse local exports. Only the Transactions worksheet contains source ledger records. */
export function parseAccountingFile(bytes: Uint8Array, filename = ''): AccountingCsvResult {
  const excel = /\.xlsx$/i.test(filename) || (bytes[0] === 0x50 && bytes[1] === 0x4b);
  if (!excel) {
    try {
      const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
        : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
      return parseAccountingCsv(new TextDecoder(encoding, { fatal: true }).decode(bytes));
    } catch { return failure('Could not read this file. Choose a UTF-8 or UTF-16 CSV/TSV file, or an Excel .xlsx export.'); }
  }
  try {
    const workbook = XLSX.read(bytes, { type: 'array', cellDates: false, cellNF: true, cellText: true });
    const name = workbook.SheetNames.find(sheet => sheet.trim().toLowerCase() === 'transactions');
    if (!name) return failure('The Excel file must contain a Transactions worksheet. Income and Expense summaries cannot be imported as transactions.');
    const sheet = workbook.Sheets[name];
    if (!sheet['!ref']) return failure('The Transactions worksheet is empty.');
    const range = XLSX.utils.decode_range(sheet['!ref']);
    if (range.e.r > 100_000 || range.e.c > 100) return failure('The Transactions worksheet is too large (maximum 100,000 rows and 101 columns).');
    const date1904 = !!workbook.Workbook?.WBProps?.date1904;
    const headers: string[] = [];
    for (let col = range.s.c; col <= range.e.c; col += 1) {
      const cell = sheet[XLSX.utils.encode_cell({ r: range.s.r, c: col })];
      headers.push(String(cell?.v ?? '').trim());
    }
    const csv: string[][] = [headers];
    const errors: string[] = [];
    for (let row = range.s.r + 1; row <= range.e.r; row += 1) {
      const values: string[] = [];
      let nonblank = false;
      for (let col = range.s.c; col <= range.e.c; col += 1) {
        const cell = sheet[XLSX.utils.encode_cell({ r: row, c: col })];
        const header = headers[col - range.s.c].toLowerCase();
        if (!cell || cell.v === undefined || cell.v === null) { values.push(''); continue; }
        nonblank = true;
        if (cell.f) errors.push(`Row ${row + 1}: formulas are not supported in transaction data; export values first.`);
        if (cell.t === 'e') errors.push(`Row ${row + 1}: an Excel error occurs in ${headers[col - range.s.c]}.`);
        if (header === 'date' && typeof cell.v === 'number') {
          const date = XLSX.SSF.parse_date_code(cell.v, { date1904 });
          values.push(date ? `${String(date.y).padStart(4, '0')}-${String(date.m).padStart(2, '0')}-${String(date.d).padStart(2, '0')}` : '');
        } else if (header === 'date' && cell.v instanceof Date) {
          values.push(`${cell.v.getUTCFullYear()}-${String(cell.v.getUTCMonth() + 1).padStart(2, '0')}-${String(cell.v.getUTCDate()).padStart(2, '0')}`);
        } else if (header === 'amount' && typeof cell.v === 'number') {
          const minor = Math.round(cell.v * 100);
          if (!Number.isFinite(cell.v) || Math.abs(cell.v * 100 - minor) > 0.0001) errors.push(`Row ${row + 1}: Amount must have at most two decimal places.`);
          values.push(cell.v.toFixed(2));
        } else if (header === 'id' || header === 'amount') {
          values.push(String(cell.v));
        } else {
          // A label such as 7-11 can be stored as an Excel date with d-m formatting.
          // Preserve the visible source label instead of importing a serial/date string.
          values.push(cell.w ?? XLSX.utils.format_cell(cell));
        }
      }
      if (nonblank) csv.push(values);
    }
    if (errors.length) return { rows: [], warnings: [], errors };
    const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const parsed = parseAccountingCsv(csv.map(row => row.map(quote).join(',')).join('\r\n'));
    if (parsed.rows.length && workbook.SheetNames.some(sheet => /^(income|expense)$/i.test(sheet.trim()))) {
      parsed.warnings.unshift('Imported only the Transactions worksheet. Income and Expense summary worksheets are excluded to prevent double counting.');
    }
    return parsed;
  } catch { return failure('Could not read the Excel file. Choose a valid, unencrypted .xlsx export.'); }
}
