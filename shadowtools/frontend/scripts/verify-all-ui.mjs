/* Runs every inventoried tool in system Chrome (one-click Sample, then Run) and records one evidence line per check.
 * A PASS here means only: the page opened, the sample ran without a tool or console error and the layout did not
 * overflow sideways. It does not prove output accuracy, options or invalid-input handling. Resumable. */
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    url: { type: "string", default: "http://localhost:3000" },
    variant: { type: "string", default: "desktop-en-light" },
    tool: { type: "string", multiple: true },
    limit: { type: "string" },
    concurrency: { type: "string", default: "4" },
    retry: { type: "boolean" },
  },
});
const variants = {
  "desktop-en-light": { locale: "en", theme: "light", viewport: { width: 1440, height: 900 } },
  "desktop-kh-dark": { locale: "kh", theme: "dark", viewport: { width: 1440, height: 900 } },
  "phone-en-dark": { locale: "en", theme: "dark", viewport: { width: 390, height: 844 } },
  "phone-kh-light": { locale: "kh", theme: "light", viewport: { width: 390, height: 844 } },
};
const settings = variants[values.variant];
if (!settings) throw new Error(`Unknown variant ${values.variant}`);

const root = fileURLToPath(new URL("../../..", import.meta.url));
const lines = (file) => (existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean).map(JSON.parse) : []);
const outDir = join(root, "docs/report/results");
const shots = join(root, "backups/ui-evidence", values.variant);
mkdirSync(outDir, { recursive: true });
mkdirSync(shots, { recursive: true });
const outFile = join(outDir, `ui-${values.variant}.jsonl`);
const done = new Map(lines(outFile).map((row) => [row.slug, row.status]));
let slugs =
  values.tool ||
  lines(join(root, "docs/report/inventory.jsonl"))
    .filter((t) => t.public)
    .map((t) => t.slug);
if (!values.tool) slugs = slugs.filter((slug) => !done.has(slug) || (values.retry && done.get(slug) === "FAIL"));
if (values.limit) slugs = slugs.slice(0, Number(values.limit));

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.TOOLS_PLAYWRIGHT_CORE || "playwright-core");
const executablePath = process.env.TOOLS_CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const base = new URL(values.url);
const profile = mkdtempSync(join(root, "backups", "ui-sweep-chrome-"));
const context = await chromium.launchPersistentContext(profile, {
  executablePath,
  headless: true,
  viewport: settings.viewport,
  colorScheme: settings.theme,
  locale: settings.locale === "kh" ? "km-KH" : "en-US",
});
await context.addCookies([{ name: "NEXT_LOCALE", value: settings.locale, url: base.origin }]);
await context.addInitScript(({ locale, theme }) => {
  if (location.protocol.startsWith("http")) {
    localStorage.setItem("shadowtools-locale", locale);
    localStorage.setItem("shadowtools-theme", theme);
  }
}, settings);

const counts = {};
try {
  const queue = [...slugs];
  const check = async (slug) => {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
    let step = "open";
    let status = "PASS";
    let note = "";
    const body = async () => {
      const response = await page.goto(new URL(`/${slug}`, base).href, { waitUntil: "domcontentloaded", timeout: 30_000 });
      if (!response?.ok()) throw new Error(`HTTP ${response?.status()}`);
      step = "render";
      await page.locator("h1").first().waitFor({ state: "visible" });
      await page.waitForFunction(
        ({ locale, theme }) =>
          document.documentElement.lang === (locale === "kh" ? "km" : "en") &&
          document.documentElement.classList.contains("dark") === (theme === "dark"),
        settings,
      );
      const shell = page.getByTestId("tool-workspace-shell");
      const hasShell = await shell
        .waitFor({ state: "visible", timeout: 30_000 })
        .then(() => true)
        .catch(() => false);
      if (!hasShell) {
        throw new Error("workspace did not appear within 30s");
      } else {
        step = "sample";
        const sample = shell
          .locator('[data-testid="input-try-sample"], [data-testid="workspace-try-example"], [data-testid="examples-row"] button')
          .first();
        const hasSample = (await sample.count()) > 0;
        if (hasSample) await sample.click();
        step = "run";
        const run = shell.getByTestId("workspace-run");
        if ((await run.count()) > 0) {
          await run.waitFor({ state: "visible" });
          if (await run.isDisabled()) {
            note = "Run stays disabled after Sample: needs a file or manual input";
            return "NOT TESTED";
          }
          await run.click();
        }
        step = "result";
        const pane = shell.getByTestId("result-pane");
        const mobileOutput = shell.getByTestId("mobile-tab-output");
        if (await mobileOutput.isVisible()) await mobileOutput.click();
        // Text, file and custom screens mark success differently; any one of these counts.
        const result = shell.locator(
          '[data-testid="status-done"], [data-testid="status-valid"], [data-testid^="result-"]:not([data-testid="result-pane"]):not([data-testid="result-empty"]), [data-testid$="-result"], [data-testid="scan-results"], [data-testid="client-batch-results"], [data-testid="batch-pdf-results"]',
        );
        const produced = await result
          .first()
          .waitFor({ state: "visible" })
          .then(() => true)
          .catch(() => false);
        if (!produced) {
          if ((await run.count()) === 0 || !hasSample) {
            note = "no result marker: custom screen or needs manual input";
            return "NOT TESTED";
          }
          throw new Error("no result after Sample and Run");
        }
        await shell.getByTestId("status-running").waitFor({ state: "hidden" });
        if ((await pane.getByTestId("result-error").count()) > 0) {
          const text = (await pane.getByTestId("result-error").first().innerText()).replace(/\s+/g, " ").slice(0, 200);
          if (!hasSample && /choose|drop|upload|paste|enter|add |ជ្រើស|បិទភ្ជាប់|បញ្ចូល/i.test(text)) {
            note = `needs a file or manual input: ${text}`;
            return "NOT TESTED";
          }
          if (/429|rate limit|too many/i.test(text)) {
            status = "BLOCKED";
            note = `rate limited: ${text}`;
          } else throw new Error(`tool error: ${text}`);
        }
        if (!hasSample) note = "no sample control; ran with defaults";
      }
      step = "layout";
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) throw new Error(`page scrolls sideways by ${overflow}px`);
      step = "console";
      if (errors.length && status === "PASS") throw new Error(errors[0]);
      return status;
    };
    try {
      status = await body();
    } catch (error) {
      status = "FAIL";
      note = `[${step}] ${String(error.message).split("\n")[0]}`.slice(0, 300);
      await page.screenshot({ path: join(shots, `${slug}.png`) }).catch(() => {});
    } finally {
      await page.close();
    }
    counts[status] = (counts[status] || 0) + 1;
    appendFileSync(outFile, `${JSON.stringify({ slug, variant: values.variant, status, note, at: new Date().toISOString() })}\n`);
    if (status !== "PASS") console.log(`${status} ${slug}: ${note}`);
  };
  const worker = async () => {
    for (let slug = queue.shift(); slug; slug = queue.shift()) await check(slug);
  };
  await Promise.all(Array.from({ length: Number(values.concurrency) }, worker));
} finally {
  await context.close();
  rmSync(profile, { recursive: true, force: true });
}
console.log(values.variant, JSON.stringify(counts));
