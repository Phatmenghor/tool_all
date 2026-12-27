/* Docker Tools: Compose generators (service, network, volume, environment, secrets, config, healthcheck, restart, resources, ports, profiles, override and production/development/testing configurations). Every output is a complete Compose file that the shared parser re-reads in the tests. (part 1 of 3) */
import { DEFAULT_STACK } from "../core/stacks";
import { type Json } from "../core/docker-common";
import { lintCompose, stringifyCompose } from "../core/compose";
import { fail } from "../core/errors";
import { bo, limit, nu, se, tx } from "../core/kit";
import { type StackOpts } from "../core/stacks";

export const REFS = ["compose-spec", "compose-file"];
export const GEN = limit(
  "The file is generated from your options and never run here. Image names and tags are not checked against a registry; run docker compose config to validate it and docker compose up to test it on your own machine.",
  "ឯកសារត្រូវបានបង្កើតពីជម្រើសរបស់អ្នក ហើយមិនត្រូវបានដំណើរការទីនេះទេ។ ឈ្មោះរូបភាព និង tag មិនត្រូវបានពិនិត្យនឹង registry ទេ៖ សូមដំណើរការ docker compose config ដើម្បីផ្ទៀងផ្ទាត់ និង docker compose up ដើម្បីសាកល្បងលើម៉ាស៊ីនរបស់អ្នក។",
  ["generated"],
);
export const svcName = tx("service", "app", "Service name (letters, digits, dot, dash, underscore).", "ឈ្មោះសេវា (អក្សរ លេខ ចំណុច សហសញ្ញា គូស)។");
export const imageOpt = tx("image", "nginx:1.27-alpine", "Image reference.", "ឯកសារយោងរូបភាព។");
export const lines = (v: string | null): string[] =>
  (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));
export const name = (o: { str: (n: string, d?: string | null) => string | null }, n = "service", d = "app"): string => {
  const v = (o.str(n, d) ?? d).trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(v)) fail("badInput", { message: `invalid name ${v.slice(0, 40)}` });
  return v;
};
export const doc = (services: Json, extra: Json = {}, project = ""): Json => ({
  ...(project ? { name: project } : {}),
  services,
  ...extra,
});
export const text = (c: Json, title = ""): string => `${title ? `# ${title}\n` : ""}${stringifyCompose(c)}`;
export const kv = (l: string): [string, string] => {
  const i = l.indexOf("=");
  return i < 0 ? [l, ""] : [l.slice(0, i).trim(), l.slice(i + 1)];
};
export const ok = (c: Json): Json => {
  const bad = lintCompose(c).filter((i) => i.severity === "error");
  if (bad.length > 0) fail("badInput", { message: bad[0].message });
  return c;
};
export const stackOpts = (
  o: {
    str: (n: string, d?: string | null) => string | null;
    int: (n: string, d: number, lo?: number | null, hi?: number | null) => number;
    bool: (n: string, d?: boolean) => boolean;
  },
  mode: StackOpts["mode"],
): StackOpts => ({
  ...DEFAULT_STACK,
  project: name(o, "project", "myapp"),
  appPort: o.int("appPort", 8080, 1, 65535),
  publish: (o.str("publish", "loopback") ?? "loopback") as StackOpts["publish"],
  mode,
  restart: mode === "dev" || mode === "test" ? "no" : "unless-stopped",
  limits: mode === "prod",
  healthchecks: true,
  secrets: o.bool("secretFiles", false) ? "file" : "env",
});
export const projectOpt = tx("project", "myapp", "Compose project name.", "ឈ្មោះគម្រោង Compose។");
export const appPort = nu("appPort", 8080, 1, 65535, "Port the application listens on.", "ច្រកដែលកម្មវិធីស្តាប់។");
export const publishOpt = se(
  "publish",
  ["loopback", "all", "none"],
  "loopback",
  "Publish ports on 127.0.0.1 only (loopback), on all interfaces, or not at all.",
  "បោះពុម្ពច្រកលើ 127.0.0.1 តែប៉ុណ្ណោះ (loopback) លើគ្រប់ចំណុចប្រទាក់ ឬមិនបោះពុម្ពទាល់តែសោះ។",
);
export const dbOpt = se(
  "database",
  ["none", "postgres", "mysql", "mariadb", "mongodb"],
  "postgres",
  "Database service to include.",
  "សេវាមូលដ្ឋានទិន្នន័យដែលត្រូវរួមបញ្ចូល។",
);
export const cacheOpt = bo("redis", false, "Include a Redis service.", "រួមបញ្ចូលសេវា Redis។");
export const SIMPLE_APP = "app";

/** Healthcheck object for compose from a kind. */
export function composeHealth(
  kind: string,
  port: number,
  path: string,
  command: string,
  o: { interval: string; timeout: string; retries: number; startPeriod: string },
): Json {
  const url = `http://127.0.0.1:${port}${path.startsWith("/") ? path : `/${path}`}`;
  const test: Record<string, string[]> = {
    "http-wget": ["CMD-SHELL", `wget -q --spider ${url} || exit 1`],
    "http-curl": ["CMD", "curl", "-fsS", "-o", "/dev/null", url],
    "http-python": [
      "CMD",
      "python",
      "-c",
      `import sys,urllib.request as u; sys.exit(0 if u.urlopen('${url}', timeout=3).status < 400 else 1)`,
    ],
    tcp: ["CMD-SHELL", `nc -z 127.0.0.1 ${port} || exit 1`],
    pg: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER:-postgres} || exit 1"],
    mysql: ["CMD-SHELL", "mysqladmin ping -h 127.0.0.1 --silent || exit 1"],
    redis: ["CMD-SHELL", "redis-cli ping | grep -q PONG || exit 1"],
    cmd: ["CMD-SHELL", command || "true"],
  };
  return { test: test[kind] ?? test.cmd, interval: o.interval, timeout: o.timeout, retries: o.retries, start_period: o.startPeriod };
}
