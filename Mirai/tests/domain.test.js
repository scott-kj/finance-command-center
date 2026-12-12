import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyLedger,
  demoLedger,
  parseMoney,
  money,
  validateLedger,
  addTransaction,
  editTransaction,
  reverseTransaction,
  saveWallet,
  saveCategory,
  summarize,
} from "../src/domain.js";

const ACTOR = "ผู้ทดสอบ";
const MONTH = { start: "2026-12-01", end: "2026-12-31", walletIds: [] };
function setup() {
  let ledger = emptyLedger();
  ledger = saveWallet(
    ledger,
    { name: "ตัวอย่าง A", openingDate: "2026-12-01", openingSatang: 100_000 },
    ACTOR,
  );
  ledger = saveWallet(
    ledger,
    { name: "ตัวอย่าง B", openingDate: "2026-12-01", openingSatang: 20_000 },
    ACTOR,
  );
  ledger = saveCategory(ledger, { name: "รับตัวอย่าง", type: "income" }, ACTOR);
  ledger = saveCategory(
    ledger,
    { name: "จ่ายตัวอย่าง", type: "expense" },
    ACTOR,
  );
  return ledger;
}
function input(ledger, overrides = {}) {
  return {
    date: "2026-12-05",
    type: "expense",
    walletId: ledger.wallets[0].id,
    toWalletId: "",
    amountSatang: 12_345,
    categoryId: ledger.categories[1].id,
    description: "รายการสังเคราะห์",
    reference: "",
    ...overrides,
  };
}
function freeze(value) {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const child of Object.values(value)) freeze(child);
  }
  return value;
}

test("money input is exact, supports grouping and Thai digits, and formats safe-limit satang", () => {
  assert.equal(parseMoney("1,234.56"), 123456);
  assert.equal(parseMoney(" -๗๕.๐๙ "), -7509);
  assert.equal(parseMoney("0"), 0);
  assert.equal(parseMoney("90071992547409.91"), Number.MAX_SAFE_INTEGER);
  assert.equal(money(Number.MAX_SAFE_INTEGER), "90,071,992,547,409.91");
  assert.equal(money(-9), "-0.09");
  for (const value of [
    "",
    "1,23.00",
    "1.001",
    "1e4",
    "Infinity",
    "90071992547409.92",
    "12บาท",
    "--1",
  ])
    assert.throws(() => parseMoney(value));
  assert.throws(() => money(1.2));
});

test("operations create isolated ledgers and record actor, before/after, and revisions", () => {
  const ledger = freeze(setup());
  const added = addTransaction(ledger, input(ledger), ACTOR);
  assert.equal(ledger.transactions.length, 0);
  assert.equal(added.transactions.length, 1);
  assert.equal(added.revision, ledger.revision + 1);
  assert.equal(added.changes.at(-1).action, "transaction.add");
  assert.equal(added.changes.at(-1).actor, ACTOR);
  const revised = editTransaction(
    freeze(added),
    added.transactions[0].id,
    { amountSatang: 20_000 },
    "ผู้แก้ไข",
    "แก้จำนวนที่กรอก",
  );
  assert.equal(revised.transactions[0].revision, 2);
  assert.equal(added.transactions[0].amountSatang, 12_345);
  assert.equal(revised.changes.at(-1).before.amountSatang, 12_345);
  assert.equal(revised.changes.at(-1).after.amountSatang, 20_000);
  assert.equal(revised.changes.at(-1).reason, "แก้จำนวนที่กรอก");
  revised.changes.at(-1).after.description = "เปลี่ยนสำเนา";
  assert.equal(revised.transactions[0].description, "รายการสังเคราะห์");
  assert.throws(() =>
    editTransaction(added, added.transactions[0].id, {}, ACTOR, ""),
  );
});

