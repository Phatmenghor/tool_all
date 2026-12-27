/* `docker run` model: parse a command into a structured spec, write it back as words, and convert it to and from a Compose service. Nothing is executed. */
import { commandWords, tokenize, isObj, memoryFlag, parseDuration, parseSize, splitKv, str, type Json, type Shell } from "./docker-common";
import { parseDockerWords } from "./cli-flags";

export interface RunSpec {
  image: string;
  command: string[];
  name: string;
  detach: boolean;
  interactive: boolean;
  tty: boolean;
  rm: boolean;
  init: boolean;
  privileged: boolean;
  readOnly: boolean;
  user: string;
  workdir: string;
  hostname: string;
  restart: string;
  network: string;
  platform: string;
  pull: string;
  entrypoint: string;
  memory: string;
  memoryReservation: string;
  cpus: string;
  pidsLimit: string;
  shmSize: string;
  stopSignal: string;
  stopTimeout: string;
  publish: string[];
  env: string[];
  envFile: string[];
  volume: string[];
  mount: string[];
  tmpfs: string[];
  label: string[];
  capAdd: string[];
  capDrop: string[];
  securityOpt: string[];
  device: string[];
  dns: string[];
  addHost: string[];
  link: string[];
  ulimit: string[];
  sysctl: string[];
  groupAdd: string[];
  expose: string[];
  logDriver: string;
  logOpt: string[];
  healthCmd: string;
  healthInterval: string;
  healthTimeout: string;
  healthRetries: string;
  healthStartPeriod: string;
  noHealthcheck: boolean;
  networkAlias: string[];
  /** Flags the model does not map (kept verbatim so nothing is silently lost). */
  extra: string[];
  warnings: string[];
}

export const emptyRun = (): RunSpec => ({
  image: "",
  command: [],
  name: "",
  detach: false,
  interactive: false,
  tty: false,
  rm: false,
  init: false,
  privileged: false,
  readOnly: false,
  user: "",
  workdir: "",
  hostname: "",
  restart: "",
  network: "",
  platform: "",
  pull: "",
  entrypoint: "",
  memory: "",
  memoryReservation: "",
  cpus: "",
  pidsLimit: "",
  shmSize: "",
  stopSignal: "",
  stopTimeout: "",
  publish: [],
  env: [],
  envFile: [],
  volume: [],
  mount: [],
  tmpfs: [],
  label: [],
  capAdd: [],
  capDrop: [],
  securityOpt: [],
  device: [],
  dns: [],
  addHost: [],
  link: [],
  ulimit: [],
  sysctl: [],
  groupAdd: [],
  expose: [],
  logDriver: "",
  logOpt: [],
  healthCmd: "",
  healthInterval: "",
  healthTimeout: "",
  healthRetries: "",
  healthStartPeriod: "",
  noHealthcheck: false,
  networkAlias: [],
  extra: [],
  warnings: [],
});

const LISTS: Record<string, keyof RunSpec> = {
  publish: "publish",
  env: "env",
  "env-file": "envFile",
  volume: "volume",
  mount: "mount",
  tmpfs: "tmpfs",
  label: "label",
  "cap-add": "capAdd",
  "cap-drop": "capDrop",
  "security-opt": "securityOpt",
  device: "device",
  dns: "dns",
  "add-host": "addHost",
  link: "link",
  ulimit: "ulimit",
  sysctl: "sysctl",
  "group-add": "groupAdd",
  expose: "expose",
  "log-opt": "logOpt",
  "network-alias": "networkAlias",
};
const SCALARS: Record<string, keyof RunSpec> = {
  name: "name",
  user: "user",
  workdir: "workdir",
  hostname: "hostname",
  restart: "restart",
  network: "network",
  platform: "platform",
  pull: "pull",
  entrypoint: "entrypoint",
  memory: "memory",
  "memory-reservation": "memoryReservation",
  cpus: "cpus",
  "pids-limit": "pidsLimit",
  "shm-size": "shmSize",
  "stop-signal": "stopSignal",
  "stop-timeout": "stopTimeout",
  "log-driver": "logDriver",
  "health-cmd": "healthCmd",
  "health-interval": "healthInterval",
  "health-timeout": "healthTimeout",
  "health-retries": "healthRetries",
  "health-start-period": "healthStartPeriod",
};
const BOOLS: Record<string, keyof RunSpec> = {
  detach: "detach",
  interactive: "interactive",
  tty: "tty",
  rm: "rm",
  init: "init",
  privileged: "privileged",
  "read-only": "readOnly",
  "no-healthcheck": "noHealthcheck",
};

