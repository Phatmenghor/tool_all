import { isKhPage } from "../core/spec";
/* Git Branch Tools part 2 (agent A): comparison, divergence, graphs, protection, cleanup, stale/merged/unmerged detectors, synchronization and recovery. */
import { gitLine, type Shell } from "../core/git-cli";
import { bo, c, destructive, fail, inp, json, line, mk, need, nu, out, readLines, se, table, tx, type GitTool } from "../core/git-common";
import { parseBranchVv } from "../core/git-log";
import { checkRefName } from "../core/git-refs";
import {
  BRANCH_REF_COMMAND,
  GRAPH_COMMAND,
  PROTECTED,
  SAMPLE_BRANCH_REFS,
  blocks,
  branchNames,
  parseBranchRefs,
  parseGraph,
  type GraphNode,
} from "../core/a-kit";
import { SAMPLE_BRANCH_VV, SAMPLE_GRAPH } from "../core/a-samples";
import { now } from "../core/clock";

const R = ["git-branch", "git-branching", "git-cli"];
const SH = (o: { choice: <T extends string>(n: string, c: readonly T[], d: T) => T }): Shell =>
  o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
const bname = (o: Parameters<typeof line>[0], k: string, d: string): string => {
  const v = line(o, k, d, true);
  if (v.startsWith("-")) fail("aOptionStart", { name: k });
  if (!checkRefName(v, { branch: true }).ok) fail("aBadRef", { name: k, detail: "invalid" });
  return v;
};
const lim = (cmd: string): [string, string] => [`Input command: ${cmd}`, `ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ ${cmd}`];
const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch] as string);

const comparison = mk({
  kind: "parse",
  kh: "ឧបករណ៍ប្រៀបធៀប Git Branch",
  ov: [
    "Compares two branch lists (git branch output of two clones or two remotes): branches only on one side and branches on both.",
    "ប្រៀបធៀបបញ្ជី branch ពីរ (លទ្ធផល git branch នៃ clone ពីរ ឬ remote ពីរ)៖ branch តែម្ខាង និង branch នៅទាំងពីរ។",
  ],
  opts: [inp("Two branch lists separated by a line with only ---.", "បញ្ជី branch ពីរបំបែកដោយបន្ទាត់ដែលមានតែ ---។")],
  s: [
    { input: "* main\n  feature/a\n  feature/b\n---\n* main\n  feature/b\n  feature/c" },
    { input: "origin/main\norigin/dev\n---\nupstream/main\nupstream/dev\nupstream/next" },
  ],
  refs: R,
  run: (_o, text) => {
    const [a, b] = blocks(need(text)).map((x) => new Set(branchNames(x).map((n) => n.replace(/^[^/]+\/(?=.*\/|main$|master$|dev)/, ""))));
    const only = (x: Set<string>, y: Set<string>) => [...x].filter((k) => !y.has(k)).sort();
    return out(
      [
        `Only in list 1 (${only(a, b).length}): ${only(a, b).join(", ") || "-"}`,
        `Only in list 2 (${only(b, a).length}): ${only(b, a).join(", ") || "-"}`,
        `In both (${[...a].filter((k) => b.has(k)).length}): ${
          [...a]
            .filter((k) => b.has(k))
            .sort()
            .join(", ") || "-"
        }`,
      ].join("\n"),
      "branch-compare.txt",
    );
  },
});

