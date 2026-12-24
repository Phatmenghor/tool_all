/* Runs the Color Tools workspace smoke matrix in system Chrome via one-click Sample with no per-tool special cases.
 * Designed for the coordinator to run against a running Next.js server; do not run inside memory-constrained sandboxes. */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    tool: { type: "string", multiple: true },
    variant: { type: "string", multiple: true },
    url: { type: "string" },
    help: { type: "boolean" },
  },
});
if (values.help) {
  console.log(
    "node scripts/verify-color-ui.mjs [--url http://localhost:3300] [--tool slug] [--variant desktop-en-light]\n" +
      "Use COLOR_CHROME to select system Chrome and COLOR_PLAYWRIGHT_CORE to locate playwright-core.\n" +
      "Variants: desktop-en-light, desktop-kh-dark, phone-en-dark, phone-kh-light.",
  );
  process.exit(0);
}

const base = new URL(values.url || "http://localhost:3300");
assert.ok(["http:", "https:"].includes(base.protocol) && !base.username && !base.password, "Use an HTTP(S) site URL without credentials");
const manifest = JSON.parse(readFileSync(new URL("../../../docs/color-tools-manifest.json", import.meta.url), "utf8"));
const allSlugs = [
  ...manifest.tools.map((t) => t.slug),
  ...(manifest.legacyMoved ?? []).map((t) => t.slug),
];
const allSet = new Set(allSlugs);
const slugs = [...new Set(values.tool || allSlugs)];
for (const slug of slugs) assert.ok(allSet.has(slug), `Unknown Color tool: ${slug}`);

const variants = {
  "desktop-en-light": { locale: "en", theme: "light", viewport: { width: 1440, height: 900 } },
  "desktop-kh-dark": { locale: "kh", theme: "dark", viewport: { width: 1440, height: 900 } },
  "phone-en-dark": { locale: "en", theme: "dark", viewport: { width: 390, height: 844 } },
  "phone-kh-light": { locale: "kh", theme: "light", viewport: { width: 390, height: 844 } },
};
const variantIds = [...new Set(values.variant || Object.keys(variants))];
for (const id of variantIds) assert.ok(Object.hasOwn(variants, id), `Unknown browser variant: ${id}`);

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.COLOR_PLAYWRIGHT_CORE || "playwright-core");
const executablePath =
  process.env.COLOR_CHROME ||
  (process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : process.platform === "win32"
      ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
      : "/usr/bin/google-chrome");
assert.ok(existsSync(executablePath), `System Chrome is unavailable: ${executablePath}`);

const counts = { passed: 0, failed: 0 };
const backupsDir = fileURLToPath(new URL("../../../backups", import.meta.url));
mkdirSync(backupsDir, { recursive: true });

for (const variant of variantIds) {
  const settings = variants[variant];
  const profile = mkdtempSync(join(backupsDir, "color-chrome-"));
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, {
      executablePath,
      headless: true,
      viewport: settings.viewport,
      downloadsPath: join(profile, "downloads"),
      colorScheme: settings.theme,
      locale: settings.locale === "kh" ? "km-KH" : "en-US",
    });
    await context.addCookies([{ name: "NEXT_LOCALE", value: settings.locale, url: base.origin }]);
    await context.addInitScript(({ locale, theme }) => {
      if (location.protocol === "http:" || location.protocol === "https:") {
        localStorage.setItem("shadowtools-locale", locale);
        localStorage.setItem("shadowtools-theme", theme);
      }
    }, settings);

    for (const slug of slugs) {
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      const errors = [];
      page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
      });
      try {
        await page.goto(new URL(`/${slug}`, base).href, { waitUntil: "networkidle" });
        const sampleBtn = page.getByRole("button", { name: /sample|គំរូ/i }).first();
        if (await sampleBtn.isVisible().catch(() => false)) {
          await sampleBtn.click();
        }
        const runBtn = page.getByRole("button", { name: /run|convert|generate|check|analyze|calculate|ដំណើរការ/i }).first();
        if (await runBtn.isVisible().catch(() => false)) {
          await runBtn.click();
        }
        await page.waitForSelector('[data-testid="color-report"], [data-testid="result-output"], pre', { timeout: 10_000 });
        assert.equal(errors.length, 0, errors.join("; "));
        counts.passed++;
      } catch (err) {
        counts.failed++;
        console.error(`[FAIL] ${variant} ${slug}: ${err.message}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    if (context) await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

console.log(`Color UI verification complete: passed=${counts.passed} failed=${counts.failed}`);
process.exit(counts.failed > 0 ? 1 : 0);
