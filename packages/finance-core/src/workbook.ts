import * as XLSX from 'xlsx';
import { workbookToSnapshotInput, type ImportIssue } from './domain/workbook';
import { parseInvestmentSheet } from './domain/portfolio-sheet';
import { buildManagedSheets, MANAGED_SHEETS } from './workbook-sheets';
import { validateWorkspace, type WorkspaceData } from './validation';
export { buildManagedSheets, MANAGED_SHEETS } from './workbook-sheets';

export const MAX_WORKBOOK_BYTES = 10 * 1024 * 1024;
export type { ImportIssue };
export interface WorkbookImport {
  input: WorkspaceData;
  issues: ImportIssue[];
  counts: Record<string, number>;
  sheetsFound: string[];
}
export class WorkbookImportError extends Error {
  constructor(message: string, public readonly issues: ImportIssue[]) { super(message); this.name = 'WorkbookImportError'; }
}

/** Parse in a terminable Worker. Nothing is persisted until the caller accepts the preview. */
export function parseWorkbook(bytes: ArrayBuffer, fileName = 'workbook.xlsx'): WorkbookImport {
  if (bytes.byteLength > MAX_WORKBOOK_BYTES) throw new Error('Workbook exceeds 10 MiB');
  const workbook = XLSX.read(bytes, { type: 'array', cellDates: false, cellFormula: false });
  // Bound expanded sheets before converting every row to objects.
  let cells = 0;
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (sheet['!ref']) {
      const range = XLSX.utils.decode_range(sheet['!ref']);
      cells += (range.e.r - range.s.r + 1) * (range.e.c - range.s.c + 1);
    }
  }
  if (cells > 500_000) throw new Error('Workbook exceeds 500,000 cells');
  const supportedSheets = new Set<string>([...MANAGED_SHEETS, 'Rental_Fees']);
  if (!workbook.SheetNames.some((name) => supportedSheets.has(name))) throw new Error('No supported worksheets found');
  const name = fileName.split(/[\\/]/).pop() || 'workbook.xlsx';
  const parsed = workbookToSnapshotInput(workbook, name);
  const investments = parseInvestmentSheet(workbook);
  const issues = [...parsed.issues];
  for (const sheet of workbook.SheetNames.filter((name) => !supportedSheets.has(name)))
    issues.push({ severity: 'warning', sheet, message: `Worksheet "${sheet}" is not imported or included in exports. Keep your original workbook to preserve it.` });
  for (const warning of investments.warnings) {
    const fatal = /could not determine section|no USD exchange rate|Duplicate holding|invalid numeric value|unsupported currency/.test(warning);
    issues.push({ severity: fatal ? 'error' : 'warning', sheet: 'Investment_Portfolio', message: warning });
  }
  if (issues.some((issue) => issue.severity === 'error')) throw new WorkbookImportError('Workbook contains invalid rows. Nothing was imported.', issues);
  let input: WorkspaceData;
  try {
    input = validateWorkspace({ ...parsed.input, holdings: investments.rows,
      userSettings: { ...(parsed.input.userSettings ?? {}), dataSourceFile: name, dataSourceUploadedAt: new Date().toISOString() } });
  } catch (error) {
    throw new WorkbookImportError(error instanceof Error ? error.message : 'Invalid workbook data', issues);
  }
  return { input, issues, counts: { ...parsed.counts, holdings: input.holdings.length }, sheetsFound: parsed.sheetsFound };
}

/** Export supported data only; source workbook macros, extra columns and extra sheets are not retained. */
export function exportWorkbook(value: unknown): ArrayBuffer {
  const input = validateWorkspace(value);
  const workbook = XLSX.utils.book_new();
  const sheets = buildManagedSheets(input);
  for (const name of MANAGED_SHEETS) XLSX.utils.book_append_sheet(workbook, sheets[name], name);
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer;
}
