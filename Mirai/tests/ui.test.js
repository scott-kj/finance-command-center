import test from "node:test";
import assert from "node:assert/strict";
import { renderApp, renderDialog, escapeHtml } from "../src/ui.js";
import {
  emptyLedger,
  demoLedger,
  saveWallet,
  saveCategory,
  addTransaction,
  reverseTransaction,
  summarize,
} from "../src/domain.js";

const filter = { start: "2026-12-01", end: "2026-12-31", walletIds: [] };
const emptySummary = () => ({
  opening: 0,
  income: 0,
  expense: 0,
  transferIn: 0,
  transferOut: 0,
  closing: 0,
  net: 0,
  wallets: [],
  categories: [],
  transactions: [],
});
function stateFor(ledger, overrides = {}) {
  const state = {
    ledger,
    view: "dashboard",
    filter,
    search: "",
    mode: "file",
    fileName: "synthetic.xlsx",
    actor: "ผู้ทดสอบ",
    dirty: false,
    busy: false,
    message: "",
    ...overrides,
  };
  try {
    state.summary = summarize(ledger, state.filter);
    state.summaryError = "";
  } catch (error) {
    state.summary = emptySummary();
    state.summaryError = error.message;
  }
  return state;
}
function buttonTag(html, action, id) {
  return (html.match(/<button\b[^>]*>/g) || []).find(
    (tag) =>
      tag.includes(`data-action="${action}"`) &&
      (!id || tag.includes(`data-id="${id}"`)),
  );
}

