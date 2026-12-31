/* Git Cleanup and Maintenance Tools (agent D), part 1: gc, maintenance, repack, prune, clean and the analyzers of object storage.
 * Every destructive command (gc --prune=now, prune, clean -f) comes after a warning, a read-only preview and a backup, and only with the confirm option. */
import { CLEAN_SLUGS, confirmBox, destructive, mk, needLines } from "../core/d-clean-kit";
import { items, oneLine, relPath } from "../core/d-kit";
import { bo, inp, invalid, nu, se, sq, tx, type GitTool } from "../core/c-kit";
import { humanBytes, parseCountObjects } from "../core/git-log";
import { cleanupMoreTools } from "./cleanup-more";
import { cleanupExtraTools } from "./cleanup-extra";

const E_CMD: [string, string] = [
  "Commands are text for you to review and run; nothing is executed here. Read the warning and run the preview before any destructive step.",
  "ពាក្យបញ្ជាជាអត្ថបទសម្រាប់អ្នកពិនិត្យ និងរត់ គ្មានអ្វីត្រូវបានដំណើរការនៅទីនេះទេ។ អានការព្រមាន និងរត់ការមើលជាមុនមុនជំហានបំផ្លាញ។",
];
const COUNT_SAMPLE =
  "count: 1422\nsize: 5.20 MiB\nin-pack: 31870\npacks: 14\nsize-pack: 412.50 MiB\nprune-packable: 3\ngarbage: 2\nsize-garbage: 1.10 MiB";

const analyzer = mk({
  self: "git-repository-cleanup-analyzer",
  kh: "កម្មវិធីវិភាគការសម្អាត repository Git",
  kind: "analyze",
  subj: ["`git count-objects -vH` output into a prioritised clean-up plan", "លទ្ធផល `git count-objects -vH` ទៅជាផែនការសម្អាតតាមលំដាប់អាទិភាព"],
  input: true,
  options: [inp("Paste the output of `git count-objects -vH`.", "បិទភ្ជាប់លទ្ធផលនៃ `git count-objects -vH`។")],
  samples: [
    { input: COUNT_SAMPLE },
    {
      input:
        "count: 12\nsize: 40.00 KiB\nin-pack: 900\npacks: 1\nsize-pack: 3.10 MiB\nprune-packable: 0\ngarbage: 0\nsize-garbage: 0 bytes",
    },
  ],
  run: (_o, text) => {
    const c = parseCountObjects(needLines(text));
    if (!("count" in c) && !("in-pack" in c)) invalid("no count-objects fields found: run `git count-objects -vH` and paste the result");
    const L = [
      `Loose objects: ${c.count ?? 0} (${humanBytes(c.size ?? 0)})`,
      `Packed objects: ${c["in-pack"] ?? 0} in ${c.packs ?? 0} pack(s) (${humanBytes(c["size-pack"] ?? 0)})`,
      `Garbage: ${c.garbage ?? 0} file(s) (${humanBytes(c["size-garbage"] ?? 0)})`,
      "",
    ];
    const A: string[] = [];
    if ((c.garbage ?? 0) > 0)
      A.push(
        "1. Garbage files exist (interrupted writes). Find them with `git count-objects -v` and `git fsck`; `git gc` removes them. Safe, read-only check first: git fsck --full",
      );
    if ((c.count ?? 0) > 6700) A.push("2. More than 6,700 loose objects: git gc --auto would run. Run `git gc` (see the gc generator).");
    else if ((c.count ?? 0) > 1000) A.push("2. Many loose objects: `git gc` or `git maintenance run --task=loose-objects` will pack them.");
    if ((c.packs ?? 0) > 10)
      A.push("3. Many packs slow down object lookup: `git repack -a -d` (or `git maintenance run --task=incremental-repack`).");
    if ((c["prune-packable"] ?? 0) > 0)
      A.push("4. Objects exist both loose and packed (prune-packable): `git prune-packed` removes the loose copies safely.");
    if ((c["size-pack"] ?? 0) > 1024 ** 3)
      A.push("5. The pack is over 1 GiB: look for large blobs (large file planner) and consider Git LFS or a partial clone.");
    if (!A.length) A.push("Nothing to do: the object store looks tidy.");
    return [
      ...L,
      "Suggested steps, safest first:",
      ...A,
      "",
      "None of these steps removes reachable history. `gc --prune=now` and `git prune` can remove unreachable objects (recoverable only until then): use the generators that warn first.",
    ].join("\n");
  },
});

