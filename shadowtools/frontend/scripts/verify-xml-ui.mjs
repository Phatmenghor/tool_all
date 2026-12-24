/* Runs the XML workspace smoke matrix in system Chrome against a running site. */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import fixtures from "../src/tools/docs/xml/samples.ts";
import sample from "../src/tools/client/xml/__tests__/sample-input.ts";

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
    "node --import tsx scripts/verify-xml-ui.mjs [--url http://localhost:3300] [--tool slug] [--variant desktop-en-light]\n" +
      "Use XML_CHROME to select system Chrome and XML_PLAYWRIGHT_CORE to locate playwright-core.\n" +
      "Variants: desktop-en-light, desktop-kh-dark, phone-en-dark, phone-kh-light.",
  );
  process.exit(0);
}

const base = new URL(values.url || "http://localhost:3300");
assert.ok(["http:", "https:"].includes(base.protocol) && !base.username && !base.password, "Use an HTTP(S) site URL without credentials");
const manifest = JSON.parse(readFileSync(new URL("../../../docs/xml-tools-manifest.json", import.meta.url), "utf8"));
const { xmlSamples } = fixtures;
const slugs = [...new Set(values.tool || manifest.tools.map(({ slug }) => slug))];
for (const slug of slugs) assert.ok(manifest.tools.some((item) => item.slug === slug) && xmlSamples[slug], `Missing XML fixture: ${slug}`);

const variants = {
  "desktop-en-light": { locale: "en", theme: "light", viewport: { width: 1440, height: 900 } },
  "desktop-kh-dark": { locale: "kh", theme: "dark", viewport: { width: 1440, height: 900 } },
  "phone-en-dark": { locale: "en", theme: "dark", viewport: { width: 390, height: 844 } },
  "phone-kh-light": { locale: "kh", theme: "light", viewport: { width: 390, height: 844 } },
};
const variantIds = [...new Set(values.variant || Object.keys(variants))];
for (const id of variantIds) assert.ok(Object.hasOwn(variants, id), `Unknown browser variant: ${id}`);

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.XML_PLAYWRIGHT_CORE || "playwright-core");
const executablePath =
  process.env.XML_CHROME ||
  (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
assert.ok(existsSync(executablePath), `System Chrome is unavailable: ${executablePath}`);

async function fillField(shell, page, name, value) {
  const editor = shell.locator(`[id="ws-input-field-${name}"]`);
  if (await editor.count()) {
    await editor.fill(String(value));
    return;
  }
  const id = `opt-field-${name}`;
  let field = shell.getByTestId(id);
  const options = page.getByTestId("options-button").filter({ visible: true });
  if (!(await field.isVisible())) {
    if ((await options.count()) && (await options.first().getAttribute("aria-expanded")) !== "true") await options.first().click();
    await page.getByTestId("options-body").filter({ visible: true }).waitFor();
    field = page.getByTestId(id).filter({ visible: true });
    if (!(await field.count())) {
      const more = page.getByTestId("more-options").locator("summary").filter({ visible: true });
      if (await more.count()) await more.click();
    }
  }
  await field.waitFor({ state: "visible" });
  if (typeof value === "boolean") {
    await field.getByRole("checkbox").setChecked(value);
  } else if (await field.locator("select").count()) {
    await field.locator("select").selectOption(String(value));
  } else if (await field.getByRole("combobox").count()) {
    await field.getByRole("combobox").click();
    await page.locator(`[role="option"][data-value="${String(value)}"]`).click();
  } else {
    const control = field.locator("input, textarea");
    const inputType = await control.getAttribute("type");
    await control.fill(inputType === "password" ? String(value).replace(/[\r\n]/g, "") : String(value));
  }
  const done = page.getByTestId("options-done").filter({ visible: true });
  if (await done.count()) await done.first().click();
  else if (await page.getByTestId("options-popover").isVisible()) await page.keyboard.press("Escape");
}

async function fillSample(shell, page, slug, data) {
  const reused = slug === "xml-to-json" || slug === "json-to-xml";
  if (reused) {
    await shell.locator('[id="ws-input-field-input"], [id="ws-input-text"]').first().fill(data.text);
  } else if (slug.endsWith("-reference")) {
    await fillField(shell, page, "search", data.options.search);
  } else if (data.files?.length) {
    const input = shell.locator('input[type="file"]').first();
    await input.setInputFiles(
      await Promise.all(
        data.files.map(async (file) => ({ name: file.name, mimeType: file.type, buffer: Buffer.from(await file.arrayBuffer()) })),
      ),
    );
  } else {
    await fillField(shell, page, "source", data.options.source);
  }
  for (const [name, value] of Object.entries(data.options)) {
    if (!["input", "source", "search"].includes(name)) await fillField(shell, page, name, value);
  }
}

const counts = { passed: 0, failed: 0 };
const parent = fileURLToPath(new URL("../../../backups/xml-chrome-", import.meta.url));
for (const variant of variantIds) {
  const settings = variants[variant];
  const profile = mkdtempSync(parent);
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
      page.setDefaultTimeout(12_000);
      const errors = [];
      page.on("pageerror", () => errors.push("uncaught page error"));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push("console error");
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
        step = "populate the sample";
        await fillSample(shell, page, slug, await sample.sampleInput(slug, xmlSamples[slug]));
        step = "execute the tool";
        const action = shell.getByTestId("workspace-run");
        if (await action.count()) await action.click();
        else assert.ok(slug === "xml-to-json" || slug === "json-to-xml", "Run action is absent");
        step = "wait for a result";
        const pane = shell.getByTestId("result-pane");
        const mobileOutput = shell.getByTestId("mobile-tab-output");
        if (await mobileOutput.isVisible()) await mobileOutput.click();
        const result = pane.locator('[data-testid="result-download"], [data-testid="result-download-menu"]');
        await result.or(pane.getByTestId("result-error")).first().waitFor({ state: "visible" });
        await shell.getByTestId("status-running").waitFor({ state: "hidden" });
        assert.equal(await pane.getByTestId("result-error").count(), 0, "Tool returned an error");
        assert.ok(await result.first().isVisible(), "Result actions are absent");
        assert.deepEqual(errors, [], "Browser reported errors");
        counts.passed++;
        console.log(`PASS ${variant} ${slug}`);
      } catch (error) {
        counts.failed++;
        // Playwright's fill call log may contain the ephemeral signing fixture.
        const message = step === "populate the sample" ? error.name : String(error.message).split("\n")[0];
        console.error(`FAIL ${variant} ${slug} [${step}]: ${message}${errors.length ? ` (${errors.join(", ")})` : ""}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await context?.close();
    rmSync(profile, { recursive: true, force: true });
  }
}
console.log(`Browser checks: ${counts.passed} passed, ${counts.failed} failed`);
process.exitCode = Number(counts.failed > 0);
