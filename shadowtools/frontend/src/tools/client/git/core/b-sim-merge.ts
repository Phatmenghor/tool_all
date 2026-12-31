/* Simulator operations that combine histories: three-way tree merge, merge, cherry-pick, revert and the sequencer they share. */
import { merge3Text } from "./b-diffalg";
import { GitError, hashBlob, short, subject, type ConflictEntry, type Repo, type SeqStep } from "./b-sim";

export interface TreeMerge {
  /** Resulting path -> blob id for every path that merged cleanly (or is kept from ours when conflicted). */
  result: Map<string, string | undefined>;
  /** Content to put in the working tree for conflicted paths. */
  conflictText: Map<string, string>;
  conflicts: Map<string, ConflictEntry>;
  /** Human readable conflict lines such as "CONFLICT (content): Merge conflict in a.txt". */
  messages: string[];
}

export interface MergeLabels {
  ours: string;
  theirs: string;
  base?: string;
}

/** Three-way merge of flat trees with git's conflict kinds (content, add/add, modify/delete). No rename detection. */
export function mergeTrees(
  repo: Repo,
  base: ReadonlyMap<string, string>,
  ours: ReadonlyMap<string, string>,
  theirs: ReadonlyMap<string, string>,
  labels: MergeLabels,
): TreeMerge {
  const res: TreeMerge = { result: new Map(), conflictText: new Map(), conflicts: new Map(), messages: [] };
  const paths = [...new Set([...base.keys(), ...ours.keys(), ...theirs.keys()])].sort();
  for (const p of paths) {
    const b = base.get(p);
    const o = ours.get(p);
    const t = theirs.get(p);
    if (o === t) res.result.set(p, o);
    else if (b === o) res.result.set(p, t);
    else if (b === t) res.result.set(p, o);
    else if (o !== undefined && t !== undefined) {
      const m = merge3Text(b === undefined ? "" : repo.blob(b), repo.blob(o), repo.blob(t), {
        oursLabel: labels.ours,
        theirsLabel: labels.theirs,
        baseLabel: labels.base,
        style: repo.conflictStyle,
      });
      if (m.conflicts === 0) res.result.set(p, repo.writeBlob(m.text));
      else {
        res.result.set(p, undefined);
        res.conflictText.set(p, m.text);
        res.conflicts.set(p, { base: b, ours: o, theirs: t });
        res.messages.push(b === undefined ? `CONFLICT (add/add): Merge conflict in ${p}` : `CONFLICT (content): Merge conflict in ${p}`);
      }
    } else {
      // modify/delete
      const keep = o ?? t!;
      res.result.set(p, undefined);
      res.conflictText.set(p, repo.blob(keep));
      res.conflicts.set(p, { base: b, ours: o, theirs: t });
      const side = o === undefined ? labels.ours : labels.theirs;
      const other = o === undefined ? labels.theirs : labels.ours;
      res.messages.push(
        `CONFLICT (modify/delete): ${p} deleted in ${side} and modified in ${other}.  Version ${other} of ${p} left in tree.`,
      );
    }
  }
  return res;
}

/** Writes a tree merge into index and working tree on top of HEAD; refuses when local changes sit on a path it must touch. */
export function applyTreeMerge(repo: Repo, m: TreeMerge, what: string): void {
  const head = repo.treeOf(repo.headId());
  const touched: string[] = [];
  for (const [p, id] of m.result) {
    if (m.conflicts.has(p) || head.get(p) !== id) touched.push(p);
  }
  const dirty = touched.filter((p) => {
    const h = head.get(p);
    const w = repo.work.get(p);
    return repo.index.get(p) !== h || (w === undefined ? h !== undefined : hashBlob(w) !== h);
  });
  const clash = touched.filter((p) => !head.has(p) && repo.work.has(p) && !repo.index.has(p));
  if (clash.length > 0)
    throw new GitError(
      `error: The following untracked working tree files would be overwritten by ${what}:\n${clash.map((p) => `\t${p}`).join("\n")}\nPlease move or remove them before you ${what}.\nAborting`,
    );
  if (dirty.length > 0)
    throw new GitError(
      `error: Your local changes to the following files would be overwritten by ${what}:\n${dirty.map((p) => `\t${p}`).join("\n")}\nPlease commit your changes or stash them before you ${what}.\nAborting`,
    );
  for (const p of touched) {
    const c = m.conflicts.get(p);
    if (c) {
      repo.index.delete(p);
      repo.conflicts.set(p, c);
      repo.work.set(p, m.conflictText.get(p)!);
      continue;
    }
    const id = m.result.get(p);
    if (id === undefined) {
      repo.index.delete(p);
      repo.work.delete(p);
    } else {
      repo.index.set(p, id);
      repo.work.set(p, repo.blob(id));
    }
  }
}

