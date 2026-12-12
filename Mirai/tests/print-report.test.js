import { test } from "node:test";
import assert from "node:assert/strict";
import { demoLedger, summarize } from "../src/domain.js";
import { renderPrintReport } from "../src/print-report.js";
const period = { start: "2026-12-01", end: "2026-12-31", walletIds: [] };
test("print includes both sides of a transfer, reversal sign, Thai year and draft labels", () => {
  const ledger = demoLedger();
  const transfer = ledger.transactions.find((t) => t.type === "transfer");
  const html = renderPrintReport(ledger, period, {
    isDraft: true,
    isDemo: true,
  });
  const source = ledger.wallets.find((w) => w.id === transfer.walletId).name;
  const dest = ledger.wallets.find((w) => w.id === transfer.toWalletId).name;
  assert.ok(html.includes(`${source} → ${dest}`));
  assert.ok(html.includes("2569"));
  assert.ok(html.includes("ร่างยังไม่ได้บันทึก"));
  assert.ok(html.includes("ข้อมูลสมมติ"));
  assert.ok(html.includes("-390.00"));
  assert.ok(summarize(ledger, period).closing > 0);
});
test("print preserves literal malicious-looking notes without executable markup", () => {
  const ledger = demoLedger();
  ledger.transactions[0].description = '<img src=x onerror="alert(1)">';
  const html = renderPrintReport(ledger, period);
  assert.ok(html.includes("&lt;img"));
  assert.ok(!html.includes("<img"));
});
