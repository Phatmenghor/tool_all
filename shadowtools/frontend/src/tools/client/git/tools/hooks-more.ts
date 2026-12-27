/* Git Hooks and Automation, part 2: installation, permissions, Husky, Lefthook, pre-commit, lint-staged, commitlint and the check hooks. */
import { stringify } from "yaml";
import {} from "../core/c-hooks";
import { bo, hookCommand, invalid, nu, O, out, pathArg, se, tool, tx, type GitTool } from "../core/c-kit";
import { hooksExtraTools } from "./hooks-extra";

const REFS = ["githooks", "git-docs", "posix-sh"];
const dirOk = (v: string): string => {
  const d = pathArg(v, "directory");
  if (!/^[A-Za-z0-9_./-]+$/.test(d) || d.includes("..") || d.startsWith("/"))
    invalid("directory must be a relative path of letters, digits, . _ - /");
  return d;
};
const PMS = ["npm", "pnpm", "yarn", "bun"] as const;
const pmOpt = () => se("pm", PMS, "npm", "Package manager.", "កម្មវិធីគ្រប់គ្រងកញ្ចប់។");
const pmRun = (pm: string, cmd: string) =>
  ({ npm: `npx --no-install ${cmd}`, pnpm: `pnpm exec ${cmd}`, yarn: `yarn ${cmd}`, bun: `bunx ${cmd}` })[pm] ?? cmd;
const pmAdd = (pm: string, pkg: string) =>
  ({
    npm: `npm install --save-dev ${pkg}`,
    pnpm: `pnpm add --save-dev ${pkg}`,
    yarn: `yarn add --dev ${pkg}`,
    bun: `bun add --dev ${pkg}`,
  })[pm] ?? pkg;

const installer = tool({
  kh: "កម្មវិធីបង្កើតស្គ្រីបដំឡើង Git Hook",
  kind: "gen",
  subj: [
    "an installation script that activates the hooks of a shared directory (core.hooksPath or copy with backup)",
    "ស្គ្រីបដំឡើងដែលធ្វើឱ្យ hook នៃថតរួមដំណើរការ (core.hooksPath ឬចម្លងដោយមានការបម្រុងទុក)",
  ],
  options: [
    se(
      "mode",
      ["hooksPath", "copy"],
      "hooksPath",
      "hooksPath points Git at the directory; copy copies the files into .git/hooks (existing different files are saved as .bak).",
      "hooksPath ចង្អុល Git ទៅថត៖ copy ចម្លងឯកសារចូល .git/hooks (ឯកសារដែលមានស្រាប់ខុសគ្នាត្រូវរក្សាទុកជា .bak)។",
    ),
    tx("dir", ".githooks", "Directory in the repository that holds the hooks.", "ថតក្នុង repository ដែលផ្ទុក hook។"),
    O.shell(),
  ],
  samples: [{}, { mode: "copy", dir: "tools/hooks", shell: "powershell" }],
  related: ["git-hook-permission-configuration-generator", "husky-configuration-generator", "git-hook-generator"],
  refs: REFS,
  run: (o) => {
    const dir = dirOk(o.str("dir", ".githooks") ?? "");
    const mode = o.choice("mode", ["hooksPath", "copy"] as const, "hooksPath");
    if (o.choice("shell", ["bash", "powershell"] as const, "bash") === "powershell")
      return out(
        [
          "# Run from anywhere inside the repository (Windows PowerShell or PowerShell 7).",
          "$ErrorActionPreference = 'Stop'",
          "$root = git rev-parse --show-toplevel",
          "Set-Location $root",
          `$src = '${dir}'`,
          'if (-not (Test-Path $src)) { throw "missing $src" }',
          ...(mode === "hooksPath"
            ? ["git config core.hooksPath $src", 'Write-Host "core.hooksPath = $src (this repository only)"']
            : [
                "$target = git rev-parse --git-path hooks",
                "foreach ($f in Get-ChildItem $src -File) {",
                "  $dest = Join-Path $target $f.Name",
                '  if ((Test-Path $dest) -and ((Get-FileHash $dest).Hash -ne (Get-FileHash $f.FullName).Hash)) { Copy-Item $dest "$dest.bak" -Force }',
                "  Copy-Item $f.FullName $dest -Force",
                "}",
              ]),
          "# Git for Windows runs hooks with its own sh; the executable bit comes from the index:",
          "git ls-files --stage -- $src",
        ].join("\n"),
        "install-hooks.ps1",
      );
    return out(
      [
        "#!/usr/bin/env bash",
        "set -euo pipefail",
        'cd "$(git rev-parse --show-toplevel)"',
        `src=${dir}`,
        '[ -d "$src" ] || { echo "missing $src" >&2; exit 1; }',
        'for f in "$src"/*; do [ -f "$f" ] && chmod +x "$f"; done',
        ...(mode === "hooksPath"
          ? ['git config core.hooksPath "$src"', 'echo "core.hooksPath = $src (this repository only)"']
          : [
              "target=$(git rev-parse --git-path hooks)",
              'for f in "$src"/*; do',
              '  [ -f "$f" ] || continue',
              '  dest="$target/$(basename "$f")"',
              '  if [ -e "$dest" ] && ! cmp -s "$f" "$dest"; then cp "$dest" "$dest.bak"; fi',
              '  cp "$f" "$dest"',
              '  chmod +x "$dest"',
              "done",
              'echo "hooks copied to $target"',
            ]),
      ].join("\n"),
      "install-hooks.sh",
    );
  },
});

