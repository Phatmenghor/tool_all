/* Git Tools module diff, part 3 (agent B): patch (git format-patch / git apply / git am) tools. */
import {
  checkApply,
  isMbox,
  parseDiff,
  parseMbox,
  patchSignature,
  renderDiff,
  renderFile,
  reverseFile,
  whitespaceErrors,
  type DFile,
  type MailPatch,
} from "../core/b-diff";
import { numbered, readDiff, summaryLine, totalsLine, totalsOf } from "../core/b-diff-view";
import { unifiedBody } from "../core/b-diffalg";
import { SAMPLE_DIFF, SAMPLE_PATCH_MAIL } from "../core/b-samples";
import { hashBlob } from "../core/b-sim";
import { sha1Hex } from "../core/b-sha";
import { SENSITIVE_FILES, scanText } from "../core/c-secrets";
import { now } from "../core/clock";
import {
  bo,
  clean,
  fail,
  G,
  inp,
  json,
  kv,
  mk,
  need,
  note,
  nu,
  out,
  pathOpt,
  section,
  se,
  shellOf,
  splitSections,
  table,
  ta,
  tx,
  type GitTool,
  type Opts,
  S,
} from "../core/b-kit";

const MARK = "=====";
const IN_PATCH = inp(
  "Paste a patch: output of git format-patch, git diff or git show.",
  "បិទភ្ជាប់ patch៖ លទ្ធផលនៃ git format-patch, git diff ឬ git show។",
);
const base = {
  kind: "parse" as const,
  sensitive: true,
  input: true,
  refs: ["git-format-patch", "git-apply", "git-am"] as const,
  limPlus: [
    "Patches are read as text and never applied to a repository; the tool cannot check what your repository contains. Input is capped at 5 MB.",
    "patch ត្រូវបានអានជាអត្ថបទ ហើយមិនត្រូវបានអនុវត្តលើ repository ទេ ឧបករណ៍មិនអាចពិនិត្យអ្វីដែល repository របស់អ្នកមាន។ ការបញ្ចូលកំណត់ត្រឹម 5 MB។",
  ] as const,
};

/** Reads a patch that is either an mbox (format-patch) or a plain diff; returns the mail parts and every file. */
function readPatch(text: string): { mails: MailPatch[]; files: DFile[]; perMail: DFile[][] } {
  const t = clean(text);
  if (!t.trim()) fail("emptyInput", { name: "patch" });
  if (isMbox(t)) {
    const mails = parseMbox(t);
    const perMail = mails.map((m) => parseDiff(m.diff).files);
    return { mails, files: perMail.flat(), perMail };
  }
  const files = readDiff(t).files;
  return { mails: [], files, perMail: [files] };
}

const rfcDate = (ms: number): string => new Date(ms).toUTCString().replace("GMT", "+0000");
const stat = (files: readonly DFile[]): string[] => {
  const w = Math.max(...files.map((f) => (f.newPath ?? f.oldPath ?? "").length), 1);
  const lines = files.map((f) =>
    ` ${(f.newPath ?? f.oldPath ?? "").padEnd(w)} | ${f.added + f.deleted} ${"+".repeat(Math.min(f.added, 20))}${"-".repeat(Math.min(f.deleted, 20))}`.trimEnd(),
  );
  const t = totalsOf(files);
  return [...lines, ` ${totalsLine(t)}`];
};

