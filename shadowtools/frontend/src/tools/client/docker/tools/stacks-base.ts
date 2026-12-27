/* Docker Tools: shared options and helpers of the stack generators. */
import { fail } from "../core/errors";
import { bo, limit, nu, se, tx } from "../core/kit";
import { DEFAULT_STACK, type StackOpts } from "../core/stacks";

export type O = {
  str: (n: string, d?: string | null) => string | null;
  int: (n: string, d: number, lo?: number | null, hi?: number | null) => number;
  bool: (n: string, d?: boolean) => boolean;
};
const PROJECT = /^[a-z0-9][a-z0-9_-]{0,62}$/;
const IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;

export const stackOptions = [
  tx("project", "myapp", "Compose project name (lower case letters, digits, - and _).", "ឈ្មោះគម្រោង Compose (អក្សរតូច លេខ - និង _)។"),
  se(
    "publish",
    ["loopback", "all", "none"],
    "loopback",
    "Publish ports on 127.0.0.1 only (loopback), on all interfaces, or not at all.",
    "បោះពុម្ពច្រកលើ 127.0.0.1 តែប៉ុណ្ណោះ (loopback) លើគ្រប់ចំណុចប្រទាក់ ឬមិនបោះពុម្ពទាល់តែសោះ។",
  ),
  bo("healthchecks", true, "Add healthchecks and make dependent services wait for them.", "បន្ថែម healthcheck ហើយឲ្យសេវាដែលពឹងផ្អែករង់ចាំពួកវា។"),
  se(
    "restart",
    ["unless-stopped", "always", "on-failure", "no"],
    "unless-stopped",
    "Restart policy of every service.",
    "គោលនយោបាយចាប់ផ្តើមឡើងវិញនៃគ្រប់សេវា។",
  ),
  bo("limits", false, "Add CPU and memory limits (1 CPU, 1 GB) to every service.", "បន្ថែមដែនកំណត់ CPU និងមេម៉ូរី (1 CPU 1 GB) ទៅគ្រប់សេវា។"),
  bo(
    "secretFiles",
    false,
    "Pass database passwords as Docker secrets files (*_FILE) where the image supports it, instead of environment variables.",
    "បញ្ជូនពាក្យសម្ងាត់មូលដ្ឋានទិន្នន័យជាឯកសារ Docker secrets (*_FILE) កន្លែងដែលរូបភាពគាំទ្រ ជំនួសអថេរបរិស្ថាន។",
  ),
  tx("dbName", "app", "Database name.", "ឈ្មោះមូលដ្ឋានទិន្នន័យ។"),
  tx("dbUser", "app", "Database user.", "អ្នកប្រើមូលដ្ឋានទិន្នន័យ។"),
  nu("appPort", 8080, 1, 65535, "Port the application listens on.", "ច្រកដែលកម្មវិធីស្តាប់។"),
  se(
    "mode",
    ["default", "dev", "prod"],
    "default",
    "Tuning: dev has no log limits, prod adds json-file log rotation.",
    "ការលៃតម្រូវ៖ dev គ្មានដែនកំណត់កំណត់ហេតុ prod បន្ថែមការបង្វិលកំណត់ហេតុ json-file។",
  ),
] as const;

export function readStack(o: O): StackOpts {
  const project = (o.str("project", "myapp") ?? "").trim();
  if (!PROJECT.test(project))
    fail("badInput", { message: "project: lower case letters, digits, - and _ only, starting with a letter or digit" });
  const dbName = (o.str("dbName", "app") ?? "").trim();
  const dbUser = (o.str("dbUser", "app") ?? "").trim();
  if (!IDENT.test(dbName) || !IDENT.test(dbUser)) fail("badInput", { message: "dbName and dbUser: letters, digits and _ only" });
  const restart = o.str("restart", "unless-stopped") ?? "unless-stopped";
  if (!["unless-stopped", "always", "on-failure", "no"].includes(restart)) fail("badInput", { message: "bad restart policy" });
  const publish = o.str("publish", "loopback") ?? "loopback";
  if (!["loopback", "all", "none"].includes(publish)) fail("badInput", { message: "bad publish mode" });
  const mode = o.str("mode", "default") ?? "default";
  return {
    ...DEFAULT_STACK,
    project,
    dbName,
    dbUser,
    restart,
    publish: publish as StackOpts["publish"],
    healthchecks: o.bool("healthchecks", true),
    limits: o.bool("limits", false),
    secrets: o.bool("secretFiles", false) ? "file" : "env",
    appPort: o.int("appPort", 8080, 1, 65535),
    mode: mode as StackOpts["mode"],
  };
}

export const LIM = limit(
  "Image tags are pinned to versions known at the time of writing: newer releases may exist, so check them. Passwords are ${VAR:?} references: create a .env (see the .env.example comment block) before docker compose up, and docker compose config also needs it. The file is generated and never run here.",
  "tag រូបភាពត្រូវបានខ្ទាស់ទៅកំណែដែលស្គាល់ពេលសរសេរ៖ កំណែថ្មីអាចមាន ដូច្នេះសូមពិនិត្យ។ ពាក្យសម្ងាត់ជាឯកសារយោង ${VAR:?}៖ បង្កើត .env (មើលប្លុកមតិយោបល់ .env.example) មុន docker compose up ហើយ docker compose config ក៏ត្រូវការវាដែរ។ ឯកសារត្រូវបានបង្កើត ហើយមិនដំណើរការទីនេះទេ។",
  ["generated", "secrets"],
);

export const SAMPLE_B = {
  project: "demo",
  publish: "none",
  healthchecks: false,
  restart: "no",
  limits: true,
  secretFiles: true,
  dbName: "shop",
  dbUser: "shop",
  appPort: 3000,
  mode: "prod",
};
export const refsFor = (parts: string[]): string[] => [
  "compose-spec",
  "compose-file",
  ...(parts.includes("traefik") || parts.includes("portainer") ? ["engine-security"] : []),
  ...(parts.some((p) => ["postgres", "mysql", "mariadb", "mongodb", "redis"].includes(p)) ? ["volumes"] : []),
  "compose-env",
];
