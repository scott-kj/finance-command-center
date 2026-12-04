// ─────────────────────────────────────────────────────────────
// generate-data-model-doc.ts — docs/DATA_MODEL.md from src/db/schema.ts
//
//   npm run docs:data-model
//
// Introspects the Drizzle tables (columns, SQL types, nullability, defaults)
// so the document cannot drift from the schema, and enriches each table with
// the workbook sheet it mirrors and whether it is user input or derived.
// Column descriptions are taken from the trailing `// …` comment on the
// column's line in schema.ts.
// ─────────────────────────────────────────────────────────────

import * as fs from 'fs';
import * as path from 'path';
import { is } from 'drizzle-orm';
import { getTableConfig, SQLiteTable as SQLiteTableClass, type SQLiteTable } from 'drizzle-orm/sqlite-core';
import * as schema from '../src/db/schema';
import { CURRENT_SCHEMA_VERSION, STEPS } from '../src/db/migrate';

interface TableMeta {
  kind: 'input' | 'derived' | 'system';
  sheet: string | null;
  module: string;
  note: string;
}

/** Hand-maintained facts drizzle cannot know. Add a line when adding a table. */
const META: Record<string, TableMeta> = {
  accounting_wallets: { kind: 'input', sheet: null, module: 'Accounting', note: 'Durable local wallets with currency and opening balance in hundredths. Immutable import_name keeps source history linked after display renames. Workbook imports do not replace these rows.' },
  accounting_transactions: { kind: 'input', sheet: null, module: 'Accounting', note: 'Historical signed cash movements in integer hundredths, separate from the planning schedule. Review, transfer, adjustment and explicitly excluded entries affect balances but not income/expense. With, event and member metadata is retained; metadata_edited protects manual corrections from reimports. Import fingerprints preserve repeated rows and enrich matching reimports.' },
  properties: { kind: 'input', sheet: 'Properties', module: 'Real Estate Portfolio', note: 'One row per income property. `net_cash_flow` and `equity_percent` are recomputed on every write.' },
  rental_fees: { kind: 'input', sheet: 'Invoice_Fees', module: 'Real Estate Portfolio', note: 'Rent collected per room per month. `property_id` is resolved by room → unit → id suffix at import.' },
  assets: { kind: 'input', sheet: 'Assets_Liabilities', module: 'Asset & Liability / Investments', note: 'Balance-sheet rows. Liabilities are stored as positive magnitudes whatever sign the sheet uses.' },
  transactions: { kind: 'input', sheet: 'Transactions', module: 'Cash Flow', note: 'Monthly schedule for one reference month. Rent / mortgage rows are advisory; Properties is authoritative.' },
  insurance_policies: { kind: 'input', sheet: 'Insurance_Policies', module: 'Insurance', note: '' },
  tax_deductions: { kind: 'input', sheet: 'Tax_Deductions', module: 'Tax Planning', note: 'One row per allowance per tax year (BE). The latest year drives the estimate.' },
  milestones: { kind: 'input', sheet: 'Milestones', module: 'Command Center / User Setup', note: 'The largest `target_net_worth` is the long-term freedom target.' },
  investment_holdings: { kind: 'input', sheet: 'Investment_Portfolio', module: 'Investments', note: 'Replaced wholesale by the broker summary sync or the sheet import. Market values are derived at read time.' },
  user_settings: { kind: 'input', sheet: 'User_Assumptions', module: 'User Setup', note: 'Single row `current_user`. Also holds desktop settings: PIN hash, chosen workbook path, locale.' },
  kpi_snapshots: { kind: 'derived', sheet: null, module: 'Command Center', note: 'Row `current`, rewritten by the `kpi.compute` job. Every value is copied from the engine snapshot.' },
  portfolio_snapshots: { kind: 'derived', sheet: null, module: 'Command Center / Investments', note: 'One dated portfolio row per day the `quant.compute` job ran. Accounting history is stored separately.' },
  asset_valuation_models: { kind: 'derived', sheet: null, module: 'Real Estate Portfolio', note: 'Valuation assumptions the engine actually applied per unit (cap rate, vacancy, reserve).' },
  cashflow_forecasts: { kind: 'derived', sheet: null, module: 'Command Center / User Setup', note: 'Monte Carlo output (10,000 paths × 36 months) — P10/P50/P90 surplus, VaR/CVaR 99, cash-buffer recommendation.' },
  sync_log: { kind: 'system', sheet: null, module: 'User Setup', note: 'Audit trail of imports, master writes and broker-summary syncs (on success rows `error` stores the summary file mtime).' },
  app_meta: { kind: 'system', sheet: null, module: '—', note: 'Key/value store; `schema_version` drives src/db/migrate.ts.' },
};

