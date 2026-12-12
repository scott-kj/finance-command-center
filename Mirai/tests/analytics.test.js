import test from "node:test";
import assert from "node:assert/strict";
import {
  addTransaction,
  emptyLedger,
  reverseTransaction,
  summarize,
} from "../src/domain.js";
import { analyze } from "../src/analytics.js";

function fixture() {
  return {
    ...emptyLedger(),
    wallets: [
      {
        id: "a",
        name: "A",
        openingDate: "2023-01-01",
        openingSatang: 10_001,
        archived: false,
      },
      {
        id: "b",
        name: "B",
        openingDate: "2023-12-15",
        openingSatang: 2_000,
        archived: false,
      },
    ],
    categories: [
      { id: "in", name: "I", type: "income", archived: false },
      { id: "out", name: "O", type: "expense", archived: false },
    ],
  };
}

function post(ledger, date, type, amountSatang) {
  return addTransaction(
    ledger,
    {
      date,
      type,
      walletId: "a",
      amountSatang,
      categoryId: type === "transfer" ? "" : type === "income" ? "in" : "out",
      toWalletId: type === "transfer" ? "b" : "",
      description: "Synthetic",
    },
    "Test",
  );
}

test("complete leap month and the preceding calendar month include all edge dates", () => {
  let ledger = fixture();
  ledger = post(ledger, "2024-01-01", "income", 810);
  ledger = post(ledger, "2024-01-31", "expense", 100);
  ledger = post(ledger, "2024-02-01", "income", 210);
  ledger = post(ledger, "2024-02-29", "expense", 32);
  ledger = post(ledger, "2024-03-01", "expense", 2_000);
  const filter = { start: "2024-02-01", end: "2024-02-29" };
  const data = analyze(ledger, filter);
  assert.equal(data.unit, "week");
  assert.deepEqual(data.previous, {
    start: "2024-01-01",
    end: "2024-01-31",
    income: 810,
    expense: 100,
    net: 710,
    closing: 12_711,
  });
  assert.deepEqual(
    data.series.map((s) => [s.label, s.count, s.closing]),
    [
      ["1–7", 1, 12_921],
      ["8–14", 0, 12_921],
      ["15–21", 0, 12_921],
      ["22–28", 0, 12_921],
      ["29", 1, 12_889],
    ],
  );
  assert.deepEqual(data, analyze(ledger, filter, summarize(ledger, filter)));
});

test("partial range compares equal calendar days, respecting selected-wallet cutoffs", () => {
  const ledger = post(fixture(), "2023-12-12", "income", 999);
  const filter = { start: "2023-12-15", end: "2023-12-18" };
  assert.equal(analyze(ledger, filter).previous, null);
  const a = analyze(ledger, { ...filter, walletIds: ["a"] });
  assert.equal(a.unit, "day");
  assert.deepEqual(a.previous, {
    start: "2023-12-11",
    end: "2023-12-14",
    income: 999,
    expense: 0,
    net: 999,
    closing: 11_000,
  });
  assert.throws(
    () => analyze(ledger, { ...filter, start: "2023-12-14" }),
    /ฐานประวัติ/,
  );
  assert.equal(analyze(emptyLedger(), filter).previous, null);
});

test("one transfer contributes only to selected legs, including its later reversal", () => {
  let ledger = post(fixture(), "2024-01-31", "transfer", 1_501);
  ledger = reverseTransaction(
    ledger,
    ledger.transactions[0].id,
    "2024-02-02",
    "Test",
    "Correction",
  );
  for (const [walletIds, incoming, outgoing, closing] of [
    [[], 1_501, 1_501, 12_001],
    [["a"], 0, 1_501, 8_500],
    [["b"], 1_501, 0, 3_501],
  ]) {
    const data = analyze(ledger, {
      start: "2024-01-31",
      end: "2024-02-02",
      walletIds,
    });
    assert.deepEqual(
      data.series.map((s) => [s.transferIn, s.transferOut, s.net, s.count]),
      [
        [incoming, outgoing, 0, 1],
        [0, 0, 0, 0],
        [-incoming || 0, -outgoing || 0, 0, 1],
      ],
    );
    assert.equal(data.series[0].closing, closing);
    assert.equal(data.series[1].closing, closing);
    assert.equal(data.series[2].closing, closing + outgoing - incoming);
    assert.equal(data.transferCount, 2);
    assert.equal(data.incomeCount + data.expenseCount, 0);
    assert.deepEqual(data.incomeCategories, []);
    assert.deepEqual(data.expenseCategories, []);
  }
});

test("a reversal of a prior expense produces a signed category and higher closing balance", () => {
  let ledger = post(fixture(), "2024-03-31", "expense", 701);
  ledger = reverseTransaction(
    ledger,
    ledger.transactions[0].id,
    "2024-04-01",
    "Test",
    "Correction",
  );
  const a = analyze(ledger, { start: "2024-04-01", end: "2024-05-31" });
  assert.equal(a.previous.start, "2024-02-01");
  assert.equal(a.previous.end, "2024-03-31");
  assert.equal(a.previous.expense, 701);
  assert.equal(a.unit, "month");
  assert.deepEqual(
    a.series.map((b) => [b.label, b.net, b.closing]),
    [
      ["เม.ย.", 701, 12_001],
      ["พ.ค.", 0, 12_001],
    ],
  );
  assert.deepEqual(a.expenseCategories, [
    { id: "out", name: "O", amount: -701 },
  ]);
  assert.equal(a.expenseCount, 1);
});

test("long selections keep all months, clip edge buckets and never introduce gaps", () => {
  const ledger = post(
    post(fixture(), "2024-02-19", "income", 501),
    "2025-08-23",
    "expense",
    50,
  );
  for (const [end, unit] of [
    ["2025-07-15", "month"],
    ["2025-08-23", "quarter"],
    ["2031-03-20", "year"],
    ["9999-12-31", "year"],
  ]) {
    const filter = { start: "2024-02-19", end };
    const result = analyze(ledger, filter);
    assert.equal(result.unit, unit);
    assert.equal(result.series[0].start, filter.start);
    assert.equal(result.series.at(-1).end, filter.end);
    assert.ok(result.series.length <= 21);
    for (let i = 1; i < result.series.length; i++) {
      const prior = result.series[i - 1];
      const current = result.series[i];
      assert.equal(
        Date.parse(current.start) - Date.parse(prior.end),
        86_400_000,
      );
    }
    for (const bucket of result.series) {
      const summary = summarize(ledger, {
        start: bucket.start,
        end: bucket.end,
      });
      assert.equal(bucket.closing, summary.closing);
      assert.equal(bucket.count, summary.transactions.length);
      assert.equal(bucket.net, summary.net);
    }
  }
  assert.equal(
    analyze(ledger, { start: "2024-12-01", end: "2025-01-31" }).series[1].label,
    "ม.ค. 68",
  );
});
