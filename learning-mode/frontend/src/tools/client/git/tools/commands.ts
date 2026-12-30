import { gitLabel } from "../core/kh-table";
/* Git Command Generators (agent A): builder, parser, validator, explainer and 39 per-command generators driven by core/git-cmds.ts. Nothing here runs Git. */
import { assess, gitLine, parseCommand, tokenize, type Finding, type Parsed, type Shell } from "../core/git-cli";
import { CMDS, CMD_ORDER } from "../core/git-cmds";
import { FLAGS } from "../core/git-flags";
import { cmdOptions, runCmd } from "../core/git-gen";
import { maskUrl } from "../core/git-url";
import {
  allLines,
  c,
  clean,
  destructive,
  fail,
  inp,
  json,
  mk,
  ta,
  se,
  withRelated,
  out,
  type GitTool,
  type Opts,
} from "../core/git-common";

/** The command text with embedded URL credentials masked (never echo a pasted token). */
const shown = (l: string): string => l.replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s'"]+/gi, (u) => maskUrl(u));

const GEN_NAMES: Record<string, string> = {};
const KH = (sub: string) =>
  `ឧបករណ៍បង្កើតពាក្យបញ្ជា Git ${sub.replace(/(^|-)([a-z])/g, (_m, p: string, ch: string) => `${p === "-" ? "-" : ""}${ch.toUpperCase()}`)}`;

const KNOWN_SUBS = new Set([
  ...CMD_ORDER,
  "am",
  "bisect",
  "blame",
  "cat-file",
  "check-ignore",
  "check-ref-format",
  "commit-graph",
  "count-objects",
  "credential",
  "daemon",
  "difftool",
  "fast-export",
  "fast-import",
  "filter-branch",
  "filter-repo",
  "for-each-ref",
  "fsck",
  "gc",
  "gui",
  "hash-object",
  "help",
  "instaweb",
  "lfs",
  "ls-files",
  "ls-remote",
  "ls-tree",
  "mergetool",
  "mv",
  "name-rev",
  "notes",
  "pack-refs",
  "prune",
  "range-diff",
  "read-tree",
  "rerere",
  "restore",
  "rm",
  "send-email",
  "show-branch",
  "show-ref",
  "sparse-checkout",
  "subtree",
  "symbolic-ref",
  "update-index",
  "update-ref",
  "var",
  "verify-commit",
  "verify-tag",
  "version",
  "whatchanged",
  "write-tree",
]);

const ALTERNATIVE: Record<string, string> = {
  checkout: "On Git 2.23+ prefer git switch (branches) and git restore (files): they do one job each and are harder to misuse.",
  "filter-branch": "git filter-repo is the maintained replacement and is much faster; filter-branch is deprecated.",
  whatchanged: "Obsolete: use git log --raw.",
};

