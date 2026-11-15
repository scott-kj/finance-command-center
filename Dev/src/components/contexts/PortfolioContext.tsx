'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import type { InsurancePolicy, TaxDeduction, Milestone, Transaction } from '@/domain/types';
import type { PortfolioSnapshot } from '@/domain/snapshot';
import type { NormalizedAsset, NormalizedProperty, NormalizedRentalFee } from '@/domain/normalize';
import type { DataWarning } from '@/domain/engine';
import type { AllocationRecommendation } from '@/domain/quant-allocator';
import type { UnifiedSummary } from '@/server/portfolio';
import { apiFetch } from '@/lib/api';

export type { UnifiedSummary };

export interface PortfolioContextState {
  /** Flattened engine output for KPI cards. Null until loaded or on error. */
  summary: UnifiedSummary | null;
  /** Full engine output. Components should read from here for anything beyond a headline number. */
  snapshot: PortfolioSnapshot | null;
  properties: NormalizedProperty[];
  rentalFees: NormalizedRentalFee[];
  assets: NormalizedAsset[];
  /** Orchestrated monthly ledger (rent/mortgage rows derived from Properties) */
  transactions: Transaction[];
  insurancePolicies: InsurancePolicy[];
  taxDeductions: TaxDeduction[];
  milestones: Milestone[];
  allocationRecommendation: AllocationRecommendation | null;
  warnings: DataWarning[];
  /** True while the first load is in flight */
  isLoading: boolean;
  /** True while a reload() is in flight (data from the previous load stays visible) */
  isRefreshing: boolean;
  error: string | null;
  /** True when the database holds no reference data at all */
  isEmpty: boolean;
  lastLoadedAt: string | null;
  /** Re-read the database (call after uploads / edits). */
  reload: () => Promise<void>;
}

const EMPTY: Omit<PortfolioContextState, 'isLoading' | 'isRefreshing' | 'error' | 'reload' | 'isEmpty' | 'lastLoadedAt'> = {
  summary: null,
  snapshot: null,
  properties: [],
  rentalFees: [],
  assets: [],
  transactions: [],
  insurancePolicies: [],
  taxDeductions: [],
  milestones: [],
  allocationRecommendation: null,
  warnings: [],
};

const PortfolioContext = createContext<PortfolioContextState | undefined>(undefined);

export function PortfolioProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{
    data: typeof EMPTY | null;
    pending: boolean;
    error: string | null;
    lastLoadedAt: string | null;
  }>({ data: null, pending: true, error: null, lastLoadedAt: null });
  const abortRef = useRef<AbortController | null>(null);

  const loadFromDb = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState((previous) => ({ ...previous, pending: true }));
    const r = await apiFetch<Partial<typeof EMPTY> | null>('/api/portfolio/unified', { signal: controller.signal, cache: 'no-store' }, { fallback: (s) => `Server responded ${s}` });
    if (controller.signal.aborted) return;
    if (!r.ok || !r.data) {
      setState((previous) => ({ ...previous, pending: false, error: r.ok ? `Server responded ${r.status}` : r.error }));
      return;
    }
    const d = r.data;
    setState({
      data: {
        summary: d.summary ?? null,
        snapshot: d.snapshot ?? null,
        properties: d.properties ?? [],
        rentalFees: d.rentalFees ?? [],
        assets: d.assets ?? [],
        transactions: d.transactions ?? [],
        insurancePolicies: d.insurancePolicies ?? [],
        taxDeductions: d.taxDeductions ?? [],
        milestones: d.milestones ?? [],
        allocationRecommendation: d.allocationRecommendation ?? null,
        warnings: d.warnings ?? [],
      },
      pending: false,
      error: null,
      lastLoadedAt: typeof r.raw.timestamp === 'string' ? r.raw.timestamp : new Date().toISOString(),
    });
  }, []);

  useEffect(() => {
    loadFromDb();
    return () => abortRef.current?.abort();
  }, [loadFromDb]);

  const value = useMemo<PortfolioContextState>(
    () => ({
      ...(state.data ?? EMPTY),
      isLoading: state.pending && state.data === null,
      isRefreshing: state.pending && state.data !== null,
      error: state.error,
      isEmpty: state.data?.snapshot?.isEmpty ?? false,
      lastLoadedAt: state.lastLoadedAt,
      reload: loadFromDb,
    }),
    [state, loadFromDb],
  );

  return <PortfolioContext.Provider value={value}>{children}</PortfolioContext.Provider>;
}

export function usePortfolio() {
  const context = useContext(PortfolioContext);
  if (!context) throw new Error('usePortfolio must be used within a PortfolioProvider');
  return context;
}
