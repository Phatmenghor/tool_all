import { gitLabel } from "../core/kh-table";
/* Git Workflow Tools (agent C): branching model generators, strategy chooser, diagrams, comparison and a branch-list checker. Text only. */
import {
  MODEL_IDS,
  modelBranches,
  modelGraph,
  modelTitle,
  modelTraits,
  readWf,
  recommend,
  renderModel,
  wfOptions,
  type ModelId,
} from "../core/c-workflow";
import { O, bo, inp, invalid, lines, out, refName, se, tool, tx, type GitTool } from "../core/c-kit";
import { workflowMoreTools } from "./workflow-more";

const REL = ["git-workflow-generator", "git-branching-strategy-generator", "git-workflow-comparison", "git-workflow-diagram-generator"];
const REFS = ["git-workflows", "git-branching", "pro-git"];

function model(id: ModelId, kh: string, en: string, khs: string, develop: boolean): GitTool {
  return tool({
    kh,
    kind: "gen",
    subj: [
      `a ${en} branching workflow guide with branches, rules, commands and a diagram`,
      `ការណែនាំលំហូរការងារ branch ${khs} ជាមួយ branch ច្បាប់ ពាក្យបញ្ជា និងដ្យាក្រាម`,
    ],
    options: wfOptions(develop),
    samples: [
      {},
      { main: "master", ...(develop ? { develop: "dev" } : {}), remote: "upstream", merge: "merge", protect: false, diagram: false },
    ],
    related: REL.filter((r) => r !== `${id}-workflow-generator`).slice(0, 3),
    refs: REFS,
    run: (o) => out(renderModel(id, readWf(o)), `${id}-workflow.md`, { model: id }, "text/markdown"),
  });
}

const generic = tool({
  kh: "កម្មវិធីបង្កើតលំហូរការងារ Git",
  kind: "gen",
  subj: ["a Git workflow guide for the branching model you choose", "ការណែនាំលំហូរការងារ Git សម្រាប់ម៉ូដែល branch ដែលអ្នកជ្រើស"],
  options: [se("model", MODEL_IDS, "github-flow", "Branching model to describe.", "ម៉ូដែល branch ដែលត្រូវពិពណ៌នា។"), ...wfOptions(true)],
  samples: [{ model: "github-flow" }, { model: "gitflow", main: "main", develop: "next", merge: "merge", diagram: false }],
  related: ["git-flow-workflow-generator", "github-flow-workflow-generator", "git-branching-strategy-generator"],
  refs: REFS,
  run: (o) => {
    const id = o.choice("model", MODEL_IDS, "github-flow");
    return out(renderModel(id, readWf(o)), `${id}-workflow.md`, { model: id }, "text/markdown");
  },
});

