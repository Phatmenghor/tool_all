/* Git Remote & Synchronization Tools part 2 (agent A): push configuration, synchronisation, forks, comparison, cleanup, prune, lease, dry run, pull strategy, connectivity and migration. */
import { gitLine, quoteArg, type Shell } from "../core/git-cli";
import { bo, c, destructive, fail, inp, line, mk, need, out, readLines, se, tx, type GitTool } from "../core/git-common";
import { checkRefName } from "../core/git-refs";
import { parseGitUrl, stripCredentials } from "../core/git-url";
import { blocks, cfgLine, scopeOpt } from "../core/a-kit";

const R = ["git-remote", "git-cli"];
const SH = (o: { choice: <T extends string>(n: string, c: readonly T[], d: T) => T }): Shell =>
  o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
const name = (o: Parameters<typeof line>[0], k: string, d: string): string => {
  const v = line(o, k, d, true);
  if (v.startsWith("-") || !checkRefName(v, { branch: true }).ok) fail("aBadRef", { name: k, detail: "invalid name" });
  return v;
};

const pushCfg = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការកំណត់ Push របស់ Git Remote",
  ov: [
    "Generates push configuration: push.default, push.followTags, push.autoSetupRemote, a separate push URL and extra push refspecs for one remote.",
    "បង្កើតការកំណត់ push៖ push.default, push.followTags, push.autoSetupRemote URL push ដាច់ដោយឡែក និង refspec push បន្ថែមសម្រាប់ remote មួយ។",
  ],
  opts: [
    c("remote"),
    se("pushDefault", ["simple", "current", "upstream", "nothing"], "simple", "push.default value.", "តម្លៃ push.default។"),
    bo(
      "followTags",
      true,
      "push.followTags true: annotated tags that point at pushed commits go along.",
      "push.followTags true៖ annotated tag ដែលចង្អុលទៅ commit ដែលបាន push ទៅជាមួយ។",
    ),
    bo("autoSetup", true, "push.autoSetupRemote true (Git 2.37+).", "push.autoSetupRemote true (Git 2.37+)។"),
    tx("pushUrl", "", "Separate push URL (without credentials), empty for none.", "URL push ដាច់ដោយឡែក (គ្មានព័ត៌មានសម្ងាត់) ទទេសម្រាប់គ្មាន។"),
    tx(
      "pushRefspec",
      "",
      "Extra push refspec such as refs/heads/main:refs/heads/main, empty for none.",
      "refspec push បន្ថែម ឧទាហរណ៍ refs/heads/main:refs/heads/main ទទេសម្រាប់គ្មាន។",
    ),
    scopeOpt,
    c("shell"),
  ],
  s: [
    { remote: "origin" },
    { remote: "origin", pushUrl: "git@backup.example.com:team/app.git", pushRefspec: "refs/heads/main:refs/heads/main", scope: "global" },
  ],
  refs: [...R, "git-push", "git-config"],
  run: (o) => {
    const sh = SH(o);
    const sc = o.str("scope", "local") ?? "local";
    const remote = name(o, "remote", "origin");
    const L = ["# Defaults", cfgLine(sc, "push.default", o.str("pushDefault", "simple") ?? "simple", sh)];
    if (o.bool("followTags", true)) L.push(cfgLine(sc, "push.followTags", "true", sh));
    if (o.bool("autoSetup", true)) L.push(cfgLine(sc, "push.autoSetupRemote", "true", sh), "# push.autoSetupRemote needs Git 2.37+");
    const pu = line(o, "pushUrl");
    if (pu) {
      const p = parseGitUrl(pu);
      if (p.error) fail("aBadUrl", { name: "pushUrl" });
      L.push(
        "",
        "# Separate push URL (fetch keeps using the normal URL)",
        gitLine(["remote", "set-url", "--push", remote, stripCredentials(pu)], sh),
      );
      if (p.hasCredentials) L.push("# Credentials were removed from the URL: use SSH or a credential helper.");
    }
    const rs = line(o, "pushRefspec");
    if (rs)
      L.push(
        "",
        "# Extra push refspec (a bare git push then pushes it too)",
        gitLine(["config", "--add", `remote.${remote}.push`, rs], sh),
      );
    return out(L.join("\n"), "git-push-config.txt");
  },
});

