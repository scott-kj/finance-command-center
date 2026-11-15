// ─────────────────────────────────────────────────────────────
// server/master-diff.ts — compare the master workbook
// (on disk) with local.db, table by table, row by row.
//
// Both sides are pushed through the same normalizers so the comparison
// is about meaning (amounts, dates, flags), not spelling of column names.
// ─────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';
import * as fs from 'fs';
import { db, ensureDatabaseSchema } from '@/db';
import * as schema from '@/db/schema';
import { workbookToSnapshotInput } from '@/domain/workbook';
import { masterWorkbookPath } from './master-workbook';
import {
  normalizeAsset, normalizeInsurance, normalizeMilestone, normalizeProperty, normalizeRentalFee, normalizeTaxDeduction, normalizeTransaction,
} from '@/domain/normalize';

export interface FieldDiff { id: string; field: string; database: unknown; workbook: unknown }
export interface TableDiff {
  table: string;
  dbCount: number;
  workbookCount: number;
  onlyInDatabase: string[];
  onlyInWorkbook: string[];
  changed: FieldDiff[];
  inSync: boolean;
}
export interface MasterDiff {
  workbookPath: string;
  workbookExists: boolean;
  workbookModifiedAt: string | null;
  lastWrittenAt: string | null;
  tables: TableDiff[];
  inSync: boolean;
  checkedAt: string;
}

type Row = Record<string, unknown>;

const FIELDS: Record<string, string[]> = {
  properties: ['name', 'unitNumber', 'roomNumber', 'status', 'purchasePrice', 'marketValue', 'outstandingLoan', 'monthlyRent', 'monthlyMortgage', 'tenantName', 'leaseExpiry'],
  rentalFees: ['unitNumber', 'period', 'amount', 'rentAmount', 'utilitiesAmount', 'status', 'tenantName', 'paymentDate'],
  assets: ['name', 'type', 'category', 'currentValue', 'purchaseValue', 'interestRate', 'growthRate'],
  transactions: ['description', 'date', 'type', 'category', 'amount', 'recurring'],
  insurancePolicies: ['policyName', 'provider', 'type', 'coverage', 'annualPremium', 'status', 'taxDeductible'],
  taxDeductions: ['item', 'taxYear', 'category', 'amount', 'maxDeductible', 'claimed'],
  milestones: ['milestone', 'phase', 'targetYear', 'targetAge', 'targetNetWorth', 'status'],
};

function eq(a: unknown, b: unknown): boolean {
  const na = a === undefined || a === null || a === '' ? null : a;
  const nb = b === undefined || b === null || b === '' ? null : b;
  if (na === null && nb === null) return true;
  if (typeof na === 'number' || typeof nb === 'number') return Math.abs(Number(na ?? 0) - Number(nb ?? 0)) < 0.005;
  if (typeof na === 'boolean' || typeof nb === 'boolean') return Boolean(na) === Boolean(nb);
  return String(na).trim() === String(nb).trim();
}

function diffTable(table: string, dbRows: Row[], wbRows: Row[]): TableDiff {
  const dbById = new Map(dbRows.map((r) => [String(r.id), r]));
  const wbById = new Map(wbRows.map((r) => [String(r.id), r]));
  const onlyInDatabase = [...dbById.keys()].filter((id) => !wbById.has(id)).sort();
  const onlyInWorkbook = [...wbById.keys()].filter((id) => !dbById.has(id)).sort();
  const changed: FieldDiff[] = [];
  for (const [id, d] of dbById) {
    const w = wbById.get(id);
    if (!w) continue;
    for (const f of FIELDS[table] ?? []) {
      if (!eq(d[f], w[f])) changed.push({ id, field: f, database: d[f] ?? null, workbook: w[f] ?? null });
    }
  }
  return { table, dbCount: dbRows.length, workbookCount: wbRows.length, onlyInDatabase, onlyInWorkbook, changed, inSync: onlyInDatabase.length === 0 && onlyInWorkbook.length === 0 && changed.length === 0 };
}

/** Compare the master workbook on disk with the database, table by table, after normalising both sides. */
export async function diffMasterWorkbook(): Promise<MasterDiff> {
  await ensureDatabaseSchema();
  const checkedAt = new Date().toISOString();
  const MASTER_PATH = await masterWorkbookPath();
  const exists = fs.existsSync(MASTER_PATH);
  const settings = await db.select().from(schema.userSettings);
  const lastWrittenAt = settings[0]?.dataSourceUploadedAt ?? null;
  if (!exists) {
    return { workbookPath: MASTER_PATH, workbookExists: false, workbookModifiedAt: null, lastWrittenAt, tables: [], inSync: false, checkedAt };
  }
  const stat = fs.statSync(MASTER_PATH);
  const wb = XLSX.read(fs.readFileSync(MASTER_PATH), { type: 'buffer' });
  const { input } = workbookToSnapshotInput(wb, 'Reference_Data_Master.xlsx');

  const [props, fees, assets, txs, ins, tax, ms] = await Promise.all([
    db.select().from(schema.properties), db.select().from(schema.rentalFees), db.select().from(schema.assets), db.select().from(schema.transactions),
    db.select().from(schema.insurancePolicies), db.select().from(schema.taxDeductions), db.select().from(schema.milestones),
  ]);
  const asRows = <T extends object>(xs: T[]) => xs as unknown as Row[];
  const wbProps = input.properties.map(normalizeProperty);
  const dbProps = asRows(props).map(normalizeProperty);

  const tables: TableDiff[] = [
    diffTable('properties', dbProps as unknown as Row[], wbProps as unknown as Row[]),
    diffTable('rentalFees', asRows(fees).map((r) => normalizeRentalFee(r, dbProps)) as unknown as Row[], input.rentalFees.map((r) => normalizeRentalFee(r, wbProps)) as unknown as Row[]),
    diffTable('assets', asRows(assets).map(normalizeAsset) as unknown as Row[], input.assets.map(normalizeAsset) as unknown as Row[]),
    diffTable('transactions', asRows(txs).map(normalizeTransaction) as unknown as Row[], input.transactions.map(normalizeTransaction) as unknown as Row[]),
    diffTable('insurancePolicies', asRows(ins).map(normalizeInsurance) as unknown as Row[], input.insurancePolicies.map(normalizeInsurance) as unknown as Row[]),
    diffTable('taxDeductions', asRows(tax).map(normalizeTaxDeduction) as unknown as Row[], input.taxDeductions.map(normalizeTaxDeduction) as unknown as Row[]),
    diffTable('milestones', asRows(ms).map(normalizeMilestone) as unknown as Row[], input.milestones.map(normalizeMilestone) as unknown as Row[]),
  ];
  return { workbookPath: MASTER_PATH, workbookExists: true, workbookModifiedAt: stat.mtime.toISOString(), lastWrittenAt, tables, inSync: tables.every((t) => t.inSync), checkedAt };
}
