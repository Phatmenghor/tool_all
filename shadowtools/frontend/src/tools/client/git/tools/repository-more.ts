/* Git Repository Tools part 2 (agent A): backup, restore, migration, mirror, archive, init and clone scripts, bare/shallow/partial/sparse setups, cleanup, objects and integrity. */
import { gitLine, quoteArg, type Shell } from "../core/git-cli";
import { bo, c, fail, inp, line, mk, multi, nu, out, readLines, se, tx, type GitTool } from "../core/git-common";
import { checkRefName } from "../core/git-refs";
import { parseGitUrl, stripCredentials } from "../core/git-url";
import {} from "../core/b-sha";

const R = ["git-init", "git-clone", "git-cli"];
const SH = (o: { choice: <T extends string>(n: string, c: readonly T[], d: T) => T }): Shell =>
  o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
const g = (sh: Shell, ...a: string[]): string => gitLine(a, sh);
/** A path or name that is safe to quote: one line, no NUL, no leading dash. */
const pth = (o: Parameters<typeof line>[0], k: string, d: string, req = true): string => {
  const v = line(o, k, d, req);
  if (v.startsWith("-")) fail("aOptionStart", { name: k });
  return v;
};
const url = (o: Parameters<typeof line>[0], k: string, d: string): string => {
  const raw = line(o, k, d, true);
  const p = parseGitUrl(raw);
  if (p.error || raw.startsWith("-")) fail("aBadUrl", { name: k });
  return stripCredentials(raw);
};

const backup = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការបម្រុងទុក Git Repository",
  ov: [
    "Generates the commands that back up a repository: a single-file bundle with all refs, a mirror clone, or a tar archive of the whole directory, each with a verification step.",
    "បង្កើតពាក្យបញ្ជាដែលបម្រុងទុក repository៖ bundle ឯកសារតែមួយជាមួយ ref ទាំងអស់ mirror clone ឬ tar archive នៃថតទាំងមូល ជាមួយជំហានផ្ទៀងផ្ទាត់នីមួយៗ។",
  ],
  limPlus: [
    "A bundle holds committed history only: uncommitted files, stashes and hooks are not in it; the tar form copies the working tree and .git together.",
    "bundle មានតែប្រវត្តិដែលបាន commit៖ ឯកសារមិនទាន់ commit stash និង hook មិននៅក្នុងវាទេ ទម្រង់ tar ចម្លង working tree និង .git ជាមួយគ្នា។",
  ],
  opts: [
    se("method", ["bundle", "mirror", "tar"], "bundle", "Backup method.", "វិធីសាស្ត្របម្រុងទុក។"),
    tx("repoPath", ".", "Repository directory.", "ថត repository។"),
    tx("target", "backup", "File or directory name of the backup (without extension).", "ឈ្មោះឯកសារ ឬថតនៃការបម្រុងទុក (គ្មានផ្នែកបន្ថែម)។"),
    c("shell"),
  ],
  s: [
    { method: "bundle", repoPath: ".", target: "app-backup" },
    { method: "mirror", repoPath: "/srv/git/app", target: "app-mirror" },
  ],
  refs: [...R, "git-bundle"],
  run: (o) => {
    const sh = SH(o);
    const m = o.str("method", "bundle") ?? "bundle";
    const rp = pth(o, "repoPath", ".");
    const t = pth(o, "target", "backup");
    const L = [`# Backup of ${rp} (${m}). Run it yourself; nothing here is executed.`];
    if (m === "bundle")
      L.push(
        g(sh, "-C", rp, "bundle", "create", `${t}.bundle`, "--all"),
        g(sh, "-C", rp, "bundle", "verify", `${t}.bundle`),
        "# git -C makes a relative bundle path relative to the repository: use an absolute path to store it elsewhere",
        "# restore later: git clone " + quoteArg(`${t}.bundle`, "bash") + " restored",
      );
    else if (m === "mirror")
      L.push(
        g(sh, "clone", "--mirror", rp, `${t}.git`),
        g(sh, "-C", `${t}.git`, "fsck"),
        `# refresh it later: ${g(sh, "-C", `${t}.git`, "remote", "update", "--prune")}`,
      );
    else
      L.push(
        sh === "bash"
          ? `tar -czf ${quoteArg(`${t}.tar.gz`, sh)} -C ${quoteArg(rp, sh)} .`
          : sh === "powershell"
            ? `Compress-Archive -Path ${quoteArg(rp, sh)}\\* -DestinationPath ${quoteArg(`${t}.zip`, sh)}`
            : `tar -czf ${quoteArg(`${t}.tar.gz`, sh)} -C ${quoteArg(rp, sh)} .`,
        "# the archive includes the working tree, .git and any untracked files (secrets in .env too): store it safely",
      );
    return out(L.join("\n"), "git-backup.txt");
  },
});

