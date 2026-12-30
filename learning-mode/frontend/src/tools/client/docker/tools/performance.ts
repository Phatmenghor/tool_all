/* Docker Tools: build performance analyzers (Dockerfile, Compose, build output) and build configuration generators (agent B). */
import {
  O,
  bo,
  block,
  clip,
  cmt,
  doc,
  fail,
  fmtBytes,
  head,
  join,
  lim,
  line,
  mk,
  nu,
  out,
  pct,
  plain,
  round,
  se,
  shellOf,
  tx,
  type DockerTool,
} from "../core/b-kit";
import { composeTips, dockerfileTips, parseBuildLog, parseHistory, readDockerfile, tipSummary } from "../core/b-perf";
import { parseCompose } from "../core/compose";
import { allInstructions, commandText } from "../core/dockerfile";
import { performanceMoreTools } from "./performance-more";

const REFS = ["dockerfile-best-practices", "build-cache"];
const ANA = (en: string, kh: string) => lim("ana", en, kh);
const GEN = (en: string, kh: string) => lim("gen", en, kh);
const STATIC = "Static reading of the file: nothing is built, timed or measured, so no size or time saving is promised.";
const STATIC_KH = "ការអានឯកសារបែបស្ថិត៖ គ្មានអ្វីត្រូវបាន build វាស់ពេល ឬវាស់ទេ ដូច្នេះមិនសន្យាការសន្សំទំហំ ឬពេលវេលាឡើយ។";
const NODE =
  'FROM node:22\nWORKDIR /app\nCOPY . .\nRUN npm install\nRUN npm run build\nRUN rm -rf node_modules/.cache\nCMD ["node","dist/server.js"]';
const GOOD =
  '# syntax=docker/dockerfile:1\nFROM node:22.4-alpine AS build\nWORKDIR /app\nCOPY package*.json ./\nRUN --mount=type=cache,target=/root/.npm npm ci\nCOPY . .\nRUN npm run build\n\nFROM node:22.4-alpine\nWORKDIR /app\nCOPY --from=build /app/dist ./dist\nUSER node\nCMD ["node","dist/server.js"]';
const BUILDLOG =
  "#1 [internal] load build definition from Dockerfile\n#1 DONE 0.0s\n\n#4 [1/5] FROM docker.io/library/node:22\n#4 CACHED\n\n#5 [2/5] WORKDIR /app\n#5 CACHED\n\n#6 [3/5] COPY package*.json ./\n#6 DONE 0.1s\n\n#7 [4/5] RUN npm ci\n#7 4.2 added 312 packages\n#7 DONE 38.4s\n\n#8 [5/5] RUN npm run build\n#8 DONE 21.7s\n\n#9 exporting to image\n#9 DONE 3.1s";
const LEGACY =
  'Step 1/4 : FROM alpine:3.20\n ---> Using cache\n ---> aaaaaaaaaaaa\nStep 2/4 : COPY . /app\n ---> bbbbbbbbbbbb\nStep 3/4 : RUN apk add --no-cache curl\n ---> Running in cccccccccccc\n ---> dddddddddddd\nStep 4/4 : CMD ["sh"]\n ---> Running in eeeeeeeeeeee';
const HISTORY =
  'IMAGE          CREATED        CREATED BY                                      SIZE      COMMENT\nabc123         2 days ago     CMD ["node" "server.js"]                        0B        buildkit.dockerfile.v0\n<missing>      2 days ago     RUN /bin/sh -c npm ci # buildkit                 210MB     buildkit.dockerfile.v0\n<missing>      2 days ago     COPY . . # buildkit                              35MB      buildkit.dockerfile.v0\n<missing>      3 weeks ago    /bin/sh -c #(nop)  CMD ["node"]                   0B\n<missing>      3 weeks ago    /bin/sh -c apt-get install -y build-essential    480MB';

const buildSummary = (steps: ReturnType<typeof parseBuildLog>["steps"]) => {
  const timed = steps.filter((s) => s.seconds !== null && !s.cached);
  const total = timed.reduce((s, x) => s + (x.seconds as number), 0);
  const firstMiss = steps.findIndex(
    (s) => !s.cached && /RUN|COPY|ADD|FROM|\[\d+\/\d+\]|Step/.test(s.name) && !/internal|exporting/.test(s.name),
  );
  return { total, timed, firstMiss };
};

