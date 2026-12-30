/* Flag tables of the Docker CLI (Docker Engine 27 / Buildx 0.17 / Compose v2.29 era). Used by the command parser, validator and generators: a flag is boolean (b), takes one value (v) or may repeat (m). Flags that are missing from a table are reported as "not in this table", never as invalid. */

export type Kind = "b" | "v" | "m";
export interface FlagDef {
  long: string;
  short?: string;
  kind: Kind;
}

const parse = (s: string): FlagDef[] =>
  s
    .trim()
    .split(/\s+/)
    .map((t) => {
      // long[,s]:kind  e.g. publish,p:m
      const [names, kind] = t.split(":");
      const [long, short] = names.split(",");
      return { long, ...(short ? { short } : {}), kind: kind as Kind };
    });

const RUN = parse(`
add-host:m annotation:m attach,a:m blkio-weight:v blkio-weight-device:m cap-add:m cap-drop:m cgroup-parent:v cgroupns:v cidfile:v
cpu-period:v cpu-quota:v cpu-rt-period:v cpu-rt-runtime:v cpu-shares,c:v cpus:v cpuset-cpus:v cpuset-mems:v
detach,d:b detach-keys:v device:m device-cgroup-rule:m device-read-bps:m device-read-iops:m device-write-bps:m device-write-iops:m
disable-content-trust:b dns:m dns-option:m dns-search:m domainname:v entrypoint:v env,e:m env-file:m expose:m gpus:v group-add:m
health-cmd:v health-interval:v health-retries:v health-start-interval:v health-start-period:v health-timeout:v
hostname,h:v init:b interactive,i:b ip:v ip6:v ipc:v isolation:v kernel-memory:v label,l:m label-file:m link:m link-local-ip:m
log-driver:v log-opt:m mac-address:v memory,m:v memory-reservation:v memory-swap:v memory-swappiness:v mount:m name:v
network,net:v network-alias,net-alias:m no-healthcheck:b oom-kill-disable:b oom-score-adj:v pid:v pids-limit:v platform:v
privileged:b publish,p:m publish-all,P:b pull:v quiet,q:b read-only:b restart:v rm:b runtime:v security-opt:m shm-size:v
sig-proxy:b stop-signal:v stop-timeout:v storage-opt:m sysctl:m tmpfs:m tty,t:b ulimit:m use-api-socket:b user,u:v userns:v uts:v
volume,v:m volume-driver:v volumes-from:m workdir,w:v
`);

const BUILD = parse(`
add-host:m allow:m annotation:m attest:m build-arg:m build-context:m builder:v cache-from:m cache-to:m cgroup-parent:v
compress:b cpu-period:v cpu-quota:v cpu-shares,c:v cpuset-cpus:v cpuset-mems:v disable-content-trust:b file,f:v force-rm:b
iidfile:v isolation:v label:m load:b memory,m:v memory-swap:v metadata-file:v network:v no-cache:b no-cache-filter:m
output,o:m platform:m progress:v provenance:v pull:b push:b quiet,q:b rm:b sbom:v secret:m security-opt:m shm-size:v
squash:b ssh:m tag,t:m target:v ulimit:m
`);

