/* The build target of an nginx config: version, edition (Open Source or Plus) and the extra modules that are compiled in. */

export type Edition = "oss" | "plus";

export interface Target {
  nginxVersion: string;
  edition: Edition;
  /** Extra (non-default) modules, e.g. brotli, headers_more, njs, http_geoip. */
  modules: string[];
}

/** Releases offered in the tools: older stable lines up to the current stable (1.28) and mainline (1.29). */
export const NGINX_VERSIONS = ["1.18", "1.20", "1.22", "1.24", "1.26", "1.28", "1.29"] as const;
export const DEFAULT_VERSION = "1.28";

/** Modules that are not part of the default build (official Docker images) and must be selected explicitly. */
export const OPTIONAL_MODULES = [
  "brotli",
  "headers_more",
  "njs",
  "http_geoip",
  "http_image_filter",
  "http_xslt",
  "http_perl",
  "http_dav",
  "auth_jwt_plus",
] as const;

export const DEFAULT_TARGET: Target = { nginxVersion: DEFAULT_VERSION, edition: "oss", modules: [] };

/** Compare dotted versions numerically (1.25.1 > 1.25 > 1.9.15). */
export function cmpVersion(a: string, b: string): number {
  const pa = a.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

export const versionAtLeast = (v: string, min: string) => cmpVersion(v, min) >= 0;

/** True when a module is compiled in for this target (core and standard modules always are). */
export function moduleAvailable(module: string, t: Target): boolean {
  if (!(OPTIONAL_MODULES as readonly string[]).includes(module)) return true;
  if (module === "auth_jwt_plus") return t.edition === "plus";
  return t.modules.includes(module);
}

/** Build a target from tool options (`nginxVersion`, `edition`, `modules` as comma list or array). */
export function targetFromOptions(o: Record<string, unknown>): Target {
  const v = String(o.nginxVersion ?? DEFAULT_VERSION).trim() || DEFAULT_VERSION;
  const edition: Edition = String(o.edition ?? "oss").toLowerCase() === "plus" ? "plus" : "oss";
  const raw = o.modules;
  const listed = Array.isArray(raw)
    ? raw.map(String)
    : String(raw ?? "")
        .split(/[\s,]+/)
        .filter(Boolean);
  // Tools expose one switch per module: mod_brotli, mod_headers_more, ...
  const switches = Object.entries(o)
    .filter(([k, val]) => k.startsWith("mod_") && (val === true || val === "true" || val === "1" || val === "on"))
    .map(([k]) => k.slice(4));
  const modules = [...listed, ...switches];
  return { nginxVersion: v, edition, modules: modules.filter((m) => (OPTIONAL_MODULES as readonly string[]).includes(m)) };
}
