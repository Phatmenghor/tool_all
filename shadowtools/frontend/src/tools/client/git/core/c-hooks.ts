/* Git hook knowledge and script building. Scripts are POSIX sh (or bash where noted), pass `sh -n` / `bash -n`, make no network call and run no destructive command. */
import { clean, hookCommand, invalid } from "./c-kit";

export interface HookInfo {
  name: string;
  side: "client" | "server";
  args: string;
  stdin: string;
  blocks: boolean;
  when: string;
  note: string;
}
export const HOOKS: HookInfo[] = [
  {
    name: "pre-commit",
    side: "client",
    args: "none",
    stdin: "none",
    blocks: true,
    when: "before the commit message editor opens",
    note: "Runs on every commit; keep it fast. Check only staged files.",
  },
  {
    name: "prepare-commit-msg",
    side: "client",
    args: "$1 message file, $2 source (message, template, merge, squash, commit), $3 commit sha (for -c/-C/--amend)",
    stdin: "none",
    blocks: true,
    when: "after the default message is prepared, before the editor",
    note: "Edit the message file in place; do not fail on merge or squash.",
  },
  {
    name: "commit-msg",
    side: "client",
    args: "$1 message file",
    stdin: "none",
    blocks: true,
    when: "after the message is written",
    note: "Validate the message; a non-zero exit aborts the commit.",
  },
  {
    name: "post-commit",
    side: "client",
    args: "none",
    stdin: "none",
    blocks: false,
    when: "after a commit is created",
    note: "Cannot change the outcome. Do not commit from here (recursion).",
  },
  {
    name: "pre-push",
    side: "client",
    args: "$1 remote name, $2 remote URL",
    stdin: "lines: <local ref> <local oid> <remote ref> <remote oid>",
    blocks: true,
    when: "before objects are sent",
    note: "A non-zero exit stops the push.",
  },
  {
    name: "pre-rebase",
    side: "client",
    args: "$1 upstream, $2 branch being rebased (empty for the current branch)",
    stdin: "none",
    blocks: true,
    when: "before a rebase starts",
    note: "Use it to protect branches that were already published.",
  },
  {
    name: "post-checkout",
    side: "client",
    args: "$1 previous HEAD, $2 new HEAD, $3 1 for a branch checkout and 0 for a file checkout",
    stdin: "none",
    blocks: false,
    when: "after git checkout or git switch",
    note: "Also runs after clone and worktree add.",
  },
  {
    name: "post-merge",
    side: "client",
    args: "$1 1 for a squash merge",
    stdin: "none",
    blocks: false,
    when: "after a successful merge (and pull)",
    note: "Cannot abort the merge.",
  },
  {
    name: "post-rewrite",
    side: "client",
    args: "$1 the command (amend or rebase)",
    stdin: "lines: <old oid> <new oid>",
    blocks: false,
    when: "after commits are rewritten (amend, rebase)",
    note: "Useful to carry notes over to rewritten commits.",
  },
  {
    name: "pre-receive",
    side: "server",
    args: "none",
    stdin: "lines: <old oid> <new oid> <ref name>",
    blocks: true,
    when: "once, before any ref is updated",
    note: "Runs on the server; a non-zero exit rejects the whole push.",
  },
  {
    name: "update",
    side: "server",
    args: "$1 ref name, $2 old oid, $3 new oid",
    stdin: "none",
    blocks: true,
    when: "once per ref being updated",
    note: "Rejects one ref without stopping the others.",
  },
  {
    name: "post-receive",
    side: "server",
    args: "none",
    stdin: "lines: <old oid> <new oid> <ref name>",
    blocks: false,
    when: "after all refs are updated",
    note: "Cannot reject; use it for notifications or deployment triggers.",
  },
];
export const HOOK_NAMES = HOOKS.map((h) => h.name);
export const hookInfo = (name: string): HookInfo | undefined => HOOKS.find((h) => h.name === name);

export interface ScriptSpec {
  hook: string;
  shell?: "sh" | "bash";
  /** Short purpose line. */
  purpose: string;
  body: string[];
}

