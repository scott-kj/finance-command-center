import { z } from 'zod';

export const WORKSPACE_SCHEMA_VERSION = 1 as const;
export const MAX_WORKSPACE_BYTES = 1024 * 1024;
export const MAX_WORKSPACE_RECORDS = 10_000;

const text = z.string().max(500);
const note = z.string().max(5_000).nullable().optional();
const id = z.string().trim().min(1).max(120);
const number = z.number().finite().min(-1e15).max(1e15);
const money = number.nonnegative();
const optionalText = text.nullable().optional();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Invalid calendar date');
const optionalDate = z.union([date, z.literal('')]).nullable().optional();
const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const rate = z.number().finite().min(-100).max(100);

export const propertySchema = z.object({
  id, name: text.min(1), unitNumber: text.min(1), roomNumber: optionalText,
  status: z.enum(['Rented', 'Vacant', 'Owner-Occupied']),
  purchasePrice: money.default(0), marketValue: money, outstandingLoan: money.default(0),
  monthlyRent: money.default(0), monthlyMortgage: money.default(0),
  tenantName: optionalText, leaseExpiry: optionalDate,
});
export const rentalFeeSchema = z.object({
  id, propertyId: id.nullable().optional(), unitNumber: text.min(1), period, amount: money,
  rentAmount: money.nullable().optional(), utilitiesAmount: money.nullable().optional(),
  status: z.enum(['Paid', 'Pending', 'Partial', 'Vacant']),
  tenantName: optionalText, paymentDate: optionalDate, notes: note,
});
export const assetSchema = z.object({
  id, name: text.min(1), category: text.min(1), type: z.enum(['Asset', 'Liability']),
  currentValue: number.transform(Math.abs), purchaseValue: number.transform(Math.abs).default(0),
  growthRate: rate.default(0), interestRate: rate.nonnegative().default(0),
  lastUpdated: optionalDate, notes: note,
});
export const transactionSchema = z.object({
  id, description: text.min(1), date, type: z.enum(['Income', 'Expense', 'Investment', 'Transfer']),
  category: text.min(1), amount: number, account: optionalText, recurring: z.boolean().default(false), notes: note,
});
export const insuranceSchema = z.object({
  id, policyName: text.min(1), provider: text.min(1),
  type: z.enum(['Life', 'Health', 'Property', 'Motor', 'Critical Illness']),
  coverage: money, annualPremium: money, status: z.enum(['Active', 'Lapsed', 'Paid-Up', 'Surrendered']),
  beneficiary: text.default('Self'), startDate: optionalDate, maturityDate: optionalDate,
  taxDeductible: z.boolean().default(false),
});
export const taxDeductionSchema = z.object({
  id, item: text.min(1), taxYear: z.number().int().min(2000).max(3000), category: text.min(1),
  amount: money, maxDeductible: money, claimed: z.boolean().default(false), documentRef: optionalText,
});
export const milestoneSchema = z.object({
  id, milestone: text.min(1), phase: text.default(''), targetYear: z.number().int().min(2000).max(2200),
  targetAge: z.number().int().min(0).max(130), targetNetWorth: money,
  status: z.enum(['Achieved', 'In Progress', 'Upcoming']),
  keyActions: z.union([z.string().max(5_000), z.array(text).max(100)]).nullable().optional()
    .transform((value) => Array.isArray(value) ? JSON.stringify(value) : value ?? null),
});
export const holdingSchema = z.object({
  id, section: z.enum(['Fund', 'Stock', 'Cash']), symbol: text.min(1), name: optionalText,
  currency: z.enum(['THB', 'USD']), units: money, avgCostCcy: money, priceCcy: money,
  exchangeRateThb: z.number().finite().positive().max(1_000_000),
  accountNo: optionalText, industry: optionalText, asOf: optionalDate, notes: note,
}).superRefine((row, ctx) => {
  if (row.currency === 'THB' && row.exchangeRateThb !== 1)
    ctx.addIssue({ code: 'custom', path: ['exchangeRateThb'], message: 'THB exchange rate must be 1' });
}).transform((row) => row.section === 'Cash' ? { ...row, avgCostCcy: 1, priceCcy: 1 } : row);

