'use client';

import { Panel, Badge, Empty } from '@/components/ui/primitives';
import { formatTHB, oneLine } from '@/components/ui/formatters';
import type { Transaction } from '@/domain/types';

/** Ledger Investment rows that feed the Government Pension Fund rather than a broker holding. */
export const isGpfRow = (t: Transaction): boolean => /gpf|กบข/i.test(t.description);

/** Monthly Investment rows from the ledger, split into GPF and non-GPF DCA. */
export function DcaSchedulePanel({ rows, total }: { rows: Transaction[]; total: number }) {
  const gpfTotal = rows.filter(isGpfRow).reduce((s, t) => s + Math.abs(t.amount), 0);
  const dcaTotal = rows.filter((t) => !isGpfRow(t)).reduce((s, t) => s + Math.abs(t.amount), 0);
  const sorted = [...rows].sort((a, b) => Number(isGpfRow(b)) - Number(isGpfRow(a)) || Math.abs(b.amount) - Math.abs(a.amount));

  return (
    <Panel
      title="Monthly DCA schedule"
      subtitle="Investment rows in the reference month · GPF feeds the pension fund, the rest feeds the DCA portfolio"
      actions={rows.length > 0 ? (
        <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Badge tone="neutral" mono title="Government Pension Fund contributions">GPF {formatTHB(gpfTotal)}</Badge>
          <Badge tone="info" mono title="Non-GPF DCA (funds, stocks, cooperative)">DCA {formatTHB(dcaTotal)}</Badge>
        </span>
      ) : undefined}
      footer={rows.length > 0 ? `Total ${formatTHB(total)}/mo. GPF rows are matched by "GPF" or "กบข." in the description.` : undefined}
      flush
    >
      {rows.length === 0 ? (
        <Empty>No Investment rows in the reference month.</Empty>
      ) : (
        <div className="data-table-wrap" style={{ border: 'none', borderTop: '1px solid var(--border)', borderRadius: 0, marginTop: 14 }}>
          <table className="data-table data-table--compact" style={{ minWidth: 460 }}>
            <thead>
              <tr>
                <th scope="col">Description</th>
                <th scope="col">Feeds</th>
                <th scope="col" className="num">Amount</th>
                <th scope="col">Schedule</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((t) => {
                const gpf = isGpfRow(t);
                return (
                  <tr key={t.id}>
                    <td>
                      <div className="cell-primary" style={{ whiteSpace: 'normal' }}>{oneLine(t.description)}</div>
                      <span className="cell-sub">{t.category}{t.account ? ` · ${t.account}` : ''}</span>
                    </td>
                    <td><Badge tone={gpf ? 'neutral' : 'info'} outline>{gpf ? 'GPF' : 'DCA'}</Badge></td>
                    <td className="num" style={{ fontWeight: 500, color: gpf ? undefined : 'var(--accent)' }}>{formatTHB(Math.abs(t.amount))}</td>
                    <td className="cell-secondary">{t.recurring ? 'Monthly' : 'One-off'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
