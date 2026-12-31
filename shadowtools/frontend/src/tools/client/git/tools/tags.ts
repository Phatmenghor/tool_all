import { gitLabel } from "../core/kh-table";
/* Git Tags & Release Tools part 1 (agent A): tag commands, semantic versions and tag analysis. */
import { gitLine, type Shell } from "../core/git-cli";
import { CMDS } from "../core/git-cmds";
import { cmdOptions, runCmd } from "../core/git-gen";
import {
  allLines,
  bo,
  c,
  destructive,
  fail,
  inp,
  line,
  mk,
  need,
  nu,
  out,
  readLines,
  se,
  table,
  tx,
  withRelated,
  type GitTool,
} from "../core/git-common";
import { parseGitDate } from "../core/git-log";
import { checkRefName } from "../core/git-refs";
import {
  BUMPS,
  compareSemver,
  diffKind,
  formatSemver,
  incSemver,
  parseLoose,
  parseRange,
  parseSemver,
  satisfies,
  sortSemver,
  type Bump,
} from "../core/semver";
import { SAMPLE_TAGS, TAG_COMMAND, blocks, duration, parseTagLines, viaCmd } from "../core/a-kit";
import { tagsMoreTools } from "./tags-more";

const R = ["git-tag", "git-cli"];
const SV = ["semver", "git-tag"];
const SH = (o: { choice: <T extends string>(n: string, c: readonly T[], d: T) => T }): Shell =>
  o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
const tagName = (o: Parameters<typeof line>[0], k = "tag", d = "v1.0.0"): string => {
  const v = line(o, k, d, true);
  if (v.startsWith("-")) fail("aOptionStart", { name: k });
  const r = checkRefName(v, { allowOneLevel: true });
  if (!r.ok) fail("aBadRef", { name: k, detail: r.problems[0].en });
  return v;
};

const tagGen = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Git Tag",
  ov: [
    "Builds any git tag command (list, lightweight, annotated, signed, verify, delete) with quoting for bash, PowerShell or cmd; deleting shows a warning, a preview and the hash to note first.",
    "បង្កើតពាក្យបញ្ជា git tag ណាមួយ (list, lightweight, annotated, signed, verify, delete) ដោយដាក់សញ្ញាសម្រង់សម្រាប់ bash, PowerShell ឬ cmd៖ ការលុបបង្ហាញការព្រមាន ការមើលជាមុន និង hash ដែលត្រូវកត់ត្រាជាមុន។",
  ],
  limPlus: ["Deleting is withheld until you tick the confirmation option.", "ការលុបត្រូវបានទុកមិនបង្ហាញរហូតដល់អ្នកធីកជម្រើសបញ្ជាក់។"],
  opts: cmdOptions(CMDS.tag),
  s: [
    { mode: "annotated", tagName: "v1.2.0", message: "Release 1.2.0" },
    { mode: "list", pattern: "v1.*", sort: "-version:refname" },
  ],
  refs: R,
  run: (o) => out(runCmd(CMDS.tag, o), "git-tag.txt"),
});

const nameValidator = mk({
  kind: "parse",
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ឈ្មោះ Git Tag",
  ov: [
    "Validates tag names against the git check-ref-format rules and, optionally, a release convention: semantic version with a v prefix.",
    "ផ្ទៀងផ្ទាត់ឈ្មោះ tag តាមច្បាប់ git check-ref-format និងជាជម្រើសតាមអនុសញ្ញាចេញផ្សាយ៖ ជំនាន់ semantic ជាមួយបុព្វបទ v។",
  ],
  opts: [
    inp("One tag name per line.", "ឈ្មោះ tag មួយក្នុងមួយបន្ទាត់។"),
    bo("requireSemver", false, "Also require vMAJOR.MINOR.PATCH[-pre][+build].", "ទាមទារ vMAJOR.MINOR.PATCH[-pre][+build] ផងដែរ។"),
  ],
  s: [{ input: "v1.2.3\nrelease-2026\nv1.0.0-rc.1" }, { input: "v1..0\nmy tag\n-delete\nv1.2\nok/name", requireSemver: true }],
  refs: [...R, "git-check-ref-format", "semver"],
  run: (o, text) => {
    const res: string[] = [];
    for (const n of allLines(text)
      .map((x) => x.trim())
      .filter(Boolean)) {
      const r = checkRefName(n, { allowOneLevel: true });
      const p = r.problems.map((x) => x.en);
      if (n.startsWith("-")) p.unshift("starts with a dash: Git would read it as an option");
      if (o.bool("requireSemver") && !(/^v/.test(n) && parseSemver(n.slice(1)))) p.push("not vMAJOR.MINOR.PATCH");
      res.push(`${p.length ? gitLabel("INVALID") : gitLabel("OK").padEnd(7)} ${n}`, ...p.map((x) => `        ${x}`));
    }
    return out(res.join("\n"), "git-tag-names.txt");
  },
});

