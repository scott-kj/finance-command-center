// ─────────────────────────────────────────────────────────────
// import-invoice.ts — Invoice.xlsx → Invoice_Fees sheet of Reference_Data_Master.xlsx
//
// Invoice.xlsx layout (as maintained by the owner):
//   • One sheet per room (e.g. "901", "902"): a monthly invoice with a
//     period line ("ก.ค. 2026" / "July 2026") and itemised rows
//     (rent, electricity, water, internet, other, total).
//   • "Statistics": a matrix period × room of total amounts invoiced.
//
// Output rows: id, room_number, period, amount (total), rent_amount &
// utilities_amount (only when the per-room invoice sheet itemises that
// period — historical rows keep them blank), status, tenant_name,
// payment_date, notes.
//
// Usage: npx tsx scripts/import-invoice.ts [Invoice.xlsx] [Reference_Data_Master.xlsx]
// ─────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';
import * as fs from 'fs';
import * as path from 'path';
import { workbookDir, defaultMasterWorkbookPath } from '../src/server/paths';

export interface InvoiceFeeRow {
  id: string;
  room_number: string;
  period: string;
  amount: number;
  rent_amount: number | '';
  utilities_amount: number | '';
  status: 'Paid' | 'Vacant' | 'Partial' | 'Pending';
  tenant_name: string;
  payment_date: string;
  notes: string;
}

const THAI_MONTHS: Record<string, number> = { 'ม.ค.': 1, 'ก.พ.': 2, 'มี.ค.': 3, 'เม.ย.': 4, 'พ.ค.': 5, 'มิ.ย.': 6, 'ก.ค.': 7, 'ส.ค.': 8, 'ก.ย.': 9, 'ต.ค.': 10, 'พ.ย.': 11, 'ธ.ค.': 12 };
const EN_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** "ก.ค. 2026" | "July 2026" | "2026-07" → "2026-07" (Buddhist-era years are converted). */
export function parsePeriodLabel(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  const iso = s.match(/^(\d{4})-(\d{2})$/);
  if (iso) return s;
  const parts = s.split(/\s+/);
  if (parts.length < 2) return null;
  const monthTok = parts[0];
  let year = Number(parts[parts.length - 1]);
  if (!Number.isFinite(year)) return null;
  if (year > 2400) year -= 543;
  let month = THAI_MONTHS[monthTok] ?? 0;
  if (!month) {
    const idx = EN_MONTHS.findIndex((m) => m.startsWith(monthTok.toLowerCase().replace('.', '')));
    month = idx + 1;
  }
  if (!month) return null;
  return `${year}-${String(month).padStart(2, '0')}`;
}