const EXEC = parse(`detach,d:b detach-keys:v env,e:m env-file:m interactive,i:b privileged:b tty,t:b user,u:v workdir,w:v`);
const LOGS = parse(`details:b follow,f:b since:v tail,n:v timestamps,t:b until:v`);
const PS = parse(`all,a:b filter,f:m format:v last,n:v latest,l:b no-trunc:b quiet,q:b size,s:b`);
const STATS = parse(`all,a:b format:v no-stream:b no-trunc:b`);
const CP = parse(`archive,a:b follow-link,L:b quiet,q:b`);
const INSPECT = parse(`format,f:v size,s:b type:v`);
const SIMPLE_T = parse(`time,t:v signal,s:v`);
const RM = parse(`force,f:b link,l:b volumes,v:b`);
const RMI = parse(`force,f:b no-prune:b`);
const COMMIT = parse(`author,a:v change,c:m message,m:v pause,p:b`);
const PULL = parse(`all-tags,a:b disable-content-trust:b platform:v quiet,q:b`);
const PUSH = parse(`all-tags,a:b disable-content-trust:b platform:v quiet,q:b`);
const SAVE = parse(`output,o:v platform:v`);
const LOAD = parse(`input,i:v quiet,q:b platform:v`);
const IMPORT = parse(`change,c:m message,m:v platform:v`);
const EXPORT = parse(`output,o:v`);
const HISTORY = parse(`format:v human,H:b no-trunc:b quiet,q:b platform:v`);
const LOGIN = parse(`password,p:v password-stdin:b username,u:v`);
const UPDATE = parse(
  `blkio-weight:v cpu-period:v cpu-quota:v cpu-rt-period:v cpu-rt-runtime:v cpu-shares,c:v cpus:v cpuset-cpus:v cpuset-mems:v memory,m:v memory-reservation:v memory-swap:v pids-limit:v restart:v`,
);
const EVENTS = parse(`filter,f:m format:v since:v until:v`);
const DF = parse(`format:v verbose,v:b`);
const INFO = parse(`format,f:v`);
const IMAGES = parse(`all,a:b digests:b filter,f:m format:v no-trunc:b quiet,q:b`);
const PRUNE = parse(`all,a:b filter:m force,f:b volumes:b`);
const TOP: FlagDef[] = [];
const WAIT: FlagDef[] = [];
const CTX_CREATE = parse(`description:v docker:m from:v`);
const COMPOSE_G = parse(
  `ansi:v compatibility:b dry-run:b env-file:m file,f:m parallel:v profile:m progress:v project-directory:v project-name,p:v`,
);
const COMPOSE_UP = parse(
  `abort-on-container-exit:b abort-on-container-failure:b always-recreate-deps:b attach:m attach-dependencies:b build:b detach,d:b exit-code-from:v force-recreate:b menu:b no-attach:m no-build:b no-color:b no-deps:b no-log-prefix:b no-recreate:b no-start:b pull:v quiet-pull:b remove-orphans:b renew-anon-volumes,V:b scale:m timeout,t:v timestamps:b wait:b wait-timeout:v watch,w:b yes,y:b`,
);
const COMPOSE_DOWN = parse(`remove-orphans:b rmi:v timeout,t:v volumes,v:b`);
const COMPOSE_LOGS = parse(`follow,f:b index:v no-color:b no-log-prefix:b since:v tail,n:v timestamps,t:b until:v`);
const COMPOSE_PS = parse(`all,a:b filter:v format:v no-trunc:b orphans:b quiet,q:b services:b status:m`);
const COMPOSE_EXEC = parse(`detach,d:b env,e:m index:v no-TTY,T:b privileged:b user,u:v workdir,w:v`);
const COMPOSE_BUILD = parse(`build-arg:m builder:v memory,m:v no-cache:b pull:b push:b quiet,q:b ssh:v with-dependencies:b`);
const COMPOSE_RUN = parse(
  `build:b detach,d:b entrypoint:v env,e:m env-from-file:m interactive,i:b label,l:m name:v no-TTY,T:b no-deps:b publish,p:m quiet-pull:b remove-orphans:b rm:b service-ports,P:b use-aliases:b user,u:v volume,v:m workdir,w:v`,
);
const COMPOSE_CONFIG = parse(
  `environment:b format:v hash:v images:b no-consistency:b no-interpolate:b no-normalize:b no-path-resolution:b output,o:v profiles:b quiet,q:b resolve-image-digests:b services:b variables:b volumes:b`,
);

/** Flag tables by subcommand path ("run", "buildx build", "compose up"). */
export const FLAG_TABLE: Record<string, FlagDef[]> = {
  run: RUN,
  create: RUN,
  build: BUILD,
  "buildx build": BUILD,
  exec: EXEC,
  attach: parse(`detach-keys:v no-stdin:b sig-proxy:b`),
  logs: LOGS,
  stats: STATS,
  ps: PS,
  cp: CP,
  inspect: INSPECT,
  start: parse(`attach,a:b detach-keys:v interactive,i:b`),
  stop: SIMPLE_T,
  restart: SIMPLE_T,
  kill: parse(`signal,s:v`),
  pause: [],
  unpause: [],
  top: TOP,
  diff: [],
  wait: WAIT,
  rename: [],
  rm: RM,
  rmi: RMI,
  commit: COMMIT,
  update: UPDATE,
  export: EXPORT,
  import: IMPORT,
  save: SAVE,
  load: LOAD,
  pull: PULL,
  push: PUSH,
  tag: [],
  login: LOGIN,
  logout: [],
  history: HISTORY,
  images: IMAGES,
  "system df": DF,
  "system events": EVENTS,
  "system info": INFO,
  "system prune": PRUNE,
  "container prune": PRUNE,
  "image prune": PRUNE,
  "volume prune": PRUNE,
  "network prune": PRUNE,
  "context create": CTX_CREATE,
  "context use": [],
  "context ls": parse(`format:v quiet,q:b`),
  compose: COMPOSE_G,
  "compose up": COMPOSE_UP,
  "compose down": COMPOSE_DOWN,
  "compose logs": COMPOSE_LOGS,
  "compose ps": COMPOSE_PS,
  "compose exec": COMPOSE_EXEC,
  "compose build": COMPOSE_BUILD,
  "compose run": COMPOSE_RUN,
  "compose config": COMPOSE_CONFIG,
};

