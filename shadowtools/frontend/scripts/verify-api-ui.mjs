/* Runs the API Tools workspace smoke matrix in system Chrome via one-click Sample with no per-tool special cases. */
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
    "node scripts/verify-api-ui.mjs [--url http://localhost:3300] [--tool slug] [--variant desktop-en-light]\n" +
      "Use API_CHROME to select system Chrome and API_PLAYWRIGHT_CORE to locate playwright-core.\n" +
      "Variants: desktop-en-light, desktop-kh-dark, phone-en-dark, phone-kh-light.",
  );
  process.exit(0);
}

const base = new URL(values.url || "http://localhost:3300");
assert.ok(["http:", "https:"].includes(base.protocol) && !base.username && !base.password, "Use an HTTP(S) site URL without credentials");
const manifest = JSON.parse(readFileSync(new URL("../../../docs/api-tools-manifest.json", import.meta.url), "utf8"));
const slugs = [
  ...new Set(values.tool || manifest.tools.filter((t) => !(t.alsoInManifests && t.alsoInManifests.length)).map(({ slug }) => slug)),
];
for (const slug of slugs)
  assert.ok(
    manifest.tools.some((item) => item.slug === slug),
    `Unknown API tool: ${slug}`,
  );

const variants = {
  "desktop-en-light": { locale: "en", theme: "light", viewport: { width: 1440, height: 900 } },
  "desktop-kh-dark": { locale: "kh", theme: "dark", viewport: { width: 1440, height: 900 } },
  "phone-en-dark": { locale: "en", theme: "dark", viewport: { width: 390, height: 844 } },
  "phone-kh-light": { locale: "kh", theme: "light", viewport: { width: 390, height: 844 } },
};
const variantIds = [...new Set(values.variant || Object.keys(variants))];
for (const id of variantIds) assert.ok(Object.hasOwn(variants, id), `Unknown browser variant: ${id}`);

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.API_PLAYWRIGHT_CORE || "playwright-core");
const executablePath =
  process.env.API_CHROME ||
  (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
assert.ok(existsSync(executablePath), `System Chrome is unavailable: ${executablePath}`);

const counts = { passed: 0, failed: 0 };
const backupsDir = fileURLToPath(new URL("../../../backups", import.meta.url));
mkdirSync(backupsDir, { recursive: true });
for (const variant of variantIds) {
  const settings = variants[variant];
  const profile = mkdtempSync(join(backupsDir, "api-chrome-"));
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
    // Sample requests target example.com hosts: answer them locally so network tools exercise their response handling without outside traffic.
    await context.route(/^https?:\/\/([a-z0-9-]+\.)*example\.(com|org|net)(\/|$)/, (route) =>
      route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"ok":true}' }),
    );
    // Same for WebSocket samples: accept the connection locally and stay quiet.
    await context.routeWebSocket(/^wss?:\/\/([a-z0-9-]+\.)*example\.(com|org|net)(\/|$)/, () => {});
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
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`console: ${message.text()}`);
      });
      let step = "open tool";
      try {
        const response = await page.goto(new URL(`/${slug}`, base).href, { waitUntil: "domcontentloaded", timeout: 30_000 });
        assert.ok(response?.ok(), `HTTP ${response?.status() ?? "response missing"}`);
        const shell = page.getByTestId("tool-workspace-shell");
        await shell.waitFor({ state: "visible" });
        await page.waitForFunction(
          ({ locale, theme }) =>
            document.documentElement.lang === (locale === "kh" ? "km" : "en") &&
            document.documentElement.classList.contains("dark") === (theme === "dark"),
          settings,
          { timeout: 12_000 },
        );
        step = "click Sample";
        const sampleButton = shell
          .locator('[data-testid="input-try-sample"], [data-testid="workspace-try-example"], [data-testid="examples-row"] button')
          .first();
        // Tools that open with default input have no empty-state sample button: they run on that input.
        const hasSample = await sampleButton.waitFor({ state: "visible", timeout: 4_000 }).then(
          () => true,
          () => false,
        );
        if (hasSample) await sampleButton.click();
        step = "run tool";
        const action = shell.getByTestId("workspace-run");
        if ((await action.count()) > 0) {
          await action.waitFor({ state: "visible" });
          await action.click();
        }
        step = "wait for result";
        const pane = shell.getByTestId("result-pane");
        const mobileOutput = shell.getByTestId("mobile-tab-output");
        if (await mobileOutput.isVisible()) await mobileOutput.click();
        const result = pane.locator(
          '[data-testid="result-download"], [data-testid="result-download-menu"], [data-testid="result-copy"], [data-testid^="client-result-download"]',
        );
        await result.or(pane.getByTestId("result-error")).first().waitFor({ state: "visible" });
        await shell.getByTestId("status-running").waitFor({ state: "hidden" });
        assert.equal(await pane.getByTestId("result-error").count(), 0, "Tool returned an error");
        assert.ok(await result.first().isVisible(), "Result actions are absent");
        assert.deepEqual(errors, [], "Browser reported errors");
        counts.passed++;
        console.log(`PASS ${variant} ${slug}`);
      } catch (error) {
        counts.failed++;
        console.error(`FAIL ${variant} ${slug} (${step}): ${error.message}`);
        if (errors.length) console.error(`  ${errors.join(" | ")}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await context?.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

console.log(`API UI checks: ${counts.passed} passed, ${counts.failed} failed`);
process.exitCode = counts.failed ? 1 : 0;
