import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const name of ['workspace-save', 'account-delete']) {
  const output = path.join(root, 'supabase/functions/_bundled', name, 'index.ts');
  await mkdir(path.dirname(output), { recursive: true });
  await build({
    absWorkingDir: root,
    entryPoints: [`supabase/functions/${name}/index.ts`],
    outfile: output, bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
    alias: { zod: 'npm:zod@4.6.7' },
    external: ['npm:@supabase/supabase-js@2.120.0', 'npm:zod@4.6.7'],
    conditions: ['import', 'default'], legalComments: 'none', sourcemap: false,
  });
  console.log(`${name}: ${path.relative(root, output)}`);
}
