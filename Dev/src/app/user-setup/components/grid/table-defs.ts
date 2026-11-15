// ─────────────────────────────────────────────────────────────
// table-defs.ts — Field definitions for the record grid
// ─────────────────────────────────────────────────────────────
// Mirrors the CREATE schemas in domain/record-schemas.ts: one entry
// per editable table, listing every field, its input kind and
// whether it is shown as a grid column.
// ─────────────────────────────────────────────────────────────

import type { TableName } from '@/domain/record-schemas';

export type FieldKind = 'text' | 'number' | 'money' | 'percent' | 'date' | 'period' | 'select' | 'bool' | 'unit';

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  options?: readonly string[];
  /** Options that depend on another field's current value (assets category by type) */
  optionsFor?: (row: Row) => readonly string[];
  /** Shown as a column in the grid */
  grid?: boolean;
  placeholder?: string;
  /** Derived on the server (e.g. market value) — displayed, never edited */
  computed?: boolean;
  /** Hide the input when this returns false (e.g. cost/price for cash wallets) */
  showFor?: (row: Row) => boolean;
  /** Number formatting for kind 'number' */
  decimals?: number;
}

export type Row = Record<string, unknown>;

const ASSET_CATEGORIES = ['Real Estate', 'Cash', 'Investment', 'Retirement', 'Gold', 'Cooperative', 'Other'] as const;
const LIABILITY_CATEGORIES = ['Real Estate', 'Short-Term Debt', 'Vehicle', 'Other'] as const;