function num(v: unknown): number {
  if (typeof v === 'number') return v;
  const n = Number(String(v ?? '').replace(/[฿,\s]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

const RENT_LABELS = /ค่าเช่า|rent/i;
const UTILITY_LABELS = /ค่าไฟ|ค่าน้ำ|อินเทอร์เน็ต|electric|water|internet|utility/i;
const TOTAL_LABELS = /^รวม|total/i;

/** Parse one per-room invoice sheet into { period, rent, utilities, total }. */
export function parseRoomInvoiceSheet(ws: XLSX.WorkSheet): { period: string | null; rent: number; utilities: number; total: number } {
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null });
  let period: string | null = null;
  let rent = 0, utilities = 0, total = 0;
  for (const row of rows) {
    const cells = row.map((c) => (c === null || c === undefined ? '' : String(c).trim()));
    if (!period) {
      for (const c of cells) {
        const p = parsePeriodLabel(c);
        if (p) { period = p; break; }
      }
    }
    // Item rows: [no, label, cost]
    const label = cells[1] ?? '';
    const cost = row[2];
    if (TOTAL_LABELS.test(label)) total = num(cost);
    else if (RENT_LABELS.test(label)) rent += num(cost);
    else if (UTILITY_LABELS.test(label)) utilities += num(cost);
  }
  if (!total) total = rent + utilities;
  return { period, rent, utilities, total };
}

export function buildInvoiceFees(invoiceWb: XLSX.WorkBook, opts: { contractRent?: Record<string, number>; tenantByRoom?: Record<string, string> } = {}): InvoiceFeeRow[] {
  const rows = new Map<string, InvoiceFeeRow>();
  const key = (room: string, period: string) => `${room}|${period}`;

  // 1. Statistics matrix → totals for every period × room
  const stats = invoiceWb.Sheets['Statistics'];
  if (stats) {
    const m = XLSX.utils.sheet_to_json<unknown[]>(stats, { header: 1, defval: null });
    const header = (m[0] ?? []).map((c) => (c === null ? '' : String(c).trim()));
    for (const r of m.slice(1)) {
      const period = parsePeriodLabel(r[0]);
      if (!period) continue;
      for (let c = 1; c < header.length; c++) {
        const room = header[c];
        if (!room) continue;
        const raw = r[c];
        if (raw === null || raw === undefined || raw === '') continue; // room not yet owned/tracked that month
        const amount = num(raw);
        const contract = opts.contractRent?.[room];
        let status: InvoiceFeeRow['status'] = 'Paid';
        if (amount === 0) status = 'Vacant';
        else if (contract && amount < contract * 0.5) status = 'Partial';
        rows.set(key(room, period), {
          id: `inv-${room}-${period}`,
          room_number: room,
          period,
          amount,
          rent_amount: '',
          utilities_amount: '',
          status,
          tenant_name: opts.tenantByRoom?.[room] ?? '',
          payment_date: '',
          notes: status === 'Vacant' ? 'No invoice — vacant / turnover' : status === 'Partial' ? 'Partial month' : 'From Invoice.xlsx Statistics',
        });
      }
    }
  }

  // 2. Per-room invoice sheets → itemised rent / utilities for that period
  for (const name of invoiceWb.SheetNames) {
    if (!/^\d{3,5}$/.test(name)) continue;
    const parsed = parseRoomInvoiceSheet(invoiceWb.Sheets[name]);
    if (!parsed.period) continue;
    const k = key(name, parsed.period);
    const existing = rows.get(k);
    const row: InvoiceFeeRow = existing ?? {
      id: `inv-${name}-${parsed.period}`,
      room_number: name,
      period: parsed.period,
      amount: parsed.total,
      rent_amount: '',
      utilities_amount: '',
      status: 'Paid',
      tenant_name: opts.tenantByRoom?.[name] ?? '',
      payment_date: '',
      notes: '',
    };
    row.amount = parsed.total || row.amount;
    row.rent_amount = parsed.rent;
    row.utilities_amount = parsed.utilities;
    row.notes = `Itemised invoice: rent ${parsed.rent} + utilities ${parsed.utilities}`;
    rows.set(k, row);
  }

  return Array.from(rows.values()).sort((a, b) => b.period.localeCompare(a.period) || a.room_number.localeCompare(b.room_number));
}

/** Replace the Invoice_Fees sheet in the master workbook (other sheets untouched). */
export function writeInvoiceFeesSheet(masterPath: string, fees: InvoiceFeeRow[]): void {
  const wb = XLSX.readFile(masterPath);
  const ws = XLSX.utils.json_to_sheet(fees, { header: ['id', 'room_number', 'period', 'amount', 'rent_amount', 'utilities_amount', 'status', 'tenant_name', 'payment_date', 'notes'] });
  const idx = wb.SheetNames.indexOf('Invoice_Fees');
  if (idx >= 0) {
    wb.Sheets['Invoice_Fees'] = ws;
  } else {
    XLSX.utils.book_append_sheet(wb, ws, 'Invoice_Fees');
  }
  XLSX.writeFile(wb, masterPath);
}

if (require.main === module) {
  const invoicePath = process.argv[2] ?? path.join(workbookDir(), 'Invoice.xlsx');
  const masterPath = process.argv[3] ?? defaultMasterWorkbookPath();
  if (!fs.existsSync(invoicePath) || !fs.existsSync(masterPath)) {
    console.error('Usage: tsx scripts/import-invoice.ts <Invoice.xlsx> <Reference_Data_Master.xlsx>');
    process.exit(1);
  }
  const master = XLSX.readFile(masterPath);
  const props = XLSX.utils.sheet_to_json<Record<string, unknown>>(master.Sheets['Properties'] ?? {});
  const contractRent: Record<string, number> = {};
  const tenantByRoom: Record<string, string> = {};
  for (const p of props) {
    const room = String(p.room_number ?? '');
    if (!room) continue;
    contractRent[room] = num(p.monthly_rent);
    if (p.tenant_name) tenantByRoom[room] = String(p.tenant_name);
  }
  const fees = buildInvoiceFees(XLSX.readFile(invoicePath), { contractRent, tenantByRoom });
  writeInvoiceFeesSheet(masterPath, fees);
  console.log(`Wrote ${fees.length} Invoice_Fees rows to ${masterPath}`);
}
