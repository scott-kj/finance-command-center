// ─────────────────────────────────────────────────────────────
// domain/portfolio-sheet.ts — Investment_Portfolio sheet codec (holdings ⇄ workbook).
//
// The database stores only *inputs* (units, average cost, price, FX rate).
// Everything the workbook shows as a formula (cost in THB, market value,
// unrealised P/L) is derived here so the website, the API and the
// Investment_Portfolio sheet can never disagree.
//
//   • deriveHolding()          inputs → computed THB figures
//   • parseInvestmentSheet()   Investment_Portfolio sheet → rows (import)
//   • buildInvestmentSheet()   rows → Investment_Portfolio sheet (export)
// ─────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';
import { toNumber } from './normalize';

export {
  type InvestmentSection, type HoldingInput, type HoldingDerived, type Holding, type PortfolioTotals,
  normalizeHoldingInput, deriveHolding, portfolioTotals,
} from './holdings';
import type { HoldingInput, InvestmentSection } from './holdings';

/* ───────────────────────── Import ───────────────────────── */

const INVESTMENT_SHEET = 'Investment_Portfolio';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function detectSection(title: string): InvestmentSection | null {
  const t = title.toUpperCase();
  if (/CASH|WALLET/.test(t)) return 'Cash';
  if (/STOCK|EQUIT|OFFSHORE/.test(t)) return 'Stock';
  if (/FUND|ONSHORE/.test(t)) return 'Fund';
  return null;
}

/** "Exchange Rate: 1 USD = 32.8910 THB" anywhere in the sheet → 32.891 */
function detectUsdRate(cells: unknown[][]): number | null {
  for (const row of cells) for (const c of row) {
    if (typeof c !== 'string') continue;
    const m = c.match(/1\s*USD\s*=\s*([\d.,]+)\s*THB/i) ?? c.match(/@\s*([\d.,]+)/);
    if (m) { const n = toNumber(m[1]); if (n > 0) return n; }
  }
  return null;
}

/**
 * Parse the sectioned Investment_Portfolio sheet (title rows, one header row per
 * section, "Total …" rows). Tolerant of the legacy report layout *and* of the
 * flat layout written by buildInvestmentSheet(). Formula cells are ignored —
 * only inputs are read.
 */
