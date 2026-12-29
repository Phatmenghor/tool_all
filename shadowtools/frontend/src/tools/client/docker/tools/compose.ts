/* Docker Tools: Compose analysis and transformation tools (Compose Specification). Static only: nothing is started and no daemon is contacted. */
import { checkText } from "../core/docker-common";
import { REFS } from "./compose-p1";
import { pick } from "../core/c-kit";
import { isObj, isSecretName, str, unique, parseJson, type Json } from "../core/docker-common";
import {
  dependencyGraph,
  envEntries,
  findCycles,
  interpolations,
  parsePort,
  portRange,
  servicesOf,
  stringifyCompose,
} from "../core/compose";
import { fail } from "../core/errors";
import { bo, limit, mk, nu, se, ta, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { SAMPLE, SAMPLE2, LIM_STATIC, parse, SYN } from "./compose-p1";
import { composeToolsPart1 } from "./compose-p2";
export * from "./compose-p1";
export * from "./compose-p2";

export const composeTools: Record<string, DockerTool> = {
  ...composeToolsPart1,
  "docker-compose-dependency-visualizer": mk({
    kh: "កម្មវិធីបង្ហាញភាពអាស្រ័យ Docker Compose",
    ov: [
      "Draws the service dependencies of a Compose file as a Mermaid flowchart (paste it into any Mermaid renderer or a Markdown file) and as a plain-text tree, with the dependency condition on each edge.",
      "គូរភាពអាស្រ័យសេវានៃឯកសារ Compose ជា flowchart Mermaid (បិទភ្ជាប់ទៅ Mermaid renderer ណាមួយ ឬឯកសារ Markdown) និងជាមែកធាងអត្ថបទធម្មតា ជាមួយលក្ខខណ្ឌ dependency លើគែមនីមួយៗ។",
    ],
    use: ["Use it in documentation and reviews to show how a stack starts.", "ប្រើក្នុងឯកសារ និងការត្រួតពិនិត្យដើម្បីបង្ហាញពីរបៀបដែល stack ចាប់ផ្តើម។"],
    lim: limit(
      "The picture shows declared dependencies only (depends_on, links, volumes_from, network_mode); runtime connections such as an app calling an API by URL are not drawn.",
      "រូបភាពបង្ហាញតែភាពអាស្រ័យដែលបានប្រកាស (depends_on links volumes_from network_mode)។ ការតភ្ជាប់ពេលរត់ដូចជាកម្មវិធីហៅ API តាម URL មិនត្រូវបានគូរទេ។",
      ["static"],
    ),
    opts: [
      se(
        "direction",
        ["TD", "LR"],
        "TD",
        "Mermaid flow direction: top-down or left-to-right.",
        "ទិសដៅ flow របស់ Mermaid៖ ពីលើចុះក្រោម ឬពីឆ្វេងទៅស្តាំ។",
      ),
    ],
    s: [{ input: SAMPLE }, { input: SAMPLE, direction: "LR" }],
    rel: ["docker-compose-dependency-analyzer", "docker-compose-circular-dependency-detector", "docker-compose-network-generator"],
    refs: ["compose-file"],
    run: (o, text) => {
      const g = dependencyGraph(parse(text));
      const id = (n: string): string => n.replace(/[^A-Za-z0-9_]/g, "_");
      const mm = [
        `flowchart ${o.str("direction", "TD") ?? "TD"}`,
        ...g.nodes.map((n) => `  ${id(n)}["${n.replace(/"/g, "'")}"]`),
        ...g.edges.map((e) => `  ${id(e.from)} -->|${e.kind === "depends_on" ? e.condition.replace("service_", "") : e.kind}| ${id(e.to)}`),
      ];
      const tree: string[] = [];
      const walk = (n: string, prefix: string, seen: string[]): void => {
        const kids = g.edges.filter((e) => e.from === n);
        kids.forEach((e, i) => {
          const last = i === kids.length - 1;
          const cyc = seen.includes(e.to);
          tree.push(
            `${prefix}${last ? "`-- " : "|-- "}${e.to}${cyc ? " (cycle)" : ""} [${e.kind === "depends_on" ? e.condition : e.kind}]`,
          );
          if (!cyc && seen.length < 20) walk(e.to, `${prefix}${last ? "    " : "|   "}`, [...seen, e.to]);
        });
      };
      const dependents = new Set(g.edges.map((e) => e.to));
      for (const r of g.nodes.filter((n) => !dependents.has(n))) {
        tree.push(r);
        walk(r, "", [r]);
      }
      return out(`${mm.join("\n")}\n\n# text tree (service -> what it waits for)\n${tree.join("\n")}\n`, "compose-dependencies.mmd", {
        services: g.nodes.length,
        edges: g.edges.length,
      });
    },
  }),
  "docker-compose-environment-variable-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់អថេរបរិស្ថាន Docker Compose",
    ov: [
      "Checks the ${VARIABLE} references of a Compose file against the contents of your .env file: variables that are required (${VAR:?}) but missing or empty, referenced but not defined and without a default, defined but never used, and syntax errors such as an unclosed ${.",
      "ពិនិត្យការយោង ${VARIABLE} នៃឯកសារ Compose ធៀបនឹងមាតិកាឯកសារ .env របស់អ្នក៖ អថេរដែលតម្រូវ (${VAR:?}) ប៉ុន្តែបាត់ ឬទទេ ដែលបានយោងប៉ុន្តែមិនបានកំណត់ និងគ្មានតម្លៃលំនាំដើម ដែលបានកំណត់ប៉ុន្តែមិនដែលប្រើ និងកំហុសវាក្យសម្ព័ន្ធដូចជា ${ ដែលមិនបានបិទ។",
    ],
    use: [
      "Use it before docker compose up to catch missing configuration, or in CI with an .env.example.",
      "ប្រើមុន docker compose up ដើម្បីចាប់ការកំណត់រចនាសម្ព័ន្ធដែលបាត់ ឬក្នុង CI ជាមួយ .env.example។",
    ],
    lim: limit(
      "Only names and presence are reported, never values. Variables that Compose also reads from your shell environment are not visible here, so a variable may be reported missing that your shell would supply.",
      "មានតែឈ្មោះ និងវត្តមានប៉ុណ្ណោះត្រូវបានរាយការណ៍ មិនមែនតម្លៃទេ។ អថេរដែល Compose អានពីបរិស្ថាន shell របស់អ្នកក៏មើលមិនឃើញទីនេះដែរ ដូច្នេះអថេរអាចត្រូវបានរាយការណ៍ថាបាត់ ដែល shell របស់អ្នកនឹងផ្តល់។",
      ["static", "secrets"],
    ),
    sensitive: true,
    opts: [
      ta(
        "env",
        "The contents of the .env file (KEY=value lines). Values are never shown.",
        "មាតិកាឯកសារ .env (បន្ទាត់ KEY=value)។ តម្លៃមិនដែលត្រូវបានបង្ហាញទេ។",
      ),
    ],
    s: [
      {
        input:
          "services:\n  db:\n    image: postgres:${PG_TAG:-17}\n    environment:\n      POSTGRES_PASSWORD: ${DB_PASSWORD:?set DB_PASSWORD}\n      TZ: ${TZ}\n",
        env: "DB_PASSWORD=\nUNUSED=1\nTZ=UTC",
      },
      { input: SAMPLE, env: "" },
    ],
    rel: ["docker-compose-environment-variable-extractor", "docker-compose-environment-generator", "docker-compose-linter"],
    refs: ["compose-env", ...REFS],
    run: (o, text) => {
      const c = parse(text);
      const vars = interpolations(c);
      const defined = new Map<string, string>();
      for (const l of SYN(o, "env").split("\n")) {
        const t = l.trim();
        if (t === "" || t.startsWith("#")) continue;
        const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(t);
        if (m) defined.set(m[1], m[2].trim().replace(/^(["'])(.*)\1$/, "$2"));
      }
      const used = new Set(vars.map((v) => v.name));
      const rows = vars.map((v) => {
        const has = defined.has(v.name);
        const empty = has && defined.get(v.name) === "";
        const status = v.required
          ? !has
            ? "missing (required)"
            : empty && v.operator.startsWith(":")
              ? "empty (required)"
              : "ok"
          : v.operator === ""
            ? has
              ? "ok"
              : "undefined: becomes an empty string with a warning"
            : has
              ? "ok"
              : "ok (default used)";
        return {
          variable: v.name,
          form: v.operator === "" ? "${VAR}" : `\${VAR${v.operator}...}`,
          defaultValue: v.operator.includes("-") ? v.fallback : undefined,
          status,
          usedIn: v.where.slice(0, 3),
        };
      });
      const problems = rows.filter((r) => !r.status.startsWith("ok"));
      const raw = [...checkText(text).matchAll(/\$\{[^}\n]*$/gm)];
      return {
        valid: problems.length === 0 && raw.length === 0,
        referenced: vars.length,
        defined: defined.size,
        problems: problems.map((r) => `${r.variable}: ${r.status}`),
        unusedInEnv: [...defined.keys()].filter((k) => !used.has(k)),
        syntaxErrors: raw.length ? ["an unclosed ${ was found"] : [],
        variables: rows,
      };
    },
  }),
  "docker-compose-environment-variable-extractor": mk({
    kh: "កម្មវិធីស្រង់អថេរបរិស្ថាន Docker Compose",
    ov: [
      "Lists every ${VARIABLE} that a Compose file interpolates, with its default and where it is used, and every environment key set on each service (values masked), then writes a ready .env.example with the variable names and safe placeholders.",
      "រាយ ${VARIABLE} ទាំងអស់ដែលឯកសារ Compose បញ្ចូល ជាមួយតម្លៃលំនាំដើម និងកន្លែងប្រើ និងគ្រាប់ចុចបរិស្ថានទាំងអស់ដែលបានកំណត់លើសេវានីមួយៗ (តម្លៃត្រូវបានបិទបាំង) បន្ទាប់មកសរសេរ .env.example ដែលរួចរាល់ជាមួយឈ្មោះអថេរ និងកន្លែងដាក់ដែលសុវត្ថិភាព។",
    ],
    use: [
      "Use it to document the configuration of a stack and to create .env.example for the repository.",
      "ប្រើដើម្បីកត់ត្រាការកំណត់រចនាសម្ព័ន្ធនៃ stack និងបង្កើត .env.example សម្រាប់ repository។",
    ],
    lim: limit(
      "Variables read by the application inside the container but not named in the compose file cannot be found. Placeholder values are never real secrets: replace them.",
      "អថេរដែលកម្មវិធីអានក្នុង container ប៉ុន្តែមិនមានឈ្មោះក្នុងឯកសារ compose មិនអាចរកឃើញទេ។ តម្លៃកន្លែងដាក់មិនដែលជាព័ត៌មានសម្ងាត់ពិតទេ៖ សូមជំនួសវា។",
      ["static", "secrets"],
    ),
    sensitive: true,
    s: [
      { input: SAMPLE.replace("hunter2", "${DB_PASSWORD:?required}").replace("postgres:17", "postgres:${PG_TAG:-17}") },
      { input: SAMPLE2 },
    ],
    rel: [
      "docker-compose-environment-variable-validator",
      "dockerfile-environment-variable-extractor",
      "docker-compose-environment-generator",
    ],
    refs: ["compose-env", ...REFS],
    run: (_o, text) => {
      const c = parse(text);
      const vars = interpolations(c);
      const svcEnv = Object.entries(servicesOf(c))
        .map(([n, s]) => ({
          service: n,
          variables: envEntries(s).map((e) => ({
            name: e.key,
            value: e.value === undefined ? "(from the shell)" : isSecretName(e.key) ? "***" : e.value,
          })),
        }))
        .filter((x) => x.variables.length > 0);
      const example = [
        ...vars.map(
          (v) => `${v.name}=${v.operator.includes("-") && v.fallback !== "" ? v.fallback : isSecretName(v.name) ? "change-me" : ""}`,
        ),
        ...unique(svcEnv.flatMap((s) => s.variables.map((v) => v.name)).filter((n) => !vars.some((v) => v.name === n))).map(
          (n) => `# ${n}= (set directly in the compose file)`,
        ),
      ];
      return {
        interpolated: vars.map((v) => ({
          name: v.name,
          default: v.operator.includes("-") ? v.fallback : undefined,
          required: v.required,
          usedIn: v.where.slice(0, 3),
        })),
        serviceEnvironment: svcEnv,
        envExample: example.join("\n"),
      };
    },
  }),
  "docker-compose-port-conflict-detector": mk({
    kh: "កម្មវិធីរកការប៉ះទង្គិចច្រក Docker Compose",
    ov: [
      "Finds host-port conflicts between services of one Compose file (or between two files you will run together): the same host port, protocol and address published twice, overlapping ranges, and lists every published port with its bind address and whether it needs privileges (below 1024).",
      "រកការប៉ះទង្គិចច្រកម៉ាស៊ីនរវាងសេវានៃឯកសារ Compose មួយ (ឬរវាងឯកសារពីរដែលអ្នកនឹងដំណើរការជាមួយគ្នា)៖ ច្រកម៉ាស៊ីន ពិធីការ និងអាសយដ្ឋានដូចគ្នាត្រូវបានបោះពុម្ពពីរដង ជួរត្រួតគ្នា ហើយរាយច្រកដែលបានបោះពុម្ពទាំងអស់ជាមួយអាសយដ្ឋានចង និងថាតើវាត្រូវការសិទ្ធិ (ក្រោម 1024)។",
    ],
    use: ["Use it before starting several stacks on one machine.", "ប្រើមុនចាប់ផ្តើម stack ជាច្រើនលើម៉ាស៊ីនតែមួយ។"],
    lim: limit(
      "Only the compose files are compared: ports already used by other programs on your machine are not detected (use ss -ltnp or netstat). Ports given by variables cannot be resolved and are listed as unresolved.",
      "មានតែឯកសារ compose ប៉ុណ្ណោះត្រូវបានប្រៀបធៀប៖ ច្រកដែលកម្មវិធីផ្សេងប្រើរួចហើយលើម៉ាស៊ីនរបស់អ្នកមិនត្រូវបានរកឃើញទេ (ប្រើ ss -ltnp ឬ netstat)។ ច្រកដែលផ្តល់ដោយអថេរមិនអាចដោះស្រាយបានទេ ហើយត្រូវបានរាយជាមិនបានដោះស្រាយ។",
      ["static"],
    ),
    opts: [
      ta("other", "A second Compose file that will run on the same host (optional).", "ឯកសារ Compose ទីពីរដែលនឹងដំណើរការលើម៉ាស៊ីនតែមួយ (ជាជម្រើស)។"),
    ],
    s: [
      {
        input:
          "services:\n  a:\n    image: x\n    ports: ['8080:80', '127.0.0.1:5432:5432']\n  b:\n    image: y\n    ports: ['8080:81', '8000-8002:8000-8002']\n  c:\n    image: z\n    ports: ['8001:1']\n",
      },
      { input: SAMPLE, other: "services:\n  other:\n    image: x\n    ports: ['8080:80', '${P}:1']\n" },
    ],
    rel: ["docker-compose-port-mapping-generator", "docker-container-port-mapping-inspector", "docker-compose-linter"],
    refs: ["networking", ...REFS],
    run: (o, text) => {
      const files: [string, Json][] = [["first file", parse(text)]];
      const second = SYN(o, "other");
      if (second.trim() !== "") files.push(["second file", parse(second)]);
      const rows: {
        file: string;
        service: string;
        address: string;
        hostPort: number;
        protocol: string;
        containerPort: string;
        privileged: boolean;
      }[] = [];
      const unresolved: string[] = [];
      for (const [f, c] of files)
        for (const [n, s] of Object.entries(servicesOf(c)))
          for (const raw of Array.isArray(s.ports) ? s.ports : []) {
            const p = parsePort(raw);
            if (!p || p.published === "") continue;
            const r = portRange(p.published);
            if (r.length === 0) unresolved.push(`${f}: ${n}: ${p.raw}`);
            for (const hp of r)
              rows.push({
                file: f,
                service: n,
                address: p.hostIp || "all interfaces",
                hostPort: hp,
                protocol: p.protocol,
                containerPort: p.target,
                privileged: hp < 1024,
              });
          }
      const conflicts: Json[] = [];
      const by = new Map<string, typeof rows>();
      for (const r of rows) by.set(`${r.hostPort}/${r.protocol}`, [...(by.get(`${r.hostPort}/${r.protocol}`) ?? []), r]);
      for (const [k, v] of by) {
        const clash = v.filter((a, i) =>
          v.some((b, j) => j !== i && (a.address === b.address || a.address === "all interfaces" || b.address === "all interfaces")),
        );
        if (clash.length > 1) conflicts.push({ port: k, between: clash.map((x) => `${x.file}/${x.service}@${x.address}`) });
      }
      return {
        published: rows.length,
        conflicts: conflicts.length,
        conflictList: conflicts,
        unresolved,
        privilegedPorts: rows.filter((r) => r.privileged).map((r) => `${r.service}: ${r.hostPort}`),
        ports: rows.slice(0, 500),
      };
    },
  }),
  "docker-compose-circular-dependency-detector": mk({
    kh: "កម្មវិធីរកភាពអាស្រ័យរង្វង់ Docker Compose",
    ov: [
      "Detects circular dependencies between services through depends_on, links, volumes_from and network_mode: service, and prints each cycle as a path (a -> b -> c -> a) with a suggestion for where to break it.",
      "រកភាពអាស្រ័យរង្វង់រវាងសេវាតាម depends_on links volumes_from និង network_mode: service ហើយបោះពុម្ពវដ្តនីមួយៗជាផ្លូវ (a -> b -> c -> a) ជាមួយការណែនាំកន្លែងបំបែក។",
    ],
    use: [
      "Use it when docker compose up reports a dependency cycle or refuses to start.",
      "ប្រើពេល docker compose up រាយការណ៍វដ្ត dependency ឬបដិសេធមិនចាប់ផ្តើម។",
    ],
    lim: LIM_STATIC,
    s: [
      { input: "services:\n  a: {image: x, depends_on: [b]}\n  b: {image: y, depends_on: [c]}\n  c: {image: z, depends_on: [a]}\n" },
      { input: SAMPLE },
    ],
    rel: ["docker-compose-dependency-analyzer", "docker-compose-dependency-visualizer", "docker-compose-linter"],
    refs: ["compose-file"],
    run: (_o, text) => {
      const g = dependencyGraph(parse(text));
      const cycles = findCycles(g.nodes, g.edges);
      return {
        hasCycle: cycles.length > 0,
        cycles: cycles.map((c) => c.join(" -> ")),
        advice: cycles.length
          ? pick([
              "Break a cycle by removing the weakest dependency: usually the one that is only needed at runtime, not at startup (use a retry loop or a healthcheck instead of depends_on).",
              "ដើម្បីបំបែកវដ្ត សូមដកភាពអាស្រ័យដែលចាំបាច់តែពេលសេវាកំពុងដំណើរការ។ អាចប្រើការសាកល្បងភ្ជាប់ឡើងវិញ ឬការត្រួតពិនិត្យស្ថានភាពសេវា ជំនួស depends_on។",
            ])
          : pick(["no cycle found", "រកមិនឃើញវដ្តពឹងផ្អែកគ្នាទេ"]),
        services: g.nodes.length,
        edges: g.edges.length,
      };
    },
  }),
  "docker-compose-json-to-yaml": mk({
    kh: "កម្មវិធីបម្លែង Docker Compose JSON ទៅ YAML",
    ov: [
      "Converts a Compose file written as JSON (Compose accepts JSON, which is YAML) into readable block-style YAML in the conventional key order.",
      "បម្លែងឯកសារ Compose ដែលសរសេរជា JSON (Compose ទទួលយក JSON ដែលជា YAML) ទៅជា YAML បែប block ដែលអាចអានបានតាមលំដាប់គ្រាប់ចុចធម្មតា។",
    ],
    use: [
      "Use it to turn generated or API-produced compose JSON into a file people can review.",
      "ប្រើដើម្បីបម្លែង JSON compose ដែលបានបង្កើត ឬបង្កើតដោយ API ទៅជាឯកសារដែលមនុស្សអាចពិនិត្យ។",
    ],
    lim: limit(
      "Numbers, booleans and null keep their JSON types; quote ambiguous strings (such as ports like 80:80) in the JSON as strings so YAML does not read them as numbers in base 60.",
      "លេខ boolean និង null រក្សាប្រភេទ JSON របស់ពួកវា៖ ដាក់សញ្ញាសម្រង់ខ្សែអក្សរមិនច្បាស់លាស់ (ដូចជាច្រក 80:80) ក្នុង JSON ជាខ្សែអក្សរ ដើម្បីកុំឲ្យ YAML អានវាជាលេខគោល 60។",
      ["static"],
    ),
    opts: [bo("reorder", true, "Write keys in the conventional Compose order.", "សរសេរគ្រាប់ចុចតាមលំដាប់ Compose ធម្មតា។")],
    s: [
      { input: '{"services":{"web":{"image":"nginx","ports":["8080:80"],"environment":{"A":"1"}}}}' },
      {
        input:
          '{"name":"demo","services":{"db":{"image":"postgres:17","volumes":["data:/var/lib/postgresql/data"]}},"volumes":{"data":{}}}',
        reorder: false,
      },
    ],
    rel: ["docker-compose-yaml-to-json", "docker-compose-formatter", "docker-compose-linter"],
    refs: ["compose-file", "yaml-spec"],
    run: (o, text) => {
      const v = parseJson(text, "JSON");
      if (!isObj(v)) fail("composeNotMapping");
      return out(stringifyCompose(v, { order: o.bool("reorder", true) }), "compose.yaml");
    },
  }),
  "docker-compose-yaml-to-json": mk({
    kh: "កម្មវិធីបម្លែង Docker Compose YAML ទៅ JSON",
    ov: [
      "Converts a Compose YAML file to JSON with anchors and merge keys resolved, so you can see the data Compose actually reads or feed it to another tool.",
      "បម្លែងឯកសារ Compose YAML ទៅ JSON ជាមួយ anchor និង merge key ដែលបានដោះស្រាយ ដូច្នេះអ្នកអាចឃើញទិន្នន័យដែល Compose អានពិតប្រាកដ ឬបញ្ចូលវាទៅឧបករណ៍ផ្សេង។",
    ],
    use: [
      "Use it to inspect the result of anchors and merges or to script against compose data with jq.",
      "ប្រើដើម្បីពិនិត្យលទ្ធផលនៃ anchor និងការបញ្ចូលគ្នា ឬសរសេរស្គ្រីបលើទិន្នន័យ compose ដោយ jq។",
    ],
    lim: limit(
      "Comments are dropped (JSON has none). Variables such as ${PORT} are kept as text, not interpolated.",
      "មតិយោបល់ត្រូវបានលុប (JSON មិនមាន)។ អថេរដូចជា ${PORT} ត្រូវបានរក្សាជាអត្ថបទ មិនត្រូវបានបញ្ចូលទេ។",
      ["static"],
    ),
    opts: [nu("indent", 2, 0, 8, "Spaces per level (0 for one line).", "ចន្លោះក្នុងមួយកម្រិត (0 សម្រាប់មួយបន្ទាត់)។")],
    s: [{ input: SAMPLE }, { input: "x-c: &c {restart: always}\nservices:\n  a:\n    <<: *c\n    image: x\n", indent: 0 }],
    rel: ["docker-compose-json-to-yaml", "docker-compose-formatter", "docker-compose-linter"],
    refs: ["compose-file", "yaml-spec"],
    run: (o, text) => {
      const c = parse(text);
      const n = o.int("indent", 2, 0, 8);
      return out(JSON.stringify(c, null, n === 0 ? undefined : n), "compose.json");
    },
  }),
  "docker-compose-legacy-configuration-migrator": mk({
    kh: "កម្មវិធីផ្លាស់ប្តូរការកំណត់រចនាសម្ព័ន្ធ Compose ចាស់",
    ov: [
      "Migrates a legacy Compose file (v1 without a services key, v2 or v3 with a version) to the Compose Specification: wraps top-level services, removes version, turns links and volumes_from advice into depends_on, renames net to network_mode, and lists everything it could not convert.",
      "ផ្លាស់ប្តូរឯកសារ Compose បុរាណ (v1 គ្មានគ្រាប់ចុច services v2 ឬ v3 ជាមួយ version) ទៅ Compose Specification៖ រុំសេវាកម្រិតកំពូល លុប version បម្លែង links ទៅ depends_on ប្តូរ net ទៅ network_mode និងរាយអ្វីគ្រប់យ៉ាងដែលវាមិនអាចបម្លែងបាន។",
    ],
    use: [
      "Use it when upgrading old docker-compose.yml files for Docker Compose v2.",
      "ប្រើពេលធ្វើឲ្យឯកសារ docker-compose.yml ចាស់ប្រសើរសម្រាប់ Docker Compose v2។",
    ],
    lim: limit(
      "Swarm-only deploy options are kept but only apply to docker stack deploy; v1 volumes_from and extends need manual review. The result is not run through Docker Compose here.",
      "ជម្រើស deploy សម្រាប់ Swarm ត្រូវបានរក្សា ប៉ុន្តែអនុវត្តតែលើ docker stack deploy ប៉ុណ្ណោះ។ volumes_from និង extends របស់ v1 ត្រូវការការត្រួតពិនិត្យដោយដៃ។ លទ្ធផលមិនត្រូវបានដំណើរការតាម Docker Compose ទីនេះទេ។",
      ["static"],
    ),
    s: [
      { input: "web:\n  image: nginx\n  links:\n    - db\n  net: host\n  mem_limit: 256m\ndb:\n  image: postgres:17\n" },
      {
        input:
          "version: '3.8'\nservices:\n  app:\n    image: x\n    links: [db]\n    deploy:\n      replicas: 2\n  db:\n    image: y\nvolumes:\n  d: {}\n",
      },
    ],
    rel: ["docker-compose-optimizer", "docker-compose-linter", "docker-compose-to-docker-swarm-stack"],
    refs: ["compose-spec", "compose-file"],
    run: (_o, text) => {
      const c0 = parse(text);
      const notes: string[] = [];
      let c: Json = c0;
      if (!("services" in c0) && Object.values(c0).some((v) => isObj(v) && ("image" in v || "build" in v))) {
        c = { services: c0 };
        notes.push("v1 file: wrapped the top-level services under services:");
      }
      if ("version" in c) {
        notes.push(`removed version ${str(c.version)}`);
        delete c.version;
      }
      for (const [n, s] of Object.entries(servicesOf(c))) {
        if (isObj(s) && "net" in s) {
          s.network_mode = s.net;
          delete s.net;
          notes.push(`${n}: net renamed to network_mode`);
        }
        if (Array.isArray(s.links)) {
          const names = s.links.map((l) => str(l).split(":")[0]);
          const have = Array.isArray(s.depends_on) ? s.depends_on.map(String) : isObj(s.depends_on) ? Object.keys(s.depends_on) : [];
          if (!isObj(s.depends_on)) s.depends_on = unique([...have, ...names]);
          else for (const x of names) (s.depends_on as Json)[x] ??= { condition: "service_started" };
          delete s.links;
          notes.push(`${n}: links replaced by depends_on (services on one network reach each other by name)`);
        }
        for (const k of ["external_links", "volume_driver", "dockerfile", "expose_ports"])
          if (k in s) notes.push(`${n}: ${k} has no direct equivalent: review manually`);
        if (Array.isArray(s.volumes_from)) notes.push(`${n}: volumes_from is kept; prefer named volumes`);
        if ("extends" in s) notes.push(`${n}: extends is kept; check the file path`);
        if (isObj(s.deploy)) notes.push(`${n}: deploy options kept; most only apply to docker stack deploy`);
      }
      return out(stringifyCompose(c), "compose.yaml", { notes: notes.length, noteList: notes.join("; ") || "nothing to migrate" });
    },
  }),
};
