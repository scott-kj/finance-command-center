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
  transactions: "รายการรับ–จ่าย",
  wallets: "บัญชี",
  categories: "หมวดหมู่",
  history: "ประวัติการแก้ไข",
  guide: "วิธีใช้งาน",
};
const icons = {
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
        <h3>ช่วงเวลารายงาน</h3>
        <div class="presets">${[
          ["all", "เต็มช่วง"],
          ["6", "6 เดือน"],
          ["3", "3 เดือน"],
          ["1", "เดือนล่าสุด"],
        ]
          .map(([id, label]) => button("period", label, { id, disabled: busy }))
          .join("")}</div>
        <p class="helper">นับย้อนหลังจากเดือนที่มีรายการล่าสุด ภายในช่วงที่บัญชีมีข้อมูล</p>
        <form id="month-form"><label>เลือกเดือน<input type="month" name="month" required min="1900-01" max="9999-12" value="${e(filter.end.slice(0, 7))}"></label><button class="button"${locked}>ดูรายเดือน</button></form>
        <form id="filter-form">
          <label>ตั้งแต่วันที่<input type="date" name="start" required min="1900-01-01" max="9999-12-31" value="${e(filter.start)}"></label>
          <label>ถึงวันที่<input type="date" name="end" required min="1900-01-01" max="9999-12-31" value="${e(filter.end)}"></label>
          <button class="button primary"${locked}>ใช้ช่วงวันที่</button>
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
  return `<section class="card mix"><div class="panel-top"><h2>สัดส่วนรับ–จ่าย</h2><span class="muted">ไม่รวมโอน</span></div>
    <div class="donut"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="83" fill="none" stroke="#edf1f8" stroke-width="21"/>${valid ? arc(1 - share, 0, "var(--blue)") + arc(share, 1 - share, "var(--amber)") : ""}</svg>
    <div>${valid ? `<strong>${pct(share)}</strong><span>จ่ายต่อยอดรวม</span>` : `<span>${s.income < 0 || s.expense < 0 ? "มียอดติดลบ" : "ไม่มียอดสุทธิ"}</span>`}</div></div>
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
  return `<section class="card trend"><div class="panel-top"><h2>แนวโน้มการเงิน</h2>${segment("chart-mode", { flow: "รับ–จ่าย", balance: "คงเหลือ", table: "ตาราง" }, chartMode, "มุมมองแนวโน้ม")}</div>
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
  return `<section class="card movement"><div class="panel-top"><h2>การเคลื่อนไหวรายบัญชี</h2><div class="movement-tools">${a.transferCount ? button("drill-type", `โอน ${a.transferCount} รายการ`, { id: "transfer", icon: "transfer", className: "link" }) : ""}<span class="muted">${s.wallets.length} บัญชี · บาท</span></div></div>
    <div class="table-scroll" role="region" aria-label="ยอดแยกบัญชี หน่วยบาท" tabindex="0"><table><thead><tr><th>บัญชี</th>${["ยกมา", "รายรับ", "รายจ่าย", "โอนเข้า", "โอนออก", "คงเหลือ"].map((t) => `<th scope="col" class="numeric">${t}</th>`).join("")}</tr></thead><tbody>${s.wallets.map(row).join("")}</tbody>${s.wallets.length > 1 ? `<tfoot>${row(s)}</tfoot>` : ""}</table></div></section>`;
}

