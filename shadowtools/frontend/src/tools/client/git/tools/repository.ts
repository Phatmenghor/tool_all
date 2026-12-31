import { isKhPage } from "../core/spec";
/* Git Repository Tools part 1 (agent A): configuration, inspection, structure, size, health, history and file inventory of pasted output. */
import { gitLine, type Shell } from "../core/git-cli";
import {
  allLines,
  bo,
  c,
  fail,
  inp,
  json,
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
import { humanBytes, parseCountObjects, parseStatus } from "../core/git-log";
import { SAMPLE_COUNT_OBJECTS, SAMPLE_LOG, SAMPLE_LS_FILES, SAMPLE_LSTREE } from "../core/a-samples";
import { authorKey, bar, csvLine, fixed, groupCount, logTool, mean, median, sortedDesc, dayKey } from "../core/a-kit";
import { repositoryMoreTools } from "./repository-more";

const R = ["git-init", "git-config", "git-cli"];
const SH = (o: { choice: <T extends string>(n: string, c: readonly T[], d: T) => T }): Shell =>
  o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
const g = (sh: Shell, ...a: string[]): string => gitLine(a, sh);
const oneLine = (o: Parameters<typeof line>[0], k: string, d = "", req = false): string => line(o, k, d, req);

const config = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការកំណត់ Git Repository",
  ov: [
    "Generates a sensible git configuration for one repository or for your user: identity, default branch, line endings, pull and push behaviour, editor, merge style and useful aliases.",
    "បង្កើតការកំណត់ git សមរម្យសម្រាប់ repository មួយ ឬអ្នកប្រើរបស់អ្នក៖ អត្តសញ្ញាណ branch លំនាំដើម ចុងបន្ទាត់ ឥរិយាបថ pull និង push កម្មវិធីកែ រចនាប័ទ្ម merge និង alias មានប្រយោជន៍។",
  ],
  opts: [
    tx("name", "Ada Lovelace", "Your name (user.name).", "ឈ្មោះរបស់អ្នក (user.name)។"),
    tx("email", "ada@example.com", "Your email (user.email).", "អ៊ីមែលរបស់អ្នក (user.email)។"),
    se("scope", ["local", "global"], "local", "Where to store the settings.", "កន្លែងរក្សាទុកការកំណត់។"),
    se(
      "lineEndings",
      ["auto", "input", "false"],
      "input",
      "core.autocrlf: input (Linux, macOS), true (Windows) or false. 'auto' picks input.",
      "core.autocrlf៖ input (Linux, macOS), true (Windows) ឬ false។",
    ),
    tx("editor", "", "core.editor, for example 'code --wait'; empty = leave out.", "core.editor ឧទាហរណ៍ 'code --wait' ទទេ = មិនដាក់។"),
    bo("aliases", true, "Add a few safe aliases (st, lg, co).", "បន្ថែម alias សុវត្ថិភាពមួយចំនួន (st, lg, co)។"),
    c("shell"),
  ],
  s: [
    { name: "Ada Lovelace", email: "ada@example.com" },
    { name: "Grace Hopper", email: "grace@example.org", scope: "global", lineEndings: "false", editor: "code --wait", aliases: false },
  ],
  refs: R,
  run: (o) => {
    const sh = SH(o);
    const sc = `--${o.str("scope", "local")}`;
    const email = oneLine(o, "email", "", true);
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) fail("aBadValue", { name: "email" });
    const set = (k: string, v: string) => g(sh, "config", sc, k, v);
    const L = [
      set("user.name", oneLine(o, "name", "", true)),
      set("user.email", email),
      set("init.defaultBranch", "main"),
      set("core.autocrlf", o.str("lineEndings", "input") === "auto" ? "input" : (o.str("lineEndings", "input") ?? "input")),
      set("pull.ff", "only"),
      set("push.autoSetupRemote", "true"),
      set("fetch.prune", "true"),
      set("merge.conflictstyle", "zdiff3"),
      set("rerere.enabled", "true"),
    ];
    if (oneLine(o, "editor")) L.push(set("core.editor", oneLine(o, "editor")));
    if (o.bool("aliases", true))
      L.push(
        set("alias.st", "status --short --branch"),
        set("alias.lg", "log --oneline --graph --decorate --all"),
        set("alias.co", "switch"),
      );
    return out(
      [
        ...L,
        "",
        "# Check",
        g(sh, "config", sc, "--list", "--show-origin"),
        "# merge.conflictstyle zdiff3 needs Git 2.35; push.autoSetupRemote needs 2.37.",
      ].join("\n"),
      "git-config.txt",
    );
  },
});

