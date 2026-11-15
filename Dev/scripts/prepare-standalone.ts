// ─────────────────────────────────────────────────────────────
// prepare-standalone.ts — make .next/standalone self-sufficient.
//
// `next build` with output:'standalone' leaves static assets and public/
// outside the standalone folder. Copy them in so electron-builder can ship
// the folder as one extraResource, and drop anything that must never be
// bundled (a dev local.db, workbooks, logs).
// ─────────────────────────────────────────────────────────────

import * as fs from 'fs';
import * as path from 'path';

const root = process.cwd();
const standalone = path.join(root, '.next', 'standalone');
if (!fs.existsSync(path.join(standalone, 'server.js'))) {
  console.error('No .next/standalone/server.js — run `next build` first (output: standalone).');
  process.exit(1);
}

const copy = (from: string, to: string) => {
  if (!fs.existsSync(from)) return;
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
  console.log(`copied ${path.relative(root, from)} → ${path.relative(root, to)}`);
};
copy(path.join(root, '.next', 'static'), path.join(standalone, '.next', 'static'));
copy(path.join(root, 'public'), path.join(standalone, 'public'));

// Native SQLite bindings: Next's file tracing misses the platform-specific @libsql/* packages
// (they are loaded through a dynamic require), so copy every one that npm installed.
const libsqlSrc = path.join(root, 'node_modules', '@libsql');
const libsqlDst = path.join(standalone, 'node_modules', '@libsql');
if (fs.existsSync(libsqlSrc)) {
  fs.mkdirSync(libsqlDst, { recursive: true });
  for (const pkg of fs.readdirSync(libsqlSrc)) {
    if (!fs.existsSync(path.join(libsqlDst, pkg))) {
      fs.cpSync(path.join(libsqlSrc, pkg), path.join(libsqlDst, pkg), { recursive: true, dereference: true });
      console.log(`copied native binding node_modules/@libsql/${pkg}`);
    }
  }
}
for (const dep of ['libsql', 'detect-libc']) {
  const from = path.join(root, 'node_modules', dep);
  const to = path.join(standalone, 'node_modules', dep);
  if (fs.existsSync(from) && !fs.existsSync(to)) { fs.cpSync(from, to, { recursive: true, dereference: true }); console.log(`copied node_modules/${dep}`); }
}
const native = fs.existsSync(libsqlDst) ? fs.readdirSync(libsqlDst).filter((n) => /^(win32|darwin|linux)-/.test(n)) : [];
if (native.length === 0) { console.error('No @libsql platform binding found in node_modules — run `npm ci` on this OS first.'); process.exit(1); }
console.log(`native bindings bundled: ${native.join(', ')}`);

for (const junk of ['local.db', 'local.db-wal', 'local.db-shm', 'Ref File', 'backups', 'logs', '.env', '.env.local']) {
  const p = path.join(standalone, junk);
  if (fs.existsSync(p)) { fs.rmSync(p, { recursive: true, force: true }); console.log(`removed ${path.relative(root, p)}`); }
}

const size = (dir: string): number => fs.readdirSync(dir, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
console.log(`standalone ready: ${(size(standalone) / 1024 / 1024).toFixed(1)} MB`);
