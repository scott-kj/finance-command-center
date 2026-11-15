'use client';

import { useMemo } from 'react';
import { AppShell } from '@/components/AppShell';
import { PageState } from '@/components/ui/PageState';
import { PageHeader, SectionHeader, Panel, Stat, StatStrip, Badge, Empty, type Tone, DataTable } from '@/components/ui/primitives';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { formatTHB, formatPct, formatDateSafe } from '@/components/ui/formatters';
import type { PortfolioSnapshot } from '@/domain/snapshot';
import type { InsurancePolicy, InsuranceStatus, InsuranceType } from '@/domain/types';

const COVERAGE_TYPES: InsuranceType[] = ['Life', 'Critical Illness', 'Health', 'Property', 'Motor'];
const TYPE_THAI: Record<InsuranceType, string> = {
  Life: 'ประกันชีวิต', Health: 'ประกันสุขภาพ', Property: 'ประกันทรัพย์สิน', 'Critical Illness': 'ประกันโรคร้ายแรง', Motor: 'ประกันรถยนต์',
};

function statusTone(status: InsuranceStatus): Tone {
  if (status === 'Active') return 'positive';
  if (status === 'Paid-Up') return 'info';
  if (status === 'Lapsed') return 'negative';
  return 'warning';
}

/** Coverage ratio → status text (ratio is a decimal or null). */
function coverageStatus(ratio: number | null): { text: string; tone: Tone } {
  if (ratio === null) return { text: '—', tone: 'neutral' };
  if (ratio >= 1) return { text: 'Covered', tone: 'positive' };
  if (ratio >= 0.5) return { text: 'Partially covered', tone: 'warning' };
  return { text: 'Under-insured', tone: 'negative' };
}

/** Premium burden → status text (decimal share of annual inflow). */
function burdenStatus(burden: number | null): { text: string; tone: Tone } {
  if (burden === null) return { text: '—', tone: 'neutral' };
  if (burden <= 0.08) return { text: 'Light (≤ 8% of inflow)', tone: 'positive' };
  if (burden <= 0.15) return { text: 'Moderate (8–15%)', tone: 'warning' };
  return { text: 'Heavy (> 15%)', tone: 'negative' };
}

export default function InsurancePage() {
  const { snapshot, insurancePolicies } = usePortfolio();
  return (
    <AppShell>
      <PageState>{snapshot && <InsuranceBody snapshot={snapshot} policies={insurancePolicies} />}</PageState>
    </AppShell>
  );
}

