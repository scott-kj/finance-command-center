// ─────────────────────────────────────────────────────────────
// server/singleton.ts — process-wide singletons.
//
// Next.js compiles instrumentation.ts and the route handlers into separate
// bundles, so a plain module-level variable would exist once per bundle.
// Anything that must be shared by the whole server process (job queue,
// bootstrap state, unlock sessions, the database client) lives on
// globalThis under a namespaced key instead.
// ─────────────────────────────────────────────────────────────

const NS = '__financeCommandCenter__';

type Store = Record<string, unknown>;

function store(): Store {
  const g = globalThis as unknown as { [NS]?: Store };
  if (!g[NS]) g[NS] = {};
  return g[NS];
}

/** Return the shared value for `key`, creating it with `init` on first use. */
export function singleton<T>(key: string, init: () => T): T {
  const s = store();
  if (!(key in s)) s[key] = init();
  return s[key] as T;
}
