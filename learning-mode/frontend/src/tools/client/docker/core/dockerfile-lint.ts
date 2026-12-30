/* Dockerfile lint rules. Static text checks only: nothing is built or run. Messages never contain secret values (only the variable name and line). */
import { isSecretName } from "./docker-common";
import {
  commandText,
  copyWords,
  expandVars,
  flagOf,
  isUrl,
  pairsOf,
  parseDockerfile,
  portsOf,
  resolveBases,
  shellSegments,
  type Dockerfile,
  type Instruction,
} from "./dockerfile";

export type Severity = "error" | "warning" | "info";
export type Category = "correctness" | "best-practice" | "security" | "performance";
export interface Issue {
  rule: string;
  severity: Severity;
  category: Category;
  line: number;
  message: string;
  fix?: string;
}

export const SEVERITY_RANK: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

const issue = (rule: string, severity: Severity, category: Category, line: number, message: string, fix?: string): Issue => ({
  rule,
  severity,
  category,
  line,
  message,
  ...(fix ? { fix } : {}),
});

const SHELL_RUN = (i: Instruction): string => (i.cmd === "RUN" ? commandText(i) : "");
const words = (seg: string): string[] => seg.split(/\s+/).filter(Boolean);
const hasWord = (cmd: string, w: RegExp): boolean => shellSegments(cmd).some((s) => w.test(s));

/** Runs every rule and returns the issues sorted by line. */
export function lintDockerfile(df: Dockerfile, o: { onlyCategory?: Category } = {}): Issue[] {
  const r: Issue[] = [];
  for (const p of df.problems) {
    const sev: Severity = [
      "unknownInstruction",
      "danglingContinuation",
      "noFrom",
      "beforeFrom",
      "badFrom",
      "heredocUnterminated",
      "emptyOnbuild",
      "badOnbuild",
    ].includes(p.code)
      ? "error"
      : "warning";
    r.push(issue(p.code, sev, "correctness", p.line, p.message));
  }
  const bases = resolveBases(df);
  const stageNames = new Map<string, number>();
  for (const b of bases) {
    const n = b.stage.name.toLowerCase();
    if (n && stageNames.has(n))
      r.push(
        issue(
          "duplicateStageName",
          "error",
          "correctness",
          b.stage.from.line,
          `stage name ${n} is used twice`,
          "give each stage a unique name",
        ),
      );
    if (n) stageNames.set(n, b.stage.index);
    if (b.unresolved.length > 0)
      r.push(
        issue(
          "fromUnresolvedArg",
          "warning",
          "correctness",
          b.stage.from.line,
          `FROM uses ARG ${b.unresolved.join(", ")} without a default value`,
          "give the ARG a default value before FROM",
        ),
      );
    if (b.ref && !b.isStage) {
      if (b.ref.digest === "" && (b.ref.tag === "" || b.ref.tag === "latest"))
        r.push(
          issue(
            "fromLatest",
            "warning",
            "best-practice",
            b.stage.from.line,
            `base image ${b.image} uses the moving latest tag`,
            "pin a specific version tag, or a digest for reproducible builds",
          ),
        );
      for (const m of b.ref.issues)
        r.push(issue("fromInvalidReference", "error", "correctness", b.stage.from.line, `image reference: ${m}`));
    }
    if (b.stage.platform && !/\$/.test(b.stage.platform))
      r.push(
        issue(
          "fromFixedPlatform",
          "info",
          "best-practice",
          b.stage.from.line,
          `FROM --platform=${b.stage.platform} fixes the architecture`,
          "use --platform=$BUILDPLATFORM for build stages unless this is intended",
        ),
      );
  }
  const lastStage = df.stages[df.stages.length - 1];
  for (const stage of df.stages) {
    const ins = stage.instructions;
    const cmds = ins.filter((i) => i.cmd === "CMD");
    const eps = ins.filter((i) => i.cmd === "ENTRYPOINT");
    if (cmds.length > 1)
      r.push(
        issue(
          "multipleCmd",
          "warning",
          "correctness",
          cmds[0].line,
          "more than one CMD in a stage: only the last one takes effect",
          "keep a single CMD",
        ),
      );
    if (eps.length > 1)
      r.push(
        issue(
          "multipleEntrypoint",
          "warning",
          "correctness",
          eps[0].line,
          "more than one ENTRYPOINT in a stage: only the last one takes effect",
          "keep a single ENTRYPOINT",
        ),
      );
    for (const i of [...cmds, ...eps]) {
      if (i.badJson)
        r.push(
          issue(
            "invalidJsonForm",
            "error",
            "correctness",
            i.line,
            `${i.cmd} looks like exec form but is not a valid JSON array of strings (use double quotes); Docker runs it as shell form`,
            `${i.cmd} ["executable", "arg"]`,
          ),
        );
      else if (!i.json && i.args !== "" && stage === lastStage)
        r.push(
          issue(
            "shellFormCmd",
            "info",
            "best-practice",
            i.line,
            `${i.cmd} uses shell form: the process runs under /bin/sh -c and may not receive SIGTERM`,
            "use the exec (JSON array) form",
          ),
        );
    }
    if (stage === lastStage) {
      const users = ins.filter((i) => i.cmd === "USER");
      const lastUser = users[users.length - 1];
      if (!lastUser)
        r.push(
          issue(
            "noUser",
            "warning",
            "security",
            stage.from.line,
            "the final stage never sets USER, so the container runs as root",
            "create an unprivileged user and add USER",
          ),
        );
      else if (/^(root|0)(:|$)/.test(lastUser.args.trim()))
        r.push(issue("userRoot", "warning", "security", lastUser.line, "the final USER is root", "switch to an unprivileged user"));
      if (!ins.some((i) => i.cmd === "HEALTHCHECK") && (cmds.length > 0 || eps.length > 0))
        r.push(
          issue(
            "noHealthcheck",
            "info",
            "best-practice",
            stage.from.line,
            "no HEALTHCHECK in the final stage",
            "add HEALTHCHECK or define a healthcheck in the compose file",
          ),
        );
    }
    let prevRun: Instruction | null = null;
    for (const i of ins) {
      lintInstruction(i, stage.index, df, stageNames, r, ins);
      if (
        i.cmd === "RUN" &&
        prevRun &&
        prevRun.endLine + 1 >= i.line &&
        i.heredocs.length === 0 &&
        prevRun.heredocs.length === 0 &&
        i.flags.length === 0 &&
        prevRun.flags.length === 0
      )
        r.push(
          issue(
            "consecutiveRun",
            "info",
            "performance",
            i.line,
            "consecutive RUN instructions each create a layer",
            "combine them with && in one RUN",
          ),
        );
      prevRun = i.cmd === "RUN" ? i : null;
    }
  }
  for (const a of df.globalArgs) secretCheck(a, r);
  return (o.onlyCategory ? r.filter((x) => x.category === o.onlyCategory) : r).sort(
    (a, b) => a.line - b.line || SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity],
  );
}