const gc = mk({
  self: "git-garbage-collection-command-generator",
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git gc",
  kind: "guard",
  subj: ["`git gc` (optionally aggressive or with an immediate prune)", "`git gc` (ជាជម្រើស aggressive ឬ prune ភ្លាមៗ)"],
  extra: E_CMD,
  options: [
    bo(
      "aggressive",
      false,
      "--aggressive: slower, recompresses deltas (rarely needed).",
      "--aggressive៖ យឺតជាង បង្ហាប់ delta ឡើងវិញ (កម្រត្រូវការ)។",
    ),
    se(
      "prune",
      ["default", "1.week.ago", "now"],
      "default",
      "Unreachable objects older than this are removed. `now` removes them immediately (needs confirm).",
      "វត្ថុដែលមិនអាចចូលដល់ ដែលចាស់ជាងនេះត្រូវបានលុប។ `now` លុបភ្លាមៗ (ត្រូវបញ្ជាក់)។",
    ),
    confirmBox(),
  ],
  samples: [{}, { aggressive: true, prune: "now", confirm: true }],
  run: (o) => {
    const prune = o.choice("prune", ["default", "1.week.ago", "now"] as const, "default");
    const flags = [...(o.bool("aggressive", false) ? ["--aggressive"] : []), ...(prune === "default" ? [] : [`--prune=${prune}`])].join(
      " ",
    );
    const cmd = `git gc${flags ? ` ${flags}` : ""}`;
    if (prune !== "now")
      return [
        "# Safe form: unreachable objects stay for the default grace period (2 weeks), so the reflog and recent work remain recoverable.",
        "git count-objects -vH   # before",
        cmd,
        "git count-objects -vH   # after",
      ].join("\n");
    return destructive({
      title: "gc --prune=now deletes unreachable objects immediately",
      lost: "commits, stashes and blobs that no branch, tag, reflog or stash reaches (reflog entries are expired by gc first)",
      recover: "not recoverable once pruned, except from a backup",
      preview: ["git count-objects -vH", "git fsck --unreachable --no-reflogs | head -20   # what would go (read-only)"],
      backup: ["git bundle create ../backup-$(date +%Y%m%d).bundle --all", "# or a full copy: cp -r . ../repo-backup"],
      command: [cmd],
      confirm: o.bool("confirm", false),
    });
  },
});

