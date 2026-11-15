// Check staged files before the first push, and tracked files in CI.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const template = 'Dev/resources/Reference_Data_Master.template.xlsx';
function prohibitedPath(file) {
  return /(^|\/)(backups|logs|Ref File|graphify-out|node_modules|\.next|release|finance-command-center)(\/|$)/i.test(file)
    || /\.(db(?:-.*)?|sqlite.*|xls|xlsx|csv|pem|p12|pfx|key|exe|zip|blockmap|log)$/i.test(file) && file !== template
    || /(^|\/)\.env(?:\..*)?$/.test(file) && !file.endsWith('/.env.example')
    || /(^|\/)builder-(debug\.yml|effective-config\.yaml)$/.test(file);
}

// Small checks keep the privacy boundary from silently regressing.
assert(prohibitedPath('backups/example.xlsx'));
assert(prohibitedPath('Dev/local.db-wal'));
assert(prohibitedPath('Dev/.env.production'));
assert(!prohibitedPath(template));
assert(!prohibitedPath('Dev/.env.example'));
assert(!prohibitedPath('Dev/tests/fixtures/workbook.ts'));

const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
if (!files.length) throw new Error('No tracked files. Stage the reviewed public files first.');
try {
  execFileSync('git', ['diff', '--quiet'], { cwd: root, stdio: 'pipe' });
} catch {
  throw new Error('Unstaged tracked changes: review and stage the final files before checking.');
}
const problems = [];
for (const file of files) {
  if (prohibitedPath(file)) problems.push(`${file}: private data or generated artifact`);
  if (!/\.(?:[cm]?[jt]sx?|json|md|ya?ml|txt)$/.test(file) && !file.endsWith('.env.example')) continue;
  const content = readFileSync(resolve(root, file), 'utf8');
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(content)
    || /\bgh[pousr]_[A-Za-z0-9]{30,}\b/.test(content)
    || /\bgithub_pat_[A-Za-z0-9_]{40,}\b/.test(content)
    || /\bAKIA[0-9A-Z]{16}\b/.test(content)) problems.push(`${file}: possible credential`);
  if (/[A-Z]:[\\/]Users[\\/][^\s<>]+/.test(content)) problems.push(`${file}: machine-specific home path`);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Public-file checks passed for ${files.length} tracked files. Manually review fixtures, images, templates, and history before publishing.`);
}