const pushTag = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Tag Push",
  ov: [
    "Generates the command that publishes one tag, all tags or the annotated tags reachable from pushed commits, with a dry run and the warning that --tags sends every local tag.",
    "បង្កើតពាក្យបញ្ជាដែលបោះពុម្ព tag មួយ tag ទាំងអស់ ឬ annotated tag ដែលអាចចូលដល់ពី commit ដែលបាន push ជាមួយ dry run និងការព្រមានថា --tags ផ្ញើគ្រប់ tag មូលដ្ឋាន។",
  ],
  opts: [
    c("remote"),
    tx("tag", "v1.0.0", "Tag name (used by the single mode).", "ឈ្មោះ tag (ប្រើដោយរបៀបទោល)។"),
    se(
      "mode",
      ["single", "all", "follow-tags"],
      "single",
      "single: one tag, all: every local tag, follow-tags: annotated tags on pushed commits.",
      "single៖ tag មួយ all៖ គ្រប់ tag មូលដ្ឋាន follow-tags៖ annotated tag លើ commit ដែលបាន push។",
    ),
    c("shell"),
  ],
  s: [
    { remote: "origin", tag: "v1.2.0", mode: "single" },
    { remote: "origin", mode: "all" },
  ],
  refs: [...R, "git-push"],
  run: (o) => {
    const sh = SH(o);
    const remote = line(o, "remote", "origin", true);
    if (remote.startsWith("-")) fail("aOptionStart", { name: "remote" });
    const m = o.str("mode", "single") ?? "single";
    const g = (...a: string[]) => gitLine(a, sh);
    const L: string[] = [];
    if (m === "single") {
      const t = tagName(o);
      L.push("# Preview", g("push", "--dry-run", remote, `refs/tags/${t}`), "", "# Push one tag", g("push", remote, `refs/tags/${t}`));
    } else if (m === "all")
      L.push(
        "# Local tags the remote does not have yet",
        g("push", "--dry-run", "--tags", remote),
        "",
        "# Push every local tag (including experimental or wrong ones: check the dry run first)",
        g("push", "--tags", remote),
      );
    else
      L.push(
        "# Preview",
        g("push", "--dry-run", "--follow-tags", remote),
        "",
        "# Push the commits and the annotated tags that point at them",
        g("push", "--follow-tags", remote),
        "# git config --global push.followTags true makes this the default",
      );
    return out(L.join("\n"), "git-tag-push.txt");
  },
});

const deleteTag = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Tag Delete",
  ov: [
    "Generates the commands that delete a tag locally, on the remote or both, with a preview, the hash to note for recovery and a warning that others may have fetched it.",
    "បង្កើតពាក្យបញ្ជាលុប tag នៅមូលដ្ឋាន លើ remote ឬទាំងពីរ ជាមួយការមើលជាមុន hash ដែលត្រូវកត់ត្រាសម្រាប់ស្តារ និងការព្រមានថាអ្នកដទៃអាចបាន fetch វារួចហើយ។",
  ],
  limPlus: ["The delete commands are withheld until you tick the confirmation option.", "ពាក្យបញ្ជាលុបត្រូវបានទុកមិនបង្ហាញរហូតដល់អ្នកធីកជម្រើសបញ្ជាក់។"],
  opts: [
    tx("tag", "v1.0.0-bad", "Tag to delete.", "tag ដែលត្រូវលុប។"),
    c("remote"),
    se("where", ["local", "remote", "both"], "both", "Where to delete the tag.", "កន្លែងលុប tag។"),
    c("confirm"),
    c("shell"),
  ],
  s: [
    { tag: "v1.0.0-bad", where: "local" },
    { tag: "v1.0.0-bad", remote: "origin", where: "both", confirm: true },
  ],
  refs: [...R, "git-push"],
  run: (o) => {
    const sh = SH(o);
    const t = tagName(o);
    const remote = line(o, "remote", "origin", true);
    if (remote.startsWith("-")) fail("aOptionStart", { name: "remote" });
    const where = o.str("where", "both") ?? "both";
    const g = (...a: string[]) => gitLine(a, sh);
    const cmd: string[] = [];
    if (where !== "remote") cmd.push(g("tag", "--delete", t));
    if (where !== "local") cmd.push(g("push", "--delete", remote, `refs/tags/${t}`));
    return out(
      destructive({
        warn: `Deleting tag ${t} ${where === "local" ? "locally" : where === "remote" ? `on ${remote}` : `locally and on ${remote}`}. Anyone who already fetched it keeps it until they delete it too; releases, packages and CI that point at the tag may break.`,
        preview: [g("tag", "--list", t), g("show", "--no-patch", t), g("ls-remote", "--tags", remote, `refs/tags/${t}`)],
        backup: [g("rev-parse", `refs/tags/${t}`), g("for-each-ref", `refs/tags/${t}`, "--format=%(objectname) %(objecttype)")],
        command: cmd,
        confirm: o.bool("confirm"),
        recover: `git tag ${t} <hash noted above>${where === "local" ? "" : ` and git push ${remote} refs/tags/${t}`}`,
      }),
      "git-tag-delete.txt",
    );
  },
});

