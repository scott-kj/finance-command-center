// ─────────────────────────────────────────────────────────────
// instrumentation.ts — runs once when the Next.js server boots
// (next dev / next start / the desktop standalone server).
//
// Delegates to server/bootstrap.ts: schema migration, first-run template,
// Investment_Portfolio_Summary sync and the job scheduler. Only in the
// Node runtime; the import is dynamic so nothing Node-only leaks into
// other bundles.
// ─────────────────────────────────────────────────────────────

export async function register() {
  // Keep Node imports inside the runtime branch so the Edge build removes them.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      const { bootstrap } = await import('@/server/bootstrap');
      await bootstrap();
    } catch (e) {
      console.error('[bootstrap] startup crashed:', e);
    }
  }
}
