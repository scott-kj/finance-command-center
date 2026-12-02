import { createEmptyWorkspace, validateWorkspace, type WorkspaceData } from './validation';

/** Invented examples, generated independently from any real workbook or account. */
export function createDemoWorkspace(): WorkspaceData {
  const input = createEmptyWorkspace();
  input.userSettings = { ...input.userSettings, name: 'Demo workspace', currentAge: 32, targetRetirementAge: 55,
    lifeExpectancy: 85, targetNetWorth: 8_000_000, targetMonthlyPassiveIncome: 45_000 };
  input.properties = [{ id: 'demo-home', name: 'Example rental apartment', unitNumber: 'DEMO-101', roomNumber: '101',
    status: 'Rented', purchasePrice: 1_400_000, marketValue: 1_800_000, outstandingLoan: 900_000,
    monthlyRent: 10_500, monthlyMortgage: 7_000 }];
  input.assets = [
    { id: 'demo-savings', name: 'Emergency savings', type: 'Asset', category: 'Cash', currentValue: 240_000, purchaseValue: 240_000, interestRate: 1.5, growthRate: 0 },
    { id: 'demo-fund', name: 'EXAMPLE global fund', type: 'Asset', category: 'Investment', currentValue: 360_000, purchaseValue: 300_000, growthRate: 6, interestRate: 0 },
    { id: 'demo-loan', name: 'Apartment mortgage', type: 'Liability', category: 'Real Estate', currentValue: 900_000, purchaseValue: 1_000_000, interestRate: 4.5, growthRate: 0 },
  ];
  const month = new Date().toISOString().slice(0, 7);
  input.transactions = [
    { id: 'demo-salary', description: 'Monthly salary', date: `${month}-01`, type: 'Income', category: 'Salary', amount: 65_000, recurring: true },
    { id: 'demo-living', description: 'Monthly living costs', date: `${month}-01`, type: 'Expense', category: 'Living', amount: -24_000, recurring: true },
    { id: 'demo-insurance-payment', description: 'Insurance budget', date: `${month}-01`, type: 'Expense', category: 'Insurance', amount: -1_500, recurring: true },
    { id: 'demo-investment', description: 'EXAMPLE monthly investment', date: `${month}-01`, type: 'Investment', category: 'DCA', amount: -10_000, recurring: true },
  ];
  input.rentalFees = [{ id: 'demo-rent', unitNumber: '101', period: month, amount: 10_500, rentAmount: 10_500, utilitiesAmount: 0, status: 'Paid' }];
  input.holdings = [{ id: 'demo-holding', section: 'Fund', symbol: 'EXAMPLE', name: 'Example global fund', currency: 'THB', units: 12_000,
    avgCostCcy: 25, priceCcy: 30, exchangeRateThb: 1, industry: 'Broad market', notes: 'Invented example' }];
  input.insurancePolicies = [{ id: 'demo-policy', policyName: 'Example life cover', provider: 'Example insurer', type: 'Life', coverage: 1_000_000,
    annualPremium: 18_000, status: 'Active', beneficiary: 'Family', startDate: '2025-01-01', maturityDate: '2045-01-01', taxDeductible: true }];
  input.taxDeductions = [{ id: 'demo-tax', item: 'Example life premium', taxYear: new Date().getFullYear(), category: 'Life insurance', amount: 18_000,
    maxDeductible: 100_000, claimed: false }];
  input.milestones = [{ id: 'demo-goal', milestone: 'Build long-term financial independence', phase: 'Growth', targetYear: new Date().getFullYear() + 23,
    targetAge: 55, targetNetWorth: 8_000_000, status: 'In Progress', keyActions: null }];
  return validateWorkspace(input);
}
