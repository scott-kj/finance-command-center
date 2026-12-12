import ExcelJS from "exceljs";
import JSZip from "jszip";
import { groupOf, ICON_LABELS } from "./category-groups.js";
import {
  emptyLedger,
  parseMoney,
  summarize,
  validateLedger,
} from "./domain.js";

const FORMAT = "CIBX Accounting / Mirai";
const MAX_ROWS = 50000;
const MAX_CELL = 32000;
// Excel preserves at most 15 significant decimal digits. Keep cents within that bound.
const MAX_EXCEL_SATANG = 999999999999999;
const TYPES = { income: "รับ", expense: "จ่าย", transfer: "โอน" };
const ICON_KEYS = new Map(
  Object.entries(ICON_LABELS).map(([key, label]) => [label, key]),
);
const FLAT_CATEGORY_COLUMNS = [
  ["id", "รหัสหมวด", "text"],
  ["name", "ชื่อหมวด", "text"],
  ["type", "ประเภท", "type"],
  ["archived", "สถานะ", "archived"],
];
const SCHEMAS = [
  {
    key: "wallets",
    sheet: "กองเงิน",
    table: "MiraiWallets",
    columns: [
      ["id", "รหัสกอง", "text"],
      ["name", "ชื่อกอง", "text"],
      ["openingDate", "วันที่เริ่มยอด", "date"],
      ["openingSatang", "ยอดยกมา (บาท)", "money"],
      ["archived", "สถานะ", "archived"],
    ],
  },
  {
    key: "categories",
    sheet: "หมวด",
    table: "MiraiCategories",
    columns: [
      ...FLAT_CATEGORY_COLUMNS,
      ["group", "หมวดหลัก", "text"],
      ["icon", "ไอคอน", "icon"],
    ],
  },
  {
    key: "transactions",
    sheet: "รายการ",
    table: "MiraiTransactions",
    columns: [
      ["id", "รหัสรายการ", "text"],
      ["date", "วันที่", "date"],
      ["type", "ประเภท", "type"],
      ["walletId", "รหัสกองต้นทาง", "text"],
      ["toWalletId", "รหัสกองปลายทาง", "text"],
      ["amountSatang", "จำนวนเงิน (บาท)", "money"],
      ["categoryId", "รหัสหมวด", "text"],
      ["description", "รายละเอียด", "text"],
      ["reference", "เอกสารอ้างอิง", "text"],
      ["revision", "รุ่นรายการ", "integer"],
      ["createdAt", "เวลาสร้าง UTC", "text"],
      ["createdBy", "ผู้สร้าง", "text"],
      ["updatedAt", "เวลาแก้ UTC", "text"],
      ["updatedBy", "ผู้แก้", "text"],
      ["reversalOf", "กลับรายการของ", "text"],
      ["sourceKey", "รหัสแหล่งนำเข้า", "text"],
      ["originalCategory", "หมวดต้นทาง", "text"],
    ],
  },
  {
    key: "changes",
    sheet: "ประวัติ",
    table: "MiraiChanges",
    columns: [
      ["id", "รหัสการเปลี่ยน", "text"],
      ["at", "เวลา UTC", "text"],
      ["actor", "ผู้ทำรายการ", "text"],
      ["action", "การกระทำ", "text"],
      ["entityId", "รหัสข้อมูล", "text"],
      ["before", "ก่อนแก้ JSON", "json"],
      ["after", "หลังแก้ JSON", "json"],
      ["reason", "เหตุผล", "text"],
    ],
  },
];
// The original read-only guide must remain recognizable verbatim.
const LEGACY_GUIDE = [
  ["CIBX Accounting — Mirai", "ไฟล์บัญชีระบบ schema 1"],
  [
    "การทำงานร่วมกัน",
    "ตกลงผู้แก้ทีละคน ปิด Excel ก่อนบันทึกจากเว็บ รอ OneDrive ซิงก์ก่อนส่งต่องาน; เว็บตรวจได้เฉพาะไฟล์บนเครื่อง ไม่ใช่ล็อกบนคลาวด์",
  ],
  [
    "ตารางหลัก",
    "แก้เฉพาะตาราง กองเงิน หมวด รายการ; ห้ามเปลี่ยนหัวตารางหรือเพิ่มชีตข้อมูลอื่นในไฟล์ระบบ",
  ],
  [
    "วันที่",
    "กรอก ค.ศ. YYYY-MM-DD เช่น 2026-12-09 ไม่กรอก พ.ศ. และไม่ใส่เวลาในวันที่รายการ",
  ],
  [
    "จำนวนเงิน",
    "กรอกตัวเลขบาทไม่เกินสองตำแหน่ง จำนวนรายการเป็นบวก; รับ/จ่าย/โอนกำหนดทิศทาง ห้ามใช้สูตร",
  ],
  [
    "รหัส",
    "รหัสต้องไม่ว่างและไม่ซ้ำ เช่น W-001, C-001, T-001; ห้ามเปลี่ยนรหัสที่มีรายการอ้างอิง",
  ],
  [
    "เพิ่มแถว",
    "เพิ่มใน Excel Table ใต้หัวตาราง และกรอกช่องบังคับครบ; ระบบไม่สร้างรหัสหรือประวัติแอปแทนผู้แก้ Excel",
  ],
  [
    "ข้อมูลรายการบังคับ",
    "รหัส วันที่ ประเภท กอง จำนวนเงิน รายละเอียด รุ่นรายการ(เริ่ม1) ผู้สร้าง/แก้ และเวลา UTC เช่น 2026-12-09T08:00:00.000Z",
  ],
  ["รับ/จ่าย", "ใส่รหัสหมวดที่ตรงประเภท ปล่อยรหัสกองปลายทางว่าง"],
  [
    "โอน",
    "ใช้หนึ่งแถว ใส่รหัสกองต้นทางและปลายทางต่างกัน ปล่อยรหัสหมวดว่าง ไม่เพิ่มแถวรับซ้ำอีกด้าน",
  ],
  [
    "กลับรายการ",
    "ทำผ่านเว็บเป็นหลัก; กลับรายการของชี้รหัสเดิม จำนวน/กอง/ประเภท/หมวดเหมือนเดิม ระบบคิดเครื่องหมายตรงข้าม ห้ามแก้รายการเดิมหรือกลับซ้ำ",
  ],
  [
    "ยอดยกมา",
    "ยอดก่อนรายการของวันที่เริ่มยอด ห้ามนำเข้าประวัติก่อนวันนั้นโดยไม่ทบทวนฐานยอด",
  ],
  [
    "ประวัติ",
    "ชีตประวัติเป็นการกระทำผ่านแอป ไม่ใช่หลักฐานผู้แก้ทุกเซลล์ใน Excel ใช้ OneDrive Version History ประกอบ",
  ],
  [
    "ระบบและคำแนะนำ",
    "ห้ามแก้ชีตระบบ/คำแนะนำหรือเพิ่มหมายเหตุส่วนตัว ระบบสร้างรูปแบบใหม่เมื่อบันทึก ไม่รักษารูปแบบหรือวัตถุตกแต่งที่เพิ่มเอง",
  ],
  [
    "ไฟล์อื่น",
    "ไฟล์รายงานและไฟล์ประวัติต้นทางไม่ใช่ไฟล์ระบบ ห้ามแทนไฟล์บัญชีด้วยรายงานส่งออก",
  ],
];
const GUIDE = [
  LEGACY_GUIDE[0],
  [
    "การใช้งานร่วมกัน",
    "ให้แก้ไขครั้งละคน ปิด Excel ก่อนบันทึกผ่านแอป และรอให้ OneDrive ซิงก์เสร็จก่อนส่งต่องาน แอปตรวจการเปลี่ยนแปลงได้เฉพาะไฟล์ในเครื่อง",
  ],
  [
    "ตารางที่แก้ไขได้",
    "แก้ไขข้อมูลในชีตกองเงิน หมวด และรายการเท่านั้น กรุณาคงชื่อชีตและหัวตารางเดิม และอย่าเพิ่มชีตในสมุดบัญชีนี้",
  ],
  [
    "วันที่",
    "ใส่วันเดือนปี ค.ศ. ในรูปแบบ YYYY-MM-DD เช่น 2026-12-09 โดยไม่ต้องระบุเวลา",
  ],
  [
    "จำนวนเงิน",
    "ใส่จำนวนเงินเป็นบาท ทศนิยมไม่เกินสองตำแหน่ง ในชีตรายการให้ใส่จำนวนบวกแล้วเลือก รับ จ่าย หรือ โอน ไม่ใช้สูตรคำนวณในช่องข้อมูล",
  ],
  [
    "รหัส",
    "แต่ละแถวต้องมีรหัสเฉพาะ เช่น W-001, C-001 หรือ T-001 อย่าแก้ไขรหัสที่มีรายการอื่นอ้างอิงอยู่",
  ],
  [
    "การเพิ่มแถว",
    "เพิ่มแถวในตาราง Excel และกรอกข้อมูลให้ครบ เมื่อแก้ไขใน Excel ผู้แก้ไขต้องกำหนดรหัสเอง การแก้ไขนี้จะไม่ปรากฏในประวัติของแอป",
  ],
  [
    "ข้อมูลที่ต้องระบุ",
    "กรอกรหัส วันที่ ประเภท บัญชี จำนวนเงิน รายละเอียด รุ่นรายการ (เริ่มที่ 1) ชื่อผู้สร้างและผู้แก้ไข พร้อมเวลา UTC เช่น 2026-12-09T08:00:00.000Z",
  ],
  [
    "รายรับและรายจ่าย",
    "ใส่รหัสหมวดย่อยที่ตรงกับประเภทรายการ เว้นช่องรหัสกองปลายทางไว้",
  ],
  [
    "การโอน",
    "ใช้หนึ่งแถวต่อการโอน ระบุบัญชีต้นทางและปลายทางที่ต่างกัน เว้นช่องรหัสหมวดไว้ ไม่ต้องเพิ่มรายการรับซ้ำ",
  ],
  [
    "การกลับรายการ",
    "ควรทำผ่านแอปเพื่ออ้างอิงรายการเดิมและหักยอดในวันที่ยกเลิก อย่าแก้ไขรายการเดิมหรือกลับรายการซ้ำ",
  ],
  [
    "ยอดยกมา",
    "ใช้ยอดก่อนบันทึกรายการแรกของวันเริ่มต้น หากต้องเพิ่มประวัติก่อนวันนั้น ให้ตรวจสอบยอดยกมาและวันเริ่มต้นก่อน",
  ],
  [
    "ประวัติ",
    "ชีตประวัติเก็บการเปลี่ยนแปลงผ่านแอป ตรวจสอบการแก้ไขไฟล์เพิ่มเติมจากประวัติเวอร์ชันใน OneDrive",
  ],
  [
    "รูปแบบไฟล์",
    "อย่าแก้ไขชีตระบบและคำแนะนำ หรือแทรกบันทึกย่อและวัตถุลงในไฟล์ แอปจะจัดรูปแบบตารางใหม่เมื่อบันทึก",
  ],
  [
    "รายงาน",
    "เก็บไฟล์รายงานและข้อมูลต้นฉบับแยกจากสมุดบัญชี อย่านำรายงานที่ส่งออกมาใช้แทนไฟล์นี้",
  ],
  [
    "หมวดหลักและหมวดย่อย",
    "ในชีตหมวด ใส่ชื่อหมวดย่อยในช่องชื่อหมวด ใส่ชื่อหมวดหลักและเลือกไอคอนจากรายการ หากเว้นสองช่องหลังไว้ แอปจะแนะนำให้ตามชื่อหมวดย่อย",
  ],
];