const tagCompare = mk({
  kind: "parse",
  kh: "ឧបករណ៍ប្រៀបធៀប Git Tag",
  ov: [
    "Compares two tag lists (names or git show-ref --tags): tags only on one side and, when hashes are given, tags that point at different commits.",
    "ប្រៀបធៀបបញ្ជី tag ពីរ (ឈ្មោះ ឬ git show-ref --tags)៖ tag តែម្ខាង និងនៅពេលមាន hash tag ដែលចង្អុលទៅ commit ខុសគ្នា។",
  ],
  opts: [inp("Two tag lists separated by a line with only ---.", "បញ្ជី tag ពីរបំបែកដោយបន្ទាត់ដែលមានតែ ---។")],
  s: [
    { input: "v1.0.0\nv1.1.0\nv1.2.0\n---\nv1.0.0\nv1.1.0\nv2.0.0" },
    {
      input: `${"a".repeat(40)} refs/tags/v1\n${"b".repeat(40)} refs/tags/v2\n---\n${"a".repeat(40)} refs/tags/v1\n${"c".repeat(40)} refs/tags/v2`,
    },
  ],
  refs: R,
  run: (_o, text) => {
    const [a, b] = blocks(need(text)).map((x) => new Map(parseTagLines(x).map((t) => [t.name, t.hash])));
    const onlyA = [...a.keys()].filter((k) => !b.has(k)).sort();
    const onlyB = [...b.keys()].filter((k) => !a.has(k)).sort();
    const moved = [...a.keys()].filter((k) => b.has(k) && a.get(k) && b.get(k) && a.get(k) !== b.get(k));
    return out(
      [
        `Only in list 1 (${onlyA.length}): ${onlyA.join(", ") || "-"}`,
        `Only in list 2 (${onlyB.length}): ${onlyB.join(", ") || "-"}`,
        `Moved: same name, different commit (${moved.length}): ${moved.join(", ") || "-"}`,
        `Common: ${[...a.keys()].filter((k) => b.has(k)).length}`,
      ].join("\n"),
      "git-tag-compare.txt",
    );
  },
});

const historyViewer = mk({
  kind: "parse",
  kh: "ឧបករណ៍មើលប្រវត្តិ Git Tag",
  ov: [
    "Shows tags in time order with the gap since the previous tag, their type (annotated or lightweight) and subject. Use the command shown in the limits to produce the input.",
    "បង្ហាញ tag តាមលំដាប់ពេលវេលាជាមួយគម្លាតពី tag មុន ប្រភេទ (annotated ឬ lightweight) និងប្រធានបទ។ ប្រើពាក្យបញ្ជាដែលបង្ហាញក្នុងដែនកំណត់ដើម្បីបង្កើតធាតុចូល។",
  ],
  limPlus: [`Input command: ${TAG_COMMAND}`, `ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ ${TAG_COMMAND}`],
  opts: [
    inp(
      "Output of the for-each-ref command (name|date|type|subject per line).",
      "លទ្ធផលនៃពាក្យបញ្ជា for-each-ref (name|date|type|subject មួយក្នុងមួយបន្ទាត់)។",
    ),
    bo("newestFirst", false, "Newest tag first.", "tag ថ្មីបំផុតមុន។"),
  ],
  s: [{ input: SAMPLE_TAGS }, { input: SAMPLE_TAGS, newestFirst: true }],
  refs: R,
  run: (o, text) => {
    const tags = parseTagLines(text);
    const dated = tags.filter((t) => t.date).sort((a, b) => a.date!.ms - b.date!.ms);
    if (!dated.length) fail("aNothing", { expected: "tags with dates" });
    const rows = dated.map((t, i) => [
      t.name,
      `${t.date!.y}-${String(t.date!.mo).padStart(2, "0")}-${String(t.date!.d).padStart(2, "0")}`,
      i ? duration(t.date!.ms - dated[i - 1].date!.ms) : "-",
      t.type === "tag" ? "annotated" : t.type === "commit" ? "lightweight" : t.type || "-",
      t.subject || "-",
    ]);
    if (o.bool("newestFirst")) rows.reverse();
    return out(
      `${table(["tag", "date", "since previous", "type", "subject"], rows)}\n\n${dated.length} tags, span ${duration(dated[dated.length - 1].date!.ms - dated[0].date!.ms)}.`,
      "git-tag-history.txt",
    );
  },
});

