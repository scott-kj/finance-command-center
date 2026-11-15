// ─────────────────────────────────────────────────────────────
// domain/normalize.ts — Raw rows → canonical domain model.
//
// This is the ONLY place that knows about the messy edges of the
// data source: category spelling variants, liabilities stored with
// negative sign, rental fees keyed by room number vs. title-deed
// unit number, legacy ids. Everything downstream (engine, API, UI)
// consumes the normalized shapes exported here.
// ─────────────────────────────────────────────────────────────

import type { Asset, Property, RentalFeeRecord, Transaction, InsurancePolicy, TaxDeduction, Milestone } from '@/domain/types';

/* ───── Canonical categories ───── */

export type CanonicalAssetCategory = 'Real Estate' | 'Cash' | 'Investment' | 'Retirement' | 'Gold' | 'Cooperative' | 'Other';
export type CanonicalLiabilityCategory = 'Real Estate' | 'Short-Term Debt' | 'Vehicle' | 'Other';

const ASSET_CATEGORY_ALIASES: Record<string, CanonicalAssetCategory> = {
  'real estate': 'Real Estate',
  'property': 'Real Estate',
  'cash': 'Cash',
  'cash & bank': 'Cash',
  'cash & savings': 'Cash',
  'liquid cash': 'Cash',
  'bank': 'Cash',
  'deposit': 'Cash',
  'investment': 'Investment',
  'investments': 'Investment',
  'stock': 'Investment',
  'stocks': 'Investment',
  'fund': 'Investment',
  'funds': 'Investment',
  'mutual fund': 'Investment',
  'etf': 'Investment',
  'crypto': 'Investment',
  'retirement': 'Retirement',
  'pension': 'Retirement',
  'gpf': 'Retirement',
  'gold': 'Gold',
  'cooperative': 'Cooperative',
  'coop': 'Cooperative',
  'other': 'Other',
  'vehicle': 'Other',
};

const LIABILITY_CATEGORY_ALIASES: Record<string, CanonicalLiabilityCategory> = {
  'real estate': 'Real Estate',
  'mortgage': 'Real Estate',
  'short-term debt': 'Short-Term Debt',
  'short term debt': 'Short-Term Debt',
  'credit card': 'Short-Term Debt',
  'vehicle': 'Vehicle',
  'auto': 'Vehicle',
  'car': 'Vehicle',
  'other': 'Other',
};

/** Map a free-text asset category from the workbook to one of the canonical buckets (unknown → Other). Exported for tests. @devonly */
export function canonicalAssetCategory(raw: string | null | undefined): CanonicalAssetCategory {
  const key = (raw ?? '').trim().toLowerCase();
  return ASSET_CATEGORY_ALIASES[key] ?? 'Other';
}

/** Map a free-text liability category to a canonical bucket (unknown → Other). */
function canonicalLiabilityCategory(raw: string | null | undefined): CanonicalLiabilityCategory {
  const key = (raw ?? '').trim().toLowerCase();
  return LIABILITY_CATEGORY_ALIASES[key] ?? 'Other';
}

/* ───── Numeric coercion ───── */

/** Coerce anything the workbook/DB might hand us into a finite number (default 0). */
export function toNumber(v: unknown, fallback = 0): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  if (typeof v === 'string') {
    const cleaned = v.replace(/[฿,\s]/g, '');
    if (cleaned === '') return fallback;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : fallback;
  }
  if (typeof v === 'boolean') return v ? 1 : 0;
  return fallback;
}

/** Interest rate normalised to a DECIMAL (0.0315). Accepts 3.15 (percent) or 0.0315 (decimal). */
export function toRateDecimal(v: unknown): number {
  const n = toNumber(v, 0);
  if (n <= 0) return 0;
  // Anything above 1 is unambiguously a percentage. Values in (0, 1] are treated as decimals.
  return n > 1 ? n / 100 : n;
}

/**
 * Growth rate normalised to a DECIMAL. Accepts 5 (percent) or 0.05 (decimal); negative values
 * keep their sign (-3 → -0.03). |n| > 1 is unambiguously a percentage. Exported for tests. @devonly
 */
