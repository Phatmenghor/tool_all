/* Shared Docker Swarm service model: validated options, `docker service create/update` flags and the matching Compose deploy section. */
import type { Opts } from "../../shared/opts";
import { ident, image, invalid, items, nu, se, ta, tx, type DockerOption } from "./c-kit";
import type { Json } from "./compose";
import { isSecretName } from "./docker-common";
import { psq, shq, wrapCmd, type Flavor } from "./c-script";

export interface Svc {
  name: string;
  image: string;
  global: boolean;
  replicas: number;
  ports: { published: number; target: number; proto: string }[];
  publishMode: "ingress" | "host";
  networks: string[];
  constraints: string[];
  prefer: string;
  limitCpu: string;
  limitMem: string;
  reserveCpu: string;
  reserveMem: string;
  health: string;
  parallelism: number;
  delay: string;
  failure: "pause" | "continue" | "rollback";
  order: "stop-first" | "start-first";
  restart: "none" | "on-failure" | "any";
  secrets: string[];
  configs: string[];
  env: string[];
  mounts: string[];
}

const CONSTRAINT =
  /^(node\.(id|hostname|role|platform\.os|platform\.arch)|node\.labels\.[A-Za-z0-9_.-]+|engine\.labels\.[A-Za-z0-9_.-]+)\s*(==|!=)\s*[A-Za-z0-9_.:/-]+$/;
export const constraint = (c: string): string => {
  const s = c.trim().replace(/\s+/g, "");
  if (!CONSTRAINT.test(s)) invalid(`constraint: ${c.slice(0, 50)}`);
  return s;
};
const DUR = /^\d{1,4}(ns|us|ms|s|m|h)$/;
const dur = (v: string, what: string) => (DUR.test(v) ? v : invalid(`${what}: ${v.slice(0, 20)}`));
const CPU = /^\d{1,3}(\.\d{1,2})?$/;
const MEM = /^\d{1,6}[bkmgBKMG]$/;

export const serviceOptions: DockerOption[] = [
  tx("name", "web", "Service name.", "ឈ្មោះ service។"),
  tx("image", "nginx:1.27-alpine", "Image with a version tag.", "image ជាមួយ tag កំណែ។"),
  se(
    "mode",
    ["replicated", "global"],
    "replicated",
    "Replicated (N copies) or global (one per node).",
    "replicated (N ច្បាប់ចម្លង) ឬ global (មួយក្នុងមួយ node)។",
  ),
  nu("replicas", 3, 0, 1000, "Replicas (replicated mode).", "ចំនួន replica (របៀប replicated)។"),
  tx(
    "ports",
    "8080:80",
    "Published ports published:target[/proto], comma separated.",
    "ច្រកដែលបោះពុម្ព published:target[/proto] បំបែកដោយសញ្ញាក្បៀស។",
  ),
  se(
    "publishMode",
    ["ingress", "host"],
    "ingress",
    "ingress = routing mesh on every node; host = only nodes that run a task.",
    "ingress = routing mesh លើគ្រប់ node៖ host = តែ node ដែលដំណើរការ task។",
  ),
  tx("network", "", "Overlay network name(s), comma separated.", "ឈ្មោះបណ្តាញ overlay បំបែកដោយសញ្ញាក្បៀស។"),
  ta(
    "constraints",
    "Placement constraints, one per line: node.role==worker, node.labels.zone==a",
    "ការកំណត់ទីតាំង មួយក្នុងមួយបន្ទាត់៖ node.role==worker, node.labels.zone==a",
  ),
  tx("spread", "", "Spread tasks over a label, for example node.labels.zone.", "ចែកចាយ task តាម label ឧទាហរណ៍ node.labels.zone។"),
  tx("limitCpu", "", "CPU limit, for example 0.5.", "ដែនកំណត់ CPU ឧទាហរណ៍ 0.5។"),
  tx("limitMemory", "", "Memory limit, for example 256M.", "ដែនកំណត់អង្គចងចាំ ឧទាហរណ៍ 256M។"),
  tx("reserveCpu", "", "CPU reservation (used for scheduling).", "ការកក់ CPU (ប្រើសម្រាប់កំណត់កាលវិភាគ)។"),
  tx("reserveMemory", "", "Memory reservation (used for scheduling).", "ការកក់អង្គចងចាំ (ប្រើសម្រាប់កំណត់កាលវិភាគ)។"),
  tx(
    "healthCmd",
    "",
    "Health check command run in the container, for example curl -fsS http://localhost/ || exit 1.",
    "ពាក្យបញ្ជា health check ដែលដំណើរការក្នុង container ឧទាហរណ៍ curl -fsS http://localhost/ || exit 1។",
  ),
  nu("parallelism", 1, 0, 100, "Tasks updated at once during a rolling update (0 = all).", "task ដែលធ្វើបច្ចុប្បន្នភាពក្នុងពេលតែមួយ (0 = ទាំងអស់)។"),
  tx("delay", "10s", "Delay between update batches.", "ការពន្យារពេលរវាងបាច់ធ្វើបច្ចុប្បន្នភាព។"),
  se(
    "failureAction",
    ["pause", "continue", "rollback"],
    "rollback",
    "What to do when an updated task fails.",
    "អ្វីដែលត្រូវធ្វើពេល task ដែលបានធ្វើបច្ចុប្បន្នភាពបរាជ័យ។",
  ),
  se(
    "order",
    ["stop-first", "start-first"],
    "start-first",
    "start-first keeps capacity during an update (needs spare resources).",
    "start-first រក្សាសមត្ថភាពពេលធ្វើបច្ចុប្បន្នភាព (ត្រូវការធនធានបម្រុង)។",
  ),
  se("restartCondition", ["any", "on-failure", "none"], "any", "Task restart condition.", "លក្ខខណ្ឌចាប់ផ្តើម task ឡើងវិញ។"),
  ta(
    "secrets",
    "Existing swarm secret names to mount (read at /run/secrets/NAME), one per line.",
    "ឈ្មោះ secret swarm ដែលមានដែលត្រូវ mount (អានលើ /run/secrets/NAME) មួយក្នុងមួយបន្ទាត់។",
  ),
  ta("configs", "Existing swarm config names to mount, one per line.", "ឈ្មោះ config swarm ដែលមានដែលត្រូវ mount មួយក្នុងមួយបន្ទាត់។"),
  ta(
    "env",
    "Non-secret environment variables KEY=VALUE, one per line (secrets belong in swarm secrets).",
    "អថេរបរិស្ថានមិនសម្ងាត់ KEY=VALUE មួយក្នុងមួយបន្ទាត់ (secret ត្រូវនៅក្នុង swarm secrets)។",
  ),
  ta("mounts", "Volumes source:target[:ro], one per line.", "volume source:target[:ro] មួយក្នុងមួយបន្ទាត់។"),
];

