import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { demoLedger, summarize } from "../src/domain.js";
import { renderApp } from "../src/ui.js";
import {
  matchingRows,
  listTotals,
  hasEntryFilters,
} from "../src/list-filters.js";
import { packBriefing } from "../src/pack-briefing.js";

const ledger = demoLedger();
const filter = { start: "2026-12-01", end: "2026-12-31", walletIds: [] };
const state = {
  ledger,
  filter,
  summary: summarize(ledger, filter),
  view: "transactions",
  mode: "file",
  fileName: "synthetic.xlsx",
  actor: "ผู้ทดสอบ",
  theme: "dark",
};

test("Thai term, category, amount and order filters share the same scope", () => {
  const options = {
    ...state,
    drillType: "expense",
    drillGroup: "สำนักงานและสถานที่",
    drillCategory: ledger.categories.find((c) => c.name === "วัสดุสำนักงาน").id,
    amountMin: 12900,
    amountMax: 32500,
    search: "สำนักงาน B",
    sortOrder: "largest",
  };
  const amounts = (s) => matchingRows(s).map((t) => t.amountSatang);
  assert.deepEqual(amounts(options), [32500, 12900]);
  assert.deepEqual(
    amounts({ ...options, sortOrder: "smallest", search: "129.00 สำนักงาน" }),
    [12900],
  );
  assert.equal(listTotals(matchingRows(options)).expense, 45400);
  assert.deepEqual(amounts({ ...options, drillType: "income" }), []);
  assert.equal(hasEntryFilters({ ...state, amountMin: 0 }), true);
  assert.equal(hasEntryFilters({ ...state, search: "  " }), false);
});

test("reversals are detected across date boundaries and transfers stay separate", () => {
  const expense = { id: "a", type: "expense", amountSatang: 2500 };
  const reverse = { ...expense, id: "b", reversalOf: "a" };
  const transfer = { id: "c", type: "transfer", amountSatang: 5000 };
  const tx = [expense, reverse, transfer];
  const base = {
    ledger: { ...ledger, transactions: tx },
    summary: { transactions: tx },
  };
  assert.deepEqual(matchingRows({ ...base, entryStatus: "regular" }), [
    transfer,
  ]);
  assert.deepEqual(matchingRows({ ...base, entryStatus: "reversal" }), [
    reverse,
  ]);
  assert.deepEqual(
    matchingRows({
      ...base,
      entryStatus: "reversed",
      summary: { transactions: [expense] },
    }),
    [expense],
  );
  assert.deepEqual(listTotals(tx), {
    income: 0,
    expense: 0,
    transfer: 5000,
    net: 0,
    counts: { income: 0, expense: 2, transfer: 1 },
  });
  assert.equal(listTotals([reverse]).net, 2500);
});

test("ledger uses group, subcategory and icon without legacy source fields", () => {
  const row = state.summary.transactions.find((t) => t.amountSatang === 32500);
  const page = renderApp({
    ...state,
    summary: {
      ...state.summary,
      transactions: [{ ...row, originalCategory: "ซื้อสินค้า" }],
    },
  });
  assert(page.includes("สำนักงานและสถานที่ › วัสดุสำนักงาน"));
  assert(page.includes("cat-symbol symbol-office"));
  assert(!page.includes("ประเภทต้นทาง") && !page.includes("ซื้อสินค้า"));
  assert(page.includes('data-action="theme" aria-pressed="true"'));
  assert(page.includes("สรุปสำหรับผู้บริหาร"));
});

test("export packs A4 pages and preserves single PNG or all ZIP images", async () => {
  const pixel = new Blob(
    [
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    ],
    { type: "image/png" },
  );
  assert.equal((await packBriefing([pixel], "png")).bytes, pixel);
  const zip = await JSZip.loadAsync(
    (await packBriefing([pixel, pixel], "png")).bytes,
  );
  assert.deepEqual(Object.keys(zip.files), [
    "dashboard-01.png",
    "dashboard-02.png",
  ]);
  const pdf = await PDFDocument.load(
    (await packBriefing([pixel, pixel], "pdf")).bytes,
  );
  assert.equal(pdf.getPageCount(), 2);
  assert.equal(Math.round(pdf.getPage(0).getHeight()), 842);
  await assert.rejects(packBriefing([], "png"), /รายงาน/);
});