function fail(message) {
  throw new Error(message);
}
function location(sheet, cell) {
  return `${sheet.name}!${cell.address}`;
}
function scalar(sheet, cell) {
  if (cell.note != null)
    fail(
      `${location(sheet, cell)}: มีหมายเหตุ/ความคิดเห็นที่ระบบไม่รักษา จึงไม่บันทึกทับ`,
    );
  const value = cell.value;
  if (value == null) return "";
  if (cell.isMerged) fail(`${location(sheet, cell)}: ไม่รองรับเซลล์รวม`);
  if (typeof value === "object" && !(value instanceof Date)) {
    fail(
      `${location(sheet, cell)}: ต้องเป็นค่าธรรมดา ห้ามสูตร ลิงก์ หรือข้อความแบบพิเศษ`,
    );
  }
  if (typeof value === "string" && value.length > MAX_CELL)
    fail(`${location(sheet, cell)}: ข้อความยาวเกิน ${MAX_CELL} ตัวอักษร`);
  return value;
}
function textCell(value, where) {
  if (typeof value !== "string")
    fail(`${where}: ต้องเป็นข้อความ (รหัสต้องเก็บเป็นข้อความ)`);
  return value;
}
function jsonCheck(value, depth = 0) {
  if (depth > 20) fail("ประวัติ JSON ซ้อนลึกเกินกำหนด");
  if (value == null || typeof value === "string" || typeof value === "boolean")
    return;
  if (typeof value === "number" && Number.isFinite(value)) return;
  if (
    typeof value !== "object" ||
    (!Array.isArray(value) &&
      Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null)
  )
    fail("ประวัติต้องเป็นข้อมูล JSON ธรรมดา");
  for (const [key, child] of Object.entries(value)) {
    if (key === "__proto__" || key === "prototype" || key === "constructor")
      fail("ประวัติ JSON มีชื่อคีย์ที่ไม่รองรับ");
    jsonCheck(child, depth + 1);
  }
}
function auditJson(value) {
  if (value !== null && (typeof value !== "object" || Array.isArray(value)))
    fail("ค่าก่อน/หลังแก้ต้องเป็น object หรือ null");
  jsonCheck(value);
  let result;
  try {
    result = JSON.stringify(value);
  } catch {
    fail("ประวัติ JSON ไม่ถูกต้อง");
  }
  if (typeof result !== "string" || result.length > MAX_CELL)
    fail(`ประวัติ JSON ยาวเกิน ${MAX_CELL} ตัวอักษรต่อเซลล์`);
  return result;
}
function moneyToBaht(value) {
  if (!Number.isSafeInteger(value) || Math.abs(value) > MAX_EXCEL_SATANG)
    fail("จำนวนเงินเกินความละเอียดที่ไฟล์ Excel รองรับ");
  const result = value / 100;
  if (parseMoney(String(result)) !== value)
    fail("จำนวนเงินไม่สามารถแปลงเป็นบาทใน Excel ได้ตรงหน่วยสตางค์");
  return result;
}
function decode(sheet, cell, kind) {
  const value = scalar(sheet, cell);
  const where = location(sheet, cell);
  if (kind === "money") {
    if (typeof value !== "number" || !Number.isFinite(value))
      fail(`${where}: จำนวนบาทต้องเป็นตัวเลข ไม่ใช่ข้อความหรือสูตร`);
    let amount;
    try {
      amount = parseMoney(String(value));
    } catch {
      fail(`${where}: จำนวนบาทต้องมีทศนิยมไม่เกินสองตำแหน่ง`);
    }
    moneyToBaht(amount);
    return amount;
  }
  if (kind === "integer") {
    if (!Number.isSafeInteger(value) || value < 0)
      fail(`${where}: ต้องเป็นจำนวนเต็มไม่ติดลบ`);
    return value;
  }
  if (kind === "date" && value instanceof Date) {
    if (
      !Number.isFinite(value.getTime()) ||
      value.toISOString().slice(11) !== "00:00:00.000Z"
    )
      fail(`${where}: วันที่ต้องไม่มีเวลา`);
    return value.toISOString().slice(0, 10);
  }
  if (kind === "archived") {
    if (value !== "ใช้งาน" && value !== "เก็บ")
      fail(`${where}: สถานะต้องเป็น ใช้งาน หรือ เก็บ`);
    return value === "เก็บ";
  }
  if (kind === "type") {
    const found = Object.entries(TYPES).find(([, label]) => label === value);
    if (!found) fail(`${where}: ประเภทต้องเป็น รับ จ่าย หรือ โอน`);
    return found[0];
  }
  if (kind === "icon") {
    if (value === "") return "";
    if (!ICON_KEYS.has(value)) fail(`${where} กรุณาเลือกไอคอนจากรายการ`);
    return ICON_KEYS.get(value);
  }
  if (kind === "json") {
    if (value === "") return null;
    let parsed;
    try {
      parsed = JSON.parse(textCell(value, where));
    } catch {
      fail(`${where}: JSON ไม่ถูกต้อง`);
    }
    auditJson(parsed);
    return parsed;
  }
  return textCell(value, where);
}
function encode(value, kind) {
  if (kind === "icon") return ICON_LABELS[value] ?? "";
  if (kind === "money") return moneyToBaht(value);
  if (kind === "archived") return value ? "เก็บ" : "ใช้งาน";
  if (kind === "type") return TYPES[value];
  if (kind === "json") return auditJson(value);
  if (typeof value === "string" && value.length > MAX_CELL)
    fail(`ข้อความยาวเกิน ${MAX_CELL} ตัวอักษรต่อเซลล์`);
  return value;
}
function checkShape(sheet, headers) {
  if (sheet.rowCount > MAX_ROWS + 1)
    fail(`${sheet.name}: จำนวนแถวเกิน ${MAX_ROWS}`);
  if (sheet.model.merges?.length) fail(`${sheet.name}: ไม่รองรับเซลล์รวม`);
  headers.forEach((header, i) => {
    if (scalar(sheet, sheet.getCell(1, i + 1)) !== header)
      fail(`${sheet.name}: หัวคอลัมน์ที่ ${i + 1} ต้องเป็น “${header}”`);
  });
  sheet.eachRow((row) =>
    row.eachCell((cell, number) => {
      scalar(sheet, cell);
      if (number > headers.length && cell.value != null && cell.value !== "")
        fail(
          `${location(sheet, cell)}: มีข้อมูลนอกคอลัมน์ระบบ จึงไม่บันทึกทับ`,
        );
    }),
  );
}
function makeWorkbook() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CIBX Accounting — Mirai";
  workbook.created = new Date();
  workbook.modified = new Date();
  return workbook;
}
function decorate(sheet, widths = []) {
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.properties.defaultRowHeight = 23;
  sheet.columns.forEach((column, i) => {
    column.width = widths[i] || 23;
    column.font = { name: "Prompt", size: 11 };
  });
  sheet.getRow(1).font = {
    name: "Prompt",
    bold: true,
    color: { argb: "FFFFFFFF" },
    size: 11,
  };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF102E59" },
  };
  sheet.getRow(1).height = 30;
  sheet.pageSetup = {
    paperSize: 9,
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: "1:1",
  };
  sheet.headerFooter.oddFooter = "&L CIBX Accounting &Rหน้า &P / &N";
}
function addDataSheet(workbook, schema, records) {
  if (records.length > MAX_ROWS)
    fail(`${schema.sheet}: จำนวนแถวเกิน ${MAX_ROWS}`);
  const sheet = workbook.addWorksheet(schema.sheet);
  sheet.addTable({
    name: schema.table,
    ref: "A1",
    headerRow: true,
    totalsRow: false,
    style: { theme: "TableStyleMedium2", showRowStripes: true },
    columns: schema.columns.map(([, name]) => ({ name, filterButton: true })),
    rows: records.map((record) =>
      schema.columns.map(([key, , kind]) => encode(record[key], kind)),
    ),
  });
  decorate(sheet);
  schema.columns.forEach(([key, , kind], i) => {
    const column = sheet.getColumn(i + 1);
    if (kind === "money") {
      column.numFmt = "#,##0.00;[Red]-#,##0.00";
      column.width = 24;
    } else if (kind === "integer") column.numFmt = "0";
    else column.numFmt = "@";
    const validation = {
      allowBlank: false,
      showErrorMessage: true,
      errorStyle: "stop",
      errorTitle: "ค่าที่กรอกไม่ถูกต้อง",
    };
    const range = `${column.letter}2:${column.letter}${MAX_ROWS + 1}`;
    if (kind === "type")
      sheet.dataValidations.add(range, {
        ...validation,
        type: "list",
        formulae: [
          schema.key === "categories" ? '"รับ,จ่าย"' : '"รับ,จ่าย,โอน"',
        ],
        error: "เลือกประเภทจากรายการ",
      });
    if (kind === "archived")
      sheet.dataValidations.add(range, {
        ...validation,
        type: "list",
        formulae: ['"ใช้งาน,เก็บ"'],
        error: "เลือก ใช้งาน หรือ เก็บ",
      });
    if (kind === "icon")
      sheet.dataValidations.add(range, {
        ...validation,
        type: "list",
        allowBlank: true,
        formulae: ['"' + [...ICON_KEYS.keys()].join(",") + '"'],
        error: "กรุณาเลือกไอคอนจากรายการ",
      });
    if (key === "name" || key === "group") column.width = 36;
    if (kind === "money")
      sheet.dataValidations.add(range, {
        ...validation,
        type: "custom",
        formulae: [
          `AND(ISNUMBER(${column.letter}2),ROUND(${column.letter}2,2)=${column.letter}2,ABS(${column.letter}2)<=9999999999999.99${schema.key === "transactions" ? `,${column.letter}2>0` : ""})`,
        ],
        error: "กรอกจำนวนบาทไม่เกินสองตำแหน่ง",
      });
    if (kind === "date") column.width = 20;
    if (kind === "json") column.width = 42;
  });
  return sheet;
}