const perms = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់សិទ្ធិ Git Hook",
  kind: "gen",
  subj: [
    "the commands that make hooks executable on every platform and keep the executable bit in the repository",
    "ពាក្យបញ្ជាដែលធ្វើឱ្យ hook អាចដំណើរការបាននៅគ្រប់វេទិកា និងរក្សា executable bit ក្នុង repository",
  ],
  options: [
    tx("dir", ".githooks", "Hooks directory.", "ថត hook។"),
    tx("hooks", "pre-commit, commit-msg, pre-push", "Hook file names, comma separated.", "ឈ្មោះឯកសារ hook បំបែកដោយក្បៀស។"),
  ],
  samples: [{}, { dir: "tools/hooks", hooks: "pre-commit" }],
  related: ["git-hook-installation-script-generator", "git-hook-troubleshooting-tool", "git-hook-validator"],
  refs: ["githooks", "gitattributes"],
  run: (o) => {
    const dir = dirOk(o.str("dir", ".githooks") ?? "");
    const hooks = (o.str("hooks", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!hooks.length || hooks.length > 30) invalid("give 1 to 30 hook names");
    for (const h of hooks) if (!/^[a-z][a-z-]*$/.test(h)) invalid(`hook name "${h.slice(0, 30)}" is not allowed`);
    const files = hooks.map((h) => `${dir}/${h}`);
    return out(
      [
        "# Linux and macOS: set the executable bit in the working tree",
        `chmod +x ${files.join(" ")}`,
        "",
        "# Any platform (also Windows): record the executable bit in the index so every clone gets it",
        ...files.map((f) => `git update-index --chmod=+x ${f}`),
        "",
        "# Check: mode 100755 means executable",
        `git ls-files --stage -- ${dir}`,
        "",
        "# Keep LF line endings (a CRLF shebang fails). Add to .gitattributes:",
        `${dir}/* text eol=lf`,
        "",
        "# core.fileMode: Git for Windows sets it to false on file systems without modes; leave it as it is,",
        "# the index mode above is what counts. Show it with: git config core.fileMode",
        "",
        "# CI guard: fail when a hook is not executable in the index",
        `git ls-files --stage -- ${dir} | awk '$1 != "100755" { print "not executable: " $4; bad = 1 } END { exit bad }'`,
      ].join("\n"),
      "hook-permissions.sh",
    );
  },
});

