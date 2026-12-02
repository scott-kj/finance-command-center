import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  createEmptyWorkspace, createDemoWorkspace, validateWorkspace, workspaceSchema,
  buildPortfolioSnapshot, parseWorkbook, exportWorkbook, exportJsonBackup, restoreJsonBackup,
} from '../src/index';

const asOf = new Date('2026-12-01T00:00:00Z');
const toBytes = (workbook: XLSX.WorkBook) => XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

describe('workspace boundary', () => {
  it('strips desktop secrets, absolute paths, cached data and arbitrary columns', () => {
    const data = createDemoWorkspace();
    const clean = validateWorkspace({ ...data, cashflowForecast: { secret: 1 }, pin: '1234',
      userSettings: { ...data.userSettings, masterWorkbookPath: 'C:\\private.xlsx', pinHash: 'secret', id: 'current_user' },
      assets: data.assets.map((row) => ({ ...row, user_id: 'another-user', syncedAt: 'private' })) });
    const json = JSON.stringify(clean);
    expect(json).not.toMatch(/pinHash|private.xlsx|current_user|another-user|cashflowForecast|syncedAt/);
  });
  it('rejects invalid calendar dates, non-finite values and duplicate ids', () => {
    const input = createDemoWorkspace();
    expect(() => validateWorkspace({ ...input, transactions: [{ ...input.transactions[0], date: '2026-02-31' }] })).toThrow();
    expect(() => validateWorkspace({ ...input, assets: [{ ...input.assets[0], currentValue: Infinity }] })).toThrow();
    expect(() => validateWorkspace({ ...input, assets: [input.assets[0], input.assets[0]] })).toThrow();
  });
  it('rejects string booleans rather than interpreting false as true', () => {
    const data = createDemoWorkspace();
    expect(() => validateWorkspace({ ...data, transactions: [{ ...data.transactions[0], recurring: 'false' }] })).toThrow();
  });
  it('enforces total records and actual UTF-8 bytes, including Thai characters', () => {
    const empty = createEmptyWorkspace();
    const row = createDemoWorkspace().transactions[0];
    expect(workspaceSchema.safeParse({ ...empty, transactions: Array.from({ length: 10_001 }, (_, i) => ({ ...row, id: `row-${i}` })) }).success).toBe(false);
    expect(workspaceSchema.safeParse({ ...empty, transactions: Array.from({ length: 100 }, (_, i) => ({ ...row, id: `row-${i}`, notes: 'ก'.repeat(5_000) })) }).success).toBe(false);
  });
  it('allows the same unit and room on one property but rejects duplicates across properties', () => {
    const data = createDemoWorkspace();
    const property = { ...data.properties[0], unitNumber: '101', roomNumber: '101' };
    expect(workspaceSchema.safeParse({ ...data, properties: [property] }).success).toBe(true);
    expect(workspaceSchema.safeParse({ ...data, properties: [property, { ...property, id: 'other' }] }).success).toBe(false);
  });
  it('creates independent empty workspaces without personal data', () => {
    const first = createEmptyWorkspace();
    first.userSettings.name = 'Changed';
    expect(createEmptyWorkspace().userSettings.name).toBe('');
    expect(buildPortfolioSnapshot(createEmptyWorkspace(), asOf).balanceSheet.netWorth).toBe(0);
  });
});

describe('financial parity', () => {
  it('preserves property-backed balance and monthly cash flow without double counting', () => {
    const input = createDemoWorkspace();
    const base = buildPortfolioSnapshot(input, asOf);
    expect(base.balanceSheet.netWorth).toBe(1_500_000);
    expect(base.cashflow.grossInflow).toBe(75_500);
    expect(base.cashflow.grossOutflow).toBe(32_500);
    expect(base.cashflow.liquidSurplus).toBe(33_000);
    input.transactions.push({ id: 'advisory-rent', description: 'Rental income', category: 'Rental', date: input.transactions[0].date, type: 'Income', amount: 10_500, recurring: true });
    const next = buildPortfolioSnapshot(input, asOf);
    expect(next.cashflow.liquidSurplus).toBe(base.cashflow.liquidSurplus);
    expect(next.cashflow.ledger.find((row) => row.id === 'advisory-rent')?.scheduleRole).toBe('superseded');
  });
  it('counts rent and mortgage ledger rows when no Properties are present', () => {
    const input = createEmptyWorkspace();
    input.transactions = [
      { id: 'salary', description: 'Salary', category: 'Salary', date: '2026-12-01', type: 'Income', amount: 20_000, recurring: true },
      { id: 'rent', description: 'Rental income', category: 'Rental', date: '2026-11-01', type: 'Income', amount: 5_000, recurring: true },
      { id: 'mortgage', description: 'Mortgage', category: 'Mortgage', date: '2026-12-01', type: 'Expense', amount: -3_000, recurring: true },
      { id: 'living', description: 'Living', category: 'Living', date: '2026-12-01', type: 'Expense', amount: -8_000, recurring: true },
      { id: 'dca', description: 'DCA', category: 'DCA', date: '2026-12-01', type: 'Investment', amount: -1_000, recurring: true },
    ];
    const cash = buildPortfolioSnapshot(input, asOf).cashflow;
    expect(cash.grossInflow).toBe(25_000);
    expect(cash.earnedIncome).toBe(20_000);
    expect(cash.grossOutflow).toBe(11_000);
    expect(cash.liquidSurplus).toBe(13_000);
    expect(cash.ledger.find((row) => row.id === 'rent')?.scheduleRole).toBe('carried');
    expect(cash.scheduleCounts.superseded).toBe(0);
  });
});