export function parseInvestmentSheet(wb: XLSX.WorkBook, asOf?: string): { rows: HoldingInput[]; warnings: string[] } {
  const ws = wb.Sheets[INVESTMENT_SHEET];
  const warnings: string[] = [];
  if (!ws) return { rows: [], warnings: [`Worksheet "${INVESTMENT_SHEET}" not found`] };

  const cells = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null });
  const usdRate = detectUsdRate(cells);
  const rows: HoldingInput[] = [];
  let section: InvestmentSection | null = null;
  let header: string[] | null = null;
  const seen = new Set<string>();

  for (let i = 0; i < cells.length; i++) {
    const row = cells[i] ?? [];
    const first = row[0];
    const nonEmpty = row.filter((c) => c !== null && c !== '').length;
    if (nonEmpty === 0) continue;

    if (typeof first === 'string' && nonEmpty === 1) {
      const sec = detectSection(first);
      if (sec) { section = sec; header = null; continue; }
    }
    if (typeof first === 'string' && /^total/i.test(first.trim())) { header = null; continue; }
    if (typeof first === 'string' && /^portfolio total/i.test(first.trim())) break;

    // Header row: all strings, contains a symbol/account_type column
    const isHeader = row.every((c) => c === null || typeof c === 'string') && row.some((c) => typeof c === 'string' && /^(symbol|account_type|ticker|section)$/i.test(c.trim()));
    if (isHeader) {
      header = row.map((c) => (typeof c === 'string' ? c.trim().toLowerCase() : ''));
      if (header.includes('section')) section = null; // flat layout carries its own section column
      continue;
    }
    if (!header) continue;

    const rec: Record<string, unknown> = {};
    header.forEach((h, idx) => { if (h) rec[h] = row[idx]; });
    const numericInputs = ['exchange_rate_thb', 'exchange_rate', 'balance_ccy', 'units', 'balance', 'quantity',
      'avg_cost_ccy', 'avg_cost_thb', 'avg_cost_usd', 'avg_cost', 'price_ccy', 'nav', 'mkt_price_usd', 'mkt_price', 'price'];
    const invalidNumber = numericInputs.find((key) => rec[key] !== null && rec[key] !== undefined && rec[key] !== '' && !Number.isFinite(toNumber(rec[key], NaN)));
    if (invalidNumber) { warnings.push(`Row ${i + 1}: invalid numeric value in ${invalidNumber}`); continue; }
    const sec = (section ?? (typeof rec.section === 'string' && ['Fund', 'Stock', 'Cash'].includes(rec.section) ? (rec.section as InvestmentSection) : null));
    if (!sec) { warnings.push(`Row ${i + 1}: could not determine section`); continue; }

    const symbol = String(rec.symbol ?? rec.account_type ?? rec.ticker ?? '').trim();
    if (!symbol) continue;
    const currency = String(rec.currency ?? 'THB').trim().toUpperCase() || 'THB';
    if (currency !== 'THB' && currency !== 'USD') { warnings.push(`Row ${i + 1}: unsupported currency ${currency}`); continue; }
    let fx = toNumber(rec.exchange_rate_thb ?? rec.exchange_rate, 0);
    if (fx <= 0) fx = currency === 'USD' ? (usdRate ?? 0) : 1;
    if (fx <= 0) { warnings.push(`Row ${i + 1} (${symbol}): no USD exchange rate found`); fx = 1; }

    let units: number, avgCost: number, price: number;
    if (sec === 'Cash') {
      units = toNumber(rec.balance_ccy ?? rec.units ?? rec.balance, 0);
      avgCost = 1; price = 1;
    } else {
      units = toNumber(rec.units ?? rec.quantity, 0);
      avgCost = toNumber(rec.avg_cost_ccy ?? rec.avg_cost_thb ?? rec.avg_cost_usd ?? rec.avg_cost, 0);
      price = toNumber(rec.price_ccy ?? rec.nav ?? rec.mkt_price_usd ?? rec.mkt_price ?? rec.price, 0);
      // Legacy sheet may omit avg cost but have the cost amount
      if (avgCost === 0 && units > 0) {
        const cost = toNumber(rec.cost_amount_usd ?? rec.cost_amount_thb ?? rec.cost_amount, 0);
        if (cost > 0) avgCost = cost / units;
      }
    }

    let id = String(rec.id ?? '').trim() || `inv-${sec.toLowerCase()}-${slug(symbol)}`;
    if (seen.has(id)) { warnings.push(`Duplicate holding "${symbol}" in ${sec} — suffixed`); id = `${id}-${rows.length}`; }
    seen.add(id);

    rows.push({
      id, section: sec, symbol, name: rec.name ? String(rec.name) : null, currency, units, avgCostCcy: avgCost, priceCcy: price, exchangeRateThb: fx,
      accountNo: rec.account_no !== null && rec.account_no !== undefined ? String(rec.account_no) : null,
      industry: rec.industry !== null && rec.industry !== undefined && String(rec.industry).trim() !== '' ? String(rec.industry).trim() : null,
      asOf: typeof rec.as_of === 'string' && rec.as_of ? rec.as_of : asOf ?? null,
      notes: rec.notes ? String(rec.notes) : null,
    });
  }
  return { rows, warnings };
}

/* ───────────────────────── Export ───────────────────────── */

type Cell = string | number | null | { f: string; t?: 'n' };
const F = (f: string): Cell => ({ f, t: 'n' });

/**
 * Write the sheet in the same sectioned layout as the original workbook, with
 * live formulas for the derived columns so it keeps working when opened in Excel.
 * A hidden `id` column keeps re-imports stable.
 */
