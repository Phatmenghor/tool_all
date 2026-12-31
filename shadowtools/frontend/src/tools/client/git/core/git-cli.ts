/* Git command line model: shell quoting (bash, PowerShell, cmd), a quote-aware tokenizer, a command parser and the table of risky invocations.
 * Nothing here executes anything. */
import { fail } from "./errors";

export type Shell = "bash" | "powershell" | "cmd";
export const SHELLS: readonly Shell[] = ["bash", "powershell", "cmd"];

const SAFE = /^[A-Za-z0-9_@%+=:,./~-]+$/;

/** Quotes one argument for the target shell. Line breaks and control characters are refused (they would start a second command). */
export function quoteArg(a: string, shell: Shell): string {
  // Line breaks and tabs are inert inside quotes in bash and PowerShell (commit messages need them); cmd cannot carry them.
  if (shell === "cmd" ? /[\u0000-\u001f\u007f]/.test(a) : /[\u0000-\u0008\u000b-\u001f\u007f]/.test(a))
    fail("aUnsafe", { name: "argument" });
  if (a !== "" && SAFE.test(a) && !a.startsWith("~")) return a;
  if (shell === "cmd") return `"${a.replace(/"/g, '\\"')}"`;
  if (shell === "powershell") return `'${a.replace(/'/g, "''")}'`;
  return `'${a.replace(/'/g, "'\\''")}'`;
}

export const joinArgs = (args: readonly string[], shell: Shell): string => args.map((a) => quoteArg(a, shell)).join(" ");

/** `git -C path ... ` prefix pieces and the full command as one string. */
export const gitLine = (args: readonly string[], shell: Shell): string => `git ${joinArgs(args, shell)}`;

export const continuation = (shell: Shell): string => (shell === "bash" ? " \\" : shell === "powershell" ? " `" : " ^");

// ------------------------------------------------------------------------------------------------- tokenizer
export interface Tokens {
  tokens: string[];
  /** Shell operators or substitutions seen outside quotes (the command is not a single plain git invocation). */
  operators: string[];
  /** Set when a quote was left open. */
  unterminated: boolean;
}

const OPS = ["&&", "||", "|", ";", ">>", ">", "<", "&"];

/** Splits a command line the way the chosen shell would (quotes, escapes, line continuations). Operators are reported, not interpreted. */
export function tokenize(line: string, shell: Shell = "bash"): Tokens {
  const src = line.replace(/\r\n?/g, "\n").replace(shell === "bash" ? /\\\n/g : shell === "powershell" ? /`\n/g : /\^\n/g, " ");
  const tokens: string[] = [];
  const operators: string[] = [];
  let cur = "";
  let has = false;
  let i = 0;
  const flush = () => {
    if (has) tokens.push(cur);
    cur = "";
    has = false;
  };
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (ch === " " || ch === "\t" || ch === "\n") {
      flush();
      i += 1;
      continue;
    }
    if (ch === "'") {
      const end = src.indexOf("'", i + 1);
      if (shell === "powershell") {
        // '' inside a single quoted string is a literal quote.
        let j = i + 1;
        let s = "";
        let closed = false;
        while (j < n) {
          if (src[j] === "'") {
            if (src[j + 1] === "'") {
              s += "'";
              j += 2;
              continue;
            }
            closed = true;
            break;
          }
          s += src[j];
          j += 1;
        }
        if (!closed) return { tokens, operators, unterminated: true };
        cur += s;
        has = true;
        i = j + 1;
        continue;
      }
      if (shell === "cmd") {
        cur += ch;
        has = true;
        i += 1;
        continue;
      }
      if (end < 0) return { tokens, operators, unterminated: true };
      cur += src.slice(i + 1, end);
      has = true;
      i = end + 1;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      let s = "";
      let closed = false;
      while (j < n) {
        const c = src[j];
        if (c === "\\" && (src[j + 1] === '"' || (shell === "bash" && (src[j + 1] === "\\" || src[j + 1] === "$" || src[j + 1] === "`")))) {
          s += src[j + 1];
          j += 2;
          continue;
        }
        if (c === "`" && shell === "powershell" && j + 1 < n) {
          s += src[j + 1];
          j += 2;
          continue;
        }
        if (c === '"') {
          closed = true;
          break;
        }
        if (shell === "bash" && c === "$" && src[j + 1] === "(") operators.push("$(");
        s += c;
        j += 1;
      }
      if (!closed) return { tokens, operators, unterminated: true };
      cur += s;
      has = true;
      i = j + 1;
      continue;
    }
    if (shell === "bash" && ch === "\\" && i + 1 < n) {
      cur += src[i + 1];
      has = true;
      i += 2;
      continue;
    }
    if (shell === "powershell" && ch === "`" && i + 1 < n) {
      cur += src[i + 1];
      has = true;
      i += 2;
      continue;
    }
    if (ch === "$" && src[i + 1] === "(") {
      operators.push("$(");
      cur += ch;
      has = true;
      i += 1;
      continue;
    }
    if (ch === "`" && shell === "bash") {
      operators.push("`");
      cur += ch;
      has = true;
      i += 1;
      continue;
    }
    const op = OPS.find((x) => src.startsWith(x, i));
    if (op) {
      flush();
      operators.push(op);
      tokens.push(op);
      i += op.length;
      continue;
    }
    cur += ch;
    has = true;
    i += 1;
  }
  flush();
  return { tokens, operators, unterminated: false };
}