/** Parses `docker run ...` (also `docker container run`, `create`, and a leading sudo). */
export function parseRun(text: string, shell: Shell = "bash"): RunSpec {
  return runFromWords(commandWords(text, shell));
}

/** Splits text into the word lists of its commands (one per line; continuation lines are joined). */
export function splitCommands(text: string, shell: Shell = "bash"): string[][] {
  const groups: string[][] = [[]];
  for (const w of tokenize(text, shell)) {
    if (w === "\n") groups.push([]);
    else groups[groups.length - 1].push(w);
  }
  return groups.filter((g) => g.length > 0);
}

export function runFromWords(words: readonly string[]): RunSpec {
  const p = parseDockerWords(words);
  const r = emptyRun();
  r.warnings.push(...p.warnings);
  if (p.sub !== "run" && p.sub !== "create") r.warnings.push(`this is docker ${p.sub || "(nothing)"}, not docker run`);
  for (const f of p.flags) {
    const name = f.name;
    if (Object.hasOwn(BOOLS, name)) (r[BOOLS[name]] as boolean) = f.value === undefined || f.value === "true";
    else if (Object.hasOwn(LISTS, name)) (r[LISTS[name]] as string[]).push(f.value ?? "");
    else if (Object.hasOwn(SCALARS, name)) (r[SCALARS[name]] as string) = f.value ?? "";
    else if (name === "publish-all") r.extra.push("-P");
    else r.extra.push(f.raw + (f.value !== undefined && !f.raw.includes("=") && f.known ? ` ${f.value}` : ""));
  }
  r.image = p.args[0] ?? "";
  r.command = p.args.slice(1);
  if (r.image === "") r.warnings.push("no image found in the command");
  return r;
}

/** Writes the spec as docker run words, flags in a stable order. */
export function runWords(s: RunSpec, sub = "run"): string[] {
  const w = ["docker", sub];
  const flag = (n: string, v?: string): void => {
    w.push(`--${n}${v === undefined ? "" : `=${v}`}`);
  };
  const val = (n: string, v: string): void => {
    if (v !== "") w.push(`--${n}`, v);
  };
  if (s.detach) w.push("-d");
  if (s.interactive && s.tty) w.push("-it");
  else {
    if (s.interactive) w.push("-i");
    if (s.tty) w.push("-t");
  }
  if (s.rm) w.push("--rm");
  if (s.init) w.push("--init");
  if (s.privileged) w.push("--privileged");
  if (s.readOnly) w.push("--read-only");
  val("name", s.name);
  val("hostname", s.hostname);
  val("user", s.user);
  val("workdir", s.workdir);
  val("restart", s.restart);
  val("network", s.network);
  for (const a of s.networkAlias) val("network-alias", a);
  val("platform", s.platform);
  val("pull", s.pull);
  val("entrypoint", s.entrypoint);
  for (const p of s.publish) val("publish", p);
  for (const p of s.expose) val("expose", p);
  for (const e of s.env) val("env", e);
  for (const e of s.envFile) val("env-file", e);
  for (const v of s.volume) val("volume", v);
  for (const v of s.mount) val("mount", v);
  for (const v of s.tmpfs) val("tmpfs", v);
  for (const l of s.label) val("label", l);
  for (const c of s.capDrop) val("cap-drop", c);
  for (const c of s.capAdd) val("cap-add", c);
  for (const c of s.securityOpt) val("security-opt", c);
  for (const d of s.device) val("device", d);
  for (const d of s.dns) val("dns", d);
  for (const d of s.addHost) val("add-host", d);
  for (const d of s.link) val("link", d);
  for (const d of s.ulimit) val("ulimit", d);
  for (const d of s.sysctl) val("sysctl", d);
  for (const d of s.groupAdd) val("group-add", d);
  val("memory", s.memory);
  val("memory-reservation", s.memoryReservation);
  val("cpus", s.cpus);
  val("pids-limit", s.pidsLimit);
  val("shm-size", s.shmSize);
  val("stop-signal", s.stopSignal);
  val("stop-timeout", s.stopTimeout);
  val("log-driver", s.logDriver);
  for (const d of s.logOpt) val("log-opt", d);
  val("health-cmd", s.healthCmd);
  val("health-interval", s.healthInterval);
  val("health-timeout", s.healthTimeout);
  val("health-retries", s.healthRetries);
  val("health-start-period", s.healthStartPeriod);
  if (s.noHealthcheck) flag("no-healthcheck");
  for (const e of s.extra) w.push(...e.split(" "));
  w.push(s.image, ...s.command);
  return w;
}

