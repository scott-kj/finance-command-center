// ─────────────────────────────────────────────────────────────
// server/portfolio.ts — load reference tables and build the snapshot.
// Server-only. Used by /api/portfolio/unified, workers and scripts.
// ─────────────────────────────────────────────────────────────
import { db, ensureDatabaseSchema } from '@/db';
import * as schema from '@/db/schema';
import { desc } from 'drizzle-orm';
import { buildPortfolioSnapshot, type PortfolioSnapshot } from '@/domain/snapshot';

/** Load all reference tables and run the domain engine. Nothing is computed here. */
export async function loadSnapshot(asOf = new Date()): Promise<PortfolioSnapshot> {
  await ensureDatabaseSchema();
  const [properties, rentalFees, assets, transactions, insurancePolicies, taxDeductions, milestones, valuationModels, forecasts, settingsRows, holdings] =
    await Promise.all([
      db.select().from(schema.properties),
      db.select().from(schema.rentalFees),
      db.select().from(schema.assets),
      db.select().from(schema.transactions),
      db.select().from(schema.insurancePolicies),
      db.select().from(schema.taxDeductions),
      db.select().from(schema.milestones),
      db.select().from(schema.assetValuationModels),
      db.select().from(schema.cashflowForecasts).orderBy(desc(schema.cashflowForecasts.generatedAt)).limit(1),
      db.select().from(schema.userSettings).limit(1),
      db.select().from(schema.investmentHoldings),
    ]);

  const rows = <T extends object>(xs: T[]) => xs as unknown as Record<string, unknown>[];
  return buildPortfolioSnapshot(
    {
      properties: rows(properties),
      rentalFees: rows(rentalFees),
      assets: rows(assets),
      transactions: rows(transactions),
      insurancePolicies: rows(insurancePolicies),
      taxDeductions: rows(taxDeductions),
      milestones: rows(milestones),
      holdings: rows(holdings),
      userSettings: (settingsRows[0] as unknown as Record<string, unknown>) ?? null,
      valuationModels,
      cashflowForecast: forecasts[0] ?? null,
    },
    asOf,
  );
}

/** Flattened, presentation-friendly view of the snapshot (kept stable for components). */
export function summarize(s: PortfolioSnapshot) {
  const { balanceSheet: bs, cashflow: cf, realEstate: re, freedom, profile } = s;
  return {
    netWorth: bs.netWorth,
    totalAssets: bs.totalAssets,
    totalLiabilities: bs.totalLiabilities,
    debtToAssetRatio: bs.debtToAssetRatio,
    equityMultiplier: bs.equityMultiplier,
    hhi: bs.hhi,
    concentrationCategory: bs.concentration.category,
    concentrationWeight: bs.concentration.weight,
    weightedAvgCostOfDebt: bs.weightedAvgCostOfDebt,
    tier1LiquidCash: bs.tiers.liquidCash,
    tier2SemiLiquid: bs.tiers.semiLiquid,
    tier3Illiquid: bs.tiers.illiquid,
    overallYield: bs.overallYield,
    holdingsYield: bs.holdingsYield,
    liquidRunwayMonths: s.liquidRunwayMonths,

    referenceMonth: cf.referenceMonth,
    monthlyGrossInflow: cf.grossInflow,
    monthlyGrossOutflow: cf.grossOutflow,
    monthlyNetSurplus: cf.liquidSurplus,
    totalEarnedIncome: cf.earnedIncome,
    salaryIncome: cf.salaryIncome,
    sideIncome: cf.sideIncome,
    otherEarnedIncome: cf.otherEarnedIncome,
    grossRentalRevenue: cf.grossRentalRevenue,
    realEstateMortgageExpenses: cf.mortgageExpense,
    netRentalCashFlow: cf.netRentalCashFlow,
    livingExpenses: cf.livingExpenses,
    insuranceExpenses: cf.insuranceExpenses,
    otherExpenses: cf.otherExpenses,
    dcaInvestments: cf.dcaInvestments,
    savingsRate: cf.savingsRate,
    liquidSurplusRate: cf.liquidSurplusRate,

    portfolioDSCR: re.dscr,
    grossRentCoverage: re.grossRentCoverage,
    portfolioLTV: re.ltv,
    portfolioCapRate: re.capRate,
    portfolioGrossYield: re.grossYield,
    reTotalMarketValue: re.totalMarketValue,
    reTotalOutstandingLoan: re.totalOutstandingLoan,
    reTotalEquity: re.totalEquity,
    reEquityPercent: re.equityPercent,
    reOccupancyRate: re.occupancyRate,
    reUnitCount: re.unitCount,

    freedomTarget: freedom.target,
    freedomProgress: freedom.progress,
    freedomEta: freedom.targetYear,
    freedomRequiredCAGR: freedom.requiredCAGR,
    nextMilestone: freedom.nextMilestone,

    estimatedAnnualTax: s.tax.estimatedTax,
    effectiveTaxRate: s.tax.effectiveRate,
    marginalTaxRate: s.tax.marginalRate,
    taxAllowanceHeadroom: s.tax.allowanceHeadroom,

    lifeCoverageGap: s.insurance.coverageGap,

    profileName: profile.name,
    profileAge: profile.currentAge,
    targetRetirementAge: profile.targetRetirementAge,
    targetNetWorth: profile.targetNetWorth,
    targetMonthlyPassiveIncome: profile.targetMonthlyPassiveIncome,
    dataSourceFile: profile.dataSourceFile,
    dataSourceUploadedAt: profile.dataSourceUploadedAt,
    warningCount: s.warnings.length,
    lastUpdated: s.asOf,
  };
}

export type UnifiedSummary = ReturnType<typeof summarize>;