const difference = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគភាពខុសគ្នារបស់ Git Branch",
  ov: [
    "Summarises git diff --name-status A B: files added, modified, deleted and renamed, grouped by top-level directory, with the busiest directories first.",
    "សង្ខេប git diff --name-status A B៖ ឯកសារបន្ថែម កែ លុប និងប្តូរឈ្មោះ ដាក់ជាក្រុមតាមថតកម្រិតកំពូល ជាមួយថតដែលមមាញឹកបំផុតមុន។",
  ],
  sensitive: true,
  limPlus: lim("git diff --name-status main feature/x"),
  opts: [inp("Output of git diff --name-status.", "លទ្ធផលនៃ git diff --name-status។")],
  s: [
    { input: "A\tsrc/new.ts\nM\tsrc/app.ts\nM\tdocs/readme.md\nD\told.txt\nR100\ta.txt\tb.txt" },
    { input: "M\tpackage.json\nM\tsrc/a.ts\nM\tsrc/b.ts\nA\ttests/a.test.ts" },
  ],
  refs: [...R, "git-diff"],
  run: (_o, text) => {
    const rows = readLines(text)
      .map((l) => l.split("\t"))
      .filter((f) => /^[AMDRCTU]\d*$/.test(f[0] ?? "") && f[1]);
    if (!rows.length) fail("aNothing", { expected: "git diff --name-status output" });
    const kind = (s: string) =>
      ({ A: "added", M: "modified", D: "deleted", R: "renamed", C: "copied", T: "type changed", U: "unmerged" })[s[0]] ?? s;
    const total = new Map<string, number>();
    const dirs = new Map<string, number>();
    for (const f of rows) {
      total.set(kind(f[0]), (total.get(kind(f[0])) ?? 0) + 1);
      const p = f[f.length - 1];
      const d = p.includes("/") ? p.split("/")[0] : "(root)";
      dirs.set(d, (dirs.get(d) ?? 0) + 1);
    }
    return out(
      [
        `${rows.length} files: ${[...total].map(([k, v]) => `${v} ${k}`).join(", ")}`,
        "",
        table(
          ["directory", "files"],
          [...dirs].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([d, n]) => [d, n]),
        ),
      ].join("\n"),
      "branch-difference.txt",
    );
  },
});

const divergence = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគការខុសគ្នារបស់ Git Branch",
  ov: [
    "Reads git branch -vv and tells for each branch whether it is in sync, ahead (push), behind (pull), diverged (rebase or merge) or has a gone upstream, with the command to run.",
    "អាន git branch -vv ហើយប្រាប់សម្រាប់ branch នីមួយៗថាវាស្របគ្នា នៅមុខ (push) នៅក្រោយ (pull) ខុសគ្នា (rebase ឬ merge) ឬ upstream បាត់ ជាមួយពាក្យបញ្ជាដែលត្រូវដំណើរការ។",
  ],
  limPlus: lim("git branch -vv"),
  opts: [inp("Output of git branch -vv.", "លទ្ធផលនៃ git branch -vv។")],
  s: [{ input: SAMPLE_BRANCH_VV }, { input: "* main 1111111 [origin/main] docs\n  feat 2222222 [origin/feat: behind 3] feat" }],
  refs: [...R, "git-status"],
  run: (_o, text) => {
    const bs = parseBranchVv(readLines(text));
    if (!bs.length) fail("aNothing", { expected: "git branch -vv output" });
    const km = isKhPage();
    const rows = bs.map((b) => {
      const st = !b.upstream
        ? "no upstream"
        : b.gone
          ? "upstream gone"
          : b.ahead && b.behind
            ? "diverged"
            : b.ahead
              ? "ahead"
              : b.behind
                ? "behind"
                : "in sync";
      const act =
        st === "ahead"
          ? `git push`
          : st === "behind"
            ? `git pull --ff-only`
            : st === "diverged"
              ? km
                ? "git pull --rebase (ឬ merge) រួច git push"
                : "git pull --rebase (or merge), then push"
              : st === "upstream gone"
                ? `git branch --delete ${b.name} (${km ? "បន្ទាប់ពីពិនិត្យថាបានបញ្ចូលរួច" : "after checking it is merged"})`
                : st === "no upstream"
                  ? `git push --set-upstream origin ${b.name}`
                  : "-";
      const status = km
        ? {
            "no upstream": "គ្មានសាខាដើម",
            "upstream gone": "សាខាដើមលែងមាន",
            diverged: "បែកគ្នា",
            ahead: "នាំមុខ",
            behind: "នៅក្រោយ",
            "in sync": "ស្របគ្នា",
          }[st]
        : st;
      return [b.current ? "*" : "", b.name, status, b.ahead, b.behind, act];
    });
    return out(
      table(km ? ["", "សាខា", "ស្ថានភាព", "នាំមុខ", "នៅក្រោយ", "ជំហានបន្ទាប់"] : ["", "branch", "status", "ahead", "behind", "next step"], rows),
      "branch-divergence.txt",
    );
  },
});