const metadata = mk({
  kind: "parse",
  kh: "ឧបករណ៍ពិនិត្យ Metadata របស់ Git Tag",
  ov: [
    "Reads git cat-file -p <tag> or git show <tag> output and lists the tagged object, type, tagger, date, message and whether a PGP or SSH signature block is present (the signature is not verified here).",
    "អានលទ្ធផល git cat-file -p <tag> ឬ git show <tag> ហើយរាយ object ដែលបាន tag ប្រភេទ អ្នក tag កាលបរិច្ឆេទ សារ និងថាតើមានប្លុកហត្ថលេខា PGP ឬ SSH (ហត្ថលេខាមិនត្រូវបានផ្ទៀងផ្ទាត់នៅទីនេះទេ)។",
  ],
  opts: [inp("Output of git cat-file -p <tag> or git show <tag>.", "លទ្ធផលនៃ git cat-file -p <tag> ឬ git show <tag>។")],
  s: [
    {
      input: `object ${"a".repeat(40)}\ntype commit\ntag v1.2.0\ntagger Ada Lovelace <ada@example.com> 1768471200 +0200\n\nRelease 1.2.0\n\nNotes here.`,
    },
    {
      input:
        "tag v2.0.0\nTagger: Grace Hopper <grace@example.com>\nDate:   Thu Jan 15 10:00:00 2026 +0200\n\nRelease 2.0.0\n-----BEGIN PGP SIGNATURE-----\nabc\n-----END PGP SIGNATURE-----\n\ncommit 1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d\nAuthor: Grace <g@example.com>",
    },
  ],
  refs: [...R, "git-cat-file", "git-signing"],
  run: (_o, text) => {
    const t = need(text);
    const get = (re: RegExp) => re.exec(t)?.[1]?.trim() ?? "";
    const tagger = get(/^tagger (.*)$/m) || get(/^Tagger: (.*)$/m);
    const ts = /<[^>]*>\s+(\d+)\s+([+-]\d{4})$/.exec(tagger);
    const date = ts ? parseGitDate(`${ts[1]} ${ts[2]}`) : parseGitDate(get(/^Date:\s+(.*)$/m));
    const signed = /-----BEGIN (PGP|SSH) SIGNATURE-----/.exec(t);
    const msgStart = t.indexOf("\n\n");
    const msg =
      msgStart >= 0
        ? t
            .slice(msgStart + 2)
            .split(/-----BEGIN (?:PGP|SSH) SIGNATURE-----/)[0]
            .split(/\ncommit [0-9a-f]{7,}/)[0]
            .trim()
        : "";
    if (!tagger && !get(/^tag (.*)$/m) && !get(/^object (.*)$/m))
      fail("aNothing", { expected: "git cat-file -p <tag> or git show <tag> output" });
    const rows: [string, string][] = [
      ["tag", get(/^tag (.*)$/m) || "(not shown)"],
      ["object", get(/^object ([0-9a-f]+)/m) || get(/^commit ([0-9a-f]+)/m) || "(not shown)"],
      ["object type", get(/^type (.*)$/m) || "(not shown)"],
      ["tagger", tagger.replace(/\s+\d+\s+[+-]\d{4}$/, "") || "(none: lightweight tags have no tagger)"],
      [
        "date",
        date
          ? `${date.y}-${String(date.mo).padStart(2, "0")}-${String(date.d).padStart(2, "0")} ${String(date.h).padStart(2, "0")}:${String(date.mi).padStart(2, "0")} (UTC${date.offset >= 0 ? "+" : "-"}${String(Math.floor(Math.abs(date.offset) / 60)).padStart(2, "0")}:${String(Math.abs(date.offset) % 60).padStart(2, "0")})`
          : "(none)",
      ],
      ["signature block", signed ? `${signed[1]} (present, not verified: run git tag --verify)` : "none"],
      ["message", msg.split("\n")[0] || "(empty)"],
    ];
    const w = Math.max(...rows.map(([k]) => k.length));
    return out(rows.map(([k, v]) => `${k.padEnd(w)} : ${v}`).join("\n"), "git-tag-metadata.txt");
  },
});

