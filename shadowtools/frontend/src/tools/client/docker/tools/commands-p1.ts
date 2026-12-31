/* Docker Tools: command builder, parser, validator and formatter, plus the generators for run, create, build, buildx, login, logout, context and compose. The generators for the other subcommands are in commands-more.ts. (part 1 of 3) */
import { cmdTool, comment, type CmdDef, type COpt } from "../core/cmdgen";
import { fail } from "../core/errors";
import { joinCommand } from "../core/docker-common";
import { limit, mk, O, se, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";

export const CLI = ["cli-reference"];
export const SHELL = ["bash", "powershell", "cmd"] as const;
export const pair = (en: string, kh: string) => [en, kh] as const;
export const NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
export const req = (x: string): string | null => (x === "" ? "required" : null);
export const lineOpt = (flag: string, en: string, kh: string, def = ""): COpt => ({ kind: "m", flag, type: "textarea", def, en, kh });
export const vOpt = (flag: string, en: string, kh: string, def = ""): COpt => ({ kind: "v", flag, type: "text", def, en, kh });
export const bOpt = (flag: string, en: string, kh: string, def = false): COpt => ({ kind: "b", flag, def, en, kh });

export const NOTES_RUN = (v: Record<string, string | boolean>): string[] => {
  const n: string[] = [];
  if (v.privileged === true)
    n.push("WARNING: --privileged gives the container almost full access to the host; prefer --cap-add with the one capability you need");
  if (/(^|[\s,])host$/.test(String(v.network))) n.push("WARNING: --network host removes network isolation and ignores published ports");
  for (const x of String(v.volume).split("\n"))
    if (/docker\.sock/.test(x))
      n.push("WARNING: mounting docker.sock gives the container control of the whole Docker host (root-equivalent)");
  for (const x of String(v.publish).split("\n").filter(Boolean))
    if (!/^(?:\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-f:]+\]):/i.test(x) && x.includes(":"))
      n.push(`note: ${x} listens on every network interface; use 127.0.0.1:${x} if only this machine needs it`);
  if (/(:latest)?$/.test(String(v.image)) && !/[:@]/.test(String(v.image)))
    n.push("tip: the image has no tag, so :latest is used; pin a version for reproducible runs");
  return n;
};

