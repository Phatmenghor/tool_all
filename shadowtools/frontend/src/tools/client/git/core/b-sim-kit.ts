/* Option builders and report layout shared by the simulator and visualizer tools. */
import { assess, parseCommand } from "./git-cli";
import { fail } from "./errors";
import { asciiGraph, dotGraph, mermaidGraph, svgGraph, type GNode } from "./b-graph";
import { SCENARIOS, SCENARIO_NOTE, failed, runScenario, transcript, type Run, type Snapshot } from "./b-sim-view";
import { clean, se, ta, table, type Opts } from "./b-kit";
import type { RunResult } from "./b-sim-cmd";

export const SIM_REFS = ["pro-git", "git-docs"] as const;
export const SCENARIO_OPT = (def: string) =>
  se(
    "scenario",
    [...SCENARIOS],
    def,
    `Starting repository: ${SCENARIOS.map((s) => `${s} (${SCENARIO_NOTE[s]})`).join("; ")}.`,
    "repository ចាប់ផ្តើម៖ empty (ទទេ) linear (3 commit) diverged (បំបែក អាច merge) conflict (merge មានជម្លោះ) rebase (feature 3 commit) remote (origin និង clone) dirty (មានការកែមិនទាន់ commit)។",
  );
export const SCRIPT_OPT = (def: string) =>
  ta(
    "script",
    "Simulator commands, one per line: git commands plus write <file> <text>, append <file> <text>, delete <file>. @name switches repository. At most 500 lines.",
    "ពាក្យបញ្ជាក្នុងសម្រាប់ simulator មួយបន្ទាត់មួយ៖ ពាក្យបញ្ជា git បូក write <file> <text>, append, delete។ @name ប្តូរ repository។ អតិបរមា 500 បន្ទាត់។",
    def,
  );
export const FORMAT_OPT = se("format", ["ascii", "mermaid", "graphviz", "svg"], "ascii", "Graph format.", "ទម្រង់ក្រាហ្វ។");

/** A value that is safe inside one simulator script line: no line breaks, quotes, NUL or control characters. */
export function scriptValue(o: Opts, name: string, def: string): string {
  const v = (o.str(name, def) ?? def).trim();
  if (/[\0-\x1f"'`\\]/.test(v)) fail("bParse", { what: name, detail: "control characters, quotes and backslashes are not allowed here" });
  return v;
}

export function graphIn(nodes: readonly GNode[], format: string, title: string): { text: string; mime: string; ext: string } {
  if (!nodes.length) return { text: "(no commits yet)", mime: "text/plain", ext: "txt" };
  if (format === "mermaid") return { text: mermaidGraph(nodes), mime: "text/plain", ext: "mmd" };
  if (format === "graphviz") return { text: dotGraph(nodes), mime: "text/plain", ext: "dot" };
  if (format === "svg") return { text: svgGraph(nodes, title), mime: "image/svg+xml", ext: "svg" };
  return { text: asciiGraph(nodes).join("\n"), mime: "text/plain", ext: "txt" };
}

/** Explains, from the shared command parser, how dangerous each typed command is in a REAL repository. */
export function realWorld(results: readonly RunResult[]): string[] {
  const notes: string[] = [];
  for (const r of results) {
    const line = r.line.replace(/^\s*@\S+\s*/, "");
    if (!/^git\s/.test(line)) continue;
    for (const f of assess(parseCommand(line)))
      if (f.severity !== "info") notes.push(`  ${f.severity.toUpperCase()}: \`${line.trim()}\` in a real repository: ${f.text}`);
  }
  return [...new Set(notes)];
}

export const block = (title: string, body: string | readonly string[]): string =>
  `== ${title} ==\n${Array.isArray(body) ? (body as string[]).join("\n") : body}`;

export function head(run: Run, scenario: string): string {
  return `Simulation only: an in-memory repository (scenario: ${scenario}, ${SCENARIO_NOTE[scenario as keyof typeof SCENARIO_NOTE] ?? ""}). Nothing on your disk is touched and nothing is executed.`;
}

export function summaryOf(s: Snapshot, parts: readonly ("head" | "graph" | "status" | "areas" | "refs" | "stash")[]): string[] {
  const out: string[] = [];
  for (const p of parts) {
    if (p === "head") out.push(block("HEAD", s.head));
    if (p === "graph") out.push(block("History", s.graph));
    if (p === "status") out.push(block("git status", s.status));
    if (p === "areas")
      out.push(
        block("HEAD / index / working tree", s.areas.length ? table(["File", "HEAD", "Index", "Work", "State"], s.areas) : "(no files)"),
      );
    if (p === "refs") out.push(block("References", s.refs.length ? table(["Ref", "Commit", "Points at"], s.refs) : "(no references yet)"));
    if (p === "stash") out.push(block("Stash", s.stash.length ? s.stash : "(empty)"));
  }
  return out;
}

export function errorsLine(results: readonly RunResult[]): string[] {
  const n = failed(results);
  return n ? [`${n} command(s) failed; that is a normal git error message, shown above. The simulator continues with the next line.`] : [];
}

export function runAndTranscript(scenario: string, script: string): { run: Run; text: string } {
  const run = runScenario(scenario, clean(script));
  return { run, text: transcript(run.user) || "(no commands)" };
}
