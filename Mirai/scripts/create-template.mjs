import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { emptyLedger } from "../src/domain.js";
import { writeWorkbook } from "../src/workbook.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, "dist", "CIBX-Mirai-blank.xlsx");
const bytes = await writeWorkbook(emptyLedger());
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, bytes, { flag: "wx" });
console.log(`Created blank workbook: ${output}`);
