// ─────────────────────────────────────────────────────────────
// finance.ts — Core TypeScript interfaces for personal finance
// ─────────────────────────────────────────────────────────────
// Covers every data domain: assets, real-estate, transactions,
// insurance, tax deductions, milestones, and the unified
// dashboard summary. All monetary values are in THB (฿).
// ─────────────────────────────────────────────────────────────

/* ───── Asset Categories ───── */
export type AssetCategory =
  | 'Real Estate'
  | 'Retirement'
  | 'Gold'
  | 'Cash'
  | 'Cooperative'
  | 'Investment'
  | 'Other';

export type AssetType = 'Asset' | 'Liability';

/**
 * Represents a single asset or liability entry.
 * Assets have positive `currentValue`; liabilities are tracked
 * separately with `type: 'Liability'`.
 */
export interface Asset {
  /** Unique identifier (stable reference id from Reference_Data_Master.xlsx) */
  id: string;
  /** Display name — English primary, Thai in parentheses */
  name: string;
  /** Broad classification bucket */
  category: AssetCategory;
  /** Whether this contributes positively or negatively to net worth */
  type: AssetType;
  /** Current market / book value in THB */
  currentValue: number;
  /** Original purchase or opening value in THB */
  purchaseValue: number;
  /** Annualised growth rate as a decimal (e.g. 0.0725 = 7.25%) */
  growthRate: number;
  /** Interest rate % p.a. — loan rate for liabilities, deposit/return yield for assets */
  interestRate?: number;
  /** ISO-8601 date string of most recent valuation */
  lastUpdated: string;
  /** Free-form notes or reference remarks */
  notes?: string;
}

/* ───── Property Status ───── */
export type PropertyStatus = 'Rented' | 'Vacant' | 'Owner-Occupied';

export interface RentalFeeRecord {
  /** Unique identifier */
  id: string;
  /** Period string e.g. "2026-06" */
  period: string;
  /** Unit number (e.g. "901" | "902" | "903") */
  unitNumber: string;
  /** Property display name */
  propertyName: string;
  /** Monthly rental fee collected in THB */
  amount: number;
  /** Status: Paid, Vacant, Partial, or Pending (awaiting confirmation) */
  status: 'Paid' | 'Vacant' | 'Partial' | 'Pending';
  /** Free-form notes e.g. from Invoice.xlsx */
  notes?: string;
}

/**
 * A single real-estate unit — tailored for Thai condo investment
 * tracking with mortgage, rental, and equity breakdown.
 */
export interface Property {
  /** Unique identifier */
  id: string;
  /** Project / building name (e.g. "The Example Condo") */
  name: string;
  /** Title-deed / unit code (e.g. "9001") */
  unitNumber: string;
  /** Physical room number (e.g. "901") — the key used by rental fee records */
  roomNumber?: string | null;
  /** Current occupancy status */
  status: PropertyStatus;
  /** Original purchase price in THB */
  purchasePrice: number;
  /** Current estimated market value in THB */
  marketValue: number;
  /** Outstanding mortgage balance in THB */
  outstandingLoan: number;
  /** Gross monthly rental income in THB */
  monthlyRent: number;
  /** Monthly mortgage payment in THB */
  monthlyMortgage: number;
  /** Net monthly cash-flow after mortgage (rent − mortgage) */
  netCashFlow: number;
  /** Current tenant name (null if vacant / owner-occupied) */
  tenantName?: string | null;
  /** Lease expiry date as ISO-8601 string */
  leaseExpiry?: string | null;
  /** Equity percentage: (marketValue − outstandingLoan) / marketValue */
  equityPercent: number;
  /** Attached historical rental fee records from Reference_Data_Master.xlsx */
  rentalHistory?: RentalFeeRecord[];
  /** Total all-time rental fees collected in THB */
  totalCollectedRent?: number;
  /** Most recent actual monthly rental fee collected in THB */
  latestRentalFee?: number;
  /** Historical occupancy rate percentage based on tracked periods */
  occupancyRate?: number;
}

/* ───── Transaction Categories ───── */
export type TransactionType = 'Income' | 'Expense' | 'Investment' | 'Transfer';

