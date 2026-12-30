/* Git Cleanup and Maintenance Tools (agent D), part 3: size/performance advice, graph and index maintenance, backups, scripts, schedules and the impact analyzer. */
import { destructive, mk, needLines } from "../core/d-clean-kit";
import { items, ident, oneLine } from "../core/d-kit";
import { bo, inp, invalid, nu, se, sq, tx, type GitTool } from "../core/c-kit";
import { assess, parseCommand } from "../core/git-cli";
import { humanBytes, parseCountObjects } from "../core/git-log";
import { parseCron } from "../../cron/core/cron-parse";

const E_CMD: [string, string] = [
  "Commands are text for you to review and run; nothing is executed here. Read the warning and run the preview before any destructive step.",
  "ពាក្យបញ្ជាជាអត្ថបទសម្រាប់អ្នកពិនិត្យ និងរត់ គ្មានអ្វីត្រូវបានដំណើរការនៅទីនេះទេ។ អានការព្រមាន និងរត់ការមើលជាមុនមុនជំហានបំផ្លាញ។",
];
const COUNT =
  "count: 1422\nsize: 5.20 MiB\nin-pack: 31870\npacks: 14\nsize-pack: 412.50 MiB\nprune-packable: 3\ngarbage: 2\nsize-garbage: 1.10 MiB";
const COUNT2 = "count: 10\nsize: 40 KiB\nin-pack: 900\npacks: 1\nsize-pack: 1.50 GiB\nprune-packable: 0\ngarbage: 0\nsize-garbage: 0 bytes";

const advisor = mk({
  self: "git-repository-size-optimization-advisor",
  kh: "កម្មវិធីណែនាំការបង្កើនប្រសិទ្ធភាពទំហំ repository",
  kind: "analyze",
  subj: [
    "repository size numbers into ordered, safest-first optimisation advice",
    "លេខទំហំ repository ទៅជាដំបូន្មានបង្កើនប្រសិទ្ធភាពតាមលំដាប់ដែលសុវត្ថិភាពមុន",
  ],
  input: true,
  options: [
    inp("Paste `git count-objects -vH`.", "បិទភ្ជាប់ `git count-objects -vH`។"),
    nu("workingMb", 0, 0, 1000000, "Optional: size of the working tree in MB.", "ជាជម្រើស៖ ទំហំ working tree គិតជា MB។"),
  ],
  samples: [{ input: COUNT }, { input: COUNT2, workingMb: 800 }],
  run: (o, text) => {
    const c = parseCountObjects(needLines(text));
    if (!("in-pack" in c) && !("count" in c)) invalid("no count-objects fields found");
    const pack = c["size-pack"] ?? 0,
      A: string[] = [];
    A.push("1. (safe) git gc          packs loose objects and drops garbage; keeps everything reachable");
    if ((c.packs ?? 0) > 1) A.push("2. (safe) git repack -a -d -b   merge the packs and write a bitmap");
    if (pack > 500 * 1048576) A.push("3. (clone size) git clone --filter=blob:none  a partial clone for new machines; or --depth=1 for CI");
    if (pack > 1024 ** 3)
      A.push(
        "4. (history) find the largest blobs (large file planner); move binaries to Git LFS. Rewrites history: needs the whole team and a backup",
      );
    if ((o.int("workingMb", 0, 0, 1000000) ?? 0) > 500)
      A.push("5. (working tree) git sparse-checkout set <folders>   check out only what you need");
    A.push("6. (hosting) very large repositories: split by component, or use a monorepo tool with a partial clone and fsmonitor");
    return [
      `Pack size: ${humanBytes(pack)}; loose: ${humanBytes(c.size ?? 0)}; packs: ${c.packs ?? 0}`,
      "",
      "Advice (safest first; steps 4 and above change workflows or history):",
      ...A,
      "",
      "Measure again with `git count-objects -vH` after each step.",
    ].join("\n");
  },
});

