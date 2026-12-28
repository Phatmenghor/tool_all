#!/usr/bin/env node
/* What a reviewer needs to judge one tool: its sample result as shown, what each field does when empty or wrong,
   whether it runs by keyboard alone and which controls have no accessible name. It records, it does not judge.
   usage: node scripts/report/probe-acceptance.mjs <slug>...  (TOOLS_PLAYWRIGHT_CORE, TOOLS_CHROME) */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const { chromium } = createRequire(import.meta.url)(process.env.TOOLS_PLAYWRIGHT_CORE);
const out = join(root, "backups/ui-evidence/probe");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.TOOLS_CHROME || undefined, channel: process.env.TOOLS_CHROME ? undefined : "chrome" });
for (const slug of process.argv.slice(2)) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const report = { slug, at: new Date().toISOString(), errors };
  try {
    await page.goto(`http://localhost:3000/${slug}`, { waitUntil: "load", timeout: 90_000 });
    const shell = page.getByTestId("tool-workspace-shell");
    await shell.waitFor();
    await page.waitForTimeout(1500);
    const run = shell.getByTestId("workspace-run").first();
    const settle = () => page.waitForTimeout(700);
    const sample = shell.getByRole("button", { name: /^sample$/i }).first();
    if (await sample.isVisible().catch(() => false)) await sample.click();
    if (await run.isVisible().catch(() => false)) await run.click();
    await settle();
    report.sample = (await shell.innerText()).slice(0, 3000);
    const fields = shell.locator("input:not([type=hidden]):not([type=checkbox]):not([type=file]), textarea");
    report.fields = [];
    for (let i = 0; i < Math.min(await fields.count(), 8); i++) {
      const field = fields.nth(i);
      if (!(await field.isVisible()) || !(await field.isEditable())) continue;
      const before = await field.inputValue();
      const entry = { name: await field.evaluate((el) => el.getAttribute("aria-label") || el.labels?.[0]?.innerText || el.placeholder || el.name), before };
      for (const [key, value] of [["empty", ""], ["garbage", "zz!!"]]) {
        try {
          await field.fill(value);
          if (await run.isEnabled().catch(() => false)) await run.click();
          await settle();
          entry[key] = { kept: await field.inputValue(), shows: (await shell.innerText()).replace(/\s+/g, " ").match(/.{0,80}(error|invalid|enter |required|must |not a|unknown|cannot|expected).{0,120}/i)?.[0] ?? (await shell.innerText()).replace(/\s+/g, " ").slice(-300) };
        } catch (e) {
          entry[key] = { refused: e.message.split("\n")[0] };
        }
      }
      await field.fill(before).catch(() => {});
      report.fields.push(entry);
    }
    await page.reload({ waitUntil: "load", timeout: 90_000 });
    // A live tool has no Run button: then keyboard use is for the reviewer to check field by field.
    await run.waitFor({ timeout: 30_000 }).catch(() => {});
    let reached = false;
    for (let i = 0; i < 120 && !reached && (await run.count()); i++) {
      await page.keyboard.press("Tab");
      reached = await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "workspace-run");
    }
    if (reached) await page.keyboard.press("Enter");
    await settle();
    report.keyboard = { reachedRun: reached, done: await shell.getByTestId("status-done").first().isVisible().catch(() => false) };
    report.unnamed = await shell.evaluate((el) =>
      [...el.querySelectorAll("input:not([type=hidden]), textarea, select, button, [role=combobox], [role=switch]")]
        .filter((c) => c.offsetParent && !(c.getAttribute("aria-label") || c.getAttribute("aria-labelledby") || c.labels?.length || c.title || c.innerText?.trim()))
        .map((c) => c.outerHTML.slice(0, 120)),
    );
  } catch (e) {
    report.failed = e.message.split("\n")[0];
  }
  writeFileSync(join(out, `${slug}.json`), JSON.stringify(report, null, 1));
  console.log(slug, report.failed ?? `fields ${report.fields.length}, keyboard ${report.keyboard.reachedRun}/${report.keyboard.done}, unnamed ${report.unnamed.length}, errors ${errors.length}`);
  await page.close();
}
await browser.close();