export interface MergeOutcome {
  kind: "up-to-date" | "fast-forward" | "merged" | "conflict" | "squash" | "no-commit";
  id?: string;
  messages: string[];
  conflicts: string[];
}

function mergeLabel(repo: Repo, rev: string): string {
  if (repo.refs.has(`refs/heads/${rev}`)) return `branch '${rev}'`;
  if (repo.refs.has(`refs/tags/${rev}`)) return `tag '${rev}'`;
  if (repo.refs.has(`refs/remotes/${rev}`)) return `remote-tracking branch '${rev}'`;
  return `commit '${rev}'`;
}

export function defaultMergeMessage(repo: Repo, rev: string): string {
  const cur = repo.currentBranch();
  const into = cur && cur !== "main" && cur !== "master" ? ` into ${cur}` : "";
  return `Merge ${mergeLabel(repo, rev)}${into}`;
}

/** git merge <rev>. Throws GitError for refusals; conflicts leave a merge in progress (repo.seq.kind === "merge"). */
export function merge(
  repo: Repo,
  rev: string,
  opt: { ff?: "ff" | "no-ff" | "ff-only"; squash?: boolean; message?: string; noCommit?: boolean } = {},
): MergeOutcome {
  if (repo.seq) throw new GitError(`fatal: You have not concluded your ${repo.seq.kind}. Please, commit your changes before you merge.`);
  const head = repo.headId();
  if (!head) throw new GitError("fatal: you have no commits yet; nothing to merge into");
  const target = repo.peel(repo.resolve(rev));
  const ff = opt.ff ?? "ff";
  if (repo.isAncestor(target, head)) return { kind: "up-to-date", messages: ["Already up to date."], conflicts: [] };
  const canFf = repo.isAncestor(head, target);
  if (canFf && ff !== "no-ff" && !opt.squash) {
    repo.transition(repo.treeOf(head), repo.treeOf(target), false);
    repo.moveHead(target, `merge ${rev}: Fast-forward`);
    return { kind: "fast-forward", id: target, messages: [`Updating ${short(head)}..${short(target)}`, "Fast-forward"], conflicts: [] };
  }
  if (ff === "ff-only") throw new GitError("fatal: Not possible to fast-forward, aborting.");
  const bases = repo.mergeBases(head, target);
  if (bases.length === 0) throw new GitError("fatal: refusing to merge unrelated histories");
  const baseTree = repo.treeOf(bases[0]);
  const m = mergeTrees(repo, baseTree, repo.treeOf(head), repo.treeOf(target), {
    ours: "HEAD",
    theirs: rev,
    base: bases.length > 1 ? "merged common ancestors" : short(bases[0]),
  });
  applyTreeMerge(repo, m, "merge");
  const message = opt.message ?? defaultMergeMessage(repo, rev);
  if (m.conflicts.size > 0) {
    repo.seq = { kind: "merge", head: opt.squash ? undefined : target, message, todo: [], done: [], squashMerge: opt.squash };
    return {
      kind: "conflict",
      messages: [...m.messages, "Automatic merge failed; fix conflicts and then commit the result."],
      conflicts: [...m.conflicts.keys()],
    };
  }
  if (opt.squash) return { kind: "squash", messages: ["Squash commit -- not updating HEAD"], conflicts: [] };
  if (opt.noCommit) {
    repo.seq = { kind: "merge", head: target, message, todo: [], done: [] };
    return { kind: "no-commit", messages: ["Automatic merge went well; stopped before committing as requested"], conflicts: [] };
  }
  repo.seq = { kind: "merge", head: target, message, todo: [], done: [] };
  const id = repo.commit(message, { reflog: `merge ${rev}: Merge made by the 'ort' strategy.` });
  return { kind: "merged", id, messages: ["Merge made by the 'ort' strategy."], conflicts: [] };
}

export function mergeAbort(repo: Repo): void {
  if (repo.seq?.kind !== "merge") throw new GitError("fatal: There is no merge to abort (MERGE_HEAD missing).");
  repo.seq = null;
  repo.reset("HEAD", "hard");
}

// ------------------------------------------------------------------------------------------------- cherry-pick and revert
export interface PickOutcome {
  kind: "done" | "conflict" | "empty" | "stopped";
  id?: string;
  messages: string[];
  conflicts: string[];
}

