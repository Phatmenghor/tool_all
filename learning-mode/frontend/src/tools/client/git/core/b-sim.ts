/* In-memory Git repository simulator (agent B). Real Git object hashing (blob/tree/commit/tag sha-1) so the trees it writes match
 * what `git write-tree` produces for the same files. Nothing here touches a real repository, the file system or the network.
 * Limits: text files only, no executable bit, no submodules, no rename detection, no packfiles, no hooks, no .gitignore handling in `add`. */
import { sha1Hex } from "./b-sha";
import { diffLines, splitLines, toHunks, hunkHeader } from "./b-diffalg";

export const SIM_LIMITS = { commits: 2000, files: 500, fileChars: 200_000, refs: 500 } as const;
/** 2026-01-15T12:00:00Z in seconds: the clock a new repository starts at, so ids are reproducible. */
export const SIM_START = 1768478400;

export class GitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitError";
  }
}

export interface Sig {
  name: string;
  email: string;
  time: number;
  tz: string;
}
export interface BlobObj {
  type: "blob";
  id: string;
  data: string;
}
export interface TreeEntry {
  name: string;
  mode: string;
  id: string;
}
export interface TreeObj {
  type: "tree";
  id: string;
  entries: TreeEntry[];
}
export interface CommitObj {
  type: "commit";
  id: string;
  tree: string;
  parents: string[];
  author: Sig;
  committer: Sig;
  message: string;
}
export interface TagObj {
  type: "tag";
  id: string;
  object: string;
  objType: string;
  tag: string;
  tagger: Sig;
  message: string;
}
export type GitObj = BlobObj | TreeObj | CommitObj | TagObj;

export interface ReflogEntry {
  old: string;
  new: string;
  msg: string;
  time: number;
}
export interface ConflictEntry {
  base?: string;
  ours?: string;
  theirs?: string;
}
export interface Sequencer {
  kind: "merge" | "rebase" | "cherry-pick" | "revert";
  /** Merge: the commit being merged. Rebase: the original tip. */
  head?: string;
  message?: string;
  /** Remaining steps (rebase todo or cherry-pick / revert list). */
  todo: SeqStep[];
  /** Commit ids already applied (rebase) so far. */
  done: string[];
  onto?: string;
  origBranch?: string;
  origHead?: string;
  /** The step that stopped on conflict or `edit`. */
  current?: SeqStep;
  /** Squash buffer: message pieces of commits being combined into the previous one. */
  squash?: { messages: string[]; fixupOnly: boolean } | null;
  mainline?: number;
  label?: string;
  noCommit?: boolean;
  squashMerge?: boolean;
  noFf?: boolean;
  record?: boolean;
  stoppedFor?: "conflict" | "edit" | "reword";
}
export interface SeqStep {
  op: string;
  id: string;
  /** New message for reword, or text of exec. */
  arg?: string;
}
export interface StashEntry {
  commit: string;
}

const enc = new TextEncoder();
const hexToBytes = (h: string): Uint8Array => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));

export function hashObject(type: string, body: Uint8Array): string {
  const head = enc.encode(`${type} ${body.length}\0`);
  const all = new Uint8Array(head.length + body.length);
  all.set(head);
  all.set(body, head.length);
  return sha1Hex(all);
}
export const hashBlob = (data: string): string => hashObject("blob", enc.encode(data));

function treeBody(entries: readonly TreeEntry[]): Uint8Array {
  const sorted = [...entries].sort((x, y) => {
    const a = x.mode === "40000" ? `${x.name}/` : x.name;
    const b = y.mode === "40000" ? `${y.name}/` : y.name;
    return a < b ? -1 : a > b ? 1 : 0;
  });
  const parts = sorted.map((e) => {
    const head = enc.encode(`${e.mode} ${e.name}\0`);
    const raw = hexToBytes(e.id);
    const b = new Uint8Array(head.length + raw.length);
    b.set(head);
    b.set(raw, head.length);
    return b;
  });
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}
const sigText = (s: Sig): string => `${s.name} <${s.email}> ${s.time} ${s.tz}`;
const commitBody = (c: Omit<CommitObj, "id">): string =>
  `tree ${c.tree}\n${c.parents.map((p) => `parent ${p}\n`).join("")}author ${sigText(c.author)}\ncommitter ${sigText(c.committer)}\n\n${c.message}`;

export const short = (id: string, n = 7): string => id.slice(0, n);
export const subject = (msg: string): string => msg.split("\n")[0];
const withNl = (m: string): string => {
  const t = m
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+/, "")
    .replace(/\n+$/, "");
  return `${t}\n`;
};

export interface FileChange {
  path: string;
  status: "A" | "M" | "D";
  oldId?: string;
  newId?: string;
}

