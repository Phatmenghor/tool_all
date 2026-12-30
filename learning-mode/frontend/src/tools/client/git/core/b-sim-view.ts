/* Scenario presets and report builders for the simulation and visualization tools. Everything runs in the in-memory simulator: no real repository, file system or network is touched. */
import { fail } from "./errors";
import { asciiGraph, type GNode } from "./b-graph";
import { Sim, SIM_SCRIPT_LIMIT, type RunResult } from "./b-sim-cmd";
import { DEMO_CONFLICT, DEMO_DIVERGED, DEMO_REBASE } from "./b-samples";
import { hashBlob, short, subject, type Repo } from "./b-sim";
import { decorations, selectLog, statusLong } from "./b-sim-render";

const LINEAR = `write README.md hello
git add .
git commit -m "Add readme"
write app.js console.log(1)
git add .
git commit -m "Add app"
write app.js console.log(2)
git commit -am "Update app"`;

const REMOTE = `@origin write README.md hello
@origin git add .
@origin git commit -m "Add readme"
@origin write app.js v1
@origin git add .
@origin git commit -m "Add app"
git clone origin local
@origin write server.js teammate work
@origin git add .
@origin git commit -m "Teammate adds server"
@local write app.js v2 from me
@local git commit -am "My app change"`;

const STASH = `${LINEAR}
write app.js work in progress
write notes.txt scratch`;

export const SCENARIOS = ["empty", "linear", "diverged", "conflict", "rebase", "remote", "dirty"] as const;
export type Scenario = (typeof SCENARIOS)[number];
const PRESETS: Record<Scenario, string> = {
  empty: "",
  linear: LINEAR,
  diverged: DEMO_DIVERGED,
  conflict: DEMO_CONFLICT,
  rebase: DEMO_REBASE,
  remote: REMOTE,
  dirty: STASH,
};
export const SCENARIO_NOTE: Record<Scenario, string> = {
  empty: "an empty repository",
  linear: "3 commits on main",
  diverged: "main and feature each have one new commit (can merge cleanly)",
  conflict: "main and feature edit the same line (merging conflicts)",
  rebase: "feature has 3 commits (one is fixup!) and main moved on",
  remote: "origin plus a clone named local; both have new commits (diverged)",
  dirty: "3 commits plus uncommitted edits and an untracked file",
};

export interface Snapshot {
  graph: string;
  status: string[];
  head: string;
  areas: string[][];
  refs: string[][];
  stash: string[];
  nodes: GNode[];
}

export interface Run {
  sim: Sim;
  setup: RunResult[];
  user: RunResult[];
  /** The state after the scenario, before the user's commands. */
  before: Snapshot;
}

/** Runs the scenario script, then the user's script. Hostile or oversized scripts are refused before anything runs. */
export function runScenario(scenario: string, script: string): Run {
  if (!(scenario in PRESETS)) fail("bBadRef", { name: scenario });
  if (script.length > SIM_SCRIPT_LIMIT.chars) fail("inputTooLarge", { max: SIM_SCRIPT_LIMIT.chars });
  if (script.split(/\r?\n/).length > SIM_SCRIPT_LIMIT.lines) fail("tooManyLines", { max: SIM_SCRIPT_LIMIT.lines });
  const sim = new Sim(scenario === "remote" ? ["origin"] : ["local"]);
  const setup = sim.runScript(PRESETS[scenario as Scenario]);
  const bad = setup.find((r) => !r.ok);
  if (bad) fail("engine", { detail: `scenario ${scenario}: ${bad.line}: ${bad.output.join(" ")}` });
  if (scenario === "remote") {
    sim.active = "local";
    // like a hosted server: a bare repository accepts pushes to its default branch
    sim.repos.get("origin")!.bare = true;
  }
  const before = snapshot(sim.repo);
  const user = sim.runScript(script);
  return { sim, setup, user, before };
}

export function transcript(results: readonly RunResult[]): string {
  const lines: string[] = [];
  for (const r of results) {
    lines.push(`$ ${r.line.replace(/^\s*(@\S+\s+)?/, "$1")}`);
    for (const l of r.output) lines.push(r.ok ? l : l);
  }
  return lines.join("\n");
}

export const failed = (results: readonly RunResult[]): number => results.filter((r) => !r.ok).length;

/** All commits of a repository (every branch, tag and HEAD), newest first, as graph nodes with their decorations. */
export function nodesOf(repo: Repo, max = 200): GNode[] {
  if (!repo.headId() && ![...repo.refs.keys()].some((k) => k !== "refs/stash")) return [];
  const ids = selectLog(repo, { all: true, max });
  const deco = decorations(repo);
  const head = repo.headId();
  if (head && !ids.includes(head)) ids.unshift(head);
  return ids.map((id) => {
    const c = repo.commitObj(id);
    return {
      id,
      parents: c.parents,
      refs: deco.get(id) ?? [],
      subject: subject(c.message),
      author: c.author.name,
      date: new Date(c.author.time * 1000).toISOString(),
    };
  });
}

export function graphText(repo: Repo): string {
  const nodes = nodesOf(repo);
  return nodes.length ? asciiGraph(nodes).join("\n") : "(no commits yet)";
}

export function snapshot(repo: Repo): Snapshot {
  return {
    graph: graphText(repo),
    status: statusLong(repo),
    head: headLine(repo),
    areas: areaRows(repo),
    refs: refRows(repo),
    stash: repo.stashList(),
    nodes: nodesOf(repo),
  };
}

export function headLine(repo: Repo): string {
  const cur = repo.currentBranch();
  const id = repo.headId();
  if (cur) return `HEAD -> refs/heads/${cur}${id ? ` -> ${short(id)}` : " (unborn: no commit yet)"}`;
  return `HEAD (detached) -> ${id ? short(id) : "(nothing)"}`;
}

export function refRows(repo: Repo): string[][] {
  return [...repo.refs]
    .filter(([k]) => k !== "refs/stash")
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, id]) => [
      name,
      short(id),
      repo.objects.get(id)?.type === "tag" ? `annotated tag -> ${short(repo.peel(id))}` : subject(repo.commitObj(id).message),
    ]);
}

/** Per file: blob in HEAD, in the index and in the working tree (short ids), with the state git would report. */
export function areaRows(repo: Repo): string[][] {
  const head = repo.treeOf(repo.headId());
  const paths = [...new Set([...head.keys(), ...repo.index.keys(), ...repo.work.keys()])].sort();
  return paths.map((p) => {
    const h = head.get(p);
    const i = repo.index.get(p);
    const w = repo.work.get(p);
    const wid = w === undefined ? undefined : hashBlob(w);
    let state = "clean";
    if (repo.conflicts.has(p)) state = "conflict";
    else if (h === undefined && i === undefined) state = "untracked";
    else if (h === undefined) state = wid !== i ? "new file in index, changed after add" : "new file, staged";
    else if (i === undefined) state = "deleted in index (staged)";
    else if (h !== i && wid !== i) state = "staged, and changed again after add";
    else if (h !== i) state = "staged";
    else if (w === undefined) state = "deleted in working tree";
    else if (wid !== i) state = "modified, not staged";
    return [p, h ? short(h) : "-", i ? short(i) : "-", wid ? short(wid) : "-", state];
  });
}

export function stashRows(repo: Repo): string[] {
  return repo.stashList();
}
