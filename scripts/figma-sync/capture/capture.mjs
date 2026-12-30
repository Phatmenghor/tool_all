// Captures the running website into JSON for the Figma plugin.
//   node capture/capture.mjs --routes / /login --viewports desktop,mobile --themes light,dark --langs en,kh
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { connect, launchChrome } from "./cdp.mjs";
import { discoverRoutes } from "./discover.mjs";
import { moduleForRoute } from "../shared/modules.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PRESETS = { desktop: [1440, 900], laptop: [1280, 800], tablet: [768, 1024], mobile: [390, 844] };

function args() {
  const a = { url: "http://localhost:3000", routes: [], viewports: ["desktop"], themes: ["light"], langs: ["en"], out: join(tmpdir(), "learning-mode-ui-sync"), maxHeight: 4000, settle: 1200, publicOnly: false };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, ""); const list = () => { const v = []; while (argv[i + 1] && !argv[i + 1].startsWith("--")) v.push(argv[++i]); return v.flatMap((x) => x.split(",")); };
    if (k === "url") a.url = argv[++i]; else if (k === "out") a.out = argv[++i]; else if (k === "max-height") a.maxHeight = +argv[++i]; else if (k === "settle") a.settle = +argv[++i];
    else if (k === "routes") a.routes = list(); else if (k === "viewports") a.viewports = list(); else if (k === "themes") a.themes = list(); else if (k === "langs") a.langs = list();
    else if (k === "all-static") a.allStatic = true; else if (k === "public-only") a.publicOnly = true;
  }
  if (a.allStatic) a.routes = discoverRoutes().filter((r) => !r.dynamic && !(a.publicOnly && r.needsLogin)).map((r) => r.route);
  if (!a.routes.length) a.routes = ["/"];
  return a;
}
const parseVp = (v) => PRESETS[v] ? { name: v, w: PRESETS[v][0], h: PRESETS[v][1] } : (() => { const m = v.match(/^(\d+)x(\d+)$/); if (!m) throw new Error(`Unknown viewport ${v}`); return { name: v, w: +m[1], h: +m[2] }; })();
const slug = (s) => (s === "/" ? "home" : s.replace(/^\/|\/$/g, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase());

async function main() {
  const a = args();
  mkdirSync(a.out, { recursive: true });
  const extract = readFileSync(join(here, "extract.js"), "utf8");
  const chrome = await launchChrome();
  const page = await connect(chrome.port);
  const indexPath = join(a.out, "index.json");
  const index = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, "utf8")) : [];
  let ok = 0, failed = 0;
  try {
    await page.send("Page.enable"); await page.send("Network.enable"); await page.send("Runtime.enable");
    const host = new URL(a.url).hostname;
    for (const route of a.routes) for (const vpName of a.viewports) for (const theme of a.themes) for (const lang of a.langs) {
      const vp = parseVp(vpName);
      const id = `${slug(route)}__${vp.name}__${theme}__${lang}`;
      try {
        await page.send("Emulation.setDeviceMetricsOverride", { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: vp.w <= 500 });
        await page.send("Network.setCookie", { name: "NEXT_LOCALE", value: lang, domain: host, path: "/" });
        const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("shadowtools-theme",${JSON.stringify(theme)});localStorage.setItem("shadowtools-locale",${JSON.stringify(lang)});}catch(e){}` });
        const loaded = page.once("Page.loadEventFired");
        await page.send("Page.navigate", { url: new URL(route, a.url).href });
        await loaded;
        await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
        await new Promise((r) => setTimeout(r, a.settle));
        const res = await page.send("Runtime.evaluate", { expression: `(${extract})(${JSON.stringify({ maxHeight: a.maxHeight })})`, awaitPromise: true, returnByValue: true });
        if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description?.split("\n")[0] || "extract failed");
        const d = res.result.value;
        const finalPath = new URL(d.finalUrl).pathname;
        const cap = { id, route, finalRoute: finalPath, redirected: finalPath !== route.split("?")[0], module: moduleForRoute(route), name: `${route} / ${vp.name} / ${theme} / ${lang}`,
          viewport: { name: vp.name, w: vp.w, h: vp.h }, theme, lang, url: d.finalUrl, title: d.title, capturedAt: new Date().toISOString(), width: d.width, height: d.height, bg: d.bg, nodes: d.nodes, unsupported: d.unsupported, root: d.root };
        writeFileSync(join(a.out, `${id}.json`), JSON.stringify(cap));
        const meta = { id, route, finalRoute: finalPath, redirected: cap.redirected, module: cap.module, name: cap.name, viewport: cap.viewport.name, theme, lang, nodes: d.nodes, height: d.height, unsupported: d.unsupported.length };
        const at = index.findIndex((x) => x.id === id); if (at >= 0) index[at] = meta; else index.push(meta);
        console.log(`ok   ${id}  ${d.nodes} nodes${cap.redirected ? `  (redirected to ${finalPath})` : ""}`); ok++;
      } catch (e) { console.log(`FAIL ${id}  ${e.message}`); failed++; }
    }
  } finally { writeFileSync(indexPath, JSON.stringify(index)); page.close(); chrome.close(); }
  console.log(`\n${ok} captured, ${failed} failed. Output: ${a.out}`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