const inspector = mk({
  kind: "parse",
  kh: "ឧបករណ៍ពិនិត្យ Git Repository",
  ov: [
    "Reads git status --short --branch output and summarises the repository state: branch, upstream, ahead and behind, staged, unstaged, untracked and conflicted files, with the next suggested command.",
    "អានលទ្ធផល git status --short --branch ហើយសង្ខេបស្ថានភាព repository៖ branch upstream នៅមុខ និងក្រោយ ឯកសារ staged unstaged untracked និង conflict ជាមួយពាក្យបញ្ជាបន្ទាប់ដែលបានណែនាំ។",
  ],
  limPlus: ["Input command: git status --short --branch", "ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ git status --short --branch"],
  opts: [inp("Output of git status --short --branch.", "លទ្ធផលនៃ git status --short --branch។")],
  s: [
    { input: "## main...origin/main [ahead 2, behind 1]\n M src/a.ts\nM  src/b.ts\n?? notes.txt" },
    { input: "## feature/x\nUU src/conflict.ts\n" },
  ],
  sensitive: true,
  refs: [...R, "git-status"],
  run: (_o, text) => {
    const s = parseStatus(allLines(text));
    const km = isKhPage();
    const next = s.conflicted
      ? km
        ? "ដោះស្រាយការប៉ះទង្គិច ប្រើ git add លើឯកសារ រួចបន្ត merge ឬ rebase"
        : "resolve the conflicts, git add the files, then continue the merge or rebase"
      : s.behind && s.ahead
        ? km
          ? "សាខាបែកគ្នា៖ git pull --rebase (ឬ merge) រួច git push"
          : "diverged: git pull --rebase (or merge), then git push"
        : s.behind
          ? "git pull --ff-only"
          : s.ahead
            ? "git push"
            : s.staged
              ? "git commit"
              : s.unstaged || s.untracked
                ? km
                  ? "git add រួច git commit"
                  : "git add, then git commit"
                : km
                  ? "គ្មានអ្វីត្រូវធ្វើ"
                  : "nothing to do";
    return out(
      (km
        ? [
            `សាខា៖ ${s.branch || "(មិនស្គាល់)"}${s.upstream ? `  សាខាដើម៖ ${s.upstream}` : "  (គ្មានសាខាដើម)"}${s.detached ? "  HEAD ផ្ដាច់ពីសាខា" : ""}${s.gone ? "  (សាខាដើមលែងមាន)" : ""}`,
            `នាំមុខ ${s.ahead} នៅក្រោយ ${s.behind}`,
            `បានត្រៀម ${s.staged} មិនទាន់ត្រៀម ${s.unstaged} មិនបានតាមដាន ${s.untracked} មានការប៉ះទង្គិច ${s.conflicted}`,
            `ថតការងារ៖ ${s.clean ? "គ្មានការផ្លាស់ប្ដូរ" : "មានការផ្លាស់ប្ដូរ"}`,
            `ជំហានបន្ទាប់៖ ${next}`,
          ]
        : [
            `Branch: ${s.branch || "(unknown)"}${s.upstream ? `  upstream: ${s.upstream}` : "  (no upstream)"}${s.detached ? "  DETACHED HEAD" : ""}${s.gone ? "  (upstream gone)" : ""}`,
            `Ahead ${s.ahead}, behind ${s.behind}`,
            `Staged ${s.staged}, unstaged ${s.unstaged}, untracked ${s.untracked}, conflicted ${s.conflicted}`,
            `Working tree: ${s.clean ? "clean" : "has changes"}`,
            `Next: ${next}`,
          ]
      ).join("\n"),
      "git-inspect.txt",
    );
  },
});

