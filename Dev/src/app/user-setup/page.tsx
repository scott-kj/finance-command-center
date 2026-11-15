'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import ExcelUploadDropzone from './components/ExcelUploadDropzone';
import DataGridEditor from './components/DataGridEditor';
import ProfileAssumptionsForm from './components/ProfileAssumptionsForm';
import SimulationStudio from './components/SimulationStudio';
import MasterSyncCheck from './components/MasterSyncCheck';
import InvestmentLinksPanel from './components/InvestmentLinksPanel';
import WorkbookAndSecurity from './components/WorkbookAndSecurity';
import FirstRunWizard from './components/FirstRunWizard';
import DataSourceBadge from '@/components/ui/DataSourceBadge';
import { PageHeader, Panel, Notice } from '@/components/ui/primitives';
import { IconLock } from '@/components/ui/icons';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { useAuthStatus } from '@/components/hooks/useAuthStatus';
import type { DataWarning } from '@/domain/engine';

type TabKey = 'upload' | 'editor' | 'assumptions' | 'quality' | 'workbook';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'upload', label: 'Upload workbook' },
  { key: 'editor', label: 'Edit records' },
  { key: 'assumptions', label: 'Profile & simulations' },
  { key: 'quality', label: 'Data quality' },
  { key: 'workbook', label: 'Workbook & security' },
];

const SEVERITY_ORDER: DataWarning['severity'][] = ['error', 'warning', 'info'];
const SEVERITY_LABEL: Record<DataWarning['severity'], string> = { error: 'Errors', warning: 'Warnings', info: 'Notes' };
const SEVERITY_TONE: Record<DataWarning['severity'], 'negative' | 'warning' | 'neutral'> = { error: 'negative', warning: 'warning', info: 'neutral' };

function UserSetupContent() {
  const [activeTab, setActiveTab] = useState<TabKey>('upload');
  const searchParams = useSearchParams();
  // Deep links: /user-setup?tab=records&table=transactions (from the Cash Flow page etc.)
  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'records' || tab === 'editor') setActiveTab('editor');
    else if (tab === 'assumptions' || tab === 'profile') setActiveTab('assumptions');
    else if (tab === 'quality') setActiveTab('quality');
    else if (tab === 'workbook' || tab === 'security') setActiveTab('workbook');
  }, [searchParams]);
  const [firstRun, setFirstRun] = useState(searchParams.get('firstRun') === '1');
  const { warnings, reload, isLoading } = usePortfolio();
  const auth = useAuthStatus();
  const canEdit = auth.unlocked;

  const grouped = useMemo(() => {
    const out: Record<DataWarning['severity'], DataWarning[]> = { error: [], warning: [], info: [] };
    for (const w of warnings) out[w.severity].push(w);
    return out;
  }, [warnings]);

  const onTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    setActiveTab(TABS[next].key);
    (document.getElementById(`setup-tab-${TABS[next].key}`) as HTMLButtonElement | null)?.focus();
  };

  return (
    <AppShell>
      <div style={{ marginBottom: 16 }}>
        <DataSourceBadge />
      </div>

      <PageHeader
        title="User Setup"
        subtitle="Upload your reference workbook, edit records, set your profile assumptions and run what-if simulations."
      />

      {firstRun && (
        <div style={{ marginBottom: 20 }}>
          <FirstRunWizard onDone={() => { setFirstRun(false); reload(); }} />
        </div>
      )}

      {!auth.loading && !canEdit && (
        <Notice
          tone="warning"
          icon={<IconLock size={14} />}
          title="Locked."
          style={{ marginBottom: 16 }}
          actions={
            <Link href="/user-setup" className="btn btn-primary btn-sm">
              Reload to unlock
            </Link>
          }
        >
          The app is locked with your PIN. Reload the page and enter it to upload or edit.
        </Notice>
      )}

      <div role="tablist" aria-label="User setup sections" className="tabs" style={{ marginBottom: 20 }}>
        {TABS.map((tab, idx) => {
          const selected = activeTab === tab.key;
          const count = tab.key === 'quality' ? warnings.length : null;
          return (
            <button
              key={tab.key}
              id={`setup-tab-${tab.key}`}
              type="button"
              role="tab"
              className="tab"
              aria-selected={selected}
              aria-controls={`setup-panel-${tab.key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab.key)}
              onKeyDown={(e) => onTabKeyDown(e, idx)}
            >
              {tab.label}
              {count !== null && count > 0 && <span className="tab-count">{count}</span>}
            </button>
          );
        })}
      </div>

      <div className="fade-up" key={activeTab}>
        {activeTab === 'upload' && (
          <Panel id="setup-panel-upload" role="tabpanel" aria-labelledby="setup-tab-upload">
            <ExcelUploadDropzone onUploadSuccess={() => reload()} disabled={!canEdit} />
          </Panel>
        )}

        {activeTab === 'editor' && (
          <Panel id="setup-panel-editor" role="tabpanel" aria-labelledby="setup-tab-editor">
            <DataGridEditor onRecordUpdated={() => reload()} disabled={!canEdit} initialTable={searchParams.get('table') ?? undefined} />
          </Panel>
        )}

        {activeTab === 'assumptions' && (
          <div id="setup-panel-assumptions" role="tabpanel" aria-labelledby="setup-tab-assumptions" className="stack">
            <Panel>
              <ProfileAssumptionsForm disabled={!canEdit} />
            </Panel>
            <Panel>
              <SimulationStudio />
            </Panel>
          </div>
        )}

        {activeTab === 'workbook' && (
          <div id="setup-panel-workbook" role="tabpanel" aria-labelledby="setup-tab-workbook">
            <WorkbookAndSecurity onWorkbookChanged={() => reload()} />
          </div>
        )}

        {activeTab === 'quality' && (
          <Panel
            id="setup-panel-quality"
            role="tabpanel"
            aria-labelledby="setup-tab-quality"
            title="Data quality"
            subtitle="Notes raised while computing your figures. Errors mean a figure could not be trusted; warnings mean a value was reconciled; notes are informational."
          >
            <MasterSyncCheck canEdit={canEdit} />
            <InvestmentLinksPanel canEdit={canEdit} />
            {isLoading ? (
              <p className="caption" aria-busy="true">Loading…</p>
            ) : warnings.length === 0 ? (
              <Notice tone="positive">No data-quality notes. All figures reconciled cleanly.</Notice>
            ) : (
              SEVERITY_ORDER.filter((sev) => grouped[sev].length > 0).map((sev) => (
                <section key={sev} style={{ marginBottom: 20 }} aria-labelledby={`dq-${sev}`}>
                  <h3 id={`dq-${sev}`} className="label" style={{ marginBottom: 8, color: `var(--${SEVERITY_TONE[sev]})` }}>
                    {SEVERITY_LABEL[sev]} ({grouped[sev].length})
                  </h3>
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column' }}>
                    {grouped[sev].map((w, i) => (
                      <li key={`${w.code}-${i}`} className="kv-row" style={{ justifyContent: 'flex-start', alignItems: 'flex-start', gap: 12 }}>
                        <span className="caption-mono" style={{ flexShrink: 0, minWidth: 160 }}>{w.code}</span>
                        <span className="body-secondary">{w.message}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </Panel>
        )}
      </div>
    </AppShell>
  );
}

export default function UserSetupPage() {
  return (
    <Suspense fallback={null}>
      <UserSetupContent />
    </Suspense>
  );
}
