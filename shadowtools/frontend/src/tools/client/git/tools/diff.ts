/* Git Tools module diff (agent B): diff viewers, parsers, analyzers and counters. All of them work on pasted `git diff` text. */
import { pathOf, renderDiff, type DFile } from "../core/b-diff";
import {
  bar,
  escapeHtml,
  extOf,
  fileLabel,
  highlightCode,
  languageOf,
  numbered,
  readDiff,
  sideBySide,
  STATUS_LETTER,
  summaryLine,
  totalsLine,
  totalsOf,
} from "../core/b-diff-view";
import { wordDiff } from "../core/b-diffalg";
import { SAMPLE_DIFF, SAMPLE_DIFF_RENAME } from "../core/b-samples";
import { bo, inp, json, kv, mk, nu, out, pad, se, table, tx, withRelated, type GitTool, S } from "../core/b-kit";
import { diffToolsMore } from "./diff-more";
import { patchTools } from "./diff-patch";

const IN = inp("Paste the output of git diff, git show or git diff --cached.", "បិទភ្ជាប់លទ្ធផលនៃ git diff, git show ឬ git diff --cached។");
const DIFF_REFS = ["git-diff", "git-diff-format"] as const;
const LIM_DIFF = {
  limPlus: [
    "The diff is read as text and never applied; binary content is only reported. Input is capped at 5 MB.",
    "diff ត្រូវបានអានជាអត្ថបទ ហើយមិនត្រូវបានអនុវត្តទេ ខ្លឹមសារ binary ត្រូវបានរាយការណ៍ប៉ុណ្ណោះ។ ការបញ្ចូលកំណត់ត្រឹម 5 MB។",
  ] as const,
};
const base = { kind: "parse" as const, sensitive: true, input: true, refs: DIFF_REFS };

const diffFlags = [
  se(
    "only",
    ["all", "added", "modified", "deleted", "renamed"],
    "all",
    "Show only files with this status.",
    "បង្ហាញតែឯកសារដែលមានស្ថានភាពនេះ។",
  ),
];