const dependency = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគភាពអាស្រ័យរបស់ Git Branch",
  ov: [
    "From a git log --all graph listing, finds which branches are stacked on others: branch A depends on branch B when B's tip is an ancestor of A's tip. Useful to merge or delete in the right order.",
    "ពីបញ្ជី graph git log --all រកថា branch ណាស៊ុំលើ branch ផ្សេង៖ branch A អាស្រ័យលើ B នៅពេលចុងរបស់ B ជា ancestor នៃចុងរបស់ A។ មានប្រយោជន៍សម្រាប់ merge ឬលុបតាមលំដាប់ត្រឹមត្រូវ។",
  ],
  limPlus: lim(GRAPH_COMMAND),
  opts: [inp("Output of the graph command (hash|parents|refs|subject).", "លទ្ធផលនៃពាក្យបញ្ជា graph (hash|parents|refs|subject)។")],
  s: [
    { input: SAMPLE_GRAPH },
    { input: ["aaaaaaa1|bbbbbbb2|feature/b|b work", "bbbbbbb2|ccccccc3|feature/a|a work", "ccccccc3||main|root"].join("\n") },
  ],
  refs: [...R, "git-log"],
  run: (_o, text) => {
    const g = parseGraph(text);
    const by = new Map(g.map((n) => [n.hash, n]));
    const tips = g.flatMap((n) => n.refs.filter((r) => !r.startsWith("tag:") && r !== "HEAD").map((r) => [r, n.hash] as const));
    const anc = (h: string): Set<string> => {
      const seen = new Set<string>();
      const st = [h];
      while (st.length) {
        const x = st.pop()!;
        if (seen.has(x)) continue;
        seen.add(x);
        for (const p of by.get(x)?.parents ?? []) st.push(p);
      }
      return seen;
    };
    const rows: string[][] = [];
    for (const [a, ha] of tips) {
      const A = anc(ha);
      const deps = tips.filter(([b, hb]) => b !== a && hb !== ha && A.has(hb)).map(([b]) => b);
      rows.push([a, deps.join(", ") || "-"]);
    }
    return out(
      `${table(["branch", "built on top of"], rows)}\n\nMerge or delete bottom-up: a branch listed on the right goes first.`,
      "branch-dependencies.txt",
    );
  },
});

/** Lane layout shared by the text and SVG renderings. */
function lanes(nodes: GraphNode[]): { n: GraphNode; lane: number; merges: number[] }[] {
  const cols: (string | null)[] = [];
  return nodes.map((n) => {
    let lane = cols.indexOf(n.hash);
    if (lane < 0) {
      lane = cols.indexOf(null);
      if (lane < 0) lane = cols.length;
    }
    cols[lane] = n.parents[0] ?? null;
    const merges: number[] = [];
    for (const p of n.parents.slice(1)) {
      let pl = cols.indexOf(p);
      if (pl < 0) {
        pl = cols.indexOf(null);
        if (pl < 0) pl = cols.length;
        cols[pl] = p;
      }
      merges.push(pl);
    }
    return { n, lane, merges };
  });
}
function textGraph(nodes: GraphNode[]): string {
  const L = lanes(nodes);
  const w = Math.max(1, ...L.map((x) => Math.max(x.lane, ...x.merges) + 1));
  return L.map(({ n, lane, merges }) => {
    const cells = Array.from({ length: w }, (_, i) => (i === lane ? "*" : merges.includes(i) ? "\\" : " "));
    return `${cells.join(" ")}  ${n.hash.slice(0, 7)}${n.refs.length ? ` (${n.refs.join(", ")})` : ""} ${n.subject}`;
  }).join("\n");
}

