'use client';

import Link from 'next/link';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import ProgressRing from '@/components/ui/ProgressRing';
import { Sparkline } from '@/components/ui/Sparkline';
import { Badge, Stat, StatStrip } from '@/components/ui/primitives';
import { leverageBand } from '@/components/ui/tone';
import { formatTHB, formatTHBCompact, formatPct } from '@/components/ui/formatters';
import type { PortfolioSnapshot } from '@/domain/snapshot';
import { StackBar, type StackSegment } from './StackBar';

/** Years of the projected path shown in the hero trend sparkline (inclusive of today). */
const TREND_YEARS = 10;

/**
 * Net-worth hero: the one number an investor wants first, how the asset side is composed
 * (and how much of it debt still claims), the distance to the long-term target and the
 * projected direction of travel.
 */
export default function NetWorthHero({ snapshot }: { snapshot: PortfolioSnapshot }) {
  const { balanceSheet: bs, freedom, profile, projections } = snapshot;
  const pct = Math.min(100, freedom.progress * 100);
  const lev = leverageBand(bs.debtToAssetRatio);
  const asOf = new Date(snapshot.asOf);

  const share = (v: number) => (bs.totalAssets > 0 ? v / bs.totalAssets : 0);
  const composition: StackSegment[] = [
    { label: 'Liquid', share: share(bs.tiers.liquidCash), color: 'var(--cat-2)', value: formatTHBCompact(bs.tiers.liquidCash) },
    { label: 'Semi-liquid', share: share(bs.tiers.semiLiquid), color: 'var(--cat-3)', value: formatTHBCompact(bs.tiers.semiLiquid) },
    { label: 'Property', share: share(bs.tiers.illiquid), color: 'var(--cat-1)', value: formatTHBCompact(bs.tiers.illiquid) },
  ];
  const debtShare = Math.min(1, Math.max(0, bs.debtToAssetRatio ?? 0));

  const trend = projections.netWorthPath.slice(0, TREND_YEARS + 1);
  const trendFirst = trend[0];
  const trendLast = trend[trend.length - 1];
  const showTrend = trend.length >= 2 && trendFirst !== undefined && trendLast !== undefined;
  const showTarget = freedom.target > 0;

  return (
    <section className="panel panel--accent net-worth-panel fade-up" aria-labelledby="nw-title">
      <div className="panel-body">
        <div className="hero">
          <div style={{ minWidth: 0 }}>
            <div id="nw-title" className="label">
              Net worth <span lang="th" style={{ textTransform: 'none', letterSpacing: 0 }}>· มูลค่าสุทธิ</span>
              <span className="text-muted"> · as of {asOf.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
            </div>
            <div className="hero-figure">
              <AnimatedCounter target={bs.netWorth} />
            </div>
            <div className="hero-tags">
              <Badge tone={lev.tone} dot>{lev.label} · D/A {formatPct(bs.debtToAssetRatio, 0)}</Badge>
              {bs.concentration.category && (
                <Badge tone="info">{formatPct(bs.concentration.weight, 0)} in {bs.concentration.category}</Badge>
              )}
              {profile.name && <span className="caption">{profile.name}{profile.currentAge !== null ? `, ${profile.currentAge}` : ''}</span>}
            </div>

            {bs.totalAssets > 0 && (
              <StackBar
                style={{ marginTop: 16, maxWidth: 560 }}
                segments={[...composition, { label: 'Claimed by debt', share: debtShare, color: 'var(--negative)', value: formatTHBCompact(bs.totalLiabilities), sign: '−', legendOnly: true }]}
                ariaLabel={`Asset composition: liquid ${formatPct(share(bs.tiers.liquidCash), 0)}, semi-liquid ${formatPct(share(bs.tiers.semiLiquid), 0)}, property ${formatPct(share(bs.tiers.illiquid), 0)}; liabilities claim ${formatPct(debtShare, 0)} of assets.`}
              >
                {/* Liabilities overlay: the right-hand share of the asset bar that debt still claims. */}
                {debtShare > 0 && (
                  <div aria-hidden="true" style={{ position: 'absolute', top: 0, right: 0, height: '100%', width: `${debtShare * 100}%`, background: 'var(--negative-soft)', borderLeft: '1px solid var(--negative)', boxSizing: 'border-box' }} />
                )}
              </StackBar>
            )}
          </div>

          {(showTarget || showTrend) && (
            <div className="hero-target">
              {showTarget && (
                <>
                  <ProgressRing percent={pct} size={64} strokeWidth={4} label={`${Math.round(pct)}%`} />
                  <div style={{ minWidth: 0 }}>
                    <div className="label">Long-term target</div>
                    <div className="num-md" style={{ marginTop: 4 }}>
                      {formatTHBCompact(freedom.target)}
                      {freedom.targetYear ? <span className="text-tertiary" style={{ fontWeight: 400 }}> by {freedom.targetYear}</span> : null}
                    </div>
                    <div className="caption" style={{ marginTop: 4 }}>
                      {freedom.requiredCAGR !== null ? (
                        <>Requires <strong className="text-secondary">{formatPct(freedom.requiredCAGR)}</strong> p.a. from here</>
                      ) : freedom.progress >= 1 ? (
                        'Target reached'
                      ) : (
                        'Required growth not computable'
                      )}
                      {freedom.nextMilestone && (
                        <> · next {formatTHBCompact(freedom.nextMilestone.targetNetWorth)} ({freedom.nextMilestone.targetYear})</>
                      )}
                    </div>
                  </div>
                </>
              )}
              {showTrend && (
                <div style={{ minWidth: 0, paddingLeft: showTarget ? 16 : 0, borderLeft: showTarget ? '1px solid var(--border)' : undefined }}>
                  <div className="label">Projected · {trendLast.year - trendFirst.year} yrs</div>
                  <div style={{ marginTop: 6 }}>
                    <Sparkline
                      values={trend.map((p) => p.netWorth)}
                      width={132}
                      height={36}
                      ariaLabel={`Projected nominal net worth from ${trendFirst.year} to ${trendLast.year}: ${formatTHBCompact(trendFirst.netWorth)} to ${formatTHBCompact(trendLast.netWorth)}.`}
                    />
                  </div>
                  <div className="caption-mono" style={{ marginTop: 4 }}>{trendLast.year} · {formatTHBCompact(trendLast.netWorth)} nominal</div>
                </div>
              )}
            </div>
          )}
        </div>

        <StatStrip columns={3} flush style={{ marginTop: 20, borderTop: '1px solid var(--border)' }}>
          <Stat
            label="Total assets"
            value={formatTHB(bs.totalAssets)}
            meta={<>Liquid {formatTHBCompact(bs.tiers.liquidCash)} · Semi-liquid {formatTHBCompact(bs.tiers.semiLiquid)} · Property {formatTHBCompact(bs.tiers.illiquid)}</>}
          />
          <Stat
            label="Total liabilities"
            value={formatTHB(bs.totalLiabilities)}
            tone="negative"
            meta={<>{bs.liabilities.length} facilit{bs.liabilities.length === 1 ? 'y' : 'ies'}{bs.weightedAvgCostOfDebt !== null ? ` · avg cost ${formatPct(bs.weightedAvgCostOfDebt, 2)}` : ''}</>}
          />
          <Stat
            label="Real-estate equity"
            value={formatTHB(snapshot.realEstate.totalEquity)}
            tone="info"
            meta={<>{formatPct(snapshot.realEstate.equityPercent, 0)} of {formatTHBCompact(snapshot.realEstate.totalMarketValue)} · <Link href="/portfolio">details →</Link></>}
          />
        </StatStrip>
      </div>
    </section>
  );
}