const strategy = tool({
  kh: "កម្មវិធីបង្កើតយុទ្ធសាស្ត្រ branching របស់ Git",
  kind: "gen",
  subj: [
    "a recommended branching strategy from your team size, release cadence and environments",
    "យុទ្ធសាស្ត្រ branching ដែលណែនាំពីទំហំក្រុម ចង្វាក់ចេញផ្សាយ និងបរិស្ថានរបស់អ្នក",
  ],
  extra: [
    "The recommendation is a scoring heuristic over a few answers, not an assessment of your organization.",
    "ការណែនាំជា heuristic ដែលផ្តល់ពិន្ទុតាមចម្លើយមួយចំនួន មិនមែនការវាយតម្លៃអង្គការរបស់អ្នកទេ។",
  ],
  options: [
    se(
      "team",
      ["solo", "small", "medium", "large"],
      "small",
      "Team size: solo, small (2 to 8), medium (9 to 30) or large.",
      "ទំហំក្រុម៖ solo, small (២ ដល់ ៨), medium (៩ ដល់ ៣០) ឬ large។",
    ),
    se(
      "cadence",
      ["continuous", "scheduled", "versioned"],
      "continuous",
      "Release cadence: continuous deployment, scheduled releases or versioned releases.",
      "ចង្វាក់ចេញផ្សាយ៖ ដាក់ឱ្យប្រើជាបន្តបន្ទាប់ ចេញផ្សាយតាមកាលវិភាគ ឬចេញផ្សាយតាមជំនាន់។",
    ),
    bo("versions", false, "Several versions must be supported at the same time.", "ត្រូវគាំទ្រជំនាន់ច្រើនក្នុងពេលតែមួយ។"),
    bo(
      "approvals",
      false,
      "Each release needs a formal sign-off (QA, UAT, change board).",
      "រាល់ការចេញផ្សាយត្រូវការការអនុម័តជាផ្លូវការ (QA, UAT, change board)។",
    ),
    bo(
      "envs",
      false,
      "You deploy through staged environments (dev, staging, production).",
      "អ្នកដាក់ឱ្យប្រើតាមបរិស្ថានជាដំណាក់កាល (dev, staging, production)។",
    ),
    bo("outside", false, "Outside contributors without write access send changes.", "អ្នកចូលរួមខាងក្រៅដែលគ្មានសិទ្ធិសរសេរផ្ញើការផ្លាស់ប្តូរ។"),
    O.main(),
  ],
  samples: [
    { team: "small", cadence: "continuous" },
    { team: "large", cadence: "versioned", versions: true, approvals: true, envs: true, outside: false },
  ],
  related: ["git-workflow-generator", "git-workflow-comparison", "git-team-workflow-generator"],
  refs: REFS,
  run: (o) => {
    const r = recommend({
      team: o.choice("team", ["solo", "small", "medium", "large"] as const, "small"),
      cadence: o.choice("cadence", ["continuous", "scheduled", "versioned"] as const, "continuous"),
      versions: o.bool("versions", false),
      approvals: o.bool("approvals", false),
      envs: o.bool("envs", false),
      outside: o.bool("outside", false),
    });
    const w = readWf(o);
    const head = [
      `Recommended: ${modelTitle(r.id)}`,
      "",
      "Why",
      ...r.why.map((x) => `- ${x}`),
      "",
      `Alternatives: ${r.alt.map(modelTitle).join(", ")}`,
      "",
      "",
    ];
    return out(head.join("\n") + renderModel(r.id, w), "branching-strategy.md", { model: r.id }, "text/markdown");
  },
});

