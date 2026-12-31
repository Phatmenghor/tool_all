/* Pull request and merge request tools (agent C), part 1: titles, descriptions, templates, checklists and summaries for both hosts. */
import { bo, inp, invalid, lines, nu, out, se, tool, tx, type GitOption, type GitTool } from "../core/c-kit";
import { SAMPLE_LOG } from "../core/c-samples";
import { buildConventional, DEFAULT_TYPES, parseConventional } from "../core/conventional";
import { reviewMoreTools } from "./review-more";

type Host = "pr" | "mr";
const H = (h: Host) =>
  h === "pr"
    ? {
        en: "pull request",
        kh: "pull request",
        Kh: "pull request",
        refs: ["github-pull-requests", "git-pretty-formats"],
        tpl: ".github/pull_request_template.md",
      }
    : {
        en: "merge request",
        kh: "merge request",
        Kh: "merge request",
        refs: ["gitlab-merge-requests", "git-pretty-formats"],
        tpl: ".gitlab/merge_request_templates/Default.md",
      };
const slugOf = (h: Host, kind: string) => `${h === "pr" ? "pull" : "merge"}-request-${kind}`;
const rel = (h: Host, ...k: string[]) => k.map((x) => slugOf(h, x));

const TYPES = [...DEFAULT_TYPES];
const typeOpt = (): GitOption =>
  se("type", TYPES, "feat", "Change type (Conventional Commits).", "ប្រភេទការផ្លាស់ប្តូរ (Conventional Commits)។");

