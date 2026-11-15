import { FlatCompat } from '@eslint/eslintrc';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

/** ESLint flat config: Next.js core-web-vitals + TypeScript rules. */
const config = [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    ignores: ['.next/**', 'next-env.d.ts', 'build/**', 'node_modules/**', 'out/**', 'dist/**', 'release/**', 'desktop/dist/**', 'public/**', 'backups/**', 'Ref File/**', '**/*_backup_*/**'],
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
];

export default config;
