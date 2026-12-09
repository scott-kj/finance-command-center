import { summarize, money } from "./domain.js";
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const dateLabel = (d) =>
  new Intl.DateTimeFormat("th-TH", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(d + "T12:00:00Z"));
export function renderPrintReport(
  ledger,
  filter,
  { isDemo = false, isDraft = false } = {},
) {
  const summary = summarize(ledger, filter);
  const wallet = (id) => ledger.wallets.find((w) => w.id === id)?.name || "";
  const names = filter.walletIds?.length
    ? filter.walletIds.map(wallet).join(", ")
    : "ทุกกองเงิน";
  const fields = [
    "opening",
    "income",
    "expense",
    "transferIn",
    "transferOut",
    "closing",
  ];
  return `<header><p>CIBX Accounting / Mirai</p><h1>สรุปรายรับ–รายจ่าย</h1><p>${esc(dateLabel(filter.start))} – ${esc(dateLabel(filter.end))}</p><p>${esc(names)} • หน่วย: บาท${isDemo ? " • ข้อมูลสมมติ" : ""}${isDraft ? " • ร่างยังไม่ได้บันทึก" : ""}</p></header>
 <table><thead><tr><th>กองเงิน</th><th>ยอดยกมา</th><th>รายรับ</th><th>รายจ่าย</th><th>โอนเข้า</th><th>โอนออก</th><th>คงเหลือ</th></tr></thead><tbody>${summary.wallets.map((w) => `<tr><td>${esc(w.name)}</td>${fields.map((k) => `<td class="num">${money(w[k])}</td>`).join("")}</tr>`).join("")}<tr><th>รวม</th>${fields.map((k) => `<th class="num">${money(summary[k])}</th>`).join("")}</tr></tbody></table>
 <h2>แยกตามหมวด</h2><table><thead><tr><th>หมวด</th><th>ประเภท</th><th>จำนวนเงิน</th></tr></thead><tbody>${summary.categories.map((c) => `<tr><td>${esc(c.name)}</td><td>${c.type === "income" ? "รายรับ" : "รายจ่าย"}</td><td class="num">${money(c.amount)}</td></tr>`).join("")}</tbody></table>
 <h2>รายละเอียดรายการ</h2><table><thead><tr><th>วันที่</th><th>รายการ / อ้างอิง</th><th>ประเภท</th><th>กองเงิน</th><th>หมวด</th><th>จำนวนเงิน</th></tr></thead><tbody>${summary.transactions.map((t) => `<tr><td>${esc(dateLabel(t.date))}</td><td>${esc(t.description)}${t.reversalOf ? " (กลับยอด)" : ""}${t.reference ? `<br>${esc(t.reference)}` : ""}</td><td>${{ income: "รายรับ", expense: "รายจ่าย", transfer: "โอน" }[t.type]}</td><td>${esc(wallet(t.walletId))}${t.type === "transfer" ? ` → ${esc(wallet(t.toWalletId))}` : ""}</td><td>${esc(ledger.categories.find((c) => c.id === t.categoryId)?.name || "—")}</td><td class="num">${money(t.amountSatang * (t.reversalOf ? -1 : 1))}</td></tr>`).join("")}</tbody></table>
 <footer>รายรับและรายจ่ายไม่รวมเงินโอน • จำนวนติดลบในรายละเอียดคือรายการกลับยอด และมีผลตามวันที่กลับยอด<br>ข้อมูลตามไฟล์ที่เปิด รุ่น ${ledger.revision} ไม่ยืนยันความครบถ้วนของประวัตินอกไฟล์</footer>`;
}