// ------------------------------------------------------------------------------------------------- run -> compose
const kvList = (xs: readonly string[]): Json => Object.fromEntries(xs.map((x) => splitKv(x)).map(([k, v]) => [k, v ?? ""]));
const dur = (s: string): string => s;

export interface ComposeFromRun {
  service: Json;
  name: string;
  volumes: string[];
  networks: string[];
  notes: string[];
}
/** Converts a run spec into a compose service plus the named volumes and external networks it needs. */
export function runToService(s: RunSpec, fallbackName = "app"): ComposeFromRun {
  const svc: Json = {};
  const notes: string[] = [];
  const name = s.name !== "" ? s.name : fallbackName;
  svc.image = s.image;
  if (s.name !== "") svc.container_name = s.name;
  if (s.platform) svc.platform = s.platform;
  if (s.pull) svc.pull_policy = s.pull === "missing" ? "missing" : s.pull;
  if (s.entrypoint) svc.entrypoint = s.entrypoint.includes(" ") ? s.entrypoint.split(" ") : s.entrypoint;
  if (s.command.length > 0) svc.command = s.command;
  if (s.user) svc.user = s.user;
  if (s.workdir) svc.working_dir = s.workdir;
  if (s.hostname) svc.hostname = s.hostname;
  if (s.init) svc.init = true;
  if (s.privileged) svc.privileged = true;
  if (s.readOnly) svc.read_only = true;
  if (s.tty) svc.tty = true;
  if (s.interactive) svc.stdin_open = true;
  if (s.restart) svc.restart = s.restart;
  if (s.env.length > 0) {
    const bare = s.env.filter((e) => !e.includes("="));
    svc.environment = bare.length === 0 ? kvList(s.env) : s.env;
    if (bare.length > 0) notes.push("environment entries without = are copied from the shell that runs docker compose");
  }
  if (s.envFile.length > 0) svc.env_file = s.envFile;
  if (s.publish.length > 0) svc.ports = s.publish;
  if (s.expose.length > 0) svc.expose = s.expose;
  const volumes = [...s.volume];
  const named: string[] = [];
  for (const v of s.volume) {
    const src = v.split(":")[0];
    if (src !== "" && !/^[./~]|^[A-Za-z]:[\\/]|^\//.test(src)) named.push(src);
  }
  for (const m of s.mount) {
    const kv = kvList(m.split(","));
    const type = str(kv.type, "volume");
    const target = str(kv.target ?? kv.destination ?? kv.dst);
    const source = str(kv.source ?? kv.src);
    if (type === "tmpfs") {
      if (svc.tmpfs) (svc.tmpfs as string[]).push(target);
      else svc.tmpfs = [target];
    } else if (target !== "") {
      volumes.push(`${source ? `${source}:` : ""}${target}${"readonly" in kv || "ro" in kv ? ":ro" : ""}`);
      if (type === "volume" && source !== "") named.push(source);
    }
  }
  if (volumes.length > 0) svc.volumes = volumes;
  if (s.tmpfs.length > 0) svc.tmpfs = [...((svc.tmpfs as string[] | undefined) ?? []), ...s.tmpfs];
  if (s.label.length > 0) svc.labels = kvList(s.label);
  if (s.capAdd.length > 0) svc.cap_add = s.capAdd;
  if (s.capDrop.length > 0) svc.cap_drop = s.capDrop;
  if (s.securityOpt.length > 0) svc.security_opt = s.securityOpt;
  if (s.device.length > 0) svc.devices = s.device;
  if (s.dns.length > 0) svc.dns = s.dns;
  if (s.addHost.length > 0) svc.extra_hosts = s.addHost;
  if (s.link.length > 0) svc.links = s.link;
  if (s.groupAdd.length > 0) svc.group_add = s.groupAdd;
  if (s.sysctl.length > 0) svc.sysctls = kvList(s.sysctl);
  if (s.ulimit.length > 0)
    svc.ulimits = Object.fromEntries(
      s.ulimit.map((u) => {
        const [k, v = ""] = splitKv(u);
        const [soft, hard] = v.split(":");
        return [k, hard === undefined ? Number(soft) : { soft: Number(soft), hard: Number(hard) }];
      }),
    );
  if (s.memory) svc.mem_limit = s.memory;
  if (s.memoryReservation) svc.mem_reservation = s.memoryReservation;
  if (s.cpus) svc.cpus = Number(s.cpus);
  if (s.pidsLimit) svc.pids_limit = Number(s.pidsLimit);
  if (s.shmSize) svc.shm_size = s.shmSize;
  if (s.stopSignal) svc.stop_signal = s.stopSignal;
  if (s.stopTimeout) svc.stop_grace_period = `${s.stopTimeout}s`;
  if (s.logDriver || s.logOpt.length > 0)
    svc.logging = { ...(s.logDriver ? { driver: s.logDriver } : {}), ...(s.logOpt.length > 0 ? { options: kvList(s.logOpt) } : {}) };
  if (s.noHealthcheck) svc.healthcheck = { disable: true };
  else if (s.healthCmd) {
    svc.healthcheck = {
      test: ["CMD-SHELL", s.healthCmd],
      ...(s.healthInterval ? { interval: dur(s.healthInterval) } : {}),
      ...(s.healthTimeout ? { timeout: dur(s.healthTimeout) } : {}),
      ...(s.healthRetries ? { retries: Number(s.healthRetries) } : {}),
      ...(s.healthStartPeriod ? { start_period: dur(s.healthStartPeriod) } : {}),
    };
  }
  const nets: string[] = [];
  if (s.network === "host" || s.network === "none" || s.network.startsWith("container:")) svc.network_mode = s.network;
  else if (s.network !== "" && s.network !== "bridge" && s.network !== "default") {
    nets.push(s.network);
    svc.networks = s.networkAlias.length > 0 ? { [s.network]: { aliases: s.networkAlias } } : [s.network];
  }
  if (s.rm) notes.push("--rm has no compose equivalent: use docker compose run --rm for one-off containers");
  if (s.detach) notes.push("-d is chosen when you start the stack: docker compose up -d");
  for (const e of s.extra) notes.push(`flag not converted: ${e.split(" ")[0]}`);
  return { service: svc, name, volumes: [...new Set(named)], networks: nets, notes };
}

/** Builds a complete compose document from run specs. */
export function runsToCompose(specs: readonly RunSpec[]): { compose: Json; notes: string[] } {
  const services: Json = {};
  const vols = new Set<string>();
  const nets = new Set<string>();
  const notes: string[] = [];
  specs.forEach((s, i) => {
    const r = runToService(s, specs.length === 1 ? "app" : `app${i + 1}`);
    let n = r.name.replace(/[^A-Za-z0-9_.-]/g, "-");
    while (Object.hasOwn(services, n)) n += "-2";
    services[n] = r.service;
    r.volumes.forEach((v) => vols.add(v));
    r.networks.forEach((v) => nets.add(v));
    notes.push(...r.notes);
  });
  const compose: Json = { services };
  if (nets.size > 0) {
    compose.networks = Object.fromEntries([...nets].map((n) => [n, { external: true }]));
    notes.push("networks used by docker run must already exist: they are declared external (create them with docker network create)");
  }
  if (vols.size > 0) compose.volumes = Object.fromEntries([...vols].map((v) => [v, {}]));
  return { compose, notes: [...new Set(notes)] };
}

// ------------------------------------------------------------------------------------------------- compose -> run
const listOf = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => (isObj(x) ? str(x.source ?? x.target) : str(x))) : []);
const mapPairs = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.map((x) => str(x))
    : isObj(v)
      ? Object.entries(v).map(([k, x]) => (x === null || x === undefined ? k : `${k}=${str(x)}`))
      : [];

