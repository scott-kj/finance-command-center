/**
 * Synthetic Reference_Data_Master.xlsx fixture — built in memory so tests never
 * depend on personal data. All property and cash-flow figures are independently invented examples.
 */
import * as XLSX from 'xlsx';
import { buildInvestmentSheet, type HoldingInput } from '@/domain/portfolio-sheet';

export const FIXTURE_AS_OF = new Date('2026-08-25T00:00:00Z');

export const FIXTURE_HOLDINGS: HoldingInput[] = [
  { id: 'fund-k-usxndq', section: 'Fund', symbol: 'K-USXNDQ', name: 'Nasdaq fund', currency: 'THB', units: 1000, avgCostCcy: 20, priceCcy: 25, exchangeRateThb: 1, accountNo: null, asOf: '2026-08-01', notes: null },
  { id: 'stock-aapl', section: 'Stock', symbol: 'AAPL', name: 'Apple', currency: 'USD', units: 10, avgCostCcy: 150, priceCcy: 200, exchangeRateThb: 36, accountNo: null, asOf: '2026-08-01', notes: null },
  { id: 'cash-usd', section: 'Cash', symbol: 'USD wallet', name: null, currency: 'USD', units: 500, avgCostCcy: 1, priceCcy: 1, exchangeRateThb: 36, accountNo: null, asOf: '2026-08-01', notes: null },
];

