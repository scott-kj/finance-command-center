import { NextResponse } from 'next/server';
import { loadSnapshot, summarize } from '@/server/portfolio';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/portfolio/unified — the single read model for the whole UI.
 * Every figure comes from the domain engine via server/portfolio.ts.
 */
export async function GET() {
  try {
    const snapshot = await loadSnapshot();
    return NextResponse.json({
      success: true,
      timestamp: snapshot.asOf,
      data: {
        summary: summarize(snapshot),
        snapshot,
        // Row-level collections for tables (normalized)
        properties: snapshot.rows.properties,
        rentalFees: snapshot.rows.rentalFees,
        assets: snapshot.rows.assets,
        transactions: snapshot.cashflow.ledger,
        insurancePolicies: snapshot.rows.insurancePolicies,
        taxDeductions: snapshot.rows.taxDeductions,
        milestones: snapshot.rows.milestones,
        allocationRecommendation: snapshot.allocationRecommendation,
        cashflowForecasts: snapshot.cashflowForecast,
        warnings: snapshot.warnings,
      },
    });
  } catch (error) {
    console.error('[API portfolio/unified] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to build unified portfolio payload' }, { status: 500 });
  }
}
