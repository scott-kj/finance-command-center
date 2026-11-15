// electron-builder afterPack hook: copy the Next standalone server (with its node_modules)
// into <app>/resources/server. Done here instead of extraResources because electron-builder's
// file matcher drops node_modules folders from extraResources.
const fs = require('fs');
const path = require('path');

exports.default = async function afterPack(context) {
  const src = path.join(context.packager.projectDir, '.next', 'standalone');
  if (!fs.existsSync(path.join(src, 'server.js'))) throw new Error('afterPack: .next/standalone/server.js missing — run `next build` + scripts/prepare-standalone.ts first');
  const resources = context.electronPlatformName === 'darwin'
    ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
    : path.join(context.appOutDir, 'resources');
  const dest = path.join(resources, 'server');
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(src, dest, { recursive: true, dereference: true, filter: (p) => !/(^|[\\/])(local\.db.*|Ref File|backups|logs|\.env.*)$/.test(p) });
  const docs = path.join(resources, 'docs');
  fs.mkdirSync(docs, { recursive: true });
  fs.copyFileSync(path.join(context.packager.projectDir, '..', 'LICENSE'), path.join(resources, 'LICENSE-Finance-Command-Center.txt'));
  for (const f of ['USER_GUIDE.md', 'USER_GUIDE.th.md']) {
    const p = path.join(context.packager.projectDir, 'docs', f);
    if (fs.existsSync(p)) fs.copyFileSync(p, path.join(docs, f));
  }
  console.log(`  • afterPack: server copied to ${path.relative(context.packager.projectDir, dest)}`);
};
