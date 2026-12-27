/* Hook script analysis (validator and analyzer share one scan) and the hook troubleshooting tool. Reads text only. */
import { HOOK_NAMES, hookInfo } from "../core/c-hooks";
import { inp, invalid, lines, out, rawLines, se, tool, type GitTool } from "../core/c-kit";
import { maskText, scanText } from "../core/c-secrets";

export interface Issue {
  sev: "error" | "warning" | "info";
  line: number;
  msg: string;
}
export interface HookScan {
  hook: string;
  shebang: string;
  issues: Issue[];
  gitCommands: string[];
  tools: string[];
  readsStdin: boolean;
  args: number[];
  canBlock: boolean;
}

const NETWORK = /\b(?:curl|wget|nc|ncat|telnet|scp|sftp|ssh|rsync|ftp)\b|\bgit\s+(?:push|fetch|pull|clone|ls-remote)\b/;
const DESTRUCT = [
  {
    re: /\brm\s+-[a-zA-Z]*[rR][a-zA-Z]*[fF]|\brm\s+-[a-zA-Z]*[fF][a-zA-Z]*[rR]/,
    msg: "rm -rf in a hook can delete the wrong directory if a variable is empty",
  },
  { re: /\bgit\s+reset\s+--hard/, msg: "git reset --hard discards work" },
  { re: /\bgit\s+clean\s+-[a-zA-Z]*f/, msg: "git clean -f deletes untracked files" },
  { re: /\bgit\s+push\b.*(?:--force\b(?!-with-lease)|\s-f\b)/, msg: "force push from a hook" },
  {
    re: /\bgit\s+(?:filter-branch|filter-repo)\b|\bgit\s+reflog\s+expire|\bgit\s+gc\s+--prune=now|\bgit\s+stash\s+(?:drop|clear)|\bgit\s+checkout\s+--\s+\./,
    msg: "history or work-tree destroying Git command",
  },
];
const BASHISM = [
  { re: /\[\[/, what: "[[ ]]" },
  { re: /<<</, what: "here-string <<<" },
  { re: /^\s*function\s+\w+/, what: "function keyword" },
  { re: /\$'[^']*'/, what: "$'...' quoting" },
  { re: /\w=\(/, what: "arrays" },
  { re: /^\s*source\s+/, what: "source (use .)" },
  { re: /\$\{[A-Za-z_]+\/\/?/, what: "${var//x/y}" },
  { re: /\becho\s+-e\b/, what: "echo -e (use printf)" },
  { re: /\bread\s+-[a-z]*[ads]/, what: "read -a/-d/-s" },
  { re: /<\(/, what: "process substitution" },
];

export function scanHook(text: string, hint = "(auto)"): HookScan {
  rawLines(text);
  const ls = text.split("\n");
  const issues: Issue[] = [];
  const first = ls[0] ?? "";
  const shebang = first.startsWith("#!") ? first.replace(/\r$/, "") : "";
  let hook = hint !== "(auto)" ? hint : "";
  if (!hook) {
    for (const l of ls.slice(0, 15)) {
      const m = /^#\s*([a-z-]+)\b/.exec(l);
      if (m && HOOK_NAMES.includes(m[1])) {
        hook = m[1];
        break;
      }
    }
  }
  if (!shebang)
    issues.push({ sev: "error", line: 1, msg: "no shebang (#!/bin/sh): Git cannot run the file on most systems (Exec format error)" });
  else if (
    !/^#!\s*(?:\/bin\/(?:ba)?sh|\/usr\/bin\/env\s+(?:-S\s+)?(?:ba|z)?sh|\/usr\/bin\/env\s+(?:python3?|node|ruby|perl)|\/usr\/bin\/(?:python3?|perl|ruby))\b/.test(
      shebang,
    )
  )
    issues.push({ sev: "warning", line: 1, msg: `unusual interpreter "${shebang.slice(0, 50)}": make sure it exists on every machine` });
  if (ls.some((l) => l.includes("\r")))
    issues.push({
      sev: "error",
      line: ls.findIndex((l) => l.includes("\r")) + 1,
      msg: "CRLF line endings: the shebang becomes /bin/sh\\r and fails (bad interpreter). Convert to LF and add '*.sh text eol=lf' to .gitattributes",
    });
  const posix = /\bsh\b/.test(shebang) && !/bash|zsh/.test(shebang);
  const gitCmds = new Set<string>();
  const toolsUsed = new Set<string>();
  let readsStdin = false;
  const args = new Set<number>();
  let hasExitNonZero = false;
  let hasSetE = false;
  ls.forEach((raw, i) => {
    const l = raw.replace(/\r$/, "");
    const code = l.replace(/^\s*#.*$/, "");
    if (!code.trim()) return;
    const n = i + 1;
    for (const m of code.matchAll(/\bgit\s+(?:-[A-Za-z]\s+\S+\s+|--[a-z-]+(?:=\S+)?\s+)*([a-z][a-z-]+)/g)) gitCmds.add(m[1]);
    for (const m of code.matchAll(
      /(?:^|[|;&(]\s*|\s)(npx|npm|pnpm|yarn|node|python3?|ruby|go|cargo|make|eslint|prettier|ruff|black|shellcheck|gitleaks|trufflehog|docker|mvn|gradle|dotnet)\b/g,
    ))
      toolsUsed.add(m[1]);
    if (/\bread\b/.test(code) || /\bcat\b(?!\s+["'$.\w/-])/.test(code) || /<\s*\/dev\/stdin/.test(code)) readsStdin = true;
    for (const m of code.matchAll(/\$\{?([1-9])\b/g)) args.add(Number(m[1]));
    if (/\bexit\s+[1-9]\b|\breturn\s+[1-9]\b/.test(code)) hasExitNonZero = true;
    if (/\bset\s+-[a-z]*e/.test(code)) hasSetE = true;
    if (NETWORK.test(code))
      issues.push({
        sev: "warning",
        line: n,
        msg: "network call: it slows every Git operation and fails offline; prefer local checks and run network steps in CI",
      });
    for (const d of DESTRUCT)
      if (d.re.test(code)) issues.push({ sev: "error", line: n, msg: `${d.msg}: hooks must not run destructive commands` });
    if (/\|\s*(?:ba|z)?sh\b/.test(code))
      issues.push({ sev: "error", line: n, msg: "pipes data into a shell: never execute downloaded or generated text" });
    if (/--no-verify|\bHUSKY=0\b/.test(code))
      issues.push({
        sev: "info",
        line: n,
        msg: "mentions --no-verify: bypassing hooks should be the exception, keep the same checks in CI",
      });
    if (/sslVerify\s*=?\s*false|GIT_SSL_NO_VERIFY/.test(code)) issues.push({ sev: "error", line: n, msg: "disables TLS verification" });
    if (posix)
      for (const b of BASHISM)
        if (b.re.test(code))
          issues.push({
            sev: "warning",
            line: n,
            msg: `${b.what} is not POSIX sh but the shebang says sh: use bash in the shebang or rewrite`,
          });
    if (/[^"'\w]\$(?:1|@|\*)(?![\w])|\s\$\{?(?:1|2|3)\}?(?![\w"])/.test(code.replace(/"[^"]*"/g, '""').replace(/'[^']*'/g, "''")))
      issues.push({ sev: "warning", line: n, msg: 'unquoted argument: paths with spaces will break; write "$1"' });
    if (hook === "pre-commit" && /\bgit\s+add\b/.test(code))
      issues.push({
        sev: "warning",
        line: n,
        msg: "git add in pre-commit changes what gets committed; limit it to files that the formatter just fixed",
      });
    if (hook === "post-commit" && /\bgit\s+commit\b/.test(code))
      issues.push({ sev: "error", line: n, msg: "committing from post-commit triggers the hook again (endless loop)" });
    if (hook && hook.startsWith("post-") && /\bexit\s+[1-9]\b/.test(code))
      issues.push({ sev: "info", line: n, msg: "post-* hooks cannot change the outcome; a non-zero exit only prints a warning" });
  });
  const info = hook ? hookInfo(hook) : undefined;
  if (hook && !info) issues.push({ sev: "warning", line: 0, msg: `"${hook.slice(0, 30)}" is not a known hook name` });
  if (info?.blocks && !hasExitNonZero && !hasSetE)
    issues.push({
      sev: "warning",
      line: 0,
      msg: `${hook} can block, but the script has no 'exit 1' and no 'set -e': it can never reject anything`,
    });
  if (info && info.stdin !== "none" && !readsStdin)
    issues.push({ sev: "info", line: 0, msg: `${hook} receives lines on stdin (${info.stdin}) but the script does not read them` });
  const found = scanText(text, "(hook)");
  for (const f of found)
    issues.push({
      sev: "error",
      line: f.line,
      msg: `looks like a hard-coded secret (${f.title}, ${f.masked}): read it from the environment instead`,
    });
  if (!ls.some((l) => /#\s*Install|chmod/.test(l)))
    issues.push({
      sev: "info",
      line: 0,
      msg: "remember the executable bit: chmod +x <hook> (git update-index --chmod=+x for a shared hooks directory)",
    });
  return {
    hook: hook || "(unknown)",
    shebang,
    issues,
    gitCommands: [...gitCmds].sort(),
    tools: [...toolsUsed].sort(),
    readsStdin,
    args: [...args].sort((a, b) => a - b),
    canBlock: hasExitNonZero || hasSetE,
  };
}

export function analyzeHook(text: string, hint: string, mode: "validate" | "analyze") {
  const s = scanHook(text, hint);
  const sev = (k: Issue["sev"]) => s.issues.filter((i) => i.sev === k);
  const info = hookInfo(s.hook);
  const head = [`Hook: ${s.hook}${info ? ` (${info.side}-side, runs ${info.when})` : ""}`, `Interpreter: ${s.shebang || "(none)"}`];
  if (mode === "analyze") {
    return out(
      [
        ...head,
        `Can block (non-zero exit possible): ${s.canBlock ? "yes" : "no"}${info ? `; this hook ${info.blocks ? "can block" : "cannot block"}` : ""}`,
        `Reads stdin: ${s.readsStdin ? "yes" : "no"}`,
        `Arguments used: ${s.args.length ? s.args.map((a) => `$${a}`).join(" ") : "none"}${info ? ` (expected: ${info.args})` : ""}`,
        `Git commands: ${s.gitCommands.join(", ") || "none"}`,
        `Other tools: ${s.tools.join(", ") || "none"}`,
        "",
        `Findings (${s.issues.length})`,
        ...s.issues.map((i) => `${i.sev.toUpperCase()}${i.line ? ` line ${i.line}` : ""}: ${i.msg}`),
      ].join("\n"),
      "hook-analysis.txt",
      { issues: s.issues.length },
    );
  }
  const verdict = sev("error").length ? "NOT OK" : sev("warning").length ? "OK with warnings" : "OK";
  return out(
    [
      ...head,
      `Result: ${verdict} (${sev("error").length} errors, ${sev("warning").length} warnings, ${sev("info").length} notes)`,
      "",
      ...s.issues.map((i) => `${i.sev.toUpperCase().padEnd(7)} ${i.line ? `line ${i.line}: ` : ""}${i.msg}`),
      "",
      "Also run: sh -n hook   (or bash -n hook), and shellcheck hook when installed.",
    ].join("\n"),
    "hook-validation.txt",
    { errors: sev("error").length },
  );
}

// ------------------------------------------------------------------------------------------------- troubleshooting
interface Rule {
  re: RegExp;
  title: string;
  cause: string;
  check: string;
  fix: string;
}
const RULES: Rule[] = [
  {
    re: /hook was ignored because it'?s not set as executable|Permission denied.*hooks?|cannot exec '.*hooks?\//i,
    title: "The hook is not executable",
    cause: "The file has no executable bit, so Git skips it (or fails with Permission denied).",
    check: "ls -l .git/hooks/<hook>",
    fix: "chmod +x .git/hooks/<hook>; for a shared directory also: git update-index --chmod=+x .githooks/<hook>",
  },
  {
    re: /bad interpreter|\^M|\\r|\/bin\/sh\r|cannot spawn .*No such file or directory/i,
    title: "CRLF line endings or a missing interpreter",
    cause: "The script was saved with Windows line endings, so the shebang names /bin/sh followed by a carriage return.",
    check: "file .git/hooks/<hook>    (look for CRLF)",
    fix: "Convert to LF (dos2unix <hook>) and add to .gitattributes:  *.sh text eol=lf   and   .githooks/* text eol=lf",
  },
  {
    re: /Exec format error/i,
    title: "No shebang line",
    cause: "The first line is not a shebang, so the kernel does not know how to run the file.",
    check: "head -n 1 .git/hooks/<hook>",
    fix: "Start the file with #!/bin/sh (or #!/usr/bin/env bash).",
  },
  {
    re: /(?:npx|npm|node|pnpm|yarn|python3?|ruby|eslint|prettier): (?:command )?not found|command not found|is not recognized as an internal or external command/i,
    title: "A tool is not on the hook's PATH",
    cause: "Hooks started from a GUI client or an IDE get a minimal PATH, and version managers (nvm, asdf, pyenv) are not loaded.",
    check: "git commit from a terminal; echo $PATH inside the hook",
    fix: "Load the version manager in the hook or in ~/.config/husky/init.sh, or call the tool with an absolute path; use npx --no-install for local tools.",
  },
  {
    re: /core\.hooksPath|Cowardly refusing to install hooks/i,
    title: "core.hooksPath is set",
    cause: "Git looks for hooks in the configured directory, not in .git/hooks; some installers refuse to run when it is set.",
    check: "git config --show-origin --get-all core.hooksPath",
    fix: "Put the hook in that directory, or unset it: git config --unset core.hooksPath (add --global if it comes from the global config), then install again.",
  },
  {
    re: /husky(?: - |\s)(?:install|\w+)? ?(?:command )?(?:is )?DEPRECATED|husky\.sh|husky install/i,
    title: "Old Husky setup",
    cause: "Husky 9 no longer needs husky.sh or 'husky install' in the hook files.",
    check: "cat .husky/pre-commit",
    fix: 'Remove the husky.sh lines, set "prepare": "husky" in package.json and run npm install.',
  },
  {
    re: /pre-receive hook declined|remote rejected.*(?:hook declined|protected branch|GH006)|update hook declined/i,
    title: "The server rejected the push",
    cause: "A server-side hook or a protected branch rule refused your update; the reason is in the remote: lines of the message.",
    check: "git push and read every 'remote:' line; git log --oneline origin/<branch>..HEAD",
    fix: "Follow the message (open a pull request, fix the commit message, remove the secret). Do not force push to get around a protection.",
  },
  {
    re: /hooks? (?:not running|doesn'?t run|never runs)|not (?:being )?(?:run|called|triggered)/i,
    title: "The hook does not run",
    cause:
      "Common causes: wrong file name (no .sample), not executable, a different core.hooksPath, --no-verify, or a cloned repository (hooks are not cloned).",
    check: "git rev-parse --git-path hooks; git config core.hooksPath; ls -l $(git rev-parse --git-path hooks)",
    fix: "Name it exactly like the hook (pre-commit, not pre-commit.sh), make it executable, and share hooks through core.hooksPath or a tool such as Husky or pre-commit.",
  },
  {
    re: /timed? ?out|too slow|takes (?:very )?long|hangs?/i,
    title: "The hook is slow or hangs",
    cause: "It runs the whole test suite, a network call, or waits for input that never comes.",
    check: "time .git/hooks/<hook>",
    fix: "Check only staged files, move long jobs to CI, remove network calls, and never read from a terminal inside a hook.",
  },
  {
    re: /no staged files match|lint-staged|Cannot find module|MODULE_NOT_FOUND/i,
    title: "Dependencies are missing or nothing matches",
    cause: "lint-staged found no file for its globs, or node_modules is not installed in this clone.",
    check: "npm ls --depth=0; git diff --cached --name-only",
    fix: "Run npm install (or npm ci) and check the glob patterns in the lint-staged configuration.",
  },
  {
    re: /'sh' is not recognized|\.ps1|powershell/i,
    title: "Windows: hooks are run by Git's own sh",
    cause: "Git for Windows runs hooks with its bundled sh; a PowerShell script is not run directly.",
    check: "where sh; git --exec-path",
    fix: "Keep a small sh hook that calls PowerShell: powershell.exe -NoProfile -ExecutionPolicy Bypass -File .githooks/pre-commit.ps1",
  },
];
const trouble = tool({
  kh: "ឧបករណ៍ដោះស្រាយបញ្ហា Git Hook",
  kind: "analyze",
  subj: [
    "an error message or symptom of a Git hook and explains the likely cause and the fix",
    "សារកំហុស ឬរោគសញ្ញានៃ Git hook ហើយពន្យល់ពីមូលហេតុដែលអាចកើតមាន និងការជួសជុល",
  ],
  extra: [
    "The causes are matched by keywords in the text you paste; an unusual setup needs a look at the real files.",
    "មូលហេតុត្រូវបានផ្គូផ្គងដោយពាក្យគន្លឹះក្នុងអត្ថបទដែលអ្នកបិទភ្ជាប់ ការរៀបចំមិនធម្មតាត្រូវមើលឯកសារពិត។",
  ],
  input: true,
  options: [
    inp("Paste the error message, or describe what happens.", "បិទភ្ជាប់សារកំហុស ឬពិពណ៌នាអ្វីដែលកើតឡើង។"),
    se(
      "os",
      ["any", "linux", "macos", "windows"],
      "any",
      "Operating system, to add platform notes.",
      "ប្រព័ន្ធប្រតិបត្តិការ ដើម្បីបន្ថែមកំណត់ចំណាំតាមវេទិកា។",
    ),
  ],
  samples: [
    {
      input:
        "hint: The '.git/hooks/pre-commit' hook was ignored because it's not set as executable.\nhint: You can disable this warning with `git config advice.ignoredHook false`.",
    },
    {
      input: "env: bash\\r: No such file or directory\nhusky - pre-commit hook exited with code 127 (error)\nnpx: command not found",
      os: "windows",
    },
  ],
  related: ["git-hook-validator", "git-hook-permission-configuration-generator", "git-hook-script-analyzer"],
  refs: ["githooks", "husky", "pre-commit"],
  run: (o, text) => {
    lines(text);
    const hits = RULES.filter((r) => r.re.test(text));
    const os = o.str("os", "any") ?? "any";
    const res = hits.length ? hits : [];
    const lines2 = res.flatMap((r, i) => [
      `${i + 1}. ${r.title}`,
      `   Cause: ${r.cause}`,
      `   Check: ${r.check}`,
      `   Fix:   ${r.fix}`,
      "",
    ]);
    const general = [
      "No known pattern matched. General checklist:",
      "1. git rev-parse --git-path hooks   (where does Git look?)",
      "2. git config --show-origin core.hooksPath",
      "3. ls -l on the hook: name without extension, executable bit, shebang, LF endings",
      "4. run the hook by hand: .git/hooks/<hook> (with the arguments it expects)",
      "5. GIT_TRACE=1 git commit   (shows which hook is started)",
      "",
    ];
    const notes =
      os === "windows"
        ? [
            "Windows notes: hooks run in Git for Windows' sh; keep LF endings (core.autocrlf=input or .gitattributes eol=lf); executable bits come from git update-index --chmod=+x, not from the file system.",
          ]
        : os === "macos"
          ? ["macOS notes: GUI apps do not load your shell profile, so tools installed by nvm or Homebrew may be missing from PATH."]
          : [];
    return out(
      [...(res.length ? [`${res.length} likely cause(s)`, "", ...lines2] : general), ...notes].join("\n").trimEnd(),
      "hook-troubleshooting.txt",
      { matches: res.length },
    );
  },
});
void invalid;
void maskText;
export const hooksCheckTools: Record<string, GitTool> = { "git-hook-troubleshooting-tool": trouble };
