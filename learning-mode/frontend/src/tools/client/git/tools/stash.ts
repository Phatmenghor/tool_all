/* Git Stash Tools (agent A): command generators over core/git-cmds.ts plus parsers for stash output. Nothing here runs Git. */
import { CMDS } from "../core/git-cmds";
import { cmdOptions, runCmd } from "../core/git-gen";
import { allLines, c, fail, inp, json, mk, need, out, table, withRelated, se, tx, type GitTool } from "../core/git-common";
import { parseDiffStat, parseStashList } from "../core/git-log";
import { blocks, viaCmd } from "../core/a-kit";

const R = ["git-stash", "git-cli"];
const GEN = (en: string, kh: string): [string, string] => [en, kh];

const stashSample = (mode: string, extra: Record<string, string | number | boolean> = {}) => ({ mode, ...extra });

const builder = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Stash",
  ov: GEN(
    "Builds any git stash command (push, pop, apply, list, show, drop, clear, branch) with quoting for bash, PowerShell or cmd; drop and clear show a warning, a preview and a backup first.",
    "បង្កើតពាក្យបញ្ជា git stash ណាមួយ (push, pop, apply, list, show, drop, clear, branch) ដោយដាក់សញ្ញាសម្រង់សម្រាប់ bash, PowerShell ឬ cmd៖ drop និង clear បង្ហាញការព្រមាន ការមើលជាមុន និងការបម្រុងទុកមុន។",
  ),
  limPlus: ["drop and clear are withheld until you tick the confirmation option.", "drop និង clear ត្រូវបានទុកមិនបង្ហាញរហូតដល់អ្នកធីកជម្រើសបញ្ជាក់។"],
  opts: cmdOptions(CMDS.stash),
  s: [
    stashSample("push", { message: "WIP login form", includeUntracked: true }),
    stashSample("drop", { stash: "stash@{1}", confirm: true }),
  ],
  refs: R,
  run: (o) => out(runCmd(CMDS.stash, o), "git-stash.txt"),
});

const wrap = (
  mode: string,
  kh: string,
  en: string,
  khEn: string,
  s: [Record<string, string | number | boolean>, Record<string, string | number | boolean>],
  more: Partial<Parameters<typeof viaCmd>[0]> = {},
) => viaCmd({ sub: "stash", mode, kh, ov: GEN(en, khEn), s, ...more });

const parserTool = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគលទ្ធផល Git Stash",
  ov: GEN(
    "Parses the output of git stash list into entries (index, branch, message, base commit) and shows a summary with the commands to inspect or restore each entry.",
    "វិភាគលទ្ធផលនៃ git stash list ទៅជា entry (លេខ branch សារ commit មូលដ្ឋាន) ហើយបង្ហាញសង្ខេបជាមួយពាក្យបញ្ជាសម្រាប់ពិនិត្យ ឬស្តារ entry នីមួយៗ។",
  ),
  opts: [inp("Output of git stash list.", "លទ្ធផលនៃ git stash list។"), c("format")],
  s: [
    { input: "stash@{0}: On main: login form WIP\nstash@{1}: WIP on feature/x: 1a2b3c4 fix: parser" },
    { input: "stash@{0}: WIP on main: abc1234 docs: update\nstash@{1}: On develop: experiment\nstash@{2}: custom text", format: "json" },
  ],
  refs: R,
  run: (o, text) => {
    const list = parseStashList(allLines(text));
    if (!list.length) fail("aNothing", { expected: "git stash list output" });
    if (o.str("format", "text") === "json") return out(json(list), "git-stash-list.json", {}, "application/json");
    const rows = list.map((s) => [`stash@{${s.index}}`, s.kind, s.branch || "-", s.hash || "-", s.message]);
    return out(
      `${table(["entry", "kind", "branch", "base", "message"], rows)}\n\n${list.length} entries.\nInspect: git stash show --patch 'stash@{N}'\nRestore keeping it: git stash apply 'stash@{N}'`,
      "git-stash-list.txt",
    );
  },
});

