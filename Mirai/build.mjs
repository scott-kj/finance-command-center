import { build } from "esbuild";
import { readFile, mkdir, writeFile, readdir } from "node:fs/promises";
import path from "node:path";
const result = await build({
  entryPoints: ["src/app.js"],
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  target: ["chrome110", "edge110"],
  minify: true,
  legalComments: "inline",
});
const css = await readFile("src/styles.css", "utf8");
const script = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
// Include dependency license notices in the distributable itself, including nested packages.
const notices = [];
async function collect(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.name.startsWith("@")) {
      await collect(full);
      continue;
    }
    const files = await readdir(full);
    for (const file of files.filter((x) =>
      /^licen[sc]e(?:[.-]|$)|^copying$/i.test(x),
    )) {
      try {
        notices.push(
          `${path.relative("node_modules", full)} / ${file}\n${await readFile(path.join(full, file), "utf8")}`,
        );
      } catch {}
    }
    if (files.includes("node_modules"))
      await collect(path.join(full, "node_modules"));
  }
}
await collect("node_modules");
const licenseNotice = notices
  .join("\n\n")
  .replace(/-->/g, "-- >")
  .replace(/<!--/g, "< !--");
const html = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"><title>CIBX Accounting · Mirai</title><style>${css}</style></head><body><a class="skip-link" href="#main">ข้ามไปเนื้อหา</a><div id="app"></div><dialog id="editor"></dialog><div id="print-report"></div><noscript>กรุณาเปิด JavaScript เพื่อใช้งาน CIBX Accounting</noscript><script>${script}</script><!-- Third-party notices\n${licenseNotice}\n--></body></html>`;
await mkdir("dist", { recursive: true });
await writeFile("dist/CIBX Accounting.html", html);
console.log(
  `Built offline single HTML: ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB`,
);
