import test from "node:test";
import assert from "node:assert/strict";
import { buildBriefing } from "../src/briefing.js";
import { showcaseLedger } from "../src/showcase.js";
import {
  summarize,
  saveWallet,
  reverseTransaction,
  saveCategory,
  addTransaction,
} from "../src/domain.js";

const all = { start: "2026-04-01", end: "2026-11-30", walletIds: [] };
function state(ledger = showcaseLedger(), filter = all) {
  return {
    ledger,
    filter,
    summary: summarize(ledger, filter),
    mode: "file",
    dirty: false,
  };
}

// Record semantic content without a browser or any production workbook.
function paper(t, fail = false) {
  const pages = [];
  const fonts = [];
  let labels = [];
  const point = (...values) => assert(values.every(Number.isFinite));
  const ctx = {
    createLinearGradient() {
      return { addColorStop() {} };
    },
    save() {},
    restore() {},
    beginPath() {},
    stroke() {},
    fill() {},
    closePath() {},
    moveTo: point,
    lineTo: point,
    bezierCurveTo: point,
    arc: point,
    roundRect: point,
    translate: point,
    scale: point,
    fillText(text, x, y, width) {
      point(x, y, width);
      assert(x >= 0 && x <= 1200 && y >= 0 && y <= 1697 && width > 0);
      assert.match(this.font, /Prompt/);
      assert.doesNotMatch(text, /NaN|Infinity|undefined/);
      labels.push(text);
    },
  };
  const canvas = {
    getContext() {
      return ctx;
    },
    toBlob(resolve, type) {
      assert.deepEqual(
        [this.width, this.height, type],
        [2400, 3394, "image/png"],
      );
      pages.push(labels.join("\n"));
      labels = [];
      resolve(fail ? null : new Blob([], { type }));
    },
  };
  const old = globalThis.document;
  globalThis.document = {
    fonts: {
      load(value) {
        fonts.push(value);
        return Promise.resolve([]);
      },
    },
    createElement(tag) {
      assert.equal(tag, "canvas");
      return canvas;
    },
  };
  t.after(() => {
    if (old) globalThis.document = old;
    else delete globalThis.document;
  });
  return { pages, fonts, canvas };
}

test("A4 executive image includes totals and trends but no source, actor, notes or references", async (t) => {
  const { pages, fonts, canvas } = paper(t);
  const report = state();
  report.mode = "demo";
  report.dirty = true;
  const blobs = await buildBriefing(report);
  assert.equal(blobs.length, 1);
  assert.equal(blobs[0].type, "image/png");
  assert.equal(canvas.width, 0);
  assert.equal(fonts.length, 4);
  const [text] = pages;
  assert.match(text, /ข้อมูลตัวอย่าง.*ฉบับร่าง/);
  assert.match(text, /289,249\.50/);
  assert.match(text, /436,700\.50/);
  assert.match(text, /612,050\.00/);
  assert.match(text, /แนวโน้มรายรับและรายจ่ายรายเดือน/);
  assert.match(text, /สัดส่วนรายจ่ายตามหมวดหลัก/);
  assert.match(text, /สัดส่วนรายจ่ายรายเดือน/);
  assert.match(text, /15,600\.00/);
  assert.doesNotMatch(text, /DEMO-|ทีมสาธิต|ข้อมูลสมมติสำหรับสาธิต/);
  for (const row of report.ledger.transactions)
    assert(!text.includes(row.description));
});

test("report honors the one-account scope and compares with the correct interval", async (t) => {
  const { pages } = paper(t);
  await buildBriefing(
    state(showcaseLedger(), {
      ...all,
      start: "2026-11-01",
      walletIds: ["training"],
    }),
  );
  assert.match(pages[0], /งบฝึกอบรม/);
  assert.doesNotMatch(pages[0], /งบกิจกรรมทีม|ข้อมูลตัวอย่าง|ฉบับร่าง/);
  assert.match(pages[0], /42,000\.00/);
  assert.match(pages[0], /เมื่อเทียบกับ.*ต\.ค\./);
});

test("additional account pages carry the date, draft flag and full totals", async (t) => {
  const { pages } = paper(t);
  let book = showcaseLedger();
  for (let i = 1; i <= 21; i++) {
    book = saveWallet(
      book,
      { name: "บัญชีสำรอง " + i, openingDate: all.start, openingSatang: 100 },
      "ผู้ทดสอบ",
    );
  }
  const blobs = await buildBriefing({ ...state(book), dirty: true });
  assert.equal(blobs.length, 3);
  assert(
    pages.every((p) => p.includes("ฉบับร่าง") && p.includes("289,270.50")),
  );
  assert.match(pages[1], /บัญชีสำรอง 20/);
  assert.match(pages[2], /บัญชีสำรอง 21/);
  assert.match(pages[2], /หน้า 3 \/ 3/);
});

test("reversal-only and inactive intervals do not imply positive spending shares", async (t) => {
  const { pages } = paper(t);
  const book = showcaseLedger();
  const row = book.transactions.find((t) => t.type === "expense");
  const reversed = reverseTransaction(
    book,
    row.id,
    "2026-12-01",
    "ผู้ทดสอบ",
    "ยกเลิก",
  );
  await buildBriefing(
    state(reversed, { ...all, start: "2026-12-01", end: "2026-12-01" }),
  );
  await buildBriefing(
    state(book, { ...all, start: "2026-12-01", end: "2026-12-31" }),
  );
  assert.match(pages[0], /มียอดติดลบ/);
  assert.match(pages[0], /-14,000\.00/);
  assert.match(pages[1], /ไม่พบรายการ/);
});

test("large category sets have one clearly labelled combined remainder", async (t) => {
  const { pages } = paper(t);
  let book = showcaseLedger();
  for (let i = 0; i < 7; i++) {
    book = saveCategory(
      book,
      {
        type: "expense",
        name: "รายการทดสอบ " + i,
        group: "กลุ่มใหม่ " + i,
        icon: "office",
      },
      "ผู้ทดสอบ",
    );
    book = addTransaction(
      book,
      {
        type: "expense",
        categoryId: book.categories.at(-1).id,
        walletId: "events",
        date: all.end,
        amountSatang: 12345,
        description: "ค่าใช้จ่ายทดสอบ",
      },
      "ผู้ทดสอบ",
    );
  }
  await buildBriefing(state(book));
  assert.match(pages[0], /อีก \d+ หมวดรวมกัน/);
});

test("unavailable reports and failed PNG encoding return a clear error", async (t) => {
  const { canvas } = paper(t, true);
  await assert.rejects(
    buildBriefing({ ...state(), summaryError: "ช่วงเวลาไม่ถูกต้อง" }),
    /ช่วงเวลาไม่ถูกต้อง/,
  );
  await assert.rejects(buildBriefing(state()), /สร้างภาพรายงานไม่สำเร็จ/);
  assert.equal(canvas.width, 0);
});
