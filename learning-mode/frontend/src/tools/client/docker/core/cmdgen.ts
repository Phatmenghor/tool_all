/* Declarative docker command generators: an option catalog (each option with EN and KH text, the flag it maps to and a validator) and a builder that turns form values into the words of a command, quoted for bash, PowerShell or cmd. Commands are text only: nothing is executed. */
import { fail } from "./errors";
import { isSecretName, joinCommand, parseDuration, parseImageRef, parseSize, type Shell } from "./docker-common";
import { limit, mk, O, type DockerOption, type DockerTool, type Opts, type Pair, type Sample } from "./kit";
import { out } from "./spec";

export type Kind = "v" | "b" | "m" | "p" | "rest";
export interface COpt {
  kind: Kind;
  /** Long flag, for kinds v, b and m. */
  flag?: string;
  def?: string | boolean;
  en: string;
  kh: string;
  type?: "text" | "textarea" | "select" | "number";
  values?: readonly string[];
  /** Returns an error text for a bad value, or null. */
  check?: (v: string) => string | null;
  /** For booleans that default to on and are emitted when turned off (flag value false). */
  negate?: boolean;
}
const NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const names = (v: string): string | null =>
  v
    .split(/[\s,]+/)
    .filter(Boolean)
    .every((n) => NAME.test(n))
    ? null
    : "container names and ids may contain letters, digits, _ . - only";
const dur = (v: string): string | null =>
  parseDuration(v) !== null || /^\d+$/.test(v) ? null : "use a duration such as 30s, 5m, 2h or a unix timestamp";
const int = (v: string): string | null => (/^\d+$/.test(v) ? null : "use a whole number");
const size = (v: string): string | null => (parseSize(v) === null ? "use a size such as 512m or 2g" : null);
const image = (v: string): string | null => parseImageRef(v).issues[0] ?? null;
const port = (v: string): string | null =>
  /^(?:(?:\[[0-9a-fA-F:]+\]|[0-9.]+):)?(?:\d+(?:-\d+)?:)?\d+(?:-\d+)?(?:\/(?:tcp|udp|sctp))?$/.test(v)
    ? null
    : "use [ip:]host:container[/protocol], for example 127.0.0.1:8080:80";
const envv = (v: string): string | null => (/^[A-Za-z_][A-Za-z0-9_.]*(?:=.*)?$/.test(v) ? null : "use KEY=value or KEY");
const vol = (v: string): string | null =>
  v.includes(":") || v.startsWith("/") ? null : "use source:target[:ro] (a bare path creates an anonymous volume)";