function secretCheck(i: Instruction, r: Issue[]): void {
  for (const p of pairsOf(i))
    if (
      isSecretName(p.key) &&
      !/_FILE$/.test(p.key) &&
      p.hasValue &&
      p.value !== "" &&
      !/^\$\{?[A-Za-z_]/.test(p.value) &&
      !p.value.startsWith("/run/secrets/")
    )
      r.push(
        issue(
          "secretInEnv",
          "error",
          "security",
          i.line,
          `${i.cmd} ${p.key} stores a secret value in the image history`,
          "use a BuildKit secret mount (RUN --mount=type=secret) or a runtime environment variable",
        ),
      );
}

function lintInstruction(i: Instruction, stage: number, df: Dockerfile, names: Map<string, number>, r: Issue[], all: Instruction[]): void {
  void all;
  const line = i.line;
  switch (i.cmd) {
    case "MAINTAINER":
      r.push(
        issue(
          "maintainerDeprecated",
          "warning",
          "best-practice",
          line,
          "MAINTAINER is deprecated",
          "use LABEL org.opencontainers.image.authors",
        ),
      );
      break;
    case "ENV":
    case "ARG":
      secretCheck(i, r);
      break;
    case "WORKDIR":
      if (i.args !== "" && !/^(?:\/|[A-Za-z]:[\\/]|\$|"?\/)/.test(i.args))
        r.push(issue("workdirRelative", "warning", "best-practice", line, `WORKDIR ${i.args} is a relative path`, "use an absolute path"));
      break;
    case "EXPOSE":
      for (const p of portsOf(i)) {
        if (!p.valid && !/\$/.test(p.raw))
          r.push(
            issue("exposeInvalid", "error", "correctness", line, `EXPOSE ${p.raw.slice(0, 30)} is not a valid port or range (1-65535)`),
          );
        if (p.valid && p.start <= 22 && p.end >= 22)
          r.push(
            issue(
              "exposeSsh",
              "warning",
              "security",
              line,
              "EXPOSE 22: running an SSH server inside a container is rarely needed",
              "use docker exec or the orchestrator for shell access",
            ),
          );
      }
      break;
    case "ADD": {
      const { sources, dest } = copyWords(i);
      const remote = sources.some(isUrl);
      if (remote)
        r.push(
          issue(
            "addUrl",
            "warning",
            "security",
            line,
            "ADD from a URL is not verified and is not cached well",
            "download with curl or wget in a RUN and verify a checksum, or use ADD --checksum",
          ),
        );
      else if (!sources.some((s) => /\.(?:tar|tgz|tar\.gz|tar\.bz2|tar\.xz|txz)$/i.test(s)))
        r.push(
          issue(
            "addInsteadOfCopy",
            "info",
            "best-practice",
            line,
            "ADD is only needed for remote files and local tar extraction",
            "use COPY",
          ),
        );
      if (sources.length > 1 && dest !== "" && !dest.endsWith("/") && !/\$/.test(dest))
        r.push(issue("copyDestNoSlash", "error", "correctness", line, "with several sources the destination must end with /"));
      break;
    }
    case "COPY": {
      const from = flagOf(i, "from");
      if (from !== undefined && !/^\d+$/.test(from) && !names.has(from.toLowerCase()) && !/\$/.test(from) && !/[/:.]/.test(from))
        r.push(
          issue(
            "copyFromUnknown",
            "error",
            "correctness",
            line,
            `COPY --from=${from.slice(0, 40)} does not match an earlier stage name`,
            "name the stage with FROM ... AS name",
          ),
        );
      if (/^\d+$/.test(from ?? "") && Number(from) >= stage)
        r.push(issue("copyFromLater", "error", "correctness", line, `COPY --from=${from} refers to the current or a later stage`));
      const { sources, dest } = copyWords(i);
      if (sources.length > 1 && dest !== "" && !dest.endsWith("/") && !/\$/.test(dest) && i.heredocs.length === 0)
        r.push(issue("copyDestNoSlash", "error", "correctness", line, "with several sources the destination must end with /"));
      if (sources.some((s) => s === "." || s === "./") && from === undefined)
        r.push(
          issue(
            "copyAll",
            "info",
            "performance",
            line,
            "COPY . copies the whole build context and busts the cache on every change",
            "copy dependency manifests first, install, then copy the sources; keep a .dockerignore",
          ),
        );
      break;
    }
    case "RUN":
      lintRun(i, r);
      break;
    default:
      break;
  }
  void df;
}

function lintRun(i: Instruction, r: Issue[]): void {
  const cmd = SHELL_RUN(i);
  const line = i.line;
  if (cmd === "") return;
  const segs = shellSegments(cmd);
  const all = cmd;
  const apt = segs.filter((s) => /^(?:sudo\s+)?apt(?:-get)?\s+install\b/.test(s));
  for (const s of apt) {
    if (!/--no-install-recommends/.test(s))
      r.push(
        issue(
          "aptNoRecommends",
          "warning",
          "best-practice",
          line,
          "apt-get install without --no-install-recommends pulls extra packages",
          "add --no-install-recommends",
        ),
      );
    if (!/(?:\s-[A-Za-z]*y|--yes|--assume-yes|-qq)\b/.test(s))
      r.push(issue("aptNoYes", "error", "correctness", line, "apt-get install without -y waits for input and fails the build", "add -y"));
    const pk = words(s).filter((w) => !w.startsWith("-") && !/^(?:sudo|apt|apt-get|install)$/.test(w));
    if (pk.some((p) => /^[\w.+-]+$/.test(p) && !p.includes("=")) && pk.length > 0)
      r.push(
        issue(
          "aptNoVersionPin",
          "info",
          "best-practice",
          line,
          "apt packages are not version pinned",
          "pin versions with package=version when you need reproducible builds",
        ),
      );
  }
  if (apt.length > 0 && !/rm\s+-rf?\s+\/var\/lib\/apt\/lists/.test(all) && !/apt-get\s+clean/.test(all))
    r.push(
      issue(
        "aptListsNotCleaned",
        "warning",
        "performance",
        line,
        "apt lists are left in the layer",
        "end the RUN with rm -rf /var/lib/apt/lists/*",
      ),
    );
  if (segs.some((s) => /^(?:sudo\s+)?apt(?:-get)?\s+update\b/.test(s)) && apt.length === 0)
    r.push(
      issue(
        "aptUpdateAlone",
        "warning",
        "best-practice",
        line,
        "apt-get update in its own RUN is cached stale",
        "run apt-get update && apt-get install in the same RUN",
      ),
    );
  if (segs.some((s) => /\bapt(?:-get)?\s+(?:dist-)?upgrade\b/.test(s)))
    r.push(
      issue(
        "aptUpgrade",
        "warning",
        "best-practice",
        line,
        "apt-get upgrade makes the build non-reproducible",
        "pin the base image instead",
      ),
    );
  for (const s of segs.filter((x) => /^apk\s+add\b/.test(x)))
    if (!/--no-cache/.test(s))
      r.push(
        issue("apkNoCache", "warning", "performance", line, "apk add without --no-cache keeps the index in the layer", "add --no-cache"),
      );
  for (const s of segs.filter((x) => /\bpip3?\s+install\b/.test(x))) {
    if (!/--no-cache-dir/.test(s) && !/PIP_NO_CACHE_DIR/.test(all))
      r.push(
        issue(
          "pipNoCache",
          "info",
          "performance",
          line,
          "pip install without --no-cache-dir keeps wheels in the layer",
          "add --no-cache-dir",
        ),
      );
    if (/--trusted-host/.test(s))
      r.push(issue("pipTrustedHost", "warning", "security", line, "pip --trusted-host disables TLS verification for that host"));
  }
  if (segs.some((s) => /^npm\s+install\b/.test(s) && !/\s-g\b|--global/.test(s) && words(s).length <= 3))
    r.push(
      issue("npmInstall", "info", "best-practice", line, "npm install is not reproducible in CI builds", "use npm ci with a lock file"),
    );
  if (/(?:curl|wget)\b[^|;&]*\|\s*(?:sudo\s+)?(?:ba|z|da)?sh\b/.test(all))
    r.push(
      issue(
        "curlPipeShell",
        "warning",
        "security",
        line,
        "piping a download into a shell runs unverified code",
        "download, verify a checksum or signature, then run",
      ),
    );
  if (/\bsudo\b/.test(all))
    r.push(
      issue(
        "sudo",
        "warning",
        "best-practice",
        line,
        "sudo is not needed in a Dockerfile: RUN already runs as the current USER",
        "switch USER around the command instead",
      ),
    );
  if (segs.some((s) => /^cd\s/.test(s)))
    r.push(issue("cdInRun", "info", "best-practice", line, "cd inside RUN is easy to get wrong", "use WORKDIR"));
  if (/\bchmod\s+(?:-R\s+)?(?:0?777|a\+rwx)\b/.test(all))
    r.push(
      issue(
        "chmod777",
        "warning",
        "security",
        line,
        "chmod 777 makes files writable by everyone",
        "grant the minimum permissions, for example 755 or 644",
      ),
    );
  if (
    /--no-check-certificate|\bcurl\b[^|;&]*\s(?:-k|--insecure)\b|--insecure|strict-ssl\s+false|NODE_TLS_REJECT_UNAUTHORIZED=0|GIT_SSL_NO_VERIFY|sslverify\s*=?\s*false|--allow-unauthenticated|--allow-insecure-repositories/.test(
      all,
    )
  )
    r.push(
      issue(
        "tlsVerifyDisabled",
        "error",
        "security",
        line,
        "TLS or signature verification is disabled",
        "install the CA certificate instead of disabling verification",
      ),
    );
  if (/https?:\/\/[^\s/@:]+:[^\s/@]+@/.test(all))
    r.push(
      issue(
        "credentialsInUrl",
        "error",
        "security",
        line,
        "a URL with user:password@ is embedded in the command",
        "use a BuildKit secret mount or an auth header from a secret",
      ),
    );
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(all))
    r.push(issue("privateKeyInline", "error", "security", line, "a private key is written inside the Dockerfile"));
  if (hasWord(all, /\bwget\b/) && hasWord(all, /\bcurl\b/))
    r.push(issue("curlAndWget", "info", "best-practice", line, "both curl and wget are used", "use one of them"));
  if (/\bdocker\s+(?:run|exec|build)\b/.test(all))
    r.push(issue("dockerInDocker", "info", "best-practice", line, "the docker CLI is called inside the build"));
  void expandVars;
}

/** Convenience: lint raw text. */
export const lintText = (text: string, o?: { onlyCategory?: Category }): { df: Dockerfile; issues: Issue[] } => {
  const df = parseDockerfile(text);
  return { df, issues: lintDockerfile(df, o) };
};
