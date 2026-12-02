import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@finance/core'],
  // The installed core is copied into Dev/node_modules. Keep desktop packaging's server.js at the standalone root.
  outputFileTracingRoot: fileURLToPath(new URL('.', import.meta.url)),
  // Desktop build: self-contained server under .next/standalone (bundled by electron-builder).
  output: 'standalone',
  // Native SQLite bindings must stay as real node_modules, never bundled by webpack.
  serverExternalPackages: ['@libsql/client', 'libsql'],
  // Platform-specific SQLite bindings are loaded via dynamic require; make sure tracing keeps them.
  outputFileTracingIncludes: { '/api/**': ['./node_modules/@libsql/**', './node_modules/libsql/**'] },
  // The app never talks to the internet: no image optimisation service, no telemetry.
  images: { unoptimized: true },
  poweredByHeader: false,
};

export default nextConfig;