export const CAT: Record<string, COpt> = {
  containers: {
    kind: "p",
    type: "text",
    def: "web",
    en: "Container names or ids, separated by spaces or commas.",
    kh: "ឈ្មោះ ឬលេខសម្គាល់ container បំបែកដោយចន្លោះ ឬសញ្ញាក្បៀស។",
    check: names,
  },
  container: { kind: "p", type: "text", def: "web", en: "Container name or id.", kh: "ឈ្មោះ ឬលេខសម្គាល់ container។", check: names },
  image: {
    kind: "p",
    type: "text",
    def: "nginx:1.27-alpine",
    en: "Image reference (name[:tag] or name@digest).",
    kh: "ឯកសារយោងរូបភាព (name[:tag] ឬ name@digest)។",
    check: image,
  },
  command: {
    kind: "rest",
    type: "text",
    def: "",
    en: "Command and arguments run inside the container (optional).",
    kh: "ពាក្យបញ្ជា និងអាគុយម៉ង់ដែលរត់ក្នុង container (ជាជម្រើស)។",
  },
  time: {
    kind: "v",
    flag: "--time",
    type: "number",
    def: "10",
    en: "Seconds to wait for a clean stop before the container is killed.",
    kh: "វិនាទីរង់ចាំការឈប់ស្អាតមុន container ត្រូវបានសម្លាប់។",
    check: int,
  },
  signal: {
    kind: "v",
    flag: "--signal",
    type: "select",
    values: ["", "SIGKILL", "SIGTERM", "SIGINT", "SIGHUP", "SIGUSR1", "SIGUSR2", "SIGQUIT"],
    def: "SIGTERM",
    en: "Signal to send.",
    kh: "សញ្ញាដែលត្រូវផ្ញើ។",
  },
  follow: { kind: "b", flag: "--follow", def: false, en: "Keep streaming new output.", kh: "បន្តស្ទ្រីមលទ្ធផលថ្មី។" },
  tail: {
    kind: "v",
    flag: "--tail",
    type: "text",
    def: "100",
    en: "Number of lines from the end (or all).",
    kh: "ចំនួនបន្ទាត់ពីចុង (ឬ all)។",
    check: (v) => (v === "all" || /^\d+$/.test(v) ? null : "use a number or all"),
  },
  since: {
    kind: "v",
    flag: "--since",
    type: "text",
    def: "",
    en: "Only entries since this time (10m, 2h or a timestamp).",
    kh: "តែធាតុចាប់តាំងពីពេលនេះ (10m 2h ឬ timestamp)។",
    check: (v) => (v === "" ? null : dur(v) && !/^\d{4}-\d\d-\d\d/.test(v) ? dur(v) : null),
  },
  until: { kind: "v", flag: "--until", type: "text", def: "", en: "Only entries before this time.", kh: "តែធាតុមុនពេលនេះ។" },
  timestamps: { kind: "b", flag: "--timestamps", def: false, en: "Show timestamps.", kh: "បង្ហាញត្រាពេលវេលា។" },
  details: {
    kind: "b",
    flag: "--details",
    def: false,
    en: "Show extra details provided to logs.",
    kh: "បង្ហាញព័ត៌មានលម្អិតបន្ថែមដែលផ្តល់ដល់កំណត់ហេតុ។",
  },
  format: {
    kind: "v",
    flag: "--format",
    type: "text",
    def: "",
    en: "Go template or table format for the output (for example '{{.Names}}').",
    kh: "ទម្រង់ Go template ឬតារាងសម្រាប់លទ្ធផល (ឧទាហរណ៍ '{{.Names}}')។",
  },
  all: { kind: "b", flag: "--all", def: false, en: "Include stopped or all items.", kh: "រួមបញ្ចូលធាតុដែលបានឈប់ ឬទាំងអស់។" },
  quiet: { kind: "b", flag: "--quiet", def: false, en: "Only show ids.", kh: "បង្ហាញតែលេខសម្គាល់។" },
  noTrunc: { kind: "b", flag: "--no-trunc", def: false, en: "Do not truncate the output.", kh: "កុំកាត់លទ្ធផល។" },
  filter: {
    kind: "m",
    flag: "--filter",
    type: "textarea",
    def: "",
    en: "Filters, one per line (status=exited, name=web, label=app=api).",
    kh: "តម្រង មួយក្នុងមួយបន្ទាត់ (status=exited name=web label=app=api)។",
  },
  last: {
    kind: "v",
    flag: "--last",
    type: "number",
    def: "",
    en: "Show the n most recently created containers.",
    kh: "បង្ហាញ container n ដែលបង្កើតថ្មីៗបំផុត។",
    check: (v) => (v === "" ? null : int(v)),
  },
  size: { kind: "b", flag: "--size", def: false, en: "Show total file sizes.", kh: "បង្ហាញទំហំឯកសារសរុប។" },
  type: {
    kind: "v",
    flag: "--type",
    type: "select",
    values: ["", "container", "image", "volume", "network", "service", "node", "secret", "config", "plugin", "task"],
    def: "",
    en: "Restrict inspect to one object type.",
    kh: "កំណត់ inspect ទៅប្រភេទវត្ថុមួយ។",
  },
  noStream: {
    kind: "b",
    flag: "--no-stream",
    def: true,
    en: "Print one sample and exit instead of streaming.",
    kh: "បោះពុម្ពគំរូមួយ ហើយចេញ ជំនួសឲ្យការស្ទ្រីម។",
  },
  user: { kind: "v", flag: "--user", type: "text", def: "", en: "User (name or uid[:gid]).", kh: "អ្នកប្រើ (ឈ្មោះ ឬ uid[:gid])។" },
  workdir: {
    kind: "v",
    flag: "--workdir",
    type: "text",
    def: "",
    en: "Working directory inside the container.",
    kh: "ថតការងារក្នុង container។",
  },
  env: {
    kind: "m",
    flag: "--env",
    type: "textarea",
    def: "",
    en: "Environment variables, one per line (KEY=value or KEY).",
    kh: "អថេរបរិស្ថាន មួយក្នុងមួយបន្ទាត់ (KEY=value ឬ KEY)។",
    check: envv,
  },
  interactive: { kind: "b", flag: "--interactive", def: false, en: "Keep STDIN open (-i).", kh: "រក្សា STDIN បើក (-i)។" },
  tty: { kind: "b", flag: "--tty", def: false, en: "Allocate a pseudo-terminal (-t).", kh: "បែងចែកស្ថានីយ pseudo (-t)។" },
  detach: { kind: "b", flag: "--detach", def: false, en: "Run in the background.", kh: "រត់នៅផ្ទៃខាងក្រោយ។" },
  privileged: {
    kind: "b",
    flag: "--privileged",
    def: false,
    en: "Give extended privileges (almost full host access): avoid unless you must.",
    kh: "ផ្តល់ឯកសិទ្ធិពង្រីក (ចូលដំណើរការម៉ាស៊ីនស្ទើរតែពេញលេញ)៖ ជៀសវាងលុះត្រាតែចាំបាច់។",
  },
  detachKeys: {
    kind: "v",
    flag: "--detach-keys",
    type: "text",
    def: "",
    en: "Key sequence to detach (default ctrl-p,ctrl-q).",
    kh: "លំដាប់គ្រាប់ចុចដើម្បីផ្ដាច់ (លំនាំដើម ctrl-p,ctrl-q)។",
  },
  noStdin: { kind: "b", flag: "--no-stdin", def: false, en: "Do not attach STDIN.", kh: "កុំភ្ជាប់ STDIN។" },
  sigProxyOff: {
    kind: "b",
    flag: "--sig-proxy=false",
    def: false,
    en: "Do not proxy signals (Ctrl-C then detaches instead of stopping the container).",
    kh: "កុំបញ្ជូនសញ្ញាបន្ត (Ctrl-C ផ្ដាច់ជំនួសឲ្យការបញ្ឈប់ container)។",
  },
  archive: {
    kind: "b",
    flag: "--archive",
    def: false,
    en: "Archive mode: copy all uid/gid information.",
    kh: "របៀបបណ្ណសារ៖ ចម្លងព័ត៌មាន uid/gid ទាំងអស់។",
  },
  followLink: {
    kind: "b",
    flag: "--follow-link",
    def: false,
    en: "Always follow symbolic links in the source.",
    kh: "តាមតំណនិមិត្តនៅប្រភពជានិច្ច។",
  },
  message: { kind: "v", flag: "--message", type: "text", def: "", en: "Commit message.", kh: "សារ commit។" },
  author: {
    kind: "v",
    flag: "--author",
    type: "text",
    def: "",
    en: "Author (for example 'Name <email>').",
    kh: "អ្នកនិពន្ធ (ឧទាហរណ៍ 'Name <email>')។",
  },
  change: {
    kind: "m",
    flag: "--change",
    type: "textarea",
    def: "",
    en: "Dockerfile instructions to apply, one per line (CMD, ENV, EXPOSE...).",
    kh: "ពាក្យបញ្ជា Dockerfile ដែលត្រូវអនុវត្ត មួយក្នុងមួយបន្ទាត់ (CMD ENV EXPOSE...)។",
  },
  pauseOff: {
    kind: "b",
    flag: "--pause=false",
    def: false,
    en: "Do not pause the container while committing.",
    kh: "កុំផ្អាក container ពេល commit។",
  },
  output: {
    kind: "v",
    flag: "--output",
    type: "text",
    def: "",
    en: "Write to this file instead of standard output.",
    kh: "សរសេរទៅឯកសារនេះ ជំនួសលទ្ធផលស្តង់ដារ។",
  },
  inputFile: {
    kind: "v",
    flag: "--input",
    type: "text",
    def: "",
    en: "Read from this file instead of standard input.",
    kh: "អានពីឯកសារនេះ ជំនួសធាតុចូលស្តង់ដារ។",
  },
  platform: {
    kind: "v",
    flag: "--platform",
    type: "text",
    def: "",
    en: "Platform such as linux/amd64, linux/arm64 or linux/arm/v7.",
    kh: "ប្រព័ន្ធដូចជា linux/amd64 linux/arm64 ឬ linux/arm/v7។",
    check: (v) =>
      v === "" || /^[a-z]+\/[a-z0-9]+(?:\/v?[0-9a-z]+)?(?:,[a-z]+\/[a-z0-9]+(?:\/v?[0-9a-z]+)?)*$/.test(v) ? null : "use os/arch[/variant]",
  },
  allTags: { kind: "b", flag: "--all-tags", def: false, en: "Apply to every tag of the repository.", kh: "អនុវត្តលើគ្រប់ tag នៃ repository។" },
  human: {
    kind: "b",
    flag: "--human",
    def: true,
    en: "Print sizes and dates in human readable form.",
    kh: "បោះពុម្ពទំហំ និងកាលបរិច្ឆេទក្នុងទម្រង់មនុស្សអាចអាន។",
    negate: true,
  },
  verbose: { kind: "b", flag: "--verbose", def: false, en: "Show detailed information.", kh: "បង្ហាញព័ត៌មានលម្អិត។" },
  restartPolicy: {
    kind: "v",
    flag: "--restart",
    type: "select",
    values: ["", "no", "always", "unless-stopped", "on-failure"],
    def: "",
    en: "New restart policy.",
    kh: "គោលនយោបាយចាប់ផ្តើមឡើងវិញថ្មី។",
  },
  cpus: {
    kind: "v",
    flag: "--cpus",
    type: "text",
    def: "",
    en: "Number of CPUs (1.5).",
    kh: "ចំនួន CPU (1.5)។",
    check: (v) => (v === "" || (Number(v) > 0 && Number.isFinite(Number(v))) ? null : "use a positive number"),
  },
  memory: {
    kind: "v",
    flag: "--memory",
    type: "text",
    def: "",
    en: "Memory limit (512m, 2g).",
    kh: "ដែនកំណត់មេម៉ូរី (512m 2g)។",
    check: (v) => (v === "" ? null : size(v)),
  },
  memoryReservation: {
    kind: "v",
    flag: "--memory-reservation",
    type: "text",
    def: "",
    en: "Soft memory limit.",
    kh: "ដែនកំណត់មេម៉ូរីទន់។",
    check: (v) => (v === "" ? null : size(v)),
  },
  memorySwap: {
    kind: "v",
    flag: "--memory-swap",
    type: "text",
    def: "",
    en: "Memory plus swap (-1 for unlimited).",
    kh: "មេម៉ូរីបូក swap (-1 សម្រាប់គ្មានដែនកំណត់)។",
  },
  pidsLimit: {
    kind: "v",
    flag: "--pids-limit",
    type: "text",
    def: "",
    en: "Process limit (-1 for unlimited).",
    kh: "ដែនកំណត់ដំណើរការ (-1 សម្រាប់គ្មានដែនកំណត់)។",
  },
  cpuShares: {
    kind: "v",
    flag: "--cpu-shares",
    type: "text",
    def: "",
    en: "Relative CPU weight (default 1024).",
    kh: "ទម្ងន់ CPU ទាក់ទង (លំនាំដើម 1024)។",
  },
  name: {
    kind: "v",
    flag: "--name",
    type: "text",
    def: "",
    en: "Container name.",
    kh: "ឈ្មោះ container។",
    check: (v) => (v === "" || NAME.test(v) ? null : "names may contain letters, digits, _ . - only"),
  },
  publish: {
    kind: "m",
    flag: "--publish",
    type: "textarea",
    def: "",
    en: "Port mappings, one per line ([ip:]host:container[/proto]).",
    kh: "ការផ្គូផ្គងច្រក មួយក្នុងមួយបន្ទាត់ ([ip:]host:container[/proto])។",
    check: port,
  },
  volume: {
    kind: "m",
    flag: "--volume",
    type: "textarea",
    def: "",
    en: "Volumes and bind mounts, one per line (source:target[:ro]).",
    kh: "volume និង bind mount មួយក្នុងមួយបន្ទាត់ (source:target[:ro])។",
    check: vol,
  },
  network: {
    kind: "v",
    flag: "--network",
    type: "text",
    def: "",
    en: "Network to connect to (bridge, host, none or a user-defined network).",
    kh: "បណ្តាញដែលត្រូវភ្ជាប់ (bridge host none ឬបណ្តាញកំណត់ដោយអ្នកប្រើ)។",
  },
  restart: {
    kind: "v",
    flag: "--restart",
    type: "select",
    values: ["", "no", "always", "unless-stopped", "on-failure"],
    def: "unless-stopped",
    en: "Restart policy.",
    kh: "គោលនយោបាយចាប់ផ្តើមឡើងវិញ។",
  },
  rm: {
    kind: "b",
    flag: "--rm",
    def: false,
    en: "Remove the container when it exits (its writable layer is deleted).",
    kh: "លុប container ពេលវាចេញ (ស្រទាប់សរសេរបានរបស់វាត្រូវបានលុប)។",
  },
  readOnly: {
    kind: "b",
    flag: "--read-only",
    def: false,
    en: "Mount the root filesystem read-only.",
    kh: "ម៉ោនប្រព័ន្ធឯកសារ root ជា read-only។",
  },
  server: {
    kind: "p",
    type: "text",
    def: "",
    en: "Registry host (empty: Docker Hub), for example ghcr.io or registry.example.com:5000.",
    kh: "ម៉ាស៊ីន registry (ទទេ៖ Docker Hub) ឧទាហរណ៍ ghcr.io ឬ registry.example.com:5000។",
  },
};

