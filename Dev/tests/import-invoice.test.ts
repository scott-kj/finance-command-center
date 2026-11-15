import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { parsePeriodLabel, parseRoomInvoiceSheet, buildInvoiceFees } from '../scripts/import-invoice';

describe('import-invoice', () => {
  it('parses Thai, English and ISO period labels (BE years converted)', () => {
    expect(parsePeriodLabel('ก.ค. 2026')).toBe('2026-07');
    expect(parsePeriodLabel('ก.ค. 2569')).toBe('2026-07');
    expect(parsePeriodLabel('July 2026')).toBe('2026-07');
    expect(parsePeriodLabel('2026-07')).toBe('2026-07');
    expect(parsePeriodLabel('nonsense')).toBeNull();
  });

  it('itemises a room invoice sheet into rent / utilities / total', () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['ใบแจ้งหนี้ ห้อง 901'], ['ก.ค. 2026'], [], ['ลำดับ', 'รายการ', 'ราคา'],
      [1, 'ค่าเช่า', 9000], [2, 'ค่าไฟ', 510], [3, 'ค่าน้ำ', 80], [4, 'ค่าอินเทอร์เน็ต', '-'], [null, 'รวม', 9590],
    ]);
    expect(parseRoomInvoiceSheet(ws)).toEqual({ period: '2026-07', rent: 9000, utilities: 590, total: 9590 });
  });

  it('merges Statistics totals with itemised sheets and derives status', () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[null, '901', '902'], ['2026-06', 9350, 0], ['2026-07', 9590, 11015], ['2025-10', 200, 10900]]), 'Statistics');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['x'], ['July 2026'], [], ['No', 'Items', 'Cost'], [1, 'Rental', 10500], [2, 'Electricity', 420], [3, 'Water', 95], [null, 'Total', 11015]]), '902');
    const fees = buildInvoiceFees(wb, { contractRent: { '901': 9000, '902': 10500 } });
    expect(fees).toHaveLength(6);
    const jul902 = fees.find((f) => f.id === 'inv-902-2026-07')!;
    expect(jul902).toMatchObject({ amount: 11015, rent_amount: 10500, utilities_amount: 515, status: 'Paid' });
    expect(fees.find((f) => f.id === 'inv-902-2026-06')!.status).toBe('Vacant');
    expect(fees.find((f) => f.id === 'inv-901-2025-10')!.status).toBe('Partial');
    expect(fees.find((f) => f.id === 'inv-901-2026-07')!.rent_amount).toBe('');
    expect(fees[0].period >= fees[fees.length - 1].period).toBe(true);
  });
});
