# Contributing

Use the [development guide](Dev/docs/DEVELOPMENT.md) to run the app, and the [project map](Dev/docs/PROJECT_MAP.md) to find the code responsible for a feature.

1. Create a branch from `main` for one focused change.
2. Use synthetic data. Never attach a real financial workbook, database, export, account number, tenant record, PIN or unredacted log to a commit or issue.
3. Keep financial calculations in `Dev/src/domain/`; keep file/database operations in server code. Add a regression test when changing calculations, imports, migrations or data safety.
4. Run `typecheck`, `lint`, `test`, `verify:baseline` and `audit:unused` from `Dev/`, then `node scripts/check-public-files.mjs` from the repository root.
5. Explain the concrete problem, resulting behavior and validation in the pull request. Update the handbook when user behavior changes.

For bug reports, include the app version, operating system, steps to reproduce, expected result and actual result. Use a minimal invented workbook or redacted screenshot. If the issue could expose data, avoid posting exploit details or private files publicly; follow [SECURITY.md](SECURITY.md).

The [publishing guideline](Dev/docs/PUBLISHING_GUIDE.md) is for maintainers preparing a release. Contributions are distributed under this repository's [MIT License](LICENSE); preserve applicable third-party notices.