const graphViz = mk({
  kind: "viz",
  kh: "ឧបករណ៍បង្ហាញ Graph របស់ Git Branch",
  ov: [
    "Draws the commit graph of a branch listing as text lanes or as an SVG image: one dot per commit, lanes for parallel branches, labels for branches and tags. The drawing is made in the browser.",
    "គូរ graph commit នៃបញ្ជី branch ជាផ្លូវអក្សរ ឬជារូបភាព SVG៖ ចុចមួយក្នុងមួយ commit ផ្លូវសម្រាប់ branch ស្របគ្នា និងស្លាកសម្រាប់ branch និង tag។ ការគូរត្រូវបានធ្វើក្នុងកម្មវិធីរុករក។",
  ],
  limPlus: lim(GRAPH_COMMAND),
  opts: [
    inp("Output of the graph command (hash|parents|refs|subject).", "លទ្ធផលនៃពាក្យបញ្ជា graph (hash|parents|refs|subject)។"),
    se("format", ["text", "svg"], "text", "Text lanes or an SVG file.", "ផ្លូវអក្សរ ឬឯកសារ SVG។"),
  ],
  s: [{ input: SAMPLE_GRAPH }, { input: SAMPLE_GRAPH, format: "svg" }],
  refs: [...R, "git-log"],
  run: (o, text) => {
    const g = parseGraph(text);
    if (o.str("format", "text") !== "svg") return out(textGraph(g), "branch-graph.txt");
    const L = lanes(g);
    const w = Math.max(1, ...L.map((x) => Math.max(x.lane, ...x.merges) + 1));
    const row = 26;
    const x = (l: number) => 20 + l * 22;
    const y = (i: number) => 20 + i * row;
    const idx = new Map(L.map((e, i) => [e.n.hash, i]));
    const lines: string[] = [];
    L.forEach((e, i) => {
      for (const [k, p] of e.n.parents.entries()) {
        const j = idx.get(p);
        if (j === undefined) continue;
        lines.push(
          `<line x1="${x(e.lane)}" y1="${y(i)}" x2="${x(k === 0 ? L[j].lane : e.merges[k - 1])}" y2="${y(j)}" stroke="#888" stroke-width="2"/>`,
        );
      }
    });
    const dots = L.map(
      (e, i) =>
        `<circle cx="${x(e.lane)}" cy="${y(i)}" r="6" fill="${e.n.parents.length > 1 ? "#c0392b" : "#2980b9"}"/><text x="${x(w) + 10}" y="${y(i) + 4}" font-family="monospace" font-size="12">${esc(`${e.n.hash.slice(0, 7)}${e.n.refs.length ? ` (${e.n.refs.join(", ")})` : ""} ${e.n.subject}`.slice(0, 110))}</text>`,
    );
    return out(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${x(w) + 760}" height="${y(L.length)}" viewBox="0 0 ${x(w) + 760} ${y(L.length)}"><rect width="100%" height="100%" fill="#fff"/>${lines.join("")}${dots.join("")}</svg>`,
      "branch-graph.svg",
      {},
      "image/svg+xml",
    );
  },
});

const history = mk({
  kind: "viz",
  kh: "ឧបករណ៍បង្ហាញប្រវត្តិរបស់ Git Branch",
  ov: [
    "Shows the history of a branch listing as a timeline: for every branch tip the number of commits that only it reaches, plus the merge commits and tags in order.",
    "បង្ហាញប្រវត្តិនៃបញ្ជី branch ជា timeline៖ សម្រាប់ចុង branch នីមួយៗ ចំនួន commit ដែលមានតែវាទៅដល់ បូកនឹង merge commit និង tag តាមលំដាប់។",
  ],
  limPlus: lim(GRAPH_COMMAND),
  opts: [inp("Output of the graph command (hash|parents|refs|subject).", "លទ្ធផលនៃពាក្យបញ្ជា graph (hash|parents|refs|subject)។")],
  s: [{ input: SAMPLE_GRAPH }, { input: ["aaaaaaa|bbbbbbb|main|c3", "bbbbbbb|ccccccc|tag:v1|c2", "ccccccc||feature/x|c1"].join("\n") }],
  refs: [...R, "git-log"],
  run: (_o, text) => {
    const g = parseGraph(text);
    const by = new Map(g.map((n) => [n.hash, n]));
    const tips = g.flatMap((n) => n.refs.filter((r) => !r.startsWith("tag:")).map((r) => [r, n.hash] as const));
    const reach = (h: string): Set<string> => {
      const s = new Set<string>();
      const st = [h];
      while (st.length) {
        const x = st.pop()!;
        if (s.has(x)) continue;
        s.add(x);
        for (const p of by.get(x)?.parents ?? []) st.push(p);
      }
      return s;
    };
    const sets = tips.map(([b, h]) => [b, reach(h)] as const);
    const rows = sets.map(([b, s]) => [b, s.size, [...s].filter((h) => !sets.some(([b2, s2]) => b2 !== b && s2.has(h))).length]);
    const events = g
      .filter((n) => n.parents.length > 1 || n.refs.some((r) => r.startsWith("tag:")))
      .map((n) => `${n.hash.slice(0, 7)}  ${n.parents.length > 1 ? "merge" : "tag  "}  ${n.refs.join(", ")} ${n.subject}`);
    return out(
      [
        table(["branch", "commits reachable", "only this branch"], rows),
        "",
        "Merges and tags (newest first):",
        ...(events.length ? events : ["-"]),
      ].join("\n"),
      "branch-history.txt",
    );
  },
});