const src = fs.readFileSync(path.join(process.cwd(), 'src', 'db', 'schema.ts'), 'utf8');

/** Trailing comment for a column, e.g. `status: text('status').notNull(), // 'Rented' | 'Vacant'`. */
function columnComment(tableVar: string, columnName: string): string {
  const tableStart = src.indexOf(`export const ${tableVar} = sqliteTable(`);
  if (tableStart < 0) return '';
  const body = src.slice(tableStart, src.indexOf('\n});', tableStart) + 4);
  const re = new RegExp(`\\(\\s*'${columnName}'[^\\n]*?//\\s*(.*)$`, 'm');
  const m = body.match(re);
  return m ? m[1].trim().replace(/\|/g, '\\|') : '';
}

function sqlType(col: { getSQLType: () => string }): string {
  return col.getSQLType().toUpperCase();
}

const tables = Object.entries(schema).filter(([, v]) => is(v, SQLiteTableClass)) as Array<[string, SQLiteTable]>;

/**
 * System tables that exist only through raw SQL in src/db/migrate.ts (not declared in schema.ts).
 * Listed here by hand so the generated doc stays complete.
 */
const RAW_SQL_TABLES: Array<{ name: string; columns: Array<{ name: string; type: string; notNull: boolean; pk: boolean; comment: string }> }> = [
  { name: 'app_meta', columns: [
    { name: 'key', type: 'TEXT', notNull: true, pk: true, comment: '' },
    { name: 'value', type: 'TEXT', notNull: false, pk: false, comment: '' },
  ] },
];

let md = `# Data model — \`local.db\`

> Generated by \`npm run docs:data-model\` from \`src/db/schema.ts\`. Do not edit by hand.
> Schema version **${CURRENT_SCHEMA_VERSION}** (runtime migrator: \`src/db/migrate.ts\`; drizzle history: \`src/db/migrations/\`).

The database lives at \`APP_DATA_DIR/local.db\` (see [ARCHITECTURE.md](ARCHITECTURE.md#app_data_dir-layout)).
Workbook **input** tables mirror sheets of \`Reference_Data_Master.xlsx\` and are replaced on workbook upload / import.
Accounting wallets and transactions are independent durable inputs; workbook imports leave them intact.
**derived** tables are rewritten by the in-process jobs; **system** tables are internal.

## Tables

| Table | Kind | Workbook sheet | Module | Notes |
|---|---|---|---|---|
`;
for (const [name, table] of tables) {
  const cfg = getTableConfig(table);
  const meta = META[cfg.name];
  if (!meta) throw new Error(`No META entry for table ${cfg.name} — add one to scripts/generate-data-model-doc.ts`);
  md += `| [\`${cfg.name}\`](#${cfg.name.replace(/_/g, '')}) | ${meta.kind} | ${meta.sheet ? `\`${meta.sheet}\`` : '—'} | ${meta.module} | ${meta.note} |\n`;
  void name;
}
for (const t of RAW_SQL_TABLES) {
  const meta = META[t.name];
  md += `| [\`${t.name}\`](#${t.name.replace(/_/g, '')}) | ${meta.kind} | — | ${meta.module} | ${meta.note} |\n`;
}