function InsuranceBody({ snapshot, policies }: { snapshot: PortfolioSnapshot; policies: InsurancePolicy[] }) {
  const ins = snapshot.insurance;
  const noPolicies = ins.activePolicies.length === 0;
  const noIncome = snapshot.cashflow.earnedIncome === 0;
  const gapUnknown = noPolicies && noIncome;

  const activeByType = useMemo(() => {
    const m = new Map<InsuranceType, InsurancePolicy[]>();
    for (const p of ins.activePolicies) m.set(p.type, [...(m.get(p.type) ?? []), p]);
    return m;
  }, [ins.activePolicies]);

  const sortedPolicies = useMemo(
    () => [...policies].sort((a, b) => (a.status === b.status ? a.maturityDate.localeCompare(b.maturityDate) : a.status === 'Active' ? -1 : b.status === 'Active' ? 1 : 0)),
    [policies],
  );

  const cov = coverageStatus(ins.coverageRatio);
  const burden = burdenStatus(ins.premiumBurden);
  const gapTone: Tone = gapUnknown ? 'neutral' : ins.coverageGap > 0 ? 'negative' : 'positive';

  return (
    <>
      <PageHeader
        title="Insurance & protection"
        thai="ความคุ้มครอง"
        subtitle={`${ins.activePolicies.length} active polic${ins.activePolicies.length === 1 ? 'y' : 'ies'} of ${policies.length} recorded`}
      />

      <StatStrip columns={4}>
        <Stat label="Life & critical illness cover" value={formatTHB(ins.lifeAndCICoverage)} size="lg" meta="Sum insured on active policies" />
        <Stat label="Coverage need" value={formatTHB(ins.coverageNeed)} size="lg" meta={`${ins.assumptions.incomeReplacementYears}× annual earned income + liabilities − liquid cash`} />
        <Stat label="Coverage gap" value={gapUnknown ? 'Not enough data' : formatTHB(ins.coverageGap)} size={gapUnknown ? 'sm' : 'lg'} tone={gapTone} meta={gapUnknown ? 'Add income and policies to estimate' : ins.coverageGap > 0 ? 'Need exceeds cover' : 'Need is fully covered'} />
        <Stat label="Coverage ratio" value={formatPct(ins.coverageRatio)} size="lg" badge={{ label: cov.text, tone: cov.tone }} meta="Cover ÷ need" />
      </StatStrip>

      <StatStrip columns={4} style={{ marginTop: 16 }}>
        <Stat label="Total annual premium" value={formatTHB(ins.totalAnnualPremium)} meta="Active policies" />
        <Stat label="Premium burden" value={formatPct(ins.premiumBurden)} badge={{ label: burden.text, tone: burden.tone }} meta="Annual premium ÷ annual inflow" />
        <Stat label="Tax-deductible premium" value={formatTHB(ins.taxDeductiblePremium)} meta="Flagged deductible in the Insurance sheet" />
        <Stat label="Property cover" value={formatTHB(ins.propertyCoverage)} meta={`${formatPct(ins.propertyCoverageRatio)} of real-estate market value`} />
      </StatStrip>

      <SectionHeader index="01" title="Coverage map" />
      <Panel className="fade-up" subtitle={<>Active policies by risk type · Health cover {formatTHB(ins.healthCoverage)}</>}>
        <div className="kpi-grid-5">
          {COVERAGE_TYPES.map((type) => {
            const list = activeByType.get(type) ?? [];
            const covered = list.length > 0;
            return (
              <div key={type} className={`tile${covered ? ' is-on' : ''}`}>
                <div className="t">{type}</div>
                <div className="th" lang="th">{TYPE_THAI[type]}</div>
                <div className="s">
                  <span className="status-dot" data-tone={covered ? 'positive' : 'neutral'} aria-hidden="true" />
                  {covered ? `Covered · ${list.length} polic${list.length === 1 ? 'y' : 'ies'}` : 'No active policy'}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {ins.expiringWithinMonths.length > 0 && (
        <Panel className="fade-up" variant="warning" style={{ marginTop: 16 }} title={`Maturing within 12 months (${ins.expiringWithinMonths.length})`}>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 'var(--fs-sm)', lineHeight: 1.8 }}>
            {ins.expiringWithinMonths.map((p) => (
              <li key={p.id}>
                <strong>{p.policyName}</strong> ({p.type}, {p.provider}) — matures <span className="mono">{formatDateSafe(p.maturityDate)}</span>
                {' · '}
                {p.monthsToMaturity <= 0 ? 'due now' : `${p.monthsToMaturity} month${p.monthsToMaturity === 1 ? '' : 's'} left`}
                {' · '}cover <span className="mono">{formatTHB(p.coverage)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <SectionHeader index="02" title="Policies" />
      <Panel
        className="fade-up"
        footer={<>Coverage need = {ins.assumptions.incomeReplacementYears}× annual earned income + total liabilities − liquid cash. Only Active and Paid-Up policies count toward cover and premiums.</>}
      >
        {sortedPolicies.length === 0 ? (
          <Empty>No insurance policies recorded. Upload the Insurance sheet or add rows in User Setup.</Empty>
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th scope="col">Policy</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
                <th scope="col" className="num">Coverage</th>
                <th scope="col" className="num">Annual premium</th>
                <th scope="col">Tax deductible</th>
                <th scope="col">Start</th>
                <th scope="col">Maturity</th>
              </tr>
            </thead>
            <tbody>
              {sortedPolicies.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="cell-primary">{p.policyName}</div>
                    <span className="cell-sub">{p.provider}{p.beneficiary ? ` · beneficiary ${p.beneficiary}` : ''}</span>
                  </td>
                  <td className="cell-secondary">{p.type}</td>
                  <td><Badge tone={statusTone(p.status)} dot>{p.status}</Badge></td>
                  <td className="num" style={{ fontWeight: 500 }}>{formatTHB(p.coverage)}</td>
                  <td className="num">{formatTHB(p.annualPremium)}</td>
                  <td className={p.taxDeductible ? 'text-positive' : 'cell-muted'}>{p.taxDeductible ? 'Yes' : 'No'}</td>
                  <td className="mono cell-secondary nowrap">{formatDateSafe(p.startDate)}</td>
                  <td className="mono cell-secondary nowrap">{formatDateSafe(p.maturityDate)}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Panel>
    </>
  );
}
