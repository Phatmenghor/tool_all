/* Docker Tools: Compose analysis and transformation tools (Compose Specification). Static only: nothing is started and no daemon is contacted. (part 1 of 3) */
import { isObj, isSecretName, mask, unique, type Json } from "../core/docker-common";
import { parseCompose, type ComposeIssue } from "../core/compose";
import { limit, se, ta } from "../core/kit";

export const REFS = ["compose-spec", "compose-file"];
export const SAMPLE = `services:
  web:
    image: nginx:1.27
    ports:
      - "8080:80"
    depends_on:
      - api
  api:
    image: example/api:1.4
    environment:
      DB_HOST: db
      DB_PASSWORD: hunter2
    depends_on:
      db:
        condition: service_healthy
  db:
    image: postgres:17
    ports: ["5432:5432"]
    volumes:
      - db-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
volumes:
  db-data:
`;
export const SAMPLE2 = `version: "3.8"
services:
  app:
    image: myapp
    links: [cache]
    privileged: true
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
    ports: ["8080:80", "8080:81"]
  cache:
    image: redis:latest
    container_name: cache
`;
export const LIM_STATIC = limit(
  "The Compose file is analysed as text against the Compose Specification rules built into this tool; Docker Compose itself is not run, so run docker compose config locally for the authoritative result.",
  "ឯកសារ Compose ត្រូវបានវិភាគជាអត្ថបទតាមច្បាប់ Compose Specification ក្នុងឧបករណ៍នេះ។ Docker Compose ខ្លួនឯងមិនត្រូវបានដំណើរការទេ ដូច្នេះសូមដំណើរការ docker compose config នៅម៉ាស៊ីនរបស់អ្នកសម្រាប់លទ្ធផលផ្លូវការ។",
  ["static"],
);
export const parse = (t: string): Json => parseCompose(t);
export const row = (i: ComposeIssue): Json => ({
  severity: i.severity,
  rule: i.rule,
  category: i.category,
  path: i.path,
  message: i.message,
  ...(i.fix ? { fix: i.fix } : {}),
});
export const SEV = { error: 0, warning: 1, info: 2 } as const;
export const counts = (xs: readonly ComposeIssue[]): Json => ({
  errors: xs.filter((x) => x.severity === "error").length,
  warnings: xs.filter((x) => x.severity === "warning").length,
  info: xs.filter((x) => x.severity === "info").length,
});
export const minSev = se(
  "minSeverity",
  ["info", "warning", "error"],
  "info",
  "Lowest severity to report.",
  "កម្រិតទាបបំផុតនៃភាពធ្ងន់ធ្ងរដែលត្រូវរាយការណ៍។",
);
export const other = ta("other", "The second Compose file.", "ឯកសារ Compose ទីពីរ។");
export const SYN = (
  o: { str: (n: string, d?: string | null, r?: boolean, c?: readonly string[] | null, m?: number) => string | null },
  n: string,
): string => o.str(n, "", false, null, 5_000_000) ?? "";

export function deepDiff(
  a: unknown,
  b: unknown,
  path: string,
  acc: { path: string; change: string; before?: unknown; after?: unknown }[],
  depth = 0,
): void {
  if (acc.length > 2000 || depth > 40) return;
  if (isObj(a) && isObj(b)) {
    for (const k of unique([...Object.keys(a), ...Object.keys(b)])) {
      const p = path ? `${path}.${k}` : k;
      if (!(k in a)) acc.push({ path: p, change: "added", after: b[k] });
      else if (!(k in b)) acc.push({ path: p, change: "removed", before: a[k] });
      else deepDiff(a[k], b[k], p, acc, depth + 1);
    }
  } else if (JSON.stringify(a) !== JSON.stringify(b)) acc.push({ path, change: "changed", before: a, after: b });
}
export const maskDeep = (v: unknown, key = ""): unknown =>
  Array.isArray(v)
    ? v.map((x) => maskDeep(x, key))
    : isObj(v)
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, maskDeep(x, k)]))
      : typeof v === "string" && isSecretName(key)
        ? mask(v)
        : typeof v === "string" && /^[A-Z0-9_]*(?:PASS|SECRET|TOKEN|KEY)[A-Z0-9_]*=/.test(v)
          ? `${v.split("=")[0]}=***`
          : v;
export const COMPOSE_REFS = REFS;