test("income, spending and transfers reconcile and selected-wallet transfers are directional", () => {
  let ledger = setup();
  ledger = addTransaction(
    ledger,
    input(ledger, {
      type: "income",
      categoryId: ledger.categories[0].id,
      amountSatang: 50_000,
    }),
    ACTOR,
  );
  ledger = addTransaction(
    ledger,
    input(ledger, { amountSatang: 15_000 }),
    ACTOR,
  );
  ledger = addTransaction(
    ledger,
    input(ledger, {
      type: "transfer",
      toWalletId: ledger.wallets[1].id,
      categoryId: "",
      amountSatang: 25_000,
    }),
    ACTOR,
  );
  const summary = summarize(ledger, MONTH);
  assert.deepEqual(
    [
      summary.opening,
      summary.income,
      summary.expense,
      summary.transferIn,
      summary.transferOut,
      summary.closing,
      summary.net,
    ],
    [120_000, 50_000, 15_000, 25_000, 25_000, 155_000, 35_000],
  );
  assert.equal(
    summary.categories.reduce((n, row) => n + row.amount, 0),
    65_000,
  );
  const destination = summarize(ledger, {
    ...MONTH,
    walletIds: [ledger.wallets[1].id, ledger.wallets[1].id],
  });
  assert.equal(destination.wallets.length, 1);
  assert.deepEqual(
    [
      destination.income,
      destination.expense,
      destination.transferIn,
      destination.transferOut,
      destination.closing,
    ],
    [0, 0, 25_000, 0, 45_000],
  );
});

test("arbitrary periods include earlier activity in opening and both date boundaries", () => {
  let ledger = setup();
  for (const [date, amountSatang] of [
    ["2026-12-01", 10_000],
    ["2026-12-05", 20_000],
    ["2026-12-10", 30_000],
    ["2026-12-11", 40_000],
  ])
    ledger = addTransaction(
      ledger,
      input(ledger, { date, amountSatang }),
      ACTOR,
    );
  const report = summarize(ledger, {
    start: "2026-12-05",
    end: "2026-12-10",
    walletIds: [ledger.wallets[0].id],
  });
  assert.deepEqual(
    [
      report.opening,
      report.expense,
      report.closing,
      report.transactions.length,
    ],
    [90_000, 50_000, 40_000, 2],
  );
  const later = summarize(ledger, { start: "2027-01-01", end: "2027-01-31" });
  assert.equal(later.transactions.length, 0);
  assert.equal(later.opening, 20_000);
});

test("cancellation reverses the expense on cancellation date while original period is unchanged", () => {
  let ledger = setup();
  ledger = addTransaction(
    ledger,
    input(ledger, { amountSatang: 10_000 }),
    ACTOR,
  );
  const original = ledger.transactions[0];
  const reversed = reverseTransaction(
    freeze(ledger),
    original.id,
    "2027-01-02",
    ACTOR,
    "ยกเลิกตามคำขอ",
  );
  assert.deepEqual(reversed.transactions[0], original);
  assert.equal(summarize(reversed, MONTH).expense, 10_000);
  const january = summarize(reversed, {
    start: "2027-01-01",
    end: "2027-01-31",
  });
  assert.deepEqual(
    [january.opening, january.expense, january.closing],
    [110_000, -10_000, 120_000],
  );
  assert.equal(january.categories[0].amount, -10_000);
  assert.throws(() =>
    reverseTransaction(reversed, original.id, "2027-01-03", ACTOR, "ซ้ำ"),
  );
  assert.throws(() =>
    reverseTransaction(
      reversed,
      reversed.transactions[1].id,
      "2027-01-03",
      ACTOR,
      "ซ้ำ",
    ),
  );
  assert.throws(() =>
    editTransaction(reversed, original.id, { amountSatang: 1 }, ACTOR, "แก้"),
  );
  assert.throws(() =>
    editTransaction(
      reversed,
      reversed.transactions[1].id,
      { amountSatang: 1 },
      ACTOR,
      "แก้",
    ),
  );
  assert.throws(() =>
    reverseTransaction(ledger, original.id, "2026-12-04", ACTOR, "ก่อนรายการ"),
  );
});

