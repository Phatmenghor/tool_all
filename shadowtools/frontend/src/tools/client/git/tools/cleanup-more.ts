/* Git Cleanup and Maintenance Tools (agent D), part 2: ignored files, branches, tags, worktrees, large files, pack analysis, backups and scheduling. */
import { confirmBox, destructive, mk, needLines } from "../core/d-clean-kit";
import { ident, items, oneLine, relPath } from "../core/d-kit";
import { now } from "../core/clock";
import { bo, inp, invalid, nu, se, sq, tx, type GitTool } from "../core/c-kit";
import { assess, parseCommand } from "../core/git-cli";
import { humanBytes, parseBranchVv, parseCountObjects } from "../core/git-log";
import { parseCron } from "../../cron/core/cron-parse";

const DAY = 86_400_000;
const E_CMD: [string, string] = [
  "Commands are text for you to review and run; nothing is executed here. Read the warning and run the preview before any destructive step.",
  "ពាក្យបញ្ជាជាអត្ថបទសម្រាប់អ្នកពិនិត្យ និងរត់ គ្មានអ្វីត្រូវបានដំណើរការនៅទីនេះទេ។ អានការព្រមាន និងរត់ការមើលជាមុនមុនជំហានបំផ្លាញ។",
];
const ageDays = (iso: string): number => Math.floor((now() - Date.parse(`${iso}T00:00:00Z`)) / DAY);
const protectedOpt = () =>
  tx(
    "protect",
    "main, master, develop, release/*",
    "Branches or tags that are never listed for deletion (globs allowed), comma separated.",
    "branch ឬ tag ដែលមិនដែលត្រូវបានរាយសម្រាប់លុប (អនុញ្ញាត glob) ផ្តាច់ដោយក្បៀស។",
  );
const globRe = (g: string) =>
  new RegExp(
    `^${g
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*")
      .replace(/\?/g, ".")}$`,
  );
const refOk = (n: string) => /^[A-Za-z0-9._/@+-]+$/.test(n) && !n.includes("..") && !n.startsWith("-");

const ignored = mk({
  self: "git-ignored-file-cleanup-planner",
  kh: "កម្មវិធីរៀបចំផែនការសម្អាតឯកសារ ignored",
  kind: "analyze",
  subj: [
    "ignored entries of `git status --ignored --short`, with the keep-list for secrets and local settings",
    "ធាតុ ignored នៃ `git status --ignored --short` ជាមួយបញ្ជីរក្សាទុកសម្រាប់សម្ងាត់ និងការកំណត់ក្នុងម៉ាស៊ីន",
  ],
  input: true,
  options: [inp("Paste the output of `git status --ignored --short`.", "បិទភ្ជាប់លទ្ធផលនៃ `git status --ignored --short`។"), confirmBox()],
  samples: [
    { input: "!! node_modules/\n!! dist/\n!! .env\n!! .idea/\n M src/a.ts\n" },
    { input: "!! target/\n!! build/\n!! .env.local\n", confirm: true },
  ],
  run: (o, text) => {
    const paths = needLines(text)
      .map((l) => /^!! (.+)$/.exec(l)?.[1])
      .filter((x): x is string => !!x);
    if (!paths.length) return "No ignored entries (lines starting with `!!`) found.";
    const keep = (p: string) => /(^|\/)(\.env[^/]*|.*\.pem|.*\.key|id_[a-z0-9]+|\.idea|\.vscode|.*\.local|secrets?[^/]*)\/?$/i.test(p);
    const rm = paths.filter((p) => !keep(p)),
      kp = paths.filter(keep);
    return [
      `Ignored entries: ${paths.length}`,
      "",
      "Safe to regenerate (build output and dependencies):",
      ...rm.map((p) => `  ${p}`),
      "",
      "KEEP (local settings or secrets that are not in Git and cannot be recreated from it):",
      ...kp.map((p) => `  ${p}`),
      "",
      destructive({
        title: "removing ignored files deletes things Git does not store",
        lost: "the build output/dependencies above (reinstall or rebuild) and anything else that matches .gitignore",
        recover: "not from Git; rebuildable items come back with the build, local files only from a backup",
        preview: [
          "git clean -n -d -X   # dry run: lists ignored files only",
          ...rm.slice(0, 15).map((p) => `git clean -n -d -X -- ${JSON.stringify(p)}`),
        ],
        backup: ["tar czf ../local-files-backup.tgz " + (kp.length ? kp.map((p) => JSON.stringify(p)).join(" ") : ".")],
        command: rm.slice(0, 15).map((p) => `git clean -f -d -X -- ${JSON.stringify(p)}`),
        confirm: o.bool("confirm", false),
      }),
    ].join("\n");
  },
});