export interface CmdDef {
  kh: string;
  /** Words after docker, for example ["container", "stop"] or ["system", "df"]. */
  sub: string[];
  what: Pair;
  use: Pair;
  /** Option names from the catalog in output order; positionals (kind p) come after the flags, kind rest last. */
  opts: string[];
  /** Per-tool overrides of the catalog (defaults, text). */
  over?: Record<string, Partial<COpt>>;
  /** Options that are not in the shared catalog. */
  extra?: Record<string, COpt>;
  /** Extra limit sentence. */
  lim?: Pair;
  samples: readonly [Sample, Sample];
  rel: string[];
  refs: string[];
  /** Notes and a read-only command to run first, computed from the values. */
  notes?: (v: Record<string, string | boolean>, words: string[]) => string[];
  preview?: (v: Record<string, string | boolean>) => string[];
  sensitive?: boolean;
  danger?: boolean;
}

const cof = (def: CmdDef, n: string): COpt => ({ ...(def.extra?.[n] ?? CAT[n]), ...(def.over?.[n] ?? {}) }) as COpt;
const COMMENT: Record<Shell, string> = { bash: "#", powershell: "#", cmd: "REM" };
export const comment = (s: Shell, t: string): string => `${COMMENT[s]} ${t}`;

/** Reads the values of the listed options from Opts and validates them. */
function values(def: CmdDef, o: Opts, warns: string[]): Record<string, string | boolean> {
  const v: Record<string, string | boolean> = {};
  for (const n of def.opts) {
    const c = cof(def, n);
    if (c.kind === "b") v[n] = o.bool(n, c.def === true);
    else {
      const raw = (o.str(n, typeof c.def === "string" ? c.def : "", false, null, 20_000) ?? "").trim();
      const items =
        c.kind === "m"
          ? raw
              .split("\n")
              .map((x) => x.trim())
              .filter(Boolean)
          : [raw];
      for (const it of items) {
        const e = it === "" ? null : (c.check?.(it) ?? null);
        if (e) fail("badInput", { message: `${n}: ${e}` });
      }
      if (c.kind === "p" && raw === "" && c.def !== "") fail("emptyInput", { name: n });
      if (c.kind === "m" && (c.flag === "--env" || c.flag === "--build-arg")) {
        const safe = items.map((it) => {
          const i = it.indexOf("=");
          if (i > 0 && isSecretName(it.slice(0, i)) && it.slice(i + 1) !== "") {
            warns.push(
              `${it.slice(0, i)}: the value was removed; the command passes ${it.slice(0, i)} from your shell environment instead (export it first), so the secret is not stored in shell history or the file`,
            );
            return it.slice(0, i);
          }
          return it;
        });
        v[n] = safe.join("\n");
        continue;
      }
      v[n] = raw;
    }
  }
  return v;
}

