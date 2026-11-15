'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Panel, Notice } from '@/components/ui/primitives';
import { desktop } from '@/lib/desktop';
import { apiFetch, jsonInit } from '@/lib/api';

/**
 * Guided first launch: pick an existing Reference_Data_Master.xlsx or start
 * from the bundled template. Either path imports the workbook, waits for the
 * first KPI compute and opens the Command Center.
 */
export default function FirstRunWizard({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const bridge = desktop();
  const [busy, setBusy] = useState<'template' | 'existing' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualPath, setManualPath] = useState('');

  const run = async (mode: 'template' | 'existing', path?: string) => {
    setBusy(mode);
    setError(null);
    try {
      const r = await apiFetch('/api/setup/first-run', jsonInit('POST', { mode, path }), { fallback: 'Setup failed' });
      if (!r.ok) { setError(r.network ? 'Could not reach the app server' : r.error); return; }
      onDone();
      router.replace('/');
    } finally {
      setBusy(null);
    }
  };

  const pickExisting = async () => {
    if (bridge) {
      const p = await bridge.pickFile({ title: 'Choose your Reference_Data_Master.xlsx', extensions: ['xlsx', 'xls'] });
      if (p) await run('existing', p);
    } else if (manualPath.trim()) {
      await run('existing', manualPath.trim());
    }
  };

  return (
    <Panel title="Welcome — set up your data" subtitle="Finance Command Center works from one Excel workbook, Reference_Data_Master.xlsx. Choose how to start; you can change the workbook later in User Setup.">
      <div className="first-run">
        <div className="first-run-option">
          <h3>Use my existing workbook</h3>
          <p className="body-secondary">Pick the Reference_Data_Master.xlsx you already maintain. It stays where it is; the app reads from and writes back to that file.</p>
          {!bridge && <input value={manualPath} onChange={(e) => setManualPath(e.target.value)} placeholder="Absolute path to Reference_Data_Master.xlsx" aria-label="Workbook path" />}
          <button type="button" className="btn btn-primary" onClick={pickExisting} disabled={busy !== null || (!bridge && !manualPath.trim())}>{busy === 'existing' ? 'Importing…' : bridge ? 'Choose workbook…' : 'Use this file'}</button>
        </div>
        <div className="first-run-option">
          <h3>Start from the template</h3>
          <p className="body-secondary">Creates a workbook with one sample row per sheet in your data folder. Edit it in Excel or in the Edit Records tab, then delete the sample rows.</p>
          <button type="button" className="btn" onClick={() => run('template')} disabled={busy !== null}>{busy === 'template' ? 'Setting up…' : 'Start from template'}</button>
        </div>
      </div>
      {error && <Notice tone="negative" role="alert" style={{ marginTop: 16 }}>{error}</Notice>}
    </Panel>
  );
}