/** A complete hook file. */
export function hookScript(s: ScriptSpec): string {
  const sh = s.shell ?? "sh";
  const info = hookInfo(s.hook);
  return [
    sh === "bash" ? "#!/usr/bin/env bash" : "#!/bin/sh",
    `# ${s.hook}: ${s.purpose}`,
    `# Install:  cp ${s.hook} .git/hooks/${s.hook} && chmod +x .git/hooks/${s.hook}`,
    info ? `# Arguments: ${info.args}${info.stdin !== "none" ? `; stdin ${info.stdin}` : ""}` : "",
    "# Skipping a hook with --no-verify bypasses the checks; fix the cause instead, and keep the same checks in CI.",
    "set -eu",
    "",
    ...s.body,
  ]
    .filter((l, i) => l !== "" || i > 5)
    .join("\n");
}

/** `cmd || { message; exit 1; }` for a validated simple command. */
export const runOrFail = (cmd: string, label: string): string[] => {
  const c = hookCommand(cmd, "command");
  return [`if ! { ${c}; }; then`, `  echo "${label} failed. Fix the problems above and commit again." >&2`, "  exit 1", "fi"];
};

/** Shell code that lists staged files that were added, copied or modified, filtered by a glob list. */
export const stagedFiles = (globs: string[], varName = "files"): string[] => [
  `${varName}=$(git diff --cached --name-only --diff-filter=ACM${globs.length ? ` -- ${globs.map((g) => `'${g}'`).join(" ")}` : ""})`,
  `if [ -z "$${varName}" ]; then`,
  "  exit 0",
  "fi",
];

/** Secret patterns used by the hook (names only for output; extended regular expressions). */
export const HOOK_SECRET_PATTERNS: [string, string][] = [
  ["aws-access-key-id", "(AKIA|ASIA)[A-Z0-9]{16}"],
  ["github-token", "gh[pousr]_[A-Za-z0-9]{36,}"],
  ["gitlab-token", "glpat-[A-Za-z0-9_-]{20,}"],
  ["slack-token", "xox[abprs]-[A-Za-z0-9-]{10,}"],
  ["stripe-live-key", "(sk|rk)_live_[A-Za-z0-9]{16,}"],
  ["private-key", "-----BEGIN [A-Z ]*PRIVATE KEY-----"],
  ["google-api-key", "AIza[0-9A-Za-z_-]{35}"],
];

export const FORMATTERS: Record<string, { check: string; fix: string; globs: string[]; install: string }> = {
  prettier: {
    check: "npx --no-install prettier --check",
    fix: "npx --no-install prettier --write",
    globs: ["*.js", "*.jsx", "*.ts", "*.tsx", "*.json", "*.css", "*.md"],
    install: "npm install --save-dev prettier",
  },
  black: { check: "black --check", fix: "black", globs: ["*.py"], install: "pip install black" },
  gofmt: { check: "gofmt -l", fix: "gofmt -w", globs: ["*.go"], install: "bundled with Go" },
  rustfmt: { check: "rustfmt --check", fix: "rustfmt", globs: ["*.rs"], install: "rustup component add rustfmt" },
  shfmt: { check: "shfmt -d", fix: "shfmt -w", globs: ["*.sh"], install: "brew install shfmt" },
};
export const LINTERS: Record<string, { cmd: string; globs: string[]; install: string }> = {
  eslint: {
    cmd: "npx --no-install eslint --max-warnings 0",
    globs: ["*.js", "*.jsx", "*.ts", "*.tsx"],
    install: "npm install --save-dev eslint",
  },
  ruff: { cmd: "ruff check", globs: ["*.py"], install: "pip install ruff" },
  shellcheck: { cmd: "shellcheck", globs: ["*.sh"], install: "brew install shellcheck" },
  golangci: { cmd: "golangci-lint run", globs: ["*.go"], install: "see golangci-lint.run" },
  stylelint: { cmd: "npx --no-install stylelint", globs: ["*.css", "*.scss"], install: "npm install --save-dev stylelint" },
};

/** A short extended regular expression that is safe inside single quotes of a shell script. */
export const safeRegex = (v: string, name: string): string => {
  const s = clean(v.trim(), name);
  if (!s || s.length > 160 || /['"`\\]|\$\(/.test(s))
    invalid(`${name} must be a short regular expression without quotes, backticks or backslashes`);
  return s;
};