const TASKS = ["commit-graph", "prefetch", "gc", "loose-objects", "incremental-repack", "pack-refs"] as const;
const maint = mk({
  self: "git-maintenance-configuration-generator",
  kh: "កម្មវិធីបង្កើតការកំណត់ git maintenance",
  kind: "gen",
  subj: [
    "background `git maintenance` settings (Git 2.31+): strategy, task schedules and registration",
    "ការកំណត់ `git maintenance` ផ្ទៃខាងក្រោយ (Git 2.31+)៖ យុទ្ធសាស្ត្រ កាលវិភាគកិច្ចការ និងការចុះឈ្មោះ",
  ],
  extra: E_CMD,
  options: [
    se(
      "strategy",
      ["incremental", "none"],
      "incremental",
      "incremental enables the prefetch, commit-graph, loose-objects and incremental-repack tasks on a schedule.",
      "incremental បើកកិច្ចការ prefetch, commit-graph, loose-objects និង incremental-repack តាមកាលវិភាគ។",
    ),
    se(
      "gc",
      ["off", "weekly"],
      "off",
      "Also run a full gc weekly (incremental strategy disables gc by default).",
      "រត់ gc ពេញលេញរៀងរាល់សប្តាហ៍ (យុទ្ធសាស្ត្រ incremental បិទ gc តាមលំនាំដើម)។",
    ),
    tx("repo", "", "Repository path to register (empty: current repository).", "ផ្លូវ repository ដែលត្រូវចុះឈ្មោះ (ទទេ៖ repository បច្ចុប្បន្ន)។"),
  ],
  samples: [{}, { strategy: "none", gc: "weekly" }],
  run: (o) => {
    const repo = (o.str("repo", "") ?? "").trim();
    const L = [
      "# Needs Git 2.31 or newer (check: git --version)",
      `git config --global maintenance.strategy ${o.choice("strategy", ["incremental", "none"] as const, "incremental")}`,
    ];
    if (o.choice("gc", ["off", "weekly"] as const, "off") === "weekly")
      L.push("git config --global maintenance.gc.enabled true", "git config --global maintenance.gc.schedule weekly");
    L.push(
      repo
        ? `git -C ${sq(oneLine(repo, "repo", 200))} maintenance start`
        : "git maintenance start   # registers this repository and installs the scheduler (launchd, systemd timer, cron or Task Scheduler)",
      "",
      "# Inspect",
      "git config --get-regexp '^maintenance\\.'",
      "git maintenance run --task=commit-graph   # run one task now",
      "",
      "# Stop and unregister later: git maintenance unregister  (and git maintenance stop to remove the scheduler entries)",
    );
    return L.join("\n");
  },
});

const repack = mk({
  self: "git-repack-command-generator",
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git repack",
  kind: "gen",
  subj: [
    "`git repack` for the goal you choose (all-in-one, geometric, cruft, bitmaps)",
    "`git repack` សម្រាប់គោលដៅដែលអ្នកជ្រើស (ទាំងអស់ក្នុងមួយ geometric cruft bitmap)",
  ],
  extra: E_CMD,
  options: [
    se(
      "mode",
      ["all", "geometric", "cruft", "aggressive"],
      "all",
      "all: one pack (-a -d). geometric: Git 2.33+. cruft: Git 2.37+, keeps unreachable objects in a separate pack. aggressive: wider delta search.",
      "all៖ pack មួយ (-a -d)។ geometric៖ Git 2.33+។ cruft៖ Git 2.37+។ aggressive៖ ស្វែងរក delta ទូលាយជាង។",
    ),
    bo("bitmap", true, "Write a reachability bitmap (-b) for faster clones and fetches.", "សរសេរ bitmap (-b) សម្រាប់ clone និង fetch លឿនជាង។"),
    nu("threads", 0, 0, 64, "Threads (0 = all cores).", "ចំនួន thread (0 = ស្នូលទាំងអស់)។"),
  ],
  samples: [{}, { mode: "geometric", bitmap: false, threads: 4 }],
  run: (o) => {
    const m = o.choice("mode", ["all", "geometric", "cruft", "aggressive"] as const, "all");
    const b = o.bool("bitmap", true) ? " -b" : "";
    const th = o.int("threads", 0, 0, 64) ? ` --threads=${o.int("threads", 0, 0, 64)}` : "";
    const cmd = {
      all: `git repack -a -d${b}${th}`,
      geometric: `git repack --geometric=2 -d --write-midx${th}   # Git 2.33+`,
      cruft: `git repack --cruft -a -d${b}${th}   # Git 2.37+`,
      aggressive: `git repack -a -d -f --depth=250 --window=250${b}${th}`,
    }[m];
    return [
      "git count-objects -vH   # before",
      cmd,
      "git count-objects -vH   # after",
      "",
      "# -d deletes the packs that the new pack replaces (the same objects); reachable and unreachable objects are kept, except with -A/--unpack-unreachable plus a later prune.",
      ...(m === "aggressive" ? ["# Aggressive repacks are CPU- and memory-heavy; run them once, not on a schedule."] : []),
    ].join("\n");
  },
});