const syncGen = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Synchronization របស់ Git Remote",
  ov: [
    "Generates the commands that bring a local branch in line with its remote: fetch, compare, then fast-forward, merge or rebase, with a safe stash step for local changes.",
    "បង្កើតពាក្យបញ្ជាដែលនាំ branch មូលដ្ឋានឲ្យស្របនឹង remote៖ fetch ប្រៀបធៀប បន្ទាប់មក fast-forward merge ឬ rebase ជាមួយជំហាន stash សុវត្ថិភាពសម្រាប់ការផ្លាស់ប្តូរមូលដ្ឋាន។",
  ],
  opts: [
    c("remote"),
    c("branch"),
    se(
      "strategy",
      ["ff-only", "merge", "rebase"],
      "ff-only",
      "How to integrate: ff-only refuses divergence, merge creates a merge commit, rebase replays local commits.",
      "វិធីបញ្ចូល៖ ff-only បដិសេធពេលខុសគ្នា merge បង្កើត merge commit rebase ចាក់ commit មូលដ្ឋានឡើងវិញ។",
    ),
    bo("autostash", true, "Use --autostash so local edits are kept.", "ប្រើ --autostash ដើម្បីរក្សាការកែមូលដ្ឋាន។"),
    c("shell"),
  ],
  s: [
    { remote: "origin", branch: "main" },
    { remote: "origin", branch: "feature/login", strategy: "rebase", autostash: true },
  ],
  refs: [...R, "git-fetch", "git-pull"],
  run: (o) => {
    const sh = SH(o);
    const remote = name(o, "remote", "origin");
    const br = name(o, "branch", "main");
    const st = o.str("strategy", "ff-only") ?? "ff-only";
    const g = (...a: string[]) => gitLine(a, sh);
    const auto = o.bool("autostash", true) ? ["--autostash"] : [];
    const integrate =
      st === "ff-only"
        ? g("merge", "--ff-only", ...auto, `${remote}/${br}`)
        : st === "merge"
          ? g("merge", ...auto, `${remote}/${br}`)
          : g("rebase", ...auto, `${remote}/${br}`);
    return out(
      [
        `# Synchronise ${br} with ${remote}/${br}`,
        g("fetch", "--prune", remote),
        g("status", "--short", "--branch"),
        "",
        "# How far apart? (left = only local, right = only remote)",
        g("rev-list", "--left-right", "--count", `${br}...${remote}/${br}`),
        g("log", "--oneline", "--left-right", `${br}...${remote}/${br}`),
        "",
        "# Integrate",
        g("switch", br),
        integrate,
        st === "rebase" ? "# rebase rewrites your local commits; do not use it on commits others already pulled" : "",
        "",
        "# Verify",
        g("status", "--short", "--branch"),
      ]
        .filter((x, i, a) => x !== "" || a[i - 1] !== "")
        .join("\n"),
      "git-sync.txt",
    );
  },
});

