// ─────────────────────────────────────────────────────────────
// /api/setup/records — manual CRUD on the reference tables.
// Every write is validated against domain/record-schemas.ts; unknown
// keys are stripped so callers cannot mass-assign columns.
// Mutations require the app to be unlocked when a PIN is enabled (server/auth.ts).
// ─────────────────────────────────────────────────────────────

import { NextRequest, NextResponse } from 'next/server';
import { db, ensureDatabaseSchema } from '@/db';
import * as schema from '@/db/schema';
import { eq } from 'drizzle-orm';
import { recompute as queueRecompute } from '@/server/jobs';
import { requireUnlocked } from '@/server/auth';
import { randomUUID } from 'crypto';
import { CREATE_SCHEMAS, PATCH_SCHEMAS, normalizeTableName, type TableName } from '@/domain/record-schemas';
import { resolveFeeProperty, normalizeProperty } from '@/domain/normalize';
import { deriveHolding, normalizeHoldingInput } from '@/domain/portfolio-sheet';
import { listInvestments } from '@/server/investments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const TABLE_MAP = {
  properties: schema.properties,
  rentalFees: schema.rentalFees,
  assets: schema.assets,
  transactions: schema.transactions,
  insurancePolicies: schema.insurancePolicies,
  taxDeductions: schema.taxDeductions,
  milestones: schema.milestones,
  investments: schema.investmentHoldings,
} as const;

function bad(error: unknown, status = 400) {
  return NextResponse.json({ success: false, error, timestamp: new Date().toISOString() }, { status });
}

async function recompute(source: string) {
  queueRecompute(source);
}

