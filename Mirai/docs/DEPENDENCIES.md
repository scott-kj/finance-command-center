# Dependency review — Mirai 0.3

Reviewed 9 December 2026. ExcelJS stays at **4.4.0**; do not use an automatic audit fix that downgrades the workbook library. The initial root audit reported eight vulnerable package entries (six moderate, two high), including transitive parent entries. This is not a count of eight demonstrated exploits in Mirai. An independent audit attempt in the restricted shell failed with `ENOTFOUND registry.npmjs.org`; it did not establish a clean audit.

## Browser artifact evidence

A read-only esbuild run used the options in `build.mjs` plus `metafile:true`, without writing build output. It reported eight inputs and resolved ExcelJS to `node_modules/exceljs/dist/exceljs.min.js`, as declared by ExcelJS's `browser` field. `unzipper`, `archiver` and `glob` were absent from that input graph **and** from the bundled modules listed in ExcelJS's accompanying source map. The source map inspection is necessary because the prebuilt ExcelJS bundle is otherwise one opaque esbuild input.

Reviewed ExcelJS browser-bundle SHA-256:

`7e49da68588e250dbb8bba190d2caa8ab3787cc0284bda1d8b2f805c4df742c9`

The same source map **does contain older UUID v3/v5 implementation code**, including a supplied-buffer write loop without a bounds check. Its ExcelJS callers are in `lib/xlsx/xform/sheet/cf-ext/cf-rule-ext-xform.js` and call only `uuidv4()` with no arguments. Mirai itself generates IDs using browser `crypto.randomUUID()`. No path from workbook input to the affected UUID v3/v5/v6 supplied-buffer functions was found in this review. This is a reachability finding, not removal of the embedded code.

**npm overrides do not replace dependencies already embedded inside ExcelJS's prebuilt browser file.** Updating installed UUID therefore repairs the Node dependency tree but leaves those unused embedded functions unchanged. Do not describe the browser artifact as having no vulnerable dependency code or as having a zero-vulnerability guarantee.

## Findings and selected overrides

| Finding | Installed tree at review | Reachability and selected change |
|---|---|---|
| [unzipper sibling-prefix Zip Slip](https://github.com/advisories/GHSA-2756-j7rr-9464) | ExcelJS → unzipper 0.10.14 | Vulnerable extraction-to-disk functions are not used by Mirai. ExcelJS uses unzipper in its streaming reader; Mirai uses document `xlsx.load`/`writeBuffer`, which use JSZip. Select ExcelJS-scoped unzipper **0.12.5**, above the advisory's first fixed 0.12.4. |
| [UUID supplied-buffer bounds check](https://github.com/advisories/GHSA-w5hq-g745-h8pq) | ExcelJS → uuid 8.3.2 | Select ExcelJS-scoped uuid **11.1.1**, which includes the fix and retains CommonJS. The affected functions are not called by Mirai/ExcelJS's inspected use; the browser embedded-copy caveat above remains. |
| [glob absolute-ignore bypass with braces](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) | archiver-utils 2.1.0/3.0.4 → glob 7.2.3; old unzipper also led through fstream/rimraf | No browser glob module or first-party glob call. Select **glob 14.0.6 scoped beneath archiver-utils**, whose inspected consumers call `glob.sync`. The patched version retains `sync` and a CommonJS export. Do not globally override glob while old callback-style consumers remain. |

The selected package configuration is:

```json
{
  "overrides": {
    "exceljs": { "unzipper": "0.12.5", "uuid": "11.1.1" },
    "archiver-utils": { "glob": "14.0.6" }
  }
}
```

Use Node.js **22 or later** for development/build/test tooling; the offline end user needs no Node installation. Upstream metadata/source confirms [unzipper's CommonJS entry and replacement dependencies](https://github.com/ZJONSSON/node-unzipper/blob/master/package.json), [UUID 11.1.1 CommonJS exports](https://github.com/uuidjs/uuid/blob/v11.1.1/package.json), and [glob 14.0.6 exports/engine range](https://github.com/isaacs/node-glob/blob/v14.0.6/package.json), including its [sync export](https://github.com/isaacs/node-glob/blob/v14.0.6/src/index.ts). Source compatibility is a basis for testing, not proof that installation/regression checks already passed.

## Verification after applying the change

Applied and verified on 9 December 2026: the scoped overrides are installed and the lockfile updated; `npm audit --omit=dev` returned **0 entries**, the **49-test suite passed**, syntax/offline checks and the single-HTML build passed. `archiver-utils.file.expand` with a source glob passed after normalizing Windows path separators. These results concern the installed dependency tree and tested paths; the prebundled UUID caveat above still applies.

Regenerate the lockfile without changing ExcelJS, inspect `npm ls` for every overridden copy and removal of the old unzipper/fstream/rimraf chain, then run `npm audit --omit=dev`, the full test suite, offline build and workbook round-trip smoke. Retain the actual audit output and report any remaining entries. Recheck the browser bundle/source-map finding when ExcelJS or build resolution changes. Compatibility of `archiver-utils` should also be checked with a small `file.expand`/`glob.sync` call; no untrusted filesystem expansion or archive extraction is part of Mirai's workflow.

This review covers the listed advisories and current call paths. It does not prove absence of other vulnerabilities, memory exhaustion from every possible malformed workbook, or future dependency regressions.


## Executive report and typography · 12 December 2026

The build embeds the Thai and Latin WOFF2 files from `@fontsource/prompt` 5.3.1 (SIL Open Font License). The client uses `pdf-lib` 1.17.1 (MIT) for A4 image pages and the existing JSZip dependency to package multiple PNGs. These changes postdate the review above. The single HTML build includes third-party license notices and makes no external font requests.