export const diffTools: Record<string, GitTool> = withRelated({
  "git-diff-viewer": mk({
    ...base,
    ...LIM_DIFF,
    kh: "កម្មវិធីមើល Git Diff",
    ov: [
      "Shows a pasted diff file by file with old and new line numbers in two gutters and a summary line per file.",
      "បង្ហាញ diff ដែលបានបិទភ្ជាប់ម្តងមួយឯកសារ ជាមួយលេខបន្ទាត់ចាស់ និងថ្មី និងបន្ទាត់សង្ខេបសម្រាប់ឯកសារនីមួយៗ។",
    ],
    opts: [
      IN,
      ...diffFlags,
      bo(
        "showHeaders",
        false,
        "Also print the raw header lines (index, mode, rename).",
        "បោះពុម្ពបន្ទាត់ header ដើមផងដែរ (index, mode, rename)។",
      ),
    ],
    s: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_RENAME, only: "renamed", showHeaders: true }],
    run: (o, text) => {
      const p = readDiff(text);
      const only = S(o, "only", "all");
      const files = p.files.filter((f) => only === "all" || f.status === only);
      const lines: string[] = [totalsLine(totalsOf(files)), ""];
      for (const f of files) {
        lines.push(`=== ${summaryLine(f)}`);
        if (o.bool("showHeaders")) lines.push(...f.header.map((h) => `    ${h}`));
        if (f.binary) lines.push("    Binary file: content is not shown.");
        for (const h of f.hunks) lines.push(...numbered(h));
        lines.push("");
      }
      return out(lines.join("\n"), "diff-view.txt", { files: files.length });
    },
  }),

  "git-diff-parser": mk({
    ...base,
    ...LIM_DIFF,
    kh: "កម្មវិធីញែក Git Diff",
    ov: [
      "Parses a diff into JSON: files, status, modes, rename data, hunks with ranges and line counts.",
      "ញែក diff ទៅជា JSON៖ ឯកសារ ស្ថានភាព mode ទិន្នន័យ rename និង hunk ជាមួយជួរ និងចំនួនបន្ទាត់។",
    ],
    opts: [
      IN,
      bo("lines", false, "Include every changed line in the JSON (large output).", "ដាក់បន្ទាត់ដែលបានផ្លាស់ប្តូរទាំងអស់ក្នុង JSON (លទ្ធផលធំ)។"),
    ],
    s: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_RENAME, lines: true }],
    run: (o, text) => {
      const p = readDiff(text);
      const withLines = o.bool("lines");
      const data = {
        files: p.files.map((f) => ({
          path: pathOf(f),
          oldPath: f.oldPath,
          newPath: f.newPath,
          status: f.status,
          oldMode: f.oldMode,
          newMode: f.newMode,
          similarity: f.similarity,
          index: f.indexFrom ? `${f.indexFrom}..${f.indexTo}` : undefined,
          binary: f.binary,
          added: f.added,
          deleted: f.deleted,
          hunks: f.hunks.map((h) => ({
            oldStart: h.oldStart,
            oldLines: h.oldLines,
            newStart: h.newStart,
            newLines: h.newLines,
            section: h.section || undefined,
            lines: withLines ? h.lines.map((l) => `${l.op}${l.text}`) : undefined,
          })),
        })),
        problems: p.errors,
        totals: totalsOf(p.files),
      };
      return out(json(data), "diff.json", { files: p.files.length }, "application/json");
    },
  }),

  "git-diff-formatter": mk({
    ...base,
    ...LIM_DIFF,
    kh: "កម្មវិធីតម្រឹម Git Diff",
    ov: [
      "Normalises a diff: recomputes hunk header counts, optionally sorts files and drops index lines, and ends it with one newline.",
      "ធ្វើឲ្យ diff មានលំនាំតែមួយ៖ គណនាចំនួនក្នុង header របស់ hunk ឡើងវិញ ជម្រើសតម្រៀបឯកសារ និងលុបបន្ទាត់ index ហើយបញ្ចប់ដោយបន្ទាត់ថ្មីមួយ។",
    ],
    opts: [
      IN,
      bo("sort", false, "Sort the files by path.", "តម្រៀបឯកសារតាមផ្លូវ។"),
      bo("dropIndex", false, "Remove the index <hash>..<hash> lines.", "លុបបន្ទាត់ index <hash>..<hash>។"),
      bo("normalizeEol", true, "Convert CRLF line endings of the patch text itself to LF.", "បំប្លែងចុងបន្ទាត់ CRLF នៃអត្ថបទ patch ទៅ LF។"),
    ],
    s: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_RENAME, sort: true, dropIndex: true }],
    run: (o, text) => {
      const p = readDiff(text);
      let files = [...p.files];
      if (o.bool("sort")) files.sort((a, b) => (pathOf(a) < pathOf(b) ? -1 : 1));
      if (o.bool("dropIndex")) files = files.map((f) => ({ ...f, header: f.header.filter((h) => !h.startsWith("index ")) }));
      return out(renderDiff(files, true, true), "formatted.diff", { files: files.length }, "text/x-diff");
    },
  }),

  "git-diff-analyzer": mk({
    ...base,
    ...LIM_DIFF,
    kh: "កម្មវិធីវិភាគ Git Diff",
    ov: [
      "Analyses a diff: change size, languages, risky files (lock files, secrets, binaries, migrations), whitespace-only files and test coverage hints.",
      "វិភាគ diff៖ ទំហំការផ្លាស់ប្តូរ ភាសា ឯកសារដែលមានហានិភ័យ (lock file, secret, binary, migration) ឯកសារដែលផ្លាស់ប្តូរតែដកឃ្លា និងតម្រុយការធ្វើតេស្ត។",
    ],
    opts: [
      IN,
      nu(
        "largeHunk",
        80,
        10,
        5000,
        "A hunk with more changed lines than this is reported as large.",
        "hunk ដែលមានបន្ទាត់ផ្លាស់ប្តូរច្រើនជាងនេះ ត្រូវបានរាយការណ៍ថាធំ។",
      ),
    ],
    s: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_RENAME, largeHunk: 10 }],
    run: (o, text) => {
      const { files } = readDiff(text);
      const t = totalsOf(files);
      const risk: string[] = [];
      const langs = new Map<string, number>();
      for (const f of files) {
        const p = pathOf(f);
        langs.set(languageOf(p), (langs.get(languageOf(p)) ?? 0) + f.added + f.deleted);
        if (/(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|go\.sum|Gemfile\.lock|composer\.lock)$/.test(p))
          risk.push(`${p}: lock file changed (dependency update)`);
        if (/(^|\/)(\.env[^/]*|id_rsa|id_ed25519|.*\.pem|.*\.p12|.*\.pfx|credentials[^/]*)$/i.test(p))
          risk.push(`${p}: may contain secrets, do not commit`);
        if (/(^|\/)(migrations?|db\/migrate)\//i.test(p)) risk.push(`${p}: database migration, check ordering and rollback`);
        if (/(^|\/)(Dockerfile|docker-compose[^/]*\.ya?ml|\.github\/workflows\/.*|\.gitlab-ci\.ya?ml|Jenkinsfile)$/.test(p))
          risk.push(`${p}: build or deploy configuration`);
        if (f.binary) risk.push(`${p}: binary file (size not visible in the diff)`);
        if (f.status === "deleted") risk.push(`${p}: file deleted`);
        for (const h of f.hunks) {
          const n = h.lines.filter((l) => l.op !== " ").length;
          if (n > o.int("largeHunk", 80, 10, 5000)) risk.push(`${p}: large hunk at line ${h.newStart} (${n} changed lines)`);
        }
        const ws = f.hunks.length > 0 && f.hunks.every((h) => wsOnly(h.lines));
        if (ws) risk.push(`${p}: whitespace-only change`);
      }
      const tests = files.filter((f) => /(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.[a-z]+$|_test\.(go|py)$/i.test(pathOf(f))).length;
      const size = t.added + t.deleted;
      const bucket = size < 50 ? "small" : size < 300 ? "medium" : size < 1000 ? "large" : "very large";
      const lines = [
        kv([
          ["Files", t.files],
          ["Lines added", t.added],
          ["Lines deleted", t.deleted],
          ["Hunks", t.hunks],
          ["Binary files", t.binary],
          ["Size", `${bucket} (${size} changed lines)`],
          ["Test files touched", `${tests} of ${t.files}`],
        ]),
        "",
        "Languages (changed lines)",
        table(
          ["Language", "Lines"],
          [...langs].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v]),
        ),
        "",
        risk.length ? `Things to look at (${risk.length})` : "Nothing risky found by the built-in checks.",
        ...risk.map((r) => `- ${r}`),
      ];
      if (tests === 0 && t.files > 0 && files.some((f) => languageOf(pathOf(f)) !== "Other" && !/\.(md|json|ya?ml)$/.test(pathOf(f))))
        lines.push("", "- No test files changed together with code files.");
      return out(lines.join("\n"), "diff-analysis.txt", { files: t.files, risks: risk.length });
    },
  }),

  "git-diff-statistics-analyzer": mk({
    ...base,
    ...LIM_DIFF,
    kh: "កម្មវិធីវិភាគស្ថិតិ Git Diff",
    ov: [
      "Builds git diff --stat style numbers from a pasted diff: per file bars, totals, extensions and the biggest files.",
      "បង្កើតលេខស្ទួនបែប git diff --stat ពី diff ដែលបានបិទភ្ជាប់៖ របារក្នុងមួយឯកសារ សរុប កម្មវិធីពង្រីក និងឯកសារធំបំផុត។",
    ],
    opts: [
      IN,
      nu("top", 10, 1, 1000, "How many biggest files to list.", "ចំនួនឯកសារធំបំផុតដែលត្រូវរាយ។"),
      se(
        "format",
        ["stat", "numstat", "json"],
        "stat",
        "stat is the git diff --stat layout, numstat is tab separated, json is machine readable.",
        "stat គឺជាទម្រង់ git diff --stat, numstat បំបែកដោយ tab, json សម្រាប់ម៉ាស៊ីន។",
      ),
    ],
    s: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_RENAME, format: "numstat" }],
    run: (o, text) => {
      const { files } = readDiff(text);
      const t = totalsOf(files);
      const fmt = S(o, "format", "stat");
      const rows = files.map((f) => ({ path: fileLabel(f), added: f.added, deleted: f.deleted, binary: f.binary, ext: extOf(pathOf(f)) }));
      if (fmt === "json") return out(json({ totals: t, files: rows }), "diff-stats.json", { files: t.files }, "application/json");
      if (fmt === "numstat")
        return out(rows.map((r) => (r.binary ? `-\t-\t${r.path}` : `${r.added}\t${r.deleted}\t${r.path}`)).join("\n"), "diff-numstat.txt", {
          files: t.files,
        });
      const max = Math.max(1, ...rows.map((r) => r.added + r.deleted));
      const w = Math.max(...rows.map((r) => r.path.length));
      const nw = String(max).length;
      const lines = rows.map((r) =>
        ` ${r.path.padEnd(w)} | ${r.binary ? "Bin" : String(r.added + r.deleted).padStart(nw)} ${r.binary ? "" : bar(r.added, r.deleted, max)}`.trimEnd(),
      );
      lines.push(` ${totalsLine(t)}`);
      const byExt = new Map<string, [number, number, number]>();
      for (const r of rows) {
        const e = byExt.get(r.ext) ?? [0, 0, 0];
        byExt.set(r.ext, [e[0] + 1, e[1] + r.added, e[2] + r.deleted]);
      }
      lines.push(
        "",
        "By extension",
        table(
          ["Extension", "Files", "Added", "Deleted"],
          [...byExt].sort((a, b) => b[1][1] + b[1][2] - a[1][1] - a[1][2]).map(([k, v]) => [k, v[0], v[1], v[2]]),
        ),
      );
      lines.push(
        "",
        `Top ${o.int("top", 10, 1, 1000)} files by changed lines`,
        table(
          ["File", "Changed"],
          [...rows]
            .sort((a, b) => b.added + b.deleted - a.added - a.deleted)
            .slice(0, o.int("top", 10, 1, 1000))
            .map((r) => [r.path, r.added + r.deleted]),
        ),
      );
      return out(lines.join("\n"), "diff-stat.txt", { files: t.files, added: t.added, deleted: t.deleted });
    },
  }),

  "git-diff-file-extractor": mk({
    ...base,
    ...LIM_DIFF,
    kh: "កម្មវិធីស្រង់ឯកសារពី Git Diff",
    ov: [
      "Pulls the diff of selected files out of a big diff. Select by exact path, directory prefix or a * / ** glob, or exclude paths.",
      "ស្រង់ diff របស់ឯកសារដែលបានជ្រើសពី diff ធំ។ ជ្រើសតាមផ្លូវពិតប្រាកដ បុព្វបទថត ឬ glob * / ** ឬមិនរាប់បញ្ចូលផ្លូវមួយចំនួន។",
    ],
    opts: [
      IN,
      tx(
        "include",
        "src/",
        "Paths, directory prefixes or globs to keep, one per line or comma separated.",
        "ផ្លូវ បុព្វបទថត ឬ glob ដែលត្រូវរក្សា មួយក្នុងមួយបន្ទាត់ ឬបំបែកដោយក្បៀស។",
      ),
      tx("exclude", "", "Paths, prefixes or globs to remove from the result.", "ផ្លូវ បុព្វបទ ឬ glob ដែលត្រូវដកចេញ។"),
    ],
    s: [
      { input: SAMPLE_DIFF, include: "src/" },
      { input: SAMPLE_DIFF, include: "**/*.md,old.txt", exclude: "" },
    ],
    run: (o, text) => {
      const { files } = readDiff(text);
      const inc = patterns(S(o, "include", ""));
      const exc = patterns(S(o, "exclude", ""));
      const keep = files.filter((f) => {
        const names = [f.oldPath, f.newPath].filter((x): x is string => x !== null);
        const hit = (pats: RegExp[]) => names.some((n) => pats.some((r) => r.test(n)));
        return (inc.length === 0 || hit(inc)) && !hit(exc);
      });
      if (keep.length === 0)
        return out(`No file matched. Paths in the diff:\n${files.map((f) => `  ${pathOf(f)}`).join("\n")}`, "extracted.diff", { files: 0 });
      return out(renderDiff(keep, false, true), "extracted.diff", { files: keep.length, of: files.length }, "text/x-diff");
    },
  }),

  "git-diff-changed-line-counter": counter(
    "changed",
    "Git Diff Changed Line Counter",
    "កម្មវិធីរាប់បន្ទាត់ដែលបានផ្លាស់ប្តូរ",
    "Counts added plus deleted lines (what git calls changed lines) per file and in total.",
    "រាប់បន្ទាត់ដែលបានបន្ថែម និងលុប (បន្ទាត់ដែលបានផ្លាស់ប្តូរ) ក្នុងមួយឯកសារ និងសរុប។",
    (f) => f.added + f.deleted,
  ),
  "git-diff-added-line-counter": counter(
    "added",
    "Git Diff Added Line Counter",
    "កម្មវិធីរាប់បន្ទាត់ដែលបានបន្ថែម",
    "Counts the added lines (+) per file and in total, ignoring blank lines on request.",
    "រាប់បន្ទាត់ដែលបានបន្ថែម (+) ក្នុងមួយឯកសារ និងសរុប អាចមិនរាប់បន្ទាត់ទទេ។",
    (f, blank) => f.hunks.reduce((n, h) => n + h.lines.filter((l) => l.op === "+" && (blank || l.text.trim() !== "")).length, 0),
  ),
  "git-diff-deleted-line-counter": counter(
    "deleted",
    "Git Diff Deleted Line Counter",
    "កម្មវិធីរាប់បន្ទាត់ដែលបានលុប",
    "Counts the deleted lines (-) per file and in total, ignoring blank lines on request.",
    "រាប់បន្ទាត់ដែលបានលុប (-) ក្នុងមួយឯកសារ និងសរុប អាចមិនរាប់បន្ទាត់ទទេ។",
    (f, blank) => f.hunks.reduce((n, h) => n + h.lines.filter((l) => l.op === "-" && (blank || l.text.trim() !== "")).length, 0),
  ),

  ...diffToolsMore,
  ...patchTools,
});