export async function GET() {
  try {
    await ensureDatabaseSchema();
    const [properties, rentalFees, assets, transactions, insurancePolicies, taxDeductions, milestones, inv] = await Promise.all([
      db.select().from(schema.properties),
      db.select().from(schema.rentalFees),
      db.select().from(schema.assets),
      db.select().from(schema.transactions),
      db.select().from(schema.insurancePolicies),
      db.select().from(schema.taxDeductions),
      db.select().from(schema.milestones),
      listInvestments(),
    ]);
    return NextResponse.json({
      success: true,
      data: { properties, rentalFees, assets, transactions, insurancePolicies, taxDeductions, milestones, investments: inv.rows },
      meta: { investments: inv.totals },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[API] GET /api/setup/records error:', error);
    return bad('Failed to fetch setup records', 500);
  }
}

/** Derived columns that must stay consistent with their inputs. */
async function deriveProperty(values: Record<string, unknown>, existingId?: string) {
  const out: Record<string, unknown> = { ...values };
  if (existingId && (values.monthlyRent !== undefined || values.monthlyMortgage !== undefined || values.marketValue !== undefined || values.outstandingLoan !== undefined)) {
    const [row] = await db.select().from(schema.properties).where(eq(schema.properties.id, existingId));
    if (row) {
      const rent = (values.monthlyRent as number | undefined) ?? row.monthlyRent;
      const mort = (values.monthlyMortgage as number | undefined) ?? row.monthlyMortgage;
      const mv = (values.marketValue as number | undefined) ?? row.marketValue;
      const loan = (values.outstandingLoan as number | undefined) ?? row.outstandingLoan;
      out.netCashFlow = rent - mort;
      out.equityPercent = mv > 0 ? (mv - loan) / mv : 0;
    }
  }
  return out;
}

export async function PATCH(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    await ensureDatabaseSchema();
    const body = await request.json().catch(() => null);
    const table = normalizeTableName(body?.table);
    const id = typeof body?.id === 'string' ? body.id : null;
    if (!table || !id || typeof body?.changes !== 'object' || body.changes === null) {
      return bad('Missing required parameters: table, id, changes');
    }
    const parsed = PATCH_SCHEMAS[table].safeParse(body.changes);
    if (!parsed.success) return bad(parsed.error.flatten());
    const changes = parsed.data as Record<string, unknown>;
    if (Object.keys(changes).length === 0) return bad('No valid fields to update');

    const now = new Date().toISOString();
    let set: Record<string, unknown> = { ...changes, syncedAt: now };
    if (table === 'properties') set = { ...(await deriveProperty(changes, id)), syncedAt: now };
    if (table === 'rentalFees' && changes.unitNumber !== undefined) {
      const props = (await db.select().from(schema.properties)).map((p) => normalizeProperty(p as unknown as Record<string, unknown>));
      set.propertyId = resolveFeeProperty({ unitNumber: String(changes.unitNumber) }, props)?.id ?? null;
    }

    if (table === 'investments') {
      // Keep cash wallets consistent and THB rows at FX 1, whichever field was edited.
      const [row] = await db.select().from(schema.investmentHoldings).where(eq(schema.investmentHoldings.id, id));
      if (!row) return bad(`No investments record with id ${id}`, 404);
      const merged = normalizeHoldingInput({ ...row, ...changes });
      if (merged.currency === 'THB') merged.exchangeRateThb = 1;
      set = { ...merged, syncedAt: now };
      await db.update(schema.investmentHoldings).set(set as never).where(eq(schema.investmentHoldings.id, id));
      await recompute('record-edit');
      return NextResponse.json({ success: true, message: `Updated investments ${id}`, record: deriveHolding(merged), timestamp: now });
    }

    const t = TABLE_MAP[table];
    const result = await db.update(t).set(set as never).where(eq(t.id, id));
    if (result.rowsAffected === 0) return bad(`No ${table} record with id ${id}`, 404);

    await recompute('record-edit');
    return NextResponse.json({ success: true, message: `Updated ${table} ${id}`, timestamp: now });
  } catch (error) {
    console.error('[API] PATCH /api/setup/records error:', error);
    return bad('Failed to update record', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    await ensureDatabaseSchema();
    const body = await request.json().catch(() => null);
    const table = normalizeTableName(body?.table);
    if (!table || typeof body?.record !== 'object' || body.record === null) return bad('Missing required parameters: table, record');

    const parsed = CREATE_SCHEMAS[table].safeParse(body.record);
    if (!parsed.success) return bad(parsed.error.flatten());
    const rec = parsed.data as Record<string, unknown>;
    const now = new Date().toISOString();
    const id = (rec.id as string | undefined) || `${table}-${randomUUID().slice(0, 8)}`;

    switch (table as TableName) {
      case 'properties': {
        const rent = rec.monthlyRent as number, mort = rec.monthlyMortgage as number, mv = rec.marketValue as number, loan = rec.outstandingLoan as number;
        await db.insert(schema.properties).values({
          id, name: rec.name as string, unitNumber: rec.unitNumber as string, roomNumber: (rec.roomNumber as string | null) ?? null,
          status: rec.status as string, purchasePrice: rec.purchasePrice as number, marketValue: mv, outstandingLoan: loan,
          monthlyRent: rent, monthlyMortgage: mort, netCashFlow: rent - mort, equityPercent: mv > 0 ? (mv - loan) / mv : 0,
          tenantName: (rec.tenantName as string | null) ?? null, leaseExpiry: (rec.leaseExpiry as string | null) ?? null, syncedAt: now,
        });
        break;
      }
      case 'rentalFees': {
        const props = (await db.select().from(schema.properties)).map((p) => normalizeProperty(p as unknown as Record<string, unknown>));
        const prop = resolveFeeProperty({ unitNumber: rec.unitNumber as string }, props);
        await db.insert(schema.rentalFees).values({
          id, propertyId: prop?.id ?? null, unitNumber: rec.unitNumber as string, period: rec.period as string, amount: rec.amount as number,
          rentAmount: (rec.rentAmount as number | null | undefined) ?? null, utilitiesAmount: (rec.utilitiesAmount as number | null | undefined) ?? null,
          status: rec.status as string, tenantName: (rec.tenantName as string | null) ?? null, paymentDate: (rec.paymentDate as string | null) ?? null,
          notes: (rec.notes as string | null) ?? null, source: 'manual', syncedAt: now,
        });
        break;
      }
      case 'assets':
        await db.insert(schema.assets).values({
          id, name: rec.name as string, category: rec.category as string, type: rec.type as string,
          currentValue: rec.currentValue as number, purchaseValue: (rec.purchaseValue as number | undefined) ?? (rec.currentValue as number),
          growthRate: rec.growthRate as number, interestRate: rec.interestRate as number, lastUpdated: now.slice(0, 10),
          notes: (rec.notes as string | null) ?? null, syncedAt: now,
        });
        break;
      case 'transactions':
        await db.insert(schema.transactions).values({
          id, description: rec.description as string, date: rec.date as string, type: rec.type as string, category: rec.category as string,
          amount: rec.amount as number, account: (rec.account as string | null) ?? null, recurring: rec.recurring as boolean, source: 'manual',
          notes: (rec.notes as string | null) ?? null, syncedAt: now,
        });
        break;
      case 'insurancePolicies':
        await db.insert(schema.insurancePolicies).values({
          id, policyName: rec.policyName as string, provider: rec.provider as string, type: rec.type as string, coverage: rec.coverage as number,
          annualPremium: rec.annualPremium as number, status: rec.status as string, beneficiary: rec.beneficiary as string,
          startDate: rec.startDate as string, maturityDate: rec.maturityDate as string, taxDeductible: rec.taxDeductible as boolean, syncedAt: now,
        });
        break;
      case 'taxDeductions':
        await db.insert(schema.taxDeductions).values({
          id, item: rec.item as string, taxYear: rec.taxYear as number, category: rec.category as string, amount: rec.amount as number,
          maxDeductible: rec.maxDeductible as number, claimed: rec.claimed as boolean, documentRef: (rec.documentRef as string | null) ?? null, syncedAt: now,
        });
        break;
      case 'milestones':
        await db.insert(schema.milestones).values({
          id, milestone: rec.milestone as string, phase: rec.phase as string, targetYear: rec.targetYear as number, targetAge: rec.targetAge as number,
          targetNetWorth: rec.targetNetWorth as number, status: rec.status as string, keyActions: (rec.keyActions as string | null) ?? null, syncedAt: now,
        });
        break;
    }

    let record: unknown = undefined;
    if (table === 'investments') {
      const h = normalizeHoldingInput({
        id, section: rec.section as string, symbol: rec.symbol as string, name: (rec.name as string | null) ?? null,
        currency: rec.currency as string, units: rec.units as number, avgCostCcy: rec.avgCostCcy as number, priceCcy: rec.priceCcy as number,
        exchangeRateThb: rec.currency === 'THB' ? 1 : (rec.exchangeRateThb as number),
        accountNo: (rec.accountNo as string | null) ?? null, industry: (rec.industry as string | null) ?? null, asOf: (rec.asOf as string | null) ?? now.slice(0, 10), notes: (rec.notes as string | null) ?? null,
      });
      await db.insert(schema.investmentHoldings).values({ ...h, syncedAt: now });
      record = deriveHolding(h);
    }

    await recompute('record-add');
    return NextResponse.json({ success: true, message: `Inserted into ${table}`, id, record, timestamp: now }, { status: 201 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (/UNIQUE constraint/i.test(msg)) return bad('A record with the same id or unique key already exists', 409);
    console.error('[API] POST /api/setup/records error:', error);
    return bad('Failed to insert record', 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const locked = await requireUnlocked(request);
    if (locked) return locked;
    await ensureDatabaseSchema();
    const { searchParams } = new URL(request.url);
    const table = normalizeTableName(searchParams.get('table'));
    const id = searchParams.get('id');
    if (!table || !id) return bad('Missing required parameters: table, id');

    if (table === 'properties') {
      // Detach dependent fee rows rather than orphaning them.
      await db.update(schema.rentalFees).set({ propertyId: null }).where(eq(schema.rentalFees.propertyId, id));
    }
    const t = TABLE_MAP[table];
    const result = await db.delete(t).where(eq(t.id, id));
    if (result.rowsAffected === 0) return bad(`No ${table} record with id ${id}`, 404);

    await recompute('record-delete');
    return NextResponse.json({ success: true, message: `Deleted ${id} from ${table}` });
  } catch (error) {
    console.error('[API] DELETE /api/setup/records error:', error);
    return bad('Failed to delete record', 500);
  }
}
