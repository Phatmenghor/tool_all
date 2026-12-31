/* Git Commit Tools part 2 (agent A): type, scope, subject, description, breaking change, footer, trailer, sign-off and co-author helpers. */
import {} from "../core/git-cli";
import { c, fail, inp, line, mk, need, out, readLines, se, table, tx, type GitTool } from "../core/git-common";
import { buildConventional } from "../core/conventional";

import { R, SH, TYPES, commitCmd, g, oneLine } from "../core/a-commit-kit";

const TYPE_HINTS: [string, RegExp, string][] = [
  ["feat", /\b(add|new|introduc|support|implement|feature|allow)\w*/i, "adds a capability users can see"],
  ["fix", /\b(fix|bug|crash|error|broken|wrong|regress|typo|null|leak)\w*/i, "corrects wrong behaviour"],
  ["docs", /\b(doc|readme|comment|guide|changelog)\w*/i, "only documentation changes"],
  ["style", /\b(format|whitespace|lint|prettier|indent|semicolon)\w*/i, "formatting without behaviour change"],
  ["refactor", /\b(refactor|restructur|rename|extract|simplif|clean ?up|reorganiz)\w*/i, "code change without behaviour change"],
  ["perf", /\b(perf|faster|speed|optimi[sz]|cache|latency|memory)\w*/i, "improves performance"],
  ["test", /\b(test|spec|coverage|mock|fixture)\w*/i, "tests only"],
  ["build", /\b(build|webpack|vite|gradle|maven|dependenc|package\.json|bump|npm|upgrade)\w*/i, "build system or dependencies"],
  ["ci", /\b(ci|pipeline|workflow|github actions|jenkins|gitlab-ci)\b/i, "continuous integration configuration"],
  ["revert", /\brevert\b/i, "undoes an earlier commit"],
  ["chore", /\b(chore|maintenance|housekeeping|gitignore|tooling)\b/i, "other maintenance"],
];
const typeSelector = mk({
  kind: "parse",
  kh: "ឧបករណ៍ជ្រើសរើសប្រភេទ Git Commit",
  ov: [
    "Suggests the Conventional Commit type for a description of the change by matching keywords, ranks the candidates with the reason and shows the version bump of the best one.",
    "ណែនាំប្រភេទ Conventional Commit សម្រាប់ការពិពណ៌នាអំពីការផ្លាស់ប្តូរដោយផ្គូផ្គងពាក្យគន្លឹះ ចាត់ថ្នាក់បេក្ខជនជាមួយហេតុផល ហើយបង្ហាញការកើនជំនាន់របស់ប្រភេទល្អបំផុត។",
  ],
  limPlus: ["It is a keyword heuristic: always confirm the choice.", "វាជាវិធីសាស្ត្រពាក្យគន្លឹះ៖ បញ្ជាក់ជម្រើសជានិច្ច។"],
  opts: [
    inp(
      "Describe the change, for example: fix crash when the cart is empty.",
      "ពិពណ៌នាអំពីការផ្លាស់ប្តូរ ឧទាហរណ៍៖ fix crash when the cart is empty។",
    ),
  ],
  s: [{ input: "fix crash when the cart is empty" }, { input: "add dark mode toggle and update the README" }],
  refs: R,
  run: (_o, text) => {
    const t = need(text);
    const hits = TYPE_HINTS.map(([ty, re, why]) => ({ ty, why, n: (t.match(new RegExp(re.source, "gi")) ?? []).length }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n);
    const best = hits[0]?.ty ?? "chore";
    return out(
      [
        `Suggested type: ${best}${hits.length ? "" : " (no keyword matched; chore is the safe fallback)"}`,
        `Version bump: ${best === "feat" ? "minor" : best === "fix" || best === "perf" ? "patch" : "none (add ! for a breaking change: major)"}`,
        "",
        ...hits.map((h) => `${h.ty.padEnd(9)} ${h.n} match(es)  ${h.why}`),
        "",
        "Types: " + TYPES.join(", "),
      ].join("\n"),
      "commit-type.txt",
    );
  },
});

const scopeGen = mk({
  kind: "parse",
  kh: "ឧបករណ៍បង្កើត Scope របស់ Git Commit",
  ov: [
    "Suggests commit scopes from a list of changed paths (git diff --name-only): the common directory, package or module names, ranked by number of files. Generic directories like src are skipped.",
    "ណែនាំ scope របស់ commit ពីបញ្ជីផ្លូវដែលបានផ្លាស់ប្តូរ (git diff --name-only)៖ ថតរួម ឈ្មោះកញ្ចប់ ឬម៉ូឌុល តម្រៀបតាមចំនួនឯកសារ។ ថតទូទៅដូចជា src ត្រូវបានរំលង។",
  ],
  opts: [inp("Changed paths, one per line.", "ផ្លូវដែលបានផ្លាស់ប្តូរ មួយក្នុងមួយបន្ទាត់។")],
  s: [
    { input: "src/api/client.ts\nsrc/api/types.ts\ntests/api/client.test.ts\nREADME.md" },
    { input: "packages/ui/Button.tsx\npackages/ui/theme.ts\npackages/core/index.ts" },
  ],
  refs: R,
  run: (_o, text) => {
    const skip = new Set([
      "src",
      "lib",
      "app",
      "test",
      "tests",
      "spec",
      "packages",
      "apps",
      "internal",
      "pkg",
      "cmd",
      "main",
      "java",
      "com",
    ]);
    const m = new Map<string, number>();
    for (const p of readLines(text)) {
      const parts = p.replace(/^\.?\//, "").split("/");
      const dirs = parts.slice(0, -1).filter((x) => !skip.has(x.toLowerCase()) && !x.startsWith("."));
      const sc = dirs[0] ?? (parts.length === 1 ? parts[0].replace(/\..*$/, "").toLowerCase() || "root" : "root");
      m.set(sc, (m.get(sc) ?? 0) + 1);
    }
    const r = [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return out(
      [
        `Suggested scope: ${r[0][0]}${r.length > 3 ? "   (many areas touched: consider splitting the commit)" : ""}`,
        "",
        table(
          ["scope", "files"],
          r.map(([k, v]) => [k, v]),
        ),
      ].join("\n"),
      "commit-scope.txt",
    );
  },
});

const subjectAnalyzer = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគប្រធានបទ Git Commit",
  ov: [
    "Analyses subject lines: length, case, trailing punctuation, tense, vague words and issue references, one report per line with a score out of 100.",
    "វិភាគបន្ទាត់ប្រធានបទ៖ ប្រវែង អក្សរ ចុងវណ្ណយុត្តិ កាល ពាក្យមិនច្បាស់ និងឯកសារយោង issue មួយរបាយការណ៍ក្នុងមួយបន្ទាត់ ជាមួយពិន្ទុក្នុង 100។",
  ],
  opts: [inp("One subject line per line.", "បន្ទាត់ប្រធានបទមួយក្នុងមួយបន្ទាត់។")],
  s: [{ input: "Add range support to the parser\nfixed stuff.\nwip" }, { input: "feat(api): add export (#12)\nUpdate" }],
  refs: R,
  run: (_o, text) => {
    const rows = readLines(text).map((s) => {
      let score = 100;
      const n: string[] = [];
      const hit = (cond: boolean, pts: number, msg: string) => {
        if (cond) {
          score -= pts;
          n.push(msg);
        }
      };
      const body = s.replace(/^\w+(\([^)]*\))?!?:\s*/, "");
      hit(s.length > 72, 30, "over 72");
      hit(s.length > 50 && s.length <= 72, 10, "over 50");
      hit(s.length < 10, 25, "too short");
      hit(/[.!?]$/.test(s), 10, "ends with punctuation");
      hit(/^[a-z]/.test(body) && !/^\w+(\([^)]*\))?!?:/.test(s), 10, "lowercase start");
      hit(/^(added|fixed|updated|removed|changed|adds|fixes|updates|adding|fixing)\b/i.test(body), 15, "not imperative");
      hit(/^(wip|stuff|misc|tmp|asdf|update|fix|changes?)\.?$/i.test(body.trim()) || /\b(stuff|things?|misc)\b/i.test(body), 25, "vague");
      return [Math.max(0, score), s.length, n.join("; ") || "good", s.slice(0, 60)];
    });
    return out(table(["score", "length", "notes", "subject"], rows), "commit-subject.txt");
  },
});