/** Converts a compose service into a run spec. Long-syntax ports and volumes are written in the short form. */
export function serviceToRun(name: string, svc: Json, project = ""): RunSpec {
  const r = emptyRun();
  r.image = str(svc.image);
  r.detach = true;
  r.name = str(svc.container_name, project ? `${project}-${name}` : name);
  if (svc.build !== undefined && r.image === "") {
    r.image = `${project || name}-${name}`;
    r.warnings.push(`service ${name} uses build: run docker build -t ${r.image} <context> first`);
  }
  r.platform = str(svc.platform);
  r.pull = str(svc.pull_policy);
  const ep = svc.entrypoint;
  r.entrypoint = Array.isArray(ep) ? ep.map((x) => str(x)).join(" ") : str(ep);
  const cmd = svc.command;
  r.command = Array.isArray(cmd) ? cmd.map((x) => str(x)) : typeof cmd === "string" ? commandWords(cmd) : [];
  r.user = str(svc.user);
  r.workdir = str(svc.working_dir);
  r.hostname = str(svc.hostname);
  r.init = svc.init === true;
  r.privileged = svc.privileged === true;
  r.readOnly = svc.read_only === true;
  r.tty = svc.tty === true;
  r.interactive = svc.stdin_open === true;
  r.restart = str(svc.restart);
  r.env = mapPairs(svc.environment);
  r.envFile = listOf(svc.env_file);
  r.publish = (Array.isArray(svc.ports) ? svc.ports : []).map((p) => {
    if (!isObj(p)) return str(p);
    const ip = str(p.host_ip);
    return `${ip ? `${ip}:` : ""}${p.published !== undefined ? `${str(p.published)}:` : ""}${str(p.target)}${p.protocol && p.protocol !== "tcp" ? `/${str(p.protocol)}` : ""}`;
  });
  r.expose = listOf(svc.expose);
  r.volume = (Array.isArray(svc.volumes) ? svc.volumes : [])
    .map((v) => {
      if (!isObj(v)) return str(v);
      if (v.type === "tmpfs") return "";
      return `${str(v.source)}:${str(v.target)}${v.read_only === true ? ":ro" : ""}`;
    })
    .filter(Boolean);
  r.tmpfs = listOf(svc.tmpfs);
  r.label = mapPairs(svc.labels);
  r.capAdd = listOf(svc.cap_add);
  r.capDrop = listOf(svc.cap_drop);
  r.securityOpt = listOf(svc.security_opt);
  r.device = listOf(svc.devices);
  r.dns = typeof svc.dns === "string" ? [svc.dns] : listOf(svc.dns);
  r.addHost = mapPairs(svc.extra_hosts).map((x) => x.replace("=", ":"));
  r.link = listOf(svc.links);
  r.groupAdd = listOf(svc.group_add);
  r.sysctl = mapPairs(svc.sysctls);
  if (isObj(svc.ulimits))
    r.ulimit = Object.entries(svc.ulimits).map(([k, v]) => `${k}=${isObj(v) ? `${str(v.soft)}:${str(v.hard)}` : str(v)}`);
  const deployLimits =
    isObj(svc.deploy) && isObj(svc.deploy.resources) && isObj(svc.deploy.resources.limits) ? svc.deploy.resources.limits : {};
  r.memory = str(svc.mem_limit ?? deployLimits.memory);
  r.memoryReservation = str(svc.mem_reservation);
  r.cpus = str(svc.cpus ?? deployLimits.cpus);
  r.pidsLimit = str(svc.pids_limit);
  r.shmSize = str(svc.shm_size);
  r.stopSignal = str(svc.stop_signal);
  const sg = str(svc.stop_grace_period);
  if (sg) {
    const ms = parseDuration(sg);
    r.stopTimeout = ms === null ? "" : String(Math.round(ms / 1000));
  }
  if (isObj(svc.logging)) {
    r.logDriver = str(svc.logging.driver);
    r.logOpt = mapPairs(svc.logging.options);
  }
  const hc = svc.healthcheck;
  if (isObj(hc)) {
    if (hc.disable === true) r.noHealthcheck = true;
    else {
      const t = hc.test;
      r.healthCmd = Array.isArray(t)
        ? t[0] === "CMD-SHELL"
          ? str(t[1])
          : t
              .slice(t[0] === "CMD" ? 1 : 0)
              .map((x) => str(x))
              .join(" ")
        : str(t);
      r.healthInterval = str(hc.interval);
      r.healthTimeout = str(hc.timeout);
      r.healthRetries = str(hc.retries);
      r.healthStartPeriod = str(hc.start_period);
    }
  }
  const nm = str(svc.network_mode);
  if (nm) r.network = nm;
  else if (Array.isArray(svc.networks) && svc.networks.length > 0) r.network = str(svc.networks[0]);
  else if (isObj(svc.networks)) {
    const first = Object.keys(svc.networks)[0];
    if (first) {
      r.network = first;
      const a = (svc.networks as Json)[first];
      if (isObj(a) && Array.isArray(a.aliases)) r.networkAlias = a.aliases.map((x) => str(x));
    }
  }
  if (Object.keys(isObj(svc.networks) ? svc.networks : {}).length > 1 || (Array.isArray(svc.networks) && svc.networks.length > 1))
    r.warnings.push(`service ${name}: docker run joins one network; connect the others with docker network connect`);
  if (svc.depends_on !== undefined)
    r.warnings.push(`service ${name}: start its dependencies first (depends_on is not enforced by docker run)`);
  if (svc.deploy !== undefined && !isObj(deployLimits))
    r.warnings.push(`service ${name}: deploy options other than resource limits are ignored`);
  void memoryFlag;
  void parseSize;
  return r;
}
