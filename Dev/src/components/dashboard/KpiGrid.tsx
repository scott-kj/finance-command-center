'use client';

import { Stat, StatStrip, type Tone } from '@/components/ui/primitives';
import { formatTHB, formatTHBSigned, formatPct, formatMultiple } from '@/components/ui/formatters';
import type { PortfolioSnapshot } from '@/domain/snapshot';
import { dscrBand, runwayBand, surplusBand } from '@/components/ui/tone';

interface Card { label: string; thai: string; value: string; tone: Tone; badge: string; badgeTone: Tone; sub: string }

/** Four decision metrics: monthly surplus, liquidity runway, property debt coverage, net rental cash flow. */
export default function KpiGrid({ snapshot }: { snapshot: PortfolioSnapshot }) {
  const { cashflow: cf, realEstate: re, balanceSheet: bs } = snapshot;
  const s = surplusBand(cf.savingsRate);
  const r = runwayBand(snapshot.liquidRunwayMonths);
  const d = dscrBand(re.dscr, { nullLabel: 'No debt service' });
  const rentalPositive = cf.netRentalCashFlow >= 0;

  const cards: Card[] = [
    {
      label: 'Monthly liquid surplus',
      thai: 'เงินเหลือสุทธิต่อเดือน',
      value: formatTHBSigned(cf.liquidSurplus),
      tone: cf.liquidSurplus >= 0 ? 'positive' : 'negative',
      badge: s.label,
      badgeTone: s.tone,
      sub: `Savings rate ${formatPct(cf.savingsRate, 0)} incl. ${formatTHB(cf.dcaInvestments)} DCA`,
    },
    {
      label: 'Liquidity runway',
      thai: 'เงินสำรองฉุกเฉิน',
      value: snapshot.liquidRunwayMonths === null ? '—' : `${snapshot.liquidRunwayMonths.toFixed(1)} mo`,
      tone: 'default',
      badge: r.label,
      badgeTone: r.tone,
      sub: `${formatTHB(bs.tiers.liquidCash)} cash ÷ ${formatTHB(cf.grossOutflow)}/mo outflow`,
    },
    {
      label: 'Property debt coverage (DSCR)',
      thai: 'ความสามารถชำระหนี้อสังหาฯ',
      value: formatMultiple(re.dscr),
      tone: 'default',
      badge: d.label,
      badgeTone: d.tone,
      sub: `NOI ÷ debt service · LTV ${formatPct(re.ltv, 0)} · gross coverage ${formatMultiple(re.grossRentCoverage)}`,
    },
    {
      label: 'Net rental cash flow',
      thai: 'กระแสเงินสดสุทธิอสังหาฯ',
      value: `${formatTHBSigned(cf.netRentalCashFlow)}/mo`,
      tone: rentalPositive ? 'positive' : 'negative',
      badge: re.unitCount === 0 ? 'No properties' : rentalPositive ? 'Tenant-funded' : 'Subsidised',
      badgeTone: re.unitCount === 0 ? 'neutral' : rentalPositive ? 'positive' : 'negative',
      sub: `${formatTHB(cf.grossRentalRevenue)} contract rent − ${formatTHB(cf.mortgageExpense)} mortgages · ${re.unitCount} unit${re.unitCount === 1 ? '' : 's'}`,
    },
  ];

  return (
    <StatStrip columns={4} className="decision-metrics">
      {cards.map((card) => (
        <Stat key={card.label} label={card.label} thai={card.thai} value={card.value} tone={card.tone} badge={{ label: card.badge, tone: card.badgeTone }} meta={card.sub} />
      ))}
    </StatStrip>
  );
}
