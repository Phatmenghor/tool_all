/* A03: document templates, secret detectors (planted fake secrets in, exactly those found and masked) and ignore-file editors. */
import { describe, it } from "vitest";
import { check, type Row } from "./a03-util";

const h = (s: string) => ({ has: s });
const n = (s: string) => ({ no: s });
const AWS = "AKIAZ7XQ2LMN4PKR8VTB";
const GH = "ghp_a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8";
const PEM = "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmU=\n-----END OPENSSH PRIVATE KEY-----";
const planted = `aws_access_key_id = ${AWS}\nGITHUB_TOKEN=${GH}\nname = harmless`;
const diff = `diff --git a/a.ts b/a.ts\nindex 1..2 100644\n--- a/a.ts\n+++ b/a.ts\n@@ -1,2 +1,2 @@\n-const old = 1;\n+const key = "${AWS}";\n ctx\n`;
const ig = "build/\n*.log\n\nbuild/\n.env\n";

const rows: Row[] = [
  ["git-diff-secret-detector", {}, diff, [h("a.ts"), h("AWS"), n(AWS)]],
  ["git-patch-secret-detector", {}, `From 1a2b3c4d Mon Sep 17 00:00:00 2001\nSubject: x\n\n---\n${diff}`, [h("a.ts"), h("AWS"), n(AWS)]],
  [
    "git-commit-secret-detector",
    {},
    `commit 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b\nAuthor: D <d@x.test>\n\n    add\n\n${diff}`,
    [h("a.ts:1"), h("AWS access key ID"), h("added and removed lines"), n(AWS)],
  ],
  ["git-hardcoded-credential-detector", {}, planted, [h("(input):2  Hard-coded secret or token"), n(GH), n("harmless")]],
  ["git-api-key-detector", {}, planted, [h("AWS"), n(AWS)]],
  ["git-access-token-detector", {}, planted, [h("GitHub"), n(GH)]],
  ["git-private-key-detector", {}, PEM, [h("rivate key"), n("b3BlbnNzaC1rZXktdjEAAAAABG5vbmU=")]],
  [
    "git-password-detector",
    {},
    'db_password: "Tr0ub4dor&3xYz"\nuser: bob',
    [h("(input):1  Hard-coded password"), n("Tr0ub4dor&3xYz"), h("1 possible secret(s)")],
  ],
  [
    "git-sensitive-environment-file-detector",
    {},
    "NODE_ENV=production\nDATABASE_PASSWORD=Pr0dP4ssw0rd!",
    [h("DATABASE_PASSWORD"), n("Pr0dP4ssw0rd!")],
  ],
  [
    "git-sensitive-file-detector",
    {},
    ".env\nsrc/app.ts\nconfig/credentials.json\ndeploy/id_rsa\n.env.example",
    [h(".env"), h("config/credentials.json"), h("deploy/id_rsa"), n("src/app.ts")],
  ],
  ["git-secret-masking-tool", {}, planted, [h("aws_access_key_id = "), h("name = harmless"), n(AWS), n(GH)]],
  ["git-repository-security-analyzer", {}, "README.md\n.env\nconfig/id_rsa\nsrc/main.ts", [h(".env"), h("config/id_rsa"), h(".gitignore")]],
  [
    "git-configuration-security-checker",
    {},
    '[http]\n\tsslVerify = false\n[credential]\n\thelper = store\n[remote "origin"]\n\turl = https://u:tok3n-zz@h.test/r.git',
    [h("http.sslverify = false"), h("credential.helper = store"), h("remote.origin.url contains credentials"), n("tok3n-zz")],
  ],
  [
    "git-branch-protection-security-analyzer",
    {},
    '{"required_pull_request_reviews":{"required_approving_review_count":0},"allow_force_pushes":{"enabled":true},"allow_deletions":{"enabled":true},"enforce_admins":{"enabled":false}}',
    [h("orce push"), h("elet"), h("dmin")],
  ],
  ["git-repository-access-review-checklist", { host: "gitlab", size: "organization" }, "", [h("- [ ]"), h("Deploy keys"), h("Two-factor")]],
  ["git-security-checklist-generator", { phase: "incident", signing: false, max: 100 }, "", [h("- [ ]"), h("otat"), n("signing")]],
  [
    "gitleaks-report-analyzer",
    {},
    JSON.stringify([
      { RuleID: "github-pat", File: "cfg/a.yml", StartLine: 12, Secret: GH, Commit: "abc1234" },
      { RuleID: "aws-access-token", File: "cfg/b.yml", StartLine: 3, Secret: AWS, Commit: "def5678" },
    ]),
    [h("github-pat"), h("aws-access-token"), h("cfg/a.yml"), h("cfg/b.yml"), n(GH), n(AWS)],
  ],
  [
    "trufflehog-report-analyzer",
    {},
    JSON.stringify({
      DetectorName: "Github",
      Verified: true,
      Raw: GH,
      SourceMetadata: { Data: { Git: { file: "src/k.ts", line: 4, commit: "abc1234" } } },
    }),
    [h("Github"), h("src/k.ts"), n(GH)],
  ],

  ["gitignore-editor", { add: "coverage/", remove: ".env", dedupe: true }, ig, ["build/", "*.log", "coverage/", n(".env")]],
  ["gitignore-parser", { format: "json" }, "# c\nbuild/\n!keep.log\n/abs", [h("build"), h('"negated": true'), h("keep.log"), h("abs")]],
  ["gitignore-formatter", { dedupe: true, sort: true }, "z.log\n\n\n\na.log\nz.log", ["a.log", "z.log"]],
  [
    "gitignore-validator",
    {},
    "build/\nbuild/\n!orphan.txt\nfoo\\ \n[abc",
    [h("line 2 [info] duplicate of line 1"), h("line 5 [error] unclosed '['")],
  ],
  ["gitignore-pattern-explainer", {}, "build/\n/root.txt\n**/x\n!keep", [h("director"), h("root"), h("any"), h("e-include")]],
  ["gitignore-comparison", {}, "=== A ===\nonly-a\nshared\n=== B ===\nshared\nonly-b\n", [h("only-a"), h("only-b"), h("shared")]],
  ["gitignore-merger", {}, "=== node ===\nnode_modules/\n.env\n=== extra ===\n.env\ncoverage/\n", ["node_modules/", ".env", "coverage/"]],
  ["gitignore-duplicate-remover", {}, "*.log\nbuild/\n*.log\n# x\nbuild/\n!keep.log", ["*.log", "build/", "# x", "!keep.log"]],
  [
    "git-tracked-file-inspector",
    { ignore: "node_modules/\n*.log" },
    "README.md\nnode_modules/a.js\nx.log",
    [h("node_modules/a.js"), h("x.log"), h("git rm --cached")],
  ],
  ["git-untracked-file-inspector", {}, "?? src/new.js\n?? .env\n M src/m.js", [h("src/new.js"), h(".env"), n("src/m.js")]],
  ["git-ignored-file-inspector", {}, "!! node_modules/\n!! logs/app.log", [h("node_modules/"), h("logs/app.log"), h("git clean -ndX")]],
  [
    "git-attributes-validator",
    {},
    "*.sh text eol=cr\n!neg text\n*.txt text",
    [h('line 1 [error] eol must be lf or crlf, not "cr"'), h("line 2 [error] negative patterns are not allowed")],
  ],

  [
    "readme-generator",
    { name: "pkg-q", tagline: "Tag T", stack: "python", repo: "o/pkg-q", license: "Apache-2.0", contributing: true },
    "",
    ["# pkg-q", h("Tag T"), h("pip install"), h("Apache-2.0"), h("https://github.com/o/pkg-q"), h("CONTRIBUTING.md")],
  ],
  ["readme-template-generator", { kind: "api" }, "", [h("| Method | Path | Description |"), h("GET")]],
  [
    "readme-markdown-preview",
    {},
    "# Demo\n\nA **bold** tool.\n\n- one",
    ["Headings: 1; lines: 5; code fences: 0", h("- Demo"), h('No "install" section.')],
  ],
  [
    "contributing-md-generator",
    { project: "pq", branching: "gitflow", commits: "conventional", testCmd: "make t", contact: "c@x.test" },
    "",
    [h("# Contributing"), h("pq"), h("develop"), h("feat"), h("make t")],
  ],
  [
    "changelog-md-generator",
    { version: "2.3.0", date: "2026-02-03", changes: "added: A1\nfixed: F1", repo: "o/r" },
    "",
    ["# Changelog", h("## [2.3.0] - 2026-02-03"), "### Added", "- A1", "### Fixed", "- F1"],
  ],
  [
    "security-md-generator",
    { contact: "s@x.test", versions: "3.x", ackDays: 5, fixDays: 30 },
    "",
    [h("# Security"), h("s@x.test"), h("3.x"), h("5"), h("30")],
  ],
  ["code-of-conduct-md-generator", { contact: "c@x.test", project: "pq" }, "", [h("# "), h("Harassment"), h("c@x.test"), h("pq")]],
  [
    "license-file-generator",
    { license: "MIT", holder: "Hol Der", year: "2027" },
    "",
    ["MIT License", "Copyright (c) 2027 Hol Der", h("Permission is hereby granted, free of charge"), h('THE SOFTWARE IS PROVIDED "AS IS"')],
  ],
  [
    "authors-file-generator",
    { people: "Ab C <ab@x.test>\nDe F <de@x.test>", includeEmail: false },
    "",
    [h("Ab C"), h("De F"), n("ab@x.test")],
  ],
  ["maintainers-file-generator", { rows: "Core: @al\nDocs: @bo" }, "", [h("Core"), h("@al"), h("Docs"), h("@bo")]],
  [
    "support-md-generator",
    { docs: "https://d.test", chat: "https://c.test", email: "h@x.test" },
    "",
    [h("# Support"), h("https://d.test"), h("https://c.test"), h("h@x.test")],
  ],
  [
    "git-repository-documentation-generator",
    { name: "pq", defaultBranch: "trunk", model: "gitflow", remote: "up", protected: true },
    "",
    [h("pq"), h("trunk"), h("develop"), h("up"), h("rotect")],
  ],
  [
    "git-project-setup-guide-generator",
    { name: "pq", branch: "trunk", host: "gitlab" },
    "",
    [
      h("git init"),
      h("git add"),
      h("git commit -m"),
      h("git remote add origin"),
      "git remote add origin git@gitlab.com:<owner>/pq.git",
      h("git push -u origin trunk"),
    ],
  ],
  ["git-team-development-guide-generator", { model: "trunk", merge: "rebase", reviewers: 3 }, "", [h("rebase"), h("3")]],
  [
    "git-branch-naming-guide-generator",
    { prefixes: "feat, bug", ticket: true },
    "",
    [h("feat/"), h("bug/"), h("'^(feat|bug)/[A-Z]+-[0-9]+-")],
  ],
  [
    "git-commit-convention-guide-generator",
    { style: "conventional", subjectMax: 60 },
    "",
    [h("feat"), h("fix"), h("BREAKING CHANGE"), h("60")],
  ],
  ["git-code-review-guide-generator", { maxLines: 250, hours: 8 }, "", [h("250"), h("8")]],
  [
    "git-release-management-guide-generator",
    { versioning: "semver", branch: "trunk", signedTags: true },
    "",
    [h("MAJOR"), h("git tag -s"), h("git push origin"), h("trunk")],
  ],
  [
    "git-repository-onboarding-guide-generator",
    { repo: "git@github.com:o/pq.git", setup: "make i", test: "make t" },
    "",
    [h("git clone git@github.com:o/pq.git"), h("cd pq"), h("make i"), h("make t")],
  ],
  [
    "git-repository-migration-guide-generator",
    { from: "svn", lfs: false },
    "",
    [h("git svn clone <svn-url> --stdlayout --authors-file=authors.txt repo")],
  ],
];

describe("A03 git docs and security", () => {
  it.each(rows)("%s", (...row) => check(row as Row));
});