const stale = mk({
  self: "git-stale-branch-cleanup-planner",
  kh: "កម្មវិធីរៀបចំផែនការសម្អាត branch ចាស់",
  kind: "guard",
  subj: ["old or gone branches from a list, with merged-only deletion first", "branch ចាស់ ឬបាត់ពីបញ្ជី ដោយលុបតែ branch ដែល merge រួចមុន"],
  extra: E_CMD,
  input: true,
  options: [
    inp(
      "Paste `git for-each-ref --format='%(refname:short) %(committerdate:short) %(upstream:track)' refs/heads` or `git branch -vv`.",
      "បិទភ្ជាប់លទ្ធផល for-each-ref ឬ `git branch -vv`។",
    ),
    nu(
      "days",
      90,
      1,
      3650,
      "A branch is stale when its last commit is older than this many days.",
      "branch ចាស់នៅពេលការ commit ចុងក្រោយចាស់ជាងចំនួនថ្ងៃនេះ។",
    ),
    protectedOpt(),
    tx("base", "main", "Branch used to test 'merged'.", "branch ដែលប្រើសម្រាប់ធ្វើតេស្ត 'merged'។"),
    confirmBox(),
  ],
  samples: [
    { input: "main 2026-01-14\nfeature/old 2025-06-01\nfeature/new 2026-01-10\nhotfix/x 2025-03-02 [gone]\n", days: 90 },
    {
      input: "  fix/a  3f2a1b0 [origin/fix/a: gone] Fix a\n* main  9c8d7e6 [origin/main] Latest\n  wip    1111111 Work in progress\n",
      confirm: true,
    },
  ],
  run: (o, text) => {
    const days = o.int("days", 90, 1, 3650);
    const prot = items(o.str("protect", "") ?? "").map(globRe);
    const lines = needLines(text);
    type B = { name: string; age?: number; gone: boolean };
    const bs: B[] = [];
    if (lines.some((l) => /^\*?\s+\S+\s+[0-9a-f]{7,40}\s/.test(l)))
      for (const b of parseBranchVv(lines)) {
        if (!b.current) bs.push({ name: b.name, gone: /gone/i.test(lines.find((l) => l.includes(b.name)) ?? "") });
      }
    else
      for (const l of lines) {
        const m = /^(\S+)\s+(\d{4}-\d{2}-\d{2})(.*)$/.exec(l.trim());
        if (m) bs.push({ name: m[1], age: ageDays(m[2]), gone: /gone/.test(m[3]) });
      }
    if (!bs.length) invalid("no branches recognised: use the format `name YYYY-MM-DD [gone]` or git branch -vv");
    const base = ident(o.str("base", "main") ?? "", "base", 80);
    const cand = bs.filter(
      (b) => refOk(b.name) && !prot.some((r) => r.test(b.name)) && b.name !== base && (b.gone || (b.age !== undefined && b.age >= days)),
    );
    const L = [
      `Branches read: ${bs.length}; stale or gone candidates: ${cand.length} (older than ${days} days or upstream gone)`,
      "",
      ...cand.map(
        (b) => `  ${b.name.padEnd(28)} ${b.age !== undefined ? `${b.age} days old` : "age unknown"}${b.gone ? ", upstream gone" : ""}`,
      ),
      "",
    ];
    if (!cand.length) return [...L, "Nothing to delete."].join("\n");
    return [
      ...L,
      destructive({
        title: "deleting branches removes their names; unmerged commits become unreachable",
        lost: "commits that exist only on these branches (merged ones stay in history)",
        recover: "via the reflog (about 90 days) or the backup branch names below",
        preview: [
          `git branch --merged ${base}   # these are safe to delete with -d`,
          `git branch --no-merged ${base}   # these hold work that is not in ${base}`,
          ...cand.slice(0, 20).map((b) => `git log --oneline ${base}..${sq(b.name)} | head -5`),
        ],
        backup: [
          ...cand.slice(0, 20).map((b) => `git tag backup/${b.name.replace(/\//g, "-")} ${sq(b.name)}`),
          "# (delete the backup tags later)",
        ],
        command: [
          ...cand.slice(0, 20).map((b) => `git branch -d ${sq(b.name)}   # refuses when not merged`),
          "# only for branches you reviewed and accept losing: git branch -D <name>",
        ],
        confirm: o.bool("confirm", false),
      }),
    ].join("\n");
  },
});

