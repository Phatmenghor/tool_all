/* Runs every inventoried tool in system Chrome (one-click Sample, then Run) and records one evidence line per check.
 * A PASS here means only: the page opened, the sample ran without a tool or console error and the layout checks below
 * found nothing (sideways overflow, clipped text, unwrapped long lines, result off screen after Run, raw translation
 * keys or "undefined", untranslated pane headers in Khmer). It does not prove output accuracy, options or invalid-input
 * handling. Resumable; --layout re-checks rows recorded before the layout checks and never upgrades their status. */
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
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
    layout: { type: "boolean" },
    worker: { type: "string" }, // set by the supervisor: publish a heartbeat for the live dashboard
    shots: { type: "boolean" }, // keep a screenshot of the initial and result state of every tool, for visual review
  },
});
const variants = {
  "desktop-en-light": { locale: "en", theme: "light", viewport: { width: 1440, height: 900 } },
  "desktop-kh-dark": { locale: "kh", theme: "dark", viewport: { width: 1440, height: 900 } },
  "phone-en-dark": { locale: "en", theme: "dark", viewport: { width: 390, height: 844 } },
  "phone-kh-light": { locale: "kh", theme: "light", viewport: { width: 390, height: 844 } },
  "tablet-en-light": { locale: "en", theme: "light", viewport: { width: 820, height: 1180 } },
  "tablet-kh-dark": { locale: "kh", theme: "dark", viewport: { width: 820, height: 1180 } },
};
const settings = variants[values.variant];
if (!settings) throw new Error(`Unknown variant ${values.variant}`);

const root = fileURLToPath(new URL("../../..", import.meta.url));
const lines = (file) => (existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean).map(JSON.parse) : []);
const outDir = join(root, "docs/report/results");
const shots = join(root, "backups/ui-evidence", values.variant);
mkdirSync(outDir, { recursive: true });
mkdirSync(shots, { recursive: true });
const previews = join("backups/ui-evidence/previews", values.variant); // relative, as recorded in the result line
mkdirSync(join(root, previews), { recursive: true });
const outFile = join(outDir, `ui-${values.variant}.jsonl`);
const done = new Map(lines(outFile).map((row) => [row.slug, row]));
let slugs =
  values.tool ||
  lines(join(root, "docs/report/inventory.jsonl"))
    .filter((t) => t.public)
    .map((t) => t.slug);
if (!values.tool) {
  slugs = slugs.filter((slug) => {
    const row = done.get(slug);
    return !row || (values.retry && row.status === "FAIL") || (values.layout && !row.layout) || (values.shots && !row.shots);
  });
}
if (values.limit) slugs = slugs.slice(0, Number(values.limit));

// Live view: one heartbeat file per worker (supervisor gathers them) and the events worth keeping.
const control = join(root, "docs/report/control");
let finished = 0;
const beat = (slug, step, shot) => {
  if (!values.worker) return;
  const file = join(control, "workers", `${values.worker}.json`);
  const data = { id: values.worker, pid: process.pid, slug, step, shot, variant: values.variant, ...settings, done: finished, total: slugs.length, at: new Date().toISOString() };
  writeFileSync(`${file}.tmp`, JSON.stringify(data));
  renameSync(`${file}.tmp`, file);
};
if (values.worker) mkdirSync(join(control, "workers"), { recursive: true });

// A first segment of a message key followed by more segments, on screen, means a translation key leaked.
const namespaces = Object.keys(JSON.parse(readFileSync(join(root, "learning-mode/frontend/src/i18n/messages/en.json"), "utf8")));