export class Repo {
  objects = new Map<string, GitObj>();
  refs = new Map<string, string>();
  head: { ref: string } | { id: string } = { ref: "refs/heads/main" };
  index = new Map<string, string>();
  work = new Map<string, string>();
  conflicts = new Map<string, ConflictEntry>();
  reflogs = new Map<string, ReflogEntry[]>();
  stashes: StashEntry[] = [];
  seq: Sequencer | null = null;
  remotes = new Map<string, { url: string; repo: Repo }>();
  /** Branch name -> upstream "remote/branch". */
  upstream = new Map<string, string>();
  user = { name: "Sim User", email: "sim@example.com" };
  clock = SIM_START;
  bare = false;
  /** Names of commits whose tree flatten results are cached. */
  private flat = new Map<string, Map<string, string>>();
  untrackedKept = new Set<string>();
  commitCount = 0;
  conflictStyle: "merge" | "diff3" | "zdiff3" = "merge";

  constructor(opt: { bare?: boolean; branch?: string; user?: { name: string; email: string }; start?: number } = {}) {
    this.bare = opt.bare ?? false;
    this.head = { ref: `refs/heads/${opt.branch ?? "main"}` };
    if (opt.user) this.user = opt.user;
    if (opt.start !== undefined) this.clock = opt.start;
  }

  // --------------------------------------------------------------------------------------------- objects
  private put<T extends GitObj>(o: T): T {
    if (!this.objects.has(o.id)) this.objects.set(o.id, o);
    return o;
  }
  writeBlob(data: string): string {
    if (data.length > SIM_LIMITS.fileChars)
      throw new GitError(`fatal: file is larger than the simulator limit of ${SIM_LIMITS.fileChars} characters`);
    const id = hashBlob(data);
    this.put({ type: "blob", id, data });
    return id;
  }
  blob(id: string): string {
    const o = this.objects.get(id);
    if (!o || o.type !== "blob") throw new GitError(`fatal: bad blob object ${id}`);
    return o.data;
  }
  commitObj(id: string): CommitObj {
    const o = this.objects.get(id);
    if (!o || o.type !== "commit") throw new GitError(`fatal: bad commit object ${id}`);
    return o;
  }
  isCommit(id: string): boolean {
    return this.objects.get(id)?.type === "commit";
  }
  writeTree(flat: ReadonlyMap<string, string>): string {
    const write = (items: [string, string][]): string => {
      const dirs = new Map<string, [string, string][]>();
      const entries: TreeEntry[] = [];
      for (const [path, id] of items) {
        const slash = path.indexOf("/");
        if (slash < 0) entries.push({ name: path, mode: "100644", id });
        else {
          const d = path.slice(0, slash);
          if (!dirs.has(d)) dirs.set(d, []);
          dirs.get(d)!.push([path.slice(slash + 1), id]);
        }
      }
      for (const [d, sub] of dirs) entries.push({ name: d, mode: "40000", id: write(sub) });
      const id = hashObject("tree", treeBody(entries));
      this.put({ type: "tree", id, entries });
      return id;
    };
    return write([...flat]);
  }
  /** Flat path -> blob id map of a tree (cached; trees are immutable). */
  flatten(treeId: string): Map<string, string> {
    const hit = this.flat.get(treeId);
    if (hit) return hit;
    const out = new Map<string, string>();
    const walk = (id: string, prefix: string) => {
      const t = this.objects.get(id);
      if (!t || t.type !== "tree") throw new GitError(`fatal: bad tree object ${id}`);
      for (const e of t.entries) {
        if (e.mode === "40000") walk(e.id, `${prefix}${e.name}/`);
        else out.set(`${prefix}${e.name}`, e.id);
      }
    };
    walk(treeId, "");
    this.flat.set(treeId, out);
    return out;
  }
  treeOf(commitId: string | null): Map<string, string> {
    return commitId ? this.flatten(this.commitObj(commitId).tree) : new Map();
  }
  sig(time = this.clock, who = this.user): Sig {
    return { name: who.name, email: who.email, time, tz: "+0000" };
  }
  writeCommit(tree: string, parents: string[], message: string, author?: Sig, committer?: Sig): string {
    if (this.commitCount >= SIM_LIMITS.commits) throw new GitError(`fatal: the simulator keeps at most ${SIM_LIMITS.commits} commits`);
    const c = {
      type: "commit" as const,
      tree,
      parents,
      author: author ?? this.sig(),
      committer: committer ?? this.sig(),
      message: withNl(message),
    };
    const id = hashObject("commit", enc.encode(commitBody(c)));
    if (!this.objects.has(id)) this.commitCount += 1;
    this.put({ ...c, id });
    return id;
  }
  tick(): void {
    this.clock += 60;
  }

