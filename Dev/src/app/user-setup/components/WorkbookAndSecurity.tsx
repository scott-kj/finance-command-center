'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Notice, Panel, KV } from '@/components/ui/primitives';
import { IconLock } from '@/components/ui/icons';
import { desktop } from '@/lib/desktop';
import { useAuthStatus } from '@/components/hooks/useAuthStatus';
import { apiFetch, jsonInit } from '@/lib/api';

interface WorkbookInfo {
  masterPath: string;
  masterExists: boolean;
  masterModifiedAt: string | null;
  isDefaultLocation: boolean;
  summaryPath: string;
  summaryExists: boolean;
  templateAvailable: boolean;
  layout: { dataDir: string; database: string; workbookDir: string; backups: string; logs: string };
}

type Msg = { kind: 'ok' | 'error'; text: string } | null;

/**
 * Workbook location (file picker via the desktop bridge), the optional PIN lock,
 * and data-safety actions (export everything, open the data folder).
 */
export default function WorkbookAndSecurity({ onWorkbookChanged }: { onWorkbookChanged?: () => void }) {
  const auth = useAuthStatus();
  const bridge = desktop();
  const [info, setInfo] = useState<WorkbookInfo | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [manualPath, setManualPath] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await apiFetch<WorkbookInfo>('/api/setup/workbook', { cache: 'no-store' });
      if (r.ok) setInfo(r.data);
    } catch { /* advisory */ }
  }, []);
  useEffect(() => { load(); }, [load]);

  const savePath = async (p: string | null) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await apiFetch('/api/setup/workbook', jsonInit('PUT', { path: p }), { fallback: 'Failed' });
      if (r.ok) { setMsg({ kind: 'ok', text: r.message ?? '' }); await load(); onWorkbookChanged?.(); }
      else setMsg({ kind: 'error', text: r.error });
    } finally {
      setBusy(false);
    }
  };

  const pick = async () => {
    if (!bridge) return;
    const p = await bridge.pickFile({ title: 'Choose your Reference_Data_Master.xlsx', extensions: ['xlsx', 'xls'] });
    if (p) await savePath(p);
  };

  return (
    <div className="stack">
      <Panel title="Master workbook" subtitle="The Excel file that holds your reference data. The app reads it on import and writes back to it when you press “Save to Master Data”.">
        {info && (
          <div className="stack" style={{ gap: 12 }}>
            <KV k="Location" v={<span className="mono" style={{ wordBreak: 'break-all' }}>{info.masterPath}</span>} />
            <KV k="Status" v={info.masterExists ? `Found · modified ${info.masterModifiedAt ? new Date(info.masterModifiedAt).toLocaleString('en-GB') : '—'}` : 'Not found at this location'} />
            <KV k="Broker summary" v={<span className="mono" style={{ wordBreak: 'break-all' }}>{info.summaryPath}{info.summaryExists ? '' : ' (not present)'}</span>} />
            <div className="flex gap-2" style={{ flexWrap: 'wrap' }}>
              {bridge ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={pick} disabled={busy || !auth.unlocked}>Choose workbook…</button>
              ) : (
                <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (manualPath.trim()) savePath(manualPath.trim()); }} className="flex gap-2" style={{ flex: 1, minWidth: 280 }}>
                  <input value={manualPath} onChange={(e) => setManualPath(e.target.value)} placeholder="Absolute path to Reference_Data_Master.xlsx" style={{ flex: 1 }} aria-label="Workbook path" />
                  <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !auth.unlocked || !manualPath.trim()}>Use this file</button>
                </form>
              )}
              {!info.isDefaultLocation && <button type="button" className="btn btn-sm" onClick={() => savePath(null)} disabled={busy || !auth.unlocked}>Back to default location</button>}
              {bridge && <button type="button" className="btn btn-sm" onClick={() => bridge.openDataFolder()}>Open data folder</button>}
              <a className="btn btn-sm" href="/api/setup/export-all">Export all data (.zip)</a>
            </div>
            <p className="caption" style={{ margin: 0 }}>
              Data folder: <span className="mono">{info.layout.dataDir}</span> · database <span className="mono">local.db</span> · backups in <span className="mono">backups/</span> · logs in <span className="mono">logs/</span>.
              A timestamped backup of the database and the workbook is taken before every migration and every master write.
            </p>
          </div>
        )}
        {msg && <Notice tone={msg.kind === 'ok' ? 'positive' : 'negative'} role={msg.kind === 'ok' ? 'status' : 'alert'} style={{ marginTop: 12 }}>{msg.text}</Notice>}
      </Panel>

      <PinPanel />
    </div>
  );
}

function PinPanel() {
  const auth = useAuthStatus();
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPin !== confirm) { setMsg({ kind: 'error', text: 'The two PINs do not match' }); return; }
    setBusy(true);
    setMsg(null);
    try {
      const r = await apiFetch('/api/auth/pin', jsonInit('POST', { newPin, currentPin: currentPin || undefined }), { fallback: 'Failed' });
      if (r.ok) { setMsg({ kind: 'ok', text: auth.pinEnabled ? 'PIN changed' : 'PIN enabled — you will be asked for it when the app starts' }); setCurrentPin(''); setNewPin(''); setConfirm(''); auth.refresh(); }
      else setMsg({ kind: 'error', text: r.error });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await apiFetch('/api/auth/pin', jsonInit('DELETE', { currentPin }), { fallback: 'Failed' });
      if (r.ok) { setMsg({ kind: 'ok', text: 'PIN removed — the app opens without a lock screen' }); setCurrentPin(''); auth.refresh(); }
      else setMsg({ kind: 'error', text: r.error });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="PIN lock" subtitle="Optional. When enabled, the app asks for the PIN every time it starts. It is stored only on this computer as a salted hash.">
      <form onSubmit={submit} className="stack" style={{ gap: 12, maxWidth: 420 }}>
        <div className="flex items-center gap-2"><IconLock size={14} /> <span className="body-secondary">{auth.loading ? 'Checking…' : auth.pinEnabled ? 'PIN lock is ON' : 'PIN lock is OFF'}</span></div>
        {auth.pinEnabled && (
          <div className="field">
            <label htmlFor="pin-current" className="field-label">Current PIN</label>
            <input id="pin-current" type="password" inputMode="numeric" autoComplete="off" value={currentPin} onChange={(e) => setCurrentPin(e.target.value)} style={{ fontFamily: 'var(--font-mono)' }} />
          </div>
        )}
        <div className="field">
          <label htmlFor="pin-new" className="field-label">{auth.pinEnabled ? 'New PIN' : 'PIN'} (4–12 digits)</label>
          <input id="pin-new" type="password" inputMode="numeric" autoComplete="off" value={newPin} onChange={(e) => setNewPin(e.target.value)} style={{ fontFamily: 'var(--font-mono)' }} />
        </div>
        <div className="field">
          <label htmlFor="pin-confirm" className="field-label">Confirm</label>
          <input id="pin-confirm" type="password" inputMode="numeric" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} style={{ fontFamily: 'var(--font-mono)' }} />
        </div>
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || newPin.length < 4}>{auth.pinEnabled ? 'Change PIN' : 'Enable PIN lock'}</button>
          {auth.pinEnabled && <button type="button" className="btn btn-sm" onClick={remove} disabled={busy || !currentPin}>Remove PIN</button>}
        </div>
        {msg && <Notice tone={msg.kind === 'ok' ? 'positive' : 'negative'} role={msg.kind === 'ok' ? 'status' : 'alert'}>{msg.text}</Notice>}
      </form>
    </Panel>
  );
}
