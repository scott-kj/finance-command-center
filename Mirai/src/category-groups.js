// Stored identifiers are language-independent. The workbook presents Thai labels.
export const ICON_LABELS = Object.freeze({
  food: "อาหาร",
  coffee: "เครื่องดื่ม",
  building: "อาคาร",
  truck: "ขนส่ง",
  tools: "เครื่องมือ",
  gift: "ของขวัญ",
  office: "สำนักงาน",
  return: "คืนเงิน",
  cloud: "ออนไลน์",
  travel: "เดินทาง",
  fund: "เงินทุน",
  book: "การอบรม",
  other: "อื่น ๆ",
});

// Suggestions for flat ledgers only, independent of transaction and account IDs.
// Rules are ordered by specificity. Editing a suggestion pins the selected value.
const rules = {
  income: [
    [/งบ|ทุน|สนับสนุน|อุดหนุน|บริจาค/, "งบประมาณและเงินสนับสนุน", "fund"],
    [/ลงทะเบียน|อบรม|สัมมนา/, "รายรับจากกิจกรรม", "book"],
    [/สื่อ|บริการ|จำหน่าย|ขาย/, "รายรับจากการขายและบริการ", "cloud"],
    [/คืน/, "เงินรับคืน", "return"],
    [/.*/, "รายรับอื่น ๆ", "fund"],
  ],
  expense: [
    [/เครื่องดื่ม|กาแฟ|อาหารว่าง|ขนม/, "อาหารและเครื่องดื่ม", "coffee"],
    [/อาหาร|ข้าว|จัดเลี้ยง/, "อาหารและเครื่องดื่ม", "food"],
    [/ขนส่ง|จัดส่ง|ไปรษณีย์|พัสดุ/, "การเดินทางและขนส่ง", "truck"],
    [/เดินทาง|โดยสาร|น้ำมัน|ภาคสนาม|ทางด่วน/, "การเดินทางและขนส่ง", "travel"],
    [/ซอฟต์แวร์|ออนไลน์|อินเทอร์เน็ต|คอมพิวเตอร์/, "เทคโนโลยี", "cloud"],
    [/อาคาร|ทำความสะอาด|สถานที่|เช่าห้อง/, "สำนักงานและสถานที่", "building"],
    [/ซ่อม|บำรุง|เครื่องมือ/, "สำนักงานและสถานที่", "tools"],
    [/สำนักงาน|เครื่องเขียน|เอกสาร/, "สำนักงานและสถานที่", "office"],
    [/ของขวัญ|ของที่ระลึก/, "กิจกรรมและการอบรม", "gift"],
    [/กิจกรรม|อบรม|สัมมนา|วิทยากร/, "กิจกรรมและการอบรม", "book"],
    [/สื่อ|ประชาสัมพันธ์|โฆษณา/, "สื่อและประชาสัมพันธ์", "cloud"],
    [/คืนเงิน|เงินคืน/, "เงินจ่ายคืน", "return"],
    [/.*/, "รายจ่ายอื่น ๆ", "other"],
  ],
};

function suggestion(category) {
  const type = category?.type === "income" ? "income" : "expense";
  return rules[type].find(([pattern]) => pattern.test(category?.name || ""));
}

export function groupOf(category) {
  return category?.group?.trim() || suggestion(category)[1];
}

export function iconOf(category) {
  return Object.hasOwn(ICON_LABELS, category?.icon)
    ? category.icon
    : suggestion(category)[2];
}