const protection = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការកំណត់ការពារ Git Branch",
  ov: [
    "Generates branch protection settings as the GitHub REST API body (gh api command) and the GitLab protected branches call: required reviews, required checks, no force push, no deletion. Tokens are only shown as environment variables.",
    "បង្កើតការកំណត់ការពារ branch ជា body របស់ GitHub REST API (ពាក្យបញ្ជា gh api) និងការហៅ protected branches របស់ GitLab៖ ត្រូវការ review ត្រូវការការត្រួតពិនិត្យ មិនអនុញ្ញាត force push មិនអនុញ្ញាតលុប។ token បង្ហាញជាអថេរបរិស្ថានប៉ុណ្ណោះ។",
  ],
  opts: [
    tx("owner", "example", "Owner or group.", "ម្ចាស់ ឬក្រុម។"),
    tx("repo", "app", "Repository name.", "ឈ្មោះ repository។"),
    c("branch"),
    nu("reviews", 1, 0, 6, "Required approving reviews.", "ចំនួន review អនុម័តដែលត្រូវការ។"),
    tx("checks", "ci", "Required status checks, comma separated.", "ការត្រួតពិនិត្យស្ថានភាពដែលត្រូវការ បំបែកដោយក្បៀស។"),
    bo("admins", true, "Apply to administrators too.", "អនុវត្តចំពោះអ្នកគ្រប់គ្រងផងដែរ។"),
  ],
  s: [
    { owner: "example", repo: "app", branch: "main" },
    { owner: "team", repo: "svc", branch: "release/1.x", reviews: 2, checks: "build,test", admins: false },
  ],
  refs: ["github-protected-branches", "gitlab-protected-branches", "github-rulesets"],
  run: (o) => {
    const ow = line(o, "owner", "", true);
    const rp = line(o, "repo", "", true);
    const br = bname(o, "branch", "main");
    if (!/^[\w.-]+$/.test(ow) || !/^[\w.-]+$/.test(rp)) fail("aBadValue", { name: "owner or repo" });
    const checks = line(o, "checks")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    const body = {
      required_status_checks: checks.length ? { strict: true, contexts: checks } : null,
      enforce_admins: o.bool("admins", true),
      required_pull_request_reviews:
        o.int("reviews", 1, 0, 6) > 0 ? { required_approving_review_count: o.int("reviews", 1, 0, 6), dismiss_stale_reviews: true } : null,
      restrictions: null,
      allow_force_pushes: false,
      allow_deletions: false,
      required_linear_history: false,
    };
    return out(
      [
        `# GitHub: PUT /repos/${ow}/${rp}/branches/${br}/protection (needs a token with repo admin rights in GH_TOKEN; never paste it here)`,
        `gh api --method PUT repos/${ow}/${rp}/branches/${encodeURIComponent(br).replace(/%2F/g, "/")}/protection --input - <<'JSON'`,
        json(body),
        "JSON",
        "",
        "# GitLab: POST /projects/:id/protected_branches (token in GITLAB_TOKEN)",
        `curl --request POST --header "PRIVATE-TOKEN: $GITLAB_TOKEN" "https://gitlab.example.com/api/v4/projects/<id>/protected_branches?name=${encodeURIComponent(br)}&push_access_level=0&merge_access_level=30&allow_force_push=false"`,
        "",
        "# Also consider a ruleset (newer): Settings > Rules > Rulesets; it can protect many branches by pattern.",
      ].join("\n"),
      "branch-protection.txt",
    );
  },
});