/** Read only a documented Mirai schema workbook; no silent partial import. */
export async function readWorkbook(input) {
  const bytes = input instanceof ArrayBuffer ? new Uint8Array(input) : input;
  if (
    !(bytes instanceof Uint8Array) ||
    !bytes.byteLength ||
    bytes.byteLength > 25 * 1024 * 1024
  )
    fail("ไฟล์ต้องเป็น XLSX ขนาดไม่เกิน 25 MB");
  // Check package parts before ExcelJS can drop features it does not understand.
  let archive;
  try {
    archive = await JSZip.loadAsync(bytes);
  } catch {
    fail(
      "เปิดไฟล์ XLSX ไม่ได้ ไฟล์อาจเสียหาย ถูกเข้ารหัส หรือไม่ใช่ไฟล์ Excel ที่รองรับ",
    );
  }
  const unsupported =
    /^(?:xl\/(?:comments[^/]*\.xml|(?:threadedComments|persons|drawings|charts|chartsheets|pivotTables|pivotCache|externalLinks|media|embeddings|activeX|ctrlProps|slicerCaches|slicers|timelines|timelineCaches)\/|vbaProject\.bin)|customXml\/)/i;
  for (const [name, entry] of Object.entries(archive.files)) {
    if (!entry.dir && unsupported.test(name))
      fail(
        `ไฟล์มีหมายเหตุ/ความคิดเห็นหรือส่วนประกอบที่ไม่รองรับ (${name}) จึงไม่เปิดเพื่อบันทึกทับ`,
      );
  }
  const workbook = makeWorkbook();
  try {
    await workbook.xlsx.load(bytes);
  } catch {
    fail(
      "เปิดไฟล์ XLSX ไม่ได้ ไฟล์อาจเสียหาย ถูกเข้ารหัส หรือไม่ใช่ไฟล์ Excel ที่รองรับ",
    );
  }
  const expected = [
    "คำแนะนำ",
    "ระบบ",
    ...SCHEMAS.map((schema) => schema.sheet),
  ];
  if (
    workbook.worksheets.length !== expected.length ||
    workbook.worksheets.some((sheet) => !expected.includes(sheet.name))
  ) {
    fail(
      "ไม่ใช่โครงสร้าง Mirai ที่รองรับ หรือมีชีตเพิ่มเติม: ระบบไม่ลบชีตอื่นเพื่อบันทึกทับ กรุณาใช้ไฟล์แม่แบบ",
    );
  }
  if (workbook.model.media?.length)
    fail("ไฟล์มีรูปภาพหรือวัตถุสื่อที่ระบบไม่รักษา จึงไม่เปิดเพื่อบันทึกทับ");
  const guide = workbook.getWorksheet("คำแนะนำ");
  const guideRows =
    guide.rowCount === LEGACY_GUIDE.length ? LEGACY_GUIDE : GUIDE;
  checkShape(guide, guideRows[0]);
  if (guide.rowCount !== guideRows.length)
    fail(
      "ชีตคำแนะนำถูกแก้ไขหรือมีข้อมูลเพิ่มเติม กรุณาเก็บหมายเหตุไว้นอกไฟล์ระบบ",
    );
  guideRows.forEach((row, i) =>
    row.forEach((value, j) => {
      if (scalar(guide, guide.getCell(i + 1, j + 1)) !== value)
        fail("ชีตคำแนะนำถูกแก้ไข ระบบไม่บันทึกทับข้อมูลนั้น");
    }),
  );
  const control = workbook.getWorksheet("ระบบ");
  checkShape(control, ["รายการ", "ค่า"]);
  const expectedKeys = ["รูปแบบ", "รุ่นโครงสร้าง", "รุ่นข้อมูล"];
  if (control.rowCount !== 4) fail("ชีตระบบมีแถวที่ไม่รองรับ");
  expectedKeys.forEach((key, i) => {
    if (scalar(control, control.getCell(i + 2, 1)) !== key)
      fail("ชีตระบบมีข้อมูลควบคุมไม่ถูกต้อง");
  });
  if (
    scalar(control, control.getCell("B2")) !== FORMAT ||
    scalar(control, control.getCell("B3")) !== 1
  )
    fail("รูปแบบหรือรุ่นโครงสร้างไฟล์ไม่รองรับ");
  const ledger = emptyLedger();
  ledger.revision = decode(control, control.getCell("B4"), "integer");
  for (const schema of SCHEMAS) {
    const sheet = workbook.getWorksheet(schema.sheet);
    // Accept either complete header set. Unexpected cells in an old-format
    // sheet are still caught by checkShape, including data below empty headers.
    const columns =
      schema.key === "categories" && scalar(sheet, sheet.getCell("E1")) === ""
        ? FLAT_CATEGORY_COLUMNS
        : schema.columns;
    checkShape(
      sheet,
      columns.map(([, header]) => header),
    );
    ledger[schema.key] = [];
    sheet.eachRow((row, number) => {
      if (
        number === 1 ||
        columns.every(
          (_, i) =>
            row.getCell(i + 1).value == null || row.getCell(i + 1).value === "",
        )
      )
        return;
      const record = {};
      for (const [i, [key, , kind]] of columns.entries()) {
        const value = decode(sheet, row.getCell(i + 1), kind);
        if ((key === "group" || key === "icon") && value === "") continue;
        record[key] = value;
      }
      ledger[schema.key].push(record);
    });
  }
  validateLedger(ledger);
  return ledger;
}