/** Directory tree facts from a path list. */
function pathFacts(paths: string[]) {
  const depth = paths.map((p) => p.split("/").length - 1);
  const top = groupCount(paths, (p) => (p.includes("/") ? p.split("/")[0] : "(root)"));
  const ext = groupCount(paths, (p) => /\.[^./]+$/.exec(p.split("/").pop() ?? "")?.[0]?.toLowerCase() ?? "(none)");
  return { depth, top, ext };
}
const pathsOf = (text: string): string[] => {
  const p = allLines(text)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^\d+ \w+ [0-9a-f]+\s+(?:\d+|-)\t(.+)$/.exec(l) ?? /^\d+ \w+ [0-9a-f]+\t(.+)$/.exec(l);
      return m ? m[1] : l;
    });
  if (!p.length) fail("aNothing", { expected: "git ls-files output" });
  return p;
};

const structure = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគរចនាសម្ព័ន្ធ Git Repository",
  sensitive: true,
  ov: [
    "Analyses the layout of a repository from git ls-files: top-level directories with file counts, depth distribution, the deepest paths and an indented tree of the first levels.",
    "វិភាគប្លង់នៃ repository ពី git ls-files៖ ថតកម្រិតកំពូលជាមួយចំនួនឯកសារ ការចែកចាយជម្រៅ ផ្លូវជ្រៅបំផុត និង tree ចូលបន្ទាត់នៃកម្រិតដំបូង។",
  ],
  limPlus: ["Input command: git ls-files", "ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ git ls-files"],
  opts: [inp("Output of git ls-files.", "លទ្ធផលនៃ git ls-files។"), nu("levels", 2, 1, 6, "Tree levels to draw.", "កម្រិត tree ដែលត្រូវគូរ។")],
  s: [{ input: SAMPLE_LS_FILES }, { input: SAMPLE_LS_FILES, levels: 1 }],
  refs: [...R, "git-ls-files"],
  run: (o, text) => {
    const p = pathsOf(text);
    const f = pathFacts(p);
    const lv = o.int("levels", 2, 1, 6);
    const seen = new Set<string>();
    const tree: string[] = [];
    for (const x of [...p].sort()) {
      const parts = x.split("/");
      for (let i = 0; i < Math.min(parts.length - 1, lv); i += 1) {
        const k = parts.slice(0, i + 1).join("/");
        if (!seen.has(k)) {
          seen.add(k);
          tree.push(`${"  ".repeat(i)}${parts[i]}/  (${p.filter((q) => q.startsWith(`${k}/`)).length})`);
        }
      }
      if (parts.length - 1 < lv) tree.push(`${"  ".repeat(parts.length - 1)}${parts[parts.length - 1]}`);
    }
    return out(
      [
        `${p.length} files, max depth ${Math.max(...f.depth)}, average depth ${fixed(mean(f.depth))}`,
        "",
        "Top level:",
        ...sortedDesc(f.top).map(([k, v]) => `  ${k.padEnd(18)} ${String(v).padStart(4)} ${bar(v, p.length, 20)}`),
        "",
        "Deepest paths:",
        ...[...p]
          .sort((a, b) => b.split("/").length - a.split("/").length)
          .slice(0, 3)
          .map((x) => `  ${x}`),
        "",
        "Tree:",
        ...tree,
      ].join("\n"),
      "git-structure.txt",
    );
  },
});

