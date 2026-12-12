import { groupOf, iconOf, ICON_LABELS } from "./category-groups.js";
import { stackPanel, piePanel } from "./breakdowns.js";
import { matchingRows, listTotals, hasEntryFilters } from "./list-filters.js";
import { analyze } from "./analytics.js";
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
  transactions: "รายรับรายจ่าย",
  wallets: "บัญชี",
  categories: "หมวดหมู่",
  history: "ประวัติการแก้ไข",
  guide: "วิธีใช้งาน",
};
const icons = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.8 13.8A9 9 0 0 1 10.2 3.2a9 9 0 1 0 10.6 10.6Z"/>',
  summary:
    '<rect x="3" y="3" width="18" height="15" rx="2"/><path d="m7 13 3-4 3 2 4-5M12 18v3M8 21h8"/>',
  funnel:
    '<path d="M4 6h5m4 0h7M4 17h9m4 0h3"/><circle cx="11" cy="6" r="2"/><circle cx="15" cy="17" r="2"/>',
  food: '<path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18M19 21V3c-4 2-5 7-5 11h5"/>',
  coffee:
    '<path d="M3 8h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zm14 1h1a3 3 0 0 1 0 6h-1M6 2v2m4-2v2m4-2v2M3 21h15"/>',
  building: '<path d="M2 21h20M4 21V4h10v17m0-13h6v13M8 8h2m-2 4h2m-2 4h2"/>',
  truck:
    '<path d="M3 17V5h12v12m-6 0h6V9h4l3 4v4h-2M3 17h2m9 0h2"/><circle cx="7" cy="17" r="2"/><circle cx="18" cy="17" r="2"/>',
  tools:
    '<path d="M21 7a6 6 0 0 1-7.7 6L6 20a2.1 2.1 0 0 1-3-3l7-7a6 6 0 0 1 7-7l-4 4 4 4 4-4Z"/>',
  gift: '<path d="M4 11v10h16V11M2 7h20v4H2zm10 0v14M12 7C3 8 5 0 9 3l3 4c9 1 7-7 3-4l-3 4"/>',
  office:
    '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12h18m-9-1v3"/>',
  return: '<path d="M8 4 3 9l5 5M3 9h12a5 5 0 1 1 0 10h-5"/>',
  cloud:
    '<path d="M7 18h10a5 5 0 1 0-1-10 6.5 6.5 0 0 0-12 3 4 4 0 0 0 3 7Z"/>',
  travel: '<path d="m3 11 18-8-8 18-2-8Z"/>',
  fund: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M5 12h1m12 0h1"/>',
  book: '<path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14"/>',
  other:
    '<rect x="3" y="3" width="18" height="18" rx="6"/><path d="M7 12h.1M12 12h.1M17 12h.1" stroke-width="2.8"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M7 3v4M17 3v4M7 14h2m3 0h2m-7 3h2"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a7 7 0 0 1 7-5h2a7 7 0 0 1 7 5v2"/>',
  net: '<path d="M4 19v-5m5 5V9m5 10v-7m5 7V5M3 9l6-5 5 4 5-5"/>',
  diagonal: '<path d="M6 18 18 6M7 6h11v11"/>',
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
  ledger.wallets.find((wallet) => wallet.id === id)?.name || "ไม่พบบัญชี";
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

const rangeLabel = ({ start, end }) =>
  start === end ? dateText(start) : `${dateText(start)} – ${dateText(end)}`;
const pct = (value) =>
  (value * 100).toLocaleString("th-TH", {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  }) + "%";
const segment = (action, choices, current, description) =>
  `<div class="segment" role="group" aria-label="${e(description)}">${Object.entries(
    choices,
  )
    .map(
      ([id, label]) =>
        `<button type="button" data-action="${action}" data-id="${id}" aria-pressed="${id === current}">${label}</button>`,
    )
    .join("")}</div>`;

function filterForm({ filter, ledger, view, busy }) {
  const locked = disabled(busy);
  return `<div class="filters">
    <details class="popup period"><summary class="button">${icon("calendar")}${e(rangeLabel(filter))}${icon("down")}</summary>
      <div class="drop-panel">
        <h3>เลือกช่วงเวลา</h3>
        <div class="presets">${[
          ["all", "ทั้งหมด"],
          ["6", "6 เดือน"],
          ["3", "3 เดือน"],
          ["1", "เดือนล่าสุด"],
        ]
          .map(([id, label]) => button("period", label, { id, disabled: busy }))
          .join("")}</div>
        <p class="helper">นับย้อนหลังจากเดือนล่าสุดที่มีรายการ</p>
        <form id="month-form"><label>เดือน<select name="monthNo" aria-label="เดือน">${Array.from(
          { length: 12 },
          (_, i) => {
            const id = String(i + 1).padStart(2, "0");
            return `<option value="${id}"${selected(id === filter.end.slice(5, 7))}>${new Date(2026, i, 1).toLocaleDateString("th-TH", { month: "long" })}</option>`;
          },
        ).join(
          "",
        )}</select></label><label>ปี พ.ศ.<input name="buddhistYear" type="number" min="2443" max="10542" required value="${Number(filter.end.slice(0, 4)) + 543}"></label><button class="button"${locked}>ดูรายเดือน</button></form>
        <form id="filter-form">
          <label>จากวันที่<input type="date" name="start" required min="1900-01-01" max="9999-12-31" value="${e(filter.start)}"></label>
          <label>ถึงวันที่<input type="date" name="end" required min="1900-01-01" max="9999-12-31" value="${e(filter.end)}"></label>
          <button class="button primary"${locked}>แสดงตามวันที่เลือก</button>
        </form>
      </div>
    </details>
    ${view === "wallets" ? "" : `<label class="wallet-picker">${icon("wallets")}<select id="wallet-filter" aria-label="บัญชีที่แสดง"${locked}><option value="">ทุกบัญชี</option>${ledger.wallets.map((w) => `<option value="${e(w.id)}"${selected(filter.walletIds?.[0] === w.id)}>${e(w.name)}</option>`).join("")}</select>${icon("down")}</label>`}
  </div>`;
}

