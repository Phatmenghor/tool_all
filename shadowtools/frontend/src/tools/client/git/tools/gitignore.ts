/* Git Tools module gitignore (agent B): generators, editor, parser, formatter, validator and pattern testers. Part 1 of 2. */
import { SAMPLE_IGNORE, SAMPLE_PATHS } from "../core/b-samples";
import { checkIgnore, explainRule, formatIgnore, lintIgnore, parseIgnore } from "../core/b-ignore";
import { EXTRA, IG, IN_IGNORE, SEC, patternsAndPaths, verdictText } from "../core/b-ignore-kit";
import { TEMPLATES, TEMPLATE_KEYS, renderTemplates } from "../core/b-ignore-data";
import { bo, clean, inp, json, listOpt, mk, need, out, S, se, table, ta, tx, withRelated, type GitTool } from "../core/b-kit";
import { gitignoreMore } from "./gitignore-more";

export const gitignoreTools: Record<string, GitTool> = withRelated({
  "gitignore-generator": mk({
    kind: "gen",
    refs: IG,
    kh: "កម្មវិធីបង្កើត Gitignore",
    ov: [
      "Combines templates (node, python, java, spring-boot, nextjs, intellij, vscode, macos ...) into one .gitignore with a header per template and no repeated lines.",
      "បញ្ចូលពុម្ព (node, python, java, spring-boot, nextjs, intellij, vscode, macos ...) ជា .gitignore មួយ ជាមួយក្បាលសម្រាប់ពុម្ពនីមួយៗ និងគ្មានបន្ទាត់ស្ទួន។",
    ],
    opts: [
      tx(
        "templates",
        "node,vscode,macos",
        `Comma separated template names. Available: ${TEMPLATE_KEYS.join(", ")}.`,
        `ឈ្មោះពុម្ពបំបែកដោយក្បៀស។ មាន៖ ${TEMPLATE_KEYS.join(", ")}។`,
      ),
      EXTRA,
    ],
    s: [{ templates: "node,vscode,macos" }, { templates: "java, spring-boot, intellij", extra: "*.local\n/data/" }],
    run: (o) => {
      const keys = listOpt(o, "templates").map((k) => k.toLowerCase());
      const bad = keys.filter((k) => !TEMPLATES[k]);
      if (bad.length)
        return out(`Unknown template: ${bad.slice(0, 5).join(", ")}\nAvailable: ${TEMPLATE_KEYS.join(", ")}`, ".gitignore", {
          unknown: bad.length,
        });
      return out(renderTemplates(keys, listOpt(o, "extra")), ".gitignore", { templates: keys.length });
    },
  }),

  "gitignore-editor": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "កម្មវិធីកែ Gitignore",
    ov: [
      "Edits a .gitignore: add patterns, remove patterns, then optionally dedupe and sort. Reports what changed.",
      "កែ .gitignore៖ បន្ថែមលំនាំ លុបលំនាំ បន្ទាប់មកលុបស្ទួន និងតម្រៀបតាមជម្រើស។ រាយការណ៍អ្វីដែលបានផ្លាស់ប្តូរ។",
    ],
    opts: [
      IN_IGNORE,
      ta("add", "Patterns to add (one per line).", "លំនាំដែលត្រូវបន្ថែម (មួយក្នុងមួយបន្ទាត់)។"),
      ta("remove", "Patterns to remove (exact lines).", "លំនាំដែលត្រូវលុប (បន្ទាត់ពិតប្រាកដ)។"),
      bo("dedupe", true, "Remove duplicate lines.", "លុបបន្ទាត់ស្ទួន។"),
      bo("sort", false, "Sort the patterns inside each block.", "តម្រៀបលំនាំក្នុងប្លុកនីមួយៗ។"),
    ],
    s: [
      { input: SAMPLE_IGNORE, add: "coverage/\n*.bak", remove: "dist/" },
      { input: SAMPLE_IGNORE, sort: true },
    ],
    run: (o, text) => {
      let t = clean(need(text)).replace(/\r\n?/g, "\n");
      const rm = new Set(listOpt(o, "remove"));
      const before = t.split("\n").length;
      t = t
        .split("\n")
        .filter((l) => !rm.has(l.trim()))
        .join("\n");
      const add = listOpt(o, "add");
      if (add.length) t = `${t.replace(/\n+$/, "")}\n\n${add.join("\n")}\n`;
      const res = formatIgnore(t, { dedupe: o.bool("dedupe", true), sort: o.bool("sort") });
      return out(res, ".gitignore", { added: add.length, removed: rm.size, linesBefore: before, linesAfter: res.split("\n").length - 1 });
    },
  }),

  "gitignore-parser": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "កម្មវិធីបកស្រាយ Gitignore",
    ov: [
      "Parses a .gitignore into rules: pattern, negation, directory only, anchored, with comment and blank counts. Table or JSON.",
      "បកស្រាយ .gitignore ជាច្បាប់៖ លំនាំ ការបដិសេធ ថតតែប៉ុណ្ណោះ anchored ជាមួយចំនួនមតិ និងបន្ទាត់ទទេ។ តារាង ឬ JSON។",
    ],
    opts: [IN_IGNORE, se("format", ["table", "json"], "table", "Output format.", "ទម្រង់លទ្ធផល។")],
    s: [{ input: SAMPLE_IGNORE }, { input: SAMPLE_IGNORE, format: "json" }],
    run: (o, text) => {
      const p = parseIgnore(clean(need(text)));
      const rows = p.rules.map((r) => ({
        line: r.line,
        pattern: r.raw.trim(),
        negated: r.negate,
        directoryOnly: r.dirOnly,
        anchored: r.anchored,
      }));
      if (S(o, "format", "table") === "json")
        return out(
          json({ rules: rows, comments: p.comments, blankLines: p.blank, problems: p.problems }),
          "gitignore.json",
          { rules: rows.length },
          "application/json",
        );
      return out(
        [
          table(
            ["Line", "Pattern", "Negated", "Dir only", "Anchored"],
            rows.map((r) => [r.line, r.pattern, r.negated ? "yes" : "", r.directoryOnly ? "yes" : "", r.anchored ? "yes" : ""]),
          ),
          "",
          `${rows.length} rules, ${p.comments} comments, ${p.blank} blank lines, ${p.problems.length} problems`,
        ].join("\n"),
        "gitignore.txt",
        { rules: rows.length },
      );
    },
  }),

  "gitignore-formatter": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "កម្មវិធីរៀបចំទម្រង់ Gitignore",
    ov: [
      "Cleans a .gitignore: LF endings, trailing spaces removed (escaped ones kept), single blank lines between blocks, optional dedupe and sort, final newline.",
      "សម្អាត .gitignore៖ ចុងបន្ទាត់ LF លុបដកឃ្លាចុង (រក្សាដែលបាន escape) បន្ទាត់ទទេតែមួយរវាងប្លុក លុបស្ទួន និងតម្រៀបតាមជម្រើស បន្ទាត់ថ្មីចុងក្រោយ។",
    ],
    opts: [
      IN_IGNORE,
      bo("dedupe", false, "Remove duplicate lines.", "លុបបន្ទាត់ស្ទួន។"),
      bo(
        "sort",
        false,
        "Sort inside blocks (negations stay after the pattern they follow only when sorted together: review the result).",
        "តម្រៀបក្នុងប្លុក (ត្រូវពិនិត្យលទ្ធផល ពីព្រោះលំដាប់សំខាន់)។",
      ),
    ],
    limPlus: [
      "Pattern order matters in .gitignore (the last match wins): sorting can change which files are ignored. Check with the pattern tester.",
      "លំដាប់លំនាំសំខាន់ក្នុង .gitignore (ការផ្គូផ្គងចុងក្រោយឈ្នះ)៖ ការតម្រៀបអាចផ្លាស់ប្តូរឯកសារដែលត្រូវមិនអើពើ។ ពិនិត្យដោយឧបករណ៍សាកល្បងលំនាំ។",
    ],
    s: [{ input: SAMPLE_IGNORE }, { input: `${SAMPLE_IGNORE}\n\n\nbuild/\n`, dedupe: true }],
    run: (o, text) => out(formatIgnore(clean(need(text)), { dedupe: o.bool("dedupe"), sort: o.bool("sort") }), ".gitignore", {}),
  }),

  "gitignore-validator": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Gitignore",
    ov: [
      "Checks a .gitignore for the usual mistakes: inline comments, Windows paths, unclosed brackets, duplicates, negations that cannot work because a parent directory is ignored.",
      "ពិនិត្យ .gitignore រកកំហុសធម្មតា៖ មតិក្នុងបន្ទាត់ ផ្លូវ Windows តង្កៀបមិនបិទ ស្ទួន ការបដិសេធដែលមិនអាចដំណើរការព្រោះថតមេត្រូវបានមិនអើពើ។",
    ],
    opts: [IN_IGNORE],
    s: [{ input: SAMPLE_IGNORE }, { input: "build/\n!build/keep.txt\n*.log # logs\nC:\\tmp\n[abc\n/a\n/a\n" }],
    run: (_o, text) => {
      const probs = lintIgnore(clean(need(text)));
      const errs = probs.filter((p) => p.level === "error").length;
      return out(
        [
          probs.length ? `${probs.length} finding(s), ${errs} error(s)` : "No problems found.",
          ...probs.map((p) => `  line ${p.line} [${p.level}] ${p.message}`),
        ].join("\n"),
        "gitignore-check.txt",
        { findings: probs.length, errors: errs },
      );
    },
  }),

  "gitignore-pattern-tester": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "កម្មវិធីសាកល្បងលំនាំ Gitignore",
    ov: [
      "Tests which paths a .gitignore ignores, using git's own rules (last match wins, parent directories). Says which line decided. Append / to a path to mark a directory.",
      "សាកល្បងថាផ្លូវណាត្រូវបានមិនអើពើដោយ .gitignore តាមច្បាប់ git (ការផ្គូផ្គងចុងក្រោយឈ្នះ ថតមេ)។ ប្រាប់ថាបន្ទាត់ណាបានសម្រេច។ បន្ថែម / ទៅផ្លូវដើម្បីសម្គាល់ថត។",
    ],
    limPlus: [
      "Compared with git check-ignore on the cases in the test suite; a global ignore file and .git/info/exclude are not read.",
      "បានប្រៀបធៀបជាមួយ git check-ignore លើករណីក្នុងសំណុំតេស្ត។ ឯកសារមិនអើពើសកល និង .git/info/exclude មិនត្រូវបានអានទេ។",
    ],
    opts: [
      inp(
        `${SEC(["PATTERNS", "PATHS"])} Patterns are .gitignore lines; paths one per line.`,
        "ផ្នែក៖ === PATTERNS === និង === PATHS ===។ លំនាំជាបន្ទាត់ .gitignore ផ្លូវមួយក្នុងមួយបន្ទាត់។",
      ),
    ],
    s: [
      { input: `=== PATTERNS ===\n${SAMPLE_IGNORE}=== PATHS ===\n${SAMPLE_PATHS}` },
      { input: "=== PATTERNS ===\n/*\n!/src/\n=== PATHS ===\nsrc/a.js\nlib/b.js\nREADME.md\n" },
    ],
    run: (_o, text) => {
      const { rules, paths } = patternsAndPaths(text);
      const rows = paths.map((p) => [p, verdictText(rules, p)]);
      const n = paths.filter((p) => checkIgnore(rules, p).ignored).length;
      return out([table(["Path", "Result"], rows), "", `${n} of ${paths.length} paths ignored`].join("\n"), "ignore-test.txt", {
        ignored: n,
        total: paths.length,
      });
    },
  }),

  "gitignore-pattern-explainer": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: IG,
    kh: "កម្មវិធីពន្យល់លំនាំ Gitignore",
    ov: [
      "Explains each line of a .gitignore in plain language: what it matches, at which depth, whether it is a negation, and the traps of that form.",
      "ពន្យល់បន្ទាត់នីមួយៗនៃ .gitignore ជាភាសាសាមញ្ញ៖ អ្វីដែលវាផ្គូផ្គង នៅជម្រៅណា តើជាការបដិសេធ និងអន្ទាក់នៃទម្រង់នោះ។",
    ],
    opts: [IN_IGNORE],
    s: [{ input: SAMPLE_IGNORE }, { input: "**/node_modules/\n/docs/**/*.pdf\n!src/*.keep\nfile?.[ch]\n" }],
    run: (_o, text) => {
      const { rules } = parseIgnore(clean(need(text)));
      return out(
        rules.length
          ? rules.map((r) => `${String(r.line).padStart(3)}  ${r.raw.trim()}\n     ${explainRule(r)}`).join("\n")
          : "No patterns found (only comments or blank lines).",
        "explanation.txt",
        { rules: rules.length },
      );
    },
  }),

  ...gitignoreMore,
});
