# Finance Command Center application

This folder contains the Next.js application, Electron desktop shell, tests and build inputs. Start with the [project README](../README.md), [handbook](docs/HANDBOOK.md) or [documentation index](docs/README.md).

## Development

Use Node.js 22.13+ in the Node 22 line and npm 10+:

```powershell
npm ci
npm run desktop:dev
```

`npm run dev` starts a local browser session at `http://127.0.0.1:3000`. The development server uses this folder for mutable data unless `APP_DATA_DIR` is set. Use synthetic data when developing or taking public screenshots.

## Verify and build

```powershell
npm run typecheck
npm run lint
npm test
npm run verify:baseline
npm run audit:unused
npm run desktop:build:win
```

Run the Windows build on Windows. Installers go to the repository's ignored `release/` directory. See the [publishing guideline](docs/PUBLISHING_GUIDE.md) for checksums, packaged smoke checks and GitHub Releases.

## Data storage

New Windows installations store data in `%APPDATA%\finance-command-center`. Version 1.4.2 continues using an existing 1.4.1 custom data folder when it contains `local.db`; it does not relocate that data. **File → Open data folder** is the authoritative way to find the active folder.

`local.db` is the working database. **Save to Master Data** writes edits back to the selected workbook. The database, workbooks, exports, backups and logs are private runtime files and must stay out of Git. The bundled `resources/Reference_Data_Master.template.xlsx` contains examples only.

Stack: Next.js, React, TypeScript, Electron, SQLite/libSQL, Drizzle, SheetJS, Chart.js and Vitest. Exact dependency versions are in `package-lock.json`. The public build target is Windows x64; the macOS/Linux packaging configuration is experimental.
