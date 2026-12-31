/* Docker Tools: .dockerignore generator, validator, pattern tester and optimizer. */
import { requireText, lines as textLines } from "../core/docker-common";
import { cleanPattern, isIgnored, parseIgnore } from "../core/dockerignore";
import { fail } from "../core/errors";
import { bo, limit, mk, se, ta, type DockerTool } from "../core/kit";
import { out } from "../core/spec";

const REFS = ["dockerfile-reference", "dockerfile-best-practices", "build-cache"];
// Docker matches patterns from the context root (unlike .gitignore): "**/" is needed to reach nested folders.
const COMMON = [
  ".git",
  ".gitignore",
  ".github",
  ".vscode",
  ".idea",
  "*.md",
  "!README.md",
  "Dockerfile*",
  "docker-compose*.yml",
  "docker-compose*.yaml",
  "compose*.yaml",
  ".dockerignore",
  "**/.env",
  "**/.env.*",
  "!**/.env.example",
  "**/*.log",
  "**/*.swp",
  "**/.DS_Store",
  "**/Thumbs.db",
];
export const IGNORE_PRESETS: Record<string, string[]> = {
  node: ["**/node_modules", "npm-debug.log*", "yarn-error.log", ".next", "dist", "build", "coverage", ".nyc_output", ".turbo", ".cache"],
  python: [
    "**/__pycache__",
    "**/*.py[cod]",
    ".venv",
    "venv",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    "*.egg-info",
    "dist",
    "build",
    ".coverage",
    "htmlcov",
  ],
  java: ["target", "build", ".gradle", "**/*.class", "**/*.iml", "out", ".mvn/wrapper/maven-wrapper.jar"],
  go: ["vendor", "bin", "*.test", "*.out", "coverage.txt"],
  rust: ["target", "**/*.rs.bk"],
  php: ["vendor", "**/node_modules", "storage/logs", "storage/framework/cache", ".phpunit.result.cache"],
  dotnet: ["bin", "obj", ".vs", "*.user", "TestResults"],
  ruby: [".bundle", "vendor/bundle", "log", "tmp", "coverage"],
  none: [],
};

