import { money } from "./domain.js";
import { groupOf } from "./category-groups.js";

const palette = [
  "#235fc6",
  "#e6a329",
  "#087e79",
  "#7553bc",
  "#bd4553",
  "#247798",
  "#9d6127",
  "#547534",
  "#ab4a8a",
  "#455782",
  "#62b8ae",
  "#e57e45",
  "#786341",
  "#7062c0",
  "#52677b",
];
// Every foreground/background pair for the in-chart labels exceeds 4.5:1.
function labelInk(color) {
  return ["#e6a329", "#62b8ae", "#e57e45"].includes(color) ? "#10233d" : "#fff";
}
const e = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
const number = (value) => {
  const result = Number(value);
  if (!Number.isSafeInteger(result))
    throw new RangeError("ยอดรวมในหมวดสูงเกินขอบเขตที่แสดงได้");
  return result;
};
const percent = (value, total) => {
  const pct = (value / total) * 100;
  return pct > 0 && pct < 0.05 ? "&lt;0.1%" : pct.toFixed(1) + "%";
};
const baht = (value) => "฿" + money(value);
const typeName = (type) => (type === "income" ? "รายรับ" : "รายจ่าย");
const bucketName = {
  day: "รายวัน",
  week: "รายสัปดาห์",
  month: "รายเดือน",
  quarter: "รายไตรมาส",
  year: "รายปี",
};
const dates = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
function periodName({ start, end }) {
  const date = (day) => dates.format(new Date(day + "T12:00:00Z"));
  return start === end ? date(start) : date(start) + " – " + date(end);
}

// A summary can already be filtered by search, account, or transaction type.
// Period dates are inclusive. Use a binary search so list sort order is irrelevant.
function bucketFor(series, date) {
  let lo = 0,
    hi = series.length;
  while (lo < hi) {
    const middle = (lo + hi) >>> 1;
    if (series[middle].end < date) lo = middle + 1;
    else hi = middle;
  }
  return lo < series.length && series[lo].start <= date ? lo : -1;
}

/** Shared by dashboard views and the executive report. Amounts are signed satang. */
export function breakdown(state, a, type = "expense", level = "group") {
  const { series } = a;
  const buckets = new Map();
  const categories = new Map(state.ledger.categories.map((c) => [c.id, c]));
  const totals = series.map(() => 0n);
  for (const t of state.summary.transactions) {
    if (t.type !== type || t.type === "transfer") continue;
    const i = bucketFor(series, t.date);
    if (i < 0) continue;
    const c = categories.get(t.categoryId);
    if (!c) throw new Error("ไม่พบหมวดหมู่ของรายการ กรุณาตรวจสอบสมุดบัญชี");
    const id = level === "detail" ? c.id : groupOf(c);
    if (!buckets.has(id))
      buckets.set(id, {
        id,
        name: level === "detail" ? c.name : id,
        periods: series.map(() => 0n),
        amount: 0n,
      });
    const row = buckets.get(id);
    const value = BigInt(t.amountSatang) * (t.reversalOf ? -1n : 1n);
    row.amount += value;
    row.periods[i] += value;
    totals[i] += value;
  }
  const ordered = [...buckets.values()].sort((left, right) =>
    left.amount === right.amount
      ? left.name.localeCompare(right.name, "th")
      : left.amount > right.amount
        ? -1
        : 1,
  );
  const rows = ordered.map(({ id, name, amount }, i) => ({
    id,
    name,
    amount: number(amount),
    color: palette[i % palette.length],
  }));
  const periods = series.map((range, i) => {
    const amounts = ordered.map((row) => number(row.periods[i]));
    const total = number(totals[i]);
    return {
      ...range,
      amounts,
      total,
      valid: total > 0 && amounts.every((value) => value >= 0),
    };
  });
  const total = number(totals.reduce((sum, value) => sum + value, 0n));
  return {
    rows,
    periods,
    total,
    valid: total > 0 && rows.every((row) => row.amount >= 0),
  };
}

