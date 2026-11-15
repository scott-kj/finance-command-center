'use client';

import React from 'react';
import { Field } from '@/components/ui/primitives';
import { NUMERIC, type FieldDef, type Row } from './table-defs';
import { isBool, displayValue, coerce } from './grid-utils';

export interface UnitOption { value: string; label: string }

interface GridFieldProps {
  field: FieldDef;
  value: Row;
  setValue: (k: string, v: unknown) => void;
  idPrefix: string;
  unitOptions: UnitOption[];
  fieldErrors: Record<string, string[]>;
  disabled: boolean;
}

/** One input, used by both the add form and inline edit. */
export function GridField({ field: f, value, setValue, idPrefix, unitOptions, fieldErrors, disabled }: GridFieldProps) {
  const id = `${idPrefix}-${f.key}`;
  if (f.computed) {
    // Derived server-side; shown read-only so the row keeps its shape while editing.
    return (
      <div className="field">
        <span className="field-label">{f.label} <span className="text-muted">(calculated)</span></span>
        <div className="readonly-value" aria-label={`${f.label} (calculated)`}>{displayValue(f, value[f.key])}</div>
      </div>
    );
  }
  if (f.showFor && !f.showFor(value)) return null;
  const errs = fieldErrors[f.key];
  const common = { id, disabled, 'aria-invalid': errs ? true : undefined, 'aria-describedby': errs ? `${id}-err` : undefined } as const;
  const raw = value[f.key];
  let control: React.ReactNode;
  if (f.kind === 'bool') {
    control = (
      <input {...common} type="checkbox" checked={isBool(raw)} onChange={(e) => setValue(f.key, e.target.checked)} style={{ width: 20, height: 20 }} />
    );
  } else if (f.kind === 'select' || f.kind === 'unit') {
    const opts = f.kind === 'unit' ? unitOptions : (f.optionsFor ? f.optionsFor(value) : f.options ?? []).map((o) => ({ value: o, label: o }));
    control = (
      <select {...common} value={raw === undefined || raw === null ? '' : String(raw)} onChange={(e) => setValue(f.key, coerce(f, e.target.value))}>
        <option value="">{f.kind === 'unit' && opts.length === 0 ? 'No properties yet' : 'Select…'}</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  } else if (f.key === 'keyActions') {
    const text = Array.isArray(raw) ? raw.join('\n') : typeof raw === 'string' ? (() => { try { const p = JSON.parse(raw); return Array.isArray(p) ? p.join('\n') : raw; } catch { return raw; } })() : '';
    control = <textarea {...common} rows={3} value={text} onChange={(e) => setValue(f.key, e.target.value.split('\n'))} />;
  } else {
    const numeric = NUMERIC.includes(f.kind);
    control = (
      <input
        {...common}
        type={numeric ? 'number' : f.kind === 'date' ? 'date' : 'text'}
        inputMode={numeric ? 'decimal' : undefined}
        step={f.kind === 'number' && (f.key.includes('Year') || f.key.includes('Age')) ? 1 : 'any'}
        placeholder={f.placeholder ?? (f.kind === 'period' ? 'YYYY-MM' : undefined)}
        pattern={f.kind === 'period' ? '\\d{4}-\\d{2}' : undefined}
        value={raw === undefined || raw === null ? '' : String(raw)}
        onChange={(e) => setValue(f.key, coerce(f, e.target.value))}
      />
    );
  }
  return (
    <Field id={id} label={f.label} required={f.required} error={errs}>
      {control}
    </Field>
  );
}

interface ActionButtonProps {
  label: string;
  onClick: () => void;
  disabled: boolean;
  danger?: boolean;
  primary?: boolean;
  ariaLabel?: string;
}

/** Small grid action (Edit / Save / Delete …); primary > danger > ghost styling. */
export function ActionButton({ label, onClick, disabled, danger, primary, ariaLabel }: ActionButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`btn btn-sm ${primary ? 'btn-primary' : danger ? 'btn-danger' : 'btn-ghost'}`}
    >
      {label}
    </button>
  );
}