const repoStats = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគស្ថិតិ Git Repository",
  sensitive: true,
  ov: [
    "Counts the files of a repository by extension and directory with shares, from git ls-files, to show the language mix and where the files live.",
    "រាប់ឯកសារនៃ repository តាមផ្នែកបន្ថែម និងថតជាមួយចំណែក ពី git ls-files ដើម្បីបង្ហាញល្បាយភាសា និងកន្លែងដែលឯកសារស្ថិតនៅ។",
  ],
  limPlus: ["Input command: git ls-files", "ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ git ls-files"],
  opts: [inp("Output of git ls-files.", "លទ្ធផលនៃ git ls-files។"), nu("top", 10, 1, 100, "Rows per table.", "ជួរក្នុងមួយតារាង។")],
  s: [{ input: SAMPLE_LS_FILES }, { input: SAMPLE_LS_FILES, top: 3 }],
  refs: [...R, "git-ls-files"],
  run: (o, text) => {
    const p = pathsOf(text);
    const f = pathFacts(p);
    const n = o.int("top", 10);
    return out(
      [
        `${p.length} tracked files`,
        "",
        "By extension:",
        table(
          ["extension", "files", "share"],
          sortedDesc(f.ext)
            .slice(0, n)
            .map(([k, v]) => [k, v, `${((v / p.length) * 100).toFixed(1)}%`]),
        ),
        "",
        "By top-level directory:",
        table(
          ["directory", "files", "share"],
          sortedDesc(f.top)
            .slice(0, n)
            .map(([k, v]) => [k, v, `${((v / p.length) * 100).toFixed(1)}%`]),
        ),
      ].join("\n"),
      "git-repo-statistics.txt",
    );
  },
});

const size = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគទំហំ Git Repository",
  ov: [
    "Reads git count-objects -v (or -vH) and reports the size of loose objects, packs and garbage, the pack share and whether git gc is worth running.",
    "អាន git count-objects -v (ឬ -vH) ហើយរាយការណ៍ទំហំ object ដែលរលុង pack និងសំរាម ចំណែក pack និងថាតើ git gc សមនឹងដំណើរការឬអត់។",
  ],
  limPlus: ["Input command: git count-objects -vH", "ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ git count-objects -vH"],
  opts: [inp("Output of git count-objects -vH.", "លទ្ធផលនៃ git count-objects -vH។")],
  s: [
    { input: SAMPLE_COUNT_OBJECTS },
    {
      input:
        "count: 9000\nsize: 120.00 MiB\nin-pack: 10\npacks: 12\nsize-pack: 1.00 MiB\nprune-packable: 8000\ngarbage: 2\nsize-garbage: 4.00 MiB",
    },
  ],
  refs: ["git-count-objects", "git-gc"],
  run: (_o, text) => {
    const co = parseCountObjects(allLines(text));
    if (co.count === undefined && co["size-pack"] === undefined) fail("aNothing", { expected: "git count-objects -v output" });
    const total = (co.size ?? 0) + (co["size-pack"] ?? 0) + (co["size-garbage"] ?? 0);
    const adv: string[] = [];
    if ((co.count ?? 0) > 6700 || (co["prune-packable"] ?? 0) > 1000) adv.push("many loose objects: git gc will pack them");
    if ((co.packs ?? 0) > 10) adv.push(`${co.packs} packs: git gc or git repack -ad merges them`);
    if ((co.garbage ?? 0) > 0) adv.push("garbage files found: inspect them, then git prune-packed / git gc");
    return out(
      [
        `Loose objects : ${co.count ?? 0} (${humanBytes(co.size ?? 0)})`,
        `Packed objects: ${co["in-pack"] ?? 0} in ${co.packs ?? 0} pack(s) (${humanBytes(co["size-pack"] ?? 0)})`,
        `Prune-packable: ${co["prune-packable"] ?? 0}`,
        `Garbage       : ${co.garbage ?? 0} (${humanBytes(co["size-garbage"] ?? 0)})`,
        `Total in .git/objects: ${humanBytes(total)}`,
        "",
        adv.length ? adv.map((a) => `- ${a}`).join("\n") : "Nothing to do: the object store looks tidy.",
      ].join("\n"),
      "git-size.txt",
    );
  },
});

