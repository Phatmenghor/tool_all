/* Simulator: rebase (plain and interactive), the todo list format and autosquash. */
import { sha1Hex } from "./b-sha";
import { GitError, hashBlob, short, subject, type Repo, type SeqStep } from "./b-sim";
import { applyTreeMerge, mergeTrees } from "./b-sim-merge";

export const TODO_OPS: Record<string, string> = {
  pick: "pick",
  p: "pick",
  reword: "reword",
  r: "reword",
  edit: "edit",
  e: "edit",
  squash: "squash",
  s: "squash",
  fixup: "fixup",
  f: "fixup",
  drop: "drop",
  d: "drop",
  exec: "exec",
  x: "exec",
  break: "break",
  b: "break",
};

export interface TodoLine {
  line: number;
  op: string;
  id: string;
  rest: string;
  raw: string;
}
export interface TodoParse {
  steps: TodoLine[];
  errors: { line: number; message: string }[];
  comments: number;
}

/** Parses a git-rebase-todo text: `pick <id> <subject>`, aliases p/r/e/s/f/d/x/b, `exec cmd`, `break`, # comments. */
export function parseTodo(text: string): TodoParse {
  const steps: TodoLine[] = [];
  const errors: { line: number; message: string }[] = [];
  let comments = 0;
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (line === "") return;
    if (line.startsWith("#")) {
      comments += 1;
      return;
    }
    const m = /^(\S+)(?:\s+(\S+))?(?:\s+(.*))?$/.exec(line);
    const op = m ? TODO_OPS[m[1]] : undefined;
    if (!m || !op) {
      errors.push({ line: i + 1, message: `unknown command '${m?.[1] ?? line}'` });
      return;
    }
    if (op === "break") {
      steps.push({ line: i + 1, op, id: "", rest: "", raw: line });
      return;
    }
    if (op === "exec") {
      const cmd = line.replace(/^\S+\s*/, "");
      if (!cmd) errors.push({ line: i + 1, message: "exec needs a command" });
      else steps.push({ line: i + 1, op, id: "", rest: cmd, raw: line });
      return;
    }
    if (!m[2]) {
      errors.push({ line: i + 1, message: `'${m[1]}' needs a commit id` });
      return;
    }
    if (!/^[0-9a-fA-F]{4,40}$/.test(m[2]) && !/^[\w./-]+$/.test(m[2])) {
      errors.push({ line: i + 1, message: `'${m[2]}' is not a commit id` });
      return;
    }
    steps.push({ line: i + 1, op, id: m[2], rest: m[3] ?? "", raw: line });
  });
  return { steps, errors, comments };
}

/** Semantic problems git would reject: squash/fixup first, nothing to do, unknown ids (when a repo is given). */
export function validateTodo(parsed: TodoParse, repo?: Repo): { line: number; message: string }[] {
  const errs = [...parsed.errors];
  const commits = parsed.steps.filter((s) => s.op !== "exec" && s.op !== "break");
  const firstReal = commits.find((s) => s.op !== "drop");
  if (firstReal && (firstReal.op === "squash" || firstReal.op === "fixup"))
    errs.push({ line: firstReal.line, message: `cannot '${firstReal.op}' without a previous commit` });
  const seen = new Map<string, number>();
  for (const s of commits) {
    if (repo) {
      const id = repo.tryResolve(s.id);
      if (!id) errs.push({ line: s.line, message: `could not resolve '${s.id}'` });
      else if (seen.has(id)) errs.push({ line: s.line, message: `commit ${short(id)} is listed twice (line ${seen.get(id)})` });
      else seen.set(id, s.line);
    }
  }
  return errs.sort((a, b) => a.line - b.line);
}

export const TODO_HELP = `
# Rebase onto <base> (N commands)
#
# Commands:
# p, pick <commit> = use commit
# r, reword <commit> = use commit, but edit the commit message
# e, edit <commit> = use commit, but stop for amending
# s, squash <commit> = use commit, but meld into previous commit
# f, fixup [-C | -c] <commit> = like "squash" but keep only the previous
#                    commit's log message, unless -C is used, in which case
#                    keep only this commit's message
# x, exec <command> = run command (the rest of the line) using shell
# b, break = stop here (continue rebase later with 'git rebase --continue')
# d, drop <commit> = remove commit
#
# These lines can be re-ordered; they are executed from top to bottom.
# If you remove a line here THAT COMMIT WILL BE LOST.
`;

export function renderTodo(repo: Repo, ids: readonly string[], op = "pick"): string {
  return ids.map((id) => `${op} ${short(id)} ${subject(repo.commitObj(id).message)}`).join("\n");
}

