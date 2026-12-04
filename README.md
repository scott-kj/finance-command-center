# Finance Command Center

A local desktop dashboard for personal finances, built around an Excel workbook. Track net worth, cash flow, rental properties, investments, insurance and planning scenarios in one place. English and Thai user guides are included.

**[Download Windows releases](https://github.com/scott-kj/finance-command-center/releases) · [Handbook](Dev/docs/HANDBOOK.md) · [คู่มือภาษาไทย](Dev/docs/USER_GUIDE.th.md) · [Publishing guideline](Dev/docs/PUBLISHING_GUIDE.md)**

## Get started

1. Open the release page and download the Windows x64 installer listed under **Assets**. GitHub's automatic **Source code** archives contain source, not an installer.
2. Check the release notes and checksum, then install and open Finance Command Center. Builds are unsigned unless a release explicitly states otherwise.
3. Choose **Start from the template** to explore with sample data, or import a workbook that follows the template. Replace all sample rows before using the figures for your own planning.
4. Make changes in **Setup & roadmap**, review **Data quality**, and use **Save to Master Data** to write database edits back to your workbook.

Windows x64 is the public release target. macOS and Linux build configurations are experimental; no supported installers are promised for those platforms.

## What it includes

- Daily income and expense accounting, wallets, transfers, transaction history and Money Lover XLSX/CSV/TSV import.
- Net worth, balance sheet and monthly cash flow.
- Rental-property metrics and collection history.
- Investment holdings, allocation and reconciliation with balance-sheet rows.
- Insurance coverage and an implemented Thai income-tax estimate.
- Net-worth and retirement scenarios, with assumptions you can adjust.
- Workbook import/export, local SQLite storage, backups, a local PIN lock, and light/dark themes.

The app runs on your computer. It is a single-user tool: the PIN does not encrypt the database or workbook, and the local API is not designed for internet hosting. Tax rules, defaults and projections need your own review before decisions; they are not live data feeds. See the [handbook's limitations](Dev/docs/HANDBOOK.md#limits-and-privacy).

## Run from source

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
| First use, everyday workflow, backup and recovery | [Handbook](Dev/docs/HANDBOOK.md) |
| Detailed page-by-page help | [English guide](Dev/docs/USER_GUIDE.md) · [ภาษาไทย](Dev/docs/USER_GUIDE.th.md) |
| Push changes and publish a version | [Publishing guideline](Dev/docs/PUBLISHING_GUIDE.md) |
| Build, test or contribute | [Development](Dev/docs/DEVELOPMENT.md) · [Contributing](CONTRIBUTING.md) |
| Understand the implementation | [Project map](Dev/docs/PROJECT_MAP.md) · [Architecture](Dev/docs/ARCHITECTURE.md) · [Formulas](Dev/docs/FORMULAS.md) |
| Privacy and vulnerability reporting | [Security policy](SECURITY.md) |
| All technical documentation | [Documentation index](Dev/docs/README.md) |

## License

Project code and documentation are available under the [MIT License](LICENSE). Bundled fonts and other third-party dependencies retain their own licenses; font notices are in [`Dev/public/fonts/`](Dev/public/fonts/).
