'use client';

import { useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { PageState, WarningStrip } from '@/components/ui/PageState';
import { PageHeader, SectionHeader, Panel, Stat, StatStrip, Badge, MeterRow, Segmented, Empty, type Tone, DataTable } from '@/components/ui/primitives';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { formatTHB, formatPct, formatMultiple } from '@/components/ui/formatters';
import { categoryColor } from '@/components/ui/chart-theme';
import type { CanonicalAssetCategory } from '@/domain/normalize';
import type { BalanceSheet } from '@/domain/engine';

const BS_WARNING_CODES = new Set(['PROPERTY_VALUE_MISMATCH', 'PROPERTY_WITHOUT_ASSET_ROW', 'DUPLICATE_PROPERTY_ASSET']);

function leverageBadge(ratio: number | null): { label: string; tone: Tone } {
  if (ratio === null) return { label: '—', tone: 'neutral' };
  if (ratio <= 0.5) return { label: 'Low leverage', tone: 'positive' };
  if (ratio <= 0.7) return { label: 'Moderate leverage', tone: 'warning' };
  return { label: 'High leverage', tone: 'negative' };
}

function concentrationBadge(hhi: number): { label: string; tone: Tone } {
  if (hhi >= 0.5) return { label: 'Concentrated', tone: 'warning' };
  if (hhi >= 0.25) return { label: 'Moderately concentrated', tone: 'info' };
  return { label: 'Diversified', tone: 'positive' };
}

function runwayBadge(months: number | null): { label: string; tone: Tone } {
  if (months === null) return { label: '—', tone: 'neutral' };
  if (months >= 6) return { label: 'Comfortable', tone: 'positive' };
  if (months >= 3) return { label: 'Adequate', tone: 'warning' };
  return { label: 'Thin', tone: 'negative' };
}

function formatMonths(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(1)} mo`;
}

interface AssetRow {
  id: string;
  name: string;
  category: CanonicalAssetCategory;
  value: number;
  source: 'asset' | 'property';
  note?: string;
}

export default function AssetAndLiabilityPage() {
  return (
    <AppShell>
      <PageState>
        <BalanceSheetBody />
      </PageState>
    </AppShell>
  );
}

function BalanceSheetBody() {
  const { snapshot } = usePortfolio();
  const bs: BalanceSheet | undefined = snapshot?.balanceSheet;
  const [tab, setTab] = useState<'all' | CanonicalAssetCategory>('all');

  const warnings = useMemo(() => (bs?.warnings ?? []).filter((w) => BS_WARNING_CODES.has(w.code)), [bs]);

  // Asset rows for the ledger: asset-sheet rows, with income properties carried at the Properties value (the balance-sheet basis).
  const assetRows = useMemo<AssetRow[]>(() => {
    if (!snapshot || !bs) return [];
    const byAssetId = new Map(bs.reconciledProperties.filter((r) => r.assetId).map((r) => [r.assetId as string, r] as const));
    const rows: AssetRow[] = [];
    for (const a of snapshot.rows.assets) {
      if (a.type !== 'Asset') continue;
      const rec = byAssetId.get(a.id);
      if (rec) {
        rows.push({ id: a.id, name: a.name, category: 'Real Estate', value: rec.propertyValue, source: 'property', note: rec.assetValue !== null && Math.abs(rec.assetValue - rec.propertyValue) > 0.5 ? `Asset sheet shows ${formatTHB(rec.assetValue)}; Properties value used` : 'Valued from Properties sheet' });
      } else {
        rows.push({ id: a.id, name: a.name, category: a.category, value: a.currentValue, source: 'asset', note: a.rawCategory !== a.category ? `Listed as “${a.rawCategory}”` : undefined });
      }
    }
    for (const r of bs.reconciledProperties) {
      if (r.assetId) continue;
      const p = snapshot.rows.properties.find((x) => x.id === r.propertyId);
      rows.push({ id: `prop-${r.propertyId}`, name: p ? `${p.name} (Unit ${p.unitNumber})` : r.propertyId, category: 'Real Estate', value: r.propertyValue, source: 'property', note: 'No Assets row; valued from Properties sheet' });
    }
    return rows.sort((x, y) => y.value - x.value);
  }, [snapshot, bs]);

  const visibleRows = useMemo(() => (tab === 'all' ? assetRows : assetRows.filter((r) => r.category === tab)), [assetRows, tab]);

  if (!snapshot || !bs) return null;

  const leverage = leverageBadge(bs.debtToAssetRatio);
  const concentration = concentrationBadge(bs.hhi);
  const runway = runwayBadge(snapshot.liquidRunwayMonths);
  const activeSlice = tab === 'all' ? null : bs.allocation.find((s) => s.category === tab) ?? null;
  const netWorthTone: Tone = bs.netWorth > 0 ? 'positive' : bs.netWorth < 0 ? 'negative' : 'default';

  return (
    <>
      <PageHeader title="Balance sheet" thai="สินทรัพย์และหนี้สิน" subtitle="Properties at market value + other assets − liabilities" />

      <WarningStrip warnings={warnings} />

      <StatStrip columns={4}>
        <Stat label="Total assets" value={formatTHB(bs.totalAssets)} size="lg" meta={`${bs.allocation.length} categor${bs.allocation.length === 1 ? 'y' : 'ies'} · ${assetRows.length} holding${assetRows.length === 1 ? '' : 's'}`} />
        <Stat label="Total liabilities" value={formatTHB(bs.totalLiabilities)} size="lg" tone="negative" meta={`${bs.liabilities.length} liabilit${bs.liabilities.length === 1 ? 'y' : 'ies'}`} />
        <Stat label="Net worth" value={formatTHB(bs.netWorth)} size="lg" tone={netWorthTone} meta="Assets − liabilities" />
        <Stat label="Liquid runway" value={formatMonths(snapshot.liquidRunwayMonths)} size="lg" badge={runway} meta={snapshot.liquidRunwayMonths === null ? 'Needs monthly outflow from the ledger' : `Cash ${formatTHB(bs.tiers.liquidCash)} ÷ monthly outflow`} />
      </StatStrip>

      <StatStrip columns={4} style={{ marginTop: 16 }}>
        <Stat label="Debt-to-asset" value={formatPct(bs.debtToAssetRatio)} badge={leverage} meta="Liabilities ÷ total assets" />
        <Stat label="Equity multiplier" value={formatMultiple(bs.equityMultiplier)} meta={bs.equityMultiplier === null ? 'Not defined when net worth ≤ 0' : 'Total assets ÷ net worth'} />
        <Stat label="Category concentration (HHI)" value={bs.hhi.toFixed(2)} badge={concentration} meta={bs.concentration.category ? `Top: ${bs.concentration.category} at ${formatPct(bs.concentration.weight)}` : 'No assets'} />
        <Stat label="Weighted avg cost of debt" value={formatPct(bs.weightedAvgCostOfDebt, 2)} tone="negative" meta={bs.weightedAvgCostOfDebt === null ? 'No interest-bearing liabilities' : 'Balance-weighted, interest-bearing only'} />
      </StatStrip>

      <SectionHeader index="01" title="Liquidity tiers" />
      <StatStrip columns={3}>
        <Stat label="Liquid cash" value={formatTHB(bs.tiers.liquidCash)} meta="Cash and bank deposits" />
        <Stat label="Semi-liquid" value={formatTHB(bs.tiers.semiLiquid)} meta="Investments, retirement, gold, cooperative, other" />
        <Stat label="Illiquid" value={formatTHB(bs.tiers.illiquid)} meta="Real estate at market value" />
      </StatStrip>

      <SectionHeader index="02" title="Allocation by category" />
      <Panel className="fade-up">
        {bs.allocation.length === 0 ? (
          <div className="caption">No assets recorded yet.</div>
        ) : (
          bs.allocation.map((s) => (
            <MeterRow
              key={s.category}
              label={<>{s.category} <span className="text-tertiary">· {s.count} item{s.count === 1 ? '' : 's'}</span></>}
              value={<>{formatTHB(s.value)} <span className="text-tertiary" style={{ display: 'inline-block', minWidth: 56, textAlign: 'right' }}>{formatPct(s.weight)}</span></>}
              percent={s.weight * 100}
              color={categoryColor(s.category)}
              swatch
            />
          ))
        )}
      </Panel>

      <SectionHeader index="03" title="Assets" />
      <Panel
        className="fade-up"
        title={activeSlice ? `${activeSlice.category}: ${formatTHB(activeSlice.value)}` : `All assets: ${formatTHB(bs.totalAssets)}`}
        subtitle={activeSlice ? `${formatPct(activeSlice.weight)} of total assets · ${activeSlice.count} item${activeSlice.count === 1 ? '' : 's'}` : `${assetRows.length} holding${assetRows.length === 1 ? '' : 's'} across ${bs.allocation.length} categories`}
        actions={
          <Segmented
            ariaLabel="Asset category"
            value={tab}
            onChange={setTab}
            options={[{ id: 'all' as const, label: 'All' }, ...bs.allocation.map((s) => ({ id: s.category, label: `${s.category} · ${formatPct(s.weight, 0)}` }))]}
          />
        }
      >
        {visibleRows.length === 0 ? (
          <Empty>No assets in this category.</Empty>
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Category</th>
                <th scope="col" className="num">Value</th>
                <th scope="col">Basis</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((r) => (
                <tr key={r.id}>
                  <td className="cell-primary">{r.name}</td>
                  <td><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }} className="cell-secondary"><span className="swatch" style={{ background: categoryColor(r.category) }} aria-hidden="true" />{r.category}</span></td>
                  <td className="num" style={{ fontWeight: 500 }}>{formatTHB(r.value)}</td>
                  <td className="cell-muted">{r.note ?? (r.source === 'asset' ? 'Asset sheet value' : 'Properties sheet')}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Panel>

      <SectionHeader index="04" title="Liabilities" />
      <Panel className="fade-up" title={`Total liabilities: ${formatTHB(bs.totalLiabilities)}`} subtitle={`${bs.liabilities.length} facilit${bs.liabilities.length === 1 ? 'y' : 'ies'} · weighted average cost ${formatPct(bs.weightedAvgCostOfDebt, 2)}`}>
        {bs.liabilities.length === 0 ? (
          <Empty>No liabilities recorded.</Empty>
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Category</th>
                <th scope="col" className="num">Balance</th>
                <th scope="col" className="num">Interest rate</th>
              </tr>
            </thead>
            <tbody>
              {bs.liabilities.map((l) => (
                <tr key={l.id}>
                  <td className="cell-primary">{l.name}</td>
                  <td><Badge tone="neutral">{l.category}</Badge></td>
                  <td className="num" style={{ fontWeight: 500, color: 'var(--negative)' }}>{formatTHB(l.balance)}</td>
                  <td className="num cell-secondary">{l.interestRate > 0 ? formatPct(l.interestRate, 2) : '—'}</td>
                </tr>
              ))}
              <tr className="is-total">
                <td>Total</td>
                <td />
                <td className="num" style={{ color: 'var(--negative)' }}>{formatTHB(bs.totalLiabilities)}</td>
                <td className="num cell-secondary">{formatPct(bs.weightedAvgCostOfDebt, 2)} avg</td>
              </tr>
            </tbody>
          </DataTable>
        )}
      </Panel>
    </>
  );
}