export function revertMessage(c: { id: string; message: string }): string {
  const s = subject(c.message);
  const re = /^Revert "(.*)"$/.exec(s);
  return `${re ? `Reapply "${re[1]}"` : `Revert "${s}"`}\n\nThis reverts commit ${c.id}.\n`;
}

/** Applies one commit (as cherry-pick or revert) to HEAD. Returns the conflict state without committing when it conflicts. */
function applyOne(repo: Repo, step: SeqStep, kind: "cherry-pick" | "revert" | "rebase", mainline?: number, _record?: boolean): PickOutcome {
  const c = repo.commitObj(repo.resolve(step.id));
  if (c.parents.length > 1 && !mainline && kind !== "rebase")
    throw new GitError(`error: commit ${c.id} is a merge but no -m option was given.`);
  const parentId = c.parents[(mainline ?? 1) - 1];
  if (c.parents.length > 0 && !parentId) throw new GitError(`error: commit ${c.id} does not have parent ${mainline}`);
  const parentTree = repo.treeOf(parentId ?? null);
  const own = repo.flatten(c.tree);
  const head = repo.headId();
  const ours = repo.treeOf(head);
  const isRevert = kind === "revert";
  const m = mergeTrees(repo, isRevert ? own : parentTree, ours, isRevert ? parentTree : own, {
    ours: "HEAD",
    theirs: isRevert ? `parent of ${short(c.id)} (${subject(c.message)})` : `${short(c.id)} (${subject(c.message)})`,
    base: isRevert ? `${short(c.id)} (${subject(c.message)})` : `parent of ${short(c.id)} (${subject(c.message)})`,
  });
  applyTreeMerge(repo, m, isRevert ? "revert" : kind === "rebase" ? "rebase" : "cherry-pick");
  if (m.conflicts.size > 0) return { kind: "conflict", messages: m.messages, conflicts: [...m.conflicts.keys()] };
  return { kind: "done", messages: [], conflicts: [] };
}

function messageFor(repo: Repo, step: SeqStep, kind: string, record?: boolean): string {
  const c = repo.commitObj(repo.resolve(step.id));
  if (kind === "revert") return revertMessage(c);
  return record ? `${c.message.trimEnd()}\n\n(cherry picked from commit ${c.id})\n` : c.message;
}

function commitStep(repo: Repo, step: SeqStep, kind: "cherry-pick" | "revert" | "rebase", record?: boolean, label?: string): string | null {
  const c = repo.commitObj(repo.resolve(step.id));
  const tree = repo.writeTree(repo.index);
  const head = repo.headId();
  if (head && repo.commitObj(head).tree === tree) return null;
  repo.tick();
  const msg = messageFor(repo, step, kind, record);
  const id = repo.writeCommit(tree, head ? [head] : [], msg, kind === "revert" ? undefined : c.author);
  repo.moveHead(id, label ?? `${kind}: ${subject(msg)}`);
  return id;
}

/** git cherry-pick <revs...> (oldest first) or git revert <revs...> (given order). */
export function pickMany(
  repo: Repo,
  kind: "cherry-pick" | "revert",
  revs: readonly string[],
  opt: { mainline?: number; record?: boolean; noCommit?: boolean } = {},
): PickOutcome {
  if (repo.seq) throw new GitError(`fatal: ${repo.seq.kind} is already in progress`);
  if (!repo.headId()) throw new GitError("fatal: you have no commits yet");
  if (repo.isDirty())
    throw new GitError(
      `error: your local changes would be overwritten by ${kind}.\nhint: commit your changes or stash them to proceed.\nfatal: ${kind} failed`,
    );
  const todo: SeqStep[] = revs.map((r) => ({ op: kind === "revert" ? "revert" : "pick", id: repo.peel(repo.resolve(r)) }));
  repo.seq = {
    kind,
    todo,
    done: [],
    origHead: repo.headId() ?? undefined,
    mainline: opt.mainline,
    record: opt.record,
    noCommit: opt.noCommit,
  };
  return runSequence(repo);
}

