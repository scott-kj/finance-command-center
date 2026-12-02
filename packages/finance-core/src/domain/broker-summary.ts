// ─────────────────────────────────────────────────────────────
// domain/broker-summary.ts — Investment_Portfolio_Summary.xlsx (broker summary) → holdings
//
// The broker/summary workbook the user drops into Ref File/. Three input
// sheets, each a titled block with one header row and a trailing "Total":
//   • "Onshore (Funds)"    Symbol | Unit | Currency | Avg Cost (THB) | … | NAV | … | Account No.
//   • "Offshore (Stocks)"  Symbol | Quantity | CCY | Avg Cost (USD) | … | MKT Price (USD) | … | Account No.
//   • "Cash Statement"     Account Type | Currency | Total Balance (CCY) | Exchange Rate (THB) | … | Account No.
// "Portfolio Summary" is derived output and is ignored. Only inputs are read;
// everything else is recomputed by domain/holdings.ts.
// ─────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';
import { toNumber } from './normalize';
import type { HoldingInput, InvestmentSection } from './holdings';

export const SUMMARY_FILE = 'Investment_Portfolio_Summary.xlsx';

const SHEETS: Array<{ section: InvestmentSection; match: RegExp }> = [
  { section: 'Fund', match: /onshore|fund/i },
  { section: 'Stock', match: /offshore|stock|equit/i },
  { section: 'Cash', match: /cash/i },
];

/** "Avg Cost (THB)" → "avg cost thb"; "Currency (CCY)" → "currency ccy" */
const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function pick(rec: Record<string, unknown>, ...patterns: RegExp[]): unknown {
  for (const p of patterns) for (const k of Object.keys(rec)) if (p.test(k)) return rec[k];
  return undefined;
}

function detectUsdRate(cells: unknown[][]): number | null {
  for (const row of cells) for (const c of row) {
    if (typeof c !== 'string') continue;
    const m = c.match(/1\s*USD\s*[=≈~]\s*([\d.,]+)\s*THB/i);
    if (m) { const n = toNumber(m[1]); if (n > 0) return n; }
  }
  return null;
}

export interface SummaryParseResult {
  rows: HoldingInput[];
  warnings: string[];
  sheetsFound: string[];
  usdRate: number | null;
}

/**
 * Parse the broker-exported Investment_Portfolio_Summary.xlsx (funds, stocks, cash wallets; USD rate
 * detected from the sheet) into holding inputs. Never throws — problems are returned as warnings.
 */
export function parseInvestmentSummary(wb: XLSX.WorkBook, asOf?: string): SummaryParseResult {
  const rows: HoldingInput[] = [];
  const warnings: string[] = [];
  const sheetsFound: string[] = [];
  const seen = new Set<string>();
  let usdRate: number | null = null;

  // FX rate is only printed on the Offshore sheet; the Cash sheet carries it per row.
  for (const name of wb.SheetNames) {
    const cells = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null });
    usdRate = usdRate ?? detectUsdRate(cells);
  }

  for (const { section, match } of SHEETS) {
    const name = wb.SheetNames.find((n) => match.test(n) && !/summary|overview/i.test(n));
    if (!name) { warnings.push(`No sheet for ${section} holdings`); continue; }
    sheetsFound.push(name);
    const cells = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null });

    const headerIdx = cells.findIndex((r) => r.some((c) => typeof c === 'string' && /^(symbol|account type|ticker)$/i.test(c.trim())));
    if (headerIdx < 0) { warnings.push(`${name}: header row (Symbol / Account Type) not found`); continue; }
    const header = cells[headerIdx].map(norm);

    for (let i = headerIdx + 1; i < cells.length; i++) {
      const row = cells[i] ?? [];
      const first = row[0];
      if (first === null || first === undefined || first === '') continue;
      if (typeof first === 'string' && /^total/i.test(first.trim())) break;

      const rec: Record<string, unknown> = {};
      header.forEach((h, idx) => { if (h) rec[h] = row[idx]; });
      const symbol = String(first).trim();
      const currency = String(pick(rec, /^(currency|ccy)/) ?? 'THB').trim().toUpperCase() === 'USD' ? 'USD' : 'THB';
      const accountRaw = pick(rec, /account no/);
      const accountNo = accountRaw === null || accountRaw === undefined || accountRaw === '' ? null : String(accountRaw);

      let units: number, avgCost: number, price: number, fx: number;
      if (section === 'Cash') {
        units = toNumber(pick(rec, /balance ccy|^balance$|^total balance$/), 0);
        avgCost = 1; price = 1;
        fx = currency === 'THB' ? 1 : toNumber(pick(rec, /exchange rate/), 0) || usdRate || 0;
      } else {
        units = toNumber(pick(rec, /^unit|^quantity|^qty|^shares/), 0);
        avgCost = toNumber(pick(rec, /^avg cost|^average cost/), 0);
        price = toNumber(pick(rec, /^nav$|^mkt price|^market price|^price/), 0);
        if (avgCost === 0 && units > 0) {
          const cost = toNumber(pick(rec, currency === 'USD' ? /^cost amount usd/ : /^cost amount thb|^cost amount/), 0);
          if (cost > 0) avgCost = cost / units;
        }
        fx = currency === 'THB' ? 1 : toNumber(pick(rec, /exchange rate/), 0) || usdRate || 0;
      }
      if (fx <= 0) { warnings.push(`${name} row ${i + 1} (${symbol}): no USD→THB rate found, using 1`); fx = 1; }
      if (units <= 0) warnings.push(`${name} row ${i + 1} (${symbol}): zero units/balance`);

      let id = `inv-${section.toLowerCase()}-${slug(symbol)}`;
      if (seen.has(id)) { warnings.push(`${name}: duplicate "${symbol}" — suffixed`); id = `${id}-${rows.length}`; }
      seen.add(id);

      rows.push({ id, section, symbol, name: null, currency, units, avgCostCcy: avgCost, priceCcy: price, exchangeRateThb: fx, accountNo, industry: null, asOf: asOf ?? null, notes: null });
    }
  }
  return { rows, warnings, sheetsFound, usdRate };
}
