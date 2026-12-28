#!/usr/bin/env node
/* Rebuilds the retest queue from the evidence: tools whose latest visual verdict is FAIL, tools whose latest browser
 * row in any variant is not PASS, and public tools never run in the browser. Prints the counts.
 *   node scripts/report/retest-queue.mjs            write docs/report/control/queue.txt (the supervisor picks it up)
 *   node scripts/report/retest-queue.mjs --dry-run  counts only */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const report = fileURLToPath(new URL("../../docs/report", import.meta.url));
const lines = (file) => readFileSync(file, "utf8").split("\n").filter(Boolean);
const tools = new Set(lines(join(report, "inventory.jsonl")).map(JSON.parse).filter((t) => t.public).map((t) => t.slug));

const visual = new Map(); // slug|viewport|locale|theme -> verdict, latest wins
for (const file of readdirSync(join(report, "visual")).filter((f) => f.endsWith(".csv"))) {
  for (const line of lines(join(report, "visual", file)).slice(1)) {
    const [slug, viewport, locale, theme, verdict] = line.split(",");
    visual.set(`${slug}|${viewport}|${locale}|${theme}`, verdict);
  }
}
const browser = new Map(); // slug|variant -> status, latest wins
for (const file of readdirSync(join(report, "results")).filter((f) => f.endsWith(".jsonl"))) {
  for (const line of lines(join(report, "results", file))) {
    try {
      const row = JSON.parse(line);
      browser.set(`${row.slug}|${row.variant}`, row.status);
    } catch {
      /* cut line */
    }
  }
}
const slugsOf = (map, bad) => new Set([...map].filter(([, v]) => bad(v)).map(([k]) => k.split("|")[0]).filter((s) => tools.has(s)));
const visualFail = slugsOf(visual, (v) => v === "FAIL");
const browserFail = slugsOf(browser, (v) => v !== "PASS");
const seen = slugsOf(browser, () => true);
const never = new Set([...tools].filter((s) => !seen.has(s)));
const queue = [...new Set([...visualFail, ...browserFail, ...never])];
console.log(`visual FAIL ${visualFail.size}, browser not PASS ${browserFail.size}, never run ${never.size}, queued ${queue.length} of ${tools.size}`);
if (!process.argv.includes("--dry-run")) {
  const control = join(report, "control");
  if (!existsSync(control)) mkdirSync(control, { recursive: true });
  writeFileSync(join(control, "queue.txt"), `${queue.join("\n")}\n`);
}