export function readService(o: Opts): Svc {
  const ports = items(o.str("ports", "")!, 30).map((p) => {
    const m = /^(\d{1,5}):(\d{1,5})(?:\/(tcp|udp|sctp))?$/.exec(p);
    if (!m || +m[1] > 65535 || +m[2] > 65535 || +m[1] < 1 || +m[2] < 1) invalid(`port: ${p.slice(0, 30)}`);
    return { published: +m![1], target: +m![2], proto: m![3] ?? "tcp" };
  });
  const lc = o.str("limitCpu", "")!;
  const rc = o.str("reserveCpu", "")!;
  const lm = o.str("limitMemory", "")!;
  const rm = o.str("reserveMemory", "")!;
  for (const c of [lc, rc]) if (c && !CPU.test(c)) invalid(`cpu: ${c.slice(0, 10)}`);
  for (const m of [lm, rm]) if (m && !MEM.test(m)) invalid(`memory: ${m.slice(0, 10)}`);
  const health = o.str("healthCmd", "")!;
  if (health.length > 300 || /[\r\n\0]/.test(health)) invalid("healthCmd");
  const env = o
    .str("env", "")!
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(l);
      if (!m || /[\0]/.test(l) || l.length > 500) invalid(`env: ${l.slice(0, 20)}`);
      if (isSecretName(m![1])) invalid(`env ${m![1]} looks like a secret: use a swarm secret`);
      return l;
    });
  const mounts = items(o.str("mounts", "")!.replace(/\r?\n/g, ","), 30).map((v) => {
    if (!/^[A-Za-z0-9_./-]+:\/[A-Za-z0-9_./-]*(:ro)?$/.test(v)) invalid(`mount: ${v.slice(0, 40)}`);
    return v;
  });
  const spread = o.str("spread", "")!.trim();
  if (spread && !/^(node|engine)\.labels\.[A-Za-z0-9_.-]+$/.test(spread)) invalid("spread");
  return {
    name: ident(o.str("name", "web")!, "name"),
    image: image(o.str("image", "nginx:1.27-alpine")!),
    global: o.str("mode", "replicated", false, ["replicated", "global"]) === "global",
    replicas: o.int("replicas", 3, 0, 1000),
    ports,
    publishMode: o.str("publishMode", "ingress", false, ["ingress", "host"]) as Svc["publishMode"],
    networks: items(o.str("network", "")!, 10).map((n) => ident(n, "network")),
    constraints: o
      .str("constraints", "")!
      .split(/\r?\n|,/)
      .map((c) => c.trim())
      .filter(Boolean)
      .map(constraint),
    prefer: spread,
    limitCpu: lc,
    limitMem: lm,
    reserveCpu: rc,
    reserveMem: rm,
    health,
    parallelism: o.int("parallelism", 1, 0, 100),
    delay: dur(o.str("delay", "10s")!, "delay"),
    failure: o.str("failureAction", "rollback", false, ["pause", "continue", "rollback"]) as Svc["failure"],
    order: o.str("order", "start-first", false, ["stop-first", "start-first"]) as Svc["order"],
    restart: o.str("restartCondition", "any", false, ["any", "on-failure", "none"]) as Svc["restart"],
    secrets: items(o.str("secrets", "")!, 30).map((s) => ident(s, "secret")),
    configs: items(o.str("configs", "")!, 30).map((s) => ident(s, "config")),
    env,
    mounts,
  };
}