const cleanup = mk({
  kind: "gen",
  kh: "ឧបករណ៍រៀបចំផែនការសម្អាត Git Branch",
  ov: [
    "Plans a branch cleanup from git branch -vv: branches whose upstream is gone are candidates; the plan lists safe deletions (-d, merged only), a preview, and the force form only after confirmation. Protected names are never listed.",
    "រៀបចំផែនការសម្អាត branch ពី git branch -vv៖ branch ដែល upstream បាត់ជាបេក្ខជន ផែនការរាយការលុបដោយសុវត្ថិភាព (-d, merged ប៉ុណ្ណោះ) ការមើលជាមុន និងទម្រង់បង្ខំតែបន្ទាប់ពីបញ្ជាក់។ ឈ្មោះដែលបានការពារមិនត្រូវបានរាយទេ។",
  ],
  limPlus: lim("git branch -vv"),
  opts: [inp("Output of git branch -vv.", "លទ្ធផលនៃ git branch -vv។"), c("base"), c("confirm")],
  s: [{ input: SAMPLE_BRANCH_VV }, { input: SAMPLE_BRANCH_VV, confirm: true }],
  refs: R,
  run: (o, text) => {
    const base = bname(o, "base", "main");
    const bs = parseBranchVv(readLines(text)).filter((b) => !b.current && !b.remote && !PROTECTED.test(b.name));
    const gone = bs.filter((b) => b.gone).map((b) => b.name);
    if (!gone.length)
      return out(
        `No branch has a gone upstream; nothing to clean.\nOther local branches: ${bs.map((b) => b.name).join(", ") || "-"}`,
        "branch-cleanup.txt",
      );
    const g = (...a: string[]) => gitLine(a, "bash");
    return out(
      [
        `# Candidates (upstream deleted on the remote): ${gone.join(", ")}`,
        "",
        "# 1. Safe: deletes only branches already merged into the current branch",
        g("fetch", "--prune"),
        g("branch", "--delete", ...gone),
        "",
        destructive({
          warn: `Forced deletion of ${gone.join(", ")} removes branches that may hold commits found nowhere else.`,
          preview: [...gone.map((n) => g("log", "--oneline", `${base}..${n}`)), g("branch", "--no-merged", base)],
          backup: [g("bundle", "create", "before-cleanup.bundle", ...gone)],
          command: [g("branch", "--delete", "--force", ...gone)],
          confirm: o.bool("confirm"),
          recover: "git branch <name> <hash>, hashes are in git reflog",
        }),
      ].join("\n"),
      "branch-cleanup.txt",
    );
  },
});

const stale = mk({
  kind: "parse",
  kh: "ឧបករណ៍រក Git Branch ចាស់ហួសសម័យ",
  ov: [
    "Finds stale branches: those whose last commit is older than the chosen number of days, with the age, author and a deletion hint. Protected names are marked and never suggested for deletion.",
    "រក branch ចាស់ហួសសម័យ៖ ដែល commit ចុងក្រោយចាស់ជាងចំនួនថ្ងៃដែលបានជ្រើស ជាមួយអាយុ អ្នកនិពន្ធ និងគន្លឹះលុប។ ឈ្មោះដែលបានការពារត្រូវបានសម្គាល់ ហើយមិនត្រូវបានណែនាំឲ្យលុបទេ។",
  ],
  volatile: false,
  limPlus: lim(BRANCH_REF_COMMAND),
  opts: [inp("Output of the for-each-ref command.", "លទ្ធផលនៃពាក្យបញ្ជា for-each-ref។"), c("days", 90)],
  s: [
    { input: SAMPLE_BRANCH_REFS, days: 90 },
    { input: SAMPLE_BRANCH_REFS, days: 30 },
  ],
  refs: R,
  run: (o, text) => {
    const days = o.int("days", 90, 1, 36500);
    const ref = Date.parse("2026-01-15T12:00:00Z");
    const t0 = Number.isFinite(now()) ? now() : ref;
    const rows = parseBranchRefs(text)
      .filter((b) => b.date && !b.name.startsWith("origin/"))
      .map((b) => ({ b, age: (t0 - b.date!.ms) / 86400000 }))
      .filter((x) => x.age >= days)
      .sort((a, b) => b.age - a.age);
    if (!rows.length) return out(`No branch is older than ${days} days.`, "branch-stale.txt");
    return out(
      `${table(
        ["branch", "age (days)", "last author", "last subject", "note"],
        rows.map(({ b, age }) => [
          b.name,
          Math.floor(age),
          b.author,
          b.subject.slice(0, 40),
          PROTECTED.test(b.name) ? "protected, keep" : b.track.includes("gone") ? "upstream gone" : "check with the author",
        ]),
      )}\n\nReview, then delete merged ones with git branch --delete <name>.`,
      "branch-stale.txt",
    );
  },
});