export const RUN_DEF: CmdDef = {
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Run",
  sub: ["run"],
  what: pair(
    "creates and starts a container from an image with ports, volumes, environment, limits and a restart policy",
    "បង្កើត និងចាប់ផ្តើម container ពីរូបភាពជាមួយច្រក volume បរិស្ថាន ដែនកំណត់ និងគោលនយោបាយចាប់ផ្តើមឡើងវិញ",
  ),
  use: pair(
    "Use it to get a correct docker run line for any shell, with safer defaults and warnings for risky options.",
    "ប្រើដើម្បីទទួលបានបន្ទាត់ docker run ត្រឹមត្រូវសម្រាប់សែលណាមួយ ជាមួយលំនាំដើមសុវត្ថិភាពជាង និងការព្រមានសម្រាប់ជម្រើសគ្រោះថ្នាក់។",
  ),
  opts: [
    "detach",
    "interactive",
    "tty",
    "rm",
    "name",
    "publish",
    "env",
    "volume",
    "network",
    "restart",
    "user",
    "workdir",
    "cpus",
    "memory",
    "readOnly",
    "init",
    "privileged",
    "capDrop",
    "securityOpt",
    "platform",
    "pull",
    "image",
    "command",
  ],
  over: { restart: { def: "" }, detach: { def: true }, image: { def: "nginx:1.27-alpine" } },
  extra: {
    init: bOpt(
      "--init",
      "Run an init process (tini) as PID 1 so zombies are reaped and signals are forwarded.",
      "ដំណើរការ init (tini) ជា PID 1 ដើម្បីប្រមូលដំណើរការ zombie និងបញ្ជូនសញ្ញា។",
    ),
    capDrop: lineOpt(
      "--cap-drop",
      "Capabilities to drop, one per line (ALL drops every capability).",
      "សមត្ថភាពដែលត្រូវលុប មួយក្នុងមួយបន្ទាត់ (ALL លុបសមត្ថភាពទាំងអស់)។",
    ),
    securityOpt: lineOpt(
      "--security-opt",
      "Security options, one per line (no-new-privileges, seccomp=profile.json).",
      "ជម្រើសសុវត្ថិភាព មួយក្នុងមួយបន្ទាត់ (no-new-privileges seccomp=profile.json)។",
    ),
    pull: {
      kind: "v",
      flag: "--pull",
      type: "select",
      values: ["", "missing", "always", "never"],
      def: "",
      en: "When to pull the image.",
      kh: "ពេលណាទាញរូបភាព។",
    },
  },
  sensitive: true,
  notes: (v) => NOTES_RUN(v),
  lim: pair(
    "Secret-looking environment values are replaced with a reference to your shell variable.",
    "តម្លៃបរិស្ថានដែលមើលទៅដូចសម្ងាត់ត្រូវបានជំនួសដោយការយោងទៅអថេរសែលរបស់អ្នក។",
  ),
  samples: [
    {
      image: "nginx:1.27-alpine",
      name: "web",
      detach: true,
      publish: "127.0.0.1:8080:80",
      restart: "unless-stopped",
      readOnly: true,
      capDrop: "ALL",
      securityOpt: "no-new-privileges:true",
    },
    {
      image: "postgres:17",
      name: "db",
      detach: true,
      env: "POSTGRES_USER=app\nPOSTGRES_PASSWORD=real-secret",
      volume: "pgdata:/var/lib/postgresql/data",
      memory: "1g",
      cpus: "1.5",
      restart: "unless-stopped",
    },
  ],
  rel: ["docker-create-command-generator", "docker-run-to-docker-compose", "docker-command-validator"],
  refs: ["run-reference", ...CLI],
};
export const CREATE_DEF: CmdDef = {
  ...RUN_DEF,
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Create",
  sub: ["create"],
  what: pair(
    "creates a container without starting it (start it later with docker start)",
    "បង្កើត container ដោយមិនចាប់ផ្តើម (ចាប់ផ្តើមពេលក្រោយដោយ docker start)",
  ),
  use: pair(
    "Use it to prepare a container, inspect or copy files into it, and start it when ready.",
    "ប្រើដើម្បីរៀបចំ container ពិនិត្យ ឬចម្លងឯកសារចូល ហើយចាប់ផ្តើមពេលរួចរាល់។",
  ),
  opts: RUN_DEF.opts.filter((x) => x !== "detach" && x !== "rm"),
  samples: [
    { image: "alpine:3.20", name: "tool", command: "sleep 3600" },
    { image: "redis:7", name: "cache", publish: "127.0.0.1:6379:6379", memory: "256m" },
  ],
  rel: ["docker-run-command-generator", "docker-start-command-generator", "docker-cp-command-generator"],
  refs: ["run-reference", ...CLI],
};