function segment(label, action, choices, current) {
  return `<div role="group" aria-label="${label}" class="segment">${Object.entries(
    choices,
  )
    .map(
      ([id, text]) =>
        `<button type="button" data-action="${action}" data-id="${id}" aria-pressed="${id === current}">${text}</button>`,
    )
    .join("")}</div>`;
}
function levelPicker(action, level) {
  return segment(
    "ระดับหมวดหมู่",
    action,
    { group: "หมวดหลัก", detail: "หมวดย่อย" },
    level,
  );
}
function drill(row, type, level, i) {
  const action = level === "detail" ? "drill-category" : "drill-group";
  return `data-action="${action}" data-id="${e(row.id)}" data-type="${type}"${i === undefined ? "" : ` data-period="${i}"`}`;
}
function empty(type) {
  return `<p class="bd-note">ไม่มีรายการ${typeName(type)}ที่ตรงกับตัวกรอง</p>`;
}
function dot(row) {
  return `<i class="bd-dot" style="--slice:${row.color}" aria-hidden="true"></i>`;
}
function point(turn, radius) {
  const angle = (turn - 0.25) * 2 * Math.PI;
  return [125 + radius * Math.cos(angle), 125 + radius * Math.sin(angle)];
}
function pieGraphic(rows, total, type, level) {
  let sum = 0;
  const sectors = [],
    labels = [];
  for (const row of rows) {
    if (!row.amount) continue;
    const from = sum / total;
    sum += row.amount;
    const to = sum / total;
    const share = row.amount / total;
    const start = point(from, 120),
      end = point(to, 120);
    const description = `${e(row.name)} · ${baht(row.amount)} · ${percent(row.amount, total)}`;
    const shape =
      share === 1
        ? '<circle cx="125" cy="125" r="120"/>'
        : `<path d="M125 125 L${start.join(" ")} A120 120 0 ${share > 0.5 ? 1 : 0} 1 ${end.join(" ")} Z"/>`;
    sectors.push(
      `<g ${drill(row, type, level)} fill="${row.color}"><title>${description}</title>${shape}</g>`,
    );
    if (share >= 0.095) {
      const [x, y] = point(
        (from + to) / 2,
        share === 1 ? 0 : share > 0.55 ? 60 : 81,
      );
      labels.push(
        `<text x="${x}" y="${y}" fill="${labelInk(row.color)}" text-anchor="middle" dominant-baseline="central">${percent(row.amount, total)}</text>`,
      );
    }
  }
  // Every slice has a full-size keyboard-accessible button in the legend.
  return `<svg class="bd-pie" viewBox="0 0 250 250" aria-hidden="true">${sectors.join("")}${labels.join("")}</svg>`;
}

export function piePanel(state, a) {
  const type = state.categoryMode === "income" ? "income" : "expense";
  const level = state.pieLevel === "detail" ? "detail" : "group";
  const { rows, total, valid } = breakdown(state, a, type, level);
  const note = rows.some((row) => row.amount < 0)
    ? "บางหมวดมียอดสุทธิติดลบจากการกลับรายการ จึงแสดงเฉพาะจำนวนเงิน"
    : "ยอดสุทธิเป็นศูนย์ จึงไม่คำนวณสัดส่วน";
  const chart = valid
    ? pieGraphic(rows, total, type, level)
    : `<p class="bd-note">${note}</p>`;
  const legend = rows
    .map(
      (
        row,
      ) => `<button type="button" ${drill(row, type, level)} class="bd-line">
      <span>${dot(row)}<span>${e(row.name)}</span></span>
      <b class="numeric">${baht(row.amount)}</b>
      <span class="numeric">${valid ? percent(row.amount, total) : "—"}</span>
    </button>`,
    )
    .join("");
  return `<section class="card bd-panel">
    <div class="panel-top"><h2>สัดส่วนตามหมวดหมู่</h2><div class="bd-controls">
      ${segment("ประเภทรายการ", "category-mode", { expense: "รายจ่าย", income: "รายรับ" }, type)}
      ${levelPicker("pie-level", level)}
    </div></div>
    ${
      rows.length
        ? `<div class="bd-pie-layout">
      <div class="bd-figure">${chart}<p>${typeName(type)}รวม <strong class="numeric">${baht(total)}</strong></p></div>
      <div class="bd-legend">${legend}</div>
    </div>`
        : empty(type)
    }
  </section>`;
}