// -------------------------------------------------------------------------------------------- strategy visualizer
interface Edge {
  child: string;
  parent: string;
}
function parseEdges(text: string): Edge[] {
  const res: Edge[] = [];
  for (const raw of lines(text)) {
    const l = raw.trim();
    if (l.startsWith("#")) continue;
    let m = /^(\S+)\s+(?:from|<-|<)\s+(\S+)$/i.exec(l);
    if (m) res.push({ child: m[1], parent: m[2] });
    else if ((m = /^(\S+)\s+(?:->|>)\s+(\S+)$/.exec(l))) res.push({ child: m[2], parent: m[1] });
    else if ((m = /^(\S+)$/.exec(l))) res.push({ child: m[1], parent: "" });
    else invalid(`cannot read line "${l.slice(0, 80)}": use "child from parent" or "parent -> child"`);
  }
  if (res.length > 500) invalid("more than 500 branches");
  return res;
}
export function branchTree(text: string): { ascii: string; mermaid: string; roots: string[]; count: number } {
  const edges = parseEdges(text);
  const parentOf = new Map<string, string>();
  for (const e of edges) {
    refName(e.child, "branch");
    if (e.parent) refName(e.parent, "branch");
    if (e.parent) parentOf.set(e.child, e.parent);
  }
  const names = new Set<string>();
  for (const e of edges) {
    names.add(e.child);
    if (e.parent) names.add(e.parent);
  }
  for (const n of names) {
    const seen = new Set<string>([n]);
    for (let p = parentOf.get(n); p; p = parentOf.get(p)) {
      if (seen.has(p)) invalid(`branch "${n}" is its own ancestor (cycle through "${p}")`);
      seen.add(p);
    }
  }
  const kids = new Map<string, string[]>();
  for (const [c, p] of parentOf) kids.set(p, [...(kids.get(p) ?? []), c]);
  const roots = [...names].filter((n) => !parentOf.has(n));
  const rows: string[] = [];
  const walk = (n: string, prefix: string, last: boolean, top: boolean) => {
    rows.push(top ? n : `${prefix}${last ? "`-- " : "|-- "}${n}`);
    const ch = kids.get(n) ?? [];
    ch.forEach((c, i) => walk(c, top ? "" : prefix + (last ? "    " : "|   "), i === ch.length - 1, false));
  };
  roots.forEach((r) => walk(r, "", true, true));
  const id = (n: string) => `n${[...names].indexOf(n)}`;
  const mer = [
    "flowchart TD",
    ...[...names].map((n) => `  ${id(n)}["${n.replace(/"/g, "'")}"]`),
    ...[...parentOf].map(([c, p]) => `  ${id(p)} --> ${id(c)}`),
  ];
  return { ascii: rows.join("\n"), mermaid: mer.join("\n"), roots, count: names.size };
}

const visualizer = tool({
  kh: "កម្មវិធីបង្ហាញយុទ្ធសាស្ត្រ branching របស់ Git",
  kind: "analyze",
  subj: [
    "a branching strategy written as lines such as `feature/x from develop`",
    "យុទ្ធសាស្ត្រ branching ដែលសរសេរជាបន្ទាត់ដូចជា `feature/x from develop`",
  ],
  input: true,
  options: [
    inp(
      "One relation per line: `child from parent` or `parent -> child`. A single name is a root branch. Lines starting with # are comments.",
      "មួយទំនាក់ទំនងក្នុងមួយបន្ទាត់៖ `child from parent` ឬ `parent -> child`។ ឈ្មោះតែមួយជា branch ឫស។ បន្ទាត់ចាប់ផ្តើមដោយ # ជាមតិយោបល់។",
    ),
  ],
  samples: [
    { input: "main\ndevelop from main\nfeature/login from develop\nfeature/search from develop\nrelease/1.0 from develop" },
    { input: "# fork flow\nupstream/main -> fork/main\nfork/main -> fork/fix-typo\nfork/main -> fork/add-docs" },
  ],
  related: ["git-workflow-diagram-generator", "git-branching-strategy-generator", "git-branch-graph-visualizer"],
  refs: REFS,
  run: (_o, text) => {
    const t = branchTree(text);
    return out(
      `Branch tree (${t.count} branches, ${t.roots.length} root)\n\n${t.ascii}\n\nMermaid\n\`\`\`mermaid\n${t.mermaid}\n\`\`\``,
      "branch-strategy.md",
      { branches: t.count },
      "text/markdown",
    );
  },
});

const diagram = tool({
  kh: "កម្មវិធីបង្កើតដ្យាក្រាមលំហូរការងារ Git",
  kind: "gen",
  subj: [
    "a diagram (Mermaid gitGraph, Mermaid flowchart or ASCII) of a Git workflow",
    "ដ្យាក្រាម (Mermaid gitGraph, Mermaid flowchart ឬ ASCII) នៃលំហូរការងារ Git",
  ],
  options: [
    se("model", MODEL_IDS, "gitflow", "Branching model to draw.", "ម៉ូដែល branch ដែលត្រូវគូរ។"),
    se("style", ["gitgraph", "flowchart", "ascii"], "gitgraph", "Diagram style.", "រចនាប័ទ្មដ្យាក្រាម។"),
    O.main(),
    tx("develop", "develop", "Name of the integration branch.", "ឈ្មោះ branch សម្រាប់បញ្ចូលគ្នា។"),
  ],
  samples: [
    { model: "gitflow", style: "gitgraph" },
    { model: "release-branch", style: "ascii", main: "trunk" },
  ],
  related: ["git-branching-strategy-visualizer", "git-workflow-generator", "git-branch-graph-visualizer"],
  refs: REFS,
  run: (o) => {
    const id = o.choice("model", MODEL_IDS, "gitflow");
    const w = readWf(o);
    const style = o.choice("style", ["gitgraph", "flowchart", "ascii"] as const, "gitgraph");
    if (style === "gitgraph")
      return out(`\`\`\`mermaid\n${modelGraph(id, w)}\n\`\`\``, `${id}-gitgraph.md`, { model: id }, "text/markdown");
    const br = modelBranches(id, w);
    if (style === "ascii")
      return out([modelTitle(id), ...br.map((b, i) => `${i === br.length - 1 ? "`--" : "|--"} ${b}`)].join("\n"), `${id}.txt`, {
        model: id,
      });
    return out(
      `\`\`\`mermaid\nflowchart LR\n${br.map((b, i) => `  b${i}["${b.split(":")[0].replace(/"/g, "'")}"]`).join("\n")}\n${br
        .slice(1)
        .map((_, i) => `  b0 --> b${i + 1}`)
        .join("\n")}\n\`\`\``,
      `${id}-flow.md`,
      { model: id },
      "text/markdown",
    );
  },
});

