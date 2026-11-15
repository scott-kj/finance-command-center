'use client';

import React, { useId, useRef, useState } from 'react';
import Link from 'next/link';
import { formatDate } from '@/components/ui/formatters';
import { Notice, Badge } from '@/components/ui/primitives';
import { IconUpload, IconLock } from '@/components/ui/icons';
import { apiFetch } from '@/lib/api';

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB — mirrors the server limit

interface ImportIssue {
  severity: 'error' | 'warning' | 'info';
  sheet: string;
  row?: number;
  message: string;
}

interface UploadResult {
  file: string;
  importedCounts: Record<string, number>;
  issues: ImportIssue[];
  timestamp: string;
}

interface ExcelUploadDropzoneProps {
  onUploadSuccess?: () => void;
  /** When true (app locked) the dropzone is inert and an unlock hint is shown. */
  disabled?: boolean;
}

const LOGIN_HREF = '/user-setup';

export default function ExcelUploadDropzone({ onUploadSuccess, disabled = false }: ExcelUploadDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [rejectedIssues, setRejectedIssues] = useState<ImportIssue[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  const openPicker = () => {
    if (disabled || isUploading) return;
    inputRef.current?.click();
  };

  const processFile = async (file: File) => {
    setError(null);
    setResult(null);
    setRejectedIssues(null);
    setNeedsLogin(false);

    if (!/\.xlsx?$/i.test(file.name)) {
      setError('Only Excel workbooks (.xlsx or .xls) are accepted.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`This file is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is 10 MB.`);
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const r = await apiFetch<Partial<UploadResult> | null>('/api/setup/upload', { method: 'POST', body: formData }, { fallback: 'Upload failed' });
      if (!r.ok && r.locked) {
        setNeedsLogin(true);
        return;
      }
      if (!r.ok && r.network) {
        setError('Could not reach the upload service');
        return;
      }
      if (r.ok && r.data) {
        setResult({ file: r.data.file ?? '', importedCounts: r.data.importedCounts ?? {}, issues: r.data.issues ?? [], timestamp: r.data.timestamp ?? new Date().toISOString() });
        onUploadSuccess?.();
      } else {
        setError(r.ok ? `Upload failed (HTTP ${r.status})` : r.error);
        const issues = (r.raw?.data as { issues?: unknown } | undefined)?.issues;
        if (Array.isArray(issues)) setRejectedIssues(issues as ImportIssue[]);
      }
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  };

  const issuesOf = (list: ImportIssue[], severity: ImportIssue['severity']) => list.filter((i) => i.severity === severity);

  return (
    <div className="stack">
      <div className="flex-between flex-wrap" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0, maxWidth: '64ch' }}>
          <h2 className="panel-title">Reference workbook</h2>
          <p className="panel-subtitle">
            Every page is computed from this one workbook. Uploading replaces the current data; rows with errors reject the whole file so nothing is half-imported.
          </p>
        </div>
        <a href="/api/setup/template" download="Reference_Data_Master.xlsx" className="btn btn-ghost">
          Download template (.xlsx)
        </a>
      </div>

      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || isUploading}
        aria-describedby={`${inputId}-hint`}
        onClick={openPicker}
        onKeyDown={handleKeyDown}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setIsDragging(true); }}
        onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
        onDrop={handleDrop}
        className={`dropzone${isDragging ? ' is-dragging' : ''}`}
        style={{ cursor: disabled ? 'not-allowed' : isUploading ? 'wait' : 'pointer' }}
      >
        <input ref={inputRef} id={inputId} type="file" accept=".xlsx,.xls" onChange={(e) => { const f = e.target.files?.[0]; if (f) processFile(f); }} style={{ display: 'none' }} disabled={disabled} aria-label="Choose workbook file" />
        <div className="dz-icon" aria-hidden="true">{disabled ? <IconLock size={40} /> : <IconUpload size={40} />}</div>
        <h3 className="dz-title">
          {isUploading ? 'Validating and importing…' : disabled ? 'Unlock to upload a workbook' : 'Drop your workbook here'}
        </h3>
        <p id={`${inputId}-hint`} className="dz-hint">
          {disabled ? 'Uploads require the PIN.' : 'Or press Enter / click to browse. Accepts .xlsx or .xls up to 10 MB.'}
        </p>
        {isUploading && (
          <div style={{ marginTop: 24, width: '60%', marginLeft: 'auto', marginRight: 'auto' }} aria-busy="true" aria-live="polite">
            <div className="skeleton" style={{ height: 4 }} />
          </div>
        )}
      </div>

      {needsLogin && (
        <Notice tone="warning" role="alert" icon={<IconLock size={14} />} actions={<Link href={LOGIN_HREF} className="btn btn-primary btn-sm">Unlock</Link>}>
          Your session has expired or you are not logged in. Uploads require the PIN.
        </Notice>
      )}

      {error && (
        <Notice tone="negative" role="alert" title="Import rejected.">
          {error}
          {rejectedIssues && rejectedIssues.length > 0 && <IssueList issues={rejectedIssues} />}
        </Notice>
      )}

      {result && (
        <div className="panel panel--positive" role="status">
          <div className="panel-head">
            <div>
              <h3 className="panel-title">Imported {result.file}</h3>
              <span className="panel-subtitle">
                {formatDate(result.timestamp)} {new Date(result.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · figures on every page have been reloaded
              </span>
            </div>
            <Badge tone="positive" dot mono>{issuesOf(result.issues, 'warning').length > 0 ? 'IMPORTED WITH NOTES' : 'IMPORTED'}</Badge>
          </div>
          <div className="panel-body">
            <div className="stat-strip stat-strip--4">
              {Object.entries(result.importedCounts).map(([key, count]) => (
                <div key={key} className="stat">
                  <div className="label" style={{ textTransform: 'capitalize', letterSpacing: 0 }}>{key.replace(/([A-Z])/g, ' $1')}</div>
                  <div className="stat-value">{count} <span className="unit">rows</span></div>
                </div>
              ))}
            </div>
            {result.issues.length > 0 && <IssueList issues={result.issues} />}
          </div>
        </div>
      )}
    </div>
  );
}

function IssueList({ issues }: { issues: ImportIssue[] }) {
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity !== 'error');
  const block = (list: ImportIssue[], title: string, tone: 'negative' | 'warning') =>
    list.length === 0 ? null : (
      <Notice tone={tone} title={`${title} (${list.length})`} style={{ marginTop: 16 }}>
        <ul>
          {list.map((i, idx) => (
            <li key={idx}>
              <span className="mono">{i.sheet}{i.row ? ` row ${i.row}` : ''}</span>: {i.message}
            </li>
          ))}
        </ul>
      </Notice>
    );
  return (
    <>
      {block(errors, 'Errors — import rejected', 'negative')}
      {block(warnings, 'Warnings — imported with notes', 'warning')}
    </>
  );
}
