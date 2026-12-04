# Architecture

Finance Command Center is a single-user desktop application. An Electron shell launches a self-contained Next.js server bound to the loopback interface; every byte of state sits in one folder on the user's machine. This document describes the layers, the rules between them, what happens at startup, how data is read and written, and how the desktop package is put together.

## Layers and rules

The Accounting module uses an independent historical ledger (`accounting_wallets`, `accounting_transactions`) in schema 4. It does not feed the monthly planning schedule, tax estimate or portfolio snapshot. `domain/accounting.ts` computes wallet balances and classified reports using integer hundredths, with separate currency reports. `accounting-csv.ts` validates delimited records and `accounting-file.ts` handles XLSX display formats and encoding. The latter is server-used so SheetJS stays out of the Accounting client bundle.

`server/accounting.ts` owns transactional writes, occurrence-aware import identities, immutable source-wallet aliases and metadata enrichment. Imported report exclusions remain independent of transaction type and wallet movement. Manual metadata changes are protected from subsequent source enrichment. Native CSV exports identify their original transaction so importing them into the same ledger cannot duplicate a manual transaction or a linked transfer. `/api/accounting/*` requires an unlocked PIN session for reads and writes and checks loopback origins for browser mutations. Full database exports include the ledger; workbook replacement does not touch it.

| Layer | Folder | Runs in | May import | Must not import |
|---|---|---|---|---|
| Domain (pure engine) | `src/domain/` (engine in `src/domain/engine/*`) | server **and** browser | `src/domain/*`, `zod`, `xlsx` (only in `workbook.ts`, `portfolio-sheet.ts`, `broker-summary.ts`, `template-workbook.ts`, `accounting-file.ts`) | `src/server`, `src/db`, `src/components`, `src/app`, Node built-ins (`fs`, `path`, `crypto` except `pin.ts`) |
| Database | `src/db/` | server | `src/server/paths.ts`, `src/server/logger.ts`, `drizzle-orm`, `@libsql/client` | `src/components`, `src/app` |
| Server (IO) | `src/server/` | server (Node only) | `src/domain`, `src/db`, Node built-ins | `src/components`, `src/app` |
| API routes | `src/app/api/**/route.ts` | server | `src/server`, `src/db`, `src/domain` | `src/components` |
| Client glue | `src/lib/` | browser | nothing from `src/server` or `src/db` | Node built-ins |
| Components | `src/components/` | browser | `src/lib`, `src/domain` (types and the pure simulators only), `src/components` | `src/server`, `src/db` |
| Pages | `src/app/**/page.tsx` | browser (`'use client'`) except `/guide` | `src/components`, `src/lib` | `src/server`, `src/db` |

Three rules cover most decisions:

1. **Anything that computes money lives in `src/domain` and has a test.** Components format and lay out; they never do arithmetic on money. The one deliberate exception is that the net-worth and retirement simulators call the engine's own `simulateNetWorth()` in the browser, and the Simulation studio calls `src/domain/finance-engine.ts`, so a slider never round-trips to the server — the functions are the same ones the server uses, so the baseline and every scenario agree by construction.
2. **Anything that touches `fs`, the database or the network lives in `src/server` or `src/app/api`.** `src/server/paths.ts` is the only place that builds filesystem paths.
3. **`src/lib` is browser glue only**: `api.ts` (typed `apiFetch` wrapper over the `{ success, data, error }` envelope, with `locked` / `network` / `fieldErrors` discriminators), `desktop.ts` (typed access to the Electron preload bridge, `null` in a plain browser), `theme-bootstrap.ts` (the inline script and storage key shared by the server layout and the client `ThemeProvider`).

`src/domain/holdings.ts` is kept free of the `xlsx` dependency so the engine and client bundles can derive holding figures without pulling SheetJS into the browser; `portfolio-sheet.ts` (workbook `Investment_Portfolio` codec) and `broker-summary.ts` (`Investment_Portfolio_Summary.xlsx` parser) are the two xlsx-aware siblings.

`knip` runs in production mode (`knip.json`: entries and project files marked with `!`), so an export that only tests use must carry a `@devonly` JSDoc tag or it is reported as unused.

## Runtime diagram