export const userSettingsSchema = z.object({
  name: text.default(''),
  currentAge: z.number().int().min(0).max(120).nullable().default(null),
  targetRetirementAge: z.number().int().min(0).max(120).nullable().default(null),
  lifeExpectancy: z.number().int().min(0).max(130).nullable().default(null),
  targetNetWorth: money.nullable().default(null),
  targetMonthlyPassiveIncome: money.nullable().default(null),
  assumedInflationRate: z.number().finite().min(-0.2).max(0.5).default(0.03),
  assumedMarketReturn: z.number().finite().min(-0.5).max(1).default(0.08),
  assumedMarketVolatility: z.number().finite().min(0).max(2).default(0.142),
  reCapRateWeight: z.number().finite().min(0).max(1).default(0.4),
  reCompWeight: z.number().finite().min(0).max(1).default(0.4),
  reBookWeight: z.number().finite().min(0).max(1).default(0.2),
  locale: z.enum(['en', 'th']).default('en'), theme: z.enum(['light', 'dark']).default('light'),
  dataSourceFile: text.nullable().optional(), dataSourceUploadedAt: z.iso.datetime().nullable().optional(),
}).superRefine((row, ctx) => {
  if (Math.abs(row.reCapRateWeight + row.reCompWeight + row.reBookWeight - 1) > 1e-6)
    ctx.addIssue({ code: 'custom', path: ['reCapRateWeight'], message: 'Valuation weights must sum to 1' });
});

const collections = {
  properties: z.array(propertySchema), rentalFees: z.array(rentalFeeSchema), assets: z.array(assetSchema),
  transactions: z.array(transactionSchema), insurancePolicies: z.array(insuranceSchema),
  taxDeductions: z.array(taxDeductionSchema), milestones: z.array(milestoneSchema), holdings: z.array(holdingSchema),
};

/** Whitelisted raw inputs only: local PINs, paths, cache records and unknown fields are discarded. */
export const workspaceSchema = z.object({ ...collections, userSettings: userSettingsSchema }).superRefine((data, ctx) => {
  let records = 0;
  for (const key of Object.keys(collections) as Array<keyof typeof collections>) {
    const seen = new Set<string>();
    data[key].forEach((row, index) => {
      if (seen.has(row.id)) ctx.addIssue({ code: 'custom', path: [key, index, 'id'], message: 'Duplicate record id' });
      seen.add(row.id);
    });
    records += data[key].length;
  }
  if (records > MAX_WORKSPACE_RECORDS) ctx.addIssue({ code: 'custom', message: 'Workspace exceeds 10,000 records' });
  const units = new Map<string, string>();
  data.properties.forEach((row, index) => {
    for (const unit of new Set([row.unitNumber, row.roomNumber].filter(Boolean) as string[])) {
      if (units.has(unit)) ctx.addIssue({ code: 'custom', path: ['properties', index, 'unitNumber'], message: 'Duplicate unit or room number' });
      units.set(unit, row.id);
    }
  });
  const fees = new Set<string>();
  data.rentalFees.forEach((row, index) => {
    const key = `${row.unitNumber}\u0000${row.period}`;
    if (fees.has(key)) ctx.addIssue({ code: 'custom', path: ['rentalFees', index], message: 'Duplicate rental unit and period' });
    fees.add(key);
  });
  if (new TextEncoder().encode(JSON.stringify(data)).byteLength > MAX_WORKSPACE_BYTES)
    ctx.addIssue({ code: 'custom', message: 'Workspace exceeds 1 MiB' });
});

export type WorkspaceData = z.infer<typeof workspaceSchema>;
export function validateWorkspace(input: unknown): WorkspaceData { return workspaceSchema.parse(input); }
export function createEmptyWorkspace(): WorkspaceData {
  return validateWorkspace({ properties: [], rentalFees: [], assets: [], transactions: [], insurancePolicies: [], taxDeductions: [], milestones: [], holdings: [], userSettings: {} });
}

export function exportJsonBackup(input: unknown): string {
  return JSON.stringify({ format: 'finance-command-center', schemaVersion: WORKSPACE_SCHEMA_VERSION, exportedAt: new Date().toISOString(), data: validateWorkspace(input) });
}

export function restoreJsonBackup(source: string): WorkspaceData {
  if (new TextEncoder().encode(source).byteLength > MAX_WORKSPACE_BYTES * 2) throw new Error('Backup exceeds 2 MiB');
  const envelope = z.object({ format: z.literal('finance-command-center'), schemaVersion: z.literal(WORKSPACE_SCHEMA_VERSION), data: z.unknown() }).parse(JSON.parse(source));
  return validateWorkspace(envelope.data);
}
