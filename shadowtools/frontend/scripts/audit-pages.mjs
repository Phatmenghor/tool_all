/* Page-level UI audit: every page at many widths, both languages and themes. Reports horizontal overflow, low text
 * contrast, small touch targets and console errors, and keeps screenshots for before/after comparison.
 *   TOOLS_PLAYWRIGHT_CORE=<path> node scripts/audit-pages.mjs <label> [--widths=375,1280] [--themes=light,dark]
 * Admin pages are included when AUDIT_EMAIL and AUDIT_PASSWORD (local dev account) are set. */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.TOOLS_PLAYWRIGHT_CORE || "playwright-core");
const [label = "run", ...rest] = process.argv.slice(2);
const flag = (name, fallback) => rest.find((a) => a.startsWith(`--${name}=`))?.split("=")[1].split(",") ?? fallback;
const widths = flag("widths", ["320", "375", "390", "430", "640", "768", "1024", "1280", "1440", "1920"]).map(Number);
const themes = flag("themes", ["light", "dark"]);
const locales = flag("locales", ["en", "kh"]);
const base = process.env.AUDIT_URL || "http://localhost:3000";
const out = join(fileURLToPath(new URL("../../..", import.meta.url)), "backups/ui-audit", label);
mkdirSync(out, { recursive: true });

const PUBLIC = ["/", "/tools", "/categories", "/categories/developer-tools", "/sql-formatter", "/random-hex-color-generator", "/login", "/register", "/forgot-password", "/privacy", "/favorites"];
const ADMIN = ["/admin", "/admin/users", "/admin/roles", "/admin/categories", "/admin/tools", "/admin/feedback", "/admin/tool-usage", "/admin/settings", "/admin/verification", "/admin/profile"];

function inspect() {
  const doc = document.documentElement;
  const visible = (el) => {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0 && r.width > 1 && r.height > 1;
  };
  const describe = (el) => `${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).slice(0, 70)} "${(el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 30)}"`;
  const overflow = doc.scrollWidth - doc.clientWidth;
  const wide = overflow > 1 ? [...document.querySelectorAll("body *")].filter((el) => visible(el) && el.getBoundingClientRect().right > doc.clientWidth + 1 && el.parentElement.getBoundingClientRect().right <= doc.clientWidth + 1).slice(0, 4).map(describe) : [];
  const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const behind = (el) => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c.length && (c[3] ?? 1) > 0) layers.push(c);
      if (c.length && (c[3] ?? 1) === 1) break;
    }
    return layers.reverse().reduce((under, c) => under.map((u, i) => c[i] * (c[3] ?? 1) + u * (1 - (c[3] ?? 1))), [255, 255, 255]);
  };
  const contrast = [];
  for (const el of document.querySelectorAll("body *")) {
    if (contrast.length >= 8) break;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1) || !visible(el)) continue;
    if (el.closest("[disabled],[aria-disabled=true],[aria-hidden=true],.sr-only,.cm-editor")) continue;
    const s = getComputedStyle(el), bg = behind(el), fg = parse(s.color);
    const a = fg[3] ?? 1;
    const mixed = bg.map((b, i) => fg[i] * a + b * (1 - a));
    const [hi, lo] = [lum(mixed), lum(bg)].sort((x, y) => y - x);
    const ratio = (hi + 0.05) / (lo + 0.05);
    const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) contrast.push(`${ratio.toFixed(2)} ${describe(el)}`);
  }
  const small = doc.clientWidth <= 430 ? [...document.querySelectorAll("button,input:not([type=hidden]),select,[role=tab],[role=switch]")].filter((el) => {
    const r = el.getBoundingClientRect();
    return visible(el) && (r.height < 32 || r.width < 32) && !el.closest(".sr-only");
  }).slice(0, 6).map(describe) : [];
  return { overflow: overflow > 1 ? overflow : 0, wide, contrast, small };
}

const browser = await chromium.launch({ executablePath: process.env.TOOLS_CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const findings = [];
let visited = 0;
for (const theme of themes)
  for (const locale of locales) {
    const context = await browser.newContext({ colorScheme: theme, reducedMotion: "reduce", hasTouch: flag("touch", ["no"])[0] === "yes" });
    await context.addCookies([{ name: "NEXT_LOCALE", value: locale, url: base }]);
    await context.addInitScript(([l, t]) => {
      localStorage.setItem("shadowtools-locale", l);
      localStorage.setItem("shadowtools-theme", t);
    }, [locale, theme]);
    const page = await context.newPage();
    let errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 120)));
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
    let paths = PUBLIC;
    if (process.env.AUDIT_EMAIL && process.env.AUDIT_PASSWORD) {
      await page.goto(`${base}/login`, { waitUntil: "networkidle" });
      await page.locator("input[type=email]").fill(process.env.AUDIT_EMAIL);
      await page.locator("input[type=password]").fill(process.env.AUDIT_PASSWORD);
      await page.locator("button[type=submit]").click();
      if (await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }).then(() => true, () => false)) paths = [...PUBLIC, ...ADMIN];
      else findings.push({ path: "/login", theme, locale, contrast: ["admin sign-in failed: admin pages not audited"] });
    }
    for (const path of paths) {
      for (const width of widths) {
        // a signed-in visitor is sent away from the sign-in pages
        if (paths !== PUBLIC && ["/login", "/register", "/forgot-password"].includes(path)) continue;
        errors = [];
        await page.setViewportSize({ width, height: width <= 430 ? 844 : width <= 1024 ? 1000 : 900 });
        await page.goto(base + path, { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
        await page.waitForTimeout(250);
        const result = await page.evaluate(inspect);
        visited++;
        if (result.overflow || result.contrast.length || result.small.length || errors.length)
          findings.push({ path, width, theme, locale, ...result, errors: [...new Set(errors)].slice(0, 3) });
        if ([375, 1280, 1440].includes(width)) await page.screenshot({ path: join(out, `${path.replaceAll("/", "_") || "_"}-${width}-${theme}-${locale}.png`) });
      }
    }
    await context.close();
  }
await browser.close();
writeFileSync(join(out, "findings.json"), JSON.stringify(findings, null, 1));
console.log(`${visited} page views, ${findings.length} with findings -> ${out}/findings.json`);
