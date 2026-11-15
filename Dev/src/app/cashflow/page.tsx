'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { PageState, WarningStrip } from '@/components/ui/PageState';
import { PageHeader, SectionHeader, Panel, Stat, StatStrip, Badge, KV, MeterRow, Segmented, Empty, type Tone, DataTable } from '@/components/ui/primitives';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { formatTHB, formatPct, formatMultiple, formatDateSafe } from '@/components/ui/formatters';
import type { PortfolioSnapshot } from '@/domain/snapshot';
import type { Transaction, TransactionType } from '@/domain/types';

const CASHFLOW_WARNING_CODES = new Set(['LEDGER_RENT_MISMATCH', 'LEDGER_MORTGAGE_MISMATCH', 'MULTI_MONTH_LEDGER', 'CARRIED_RECURRING_ROWS']);

const ROLE_META: Record<NonNullable<Transaction['scheduleRole']>, { label: string; tone: Tone; title: string }> = {
  current: { label: 'This month', tone: 'positive', title: 'Dated in the reference month — counted in the schedule' },
  carried: { label: 'Carried forward', tone: 'info', title: 'Recurring row from an earlier month with no newer entry — counted' },
  derived: { label: 'From Properties', tone: 'info', title: 'Generated from the Properties sheet (monthly_rent / monthly_mortgage) — counted' },
  superseded: { label: 'Superseded', tone: 'warning', title: 'Rent/mortgage row replaced by the Properties sheet — not counted' },
  ignored: { label: 'Not in schedule', tone: 'negative', title: 'Non-recurring row from an earlier month — not counted' },
};
const COUNTED = new Set<Transaction['scheduleRole']>(['current', 'carried', 'derived']);
const TYPE_FILTERS: Array<{ id: 'all' | TransactionType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'Income', label: 'Income' },
  { id: 'Expense', label: 'Expense' },
  { id: 'Investment', label: 'Investment' },
  { id: 'Transfer', label: 'Transfer' },
];