// ------------------------------------------------------------------------------------------------- parser
export interface Flag {
  raw: string;
  /** Long name when known (`-m` becomes `--message`). */
  name: string;
  value?: string;
  known: boolean;
}

export interface Parsed {
  ok: boolean;
  error?: string;
  env: string[];
  /** Options placed before the subcommand: -C path, -c key=value, --no-pager, --git-dir=... */
  globals: string[];
  sub: string;
  /** Words directly after the subcommand that select a mode (stash push, remote add, ...). */
  mode: string;
  flags: Flag[];
  args: string[];
  /** Arguments after `--`. */
  paths: string[];
  operators: string[];
  /** The first command only when operators separate several. */
  tokens: string[];
}

/** Subcommands that take a mode word first. */
export const MODE_SUBS: Record<string, readonly string[]> = {
  stash: ["push", "save", "pop", "apply", "list", "show", "drop", "clear", "branch", "create", "store"],
  remote: ["add", "remove", "rm", "rename", "set-url", "get-url", "show", "prune", "update", "set-head", "set-branches"],
  tag: [],
  worktree: ["add", "list", "remove", "prune", "move", "lock", "unlock", "repair"],
  submodule: ["add", "status", "init", "deinit", "update", "set-branch", "set-url", "summary", "foreach", "sync", "absorbgitdirs"],
  bisect: ["start", "good", "bad", "new", "old", "skip", "reset", "run", "log", "replay", "visualize", "terms"],
  reflog: ["show", "expire", "delete", "exists"],
  maintenance: ["run", "start", "stop", "register", "unregister"],
  config: [],
  sparse: [],
  bundle: ["create", "verify", "list-heads", "unbundle"],
  notes: ["add", "append", "copy", "edit", "list", "prune", "remove", "show"],
};

/** Flags that consume the next token as their value when written without `=`. */
export const VALUE_FLAGS = new Set([
  "--message",
  "--author",
  "--date",
  "--branch",
  "--depth",
  "--filter",
  "--origin",
  "--template",
  "--separate-git-dir",
  "--initial-branch",
  "--object-format",
  "--jobs",
  "--since",
  "--until",
  "--committer",
  "--grep",
  "--max-count",
  "--skip",
  "--pretty",
  "--format",
  "--unified",
  "--diff-filter",
  "--sort",
  "--contains",
  "--merged",
  "--no-merged",
  "--set-upstream-to",
  "--onto",
  "--strategy",
  "--strategy-option",
  "--mainline",
  "--source",
  "--exec",
  "--push-option",
  "--output",
  "--prefix",
  "--fixup",
  "--squash",
  "--abbrev",
  "--match",
  "--expire",
  "--task",
  "--schedule",
  "--name",
  "--reference",
  "--upload-pack",
  "--receive-pack",
  "--exclude",
  "--file",
  "--type",
  "--points-at",
  "--cleanup",
  "--reuse-message",
  "--reedit-message",
  "--root-ref",
  "--create",
  "--force-create",
  "--line-range",
  "--pickaxe",
  "--pickaxe-regex",
  "--output-directory",
  "--local-user",
  "--master",
  "--include",
  "--regexp",
  "-b",
  "-B",
  "-L",
  "-e",
  "--cover-from-description",
]);