export type TransactionCategory =
  | 'Salary'
  | 'Side Income'
  | 'Rental'
  | 'Living'
  | 'Mortgage'
  | 'DCA'
  | 'Insurance'
  | 'Tax';

/**
 * A single financial transaction — income, expense, investment,
 * or inter-account transfer.
 */
export interface Transaction {
  /** Unique identifier */
  id: string;
  /** Human-readable description */
  description: string;
  /** Transaction date as ISO-8601 string */
  date: string;
  /** High-level classification */
  type: TransactionType;
  /** Granular spending / earning bucket */
  category: TransactionCategory;
  /** Amount in THB (positive = inflow, negative = outflow) */
  amount: number;
  /** Source or destination account name */
  account: string;
  /** Whether this recurs monthly */
  recurring: boolean;
  /** Free-form notes */
  notes?: string;
  /**
   * How the engine treated this row when building the monthly schedule:
   *  'current'     — dated in the reference month, counted
   *  'carried'     — recurring row from an earlier month with no newer counterpart, counted
   *  'superseded'  — rent/mortgage row replaced by the Properties sheet, NOT counted
   *  'ignored'     — dated outside the reference month and not recurring, NOT counted
   *  'derived'     — synthetic rent/mortgage row generated from the Properties sheet, counted
   */
  scheduleRole?: 'current' | 'carried' | 'superseded' | 'ignored' | 'derived';
  /** For 'superseded' rows: the Properties-sheet amount that replaced this row */
  supersededBy?: number;
}

/* ───── Insurance ───── */
export type InsuranceType =
  | 'Life'
  | 'Health'
  | 'Property'
  | 'Motor'
  | 'Critical Illness';

export type InsuranceStatus = 'Active' | 'Lapsed' | 'Paid-Up' | 'Surrendered';

/**
 * An insurance policy — life, health, property, or motor.
 * Tracks premium, coverage, tax-deductibility, and maturity.
 */
export interface InsurancePolicy {
  /** Unique identifier */
  id: string;
  /** Policy name or plan name */
  policyName: string;
  /** Insurance company / provider */
  provider: string;
  /** Type of insurance product */
  type: InsuranceType;
  /** Total sum insured / coverage amount in THB */
  coverage: number;
  /** Annual premium payment in THB */
  annualPremium: number;
  /** Current policy status */
  status: InsuranceStatus;
  /** Named beneficiary */
  beneficiary: string;
  /** Policy inception date as ISO-8601 string */
  startDate: string;
  /** Maturity or expiry date as ISO-8601 string */
  maturityDate: string;
  /** Whether premium qualifies for Thai personal income tax deduction */
  taxDeductible: boolean;
}

/* ───── Tax Deductions ───── */

/**
 * A single tax deduction item for a given fiscal year.
 * Maps directly to Thai Revenue Department (กรมสรรพากร) categories.
 */
export interface TaxDeduction {
  /** Unique identifier */
  id: string;
  /** Description of the deduction item */
  item: string;
  /** Thai Buddhist Era tax year (e.g. 2568) */
  taxYear: number;
  /** Revenue Department deduction category (e.g. "ประกันชีวิต") */
  category: string;
  /** Actual amount paid / contributed in THB */
  amount: number;
  /** Maximum deductible ceiling for this category in THB */
  maxDeductible: number;
  /** Whether this deduction has been claimed in the filing */
  claimed: boolean;
  /** Reference to supporting document (receipt, certificate) */
  documentRef?: string;
}

/* ───── Freedom Milestones ───── */
export type MilestoneStatus = 'Achieved' | 'In Progress' | 'Upcoming';

/**
 * A long-term net-worth milestone on the road to ฿100M
 * financial freedom.
 */
export interface Milestone {
  /** Unique identifier */
  id: string;
  /** Milestone display label (e.g. "฿10M — Double Digits") */
  milestone: string;
  /** Life / career phase name */
  phase: string;
  /** Target calendar year (CE) */
  targetYear: number;
  /** User's age at target year */
  targetAge: number;
  /** Net worth target in THB */
  targetNetWorth: number;
  /** Current progress status */
  status: MilestoneStatus;
  /** Key actions or strategies for this phase */
  keyActions: string[];
}
