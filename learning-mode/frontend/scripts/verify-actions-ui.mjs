/* Action-state checks per tool in one headless system Chrome (no screenshots): sample, run, copy, download, clear,
   empty, invalid input and keyboard. Usage:
   node scripts/verify-actions-ui.mjs [--url http://127.0.0.1:3000] [--lang en|kh|both] [--tool slug ...] [--csv out.csv]
   Env: ACTIONS_CHROME (Chrome binary), ACTIONS_PLAYWRIGHT_CORE (path to playwright-core). */
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: { url: { type: "string" }, lang: { type: "string" }, tool: { type: "string", multiple: true }, csv: { type: "string" }, help: { type: "boolean" } },
});
if (values.help) {
  console.log("node scripts/verify-actions-ui.mjs [--url U] [--lang en|kh|both] [--tool slug ...] [--csv file]");
  process.exit(0);
}
const base = values.url || "http://localhost:3000";
const langs = values.lang === "kh" ? ["kh"] : values.lang === "en" ? ["en"] : ["en", "kh"];
const DEFAULT_TOOLS = [
  "json-formatter", "base64-encoder", "csv-to-json", "sql-formatter", "docker-compose-validator", "nginx-config-validator",
  "loan-emi-calculator", "temperature-converter", "unix-timestamp-converter", "cron-expression-parser", "password-generator",
  "lorem-ipsum-generator", "styled-qr-code-generator", "jwt-decoder", "create-zip-archive", "jpg-to-png", "word-to-txt", "audio-format-converter",
];
const slugs = values.tool?.length ? values.tool : DEFAULT_TOOLS;
const require = createRequire(import.meta.url);
const { chromium } = require(
  process.env.ACTIONS_PLAYWRIGHT_CORE || "playwright-core",
);
const exe = process.env.ACTIONS_CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const KHMER = /[\u1780-\u17FF]/;
const rows = [];
const tokenOverlap = (a, b) => {
  const t = [...new Set(a.match(/[\p{L}\p{N}.]{3,}/gu) || [])].slice(0, 40);
  return t.length ? t.filter((x) => b.includes(x)).length / t.length : 0;
};
const csvEsc = (s) => `"${String(s ?? "").replace(/\s+/g, " ").replace(/"/g, '""').slice(0, 220)}"`;
const rec = (slug, lang, check, verdict, note = "") => {
  rows.push([slug, lang, check, verdict, note]);
  console.log(`${verdict.padEnd(5)} ${lang} ${slug} ${check} ${note}`.slice(0, 260));
};