const versionAnalyzer = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគជំនាន់ Git Tag",
  ov: [
    "Classifies tags as semantic versions or other names, finds the latest stable and pre-release versions, the bump between consecutive releases and gaps or duplicates in the sequence.",
    "ចាត់ថ្នាក់ tag ជាជំនាន់ semantic ឬឈ្មោះផ្សេង រកជំនាន់ស្ថិរភាពចុងក្រោយ និងជំនាន់ pre-release ការកើនរវាងការចេញផ្សាយបន្តបន្ទាប់ និងចន្លោះ ឬស្ទួនក្នុងលំដាប់។",
  ],
  opts: [
    inp(
      "Tag names, one per line (v prefix allowed), or git for-each-ref output.",
      "ឈ្មោះ tag មួយក្នុងមួយបន្ទាត់ (អនុញ្ញាតបុព្វបទ v) ឬលទ្ធផល git for-each-ref។",
    ),
  ],
  s: [
    { input: "v1.0.0\nv1.0.1\nv1.1.0-rc.1\nv1.1.0\nv2.0.0\nnightly-20260113\nbuild-42" },
    { input: "1.0.0\n1.2.0\n1.2.0\n3.0.0-beta.1\nrelease" },
  ],
  refs: [...SV],
  run: (_o, text) => {
    const tags = parseTagLines(text).map((t) => ({ t, v: parseLoose(t.name) }));
    const sem = tags.filter((x) => x.v);
    const other = tags.filter((x) => !x.v).map((x) => x.t.name);
    const sorted = sortSemver(sem.map((x) => x.v!));
    const stable = sorted.filter((v) => !v.pre.length);
    const L = [
      `Tags: ${tags.length}  semantic: ${sem.length}  other: ${other.length}${other.length ? ` (${other.join(", ")})` : ""}`,
      `Latest stable      : ${stable.length ? formatSemver(stable[stable.length - 1]) : "-"}`,
      `Latest pre-release : ${sorted.filter((v) => v.pre.length).pop() ? formatSemver(sorted.filter((v) => v.pre.length).pop()!) : "-"}`,
      `Highest overall    : ${sorted.length ? formatSemver(sorted[sorted.length - 1]) : "-"}`,
    ];
    const names = sem.map((x) => formatSemver(x.v!, false));
    const dup = names.filter((n, i) => names.indexOf(n) !== i);
    if (dup.length) L.push(`Duplicates (same version, different tag names): ${[...new Set(dup)].join(", ")}`);
    L.push("", "Steps between consecutive versions:");
    for (let i = 1; i < sorted.length; i += 1) {
      const k = diffKind(sorted[i - 1], sorted[i]);
      const a = sorted[i - 1];
      const b = sorted[i];
      const gap =
        k === "minor" && b.minor - a.minor > 1
          ? ` (skips ${b.minor - a.minor - 1} minor)`
          : k === "patch" && b.patch - a.patch > 1
            ? ` (skips ${b.patch - a.patch - 1} patch)`
            : k === "major" && b.major - a.major > 1
              ? ` (skips ${b.major - a.major - 1} major)`
              : "";
      L.push(`  ${formatSemver(a, false)} -> ${formatSemver(b, false)}  ${k}${gap}`);
    }
    return out(L.join("\n"), "git-tag-versions.txt");
  },
});

// ------------------------------------------------------------------------------------------------- semantic versions
const verGen = mk({
  kind: "calc",
  kh: "ឧបករណ៍បង្កើតជំនាន់ Semantic",
  ov: [
    "Builds a semantic version from its parts (major, minor, patch, pre-release, build metadata), checks it against the semver 2.0.0 grammar and shows its tag name.",
    "បង្កើតជំនាន់ semantic ពីផ្នែករបស់វា (major, minor, patch, pre-release, build metadata) ពិនិត្យតាមវេយ្យាករណ៍ semver 2.0.0 និងបង្ហាញឈ្មោះ tag របស់វា។",
  ],
  opts: [
    nu("major", 1, 0, 999999999, "Major.", "Major។"),
    nu("minor", 0, 0, 999999999, "Minor.", "Minor។"),
    nu("patch", 0, 0, 999999999, "Patch.", "Patch។"),
    tx("pre", "", "Pre-release identifiers, for example rc.1 or beta.2.", "អត្តសញ្ញាណ pre-release ឧទាហរណ៍ rc.1 ឬ beta.2។"),
    tx("build", "", "Build metadata, for example 20260115 or sha.5114f85.", "build metadata ឧទាហរណ៍ 20260115 ឬ sha.5114f85។"),
    tx("prefix", "v", "Tag prefix.", "បុព្វបទ tag។"),
  ],
  s: [
    { major: 1, minor: 4, patch: 2 },
    { major: 2, minor: 0, patch: 0, pre: "rc.1", build: "build.5" },
  ],
  refs: SV,
  run: (o) => {
    const v = `${o.int("major", 1, 0)}.${o.int("minor", 0, 0)}.${o.int("patch", 0, 0)}${line(o, "pre") ? `-${line(o, "pre")}` : ""}${line(o, "build") ? `+${line(o, "build")}` : ""}`;
    const p = parseSemver(v);
    if (!p) fail("aBadVersion", { value: v });
    return out(
      [
        `Version : ${v}`,
        `Tag     : ${line(o, "prefix", "v")}${v}`,
        `Stable  : ${p.pre.length ? "no (pre-release: sorts before " + formatSemver({ ...p, pre: [], build: [] }, false) + ")" : "yes"}`,
        "Build metadata is ignored when versions are compared (semver 2.0.0, rule 10).",
      ].join("\n"),
      "semver.txt",
    );
  },
});

