import { groupOf } from "./category-groups.js";
import { money } from "./domain.js";

export function matchingRows(state) {
  const {
    ledger,
    summary,
    drillType,
    drillGroup,
    drillCategory,
    amountMin,
    amountMax,
    entryStatus,
    sortOrder,
  } = state;
  const terms = (state.search || "")
    .trim()
    .toLocaleLowerCase("th-TH")
    .split(/\s+/)
    .filter(Boolean);
  const categories = new Map(ledger.categories.map((c) => [c.id, c]));
  const wallets = new Map(ledger.wallets.map((w) => [w.id, w.name]));
  const reversed = new Set(
    ledger.transactions.map((t) => t.reversalOf).filter(Boolean),
  );
  const rows = summary.transactions.filter((t) => {
    if (drillType && t.type !== drillType) return false;
    if (drillCategory && t.categoryId !== drillCategory) return false;
    const cat = categories.get(t.categoryId);
    const group = cat ? groupOf(cat) : "";
    if (drillGroup && drillGroup !== group) return false;
    if (amountMin != null && t.amountSatang < amountMin) return false;
    if (amountMax != null && t.amountSatang > amountMax) return false;
    const status = t.reversalOf
      ? "reversal"
      : reversed.has(t.id)
        ? "reversed"
        : "regular";
    if (entryStatus && entryStatus !== status) return false;
    if (!terms.length) return true;
    const amount = money(t.amountSatang);
    const text = [
      t.description,
      t.reference,
      group,
      cat?.name,
      wallets.get(t.walletId),
      wallets.get(t.toWalletId),
      { income: "รายรับ", expense: "รายจ่าย", transfer: "โอนเงิน" }[t.type],
      t.date,
      amount,
      amount.replaceAll(",", ""),
    ]
      .join(" ")
      .toLocaleLowerCase("th-TH");
    return terms.every((word) => text.includes(word));
  });
  if (sortOrder === "oldest") rows.sort((a, b) => a.date.localeCompare(b.date));
  if (sortOrder === "largest")
    rows.sort((a, b) => b.amountSatang - a.amountSatang);
  if (sortOrder === "smallest")
    rows.sort((a, b) => a.amountSatang - b.amountSatang);
  return rows;
}

export function listTotals(rows) {
  const totals = { income: 0n, expense: 0n, transfer: 0n };
  const counts = { income: 0, expense: 0, transfer: 0 };
  for (const t of rows) {
    totals[t.type] += BigInt(t.amountSatang) * (t.reversalOf ? -1n : 1n);
    counts[t.type]++;
  }
  totals.net = totals.income - totals.expense;
  const result = { counts };
  for (const [key, amt] of Object.entries(totals)) {
    if (!Number.isSafeInteger(Number(amt)))
      throw new RangeError("ยอดรวมเกินวงเงินที่รองรับ กรุณาลดช่วงวันที่");
    result[key] = Number(amt);
  }
  return result;
}

export function hasEntryFilters(s) {
  return !!(
    s.drillType ||
    s.drillGroup ||
    s.drillCategory ||
    s.search?.trim() ||
    s.entryStatus ||
    s.amountMin != null ||
    s.amountMax != null
  );
}