const prune = mk({
  self: "git-prune-command-generator",
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git prune",
  kind: "guard",
  subj: ["`git prune` of unreachable loose objects", "`git prune` នៃវត្ថុរលុងដែលមិនអាចចូលដល់"],
  extra: E_CMD,
  options: [
    se(
      "expire",
      ["2.weeks.ago", "1.day.ago", "now"],
      "2.weeks.ago",
      "Remove unreachable objects older than this.",
      "លុបវត្ថុដែលមិនអាចចូលដល់ ដែលចាស់ជាងនេះ។",
    ),
    confirmBox(),
  ],
  samples: [{}, { expire: "now", confirm: true }],
  run: (o) => {
    const e = o.choice("expire", ["2.weeks.ago", "1.day.ago", "now"] as const, "2.weeks.ago");
    return destructive({
      title: `git prune --expire=${e} deletes unreachable objects permanently`,
      lost: "loose objects that no ref, reflog or index entry reaches (abandoned commits, old amend/rebase results)",
      recover: "not recoverable after pruning, except from a backup; within the grace period `git fsck --lost-found` can still find them",
      preview: [
        `git prune -n -v --expire=${e}   # lists what would be removed, removes nothing`,
        "git fsck --lost-found   # unreachable commits you might still want",
      ],
      backup: ["git bundle create ../backup.bundle --all"],
      command: [`git prune -v --expire=${e}`],
      confirm: o.bool("confirm", false),
    });
  },
});

const cleanGen = mk({
  self: "git-clean-dry-run-generator",
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git clean dry-run",
  kind: "guard",
  subj: [
    "`git clean`: always the dry run first, then the real removal after confirmation",
    "`git clean`៖ dry run ជានិច្ចមុន រួចការលុបពិតបន្ទាប់ពីបញ្ជាក់",
  ],
  extra: E_CMD,
  options: [
    bo("directories", true, "-d: include untracked directories.", "-d៖ រួមបញ្ចូលថត untracked។"),
    se(
      "ignored",
      ["no", "also", "only"],
      "no",
      "Ignored files: no (default), also (-x: untracked AND ignored) or only (-X: just ignored).",
      "ឯកសារដែលត្រូវ ignore៖ no, also (-x) ឬ only (-X)។",
    ),
    tx(
      "paths",
      "",
      "Limit to these paths, comma separated (empty: whole repository).",
      "កំណត់ត្រឹមផ្លូវទាំងនេះ ផ្តាច់ដោយក្បៀស (ទទេ៖ repository ទាំងមូល)។",
    ),
    tx(
      "exclude",
      "",
      "Patterns to keep (-e), comma separated, for example .env, *.local.",
      "លំនាំដែលត្រូវរក្សា (-e) ផ្តាច់ដោយក្បៀស ឧទាហរណ៍ .env, *.local។",
    ),
    confirmBox(),
  ],
  samples: [{}, { ignored: "only", exclude: ".env, .idea", paths: "build, dist", confirm: true }],
  run: (o) => {
    const ig = o.choice("ignored", ["no", "also", "only"] as const, "no");
    const fl = `${o.bool("directories", true) ? "d" : ""}${ig === "also" ? "x" : ig === "only" ? "X" : ""}`;
    const ex = items(o.str("exclude", "") ?? "").map((e) => {
      if (!/^[A-Za-z0-9._*/?-]+$/.test(e)) invalid(`exclude pattern "${e.slice(0, 30)}" has characters that are not allowed`);
      return `-e '${e}'`;
    });
    const paths = items(o.str("paths", "") ?? "").map((p) => relPath(p, "path"));
    const tail = `${ex.length ? ` ${ex.join(" ")}` : ""}${paths.length ? ` -- ${paths.join(" ")}` : ""}`;
    const flags = (f: string) => (f ? ` -${f}` : "");
    return destructive({
      title: "git clean deletes files that Git does not track",
      lost: `untracked${ig === "no" ? "" : " and ignored"} files${ig !== "no" ? " (for example .env, local settings, build output)" : ""}: they are not in any commit`,
      recover: "not recoverable from Git; only from a file backup or your editor's local history",
      preview: [`git clean -n${flags(fl)}${tail}   # dry run: lists what would be removed`, "git status --short"],
      backup: ["tar czf ../untracked-backup.tgz $(git ls-files --others" + (ig === "no" ? " --exclude-standard" : "") + ")"],
      command: [`git clean -f${flags(fl)}${tail}`],
      confirm: o.bool("confirm", false),
    });
  },
});