function ranking({ categoryMode = "expense", summary }, a) {
  const rows = a[categoryMode + "Categories"],
    total = summary[categoryMode];
  const valid = total > 0 && rows.every((r) => r.amount >= 0);
  return `<section class="card ranking"><div class="panel-top"><h2>สัดส่วนตามหมวด</h2>${segment("category-mode", { expense: "รายจ่าย", income: "รายรับ" }, categoryMode, "เลือกประเภทหมวด")}</div>
    ${rows.length ? `<div class="rank-list ${categoryMode}">${rows.map((r) => `<button type="button" data-action="drill-category" data-id="${e(r.id)}"><span>${e(r.name)}</span><b class="numeric">฿${currency(r.amount)}</b><strong>${valid ? pct(r.amount / total) : "—"}</strong>${valid ? `<i><i style="width:${(100 * r.amount) / total}%"></i></i>` : ""}</button>`).join("")}</div>${valid ? "" : '<p class="helper inside">งวดนี้มียอดสุทธิเป็นศูนย์หรือมีหมวดติดลบ จึงแสดงเฉพาะจำนวนเงิน</p>'}` : empty("ยังไม่มี" + types[categoryMode], "เลือกช่วงเวลาหรือบัญชีอื่นเพื่อดูสัดส่วน")}
    </section>`;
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
      "ช่วงนี้ยังคำนวณยอดไม่ได้",
      "เลือกวันที่ให้ครอบคลุมฐานประวัติของทุกบัญชีที่เลือก",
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
    ${movement(s, a)}
    <div class="detail-row">${ranking(state, a)}<section class="card latest"><div class="panel-top"><h2>รายการล่าสุด</h2>${button("drill-type", `ดูทั้งหมด (${s.transactions.length})`, { className: "link", icon: "arrow" })}</div>
      ${
        s.transactions.length
          ? `<ul>${s.transactions
              .slice(0, 6)
              .map(
                (t) =>
                  `<li><span class="glyph ${t.type}">${icon(t.type)}</span><div><b>${e(t.description || categoryName(state.ledger, t.categoryId))}${t.reversalOf ? " · กลับรายการ" : ""}</b><small>${e(dateText(t.date))} · ${e(walletName(state.ledger, t.walletId))}${t.toWalletId ? " → " + e(walletName(state.ledger, t.toWalletId)) : ""}</small></div>${transactionAmount(t, state.filter.walletIds)}</li>`,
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

function transactionTable(state, rows, actions = true) {
  const assigned = new Set(
    state.ledger.changes
      .filter(
        (c) =>
          c.action === "transaction.import" &&
          c.reason?.includes("กำหนดให้ลงวันที่"),
      )
      .map((c) => c.entityId),
  );
  const ledger = state.ledger;
  if (!rows.length)
    return empty(
      "ไม่พบรายการในขอบเขตนี้",
      "ลองเปลี่ยนช่วงเวลา บัญชี หรือคำค้น หรือเริ่มบันทึกรายการใหม่",
      button("add-transaction", "เพิ่มรายการ", {
        icon: "plus",
        disabled: state.busy,
      }),
    );
  return `<div class="table-scroll ledger-table" tabindex="0" role="region" aria-label="ตารางรายการรับจ่าย เลื่อนดูข้อมูลได้"><table><caption class="sr-only">รายการในช่วงที่เลือก เครื่องหมายกลับรายการเป็นผลตรงข้ามรายการเดิม การโอนไม่ใช่รายรับหรือรายจ่าย</caption><thead><tr><th scope="col">วันที่</th><th scope="col">รายการ / หมวด</th><th scope="col">บัญชี</th><th scope="col">ประเภท</th><th scope="col" class="numeric">จำนวนเงิน · บาท</th>${actions ? '<th scope="col">จัดการ</th>' : ""}</tr></thead><tbody>${rows
    .map((transaction) => {
      const locked = isLocked(ledger, transaction);
      return `<tr><td class="date-cell">${e(dateText(transaction.date))}${assigned.has(transaction.id) ? '<small class="cell-secondary">กำหนดวันที่แทน</small>' : ""}</td><td><strong class="transaction-description">${e(transaction.description || types[transaction.type] || "รายการ")}</strong><small class="cell-secondary">${e(transaction.type === "transfer" ? "ไม่นับรายรับ–รายจ่าย" : categoryName(ledger, transaction.categoryId))}${transaction.reference ? ` · อ้างอิง ${e(transaction.reference)}` : ""}</small>${transaction.originalCategory ? `<small class="cell-secondary">ประเภทต้นทาง · ${e(transaction.originalCategory)}</small>` : ""}</td><td class="wallet-cell">${e(walletName(ledger, transaction.walletId))}${transaction.type === "transfer" ? `<span class="transfer-route">${icon("arrow")}${e(walletName(ledger, transaction.toWalletId))}</span>` : ""}</td><td>${badge(types[transaction.type] || transaction.type, transaction.type)}${transaction.reversalOf ? badge("กลับรายการ", "warning") : locked ? badge("มีรายการกลับ", "muted") : ""}</td><td class="numeric strong">${transactionAmount(transaction, state.filter.walletIds)}${transaction.reversalOf ? '<small class="cell-secondary">ผลตรงข้ามรายการเดิม</small>' : ""}</td>${actions ? `<td><div class="row-actions">${button("edit-transaction", "แก้ไข", { id: transaction.id, icon: "edit", className: "small", disabled: state.busy || locked, title: locked ? "รายการที่กลับแล้วและรายการกลับแก้ไขไม่ได้" : "แก้ไขรายการ" })}${button("reverse-transaction", "กลับรายการ", { id: transaction.id, className: "small quiet", disabled: state.busy || locked, title: locked ? "กลับรายการได้เพียงครั้งเดียว" : "บันทึกผลตรงข้ามโดยเก็บรายการเดิม" })}</div></td>` : ""}</tr>`;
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
      (t) =>
        (!state.drillType || t.type === state.drillType) &&
        (!state.drillCategory || t.categoryId === state.drillCategory),
    )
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
  return `<section class="card">${state.returnFilter ? `<div class="drill-return">${button("back-dashboard", "กลับภาพรวมเดิม", { className: "link", icon: "arrow" })}<strong>${e(state.drillCategory ? categoryName(state.ledger, state.drillCategory) : types[state.drillType] || "ทุกรายการ")}</strong>${state.drillType || state.drillCategory ? button("clear-drill", "ล้างตัวกรองรายการ", { icon: "close", className: "quiet" }) : ""}</div>` : ""}<div class="ledger-toolbar"><div><h2>รายการในช่วงที่เลือก</h2><p class="helper">${rows.length.toLocaleString("th-TH")} รายการ · ค้นหาเปลี่ยนเฉพาะรายการที่แสดง ไม่เปลี่ยนยอดรายงาน</p></div><label class="search-field" for="transaction-search"><span class="sr-only">ค้นหารายการ หมวด บัญชี หรือเลขอ้างอิง</span>${icon("search")}<input id="transaction-search" type="search" value="${e(state.search || "")}" placeholder="ค้นหารายการ หมวด หรืออ้างอิง" autocomplete="off"></label></div>${transactionTable(state, rows)}<p class="helper card-footnote">รายรับ + / รายจ่าย − · กลับรายการแสดงเครื่องหมายตรงข้าม · เมื่อดูบัญชีเดียว โอนเข้า + และโอนออก − เมื่อรวมสองฝั่งจะแสดงยอดโอนโดยไม่มีเครื่องหมาย ไม่นับโอนเป็นรายรับหรือรายจ่าย</p></section>`;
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
  return `<section class="card"><div class="card-heading"><div><p class="section-kicker">ตรวจสอบย้อนหลัง</p><h2>เก็บที่มาของการเปลี่ยนแปลง</h2></div>${badge(changes.length.toLocaleString("th-TH") + " เหตุการณ์")}</div><div class="inline-note">${icon("guide")}<p>ชื่อผู้บันทึกเป็นชื่อที่กรอกเอง ไม่ได้ยืนยันตัวตน ประวัตินี้เป็นการเปลี่ยนผ่านแอป การแก้ไฟล์ Excel โดยตรงอาจไม่มีประวัติระดับรายการ</p></div>${changes.length ? `<ol class="history-list">${changes.map((change) => `<li><div class="history-marker" aria-hidden="true"></div><div class="history-entry"><div class="history-entry-heading"><h3>${e(actions[change.action] || "เปลี่ยนแปลงข้อมูล")}</h3><time>${e(timeText(change.at))}</time></div><p class="history-actor">${e(change.actor || "ไม่ระบุผู้บันทึก")}</p>${change.reason ? `<p class="history-reason">${e(change.reason)}</p>` : ""}<details><summary>ดูรายละเอียดการเปลี่ยนแปลง</summary><dl class="history-diff"><div><dt>ก่อน</dt><dd>${e(historyValue(change.before, state.ledger))}</dd></div><div><dt>หลัง</dt><dd>${e(historyValue(change.after, state.ledger))}</dd></div></dl></details></div></li>`).join("")}</ol>` : empty("ยังไม่มีประวัติการเปลี่ยนแปลง", "เมื่อบันทึกรายการ บัญชี หรือหมวดผ่านแอป จะแสดงประวัติที่นี่")}</section>`;
}

function guideView() {
  const steps = [
    [
      "เปิดไฟล์ที่ถูกต้อง",
      "เมื่อเปิด HTML จะเห็นตัวอย่าง ให้กด “เปิดไฟล์ Excel” แล้วเลือกสมุดบัญชีของทีมใน Edge หรือ Chrome ทุกครั้ง รองรับไฟล์ตามแบบของ Mirai เท่านั้น ไฟล์ประวัติเก่าต้องจัดรูปแบบและตรวจวันที่ก่อนนำมาใช้",
    ],
    [
      "รับช่วงงานก่อนแก้ไข",
      "ตกลงกันให้แก้ทีละคน รวมทั้งการเปิดแก้ตรงใน Excel รอ OneDrive ซิงก์ก่อนรับช่วงและหลังส่งต่อ แอปตรวจได้เฉพาะไฟล์ในเครื่อง ไม่ทราบการแก้บนเครื่องอื่นที่ยังไม่ซิงก์",
    ],
    [
      "กรอกชื่อผู้บันทึก แล้วเริ่มทำงาน",
      "ชื่อใช้ประกอบประวัติและเป็นข้อมูลที่กรอกเอง เพิ่มบัญชีและหมวดก่อนบันทึกรายรับ–รายจ่าย การโอนต้องระบุต้นทางและปลายทางต่างกัน",
    ],
    [
      "บันทึกกลับไฟล์ให้เสร็จ",
      "การกดบันทึกในแบบฟอร์มเปลี่ยนข้อมูลในหน้าแอปก่อน ต้องกด “บันทึกลง Excel” เพื่อเขียนไฟล์ หากไฟล์เปลี่ยนจากที่เปิดไว้ แอปจะหยุดให้ตรวจสอบก่อน ไม่ควรปิดหน้าทั้งที่มีรายการค้าง",
    ],
    [
      "อ่านภาพรวมและตรวจที่มาของยอด",
      "เลือกวันที่และบัญชี กดที่จุดบนกราฟ ชื่อบัญชี ยอดรับจ่าย หรือหมวด เพื่อดูรายการที่เกี่ยวข้อง กดกลับภาพรวมเดิมเพื่อคืนตัวกรอง เปรียบเทียบงวดเต็มเดือนกับจำนวนเดือนก่อนหน้าเท่ากัน ส่วนช่วงอื่นเทียบจำนวนวันเท่ากัน หากข้อมูลก่อนหน้าไม่พอจะไม่แสดงผลเปรียบเทียบ",
    ],
    [
      "ส่งออกรายงานและส่งต่องาน",
      "ปุ่มส่งออกใช้ช่วงเวลาและบัญชีที่เลือก โดยรวมทุกหมวดในงวดนั้น เลือกส่งออก Excel ใหม่ หรือใช้ “พิมพ์ / บันทึก PDF” แล้วเลือก Save as PDF ในหน้าต่างพิมพ์ของเบราว์เซอร์ การส่งออกรายงานไม่แทนการบันทึกข้อมูลหลัก",
    ],
  ];
  return `<section class="card guide-card"><div class="card-heading"><div><p class="section-kicker">ขั้นตอนการทำงาน</p><h2>เริ่มต้นและทำงานร่วมกัน</h2><p class="helper">ออฟไลน์ · เงินบาท · ไฟล์ Excel ในเครื่องที่คุณเลือก</p></div>${icon("guide")}</div><ol class="guide-steps">${steps.map(([title, description], index) => `<li><span class="guide-number">0${index + 1}</span><div><h3>${e(title)}</h3><p>${e(description)}</p></div></li>`).join("")}</ol><div class="guide-grid"><article><h3>การกลับรายการ</h3><p>สร้างรายการผลตรงข้ามและคงต้นฉบับไว้ กลับได้ครั้งเดียว รายการกลับและต้นฉบับที่กลับแล้วแก้ไขไม่ได้ เลือกวันที่ให้ตรงช่วงที่ต้องการรับรู้ผล</p></article><article><h3>วันเริ่มนับยอด</h3><p>ยอดเริ่มต้นอยู่ก่อนกิจกรรมในวันเริ่มต้น รายการก่อนหน้านั้นใช้ไม่ได้ ต้องทบทวนยอดตั้งต้นและประวัติร่วมกันก่อน ไม่เลื่อนวันเพียงเพื่อข้ามการตรวจสอบ</p></article><article><h3>ข้อมูลไม่ออกไปไหน</h3><p>แอปทำงานในเบราว์เซอร์โดยไม่มี API หรือบัญชีออนไลน์ของแอป OneDrive เป็นผู้ซิงก์ไฟล์แยกต่างหาก สำรองไฟล์ก่อนเปลี่ยนโครงสร้างหรือแก้ใน Excel โดยตรง</p></article></div></section>`;
}

function fileTools(state) {
  const busy = state.busy,
    demo = state.mode === "demo";
  return `<header class="workspace-bar">
    <div class="source">${demo ? `${badge("ข้อมูลตัวอย่าง", "gold")}<span>เปิด Excel เพื่อดูบัญชีของทีม</span>` : `${icon("file")}<strong title="${e(state.fileName)}">${e(state.fileName || "สมุดบัญชีใหม่")}</strong>${state.dirty ? badge("รอบันทึก", "warning") : ""}`}${busy ? '<span role="status" class="busy-status"><i></i>กำลังดำเนินการ…</span>' : ""}</div>
    <div class="file-tools">
    ${demo ? button("new", "สร้างสมุดบัญชี", { icon: "plus", className: "quiet", disabled: busy }) : `<label class="actor">${icon("user")}<input id="actor" aria-label="ชื่อผู้บันทึก" placeholder="ชื่อผู้บันทึก" value="${e(state.actor)}" maxlength="100" autocomplete="off"${disabled(busy)}></label>${button("save", "บันทึกลง Excel", { icon: "save", className: "primary", disabled: busy || !state.dirty })}`}
    ${demo ? button("open", "เปิดไฟล์ Excel", { icon: "folder", className: "primary", disabled: busy }) : `<details class="popup"><summary class="button">${icon("folder")}ไฟล์ ${icon("down")}</summary><div class="drop-panel actions">${button("open", "เปิดไฟล์ Excel", { icon: "folder", disabled: busy })}${button("reload", "อ่านไฟล์ใหม่", { icon: "reload", disabled: busy || state.newBook })}${button("new", "สร้างสมุดบัญชี", { icon: "plus", disabled: busy })}${state.dirty ? button("copy-draft", "ดาวน์โหลดสำเนาร่าง", { icon: "download", disabled: busy }) : ""}${button("close-file", "ปิดสมุดบัญชี", { icon: "close", disabled: busy })}</div></details>`}
    </div></header>`;
}
function exportActions(state) {
  const locked = state.busy || Boolean(state.summaryError);
  return `<details class="popup export"><summary class="button">${icon("download")}ส่งออก${icon("down")}</summary><div class="drop-panel actions">
    <p>รายงานตามวันที่และบัญชีที่เลือก<br>รวมทุกหมวดและประเภท แม้กรองรายการหรือคำค้นอยู่</p>
    ${button("export-excel", "ส่งออก Excel", { icon: "file", disabled: locked })}${button("export-pdf", "พิมพ์ / บันทึก PDF", { icon: "print", disabled: locked })}
  </div></details>`;
}
function sidebar(view) {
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
    <div class="side-bottom">${icon("shield")}<div><b>ทำงานออฟไลน์</b><small>แก้ไขไฟล์ทีละคน</small></div></div>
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
    ${sidebar(view)}
    <div class="app-workspace">${fileTools(state)}<main id="main" tabindex="-1" aria-busy="${Boolean(state.busy)}">
      ${messageHtml(state)}
      <div class="page-head"><h1>${e(views[view])}</h1><div class="page-actions">
      ${report || view === "wallets" ? filterForm(state) : ""}
      ${report ? exportActions(state) + button("add-transaction", "เพิ่มรายการ", { className: "primary", icon: "plus", disabled: state.busy || !state.ledger.wallets.some((w) => !w.archived) }) : ""}
      </div></div>
      ${content(state)}
      <footer class="workspace-footer"><strong>CIBX Accounting · Mirai</strong><span>ยอดเงินเป็นบาท · รอให้ OneDrive ซิงก์เสร็จก่อนส่งต่องาน</span></footer>
    </main></div></div>`;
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
      "กรอกวันที่ บัญชี และจำนวนเงินบาท",
      `<form id="transaction-form"><input type="hidden" name="id" value="${e(data.id || "")}">${locked ? '<div class="inline-note warning">รายการกลับและต้นฉบับที่กลับแล้วแก้ไขไม่ได้ ประวัติและผลทางการเงินยังคงอยู่</div>' : ""}<fieldset class="form-grid"${disabled(locked)}><legend class="sr-only">ข้อมูลรายการ</legend><label for="transaction-type">ประเภทรายการ<select id="transaction-type" name="type">${Object.entries(
        types,
      )
        .map(
          ([value, label]) =>
            `<option value="${value}"${selected(type === value)}>${label}</option>`,
        )
        .join(
          "",
        )}</select></label><label for="transaction-date">วันที่รายการ<input id="transaction-date" name="date" type="date" value="${e(data.date || today())}" required><small>ตัวเลือกวันที่อาจแสดง ค.ศ. ตามเบราว์เซอร์</small></label><label class="form-full amount-field" for="transaction-amount">จำนวนเงิน · บาท<input id="transaction-amount" name="amount" type="text" inputmode="decimal" value="${editing ? e(amountInput(data.amountSatang)) : ""}" placeholder="0.00" autocomplete="off" required></label><label for="transaction-wallet">บัญชีต้นทาง / บัญชีที่รับ–จ่าย<select id="transaction-wallet" name="walletId" required>${walletOptions(data.walletId)}</select></label><label for="transaction-to-wallet" data-field-group="transfer">บัญชีปลายทาง · ใช้เมื่อโอน<select id="transaction-to-wallet" name="toWalletId">${walletOptions(data.toWalletId)}</select></label><label class="form-full" for="transaction-category" data-field-group="category">หมวดหมู่ · ใช้กับรายรับ–รายจ่าย<select id="transaction-category" name="categoryId"><option value="">เลือกหมวด / โอนเงินไม่ใช้หมวด</option>${[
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
        )}</select></label><label class="form-full" for="transaction-description">รายละเอียด<input id="transaction-description" name="description" maxlength="1000" value="${e(data.description || "")}" placeholder="เช่น ค่าใช้จ่ายสำหรับงานของทีม"></label><label class="form-full" for="transaction-reference">เลขอ้างอิง <span class="optional">ไม่บังคับ</span><input id="transaction-reference" name="reference" maxlength="200" value="${e(data.reference || "")}"></label>${editing ? `<label class="form-full" for="transaction-reason">เหตุผลที่แก้ไข<input id="transaction-reason" name="reason" maxlength="1000" required placeholder="ระบุเหตุผลสำหรับประวัติ"></label>` : '<input type="hidden" name="reason" value="">'}</fieldset><p class="helper form-note">การโอนต้องเลือกสองบัญชีต่างกัน และไม่นับเป็นรายรับหรือรายจ่าย</p>${dialogFooter("บันทึกในหน้านี้", locked)}</form>`,
    );
  }
  if (kind === "wallet")
    return dialogShell(
      editing ? "แก้ไขบัญชี" : "เพิ่มบัญชี",
      "หนึ่งบัญชีต่อหนึ่งกองทุน · เงินบาท (THB)",
      `<form id="wallet-form"><input type="hidden" name="id" value="${e(data.id || "")}"><div class="form-grid"><label class="form-full" for="wallet-name">ชื่อบัญชี<input id="wallet-name" name="name" value="${e(data.name || "")}" maxlength="100" required placeholder="ตั้งชื่อให้ทีมจำได้"></label><label for="wallet-opening">ยอดเริ่มต้น · บาท<input id="wallet-opening" name="opening" type="text" inputmode="decimal" value="${e(amountInput(data.openingSatang))}" required></label><label for="wallet-opening-date">วันที่เริ่มนับยอด<input id="wallet-opening-date" name="openingDate" type="date" value="${e(data.openingDate || today())}" required></label></div><div class="inline-note">${icon("guide")}<p>ยอดเริ่มต้นคือยอดก่อนรายการในวันเริ่มนับ หากยังมีประวัติก่อนหน้านี้ ต้องทบทวนวันและยอดเริ่มต้นให้ครบก่อนใช้งาน</p></div>${dialogFooter()}</form>`,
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