const remoteRefs = mk({
  self: "git-remote-reference-cleanup-generator",
  kh: "កម្មវិធីបង្កើតការសម្អាត remote reference",
  kind: "guard",
  subj: [
    "remote-tracking reference clean-up (`remote prune`, `fetch --prune`) and optional deletion of a remote branch",
    "ការសម្អាត remote-tracking reference (`remote prune`, `fetch --prune`) និងការលុប remote branch ជាជម្រើស",
  ],
  extra: E_CMD,
  options: [
    tx("remote", "origin", "Remote name.", "ឈ្មោះ remote។"),
    tx("deleteBranch", "", "Remote branch to delete on the server (empty: none).", "remote branch ដែលត្រូវលុបនៅលើម៉ាស៊ីនបម្រើ (ទទេ៖ គ្មាន)។"),
    confirmBox(),
  ],
  samples: [{}, { deleteBranch: "feature/old", confirm: true }],
  run: (o) => {
    const r = ident(o.str("remote", "origin") ?? "", "remote", 60),
      d = (o.str("deleteBranch", "") ?? "").trim();
    const safe = [
      `git remote prune ${r} --dry-run   # lists stale remote-tracking refs`,
      `git remote prune ${r}   # removes only LOCAL remote-tracking refs (refs/remotes/${r}/*)`,
      "git config --global fetch.prune true   # prune automatically on every fetch",
      "",
      `git fetch --prune ${r}`,
    ];
    if (!d) return ["# Local clean-up only: nothing on the server changes.", ...safe].join("\n");
    if (!refOk(d)) invalid("branch name has characters that are not allowed");
    return [
      ...safe,
      "",
      destructive({
        title: `deleting ${r}/${d} on the server affects everyone who uses it`,
        lost: "the branch name on the server; unmerged commits stay only in other clones and the server's own reflog/gc window",
        recover:
          "re-push the branch from any clone that still has it; or ask the host to restore it (most hosts keep deleted branches for a while)",
        preview: [
          `git fetch ${r}`,
          `git log --oneline ${r}/${d} --not ${r}/main | head   # unmerged commits`,
          `git push ${r} --delete ${d} --dry-run`,
        ],
        backup: [`git branch backup/${d.replace(/\//g, "-")} ${r}/${d}`],
        command: [`git push ${r} --delete ${d}`],
        confirm: o.bool("confirm", false),
      }),
    ].join("\n");
  },
});