// Curves stay between adjacent observed values, with no overshoot at a turn.
function curve(points) {
  return points
    .map(([x, y], i) => {
      if (!i) return `M${x},${y}`;
      const [px, py] = points[i - 1],
        dx = (x - px) * 0.4;
      return `C${px + dx},${py} ${x - dx},${y} ${x},${y}`;
    })
    .join(" ");
}
function spark(data, field) {
  if (data.length < 2) return "";
  const values = data.map((d) => d[field]),
    low = Math.min(...values),
    diff = Math.max(...values) - low;
  const line = curve(
    values.map((v, i) => [
      (i * 88) / (data.length - 1),
      diff ? 28 - (24 * (v - low)) / diff : 16,
    ]),
  );
  return `<svg class="spark" aria-hidden="true" viewBox="0 0 88 32"><defs><linearGradient id="mini-${field}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".21"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path fill="url(#mini-${field})" d="${line} L88,32H0Z"/><path d="${line}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
}
function mesh() {
  return `<svg aria-hidden="true" class="mesh" viewBox="0 0 320 150" preserveAspectRatio="none">${Array.from({ length: 19 }, (_, i) => `<path d="M-10 ${114 + i * 3} C110 ${203 - i * 2},195 ${45 + i * 6},330 ${5 + i * 6}" stroke="${i < 5 ? "#ffda8a" : "#77b4ff"}" opacity="${0.36 - i * 0.012}" stroke-width=".8" fill="none"/>`).join("")}</svg>`;
}
function metrics({ summary: s }, a) {
  return `<section class="kpis" aria-label="สรุปยอดเงิน หน่วยบาท">${[
    ["closing", "ยอดคงเหลือ", "wallets", `ยกมา ฿${currency(s.opening)}`],
    [
      "income",
      "รายรับรวม",
      "income",
      `${a.incomeCount.toLocaleString("th-TH")} รายการ`,
    ],
    [
      "expense",
      "รายจ่ายรวม",
      "expense",
      `${a.expenseCount.toLocaleString("th-TH")} รายการ`,
    ],
    [
      "net",
      "รายรับสุทธิ",
      "net",
      s.income > 0 && s.expense >= 0
        ? `จ่าย ${pct(s.expense / s.income)} ของรายรับ`
        : "ไม่รวมเงินโอน",
    ],
  ]
    .map(([key, title, symbol, note]) => {
      const link = ["expense", "income"].includes(key);
      const el = link ? "button" : "article";
      const amount = currency(s[key]);
      return `<${el} class="kpi ${key}"${link ? ` type="button" data-action="drill-type" data-id="${key}" title="ดูรายการ${title}"` : ""}>
    ${key === "closing" ? mesh() : ""}<span class="kpi-head"><span class="glyph">${icon(symbol)}</span>${title}${link ? icon("diagonal") : ""}</span>
    <strong class="figure" style="--digits:${amount.length + 1}"><span>฿</span>${amount}</strong>
    <span class="kpi-foot"><span>${note}</span>${key === "closing" ? "" : spark(a.series, key)}</span></${el}>`;
    })
    .join("")}</section>`;
}
function mixCard(s) {
  const total = s.income + s.expense,
    valid = s.income >= 0 && s.expense >= 0 && total > 0;
  const share = valid ? s.expense / total : 0;
  const arc = (part, start, color) => {
    const gap =
      share > 0 && share < 1 ? Math.min(1.2, share * 40, (1 - share) * 40) : 0;
    return part
      ? `<circle cx="100" cy="100" r="83" stroke="${color}" fill="none" stroke-width="21" pathLength="100" stroke-dasharray="${part * 100 - gap} 100" stroke-dashoffset="${-start * 100 - gap / 2}" transform="rotate(-90 100 100)"/>`
      : "";
  };
  return `<section class="card mix"><div class="panel-top"><h2>สัดส่วนรายรับและรายจ่าย</h2><span class="muted">ไม่รวมเงินโอน</span></div>
    <div class="donut"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="83" fill="none" stroke="#edf1f8" stroke-width="21"/>${valid ? arc(1 - share, 0, "var(--blue)") + arc(share, 1 - share, "var(--amber)") : ""}</svg>
    <div>${valid ? `<strong>${pct(share)}</strong><span>สัดส่วนรายจ่าย</span>` : `<span>${s.income < 0 || s.expense < 0 ? "มียอดติดลบ" : "ไม่มียอดในช่วงนี้"}</span>`}</div></div>
    <div class="mix-rows">${["income", "expense"].map((key) => `<button type="button" data-action="drill-type" data-id="${key}"><span class="key ${key}">${types[key]}</span><b class="numeric">฿${currency(s[key])}</b><strong>${valid ? pct(s[key] / total) : "—"}</strong></button>`).join("")}</div>
  </section>`;
}

function chartTable(series) {
  return `<div class="table-scroll series-table" tabindex="0" role="region" aria-label="ยอดรายช่วง หน่วยบาท"><table><thead><tr><th>งวด</th>${["รับ", "จ่าย", "สุทธิ", "โอนเข้า", "โอนออก", "คงเหลือ"].map((label) => `<th class="numeric">${label}</th>`).join("")}</tr></thead><tbody>${series.map((d, i) => `<tr><td>${button("drill-period", d.label, { id: String(i), className: "link", title: rangeLabel(d) })}</td>${["income", "expense", "net", "transferIn", "transferOut", "closing"].map((key) => `<td class="numeric">${currency(d[key])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function plot(series, balance) {
  const keys = balance ? ["closing"] : ["income", "expense"];
  const values = series.flatMap((d) => keys.map((k) => d[k]));
  const max = Math.max(0, ...values),
    min = Math.min(0, ...values);
  const rough = (max - min || 400) / 4,
    power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(
    1,
    Math.ceil(
      ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x * power >= rough) ||
        10) * power,
    ),
  );
  const low = Math.floor(min / step) * step,
    high = Math.ceil(max / step) * step || (!min ? step * 4 : 0);
  const y = (v) => (100 * (high - v)) / (high - low);
  const x = (i) => (series.length === 1 ? 50 : (100 * i) / (series.length - 1));
  const ticks = Array.from(
    { length: Math.round((high - low) / step) + 1 },
    (_, i) => low + i * step,
  );
  const axis = (v) =>
    (v / 100).toLocaleString("th-TH", {
      maximumFractionDigits: 2,
      ...(high - low >= 100_000_000 ? { notation: "compact" } : {}),
    });
  const paths = keys
    .map((k) => {
      const path = curve(series.map((d, i) => [x(i) * 10, y(d[k]) * 2]));
      return `<defs><linearGradient id="fade-${k}" x2="0" y2="1"><stop stop-color="var(--${k})" stop-opacity=".16"/><stop offset="1" stop-color="var(--${k})" stop-opacity=".012"/></linearGradient></defs>
    ${series.length === 1 ? "" : `<path d="${path} L1000 ${y(0) * 2} H0 Z" fill="url(#fade-${k})"/>`}
    <path d="${path}" stroke="var(--${k})" fill="none" stroke-width="2.8" vector-effect="non-scaling-stroke"/>`;
    })
    .join("");
  return `<div class="plot-scroll" role="region" aria-label="เลือกช่วงบนกราฟเพื่อดูรายการ" tabindex="0"><div class="plot" style="--samples:${series.length}">
  ${ticks.map((v) => `<div class="rule ${v === 0 ? "baseline" : ""}" style="top:${y(v)}%"><span>${axis(v)}</span></div>`).join("")}
  <svg class="paths" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>
  ${series
    .map((d, i) => {
      const desc = `${rangeLabel(d)} รายรับ ${currency(d.income)} รายจ่าย ${currency(d.expense)} คงเหลือ ${currency(d.closing)} บาท`;
      return `<button type="button" class="sample" data-action="drill-period" data-id="${i}" style="left:${x(i)}%" aria-label="ดูรายการ ${e(desc)}">
      ${keys.map((k) => `<i class="marker ${k}" style="top:${y(d[k])}%"></i>`).join("")}
      <span class="tick">${e(d.label)}</span>
      <span class="tooltip ${x(i) < 40 ? "align-start" : x(i) > 60 ? "align-end" : ""}" aria-hidden="true"><b>${e(rangeLabel(d))}</b>${[
        ["income", "รายรับ"],
        ["expense", "รายจ่าย"],
        ["closing", "คงเหลือ"],
      ]
        .map(
          ([k, label]) =>
            `<span>${label} <strong>${currency(d[k])}</strong></span>`,
        )
        .join("")}<small>ดู ${d.count} รายการ →</small></span>
    </button>`;
    })
    .join("")}</div></div>`;
}
function trendCard({ chartMode = "flow" }, a) {
  const title = {
    day: "รายวัน",
    week: "รายสัปดาห์",
    month: "รายเดือน",
    quarter: "รายไตรมาส",
    year: "รายปี",
  }[a.unit];
  const balance = chartMode === "balance";
  return `<section class="card trend"><div class="panel-top"><h2>แนวโน้มการเงิน</h2>${segment("chart-mode", { flow: "รับและจ่าย", balance: "คงเหลือ", table: "ตาราง" }, chartMode, "มุมมองแนวโน้ม")}</div>
  <div class="chart-info"><span>${title} · บาท</span>${chartMode === "table" ? "" : balance ? '<span class="key closing">คงเหลือสิ้นงวด</span>' : '<span class="key income">รายรับ</span><span class="key expense">รายจ่าย</span>'}</div>
  ${chartMode === "table" ? chartTable(a.series) : plot(a.series, balance)}</section>`;
}
function movement(s, a) {
  const cols = [
    "opening",
    "income",
    "expense",
    "transferIn",
    "transferOut",
    "closing",
  ];
  const row = (w, i) =>
    `<tr><th scope="row">${w.id ? `<button type="button" class="fund-link" data-action="drill-wallet" data-id="${e(w.id)}"><i style="--fund:var(--fund-${i % 4})"></i><span>${e(w.name)}</span>${icon("diagonal")}</button>` : "รวม"}</th>${cols.map((k) => `<td class="numeric cell-${k}">${currency(w[k])}</td>`).join("")}</tr>`;
  return `<section class="card movement"><div class="panel-top"><h2>รายการเคลื่อนไหวแยกตามบัญชี</h2><div class="movement-tools">${a.transferCount ? button("drill-type", `โอน ${a.transferCount} รายการ`, { id: "transfer", icon: "transfer", className: "link" }) : ""}<span class="muted">${s.wallets.length} บัญชี · บาท</span></div></div>
    <div class="table-scroll" role="region" aria-label="ยอดแยกบัญชี หน่วยบาท" tabindex="0"><table><thead><tr><th>บัญชี</th>${["ยกมา", "รายรับ", "รายจ่าย", "โอนเข้า", "โอนออก", "คงเหลือ"].map((t) => `<th scope="col" class="numeric">${t}</th>`).join("")}</tr></thead><tbody>${s.wallets.map(row).join("")}</tbody>${s.wallets.length > 1 ? `<tfoot>${row(s)}</tfoot>` : ""}</table></div></section>`;
}

function comparison(s, p) {
  if (!p) return "";
  return `<section class="compare card"><div><h2>เทียบงวดก่อน</h2><span class="muted">${e(rangeLabel(p))}</span></div>${[
    ["income", "รายรับ"],
    ["expense", "รายจ่าย"],
    ["net", "สุทธิ"],
  ]
    .map(([k, label]) => {
      const diff = BigInt(s[k]) - BigInt(p[k]);
      const abs = diff < 0n ? -diff : diff;
      const formatted =
        (abs / 100n).toLocaleString("th-TH") +
        "." +
        String(abs % 100n).padStart(2, "0");
      return `<div><span>${label}${diff > 0 ? "เพิ่มขึ้น" : diff < 0 ? "ลดลง" : "เท่าเดิม"}</span><b class="numeric">${diff !== 0n ? `฿${formatted}` : "—"}</b></div>`;
    })
    .join("")}</section>`;
}
function dashboard(state) {
  const s = state.summary;
  if (state.summaryError)
    return empty(
      "ยังคำนวณยอดในช่วงนี้ไม่ได้",
      "กรุณาเลือกช่วงที่ทุกบัญชีมีข้อมูล",
      button("period", "ดูช่วงที่รองรับ", { id: "all", icon: "calendar" }),
    );
  if (!s.wallets.length)
    return `<section class="card">${empty("ยังไม่มีบัญชี", "เพิ่มบัญชีและระบุยอดตั้งต้นเพื่อเริ่มบันทึก", button("add-wallet", "เพิ่มบัญชี", { icon: "plus" }))}</section>`;
  let a;
  try {
    a = analyze(state.ledger, state.filter, s);
  } catch (error) {
    return `<p class="notice error" role="alert">${e(error.message)} กรุณาลดช่วงเวลาหรือเลือกทีละบัญชี</p>`;
  }
  return `<div class="dashboard">
    ${metrics(state, a)}
    ${s.expense < 0 || s.income < 0 ? `<p class="notice error">${s.expense < 0 ? "ค่าติดลบหมายถึงกลับรายการมากกว่ารายจ่ายในช่วงนี้ " : ""}${s.income < 0 ? "ยอดกลับรายรับสูงกว่ารายรับในช่วงนี้" : ""} จึงงดแสดงวงแหวนสัดส่วน</p>` : ""}
    ${comparison(s, a.previous)}
    <div class="graphs">${trendCard(state, a)}${mixCard(s)}</div>
    ${piePanel(state, a)}
    ${stackPanel(state, a)}
    ${movement(s, a)}
    <div class="latest-wrap"><section class="card latest"><div class="panel-top"><h2>รายการล่าสุด</h2>${button("drill-type", `ดูทั้งหมด (${s.transactions.length})`, { className: "link", icon: "arrow" })}</div>
      ${
        s.transactions.length
          ? `<ul>${s.transactions
              .slice(0, 6)
              .map(
                (t) =>
                  `<li><span class="glyph ${t.type}">${icon(t.type === "transfer" ? "transfer" : iconOf(state.ledger.categories.find((c) => c.id === t.categoryId)))}</span><div><b>${e(t.description || categoryName(state.ledger, t.categoryId))}${t.reversalOf ? " · กลับรายการ" : ""}</b><small>${e(dateText(t.date))} · ${e(walletName(state.ledger, t.walletId))}${t.toWalletId ? " → " + e(walletName(state.ledger, t.toWalletId)) : ""}</small></div>${transactionAmount(t, state.filter.walletIds)}</li>`,
              )
              .join("")}</ul>`
          : empty(
              "ยังไม่มีรายการในงวดนี้",
              "เลือกช่วงเวลาอื่น หรือเพิ่มรายการใหม่",
            )
      }</section>
    </div>
  </div>`;
}
function transactionAmount(transaction, selectedIds = []) {
  const transfer = transaction.type === "transfer";
  const reverse = transaction.reversalOf ? -1 : 1;
  const source =
    !selectedIds.length || selectedIds.includes(transaction.walletId);
  const target =
    !selectedIds.length || selectedIds.includes(transaction.toWalletId);
  const direction = transfer
    ? Number(target) - Number(source)
    : transaction.type === "expense"
      ? -1
      : 1;
  const sign = direction * reverse;
  const tone = transfer ? "" : sign < 0 ? "expense-text" : "income-text";
  return `<span class="numeric ${tone}">${sign > 0 ? "+" : sign < 0 ? "−" : ""}${currency(transaction.amountSatang)}</span>`;
}

function transactionTable(state, rows) {
  const { ledger, busy } = state;
  const assigned = new Set(
    ledger.changes
      .filter(
        (c) =>
          c.action === "transaction.import" &&
          c.reason?.includes("กำหนดให้ลงวันที่"),
      )
      .map((c) => c.entityId),
  );
  const reversed = new Set(
    ledger.transactions.filter((t) => t.reversalOf).map((t) => t.reversalOf),
  );
  const cats = new Map(ledger.categories.map((c) => [c.id, c]));
  if (!rows.length)
    return empty(
      "ไม่พบรายการ",
      "ลองเลือกช่วงเวลาอื่นหรือเปลี่ยนตัวกรอง",
      hasEntryFilters(state)
        ? button("clear-drill", "ล้างตัวกรองรายการ", { icon: "close" })
        : button("add-transaction", "เพิ่มรายการ", {
            icon: "plus",
            disabled: busy,
          }),
    );
  return `<div class="table-scroll ledger-table" tabindex="0" role="region" aria-label="รายละเอียดรายการ"><table>
      <thead><tr><th>วันที่</th><th>รายการและหมวดหมู่</th><th>บัญชี</th><th>ประเภท</th><th class="numeric">จำนวนเงิน (บาท)</th><th>จัดการ</th></tr></thead>
      <tbody>${rows
        .map((t) => {
          const locked = !!t.reversalOf || reversed.has(t.id);
          const c = cats.get(t.categoryId);
          const title = t.description || c?.name || types[t.type];
          const subtitle = c
            ? [groupOf(c), title === c.name ? "" : c.name]
                .filter(Boolean)
                .map(e)
                .join(" › ")
            : "โอนระหว่างบัญชี";
          return `<tr><td class="date-cell">${e(dateText(t.date))}${assigned.has(t.id) ? '<small class="cell-secondary">กำหนดวันที่แทน</small>' : ""}</td>
         <td><div class="entry-title">${categoryGlyph(c)}<div><strong class="transaction-description">${e(title)}</strong><small class="cell-secondary">${subtitle}</small>${t.reference ? `<small class="cell-secondary ref">อ้างอิง ${e(t.reference)}</small>` : ""}</div></div></td>
         <td class="wallet-cell">${e(walletName(ledger, t.walletId))}${t.type === "transfer" ? `<span class="transfer-route">${icon("arrow")}${e(walletName(ledger, t.toWalletId))}</span>` : ""}</td>
         <td>${badge(types[t.type], t.type)}${t.reversalOf ? badge("กลับรายการ", "warning") : locked ? badge("ยกเลิกแล้ว", "muted") : ""}</td>
         <td class="numeric strong">${transactionAmount(t, state.filter.walletIds)}</td>
         <td><div class="row-actions">${button("edit-transaction", "แก้ไข", { id: t.id, icon: "edit", className: "small", disabled: busy || locked, title: locked ? "รายการที่กลับยอดแล้วแก้ไขไม่ได้" : "แก้ไขรายการ" })}${button("reverse-transaction", "กลับรายการ", { id: t.id, icon: "return", className: "small quiet undo", disabled: busy || locked, title: locked ? "กลับรายการได้ครั้งเดียว" : "กลับรายการ" })}</div></td></tr>`;
        })
        .join("")}</tbody>
    </table></div>`;
}

function listControls(state) {
  const {
    drillGroup,
    drillType,
    drillCategory,
    entryStatus,
    sortOrder,
    ledger,
  } = state;
  const groups =
    drillType === "transfer" ? [] : groupedCats(ledger.categories, drillType);
  const select = (id, label, options, value, disable = false) =>
    `<select id="${id}" aria-label="${label}"${disabled(disable)}>${options.map(([key, name]) => `<option value="${e(key)}"${selected(value === key)}>${e(name)}</option>`).join("")}</select>`;
  const advanced =
    state.amountMin != null || state.amountMax != null || entryStatus;
  return `<div class="list-controls">
    <div class="list-options">
      ${segment("list-mode", { all: "ทั้งหมด", income: "รายรับ", expense: "รายจ่าย", transfer: "โอนเงิน" }, drillType || "all", "ประเภทรายการ")}
      <label class="search-field">${icon("search")}<input id="transaction-search" aria-label="ค้นหารายการ" type="search" autocomplete="off" value="${e(state.search)}" placeholder="ค้นหารายการ บัญชี หรือเลขอ้างอิง"></label>
      ${select(
        "entry-sort",
        "เรียงรายการ",
        [
          ["", "ล่าสุดก่อน"],
          ["oldest", "เก่าสุดก่อน"],
          ["largest", "ยอดมากไปน้อย"],
          ["smallest", "ยอดน้อยไปมาก"],
        ],
        sortOrder,
      )}
    </div>
    <div class="list-options secondary">
      ${select("entry-group", "หมวดหลัก", [["", "ทุกหมวดหลัก"], ...groups.map(([name]) => [name, name])], drillGroup, !groups.length)}
      ${select("entry-category", "หมวดย่อย", [["", "ทุกหมวดย่อย"], ...groups.filter(([name]) => !drillGroup || name === drillGroup).flatMap(([, cs]) => cs.map((c) => [c.id, c.name]))], drillCategory, !groups.length)}
      <details class="popup refine"><summary class="button">${icon("funnel")}จำนวนเงินและสถานะ${advanced ? " •" : ""}${icon("down")}</summary>
        <form class="drop-panel" id="limits"><h3>กรองตามยอดต่อรายการ</h3>
          <div class="limit-row"><label>ต่ำสุด (บาท)<input type="text" name="min" inputmode="decimal" placeholder="0.00" value="${state.amountMin == null ? "" : amountInput(state.amountMin)}"></label>
          <label>สูงสุด (บาท)<input type="text" name="max" placeholder="ไม่จำกัด" inputmode="decimal" value="${state.amountMax == null ? "" : amountInput(state.amountMax)}"></label></div>
          <label>สถานะ${select(
            "entry-status",
            "สถานะรายการ",
            [
              ["", "ทุกสถานะ"],
              ["regular", "รายการปกติ"],
              ["reversed", "รายการที่ถูกยกเลิก"],
              ["reversal", "รายการกลับยอด"],
            ],
            entryStatus,
          )}</label>
          <span class="form-error" role="alert"></span><button class="button primary" type="submit">ใช้ตัวกรอง</button>
        </form></details>
        ${hasEntryFilters(state) ? button("clear-drill", "ล้างตัวกรองรายการ", { icon: "close", className: "quiet" }) : ""}
    </div>
    ${advanced ? `<p class="active-limits">${[state.amountMin != null ? "ตั้งแต่ " + currency(state.amountMin) + " บาท" : "", state.amountMax != null ? "ไม่เกิน " + currency(state.amountMax) + " บาท" : "", { regular: "เฉพาะรายการปกติ", reversed: "รายการที่ถูกยกเลิก", reversal: "รายการกลับยอด" }[entryStatus]].filter(Boolean).join(" · ")}</p>` : ""}
  </div>`;
}

function transactionsView(state) {
  if (state.summaryError)
    return `<section class="card">${empty("ยังแสดงรายการไม่ได้", "กรุณาเลือกวันที่ที่บัญชีมีข้อมูล", button("period", "ดูช่วงที่มีข้อมูล", { id: "all", icon: "calendar" }))}</section>`;
  const rows = matchingRows(state);
  let t;
  try {
    t = listTotals(rows);
  } catch (error) {
    return (
      listControls(state) +
      `<p class="notice error" role="alert">${e(error.message)}</p>`
    );
  }
  const amountCards = [
    ["income", "รายรับ"],
    ["expense", "รายจ่าย"],
    ["transfer", "เงินโอน"],
    ["net", "รายรับหักรายจ่าย"],
  ];
  const totals = amountCards
    .map(
      ([
        k,
        label,
      ]) => `<div class="mini-kpi ${k}"><span class="glyph">${icon(k)}</span><div><span>${label}</span><strong class="numeric">฿${currency(t[k])}</strong>
  <small>${k === "net" ? "ไม่รวมเงินโอน" : t.counts[k].toLocaleString("th-TH") + " รายการ"}</small></div></div>`,
    )
    .join("");
  return `<div class="ledger-view">${state.returnFilter ? `<div class="drill-return">${button("back-dashboard", "กลับภาพรวมเดิม", { className: "link", icon: "arrow" })}<span>${e(state.drillCategory ? categoryName(state.ledger, state.drillCategory) : state.drillGroup || types[state.drillType] || "ทุกรายการ")}</span></div>` : ""}
    <section class="card list-toolbar">${listControls(state)}
      <div class="tx-metrics" aria-label="ยอดรวมตามตัวกรอง">${totals}</div>
    </section>
    <section class="card tx-grid">
      <header class="panel-top"><h2>รายละเอียดรายการ</h2><span class="muted" role="status">แสดง ${rows.length.toLocaleString("th-TH")} จาก ${state.summary.transactions.length.toLocaleString("th-TH")} รายการ</span></header>
      ${transactionTable(state, rows)}
      <p class="helper card-footnote">เครื่องหมาย + คือเงินเข้า และ − คือเงินออก เมื่อดูทุกบัญชี ยอดโอนจะแสดงโดยไม่มีเครื่องหมาย</p>
    </section></div>`;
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
  return `<section class="card"><div class="card-heading"><div><p class="section-kicker">จัดการยอดตั้งต้น</p><h2>บัญชีของทีม</h2><p class="helper">ยอดถึง ${e(dateText(state.filter?.end))} · หน่วยบาท · แสดงทุกบัญชี</p></div>${button("add-wallet", "เพิ่มบัญชี", { icon: "plus", className: "primary", disabled: state.busy })}</div>${
    state.ledger.wallets.length
      ? `<div class="wallet-card-grid">${state.ledger.wallets
          .map((wallet) => {
            const balance = balances.get(wallet.id);
            return `<article class="wallet-card"><div class="wallet-card-top"><span class="wallet-glyph">${icon("wallets")}</span>${wallet.archived ? badge("หยุดใช้", "muted") : badge("THB")}</div><h3>${e(wallet.name)}</h3>${balance?.error || !Number.isSafeInteger(balance?.value) ? `<p class="wallet-balance unavailable">ยังคำนวณไม่ได้</p><p class="helper coverage-note">${e(balance?.error || "ไม่พบยอดสำหรับช่วงนี้")}</p>` : `<p class="wallet-balance numeric">${currency(balance.value)}<span>บาท</span></p>`}<p class="helper">ยอดเริ่มต้น ${currency(wallet.openingSatang)} บาท<br>มีผล ${e(dateText(wallet.openingDate))}</p><div class="wallet-card-footer">${button("edit-wallet", "แก้ไขบัญชี", { id: wallet.id, icon: "edit", className: "quiet", disabled: state.busy })}</div></article>`;
          })
          .join("")}</div>`
      : empty(
          "สร้างบัญชีแรกของทีม",
          "ตั้งชื่อและยอดเริ่มต้นพร้อมวันที่ ก่อนบันทึกรายรับรายจ่าย",
        )
  }<div class="inline-note">${icon("guide")}<p>บันทึกรายการได้ตั้งแต่วันเริ่มต้นของบัญชี การแก้ยอดยกมาจะเปลี่ยนยอดคงเหลือย้อนหลัง</p></div></section>`;
}

function groupedCats(categories, type) {
  const groups = new Map();
  for (const c of categories) {
    if (type && type !== c.type) continue;
    const group = groupOf(c);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(c);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b, "th"))
    .map(([name, items]) => [
      name,
      items.sort((a, b) => a.name.localeCompare(b.name, "th")),
    ]);
}
function categoryGlyph(c) {
  const key = c ? iconOf(c) : "transfer";
  return `<span class="cat-symbol symbol-${key}" aria-hidden="true">${icon(key)}</span>`;
}
function categoryOptions(categories, current) {
  return ["income", "expense"]
    .map((type) =>
      groupedCats(categories, type)
        .map(
          ([group, items]) =>
            `<optgroup label="${e(group)}" data-kind="${type}">${items.map((c) => `<option value="${e(c.id)}" data-category-type="${type}"${selected(current === c.id)}>${e(c.name)}</option>`).join("")}</optgroup>`,
        )
        .join(""),
    )
    .join("");
}

function categoriesView(state) {
  const { ledger, busy } = state;
  const type = state.manageType || "expense";
  const groups = groupedCats(ledger.categories, type);
  const counts = new Map();
  for (const t of ledger.transactions)
    counts.set(t.categoryId, (counts.get(t.categoryId) || 0) + 1);
  return `<section class="card categories">
    <header class="category-toolbar">${segment("manage-mode", { expense: "รายจ่าย", income: "รายรับ" }, type, "ประเภทหมวดหมู่")}
    <span class="muted">${groups.length} หมวดหลัก · ${groups.reduce((sum, [, list]) => sum + list.length, 0)} หมวดย่อย</span>
    ${button("new-group", "เพิ่มหมวดหลัก", { icon: "plus", className: "primary", disabled: busy })}</header>
    ${
      groups.length
        ? `<div class="cat-grid">${groups
            .map(
              ([name, list]) => `<article class="group-card">
      <header>${categoryGlyph(list[0])}<h2>${e(name)}</h2>
      <button type="button" class="icon-button" aria-label="เปลี่ยนชื่อหมวด ${e(name)}" title="เปลี่ยนชื่อหมวดหลัก" data-action="rename-group" data-id="${e(name)}"${disabled(busy)}>${icon("edit")}</button></header>
      <ul>${list.map((c) => `<li><button type="button" class="category-row" data-action="edit-category" data-id="${e(c.id)}" title="แก้ไขหมวดย่อย"${disabled(busy)}>${categoryGlyph(c)}<span>${e(c.name)}${c.archived ? badge("หยุดใช้", "muted") : ""}</span><small>${counts.get(c.id) || 0} รายการ</small>${icon("edit")}</button></li>`).join("")}</ul>
      ${button("add-category", "เพิ่มหมวดย่อย", { icon: "plus", className: "link", id: name, disabled: busy })}
    </article>`,
            )
            .join("")}</div>`
        : empty(
            "ยังไม่มีหมวด" + types[type],
            "กดเพิ่มหมวดหลัก แล้วตั้งชื่อหมวดย่อยแรก",
          )
    }
    <p class="helper card-footnote">จำนวนรายการนับจากประวัติทั้งหมดของแต่ละหมวดย่อย เมื่อเปลี่ยนชื่อหรือย้ายหมวด รายงานย้อนหลังจะแสดงตามหมวดใหม่</p>
  </section>`;
}
function categoryEditor(ledger, data) {
  const current = data.type || "expense",
    editing = !!data.id;
  const main = editing ? groupOf(data) : data.group || "";
  const selectedIcon = editing ? iconOf(data) : data.icon || "other";
  const typeOptions = `<select id="category-type" name="type">${["expense", "income"].map((t) => `<option value="${t}"${selected(t === current)}>${types[t]}</option>`).join("")}</select>`;
  const groupList = `<datalist id="main-groups">${groupedCats(
    ledger.categories,
    current,
  )
    .map(([g]) => `<option value="${e(g)}"></option>`)
    .join("")}</datalist>`;
  return dialogShell(
    editing
      ? "แก้ไขหมวดย่อย"
      : data.createGroup
        ? "เพิ่มหมวดหลัก"
        : "เพิ่มหมวดย่อย",
    data.createGroup
      ? "ตั้งชื่อหมวดหลักและเพิ่มหมวดย่อยแรกเพื่อเริ่มใช้งาน"
      : "เลือกหมวดหลักที่มีอยู่หรือพิมพ์ชื่อใหม่",
    `<form id="category-form"><input type="hidden" name="id" value="${e(data.id)}"><div class="form-grid">
      <label>ประเภท${typeOptions}</label>
      <label>หมวดหลัก<input list="main-groups" name="group" maxlength="100" required value="${e(main)}" autocomplete="off" placeholder="เช่น อาหารและเครื่องดื่ม">${groupList}</label>
      <label class="form-full" for="category-name">ชื่อหมวดย่อย<input id="category-name" name="name" value="${e(data.name)}" maxlength="100" required placeholder="เช่น ค่าอาหารกลางวัน"></label>
      <fieldset class="form-full icon-select"><legend>ไอคอนหมวดย่อย</legend>${Object.entries(
        ICON_LABELS,
      )
        .map(
          ([key, label]) =>
            `<label title="${e(label)}"><input class="sr-only" type="radio" name="icon" value="${key}"${key === selectedIcon ? " checked" : ""}><span>${icon(key)}<small>${e(label)}</small></span></label>`,
        )
        .join("")}</fieldset>
    </div>${dialogFooter()}</form>`,
  );
}

function historyValue(value, ledger) {
  if (value == null) return "ไม่มีข้อมูล";
  if (typeof value !== "object") return String(value);
  const fields = [];
  if (value.group) fields.push(value.group);
  if (value.name) fields.push(value.name);
  if (value.icon && ICON_LABELS[value.icon])
    fields.push("ไอคอน" + ICON_LABELS[value.icon]);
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
    "transaction.import": "นำเข้ารายการ",
    "transaction.add": "เพิ่มรายการ",
    "transaction.edit": "แก้ไขรายการ",
    "transaction.reverse": "กลับรายการ",
    "wallet.add": "เพิ่มบัญชี",
    "wallet.edit": "แก้ไขบัญชี",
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
    saveWallet: "บันทึกบัญชี",
    saveCategory: "บันทึกหมวด",
    "transaction:add": "เพิ่มรายการ",
    "transaction:edit": "แก้ไขรายการ",
    "transaction:reverse": "กลับรายการ",
    "wallet:save": "บันทึกบัญชี",
    "category:save": "บันทึกหมวด",
  };
  const changes = [...state.ledger.changes].sort((a, b) =>
    String(b.at).localeCompare(String(a.at)),
  );
  return `<section class="card"><div class="card-heading"><div><p class="section-kicker">ตรวจสอบย้อนหลัง</p><h2>รายการที่มีการเปลี่ยนแปลง</h2></div>${badge(changes.length.toLocaleString("th-TH") + " เหตุการณ์")}</div><div class="inline-note">${icon("guide")}<p>ชื่อผู้บันทึกเป็นชื่อที่กรอกเอง ไม่ได้ยืนยันตัวตน หน้านี้แสดงเฉพาะการเปลี่ยนแปลงที่ทำผ่านแอป หากแก้ไขใน Excel โปรดดูประวัติเวอร์ชันใน OneDrive</p></div>${changes.length ? `<ol class="history-list">${changes.map((change) => `<li><div class="history-marker" aria-hidden="true"></div><div class="history-entry"><div class="history-entry-heading"><h3>${e(actions[change.action] || "เปลี่ยนแปลงข้อมูล")}</h3><time>${e(timeText(change.at))}</time></div><p class="history-actor">${e(change.actor || "ไม่ระบุผู้บันทึก")}</p>${change.reason ? `<p class="history-reason">${e(change.reason)}</p>` : ""}<details><summary>ดูรายละเอียดการเปลี่ยนแปลง</summary><dl class="history-diff"><div><dt>ก่อน</dt><dd>${e(historyValue(change.before, state.ledger))}</dd></div><div><dt>หลัง</dt><dd>${e(historyValue(change.after, state.ledger))}</dd></div></dl></details></div></li>`).join("")}</ol>` : empty("ยังไม่มีประวัติการเปลี่ยนแปลง", "เมื่อบันทึกรายการ บัญชี หรือหมวดผ่านแอป จะแสดงประวัติที่นี่")}</section>`;
}