const husky = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ Husky",
  kind: "gen",
  subj: [
    "a Husky 9 setup: install commands, the prepare script and the hook files",
    "ការដំឡើង Husky 9៖ ពាក្យបញ្ជាដំឡើង script prepare និងឯកសារ hook",
  ],
  options: [
    pmOpt(),
    tx("preCommit", "npx lint-staged", "Command for .husky/pre-commit.", "ពាក្យបញ្ជាសម្រាប់ .husky/pre-commit។"),
    bo("commitlint", true, "Add a commit-msg hook that runs commitlint.", "បន្ថែម hook commit-msg ដែលរត់ commitlint។"),
    tx(
      "prePush",
      "",
      "Optional command for .husky/pre-push (for example npm test).",
      "ពាក្យបញ្ជាស្រេចចិត្តសម្រាប់ .husky/pre-push (ឧទាហរណ៍ npm test)។",
    ),
  ],
  samples: [{}, { pm: "pnpm", preCommit: "pnpm lint-staged", commitlint: false, prePush: "pnpm test" }],
  related: ["lint-staged-configuration-generator", "commitlint-hook-generator", "lefthook-configuration-generator"],
  refs: ["husky", "commitlint", "githooks"],
  run: (o) => {
    const pm = o.choice("pm", PMS, "npm");
    const pc = hookCommand(o.str("preCommit", "npx lint-staged") ?? "", "preCommit");
    const pp = (o.str("prePush", "") ?? "").trim();
    const t = [
      `# 1. install (Husky 9; Node 18 or newer)`,
      pmAdd(pm, "husky"),
      `${pm === "npm" ? "npx" : pm === "pnpm" ? "pnpm exec" : pm === "yarn" ? "yarn" : "bunx"} husky init`,
      "",
      "# 2. package.json: husky init adds this so every clone installs the hooks",
      '{ "scripts": { "prepare": "husky" } }',
      "",
      "# 3. .husky/pre-commit",
      pc,
    ];
    if (o.bool("commitlint", true)) t.push("", "# 4. .husky/commit-msg", `${pmRun(pm, "commitlint")} --edit "$1"`);
    if (pp) t.push("", "# 5. .husky/pre-push", hookCommand(pp, "prePush"));
    t.push(
      "",
      "# CI and Docker builds do not need hooks: set HUSKY=0 there.",
      "# Make sure the files are executable: git update-index --chmod=+x .husky/pre-commit",
    );
    return out(t.join("\n"), "husky.txt");
  },
});

const lefthook = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ Lefthook",
  kind: "gen",
  subj: [
    "a lefthook.yml with parallel pre-commit commands on staged files and an optional pre-push test",
    "lefthook.yml ជាមួយពាក្យបញ្ជា pre-commit ស្របគ្នាលើឯកសារ staged និង test pre-push ស្រេចចិត្ត",
  ],
  options: [
    tx("lint", "npx eslint --max-warnings 0 {staged_files}", "Lint command (use {staged_files}).", "ពាក្យបញ្ជា lint (ប្រើ {staged_files})។"),
    tx("format", "npx prettier --check {staged_files}", "Format check command.", "ពាក្យបញ្ជាពិនិត្យទម្រង់។"),
    tx("glob", "*.{js,jsx,ts,tsx}", "Glob of files the commands apply to.", "glob នៃឯកសារដែលពាក្យបញ្ជាអនុវត្ត។"),
    tx("test", "npm test", "Command for pre-push (empty for none).", "ពាក្យបញ្ជាសម្រាប់ pre-push (ទទេគឺគ្មាន)។"),
  ],
  samples: [{}, { lint: "ruff check {staged_files}", format: "black --check {staged_files}", glob: "*.py", test: "pytest -q" }],
  related: ["husky-configuration-generator", "pre-commit-framework-configuration-generator", "lint-staged-configuration-generator"],
  refs: ["githooks", "git-docs", "yaml-spec"],
  run: (o) => {
    const glob = (o.str("glob", "*.{js,jsx,ts,tsx}") ?? "").trim();
    if (!/^[A-Za-z0-9_.*{},/-]+$/.test(glob)) invalid("glob may only use letters, digits and . _ * { } , / -");
    const cmd = (n: string, d: string) => {
      const v = (o.str(n, d) ?? "").trim();
      return v ? hookCommand(v.replace(/\{staged_files\}/g, "STAGED"), n).replace(/STAGED/g, "{staged_files}") : "";
    };
    const doc: Record<string, unknown> = {
      "pre-commit": {
        parallel: true,
        commands: {
          lint: { glob, run: cmd("lint", "npx eslint {staged_files}") },
          format: { glob, run: cmd("format", "npx prettier --check {staged_files}") },
        },
      },
    };
    const test = cmd("test", "npm test");
    if (test) doc["pre-push"] = { commands: { test: { run: test } } };
    return out(
      `# lefthook.yml: install with  npm install --save-dev lefthook  (or brew install lefthook), then run  lefthook install\n${stringify(doc, { lineWidth: 0 })}`,
      "lefthook.yml",
      {},
      "application/yaml",
    );
  },
});

