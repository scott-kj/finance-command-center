import { summarize } from "./domain.js";

const DAY = 86_400_000;
const MONTHS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];
const dayNumber = (iso) => Date.parse(iso + "T00:00:00Z") / DAY;
const dateAt = (day) => new Date(day * DAY);
const isoAt = (day) => dateAt(day).toISOString().slice(0, 10);
const firstDay = (year, month) => Date.UTC(year, month, 1) / DAY;

function period(start, end) {
  const first = dayNumber(start);
  const last = dayNumber(end);
  const a = dateAt(first);
  const b = dateAt(last);
  const years = b.getUTCFullYear() - a.getUTCFullYear();
  const months = years * 12 + b.getUTCMonth() - a.getUTCMonth() + 1;
  const days = last - first + 1;
  const unit =
    days <= 14
      ? "day"
      : months === 1
        ? "week"
        : months <= 18
          ? "month"
          : months <= 60
            ? "quarter"
            : "year";
  // Complete calendar months compare with the same number of preceding months.
  // Otherwise compare with the immediately preceding range of equal length.
  const fullMonths =
    a.getUTCDate() === 1 && dateAt(last + 1).getUTCDate() === 1;
  const priorStart = fullMonths
    ? firstDay(a.getUTCFullYear(), a.getUTCMonth() - months)
    : first - days;
  const previous =
    priorStart < firstDay(1900, 0)
      ? null
      : { start: isoAt(priorStart), end: isoAt(first - 1) };
  const ranges = [];
  const stepYears = Math.ceil((years + 1) / 18);
  for (let from = first; from <= last; ) {
    const current = dateAt(from);
    const y = current.getUTCFullYear();
    const m = current.getUTCMonth();
    const d = current.getUTCDate();
    const year = y + 543;
    let next;
    let label;
    if (unit === "day") {
      next = from + 1;
      label = months === 1 ? String(d) : d + " " + MONTHS[m];
    } else if (unit === "week") {
      next = Math.min(from + 7, last + 1);
      label =
        next === from + 1 ? String(d) : d + "–" + dateAt(next - 1).getUTCDate();
    } else if (unit === "month") {
      next = firstDay(y, m + 1);
      label = MONTHS[m] + (years ? " " + String(year).slice(-2) : "");
    } else if (unit === "quarter") {
      const q = Math.floor(m / 3) + 1;
      next = firstDay(y, q * 3);
      label = "Q" + q + "/" + String(year).slice(-2);
    } else {
      next = firstDay(y + stepYears, 0);
      const lastYear = Math.min(y + stepYears - 1, b.getUTCFullYear()) + 543;
      label = lastYear === year ? String(year) : year + "–" + lastYear;
    }
    ranges.push({
      start: isoAt(from),
      end: isoAt(Math.min(next - 1, last)),
      label,
    });
    from = next;
  }
  return { ranges, unit, previous };
}

function asSatang(value) {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount))
    throw new RangeError("ยอดในช่วงกราฟเกินขอบเขตจำนวนเงินที่รองรับ");
  return amount;
}

/**
 * Analyze the complete filter, including empty buckets. A caller that already
 * computed summarize(ledger, filter) can pass that exact summary as argument 3.
 * Counts are posted rows, including reversals. All amounts are signed satang.
 */
export function analyze(ledger, filter, current = summarize(ledger, filter)) {
  const { unit, ranges, previous: prior } = period(filter.start, filter.end);
  const selected = new Set(current.wallets.map((w) => w.id));
  const covered =
    prior &&
    selected.size > 0 &&
    !ledger.wallets.some(
      (w) => selected.has(w.id) && w.openingDate > prior.start,
    );
  let previous = null;
  if (covered) {
    const { income, expense, net, closing } = summarize(ledger, {
      ...prior,
      walletIds: filter.walletIds,
    });
    previous = { ...prior, income, expense, net, closing };
  }

  // summarize returns transactions newest-first. Walk backwards once, so
  // filters with many months never rescan, revalidate or re-sort per bucket.
  const rows = current.transactions;
  let index = rows.length - 1;
  let balance = BigInt(current.opening);
  const counts = { incomeCount: 0, expenseCount: 0, transferCount: 0 };
  const series = ranges.map((range) => {
    let income = 0n,
      expense = 0n,
      transferIn = 0n,
      transferOut = 0n;
    const before = index;
    while (index >= 0 && rows[index].date <= range.end) {
      const t = rows[index--];
      const amount = BigInt(t.amountSatang) * (t.reversalOf ? -1n : 1n);
      if (t.type === "income") {
        income += amount;
        counts.incomeCount++;
      } else if (t.type === "expense") {
        expense += amount;
        counts.expenseCount++;
      } else {
        if (selected.has(t.walletId)) transferOut += amount;
        if (selected.has(t.toWalletId)) transferIn += amount;
        counts.transferCount++;
      }
    }
    const net = income - expense;
    balance += net + transferIn - transferOut;
    return {
      ...range,
      income: asSatang(income),
      expense: asSatang(expense),
      net: asSatang(net),
      closing: asSatang(balance),
      transferIn: asSatang(transferIn),
      transferOut: asSatang(transferOut),
      count: before - index,
    };
  });
  const categories = (type) =>
    current.categories
      .filter((c) => c.type === type)
      .map(({ id, name, amount }) => ({ id, name, amount }))
      .sort((a, b) => b.amount - a.amount);
  return {
    series,
    unit,
    previous,
    ...counts,
    incomeCategories: categories("income"),
    expenseCategories: categories("expense"),
  };
}
