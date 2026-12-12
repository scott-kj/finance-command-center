import { readdir, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
for (const folder of ["src", "tests"])
  for (const file of await readdir(folder)) {
    if (file.endsWith(".js"))
      execFileSync(process.execPath, ["--check", `${folder}/${file}`], {
        stdio: "pipe",
      });
  }
for (const name of await readdir("src")) {
  const text = await readFile(`src/${name}`, "utf8");
  assert(
    !/\b(fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/.test(text),
    `Unexpected network API in ${name}`,
  );
  assert(!/@import\s+url/.test(text), `External font/style import in ${name}`);
}
console.log("Syntax and offline source checks passed");