const large = mk({
  self: "git-large-file-cleanup-planner",
  kh: "កម្មវិធីរៀបចំផែនការសម្អាតឯកសារធំ",
  kind: "guard",
  subj: [
    "the biggest blobs of a repository and a history-rewrite plan (LFS migrate or git filter-repo)",
    "blob ធំបំផុតនៃ repository និងផែនការសរសេរប្រវត្តិឡើងវិញ (LFS migrate ឬ git filter-repo)",
  ],
  extra: E_CMD,
  input: true,
  sensitive: true,
  options: [
    inp(
      "Paste: git rev-list --objects --all | git cat-file --batch-check='%(objecttype) %(objectname) %(objectsize) %(rest)'",
      "បិទភ្ជាប់លទ្ធផលនៃ rev-list --objects --all | cat-file --batch-check។",
    ),
    nu("minMb", 5, 1, 10000, "Only list blobs at least this big (MB).", "រាយតែ blob ធំយ៉ាងហោចនេះ (MB)។"),
    se(
      "method",
      ["lfs", "filter-repo"],
      "lfs",
      "lfs: move files to Git LFS. filter-repo: remove them from history.",
      "lfs៖ ផ្លាស់ឯកសារទៅ Git LFS។ filter-repo៖ លុបចេញពីប្រវត្តិ។",
    ),
    confirmBox(),
  ],
  samples: [
    {
      input:
        "blob 3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a 187400000 assets/video.mp4\nblob a1b2c3d4e5f60718293a4b5c6d7e8f9012345678 9437184 data/dump.sql\ncommit 1111111111111111111111111111111111111111 245\nblob 2222222222222222222222222222222222222222 1200 README.md\n",
      minMb: 5,
    },
    { input: "blob 3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a 187400000 assets/video.mp4\n", method: "filter-repo", confirm: true },
  ],
  run: (o, text) => {
    const min = o.int("minMb", 5, 1, 10000) * 1048576;
    const blobs = needLines(text)
      .map((l) => /^blob\s+[0-9a-f]{7,64}\s+(\d+)\s+(.+)$/.exec(l.trim()))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m) => ({ size: Number(m[1]), path: m[2] }));
    if (!blobs.length) invalid("no blob lines found: use the rev-list | cat-file --batch-check command shown in the option description");
    const big = blobs
      .filter((b) => b.size >= min)
      .sort((a, b) => b.size - a.size)
      .slice(0, 25);
    const L = [
      `Blobs read: ${blobs.length}; at or above ${humanBytes(min)}: ${big.length}`,
      "",
      ...big.map((b) => `  ${humanBytes(b.size).padStart(10)}  ${b.path}`),
      "",
    ];
    if (!big.length) return [...L, "Nothing to clean at this threshold."].join("\n");
    const paths = [...new Set(big.map((b) => b.path))].filter((p) => !p.startsWith("-") && !/[\n"']/.test(p));
    const lfs = o.choice("method", ["lfs", "filter-repo"] as const, "lfs") === "lfs";
    return [
      ...L,
      destructive({
        title: "this REWRITES HISTORY: every commit id after the first affected commit changes",
        lost: "nothing if the backup is kept, but all clones, open pull requests and tags that point to old commits become invalid; everyone must re-clone",
        recover: "from the mirror backup below; the old commits also stay in the host until it garbage-collects them",
        preview: [
          "git count-objects -vH",
          "git lfs migrate info --everything --above=" + `${Math.max(1, Math.floor(min / 1048576))}MB   # needs git-lfs`,
        ],
        backup: ["git clone --mirror <url> ../repo-backup.git   # full copy of every ref", "git bundle create ../repo-backup.bundle --all"],
        command: lfs
          ? [
              `git lfs migrate import --everything --include=${paths
                .slice(0, 20)
                .map((p) => sq(p))
                .join(",")}`,
              "git push --force-with-lease --all   # only after the team agreed; protected branches may refuse it",
            ]
          : [
              "# git filter-repo is a separate tool (https://github.com/newren/git-filter-repo); run it in a FRESH clone",
              `git filter-repo ${paths
                .slice(0, 20)
                .map((p) => `--path ${sq(p)}`)
                .join(" ")} --invert-paths`,
              "git remote add origin <url>   # filter-repo removes remotes on purpose",
              "git push --force-with-lease --all origin",
            ],
        confirm: o.bool("confirm", false),
      }),
      "",
      "# Afterwards: expire old objects only when you are sure: git reflog expire --expire=now --all && git gc --prune=now (see the gc generator for its warnings).",
    ].join("\n");
  },
});