/** Regenerate a normalized workbook. Unknown user worksheets are rejected on read. */
export async function writeWorkbook(ledger) {
  validateLedger(ledger);
  const workbook = makeWorkbook();
  const guide = workbook.addWorksheet("คำแนะนำ");
  guide.addRows(GUIDE);
  decorate(guide, [29, 110]);
  guide.getColumn(2).alignment = { vertical: "top", wrapText: true };
  for (let row = 2; row <= GUIDE.length; row++) guide.getRow(row).height = 44;
  const control = workbook.addWorksheet("ระบบ");
  control.addRows([
    ["รายการ", "ค่า"],
    ["รูปแบบ", FORMAT],
    ["รุ่นโครงสร้าง", 1],
    ["รุ่นข้อมูล", ledger.revision],
  ]);
  decorate(control, [28, 46]);
  for (const schema of SCHEMAS)
    addDataSheet(workbook, schema, ledger[schema.key]);
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

/** Read-only report: deliberately different from the editable system workbook. */
export async function exportReport(
  ledger,
  filter,
  { isDraft = false, isDemo = false } = {},
) {
  validateLedger(ledger);
  const summary = summarize(ledger, filter);
  const workbook = makeWorkbook();
  const overview = workbook.addWorksheet("สรุปรายงาน");
  overview.addRows([
    ["CIBX Accounting — รายงาน", "สำเนารายงาน ไม่ใช่ไฟล์บัญชีหลัก"],
    ["วันเริ่ม (ค.ศ.)", filter.start],
    ["วันสิ้นสุด (ค.ศ.)", filter.end],
    [
      "กองเงินที่เลือก",
      summary.wallets.map((wallet) => wallet.name).join(", "),
    ],
    ["รุ่นข้อมูล", ledger.revision],
    ["จัดทำ UTC", new Date().toISOString()],
    ["สกุลเงิน", "THB"],
    ["ยอดต้นงวด", moneyToBaht(summary.opening)],
    ["รับ", moneyToBaht(summary.income)],
    ["จ่าย", moneyToBaht(summary.expense)],
    ["โอนเข้า", moneyToBaht(summary.transferIn)],
    ["โอนออก", moneyToBaht(summary.transferOut)],
    ["รับสุทธิหักจ่าย", moneyToBaht(summary.net)],
    ["ยอดปลายงวด", moneyToBaht(summary.closing)],
    [
      "สถานะข้อมูล",
      "ข้อมูลจากไฟล์ที่เปิด ไม่ยืนยันว่า OneDrive ซิงก์ครบหรือเป็นรุ่นล่าสุดบนคลาวด์",
    ],
    [
      "สถานะรายงาน",
      [
        isDemo ? "ข้อมูลสาธิต" : "",
        isDraft
          ? "แบบร่าง — มีข้อมูลที่ยังไม่บันทึกลงไฟล์"
          : "จากข้อมูลที่เปิด",
      ]
        .filter(Boolean)
        .join(" / "),
    ],
  ]);
  decorate(overview, [31, 85]);
  for (let row = 8; row <= 14; row++)
    overview.getCell(row, 2).numFmt = "#,##0.00;[Red]-#,##0.00";
  const wallets = workbook.addWorksheet("รายกองเงิน");
  wallets.addRows([
    [
      "รหัสกอง",
      "ชื่อกอง",
      "ต้นงวด",
      "รับ",
      "จ่าย",
      "โอนเข้า",
      "โอนออก",
      "ปลายงวด",
    ],
    ...summary.wallets.map((w) => [
      w.id,
      w.name,
      ...[
        "opening",
        "income",
        "expense",
        "transferIn",
        "transferOut",
        "closing",
      ].map((k) => moneyToBaht(w[k])),
    ]),
  ]);
  decorate(wallets);
  for (let col = 3; col <= 8; col++)
    wallets.getColumn(col).numFmt = "#,##0.00;[Red]-#,##0.00";
  const categories = workbook.addWorksheet("รายหมวด");
  const groups = new Map(ledger.categories.map((c) => [c.id, groupOf(c)]));
  categories.addRows([
    ["รหัสหมวด", "หมวดย่อย", "ประเภท", "จำนวนสุทธิ (บาท)", "หมวดหลัก"],
    ...summary.categories.map((c) => [
      c.id,
      c.name,
      TYPES[c.type],
      moneyToBaht(c.amount),
      groups.get(c.id),
    ]),
  ]);
  decorate(categories, [25, 36, 15, 24, 36]);
  categories.getColumn(4).numFmt = "#,##0.00;[Red]-#,##0.00";
  const details = workbook.addWorksheet("รายละเอียด");
  const names = new Map(ledger.wallets.map((w) => [w.id, w.name]));
  const categoryNames = new Map(ledger.categories.map((c) => [c.id, c.name]));
  details.addRows([
    [
      "รหัสรายการ",
      "วันที่ ค.ศ.",
      "ประเภท",
      "กองต้นทาง",
      "กองปลายทาง",
      "จำนวนมีผล (บาท)",
      "หมวดย่อย",
      "รายละเอียด",
      "อ้างอิง",
      "กลับรายการของ",
      "หมวดหลัก",
    ],
    ...summary.transactions.map((t) => [
      t.id,
      t.date,
      TYPES[t.type],
      names.get(t.walletId),
      names.get(t.toWalletId) || "",
      moneyToBaht(t.amountSatang * (t.reversalOf ? -1 : 1)),
      categoryNames.get(t.categoryId) || "",
      t.description,
      t.reference,
      t.reversalOf,
      groups.get(t.categoryId) || "",
    ]),
  ]);
  decorate(details, [27, 18, 12, 30, 30, 25, 36, 48, 28, 27, 36]);
  details.getColumn(6).numFmt = "#,##0.00;[Red]-#,##0.00";
  details.getColumn(8).alignment = { wrapText: true, vertical: "top" };
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