test("HTML escaping protects both text and form attributes without hiding literal data", () => {
  assert.equal(
    escapeHtml('<tag a="x">&\''),
    "&lt;tag a=&quot;x&quot;&gt;&amp;&#39;",
  );
  const hostile = '<img src=x onerror="alert(1)">';
  let ledger = saveWallet(
    emptyLedger(),
    { name: hostile, openingDate: "2026-12-01", openingSatang: 0 },
    "ผู้ทดสอบ",
  );
  ledger = saveCategory(
    ledger,
    { name: 'หมวด & "ตัวอย่าง"', type: "expense" },
    "ผู้ทดสอบ",
  );
  ledger = addTransaction(
    ledger,
    {
      date: "2026-12-02",
      type: "expense",
      walletId: ledger.wallets[0].id,
      categoryId: ledger.categories[0].id,
      amountSatang: 1234,
      description: hostile,
      reference: '" onfocus="alert(2)',
    },
    "ผู้ทดสอบ",
  );
  const html = renderApp(
    stateFor(ledger, {
      view: "transactions",
      actor: hostile,
      fileName: hostile,
    }),
  );
  const dialog = renderDialog("transaction", ledger, ledger.transactions[0]);
  for (const rendered of [html, dialog]) {
    assert(!rendered.includes(hostile));
    assert(rendered.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
    assert(!rendered.includes(' onfocus="alert(2)'));
  }
});

test("storage failure messages are visible, escaped and announced as alerts", () => {
  const state = stateFor(emptyLedger(), {
    message: { type: "error", text: "ไฟล์เปลี่ยน <reload>" },
  });
  const html = renderApp(state);
  assert.match(html, /role="alert"/);
  assert(html.includes("ไฟล์เปลี่ยน &lt;reload&gt;"));
  assert(!html.includes("<reload>"));
});

test("a wallet whose opening is after the report start does not crash management rendering", () => {
  const ledger = saveWallet(
    emptyLedger(),
    {
      name: "Synthetic late opening",
      openingDate: "2026-12-09",
      openingSatang: 50_000,
    },
    "ผู้ทดสอบ",
  );
  const state = stateFor(ledger, { view: "wallets" });
  assert(state.summaryError);
  let html;
  assert.doesNotThrow(() => {
    html = renderApp(state);
  });
  assert(html.includes("Synthetic late opening"));
  assert.match(html, /ก่อนฐานประวัติ|ก่อนวัน|ยังคำนวณ|ไม่สามารถคำนวณ|ไม่พร้อม/);
  assert(buttonTag(html, "edit-wallet", ledger.wallets[0].id));
});

test("a report ending before the opening date shows an unavailable state, not a fake zero balance", () => {
  const ledger = saveWallet(
    emptyLedger(),
    {
      name: "Synthetic future opening",
      openingDate: "2027-01-01",
      openingSatang: 50_000,
    },
    "ผู้ทดสอบ",
  );
  const state = stateFor(ledger, { view: "wallets" });
  const html = renderApp(state);
  assert.match(html, /ก่อนฐานประวัติ|ก่อนวัน|ยังคำนวณ|ไม่สามารถคำนวณ|ไม่พร้อม/);
  assert(!/<p class="wallet-balance numeric">0\.00/.test(html));
});

test("unsupported report coverage hides financial KPIs and disables both exports", () => {
  const ledger = saveWallet(
    emptyLedger(),
    {
      name: "Synthetic late opening",
      openingDate: "2026-12-09",
      openingSatang: 50_000,
    },
    "ผู้ทดสอบ",
  );
  const html = renderApp(stateFor(ledger));
  assert(!html.includes('class="metric-value"'));
  assert.match(buttonTag(html, "export-excel"), /\bdisabled\b/);
  assert.match(buttonTag(html, "export-pdf"), /\bdisabled\b/);
});

test("reversed originals and reversal entries cannot be edited or reversed again in the interface", () => {
  const ledger = demoLedger();
  const reversal = ledger.transactions.find((row) => row.reversalOf);
  const original = ledger.transactions.find(
    (row) => row.id === reversal.reversalOf,
  );
  const html = renderApp(stateFor(ledger, { view: "transactions" }));
  for (const record of [original, reversal]) {
    assert.match(
      buttonTag(html, "edit-transaction", record.id),
      /\bdisabled\b/,
    );
    assert.match(
      buttonTag(html, "reverse-transaction", record.id),
      /\bdisabled\b/,
    );
    assert.match(
      renderDialog("transaction", ledger, record),
      /<fieldset[^>]*\bdisabled\b/,
    );
  }
});

test("negative cancellation-period spending remains visible and charts avoid invalid numbers", () => {
  let ledger = demoLedger();
  const transaction = ledger.transactions.find(
    (row) =>
      row.type === "expense" &&
      !row.reversalOf &&
      !ledger.transactions.some((other) => other.reversalOf === row.id),
  );
  ledger = reverseTransaction(
    ledger,
    transaction.id,
    "2027-01-02",
    "ผู้ทดสอบ",
    "รายการสมมติ",
  );
  const state = stateFor(ledger, {
    filter: { start: "2027-01-01", end: "2027-01-31", walletIds: [] },
  });
  assert(state.summary.expense < 0);
  const html = renderApp(state);
  assert.match(html, /ค่าติดลบหมายถึงกลับรายการมากกว่ารายจ่าย/);
  assert(!html.includes("NaN"));
  assert(!html.includes("Infinity"));
});

test("unsaved work exposes a draft-copy recovery action for stale-file conflicts", () => {
  const html = renderApp(stateFor(demoLedger(), { dirty: true }));
  assert(buttonTag(html, "copy-draft"));
  assert(!/\bdisabled\b/.test(buttonTag(html, "copy-draft")));
  const busyHtml = renderApp(
    stateFor(demoLedger(), { dirty: true, busy: true }),
  );
  assert.match(buttonTag(busyHtml, "copy-draft"), /\bdisabled\b/);
});

test("history describes actual domain action codes rather than flattening every event into a generic action", () => {
  const html = renderApp(stateFor(demoLedger(), { view: "history" }));
  assert.match(html, /<h3>เพิ่มรายการ<\/h3>/);
  assert.match(html, /<h3>กลับรายการ<\/h3>/);
});

test("edit fields preserve exact cents and name limits match domain validation", () => {
  const ledger = emptyLedger();
  const wallet = {
    id: "synthetic",
    name: "Example",
    openingDate: "2026-12-01",
    openingSatang: Number.MAX_SAFE_INTEGER,
    archived: false,
  };
  const html = renderDialog("wallet", ledger, wallet);
  assert.match(html, /name="opening"[^>]*value="90071992547409\.91"/);
  assert.match(html, /name="name"[^>]*maxlength="100"/);
  assert.match(
    renderDialog("category", ledger),
    /name="name"[^>]*maxlength="100"/,
  );
});

test("empty workbook paths stay usable without fabricated transactions", () => {
  const ledger = emptyLedger();
  for (const view of [
    "dashboard",
    "transactions",
    "wallets",
    "categories",
    "history",
    "guide",
  ]) {
    const html = renderApp(stateFor(ledger, { view }));
    const mainId = html.match(/<main\b[^>]*id="([^"]+)"/)?.[1];
    assert(mainId);
    assert(html.includes(`href="#${mainId}"`));
    assert(!html.includes("NaN"));
    assert(!html.includes("undefined"));
  }
});