  // --------------------------------------------------------------------------------------------- refs and reflog
  currentBranch(): string | null {
    return "ref" in this.head ? this.head.ref.replace(/^refs\/heads\//, "") : null;
  }
  headId(): string | null {
    if ("id" in this.head) return this.head.id;
    return this.refs.get(this.head.ref) ?? null;
  }
  private log(ref: string, old: string | null, id: string, msg: string): void {
    const l = this.reflogs.get(ref) ?? [];
    l.push({ old: old ?? "0".repeat(40), new: id, msg, time: this.clock });
    this.reflogs.set(ref, l);
  }
  /** Moves a ref (and HEAD's reflog when HEAD points at it) and writes reflog lines. */
  updateRef(ref: string, id: string, msg: string): void {
    const old = this.refs.get(ref) ?? null;
    if (!ref.startsWith("refs/stash") && this.refs.size >= SIM_LIMITS.refs && old === null)
      throw new GitError("fatal: too many refs for the simulator");
    this.refs.set(ref, id);
    this.log(ref, old, id, msg);
    if ("ref" in this.head && this.head.ref === ref) this.log("HEAD", old, id, msg);
  }
  moveHead(id: string, msg: string): void {
    if ("ref" in this.head) this.updateRef(this.head.ref, id, msg);
    else {
      const old = this.head.id;
      this.head = { id };
      this.log("HEAD", old, id, msg);
    }
  }
  /** Points HEAD at a branch or a commit and writes the HEAD reflog line. */
  setHead(target: { ref: string } | { id: string }, msg: string): void {
    const old = this.headId();
    this.head = target;
    const now = this.headId();
    if (now) this.log("HEAD", old, now, msg);
  }
  deleteRef(ref: string): void {
    this.refs.delete(ref);
    this.reflogs.delete(ref);
  }
  branches(): string[] {
    return [...this.refs.keys()]
      .filter((r) => r.startsWith("refs/heads/"))
      .map((r) => r.slice(11))
      .sort();
  }
  tags(): string[] {
    return [...this.refs.keys()]
      .filter((r) => r.startsWith("refs/tags/"))
      .map((r) => r.slice(10))
      .sort();
  }
  reflog(ref = "HEAD"): ReflogEntry[] {
    const key = ref === "HEAD" ? "HEAD" : ref.startsWith("refs/") ? ref : `refs/heads/${ref}`;
    return [...(this.reflogs.get(key) ?? [])].reverse();
  }

  // --------------------------------------------------------------------------------------------- revisions
  peel(id: string): string {
    let cur = id;
    for (let i = 0; i < 8; i += 1) {
      const o = this.objects.get(cur);
      if (!o) throw new GitError(`fatal: bad object ${id}`);
      if (o.type === "tag") cur = o.object;
      else return cur;
    }
    return cur;
  }
  private lookupName(name: string): string | null {
    if (name === "HEAD" || name === "@") return this.headId();
    for (const c of [
      name,
      `refs/${name}`,
      `refs/tags/${name}`,
      `refs/heads/${name}`,
      `refs/remotes/${name}`,
      `refs/remotes/${name}/HEAD`,
    ]) {
      const v = this.refs.get(c);
      if (v) return v;
    }
    if (/^[0-9a-f]{4,40}$/i.test(name)) {
      const low = name.toLowerCase();
      const hits = [...this.objects.keys()].filter(
        (k) => k.startsWith(low) && this.objects.get(k)!.type !== "blob" && this.objects.get(k)!.type !== "tree",
      );
      if (hits.length === 1) return hits[0];
      if (hits.length > 1) throw new GitError(`error: short object ID ${name} is ambiguous`);
    }
    return null;
  }
  /** Resolves a revision expression: names, abbreviated ids, `X~n`, `X^n`, `X^{}`, `<ref>@{n}`. */
  resolve(rev: string): string {
    const bad = (): never => {
      throw new GitError(`fatal: ambiguous argument '${rev}': unknown revision or path not in the working tree.`);
    };
    const m = /^(.*?)((?:[~^](?:\d+|\{\})?)*)$/.exec(rev);
    if (!m || rev === "") return bad();
    let base = m[1];
    const suffix = m[2];
    let id: string | null;
    const rl = /^(.*)@\{(\d+)\}$/.exec(base);
    if (rl) {
      const ref = rl[1] === "" || rl[1] === "HEAD" ? "HEAD" : rl[1] === "stash" ? "refs/stash" : rl[1];
      if (ref === "refs/stash") {
        const s = this.stashes[this.stashes.length - 1 - Number(rl[2])];
        id = s ? s.commit : null;
      } else {
        const l = this.reflog(ref);
        id = l[Number(rl[2])]?.new ?? null;
      }
    } else {
      if (base === "" && suffix) base = "HEAD";
      id = this.lookupName(base);
    }
    if (!id) return bad();
    let cur: string = this.peel(id);
    const re = /([~^])(\d*|\{\})/g;
    let s: RegExpExecArray | null;
    while ((s = re.exec(suffix)) !== null) {
      if (s[0] === "") break;
      if (s[2] === "{}") continue;
      const n = s[2] === "" ? 1 : Number(s[2]);
      if (s[1] === "~") {
        for (let i = 0; i < n; i += 1) {
          const p: string | undefined = this.commitObj(cur).parents[0];
          if (!p) return bad();
          cur = p;
        }
      } else if (n > 0) {
        const p: string | undefined = this.commitObj(cur).parents[n - 1];
        if (!p) return bad();
        cur = p;
      }
    }
    if (!this.objects.has(cur)) return bad();
    return cur;
  }
  tryResolve(rev: string): string | null {
    try {
      return this.resolve(rev);
    } catch {
      return null;
    }
  }

  // --------------------------------------------------------------------------------------------- graph
  ancestors(id: string, firstParent = false): Set<string> {
    const seen = new Set<string>();
    const stack = [id];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (seen.has(cur)) continue;
      seen.add(cur);
      const ps = this.commitObj(cur).parents;
      for (const p of firstParent ? ps.slice(0, 1) : ps) stack.push(p);
    }
    return seen;
  }
  isAncestor(a: string, b: string): boolean {
    return this.ancestors(b).has(a);
  }
  /** Best common ancestors (git merge-base --all): common ancestors that are not ancestors of another common ancestor. */
  mergeBases(a: string, b: string): string[] {
    const aa = this.ancestors(a);
    const common = [...this.ancestors(b)].filter((x) => aa.has(x));
    const cs = new Set(common);
    const covered = new Set<string>();
    for (const c of common) for (const p of this.commitObj(c).parents) for (const x of this.ancestors(p)) covered.add(x);
    const best = common.filter((c) => !covered.has(c) && cs.has(c));
    return best.sort((x, y) => this.commitObj(y).committer.time - this.commitObj(x).committer.time || (x < y ? -1 : 1));
  }
  /** Commits reachable from `include` and not from any of `exclude`, newest first (git log order: by date, children before parents). */
  listCommits(include: string[], exclude: string[] = [], opt: { firstParent?: boolean; max?: number; noMerges?: boolean } = {}): string[] {
    const hidden = new Set<string>();
    for (const e of exclude) for (const x of this.ancestors(e)) hidden.add(x);
    const order = new Map<string, number>();
    let n = 0;
    const seen = new Set<string>();
    const queue: string[] = [];
    const push = (id: string) => {
      if (!seen.has(id) && !hidden.has(id)) {
        seen.add(id);
        order.set(id, n);
        n += 1;
        queue.push(id);
      }
    };
    include.forEach(push);
    const out: string[] = [];
    while (queue.length > 0) {
      let bi = 0;
      for (let i = 1; i < queue.length; i += 1) {
        const a = this.commitObj(queue[i]);
        const b = this.commitObj(queue[bi]);
        if (a.committer.time > b.committer.time || (a.committer.time === b.committer.time && order.get(queue[i])! > order.get(queue[bi])!))
          bi = i;
      }
      const id = queue.splice(bi, 1)[0];
      const c = this.commitObj(id);
      if (!(opt.noMerges && c.parents.length > 1)) out.push(id);
      if (opt.max !== undefined && out.length >= opt.max) break;
      for (const p of opt.firstParent ? c.parents.slice(0, 1) : c.parents) push(p);
    }
    return out;
  }

