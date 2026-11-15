'use client';

import { useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { formatTHB, formatTHBSigned, formatTHBOrDash, formatPct, formatMultiple } from '@/components/ui/formatters';
import RentalRevenueChart from '@/components/portfolio/RentalRevenueChart';
import PropertyKPIBar, { dscrBadge, ltvBadge } from '@/components/portfolio/PropertyKPIBar';
import DataSourceBadge from '@/components/ui/DataSourceBadge';
import { PageState, WarningStrip } from '@/components/ui/PageState';
import { PageHeader, SectionHeader, Panel, Badge, KV, Meter, Empty, type Tone, DataTable } from '@/components/ui/primitives';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import type { UnitMetrics } from '@/domain/engine';
import type { NormalizedRentalFee } from '@/domain/normalize';

const RE_WARNING_CODES = new Set(['ORPHAN_RENTAL_FEES', 'COLLECTION_VS_CONTRACT', 'RE_WEIGHTS_NOT_NORMALISED', 'PROPERTY_VALUE_MISMATCH', 'DUPLICATE_PROPERTY_ASSET', 'LEDGER_RENT_MISMATCH', 'LEDGER_MORTGAGE_MISMATCH']);

type FeeStatus = NormalizedRentalFee['status'];

function statusTone(status: FeeStatus | null): Tone {
  switch (status) {
    case 'Paid': return 'positive';
    case 'Partial': return 'warning';
    case 'Pending': return 'info';
    case 'Vacant': return 'negative';
    default: return 'neutral';
  }
}

function propertyStatusTone(status: UnitMetrics['property']['status']): Tone {
  return status === 'Rented' ? 'positive' : status === 'Vacant' ? 'negative' : 'info';
}

export default function PortfolioPage() {
  return (
    <AppShell>
      <PageState>
        <PortfolioBody />
      </PageState>
    </AppShell>
  );
}

function PortfolioBody() {
  const { snapshot } = usePortfolio();
  const re = snapshot?.realEstate;
  const units = useMemo(() => re?.units ?? [], [re]);
  const warnings = useMemo(() => (snapshot?.warnings ?? []).filter((w) => RE_WARNING_CODES.has(w.code)), [snapshot]);

  const [selectedUnit, setSelectedUnit] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  // Flat record list (already joined to properties by the engine)
  const allRecords = useMemo(
    () => units.flatMap((u) => u.collections.records.map((r) => ({ record: r, unit: u }))),
    [units],
  );
  const unitOptions = useMemo(() => units.filter((u) => u.collections.records.length > 0), [units]);
  const yearOptions = useMemo(
    () => Array.from(new Set(allRecords.map(({ record }) => record.period.slice(0, 4)))).sort().reverse(),
    [allRecords],
  );

  const filteredRecords = useMemo(() => {
    return allRecords
      .filter(({ record, unit }) => {
        if (selectedUnit !== 'all' && unit.property.id !== selectedUnit) return false;
        if (selectedYear !== 'all' && !record.period.startsWith(selectedYear)) return false;
        return true;
      })
      .sort((a, b) => (sortOrder === 'desc'
        ? b.record.period.localeCompare(a.record.period) || a.unit.property.name.localeCompare(b.unit.property.name)
        : a.record.period.localeCompare(b.record.period) || a.unit.property.name.localeCompare(b.unit.property.name)));
  }, [allRecords, selectedUnit, selectedYear, sortOrder]);

  if (!snapshot || !re) return null;
  const a = re.assumptions;

  return (
    <>
      <div style={{ marginBottom: 16 }}>
        <DataSourceBadge />
      </div>

      <PageHeader title="Real estate portfolio" thai="อสังหาริมทรัพย์" subtitle={`${re.unitCount} unit${re.unitCount === 1 ? '' : 's'} · ${re.rentedCount} rented · balance-sheet basis is the Properties market value`} />

      <WarningStrip warnings={warnings} />

      <PropertyKPIBar realEstate={re} />

      {/* Model value — secondary analytic, never the headline */}
      <Panel className="fade-up" variant="sunken" tight>
        <div className="flex-between flex-wrap">
          <div style={{ minWidth: 0 }}>
            <div className="label">Model value (blended) — analytic only</div>
            <div className="caption" style={{ marginTop: 4 }}>
              Assumptions: market cap rate {formatPct(a.marketCapRate, 2)} · default vacancy {formatPct(a.defaultVacancyRate)} (empirical after {a.minHistoryMonths} months of history) ·
              weights cap {formatPct(a.weightCapRate, 0)} / comparable {formatPct(a.weightComparable, 0)} / book {formatPct(a.weightBook, 0)} ·
              operating expense {formatTHB(a.monthlyOperatingExpense)}/mo · maintenance reserve {formatPct(a.maintenanceReservePct)}
            </div>
          </div>
          <div className="num-md text-secondary">{formatTHB(re.totalBlendedValue)}</div>
        </div>
      </Panel>

      <SectionHeader index="01" title="Property performance and mortgage coverage" />

      {units.length === 0 ? (
        <Panel><div className="caption">No properties yet. Add them in User Setup → Reference Data.</div></Panel>
      ) : (
        <div className="grid-3 fade-up">
          {units.map((u) => <UnitCard key={u.property.id} unit={u} />)}
        </div>
      )}

      <SectionHeader index="02" title="Rent collection history" />

      <RentalRevenueChart units={units} />

      <Panel
        className="fade-up"
        style={{ marginTop: 16 }}
        title={<>Rental ledger <span className="sub" lang="th">ประวัติค่าเช่า</span></>}
        subtitle={`Showing ${filteredRecords.length} of ${allRecords.length} record${allRecords.length === 1 ? '' : 's'}`}
        actions={
          <>
            <div className="field field--inline">
              <label htmlFor="ledger-unit" className="field-label">Unit</label>
              <select id="ledger-unit" value={selectedUnit} onChange={(e) => setSelectedUnit(e.target.value)} style={{ minHeight: 36 }}>
                <option value="all">All units</option>
                {unitOptions.map((u) => (
                  <option key={u.property.id} value={u.property.id}>
                    {u.property.name}{u.property.roomNumber ? ` · Room ${u.property.roomNumber}` : ` · Unit ${u.property.unitNumber}`}
                  </option>
                ))}
              </select>
            </div>
            <div className="field field--inline">
              <label htmlFor="ledger-year" className="field-label">Year</label>
              <select id="ledger-year" value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} style={{ minHeight: 36, minWidth: 110 }}>
                <option value="all">All years</option>
                {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
              aria-label={sortOrder === 'desc' ? 'Sorted newest first; switch to oldest first' : 'Sorted oldest first; switch to newest first'}
            >
              {sortOrder === 'desc' ? 'Newest first ↓' : 'Oldest first ↑'}
            </button>
          </>
        }
      >
        {allRecords.length === 0 ? (
          <Empty>No rental-fee records yet. Add collections in User Setup → Reference Data.</Empty>
        ) : (
          <DataTable style={{ maxHeight: 540 }}>
            <thead>
              <tr>
                <th scope="col">Period</th>
                <th scope="col">Property</th>
                <th scope="col">Unit</th>
                <th scope="col" className="num">Collected</th>
                <th scope="col" className="num">Contract rent</th>
                <th scope="col">Status</th>
                <th scope="col">Notes</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7}><Empty>No records match the selected filters.</Empty></td>
                </tr>
              ) : (
                filteredRecords.map(({ record, unit }) => (
                  <tr key={record.id || `${record.period}-${unit.property.id}`}>
                    <td className="mono cell-primary">{record.period}</td>
                    <td className="cell-secondary">{unit.property.name}</td>
                    <td className="mono cell-secondary">{record.unitNumber}</td>
                    <td className="num" style={{ fontWeight: 500, color: record.status === 'Vacant' ? 'var(--negative)' : undefined }}>
                      {formatTHB(record.amount)}
                    </td>
                    <td className="num cell-secondary">{formatTHB(unit.property.monthlyRent)}</td>
                    <td><Badge tone={statusTone(record.status)} dot>{record.status}</Badge></td>
                    <td className="cell-muted" style={{ maxWidth: 240, wordBreak: 'break-word' }}>{record.notes || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </DataTable>
        )}
      </Panel>
    </>
  );
}

function UnitCard({ unit: u }: { unit: UnitMetrics }) {
  const p = u.property;
  const c = u.collections;
  const dscr = dscrBadge(u.dscr);
  const ltv = ltvBadge(u.ltv);
  const gainTone: Tone = u.unrealizedGain > 0 ? 'positive' : u.unrealizedGain < 0 ? 'negative' : 'default';
  const cfTone: Tone = u.netCashFlow > 0 ? 'positive' : u.netCashFlow < 0 ? 'negative' : 'default';
  const equityWidth = u.equityPercent === null ? 0 : Math.max(0, Math.min(100, u.equityPercent * 100));
  const varianceTone: Tone = c.latestVsContract === null ? 'neutral' : c.latestVsContract < 0 ? 'negative' : c.latestVsContract > 0 ? 'positive' : 'default';

  return (
    <Panel className="fade-up panel--fill">
      <div className="entity-head" style={{ marginBottom: 14 }}>
        <div style={{ minWidth: 0 }}>
          <div className="entity-name">{p.name}</div>
          <div className="flex items-center gap-2" style={{ marginTop: 4, flexWrap: 'wrap' }}>
            <span className="entity-id" style={{ marginTop: 0 }}>UNIT {p.unitNumber}{p.roomNumber ? ` · ROOM ${p.roomNumber}` : ''}</span>
            <Badge tone={propertyStatusTone(p.status)} dot>{p.status}</Badge>
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div className="label">Unrealized gain</div>
          <div className="num-md" data-tone={gainTone} style={{ color: gainTone === 'default' ? undefined : 'var(--tone)', marginTop: 2 }}>{formatTHBSigned(u.unrealizedGain)}</div>
          <div className="caption-mono">{formatPct(u.unrealizedGainPercent)} on cost</div>
        </div>
      </div>

      <div style={{ marginBottom: 14 }}>
        <KV k="Purchase price" v={formatTHB(p.purchasePrice)} />
        <KV k="Market value" v={<strong>{formatTHB(p.marketValue)}</strong>} />
        <KV k="Outstanding loan" v={formatTHB(p.outstandingLoan)} tone="negative" />
        <KV k="Equity" v={<strong>{formatTHB(u.equity)} <span className="dim">{formatPct(u.equityPercent)}</span></strong>} />
        <KV k="Contract rent / mo" v={formatTHB(p.monthlyRent)} />
        <KV k="Mortgage / mo" v={formatTHB(p.monthlyMortgage)} tone="negative" />
        <KV k="Net cash flow / mo" v={<strong>{formatTHBSigned(u.netCashFlow)}</strong>} tone={cfTone} />
      </div>

      <div style={{ marginBottom: 14 }}>
        <div className="flex-between caption" style={{ marginBottom: 6 }}>
          <span>LTV {formatPct(u.ltv)}</span>
          <span className="text-primary">Equity {formatPct(u.equityPercent)}</span>
        </div>
        <Meter percent={equityWidth} label={`Equity share ${formatPct(u.equityPercent)}`} tone="info" />
      </div>

      <div className="spec-grid" style={{ marginBottom: 14 }}>
        <div className="spec" data-tone={u.dscr === null ? undefined : dscr.tone}><div className="k">DSCR (NOI)</div><div className="v">{formatMultiple(u.dscr)}</div><div className="s">{dscr.label}</div></div>
        <div className="spec"><div className="k">Gross coverage</div><div className="v">{formatMultiple(u.grossRentCoverage)}</div><div className="s">rent ÷ mortgage</div></div>
        <div className="spec"><div className="k">Cap rate</div><div className="v">{formatPct(u.capRate, 2)}</div><div className="s">NOI ÷ value</div></div>
        <div className="spec" data-tone={u.ltv === null ? undefined : ltv.tone}><div className="k">LTV</div><div className="v">{formatPct(u.ltv)}</div><div className="s">{ltv.label}</div></div>
      </div>

      <div style={{ marginTop: 'auto' }}>
        <div className="flex-between" style={{ marginBottom: 6 }}>
          <span className="label">Collections</span>
          {c.latestStatus ? (
            <Badge tone={statusTone(c.latestStatus)} dot>{c.latestStatus}{c.latestPeriod ? ` · ${c.latestPeriod}` : ''}</Badge>
          ) : (
            <Badge tone="neutral">No history</Badge>
          )}
        </div>
        {c.monthsTracked === 0 ? (
          <div className="caption">No rental-fee records for this unit yet.</div>
        ) : (
          <>
            <KV k={`Latest collected${c.latestPeriod ? ` (${c.latestPeriod})` : ''}`} v={formatTHBOrDash(c.latestAmount)} />
            <KV k="vs contract rent" v={c.latestVsContract === null ? '— (vacant)' : formatTHBSigned(c.latestVsContract)} tone={varianceTone} />
            <KV k={`Occupancy (${c.monthsTracked} mo tracked)`} v={formatPct(c.occupancyRate)} />
            <KV k="Collected last 12 months" v={formatTHB(c.trailing12Collected)} />
          </>
        )}
        <div className="caption" style={{ marginTop: 10 }}>
          Model value (blended) {formatTHB(u.blendedValuation.blended)} · vacancy used {formatPct(u.vacancyRateUsed)} ({u.vacancySource})
        </div>
      </div>
    </Panel>
  );
}
