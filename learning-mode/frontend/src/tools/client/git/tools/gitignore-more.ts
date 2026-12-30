/* Git Tools module gitignore (agent B): comparison, merge, testers and template generators. Part 2 of 3. */
import { SAMPLE_IGNORE, SAMPLE_PATHS } from "../core/b-samples";
import { checkIgnore } from "../core/b-ignore";
import { IG, IN_IGNORE, SEC, namedSections, patternsAndPaths, rulesOf, templateTool } from "../core/b-ignore-kit";
import { renderTemplates } from "../core/b-ignore-data";
import { clean, G, inp, listOpt, mk, need, note, out, S, se, splitSections, table, tx, type GitTool } from "../core/b-kit";
import { gitignoreFiles } from "./gitignore-files";

const key = (r: { negate: boolean; body: string; dirOnly: boolean; anchored: boolean }): string =>
  `${r.negate ? "!" : ""}${r.anchored && !r.body.includes("/") ? "/" : ""}${r.body}${r.dirOnly ? "/" : ""}`;

export const gitignoreMore: Record<string, GitTool> = {
  "gitignore-comparison": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "ការប្រៀបធៀប Gitignore",
    ov: [
      "Compares two .gitignore files rule by rule: only in A, only in B and shared. Sections: === A === and === B ===.",
      "ប្រៀបធៀបឯកសារ .gitignore ពីរតាមច្បាប់នីមួយៗ៖ មានតែក្នុង A មានតែក្នុង B និងរួម។ ផ្នែក៖ === A === និង === B ===។",
    ],
    opts: [inp(SEC(["A", "B"]), "ផ្នែក៖ === A === និង === B ===។")],
    s: [
      { input: `=== A ===\n${SAMPLE_IGNORE}=== B ===\nbuild/\n*.log\ncoverage/\n.env\n` },
      { input: "=== A ===\n*.o\n=== B ===\n*.o\n*.a\n" },
    ],
    run: (_o, text) => {
      const s = splitSections(need(text), ["A", "B"]);
      const a = new Map(rulesOf(s.A).map((r) => [key(r), r.raw.trim()]));
      const b = new Map(rulesOf(s.B).map((r) => [key(r), r.raw.trim()]));
      const onlyA = [...a].filter(([k]) => !b.has(k)).map(([, v]) => v);
      const onlyB = [...b].filter(([k]) => !a.has(k)).map(([, v]) => v);
      const both = [...a].filter(([k]) => b.has(k)).map(([, v]) => v);
      const sec = (t: string, l: string[]) => [`${t} (${l.length})`, ...(l.length ? l.map((x) => `  ${x}`) : ["  -"])];
      return out([...sec("Only in A", onlyA), "", ...sec("Only in B", onlyB), "", ...sec("In both", both)].join("\n"), "compare.txt", {
        onlyA: onlyA.length,
        onlyB: onlyB.length,
        both: both.length,
      });
    },
  }),

  "gitignore-merger": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "កម្មវិធីបញ្ចូល Gitignore",
    ov: [
      "Merges several .gitignore files into one (each after a === name === line), keeping the first occurrence of every rule and a comment header per source.",
      "បញ្ចូលឯកសារ .gitignore ច្រើនជាមួយ (មួយៗបន្ទាប់ពីបន្ទាត់ === name ===) រក្សាលេចឡើងដំបូងនៃច្បាប់នីមួយៗ និងក្បាលមតិសម្រាប់ប្រភពនីមួយៗ។",
    ],
    limPlus: [
      "Order matters: a negation merged below a different file's pattern can change its meaning. Check the result with the pattern tester.",
      "លំដាប់សំខាន់៖ ការបដិសេធដែលបានបញ្ចូលក្រោមលំនាំរបស់ឯកសារផ្សេងអាចផ្លាស់ប្តូរអត្ថន័យរបស់វា។ ពិនិត្យលទ្ធផលដោយឧបករណ៍សាកល្បងលំនាំ។",
    ],
    opts: [inp("Several files, each after a line === name ===.", "ឯកសារច្រើន មួយៗបន្ទាប់ពីបន្ទាត់ === name ===។")],
    s: [{ input: "=== node ===\nnode_modules/\n.env\n=== extra ===\n.env\ncoverage/\n" }, { input: `=== base ===\n${SAMPLE_IGNORE}` }],
    run: (_o, text) => {
      const seen = new Set<string>();
      const blocks: string[] = [];
      let dropped = 0;
      for (const [name, body] of namedSections(need(text))) {
        const lines = clean(body)
          .split(/\r?\n/)
          .map((l) => l.trimEnd())
          .filter((l) => l.trim() && !l.startsWith("#"))
          .filter((l) => (seen.has(l) ? ((dropped += 1), false) : !!seen.add(l)));
        if (lines.length) blocks.push([`# ${name}`, ...lines].join("\n"));
      }
      return out(`${blocks.join("\n\n")}\n`, ".gitignore", { sources: blocks.length, dropped });
    },
  }),

  "gitignore-duplicate-remover": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "កម្មវិធីលុបស្ទួន Gitignore",
    ov: [
      "Removes repeated rules from a .gitignore, keeping the first, and lists exactly which lines were removed. Comments and blank lines are kept.",
      "លុបច្បាប់ដែលស្ទួនពី .gitignore រក្សាលេចឡើងដំបូង ហើយរាយបន្ទាត់ដែលត្រូវបានលុប។ មតិ និងបន្ទាត់ទទេត្រូវបានរក្សា។",
    ],
    opts: [IN_IGNORE],
    s: [{ input: "*.log\nbuild/\n*.log\n# x\nbuild/\n!keep.log\n" }, { input: SAMPLE_IGNORE }],
    run: (_o, text) => {
      const lines = clean(need(text)).replace(/\r\n?/g, "\n").split("\n");
      const seen = new Map<string, number>();
      const removed: string[] = [];
      const kept = lines.filter((l, i) => {
        const t = l.trimEnd();
        if (!t.trim() || t.startsWith("#")) return true;
        if (seen.has(t)) {
          removed.push(`line ${i + 1}: ${t} (first on line ${seen.get(t)})`);
          return false;
        }
        seen.set(t, i + 1);
        return true;
      });
      return out(
        [
          ...kept.join("\n").replace(/\n+$/, "").split("\n"),
          "",
          `# ${removed.length} duplicate(s) removed`,
          ...removed.map((r) => `#   ${r}`),
        ].join("\n"),
        ".gitignore",
        { removed: removed.length },
      );
    },
  }),

  "gitignore-negation-pattern-tester": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "កម្មវិធីសាកល្បងលំនាំបដិសេធ Gitignore",
    ov: [
      "Tests ! (negation) rules: which paths they re-include, and the classic trap that a file cannot be re-included when its parent directory is ignored.",
      "សាកល្បងច្បាប់ ! (បដិសេធ)៖ ផ្លូវណាដែលវាបញ្ចូលឡើងវិញ និងអន្ទាក់បុរាណថាឯកសារមិនអាចបញ្ចូលឡើងវិញបានទេពេលថតមេរបស់វាត្រូវបានមិនអើពើ។",
    ],
    opts: [inp(`${SEC(["PATTERNS", "PATHS"])}`, "ផ្នែក៖ === PATTERNS === និង === PATHS ===។")],
    s: [
      { input: "=== PATTERNS ===\nlogs/\n!logs/keep.log\n=== PATHS ===\nlogs/keep.log\nlogs/other.log\n" },
      { input: "=== PATTERNS ===\nlogs/*\n!logs/keep.log\n=== PATHS ===\nlogs/keep.log\nlogs/other.log\n" },
    ],
    run: (_o, text) => {
      const { rules, paths } = patternsAndPaths(text);
      const L: string[] = [];
      const neg = rules.filter((r) => r.negate);
      if (!neg.length) L.push("There is no ! rule in the patterns.");
      for (const p of paths) {
        const v = checkIgnore(rules, p);
        const notes = v.via
          ? `  <- cannot be re-included: parent directory "${v.via}/" is ignored (line ${v.rule?.line}). Ignore "${v.via}/*" instead of "${v.via}/".`
          : v.rule?.negate
            ? "  <- re-included by a ! rule"
            : "";
        L.push(
          `${p}: ${v.ignored ? "IGNORED" : "tracked/untracked-visible"}${v.rule ? ` (line ${v.rule.line}: ${v.rule.raw.trim()})` : ""}${notes}`,
        );
      }
      return out(L.join("\n"), "negation-test.txt", { negations: neg.length });
    },
  }),

  "gitignore-wildcard-pattern-tester": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "កម្មវិធីសាកល្បងលំនាំ Wildcard Gitignore",
    ov: [
      "Tests wildcard patterns (*, ?, [..], **) one by one against a list of paths and shows which paths each pattern matches on its own.",
      "សាកល្បងលំនាំ wildcard (*, ?, [..], **) ម្តងមួយៗលើបញ្ជីផ្លូវ ហើយបង្ហាញផ្លូវដែលលំនាំនីមួយៗផ្គូផ្គងដោយខ្លួនឯង។",
    ],
    opts: [inp(`${SEC(["PATTERNS", "PATHS"])}`, "ផ្នែក៖ === PATTERNS === និង === PATHS ===។")],
    s: [
      {
        input:
          "=== PATTERNS ===\n*.log\n**/node_modules\ndocs/*.md\nfile?.[ch]\n=== PATHS ===\na.log\nsrc/b.log\nnode_modules\nweb/node_modules/x\ndocs/a.md\ndocs/sub/a.md\nfile1.c\nfile12.c\n",
      },
      { input: "=== PATTERNS ===\na/**/b\n=== PATHS ===\na/b\na/x/b\na/x/y/b\nb\n" },
    ],
    run: (_o, text) => {
      const { rules, paths } = patternsAndPaths(text);
      const rows = rules.map((r) => {
        const hit = paths.filter((p) => checkIgnore([{ ...r, negate: false }], p).ignored);
        return [r.raw.trim(), String(hit.length), hit.slice(0, 8).join(", ") || "-"];
      });
      return out(table(["Pattern", "Matches", "Paths"], rows), "wildcards.txt", { patterns: rules.length });
    },
  }),

  "gitignore-file-matching-simulator": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "កម្មវិធីក្លែងធ្វើការផ្គូផ្គងឯកសារ Gitignore",
    ov: [
      "Simulates git status on a file list: which files stay visible, which are ignored and by which line, and which directories are skipped completely.",
      "ក្លែងធ្វើ git status លើបញ្ជីឯកសារ៖ ឯកសារណាដែលនៅមើលឃើញ ណាដែលត្រូវបានមិនអើពើ និងដោយបន្ទាត់ណា និងថតណាដែលត្រូវរំលងទាំងស្រុង។",
    ],
    opts: [
      inp(
        `${SEC(["PATTERNS", "PATHS"])} Paths are files, one per line.`,
        "ផ្នែក៖ === PATTERNS === និង === PATHS ===។ ផ្លូវជាឯកសារ មួយក្នុងមួយបន្ទាត់។",
      ),
    ],
    s: [
      { input: `=== PATTERNS ===\n${SAMPLE_IGNORE}=== PATHS ===\n${SAMPLE_PATHS}` },
      { input: "=== PATTERNS ===\n*.o\n/build\n=== PATHS ===\nmain.c\nmain.o\nbuild/a\nbuild/b/c\nsrc/x.o\n" },
    ],
    run: (_o, text) => {
      const { rules, paths } = patternsAndPaths(text);
      const visible: string[] = [];
      const ignored: string[] = [];
      const dirs = new Set<string>();
      for (const p of paths) {
        const v = checkIgnore(rules, p);
        if (v.ignored) {
          ignored.push(`${p}   <- line ${v.rule?.line}: ${v.rule?.raw.trim()}${v.via ? ` (directory ${v.via}/)` : ""}`);
          if (v.via) dirs.add(v.via);
        } else visible.push(p);
      }
      return out(
        [
          `Visible to git (${visible.length})`,
          ...visible.map((x) => `  ${x}`),
          "",
          `Ignored (${ignored.length})`,
          ...ignored.map((x) => `  ${x}`),
          ...(dirs.size ? ["", `Directories skipped entirely: ${[...dirs].join(", ")}`] : []),
        ].join("\n"),
        "simulation.txt",
        { visible: visible.length, ignored: ignored.length },
      );
    },
  }),

  "gitignore-global-configuration-generator": mk({
    kind: "gen",
    refs: ["gitignore", "git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ Gitignore សកល",
    ov: [
      "Creates a global ignore file for your own machine (OS and editor junk) and the config line that activates it. The XDG default needs no configuration.",
      "បង្កើតឯកសារមិនអើពើសកលសម្រាប់ម៉ាស៊ីនរបស់អ្នក (សំរាម OS និងកម្មវិធីកែ) និងបន្ទាត់ config ដែលធ្វើឱ្យវាដំណើរការ។ លំនាំដើម XDG មិនត្រូវការការកំណត់ទេ។",
    ],
    opts: [
      se("os", ["macos", "windows", "linux"], "macos", "Your operating system.", "ប្រព័ន្ធប្រតិបត្តិការរបស់អ្នក។"),
      tx(
        "editors",
        "vscode,intellij",
        "Comma separated editor templates (vscode, intellij, vim, emacs, sublime, eclipse ...).",
        "ពុម្ពកម្មវិធីកែបំបែកដោយក្បៀស។",
      ),
      se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។"),
    ],
    s: [{ os: "macos" }, { os: "windows", editors: "vscode", shell: "powershell" }],
    run: (o) => {
      const os = S(o, "os", "macos");
      const body = renderTemplates([os, ...listOpt(o, "editors")]);
      const path = os === "windows" ? "$HOME\\.gitignore_global" : "~/.gitignore_global";
      return out(
        [
          note(o, `1. Save as ${path} (this text), or use the XDG default ~/.config/git/ignore which git reads without any setting`),
          body.trimEnd(),
          "",
          note(o, "2. Tell git where it is"),
          G(o, "config", "--global", "core.excludesFile", path.replace("$HOME", "~").replace(/\\/g, "/")),
          "",
          note(o, "Check"),
        ].join("\n") +
          `\n${G(o, "config", "--global", "--get", "core.excludesFile")}\n${note(o, "Project rules belong in the repository .gitignore; this file is only for your own tools")}`,
        ".gitignore_global",
        {},
      );
    },
  }),

  "gitignore-language-template-generator": templateTool(
    [],
    "កម្មវិធីបង្កើតពុម្ព Gitignore តាមភាសា",
    "Generates a .gitignore for a programming language (node, python, java, kotlin, go, rust, ruby, php, csharp, swift, dart, c, scala, elixir).",
    "បង្កើត .gitignore សម្រាប់ភាសាសរសេរកម្មវិធី (node, python, java, kotlin, go, rust, ruby, php, csharp, swift, dart, c, scala, elixir)។",
    "language",
  ),
  "gitignore-framework-template-generator": templateTool(
    [],
    "កម្មវិធីបង្កើតពុម្ព Gitignore តាម Framework",
    "Generates a .gitignore for a framework (spring-boot, nextjs, react, angular, vue, svelte, django, rails, laravel, android, unity).",
    "បង្កើត .gitignore សម្រាប់ framework (spring-boot, nextjs, react, angular, vue, svelte, django, rails, laravel, android, unity)។",
    "framework",
  ),
  "gitignore-ide-template-generator": templateTool(
    [],
    "កម្មវិធីបង្កើតពុម្ព Gitignore តាម IDE",
    "Generates a .gitignore block for an editor or IDE (intellij, vscode, vim, emacs, sublime, eclipse, netbeans, xcode, visualstudio, androidstudio).",
    "បង្កើតប្លុក .gitignore សម្រាប់កម្មវិធីកែ ឬ IDE (intellij, vscode, vim, emacs, sublime, eclipse, netbeans, xcode, visualstudio, androidstudio)។",
    "ide",
  ),
  "gitignore-operating-system-template-generator": templateTool(
    [],
    "កម្មវិធីបង្កើតពុម្ព Gitignore តាមប្រព័ន្ធប្រតិបត្តិការ",
    "Generates the junk-file patterns of macOS, Windows or Linux.",
    "បង្កើតលំនាំឯកសារសំរាមរបស់ macOS, Windows ឬ Linux។",
    "os",
  ),
  "gitignore-java-generator": templateTool(
    ["java"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ Java",
    "Generates a .gitignore for Java projects (Maven target/, Gradle build/, class files, jars).",
    "បង្កើត .gitignore សម្រាប់គម្រោង Java (Maven target/, Gradle build/, class, jar)។",
  ),
  "gitignore-spring-boot-generator": templateTool(
    ["spring-boot", "java"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ Spring Boot",
    "Generates a .gitignore for Spring Boot: build output, local application properties and secrets, the wrapper exception.",
    "បង្កើត .gitignore សម្រាប់ Spring Boot៖ លទ្ធផល build ទ្រព្យសម្បត្តិកម្មវិធីមូលដ្ឋាន និងអាថ៌កំបាំង ការលើកលែង wrapper។",
  ),
  "gitignore-nextjs-generator": templateTool(
    ["nextjs"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ Next.js",
    "Generates a .gitignore for Next.js (.next, out, env files, Vercel).",
    "បង្កើត .gitignore សម្រាប់ Next.js (.next, out, ឯកសារ env, Vercel)។",
  ),
  "gitignore-react-generator": templateTool(
    ["react"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ React",
    "Generates a .gitignore for React apps (build, coverage, env files).",
    "បង្កើត .gitignore សម្រាប់កម្មវិធី React (build, coverage, ឯកសារ env)។",
  ),
  "gitignore-nodejs-generator": templateTool(
    ["node"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ Node.js",
    "Generates a .gitignore for Node.js (node_modules, logs, coverage, env files).",
    "បង្កើត .gitignore សម្រាប់ Node.js (node_modules, log, coverage, ឯកសារ env)។",
  ),
  "gitignore-python-generator": templateTool(
    ["python"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ Python",
    "Generates a .gitignore for Python (bytecode, virtualenvs, caches, build output).",
    "បង្កើត .gitignore សម្រាប់ Python (bytecode, virtualenv, cache, លទ្ធផល build)។",
  ),
  "gitignore-docker-generator": templateTool(
    ["docker"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ Docker",
    "Generates a .gitignore for Docker projects (env files, compose overrides, volumes). A .dockerignore is a separate file.",
    "បង្កើត .gitignore សម្រាប់គម្រោង Docker (ឯកសារ env, compose override, volume)។ .dockerignore ជាឯកសារដាច់ដោយឡែក។",
  ),
  "gitignore-intellij-idea-generator": templateTool(
    ["intellij"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ IntelliJ IDEA",
    "Generates a .gitignore for IntelliJ IDEA and other JetBrains IDEs, keeping shared code style and run configurations.",
    "បង្កើត .gitignore សម្រាប់ IntelliJ IDEA និង JetBrains IDE ដទៃ រក្សារចនាប័ទ្មកូដរួម និង run configuration។",
  ),
  "gitignore-vs-code-generator": templateTool(
    ["vscode"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ VS Code",
    "Generates a .gitignore for Visual Studio Code, keeping the shared settings, tasks and launch files.",
    "បង្កើត .gitignore សម្រាប់ Visual Studio Code រក្សាការកំណត់រួម tasks និង launch។",
  ),
  "gitignore-macos-generator": templateTool(
    ["macos"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ macOS",
    "Generates the macOS junk-file patterns (.DS_Store, resource forks, Spotlight, Trashes).",
    "បង្កើតលំនាំឯកសារសំរាម macOS (.DS_Store, resource fork, Spotlight, Trashes)។",
  ),
  "gitignore-windows-generator": templateTool(
    ["windows"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ Windows",
    "Generates the Windows junk-file patterns (Thumbs.db, Desktop.ini, recycle bin, shortcuts).",
    "បង្កើតលំនាំឯកសារសំរាម Windows (Thumbs.db, Desktop.ini, recycle bin, shortcut)។",
  ),
  "gitignore-linux-generator": templateTool(
    ["linux"],
    "កម្មវិធីបង្កើត Gitignore សម្រាប់ Linux",
    "Generates the Linux junk-file patterns (editor backups ~, .directory, .nfs, trash).",
    "បង្កើតលំនាំឯកសារសំរាម Linux (ឯកសារបម្រុង ~, .directory, .nfs, trash)។",
  ),

  ...gitignoreFiles,
};
