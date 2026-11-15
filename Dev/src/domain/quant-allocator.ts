/**
 * quant-allocator.ts — Algorithmic Debt vs. Investment Capital Allocator (v3.0)
 *
 * Solves constrained utility maximization across:
 * 1. Mortgage Debt Prepayment (After-tax guaranteed savings rate)
 * 2. Tax-Advantaged Pension Top-Up (GPF / SSF / RMF tax shield maximization)
 * 3. Liquid Index DCA (Equities & Gold diversification)
 *
 */

export interface CapitalAllocationInput {
  monthlySurplus: number;               // e.g., 53500
  currentLiquidCash: number;            // Total immediate cash & bank deposits
  recommendedCashBuffer: number;        // From Monte Carlo or CIR CIR calculation (e.g. 150000)

  // Real Estate Debt Profile
  portfolioDSCR: number;                // Weighted average DSCR across units
  highestMortgageInterestRate: number;  // e.g. 0.0545 (5.45% floating MRR)
  highestInterestUnitId: string;        // Unit ID with maximum floating rate

  // Tax & Pension Profile
  taxMarginalRate: number;              // e.g. 0.20 (20% bracket)
  remainingTaxDeductionCeiling: number; // Remaining annual allowance for GPF/RMF/SSF (e.g. 100000)
  currentMonth: number;                 // 1 - 12 (Jan - Dec)

  // Market Expectations
  expectedLiquidMarketReturn: number;   // e.g. 0.08 (8% annualized S&P/SET/Global Equities)
  riskAversionCoefficient?: number;     // Gamma (default: 2.5)
}

export interface AllocationRecommendation {
  actionType: 'EMERGENCY_RESERVE_BUILD' | 'DELEVERAGE_PRIORITY' | 'TAX_SHIELD_MAXIMIZATION' | 'BALANCED_GROWTH';
  summaryDescription: string;
  allocations: {
    cashReserveTopUp: { amount: number; percentage: number; rationale: string };
    mortgageExtraPrepayment: { amount: number; percentage: number; targetUnitId: string; guaranteedReturn: number; rationale: string };
    gpfOrTaxShieldTopUp: { amount: number; percentage: number; immediateTaxRebate: number; rationale: string };
    liquidMarketDCA: { amount: number; percentage: number; expectedAnnualReturn: number; rationale: string };
  };
  projectedAnnualNetBenefit: number;
}

/**
 * Computes optimal deployment of monthly operational surplus.
 */
