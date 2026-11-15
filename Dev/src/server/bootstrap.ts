// ─────────────────────────────────────────────────────────────
// server/bootstrap.ts — one-time startup sequence, behind a mutex.
//
//   1. create APP_DATA_DIR skeleton
//   2. ensureDatabaseSchema()      (backs up local.db before migrating)
//   3. copy the template workbook on first launch (no workbook, no data)
//   4. syncInvestmentSummary()     (broker summary → local.db → master)
//   5. startScheduler()            (hourly KPI, nightly quant)
//
// Every step is logged to APP_DATA_DIR/logs. A failing step is recorded in
// `bootstrapState` and shown as a banner by the UI (via /api/health) — the
// server keeps serving whatever still works instead of crashing.
// ─────────────────────────────────────────────────────────────

import * as fs from 'fs';
import * as path from 'path';
import { ensureDatabaseSchema, db, closeDatabase } from '@/db';
import * as schema from '@/db/schema';
import { ensureDataDirs, defaultMasterWorkbookPath, templateWorkbookPath, describeDataLayout, resolveMasterWorkbookPath } from './paths';
import { log, errorInfo } from './logger';
import { startScheduler, stopScheduler, recompute } from './jobs';
import { syncInvestmentSummary } from './investment-sync';
import { CURRENT_SCHEMA_VERSION } from '@/db/migrate';
import { singleton } from './singleton';

export interface BootstrapIssue {
  step: 'data-dir' | 'database' | 'template' | 'investment-sync' | 'scheduler';
  message: string;
  at: string;
}

export interface BootstrapState {
  status: 'pending' | 'running' | 'ready' | 'degraded';
  startedAt: string | null;
  finishedAt: string | null;
  issues: BootstrapIssue[];
  schemaVersion: number;
  /** True when no workbook is configured and no data has ever been imported. */
  firstRun: boolean;
  templateCopiedTo: string | null;
  investmentSync: string | null;
  layout: ReturnType<typeof describeDataLayout>;
}

const state = singleton<BootstrapState>('bootstrapState', () => ({
  status: 'pending',
  startedAt: null,
  finishedAt: null,
  issues: [],
  schemaVersion: CURRENT_SCHEMA_VERSION,
  firstRun: false,
  templateCopiedTo: null,
  investmentSync: null,
  layout: describeDataLayout(),
}));

const box = singleton<{ inflight: Promise<BootstrapState> | null }>('bootstrapInflight', () => ({ inflight: null }));

/** Current startup state (never throws). */
export function bootstrapState(): BootstrapState {
  return state;
}

/** Decide whether this is a first launch: nothing configured, nothing imported. */
async function detectFirstRun(): Promise<boolean> {
  const [row] = await db.select().from(schema.userSettings).limit(1);
  if (row?.masterWorkbookPath || row?.dataSourceUploadedAt) return false;
  const [anyProperty] = await db.select().from(schema.properties).limit(1);
  const [anyAsset] = await db.select().from(schema.assets).limit(1);
  return !anyProperty && !anyAsset;
}

/**
 * Run the startup sequence exactly once per process. Concurrent callers
 * (instrumentation hook, first request, health check) share the same promise.
 */
export function bootstrap(): Promise<BootstrapState> {
  if (box.inflight) return box.inflight;
  box.inflight = run();
  return box.inflight;
}

async function run(): Promise<BootstrapState> {
  const logger = log('bootstrap');
  state.status = 'running';
  state.startedAt = new Date().toISOString();
  state.issues = [];
  const fail = (step: BootstrapIssue['step'], e: unknown) => {
    const message = e instanceof Error ? e.message : String(e);
    state.issues.push({ step, message, at: new Date().toISOString() });
    logger.error(`${step} failed`, errorInfo(e));
  };

  logger.info('starting', { ...state.layout, node: process.version, pid: process.pid });

  try { ensureDataDirs(); } catch (e) { fail('data-dir', e); }

  try {
    await ensureDatabaseSchema();
    state.firstRun = await detectFirstRun();
    logger.info('database ready', { schemaVersion: CURRENT_SCHEMA_VERSION, firstRun: state.firstRun });
  } catch (e) { fail('database', e); }

  try {
    const [row] = await db.select().from(schema.userSettings).limit(1).catch(() => [] as never[]);
    const master = resolveMasterWorkbookPath(row?.masterWorkbookPath);
    if (!fs.existsSync(master) && !row?.masterWorkbookPath) {
      const template = templateWorkbookPath();
      if (fs.existsSync(template)) {
        fs.mkdirSync(path.dirname(defaultMasterWorkbookPath()), { recursive: true });
        fs.copyFileSync(template, defaultMasterWorkbookPath());
        state.templateCopiedTo = defaultMasterWorkbookPath();
        logger.info('template workbook copied', { to: state.templateCopiedTo });
      } else {
        logger.warn('template workbook not found', { template });
      }
    }
  } catch (e) { fail('template', e); }

  if (process.env.INVESTMENT_SYNC_ON_START !== 'false' && !state.issues.some((i) => i.step === 'database')) {
    try {
      const r = await syncInvestmentSummary({ source: 'startup' });
      state.investmentSync = r.status;
      logger.info('investment summary', { status: r.status, holdings: r.holdings, warnings: r.warnings });
      if (r.status === 'failed') fail('investment-sync', new Error(r.error ?? 'sync failed'));
      if (r.status === 'synced') recompute('startup:investment-sync');
    } catch (e) { fail('investment-sync', e); }
  }

  try { startScheduler(); } catch (e) { fail('scheduler', e); }
  installShutdownHooks();

  state.status = state.issues.length === 0 ? 'ready' : 'degraded';
  state.finishedAt = new Date().toISOString();
  logger.info('finished', { status: state.status, issues: state.issues.length });
  return state;
}

const hooks = singleton<{ installed: boolean }>('shutdownHooks', () => ({ installed: false }));

/**
 * Graceful shutdown: on SIGTERM/SIGINT (sent by the desktop shell when the
 * window closes) stop the scheduler, let the running job finish, checkpoint
 * and close SQLite, then exit. Installed once per process.
 */
function installShutdownHooks(): void {
  if (hooks.installed) return;
  hooks.installed = true;
  const logger = log('bootstrap');
  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('shutting down', { signal });
    const deadline = setTimeout(() => process.exit(0), 8_000);
    deadline.unref();
    try { await stopScheduler(); } catch (e) { logger.warn('scheduler stop failed', errorInfo(e)); }
    try { closeDatabase(); } catch (e) { logger.warn('database close failed', errorInfo(e)); }
    logger.info('bye');
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}
