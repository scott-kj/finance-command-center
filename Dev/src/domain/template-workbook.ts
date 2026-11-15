// ─────────────────────────────────────────────────────────────
// generate-excel-template.ts — Blank Reference_Data_Master.xlsx
//
// Produces the sheet/column layout the importer (src/domain/workbook.ts)
// expects, with ONE clearly labelled sample row per sheet. It contains no
// personal figures; download your real data with /api/setup/export.
// ─────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';

const README = [
  { Sheet: 'Properties', Purpose: 'One row per income property. monthly_rent / monthly_mortgage are the canonical monthly schedule. room_number is the physical room used by Invoice_Fees; unit_number is the title-deed code.' },
  { Sheet: 'Invoice_Fees', Purpose: 'Actual rent collected per room per month (YYYY-MM). status: Paid | Partial | Pending | Vacant.' },
  { Sheet: 'Assets_Liabilities', Purpose: 'Balance sheet rows. type: Asset | Liability. Liabilities may be entered negative or positive; both are read as magnitudes. interest_rate in % p.a. (3.15 = 3.15%). Income-property rows must reuse the room/unit number in id or name so they reconcile with Properties.' },
  { Sheet: 'Transactions', Purpose: 'Monthly schedule for ONE reference month. type: Income | Expense | Investment | Transfer. Expenses negative. Rental and mortgage rows are advisory; Properties is authoritative.' },
  { Sheet: 'Insurance_Policies', Purpose: 'type: Life | Health | Property | Motor | Critical Illness. Dates YYYY-MM-DD.' },
  { Sheet: 'Tax_Deductions', Purpose: 'One row per allowance for the tax year (BE). amount = contributed, max_deductible = ceiling.' },
  { Sheet: 'Milestones', Purpose: 'Net-worth milestones. The largest target_net_worth is treated as the long-term freedom target.' },
  { Sheet: 'User_Assumptions', Purpose: 'field/value pairs: name, current_age, target_retirement_age, life_expectancy, target_net_worth, target_monthly_passive_income, assumed_inflation_rate, assumed_market_return, assumed_market_volatility, re_cap_rate_weight, re_comp_weight, re_book_weight (weights sum to 1).' },
  { Sheet: 'Sample rows', Purpose: 'Rows whose id starts with "sample-" are examples — delete them before uploading.' },
];

/** Build the blank Reference_Data_Master.xlsx template (README + one sample row per managed sheet) as an xlsx buffer. */
export function generateMasterExcelWorkbook(): Buffer {
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: Record<string, unknown>[]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);

  add('README', README);
  add('Properties', [
    { id: 'sample-prop-1', unit_number: '1001', room_number: '101', name: 'Sample Condo — Unit #1001 / Room 101', status: 'Rented', purchase_price: 1_000_000, market_value: 1_100_000, outstanding_loan: 800_000, monthly_rent: 6_000, monthly_mortgage: 5_000, tenant_name: '', lease_expiry: '2027-12-31' },
  ]);
  add('Invoice_Fees', [
    { id: 'sample-inv-101-2026-01', room_number: '101', period: '2026-01', amount: 6_000, status: 'Paid', tenant_name: '', payment_date: '2026-01-05', notes: '' },
  ]);
  add('Assets_Liabilities', [
    { id: 'sample-asset-re-101', name: 'Sample Condo — Unit #1001 / 101', type: 'Asset', category: 'Real Estate', value: 1_100_000, institution: '', account_number: '', interest_rate: 0, maturity_date: '' },
    { id: 'sample-asset-cash', name: 'Cash & Savings', type: 'Asset', category: 'Cash', value: 100_000, institution: '', account_number: '', interest_rate: 1.5, maturity_date: '' },
    { id: 'sample-liability-mortgage-101', name: 'Mortgage — Unit #1001 / 101', type: 'Liability', category: 'Real Estate', value: -800_000, institution: '', account_number: '', interest_rate: 3.5, maturity_date: '2048-12-31' },
  ]);
  add('Transactions', [
    { id: 'sample-txn-salary', description: 'Salary', date: '2026-01-25', type: 'Income', category: 'Salary', amount: 50_000, account: '', recurring: 'Yes' },
    { id: 'sample-txn-living', description: 'Living expenses', date: '2026-01-01', type: 'Expense', category: 'Living', amount: -20_000, account: '', recurring: 'Yes' },
    { id: 'sample-txn-dca', description: 'Index fund DCA', date: '2026-01-10', type: 'Investment', category: 'DCA', amount: -5_000, account: '', recurring: 'Yes' },
  ]);
  add('Insurance_Policies', [
    { id: 'sample-ins-1', policy_name: 'Term life', provider: '', type: 'Life', coverage: 1_000_000, annual_premium: 12_000, status: 'Active', beneficiary: '', start_date: '2024-01-01', maturity_date: '2044-01-01', tax_deductible: 'Yes' },
  ]);
  add('Tax_Deductions', [
    { id: 'sample-tax-personal', item: 'Personal allowance', tax_year: 2569, category: 'ค่าลดหย่อนส่วนตัว', amount: 60_000, max_deductible: 60_000, claimed: 'Yes' },
  ]);
  add('Milestones', [
    { id: 'sample-ms-1', milestone: 'First ฿5M', phase: 'Foundation', target_year: 2030, target_age: 35, target_net_worth: 5_000_000, status: 'Upcoming' },
  ]);
  add('User_Assumptions', [
    { field: 'name', value: '' },
    { field: 'current_age', value: '' },
    { field: 'target_retirement_age', value: 55 },
    { field: 'life_expectancy', value: 85 },
    { field: 'target_net_worth', value: '' },
    { field: 'target_monthly_passive_income', value: '' },
    { field: 'assumed_inflation_rate', value: 0.03 },
    { field: 'assumed_market_return', value: 0.08 },
    { field: 'assumed_market_volatility', value: 0.142 },
    { field: 're_cap_rate_weight', value: 0.4 },
    { field: 're_comp_weight', value: 0.4 },
    { field: 're_book_weight', value: 0.2 },
  ]);

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