const perf = mk({
  self: "git-repository-performance-analyzer",
  kh: "កម្មវិធីវិភាគដំណើរការ repository",
  kind: "analyze",
  subj: [
    "slow-command symptoms into config fixes (fsmonitor, untrackedcache, commit-graph, preloadindex, partial clone)",
    "រោគសញ្ញាបញ្ជាយឺតទៅជាការកែ config (fsmonitor, untrackedcache, commit-graph, preloadindex, partial clone)",
  ],
  options: [
    se(
      "symptom",
      ["status-slow", "log-slow", "fetch-slow", "clone-slow", "checkout-slow", "everything-slow"],
      "status-slow",
      "Which command is slow.",
      "បញ្ជាមួយណាយឺត។",
    ),
    nu("files", 50000, 0, 100000000, "Approximate number of tracked files.", "ចំនួនឯកសារដែល track ប្រហែល។"),
    se("os", ["linux", "macos", "windows"], "linux", "Operating system.", "ប្រព័ន្ធប្រតិបត្តិការ។"),
  ],
  samples: [{}, { symptom: "clone-slow", os: "windows", files: 300000 }],
  run: (o) => {
    const s = o.choice(
        "symptom",
        ["status-slow", "log-slow", "fetch-slow", "clone-slow", "checkout-slow", "everything-slow"] as const,
        "status-slow",
      ),
      files = o.int("files", 50000, 0, 100000000),
      os = o.choice("os", ["linux", "macos", "windows"] as const, "linux");
    const F: Record<string, string[]> = {
      "status-slow": [
        "git config core.fsmonitor true   # built-in file-system monitor (Git 2.37+ on macOS/Windows)",
        "git config core.untrackedCache true",
        "git config core.preloadIndex true",
        ...(files > 100000 ? ["git sparse-checkout init --cone   # then: git sparse-checkout set <folders>"] : []),
      ],
      "log-slow": [
        "git commit-graph write --reachable --changed-paths",
        "git config fetch.writeCommitGraph true",
        "git config core.commitGraph true",
      ],
      "fetch-slow": [
        "git config fetch.parallel 4",
        "git config fetch.negotiationAlgorithm skipping",
        "git maintenance run --task=prefetch",
      ],
      "clone-slow": [
        "git clone --filter=blob:none <url>   # partial clone: blobs on demand",
        "git clone --depth=1 <url>   # shallow: CI only (history is cut)",
      ],
      "checkout-slow": [
        "git config core.preloadIndex true",
        "git sparse-checkout set <folders>",
        ...(os === "windows" ? ["git config core.fscache true   # Git for Windows"] : []),
      ],
      "everything-slow": ["git maintenance start", "git config core.fsmonitor true", "git config core.untrackedCache true", "git gc"],
    };
    return [
      `Symptom: ${s}; ~${files} tracked files; ${os}`,
      "",
      "Try, one at a time, and time it before and after (time git status):",
      ...F[s].map((l) => `  ${l}`),
      "",
      "Also check: antivirus scanning the .git folder (add an exclusion), a network drive (move the repository to local disk), and a huge .gitignore-less build folder.",
      "Settings are per repository (no --global) so you can measure and undo with `git config --unset <key>`.",
    ].join("\n");
  },
});

const cgraph = mk({
  self: "git-commit-graph-maintenance-generator",
  kh: "កម្មវិធីបង្កើតការថែទាំ commit-graph",
  kind: "gen",
  subj: ["commit-graph write, verify and auto-update settings", "ការសរសេរ ផ្ទៀងផ្ទាត់ commit-graph និងការកំណត់ធ្វើបច្ចុប្បន្នភាពស្វ័យប្រវត្តិ"],
  extra: E_CMD,
  options: [
    bo(
      "changedPaths",
      true,
      "--changed-paths: Bloom filters, speeds up `git log -- path`.",
      "--changed-paths៖ Bloom filter ធ្វើឱ្យ `git log -- path` លឿន។",
    ),
    bo("split", true, "--split: write incremental graph files.", "--split៖ សរសេរឯកសារ graph ជាបន្ដបន្ទាប់។"),
  ],
  samples: [{}, { changedPaths: false, split: false }],
  run: (o) =>
    [
      "git commit-graph write --reachable" +
        (o.bool("changedPaths", true) ? " --changed-paths" : "") +
        (o.bool("split", true) ? " --split" : ""),
      "git commit-graph verify   # read-only check",
      "git config fetch.writeCommitGraph true   # keep it fresh after fetch",
      "git config core.commitGraph true",
      "",
      "# The commit-graph is a cache: deleting .git/objects/info/commit-graph* is harmless, Git rebuilds it.",
    ].join("\n"),
});