/** Splits a pasted block into one string per command (line continuations joined, comments and blank lines dropped). */
function commandsOf(text: string, shell: Shell): string[] {
  const t = text.replace(/\r\n?/g, "\n");
  const cont = shell === "bash" ? /\\\n/g : shell === "powershell" ? /`\n/g : /\^\n/g;
  return allLines(t.replace(cont, " "), "command")
    .map((l) => shown(l.trim()))
    .filter((l) => l && !l.startsWith("#"));
}

const PREVIEW: Record<string, { preview: string[]; backup: string[]; recover: string }> = {
  "reset-hard": {
    preview: ["git status --short", "git diff --stat HEAD"],
    backup: ["git branch backup/before-reset HEAD", 'git stash push --include-untracked --message "before reset"'],
    recover: "git reset --hard ORIG_HEAD or git reflog",
  },
  "push-force": {
    preview: ["git fetch", "git log --oneline @{upstream}..HEAD", "git push --dry-run"],
    backup: ["git branch backup/before-push HEAD", "git bundle create before-push.bundle --all"],
    recover: "ask a teammate who still has the old tip to push it back",
  },
  "push-delete": {
    preview: ["git ls-remote --heads --tags"],
    backup: ["git bundle create before-delete.bundle --all"],
    recover: "push the old commit again from any clone that has it",
  },
  "push-mirror": {
    preview: ["git push --mirror --dry-run"],
    backup: ["git bundle create before-mirror.bundle --all"],
    recover: "restore from the bundle",
  },
  "push-prune": {
    preview: ["git push --prune --dry-run"],
    backup: ["git bundle create before-prune.bundle --all"],
    recover: "restore from the bundle",
  },
  "push-plus": {
    preview: ["git push --dry-run"],
    backup: ["git bundle create before-push.bundle --all"],
    recover: "push the old commit again",
  },
  clean: {
    preview: ["git clean -n -d"],
    backup: ['git stash push --include-untracked --message "before clean"'],
    recover: "git stash pop",
  },
  "branch-D": {
    preview: ["git branch --merged", "git branch --no-merged"],
    backup: ["git bundle create before-branch-delete.bundle --all"],
    recover: "git reflog, then git branch <name> <hash>",
  },
  "checkout-force": {
    preview: ["git status --short", "git diff --stat"],
    backup: ['git stash push --include-untracked --message "before checkout"'],
    recover: "git stash pop",
  },
  "switch-force": {
    preview: ["git status --short", "git diff --stat"],
    backup: ['git stash push --include-untracked --message "before switch"'],
    recover: "git stash pop",
  },
  restore: {
    preview: ["git status --short", "git diff --stat"],
    backup: ['git stash push --message "before restore"'],
    recover: "git stash pop",
  },
  "stash-drop": { preview: ["git stash list"], backup: ["git rev-parse refs/stash"], recover: "git stash store -m recovered <hash>" },
  "stash-clear": { preview: ["git stash list"], backup: ["git rev-parse refs/stash"], recover: "git fsck --unreachable | grep commit" },
  rewrite: {
    preview: ["git log --oneline --all | head"],
    backup: ["git clone --mirror . ../backup-mirror.git", "git bundle create before-rewrite.bundle --all"],
    recover: "restore from the mirror clone",
  },
  reflog: {
    preview: ["git reflog --date=iso"],
    backup: ["git bundle create before-reflog.bundle --all"],
    recover: "none for removed entries; keep the bundle",
  },
  "prune-now": {
    preview: ["git count-objects -vH", "git fsck --unreachable"],
    backup: ["git bundle create before-prune.bundle --all"],
    recover: "none once pruned; keep the bundle",
  },
  "worktree-force": {
    preview: ["git worktree list"],
    backup: ['git stash push --include-untracked --message "before worktree remove"'],
    recover: "git stash pop",
  },
  "deinit-force": {
    preview: ["git submodule status"],
    backup: ["git submodule foreach 'git stash push --include-untracked'"],
    recover: "git stash pop inside the submodule",
  },
  "update-ref": {
    preview: ["git for-each-ref"],
    backup: ["git bundle create before-update-ref.bundle --all"],
    recover: "git update-ref <ref> <old hash>",
  },
};

function riskBlock(parsed: Parsed, findings: Finding[], confirm: boolean, cmd: string): string {
  const danger = findings.filter((f) => f.severity === "danger");
  const lines: string[] = [];
  if (danger.length === 0) {
    lines.push(cmd);
    for (const f of findings) lines.push(`# ${f.severity === "warn" ? "Warning" : "Note"}: ${f.text}`);
    return lines.join("\n");
  }
  const first = PREVIEW[danger[0].id] ?? {
    preview: ["git status --short"],
    backup: ["git branch backup/before-command HEAD"],
    recover: "git reflog",
  };
  void parsed;
  return [
    destructive({
      warn: danger.map((f) => f.text).join(" "),
      preview: first.preview,
      backup: first.backup,
      command: [cmd],
      confirm,
      recover: first.recover,
    }),
    ...findings.filter((f) => f.severity !== "danger").map((f) => `# Warning: ${f.text}`),
  ].join("\n");
}