/** Layout and text checks of the tool page as it is after Run. Returns a list of findings (empty = clean). */
function audit({ locale, ran, namespaces }) {
  const issues = [];
  const shell = document.querySelector('[data-testid="tool-workspace-shell"]');
  if (!shell) return issues;
  const name = (el) =>
    el.getAttribute("data-testid") || el.closest("[data-testid]")?.getAttribute("data-testid") || el.tagName.toLowerCase();
  const sample = (text) => text.replace(/\s+/g, " ").trim().slice(0, 40);
  const add = (issue) => issues.length < 8 && !issues.includes(issue) && issues.push(issue);
  const visible = (el) => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return box.width > 1 && box.height > 1 && style.visibility !== "hidden" && style.opacity !== "0" && !el.closest(".sr-only");
  };

  const sideways = document.documentElement.scrollWidth - window.innerWidth;
  if (sideways > 1) add(`page scrolls sideways by ${sideways}px`);

  if (ran) {
    const target = shell.querySelector('[data-testid="result-error"]') || shell.querySelector('[data-testid="result-pane"]');
    if (target) {
      const box = target.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + Math.min(20, box.height / 2));
      if (!hit || !target.contains(hit)) add("result is off screen after Run");
    }
  }

  // Long lines must wrap; only documents too large to wrap may scroll sideways.
  for (const el of shell.querySelectorAll('textarea, [data-testid$="code"] [tabindex="0"], [data-testid="code-view"] [tabindex="0"]')) {
    if (el.querySelector('[style*="max-content"]')) continue; // virtualised large document: one row per line by design
    const text = el.value ?? el.textContent ?? "";
    if (visible(el) && el.scrollWidth - el.clientWidth > 1 && text.length <= 100_000 && text.split("\n").length <= 500) {
      add(`long line not wrapped in ${name(el)}`);
    }
  }

  const edge = shell.getBoundingClientRect().right;
  const chrome = [];
  for (const el of shell.querySelectorAll("*")) {
    const own = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent)
      .join("")
      .trim();
    if (!own || !visible(el)) continue;
    const style = getComputedStyle(el);
    const clips = style.overflowX === "hidden" || style.overflowX === "clip";
    const truncated = style.textOverflow === "ellipsis" || style.webkitLineClamp !== "none";
    if (clips && !truncated && el.scrollWidth - el.clientWidth > 1) add(`clipped text in ${name(el)}: ${sample(own)}`);
    let contained = false;
    for (let up = el.parentElement; up && up !== shell; up = up.parentElement) {
      if (getComputedStyle(up).overflowX !== "visible") {
        contained = true;
        break;
      }
    }
    if (!contained && el.getBoundingClientRect().right - edge > 1) add(`text overflows the workspace in ${name(el)}: ${sample(own)}`);
    // What the visitor typed or the tool produced may legitimately contain these words.
    if (
      !el.closest(
        'textarea, pre, code, [data-testid="code-view"], [data-testid="code-editor"], [data-testid="tree-view"], [data-testid="table-view"], [data-testid="result-code"]',
      )
    ) {
      chrome.push([el, own]);
    }
  }

  const rawKey = new RegExp(`(^|\\s)(${namespaces.join("|")})(\\.[a-z][A-Za-z0-9_]*)+(?=$|\\s|:)`);
  for (const [el, text] of chrome) {
    if (rawKey.test(text)) add(`raw translation key: ${sample(text)}`);
    if (/\bundefined\b|\[object Object\]/.test(text)) add(`"undefined" on screen in ${name(el)}: ${sample(text)}`);
  }
  if (locale === "kh") {
    for (const el of shell.querySelectorAll('h3, [role="tab"]')) {
      const text = el.textContent.trim();
      if (visible(el) && /[a-z]{3,}/.test(text) && !/[\u1780-\u17ff]/.test(text)) add(`untranslated header: ${sample(text)}`);
    }
  }
  return issues;
}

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
  // Record copies per page: the real clipboard is shared by the concurrent tabs.
  if (navigator.clipboard) navigator.clipboard.writeText = async (text) => void (window.__copied = String(text));
}, settings);

/** Copy, download, clear and empty-run behaviour of the finished result. Each is PASS, FAIL or absent. */
async function actions(page, shell, errors) {
  const out = {};
  const attempt = async (name, fn) => {
    try {
      const verdict = await fn();
      if (verdict !== undefined) out[name] = verdict ? "PASS" : "FAIL";
    } catch {
      out[name] = "FAIL";
    }
  };
  const first = async (testId) => {
    const el = shell.getByTestId(testId).first();
    return (await el.isVisible()) && (await el.isEnabled()) ? el : null;
  };
  await attempt("copy", async () => {
    const button = await first("result-copy");
    if (!button) return undefined;
    await button.click();
    await page.waitForFunction(() => window.__copied?.length > 0, null, { timeout: 3000 });
    return true;
  });
  await attempt("download", async () => {
    const button = (await first("result-download-menu")) || (await first("download-all"));
    if (!button) return undefined;
    const download = page.waitForEvent("download", { timeout: 5000 });
    download.catch(() => {});
    await button.click();
    const item = page.getByRole("menuitem").first();
    if (await item.waitFor({ state: "visible", timeout: 800 }).then(() => true, () => false)) await item.click();
    return !(await (await download).failure());
  });
  await attempt("clear", async () => {
    const button = await first("workspace-clear");
    if (!button) return undefined;
    await button.click();
    await shell.getByTestId("status-done").waitFor({ state: "hidden", timeout: 3000 });
    return true;
  });
  await attempt("empty", async () => {
    if (out.clear !== "PASS") return undefined;
    const run = await first("workspace-run");
    const before = errors.length;
    if (run) await run.click();
    await page.waitForTimeout(150);
    return errors.length === before;
  });
  return out;
}

