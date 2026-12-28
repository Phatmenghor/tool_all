#!/usr/bin/env node
/* Picks what an AI or person should look at and lays the screenshots out in grids.
 *   node scripts/report/contact-sheets.mjs <variant>
 * Picked: one tool per layout signature, plus every tool whose automated check failed. 8 tools (initial + result) a sheet.
 * Writes backups/ui-evidence/sheets/<variant>/sheet-NNN.jpg and index.tsv (sheet, position, slug, why, signature).
 * Record verdicts only for what you looked at: docs/report/visual/<worker>.csv */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

const root = new URL("../..", import.meta.url).pathname;
const variant = process.argv[2];
if (!variant) throw new Error("usage: contact-sheets.mjs <variant>");
const { chromium } = createRequire(import.meta.url)(process.env.TOOLS_PLAYWRIGHT_CORE || "playwright-core");
const file = join(root, `docs/report/results/ui-${variant}.jsonl`);
const rows = new Map(readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => [JSON.parse(l).slug, JSON.parse(l)]));
const picked = new Map();
for (const row of rows.values()) if (row.status === "FAIL") picked.set(row.slug, `failed: ${row.note.slice(0, 60)}`);
const groups = new Set();
for (const row of rows.values()) {
  if (!row.signature || groups.has(row.signature)) continue;
  groups.add(row.signature);
  if (!picked.has(row.slug)) picked.set(row.slug, "layout representative");
}
const out = join(root, "backups/ui-evidence/sheets", variant);
mkdirSync(out, { recursive: true });
const narrow = variant.startsWith("phone");
const browser = await chromium.launch({ executablePath: process.env.TOOLS_CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const index = ["sheet\tposition\tslug\twhy\tsignature"];
const list = [...picked];
for (let at = 0, sheet = 1; at < list.length; at += 8, sheet++) {
  const cells = list.slice(at, at + 8).map(([slug, why], i) => {
    const name = `sheet-${String(sheet).padStart(3, "0")}.jpg`;
    index.push([name, i + 1, slug, why, rows.get(slug).signature || ""].join("\t"));
    const img = (state) => {
      const shot = join(root, "backups/ui-evidence/previews", variant, `${slug}-${state}.jpg`);
      return existsSync(shot) ? `<img src="data:image/jpeg;base64,${readFileSync(shot).toString("base64")}">` : "<i>missing</i>";
    };
    return `<figure><figcaption>${i + 1}. ${slug}</figcaption><div>${img("initial")}${img("result")}</div></figure>`;
  });
  await page.setContent(
    `<style>body{margin:0;font:14px system-ui;background:#888;display:grid;grid-template-columns:repeat(${narrow ? 4 : 2},1fr);gap:6px;padding:6px}
     figure{margin:0;background:#fff}figcaption{padding:2px 4px}div{display:flex;gap:4px}img{width:50%;height:auto;align-self:flex-start}</style>${cells.join("")}`,
    { waitUntil: "load" },
  );
  await page.screenshot({ path: join(out, `sheet-${String(sheet).padStart(3, "0")}.jpg`), type: "jpeg", quality: 70, fullPage: true });
}
writeFileSync(join(out, "index.tsv"), `${index.join("\n")}\n`);
await browser.close();
console.log(`${variant}: ${list.length} tools (${groups.size} layouts) on ${Math.ceil(list.length / 8)} sheets in ${out}`);