const flagLine = (name: string, value?: string): string => {
  const d = FLAGS[name];
  return `${name}${value !== undefined ? `=${value}` : ""}${d ? `  ${d[0]}` : "  (not in this tool's flag dictionary; see the Git manual)"}`;
};

// ------------------------------------------------------------------------------------------------- the four generic tools
const builder = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git",
  ov: [
    "Builds any git command from a subcommand, a flag list and arguments, quotes it for bash, PowerShell or cmd, rejects option injection and withholds risky forms until you confirm.",
    "បង្កើតពាក្យបញ្ជា git ណាមួយពី subcommand បញ្ជី flag និងអាគុយម៉ង់ ដាក់សញ្ញាសម្រង់សម្រាប់ bash, PowerShell ឬ cmd បដិសេធការបញ្ចូលជម្រើសមិនត្រឹមត្រូវ ហើយទុកទម្រង់ដែលមានហានិភ័យមិនបង្ហាញរហូតដល់អ្នកបញ្ជាក់។",
  ],
  opts: [
    se(
      "subcommand",
      [
        ...CMD_ORDER,
        "fsck",
        "gc",
        "ls-files",
        "ls-remote",
        "mv",
        "rm",
        "for-each-ref",
        "cat-file",
        "check-ignore",
        "count-objects",
        "filter-repo",
        "range-diff",
        "update-ref",
      ],
      "status",
      "The Git subcommand.",
      "subcommand របស់ Git។",
    ),
    ta(
      "flags",
      "Flags, one per line (for example --oneline or --max-count=10). Each line must start with a dash.",
      "flag មួយក្នុងមួយបន្ទាត់ (ឧទាហរណ៍ --oneline ឬ --max-count=10)។ បន្ទាត់នីមួយៗត្រូវចាប់ផ្តើមដោយសញ្ញាដាច់។",
    ),
    ta(
      "args",
      "Arguments (branches, remotes, revisions), one per line. A line must not start with a dash.",
      "អាគុយម៉ង់ (branch, remote, revision) មួយក្នុងមួយបន្ទាត់។ បន្ទាត់មិនត្រូវចាប់ផ្តើមដោយសញ្ញាដាច់ទេ។",
    ),
    ta("paths", "Paths placed after --, one per line.", "ផ្លូវដែលដាក់បន្ទាប់ពី -- មួយក្នុងមួយបន្ទាត់។"),
    c("shell"),
    c("confirm"),
  ],
  s: [
    { subcommand: "log", flags: "--oneline\n--max-count=10", args: "main", paths: "src" },
    { subcommand: "reset", flags: "--hard", args: "origin/main", confirm: true },
  ],
  refs: ["git-cli", "git-docs"],
  run: (o) => {
    const shell = o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
    const split = (k: string) =>
      clean(o.str(k, "") ?? "")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
    const flags = split("flags");
    for (const f of flags) if (!f.startsWith("-") || /[\u0000-\u001f\u007f]/.test(f)) fail("aFlagNeedsDash", { name: "flags" });
    const args = split("args");
    for (const a of args) if (a.startsWith("-")) fail("aOptionStart", { name: "args" });
    const paths = split("paths");
    const tokens = [o.str("subcommand", "status") ?? "status", ...flags, ...args, ...(paths.length ? ["--", ...paths] : [])];
    const cmd = gitLine(tokens, shell);
    const parsed = parseCommand(cmd, shell);
    return out(riskBlock(parsed, assess(parsed), o.bool("confirm"), cmd), "git-command.txt");
  },
});