const restore = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការស្តារ Git Repository",
  ov: [
    "Generates the commands that restore a repository from a bundle or a mirror: verify first, clone, recreate local branches and set the remote back.",
    "បង្កើតពាក្យបញ្ជាដែលស្តារ repository ពី bundle ឬ mirror៖ ផ្ទៀងផ្ទាត់មុន clone បង្កើត branch មូលដ្ឋានឡើងវិញ និងកំណត់ remote ត្រឡប់មកវិញ។",
  ],
  opts: [
    se("from", ["bundle", "mirror"], "bundle", "What you restore from.", "អ្វីដែលអ្នកស្តារពី។"),
    tx("source", "app-backup.bundle", "Bundle file or mirror directory.", "ឯកសារ bundle ឬថត mirror។"),
    tx("dest", "restored", "Directory to create.", "ថតដែលត្រូវបង្កើត។"),
    tx(
      "remoteUrl",
      "",
      "Original remote URL to set again (no credentials); empty to skip.",
      "URL remote ដើមដែលត្រូវកំណត់ម្តងទៀត (គ្មានព័ត៌មានសម្ងាត់) ទទេដើម្បីរំលង។",
    ),
    c("shell"),
  ],
  s: [
    { from: "bundle", source: "app-backup.bundle", dest: "restored" },
    { from: "mirror", source: "app-mirror.git", dest: "app", remoteUrl: "git@example.com:team/app.git" },
  ],
  refs: [...R, "git-bundle"],
  run: (o) => {
    const sh = SH(o);
    const src = pth(o, "source", "app-backup.bundle");
    const dst = pth(o, "dest", "restored");
    const ru = line(o, "remoteUrl");
    const L =
      o.str("from", "bundle") === "bundle"
        ? [
            "# 1. What is in the bundle? (read-only; git bundle verify needs a repository, so it runs after the clone)",
            g(sh, "bundle", "list-heads", src),
            "# 2. Restore, then check",
            g(sh, "clone", src, dst),
            g(sh, "-C", dst, "fsck"),
          ]
        : ["# 1. Is the mirror healthy? (read-only)", g(sh, "-C", src, "fsck"), "# 2. Restore", g(sh, "clone", src, dst)];
    L.push(g(sh, "-C", dst, "branch", "--all"));
    if (ru) {
      const p = parseGitUrl(ru);
      if (p.error) fail("aBadUrl", { name: "remoteUrl" });
      L.push(
        "# 3. Point origin back at the real server",
        g(sh, "-C", dst, "remote", "set-url", "origin", stripCredentials(ru)),
        g(sh, "-C", dst, "fetch", "origin"),
      );
    }
    L.push("# A clone from a bundle only has the branches stored in it; other local branches: git branch <name> origin/<name>");
    return out(L.join("\n"), "git-restore.txt");
  },
});