  // --------------------------------------------------------------------------------------------- diff
  changes(a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): FileChange[] {
    const out: FileChange[] = [];
    const paths = [...new Set([...a.keys(), ...b.keys()])].sort();
    for (const p of paths) {
      const x = a.get(p);
      const y = b.get(p);
      if (x === y) continue;
      out.push({ path: p, status: x === undefined ? "A" : y === undefined ? "D" : "M", oldId: x, newId: y });
    }
    return out;
  }
  /** `git diff` style patch text for a list of changes. */
  patchText(changes: readonly FileChange[], context = 3): string {
    const parts: string[] = [];
    for (const c of changes) {
      const oldText = c.oldId ? this.blob(c.oldId) : "";
      const newText = c.newId ? this.blob(c.newId) : "";
      const A = splitLines(oldText);
      const B = splitLines(newText);
      parts.push(`diff --git a/${c.path} b/${c.path}`);
      if (c.status === "A") parts.push("new file mode 100644");
      if (c.status === "D") parts.push("deleted file mode 100644");
      const oid = c.oldId ? short(c.oldId) : "0000000";
      const nid = c.newId ? short(c.newId) : "0000000";
      parts.push(
        c.status === "M" ? `index ${oid}..${nid} 100644` : `index ${oid}..${nid}${c.status === "A" ? "" : " 100644"}`.replace(/ $/, ""),
      );
      parts.push(c.status === "A" ? "--- /dev/null" : `--- a/${c.path}`, c.status === "D" ? "+++ /dev/null" : `+++ b/${c.path}`);
      const edits = diffLines(A.lines, B.lines);
      for (const h of toHunks(A.lines, B.lines, edits, context)) {
        parts.push(hunkHeader(h));
        for (const l of h.lines) parts.push(`${l.op}${l.text}`);
        const last = h.lines[h.lines.length - 1];
        const oldEnd = h.oldStart + h.oldLines - 1 === A.lines.length && !A.eol && A.lines.length > 0;
        const newEnd = h.newStart + h.newLines - 1 === B.lines.length && !B.eol && B.lines.length > 0;
        if (last && ((last.op !== "+" && oldEnd) || (last.op !== "-" && newEnd))) parts.push("\\ No newline at end of file");
      }
    }
    return parts.join("\n");
  }