const parserTool = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគពាក្យបញ្ជា Git",
  ov: [
    "Splits a git command line into environment variables, global options, subcommand, mode word, flags with their long names and meanings, arguments and paths after --, understanding bash, PowerShell and cmd quoting.",
    "បំបែកបន្ទាត់ពាក្យបញ្ជា git ជាអថេរបរិស្ថាន ជម្រើសសកល subcommand ពាក្យរបៀប flag ជាមួយឈ្មោះវែង និងន័យ អាគុយម៉ង់ និងផ្លូវបន្ទាប់ពី -- ដោយយល់ពីសញ្ញាសម្រង់ bash, PowerShell និង cmd។",
  ],
  opts: [
    inp(
      "A git command line (line continuations are joined; only the first command is analysed).",
      "បន្ទាត់ពាក្យបញ្ជា git (បន្ទាត់បន្តត្រូវបានភ្ជាប់ មានតែពាក្យបញ្ជាទីមួយត្រូវបានវិភាគ)។",
    ),
    c("shell"),
    c("format"),
  ],
  s: [
    { input: "git -C repo commit -am 'fix: typo' --no-verify" },
    { input: "GIT_TRACE=1 git push --force-with-lease=main:origin/main origin main -- docs", format: "json" },
  ],
  refs: ["git-cli", "git-docs"],
  run: (o, text) => {
    const shell = o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
    const p = parseCommand(commandsOf(text, shell)[0], shell);
    if (!p.ok) fail("aNothing", { expected: "a git command line" });
    if (o.str("format", "text") === "json")
      return out(
        json({
          env: p.env,
          globals: p.globals,
          subcommand: p.sub,
          mode: p.mode,
          flags: p.flags.map((f) => ({ flag: f.raw, name: f.name, value: f.value ?? null })),
          args: p.args,
          paths: p.paths,
          operators: p.operators,
        }),
        "git-command.json",
        {},
        "application/json",
      );
    const rows = [
      `Environment : ${p.env.join(" ") || "(none)"}`,
      `Global opts : ${p.globals.join(" ") || "(none)"}`,
      `Subcommand  : ${p.sub}${p.mode ? ` ${p.mode}` : ""}`,
      "Flags:",
      ...(p.flags.length ? p.flags.map((f) => `  ${f.raw}${f.value !== undefined ? ` = ${f.value}` : ""}  -> ${f.name}`) : ["  (none)"]),
      `Arguments   : ${p.args.join(" ") || "(none)"}`,
      `Paths (--)  : ${p.paths.join(" ") || "(none)"}`,
    ];
    if (p.operators.length)
      rows.push(`Shell operators outside quotes: ${[...new Set(p.operators)].join(" ")} (only the first command was analysed)`);
    return out(rows.join("\n"), "git-command-parse.txt");
  },
});