export function toGrowthDecimal(v: unknown): number {
  const n = toNumber(v, 0);
  if (!Number.isFinite(n) || n === 0) return 0;
  return Math.abs(n) > 1 ? n / 100 : n;
}

/* ───── Normalized shapes ───── */

export interface NormalizedAsset extends Omit<Asset, 'category' | 'interestRate'> {
  /** Canonical bucket (assets) — liabilities carry their own canonical category in `liabilityCategory`. */
  category: CanonicalAssetCategory;
  liabilityCategory: CanonicalLiabilityCategory | null;
  /** Original category string from the source, kept for display/debug. */
  rawCategory: string;
  /** Interest rate as a decimal (0.0315). 0 when unknown. */
  interestRate: number;
  /**
   * Expected growth p.a. actually used by projections and yield figures (decimal):
   * `growthRate` when set, otherwise the asset's `interestRate` (deposit / GPF / cooperative yield).
   * Always 0 for liabilities.
   */
  effectiveGrowthRate: number;
  /** Where `effectiveGrowthRate` came from. */
  growthSource: 'growth_rate' | 'interest_rate' | 'none';
}

export interface NormalizedProperty extends Property {
  /** All keys under which rental-fee rows may reference this property. */
  joinKeys: string[];
}

export interface NormalizedRentalFee extends RentalFeeRecord {
  /** Resolved property id, or null when no property matched. */
  propertyId: string | null;
  /** Rent portion of `amount` when the invoice is itemised; null when only the total is known. */
  rentAmount: number | null;
  /** Pass-through utilities (electricity / water / internet) when itemised. */
  utilitiesAmount: number | null;
  paymentDate?: string | null;
  tenantName?: string | null;
}

/* ───── Row-level normalisers ───── */

type AnyRow = Record<string, unknown>;

/** Normalise an Assets_Liabilities row: magnitudes, canonical category, rate as a decimal. Accepts sheet or database column names. */
export function normalizeAsset(row: AnyRow): NormalizedAsset {
  const type = String(row.type ?? 'Asset') === 'Liability' ? 'Liability' : 'Asset';
  const rawCategory = String(row.category ?? 'Other');
  // Liabilities may be stored as negative numbers in the workbook; the domain model always uses magnitudes.
  const currentValue = Math.abs(toNumber(row.currentValue ?? row.current_value ?? row.value));
  const purchaseValue = Math.abs(toNumber(row.purchaseValue ?? row.purchase_value ?? row.cost_value ?? currentValue));
  const growthRate = toGrowthDecimal(row.growthRate ?? row.growth_rate);
  const interestRate = toRateDecimal(row.interestRate ?? row.interest_rate);
  const growthSource: NormalizedAsset['growthSource'] = type === 'Liability' ? 'none' : growthRate !== 0 ? 'growth_rate' : interestRate > 0 ? 'interest_rate' : 'none';
  return {
    id: String(row.id),
    name: String(row.name ?? '').replace(/\n\s*/g, ' ').trim(),
    category: type === 'Asset' ? canonicalAssetCategory(rawCategory) : canonicalAssetCategory(rawCategory),
    liabilityCategory: type === 'Liability' ? canonicalLiabilityCategory(rawCategory) : null,
    rawCategory,
    type,
    currentValue,
    purchaseValue,
    growthRate,
    interestRate,
    effectiveGrowthRate: growthSource === 'growth_rate' ? growthRate : growthSource === 'interest_rate' ? interestRate : 0,
    growthSource,
    lastUpdated: String(row.lastUpdated ?? row.last_updated ?? ''),
    notes: row.notes ? String(row.notes) : undefined,
  };
}

function idSuffix(id: string): string | null {
  const parts = id.split('-');
  const last = parts[parts.length - 1];
  return last && last !== id ? last : null;
}