/** Flags shared by create and update (`verb` selects the add/remove spelling). */
export function serviceFlags(s: Svc, f: Flavor, verb: "create" | "update"): string[] {
  const q = f === "bash" ? shq : psq;
  const add = verb === "update" ? "-add" : "";
  const p: string[] = [];
  const kv = (flag: string, v: string) => p.push(`${flag} ${q(v)}`);
  if (verb === "create") {
    kv("--name", s.name);
    if (s.global) p.push("--mode global");
    else kv("--replicas", String(s.replicas));
  }
  for (const x of s.ports) kv(`--publish${add}`, `published=${x.published},target=${x.target},protocol=${x.proto},mode=${s.publishMode}`);
  for (const n of s.networks) kv(`--network${add}`, n);
  for (const c of s.constraints) kv(`--constraint${add}`, c);
  if (s.prefer) kv(`--placement-pref${add}`, `spread=${s.prefer}`);
  if (s.limitCpu) kv("--limit-cpu", s.limitCpu);
  if (s.limitMem) kv("--limit-memory", s.limitMem);
  if (s.reserveCpu) kv("--reserve-cpu", s.reserveCpu);
  if (s.reserveMem) kv("--reserve-memory", s.reserveMem);
  if (s.health) {
    kv("--health-cmd", s.health);
    p.push("--health-interval 30s", "--health-timeout 5s", "--health-retries 3", "--health-start-period 20s");
  }
  p.push(
    `--update-parallelism ${s.parallelism}`,
    `--update-delay ${s.delay}`,
    `--update-failure-action ${s.failure}`,
    `--update-order ${s.order}`,
    "--rollback-parallelism 1",
    "--rollback-order stop-first",
  );
  if (verb === "create") p.push(`--restart-condition ${s.restart}`);
  for (const x of s.secrets) kv(`--secret${add}`, `source=${x},target=${x},mode=0400`);
  for (const x of s.configs) kv(`--config${add}`, `source=${x},target=/${x}`);
  for (const x of s.env) kv(`--env${add}`, x);
  for (const m of s.mounts) {
    const [src, dst, ro] = m.split(":");
    kv(`--mount${add}`, `type=volume,source=${src},target=${dst}${ro ? ",readonly" : ""}`);
  }
  return p;
}

export const serviceCommand = (s: Svc, f: Flavor, verb: "create" | "update", lead: string[], tail: string[]): string =>
  wrapCmd([...lead, ...serviceFlags(s, f, verb), ...tail], f);

/** The same model as a Compose `deploy` section plus service-level keys (Compose Specification, used by docker stack deploy). */
export function serviceCompose(s: Svc): Json {
  const deploy: Json = {
    mode: s.global ? "global" : "replicated",
    ...(s.global ? {} : { replicas: s.replicas }),
    ...(s.limitCpu || s.limitMem || s.reserveCpu || s.reserveMem
      ? {
          resources: {
            ...(s.limitCpu || s.limitMem
              ? { limits: { ...(s.limitCpu ? { cpus: s.limitCpu } : {}), ...(s.limitMem ? { memory: s.limitMem } : {}) } }
              : {}),
            ...(s.reserveCpu || s.reserveMem
              ? { reservations: { ...(s.reserveCpu ? { cpus: s.reserveCpu } : {}), ...(s.reserveMem ? { memory: s.reserveMem } : {}) } }
              : {}),
          },
        }
      : {}),
    restart_policy: { condition: s.restart, delay: "5s", max_attempts: 3, window: "120s" },
    update_config: { parallelism: s.parallelism, delay: s.delay, failure_action: s.failure, order: s.order },
    rollback_config: { parallelism: 1, order: "stop-first" },
    ...(s.constraints.length || s.prefer
      ? {
          placement: {
            ...(s.constraints.length ? { constraints: s.constraints } : {}),
            ...(s.prefer ? { preferences: [{ spread: s.prefer }] } : {}),
          },
        }
      : {}),
  };
  return {
    image: s.image,
    ...(s.ports.length
      ? { ports: s.ports.map((x) => ({ target: x.target, published: x.published, protocol: x.proto, mode: s.publishMode })) }
      : {}),
    ...(s.networks.length ? { networks: s.networks } : {}),
    ...(s.env.length
      ? { environment: Object.fromEntries(s.env.map((e) => [e.slice(0, e.indexOf("=")), e.slice(e.indexOf("=") + 1)])) }
      : {}),
    ...(s.health
      ? { healthcheck: { test: ["CMD-SHELL", s.health], interval: "30s", timeout: "5s", retries: 3, start_period: "20s" } }
      : {}),
    ...(s.secrets.length ? { secrets: s.secrets } : {}),
    ...(s.configs.length ? { configs: s.configs } : {}),
    ...(s.mounts.length ? { volumes: s.mounts } : {}),
    deploy,
  };
}