const validator = mk({
  kind: "parse",
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ពាក្យបញ្ជា Git",
  ov: [
    "Checks each pasted git command: quotes balanced, starts with git, subcommand known, flags known for that subcommand, risky forms (force push, reset --hard, clean, disabled TLS verification, secrets in URLs) and shell operators that chain other programs.",
    "ពិនិត្យពាក្យបញ្ជា git នីមួយៗដែលបានបិទភ្ជាប់៖ សញ្ញាសម្រង់ត្រូវគ្នា ចាប់ផ្តើមដោយ git subcommand ស្គាល់ flag ស្គាល់សម្រាប់ subcommand នោះ ទម្រង់ហានិភ័យ (force push, reset --hard, clean, បិទការផ្ទៀងផ្ទាត់ TLS, ព័ត៌មានសម្ងាត់ក្នុង URL) និងសញ្ញាប្រតិបត្តិការសែលដែលភ្ជាប់កម្មវិធីផ្សេង។",
  ],
  sensitive: true,
  opts: [
    inp(
      "One git command per line (backslash, backtick or caret line continuations are joined).",
      "ពាក្យបញ្ជា git មួយក្នុងមួយបន្ទាត់ (បន្ទាត់បន្តដោយ backslash, backtick ឬ caret ត្រូវបានភ្ជាប់)។",
    ),
    c("shell"),
  ],
  s: [
    { input: "git commit -m 'ok'\ngit push --force origin main\ngit status | less" },
    { input: "git -c http.sslVerify=false clone https://user:tok3n@example.com/r.git\ngit frobnicate\ngit log --oneline --graph" },
  ],
  refs: ["git-cli", "git-docs"],
  run: (o, text) => {
    const shell = o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
    const lines = commandsOf(text, shell);
    const res: string[] = [];
    let bad = 0;
    lines.forEach((line, i) => {
      const p = parseCommand(line, shell);
      const issues: string[] = [];
      if (!p.ok) issues.push(`ERROR ${p.error}`);
      else {
        if (!KNOWN_SUBS.has(p.sub)) issues.push(`ERROR unknown subcommand "${p.sub}"`);
        const def = CMDS[p.sub];
        if (def) {
          const allowed = new Set(def.modes.flatMap((m) => (m.flags ?? []).map((f) => f.replace(/[=:].*$/, ""))));
          for (const f of p.flags)
            if (f.name.startsWith("--") && !allowed.has(f.name) && !FLAGS[f.name])
              issues.push(`INFO ${f.name} is not in this tool's table for git ${p.sub} (it may still be valid)`);
        }
        if (p.operators.length)
          issues.push(
            `WARN shell operators ${[...new Set(p.operators)].join(" ")} chain or redirect other programs; validate each command on its own`,
          );
        for (const f of assess(p)) issues.push(`${f.severity === "danger" ? "DANGER" : "WARN"} ${f.text}`);
        if (p.args.some((a) => a.startsWith("-")) && !p.paths.length)
          issues.push("INFO an argument starts with a dash after the flags; add -- before file names that look like options");
      }
      if (issues.some((x) => x.startsWith("ERROR") || x.startsWith("DANGER"))) bad += 1;
      res.push(
        `${i + 1}. ${gitLabel(issues.length ? "ISSUES" : "OK")}  ${line.length > 90 ? `${line.slice(0, 89)}…` : line}`,
        ...issues.map((x) => `     ${x}`),
      );
    });
    res.push("", `${lines.length} command(s), ${bad} with errors or danger.`);
    return out(res.join("\n"), "git-command-validation.txt");
  },
});

const explainer = mk({
  kind: "parse",
  kh: "ឧបករណ៍ពន្យល់ពាក្យបញ្ជា Git",
  ov: [
    "Explains a git command in plain words: what the subcommand does, what every flag means, what the arguments are, what it risks and which modern alternative exists. Nothing is executed.",
    "ពន្យល់ពាក្យបញ្ជា git ជាពាក្យសាមញ្ញ៖ subcommand ធ្វើអ្វី flag នីមួយៗមានន័យអ្វី អាគុយម៉ង់ជាអ្វី ហានិភ័យអ្វី និងមានជម្រើសទំនើបអ្វី។ គ្មានអ្វីត្រូវបានរត់ទេ។",
  ],
  sensitive: true,
  opts: [inp("A git command line to explain.", "បន្ទាត់ពាក្យបញ្ជា git ដែលត្រូវពន្យល់។"), c("shell")],
  s: [{ input: "git rebase -i --autosquash origin/main" }, { input: "git push --force-with-lease=main:origin/main origin main" }],
  refs: ["git-cli", "git-docs"],
  run: (o, text) => {
    const shell = o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
    const p = parseCommand(commandsOf(text, shell)[0], shell);
    if (!p.ok) fail("aNothing", { expected: "a git command line" });
    const def = CMDS[p.sub];
    const rows = [
      `git ${p.sub}${p.mode ? ` ${p.mode}` : ""}: ${def ? def.en : "a Git subcommand that this tool has no description for; see the manual page"}`,
    ];
    if (p.globals.length)
      rows.push(
        "",
        `Before the subcommand: ${p.globals.join(" ")} (global options: -C runs in another directory, -c sets a one-off configuration value)`,
      );
    if (p.env.length) rows.push(`Environment for this run: ${p.env.join(" ")}`);
    if (p.flags.length) rows.push("", "Flags:", ...p.flags.map((f) => `  ${flagLine(f.name, f.value)}`));
    if (p.args.length)
      rows.push("", `Arguments: ${p.args.join(", ")} (revisions, branches, remotes or files; their role depends on the subcommand)`);
    if (p.paths.length) rows.push(`After "--" only file paths: ${p.paths.join(", ")}`);
    const f = assess(p);
    if (f.length) rows.push("", "Risks:", ...f.map((x) => `  ${x.severity.toUpperCase()}: ${x.text}`));
    if (ALTERNATIVE[p.sub]) rows.push("", `Alternative: ${ALTERNATIVE[p.sub]}`);
    if (tokenize(commandsOf(text, shell)[0], shell).operators.length)
      rows.push("", "Note: the line contains shell operators; only the first git command was explained.");
    return out(rows.join("\n"), "git-command-explained.txt");
  },
});