/** Global flags before the subcommand. */
export const GLOBAL_FLAGS = parse(
  `config:v context,c:v debug,D:b host,H:m log-level,l:v tls:b tlscacert:v tlscert:v tlskey:v tlsverify:b version,v:b`,
);

/** Management command groups whose verb is the next word: `docker container run`, `docker image pull`. */
export const GROUPS: Record<string, string> = {
  container: "container",
  image: "image",
  network: "network",
  volume: "volume",
  system: "system",
  context: "context",
  compose: "compose",
  buildx: "buildx",
  builder: "builder",
  manifest: "manifest",
};
/** Aliases: `docker container run` is `docker run`. */
export const ALIAS: Record<string, string> = {
  "container run": "run",
  "container create": "create",
  "container exec": "exec",
  "container logs": "logs",
  "container stats": "stats",
  "container ls": "ps",
  "container ps": "ps",
  "container cp": "cp",
  "container inspect": "inspect",
  "container start": "start",
  "container stop": "stop",
  "container restart": "restart",
  "container kill": "kill",
  "container pause": "pause",
  "container unpause": "unpause",
  "container top": "top",
  "container diff": "diff",
  "container wait": "wait",
  "container rename": "rename",
  "container rm": "rm",
  "container commit": "commit",
  "container update": "update",
  "container export": "export",
  "container attach": "attach",
  "image pull": "pull",
  "image push": "push",
  "image tag": "tag",
  "image history": "history",
  "image save": "save",
  "image load": "load",
  "image import": "import",
  "image rm": "rmi",
  "image ls": "images",
  "image build": "build",
  "image inspect": "inspect",
  "buildx build": "buildx build",
  "builder build": "build",
};

export interface Resolved {
  sub: string;
  table: FlagDef[];
  /** Index in the word list where the subcommand ends (arguments start here). */
  next: number;
  known: boolean;
}

/** Finds the subcommand from the words after `docker` and its global flags. */
export function resolveSubcommand(words: readonly string[], start: number): Resolved {
  let i = start;
  while (i < words.length && words[i].startsWith("-")) {
    const w = words[i];
    const def = GLOBAL_FLAGS.find((f) => w === `--${f.long}` || (f.short !== undefined && w === `-${f.short}`));
    i += def && def.kind !== "b" && !w.includes("=") ? 2 : 1;
  }
  const a = words[i] ?? "";
  if (a === "compose") {
    let j = i + 1;
    while (j < words.length && words[j].startsWith("-")) {
      const def = findFlag(COMPOSE_G, words[j]);
      j += def && def.kind !== "b" && !words[j].includes("=") ? 2 : 1;
    }
    const verb = `compose ${words[j] ?? ""}`;
    if (Object.hasOwn(FLAG_TABLE, verb)) return { sub: verb, table: FLAG_TABLE[verb], next: j + 1, known: true };
    return { sub: "compose", table: COMPOSE_G, next: j, known: true };
  }
  const b = words[i + 1] ?? "";
  const two = `${a} ${b}`;
  const aliased = ALIAS[two];
  if (aliased !== undefined)
    return { sub: aliased, table: FLAG_TABLE[aliased] ?? [], next: i + 2, known: Object.hasOwn(FLAG_TABLE, aliased) };
  if (Object.hasOwn(FLAG_TABLE, two)) return { sub: two, table: FLAG_TABLE[two], next: i + 2, known: true };
  if (Object.hasOwn(FLAG_TABLE, a)) return { sub: a, table: FLAG_TABLE[a], next: i + 1, known: true };
  return { sub: a, table: [], next: i + 1, known: false };
}