const descGen = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការពិពណ៌នា Git Commit",
  ov: [
    "Builds imperative commit descriptions from a verb and an object (and optional place), offers variants of different length and checks the 50 and 72 character limits.",
    "បង្កើតការពិពណ៌នា commit ជាទម្រង់បញ្ជាពីកិរិយាសព្ទ និងវត្ថុ (និងកន្លែងជាជម្រើស) ផ្តល់ទម្រង់ប្រវែងផ្សេងគ្នា និងពិនិត្យដែនកំណត់ 50 និង 72 តួអក្សរ។",
  ],
  opts: [
    se(
      "verb",
      ["add", "fix", "remove", "update", "rename", "move", "refactor", "document", "optimize", "revert", "bump", "handle"],
      "add",
      "Verb in the imperative.",
      "កិរិយាសព្ទជាទម្រង់បញ្ជា។",
    ),
    tx("object", "export button", "What is changed.", "អ្វីដែលត្រូវបានផ្លាស់ប្តូរ។"),
    tx("place", "", "Where (module, page); empty for none.", "កន្លែង (ម៉ូឌុល ទំព័រ) ទទេសម្រាប់គ្មាន។"),
    tx("reason", "", "Why, short; empty for none.", "ហេតុផលខ្លី ទទេសម្រាប់គ្មាន។"),
  ],
  s: [
    { verb: "add", object: "export button", place: "the report page" },
    { verb: "fix", object: "null pointer", place: "login", reason: "when the session is missing" },
  ],
  refs: R,
  run: (o) => {
    const v = o.str("verb", "add") ?? "add";
    const ob = oneLine(o, "object", "", true);
    const pl = oneLine(o, "place");
    const re = oneLine(o, "reason");
    const vs = [`${v} ${ob}`, pl ? `${v} ${ob} in ${pl}` : "", pl && re ? `${v} ${ob} in ${pl} ${re}` : re ? `${v} ${ob} ${re}` : ""]
      .filter(Boolean)
      .map((x) => x.charAt(0).toUpperCase() + x.slice(1));
    return out(
      vs.map((x) => `${x}   (${x.length} chars${x.length > 72 ? ", too long" : x.length > 50 ? ", over 50" : ""})`).join("\n"),
      "commit-description.txt",
    );
  },
});

