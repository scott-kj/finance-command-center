// ─────────────────────────────────────────────────────────────
// grid-utils.ts — Pure helpers for the record grid
// ─────────────────────────────────────────────────────────────
// Display formatting, input ⇄ API coercion and the sort / filter
// comparators. No React, no state.
// ─────────────────────────────────────────────────────────────

import { formatTHB, formatPct } from '@/components/ui/formatters';
import { toRateDecimal } from '@/domain/normalize';
import type { TableName } from '@/domain/record-schemas';
import { NUMERIC, type FieldDef, type Row } from './table-defs';

export function isBool(v: unknown) {
  return v === true || v === 1 || v === 'Yes' || v === 'true';
}

export function displayValue(f: FieldDef, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  switch (f.kind) {
    case 'money': return formatTHB(Number(v));
    case 'percent': return formatPct(toRateDecimal(v), 2);
    case 'number': return f.decimals !== undefined ? Number(v).toLocaleString('en-US', { maximumFractionDigits: f.decimals }) : String(v);
    case 'bool': return isBool(v) ? 'Yes' : 'No';
    default: return String(v);
  }
}

/** Value as it appears in an input: rates always shown as a percent number (5.45), whatever the stored scale. */
export function toEditable(f: FieldDef, v: unknown): unknown {
  if (f.kind === 'bool') return isBool(v);
  if (f.kind === 'percent') return v === null || v === undefined || v === '' ? undefined : Number((toRateDecimal(v) * 100).toFixed(4));
  return v ?? (NUMERIC.includes(f.kind) ? undefined : null);
}

/** Coerce an input string to the value sent to the API. */
export function coerce(f: FieldDef, raw: string | boolean): unknown {
  if (f.kind === 'bool') return typeof raw === 'boolean' ? raw : raw === 'true';
  const s = String(raw);
  if (NUMERIC.includes(f.kind)) return s.trim() === '' ? undefined : Number(s);
  if (f.key === 'keyActions') return s.split('\n').map((x) => x.trim()).filter(Boolean);
  return s.trim() === '' ? (f.required ? '' : null) : s;
}

/* ───── Sort / search / filter (display only — edit/delete/add look rows up by id) ───── */

export type SortDir = 'asc' | 'desc';
export interface SortState { key: string; dir: SortDir }

export const isEmptyValue = (v: unknown) => v === null || v === undefined || v === '';

/** Compare two raw cell values for a field: numbers numerically, dates/periods by string, bools, else locale-aware. Nulls last. */
export function compareValues(f: FieldDef, a: unknown, b: unknown): number {
  const ea = isEmptyValue(a), eb = isEmptyValue(b);
  if (ea && eb) return 0;
  if (ea) return 1;
  if (eb) return -1;
  if (NUMERIC.includes(f.kind)) {
    const na = Number(a), nb = Number(b);
    if (Number.isNaN(na) && Number.isNaN(nb)) return 0;
    if (Number.isNaN(na)) return 1;
    if (Number.isNaN(nb)) return -1;
    return na - nb;
  }
  if (f.kind === 'bool') return Number(isBool(a)) - Number(isBool(b));
  if (f.kind === 'date' || f.kind === 'period') return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
  return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true });
}

/** Extra per-table filters that are not derived from a select/unit/bool field. */
export function extraFilterDef(table: TableName): { key: string; label: string; derive: (row: Row) => string; newestFirst: boolean } | null {
  if (table === 'transactions') return { key: '__month', label: 'Month', derive: (r) => String(r.date ?? '').slice(0, 7), newestFirst: true };
  if (table === 'rentalFees') return { key: '__year', label: 'Year', derive: (r) => String(r.period ?? '').slice(0, 4), newestFirst: true };
  return null;
}