function guideView() {
  const steps = [
    [
      "เปิดสมุดบัญชีของทีม",
      "หน้าแรกจะแสดงข้อมูลตัวอย่าง เปิดไฟล์ HTML ด้วย Edge หรือ Chrome แล้วกด “เปิดไฟล์ Excel” เลือกสมุดบัญชี Mirai จากโฟลเดอร์ OneDrive ของทีม",
    ],
    [
      "ตกลงกันก่อนว่าใครจะเป็นคนแก้ไข",
      "แก้ไขทีละคนและเปิดสมุดบัญชีทีละโปรแกรม รอให้ OneDrive ซิงก์เสร็จก่อนเริ่มงานและก่อนส่งต่อ แอปตรวจได้เฉพาะไฟล์ในเครื่องของคุณ",
    ],
    [
      "บันทึกรายรับ รายจ่าย หรือเงินโอน",
      "กรอกชื่อผู้บันทึก เลือกบัญชี วันที่ และจำนวนเงิน สำหรับรายรับและรายจ่ายให้เลือกหมวดย่อย ส่วนการโอนให้เลือกบัญชีปลายทาง",
    ],
    [
      "จัดหมวดหมู่ให้ตรงกับงาน",
      "เพิ่มหมวดหลักพร้อมหมวดย่อยแรก หรือกดเพิ่มหมวดย่อยในหมวดที่มีอยู่ เลือกไอคอนให้จำง่าย เมื่อย้ายหมวดย่อย รายงานย้อนหลังจะอัปเดตตามไปด้วย",
    ],
    [
      "บันทึกลงไฟล์",
      "เมื่อบันทึกแบบฟอร์มแล้ว ให้กด “บันทึกลง Excel” อีกครั้งก่อนปิดแอป หากมีคนแก้ไฟล์ระหว่างที่คุณทำงาน ให้ดาวน์โหลดสำเนาร่างจากเมนูไฟล์ แล้วตรวจสอบกับทีมก่อนเปิดไฟล์ล่าสุด",
    ],
    [
      "ตรวจสอบยอดและส่งออกรายงาน",
      "เลือกบัญชีและช่วงเวลา กดหมวดหรือจุดบนกราฟเพื่อดูรายการ จากเมนูส่งออก เลือก “สรุปสำหรับผู้บริหาร” เพื่อบันทึกภาพรวมพร้อมกราฟ หรือเลือก Excel และรายงานฉบับเต็มเมื่อต้องการรายละเอียด",
    ],
  ];
  return `<section class="card guide-card"><div class="card-heading"><h2>เริ่มใช้งาน Mirai</h2></div><ol class="guide-steps">${steps.map(([title, desc], i) => `<li><span class="guide-number">0${i + 1}</span><div><h3>${title}</h3><p>${desc}</p></div></li>`).join("")}</ol><div class="guide-grid">
  <article><h3>การกลับรายการ</h3><p>ระบบเก็บรายการเดิมไว้และหักล้างยอดในวันที่เลือก กลับรายการได้ครั้งเดียว หลังจากนั้นจะแก้ไขทั้งสองรายการไม่ได้</p></article>
  <article><h3>การเปรียบเทียบ</h3><p>ถ้าเลือกเต็มเดือน ระบบจะเทียบกับจำนวนเดือนก่อนหน้าเท่ากัน ถ้าเลือกช่วงอื่นจะใช้จำนวนวันเท่ากัน ระบบจะแสดงผลเมื่อมีข้อมูลครบช่วงที่ใช้เทียบ</p></article>
  <article><h3>การเก็บข้อมูล</h3><p>แอปอ่านและเขียนไฟล์ในเครื่อง OneDrive จัดการการซิงก์แยกต่างหาก ควรสำรองไฟล์ก่อนแก้ไขใน Excel</p></article>
  </div></section>`;
}

