/* Pull request tools, part 2: analyzers for a pasted diff (files, size, breaking changes, risk), review comments, approval rules and merge strategy. */
import { bo, inp, invalid, lines, nu, out, se, tool, tx, type GitTool } from "../core/c-kit";
import { scanDiff, pathsFromText, type DiffScan } from "../core/c-diffscan";
import { maskText, scanText } from "../core/c-secrets";
import { SAMPLE_DIFF, SAMPLE_DIFF_SMALL, SAMPLE_PATHS } from "../core/c-samples";
import { reviewOwnersTools } from "./review-owners";
import { reviewExtraTools } from "./review-extra";

export type Category = "source" | "test" | "docs" | "config" | "ci" | "deps" | "lock" | "migration" | "asset" | "infra" | "other";
export function categorize(path: string): Category {
  const p = path.toLowerCase();
  if (/(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|cargo\.lock|gemfile\.lock|go\.sum|composer\.lock)$/.test(p))
    return "lock";
  if (/(^|\/)(package\.json|pom\.xml|build\.gradle(\.kts)?|requirements[^/]*\.txt|pyproject\.toml|cargo\.toml|go\.mod|gemfile)$/.test(p))
    return "deps";
  if (/(^|\/)\.github\/|(^|\/)\.gitlab-ci\.yml$|jenkinsfile$|(^|\/)\.circleci\//.test(p)) return "ci";
  if (/(^|\/)(migrations?|db\/migrate|flyway)\//.test(p) || /\bV\d+__.*\.sql$/i.test(path)) return "migration";
  if (/\.(?:test|spec)\.[a-z]+$|(^|\/)(__tests__|tests?|spec)\//.test(p)) return "test";
  if (/\.(?:md|mdx|rst|txt|adoc)$|(^|\/)docs?\//.test(p)) return "docs";
  if (/(^|\/)(dockerfile|docker-compose[^/]*\.ya?ml|terraform|helm|k8s|kubernetes)(\/|$|\.)|\.tf$/.test(p)) return "infra";
  if (/\.(?:png|jpe?g|gif|svg|ico|webp|woff2?|ttf|mp4|pdf)$/.test(p)) return "asset";
  if (/\.(?:ya?ml|json|toml|ini|env|conf|properties|xml)$|(^|\/)\.[a-z]+rc$/.test(p)) return "config";
  if (/\.(?:ts|tsx|js|jsx|mjs|java|kt|py|go|rs|rb|php|cs|c|cc|cpp|h|hpp|swift|scala|sql|sh|css|scss|html|vue|svelte)$/.test(p))
    return "source";
  return "other";
}
const SENSITIVE_AREA = /(^|\/)(auth|security|payment|billing|crypto|permission|acl|login|session|oauth|secrets?)[^/]*/i;
const text5 = (t: string) => {
  if (t.length > 5_000_000) invalid("the diff is larger than 5 MB");
  return lines(t, true, 100_000);
};
export const readDiff = (text: string): DiffScan => {
  const s = scanDiff(text5(text));
  if (s.files.length === 0) invalid("no file changes found: paste the output of git diff, git show or git format-patch");
  return s;
};
const total = (s: DiffScan) => ({ add: s.files.reduce((a, f) => a + f.added, 0), del: s.files.reduce((a, f) => a + f.removed, 0) });
const DIFF_IN = () =>
  inp("Paste a unified diff (git diff, git show, git format-patch).", "បិទភ្ជាប់ unified diff (git diff, git show, git format-patch)។");
const PRREL = ["pull-request-size-analyzer", "pull-request-risk-assessment-tool", "pull-request-breaking-change-detector"];

const diffAnalyzer = tool({
  kh: "កម្មវិធីវិភាគ diff របស់ Pull Request",
  kind: "analyze",
  subj: [
    "a pull request diff: files, additions and deletions, kinds of files and review hints",
    "diff របស់ pull request៖ ឯកសារ ការបន្ថែម និងការលុប ប្រភេទឯកសារ និងគន្លឹះត្រួតពិនិត្យ",
  ],
  extra: [
    "The diff may contain private code, so this tool is marked sensitive and is never kept in history.",
    "diff អាចមានកូដឯកជន ដូច្នេះឧបករណ៍នេះត្រូវបានសម្គាល់ថាមានភាពរសើប ហើយមិនត្រូវបានរក្សាទុកក្នុងប្រវត្តិទេ។",
  ],
  input: true,
  sensitive: true,
  options: [DIFF_IN()],
  samples: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_SMALL }],
  related: ["pull-request-changed-files-analyzer", ...PRREL.slice(0, 2)],
  refs: ["git-diff", "git-diff-format", "github-pull-requests"],
  run: (_o, text) => {
    const s = readDiff(text);
    const t = total(s);
    const cats = new Map<Category, number>();
    for (const f of s.files) cats.set(categorize(f.path), (cats.get(categorize(f.path)) ?? 0) + 1);
    const hints: string[] = [];
    if (!s.files.some((f) => categorize(f.path) === "test")) hints.push("no test files changed: ask what covers the change");
    if (s.files.some((f) => f.status === "deleted")) hints.push("files are deleted: check for remaining references");
    if (s.files.some((f) => f.modeChange)) hints.push("file mode changes present: check executable bits");
    if (s.files.some((f) => f.binary)) hints.push("binary files changed: they cannot be reviewed line by line");
    if (cats.has("migration")) hints.push("database migration included: review rollback and lock time");
    if (cats.has("ci")) hints.push("CI configuration changed: review permissions and secrets handling");
    if (cats.has("deps") || cats.has("lock")) hints.push("dependencies changed: review the new versions and licenses");
    const rows = s.files.map((f) => `${f.status.padEnd(8)} +${String(f.added).padStart(4)} -${String(f.removed).padStart(4)}  ${f.path}`);
    return out(
      [
        `${s.files.length} files changed, ${t.add} insertions(+), ${t.del} deletions(-)`,
        "",
        ...rows.slice(0, 500),
        rows.length > 500 ? `... and ${rows.length - 500} more files` : "",
        "",
        "By kind: " + [...cats].map(([k, n]) => `${k} ${n}`).join(", "),
        "",
        "Review hints",
        ...(hints.length ? hints.map((h) => `- ${h}`) : ["- nothing special detected"]),
      ]
        .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
        .join("\n"),
      "diff-analysis.txt",
      { files: s.files.length },
    );
  },
});

const changedFiles = tool({
  kh: "កម្មវិធីវិភាគឯកសារដែលបានផ្លាស់ប្តូរក្នុង Pull Request",
  kind: "analyze",
  subj: [
    "the changed files of a pull request (paths, git diff --name-only, --name-status, --stat or a diff), grouped by area and kind",
    "ឯកសារដែលបានផ្លាស់ប្តូរនៃ pull request (ផ្លូវ git diff --name-only, --name-status, --stat ឬ diff) ដាក់ជាក្រុមតាមតំបន់ និងប្រភេទ",
  ],
  input: true,
  sensitive: true,
  options: [
    inp(
      "Paste file paths, git diff --name-only/--name-status/--stat output or a diff.",
      "បិទភ្ជាប់ផ្លូវឯកសារ លទ្ធផល git diff --name-only/--name-status/--stat ឬ diff។",
    ),
    nu("depth", 1, 1, 5, "Directory depth used for grouping.", "ជម្រៅថតដែលប្រើសម្រាប់ដាក់ជាក្រុម។"),
  ],
  samples: [{ input: SAMPLE_PATHS }, { input: "M\tsrc/app/main.ts\nA\tsrc/app/feature.ts\nD\tsrc/app/old.ts\nM\tREADME.md", depth: 2 }],
  related: ["pull-request-diff-analyzer", "pull-request-size-analyzer", "codeowners-pattern-tester"],
  refs: ["git-diff", "github-pull-requests"],
  run: (o, text) => {
    const raw = text5(text);
    const d = scanDiff(raw);
    const paths = d.files.length ? d.files.map((f) => f.path) : pathsFromText(raw);
    if (paths.length === 0) invalid("no file paths found");
    const depth = o.int("depth", 1, 1, 5);
    const byDir = new Map<string, number>();
    const byCat = new Map<Category, string[]>();
    for (const p of paths) {
      const parts = p.split("/");
      const dir = parts.length > depth ? parts.slice(0, depth).join("/") : parts.length > 1 ? parts.slice(0, -1).join("/") : "(root)";
      byDir.set(dir, (byDir.get(dir) ?? 0) + 1);
      const c = categorize(p);
      byCat.set(c, [...(byCat.get(c) ?? []), p]);
    }
    const sorted = [...byDir].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return out(
      [
        `${paths.length} changed files`,
        "",
        "By directory",
        ...sorted.map(([k, n]) => `${String(n).padStart(5)}  ${k}`),
        "",
        "By kind",
        ...[...byCat].map(([k, v]) => `${k.padEnd(10)} ${v.length}  ${v.slice(0, 3).join(", ")}${v.length > 3 ? ", ..." : ""}`),
        "",
        sorted.length > 4
          ? "Touches many areas: consider splitting the change or asking several owners."
          : "Touches a small number of areas.",
      ].join("\n"),
      "changed-files.txt",
      { files: paths.length },
    );
  },
});

export function sizeOf(changed: number, files: number): "XS" | "S" | "M" | "L" | "XL" {
  if (changed <= 10 && files <= 2) return "XS";
  if (changed <= 100 && files <= 8) return "S";
  if (changed <= 400 && files <= 20) return "M";
  if (changed <= 1000 && files <= 40) return "L";
  return "XL";
}
const sizeTool = tool({
  kh: "កម្មវិធីវិភាគទំហំរបស់ Pull Request",
  kind: "analyze",
  subj: [
    "the size of a pull request (changed lines and files) and suggests a split when it is too large",
    "ទំហំនៃ pull request (បន្ទាត់ និងឯកសារដែលបានផ្លាស់ប្តូរ) ហើយណែនាំឱ្យបំបែកនៅពេលធំពេក",
  ],
  input: true,
  sensitive: true,
  options: [DIFF_IN(), bo("ignoreLocks", true, "Do not count lock files and images.", "កុំរាប់ឯកសារ lock និងរូបភាព។")],
  samples: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_SMALL, ignoreLocks: false }],
  related: ["pull-request-diff-analyzer", "pull-request-risk-assessment-tool", "git-code-review-workflow-generator"],
  refs: ["git-diff", "github-pull-requests"],
  run: (o, text) => {
    const s = readDiff(text);
    const ign = o.bool("ignoreLocks", true);
    const files = s.files.filter((f) => !ign || !["lock", "asset"].includes(categorize(f.path)));
    const changed = files.reduce((a, f) => a + f.added + f.removed, 0);
    const size = sizeOf(changed, files.length);
    const top = [...files].sort((a, b) => b.added + b.removed - (a.added + a.removed)).slice(0, 5);
    return out(
      [
        `Size: ${size}  (${changed} changed lines in ${files.length} files)`,
        "",
        "Scale: XS <=10 lines, S <=100, M <=400, L <=1000, XL above (also limited by file count).",
        "",
        "Largest files",
        ...top.map((f) => `- ${f.path}: ${f.added + f.removed}`),
        "",
        size === "L" || size === "XL"
          ? "Large changes get shallow reviews. Split by layer (schema, API, UI) or by feature flag, and merge in order."
          : "A size that reviewers can read carefully.",
      ].join("\n"),
      "size.txt",
      { size },
    );
  },
});

