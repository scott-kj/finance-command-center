import { money } from "./domain.js";
import { analyze } from "./analytics.js";
import { breakdown } from "./breakdowns.js";

// A separate, fixed paper layout keeps exports independent of viewport, zoom,
// themes, scroll positions and transient UI such as tooltips or open menus.
const W = 1200,
  H = 1697,
  SCALE = 2;
const INK = "#10294d",
  MUTED = "#526982",
  BLUE = "#1d60cc",
  AMBER = "#bd7910",
  GOLD = "#f5cf81",
  TEAL = "#06736f",
  WHITE = "#ffffff",
  LINE = "#d8e3f1",
  LIGHT = "#f1f6fc";
const dateFmt = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Bangkok",
});
const date = (iso) => dateFmt.format(new Date(iso + "T00:00:00Z"));
const range = ({ start, end }) =>
  start === end ? date(start) : date(start) + " – " + date(end);
const pct = (part, total) =>
  part > 0 && part / total < 0.0005
    ? "<0.1%"
    : ((part / total) * 100).toLocaleString("th-TH", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }) + "%";
const baht = (amount) => "฿" + money(amount);
const fields = [
  "opening",
  "income",
  "expense",
  "transferIn",
  "transferOut",
  "closing",
];
const units = {
  day: "รายวัน",
  week: "รายสัปดาห์",
  month: "รายเดือน",
  quarter: "รายไตรมาส",
  year: "รายปี",
};

// Limit the printed legend to six colors. The last segment combines exactly
// the same underlying groups in every period and never changes the total.
function compactGroups(data) {
  if (data.rows.length <= 6 || !data.valid) return data;
  const merge = (values) => [
    ...values.slice(0, 5),
    values.slice(5).reduce((a, b) => a + b, 0),
  ];
  const rows = data.rows.slice(0, 5);
  rows.push({
    name: "อีก " + (data.rows.length - 5) + " หมวดรวมกัน",
    amount: merge(data.rows.map((row) => row.amount))[5],
    color: "#8594ab",
  });
  const periods = data.periods.map((p) =>
    p.valid ? { ...p, amounts: merge(p.amounts) } : p,
  );
  return { ...data, rows, periods };
}

function insight(s, a) {
  if (!s.transactions.length) return "ไม่พบรายการในช่วงเวลาที่เลือก";
  if (a.previous) {
    const delta = BigInt(s.expense) - BigInt(a.previous.expense);
    const abs = delta < 0n ? -delta : delta;
    const amount =
      (abs / 100n).toLocaleString("th-TH") +
      "." +
      String(abs % 100n).padStart(2, "0");
    if (delta === 0n)
      return "รายจ่ายเท่ากับงวดก่อน (" + range(a.previous) + ")";
    return (
      "รายจ่าย" +
      (delta > 0n ? "เพิ่มขึ้น " : "ลดลง ") +
      amount +
      " บาท เมื่อเทียบกับ " +
      range(a.previous)
    );
  }
  const max = a.series.reduce((prev, d) =>
    d.expense > prev.expense ? d : prev,
  );
  if (a.series.length > 1 && max.expense > 0)
    return (
      "รายจ่ายสูงสุดในช่วง " +
      range(max) +
      " รวม " +
      money(max.expense) +
      " บาท"
    );
  if (s.net === 0)
    return s.income === 0
      ? "ไม่มีรายรับหรือรายจ่ายสุทธิในงวดนี้"
      : "รายรับและรายจ่ายเท่ากันในงวดนี้";
  return (
    (s.net > 0 ? "รายรับสูงกว่ารายจ่าย " : "รายจ่ายสูงกว่ารายรับ ") +
    money(Math.abs(s.net)) +
    " บาท"
  );
}

