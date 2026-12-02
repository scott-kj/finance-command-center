// ─────────────────────────────────────────────────────────────
// record-schemas.ts — Server-side validation for manual record
// edits (/api/setup/records). Each table has a create schema and a
// patch schema (all fields optional, unknown keys stripped) so the
// API can never mass-assign arbitrary columns.
// ─────────────────────────────────────────────────────────────

import { z } from 'zod';

const money = z.coerce.number().finite();
const nonNeg = money.min(0);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
const period = z.string().regex(/^\d{4}-\d{2}$/, 'Expected YYYY-MM');
const id = z.string().trim().min(1).max(120);
const text = z.string().trim().max(500);

/** Zod 4 applies nested defaults even in partial objects; PATCH must only change supplied keys. */
function patchSchema(schema: z.ZodObject) {
  const partial = schema.partial();
  return z.record(z.string(), z.unknown()).transform((input, ctx) => {
    const parsed = partial.safeParse(input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
      return z.NEVER;
    }
    return Object.fromEntries(Object.entries(parsed.data).filter(([key]) => Object.prototype.hasOwnProperty.call(input, key)));
  });
}

const PropertyCreate = z.object({
  id: id.optional(),
  name: text.min(1),
  unitNumber: text.min(1),
  roomNumber: text.optional().nullable(),
  status: z.enum(['Rented', 'Vacant', 'Owner-Occupied']).default('Rented'),
  purchasePrice: nonNeg.default(0),
  marketValue: nonNeg,
  outstandingLoan: nonNeg.default(0),
  monthlyRent: nonNeg.default(0),
  monthlyMortgage: nonNeg.default(0),
  tenantName: text.optional().nullable(),
  leaseExpiry: isoDate.optional().nullable(),
});
const PropertyPatch = patchSchema(PropertyCreate.omit({ id: true }));

const RentalFeeCreate = z.object({
  id: id.optional(),
  unitNumber: text.min(1),
  period,
  amount: nonNeg,
  rentAmount: nonNeg.optional().nullable(),
  utilitiesAmount: nonNeg.optional().nullable(),
  status: z.enum(['Paid', 'Vacant', 'Partial', 'Pending']).default('Paid'),
  tenantName: text.optional().nullable(),
  paymentDate: isoDate.optional().nullable(),
  notes: text.optional().nullable(),
});
const RentalFeePatch = patchSchema(RentalFeeCreate.omit({ id: true }));

const AssetCreate = z.object({
  id: id.optional(),
  name: text.min(1),
  category: text.min(1),
  type: z.enum(['Asset', 'Liability']).default('Asset'),
  // Liabilities are stored as magnitudes — a negative input is normalised, not rejected.
  currentValue: money.transform((v) => Math.abs(v)),
  purchaseValue: money.transform((v) => Math.abs(v)).optional(),
  // Stored as entered: 5 (percent) or 0.05 (decimal) — normalize.toGrowthDecimal() reads both.
  growthRate: z.coerce.number().finite().min(-100).max(100).default(0),
  interestRate: z.coerce.number().finite().min(0).max(100).default(0),
  notes: text.optional().nullable(),
});
const AssetPatch = patchSchema(AssetCreate.omit({ id: true }));

const TransactionCreate = z.object({
  id: id.optional(),
  description: text.min(1),
  date: isoDate,
  type: z.enum(['Income', 'Expense', 'Investment', 'Transfer']),
  category: text.min(1),
  amount: money,
  account: text.optional().nullable(),
  recurring: z.coerce.boolean().default(false),
  notes: text.optional().nullable(),
});
const TransactionPatch = patchSchema(TransactionCreate.omit({ id: true }));

const InsuranceCreate = z.object({
  id: id.optional(),
  policyName: text.min(1),
  provider: text.min(1),
  type: z.enum(['Life', 'Health', 'Property', 'Motor', 'Critical Illness']),
  coverage: nonNeg,
  annualPremium: nonNeg,
  status: z.enum(['Active', 'Lapsed', 'Paid-Up', 'Surrendered']).default('Active'),
  beneficiary: text.default('Self'),
  startDate: isoDate,
  maturityDate: isoDate,
  taxDeductible: z.coerce.boolean().default(false),
});
const InsurancePatch = patchSchema(InsuranceCreate.omit({ id: true }));

const TaxDeductionCreate = z.object({
  id: id.optional(),
  item: text.min(1),
  taxYear: z.coerce.number().int().min(2000).max(3000),
  category: text.min(1),
  amount: nonNeg,
  maxDeductible: nonNeg,
  claimed: z.coerce.boolean().default(false),
  documentRef: text.optional().nullable(),
});
const TaxDeductionPatch = patchSchema(TaxDeductionCreate.omit({ id: true }));