function scaleFor(periods, amountMode) {
  if (!amountMode)
    return { high: 100, low: 0, step: 25, ticks: [0, 25, 50, 75, 100] };
  // Separating positive and negative subtotals keeps reversals below the baseline.
  const extremes = periods.flatMap((p) => [
    p.amounts.reduce((s, x) => s + Math.max(x, 0), 0),
    p.amounts.reduce((s, x) => s + Math.min(x, 0), 0),
  ]);
  const max = Math.max(...extremes),
    min = Math.min(...extremes);
  const target = (max - min || 400) / 4;
  const base = 10 ** Math.floor(Math.log10(target));
  const step = Math.max(
    1,
    Math.ceil(
      base *
        ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((v) => v * base >= target) ||
          10),
    ),
  );
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(max / step) * step || (low ? 0 : step * 4);
  const ticks = Array.from(
    { length: Math.round((high - low) / step) + 1 },
    (_, i) => low + i * step,
  );
  return { high, low, step, ticks };
}
function axisLabel(value, amountMode) {
  if (!amountMode) return value + "%";
  return (value / 100).toLocaleString("th-TH", {
    maximumFractionDigits: 2,
    ...(Math.abs(value) >= 100000000 ? { notation: "compact" } : {}),
  });
}
function stackGraphic(rows, periods, amountMode, level) {
  const { high, low, ticks } = scaleFor(periods, amountMode);
  const y = (v) => (100 * (high - v)) / (high - low);
  const rules = ticks
    .map(
      (v) =>
        `<div class="bd-rule${v === 0 ? " bd-zero" : ""}" style="top:${y(v)}%" aria-hidden="true"><span>${axisLabel(v, amountMode)}</span></div>`,
    )
    .join("");
  const columns = periods
    .map((p, i) => {
      const showMissing =
        !amountMode && !p.valid && p.amounts.some((v) => v < 0);
      let above = 0,
        below = 0;
      const caption = periodName(p);
      const slices = p.amounts
        .map((amount, j) => {
          if (!amount || (!amountMode && !p.valid)) return "";
          const row = rows[j];
          const value = amountMode ? amount : (100 * amount) / p.total;
          const top = value > 0 ? above + value : below;
          const height = (Math.abs(value) * 100) / (high - low);
          if (value > 0) above += value;
          else below += value;
          const pct = p.valid ? percent(amount, p.total) : "—";
          const text = `${e(row.name)} · ${caption} · ${baht(amount)}${p.valid ? " · " + pct : ""}`;
          return `<button type="button" class="bd-slice" style="--slice:${row.color};top:${y(top)}%;height:${height}%" ${drill(row, "expense", level, i)} aria-label="${text}">
        ${!amountMode && height > 15 ? `<span aria-hidden="true" style="color:${labelInk(row.color)}">${pct}</span>` : ""}
      </button><span class="bd-tip" aria-hidden="true">${e(row.name)}<b>${baht(amount)}${p.valid ? " · " + pct : ""}</b></span>`;
        })
        .join("");
      const title = caption + " · รายจ่ายสุทธิ " + baht(p.total);
      const edge =
        periods.length === 1
          ? ""
          : i === 0
            ? " bd-first"
            : i === periods.length - 1
              ? " bd-last"
              : "";
      return `<div class="bd-column${edge}">
      ${slices}
      ${showMissing ? '<span class="bd-negative">ยอด<br>ติดลบ</span>' : ""}
      <button type="button" class="bd-time" data-action="drill-period" data-id="${i}" title="${title}" aria-label="ดูรายการ ${title}">${e(p.label)}</button>
    </div>`;
    })
    .join("");
  return `<div class="bd-scroll" role="region" tabindex="0" aria-label="กราฟแท่งซ้อนแยกตามช่วงเวลา">
    <div class="bd-grid" style="--columns:${periods.length}">${rules}${columns}</div>
  </div>`;
}
function stackTable(rows, periods, level) {
  const head = periods
    .map(
      (p) =>
        `<th scope="col" class="numeric" title="${periodName(p)}">${e(p.label)}</th>`,
    )
    .join("");
  const lines = rows
    .map((row, j) => {
      const cells = periods
        .map((p, i) => {
          const value = p.amounts[j];
          const cell = `<b>${money(value)}</b><small>${p.valid ? percent(value, p.total) : "—"}</small>`;
          const label = `${e(row.name)} · ${periodName(p)} · ${baht(value)}${p.valid ? " · " + percent(value, p.total) : ""}`;
          return `<td class="numeric">${value ? `<button type="button" ${drill(row, "expense", level, i)} aria-label="${label}">${cell}</button>` : `<span>${cell}</span>`}</td>`;
        })
        .join("");
      return `<tr><th scope="row">${dot(row)}${e(row.name)}</th>${cells}</tr>`;
    })
    .join("");
  return `<details class="bd-values"><summary>ดูตารางยอดรายจ่ายและสัดส่วนแต่ละหมวด</summary>
    <div class="table-scroll" role="region" aria-label="รายละเอียดรายจ่ายแต่ละช่วงเวลา" tabindex="0">
      <table><caption class="sr-only">ยอดรายจ่ายเป็นบาทและสัดส่วนต่อรายจ่ายรวมในแต่ละช่วง</caption>
      <thead><tr><th scope="col">หมวดหมู่</th>${head}</tr></thead>
      <tbody>${lines}</tbody>
      <tfoot><tr><th scope="row">รวม (บาท)</th>${periods.map((p) => `<td class="numeric">${money(p.total)}</td>`).join("")}</tr></tfoot>
      </table>
    </div>
  </details>`;
}
export function stackPanel(state, a) {
  const level = state.stackLevel === "detail" ? "detail" : "group";
  const amountMode = state.stackMode === "amount";
  const { rows, periods } = breakdown(state, a, "expense", level);
  const hasNegative = periods.some((p) => p.amounts.some((v) => v < 0));
  const note = amountMode
    ? "ยอดสุทธิติดลบจากการกลับรายการจะแสดงใต้เส้นศูนย์"
    : "บางช่วงมีหมวดที่ยอดสุทธิติดลบจากการกลับรายการ เลือก “จำนวนเงิน” เพื่อดูยอดของช่วงนั้น";
  const legend = rows
    .map(
      (row) =>
        `<button type="button" ${drill(row, "expense", level)}>${dot(row)}<span>${e(row.name)}</span></button>`,
    )
    .join("");
  return `<section class="card bd-panel bd-stacks">
    <div class="panel-top">
      <h2>รายจ่ายแยกตามช่วงเวลา</h2>
      <div class="bd-controls">
        ${segment("การแสดงยอดรายจ่าย", "stack-mode", { share: "สัดส่วน", amount: "จำนวนเงิน" }, amountMode ? "amount" : "share")}
        ${levelPicker("stack-level", level)}
      </div>
    </div>
    ${
      rows.length
        ? `<p class="bd-sub">${bucketName[a.unit]} · ${amountMode ? "จำนวนเงิน (บาท)" : "สัดส่วนต่อรายจ่ายรวมในแต่ละช่วง"}</p>
      ${hasNegative ? `<p class="bd-note">${note}</p>` : ""}
      ${stackGraphic(rows, periods, amountMode, level)}
      <div class="bd-stack-key">${legend}</div>
      ${stackTable(rows, periods, level)}`
        : empty("expense")
    }
  </section>`;
}
