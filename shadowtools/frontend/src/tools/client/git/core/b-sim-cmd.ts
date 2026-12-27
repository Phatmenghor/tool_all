/* Simulator command interpreter: runs a small script (git commands plus write/append/delete helpers) against in-memory repositories.
 * Never executes anything outside the simulator; unknown commands are reported, not run. */
import { GitError, Repo, short, subject, SIM_LIMITS, type FileChange } from "./b-sim";
import { merge, mergeAbort, pickAbort, pickContinue, pickMany, pickSkip, stashApply } from "./b-sim-merge";
import { rebase, rebaseAbort, rebaseContinue, rebaseSkip, renderTodo } from "./b-sim-rebase";
import { addRemote, aheadBehind, clone, fetch, pull, push } from "./b-sim-remote";
import { logLines, statusLong, statusShort, plural } from "./b-sim-render";

/** Shell-like word splitting for simulator lines (single and double quotes, backslash inside double quotes). */
export function words(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let has = false;
  let q: string | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (q) {
      if (ch === q) q = null;
      else if (q === '"' && ch === "\\" && i + 1 < line.length && /["\\$`]/.test(line[i + 1])) {
        cur += line[i + 1];
        i += 1;
      } else cur += ch;
    } else if (ch === "'" || ch === '"') {
      q = ch;
      has = true;
    } else if (/\s/.test(ch)) {
      if (has || cur) out.push(cur);
      cur = "";
      has = false;
    } else {
      cur += ch;
      has = true;
    }
  }
  if (q) throw new GitError("fatal: unterminated quote in command");
  if (has || cur) out.push(cur);
  return out;
}

const unescape = (s: string): string => s.replace(/\\n/g, "\n").replace(/\\t/g, "\t");

export interface RunResult {
  line: string;
  output: string[];
  ok: boolean;
}

function diffStat(repo: Repo, changes: readonly FileChange[]): string[] {
  let ins = 0;
  let del = 0;
  for (const c of changes) {
    const a = c.oldId ? repo.blob(c.oldId).split("\n").length - (repo.blob(c.oldId).endsWith("\n") ? 1 : 0) : 0;
    const b = c.newId ? repo.blob(c.newId).split("\n").length - (repo.blob(c.newId).endsWith("\n") ? 1 : 0) : 0;
    const patch = repo.patchText([c], 0).split("\n");
    ins += patch.filter((l) => l.startsWith("+") && !l.startsWith("+++")).length;
    del += patch.filter((l) => l.startsWith("-") && !l.startsWith("---")).length;
    void a;
    void b;
  }
  const parts = [`${plural(changes.length, "file")} changed`];
  if (ins) parts.push(`${plural(ins, "insertion")}(+)`);
  if (del) parts.push(`${plural(del, "deletion")}(-)`);
  return [` ${parts.join(", ")}`];
}

export class Sim {
  repos = new Map<string, Repo>();
  active = "local";
  steps = 0;
  /** Todo text given by the `todo` helper for the next `git rebase -i`. */
  pendingTodo: string | null = null;

  constructor(names: readonly string[] = ["local"]) {
    for (const n of names) this.repos.set(n, new Repo());
    this.active = names[0] ?? "local";
  }

  get repo(): Repo {
    return this.repos.get(this.active)!;
  }