const listDetector = (kind: "merged" | "unmerged") =>
  mk({
    kind: "parse",
    kh: kind === "merged" ? "ឧបករណ៍រក Git Branch ដែលបាន Merge" : "ឧបករណ៍រក Git Branch ដែលមិនទាន់ Merge",
    ov:
      kind === "merged"
        ? [
            "Reads git branch --merged <base> and lists the branches that are safe to delete (all commits are already in the base), skipping protected names, with the delete commands.",
            "អាន git branch --merged <base> ហើយរាយ branch ដែលអាចលុបបានដោយសុវត្ថិភាព (commit ទាំងអស់នៅក្នុង base រួចហើយ) រំលងឈ្មោះដែលបានការពារ ជាមួយពាក្យបញ្ជាលុប។",
          ]
        : [
            "Reads git branch --no-merged <base> and lists branches with work that is not in the base yet, with the commands to review each one and the ways to finish or drop it.",
            "អាន git branch --no-merged <base> ហើយរាយ branch ដែលមានការងារមិនទាន់នៅក្នុង base ជាមួយពាក្យបញ្ជាពិនិត្យនីមួយៗ និងវិធីបញ្ចប់ ឬបោះបង់។",
          ],
    limPlus: lim(kind === "merged" ? "git branch --merged main" : "git branch --no-merged main"),
    opts: [
      inp(
        `Output of git branch --${kind === "merged" ? "merged" : "no-merged"}.`,
        `លទ្ធផលនៃ git branch --${kind === "merged" ? "merged" : "no-merged"}។`,
      ),
      c("base"),
      c("remote"),
    ],
    s: [{ input: "* main\n  feature/done\n  bugfix/old\n  develop" }, { input: "  feature/wip\n  experiment/x", base: "develop" }],
    refs: R,
    run: (o, text) => {
      const base = bname(o, "base", "main");
      const names = branchNames(text).filter((n) => n !== base);
      const g = (...a: string[]) => gitLine(a, "bash");
      if (kind === "merged") {
        const del = names.filter((n) => !PROTECTED.test(n));
        const skipped = names.filter((n) => PROTECTED.test(n));
        return out(
          [
            `Merged into ${base}: ${names.length}  safe to delete: ${del.length}${skipped.length ? `  protected, kept: ${skipped.join(", ")}` : ""}`,
            "",
            ...(del.length
              ? [
                  "# local (git refuses if a branch is not fully merged)",
                  g("branch", "--delete", ...del),
                  `# remote (preview first)`,
                  g("push", "--dry-run", "--delete", line(o, "remote", "origin", true), ...del),
                ]
              : ["Nothing to delete."]),
          ].join("\n"),
          "branch-merged.txt",
        );
      }
      return out(
        [
          `Not merged into ${base}: ${names.length}`,
          "",
          ...names.flatMap((n) => [`# ${n}`, g("log", "--oneline", `${base}..${n}`), g("diff", "--stat", `${base}...${n}`)]),
          "",
          "# Finish: merge or open a pull request. Drop: only after review (git branch --delete --force needs a confirmed decision).",
        ].join("\n"),
        "branch-unmerged.txt",
      );
    },
  });

