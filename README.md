# Finance Command Center

A personal finance dashboard built around an Excel workbook, with a local desktop app and a separate cloud web beta. Track net worth, cash flow, rental properties and investments using the same financial engine.

The **web beta** in [`Web/`](Web/README.md) provides a Thai/English interface, Google sign-in for invited users, cloud saving, overview, cash flow, balance sheet, record editing and Excel/JSON import/export. It targets a small beta that is free to users using free infrastructure tiers. Hosting capacity and operating costs can change. See the [web setup and launch checks](Web/README.md) before enabling access; this repository is not a statement that a hosted service is ready.

The **desktop app** in [`Dev/`](Dev/README.md) keeps data locally and includes the broader planning tools and English/Thai user guides. Its local API is not intended for public hosting. The desktop instructions below remain applicable.

**[Download Windows releases](https://github.com/scott-kj/finance-command-center/releases) · [Handbook](Dev/docs/HANDBOOK.md) · [คู่มือภาษาไทย](Dev/docs/USER_GUIDE.th.md) · [Publishing guideline](Dev/docs/PUBLISHING_GUIDE.md)**

## Get started with desktop

1. Open the release page and download the Windows x64 installer listed under **Assets**. GitHub's automatic **Source code** archives contain source, not an installer.
2. Check the release notes and checksum, then install and open Finance Command Center. Builds are unsigned unless a release explicitly states otherwise.
3. Choose **Start from the template** to explore with sample data, or import a workbook that follows the template. Replace all sample rows before using the figures for your own planning.
4. Make changes in **Setup & roadmap**, review **Data quality**, and use **Save to Master Data** to write database edits back to your workbook.

Windows x64 is the public release target. macOS and Linux build configurations are experimental; no supported installers are promised for those platforms.

## What it includes

- Net worth, balance sheet and monthly cash flow.
- Rental-property metrics and collection history.
- Investment holdings, allocation and reconciliation with balance-sheet rows.
- Insurance coverage and an implemented Thai income-tax estimate.
- Net-worth and retirement scenarios, with assumptions you can adjust.
- Workbook import/export, local SQLite storage, backups, a local PIN lock, and light/dark themes.

The app runs on your computer. It is a single-user tool: the PIN does not encrypt the database or workbook, and the local API is not designed for internet hosting. Tax rules, defaults and projections need your own review before decisions; they are not live data feeds. See the [handbook's limitations](Dev/docs/HANDBOOK.md#limits-and-privacy).

## Run desktop from source

Install Node.js 22.13 or newer in the Node 22 line and npm 10 or newer. From a clone:

```powershell
cd Dev
npm ci
npm run desktop:dev
```

For a browser-only development session, run `npm run dev` and open `http://127.0.0.1:3000`. Development data defaults to `Dev/`; use only sample data in the checkout. See [development setup](Dev/docs/DEVELOPMENT.md).

## Documentation

| Need | Read |
|---|---|
| Web beta architecture, setup and deployment | [Web README](Web/README.md) · [Backend runbook](supabase/README.md) |
| Shared calculations and workbook behavior | [Finance core](packages/finance-core/README.md) |
| Desktop first use, everyday workflow, backup and recovery | [Handbook](Dev/docs/HANDBOOK.md) |
| Detailed page-by-page help | [English guide](Dev/docs/USER_GUIDE.md) · [ภาษาไทย](Dev/docs/USER_GUIDE.th.md) |
| Push changes and publish a version | [Publishing guideline](Dev/docs/PUBLISHING_GUIDE.md) |
| Build, test or contribute | [Development](Dev/docs/DEVELOPMENT.md) · [Contributing](CONTRIBUTING.md) |
| Understand the implementation | [Project map](Dev/docs/PROJECT_MAP.md) · [Architecture](Dev/docs/ARCHITECTURE.md) · [Formulas](Dev/docs/FORMULAS.md) |
| Privacy and vulnerability reporting | [Security policy](SECURITY.md) |
| All technical documentation | [Documentation index](Dev/docs/README.md) |

## License

Project code and documentation are available under the [MIT License](LICENSE). Bundled fonts and other third-party dependencies retain their own licenses; font notices are in [`Dev/public/fonts/`](Dev/public/fonts/).