// ------------------------------------------------------------------------------------------------- 39 generators
const dangerous = (sub: string): boolean => CMDS[sub].modes.some((m) => m.danger);

function generator(sub: string): GitTool {
  const def = CMDS[sub];
  const hasMode = def.modes.length > 1;
  return mk({
    kind: "gen",
    kh: KH(sub),
    ov: [
      `Builds a git ${sub} command (${def.en}) from options, quotes it for bash, PowerShell or cmd, validates names and revisions and rejects option injection. Nothing is executed.`,
      `បង្កើតពាក្យបញ្ជា git ${sub} (${def.kh}) ពីជម្រើស ដាក់សញ្ញាសម្រង់សម្រាប់ bash, PowerShell ឬ cmd ផ្ទៀងផ្ទាត់ឈ្មោះ និង revision ហើយបដិសេធការបញ្ចូលជម្រើសមិនត្រឹមត្រូវ។ គ្មានអ្វីត្រូវបានរត់ទេ។`,
    ],
    use: [
      `Use it when you need to ${def.en} and want the right flags without memorising them${hasMode ? "; pick the form in the operation list" : ""}.`,
      `ប្រើនៅពេលអ្នកត្រូវការ${def.kh} ហើយចង់បាន flag ត្រឹមត្រូវដោយមិនចាំ${hasMode ? " ជ្រើសរើសទម្រង់ក្នុងបញ្ជីប្រតិបត្តិការ" : ""}។`,
    ],
    limPlus: dangerous(sub)
      ? [
          "Destructive forms show a warning, a read-only preview and a backup first, and the command itself only after you tick the confirmation option.",
          "ទម្រង់ដែលបំផ្លាញទិន្នន័យបង្ហាញការព្រមាន ការមើលជាមុន និងការបម្រុងទុកមុន ហើយពាក្យបញ្ជាខ្លួនវាបង្ហាញតែបន្ទាប់ពីអ្នកធីកជម្រើសបញ្ជាក់។",
        ]
      : [
          "Flags are checked against git -h of Git 2.50 where possible; very old Git versions may lack some of them.",
          "flag ត្រូវបានពិនិត្យតាម git -h របស់ Git 2.50 ពេលអាច ជំនាន់ Git ចាស់ខ្លាំងអាចខ្វះ flag ខ្លះ។",
        ],
    opts: cmdOptions(def),
    s: def.samples,
    refs: [def.ref, "git-cli"],
    run: (o: Opts) => out(runCmd(def, o), `git-${sub}.txt`),
  });
}

const tools: Record<string, GitTool> = {
  "git-command-builder": builder,
  "git-command-parser": parserTool,
  "git-command-validator": validator,
  "git-command-explainer": explainer,
};
for (const sub of CMD_ORDER) {
  GEN_NAMES[sub] = `git-${sub}-command-generator`;
  tools[GEN_NAMES[sub]] = generator(sub);
}

export const commandTools: Record<string, GitTool> = withRelated(tools);