const midx = mk({
  self: "git-multi-pack-index-maintenance-generator",
  kh: "កម្មវិធីបង្កើតការថែទាំ multi-pack-index",
  kind: "gen",
  subj: ["multi-pack-index write, verify, expire and repack", "ការសរសេរ ផ្ទៀងផ្ទាត់ expire និង repack នៃ multi-pack-index"],
  extra: E_CMD,
  options: [
    bo("bitmap", true, "--bitmap: write a multi-pack bitmap (Git 2.34+).", "--bitmap៖ សរសេរ bitmap ពហុ pack (Git 2.34+)។"),
    nu("batchMb", 2048, 1, 100000, "Batch size for `multi-pack-index repack` in MB.", "ទំហំ batch សម្រាប់ `multi-pack-index repack` គិតជា MB។"),
  ],
  samples: [{}, { bitmap: false, batchMb: 512 }],
  run: (o) =>
    [
      "git multi-pack-index write" + (o.bool("bitmap", true) ? " --bitmap" : ""),
      "git multi-pack-index verify   # read-only check",
      "git multi-pack-index expire   # drops packs that the index fully covers",
      `git multi-pack-index repack --batch-size=${o.int("batchMb", 2048, 1, 100000) * 1048576}`,
      "git config core.multiPackIndex true",
      "",
      "# The MIDX is a cache over existing packs; removing .git/objects/pack/multi-pack-index loses nothing.",
    ].join("\n"),
});

const backup = mk({
  self: "git-repository-backup-verification-generator",
  kh: "កម្មវិធីបង្កើតការផ្ទៀងផ្ទាត់ការបម្រុងទុក repository",
  kind: "gen",
  subj: [
    "a backup (bundle or mirror) plus the checks that prove it can be restored",
    "ការបម្រុងទុក (bundle ឬ mirror) និងការពិនិត្យដែលបញ្ជាក់ថាអាចស្តារវិញបាន",
  ],
  extra: E_CMD,
  options: [
    se(
      "method",
      ["bundle", "mirror"],
      "bundle",
      "bundle: one file with every ref. mirror: a bare clone you can update.",
      "bundle៖ ឯកសារមួយមាន ref ទាំងអស់។ mirror៖ bare clone ដែលអាចធ្វើបច្ចុប្បន្នភាព។",
    ),
    tx("name", "repo", "Backup name (letters, digits, - _ .).", "ឈ្មោះបម្រុង (អក្សរ លេខ - _ .)។"),
  ],
  samples: [{}, { method: "mirror", name: "shop-api" }],
  run: (o) => {
    const n = ident(o.str("name", "repo") ?? "", "name", 60);
    return o.choice("method", ["bundle", "mirror"] as const, "bundle") === "bundle"
      ? [
          `git bundle create ../${n}.bundle --all`,
          `git bundle verify ../${n}.bundle   # checks completeness`,
          `sha256sum ../${n}.bundle > ../${n}.bundle.sha256   # macOS: shasum -a 256`,
          "",
          "# Prove the restore works in a scratch folder:",
          `git clone ../${n}.bundle /tmp/${n}-restore-test && git -C /tmp/${n}-restore-test fsck --full && git -C /tmp/${n}-restore-test log --oneline -3`,
          `rm -rf /tmp/${n}-restore-test   # removes only the test clone`,
        ].join("\n")
      : [
          `git clone --mirror <url> ../${n}.git`,
          `git -C ../${n}.git fsck --full`,
          `git -C ../${n}.git for-each-ref | wc -l   # compare with the live repository`,
          "# Update later: git -C ../" + n + ".git remote update --prune",
          "",
          "# A mirror holds refs, not hooks, LFS objects or host settings (issues, pull requests): back those up separately.",
        ].join("\n");
  },
});