export const dockerignoreTools: Record<string, DockerTool> = {
  "dockerignore-generator": mk({
    kh: "កម្មវិធីបង្កើត .dockerignore",
    ov: [
      "Generates a .dockerignore for your language: version control and editor files, local environment files, dependency folders and build output, so the build context is small and secrets do not enter the image.",
      "បង្កើត .dockerignore សម្រាប់ភាសារបស់អ្នក៖ ឯកសារគ្រប់គ្រងកំណែ និងកម្មវិធីកែសម្រួល ឯកសារបរិស្ថានក្នុងម៉ាស៊ីន ថត dependency និងលទ្ធផល build ដើម្បីឲ្យបរិបទ build តូច ហើយព័ត៌មានសម្ងាត់មិនចូលក្នុងរូបភាព។",
    ],
    use: [
      "Use it for every project that runs docker build, before the first COPY . .",
      "ប្រើសម្រាប់គ្រប់គម្រោងដែលដំណើរការ docker build មុន COPY . . ដំបូង។",
    ],
    lim: limit(
      "The list is a sensible default, not a scan of your project: check that nothing the Dockerfile COPYs is excluded (for example dist/ in a build that copies a prebuilt folder).",
      "បញ្ជាជាលំនាំដើមសមហេតុផល មិនមែនការស្កេនគម្រោងរបស់អ្នកទេ៖ ពិនិត្យថាគ្មានអ្វីដែល Dockerfile COPY ត្រូវបានដកចេញ (ឧទាហរណ៍ dist/ ក្នុង build ដែលចម្លងថតដែលបាន build ជាមុន)។",
      ["generated"],
    ),
    input: false,
    opts: [
      se(
        "language",
        Object.keys(IGNORE_PRESETS),
        "node",
        "Project type whose build output and dependency folders are added.",
        "ប្រភេទគម្រោងដែលលទ្ធផល build និងថត dependency ត្រូវបានបន្ថែម។",
      ),
      bo(
        "keepDockerfile",
        false,
        "Keep Dockerfile and compose files in the context (needed by some CI setups).",
        "រក្សា Dockerfile និងឯកសារ compose ក្នុងបរិបទ (ត្រូវការដោយការរៀបចំ CI មួយចំនួន)។",
      ),
      ta("extra", "Extra patterns, one per line.", "លំនាំបន្ថែម មួយក្នុងមួយបន្ទាត់។"),
    ],
    s: [{ language: "node" }, { language: "python", keepDockerfile: true, extra: "data/\n*.sqlite" }],
    rel: ["dockerignore-validator", "dockerignore-pattern-tester", "dockerfile-generator"],
    refs: REFS,
    run: (o) => {
      const keep = o.bool("keepDockerfile", false);
      const base = COMMON.filter((p) => !keep || !/^(?:Dockerfile|docker-compose|compose|\.dockerignore)/.test(p));
      const extra = (o.str("extra", "") ?? "")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      return out(
        `# .dockerignore: keeps the build context small and secrets out of the image\n${[...base, ...(IGNORE_PRESETS[o.str("language", "node") ?? "node"] ?? []), ...extra].join("\n")}\n`,
        ".dockerignore",
      );
    },
  }),
  "dockerignore-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ .dockerignore",
    ov: [
      "Checks every pattern of a .dockerignore: glob syntax, empty or self-cancelling exceptions, patterns with a trailing slash, absolute paths and ../ that do not behave as expected, duplicates, and patterns that would hide the Dockerfile.",
      "ពិនិត្យលំនាំនីមួយៗនៃ .dockerignore៖ វាក្យសម្ព័ន្ធ glob ការលើកលែងទទេ ឬលុបខ្លួនឯង លំនាំដែលមានសញ្ញា / នៅចុង ផ្លូវដាច់ខាត និង ../ ដែលមិនដើរតួតាមការរំពឹង ស្ទួន និងលំនាំដែលនឹងលាក់ Dockerfile។",
    ],
    use: [
      "Use it when files are mysteriously missing from the image or the context is larger than expected.",
      "ប្រើពេលឯកសារបាត់ដោយអាថ៌កំបាំងពីរូបភាព ឬបរិបទធំជាងការរំពឹង។",
    ],
    lim: limit(
      "Syntax is checked against the documented rules; matching against your real file tree is done by the Pattern Tester with the paths you paste.",
      "វាក្យសម្ព័ន្ធត្រូវបានពិនិត្យតាមច្បាប់ដែលបានកត់ត្រា។ ការផ្គូផ្គងនឹងមែកធាងឯកសារពិតរបស់អ្នកត្រូវបានធ្វើដោយ Pattern Tester ជាមួយផ្លូវដែលអ្នកបិទភ្ជាប់។",
      ["static"],
    ),
    s: [{ input: ".git\nnode_modules/\n*.log\n!important.log\n/abs\n" }, { input: "Dockerfile\n[abc\n!\n../up\n*.log\n*.log\n**/temp*" }],
    rel: ["dockerignore-pattern-tester", "dockerignore-optimizer", "dockerignore-generator"],
    refs: REFS,
    run: (_o, text) => {
      const rules = parseIgnore(requireText(text, ".dockerignore"));
      const issues: { line: number; severity: string; message: string }[] = [];
      const seen = new Map<string, number>();
      for (const r of rules) {
        if (r.error) issues.push({ line: r.line, severity: "error", message: `${r.raw}: ${r.error}` });
        const p = r.raw.replace(/^!/, "").trim();
        if (/^\.\.(?:\/|$)/.test(p))
          issues.push({
            line: r.line,
            severity: "warning",
            message: `${r.raw}: patterns are relative to the context root; ../ is resolved against the root and cannot leave it`,
          });
        if (p.startsWith("/"))
          issues.push({
            line: r.line,
            severity: "info",
            message: `${r.raw}: the leading / is removed; the pattern is relative to the context root`,
          });
        if (p.endsWith("/") && p.length > 1)
          issues.push({
            line: r.line,
            severity: "info",
            message: `${r.raw}: the trailing / is ignored; the pattern matches the file or directory of that name`,
          });
        if (!r.negated && /^(?:Dockerfile|\*\*\/Dockerfile|\*)$/.test(cleanPattern(p)) && r.re)
          issues.push({
            line: r.line,
            severity: "info",
            message: `${r.raw}: also excludes the Dockerfile from the context (Docker still reads it, but COPY cannot)`,
          });
        if (r.negated && rules[0] === r)
          issues.push({ line: r.line, severity: "warning", message: `${r.raw}: an exception before any exclusion has no effect` });
        const prev = seen.get(r.raw);
        if (prev !== undefined) issues.push({ line: r.line, severity: "info", message: `${r.raw}: duplicate of line ${prev}` });
        else seen.set(r.raw, r.line);
      }
      return { valid: !issues.some((i) => i.severity === "error"), patterns: rules.length, issues };
    },
  }),
  "dockerignore-pattern-tester": mk({
    kh: "កម្មវិធីសាកល្បងលំនាំ .dockerignore",
    ov: [
      "Tests which of your file paths a .dockerignore would exclude, and names the pattern that decided it, with Docker's rules: last match wins, ! re-includes, ** crosses directories, a matched directory hides its contents.",
      "សាកល្បងថាតើផ្លូវឯកសារណាមួយរបស់អ្នកនឹងត្រូវបានដកចេញដោយ .dockerignore ហើយប្រាប់ឈ្មោះលំនាំដែលសម្រេច តាមច្បាប់ Docker៖ ការផ្គូផ្គងចុងក្រោយឈ្នះ ! ដាក់បញ្ចូលវិញ ** ឆ្លងថត ថតដែលត្រូវនឹងលាក់មាតិការបស់វា។",
    ],
    use: ["Use it to check a rule before a build, or to explain why a file is missing.", "ប្រើដើម្បីពិនិត្យច្បាប់មុន build ឬពន្យល់ថាហេតុអ្វីឯកសារបាត់។"],
    lim: limit(
      "Paths you paste are tested; the tool cannot list your real project. Matching follows the documented Go-style globbing but is a re-implementation: confirm with docker build on a small context.",
      "ផ្លូវដែលអ្នកបិទភ្ជាប់ត្រូវបានសាកល្បង ឧបករណ៍មិនអាចរាយគម្រោងពិតរបស់អ្នកទេ។ ការផ្គូផ្គងអនុវត្តតាម glob បែប Go ដែលបានកត់ត្រា ប៉ុន្តែជាការអនុវត្តឡើងវិញ៖ សូមបញ្ជាក់ដោយ docker build លើបរិបទតូច។",
      ["static"],
    ),
    opts: [ta("paths", "File paths relative to the build context, one per line.", "ផ្លូវឯកសារធៀបនឹងបរិបទ build មួយក្នុងមួយបន្ទាត់។")],
    s: [
      { input: "node_modules\n*.log\n!keep.log\n**/secret*", paths: "node_modules/a/b.js\napp.log\nkeep.log\nsrc/secret.txt\nsrc/main.js" },
      { input: "*\n!src\n!package.json", paths: "src/a.js\npackage.json\nREADME.md\nsrc/deep/x.ts" },
    ],
    rel: ["dockerignore-validator", "dockerignore-optimizer", "dockerignore-generator"],
    refs: REFS,
    run: (o, text) => {
      const rules = parseIgnore(requireText(text, ".dockerignore"));
      const paths = textLines(o.str("paths", "", true, null, 1_000_000) ?? "");
      if (paths.length > 20_000) fail("tooManyItems", { max: 20_000 });
      const rows = paths.map((p) => {
        const r = isIgnored(rules, p);
        return {
          path: p,
          result: r.ignored ? "excluded" : "included",
          decidedBy: r.by ? `line ${r.by.line}: ${r.by.raw}` : "no pattern matches",
        };
      });
      return {
        included: rows.filter((r) => r.result === "included").length,
        excluded: rows.filter((r) => r.result === "excluded").length,
        results: rows,
      };
    },
  }),
  "dockerignore-optimizer": mk({
    kh: "កម្មវិធីបង្កើនប្រសិទ្ធភាព .dockerignore",
    ov: [
      "Cleans a .dockerignore without changing what it excludes: removes duplicates and patterns already covered by a parent directory pattern, drops trailing slashes and ./ prefixes, and keeps the order of every exception. Optionally appends the common entries that are missing.",
      "សម្អាត .dockerignore ដោយមិនផ្លាស់ប្តូរអ្វីដែលវាដកចេញ៖ លុបស្ទួន និងលំនាំដែលត្រូវបានគ្របដណ្តប់ដោយលំនាំថតមេ លុបសញ្ញា / នៅចុង និងបុព្វបទ ./ ហើយរក្សាលំដាប់នៃការលើកលែងទាំងអស់។ បន្ថែមធាតុទូទៅដែលបាត់ជាជម្រើស។",
    ],
    use: [
      "Use it to tidy a long ignore file or to add the standard entries you forgot.",
      "ប្រើដើម្បីរៀបចំឯកសារ ignore វែង ឬបន្ថែមធាតុស្តង់ដារដែលអ្នកភ្លេច។",
    ],
    lim: limit(
      "A pattern is only removed when a plain earlier directory pattern provably covers it and no exception sits between them; when in doubt it is kept. Test the result with the Pattern Tester.",
      "លំនាំត្រូវបានលុបតែពេលលំនាំថតធម្មតាមុនគ្របដណ្តប់វាយ៉ាងច្បាស់ ហើយគ្មានការលើកលែងនៅចន្លោះ។ ពេលសង្ស័យវាត្រូវបានរក្សា។ សាកល្បងលទ្ធផលដោយ Pattern Tester។",
      ["static"],
    ),
    opts: [
      bo(
        "addCommon",
        false,
        "Append the common entries (.git, .env, editor files, logs) that are missing.",
        "បន្ថែមធាតុទូទៅ (.git .env ឯកសារកម្មវិធីកែសម្រួល កំណត់ហេតុ) ដែលបាត់។",
      ),
    ],
    s: [
      { input: "node_modules/\n./node_modules\nnode_modules/.cache\n*.log\n*.log\n.git" },
      { input: "src\n!src/keep.js\nsrc/tmp\n*.md", addCommon: true },
    ],
    rel: ["dockerignore-validator", "dockerignore-pattern-tester", "dockerignore-generator"],
    refs: REFS,
    run: (o, text) => {
      const src = requireText(text, ".dockerignore").replace(/\r\n?/g, "\n").split("\n");
      const kept: string[] = [];
      const plain = new Set<string>();
      let sawNeg = false;
      let removed = 0;
      for (const raw of src) {
        const t = raw.trim();
        if (t === "") continue;
        if (t.startsWith("#")) {
          kept.push(t);
          continue;
        }
        const neg = t.startsWith("!");
        const cl = cleanPattern(neg ? t.slice(1).trim() : t);
        if (cl === "") {
          kept.push(t);
          continue;
        }
        const norm = `${neg ? "!" : ""}${cl}`;
        if (neg) sawNeg = true;
        const parentCovered = !neg && !sawNeg && [...plain].some((p) => !/[*?[\\]/.test(p) && cl.startsWith(`${p}/`));
        if (kept.includes(norm) || parentCovered) {
          removed += 1;
          continue;
        }
        if (!neg) plain.add(cl);
        kept.push(norm);
      }
      if (o.bool("addCommon", false))
        for (const p of COMMON)
          if (!kept.includes(p) && !kept.some((k) => cleanPattern(k) === cleanPattern(p.replace(/^!/, "")))) kept.push(p);
      return out(`${kept.join("\n")}\n`, ".dockerignore", { removed, patterns: kept.filter((k) => !k.startsWith("#")).length });
    },
  }),
};