const dupTags = mk({
  self: "git-duplicate-tag-analyzer",
  kh: "កម្មវិធីវិភាគ tag ស្ទួន",
  kind: "analyze",
  subj: [
    "tag lists for duplicates: same commit under several names, case-only and `v`-prefix duplicates",
    "បញ្ជី tag សម្រាប់ស្ទួន៖ commit តែមួយក្រោមឈ្មោះច្រើន ស្ទួនតែអក្សរធំតូច និងស្ទួនបុព្វបទ `v`",
  ],
  input: true,
  options: [
    inp(
      "Paste `git show-ref --tags` (sha refs/tags/name) or one tag name per line.",
      "បិទភ្ជាប់ `git show-ref --tags` ឬឈ្មោះ tag មួយក្នុងមួយបន្ទាត់។",
    ),
  ],
  samples: [
    {
      input:
        "3f2a1b0 refs/tags/v1.0.0\n3f2a1b0 refs/tags/release-1\n9c8d7e6 refs/tags/V1.0.0\n1111111 refs/tags/1.0.0\n2222222 refs/tags/v2.0\n3333333 refs/tags/v2.0.0\n",
    },
    { input: "v1.0.0\nv1.1.0\nv1.2.0\n" },
  ],
  run: (_o, text) => {
    const tags = needLines(text)
      .map((l) => {
        const m = /^([0-9a-f]{7,64})\s+refs\/tags\/(\S+?)(\^\{\})?$/.exec(l.trim());
        return m ? { sha: m[1], name: m[2], peeled: !!m[3] } : { sha: "", name: l.trim().replace(/^refs\/tags\//, ""), peeled: false };
      })
      .filter((t) => !t.peeled);
    const L: string[] = [`Tags read: ${tags.length}`, ""];
    const group = (key: (t: (typeof tags)[number]) => string, label: string) => {
      const m = new Map<string, string[]>();
      for (const t of tags) {
        const k = key(t);
        if (k) m.set(k, [...(m.get(k) ?? []), t.name]);
      }
      const g = [...m.values()].filter((v) => v.length > 1);
      if (g.length) L.push(`${label}:`, ...g.map((v) => `  ${v.join(", ")}`), "");
      return g.length;
    };
    let n = group((t) => t.sha, "Several names on the same commit");
    n += group((t) => t.name.toLowerCase(), "Names that differ only by case (clash on case-insensitive file systems)");
    n += group(
      (t) => t.name.replace(/^v/i, "").replace(/^(\d+\.\d+)$/, "$1.0"),
      "Same version with and without the v prefix or a missing .0",
    );
    if (!n) L.push("No duplicates found.");
    else
      L.push(
        "Suggested steps (preview only): decide the canonical name, then `git tag -d <duplicate>` locally and `git push origin --delete <duplicate>` after the team agrees (see the old-tag planner for the guarded commands).",
      );
    return L.join("\n");
  },
});

const oldTags = mk({
  self: "git-old-tag-cleanup-planner",
  kh: "កម្មវិធីរៀបចំផែនការសម្អាត tag ចាស់",
  kind: "guard",
  subj: [
    "old tags from `name date` lines, keeping release tags, with local and remote deletion behind a confirmation",
    "tag ចាស់ពីបន្ទាត់ `name date` ដោយរក្សា tag ចេញផ្សាយ និងលុបក្នុងម៉ាស៊ីន និង remote បន្ទាប់ពីបញ្ជាក់",
  ],
  extra: E_CMD,
  input: true,
  options: [
    inp(
      "Paste `git for-each-ref refs/tags --format='%(refname:short) %(creatordate:short)'`.",
      "បិទភ្ជាប់ `git for-each-ref refs/tags --format='%(refname:short) %(creatordate:short)'`។",
    ),
    nu("days", 365, 1, 36500, "Tags older than this are candidates.", "tag ចាស់ជាងនេះជាបេក្ខជន។"),
    tx(
      "keep",
      "^v?[0-9]+\\.[0-9]+\\.[0-9]+$",
      "Regular expression of tags that are always kept (release tags).",
      "កន្សោមធម្មតានៃ tag ដែលរក្សាជានិច្ច (tag ចេញផ្សាយ)។",
    ),
    tx("remote", "origin", "Remote name.", "ឈ្មោះ remote។"),
    confirmBox(),
  ],
  samples: [
    { input: "v1.0.0 2024-01-10\nrc-1 2024-02-01\nbuild-77 2025-05-05\nbuild-901 2026-01-10\n", days: 365 },
    { input: "nightly-1 2023-01-01\nnightly-2 2023-01-02\n", days: 30, confirm: true },
  ],
  run: (o, text) => {
    const days = o.int("days", 365, 1, 36500);
    let keep: RegExp;
    const ks = o.str("keep", "") ?? "";
    if (ks.length > 200) invalid("keep pattern is too long");
    try {
      keep = new RegExp(ks || "$^");
    } catch {
      return invalid("keep is not a valid regular expression");
    }
    const r = ident(o.str("remote", "origin") ?? "", "remote", 60);
    const tags = needLines(text)
      .map((l) => /^(\S+)\s+(\d{4}-\d{2}-\d{2})/.exec(l.trim()))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m) => ({ name: m[1], age: ageDays(m[2]) }));
    if (!tags.length) invalid("no `name YYYY-MM-DD` lines found");
    const cand = tags.filter((t) => refOk(t.name) && t.age >= days && !keep.test(t.name));
    const L = [
      `Tags read: ${tags.length}; older than ${days} days and not release tags: ${cand.length}`,
      "",
      ...cand.map((t) => `  ${t.name.padEnd(24)} ${t.age} days old`),
      "",
    ];
    if (!cand.length) return [...L, "Nothing to delete."].join("\n");
    const names = cand.slice(0, 30).map((t) => sq(t.name));
    return [
      ...L,
      destructive({
        title: "deleting tags on the remote affects releases, build links and everyone who fetched them",
        lost: "the tag names (commits stay while a branch reaches them; tags that were the only reference to a commit make it unreachable)",
        recover: "re-create a tag with `git tag <name> <sha>`; save the list below first",
        preview: [
          `git ls-remote --tags ${r} | head -50`,
          ...cand.slice(0, 30).map((t) => `git rev-list -n 1 ${sq(t.name)}   # commit of ${t.name}`),
        ],
        backup: [`git for-each-ref refs/tags --format='%(refname:short) %(objectname)' > ../tags-backup.txt`],
        command: [`git tag -d ${names.join(" ")}`, `git push ${r} --delete ${names.join(" ")}`],
        confirm: o.bool("confirm", false),
      }),
    ].join("\n");
  },
});