/** Normalise a Properties row and compute its join keys (id suffix, unit, room), net cash flow and equity %. */
export function normalizeProperty(row: AnyRow): NormalizedProperty {
  const id = String(row.id);
  const unitNumber = String(row.unitNumber ?? row.unit_number ?? id);
  const roomNumberRaw = row.roomNumber ?? row.room_number;
  const roomNumber = roomNumberRaw !== undefined && roomNumberRaw !== null && String(roomNumberRaw) !== '' ? String(roomNumberRaw) : null;
  const marketValue = toNumber(row.marketValue ?? row.market_value);
  const outstandingLoan = toNumber(row.outstandingLoan ?? row.outstanding_loan);
  const monthlyRent = toNumber(row.monthlyRent ?? row.monthly_rent);
  const monthlyMortgage = toNumber(row.monthlyMortgage ?? row.monthly_mortgage);
  const statusRaw = String(row.status ?? 'Rented');
  const status = statusRaw === 'Vacant' || statusRaw === 'Owner-Occupied' ? statusRaw : 'Rented';

  const joinKeys = Array.from(new Set([id, roomNumber, unitNumber, idSuffix(id)].filter((k): k is string => !!k)));

  return {
    id,
    name: String(row.name ?? '').replace(/\n\s*/g, ' ').trim(),
    unitNumber,
    roomNumber,
    status,
    purchasePrice: toNumber(row.purchasePrice ?? row.purchase_price),
    marketValue,
    outstandingLoan,
    monthlyRent,
    monthlyMortgage,
    // Derived, never trusted from the source row.
    netCashFlow: monthlyRent - monthlyMortgage,
    equityPercent: marketValue > 0 ? (marketValue - outstandingLoan) / marketValue : 0,
    tenantName: row.tenantName ? String(row.tenantName) : row.tenant_name ? String(row.tenant_name) : null,
    leaseExpiry: row.leaseExpiry ? String(row.leaseExpiry) : row.lease_expiry ? String(row.lease_expiry) : null,
    joinKeys,
  };
}

/** Resolve which property a fee row belongs to: explicit property_id → room number → unit number → id suffix. */
export function resolveFeeProperty(
  fee: { propertyId?: string | null; unitNumber: string },
  properties: NormalizedProperty[],
): NormalizedProperty | null {
  if (fee.propertyId) {
    const byId = properties.find((p) => p.id === fee.propertyId);
    if (byId) return byId;
  }
  const key = String(fee.unitNumber ?? '').trim();
  if (!key) return null;
  return properties.find((p) => p.joinKeys.includes(key)) ?? null;
}

/** Normalise an Invoice_Fees row and resolve its property by room → unit → id suffix → property_id. */
export function normalizeRentalFee(row: AnyRow, properties: NormalizedProperty[]): NormalizedRentalFee {
  const unitNumber = String(row.unitNumber ?? row.unit_number ?? row.room_number ?? '');
  const statusRaw = String(row.status ?? 'Paid');
  const status: RentalFeeRecord['status'] =
    statusRaw === 'Vacant' || statusRaw === 'Partial' || statusRaw === 'Pending' ? statusRaw : 'Paid';
  const resolved = resolveFeeProperty({ propertyId: row.propertyId ? String(row.propertyId) : row.property_id ? String(row.property_id) : null, unitNumber }, properties);
  return {
    id: String(row.id),
    period: String(row.period ?? ''),
    unitNumber,
    propertyName: resolved?.name ?? String(row.propertyName ?? ''),
    propertyId: resolved?.id ?? null,
    amount: toNumber(row.amount),
    rentAmount: row.rentAmount ?? row.rent_amount ? toNumber(row.rentAmount ?? row.rent_amount) : null,
    utilitiesAmount: row.utilitiesAmount ?? row.utilities_amount ? toNumber(row.utilitiesAmount ?? row.utilities_amount) : null,
    status,
    notes: row.notes ? String(row.notes) : undefined,
    paymentDate: row.paymentDate ? String(row.paymentDate) : row.payment_date ? String(row.payment_date) : null,
    tenantName: row.tenantName ? String(row.tenantName) : row.tenant_name ? String(row.tenant_name) : null,
  };
}

