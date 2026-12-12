import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { emptyLedger, summarize } from "../src/domain.js";
import { readWorkbook, writeWorkbook, exportReport } from "../src/workbook.js";

const at = "2026-12-09T08:00:00.000Z";
function transaction(id, fields = {}) {
  return {
    id,
    date: "2026-12-01",
    type: "income",
    walletId: "W-1",
    toWalletId: "",
    amountSatang: 10000,
    categoryId: "C-IN",
    description: "รายการสมมติ",
    reference: "",
    revision: 1,
    createdAt: at,
    createdBy: "ผู้ทดสอบ",
    updatedAt: at,
    updatedBy: "ผู้ทดสอบ",
    reversalOf: "",
    sourceKey: "",
    originalCategory: "",
    ...fields,
  };
}
function fixture() {
  return {
    schemaVersion: 1,
    revision: 7,
    wallets: [
      {
        id: "W-1",
        name: "เงินสดสมมติ",
        openingDate: "2026-01-01",
        openingSatang: 100000,
        archived: false,
      },
      {
        id: "W-2",
        name: "ธนาคารสมมติ",
        openingDate: "2026-01-01",
        openingSatang: 0,
        archived: false,
      },
    ],
    categories: [
      { id: "C-IN", name: "รับสมมติ", type: "income", archived: false },
      { id: "C-OUT", name: "จ่ายสมมติ", type: "expense", archived: false },
    ],
    transactions: [
      transaction("T-1"),
      transaction("T-2", {
        date: "2026-12-02",
        type: "expense",
        categoryId: "C-OUT",
        amountSatang: 2500,
      }),
      transaction("T-3", {
        date: "2026-12-03",
        type: "transfer",
        toWalletId: "W-2",
        categoryId: "",
        amountSatang: 3000,
      }),
    ],
    changes: [],
  };
}
async function load(bytes) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  return book;
}
async function changed(ledger, callback) {
  const book = await load(await writeWorkbook(ledger));
  callback(book);
  return new Uint8Array(await book.xlsx.writeBuffer());
}

test("normalized workbook round trip retains every ledger field and caller data", async () => {
  const ledger = fixture();
  ledger.wallets[1].openingSatang = -12345;
  ledger.transactions[0].reference = "เอกสารไทย ๑/๒";
  ledger.transactions[0].originalCategory = "ประเภทเดิม";
  ledger.changes.push({
    id: "A-1",
    at,
    actor: "ผู้ทดสอบ",
    action: "edit",
    entityId: "T-1",
    before: {
      amountSatang: 9000,
      nested: { ok: true, values: [1, "ไทย", null] },
    },
    after: { amountSatang: 10000 },
    reason: "แก้ข้อมูลสมมติ",
  });
  const before = structuredClone(ledger);
  const bytes = await writeWorkbook(ledger);
  assert.ok(bytes instanceof Uint8Array);
  assert.deepEqual(
    await readWorkbook(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    ),
    ledger,
  );
  assert.deepEqual(ledger, before);
});

test("blank template has Thai headers, Excel tables, validators and opens empty", async () => {
  const bytes = await writeWorkbook(emptyLedger());
  assert.deepEqual(await readWorkbook(bytes), emptyLedger());
  const book = await load(bytes);
  assert.equal(
    book.getWorksheet("รายการ").getCell("F1").value,
    "จำนวนเงิน (บาท)",
  );
  assert.ok(book.getWorksheet("รายการ").getTable("MiraiTransactions"));
  assert.equal(
    book.getWorksheet("รายการ").getCell("C2").dataValidation.type,
    "list",
  );
  assert.equal(
    book.getWorksheet("รายการ").getCell("F2").dataValidation.type,
    "custom",
  );
});

test("input formula is rejected even when its cached number looks valid", async () => {
  const bytes = await changed(fixture(), (b) => {
    b.getWorksheet("รายการ").getCell("F2").value = {
      formula: "50+50",
      result: 100,
    };
  });
  await assert.rejects(readWorkbook(bytes), /สูตร/);
});

test("text beginning with formula characters remains literal in ledger and report", async () => {
  const ledger = fixture();
  ledger.transactions[0].description =
    '=HYPERLINK("https://example.invalid","ข้อความ")';
  ledger.transactions[0].reference = "+SUM(1,2)";
  const bytes = await writeWorkbook(ledger);
  const book = await load(bytes);
  assert.equal(
    book.getWorksheet("รายการ").getCell("H2").type,
    ExcelJS.ValueType.String,
  );
  assert.equal(
    (await readWorkbook(bytes)).transactions[0].description,
    ledger.transactions[0].description,
  );
  const report = await load(
    await exportReport(ledger, {
      start: "2026-12-01",
      end: "2026-12-31",
      walletIds: [],
    }),
  );
  let matchingRow;
  report.getWorksheet("รายละเอียด").eachRow((row) => {
    if (row.getCell(1).value === "T-1") matchingRow = row;
  });
  assert.equal(matchingRow.getCell(8).type, ExcelJS.ValueType.String);
  assert.equal(
    matchingRow.getCell(8).value,
    ledger.transactions[0].description,
  );
});