md += `\n## Relationships\n\n\`\`\`mermaid\nerDiagram\n  properties ||--o{ rental_fees : "property_id"\n  properties ||--o{ asset_valuation_models : "asset_id"\n  user_settings ||--|| kpi_snapshots : "settings feed the engine"\n  investment_holdings }o--|| user_settings : "as_of / FX"\n  accounting_wallets ||--o{ accounting_transactions : "wallet_id / transfer_wallet_id"\n\`\`\`\n\nWorkbook input tables are loaded by \`src/server/portfolio.ts → loadSnapshot()\` and fed to the pure engine (\`src/domain/snapshot.ts\`); their joins are resolved in \`src/domain/normalize.ts\`. Accounting uses the independent \`src/server/accounting.ts\` loader and \`src/domain/accounting.ts\` calculations. It never replaces the monthly planning schedule.\n`;

for (const [varName, table] of tables) {
  const cfg = getTableConfig(table);
  const meta = META[cfg.name];
  md += `\n## ${cfg.name}\n\n`;
  md += `**${meta.kind}** · sheet: ${meta.sheet ? `\`${meta.sheet}\`` : '—'} · module: ${meta.module}${meta.note ? `\n\n${meta.note}` : ''}\n\n`;
  md += `| Column | Type | Null | Default | Description |\n|---|---|---|---|---|\n`;
  for (const col of cfg.columns) {
    const def = col.default === undefined ? '' : typeof col.default === 'object' && col.default !== null && 'queryChunks' in (col.default as object) ? 'SQL' : JSON.stringify(col.default);
    const pk = col.primary ? ' (PK)' : '';
    const uniq = cfg.uniqueConstraints.some((u) => u.columns.some((c) => c.name === col.name)) || col.isUnique ? ' (unique)' : '';
    md += `| \`${col.name}\`${pk}${uniq} | ${sqlType(col)} | ${col.notNull ? 'no' : 'yes'} | ${def} | ${columnComment(varName, col.name)} |\n`;
  }
  const fks = cfg.foreignKeys.map((fk) => { const r = fk.reference(); return `\`${r.columns.map((c) => c.name).join(', ')}\` → \`${getTableConfig(r.foreignTable).name}.${r.foreignColumns.map((c) => c.name).join(', ')}\``; });
  if (fks.length) md += `\nForeign keys: ${fks.join('; ')}\n`;
  if (cfg.indexes.length) md += `\nIndexes: ${cfg.indexes.map((i) => `\`${i.config.name}\``).join(', ')}\n`;
  if (cfg.uniqueConstraints.length) md += `\nUnique: ${cfg.uniqueConstraints.map((u) => `(${u.columns.map((c) => c.name).join(', ')})`).join(', ')}\n`;
}

for (const t of RAW_SQL_TABLES) {
  const meta = META[t.name];
  md += `\n## ${t.name}\n\n`;
  md += `**${meta.kind}** · sheet: — · module: ${meta.module}${meta.note ? `\n\n${meta.note}` : ''}\n\n`;
  md += `| Column | Type | Null | Default | Description |\n|---|---|---|---|---|\n`;
  for (const col of t.columns) md += `| \`${col.name}\`${col.pk ? ' (PK)' : ''} | ${col.type} | ${col.notNull ? 'no' : 'yes'} |  | ${col.comment} |\n`;
}

md += `\n## Migration history\n\n| Version | Name |\n|---|---|\n`;
for (const s of STEPS) md += `| ${s.version} | ${s.name} |\n`;
md += `\nHow a migration reaches a user's machine: on every start \`ensureDatabaseSchema()\` reads \`app_meta.schema_version\`, backs up \`local.db\` to \`APP_DATA_DIR/backups/\` when a step is pending, applies the pending steps in order and records the new version. See [DEVELOPMENT.md](DEVELOPMENT.md#migrations).\n`;

const out = path.join(process.cwd(), 'docs', 'DATA_MODEL.md');
fs.writeFileSync(out, md);
console.log(`wrote ${path.relative(process.cwd(), out)} (${tables.length + RAW_SQL_TABLES.length} tables)`);