function runSequence(repo: Repo): PickOutcome {
  const s = repo.seq!;
  const messages: string[] = [];
  let last: string | undefined;
  while (s.todo.length > 0) {
    const step = s.todo[0];
    const kind = s.kind as "cherry-pick" | "revert";
    const r = applyOne(repo, step, kind, s.mainline, s.record);
    if (r.kind === "conflict") {
      s.current = s.todo.shift();
      s.stoppedFor = "conflict";
      return {
        kind: "conflict",
        messages: [
          ...r.messages,
          `error: could not ${kind === "revert" ? "revert" : "apply"} ${short(step.id)}... ${subject(repo.commitObj(step.id).message)}`,
        ],
        conflicts: r.conflicts,
      };
    }
    if (s.noCommit) {
      s.todo.shift();
      continue;
    }
    const id = commitStep(repo, step, kind, s.record);
    s.todo.shift();
    if (id === null) {
      repo.reset("HEAD", "hard");
      repo.seq = s;
      s.current = step;
      s.stoppedFor = "conflict";
      s.todo.unshift();
      return {
        kind: "empty",
        messages: [
          `The previous ${kind} is now empty, possibly due to conflict resolution.`,
          `If you wish to commit it anyway, use: git commit --allow-empty. Otherwise, please use 'git ${kind} --skip'`,
        ],
        conflicts: [],
      };
    }
    last = id;
    s.done.push(id);
    messages.push(`[${repo.currentBranch() ?? "detached HEAD"} ${short(id)}] ${subject(repo.commitObj(id).message)}`);
  }
  repo.seq = null;
  return { kind: "done", id: last, messages, conflicts: [] };
}

/** `--continue` for cherry-pick and revert sequences (rebase has its own in b-sim-rebase). */
export function pickContinue(repo: Repo): PickOutcome {
  const s = repo.seq;
  if (!s || (s.kind !== "cherry-pick" && s.kind !== "revert")) throw new GitError("error: no cherry-pick or revert in progress");
  if (repo.conflicts.size > 0)
    throw new GitError(
      "error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: cherry-pick failed".replace(
        "cherry-pick",
        s.kind,
      ),
    );
  if (s.current) {
    const id = commitStep(repo, s.current, s.kind, s.record);
    if (id === null)
      throw new GitError(
        `The previous ${s.kind} is now empty, possibly due to conflict resolution.\nIf you wish to commit it anyway, use: git commit --allow-empty. Otherwise, please use 'git ${s.kind} --skip'`,
      );
    s.done.push(id);
    s.current = undefined;
  }
  return runSequence(repo);
}

export function pickSkip(repo: Repo): PickOutcome {
  const s = repo.seq;
  if (!s || (s.kind !== "cherry-pick" && s.kind !== "revert")) throw new GitError("error: no cherry-pick or revert in progress");
  const rest = s.todo;
  repo.reset("HEAD", "hard");
  repo.seq = { ...s, todo: rest, current: undefined, stoppedFor: undefined };
  return runSequence(repo);
}

export function pickAbort(repo: Repo): void {
  const s = repo.seq;
  if (!s || (s.kind !== "cherry-pick" && s.kind !== "revert")) throw new GitError("error: no cherry-pick or revert in progress");
  const orig = s.origHead;
  repo.seq = null;
  repo.conflicts.clear();
  if (orig) repo.reset(orig, "hard");
}

export { applyOne as _applyOne, commitStep as _commitStep };

// ------------------------------------------------------------------------------------------------- stash apply
/** git stash apply / pop: merges the stash into the current tree (changes come back unstaged, new files staged). */
export function stashApply(repo: Repo, n = 0, drop = false): { conflicts: string[]; messages: string[] } {
  const entry = repo.stashes[repo.stashes.length - 1 - n];
  if (!entry) throw new GitError(`error: stash@{${n}} is not a valid reference`);
  const sc = repo.commitObj(entry.commit);
  const head = repo.headId();
  const baseTree = repo.treeOf(sc.parents[0] ?? null);
  const m = mergeTrees(repo, baseTree, repo.treeOf(head), repo.flatten(sc.tree), { ours: "Updated upstream", theirs: "Stashed changes" });
  const headTree = repo.treeOf(head);
  applyTreeMerge(repo, m, "merge");
  for (const [p] of m.result) {
    if (m.conflicts.has(p)) continue;
    const h = headTree.get(p);
    if (h !== undefined) repo.index.set(p, h);
  }
  if (sc.parents[2]) for (const [p, b] of repo.flatten(repo.commitObj(sc.parents[2]).tree)) repo.work.set(p, repo.blob(b));
  if (m.conflicts.size > 0)
    return { conflicts: [...m.conflicts.keys()], messages: [...m.messages, "The stash entry is kept in case you need it again."] };
  if (drop) repo.stashDrop(n);
  return { conflicts: [], messages: [drop ? `Dropped refs/stash@{${n}} (${entry.commit})` : "Applied the stash"] };
}
