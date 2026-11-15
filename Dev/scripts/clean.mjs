#!/usr/bin/env node
// scripts/clean.mjs — remove regenerable build output and prune old backups.
//
//   npm run clean          build artefacts only (.next, desktop/dist, resources/server,
//                          release/win-unpacked + builder metadata, logs, tsbuildinfo)
//   npm run clean -- --backups[=N]
//                          also keep only the newest N (default 5) backups per file in ./backups
//   npm run clean -- --dry  show what would be removed
//
// Never touches: src, docs, node_modules, local.db, Ref File/, installers (*.exe/*.dmg/*.AppImage/*.deb).
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const releaseDir = join(root, '..', 'release');
const args = process.argv.slice(2);
const dry = args.includes('--dry');
const backupsArg = args.find((a) => a.startsWith('--backups'));
const keep = backupsArg ? Number(backupsArg.split('=')[1] ?? 5) || 5 : null;

const targets = [
  '.next', 'desktop/dist', 'resources/server', '../release/win-unpacked', '../release/mac', '../release/linux-unpacked',
  '../release/builder-debug.yml', '../release/builder-effective-config.yaml', 'tsconfig.tsbuildinfo', 'desktop/tsconfig.tsbuildinfo',
];
for (const f of existsSync(releaseDir) ? readdirSync(releaseDir) : []) if (f.endsWith('.blockmap')) targets.push(`../release/${f}`);
for (const f of existsSync(join(root, 'logs')) ? readdirSync(join(root, 'logs')) : []) targets.push(`logs/${f}`);

let removed = 0;
for (const rel of targets) {
  const p = join(root, rel);
  if (!existsSync(p)) continue;
  console.log(`${dry ? 'would remove' : 'remove'}  ${rel}`);
  if (!dry) rmSync(p, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  removed++;
}

if (keep !== null && existsSync(join(root, 'backups'))) {
  // Group "<name>.<timestamp><ext>" by <name><ext>, newest first, drop everything past `keep`.
  const groups = new Map();
  for (const f of readdirSync(join(root, 'backups'))) {
    const m = f.match(/^(.*)\.(\d{4}-\d{2}-\d{2}T[\d-]+Z)(\.[^.]+)$/);
    if (!m) continue;
    const key = m[1] + m[3];
    const list = groups.get(key) ?? [];
    list.push({ f, t: statSync(join(root, 'backups', f)).mtimeMs });
    groups.set(key, list);
  }
  for (const [key, list] of groups) {
    list.sort((a, b) => b.t - a.t);
    for (const { f } of list.slice(keep)) {
      console.log(`${dry ? 'would prune' : 'prune'}   backups/${f}  (keeping newest ${keep} of ${key})`);
      if (!dry) rmSync(join(root, 'backups', f), { force: true });
      removed++;
    }
  }
}
console.log(removed === 0 ? 'Nothing to clean.' : `${dry ? 'Would remove' : 'Removed'} ${removed} item(s).`);