export function commandWordsOf(def: CmdDef, v: Record<string, string | boolean>): string[] {
  const w = ["docker", ...def.sub];
  const pos: string[] = [];
  let rest: string[] = [];
  for (const n of def.opts) {
    const c = cof(def, n);
    const val = v[n];
    if (c.kind === "b") {
      if (c.negate ? val === false : val === true) w.push(c.negate ? "--human=false" : (c.flag as string));
    } else if (c.kind === "v") {
      if (val !== "") w.push(c.flag as string, String(val));
    } else if (c.kind === "m") {
      for (const x of String(val)
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean))
        w.push(c.flag as string, x);
    } else if (c.kind === "p") {
      if (String(val) !== "")
        pos.push(
          ...String(val)
            .split(/[\s,]+/)
            .filter(Boolean)
            .map((x) => x),
        );
    } else if (c.kind === "rest") {
      rest =
        String(val) === ""
          ? []
          : (String(val)
              .match(/"[^"]*"|'[^']*'|\S+/g)
              ?.map((x) => x.replace(/^(["'])(.*)\1$/, "$2")) ?? []);
    }
  }
  return [...w, ...pos, ...rest];
}

/** Builds a DockerTool from a declarative definition. */
export function cmdTool(def: CmdDef): DockerTool {
  const subName = def.sub.join(" ");
  const opts: DockerOption[] = def.opts.map((n) => {
    const c = cof(def, n);
    const t = c.kind === "b" ? "boolean" : c.type === "select" ? "select" : c.type === "textarea" || c.kind === "m" ? "textarea" : "text";
    return {
      name: n,
      type: t,
      default: c.def,
      desc: [c.en, c.kh],
      ...(c.type === "select" ? { options: (c.values ?? []).map((value) => ({ value })) } : {}),
    } as DockerOption;
  });
  const danger = def.danger === true;
  return mk({
    kh: def.kh,
    ov: [
      `Generates the docker ${subName} command: ${def.what[0]}. Pick bash, PowerShell or cmd quoting; risky options are flagged in comment lines.`,
      `បង្កើតពាក្យបញ្ជា docker ${subName}៖ ${def.what[1]}។ ជ្រើសរើសការដាក់សញ្ញាសម្រង់សម្រាប់ bash PowerShell ឬ cmd ហើយជម្រើសគ្រោះថ្នាក់ត្រូវបានសម្គាល់ក្នុងបន្ទាត់មតិយោបល់។`,
    ],
    use: def.use,
    lim: limit(
      `The command is only generated: it is never run here, and names, ids and image references are not checked against your Docker host. ${danger ? "Review the read-only preview command first; the command never adds a force flag on its own." : ""}${def.lim ? ` ${def.lim[0]}` : ""}`,
      `ពាក្យបញ្ជាត្រូវបានបង្កើតតែប៉ុណ្ណោះ វាមិនត្រូវបានដំណើរការទីនេះទេ ហើយឈ្មោះ លេខសម្គាល់ និងឯកសារយោងរូបភាពមិនត្រូវបានពិនិត្យនឹងម៉ាស៊ីន Docker របស់អ្នកទេ។ ${danger ? "សូមពិនិត្យពាក្យបញ្ជាមើលជាមុនដែលបានតែអាន៖ ពាក្យបញ្ជាមិនបន្ថែមទង់បង្ខំដោយខ្លួនឯងទេ។" : ""}${def.lim ? ` ${def.lim[1]}` : ""}`,
    ),
    input: false,
    opts: [O.shell, O.multiline, ...opts],
    s: def.samples,
    rel: def.rel,
    refs: def.refs,
    sensitive: def.sensitive,
    run: (o) => {
      const shell = o.choice("shell", ["bash", "powershell", "cmd"] as const, "bash");
      const warns: string[] = [];
      const v = values(def, o, warns);
      const words = commandWordsOf(def, v);
      const lines: string[] = [];
      const pre = def.preview?.(v) ?? [];
      if (danger || pre.length > 0) {
        lines.push(comment(shell, "WARNING: this command changes or removes things. Read-only preview first (run it and check the list):"));
        for (const p of pre) lines.push(p);
        lines.push("");
      }
      for (const n of [...warns, ...(def.notes?.(v, words) ?? [])]) lines.push(comment(shell, n));
      lines.push(joinCommand(words, shell, o.bool("multiline", true)));
      return out(
        lines.join("\n"),
        shell === "bash" ? "docker-command.sh" : shell === "powershell" ? "docker-command.ps1" : "docker-command.cmd",
        { shell, words: words.length },
      );
    },
  });
}