const migration = mk({
  kind: "script",
  kh: "ឧបករណ៍បង្កើតស្គ្រីបផ្លាស់ប្តូរ Git Repository",
  ov: [
    "Generates a bash script that moves a repository to another host, optionally renaming master to main on the way and migrating Git LFS; it ends with a verification of branch and tag counts. Credentials never appear in the URLs.",
    "បង្កើតស្គ្រីប bash ដែលផ្លាស់ប្តូរ repository ទៅម៉ាស៊ីនផ្សេង ជាជម្រើសប្តូរឈ្មោះ master ទៅ main តាមផ្លូវ និងផ្លាស់ប្តូរ Git LFS ហើយបញ្ចប់ដោយការផ្ទៀងផ្ទាត់ចំនួន branch និង tag។ ព័ត៌មានសម្ងាត់មិនលេចឡើងក្នុង URL ទេ។",
  ],
  limPlus: [
    "Use an empty target repository. Pull requests, issues and wikis are not part of a Git push.",
    "ប្រើ repository គោលដៅទទេ។ pull request issue និង wiki មិនមែនជាផ្នែកនៃ Git push ទេ។",
  ],
  opts: [
    tx("source", "https://old.example.com/team/app.git", "Source URL.", "URL ប្រភព។"),
    tx("target", "https://git.example.com/team/app.git", "Target URL (empty repository).", "URL គោលដៅ (repository ទទេ)។"),
    bo("renameMaster", false, "Rename master to main in the copy.", "ប្តូរឈ្មោះ master ទៅ main ក្នុងច្បាប់ចម្លង។"),
    bo("lfs", false, "Also migrate Git LFS objects.", "ផ្លាស់ប្តូរ object របស់ Git LFS ផងដែរ។"),
    c("confirm"),
  ],
  s: [
    { source: "https://old.example.com/team/app.git", target: "https://git.example.com/team/app.git" },
    {
      source: "git@old.example.com:team/app.git",
      target: "git@git.example.com:team/app.git",
      renameMaster: true,
      lfs: true,
      confirm: true,
    },
  ],
  refs: [...R, "git-push", "git-lfs"],
  run: (o) => {
    const s = url(o, "source", "");
    const d = url(o, "target", "");
    const q = (x: string) => quoteArg(x, "bash");
    const L = [
      "#!/usr/bin/env bash",
      "# Repository migration (bash). Read it, then run it yourself. Authenticate with SSH keys or a credential helper.",
      "set -euo pipefail",
      `SRC=${q(s)}`,
      `DST=${q(d)}`,
      'WORK="$(mktemp -d)/repo.git"',
      'git clone --mirror "$SRC" "$WORK"',
      'cd "$WORK"',
    ];
    if (o.bool("lfs")) L.push('git lfs fetch --all "$SRC"');
    if (o.bool("renameMaster"))
      L.push(
        "if git show-ref --verify --quiet refs/heads/master; then",
        "  git branch --move master main",
        "  git symbolic-ref HEAD refs/heads/main",
        "fi",
        "# the old name is not pushed: --mirror below sends exactly the refs that exist here",
      );
    L.push("git for-each-ref | wc -l", "echo '--- dry run ---'", 'git push --mirror --dry-run "$DST"');
    if (o.bool("confirm"))
      L.push(
        "# confirmed: the target must be empty, --mirror deletes refs there that are not here",
        'git push --mirror "$DST"',
        ...(o.bool("lfs") ? ['git lfs push --all "$DST"'] : []),
        "echo 'branches/tags at source vs target:'",
        'git ls-remote --heads --tags "$SRC" | wc -l',
        'git ls-remote --heads --tags "$DST" | wc -l',
      );
    else L.push("# The real push is withheld: tick the confirmation option to add it.");
    return out(L.join("\n"), "migrate-repository.sh");
  },
});