const health = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគសុខភាព Git Repository",
  ov: [
    "Scores repository health from git count-objects -v and git fsck output pasted together: missing or corrupt objects (critical), dangling objects, garbage, loose object count and pack count, with what to do for each.",
    "ដាក់ពិន្ទុសុខភាព repository ពី git count-objects -v និង git fsck ដែលបិទភ្ជាប់ជាមួយគ្នា៖ object បាត់ ឬខូច (សំខាន់) object dangling សំរាម ចំនួន object រលុង និងចំនួន pack ជាមួយអ្វីដែលត្រូវធ្វើសម្រាប់នីមួយៗ។",
  ],
  limPlus: [
    "Input commands: git fsck --full 2>&1 and git count-objects -v",
    "ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ git fsck --full 2>&1 និង git count-objects -v",
  ],
  opts: [inp("Output of git fsck --full and git count-objects -v.", "លទ្ធផលនៃ git fsck --full និង git count-objects -v។")],
  s: [
    { input: `${SAMPLE_COUNT_OBJECTS}\nChecking object directories: 100% (256/256), done.\ndangling blob ${"a".repeat(40)}` },
    {
      input: `count: 8000\nsize: 90.00 MiB\nin-pack: 0\npacks: 0\nsize-pack: 0\nprune-packable: 8000\ngarbage: 1\nsize-garbage: 1.00 KiB\nerror: object file .git/objects/ab/cdef is empty\nmissing blob ${"b".repeat(40)}\nbroken link from tree ${"c".repeat(40)}`,
    },
  ],
  refs: ["git-fsck", "git-count-objects", "git-gc"],
  run: (_o, text) => {
    const t = need(text);
    const lines = allLines(t);
    const co = parseCountObjects(lines);
    const crit = lines.filter((l) => /^(error|fatal|missing|broken link|bad object|corrupt)|\bis empty\b|\bcorrupt\b/i.test(l.trim()));
    const dang = lines.filter((l) => /^dangling /.test(l)).length;
    let score = 100;
    const f: string[] = [];
    if (crit.length) {
      score -= 50;
      f.push(
        `CRITICAL ${crit.length} problem(s): ${crit.slice(0, 3).join(" | ")}. Back up .git now, then git fetch to refetch missing objects or recover from a clone.`,
      );
    }
    if (dang) {
      score -= 5;
      f.push(`${dang} dangling object(s): harmless leftovers; git gc removes them after the expiry time.`);
    }
    if ((co.garbage ?? 0) > 0) {
      score -= 10;
      f.push(`${co.garbage} garbage file(s) in the object store.`);
    }
    if ((co.count ?? 0) > 6700) {
      score -= 10;
      f.push(`${co.count} loose objects: run git gc.`);
    }
    if ((co.packs ?? 0) > 10) {
      score -= 5;
      f.push(`${co.packs} packs: git repack -ad.`);
    }
    return out(
      [
        `Health score: ${Math.max(0, score)} / 100  (${score >= 90 ? "good" : score >= 60 ? "needs attention" : "unhealthy"})`,
        "",
        ...(f.length ? f.map((x) => `- ${x}`) : ["- No problems found in the pasted output."]),
        "",
        "This reads pasted text only; it cannot prove the repository is intact. Run git fsck --full yourself.",
      ].join("\n"),
      "git-health.txt",
    );
  },
});

