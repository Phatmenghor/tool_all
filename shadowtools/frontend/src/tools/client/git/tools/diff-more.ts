/* Git Tools module diff, part 2 (agent B): comparison, whitespace, highlighting, side-by-side, word diff, binary and rename inspection. */
import { pathOf, patchSignature, renderFile, type DFile, type DHunk } from "../core/b-diff";
import {
  escapeHtml,
  extOf,
  fileLabel,
  highlightCode,
  numbered,
  readDiff,
  sideBySide,
  summaryLine,
  totalsLine,
  totalsOf,
} from "../core/b-diff-view";
import { wordDiff } from "../core/b-diffalg";
import { SAMPLE_DIFF, SAMPLE_DIFF_RENAME } from "../core/b-samples";
import { bo, fail, inp, json, mk, nu, out, se, table, tx, type GitTool, S } from "../core/b-kit";

const IN = inp("Paste the output of git diff, git show or git diff --cached.", "បិទភ្ជាប់លទ្ធផលនៃ git diff, git show ឬ git diff --cached។");
const base = {
  kind: "parse" as const,
  sensitive: true,
  input: true,
  refs: ["git-diff", "git-diff-format"] as const,
  limPlus: [
    "The diff is read as text and never applied; binary content is only reported. Input is capped at 5 MB.",
    "diff ត្រូវបានអានជាអត្ថបទ ហើយមិនត្រូវបានអនុវត្តទេ ខ្លឹមសារ binary ត្រូវបានរាយការណ៍ប៉ុណ្ណោះ។ ការបញ្ចូលកំណត់ត្រឹម 5 MB។",
  ] as const,
};
const MARK = "=====";

const changedPairs = (h: DHunk): { del: string[]; add: string[] }[] => {
  const blocks: { del: string[]; add: string[] }[] = [];
  let cur: { del: string[]; add: string[] } | null = null;
  for (const l of h.lines) {
    if (l.op === " ") {
      cur = null;
      continue;
    }
    if (!cur) {
      cur = { del: [], add: [] };
      blocks.push(cur);
    }
    (l.op === "-" ? cur.del : cur.add).push(l.text);
  }
  return blocks;
};

