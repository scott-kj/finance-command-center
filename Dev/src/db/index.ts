// ─────────────────────────────────────────────────────────────
// db/index.ts — Drizzle client over the SQLite file in APP_DATA_DIR.
//
// The connection is opened lazily on first use so APP_DATA_DIR (set by the
// desktop shell) is always honoured. Schema creation/migration lives in
// db/migrate.ts; `ensureDatabaseSchema()` is the memoised entry point every
// route awaits before touching a table.
// ─────────────────────────────────────────────────────────────

import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema';
import { dbUrl, ensureDataDirs } from '@/server/paths';
import { runMigrations } from './migrate';
import { singleton } from '@/server/singleton';

interface DbState { client: Client | null; db: LibSQLDatabase<typeof schema> | null; ensured: Promise<void> | null }
const st = singleton<DbState>('database', () => ({ client: null, db: null, ensured: null }));

/** Raw libsql client (for migrations and PRAGMAs). */
export function getClient(): Client {
  if (!st.client) {
    ensureDataDirs();
    st.client = createClient({ url: dbUrl() });
  }
  return st.client;
}

/** Drizzle database bound to the raw client. */
function getDb(): LibSQLDatabase<typeof schema> {
  if (!st.db) st.db = drizzle(getClient(), { schema });
  return st.db;
}

/**
 * Convenience proxy so call sites can keep writing `db.select()…` without
 * opening the connection at import time.
 */
export const db: LibSQLDatabase<typeof schema> = new Proxy({} as LibSQLDatabase<typeof schema>, {
  get(_t, prop) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const v = real[prop];
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(real) : v;
  },
});

/** Idempotent, memoised per server process — safe to await in any route. */
export function ensureDatabaseSchema(): Promise<void> {
  if (!st.ensured) {
    st.ensured = runMigrations(getClient())
      .then(() => undefined)
      .catch((e) => {
        st.ensured = null; // allow a retry on the next call
        throw e;
      });
  }
  return st.ensured;
}

/** Close the connection (graceful shutdown). */
export function closeDatabase(): void {
  try { st.client?.close(); } catch { /* already closed */ }
  st.client = null;
  st.db = null;
  st.ensured = null;
}
