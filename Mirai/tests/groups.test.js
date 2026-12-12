import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { groupOf, iconOf, ICON_LABELS } from "../src/category-groups.js";
import {
  demoLedger,
  emptyLedger,
  renameGroup,
  saveCategory,
  summarize,
  validateLedger,
} from "../src/domain.js";
import { readWorkbook, writeWorkbook, exportReport } from "../src/workbook.js";

const actor = "ผู้ทดสอบ";
const period = { start: "2026-12-01", end: "2026-12-31" };
const tea = { type: "expense", name: "ชาและกาแฟ" };
const food = { type: "expense", name: "ค่าอาหารกลางวัน" };
const group = "อาหารและเครื่องดื่ม";

test("old categories get display defaults without changing ledger values", () => {
  const ledger = saveCategory(emptyLedger(), tea, actor);
  const before = structuredClone(ledger);
  const leaf = ledger.categories[0];
  assert.equal(groupOf(leaf), group);
  assert.equal(iconOf(leaf), "coffee");
  assert.equal(groupOf(food), group);
  assert.equal(iconOf(food), "food");
  assert.notEqual(groupOf({ ...food, type: "income" }), group);
  assert.deepEqual(ledger, before);
  const renamed = saveCategory(ledger, { id: leaf.id, name: "น้ำชา" }, actor);
  assert.equal(renamed.categories[0].group, group);
  assert.equal(renamed.categories[0].icon, "coffee");
});

test("a group rename includes archived leaves, preserves IDs and is scoped by type", () => {
  let ledger = saveCategory(emptyLedger(), tea, actor);
  ledger = saveCategory(ledger, { ...food, archived: true }, actor);
  ledger = saveCategory(ledger, { ...food, type: "income", group }, actor);
  const before = structuredClone(ledger);
  const updated = renameGroup(ledger, "expense", group, "เลี้ยงรับรอง", actor);
  assert.deepEqual(ledger, before);
  assert.deepEqual(updated.categories.map(groupOf), [
    "เลี้ยงรับรอง",
    "เลี้ยงรับรอง",
    group,
  ]);
  assert.deepEqual(
    updated.categories.map((c) => c.id),
    ledger.categories.map((c) => c.id),
  );
  assert.equal(updated.revision, ledger.revision + 2);
  assert(
    updated.changes
      .slice(-2)
      .every(
        (change) =>
          change.action === "category.edit" &&
          change.actor === actor &&
          change.reason.includes(group) &&
          change.after.group === "เลี้ยงรับรอง",
      ),
  );
  assert(updated.categories[1].archived);
});

test("invalid metadata and ambiguous group merges fail without modifying the source", () => {
  let ledger = saveCategory(emptyLedger(), tea, actor);
  ledger = saveCategory(ledger, { ...food, group: "Training" }, actor);
  const before = structuredClone(ledger);
  const row = ledger.categories[0];
  for (const bad of [
    { group: "" },
    { group: "A".repeat(101) },
    { group: 1 },
    { icon: "constructor" },
    { icon: "__proto__" },
    { icon: ["book"] },
  ]) {
    assert.throws(() => saveCategory(ledger, { id: row.id, ...bad }, actor));
    assert.throws(() =>
      validateLedger({ ...ledger, categories: [{ ...row, ...bad }] }),
    );
  }
  assert.throws(() => renameGroup(ledger, "expense", group, "training", actor));
  assert.throws(() => renameGroup(ledger, "transfer", group, "งาน", actor));
  assert.throws(() => renameGroup(ledger, "expense", "ไม่มี", "งาน", actor));
  assert.throws(() => renameGroup(ledger, "expense", group, "งาน", " "));
  assert.deepEqual(ledger, before);
});

async function open(bytes) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  return book;
}

test("category metadata survives the editable workbook and appears in reports", async () => {
  const source = demoLedger();
  const row = source.categories.find((c) => c.type === "expense");
  const target = saveCategory(
    source,
    { id: row.id, group: "งานบริการ", icon: "office" },
    actor,
  );
  const saved = await writeWorkbook(target);
  assert.deepEqual(await readWorkbook(saved), target);
  assert.deepEqual(target.transactions, source.transactions);
  const current = summarize(target, period);
  assert.equal(current.closing, summarize(source, period).closing);
  assert.equal(
    current.categories.find((c) => c.id === row.id).group,
    "งานบริการ",
  );
  const categories = (await open(saved)).getWorksheet("หมวด");
  assert.equal(categories.getCell("E1").value, "หมวดหลัก");
  assert.equal(categories.getCell("F1").value, "ไอคอน");
  assert.equal(categories.getCell("F2").dataValidation.type, "list");
  assert(categories.getColumn(6).values.includes(ICON_LABELS.office));
  const report = await open(await exportReport(target, period));
  assert(
    report.getWorksheet("รายหมวด").getColumn(5).values.includes("งานบริการ"),
  );
  assert(
    report
      .getWorksheet("รายละเอียด")
      .getColumn(11)
      .values.includes("งานบริการ"),
  );
});

test("previous four-column sheets remain readable and damaged headers still fail", async () => {
  const ledger = saveCategory(emptyLedger(), tea, actor);
  const book = await open(await writeWorkbook(ledger));
  const sheet = book.getWorksheet("หมวด");
  sheet.getCell("F1").value = null;
  await assert.rejects(
    readWorkbook(await book.xlsx.writeBuffer()),
    /หัวคอลัมน์/,
  );
  sheet.getCell("E1").value = null;
  assert.deepEqual(await readWorkbook(await book.xlsx.writeBuffer()), ledger);
  sheet.getCell("E2").value = "ข้อมูลนอกตาราง";
  await assert.rejects(
    readWorkbook(await book.xlsx.writeBuffer()),
    /นอกคอลัมน์/,
  );
});