export const BUILD_OPTS = [
  "file",
  "tag",
  "buildArg",
  "target",
  "platform",
  "noCache",
  "pullBase",
  "push",
  "load",
  "cacheFrom",
  "cacheTo",
  "secret",
  "ssh",
  "progress",
  "provenanceOff",
  "context",
];
export const BUILD_EXTRA: Record<string, COpt> = {
  file: vOpt("--file", "Dockerfile path (empty: Dockerfile in the context).", "ផ្លូវ Dockerfile (ទទេ៖ Dockerfile ក្នុង context)។"),
  tag: lineOpt("--tag", "Image names and tags, one per line.", "ឈ្មោះរូបភាព និង tag មួយក្នុងមួយបន្ទាត់។", "myapp:1.0"),
  buildArg: {
    ...lineOpt(
      "--build-arg",
      "Build arguments, one per line (KEY=value; secret-looking names are replaced by a shell reference).",
      "អាគុយម៉ង់ build មួយក្នុងមួយបន្ទាត់ (KEY=value ឈ្មោះដែលមើលទៅដូចសម្ងាត់ត្រូវបានជំនួសដោយការយោងសែល)។",
    ),
    flag: "--build-arg",
  },
  target: vOpt("--target", "Stage of a multi-stage Dockerfile to build.", "ដំណាក់កាលនៃ Dockerfile ពហុដំណាក់កាលដែលត្រូវ build។"),
  noCache: bOpt("--no-cache", "Ignore the build cache.", "មិនអើពើ build cache។"),
  pullBase: bOpt("--pull", "Always try to pull newer base images.", "ព្យាយាមទាញរូបភាពមូលដ្ឋានថ្មីជានិច្ច។"),
  push: bOpt("--push", "Push the image after the build (BuildKit).", "រុញរូបភាពបន្ទាប់ពី build (BuildKit)។"),
  load: bOpt("--load", "Load the result into the local image store (single platform).", "ផ្ទុកលទ្ធផលទៅក្នុងឃ្លាំងរូបភាពក្នុងម៉ាស៊ីន (ប្រព័ន្ធតែមួយ)។"),
  cacheFrom: lineOpt(
    "--cache-from",
    "Cache sources, one per line (type=registry,ref=...).",
    "ប្រភព cache មួយក្នុងមួយបន្ទាត់ (type=registry,ref=...)។",
  ),
  cacheTo: lineOpt(
    "--cache-to",
    "Cache destinations, one per line (type=registry,ref=...,mode=max).",
    "គោលដៅ cache មួយក្នុងមួយបន្ទាត់ (type=registry,ref=...,mode=max)។",
  ),
  secret: lineOpt(
    "--secret",
    "Build secrets, one per line (id=npmrc,src=$HOME/.npmrc): the file is mounted only during the RUN that asks for it.",
    "build secrets មួយក្នុងមួយបន្ទាត់ (id=npmrc,src=$HOME/.npmrc)៖ ឯកសារត្រូវបានម៉ោនតែក្នុង RUN ដែលស្នើសុំប៉ុណ្ណោះ។",
  ),
  ssh: lineOpt("--ssh", "SSH agent sockets or keys to expose to the build (default).", "ssh agent ឬ key ដែលត្រូវបង្ហាញដល់ build (default)។"),
  progress: {
    kind: "v",
    flag: "--progress",
    type: "select",
    values: ["", "auto", "plain", "tty", "quiet"],
    def: "",
    en: "Progress output type.",
    kh: "ប្រភេទលទ្ធផលវឌ្ឍនភាព។",
  },
  provenanceOff: bOpt(
    "--provenance=false",
    "Disable the provenance attestation (smaller manifest, less supply-chain information).",
    "បិទ attestation provenance (manifest តូចជាង ព័ត៌មានខ្សែសង្វាក់ផ្គត់ផ្គង់តិចជាង)។",
  ),
  context: {
    kind: "p",
    type: "text",
    def: ".",
    en: "Build context: a directory, URL or - for stdin.",
    kh: "context របស់ build៖ ថត URL ឬ - សម្រាប់ stdin។",
    check: req,
  },
};
export const BUILD_NOTES = (v: Record<string, string | boolean>): string[] => {
  const n: string[] = [];
  if (v.push === true && v.load === true)
    n.push("WARNING: --push and --load together are not allowed by buildx for one output; choose one");
  if (/,/.test(String(v.platform)) && v.load === true)
    n.push("WARNING: --load cannot load a multi-platform result; push it instead or build one platform");
  if (v.noCache === true) n.push("note: --no-cache rebuilds every layer and is slow; use it only to rule out a stale cache");
  return n;
};
export const BUILD_DEF: CmdDef = {
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Build",
  sub: ["build"],
  what: pair(
    "builds an image from a Dockerfile and a context, with build arguments, targets, cache and secrets",
    "build រូបភាពពី Dockerfile និង context ជាមួយអាគុយម៉ង់ build គោលដៅ cache និង secrets",
  ),
  use: pair(
    "Use it for a correct build line, with BuildKit secrets instead of build arguments for credentials.",
    "ប្រើសម្រាប់បន្ទាត់ build ត្រឹមត្រូវ ជាមួយ BuildKit secrets ជំនួសអាគុយម៉ង់ build សម្រាប់ព័ត៌មានសម្ងាត់។",
  ),
  opts: BUILD_OPTS,
  over: { platform: { kind: "v", flag: "--platform" } },
  extra: BUILD_EXTRA,
  sensitive: true,
  notes: BUILD_NOTES,
  lim: pair(
    "Build arguments are visible in the image history: never pass a password as one; use the secret option.",
    "អាគុយម៉ង់ build អាចមើលឃើញក្នុងប្រវត្តិរូបភាព៖ កុំបញ្ជូនពាក្យសម្ងាត់ជាអាគុយម៉ង់ ប្រើជម្រើស secret។",
  ),
  samples: [
    { context: ".", tag: "myapp:1.0\nmyapp:latest", file: "Dockerfile", target: "runtime", buildArg: "VERSION=1.0\nNPM_TOKEN=abc123" },
    { context: "./api", tag: "ghcr.io/example/api:2.1.0", platform: "linux/amd64", secret: "id=npmrc,src=$HOME/.npmrc", noCache: true },
  ],
  rel: ["docker-buildx-command-generator", "dockerfile-generator", "docker-image-multi-architecture-build-generator"],
  refs: ["build-cache", "buildkit", ...CLI],
};
export const BUILDX_DEF: CmdDef = {
  ...BUILD_DEF,
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Buildx",
  sub: ["buildx", "build"],
  what: pair(
    "builds with Buildx and BuildKit: multi-platform images, registry cache and direct push",
    "build ជាមួយ Buildx និង BuildKit៖ រូបភាពពហុប្រព័ន្ធ registry cache និងការរុញដោយផ្ទាល់",
  ),
  use: pair(
    "Use it to build for several CPU architectures in one command and push the manifest list.",
    "ប្រើដើម្បី build សម្រាប់ស្ថាបត្យកម្ម CPU ច្រើនក្នុងពាក្យបញ្ជាតែមួយ ហើយរុញបញ្ជី manifest។",
  ),
  opts: ["builder", ...BUILD_OPTS],
  extra: {
    ...BUILD_EXTRA,
    builder: vOpt("--builder", "Builder instance to use (docker buildx ls).", "builder ដែលត្រូវប្រើ (docker buildx ls)។"),
  },
  samples: [
    {
      context: ".",
      tag: "ghcr.io/example/app:1.0",
      platform: "linux/amd64,linux/arm64",
      push: true,
      cacheFrom: "type=registry,ref=ghcr.io/example/app:cache",
      cacheTo: "type=registry,ref=ghcr.io/example/app:cache,mode=max",
      builder: "",
    },
    { context: ".", tag: "app:dev", platform: "linux/arm64", load: true, builder: "multiarch" },
  ],
  rel: ["docker-build-command-generator", "docker-image-multi-architecture-build-generator", "docker-image-platform-validator"],
  refs: ["buildkit", "build-cache", ...CLI],
};