export const findFlag = (table: readonly FlagDef[], word: string): FlagDef | undefined => {
  if (word.startsWith("--")) {
    const n = word.slice(2).split("=")[0];
    return table.find((f) => f.long === n || f.long === n.replace(/^net$/, "network"));
  }
  return table.find((f) => f.short === word.slice(1, 2));
};

export interface ParsedFlag {
  name: string;
  value: string | undefined;
  raw: string;
  known: boolean;
}
export interface ParsedCommand {
  sub: string;
  known: boolean;
  flags: ParsedFlag[];
  /** Positional arguments after the subcommand (image, container, command and its arguments). */
  args: string[];
  globalFlags: string[];
  /** Words before docker (sudo, env assignments). */
  prefix: string[];
  warnings: string[];
}

/** Parses the words of one docker command line. Flags stop at the first positional word for run, create, exec (the rest is the container command). */
export function parseDockerWords(words: readonly string[], onShortFlag?: (index: number, name: string) => void): ParsedCommand {
  const w = words.filter((x) => x !== "\n");
  let d = w.findIndex((x) => x === "docker" || x.endsWith("/docker") || x === "podman");
  const warnings: string[] = [];
  if (d < 0) {
    warnings.push("the command does not start with docker");
    d = -1;
  }
  const prefix = d > 0 ? w.slice(0, d) : [];
  const res = resolveSubcommand(w, d + 1);
  const globalFlags = w.slice(d + 1, res.next - 1);
  const flags: ParsedFlag[] = [];
  const args: string[] = [];
  const stopAtPositional = new Set(["run", "create", "exec", "compose run", "compose exec"]).has(res.sub);
  let i = res.next;
  // `docker exec` and `docker run`: after the image / container the rest belongs to the container command
  let positionals = 0;
  const need =
    res.sub === "run" || res.sub === "create" || res.sub === "exec" || res.sub === "compose run" || res.sub === "compose exec" ? 1 : 0;
  for (; i < w.length; i += 1) {
    const x = w[i];
    if (stopAtPositional && positionals >= need) {
      for (const a of w.slice(i)) args.push(a);
      break;
    }
    if (x === "--") {
      for (const a of w.slice(i + 1)) args.push(a);
      break;
    }
    if (x.startsWith("-") && x.length > 1) {
      const def = findFlag(res.table, x);
      const eq = x.startsWith("--") ? x.indexOf("=") : -1;
      if (def) {
        const name = def.long;
        if (/^-[a-zA-Z]$/.test(x)) onShortFlag?.(i, name);
        if (x.startsWith("--") && eq > 0) flags.push({ name, value: x.slice(eq + 1), raw: x, known: true });
        else if (def.kind === "b") {
          // short clusters such as -dit or -itd
          if (!x.startsWith("--") && x.length > 2) {
            let ok = true;
            for (const ch of x.slice(1)) {
              const sd = res.table.find((f) => f.short === ch);
              if (sd && sd.kind === "b") flags.push({ name: sd.long, value: undefined, raw: `-${ch}`, known: true });
              else {
                ok = false;
                break;
              }
            }
            if (!ok) {
              flags.push({ name, value: x.slice(2), raw: x, known: true });
            }
          } else flags.push({ name, value: undefined, raw: x, known: true });
        } else if (!x.startsWith("--") && x.length > 2) flags.push({ name, value: x.slice(2), raw: x, known: true });
        else {
          flags.push({ name, value: w[i + 1], raw: x, known: true });
          if (w[i + 1] === undefined) warnings.push(`${x} needs a value`);
          i += 1;
        }
      } else {
        flags.push({ name: x.replace(/^-+/, "").split("=")[0], value: eq > 0 ? x.slice(eq + 1) : undefined, raw: x, known: false });
        if (res.known) warnings.push(`${x.split("=")[0]} is not in the flag table of docker ${res.sub}`);
      }
      continue;
    }
    args.push(x);
    positionals += 1;
  }
  if (!res.known && res.sub !== "") warnings.push(`docker ${res.sub} is not in the flag tables: flags are listed as written`);
  return { sub: res.sub, known: res.known, flags, args, globalFlags, prefix, warnings };
}
