/* Docker Tools: command builder, parser, validator and formatter, plus the generators for run, create, build, buildx, login, logout, context and compose. The generators for the other subcommands are in commands-more.ts. (part 2 of 3) */
import { CLI } from "./commands-p1";
import { comment, type CmdDef } from "../core/cmdgen";
import { type ParsedCommand } from "../core/cli-flags";
import { fail } from "../core/errors";
import {
  commandWords,
  isSecretName,
  joinCommand,
  mask,
  maskUrlCredentials,
  parseImageRef,
  requireText,
  type Shell,
} from "../core/docker-common";
import { limit, mk, O, se, tx } from "../core/kit";
import { out } from "../core/spec";
import { SHELL, pair, NAME_RE, vOpt, bOpt } from "./commands-p1";

export const COMPOSE: CmdDef = {
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Compose",
  sub: ["compose"],
  what: pair(
    "builds a docker compose command: files, project name, profiles, then up, down, build, logs, ps, exec, run, config, pull, push, stop, start or restart",
    "បង្កើតពាក្យបញ្ជា docker compose៖ ឯកសារ ឈ្មោះគម្រោង profiles បន្ទាប់មក up down build logs ps exec run config pull push stop start ឬ restart",
  ),
  use: pair(
    "Use it for the long form with several -f files, profiles and the options that matter for CI.",
    "ប្រើសម្រាប់ទម្រង់វែងដែលមានឯកសារ -f ច្រើន profiles និងជម្រើសដែលសំខាន់សម្រាប់ CI។",
  ),
  opts: [
    "composeFiles",
    "projectName",
    "profiles",
    "envFile",
    "verb",
    "removeOrphans",
    "volumesDown",
    "noCache",
    "buildUp",
    "detach",
    "wait",
    "follow",
    "tail",
    "services",
    "command",
  ],
  extra: {
    composeFiles: {
      kind: "m",
      flag: "--file",
      type: "textarea",
      def: "compose.yaml",
      en: "Compose files, one per line (later files override earlier ones).",
      kh: "ឯកសារ Compose មួយក្នុងមួយបន្ទាត់ (ឯកសារក្រោយជំនួសឯកសារមុន)។",
    },
    projectName: vOpt("--project-name", "Project name (empty: directory name).", "ឈ្មោះគម្រោង (ទទេ៖ ឈ្មោះថត)។"),
    profiles: {
      kind: "m",
      flag: "--profile",
      type: "textarea",
      def: "",
      en: "Profiles to enable, one per line.",
      kh: "profiles ដែលត្រូវបើក មួយក្នុងមួយបន្ទាត់។",
    },
    envFile: {
      kind: "m",
      flag: "--env-file",
      type: "textarea",
      def: "",
      en: "Environment files, one per line.",
      kh: "ឯកសារបរិស្ថាន មួយក្នុងមួយបន្ទាត់។",
    },
    verb: {
      kind: "p",
      type: "select",
      values: [
        "up",
        "down",
        "build",
        "logs",
        "ps",
        "exec",
        "run",
        "config",
        "pull",
        "push",
        "stop",
        "start",
        "restart",
        "pause",
        "unpause",
        "top",
        "images",
        "ls",
        "kill",
        "rm",
        "cp",
        "port",
        "version",
      ],
      def: "up",
      en: "Compose subcommand.",
      kh: "ពាក្យបញ្ជាមួយនៃ Compose។",
    },
    removeOrphans: bOpt(
      "--remove-orphans",
      "up/down: remove containers of services no longer in the file.",
      "up/down៖ លុប container នៃសេវាដែលលែងមានក្នុងឯកសារ។",
    ),
    volumesDown: bOpt(
      "--volumes",
      "down: also delete named volumes and their DATA. Needs the confirm option below.",
      "down៖ លុប volume មានឈ្មោះ និងទិន្នន័យរបស់វាផង។ ត្រូវការជម្រើស confirm ខាងក្រោម។",
    ),
    noCache: bOpt("--no-cache", "build: ignore the build cache.", "build៖ មិនអើពើ build cache។"),
    buildUp: bOpt("--build", "up: build images before starting.", "up៖ build រូបភាពមុនចាប់ផ្តើម។"),
    detach: bOpt("--detach", "up/run: run in the background.", "up/run៖ រត់នៅផ្ទៃខាងក្រោយ។", true),
    wait: bOpt("--wait", "up: wait until services are running or healthy.", "up៖ រង់ចាំរហូតដល់សេវារត់ ឬមានសុខភាព។"),
    follow: bOpt("--follow", "logs: stream new output.", "logs៖ ស្ទ្រីមលទ្ធផលថ្មី។"),
    tail: vOpt("--tail", "logs: lines from the end.", "logs៖ បន្ទាត់ពីចុង។"),
    services: {
      kind: "p",
      type: "text",
      def: "",
      en: "Services to act on, separated by spaces (empty: all).",
      kh: "សេវាដែលត្រូវធ្វើសកម្មភាព បំបែកដោយចន្លោះ (ទទេ៖ ទាំងអស់)។",
    },
    command: { kind: "rest", type: "text", def: "", en: "Command for exec/run.", kh: "ពាក្យបញ្ជាសម្រាប់ exec/run។" },
  },
  samples: [
    {
      composeFiles: "compose.yaml\ncompose.prod.yaml",
      projectName: "shop",
      verb: "up",
      detach: true,
      wait: true,
      removeOrphans: true,
      buildUp: true,
    },
    { composeFiles: "compose.yaml", verb: "logs", services: "api", follow: true, tail: "200", detach: false },
  ],
  rel: ["docker-compose-validator", "docker-compose-profile-generator", "docker-compose-override-generator"],
  refs: ["compose-cli", "compose-profiles", ...CLI],
};
export const composeTool = mk({
  kh: COMPOSE.kh,
  ov: [`Generates the docker compose command: ${COMPOSE.what[0]}.`, `បង្កើតពាក្យបញ្ជា docker compose៖ ${COMPOSE.what[1]}។`],
  use: COMPOSE.use,
  lim: limit(
    "down --volumes deletes the data of named volumes and is added only when you tick the confirm option; the command is never run here and files are not read.",
    "down --volumes លុបទិន្នន័យរបស់ volume មានឈ្មោះ ហើយត្រូវបានបន្ថែមតែនៅពេលអ្នកធីកជម្រើស confirm ប៉ុណ្ណោះ។ ពាក្យបញ្ជាមិនដំណើរការទីនេះទេ ហើយឯកសារមិនត្រូវបានអានទេ។",
    ["generated"],
  ),
  input: false,
  opts: [
    O.shell,
    O.multiline,
    O.confirm,
    ...COMPOSE.opts.map((n) => {
      const c = COMPOSE.extra![n];
      return {
        name: n,
        type: c.kind === "b" ? "boolean" : c.type === "select" ? "select" : c.kind === "m" ? "textarea" : "text",
        default: c.def,
        desc: [c.en, c.kh],
        ...(c.type === "select" ? { options: (c.values ?? []).map((value) => ({ value })) } : {}),
      } as import("../core/kit").DockerOption;
    }),
  ],
  s: COMPOSE.samples,
  rel: COMPOSE.rel,
  refs: COMPOSE.refs,
  run: (o) => {
    const shell = o.choice("shell", SHELL, "bash");
    const g = (n: string): string => (o.str(n, "") ?? "").trim();
    const list = (n: string): string[] =>
      g(n)
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean);
    const verb = g("verb") || "up";
    const w = ["docker", "compose"];
    for (const f of list("composeFiles")) w.push("-f", f);
    if (g("projectName")) {
      if (!NAME_RE.test(g("projectName").toLowerCase()))
        fail("badInput", { message: "project names use lower-case letters, digits, - and _" });
      w.push("-p", g("projectName"));
    }
    for (const p of list("profiles")) w.push("--profile", p);
    for (const e of list("envFile")) w.push("--env-file", e);
    w.push(verb);
    const notes: string[] = [];
    const pre: string[] = [];
    const flag = (n: string, f: string): void => {
      if (o.bool(n, false)) w.push(f);
    };
    if (verb === "up") {
      if (o.bool("detach", true)) w.push("--detach");
      flag("buildUp", "--build");
      flag("wait", "--wait");
      flag("removeOrphans", "--remove-orphans");
    } else if (verb === "down") {
      flag("removeOrphans", "--remove-orphans");
      if (o.bool("volumesDown", false)) {
        if (!o.bool("confirm", false))
          fail("badInput", { message: "down --volumes deletes data: tick 'I understand this removes data' (confirm) to include it" });
        w.push("--volumes");
        pre.push(
          comment(shell, "WARNING: --volumes deletes the DATA of named volumes. Read-only preview first:"),
          "docker compose config --volumes",
          "docker volume ls",
          "",
        );
      }
    } else if (verb === "build") flag("noCache", "--no-cache");
    else if (verb === "logs") {
      flag("follow", "--follow");
      if (g("tail")) w.push("--tail", g("tail"));
    } else if (verb === "run" && o.bool("detach", true)) w.push("--detach");
    if (["rm", "kill"].includes(verb)) notes.push("WARNING: this affects containers: preview with docker compose ps first");
    const sv = g("services")
      .split(/[\s,]+/)
      .filter(Boolean);
    for (const s of sv) if (!NAME_RE.test(s)) fail("badInput", { message: `bad service name ${s.slice(0, 30)}` });
    w.push(...sv);
    const rest = g("command");
    if ((verb === "exec" || verb === "run") && rest)
      w.push(...(rest.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((x) => x.replace(/^(["'])(.*)\1$/, "$2")));
    if ((verb === "exec" || verb === "run") && sv.length === 0) fail("emptyInput", { name: "service" });
    return out(
      [...pre, ...notes.map((n) => comment(shell, n)), joinCommand(w, shell, o.bool("multiline", true))].join("\n"),
      "docker-command.txt",
      { shell },
    );
  },
});

/** Login: the password never appears on the command line. */
export const loginTool = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Login",
  ov: [
    "Generates a docker login command that reads the password or token from standard input (--password-stdin), from an environment variable or a file, so it never appears in the process list or the shell history. Typing a password is not accepted.",
    "បង្កើតពាក្យបញ្ជា docker login ដែលអានពាក្យសម្ងាត់ ឬ token ពី standard input (--password-stdin) អថេរបរិស្ថាន ឬឯកសារ ដូច្នេះវាមិនលេចក្នុងបញ្ជីដំណើរការ ឬប្រវត្តិសែលទេ។ ការវាយពាក្យសម្ងាត់មិនត្រូវបានទទួលយកទេ។",
  ],
  use: [
    "Use it for local logins and CI jobs with a personal access token or a service-account token.",
    "ប្រើសម្រាប់ការចូលក្នុងម៉ាស៊ីន និងការងារ CI ជាមួយ personal access token ឬ token គណនីសេវា។",
  ],
  lim: limit(
    "Only the name of the variable or file is used: the secret itself is never typed here. By default Docker stores the credential unencrypted in ~/.docker/config.json unless a credential helper (osxkeychain, wincred, pass, secretservice) is set; use one on shared machines.",
    "មានតែឈ្មោះអថេរ ឬឯកសារប៉ុណ្ណោះត្រូវបានប្រើ៖ ព័ត៌មានសម្ងាត់ខ្លួនឯងមិនត្រូវបានវាយទីនេះទេ។ តាមលំនាំដើម Docker រក្សាព័ត៌មានសម្គាល់ដោយមិនអ៊ិនគ្រីបក្នុង ~/.docker/config.json លុះត្រាតែមាន credential helper (osxkeychain wincred pass secretservice)៖ ប្រើវាលើម៉ាស៊ីនចែករំលែក។",
    ["generated"],
  ),
  input: false,
  sensitive: true,
  opts: [
    O.shell,
    O.multiline,
    tx("server", "ghcr.io", "Registry host (empty: Docker Hub).", "ម៉ាស៊ីន registry (ទទេ៖ Docker Hub)។"),
    tx("username", "octocat", "User or service-account name (not a secret).", "ឈ្មោះអ្នកប្រើ ឬគណនីសេវា (មិនមែនសម្ងាត់)។"),
    se(
      "source",
      ["env", "file"],
      "env",
      "Where the password or token comes from: an environment variable or a file.",
      "កន្លែងដែលពាក្យសម្ងាត់ ឬ token មកពី៖ អថេរបរិស្ថាន ឬឯកសារ។",
    ),
    tx(
      "secretName",
      "REGISTRY_TOKEN",
      "Name of the environment variable, or path of the file, that holds the secret.",
      "ឈ្មោះអថេរបរិស្ថាន ឬផ្លូវឯកសារដែលផ្ទុកព័ត៌មានសម្ងាត់។",
    ),
  ],
  s: [
    { server: "ghcr.io", username: "octocat", source: "env", secretName: "GHCR_TOKEN" },
    { server: "registry.example.com:5000", username: "ci", source: "file", secretName: "./secrets/registry_token.txt" },
  ],
  rel: [
    "docker-logout-command-generator",
    "docker-registry-authentication-configuration-generator",
    "github-container-registry-configuration-generator",
  ],
  refs: ["login-reference", "docker-hub", ...CLI],
  run: (o) => {
    const shell = o.choice("shell", SHELL, "bash");
    const server = (o.str("server", "") ?? "").trim();
    const user = (o.str("username", "") ?? "").trim();
    const src = o.choice("source", ["env", "file"] as const, "env");
    const secret = (o.str("secretName", "") ?? "").trim();
    if (server !== "" && !/^[a-zA-Z0-9.-]+(?::\d{1,5})?(?:\/[\w./-]*)?$/.test(server))
      fail("badInput", { message: "the registry host looks wrong (example: ghcr.io or registry.example.com:5000)" });
    if (!/^[^\s]+$/.test(user)) fail("badInput", { message: "enter a user name without spaces" });
    if (src === "env" && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(secret))
      fail("badInput", { message: "enter only the NAME of an environment variable, not its value (letters, digits, underscore)" });
    if (src === "file" && (secret === "" || /[\n\r]/.test(secret)))
      fail("badInput", { message: "enter the path of the file that holds the token" });
    if (src === "env" && !isSecretName(secret) && /[a-z]{3,}.*[0-9]{3,}|^ghp_|^glpat-|^eyJ/.test(secret))
      fail("badInput", { message: "that looks like a token itself: enter the variable name instead" });
    const w = ["docker", "login", ...(server ? [server] : []), "--username", user, "--password-stdin"];
    const cmd = joinCommand(w, shell, false);
    const source =
      shell === "bash"
        ? src === "env"
          ? `printf '%s' "$${secret}" | ${cmd}`
          : `${cmd} < ${joinCommand([secret], "bash")}`
        : shell === "powershell"
          ? src === "env"
            ? `$env:${secret} | ${cmd}`
            : `Get-Content -Raw ${joinCommand([secret], "powershell")} | ${cmd}`
          : src === "env"
            ? `REM cmd cannot pipe a variable safely: put the token in a file and use the file form\n${cmd} < token.txt`
            : `${cmd} < ${joinCommand([secret], "cmd")}`;
    return out(
      [
        comment(shell, "the secret is read from standard input, never from the command line"),
        src === "env" && shell === "bash"
          ? comment(shell, `export ${secret} first (for example from your password manager); do not type the value in a shared shell`)
          : "",
        source,
      ]
        .filter(Boolean)
        .join("\n"),
      "docker-login.txt",
      { shell },
    );
  },
});

// -------------------------------------------------------------------------------------------------------------------
// Builder, parser, validator and formatter.
// -------------------------------------------------------------------------------------------------------------------

export interface Finding {
  rule: string;
  severity: "error" | "warning" | "info";
  message: string;
  fix?: string;
}
export const maskedFlag = (f: { name: string; value: string | undefined }): string | undefined => {
  if (f.value === undefined) return undefined;
  if ((f.name === "env" || f.name === "build-arg" || f.name === "label") && /^[^=]+=/.test(f.value)) {
    const k = f.value.slice(0, f.value.indexOf("="));
    return isSecretName(k) ? `${k}=${mask("")}` : f.value;
  }
  if (f.name === "password") return mask("");
  return maskUrlCredentials(f.value);
};

export function describeCommand(p: ParsedCommand) {
  return {
    subcommand: p.sub,
    knownSubcommand: p.known,
    prefix: p.prefix,
    globalFlags: p.globalFlags,
    flags: p.flags.map((f) => ({ flag: `--${f.name}`, value: maskedFlag(f) ?? null, known: f.known })),
    arguments: p.args.map((a) => maskUrlCredentials(a)),
    warnings: p.warnings,
  };
}

export function validateWords(p: ParsedCommand): Finding[] {
  const f: Finding[] = [];
  const has = (n: string): string | undefined => p.flags.find((x) => x.name === n)?.value;
  const hasFlag = (n: string): boolean => p.flags.some((x) => x.name === n);
  for (const w of p.warnings) f.push({ rule: "parse", severity: "warning", message: w });
  if (!p.known)
    f.push({
      rule: "unknownSubcommand",
      severity: "error",
      message: `docker ${p.sub || "(nothing)"} is not a subcommand this validator knows`,
      fix: "check the spelling with docker --help",
    });
  for (const x of p.flags)
    if (!x.known)
      f.push({
        rule: "unknownFlag",
        severity: "warning",
        message: `${x.raw} is not in the flag table for docker ${p.sub}`,
        fix: "check docker " + p.sub + " --help; the flag may be newer than this table or misspelled",
      });
  const need: Record<string, string> = {
    run: "an image",
    create: "an image",
    exec: "a container",
    pull: "an image",
    push: "an image",
    tag: "a source and a target",
    cp: "a source and a destination",
    logs: "a container",
    build: "a build context",
    "compose exec": "a service",
    rename: "two names",
    commit: "a container",
    login: "",
  };
  if (need[p.sub] && p.args.length === 0)
    f.push({ rule: "missingArgument", severity: "error", message: `docker ${p.sub} needs ${need[p.sub]}` });
  if ((p.sub === "tag" || p.sub === "cp" || p.sub === "rename") && p.args.length === 1)
    f.push({ rule: "missingArgument", severity: "error", message: `docker ${p.sub} needs two arguments` });
  if (p.sub === "login") {
    if (hasFlag("password"))
      f.push({
        rule: "passwordOnCommandLine",
        severity: "error",
        message: "--password puts the secret in the process list and shell history",
        fix: "use --password-stdin and pipe the secret in",
      });
    if (p.args.length === 0 && !hasFlag("username"))
      f.push({
        rule: "interactiveLogin",
        severity: "info",
        message: "without --username docker login prompts interactively (fine for a person, not for CI)",
      });
  }
  if (p.sub === "run" || p.sub === "create") {
    if (p.flags.some((x) => x.name === "privileged"))
      f.push({
        rule: "privileged",
        severity: "warning",
        message: "--privileged gives near-full host access",
        fix: "use --cap-add with the one capability you need",
      });
    if (p.flags.some((x) => x.name === "network" && x.value === "host"))
      f.push({ rule: "hostNetwork", severity: "warning", message: "--network host removes network isolation and ignores -p" });
    for (const x of p.flags) {
      if (x.name === "volume" && /docker\.sock/.test(x.value ?? ""))
        f.push({
          rule: "dockerSocket",
          severity: "warning",
          message: "mounting docker.sock gives the container control of the Docker host",
        });
      if (x.name === "volume" && /^\/:|^\/(?:etc|var|root|proc|sys):/.test(x.value ?? ""))
        f.push({
          rule: "sensitiveHostMount",
          severity: "warning",
          message: `mounting ${(x.value ?? "").split(":")[0]} from the host exposes system files`,
          fix: "mount only the folder the application needs, read-only if possible (:ro)",
        });
      if (x.name === "publish" && x.value && /^(?:\d+:)?\d+(?:\/\w+)?$/.test(x.value) && x.value.includes(":"))
        f.push({
          rule: "publishAllInterfaces",
          severity: "info",
          message: `-p ${x.value} listens on every interface`,
          fix: `use -p 127.0.0.1:${x.value} when only this machine needs the port`,
        });
      if (x.name === "env" && x.value && /^[^=]+=./.test(x.value) && isSecretName(x.value.slice(0, x.value.indexOf("="))))
        f.push({
          rule: "secretInEnv",
          severity: "warning",
          message: `${x.value.slice(0, x.value.indexOf("="))} carries a literal secret on the command line`,
          fix: "use --env-file with restricted permissions, a secret mount or pass the name only (-e NAME)",
        });
    }
    const image = p.args[0];
    if (image) {
      const r = parseImageRef(image);
      for (const i of r.issues) f.push({ rule: "imageReference", severity: "error", message: `${image}: ${i}` });
      if (r.implicitLatest || r.tag === "latest")
        f.push({
          rule: "latestTag",
          severity: "info",
          message: `${image} resolves to :latest, which changes over time`,
          fix: "pin a version tag or a digest",
        });
    }
    if (!hasFlag("name") && !hasFlag("rm") && !hasFlag("detach") && p.sub === "run")
      f.push({
        rule: "noNameNoRm",
        severity: "info",
        message: "without --name or --rm every run leaves a stopped container with a random name behind",
        fix: "add --rm for one-off runs or --name for services",
      });
    if (hasFlag("restart") && hasFlag("rm"))
      f.push({ rule: "restartWithRm", severity: "error", message: "--restart cannot be combined with --rm", fix: "remove one of them" });
    if (!hasFlag("detach") && p.flags.some((x) => x.name === "restart"))
      f.push({ rule: "restartForeground", severity: "info", message: "a restart policy is normally paired with -d" });
    const m = has("memory");
    if (m !== undefined && !/^\d+(?:\.\d+)?[bkmgBKMG]?$/.test(m))
      f.push({ rule: "memoryFormat", severity: "error", message: `--memory ${m} is not a size such as 512m or 2g` });
    if (has("cpus") !== undefined && !(Number(has("cpus")) > 0))
      f.push({ rule: "cpusFormat", severity: "error", message: "--cpus must be a positive number" });
  }
  if (p.sub === "build" || p.sub === "buildx build") {
    for (const x of p.flags)
      if (x.name === "build-arg" && x.value && isSecretName(x.value.split("=")[0]))
        f.push({
          rule: "secretBuildArg",
          severity: "warning",
          message: `${x.value.split("=")[0]} as a build argument is stored in the image history`,
          fix: "use --secret and RUN --mount=type=secret",
        });
    if (hasFlag("push") && hasFlag("load"))
      f.push({ rule: "pushAndLoad", severity: "error", message: "--push and --load cannot be combined for one output" });
    if (!p.args[0] && !p.warnings.length)
      f.push({ rule: "missingContext", severity: "error", message: "no build context (use . for the current folder)" });
  }
  const order: Record<string, number> = { error: 0, warning: 1, info: 2 };
  return f.sort((a, b) => order[a.severity] - order[b.severity]);
}

export const cmdInput = (text: string, shell: Shell): string[] => commandWords(requireText(text, "docker command"), shell);