const verValidator = mk({
  kind: "parse",
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ជំនាន់ Semantic",
  ov: [
    "Validates versions against the official semver 2.0.0 grammar and names the reason when one fails (leading zeros, missing part, bad identifier). A leading v is reported but not accepted as valid.",
    "ផ្ទៀងផ្ទាត់ជំនាន់តាមវេយ្យាករណ៍ semver 2.0.0 ផ្លូវការ ហើយប្រាប់មូលហេតុពេលបរាជ័យ (សូន្យនាំមុខ ខ្វះផ្នែក អត្តសញ្ញាណមិនត្រឹមត្រូវ)។ v នាំមុខត្រូវបានរាយការណ៍ ប៉ុន្តែមិនទទួលជាត្រឹមត្រូវទេ។",
  ],
  opts: [inp("One version per line.", "ជំនាន់មួយក្នុងមួយបន្ទាត់។")],
  s: [{ input: "1.2.3\n1.0.0-rc.1+build.5\n2.0.0-alpha" }, { input: "1.2\n01.2.3\nv1.2.3\n1.2.3-01\n1.2.3.4\n" }],
  refs: SV,
  run: (_o, text) => {
    const res: string[] = [];
    for (const l of allLines(text)
      .map((x) => x.trim())
      .filter(Boolean)) {
      if (parseSemver(l)) res.push(`${gitLabel("OK").padEnd(7)} ${l}`);
      else {
        const why = /^[vV]/.test(l)
          ? "leading v is not part of the version (use it only in the tag name)"
          : l.split(/[-+]/)[0].split(".").length !== 3
            ? "needs exactly MAJOR.MINOR.PATCH"
            : /(^|\.)0\d/.test(l.split(/[-+]/)[0])
              ? "numeric parts must not have leading zeros"
              : /-.*(^|\.)0\d+(\.|$|\+)/.test(l)
                ? "numeric pre-release identifiers must not have leading zeros"
                : "invalid character or empty identifier";
        res.push(`${gitLabel("INVALID")} ${l}  (${why})`);
      }
    }
    return out(res.join("\n"), "semver-validate.txt");
  },
});

const verCompare = mk({
  kind: "parse",
  kh: "ឧបករណ៍ប្រៀបធៀបជំនាន់ Semantic",
  ov: [
    "Compares versions two at a time using the semver 2.0.0 precedence rules (pre-release lower than release, numeric identifiers as numbers, build metadata ignored). One pair per line.",
    "ប្រៀបធៀបជំនាន់ម្តងពីរតាមច្បាប់អាទិភាព semver 2.0.0 (pre-release ទាបជាង release អត្តសញ្ញាណលេខជាលេខ build metadata មិនគិត)។ មួយគូក្នុងមួយបន្ទាត់។",
  ],
  opts: [inp("Pairs such as: 1.0.0 1.0.1 (separated by space, comma or a vs b).", "គូដូចជា៖ 1.0.0 1.0.1 (បំបែកដោយចន្លោះ ក្បៀស ឬ a vs b)។")],
  s: [{ input: "1.0.0 1.0.1\n1.0.0-rc.1 1.0.0\n1.10.0 1.9.0" }, { input: "1.0.0+a 1.0.0+b\n2.0.0-alpha.beta 2.0.0-alpha.1\nfoo 1.0.0" }],
  refs: SV,
  run: (_o, text) =>
    out(
      readLines(text)
        .map((l) => {
          const [a, b] = l.split(/\s*(?:,|\s|vs)\s*/).filter(Boolean);
          const x = parseLoose(a ?? "");
          const y = parseLoose(b ?? "");
          if (!x || !y) return `ERROR ${l}  (not two valid versions)`;
          const r = compareSemver(x, y);
          return `${a} ${r === 0 ? "==" : r < 0 ? "<" : ">"} ${b}${r === 0 && formatSemver(x) !== formatSemver(y) ? "  (equal precedence; only build metadata differs)" : ""}`;
        })
        .join("\n"),
      "semver-compare.txt",
    ),
});

