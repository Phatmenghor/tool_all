/* Text renderers for the simulator: status, log and a lane based ASCII graph (an approximation of `git log --graph`). */
import { short, subject, type FileChange, type Repo } from "./b-sim";
import { aheadBehind } from "./b-sim-remote";

export const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? "" : "s"}`;

const label = (c: FileChange, staged: boolean): string => {
  const names = { A: "new file", M: "modified", D: "deleted" } as const;
  return `\t${(names[c.status] + ":").padEnd(12)}${c.path}${staged ? "" : ""}`;
};

export function statusLong(repo: Repo): string[] {
  const s = repo.status();
  const out: string[] = [];
  const b = repo.currentBranch();
  out.push(b ? `On branch ${b}` : `HEAD detached at ${short(repo.headId() ?? "")}`);
  if (b) {
    const ab = aheadBehind(repo, b);
    if (ab.upstream) {
      if (ab.ahead && ab.behind)
        out.push(
          `Your branch and '${ab.upstream}' have diverged,`,
          `and have ${ab.ahead} and ${ab.behind} different commits each, respectively.`,
        );
      else if (ab.ahead) out.push(`Your branch is ahead of '${ab.upstream}' by ${plural(ab.ahead, "commit")}.`);
      else if (ab.behind) out.push(`Your branch is behind '${ab.upstream}' by ${plural(ab.behind, "commit")}, and can be fast-forwarded.`);
      else out.push(`Your branch is up to date with '${ab.upstream}'.`);
    }
  }
  if (!repo.headId()) out.push("", "No commits yet");
  if (repo.seq) out.push("", `You are in the middle of a ${repo.seq.kind}.`);
  if (s.conflicted.length > 0) {
    out.push("", "Unmerged paths:", '  (use "git add <file>..." to mark resolution)');
    for (const p of s.conflicted) out.push(`\tboth modified:   ${p}`);
  }
  if (s.staged.length > 0) {
    out.push("", "Changes to be committed:", '  (use "git restore --staged <file>..." to unstage)');
    for (const c of s.staged) out.push(label(c, true));
  }
  if (s.unstaged.length > 0) {
    out.push("", "Changes not staged for commit:", '  (use "git add <file>..." to update what will be committed)');
    for (const c of s.unstaged) out.push(label(c, false));
  }
  if (s.untracked.length > 0) {
    out.push("", "Untracked files:", '  (use "git add <file>..." to include in what will be committed)');
    for (const p of s.untracked) out.push(`\t${p}`);
  }
  if (!repo.isDirty() && s.untracked.length === 0)
    out.push(repo.headId() ? "nothing to commit, working tree clean" : 'nothing to commit (create/copy files and use "git add" to track)');
  return out;
}

export function statusShort(repo: Repo): string[] {
  const s = repo.status();
  const rows = new Map<string, [string, string]>();
  for (const c of s.staged) rows.set(c.path, [c.status, " "]);
  for (const c of s.unstaged) rows.set(c.path, [rows.get(c.path)?.[0] ?? " ", c.status]);
  for (const p of s.conflicted) rows.set(p, ["U", "U"]);
  const out = [...rows].sort(([a], [b]) => (a < b ? -1 : 1)).map(([p, [x, y]]) => `${x}${y} ${p}`);
  return [...out, ...s.untracked.map((p) => `?? ${p}`)];
}

/** Decorations of a commit id: (HEAD -> main, tag: v1, origin/main). */
export function decorations(repo: Repo): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const add = (id: string, text: string) => map.set(id, [...(map.get(id) ?? []), text]);
  const headId = repo.headId();
  const cur = repo.currentBranch();
  for (const [ref, id0] of [...repo.refs].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (ref === "refs/stash") continue;
    const id = ref.startsWith("refs/tags/") ? repo.peel(id0) : id0;
    if (ref.startsWith("refs/heads/")) {
      const n = ref.slice(11);
      add(id, n === cur ? `HEAD -> ${n}` : n);
    } else if (ref.startsWith("refs/tags/")) add(id, `tag: ${ref.slice(10)}`);
    else if (ref.startsWith("refs/remotes/")) add(id, ref.slice(13));
  }
  if (headId && !cur) add(headId, "HEAD");
  for (const list of map.values()) list.sort((a, b) => (a.startsWith("HEAD") ? -1 : b.startsWith("HEAD") ? 1 : 0));
  return map;
}

export interface LogOptions {
  oneline?: boolean;
  graph?: boolean;
  all?: boolean;
  max?: number;
  revs?: string[];
  firstParent?: boolean;
}

/** Commit ids the log options select, newest first. */
export function selectLog(repo: Repo, o: LogOptions): string[] {
  const include: string[] = [];
  const exclude: string[] = [];
  for (const r of o.revs ?? []) {
    const dots = /^(.*)\.\.(.*)$/.exec(r);
    if (dots) {
      if (dots[1]) exclude.push(repo.resolve(dots[1]));
      include.push(repo.resolve(dots[2] || "HEAD"));
    } else if (r.startsWith("^")) exclude.push(repo.resolve(r.slice(1)));
    else include.push(repo.peel(repo.resolve(r)));
  }
  if (o.all) for (const [ref, id] of repo.refs) if (ref !== "refs/stash") include.push(repo.peel(id));
  if (include.length === 0) {
    const h = repo.headId();
    if (!h) return [];
    include.push(h);
  }
  return repo.listCommits(include, exclude, { firstParent: o.firstParent, max: o.max });
}

export function logLines(repo: Repo, o: LogOptions): string[] {
  if (!repo.headId() && !o.all && (o.revs ?? []).length === 0) return ["fatal: your current branch does not have any commits yet"];
  const ids = selectLog(repo, o);
  const deco = decorations(repo);
  const fmtDeco = (id: string) => (deco.get(id) ? ` (${deco.get(id)!.join(", ")})` : "");
  if (o.graph) return graphLines(repo, ids, o.oneline ?? true, fmtDeco);
  if (o.oneline) return ids.map((id) => `${short(id)}${fmtDeco(id)} ${subject(repo.commitObj(id).message)}`);
  const out: string[] = [];
  for (const id of ids) {
    const c = repo.commitObj(id);
    if (out.length) out.push("");
    out.push(`commit ${id}${fmtDeco(id)}`);
    if (c.parents.length > 1) out.push(`Merge: ${c.parents.map((p) => short(p)).join(" ")}`);
    out.push(`Author: ${c.author.name} <${c.author.email}>`, `Date:   ${new Date(c.author.time * 1000).toISOString()}`, "");
    for (const l of c.message.trimEnd().split("\n")) out.push(`    ${l}`);
  }
  return out;
}

/** Lane based graph: `*` for the commit, `|` for lanes that continue, `\` and `/` where lanes merge or fork. */
export function graphLines(repo: Repo, ids: readonly string[], oneline: boolean, fmtDeco: (id: string) => string): string[] {
  const out: string[] = [];
  let lanes: (string | null)[] = [];
  for (const id of ids) {
    const c = repo.commitObj(id);
    let col = lanes.indexOf(id);
    if (col < 0) {
      col = lanes.indexOf(null);
      if (col < 0) {
        lanes.push(id);
        col = lanes.length - 1;
      } else lanes[col] = id;
    }
    const dupes = lanes.map((l, i) => (l === id && i !== col ? i : -1)).filter((i) => i >= 0);
    const row = lanes.map((l, i) => (i === col ? "*" : l ? "|" : " ")).join(" ");
    const text = oneline ? `${short(id)}${fmtDeco(id)} ${subject(c.message)}` : `commit ${id}${fmtDeco(id)}`;
    out.push(`${row} ${text}`.replace(/\s+$/, ""));
    // lanes that also pointed to this commit join this column
    for (const d of dupes) lanes[d] = null;
    if (dupes.length > 0)
      out.push(
        lanes
          .map((l, i) => (i === col ? "|" : dupes.includes(i) ? "/" : l ? "|" : " "))
          .join(" ")
          .replace(/\s+$/, ""),
      );
    // assign parents
    const [first, ...rest] = c.parents;
    lanes[col] = first ?? null;
    if (first && lanes.some((l, i) => l === first && i !== col)) {
      const other = lanes.findIndex((l, i) => l === first && i !== col);
      lanes[col] = null;
      void other;
    }
    for (const p of rest) {
      if (lanes.includes(p)) continue;
      let free = lanes.indexOf(null);
      if (free < 0) {
        lanes.push(p);
        free = lanes.length - 1;
      } else lanes[free] = p;
      out.push(
        lanes
          .map((l, i) => (i === col ? "|" : i === free ? "\\" : l ? "|" : " "))
          .join(" ")
          .replace(/\s+$/, ""),
      );
    }
    while (lanes.length > 0 && lanes[lanes.length - 1] === null) lanes = lanes.slice(0, -1);
  }
  return out;
}