test("transfer cancellation reverses both wallet legs and never becomes income or expense", () => {
  let ledger = setup();
  ledger = addTransaction(
    ledger,
    input(ledger, {
      type: "transfer",
      toWalletId: ledger.wallets[1].id,
      categoryId: "",
      amountSatang: 25_000,
    }),
    ACTOR,
  );
  ledger = reverseTransaction(
    ledger,
    ledger.transactions[0].id,
    "2026-12-08",
    ACTOR,
    "โอนผิด",
  );
  const all = summarize(ledger, MONTH);
  assert.deepEqual(
    [all.income, all.expense, all.transferIn, all.transferOut, all.closing],
    [0, 0, 0, 0, 120_000],
  );
  const cancellation = summarize(ledger, {
    start: "2026-12-08",
    end: "2026-12-08",
    walletIds: [ledger.wallets[1].id],
  });
  assert.deepEqual(
    [cancellation.opening, cancellation.transferIn, cancellation.closing],
    [45_000, -25_000, 20_000],
  );
});

test("income cancellation reports a signed income reversal", () => {
  let ledger = setup();
  ledger = addTransaction(
    ledger,
    input(ledger, {
      type: "income",
      categoryId: ledger.categories[0].id,
      amountSatang: 5000,
    }),
    ACTOR,
  );
  ledger = reverseTransaction(
    ledger,
    ledger.transactions[0].id,
    "2026-12-07",
    ACTOR,
    "รับผิดรายการ",
  );
  assert.equal(
    summarize(ledger, { start: "2026-12-07", end: "2026-12-07" }).income,
    -5000,
  );
});

test("real dates, opening cutoffs, and report coverage are enforced explicitly", () => {
  const ledger = setup();
  for (const invalid of [
    "2026-02-29",
    "2026-13-01",
    "2026-04-31",
    "01/12/2026",
  ])
    assert.throws(() =>
      addTransaction(ledger, input(ledger, { date: invalid }), ACTOR),
    );
  assert.throws(
    () => addTransaction(ledger, input(ledger, { date: "2026-11-30" }), ACTOR),
    /ก่อนวันที่ยอดตั้งต้น/,
  );
  assert.throws(
    () => summarize(ledger, { start: "2026-11-01", end: "2026-11-30" }),
    /ก่อนฐานประวัติ/,
  );
  assert.throws(() =>
    summarize(ledger, { start: "2026-12-10", end: "2026-12-01" }),
  );
  assert.throws(() => summarize(ledger, { ...MONTH, walletIds: ["missing"] }));
  let laterWallet = saveWallet(
    ledger,
    { id: ledger.wallets[1].id, openingDate: "2026-12-10" },
    ACTOR,
  );
  assert.throws(
    () =>
      addTransaction(
        laterWallet,
        input(laterWallet, {
          type: "transfer",
          toWalletId: laterWallet.wallets[1].id,
          categoryId: "",
        }),
        ACTOR,
      ),
    /ปลายทาง/,
  );
});

test("whole-ledger validation rejects direct Excel duplicate IDs, foreign references and wrong categories", () => {
  let ledger = setup();
  ledger = addTransaction(ledger, input(ledger), ACTOR);
  for (const mutate of [
    (copy) => copy.wallets.push(structuredClone(copy.wallets[0])),
    (copy) => copy.transactions.push(structuredClone(copy.transactions[0])),
    (copy) => {
      copy.transactions[0].walletId = "missing";
    },
    (copy) => {
      copy.transactions[0].categoryId = copy.categories[0].id;
    },
    (copy) => {
      copy.transactions[0].amountSatang = -100;
    },
    (copy) => {
      copy.transactions[0].date = "2026-02-30";
    },
    (copy) => {
      copy.transactions[0].createdBy = "";
    },
    (copy) => {
      copy.transactions[0].createdAt = "yesterday";
    },
    (copy) => {
      copy.transactions[0].revision = 0;
    },
    (copy) => {
      copy.wallets[1].id = ` ${copy.wallets[1].id} `;
    },
    (copy) => {
      copy.wallets[0].openingDate = "2026-12-10";
    },
    (copy) => {
      copy.changes[0].before = "not-an-object";
    },
  ]) {
    const corrupted = structuredClone(ledger);
    mutate(corrupted);
    assert.throws(() => validateLedger(corrupted));
  }
});