function fileTools(state) {
  const busy = state.busy,
    demo = state.mode === "demo";
  return `<header class="workspace-bar">
    <div class="source">${demo ? `${badge("ข้อมูลตัวอย่าง", "gold")}<span>เลือกไฟล์ Excel เพื่อดูข้อมูลของทีม</span>` : `${icon("file")}<strong title="${e(state.fileName)}">${e(state.fileName || "สมุดบัญชีใหม่")}</strong>${state.dirty ? badge("รอบันทึก", "warning") : ""}`}${busy ? '<span role="status" class="busy-status"><i></i>กำลังดำเนินการ…</span>' : ""}</div>
    <div class="file-tools"><button type="button" class="icon-button theme-button" data-action="theme" aria-pressed="${state.theme === "dark"}" aria-label="โหมดมืด" title="${state.theme === "dark" ? "เปลี่ยนเป็นโหมดสว่าง" : "เปลี่ยนเป็นโหมดมืด"}">${icon(state.theme === "dark" ? "sun" : "moon")}</button>
    ${demo ? button("new", "สร้างสมุดบัญชี", { icon: "plus", className: "quiet", disabled: busy }) : `<label class="actor">${icon("user")}<input id="actor" aria-label="ชื่อผู้บันทึก" placeholder="ชื่อผู้บันทึก" value="${e(state.actor)}" maxlength="100" autocomplete="off"${disabled(busy)}></label>${button("save", "บันทึกลง Excel", { icon: "save", className: "primary", disabled: busy || !state.dirty })}`}
    ${demo ? button("open", "เปิดไฟล์ Excel", { icon: "folder", className: "primary", disabled: busy }) : `<details class="popup"><summary class="button">${icon("folder")}ไฟล์ ${icon("down")}</summary><div class="drop-panel actions">${button("open", "เปิดไฟล์ Excel", { icon: "folder", disabled: busy })}${button("reload", "โหลดไฟล์ล่าสุด", { icon: "reload", disabled: busy || state.newBook })}${button("new", "สร้างสมุดบัญชี", { icon: "plus", disabled: busy })}${state.dirty ? button("copy-draft", "ดาวน์โหลดสำเนาร่าง", { icon: "download", disabled: busy }) : ""}${button("close-file", "ปิดสมุดบัญชี", { icon: "close", disabled: busy })}</div></details>`}
    </div></header>`;
}
function exportActions(state) {
  const locked = state.busy || !!state.summaryError;
  return `<details class="popup export"><summary class="button">${icon("download")}ส่งออก${icon("down")}</summary>
    <div class="drop-panel actions">
      ${button("briefing", "สรุปสำหรับผู้บริหาร", { icon: "summary", className: "brief-action", disabled: locked || !state.ledger.wallets.length })}
      <small>ภาพรวมพร้อมกราฟ · PDF หรือ PNG</small>
      <hr>
      ${button("export-excel", "รายงาน Excel", { icon: "file", disabled: locked })}
      ${button("export-pdf", "พิมพ์รายงานฉบับเต็ม", { icon: "print", disabled: locked })}
      <p>รวมทุกรายการของบัญชีและช่วงวันที่ที่เลือก แม้จะค้นหาหรือกรองรายการเพิ่มเติม</p>
    </div></details>`;
}
function sidebar(view, state) {
  const nav = Object.entries(views)
    .map(
      ([key, label]) =>
        `<button type="button" data-view="${key}" class="nav-item"${key === view ? ' aria-current="page"' : ""}>${icon(key)}<span>${e(label)}</span></button>`,
    )
    .join("");
  return `<aside class="sidebar"><div class="brand">
    <svg viewBox="0 0 46 48" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-width="3.4"><path stroke="#efc46d" d="M41 13 23 3 5 13v22l18 10 18-10"/><path stroke="#fff" d="m34 17-11-6-11 6v14l11 6 11-6"/><path stroke="#efc46d" d="m21 22 7 4 14-11M21 28l7 4 14-11"/></svg>
    <span>CIBX<small>ACCOUNTING</small></span></div>
    <div class="side-heading">เมนูหลัก</div><nav aria-label="เมนูหลัก">${nav}</nav>
    <button type="button" class="nav-item nav-brief" data-action="briefing" ${disabled(!state.ledger.wallets.length || !!state.summaryError || state.busy)}>${icon("summary")}<span>สรุปผู้บริหาร</span></button><div class="side-bottom">${icon("shield")}<div><b>ทำงานออฟไลน์</b><small>แก้ไขไฟล์ทีละคน</small></div></div>
    <div class="version"><span>MIRAI</span><i></i>THB</div></aside>`;
}
export function renderApp(state) {
  const view = Object.hasOwn(views, state.view) ? state.view : "dashboard";
  const report = ["dashboard", "transactions"].includes(view);
  const content = {
    guide: guideView,
    transactions: transactionsView,
    wallets: walletsView,
    categories: categoriesView,
    history: historyView,
    dashboard,
  }[view];
  return `<a class="skip-link" href="#main">ข้ามไปเนื้อหาหลัก</a><div class="app-layout">
    ${sidebar(view, state)}
    <div class="app-workspace">${fileTools(state)}<main id="main" tabindex="-1" aria-busy="${Boolean(state.busy)}">
      ${messageHtml(state)}
      <div class="page-head"><h1>${e(views[view])}</h1><div class="page-actions">
      ${report || view === "wallets" ? filterForm(state) : ""}
      ${report ? exportActions(state) + button("add-transaction", "เพิ่มรายการ", { className: "primary", icon: "plus", disabled: state.busy || !state.ledger.wallets.some((w) => !w.archived) }) : ""}
      </div></div>
      ${content(state)}
      <footer class="workspace-footer"><strong>CIBX Accounting · Mirai</strong><span>หน่วยบาท · รอให้ OneDrive ซิงก์เสร็จก่อนส่งต่อ</span></footer>
    </main></div></div>`;
}