  /** Runs every non-empty, non-comment line; `@name` at the start of a line switches the active repository. */
  runScript(script: string, maxLines = 500): RunResult[] {
    const results: RunResult[] = [];
    const lines = script.split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      if (results.length >= maxLines) {
        results.push({ line: "", output: [`error: the simulator runs at most ${maxLines} commands per run`], ok: false });
        break;
      }
      results.push(this.run(line));
    }
    return results;
  }

  run(rawLine: string): RunResult {
    let line = rawLine.trim();
    this.steps += 1;
    try {
      const at = /^@(\S+)\s*(.*)$/.exec(line);
      if (at) {
        if (!this.repos.has(at[1]))
          throw new GitError(`error: no simulated repository named '${at[1]}' (known: ${[...this.repos.keys()].join(", ")})`);
        this.active = at[1];
        line = at[2];
        if (!line) return { line: rawLine, output: [`(switched to ${at[1]})`], ok: true };
      }
      return { line: rawLine, output: this.exec(line), ok: true };
    } catch (e) {
      if (e instanceof GitError) return { line: rawLine, output: e.message.split("\n"), ok: false };
      throw e;
    }
  }

  /** Turns `pick <subject>` lines into `pick <id> <subject>` by matching the subject (or an id prefix) inside the rebased range. */
  private resolveTodo(r: Repo, range: readonly string[]): string {
    const lines = (this.pendingTodo ?? "")
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    return lines
      .map((l) => {
        const m = /^(\S+)\s+(.*)$/.exec(l);
        if (!m || /^(exec|x|break|b)\b|^#/.test(l)) return l;
        const [text, msg] = m[2].split(/\s*=>\s*/);
        const hit = range.find((id) => id.startsWith(text.split(/\s+/)[0]) || subject(r.commitObj(id).message) === text.trim());
        if (!hit)
          throw new GitError(`error: the todo line '${l}' does not match a commit of the rebased range (use the commit subject or its id)`);
        return `${m[1]} ${short(hit)} ${subject(r.commitObj(hit).message)}${msg ? ` => ${msg}` : ""}`;
      })
      .join("\n");
  }

  private exec(line: string): string[] {
    const w = words(line.replace(/^\s*git\s+/, "git "));
    if (w[0] === "git") w.shift();
    const [cmd, ...a0] = w;
    const a = cmd === "commit" ? a0.flatMap((x) => (/^-[a-zA-Z]{2,}$/.test(x) ? [...x.slice(1)].map((ch) => `-${ch}`) : [x])) : a0;
    const r = this.repo;
    if (!cmd) return [];
    const flags = new Set(a.filter((x) => x.startsWith("-")));
    const args = a.filter((x) => !x.startsWith("-"));
    const has = (...f: string[]) => f.some((x) => flags.has(x));
    const valueOf = (flag: string): string | undefined => {
      const i = a.indexOf(flag);
      return i >= 0 ? a[i + 1] : undefined;
    };
    switch (cmd) {
      case "write":
      case "append": {
        if (a.length < 1) throw new GitError(`usage: ${cmd} <path> [content]`);
        const content = unescape(a.slice(1).join(" "));
        const old = cmd === "append" ? (r.work.get(a[0].replace(/^\.\//, "")) ?? "") : "";
        r.writeFile(a[0], cmd === "append" ? `${old}${content}\n` : `${content}\n`);
        return [];
      }
      case "todo":
        this.pendingTodo = unescape(a.join(" "));
        return [];
      case "delete":
        r.removeFile(a[0] ?? "");
        return [];
      case "init": {
        if (r.refs.size > 0 || r.index.size > 0) return ["Reinitialized existing Git repository"];
        if (has("--bare")) r.bare = true;
        const b = valueOf("-b") ?? valueOf("--initial-branch");
        if (b) r.head = { ref: `refs/heads/${b}` };
        return [`Initialized empty Git repository (${r.currentBranch() ?? "main"})`];
      }
      case "config": {
        if (a[0] === "user.name" && a[1]) r.user.name = a[1];
        else if (a[0] === "user.email" && a[1]) r.user.email = a[1];
        else if (a[0] === "merge.conflictstyle" && a[1])
          r.conflictStyle = a[1] === "diff3" ? "diff3" : a[1] === "zdiff3" ? "zdiff3" : "merge";
        else throw new GitError(`error: the simulator only supports config user.name, user.email and merge.conflictStyle`);
        return [];
      }
      case "add": {
        if (has("-A", "--all", "-u")) r.add(["."]);
        else if (args.length === 0) throw new GitError("Nothing specified, nothing added.");
        else r.add(args);
        return [];
      }
      case "rm": {
        for (const p of args) r.rm(p);
        return args.map((p) => `rm '${p}'`);
      }
      case "commit": {
        const msg = valueOf("-m") ?? valueOf("--message");
        const amend = has("--amend");
        const before = r.status();
        const headId = r.headId();
        let message = msg;
        if (message === undefined && amend && headId) message = r.commitObj(headId).message;
        if (message === undefined) throw new GitError("Aborting commit due to empty commit message.");
        const stagedBefore = has("-a", "--all") ? r.status().unstaged : [];
        const id = r.commit(message, { all: has("-a", "--all"), amend, allowEmpty: has("--allow-empty") });
        const c = r.commitObj(id);
        const changes = r.changes(r.treeOf(c.parents[0] ?? null), r.treeOf(id));
        void before;
        void stagedBefore;
        const out = [
          `[${r.currentBranch() ?? "detached HEAD"}${c.parents.length === 0 ? " (root-commit)" : ""} ${short(id)}] ${subject(c.message)}`,
        ];
        if (changes.length > 0) out.push(...diffStat(r, changes));
        for (const ch of changes) if (ch.status === "A") out.push(` create mode 100644 ${ch.path}`);
        for (const ch of changes) if (ch.status === "D") out.push(` delete mode 100644 ${ch.path}`);
        return out;
      }
      case "status":
        return has("-s", "--short", "--porcelain") ? statusShort(r) : statusLong(r);
      case "log": {
        const n = valueOf("-n") ?? a.find((x) => /^-\d+$/.test(x))?.slice(1);
        const revArgs = args.filter((x) => x !== n);
        return logLines(r, {
          oneline: has("--oneline"),
          graph: has("--graph"),
          all: has("--all"),
          max: n ? Number(n) : undefined,
          revs: revArgs,
          firstParent: has("--first-parent"),
        });
      }
      case "branch": {
        if (has("-d", "-D", "--delete")) {
          const del = args[0];
          const id = r.refs.get(`refs/heads/${del}`);
          r.deleteBranch(del, has("-D"));
          return [`Deleted branch ${del} (was ${short(id ?? "")}).`];
        }
        if (has("-m", "-M")) {
          if (args.length === 1) r.renameBranch(r.currentBranch() ?? "", args[0]);
          else r.renameBranch(args[0], args[1]);
          return [];
        }
        if (has("-u", "--set-upstream-to") || valueOf("--set-upstream-to")) {
          const up = valueOf("--set-upstream-to") ?? args[0];
          r.upstream.set(args[1] ?? r.currentBranch() ?? "", up);
          return [`branch '${args[1] ?? r.currentBranch()}' set up to track '${up}'.`];
        }
        if (args.length === 0) {
          const cur = r.currentBranch();
          return r.branches().map((b) => `${b === cur ? "*" : " "} ${b}`);
        }
        r.createBranch(args[0], args[1]);
        return [];
      }
      case "switch":
      case "checkout": {
        if (cmd === "checkout" && args.length >= 1 && has("--") && !has("-b"))
          throw new GitError("error: file checkout is not supported; use restore");
        const create = has("-c", "-b", "-C", "-B", "--create");
        const target = create ? (valueOf("-c") ?? valueOf("-b") ?? valueOf("--create") ?? args[0]) : args[0];
        const start = create ? args.filter((x) => x !== target)[0] : undefined;
        if (!target) throw new GitError(`error: missing branch or commit argument`);
        const from = r.currentBranch();
        r.checkout(target, { create, detach: has("--detach") || has("-d"), force: has("-f", "--force"), startPoint: start });
        const nowB = r.currentBranch();
        if (create) return [`Switched to a new branch '${target}'`];
        if (!nowB) return [`HEAD is now at ${short(r.headId() ?? "")} ${subject(r.commitObj(r.headId()!).message)}`];
        return [from === nowB ? `Already on '${nowB}'` : `Switched to branch '${nowB}'`];
      }
      case "tag": {
        if (has("-d")) {
          r.deleteTag(args[0]);
          return [`Deleted tag '${args[0]}'`];
        }
        if (args.length === 0) return r.tags();
        const msg = valueOf("-m");
        r.tag(
          args[0],
          args.find((x, i) => i > 0 && x !== msg),
          has("-a") || msg !== undefined ? (msg ?? args[0]) : undefined,
        );
        return [];
      }
      case "merge": {
        if (has("--abort")) {
          mergeAbort(r);
          return [];
        }
        if (has("--continue")) {
          const id = r.commit(r.seq?.message ?? "Merge", {});
          return [`[${r.currentBranch() ?? "HEAD"} ${short(id)}] ${subject(r.commitObj(id).message)}`];
        }
        const mode = has("--no-ff") ? "no-ff" : has("--ff-only") ? "ff-only" : "ff";
        const out = merge(r, args[0], { ff: mode, squash: has("--squash"), message: valueOf("-m"), noCommit: has("--no-commit") });
        return out.messages;
      }
      case "rebase": {
        if (has("--abort")) {
          rebaseAbort(r);
          return [];
        }
        if (has("--continue")) return rebaseContinue(r).messages;
        if (has("--skip")) return rebaseSkip(r).messages;
        const onto = valueOf("--onto");
        const up = args.find((x) => x !== onto);
        if (!up) throw new GitError("fatal: rebase needs an upstream; interactive rebase is available in the Interactive Rebase Simulator");
        if (has("-i", "--interactive")) {
          const head = r.headId();
          const range = head ? r.listCommits([head], [r.peel(r.resolve(up))], { noMerges: true }).reverse() : [];
          const todo = this.pendingTodo === null ? renderTodo(r, range) : this.resolveTodo(r, range);
          this.pendingTodo = null;
          const messages: Record<string, string> = {};
          for (const l of todo.split("\n")) {
            const m = /^reword\s+(\S+)\s.*=>\s*(.+)$/.exec(l);
            if (m) messages[m[1]] = m[2].trim();
          }
          return rebase(r, up, { onto, todo: todo.replace(/\s*=>.*$/gm, ""), messages }).messages;
        }
        const o = rebase(r, up, { onto, autosquash: has("--autosquash") });
        return o.messages;
      }
      case "cherry-pick":
      case "revert": {
        if (has("--abort")) {
          pickAbort(r);
          return [];
        }
        if (has("--continue")) return pickContinue(r).messages;
        if (has("--skip")) return pickSkip(r).messages;
        const mainline = valueOf("-m") ?? valueOf("--mainline");
        const revs: string[] = [];
        for (const x of args) {
          if (x === mainline) continue;
          const dots = /^(.+?)\.\.(.+)$/.exec(x);
          if (dots && cmd === "cherry-pick") revs.push(...r.listCommits([r.resolve(dots[2])], [r.resolve(dots[1])]).reverse());
          else if (dots) revs.push(...r.listCommits([r.resolve(dots[2])], [r.resolve(dots[1])]));
          else revs.push(x);
        }
        const o = pickMany(r, cmd, revs, {
          mainline: mainline ? Number(mainline) : undefined,
          record: has("-x"),
          noCommit: has("-n", "--no-commit"),
        });
        return o.messages;
      }
      case "reset": {
        const mode = has("--hard") ? "hard" : has("--soft") ? "soft" : has("--keep") ? "keep" : has("--merge") ? "merge" : "mixed";
        if (args.length > 0 && !r.tryResolve(args[0])) {
          r.unstage(args);
          return [];
        }
        const id = r.reset(args[0] ?? "HEAD", mode);
        return mode === "hard" ? [`HEAD is now at ${short(id)} ${subject(r.commitObj(id).message)}`] : [];
      }
      case "restore": {
        const src = valueOf("--source") ?? valueOf("-s");
        const paths = args.filter((x) => x !== src);
        if (has("--staged", "-S")) r.unstage(paths);
        if (!has("--staged", "-S") || has("--worktree", "-W")) r.restore(paths, src);
        return [];
      }
      case "stash": {
        const sub = args[0] ?? "push";
        if (sub === "list") return r.stashList();
        if (sub === "drop") {
          const id = r.stashDrop(Number(/\{(\d+)\}/.exec(args[1] ?? "")?.[1] ?? 0));
          return [`Dropped refs/stash@{0} (${id})`];
        }
        if (sub === "pop" || sub === "apply")
          return stashApply(r, Number(/\{(\d+)\}/.exec(args[1] ?? "")?.[1] ?? 0), sub === "pop").messages;
        if (sub === "show") {
          const s = r.stashes[r.stashes.length - 1];
          if (!s) throw new GitError("error: No stash entries found.");
          const c = r.commitObj(s.commit);
          return diffStat(r, r.changes(r.treeOf(c.parents[0]), r.flatten(c.tree)));
        }
        if (sub === "clear") {
          r.stashes = [];
          r.refs.delete("refs/stash");
          return [];
        }
        const label = r.stashPush(valueOf("-m") ?? valueOf("--message"), has("-u", "--include-untracked"));
        return [`Saved working directory and index state ${label}`];
      }
      case "diff": {
        const s = r.status();
        if (has("--staged", "--cached")) return r.patchText(s.staged).split("\n");
        const rev = args[0];
        if (rev) {
          const second = args[1];
          const other = second ? r.resolve(second) : null;
          const x = r.treeOf(r.resolve(rev.split("..")[0]));
          const y = other ? r.treeOf(other) : rev.includes("..") ? r.treeOf(r.resolve(rev.split("..").pop()!)) : r.index;
          return r.patchText(r.changes(x, y)).split("\n");
        }
        return r.patchText(s.unstaged).split("\n");
      }
      case "clean": {
        const dry = has("-n", "--dry-run");
        if (!dry && !has("-f", "--force"))
          throw new GitError("fatal: clean.requireForce defaults to true and neither -i, -n, nor -f given; refusing to clean");
        return r.clean(dry).map((f) => `${dry ? "Would remove" : "Removing"} ${f}`);
      }
      case "reflog": {
        const ref = args[0] === "show" ? (args[1] ?? "HEAD") : (args[0] ?? "HEAD");
        return r.reflog(ref).map((e, i) => `${short(e.new)} ${ref === "HEAD" ? "HEAD" : ref}@{${i}}: ${e.msg}`);
      }
      case "remote": {
        if (args[0] === "add") {
          const target = this.repos.get(args[2]);
          if (!target)
            throw new GitError(
              `fatal: '${args[2]}' does not appear to be a simulated repository (known: ${[...this.repos.keys()].join(", ")})`,
            );
          addRemote(r, args[1], target);
          return [];
        }
        if (args[0] === "remove" || args[0] === "rm") {
          r.remotes.delete(args[1]);
          return [];
        }
        return [...r.remotes.keys()];
      }
      case "clone": {
        const src = this.repos.get(args[0]);
        if (!src) throw new GitError(`fatal: repository '${args[0]}' does not exist`);
        const name = args[1] ?? args[0].replace(/\.git$/, "") + "-clone";
        if (this.repos.has(name)) throw new GitError(`fatal: destination path '${name}' already exists`);
        if (this.repos.size >= 6) throw new GitError("fatal: the simulator keeps at most 6 repositories");
        this.repos.set(name, clone(src));
        this.active = name;
        return [`Cloning into '${name}'...`];
      }
      case "fetch": {
        const f = fetch(r, args[0] ?? "origin", { prune: has("--prune", "-p") });
        return [...f.updated.map((u) => ` ${u}`), ...f.pruned];
      }
      case "push": {
        const remote = args[0] ?? r.upstream.get(r.currentBranch() ?? "")?.split("/")[0] ?? "origin";
        const spec = args[1] ?? r.currentBranch();
        if (!spec) throw new GitError("fatal: You are not currently on a branch.");
        const p = push(r, remote, spec, {
          force: has("-f", "--force"),
          forceWithLease: [...flags].some((x) => x.startsWith("--force-with-lease")),
          setUpstream: has("-u", "--set-upstream"),
          delete: has("-d", "--delete"),
        });
        return p.lines;
      }
      case "pull": {
        const p = pull(r, args[0] ?? "", args[1], {
          rebase: has("--rebase", "-r"),
          ff: has("--ff-only") ? "ff-only" : has("--no-ff") ? "no-ff" : "ff",
        });
        return [...p.fetched.updated.map((u) => ` ${u}`), ...(p.merge?.messages ?? []), ...(p.rebase?.messages ?? [])];
      }
      case "show": {
        const id = r.resolve(args[0] ?? "HEAD");
        const c = r.commitObj(r.peel(id));
        const d = r.patchText(r.changes(r.treeOf(c.parents[0] ?? null), r.flatten(c.tree)));
        return [
          `commit ${c.id}`,
          `Author: ${c.author.name} <${c.author.email}>`,
          "",
          ...c.message
            .trimEnd()
            .split("\n")
            .map((l) => `    ${l}`),
          "",
          ...(d ? d.split("\n") : []),
        ];
      }
      case "ahead-behind": {
        const x = aheadBehind(r, args[0] ?? r.currentBranch() ?? "");
        return [`${x.ahead} ahead, ${x.behind} behind${x.upstream ? ` ${x.upstream}` : ""}`];
      }
      default:
        throw new GitError(
          `git: '${cmd}' is not supported by the simulator (supported: init add commit status log branch switch checkout tag merge rebase [-i with the todo helper] cherry-pick revert reset restore stash diff clean reflog remote clone fetch push pull show rm config; helpers: write append delete todo)`,
        );
    }
  }
}

export const SIM_SCRIPT_LIMIT = { lines: 500, chars: 100_000, repos: 6, files: SIM_LIMITS.files };