const script = mk({
  self: "git-repository-maintenance-script-generator",
  kh: "កម្មវិធីបង្កើត script ថែទាំ repository",
  kind: "gen",
  subj: [
    "a safe maintenance script: fetch --prune, gc, commit-graph, fsck, with logging",
    "script ថែទាំដែលមានសុវត្ថិភាព៖ fetch --prune, gc, commit-graph, fsck ជាមួយកំណត់ហេតុ",
  ],
  extra: E_CMD,
  options: [
    tx("path", ".", "Repository path.", "ផ្លូវ repository។"),
    bo("fetch", true, "Run fetch --prune --tags first.", "រត់ fetch --prune --tags មុន។"),
    bo("fsck", true, "Finish with a read-only fsck.", "បញ្ចប់ដោយ fsck អានតែប៉ុណ្ណោះ។"),
  ],
  samples: [{}, { path: "/srv/git/app", fetch: false, fsck: false }],
  file: "maintain.sh",
  run: (o) => {
    const p = oneLine(o.str("path", ".") ?? ".", "path", 200);
    if (/^-/.test(p)) invalid("path must not start with -");
    return [
      "#!/usr/bin/env bash",
      "set -euo pipefail",
      `cd ${sq(p)}`,
      'log() { printf "%s %s\\n" "$(date -u +%FT%TZ)" "$*"; }',
      "log 'before:'; git count-objects -vH",
      ...(o.bool("fetch", true) ? ["log 'fetch'; git fetch --prune --tags --quiet"] : []),
      "log 'gc (default expiry: keeps recent unreachable objects)'; git gc --quiet",
      "log 'commit-graph'; git commit-graph write --reachable --changed-paths",
      ...(o.bool("fsck", true) ? ["log 'fsck (read-only)'; git fsck --no-dangling"] : []),
      "log 'after:'; git count-objects -vH",
      "# This script never uses --prune=now, clean, reset or branch deletion.",
    ].join("\n");
  },
});

const sched = mk({
  self: "git-scheduled-maintenance-generator",
  kh: "កម្មវិធីបង្កើតកាលវិភាគថែទាំ Git",
  kind: "gen",
  subj: [
    "a scheduler entry (cron, systemd timer or Windows Task Scheduler) that runs `git maintenance`",
    "ធាតុកាលវិភាគ (cron, systemd timer ឬ Windows Task Scheduler) ដែលរត់ `git maintenance`",
  ],
  extra: E_CMD,
  options: [
    se("scheduler", ["cron", "systemd", "windows"], "cron", "Scheduler.", "កម្មវិធីកាលវិភាគ។"),
    tx("cron", "0 3 * * 0", "Cron expression (weekly, Sunday 03:00).", "កន្សោម cron (រៀងរាល់សប្តាហ៍ ថ្ងៃអាទិត្យ 03:00)។"),
    tx("repo", "/srv/git/app", "Repository path.", "ផ្លូវ repository។"),
  ],
  samples: [{}, { scheduler: "systemd", repo: "/srv/git/app" }],
  run: (o) => {
    const repo = oneLine(o.str("repo", "") ?? "", "repo", 200);
    if (!/^[A-Za-z0-9_./: \\-]+$/.test(repo) || /^-/.test(repo)) invalid("repo path has characters that are not allowed");
    const k = o.choice("scheduler", ["cron", "systemd", "windows"] as const, "cron");
    if (k === "cron") {
      const e = oneLine(o.str("cron", "") ?? "", "cron", 60),
        v = parseCron(e, "unix");
      if (!v.ok) invalid(`cron expression is not valid: ${v.issues[0]?.msg[0] ?? ""}`);
      return [
        `# crontab -e   (review with crontab -l; remove the line to stop)`,
        `${e} cd ${sq(repo)} && git maintenance run --schedule=weekly >> "$HOME/git-maintenance.log" 2>&1`,
        "",
        "# Git can install its own schedule instead: git maintenance start",
      ].join("\n");
    }
    if (k === "systemd")
      return [
        "# ~/.config/systemd/user/git-maintenance.service",
        "[Service]",
        "Type=oneshot",
        `WorkingDirectory=${repo}`,
        "ExecStart=/usr/bin/git maintenance run --schedule=weekly",
        "",
        "# ~/.config/systemd/user/git-maintenance.timer",
        "[Timer]",
        "OnCalendar=Sun *-*-* 03:00:00",
        "Persistent=true",
        "",
        "[Install]",
        "WantedBy=timers.target",
        "",
        "# systemctl --user daemon-reload && systemctl --user enable --now git-maintenance.timer",
        "# Check: systemctl --user list-timers",
      ].join("\n");
    return [
      "# PowerShell",
      `$action  = New-ScheduledTaskAction -Execute 'git.exe' -Argument 'maintenance run --schedule=weekly' -WorkingDirectory '${repo.replace(/'/g, "''")}'`,
      "$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 3am",
      "Register-ScheduledTask -TaskName 'GitMaintenance' -Action $action -Trigger $trigger",
      "# Remove later: Unregister-ScheduledTask -TaskName 'GitMaintenance'",
      "# or let Git do it: git maintenance start",
    ].join("\n");
  },
});

