// ─────────────────────────────────────────────────────────────
// desktop/server.ts — start / stop the bundled Next standalone server.
//
// The server is a child process running `server.js` from
// <resources>/server with Electron's own binary in Node mode
// (ELECTRON_RUN_AS_NODE=1), bound to 127.0.0.1 on a free port.
// ─────────────────────────────────────────────────────────────

import { spawn, type ChildProcess } from 'child_process';
import * as net from 'net';
import * as path from 'path';
import * as fs from 'fs';

export interface ServerHandle {
  port: number;
  url: string;
  child: ChildProcess;
}

/** Ask the OS for a free loopback port. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => (port ? resolve(port) : reject(new Error('No free port'))));
    });
    srv.on('error', reject);
  });
}

/** Poll /api/health until the server answers (or time out). */
async function waitForHealth(url: string, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError = '';
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(5000) });
      if (r.ok) return;
      lastError = `HTTP ${r.status}`;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server did not become healthy within ${timeoutMs / 1000}s (${lastError})`);
}

export interface StartOptions {
  serverDir: string;
  dataDir: string;
  resourcesDir: string;
  appVersion: string;
  logFile: string;
}

/** Spawn the standalone server and wait until it is healthy. */
export async function startServer(opts: StartOptions): Promise<ServerHandle> {
  const entry = path.join(opts.serverDir, 'server.js');
  if (!fs.existsSync(entry)) throw new Error(`Bundled server not found: ${entry}`);
  const port = await freePort();
  fs.mkdirSync(path.dirname(opts.logFile), { recursive: true });
  const out = fs.openSync(opts.logFile, 'a');

  const child = spawn(process.execPath, [entry], {
    cwd: opts.serverDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(port),
      HOSTNAME: '127.0.0.1',
      APP_DATA_DIR: opts.dataDir,
      APP_RESOURCES_DIR: opts.resourcesDir,
      APP_VERSION: opts.appVersion,
      NEXT_TELEMETRY_DISABLED: '1',
    },
    stdio: ['ignore', out, out],
    windowsHide: true,
  });
  const url = `http://127.0.0.1:${port}`;
  try {
    await waitForHealth(url);
  } catch (e) {
    child.kill();
    throw e;
  }
  return { port, url, child };
}

/** SIGTERM the server and wait for it to exit (hard kill after `graceMs`). */
export function stopServer(handle: ServerHandle | null, graceMs = 8_000): Promise<void> {
  if (!handle || handle.child.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => { try { handle.child.kill('SIGKILL'); } catch { /* gone */ } resolve(); }, graceMs);
    handle.child.once('exit', () => { clearTimeout(timer); resolve(); });
    try {
      // Windows has no SIGTERM semantics for child processes; kill() is the graceful option there.
      handle.child.kill(process.platform === 'win32' ? undefined : 'SIGTERM');
    } catch { clearTimeout(timer); resolve(); }
  });
}