const forkSync = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Synchronization របស់ Fork",
  ov: [
    "Generates the commands that keep a fork up to date with the original repository: add the upstream remote, fetch it, update your branch and push it to your fork.",
    "បង្កើតពាក្យបញ្ជាដែលរក្សា fork ឲ្យទាន់សម័យជាមួយ repository ដើម៖ បន្ថែម remote upstream fetch វា ធ្វើបច្ចុប្បន្នភាព branch របស់អ្នក ហើយ push ទៅ fork របស់អ្នក។",
  ],
  opts: [
    tx(
      "upstreamUrl",
      "https://github.com/original/app.git",
      "URL of the original repository (no credentials).",
      "URL របស់ repository ដើម (គ្មានព័ត៌មានសម្ងាត់)។",
    ),
    c("branch"),
    se("strategy", ["ff-only", "merge", "rebase"], "ff-only", "How to bring the original branch in.", "វិធីនាំ branch ដើមចូល។"),
    c("remote"),
    c("shell"),
  ],
  s: [
    { upstreamUrl: "https://github.com/original/app.git", branch: "main" },
    { upstreamUrl: "git@github.com:original/app.git", branch: "develop", strategy: "rebase", remote: "origin" },
  ],
  refs: [...R, "git-fetch", "git-merge"],
  run: (o) => {
    const sh = SH(o);
    const u = line(o, "upstreamUrl", "", true);
    const p = parseGitUrl(u);
    if (p.error) fail("aBadUrl", { name: "upstreamUrl" });
    const br = name(o, "branch", "main");
    const origin = name(o, "remote", "origin");
    const st = o.str("strategy", "ff-only") ?? "ff-only";
    const g = (...a: string[]) => gitLine(a, sh);
    const L = [
      "# One time: add the original repository as 'upstream'",
      g("remote", "add", "upstream", stripCredentials(u)),
      g("remote", "-v"),
      "",
      "# Every time",
      g("fetch", "upstream", "--prune"),
      g("switch", br),
      st === "rebase"
        ? g("rebase", `upstream/${br}`)
        : st === "merge"
          ? g("merge", `upstream/${br}`)
          : g("merge", "--ff-only", `upstream/${br}`),
      st === "rebase" ? g("push", "--force-with-lease", "--force-if-includes", origin, br) : g("push", origin, br),
    ];
    if (st === "rebase") L.push("# rebase rewrote your branch: the push needs --force-with-lease; never do this on a branch others use");
    if (p.hasCredentials) L.splice(1, 0, "# Credentials were removed from the URL.");
    return out(L.join("\n"), "git-fork-sync.txt");
  },
});

