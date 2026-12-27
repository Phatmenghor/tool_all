/* Simulator: two in-memory repositories talking to each other (clone, fetch, push, pull). No network, no real remote. */
import { GitError, Repo, short, type CommitObj } from "./b-sim";
import { merge, type MergeOutcome } from "./b-sim-merge";
import { rebase, type RebaseOutcome } from "./b-sim-rebase";

function copyObjects(from: Repo, to: Repo, ids: Iterable<string>): void {
  const stack = [...ids];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (seen.has(id) || to.objects.has(id)) continue;
    seen.add(id);
    const o = from.objects.get(id);
    if (!o) continue;
    to.objects.set(id, o);
    if (o.type === "commit") {
      stack.push(o.tree, ...o.parents);
      to.commitCount += 1;
    } else if (o.type === "tree") for (const e of o.entries) stack.push(e.id);
    else if (o.type === "tag") stack.push(o.object);
  }
}

export function addRemote(repo: Repo, name: string, remote: Repo): void {
  if (!/^[A-Za-z0-9._-]+$/.test(name)) throw new GitError(`fatal: '${name}' is not a valid remote name`);
  if (repo.remotes.has(name)) throw new GitError(`error: remote ${name} already exists.`);
  repo.remotes.set(name, { url: `../${name}.git`, repo: remote });
}

/** git clone: a new repository that has `source` as `origin`, with the default branch checked out and tracking. */
export function clone(source: Repo, user?: { name: string; email: string }): Repo {
  const r = new Repo({ user: user ?? source.user, branch: source.currentBranch() ?? "main" });
  r.clock = source.clock;
  addRemote(r, "origin", source);
  const names = fetch(r, "origin");
  void names;
  const def = source.currentBranch() ?? source.branches()[0];
  if (def && source.refs.has(`refs/heads/${def}`)) {
    const id = source.refs.get(`refs/heads/${def}`)!;
    r.refs.set(`refs/heads/${def}`, id);
    r.head = { ref: `refs/heads/${def}` };
    r.upstream.set(def, `origin/${def}`);
    r.index = new Map(r.treeOf(id));
    r.work = new Map([...r.index].map(([p, b]) => [p, r.blob(b)]));
    r.reflogs.set("HEAD", [{ old: "0".repeat(40), new: id, msg: `clone: from ../origin.git`, time: r.clock }]);
  }
  return r;
}

export interface FetchResult {
  updated: string[];
  pruned: string[];
}

export function fetch(repo: Repo, name: string, opt: { prune?: boolean } = {}): FetchResult {
  const remote = repo.remotes.get(name);
  if (!remote) throw new GitError(`fatal: '${name}' does not appear to be a git repository`);
  const src = remote.repo;
  const updated: string[] = [];
  const pruned: string[] = [];
  const ids: string[] = [];
  for (const [ref, id] of src.refs) if (ref.startsWith("refs/heads/") || ref.startsWith("refs/tags/")) ids.push(id);
  copyObjects(src, repo, ids);
  const seen = new Set<string>();
  for (const [ref, id] of src.refs) {
    if (ref.startsWith("refs/heads/")) {
      const local = `refs/remotes/${name}/${ref.slice(11)}`;
      seen.add(local);
      const old = repo.refs.get(local);
      if (old !== id) {
        repo.refs.set(local, id);
        const l = repo.reflogs.get(local) ?? [];
        l.push({ old: old ?? "0".repeat(40), new: id, msg: `fetch ${name}: ${old ? "fast-forward" : "storing head"}`, time: repo.clock });
        repo.reflogs.set(local, l);
        updated.push(`${old ? `${short(old)}..${short(id)}` : "* [new branch]"}  ${ref.slice(11)} -> ${name}/${ref.slice(11)}`);
      }
    } else if (ref.startsWith("refs/tags/") && !repo.refs.has(ref)) {
      repo.refs.set(ref, id);
      updated.push(`* [new tag]  ${ref.slice(10)} -> ${ref.slice(10)}`);
    }
  }
  if (opt.prune)
    for (const ref of [...repo.refs.keys()])
      if (ref.startsWith(`refs/remotes/${name}/`) && !seen.has(ref)) {
        repo.deleteRef(ref);
        pruned.push(` - [deleted]  (none) -> ${ref.slice(13)}`);
      }
  return { updated, pruned };
}

export interface PushResult {
  lines: string[];
  ok: boolean;
}

