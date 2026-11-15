# Publishing and maintenance guideline

The public project is [scott-kj/finance-command-center](https://github.com/scott-kj/finance-command-center). Source is under `Dev/`. GitHub Releases distributes the Windows desktop installer; this application is not a hosted website.

## 1. Work in the public checkout

Use a fresh clone of the public repository for future work:

```powershell
git clone https://github.com/scott-kj/finance-command-center.git
cd finance-command-center
git switch -c fix/describe-the-change
cd Dev
npm ci
```

The public repository begins with a reviewed source snapshot. Keep old private development repositories separate: ignored files can still be tracked, and a historical commit can contain a database or workbook even when the latest tree does not. Do not push an unreviewed private branch, old tags, or all refs into this repository.

Keep real data outside the checkout. Use the generated sample template and synthetic fixtures for tests, screenshots and demonstrations. The only workbook intended for the source repository is `Dev/resources/Reference_Data_Master.template.xlsx`.

## 2. Make and verify a change

Follow [CONTRIBUTING.md](../../CONTRIBUTING.md), the [development guide](DEVELOPMENT.md) and the [architecture](ARCHITECTURE.md). Before committing, run from `Dev/`:

```powershell
npm run typecheck
npm run lint
npm test
npm run verify:baseline
npm run audit:unused
```

Check each command's exit status; stop and fix failures. Build and exercise the packaged app for changes to desktop startup, native dependencies, packaging, import/export or storage.

Return to the repository root and inspect the actual files being committed:

```powershell
cd ..
git status --short
git diff
git diff --cached
git ls-files
node scripts/check-public-files.mjs
```

The public-file check also runs in CI. It checks tracked file paths for forbidden runtime and secret artifacts; it does not replace inspecting spreadsheet contents, screenshots or Git history.

Stage only reviewed paths, then inspect `git diff --cached` again. Exclude databases and sidecars, backups, user workbooks, exported ZIPs, logs, caches, environment secrets, signing certificates and build diagnostics. Review screenshots and spreadsheet contents too. A `.gitignore` rule does not remove a file already tracked.

Commit with a short explanation and push your branch:

```powershell
git commit -m "fix: describe the corrected behavior"
git push -u origin fix/describe-the-change
```

Open a pull request to `main`, inspect its changes and wait for checks to pass before merging. GitHub's official [local-code publishing instructions](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github) explain authentication and remotes.

## 3. Prepare a version

From `Dev/`, update `package.json` and `package-lock.json` together:

```powershell
npm version patch --no-git-tag-version
```

Use a patch for compatible fixes, a minor for new features or schema changes, and a major for incompatible behavior. Update [CHANGELOG.md](../CHANGELOG.md), [VERSIONS.md](../VERSIONS.md) and affected guides. Record migration effects, known limitations, signing status and actual tests. Do not copy old verification claims into a new release.

Run the checks above on the final changes. On Windows, build a versioned output folder, replacing `<version>`:

```powershell
npm run desktop:build:win -- --config.directories.output=../release/v<version>
```

Run a packaged smoke test with an isolated synthetic profile. The workflow in [release.yml](../../.github/workflows/release.yml) shows the current command. Check fresh startup and restart, the template, key pages, workbook save/export, PIN behavior and the bundled English/Thai guides. Never aim a smoke test at your personal data folder.

Inspect the packaged resources for accidental personal data and include third-party license notices. Record the installer's SHA-256 using `Get-FileHash`. Signed releases require separately configured signing credentials; never commit them.

## 4. Publish through GitHub Actions

The workflow checks pushes to `main` and pull requests. A `v*` tag runs the Windows x64 build and creates a GitHub Release after its checks and packaged smoke tests pass. You can also build or publish manually from the Actions page.

### Publish from the GitHub page

1. Merge the reviewed version commit into `main` and confirm its normal checks pass.
2. Open **Actions → Release → Run workflow** and select the **main** branch. Confirm this is the intended version commit.
3. Leave **Publish a GitHub release after checks** unchecked to build downloadable Actions artifacts only. Check **Publish a GitHub release after checks** to create the version tag and public release after the build, checks and smoke tests pass. The version comes from `Dev/package.json`.
4. Run the workflow and follow its progress. The release uses the exact dispatched commit. Manual publication refuses an existing tag or release; bump the package version before publishing another version.
5. Inspect the release and assets using the verification list below.

### Publish by pushing a version tag

Once the reviewed version commit is on `main`, verify that the package version and chosen tag match:

```powershell
git switch main
git pull --ff-only
git status --short
git tag v<version>
git push origin v<version>
```

Use the real version, such as `v1.4.2`, only if that tag is not already published. Choose either the manual Publish route or this tag route for a version. Watch the run under **Actions**; a submitted workflow or pushed tag alone is not evidence of a successful release.

After the workflow finishes, verify on the release page:

- The tag points to the intended commit.
- The Windows installer, matching `.blockmap`, `latest.yml` and `SHA256SUMS.txt` are attached.
- The checksum matches a downloaded installer.
- Release notes accurately describe changes and data compatibility.
- The repository and release are publicly readable without signing in.

GitHub's [release management guide](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository) covers editing release notes and assets. If publishing manually, build from the same tagged commit and upload only those intended assets. Exclude `win-unpacked/`, debug YAML, private verification reports and app-data folders.

## 5. Updates and rollback

The app's explicit **Check for updates** action uses GitHub release metadata. Automatic downloading is disabled; the update dialog links to the release page for manual installation. Keep the installer, blockmap and manifest from the same build together. Do not claim background or automatic installation.

Fix a defective published build by releasing a new patch version. Avoid changing an existing public tag or silently replacing its installer. Keep earlier releases available for recovery.

Before a user upgrades, they should export a backup and close the app. For a rollback, preserve current data and use a database backup compatible with the older schema. See the [handbook recovery steps](HANDBOOK.md#recover-or-move-to-another-computer).

## 6. Maintain the public project

Review issues using invented data and redact submitted private material before further sharing. Keep dependency updates and their tests current; examine security advisories rather than treating a clean build as a security audit. Review tax calculations and defaults before claiming support for a new tax year.

Windows x64 is the supported public packaging target. Keep macOS/Linux marked experimental until their installers and upgrade paths have been tested. GitHub Pages may host static documentation, but it cannot run this app's Node/SQLite backend; see [GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site).

MIT covers this project's code and documentation. Retain bundled font and dependency license notices, and confirm the provenance of new third-party assets before distributing them.