const parseRefs = (t: string): Map<string, string> => {
  const m = new Map<string, string>();
  for (const l of readLines(t)) {
    let x = /^([0-9a-f]{7,64})\s+(\S+)$/.exec(l);
    if (x) {
      m.set(x[2].replace(/^refs\/(heads|remotes|tags)\//, ""), x[1]);
      continue;
    }
    x = /^[* ]\s*(?:remotes\/)?(\S+)(?:\s+->\s+\S+)?(?:\s+([0-9a-f]{7,40}))?/.exec(l);
    if (x && !/^\(HEAD/.test(x[1])) m.set(x[1], x[2] ?? "");
  }
  return m;
};

const branchCompare = mk({
  kind: "parse",
  kh: "ឧបករណ៍ប្រៀបធៀប Remote Branch",
  ov: [
    "Compares two lists of remote branches (git branch -r or git ls-remote --heads output): branches only on one side, and branches that point at different commits.",
    "ប្រៀបធៀបបញ្ជី remote branch ពីរ (លទ្ធផល git branch -r ឬ git ls-remote --heads)៖ branch តែម្ខាង និង branch ដែលចង្អុលទៅ commit ខុសគ្នា។",
  ],
  opts: [inp("Two lists separated by a line with only ---.", "បញ្ជីពីរបំបែកដោយបន្ទាត់ដែលមានតែ ---។")],
  s: [
    { input: "origin/main\norigin/feature/a\norigin/old\n---\norigin/main\norigin/feature/a\norigin/feature/b" },
    {
      input: `${"a".repeat(40)}\trefs/heads/main\n${"b".repeat(40)}\trefs/heads/dev\n---\n${"a".repeat(40)}\trefs/heads/main\n${"c".repeat(40)}\trefs/heads/dev`,
    },
  ],
  refs: [...R, "git-ls-remote", "git-branch"],
  run: (_o, text) => {
    const [a, b] = blocks(need(text)).map(parseRefs);
    const onlyA = [...a.keys()].filter((k) => !b.has(k)).sort();
    const onlyB = [...b.keys()].filter((k) => !a.has(k)).sort();
    const diff = [...a.keys()].filter((k) => b.has(k) && a.get(k) && b.get(k) && a.get(k) !== b.get(k)).sort();
    const same = [...a.keys()].filter((k) => b.has(k)).length - diff.length;
    return out(
      [
        `Only in list 1 (${onlyA.length}): ${onlyA.join(", ") || "-"}`,
        `Only in list 2 (${onlyB.length}): ${onlyB.join(", ") || "-"}`,
        `Different commit (${diff.length}): ${diff.map((k) => `${k} ${a.get(k)!.slice(0, 7)} -> ${b.get(k)!.slice(0, 7)}`).join(", ") || "-"}`,
        `Same (${same})`,
      ].join("\n"),
      "git-remote-branch-compare.txt",
    );
  },
});

const cleanup = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការសម្អាត Remote Branch",
  ov: [
    "Generates the commands that delete remote branches you list: preview with ls-remote and a dry run, a backup bundle, then git push --delete only after you confirm.",
    "បង្កើតពាក្យបញ្ជាលុប remote branch ដែលអ្នករាយ៖ មើលជាមុនដោយ ls-remote និង dry run bundle បម្រុងទុក ហើយ git push --delete តែបន្ទាប់ពីអ្នកបញ្ជាក់។",
  ],
  sensitive: false,
  opts: [
    inp("Remote branches to delete, one per line (without the remote name).", "remote branch ដែលត្រូវលុប មួយក្នុងមួយបន្ទាត់ (គ្មានឈ្មោះ remote)។"),
    c("remote"),
    c("confirm"),
    c("shell"),
  ],
  s: [
    { input: "feature/old\nbugfix/done", remote: "origin" },
    { input: "release/1.0", remote: "origin", confirm: true },
  ],
  refs: [...R, "git-push"],
  run: (o, text) => {
    const sh = SH(o);
    const remote = name(o, "remote", "origin");
    const brs = readLines(text).map((b) => b.replace(new RegExp(`^(remotes/)?${remote}/`), ""));
    for (const b of brs) if (b.startsWith("-") || !checkRefName(b, { branch: true }).ok) fail("aBadRef", { name: "branch", detail: b });
    const prot = brs.filter((b) => /^(main|master|develop|trunk|release\/.*|production)$/.test(b));
    const g = (...a: string[]) => gitLine(a, sh);
    return out(
      destructive({
        warn: `Deleting ${brs.length} branch(es) on ${remote} removes them for everyone. ${prot.length ? `PROTECTED-LOOKING NAMES: ${prot.join(", ")}. ` : ""}Recovery needs a clone that still has the commits.`,
        preview: [
          g("ls-remote", "--heads", remote, ...brs.map((b) => `refs/heads/${b}`)),
          g("push", "--dry-run", "--delete", remote, ...brs),
        ],
        backup: [g("fetch", remote), g("bundle", "create", "before-remote-cleanup.bundle", ...brs.map((b) => `${remote}/${b}`))],
        command: [g("push", "--delete", remote, ...brs)],
        confirm: o.bool("confirm"),
        recover: "git push <remote> <hash>:refs/heads/<branch> from any clone, or git fetch the bundle.",
      }),
      "git-remote-cleanup.txt",
    );
  },
});

const prune = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Remote Prune",
  ov: [
    "Generates the commands that remove stale remote-tracking branches: a dry run first, then git remote prune, git fetch --prune and the fetch.prune setting.",
    "បង្កើតពាក្យបញ្ជាលុប remote-tracking branch ដែលហួសសម័យ៖ dry run មុន បន្ទាប់មក git remote prune git fetch --prune និងការកំណត់ fetch.prune។",
  ],
  opts: [c("remote"), bo("config", true, "Also show the fetch.prune configuration.", "បង្ហាញការកំណត់ fetch.prune ផងដែរ។"), c("shell")],
  s: [{ remote: "origin" }, { remote: "upstream", config: false }],
  refs: [...R, "git-fetch"],
  run: (o) => {
    const sh = SH(o);
    const r = name(o, "remote", "origin");
    const g = (...a: string[]) => gitLine(a, sh);
    return out(
      [
        "# 1. What would be removed (nothing changes)",
        g("remote", "prune", "--dry-run", r),
        "",
        "# 2. Remove the stale remote-tracking branches (local refs only; the remote is untouched)",
        g("remote", "prune", r),
        "# same effect while fetching",
        g("fetch", "--prune", r),
        ...(o.bool("config", true) ? ["", "# Always prune on fetch", g("config", "--global", "fetch.prune", "true")] : []),
      ].join("\n"),
      "git-remote-prune.txt",
    );
  },
});