  // --------------------------------------------------------------------------------------------- working tree
  writeFile(path: string, content: string): void {
    const p = cleanPath(path);
    if (!this.work.has(p) && this.work.size >= SIM_LIMITS.files)
      throw new GitError(`fatal: the simulator keeps at most ${SIM_LIMITS.files} files`);
    if (content.length > SIM_LIMITS.fileChars)
      throw new GitError(`fatal: file is larger than the simulator limit of ${SIM_LIMITS.fileChars} characters`);
    this.work.set(p, content);
  }
  removeFile(path: string): void {
    const p = cleanPath(path);
    if (!this.work.delete(p)) throw new GitError(`rm: ${p}: No such file or directory`);
  }
  /** git add: paths or directories ("." is everything). Removed files are staged as deletions. */
  add(paths: readonly string[]): void {
    for (const raw of paths) {
      const p = raw === "." || raw === "-A" ? "." : cleanPath(raw);
      const hit = (f: string) => p === "." || f === p || f.startsWith(`${p}/`);
      let matched = false;
      for (const [f, data] of this.work) {
        if (!hit(f)) continue;
        matched = true;
        this.index.set(f, this.writeBlob(data));
        this.conflicts.delete(f);
      }
      for (const f of [...this.index.keys()]) {
        if (hit(f) && !this.work.has(f)) {
          matched = true;
          this.index.delete(f);
          this.conflicts.delete(f);
        }
      }
      for (const f of [...this.conflicts.keys()]) {
        if (hit(f) && !this.work.has(f)) {
          matched = true;
          this.conflicts.delete(f);
        }
      }
      if (!matched) throw new GitError(`fatal: pathspec '${raw}' did not match any files`);
    }
  }
  /** git rm: removes from the index and the working tree. */
  rm(path: string): void {
    const p = cleanPath(path);
    if (!this.index.has(p)) throw new GitError(`fatal: pathspec '${path}' did not match any files`);
    this.index.delete(p);
    this.work.delete(p);
  }
  /** Unstages paths (git restore --staged): index entry goes back to HEAD. */
  unstage(paths: readonly string[]): void {
    const head = this.treeOf(this.headId());
    for (const raw of paths) {
      const p = raw === "." ? "." : cleanPath(raw);
      const hit = (f: string) => p === "." || f === p || f.startsWith(`${p}/`);
      for (const f of new Set([...head.keys(), ...this.index.keys()])) {
        if (!hit(f)) continue;
        const h = head.get(f);
        if (h) this.index.set(f, h);
        else this.index.delete(f);
      }
    }
  }
  /** git restore <paths>: working tree back to the index. */
  restore(paths: readonly string[], source?: string): void {
    const src = source ? this.treeOf(this.resolve(source)) : this.index;
    for (const raw of paths) {
      const p = raw === "." ? "." : cleanPath(raw);
      const hit = (f: string) => p === "." || f === p || f.startsWith(`${p}/`);
      let matched = false;
      for (const f of new Set([...src.keys(), ...this.work.keys()])) {
        if (!hit(f)) continue;
        const id = src.get(f);
        if (id) {
          this.work.set(f, this.blob(id));
          matched = true;
        } else if (source && this.work.has(f) && this.index.has(f)) {
          this.work.delete(f);
          matched = true;
        }
      }
      if (!matched) throw new GitError(`error: pathspec '${raw}' did not match any file(s) known to git`);
    }
  }
  /** Working-tree files that are not in the index (untracked). */
  untracked(): string[] {
    return [...this.work.keys()].filter((f) => !this.index.has(f) && !this.conflicts.has(f)).sort();
  }
  status(): {
    staged: FileChange[];
    unstaged: FileChange[];
    untracked: string[];
    conflicted: string[];
  } {
    const head = this.treeOf(this.headId());
    const staged = this.changes(head, this.index);
    const workFlat = new Map<string, string>();
    for (const f of this.index.keys()) {
      const d = this.work.get(f);
      if (d !== undefined) workFlat.set(f, hashBlob(d));
    }
    const unstaged = this.changes(this.index, workFlat).map((c) => ({ ...c, newId: c.newId }));
    return { staged, unstaged, untracked: this.untracked(), conflicted: [...this.conflicts.keys()].sort() };
  }
  isDirty(): boolean {
    const s = this.status();
    return s.staged.length > 0 || s.unstaged.length > 0 || s.conflicted.length > 0;
  }

