import test from "node:test";
import assert from "node:assert/strict";
import { showcaseLedger } from "../src/showcase.js";
import { renderApp } from "../src/ui.js";
import { reverseTransaction, summarize, money } from "../src/domain.js";

const ledger = showcaseLedger();
const all = { start: "2026-04-01", end: "2026-11-30", walletIds: [] };
function page(options = {}) {
  const state = {
    view: "dashboard",
    mode: "demo",
    filter: all,
    ledger,
    ...options,
  };
  return renderApp({
    ...state,
    summary: summarize(state.ledger, state.filter),
  });
}

test("preview is explicit, offers opening Excel and cannot write demo data into it", () => {
  const html = page();
  assert.match(html, /ข้อมูลตัวอย่าง/);
  assert.match(html, /data-action="open"/);
  assert.doesNotMatch(html, /data-action="save"/);
  assert.equal((html.match(/class="sample"/g) || []).length, 8);
  assert.match(html, /41.6%/);
  assert.match(html, /71.4%/);
  assert.doesNotMatch(html, /เทียบงวดก่อน/);
  assert.match(page({ chartMode: "table" }), /198,050.00/);
  assert.match(page({ chartMode: "balance" }), /คงเหลือสิ้นงวด/);
});

test("file view never mixes a demo label or number with the selected period", () => {
  const html = page({
    mode: "file",
    fileName: "local.xlsx",
    filter: { ...all, start: "2026-11-01" },
  });
  assert.doesNotMatch(html, /ข้อมูลตัวอย่าง|612,050.00/);
  assert.match(html, /99,200.00/);
  assert.match(html, /เทียบงวดก่อน/);
  assert.match(html, /เพิ่มขึ้น/);
  assert.match(html, /รายสัปดาห์/);
  assert.match(html, /data-action="export-pdf"/);
});

test("transfer display follows the selected side and flips on reversal", () => {
  const t = ledger.transactions.find((x) => x.type === "transfer");
  const amount = money(t.amountSatang);
  const view = (walletIds, book = ledger, date = t.date) =>
    page({
      view: "transactions",
      filter: { start: date, end: date, walletIds },
      ledger: book,
      drillType: "transfer",
      returnFilter: all,
    });
  assert(view([t.walletId]).includes("−" + amount));
  assert(view([t.toWalletId]).includes("+" + amount));
  assert(view([]).includes(">" + amount + "</span>"));
  const date = "2026-12-01";
  const reversed = reverseTransaction(ledger, t.id, date, "ทดสอบ", "ยกเลิก");
  assert(view([t.walletId], reversed, date).includes("+" + amount));
  assert(view([t.toWalletId], reversed, date).includes("−" + amount));
});

test("category drill-down shows only matching entries and a route back", () => {
  const t = ledger.transactions.find((r) => r.type === "expense");
  const html = page({
    view: "transactions",
    drillCategory: t.categoryId,
    returnFilter: all,
  });
  assert(html.includes(t.description));
  assert(
    !html.includes(
      ledger.transactions.find((r) => r.type === "income").description,
    ),
  );
  assert.match(html, /กลับภาพรวมเดิม/);
  assert.match(html, /ล้างตัวกรองรายการ/);
});
