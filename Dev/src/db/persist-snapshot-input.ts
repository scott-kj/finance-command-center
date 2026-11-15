// ─────────────────────────────────────────────────────────────
// db/persist-snapshot-input.ts — Write a validated SnapshotInput
// (from domain/workbook.ts) into local.db as a full replace.
// Single transaction; parents before children; children cleared first.
// ─────────────────────────────────────────────────────────────

import { db } from '@/db';
import * as schema from '@/db/schema';
import type { SnapshotInput } from '@/domain/snapshot';
import { resolveFeeProperty, normalizeProperty } from '@/domain/normalize';

function s(v: unknown, fallback = ''): string {
  return v === undefined || v === null ? fallback : String(v);
}
function sOrNull(v: unknown): string | null {
  const x = s(v);
  return x === '' ? null : x;
}
function n(v: unknown, fallback = 0): number {
  const x = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(x) ? x : fallback;
}

export async function persistSnapshotInput(input: SnapshotInput, fileName: string): Promise<{ records: number }> {
  const now = new Date().toISOString();
  const normalizedProps = input.properties.map(normalizeProperty);
  let records = 0;

  await db.transaction(async (tx) => {
    // Clear children first, then parents.
    await tx.delete(schema.rentalFees);
    await tx.delete(schema.properties);
    await tx.delete(schema.assets);
    await tx.delete(schema.transactions);
    await tx.delete(schema.insurancePolicies);
    await tx.delete(schema.taxDeductions);
    await tx.delete(schema.milestones);

    for (const p of normalizedProps) {
      await tx.insert(schema.properties).values({
        id: p.id,
        name: p.name,
        unitNumber: p.unitNumber,
        roomNumber: p.roomNumber,
        status: p.status,
        purchasePrice: p.purchasePrice,
        marketValue: p.marketValue,
        outstandingLoan: p.outstandingLoan,
        monthlyRent: p.monthlyRent,
        monthlyMortgage: p.monthlyMortgage,
        netCashFlow: p.netCashFlow,
        tenantName: p.tenantName ?? null,
        leaseExpiry: p.leaseExpiry ?? null,
        equityPercent: p.equityPercent,
        syncedAt: now,
      });
      records++;
    }

    for (const f of input.rentalFees) {
      const unitNumber = s(f.unitNumber ?? f.room_number ?? f.unit_number, 'Unknown');
      const prop = resolveFeeProperty({ propertyId: sOrNull(f.propertyId), unitNumber }, normalizedProps);
      await tx.insert(schema.rentalFees).values({
        id: s(f.id),
        propertyId: prop?.id ?? null,
        unitNumber,
        period: s(f.period),
        amount: n(f.amount),
        rentAmount: f.rentAmount === undefined || f.rentAmount === null || f.rentAmount === '' ? null : n(f.rentAmount),
        utilitiesAmount: f.utilitiesAmount === undefined || f.utilitiesAmount === null || f.utilitiesAmount === '' ? null : n(f.utilitiesAmount),
        status: s(f.status, 'Paid'),
        tenantName: sOrNull(f.tenantName),
        paymentDate: sOrNull(f.paymentDate),
        notes: sOrNull(f.notes),
        source: 'excel',
        syncedAt: now,
      });
      records++;
    }

    for (const a of input.assets) {
      await tx.insert(schema.assets).values({
        id: s(a.id),
        name: s(a.name),
        category: s(a.category, 'Other'),
        type: s(a.type) === 'Liability' ? 'Liability' : 'Asset',
        currentValue: Math.abs(n(a.currentValue)),
        purchaseValue: Math.abs(n(a.purchaseValue, n(a.currentValue))),
        growthRate: n(a.growthRate),
        interestRate: n(a.interestRate),
        lastUpdated: now.slice(0, 10),
        notes: sOrNull(a.notes),
        syncedAt: now,
      });
      records++;
    }

    for (const t of input.transactions) {
      await tx.insert(schema.transactions).values({
        id: s(t.id),
        description: s(t.description),
        date: s(t.date, now.slice(0, 10)),
        type: s(t.type, 'Expense'),
        category: s(t.category, 'General'),
        amount: n(t.amount),
        account: sOrNull(t.account),
        recurring: t.recurring === true,
        source: 'excel',
        notes: sOrNull(t.notes),
        syncedAt: now,
      });
      records++;
    }

    for (const i of input.insurancePolicies) {
      await tx.insert(schema.insurancePolicies).values({
        id: s(i.id),
        policyName: s(i.policyName),
        provider: s(i.provider, 'General'),
        type: s(i.type, 'Life'),
        coverage: n(i.coverage),
        annualPremium: n(i.annualPremium),
        status: s(i.status, 'Active'),
        beneficiary: s(i.beneficiary, 'Self'),
        startDate: s(i.startDate, now.slice(0, 10)),
        maturityDate: s(i.maturityDate),
        taxDeductible: i.taxDeductible === true,
        syncedAt: now,
      });
      records++;
    }

    for (const t of input.taxDeductions) {
      await tx.insert(schema.taxDeductions).values({
        id: s(t.id),
        item: s(t.item),
        taxYear: Math.round(n(t.taxYear, new Date().getFullYear() + 543)),
        category: s(t.category, 'General'),
        amount: n(t.amount),
        maxDeductible: n(t.maxDeductible, n(t.amount)),
        claimed: t.claimed === true,
        documentRef: sOrNull(t.documentRef),
        syncedAt: now,
      });
      records++;
    }

    for (const m of input.milestones) {
      await tx.insert(schema.milestones).values({
        id: s(m.id),
        milestone: s(m.milestone),
        phase: s(m.phase, ''),
        targetYear: Math.round(n(m.targetYear)),
        targetAge: Math.round(n(m.targetAge)),
        targetNetWorth: n(m.targetNetWorth),
        status: s(m.status, 'Upcoming'),
        keyActions: sOrNull(m.keyActions),
        syncedAt: now,
      });
      records++;
    }

    // User settings: only overwrite fields the workbook actually provides.
    const us = input.userSettings ?? {};
    const provided: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(us)) if (v !== undefined && v !== null && v !== '') provided[k] = v;
    const settingsRow = { ...provided, dataSourceFile: fileName, dataSourceUploadedAt: now, updatedAt: now };
    await tx
      .insert(schema.userSettings)
      .values({ id: 'current_user', ...settingsRow } as typeof schema.userSettings.$inferInsert)
      .onConflictDoUpdate({ target: schema.userSettings.id, set: settingsRow as Partial<typeof schema.userSettings.$inferInsert> });

    await tx.insert(schema.syncLog).values({ source: 'excel', dbName: fileName, status: 'success', records, startedAt: now, endedAt: now });
  });

  return { records };
}