function prepare({ ledger, filter, summary: s, mode, dirty, summaryError }) {
  if (summaryError) throw new Error(summaryError);
  if (!s?.wallets.length) throw new Error("กรุณาเลือกบัญชีก่อนสร้างรายงาน");
  const a = analyze(ledger, filter, s);
  const groups = compactGroups(breakdown({ ledger, summary: s, filter }, a));
  const every = s.wallets.length === ledger.wallets.length;
  const scope =
    s.wallets.length === 1
      ? s.wallets[0].name
      : (every ? "ทุกบัญชี" : "บัญชีที่เลือก") +
        " (" +
        s.wallets.length +
        " บัญชี)";
  // Only pass aggregate numbers, category labels and account names to canvas.
  const {
    wallets,
    opening,
    income,
    expense,
    net,
    closing,
    transferIn,
    transferOut,
  } = s;
  const totals = {
    opening,
    income,
    expense,
    net,
    closing,
    transferIn,
    transferOut,
  };
  const flags = [
    mode === "demo" ? "ข้อมูลตัวอย่าง" : "",
    dirty ? "ฉบับร่าง" : "",
  ].filter(Boolean);
  return {
    scope,
    flags: flags.join("  ·  "),
    period: range(filter),
    totals,
    wallets,
    groups,
    a,
    insight: insight(s, a),
    count: s.transactions.length,
    generated: dateFmt.format(new Date()),
    pages: 1 + Math.ceil(Math.max(wallets.length - 4, 0) / 20),
  };
}