export const performanceTools: Record<string, DockerTool> = {
  "docker-build-optimization-analyzer": mk({
    kh: "កម្មវិធីវិភាគការបង្កើនល្បឿន build របស់ Docker",
    ov: [
      "Parses a Dockerfile and lists what slows the build or bloats the image: instruction order that breaks the cache, apt/pip/npm habits, merged layers, recursive chown, missing multi-stage, missing cache mounts and no .dockerignore.",
      "ញែក Dockerfile ហើយរាយអ្វីដែលធ្វើឲ្យ build យឺត ឬរូបភាពធំ៖ លំដាប់ការណែនាំដែលបំបែក cache ទម្លាប់ apt/pip/npm layer ដែលត្រូវបញ្ចូលគ្នា chown ដែលហៅដដែលៗ ខ្វះ multi-stage ខ្វះ cache mount និងគ្មាន .dockerignore។",
    ],
    use: [
      "Paste the Dockerfile; each finding has a line number and a concrete fix.",
      "បិទភ្ជាប់ Dockerfile៖ លទ្ធផលនីមួយៗមានលេខបន្ទាត់ និងដំណោះស្រាយច្បាស់លាស់។",
    ],
    lim: ANA(STATIC, STATIC_KH),
    s: [{ input: NODE }, { input: GOOD }],
    rel: ["docker-multi-stage-build-optimizer", "docker-image-layer-optimization-advisor", "docker-build-cache-analyzer"],
    refs: REFS,
    run: (_o, text) => tipSummary(dockerfileTips(readDockerfile(text))),
  }),

  "docker-multi-stage-build-optimizer": mk({
    kh: "កម្មវិធីបង្កើនប្រសិទ្ធភាព multi-stage build របស់ Docker",
    ov: [
      "Checks whether a Dockerfile builds and runs in one stage, detects the language from its commands and writes a multi-stage Dockerfile skeleton (build stage plus a small runtime stage) for Node, Go, Java, Python, .NET or Rust.",
      "ពិនិត្យថា Dockerfile build និងដំណើរការក្នុងដំណាក់កាលតែមួយឬអត់ រកភាសាពីពាក្យបញ្ជា ហើយសរសេរគ្រោង Dockerfile multi-stage (ដំណាក់កាល build បូក runtime តូច) សម្រាប់ Node, Go, Java, Python, .NET ឬ Rust។",
    ],
    use: [
      "Use the skeleton as a starting point and adapt paths, versions and the entrypoint.",
      "ប្រើគ្រោងជាចំណុចចាប់ផ្តើម ហើយកែសម្រួលផ្លូវ កំណែ និង entrypoint។",
    ],
    lim: GEN(
      "The language is guessed from commands; the skeleton is generic (paths like /app, dist/ and target/ must be adjusted) and untested. Pin the image versions you use.",
      "ភាសាត្រូវបានទាយពីពាក្យបញ្ជា៖ គ្រោងជាទូទៅ (ផ្លូវដូចជា /app, dist/ និង target/ ត្រូវកែសម្រួល) ហើយមិនបានសាកល្បងទេ។ ខ្ទាស់កំណែរូបភាពដែលអ្នកប្រើ។",
    ),
    s: [{ input: NODE }, { input: 'FROM golang:1.23\nWORKDIR /src\nCOPY . .\nRUN go build -o /out/app ./cmd/app\nCMD ["/out/app"]' }],
    rel: [
      "docker-build-optimization-analyzer",
      "docker-distroless-image-configuration-generator",
      "docker-image-size-optimization-advisor",
    ],
    refs: ["multi-stage", ...REFS],
    run: (_o, text) => {
      const df = readDockerfile(text);
      const cmds = allInstructions(df)
        .filter((i) => i.cmd === "RUN")
        .map((i) => commandText(i))
        .join("\n");
      const bases = df.stages.map((s) => s.base).join(" ");
      const lang = /\bgo (build|mod)\b|golang/.test(`${cmds} ${bases}`)
        ? "go"
        : /\b(mvn|gradle)\b|maven|temurin|openjdk|eclipse/.test(`${cmds} ${bases}`)
          ? "java"
          : /\bcargo\b|rust/.test(`${cmds} ${bases}`)
            ? "rust"
            : /\bdotnet\b|mcr\.microsoft\.com\/dotnet/.test(`${cmds} ${bases}`)
              ? "dotnet"
              : /\bnpm\b|\byarn\b|\bpnpm\b|node/.test(`${cmds} ${bases}`)
                ? "node"
                : /\bpip3?\b|python/.test(`${cmds} ${bases}`)
                  ? "python"
                  : "unknown";
      const T: Record<string, string> = {
        node: GOOD,
        go: '# syntax=docker/dockerfile:1\nFROM golang:1.23 AS build\nWORKDIR /src\nCOPY go.mod go.sum ./\nRUN --mount=type=cache,target=/go/pkg/mod go mod download\nCOPY . .\nRUN --mount=type=cache,target=/root/.cache/go-build CGO_ENABLED=0 go build -o /out/app ./cmd/app\n\nFROM gcr.io/distroless/static-debian12:nonroot\nCOPY --from=build /out/app /app\nENTRYPOINT ["/app"]',
        java: '# syntax=docker/dockerfile:1\nFROM maven:3.9-eclipse-temurin-21 AS build\nWORKDIR /src\nCOPY pom.xml .\nRUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline\nCOPY src ./src\nRUN --mount=type=cache,target=/root/.m2 mvn -B -q package -DskipTests\n\nFROM eclipse-temurin:21-jre\nWORKDIR /app\nCOPY --from=build /src/target/*.jar app.jar\nUSER 10001\nENTRYPOINT ["java","-jar","app.jar"]',
        python:
          '# syntax=docker/dockerfile:1\nFROM python:3.12-slim AS build\nWORKDIR /app\nRUN python -m venv /opt/venv\nENV PATH=/opt/venv/bin:$PATH\nCOPY requirements.txt .\nRUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt\n\nFROM python:3.12-slim\nWORKDIR /app\nCOPY --from=build /opt/venv /opt/venv\nENV PATH=/opt/venv/bin:$PATH\nCOPY . .\nUSER 10001\nCMD ["python","main.py"]',
        dotnet:
          '# syntax=docker/dockerfile:1\nFROM mcr.microsoft.com/dotnet/sdk:8.0 AS build\nWORKDIR /src\nCOPY *.csproj .\nRUN dotnet restore\nCOPY . .\nRUN dotnet publish -c Release -o /out\n\nFROM mcr.microsoft.com/dotnet/aspnet:8.0\nWORKDIR /app\nCOPY --from=build /out .\nUSER app\nENTRYPOINT ["dotnet","App.dll"]',
        rust: '# syntax=docker/dockerfile:1\nFROM rust:1.82 AS build\nWORKDIR /src\nCOPY Cargo.toml Cargo.lock ./\nCOPY src ./src\nRUN --mount=type=cache,target=/usr/local/cargo/registry cargo build --release\n\nFROM gcr.io/distroless/cc-debian12:nonroot\nCOPY --from=build /src/target/release/app /app\nENTRYPOINT ["/app"]',
      };
      const single = df.stages.length === 1;
      const buildy = /\b(go build|npm run build|yarn build|mvn|gradle|cargo build|dotnet publish|pip install)\b/.test(cmds);
      return {
        stages: df.stages.length,
        assessment:
          single && buildy
            ? "single stage with build steps: the final image carries the build tools and sources"
            : single
              ? "single stage, but no build step was detected"
              : "already multi-stage",
        detectedLanguage: lang,
        suggestedDockerfile:
          lang === "unknown"
            ? "(language not recognised: use the pattern 'build stage, then COPY --from=build only the result into a small runtime image')"
            : T[lang],
        notes: [
          "Copy only dependency manifests first so the install layer stays cached.",
          "The final stage should run as a non-root numeric USER.",
          "Check the paths of your build output before you use the skeleton.",
        ],
      };
    },
  }),

  "docker-image-size-optimization-advisor": mk({
    kh: "កម្មវិធីណែនាំការបន្ថយទំហំរូបភាព Docker",
    ov: [
      "Reads a Dockerfile or the output of 'docker history' and gives size advice: bigger layers first (from history), smaller base images, multi-stage, cleanup in the same layer and .dockerignore. Sizes shown come only from the history you paste.",
      "អាន Dockerfile ឬលទ្ធផល 'docker history' ហើយផ្តល់ដំបូន្មានទំហំ៖ layer ធំមុន (ពី history) រូបភាព base តូចជាង multi-stage ការសម្អាតក្នុង layer ដូចគ្នា និង .dockerignore។ ទំហំដែលបង្ហាញមកពី history ដែលអ្នកបិទភ្ជាប់ប៉ុណ្ណោះ។",
    ],
    use: [
      "Run 'docker history --no-trunc IMAGE' and paste it, or paste the Dockerfile.",
      "ដំណើរការ 'docker history --no-trunc IMAGE' ហើយបិទភ្ជាប់ ឬបិទភ្ជាប់ Dockerfile។",
    ],
    lim: ANA(
      "No size is invented: advice from a Dockerfile is qualitative. How much you save depends on your image, measure with docker image ls before and after.",
      "គ្មានទំហំត្រូវបានបង្កើតទេ៖ ដំបូន្មានពី Dockerfile ជាគុណភាព។ ចំនួនដែលអ្នកសន្សំអាស្រ័យលើរូបភាពរបស់អ្នក ដូច្នេះវាស់ដោយ docker image ls មុន និងក្រោយ។",
    ),
    s: [{ input: HISTORY }, { input: NODE }],
    rel: ["docker-image-layer-optimization-advisor", "docker-multi-stage-build-optimizer", "docker-base-image-comparison"],
    refs: REFS,
    run: (_o, text) => {
      const h = parseHistory(text);
      if (h.length) {
        const total = h.reduce((s, l) => s + l.size, 0);
        const big = [...h]
          .sort((a, b) => b.size - a.size)
          .filter((l) => l.size > 0)
          .slice(0, 8);
        const adv: string[] = [];
        if (big.some((l) => /apt-get install|yum install|dnf install/.test(l.by) && l.size > 50 * 1024 ** 2))
          adv.push("A package install layer is large: use --no-install-recommends, a slim base or a multi-stage build.");
        if (big.some((l) => /COPY \.|ADD \./.test(l.by) && l.size > 20 * 1024 ** 2))
          adv.push("COPY . is large: add a .dockerignore (exclude .git, node_modules, build output, test data).");
        if (big.some((l) => /build-essential|gcc|make/.test(l.by)))
          adv.push("Compilers were installed in the final image: build in a separate stage.");
        return {
          totalOfLayers: fmtBytes(total),
          layers: h.length,
          largestLayers: big.map((l) => ({ size: fmtBytes(l.size), share: `${pct(l.size, total)}%`, createdBy: clip(l.by, 100) })),
          advice: adv.length ? adv : ["No obvious cause in the largest layers: check the base image size with docker image ls."],
        };
      }
      const df = readDockerfile(text);
      const tips = dockerfileTips(df).filter((t) =>
        ["noMultiStage", "aptRecommends", "aptCleanup", "apkCache", "pipCache", "deleteLater", "dockerignore", "recursiveChown"].includes(
          t.rule,
        ),
      );
      const base = df.stages[df.stages.length - 1]?.base ?? "";
      return {
        finalBase: base,
        advice: [
          ...(/^(node|python|golang|openjdk|ruby|php)(:|$)/.test(base) && !/slim|alpine/.test(base)
            ? [`The final base '${base}' is the full variant: consider a -slim or -alpine variant (check compatibility) or distroless.`]
            : []),
          ...tips.map((t) => `line ${t.line}: ${t.message} ${t.fix}`),
        ],
        note: "Paste 'docker history' to see real layer sizes.",
      };
    },
  }),

  "docker-image-layer-optimization-advisor": mk({
    kh: "កម្មវិធីណែនាំការបង្កើនប្រសិទ្ធភាព layer របស់ Docker",
    ov: [
      "Counts layers in a Dockerfile (RUN, COPY, ADD each add one), finds runs of RUN instructions that can be merged, files that are changed after being copied, ordering that hurts the cache, and ranks layers by size when you paste 'docker history'.",
      "រាប់ layer ក្នុង Dockerfile (RUN, COPY, ADD នីមួយៗបន្ថែមមួយ) រក RUN ដែលអាចបញ្ចូលគ្នា ឯកសារដែលផ្លាស់ប្តូរក្រោយចម្លង លំដាប់ដែលប៉ះពាល់ cache និងចាត់ថ្នាក់ layer តាមទំហំពេលអ្នកបិទភ្ជាប់ 'docker history'។",
    ],
    use: [
      "Layers are cheap; the goal is a good cache order and no wasted copies, not the smallest count.",
      "layer មានតម្លៃទាប៖ គោលដៅគឺលំដាប់ cache ល្អ និងគ្មានការចម្លងអសារបង់ មិនមែនចំនួនតិចបំផុតទេ។",
    ],
    lim: ANA(STATIC, STATIC_KH),
    s: [{ input: NODE }, { input: HISTORY }],
    rel: ["docker-build-optimization-analyzer", "docker-image-size-optimization-advisor", "docker-build-cache-analyzer"],
    refs: REFS,
    run: (_o, text) => {
      const h = parseHistory(text);
      if (h.length)
        return {
          layers: h.length,
          withData: h.filter((l) => l.size > 0).length,
          bySize: [...h]
            .sort((a, b) => b.size - a.size)
            .slice(0, 10)
            .map((l) => ({ size: fmtBytes(l.size), createdBy: clip(l.by, 100) })),
          note: "Layers that show 0B only change metadata.",
        };
      const df = readDockerfile(text);
      const ins = allInstructions(df);
      const layers = ins.filter((i) => ["RUN", "COPY", "ADD"].includes(i.cmd)).length;
      const tips = dockerfileTips(df).filter((t) =>
        ["manyRuns", "cacheOrder", "recursiveChown", "deleteLater", "aptUpdateAlone"].includes(t.rule),
      );
      return {
        stages: df.stages.length,
        layerInstructions: layers,
        runInstructions: ins.filter((i) => i.cmd === "RUN").length,
        advice: tips.map((t) => ({ line: t.line, rule: t.rule, message: t.message, fix: t.fix })),
        note: "Order from least to most often changed: base, system packages, dependency manifest, dependency install, source, build.",
      };
    },
  }),

  "docker-alpine-image-compatibility-checker": mk({
    kh: "កម្មវិធីពិនិត្យភាពត្រូវគ្នានៃរូបភាព Alpine របស់ Docker",
    ov: [
      "Reads a Dockerfile and lists what usually breaks when you move to Alpine: apt/yum commands, bash, glibc binaries, Python wheels and native Node modules, useradd/groupadd, locale and DNS behavior of musl.",
      "អាន Dockerfile ហើយរាយអ្វីដែលជាទូទៅខូចពេលប្តូរទៅ Alpine៖ ពាក្យបញ្ជា apt/yum, bash, binary glibc, wheel Python និង module Node native, useradd/groupadd, locale និងឥរិយាបថ DNS របស់ musl។",
    ],
    use: ["Use it before you swap a -slim or Debian base for -alpine.", "ប្រើវាមុនប្តូរ base -slim ឬ Debian ទៅ -alpine។"],
    lim: ANA(
      "Alpine uses musl instead of glibc. The checker flags well-known risks only; the real test is to build and run your test-suite on Alpine. A -slim image is often the safer small choice.",
      "Alpine ប្រើ musl ជំនួស glibc។ ឧបករណ៍ពិនិត្យសម្គាល់តែហានិភ័យល្បីៗ៖ ការសាកល្បងពិតគឺ build និងដំណើរការ test-suite លើ Alpine។ រូបភាព -slim ជារឿយៗជាជម្រើសតូចដែលសុវត្ថិភាពជាង។",
    ),
    s: [
      {
        input:
          'FROM python:3.12\nRUN apt-get update && apt-get install -y libpq-dev gcc\nRUN pip install numpy psycopg2\nRUN useradd -m app\nCOPY . .\nCMD ["bash", "run.sh"]',
      },
      { input: 'FROM alpine:3.20\nRUN apk add --no-cache curl\nCOPY app /app\nCMD ["/app"]' },
    ],
    rel: ["docker-base-image-comparison", "docker-image-size-optimization-advisor", "docker-distroless-image-configuration-generator"],
    refs: REFS,
    run: (_o, text) => {
      const df = readDockerfile(text);
      const f: { line: number; issue: string; fix: string }[] = [];
      for (const i of allInstructions(df)) {
        const c = i.cmd === "RUN" || i.cmd === "CMD" || i.cmd === "ENTRYPOINT" ? commandText(i) : "";
        const add = (issue: string, fix: string) => f.push({ line: i.line, issue, fix });
        if (/\b(apt-get|apt|dpkg)\b/.test(c))
          add(
            "apt-get/dpkg do not exist on Alpine.",
            "Use apk add --no-cache; package names differ (libpq-dev -> postgresql-dev, build-essential -> build-base).",
          );
        if (/\b(yum|dnf|rpm)\b/.test(c)) add("yum/dnf/rpm do not exist on Alpine.", "Use apk add.");
        if (/\b(bash|source)\b/.test(c) || i.json?.[0] === "bash")
          add("bash is not installed on Alpine (only ash/busybox sh).", "Use sh, or apk add bash.");
        if (/\b(useradd|groupadd|adduser -m|usermod)\b/.test(c))
          add("useradd/groupadd are Debian tools.", "Use adduser -D / addgroup (busybox) syntax.");
        if (/\bpip3? install\b/.test(c))
          add(
            "Python wheels built for glibc (manylinux) are not used on musl: packages with C code (numpy, pandas, psycopg2, cryptography) may compile from source: slow build and build tools needed.",
            "Install build-base and the -dev libraries, or use python:*-slim.",
          );
        if (/\b(npm|yarn|pnpm)\b.*\b(install|ci|add)\b/.test(c))
          add(
            "Native Node modules (sharp, bcrypt, node-sass, grpc) may lack musl binaries.",
            "Check prebuilt musl support or add build tools (python3 make g++).",
          );
        if (/\b(glibc|libc6|ldd|\.so\.6)\b/.test(c))
          add("A glibc dependency was mentioned.", "Alpine has musl: use gcompat, or choose a Debian-slim base.");
        if (/\b(locale-gen|localedef|dpkg-reconfigure)\b/.test(c))
          add("Locale generation tools are glibc/Debian specific.", "musl has limited locale support: test your formatting needs.");
        if (/\bjava\b|openjdk|temurin/i.test(c + i.args))
          add(
            "Check the JDK: use an -alpine JDK build made for musl (not a glibc one).",
            "Prefer eclipse-temurin:*-alpine or a jlink runtime.",
          );
      }
      const base = df.stages.map((s) => s.base);
      return {
        alreadyAlpine: base.every((b) => /alpine/.test(b)),
        potentialIssues: f.length,
        findings: f,
        reminder:
          "Also check DNS (musl resolves differently), performance of musl malloc for some workloads, and that your debugging tools exist.",
      };
    },
  }),

  "docker-compose-performance-analyzer": mk({
    kh: "កម្មវិធីវិភាគប្រសិទ្ធភាព Docker Compose",
    ov: [
      "Parses a Compose file and flags performance and stability risks per service: no CPU/memory limits, no healthcheck, log files without rotation, slow bind mounts on Docker Desktop, cold CI builds and start-only dependencies.",
      "ញែកឯកសារ Compose ហើយសម្គាល់ហានិភ័យប្រសិទ្ធភាព និងស្ថិរភាពតាមសេវា៖ គ្មានដែនកំណត់ CPU/ការចងចាំ គ្មាន healthcheck log គ្មានការបង្វិល bind mount យឺតលើ Docker Desktop build CI ត្រជាក់ និងភាពពឹងផ្អែកដែលរង់ចាំតែចាប់ផ្តើម។",
    ],
    use: ["Use it before moving a stack to a shared server.", "ប្រើវាមុនផ្លាស់ប្តូរ stack ទៅម៉ាស៊ីនបម្រើចែករំលែក។"],
    lim: ANA(
      "Reads only the Compose file; variables (${VAR}) are not resolved, and limits set elsewhere (for example an override file) are not seen.",
      "អានតែឯកសារ Compose៖ អថេរ (${VAR}) មិនត្រូវបានដោះស្រាយ ហើយដែនកំណត់ដែលកំណត់កន្លែងផ្សេង (ឧទាហរណ៍ឯកសារ override) មិនត្រូវបានឃើញ។",
    ),
    s: [
      {
        input:
          "services:\n  web:\n    image: nginx:1.27\n    volumes:\n      - ./src:/usr/share/nginx/html\n  db:\n    image: postgres:16\n    depends_on: [web]",
      },
      {
        input:
          'services:\n  api:\n    image: myorg/api:1.4\n    mem_limit: 512m\n    cpus: 1\n    healthcheck:\n      test: ["CMD", "true"]\n    logging:\n      driver: json-file\n      options:\n        max-size: 10m\n        max-file: "3"',
      },
    ],
    rel: ["docker-resource-limit-advisor", "docker-health-check-generator", "docker-log-rotation-configuration-generator"],
    refs: ["compose-spec", "resource-constraints"],
    run: (_o, text) => tipSummary(composeTips(parseCompose(text))),
  }),

  "docker-build-cache-analyzer": mk({
    kh: "កម្មវិធីវិភាគ build cache របស់ Docker",
    ov: [
      "Reads 'docker build' output (BuildKit plain progress or the legacy builder) and shows which steps used the cache, the first step that missed it (everything after it is rebuilt) and what usually causes that.",
      "អានលទ្ធផល 'docker build' (BuildKit plain progress ឬ builder ចាស់) ហើយបង្ហាញជំហានណាប្រើ cache ជំហានដំបូងដែលខកខាន (អ្វីៗក្រោយវាត្រូវ build ឡើងវិញ) និងអ្វីដែលជាទូទៅបណ្តាលឲ្យកើតមាន។",
    ],
    use: [
      "Build with 'docker build --progress=plain .' (or --no-cache off) and paste the output.",
      "build ដោយ 'docker build --progress=plain .' ហើយបិទភ្ជាប់លទ្ធផល។",
    ],
    lim: ANA(
      "Reads the step names and the CACHED/DONE markers from the pasted output only. If it was not built with --progress=plain the markers can be missing; the cause of a cache miss is listed as a likely reason, not a proof.",
      "អានឈ្មោះជំហាន និងសញ្ញា CACHED/DONE ពីលទ្ធផលដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ។ ប្រសិនបើមិនបាន build ដោយ --progress=plain សញ្ញាអាចបាត់៖ មូលហេតុនៃការខកខាន cache ត្រូវបានរាយជាមូលហេតុដែលអាចកើតមាន មិនមែនភស្តុតាងទេ។",
    ),
    s: [{ input: BUILDLOG }, { input: LEGACY }],
    rel: ["docker-build-time-analyzer", "docker-build-optimization-analyzer", "docker-build-cache-configuration-generator"],
    refs: ["build-cache", "buildkit"],
    run: (_o, text) => {
      const b = parseBuildLog(text);
      const real = b.steps.filter((s) => !/internal|exporting|load (build|metadata)|importing/.test(s.name));
      const hit = real.filter((s) => s.cached).length;
      const miss = real.findIndex((s) => !s.cached);
      return {
        builder: b.kind,
        steps: real.length,
        cached: hit,
        rebuilt: real.length - hit,
        hitRate: `${pct(hit, real.length)}%`,
        firstMiss:
          miss >= 0
            ? {
                step: clip(real[miss].name, 120),
                meaning: /COPY|ADD/.test(real[miss].name)
                  ? "The copied files changed (or the context did): put rarely-changing files first."
                  : /RUN/.test(real[miss].name)
                    ? "The command or an earlier layer changed, or the cache is cold."
                    : "The base image changed or was pulled again.",
              }
            : "none (everything cached)",
        afterFirstMissRebuilt: miss >= 0 ? real.slice(miss).map((s) => clip(s.name, 90)) : [],
      };
    },
  }),

  "docker-build-time-analyzer": mk({
    kh: "កម្មវិធីវិភាគពេលវេលា build របស់ Docker",
    ov: [
      "Reads BuildKit plain output and adds up the time of each step that was not cached, ranks the slowest and shows their share of the total. The legacy builder prints no times, so only cache hits are shown.",
      "អានលទ្ធផល BuildKit plain ហើយបូកសរុបពេលនៃជំហាននីមួយៗដែលមិនប្រើ cache ចាត់ថ្នាក់ជំហានយឺតបំផុត និងបង្ហាញចំណែកនៃសរុប។ builder ចាស់មិនបោះពុម្ពពេលទេ ដូច្នេះបង្ហាញតែ cache hit។",
    ],
    use: ["Use it to see which RUN deserves a cache mount or a split.", "ប្រើវាដើម្បីមើលថា RUN ណាសមនឹង cache mount ឬការបំបែក។"],
    lim: ANA(
      "Steps run in parallel in BuildKit, so the sum of step times can be longer than the wall-clock time you waited. Times are the ones printed in your pasted output.",
      "ជំហានដំណើរការស្របគ្នាក្នុង BuildKit ដូច្នេះផលបូកពេលជំហានអាចវែងជាងពេល wall-clock ដែលអ្នករង់ចាំ។ ពេលគឺជាអ្វីដែលបោះពុម្ពក្នុងលទ្ធផលដែលបិទភ្ជាប់។",
    ),
    opts: [nu("top", 5, 1, 50, "How many slow steps to list.", "ចំនួនជំហានយឺតដែលត្រូវរាយ។")],
    s: [{ input: BUILDLOG }, { input: BUILDLOG, top: 2 }],
    rel: ["docker-build-cache-analyzer", "docker-build-benchmark-script-generator", "docker-build-optimization-analyzer"],
    refs: ["build-cache", "buildkit"],
    run: (o, text) => {
      const b = parseBuildLog(text);
      const { total, timed } = buildSummary(b.steps);
      if (b.kind === "legacy")
        return {
          builder: "legacy",
          note: "The legacy builder prints no step times. Re-run with BuildKit and --progress=plain.",
          steps: b.steps.length,
          cached: b.steps.filter((s) => s.cached).length,
        };
      return {
        builder: "buildkit",
        sumOfStepTimes: `${round(total, 1)}s`,
        steps: b.steps.length,
        cached: b.steps.filter((s) => s.cached).length,
        slowest: [...timed]
          .sort((a, c) => (c.seconds as number) - (a.seconds as number))
          .slice(0, o.int("top", 5, 1, 50))
          .map((s) => ({ step: clip(s.name, 100), seconds: s.seconds, share: `${pct(s.seconds as number, total)}%` })),
      };
    },
  }),

  "docker-build-cache-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ build cache របស់ Docker",
    ov: [
      "Writes docker buildx build --cache-from / --cache-to for a registry, a local directory, GitHub Actions or inline cache, and RUN --mount=type=cache lines for npm, pip, apt, Go, Maven or Cargo.",
      "សរសេរ docker buildx build --cache-from / --cache-to សម្រាប់ registry ថតមូលដ្ឋាន GitHub Actions ឬ inline cache និងបន្ទាត់ RUN --mount=type=cache សម្រាប់ npm, pip, apt, Go, Maven ឬ Cargo។",
    ],
    use: ["Use it to make CI builds reuse layers between runs.", "ប្រើវាដើម្បីឲ្យ build CI ប្រើ layer ឡើងវិញរវាងការដំណើរការ។"],
    lim: GEN(
      "Needs the docker-container buildx driver for registry/local/gha cache export (the default docker driver supports inline only). A cache reference in a registry needs push access.",
      "ត្រូវការ driver buildx docker-container សម្រាប់ការនាំចេញ cache registry/local/gha (driver docker លំនាំដើមគាំទ្រតែ inline)។ ឯកសារយោង cache ក្នុង registry ត្រូវការសិទ្ធិ push។",
    ),
    input: false,
    opts: [
      tx("image", "registry.example.com/team/app", "Image repository (no tag).", "ឃ្លាំងរូបភាព (គ្មាន tag)។"),
      se("type", ["registry", "local", "gha", "inline"], "registry", "Cache backend.", "backend cache។"),
      tx("localDir", "/tmp/buildx-cache", "Directory for the local cache.", "ថតសម្រាប់ cache មូលដ្ឋាន។"),
      se(
        "ecosystem",
        ["none", "npm", "pip", "apt", "go", "maven", "cargo"],
        "npm",
        "Add a RUN cache mount for this ecosystem.",
        "បន្ថែម cache mount របស់ RUN សម្រាប់ប្រព័ន្ធអេកូឡូស៊ីនេះ។",
      ),
      O.shell,
    ],
    s: [{}, { type: "gha", ecosystem: "pip", shell: "powershell" }],
    rel: ["docker-buildx-configuration-generator", "docker-build-cache-analyzer", "docker-buildkit-configuration-generator"],
    refs: ["build-cache", "buildkit"],
    run: (o) => {
      const shell = shellOf(o);
      const img = plain("image", o.str("image", "") ?? "");
      if (!/^[A-Za-z0-9][A-Za-z0-9._/:-]{0,200}$/.test(img)) fail("bBadValue", { name: "image", detail: clip(img, 30) });
      const t = o.choice("type", ["registry", "local", "gha", "inline"] as const, "registry");
      const dir = plain("localDir", o.str("localDir", "/tmp/buildx-cache") ?? "");
      if (!/^[A-Za-z0-9_./:\\-]+$/.test(dir)) fail("bBadValue", { name: "localDir", detail: clip(dir, 30) });
      const f: string[][] =
        t === "registry"
          ? [
              ["--cache-from", `type=registry,ref=${img}:buildcache`],
              ["--cache-to", `type=registry,ref=${img}:buildcache,mode=max`],
            ]
          : t === "local"
            ? [
                ["--cache-from", `type=local,src=${dir}`],
                ["--cache-to", `type=local,dest=${dir}-new,mode=max`],
              ]
            : t === "gha"
              ? [
                  ["--cache-from", "type=gha"],
                  ["--cache-to", "type=gha,mode=max"],
                ]
              : [
                  ["--cache-from", `type=registry,ref=${img}:latest`],
                  ["--build-arg", "BUILDKIT_INLINE_CACHE=1"],
                ];
      const M: Record<string, string> = {
        npm: "RUN --mount=type=cache,target=/root/.npm npm ci",
        pip: "RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt",
        apt: "RUN --mount=type=cache,target=/var/cache/apt,sharing=locked --mount=type=cache,target=/var/lib/apt,sharing=locked apt-get update && apt-get install -y --no-install-recommends PACKAGE",
        go: "RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build go build ./...",
        maven: "RUN --mount=type=cache,target=/root/.m2 mvn -B package",
        cargo: "RUN --mount=type=cache,target=/usr/local/cargo/registry cargo build --release",
      };
      const eco = o.str("ecosystem", "none") ?? "none";
      return out(
        join(
          doc(shell, "Build cache", "Linux, macOS, Windows with Docker Buildx"),
          block(shell, ["docker", "buildx", "build"], [...f, ["--tag", `${img}:latest`]], ["."]),
          t === "local" && cmt("Local cache grows: after the build replace the old directory (rm -rf DIR && mv DIR-new DIR)."),
          t === "gha" && cmt("type=gha works inside GitHub Actions with docker/setup-buildx-action (it provides the cache token)."),
          t === "inline" && cmt("Inline cache is stored in the image itself, only mode=min (final stage layers)."),
          eco !== "none" && join(cmt("In the Dockerfile (needs '# syntax=docker/dockerfile:1'):"), M[eco]),
        ),
        "build-cache.txt",
      );
    },
  }),

  "docker-buildkit-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ BuildKit របស់ Docker",
    ov: [
      "Writes buildkitd.toml (garbage-collection policy, parallelism, registry mirrors) and shows how to enable BuildKit and the Dockerfile syntax line.",
      "សរសេរ buildkitd.toml (គោលនយោបាយ garbage-collection ការស្របគ្នា mirror registry) ហើយបង្ហាញរបៀបបើក BuildKit និងបន្ទាត់ syntax របស់ Dockerfile។",
    ],
    use: [
      "Use it for a dedicated builder (docker buildx create --config buildkitd.toml).",
      "ប្រើវាសម្រាប់ builder ដែលបម្រុងទុកដាច់ដោយឡែក (docker buildx create --config buildkitd.toml)។",
    ],
    lim: GEN(
      "A dedicated builder applies the file; the default Docker builder is configured in daemon.json (features.buildkit, builder.gc). Mirrors use https unless you add an insecure setting, which this tool never writes.",
      "builder ដាច់ដោយឡែកអនុវត្តឯកសារ៖ builder លំនាំដើមរបស់ Docker ត្រូវបានកំណត់ក្នុង daemon.json (features.buildkit, builder.gc)។ mirror ប្រើ https លុះត្រាតែអ្នកបន្ថែមការកំណត់មិនសុវត្ថិភាព ដែលឧបករណ៍នេះមិនសរសេរ។",
    ),
    input: false,
    opts: [
      nu("gcGb", 20, 1, 100000, "Keep up to this many GB of build cache.", "រក្សា build cache រហូតដល់ GB នេះ។"),
      nu("parallelism", 0, 0, 256, "max-parallelism (0 = BuildKit default).", "max-parallelism (0 = លំនាំដើម BuildKit)។"),
      tx("mirror", "", "Docker Hub mirror host (https).", "host mirror Docker Hub (https)។"),
      O.shell,
    ],
    s: [{}, { gcGb: 50, parallelism: 4, mirror: "mirror.example.com", shell: "powershell" }],
    rel: ["docker-buildx-configuration-generator", "docker-build-cache-configuration-generator", "docker-builder-prune-command-generator"],
    refs: ["buildkit", "build-cache"],
    run: (o) => {
      const shell = shellOf(o);
      const gb = o.int("gcGb", 20, 1, 100000);
      const par = o.int("parallelism", 0, 0, 256);
      const mir = (o.str("mirror", "") ?? "").trim();
      if (mir && !/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(mir)) fail("bBadValue", { name: "mirror", detail: clip(mir, 30) });
      const toml = [
        "[worker.oci]",
        ...(par ? [`  max-parallelism = ${par}`] : []),
        `  gc = true`,
        `  gckeepstorage = ${gb * 1000}`,
        "",
        "  [[worker.oci.gcpolicy]]",
        `    keepBytes = ${gb * 1000 ** 3}`,
        "    keepDuration = 604800",
        '    filters = ["type==source.local", "type==exec.cachemount"]',
        "",
        "  [[worker.oci.gcpolicy]]",
        "    all = true",
        `    keepBytes = ${gb * 1000 ** 3}`,
        ...(mir ? ["", `[registry."docker.io"]`, `  mirrors = ["${mir}"]`] : []),
      ].join("\n");
      return out(
        join(
          doc(shell, "BuildKit", "Linux, macOS, Windows with Docker Buildx"),
          cmt("buildkitd.toml"),
          toml,
          cmt("Create a builder with it:"),
          line(
            shell,
            "docker",
            "buildx",
            "create",
            "--name",
            "tuned",
            "--driver",
            "docker-container",
            "--config",
            "buildkitd.toml",
            "--use",
          ),
          cmt("Default builder (daemon.json) instead:"),
          JSON.stringify({ features: { buildkit: true }, builder: { gc: { enabled: true, defaultKeepStorage: `${gb}GB` } } }, null, 2),
          cmt("Dockerfile first line (current frontend features):"),
          "# syntax=docker/dockerfile:1",
          cmt("Older Docker: export DOCKER_BUILDKIT=1. Docker 23+ uses BuildKit by default."),
        ),
        "buildkitd.txt",
      );
    },
  }),

  "docker-buildx-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ Docker Buildx",
    ov: [
      "Writes buildx commands for a docker-container builder, a multi-platform build and push, and a docker-bake.hcl file with targets, platforms, tags and cache settings.",
      "សរសេរពាក្យបញ្ជា buildx សម្រាប់ builder docker-container ការ build ច្រើនវេទិកា និង push និងឯកសារ docker-bake.hcl ជាមួយគោលដៅ វេទិកា tag និងការកំណត់ cache។",
    ],
    use: ["Use it to build amd64 and arm64 images from one machine or in CI.", "ប្រើវាដើម្បី build រូបភាព amd64 និង arm64 ពីម៉ាស៊ីនតែមួយ ឬក្នុង CI។"],
    lim: GEN(
      "Cross-building other CPU architectures needs QEMU emulation (slow) or native builder nodes; the binfmt installer runs a privileged container, which the output marks clearly. Check 'docker buildx ls' for supported platforms.",
      "ការ build ស្ថាបត្យកម្ម CPU ផ្សេងត្រូវការ emulation QEMU (យឺត) ឬ node builder ដើម៖ ឧបករណ៍តំឡើង binfmt ដំណើរការ container privileged ដែលលទ្ធផលសម្គាល់ឲ្យច្បាស់។ ពិនិត្យ 'docker buildx ls' សម្រាប់វេទិកាដែលគាំទ្រ។",
    ),
    input: false,
    opts: [
      tx("image", "registry.example.com/team/app", "Image repository.", "ឃ្លាំងរូបភាព។"),
      tx("tag", "1.0.0", "Tag.", "tag។"),
      tx("platforms", "linux/amd64,linux/arm64", "Platforms.", "វេទិកា។"),
      bo("push", true, "Push to the registry (--push).", "push ទៅ registry (--push)។"),
      bo("qemu", false, "Include the QEMU/binfmt setup (privileged container).", "រួមបញ្ចូលការដំឡើង QEMU/binfmt (container privileged)។"),
      O.shell,
    ],
    s: [{}, { tag: "2.1.0", platforms: "linux/arm64", push: false, qemu: true, shell: "powershell" }],
    rel: [
      "docker-build-cache-configuration-generator",
      "docker-buildkit-configuration-generator",
      "docker-build-benchmark-script-generator",
    ],
    refs: ["buildkit", "build-cache"],
    run: (o) => {
      const shell = shellOf(o);
      const img = plain("image", o.str("image", "") ?? "");
      const tag = plain("tag", o.str("tag", "latest") ?? "");
      if (!/^[A-Za-z0-9][A-Za-z0-9._/:-]{0,200}$/.test(img) || !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(tag))
        fail("bBadValue", { name: "image", detail: clip(`${img}:${tag}`, 40) });
      const pl = (o.str("platforms", "") ?? "")
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      for (const p of pl)
        if (!/^linux\/(amd64|arm64|arm\/v[67]|386|ppc64le|s390x|riscv64)$|^windows\/amd64$/.test(p))
          fail("bBadValue", { name: "platforms", detail: clip(p, 20) });
      if (pl.length === 0) fail("bNoData", { what: "platform" });
      const push = o.bool("push", true);
      const hcl = `variable "TAG" {\n  default = ${JSON.stringify(tag)}\n}\n\ngroup "default" {\n  targets = ["app"]\n}\n\ntarget "app" {\n  context    = "."\n  dockerfile = "Dockerfile"\n  platforms  = [${pl.map((p) => JSON.stringify(p)).join(", ")}]\n  tags       = ["${img}:\${TAG}"]\n  cache-from = ["type=registry,ref=${img}:buildcache"]\n  cache-to   = ["type=registry,ref=${img}:buildcache,mode=max"]\n}`;
      return out(
        join(
          doc(shell, "Buildx", "Linux, macOS, Windows with Docker Buildx"),
          o.bool("qemu", false) &&
            join(warn2(), line(shell, "docker", "run", "--privileged", "--rm", "tonistiigi/binfmt", "--install", "all")),
          cmt("1. A builder that supports multi-platform output:"),
          line(shell, "docker", "buildx", "create", "--name", "multi", "--driver", "docker-container", "--use"),
          line(shell, "docker", "buildx", "inspect", "--bootstrap"),
          cmt(
            `2. Build${push ? " and push (needs docker login)" : " (a multi-platform result cannot be loaded into the local image store with the classic store; use --push or --output)"}:`,
          ),
          block(
            shell,
            ["docker", "buildx", "build"],
            [["--platform", pl.join(",")], ["--tag", `${img}:${tag}`], push ? ["--push"] : ["--output", "type=oci,dest=image.tar"]],
            ["."],
          ),
          cmt("3. Or with Bake (docker-bake.hcl):"),
          hcl,
          line(shell, "docker", "buildx", "bake"),
        ),
        "buildx.txt",
      );
    },
  }),

  "docker-distroless-image-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់រូបភាព distroless របស់ Docker",
    ov: [
      "Writes a multi-stage Dockerfile that ends in a distroless nonroot image for Go (static), Java, Node.js, Python or C/C++/Rust, plus a note on debugging without a shell.",
      "សរសេរ Dockerfile multi-stage ដែលបញ្ចប់ដោយរូបភាព distroless nonroot សម្រាប់ Go (static) Java Node.js Python ឬ C/C++/Rust ព្រមទាំងកំណត់ចំណាំអំពីការបំបាត់កំហុសដោយគ្មាន shell។",
    ],
    use: [
      "Use it for a small runtime image with no shell or package manager, which also shrinks the attack surface.",
      "ប្រើវាសម្រាប់រូបភាព runtime តូចដែលគ្មាន shell ឬកម្មវិធីគ្រប់គ្រងកញ្ចប់ ដែលក៏កាត់បន្ថយផ្ទៃវាយប្រហារ។",
    ],
    lim: GEN(
      "Distroless has no shell: HEALTHCHECK with curl, 'docker exec ... sh' and shell-form CMD do not work (use exec form; the :debug tag adds busybox). Tags like debian12 depend on what Google currently publishes: check the registry.",
      "Distroless គ្មាន shell៖ HEALTHCHECK ជាមួយ curl, 'docker exec ... sh' និង CMD ទម្រង់ shell មិនដំណើរការ (ប្រើទម្រង់ exec៖ tag :debug បន្ថែម busybox)។ tag ដូចជា debian12 អាស្រ័យលើអ្វីដែល Google បោះពុម្ពបច្ចុប្បន្ន៖ ពិនិត្យ registry។",
    ),
    input: false,
    opts: [
      se("language", ["go", "java", "node", "python", "c-cpp-rust"], "go", "Runtime.", "runtime។"),
      tx("entry", "app", "Binary, jar or script name.", "ឈ្មោះ binary jar ឬស្គ្រីប។"),
    ],
    s: [{ language: "go" }, { language: "node", entry: "server.js" }],
    rel: ["docker-multi-stage-build-optimizer", "docker-alpine-image-compatibility-checker", "docker-base-image-comparison"],
    refs: ["multi-stage", ...REFS],
    run: (o) => {
      const l = o.choice("language", ["go", "java", "node", "python", "c-cpp-rust"] as const, "go");
      const e = plain("entry", o.str("entry", "app") ?? "app");
      if (!/^[A-Za-z0-9._-]{1,60}$/.test(e)) fail("bBadValue", { name: "entry", detail: clip(e, 30) });
      const T: Record<string, string> = {
        go: `FROM golang:1.23 AS build\nWORKDIR /src\nCOPY go.mod go.sum ./\nRUN go mod download\nCOPY . .\nRUN CGO_ENABLED=0 go build -o /out/${e} .\n\nFROM gcr.io/distroless/static-debian12:nonroot\nCOPY --from=build /out/${e} /${e}\nENTRYPOINT ["/${e}"]`,
        java: `FROM maven:3.9-eclipse-temurin-21 AS build\nWORKDIR /src\nCOPY . .\nRUN mvn -B -q package -DskipTests\n\nFROM gcr.io/distroless/java21-debian12:nonroot\nCOPY --from=build /src/target/${e}.jar /app/${e}.jar\nENTRYPOINT ["java","-jar","/app/${e}.jar"]`,
        node: `FROM node:22 AS build\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci --omit=dev\nCOPY . .\n\nFROM gcr.io/distroless/nodejs22-debian12:nonroot\nWORKDIR /app\nCOPY --from=build /app /app\nCMD ["${e}"]`,
        python: `FROM python:3.12-slim AS build\nWORKDIR /app\nCOPY requirements.txt .\nRUN pip install --no-cache-dir --target=/deps -r requirements.txt\nCOPY . .\n\nFROM gcr.io/distroless/python3-debian12:nonroot\nWORKDIR /app\nCOPY --from=build /deps /deps\nCOPY --from=build /app /app\nENV PYTHONPATH=/deps\nCMD ["${e}"]`,
        "c-cpp-rust": `FROM rust:1.82 AS build\nWORKDIR /src\nCOPY . .\nRUN cargo build --release\n\nFROM gcr.io/distroless/cc-debian12:nonroot\nCOPY --from=build /src/target/release/${e} /${e}\nENTRYPOINT ["/${e}"]`,
      };
      return out(
        join(
          cmt("# syntax=docker/dockerfile:1 (put this first line in the file)"),
          T[l],
          cmt(
            "Debug a distroless container: use the :debug-nonroot tag temporarily (it adds busybox), or: docker run --rm -it --entrypoint=sh IMAGE:debug-nonroot",
            'Exec form only: ENTRYPOINT ["/app"], not ENTRYPOINT /app. For Java and Python check the exact tag names in the distroless registry.',
          ),
        ),
        "Dockerfile.distroless",
      );
    },
  }),

  "docker-build-benchmark-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបវាស់ពេល build របស់ Docker",
    ov: [
      "Writes a script that times a cold build (--no-cache), a warm rebuild with nothing changed and a rebuild after touching one file, repeated N times, and appends the seconds to a CSV file.",
      "សរសេរស្គ្រីបដែលវាស់ពេល build ត្រជាក់ (--no-cache) build ឡើងវិញកក់ក្តៅដោយគ្មានអ្វីផ្លាស់ប្តូរ និង build ឡើងវិញក្រោយប៉ះឯកសារមួយ ម្តងហើយម្តងទៀត N ដង ហើយបន្ថែមវិនាទីទៅឯកសារ CSV។",
    ],
    use: [
      "Run it on a quiet machine before and after you change the Dockerfile and compare the CSV.",
      "ដំណើរការវាលើម៉ាស៊ីនស្ងាត់មុន និងក្រោយអ្នកផ្លាស់ប្តូរ Dockerfile ហើយប្រៀបធៀប CSV។",
    ],
    lim: GEN(
      "A real benchmark: it builds images and deletes nothing, but a --no-cache build downloads everything and takes a lot of bandwidth and disk. Results vary with network and load; use several runs. The tag it creates is a throw-away name.",
      "ការវាស់ស្ទង់ពិតប្រាកដ៖ វា build រូបភាព ហើយមិនលុបអ្វីទេ ប៉ុន្តែការ build --no-cache ទាញយកអ្វីៗទាំងអស់ ហើយប្រើ bandwidth និងថាសច្រើន។ លទ្ធផលប្រែប្រួលតាមបណ្តាញ និងបន្ទុក៖ ប្រើការដំណើរការច្រើនដង។ tag ដែលវាបង្កើតជាឈ្មោះបោះចោល។",
    ),
    input: false,
    opts: [
      tx("context", ".", "Build context directory.", "ថតបរិបទ build។"),
      tx("touchFile", "README.md", "File to touch for the 'one change' run.", "ឯកសារដែលត្រូវប៉ះសម្រាប់ការដំណើរការ 'ផ្លាស់ប្តូរមួយ'។"),
      nu("runs", 3, 1, 20, "Repeat each scenario this many times.", "ធ្វើម្តងទៀតគ្រប់សេណារីយ៉ូចំនួននេះ។"),
      tx("csv", "build-times.csv", "CSV file.", "ឯកសារ CSV។"),
      O.shell,
    ],
    s: [{}, { context: "./app", runs: 5, shell: "powershell" }],
    rel: ["docker-build-time-analyzer", "docker-build-cache-analyzer", "docker-build-cache-configuration-generator"],
    refs: ["build-cache", "buildkit"],
    run: (o) => {
      const shell = shellOf(o);
      const c = plain("context", o.str("context", ".") ?? "");
      const tf = plain("touchFile", o.str("touchFile", "README.md") ?? "");
      const csv = plain("csv", o.str("csv", "build-times.csv") ?? "");
      for (const [n, v] of [
        ["context", c],
        ["touchFile", tf],
        ["csv", csv],
      ] as const)
        if (!/^[A-Za-z0-9_./\\:-]+$/.test(v) || v.startsWith("-")) fail("bBadValue", { name: n, detail: clip(v, 30) });
      const n = o.int("runs", 3, 1, 20);
      if (shell === "bash")
        return out(
          join(
            head(shell, "Docker build benchmark", "Linux, macOS, WSL2, Git Bash"),
            warn2("A --no-cache build downloads all layers again."),
            `CONTEXT=${c}`,
            `TOUCH=${tf}`,
            `CSV=${csv}`,
            "TAG=bench-$$:latest",
            "export DOCKER_BUILDKIT=1",
            'echo "scenario,run,seconds" > "$CSV"',
            'timeit() { local s=$(date +%s.%N 2>/dev/null || date +%s); "$@" >/dev/null 2>&1; local e=$(date +%s.%N 2>/dev/null || date +%s); echo "$e - $s" | bc; }',
            `for i in $(seq 1 ${n}); do\n  echo "cold,$i,$(timeit docker build --no-cache -t "$TAG" "$CONTEXT")" >> "$CSV"\n  echo "warm,$i,$(timeit docker build -t "$TAG" "$CONTEXT")" >> "$CSV"\n  touch "$CONTEXT/$TOUCH"\n  echo "one-change,$i,$(timeit docker build -t "$TAG" "$CONTEXT")" >> "$CSV"\ndone`,
            'cat "$CSV"',
            cmt('Remove the benchmark image when done: docker image rm "$TAG"'),
          ),
          "docker-build-bench.sh",
        );
      return out(
        join(
          head(shell, "Docker build benchmark", "Windows PowerShell 5.1+ or pwsh"),
          warn2("A --no-cache build downloads all layers again."),
          `$Context = '${c}'; $Touch = '${tf}'; $Csv = '${csv}'`,
          '$Tag = "bench-$PID:latest"',
          "'scenario,run,seconds' | Set-Content $Csv",
          "function Time-Build($extra) { (Measure-Command { docker build @extra -t $Tag $Context | Out-Null }).TotalSeconds }",
          `1..${n} | ForEach-Object {\n  "cold,$_,$(Time-Build @('--no-cache'))" | Add-Content $Csv\n  "warm,$_,$(Time-Build @())" | Add-Content $Csv\n  (Get-Item (Join-Path $Context $Touch)).LastWriteTime = Get-Date\n  "one-change,$_,$(Time-Build @())" | Add-Content $Csv\n}`,
          "Get-Content $Csv",
          cmt("Remove the benchmark image when done: docker image rm $Tag"),
        ),
        "docker-build-bench.ps1",
      );
    },
  }),

  ...performanceMoreTools,
};

function warn2(msg = "The binfmt installer runs a privileged container: only do this on a host you control."): string {
  return `# WARNING: ${msg}`;
}
