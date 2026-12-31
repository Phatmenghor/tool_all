/* Shared pieces of the gitignore tool modules (agent B). */
import { checkIgnore, parseIgnore, type Rule } from "./b-ignore";
import { keysOf, renderTemplates } from "./b-ignore-data";
import { allLines, bo, clean, inp, listOpt, mk, need, out, S, se, splitSections, ta, type GitTool } from "./b-kit";

export const IG = ["gitignore", "git-check-ignore"] as const;
export const EXTRA = ta("extra", "Extra patterns to append, one per line.", "លំនាំបន្ថែមដើម្បីបន្ថែម មួយក្នុងមួយបន្ទាត់។");
export const IN_IGNORE = inp("Paste the contents of a .gitignore file.", "បិទភ្ជាប់មាតិកាឯកសារ .gitignore។");
export const SEC = (n: string[]) => `Sections: ${n.map((x) => `=== ${x} ===`).join(" and ")}.`;

/** Rules plus the paths, from `=== PATTERNS ===` / `=== PATHS ===` sections. */
export function patternsAndPaths(text: string): { rules: Rule[]; paths: string[]; problems: number } {
  const s = splitSections(need(text), ["PATTERNS", "PATHS"]);
  const parsed = parseIgnore(clean(s.PATTERNS));
  const paths = allLines(s.PATHS || " x", "paths")
    .map((p) => p.trim())
    .filter(Boolean);
  return { rules: parsed.rules, paths, problems: parsed.problems.length };
}

export const verdictText = (rules: Rule[], p: string): string => {
  const v = checkIgnore(rules, p);
  if (v.via) return `ignored   (parent directory ${v.via}/ is ignored by line ${v.rule?.line}: ${v.rule?.raw.trim()})`;
  if (!v.rule) return "not ignored (no rule matches)";
  return `${v.ignored ? "ignored    " : "not ignored"} (line ${v.rule.line}: ${v.rule.raw.trim()})`;
};

/** Factory for the template generators: same options, different default templates. */
export function templateTool(
  keys: string[],
  kh: string,
  ovEn: string,
  ovKh: string,
  pickKind?: "language" | "framework" | "ide" | "os",
  extraRefs: string[] = [],
): GitTool {
  const choices = pickKind ? keysOf(pickKind) : [];
  return mk({
    kind: "gen",
    refs: ["gitignore", ...extraRefs],
    kh,
    ov: [ovEn, ovKh],
    limPlus: [
      "Templates are a sensible start, not a guarantee: review them against your project and check with git status.",
      "ពុម្ពគឺជាការចាប់ផ្តើមសមរម្យ មិនមែនការធានាទេ៖ ពិនិត្យវាជាមួយគម្រោងរបស់អ្នក និងពិនិត្យដោយ git status។",
    ],
    opts: [
      ...(pickKind ? [se("template", choices, choices[0], "Which template to generate.", "ពុម្ពណាដែលត្រូវបង្កើត។")] : []),
      bo("withOs", false, "Also add macOS, Windows and Linux junk files.", "បន្ថែមឯកសារសំរាម macOS, Windows និង Linux ផងដែរ។"),
      bo("withIde", false, "Also add IntelliJ and VS Code files.", "បន្ថែមឯកសារ IntelliJ និង VS Code ផងដែរ។"),
      EXTRA,
    ],
    s: [
      pickKind ? { template: choices[0] } : {},
      pickKind ? { template: choices[1] ?? choices[0], withOs: true, extra: "*.local" } : { withOs: true, withIde: true, extra: "*.local" },
    ],
    run: (o) => {
      const base = pickKind ? [S(o, "template", choices[0])] : keys;
      const all = [
        ...base,
        ...(o.bool("withIde") ? ["intellij", "vscode"] : []),
        ...(o.bool("withOs") ? ["macos", "windows", "linux"] : []),
      ];
      return out(renderTemplates(all, listOpt(o, "extra")), ".gitignore", { templates: all.length });
    },
  });
}

/** Splits `=== name ===` sections of any name (used by merge/compare tools). Text before the first header is named "input". */
export function namedSections(text: string): [string, string][] {
  const res: [string, string[]][] = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = /^={3,}\s*(.+?)\s*={3,}\s*$/.exec(raw);
    if (m) res.push([m[1], []]);
    else {
      if (!res.length) res.push(["input", []]);
      res[res.length - 1][1].push(raw);
    }
  }
  return res.map(([n, b]) => [n, b.join("\n")]);
}

/** Effective rules of a .gitignore text (comments and blanks skipped). */
export const rulesOf = (text: string): Rule[] => parseIgnore(clean(text)).rules;