const verSort = mk({
  kind: "parse",
  kh: "ឧបករណ៍តម្រៀបជំនាន់ Semantic",
  ov: [
    "Sorts versions by semver precedence (not alphabetically: 1.10.0 comes after 1.9.0) ascending or descending, lists the invalid lines separately and can drop duplicates.",
    "តម្រៀបជំនាន់តាមអាទិភាព semver (មិនមែនតាមអក្ខរក្រម៖ 1.10.0 មកក្រោយ 1.9.0) ឡើង ឬចុះ រាយបន្ទាត់មិនត្រឹមត្រូវដោយឡែក និងអាចលុបស្ទួន។",
  ],
  opts: [
    inp("One version (or tag) per line.", "ជំនាន់ (ឬ tag) មួយក្នុងមួយបន្ទាត់។"),
    se("order", ["ascending", "descending"], "ascending", "Sort order.", "លំដាប់តម្រៀប។"),
    bo("unique", false, "Remove duplicates.", "លុបស្ទួន។"),
  ],
  s: [
    { input: "1.10.0\n1.9.0\n1.0.0-rc.1\n1.0.0\n2.0.0-beta" },
    { input: "v2.0.0\nv1.5.0\nnot-a-version\nv1.5.0", order: "descending", unique: true },
  ],
  refs: SV,
  run: (o, text) => {
    const items = readLines(text).map((l) => ({ l, v: parseLoose(l) }));
    let ok = items.filter((x) => x.v);
    let sorted = sortSemver(
      ok.map((x) => x.v!),
      o.str("order", "ascending") === "descending",
    );
    const labelOf = new Map(ok.map((x) => [formatSemver(x.v!), x.l]));
    if (o.bool("unique")) sorted = sorted.filter((v, i) => i === 0 || formatSemver(v, false) !== formatSemver(sorted[i - 1], false));
    ok = [];
    const res = sorted.map((v) => labelOf.get(formatSemver(v)) ?? formatSemver(v));
    const bad = items.filter((x) => !x.v).map((x) => x.l);
    return out(
      [...res, ...(bad.length ? ["", `Not valid versions (${bad.length}): ${bad.join(", ")}`] : [])].join("\n"),
      "semver-sorted.txt",
    );
  },
});

const verInc = mk({
  kind: "calc",
  kh: "ឧបករណ៍គណនាការកើនជំនាន់ Semantic",
  ov: [
    "Computes the next version for a major, minor, patch or pre-release bump with the same rules as npm version, and shows what each bump would give.",
    "គណនាជំនាន់បន្ទាប់សម្រាប់ការកើន major, minor, patch ឬ pre-release តាមច្បាប់ដូច npm version និងបង្ហាញអ្វីដែលការកើននីមួយៗនឹងផ្តល់។",
  ],
  opts: [
    tx("version", "1.4.2", "Current version.", "ជំនាន់បច្ចុប្បន្ន។"),
    se("bump", BUMPS, "minor", "Kind of bump.", "ប្រភេទនៃការកើន។"),
    tx("identifier", "rc", "Pre-release identifier for the pre* bumps.", "អត្តសញ្ញាណ pre-release សម្រាប់ការកើន pre*។"),
  ],
  s: [
    { version: "1.4.2", bump: "minor" },
    { version: "2.0.0-rc.1", bump: "prerelease", identifier: "rc" },
  ],
  refs: SV,
  run: (o) => {
    const v = parseLoose(line(o, "version", "", true));
    if (!v) fail("aBadVersion", { value: line(o, "version") });
    const id = line(o, "identifier", "rc");
    if (id && !/^[0-9A-Za-z-]+$/.test(id)) fail("aBadValue", { name: "identifier" });
    const b = o.choice<Bump>("bump", BUMPS, "minor");
    return out(
      [
        `Current : ${formatSemver(v)}`,
        `${b.padEnd(10)}: ${formatSemver(incSemver(v, b, id))}`,
        "",
        "All bumps:",
        ...BUMPS.map((x) => `  ${x.padEnd(10)} ${formatSemver(incSemver(v, x, id))}`),
      ].join("\n"),
      "semver-increment.txt",
    );
  },
});