export const TABLE_DEFS: Record<TableName, { label: string; fields: FieldDef[] }> = {
  properties: {
    label: 'Properties',
    fields: [
      { key: 'name', label: 'Name', kind: 'text', required: true, grid: true },
      { key: 'unitNumber', label: 'Unit (title-deed) number', kind: 'text', required: true, grid: true },
      { key: 'roomNumber', label: 'Room number', kind: 'text', grid: true },
      { key: 'status', label: 'Status', kind: 'select', required: true, options: ['Rented', 'Vacant', 'Owner-Occupied'], grid: true },
      { key: 'purchasePrice', label: 'Purchase price (฿)', kind: 'money', required: true },
      { key: 'marketValue', label: 'Market value (฿)', kind: 'money', required: true, grid: true },
      { key: 'outstandingLoan', label: 'Outstanding loan (฿)', kind: 'money', required: true, grid: true },
      { key: 'monthlyRent', label: 'Monthly rent (฿)', kind: 'money', required: true, grid: true },
      { key: 'monthlyMortgage', label: 'Monthly mortgage (฿)', kind: 'money', required: true, grid: true },
      { key: 'tenantName', label: 'Tenant', kind: 'text' },
      { key: 'leaseExpiry', label: 'Lease expiry', kind: 'date' },
    ],
  },
  rentalFees: {
    label: 'Rental collections',
    fields: [
      { key: 'unitNumber', label: 'Unit / room', kind: 'unit', required: true, grid: true },
      { key: 'period', label: 'Period', kind: 'period', required: true, grid: true, placeholder: 'YYYY-MM' },
      { key: 'amount', label: 'Amount collected (฿)', kind: 'money', required: true, grid: true },
      { key: 'status', label: 'Status', kind: 'select', required: true, options: ['Paid', 'Pending', 'Partial', 'Vacant'], grid: true },
      { key: 'tenantName', label: 'Tenant', kind: 'text', grid: true },
      { key: 'paymentDate', label: 'Payment date', kind: 'date', grid: true },
      { key: 'notes', label: 'Notes', kind: 'text' },
    ],
  },
  assets: {
    label: 'Assets & liabilities',
    fields: [
      { key: 'name', label: 'Name', kind: 'text', required: true, grid: true },
      { key: 'type', label: 'Type', kind: 'select', required: true, options: ['Asset', 'Liability'], grid: true },
      { key: 'category', label: 'Category', kind: 'select', required: true, optionsFor: (r) => (r.type === 'Liability' ? LIABILITY_CATEGORIES : ASSET_CATEGORIES), grid: true },
      { key: 'currentValue', label: 'Current value (฿)', kind: 'money', required: true, grid: true },
      { key: 'purchaseValue', label: 'Purchase value (฿)', kind: 'money', grid: true },
      { key: 'interestRate', label: 'Interest rate (% p.a.)', kind: 'percent', grid: true },
      { key: 'growthRate', label: 'Growth rate (% p.a.)', kind: 'percent', grid: true },
      { key: 'notes', label: 'Notes', kind: 'text' },
    ],
  },
  transactions: {
    label: 'Monthly ledger',
    fields: [
      { key: 'description', label: 'Description', kind: 'text', required: true, grid: true },
      { key: 'date', label: 'Date', kind: 'date', required: true, grid: true },
      { key: 'type', label: 'Type', kind: 'select', required: true, options: ['Income', 'Expense', 'Investment', 'Transfer'], grid: true },
      { key: 'category', label: 'Category', kind: 'text', required: true, grid: true, placeholder: 'Salary / Living / Insurance …' },
      { key: 'amount', label: 'Amount (฿)', kind: 'money', required: true, grid: true },
      { key: 'account', label: 'Account', kind: 'text', grid: true },
      { key: 'recurring', label: 'Recurring', kind: 'bool', grid: true },
      { key: 'notes', label: 'Notes', kind: 'text' },
    ],
  },
  insurancePolicies: {
    label: 'Insurance policies',
    fields: [
      { key: 'policyName', label: 'Policy name', kind: 'text', required: true, grid: true },
      { key: 'provider', label: 'Provider', kind: 'text', required: true, grid: true },
      { key: 'type', label: 'Type', kind: 'select', required: true, options: ['Life', 'Health', 'Property', 'Motor', 'Critical Illness'], grid: true },
      { key: 'coverage', label: 'Coverage (฿)', kind: 'money', required: true, grid: true },
      { key: 'annualPremium', label: 'Annual premium (฿)', kind: 'money', required: true, grid: true },
      { key: 'status', label: 'Status', kind: 'select', required: true, options: ['Active', 'Lapsed', 'Paid-Up', 'Surrendered'], grid: true },
      { key: 'beneficiary', label: 'Beneficiary', kind: 'text', required: true },
      { key: 'startDate', label: 'Start date', kind: 'date', required: true },
      { key: 'maturityDate', label: 'Maturity date', kind: 'date', required: true, grid: true },
      { key: 'taxDeductible', label: 'Tax deductible', kind: 'bool', grid: true },
    ],
  },
  taxDeductions: {
    label: 'Tax deductions',
    fields: [
      { key: 'item', label: 'Item', kind: 'text', required: true, grid: true },
      { key: 'taxYear', label: 'Tax year', kind: 'number', required: true, grid: true },
      { key: 'category', label: 'Category', kind: 'text', required: true, grid: true },
      { key: 'amount', label: 'Amount (฿)', kind: 'money', required: true, grid: true },
      { key: 'maxDeductible', label: 'Maximum deductible (฿)', kind: 'money', required: true, grid: true },
      { key: 'claimed', label: 'Claimed', kind: 'bool', grid: true },
      { key: 'documentRef', label: 'Document reference', kind: 'text' },
    ],
  },
  milestones: {
    label: 'Milestones',
    fields: [
      { key: 'milestone', label: 'Milestone', kind: 'text', required: true, grid: true },
      { key: 'phase', label: 'Phase', kind: 'text', grid: true },
      { key: 'targetYear', label: 'Target year', kind: 'number', required: true, grid: true },
      { key: 'targetAge', label: 'Target age', kind: 'number', required: true, grid: true },
      { key: 'targetNetWorth', label: 'Target net worth (฿)', kind: 'money', required: true, grid: true },
      { key: 'status', label: 'Status', kind: 'select', required: true, options: ['Upcoming', 'In Progress', 'Achieved'], grid: true },
      { key: 'keyActions', label: 'Key actions (one per line)', kind: 'text' },
    ],
  },
  investments: {
    label: 'Investment portfolio',
    fields: [
      { key: 'section', label: 'Section', kind: 'select', required: true, options: ['Fund', 'Stock', 'Cash'], grid: true },
      { key: 'symbol', label: 'Symbol / wallet', kind: 'text', required: true, grid: true, placeholder: 'K-ASIAX · CLBT · Wallet (THB)' },
      { key: 'industry', label: 'Industry / sector', kind: 'text', grid: true, placeholder: 'Technology · Semiconductors · Broad market …' },
      { key: 'name', label: 'Name', kind: 'text' },
      { key: 'currency', label: 'Currency', kind: 'select', required: true, options: ['THB', 'USD'], grid: true },
      { key: 'units', label: 'Units / shares / balance', kind: 'number', required: true, grid: true, decimals: 4 },
      { key: 'avgCostCcy', label: 'Avg cost per unit (ccy)', kind: 'number', grid: true, decimals: 4, showFor: (r) => r.section !== 'Cash' },
      { key: 'priceCcy', label: 'NAV / market price (ccy)', kind: 'number', grid: true, decimals: 4, showFor: (r) => r.section !== 'Cash' },
      { key: 'exchangeRateThb', label: 'FX rate → THB', kind: 'number', required: true, grid: true, decimals: 4, showFor: (r) => r.currency === 'USD', placeholder: '32.8910' },
      { key: 'costAmountThb', label: 'Cost (฿)', kind: 'money', grid: true, computed: true },
      { key: 'marketValueThb', label: 'Market value (฿)', kind: 'money', grid: true, computed: true },
      { key: 'unrealizedPlThb', label: 'Unrealised P/L (฿)', kind: 'money', grid: true, computed: true },
      { key: 'unrealizedPlPct', label: 'P/L %', kind: 'percent', grid: true, computed: true },
      { key: 'accountNo', label: 'Account no.', kind: 'text', grid: true },
      { key: 'asOf', label: 'Priced as of', kind: 'date' },
      { key: 'notes', label: 'Notes', kind: 'text' },
    ],
  },
};

export const TABLE_ORDER: TableName[] = ['properties', 'rentalFees', 'assets', 'transactions', 'insurancePolicies', 'taxDeductions', 'milestones', 'investments'];
export const NUMERIC: FieldKind[] = ['number', 'money', 'percent'];
