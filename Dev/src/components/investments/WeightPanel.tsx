'use client';

import { Panel, MeterRow, Empty, Badge } from '@/components/ui/primitives';
import { formatTHB, formatPct } from '@/components/ui/formatters';
import type { HoldingLink } from '@/domain/engine';

/** A single holding above this share of invested value is flagged as concentrated. */
const CONCENTRATION_WARN_WEIGHT = 0.3;

/** Share of invested value (funds + stocks) per holding, largest first. */
export function WeightPanel({ links, investedValue }: { links: HoldingLink[]; investedValue: number }) {
  const rows = [...links].sort((a, b) => b.holding.marketValueThb - a.holding.marketValueThb);
  const top = rows[0] ?? null;
  const topWeight = top && investedValue > 0 ? top.holding.marketValueThb / investedValue : 0;
  const concentrated = topWeight > CONCENTRATION_WARN_WEIGHT;
  const fundColor = 'var(--cat-2)';
  const stockColor = 'var(--cat-1)';

  return (
    <Panel
      title="Weight by holding"
      subtitle={<>Share of invested value ({formatTHB(investedValue)}) · funds in teal, stocks in blue</>}
      actions={top ? (
        <Badge tone={concentrated ? 'warning' : 'neutral'} mono title="Largest single holding as a share of invested value">
          Top {formatPct(topWeight)}
        </Badge>
      ) : undefined}
      footer={top ? (
        <span>
          Largest position: <strong className="mono">{top.holding.symbol}</strong> at <strong className="mono">{formatPct(topWeight)}</strong>
          {concentrated ? ` (above ${formatPct(CONCENTRATION_WARN_WEIGHT, 0)} — one holding drives the portfolio)` : ''}.
        </span>
      ) : undefined}
    >
      {rows.length === 0 ? (
        <Empty>No funds or stocks yet.</Empty>
      ) : (
        rows.map((l) => {
          const h = l.holding;
          const w = investedValue > 0 ? h.marketValueThb / investedValue : 0;
          const color = h.section === 'Stock' ? stockColor : fundColor;
          return (
            <MeterRow
              key={h.id}
              label={<><span className="mono">{h.symbol}</span> <span className="text-tertiary">· {h.section}</span></>}
              value={<><span style={{ color }}>{formatPct(w)}</span> <span className="text-primary" style={{ display: 'inline-block', minWidth: 110, textAlign: 'right' }}>{formatTHB(h.marketValueThb)}</span></>}
              percent={w * 100}
              color={color}
              swatch
            />
          );
        })
      )}
    </Panel>
  );
}