/** Moves `fixup! x` / `squash! x` / `amend! x` commits right after the commit whose subject (or id) starts with x. */
export function autosquash(
  entries: readonly { id: string; subject: string; op?: string }[],
): { id: string; subject: string; op: string }[] {
  const list = entries.map((e) => ({ ...e, op: e.op ?? "pick" }));
  const result: { id: string; subject: string; op: string }[] = [];
  const placed = new Set<number>();
  const target = (idx: number): number => {
    const m = /^(fixup|squash|amend)! (.*)$/.exec(list[idx].subject);
    if (!m) return -1;
    let key = m[2];
    // fixup! fixup! x targets x as well
    for (;;) {
      const mm = /^(fixup|squash|amend)! (.*)$/.exec(key);
      if (!mm) break;
      key = mm[2];
    }
    for (let j = 0; j < idx; j += 1) {
      if (/^(fixup|squash|amend)! /.test(list[j].subject)) continue;
      if (list[j].id.startsWith(key) || list[j].subject === key || list[j].subject.startsWith(key)) return j;
    }
    return -1;
  };
  const tgt = list.map((_, i) => target(i));
  const emit = (i: number) => {
    placed.add(i);
    result.push(list[i]);
    list.forEach((e, j) => {
      if (!placed.has(j) && tgt[j] === i) {
        const kind = /^(fixup|squash|amend)!/.exec(e.subject)![1];
        list[j] = { ...e, op: kind === "squash" ? "squash" : "fixup" };
        emit(j);
      }
    });
  };
  list.forEach((_, i) => {
    if (!placed.has(i) && tgt[i] < 0) emit(i);
  });
  return result;
}

/** Hash of the diff of a commit without line numbers (git patch-id): equal for the same change applied elsewhere. */
export function patchId(repo: Repo, id: string): string {
  const c = repo.commitObj(id);
  const changes = repo.changes(repo.treeOf(c.parents[0] ?? null), repo.flatten(c.tree));
  const body = repo
    .patchText(changes, 0)
    .split("\n")
    .filter((l) => !l.startsWith("@@") && !l.startsWith("index ") && !l.startsWith("diff --git"))
    .join("\n");
  return sha1Hex(body);
}

export interface RebaseOutcome {
  kind: "done" | "conflict" | "stopped" | "up-to-date" | "fast-forward";
  messages: string[];
  conflicts: string[];
  id?: string;
}

export interface RebaseOptions {
  onto?: string;
  /** Replace the generated todo (interactive). */
  todo?: string;
  /** New messages for `reword` steps by commit id prefix. */
  messages?: Record<string, string>;
  autosquash?: boolean;
  noFf?: boolean;
}

/** git rebase [-i] [--onto <onto>] <upstream> (HEAD is the branch being rebased). */
export function rebase(repo: Repo, upstream: string, opt: RebaseOptions = {}): RebaseOutcome {
  if (repo.seq) throw new GitError(`fatal: It seems that there is already a ${repo.seq.kind} in progress`);
  const head = repo.headId();
  if (!head) throw new GitError("fatal: no commits yet");
  if (repo.isDirty()) throw new GitError("error: cannot rebase: You have unstaged changes.\nerror: Please commit or stash them.");
  const up = repo.peel(repo.resolve(upstream));
  const newBase = opt.onto ? repo.peel(repo.resolve(opt.onto)) : up;
  let commits = repo.listCommits([head], [up], { noMerges: true }).reverse();
  // Commits whose change already exists upstream are skipped (patch-id equality).
  if (!opt.todo) {
    const upstreamIds = new Set(repo.listCommits([up], [head], { noMerges: true }).map((c) => patchId(repo, c)));
    commits = commits.filter((c) => !upstreamIds.has(patchId(repo, c)));
  }
  const branch = repo.currentBranch();
  let steps: SeqStep[];
  if (opt.todo !== undefined) {
    const parsed = parseTodo(opt.todo);
    const errs = validateTodo(parsed, repo);
    if (errs.length > 0) throw new GitError(`error: invalid todo list: line ${errs[0].line}: ${errs[0].message}`);
    steps = parsed.steps.map((s) => {
      if (s.op === "exec" || s.op === "break") return { op: s.op, id: "", arg: s.rest };
      const id = repo.resolve(s.id);
      const rw = opt.messages ? Object.entries(opt.messages).find(([k]) => id.startsWith(k) || s.id.startsWith(k)) : undefined;
      return { op: s.op, id, arg: rw?.[1] };
    });
  } else if (opt.autosquash) {
    steps = autosquash(commits.map((id) => ({ id, subject: subject(repo.commitObj(id).message) }))).map((e) => ({ op: e.op, id: e.id }));
  } else steps = commits.map((id) => ({ op: "pick", id }));
  if (opt.todo === undefined && commits.length === 0) {
    if (repo.isAncestor(head, newBase) && head !== newBase) {
      repo.transition(repo.treeOf(head), repo.treeOf(newBase), false);
      repo.moveHead(newBase, `rebase (finish): ${branch ? `refs/heads/${branch}` : "HEAD"} onto ${newBase}`);
      return {
        kind: "fast-forward",
        messages: [`Successfully rebased and updated ${branch ? `refs/heads/${branch}` : "HEAD"}.`],
        conflicts: [],
        id: newBase,
      };
    }
    if (newBase === head || repo.isAncestor(newBase, head) === true)
      return { kind: "up-to-date", messages: [`Current branch ${branch ?? "HEAD"} is up to date.`], conflicts: [] };
  }
  repo.seq = { kind: "rebase", todo: steps, done: [], onto: newBase, origBranch: branch ?? undefined, origHead: head, noFf: opt.noFf };
  repo.transition(repo.treeOf(head), repo.treeOf(newBase), false);
  repo.setHead({ id: newBase }, `rebase (start): checkout ${upstream}`);
  return runRebase(repo);
}