const breaking = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Breaking Change របស់ Git Commit",
  ov: [
    "Builds a commit message that declares a breaking change in both ways: the ! marker and a BREAKING CHANGE footer with what changed and how to migrate; it implies a major version bump.",
    "បង្កើតសារ commit ដែលប្រកាស breaking change ទាំងពីរវិធី៖ សញ្ញា ! និង footer BREAKING CHANGE ជាមួយអ្វីដែលបានផ្លាស់ប្តូរ និងរបៀបធ្វើចំណាកស្រុក វាបង្កប់ន័យការកើនជំនាន់ major។",
  ],
  opts: [
    se("type", TYPES, "feat", "Commit type.", "ប្រភេទ commit។"),
    tx("scope", "api", "Scope.", "scope។"),
    tx("description", "remove the v1 endpoints", "Short description.", "ការពិពណ៌នាខ្លី។"),
    tx("change", "The /v1 endpoints no longer exist.", "What breaks.", "អ្វីដែលខូច។"),
    tx("migration", "Call /v2 instead.", "How to migrate.", "របៀបធ្វើចំណាកស្រុក។"),
  ],
  s: [
    { type: "feat", scope: "api", description: "remove the v1 endpoints" },
    {
      type: "refactor",
      scope: "",
      description: "rename the config keys",
      change: "Keys use snake_case.",
      migration: "Run the migration script.",
    },
  ],
  refs: R,
  run: (o) =>
    out(
      buildConventional({
        type: o.str("type", "feat") ?? "feat",
        scope: oneLine(o, "scope"),
        description: oneLine(o, "description", "", true),
        breaking: true,
        breakingText: [oneLine(o, "change") || oneLine(o, "description", "", true), oneLine(o, "migration")].filter(Boolean).join(" "),
      }),
      "commit-message.txt",
    ),
});