export const CTX: CmdDef = {
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Context",
  sub: ["context"],
  what: pair(
    "creates, lists, uses, inspects or removes Docker contexts (named connections to a Docker host such as an SSH remote)",
    "បង្កើត រាយ ប្រើ ពិនិត្យ ឬលុប Docker contexts (ការតភ្ជាប់មានឈ្មោះទៅម៉ាស៊ីន Docker ដូចជាម៉ាស៊ីនពីចម្ងាយ SSH)",
  ),
  use: pair(
    "Use it to point the CLI at a remote host over SSH instead of exposing the Docker TCP port.",
    "ប្រើដើម្បីចង្អុលស្ថានីយទៅម៉ាស៊ីនពីចម្ងាយតាម SSH ជំនួសការបើកច្រក TCP របស់ Docker។",
  ),
  opts: ["action", "contextName", "host", "description"],
  extra: {
    action: {
      kind: "p",
      type: "select",
      values: ["create", "ls", "use", "inspect", "rm"],
      def: "create",
      en: "What to do with contexts.",
      kh: "អ្វីដែលត្រូវធ្វើជាមួយ contexts។",
    },
    contextName: {
      kind: "p",
      type: "text",
      def: "",
      en: "Context name (not needed for ls).",
      kh: "ឈ្មោះ context (មិនចាំបាច់សម្រាប់ ls)។",
      check: (x) => (x === "" || NAME_RE.test(x) ? null : "names may contain letters, digits, _ . - only"),
    },
    host: vOpt(
      "--docker",
      "Docker host for create, for example host=ssh://deploy@server.example.com. Prefer ssh:// over tcp://.",
      "ម៉ាស៊ីន Docker សម្រាប់ create ឧទាហរណ៍ host=ssh://deploy@server.example.com។ ចូលចិត្ត ssh:// ជាង tcp://។",
      "host=ssh://deploy@server.example.com",
    ),
    description: vOpt("--description", "Description for create.", "ការពិពណ៌នាសម្រាប់ create។"),
  },
  notes: (v) =>
    /tcp:\/\//.test(String(v.host)) && !/tls/.test(String(v.host))
      ? ["WARNING: tcp:// without TLS exposes full control of the host to the network: use ssh:// or a TLS-verified endpoint"]
      : [],
  samples: [
    { action: "create", contextName: "prod", host: "host=ssh://deploy@server.example.com", description: "production host" },
    { action: "use", contextName: "prod", host: "", description: "" },
  ],
  rel: ["docker-system-info-command-generator", "docker-command-builder", "docker-login-command-generator"],
  refs: ["engine-security", ...CLI],
};

