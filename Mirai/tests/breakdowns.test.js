import test from "node:test";
import assert from "node:assert/strict";
import { summarize, reverseTransaction } from "../src/domain.js";
import { analyze } from "../src/analytics.js";
import { groupOf } from "../src/category-groups.js";
import { breakdown, piePanel, stackPanel } from "../src/breakdowns.js";
import { showcaseLedger } from "../src/showcase.js";

function data(
  ledger = showcaseLedger(),
  start = "2026-04-01",
  end = "2026-11-30",
) {
  const filter = { start, end, walletIds: [] };
  const summary = summarize(ledger, filter);
  return [{ ledger, summary }, analyze(ledger, filter, summary)];
}
test("signed category groups and subcategories match each dashboard period exactly", () => {
  const [s, a] = data();
  for (const type of ["expense", "income"]) {
    const parent = breakdown(s, a, type);
    const leaf = breakdown(s, a, type, "detail");
    assert(parent.rows.length < leaf.rows.length);
    assert.equal(parent.total, leaf.total);
    assert.equal(parent.total, s.summary[type]);
    assert.equal(parent.periods.length, 8);
    for (const item of [parent, leaf]) {
      assert(item.valid);
      for (const [i, p] of item.periods.entries()) {
        assert(p.valid);
        assert.equal(p.total, a.series[i][type]);
        assert.equal(
          p.amounts.reduce((v, n) => v + n, 0),
          p.total,
        );
      }
      for (const [j, row] of item.rows.entries()) {
        assert.match(row.color, /^#[a-f0-9]{6}$/i);
        assert.equal(
          item.periods.reduce((sum, p) => sum + p.amounts[j], 0),
          row.amount,
        );
      }
    }
  }
});
test("filtered, reordered rows are the sole source for both charts and transfers never count", () => {
  const [s, a] = data();
  const t = s.summary.transactions.find((t) => t.type === "expense");
  const transfer = s.summary.transactions.find((t) => t.type === "transfer");
  const filtered = {
    ...s,
    summary: { ...s.summary, transactions: [transfer, t] },
  };
  const chart = breakdown(filtered, a);
  assert.equal(chart.total, t.amountSatang);
  assert.equal(chart.rows.length, 1);
  assert.equal(chart.periods.filter((p) => p.valid).length, 1);
  assert.equal(breakdown(filtered, a, "income").total, 0);
  const html = piePanel(filtered, a);
  assert.match(html, /class="bd-pie"/);
  assert.match(html, /<circle/);
  assert.match(html, /100.0%/);
  assert(!html.includes("436,700.50"));
  const empty = { ...s, summary: { ...s.summary, transactions: [] } };
  for (const render of [piePanel, stackPanel]) {
    const result = render(empty, a);
    assert.match(result, /ไม่มีรายการรายจ่าย/);
    assert.doesNotMatch(result, /NaN|Infinity|undefined/);
  }
});
test("negative periods never render as positive shares and amount mode shows signed values", () => {
  const ledger = showcaseLedger();
  const t = ledger.transactions.find((t) => t.type === "expense");
  const changed = reverseTransaction(
    ledger,
    t.id,
    "2026-12-01",
    "ทดสอบ",
    "แก้ไข",
  );
  const [s, a] = data(changed, "2026-12-01", "2026-12-02");
  const chart = breakdown(s, a);
  assert.equal(chart.total, -t.amountSatang);
  assert(!chart.valid);
  assert(!chart.periods[0].valid);
  assert.doesNotMatch(piePanel(s, a), /<svg/);
  assert.match(stackPanel(s, a), /bd-negative/);
  const amount = stackPanel({ ...s, stackMode: "amount" }, a);
  assert.match(amount, /class="bd-slice"/);
  assert.match(amount, /-14,000.00/);
  assert.doesNotMatch(amount, /height:-|NaN|Infinity|undefined/);
  const [multi, b] = data(changed, "2026-11-01", "2026-12-01");
  assert.equal(breakdown(multi, b).periods[1].total, -t.amountSatang);
  assert.match(
    stackPanel({ ...multi, stackMode: "amount" }, b),
    /data-period="1"/,
  );
});
test("group, detail and period actions escape category data in attributes and text", () => {
  const [s, a] = data();
  const c = s.ledger.categories.find((c) => c.type === "expense");
  const hostile = '" onmouseover="bad"><svg onload="bad">';
  c.group = hostile;
  c.name = hostile;
  assert.equal(groupOf(c), hostile);
  for (const level of ["group", "detail"]) {
    const state = { ...s, pieLevel: level, stackLevel: level };
    for (const render of [piePanel, stackPanel]) {
      const html = render(state, a);
      assert(!html.includes(hostile));
      assert(html.includes("&lt;svg"));
      assert(
        html.includes(
          level === "group"
            ? 'data-action="drill-group"'
            : 'data-action="drill-category"',
        ),
      );
      if (render === stackPanel) assert.match(html, /data-period="0"/);
    }
  }
});