describe('workbook and backup round-trips', () => {
  it('round-trips all nine managed sheets and all core totals', () => {
    const input = createDemoWorkspace();
    const parsed = parseWorkbook(exportWorkbook(input), 'roundtrip.xlsx');
    expect(parsed.sheetsFound).toHaveLength(9);
    for (const key of ['properties', 'rentalFees', 'assets', 'transactions', 'insurancePolicies', 'taxDeductions', 'milestones', 'holdings'] as const)
      expect(parsed.input[key]).toHaveLength(input[key].length);
    expect(parsed.input.holdings[0]).toMatchObject({ id: input.holdings[0].id, name: input.holdings[0].name, notes: input.holdings[0].notes, industry: 'Broad market' });
    const before = buildPortfolioSnapshot(input, asOf);
    const after = buildPortfolioSnapshot(parsed.input, asOf);
    expect(after.balanceSheet).toEqual(before.balanceSheet);
    expect(after.cashflow.liquidSurplus).toBe(before.cashflow.liquidSurplus);
    expect(after.investments.totals).toEqual(before.investments.totals);
  });
  it('keeps per-holding FX, names and notes for funds, stocks and cash', () => {
    const data = createDemoWorkspace();
    data.holdings = (['Fund', 'Stock', 'Cash'] as const).map((section, i) => ({
      id: `holding-${i}`, section, symbol: `EXAMPLE-${i}`, name: `Name ${i}`, currency: 'USD' as const,
      units: 10, avgCostCcy: section === 'Cash' ? 1 : 20, priceCcy: section === 'Cash' ? 1 : 25,
      exchangeRateThb: 31 + i, notes: `Notes ${i}`, industry: 'Example', asOf: '2026-11-30', accountNo: 'sample',
    }));
    expect(parseWorkbook(exportWorkbook(data)).input.holdings).toEqual(data.holdings);
  });
  it('clears absent optional sheets in a replacement document', () => {
    const workbook = XLSX.read(exportWorkbook(createDemoWorkspace()), { type: 'array' });
    delete workbook.Sheets.Investment_Portfolio;
    workbook.SheetNames = workbook.SheetNames.filter((name) => name !== 'Investment_Portfolio');
    expect(parseWorkbook(toBytes(workbook)).input.holdings).toEqual([]);
  });
  it('rejects a malformed row without mutating an existing workspace', () => {
    const existing = createDemoWorkspace();
    const before = JSON.stringify(existing);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([{ id: 'invalid', name: 'Invalid', type: 'Asset', category: 'Cash', value: 'not money' }]), 'Assets_Liabilities');
    expect(() => parseWorkbook(toBytes(workbook))).toThrow('invalid rows');
    expect(JSON.stringify(existing)).toBe(before);
  });
  it('round-trips an empty workbook and JSON backup', () => {
    const empty = createEmptyWorkspace();
    const restored = parseWorkbook(exportWorkbook(empty)).input;
    expect(restored.assets).toEqual([]);
    expect(restored.userSettings.currentAge).toBeNull();
    expect(restored.userSettings.targetNetWorth).toBeNull();
    expect(restoreJsonBackup(exportJsonBackup(empty))).toEqual(empty);
  });
  it('preserves zero cost basis, zero tax ceilings, valuation dates and stable rental links', () => {
    const input = createDemoWorkspace();
    input.assets[0] = { ...input.assets[0], currentValue: 1234.56, purchaseValue: 0, lastUpdated: '2026-11-30' };
    input.rentalFees[0] = { ...input.rentalFees[0], propertyId: input.properties[0].id, unitNumber: 'old-room-number' };
    input.taxDeductions[0].maxDeductible = 0;
    input.userSettings.locale = 'th';
    input.userSettings.theme = 'dark';
    const result = parseWorkbook(exportWorkbook(input));
    expect(result.input.assets[0]).toMatchObject({ currentValue: 1234.56, purchaseValue: 0, lastUpdated: '2026-11-30' });
    expect(result.input.rentalFees[0]).toMatchObject({ propertyId: input.properties[0].id, unitNumber: 'old-room-number' });
    expect(result.input.taxDeductions[0].maxDeductible).toBe(0);
    expect(result.input.userSettings).toMatchObject({ locale: 'th', theme: 'dark' });
    expect(result.issues.some(issue => issue.message.includes('unknown room/unit'))).toBe(false);
    const before = buildPortfolioSnapshot(input, asOf), after = buildPortfolioSnapshot(result.input, asOf);
    expect(after.realEstate).toEqual(before.realEstate);
    expect(after.tax).toEqual(before.tax);
  });
  it('warns that extra worksheets are omitted and accepts the legacy rental sheet alias', () => {
    const workbook = XLSX.read(exportWorkbook(createDemoWorkspace()), { type: 'array' });
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Private calculation'], [42]]), 'My_Notes');
    const result = parseWorkbook(toBytes(workbook));
    expect(result.issues).toContainEqual(expect.objectContaining({ severity: 'warning', sheet: 'My_Notes', message: expect.stringContaining('not imported or included in exports') }));
    expect(result.input.assets).toHaveLength(createDemoWorkspace().assets.length);
    const alias = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(alias, XLSX.utils.json_to_sheet([{ id: 'r', room_number: '101', period: '2026-12', amount: 20, status: 'Paid' }]), 'Rental_Fees');
    expect(parseWorkbook(toBytes(alias)).input.rentalFees).toHaveLength(1);
  });
  it('rejects malformed optional amounts and assumptions rather than replacing them with zero', () => {
    const rental = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(rental, XLSX.utils.json_to_sheet([{ id: 'r', room_number: '101', period: '2026-12', amount: 20, rent_amount: 'invalid', status: 'Paid' }]), 'Invoice_Fees');
    expect(() => parseWorkbook(toBytes(rental))).toThrow('invalid rows');
    const assumptions = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(assumptions, XLSX.utils.json_to_sheet([{ field: 'current_age', value: 'invalid' }]), 'User_Assumptions');
    expect(() => parseWorkbook(toBytes(assumptions))).toThrow('invalid rows');
  });
  it('writes formula-like user text as strings without executable formulas', () => {
    const input = createDemoWorkspace();
    const labels = ['=HYPERLINK("https://example.test","Example")', '+SUM(1,2)', '@SUM(A1:A2)'];
    input.assets = labels.map((name, index) => ({ ...input.assets[0], id: `asset-${index}`, name }));
    input.holdings = labels.map((symbol, index) => ({ ...input.holdings[0], id: `holding-${index}`, symbol }));
    const bytes = exportWorkbook(input);
    const workbook = XLSX.read(bytes, { type: 'array' });
    for (const sheetName of ['Assets_Liabilities', 'Investment_Portfolio']) {
      const userCells = Object.entries(workbook.Sheets[sheetName]).filter(([key, cell]) => !key.startsWith('!') && labels.includes((cell as XLSX.CellObject).v as string));
      expect(userCells).toHaveLength(labels.length);
      for (const [, cell] of userCells) { expect((cell as XLSX.CellObject).t).toBe('s'); expect((cell as XLSX.CellObject).f).toBeUndefined(); }
    }
    const restored = parseWorkbook(bytes).input;
    expect(restored.assets.map(asset => asset.name)).toEqual(labels);
    expect(restored.holdings.map(holding => holding.symbol).sort()).toEqual([...labels].sort());
  });
  it('restores compact JSON backups for workspaces close to the size limit', () => {
    const input = createEmptyWorkspace();
    input.transactions = Array.from({ length: 2700 }, (_, i) => ({ id: `t-${i}`, description: 'Salary', date: '2026-12-01', type: 'Income', category: 'Salary', amount: 100, recurring: true, account: 'Sample', notes: 'a'.repeat(220) }));
    const validated = validateWorkspace(input);
    const backup = exportJsonBackup(validated);
    expect(new TextEncoder().encode(JSON.stringify(validated)).byteLength).toBeGreaterThan(900_000);
    expect(new TextEncoder().encode(backup).byteLength).toBeLessThan(1024 * 1024 + 200);
    expect(restoreJsonBackup(backup)).toEqual(validated);
  });
  it('rejects unknown backup schema versions', () => {
    expect(() => restoreJsonBackup(JSON.stringify({ format: 'finance-command-center', schemaVersion: 2, data: createEmptyWorkspace() }))).toThrow();
  });
});