const worktree = mk({
  self: "git-unused-worktree-cleanup-generator",
  kh: "កម្មវិធីបង្កើតការសម្អាត worktree ដែលមិនប្រើ",
  kind: "guard",
  subj: [
    "`git worktree list --porcelain` output into prune and remove steps for missing, prunable or finished worktrees",
    "លទ្ធផល `git worktree list --porcelain` ទៅជាជំហាន prune និង remove សម្រាប់ worktree ដែលបាត់ ឬបានបញ្ចប់",
  ],
  extra: E_CMD,
  input: true,
  options: [inp("Paste `git worktree list --porcelain`.", "បិទភ្ជាប់ `git worktree list --porcelain`។"), confirmBox()],
  samples: [
    {
      input:
        "worktree /home/dev/app\nHEAD 3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a\nbranch refs/heads/main\n\nworktree /home/dev/app-hotfix\nHEAD 9c8d7e6a5b4c3d2e1f0a9b8c7d6e5f4a3f2a1b0c\nbranch refs/heads/hotfix\nprunable gitdir file points to non-existent location\n\nworktree /home/dev/app-wip\nHEAD 1111111111111111111111111111111111111111\ndetached\nlocked reason: on USB\n",
    },
    {
      input:
        "worktree /srv/app\nHEAD 3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a\nbranch refs/heads/main\n\nworktree /srv/app-feature\nHEAD 9c8d7e6a5b4c3d2e1f0a9b8c7d6e5f4a3f2a1b0c\nbranch refs/heads/feature\n",
      confirm: true,
    },
  ],
  run: (o, text) => {
    const blocks = text
      .split(/\n\s*\n/)
      .map((b) => b.split(/\r?\n/).filter(Boolean))
      .filter((b) => b.length);
    const wts = blocks
      .map((b) => ({
        path: b.find((l) => l.startsWith("worktree "))?.slice(9) ?? "",
        branch: b
          .find((l) => l.startsWith("branch "))
          ?.slice(7)
          .replace("refs/heads/", ""),
        prunable: b.some((l) => l.startsWith("prunable")),
        locked: b.some((l) => l.startsWith("locked")),
        detached: b.includes("detached"),
        bare: b.includes("bare"),
      }))
      .filter((w) => w.path);
    if (!wts.length) invalid("no worktree entries found: paste `git worktree list --porcelain`");
    const extra = wts.slice(1);
    const L = [
      `Worktrees: ${wts.length} (the first is the main working tree)`,
      ...wts.map(
        (w, i) =>
          `  ${i === 0 ? "main  " : "linked"} ${w.path} ${w.branch ? `[${w.branch}]` : w.detached ? "[detached]" : ""}${w.prunable ? " PRUNABLE" : ""}${w.locked ? " LOCKED" : ""}`,
      ),
      "",
    ];
    const rmv = extra.filter((w) => !w.prunable && !w.locked && !/[\n"]/.test(w.path));
    return [
      ...L,
      destructive({
        title: "removing a worktree deletes its directory, including uncommitted files",
        lost: "uncommitted and untracked files inside the removed worktree directories (commits and branches are not removed)",
        recover: "committed work stays on its branch; uncommitted files only from a backup",
        preview: [
          "git worktree prune -n -v   # entries whose directory is gone (nothing is changed)",
          ...rmv.map((w) => `git -C ${sq(w.path)} status --short   # uncommitted work in ${w.path}`),
        ],
        backup: rmv.map((w) => `git -C ${sq(w.path)} stash push -u -m 'before worktree remove'   # or copy the folder`),
        command: [
          "git worktree prune -v",
          ...rmv.map((w) => `git worktree remove ${sq(w.path)}   # refuses when the worktree is dirty or locked`),
          "# git worktree remove --force <path> only after you reviewed the preview and accept losing its changes",
        ],
        confirm: o.bool("confirm", false),
      }),
    ].join("\n");
  },
});

const objStorage = mk({
  self: "git-object-storage-analyzer",
  kh: "កម្មវិធីវិភាគកន្លែងផ្ទុក object របស់ Git",
  kind: "analyze",
  subj: [
    "`git count-objects -v` numbers: loose versus packed, garbage and the share of each",
    "លេខ `git count-objects -v`៖ loose ទល់ packed សំរាម និងសមាមាត្រនីមួយៗ",
  ],
  input: true,
  options: [inp("Paste `git count-objects -vH` (or -v).", "បិទភ្ជាប់ `git count-objects -vH` (ឬ -v)។")],
  samples: [
    {
      input:
        "count: 1422\nsize: 5.20 MiB\nin-pack: 31870\npacks: 14\nsize-pack: 412.50 MiB\nprune-packable: 3\ngarbage: 2\nsize-garbage: 1.10 MiB",
    },
    { input: "count: 0\nsize: 0 bytes\nin-pack: 120\npacks: 1\nsize-pack: 220 KiB\nprune-packable: 0\ngarbage: 0\nsize-garbage: 0 bytes" },
  ],
  run: (_o, text) => {
    const c = parseCountObjects(needLines(text));
    if (!("count" in c) && !("in-pack" in c)) invalid("no count-objects fields found");
    const loose = c.size ?? 0,
      packed = c["size-pack"] ?? 0,
      total = loose + packed + (c["size-garbage"] ?? 0) || 1;
    const avg = (c["in-pack"] ?? 0) ? Math.round(packed / (c["in-pack"] ?? 1)) : 0;
    return [
      `Loose:   ${c.count ?? 0} objects, ${humanBytes(loose)} (${((loose / total) * 100).toFixed(1)}%)`,
      `Packed:  ${c["in-pack"] ?? 0} objects in ${c.packs ?? 0} pack(s), ${humanBytes(packed)} (${((packed / total) * 100).toFixed(1)}%)`,
      `Garbage: ${c.garbage ?? 0} file(s), ${humanBytes(c["size-garbage"] ?? 0)}`,
      `Average packed object: ${humanBytes(avg)}`,
      `Total on disk (objects): ${humanBytes(total)}`,
      "",
      (c.packs ?? 0) > 1
        ? `Reading: ${c.packs} packs; one pack per repository is the compact state (git repack -a -d).`
        : "Reading: a single pack: compact.",
      (c.count ?? 0) > 1000 ? "Reading: many loose objects; `git gc` packs them." : "Reading: few loose objects.",
      "Sizes are of the object database only (not the working tree).",
    ].join("\n");
  },
});

const packInspect = mk({
  self: "git-packfile-inspector",
  kh: "កម្មវិធីត្រួតពិនិត្យ packfile របស់ Git",
  kind: "analyze",
  subj: [
    "`git verify-pack -v` output: object types, biggest objects, delta chains",
    "លទ្ធផល `git verify-pack -v`៖ ប្រភេទ object object ធំបំផុត និងខ្សែ delta",
  ],
  input: true,
  sensitive: true,
  options: [
    inp("Paste `git verify-pack -v .git/objects/pack/pack-*.idx`.", "បិទភ្ជាប់ `git verify-pack -v .git/objects/pack/pack-*.idx`។"),
    nu("top", 10, 1, 200, "How many largest objects to list.", "ចំនួន object ធំបំផុតដែលត្រូវរាយ។"),
  ],
  samples: [
    {
      input:
        "3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a commit 245 160 12\na1b2c3d4e5f60718293a4b5c6d7e8f9012345678 blob 187400000 90112345 172\n9c8d7e6a5b4c3d2e1f0a9b8c7d6e5f4a3f2a1b0c tree 120 98 90112517\n1111111111111111111111111111111111111111 blob 4000 310 90112615 1 a1b2c3d4e5f60718293a4b5c6d7e8f9012345678\nnon delta: 3 objects\nchain length = 1: 1 object\n.git/objects/pack/pack-1.pack: ok\n",
      top: 5,
    },
    { input: "3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a blob 100 90 12\nnon delta: 1 object\n" },
  ],
  run: (o, text) => {
    const objs = needLines(text)
      .map((l) => /^([0-9a-f]{40,64})\s+(commit|tree|blob|tag)\s+(\d+)\s+(\d+)\s+(\d+)(?:\s+(\d+)\s+[0-9a-f]{40,64})?$/.exec(l.trim()))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m) => ({ sha: m[1], type: m[2], size: Number(m[3]), packed: Number(m[4]), depth: m[6] ? Number(m[6]) : 0 }));
    if (!objs.length) invalid("no verify-pack object lines found");
    const by: Record<string, { n: number; size: number; packed: number }> = {};
    for (const x of objs) {
      const t = (by[x.type] ??= { n: 0, size: 0, packed: 0 });
      t.n++;
      t.size += x.size;
      t.packed += x.packed;
    }
    const deltas = objs.filter((x) => x.depth > 0).length;
    const L = [
      `Objects: ${objs.length}; deltified: ${deltas} (${((deltas / objs.length) * 100).toFixed(0)}%); longest chain: ${Math.max(0, ...objs.map((x) => x.depth))}`,
      "",
      ...Object.entries(by).map(
        ([t, v]) =>
          `  ${t.padEnd(7)} ${String(v.n).padStart(7)} objects  ${humanBytes(v.size).padStart(10)} raw  ${humanBytes(v.packed).padStart(10)} in pack`,
      ),
      "",
      `Largest ${o.int("top", 10, 1, 200)} objects:`,
      ...[...objs]
        .sort((a, b) => b.size - a.size)
        .slice(0, o.int("top", 10, 1, 200))
        .map((x) => `  ${humanBytes(x.size).padStart(10)}  ${x.type}  ${x.sha.slice(0, 12)}`),
      "",
      "Find the path of a blob: git rev-list --objects --all | grep <sha-prefix>",
    ];
    return L.join("\n");
  },
});

export const cleanupMoreTools: Record<string, GitTool> = {
  "git-ignored-file-cleanup-planner": ignored,
  "git-stale-branch-cleanup-planner": stale,
  "git-remote-reference-cleanup-generator": remoteRefs,
  "git-large-file-cleanup-planner": large,
  "git-duplicate-tag-analyzer": dupTags,
  "git-old-tag-cleanup-planner": oldTags,
  "git-unused-worktree-cleanup-generator": worktree,
  "git-object-storage-analyzer": objStorage,
  "git-packfile-inspector": packInspect,
};
void bo;
void items;
void oneLine;
void relPath;
void parseCron;
void assess;
void parseCommand;
