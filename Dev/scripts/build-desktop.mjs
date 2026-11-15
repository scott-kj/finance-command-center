// Bundle the Electron main + preload with esbuild so app.asar contains only these two files
// (electron-updater and friends are inlined; the Next server ships separately under resources/server).
import { build } from 'esbuild';
import { rmSync } from 'fs';

rmSync('desktop/dist', { recursive: true, force: true });
const common = { bundle: true, platform: 'node', target: 'node22', format: 'cjs', external: ['electron'], sourcemap: false, logLevel: 'info', outdir: 'desktop/dist' };
await build({ ...common, entryPoints: ['desktop/main.ts'] });
await build({ ...common, entryPoints: ['desktop/preload.ts'] });
