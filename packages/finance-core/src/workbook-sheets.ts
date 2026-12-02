import * as XLSX from 'xlsx';
import { buildInvestmentSheet } from './domain/portfolio-sheet';
import type { WorkspaceData } from './validation';

export const MANAGED_SHEETS = ['Properties', 'Invoice_Fees', 'Assets_Liabilities', 'Transactions', 'Insurance_Policies', 'Tax_Deductions', 'Milestones', 'User_Assumptions', 'Investment_Portfolio'] as const;
const blank = (v: unknown) => v === null || v === undefined ? '' : v;

export function buildManagedSheets(input: WorkspaceData): Record<(typeof MANAGED_SHEETS)[number], XLSX.WorkSheet> {
  const {properties: props, rentalFees: fees, assets, transactions: txs, insurancePolicies: insurance, taxDeductions: tax, milestones, userSettings: u, holdings} = input;
  return {
    Properties: XLSX.utils.json_to_sheet(
      [...props].sort((a, b) => a.id.localeCompare(b.id)).map((p) => ({
        id: p.id, unit_number: p.unitNumber, room_number: blank(p.roomNumber), name: p.name, status: p.status,
        purchase_price: p.purchasePrice, market_value: p.marketValue, outstanding_loan: p.outstandingLoan,
        monthly_rent: p.monthlyRent, monthly_mortgage: p.monthlyMortgage, tenant_name: blank(p.tenantName), lease_expiry: blank(p.leaseExpiry),
      })),
      { header: ['id', 'unit_number', 'room_number', 'name', 'status', 'purchase_price', 'market_value', 'outstanding_loan', 'monthly_rent', 'monthly_mortgage', 'tenant_name', 'lease_expiry'] },
    ),
    Invoice_Fees: XLSX.utils.json_to_sheet(
      [...fees].sort((a, b) => b.period.localeCompare(a.period) || a.unitNumber.localeCompare(b.unitNumber)).map((f) => ({
        id: f.id, property_id: blank(f.propertyId), room_number: f.unitNumber, period: f.period, amount: f.amount, rent_amount: blank(f.rentAmount), utilities_amount: blank(f.utilitiesAmount),
        status: f.status, tenant_name: blank(f.tenantName), payment_date: blank(f.paymentDate), notes: blank(f.notes),
      })),
      { header: ['id', 'property_id', 'room_number', 'period', 'amount', 'rent_amount', 'utilities_amount', 'status', 'tenant_name', 'payment_date', 'notes'] },
    ),
    Assets_Liabilities: XLSX.utils.json_to_sheet(
      assets.map((a) => ({
        id: a.id, name: a.name, type: a.type, category: a.category,
        // Liabilities are written negative to match the owner's original convention; the importer accepts either sign.
        value: a.type === 'Liability' ? -Math.abs(a.currentValue) : a.currentValue,
        purchase_value: a.purchaseValue, growth_rate: a.growthRate ?? 0,
        interest_rate: a.interestRate ?? 0, last_updated: blank(a.lastUpdated), notes: blank(a.notes),
      })),
      { header: ['id', 'name', 'type', 'category', 'value', 'purchase_value', 'growth_rate', 'interest_rate', 'last_updated', 'notes'] },
    ),
    Transactions: XLSX.utils.json_to_sheet(
      [...txs].sort((a, b) => b.date.localeCompare(a.date)).map((t) => ({
        id: t.id, description: t.description, date: t.date, type: t.type, category: t.category, amount: t.amount,
        account: blank(t.account), recurring: t.recurring ? 'Yes' : 'No', notes: blank(t.notes),
      })),
      { header: ['id', 'description', 'date', 'type', 'category', 'amount', 'account', 'recurring', 'notes'] },
    ),
    Insurance_Policies: XLSX.utils.json_to_sheet(
      insurance.map((i) => ({
        id: i.id, policy_name: i.policyName, provider: i.provider, type: i.type, coverage: i.coverage, annual_premium: i.annualPremium,
        status: i.status, beneficiary: i.beneficiary, start_date: i.startDate, maturity_date: i.maturityDate, tax_deductible: i.taxDeductible ? 'Yes' : 'No',
      })),
      { header: ['id', 'policy_name', 'provider', 'type', 'coverage', 'annual_premium', 'status', 'beneficiary', 'start_date', 'maturity_date', 'tax_deductible'] },
    ),
    Tax_Deductions: XLSX.utils.json_to_sheet(
      tax.map((t) => ({
        id: t.id, item: t.item, tax_year: t.taxYear, category: t.category, amount: t.amount, max_deductible: t.maxDeductible,
        claimed: t.claimed ? 'Yes' : 'No', document_ref: blank(t.documentRef),
      })),
      { header: ['id', 'item', 'tax_year', 'category', 'amount', 'max_deductible', 'claimed', 'document_ref'] },
    ),
    Milestones: XLSX.utils.json_to_sheet(
      [...milestones].sort((a, b) => a.targetYear - b.targetYear).map((m) => ({
        id: m.id, milestone: m.milestone, phase: m.phase, target_year: m.targetYear, target_age: m.targetAge,
        target_net_worth: m.targetNetWorth, status: m.status, key_actions: blank(m.keyActions),
      })),
      { header: ['id', 'milestone', 'phase', 'target_year', 'target_age', 'target_net_worth', 'status', 'key_actions'] },
    ),
    // Written from the database verbatim — no defaults, so the sheet always mirrors the Profile page.
    User_Assumptions: XLSX.utils.json_to_sheet(
      [
        ['name', u?.name],
        ['current_age', u?.currentAge],
        ['target_retirement_age', u?.targetRetirementAge],
        ['life_expectancy', u?.lifeExpectancy],
        ['target_net_worth', u?.targetNetWorth],
        ['target_monthly_passive_income', u?.targetMonthlyPassiveIncome],
        ['assumed_inflation_rate', u?.assumedInflationRate],
        ['assumed_market_return', u?.assumedMarketReturn],
        ['assumed_market_volatility', u?.assumedMarketVolatility],
        ['re_cap_rate_weight', u?.reCapRateWeight],
        ['re_comp_weight', u?.reCompWeight],
        ['re_book_weight', u?.reBookWeight],
        ['locale', u?.locale],
        ['theme', u?.theme],
      ].map(([field, value]) => ({ field, value: blank(value) })),
      { header: ['field', 'value'] },
    ),
    // Sectioned layout with live formulas (funds → stocks → cash → portfolio total); see domain/investments.ts.
    Investment_Portfolio: buildInvestmentSheet(holdings, { asOf: holdings.map((h) => h.asOf ?? '').sort().pop() || undefined }),
  };
}