const lease = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Push Force-With-Lease",
  ov: [
    "Generates a safe forced push: --force-with-lease with the exact expected commit and --force-if-includes, preceded by a fetch, a preview and a backup. A plain --force is never produced.",
    "បង្កើត push បង្ខំដោយសុវត្ថិភាព៖ --force-with-lease ជាមួយ commit ដែលរំពឹងពិតប្រាកដ និង --force-if-includes មុនដោយ fetch ការមើលជាមុន និងការបម្រុងទុក។ --force ធម្មតាមិនត្រូវបានបង្កើតទេ។",
  ],
  limPlus: ["Never use it on a protected or shared branch.", "កុំប្រើវាលើ branch ដែលត្រូវបានការពារ ឬចែករំលែក។"],
  opts: [
    c("remote"),
    c("branch", "feature/login"),
    tx(
      "expect",
      "",
      "Commit you expect the remote branch to be at (hash or origin/feature/login). Empty uses the remote-tracking branch.",
      "commit ដែលអ្នករំពឹងថា remote branch នៅ (hash ឬ origin/feature/login)។ ទទេប្រើ remote-tracking branch។",
    ),
    c("confirm"),
    c("shell"),
  ],
  s: [
    { remote: "origin", branch: "feature/login" },
    { remote: "origin", branch: "feature/login", expect: "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d", confirm: true },
  ],
  refs: [...R, "git-push"],
  run: (o) => {
    const sh = SH(o);
    const remote = name(o, "remote", "origin");
    const br = name(o, "branch", "feature/login");
    const ex = line(o, "expect");
    if (ex && (ex.startsWith("-") || /\s/.test(ex))) fail("aBadRef", { name: "expect", detail: "invalid" });
    const g = (...a: string[]) => gitLine(a, sh);
    return out(
      destructive({
        warn: `A forced push replaces ${remote}/${br} with your local ${br}. Commits that exist only on the remote are removed, and teammates who pulled them must reset. ${/^(main|master|develop|trunk)$/.test(br) ? `${br} usually is a protected branch: do not do this. ` : ""}`,
        preview: [
          g("fetch", remote),
          g("log", "--oneline", `${br}..${remote}/${br}`),
          g("push", "--dry-run", "--force-with-lease", remote, br),
        ],
        backup: [g("branch", `backup/${br}`, `${remote}/${br}`), g("bundle", "create", "before-force-push.bundle", `${remote}/${br}`)],
        command: [g("push", `--force-with-lease=${br}:${ex || `${remote}/${br}`}`, "--force-if-includes", remote, br)],
        confirm: o.bool("confirm"),
        recover: `git push ${remote} backup/${br}:${br} --force-with-lease, or git reset to the backup branch`,
      }),
      "git-push-lease.txt",
    );
  },
});