const BREAK_RULES: { id: string; re: RegExp; on: "removed" | "added"; why: string }[] = [
  {
    id: "exported-api-removed",
    re: /^\s*(?:export\s+(?:default\s+)?(?:async\s+)?(?:function|class|interface|type|const|enum)\b|public\s+(?:static\s+)?[\w<>[\]]+\s+\w+\s*\(|public\s+(?:class|interface|enum)\b|pub\s+fn\b|func\s+[A-Z]\w*\()/,
    on: "removed",
    why: "a public symbol was removed or changed; callers may break",
  },
  {
    id: "python-public-def",
    re: /^\s*(?:async\s+)?def\s+[a-z]\w*\(|^\s*class\s+[A-Z]\w*/,
    on: "removed",
    why: "a Python public function or class was removed or changed",
  },
  {
    id: "sql-drop",
    re: /\bDROP\s+(?:TABLE|COLUMN|INDEX|CONSTRAINT)\b|\bRENAME\s+(?:COLUMN|TO)\b|\bTRUNCATE\b/i,
    on: "added",
    why: "a destructive or renaming schema change",
  },
  {
    id: "sql-not-null",
    re: /\bADD\s+COLUMN\b.*\bNOT\s+NULL\b(?!.*\bDEFAULT\b)/i,
    on: "added",
    why: "a NOT NULL column without a default fails on existing rows",
  },
  {
    id: "env-var",
    re: /^\s*(?:-\s*)?[A-Z][A-Z0-9_]{3,}\s*[=:]/,
    on: "removed",
    why: "a configuration or environment variable was removed or renamed",
  },
  {
    id: "api-route",
    re: /["'`]\/(?:api\/)?v?\d*\/?[\w/{}:-]+["'`]|^\s*paths:|^\s{2}\/[\w/{}-]+:\s*$/,
    on: "removed",
    why: "an API route or OpenAPI path was removed or changed",
  },
  {
    id: "proto-field",
    re: /^\s*(?:optional\s+|repeated\s+)?[A-Za-z_.]+\s+\w+\s*=\s*\d+\s*;/,
    on: "removed",
    why: "a protobuf field was removed; reserve its number instead",
  },
  { id: "cli-flag", re: /--[a-z][a-z0-9-]{2,}/, on: "removed", why: "a command-line flag was removed or renamed" },
  { id: "breaking-marker", re: /BREAKING[ -]CHANGE|!:\s/, on: "added", why: "the change itself declares a breaking change" },
];
export interface BreakFinding {
  id: string;
  file: string;
  line: number;
  why: string;
  snippet: string;
}
export function detectBreaking(s: DiffScan): BreakFinding[] {
  const res: BreakFinding[] = [];
  const addedText = new Set(s.added.map((l) => `${l.file}\n${l.text.trim()}`));
  const clip = (t: string) => maskText(t.trim().slice(0, 90)).text;
  for (const r of BREAK_RULES) {
    const list = r.on === "removed" ? s.removed : s.added;
    for (const l of list) {
      if (!r.re.test(l.text)) continue;
      if (/\.(?:md|txt|lock)$/.test(l.file) || categorize(l.file) === "test") continue;
      if (r.on === "removed" && addedText.has(`${l.file}\n${l.text.trim()}`)) continue;
      res.push({ id: r.id, file: l.file, line: l.line, why: r.why, snippet: clip(l.text) });
      if (res.length >= 300) return res;
    }
  }
  for (const f of s.files)
    if (f.status === "deleted" && /(^|\/)(api|public|sdk|openapi)[^/]*/i.test(f.path))
      res.push({ id: "public-file-deleted", file: f.path, line: 0, why: "a file in a public or API path was deleted", snippet: "" });
  const major = s.removed.find((l) => /package\.json$/.test(l.file) && /"version":\s*"(\d+)\./.test(l.text));
  const nv = s.added.find((l) => /package\.json$/.test(l.file) && /"version":\s*"(\d+)\./.test(l.text));
  if (major && nv) {
    const a = /"version":\s*"(\d+)\./.exec(major.text)?.[1];
    const b = /"version":\s*"(\d+)\./.exec(nv.text)?.[1];
    if (a && b && Number(b) > Number(a))
      res.push({
        id: "major-bump",
        file: nv.file,
        line: nv.line,
        why: `package version bumps major ${a} to ${b}`,
        snippet: nv.text.trim(),
      });
  }
  return res;
}

const breaking = tool({
  kh: "កម្មវិធីរកការផ្លាស់ប្តូរបំបែកក្នុង Pull Request",
  kind: "analyze",
  subj: [
    "a pull request diff for likely breaking changes (removed public symbols, schema drops, removed routes and flags)",
    "diff របស់ pull request ដើម្បីរកការផ្លាស់ប្តូរបំបែកដែលអាចកើតមាន (និមិត្តសញ្ញាសាធារណៈដែលត្រូវបានលុប schema drop route និង flag ដែលត្រូវបានលុប)",
  ],
  extra: [
    "It is pattern based and cannot understand types or behavior: use it as a prompt for reviewers, not as proof that a change is safe.",
    "វាផ្អែកលើលំនាំ ហើយមិនអាចយល់ប្រភេទ ឬអាកប្បកិរិយាបានទេ៖ ប្រើវាជាការរំលឹកសម្រាប់អ្នកត្រួតពិនិត្យ មិនមែនជាភស្តុតាងថាសុវត្ថិភាពទេ។",
  ],
  input: true,
  sensitive: true,
  options: [DIFF_IN()],
  samples: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_SMALL }],
  related: ["pull-request-risk-assessment-tool", "pull-request-diff-analyzer", "conventional-commit-validator"],
  refs: ["conventional-commits", "semver", "git-diff"],
  run: (_o, text) => {
    const f = detectBreaking(readDiff(text));
    if (!f.length)
      return out(
        "No likely breaking changes found by these patterns.\nThis does not prove the change is compatible: behavior changes are invisible to a text scan.",
        "breaking.txt",
        { findings: 0 },
      );
    return out(
      [
        `${f.length} possible breaking change(s)`,
        "",
        ...f.map((x) => `[${x.id}] ${x.file}${x.line ? `:${x.line}` : ""}: ${x.why}${x.snippet ? `\n    ${x.snippet}` : ""}`),
        "",
        "If these are intended: mark the commit with ! or a BREAKING CHANGE footer and bump the major version (semver).",
      ].join("\n"),
      "breaking.txt",
      { findings: f.length },
    );
  },
});

export function riskOf(s: DiffScan): { score: number; level: string; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;
  const t = total(s);
  const size = sizeOf(t.add + t.del, s.files.length);
  const sz = { XS: 0, S: 5, M: 15, L: 30, XL: 45 }[size];
  score += sz;
  if (sz >= 15) reasons.push(`size ${size}`);
  const sensitive = s.files.filter((f) => SENSITIVE_AREA.test(f.path));
  if (sensitive.length) {
    score += 20;
    reasons.push(
      `touches security-sensitive paths (${sensitive
        .slice(0, 3)
        .map((f) => f.path)
        .join(", ")})`,
    );
  }
  const cats = new Set(s.files.map((f) => categorize(f.path)));
  if (cats.has("migration")) {
    score += 15;
    reasons.push("database migration");
  }
  if (cats.has("ci") || cats.has("infra")) {
    score += 10;
    reasons.push("CI or infrastructure files");
  }
  if (cats.has("deps")) {
    score += 5;
    reasons.push("dependency changes");
  }
  const code = s.files.filter((f) => categorize(f.path) === "source").length;
  if (code > 0 && !cats.has("test")) {
    score += 15;
    reasons.push("source changed without any test change");
  }
  const br = detectBreaking(s).length;
  if (br) {
    score += Math.min(25, 8 + br * 3);
    reasons.push(`${br} possible breaking change(s)`);
  }
  const sec = s.added.reduce((n, l) => n + scanText(l.text, l.file).length, 0);
  if (sec) {
    score += 30;
    reasons.push(`${sec} possible secret(s) in added lines`);
  }
  if (s.files.some((f) => f.status === "deleted")) {
    score += 5;
    reasons.push("files deleted");
  }
  score = Math.min(100, score);
  return { score, level: score >= 60 ? "high" : score >= 30 ? "medium" : "low", reasons };
}
const risk = tool({
  kh: "ឧបករណ៍វាយតម្លៃហានិភ័យរបស់ Pull Request",
  kind: "analyze",
  subj: [
    "the risk of a pull request from its diff (size, sensitive paths, migrations, missing tests, breaking changes, secrets)",
    "ហានិភ័យរបស់ pull request ពី diff របស់វា (ទំហំ ផ្លូវរសើប migration ខ្វះ test ការផ្លាស់ប្តូរបំបែក អាថ៌កំបាំង)",
  ],
  extra: [
    "The score is a transparent sum of simple signals, not a prediction of defects.",
    "ពិន្ទុជាផលបូកដែលមើលឃើញច្បាស់នៃសញ្ញាសាមញ្ញ មិនមែនការទស្សន៍ទាយកំហុសទេ។",
  ],
  input: true,
  sensitive: true,
  options: [DIFF_IN()],
  samples: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_SMALL }],
  related: ["pull-request-breaking-change-detector", "pull-request-size-analyzer", "git-diff-secret-detector"],
  refs: ["github-pull-requests", "git-diff"],
  run: (_o, text) => {
    const r = riskOf(readDiff(text));
    return out(
      [
        `Risk: ${r.level.toUpperCase()} (score ${r.score}/100)`,
        "",
        ...(r.reasons.length ? r.reasons.map((x) => `- ${x}`) : ["- no risk signals found"]),
        "",
        r.level === "high"
          ? "Suggested: two reviewers, a staged rollout, and a rollback plan in the description."
          : r.level === "medium"
            ? "Suggested: one careful reviewer and a test plan in the description."
            : "Suggested: normal review.",
      ].join("\n"),
      "risk.txt",
      { score: r.score },
    );
  },
});

const KINDS = ["blocking", "suggestion", "question", "nit", "praise"] as const;
const comment = tool({
  kh: "កម្មវិធីបង្កើតមតិយោបល់ត្រួតពិនិត្យ Pull Request",
  kind: "gen",
  subj: [
    "a clear, kind review comment with a label, the reason and an optional code suggestion",
    "មតិយោបល់ត្រួតពិនិត្យដែលច្បាស់ និងសុភាព ជាមួយស្លាក ហេតុផល និងសំណើកូដស្រេចចិត្ត",
  ],
  options: [
    se("kind", KINDS, "suggestion", "Comment label.", "ស្លាកមតិយោបល់។"),
    tx("observation", "This loop re-reads the file on every iteration.", "What you noticed.", "អ្វីដែលអ្នកកត់សម្គាល់។"),
    tx("why", "It makes the import slow for large inputs.", "Why it matters.", "ហេតុអ្វីវាសំខាន់។"),
    tx(
      "code",
      "",
      "Replacement code for a GitHub suggestion block (single line or lines separated by \\n).",
      "កូដជំនួសសម្រាប់ប្លុកសំណើ GitHub (បន្ទាត់មួយ ឬបំបែកដោយ \\n)។",
    ),
  ],
  samples: [
    {},
    {
      kind: "blocking",
      observation: "The query concatenates user input.",
      why: "That is an SQL injection risk.",
      code: 'db.query("select * from t where id = $1", [id]);',
    },
  ],
  related: ["pull-request-review-checklist-generator", "git-code-review-workflow-generator", "pull-request-checklist-generator"],
  refs: ["github-pull-requests", "gitlab-merge-requests"],
  run: (o) => {
    const k = o.choice("kind", KINDS, "suggestion");
    const obs = (o.str("observation", "") ?? "").trim();
    if (!obs) invalid("describe what you noticed");
    const why = (o.str("why", "") ?? "").trim();
    const code = (o.str("code", "") ?? "").replace(/\\n/g, "\n");
    if (code.includes("```")) invalid("the code must not contain a code fence");
    const label = { blocking: "blocking:", suggestion: "suggestion:", question: "question:", nit: "nit (optional):", praise: "praise:" }[k];
    const p = [`**${label}** ${obs}`];
    if (why) p.push("", why);
    if (code && k !== "praise") p.push("", "```suggestion", code, "```");
    if (k === "blocking") p.push("", "Happy to talk it through if the constraints are different from what I assumed.");
    return out(p.join("\n"), "review-comment.md", {}, "text/markdown");
  },
});

export const reviewMoreTools: Record<string, GitTool> = {
  "pull-request-diff-analyzer": diffAnalyzer,
  "pull-request-changed-files-analyzer": changedFiles,
  "pull-request-size-analyzer": sizeTool,
  "pull-request-breaking-change-detector": breaking,
  "pull-request-risk-assessment-tool": risk,
  "pull-request-review-comment-generator": comment,
  ...reviewOwnersTools,
  ...reviewExtraTools,
};