const comparison = mk({
  kind: "parse",
  kh: "ឧបករណ៍ប្រៀបធៀប Git Stash",
  ov: GEN(
    "Compares two stash entries from the output of git stash show --stat (or --numstat): files only in the first, only in the second and in both with their line changes.",
    "ប្រៀបធៀប stash entry ពីរពីលទ្ធផលនៃ git stash show --stat (ឬ --numstat)៖ ឯកសារតែក្នុងទីមួយ តែក្នុងទីពីរ និងក្នុងទាំងពីរ ជាមួយការផ្លាស់ប្តូរបន្ទាត់។",
  ),
  opts: [
    inp(
      "Two blocks of git stash show --stat output separated by a line with only ---.",
      "ប្លុកពីរនៃលទ្ធផល git stash show --stat បំបែកដោយបន្ទាត់ដែលមានតែ ---។",
    ),
  ],
  s: [
    {
      input:
        " a.txt | 3 ++-\n b.txt | 1 +\n 2 files changed, 3 insertions(+), 1 deletion(-)\n---\n a.txt | 5 +++--\n c.txt | 2 ++\n 2 files changed, 5 insertions(+), 2 deletions(-)",
    },
    { input: "3\t1\tsrc/a.ts\n---\n3\t1\tsrc/a.ts\n4\t0\tsrc/b.ts" },
  ],
  refs: R,
  run: (_o, text) => {
    const [a, b] = blocks(need(text)).map((x) => parseDiffStat(x.split("\n")).files);
    const A = new Map(a.map((f) => [f.path, f]));
    const B = new Map(b.map((f) => [f.path, f]));
    const only = (x: Map<string, unknown>, y: Map<string, unknown>) => [...x.keys()].filter((k) => !y.has(k)).sort();
    const both = [...A.keys()].filter((k) => B.has(k)).sort();
    const same = both.filter((k) => A.get(k)!.changes === B.get(k)!.changes);
    return out(
      [
        `Only in stash 1 (${only(A, B).length}): ${only(A, B).join(", ") || "-"}`,
        `Only in stash 2 (${only(B, A).length}): ${only(B, A).join(", ") || "-"}`,
        `In both (${both.length}, identical size ${same.length}): ${both.map((k) => `${k} (${A.get(k)!.changes} vs ${B.get(k)!.changes})`).join(", ") || "-"}`,
        "",
        `Overlap: ${both.length} of ${new Set([...A.keys(), ...B.keys()]).size} files. Files in both may still differ in content: compare with git diff 'stash@{0}' 'stash@{1}'.`,
      ].join("\n"),
      "git-stash-comparison.txt",
    );
  },
});

const conflict = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគ Conflict របស់ Git Stash",
  ov: GEN(
    "Reads the output of git stash pop or apply that stopped on conflicts, lists the conflicted and the untracked-overwrite files and gives the exact steps to finish, plus the fact that the stash entry was kept.",
    "អានលទ្ធផលនៃ git stash pop ឬ apply ដែលឈប់ដោយសារ conflict រាយឯកសារ conflict និងឯកសារដែលនឹងត្រូវសរសេរជាន់ ហើយផ្តល់ជំហានពិតប្រាកដដើម្បីបញ្ចប់ រួមទាំងការពិតថា stash entry ត្រូវបានរក្សា។",
  ),
  opts: [inp("Output of git stash pop or git stash apply.", "លទ្ធផលនៃ git stash pop ឬ git stash apply។")],
  s: [
    {
      input:
        "Auto-merging src/app.ts\nCONFLICT (content): Merge conflict in src/app.ts\nThe stash entry is kept in case you need it again.",
    },
    {
      input:
        "error: Your local changes to the following files would be overwritten by merge:\n\tsrc/a.ts\nPlease commit your changes or stash them before you merge.\nAborting\nsrc/new.txt already exists, no checkout",
    },
  ],
  refs: R,
  run: (_o, text) => {
    const t = need(text);
    const conflicts = [...t.matchAll(/CONFLICT \(([^)]*)\):.*?(?:in|for)\s+(\S[^\n]*?)\.?$/gm)].map((m) => `${m[2].trim()} (${m[1]})`);
    const overwrite = [...t.matchAll(/^\t(\S.*)$/gm)].map((m) => m[1]);
    const exists = [...t.matchAll(/^(\S.*) already exists, no checkout/gm)].map((m) => m[1]);
    if (!conflicts.length && !overwrite.length && !exists.length && !/stash/i.test(t))
      fail("aNothing", { expected: "output of git stash pop or apply" });
    const rows: string[] = [];
    if (conflicts.length) rows.push(`Conflicted (${conflicts.length}):`, ...conflicts.map((x) => `  ${x}`));
    if (overwrite.length)
      rows.push(
        `Local changes that block the apply (${overwrite.length}):`,
        ...overwrite.map((x) => `  ${x}`),
        "Commit or stash them first, then apply again.",
      );
    if (exists.length)
      rows.push(
        `Untracked files in the way (${exists.length}):`,
        ...exists.map((x) => `  ${x}`),
        "Move them away, or apply with: git stash apply --include-untracked is not needed; remove or rename the file.",
      );
    if (/The stash entry is kept/.test(t) || conflicts.length) rows.push("", "The stash entry was NOT dropped, so nothing is lost.");
    if (conflicts.length)
      rows.push(
        "",
        "Steps:",
        "1. git status                       # files marked 'both modified'",
        "2. edit each file, remove the <<<<<<< ======= >>>>>>> markers",
        "3. git add <file>                   # mark resolved",
        "4. git reset                        # unstage if you want the changes back in the working tree only",
        "5. git stash drop                   # only when you are sure the stash is no longer needed",
        "To give up: git restore --staged --worktree -- <file>  (discards your resolution)",
      );
    return out(rows.join("\n"), "git-stash-conflicts.txt");
  },
});

