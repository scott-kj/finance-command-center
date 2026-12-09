import { money, summarize } from "./domain.js";

export const escapeHtml = (value = "") =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
const e = escapeHtml;
const types = { income: "รายรับ", expense: "รายจ่าย", transfer: "โอนเงิน" };
const views = {
  dashboard: "ภาพรวมการเงิน",
  transactions: "รายการรับ–จ่าย",
  wallets: "กระเป๋าเงิน",
  categories: "หมวดหมู่",
  history: "ประวัติการแก้ไข",
  guide: "วิธีใช้งาน",
};
const icons = {
  dashboard:
    '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="4" rx="1.5"/><rect x="14" y="11" width="7" height="10" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  transactions: '<path d="M4 7h16M4 12h16M4 17h10"/><path d="m17 15 3 3-3 3"/>',
  wallets:
    '<path d="M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14v11H6a3 3 0 0 1-3-3V6"/><path d="M20 12h-5v5h5"/><path d="M16 14.5h.01"/>',
  categories:
    '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3z"/><path d="M17.5 14v7M14 17.5h7"/>',
  history: '<path d="M3 11a9 9 0 1 1 2.2 7M3 4v7h7"/><path d="M12 7v5l3 2"/>',
  guide:
    '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1-1.5 2.5M12 17h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  file: '<path d="M14 3H5v18h14V8z"/><path d="M14 3v5h5M8 12h8M8 16h8"/>',
  folder: '<path d="M3 6h7l2 3h9l-3 11H3z"/><path d="M3 9V4h7l2 2h7v3"/>',
  save: '<path d="M4 3h13l4 4v14H3V3z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/>',
  reload:
    '<path d="M20 8a8 8 0 0 0-14-3L3 8M3 3v5h5M4 16a8 8 0 0 0 14 3l3-3M21 21v-5h-5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  print:
    '<path d="M7 7V3h10v4M7 17H3V8h18v9h-4M7 13h10v8H7z"/><path d="M17 10h.01"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  income: '<path d="M6 17 17 6M6 6h11v11"/>',
  expense: '<path d="m6 6 11 11M6 17h11V6"/>',
  transfer: '<path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  shield:
    '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/><path d="m8 12 3 3 5-6"/>',
};
const icon = (name) =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icons[name] || icons.file}</svg>`;
const disabled = (value) => (value ? " disabled" : "");
const selected = (value) => (value ? " selected" : "");
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const dateText = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value || "")
    ? new Date(`${value}T12:00:00`).toLocaleDateString("th-TH", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const timeText = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("th-TH", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};
const currency = (value) => e(money(Number.isSafeInteger(value) ? value : 0));
const amountInput = (value) =>
  money(Number.isSafeInteger(value) ? value : 0).replaceAll(",", "");
const walletName = (ledger, id) =>
  ledger.wallets.find((wallet) => wallet.id === id)?.name || "ไม่พบกระเป๋า";
const categoryName = (ledger, id) =>
  ledger.categories.find((category) => category.id === id)?.name || "—";
const isLocked = (ledger, record) =>
  Boolean(
    record?.reversalOf ||
    ledger.transactions.some(
      (transaction) => transaction.reversalOf === record?.id,
    ),
  );
const badge = (text, tone = "") =>
  `<span class="badge ${e(tone)}">${e(text)}</span>`;
const button = (action, text, options = {}) =>
  `<button type="button" class="button ${options.className || ""}" data-action="${e(action)}"${options.id ? ` data-id="${e(options.id)}"` : ""}${options.title ? ` title="${e(options.title)}"` : ""}${disabled(options.disabled)}>${options.icon ? icon(options.icon) : ""}<span>${e(text)}</span></button>`;
const empty = (title, description, action = "") =>
  `<div class="empty-state">${icon("file")}<h3>${e(title)}</h3><p>${e(description)}</p>${action}</div>`;

function messageHtml(state) {
  if (!state.message) return "";
  const message =
    typeof state.message === "string"
      ? state.message
      : state.message.text || state.message.message || "";
  if (!message) return "";
  const error = ["error", "danger"].includes(
    state.message.type || state.message.kind,
  );
  return `<div class="app-message ${error ? "is-error" : ""}" role="${error ? "alert" : "status"}" aria-atomic="true">${icon(error ? "guide" : "check")}<span>${e(message)}</span></div>`;
}

function welcome(state) {
  return `<div class="welcome-shell"><header class="welcome-top"><a class="brand brand-light" href="#main"><span class="brand-symbol" aria-hidden="true">C</span><span>CIBX <b>Accounting</b><small>MIRAI · บัญชีทีม</small></span></a>${badge("ออฟไลน์ · ไฟล์อยู่กับคุณ", "subtle")}</header><main id="main" class="welcome-main" tabindex="-1"><div class="welcome-copy"><p class="eyebrow">จัดการบัญชีทีมอย่างเป็นระบบ</p><h1>เห็นภาพรวมชัด<br><span>จัดการเงินทีมได้มั่นใจ</span></h1><p class="welcome-lead">บันทึกรายรับ–รายจ่าย ดูยอดแต่ละกระเป๋า และจัดทำรายงานจาก Excel ของทีม ในหน้าจอเดียว</p><div class="welcome-actions">${button("open", "เปิดไฟล์ Excel ของทีม", { icon: "folder", className: "primary", disabled: state.busy })}${button("new", "สร้างไฟล์ใหม่", { icon: "plus", disabled: state.busy })}</div><button type="button" class="text-button" data-action="demo"${disabled(state.busy)}>สำรวจก่อนด้วยข้อมูลตัวอย่าง ${icon("arrow")}</button><div class="welcome-compat">${icon("guide")}<p>ใช้ Microsoft Edge หรือ Google Chrome บนคอมพิวเตอร์<br>เลือกไฟล์ Excel ทุกครั้งที่เปิดแอป ไม่ต้องลงชื่อเข้าใช้</p></div>${messageHtml(state)}</div><aside class="welcome-visual" aria-label="การทำงานกับ Excel ในเครื่อง"><div class="visual-heading"><span class="mini-mark">M</span><span>ทำงานเรียบง่าย<br><strong>ข้อมูลอยู่ในไฟล์ของทีม</strong></span></div><div class="visual-ledger"><div class="visual-ledger-top">${icon("file")}<div><strong>Excel ของทีม</strong><small>ไฟล์ในโฟลเดอร์ OneDrive ที่ซิงก์ไว้</small></div>${badge("ในเครื่อง", "gold")}</div><div class="visual-line"><span>01</span><div><strong>เปิดและตรวจข้อมูล</strong><p>รู้ว่าใช้ไฟล์ไหน และเลือกช่วงที่ต้องการ</p></div></div><div class="visual-line"><span>02</span><div><strong>บันทึกรายการอย่างเป็นระบบ</strong><p>กระเป๋า หมวดหมู่ และประวัติการเปลี่ยนแปลง</p></div></div><div class="visual-line"><span>03</span><div><strong>บันทึกกลับ แล้วส่งต่องาน</strong><p>ตรวจผลในไฟล์ และรอ OneDrive ซิงก์</p></div></div></div><div class="visual-bottom">${icon("shield")}<span>ไม่มีการส่งข้อมูลออกไปยังเซิร์ฟเวอร์ของแอป</span></div></aside></main><footer class="welcome-footer"><span>CIBX Accounting · Mirai</span><p>ทีมแก้ไขทีละคน รวมถึงการแก้ใน Excel โดยตรง แอปไม่ล็อกไฟล์บนทุกเครื่องและไม่ยืนยันการซิงก์ OneDrive</p>${button("guide", "วิธีเริ่มใช้งาน", { icon: "guide" })}</footer></div>`;
}

function filterForm(state) {
  const walletIds = state.filter?.walletIds || [];
  return `<div class="report-filter-layout"><form id="month-form" class="month-shortcut" aria-label="เลือกช่วงรายเดือน"><label for="report-month">เลือกเดือน<input id="report-month" name="month" type="month" value="${e((state.filter?.end || today()).slice(0, 7))}" required></label><button class="button" type="submit"${disabled(state.busy)}>ดูรายเดือน</button></form><form id="filter-form" class="filter-bar"><div class="filter-heading">${icon("dashboard")}<span>ขอบเขตรายงาน</span></div><label for="filter-start">ตั้งแต่วันที่<input id="filter-start" name="start" type="date" value="${e(state.filter?.start || "")}" required></label><label for="filter-end">ถึงวันที่<input id="filter-end" name="end" type="date" value="${e(state.filter?.end || "")}" required></label><label for="filter-wallet" class="wallet-filter">กระเป๋าเงิน<select id="filter-wallet" name="walletId"><option value=""${selected(walletIds.length !== 1)}>ทุกกระเป๋า</option>${state.ledger.wallets.map((wallet) => `<option value="${e(wallet.id)}"${selected(walletIds.length === 1 && walletIds[0] === wallet.id)}>${e(wallet.name)}${wallet.archived ? " (หยุดใช้)" : ""}</option>`).join("")}</select></label><button class="button filter-submit" type="submit"${disabled(state.busy)}>แสดงผล</button></form></div>`;
}

function moneyCard(label, value, note, tone = "", graphic = "") {
  return `<article class="metric-card ${tone}"><div class="metric-label">${e(label)}${graphic ? icon(graphic) : ""}</div><p class="metric-value">${currency(value)}<span>บาท</span></p><p class="metric-note">${e(note)}</p></article>`;
}

function monthlyData(state) {
  const filter = state.filter || {};
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(filter.end || "") ||
    !/^\d{4}-\d{2}-\d{2}$/.test(filter.start || "")
  )
    return [];
  const months = [];
  const cursor = new Date(`${filter.end.slice(0, 7)}-01T12:00:00`);
  const first = filter.start.slice(0, 7);
  for (let index = 0; index < 6; index++) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
    if (key < first) break;
    months.unshift({
      key,
      label: cursor.toLocaleDateString("th-TH", {
        month: "short",
        year: "2-digit",
      }),
      income: 0,
      expense: 0,
    });
    cursor.setMonth(cursor.getMonth() - 1);
  }
  for (const transaction of state.summary?.transactions || []) {
    const month = months.find(
      (item) => item.key === transaction.date.slice(0, 7),
    );
    if (month && ["income", "expense"].includes(transaction.type))
      month[transaction.type] +=
        transaction.amountSatang * (transaction.reversalOf ? -1 : 1);
  }
  return months;
}

function trendChart(state) {
  const months = monthlyData(state);
  const values = months.flatMap((month) => [month.income, month.expense]);
  const maximum = Math.max(1, ...values);
  const minimum = Math.min(0, ...values);
  const scale = 128 / (maximum - minimum);
  const baseline = 22 + maximum * scale;
  const plotWidth = 500;
  const group = plotWidth / Math.max(1, months.length);
  const width = Math.min(35, group / 3);
  const bars = months
    .map((month, index) => {
      const x = 30 + group * (index + 0.5);
      return (
        ["income", "expense"]
          .map((key, position) => {
            const value = month[key];
            const height = Math.abs(value * scale);
            return `<rect class="chart-${key}" x="${x + (position === 0 ? -width - 3 : 3)}" y="${value >= 0 ? baseline - height : baseline}" width="${width}" height="${height}" rx="3"/>`;
          })
          .join("") +
        `<text x="${x}" y="180" text-anchor="middle">${e(month.label)}</text>`
      );
    })
    .join("");
  return `<section class="card trend-card" aria-labelledby="trend-title"><div class="card-heading"><div><p class="section-kicker">แนวโน้มรายเดือน</p><h2 id="trend-title">รายรับและรายจ่าย</h2></div><div class="chart-legend"><span class="income-key">รายรับ</span><span class="expense-key">รายจ่าย</span></div></div>${months.length ? `<svg class="trend-svg" viewBox="0 0 560 195" aria-hidden="true"><line x1="22" y1="${baseline}" x2="542" y2="${baseline}" class="chart-baseline"/>${bars}</svg><details class="chart-details"><summary>ดูตัวเลขในกราฟ · บาท</summary><div class="table-scroll"><table><caption class="sr-only">รายรับและรายจ่ายรายเดือนตามกราฟ</caption><thead><tr><th scope="col">เดือน</th><th scope="col" class="numeric">รายรับ</th><th scope="col" class="numeric">รายจ่าย</th></tr></thead><tbody>${months.map((month) => `<tr><th scope="row">${e(month.label)}</th><td class="numeric">${currency(month.income)}</td><td class="numeric">${currency(month.expense)}</td></tr>`).join("")}</tbody></table></div></details>` : empty("ยังไม่มีช่วงเวลาสำหรับกราฟ", "เลือกวันเริ่มและวันสิ้นสุดด้านบน")}<p class="helper">แสดงสูงสุด 6 เดือนท้ายของช่วงที่เลือก รวมเฉพาะวันที่ในตัวกรอง ศูนย์หมายถึงไม่มีผลรายรับ–รายจ่ายสุทธิในข้อมูลที่บันทึก</p></section>`;
}

function categoryChart(state) {
  const categories = (state.summary?.categories || [])
    .filter((category) => category.type === "expense")
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const limit = categories.slice(0, 5);
  const maximum = Math.max(
    1,
    ...limit.map((category) => Math.abs(category.amount)),
  );
  return `<section class="card category-card" aria-labelledby="category-chart-title"><div class="card-heading"><div><p class="section-kicker">สัดส่วนค่าใช้จ่าย</p><h2 id="category-chart-title">รายจ่ายตามหมวด</h2></div>${badge(`${categories.length} หมวด`)}</div>${limit.length ? `<ol class="category-bars">${limit.map((category) => `<li><div><span>${e(category.name)}</span><strong class="numeric ${category.amount < 0 ? "income-text" : ""}">${currency(category.amount)}</strong></div><span class="category-track" aria-hidden="true"><i class="${category.amount < 0 ? "is-negative" : ""}" style="width:${(Math.abs(category.amount) / maximum) * 100}%"></i></span></li>`).join("")}</ol><p class="helper">บาท · ${categories.length > 5 ? "แสดง 5 หมวดที่มีขนาดยอดสูงสุด · " : ""}ค่าติดลบหมายถึงกลับรายการมากกว่ารายจ่ายในช่วง</p>` : empty("ยังไม่มีรายจ่ายในช่วงนี้", "รายการรายจ่ายที่บันทึกจะสรุปตามหมวดที่นี่")}</section>`;
}

function walletTable(rows) {
  if (!rows.length)
    return empty(
      "ยังไม่มีกระเป๋าในขอบเขตนี้",
      "เพิ่มกระเป๋าเงินหรือปรับตัวกรองเพื่อดูยอด",
    );
  return `<div class="table-scroll" tabindex="0" role="region" aria-label="ตารางยอดแต่ละกระเป๋า เลื่อนแนวนอนได้"><table><caption class="sr-only">ยอดยกมา รายรับ รายจ่าย การโอนและยอดคงเหลือ หน่วยบาท</caption><thead><tr><th scope="col">กระเป๋าเงิน</th><th scope="col" class="numeric">ยกมา</th><th scope="col" class="numeric">รายรับ</th><th scope="col" class="numeric">รายจ่าย</th><th scope="col" class="numeric">โอนเข้า</th><th scope="col" class="numeric">โอนออก</th><th scope="col" class="numeric">คงเหลือ</th></tr></thead><tbody>${rows.map((wallet) => `<tr><th scope="row"><span class="table-wallet">${icon("wallets")}${e(wallet.name)}</span></th>${["opening", "income", "expense", "transferIn", "transferOut", "closing"].map((field) => `<td class="numeric ${field === "closing" ? "strong" : ""}">${currency(wallet[field])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function dashboard(state) {
  if (state.summaryError)
    return `<section class="card">${empty("ยังคำนวณรายงานช่วงนี้ไม่ได้", state.summaryError)}</section>`;
  const summary = state.summary || {};
  return `<div class="metrics-grid">${moneyCard("ยอดยกมาต้นช่วง", summary.opening, "ก่อนวันเริ่มต้นที่เลือก", "", "wallets")}${moneyCard("รายรับในช่วง", summary.income, "หักผลกลับรายการแล้ว", "", "income")}${moneyCard("รายจ่ายในช่วง", summary.expense, "ไม่รวมการโอนระหว่างกระเป๋า", "", "expense")}${moneyCard("ยอดคงเหลือปลายช่วง", summary.closing, "รวมผลการโอนเข้าและออก", "featured", "wallets")}</div><div class="dashboard-charts">${trendChart(state)}${categoryChart(state)}</div><section class="card"><div class="card-heading"><div><p class="section-kicker">ยอดรวมตามกระเป๋า</p><h2>เงินในแต่ละกระเป๋า</h2></div><button type="button" class="text-button" data-view="wallets">จัดการกระเป๋า ${icon("arrow")}</button></div>${walletTable(summary.wallets || [])}<p class="helper card-footnote">ยอดยกมา + รายรับ − รายจ่าย + โอนเข้า − โอนออก = ยอดคงเหลือ · บาท (THB)</p></section><section class="card"><div class="card-heading"><div><p class="section-kicker">ความเคลื่อนไหวล่าสุด</p><h2>รายการล่าสุดในช่วง</h2></div><button type="button" class="text-button" data-view="transactions">ดูทุกรายการ ${icon("arrow")}</button></div>${transactionTable(state, [...(summary.transactions || [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5), false)}</section>`;
}

function transactionAmount(transaction) {
  const reverse = transaction.reversalOf ? -1 : 1;
  const direction = transaction.type === "expense" ? -1 : 1;
  const value = transaction.amountSatang * direction * reverse;
  return `<span class="numeric ${transaction.type === "transfer" ? "" : value < 0 ? "expense-text" : "income-text"}">${value > 0 ? "+" : value < 0 ? "−" : ""}${currency(Math.abs(value))}</span>`;
}

function transactionTable(state, rows, actions = true) {
  const ledger = state.ledger;
  if (!rows.length)
    return empty(
      "ไม่พบรายการในขอบเขตนี้",
      "ลองเปลี่ยนช่วงเวลา กระเป๋า หรือคำค้น หรือเริ่มบันทึกรายการใหม่",
      button("add-transaction", "เพิ่มรายการ", {
        icon: "plus",
        disabled: state.busy,
      }),
    );
  return `<div class="table-scroll ledger-table" tabindex="0" role="region" aria-label="ตารางรายการรับจ่าย เลื่อนดูข้อมูลได้"><table><caption class="sr-only">รายการในช่วงที่เลือก เครื่องหมายกลับรายการเป็นผลตรงข้ามรายการเดิม การโอนไม่ใช่รายรับหรือรายจ่าย</caption><thead><tr><th scope="col">วันที่</th><th scope="col">รายการ / หมวด</th><th scope="col">กระเป๋า</th><th scope="col">ประเภท</th><th scope="col" class="numeric">จำนวนเงิน · บาท</th>${actions ? '<th scope="col">จัดการ</th>' : ""}</tr></thead><tbody>${rows
    .map((transaction) => {
      const locked = isLocked(ledger, transaction);
      return `<tr><td class="date-cell">${e(dateText(transaction.date))}</td><td><strong class="transaction-description">${e(transaction.description || types[transaction.type] || "รายการ")}</strong><small class="cell-secondary">${e(transaction.type === "transfer" ? "ไม่นับรายรับ–รายจ่าย" : categoryName(ledger, transaction.categoryId))}${transaction.reference ? ` · อ้างอิง ${e(transaction.reference)}` : ""}</small>${transaction.originalCategory ? `<small class="cell-secondary">ประเภทต้นทาง: ${e(transaction.originalCategory)}</small>` : ""}</td><td class="wallet-cell">${e(walletName(ledger, transaction.walletId))}${transaction.type === "transfer" ? `<span class="transfer-route">${icon("arrow")}${e(walletName(ledger, transaction.toWalletId))}</span>` : ""}</td><td>${badge(types[transaction.type] || transaction.type, transaction.type)}${transaction.reversalOf ? badge("กลับรายการ", "warning") : locked ? badge("มีรายการกลับ", "muted") : ""}</td><td class="numeric strong">${transactionAmount(transaction)}${transaction.reversalOf ? '<small class="cell-secondary">ผลตรงข้ามรายการเดิม</small>' : ""}</td>${actions ? `<td><div class="row-actions">${button("edit-transaction", "แก้ไข", { id: transaction.id, icon: "edit", className: "small", disabled: state.busy || locked, title: locked ? "รายการที่กลับแล้วและรายการกลับแก้ไขไม่ได้" : "แก้ไขรายการ" })}${button("reverse-transaction", "กลับรายการ", { id: transaction.id, className: "small quiet", disabled: state.busy || locked, title: locked ? "กลับรายการได้เพียงครั้งเดียว" : "บันทึกผลตรงข้ามโดยเก็บรายการเดิม" })}</div></td>` : ""}</tr>`;
    })
    .join("")}</tbody></table></div>`;
}

function transactionsView(state) {
  if (state.summaryError)
    return `<section class="card">${empty("ยังแสดงรายการตามช่วงนี้ไม่ได้", state.summaryError)}</section>`;
  const query = String(state.search || "")
    .trim()
    .toLocaleLowerCase("th-TH");
  const rows = [...(state.summary?.transactions || [])]
    .filter(
      (transaction) =>
        !query ||
        [
          transaction.description,
          transaction.reference,
          transaction.originalCategory,
          walletName(state.ledger, transaction.walletId),
          categoryName(state.ledger, transaction.categoryId),
          transaction.toWalletId
            ? walletName(state.ledger, transaction.toWalletId)
            : "",
          types[transaction.type],
        ]
          .join(" ")
          .toLocaleLowerCase("th-TH")
          .includes(query),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return `<section class="card"><div class="ledger-toolbar"><div><h2>รายการในช่วงที่เลือก</h2><p class="helper">${rows.length.toLocaleString("th-TH")} รายการ · ค้นหาเปลี่ยนเฉพาะรายการที่แสดง ไม่เปลี่ยนยอดรายงาน</p></div><label class="search-field" for="transaction-search"><span class="sr-only">ค้นหารายการ หมวด กระเป๋า หรือเลขอ้างอิง</span>${icon("search")}<input id="transaction-search" type="search" value="${e(state.search || "")}" placeholder="ค้นหารายการ หมวด หรืออ้างอิง" autocomplete="off"></label></div>${transactionTable(state, rows)}<p class="helper card-footnote">รายรับ + / รายจ่าย − · กลับรายการแสดงเครื่องหมายตรงข้าม · โอนเงินแสดง + และการกลับโอน − ตามรายการต้นฉบับ โดยไม่นับเป็นรายรับ–รายจ่าย</p></section>`;
}

function walletsView(state) {
  const balances = new Map(
    state.ledger.wallets.map((wallet) => {
      try {
        return [
          wallet.id,
          {
            value: summarize(state.ledger, {
              ...state.filter,
              walletIds: [wallet.id],
            }).wallets[0]?.closing,
          },
        ];
      } catch (error) {
        return [
          wallet.id,
          { error: error.message || "ช่วงรายงานยังไม่รองรับฐานประวัติ" },
        ];
      }
    }),
  );
  return `<section class="card"><div class="card-heading"><div><p class="section-kicker">จัดการกระเป๋าและกองทุน</p><h2>กระเป๋าและกองทุนของทีม</h2><p class="helper">ยอดถึง ${e(dateText(state.filter?.end))} · หน่วยบาท · แสดงทุกกระเป๋า</p></div>${button("add-wallet", "เพิ่มกระเป๋า", { icon: "plus", className: "primary", disabled: state.busy })}</div>${
    state.ledger.wallets.length
      ? `<div class="wallet-card-grid">${state.ledger.wallets
          .map((wallet) => {
            const balance = balances.get(wallet.id);
            return `<article class="wallet-card"><div class="wallet-card-top"><span class="wallet-glyph">${icon("wallets")}</span>${wallet.archived ? badge("หยุดใช้", "muted") : badge("THB")}</div><h3>${e(wallet.name)}</h3>${balance?.error || !Number.isSafeInteger(balance?.value) ? `<p class="wallet-balance unavailable">ยังคำนวณไม่ได้</p><p class="helper coverage-note">${e(balance?.error || "ไม่พบยอดสำหรับช่วงนี้")}</p>` : `<p class="wallet-balance numeric">${currency(balance.value)}<span>บาท</span></p>`}<p class="helper">ยอดเริ่มต้น ${currency(wallet.openingSatang)} บาท<br>มีผล ${e(dateText(wallet.openingDate))}</p><div class="wallet-card-footer">${button("edit-wallet", "แก้ไขกระเป๋า", { id: wallet.id, icon: "edit", className: "quiet", disabled: state.busy })}</div></article>`;
          })
          .join("")}</div>`
      : empty(
          "สร้างกระเป๋าแรกของทีม",
          "ตั้งชื่อและยอดเริ่มต้นพร้อมวันที่ ก่อนบันทึกรายการรับ–จ่าย",
        )
  }<div class="inline-note">${icon("guide")}<p>วันเริ่มนับยอดต้องครอบคลุมประวัติที่จะใช้ รายการก่อนวันเริ่มต้นจะยังบันทึกไม่ได้ การเปลี่ยนยอดเริ่มต้นมีผลต่อยอดคงเหลือย้อนหลัง</p></div></section>`;
}

function categoriesView(state) {
  return `<section class="card"><div class="card-heading"><div><p class="section-kicker">จัดระเบียบรายการ</p><h2>หมวดรายรับและรายจ่าย</h2><p class="helper">แก้ชื่อโดยคงรหัสและประวัติเดิม ไม่เปลี่ยนประเภทต้นทางที่เก็บไว้กับรายการ</p></div>${button("add-category", "เพิ่มหมวดหมู่", { icon: "plus", className: "primary", disabled: state.busy })}</div><div class="category-management">${[
    "income",
    "expense",
  ]
    .map(
      (type) =>
        `<section><div class="category-group-heading">${icon(type)}<h3>${e(types[type])}</h3>${badge(state.ledger.categories.filter((category) => category.type === type).length + " หมวด")}</div>${
          state.ledger.categories
            .filter((category) => category.type === type)
            .map(
              (category) =>
                `<div class="category-item"><div><strong>${e(category.name)}</strong>${category.archived ? badge("หยุดใช้") : ""}<small>${state.ledger.transactions.filter((transaction) => transaction.categoryId === category.id).length.toLocaleString("th-TH")} รายการอ้างถึง</small></div>${button("edit-category", "แก้ไข", { id: category.id, icon: "edit", className: "small quiet", disabled: state.busy })}</div>`,
            )
            .join("") || '<p class="empty-inline">ยังไม่มีหมวดในประเภทนี้</p>'
        }</section>`,
    )
    .join("")}</div></section>`;
}

function historyValue(value, ledger) {
  if (value == null) return "ไม่มีข้อมูลก่อนหน้า";
  if (typeof value !== "object") return String(value);
  const fields = [];
  if (value.name) fields.push(value.name);
  if (value.date) fields.push(dateText(value.date));
  if (value.type) fields.push(types[value.type] || value.type);
  if (Number.isSafeInteger(value.amountSatang))
    fields.push(money(value.amountSatang) + " บาท");
  if (value.walletId) fields.push(walletName(ledger, value.walletId));
  if (value.toWalletId)
    fields.push("→ " + walletName(ledger, value.toWalletId));
  if (value.categoryId) fields.push(categoryName(ledger, value.categoryId));
  if (value.description) fields.push(value.description);
  if (value.reference) fields.push("อ้างอิง " + value.reference);
  if (Number.isSafeInteger(value.openingSatang))
    fields.push("ยอดเริ่มต้น " + money(value.openingSatang) + " บาท");
  if (value.openingDate) fields.push("ตั้งแต่ " + dateText(value.openingDate));
  if (value.archived) fields.push("หยุดใช้");
  return fields.join(" · ") || "ปรับข้อมูลรายการ";
}

function historyView(state) {
  const actions = {
    "transaction.add": "เพิ่มรายการ",
    "transaction.edit": "แก้ไขรายการ",
    "transaction.reverse": "กลับรายการ",
    "wallet.add": "เพิ่มกระเป๋า",
    "wallet.edit": "แก้ไขกระเป๋า",
    "category.add": "เพิ่มหมวด",
    "category.edit": "แก้ไขหมวด",
    add: "เพิ่มข้อมูล",
    create: "สร้างข้อมูล",
    edit: "แก้ไขข้อมูล",
    update: "แก้ไขข้อมูล",
    reverse: "กลับรายการ",
    addTransaction: "เพิ่มรายการ",
    editTransaction: "แก้ไขรายการ",
    reverseTransaction: "กลับรายการ",
    saveWallet: "บันทึกกระเป๋า",
    saveCategory: "บันทึกหมวด",
    "transaction:add": "เพิ่มรายการ",
    "transaction:edit": "แก้ไขรายการ",
    "transaction:reverse": "กลับรายการ",
    "wallet:save": "บันทึกกระเป๋า",
    "category:save": "บันทึกหมวด",
  };
  const changes = [...state.ledger.changes].sort((a, b) =>
    String(b.at).localeCompare(String(a.at)),
  );
  return `<section class="card"><div class="card-heading"><div><p class="section-kicker">ตรวจสอบย้อนหลัง</p><h2>เก็บที่มาของการเปลี่ยนแปลง</h2></div>${badge(changes.length.toLocaleString("th-TH") + " เหตุการณ์")}</div><div class="inline-note">${icon("guide")}<p>ชื่อผู้บันทึกเป็นชื่อที่กรอกเอง ไม่ได้ยืนยันตัวตน ประวัตินี้เป็นการเปลี่ยนผ่านแอป การแก้ไฟล์ Excel โดยตรงอาจไม่มีประวัติระดับรายการ</p></div>${changes.length ? `<ol class="history-list">${changes.map((change) => `<li><div class="history-marker" aria-hidden="true"></div><div class="history-entry"><div class="history-entry-heading"><h3>${e(actions[change.action] || "เปลี่ยนแปลงข้อมูล")}</h3><time>${e(timeText(change.at))}</time></div><p class="history-actor">${e(change.actor || "ไม่ระบุผู้บันทึก")}</p>${change.reason ? `<p class="history-reason">${e(change.reason)}</p>` : ""}<details><summary>ดูรายละเอียดการเปลี่ยนแปลง</summary><dl class="history-diff"><div><dt>ก่อน</dt><dd>${e(historyValue(change.before, state.ledger))}</dd></div><div><dt>หลัง</dt><dd>${e(historyValue(change.after, state.ledger))}</dd></div></dl></details></div></li>`).join("")}</ol>` : empty("ยังไม่มีประวัติการเปลี่ยนแปลง", "เมื่อบันทึกรายการ กระเป๋า หรือหมวดผ่านแอป จะแสดงประวัติที่นี่")}</section>`;
}

function guideView() {
  const steps = [
    [
      "เปิดไฟล์ที่ถูกต้อง",
      "ใช้ Edge หรือ Chrome บนคอมพิวเตอร์ เปิด HTML แล้วเลือก Excel ของทีมทุกครั้ง รองรับไฟล์ตามแบบของ Mirai เท่านั้น ไฟล์ประวัติเก่าต้องจัดรูปแบบและตรวจวันที่ก่อนนำมาใช้",
    ],
    [
      "รับช่วงงานก่อนแก้ไข",
      "ตกลงกันให้แก้ทีละคน รวมทั้งการเปิดแก้ตรงใน Excel รอ OneDrive ซิงก์ก่อนรับช่วงและหลังส่งต่อ แอปตรวจได้เฉพาะไฟล์ในเครื่อง ไม่ทราบการแก้บนเครื่องอื่นที่ยังไม่ซิงก์",
    ],
    [
      "กรอกชื่อผู้บันทึก แล้วเริ่มทำงาน",
      "ชื่อใช้ประกอบประวัติและเป็นข้อมูลที่กรอกเอง เพิ่มกระเป๋าและหมวดก่อนบันทึกรายรับ–รายจ่าย การโอนต้องระบุต้นทางและปลายทางต่างกัน",
    ],
    [
      "บันทึกกลับไฟล์ให้เสร็จ",
      "การกดบันทึกในแบบฟอร์มเปลี่ยนข้อมูลในหน้าแอปก่อน ต้องกด “บันทึกลง Excel” เพื่อเขียนไฟล์ หากไฟล์เปลี่ยนจากที่เปิดไว้ แอปจะหยุดให้ตรวจสอบก่อน ไม่ควรปิดหน้าทั้งที่มีรายการค้าง",
    ],
    [
      "ส่งออกรายงานและส่งต่องาน",
      "เลือกช่วงเวลาและกระเป๋าเพื่อส่งออก Excel ใหม่ หรือใช้ “พิมพ์ / บันทึก PDF” แล้วเลือก Save as PDF ในหน้าต่างพิมพ์ของเบราว์เซอร์ การส่งออกรายงานไม่แทนการบันทึกข้อมูลหลัก",
    ],
  ];
  return `<section class="card guide-card"><div class="card-heading"><div><p class="section-kicker">ขั้นตอนการทำงาน</p><h2>เริ่มต้นและทำงานร่วมกัน</h2><p class="helper">ออฟไลน์ · เงินบาท · ไฟล์ Excel ในเครื่องที่คุณเลือก</p></div>${icon("guide")}</div><ol class="guide-steps">${steps.map(([title, description], index) => `<li><span class="guide-number">0${index + 1}</span><div><h3>${e(title)}</h3><p>${e(description)}</p></div></li>`).join("")}</ol><div class="guide-grid"><article><h3>การกลับรายการ</h3><p>สร้างรายการผลตรงข้ามและคงต้นฉบับไว้ กลับได้ครั้งเดียว รายการกลับและต้นฉบับที่กลับแล้วแก้ไขไม่ได้ เลือกวันที่ให้ตรงช่วงที่ต้องการรับรู้ผล</p></article><article><h3>วันเริ่มนับยอด</h3><p>ยอดเริ่มต้นอยู่ก่อนกิจกรรมในวันเริ่มต้น รายการก่อนหน้านั้นใช้ไม่ได้ ต้องทบทวนยอดตั้งต้นและประวัติร่วมกันก่อน ไม่เลื่อนวันเพียงเพื่อข้ามการตรวจสอบ</p></article><article><h3>ข้อมูลไม่ออกไปไหน</h3><p>แอปทำงานในเบราว์เซอร์โดยไม่มี API หรือบัญชีออนไลน์ของแอป OneDrive เป็นผู้ซิงก์ไฟล์แยกต่างหาก สำรองไฟล์ก่อนเปลี่ยนโครงสร้างหรือแก้ใน Excel โดยตรง</p></article></div></section>`;
}

export function renderApp(state) {
  if (state.mode === "welcome" && state.view !== "guide") return welcome(state);
  const ledger = state.ledger;
  const view = views[state.view] ? state.view : "dashboard";
  const modeDemo = state.mode === "demo";
  const hasFile = state.mode === "file";
  const headlineAction = ["dashboard", "transactions"].includes(view)
    ? button("add-transaction", "เพิ่มรายการ", {
        className: "primary",
        icon: "plus",
        disabled:
          state.busy || !ledger.wallets.some((wallet) => !wallet.archived),
      })
    : "";
  const viewHtml =
    view === "guide"
      ? guideView()
      : view === "transactions"
        ? transactionsView(state)
        : view === "wallets"
          ? walletsView(state)
          : view === "categories"
            ? categoriesView(state)
            : view === "history"
              ? historyView(state)
              : dashboard(state);
  return `<a class="skip-link" href="#main">ข้ามไปเนื้อหาหลัก</a><div class="app-layout"><aside class="app-sidebar"><a class="brand" href="#main"><span class="brand-symbol" aria-hidden="true">C</span><span>CIBX <b>Accounting</b><small>MIRAI · บัญชีทีม</small></span></a><p class="nav-caption">พื้นที่ทำงาน</p><nav class="main-navigation" aria-label="เมนูหลัก">${Object.entries(
    views,
  )
    .map(
      ([key, label]) =>
        `<button type="button" data-view="${key}" class="nav-item ${key === view ? "is-active" : ""}"${key === view ? ' aria-current="page"' : ""}>${icon(key)}<span>${e(label)}</span></button>`,
    )
    .join(
      "",
    )}</nav><div class="sidebar-bottom"><div class="local-file-label">${icon("file")}<span>${modeDemo ? "โหมดตัวอย่าง" : hasFile ? "ไฟล์ที่เปิดในเครื่อง" : "ยังไม่เปิดไฟล์"}</span></div><p class="sidebar-filename">${e(modeDemo ? "ข้อมูลสมมติสำหรับทดลอง" : state.fileName || "เลือก Excel เพื่อเริ่มงาน")}</p><span class="sidebar-status">${state.dirty ? "มีข้อมูลรอบันทึกลงไฟล์" : "ไม่มีการแก้ไขค้างในหน้านี้"}</span>${button(hasFile || modeDemo ? "close-file" : "open", hasFile || modeDemo ? "ปิดไฟล์ / เปลี่ยนไฟล์" : "เปิดไฟล์ Excel", { icon: "folder", className: "sidebar-button", disabled: state.busy })}<p class="sidebar-disclaimer">ทำงานออฟไลน์ · OneDrive ซิงก์แยกจากแอป</p></div></aside><div class="app-workspace"><header class="workspace-topbar"><div class="workspace-breadcrumb"><span>CIBX Accounting</span><span aria-hidden="true">/</span><strong>${e(views[view])}</strong></div><div class="topbar-status">${modeDemo ? badge("ข้อมูลสมมติ", "gold") : badge("ไฟล์ในเครื่อง", "subtle")}${state.busy ? '<span class="busy-status" role="status"><i aria-hidden="true"></i>กำลังดำเนินการ…</span>' : ""}</div></header><main id="main" class="main-content" tabindex="-1" aria-busy="${Boolean(state.busy)}">${messageHtml(state)}<div class="page-heading"><div><p class="eyebrow">${view === "dashboard" ? "สรุปบัญชีทีม" : "CIBX Accounting"}</p><h1>${e(views[view])}</h1><p>${view === "guide" ? "วิธีทำงานกับ Excel และส่งต่องานในทีม" : `${e(dateText(state.filter?.start))} — ${e(dateText(state.filter?.end))} · บาท (THB)`}</p></div><div class="page-heading-actions">${headlineAction}</div></div>${view !== "guide" ? `<div class="file-workbar"><label for="actor">ผู้บันทึก <span>(กรอกเอง)</span><input id="actor" type="text" value="${e(state.actor || "")}" placeholder="ชื่อที่แสดงในประวัติ" maxlength="100" autocomplete="off"${disabled(state.busy)}></label><div class="save-state ${state.dirty ? "is-dirty" : ""}">${icon(state.dirty ? "edit" : "check")}<div><strong>${state.dirty ? "ยังมีข้อมูลรอบันทึก" : "ไม่มีการแก้ไขค้าง"}</strong><small>${state.dirty ? "แบบฟอร์มบันทึกในหน้านี้แล้ว แต่ยังไม่ลง Excel" : "สถานะนี้ไม่ยืนยันการซิงก์ OneDrive"}</small></div></div><div class="file-actions">${state.dirty ? button("copy-draft", "สำเนาร่าง", { icon: "download", className: "quiet", disabled: state.busy, title: "ดาวน์โหลดร่างเป็น Excel แยก เพื่อเก็บข้อมูลระหว่างตรวจปัญหาไฟล์" }) : ""}${button("reload", "อ่านไฟล์ใหม่", { icon: "reload", className: "quiet", disabled: state.busy || !hasFile })}${button("save", "บันทึกลง Excel", { icon: "save", className: "save-button", disabled: state.busy || !hasFile || !state.dirty })}</div></div>` : ""}${["dashboard", "transactions", "wallets"].includes(view) ? filterForm(state) : ""}${viewHtml}${["dashboard", "transactions"].includes(view) ? `<div class="report-export"><div>${icon("download")}<span>ส่งออกรายงานตามช่วงเวลาและกระเป๋าที่เลือก<small>การดาวน์โหลดรายงานไม่แทนการบันทึกข้อมูลหลัก</small></span></div><div class="export-buttons">${button("export-excel", "ส่งออก Excel", { icon: "download", disabled: state.busy || Boolean(state.summaryError) })}${button("export-pdf", "พิมพ์ / บันทึก PDF", { icon: "print", disabled: state.busy || Boolean(state.summaryError) })}</div></div>` : ""}<footer class="workspace-footer"><span>CIBX Accounting · Mirai</span><span>ไฟล์ในเครื่อง · ไม่มีระบบล็อกผู้แก้ไขร่วม · กรุณาส่งต่องานทีละคน</span></footer></main></div></div>`;
}

function dialogShell(title, subtitle, contents) {
  return `<div class="dialog-heading"><div><p class="section-kicker">CIBX Accounting</p><h2 id="dialog-title">${e(title)}</h2><p>${e(subtitle)}</p></div><button type="button" class="icon-button" data-action="close-dialog" aria-label="ปิดหน้าต่าง">${icon("close")}</button></div><div id="dialog-error" class="dialog-error" role="alert" tabindex="-1" hidden></div>${contents}`;
}
const dialogFooter = (text = "บันทึกในหน้านี้", locked = false) =>
  `<div class="dialog-footer"><button type="button" class="button" data-action="close-dialog">ยกเลิก</button><button class="button primary" type="submit"${disabled(locked)}>${icon("check")}${e(text)}</button></div><p class="dialog-save-note">เมื่อบันทึกแล้ว กด “บันทึกลง Excel” ที่หน้าหลักเพื่อเขียนลงไฟล์</p>`;

export function renderDialog(kind, ledger, record = null) {
  kind =
    {
      "add-transaction": "transaction",
      "edit-transaction": "transaction",
      "add-wallet": "wallet",
      "edit-wallet": "wallet",
      "add-category": "category",
      "edit-category": "category",
      "reverse-transaction": "reversal",
    }[kind] || kind;
  const data = record || {};
  const editing = Boolean(data.id);
  if (kind === "transaction") {
    const locked = editing && isLocked(ledger, data);
    const type = data.type || "expense";
    const walletOptions = (current = "") =>
      `<option value="">เลือกกระเป๋า</option>${ledger.wallets
        .filter((wallet) => !wallet.archived || wallet.id === current)
        .map(
          (wallet) =>
            `<option value="${e(wallet.id)}"${selected(wallet.id === current)}>${e(wallet.name)}</option>`,
        )
        .join("")}`;
    const categories = ledger.categories.filter(
      (category) => !category.archived || category.id === data.categoryId,
    );
    return dialogShell(
      editing ? "แก้ไขรายการ" : "เพิ่มรายการใหม่",
      "กรอกวันที่ กระเป๋า และจำนวนเงินบาท",
      `<form id="transaction-form"><input type="hidden" name="id" value="${e(data.id || "")}">${locked ? '<div class="inline-note warning">รายการกลับและต้นฉบับที่กลับแล้วแก้ไขไม่ได้ ประวัติและผลทางการเงินยังคงอยู่</div>' : ""}<fieldset class="form-grid"${disabled(locked)}><legend class="sr-only">ข้อมูลรายการ</legend><label for="transaction-type">ประเภทรายการ<select id="transaction-type" name="type">${Object.entries(
        types,
      )
        .map(
          ([value, label]) =>
            `<option value="${value}"${selected(type === value)}>${label}</option>`,
        )
        .join(
          "",
        )}</select></label><label for="transaction-date">วันที่รายการ<input id="transaction-date" name="date" type="date" value="${e(data.date || today())}" required><small>ตัวเลือกวันที่อาจแสดง ค.ศ. ตามเบราว์เซอร์</small></label><label class="form-full amount-field" for="transaction-amount">จำนวนเงิน · บาท<input id="transaction-amount" name="amount" type="text" inputmode="decimal" value="${editing ? e(amountInput(data.amountSatang)) : ""}" placeholder="0.00" autocomplete="off" required></label><label for="transaction-wallet">กระเป๋าต้นทาง / กระเป๋าที่รับ–จ่าย<select id="transaction-wallet" name="walletId" required>${walletOptions(data.walletId)}</select></label><label for="transaction-to-wallet" data-field-group="transfer">กระเป๋าปลายทาง · ใช้เมื่อโอน<select id="transaction-to-wallet" name="toWalletId">${walletOptions(data.toWalletId)}</select></label><label class="form-full" for="transaction-category" data-field-group="category">หมวดหมู่ · ใช้กับรายรับ–รายจ่าย<select id="transaction-category" name="categoryId"><option value="">เลือกหมวด / โอนเงินไม่ใช้หมวด</option>${[
        "income",
        "expense",
      ]
        .map(
          (categoryType) =>
            `<optgroup label="${types[categoryType]}">${categories
              .filter((category) => category.type === categoryType)
              .map(
                (category) =>
                  `<option value="${e(category.id)}" data-category-type="${categoryType}"${selected(data.categoryId === category.id)}>${e(category.name)}</option>`,
              )
              .join("")}</optgroup>`,
        )
        .join(
          "",
        )}</select></label><label class="form-full" for="transaction-description">รายละเอียด<input id="transaction-description" name="description" maxlength="1000" value="${e(data.description || "")}" placeholder="เช่น ค่าใช้จ่ายสำหรับงานของทีม"></label><label class="form-full" for="transaction-reference">เลขอ้างอิง <span class="optional">ไม่บังคับ</span><input id="transaction-reference" name="reference" maxlength="200" value="${e(data.reference || "")}"></label>${editing ? `<label class="form-full" for="transaction-reason">เหตุผลที่แก้ไข<input id="transaction-reason" name="reason" maxlength="1000" required placeholder="ระบุเหตุผลสำหรับประวัติ"></label>` : '<input type="hidden" name="reason" value="">'}</fieldset><p class="helper form-note">การโอนต้องเลือกสองกระเป๋าต่างกัน และไม่นับเป็นรายรับหรือรายจ่าย</p>${dialogFooter("บันทึกในหน้านี้", locked)}</form>`,
    );
  }
  if (kind === "wallet")
    return dialogShell(
      editing ? "แก้ไขกระเป๋าเงิน" : "เพิ่มกระเป๋าเงิน",
      "หนึ่งกระเป๋าต่อหนึ่งกองทุน · เงินบาท (THB)",
      `<form id="wallet-form"><input type="hidden" name="id" value="${e(data.id || "")}"><div class="form-grid"><label class="form-full" for="wallet-name">ชื่อกระเป๋า<input id="wallet-name" name="name" value="${e(data.name || "")}" maxlength="100" required placeholder="ตั้งชื่อให้ทีมจำได้"></label><label for="wallet-opening">ยอดเริ่มต้น · บาท<input id="wallet-opening" name="opening" type="text" inputmode="decimal" value="${e(amountInput(data.openingSatang))}" required></label><label for="wallet-opening-date">วันที่เริ่มนับยอด<input id="wallet-opening-date" name="openingDate" type="date" value="${e(data.openingDate || today())}" required></label></div><div class="inline-note">${icon("guide")}<p>ยอดเริ่มต้นคือยอดก่อนรายการในวันเริ่มนับ หากยังมีประวัติก่อนหน้านี้ ต้องทบทวนวันและยอดเริ่มต้นให้ครบก่อนใช้งาน</p></div>${dialogFooter()}</form>`,
    );
  if (kind === "category")
    return dialogShell(
      editing ? "แก้ไขหมวดหมู่" : "เพิ่มหมวดหมู่",
      "ใช้หมวดให้สม่ำเสมอ เพื่ออ่านรายงานได้ง่าย",
      `<form id="category-form"><input type="hidden" name="id" value="${e(data.id || "")}"><div class="form-grid"><label class="form-full" for="category-name">ชื่อหมวดหมู่<input id="category-name" name="name" value="${e(data.name || "")}" maxlength="100" required placeholder="ชื่อหมวดของทีม"></label><label class="form-full" for="category-type">ประเภท<select id="category-type" name="type"><option value="income"${selected(data.type === "income")}>รายรับ</option><option value="expense"${selected(data.type !== "income")}>รายจ่าย</option></select></label></div><p class="helper form-note">หมวดที่ถูกใช้งานแล้วต้องรักษาประเภทให้ตรงกับรายการเดิม ชื่อประเภทจากไฟล์ต้นทางยังคงอยู่ในรายการ</p>${dialogFooter()}</form>`,
    );
  if (kind === "reversal") {
    const locked = !editing || isLocked(ledger, data);
    return dialogShell(
      "กลับรายการ",
      "เก็บต้นฉบับ และสร้างผลทางการเงินตรงข้าม",
      `<form id="reversal-form"><input type="hidden" name="id" value="${e(data.id || "")}"><div class="reversal-summary"><span>${badge(types[data.type] || "รายการ", data.type)}</span><h3>${e(data.description || "รายการที่เลือก")}</h3><p class="numeric">${currency(data.amountSatang)} <span>บาท</span></p><small>${e(dateText(data.date))} · ${e(walletName(ledger, data.walletId))}</small></div><div class="form-grid"><label class="form-full" for="reversal-date">วันที่กลับรายการ<input id="reversal-date" name="date" type="date" value="${e(today())}" required></label><label class="form-full" for="reversal-reason">เหตุผล<input id="reversal-reason" name="reason" maxlength="1000" required placeholder="เหตุใดจึงต้องกลับรายการนี้"></label></div><div class="inline-note warning">${icon("guide")}<p>${locked ? "รายการนี้กลับซ้ำไม่ได้ และรายการกลับไม่สามารถแก้ไขได้" : "กลับได้ครั้งเดียว หลังยืนยันทั้งต้นฉบับและรายการกลับจะแก้ไขไม่ได้ ตรวจวันที่และเหตุผลให้ถูกต้อง"}</p></div>${dialogFooter("ยืนยันกลับรายการ", locked)}</form>`,
    );
  }
  return dialogShell(
    "ไม่พบแบบฟอร์ม",
    "ปิดหน้าต่างแล้วลองใหม่",
    button("close-dialog", "ปิดหน้าต่าง"),
  );
}