const MilestoneCreate = z.object({
  id: id.optional(),
  milestone: text.min(1),
  phase: text.default(''),
  targetYear: z.coerce.number().int().min(2000).max(2200),
  targetAge: z.coerce.number().int().min(0).max(120),
  targetNetWorth: nonNeg,
  status: z.enum(['Achieved', 'In Progress', 'Upcoming']).default('Upcoming'),
  keyActions: z.union([z.string(), z.array(z.string())]).optional().nullable().transform((v) => (Array.isArray(v) ? JSON.stringify(v) : v ?? null)),
});
const MilestonePatch = patchSchema(MilestoneCreate.omit({ id: true }));

const INVESTMENT_SECTIONS = ['Fund', 'Stock', 'Cash'] as const;
const INVESTMENT_CURRENCIES = ['THB', 'USD'] as const;

const InvestmentBase = z.object({
  id: id.optional(),
  section: z.enum(INVESTMENT_SECTIONS).default('Fund'),
  symbol: text.min(1),
  name: text.optional().nullable(),
  currency: z.enum(INVESTMENT_CURRENCIES).default('THB'),
  units: nonNeg.default(0),
  avgCostCcy: nonNeg.default(0),
  priceCcy: nonNeg.default(0),
  exchangeRateThb: z.coerce.number().finite().positive().default(1),
  accountNo: text.optional().nullable(),
  industry: text.optional().nullable(),
  asOf: isoDate.optional().nullable(),
  notes: text.optional().nullable(),
});
const InvestmentCreate = InvestmentBase.superRefine((v, ctx) => {
  if (v.currency === 'THB' && v.exchangeRateThb !== 1) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['exchangeRateThb'], message: 'THB holdings must use exchange rate 1' });
});
// Cash wallets (units = balance, cost = price = 1) are normalised in the API so PATCH can stay partial.
const InvestmentPatch = patchSchema(InvestmentBase.omit({ id: true }));

export const UserSettingsPatch = z.object({
  name: text.min(1).optional(),
  currentAge: z.coerce.number().int().min(0).max(120).optional(),
  targetRetirementAge: z.coerce.number().int().min(0).max(120).optional(),
  lifeExpectancy: z.coerce.number().int().min(0).max(130).optional(),
  targetNetWorth: nonNeg.optional(),
  targetMonthlyPassiveIncome: nonNeg.optional(),
  assumedInflationRate: z.coerce.number().min(-0.2).max(0.5).optional(),
  assumedMarketReturn: z.coerce.number().min(-0.5).max(1).optional(),
  assumedMarketVolatility: z.coerce.number().min(0).max(2).optional(),
  reCapRateWeight: z.coerce.number().min(0).max(1).optional(),
  reCompWeight: z.coerce.number().min(0).max(1).optional(),
  reBookWeight: z.coerce.number().min(0).max(1).optional(),
}).strict();

export const TABLES = ['properties', 'rentalFees', 'assets', 'transactions', 'insurancePolicies', 'taxDeductions', 'milestones', 'investments'] as const;
export type TableName = (typeof TABLES)[number];

export const CREATE_SCHEMAS: Record<TableName, z.ZodType> = {
  properties: PropertyCreate,
  rentalFees: RentalFeeCreate,
  assets: AssetCreate,
  transactions: TransactionCreate,
  insurancePolicies: InsuranceCreate,
  taxDeductions: TaxDeductionCreate,
  milestones: MilestoneCreate,
  investments: InvestmentCreate,
};
export const PATCH_SCHEMAS: Record<TableName, z.ZodType> = {
  properties: PropertyPatch,
  rentalFees: RentalFeePatch,
  assets: AssetPatch,
  transactions: TransactionPatch,
  insurancePolicies: InsurancePatch,
  taxDeductions: TaxDeductionPatch,
  milestones: MilestonePatch,
  investments: InvestmentPatch,
};

/** Accept `rentalFees`, `rental_fees`, `rental-fees` … and return the canonical TableName, or null when unknown. */
export function normalizeTableName(raw: unknown): TableName | null {
  const t = String(raw ?? '');
  if (t === 'invoiceFees') return 'rentalFees';
  if (t === 'investmentHoldings' || t === 'investmentPortfolio') return 'investments';
  return (TABLES as readonly string[]).includes(t) ? (t as TableName) : null;
}