/** Short flag -> long name (and whether it takes a value) per subcommand; `*` applies everywhere. */
export const SHORT: Record<string, Record<string, string>> = {
  "*": { "-q": "--quiet", "-v": "--verbose", "-f": "--force", "-n": "--dry-run", "-h": "--help", "-C": "-C" },
  init: { "-b": "--initial-branch", "-q": "--quiet", "-n": "--dry-run" },
  clone: { "-b": "--branch", "-o": "--origin", "-j": "--jobs", "-n": "--no-checkout", "-s": "--shared", "-l": "--local" },
  add: { "-A": "--all", "-u": "--update", "-p": "--patch", "-N": "--intent-to-add", "-i": "--interactive", "-n": "--dry-run" },
  commit: {
    "-m": "--message",
    "-a": "--all",
    "-s": "--signoff",
    "-S": "--gpg-sign",
    "-n": "--no-verify",
    "-e": "--edit",
    "-F": "--file",
    "-C": "--reuse-message",
    "-c": "--reedit-message",
  },
  push: { "-u": "--set-upstream", "-d": "--delete", "-n": "--dry-run", "-f": "--force", "-o": "--push-option" },
  pull: { "-r": "--rebase", "-a": "--append", "-n": "--no-stat", "-p": "--prune", "-t": "--tags" },
  fetch: { "-a": "--append", "-p": "--prune", "-P": "--prune-tags", "-t": "--tags", "-j": "--jobs", "-n": "--no-tags" },
  status: { "-s": "--short", "-b": "--branch", "-v": "--verbose" },
  log: {
    "-n": "--max-count",
    "-p": "--patch",
    "-S": "--pickaxe",
    "-G": "--pickaxe-regex",
    "-i": "--regexp-ignore-case",
    "-E": "--extended-regexp",
    "-F": "--fixed-strings",
  },
  diff: {
    "-w": "--ignore-all-space",
    "-b": "--ignore-space-change",
    "-U": "--unified",
    "-M": "--find-renames",
    "-p": "--patch",
    "-R": "--reverse",
    "-z": "--null",
    "-S": "--pickaxe",
  },
  show: { "-s": "--no-patch", "-p": "--patch", "-q": "--quiet" },
  branch: {
    "-d": "--delete",
    "-D": "--delete-force",
    "-m": "--move",
    "-M": "--move-force",
    "-c": "--copy",
    "-C": "--copy-force",
    "-a": "--all",
    "-r": "--remotes",
    "-l": "--list",
    "-u": "--set-upstream-to",
    "-t": "--track",
  },
  checkout: {
    "-b": "--create",
    "-B": "--force-create",
    "-t": "--track",
    "-p": "--patch",
    "-m": "--merge",
    "-d": "--detach",
    "-f": "--force",
  },
  switch: { "-c": "--create", "-C": "--force-create", "-d": "--detach", "-t": "--track", "-m": "--merge", "-f": "--force" },
  restore: { "-s": "--source", "-S": "--staged", "-W": "--worktree", "-p": "--patch" },
  reset: { "-p": "--patch" },
  revert: { "-m": "--mainline", "-n": "--no-commit", "-e": "--edit", "-s": "--signoff" },
  merge: { "-m": "--message", "-s": "--strategy", "-X": "--strategy-option", "-S": "--gpg-sign", "-e": "--edit" },
  rebase: {
    "-i": "--interactive",
    "-r": "--rebase-merges",
    "-s": "--strategy",
    "-X": "--strategy-option",
    "-x": "--exec",
    "-S": "--gpg-sign",
  },
  "cherry-pick": { "-x": "-x", "-n": "--no-commit", "-e": "--edit", "-m": "--mainline", "-s": "--signoff" },
  stash: { "-u": "--include-untracked", "-a": "--all", "-k": "--keep-index", "-m": "--message", "-p": "--patch", "-S": "--staged" },
  tag: {
    "-a": "--annotate",
    "-s": "--sign",
    "-d": "--delete",
    "-v": "--verify",
    "-l": "--list",
    "-m": "--message",
    "-f": "--force",
    "-n": "-n",
    "-u": "--local-user",
  },
  remote: { "-f": "--fetch", "-t": "--track", "-m": "--master" },
  config: { "-l": "--list", "-e": "--edit", "-f": "--file" },
  clean: { "-d": "-d", "-x": "-x", "-X": "-X", "-f": "--force", "-n": "--dry-run", "-i": "--interactive", "-e": "--exclude" },
  blame: { "-L": "--line-range", "-w": "-w", "-C": "-C", "-e": "--show-email", "-s": "-s", "-p": "--porcelain", "-l": "-l" },
  bisect: {},
  reflog: {},
  worktree: { "-b": "-b", "-B": "-B", "-f": "--force", "-d": "--detach" },
  submodule: { "-b": "--branch", "-f": "--force", "-N": "--no-fetch" },
  archive: { "-o": "--output", "-l": "--list" },
  "format-patch": {
    "-o": "--output-directory",
    "-n": "--numbered",
    "-N": "--no-numbered",
    "-s": "--signoff",
    "-k": "--keep-subject",
    "-1": "-1",
  },
  apply: { "-R": "--reverse", "-p": "-p", "-C": "-C" },
  grep: {
    "-n": "--line-number",
    "-i": "--ignore-case",
    "-w": "--word-regexp",
    "-E": "--extended-regexp",
    "-F": "--fixed-strings",
    "-c": "--count",
    "-l": "--files-with-matches",
    "-e": "-e",
    "-I": "-I",
  },
  shortlog: { "-s": "--summary", "-n": "--numbered", "-e": "--email", "-c": "--committer" },
  describe: {},
  "rev-parse": {},
};