function painter(c) {
  function label(
    text,
    x,
    y,
    size,
    width,
    color = INK,
    weight = 400,
    align = "left",
  ) {
    c.font = weight + " " + size + 'px "Prompt", "Leelawadee UI", sans-serif';
    c.textBaseline = "middle";
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(String(text).replace(/[\r\n\t]+/g, " "), x, y, width);
  }
  function box(x, y, w, h, fill, r = 0, border = "") {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
    if (border) {
      c.strokeStyle = border;
      c.lineWidth = 1.25;
      c.stroke();
    }
  }
  function path(points, color, width = 2) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineJoin = "round";
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.stroke();
  }
  function circle(x, y, r, color) {
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  }
  function panel(top, height) {
    box(48, top, 1104, height, WHITE, 22, LINE);
  }
  function header(m, page) {
    const bg = c.createLinearGradient(0, 0, W, 240);
    bg.addColorStop(0, "#071b38");
    bg.addColorStop(1, "#183f78");
    box(0, 0, W, H, LIGHT);
    box(0, 0, W, 237, bg);
    for (let i = 0; i < 18; i++) {
      c.beginPath();
      c.moveTo(510 + i * 7, 240);
      c.bezierCurveTo(820, 65 + i * 6, 1040, 270 + i * 4, 1230, 35 + i * 6);
      c.strokeStyle = i < 4 ? "#f8cf722d" : "#7bb7ff29";
      c.lineWidth = 1;
      c.stroke();
    }
    // The same geometric C-mark as the offline app.
    c.save();
    c.translate(50, 26);
    c.scale(0.75, 0.75);
    path(
      [
        [41, 13],
        [23, 3],
        [5, 13],
        [5, 35],
        [23, 45],
        [41, 35],
      ],
      GOLD,
      3.5,
    );
    path(
      [
        [34, 17],
        [23, 11],
        [12, 17],
        [12, 31],
        [23, 37],
        [34, 31],
      ],
      WHITE,
      3.5,
    );
    path(
      [
        [21, 22],
        [28, 26],
        [42, 15],
      ],
      GOLD,
      3.5,
    );
    path(
      [
        [21, 28],
        [28, 32],
        [42, 21],
      ],
      GOLD,
      3.5,
    );
    c.restore();
    label("CIBX Accounting", 99, 45, 22, 210, WHITE, 600);
    label("MIRAI", 310, 45, 16, 75, GOLD, 600);
    if (m.flags) {
      box(396, 25, 254, 37, "#ffebbc", 18);
      label(m.flags, 523, 44, 17, 230, "#71430a", 600, "center");
    }
    label(
      page === 1 ? "สรุปการเงินสำหรับผู้บริหาร" : "รายละเอียดรายบัญชี",
      50,
      96,
      37,
      675,
      WHITE,
      600,
    );
    label(m.period + "   ·   " + m.scope, 51, 148, 21, 679, "#d9eaff", 400);
    label("ยอดคงเหลือปลายงวด", 1148, 43, 21, 388, GOLD, 500, "right");
    label(baht(m.totals.closing), 1148, 97, 46, 395, WHITE, 600, "right");
    label(
      "ยอดยกมา  " + baht(m.totals.opening),
      1148,
      148,
      20,
      395,
      "#e3efff",
      400,
      "right",
    );
    label(
      "จัดทำเมื่อ " +
        m.generated +
        "   ·   หน่วยเป็นบาท   ·   รายรับและรายจ่ายไม่รวมเงินโอนระหว่างบัญชี",
      50,
      1655,
      16,
      908,
      MUTED,
    );
    label(
      "หน้า " + page + " / " + m.pages,
      1148,
      1655,
      17,
      160,
      INK,
      500,
      "right",
    );
  }

  function metrics({ totals: s, a }) {
    const count = (n) => n.toLocaleString("th-TH") + " รายการ";
    const valid = s.income >= 0 && s.expense >= 0 && s.income + s.expense > 0;
    const ratio = (v) =>
      valid
        ? "   ·   " + pct(v, s.income + s.expense) + " ของยอดรับและจ่าย"
        : "";
    const cards = [
      ["รายรับรวม", s.income, BLUE, count(a.incomeCount) + ratio(s.income)],
      [
        "รายจ่ายรวม",
        s.expense,
        AMBER,
        count(a.expenseCount) + ratio(s.expense),
      ],
      [
        "รายรับหักรายจ่าย",
        s.net,
        s.net < 0 ? "#b13942" : TEAL,
        s.income > 0 && s.expense >= 0
          ? "ใช้จ่าย " + pct(s.expense, s.income) + " ของรายรับ"
          : "ไม่รวมเงินโอนระหว่างบัญชี",
      ],
    ];
    cards.forEach(([title, value, color, note], i) => {
      const x = 48 + i * 374;
      box(x, 187, 356, 154, WHITE, 20, LINE);
      box(x + 24, 213, 5, 22, color, 3);
      label(title, x + 40, 225, 20, 285, MUTED, 500);
      label(baht(value), x + 23, 269, 35, 307, INK, 600);
      label(note, x + 24, 311, 16, 308, MUTED);
    });
  }

  function trend({ a, insight }) {
    panel(362, 398);
    label(
      "แนวโน้มรายรับและรายจ่าย" + units[a.unit],
      78,
      406,
      25,
      685,
      INK,
      600,
    );
    circle(858, 404, 7, BLUE);
    label("รายรับ", 874, 406, 18, 89, MUTED);
    box(995, 397, 14, 14, AMBER, 2);
    label("รายจ่าย", 1020, 406, 18, 100, MUTED);
    const data = a.series,
      values = data.flatMap((d) => [d.income, d.expense]);
    const lo = Math.min(0, ...values),
      hi = Math.max(0, ...values);
    const rough = (hi - lo || 400) / 4,
      base = 10 ** Math.floor(Math.log10(rough));
    const step = Math.max(
      1,
      Math.ceil(
        ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n * base >= rough) ||
          10) * base,
      ),
    );
    const high = Math.ceil(hi / step) * step || (!lo ? step * 4 : 0),
      low = Math.floor(lo / step) * step;
    const y = (v) => 459 + (176 * (high - v)) / (high - low);
    const x = (i) =>
      data.length === 1 ? 627 : 173 + (i * 908) / (data.length - 1);
    const fmt = new Intl.NumberFormat("th-TH", {
      maximumFractionDigits: 2,
      notation: high - low > 1e9 ? "compact" : "standard",
    });
    for (let i = 0; i <= Math.round((high - low) / step); i++) {
      const v = low + i * step;
      path(
        [
          [173, y(v)],
          [1081, y(v)],
        ],
        v === 0 ? "#a3b6d0" : LINE,
        1.4,
      );
      label(fmt.format(v / 100), 154, y(v) + 1, 16, 88, MUTED, 400, "right");
    }
    data.forEach((d, i) =>
      label(
        d.label,
        x(i),
        667,
        16,
        Math.min(105, 870 / Math.max(data.length - 1, 1)),
        MUTED,
        400,
        "center",
      ),
    );
    for (const [key, color] of [
      ["income", BLUE],
      ["expense", AMBER],
    ]) {
      const pts = data.map((d, i) => [x(i), y(d[key])]);
      path(pts, color, 4);
      for (const [px, py] of pts) {
        if (key === "income") {
          circle(px, py, 8, color);
          circle(px, py, 4, WHITE);
        } else box(px - 5, py - 5, 10, 10, color, 1.5, WHITE);
      }
    }
    box(77, 696, 1046, 45, "#edf4ff", 10);
    box(89, 708, 5, 21, BLUE, 2);
    label(insight, 110, 719, 18, 991, INK, 500);
  }

  function pie(groups) {
    const { rows, total, valid } = groups;
    label("สัดส่วนรายจ่ายตามหมวดหลัก", 78, 823, 24, 487, INK, 600);
    if (!valid) {
      const negative = rows.some((r) => r.amount < 0);
      label(
        negative ? "มียอดติดลบ จึงแสดงเป็นจำนวนเงิน" : "ไม่มียอดรายจ่ายสุทธิ",
        78,
        871,
        19,
        474,
        MUTED,
        500,
      );
      rows.slice(0, 6).forEach((r, i) => {
        const y = 918 + 38 * i;
        circle(85, y, 6, r.color);
        label(r.name, 101, y, 17, 246);
        label(baht(r.amount), 549, y, 17, 188, INK, 500, "right");
      });
      if (rows.length > 6)
        label(
          "แสดง 6 หมวดแรกจาก " + rows.length + " หมวด",
          78,
          1174,
          16,
          456,
          MUTED,
        );
      return;
    }
    const cx = 175,
      cy = 1000,
      radius = 97;
    let angle = -Math.PI / 2;
    for (const r of rows) {
      if (r.amount <= 0) continue;
      const end = angle + (2 * Math.PI * r.amount) / total;
      c.fillStyle = r.color;
      c.beginPath();
      c.moveTo(cx, cy);
      c.arc(cx, cy, radius, angle, end);
      c.closePath();
      c.fill();
      if (r.amount !== total) {
        c.strokeStyle = WHITE;
        c.lineWidth = 1.75;
        c.stroke();
      }
      angle = end;
    }
    label("รายจ่ายรวม", cx, 1138, 16, 193, MUTED, 400, "center");
    label(baht(total), cx, 1170, 21, 196, INK, 600, "center");
    rows.forEach((r, i) => {
      const y = 1006 + (i - (rows.length - 1) / 2) * 55;
      circle(303, y - 11, 6, r.color);
      label(r.name, 317, y - 10, 16, 238, INK, 500);
      label(baht(r.amount), 318, y + 14, 15.5, 147, MUTED);
      label(pct(r.amount, total), 555, y + 14, 16, 79, INK, 600, "right");
    });
  }

  function stack({ periods, rows }, unit) {
    path(
      [
        [582, 811],
        [582, 1188],
      ],
      LINE,
      1.4,
    );
    label("สัดส่วนรายจ่าย" + units[unit], 610, 823, 24, 494, INK, 600);
    if (rows.length > 6) {
      label("มีหมวดที่ยอดสุทธิติดลบ", 611, 990, 20, 504, MUTED, 500);
      label("กรุณาดูรายละเอียดแยกงวดในแอป", 611, 1030, 17, 494, MUTED);
      return;
    }
    const left = 675,
      right = 1120,
      top = 878,
      bottom = 1100;
    const col = (right - left) / periods.length;
    const width = Math.min(58, col * 0.67);
    for (let i = 0; i <= 4; i++) {
      const y = bottom - (i * (bottom - top)) / 4;
      path(
        [
          [left, y],
          [right, y],
        ],
        LINE,
        1.5,
      );
      label(i * 25 + "%", left - 9, y, 15, 54, MUTED, 400, "right");
    }
    let missing = false,
      negative = false;
    periods.forEach((p, i) => {
      const x = left + col * (i + 0.5);
      if (!p.valid || p.total <= 0) {
        const adjusted = p.amounts.some((v) => v < 0);
        if (adjusted) negative = true;
        else missing = true;
        label(
          adjusted ? "×" : "–",
          x,
          bottom - 15,
          23,
          width,
          adjusted ? "#a73747" : MUTED,
          500,
          "center",
        );
      } else {
        let cumulative = 0;
        for (const [j, v] of p.amounts.entries()) {
          if (v <= 0) continue;
          const h = (v / p.total) * (bottom - top);
          box(x - width / 2, bottom - cumulative - h, width, h, rows[j].color);
          cumulative += h;
        }
      }
      const crowded = periods.length > 8;
      const displayEvery = periods.length > 12 ? 3 : 2;
      if (!crowded || i % displayEvery === 0)
        label(
          p.label,
          x,
          1128,
          15,
          crowded ? col * displayEvery - 3 : col - 3,
          MUTED,
          400,
          "center",
        );
    });
    const note = [
      missing ? "–  ไม่มีรายจ่ายสุทธิ" : "",
      negative ? "×  งวดที่มีหมวดติดลบ" : "",
      !negative && !missing ? "แต่ละแท่งแสดงรายจ่ายทั้งงวด คิดเป็น 100%" : "",
    ]
      .filter(Boolean)
      .join("     ");
    label(note, 612, 1171, 16, 492, MUTED);
  }

  function accounts(m, page) {
    const first = page === 1;
    const top = first ? 1237 : 187;
    const offset = first ? 0 : 4 + 20 * (page - 2);
    const rows = m.wallets.slice(offset, offset + (first ? 4 : 20));
    const multi = m.pages > 1;
    const last = page === m.pages;
    const rowHeight = first ? 47 : 61;
    const gridY = top + 88;
    const totalY = gridY + 21 + rowHeight * rows.length + 31;
    const rowLabel = multi
      ? "บัญชีที่ " +
        (offset + 1) +
        "–" +
        (offset + rows.length) +
        " จาก " +
        m.wallets.length
      : m.count.toLocaleString("th-TH") +
        " รายการ   ·   " +
        m.wallets.length +
        " บัญชี";
    panel(top, totalY - top + 48);
    label("การเคลื่อนไหวรายบัญชี", 78, top + 36, 24, 625, INK, 600);
    label(rowLabel, 1122, top + 36, 17, 388, MUTED, 400, "right");
    const stops = [450, 579, 708, 837, 966, 1122];
    box(67, gridY - 21, 1066, 42, "#edf3fb", 8);
    label("บัญชี", 79, gridY + 1, 16, 230, MUTED, 500);
    ["ยกมา", "รายรับ", "รายจ่าย", "โอนเข้า", "โอนออก", "คงเหลือ"].forEach(
      (k, i) => {
        label(k, stops[i], gridY + 1, 16, 119, MUTED, 500, "right");
      },
    );
    const entry = (row, title, y, total = false) => {
      const color = total ? WHITE : INK;
      label(title, 79, y, total ? 18 : 16.5, 241, color, total ? 600 : 500);
      fields.forEach((k, i) => {
        label(
          money(row[k]),
          stops[i],
          y,
          16.5,
          i === 5 ? 147 : 120,
          total && i === 5 ? GOLD : color,
          total || i === 5 ? 600 : 400,
          "right",
        );
      });
    };
    rows.forEach((w, i) => {
      const y = gridY + 21 + rowHeight * (i + 0.5);
      entry(w, w.name, y);
      if (i !== rows.length - 1)
        path(
          [
            [75, y + rowHeight / 2],
            [1126, y + rowHeight / 2],
          ],
          LINE,
          1,
        );
    });
    box(67, totalY - 25, 1066, 50, INK, 10);
    if (last || first)
      entry(m.totals, multi ? "รวมทุกบัญชีที่เลือก" : "รวม", totalY, true);
    else
      label(
        "ดูบัญชีที่เหลือและยอดรวมในหน้าถัดไป",
        86,
        totalY,
        17,
        950,
        WHITE,
        500,
      );
  }

  return (model, page) => {
    header(model, page);
    if (page === 1) {
      metrics(model);
      trend(model);
      panel(781, 436);
      pie(model.groups);
      stack(model.groups, model.a.unit);
    }
    accounts(model, page);
  };
}

/** Render one portrait dashboard, with continuation pages for extra accounts.
 * The same image blobs can be previewed or placed on A4 pages without reflow.
 */
export async function buildBriefing(state) {
  const model = prepare(state);
  if (document.fonts) {
    await Promise.all(
      [400, 500, 600, 700].map((weight) =>
        document.fonts.load(
          weight + ' 20px "Prompt"',
          "สรุปการเงิน ฿1,200.00 CIBX",
        ),
      ),
    );
  }
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const c = canvas.getContext("2d", { alpha: false });
  if (!c) throw new Error("เบราว์เซอร์นี้ไม่รองรับการสร้างภาพรายงาน");
  c.scale(SCALE, SCALE);
  const draw = painter(c);
  const blobs = [];
  try {
    for (let page = 1; page <= model.pages; page++) {
      draw(model, page);
      const image = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!image) throw new Error("สร้างภาพรายงานไม่สำเร็จ กรุณาลองอีกครั้ง");
      blobs.push(image);
    }
  } finally {
    canvas.width = canvas.height = 0;
  }
  return blobs;
}