/** git push <remote> <src[:dst]>. Rejects non-fast-forward updates unless forced; --force-with-lease checks the remote-tracking ref. */
export function push(
  repo: Repo,
  name: string,
  refspec: string,
  opt: { force?: boolean; forceWithLease?: boolean; setUpstream?: boolean; delete?: boolean } = {},
): PushResult {
  const remote = repo.remotes.get(name);
  if (!remote) throw new GitError(`fatal: '${name}' does not appear to be a git repository`);
  const dst = remote.repo;
  const [srcName, dstName0] = refspec.includes(":") ? (refspec.split(":") as [string, string]) : [refspec, refspec];
  const dstBranch = dstName0.replace(/^refs\/heads\//, "");
  const dstRef = `refs/heads/${dstBranch}`;
  const lines = [`To ${remote.url}`];
  if (opt.delete || srcName === "") {
    if (!dst.refs.has(dstRef)) throw new GitError(`error: unable to delete '${dstBranch}': remote ref does not exist`);
    dst.deleteRef(dstRef);
    repo.deleteRef(`refs/remotes/${name}/${dstBranch}`);
    lines.push(` - [deleted]         ${dstBranch}`);
    return { lines, ok: true };
  }
  const srcId = repo.peel(repo.resolve(srcName));
  const old = dst.refs.get(dstRef);
  if (!dst.bare && dst.currentBranch() === dstBranch) throw new GitError(`remote: error: refusing to update checked out branch: ${dstRef}`);
  if (old === srcId) {
    lines.push(" = [up to date]      " + `${srcName} -> ${dstBranch}`);
    return { lines, ok: true };
  }
  copyObjects(repo, dst, [srcId]);
  let ok = true;
  if (old) {
    if (opt.forceWithLease) {
      const expected = repo.refs.get(`refs/remotes/${name}/${dstBranch}`);
      if (expected !== old) {
        lines.push(` ! [rejected]        ${srcName} -> ${dstBranch} (stale info)`);
        return { lines: [...lines, `error: failed to push some refs to '${remote.url}'`], ok: false };
      }
    }
    const ff = dst.isAncestor(old, srcId);
    if (!ff && !opt.force && !opt.forceWithLease) {
      lines.push(` ! [rejected]        ${srcName} -> ${dstBranch} (non-fast-forward)`);
      lines.push(`error: failed to push some refs to '${remote.url}'`);
      lines.push("hint: Updates were rejected because the tip of your current branch is behind or diverged from its remote counterpart.");
      ok = false;
    } else {
      dst.refs.set(dstRef, srcId);
      lines.push(`   ${short(old)}${ff ? ".." : "..."}${short(srcId)}  ${srcName} -> ${dstBranch}${ff ? "" : " (forced update)"}`);
    }
  } else {
    dst.refs.set(dstRef, srcId);
    lines.push(` * [new branch]      ${srcName} -> ${dstBranch}`);
  }
  if (ok) {
    repo.refs.set(`refs/remotes/${name}/${dstBranch}`, srcId);
    if (opt.setUpstream) {
      repo.upstream.set(dstBranch === srcName ? srcName : srcName, `${name}/${dstBranch}`);
      lines.push(`branch '${srcName}' set up to track '${name}/${dstBranch}'.`);
    }
  }
  return { lines, ok };
}

export interface PullResult {
  fetched: FetchResult;
  merge?: MergeOutcome;
  rebase?: RebaseOutcome;
}

export function pull(
  repo: Repo,
  name: string,
  branch?: string,
  opt: { rebase?: boolean; ff?: "ff" | "no-ff" | "ff-only" } = {},
): PullResult {
  const cur = repo.currentBranch();
  const up = repo.upstream.get(cur ?? "");
  const remoteName = name || up?.split("/")[0] || "origin";
  const br = branch ?? (up ? up.slice(up.indexOf("/") + 1) : cur);
  if (!br) throw new GitError("You are not currently on a branch.");
  const fetched = fetch(repo, remoteName);
  const track = `${remoteName}/${br}`;
  if (!repo.refs.has(`refs/remotes/${track}`)) throw new GitError(`fatal: couldn't find remote ref ${br}`);
  if (!repo.headId()) {
    const id = repo.refs.get(`refs/remotes/${track}`)!;
    repo.refs.set(`refs/heads/${cur}`, id);
    repo.index = new Map(repo.treeOf(id));
    repo.work = new Map([...repo.index].map(([p, b]) => [p, repo.blob(b)]));
    return { fetched };
  }
  if (opt.rebase) return { fetched, rebase: rebase(repo, track) };
  return { fetched, merge: merge(repo, track, { ff: opt.ff }) };
}

/** Commits ahead of / behind the upstream of a branch (0/0 when it has none). */
export function aheadBehind(repo: Repo, branch: string): { ahead: number; behind: number; upstream?: string } {
  const up = repo.upstream.get(branch);
  const local = repo.refs.get(`refs/heads/${branch}`);
  const remote = up ? repo.refs.get(`refs/remotes/${up}`) : undefined;
  if (!up || !local || !remote) return { ahead: 0, behind: 0, upstream: up };
  return { ahead: repo.listCommits([local], [remote]).length, behind: repo.listCommits([remote], [local]).length, upstream: up };
}

export type { CommitObj };