function dialogShell(title, subtitle, contents) {
  return `<div class="dialog-heading"><div><p class="section-kicker">CIBX Accounting</p><h2 id="dialog-title">${e(title)}</h2><p>${e(subtitle)}</p></div><button type="button" class="icon-button" data-action="close-dialog" aria-label="ปิดหน้าต่าง">${icon("close")}</button></div><div id="dialog-error" class="dialog-error" role="alert" tabindex="-1" hidden></div>${contents}`;
}
const dialogFooter = (text = "บันทึกร่าง", locked = false) =>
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
      `<option value="">เลือกบัญชี</option>${ledger.wallets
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
      "ระบุวันที่ บัญชี และจำนวนเงิน",
      `<form id="transaction-form"><input type="hidden" name="id" value="${e(data.id || "")}">${locked ? '<div class="inline-note warning">รายการกลับและต้นฉบับที่กลับแล้วแก้ไขไม่ได้ ประวัติและผลทางการเงินยังคงอยู่</div>' : ""}<fieldset class="form-grid"${disabled(locked)}><legend class="sr-only">ข้อมูลรายการ</legend><label for="transaction-type">ประเภทรายการ<select id="transaction-type" name="type">${Object.entries(
        types,
      )
        .map(
          ([value, label]) =>
            `<option value="${value}"${selected(type === value)}>${label}</option>`,
        )
        .join(
          "",
        )}</select></label><label for="transaction-date">วันที่รายการ<input id="transaction-date" name="date" type="date" value="${e(data.date || today())}" required><small>ตัวเลือกวันที่อาจแสดง ค.ศ. ตามเบราว์เซอร์</small></label><label class="form-full amount-field" for="transaction-amount">จำนวนเงิน · บาท<input id="transaction-amount" name="amount" type="text" inputmode="decimal" value="${editing ? e(amountInput(data.amountSatang)) : ""}" placeholder="0.00" autocomplete="off" required></label><label for="transaction-wallet">บัญชี<select id="transaction-wallet" name="walletId" required>${walletOptions(data.walletId)}</select></label><label for="transaction-to-wallet" data-field-group="transfer">บัญชีปลายทาง<select id="transaction-to-wallet" name="toWalletId" required>${walletOptions(data.toWalletId)}</select></label><label class="form-full" for="transaction-category" data-field-group="category">หมวดหมู่<select id="transaction-category" name="categoryId" required><option value="">เลือกหมวดย่อย</option>${categoryOptions(categories, data.categoryId)}
