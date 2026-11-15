'use client';

import { useMemo } from 'react';
import { AppShell } from '@/components/AppShell';
import { PageState, WarningStrip } from '@/components/ui/PageState';
import { PageHeader, SectionHeader, Panel, Stat, StatStrip, Meter, Empty, DataTable } from '@/components/ui/primitives';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { formatTHB, formatPct } from '@/components/ui/formatters';
import { THAI_PIT_BRACKETS } from '@/domain/engine';
import type { PortfolioSnapshot } from '@/domain/snapshot';

function ceilingLabel(v: number): string {
  return Number.isFinite(v) ? formatTHB(v) : 'no ceiling';
}

export default function TaxPlanningPage() {
  const { snapshot } = usePortfolio();
  return (
    <AppShell>
      <PageState>{snapshot && <TaxBody snapshot={snapshot} />}</PageState>
    </AppShell>
  );
}

function TaxBody({ snapshot }: { snapshot: PortfolioSnapshot }) {
  const tax = snapshot.tax;
  const yearLabel = tax.taxYear !== null ? `tax year ${tax.taxYear} (BE)` : 'tax year not set';

  const deductions = useMemo(() => [...tax.deductions].sort((a, b) => b.headroom - a.headroom), [tax.deductions]);

  const ladder: Array<{ label: string; value: string; kind: 'add' | 'sub' | 'total' | 'result'; note?: string }> = [
    { label: 'Employment income (annual)', value: formatTHB(tax.assessableEmploymentIncome), kind: 'add', note: 'Earned income × 12 · Section 40(1)/(2)' },
    { label: 'Rental income (annual)', value: formatTHB(tax.assessableRentalIncome), kind: 'add', note: 'Contract rent × 12 · Section 40(5)' },
    { label: 'Total assessable income', value: formatTHB(tax.totalAssessableIncome), kind: 'total' },
    { label: 'Employment expense deduction', value: `− ${formatTHB(tax.employmentExpenseDeduction)}`, kind: 'sub', note: '50% of employment income, capped' },
    { label: 'Rental expense deduction', value: `− ${formatTHB(tax.rentalExpenseDeduction)}`, kind: 'sub', note: '30% standard expense on rental income' },
    { label: 'Allowances claimed', value: `− ${formatTHB(tax.allowancesClaimed)}`, kind: 'sub', note: `${tax.deductions.length} deduction row${tax.deductions.length === 1 ? '' : 's'} for this tax year` },
    { label: 'Net taxable income', value: formatTHB(tax.netTaxableIncome), kind: 'total' },
    { label: 'Estimated tax', value: formatTHB(tax.estimatedTax), kind: 'result', note: `Progressive schedule · effective ${formatPct(tax.effectiveRate)}` },
  ];

  return (
    <>
      <PageHeader
        title="Estimated personal income tax"
        thai="ภาษีเงินได้บุคคลธรรมดา"
        subtitle={`Estimate for ${yearLabel} · annualised from the monthly schedule and the Tax_Deductions sheet`}
      />

      <WarningStrip warnings={tax.warnings} />

      <StatStrip columns={4}>
        <Stat label="Estimated tax" value={formatTHB(tax.estimatedTax)} size="lg" meta={`Estimated · ${yearLabel}`} />
        <Stat label="Estimated effective rate" value={formatPct(tax.effectiveRate)} size="lg" meta="Tax ÷ total assessable income" />
        <Stat label="Marginal rate" value={formatPct(tax.marginalRate, 0)} size="lg" meta={`Bracket ceiling ${ceilingLabel(tax.bracketCeiling)}`} />
        <Stat
          label="Allowance headroom"
          value={formatTHB(tax.allowanceHeadroom)}
          size="lg"
          tone={tax.allowanceHeadroom > 0 ? 'info' : 'default'}
          meta={tax.allowanceHeadroom > 0 ? 'Unused deduction capacity' : tax.deductions.length === 0 ? 'No deduction rows for this year' : 'All ceilings reached'}
        />
      </StatStrip>

      <SectionHeader index="01" title="Computation" />
      <div className="grid-2 fade-up">
        <Panel title="Computation ladder" subtitle="Income → expenses → allowances → taxable → tax (estimated)">
          {ladder.map((row) => {
            const isTotal = row.kind === 'total' || row.kind === 'result';
            const cls = row.kind === 'result' ? 'ladder-row ladder-row--total ladder-row--result' : isTotal ? 'ladder-row ladder-row--total' : 'ladder-row';
            return (
              <div key={row.label} className={cls}>
                <span className="k">
                  {row.label}
                  {row.note && <small>{row.note}</small>}
                </span>
                <span className="v" style={{ color: row.kind === 'sub' ? 'var(--negative)' : undefined }}>{row.value}</span>
              </div>
            );
          })}
        </Panel>

        <Panel
          title="Bracket position"
          subtitle={<>Net taxable {formatTHB(tax.netTaxableIncome)} · marginal {formatPct(tax.marginalRate, 0)} · {Number.isFinite(tax.roomToNextBracket) ? `${formatTHB(tax.roomToNextBracket)} of room before the next bracket` : 'top bracket'}</>}
          footer="Revenue Department progressive schedule. Figures are estimates for planning, not a filing."
        >
          <div className="data-table-wrap">
            <table className="data-table data-table--compact" style={{ minWidth: 320 }}>
              <thead>
                <tr>
                  <th scope="col">Net taxable up to</th>
                  <th scope="col" className="num">Rate</th>
                  <th scope="col">Position</th>
                </tr>
              </thead>
              <tbody>
                {THAI_PIT_BRACKETS.map((b, i) => {
                  const isCurrent = b.upTo === tax.bracketCeiling;
                  const floor = i === 0 ? 0 : THAI_PIT_BRACKETS[i - 1].upTo;
                  const passed = tax.netTaxableIncome > b.upTo;
                  return (
                    <tr key={b.upTo} className={isCurrent ? 'is-highlight' : passed ? undefined : 'is-dim'}>
                      <td className="mono" style={{ fontWeight: isCurrent ? 500 : 400 }}>
                        {Number.isFinite(b.upTo) ? formatTHB(b.upTo) : `Above ${formatTHB(floor)}`}
                      </td>
                      <td className="num" style={{ fontWeight: isCurrent ? 600 : 400, color: isCurrent ? 'var(--accent)' : undefined }}>{formatPct(b.rate, 0)}</td>
                      <td className="cell-muted" style={{ color: isCurrent ? 'var(--accent)' : undefined }}>
                        {isCurrent ? '◂ Current marginal bracket' : passed ? 'Fully used' : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <SectionHeader index="02" title={`Deductions utilisation · ${yearLabel}`} />
      <Panel className="fade-up" footer="Used = min(amount, ceiling). Headroom = ceiling − amount. Rows with headroom are highlighted.">
        {deductions.length === 0 ? (
          <Empty>No Tax_Deductions rows for this tax year. The estimate above uses zero allowances.</Empty>
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Category</th>
                <th scope="col" className="num">Amount</th>
                <th scope="col" className="num">Ceiling</th>
                <th scope="col" className="num">Used</th>
                <th scope="col" className="num">Headroom</th>
                <th scope="col" style={{ minWidth: 160 }}>Utilisation</th>
                <th scope="col">Claimed</th>
              </tr>
            </thead>
            <tbody>
              {deductions.map((d) => {
                const hasRoom = d.headroom > 0;
                const pct = formatPct(d.utilisation, 0);
                return (
                  <tr key={d.id} className={hasRoom ? 'is-highlight' : undefined}>
                    <td>
                      <div className="cell-primary">{d.item}</div>
                      {d.documentRef && <span className="cell-sub">Ref {d.documentRef}</span>}
                    </td>
                    <td className="cell-secondary">{d.category}</td>
                    <td className="num">{formatTHB(d.amount)}</td>
                    <td className="num cell-secondary">{formatTHB(d.maxDeductible)}</td>
                    <td className="num" style={{ fontWeight: 500 }}>{formatTHB(d.used)}</td>
                    <td className="num" style={{ fontWeight: 500, color: hasRoom ? 'var(--accent)' : 'var(--text-tertiary)' }}>
                      {hasRoom ? formatTHB(d.headroom) : 'At ceiling'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Meter percent={d.utilisation === null ? null : d.utilisation * 100} tone={hasRoom ? 'info' : 'positive'} label={`${d.item}: ${pct} of ceiling used`} />
                        <span className="mono" style={{ fontSize: 'var(--fs-xs)', minWidth: 40, textAlign: 'right' }}>{pct}</span>
                      </div>
                    </td>
                    <td className={d.claimed ? 'text-positive' : 'cell-muted'}>{d.claimed ? 'Claimed' : 'Not yet'}</td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
      </Panel>
    </>
  );
}
