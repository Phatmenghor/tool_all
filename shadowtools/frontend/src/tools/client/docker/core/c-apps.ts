/* Application Dockerfile generator model: each app is data (options plus a template function), rendered by one engine that adds the syntax line, the non-root user, the optional health check and a .dockerignore block. Static output: never built or run here. */
import type { Opts } from "../../shared/opts";
import { bo, invalid, nu, tx, type DockerOption, type Sample } from "./c-kit";

export interface Ctx {
  o: Opts;
  v: string;
  port: number;
  hcOn: boolean;
  hcPath: string;
  /** HEALTHCHECK line for a command, or [] when the option is off. */
  hc: (cmd: string) => string[];
  str: (name: string, def: string) => string;
  sel: (name: string, allowed: readonly string[], def: string) => string;
  flag: (name: string, def: boolean) => boolean;
}

export interface AppDef {
  slug: string;
  kh: string;
  /** Short English name used in texts, for example "Spring Boot". */
  label: string;
  khLabel: string;
  /** What the generated image contains (English, Khmer). */
  what: [string, string];
  version: string;
  port: number;
  /** false for apps without a listening port (workers, jobs). */
  net?: boolean;
  /** Health check command, or null when the base image has no suitable tool. */
  hcCmd?: (c: { port: number; path: string }) => string | null;
  extras?: DockerOption[];
  ignore: string[];
  gen: (c: Ctx) => string[];
  samples: [Sample, Sample];
  related: string[];
  /** Tools to mention in the limit text. */
  note?: [string, string];
}

export const PATHISH = /^[A-Za-z0-9_./*@-]{1,160}$/;
export const pathArg = (v: string, what: string): string =>
  PATHISH.test(v) && !v.includes("..") ? v : invalid(`${what}: ${v.slice(0, 40)}`);
export const wordsArg = (v: string, what: string): string[] => {
  const w = v.trim().split(/\s+/).filter(Boolean);
  if (!w.length || w.length > 20 || !w.every((x) => /^[A-Za-z0-9_./:=@,+-]{1,80}$/.test(x))) invalid(`${what}: ${v.slice(0, 50)}`);
  return w;
};
export const json = (a: readonly string[]): string => `[${a.map((x) => JSON.stringify(x)).join(", ")}]`;

export const commonOptions = (d: AppDef): DockerOption[] => [
  tx("version", d.version, "Runtime or toolchain version (a fixed version, not latest).", "កំណែ runtime ឬ toolchain (កំណែថេរ មិនមែន latest)។"),
  ...(d.net === false
    ? []
    : [
        nu(
          "port",
          d.port,
          1,
          65535,
          "Port the application listens on (must be above 1023: the container is not root).",
          "ច្រកដែលកម្មវិធីស្តាប់ (ត្រូវលើស 1023៖ container មិនមែន root)។",
        ),
        bo(
          "healthcheck",
          true,
          "Add a HEALTHCHECK when the base image has a tool for it.",
          "បន្ថែម HEALTHCHECK ពេល base image មានឧបករណ៍សម្រាប់វា។",
        ),
        tx("healthPath", "/", "HTTP path the health check requests.", "ផ្លូវ HTTP ដែល health check ស្នើ។"),
      ]),
  ...(d.extras ?? []),
  bo(
    "dockerignore",
    true,
    "Append a recommended .dockerignore as comments to save as a separate file.",
    "បន្ថែម .dockerignore ដែលណែនាំជាមតិយោបល់ ដើម្បីរក្សាទុកជាឯកសារដាច់ដោយឡែក។",
  ),
];

export function render(d: AppDef, o: Opts): string {
  const v = o.str("version", d.version)!;
  if (!/^[0-9A-Za-z][0-9A-Za-z._-]{0,30}$/.test(v) || /^latest$/i.test(v)) invalid(`version: ${v.slice(0, 20)}`);
  const port = d.net === false ? 0 : o.int("port", d.port, 1, 65535);
  if (d.net !== false && port < 1024) invalid("port: use a port above 1023 for a non-root container");
  const path = o.str("healthPath", "/") ?? "/";
  if (!/^\/[A-Za-z0-9._~/%-]*$/.test(path)) invalid("healthPath");
  const cmd = d.hcCmd?.({ port, path });
  const hcOn = d.net !== false && o.bool("healthcheck", true) && !!cmd;
  const c: Ctx = {
    o,
    v,
    port,
    hcOn,
    hcPath: path,
    hc: (x) => (hcOn ? [`HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 CMD ${x}`] : []),
    str: (n, def) => o.str(n, def)!,
    sel: (n, a, def) => o.str(n, def, false, a)!,
    flag: (n, def) => o.bool(n, def),
  };
  const body = d.gen(c);
  const L = ["# syntax=docker/dockerfile:1", ...body.filter((l, i, a) => !(l === "" && a[i - 1] === ""))];
  if (hcOn && cmd && !L.some((l) => l.startsWith("HEALTHCHECK")))
    L.push(`HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 CMD ${cmd}`);
  if (o.bool("dockerignore", true))
    L.push("", "# ---- .dockerignore (save as a separate file next to the Dockerfile) ----", ...d.ignore.map((x) => `#   ${x}`));
  return `${L.join("\n")}\n`;
}

export const IGN = {
  common: [
    ".git",
    ".gitignore",
    ".dockerignore",
    "Dockerfile*",
    "docker-compose*.yml",
    "compose*.yaml",
    "*.md",
    ".env",
    ".env.*",
    "*.pem",
    "*.key",
    ".vscode",
    ".idea",
    "*.log",
  ],
  node: ["node_modules", "npm-debug.log*", "coverage", ".next", "dist", "build", ".nuxt", ".output", ".svelte-kit"],
  java: ["target", "build", ".gradle", ".mvn/wrapper/maven-wrapper.jar", "*.class", "out"],
  python: ["__pycache__", "*.pyc", ".venv", "venv", ".pytest_cache", ".mypy_cache", "*.egg-info", "tests"],
  php: ["vendor", "node_modules", "storage/logs/*", ".phpunit.cache"],
  go: ["bin", "vendor", "*.test", "*.out"],
  rust: ["target"],
  dotnet: ["bin", "obj", ".vs", "*.user"],
  ruby: ["log/*", "tmp/*", "node_modules", "vendor/bundle", "public/assets"],
};
export const ign = (...k: (keyof typeof IGN)[]): string[] => [...new Set(k.flatMap((x) => IGN[x]))];
