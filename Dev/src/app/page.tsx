'use client';

import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import NetWorthHero from '@/components/dashboard/NetWorthHero';
import KpiGrid from '@/components/dashboard/KpiGrid';
import AssetAllocationChart from '@/components/dashboard/AssetAllocationChart';
import { WealthProjection } from '@/components/dashboard/WealthProjection';
import { CashFlowBar } from '@/components/dashboard/CashFlowBar';
import { SurplusDeployment } from '@/components/dashboard/SurplusDeployment';
import { PropertyCard } from '@/components/dashboard/PropertyCard';
import DataSourceBadge from '@/components/ui/DataSourceBadge';
import { PageState, WarningStrip } from '@/components/ui/PageState';
import { Panel, PageHeader, SectionHeader } from '@/components/ui/primitives';
import { IconSettings } from '@/components/ui/icons';
import { formatTHB, formatTHBCompact, formatPct, formatMultiple } from '@/components/ui/formatters';
import { usePortfolio } from '@/components/contexts/PortfolioContext';

/**
 * Command Center — ordered by decision value:
 *  00. Net worth, distance to target and the four monthly decision metrics (hero + KPI strip),
 *      followed by the data-quality notes that affect those numbers
 *  01. Where capital sits and where it is heading
 *  02. This month's cash and the recommended deployment of the surplus
 *  03. Property portfolio at a glance
 */
export default function CommandCenter() {
  const { snapshot, allocationRecommendation, warnings } = usePortfolio();

  return (
    <AppShell>
      <PageHeader
        eyebrow={<span className="label">Your personal finance dashboard</span>}
        title="Your wealth, at a glance."
        subtitle="A clear view of your balance sheet, monthly cash flow and long-term goals."
        actions={<Link href="/user-setup" className="btn btn-ghost"><IconSettings size={16} /> Manage workspace</Link>}
      />
      <div style={{ marginBottom: 16 }}>
        <DataSourceBadge />
      </div>

      <PageState>
        {snapshot && (
          <>
            <NetWorthHero snapshot={snapshot} />

            <div style={{ marginTop: 16 }}>
              <KpiGrid snapshot={snapshot} />
            </div>

            {warnings.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <WarningStrip warnings={warnings} max={3} />
              </div>
            )}

            <SectionHeader
              index="01"
              title="Where capital sits"
              thai="การจัดสรรสินทรัพย์"
              subtitle={`How ${formatTHBCompact(snapshot.balanceSheet.totalAssets)} of assets is spread across categories, and where the balance sheet is heading under your assumptions.`}
            />
            <div className="grid-2 fade-up" style={{ alignItems: 'stretch' }}>
              <AssetAllocationChart />
              <WealthProjection />
            </div>

            <SectionHeader
              index="02"
              title="This month's cash"
              thai="กระแสเงินสดรายเดือน"
              subtitle={`Where ${formatTHB(snapshot.cashflow.grossInflow)} of inflow comes from, what it has to cover, and how to put the ${formatTHB(Math.max(0, snapshot.cashflow.liquidSurplus))} left over to work.`}
            >
              <Link href="/cashflow" className="btn btn-ghost btn-sm">
                Full cash-flow ledger <span className="arrow" aria-hidden="true">→</span>
              </Link>
            </SectionHeader>
            <div className="grid-2 fade-up" style={{ alignItems: 'stretch' }}>
              <CashFlowBar cashflow={snapshot.cashflow} />
              <SurplusDeployment snapshot={snapshot} recommendation={allocationRecommendation} />
            </div>

            <SectionHeader
              index="03"
              title={`Property portfolio · ${snapshot.realEstate.unitCount} unit${snapshot.realEstate.unitCount === 1 ? '' : 's'}`}
              thai="พอร์ตอสังหาริมทรัพย์"
              subtitle={
                snapshot.realEstate.unitCount > 0
                  ? `Equity, leverage and rent collection per unit · portfolio DSCR ${formatMultiple(snapshot.realEstate.dscr)} · LTV ${formatPct(snapshot.realEstate.ltv, 0)}.`
                  : 'Equity, leverage and rent collection per unit.'
              }
            >
              <Link href="/portfolio" className="btn btn-ghost btn-sm">
                Unit analytics & rental history <span className="arrow" aria-hidden="true">→</span>
              </Link>
            </SectionHeader>
            {snapshot.realEstate.units.length === 0 ? (
              <Panel><div className="caption">No properties in the Properties sheet.</div></Panel>
            ) : (
              <div className="grid-3 fade-up" style={{ alignItems: 'stretch' }}>
                {snapshot.realEstate.units.map((u) => <PropertyCard key={u.property.id} unit={u} />)}
              </div>
            )}
          </>
        )}
      </PageState>
    </AppShell>
  );
}