const footerGen = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Footer របស់ Git Commit",
  ov: [
    "Builds footers: issue references (Closes, Fixes, Refs, Resolves), reviewers and breaking change notes in the format platforms understand.",
    "បង្កើត footer៖ ឯកសារយោង issue (Closes, Fixes, Refs, Resolves) អ្នកត្រួតពិនិត្យ និងកំណត់ចំណាំ breaking change ក្នុងទម្រង់ដែលវេទិកាយល់។",
  ],
  opts: [
    tx("closes", "42", "Issue numbers or keys closed, comma separated.", "លេខ ឬ key issue ដែលបានបិទ បំបែកដោយក្បៀស។"),
    tx("refs", "", "Issues only referenced.", "issue ដែលបានយោងប៉ុណ្ណោះ។"),
    tx("reviewers", "", "Reviewers as Name <email>, comma separated.", "អ្នកត្រួតពិនិត្យជា Name <email> បំបែកដោយក្បៀស។"),
    se("keyword", ["Closes", "Fixes", "Resolves"], "Closes", "Keyword for closing issues.", "ពាក្យគន្លឹះសម្រាប់បិទ issue។"),
  ],
  s: [
    { closes: "42,43", refs: "7" },
    { closes: "PROJ-9", reviewers: "Ada <ada@example.com>", keyword: "Fixes" },
  ],
  refs: [...R, "git-commit"],
  run: (o) => {
    const list = (k: string) =>
      line(o, k)
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
    for (const x of [...list("closes"), ...list("refs")]) if (!/^#?[A-Za-z0-9_.-]+$/.test(x)) fail("aBadValue", { name: "issue" });
    const L = [
      ...list("closes").map(
        (x) => `${o.str("keyword", "Closes")} ${/^\d+$/.test(x) ? `#${x}` : x.replace(/^#?/, "#").replace(/^#([A-Za-z]+-\d+)$/, "$1")}`,
      ),
      ...list("refs").map((x) => `Refs ${/^\d+$/.test(x) ? `#${x}` : x}`),
      ...line(o, "reviewers")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => {
          if (/[\r\n]/.test(x) || !/^[^<>]+<[^<>\s]+@[^<>\s]+>$/.test(x)) fail("aBadValue", { name: "reviewers" });
          return `Reviewed-by: ${x}`;
        }),
    ];
    if (!L.length) fail("emptyInput", { name: "closes" });
    return out(L.join("\n"), "commit-footer.txt");
  },
});

const trailerGen = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Trailer របស់ Git Commit",
  ov: [
    "Builds a commit trailer and the commands that add it: git commit --trailer, git interpret-trailers on a file and git log --format=%(trailers) to read it back.",
    "បង្កើត trailer របស់ commit និងពាក្យបញ្ជាដែលបន្ថែមវា៖ git commit --trailer, git interpret-trailers លើឯកសារ និង git log --format=%(trailers) ដើម្បីអានត្រឡប់។",
  ],
  opts: [
    tx("key", "Reviewed-by", "Trailer key (letters, digits, hyphens).", "key របស់ trailer (អក្សរ លេខ សហសញ្ញា)។"),
    tx("value", "Ada Lovelace <ada@example.com>", "Trailer value.", "តម្លៃ trailer។"),
    c("shell"),
  ],
  s: [
    { key: "Reviewed-by", value: "Ada Lovelace <ada@example.com>" },
    { key: "Ticket", value: "PROJ-123", shell: "powershell" },
  ],
  refs: [...R, "git-commit"],
  run: (o) => {
    const k = oneLine(o, "key", "", true);
    if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(k)) fail("aBadValue", { name: "key" });
    const v = oneLine(o, "value", "", true);
    const sh = SH(o);
    return out(
      [
        `${k}: ${v}`,
        "",
        "# add while committing (Git 2.32+)",
        g(sh, "commit", "--trailer", `${k}: ${v}`),
        "# add to a message file",
        g(sh, "interpret-trailers", "--in-place", "--trailer", `${k}: ${v}`, "COMMIT_MSG.txt"),
        "# read trailers back",
        g(sh, "log", "--format=%(trailers:key=" + k + ",valueonly)", "-5"),
      ].join("\n"),
      "commit-trailer.txt",
    );
  },
});