const untracked = mk({
  self: "git-untracked-file-cleanup-planner",
  kh: "កម្មវិធីរៀបចំផែនការសម្អាតឯកសារ untracked",
  kind: "analyze",
  subj: [
    "untracked entries of `git status --short` into per-folder clean-up steps and .gitignore suggestions",
    "ធាតុ untracked នៃ `git status --short` ទៅជាជំហានសម្អាតតាមថត និងការណែនាំ .gitignore",
  ],
  input: true,
  options: [inp("Paste the output of `git status --short`.", "បិទភ្ជាប់លទ្ធផលនៃ `git status --short`។"), confirmBox()],
  samples: [
    { input: "?? node_modules/\n?? dist/\n?? notes.txt\n M src/app.ts\n?? debug.log\n" },
    { input: "?? build/out.o\n?? build/main.o\n?? .env\n?? tmp/\n", confirm: true },
  ],
  run: (o, text) => {
    const paths = needLines(text)
      .map((l) => /^\?\? (.+)$/.exec(l)?.[1])
      .filter((x): x is string => !!x)
      .map((p) => p.replace(/^"|"$/g, ""));
    if (!paths.length) return "No untracked entries (lines starting with `??`) found. Nothing to clean.";
    const guess = (p: string) =>
      /(^|\/)(node_modules|dist|build|target|out|\.next|__pycache__|\.venv|vendor)\/?/.test(p)
        ? "build/dependency output: add to .gitignore"
        : /\.(log|tmp|swp|bak)$/.test(p)
          ? "temporary file: add to .gitignore or delete"
          : /(^|\/)\.env/.test(p)
            ? "SECRET-LIKE: do not delete before a backup; add to .gitignore, never commit"
            : "unknown: review before deleting";
    const L = [`Untracked entries: ${paths.length}`, "", ...paths.map((p) => `  ${p.padEnd(32)} ${guess(p)}`), ""];
    const safe = paths.filter((p) => !/(^|\/)\.env/.test(p));
    return [
      ...L,
      destructive({
        title: "removing untracked files cannot be undone from Git",
        lost: "the files listed above (they are in no commit)",
        recover: "only from a backup",
        preview: ["git clean -n -d   # dry run of everything", ...safe.slice(0, 20).map((p) => `git clean -n -d -- ${JSON.stringify(p)}`)],
        backup: [
          "tar czf ../untracked-backup.tgz " +
            safe
              .slice(0, 20)
              .map((p) => JSON.stringify(p))
              .join(" "),
        ],
        command: safe.slice(0, 20).map((p) => `git clean -f -d -- ${JSON.stringify(p)}`),
        confirm: o.bool("confirm", false),
      }),
      "",
      "# .env style files are excluded from the removal commands on purpose.",
    ].join("\n");
  },
});

export const cleanupTools: Record<string, GitTool> = {
  "git-repository-cleanup-analyzer": analyzer,
  "git-garbage-collection-command-generator": gc,
  "git-maintenance-configuration-generator": maint,
  "git-repack-command-generator": repack,
  "git-prune-command-generator": prune,
  "git-clean-dry-run-generator": cleanGen,
  "git-untracked-file-cleanup-planner": untracked,
  ...cleanupMoreTools,
  ...cleanupExtraTools,
};
void CLEAN_SLUGS;
void TASKS;