/** Normalise a Transactions row (type, category, amount, recurring flag, ISO date). */
export function normalizeTransaction(row: AnyRow): Transaction {
  const typeRaw = String(row.type ?? 'Expense');
  const type: Transaction['type'] =
    typeRaw === 'Income' || typeRaw === 'Investment' || typeRaw === 'Transfer' ? typeRaw : 'Expense';
  return {
    id: String(row.id),
    description: String(row.description ?? ''),
    date: String(row.date ?? ''),
    type,
    category: String(row.category ?? 'General') as Transaction['category'],
    amount: toNumber(row.amount),
    account: row.account ? String(row.account) : '',
    recurring: row.recurring === true || row.recurring === 1 || row.recurring === 'Yes',
    notes: row.notes ? String(row.notes) : undefined,
  };
}

/** Normalise an Insurance_Policies row (numbers, flags, dates). */
export function normalizeInsurance(row: AnyRow): InsurancePolicy {
  return {
    id: String(row.id),
    policyName: String(row.policyName ?? row.policy_name ?? ''),
    provider: String(row.provider ?? ''),
    type: String(row.type ?? 'Life') as InsurancePolicy['type'],
    coverage: toNumber(row.coverage),
    annualPremium: toNumber(row.annualPremium ?? row.annual_premium),
    status: String(row.status ?? 'Active') as InsurancePolicy['status'],
    beneficiary: String(row.beneficiary ?? ''),
    startDate: String(row.startDate ?? row.start_date ?? ''),
    maturityDate: String(row.maturityDate ?? row.maturity_date ?? ''),
    taxDeductible: row.taxDeductible === true || row.taxDeductible === 1 || row.tax_deductible === true || row.tax_deductible === 'Yes',
  };
}

/** Normalise a Tax_Deductions row (BE tax year, amounts, claimed flag). */
export function normalizeTaxDeduction(row: AnyRow): TaxDeduction {
  const amount = toNumber(row.amount);
  return {
    id: String(row.id),
    item: String(row.item ?? ''),
    taxYear: Math.round(toNumber(row.taxYear ?? row.tax_year)),
    category: String(row.category ?? ''),
    amount,
    maxDeductible: toNumber(row.maxDeductible ?? row.max_deductible, amount),
    claimed: row.claimed === true || row.claimed === 1 || row.claimed === 'Yes',
    documentRef: row.documentRef ? String(row.documentRef) : row.document_ref ? String(row.document_ref) : undefined,
  };
}

/** Normalise a Milestones row (year, age, target, status, key actions). */
export function normalizeMilestone(row: AnyRow): Milestone {
  let keyActions: string[] = [];
  const ka = row.keyActions ?? row.key_actions;
  if (Array.isArray(ka)) keyActions = ka.map(String);
  else if (typeof ka === 'string' && ka.trim()) {
    try {
      const parsed = JSON.parse(ka);
      keyActions = Array.isArray(parsed) ? parsed.map(String) : [ka];
    } catch {
      keyActions = ka.split(/\n|;/).map((s) => s.trim()).filter(Boolean);
    }
  }
  const statusRaw = String(row.status ?? 'Upcoming');
  return {
    id: String(row.id),
    milestone: String(row.milestone ?? ''),
    phase: String(row.phase ?? ''),
    targetYear: Math.round(toNumber(row.targetYear ?? row.target_year)),
    targetAge: Math.round(toNumber(row.targetAge ?? row.target_age)),
    targetNetWorth: toNumber(row.targetNetWorth ?? row.target_net_worth),
    status: statusRaw === 'Achieved' || statusRaw === 'In Progress' ? statusRaw : 'Upcoming',
    keyActions,
  };
}

/* ───── Income-unit detection ───── */

/**
 * An Assets_Liabilities row represents one of the tracked income properties when its id suffix
 * or name references the property's room number, unit number or id.
 */
export function matchAssetToProperty(asset: { id: string; name: string }, properties: NormalizedProperty[]): NormalizedProperty | null {
  const suffix = idSuffix(asset.id);
  for (const p of properties) {
    if (suffix && p.joinKeys.includes(suffix)) return p;
  }
  // Fallback: name mention of a room/unit number (e.g. "Unit #9001 / 901")
  const name = asset.name;
  for (const p of properties) {
    for (const k of p.joinKeys) {
      if (k.length >= 3 && k !== p.id && new RegExp(`(^|[^0-9])${k}([^0-9]|$)`).test(name)) return p;
    }
  }
  return null;
}