export const patchTools: Record<string, GitTool> = {
  "git-patch-generator": mk({
    ...base,
    kind: "gen",
    kh: "កម្មវិធីបង្កើត Git Patch",
    ov: [
      "Builds a git style patch from two versions of one file (old text, a line of five equal signs, new text), as a plain diff or a git format-patch mail.",
      "បង្កើត patch បែប git ពីកំណែពីរនៃឯកសារតែមួយ (អត្ថបទចាស់ បន្ទាត់សញ្ញាស្មើប្រាំ អត្ថបទថ្មី) ជា diff ធម្មតា ឬសារ git format-patch។",
    ],
    use: [
      "Paste the old text, a line containing only =====, then the new text. Set the file path and format, then use the result with git apply or git am.",
      "បិទភ្ជាប់អត្ថបទចាស់ បន្ទាត់ដែលមានតែ ===== ហើយអត្ថបទថ្មី។ កំណត់ផ្លូវឯកសារ និងទម្រង់ ហើយប្រើលទ្ធផលជាមួយ git apply ឬ git am។",
    ],
    opts: [
      inp(`Old text, then a line with only ${MARK}, then the new text.`, `អត្ថបទចាស់ បន្ទាត់ដែលមានតែ ${MARK} ហើយអត្ថបទថ្មី។`),
      tx("path", "src/app.txt", "Path of the file inside the repository.", "ផ្លូវឯកសារក្នុង repository។"),
      se(
        "format",
        ["diff", "format-patch"],
        "diff",
        "diff is a plain git diff; format-patch is a mail with author, date and subject.",
        "diff គឺ git diff ធម្មតា format-patch គឺជាសារដែលមានអ្នកនិពន្ធ កាលបរិច្ឆេទ និងប្រធានបទ។",
      ),
      nu("context", 3, 0, 20, "Context lines around each change.", "បន្ទាត់បរិបទជុំវិញការផ្លាស់ប្តូរនីមួយៗ។"),
      tx("author", "Dara Sok <dara@example.com>", "Author line for format-patch.", "បន្ទាត់អ្នកនិពន្ធសម្រាប់ format-patch។"),
      tx("subject", "Update file", "Commit subject for format-patch.", "ប្រធានបទ commit សម្រាប់ format-patch។"),
    ],
    s: [
      { input: `line one\nline two\nline three\n${MARK}\nline one\nline 2\nline three\nline four\n`, path: "notes.txt" },
      { input: `${MARK}\nhello\n`, path: "src/new.txt", format: "format-patch", subject: "Add new file" },
    ],
    run: (o, text) => {
      const t = clean(text);
      const m = new RegExp(`^${MARK}[ \\t]*$`, "m").exec(t);
      if (!m) return fail("bSections", { markers: MARK });
      const oldText = t.slice(0, m.index).replace(/\n$/, t.slice(0, m.index).endsWith("\n\n") ? "" : "");
      const newText = t.slice(m.index + m[0].length).replace(/^\r?\n/, "");
      const path = pathOpt(o, "path", "file.txt").replace(/^\/+/, "");
      const body = unifiedBody(oldText, newText, o.int("context", 3, 0, 20));
      if (body.text === "") return out("The two texts are identical: no patch.", "none.patch", { added: 0, deleted: 0 });
      const isNew = oldText === "";
      const oid = oldText === "" ? "0000000" : hashBlob(oldText).slice(0, 7);
      const nid = hashBlob(newText).slice(0, 7);
      const head = [
        `diff --git a/${path} b/${path}`,
        ...(isNew ? ["new file mode 100644"] : []),
        `index ${oid}..${nid}${isNew ? "" : " 100644"}`,
        `--- ${isNew ? "/dev/null" : `a/${path}`}`,
        `+++ b/${path}`,
        body.text,
      ];
      if (S(o, "format", "diff") === "diff")
        return out(head.join("\n"), "change.patch", { added: body.added, deleted: body.deleted }, "text/x-diff");
      const subject = S(o, "subject", "Update file")
        .replace(/[\r\n]+/g, " ")
        .trim();
      const author =
        S(o, "author", "")
          .replace(/[\r\n]+/g, " ")
          .trim() || "Unknown <unknown@example.com>";
      const diff = head.join("\n");
      const mail = [
        `From ${sha1Hex(diff)} Mon Sep 17 00:00:00 2001`,
        `From: ${author}`,
        `Date: ${rfcDate(now())}`,
        `Subject: [PATCH] ${subject}`,
        "",
        "---",
        ` ${path} | ${body.added + body.deleted} ${"+".repeat(Math.min(body.added, 20))}${"-".repeat(Math.min(body.deleted, 20))}`,
        ` 1 file changed, ${body.added} insertion${body.added === 1 ? "" : "s"}(+), ${body.deleted} deletion${body.deleted === 1 ? "" : "s"}(-)`,
        "",
        diff,
        "-- ",
        "2.43.0",
        "",
      ].join("\n");
      return out(mail, "0001.patch", { added: body.added, deleted: body.deleted }, "text/x-diff");
    },
    volatile: false,
  }),

  "git-patch-viewer": mk({
    ...base,
    kh: "កម្មវិធីមើល Git Patch",
    ov: [
      "Shows each patch of a git format-patch mbox: author, date, subject, series position, message, stat and numbered diff.",
      "បង្ហាញ patch នីមួយៗនៃ mbox git format-patch៖ អ្នកនិពន្ធ កាលបរិច្ឆេទ ប្រធានបទ ទីតាំងក្នុងស៊េរី សារ stat និង diff ដែលមានលេខ។",
    ],
    opts: [IN_PATCH, bo("showDiff", true, "Print the numbered diff after the header.", "បោះពុម្ព diff ដែលមានលេខបន្ទាប់ពី header។")],
    s: [{ input: SAMPLE_PATCH_MAIL }, { input: SAMPLE_DIFF, showDiff: false }],
    run: (o, text) => {
      const { mails, perMail } = readPatch(text);
      const lines: string[] = [];
      perMail.forEach((files, i) => {
        const m = mails[i];
        if (m)
          lines.push(
            `Patch ${i + 1} of ${mails.length}`,
            `  From   : ${m.from}`,
            `  Date   : ${m.date}`,
            `  Subject: ${m.subject}`,
            ...(m.commitId ? [`  Commit : ${m.commitId}`] : []),
            "",
            ...m.message.split("\n").map((l) => `  ${l}`),
            "",
          );
        lines.push(`Files (${totalsLine(totalsOf(files))})`, ...files.map((f) => `  ${summaryLine(f)}`));
        if (o.bool("showDiff", true))
          for (const f of files) for (const h of f.hunks) lines.push("", `--- ${f.newPath ?? f.oldPath}`, ...numbered(h));
        lines.push("");
      });
      return out(lines.join("\n"), "patch-view.txt", { patches: Math.max(mails.length, 1) });
    },
  }),

  "git-patch-parser": mk({
    ...base,
    kh: "កម្មវិធីញែក Git Patch",
    ov: [
      "Parses a format-patch mbox or a diff into JSON: mail headers, message, stat, signature, files and hunks.",
      "ញែក mbox format-patch ឬ diff ទៅជា JSON៖ header សារ សារ stat signature ឯកសារ និង hunk។",
    ],
    opts: [IN_PATCH],
    s: [{ input: SAMPLE_PATCH_MAIL }, { input: SAMPLE_DIFF }],
    run: (_o, text) => {
      const { mails, perMail } = readPatch(text);
      const data = perMail.map((files, i) => ({
        mail: mails[i]
          ? {
              from: mails[i].from,
              date: mails[i].date,
              subject: mails[i].subject,
              prefix: mails[i].prefix,
              title: mails[i].title,
              commit: mails[i].commitId,
              message: mails[i].message,
              stat: mails[i].stat,
              signature: mails[i].signature,
            }
          : undefined,
        files: files.map((f) => ({
          path: f.newPath ?? f.oldPath,
          status: f.status,
          added: f.added,
          deleted: f.deleted,
          hunks: f.hunks.map((h) => ({ oldStart: h.oldStart, oldLines: h.oldLines, newStart: h.newStart, newLines: h.newLines })),
        })),
      }));
      return out(json(data), "patch.json", { patches: data.length }, "application/json");
    },
  }),

  "git-patch-validator": mk({
    ...base,
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Git Patch",
    ov: [
      "Checks a patch for problems git apply or git am would complain about: wrong hunk counts, missing headers, whitespace errors, leftover conflict markers, CRLF, binary without data.",
      "ពិនិត្យ patch រកបញ្ហាដែល git apply ឬ git am នឹងត្អូញត្អែរ៖ ចំនួន hunk ខុស header ខ្វះ កំហុសដកឃ្លា សញ្ញា conflict ដែលនៅសល់ CRLF និង binary ដែលគ្មានទិន្នន័យ។",
    ],
    opts: [
      IN_PATCH,
      bo(
        "strict",
        false,
        "Treat warnings (trailing whitespace, missing signature) as errors in the verdict.",
        "ចាត់ទុកការព្រមាន (ដកឃ្លាចុងបន្ទាត់ ខ្វះ signature) ជាកំហុសក្នុងសេចក្តីសម្រេច។",
      ),
    ],
    s: [{ input: SAMPLE_PATCH_MAIL }, { input: "--- a/x.txt\n+++ b/x.txt\n@@ -1,3 +1,3 @@\n a\n-b\n+B  \n" }],
    run: (o, text) => {
      const t = clean(text);
      const { mails, perMail } = readPatch(t);
      const errors: string[] = [];
      const warns: string[] = [];
      const parsedErrs = parseDiff(mails.length ? mails.map((m) => m.diff).join("\n") : t).errors;
      for (const e of parsedErrs) errors.push(`line ${e.line}: ${e.message}`);
      mails.forEach((m, i) => {
        if (!m.from) errors.push(`patch ${i + 1}: missing From: header`);
        if (!m.date) warns.push(`patch ${i + 1}: missing Date: header`);
        if (!m.subject) errors.push(`patch ${i + 1}: missing Subject: header`);
        if (!m.message.trim() && m.title === "") errors.push(`patch ${i + 1}: empty commit message`);
        if (!m.signature) warns.push(`patch ${i + 1}: no "-- " signature line (git am does not need it)`);
        if (m.diff.trim() === "") errors.push(`patch ${i + 1}: contains no diff`);
      });
      const files = perMail.flat();
      for (const f of files) {
        if (f.hunks.length === 0 && !f.binary && f.status !== "mode" && f.status !== "renamed" && f.status !== "copied")
          errors.push(`${f.newPath ?? f.oldPath}: file header without hunks`);
        if (f.binary && f.binaryLines.length === 0)
          warns.push(`${f.newPath ?? f.oldPath}: binary change without data (make the patch with --binary)`);
        if (
          f.oldPath === f.newPath &&
          f.oldPath !== null &&
          files.filter((x) => x.newPath === f.newPath && x.oldPath === f.oldPath).length > 1
        )
          warns.push(`${f.newPath}: the same file appears more than once`);
      }
      for (const w of whitespaceErrors(files))
        (w.message === "leftover conflict marker" ? errors : warns).push(`${w.path}:${w.line}: ${w.message}`);
      if (/\r\n/.test(t) && !files.some((f) => f.hunks.some((h) => h.lines.some((l) => l.text.endsWith("\r")))))
        warns.push("the patch file uses CRLF line endings; git apply may reject it (convert to LF)");
      const verdict = errors.length > 0 || (o.bool("strict") && warns.length > 0) ? "INVALID" : "VALID";
      const lines = [
        `Verdict: ${verdict}`,
        `${files.length} file(s), ${mails.length || 1} patch(es)`,
        "",
        `Errors (${errors.length})`,
        ...errors.map((e) => `  - ${e}`),
        `Warnings (${warns.length})`,
        ...warns.map((e) => `  - ${e}`),
        "",
        "Final check on your machine: git apply --check <file>  (or git am --3way <file>)",
      ];
      return out(lines.join("\n"), "patch-validation.txt", { errors: errors.length, warnings: warns.length });
    },
  }),

  "git-patch-formatter": mk({
    ...base,
    kh: "កម្មវិធីតម្រឹម Git Patch",
    ov: [
      "Rebuilds a format-patch mail in canonical form: hunk header counts recomputed, a fresh diffstat after the --- line, a -- signature and one final newline.",
      "បង្កើតសារ format-patch ឡើងវិញក្នុងទម្រង់ស្តង់ដារ៖ គណនាចំនួន hunk ឡើងវិញ diffstat ថ្មីបន្ទាប់ពីបន្ទាត់ --- signature -- និងបន្ទាត់ថ្មីមួយចុងក្រោយ។",
    ],
    opts: [
      IN_PATCH,
      tx("version", "2.43.0", "Git version written after the -- signature line.", "ជំនាន់ Git ដែលសរសេរបន្ទាប់ពីបន្ទាត់ signature --។"),
    ],
    s: [{ input: SAMPLE_PATCH_MAIL.replace("@@ -1,3 +1,3 @@", "@@ -1,9 +1,9 @@") }, { input: SAMPLE_PATCH_MAIL, version: "2.47.1" }],
    run: (o, text) => {
      const { mails, perMail } = readPatch(text);
      if (mails.length === 0) return out(`${renderDiff(perMail[0], true, true)}\n`, "formatted.diff", { patches: 1 }, "text/x-diff");
      const version = S(o, "version", "2.43.0").replace(/[^0-9A-Za-z.+-]/g, "");
      const parts = mails.map((m, i) => {
        const files = perMail[i];
        return [
          `From ${m.commitId || "0".repeat(40)} Mon Sep 17 00:00:00 2001`,
          ...m.headers.map(([k, v]) => `${k}: ${v}`),
          "",
          ...(m.message ? [m.message] : []),
          "---",
          ...stat(files),
          "",
          renderDiff(files, true, true),
          "-- ",
          version,
          "",
        ].join("\n");
      });
      return out(parts.join("\n"), "formatted.patch", { patches: mails.length }, "text/x-diff");
    },
  }),

  "git-patch-comparison": mk({
    ...base,
    kh: "កម្មវិធីប្រៀបធៀប Git Patch",
    ov: [
      "Compares two patches (separated by a line of five equal signs): author, subject, files, and whether they make the same change regardless of line numbers (like git patch-id).",
      "ប្រៀបធៀប patch ពីរ (បំបែកដោយបន្ទាត់សញ្ញាស្មើប្រាំ)៖ អ្នកនិពន្ធ ប្រធានបទ ឯកសារ និងថាតើពួកគេធ្វើការផ្លាស់ប្តូរដូចគ្នាដោយមិនគិតលេខបន្ទាត់ (ដូច git patch-id)។",
    ],
    opts: [inp(`Two patches separated by a line with only ${MARK}.`, `patch ពីរបំបែកដោយបន្ទាត់ដែលមានតែ ${MARK}។`)],
    s: [
      { input: `${SAMPLE_PATCH_MAIL}${MARK}\n${SAMPLE_PATCH_MAIL.replace("@@ -1,3 +1,3 @@", "@@ -11,3 +11,3 @@")}` },
      { input: `${SAMPLE_PATCH_MAIL}${MARK}\n${SAMPLE_DIFF}` },
    ],
    run: (_o, text) => {
      const parts = text.split(new RegExp(`^${MARK}[ \\t]*$`, "m"));
      if (parts.length !== 2) fail("bSections", { markers: MARK });
      const a = readPatch(parts[0]);
      const b = readPatch(parts[1]);
      const sa = patchSignature(a.files).join("\n");
      const sb = patchSignature(b.files).join("\n");
      const pa = new Set(a.files.map((f) => f.newPath ?? f.oldPath ?? ""));
      const pb = new Set(b.files.map((f) => f.newPath ?? f.oldPath ?? ""));
      const lines = [
        kv([
          ["Subject A", a.mails[0]?.subject ?? "(none)"],
          ["Subject B", b.mails[0]?.subject ?? "(none)"],
          ["Author A", a.mails[0]?.from ?? "(none)"],
          ["Author B", b.mails[0]?.from ?? "(none)"],
          ["Files A / B", `${a.files.length} / ${b.files.length}`],
          ["Lines A (+/-)", `+${totalsOf(a.files).added} -${totalsOf(a.files).deleted}`],
          ["Lines B (+/-)", `+${totalsOf(b.files).added} -${totalsOf(b.files).deleted}`],
          ["Patch-id A", sha1Hex(sa).slice(0, 12)],
          ["Patch-id B", sha1Hex(sb).slice(0, 12)],
        ]),
        "",
        sa === sb
          ? "Same change: the added and removed lines and the files are identical (line numbers and index hashes ignored)."
          : "Different change.",
        `Only in A: ${[...pa].filter((x) => !pb.has(x)).join(", ") || "-"}`,
        `Only in B: ${[...pb].filter((x) => !pa.has(x)).join(", ") || "-"}`,
      ];
      return out(lines.join("\n"), "patch-comparison.txt", { same: sa === sb ? 1 : 0 });
    },
  }),

  "git-patch-splitter": mk({
    ...base,
    kh: "កម្មវិធីបំបែក Git Patch",
    ov: [
      "Splits a patch into one patch per file or per hunk, ready to apply separately with git apply.",
      "បំបែក patch ទៅជា patch មួយក្នុងមួយឯកសារ ឬមួយក្នុងមួយ hunk រួចរាល់សម្រាប់អនុវត្តដោយឡែកជាមួយ git apply។",
    ],
    opts: [
      IN_PATCH,
      se(
        "by",
        ["file", "hunk"],
        "file",
        "Split per file, or per hunk (one file with several hunks becomes several patches).",
        "បំបែកតាមឯកសារ ឬតាម hunk (ឯកសារមួយដែលមាន hunk ច្រើនក្លាយជា patch ច្រើន)។",
      ),
    ],
    s: [{ input: SAMPLE_DIFF }, { input: SAMPLE_DIFF, by: "hunk" }],
    run: (o, text) => {
      const { files } = readPatch(text);
      const by = S(o, "by", "file");
      const pieces: { name: string; body: string }[] = [];
      for (const f of files) {
        if (by === "file" || f.hunks.length <= 1)
          pieces.push({ name: f.newPath ?? f.oldPath ?? "file", body: renderFile(f, true, true).join("\n") });
        else
          f.hunks.forEach((h, i) =>
            pieces.push({
              name: `${f.newPath ?? f.oldPath} (hunk ${i + 1} of ${f.hunks.length})`,
              body: renderFile({ ...f, hunks: [h] }, true, true).join("\n"),
            }),
          );
      }
      const lines = pieces.flatMap((p, i) => [`===== ${String(i + 1).padStart(4, "0")}: ${p.name} =====`, p.body, ""]);
      lines.push(`# ${pieces.length} piece(s). Save each part to its own file, then: git apply --check 0001.patch && git apply 0001.patch`);
      return out(lines.join("\n"), "split.txt", { pieces: pieces.length });
    },
  }),

  "git-patch-merger": mk({
    ...base,
    kh: "កម្មវិធីបញ្ចូល Git Patch",
    ov: [
      "Merges several patches against the same base (separated by lines of five equal signs) into one: hunks of the same file are sorted and renumbered, overlapping hunks are reported.",
      "បញ្ចូល patch ច្រើនលើមូលដ្ឋានតែមួយ (បំបែកដោយបន្ទាត់សញ្ញាស្មើប្រាំ) ទៅជាមួយ៖ hunk នៃឯកសារតែមួយត្រូវបានតម្រៀប និងដាក់លេខឡើងវិញ hunk ដែលត្រួតគ្នាត្រូវបានរាយការណ៍។",
    ],
    opts: [
      inp(
        `Patches separated by lines with only ${MARK}. All must be made against the same original files.`,
        `patch បំបែកដោយបន្ទាត់ដែលមានតែ ${MARK}។ ទាំងអស់ត្រូវធ្វើលើឯកសារដើមតែមួយ។`,
      ),
    ],
    s: [
      {
        input: `--- a/f.txt\n+++ b/f.txt\n@@ -1,2 +1,2 @@\n-a\n+A\n b\n${MARK}\n--- a/f.txt\n+++ b/f.txt\n@@ -10,2 +10,3 @@\n x\n+inserted\n y\n${MARK}\n--- a/g.txt\n+++ b/g.txt\n@@ -1 +1 @@\n-1\n+2\n`,
      },
      {
        input: `--- a/f.txt\n+++ b/f.txt\n@@ -1,3 +1,3 @@\n a\n-b\n+B\n c\n${MARK}\n--- a/f.txt\n+++ b/f.txt\n@@ -2,3 +2,3 @@\n b\n-c\n+C\n d\n`,
      },
    ],
    run: (_o, text) => {
      const chunks = text.split(new RegExp(`^${MARK}[ \\t]*$`, "m")).filter((c) => c.trim());
      if (chunks.length < 2) fail("bSections", { markers: MARK });
      const order: string[] = [];
      const byPath = new Map<string, DFile[]>();
      for (const c of chunks)
        for (const f of readPatch(c).files) {
          const k = f.newPath ?? f.oldPath ?? "";
          if (!byPath.has(k)) {
            byPath.set(k, []);
            order.push(k);
          }
          byPath.get(k)!.push(f);
        }
      const merged: DFile[] = [];
      const problems: string[] = [];
      for (const k of order) {
        const fs = byPath.get(k)!;
        const hunks = fs.flatMap((f) => f.hunks).sort((a, b) => a.oldStart - b.oldStart);
        let delta = 0;
        let prevEnd = -1;
        const fixed = hunks.map((h) => {
          if (h.oldStart <= prevEnd) problems.push(`${k}: hunk at old line ${h.oldStart} overlaps the previous hunk`);
          prevEnd = h.oldStart + h.oldLines - 1;
          const nh = { ...h, newStart: h.oldStart + delta + (h.oldLines === 0 ? 0 : 0) };
          delta += h.newLines - h.oldLines;
          return nh;
        });
        merged.push({
          ...fs[0],
          hunks: fixed,
          added: fixed.reduce((n, h) => n + h.lines.filter((l) => l.op === "+").length, 0),
          deleted: fixed.reduce((n, h) => n + h.lines.filter((l) => l.op === "-").length, 0),
        });
      }
      const body = renderDiff(merged, true, true);
      return out(
        `${problems.length ? `${problems.map((p) => `# WARNING ${p}`).join("\n")}\n` : ""}${body}\n`,
        "merged.patch",
        { files: merged.length, problems: problems.length },
        "text/x-diff",
      );
    },
  }),

  "git-patch-reverse-generator": mk({
    ...base,
    kh: "កម្មវិធីបង្កើត Git Patch បញ្ច្រាស",
    ov: [
      "Reverses a patch (additions become deletions, new files become deleted files, modes and renames swap) so applying it undoes the change.",
      "ត្រឡប់ patch (ការបន្ថែមក្លាយជាការលុប ឯកសារថ្មីក្លាយជាឯកសារលុប mode និង rename ប្តូរគ្នា) ដើម្បីឲ្យការអនុវត្តវាបដិសេធការផ្លាស់ប្តូរ។",
    ],
    opts: [
      IN_PATCH,
      se("shell", ["bash", "powershell", "cmd"], "bash", "Shell for the apply command in the notes.", "សែលសម្រាប់ពាក្យបញ្ជា apply ក្នុងកំណត់ចំណាំ។"),
    ],
    s: [{ input: SAMPLE_DIFF }, { input: SAMPLE_PATCH_MAIL }],
    run: (o, text) => {
      const { files } = readPatch(text);
      const rev = files.map(reverseFile);
      const body = renderDiff(rev, true, true);
      return out(
        `${body}\n\n${note(o, "Apply with a clean working tree, after checking:")}\n${note(o, G(o, "apply", "--check", "reverse.patch"))}\n${note(o, G(o, "apply", "reverse.patch"))}\n${note(o, "Or apply the original patch backwards: " + G(o, "apply", "-R", "change.patch"))}`,
        "reverse.patch",
        { files: rev.length },
        "text/x-diff",
      );
    },
  }),

  "git-patch-apply-command-generator": mk({
    ...base,
    kind: "gen",
    sensitive: false,
    input: false,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Apply Patch",
    ov: [
      "Builds the git apply or git am command for a patch file with the options you pick, plus the read-only checks to run first.",
      "បង្កើតពាក្យបញ្ជា git apply ឬ git am សម្រាប់ឯកសារ patch ជាមួយជម្រើសដែលអ្នកជ្រើស បូករួមទាំងការពិនិត្យអានតែប៉ុណ្ណោះដែលត្រូវរត់មុន។",
    ],
    opts: [
      tx("file", "change.patch", "Patch file name or path.", "ឈ្មោះ ឬផ្លូវឯកសារ patch។"),
      se(
        "tool",
        ["apply", "am"],
        "apply",
        "apply changes the working tree only; am creates commits from a format-patch mailbox.",
        "apply ផ្លាស់ប្តូរតែ working tree am បង្កើត commit ពី mailbox format-patch។",
      ),
      bo("reverse", false, "Apply the patch backwards (apply only).", "អនុវត្ត patch បញ្ច្រាស (apply តែប៉ុណ្ណោះ)។"),
      bo(
        "threeWay",
        true,
        "Use --3way: fall back to a three-way merge when the context does not match.",
        "ប្រើ --3way៖ ប្តូរទៅការបញ្ចូលបីផ្លូវនៅពេលបរិបទមិនត្រូវគ្នា។",
      ),
      bo(
        "reject",
        false,
        "Use --reject: apply what fits and write the rest to .rej files (apply only).",
        "ប្រើ --reject៖ អនុវត្តអ្វីដែលសមរម្យ ហើយសរសេរផ្នែកដែលនៅសល់ទៅឯកសារ .rej (apply តែប៉ុណ្ណោះ)។",
      ),
      bo("index", false, "Also update the index (git apply --index).", "ធ្វើបច្ចុប្បន្នភាពសន្ទស្សន៍ផងដែរ (git apply --index)។"),
      se(
        "whitespace",
        ["warn", "nowarn", "fix", "error"],
        "warn",
        "How to treat whitespace errors in the patch.",
        "របៀបដោះស្រាយកំហុសដកឃ្លាក្នុង patch។",
      ),
      nu(
        "strip",
        1,
        0,
        10,
        "Leading path components to strip (-p<n>); 1 matches a/ and b/ prefixes.",
        "ចំនួនផ្នែកផ្លូវនាំមុខដែលត្រូវដក (-p<n>); 1 ត្រូវនឹងបុព្វបទ a/ និង b/។",
      ),
      tx("directory", "", "Apply relative to this directory (--directory).", "អនុវត្តទាក់ទងនឹងថតនេះ (--directory)។"),
      bo("signoff", false, "Add Signed-off-by (git am only).", "បន្ថែម Signed-off-by (git am តែប៉ុណ្ណោះ)។"),
      se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the command is quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។"),
    ],
    s: [{ file: "fix.patch" }, { file: "0001-fix.patch", tool: "am", signoff: true, shell: "powershell" }],
    run: (o) => {
      const file = pathOpt(o, "file", "change.patch");
      const dir = pathOpt(o, "directory", "");
      const tool = S(o, "tool", "apply");
      const strip = o.int("strip", 1, 0, 10);
      const flags: string[] = [];
      if (tool === "apply") {
        if (o.bool("reverse")) flags.push("-R");
        if (o.bool("reject")) flags.push("--reject");
        if (o.bool("index")) flags.push("--index");
      } else if (o.bool("signoff")) flags.push("--signoff");
      if (o.bool("threeWay")) flags.push("--3way");
      if (S(o, "whitespace", "warn") !== "warn") flags.push(`--whitespace=${S(o, "whitespace", "warn")}`);
      if (strip !== 1) flags.push(`-p${strip}`);
      if (dir) flags.push(`--directory=${dir}`);
      const lines: string[] = [
        note(o, "Run from the repository root with a clean working tree (git status)."),
        note(o, "1. Read-only checks:"),
      ];
      if (tool === "apply")
        lines.push(
          G(o, "apply", "--stat", file),
          G(o, "apply", "--check", ...flags.filter((f) => f !== "--reject"), file),
          "",
          note(o, "2. Apply:"),
          G(o, "apply", ...flags, file),
        );
      else
        lines.push(
          G(o, "apply", "--stat", file),
          G(o, "am", "--show-current-patch=diff", "--help")
            .replace(/ --show-current-patch=diff --help/, " --help")
            .replace("am --help", "am --help"),
          "",
          note(o, "2. Apply as commits:"),
          G(o, "am", ...flags, file),
          "",
          note(o, "If it stops on a conflict: fix the files, git add them, then:"),
          G(o, "am", "--continue"),
          note(o, "Or give up and return to the start:"),
          G(o, "am", "--abort"),
        );
      if (tool === "apply" && o.bool("threeWay"))
        lines.push(
          "",
          note(
            o,
            "--3way needs the blobs of the patch in your object database (the patch must come from this repository's history); otherwise git falls back to a plain apply.",
          ),
        );
      if (tool === "apply" && o.bool("reject"))
        lines.push("", note(o, "Look for *.rej files afterwards, fix them by hand, then delete them."));
      return out(lines.join("\n"), "apply-patch.txt", {});
    },
  }),

  "git-patch-applicability-checker": mk({
    ...base,
    kh: "កម្មវិធីពិនិត្យថា Patch អាចអនុវត្តបានឬទេ",
    ov: [
      "Checks hunk by hunk whether a patch would apply to file contents you paste (exact context, nearest offset, like git apply --check) and shows the resulting file.",
      "ពិនិត្យ hunk ម្តងមួយថា patch នឹងអនុវត្តលើខ្លឹមសារឯកសារដែលអ្នកបិទភ្ជាប់បានឬទេ (បរិបទត្រឹមត្រូវ offset ជិតបំផុត ដូច git apply --check) ហើយបង្ហាញឯកសារលទ្ធផល។",
    ],
    opts: [
      IN_PATCH,
      ta(
        "files",
        "Contents of the files the patch changes, each after a line === path ===.",
        "ខ្លឹមសារឯកសារដែល patch ផ្លាស់ប្តូរ មួយៗបន្ទាប់ពីបន្ទាត់ === path ===។",
      ),
      bo("reverse", false, "Check applying the patch backwards.", "ពិនិត្យការអនុវត្ត patch បញ្ច្រាស។"),
      bo("showResult", true, "Print the resulting file when everything applies.", "បោះពុម្ពឯកសារលទ្ធផលនៅពេលអ្វីៗអនុវត្តបាន។"),
    ],
    s: [
      { input: "--- a/f.txt\n+++ b/f.txt\n@@ -2,3 +2,3 @@\n b\n-c\n+C\n d\n", files: "=== f.txt ===\na\nb\nc\nd\ne\n" },
      { input: "--- a/f.txt\n+++ b/f.txt\n@@ -2,3 +2,3 @@\n b\n-c\n+C\n d\n", files: "=== f.txt ===\nx\ny\nz\n" },
    ],
    run: (o, text) => {
      const { files } = readPatch(text);
      const raw = clean(S(o, "files", ""));
      const contents = new Map<string, string>();
      let cur: string | null = null;
      let buf: string[] = [];
      const flush = () => {
        if (cur !== null) contents.set(cur, buf.length ? `${buf.join("\n")}\n` : "");
      };
      for (const l of raw.split(/\r?\n/)) {
        const m = /^={3,}\s*(.+?)\s*={3,}\s*$/.exec(l);
        if (m) {
          flush();
          cur = m[1];
          buf = [];
        } else if (cur !== null) buf.push(l);
      }
      flush();
      if (contents.size > 0 && raw.endsWith("\n") === false) void 0;
      const lines: string[] = [];
      let bad = 0;
      for (const f of files) {
        const path = o.bool("reverse") ? (f.oldPath ?? f.newPath ?? "") : (f.newPath ?? f.oldPath ?? "");
        const src = o.bool("reverse") ? (f.newPath ?? "") : (f.oldPath ?? "");
        const content = f.status === "added" && !o.bool("reverse") ? null : (contents.get(src) ?? contents.get(path) ?? undefined);
        if (content === undefined) {
          lines.push(`${path}: no content pasted for this file (add a === ${src || path} === section)`);
          bad += 1;
          continue;
        }
        const r = checkApply(f, content, o.bool("reverse"));
        lines.push(`${path}: ${r.hunks.every((h) => h.ok) ? "OK" : "DOES NOT APPLY"}`);
        for (const h of r.hunks) lines.push(`  hunk ${h.hunk}: ${h.message}`);
        if (!r.hunks.every((h) => h.ok)) bad += 1;
        else if (o.bool("showResult", true) && r.result !== undefined)
          lines.push(
            "  result:",
            ...r.result
              .split("\n")
              .slice(0, 60)
              .map((l) => `    ${l}`),
          );
      }
      lines.push(
        "",
        bad === 0
          ? "The patch would apply cleanly to the pasted contents."
          : `${bad} file(s) would fail. Try git apply --3way or --reject, or regenerate the patch against the current files.`,
      );
      return out(lines.join("\n"), "applicability.txt", { failed: bad });
    },
  }),

  "git-patch-to-unified-diff-converter": mk({
    ...base,
    kh: "កម្មវិធីបម្លែង Git Patch ទៅ Unified Diff",
    ov: [
      "Strips the mail envelope from a format-patch (headers, message, diffstat, signature) and leaves the plain diff, either git style or classic ---/+++ style.",
      "ដក envelope សារចេញពី format-patch (header សារ diffstat signature) ហើយទុក diff ធម្មតា បែប git ឬបែប ---/+++ បុរាណ។",
    ],
    opts: [
      IN_PATCH,
      se(
        "style",
        ["git", "classic"],
        "git",
        "git keeps diff --git and index lines, classic keeps only ---/+++ and hunks (for the patch command).",
        "git រក្សា diff --git និង index, classic រក្សាតែ ---/+++ និង hunk (សម្រាប់ពាក្យបញ្ជា patch)។",
      ),
    ],
    s: [{ input: SAMPLE_PATCH_MAIL }, { input: SAMPLE_PATCH_MAIL, style: "classic" }],
    run: (o, text) => {
      const { files } = readPatch(text);
      const classic = S(o, "style", "git") === "classic";
      const body = classic
        ? files
            .map((f) =>
              [
                `--- ${f.oldPath === null ? "/dev/null" : `a/${f.oldPath}`}`,
                `+++ ${f.newPath === null ? "/dev/null" : `b/${f.newPath}`}`,
                ...renderFile({ ...f, header: [] }, true, false).filter(
                  (l) =>
                    !l.startsWith("--- ") &&
                    !l.startsWith("+++ ") &&
                    !l.startsWith("diff --git") &&
                    !l.startsWith("index ") &&
                    !/^(new|deleted) file mode/.test(l),
                ),
              ].join("\n"),
            )
            .join("\n")
        : renderDiff(files, true, true);
      return out(`${body}\n`, "plain.diff", { files: files.length }, "text/x-diff");
    },
  }),

  "unified-diff-to-git-patch-converter": mk({
    ...base,
    kh: "កម្មវិធីបម្លែង Unified Diff ទៅ Git Patch",
    ov: [
      "Converts a classic diff -u / diff -ru output into git style diff --git headers (with new and deleted file detection) and can wrap it in a format-patch mail.",
      "បម្លែងលទ្ធផល diff -u / diff -ru បុរាណទៅជា header diff --git បែប git (រកឃើញឯកសារថ្មី និងលុប) ហើយអាចរុំវាក្នុងសារ format-patch។",
    ],
    opts: [
      inp("Paste the output of diff -u or diff -ru.", "បិទភ្ជាប់លទ្ធផលនៃ diff -u ឬ diff -ru។"),
      nu(
        "strip",
        1,
        0,
        10,
        "Leading path components to remove from every path (like patch -p).",
        "ចំនួនផ្នែកផ្លូវនាំមុខដែលត្រូវដកចេញពីផ្លូវនីមួយៗ (ដូច patch -p)។",
      ),
      se(
        "wrap",
        ["none", "mail"],
        "none",
        "mail adds From, Date and Subject so git am accepts it.",
        "mail បន្ថែម From, Date និង Subject ដើម្បីឲ្យ git am ទទួល។",
      ),
      tx("author", "Dara Sok <dara@example.com>", "Author for the mail wrapper.", "អ្នកនិពន្ធសម្រាប់ការរុំសារ។"),
      tx("subject", "Apply converted diff", "Subject for the mail wrapper.", "ប្រធានបទសម្រាប់ការរុំសារ។"),
    ],
    s: [
      {
        input:
          "diff -u a/one.txt b/one.txt\n--- a/one.txt\t2026-01-01 10:00:00.000000000 +0000\n+++ b/one.txt\t2026-01-02 10:00:00.000000000 +0000\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n",
      },
      {
        input:
          "--- /dev/null\t1970-01-01 00:00:00.000000000 +0000\n+++ new/added.txt\t2026-01-02 10:00:00.000000000 +0000\n@@ -0,0 +1,2 @@\n+x\n+y\n",
        wrap: "mail",
        subject: "Add file",
      },
    ],
    sensitive: true,
    run: (o, text) => {
      const p = readDiff(text);
      const strip = o.int("strip", 1, 0, 10);
      const cut = (path: string | null): string | null => {
        if (path === null) return null;
        const parts = path.split("/");
        return parts.length > strip ? parts.slice(strip).join("/") : parts[parts.length - 1];
      };
      const files = p.files.map((f) => {
        const epoch = (s?: string) => s !== undefined && /^1970-01-01|^1969-12-31/.test(s);
        const oldRaw =
          f.oldPath === null || epoch(f.oldStamp) || (f.hunks[0]?.oldLines === 0 && f.hunks[0].oldStart === 0) ? null : f.oldPath;
        const newRaw = f.newPath === null || epoch(f.newStamp) ? null : f.newPath;
        // paths come as originally written (a/ b/ prefixes were stripped by the parser): re-strip other prefixes with `strip`
        const oldP = cut(
          oldRaw === null
            ? null
            : (
                f.header
                  .find((h) => h.startsWith("--- "))
                  ?.slice(4)
                  .split("\t")[0] ?? oldRaw
              ).replace(/^a\//, "a/"),
        );
        const newP = cut(
          newRaw === null
            ? null
            : (f.header
                .find((h) => h.startsWith("+++ "))
                ?.slice(4)
                .split("\t")[0] ?? newRaw),
        );
        const path = newP ?? oldP ?? "file";
        return {
          ...f,
          oldPath: oldP,
          newPath: newP,
          isGit: true,
          header: [
            `diff --git a/${oldP ?? path} b/${newP ?? path}`,
            ...(oldP === null ? ["new file mode 100644"] : []),
            ...(newP === null ? ["deleted file mode 100644"] : []),
          ],
          status: oldP === null ? ("added" as const) : newP === null ? ("deleted" as const) : f.status,
        };
      });
      const diff = files
        .flatMap((f) => [
          ...f.header,
          `--- ${f.oldPath === null ? "/dev/null" : `a/${f.oldPath}`}`,
          `+++ ${f.newPath === null ? "/dev/null" : `b/${f.newPath}`}`,
          ...f.hunks.flatMap((h) =>
            renderDiff([{ ...f, header: [], hunks: [h], isGit: false, oldPath: "x", newPath: "x" }], true, false)
              .split("\n")
              .slice(2),
          ),
        ])
        .join("\n");
      if (S(o, "wrap", "none") === "none") return out(`${diff}\n`, "converted.patch", { files: files.length }, "text/x-diff");
      // git am rejects a mail with an empty author, so an empty field falls back to a placeholder
      const author =
        S(o, "author", "")
          .replace(/[\r\n]+/g, " ")
          .trim() || "Unknown <unknown@example.com>";
      const subject =
        S(o, "subject", "")
          .replace(/[\r\n]+/g, " ")
          .trim() || "Apply converted diff";
      const mail = [
        `From ${sha1Hex(diff)} Mon Sep 17 00:00:00 2001`,
        `From: ${author}`,
        `Date: ${rfcDate(now())}`,
        `Subject: [PATCH] ${subject}`,
        "",
        "---",
        ...stat(files),
        "",
        diff,
        "-- ",
        "2.43.0",
        "",
      ].join("\n");
      return out(mail, "0001.patch", { files: files.length }, "text/x-diff");
    },
  }),

  "git-patch-sensitive-data-detector": mk({
    ...base,
    kh: "កម្មវិធីរកទិន្នន័យរសើបក្នុង Git Patch",
    ov: [
      "Scans the added lines of a patch for secrets (tokens, keys, passwords, private keys) and flags sensitive file names. Findings show the rule, file, line and a masked value only.",
      "ស្កេនបន្ទាត់ដែលបានបន្ថែមក្នុង patch រក secret (token សោ ពាក្យសម្ងាត់ សោឯកជន) ហើយបង្ហាញឈ្មោះឯកសាររសើប។ លទ្ធផលបង្ហាញតែច្បាប់ ឯកសារ បន្ទាត់ និងតម្លៃដែលបានបិទបាំង។",
    ],
    limPlus: [
      "Heuristic pattern matching: it misses custom or encoded secrets, so an empty result never proves the patch is clean. Values are always masked in the output.",
      "ការផ្គូផ្គងលំនាំតាមបែបស្វែងរក៖ វាខកខានសម្ងាត់ផ្ទាល់ខ្លួន ឬអ៊ិនកូដ ដូច្នេះលទ្ធផលទទេមិនបញ្ជាក់ថា patch ស្អាតទេ។ តម្លៃតែងតែត្រូវបានបិទបាំងក្នុងលទ្ធផល។",
    ],
    opts: [
      IN_PATCH,
      bo(
        "includeContext",
        false,
        "Also scan unchanged context lines and removed lines (secrets that were already there).",
        "ស្កេនបន្ទាត់បរិបទដែលមិនផ្លាស់ប្តូរ និងបន្ទាត់ដែលបានលុបផងដែរ (សម្ងាត់ដែលមានស្រាប់)។",
      ),
    ],
    s: [
      {
        input:
          'diff --git a/config.js b/config.js\n--- a/config.js\n+++ b/config.js\n@@ -1,2 +1,3 @@\n const a = 1;\n+const token = "ghp_abcdefghijklmnopqrstuvwxyz0123456789";\n+const note = "ok";\ndiff --git a/.env b/.env\nnew file mode 100644\n--- /dev/null\n+++ b/.env\n@@ -0,0 +1 @@\n+DB_PASSWORD="s3cr3tValueHere99"\n',
      },
      { input: SAMPLE_DIFF },
    ],
    run: (o, text) => {
      const { mails, files } = readPatch(text);
      const rows: [string, string, number, string, string][] = [];
      for (const f of files) {
        const path = f.newPath ?? f.oldPath ?? "";
        for (const s of SENSITIVE_FILES) if (s.re.test(path)) rows.push([s.severity, path, 0, "sensitive file name", s.why]);
        for (const h of f.hunks) {
          let n = h.newStart - 1;
          for (const l of h.lines) {
            if (l.op !== "-") n += 1;
            if (l.op !== "+" && !o.bool("includeContext")) continue;
            for (const x of scanText(l.text, path)) rows.push([x.severity, path, l.op === "-" ? h.oldStart : n, x.title, x.masked]);
          }
        }
      }
      for (const m of mails)
        for (const x of scanText(m.message, "(commit message)")) rows.push([x.severity, "(commit message)", x.line, x.title, x.masked]);
      const order: Record<string, number> = { high: 0, medium: 1, low: 2 };
      rows.sort((a, b) => order[a[0]] - order[b[0]]);
      const lines =
        rows.length === 0
          ? ["No secrets or sensitive file names found by the built-in rules."]
          : [
              `${rows.length} finding(s)`,
              "",
              table(
                ["Severity", "File", "Line", "Rule", "Masked value"],
                rows.map((r) => [r[0], r[1], r[2] || "-", r[3], r[4]]),
              ),
              "",
              "If a real secret was committed or mailed: revoke it first, then remove it from history (the patch itself is a copy). Never share this patch publicly.",
            ];
      return out(lines.join("\n"), "patch-secrets.txt", { findings: rows.length });
    },
  }),
};

export { section, shellOf, need, splitSections, json };
export type { Opts };