const person = (o: Parameters<typeof line>[0], nk: string, ek: string): string => {
  const n = oneLine(o, nk, "", true);
  const e = oneLine(o, ek, "", true);
  if (/[<>]/.test(n) || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e)) fail("aBadValue", { name: `${nk}/${ek}` });
  return `${n} <${e}>`;
};
const signOff = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Sign-off របស់ Git Commit",
  ov: [
    "Generates the Signed-off-by line (Developer Certificate of Origin) and the commands to sign off one commit, every commit by a hook or an existing range.",
    "បង្កើតបន្ទាត់ Signed-off-by (Developer Certificate of Origin) និងពាក្យបញ្ជាសម្រាប់ចុះហត្ថលេខា commit មួយ គ្រប់ commit ដោយ hook ឬជួរដែលមានស្រាប់។",
  ],
  limPlus: ["Sign-off is a statement, not a cryptographic signature.", "Sign-off គឺជាសេចក្តីថ្លែងការណ៍ មិនមែនហត្ថលេខាគ្រីបតូទេ។"],
  opts: [tx("name", "Ada Lovelace", "Your name.", "ឈ្មោះរបស់អ្នក។"), tx("email", "ada@example.com", "Your email.", "អ៊ីមែលរបស់អ្នក។"), c("shell")],
  s: [
    { name: "Ada Lovelace", email: "ada@example.com" },
    { name: "Grace Hopper", email: "grace@example.org", shell: "powershell" },
  ],
  refs: [...R, "git-commit"],
  run: (o) => {
    const p = person(o, "name", "email");
    const sh = SH(o);
    return out(
      [
        `Signed-off-by: ${p}`,
        "",
        g(sh, "commit", "--signoff", "--message", "Your message"),
        "# make it the default for this repository (git config alone does not sign off: use an alias)",
        g(sh, "config", "alias.ci", "commit --signoff"),
        "# add it to the last commit (rewrites it: only if not pushed)",
        g(sh, "commit", "--amend", "--no-edit", "--signoff"),
        "# add it to the last 3 commits (rewrites them: only if not pushed)",
        g(sh, "rebase", "--signoff", "HEAD~3"),
      ].join("\n"),
      "commit-signoff.txt",
    );
  },
});

const coAuthor = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Co-Author របស់ Git Commit",
  ov: [
    "Generates Co-authored-by trailers for pair or mob work (the format GitHub and GitLab use to credit several authors) and the commit command.",
    "បង្កើត trailer Co-authored-by សម្រាប់ការងារជាគូ ឬក្រុម (ទម្រង់ដែល GitHub និង GitLab ប្រើដើម្បីផ្តល់ក្រេឌីតអ្នកនិពន្ធច្រើន) និងពាក្យបញ្ជា commit។",
  ],
  opts: [
    inp("Co-authors as Name <email>, one per line.", "អ្នកនិពន្ធរួមជា Name <email> មួយក្នុងមួយបន្ទាត់។"),
    tx("subject", "Pair on the parser", "Commit subject.", "ប្រធានបទ commit។"),
    c("shell"),
  ],
  s: [{ input: "Grace Hopper <grace@example.org>\nLinus T <linus@example.com>" }, { input: "Ada <ada@example.com>", subject: "Fix login" }],
  refs: [...R, "git-commit"],
  run: (o, text) => {
    const people = readLines(text).map((l) => {
      if (!/^[^<>]+<[^<>\s]+@[^<>\s]+\.[^<>\s]+>$/.test(l)) fail("aBadValue", { name: "co-author" });
      return l;
    });
    const msg = [oneLine(o, "subject", "Pair work", true), "", ...people.map((p) => `Co-authored-by: ${p}`)].join("\n");
    return out([...people.map((p) => `Co-authored-by: ${p}`), "", commitCmd(msg, SH(o))].join("\n"), "commit-coauthor.txt");
  },
});

export const commitTextTools: Record<string, GitTool> = {
  "git-commit-type-selector": typeSelector,
  "git-commit-scope-generator": scopeGen,
  "git-commit-subject-analyzer": subjectAnalyzer,
  "git-commit-description-generator": descGen,
  "git-commit-breaking-change-generator": breaking,
  "git-commit-footer-generator": footerGen,
  "git-commit-trailer-generator": trailerGen,
  "git-commit-sign-off-generator": signOff,
  "git-commit-co-author-generator": coAuthor,
};