const impact = mk({
  self: "git-cleanup-impact-analyzer",
  kh: "កម្មវិធីវិភាគផលប៉ះពាល់នៃការសម្អាត",
  kind: "analyze",
  subj: [
    "a git cleanup command: what it deletes, whether it is recoverable, and the safer first step",
    "ពាក្យបញ្ជាសម្អាត git៖ អ្វីដែលវាលុប អាចស្តារវិញបានទេ និងជំហានសុវត្ថិភាពជាងមុន",
  ],
  input: true,
  options: [inp("Paste one cleanup command, for example `git clean -fdx`.", "បិទភ្ជាប់ពាក្យបញ្ជាសម្អាតមួយ ឧទាហរណ៍ `git clean -fdx`។")],
  samples: [{ input: "git clean -fdx" }, { input: "git gc --prune=now --aggressive" }],
  run: (_o, text) => {
    const line = needLines(text)[0]?.trim() ?? "";
    const p = parseCommand(line);
    if (!p.ok) invalid(`could not parse the command: ${p.error ?? "unknown"}`);
    const L = [`Command: ${line}`, `Subcommand: ${p.sub}${p.mode ? ` ${p.mode}` : ""}`, ""];
    const F = assess(p);
    const has = (...n: string[]) => p.flags.some((f) => n.includes(f.name) || n.includes(f.raw));
    const K: string[] = [];
    if (p.sub === "clean")
      K.push(
        has("-n", "--dry-run") ? "Dry run: removes nothing." : "Deletes UNTRACKED files for good (not in any commit).",
        ...(/x/.test(p.flags.map((f) => f.raw).join("")) ? ["-x also deletes ignored files such as .env and local settings."] : []),
        "Safer first step: the same command with -n.",
      );
    else if (p.sub === "gc")
      K.push(
        p.flags.some((f) => /prune=now/.test(f.raw))
          ? "--prune=now deletes unreachable objects at once: abandoned commits cannot be recovered afterwards."
          : "Packs objects; unreachable objects survive the default 2-week grace period.",
        "Safer first step: git count-objects -vH, then plain `git gc`.",
      );
    else if (p.sub === "prune")
      K.push(has("-n", "--dry-run") ? "Dry run." : "Deletes unreachable loose objects permanently.", "Safer first step: git prune -n -v.");
    else if (p.sub === "reflog" && p.mode === "expire")
      K.push("Removes reflog entries: the main way to recover lost commits.", "Safer first step: git reflog show to see what is there.");
    else if (p.sub === "branch" && has("-D", "-d", "--delete"))
      K.push(
        has("-D")
          ? "Deletes a branch even if unmerged: its commits become reachable only through the reflog."
          : "Deletes a branch only if merged.",
        "Safer first step: git branch --no-merged <base>.",
      );
    else if (p.sub === "tag" && has("-d", "--delete"))
      K.push("Deletes a tag locally. With `git push --delete` it also disappears on the server.");
    else if (p.sub === "worktree")
      K.push("`worktree remove` deletes the folder with its uncommitted files; --force skips the dirty check.");
    else if (p.sub === "filter-branch" || p.sub === "filter-repo")
      K.push("Rewrites every commit id; all clones must be re-cloned. Needs a full backup first.");
    else K.push("This is not one of the cleanup commands this tool classifies; see the assessment below.");
    return [
      ...L,
      ...K.map((k) => `- ${k}`),
      "",
      F.length ? "Assessment of risky parts:" : "No additional risks found by the command assessment.",
      ...F.map((f) => `  [${f.severity}] ${f.text}`),
      "",
      "Backup first: git bundle create ../backup.bundle --all",
    ].join("\n");
  },
});

export const cleanupExtraTools: Record<string, GitTool> = {
  "git-repository-size-optimization-advisor": advisor,
  "git-repository-performance-analyzer": perf,
  "git-commit-graph-maintenance-generator": cgraph,
  "git-multi-pack-index-maintenance-generator": midx,
  "git-repository-backup-verification-generator": backup,
  "git-repository-maintenance-script-generator": script,
  "git-scheduled-maintenance-generator": sched,
  "git-cleanup-impact-analyzer": impact,
};
void destructive;
void items;