const preCommit = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ framework pre-commit",
  kind: "gen",
  subj: [
    "a .pre-commit-config.yaml for the pre-commit framework (hygiene hooks, optional Gitleaks, Ruff, ShellCheck, Conventional Commits)",
    ".pre-commit-config.yaml សម្រាប់ framework pre-commit (hook អនាម័យ Gitleaks Ruff ShellCheck Conventional Commits ស្រេចចិត្ត)",
  ],
  extra: [
    "Hook revisions are pinned to releases known at the time of writing; run pre-commit autoupdate to move them.",
    "ការកែប្រែ hook ត្រូវបានភ្ជាប់នឹងការចេញផ្សាយដែលស្គាល់នៅពេលសរសេរ៖ រត់ pre-commit autoupdate ដើម្បីផ្លាស់ប្តូរ។",
  ],
  options: [
    bo("gitleaks", true, "Add the Gitleaks secret scan.", "បន្ថែមការស្កេនអាថ៌កំបាំង Gitleaks។"),
    bo("ruff", false, "Add Ruff (Python).", "បន្ថែម Ruff (Python)។"),
    bo("shellcheck", false, "Add ShellCheck.", "បន្ថែម ShellCheck។"),
    bo("conventional", false, "Add a commit-msg check for Conventional Commits.", "បន្ថែមការពិនិត្យ commit-msg សម្រាប់ Conventional Commits។"),
    nu(
      "maxkb",
      500,
      50,
      100000,
      "Largest file size (KB) allowed by check-added-large-files.",
      "ទំហំឯកសារធំបំផុត (KB) ដែល check-added-large-files អនុញ្ញាត។",
    ),
  ],
  samples: [{}, { gitleaks: false, ruff: true, shellcheck: true, conventional: true, maxkb: 1000 }],
  related: ["lefthook-configuration-generator", "husky-configuration-generator", "git-secret-detection-hook-generator"],
  refs: ["pre-commit", "gitleaks", "githooks"],
  run: (o) => {
    const repos: unknown[] = [
      {
        repo: "https://github.com/pre-commit/pre-commit-hooks",
        rev: "v5.0.0",
        hooks: [
          { id: "trailing-whitespace" },
          { id: "end-of-file-fixer" },
          { id: "check-yaml" },
          { id: "check-merge-conflict" },
          { id: "detect-private-key" },
          { id: "check-added-large-files", args: [`--maxkb=${o.int("maxkb", 500, 50, 100000)}`] },
        ],
      },
    ];
    if (o.bool("gitleaks", true)) repos.push({ repo: "https://github.com/gitleaks/gitleaks", rev: "v8.21.2", hooks: [{ id: "gitleaks" }] });
    if (o.bool("ruff", false))
      repos.push({ repo: "https://github.com/astral-sh/ruff-pre-commit", rev: "v0.8.4", hooks: [{ id: "ruff" }, { id: "ruff-format" }] });
    if (o.bool("shellcheck", false))
      repos.push({ repo: "https://github.com/shellcheck-py/shellcheck-py", rev: "v0.10.0.1", hooks: [{ id: "shellcheck" }] });
    if (o.bool("conventional", false))
      repos.push({
        repo: "https://github.com/compilerla/conventional-pre-commit",
        rev: "v3.6.0",
        hooks: [{ id: "conventional-pre-commit", stages: ["commit-msg"] }],
      });
    return out(
      `# .pre-commit-config.yaml. Install: pip install pre-commit && pre-commit install${o.bool("conventional", false) ? " --hook-type pre-commit --hook-type commit-msg" : ""}\n${stringify({ repos }, { lineWidth: 0 })}`,
      ".pre-commit-config.yaml",
      {},
      "application/yaml",
    );
  },
});

