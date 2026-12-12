import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../src/analytics.js";
import {
  editTransaction,
  reverseTransaction,
  summarize,
} from "../src/domain.js";
import { showcaseLedger } from "../src/showcase.js";
import { readWorkbook, writeWorkbook } from "../src/workbook.js";

const period = { start: "2026-04-01", end: "2026-11-30" };

test("showcase reconciles eight months, four wallets and both category charts", () => {
  const ledger = showcaseLedger();
  const report = summarize(ledger, period);
  const charts = analyze(ledger, period, report);
  assert.equal(report.transactions.length, 84);
  assert.equal(report.wallets.length, 4);
  assert.deepEqual(
    [report.opening, report.income, report.expense, report.net, report.closing],
    [11_390_000, 61_205_000, 43_670_050, 17_534_950, 28_924_950],
  );
  assert.equal(charts.transferCount, 4);
  assert.equal(report.transferIn, 1_560_000);
  assert.equal(report.transferOut, report.transferIn);
  assert.equal(charts.incomeCategories.length, 4);
  assert.equal(charts.expenseCategories.length, 6);
  for (const type of ["income", "expense"]) {
    const sum = charts[type + "Categories"].reduce((s, c) => s + c.amount, 0);
    assert.equal(sum, report[type]);
  }
  assert.equal(charts.unit, "month");
  assert.equal(charts.series.length, 8);
  assert.ok(charts.series.every((m) => m.income > 0 && m.expense > 0));
  assert.deepEqual(
    charts.series.filter((m) => m.net < 0).map((m) => m.start),
    ["2026-08-01"],
  );
  assert.equal(charts.series.at(-1).closing, report.closing);
  const wallets = ledger.wallets.map(({ id }) =>
    summarize(ledger, { ...period, walletIds: [id] }),
  );
  assert.equal(
    wallets.reduce((sum, w) => sum + w.closing, 0),
    report.closing,
  );
});

test("showcase workbook preserves all rows and their synthetic audit history", async () => {
  const ledger = showcaseLedger();
  assert.deepEqual(await readWorkbook(await writeWorkbook(ledger)), ledger);
});

test("editing and reversing a demo expense leaves the original and next demo intact", (t) => {
  t.mock.timers.enable({
    apis: ["Date"],
    now: Date.parse("2026-12-12T06:00:00Z"),
  });
  const original = showcaseLedger();
  const row = original.transactions.find((r) => r.type === "expense");
  const initial = summarize(original, period).expense;
  const edited = editTransaction(
    original,
    row.id,
    { amountSatang: row.amountSatang + 1 },
    "Test",
    "Change",
  );
  assert.equal(summarize(edited, period).expense, initial + 1);
  assert.deepEqual(edited.changes.at(-1).before, row);
  const reversed = reverseTransaction(
    edited,
    row.id,
    row.date,
    "Test",
    "Cancel",
  );
  assert.equal(summarize(reversed, period).expense, initial - row.amountSatang);
  assert.deepEqual(original, showcaseLedger());
});