</select></label><label class="form-full" for="transaction-description">รายละเอียด<input id="transaction-description" name="description" maxlength="1000" value="${e(data.description || "")}" placeholder="เช่น ค่าใช้จ่ายสำหรับงานของทีม"></label><label class="form-full" for="transaction-reference">เลขอ้างอิง <span class="optional">ไม่บังคับ</span><input id="transaction-reference" name="reference" maxlength="200" value="${e(data.reference || "")}"></label>${editing ? `<label class="form-full" for="transaction-reason">เหตุผลที่แก้ไข<input id="transaction-reason" name="reason" maxlength="1000" required placeholder="ระบุเหตุผลสำหรับประวัติ"></label>` : '<input type="hidden" name="reason" value="">'}</fieldset><p class="helper form-note">การโอนต้องเลือกสองบัญชีต่างกัน และไม่นับเป็นรายรับหรือรายจ่าย</p>${dialogFooter("บันทึกร่าง", locked)}</form>`,
    );
  }
  if (kind === "wallet")
    return dialogShell(
      editing ? "แก้ไขบัญชี" : "เพิ่มบัญชี",
      "ระบุชื่อบัญชีและยอดยกมาเป็นเงินบาท",
      `<form id="wallet-form"><input type="hidden" name="id" value="${e(data.id || "")}"><div class="form-grid"><label class="form-full" for="wallet-name">ชื่อบัญชี<input id="wallet-name" name="name" value="${e(data.name || "")}" maxlength="100" required placeholder="ตั้งชื่อให้ทีมจำได้"></label><label for="wallet-opening">ยอดเริ่มต้น · บาท<input id="wallet-opening" name="opening" type="text" inputmode="decimal" value="${e(amountInput(data.openingSatang))}" required></label><label for="wallet-opening-date">วันที่เริ่มนับยอด<input id="wallet-opening-date" name="openingDate" type="date" value="${e(data.openingDate || today())}" required></label></div><div class="inline-note">${icon("guide")}<p>ยอดยกมาคือเงินคงเหลือก่อนรายการแรกของวันที่เริ่มใช้บัญชี</p></div>${dialogFooter()}</form>`,
    );
  if (kind === "category") return categoryEditor(ledger, data);
  if (kind === "group")
    return dialogShell(
      "เปลี่ยนชื่อหมวดหลัก",
      "หมวดย่อยทั้งหมดจะย้ายไปอยู่ภายใต้ชื่อใหม่",
      `<form id="group-form"><input name="type" type="hidden" value="${e(data.type)}"><input name="old" type="hidden" value="${e(data.group)}"><div class="form-grid"><label class="form-full">ชื่อหมวดหลัก<input name="group" required maxlength="100" value="${e(data.group)}"></label></div>${dialogFooter()}</form>`,
    );
  if (kind === "reversal") {
    const locked = !editing || isLocked(ledger, data);
    return dialogShell(
      "กลับรายการ",
      "ระบบจะเก็บรายการเดิมและลงยอดหักล้างในวันที่เลือก",
      `<form id="reversal-form"><input type="hidden" name="id" value="${e(data.id || "")}"><div class="reversal-summary"><span>${badge(types[data.type] || "รายการ", data.type)}</span><h3>${e(data.description || "รายการที่เลือก")}</h3><p class="numeric">${currency(data.amountSatang)} <span>บาท</span></p><small>${e(dateText(data.date))} · ${e(walletName(ledger, data.walletId))}</small></div><div class="form-grid"><label class="form-full" for="reversal-date">วันที่กลับรายการ<input id="reversal-date" name="date" type="date" value="${e(today())}" required></label><label class="form-full" for="reversal-reason">เหตุผล<input id="reversal-reason" name="reason" maxlength="1000" required placeholder="เหตุใดจึงต้องกลับรายการนี้"></label></div><div class="inline-note warning">${icon("guide")}<p>${locked ? "รายการนี้กลับซ้ำไม่ได้ และรายการกลับไม่สามารถแก้ไขได้" : "กลับได้ครั้งเดียว หลังยืนยันทั้งต้นฉบับและรายการกลับจะแก้ไขไม่ได้ ตรวจวันที่และเหตุผลให้ถูกต้อง"}</p></div>${dialogFooter("ยืนยันการกลับรายการ", locked)}</form>`,
    );
  }
  return dialogShell(
    "ไม่พบแบบฟอร์ม",
    "ปิดหน้าต่างแล้วลองใหม่",
    button("close-dialog", "ปิดหน้าต่าง"),
  );
}