export function parseCommand(line: string, shell: Shell = "bash"): Parsed {
  const blank: Parsed = { ok: false, env: [], globals: [], sub: "", mode: "", flags: [], args: [], paths: [], operators: [], tokens: [] };
  const t = tokenize(line, shell);
  if (t.unterminated) return { ...blank, error: "unterminated quote", operators: t.operators };
  let toks = t.tokens;
  // Only the first simple command is analysed when operators join several.
  const cut = toks.findIndex((x) => OPS.includes(x));
  if (cut >= 0) toks = toks.slice(0, cut);
  const env: string[] = [];
  while (toks.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(toks[0])) env.push(toks.shift()!);
  if (shell === "powershell" && toks[0]?.startsWith("$env:")) toks.shift();
  if (toks[0] === "sudo") toks.shift();
  if (!toks.length) return { ...blank, env, operators: t.operators, error: "empty command" };
  if (!/^(git|git\.exe)$/i.test(toks[0].replace(/^.*[\\/]/, "")))
    return { ...blank, env, operators: t.operators, tokens: toks, error: "the command does not start with git" };
  toks = toks.slice(1);
  const globals: string[] = [];
  while (toks.length && toks[0].startsWith("-")) {
    const g = toks.shift()!;
    globals.push(g);
    if ((g === "-C" || g === "-c" || g === "--git-dir" || g === "--work-tree" || g === "--namespace" || g === "--exec-path") && toks.length)
      globals.push(toks.shift()!);
  }
  const sub = toks.shift() ?? "";
  if (!sub) return { ...blank, env, globals, operators: t.operators, error: "no subcommand" };
  let mode = "";
  const modes = MODE_SUBS[sub];
  if (modes && toks.length && modes.includes(toks[0])) mode = toks.shift()!;
  const flags: Flag[] = [];
  const args: string[] = [];
  const paths: string[] = [];
  const table = { ...SHORT["*"], ...(SHORT[sub] ?? {}) };
  let dd = false;
  for (let i = 0; i < toks.length; i += 1) {
    const tk = toks[i];
    if (dd) {
      paths.push(tk);
      continue;
    }
    if (tk === "--") {
      dd = true;
      continue;
    }
    if (tk.startsWith("--")) {
      const eq = tk.indexOf("=");
      const name = eq < 0 ? tk : tk.slice(0, eq);
      const f: Flag = { raw: tk, name, known: true };
      if (eq >= 0) f.value = tk.slice(eq + 1);
      else if (VALUE_FLAGS.has(name) && i + 1 < toks.length && !toks[i + 1].startsWith("-")) {
        f.value = toks[i + 1];
        i += 1;
      }
      flags.push(f);
      continue;
    }
    if (tk.startsWith("-") && tk.length > 1) {
      // Short flags: a known mapping, a value flag (-m "x"), or a cluster such as -fd / -am.
      const body = tk.slice(1);
      if (/^\d+$/.test(body)) {
        flags.push({ raw: tk, name: "--max-count", value: body, known: true });
        continue;
      }
      let k = 0;
      while (k < body.length) {
        const ch = `-${body[k]}`;
        const long = table[ch] ?? ch;
        const takes = VALUE_FLAGS.has(long);
        const f: Flag = { raw: ch, name: long, known: ch in table || long.startsWith("--") };
        if (takes) {
          const rest = body.slice(k + 1);
          if (rest) f.value = rest;
          else if (i + 1 < toks.length) {
            f.value = toks[i + 1];
            i += 1;
          }
          flags.push(f);
          break;
        }
        flags.push(f);
        k += 1;
      }
      continue;
    }
    args.push(tk);
  }
  return { ok: true, env, globals, sub, mode, flags, args, paths, operators: t.operators, tokens: [] };
}

