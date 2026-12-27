/* Agent B: performance rules for Dockerfiles and Compose files (A's parsers), and a parser for `docker build` output (BuildKit plain
 * progress and the legacy builder). Static analysis: nothing is built or measured here. */
import { clip, arr, isObj, obj, str, fail, LIMITS, parseBytes, type Json } from "./b-kit";
import { allInstructions, commandText, parseDockerfile, type Dockerfile, type Instruction } from "./dockerfile";
import { parseVolume, servicesOf } from "./compose";

export interface Tip {
  rule: string;
  severity: "high" | "medium" | "low" | "info";
  line: number;
  message: string;
  fix: string;
}
const INSTALL =
  /\b(npm (ci|install|i)|yarn( install)?|pnpm (i|install)|pip3? install|poetry install|go mod download|mvn\b.*\b(package|install|dependency)|gradle|composer install|bundle install|dotnet restore|cargo (build|fetch)|apt-get install|apk add)\b/;
const BUILD =
  /\b(go build|npm run build|yarn build|pnpm build|mvn\b.*\bpackage|gradle\b.*\bbuild|cargo build|dotnet publish|tsc\b|webpack|vite build|make\b|gcc\b|g\+\+)\b/;
const run = (i: Instruction): string => commandText(i);

export function dockerfileTips(df: Dockerfile): Tip[] {
  const t: Tip[] = [];
  const add = (rule: string, severity: Tip["severity"], line: number, message: string, fix: string) =>
    t.push({ rule, severity, line, message, fix });
  const ins = allInstructions(df);
  for (const st of df.stages) {
    const s = st.instructions;
    let copiedAll = -1;
    for (const i of s) {
      const c = i.cmd === "RUN" ? run(i) : "";
      if (
        (i.cmd === "COPY" || i.cmd === "ADD") &&
        /^(\.|\.\/|\*)\s+\S+$/.test(i.args.replace(/--\S+\s+/g, "").trim()) &&
        !i.flags.some((f) => f.name === "from")
      )
        copiedAll = copiedAll < 0 ? i.line : copiedAll;
      if (
        i.cmd === "RUN" &&
        copiedAll > 0 &&
        /\b(npm (ci|install)|yarn|pnpm|pip3? install|go mod download|bundle install|composer install|dotnet restore|mvn|gradle)\b/.test(c)
      )
        add(
          "cacheOrder",
          "medium",
          i.line,
          `Dependencies are installed after 'COPY . .' (line ${copiedAll}): every source change re-runs the install.`,
          "Copy only the manifest first (package*.json, requirements.txt, go.mod, pom.xml), install, then COPY the rest.",
        );
      if (i.cmd === "RUN") {
        if (/apt-get update/.test(c) && !/apt-get (-\S+ )*install/.test(c))
          add(
            "aptUpdateAlone",
            "medium",
            i.line,
            "apt-get update on its own is cached and goes stale.",
            "Run it in the same RUN as apt-get install.",
          );
        if (/apt-get (-\S+ )*install/.test(c)) {
          if (!/--no-install-recommends/.test(c))
            add("aptRecommends", "low", i.line, "apt-get install pulls recommended packages.", "Add --no-install-recommends.");
          if (!/rm -rf \/var\/lib\/apt\/lists/.test(c) && !i.flags.some((f) => f.name === "mount" && /cache/.test(f.value ?? "")))
            add(
              "aptCleanup",
              "medium",
              i.line,
              "The apt package lists stay in the layer.",
              "End the RUN with '&& rm -rf /var/lib/apt/lists/*' (or use a cache mount).",
            );
        }
        if (/\bapk add\b/.test(c) && !/--no-cache/.test(c) && !/rm -rf \/var\/cache\/apk/.test(c))
          add("apkCache", "low", i.line, "apk add without --no-cache keeps the index in the layer.", "Use apk add --no-cache.");
        if (
          /\bpip3? install\b/.test(c) &&
          !/--no-cache-dir/.test(c) &&
          !i.flags.some((f) => f.name === "mount" && /cache/.test(f.value ?? ""))
        )
          add(
            "pipCache",
            "low",
            i.line,
            "pip stores downloaded wheels in the layer.",
            "Use pip install --no-cache-dir (or a BuildKit cache mount).",
          );
        if (/\bnpm install\b/.test(c) && !/\bnpm install (-g|--global)\b/.test(c))
          add(
            "npmInstall",
            "low",
            i.line,
            "npm install can change the lock file and is slower than npm ci.",
            "Use npm ci with a committed package-lock.json.",
          );
        if (/\b(chown|chmod) -R\b/.test(c))
          add(
            "recursiveChown",
            "medium",
            i.line,
            "chown/chmod -R copies every touched file into a new layer.",
            "Use COPY --chown=user:group (and --chmod) instead.",
          );
        if (/\brm -rf?\b/.test(c) && !INSTALL.test(c) && !/&&/.test(c))
          add(
            "deleteLater",
            "low",
            i.line,
            "Deleting files in a later layer does not shrink the image: they stay in the earlier layer.",
            "Delete in the same RUN that created them, or use a multi-stage build.",
          );
      }
      if (i.cmd === "ADD" && !/^(https?:|git@)/.test(i.args.trim()) && !/\.(tar|tgz|gz|xz|bz2)\b/.test(i.args))
        add("addVsCopy", "info", i.line, "ADD does more than COPY (URLs, archives).", "Use COPY for plain files.");
    }
    const runs = s.filter((i) => i.cmd === "RUN");
    let streak = 0;
    let prev = -1;
    for (const i of s) {
      if (i.cmd === "RUN") {
        streak = prev === 1 ? streak + 1 : 1;
        prev = 1;
        if (streak === 3)
          add(
            "manyRuns",
            "low",
            i.line,
            "Three or more RUN instructions in a row: each one is a layer.",
            "Merge related commands with && or a heredoc (RUN <<EOF).",
          );
      } else {
        prev = 0;
        streak = 0;
      }
    }
    void runs;
  }
  if (df.stages.length === 1) {
    const b = ins.find((i) => i.cmd === "RUN" && BUILD.test(run(i)));
    if (b)
      add(
        "noMultiStage",
        "high",
        b.line,
        "Build tools and sources stay in the final image (single stage).",
        "Use a multi-stage build: build in one stage, COPY --from=build only the result into a small runtime stage.",
      );
  }
  const installs = ins.some((i) => i.cmd === "RUN" && INSTALL.test(run(i)));
  if (installs && !ins.some((i) => i.flags.some((f) => f.name === "mount" && /type=cache/.test(f.value ?? ""))))
    add(
      "noCacheMount",
      "info",
      ins.find((i) => i.cmd === "RUN" && INSTALL.test(run(i)))?.line ?? 1,
      "No BuildKit cache mount: package downloads are repeated when a layer is rebuilt.",
      "Add RUN --mount=type=cache,target=<package cache dir> (needs BuildKit, default in current Docker).",
    );
  for (const st of df.stages) {
    const b = st.base;
    if (
      b &&
      !df.stages.some((o) => o.name === b) &&
      b !== "scratch" &&
      !b.includes("@sha256:") &&
      !/\$\{?\w/.test(b) &&
      !(b.split("/").pop() ?? "").includes(":")
    )
      add(
        "untaggedBase",
        "medium",
        st.from.line,
        `Base image ${clip(b, 40)} has no tag (latest): builds are not reproducible and the cache changes silently.`,
        "Pin a version tag (or a digest).",
      );
  }
  if (ins.some((i) => (i.cmd === "COPY" || i.cmd === "ADD") && /^\.\s/.test(i.args.replace(/--\S+\s+/g, "").trim())))
    add(
      "dockerignore",
      "info",
      ins.find((i) => i.cmd === "COPY" || i.cmd === "ADD")?.line ?? 1,
      "COPY . sends the whole build context: .git, node_modules and build output slow the build and bust the cache.",
      "Add a .dockerignore (the .dockerignore generator in this family writes one).",
    );
  return t.sort((a, b) => a.line - b.line);
}

export function composeTips(c: Json): Tip[] {
  const t: Tip[] = [];
  const add = (service: string, rule: string, severity: Tip["severity"], message: string, fix: string) =>
    t.push({ rule: `${service}: ${rule}`, severity, line: 0, message, fix });
  for (const [name, s] of Object.entries(servicesOf(c))) {
    const d = obj(obj(obj(s.deploy).resources).limits);
    if (!s.mem_limit && !s.cpus && !d.memory && !d.cpus)
      add(
        name,
        "noLimits",
        "medium",
        "No CPU or memory limit: one service can starve the others.",
        "Set deploy.resources.limits (or mem_limit / cpus).",
      );
    if (!s.healthcheck && s.image !== undefined)
      add(
        name,
        "noHealthcheck",
        "low",
        "No healthcheck: depends_on cannot wait for readiness.",
        "Add a healthcheck and use depends_on condition: service_healthy.",
      );
    const lg = obj(s.logging);
    if (!Object.keys(lg).length)
      add(
        name,
        "logRotation",
        "medium",
        "Default json-file logging has no rotation.",
        "Set logging options max-size and max-file (or set it in daemon.json).",
      );
    for (const v of arr(s.volumes)) {
      const m = parseVolume(v);
      if (m && m.type === "bind" && /^\.{1,2}($|[/\\])/.test(m.source) && !m.readOnly)
        add(
          name,
          "bindMount",
          "info",
          `Bind mount of ${clip(m.source, 30)}: slow on Docker Desktop (macOS/Windows) for large trees such as node_modules.`,
          "Keep dependency folders in a named volume or use Compose watch (develop.watch).",
        );
    }
    if (isObj(s.build) && !s.build.cache_from && !s.build.cache_to)
      add(
        name,
        "buildCache",
        "info",
        "build has no cache_from/cache_to: CI builds start cold.",
        "Add cache_from/cache_to (registry or gha cache).",
      );
    if (s.network_mode === "host")
      add(
        name,
        "hostNetwork",
        "info",
        "Host networking skips NAT (faster) but gives up isolation and port mapping.",
        "Keep it only when you measured the need.",
      );
    if (!s.pids_limit && !obj(obj(s.deploy).resources).limits)
      add(name, "noPidsLimit", "info", "No pids limit.", "Set pids_limit to contain fork bombs.");
    const dep = s.depends_on;
    if (Array.isArray(dep) && dep.length)
      add(
        name,
        "dependsOnList",
        "low",
        "depends_on as a list waits only for start, not readiness.",
        "Use the map form with condition: service_healthy.",
      );
  }
  return t;
}

export const SEV = ["high", "medium", "low", "info"] as const;
export function tipSummary(t: Tip[]): Record<string, unknown> {
  const by: Record<string, number> = {};
  for (const s of SEV) by[s] = t.filter((x) => x.severity === s).length;
  const order = (s: Tip["severity"]) => SEV.indexOf(s);
  return {
    tips: t.length,
    bySeverity: by,
    findings: [...t].sort((a, b) => order(a.severity) - order(b.severity) || a.line - b.line).slice(0, 500),
  };
}
export const readDockerfile = (text: string): Dockerfile => {
  const df = parseDockerfile(text);
  if (df.stages.length === 0) fail("bNoData", { what: "FROM instruction (Dockerfile)" });
  return df;
};

// ------------------------------------------------------------------------------------------------- build output
export interface BuildStep {
  id: string;
  name: string;
  cached: boolean;
  seconds: number | null;
  error: boolean;
}
export function parseBuildLog(text: string): { kind: "buildkit" | "legacy"; steps: BuildStep[] } {
  const rows = text.split(/\r?\n/);
  if (rows.length > LIMITS.maxItems) fail("tooManyLines", { max: LIMITS.maxItems });
  const bk = new Map<string, BuildStep>();
  const order: string[] = [];
  for (const raw of rows) {
    const m = /^#(\d+)\s(.*)$/.exec(raw);
    if (!m) continue;
    const [, id, rest] = m;
    let s = bk.get(id);
    if (!s) {
      s = { id, name: "", cached: false, seconds: null, error: false };
      bk.set(id, s);
      order.push(id);
    }
    if (!s.name && /^(\[|FROM |exporting|importing|resolve|local|load|docker-image|\[internal\])/.test(rest)) s.name = rest.trim();
    else if (!s.name && !/^\d+(\.\d+)?\s/.test(rest) && !/^(CACHED|DONE|ERROR)/.test(rest)) s.name = rest.trim();
    if (/^CACHED\b/.test(rest)) s.cached = true;
    const d = /^DONE\s+([\d.]+)s/.exec(rest);
    if (d) s.seconds = Number(d[1]);
    if (/^ERROR\b/.test(rest)) s.error = true;
  }
  if (bk.size > 0) return { kind: "buildkit", steps: order.map((i) => bk.get(i) as BuildStep).filter((s) => s.name) };
  const steps: BuildStep[] = [];
  let cur: BuildStep | null = null;
  for (const raw of rows) {
    const m = /^Step (\d+)\/\d+ : (.*)$/.exec(raw);
    if (m) {
      cur = { id: m[1], name: m[2], cached: false, seconds: null, error: false };
      steps.push(cur);
    } else if (cur && /--->\s+Using cache/.test(raw)) cur.cached = true;
    else if (cur && /^ERROR|returned a non-zero code/.test(raw)) cur.error = true;
  }
  if (steps.length === 0) fail("bNoData", { what: "docker build step (BuildKit '#5 [2/6] RUN ...' lines or legacy 'Step 3/9 :' lines)" });
  return { kind: "legacy", steps };
}

// ------------------------------------------------------------------------------------------------- docker history
export interface Layer {
  created: string;
  by: string;
  size: number;
}
export function parseHistory(text: string): Layer[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const h = lines[0] ?? "";
  if (!/CREATED BY/.test(h) || !/SIZE/.test(h)) return [];
  const iBy = h.indexOf("CREATED BY");
  const iSize = h.indexOf("SIZE");
  const iCom = h.indexOf("COMMENT");
  const iCr = h.indexOf("CREATED");
  return lines.slice(1).map((l) => ({
    created: l.slice(iCr, iBy).trim(),
    by: l.slice(iBy, iSize).trim(),
    size: parseBytes(l.slice(iSize, iCom > iSize ? iCom : undefined).trim()) ?? 0,
  }));
}
export { str };