/** Text that is hard to read against its background (ratio under 3:1) in the current theme. */
function lowContrast() {
  const shell = document.querySelector('[data-testid="tool-workspace-shell"]');
  if (!shell) return [];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  const paint = (colors) => {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 1, 1);
    for (const c of colors) {
      g.fillStyle = c;
      g.fillRect(0, 0, 1, 1);
    }
    return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const light = (rgb) => {
    const [r, gr, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * gr + 0.0722 * b;
  };
  const found = [];
  for (const el of shell.querySelectorAll("*")) {
    if (found.length >= 5) break;
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join("");
    if (!text || !el.offsetParent || el.closest("[disabled],[aria-disabled=true],[aria-hidden=true]")) continue;
    const layers = [];
    let skip = false;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage !== "none" || Number(s.opacity) < 1) skip = true;
      layers.unshift(s.backgroundColor);
    }
    const color = getComputedStyle(el).color;
    if (skip || color === "rgba(0, 0, 0, 0)" || /\/ 0\)$/.test(color)) continue; // editors draw highlighted text under a clear field
    const bg = paint(layers);
    const fg = paint([...layers, color]);
    const [hi, lo] = [light(fg), light(bg)].sort((a, b) => b - a);
    const ratio = (hi + 0.05) / (lo + 0.05);
    if (ratio < 3) found.push(`"${text.slice(0, 24)}" ${ratio.toFixed(1)}:1`);
  }
  return found;
}