```mermaid
flowchart LR
  subgraph Electron["Electron (desktop/)"]
    M[main.ts<br/>single instance · menu · window state]
    P[preload.ts<br/>contextBridge: pickFile · openDataFolder · appVersion]
    W[BrowserWindow<br/>contextIsolation · sandbox · no nodeIntegration]
    M -- spawn, ELECTRON_RUN_AS_NODE --> S
    M --> W
    W -. IPC (3 handlers) .-> P
  end
  subgraph Server["Next standalone server (resources/server, 127.0.0.1:&lt;free port&gt;)"]
    S[server.js]
    R[App Router pages + /api/*<br/>runtime = nodejs]
    B[server/bootstrap.ts<br/>mutex · migrate · template · sync · scheduler]
    J[server/jobs<br/>queue · kpi.compute · quant.compute]
    D[domain/engine/*<br/>pure engine, no IO]
    S --> R
    S --> B
    R --> D
    J --> D
    B --> J
  end
  subgraph Data["APP_DATA_DIR (app.getPath('userData'))"]
    DB[(local.db)]
    X[Ref File/Reference_Data_Master.xlsx<br/>or user-chosen path]
    K[backups/ · logs/]
  end
  W -- http --> R
  R --> DB
  J --> DB
  R --> X
  B --> K
```

## Data flow

```mermaid
flowchart TD
  XL[Reference_Data_Master.xlsx<br/>9 managed sheets] -->|Upload tab · first run · File → Open| U[POST /api/setup/upload · /first-run<br/>domain/workbook.ts validates]
  BS[Investment_Portfolio_Summary.xlsx<br/>broker export] -->|boot · Sync from summary| IS[server/investment-sync.ts<br/>domain/broker-summary.ts]
  U -->|one transaction<br/>db/persist-snapshot-input.ts| DB[(local.db)]
  IS --> DB
  IS -->|reconcileInvestmentAssets| DB
  IS -->|Investment_Portfolio sheet only| XL
  ED[Edit records · Profile<br/>/api/setup/records · /profile] --> DB
  RC[Data quality → Sync assets from portfolio<br/>/api/setup/investments/reconcile] --> DB
  DB -->|server/portfolio.ts loadSnapshot| ENG[domain/snapshot.ts<br/>buildPortfolioSnapshot → engine/*]
  ENG --> API[GET /api/portfolio/unified]
  API --> UI[PortfolioContext → every page]
  UI -->|simulateNetWorth · finance-engine<br/>in the browser| UI
  DB --> J[jobs: kpi.compute → quant.compute]
  J -->|kpi_snapshots · asset_valuation_models<br/>cashflow_forecasts · portfolio_snapshots| DB
  DB -->|Save to Master Data<br/>POST /api/setup/write-master| XL
```

## Startup sequence

1. **Electron** (`desktop/main.ts`) acquires its single-instance lock, selects a user-data folder and sets both `userData` and `sessionData` before creating a window. New packaged Windows installations use the standard OS app-data location; an existing 1.4.1 custom folder with `local.db` remains active. Version 1.4.2 performs no automatic directory relocation. The shell passes `APP_DATA_DIR` and `APP_RESOURCES_DIR = process.resourcesPath`, finds a free loopback port (`desktop/server.ts`) and spawns `resources/server/server.js` with Electron's own binary in Node mode (`ELECTRON_RUN_AS_NODE=1`). Smoke tests use `FCC_SMOKE_DATA_DIR` and stay isolated. In `npm run desktop:dev` no server is spawned by Electron; its window loads the separately started loopback development server.
2. **Next `src/instrumentation.ts`** runs `bootstrap()` (`src/server/bootstrap.ts`) once per process. State is kept on `globalThis` through `src/server/singleton.ts` because Next compiles instrumentation and routes into separate bundles. The steps, each logged and each failing independently:
   1. `ensureDataDirs()` — create the data-dir skeleton;
   2. `ensureDatabaseSchema()` → `src/db/migrate.ts`: read `app_meta.schema_version`, back up `local.db` to `backups/` when a step is pending, apply the pending `STEPS` in order (current version 4), run the idempotent `NORMALISE` statements; then `detectFirstRun()`;
   3. first launch (no workbook configured, no data): copy `resources/Reference_Data_Master.template.xlsx` into `Ref File/`;
   4. `syncInvestmentSummary({ source: 'startup' })` (`src/server/investment-sync.ts`, skipped when `INVESTMENT_SYNC_ON_START=false`): when `Investment_Portfolio_Summary.xlsx` next to the master workbook is newer than the last successful sync in `sync_log`, parse it (`src/domain/broker-summary.ts`), replace `investment_holdings` in one transaction carrying over the user-maintained `name` / `industry` / `notes`, run `reconcileInvestmentAssets()` (`src/server/investment-reconcile.ts`: push THB market value and cost into the asset rows the engine links by symbol), rewrite only the `Investment_Portfolio` sheet of the master workbook (backup first), and queue a recompute;
   5. `startScheduler()` (`src/server/jobs/index.ts`) — hourly `kpi.compute`, nightly 02:00 `quant.compute`; timers are `unref`'d;
   6. install SIGTERM/SIGINT handlers.
   Failures are recorded in `bootstrapState().issues` and exposed by `GET /api/health`; the UI shows them as a banner (`src/components/SystemBanner.tsx`) instead of crashing.