const dryRun = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Push Dry-Run",
  ov: [
    "Generates git push --dry-run (nothing is sent) with the commands that show which commits and tags would go and the verbose and porcelain variants.",
    "បង្កើត git push --dry-run (គ្មានអ្វីត្រូវបានផ្ញើ) ជាមួយពាក្យបញ្ជាដែលបង្ហាញ commit និង tag ណាដែលនឹងទៅ និងទម្រង់ verbose និង porcelain។",
  ],
  opts: [
    c("remote"),
    c("branch"),
    bo("tags", false, "Include --tags.", "បញ្ចូល --tags។"),
    bo("porcelain", false, "Add --porcelain for scripts.", "បន្ថែម --porcelain សម្រាប់ស្គ្រីប។"),
    c("shell"),
  ],
  s: [
    { remote: "origin", branch: "main" },
    { remote: "origin", branch: "main", tags: true, porcelain: true },
  ],
  refs: [...R, "git-push"],
  run: (o) => {
    const sh = SH(o);
    const remote = name(o, "remote", "origin");
    const br = name(o, "branch", "main");
    const g = (...a: string[]) => gitLine(a, sh);
    return out(
      [
        g(
          "push",
          "--dry-run",
          "--verbose",
          ...(o.bool("tags") ? ["--tags"] : []),
          ...(o.bool("porcelain") ? ["--porcelain"] : []),
          remote,
          br,
        ),
        "",
        "# Commits that would be sent",
        g("log", "--oneline", `${remote}/${br}..${br}`),
        "# Tags that exist locally but not on the remote",
        g("push", "--dry-run", "--tags", remote),
        "",
        "# A dry run still contacts the remote (authentication and hooks may run); it never updates refs.",
      ].join("\n"),
      "git-push-dry-run.txt",
    );
  },
});

const pullRebase = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការកំណត់ Pull Rebase",
  ov: [
    "Generates pull behaviour configuration: pull.rebase (false, true, merges, interactive), pull.ff, rebase.autoStash and rebase.updateRefs, with the meaning of each.",
    "បង្កើតការកំណត់ឥរិយាបថ pull៖ pull.rebase (false, true, merges, interactive) pull.ff, rebase.autoStash និង rebase.updateRefs ជាមួយន័យនីមួយៗ។",
  ],
  opts: [
    se("mode", ["rebase", "merge", "ff-only"], "rebase", "Default way git pull integrates.", "វិធីលំនាំដើមដែល git pull បញ្ចូល។"),
    bo("autostash", true, "rebase.autoStash true.", "rebase.autoStash true។"),
    bo("updateRefs", false, "rebase.updateRefs true (Git 2.38+).", "rebase.updateRefs true (Git 2.38+)។"),
    scopeOpt,
    c("shell"),
  ],
  s: [{ mode: "rebase" }, { mode: "ff-only", autostash: false, updateRefs: true, scope: "global" }],
  refs: [...R, "git-pull", "git-config"],
  run: (o) => {
    const sh = SH(o);
    const sc = o.str("scope", "local") ?? "local";
    const m = o.str("mode", "rebase") ?? "rebase";
    const L = [
      cfgLine(sc, "pull.rebase", m === "rebase" ? "true" : "false", sh),
      cfgLine(sc, "pull.ff", m === "ff-only" ? "only" : "true", sh),
    ];
    if (o.bool("autostash", true)) L.push(cfgLine(sc, "rebase.autoStash", "true", sh));
    if (o.bool("updateRefs")) L.push(cfgLine(sc, "rebase.updateRefs", "true", sh), "# rebase.updateRefs needs Git 2.38+");
    L.push(
      "",
      m === "rebase"
        ? "# rebase: your unpushed commits are replayed on top of the remote ones (linear history); never rebase commits others already pulled."
        : m === "merge"
          ? "# merge: a merge commit joins the histories; nothing is rewritten."
          : "# ff-only: pull fails when histories diverged, so you choose merge or rebase consciously (safest).",
    );
    return out(L.join("\n"), "git-pull-config.txt");
  },
});