function runRebase(repo: Repo): RebaseOutcome {
  const s = repo.seq!;
  const messages: string[] = [];
  while (s.todo.length > 0) {
    const step = s.todo[0];
    if (step.op === "break") {
      s.todo.shift();
      s.stoppedFor = "edit";
      return { kind: "stopped", messages: ["Stopped at a break; run `git rebase --continue` to go on."], conflicts: [] };
    }
    if (step.op === "exec") {
      s.todo.shift();
      messages.push(`exec ${step.arg ?? ""} (not run: the simulator never executes commands)`);
      continue;
    }
    if (step.op === "drop") {
      s.todo.shift();
      continue;
    }
    const c = repo.commitObj(step.id);
    const head = repo.headId()!;
    const squashing = step.op === "squash" || step.op === "fixup";
    const next = s.todo[1];
    const nextSquashes = next && (next.op === "squash" || next.op === "fixup");
    // Fast-forward: the commit already sits on top of HEAD, keep it as is.
    if (!squashing && !nextSquashes && !s.noFf && c.parents.length === 1 && c.parents[0] === head && step.op !== "reword") {
      repo.transition(repo.treeOf(head), repo.flatten(c.tree), false);
      repo.moveHead(c.id, `rebase (pick): ${subject(c.message)}`);
      s.todo.shift();
      s.done.push(c.id);
      if (step.op === "edit") {
        s.stoppedFor = "edit";
        return {
          kind: "stopped",
          messages: [
            `Stopped at ${short(c.id)}... ${subject(c.message)}`,
            "You can amend the commit now, with git commit --amend, then run git rebase --continue",
          ],
          conflicts: [],
        };
      }
      continue;
    }
    const m = mergeTrees(repo, repo.treeOf(c.parents[0] ?? null), repo.treeOf(head), repo.flatten(c.tree), {
      ours: "HEAD",
      theirs: `${short(c.id)} (${subject(c.message)})`,
      base: `parent of ${short(c.id)} (${subject(c.message)})`,
    });
    applyTreeMerge(repo, m, "rebase");
    s.todo.shift();
    s.current = step;
    if (m.conflicts.size > 0) {
      s.stoppedFor = "conflict";
      return {
        kind: "conflict",
        messages: [
          ...m.messages,
          `error: could not apply ${short(c.id)}... ${subject(c.message)}`,
          'Resolve all conflicts manually, mark them as resolved with "git add/rm <conflicted_files>", then run "git rebase --continue".',
        ],
        conflicts: [...m.conflicts.keys()],
      };
    }
    const r = finishStep(repo, step);
    if (r === "stopped")
      return {
        kind: "stopped",
        messages: [
          `Stopped at ${short(repo.headId()!)}... ${subject(c.message)}`,
          "You can amend the commit now, with git commit --amend, then run git rebase --continue",
        ],
        conflicts: [],
      };
  }
  return finishRebase(repo, messages);
}