test("a corrupt or duplicated reversal is rejected from a whole imported ledger", () => {
  let ledger = setup();
  ledger = addTransaction(ledger, input(ledger), ACTOR);
  ledger = reverseTransaction(
    ledger,
    ledger.transactions[0].id,
    "2026-12-06",
    ACTOR,
    "ยกเลิก",
  );
  for (const mutate of [
    (copy) => {
      copy.transactions[1].amountSatang += 1;
    },
    (copy) => {
      copy.transactions[1].walletId = copy.wallets[1].id;
    },
    (copy) => {
      copy.transactions[1].reference = "changed";
    },
    (copy) => {
      copy.transactions[1].reversalOf = "missing";
    },
    (copy) => {
      copy.transactions.push({ ...copy.transactions[1], id: "extra-reversal" });
    },
  ]) {
    const copy = structuredClone(ledger);
    mutate(copy);
    assert.throws(() => validateLedger(copy));
  }
});

test("invalid transfers and non-integer or overflowing money fail without mutating the input", () => {
  const ledger = freeze(setup());
  for (const overrides of [
    { type: "transfer", categoryId: "", toWalletId: ledger.wallets[0].id },
    { type: "transfer", categoryId: "", toWalletId: "missing" },
    { type: "transfer", toWalletId: ledger.wallets[1].id },
    { toWalletId: ledger.wallets[1].id },
    { amountSatang: 0 },
    { amountSatang: 1.5 },
    { amountSatang: MAX_SAFE_PLUS_ONE() },
  ])
    assert.throws(() =>
      addTransaction(ledger, input(ledger, overrides), ACTOR),
    );
  const big = emptyLedger();
  const one = saveWallet(
    big,
    {
      name: "ใหญ่",
      openingDate: "2026-12-01",
      openingSatang: Number.MAX_SAFE_INTEGER,
    },
    ACTOR,
  );
  assert.throws(
    () =>
      saveWallet(
        one,
        { name: "เพิ่ม", openingDate: "2026-12-01", openingSatang: 1 },
        ACTOR,
      ),
    /เกินขอบเขต/,
  );
  assert.equal(ledger.transactions.length, 0);
});
function MAX_SAFE_PLUS_ONE() {
  return Number.MAX_SAFE_INTEGER + 1;
}

test("wallet/category edits retain IDs, archive blocks new use, and existing history stays valid", () => {
  let ledger = setup();
  ledger = addTransaction(ledger, input(ledger), ACTOR);
  const categoryId = ledger.categories[1].id;
  assert.throws(() =>
    saveCategory(ledger, { id: categoryId, type: "income" }, ACTOR),
  );
  assert.throws(() =>
    saveWallet(
      ledger,
      { id: ledger.wallets[0].id, openingDate: "2026-12-06" },
      ACTOR,
    ),
  );
  ledger = saveCategory(
    ledger,
    { id: categoryId, name: "ค่าใช้จ่ายใหม่", archived: true },
    ACTOR,
  );
  assert.equal(ledger.categories[1].id, categoryId);
  assert.equal(summarize(ledger, MONTH).categories[0].name, "ค่าใช้จ่ายใหม่");
  assert.throws(() => addTransaction(ledger, input(ledger), ACTOR), /เก็บถาวร/);
  ledger = saveWallet(
    ledger,
    { id: ledger.wallets[0].id, archived: true },
    ACTOR,
  );
  assert.doesNotThrow(() => validateLedger(ledger));
  assert.doesNotThrow(() =>
    reverseTransaction(
      ledger,
      ledger.transactions[0].id,
      "2026-12-09",
      ACTOR,
      "แก้ประวัติที่เก็บแล้ว",
    ),
  );
});

test("empty and synthetic demo ledgers validate and the report equation holds for every wallet", () => {
  assert.deepEqual(summarize(emptyLedger(), MONTH).wallets, []);
  const demo = demoLedger();
  validateLedger(demo);
  assert.equal(demo.wallets.length, 3);
  assert(demo.transactions.length >= 12);
  assert(demo.transactions.every((row) => row.date.startsWith("2026-12")));
  assert(demo.transactions.some((row) => row.reversalOf));
  const report = summarize(demo, MONTH);
  for (const row of report.wallets)
    assert.equal(
      row.closing,
      row.opening + row.income - row.expense + row.transferIn - row.transferOut,
    );
  assert.equal(
    report.closing,
    report.opening + report.net + report.transferIn - report.transferOut,
  );
});