const history = logTool({
  kh: "ឧបករណ៍វិភាគប្រវត្តិ Git Repository",
  ov: [
    "Describes the shape of the history: merge ratio, linear or branchy, root commits, commit size distribution (median and 90th percentile), the largest commits and the quietest and busiest periods.",
    "ពិពណ៌នារូបរាងនៃប្រវត្តិ៖ សមាមាត្រ merge ត្រង់ ឬមានមែកធាង commit ឫស ការចែកចាយទំហំ commit (មធ្យមភាគ និងភាគរយទី 90) commit ធំបំផុត និងរយៈពេលស្ងាត់ និងមមាញឹកបំផុត។",
  ],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG.split("\n\n").slice(0, 3).join("\n\n") }],
  refs: [...R, "git-log"],
  run: (_o, cs) => {
    const sizes = cs.map((c) => c.added + c.deleted);
    const merges = cs.filter((c) => c.merge).length;
    const roots = cs.filter((c) => c.parents.length === 0 && c.hash).length;
    const dated = cs.filter((c) => c.date).sort((a, b) => a.date!.ms - b.date!.ms);
    const months = sortedDesc(groupCount(dated, (c) => `${c.date!.y}-${String(c.date!.mo).padStart(2, "0")}`));
    return out(
      [
        `Commits ${cs.length}, merges ${merges} (${((merges / cs.length) * 100).toFixed(0)}%) - ${merges === 0 ? "linear history" : "branchy history"}`,
        `Root commits (needs %P in the format): ${roots || "unknown"}`,
        `Commit size (lines): median ${fixed(median(sizes))}, 90th percentile ${fixed(sizes.slice().sort((a, b) => a - b)[Math.floor(sizes.length * 0.9)] ?? 0)}, largest ${Math.max(...sizes)}`,
        dated.length ? `First ${dayKey(dated[0].date!)}, last ${dayKey(dated[dated.length - 1].date!)}` : "",
        months.length
          ? `Busiest month ${months[0][0]} (${months[0][1]}), quietest ${months[months.length - 1][0]} (${months[months.length - 1][1]})`
          : "",
        "",
        "Largest commits:",
        ...[...cs]
          .sort((a, b) => b.added + b.deleted - (a.added + a.deleted))
          .slice(0, 3)
          .map((c) => `  ${c.hash.slice(0, 7)} ${c.added + c.deleted} lines ${c.subject.slice(0, 50)}`),
        `Authors: ${new Set(cs.map(authorKey)).size}`,
      ]
        .filter(Boolean)
        .join("\n"),
      "git-history.txt",
    );
  },
});

const comparison = mk({
  kind: "parse",
  kh: "ឧបករណ៍ប្រៀបធៀប Git Repository",
  sensitive: true,
  ov: [
    "Compares two repositories (or two revisions) from their git ls-files lists: files only on one side, files on both, and the share of identical paths. File content is not compared.",
    "ប្រៀបធៀប repository ពីរ (ឬ revision ពីរ) ពីបញ្ជី git ls-files របស់ពួកគេ៖ ឯកសារតែម្ខាង ឯកសារនៅទាំងពីរ និងចំណែកនៃផ្លូវដូចគ្នា។ មាតិកាឯកសារមិនត្រូវបានប្រៀបធៀបទេ។",
  ],
  limPlus: [
    "Compare content with git diff --stat; with ls-tree -r (hashes) identical lines also mean identical content.",
    "ប្រៀបធៀបមាតិកាដោយ git diff --stat ជាមួយ ls-tree -r (hash) បន្ទាត់ដូចគ្នាក៏មានន័យថាមាតិកាដូចគ្នា។",
  ],
  opts: [
    inp(
      "Two path lists (git ls-files or git ls-tree -r) separated by a line with only ---.",
      "បញ្ជីផ្លូវពីរ (git ls-files ឬ git ls-tree -r) បំបែកដោយបន្ទាត់ដែលមានតែ ---។",
    ),
  ],
  s: [
    { input: "a.txt\nb.txt\nsrc/x.ts\n---\na.txt\nsrc/x.ts\nsrc/y.ts" },
    {
      input: `100644 blob ${"1".repeat(40)}\ta.txt\n100644 blob ${"2".repeat(40)}\tb.txt\n---\n100644 blob ${"1".repeat(40)}\ta.txt\n100644 blob ${"3".repeat(40)}\tb.txt`,
    },
  ],
  refs: [...R, "git-ls-files"],
  run: (_o, text) => {
    const parts = need(text).split(/^\s*---\s*$/m);
    if (parts.length < 2 || !parts[0].trim() || !parts[1].trim()) fail("aTwoBlocks");
    const hashOf = (l: string): [string, string] => {
      const m = /^\d+ \w+ ([0-9a-f]+)\t(.+)$/.exec(l.trim());
      return m ? [m[2], m[1]] : [l.trim(), ""];
    };
    const A = new Map(readLines(parts[0]).map(hashOf));
    const B = new Map(readLines(parts[1]).map(hashOf));
    const onlyA = [...A.keys()].filter((k) => !B.has(k)).sort();
    const onlyB = [...B.keys()].filter((k) => !A.has(k)).sort();
    const both = [...A.keys()].filter((k) => B.has(k));
    const changed = both.filter((k) => A.get(k) && B.get(k) && A.get(k) !== B.get(k));
    const l = (x: string[]) => x.slice(0, 30).join(", ") || "-";
    return out(
      [
        `Only in 1 (${onlyA.length}): ${l(onlyA)}`,
        `Only in 2 (${onlyB.length}): ${l(onlyB)}`,
        `In both: ${both.length}  identical paths ${((both.length / new Set([...A.keys(), ...B.keys()]).size) * 100).toFixed(0)}%${changed.length ? `\nDifferent content (hash differs): ${l(changed)}` : ""}`,
      ].join("\n"),
      "git-repo-compare.txt",
    );
  },
});

