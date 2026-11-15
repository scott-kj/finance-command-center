'use client';

import { useMemo } from 'react';
import { Panel, MeterRow } from '@/components/ui/primitives';
import { formatTHB, formatPct } from '@/components/ui/formatters';
import { categoryColor } from '@/components/ui/chart-theme';
import type { AllocationSlice } from '@/domain/engine';
import { AllocationPie, type PieSlice } from './AllocationPie';

/** Allocation by category, real estate excluded: meter list beside a doughnut. */
export function AllocationPanel({ allocation, totalExRealEstate }: { allocation: AllocationSlice[]; totalExRealEstate: number }) {
  const slices = useMemo<PieSlice[]>(
    () => allocation.map((s) => ({ label: s.category, value: s.value, color: categoryColor(s.category) })),
    [allocation],
  );

  return (
    <Panel
      className="fade-up"
      title="Allocation"
      titleSub={<span lang="th">สัดส่วนสินทรัพย์</span>}
      subtitle={<>Share of <strong>non-real-estate assets</strong> ({formatTHB(totalExRealEstate)}). Real estate is excluded so the investable mix is visible.</>}
    >
      {allocation.length === 0 ? (
        <div className="caption" style={{ padding: '12px 0' }}>No investment holdings recorded.</div>
      ) : (
        <div className="grid-2" style={{ alignItems: 'center' }}>
          <div>
            {allocation.map((s) => {
              const color = categoryColor(s.category);
              return (
                <MeterRow
                  key={s.category}
                  label={<>{s.category} <span className="text-tertiary">({s.count})</span></>}
                  value={<><span style={{ color }}>{formatPct(s.weight)}</span> <span className="text-primary" style={{ display: 'inline-block', minWidth: 110, textAlign: 'right' }}>{formatTHB(s.value)}</span></>}
                  percent={s.weight * 100}
                  color={color}
                  swatch
                />
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <AllocationPie
              slices={slices}
              title="allocation by category excluding real estate"
              size={200}
              center={
                <>
                  <div className="num-md">{allocation.length}</div>
                  <div className="label" style={{ marginTop: 2 }}>Categories</div>
                </>
              }
            />
          </div>
        </div>
      )}
    </Panel>
  );
}