const connectivity = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការសាកល្បងការតភ្ជាប់ Git Remote",
  ov: [
    "Generates read-only connectivity checks for a remote: git ls-remote, SSH tests with verbose output, HTTPS checks with curl, tracing variables and proxy hints. Certificate verification is never switched off.",
    "បង្កើតការត្រួតពិនិត្យការតភ្ជាប់ដែលអានតែប៉ុណ្ណោះសម្រាប់ remote៖ git ls-remote ការសាកល្បង SSH ជាមួយលទ្ធផលលម្អិត ការត្រួតពិនិត្យ HTTPS ដោយ curl អថេរតាមដាន និងគន្លឹះ proxy។ ការផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រមិនត្រូវបានបិទទេ។",
  ],
  sensitive: true,
  opts: [tx("url", "https://github.com/example/app.git", "Remote URL (no credentials).", "URL remote (គ្មានព័ត៌មានសម្ងាត់)។"), c("shell")],
  s: [{ url: "https://github.com/example/app.git" }, { url: "git@github.com:example/app.git", shell: "powershell" }],
  refs: [...R, "git-ls-remote", "git-http-ssl", "openssh-ssh-config"],
  run: (o) => {
    const sh = SH(o);
    const u = parseGitUrl(line(o, "url", "", true));
    if (u.error) fail("aBadUrl", { name: "url" });
    const url = stripCredentials(u.raw);
    const g = (...a: string[]) => gitLine(a, sh);
    const env = (k: string, v: string, cmd: string) =>
      sh === "bash" ? `${k}=${v} ${cmd}` : sh === "powershell" ? `$env:${k}='${v}'; ${cmd}` : `set ${k}=${v} && ${cmd}`;
    const L = ["# 1. Can Git reach it? (read-only, lists branches)", g("ls-remote", "--heads", url), ""];
    if (u.form === "ssh" || u.form === "scp") {
      const host = u.host;
      L.push(
        "# 2. SSH layer",
        `ssh -T ${quoteArg(`${u.user || "git"}@${host}`, sh)}`,
        `ssh -vT ${quoteArg(`${u.user || "git"}@${host}`, sh)}${u.port ? ` -p ${u.port}` : ""}`,
        "# the first connection asks you to compare the host key fingerprint with the host's published one",
        "",
        "# 3. Trace Git's own view",
        env("GIT_TRACE", "1", g("ls-remote", url)),
        env("GIT_SSH_COMMAND", "ssh -v", g("ls-remote", url)),
      );
    } else if (u.form === "https" || u.form === "http") {
      L.push(
        "# 2. HTTP layer",
        `curl -sSI ${quoteArg(`${u.form}://${u.host}${u.port ? `:${u.port}` : ""}/`, sh)}`,
        "",
        "# 3. Trace Git's own view (the Authorization header is redacted by Git unless GIT_TRACE_REDACT=0)",
        env("GIT_CURL_VERBOSE", "1", g("ls-remote", url)),
        env("GIT_TRACE", "1", g("ls-remote", url)),
        "",
        "# 4. Behind a proxy",
        g("config", "--global", "http.proxy", "http://proxy.example:3128"),
        "# Certificate errors: add your company CA (git config --global http.sslCAInfo /path/ca.pem). Do not disable verification.",
      );
    } else L.push("# Local or file transport: check the path exists and is a repository.", g("ls-remote", url));
    return out(L.join("\n"), "git-connectivity.txt");
  },
});