const mirror = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Mirror របស់ Git Repository",
  ov: [
    "Generates a push mirror setup: mirror clone, the remote.<name>.mirror configuration, a cron or systemd timer entry for periodic updates and the warning that mirroring deletes refs on the target.",
    "បង្កើតការរៀបចំ push mirror៖ mirror clone ការកំណត់ remote.<name>.mirror ធាតុ cron ឬ systemd timer សម្រាប់ការធ្វើបច្ចុប្បន្នភាពតាមកាលកំណត់ និងការព្រមានថា mirroring លុប ref លើគោលដៅ។",
  ],
  limPlus: [
    "The mirror target must be treated as read-only: anything pushed there directly is overwritten.",
    "គោលដៅ mirror ត្រូវតែចាត់ទុកជាអានតែប៉ុណ្ណោះ៖ អ្វីដែល push ទៅទីនោះដោយផ្ទាល់ត្រូវបានសរសេរជាន់។",
  ],
  opts: [
    tx("source", "https://github.com/example/app.git", "Source URL.", "URL ប្រភព។"),
    tx("target", "git@backup.example.com:mirrors/app.git", "Mirror target URL.", "URL គោលដៅ mirror។"),
    tx("dir", "/srv/mirrors/app.git", "Local directory of the mirror clone.", "ថតមូលដ្ឋាននៃ mirror clone។"),
    tx("schedule", "0 * * * *", "Cron schedule (five fields).", "កាលវិភាគ cron (ប្រាំវាល)។"),
  ],
  s: [
    { source: "https://github.com/example/app.git", target: "git@backup.example.com:mirrors/app.git" },
    {
      source: "git@old.example.com:team/app.git",
      target: "git@new.example.com:team/app.git",
      schedule: "*/15 * * * *",
      dir: "/srv/mirrors/team-app.git",
    },
  ],
  refs: [...R, "git-push", "cron-man"],
  run: (o) => {
    const s = url(o, "source", "");
    const t = url(o, "target", "");
    const dir = pth(o, "dir", "/srv/mirrors/app.git");
    const sch = line(o, "schedule", "0 * * * *", true);
    if (!/^(\S+\s+){4}\S+$/.test(sch) || /[;&|`$<>\\]/.test(sch)) fail("aBadValue", { name: "schedule" });
    const q = (x: string) => quoteArg(x, "bash");
    return out(
      [
        "# One time",
        `git clone --mirror ${q(s)} ${q(dir)}`,
        `git -C ${q(dir)} remote add --mirror=push backup ${q(t)}`,
        "",
        "# Each update (fetch from the source, push everything to the mirror)",
        `git -C ${q(dir)} remote update --prune`,
        `git -C ${q(dir)} push --mirror backup`,
        "",
        "# crontab -e",
        `${sch} git -C ${q(dir)} remote update --prune && git -C ${q(dir)} push --mirror backup`,
        "",
        "# WARNING: --mirror deletes branches and tags on the target that no longer exist on the source, and overwrites diverged ones.",
      ].join("\n"),
      "git-mirror.txt",
    );
  },
});

const archive = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Archive របស់ Git Repository",
  ov: [
    "Generates git archive commands (zip, tar, tar.gz) for a revision with a prefix, a sub-directory or a path list, and the .gitattributes export-ignore lines that keep files out of the archive.",
    "បង្កើតពាក្យបញ្ជា git archive (zip, tar, tar.gz) សម្រាប់ revision ជាមួយបុព្វបទ ថតរង ឬបញ្ជីផ្លូវ និងបន្ទាត់ .gitattributes export-ignore ដែលទុកឯកសារក្រៅ archive។",
  ],
  opts: [
    se("format", ["zip", "tar", "tar.gz"], "tar.gz", "Archive format.", "ទ្រង់ទ្រាយ archive។"),
    tx("revision", "HEAD", "Revision, tag or branch.", "revision tag ឬ branch។"),
    tx("prefix", "app-1.0/", "Directory prefix inside the archive (end with /).", "បុព្វបទថតក្នុង archive (បញ្ចប់ដោយ /)។"),
    tx("output", "app", "Output file name without extension.", "ឈ្មោះឯកសារលទ្ធផលគ្មានផ្នែកបន្ថែម។"),
    tx("paths", "", "Only these paths, one per line; empty = everything.", "តែផ្លូវទាំងនេះ មួយក្នុងមួយបន្ទាត់ ទទេ = ទាំងអស់។"),
    c("shell"),
  ],
  s: [
    { format: "tar.gz", revision: "v1.0.0", prefix: "app-1.0.0/", output: "app-1.0.0" },
    { format: "zip", revision: "main", paths: "src\ndocs", output: "src-docs" },
  ],
  refs: [...R, "git-archive"],
  run: (o) => {
    const sh = SH(o);
    const rev = pth(o, "revision", "HEAD");
    if (!checkRefName(rev.replace(/[~^]\d*/g, ""), { allowOneLevel: true }).ok && !/^[0-9a-f]{4,64}$/i.test(rev) && rev !== "HEAD")
      fail("aBadRef", { name: "revision", detail: "invalid" });
    const f = o.str("format", "tar.gz") ?? "tar.gz";
    const prefix = line(o, "prefix");
    const out0 = pth(o, "output", "app");
    const paths = multi(o, "paths")
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    const args = [
      "archive",
      ...(prefix ? [`--prefix=${prefix}`] : []),
      ...(f === "tar.gz" ? [] : [`--format=${f}`]),
      `--output=${out0}.${f}`,
      rev,
      ...(paths.length ? ["--", ...paths] : []),
    ];
    return out(
      [
        f === "tar.gz"
          ? g(
              sh,
              "archive",
              ...(prefix ? [`--prefix=${prefix}`] : []),
              "--format=tar.gz",
              `--output=${out0}.tar.gz`,
              rev,
              ...(paths.length ? ["--", ...paths] : []),
            )
          : g(sh, ...args),
        "",
        "# Keep files out of the archive (.gitattributes)",
        "tests/ export-ignore",
        ".github/ export-ignore",
        ".gitignore export-ignore",
        "",
        "# The archive contains the committed files of the revision only: no .git, no untracked files.",
      ].join("\n"),
      "git-archive.txt",
    );
  },
});

const initScript = mk({
  kind: "script",
  kh: "ឧបករណ៍បង្កើតស្គ្រីបចាប់ផ្តើម Git Repository",
  ov: [
    "Generates a bash script that creates a new repository: git init with the default branch, .gitignore, README, optional license, first commit and an optional remote. Existing files are never overwritten.",
    "បង្កើតស្គ្រីប bash ដែលបង្កើត repository ថ្មី៖ git init ជាមួយ branch លំនាំដើម .gitignore README អាជ្ញាប័ណ្ណជាជម្រើស commit ដំបូង និង remote ជាជម្រើស។ ឯកសារដែលមានស្រាប់មិនត្រូវបានសរសេរជាន់ទេ។",
  ],
  opts: [
    tx("name", "my-project", "Project directory name.", "ឈ្មោះថតគម្រោង។"),
    c("defaultBranch"),
    se("ignore", ["none", "node", "python", "java", "dotnet"], "node", "Starter .gitignore.", "ចាប់ផ្តើម .gitignore។"),
    bo("license", false, "Add an MIT LICENSE placeholder (put your name in it).", "បន្ថែម LICENSE MIT ជាកន្លែងទុក (ដាក់ឈ្មោះរបស់អ្នក)។"),
    tx("remote", "", "Remote URL (no credentials); empty for none.", "URL remote (គ្មានព័ត៌មានសម្ងាត់) ទទេសម្រាប់គ្មាន។"),
  ],
  s: [
    { name: "my-project", ignore: "node" },
    { name: "api", defaultBranch: "trunk", ignore: "python", license: true, remote: "git@example.com:team/api.git" },
  ],
  refs: [...R, "git-init"],
  run: (o) => {
    const n = pth(o, "name", "my-project");
    const br = line(o, "defaultBranch", "main", true);
    if (!checkRefName(br, { branch: true }).ok || br.startsWith("-")) fail("aBadRef", { name: "defaultBranch", detail: "invalid" });
    const q = (x: string) => quoteArg(x, "bash");
    const ig: Record<string, string> = {
      none: "",
      node: "node_modules/\\ndist/\\n.env\\n*.log",
      python: "__pycache__/\\n*.pyc\\n.venv/\\n.env",
      java: "target/\\n*.class\\n.idea/",
      dotnet: "bin/\\nobj/\\n.vs/",
    };
    const L = [
      "#!/usr/bin/env bash",
      "set -euo pipefail",
      `mkdir -p ${q(n)} && cd ${q(n)}`,
      `git init --initial-branch=${q(br)}`,
      ...(ig[o.str("ignore", "node") ?? "node"]
        ? [`[ -e .gitignore ] || printf '${ig[o.str("ignore", "node") ?? "node"]}\\n' > .gitignore`]
        : []),
      `[ -e README.md ] || printf '# %s\\n' ${q(n)} > README.md`,
    ];
    if (o.bool("license"))
      L.push(
        "[ -e LICENSE ] || printf 'MIT License\\n\\nCopyright (c) <year> <your name>\\n' > LICENSE",
        "# replace the placeholders and add the full MIT text before publishing",
      );
    L.push("git add --all", 'git commit --message "chore: initial commit"');
    const r = line(o, "remote");
    if (r) {
      if (parseGitUrl(r).error) fail("aBadUrl", { name: "remote" });
      L.push(`git remote add origin ${q(stripCredentials(r))}`, `git push --set-upstream origin ${q(br)}`);
    }
    return out(L.join("\n"), "init-repository.sh");
  },
});

const cloneScript = mk({
  kind: "script",
  kh: "ឧបករណ៍បង្កើតស្គ្រីប Clone របស់ Git Repository",
  ov: [
    "Generates a bash script that clones a list of repositories into one directory, optionally shallow or a single branch, skipping the ones that already exist and updating them with a fast-forward only pull.",
    "បង្កើតស្គ្រីប bash ដែល clone បញ្ជី repository ទៅក្នុងថតមួយ ជាជម្រើស shallow ឬ branch តែមួយ រំលងអ្នកដែលមានរួចហើយ និងធ្វើបច្ចុប្បន្នភាពពួកគេដោយ pull fast-forward ប៉ុណ្ណោះ។",
  ],
  opts: [
    inp("Repository URLs, one per line (no credentials).", "URL repository មួយក្នុងមួយបន្ទាត់ (គ្មានព័ត៌មានសម្ងាត់)។"),
    tx("dir", "repos", "Target directory.", "ថតគោលដៅ។"),
    nu("depth", 0, 0, 100000, "Shallow depth; 0 = full history.", "ជម្រៅ shallow; 0 = ប្រវត្តិពេញលេញ។"),
    tx("branch", "", "Branch to clone; empty = default.", "branch ដែលត្រូវ clone ទទេ = លំនាំដើម។"),
  ],
  sensitive: true,
  s: [
    { input: "https://github.com/example/app.git\ngit@github.com:example/lib.git" },
    { input: "https://github.com/example/app.git", depth: 1, branch: "main", dir: "src" },
  ],
  refs: [...R, "git-clone"],
  run: (o, text) => {
    const urls = readLines(text).map((u) => {
      const p = parseGitUrl(u);
      if (p.error || u.startsWith("-")) fail("aBadUrl", { name: u.slice(0, 40) });
      return stripCredentials(u);
    });
    const dir = pth(o, "dir", "repos");
    const br = line(o, "branch");
    if (br && (br.startsWith("-") || !checkRefName(br, { branch: true }).ok)) fail("aBadRef", { name: "branch", detail: "invalid" });
    const depth = o.int("depth", 0, 0, 100000);
    const q = (x: string) => quoteArg(x, "bash");
    return out(
      [
        "#!/usr/bin/env bash",
        "set -u",
        `DEST=${q(dir)}`,
        'mkdir -p "$DEST"',
        "clone_or_update() {",
        '  url="$1"; name="$(basename "$url" .git)"',
        '  if [ -d "$DEST/$name/.git" ]; then',
        '    git -C "$DEST/$name" pull --ff-only || echo "skipped: $name (cannot fast-forward)"',
        "  else",
        `    git clone ${depth ? `--depth ${depth} ` : ""}${br ? `--branch ${q(br)} --single-branch ` : ""}"$url" "$DEST/$name" || echo "failed: $url"`,
        "  fi",
        "}",
        ...urls.map((u) => `clone_or_update ${q(u)}`),
      ].join("\n"),
      "clone-repositories.sh",
    );
  },
});

const bare = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Bare Repository",
  ov: [
    "Generates the commands that create a bare repository (a central repository without a working tree): init --bare, shared permissions, default branch, a clone URL and a push of an existing project.",
    "បង្កើតពាក្យបញ្ជាដែលបង្កើត bare repository (repository កណ្តាលគ្មាន working tree)៖ init --bare សិទ្ធិចែករំលែក branch លំនាំដើម URL clone និងការ push គម្រោងដែលមានស្រាប់។",
  ],
  opts: [
    tx("path", "/srv/git/app.git", "Path of the bare repository.", "ផ្លូវនៃ bare repository។"),
    c("defaultBranch"),
    bo("shared", false, "Group-writable (--shared=group).", "ក្រុមអាចសរសេរ (--shared=group)។"),
    tx("host", "git.example.com", "Server name for the clone URL.", "ឈ្មោះម៉ាស៊ីនបម្រើសម្រាប់ URL clone។"),
    c("shell"),
  ],
  s: [{ path: "/srv/git/app.git" }, { path: "/srv/git/team/app.git", defaultBranch: "trunk", shared: true, host: "git.internal" }],
  refs: [...R, "git-init"],
  run: (o) => {
    const sh = SH(o);
    const p = pth(o, "path", "/srv/git/app.git");
    const br = line(o, "defaultBranch", "main", true);
    const host = line(o, "host", "git.example.com", true);
    if (!checkRefName(br, { branch: true }).ok || br.startsWith("-") || !/^[A-Za-z0-9.-]+$/.test(host))
      fail("aBadValue", { name: "branch or host" });
    return out(
      [
        "# On the server",
        g(sh, "init", "--bare", `--initial-branch=${br}`, ...(o.bool("shared") ? ["--shared=group"] : []), p),
        "",
        "# On a workstation",
        `git clone ssh://git@${host}${p.startsWith("/") ? "" : "/"}${p}`,
        "# or push an existing project",
        g(sh, "remote", "add", "origin", `ssh://git@${host}${p.startsWith("/") ? "" : "/"}${p}`),
        g(sh, "push", "--set-upstream", "origin", br),
        "",
        "# A bare repository has no working tree: you cannot run git status or edit files in it.",
        "# Use SSH keys for access; never share one account's password.",
      ].join("\n"),
      "git-bare.txt",
    );
  },
});