test("reject duplicate IDs and corrupt references through full domain validation", async () => {
  await assert.rejects(
    readWorkbook(
      await changed(fixture(), (b) => {
        b.getWorksheet("รายการ").getCell("A3").value = "T-1";
      }),
    ),
    /ซ้ำ/,
  );
  await assert.rejects(
    readWorkbook(
      await changed(fixture(), (b) => {
        b.getWorksheet("รายการ").getCell("D2").value = "UNKNOWN";
      }),
    ),
    /กอง|กระเป๋า/,
  );
});

test("reject extra worksheets, extra data columns and overwritten schema headers", async () => {
  await assert.rejects(
    readWorkbook(
      await changed(fixture(), (b) =>
        b.addWorksheet("ข้อมูลส่วนตัว").addRow(["ห้ามลบทิ้ง"]),
      ),
    ),
    /ชีต/,
  );
  await assert.rejects(
    readWorkbook(
      await changed(fixture(), (b) => {
        b.getWorksheet("รายการ").getCell("R2").value = "ห้ามลบทิ้ง";
      }),
    ),
    /นอกคอลัมน์/,
  );
  await assert.rejects(
    readWorkbook(
      await changed(fixture(), (b) => {
        b.getWorksheet("รายการ").getCell("A1").value = "เปลี่ยนหัว";
      }),
    ),
    /หัวคอลัมน์/,
  );
});

test("reject modified guide content rather than silently discarding notes", async () => {
  await assert.rejects(
    readWorkbook(
      await changed(fixture(), (b) => {
        b.getWorksheet("คำแนะนำ").getCell("B2").value = "บันทึกส่วนตัว";
      }),
    ),
    /คำแนะนำ/,
  );
});

test("plain numeric baht must have exact cents; text amounts are not silently coerced", async () => {
  for (const value of [1.001, "100.00", true]) {
    await assert.rejects(
      readWorkbook(
        await changed(fixture(), (b) => {
          b.getWorksheet("รายการ").getCell("F2").value = value;
        }),
      ),
      /บาท|ทศนิยม/,
    );
  }
  const ledger = fixture();
  ledger.transactions[0].amountSatang = 29;
  assert.equal(
    (await readWorkbook(await writeWorkbook(ledger))).transactions[0]
      .amountSatang,
    29,
  );
});

test("Excel dates accepted as whole UTC days; time components rejected", async () => {
  const bytes = await changed(fixture(), (b) => {
    b.getWorksheet("รายการ").getCell("B2").value = new Date(
      "2026-12-01T00:00:00.000Z",
    );
    b.getWorksheet("รายการ").getCell("B2").numFmt = "yyyy-mm-dd";
  });
  assert.equal((await readWorkbook(bytes)).transactions[0].date, "2026-12-01");
  await assert.rejects(
    readWorkbook(
      await changed(fixture(), (b) => {
        b.getWorksheet("รายการ").getCell("B2").value = new Date(
          "2026-12-01T12:30:00.000Z",
        );
        b.getWorksheet("รายการ").getCell("B2").numFmt = "yyyy-mm-dd hh:mm";
      }),
    ),
    /ไม่มีเวลา/,
  );
});

test("audit before/after JSON type, syntax and cell size are guarded", async () => {
  const ledger = fixture();
  ledger.changes.push({
    id: "A-1",
    at,
    actor: "ผู้ทดสอบ",
    action: "edit",
    entityId: "T-1",
    before: null,
    after: { amountSatang: 10000 },
    reason: "",
  });
  for (const value of [
    "{broken",
    "[]",
    '"plain text"',
    '{"__proto__":{"x":1}}',
  ]) {
    await assert.rejects(
      readWorkbook(
        await changed(ledger, (b) => {
          b.getWorksheet("ประวัติ").getCell("F2").value = value;
        }),
      ),
      /JSON|object|คีย์/,
    );
  }
  ledger.changes[0].after = { description: "x".repeat(32001) };
  await assert.rejects(writeWorkbook(ledger), /ยาว|32000|JSON/);
});