export const diffToolsMore: Record<string, GitTool> = {
  "git-diff-comparison": mk({
    ...base,
    kh: "កម្មវិធីប្រៀបធៀប Git Diff",
    ov: [
      "Compares two diffs (separated by a line of five equal signs): files only in one, files in both, and whether the changed lines are identical.",
      "ប្រៀបធៀប diff ពីរ (បំបែកដោយបន្ទាត់សញ្ញាស្មើប្រាំ)៖ ឯកសារមានតែក្នុងមួយ ឯកសារក្នុងទាំងពីរ និងថាតើបន្ទាត់ដែលបានផ្លាស់ប្តូរដូចគ្នាឬអត់។",
    ],
    opts: [inp(`Two diffs separated by a line that contains only ${MARK}.`, `diff ពីរបំបែកដោយបន្ទាត់ដែលមានតែ ${MARK}។`)],
    s: [{ input: `${SAMPLE_DIFF}${MARK}\n${SAMPLE_DIFF}` }, { input: `${SAMPLE_DIFF}${MARK}\n${SAMPLE_DIFF_RENAME}` }],
    run: (_o, text) => {
      const parts = text.split(new RegExp(`^${MARK}\\s*$`, "m"));
      if (parts.length !== 2) fail("bSections", { markers: MARK });
      const a = readDiff(parts[0]).files;
      const b = readDiff(parts[1]).files;
      const mapOf = (fs: DFile[]) => new Map(fs.map((f) => [pathOf(f), f]));
      const ma = mapOf(a);
      const mb = mapOf(b);
      const only = (x: Map<string, DFile>, y: Map<string, DFile>) => [...x.keys()].filter((k) => !y.has(k));
      const both = [...ma.keys()].filter((k) => mb.has(k));
      const same: string[] = [];
      const diff: string[] = [];
      for (const k of both) (patchSignature([ma.get(k)!]).join("\n") === patchSignature([mb.get(k)!]).join("\n") ? same : diff).push(k);
      const lines = [
        `Diff A: ${totalsLine(totalsOf(a))}`,
        `Diff B: ${totalsLine(totalsOf(b))}`,
        "",
        `Only in A (${only(ma, mb).length})`,
        ...only(ma, mb).map((k) => `  - ${k}`),
        `Only in B (${only(mb, ma).length})`,
        ...only(mb, ma).map((k) => `  + ${k}`),
        `In both with the same change (${same.length})`,
        ...same.map((k) => `  = ${k}`),
        `In both but changed differently (${diff.length})`,
        ...diff.map((k) => `  ~ ${k}  A: +${ma.get(k)!.added} -${ma.get(k)!.deleted}   B: +${mb.get(k)!.added} -${mb.get(k)!.deleted}`),
        "",
        a.length === b.length && only(ma, mb).length === 0 && diff.length === 0
          ? "The two diffs make the same change."
          : "The two diffs differ.",
      ];
      return out(lines.join("\n"), "diff-comparison.txt", { same: same.length, different: diff.length });
    },
  }),

  "git-diff-whitespace-analyzer": mk({
    ...base,
    kh: "កម្មវិធីវិភាគដកឃ្លាក្នុង Git Diff",
    ov: [
      "Finds whitespace noise in a diff: whitespace-only changes, trailing spaces added, tabs versus spaces, CRLF and missing final newline, with a git diff -w hint.",
      "រកសំឡេងរំខានដកឃ្លាក្នុង diff៖ ការផ្លាស់ប្តូរតែដកឃ្លា ដកឃ្លាចុងបន្ទាត់ដែលបានបន្ថែម tab ធៀបនឹងដកឃ្លា CRLF និងកង្វះបន្ទាត់ថ្មីចុងក្រោយ ជាមួយតម្រុយ git diff -w។",
    ],
    opts: [IN],
    s: [
      {
        input:
          "diff --git a/a.py b/a.py\n--- a/a.py\n+++ b/a.py\n@@ -1,4 +1,4 @@\n def f():\n-    return 1\n+\treturn 1  \n \n-x = 2\n+x = 2\n",
      },
      { input: SAMPLE_DIFF },
    ],
    run: (_o, text) => {
      const { files } = readDiff(text);
      const lines: string[] = [];
      let wsOnlyLines = 0;
      let trailing = 0;
      let tabsAdded = 0;
      let spacesAdded = 0;
      let crlf = 0;
      let noEol = 0;
      for (const f of files) {
        for (const h of f.hunks) {
          for (const blk of changedPairs(h)) {
            const n = Math.min(blk.del.length, blk.add.length);
            for (let i = 0; i < n; i += 1)
              if (blk.del[i] !== blk.add[i] && blk.del[i].replace(/\s+/g, "") === blk.add[i].replace(/\s+/g, "")) {
                wsOnlyLines += 1;
                lines.push(
                  `${pathOf(f)}:${h.newStart}: whitespace-only change: ${JSON.stringify(blk.del[i])} -> ${JSON.stringify(blk.add[i])}`,
                );
              }
          }
          for (const l of h.lines) {
            if (l.op === "+") {
              if (/[ \t]+$/.test(l.text.replace(/\r$/, ""))) trailing += 1;
              if (/^\t/.test(l.text)) tabsAdded += 1;
              if (/^ {2,}\S/.test(l.text)) spacesAdded += 1;
              if (l.text.endsWith("\r")) crlf += 1;
              if (l.noEol) noEol += 1;
            }
          }
        }
      }
      const head = [
        `Whitespace-only changed lines : ${wsOnlyLines}`,
        `Added lines with trailing space: ${trailing}`,
        `Added lines indented with tabs  : ${tabsAdded}`,
        `Added lines indented with spaces: ${spacesAdded}`,
        `Added lines ending in CR (CRLF) : ${crlf}`,
        `Added files/lines without final newline: ${noEol}`,
      ];
      if (tabsAdded > 0 && spacesAdded > 0)
        head.push("", "Mixed indentation: both tabs and spaces are added. Agree on one style (an .editorconfig helps).");
      head.push(
        "",
        "To hide whitespace changes while reviewing: git diff -w   (ignore all)  or  git diff --ignore-space-change   or  git diff --ignore-blank-lines",
      );
      head.push("To find whitespace errors before committing: git diff --check");
      return out([...head, "", ...lines].join("\n"), "whitespace.txt", { whitespaceOnly: wsOnlyLines, trailing });
    },
  }),

  "git-diff-syntax-highlighter": mk({
    ...base,
    kh: "កម្មវិធីបន្លិចវាក្យសម្ព័ន្ធ Git Diff",
    ov: [
      "Turns a diff into highlighted output: ANSI colours for a terminal, HTML with spans, or a Markdown diff block. Strings, comments, numbers and keywords are tinted.",
      "បម្លែង diff ទៅជាលទ្ធផលមានពណ៌៖ ANSI សម្រាប់ terminal, HTML ជាមួយ span ឬប្លុក diff របស់ Markdown។ ខ្សែអក្សរ មតិយោបល់ លេខ និងពាក្យគន្លឹះត្រូវបានដាក់ពណ៌។",
    ],
    opts: [
      IN,
      se(
        "format",
        ["ansi", "html", "markdown"],
        "html",
        "ansi for terminals, html for a web page, markdown for a fenced diff block.",
        "ansi សម្រាប់ terminal, html សម្រាប់ទំព័រ web, markdown សម្រាប់ប្លុក diff។",
      ),
    ],
    s: [
      { input: SAMPLE_DIFF, format: "html" },
      { input: SAMPLE_DIFF_RENAME, format: "ansi" },
    ],
    run: (o, text) => {
      const { files } = readDiff(text);
      const fmt = S(o, "format", "html");
      if (fmt === "markdown")
        return out(
          `\`\`\`diff\n${files.flatMap((f) => renderFile(f, false)).join("\n")}\n\`\`\``,
          "diff.md",
          { files: files.length },
          "text/markdown",
        );
      const parts: string[] = [];
      for (const f of files) {
        for (const h of renderFile(f, false)) {
          const op = h[0];
          const kind = h.startsWith("@@")
            ? "hunk"
            : h.startsWith("diff ") ||
                h.startsWith("index ") ||
                h.startsWith("--- ") ||
                h.startsWith("+++ ") ||
                /^(new|deleted|old) /.test(h) ||
                /^(rename|similarity|Binary)/.test(h)
              ? "meta"
              : op === "+"
                ? "add"
                : op === "-"
                  ? "del"
                  : "ctx";
          if (fmt === "ansi") {
            const colour = { hunk: "36", meta: "1", add: "32", del: "31", ctx: "0" }[kind];
            parts.push(`\u001b[${colour}m${h}\u001b[0m`);
          } else
            parts.push(
              `<span class="${kind}">${kind === "add" || kind === "del" || kind === "ctx" ? `${op}${highlightCode(h.slice(1))}` : escapeHtml(h)}</span>`,
            );
        }
      }
      if (fmt === "ansi") return out(parts.join("\n"), "diff.ansi.txt", { files: files.length });
      const css =
        "pre.diff{font:13px/1.4 ui-monospace,monospace}.add{background:#e6ffec}.del{background:#ffebe9}.hunk{color:#0550ae}.meta{font-weight:600}.kw{color:#cf222e}.str{color:#0a3069}.num{color:#0550ae}.cmt{color:#6e7781}";
      return out(
        `<style>${css}</style>\n<pre class="diff">\n${parts.join("\n")}\n</pre>`,
        "diff.html",
        { files: files.length },
        "text/html",
      );
    },
  }),

  "git-diff-side-by-side-viewer": mk({
    ...base,
    kh: "កម្មវិធីមើល Git Diff ពីរជួរ",
    ov: [
      "Shows each hunk as two columns, old on the left and new on the right, pairing deleted and added lines of a block row by row.",
      "បង្ហាញ hunk នីមួយៗជាពីរជួរ ចាស់ខាងឆ្វេង ថ្មីខាងស្តាំ ដោយផ្គូផ្គងបន្ទាត់ដែលបានលុប និងបន្ថែមក្នុងប្លុកម្តងមួយជួរ។",
    ],
    opts: [
      IN,
      nu(
        "width",
        48,
        20,
        160,
        "Width of each column in characters; longer lines are cut with an ellipsis.",
        "ទទឹងជួរនីមួយៗជាតួអក្សរ បន្ទាត់វែងជាងត្រូវបានកាត់។",
      ),
    ],
    s: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_RENAME, width: 32 }],
    run: (o, text) => {
      const { files } = readDiff(text);
      const w = o.int("width", 48, 20, 160);
      const lines: string[] = [];
      for (const f of files) {
        lines.push(`=== ${summaryLine(f)}`);
        if (f.binary) lines.push("(binary file)");
        for (const h of f.hunks) lines.push(...sideBySide(h, w));
        lines.push("");
      }
      lines.push("Legend: | changed   < only in old   > only in new");
      return out(lines.join("\n"), "diff-side-by-side.txt", { files: files.length });
    },
  }),

  "git-diff-unified-viewer": mk({
    ...base,
    kh: "កម្មវិធីមើល Git Diff បែប Unified",
    ov: [
      "Re-prints a diff in unified form with fewer context lines than the original, and optional line numbers.",
      "បោះពុម្ព diff ឡើងវិញក្នុងទម្រង់ unified ជាមួយបន្ទាត់បរិបទតិចជាងដើម និងលេខបន្ទាត់ជាជម្រើស។",
    ],
    opts: [
      IN,
      nu(
        "context",
        1,
        0,
        20,
        "Keep at most this many context lines around each change (git diff -U<n>).",
        "រក្សាបន្ទាត់បរិបទច្រើនបំផុតប៉ុណ្ណេះជុំវិញការផ្លាស់ប្តូរនីមួយៗ (git diff -U<n>)។",
      ),
      bo("lineNumbers", false, "Add old and new line numbers.", "បន្ថែមលេខបន្ទាត់ចាស់ និងថ្មី។"),
    ],
    s: [
      { input: SAMPLE_DIFF, context: 1 },
      { input: SAMPLE_DIFF_RENAME, context: 0, lineNumbers: true },
    ],
    run: (o, text) => {
      const { files } = readDiff(text);
      const ctx = o.int("context", 1, 0, 20);
      const lines: string[] = [];
      for (const f of files) {
        const trimmed: DFile = { ...f, hunks: f.hunks.flatMap((h) => recontext(h, ctx)) };
        if (o.bool("lineNumbers")) {
          lines.push(...f.header);
          for (const h of trimmed.hunks) lines.push(...numbered(h));
        } else lines.push(...renderFile(trimmed, true, true));
      }
      return out(lines.join("\n"), "unified.diff", { files: files.length }, "text/x-diff");
    },
  }),

  "git-diff-word-comparison": mk({
    ...base,
    kh: "កម្មវិធីប្រៀបធៀបពាក្យក្នុង Git Diff",
    ov: [
      "Pairs removed and added lines and marks the changed words, like git diff --word-diff: [-old-]{+new+}.",
      "ផ្គូផ្គងបន្ទាត់ដែលបានលុប និងបន្ថែម ហើយសម្គាល់ពាក្យដែលបានផ្លាស់ប្តូរ ដូច git diff --word-diff៖ [-old-]{+new+}។",
    ],
    opts: [IN],
    s: [{ input: SAMPLE_DIFF }, { input: "--- a/t\n+++ b/t\n@@ -1,2 +1,2 @@\n-The quick brown fox\n+The slow brown dog\n-keep\n+keep\n" }],
    run: (_o, text) => {
      const { files } = readDiff(text);
      const lines: string[] = [];
      for (const f of files) {
        for (const h of f.hunks) {
          for (const blk of changedPairs(h)) {
            const n = Math.min(blk.del.length, blk.add.length);
            for (let i = 0; i < n; i += 1)
              if (blk.del[i] !== blk.add[i]) lines.push(`${pathOf(f)}:${h.newStart}  ${wordDiff(blk.del[i], blk.add[i])}`);
            for (const d of blk.del.slice(n)) lines.push(`${pathOf(f)}:${h.newStart}  [-${d}-]`);
            for (const a of blk.add.slice(n)) lines.push(`${pathOf(f)}:${h.newStart}  {+${a}+}`);
          }
        }
      }
      return out(lines.length ? lines.join("\n") : "No changed lines to compare.", "word-diff.txt", { changes: lines.length });
    },
  }),

  "git-diff-binary-file-inspector": mk({
    ...base,
    kh: "កម្មវិធីពិនិត្យឯកសារ Binary ក្នុង Git Diff",
    ov: [
      "Lists binary files in a diff, the kind of binary patch (literal or delta, with sizes), a guess from the extension and a Git LFS hint for big or media files.",
      "រាយឯកសារ binary ក្នុង diff ប្រភេទ binary patch (literal ឬ delta ជាមួយទំហំ) ការស្មានពីកម្មវិធីពង្រីក និងតម្រុយ Git LFS សម្រាប់ឯកសារធំ ឬ media។",
    ],
    opts: [IN],
    s: [
      { input: SAMPLE_DIFF_RENAME },
      {
        input:
          "diff --git a/img.png b/img.png\nnew file mode 100644\nindex 0000000..abc1234\nGIT binary patch\nliteral 2048\nzcmZQzU|?X\n\nliteral 0\nHcmV?d00001\n\n",
      },
    ],
    run: (_o, text) => {
      const { files } = readDiff(text);
      const bins = files.filter((f) => f.binary);
      if (bins.length === 0) return out("No binary files in this diff.", "binary.txt", { binary: 0 });
      const kinds: Record<string, string> = {
        ".png": "image",
        ".jpg": "image",
        ".jpeg": "image",
        ".gif": "image",
        ".webp": "image",
        ".ico": "image",
        ".pdf": "document",
        ".zip": "archive",
        ".gz": "archive",
        ".jar": "archive",
        ".war": "archive",
        ".exe": "executable",
        ".dll": "executable",
        ".so": "library",
        ".woff": "font",
        ".woff2": "font",
        ".mp4": "video",
        ".mp3": "audio",
        ".psd": "design",
        ".sqlite": "database",
        ".db": "database",
      };
      const lfs = new Set(["image", "video", "audio", "design", "archive", "database", "document"]);
      const rows = bins.map((f) => {
        const lit = f.binaryLines.filter((l) => /^literal \d+$/.test(l)).map((l) => Number(l.split(" ")[1]));
        const delta = f.binaryLines.filter((l) => /^delta \d+$/.test(l)).map((l) => Number(l.split(" ")[1]));
        const kind = kinds[extOf(pathOf(f))] ?? "unknown";
        return [
          pathOf(f),
          f.status,
          kind,
          f.binaryLines.length
            ? `${lit.length ? `literal ${lit.join("/")}` : ""}${delta.length ? ` delta ${delta.join("/")}` : ""}`.trim()
            : "not included (diff made without --binary)",
          lfs.has(kind) ? "consider Git LFS" : "",
        ];
      });
      const lines = [
        `${bins.length} binary file${bins.length === 1 ? "" : "s"}`,
        "",
        table(["File", "Status", "Kind", "Patch", "Hint"], rows),
        "",
        "Binary changes cannot be reviewed line by line; compare the files with an external tool.",
        'To track big media with Git LFS: git lfs track "*.png"  (see the Git LFS tools).',
      ];
      return out(lines.join("\n"), "binary.txt", { binary: bins.length });
    },
  }),

  "git-diff-rename-detector": mk({
    ...base,
    kh: "កម្មវិធីរកការប្តូរឈ្មោះក្នុង Git Diff",
    ov: [
      "Lists the renames and copies Git recorded (similarity index) and also finds likely renames hidden as a delete plus an add, by comparing their content.",
      "រាយការប្តូរឈ្មោះ និងការចម្លងដែល Git បានកត់ត្រា (similarity index) ហើយរកការប្តូរឈ្មោះដែលអាចកើតមានដែលលាក់ជាការលុប និងបន្ថែម ដោយប្រៀបធៀបខ្លឹមសារ។",
    ],
    opts: [
      IN,
      nu(
        "threshold",
        50,
        10,
        100,
        "Minimum percent of identical lines for a delete and an add to count as a rename (git uses 50).",
        "ភាគរយអប្បបរមានៃបន្ទាត់ដូចគ្នាសម្រាប់ការលុប និងបន្ថែមត្រូវរាប់ថាជាការប្តូរឈ្មោះ (git ប្រើ 50)។",
      ),
    ],
    s: [
      { input: SAMPLE_DIFF_RENAME },
      {
        input:
          "diff --git a/a.txt b/a.txt\ndeleted file mode 100644\n--- a/a.txt\n+++ /dev/null\n@@ -1,4 +0,0 @@\n-one\n-two\n-three\n-four\ndiff --git a/b.txt b/b.txt\nnew file mode 100644\n--- /dev/null\n+++ b/b.txt\n@@ -0,0 +1,4 @@\n+one\n+two\n+three\n+FOUR\n",
      },
    ],
    run: (o, text) => {
      const { files } = readDiff(text);
      const lines: string[] = [];
      const recorded = files.filter((f) => f.status === "renamed" || f.status === "copied");
      lines.push(`Recorded by git (${recorded.length})`);
      for (const f of recorded) lines.push(`  ${f.status === "renamed" ? "R" : "C"}${f.similarity ?? "?"}  ${f.oldPath} -> ${f.newPath}`);
      const dels = files.filter((f) => f.status === "deleted");
      const adds = files.filter((f) => f.status === "added");
      const th = o.int("threshold", 50, 10, 100);
      const found: string[] = [];
      const used = new Set<DFile>();
      for (const d of dels) {
        const dl = d.hunks.flatMap((h) => h.lines.filter((l) => l.op === "-").map((l) => l.text));
        let best: { f: DFile; s: number } | null = null;
        for (const a of adds) {
          if (used.has(a)) continue;
          const al = a.hunks.flatMap((h) => h.lines.filter((l) => l.op === "+").map((l) => l.text));
          const pool = new Map<string, number>();
          for (const x of al) pool.set(x, (pool.get(x) ?? 0) + 1);
          let same = 0;
          for (const x of dl)
            if ((pool.get(x) ?? 0) > 0) {
              same += 1;
              pool.set(x, pool.get(x)! - 1);
            }
          const s = Math.round((same / Math.max(dl.length, al.length, 1)) * 100);
          if (s >= th && (!best || s > best.s)) best = { f: a, s };
        }
        if (best) {
          used.add(best.f);
          found.push(`  ~${best.s}%  ${pathOf(d)} -> ${pathOf(best.f)}`);
        }
      }
      lines.push("", `Likely renames hidden as delete + add (${found.length}, threshold ${th}%)`, ...found);
      if (found.length) lines.push("", "Run git diff -M (or -M<n>%) / git log --follow <file> to let git detect them.");
      return out(lines.join("\n"), "renames.txt", { recorded: recorded.length, likely: found.length });
    },
  }),

  "git-diff-summary-generator": mk({
    ...base,
    kh: "កម្មវិធីបង្កើតសេចក្តីសង្ខេប Git Diff",
    ov: [
      "Writes a short English summary of a diff: what was added, changed, removed, renamed, plus a suggested commit subject.",
      "សរសេរសេចក្តីសង្ខេបខ្លីជាភាសាអង់គ្លេសអំពី diff៖ អ្វីដែលបានបន្ថែម ផ្លាស់ប្តូរ លុប ប្តូរឈ្មោះ និងប្រធានបទ commit ដែលបានណែនាំ។",
    ],
    opts: [IN, se("style", ["bullets", "sentence", "markdown"], "bullets", "Layout of the summary.", "ទម្រង់នៃសេចក្តីសង្ខេប។")],
    s: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF_RENAME, style: "sentence" }],
    run: (o, text) => {
      const { files } = readDiff(text);
      const t = totalsOf(files);
      const by = (s: string) => files.filter((f) => f.status === s);
      const names = (fs: DFile[]) => fs.map((f) => fileLabel(f)).join(", ");
      const parts: string[] = [];
      if (by("added").length) parts.push(`Added ${names(by("added"))}`);
      if (by("modified").length) parts.push(`Updated ${names(by("modified"))}`);
      if (by("deleted").length) parts.push(`Removed ${names(by("deleted"))}`);
      if (by("renamed").length) parts.push(`Renamed ${names(by("renamed"))}`);
      if (by("mode").length) parts.push(`Changed permissions of ${names(by("mode"))}`);
      if (by("binary").length) parts.push(`Changed binary ${names(by("binary"))}`);
      const subject = files.length === 1 ? `${parts[0]}` : `Update ${files.length} files (+${t.added} -${t.deleted})`;
      const style = S(o, "style", "bullets");
      const body =
        style === "sentence"
          ? `${parts.join("; ")}. ${totalsLine(t)}.`
          : style === "markdown"
            ? `## Summary\n\n${parts.map((p) => `- ${p}`).join("\n")}\n\n**${totalsLine(t)}**`
            : parts.map((p) => `- ${p}`).join("\n");
      return out(
        `Suggested subject: ${subject.length > 72 ? `${subject.slice(0, 69)}...` : subject}\n\n${body}\n\n${totalsLine(t)}`,
        "diff-summary.txt",
        { files: t.files },
      );
    },
  }),
};