function buildFixtureWorkbook(): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: Record<string, unknown>[]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);

  add('Properties', [
    { id: 'prop-example-901', unit_number: '9001', room_number: '901', name: 'Example 901', status: 'Rented', purchase_price: 900_000, market_value: 1_250_000, outstanding_loan: 650_000, monthly_rent: 9_000, monthly_mortgage: 5_500, tenant_name: 'A', lease_expiry: '2027-01-31' },
    { id: 'prop-example-902', unit_number: '9002', room_number: '902', name: 'Example 902', status: 'Rented', purchase_price: 1_450_000, market_value: 1_750_000, outstanding_loan: 1_100_000, monthly_rent: 10_500, monthly_mortgage: 8_000, tenant_name: 'B', lease_expiry: '2027-03-31' },
    { id: 'prop-example-903', unit_number: '9003', room_number: '903', name: 'Example 903', status: 'Rented', purchase_price: 2_400_000, market_value: 3_000_000, outstanding_loan: 1_800_000, monthly_rent: 15_000, monthly_mortgage: 12_000, tenant_name: 'C', lease_expiry: '2027-06-30' },
  ]);
  const fees: Record<string, unknown>[] = [];
  for (const [room, rent] of [['901', 9_000], ['902', 10_500], ['903', 15_000]] as const) {
    for (let m = 1; m <= 12; m++) fees.push({ id: `fee-${room}-2026-${String(m).padStart(2, '0')}`, room_number: room, period: `2026-${String(m).padStart(2, '0')}`, amount: rent, rent_amount: rent, utilities_amount: 0, status: 'Paid', payment_date: `2026-${String(m).padStart(2, '0')}-05` });
  }
  add('Invoice_Fees', fees);
  add('Assets_Liabilities', [
    { id: 'asset-re-901', name: 'Unit #9001 / 901', type: 'Asset', category: 'Real Estate', value: 1_250_000, purchase_value: 900_000 },
    { id: 'asset-re-902', name: 'Unit #9002 / 902', type: 'Asset', category: 'Real Estate', value: 1_750_000, purchase_value: 1_450_000 },
    { id: 'asset-re-903', name: 'Unit #9003 / 903', type: 'Asset', category: 'Real Estate', value: 3_000_000, purchase_value: 2_400_000 },
    { id: 'asset-cash', name: 'Example savings', type: 'Asset', category: 'Cash', value: 180_000, purchase_value: 180_000, interest_rate: 0.5 },
    { id: 'asset-gold', name: 'Gold bars', type: 'Asset', category: 'Gold', value: 260_000, purchase_value: 230_000 },
    { id: 'asset-gpf', name: 'GPF (กบข.)', type: 'Asset', category: 'Retirement', value: 640_000, purchase_value: 580_000 },
    { id: 'asset-coop', name: 'Cooperative shares', type: 'Asset', category: 'Cooperative', value: 360_000, purchase_value: 320_000 },
    { id: 'asset-funds', name: 'SSF/RMF', type: 'Asset', category: 'Investment', value: 220_000, purchase_value: 190_000 },
    { id: 'liability-mortgage-901', name: 'Example mortgage 901', type: 'Liability', category: 'Real Estate', value: -650_000, purchase_value: 900_000, interest_rate: 5.25 },
    { id: 'liability-mortgage-902', name: 'Example mortgage 902', type: 'Liability', category: 'Real Estate', value: -1_100_000, purchase_value: 1_450_000, interest_rate: 5.45 },
    { id: 'liability-mortgage-903', name: 'Example mortgage 903', type: 'Liability', category: 'Real Estate', value: -1_800_000, purchase_value: 2_400_000, interest_rate: 5.65 },
    { id: 'liability-coop-loan', name: 'Cooperative loan', type: 'Liability', category: 'Short-Term Debt', value: -75_000, purchase_value: 75_000, interest_rate: 6 },
  ]);
  add('Transactions', [
    { id: 'txn-salary', description: 'Example salary', date: '2026-08-25', type: 'Income', category: 'Salary', amount: 62_000, recurring: 'Yes' },
    { id: 'txn-stipend', description: 'Example supplementary income', date: '2026-08-25', type: 'Income', category: 'Stipends', amount: 18_000, recurring: 'Yes' },
    { id: 'txn-living', description: 'Living expenses', date: '2026-08-01', type: 'Expense', category: 'Living', amount: -28_000, recurring: 'Yes' },
    { id: 'txn-dca', description: 'Index fund DCA', date: '2026-08-10', type: 'Investment', category: 'DCA', amount: -7_500, recurring: 'Yes' },
  ]);
  add('Insurance_Policies', [
    { id: 'ins-life', policy_name: 'Example life policy', provider: 'Example insurer A', type: 'Life', coverage: 900_000, annual_premium: 18_000, status: 'Active', beneficiary: 'Family', start_date: '2020-01-01', maturity_date: '2040-01-01', tax_deductible: 'Yes' },
    { id: 'ins-health', policy_name: 'Health Plus', provider: 'Example insurer B', type: 'Health', coverage: 400_000, annual_premium: 9_000, status: 'Active', beneficiary: 'Self', start_date: '2024-01-01', maturity_date: '2044-01-01', tax_deductible: 'Yes' },
  ]);
  add('Tax_Deductions', [
    { id: 'tax-personal', item: 'Personal allowance', tax_year: 2569, category: 'ค่าลดหย่อนส่วนตัว', amount: 60_000, max_deductible: 60_000, claimed: 'Yes' },
    { id: 'tax-gpf', item: 'GPF contribution', tax_year: 2569, category: 'กบข.', amount: 84_000, max_deductible: 500_000, claimed: 'Yes' },
    { id: 'tax-life', item: 'Life premium', tax_year: 2569, category: 'ประกันชีวิต', amount: 18_000, max_deductible: 100_000, claimed: 'Yes' },
    { id: 'tax-interest', item: 'Mortgage interest', tax_year: 2569, category: 'ดอกเบี้ยบ้าน', amount: 45_000, max_deductible: 100_000, claimed: 'No' },
  ]);
  add('Milestones', [
    { id: 'ms-1', milestone: '฿2M net worth', phase: 'Foundation', target_year: 2026, target_age: 34, target_net_worth: 2_000_000, status: 'Achieved', key_actions: '' },
    { id: 'ms-2', milestone: '฿15M net worth', phase: 'Acceleration', target_year: 2035, target_age: 43, target_net_worth: 15_000_000, status: 'Upcoming', key_actions: '' },
  ]);
  add('User_Assumptions', [
    { field: 'name', value: 'Fixture User' },
    { field: 'current_age', value: 34 },
    { field: 'target_retirement_age', value: 55 },
    { field: 'life_expectancy', value: 85 },
    { field: 'target_net_worth', value: 15_000_000 },
    { field: 'target_monthly_passive_income', value: 100_000 },
    { field: 'assumed_inflation_rate', value: 0.03 },
    { field: 'assumed_market_return', value: 0.08 },
    { field: 'assumed_market_volatility', value: 0.142 },
    { field: 're_cap_rate_weight', value: 0.4 },
    { field: 're_comp_weight', value: 0.4 },
    { field: 're_book_weight', value: 0.2 },
  ]);
  XLSX.utils.book_append_sheet(wb, buildInvestmentSheet(FIXTURE_HOLDINGS, { asOf: '2026-08-01' }), 'Investment_Portfolio');
  return wb;
}

/** Round-trip through xlsx bytes so the parser sees exactly what Excel would save. */
export function fixtureWorkbookViaBuffer(): XLSX.WorkBook {
  const buf = XLSX.write(buildFixtureWorkbook(), { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return XLSX.read(buf, { type: 'buffer' });
}