const comparison = tool({
  kh: "ការប្រៀបធៀបលំហូរការងារ Git",
  kind: "ref",
  subj: [
    "Git branching workflows (Git Flow, GitHub Flow, trunk-based and more) side by side",
    "លំហូរការងារ branching របស់ Git (Git Flow, GitHub Flow, trunk-based ជាដើម) ដាក់ទន្ទឹមគ្នា",
  ],
  options: [
    tx("models", "all", "Comma-separated model ids to compare, or all.", "លេខសម្គាល់ម៉ូដែលដែលបំបែកដោយក្បៀស ឬ all។"),
    se("format", ["table", "markdown"], "table", "Plain text table or Markdown table.", "តារាងអត្ថបទធម្មតា ឬតារាង Markdown។"),
  ],
  samples: [{ models: "all" }, { models: "gitflow, github-flow, trunk-based", format: "markdown" }],
  related: ["git-branching-strategy-generator", "git-workflow-generator", "git-workflow-best-practices-checker"],
  refs: REFS,
  run: (o) => {
    const want = (o.str("models", "all") ?? "all")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const ids =
      want.length === 0 || want.includes("all")
        ? [...MODEL_IDS]
        : want.map((m) => ((MODEL_IDS as readonly string[]).includes(m) ? (m as ModelId) : invalid(`unknown model "${m.slice(0, 40)}"`)));
    const head = ["Model", "Cadence", "Complexity", "Releases", "Hotfix", "CI"].map(gitLabel);
    const rows = ids.map((id) => {
      const t = modelTraits(id);
      return [modelTitle(id), t.cadence, t.complexity, t.releases, t.hotfix, t.ci].map(gitLabel);
    });
    if (o.choice("format", ["table", "markdown"] as const, "table") === "markdown")
      return out(
        [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n"),
        "workflow-comparison.md",
        {},
        "text/markdown",
      );
    const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
    const line = (r: string[]) =>
      r
        .map((c, i) => c.padEnd(w[i]))
        .join("  ")
        .trimEnd();
    return out([line(head), line(w.map((n) => "-".repeat(n))), ...rows.map(line)].join("\n"), "workflow-comparison.txt");
  },
});

export const workflowTools: Record<string, GitTool> = {
  "git-workflow-generator": generic,
  "git-flow-workflow-generator": model("gitflow", "កម្មវិធីបង្កើតលំហូរការងារ Git Flow", "Git Flow", "Git Flow", true),
  "github-flow-workflow-generator": model("github-flow", "កម្មវិធីបង្កើតលំហូរការងារ GitHub Flow", "GitHub Flow", "GitHub Flow", false),
  "gitlab-flow-workflow-generator": model("gitlab-flow", "កម្មវិធីបង្កើតលំហូរការងារ GitLab Flow", "GitLab Flow", "GitLab Flow", false),
  "trunk-based-development-workflow-generator": model(
    "trunk-based",
    "កម្មវិធីបង្កើតលំហូរការងារ Trunk-based Development",
    "trunk-based development",
    "Trunk-based",
    false,
  ),
  "feature-branch-workflow-generator": model(
    "feature-branch",
    "កម្មវិធីបង្កើតលំហូរការងារ Feature Branch",
    "feature branch",
    "Feature Branch",
    false,
  ),
  "forking-workflow-generator": model("forking", "កម្មវិធីបង្កើតលំហូរការងារ Forking", "forking", "Forking", false),
  "release-branch-workflow-generator": model(
    "release-branch",
    "កម្មវិធីបង្កើតលំហូរការងារ Release Branch",
    "release branch",
    "Release Branch",
    false,
  ),
  "environment-based-branch-workflow-generator": model(
    "environment-based",
    "កម្មវិធីបង្កើតលំហូរការងារ branch តាមបរិស្ថាន",
    "environment-based branch",
    "branch តាមបរិស្ថាន",
    false,
  ),
  "development-uat-and-production-workflow-generator": model(
    "dev-uat-prod",
    "កម្មវិធីបង្កើតលំហូរការងារ Development, UAT និង Production",
    "development, UAT and production",
    "Development, UAT និង Production",
    true,
  ),
  "git-branching-strategy-generator": strategy,
  "git-branching-strategy-visualizer": visualizer,
  "git-workflow-diagram-generator": diagram,
  "git-workflow-comparison": comparison,
  ...workflowMoreTools,
};
