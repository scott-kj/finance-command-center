'use client';

import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatTHB, formatPct } from '@/components/ui/formatters';
import type { TableName } from '@/domain/record-schemas';
import { Badge, Notice, Empty } from '@/components/ui/primitives';
import { IconLock } from '@/components/ui/icons';
import { apiFetch, jsonInit, type ApiResult } from '@/lib/api';
import { TABLE_DEFS, TABLE_ORDER, NUMERIC, type Row } from './grid/table-defs';
import { isBool, displayValue, toEditable, isEmptyValue, compareValues, extraFilterDef, type SortState } from './grid/grid-utils';
import { GridField, ActionButton } from './grid/GridField';

const LOGIN_HREF = '/user-setup';

interface SyncStatus { file: string; path: string; folder: string; exists: boolean; fileModifiedAt: string | null; lastSyncedAt: string | null; holdings: number; pending: boolean }

interface DataGridEditorProps {
  onRecordUpdated?: () => void;
  disabled?: boolean;
  /** Open on this table (e.g. 'transactions') — used by deep links */
  initialTable?: string;
}

export default function DataGridEditor({ onRecordUpdated, disabled = false, initialTable }: DataGridEditorProps) {
  const uid = useId();
  const [activeTab, setActiveTab] = useState<TableName>(TABLE_ORDER.includes(initialTable as TableName) ? (initialTable as TableName) : 'properties');
  const [data, setData] = useState<Partial<Record<TableName, Row[]>>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Row>({});
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [needsLogin, setNeedsLogin] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [newRow, setNewRow] = useState<Row>({});
  const [isCommitting, setIsCommitting] = useState(false);
  const [dirtySinceCommit, setDirtySinceCommit] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [confirmImport, setConfirmImport] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [sort, setSort] = useState<SortState | null>(null);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});

  const fetchSyncStatus = useCallback(async () => {
    const r = await apiFetch<SyncStatus>('/api/setup/investments/sync', { cache: 'no-store' });
    if (r.ok) setSyncStatus(r.data); // status is advisory
  }, []);

  /** Workflow: Investment_Portfolio_Summary.xlsx → local.db → Reference_Data_Master.xlsx › Investment_Portfolio. */
  const syncFromSummary = async (force: boolean) => {
    setIsSyncing(true);
    setMessage(null);
    setConfirmImport(false);
    try {
      const r = await apiFetch<{ status?: string; warnings?: string[] } | undefined>(`/api/setup/investments/sync${force ? '?force=true' : ''}`, { method: 'POST' }, { fallback: 'Sync failed' });
      if (!r.ok && r.locked) { setNeedsLogin(true); return; }
      if (!r.ok && r.network) { setMessage({ kind: 'error', text: r.error }); return; }
      if (r.ok) {
        if (r.data?.status === 'synced') { await fetchRecords(); setDirtySinceCommit(false); onRecordUpdated?.(); }
        const warn = r.data?.warnings?.length ? ` ${r.data.warnings.join(' ')}` : '';
        setMessage({ kind: r.data?.warnings?.length ? 'error' : 'ok', text: `${r.raw.message}${warn}` });
      } else {
        setMessage({ kind: 'error', text: r.error });
      }
      await fetchSyncStatus();
    } finally {
      setIsSyncing(false);
    }
  };

  /** Reload Investment_Portfolio from Reference_Data_Master.xlsx (replaces every holding). */
  const importInvestments = async () => {
    setIsImporting(true);
    setMessage(null);
    setConfirmImport(false);
    try {
      const r = await apiFetch<{ warnings?: string[] } | undefined>('/api/setup/investments/import', { method: 'POST' }, { fallback: 'Import failed' });
      if (!r.ok && r.locked) { setNeedsLogin(true); return; }
      if (r.ok) {
        await fetchRecords();
        const warn = r.data?.warnings?.length ? ` ${r.data.warnings.length} warning(s): ${r.data.warnings.join('; ')}` : '';
        setMessage({ kind: 'ok', text: `${r.raw.message}.${warn}` });
        setDirtySinceCommit(false);
        onRecordUpdated?.();
      } else {
        setMessage({ kind: 'error', text: r.error });
      }
    } finally {
      setIsImporting(false);
    }
  };

  /** Write the whole database back to the master workbook (backup taken server-side). */
  const commitToMaster = async () => {
    setIsCommitting(true);
    setMessage(null);
    try {
      const r = await apiFetch<{ backupPath?: string | null; sheetsWritten?: string[] } | undefined>('/api/setup/write-master', { method: 'POST' }, { fallback: 'Save to master failed' });
      if (!r.ok && r.locked) { setNeedsLogin(true); return; }
      if (r.ok) {
        setDirtySinceCommit(false);
        const backup = r.data?.backupPath ? ` Previous version backed up to the backups folder.` : '';
        setMessage({ kind: 'ok', text: `Saved to Reference_Data_Master.xlsx (${r.data?.sheetsWritten?.length ?? 9} sheets).${backup}` });
      } else {
        setMessage({ kind: 'error', text: r.error });
      }
    } finally {
      setIsCommitting(false);
    }
  };

  const fetchRecords = useCallback(async () => {
    setIsLoading(true);
    try {
      const r = await apiFetch<Partial<Record<TableName, Row[]>> | null>('/api/setup/records', { cache: 'no-store' }, { fallback: () => 'Could not load records' });
      if (!r.ok) { setLoadError(r.error); return; }
      if (!r.data) { setLoadError('Could not load records'); return; }
      setData(r.data);
      setLoadError(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);
  useEffect(() => { if (activeTab === 'investments') fetchSyncStatus(); }, [activeTab, fetchSyncStatus]);

  const def = TABLE_DEFS[activeTab];
  const rows = useMemo(() => (data[activeTab] ?? []) as Row[], [data, activeTab]);
  const gridFields = useMemo(() => def.fields.filter((f) => f.grid), [def]);
  const unitOptions = useMemo(() => {
    const props = (data.properties ?? []) as Row[];
    return props.map((p) => ({ value: String(p.roomNumber || p.unitNumber), label: `${p.roomNumber || p.unitNumber} — ${p.name}` }));
  }, [data.properties]);

  /** Filter controls for this table: one per select/unit/bool grid field, plus Month (ledger) / Year (rental collections). */
  const filterDefs = useMemo(() => {
    const out: Array<{ key: string; label: string; options: Array<{ value: string; label: string }>; matches: (row: Row, v: string) => boolean }> = [];
    for (const f of gridFields) {
      if (f.kind === 'bool') {
        out.push({ key: f.key, label: f.label, options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }], matches: (r, v) => isBool(r[f.key]) === (v === 'yes') });
      } else if (f.kind === 'unit') {
        // Fall back to the distinct values in the data so rows for deleted properties stay reachable.
        const seen = new Set(unitOptions.map((o) => o.value));
        const opts = [...unitOptions];
        for (const r of rows) { const v = String(r[f.key] ?? ''); if (v && !seen.has(v)) { seen.add(v); opts.push({ value: v, label: v }); } }
        out.push({ key: f.key, label: f.label, options: opts, matches: (r, v) => String(r[f.key] ?? '') === v });
      } else if (f.kind === 'select') {
        const base = f.optionsFor ? Array.from(new Set(rows.flatMap((r) => [...f.optionsFor!(r)]))) : [...(f.options ?? [])];
        out.push({ key: f.key, label: f.label, options: base.map((o) => ({ value: o, label: o })), matches: (r, v) => String(r[f.key] ?? '') === v });
      }
    }
    const extra = extraFilterDef(activeTab);
    if (extra) {
      const values = Array.from(new Set(rows.map(extra.derive).filter(Boolean))).sort();
      if (extra.newestFirst) values.reverse();
      out.push({ key: extra.key, label: extra.label, options: values.map((v) => ({ value: v, label: v })), matches: (r, v) => extra.derive(r) === v });
    }
    return out;
  }, [gridFields, rows, unitOptions, activeTab]);

  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const isFiltered = activeFilterCount > 0 || search.trim() !== '';

  /** Rows as displayed: search → filters → sort. Never mutates `rows`. */
  const visibleRows = useMemo(() => {
    let out = rows;
    const q = search.trim().toLowerCase();
    if (q) {
      out = out.filter((r) => String(r.id ?? '').toLowerCase().includes(q) || gridFields.some((f) => displayValue(f, r[f.key]).toLowerCase().includes(q) || String(r[f.key] ?? '').toLowerCase().includes(q)));
    }
    for (const fd of filterDefs) {
      const v = filters[fd.key];
      if (v) out = out.filter((r) => fd.matches(r, v));
    }
    if (sort) {
      const f = gridFields.find((x) => x.key === sort.key);
      if (f) {
        const dir = sort.dir === 'asc' ? 1 : -1;
        out = [...out].map((r, i) => ({ r, i })).sort((a, b) => {
          const c = compareValues(f, a.r[f.key], b.r[f.key]);
          // Nulls stay last regardless of direction; ties keep source order.
          const aEmpty = isEmptyValue(a.r[f.key]), bEmpty = isEmptyValue(b.r[f.key]);
          if (aEmpty !== bEmpty) return c;
          return c * dir || a.i - b.i;
        }).map((x) => x.r);
      }
    }
    return out;
  }, [rows, search, filters, filterDefs, sort, gridFields]);

  /** Portfolio totals computed client-side over the *visible* rows so they stay right after inline edits and filtering. */
  const investmentTotals = useMemo(() => {
    if (activeTab !== 'investments' || visibleRows.length === 0) return null;
    const n = (v: unknown) => Number(v) || 0;
    const by = (s: string) => visibleRows.filter((r) => r.section === s).reduce((a, r) => a + n(r.marketValueThb), 0);
    const invested = visibleRows.filter((r) => r.section !== 'Cash');
    const costThb = invested.reduce((a, r) => a + n(r.costAmountThb), 0);
    const pl = invested.reduce((a, r) => a + n(r.unrealizedPlThb), 0);
    const funds = by('Fund'), stocks = by('Stock'), cash = by('Cash');
    return { funds, stocks, cash, total: funds + stocks + cash, costThb, unrealizedPlThb: pl, unrealizedPlPct: costThb > 0 ? pl / costThb : 0 };
  }, [activeTab, visibleRows]);

  const toggleSort = (key: string) => {
    setSort((prev) => (!prev || prev.key !== key ? { key, dir: 'asc' } : prev.dir === 'asc' ? { key, dir: 'desc' } : null));
  };
  const clearFilters = () => { setSearch(''); setFilters({}); };

  const resetTransient = () => {
    setEditingRow(null);
    setEditValues({});
    setIsAddingNew(false);
    setNewRow({});
    setConfirmDeleteId(null);
    setConfirmImport(false);
    setFieldErrors({});
    setMessage(null);
    setNeedsLogin(false);
  };

  /** Shared response handling: 401 → unlock hint, zod flatten → field errors, else message. Refetch only on error. */
  const handleFailure = async (r: Extract<ApiResult<unknown>, { ok: false }>, verb: string, networkText: string) => {
    if (r.locked) { setNeedsLogin(true); return; }
    if (r.network) { setMessage({ kind: 'error', text: networkText }); return; }
    if (r.fieldErrors) {
      setFieldErrors(r.fieldErrors);
      setMessage({ kind: 'error', text: r.formErrors?.length ? r.formErrors.join(' ') : `Could not ${verb}: check the highlighted fields.` });
    } else {
      setMessage({ kind: 'error', text: r.error });
      await fetchRecords();
    }
  };

  const handleSave = async (id: string) => {
    const original = rows.find((r) => r.id === id);
    if (!original) return;
    const changes: Row = {};
    for (const f of def.fields) {
      if (f.computed || !(f.key in editValues)) continue;
      const next = editValues[f.key];
      const prev = toEditable(f, original[f.key]);
      const same = f.kind === 'bool' ? next === prev : NUMERIC.includes(f.kind) ? Number(next) === Number(prev) : (next ?? null) === (prev ?? null);
      if (!same && next !== undefined) changes[f.key] = next;
    }
    if (Object.keys(changes).length === 0) { setMessage({ kind: 'ok', text: 'No changes to save.' }); setEditingRow(null); return; }

    setIsSaving(true);
    setMessage(null);
    setFieldErrors({});
    try {
      const r = await apiFetch('/api/setup/records', jsonInit('PATCH', { table: activeTab, id, changes }), { fallback: `Could not save` });
      if (r.ok) {
        // Prefer the server's echo (carries recomputed derived columns) over a local merge.
        const patched: Row | null = r.raw.record && typeof r.raw.record === 'object' ? (r.raw.record as Row) : null;
        setData((prev) => ({ ...prev, [activeTab]: (prev[activeTab] ?? []).map((r) => (r.id === id ? (patched ?? { ...r, ...changes }) : r)) }));
        setMessage({ kind: 'ok', text: `Saved ${Object.keys(changes).length} field(s) on ${id}.` });
        setEditingRow(null);
        setEditValues({});
        setDirtySinceCommit(true);
        onRecordUpdated?.();
      } else {
        await handleFailure(r, 'save', 'Network error while saving');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const record: Row = {};
    const missing: string[] = [];
    for (const f of def.fields) {
      if (f.computed || (f.showFor && !f.showFor(newRow))) continue;
      const v = newRow[f.key];
      if (f.required && (v === undefined || v === '' || v === null || (NUMERIC.includes(f.kind) && Number.isNaN(v)))) missing.push(f.key);
      if (v !== undefined && v !== null && v !== '') record[f.key] = v;
      else if (f.kind === 'bool') record[f.key] = false;
    }
    if (missing.length > 0) {
      setFieldErrors(Object.fromEntries(missing.map((k) => [k, ['Required']])));
      setMessage({ kind: 'error', text: 'Fill in every required field.' });
      return;
    }
    setIsSaving(true);
    setMessage(null);
    setFieldErrors({});
    try {
      const r = await apiFetch('/api/setup/records', jsonInit('POST', { table: activeTab, record }), { fallback: 'Could not add the record' });
      if (r.ok) {
        const inserted: Row = r.raw.record && typeof r.raw.record === 'object'
          ? (r.raw.record as Row)
          : { ...record, id: r.raw.id, keyActions: Array.isArray(record.keyActions) ? JSON.stringify(record.keyActions) : record.keyActions };
        setData((prev) => ({ ...prev, [activeTab]: [inserted, ...(prev[activeTab] ?? [])] }));
        setMessage({ kind: 'ok', text: `Added ${r.raw.id} to ${def.label}.` });
        setIsAddingNew(false);
        setNewRow({});
        setDirtySinceCommit(true);
        onRecordUpdated?.();
      } else {
        await handleFailure(r, 'add the record', 'Network error while adding');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setIsSaving(true);
    setMessage(null);
    try {
      const r = await apiFetch(`/api/setup/records?table=${activeTab}&id=${encodeURIComponent(id)}`, { method: 'DELETE' }, { fallback: 'Could not delete' });
      if (r.ok) {
        setData((prev) => ({ ...prev, [activeTab]: (prev[activeTab] ?? []).filter((r) => r.id !== id) }));
        setMessage({ kind: 'ok', text: `Deleted ${id}.` });
        setDirtySinceCommit(true);
        onRecordUpdated?.();
      } else {
        await handleFailure(r, 'delete', 'Network error while deleting');
      }
    } finally {
      setConfirmDeleteId(null);
      setIsSaving(false);
    }
  };

  return (
    <div className="stack-sm" style={{ gap: 16 }}>
      <div className="flex-between flex-wrap" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <h2 className="panel-title">Edit records</h2>
          <p className="panel-subtitle" style={{ maxWidth: '64ch' }}>
            Add, edit or delete individual rows. Changes apply to the website immediately; press <strong>Save to Master Data</strong> to write them back to Reference_Data_Master.xlsx.
          </p>
        </div>
        <div className="panel-actions">
          {dirtySinceCommit && <Badge tone="warning" dot role="status">Unsaved to master</Badge>}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={commitToMaster}
            disabled={disabled || isCommitting || isSaving}
            aria-label="Save all records to Reference_Data_Master.xlsx"
          >
            {isCommitting ? 'Saving…' : 'Save to Master Data'}
          </button>
          <ActionButton label="+ Add row" onClick={() => { resetTransient(); setIsAddingNew(true); }} disabled={disabled || isSaving} />
          {activeTab === 'investments' && syncStatus?.exists && (
            <ActionButton label={isSyncing ? 'Syncing…' : syncStatus.pending ? 'Sync from summary' : 'Re-sync from summary'} onClick={() => syncFromSummary(!syncStatus.pending)} primary={syncStatus.pending} ariaLabel={`Sync holdings from ${syncStatus.file}`} disabled={disabled || isSaving} />
          )}
          {activeTab === 'investments' && (
            confirmImport ? (
              <>
                <ActionButton label={isImporting ? 'Importing…' : 'Replace all holdings'} onClick={importInvestments} danger ariaLabel="Confirm: replace every holding with the Investment_Portfolio sheet" disabled={disabled || isSaving} />
                <ActionButton label="Keep" onClick={() => setConfirmImport(false)} disabled={disabled || isSaving} />
              </>
            ) : (
              <ActionButton label="Import from master" onClick={() => { setMessage({ kind: 'ok', text: 'This replaces every holding with the Investment_Portfolio sheet in Reference_Data_Master.xlsx. Unsaved edits will be lost.' }); setConfirmImport(true); }} ariaLabel="Import holdings from Reference_Data_Master.xlsx" disabled={disabled || isSaving} />
            )
          )}
          <a href="/api/setup/export" download className="btn btn-ghost btn-sm">
            Export .xlsx
          </a>
        </div>
      </div>

      <div role="tablist" aria-label="Record tables" className="tabs">
        {TABLE_ORDER.map((key) => {
          const selected = activeTab === key;
          const count = (data[key] ?? []).length;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              id={`${uid}-tab-${key}`}
              aria-selected={selected}
              aria-controls={`${uid}-panel`}
              onClick={() => { setActiveTab(key); resetTransient(); setSort(null); setSearch(''); setFilters({}); }}
              className="tab"
            >
              {TABLE_DEFS[key].label}
              {!isLoading && <span className="tab-count">{count}</span>}
            </button>
          );
        })}
      </div>

      {activeTab === 'investments' && syncStatus && (
        <div role="status" className="provenance" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)', justifyContent: 'flex-start', gap: 8 }}>
          <span className="mono text-primary" title={syncStatus.path}>{syncStatus.file}</span>
          {!syncStatus.exists ? (
            <span>— not found in {syncStatus.folder}. Drop the broker summary there (next to the master workbook) and press Sync.</span>
          ) : (
            <>
              <span>modified {syncStatus.fileModifiedAt ? new Date(syncStatus.fileModifiedAt).toLocaleString('en-GB') : '—'}</span>
              <span>·</span>
              <span>{syncStatus.lastSyncedAt ? `last synced ${new Date(syncStatus.lastSyncedAt).toLocaleString('en-GB')} (${syncStatus.holdings} holdings)` : 'never synced'}</span>
              {syncStatus.pending
                ? <Badge tone="warning" dot>Newer than database</Badge>
                : <Badge tone="positive" dot>In sync</Badge>}
              <span className="text-tertiary" style={{ flexBasis: '100%' }}>Runs automatically when the app starts: summary → database → Reference_Data_Master.xlsx › Investment_Portfolio. A newer summary replaces edits made here.</span>
            </>
          )}
        </div>
      )}
      {needsLogin && (
        <Notice tone="warning" role="alert" icon={<IconLock size={14} />} actions={<Link href={LOGIN_HREF} className="btn btn-primary btn-sm">Unlock</Link>}>
          The app is locked — reload and enter your PIN to change records.
        </Notice>
      )}
      {message && (
        <Notice tone={message.kind === 'ok' ? 'positive' : 'negative'} role={message.kind === 'ok' ? 'status' : 'alert'} compact>
          {message.text}
        </Notice>
      )}
      {loadError && (
        <Notice tone="negative" role="alert" actions={<ActionButton label="Retry" onClick={() => fetchRecords()} disabled={disabled || isSaving} />}>
          Could not load records: {loadError}
        </Notice>
      )}

      {isAddingNew && (
        <form onSubmit={handleAddSubmit} className="panel panel--accent" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }} aria-labelledby={`${uid}-add-title`}>
          <div className="flex-between">
            <span id={`${uid}-add-title`} className="panel-title">Add to {def.label}</span>
            <button type="button" onClick={() => { setIsAddingNew(false); setNewRow({}); setFieldErrors({}); }} aria-label="Close add form" className="btn btn-icon">✕</button>
          </div>
          <div className="form-grid">
            {def.fields.filter((f) => !f.computed).map((f) => <GridField key={f.key} field={f} value={newRow} setValue={(k, v) => setNewRow((p) => ({ ...p, [k]: v }))} idPrefix={`${uid}-new`} unitOptions={unitOptions} fieldErrors={fieldErrors} disabled={disabled || isSaving} />)}
          </div>
          <div className="form-actions">
            <ActionButton label="Cancel" onClick={() => { setIsAddingNew(false); setNewRow({}); setFieldErrors({}); }} disabled={disabled || isSaving} />
            <button type="submit" className="btn btn-primary btn-sm" disabled={disabled || isSaving}>
              {isSaving ? 'Saving…' : 'Save row'}
            </button>
          </div>
        </form>
      )}

      {!isLoading && rows.length > 0 && (
        <div className="flex-between flex-wrap" style={{ gap: 12, alignItems: 'center' }} role="search" aria-label={`Search and filter ${def.label.toLowerCase()}`}>
          <div className="flex-wrap" style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
            <div className="field field--inline" style={{ position: 'relative' }}>
              <label htmlFor={`${uid}-search`} className="field-label">Search</label>
              <input
                id={`${uid}-search`}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Any column or id…"
                aria-label="Search records"
                style={{ minWidth: 200 }}
              />
              {search && (
                <button type="button" className="btn btn-icon btn-ghost btn-sm" onClick={() => setSearch('')} aria-label="Clear search">✕</button>
              )}
            </div>
            {filterDefs.filter((fd) => fd.options.length > 0).map((fd) => (
              <div key={fd.key} className="field field--inline">
                <label htmlFor={`${uid}-filter-${fd.key}`} className="field-label">{fd.label}</label>
                <select id={`${uid}-filter-${fd.key}`} value={filters[fd.key] ?? ''} onChange={(e) => setFilters((p) => ({ ...p, [fd.key]: e.target.value }))} aria-label={`Filter by ${fd.label}`}>
                  <option value="">All</option>
                  {fd.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
            ))}
            {isFiltered && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>Clear filters</button>
            )}
          </div>
          <span className="caption" role="status" aria-live="polite" style={{ margin: 0, whiteSpace: 'nowrap' }}>
            Showing {visibleRows.length} of {rows.length}
            {sort && (() => { const f = gridFields.find((x) => x.key === sort.key); return f ? ` · sorted by ${f.label} ${sort.dir === 'asc' ? '▲' : '▼'}` : ''; })()}
          </span>
        </div>
      )}

      <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${activeTab}`} className="data-table-wrap" aria-busy={isLoading}>
        {isLoading ? (
          <div style={{ padding: 24 }}>
            <div className="skeleton" style={{ height: 14, width: '40%', marginBottom: 10 }} />
            <div className="skeleton" style={{ height: 14, width: '70%', marginBottom: 10 }} />
            <div className="skeleton" style={{ height: 14, width: '55%' }} />
          </div>
        ) : rows.length === 0 ? (
          <Empty as="p" style={{ margin: 0 }}>No {def.label.toLowerCase()} yet. Use “Add row” or upload a workbook.</Empty>
        ) : visibleRows.length === 0 ? (
          <Empty as="p" style={{ margin: 0 }}>
            No {def.label.toLowerCase()} match the current search / filters.{' '}
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>Clear filters</button>
          </Empty>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                {gridFields.map((f) => {
                  const active = sort?.key === f.key;
                  const ariaSort = active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none';
                  const nextLabel = !active ? 'ascending' : sort!.dir === 'asc' ? 'descending' : 'none';
                  return (
                    <th key={f.key} scope="col" className={NUMERIC.includes(f.kind) ? 'num' : undefined} aria-sort={ariaSort}>
                      <button
                        type="button"
                        onClick={() => toggleSort(f.key)}
                        aria-label={`Sort by ${f.label} (${nextLabel})`}
                        title={`Sort by ${f.label}`}
                        style={{ all: 'unset', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, font: 'inherit', color: active ? 'var(--text)' : 'inherit', whiteSpace: 'nowrap' }}
                      >
                        {f.label}
                        <span aria-hidden="true" style={{ fontSize: 9, opacity: active ? 1 : 0.35 }}>{active ? (sort!.dir === 'asc' ? '▲' : '▼') : '▲▼'}</span>
                      </button>
                    </th>
                  );
                })}
                <th scope="col" style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const id = String(row.id);
                const isEditing = editingRow === id;
                return (
                  <tr key={id} className={isEditing ? 'is-highlight' : undefined}>
                    {gridFields.map((f) => (
                      <td key={f.key} className={NUMERIC.includes(f.kind) ? 'num' : undefined} style={f.key === 'unrealizedPlThb' || f.key === 'unrealizedPlPct' ? { color: Number(row[f.key]) < 0 ? 'var(--negative)' : Number(row[f.key]) > 0 ? 'var(--positive)' : undefined, minWidth: isEditing ? 150 : undefined } : { minWidth: isEditing && !f.computed ? 150 : undefined }}>
                        {isEditing && !f.computed
                          ? (f.showFor && !f.showFor(editValues) ? <span className="text-muted">—</span> : <GridField field={f} value={editValues} setValue={(k, v) => setEditValues((p) => ({ ...p, [k]: v }))} idPrefix={`${uid}-edit-${id}`} unitOptions={unitOptions} fieldErrors={fieldErrors} disabled={disabled || isSaving} />)
                          : (f.showFor && !f.showFor(row) ? '—' : displayValue(f, row[f.key]))}
                      </td>
                    ))}
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {isEditing ? (
                          <>
                            <ActionButton label={isSaving ? 'Saving…' : 'Save'} onClick={() => handleSave(id)} primary ariaLabel={`Save changes to ${id}`} disabled={disabled || isSaving} />
                            <ActionButton label="Cancel" onClick={() => { setEditingRow(null); setEditValues({}); setFieldErrors({}); }} ariaLabel={`Cancel editing ${id}`} disabled={disabled || isSaving} />
                          </>
                        ) : confirmDeleteId === id ? (
                          <>
                            <ActionButton label="Confirm delete" onClick={() => handleDelete(id)} danger ariaLabel={`Confirm deleting ${id}`} disabled={disabled || isSaving} />
                            <ActionButton label="Keep" onClick={() => setConfirmDeleteId(null)} ariaLabel={`Keep ${id}`} disabled={disabled || isSaving} />
                          </>
                        ) : (
                          <>
                            <ActionButton label="Edit" onClick={() => { resetTransient(); setEditingRow(id); const init: Row = {}; for (const f of def.fields) init[f.key] = toEditable(f, row[f.key]); setEditValues(init); }} ariaLabel={`Edit ${id}`} disabled={disabled || isSaving} />
                            <ActionButton label="Delete" onClick={() => { setMessage(null); setConfirmDeleteId(id); }} danger ariaLabel={`Delete ${id}`} disabled={disabled || isSaving} />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {activeTab === 'investments' && investmentTotals && (
              <tfoot>
                <tr>
                  {gridFields.map((f) => {
                    let cell: React.ReactNode = '';
                    if (f.key === 'section') cell = isFiltered ? 'Total (filtered)' : 'Portfolio total';
                    else if (f.key === 'symbol') cell = `Funds ${formatTHB(investmentTotals.funds)} · Stocks ${formatTHB(investmentTotals.stocks)} · Cash ${formatTHB(investmentTotals.cash)}`;
                    else if (f.key === 'costAmountThb') cell = formatTHB(investmentTotals.costThb);
                    else if (f.key === 'marketValueThb') cell = formatTHB(investmentTotals.total);
                    else if (f.key === 'unrealizedPlThb') cell = formatTHB(investmentTotals.unrealizedPlThb);
                    else if (f.key === 'unrealizedPlPct') cell = formatPct(investmentTotals.unrealizedPlPct, 2);
                    return <td key={f.key} className={NUMERIC.includes(f.kind) ? 'num' : undefined} style={{ whiteSpace: f.key === 'symbol' ? 'normal' : undefined, fontSize: f.key === 'symbol' ? 11 : undefined, color: f.key === 'symbol' ? 'var(--text-secondary)' : undefined, fontWeight: f.key === 'symbol' ? 400 : undefined }}>{cell}</td>;
                  })}
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </div>
      {disabled && <p className="caption" style={{ margin: 0 }}>Editing is disabled while the app is locked — <Link href={LOGIN_HREF}>reload and enter your PIN</Link>.</p>}
    </div>
  );
}