const verRange = mk({
  kind: "parse",
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ជួរជំនាន់ Semantic",
  ov: [
    "Validates an npm-style version range (^, ~, x, hyphen, comparators, ||) and tests candidate versions against it, with the pre-release rule of npm.",
    "ផ្ទៀងផ្ទាត់ជួរជំនាន់បែប npm (^, ~, x, hyphen, comparator, ||) ហើយសាកល្បងជំនាន់បេក្ខជនតាមវា ជាមួយច្បាប់ pre-release របស់ npm។",
  ],
  limPlus: [
    "Follows the npm range grammar, not a Git feature; other package managers differ in details.",
    "ធ្វើតាមវេយ្យាករណ៍ជួររបស់ npm មិនមែនមុខងារ Git ទេ អ្នកគ្រប់គ្រងកញ្ចប់ផ្សេងខុសគ្នាក្នុងលម្អិត។",
  ],
  opts: [
    inp("Candidate versions, one per line.", "ជំនាន់បេក្ខជន មួយក្នុងមួយបន្ទាត់។"),
    tx("range", "^1.2.0", "The range, for example ^1.2.0, ~2.3, >=1.0.0 <2.0.0 || 3.x.", "ជួរ ឧទាហរណ៍ ^1.2.0, ~2.3, >=1.0.0 <2.0.0 || 3.x។"),
  ],
  s: [
    { input: "1.2.0\n1.9.9\n2.0.0\n1.3.0-beta.1", range: "^1.2.0" },
    { input: "0.2.5\n0.3.0\n1.0.0", range: "^0.2.3 || >=1.0.0" },
  ],
  refs: SV,
  run: (o, text) => {
    const r = line(o, "range", "", true);
    const p = parseRange(r);
    if (p.error) fail("aBadRange", { value: r, detail: p.error });
    return out(
      [
        `Range "${r}" is valid (${p.sets.length} alternative${p.sets.length === 1 ? "" : "s"}).`,
        "",
        ...readLines(text).map((l) => {
          const v = parseLoose(l);
          return v ? `${satisfies(v, p.sets) ? "MATCH   " : "no match"} ${l}` : `INVALID  ${l}`;
        }),
      ].join("\n"),
      "semver-range.txt",
    );
  },
});

const tools: Record<string, GitTool> = {
  "git-tag-generator": tagGen,
  "git-tag-name-validator": nameValidator,
  "git-lightweight-tag-generator": viaCmd({
    sub: "tag",
    mode: "lightweight",
    kh: "ឧបករណ៍បង្កើត Git Tag បែប Lightweight",
    ov: [
      "Generates a lightweight tag (just a name for a commit, no author or message).",
      "បង្កើត lightweight tag (គ្រាន់តែជាឈ្មោះសម្រាប់ commit គ្មានអ្នកនិពន្ធ ឬសារ)។",
    ],
    s: [{ tagName: "build-42" }, { tagName: "v1.0.0-rc.1", revision: "HEAD~2" }],
  }),
  "git-annotated-tag-generator": viaCmd({
    sub: "tag",
    mode: "annotated",
    kh: "ឧបករណ៍បង្កើត Git Tag បែប Annotated",
    ov: [
      "Generates an annotated tag with a message; paragraphs become separate -m values. Use it for releases.",
      "បង្កើត annotated tag ជាមួយសារ៖ កថាខណ្ឌក្លាយជាតម្លៃ -m ដាច់ដោយឡែក។ ប្រើវាសម្រាប់ការចេញផ្សាយ។",
    ],
    s: [
      { tagName: "v1.2.0", message: "Release 1.2.0" },
      { tagName: "v2.0.0", revision: "main", message: "Release 2.0.0\n\nBreaking: see the changelog." },
    ],
  }),
  "git-signed-tag-generator": viaCmd({
    sub: "tag",
    mode: "signed",
    kh: "ឧបករណ៍បង្កើត Git Tag ដែលមានហត្ថលេខា",
    ov: [
      "Generates a signed tag (--sign) and the setup commands for a GPG or SSH signing key, plus how to verify it.",
      "បង្កើត signed tag (--sign) និងពាក្យបញ្ជារៀបចំកូនសោចុះហត្ថលេខា GPG ឬ SSH ព្រមទាំងវិធីផ្ទៀងផ្ទាត់វា។",
    ],
    s: [
      { tagName: "v1.2.0", message: "Release 1.2.0" },
      { tagName: "v2.0.0", revision: "main", message: "Release 2.0.0" },
    ],
    post: (t) =>
      `${t}\n\n# Signing setup (once). GPG:\n# git config --global user.signingkey <KEYID>\n# SSH signing (Git 2.34+):\n# git config --global gpg.format ssh\n# git config --global user.signingkey ~/.ssh/id_ed25519.pub\n# Verify: git tag --verify <tag>`,
  }),
  "git-tag-push-command-generator": pushTag,
  "git-tag-delete-command-generator": deleteTag,
  "git-tag-comparison": tagCompare,
  "git-tag-history-viewer": historyViewer,
  "git-tag-metadata-inspector": metadata,
  "git-tag-version-analyzer": versionAnalyzer,
  "semantic-version-generator": verGen,
  "semantic-version-validator": verValidator,
  "semantic-version-comparator": verCompare,
  "semantic-version-sorter": verSort,
  "semantic-version-increment-calculator": verInc,
  "semantic-version-range-validator": verRange,
  ...tagsMoreTools,
};

export const tagTools: Record<string, GitTool> = withRelated(tools);