/** Turns free text into a short imperative-looking description (no trailing dot, lower-case start). */
export function tidy(text: string, max: number): string {
  let s = text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.。]+$/, "");
  s = s.replace(
    /^(?:fixed|fixes|fix|added|adds|add|updated|updates|update|removed|removes|remove|changed|changes|change)\b/i,
    (m) =>
      ({
        fixed: "fix",
        fixes: "fix",
        added: "add",
        adds: "add",
        updated: "update",
        updates: "update",
        removed: "remove",
        removes: "remove",
        changed: "change",
        changes: "change",
      })[m.toLowerCase()] ?? m.toLowerCase(),
  );
  if (/^[A-Z][a-z]/.test(s)) s = s[0].toLowerCase() + s.slice(1);
  if (s.length > max) s = `${s.slice(0, Math.max(1, max - 1)).replace(/\s+\S*$/, "")}...`;
  return s;
}
const scopeOk = (s: string) => (/^[A-Za-z0-9._/-]{0,30}$/.test(s) ? s : invalid("scope may use letters, digits, . _ / - (max 30)"));
const ticketOk = (s: string) => (/^(?:[A-Z][A-Z0-9]+-\d+|#?\d+|)$/.test(s) ? s : invalid("ticket must look like PROJ-123 or #42"));

const titleTool = (h: Host): GitTool =>
  tool({
    kh: h === "pr" ? "កម្មវិធីបង្កើតចំណងជើង Pull Request" : "កម្មវិធីបង្កើតចំណងជើង Merge Request",
    kind: "gen",
    subj: [
      `a ${H(h).en} title (Conventional Commits style, short, with an optional ticket)`,
      `ចំណងជើង ${H(h).kh} (រចនាប័ទ្ម Conventional Commits ខ្លី ជាមួយ ticket ស្រេចចិត្ត)`,
    ],
    input: true,
    options: [
      inp(
        "What the change does, in a sentence. The first non-empty line is used.",
        "អ្វីដែលការផ្លាស់ប្តូរធ្វើ ក្នុងមួយប្រយោគ។ បន្ទាត់មិនទទេដំបូងត្រូវបានប្រើ។",
      ),
      typeOpt(),
      tx("scope", "", "Optional scope, for example api or auth.", "scope ស្រេចចិត្ត ឧទាហរណ៍ api ឬ auth។"),
      tx("ticket", "", "Optional ticket such as PROJ-123 or #42, added in brackets.", "ticket ស្រេចចិត្តដូចជា PROJ-123 ឬ #42 ដាក់ក្នុងតង្កៀប។"),
      bo("breaking", false, "Mark as a breaking change (!).", "សម្គាល់ជាការផ្លាស់ប្តូរបំបែក (!)។"),
      nu("max", 72, 30, 120, "Maximum title length.", "ប្រវែងចំណងជើងអតិបរមា។"),
      ...(h === "mr" ? [bo("draft", false, "Prefix with Draft: so it cannot be merged yet.", "ដាក់ Draft: ពីមុខ ដើម្បីកុំឱ្យ merge បាន។")] : []),
    ],
    samples: [
      { input: "Added search endpoint for users", type: "feat", scope: "api", ticket: "PROJ-123" },
      { input: "fixes the crash when the token has expired.", type: "fix", breaking: true, max: 60 },
    ],
    related: [
      `${H(h).en === "pull request" ? "merge" : "pull"}-request-title-generator`,
      ...rel(h, "description-generator", "summary-generator"),
    ],
    refs: [...H(h).refs, "conventional-commits"],
    run: (o, text) => {
      const first = lines(text)[0];
      const type = o.choice("type", TYPES as readonly string[], "feat");
      const scope = scopeOk((o.str("scope", "") ?? "").trim());
      const ticket = ticketOk((o.str("ticket", "") ?? "").trim());
      const max = o.int("max", 72, 30, 120);
      const draft = h === "mr" && o.bool("draft", false);
      const fixed =
        (draft ? "Draft: " : "").length +
        type.length +
        (scope ? scope.length + 2 : 0) +
        (o.bool("breaking", false) ? 1 : 0) +
        2 +
        (ticket ? ticket.length + 3 : 0);
      const desc = tidy(first, Math.max(10, max - fixed));
      let t = buildConventional({ type, scope, breaking: o.bool("breaking", false), description: desc });
      if (ticket) t += ` (${ticket})`;
      if (draft) t = `Draft: ${t}`;
      return out(`${t}\n\nlength: ${t.length}/${max}${t.length > max ? " (over the limit, shorten the sentence)" : ""}`, "title.txt");
    },
  });

const descTool = (h: Host): GitTool =>
  tool({
    kh: h === "pr" ? "កម្មវិធីបង្កើតការពិពណ៌នា Pull Request" : "កម្មវិធីបង្កើតការពិពណ៌នា Merge Request",
    kind: "gen",
    subj: [
      `a ${H(h).en} description (summary, changes, how to test, risk, checklist)`,
      `ការពិពណ៌នា ${H(h).kh} (សង្ខេប ការផ្លាស់ប្តូរ របៀបសាកល្បង ហានិភ័យ បញ្ជីត្រួតពិនិត្យ)`,
    ],
    input: true,
    options: [
      inp("One change per line (what changed). The first line becomes the summary.", "មួយការផ្លាស់ប្តូរក្នុងមួយបន្ទាត់។ បន្ទាត់ដំបូងក្លាយជាសេចក្តីសង្ខេប។"),
      tx("why", "", "Why the change is needed (optional).", "ហេតុអ្វីបានជាត្រូវការការផ្លាស់ប្តូរ (ស្រេចចិត្ត)។"),
      tx("test", "npm test", "How a reviewer can test it.", "របៀបដែលអ្នកត្រួតពិនិត្យអាចសាកល្បង។"),
      tx("issue", "", "Issue number or key to close, for example 42 or PROJ-9.", "លេខ issue ឬ key ដែលត្រូវបិទ ឧទាហរណ៍ 42 ឬ PROJ-9។"),
      bo("breaking", false, "Describe a breaking change section.", "បន្ថែមផ្នែកការផ្លាស់ប្តូរបំបែក។"),
      bo("screens", false, "Add a screenshots section.", "បន្ថែមផ្នែករូបថតអេក្រង់។"),
    ],
    samples: [
      {
        input: "Add user search endpoint\nIndex the users table by name\nDocument the new query parameters",
        why: "Support autocomplete in the admin screen",
        issue: "42",
      },
      { input: "Rename getUser to getUserById", breaking: true, screens: true, test: "pnpm test --filter api", issue: "PROJ-9" },
    ],
    related: [...rel(h, "title-generator", "template-generator", "checklist-generator")],
    refs: [...H(h).refs],
    run: (o, text) => {
      const ls = lines(text).map((l) => l.replace(/^[-*]\s+/, ""));
      const issue = (o.str("issue", "") ?? "").trim();
      if (issue && !/^(?:[A-Z][A-Z0-9]+-\d+|#?\d+)$/.test(issue)) invalid("issue must look like 42 or PROJ-9");
      const why = (o.str("why", "") ?? "").trim();
      const test = (o.str("test", "") ?? "").trim();
      const p: string[] = ["## Summary", "", tidy(ls[0], 200), "", "## Changes", "", ...ls.map((l) => `- ${l}`)];
      if (why) p.push("", "## Why", "", why);
      p.push("", "## How to test", "", "```", test || "describe the steps", "```");
      if (o.bool("breaking", false)) p.push("", "## Breaking changes", "", "- What breaks:", "- Migration path:");
      if (o.bool("screens", false)) p.push("", "## Screenshots", "", "| Before | After |", "|---|---|", "|  |  |");
      p.push(
        "",
        "## Risk and rollback",
        "",
        "- Risk: low / medium / high (explain)",
        "- Rollback: revert this change; no data migration",
        "",
        "## Checklist",
        "",
        "- [ ] Tests added or updated",
        "- [ ] Docs updated",
        "- [ ] No secrets or credentials in the diff",
      );
      if (issue) p.push("", `Closes ${/^\d+$/.test(issue) ? `#${issue}` : issue}`);
      return out(p.join("\n"), "description.md", {}, "text/markdown");
    },
  });

const SECTIONS = ["summary", "changes", "testing", "screenshots", "breaking", "checklist", "related"];
const templateTool = (h: Host): GitTool =>
  tool({
    kh: h === "pr" ? "កម្មវិធីបង្កើតគំរូ Pull Request" : "កម្មវិធីបង្កើតគំរូ Merge Request",
    kind: "gen",
    subj: [`a ${H(h).en} template file (${H(h).tpl})`, `ឯកសារគំរូ ${H(h).kh} (${H(h).tpl})`],
    options: [
      tx(
        "sections",
        SECTIONS.join(", "),
        `Comma-separated sections from: ${SECTIONS.join(", ")}.`,
        `ផ្នែកដែលបំបែកដោយក្បៀស៖ ${SECTIONS.join(", ")}។`,
      ),
      se("kind", ["general", "bugfix", "feature"], "general", "Template flavor.", "ប្រភេទគំរូ។"),
      ...(h === "mr"
        ? [tx("labels", "", "Labels added by quick action, for example bug, backend.", "ស្លាកដែលបន្ថែមដោយ quick action ឧទាហរណ៍ bug, backend។")]
        : []),
    ],
    samples: [{}, { sections: "summary, testing, checklist", kind: "bugfix", ...(h === "mr" ? { labels: "bug, backend" } : {}) }],
    related: rel(h, "description-generator", "checklist-generator", "title-generator"),
    refs: [...H(h).refs, "github-templates"],
    run: (o) => {
      const want = (o.str("sections", SECTIONS.join(", ")) ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const s of want) if (!SECTIONS.includes(s)) invalid(`unknown section "${s.slice(0, 30)}"`);
      const kind = o.choice("kind", ["general", "bugfix", "feature"] as const, "general");
      const body: Record<string, string[]> = {
        summary: [
          "## Summary",
          "",
          kind === "bugfix" ? "What was broken, and what is the root cause?" : "What does this change do, and why?",
        ],
        changes: ["## Changes", "", "- "],
        testing: [
          "## How was this tested?",
          "",
          kind === "bugfix" ? "- [ ] Added a test that fails without the fix" : "- [ ] Unit tests",
          "- [ ] Manual steps:",
        ],
        screenshots: ["## Screenshots", "", "Before / after, if the UI changed."],
        breaking: ["## Breaking changes", "", "None. (Describe the impact and the migration if there are any.)"],
        checklist: [
          "## Checklist",
          "",
          "- [ ] I have read the contributing guide",
          "- [ ] Tests pass locally",
          "- [ ] Docs are updated",
          "- [ ] No secrets in the diff",
        ],
        related: ["## Related", "", "Closes #"],
      };
      const labels =
        h === "mr"
          ? (o.str("labels", "") ?? "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
      for (const l of labels) if (!/^[\w .:-]{1,40}$/.test(l)) invalid(`label "${l.slice(0, 20)}" is not allowed`);
      const text = want.map((s) => body[s].join("\n")).join("\n\n");
      return out(
        `${text}${labels.length ? `\n\n/label ${labels.map((l) => `~"${l}"`).join(" ")}` : ""}`,
        "pull_request_template.md",
        {},
        "text/markdown",
      );
    },
  });

const KINDS = ["feature", "bugfix", "refactor", "docs", "release"];
const checklistTool = (h: Host): GitTool =>
  tool({
    kh: h === "pr" ? "កម្មវិធីបង្កើតបញ្ជីត្រួតពិនិត្យ Pull Request" : "កម្មវិធីបង្កើតបញ្ជីត្រួតពិនិត្យ Merge Request",
    kind: "gen",
    subj: [
      `a ${H(h).en} checklist for the author, adapted to the kind of change`,
      `បញ្ជីត្រួតពិនិត្យ ${H(h).kh} សម្រាប់អ្នកនិពន្ធ ដែលសម្របតាមប្រភេទការផ្លាស់ប្តូរ`,
    ],
    options: [
      se("kind", KINDS, "feature", "Kind of change.", "ប្រភេទការផ្លាស់ប្តូរ។"),
      bo("security", true, "Include security items.", "រួមបញ្ចូលចំណុចសុវត្ថិភាព។"),
      bo("migration", false, "Include database migration items.", "រួមបញ្ចូលចំណុចការធ្វើចំណាកស្រុកមូលដ្ឋានទិន្នន័យ។"),
      bo("ui", false, "Include UI and accessibility items.", "រួមបញ្ចូលចំណុច UI និងភាពងាយស្រួលប្រើ។"),
    ],
    samples: [{ kind: "feature" }, { kind: "bugfix", migration: true, ui: true, security: false }],
    related:
      h === "pr"
        ? ["pull-request-review-checklist-generator", "pull-request-template-generator", "pull-request-description-generator"]
        : ["merge-request-template-generator", "merge-request-description-generator", "pull-request-review-checklist-generator"],
    refs: [...H(h).refs],
    run: (o) => {
      const k = o.choice("kind", KINDS as readonly string[], "feature");
      const c = [
        "The change is small and focused; unrelated changes are split out",
        "Title and description explain what and why",
        "Tests added or updated and passing",
        "Documentation or changelog updated if users notice",
      ];
      if (k === "bugfix") c.push("A regression test fails without the fix", "Root cause is explained");
      if (k === "feature") c.push("Feature flag or safe default considered", "Error and empty states handled");
      if (k === "refactor") c.push("No behavior change; tests unchanged or only moved", "Public API unchanged");
      if (k === "docs") c.push("Links and code samples checked", "Spelling and tone consistent");
      if (k === "release") c.push("Version and changelog bumped", "Tag and release notes prepared", "Rollback plan written");
      if (o.bool("security", true))
        c.push(
          "No secrets, tokens or personal data in the diff",
          "Inputs validated; no new injection paths",
          "New dependencies reviewed (license, maintenance)",
        );
      if (o.bool("migration", false))
        c.push(
          "Migration is reversible or backed up",
          "Migration runs on a copy of production data size",
          "Old and new code work during the rollout",
        );
      if (o.bool("ui", false)) c.push("Keyboard and screen reader checked", "Works on small screens and dark mode");
      return out(
        `## ${H(h).en[0].toUpperCase()}${H(h).en.slice(1)} checklist (${k})\n\n${c.map((x) => `- [ ] ${x}`).join("\n")}`,
        "checklist.md",
        {},
        "text/markdown",
      );
    },
  });

export function summarizeLog(text: string): { groups: Record<string, string[]>; breaking: string[]; count: number } {
  const groups: Record<string, string[]> = {};
  const breaking: string[] = [];
  let count = 0;
  for (const l of lines(text)) {
    const subject = l
      .replace(/^[0-9a-f]{7,40}\s+/, "")
      .replace(/^[*|\\/ ]+/, "")
      .trim();
    if (!subject) continue;
    count += 1;
    const p = parseConventional(subject);
    const c = p.commit;
    const type = c ? c.type : "other";
    const text2 = c ? c.description : subject;
    (groups[type] ??= []).push(text2);
    if (c?.breaking) breaking.push(text2);
  }
  if (count === 0) invalid("no commit subjects found");
  return { groups, breaking, count };
}
const HEAD: Record<string, string> = {
  feat: "Features",
  fix: "Fixes",
  perf: "Performance",
  docs: "Documentation",
  refactor: "Refactoring",
  test: "Tests",
  build: "Build",
  ci: "CI",
  chore: "Chores",
  style: "Style",
  revert: "Reverts",
  other: "Other changes",
};
const summaryTool = (h: Host): GitTool =>
  tool({
    kh: h === "pr" ? "កម្មវិធីបង្កើតសេចក្តីសង្ខេប Pull Request" : "កម្មវិធីបង្កើតសេចក្តីសង្ខេប Merge Request",
    kind: "analyze",
    subj: [
      `a list of commit subjects (the output of git log --oneline) as a grouped ${H(h).en} summary`,
      `បញ្ជីប្រធានបទ commit (លទ្ធផល git log --oneline) ជាសេចក្តីសង្ខេប ${H(h).kh} ដែលដាក់ជាក្រុម`,
    ],
    input: true,
    options: [
      inp(
        "Paste git log --oneline output (hashes optional), one commit per line.",
        "បិទភ្ជាប់លទ្ធផល git log --oneline (hash ស្រេចចិត្ត) មួយ commit ក្នុងមួយបន្ទាត់។",
      ),
    ],
    samples: [
      { input: SAMPLE_LOG },
      { input: "feat(ui): dark mode\nfeat(ui): density setting\nfix: layout shift on load\nRevert the flaky cache change" },
    ],
    related: [slugOf(h, "description-generator"), slugOf(h, "title-generator"), "pull-request-diff-analyzer"],
    refs: [...H(h).refs, "conventional-commits"],
    run: (_o, text) => {
      const s = summarizeLog(text);
      const keys = Object.keys(s.groups).sort((a, b) => Object.keys(HEAD).indexOf(a) - Object.keys(HEAD).indexOf(b));
      const p = [`## Summary (${s.count} commits)`, ""];
      if (s.breaking.length) p.push("**Breaking changes**", ...s.breaking.map((b) => `- ${b}`), "");
      for (const k of keys) p.push(`### ${HEAD[k] ?? k}`, ...s.groups[k].map((x) => `- ${x}`), "");
      return out(p.join("\n").trimEnd(), "summary.md", { commits: s.count }, "text/markdown");
    },
  });

const reviewChecklist = tool({
  kh: "កម្មវិធីបង្កើតបញ្ជីត្រួតពិនិត្យសម្រាប់អ្នកត្រួតពិនិត្យ Pull Request",
  kind: "gen",
  subj: ["a reviewer checklist for a pull or merge request, by focus area", "បញ្ជីត្រួតពិនិត្យសម្រាប់អ្នកត្រួតពិនិត្យ pull ឬ merge request តាមតំបន់ផ្តោត"],
  options: [
    tx(
      "focus",
      "design, correctness, tests, security, readability",
      "Comma-separated focus areas: design, correctness, tests, security, performance, readability, docs, operations.",
      "តំបន់ផ្តោតដែលបំបែកដោយក្បៀស៖ design, correctness, tests, security, performance, readability, docs, operations។",
    ),
  ],
  samples: [{}, { focus: "security, performance, operations" }],
  related: ["pull-request-checklist-generator", "git-code-review-workflow-generator", "pull-request-review-comment-generator"],
  refs: ["github-pull-requests", "gitlab-merge-requests"],
  run: (o) => {
    const ALL: Record<string, string[]> = {
      design: ["Does the change fit the existing architecture?", "Is the scope right: nothing missing, nothing unrelated?"],
      correctness: ["Edge cases and error paths handled?", "Concurrency, null and empty inputs, time zones, encoding?"],
      tests: ["Do tests cover the new behavior and the failure case?", "Are tests deterministic and readable?"],
      security: [
        "Input validated and output encoded?",
        "Authorization checked on every new endpoint?",
        "No secrets, no sensitive data in logs?",
      ],
      performance: ["Queries bounded and indexed? No N+1?", "Large inputs or loops handled?"],
      readability: ["Names say what things are?", "Could a new teammate follow this in six months?"],
      docs: ["README, API docs and changelog updated?", "Comments explain why, not what?"],
      operations: ["Config, flags and migrations safe to roll out and roll back?", "Metrics, logs and alerts for the new path?"],
    };
    const want = (o.str("focus", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (want.length === 0) invalid("choose at least one focus area");
    const p: string[] = ["## Reviewer checklist"];
    for (const f of want) {
      if (!ALL[f]) invalid(`unknown focus "${f.slice(0, 30)}"`);
      p.push("", `### ${f[0].toUpperCase()}${f.slice(1)}`, ...ALL[f].map((x) => `- [ ] ${x}`));
    }
    return out(p.join("\n"), "review-checklist.md", {}, "text/markdown");
  },
});

export const reviewTools: Record<string, GitTool> = {
  "pull-request-title-generator": titleTool("pr"),
  "pull-request-description-generator": descTool("pr"),
  "pull-request-template-generator": templateTool("pr"),
  "pull-request-checklist-generator": checklistTool("pr"),
  "pull-request-summary-generator": summaryTool("pr"),
  "pull-request-review-checklist-generator": reviewChecklist,
  "merge-request-title-generator": titleTool("mr"),
  "merge-request-description-generator": descTool("mr"),
  "merge-request-template-generator": templateTool("mr"),
  "merge-request-checklist-generator": checklistTool("mr"),
  "merge-request-summary-generator": summaryTool("mr"),
  ...reviewMoreTools,
};