  // --------------------------------------------------------------------------------------------- commit
  commit(message: string, opt: { all?: boolean; amend?: boolean; allowEmpty?: boolean; author?: Sig; reflog?: string } = {}): string {
    if (this.conflicts.size > 0) throw new GitError("error: Committing is not possible because you have unmerged files.");
    if (this.seq && (this.seq.kind === "rebase" || this.seq.kind === "cherry-pick" || this.seq.kind === "revert")) {
      throw new GitError(`error: a ${this.seq.kind} is in progress; use its --continue, --skip or --abort`);
    }
    if (opt.all) {
      for (const f of this.index.keys()) {
        const d = this.work.get(f);
        if (d === undefined) this.index.delete(f);
        else this.index.set(f, this.writeBlob(d));
      }
    }
    if (!message.trim()) throw new GitError("Aborting commit due to empty commit message.");
    const headId = this.headId();
    const merging = this.seq?.kind === "merge" ? this.seq : null;
    const parents: string[] = [];
    let author = opt.author;
    let reflogMsg: string;
    if (opt.amend) {
      if (!headId) throw new GitError("fatal: You have nothing to amend.");
      const prev = this.commitObj(headId);
      parents.push(...prev.parents);
      author = author ?? prev.author;
      reflogMsg = `commit (amend): ${subject(message)}`;
    } else {
      if (headId) parents.push(headId);
      reflogMsg = headId ? `commit: ${subject(message)}` : `commit (initial): ${subject(message)}`;
    }
    if (merging?.head) {
      parents.push(merging.head);
      reflogMsg = `commit (merge): ${subject(message)}`;
    }
    if (opt.reflog) reflogMsg = opt.reflog;
    const tree = this.writeTree(this.index);
    const headTree = headId ? this.commitObj(headId).tree : null;
    const baseTree = opt.amend && headId ? this.commitObj(headId).tree : headTree;
    if (!opt.allowEmpty && !merging && tree === baseTree && !opt.amend) throw new GitError("nothing to commit, working tree clean");
    this.tick();
    const id = this.writeCommit(tree, parents, message, author, undefined);
    this.moveHead(id, reflogMsg);
    if (merging) this.seq = null;
    return id;
  }

  // --------------------------------------------------------------------------------------------- branches, tags
  createBranch(name: string, start?: string): string {
    checkRefName(name);
    if (this.refs.has(`refs/heads/${name}`)) throw new GitError(`fatal: a branch named '${name}' already exists`);
    const id = start ? this.peel(this.resolve(start)) : this.headId();
    if (!id) throw new GitError("fatal: not a valid object name: 'HEAD' (no commits yet)");
    this.refs.set(`refs/heads/${name}`, id);
    this.log(`refs/heads/${name}`, null, id, `branch: Created from ${start ?? "HEAD"}`);
    return id;
  }
  deleteBranch(name: string, force = false): void {
    const ref = `refs/heads/${name}`;
    const id = this.refs.get(ref);
    if (!id) throw new GitError(`error: branch '${name}' not found`);
    if (this.currentBranch() === name) throw new GitError(`error: cannot delete branch '${name}' used by worktree`);
    if (!force) {
      const base = this.headId();
      if (base && !this.isAncestor(id, base)) throw new GitError(`error: the branch '${name}' is not fully merged`);
    }
    this.deleteRef(ref);
    this.upstream.delete(name);
  }
  renameBranch(from: string, to: string): void {
    checkRefName(to);
    const id = this.refs.get(`refs/heads/${from}`);
    if (!id) throw new GitError(`error: branch '${from}' not found`);
    if (this.refs.has(`refs/heads/${to}`)) throw new GitError(`fatal: a branch named '${to}' already exists`);
    this.refs.delete(`refs/heads/${from}`);
    const log = this.reflogs.get(`refs/heads/${from}`) ?? [];
    this.reflogs.delete(`refs/heads/${from}`);
    this.refs.set(`refs/heads/${to}`, id);
    this.reflogs.set(`refs/heads/${to}`, log);
    if (this.currentBranch() === from) this.head = { ref: `refs/heads/${to}` };
    const up = this.upstream.get(from);
    if (up) {
      this.upstream.delete(from);
      this.upstream.set(to, up);
    }
  }
  tag(name: string, rev?: string, message?: string): string {
    checkRefName(name);
    if (this.refs.has(`refs/tags/${name}`)) throw new GitError(`fatal: tag '${name}' already exists`);
    const id = rev ? this.resolve(rev) : this.headId();
    if (!id) throw new GitError("fatal: Failed to resolve 'HEAD' as a valid ref.");
    if (message === undefined) {
      this.refs.set(`refs/tags/${name}`, id);
      return id;
    }
    this.tick();
    const t = { type: "tag" as const, object: id, objType: "commit", tag: name, tagger: this.sig(), message: withNl(message) };
    const body = `object ${id}\ntype commit\ntag ${name}\ntagger ${sigText(t.tagger)}\n\n${t.message}`;
    const tid = hashObject("tag", enc.encode(body));
    this.put({ ...t, id: tid });
    this.refs.set(`refs/tags/${name}`, tid);
    return tid;
  }
  deleteTag(name: string): void {
    if (!this.refs.delete(`refs/tags/${name}`)) throw new GitError(`error: tag '${name}' not found.`);
  }