const inventory = mk({
  kind: "parse",
  kh: "ឧបករណ៍បង្កើតបញ្ជីសារពើភ័ណ្ឌឯកសារ Git Repository",
  sensitive: true,
  ov: [
    "Turns git ls-files or git ls-tree -r -l output into an inventory (path, directory, name, extension, size when known) as a table, CSV or JSON.",
    "បម្លែងលទ្ធផល git ls-files ឬ git ls-tree -r -l ទៅជាបញ្ជីសារពើភ័ណ្ឌ (ផ្លូវ ថត ឈ្មោះ ផ្នែកបន្ថែម ទំហំនៅពេលដឹង) ជាតារាង CSV ឬ JSON។",
  ],
  opts: [
    inp("Output of git ls-files or git ls-tree -r -l HEAD.", "លទ្ធផលនៃ git ls-files ឬ git ls-tree -r -l HEAD។"),
    se("format", ["table", "csv", "json"], "table", "Output format.", "ទ្រង់ទ្រាយលទ្ធផល។"),
  ],
  s: [{ input: SAMPLE_LS_FILES }, { input: SAMPLE_LSTREE, format: "csv" }],
  refs: [...R, "git-ls-files"],
  run: (o, text) => {
    const rows = allLines(text)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const m = /^(\d+) (\w+) [0-9a-f]+\s+(\d+|-)\t(.+)$/.exec(l);
        const p = m ? m[4] : l;
        const name = p.split("/").pop() ?? p;
        return {
          path: p,
          dir: p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "",
          name,
          ext: /\.[^./]+$/.exec(name)?.[0] ?? "",
          size: m && m[3] !== "-" ? Number(m[3]) : null,
          type: m ? m[2] : "file",
        };
      });
    if (!rows.length) fail("aNothing", { expected: "git ls-files output" });
    const f = o.str("format", "table");
    if (f === "json") return out(json(rows), "git-inventory.json", {}, "application/json");
    if (f === "csv")
      return out(
        [
          csvLine(["path", "dir", "name", "ext", "size", "type"]),
          ...rows.map((r) => csvLine([r.path, r.dir, r.name, r.ext, r.size ?? "", r.type])),
        ].join("\n"),
        "git-inventory.csv",
        {},
        "text/csv",
      );
    return out(
      table(
        ["path", "ext", "size", "type"],
        rows.map((r) => [r.path, r.ext || "-", r.size === null ? "-" : humanBytes(r.size), r.type]),
      ),
      "git-inventory.txt",
    );
  },
});

const tools: Record<string, GitTool> = {
  "git-repository-configuration-generator": config,
  "git-repository-inspector": inspector,
  "git-repository-structure-analyzer": structure,
  "git-repository-statistics-analyzer": repoStats,
  "git-repository-size-analyzer": size,
  "git-repository-health-analyzer": health,
  "git-repository-history-analyzer": history,
  "git-repository-comparison": comparison,
  "git-repository-file-inventory": inventory,
  ...repositoryMoreTools,
};
export const repositoryTools: Record<string, GitTool> = withRelated(tools);
