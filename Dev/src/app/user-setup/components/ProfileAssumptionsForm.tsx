'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { formatPct } from '@/components/ui/formatters';
import { Notice, Field } from '@/components/ui/primitives';
import { apiFetch, jsonInit } from '@/lib/api';

/** Form values are kept as strings so an empty field stays empty until the user types (no defaults). */
type FormState = Record<FieldKey, string>;

type FieldKey =
  | 'name' | 'currentAge' | 'targetRetirementAge' | 'lifeExpectancy'
  | 'targetNetWorth' | 'targetMonthlyPassiveIncome'
  | 'assumedInflationRate' | 'assumedMarketReturn' | 'assumedMarketVolatility'
  | 'reCapRateWeight' | 'reCompWeight' | 'reBookWeight';

interface FieldDef {
  key: FieldKey;
  label: string;
  hint?: string;
  kind: 'text' | 'int' | 'money' | 'rate';
  step?: string;
}

const PROFILE_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Name', kind: 'text' },
  { key: 'currentAge', label: 'Current age', kind: 'int' },
  { key: 'targetRetirementAge', label: 'Target retirement age', kind: 'int' },
  { key: 'lifeExpectancy', label: 'Planning horizon (life expectancy)', kind: 'int' },
];
const TARGET_FIELDS: FieldDef[] = [
  { key: 'targetNetWorth', label: 'Target net worth (฿)', kind: 'money' },
  { key: 'targetMonthlyPassiveIncome', label: 'Target monthly passive income (฿/mo)', kind: 'money' },
];
const MACRO_FIELDS: FieldDef[] = [
  { key: 'assumedInflationRate', label: 'Assumed inflation (% p.a.)', kind: 'rate', step: '0.1' },
  { key: 'assumedMarketReturn', label: 'Expected market return (% p.a.)', kind: 'rate', step: '0.1' },
  { key: 'assumedMarketVolatility', label: 'Market volatility (% std-dev)', kind: 'rate', step: '0.1' },
];
const WEIGHT_FIELDS: FieldDef[] = [
  { key: 'reCapRateWeight', label: 'Cap-rate method weight', kind: 'rate', step: '1' },
  { key: 'reCompWeight', label: 'Comparable (market value) weight', kind: 'rate', step: '1' },
  { key: 'reBookWeight', label: 'Book (purchase price) weight', kind: 'rate', step: '1' },
];
const ALL_FIELDS = [...PROFILE_FIELDS, ...TARGET_FIELDS, ...MACRO_FIELDS, ...WEIGHT_FIELDS];

const EMPTY: FormState = Object.fromEntries(ALL_FIELDS.map((f) => [f.key, ''])) as FormState;

/** Decimal from API → percent string for the input; null/undefined → ''. */
function toInput(def: FieldDef, v: unknown): string {
  if (v === null || v === undefined || v === '') return '';
  if (def.kind === 'text') return String(v);
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  if (def.kind === 'rate') return String(Number((n * 100).toFixed(4)));
  return String(n);
}

/** Input string → API value (rates back to decimals). Empty → undefined (field omitted from PATCH). */
function toApi(def: FieldDef, s: string): string | number | undefined {
  if (s.trim() === '') return undefined;
  if (def.kind === 'text') return s.trim();
  const n = Number(s);
  if (!Number.isFinite(n)) return undefined;
  return def.kind === 'rate' ? n / 100 : n;
}