/** Commits the staged result of the step in `s.current`; squash and fixup amend the previous commit. */
function finishStep(repo: Repo, step: SeqStep): "ok" | "stopped" {
  const s = repo.seq!;
  const c = repo.commitObj(step.id);
  const head = repo.headId()!;
  const hc = repo.commitObj(head);
  const tree = repo.writeTree(repo.index);
  s.current = undefined;
  if (step.op === "squash" || step.op === "fixup") {
    const prevMsg = s.squash?.messages.join("\n\n") ?? hc.message.trimEnd();
    const msgs = s.squash ? [...s.squash.messages] : [hc.message.trimEnd()];
    if (step.op === "squash") msgs.push(c.message.trimEnd());
    const next = s.todo[0];
    const more = next && (next.op === "squash" || next.op === "fixup");
    s.squash = more ? { messages: msgs, fixupOnly: step.op === "fixup" } : null;
    void prevMsg;
    repo.tick();
    const id = repo.writeCommit(tree, hc.parents, msgs.join("\n\n"), hc.author);
    repo.moveHead(id, `rebase (${step.op}): ${subject(msgs[0])}`);
    s.done.push(id);
    return "ok";
  }
  if (tree === hc.tree && step.op !== "edit") return "ok"; // became empty: dropped
  repo.tick();
  const msg = step.op === "reword" && step.arg !== undefined ? step.arg : c.message;
  const id = repo.writeCommit(tree, [head], msg, c.author);
  repo.moveHead(id, `rebase (${step.op === "reword" ? "reword" : step.op === "edit" ? "edit" : "pick"}): ${subject(msg)}`);
  s.done.push(id);
  if (step.op === "edit") {
    s.stoppedFor = "edit";
    return "stopped";
  }
  return "ok";
}

function finishRebase(repo: Repo, messages: string[]): RebaseOutcome {
  const s = repo.seq!;
  const tip = repo.headId()!;
  const ref = s.origBranch ? `refs/heads/${s.origBranch}` : null;
  if (ref) {
    const old = repo.refs.get(ref) ?? null;
    repo.refs.set(ref, tip);
    const l = repo.reflogs.get(ref) ?? [];
    l.push({ old: old ?? "0".repeat(40), new: tip, msg: `rebase (finish): ${ref} onto ${s.onto}`, time: repo.clock });
    repo.reflogs.set(ref, l);
    repo.setHead({ ref }, `rebase (finish): returning to ${ref}`);
  }
  repo.seq = null;
  return { kind: "done", id: tip, messages: [...messages, `Successfully rebased and updated ${ref ?? "HEAD"}.`], conflicts: [] };
}

export function rebaseContinue(repo: Repo): RebaseOutcome {
  const s = repo.seq;
  if (!s || s.kind !== "rebase") throw new GitError("fatal: No rebase in progress?");
  if (repo.conflicts.size > 0) throw new GitError("error: you must edit all merge conflicts and then\nmark them as resolved using git add");
  if (s.current && s.stoppedFor === "conflict") {
    const step = s.current;
    const r = finishStep(repo, step);
    if (r === "stopped") return { kind: "stopped", messages: ["Stopped after the edit step"], conflicts: [] };
  } else if (s.stoppedFor === "edit" || s.stoppedFor === "reword") {
    // User may have amended or added commits; staged leftovers must be committed first.
    const head = repo.headId();
    if (head && repo.writeTree(repo.index) !== repo.commitObj(head).tree)
      throw new GitError(
        "error: you have staged changes in your working tree\nIf these changes are meant to be squashed into the previous commit, run:\n  git commit --amend\nIf they are meant to go into a new commit, run:\n  git commit",
      );
  }
  s.stoppedFor = undefined;
  return runRebase(repo);
}

export function rebaseSkip(repo: Repo): RebaseOutcome {
  const s = repo.seq;
  if (!s || s.kind !== "rebase") throw new GitError("fatal: No rebase in progress?");
  const keep = s;
  const head = repo.headId()!;
  repo.transition(repo.treeOf(head), repo.treeOf(head), true);
  // discard the half applied step
  for (const p of [...repo.work.keys()]) if (!repo.treeOf(head).has(p) && repo.index.has(p)) repo.work.delete(p);
  repo.index = new Map(repo.treeOf(head));
  repo.work = new Map([...repo.treeOf(head)].map(([p, b]) => [p, repo.blob(b)]));
  repo.conflicts.clear();
  keep.current = undefined;
  keep.stoppedFor = undefined;
  repo.seq = keep;
  return runRebase(repo);
}

export function rebaseAbort(repo: Repo): void {
  const s = repo.seq;
  if (!s || s.kind !== "rebase") throw new GitError("fatal: No rebase in progress?");
  const orig = s.origHead!;
  const branch = s.origBranch;
  repo.seq = null;
  repo.conflicts.clear();
  repo.index = new Map(repo.treeOf(orig));
  repo.work = new Map([...repo.treeOf(orig)].map(([p, b]) => [p, repo.blob(b)]));
  if (branch) {
    repo.setHead({ ref: `refs/heads/${branch}` }, "rebase (abort): returning to refs/heads/" + branch);
  } else repo.setHead({ id: orig }, "rebase (abort): returning to " + orig);
}

export { hashBlob as _hashBlob };