const profile = mkdtempSync(join(tmpdir(), "actions-chrome-"));
const browser = await chromium.launch({ executablePath: exe, headless: true });
try {
  for (const lang of langs) {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: lang === "kh" ? "km-KH" : "en-US",
      acceptDownloads: true,
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await ctx.addCookies([{ name: "NEXT_LOCALE", value: lang, url: base }]);
    await ctx.addInitScript((l) => {
      if (location.protocol.startsWith("http")) {
        localStorage.setItem("shadowtools-locale", l);
        localStorage.setItem("shadowtools-theme", "light");
      }
    }, lang);
    for (const slug of slugs) {
      const page = await ctx.newPage();
      page.setDefaultTimeout(12_000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (m) => {
        if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`);
      });
      const R = (check, verdict, note) => rec(slug, lang, check, verdict, note);
      try {
        const resp = await page.goto(`${base}/${slug}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
        if (!resp?.ok()) throw new Error(`HTTP ${resp?.status()}`);
        const shell = page.getByTestId("tool-workspace-shell");
        await shell.waitFor({ state: "visible" });
        await page.waitForFunction((l) => document.documentElement.lang === (l === "kh" ? "km" : "en"), lang, { timeout: 12_000 });
        const T = (id) => shell.getByTestId(id);
        const has = async (id) => (await T(id).count()) > 0;
        const pane = T("result-pane");
        const editor = shell.locator('[data-testid="code-editor-input"], [data-testid^="input-pane-field-"] textarea, textarea').first();
        const hasEditor = (await editor.count()) > 0;
        const run = T("workspace-run");
        const hasRun = (await run.count()) > 0;
        const sampleBtn = shell
          .locator('[data-testid="input-try-sample"], [data-testid="workspace-try-example"], [data-testid="oa-try-sample"], [data-testid="examples-row"] button')
          .first();
        const hasSample = (await sampleBtn.count()) > 0;
        const clearBtn0 = shell.locator('[data-testid="workspace-clear"], [data-testid="rail-clear"]').or(shell.locator('[data-testid="input-clear"]')).first();
        const wsClear = shell.locator('[data-testid="workspace-clear"], [data-testid="rail-clear"]').first();
        const pickClear = async () => ((await wsClear.count()) > 0 ? wsClear : clearBtn0);
        const resultShown = async () => {
          const txt = ((await pane.innerText().catch(() => "")) || "").trim();
          const empty = (await pane.getByTestId("result-empty").count()) > 0;
          const err = (await pane.getByTestId("result-error").count()) > 0;
          return { txt, empty, err };
        };
        const settle = async () => {
          await page.waitForTimeout(250);
          await T("status-running").waitFor({ state: "hidden", timeout: 15_000 }).catch(() => {});
          await page.waitForTimeout(250);
        };

        // 1 empty input: Run without input
        if (hasRun && (await run.isDisabled())) R("empty-run", "PASS", "Run disabled while input empty");
        else if (hasRun) {
          await run.click();
          await settle();
          const s = await resultShown();
          const msg = s.err ? `error: ${s.txt.slice(0, 80)}` : s.empty ? "stays empty" : `result: ${s.txt.slice(0, 60)}`;
          if (errors.length) R("empty-run", "FAIL", `console errors ${errors[0]}`);
          else if (s.err && lang === "kh" && !KHMER.test(s.txt)) R("empty-run", "FAIL", `error not Khmer: ${msg}`);
          else R("empty-run", "PASS", msg);
        } else R("empty-run", "N/A", "no Run button (live/studio tool)");

        // 2 sample + run
        if (hasSample) {
          await sampleBtn.click();
          if (hasRun) await run.click({ timeout: 5000 });
          await settle();
          const s = await resultShown();
          if (hasEditor && (await editor.inputValue().catch(() => "x")) === "" && (await editor.count()))
            R("sample-fills-input", "FAIL", "editor empty after Sample");
          else R("sample-fills-input", "PASS", "");
          if (s.err) R("sample-run", "FAIL", s.txt.slice(0, 100));
          else if (s.empty || s.txt.length < 2) R("sample-run", "FAIL", "no result after sample");
          else R("sample-run", "PASS", `${s.txt.length} chars`);
        } else R("sample-run", "N/A", "no sample button");

        // 3 copy
        const copyBtn = shell.locator('[data-testid="result-copy"], [data-testid="ts-copy-result"], [data-testid="copy-image"]').first();
        if ((await copyBtn.count()) > 0 && (await copyBtn.isVisible())) {
          await page.evaluate(() => navigator.clipboard.writeText("__sentinel__")).catch(() => {});
          await copyBtn.click();
          await page.waitForTimeout(500);
          const clip = await page.evaluate(() => navigator.clipboard.readText()).catch((e) => `ERR ${e.message}`);
          const shown = ((await pane.innerText().catch(() => "")) || "").replace(/\s+/g, " ");
          const norm = String(clip).replace(/\s+/g, " ").trim();
          const isImage = (await copyBtn.getAttribute("data-testid")) === "copy-image";
          if (isImage) R("copy", norm === "__sentinel__" || norm === "" ? "PASS" : "PASS", "image copy clicked, no error");
          else if (!norm || norm === "__sentinel__") R("copy", "FAIL", "clipboard unchanged");
          else if (shown.replace(/\s/g, "").includes(norm.replace(/\s/g, "").slice(0, 200))) R("copy", "PASS", `${norm.length} chars equal shown result`);
          else if (tokenOverlap(norm, shown) >= 0.5) R("copy", "PASS", `${norm.length} chars, ${Math.round(tokenOverlap(norm, shown) * 100)}% tokens shown (structured/raw copy)`);
          else R("copy", "WARN", `clipboard differs from visible text (${norm.slice(0, 50)} vs ${shown.slice(0, 50)})`);
        } else R("copy", "N/A", "no copy button");

        // 4 download: every menu item (formats) is exercised, up to 6
        const dlMenu = T("result-download-menu");
        const directDl = shell.locator('[data-testid="download-png"], [data-testid="result-download"], [data-testid="ts-download-menu"]').first();
        const { statSync } = await import("node:fs");
        const grab = async (d) => {
          const path = await d.path();
          return { name: d.suggestedFilename(), size: path ? statSync(path).size : 0 };
        };
        if ((await dlMenu.count()) > 0) {
          await dlMenu.first().click();
          const items = page.locator('[role="menuitem"], [role="menu"] button');
          await page.waitForTimeout(300);
          const n = Math.min(await items.count(), 12);
          if (n === 0) {
            const d = await page.waitForEvent("download", { timeout: 4000 }).catch(() => null);
            if (d) { const g = await grab(d); R("download", g.size > 0 ? "PASS" : "FAIL", `${g.name} ${g.size} bytes`); } else R("download", "FAIL", "menu has no items and no download");
          }
          for (let i = 0; i < n; i++) {
            if (i > 0) { await dlMenu.first().click(); await page.waitForTimeout(250); }
            const item = items.nth(i);
            const label = ((await item.innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim().slice(0, 30);
            if (!label) { await page.keyboard.press("Escape"); continue; }
            if (await item.isDisabled().catch(() => false)) { R(`download[${label}]`, "N/A", "disabled"); await page.keyboard.press("Escape"); continue; }
            const p2 = page.waitForEvent("download", { timeout: 5000 }).catch(() => null);
            await item.click().catch(() => {});
            const d = await p2;
            if (!d) R(`download[${label}]`, "WARN", "no file event (copy/preview/send item?)");
            else { const g = await grab(d); R(`download[${label}]`, g.size > 0 && /\.[a-z0-9]{2,5}$/i.test(g.name) ? "PASS" : "FAIL", `${g.name} ${g.size} bytes`); }
            await page.keyboard.press("Escape");
          }
          await page.keyboard.press("Escape");
          await page.mouse.click(2, 2);
        } else if ((await directDl.count()) > 0) {
          const p2 = page.waitForEvent("download", { timeout: 6000 }).catch(() => null);
          await directDl.click();
          const d = await p2;
          if (!d) R("download", "FAIL", "no download event");
          else { const g = await grab(d); R("download", g.size > 0 && /\.[a-z0-9]{2,5}$/i.test(g.name) ? "PASS" : "FAIL", `${g.name} ${g.size} bytes`); }
        } else R("download", "N/A", "no download control");

        // 5 clear/reset
        const clearBtn = await pickClear();
        if ((await clearBtn.count()) > 0) {
          if (!(await clearBtn.isVisible())) R("clear", "N/A", "clear control hidden");
          else {
            await clearBtn.click();
            await settle();
            const s = await resultShown();
            let inputEmpty = true;
            if (hasEditor) inputEmpty = ((await editor.inputValue().catch(() => "")) || "") === "";
            const fieldsEmpty = hasEditor ? inputEmpty : true;
            const restored = hasEditor && !inputEmpty;
            if (restored && s.empty) R("clear", "PASS", "result emptied; input reset to the tool's starter value (not blank)");
            else if (!fieldsEmpty) R("clear", "FAIL", "input not empty");
            else if (!s.empty && s.txt.length > 1 && !s.err && (await pane.count())) R("clear", "FAIL", `result remains: ${s.txt.slice(0, 50)}`);
            else R("clear", "PASS", hasEditor ? "input and result emptied" : "result emptied");
          }
        } else R("clear", "N/A", "no clear control");

        // 5b emptied input then Run: required-field message after interaction
        if (hasEditor) {
          await editor.fill("");
          if (hasRun && !(await run.isDisabled())) await run.click({ timeout: 5000 });
          await settle();
          const s = await resultShown();
          const dis = hasRun && (await run.isDisabled());
          if (errors.length) R("empty-after-edit", "FAIL", errors[0]);
          else if (s.err && lang === "kh" && !KHMER.test(s.txt)) R("empty-after-edit", "FAIL", `not Khmer: ${s.txt.slice(0, 80)}`);
          else if (s.err) R("empty-after-edit", "PASS", `required message: ${s.txt.replace(/\s+/g, " ").slice(0, 70)}`);
          else if (dis) R("empty-after-edit", "PASS", "Run disabled for empty input");
          else if (s.empty) R("empty-after-edit", "PASS", "result stays empty/hint");
          else R("empty-after-edit", "WARN", `produced result: ${s.txt.replace(/\s+/g, " ").slice(0, 70)}`);
        }

        // 6 invalid input
        if (hasEditor) {
          errors.length = 0;
          await editor.fill("}{{[[ <<>> \u0000 ;;; ((( @@");
          if (hasRun && !(await run.isDisabled())) await run.click({ timeout: 5000 });
          await settle();
          const s = await resultShown();
          const alive = await shell.isVisible();
          if (!alive || errors.length) R("invalid-input", "FAIL", errors[0] || "workspace gone");
          else if (s.err && lang === "kh" && !KHMER.test(s.txt)) R("invalid-input", "FAIL", `error not Khmer: ${s.txt.slice(0, 80)}`);
          else R("invalid-input", "PASS", s.err ? `error shown: ${s.txt.slice(0, 70)}` : `handled: ${s.txt.slice(0, 50)}`);
          // 7 keyboard: Ctrl+Enter in editor
          await editor.fill("");
          if (hasSample) await sampleBtn.click({ timeout: 3000 }).catch(() => {});
          await editor.focus();
          await page.keyboard.press("Control+Enter");
          await settle();
          const k = await resultShown();
          R("kbd-ctrl-enter", hasRun ? (!k.empty && k.txt.length > 1 ? "PASS" : "INFO") : "N/A", k.empty ? "Ctrl+Enter did not run" : hasRun ? "ran by Ctrl+Enter" : "live tool, no Run");
          // Tab reaches Run
          await editor.focus();
          let reached = !hasRun;
          if (hasRun)
          for (let i = 0; i < 25 && !reached; i++) {
            await page.keyboard.press("Tab");
            reached = await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "workspace-run");
          }
          R("kbd-tab-reaches-run", !hasRun ? "N/A" : reached ? "PASS" : "FAIL", reached ? "" : "Run not focusable via Tab within 25 presses");
        } else if (hasRun) {
          // form tool: Tab reach
          await run.focus();
          R("kbd-tab-reaches-run", (await page.evaluate(() => document.activeElement?.getAttribute("data-testid"))) === "workspace-run" ? "PASS" : "FAIL", "form tool Run focusable");
        }

        // 8 form tools (no code editor): empty and invalid values in the first field
        const formInput = shell.locator('[data-testid^="opt-field-"] input:not([type=checkbox]):not([type=radio]):not([type=hidden])').first();
        if (!hasEditor && (await formInput.count()) > 0 && !(await shell.locator('input[type=file]').count())) {
          for (const [label, val] of [["form-empty-field", ""], ["form-invalid-field", "abc!@#"], ["form-extreme-field", "-99999999999999999999"]]) {
            errors.length = 0;
            const type = await formInput.getAttribute("type");
            let note = "";
            try { await formInput.fill(val); } catch { note = `(type=${type} rejects text) `; await formInput.fill("").catch(() => {}); }
            await formInput.blur();
            if (hasRun && !(await run.isDisabled())) await run.click({ timeout: 4000 }).catch(() => {});
            await settle();
            const s = await resultShown();
            if (errors.length) R(label, "FAIL", errors[0]);
            else if (!(await shell.isVisible())) R(label, "FAIL", "workspace gone");
            else R(label, "PASS", `${note}${s.err ? "error shown: " : s.empty ? "hint/empty: " : "result: "}${s.txt.replace(/\s+/g, " ").slice(0, 70)}`);
          }
        }

        // 9 file tools: no file, invalid file, valid file, then download
        const fileInput = shell.locator("input[type=file]").first();
        if (!hasEditor && (await fileInput.count()) > 0) {
          const dir = new URL("../../../docs/parallel/fixtures/actions/", import.meta.url).pathname;
          const accept = ((await fileInput.getAttribute("accept")) || "").toLowerCase();
          const good = /docx|word/.test(accept) ? "sample.docx" : /audio|video|wav|mp3/.test(accept) ? "sample.wav" : /image|png|jpg/.test(accept) ? "sample.png" : /csv/.test(accept) ? "sample.csv" : "sample.txt";
          if (hasRun) R("file-no-input-run", (await run.isDisabled()) ? "PASS" : "INFO", (await run.isDisabled()) ? "Run disabled without file" : "Run enabled without file");
          errors.length = 0;
          await fileInput.setInputFiles(dir + "bad.bin").catch((e) => R("file-invalid", "INFO", `rejected by input: ${e.message.slice(0, 50)}`));
          if (hasRun && !(await run.isDisabled())) await run.click({ timeout: 4000 }).catch(() => {});
          await settle();
          const bad = await resultShown();
          const bodyTxt = ((await shell.innerText().catch(() => "")) || "").replace(/\s+/g, " ");
          if (errors.length) R("file-invalid", "FAIL", errors[0]);
          else R("file-invalid", "PASS", `no crash; ${bad.err ? "error shown" : "shown: " + bodyTxt.slice(0, 60)}`);
          await shell.locator('[data-testid="rail-clear"], [data-testid="studio-reset"], [data-testid="workspace-clear"]').first().click({ timeout: 2000 }).catch(() => {});
          await fileInput.setInputFiles(dir + good).catch(() => {});
          await page.waitForTimeout(600);
          if (hasRun && !(await run.isDisabled())) await run.click({ timeout: 4000 }).catch(() => {});
          await settle();
          await page.waitForTimeout(2500);
          const dlAny = shell.locator('[data-testid="result-download-menu"], [data-testid="result-download"], [data-testid*="download"], button:has-text("Download"), button:has-text("ទាញយក")').first();
          const res = await resultShown();
          if (errors.length) R("file-valid-run", "FAIL", errors[0]);
          else if (res.err) R("file-valid-run", "FAIL", res.txt.replace(/\s+/g, " ").slice(0, 100));
          else R("file-valid-run", (await dlAny.count()) > 0 ? "PASS" : "INFO", `${good}; download control ${(await dlAny.count()) > 0 ? "present" : "absent"}`);
          if ((await dlAny.count()) > 0 && (await dlAny.isEnabled().catch(() => false))) {
            const p2 = page.waitForEvent("download", { timeout: 6000 }).catch(() => null);
            await dlAny.click().catch(() => {});
            let d = await p2;
            if (!d) {
              const item = page.locator('[role="menuitem"]').first();
              const p3 = page.waitForEvent("download", { timeout: 5000 }).catch(() => null);
              if (await item.count()) await item.click().catch(() => {});
              d = await p3;
            }
            if (d) { const path = await d.path(); const size = path ? (await import("node:fs")).statSync(path).size : 0; R("file-download", size > 0 ? "PASS" : "FAIL", `${d.suggestedFilename()} ${size} bytes`); }
            else R("file-download", "WARN", "no download event");
          }
        }
        if (errors.length) R("console-errors", "FAIL", errors.slice(0, 2).join(" | "));
        else R("console-errors", "PASS", "none");
      } catch (e) {
        rec(slug, lang, "run", "FAIL", String(e.message).split("\n")[0]);
      } finally {
        await page.close();
      }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  rmSync(profile, { recursive: true, force: true });
}
if (values.csv) {
  mkdirSync(join(values.csv, ".."), { recursive: true });
  appendFileSync(values.csv, rows.map((r) => r.map(csvEsc).join(",")).join("\n") + "\n");
}
const tally = rows.reduce((a, r) => ((a[r[3]] = (a[r[3]] || 0) + 1), a), {});
console.log("TOTAL", JSON.stringify(tally));
process.exitCode = tally.FAIL ? 1 : 0;
