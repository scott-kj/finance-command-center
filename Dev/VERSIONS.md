# Versions

Application versions are recorded in `package.json` and `package-lock.json`. Schema versions are stored separately in `app_meta.schema_version`.

## Public version

| Version | Date | Intended tag | Schema | Data and upgrade behavior |
|---|---|---|---|---|
| 1.5.0 | 2026-12-05 | `v1.5.0` | 4 | New Accounting ledger, wallet management, Money Lover import and dashboard. Additive tables; existing workbook schedules stay intact. |
| 1.4.3 | 2026-11-15 | `v1.4.3` | 3 | Corrected release filenames. Same application and data behavior as 1.4.2; no migration. |
| 1.4.2 | 2026-11-15 | `v1.4.2` | 3 | Public source release. New Windows profiles use the OS app-data directory. Existing 1.4.1 custom profiles are retained when a database is present. No schema or workbook-format change. Back up and close the app before installing. |

The [GitHub Releases page](https://github.com/scott-kj/finance-command-center/releases) is authoritative for published assets and their status. This file describes the version in the source tree and does not by itself confirm that a build was uploaded or verified.

Earlier development versions are summarized in [CHANGELOG.md](CHANGELOG.md). Their private Git history and data-containing artifacts are not part of this public repository.

## Recording a new version

1. Run `npm version patch --no-git-tag-version` from `Dev/` (or use minor/major as appropriate).
2. Update the changelog, this table and any changed guides. Include schema version, migration effects, limitations and actual validation.
3. Run the checks and packaged smoke tests in the [publishing guideline](docs/PUBLISHING_GUIDE.md).
4. Commit the reviewed change, tag it `v<version>` and verify the resulting public release and checksums.

Patch versions are for compatible fixes; minor versions add features or schema changes; major versions signal incompatible behavior. Never reuse a published version number or move an existing public release tag to new code.