function wsOnly(lines: readonly { op: string; text: string }[]): boolean {
  const del = lines.filter((l) => l.op === "-").map((l) => l.text.replace(/\s+/g, ""));
  const add = lines.filter((l) => l.op === "+").map((l) => l.text.replace(/\s+/g, ""));
  return del.length > 0 && del.join("\n") === add.join("\n");
}

function globToRe(g: string): RegExp {
  let re = "";
  for (let i = 0; i < g.length; i += 1) {
    const c = g[i];
    if (c === "*" && g[i + 1] === "*") {
      re += ".*";
      i += 1;
      if (g[i + 1] === "/") i += 1;
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

export function patterns(raw: string): RegExp[] {
  return raw
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((p) =>
      /[*?]/.test(p)
        ? globToRe(p)
        : p.endsWith("/")
          ? new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, "\\$&")}`)
          : new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, "\\$&")}(/.*)?$`),
    );
}

function counter(kind: string, name: string, kh: string, en: string, khOv: string, count: (f: DFile, blank: boolean) => number): GitTool {
  void name;
  return mk({
    ...base,
    ...LIM_DIFF,
    kh,
    ov: [en, khOv],
    opts: [
      IN,
      bo(
        "countBlank",
        true,
        "Count blank lines too (turn off to ignore lines that are only whitespace).",
        "រាប់បន្ទាត់ទទេផងដែរ (បិទដើម្បីមិនរាប់បន្ទាត់ដែលមានតែដកឃ្លា)។",
      ),
      bo("perFile", true, "List every file, not only the total.", "រាយគ្រប់ឯកសារ មិនមែនតែសរុបប៉ុណ្ណោះ។"),
    ],
    s: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_RENAME, countBlank: false, perFile: false }],
    run: (o, text) => {
      const { files } = readDiff(text);
      const blank = o.bool("countBlank", true);
      const rows = files.map((f) => [fileLabel(f), count(f, blank)] as const);
      const total = rows.reduce((n, r) => n + r[1], 0);
      const lines = [`${kind[0].toUpperCase()}${kind.slice(1)} lines: ${total}`];
      if (o.bool("perFile", true))
        lines.push(
          "",
          table(
            ["File", "Lines"],
            rows.map((r) => [r[0], r[1]]),
          ),
        );
      return out(lines.join("\n"), `diff-${kind}.txt`, { total });
    },
  });
}

export { pad, wordDiff, sideBySide, highlightCode, escapeHtml, STATUS_LETTER };