3. **Electron** polls `/api/health` (30 s budget), opens the window at the remembered bounds (`desktop/window-state.ts`), installs the native menu (`desktop/menu.ts`). If `/api/health` reports `firstRun`, the UI redirects to `/user-setup?firstRun=1`, where `FirstRunWizard.tsx` offers an existing workbook or the template (`POST /api/setup/first-run`).
4. **Lock screen**: `src/components/LockGate.tsx` asks `/api/auth/status` (through `hooks/useAuthStatus.ts`); when a PIN is enabled and the session is not unlocked, the unlock form replaces the app.

## Shutdown

Window closed / Quit → main sends SIGTERM to the server (on Windows `child.kill()`), waits up to 8 s → server stops the scheduler, waits for the running job (`whenIdle()`), closes SQLite (WAL flushed), exits 0 → main exits.

## Read path

`page.tsx` → `PortfolioProvider` (`src/components/contexts/PortfolioContext.tsx`) fetches `GET /api/portfolio/unified` with `apiFetch` → `src/server/portfolio.ts → loadSnapshot()` reads every input table (including `investment_holdings`, `user_settings`, the stored `asset_valuation_models` and `cashflow_forecasts`) → `src/domain/snapshot.ts → buildPortfolioSnapshot()` normalises rows (`src/domain/normalize.ts`) and runs the engine sections in order: balance sheet → cash flow → real estate → freedom → tax → insurance → projections → investments → capital-allocation recommendation (`src/domain/quant-allocator.ts`) → merged warnings. The route also returns `summarize()` (headline figures) and the recommendation. Every page reads the same context; `usePortfolio()` exposes `snapshot`, `summary`, `allocationRecommendation`, `warnings`, `isEmpty`, `reload()`.

`GET /api/kpis` returns the cached `kpi_snapshots` row when present, otherwise the same figures live (`src/domain/kpi.ts`).

## Write paths

All mutating routes validate with zod (`src/domain/record-schemas.ts` for records), call `requireUnlocked(request)` (`src/server/auth.ts`, a no-op when no PIN is set), write through Drizzle, then call `recompute(source)` which enqueues `kpi.compute` and `quant.compute` on the in-process coalescing queue (`src/server/jobs/queue.ts`).

| Path | Route | What it writes |
|---|---|---|
| Record edit | `GET/POST/PATCH/DELETE /api/setup/records` | one row of one of the eight editable tables; the `investments` table rows go through `deriveHolding` so the response carries the computed THB columns |
| Profile | `PATCH /api/setup/profile` | `user_settings` (ages, targets, macro assumptions, valuation weights) |
| Upload | `POST /api/setup/upload` (multipart) | `src/domain/workbook.ts → workbookToSnapshotInput` validates every row and rejects the file on any error; `src/db/persist-snapshot-input.ts` replaces the input tables in one transaction; `sync_log` records the import |
| First run | `POST /api/setup/first-run` | either registers an existing workbook path and imports it, or imports the bundled template |
| Workbook path | `PUT /api/setup/workbook` | `user_settings.master_workbook_path` (absolute, existing `.xlsx`, or `null` for the default) |
| Investment sync / import / reconcile | `POST /api/setup/investments/{sync,import,reconcile}` | `investment_holdings` from the broker summary or from the sheet; linked `assets` rows from the portfolio |
| Save to Master Data | `POST /api/setup/write-master` | `src/server/master-workbook.ts`: backup the current file, rebuild the nine managed sheets from the database while preserving other sheets, write to a temp file and rename atomically; reports a clear error when Excel or OneDrive holds the file |
| Theme | `PUT /api/setup/theme` | `user_settings.theme` (not PIN-gated — it reveals nothing) |
| PIN | `POST/DELETE /api/auth/pin`, `POST /api/auth/{unlock,lock}` | `user_settings.pin_hash` (scrypt, `src/domain/pin.ts`); in-memory session tokens delivered as `HttpOnly; SameSite=Strict` cookies |

## Jobs

