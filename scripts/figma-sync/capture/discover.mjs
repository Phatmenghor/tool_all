// Finds the real page routes from the Next.js app directory (no hardcoded list).
import { readdirSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { moduleForRoute } from "../shared/modules.mjs";

const APP = join(dirname(fileURLToPath(import.meta.url)), "../../../learning-mode/frontend/src/app");

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (f === "page.tsx") out.push(p);
  }
  return out;
}

export function discoverRoutes() {
  return walk(APP).map((file) => {
    const segs = relative(APP, dirname(file)).split(sep).filter((s) => s && !/^\(.*\)$/.test(s));
    const route = "/" + segs.join("/");
    return {
      route, dynamic: segs.some((s) => s.startsWith("[")),
      needsLogin: /^\/(admin|account|profile)/.test(route),
      module: moduleForRoute(route),
    };
  }).sort((a, b) => a.route.localeCompare(b.route));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = discoverRoutes();
  console.log(JSON.stringify(r, null, 2));
  console.error(`${r.length} page routes (${r.filter((x) => x.route.startsWith("/admin")).length} admin, ${r.filter((x) => x.dynamic).length} dynamic)`);
}