const migration = mk({
  kind: "script",
  kh: "ឧបករណ៍បង្កើតស្គ្រីបផ្លាស់ប្តូរ Git Remote",
  ov: [
    "Generates a bash script that migrates a repository to a new host with all branches and tags: mirror clone, optional LFS, a dry run, then the mirror push after confirmation. URLs carry no credentials.",
    "បង្កើតស្គ្រីប bash ដែលផ្លាស់ប្តូរ repository ទៅម៉ាស៊ីនថ្មីជាមួយ branch និង tag ទាំងអស់៖ mirror clone LFS ជាជម្រើស dry run បន្ទាប់មក mirror push ក្រោយការបញ្ជាក់។ URL គ្មានព័ត៌មានសម្ងាត់។",
  ],
  limPlus: [
    "git push --mirror deletes refs on the target that do not exist in the source: only use an empty target repository.",
    "git push --mirror លុប ref លើគោលដៅដែលមិនមាននៅប្រភព៖ ប្រើតែ repository គោលដៅទទេ។",
  ],
  opts: [
    tx("source", "https://old.example.com/team/app.git", "Source repository URL.", "URL repository ប្រភព។"),
    tx("target", "https://git.example.com/team/app.git", "Target repository URL (must be empty).", "URL repository គោលដៅ (ត្រូវតែទទេ)។"),
    bo("lfs", false, "Also migrate Git LFS objects.", "ផ្លាស់ប្តូរ object របស់ Git LFS ផងដែរ។"),
    c("confirm"),
  ],
  s: [
    { source: "https://old.example.com/team/app.git", target: "https://git.example.com/team/app.git" },
    { source: "git@old.example.com:team/app.git", target: "git@git.example.com:team/app.git", lfs: true, confirm: true },
  ],
  refs: [...R, "git-push", "git-lfs"],
  run: (o) => {
    const src = line(o, "source", "", true);
    const dst = line(o, "target", "", true);
    const ps = parseGitUrl(src);
    const pd = parseGitUrl(dst);
    if (ps.error) fail("aBadUrl", { name: "source" });
    if (pd.error) fail("aBadUrl", { name: "target" });
    const s = stripCredentials(src);
    const d = stripCredentials(dst);
    const lfs = o.bool("lfs");
    const q = (x: string) => quoteArg(x, "bash");
    const push = [`git push --mirror ${q(d)}`, ...(lfs ? [`git lfs push --all ${q(d)}`] : [])];
    const L = [
      "#!/usr/bin/env bash",
      "# Migrate a repository with all branches and tags (bash; run it yourself after reading it).",
      "# Authenticate with SSH keys or a credential helper; no token belongs in these URLs.",
      "set -euo pipefail",
      "",
      `SRC=${q(s)}`,
      `DST=${q(d)}`,
      'WORK="$(mktemp -d)/mirror.git"',
      "",
      'git clone --mirror "$SRC" "$WORK"',
      'cd "$WORK"',
      ...(lfs ? ['git lfs fetch --all "$SRC"'] : []),
      "",
      "echo '--- refs that will be pushed ---'",
      "git for-each-ref | head -n 50",
      "echo '--- dry run ---'",
      'git push --mirror --dry-run "$DST"',
      "",
    ];
    if (o.bool("confirm"))
      L.push(
        "# You confirmed that the target is empty and that mirroring may delete refs there.",
        ...push.map((p) => p.replace(q(d), '"$DST"')),
      );
    else
      L.push(
        "# The real push is withheld: tick the confirmation option to add it.",
        '# It would run: git push --mirror "$DST"  (deletes refs on the target that are not in the source)',
      );
    L.push("", 'echo "Done. Compare: git ls-remote $SRC vs git ls-remote $DST"');
    if (ps.hasCredentials || pd.hasCredentials) L.splice(2, 0, "# Credentials were removed from the URLs you entered.");
    return out(L.join("\n"), "git-migrate.sh");
  },
});

export const remoteMoreTools: Record<string, GitTool> = {
  "git-remote-push-configuration-generator": pushCfg,
  "git-remote-synchronization-generator": syncGen,
  "git-fork-synchronization-generator": forkSync,
  "git-remote-branch-comparison": branchCompare,
  "git-remote-branch-cleanup-generator": cleanup,
  "git-remote-prune-command-generator": prune,
  "git-push-force-with-lease-generator": lease,
  "git-push-dry-run-command-generator": dryRun,
  "git-pull-rebase-configuration-generator": pullRebase,
  "git-remote-connectivity-test-generator": connectivity,
  "git-remote-migration-script-generator": migration,
};