  // --------------------------------------------------------------------------------------------- checkout and reset
  /** Updates index and working tree from `from` to `to` for the paths that differ; refuses when local changes would be lost. */
  transition(from: ReadonlyMap<string, string>, to: ReadonlyMap<string, string>, force: boolean): void {
    const paths = new Set([...from.keys(), ...to.keys()]);
    const blocked: string[] = [];
    const untrackedBlock: string[] = [];
    for (const p of paths) {
      const f = from.get(p);
      const t = to.get(p);
      if (f === t) continue;
      if (force) continue;
      const idx = this.index.get(p);
      const w = this.work.get(p);
      if (f === undefined) {
        if (w !== undefined && idx === undefined) untrackedBlock.push(p);
        else if (idx !== undefined && idx !== t) blocked.push(p);
        continue;
      }
      const workId = w === undefined ? undefined : hashBlob(w);
      if (idx !== f || workId !== f) blocked.push(p);
    }
    if (blocked.length > 0)
      throw new GitError(
        `error: Your local changes to the following files would be overwritten by checkout:\n${blocked.map((p) => `\t${p}`).join("\n")}\nPlease commit your changes or stash them before you switch branches.\nAborting`,
      );
    if (untrackedBlock.length > 0)
      throw new GitError(
        `error: The following untracked working tree files would be overwritten by checkout:\n${untrackedBlock.map((p) => `\t${p}`).join("\n")}\nPlease move or remove them before you switch branches.\nAborting`,
      );
    for (const p of paths) {
      const f = from.get(p);
      const t = to.get(p);
      if (f === t) continue;
      if (t === undefined) {
        this.index.delete(p);
        this.work.delete(p);
      } else {
        this.index.set(p, t);
        this.work.set(p, this.blob(t));
      }
    }
    if (force) for (const c of this.conflicts.keys()) this.conflicts.delete(c);
  }
  /** git switch / checkout <branch|commit>. */
  checkout(target: string, opt: { create?: boolean; detach?: boolean; force?: boolean; startPoint?: string } = {}): void {
    if (this.seq && this.seq.kind !== "merge") throw new GitError(`fatal: a ${this.seq.kind} is in progress`);
    const from = this.headId();
    const fromName = this.currentBranch() ?? short(from ?? "");
    if (opt.create) {
      if (!from && !opt.startPoint) {
        checkRefName(target);
        if (this.refs.has(`refs/heads/${target}`)) throw new GitError(`fatal: a branch named '${target}' already exists`);
        this.setHead({ ref: `refs/heads/${target}` }, `checkout: moving from ${fromName} to ${target}`);
        return;
      }
      const id = this.createBranch(target, opt.startPoint);
      this.transition(this.treeOf(from), this.treeOf(id), opt.force ?? false);
      this.setHead({ ref: `refs/heads/${target}` }, `checkout: moving from ${fromName} to ${target}`);
      return;
    }
    const ref = `refs/heads/${target}`;
    const isBranch = this.refs.has(ref);
    if (!isBranch && !opt.detach && !this.tryResolve(target)) {
      const remote = [...this.refs.keys()].filter((r) => r.startsWith("refs/remotes/") && r.endsWith(`/${target}`));
      if (remote.length === 1) {
        const rid = this.refs.get(remote[0])!;
        this.refs.set(ref, rid);
        this.log(ref, null, rid, `branch: Created from ${remote[0].slice(13)}`);
        this.upstream.set(target, remote[0].slice(13));
        this.transition(this.treeOf(from), this.treeOf(rid), opt.force ?? false);
        this.setHead({ ref }, `checkout: moving from ${fromName} to ${target}`);
        return;
      }
      throw new GitError(`error: pathspec '${target}' did not match any file(s) known to git`);
    }
    const id = isBranch && !opt.detach ? this.refs.get(ref)! : this.peel(this.resolve(target));
    this.transition(this.treeOf(from), this.treeOf(id), opt.force ?? false);
    if (isBranch && !opt.detach) this.setHead({ ref }, `checkout: moving from ${fromName} to ${target}`);
    else this.setHead({ id }, `checkout: moving from ${fromName} to ${target.length === 40 ? short(target) : target}`);
    if (this.seq?.kind === "merge") this.seq = null;
  }
  reset(rev: string, mode: "soft" | "mixed" | "hard" | "keep" | "merge" = "mixed"): string {
    const id = this.peel(this.resolve(rev));
    const hid = this.headId();
    if (!hid && mode !== "hard") throw new GitError("fatal: Failed to resolve 'HEAD' as a valid ref.");
    const target = this.treeOf(id);
    if (mode === "keep" || mode === "merge") {
      const from = this.treeOf(hid);
      const dirty = [...new Set([...from.keys(), ...target.keys()])].filter(
        (p) =>
          from.get(p) !== target.get(p) &&
          (this.index.get(p) !== from.get(p) || (this.work.get(p) !== undefined && hashBlob(this.work.get(p)!) !== from.get(p))),
      );
      if (dirty.length > 0) throw new GitError(`error: Entry '${dirty[0]}' not uptodate. Cannot update.`);
      this.transition(from, target, true);
    }
    if (mode === "mixed" || mode === "hard") {
      if (mode === "hard") {
        for (const p of new Set([...this.index.keys(), ...this.treeOf(hid).keys()])) if (!target.has(p)) this.work.delete(p);
        for (const [p, b] of target) this.work.set(p, this.blob(b));
        this.conflicts.clear();
        this.seq = null;
      }
      this.index = new Map(target);
      if (mode === "mixed") this.conflicts.clear();
    }
    this.moveHead(id, `reset: moving to ${rev}`);
    if (mode === "hard") this.untrackedKept.clear();
    if (mode !== "hard" && this.seq?.kind === "merge") this.seq = null;
    return id;
  }
  /** git clean -f (optionally -d): removes untracked files; `dryRun` only lists them. */
  clean(dryRun: boolean): string[] {
    const list = this.untracked();
    if (!dryRun) for (const f of list) this.work.delete(f);
    return list;
  }

