import { randomBytes, scryptSync, createCipheriv, createDecipheriv } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const MAX_BYTES = 256 * 1024 * 1024;
const TABLES = ['auth.users', 'auth.identities', 'private.beta_allowlist', 'public.finance_workspaces'];

export function encryptBackup(bytes, passphrase) {
  if (passphrase.length < 16) throw new Error('Use a backup passphrase of at least 16 characters.');
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = scryptSync(passphrase, salt, 32);
  try {
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from('finance-command-center-backup-v1'));
    const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()]);
    return JSON.stringify({ format: 'finance-command-center-encrypted-backup', version: 1,
      createdAt: new Date().toISOString(), salt: salt.toString('base64'), iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'), payload: encrypted.toString('base64') });
  } finally { key.fill(0); }
}

export function decryptBackup(text, passphrase) {
  const value = JSON.parse(text);
  if (value.format !== 'finance-command-center-encrypted-backup' || value.version !== 1)
    throw new Error('Unsupported backup format.');
  const salt = Buffer.from(value.salt, 'base64');
  const iv = Buffer.from(value.iv, 'base64');
  const tag = Buffer.from(value.tag, 'base64');
  const payload = Buffer.from(value.payload, 'base64');
  if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16 || payload.length > MAX_BYTES)
    throw new Error('Invalid backup.');
  const key = scryptSync(passphrase, salt, 32);
  try {
    const cipher = createDecipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from('finance-command-center-backup-v1'));
    cipher.setAuthTag(tag);
    // Authenticate the complete archive before sending any SQL to a database.
    return Buffer.concat([cipher.update(payload), cipher.final()]);
  } finally { key.fill(0); }
}

function databaseEnvironment(connection) {
  const url = new URL(connection);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('A PostgreSQL connection URL is required.');
  const env = { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)) || 'postgres', PGSSLMODE: 'require' };
  delete env.FCC_DATABASE_URL;
  delete env.FCC_BACKUP_PASSPHRASE;
  return env;
}

async function runPostgres(name, args, env, input) {
  const binary = process.env.FCC_POSTGRES_BIN ? path.join(process.env.FCC_POSTGRES_BIN, name + (process.platform === 'win32' ? '.exe' : '')) : name;
  return await new Promise((resolve, reject) => {
    const child = spawn(binary, args, { env, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks = [];
    let size = 0;
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BYTES) { child.kill(); reject(new Error('Backup exceeds the 256 MiB operator limit.')); }
      else chunks.push(chunk);
    });
    // PostgreSQL errors can include private values. Do not print them.
    child.stderr.resume();
    child.on('error', () => reject(new Error(`${name} could not start. Install PostgreSQL 17 client tools or set FCC_POSTGRES_BIN.`)));
    child.on('close', code => code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`${name} failed; check connection, permissions and target compatibility.`)));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

async function main() {
  const [action, filename] = process.argv.slice(2);
  if (!['backup', 'restore'].includes(action) || !filename)
    throw new Error('Usage: node scripts/finance-backup.mjs backup|restore <absolute .fccbackup path>');
  if (!path.isAbsolute(filename) || !filename.endsWith('.fccbackup')) throw new Error('Use an absolute .fccbackup path outside the repository.');
  const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const relative = path.relative(repository, filename);
  if (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)) throw new Error('Backups must be stored outside the repository.');
  const connection = process.env.FCC_DATABASE_URL;
  const passphrase = process.env.FCC_BACKUP_PASSPHRASE;
  if (!connection || !passphrase) throw new Error('Set FCC_DATABASE_URL and FCC_BACKUP_PASSPHRASE securely in this process environment.');
  const env = databaseEnvironment(connection);
  if (action === 'backup') {
    const archive = await runPostgres('pg_dump', ['--format=custom', '--data-only', '--no-owner', '--no-acl', ...TABLES.flatMap(table => ['--table', table])], env);
    try { await writeFile(filename, encryptBackup(archive, passphrase), { flag: 'wx', mode: 0o600 }); }
    finally { archive.fill(0); }
    console.log('Encrypted backup created. Keep the passphrase separately; retain four weekly copies.');
  } else {
    const archive = decryptBackup(await readFile(filename, 'utf8'), passphrase);
    try {
      const count = await runPostgres('psql', ['--no-psqlrc', '--tuples-only', '--no-align', '--set=ON_ERROR_STOP=1', '--command',
        'select (select count(*) from auth.users) + (select count(*) from private.beta_allowlist) + (select count(*) from public.finance_workspaces);'], env);
      if (count.toString().trim() !== '0') throw new Error('Restore requires an empty recovery project with the application migrations applied. Existing data will not be overwritten.');
      await runPostgres('pg_restore', ['--dbname', env.PGDATABASE, '--data-only', '--no-owner', '--no-acl', '--single-transaction', '--exit-on-error'], env, archive);
      console.log('Backup restored. Verify counts and totals, configure Google OAuth, and require everyone to sign in again.');
    } finally { archive.fill(0); }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