const recovery = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតមគ្គុទ្ទេសក៍ស្តារ Git Stash",
  ov: GEN(
    "Generates the read-only steps to find and restore a dropped or cleared stash: list unreachable commits, inspect a candidate, store it back as a stash or turn it into a branch.",
    "បង្កើតជំហានអានតែប៉ុណ្ណោះដើម្បីរក និងស្តារ stash ដែលបានលុប ឬសម្អាត៖ រាយ commit ដែលមិនអាចចូលដល់ ពិនិត្យអ្នកជាប់ឆ្នោត រក្សាទុកវាត្រឡប់ជា stash ឬប្តូរជា branch។",
  ),
  opts: [
    tx(
      "hash",
      "",
      "Hash of the recovered stash commit (leave empty to get the search steps only).",
      "hash របស់ stash commit ដែលបានរកឃើញ (ទុកទទេដើម្បីទទួលតែជំហានស្វែងរក)។",
    ),
    c("shell"),
    se("target", ["stash", "branch"], "stash", "Restore as a stash entry or as a new branch.", "ស្តារជា stash entry ឬជា branch ថ្មី។"),
  ],
  s: [{}, { hash: "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d", target: "branch" }],
  refs: [...R, "git-reflog"],
  run: (o) => {
    const h = (o.str("hash", "") ?? "").trim();
    if (h && !/^[0-9a-f]{7,64}$/i.test(h)) fail("aBadValue", { name: "hash" });
    const shell = o.str("shell", "bash");
    const search =
      shell === "bash"
        ? "git fsck --no-reflogs --unreachable | grep commit | cut -d' ' -f3 | xargs git log --no-walk --format='%H %ci %s'"
        : "git fsck --no-reflogs --unreachable | Select-String 'commit' | ForEach-Object { ($_ -split ' ')[2] } | ForEach-Object { git log --no-walk --format='%H %ci %s' $_ }";
    const rows = [
      "# Dropped stashes stay in the object store until git gc prunes them (default two weeks for unreachable objects).",
      "# 1. List unreachable commits (read-only); stash commits have subjects like 'WIP on <branch>' or 'On <branch>: ...'",
      search,
      "",
    ];
    if (h) {
      rows.push("# 2. Inspect the candidate (read-only)", `git show --stat ${h}`, `git diff ${h}^1 ${h}`, "");
      rows.push(
        o.str("target", "stash") === "branch"
          ? `# 3. Turn it into a branch\ngit branch rescue/stash ${h}`
          : `# 3. Put it back as a stash entry\ngit stash store -m "recovered stash" ${h}`,
      );
    } else rows.push("# 2. Pick a hash, then run this tool again with it to get the restore command.");
    return out(rows.join("\n"), "git-stash-recovery.txt");
  },
});

