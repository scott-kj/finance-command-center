# Release process

Use the [publishing and maintenance guideline](PUBLISHING_GUIDE.md) for the complete release procedure: public checkout, privacy review, versioning, quality checks, Windows packaging, GitHub Actions, checksums and rollback.

The version history is in [VERSIONS.md](../VERSIONS.md), and release notes are in [CHANGELOG.md](../CHANGELOG.md). The authoritative workflow is [`.github/workflows/release.yml`](../../.github/workflows/release.yml).

## Start a release

After the reviewed version is on `main` and its checks pass, open **Actions → Release → Run workflow**, select **main**, and enable **Publish a GitHub release after checks**. The workflow builds and tests the selected commit, then creates the version tag and release from that exact commit. Manual publication refuses an existing tag or release. Leave that checkbox unchecked for artifacts only. Pushing a matching `v<version>` tag remains an alternative. Use one route per new version and verify the completed public release.

## Release requirements

- Build from the reviewed version commit; `package.json`, `package-lock.json` and the `v<version>` tag must agree.
- Pass type checking, lint, tests, financial baseline checks and unused-dependency checks.
- Test the packaged Windows x64 application with a fresh synthetic profile and again after restart.
- Review packaged files for private data and preserve applicable third-party notices.
- Publish the installer, matching blockmap, `latest.yml`, checksums and accurate notes.
- Verify the public download after publishing. A local build or pushed tag alone does not establish a successful release.

New Windows users use the OS user-data folder. Existing 1.4.1 custom data folders are retained when a database is present. Version 1.4.2 does not automatically move those folders and does not change schema version 3.

Update checks are explicit; downloading and installation remain manual. Builds are unsigned unless the specific release says otherwise. macOS/Linux packaging configurations are experimental.