const shallow = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Shallow Clone",
  ov: [
    "Generates shallow clone commands (--depth, --single-branch, --shallow-since) and how to deepen or unshallow later, with the limits of shallow history.",
    "បង្កើតពាក្យបញ្ជា shallow clone (--depth, --single-branch, --shallow-since) និងរបៀបធ្វើឲ្យជ្រៅជាងមុន ឬ unshallow ក្រោយមក ជាមួយដែនកំណត់នៃប្រវត្តិ shallow។",
  ],
  limPlus: [
    "Some operations (log before the cut, blame, bisect, some merges) need the full history.",
    "ប្រតិបត្តិការខ្លះ (log មុនចំណុចកាត់ blame bisect merge ខ្លះ) ត្រូវការប្រវត្តិពេញលេញ។",
  ],
  opts: [
    tx("url", "https://github.com/example/app.git", "Repository URL (no credentials).", "URL repository (គ្មានព័ត៌មានសម្ងាត់)។"),
    nu("depth", 1, 1, 100000, "Number of commits.", "ចំនួន commit។"),
    tx("branch", "", "Branch or tag; empty = default.", "branch ឬ tag ទទេ = លំនាំដើម។"),
    tx("since", "", "Alternative: only commits since a date (YYYY-MM-DD).", "ជម្រើសផ្សេង៖ តែ commit តាំងពីកាលបរិច្ឆេទ (YYYY-MM-DD)។"),
  ],
  s: [
    { url: "https://github.com/example/app.git", depth: 1 },
    { url: "https://github.com/example/app.git", depth: 50, branch: "main" },
  ],
  refs: [...R, "git-clone"],
  run: (o) => {
    const u = url(o, "url", "");
    const br = line(o, "branch");
    const since = line(o, "since");
    if (br && (br.startsWith("-") || !checkRefName(br, { allowOneLevel: true }).ok)) fail("aBadRef", { name: "branch", detail: "invalid" });
    if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) fail("aBadValue", { name: "since" });
    return out(
      [
        gitLine(
          [
            "clone",
            ...(since ? [`--shallow-since=${since}`] : ["--depth", String(o.int("depth", 1, 1))]),
            "--single-branch",
            ...(br ? ["--branch", br] : []),
            u,
          ],
          "bash",
        ),
        "",
        "# Later",
        "git fetch --deepen=50           # 50 more commits",
        "git fetch --unshallow           # the full history",
        "git fetch --depth=1 origin <branch>   # shrink again",
        "",
        "# Is this clone shallow?",
        "git rev-parse --is-shallow-repository",
      ].join("\n"),
      "git-shallow.txt",
    );
  },
});