export const base = (def: CmdDef): DockerTool => cmdTool(def);

/** Rewrites the generated Context command: the action is the verb, not a flag. */
export const contextTool = mk({
  kh: CTX.kh,
  ov: [`Generates the docker context command: ${CTX.what[0]}.`, `បង្កើតពាក្យបញ្ជា docker context៖ ${CTX.what[1]}។`],
  use: CTX.use,
  lim: limit(
    "The command is only generated and never run here; removing a context only deletes the saved connection, not the remote host.",
    "ពាក្យបញ្ជាត្រូវបានបង្កើតតែប៉ុណ្ណោះ ហើយមិនដំណើរការទីនេះទេ៖ ការលុប context លុបតែការតភ្ជាប់ដែលបានរក្សាទុក មិនមែនម៉ាស៊ីនពីចម្ងាយទេ។",
    ["generated"],
  ),
  input: false,
  opts: [
    O.shell,
    O.multiline,
    se("action", ["create", "ls", "use", "inspect", "rm"], "create", "What to do with contexts.", "អ្វីដែលត្រូវធ្វើជាមួយ contexts។"),
    tx("contextName", "prod", "Context name (not needed for ls).", "ឈ្មោះ context (មិនចាំបាច់សម្រាប់ ls)។"),
    tx(
      "host",
      "host=ssh://deploy@server.example.com",
      "Docker endpoint for create (prefer ssh:// over tcp://).",
      "ចំណុចបញ្ចប់ Docker សម្រាប់ create (ចូលចិត្ត ssh:// ជាង tcp://)។",
    ),
    tx("description", "", "Description for create.", "ការពិពណ៌នាសម្រាប់ create។"),
  ],
  s: CTX.samples,
  rel: CTX.rel,
  refs: CTX.refs,
  run: (o) => {
    const shell = o.choice("shell", SHELL, "bash");
    const action = o.choice("action", ["create", "ls", "use", "inspect", "rm"] as const, "create");
    const name = (o.str("contextName", "") ?? "").trim();
    if (action !== "ls" && !NAME_RE.test(name)) fail("badInput", { message: "enter a context name (letters, digits, _ . -)" });
    const w = ["docker", "context", action];
    const host = (o.str("host", "") ?? "").trim();
    const desc = (o.str("description", "") ?? "").trim();
    const notes: string[] = [];
    if (action === "create") {
      if (!/^host=(ssh|tcp|unix|npipe):\/\//.test(host)) fail("badInput", { message: "host must look like host=ssh://user@server" });
      if (/tcp:\/\//.test(host))
        notes.push("WARNING: tcp:// without TLS exposes full control of the host to the network: use ssh:// or a TLS-verified endpoint");
      if (desc) w.push("--description", desc);
      w.push("--docker", host, name);
    } else if (action !== "ls") w.push(name);
    const pre =
      action === "rm" ? [comment(shell, "WARNING: removes the saved connection only. Check the list first:"), "docker context ls", ""] : [];
    return out(
      [...pre, ...notes.map((n) => comment(shell, n)), joinCommand(w, shell, o.bool("multiline", true))].join("\n"),
      "docker-command.txt",
      { shell },
    );
  },
});

export const LOGOUT: CmdDef = {
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Logout",
  sub: ["logout"],
  what: pair(
    "removes the stored credentials for a registry from the Docker config",
    "លុបព័ត៌មានសម្គាល់ដែលបានរក្សាទុកសម្រាប់ registry ពីការកំណត់ Docker",
  ),
  use: pair("Use it on shared machines and CI runners after the job ends.", "ប្រើលើម៉ាស៊ីនចែករំលែក និង CI runner បន្ទាប់ពីការងារបញ្ចប់។"),
  opts: ["server"],
  over: { server: { en: "Registry host to log out of (empty: Docker Hub).", kh: "ម៉ាស៊ីន registry ដែលត្រូវចេញពី (ទទេ៖ Docker Hub)។" } },
  samples: [{ server: "ghcr.io" }, { server: "" }],
  rel: ["docker-login-command-generator", "docker-registry-authentication-configuration-generator", "docker-image-push-command-builder"],
  refs: ["login-reference", ...CLI],
};
