import { emptyLedger, parseMoney, validateLedger } from "./domain.js";

// Entirely fictional workshop programme. Amounts are baht, in the order of
// the recurring receipt and payment descriptions below, April to November.
const months = [
  [
    [26000, 15200, 12000, 7000],
    [14000, 9500, 7200, 3500, 4300, 3300],
  ],
  [
    [32000, 19450, 18000, 10000],
    [16500, 10800, 6950, 4600, 3950, 3400],
  ],
  [
    [28000, 17000, 13500, 6700],
    [20000, 12700, 11250, 4700, 5100, 3750],
  ],
  [
    [37000, 21200, 17000, 9000],
    [16000, 11800, 7680, 5400, 3900, 2920],
  ],
  [
    [24000, 12300, 13000, 7000],
    [22500, 15700, 11600, 7900, 5600, 4700],
  ],
  [
    [39000, 23200, 19000, 10000],
    [19500, 10500, 9750, 6250, 3850, 2850],
  ],
  [
    [32500, 18800, 17000, 8000],
    [18000, 14400, 12490, 4850, 5700, 3560],
  ],
  [
    [42000, 25600, 20000, 11600],
    [24500, 13200, 11250, 6550, 4630, "3670.50"],
  ],
];

const wallets = [
  ["training", "งบฝึกอบรม", 51250],
  ["events", "งบกิจกรรมทีม", 28750],
  ["tech", "งบเทคโนโลยี", 21000],
  ["media", "งบประชาสัมพันธ์", 12900],
];

// Category, wallet, recurring date (0 = last day), ledger description.
const receipts = [
  ["งบจัดสรร", "training", 1, "รับงบพัฒนาทักษะประจำเดือน"],
  ["ค่าลงทะเบียน", "events", 5, "รับค่าลงทะเบียนกิจกรรมกลุ่ม"],
  ["เงินสนับสนุน", "tech", 11, "รับเงินสนับสนุนห้องเรียนดิจิทัล"],
  ["รายได้จากสื่อ", "media", 25, "รับค่าจัดทำสื่อการเรียนรู้"],
];
const payments = [
  ["ค่าวิทยากร", "training", 8, "ค่าตอบแทนวิทยากรภาคปฏิบัติ"],
  ["ค่าเช่าสถานที่", "events", 12, "ค่าเช่าห้องจัดกิจกรรมและเวที"],
  ["อุปกรณ์และซอฟต์แวร์", "tech", 16, "ค่าบริการระบบห้องเรียนออนไลน์"],
  ["สื่อประชาสัมพันธ์", "media", 20, "ค่าผลิตวิดีโอแนะนำหลักสูตร"],
  ["ค่าเดินทาง", "training", 27, "ค่าเดินทางของทีมวิทยากร"],
  ["วัสดุจัดกิจกรรม", "events", 0, "ค่าชุดอุปกรณ์สำหรับผู้เข้าร่วมกิจกรรม"],
];
const transfers = new Map([
  [4, ["training", "events", 3800, "จัดสรรเงินสำหรับวันเปิดหลักสูตร"]],
  [6, ["media", "tech", 2100, "สมทบค่าอุปกรณ์ถ่ายทอดสด"]],
  [8, ["training", "events", 6500, "เพิ่มงบกิจกรรมภาคฤดูฝน"]],
  [10, ["tech", "media", 3200, "สนับสนุนการผลิตสื่อสรุปโครงการ"]],
]);

/** A fresh, fully editable offline demonstration. No user data or clock dependency. */
export function showcaseLedger() {
  const ledger = emptyLedger();
  const actor = "ทีมสาธิต";
  const openingDate = "2026-04-01";
  function record(action, row, at) {
    ledger.changes.push({
      id: "demo-change-" + row.id,
      entityId: row.id,
      at,
      actor,
      action,
      before: null,
      after: { ...row },
      reason: "ข้อมูลสมมติสำหรับสาธิต",
    });
  }
  for (const [id, name, amount] of wallets) {
    const row = {
      id,
      name,
      openingDate,
      openingSatang: parseMoney(String(amount)),
      archived: false,
    };
    ledger.wallets.push(row);
    record("wallet.add", row, openingDate + "T00:00:00Z");
  }
  for (const [type, templates] of [
    ["income", receipts],
    ["expense", payments],
  ]) {
    for (const [i, [name]] of templates.entries()) {
      const row = { id: type + "-" + i, name, type, archived: false };
      ledger.categories.push(row);
      record("category.add", row, openingDate + "T00:00:00Z");
    }
  }

  for (const [index, [income, expense]] of months.entries()) {
    const month = index + 4;
    const prefix = "2026-" + String(month).padStart(2, "0") + "-";
    const endDay = new Date(Date.UTC(2026, month, 0)).getUTCDate();
    function post(
      type,
      day,
      amount,
      walletId,
      description,
      categoryId,
      toWalletId = "",
    ) {
      const date = prefix + String(day || endDay).padStart(2, "0");
      const at = date + "T03:00:00Z";
      ledger.transactions.push({
        id: "demo-" + date,
        date,
        type,
        walletId,
        toWalletId,
        categoryId,
        amountSatang: parseMoney(String(amount)),
        description,
        reference: "DEMO-" + date,
        revision: 1,
        createdAt: at,
        updatedAt: at,
        createdBy: actor,
        updatedBy: actor,
        reversalOf: "",
        sourceKey: "",
        originalCategory: "",
      });
    }
    for (const [type, templates, amounts] of [
      ["income", receipts, income],
      ["expense", payments, expense],
    ]) {
      for (const [i, [, walletId, day, description]] of templates.entries())
        post(type, day, amounts[i], walletId, description, type + "-" + i);
    }
    if (transfers.has(month)) {
      const [from, to, amount, description] = transfers.get(month);
      post("transfer", 18, amount, from, description, "", to);
    }
  }
  ledger.transactions.sort((a, b) => a.date.localeCompare(b.date));
  for (const t of ledger.transactions)
    record("transaction.add", t, t.createdAt);
  ledger.revision = ledger.changes.length;
  return validateLedger(ledger);
}
