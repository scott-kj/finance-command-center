'use client';

import React from 'react';
import type { RealEstatePortfolio } from '@/domain/engine';
import { formatTHB, formatTHBSigned, formatPct, formatMultiple } from '@/components/ui/formatters';
import { Stat, StatStrip, type Tone } from '@/components/ui/primitives';
import { dscrBand, ltvBand, signTone, type Band } from '@/components/ui/tone';

interface PropertyKPIBarProps {
  realEstate: RealEstatePortfolio;
}

/** DSCR thresholds → label + badge tone. Null (no debt service) renders "—". */
export function dscrBadge(dscr: number | null): Band {
  return dscrBand(dscr);
}

/** LTV thresholds → label + badge tone. */
export function ltvBadge(ltv: number | null): Band {
  return ltvBand(ltv);
}

/**
 * Purely presentational portfolio-level KPI strip. Every number is read from the engine's
 * `realEstate` block; no arithmetic happens here.
 */
export default function PropertyKPIBar({ realEstate: re }: PropertyKPIBarProps) {
  const dscr = dscrBadge(re.dscr);
  const ltv = ltvBadge(re.ltv);
  const netCfTone: Tone = signTone(re.totalNetCashFlow);

  return (
    <div className="stack-sm" style={{ marginBottom: 8 }}>
      <StatStrip columns={4}>
        <Stat label="Portfolio market value" value={formatTHB(re.totalMarketValue)} size="lg" meta={`${re.unitCount} unit${re.unitCount === 1 ? '' : 's'} · ${re.rentedCount} rented`} />
        <Stat label="Equity" value={formatTHB(re.totalEquity)} size="lg" meta={`${formatPct(re.equityPercent)} of value · loans ${formatTHB(re.totalOutstandingLoan)}`} />
        <Stat label="Net cash flow / month" value={formatTHBSigned(re.totalNetCashFlow)} size="lg" tone={netCfTone} meta={`Contract rent ${formatTHB(re.totalMonthlyRent)} − mortgage ${formatTHB(re.totalMonthlyMortgage)}`} />
        <Stat label="Occupancy (trailing)" value={formatPct(re.occupancyRate)} size="lg" meta={re.occupancyRate === null ? 'No collection history yet' : `Collected last 12 months ${formatTHB(re.trailing12Collected)}`} />
      </StatStrip>
      <StatStrip columns={4}>
        <Stat label="DSCR (NOI ÷ debt service)" value={formatMultiple(re.dscr)} badge={dscr} meta={`Gross rent coverage ${formatMultiple(re.grossRentCoverage)}`} />
        <Stat label="LTV" value={formatPct(re.ltv)} badge={ltv} meta={`Outstanding loans ${formatTHB(re.totalOutstandingLoan)}`} />
        <Stat label="Cap rate (NOI ÷ value)" value={formatPct(re.capRate, 2)} meta={`Annual NOI ${formatTHB(re.totalAnnualNOI)}`} />
        <Stat label="Gross yield" value={formatPct(re.grossYield, 2)} meta="Contract rent × 12 ÷ market value" />
      </StatStrip>
    </div>
  );
}
