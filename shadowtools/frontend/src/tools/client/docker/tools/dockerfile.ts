/* Docker Tools: Dockerfile analysis tools (format, validate, lint, analyse, optimise, compare, extract). Static text analysis only. */
import { dockerfileToolsPart1 } from "./dockerfile-p2";
import { isSecretName, mask, unique } from "../core/docker-common";
import { copyWords, expandVars, flagOf, globalArgDefaults, pairsOf, portsOf, resolveBases } from "../core/dockerfile";
import { bo, limit, mk, type DockerTool } from "../core/kit";
import { REFS, SAMPLE, SAMPLE_BAD, SAMPLE_MULTI, parse, LAYER } from "./dockerfile-p1";
export * from "./dockerfile-p1";
export * from "./dockerfile-p2";

export const dockerfileTools: Record<string, DockerTool> = {
  ...dockerfileToolsPart1,
  "dockerfile-layer-analyzer": mk({
    kh: "កម្មវិធីវិភាគស្រទាប់ Dockerfile",
    ov: [
      "Counts the filesystem layers a Dockerfile will create (RUN, COPY and ADD), separates metadata-only instructions, and shows layers per stage with cache-friendly order hints such as copying dependency files before the source.",
      "រាប់ស្រទាប់ប្រព័ន្ធឯកសារដែល Dockerfile នឹងបង្កើត (RUN COPY និង ADD) ញែកពាក្យបញ្ជាមេតាដាតាតែប៉ុណ្ណោះ ហើយបង្ហាញស្រទាប់ក្នុងមួយដំណាក់កាលជាមួយតម្រុយលំដាប់ដែលងាយ cache ដូចជាចម្លងឯកសារ dependency មុនកូដ។",
    ],
    use: [
      "Use it to see where a build creates many layers and where the cache will be invalidated.",
      "ប្រើដើម្បីមើលកន្លែងដែល build បង្កើតស្រទាប់ច្រើន និងកន្លែងដែល cache នឹងត្រូវបានធ្វើឲ្យអសុពលភាព។",
    ],
    lim: limit(
      "The tool counts layers from the text; it does not know the size of any layer. Use docker history on the built image for real sizes (and the Docker Image History Analyzer to read them).",
      "ឧបករណ៍រាប់ស្រទាប់ពីអត្ថបទ វាមិនដឹងទំហំស្រទាប់ណាមួយទេ។ ប្រើ docker history លើរូបភាពដែលបាន build សម្រាប់ទំហំពិត (និងឧបករណ៍វិភាគ History រូបភាព Docker ដើម្បីអានវា)។",
      ["static"],
    ),
    s: [{ input: SAMPLE }, { input: SAMPLE_BAD }],
    rel: ["dockerfile-analyzer", "docker-image-history-analyzer", "dockerfile-optimizer"],
    refs: ["build-cache", ...REFS],
    run: (_o, text) => {
      const df = parse(text);
      const hints: string[] = [];
      const stages = df.stages.map((s) => {
        const ins = s.instructions;
        const layers = ins.filter((i) => LAYER.has(i.cmd));
        const firstCopyAll = ins.findIndex(
          (i) => i.cmd === "COPY" && flagOf(i, "from") === undefined && copyWords(i).sources.some((x) => x === "." || x === "./"),
        );
        const firstInstall = ins.findIndex(
          (i) => i.cmd === "RUN" && /\b(?:npm|yarn|pnpm|pip3?|bundle|composer|go mod|mvn|gradle)\b/.test(i.args),
        );
        if (firstCopyAll >= 0 && firstInstall > firstCopyAll)
          hints.push(
            `stage ${s.name || s.index}: the dependency install runs after COPY . so any source change reinstalls everything; copy the dependency manifest first`,
          );
        const runs = ins.filter((i) => i.cmd === "RUN").length;
        if (runs > 5) hints.push(`stage ${s.name || s.index}: ${runs} RUN layers; chain related commands`);
        return {
          stage: s.name || String(s.index),
          base: s.base,
          layers: layers.length,
          run: runs,
          copy: ins.filter((i) => i.cmd === "COPY").length,
          add: ins.filter((i) => i.cmd === "ADD").length,
          metadataOnly: ins.length - layers.length,
        };
      });
      const last = stages[stages.length - 1];
      return {
        stages,
        totalLayerInstructions: stages.reduce((n, s) => n + s.layers, 0),
        finalImageLayers: last ? `${last.layers} from this stage plus the base image's own layers` : "n/a",
        hints,
      };
    },
  }),
  "dockerfile-environment-variable-extractor": mk({
    kh: "កម្មវិធីស្រង់អថេរបរិស្ថាន Dockerfile",
    ov: [
      "Extracts every ENV and ARG from a Dockerfile with its stage, line and scope (build-time or runtime). Values of names that look like secrets are masked; ARG without a default shows as required at build time.",
      "ស្រង់ ENV និង ARG ទាំងអស់ពី Dockerfile ជាមួយដំណាក់កាល បន្ទាត់ និងវិសាលភាព (ពេល build ឬពេលរត់)។ តម្លៃនៃឈ្មោះដែលមើលទៅដូចព័ត៌មានសម្ងាត់ត្រូវបានបិទបាំង។ ARG គ្មានតម្លៃលំនាំដើមបង្ហាញថាតម្រូវឲ្យមានពេល build។",
    ],
    use: [
      "Use it to build a .env.example, document configuration or review leaked secrets.",
      "ប្រើដើម្បីបង្កើត .env.example កត់ត្រាការកំណត់រចនាសម្ព័ន្ធ ឬពិនិត្យព័ត៌មានសម្ងាត់ដែលលេច។",
    ],
    lim: limit(
      "Variables set by a script at runtime or by the base image are not visible. Masking is by name pattern (password, token, secret, key...): a secret with an innocent name is shown.",
      "អថេរដែលកំណត់ដោយស្គ្រីបពេលរត់ ឬដោយរូបភាពមូលដ្ឋានមើលមិនឃើញទេ។ ការបិទបាំងតាមលំនាំឈ្មោះ (password token secret key...)៖ ព័ត៌មានសម្ងាត់ដែលមានឈ្មោះគ្មានគ្រោះថ្នាក់នឹងត្រូវបានបង្ហាញ។",
      ["static", "secrets"],
    ),
    sensitive: true,
    opts: [
      bo("reveal", false, "Show values that look like secrets (off: masked as ***).", "បង្ហាញតម្លៃដែលមើលទៅដូចព័ត៌មានសម្ងាត់ (បិទ៖ បិទបាំងជា ***)។"),
    ],
    s: [
      { input: "ARG VERSION=1.0\nARG BUILD_TOKEN\nFROM alpine\nENV APP_ENV=production DB_PASSWORD=hunter2\nENV LEGACY value" },
      { input: SAMPLE_MULTI },
    ],
    rel: ["docker-compose-environment-variable-extractor", "dockerfile-security-analyzer", "dockerfile-build-argument-generator"],
    refs: REFS,
    run: (o, text) => {
      const df = parse(text);
      const vars = globalArgDefaults(df);
      void vars;
      const rows = df.instructions
        .filter((i) => i.cmd === "ENV" || i.cmd === "ARG")
        .flatMap((i) =>
          pairsOf(i).map((p) => ({
            name: p.key,
            kind: i.cmd,
            scope: i.cmd === "ARG" ? "build time" : "runtime (and build)",
            stage: i.stage < 0 ? "global" : df.stages[i.stage].name || String(i.stage),
            line: i.line,
            value: !p.hasValue
              ? "(none: required at build time)"
              : isSecretName(p.key) && !o.bool("reveal", false)
                ? mask(p.value)
                : p.value,
            ...(isSecretName(p.key) && p.hasValue && p.value !== "" ? { warning: "secret value baked into the image history" } : {}),
          })),
        );
      return { count: rows.length, variables: rows };
    },
  }),
  "dockerfile-port-extractor": mk({
    kh: "កម្មវិធីស្រង់ច្រក Dockerfile",
    ov: [
      "Extracts every EXPOSE port (including ranges, protocols and variables) and prints ready-to-use docker run -p flags and a Compose ports list. EXPOSE only documents a port: it does not publish it.",
      "ស្រង់ច្រក EXPOSE ទាំងអស់ (រួមទាំងជួរ ពិធីការ និងអថេរ) ហើយបោះពុម្ពទង់ docker run -p និងបញ្ជីច្រក Compose ដែលរួចរាល់ប្រើ។ EXPOSE គ្រាន់តែកត់ត្រាច្រក វាមិនបោះពុម្ពវាទេ។",
    ],
    use: [
      "Use it to turn a Dockerfile's declared ports into run flags or a compose ports block.",
      "ប្រើដើម្បីប្តូរច្រកដែលបានប្រកាសក្នុង Dockerfile ទៅជាទង់ run ឬប្លុកច្រក compose។",
    ],
    lim: limit(
      "Only EXPOSE lines are read: the application may listen on other ports, and a port given by a variable cannot be resolved. Host ports are suggested equal to the container ports; change them if they clash.",
      "មានតែបន្ទាត់ EXPOSE ប៉ុណ្ណោះត្រូវបានអាន៖ កម្មវិធីអាចស្តាប់លើច្រកផ្សេង ហើយច្រកដែលផ្តល់ដោយអថេរមិនអាចដោះស្រាយបានទេ។ ច្រកម៉ាស៊ីនត្រូវបានណែនាំស្មើនឹងច្រក container សូមផ្លាស់ប្តូរបើវាប៉ះគ្នា។",
      ["static"],
    ),
    s: [{ input: "FROM nginx\nEXPOSE 80 443/tcp\nEXPOSE 5353/udp 8000-8002" }, { input: "FROM alpine\nARG PORT=3000\nEXPOSE $PORT 22" }],
    rel: ["docker-compose-port-mapping-generator", "docker-container-port-mapping-inspector", "dockerfile-analyzer"],
    refs: REFS,
    run: (_o, text) => {
      const df = parse(text);
      const ports = df.instructions.filter((i) => i.cmd === "EXPOSE").flatMap((i) => portsOf(i).map((p) => ({ ...p, line: i.line })));
      const vars = globalArgDefaults(df);
      const rows = ports.map((p) => {
        const e = !p.valid && /\$/.test(p.raw) ? expandVars(p.raw, vars).text : p.raw;
        const m = /^(\d+)(?:-(\d+))?(?:\/(tcp|udp|sctp))?$/.exec(e);
        return {
          port: p.raw,
          resolved: e,
          protocol: m?.[3] ?? p.protocol,
          valid: p.valid || m !== null,
          line: p.line,
          flag: m
            ? `-p ${m[1]}${m[2] ? `-${m[2]}` : ""}:${m[1]}${m[2] ? `-${m[2]}` : ""}${(m[3] ?? "tcp") === "tcp" ? "" : `/${m[3]}`}`
            : null,
        };
      });
      return {
        count: rows.length,
        ports: rows,
        dockerRunFlags: rows
          .filter((r) => r.flag)
          .map((r) => r.flag)
          .join(" "),
        composePorts: rows.filter((r) => r.flag).map((r) => `- "${(r.flag as string).slice(3)}"`),
        warnings: rows.filter((r) => r.port === "22" || r.resolved === "22").map(() => "port 22: avoid SSH inside containers"),
      };
    },
  }),
  "dockerfile-base-image-extractor": mk({
    kh: "កម្មវិធីស្រង់រូបភាពមូលដ្ឋាន Dockerfile",
    ov: [
      "Lists the base image of every stage after ARG expansion, split into registry, repository, tag and digest, and tells which are pinned by tag or digest, which use latest, which are earlier stages and which are scratch.",
      "រាយរូបភាពមូលដ្ឋាននៃដំណាក់កាលនីមួយៗក្រោយពេលពង្រីក ARG បំបែកជា registry repository tag និង digest ហើយប្រាប់ថាមួយណាត្រូវបានខ្ទាស់ដោយ tag ឬ digest មួយណាប្រើ latest មួយណាជាដំណាក់កាលមុន និងមួយណា scratch។",
    ],
    use: [
      "Use it to see which images a build pulls, for an allow-list check or a refresh plan.",
      "ប្រើដើម្បីមើលរូបភាពដែល build ទាញ សម្រាប់ការត្រួតពិនិត្យបញ្ជីអនុញ្ញាត ឬផែនការធ្វើឲ្យថ្មី។",
    ],
    lim: limit(
      "Nothing is pulled: the tool cannot tell whether a tag exists, which digest a tag points to today, or whether the image is maintained.",
      "គ្មានអ្វីត្រូវបានទាញទេ៖ ឧបករណ៍មិនអាចប្រាប់ថា tag មានឬអត់ tag ចង្អុលទៅ digest មួយណាសព្វថ្ងៃ ឬរូបភាពត្រូវបានថែទាំឬអត់។",
      ["static"],
    ),
    s: [
      { input: SAMPLE_MULTI },
      {
        input:
          "ARG BASE=ghcr.io/org/base\nFROM ${BASE}:latest AS dev\nFROM node@sha256:" + "a".repeat(64) + " AS prod\nFROM scratch\nFROM dev",
      },
    ],
    rel: ["docker-image-reference-parser", "dockerfile-dependency-analyzer", "docker-image-base-image-analyzer"],
    refs: REFS,
    run: (_o, text) => {
      const df = parse(text);
      const rows = resolveBases(df).map((b) => ({
        stage: b.stage.name || b.stage.index,
        line: b.stage.from.line,
        written: b.stage.base,
        image: b.image,
        kind: b.isStage ? "earlier stage" : b.isScratch ? "scratch" : "image",
        registry: b.ref?.domain ?? "",
        repository: b.ref?.path ?? "",
        tag: b.ref?.tag ?? "",
        digest: b.ref?.digest ?? "",
        pinned: b.ref ? (b.ref.digest !== "" ? "digest" : b.ref.tag !== "" && b.ref.tag !== "latest" ? "tag" : "no (latest)") : "n/a",
        issues: b.ref?.issues ?? [],
        platform: b.stage.platform || undefined,
      }));
      return { stages: rows.length, images: unique(rows.filter((r) => r.kind === "image").map((r) => r.image)), bases: rows };
    },
  }),
};
