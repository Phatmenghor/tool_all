/* Runs the Encoding workspace smoke matrix in system Chrome via one-click Sample with no per-tool special cases. */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { deflateSync, gzipSync } from "node:zlib";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

/** A small valid file for tools that take an upload and offer no sample button. */
function uploadFor(slug) {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const wav = Buffer.concat([
    Buffer.from("RIFF"),
    Buffer.from([40, 0, 0, 0]),
    Buffer.from("WAVEfmt "),
    Buffer.from([16, 0, 0, 0, 1, 0, 1, 0, 64, 31, 0, 0, 64, 31, 0, 0, 1, 0, 8, 0]),
    Buffer.from("data"),
    Buffer.from([4, 0, 0, 0, 128, 128, 128, 128]),
  ]);
  const mp4 = Buffer.concat([
    Buffer.from([0, 0, 0, 24]),
    Buffer.from("ftypisom"),
    Buffer.from([0, 0, 2, 0]),
    Buffer.from("isomiso2"),
    Buffer.from([0, 0, 0, 8]),
    Buffer.from("free"),
  ]);
  const text = Buffer.from("Hello Learning Mode upload test\n");
  if (slug.startsWith("image-")) return { name: "pixel.png", mimeType: "image/png", buffer: png };
  if (slug.startsWith("pdf-"))
    return { name: "doc.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n") };
  if (slug.startsWith("svg-"))
    return {
      name: "shape.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="red"/></svg>'),
    };
  if (slug.startsWith("audio-")) return { name: "tone.wav", mimeType: "audio/wav", buffer: wav };
  if (slug.startsWith("video-")) return { name: "clip.mp4", mimeType: "video/mp4", buffer: mp4 };
  if (slug.startsWith("font-"))
    return {
      name: "face.ttf",
      mimeType: "font/ttf",
      buffer: Buffer.concat([Buffer.from([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), Buffer.alloc(64)]),
    };
  if (slug.startsWith("gzip-")) return { name: "data.gz", mimeType: "application/gzip", buffer: gzipSync(text) };
  if (slug.startsWith("zlib-")) return { name: "data.zlib", mimeType: "application/octet-stream", buffer: deflateSync(text) };
  return { name: "upload.txt", mimeType: "text/plain", buffer: text };
}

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
    "node scripts/verify-encoding-ui.mjs [--url http://localhost:3300] [--tool slug] [--variant desktop-en-light]\n" +
      "Use ENCODING_CHROME to select system Chrome and ENCODING_PLAYWRIGHT_CORE to locate playwright-core.\n" +
      "Variants: desktop-en-light, desktop-kh-dark, phone-en-dark, phone-kh-light.",
  );
  process.exit(0);
}

const base = new URL(values.url || "http://localhost:3300");
assert.ok(["http:", "https:"].includes(base.protocol) && !base.username && !base.password, "Use an HTTP(S) site URL without credentials");
const manifest = JSON.parse(readFileSync(new URL("../../../docs/encoding-tools-manifest.json", import.meta.url), "utf8"));
const slugs = [...new Set(values.tool || manifest.tools.filter((t) => t.reuse !== "jwt-tools").map(({ slug }) => slug))];
for (const slug of slugs)
  assert.ok(
    manifest.tools.some((item) => item.slug === slug),
    `Unknown Encoding tool: ${slug}`,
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
const { chromium } = require(process.env.ENCODING_PLAYWRIGHT_CORE || "playwright-core");
const executablePath =
  process.env.ENCODING_CHROME ||
  (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
assert.ok(existsSync(executablePath), `System Chrome is unavailable: ${executablePath}`);

const counts = { passed: 0, failed: 0 };
const backupsDir = fileURLToPath(new URL("../../../backups", import.meta.url));
mkdirSync(backupsDir, { recursive: true });
for (const variant of variantIds) {
  const settings = variants[variant];
  const profile = mkdtempSync(join(backupsDir, "encoding-chrome-"));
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
        else if ((await shell.locator("input[type=file]").count()) > 0)
          await shell.locator("input[type=file]").first().setInputFiles(uploadFor(slug));
        step = "run tool";
        const action = shell.getByTestId("workspace-run");
        // Live tools (none expected here) have no Run button: they run as the sample is typed.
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
        const message = String(error.message).split("\n")[0];
        console.error(`FAIL ${variant} ${slug} [${step}]: ${message}${errors.length ? ` (${errors.join("; ")})` : ""}`);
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