const lintStaged = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ lint-staged",
  kind: "gen",
  subj: [
    "a lint-staged configuration that formats and lints only the staged files",
    "ការកំណត់ lint-staged ដែលធ្វើទម្រង់ និង lint តែឯកសារ staged ប៉ុណ្ណោះ",
  ],
  options: [
    pmOpt(),
    bo("eslint", true, "Run ESLint on JS and TS files.", "រត់ ESLint លើឯកសារ JS និង TS។"),
    bo("prettier", true, "Run Prettier.", "រត់ Prettier។"),
    bo("stylelint", false, "Run Stylelint on CSS.", "រត់ Stylelint លើ CSS។"),
    se(
      "where",
      ["file", "package"],
      "file",
      "Write .lintstagedrc.json or a package.json key.",
      "សរសេរ .lintstagedrc.json ឬ key ក្នុង package.json។",
    ),
  ],
  samples: [{}, { pm: "pnpm", stylelint: true, where: "package" }],
  related: ["husky-configuration-generator", "git-formatting-hook-generator", "git-linting-hook-generator"],
  refs: ["husky", "githooks", "git-docs"],
  run: (o) => {
    const pm = o.choice("pm", PMS, "npm");
    const cfg: Record<string, string[]> = {};
    const eslint = o.bool("eslint", true);
    const pr = o.bool("prettier", true);
    if (eslint) cfg["*.{js,jsx,ts,tsx}"] = ["eslint --fix --max-warnings 0", ...(pr ? ["prettier --write"] : [])];
    if (pr) cfg["*.{json,md,yml,yaml}"] = ["prettier --write"];
    if (o.bool("stylelint", false)) cfg["*.{css,scss}"] = ["stylelint --fix", ...(pr ? ["prettier --write"] : [])];
    if (!Object.keys(cfg).length) invalid("turn on at least one tool");
    const json = JSON.stringify(
      o.choice("where", ["file", "package"] as const, "file") === "package" ? { "lint-staged": cfg } : cfg,
      null,
      2,
    );
    return out(
      [
        `# install: ${pmAdd(pm, "lint-staged")}`,
        `# run from the hook: ${pmRun(pm, "lint-staged")}`,
        o.choice("where", ["file", "package"] as const, "file") === "package"
          ? "# merge this key into package.json"
          : "# .lintstagedrc.json",
        json,
      ].join("\n"),
      "lintstagedrc.json",
      {},
      "application/json",
    );
  },
});

const commitlint = tool({
  kh: "កម្មវិធីបង្កើត hook commitlint",
  kind: "gen",
  subj: ["a commitlint configuration and the commit-msg hook that runs it", "ការកំណត់ commitlint និង hook commit-msg ដែលរត់វា"],
  options: [
    pmOpt(),
    nu("max", 72, 20, 200, "Maximum header length.", "ប្រវែងក្បាលអតិបរមា។"),
    tx(
      "types",
      "feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert",
      "Allowed types, comma separated.",
      "ប្រភេទដែលអនុញ្ញាត បំបែកដោយក្បៀស។",
    ),
    se(
      "runner",
      ["husky", "plain"],
      "husky",
      "Run it from Husky or from a plain .githooks/commit-msg script.",
      "រត់ពី Husky ឬពីស្គ្រីប .githooks/commit-msg ធម្មតា។",
    ),
  ],
  samples: [{}, { pm: "yarn", max: 100, types: "feat, fix, docs", runner: "plain" }],
  related: ["husky-configuration-generator", "git-commit-msg-hook-generator", "conventional-commit-validator"],
  refs: ["commitlint", "conventional-commits", "husky"],
  run: (o) => {
    const pm = o.choice("pm", PMS, "npm");
    const types = (o.str("types", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!types.length) invalid("give at least one type");
    for (const t of types) if (!/^[a-z]{2,15}$/.test(t)) invalid(`type "${t.slice(0, 20)}" must be 2 to 15 lower-case letters`);
    const run = o.choice("runner", ["husky", "plain"] as const, "husky");
    return out(
      [
        `# install: ${pmAdd(pm, "@commitlint/cli @commitlint/config-conventional")}`,
        "",
        "# commitlint.config.js",
        "export default {",
        "  extends: ['@commitlint/config-conventional'],",
        "  rules: {",
        `    'header-max-length': [2, 'always', ${o.int("max", 72, 20, 200)}],`,
        `    'type-enum': [2, 'always', ${JSON.stringify(types).replace(/"/g, "'")}],`,
        "  },",
        "};",
        "",
        run === "husky" ? "# .husky/commit-msg" : "# .githooks/commit-msg  (then: git config core.hooksPath .githooks)",
        ...(run === "plain" ? ["#!/bin/sh"] : []),
        `${pmRun(pm, "commitlint")} --edit "$1"`,
      ].join("\n"),
      "commitlint.txt",
    );
  },
});

export const hooksMoreTools: Record<string, GitTool> = {
  "git-hook-installation-script-generator": installer,
  "git-hook-permission-configuration-generator": perms,
  "husky-configuration-generator": husky,
  "lefthook-configuration-generator": lefthook,
  "pre-commit-framework-configuration-generator": preCommit,
  "lint-staged-configuration-generator": lintStaged,
  "commitlint-hook-generator": commitlint,
  ...hooksExtraTools,
};
