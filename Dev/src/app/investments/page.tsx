'use client';

import { useMemo } from 'react';
import { AppShell } from '@/components/AppShell';
import { PageState } from '@/components/ui/PageState';
import { PageHeader, SectionHeader, Stat, StatStrip } from '@/components/ui/primitives';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { formatTHB, formatTHBSigned, formatPct } from '@/components/ui/formatters';
import { AllocationPanel } from '@/components/investments/AllocationPanel';
import { HoldingsTable } from '@/components/investments/HoldingsTable';
import { EquityHoldingsTable } from '@/components/investments/EquityHoldingsTable';
import { WeightPanel } from '@/components/investments/WeightPanel';
import { IndustryPanel } from '@/components/investments/IndustryPanel';
import { DcaSchedulePanel, isGpfRow } from '@/components/investments/DcaSchedulePanel';
import { RetirementEstimate } from '@/components/investments/RetirementEstimate';
import { RetirementSimulator } from '@/components/investments/RetirementSimulator';
import type { PortfolioSnapshot } from '@/domain/snapshot';
import type { CanonicalAssetCategory, NormalizedAsset } from '@/domain/normalize';

const HOLDING_CATEGORIES: ReadonlySet<CanonicalAssetCategory> = new Set(['Investment', 'Gold', 'Retirement', 'Cooperative', 'Cash']);

const plTone = (v: number): 'positive' | 'negative' | 'default' => (v > 0 ? 'positive' : v < 0 ? 'negative' : 'default');

export default function InvestmentsPage() {
  const { snapshot, assets } = usePortfolio();
  return (
    <AppShell>
      <PageState>{snapshot && <InvestmentsBody snapshot={snapshot} assets={assets} />}</PageState>
    </AppShell>
  );
}

function InvestmentsBody({ snapshot, assets }: { snapshot: PortfolioSnapshot; assets: NormalizedAsset[] }) {
  const { projections, cashflow, balanceSheet, investments } = snapshot;

  const holdings = useMemo(
    () => assets.filter((a) => a.type === 'Asset' && HOLDING_CATEGORIES.has(a.category)).sort((a, b) => b.currentValue - a.currentValue),
    [assets],
  );
  const allocation = useMemo(
    () => balanceSheet.allocationExRealEstate.filter((s) => HOLDING_CATEGORIES.has(s.category)),
    [balanceSheet.allocationExRealEstate],
  );
  const dcaRows = useMemo(() => cashflow.ledger.filter((t) => t.type === 'Investment'), [cashflow.ledger]);
  const equityLinks = useMemo(() => investments.links.filter((l) => l.holding.section !== 'Cash'), [investments.links]);

  const totals = investments.totals;
  const invested = totals.funds + totals.stocks;
  const equityDca = equityLinks.reduce((s, l) => s + l.monthlyDca, 0);
  const gpfMonthly = dcaRows.filter(isGpfRow).reduce((s, t) => s + Math.abs(t.amount), 0);
  const retirementAsset = holdings.find((h) => h.category === 'Retirement') ?? null;
  const retirementName = retirementAsset ? retirementAsset.name : null;

  return (
    <>
      <PageHeader title="Investments" thai="สินทรัพย์ลงทุน" subtitle="Every non-property asset, the equity portfolio behind it, and where the retirement plan lands" />

      <StatStrip columns={5}>
        <Stat label="Liquid cash" value={formatTHB(balanceSheet.tiers.liquidCash)} size="lg" meta="Cash-category assets" />
        <Stat label="Semi-liquid holdings" value={formatTHB(balanceSheet.tiers.semiLiquid)} size="lg" meta="Investment, retirement, gold, cooperative" />
        <Stat
          label="Monthly investing"
          value={formatTHB(cashflow.dcaInvestments)}
          size="lg"
          tone="info"
          meta={`GPF ${formatTHB(gpfMonthly)} · DCA ${formatTHB(cashflow.dcaInvestments - gpfMonthly)} · ${dcaRows.length} row${dcaRows.length === 1 ? '' : 's'}`}
        />
        <Stat label="Savings rate" value={formatPct(cashflow.savingsRate)} size="lg" meta="(Surplus + investing) ÷ gross inflow" />
        <Stat
          label="Overall yield p.a."
          value={formatPct(balanceSheet.overallYield)}
          size="lg"
          tone={balanceSheet.overallYield !== null && balanceSheet.overallYield > 0 ? 'positive' : 'default'}
          meta={<>All assets incl. rental yield · ex-property <span className="mono">{formatPct(balanceSheet.holdingsYield)}</span></>}
        />
      </StatStrip>

      {/* ── 01 ─────────────────────────────────────────────── */}
      <SectionHeader index="01" title="Allocation by category" subtitle="Every non-property asset on the balance sheet and how it is split — filter the table by category" />
      <AllocationPanel allocation={allocation} totalExRealEstate={balanceSheet.totalAssetsExRealEstate} />
      <div className="fade-up" style={{ marginTop: 'var(--sp-4)' }}>
        <HoldingsTable holdings={holdings} investments={investments} />
      </div>

      {/* ── 02 ─────────────────────────────────────────────── */}
      <SectionHeader index="02" title="Stock, Equity & Fund" subtitle="Funds and stocks in the Investment Portfolio: cost, market value, unrealised P/L, weight and sector exposure" />
      <StatStrip columns={5} style={{ marginBottom: 'var(--sp-4)' }}>
        <Stat label="Invested" value={formatTHB(invested)} size="lg" meta={`${equityLinks.length} holding${equityLinks.length === 1 ? '' : 's'} · market value`} />
        <Stat label="Cost basis" value={formatTHB(totals.costThb)} size="lg" meta="Units × average cost × FX" />
        <Stat
          label="Unrealised P/L"
          value={formatTHBSigned(totals.unrealizedPlThb)}
          size="lg"
          tone={plTone(totals.unrealizedPlThb)}
          meta={`${totals.unrealizedPlPct > 0 ? '+' : ''}${formatPct(totals.unrealizedPlPct)} vs cost`}
        />
        <Stat
          label="Funds vs stocks"
          value={<>{formatPct(invested > 0 ? totals.funds / invested : null, 0)} <span className="text-tertiary">/</span> {formatPct(invested > 0 ? totals.stocks / invested : null, 0)}</>}
          size="lg"
          meta={`Funds ${formatTHB(totals.funds)} · Stocks ${formatTHB(totals.stocks)}`}
        />
        <Stat label="Monthly DCA" value={formatTHB(equityDca)} size="lg" tone="info" meta="Ledger rows matched to these holdings" />
      </StatStrip>
      <div className="fade-up">
        <EquityHoldingsTable links={equityLinks} investedValue={invested} />
      </div>
      <div className="grid-2 fade-up" style={{ marginTop: 'var(--sp-4)' }}>
        <WeightPanel links={equityLinks} investedValue={invested} />
        <IndustryPanel investments={investments} />
      </div>

      {/* ── 03 ─────────────────────────────────────────────── */}
      <SectionHeader index="03" title="Retirement projection" subtitle={`Where GPF and the DCA portfolio land in ${projections.horizonYears} years on today's data — then adjust the assumptions to see what changes`} />
      <RetirementEstimate projections={projections} retirementAssetName={retirementName} />
      <div className="fade-up" style={{ marginTop: 'var(--sp-4)' }}>
        <DcaSchedulePanel rows={dcaRows} total={cashflow.dcaInvestments} />
      </div>
      <div style={{ marginTop: 'var(--sp-4)' }}>
        <RetirementSimulator projections={projections} retirementAssetName={retirementName} />
      </div>
    </>
  );
}