  // --------------------------------------------------------------------------------------------- stash
  stashPush(message?: string, includeUntracked = false): string {
    const hid = this.headId();
    if (!hid) throw new GitError("You do not have the initial commit yet");
    const s = this.status();
    if (s.staged.length === 0 && s.unstaged.length === 0 && !(includeUntracked && s.untracked.length > 0))
      throw new GitError("No local changes to save");
    const branch = this.currentBranch() ?? "(no branch)";
    const hc = this.commitObj(hid);
    const label = message ? `On ${branch}: ${message}` : `WIP on ${branch}: ${short(hid)} ${subject(hc.message)}`;
    this.tick();
    const indexTree = this.writeTree(this.index);
    const indexCommit = this.writeCommit(indexTree, [hid], `index on ${branch}: ${short(hid)} ${subject(hc.message)}`);
    const wt = new Map<string, string>();
    for (const f of this.index.keys()) if (this.work.has(f)) wt.set(f, this.writeBlob(this.work.get(f)!));
    const parents = [hid, indexCommit];
    if (includeUntracked) {
      const ut = new Map<string, string>();
      for (const f of s.untracked) ut.set(f, this.writeBlob(this.work.get(f)!));
      const uc = this.writeCommit(this.writeTree(ut), [], `untracked files on ${branch}: ${short(hid)} ${subject(hc.message)}`);
      parents.push(uc);
    }
    const id = this.writeCommit(this.writeTree(wt), parents, label);
    this.stashes.push({ commit: id });
    this.log("refs/stash", null, id, label);
    this.refs.set("refs/stash", id);
    this.reset("HEAD", "hard");
    // reset moved HEAD to itself and logged it; drop that noise from the reflog
    const hl = this.reflogs.get("HEAD");
    if (hl) hl.pop();
    if (includeUntracked) for (const f of s.untracked) this.work.delete(f);
    return label;
  }
  stashList(): string[] {
    return [...this.stashes].reverse().map((s, i) => `stash@{${i}}: ${this.commitObj(s.commit).message.trimEnd()}`);
  }
  stashDrop(n = 0): string {
    const at = this.stashes.length - 1 - n;
    if (at < 0 || at >= this.stashes.length) throw new GitError(`error: stash@{${n}} is not a valid reference`);
    const [d] = this.stashes.splice(at, 1);
    if (this.stashes.length > 0) this.refs.set("refs/stash", this.stashes[this.stashes.length - 1].commit);
    else this.refs.delete("refs/stash");
    return d.commit;
  }

  // --------------------------------------------------------------------------------------------- copies
  snapshot(): Repo {
    const r = new Repo({ bare: this.bare, user: { ...this.user } });
    r.objects = new Map(this.objects);
    r.refs = new Map(this.refs);
    r.head = { ...this.head };
    r.index = new Map(this.index);
    r.work = new Map(this.work);
    r.conflicts = new Map([...this.conflicts].map(([k, v]) => [k, { ...v }]));
    r.reflogs = new Map([...this.reflogs].map(([k, v]) => [k, v.map((e) => ({ ...e }))]));
    r.stashes = this.stashes.map((s) => ({ ...s }));
    r.seq = this.seq ? structuredClone(this.seq) : null;
    r.upstream = new Map(this.upstream);
    r.clock = this.clock;
    r.commitCount = this.commitCount;
    r.conflictStyle = this.conflictStyle;
    r.remotes = new Map([...this.remotes].map(([k, v]) => [k, { url: v.url, repo: v.repo === this ? r : v.repo.snapshot() }]));
    return r;
  }
}

export function cleanPath(p: string): string {
  const s = p.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+/g, "/").replace(/\/$/, "");
  if (!s || s.startsWith("/") || s.split("/").some((x) => x === ".." || x === "." || x === ".git") || s.includes("\0"))
    throw new GitError(`fatal: invalid path '${p}'`);
  return s;
}

/** Rules of `git check-ref-format --branch` that matter for a branch or tag name. */
export function checkRefName(name: string): void {
  const bad =
    name === "" ||
    name === "@" ||
    name.startsWith("-") ||
    name.startsWith("/") ||
    name.endsWith("/") ||
    name.endsWith(".") ||
    name.endsWith(".lock") ||
    name.includes("..") ||
    name.includes("//") ||
    name.includes("@{") ||
    /[\x00-\x20\x7f~^:?*[\\]/.test(name) ||
    name.split("/").some((c) => c.startsWith(".") || c.endsWith(".lock"));
  if (bad) throw new GitError(`fatal: '${name}' is not a valid branch name`);
}