const sync = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Synchronization របស់ Git Branch",
  ov: [
    "Generates the commands that update a feature branch from its base branch: fetch, then merge or rebase, with conflict handling and the force-with-lease push a rebase needs.",
    "បង្កើតពាក្យបញ្ជាដែលធ្វើបច្ចុប្បន្នភាព feature branch ពី branch មូលដ្ឋានរបស់វា៖ fetch បន្ទាប់មក merge ឬ rebase ជាមួយការដោះស្រាយ conflict និង push force-with-lease ដែល rebase ត្រូវការ។",
  ],
  opts: [
    c("branch", "feature/login"),
    c("base"),
    c("remote"),
    se("strategy", ["merge", "rebase"], "merge", "How to bring the base in.", "វិធីនាំ base ចូល។"),
    c("shell"),
  ],
  s: [
    { branch: "feature/login", base: "main" },
    { branch: "feature/login", base: "main", strategy: "rebase" },
  ],
  refs: R,
  run: (o) => {
    const sh = SH(o);
    const b = bname(o, "branch", "feature/login");
    const base = bname(o, "base", "main");
    const rm = line(o, "remote", "origin", true);
    const g = (...a: string[]) => gitLine(a, sh);
    const rb = o.str("strategy", "merge") === "rebase";
    return out(
      [
        g("fetch", rm),
        g("switch", b),
        rb ? g("rebase", `${rm}/${base}`) : g("merge", `${rm}/${base}`),
        "",
        "# On conflicts: fix the files, git add them, then",
        rb ? g("rebase", "--continue") + "   # or: " + g("rebase", "--abort") : g("commit") + "   # or: " + g("merge", "--abort"),
        "",
        rb
          ? "# A rebase rewrote the branch: the push needs the lease (never a plain --force)\n" +
            g("push", "--force-with-lease", "--force-if-includes", rm, b)
          : g("push", rm, b),
      ].join("\n"),
      "branch-sync.txt",
    );
  },
});

const recovery = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជាស្តារ Git Branch",
  ov: [
    "Generates the read-only commands that find a deleted branch's last commit (reflog, fsck) and the command that recreates the branch at that hash.",
    "បង្កើតពាក្យបញ្ជាអានតែប៉ុណ្ណោះដែលរក commit ចុងក្រោយរបស់ branch ដែលបានលុប (reflog, fsck) និងពាក្យបញ្ជាដែលបង្កើត branch ឡើងវិញនៅ hash នោះ។",
  ],
  opts: [
    c("branch", "feature/lost"),
    tx("hash", "", "Hash of the last commit when you know it.", "hash នៃ commit ចុងក្រោយនៅពេលអ្នកដឹង។"),
    c("shell"),
  ],
  s: [{ branch: "feature/lost" }, { branch: "feature/lost", hash: "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d" }],
  refs: [...R, "git-reflog", "git-fsck"],
  run: (o) => {
    const sh = SH(o);
    const b = bname(o, "branch", "feature/lost");
    const h = line(o, "hash");
    if (h && !/^[0-9a-f]{7,64}$/i.test(h)) fail("aBadValue", { name: "hash" });
    const g = (...a: string[]) => gitLine(a, sh);
    return out(
      [
        "# 1. Where was it? (read-only)",
        g("reflog", "--date=iso"),
        g("reflog", "show", "--all"),
        "# commits that nothing points to any more",
        g("fsck", "--lost-found", "--no-reflogs"),
        "",
        "# 2. Look at the candidate",
        ...(h ? [g("show", "--stat", h), g("log", "--oneline", "-5", h)] : ["git show --stat <hash>"]),
        "",
        "# 3. Bring the branch back",
        h ? g("branch", b, h) : g("branch", b, "<hash>"),
        "# remote copy still there? git fetch origin and git switch " + b,
      ].join("\n"),
      "branch-recovery.txt",
    );
  },
});

export const branchMoreTools: Record<string, GitTool> = {
  "git-branch-comparison": comparison,
  "git-branch-difference-analyzer": difference,
  "git-branch-divergence-analyzer": divergence,
  "git-branch-dependency-analyzer": dependency,
  "git-branch-history-visualizer": history,
  "git-branch-graph-visualizer": graphViz,
  "git-branch-protection-configuration-generator": protection,
  "git-branch-cleanup-planner": cleanup,
  "git-stale-branch-detector": stale,
  "git-merged-branch-detector": listDetector("merged"),
  "git-unmerged-branch-detector": listDetector("unmerged"),
  "git-branch-synchronization-generator": sync,
  "git-branch-recovery-command-generator": recovery,
};