/** Re-splits a hunk with fewer context lines. */
export function recontext(h: DHunk, ctx: number): DHunk[] {
  const idx = h.lines.map((l, i) => (l.op === " " ? -1 : i)).filter((i) => i >= 0);
  if (idx.length === 0) return [];
  const groups: [number, number][] = [];
  let [s, e] = [idx[0], idx[0]];
  for (const i of idx.slice(1)) {
    if (i - e - 1 <= ctx * 2) e = i;
    else {
      groups.push([s, e]);
      [s, e] = [i, i];
    }
  }
  groups.push([s, e]);
  return groups.map(([a, b]) => {
    const from = Math.max(0, a - ctx);
    const to = Math.min(h.lines.length, b + ctx + 1);
    const before = h.lines.slice(0, from);
    const lines = h.lines.slice(from, to);
    const oldStart = h.oldStart + before.filter((l) => l.op !== "+").length;
    const newStart = h.newStart + before.filter((l) => l.op !== "-").length;
    const oldLines = lines.filter((l) => l.op !== "+").length;
    const newLines = lines.filter((l) => l.op !== "-").length;
    return {
      ...h,
      lines,
      oldStart: oldLines === 0 && oldStart > 0 ? oldStart - 1 : oldStart,
      newStart: newLines === 0 && newStart > 0 ? newStart - 1 : newStart,
      oldLines,
      newLines,
      section: groups.length > 1 || from > 0 ? "" : h.section,
    };
  });
}

export { json, tx };