export default function ProfileAssumptionsForm({ disabled = false }: { disabled?: boolean }) {
  const { reload } = usePortfolio();
  const uid = useId();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [needsLogin, setNeedsLogin] = useState(false);

  useEffect(() => {
    const c = new AbortController();
    apiFetch<Record<string, unknown> | null>('/api/setup/profile', { signal: c.signal, cache: 'no-store' }, { fallback: () => 'Profile unavailable' })
      .then((r) => {
        if (c.signal.aborted) return;
        if (!r.ok) { setLoadError(r.error); return; }
        if (!r.data) { setLoadError('Profile unavailable'); return; }
        const next = { ...EMPTY };
        for (const f of ALL_FIELDS) next[f.key] = toInput(f, r.data[f.key]);
        setForm(next);
        setLoadError(null);
      })
      .finally(() => { if (!c.signal.aborted) setIsLoading(false); });
    return () => c.abort();
  }, []);

  const weightSum = useMemo(() => {
    if (WEIGHT_FIELDS.some((f) => form[f.key].trim() === '')) return null;
    const vals = WEIGHT_FIELDS.map((f) => Number(form[f.key]));
    if (vals.some((v) => !Number.isFinite(v))) return null;
    return vals.reduce((s, v) => s + v, 0) / 100;
  }, [form]);
  const weightsValid = weightSum === null || Math.abs(weightSum - 1) < 0.005;

  const setField = (key: FieldKey, val: string) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setFieldErrors((prev) => { if (!prev[key]) return prev; const { [key]: _drop, ...rest } = prev; return rest; });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    setMessage(null);
    setNeedsLogin(false);
    if (!weightsValid) {
      setMessage({ kind: 'error', text: `Valuation weights must sum to 100% (currently ${formatPct(weightSum, 0)}).` });
      return;
    }
    const payload: Record<string, string | number> = {};
    for (const f of ALL_FIELDS) {
      const v = toApi(f, form[f.key]);
      if (v !== undefined) payload[f.key] = v;
    }
    setIsSaving(true);
    try {
      const r = await apiFetch('/api/setup/profile', jsonInit('PATCH', payload), { fallback: 'Save failed' });
      if (!r.ok && r.locked) { setNeedsLogin(true); return; }
      if (r.ok) {
        setFieldErrors({});
        // Keep the User_Assumptions sheet in the master workbook in sync with the profile.
        const wm = await apiFetch('/api/setup/write-master', { method: 'POST' });
        const wmError = !wm.ok && !wm.network && typeof wm.raw?.error === 'string' ? wm.raw.error : null;
        const masterNote = wm.ok ? ' User_Assumptions sheet in Reference_Data_Master.xlsx updated.' : ` Saved to the website, but the workbook could not be updated${wmError !== null ? `: ${wmError}` : ''}.`;
        setMessage({ kind: masterNote.includes('could not') ? 'error' : 'ok', text: `Profile and assumptions saved; figures on every page recomputed.${masterNote}` });
        await reload();
      } else if (r.fieldErrors) {
        setFieldErrors(r.fieldErrors);
        setMessage({ kind: 'error', text: r.formErrors?.length ? r.formErrors.join(' ') : 'Some fields are invalid — see the highlighted inputs.' });
      } else {
        setMessage({ kind: 'error', text: r.error });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const renderField = (f: FieldDef) => {
    const id = `${uid}-${f.key}`;
    const errs = fieldErrors[f.key];
    const isNumeric = f.kind !== 'text';
    return (
      <Field key={f.key} id={id} label={f.label} error={errs}>
        <input
          id={id}
          type={isNumeric ? 'number' : 'text'}
          inputMode={isNumeric ? 'decimal' : undefined}
          step={f.step ?? (f.kind === 'int' ? '1' : 'any')}
          value={isLoading ? '' : form[f.key]}
          placeholder={isLoading ? '—' : undefined}
          disabled={disabled || isLoading}
          aria-invalid={errs ? true : undefined}
          aria-describedby={errs ? `${id}-err` : undefined}
          onChange={(e) => setField(f.key, e.target.value)}
        />
      </Field>
    );
  };

  const section = (title: string, sub: string | null, fields: FieldDef[], extra?: React.ReactNode) => (
    <fieldset className="form-section panel--sunken">
      <legend>{title}</legend>
      <p className="panel-subtitle" style={{ marginBottom: 16, clear: 'both' }}>{sub ?? ''}</p>
      <div className="form-grid">{fields.map(renderField)}</div>
      {extra}
    </fieldset>
  );

  return (
    <form onSubmit={handleSave} className="stack" aria-busy={isLoading || isSaving}>
      <div>
        <h2 className="panel-title">Profile & assumptions</h2>
        <p className="panel-subtitle" style={{ maxWidth: '64ch' }}>These values drive projections, the freedom target and the blended property valuation. Percentages are entered as whole numbers (3 = 3%).</p>
      </div>

      {loadError && (
        <Notice tone="negative" role="alert">Could not load the current profile: {loadError}</Notice>
      )}
      {needsLogin && (
        <Notice tone="warning" role="alert" actions={<Link href="/user-setup" className="btn btn-primary btn-sm">Unlock</Link>}>
          The app is locked. Reload and enter your PIN to save changes.
        </Notice>
      )}
      {message && (
        <Notice tone={message.kind === 'ok' ? 'positive' : 'negative'} role={message.kind === 'ok' ? 'status' : 'alert'}>
          {message.text}
        </Notice>
      )}

      {section('Profile', null, PROFILE_FIELDS)}
      {section('Targets', null, TARGET_FIELDS)}
      {section('Market assumptions', 'Used by projections and the retirement trajectory.', MACRO_FIELDS)}
      {section(
        'Property valuation weights',
        'Weights for the "Model value (blended)" analytic. Must sum to 100%.',
        WEIGHT_FIELDS,
        <p role="status" className="caption-mono" style={{ marginTop: 12, color: weightsValid ? undefined : 'var(--negative)' }}>
          Sum: {weightSum === null ? '—' : formatPct(weightSum, 0)} {weightsValid ? '' : '— must equal 100%'}
        </p>,
      )}

      <div className="form-actions">
        <button
          type="submit"
          className="btn btn-primary btn-lg"
          disabled={disabled || isSaving || isLoading || !weightsValid}
          style={{ cursor: isSaving ? 'wait' : undefined }}
        >
          {isSaving ? 'Saving…' : disabled ? 'Unlock to save' : 'Save assumptions'}
        </button>
      </div>
    </form>
  );
}