`src/server/jobs/queue.ts` is a serial in-process queue: `enqueue(name, { source })` returns a `JobRun`; a job already waiting is coalesced (newest source wins) so a burst of edits recomputes once. `kpi.compute` (`compute-kpis.ts`) upserts `kpi_snapshots.id = 'current'` from `kpiFiguresFromSnapshot`. `quant.compute` (`quant-engine.ts`) records the per-unit valuation assumptions the engine applied (`asset_valuation_models`), runs the 10,000-path Monte Carlo cash-flow simulation (`src/domain/monte-carlo.ts`) into `cashflow_forecasts`, and writes a dated `portfolio_snapshots` row. `GET /api/health` reports the running and pending counts; there is no jobs route.

## Theme

Dark is the default. An inline script in `src/app/layout.tsx` (`src/lib/theme-bootstrap.ts`) reads `localStorage['fcc-theme']` before hydration and sets `<html data-theme="dark|light">` plus `color-scheme`, so the first paint is right. `ThemeProvider` (`src/components/contexts/ThemeContext.tsx`) falls back to `GET /api/setup/theme` when nothing is stored and mirrors every change to `user_settings.theme` with `PUT`. `useTheme()` lets chart components rebuild on a change; tokens live in `src/app/globals.css` section 1 (dark) and 1b (`:root[data-theme="light"]`).

## Desktop shell and packaging

| Process | Code | Responsibilities |
|---|---|---|
| Electron main | `desktop/main.ts`, `menu.ts`, `server.ts`, `window-state.ts` | Resolve `APP_DATA_DIR`, find a free port, spawn the server, wait for `/api/health`, open the window, native menu (File / Edit / View / Window / Help incl. *Check for updates…* via GitHub release metadata with `autoDownload = false`; download/install are manual), file dialogs, graceful shutdown, `--smoke-test=<png>` self-check |
| Preload | `desktop/preload.ts` | Exposes exactly `pickFile`, `openDataFolder`, `appVersion` on `window.desktop` through `contextBridge` |
| Renderer | Next.js pages | `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; dev tools only in development; `will-navigate` restricted to the server origin; `window.open` sent to the OS browser |

Packaging (`npm run desktop:build`): `next build` (standalone output, `serverExternalPackages` for the SQLite driver) → `scripts/prepare-standalone.ts` copies `.next/static`, `public/` and every `@libsql/*` package into `.next/standalone` and aborts when no platform binding exists → `scripts/build-desktop.mjs` bundles `desktop/main.ts` + `preload.ts` with esbuild into `desktop/dist` → `@electron/rebuild` → `electron-builder` (`electron-builder.yml`; `build/afterPack.js` copies the standalone tree to `resources/server` and the user guides to `resources/docs`). Only main and preload go into `app.asar`; the server tree stays unpacked so it can be spawned. The Windows target is a per-user NSIS installer; macOS builds use the hardened runtime with `build/entitlements.mac.plist`.

## Security model

- **Network**: the server listens on `127.0.0.1` on an ephemeral port chosen at launch. Core calculations need no external connection. Explicit update checks and opening external links may use the network.
- **Local PIN**: the optional PIN is a salted scrypt hash in `user_settings.pin_hash`. Unlocking issues a random in-memory session token; restarting the app clears all sessions; five wrong attempts lock the unlock endpoint for five minutes.
- **Mutations**: routes use `requireUnlocked` for the optional PIN check. The session cookie is `SameSite=Strict`. This is a local single-user model, not a hardened network API; do not expose it beyond loopback.
- **IPC**: a narrow preload bridge exposes three operations; workbook paths are validated by the setup route. The PIN does not encrypt database, workbook, export or log files.

## Data directory layout

```
APP_DATA_DIR/                         desktop: OS app-data or retained existing profile; dev: Dev/
├── local.db (+ -wal, -shm)           SQLite database, WAL mode
├── Ref File/
│   ├── Reference_Data_Master.xlsx    default master workbook (user may choose another file → user_settings.master_workbook_path)
│   └── Investment_Portfolio_Summary.xlsx   optional broker export; looked for next to the master workbook
├── backups/
│   ├── local.<timestamp>.db          before every schema migration
│   └── Reference_Data_Master.<timestamp>.xlsx   before every master write and every Investment_Portfolio sheet rewrite (last 30 kept per file)
├── logs/
│   ├── app-YYYY-MM-DD.log            JSON lines from src/server/logger.ts (5 MB rotation, 14 files kept)
│   └── server.out.log                stdout/stderr of the server process (desktop only)
└── window-state.json                 remembered window bounds (desktop only)
```

`APP_RESOURCES_DIR` (read-only; `process.resourcesPath` packaged, `./resources` in dev) holds `Reference_Data_Master.template.xlsx`, `icon.png` and, when packaged, `docs/USER_GUIDE*.md` for the `/guide` page. Runtime data is excluded from the public source snapshot. Ignore rules are a precaution; inspect tracked files, history and artifacts before publishing.
