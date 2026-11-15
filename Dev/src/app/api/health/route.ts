import { NextResponse } from 'next/server';
import { bootstrap, bootstrapState } from '@/server/bootstrap';
import { queueState } from '@/server/jobs';
import { currentLogFile } from '@/server/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/health — startup state for the desktop shell and the UI banner.
 * Always 200 once the server answers; `status` tells the caller whether
 * bootstrap is ready, still running, or degraded (see `issues`).
 */
export async function GET() {
  // Kick the bootstrap if instrumentation has not (e.g. a test harness); do not await when already running.
  const s = bootstrapState();
  if (s.status === 'pending') void bootstrap();
  const q = queueState();
  return NextResponse.json({
    success: true,
    data: {
      status: s.status,
      version: process.env.APP_VERSION ?? process.env.npm_package_version ?? null,
      startedAt: s.startedAt,
      finishedAt: s.finishedAt,
      issues: s.issues,
      firstRun: s.firstRun,
      templateCopiedTo: s.templateCopiedTo,
      investmentSync: s.investmentSync,
      schemaVersion: s.schemaVersion,
      layout: s.layout,
      logFile: currentLogFile(),
      jobs: { running: q.running, pending: q.pending.length },
    },
    timestamp: new Date().toISOString(),
  });
}
