# Project map

Finance Command Center is a local finance application: **Excel supplies editable inputs, SQLite stores them, one financial engine computes the figures, and React displays the same snapshot on every page.** Electron packages the web application as a desktop app.

Start with the diagram and file links below. Source paths are relative to `Dev/`. The desktop shell selects the standard user-data folder for new installs and retains an existing 1.4.1 custom profile when present. See [ARCHITECTURE.md](ARCHITECTURE.md).

## How the application fits together

```mermaid
flowchart TB
    Desktop["Electron desktop shell\ndesktop/main.ts"] --> Next["Local Next.js server\n127.0.0.1"]
    Next --> UI["Pages and shared components\nsrc/app + src/components"]
    UI --> Context["PortfolioProvider\none shared snapshot"]
    Context --> ReadAPI["GET /api/portfolio/unified"]
    ReadAPI --> Loader["loadSnapshot\nsrc/server/portfolio.ts"]
    DB[("SQLite\nsrc/db/schema.ts")] --> Loader
    Loader --> Engine["buildPortfolioSnapshot\nsrc/domain/snapshot.ts"]
    Engine --> Finance["Pure financial calculations\nsrc/domain/engine"]
    Finance --> Context

    Workbook["Master workbook or broker export"] --> Import["Validate and normalize\nworkbook.ts + broker-summary.ts"]
    Import --> Writes["Setup API and server services"]
    UI -->|"Edit records / profile"| Writes
    Writes --> DB
    Writes --> Jobs["Serial background queue\nKPI and quantitative jobs"]
    Jobs --> Engine
    Jobs -->|"Derived snapshots and forecasts"| DB
    DB -->|"Explicit Save to Master Data"| Workbook
```

The arrows show the main flow of information, not every import or HTTP response. Browser simulations also reuse pure domain calculations locally so sliders respond immediately.

## The folders you need most

| Folder | Responsibility | First file to read |
|---|---|---|
| `src/app/` | Screens and HTTP routes | [dashboard](../src/app/page.tsx), [unified portfolio API](../src/app/api/portfolio/unified/route.ts) |
| `src/components/` | Shared layout, cards, forms, charts and state | [PortfolioContext](../src/components/contexts/PortfolioContext.tsx), [AppShell](../src/components/AppShell.tsx) |
| `src/domain/` | Pure normalization, validation and financial calculations | [snapshot](../src/domain/snapshot.ts), [engine exports](../src/domain/engine/index.ts) |
| `src/server/` | Database reads, file writes, imports and background work | [portfolio loader](../src/server/portfolio.ts), [bootstrap](../src/server/bootstrap.ts) |
| `src/db/` | SQLite schema, migrations and transactional import persistence | [schema](../src/db/schema.ts), [snapshot persistence](../src/db/persist-snapshot-input.ts) |
| `src/lib/` | Browser-facing API and desktop helpers | [apiFetch](../src/lib/api.ts), [desktop bridge](../src/lib/desktop.ts) |
| `desktop/` | Electron lifecycle, window, menu and local server | [main](../desktop/main.ts), [preload](../desktop/preload.ts) |
| `tests/` | Financial behavior and storage/import regression checks | [engine tests](../tests/engine.test.ts), [baseline tests](../tests/baseline.test.ts) |
| `scripts/` | Build, template and maintenance commands | [standalone preparation](../scripts/prepare-standalone.ts) |
| `docs/` | Architecture, formulas, data model and user guides | [architecture](ARCHITECTURE.md), [formulas](FORMULAS.md) |

## Follow one number from input to screen

1. An uploaded workbook is parsed by [workbook.ts](../src/domain/workbook.ts), validated, then saved in one transaction by [persist-snapshot-input.ts](../src/db/persist-snapshot-input.ts). Manual edits enter through the [records route](../src/app/api/setup/records/route.ts).
2. [loadSnapshot](../src/server/portfolio.ts) loads the input tables and stored forecast/valuation data.
3. [buildPortfolioSnapshot](../src/domain/snapshot.ts) normalizes the rows and runs balance sheet, cash flow, real estate, freedom, tax, insurance, projections and investment calculations. It also combines data warnings and allocation recommendations.
4. The [unified API](../src/app/api/portfolio/unified/route.ts) returns the full snapshot, headline summary and normalized table rows.
5. [PortfolioProvider](../src/components/contexts/PortfolioContext.tsx) fetches once and shares the result. Pages consume `usePortfolio()`; `reload()` refreshes it after edits.

The database and the master workbook are separate stores. Editing a record updates SQLite; **Save to Master Data** explicitly writes the managed workbook sheets. Background jobs update derived database records. Investment-summary sync has its own reconciliation flow, described in [ARCHITECTURE.md](ARCHITECTURE.md#data-flow).

## Where to make a change

| Desired change | Start here |
|---|---|
| Colors, glass surfaces, spacing or responsive styling | [globals.css](../src/app/globals.css), [UI primitives](../src/components/ui/primitives.tsx), [design system](DESIGN_SYSTEM.md) |
| Sidebar labels or page navigation | [nav.ts](../src/components/layout/nav.ts) |
| A dashboard card or chart | [dashboard components](../src/components/dashboard/) |
| A financial formula | [domain engine](../src/domain/engine/), then the matching file in [tests](../tests/) |
| Workbook columns or validation | [workbook.ts](../src/domain/workbook.ts), [record-schemas.ts](../src/domain/record-schemas.ts), [data model](DATA_MODEL.md) |
| Investment values and reconciliation | [holdings.ts](../src/domain/holdings.ts), [investment-reconcile.ts](../src/server/investment-reconcile.ts) |
| Import/export or filesystem behavior | [server services](../src/server/), [paths.ts](../src/server/paths.ts) |
| Desktop startup or packaging | [desktop/main.ts](../desktop/main.ts), [electron-builder.yml](../electron-builder.yml), [release guide](RELEASE.md) |

Keep financial calculations in `src/domain`; components present the results. Keep database and filesystem operations in `src/server`, `src/db` or API routes. Reuse `PortfolioProvider` for page data and the shared CSS/primitives for appearance before introducing another abstraction.

## Trace behavior in the source

Use the linked files above to follow a workbook row into the database, then into `buildPortfolioSnapshot` and the shared `PortfolioProvider`. The public repository includes this maintained source map; machine-specific generated graph artifacts are excluded.