test("reversal workbook/report preserve original and negative effective contribution", async () => {
  const ledger = fixture();
  ledger.transactions.push(
    transaction("T-4", {
      ...ledger.transactions[1],
      id: "T-4",
      date: "2026-12-04",
      reversalOf: "T-2",
    }),
  );
  const roundtrip = await readWorkbook(await writeWorkbook(ledger));
  const filter = { start: "2026-12-01", end: "2026-12-31", walletIds: [] };
  const summary = summarize(roundtrip, filter);
  assert.equal(summary.expense, 0);
  assert.equal(summary.closing, 110000);
  const report = await load(await exportReport(roundtrip, filter));
  assert.equal(report.getWorksheet("สรุปรายงาน").getCell("B10").value, 0);
  assert.equal(report.getWorksheet("สรุปรายงาน").getCell("B14").value, 1100);
  const details = report.getWorksheet("รายละเอียด");
  const reversalRows = [];
  details.eachRow((row) => {
    if (row.getCell(1).value === "T-4") reversalRows.push(row);
  });
  assert.equal(reversalRows[0].getCell(6).value, -25);
  assert.equal(reversalRows[0].getCell(10).value, "T-2");
  await assert.rejects(
    readWorkbook(new Uint8Array(await report.xlsx.writeBuffer())),
    /โครงสร้าง|แม่แบบ/,
  );
});

test("single-wallet report keeps external transfer and empty period remains finite", async () => {
  const ledger = fixture();
  const report = await load(
    await exportReport(ledger, {
      start: "2026-12-01",
      end: "2026-12-31",
      walletIds: ["W-2"],
    }),
  );
  assert.equal(report.getWorksheet("สรุปรายงาน").getCell("B11").value, 30);
  assert.equal(report.getWorksheet("สรุปรายงาน").getCell("B14").value, 30);
  const empty = await load(
    await exportReport(ledger, {
      start: "2026-11-01",
      end: "2026-11-30",
      walletIds: [],
    }),
  );
  assert.equal(empty.getWorksheet("รายละเอียด").actualRowCount, 1);
  assert.equal(empty.getWorksheet("สรุปรายงาน").getCell("B14").value, 1000);
  const blank = await load(
    await exportReport(emptyLedger(), {
      start: "2026-12-01",
      end: "2026-12-31",
      walletIds: [],
    }),
  );
  assert.equal(blank.getWorksheet("สรุปรายงาน").getCell("B14").value, 0);
});

test("reject corrupt zip and unsupported schema version", async () => {
  await assert.rejects(readWorkbook(new Uint8Array([1, 2, 3])), /เปิดไฟล์/);
  await assert.rejects(
    readWorkbook(
      await changed(fixture(), (b) => {
        b.getWorksheet("ระบบ").getCell("B3").value = 2;
      }),
    ),
    /รุ่นโครงสร้าง/,
  );
});

test("report visibly labels demo and unsaved draft data", async () => {
  const report = await load(
    await exportReport(
      fixture(),
      { start: "2026-12-01", end: "2026-12-31", walletIds: [] },
      { isDraft: true, isDemo: true },
    ),
  );
  assert.match(report.getWorksheet("สรุปรายงาน").getCell("B16").value, /สาธิต/);
  assert.match(
    report.getWorksheet("สรุปรายงาน").getCell("B16").value,
    /ยังไม่บันทึก/,
  );
});

test("input file and worksheet row limits fail explicitly", async () => {
  await assert.rejects(
    readWorkbook(new Uint8Array(25 * 1024 * 1024 + 1)),
    /25 MB/,
  );
  await assert.rejects(
    readWorkbook(
      await changed(fixture(), (b) => {
        b.getWorksheet("รายการ").getCell("A50002").value = "T-TOO-FAR";
      }),
    ),
    /50000/,
  );
});

test("amount beyond Excel significant-digit limit is never silently rounded", async () => {
  const ledger = fixture();
  ledger.wallets[0].openingSatang = 1000000000000001;
  await assert.rejects(writeWorkbook(ledger), /ความละเอียด|สตางค์/);
});

test("notes on populated and blank cells are refused instead of discarded", async () => {
  for (const address of ["B2", "B30"]) {
    const bytes = await changed(fixture(), (b) => {
      b.getWorksheet("กองเงิน").getCell(address).note = "คำชี้แจงที่ห้ามสูญหาย";
    });
    await assert.rejects(readWorkbook(bytes), /หมายเหตุ|ความคิดเห็น/);
  }
});

test("unsupported package features rejected even if ExcelJS would drop them", async () => {
  const bytes = await writeWorkbook(fixture());
  for (const part of [
    "xl/charts/chart1.xml",
    "xl/drawings/drawing1.xml",
    "xl/pivotTables/pivotTable1.xml",
    "xl/externalLinks/externalLink1.xml",
    "xl/threadedComments/threadedComment1.xml",
  ]) {
    const archive = await JSZip.loadAsync(bytes);
    archive.file(part, "<unsupported>user content</unsupported>");
    await assert.rejects(
      readWorkbook(await archive.generateAsync({ type: "uint8array" })),
      /ส่วนประกอบที่ไม่รองรับ/,
    );
  }
});