// ------------------------------------------------------------------------------------------------- risk assessment
export type Severity = "danger" | "warn" | "info";
export interface Finding {
  severity: Severity;
  id: string;
  text: string;
}

const has = (p: Parsed, ...names: string[]): Flag | undefined => p.flags.find((f) => names.includes(f.name) || names.includes(f.raw));

/** Lists the risky parts of a parsed command (history rewriting, data loss, disabled verification, code execution). */
export function assess(p: Parsed): Finding[] {
  const out: Finding[] = [];
  const add = (severity: Severity, id: string, text: string) => out.push({ severity, id, text });
  if (!p.ok) return out;
  const dry = has(p, "--dry-run");
  const force = has(p, "--force", "-f");
  const lease = p.flags.find((f) => f.name.startsWith("--force-with-lease"));
  const refspecs = p.args.slice(1);
  for (let i = 0; i < p.globals.length; i += 1) {
    const g = p.globals[i];
    const v = p.globals[i + 1] ?? "";
    if (g === "-c" && /^http(\..*)?\.sslverify=(false|0|no|off)$/i.test(v))
      add(
        "danger",
        "ssl-off",
        "http.sslVerify=false disables certificate verification: anyone on the network path can read or change the traffic. Fix the CA configuration instead (http.sslCAInfo).",
      );
    if (
      g === "-c" &&
      /^(core\.sshcommand|core\.fsmonitor|core\.pager|core\.editor|core\.hookspath|alias\.|credential\.helper)/i.test(v) &&
      /!|;|\||`|\$\(/.test(v)
    )
      add("warn", "exec-config", `The configuration value "${v.split("=")[0]}" runs a program; only use values you wrote yourself.`);
  }
  if (p.env.some((e) => /^GIT_SSL_NO_VERIFY=(1|true|yes|on)$/i.test(e)))
    add("danger", "ssl-off", "GIT_SSL_NO_VERIFY disables certificate verification. Fix the CA configuration instead (http.sslCAInfo).");
  const allArgs = [...p.args, ...p.paths];
  if (allArgs.some((a) => /^[a-z][a-z0-9+.-]*:\/\/[^/@\s]*:[^/@\s]+@/i.test(a)))
    add(
      "danger",
      "url-secret",
      "A URL contains a password or token. It lands in shell history and .git/config. Use SSH or a credential helper.",
    );
  else if (allArgs.some((a) => /^https?:\/\/(ghp_|gho_|github_pat_|glpat-|xox[abp]-)[^@/\s]*@/i.test(a)))
    add(
      "danger",
      "url-secret",
      "A URL contains an access token as the user name. It lands in shell history and .git/config. Use SSH or a credential helper.",
    );
  switch (p.sub) {
    case "reset":
      if (has(p, "--hard"))
        add(
          "danger",
          "reset-hard",
          "reset --hard discards uncommitted changes in tracked files and moves the branch. Untracked files stay; lost work may still be in git reflog for the committed part only.",
        );
      else if (has(p, "--keep", "--merge")) add("warn", "reset-keep", "reset moves the branch pointer; check git status first.");
      break;
    case "push": {
      if (force && !lease)
        add(
          "danger",
          "push-force",
          "push --force overwrites the remote branch even when it has commits you do not have. Use --force-with-lease (with --force-if-includes) so a surprise commit stops the push.",
        );
      if (lease)
        add(
          "warn",
          "push-lease",
          "--force-with-lease rewrites remote history; it is safer than --force but still removes remote commits that are not in your branch. Never on a protected or shared branch.",
        );
      if (has(p, "--delete") || refspecs.some((r) => r.startsWith(":")))
        add(
          "danger",
          "push-delete",
          "This deletes a branch or tag on the remote. Others lose it; recovery needs someone who still has the commit.",
        );
      if (has(p, "--mirror"))
        add(
          "danger",
          "push-mirror",
          "push --mirror makes the remote an exact copy of this repository and deletes remote refs that do not exist locally.",
        );
      if (has(p, "--prune")) add("danger", "push-prune", "push --prune removes remote refs that have no local counterpart.");
      if (has(p, "--no-verify"))
        add("warn", "no-verify", "--no-verify skips the pre-push hook (tests, secret scans). Fix the hook failure instead.");
      if (refspecs.some((r) => r.startsWith("+")))
        add("danger", "push-plus", 'A refspec starting with "+" forces the update of that ref. Use --force-with-lease instead.');
      break;
    }
    case "branch":
      if (has(p, "--delete-force", "-D") || (has(p, "--delete", "-d") && force))
        add(
          "danger",
          "branch-D",
          "branch -D deletes a branch even when its commits are not merged anywhere else. Recover only through git reflog.",
        );
      else if (has(p, "--delete", "-d"))
        add("warn", "branch-d", "branch -d deletes the branch only when it is fully merged; it still removes the name.");
      if (has(p, "--move-force", "-M", "--copy-force", "-C"))
        add("warn", "branch-force", "Forcing a rename or copy overwrites an existing branch of that name.");
      break;
    case "clean":
      if ((force || p.flags.some((f) => /^-[a-z]*f/.test(f.raw))) && !dry && !p.flags.some((f) => f.raw === "-n"))
        add(
          "danger",
          "clean",
          "clean deletes untracked files for good (they are not in Git and not in the reflog). Run clean -n first to list them. -d adds directories, -x adds ignored files such as .env.",
        );
      break;
    case "checkout":
      if (force || has(p, "--discard-changes"))
        add("danger", "checkout-force", "checkout --force throws away local changes in tracked files.");
      if (p.paths.length || p.args.includes("."))
        add("warn", "checkout-paths", "checkout of paths overwrites the files in your working tree with the committed or staged version.");
      break;
    case "switch":
      if (has(p, "--discard-changes", "--force") || force)
        add("danger", "switch-force", "switch --discard-changes throws away local changes.");
      break;
    case "restore":
      if (!has(p, "--staged") || has(p, "--worktree"))
        add(
          "danger",
          "restore",
          "restore overwrites the files in the working tree: uncommitted edits to them are lost. Use --staged to only unstage.",
        );
      break;
    case "rebase":
      add("warn", "rebase", "rebase rewrites commits: never rebase commits that others already pulled. Create a backup branch first.");
      if (has(p, "--exec", "-x")) add("warn", "exec", "--exec runs the given shell command after every commit.");
      break;
    case "filter-branch":
    case "filter-repo":
      add(
        "danger",
        "rewrite",
        `${p.sub} rewrites the whole history: every commit hash changes and every clone must be re-cloned. Work on a fresh mirror clone and keep a bundle backup.`,
      );
      break;
    case "reflog":
      if (p.mode === "expire" || p.mode === "delete")
        add("danger", "reflog", "reflog expire/delete removes the safety net that lets you recover lost commits.");
      break;
    case "gc":
    case "prune": {
      const pr = p.flags.find((f) => f.name === "--prune" || f.name === "--expire");
      if (pr?.value === "now" || p.sub === "prune")
        add("danger", "prune-now", "Pruning unreachable objects immediately makes lost commits unrecoverable.");
      break;
    }
    case "stash":
      if (p.mode === "drop" || p.mode === "clear")
        add(
          "danger",
          `stash-${p.mode}`,
          `stash ${p.mode} removes saved work; a dropped entry is only recoverable through git fsck --unreachable until gc runs.`,
        );
      break;
    case "tag":
      if (has(p, "--delete", "-d"))
        add(
          "warn",
          "tag-delete",
          "Deleting a tag locally does not delete it on the remote; deleting it there is visible to everyone and can break releases.",
        );
      if (force)
        add(
          "warn",
          "tag-force",
          "Moving an existing tag changes what a release points at; others keep the old one until they re-fetch with --force.",
        );
      break;
    case "worktree":
      if (p.mode === "remove" && force)
        add("danger", "worktree-force", "worktree remove --force deletes the directory even with uncommitted changes.");
      break;
    case "submodule":
      if (p.mode === "deinit" && force)
        add("danger", "deinit-force", "submodule deinit --force discards local changes inside the submodule.");
      break;
    case "remote":
      if (p.mode === "remove" || p.mode === "rm")
        add("warn", "remote-remove", "remote remove also deletes every remote-tracking branch of that remote.");
      if (p.mode === "prune" && !dry)
        add(
          "warn",
          "remote-prune",
          "remote prune deletes remote-tracking branches that no longer exist on the remote (use --dry-run first).",
        );
      break;
    case "commit":
      if (has(p, "--amend"))
        add(
          "warn",
          "amend",
          "--amend replaces the last commit: if it was pushed, the next push needs --force-with-lease and affects everyone who pulled it.",
        );
      if (has(p, "--no-verify"))
        add("warn", "no-verify", "--no-verify skips the pre-commit and commit-msg hooks. Fix the hook failure instead.");
      break;
    case "clone":
      if (has(p, "--upload-pack", "-u"))
        add("warn", "exec", "--upload-pack runs a program on the remote side; only use a value you wrote yourself.");
      break;
    case "config":
      if (
        p.args.some((a) => /^(core\.sshcommand|core\.fsmonitor|core\.pager|core\.editor|core\.hookspath|alias\.[^.]+)$/i.test(a)) &&
        p.args.some((a) => a.startsWith("!") || /ssh|sh |bash/.test(a))
      )
        add("warn", "exec-config", "This setting makes Git run a program; check the value.");
      if (p.args.some((a) => /^http(\..*)?\.sslverify$/i.test(a)) && p.args.some((a) => /^(false|0|no|off)$/i.test(a)))
        add(
          "danger",
          "ssl-off",
          "http.sslVerify=false disables certificate verification. Use http.sslCAInfo with your company CA instead.",
        );
      break;
    case "update-ref":
      if (has(p, "-d", "--delete")) add("danger", "update-ref", "update-ref -d deletes a ref directly.");
      break;
    default:
  }
  return out;
}