const tools: Record<string, GitTool> = {
  "git-stash-command-builder": builder,
  "git-stash-save-command-generator": wrap(
    "push",
    "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Stash Save",
    "Generates the modern replacement of git stash save (deprecated since Git 2.16): git stash push with a message.",
    "បង្កើតការជំនួសទំនើបនៃ git stash save (ហួសសម័យតាំងពី Git 2.16)៖ git stash push ជាមួយសារ។",
    [{ message: "WIP login form" }, { message: "before rebase", includeUntracked: true }],
    { post: (t) => `# git stash save is deprecated since Git 2.16; git stash push -m is the same operation.\n${t}` },
  ),
  "git-stash-push-command-generator": wrap(
    "push",
    "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Stash Push",
    "Generates git stash push with message, untracked/ignored files, keep-index, interactive patch and pathspecs.",
    "បង្កើត git stash push ជាមួយសារ ឯកសារមិនបានតាមដាន/មិនអើពើ keep-index patch អន្តរកម្ម និង pathspec។",
    [{ message: "WIP" }, { message: "only docs", paths: "docs\nREADME.md", keepIndex: true }],
  ),
  "git-stash-pop-command-generator": wrap(
    "pop",
    "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Stash Pop",
    "Generates git stash pop: re-apply a stash and drop it when it applies cleanly (it is kept on conflicts).",
    "បង្កើត git stash pop៖ អនុវត្ត stash ឡើងវិញ ហើយលុបវាពេលអនុវត្តបានស្អាត (រក្សាទុកពេលមាន conflict)។",
    [{}, { stash: "stash@{2}", index: true }],
  ),
  "git-stash-apply-command-generator": wrap(
    "apply",
    "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Stash Apply",
    "Generates git stash apply: re-apply a stash and keep the entry in the list.",
    "បង្កើត git stash apply៖ អនុវត្ត stash ឡើងវិញ ហើយទុក entry ក្នុងបញ្ជី។",
    [{}, { stash: "stash@{1}", index: true }],
  ),
  "git-stash-list-command-generator": wrap(
    "list",
    "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Stash List",
    "Generates git stash list, optionally with change statistics.",
    "បង្កើត git stash list ជាជម្រើសជាមួយស្ថិតិការផ្លាស់ប្តូរ។",
    [{}, { stat: true, noPager: true }],
  ),
  "git-stash-show-command-generator": wrap(
    "show",
    "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Stash Show",
    "Generates git stash show to inspect one stash entry as a summary or a full patch.",
    "បង្កើត git stash show ដើម្បីពិនិត្យ stash entry មួយជាសង្ខេប ឬ patch ពេញលេញ។",
    [
      { stash: "stash@{0}", stat: true },
      { stash: "stash@{1}", patch: true, includeUntracked: true },
    ],
  ),
  "git-stash-drop-command-generator": wrap(
    "drop",
    "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Stash Drop",
    "Generates git stash drop with a warning, the stash content preview, a backup of its hash and the recovery command.",
    "បង្កើត git stash drop ជាមួយការព្រមាន ការមើលមាតិកា stash ជាមុន ការបម្រុងទុក hash និងពាក្យបញ្ជាស្តារ។",
    [{ stash: "stash@{0}" }, { stash: "stash@{1}", confirm: true }],
  ),
  "git-stash-clear-command-generator": wrap(
    "clear",
    "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Stash Clear",
    "Generates git stash clear (removes every entry) with a warning, a listing, a backup of the newest hash and the fsck recovery recipe.",
    "បង្កើត git stash clear (លុបគ្រប់ entry) ជាមួយការព្រមាន បញ្ជី ការបម្រុងទុក hash ថ្មីបំផុត និងវិធីស្តារដោយ fsck។",
    [{}, { confirm: true }],
  ),
  "git-stash-branch-command-generator": wrap(
    "branch",
    "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Stash Branch",
    "Generates git stash branch: create a branch from the commit the stash was made on and apply the stash there.",
    "បង្កើត git stash branch៖ បង្កើត branch ពី commit ដែល stash ត្រូវបានធ្វើ ហើយអនុវត្ត stash នៅទីនោះ។",
    [{ branch: "rescue/login" }, { branch: "rescue/old", stash: "stash@{2}" }],
  ),
  "git-stash-include-untracked-files-generator": wrap(
    "push",
    "ឧបករណ៍បង្កើត Git Stash ដែលរួមបញ្ចូលឯកសារមិនបានតាមដាន",
    "Generates git stash push --include-untracked, which also stashes new files that Git does not track yet (ignored files stay).",
    "បង្កើត git stash push --include-untracked ដែល stash ឯកសារថ្មីដែល Git មិនទាន់តាមដានផងដែរ (ឯកសារមិនអើពើនៅដដែល)។",
    [{ message: "with new files" }, { message: "ui work", keepIndex: true }],
    { fixed: { includeUntracked: true, all: false } },
  ),
  "git-stash-include-ignored-files-generator": wrap(
    "push",
    "ឧបករណ៍បង្កើត Git Stash ដែលរួមបញ្ចូលឯកសារមិនអើពើ",
    "Generates git stash push --all, which also stashes ignored files such as build output and .env: use it with care.",
    "បង្កើត git stash push --all ដែល stash ឯកសារមិនអើពើដូចជា build output និង .env ផងដែរ៖ ប្រើដោយប្រុងប្រយ័ត្ន។",
    [{ message: "everything" }, { message: "clean slate", paths: "src" }],
    {
      fixed: { all: true, includeUntracked: false },
      post: (t) => `${t}\n# --all also stashes ignored files such as .env and build output; they come back with stash pop.`,
    },
  ),
  "git-partial-stash-generator": wrap(
    "push",
    "ឧបករណ៍បង្កើត Git Stash មួយផ្នែក",
    "Generates a partial stash: choose hunks interactively with --patch or limit it to pathspecs.",
    "បង្កើត stash មួយផ្នែក៖ ជ្រើសរើស hunk តាមអន្តរកម្មដោយ --patch ឬកំណត់ត្រឹម pathspec។",
    [
      { patch: true, message: "half done" },
      { paths: "src/ui\nsrc/api", message: "ui and api" },
    ],
  ),
  "git-stash-output-parser": parserTool,
  "git-stash-comparison": comparison,
  "git-stash-conflict-analyzer": conflict,
  "git-stash-recovery-guide-generator": recovery,
};

export const stashTools: Record<string, GitTool> = withRelated(tools);