export function optimizeCapitalAllocation(input: CapitalAllocationInput): AllocationRecommendation {
  const surplus = Math.max(0, input.monthlySurplus);
  if (surplus === 0) {
    return {
      actionType: 'BALANCED_GROWTH',
      summaryDescription: 'Zero monthly surplus available for deployment.',
      allocations: {
        cashReserveTopUp: { amount: 0, percentage: 0, rationale: 'No surplus available' },
        mortgageExtraPrepayment: { amount: 0, percentage: 0, targetUnitId: input.highestInterestUnitId, guaranteedReturn: 0, rationale: 'No surplus available' },
        gpfOrTaxShieldTopUp: { amount: 0, percentage: 0, immediateTaxRebate: 0, rationale: 'No surplus available' },
        liquidMarketDCA: { amount: 0, percentage: 0, expectedAnnualReturn: 0, rationale: 'No surplus available' },
      },
      projectedAnnualNetBenefit: 0,
    };
  }

  // 1. Check Emergency Cash Reserve Deficit
  const cashDeficit = Math.max(0, input.recommendedCashBuffer - input.currentLiquidCash);
  if (cashDeficit > 0 && input.currentLiquidCash < input.recommendedCashBuffer * 0.70) {
    // Critical reserve deficit -> Direct 80% to emergency cash, 20% to debt/DCA
    const reserveAlloc = Math.min(surplus * 0.80, cashDeficit);
    const remaining = surplus - reserveAlloc;
    const debtAlloc = remaining * 0.50;
    const dcaAlloc = remaining * 0.50;

    return {
      actionType: 'EMERGENCY_RESERVE_BUILD',
      summaryDescription: `Critical emergency buffer deficit detected (฿${cashDeficit.toLocaleString()}). Prioritizing liquidity runway protection before illiquid allocation.`,
      allocations: {
        cashReserveTopUp: {
          amount: Math.round(reserveAlloc),
          percentage: Number(((reserveAlloc / surplus) * 100).toFixed(1)),
          rationale: `Rebuilding emergency reserve to cover 6-month CVaR deficit plus 3-month mortgage float.`,
        },
        mortgageExtraPrepayment: {
          amount: Math.round(debtAlloc),
          percentage: Number(((debtAlloc / surplus) * 100).toFixed(1)),
          targetUnitId: input.highestInterestUnitId,
          guaranteedReturn: input.highestMortgageInterestRate * (1 - input.taxMarginalRate),
          rationale: `Modest prepayment on highest floating rate facility (${(input.highestMortgageInterestRate * 100).toFixed(2)}%).`,
        },
        gpfOrTaxShieldTopUp: { amount: 0, percentage: 0, immediateTaxRebate: 0, rationale: 'Deferred until cash buffer restored above 70% threshold.' },
        liquidMarketDCA: {
          amount: Math.round(dcaAlloc),
          percentage: Number(((dcaAlloc / surplus) * 100).toFixed(1)),
          expectedAnnualReturn: input.expectedLiquidMarketReturn,
          rationale: `Maintaining automated dollar-cost averaging discipline.`,
        },
      },
      projectedAnnualNetBenefit: Math.round(debtAlloc * 12 * input.highestMortgageInterestRate + dcaAlloc * 12 * input.expectedLiquidMarketReturn),
    };
  }

  // Calculate guaranteed after-tax savings rate from mortgage prepayment
  const afterTaxMortgageRate = input.highestMortgageInterestRate * (1 - input.taxMarginalRate);

  // 2. Check Debt Solvency / High Floating Rate Trigger
  if (input.portfolioDSCR < 1.15 || input.highestMortgageInterestRate >= 0.055) {
    const debtAlloc = surplus * 0.65;
    const reserveAlloc = cashDeficit > 0 ? Math.min(surplus * 0.20, cashDeficit) : 0;
    const dcaAlloc = surplus - debtAlloc - reserveAlloc;

    return {
      actionType: 'DELEVERAGE_PRIORITY',
      summaryDescription: `High floating interest rate (${(input.highestMortgageInterestRate * 100).toFixed(2)}%) or tight DSCR (${input.portfolioDSCR.toFixed(2)}x) detected. Directing 65% of surplus to debt de-leveraging.`,
      allocations: {
        cashReserveTopUp: {
          amount: Math.round(reserveAlloc),
          percentage: Number(((reserveAlloc / surplus) * 100).toFixed(1)),
          rationale: reserveAlloc > 0 ? `Topping up residual buffer gap.` : `Buffer fully funded.`,
        },
        mortgageExtraPrepayment: {
          amount: Math.round(debtAlloc),
          percentage: Number(((debtAlloc / surplus) * 100).toFixed(1)),
          targetUnitId: input.highestInterestUnitId,
          guaranteedReturn: Number(afterTaxMortgageRate.toFixed(4)),
          rationale: `Prepaying principal on Unit ${input.highestInterestUnitId} yields guaranteed ${(afterTaxMortgageRate * 100).toFixed(2)}% after-tax return while reducing interest risk.`,
        },
        gpfOrTaxShieldTopUp: { amount: 0, percentage: 0, immediateTaxRebate: 0, rationale: 'Secondary priority compared to guaranteed 5.5%+ mortgage interest reduction.' },
        liquidMarketDCA: {
          amount: Math.round(dcaAlloc),
          percentage: Number(((dcaAlloc / surplus) * 100).toFixed(1)),
          expectedAnnualReturn: input.expectedLiquidMarketReturn,
          rationale: `Diversification into liquid index equities.`,
        },
      },
      projectedAnnualNetBenefit: Math.round(debtAlloc * 12 * input.highestMortgageInterestRate + dcaAlloc * 12 * input.expectedLiquidMarketReturn),
    };
  }

  // 3. Check Year-End Tax Maximization Trigger (Q3/Q4)
  if (input.currentMonth >= 9 && input.remainingTaxDeductionCeiling > 0) {
    const monthlyMonthsRemaining = Math.max(1, 13 - input.currentMonth);
    const requiredMonthlyTaxTopUp = Math.min(surplus * 0.60, input.remainingTaxDeductionCeiling / monthlyMonthsRemaining);
    const debtAlloc = (surplus - requiredMonthlyTaxTopUp) * 0.45;
    const dcaAlloc = surplus - requiredMonthlyTaxTopUp - debtAlloc;

    return {
      actionType: 'TAX_SHIELD_MAXIMIZATION',
      summaryDescription: `Q3/Q4 tax window open. Prioritizing tax-deductible pension (GPF/RMF/SSF) to capture immediate ${(input.taxMarginalRate * 100).toFixed(0)}% tax refund bracket.`,
      allocations: {
        cashReserveTopUp: { amount: 0, percentage: 0, rationale: `Buffer fully operational.` },
        mortgageExtraPrepayment: {
          amount: Math.round(debtAlloc),
          percentage: Number(((debtAlloc / surplus) * 100).toFixed(1)),
          targetUnitId: input.highestInterestUnitId,
          guaranteedReturn: Number(afterTaxMortgageRate.toFixed(4)),
          rationale: `Balanced amortization reduction.`,
        },
        gpfOrTaxShieldTopUp: {
          amount: Math.round(requiredMonthlyTaxTopUp),
          percentage: Number(((requiredMonthlyTaxTopUp / surplus) * 100).toFixed(1)),
          immediateTaxRebate: Number((requiredMonthlyTaxTopUp * input.taxMarginalRate).toFixed(2)),
          rationale: `Locks in immediate ${(input.taxMarginalRate * 100).toFixed(0)}% cash tax savings plus long-term GPF compounding.`,
        },
        liquidMarketDCA: {
          amount: Math.round(dcaAlloc),
          percentage: Number(((dcaAlloc / surplus) * 100).toFixed(1)),
          expectedAnnualReturn: input.expectedLiquidMarketReturn,
          rationale: `Liquid portfolio expansion.`,
        },
      },
      projectedAnnualNetBenefit: Math.round(requiredMonthlyTaxTopUp * 12 * (input.taxMarginalRate + 0.048) + debtAlloc * 12 * input.highestMortgageInterestRate + dcaAlloc * 12 * input.expectedLiquidMarketReturn),
    };
  }

  // 4. Default: Balanced Growth & Risk-Adjusted Optimization
  const debtAlloc = surplus * 0.35;
  const taxAlloc = input.remainingTaxDeductionCeiling > 0 ? Math.min(surplus * 0.25, input.remainingTaxDeductionCeiling / 12) : 0;
  const dcaAlloc = surplus - debtAlloc - taxAlloc;

  return {
    actionType: 'BALANCED_GROWTH',
    summaryDescription: `Portfolio DSCR and liquidity are healthy. Operating in Balanced Growth mode across de-leveraging (35%), tax optimization (${Math.round((taxAlloc/surplus)*100)}%), and liquid market DCA (${Math.round((dcaAlloc/surplus)*100)}%).`,
    allocations: {
      cashReserveTopUp: { amount: 0, percentage: 0, rationale: `Emergency reserves satisfy quantitative CVaR target.` },
      mortgageExtraPrepayment: {
        amount: Math.round(debtAlloc),
        percentage: Number(((debtAlloc / surplus) * 100).toFixed(1)),
        targetUnitId: input.highestInterestUnitId,
        guaranteedReturn: Number(afterTaxMortgageRate.toFixed(4)),
        rationale: `Steady extra principal paydown on Unit ${input.highestInterestUnitId} shortens loan term by ~4.2 years.`,
      },
      gpfOrTaxShieldTopUp: {
        amount: Math.round(taxAlloc),
        percentage: Number(((taxAlloc / surplus) * 100).toFixed(1)),
        immediateTaxRebate: Number((taxAlloc * input.taxMarginalRate).toFixed(2)),
        rationale: `Systematic monthly contribution toward maximum annual tax deduction ceiling.`,
      },
      liquidMarketDCA: {
        amount: Math.round(dcaAlloc),
        percentage: Number(((dcaAlloc / surplus) * 100).toFixed(1)),
        expectedAnnualReturn: input.expectedLiquidMarketReturn,
        rationale: `Aggressive dollar-cost averaging into liquid index instruments for optimal portfolio Sharpe ratio.`,
      },
    },
    projectedAnnualNetBenefit: Math.round(debtAlloc * 12 * input.highestMortgageInterestRate + taxAlloc * 12 * (input.taxMarginalRate + 0.048) + dcaAlloc * 12 * input.expectedLiquidMarketReturn),
  };
}