/** Buttons and fields a screen reader could not name. Basic automated check only, not a full accessibility review. */
function unnamed() {
  const shell = document.querySelector('[data-testid="tool-workspace-shell"]');
  if (!shell) return [];
  return [...shell.querySelectorAll("button, input, select, textarea, [role=button], [role=combobox], [role=switch]")]
    .filter((el) => el.offsetParent && el.type !== "hidden")
    .filter(
      (el) =>
        !(el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.getAttribute("title") ||
          el.getAttribute("placeholder") || el.labels?.length || el.textContent.trim()),
    )
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}[${el.getAttribute("data-testid") || el.type || el.getAttribute("role") || ""}]`);
}

const counts = {};
try {
  const queue = [...slugs];
  const check = async (slug) => {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
    const requests = [];
    page.on("response", (r) => r.status() >= 400 && r.status() !== 401 && requests.push(`${r.status()} ${new URL(r.url()).pathname}`));
    page.on("requestfailed", (r) => r.failure()?.errorText !== "net::ERR_ABORTED" && requests.push(`failed ${new URL(r.url()).pathname}`));
    // Requests to the reserved example domains can never succeed: they prove nothing about the tool either way.
    let placeholder = 0;
    let realFailure = 0;
    const count = (url) => (/(^|\.)example(\.(com|org|net))?$/.test(new URL(url).hostname) ? placeholder++ : realFailure++);
    page.on("requestfailed", (r) => r.failure()?.errorText !== "net::ERR_ABORTED" && count(r.url()));
    page.on("websocket", (ws) => ws.on("socketerror", () => count(ws.url().replace(/^ws/, "http"))));
    const perf = {};
    let acted = {};
    let a11y = null;
    let contrast = null;
    const started = Date.now();
    let step = "open";
    let status = "PASS";
    let note = "";
    let layout = null; // stays null when the audit was never reached
    let ran = false;
    let signature = ""; // which shared layout and controls the page is made of; tools with the same one look alike
    const taken = [];
    const snap = async (state) => {
      if (!values.shots) return;
      const file = join(previews, `${slug}-${state}.jpg`);
      // Retest of a failed tool: keep what it looked like before.
      const before = join(root, previews, `${slug}-before.jpg`);
      if (state === "result" && done.get(slug)?.status === "FAIL" && existsSync(join(root, file))) copyFileSync(join(root, file), before);
      await page
        .screenshot({ path: join(root, file), type: "jpeg", quality: 60 })
        .then(() => (taken.push(file), beat(slug, step, file)))
        .catch(() => {});
    };
    beat(slug, "opening", null);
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
      if (!hasShell && new URL(page.url()).pathname.startsWith("/free-api")) {
        note = "dedicated page, not a tool workspace: needs its own test";
        return "NOT TESTED";
      }
      if (!hasShell) {
        throw new Error("workspace did not appear within 30s");
      } else {
        await snap("initial");
        step = "sample";
        perf.loadMs = Date.now() - started;
        // The Sample button is in the server HTML before React can hear it: a click before hydration is lost and Run
        // then uses an empty form (a live request for the network testers).
        await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
        const sample = shell
          .locator('[data-testid="input-try-sample"], [data-testid="workspace-try-example"], [data-testid="examples-row"] button')
          .first();
        const hasSample = (await sample.count()) > 0;
        if (hasSample) await sample.click();
        step = "run";
        const run = shell.getByTestId("workspace-run");
        // On phones a live tool may already have switched to the result tab, which hides Run: the result check still applies.
        await page.waitForTimeout(hasSample ? 300 : 0);
        if ((await run.count()) > 0 && (await run.isVisible())) {
          // The button can vanish at any moment here (the tab switches to the result); that is not a failure.
          const gone = async (error) => {
            if (await run.isVisible()) throw error;
            return null;
          };
          // evaluateAll never waits: isDisabled() hangs when the button unmounts between the two calls.
          if ((await run.evaluateAll((buttons) => buttons.map((b) => b.disabled || b.getAttribute("aria-disabled") === "true")))[0]) {
            note = "Run stays disabled after Sample: needs a file or manual input";
            return "NOT TESTED";
          }
          perf.runAt = Date.now();
          await run.click({ timeout: 5000 }).then(() => (ran = true), gone);
        }
        step = "result";
        const pane = shell.getByTestId("result-pane");
        const mobileOutput = shell.getByTestId("mobile-tab-output");
        // Do not click a tab that is already selected: the click would scroll the page and hide an off-screen result.
        if ((await mobileOutput.isVisible()) && (await mobileOutput.getAttribute("aria-selected")) !== "true") {
          await mobileOutput.click();
        }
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
        if (perf.runAt) perf.runMs = Date.now() - perf.runAt;
        delete perf.runAt;
        // Two frames so the workspace has scrolled to its result.
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        layout = await page.evaluate(audit, { locale: settings.locale, ran, namespaces });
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
      await snap("result");
      signature = await page
        .evaluate(() => {
          const shell = document.querySelector('[data-testid="tool-workspace-shell"]');
          if (!shell) return "";
          const count = (q) => Math.min(shell.querySelectorAll(q).length, 6);
          const ids = [...shell.querySelectorAll("[data-testid]")]
            .map((e) => e.dataset.testid)
            .filter((id) => /pane|layout|editor|tree|table|preview|result-|batch|file|form|chart|diff/.test(id));
          const controls = ["input:not([type=checkbox])", "select,[role=combobox]", "textarea", "[role=switch],input[type=checkbox]", "[role=tab]", "table", "canvas,img,svg.recharts-surface"];
          return `${[...new Set(ids)].sort().join(",")}|${controls.map(count).join("")}`;
        })
        .catch(() => "");
      a11y = await page.evaluate(unnamed).catch(() => null);
      contrast = await page.evaluate(lowContrast).catch(() => null);
      step = "layout";
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) throw new Error(`page scrolls sideways by ${overflow}px`);
      if (layout?.length) throw new Error(layout.join("; "));
      if (layout !== null) acted = await actions(page, page.getByTestId("tool-workspace-shell"), errors);
      step = "console";
      if (errors.length && status === "PASS") throw new Error(errors[0]);
      return status;
    };
    try {
      status = await body();
    } catch (error) {
      status = "FAIL";
      note = `[${step}] ${String(error.message).split("\n")[0]}`.slice(0, 300);
      if (step === "console" && placeholder && !realFailure) {
        status = "NOT TESTED";
        note = "no offline sample: Run sends a request to a placeholder address (example.com)";
      }
      await snap("result");
    } finally {
      await page.close();
    }
    const previous = done.get(slug);
    if (values.layout && previous && !previous.layout && previous.status !== "PASS" && status === "PASS") {
      status = previous.status;
      note = previous.note;
    }
    counts[status] = (counts[status] || 0) + 1;
    appendFileSync(outFile, `${JSON.stringify({ slug, variant: values.variant, status, note, layout, signature, worker: values.worker, build: process.env.VERIFY_BUILD, actions: acted, a11y, contrast, requests: [...new Set(requests)].slice(0, 5), errors: errors.length, perf, ...(values.shots ? { shots: taken } : {}), at: new Date().toISOString() })}\n`);
    finished += 1;
    if (values.worker) {
      const type = previous?.status === "FAIL" && status === "PASS" ? "fixed-verified" : status.toLowerCase().replace(" ", "-");
      appendFileSync(join(control, "events.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), type, worker: values.worker, slug, variant: values.variant, note: note.slice(0, 160) })}\n`);
    }
    beat(slug, status, taken.at(-1) ?? null);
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
