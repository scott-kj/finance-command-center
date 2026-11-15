// ─────────────────────────────────────────────────────────────
// generate-template.ts — write the bundled template workbook.
//
//   npm run template:generate  →  resources/Reference_Data_Master.template.xlsx
//
// The desktop build ships this file as an extraResource; on first launch it is
// copied into APP_DATA_DIR/Ref File/ when no workbook exists yet.
// ─────────────────────────────────────────────────────────────

import * as fs from 'fs';
import * as path from 'path';
import { generateMasterExcelWorkbook } from '../src/domain/template-workbook';

const out = process.argv[2] ?? path.join(process.cwd(), 'resources', 'Reference_Data_Master.template.xlsx');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, generateMasterExcelWorkbook());
console.log(`Template workbook written to ${out} (${fs.statSync(out).size} bytes)`);
