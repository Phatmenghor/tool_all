/* Docker Tools: Dockerfile analysis tools (format, validate, lint, analyse, optimise, compare, extract). Static text analysis only. (part 2 of 3) */
import { dockerfileMore } from "./dockerfile-more";
import { dockerignoreTools } from "./dockerignore";
import { clip, unique, type Json } from "../core/docker-common";
import {
  allInstructions,
  commandText,
  copyWords,
  flagOf,
  isUrl,
  pairsOf,
  portsOf,
  printDockerfile,
  printInstruction,
  resolveBases,
  shellSegments,
  splitWords,
  type Dockerfile,
  type Instruction,
} from "../core/dockerfile";
import { lintDockerfile } from "../core/dockerfile-lint";
import { bo, limit, mk, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { REFS, SAMPLE, SAMPLE_BAD, SAMPLE_MULTI, parse, issueRow, counts, minSev, filterSev, LAYER } from "./dockerfile-p1";

export const dockerfileToolsPart1: Record<string, DockerTool> = {
  ...dockerfileMore,
  ...dockerignoreTools,
  "dockerfile-formatter": mk({
    kh: "កម្មវិធីតម្រឹម Dockerfile",
    ov: [
      "Rewrites a Dockerfile in a consistent style: upper-case instructions, single spaces, JSON form spacing, one blank line between stages and optional one-command-per-line RUN chains. Comments, heredocs and flags are kept.",
      "សរសេរ Dockerfile ឡើងវិញជារចនាប័ទ្មស្មើគ្នា៖ ពាក្យបញ្ជាអក្សរធំ ចន្លោះតែមួយ ចន្លោះ JSON មួយបន្ទាត់ទទេរវាងដំណាក់កាល និងខ្សែ RUN មួយពាក្យបញ្ជាមួយបន្ទាត់ ជាជម្រើស។ មតិយោបល់ heredoc និងទង់ត្រូវបានរក្សា។",
    ],
    use: [
      "Use it before committing a Dockerfile so diffs show real changes, or to clean up a pasted file.",
      "ប្រើមុន commit Dockerfile ដើម្បីឲ្យ diff បង្ហាញការផ្លាស់ប្តូរពិតប្រាកដ ឬសម្អាតឯកសារដែលបានបិទភ្ជាប់។",
    ],
    lim: limit(
      "Line continuations are rejoined (a command broken over lines is written as one logical line, or split at && when wrapping is on); only top-level && is split, never inside quotes or $( ). Whitespace inside a multi-line quoted string may change.",
      "ការបន្តបន្ទាត់ត្រូវបានភ្ជាប់ឡើងវិញ (ពាក្យបញ្ជាដែលបំបែកជាច្រើនបន្ទាត់ត្រូវសរសេរជាបន្ទាត់តក្កមួយ ឬបំបែកត្រង់ && ពេលបើកការរុំ) មានតែ && ជាន់កំពូលប៉ុណ្ណោះត្រូវបានបំបែក មិនមែនក្នុងសញ្ញាសម្រង់ ឬ $( ) ទេ។ ចន្លោះក្នុងខ្សែអក្សរច្រើនបន្ទាត់ក្នុងសញ្ញាសម្រង់អាចផ្លាស់ប្តូរ។",
      ["static"],
    ),
    opts: [
      bo("wrapRun", true, "Put each && of a RUN chain on its own continuation line.", "ដាក់ && នីមួយៗនៃខ្សែ RUN លើបន្ទាត់បន្តរបស់ខ្លួន។"),
      bo("upper", true, "Write instruction names in upper case.", "សរសេរឈ្មោះពាក្យបញ្ជាជាអក្សរធំ។"),
    ],
    s: [
      { input: 'from   alpine:3.20\nrun  apk add --no-cache curl &&  rm -rf /tmp/x\n\n\n# start\ncmd [ "a","b" ]' },
      { input: SAMPLE_MULTI, wrapRun: false },
    ],
    rel: ["dockerfile-linter", "dockerfile-validator", "dockerfile-optimizer"],
    refs: REFS,
    run: (o, text) => {
      const df = parse(text);
      return out(printDockerfile(df, { wrapRun: o.bool("wrapRun", true), upper: o.bool("upper", true) }), "Dockerfile", {
        instructions: df.instructions.length,
        stages: df.stages.length,
      });
    },
  }),
  "dockerfile-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Dockerfile",
    ov: [
      "Checks that the text is a structurally valid Dockerfile: a FROM comes first (only ARG may precede it), instruction names are known, JSON forms parse, heredocs end, ports and COPY destinations are well formed, stage references exist.",
      "ពិនិត្យថាអត្ថបទជា Dockerfile មានរចនាសម្ព័ន្ធត្រឹមត្រូវ៖ FROM មកមុន (មានតែ ARG អាចនៅមុន) ឈ្មោះពាក្យបញ្ជាស្គាល់ JSON ញែកបាន heredoc បញ្ចប់ ច្រក និងគោលដៅ COPY ត្រឹមត្រូវ ហើយឯកសារយោងដំណាក់កាលមាន។",
    ],
    use: [
      "Use it as a quick gate before docker build, in a review, or to find why a pasted Dockerfile fails to parse.",
      "ប្រើជាច្រកត្រួតពិនិត្យរហ័សមុន docker build ក្នុងការត្រួតពិនិត្យ ឬដើម្បីរកមូលហេតុដែល Dockerfile ដែលបានបិទភ្ជាប់ញែកមិនបាន។",
    ],
    lim: limit(
      "Only errors are reported here (use the linter for style and security advice). It does not run BuildKit, so base images, build contexts and RUN commands are not checked.",
      "មានតែកំហុសប៉ុណ្ណោះត្រូវបានរាយការណ៍ទីនេះ (ប្រើ linter សម្រាប់ដំបូន្មានរចនាប័ទ្ម និងសុវត្ថិភាព)។ វាមិនដំណើរការ BuildKit ទេ ដូច្នេះរូបភាពមូលដ្ឋាន បរិបទ build និងពាក្យបញ្ជា RUN មិនត្រូវបានពិនិត្យទេ។",
      ["static"],
    ),
    s: [{ input: SAMPLE }, { input: "RUN echo hi\nFROM alpine\nEXPOSE 99999\nCOPY a b c\nCMD ['x']\nFOO bar" }],
    rel: ["dockerfile-linter", "dockerfile-formatter", "dockerfile-analyzer"],
    refs: REFS,
    run: (_o, text) => {
      const df = parse(text);
      const errors = lintDockerfile(df).filter((i) => i.severity === "error");
      return {
        valid: errors.length === 0,
        errors: errors.length,
        stages: df.stages.length,
        instructions: df.instructions.length,
        problems: errors.map(issueRow),
      };
    },
  }),
  "dockerfile-linter": mk({
    kh: "កម្មវិធីពិនិត្យ Dockerfile (Linter)",
    ov: [
      "Lints a Dockerfile with about 40 rules for correctness, best practice, performance and security (latest tags, apt/apk/pip flags, shell form, USER, ADD, secrets, curl | sh, TLS checks disabled), with the line number and a suggested fix.",
      "ពិនិត្យ Dockerfile ដោយច្បាប់ប្រមាណ ៤០ សម្រាប់ភាពត្រឹមត្រូវ ការអនុវត្តល្អ ដំណើរការ និងសុវត្ថិភាព (tag latest ទង់ apt/apk/pip shell form USER ADD ព័ត៌មានសម្ងាត់ curl | sh ការបិទ TLS) ជាមួយលេខបន្ទាត់ និងដំណោះស្រាយដែលណែនាំ។",
    ],
    use: [
      "Use it in code review and CI to keep Dockerfiles small, reproducible and safe.",
      "ប្រើក្នុងការត្រួតពិនិត្យកូដ និង CI ដើម្បីរក្សា Dockerfile តូច អាចផលិតឡើងវិញបាន និងមានសុវត្ថិភាព។",
    ],
    lim: limit(
      "The rules are heuristics over the text: a finding is advice, not proof, and a clean result is not a guarantee. For the official checks run docker build --check or hadolint locally.",
      "ច្បាប់ជា heuristic លើអត្ថបទ៖ លទ្ធផលជាដំបូន្មាន មិនមែនភស្តុតាងទេ ហើយលទ្ធផលស្អាតមិនមែនការធានាទេ។ សម្រាប់ការត្រួតពិនិត្យផ្លូវការ សូមដំណើរការ docker build --check ឬ hadolint នៅម៉ាស៊ីនរបស់អ្នក។",
      ["static"],
    ),
    opts: [minSev],
    s: [{ input: SAMPLE_BAD }, { input: SAMPLE_MULTI, minSeverity: "warning" }],
    rel: ["dockerfile-validator", "dockerfile-security-analyzer", "dockerfile-optimizer"],
    refs: [...REFS, "build-checks"],
    run: (o, text) => {
      const all = lintDockerfile(parse(text));
      const shown = filterSev(all, o.str("minSeverity", "info") ?? "info");
      return { ...counts(all), shown: shown.length, issues: shown.map(issueRow) };
    },
  }),
  "dockerfile-analyzer": mk({
    kh: "កម្មវិធីវិភាគ Dockerfile",
    ov: [
      "Summarises a Dockerfile: stages and their base images, instruction counts, how many layers the build creates, ports, environment variables and build arguments, the final USER, ENTRYPOINT and CMD, HEALTHCHECK, and the number of lint findings.",
      "សង្ខេប Dockerfile៖ ដំណាក់កាល និងរូបភាពមូលដ្ឋានរបស់វា ចំនួនពាក្យបញ្ជា ចំនួនស្រទាប់ដែល build បង្កើត ច្រក អថេរបរិស្ថាន និងអាគុយម៉ង់ build USER ENTRYPOINT និង CMD ចុងក្រោយ HEALTHCHECK និងចំនួនការរកឃើញរបស់ lint។",
    ],
    use: [
      "Use it to understand an unfamiliar Dockerfile at a glance or to document one.",
      "ប្រើដើម្បីយល់ Dockerfile ដែលមិនស្គាល់ភ្លាមៗ ឬកត់ត្រាឯកសារវា។",
    ],
    lim: limit(
      "Layer counts are derived from instruction types (RUN, COPY and ADD create filesystem layers); image sizes are never estimated because they depend on the base image and the build.",
      "ចំនួនស្រទាប់ត្រូវបានគណនាពីប្រភេទពាក្យបញ្ជា (RUN COPY និង ADD បង្កើតស្រទាប់ប្រព័ន្ធឯកសារ)។ ទំហំរូបភាពមិនត្រូវបានប៉ាន់ស្មានទេ ព្រោះវាអាស្រ័យលើរូបភាពមូលដ្ឋាន និង build។",
      ["static"],
    ),
    s: [{ input: SAMPLE }, { input: SAMPLE_MULTI }],
    rel: ["dockerfile-instruction-inspector", "dockerfile-layer-analyzer", "dockerfile-linter"],
    refs: REFS,
    run: (_o, text) => {
      const df = parse(text);
      const bases = resolveBases(df);
      const last = df.stages[df.stages.length - 1];
      const byCmd: Record<string, number> = {};
      for (const i of allInstructions(df)) byCmd[i.cmd] = (byCmd[i.cmd] ?? 0) + 1;
      const issues = lintDockerfile(df);
      const fin = last?.instructions ?? [];
      const lastOf = (c: string): Instruction | undefined => [...fin].reverse().find((i) => i.cmd === c);
      return {
        stages: df.stages.length,
        instructions: df.instructions.length,
        layerInstructions: df.stages.flatMap((s) => s.instructions).filter((i) => LAYER.has(i.cmd)).length,
        syntax: df.syntax || undefined,
        baseImages: bases.map((b) => ({
          stage: b.stage.name || String(b.stage.index),
          image: b.image,
          ...(b.isStage ? { fromStage: true } : {}),
        })),
        instructionCounts: byCmd,
        exposedPorts: unique(fin.filter((i) => i.cmd === "EXPOSE").flatMap((i) => portsOf(i).map((p) => p.raw))),
        env: unique(
          df.stages
            .flatMap((s) => s.instructions)
            .filter((i) => i.cmd === "ENV")
            .flatMap((i) => pairsOf(i).map((p) => p.key)),
        ),
        buildArgs: unique(
          [...df.globalArgs, ...df.stages.flatMap((s) => s.instructions).filter((i) => i.cmd === "ARG")].flatMap((i) =>
            pairsOf(i).map((p) => p.key),
          ),
        ),
        finalUser: lastOf("USER")?.args ?? "root (default)",
        entrypoint: lastOf("ENTRYPOINT") ? printInstruction(lastOf("ENTRYPOINT")!) : null,
        cmd: lastOf("CMD") ? printInstruction(lastOf("CMD")!) : null,
        healthcheck: fin.some((i) => i.cmd === "HEALTHCHECK"),
        ...counts(issues),
      };
    },
  }),
  "dockerfile-optimizer": mk({
    kh: "កម្មវិធីបង្កើនប្រសិទ្ធភាព Dockerfile",
    ov: [
      "Rewrites a Dockerfile with the safe size and cache improvements it can do by text: merges consecutive plain RUN lines, adds --no-install-recommends, --no-cache and --no-cache-dir, cleans apt lists in the same layer and turns ADD of local files into COPY. Every change is listed.",
      "សរសេរ Dockerfile ឡើងវិញជាមួយការកែលម្អទំហំ និង cache ដែលសុវត្ថិភាពដែលអាចធ្វើបានតាមអត្ថបទ៖ បញ្ចូលបន្ទាត់ RUN ធម្មតាជាប់គ្នា បន្ថែម --no-install-recommends --no-cache និង --no-cache-dir សម្អាត apt lists ក្នុងស្រទាប់ដូចគ្នា និងប្តូរ ADD នៃឯកសារមូលដ្ឋានទៅ COPY។ រាល់ការផ្លាស់ប្តូរត្រូវបានរាយ។",
    ],
    use: [
      "Use it as a starting point for a leaner image, then review the diff and build to confirm.",
      "ប្រើជាចំណុចចាប់ផ្តើមសម្រាប់រូបភាពស្តើងជាងមុន បន្ទាប់មកពិនិត្យ diff និង build ដើម្បីបញ្ជាក់។",
    ],
    lim: limit(
      "Only mechanical, low-risk rewrites are made; multi-stage builds, smaller base images and dependency pruning need your judgement. No size is estimated or measured: build the result and compare with docker image ls.",
      "មានតែការសរសេរឡើងវិញដោយម៉ាស៊ីនដែលហានិភ័យទាបប៉ុណ្ណោះត្រូវបានធ្វើ៖ multi-stage រូបភាពមូលដ្ឋានតូចជាងមុន និងការកាត់ dependency ត្រូវការការវិនិច្ឆ័យរបស់អ្នក។ គ្មានទំហំត្រូវបានប៉ាន់ស្មាន ឬវាស់ទេ៖ សូម build លទ្ធផល ហើយប្រៀបធៀបដោយ docker image ls។",
      ["static"],
    ),
    opts: [
      bo("mergeRuns", true, "Merge consecutive RUN instructions into one layer.", "បញ្ចូលពាក្យបញ្ជា RUN ជាប់គ្នាជាស្រទាប់មួយ។"),
      bo("flags", true, "Add the package manager flags that keep layers small.", "បន្ថែមទង់ package manager ដែលរក្សាស្រទាប់តូច។"),
    ],
    s: [
      {
        input:
          'FROM ubuntu:24.04\nRUN apt-get update\nRUN apt-get install -y curl git\nRUN pip install requests\nADD app.py /app/app.py\nCMD ["python3", "/app/app.py"]',
      },
      { input: "FROM alpine:3.20\nRUN apk add curl\nRUN echo done", mergeRuns: false },
    ],
    rel: ["dockerfile-linter", "dockerfile-formatter", "docker-image-optimization-advisor"],
    refs: [...REFS, "build-cache"],
    run: (o, text) => {
      const df = parse(text);
      const changes: string[] = [];
      const stages = df.stages.map((s) => s.instructions);
      for (const ins of stages) {
        if (o.bool("flags", true))
          for (const i of ins) {
            if (i.cmd === "ADD") {
              const { sources } = copyWords(i);
              if (
                sources.length > 0 &&
                !sources.some(isUrl) &&
                !sources.some((x) => /\.(?:tar|tgz|tar\.gz|tar\.bz2|tar\.xz|txz)$/i.test(x)) &&
                !i.heredocs.length
              ) {
                i.cmd = "COPY";
                changes.push(`line ${i.line}: ADD of local files changed to COPY`);
              }
            }
            if (i.cmd !== "RUN" || i.json || i.heredocs.length > 0) continue;
            let a = i.args;
            const b = a;
            a = a.replace(/(\bapt(?:-get)?\s+install\b)(?![^&;|]*--no-install-recommends)/g, "$1 --no-install-recommends");
            a = a.replace(/(\bapk\s+add\b)(?![^&;|]*--no-cache)/g, "$1 --no-cache");
            a = a.replace(/(\bpip3?\s+install\b)(?![^&;|]*--no-cache-dir)/g, "$1 --no-cache-dir");
            if (/\bapt(?:-get)?\s+install\b/.test(a) && !/\/var\/lib\/apt\/lists/.test(a)) a = `${a} && rm -rf /var/lib/apt/lists/*`;
            if (a !== b) {
              i.args = a;
              changes.push(`line ${i.line}: package manager flags or apt cleanup added`);
            }
          }
        if (o.bool("mergeRuns", true)) {
          for (let k = ins.length - 1; k > 0; k -= 1) {
            const a = ins[k - 1];
            const b = ins[k];
            const plain = (x: Instruction): boolean =>
              x.cmd === "RUN" &&
              !x.json &&
              x.heredocs.length === 0 &&
              x.flags.length === 0 &&
              x.args !== "" &&
              !/(?:^|[\s;&|])(?:cd|export|source|set)\s/.test(x.args);
            if (plain(a) && plain(b)) {
              changes.push(`lines ${a.line}-${b.line}: consecutive RUN instructions merged`);
              a.args = `${a.args} && ${b.args}`;
              a.endLine = b.endLine;
              ins.splice(k, 1);
            }
          }
        }
      }
      df.stages.forEach((s, i) => {
        s.instructions = stages[i];
      });
      df.instructions = [...df.globalArgs, ...df.stages.flatMap((s) => [s.from, ...s.instructions])].sort((x, y) => x.line - y.line);
      const text2 = printDockerfile(df, { wrapRun: true });
      return out(
        `${text2}`,
        "Dockerfile",
        { changes: changes.length, ...(changes.length ? {} : { note: "nothing to rewrite mechanically" }) },
        "text/plain",
      );
    },
  }),
  "dockerfile-security-analyzer": mk({
    kh: "កម្មវិធីវិភាគសុវត្ថិភាព Dockerfile",
    ov: [
      "Looks only for security problems in a Dockerfile: running as root, latest or unpinned base images, secrets in ENV and ARG (names only, never values), ADD from URLs, curl piped to a shell, disabled TLS or signature checks, credentials in URLs, private keys, chmod 777, SSH exposed.",
      "ស្វែងរកតែបញ្ហាសុវត្ថិភាពក្នុង Dockerfile៖ ដំណើរការជា root រូបភាពមូលដ្ឋាន latest ឬមិនបានខ្ទាស់ ព័ត៌មានសម្ងាត់ក្នុង ENV និង ARG (ឈ្មោះតែប៉ុណ្ណោះ មិនមែនតម្លៃទេ) ADD ពី URL curl បញ្ជូនទៅ shell ការបិទ TLS ឬហត្ថលេខា ព័ត៌មានផ្ទៀងផ្ទាត់ក្នុង URL កូនសោឯកជន chmod 777 និង SSH ត្រូវបានបើក។",
    ],
    use: ["Use it as a pre-merge security gate next to an image scanner.", "ប្រើជាច្រកសុវត្ថិភាពមុន merge នៅជាប់នឹងឧបករណ៍ស្កេនរូបភាព។"],
    lim: limit(
      "It reads the Dockerfile only: it finds no CVEs and says nothing about the packages inside the image. Use Trivy, Grype or Docker Scout on the built image for vulnerabilities. A clean result does not mean the image is safe.",
      "វាអានតែ Dockerfile ប៉ុណ្ណោះ៖ វារកមិនឃើញ CVE ហើយមិននិយាយអ្វីអំពីកញ្ចប់ក្នុងរូបភាពទេ។ ប្រើ Trivy Grype ឬ Docker Scout លើរូបភាពដែលបាន build សម្រាប់ភាពងាយរងគ្រោះ។ លទ្ធផលស្អាតមិនមានន័យថារូបភាពមានសុវត្ថិភាពទេ។",
      ["static", "secrets"],
    ),
    sensitive: true,
    s: [{ input: SAMPLE_BAD }, { input: SAMPLE_MULTI }],
    rel: ["dockerfile-linter", "docker-compose-security-analyzer", "dockerfile-non-root-user-generator"],
    refs: ["engine-security", "dockerfile-best-practices", "docker-scout"],
    run: (_o, text) => {
      const issues = lintDockerfile(parse(text), { onlyCategory: "security" });
      return { ...counts(issues), findings: issues.length, issues: issues.map(issueRow) };
    },
  }),
  "dockerfile-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀប Dockerfile",
    ov: [
      "Compares two Dockerfiles instruction by instruction and lists what was added, removed or changed, plus the differences in base images, ports, USER, ENTRYPOINT and CMD.",
      "ប្រៀបធៀប Dockerfile ពីរតាមពាក្យបញ្ជានីមួយៗ ហើយរាយអ្វីដែលបានបន្ថែម យកចេញ ឬផ្លាស់ប្តូរ រួមទាំងភាពខុសគ្នានៃរូបភាពមូលដ្ឋាន ច្រក USER ENTRYPOINT និង CMD។",
    ],
    use: ["Use it to review a Dockerfile change, or to compare two environments.", "ប្រើដើម្បីពិនិត្យការផ្លាស់ប្តូរ Dockerfile ឬប្រៀបធៀបបរិស្ថានពីរ។"],
    lim: limit(
      "Formatting and comments are ignored; instructions are compared as normalised text, so a pure reorder shows as removed plus added.",
      "ទម្រង់ និងមតិយោបល់ត្រូវបានមិនគិត។ ពាក្យបញ្ជាត្រូវបានប្រៀបធៀបជាអត្ថបទធម្មតា ដូច្នេះការតម្រៀបឡើងវិញបង្ហាញជាការយកចេញ និងបន្ថែម។",
      ["static"],
    ),
    opts: [
      {
        name: "other",
        type: "textarea",
        default: "",
        desc: ["The second Dockerfile (the changed version).", "Dockerfile ទីពីរ (កំណែដែលបានផ្លាស់ប្តូរ)។"],
      },
    ],
    s: [
      { input: SAMPLE, other: SAMPLE.replace("node:22-alpine", "node:24-alpine").replace("EXPOSE 3000", "EXPOSE 8080\nUSER node") },
      { input: SAMPLE_BAD, other: SAMPLE_MULTI },
    ],
    rel: ["dockerfile-analyzer", "docker-compose-comparison", "docker-image-comparison"],
    refs: REFS,
    run: (o, text) => {
      const a = parse(text);
      const b = parse(o.str("other", "", true, null, 5_000_000) ?? "");
      const norm = (d: Dockerfile): string[] => d.instructions.map((i) => printInstruction(i).replace(/\s+/g, " "));
      const x = norm(a);
      const y = norm(b);
      const sy = new Set(y);
      const sx = new Set(x);
      const removed = x.filter((l) => !sy.has(l));
      const added = y.filter((l) => !sx.has(l));
      const summary = (d: Dockerfile): Json => {
        const f = d.stages[d.stages.length - 1]?.instructions ?? [];
        const g = (c: string): string =>
          f
            .filter((i) => i.cmd === c)
            .map((i) => i.args)
            .join(" | ");
        return {
          bases: resolveBases(d)
            .map((r) => r.image)
            .join(", "),
          ports: g("EXPOSE"),
          user: g("USER"),
          entrypoint: g("ENTRYPOINT"),
          cmd: g("CMD"),
        };
      };
      const sa = summary(a);
      const sb = summary(b);
      return {
        identical: removed.length === 0 && added.length === 0 && x.length === y.length,
        removed,
        added,
        differences: Object.keys(sa)
          .filter((k) => sa[k] !== sb[k])
          .map((k) => ({ field: k, first: sa[k], second: sb[k] })),
      };
    },
  }),
  "dockerfile-instruction-inspector": mk({
    kh: "កម្មវិធីត្រួតពិនិត្យពាក្យបញ្ជា Dockerfile",
    ov: [
      "Lists every instruction of a Dockerfile with its line, stage, flags, exec or shell form, whether it creates a filesystem layer, and what it does. Filter by instruction name to see only RUN, COPY and so on.",
      "រាយពាក្យបញ្ជាទាំងអស់នៃ Dockerfile ជាមួយបន្ទាត់ ដំណាក់កាល ទង់ ទម្រង់ exec ឬ shell ថាតើវាបង្កើតស្រទាប់ប្រព័ន្ធឯកសារឬអត់ និងអ្វីដែលវាធ្វើ។ ត្រងតាមឈ្មោះពាក្យបញ្ជាដើម្បីមើលតែ RUN COPY ជាដើម។",
    ],
    use: [
      "Use it to learn what each line does or to audit one kind of instruction.",
      "ប្រើដើម្បីរៀនអ្វីដែលបន្ទាត់នីមួយៗធ្វើ ឬត្រួតពិនិត្យប្រភេទពាក្យបញ្ជាមួយ។",
    ],
    lim: limit(
      "Descriptions are generic for each instruction type; they do not simulate what the command does inside the image.",
      "ការពិពណ៌នាជាទូទៅសម្រាប់ប្រភេទពាក្យបញ្ជានីមួយៗ ហើយមិនត្រូវបានក្លែងធ្វើអ្វីដែលពាក្យបញ្ជាធ្វើក្នុងរូបភាពទេ។",
      ["static"],
    ),
    opts: [
      {
        name: "instruction",
        type: "text",
        default: "",
        desc: [
          "Only show this instruction (for example RUN or COPY); empty shows all.",
          "បង្ហាញតែពាក្យបញ្ជានេះ (ឧទាហរណ៍ RUN ឬ COPY)។ ទទេ បង្ហាញទាំងអស់។",
        ],
      },
    ],
    s: [{ input: SAMPLE }, { input: SAMPLE_MULTI, instruction: "copy" }],
    rel: ["dockerfile-analyzer", "dockerfile-layer-analyzer", "dockerfile-linter"],
    refs: REFS,
    run: (o, text) => {
      const df = parse(text);
      const want = (o.str("instruction", "") ?? "").trim().toUpperCase();
      const WHAT: Record<string, string> = {
        FROM: "starts a build stage from a base image",
        RUN: "runs a command and commits the result as a layer",
        COPY: "copies files from the build context or another stage",
        ADD: "copies files, extracts local tar archives and can fetch URLs",
        ENV: "sets environment variables for build and runtime",
        ARG: "defines a build-time variable",
        EXPOSE: "documents a port; it does not publish it",
        USER: "sets the user for later instructions and the container",
        WORKDIR: "sets the working directory",
        CMD: "default command or arguments for the container",
        ENTRYPOINT: "the executable the container runs",
        HEALTHCHECK: "how Docker tests that the container is healthy",
        LABEL: "adds image metadata",
        VOLUME: "declares a mount point",
        SHELL: "changes the default shell for shell-form instructions",
        STOPSIGNAL: "the signal sent to stop the container",
        ONBUILD: "runs an instruction when this image is used as a base",
        MAINTAINER: "deprecated author field",
      };
      const rows = df.instructions
        .filter((i) => want === "" || i.cmd === want)
        .map((i) => ({
          line: i.line,
          stage: i.stage < 0 ? "global" : df.stages[i.stage].name || i.stage,
          instruction: i.cmd,
          flags: i.flags.map((f) => (f.value === undefined ? `--${f.name}` : `--${f.name}=${f.value}`)),
          form: i.json ? "exec (JSON)" : i.heredocs.length ? "heredoc" : "shell",
          layer: LAYER.has(i.cmd),
          arguments: clip(i.args, 140),
          meaning: WHAT[i.cmd] ?? "unknown instruction",
        }));
      return { total: df.instructions.length, shown: rows.length, instructions: rows };
    },
  }),
  "dockerfile-dependency-analyzer": mk({
    kh: "កម្មវិធីវិភាគភាពអាស្រ័យ Dockerfile",
    ov: [
      "Finds what a Dockerfile depends on: base images, packages installed with apt, apk, yum/dnf, pip, npm, yarn, pnpm, gem, go install and cargo, files fetched from URLs, and the stage-to-stage copies of a multi-stage build.",
      "រកអ្វីដែល Dockerfile អាស្រ័យលើ៖ រូបភាពមូលដ្ឋាន កញ្ចប់ដែលដំឡើងដោយ apt apk yum/dnf pip npm yarn pnpm gem go install និង cargo ឯកសារដែលទាញពី URL និងការចម្លងពីដំណាក់កាលមួយទៅមួយទៀតនៃ multi-stage build។",
    ],
    use: [
      "Use it for an inventory before an upgrade, a licence review or a supply-chain review.",
      "ប្រើសម្រាប់បញ្ជីសារពើភ័ណ្ឌមុនការធ្វើឲ្យប្រសើរ ការត្រួតពិនិត្យអាជ្ញាបណ្ណ ឬការត្រួតពិនិត្យខ្សែសង្វាក់ផ្គត់ផ្គង់។",
    ],
    lim: limit(
      "Only packages named literally on the command line are found; packages pulled in by requirements files, lock files or scripts are listed as files, and transitive dependencies are not resolved.",
      "រកឃើញតែកញ្ចប់ដែលមានឈ្មោះដោយផ្ទាល់លើបន្ទាត់ពាក្យបញ្ជាប៉ុណ្ណោះ៖ កញ្ចប់ដែលទាញដោយឯកសារ requirements ឯកសារ lock ឬស្គ្រីបត្រូវបានរាយជាឯកសារ ហើយ dependency បន្ទាប់បន្សំមិនត្រូវបានដោះស្រាយទេ។",
      ["static"],
    ),
    s: [
      {
        input:
          'FROM python:3.12-slim\nRUN apt-get update && apt-get install -y --no-install-recommends gcc libpq-dev && rm -rf /var/lib/apt/lists/*\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt flask==3.0.3\nCMD ["python", "app.py"]',
      },
      { input: SAMPLE_MULTI },
    ],
    rel: ["dockerfile-base-image-extractor", "dockerfile-analyzer", "docker-image-dependency-analyzer"],
    refs: REFS,
    run: (_o, text) => {
      const df = parse(text);
      const pk: { manager: string; package: string; line: number }[] = [];
      const files: { manager: string; file: string; line: number }[] = [];
      const urls: { url: string; line: number }[] = [];
      const MGR: [string, RegExp][] = [
        ["apt", /^(?:sudo\s+)?apt(?:-get)?\s+install\s+(.*)$/],
        ["apk", /^apk\s+(?:--?\S+\s+)*add\s+(.*)$/],
        ["yum/dnf", /^(?:yum|dnf|microdnf)\s+(?:-\S+\s+)*install\s+(.*)$/],
        ["pip", /^pip3?\s+install\s+(.*)$/],
        ["npm", /^npm\s+(?:install|i|add)\s+(.*)$/],
        ["yarn", /^yarn\s+add\s+(.*)$/],
        ["pnpm", /^pnpm\s+(?:add|install)\s+(.*)$/],
        ["gem", /^gem\s+install\s+(.*)$/],
        ["go", /^go\s+install\s+(.*)$/],
        ["cargo", /^cargo\s+install\s+(.*)$/],
      ];
      for (const ins of allInstructions(df)) {
        if (ins.cmd === "ADD" || ins.cmd === "COPY")
          for (const s of copyWords(ins).sources) if (isUrl(s)) urls.push({ url: s.replace(/\/\/[^/@]*@/, "//***@"), line: ins.line });
        if (ins.cmd !== "RUN") continue;
        for (const seg of shellSegments(commandText(ins))) {
          for (const [m, re] of MGR) {
            const mt = re.exec(seg);
            if (!mt) continue;
            const w = splitWords(mt[1]);
            for (let k = 0; k < w.length; k += 1) {
              const x = w[k];
              if (x === "-r" || x === "--requirement" || x === "-c") {
                if (w[k + 1]) files.push({ manager: m, file: w[k + 1], line: ins.line });
                k += 1;
              } else if (!x.startsWith("-") && x !== "&&") pk.push({ manager: m, package: x, line: ins.line });
            }
          }
          for (const u of seg.match(/https?:\/\/[^\s"'|;&)]+/g) ?? [])
            urls.push({ url: u.replace(/\/\/[^/@]*@/, "//***@"), line: ins.line });
        }
      }
      const copies = df.stages
        .flatMap((s) => s.instructions)
        .filter((i) => i.cmd === "COPY" && flagOf(i, "from") !== undefined)
        .map((i) => ({ line: i.line, from: flagOf(i, "from"), paths: copyWords(i).sources.join(" ") }));
      return {
        baseImages: resolveBases(df).map((b) => b.image),
        packages: pk,
        requirementFiles: files,
        urls,
        stageCopies: copies,
        totals: { packages: pk.length, urls: urls.length },
      };
    },
  }),
};