const partial = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Partial Clone",
  ov: [
    "Generates partial clone commands that skip large objects (--filter=blob:none, blob:limit, tree:0) and lazily fetch them when needed, with optional sparse checkout.",
    "បង្កើតពាក្យបញ្ជា partial clone ដែលរំលង object ធំ (--filter=blob:none, blob:limit, tree:0) ហើយ fetch ពួកវានៅពេលត្រូវការ ជាមួយ sparse checkout ជាជម្រើស។",
  ],
  limPlus: [
    "The server must support partial clone (GitHub and GitLab do); offline work needs the objects you skipped.",
    "ម៉ាស៊ីនបម្រើត្រូវតែគាំទ្រ partial clone (GitHub និង GitLab គាំទ្រ) ការងារក្រៅបណ្តាញត្រូវការ object ដែលអ្នករំលង។",
  ],
  opts: [
    tx("url", "https://github.com/example/app.git", "Repository URL (no credentials).", "URL repository (គ្មានព័ត៌មានសម្ងាត់)។"),
    se("filter", ["blob:none", "blob:limit=1m", "tree:0"], "blob:none", "Object filter.", "តម្រង object។"),
    tx("sparse", "", "Directories for a sparse checkout, one per line; empty = none.", "ថតសម្រាប់ sparse checkout មួយក្នុងមួយបន្ទាត់ ទទេ = គ្មាន។"),
  ],
  s: [
    { url: "https://github.com/example/app.git", filter: "blob:none" },
    { url: "https://github.com/example/mono.git", filter: "blob:limit=1m", sparse: "services/api\ndocs" },
  ],
  refs: [...R, "git-clone", "git-sparse-checkout"],
  run: (o) => {
    const u = url(o, "url", "");
    const sp = multi(o, "sparse")
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    return out(
      [
        gitLine(["clone", `--filter=${o.str("filter", "blob:none")}`, ...(sp.length ? ["--sparse"] : []), u], "bash"),
        ...(sp.length ? ["cd <repo>", gitLine(["sparse-checkout", "set", "--cone", ...sp], "bash")] : []),
        "",
        "# Missing objects are fetched on demand from the promisor remote:",
        "git config --get remote.origin.promisor",
        "git config --get remote.origin.partialclonefilter",
      ].join("\n"),
      "git-partial.txt",
    );
  },
});

import { repositoryExtraTools } from "./repository-extra";

export const repositoryMoreTools: Record<string, GitTool> = {
  "git-repository-backup-generator": backup,
  "git-repository-restore-generator": restore,
  "git-repository-migration-generator": migration,
  "git-repository-mirror-generator": mirror,
  "git-repository-archive-generator": archive,
  "git-repository-initialization-script-generator": initScript,
  "git-repository-clone-script-generator": cloneScript,
  "git-bare-repository-generator": bare,
  "git-shallow-clone-generator": shallow,
  "git-partial-clone-generator": partial,
  ...repositoryExtraTools,
};