/** "2026-08" → "August 2026" (display only). */
function monthLabel(referenceMonth: string | null): string {
  if (!referenceMonth) return 'no ledger month';
  const [y, m] = referenceMonth.split('-').map(Number);
  if (!y || !m) return referenceMonth;
  return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

function typeTone(type: TransactionType): Tone {
  if (type === 'Income') return 'positive';
  if (type === 'Expense') return 'negative';
  if (type === 'Investment') return 'info';
  return 'neutral';
}

function amountCell(t: Transaction): { text: string; tone: Tone } {
  const abs = formatTHB(Math.abs(t.amount));
  if (t.type === 'Income') return { text: `+${abs}`, tone: 'positive' };
  if (t.type === 'Expense') return { text: `−${abs}`, tone: 'negative' };
  if (t.type === 'Investment') return { text: `−${abs}`, tone: 'info' };
  return { text: abs, tone: 'default' };
}

export default function CashFlowPage() {
  const { snapshot } = usePortfolio();
  return (
    <AppShell>
      <PageState>{snapshot && <CashFlowBody snapshot={snapshot} />}</PageState>
    </AppShell>
  );
}

function CashFlowBody({ snapshot }: { snapshot: PortfolioSnapshot }) {
  const cf = snapshot.cashflow;
  const ledger = cf.ledger;

  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showExcluded, setShowExcluded] = useState(false);

  const categories = useMemo(() => Array.from(new Set(ledger.map((t) => String(t.category)))).sort(), [ledger]);

  const filtered = useMemo(
    () => ledger.filter((t) => (showExcluded || COUNTED.has(t.scheduleRole)) && (typeFilter === 'all' || t.type === typeFilter) && (categoryFilter === 'all' || String(t.category) === categoryFilter)),
    [ledger, typeFilter, categoryFilter, showExcluded],
  );
  const excludedCount = cf.scheduleCounts.superseded + cf.scheduleCounts.ignored;

  const relevantWarnings = cf.warnings.filter((w) => CASHFLOW_WARNING_CODES.has(w.code));
  const surplusTone: Tone = cf.liquidSurplus > 0 ? 'positive' : cf.liquidSurplus < 0 ? 'negative' : 'default';
  const surplusStatus = cf.liquidSurplus > 0 ? 'Positive' : cf.liquidSurplus < 0 ? 'Deficit' : 'Break-even';

  return (
    <>
      <PageHeader
        title="Monthly cash flow"
        thai="กระแสเงินสดรายเดือน"
        subtitle={
          <>
            Schedule for {monthLabel(cf.referenceMonth)} · {cf.scheduleCounts.current} row{cf.scheduleCounts.current === 1 ? '' : 's'} dated this month
            {cf.scheduleCounts.carried > 0 ? ` · ${cf.scheduleCounts.carried} recurring carried forward` : ''} · rent &amp; mortgage from the Properties sheet
          </>
        }
        actions={
          <Link href="/user-setup?tab=records&table=transactions" className="btn btn-ghost">
            Edit monthly ledger <span className="arrow" aria-hidden="true">→</span>
          </Link>
        }
      />

      <WarningStrip warnings={relevantWarnings} />

      {/* Waterfall: inflow → outflow → DCA → surplus */}
      <StatStrip columns={4}>
        <Stat label={<><span className="section-index">1</span> Gross inflow</>} value={`+${formatTHB(cf.grossInflow)}`} tone="positive" meta="Earned income + contract rent" />
        <Stat label={<><span className="section-index">2</span> Gross outflow</>} value={`−${formatTHB(cf.grossOutflow)}`} tone="negative" meta="Living + insurance + other + mortgage" />
        <Stat label={<><span className="section-index">3</span> DCA investments</>} value={`−${formatTHB(cf.dcaInvestments)}`} tone="info" meta="Capital retained, not spent" />
        <Stat label={<><span className="section-index">4</span> Liquid surplus</>} value={formatTHB(cf.liquidSurplus)} tone={surplusTone} size="lg" meta={`${surplusStatus} · ${formatPct(cf.liquidSurplusRate)} of inflow`} />
      </StatStrip>

      <StatStrip columns={2} style={{ marginTop: 16 }}>
        <Stat label="Savings rate" value={formatPct(cf.savingsRate)} meta="(Liquid surplus + DCA) ÷ gross inflow" />
        <Stat label="Liquid surplus rate" value={formatPct(cf.liquidSurplusRate)} tone={surplusTone} meta="Liquid surplus ÷ gross inflow" />
      </StatStrip>

      {/* Income engines + expense breakdown */}
      <SectionHeader index="01" title="Composition" />
      <div className="grid-2 fade-up">
        <Panel
          title={`Income engines (${cf.incomeLines.length})`}
          subtitle={<>Salary {formatTHB(cf.salaryIncome)} · Side {formatTHB(cf.sideIncome)} · Other {formatTHB(cf.otherEarnedIncome)} · Rent {formatTHB(cf.grossRentalRevenue)}</>}
        >
          {cf.incomeLines.length === 0 ? (
            <div className="caption" style={{ padding: '12px 0' }}>No income rows in the reference month.</div>
          ) : (
            cf.incomeLines.map((line, i) => (
              <MeterRow key={`${line.category}-${i}`} label={line.category} value={<>{formatTHB(line.amount)} <span className="text-tertiary">· {formatPct(line.share)}</span></>} percent={line.share * 100} tone="positive" />
            ))
          )}
          <KV k="Gross inflow" v={`+${formatTHB(cf.grossInflow)}`} tone="positive" total />
        </Panel>

        <Panel
          title={`Expense breakdown (${cf.expenseLines.length})`}
          subtitle={<>Living {formatTHB(cf.livingExpenses)} · Insurance {formatTHB(cf.insuranceExpenses)} · Other {formatTHB(cf.otherExpenses)} · Mortgage {formatTHB(cf.mortgageExpense)}</>}
        >
          {cf.expenseLines.length === 0 ? (
            <div className="caption" style={{ padding: '12px 0' }}>No expense rows in the reference month.</div>
          ) : (
            cf.expenseLines.map((line, i) => (
              <MeterRow key={`${line.category}-${i}`} label={line.category} value={<>{formatTHB(line.amount)} <span className="text-tertiary">· {formatPct(line.share)}</span></>} percent={line.share * 100} tone="negative" />
            ))
          )}
          <KV k="Gross outflow" v={`−${formatTHB(cf.grossOutflow)}`} tone="negative" total />
        </Panel>
      </div>

      {/* Real estate contribution */}
      <SectionHeader index="02" title="Real estate contribution">
        <Link href="/portfolio" className="btn btn-ghost btn-sm">
          Open real estate dashboard <span className="arrow" aria-hidden="true">→</span>
        </Link>
      </SectionHeader>
      <StatStrip columns={3}>
        <Stat label="Contract rent" value={`+${formatTHB(cf.grossRentalRevenue)}`} tone="positive" meta={`From the Properties sheet (${snapshot.rows.properties.length} unit${snapshot.rows.properties.length === 1 ? '' : 's'})`} />
        <Stat label="Mortgage expense" value={`−${formatTHB(cf.mortgageExpense)}`} tone="negative" meta={`Gross rent coverage ${formatMultiple(snapshot.realEstate.grossRentCoverage)}`} />
        <Stat
          label="Net rental cash flow"
          value={`${cf.netRentalCashFlow >= 0 ? '+' : '−'}${formatTHB(Math.abs(cf.netRentalCashFlow))}`}
          tone={cf.netRentalCashFlow >= 0 ? 'positive' : 'negative'}
          meta={cf.netRentalCashFlow >= 0 ? 'Rent covers mortgage' : 'Mortgage exceeds rent'}
        />
      </StatStrip>

      {/* Ledger */}
      <SectionHeader index="03" title="Transaction ledger" />
      <Panel
        className="fade-up"
        title={`${filtered.length} of ${ledger.length} rows`}
        subtitle={
          <>
            Every ledger row is tagged with how the schedule treats it. Totals above use only the counted rows.
            {excludedCount > 0 && (
              <>
                {' '}
                <button type="button" onClick={() => setShowExcluded((v) => !v)} className="btn btn-link" style={{ fontSize: 'inherit' }} aria-pressed={showExcluded}>
                  {showExcluded ? 'Hide' : 'Show'} {excludedCount} excluded row{excludedCount === 1 ? '' : 's'}
                </button>
              </>
            )}
          </>
        }
        actions={
          <>
            <Segmented
              ariaLabel="Filter by transaction type"
              value={typeFilter}
              onChange={setTypeFilter}
              options={TYPE_FILTERS.map((f) => ({ id: f.id, label: f.label, count: f.id === 'all' ? ledger.length : ledger.filter((t) => t.type === f.id).length }))}
            />
            <div className="field field--inline">
              <label htmlFor="ledger-category" className="field-label">Category</label>
              <select id="ledger-category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} style={{ minHeight: 36 }}>
                <option value="all">All categories</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </>
        }
        flush
      >
        {ledger.length === 0 ? (
          <Empty>No transactions yet. Upload the Transactions sheet or add rows in User Setup.</Empty>
        ) : filtered.length === 0 ? (
          <Empty>No rows match the selected filters.</Empty>
        ) : (
          <DataTable style={{ maxHeight: 520, border: 'none', borderTop: '1px solid var(--border)', borderRadius: '0 0 var(--r-lg) var(--r-lg)', marginTop: 16 }}>
            <thead>
              <tr>
                <th scope="col">Description</th>
                <th scope="col">Category</th>
                <th scope="col">Type</th>
                <th scope="col" className="num">Amount</th>
                <th scope="col">Date</th>
                <th scope="col">In schedule</th>
                <th scope="col">Account / notes</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => {
                const a = amountCell(t);
                const role = t.scheduleRole ? ROLE_META[t.scheduleRole] : null;
                const counted = COUNTED.has(t.scheduleRole);
                return (
                  <tr key={t.id} className={counted ? undefined : 'is-dim'}>
                    <td className="cell-primary">
                      {t.description}
                      {t.recurring && <Badge tone="neutral" style={{ marginLeft: 6 }}>Recurring</Badge>}
                    </td>
                    <td className="cell-secondary">{t.category}</td>
                    <td><Badge tone={typeTone(t.type)}>{t.type}</Badge></td>
                    <td className="num" data-tone={a.tone} style={{ fontWeight: 500, color: a.tone === 'default' ? undefined : 'var(--tone)' }}>{a.text}</td>
                    <td className="mono cell-muted nowrap">{formatDateSafe(t.date)}</td>
                    <td>
                      {role && <Badge tone={role.tone} title={role.title}>{role.label}</Badge>}
                      {t.scheduleRole === 'superseded' && t.supersededBy !== undefined && (
                        <span className="cell-sub">Schedule uses {formatTHB(t.supersededBy)} from Properties</span>
                      )}
                    </td>
                    <td className="cell-muted" style={{ maxWidth: 240 }}>{t.notes || t.account || '—'}</td>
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