export function buildInvestmentSheet(rows: HoldingInput[], opts: { asOf?: string } = {}): XLSX.WorkSheet {
  const funds = rows.filter((r) => r.section === 'Fund');
  const stocks = rows.filter((r) => r.section === 'Stock');
  const cash = rows.filter((r) => r.section === 'Cash');
  const usdRate = rows.find((r) => r.currency === 'USD')?.exchangeRateThb ?? 1;
  const asOf = opts.asOf ?? new Date().toISOString().slice(0, 10);

  const aoa: Cell[][] = [];
  const push = (r: Cell[]) => { aoa.push(r); return aoa.length; }; // returns 1-based row number
  const fmt = (n: number) => n.toFixed(4);

  push(['INVESTMENT PORTFOLIO DETAIL']);
  push([`Source: Finance Command Center (Edit records) · As of ${asOf} · Exchange Rate: 1 USD = ${fmt(usdRate)} THB`]);
  push([]);

  // ── Funds (per-unit in THB)
  push([`ONSHORE — MUTUAL FUNDS (THB)`]);
  push(['symbol', 'units', 'currency', 'avg_cost_thb', 'cost_amount_thb', 'nav', 'market_value_thb', 'unrealized_pl_thb', 'unrealized_pl_pct', 'account_no', 'as_of', 'id', 'industry', 'exchange_rate_thb', 'name', 'notes']);
  const fStart = aoa.length + 1;
  for (const h of funds) {
    const n = push([h.symbol, h.units, h.currency, h.avgCostCcy, null, h.priceCcy, null, null, null, h.accountNo ?? '', h.asOf ?? '', h.id, h.industry ?? '', h.exchangeRateThb, h.name ?? '', h.notes ?? '']);
    aoa[n - 1][4] = F(`B${n}*D${n}*N${n}`);
    aoa[n - 1][6] = F(`B${n}*F${n}*N${n}`);
    aoa[n - 1][7] = F(`G${n}-E${n}`);
    aoa[n - 1][8] = F(`IF(E${n}=0,0,(G${n}-E${n})/E${n})`);
  }
  const fEnd = aoa.length;
  const fTotal = push(['Total Funds', null, null, null, funds.length ? F(`SUM(E${fStart}:E${fEnd})`) : 0, null, funds.length ? F(`SUM(G${fStart}:G${fEnd})`) : 0, funds.length ? F(`SUM(H${fStart}:H${fEnd})`) : 0, null]);
  aoa[fTotal - 1][8] = F(`IF(E${fTotal}=0,0,H${fTotal}/E${fTotal})`);
  push([]);

  // ── Stocks (per-unit in USD, converted with the row's FX rate)
  push([`OFFSHORE — US STOCKS (USD → THB @ ${fmt(usdRate)})`]);
  push(['symbol', 'quantity', 'currency', 'avg_cost_usd', 'cost_amount_usd', 'cost_amount_thb', 'mkt_price_usd', 'market_value_usd', 'market_value_thb', 'unrealized_pl_thb', 'unrealized_pl_pct', 'account_no', 'exchange_rate_thb', 'as_of', 'id', 'industry', 'name', 'notes']);
  const sStart = aoa.length + 1;
  for (const h of stocks) {
    const n = push([h.symbol, h.units, h.currency, h.avgCostCcy, null, null, h.priceCcy, null, null, null, null, h.accountNo ?? '', h.exchangeRateThb, h.asOf ?? '', h.id, h.industry ?? '', h.name ?? '', h.notes ?? '']);
    aoa[n - 1][4] = F(`B${n}*D${n}`);
    aoa[n - 1][5] = F(`E${n}*M${n}`);
    aoa[n - 1][7] = F(`B${n}*G${n}`);
    aoa[n - 1][8] = F(`H${n}*M${n}`);
    aoa[n - 1][9] = F(`I${n}-F${n}`);
    aoa[n - 1][10] = F(`IF(F${n}=0,0,(I${n}-F${n})/F${n})`);
  }
  const sEnd = aoa.length;
  const sTotal = push(['Total Stocks', null, null, null, stocks.length ? F(`SUM(E${sStart}:E${sEnd})`) : 0, stocks.length ? F(`SUM(F${sStart}:F${sEnd})`) : 0, null, stocks.length ? F(`SUM(H${sStart}:H${sEnd})`) : 0, stocks.length ? F(`SUM(I${sStart}:I${sEnd})`) : 0, stocks.length ? F(`SUM(J${sStart}:J${sEnd})`) : 0, null]);
  aoa[sTotal - 1][10] = F(`IF(F${sTotal}=0,0,J${sTotal}/F${sTotal})`);
  push([]);

  // ── Cash wallets
  push(['CASH WALLETS']);
  push(['account_type', 'currency', 'balance_ccy', 'exchange_rate_thb', 'balance_thb', 'account_no', 'as_of', 'id', 'industry', 'name', 'notes']);
  const cStart = aoa.length + 1;
  for (const h of cash) {
    const n = push([h.symbol, h.currency, h.units, h.exchangeRateThb, null, h.accountNo ?? '', h.asOf ?? '', h.id, h.industry ?? '', h.name ?? '', h.notes ?? '']);
    aoa[n - 1][4] = F(`C${n}*D${n}`);
  }
  const cEnd = aoa.length;
  const cTotal = push(['Total Cash', null, null, null, cash.length ? F(`SUM(E${cStart}:E${cEnd})`) : 0]);
  push([]);
  push(['PORTFOLIO TOTAL (THB)', F(`G${fTotal}+I${sTotal}+E${cTotal}`)]);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 26 }, { wch: 12 }, { wch: 9 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 28 }, { wch: 18 }];
  return ws;
}
