// ─────────────────────────────────────────────────────────────
// server/jobs/queue.ts — minimal in-process job queue.
//
// Replaces the former external job transport. Jobs run one at a time in the server
// process; enqueueing a job that is already waiting coalesces into the
// pending run (the newest payload wins), so a burst of record edits
// triggers a single recompute. State is queryable for /api/jobs.
// ─────────────────────────────────────────────────────────────

import { log, errorInfo } from '../logger';
import { singleton } from '../singleton';

export type JobName = 'kpi.compute' | 'quant.compute';

export interface JobPayload {
  source: string;
}

export type JobHandler = (payload: JobPayload) => Promise<unknown>;

export interface JobRun {
  id: number;
  name: JobName;
  source: string;
  status: 'queued' | 'running' | 'success' | 'failed';
  queuedAt: string;
  startedAt: string | null;
  endedAt: string | null;
  durationMs: number | null;
  error: string | null;
}

interface QueueState { handlers: Map<JobName, JobHandler>; pending: JobRun[]; history: JobRun[]; running: JobRun | null; seq: number; draining: Promise<void> | null }
const q = singleton<QueueState>('jobQueue', () => ({ handlers: new Map(), pending: [], history: [], running: null, seq: 0, draining: null }));
const { handlers, pending, history } = q;
const logger = log('jobs');

/** Register the function that runs `name`. */
export function registerJob(name: JobName, handler: JobHandler): void {
  handlers.set(name, handler);
}

/**
 * Queue `name`. Returns the run record (an existing queued run of the same
 * job when coalesced). Never throws — a failing job is recorded, not raised.
 */
export function enqueue(name: JobName, payload: JobPayload): JobRun {
  const existing = pending.find((r) => r.name === name);
  if (existing) {
    existing.source = payload.source;
    return existing;
  }
  const run: JobRun = { id: ++q.seq, name, source: payload.source, status: 'queued', queuedAt: new Date().toISOString(), startedAt: null, endedAt: null, durationMs: null, error: null };
  pending.push(run);
  logger.info('queued', { job: name, source: payload.source });
  void drain();
  return run;
}

/** Resolves when every queued job (at call time and enqueued meanwhile) has finished. */
export function whenIdle(): Promise<void> {
  return q.draining ?? Promise.resolve();
}

async function drain(): Promise<void> {
  if (q.draining) return q.draining;
  q.draining = (async () => {
    while (pending.length > 0) {
      const run = pending.shift()!;
      q.running = run;
      run.status = 'running';
      run.startedAt = new Date().toISOString();
      const t0 = Date.now();
      try {
        const handler = handlers.get(run.name);
        if (!handler) throw new Error(`No handler registered for ${run.name}`);
        await handler({ source: run.source });
        run.status = 'success';
      } catch (e) {
        run.status = 'failed';
        run.error = e instanceof Error ? e.message : String(e);
        logger.error('job failed', { job: run.name, ...errorInfo(e) });
      } finally {
        run.endedAt = new Date().toISOString();
        run.durationMs = Date.now() - t0;
        q.running = null;
        history.unshift(run);
        if (history.length > 50) history.length = 50;
        logger.info('finished', { job: run.name, status: run.status, ms: run.durationMs });
      }
    }
  })().finally(() => { q.draining = null; });
  return q.draining;
}

/** Snapshot for the UI / health endpoint. */
export function queueState() {
  return { running: q.running, pending: [...pending], history: history.slice(0, 20) };
}
