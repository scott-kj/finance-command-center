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
// Inline the original Thai and Latin ranges so canvas, print and the app work offline.
const fonts = [];
const family = "node_modules/@fontsource/prompt";
for (const weight of [400, 500, 600, 700]) {
  const rules = await readFile(`${family}/${weight}.css`, "utf8");
  for (const subset of ["thai", "latin"]) {
    const name = `prompt-${subset}-${weight}-normal`;
    const rule = rules.split("/* " + name + " */")[1]?.split("}")[0];
    if (!rule?.includes("unicode-range:"))
      throw new Error("Missing Prompt range " + name);
    const data = await readFile(`${family}/files/${name}.woff2`);
    fonts.push(
      rule.replace(
        /src:.*;/,
        `src: url(data:font/woff2;base64,${data.toString("base64")}) format('woff2');`,
      ) + "}",
    );
  }
}
const styles = await Promise.all(
  ["styles", "breakdowns", "workspace"].map((name) =>
    readFile(`src/${name}.css`, "utf8"),
  ),
);
const css = [...styles, ...fonts].join("\n");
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
const html = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"><title>CIBX Accounting · Mirai</title><style>${css}</style></head><body><div id="app"></div><dialog id="editor"></dialog><dialog id="brief" aria-labelledby="brief-title"></dialog><div id="print-report"></div><noscript>กรุณาเปิด JavaScript เพื่อใช้งาน CIBX Accounting</noscript><script>${script}</script><!-- Third-party notices\n${licenseNotice}\n--></body></html>`;
await mkdir("dist", { recursive: true });
await writeFile("dist/CIBX Accounting.html", html);
console.log(
  `Built offline single HTML: ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB`,
);
