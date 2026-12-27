/* Docker Tools: Dockerfile generators and the editor. Every output is a complete, valid Dockerfile (or instruction) that the shared parser re-reads in the tests. (part 2 of 3) */
import { userLines } from "../core/dockerfile-gen";
import { requireText, clip, isSecretName } from "../core/docker-common";
import { printInstruction } from "../core/dockerfile";
import { copyLine, HC_KINDS, HC_TOOL, healthcheckLine, type Family, type HcKind } from "../core/dockerfile-gen";
import { bo, limit, mk, nu, se, ta, tx, type DockerTool } from "../core/kit";
import { fail } from "../core/errors";
import { out } from "../core/spec";
import { REFS, GEN_LIMIT, langOpt, verOpt, portOpt, startOpt, ms, nr, hcO, parse, gen } from "./dockerfile-more-p1";

export const dockerfileMorePart1: Record<string, DockerTool> = {
  "dockerfile-generator": mk({
    kh: "កម្មវិធីបង្កើត Dockerfile",
    ov: [
      "Generates a ready-to-edit Dockerfile for Node.js, Python, Java, Go, Rust, PHP, .NET, Ruby or a static site, with pinned version tags, a cache-friendly layer order, an optional unprivileged user and a HEALTHCHECK.",
      "បង្កើត Dockerfile ដែលរួចរាល់កែសម្រាប់ Node.js Python Java Go Rust PHP .NET Ruby ឬគេហទំព័រឋិតិវន្ត ជាមួយ tag កំណែដែលបានខ្ទាស់ លំដាប់ស្រទាប់ងាយ cache អ្នកប្រើគ្មានឯកសិទ្ធិ និង HEALTHCHECK ជាជម្រើស។",
    ],
    use: [
      "Use it to start a new project's Dockerfile with good defaults instead of copying an old one.",
      "ប្រើដើម្បីចាប់ផ្តើម Dockerfile របស់គម្រោងថ្មីជាមួយលំនាំដើមល្អ ជំនួសឲ្យការចម្លងឯកសារចាស់។",
    ],
    lim: GEN_LIMIT,
    input: false,
    opts: [langOpt, verOpt, portOpt, ms(false), nr, hcO, startOpt],
    s: [
      { language: "node", port: 3000 },
      { language: "java", multistage: true, version: "21" },
    ],
    rel: ["dockerfile-multi-stage-build-generator", "dockerfile-linter", "dockerignore-generator"],
    refs: [...REFS, "multi-stage"],
    run: (o) => out(gen(o, o.bool("multistage", false)), "Dockerfile", { language: o.str("language", "node") ?? "node" }),
  }),
  "dockerfile-multi-stage-build-generator": mk({
    kh: "កម្មវិធីបង្កើត Multi-Stage Build",
    ov: [
      "Generates a multi-stage Dockerfile: dependencies, build and a small runtime stage that copies only the built output, with BuildKit cache mounts where the toolchain supports them.",
      "បង្កើត Dockerfile multi-stage៖ dependency build និងដំណាក់កាល runtime តូចដែលចម្លងតែលទ្ធផលដែលបាន build ជាមួយ cache mount របស់ BuildKit កន្លែងដែល toolchain គាំទ្រ។",
    ],
    use: [
      "Use it to keep compilers and dev dependencies out of the final image.",
      "ប្រើដើម្បីរក្សា compiler និង dev dependency ឲ្យនៅក្រៅរូបភាពចុងក្រោយ។",
    ],
    lim: GEN_LIMIT,
    input: false,
    opts: [langOpt, verOpt, portOpt, nr, hcO, startOpt],
    s: [{ language: "go" }, { language: "python", version: "3.13", nonRoot: false }],
    rel: ["dockerfile-generator", "dockerfile-multi-stage-build-converter", "dockerfile-layer-analyzer"],
    refs: ["multi-stage", ...REFS],
    run: (o) => out(gen(o, true), "Dockerfile"),
  }),
  "dockerfile-multi-stage-build-converter": mk({
    kh: "កម្មវិធីបម្លែងទៅ Multi-Stage Build",
    ov: [
      "Converts a single-stage Dockerfile into two stages: everything up to the last build step stays in a build stage, and a runtime stage on the image you choose copies only the artifact paths you list, keeping the original ENV, EXPOSE, USER, HEALTHCHECK, ENTRYPOINT and CMD.",
      "បម្លែង Dockerfile ដំណាក់កាលតែមួយទៅជាពីរដំណាក់កាល៖ អ្វីៗរហូតដល់ជំហាន build ចុងក្រោយនៅក្នុងដំណាក់កាល build ហើយដំណាក់កាល runtime លើរូបភាពដែលអ្នកជ្រើសរើសចម្លងតែផ្លូវ artifact ដែលអ្នករាយ រក្សា ENV EXPOSE USER HEALTHCHECK ENTRYPOINT និង CMD ដើម។",
    ],
    use: [
      "Use it to shrink an existing image whose Dockerfile builds and runs in the same stage.",
      "ប្រើដើម្បីបង្រួមរូបភាពដែល Dockerfile របស់វា build និងរត់ក្នុងដំណាក់កាលតែមួយ។",
    ],
    lim: limit(
      "You must say which paths are the build output and which runtime image can run them; the tool cannot know whether the runtime image has the libraries the program needs (for example glibc versus musl). Build and test the result.",
      "អ្នកត្រូវតែប្រាប់ផ្លូវណាជាលទ្ធផល build និងរូបភាព runtime ណាអាចរត់វា ឧបករណ៍មិនអាចដឹងថារូបភាព runtime មានបណ្ណាល័យដែលកម្មវិធីត្រូវការឬអត់ (ឧទាហរណ៍ glibc ធៀបនឹង musl)។ សូម build និងសាកល្បងលទ្ធផល។",
      ["static"],
    ),
    opts: [
      tx("runtimeImage", "alpine:3.20", "Image of the final runtime stage.", "រូបភាពនៃដំណាក់កាល runtime ចុងក្រោយ។"),
      ta(
        "artifacts",
        "Paths (inside the build stage) to copy into the runtime stage, one per line; write source:destination to rename.",
        "ផ្លូវ (ក្នុងដំណាក់កាល build) ដែលត្រូវចម្លងទៅដំណាក់កាល runtime មួយក្នុងមួយបន្ទាត់។ សរសេរ source:destination ដើម្បីប្តូរឈ្មោះ។",
        "/app/app",
      ),
      bo("nonRoot", true, "Add an unprivileged user to the runtime stage.", "បន្ថែមអ្នកប្រើគ្មានឯកសិទ្ធិទៅដំណាក់កាល runtime។"),
    ],
    s: [
      {
        input: 'FROM golang:1.23-alpine\nWORKDIR /src\nCOPY . .\nRUN go build -o /app/app .\nEXPOSE 8080\nENTRYPOINT ["/app/app"]',
        runtimeImage: "alpine:3.20",
        artifacts: "/app/app",
      },
      {
        input:
          'FROM node:22\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci\nCOPY . .\nRUN npm run build\nENV NODE_ENV=production\nEXPOSE 3000\nCMD ["node", "dist/main.js"]',
        runtimeImage: "node:22-alpine",
        artifacts: "/app/dist:/app/dist\n/app/package.json:/app/package.json",
      },
    ],
    rel: ["dockerfile-multi-stage-build-generator", "dockerfile-layer-analyzer", "docker-image-optimization-advisor"],
    refs: ["multi-stage", ...REFS],
    run: (o, text) => {
      const df = parse(text);
      if (df.stages.length !== 1) fail("badInput", { message: "this converter needs a single-stage Dockerfile (exactly one FROM)" });
      const st = df.stages[0];
      const rt = (o.str("runtimeImage", "alpine:3.20") ?? "alpine:3.20").trim();
      const arts = (o.str("artifacts", "", true, null, 20_000) ?? "")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const meta = new Set(["ENV", "EXPOSE", "USER", "HEALTHCHECK", "ENTRYPOINT", "CMD", "LABEL", "STOPSIGNAL", "VOLUME", "WORKDIR"]);
      const build = st.instructions.filter((i) => !["EXPOSE", "USER", "HEALTHCHECK", "ENTRYPOINT", "CMD", "STOPSIGNAL"].includes(i.cmd));
      const fam: Family = /alpine|busybox/.test(rt) ? "alpine" : "debian";
      const lines: string[] = [];
      for (const a of df.globalArgs) lines.push(printInstruction(a));
      lines.push(`FROM ${st.base} AS build`, ...build.map((i) => printInstruction(i)), "", `FROM ${rt}`);
      const wd = [...st.instructions].reverse().find((i) => i.cmd === "WORKDIR");
      if (o.bool("nonRoot", true)) lines.push(...userLines(fam));
      if (wd) lines.push(printInstruction(wd));
      for (const a of arts) {
        const [src, dst] = a.includes(":") ? (a.split(":") as [string, string]) : [a, a];
        lines.push(`COPY${o.bool("nonRoot", true) ? " --chown=app:app" : ""} --from=build ${src} ${dst}`);
      }
      for (const i of st.instructions) if (meta.has(i.cmd) && i.cmd !== "WORKDIR" && i.cmd !== "USER") lines.push(printInstruction(i));
      const users = st.instructions.filter((i) => i.cmd === "USER");
      if (users.length > 0 && !o.bool("nonRoot", true)) lines.push(printInstruction(users[users.length - 1]));
      else if (o.bool("nonRoot", true)) lines.push("USER app");
      const txt = `${lines.join("\n")}\n`;
      return out(txt, "Dockerfile", { stages: 2 });
    },
  }),
  "dockerfile-health-check-generator": mk({
    kh: "កម្មវិធីបង្កើត Health Check របស់ Dockerfile",
    ov: [
      "Writes a HEALTHCHECK instruction with interval, timeout, start period and retries for an HTTP endpoint (wget, curl, python, ruby), a TCP port, PostgreSQL, MySQL, Redis or your own command, and says which tool the image needs.",
      "សរសេរពាក្យបញ្ជា HEALTHCHECK ជាមួយ interval timeout start period និង retries សម្រាប់ចំណុចបញ្ចប់ HTTP (wget curl python ruby) ច្រក TCP PostgreSQL MySQL Redis ឬពាក្យបញ្ជាផ្ទាល់ខ្លួន ហើយប្រាប់ឧបករណ៍ដែលរូបភាពត្រូវការ។",
    ],
    use: [
      "Use it so orchestrators and depends_on: service_healthy know when the app is really ready.",
      "ប្រើដើម្បីឲ្យ orchestrator និង depends_on: service_healthy ដឹងពេលកម្មវិធីរួចរាល់ពិតប្រាកដ។",
    ],
    lim: limit(
      "The check runs inside the container, so the tool it uses (wget, curl, nc...) must exist in your image; slim and distroless images often lack them. A passing check shows the probe works, not that the application is correct.",
      "ការត្រួតពិនិត្យរត់ក្នុង container ដូច្នេះឧបករណ៍ដែលវាប្រើ (wget curl nc...) ត្រូវតែមានក្នុងរូបភាពរបស់អ្នក ហើយរូបភាព slim និង distroless តែងតែខ្វះ។ ការត្រួតពិនិត្យជោគជ័យបង្ហាញថា probe ដំណើរការ មិនមែនថាកម្មវិធីត្រឹមត្រូវទេ។",
      ["generated"],
    ),
    input: false,
    opts: [
      se(
        "type",
        HC_KINDS,
        "http-wget",
        "How to probe: an HTTP URL with a tool, a TCP port, a database client or a custom command.",
        "របៀប probe៖ URL HTTP ជាមួយឧបករណ៍ ច្រក TCP កម្មវិធីភ្ញៀវមូលដ្ឋានទិន្នន័យ ឬពាក្យបញ្ជាផ្ទាល់ខ្លួន។",
      ),
      nu("port", 8080, 1, 65535, "Port to probe.", "ច្រកដែលត្រូវ probe។"),
      tx("path", "/health", "HTTP path to request.", "ផ្លូវ HTTP ដែលត្រូវស្នើ។"),
      tx("command", "", "Custom command for type cmd.", "ពាក្យបញ្ជាផ្ទាល់ខ្លួនសម្រាប់ប្រភេទ cmd។"),
      tx("interval", "30s", "Time between checks (for example 30s).", "ពេលវេលារវាងការត្រួតពិនិត្យ (ឧទាហរណ៍ 30s)។"),
      tx("timeout", "3s", "Time after which a check counts as failed.", "ពេលវេលាដែលការត្រួតពិនិត្យរាប់ជាបរាជ័យ។"),
      tx("startPeriod", "20s", "Grace period while the app starts.", "រយៈពេលអត់ឱនពេលកម្មវិធីចាប់ផ្តើម។"),
      nu("retries", 3, 1, 20, "Consecutive failures before the container is unhealthy.", "ការបរាជ័យជាប់ៗគ្នាមុន container ក្លាយជាមិនមានសុខភាព។"),
    ],
    s: [
      { type: "http-wget", port: 8080, path: "/actuator/health" },
      { type: "pg", port: 5432, interval: "10s", retries: 5 },
    ],
    rel: ["docker-compose-health-check-generator", "docker-container-health-check-analyzer", "dockerfile-generator"],
    refs: REFS,
    run: (o) => {
      const kind = o.choice("type", HC_KINDS, "http-wget") as HcKind;
      const dur = (n: string, d: string): string => {
        const v = (o.str(n, d) ?? d).trim();
        if (!/^(?:\d+(?:ms|s|m|h))+$/.test(v)) fail("badInput", { message: "duration" });
        return v;
      };
      const line = healthcheckLine({
        kind,
        port: o.int("port", 8080, 1, 65535),
        path: o.str("path", "/health") ?? "/health",
        command: o.str("command", "") ?? "",
        interval: dur("interval", "30s"),
        timeout: dur("timeout", "3s"),
        startPeriod: dur("startPeriod", "20s"),
        retries: o.int("retries", 3, 1, 20),
      });
      return out(`# needs: ${HC_TOOL[kind]}\n${line}\n`, "healthcheck.Dockerfile", { type: kind });
    },
  }),
  "dockerfile-non-root-user-generator": mk({
    kh: "កម្មវិធីបង្កើតអ្នកប្រើមិនមែន Root សម្រាប់ Dockerfile",
    ov: [
      "Writes the instructions to run as an unprivileged user: a system group and user with a fixed numeric uid and gid (Debian or Alpine syntax), ownership of the app directory, and USER with the numeric id so Kubernetes runAsNonRoot can verify it.",
      "សរសេរពាក្យបញ្ជាដើម្បីរត់ជាអ្នកប្រើគ្មានឯកសិទ្ធិ៖ ក្រុម និងអ្នកប្រើប្រព័ន្ធដែលមាន uid និង gid ជាលេខថេរ (វាក្យសម្ព័ន្ធ Debian ឬ Alpine) កម្មសិទ្ធិថតកម្មវិធី និង USER ដោយលេខសម្គាល់ ដើម្បីឲ្យ Kubernetes runAsNonRoot អាចផ្ទៀងផ្ទាត់។",
    ],
    use: ["Use it to drop root privileges in the final stage of any image.", "ប្រើដើម្បីលុបឯកសិទ្ធិ root ក្នុងដំណាក់កាលចុងក្រោយនៃរូបភាពណាមួយ។"],
    lim: limit(
      "Files the app writes at runtime need a writable, owned directory (or a volume); ports below 1024 cannot be bound without extra capabilities. Distroless images already ship a nonroot user and need no RUN.",
      "ឯកសារដែលកម្មវិធីសរសេរពេលរត់ត្រូវការថតដែលសរសេរបាន និងមានម្ចាស់ (ឬ volume)។ ច្រកក្រោម 1024 មិនអាចចងបានទេដោយគ្មាន capability បន្ថែម។ រូបភាព distroless មានអ្នកប្រើ nonroot រួចហើយ ហើយមិនត្រូវការ RUN ទេ។",
      ["generated"],
    ),
    input: false,
    opts: [
      se(
        "family",
        ["debian", "alpine"],
        "debian",
        "Base image family: Debian/Ubuntu (useradd) or Alpine (adduser).",
        "គ្រួសាររូបភាពមូលដ្ឋាន៖ Debian/Ubuntu (useradd) ឬ Alpine (adduser)។",
      ),
      tx("user", "app", "User and group name.", "ឈ្មោះអ្នកប្រើ និងក្រុម។"),
      nu("uid", 10001, 1000, 65534, "Numeric user and group id (1000 or higher).", "លេខសម្គាល់អ្នកប្រើ និងក្រុម (1000 ឬខ្ពស់ជាង)។"),
      tx("workdir", "/app", "Application directory that the user must own.", "ថតកម្មវិធីដែលអ្នកប្រើត្រូវមានកម្មសិទ្ធិ។"),
      bo("home", false, "Create a home directory.", "បង្កើតថតផ្ទះ។"),
    ],
    s: [{ family: "debian" }, { family: "alpine", user: "svc", uid: 20000, workdir: "/srv/app", home: true }],
    rel: ["dockerfile-security-analyzer", "dockerfile-generator", "docker-compose-security-analyzer"],
    refs: ["engine-security", "dockerfile-best-practices", "rootless"],
    run: (o) => {
      const user = (o.str("user", "app") ?? "app").trim();
      if (!/^[a-z_][a-z0-9_-]{0,30}$/.test(user)) fail("badInput", { message: "user" });
      const uid = o.int("uid", 10001, 1000, 65534);
      const wd = o.str("workdir", "/app") ?? "/app";
      const fam = (o.str("family", "debian") ?? "debian") as Family;
      const text = [
        ...userLines(fam, user, uid, o.bool("home", false)),
        `WORKDIR ${wd}`,
        `COPY --chown=${user}:${user} . .`,
        `USER ${uid}:${uid}`,
      ].join("\n");
      return out(`${text}\n`, "non-root.Dockerfile");
    },
  }),
  "dockerfile-build-argument-generator": mk({
    kh: "កម្មវិធីបង្កើត Build Argument របស់ Dockerfile",
    ov: [
      "Turns a list of NAME=default lines into ARG instructions (before FROM when they select the base image, after FROM otherwise), with the matching docker build --build-arg flags for bash, PowerShell and cmd. Names that look like secrets are refused with advice to use BuildKit secrets.",
      "បម្លែងបញ្ជីបន្ទាត់ NAME=default ទៅជាពាក្យបញ្ជា ARG (មុន FROM ពេលវាជ្រើសរូបភាពមូលដ្ឋាន ក្រោយ FROM ក្នុងករណីផ្សេង) ជាមួយទង់ docker build --build-arg ដែលត្រូវគ្នាសម្រាប់ bash PowerShell និង cmd។ ឈ្មោះដែលមើលទៅដូចព័ត៌មានសម្ងាត់ត្រូវបានបដិសេធជាមួយដំបូន្មានប្រើ BuildKit secrets។",
    ],
    use: [
      "Use it to parametrise versions and base images without editing the Dockerfile.",
      "ប្រើដើម្បីកំណត់ប៉ារ៉ាម៉ែត្រកំណែ និងរូបភាពមូលដ្ឋានដោយមិនកែ Dockerfile។",
    ],
    lim: limit(
      "Build arguments are stored in the image history: never pass passwords, tokens or keys as ARG. Use RUN --mount=type=secret instead.",
      "អាគុយម៉ង់ build ត្រូវបានរក្សាទុកក្នុងប្រវត្តិរូបភាព៖ កុំបញ្ជូនពាក្យសម្ងាត់ token ឬកូនសោជា ARG ឡើយ។ ប្រើ RUN --mount=type=secret ជំនួស។",
      ["generated"],
    ),
    opts: [
      tx(
        "baseArg",
        "",
        "ARG that selects the base image (placed before FROM), for example NODE_VERSION; empty for none.",
        "ARG ដែលជ្រើសរូបភាពមូលដ្ឋាន (ដាក់មុន FROM) ឧទាហរណ៍ NODE_VERSION។ ទទេ គឺគ្មាន។",
      ),
      se("shell", ["bash", "powershell", "cmd"], "bash", "Shell for the docker build command.", "សែលសម្រាប់ពាក្យបញ្ជា docker build។"),
      tx("tag", "myapp:dev", "Image tag of the build command.", "tag រូបភាពនៃពាក្យបញ្ជា build។"),
    ],
    s: [
      { input: "NODE_VERSION=22\nAPP_ENV=production", baseArg: "NODE_VERSION" },
      { input: "VERSION=1.4.2\nBUILD_DATE\nGIT_SHA", shell: "powershell" },
    ],
    rel: ["dockerfile-environment-variable-extractor", "docker-build-command-generator", "dockerfile-generator"],
    refs: REFS,
    run: (o, text) => {
      const lines = requireText(text, "NAME=value")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"));
      const base = (o.str("baseArg", "") ?? "").trim();
      const pairs = lines.map((l) => {
        const i = l.indexOf("=");
        return [i < 0 ? l : l.slice(0, i), i < 0 ? undefined : l.slice(i + 1)] as const;
      });
      for (const [k] of pairs) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) fail("badInput", { message: `name ${clip(k, 30)}` });
        if (isSecretName(k)) fail("badInput", { message: `secret ${k}` });
      }
      const argLine = ([k, v]: readonly [string, string | undefined]): string => `ARG ${k}${v === undefined ? "" : `=${v}`}`;
      const globalA = pairs.filter(([k]) => k === base);
      const localA = pairs.filter(([k]) => k !== base);
      const shell = (o.str("shell", "bash") ?? "bash") as "bash" | "powershell" | "cmd";
      const cont = shell === "bash" ? "\\" : shell === "powershell" ? "`" : "^";
      const q = (s: string): string =>
        shell === "bash"
          ? /^[\w@%+=:,./-]+$/.test(s)
            ? s
            : `'${s.replace(/'/g, `'\\''`)}'`
          : shell === "powershell"
            ? /^[\w@%+=:,./-]+$/.test(s)
              ? s
              : `'${s.replace(/'/g, "''")}'`
            : /^[\w@+=:,./-]+$/.test(s)
              ? s
              : `"${s.replace(/"/g, '\\"')}"`;
      const flags = pairs.map(([k, v]) => `--build-arg ${q(`${k}${v === undefined ? "" : `=${v}`}`)}`);
      const cmd = ["docker build", ...flags, `-t ${q(o.str("tag", "myapp:dev") ?? "myapp:dev")}`, "."].join(` ${cont}\n  `);
      return out(
        [
          `# Dockerfile${base ? ` (the ARG before FROM selects the base image: FROM image:\${${base}})` : ""}`,
          ...globalA.map(argLine),
          ...(globalA.length ? ["FROM image:${" + base + "}"] : ["FROM image"]),
          ...localA.map(argLine),
          "",
          `# ${shell}`,
          cmd,
        ].join("\n"),
        "build-args.txt",
      );
    },
  }),
  "dockerfile-entrypoint-generator": mk({
    kh: "កម្មវិធីបង្កើត ENTRYPOINT របស់ Dockerfile",
    ov: [
      'Writes an ENTRYPOINT in exec (JSON) form from a command, so the process receives signals directly, with an optional entrypoint shell script that ends in exec "$@" and a COPY line to install it.',
      'សរសេរ ENTRYPOINT ជាទម្រង់ exec (JSON) ពីពាក្យបញ្ជា ដើម្បីឲ្យដំណើរការទទួលសញ្ញាដោយផ្ទាល់ ជាមួយស្គ្រីប entrypoint ជាជម្រើសដែលបញ្ចប់ដោយ exec "$@" និងបន្ទាត់ COPY ដើម្បីដំឡើងវា។',
    ],
    use: [
      "Use it for containers that must stop cleanly on SIGTERM or that need setup before the main process.",
      "ប្រើសម្រាប់ container ដែលត្រូវតែឈប់ស្អាតលើ SIGTERM ឬត្រូវការរៀបចំមុនដំណើរការមេ។",
    ],
    lim: limit(
      "The command is split on spaces and quotes only; no variable expansion happens in exec form, so use the script option when you need environment variables in the command line.",
      "ពាក្យបញ្ជាត្រូវបានបំបែកតាមចន្លោះ និងសញ្ញាសម្រង់ប៉ុណ្ណោះ។ គ្មានការពង្រីកអថេរក្នុងទម្រង់ exec ទេ ដូច្នេះប្រើជម្រើសស្គ្រីបពេលអ្នកត្រូវការអថេរបរិស្ថានក្នុងបន្ទាត់ពាក្យបញ្ជា។",
      ["generated"],
    ),
    opts: [
      bo(
        "script",
        false,
        'Generate a /usr/local/bin/docker-entrypoint.sh wrapper that ends in exec "$@".',
        'បង្កើត wrapper /usr/local/bin/docker-entrypoint.sh ដែលបញ្ចប់ដោយ exec "$@"។',
      ),
    ],
    s: [{ input: "/usr/local/bin/app --config /etc/app.yml" }, { input: "docker-entrypoint.sh", script: true }],
    rel: ["dockerfile-cmd-generator", "dockerfile-generator", "docker-container-startup-script-generator"],
    refs: REFS,
    run: (o, text) => {
      const words = tokenizeWords(requireText(text, "command"));
      if (!o.bool("script", false)) return out(`ENTRYPOINT ${JSON.stringify(words).replace(/","/g, '", "')}\n`, "entrypoint.Dockerfile");
      return out(
        `# docker-entrypoint.sh\n#!/bin/sh\nset -eu\n# prepare the environment here (render config, wait for a dependency)\nexec ${words.map((w) => (/^[\w@%+=:,./-]+$/.test(w) ? w : `'${w.replace(/'/g, `'\\''`)}'`)).join(" ")} "$@"\n\n# Dockerfile\nCOPY --chmod=755 docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh\nENTRYPOINT ["docker-entrypoint.sh"]\nCMD []\n`,
        "entrypoint.txt",
      );
    },
  }),
  "dockerfile-cmd-generator": mk({
    kh: "កម្មវិធីបង្កើត CMD របស់ Dockerfile",
    ov: [
      "Writes a CMD in exec form (default) or shell form from a command line, explains the difference from ENTRYPOINT, and shows how docker run arguments replace it.",
      "សរសេរ CMD ជាទម្រង់ exec (លំនាំដើម) ឬ shell form ពីបន្ទាត់ពាក្យបញ្ជា ពន្យល់ភាពខុសគ្នាពី ENTRYPOINT និងបង្ហាញពីរបៀបដែលអាគុយម៉ង់ docker run ជំនួសវា។",
    ],
    use: [
      "Use it to set the default command or the default arguments of an ENTRYPOINT.",
      "ប្រើដើម្បីកំណត់ពាក្យបញ្ជាលំនាំដើម ឬអាគុយម៉ង់លំនាំដើមនៃ ENTRYPOINT។",
    ],
    lim: limit(
      "Only one CMD takes effect per image. Shell form runs under /bin/sh -c, so the application may not receive SIGTERM; prefer exec form.",
      "មាន CMD តែមួយប៉ុណ្ណោះមានប្រសិទ្ធភាពក្នុងមួយរូបភាព។ Shell form រត់ក្រោម /bin/sh -c ដូច្នេះកម្មវិធីអាចមិនទទួល SIGTERM ចូលចិត្តទម្រង់ exec។",
      ["generated"],
    ),
    opts: [
      se(
        "form",
        ["exec", "shell"],
        "exec",
        "exec (JSON array, no shell) or shell (/bin/sh -c).",
        "exec (JSON array គ្មាន shell) ឬ shell (/bin/sh -c)។",
      ),
    ],
    s: [{ input: "node server.js --port 3000" }, { input: "npm start && echo done", form: "shell" }],
    rel: ["dockerfile-entrypoint-generator", "dockerfile-run-instruction-generator", "dockerfile-linter"],
    refs: REFS,
    run: (o, text) => {
      const t = requireText(text, "command").trim();
      if (o.str("form", "exec") === "shell") return out(`CMD ${t.replace(/\n+/g, " ")}\n`, "cmd.Dockerfile");
      return out(`CMD ${JSON.stringify(tokenizeWords(t)).replace(/","/g, '", "')}\n`, "cmd.Dockerfile");
    },
  }),
  "dockerfile-copy-instruction-generator": mk({
    kh: "កម្មវិធីបង្កើត COPY របស់ Dockerfile",
    ov: [
      "Builds a COPY (or ADD) instruction with --from, --chown, --chmod and --link, one source per line, with a trailing slash enforced on the destination when there are several sources.",
      "បង្កើតពាក្យបញ្ជា COPY (ឬ ADD) ជាមួយ --from --chown --chmod និង --link ប្រភពមួយក្នុងមួយបន្ទាត់ ដោយបង្ខំឲ្យគោលដៅមានសញ្ញា / នៅចុងពេលមានប្រភពច្រើន។",
    ],
    use: [
      "Use it to get the flags and path rules of COPY right, including copying from a build stage.",
      "ប្រើដើម្បីឲ្យទង់ និងច្បាប់ផ្លូវនៃ COPY ត្រឹមត្រូវ រួមទាំងការចម្លងពីដំណាក់កាល build។",
    ],
    lim: limit(
      "Paths are relative to the build context (or the other stage); .dockerignore can exclude files you list here. The generated line is not checked against your real files.",
      "ផ្លូវទាក់ទងនឹងបរិបទ build (ឬដំណាក់កាលផ្សេង)។ .dockerignore អាចដកឯកសារដែលអ្នករាយទីនេះចេញ។ បន្ទាត់ដែលបានបង្កើតមិនត្រូវបានពិនិត្យនឹងឯកសារពិតរបស់អ្នកទេ។",
      ["generated"],
    ),
    opts: [
      tx("dest", "/app/", "Destination path in the image.", "ផ្លូវគោលដៅក្នុងរូបភាព។"),
      tx("from", "", "Copy from this stage or image instead of the build context.", "ចម្លងពីដំណាក់កាល ឬរូបភាពនេះ ជំនួសបរិបទ build។"),
      tx("chown", "", "Owner, for example app:app or 10001:10001.", "ម្ចាស់ ឧទាហរណ៍ app:app ឬ 10001:10001។"),
      tx("chmod", "", "Permissions, for example 755.", "សិទ្ធិ ឧទាហរណ៍ 755។"),
      bo("link", false, "Add --link for better cache reuse.", "បន្ថែម --link សម្រាប់ការប្រើ cache ឡើងវិញកាន់តែល្អ។"),
      bo("add", false, "Use ADD instead of COPY.", "ប្រើ ADD ជំនួស COPY។"),
    ],
    s: [
      { input: "package.json\npackage-lock.json", dest: "./" },
      { input: "/out/app", dest: "/usr/local/bin/app", from: "build", chown: "10001:10001", chmod: "755" },
    ],
    rel: ["dockerfile-run-instruction-generator", "dockerignore-generator", "dockerfile-multi-stage-build-generator"],
    refs: REFS,
    run: (o, text) => {
      const sources = requireText(text, "source")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      let dest = (o.str("dest", "/app/") ?? "/app/").trim();
      if (sources.length > 1 && !dest.endsWith("/")) dest += "/";
      return out(
        `${copyLine({ sources, dest, from: o.str("from", "") ?? "", chown: o.str("chown", "") ?? "", chmod: o.str("chmod", "") ?? "", link: o.bool("link", false), add: o.bool("add", false) })}\n`,
        "copy.Dockerfile",
      );
    },
  }),
  "dockerfile-run-instruction-generator": mk({
    kh: "កម្មវិធីបង្កើត RUN របស់ Dockerfile",
    ov: [
      "Builds one RUN layer: your commands chained with &&, or a system package install for apt, apk or dnf with the right cleanup flags, optional BuildKit cache and secret mounts, and set -eux for heredoc scripts.",
      "បង្កើតស្រទាប់ RUN មួយ៖ ពាក្យបញ្ជារបស់អ្នកភ្ជាប់ដោយ && ឬការដំឡើងកញ្ចប់ប្រព័ន្ធសម្រាប់ apt apk ឬ dnf ជាមួយទង់សម្អាតត្រឹមត្រូវ cache mount និង secret mount របស់ BuildKit ជាជម្រើស និង set -eux សម្រាប់ស្គ្រីប heredoc។",
    ],
    use: ["Use it to write package-install layers that stay small and cache well.", "ប្រើដើម្បីសរសេរស្រទាប់ដំឡើងកញ្ចប់ដែលនៅតូច និង cache បានល្អ។"],
    lim: limit(
      "Package names are not verified against any repository, and versions are not pinned unless you write them (name=version for apt, name=version for apk). Cache mounts need BuildKit.",
      "ឈ្មោះកញ្ចប់មិនត្រូវបានផ្ទៀងផ្ទាត់នឹង repository ណាមួយទេ ហើយកំណែមិនត្រូវបានខ្ទាស់ទេ លុះត្រាតែអ្នកសរសេរវា (name=version សម្រាប់ apt និង apk)។ Cache mount ត្រូវការ BuildKit។",
      ["generated"],
    ),
    opts: [
      se(
        "mode",
        ["commands", "apt", "apk", "dnf"],
        "apt",
        "commands: chain the lines; apt, apk, dnf: install the packages listed.",
        "commands៖ ភ្ជាប់បន្ទាត់ apt apk dnf៖ ដំឡើងកញ្ចប់ដែលបានរាយ។",
      ),
      bo("cache", false, "Use a BuildKit cache mount for the package manager.", "ប្រើ cache mount របស់ BuildKit សម្រាប់ package manager។"),
      tx(
        "secretId",
        "",
        "BuildKit secret id to mount (available at /run/secrets/<id> during this RUN only).",
        "លេខសម្គាល់ BuildKit secret ដែលត្រូវម៉ោន (មាននៅ /run/secrets/<id> ក្នុង RUN នេះប៉ុណ្ណោះ)។",
      ),
    ],
    s: [
      { input: "ca-certificates\ncurl\ngit", mode: "apt" },
      { input: "npm ci\nnpm run build", mode: "commands", secretId: "npmrc" },
    ],
    rel: ["dockerfile-copy-instruction-generator", "dockerfile-optimizer", "dockerfile-linter"],
    refs: [...REFS, "build-cache"],
    run: (o, text) => {
      const items = requireText(text, "package or command")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const mode = o.str("mode", "apt") ?? "apt";
      const mounts: string[] = [];
      const cache = o.bool("cache", false);
      const sid = (o.str("secretId", "") ?? "").trim();
      if (sid) {
        if (!/^[\w.-]+$/.test(sid)) fail("badInput", { message: "secret id" });
        mounts.push(`--mount=type=secret,id=${sid}`);
      }
      let body: string;
      if (mode === "apt") {
        if (cache)
          mounts.push("--mount=type=cache,target=/var/cache/apt,sharing=locked", "--mount=type=cache,target=/var/lib/apt,sharing=locked");
        body = `apt-get update && apt-get install -y --no-install-recommends ${items.join(" ")}${cache ? "" : " && rm -rf /var/lib/apt/lists/*"}`;
      } else if (mode === "apk") body = `apk add --no-cache ${items.join(" ")}`;
      else if (mode === "dnf") body = `dnf install -y ${items.join(" ")} && dnf clean all`;
      else body = items.join(" && ");
      const parts = body.split(" && ");
      const head = ["RUN", ...mounts].join(" ");
      return out(`${head} ${parts.join(" && \\\n    ")}\n`, "run.Dockerfile");
    },
  }),
};

/** Splits a command line into words honouring simple quotes (no expansion). */
export function tokenizeWords(s: string): string[] {
  const out: string[] = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  for (const m of s.replace(/\\\n/g, " ").matchAll(re)) out.push(m[1] !== undefined ? m[1].replace(/\\(.)/g, "$1") : (m[2] ?? m[3]));
  return out;
}
