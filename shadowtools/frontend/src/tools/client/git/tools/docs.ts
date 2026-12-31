/* Git Documentation and Project Templates (agent D), part 1: README, contributing, changelog, security, conduct, license, authors, maintainers, support. */
import { gen, md } from "../core/d-docs-kit";
import { ident, items, oneLine } from "../core/d-kit";
import { now } from "../core/clock";
import { bo, inp, invalid, se, tool, tx, out, type GitTool } from "../core/c-kit";
import { DOC_SLUGS, DOC_REFS } from "../core/d-docs-kit";
import { rel } from "../core/d-kit";
import { docsMoreTools } from "./docs-more";
import { LICENSES } from "../core/d-licenses";

const line = (v: string, n: string, max = 120) => oneLine(v, n, max);
const year = (): number => new Date(now()).getUTCFullYear();

const readme = gen(
  "readme-generator",
  "កម្មវិធីបង្កើត README",
  "a README.md with badges, install, usage, contributing and license sections",
  "README.md ដែលមាន badge ការដំឡើង ការប្រើប្រាស់ ការចូលរួម និងអាជ្ញាប័ណ្ណ",
  [
    tx("name", "my-project", "Project name.", "ឈ្មោះគម្រោង។"),
    tx("tagline", "A short description of what it does.", "One-sentence description.", "ការពិពណ៌នាមួយប្រយោគ។"),
    se(
      "stack",
      ["node", "python", "java", "go", "rust", "docker", "other"],
      "node",
      "Main technology (fills the install and run commands).",
      "បច្ចេកវិទ្យាសំខាន់ (បំពេញពាក្យបញ្ជាដំឡើង និងរត់)។",
    ),
    tx("repo", "owner/my-project", "owner/repo on GitHub (for badges; empty: none).", "owner/repo លើ GitHub (សម្រាប់ badge ទទេ៖ គ្មាន)។"),
    se("license", Object.keys(LICENSES), "MIT", "License name.", "ឈ្មោះអាជ្ញាប័ណ្ណ។"),
    bo("contributing", true, "Add a Contributing section.", "បន្ថែមផ្នែកការចូលរួម។"),
  ],
  [{}, { stack: "python", repo: "", license: "Apache-2.0", contributing: false }],
  (o) => {
    const name = line(o.str("name", "") ?? "", "name", 80),
      tag = line(o.str("tagline", "") ?? "", "tagline", 200),
      repo = (o.str("repo", "") ?? "").trim();
    if (repo && (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || repo.split("/").some((x) => /^\.+$/.test(x))))
      invalid("repo must look like owner/name");
    const st = o.choice("stack", ["node", "python", "java", "go", "rust", "docker", "other"] as const, "node"),
      lic = o.str("license", "MIT") ?? "MIT";
    const C: Record<string, [string, string]> = {
      node: ["npm install", "npm start"],
      python: ["python -m venv .venv && . .venv/bin/activate\npip install -r requirements.txt", "python -m app"],
      java: ["./mvnw -q package", "java -jar target/*.jar"],
      go: ["go build ./...", "go run ."],
      rust: ["cargo build --release", "cargo run"],
      docker: [
        "docker build -t " + name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + " .",
        "docker run --rm -p 8080:8080 " + name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      ],
      other: ["# add your install steps", "# add your run command"],
    };
    const badges = repo
      ? [
          `[![License](https://img.shields.io/github/license/${repo})](LICENSE)`,
          `[![Last commit](https://img.shields.io/github/last-commit/${repo})](https://github.com/${repo}/commits)`,
        ].join(" ") + "\n\n"
      : "";
    return [
      `# ${md(name)}`,
      "",
      badges + md(tag),
      "",
      "## Table of contents",
      "",
      "- [Install](#install)",
      "- [Usage](#usage)",
      ...(o.bool("contributing", true) ? ["- [Contributing](#contributing)"] : []),
      "- [License](#license)",
      "",
      "## Install",
      "",
      "```bash",
      `git clone ${repo ? `https://github.com/${repo}.git` : "<repository-url>"}`,
      `cd ${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      C[st][0],
      "```",
      "",
      "## Usage",
      "",
      "```bash",
      C[st][1],
      "```",
      "",
      ...(o.bool("contributing", true)
        ? ["## Contributing", "", "Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first.", ""]
        : []),
      "## License",
      "",
      `Released under the ${lic} license. See [LICENSE](LICENSE).`,
      "",
    ].join("\n");
  },
);

const TEMPLATES = ["minimal", "library", "application", "api", "open-source"] as const;
const readmeTpl = gen(
  "readme-template-generator",
  "កម្មវិធីបង្កើតគំរូ README",
  "a README template with placeholders for a minimal, library, application, API or open-source project",
  "គំរូ README ដែលមាន placeholder សម្រាប់គម្រោង minimal library application API ឬ open-source",
  [se("kind", TEMPLATES, "library", "Template type.", "ប្រភេទគំរូ។")],
  [{}, { kind: "api" }],
  (o) => {
    const k = o.choice("kind", TEMPLATES, "library");
    const S: Record<string, string[]> = {
      minimal: ["## About", "<what and why>", "## Run", "<command>"],
      library: [
        "## Install",
        "<package manager command>",
        "## Quick start",
        "<10-line example>",
        "## API",
        "<link to generated docs>",
        "## Versioning",
        "Semantic Versioning; see CHANGELOG.md.",
      ],
      application: [
        "## Features",
        "- <feature>",
        "## Screenshots",
        "<image links with alt text>",
        "## Install and run",
        "<steps>",
        "## Configuration",
        "| Variable | Meaning | Default |\n|---|---|---|\n| `<NAME>` | <meaning> | <value> |",
        "## Deployment",
        "<how it is deployed>",
      ],
      api: [
        "## Base URL",
        "<https://api.example.com/v1>",
        "## Authentication",
        "<scheme; never put real tokens here>",
        "## Endpoints",
        "| Method | Path | Description |\n|---|---|---|\n| GET | `/items` | <list items> |",
        "## Errors",
        "<format and codes>",
        "## Rate limits",
        "<limits>",
      ],
      "open-source": [
        "## Why",
        "<motivation>",
        "## Install",
        "<steps>",
        "## Usage",
        "<example>",
        "## Roadmap",
        "- [ ] <item>",
        "## Contributing",
        "See CONTRIBUTING.md and CODE_OF_CONDUCT.md.",
        "## Security",
        "Report vulnerabilities as described in SECURITY.md.",
        "## License",
        "<license> (see LICENSE)",
      ],
    };
    return ["# <project name>", "", "<one-sentence description>", "", ...S[k].flatMap((s) => [s.startsWith("##") ? s : s, ""])].join("\n");
  },
);

const preview = tool({
  kh: "កម្មវិធីមើល README ជាមុន",
  kind: "analyze",
  subj: [
    "README Markdown into an outline and a list of common problems (headings, links, images, code fences)",
    "README Markdown ទៅជាគ្រោង និងបញ្ជីបញ្ហាទូទៅ (heading តំណ រូបភាព code fence)",
  ],
  extra: [
    "It checks structure, not rendering: the exact look depends on the host (GitHub, GitLab).",
    "វាពិនិត្យរចនាសម្ព័ន្ធ មិនមែនការបង្ហាញទេ៖ រូបរាងពិតអាស្រ័យលើ host (GitHub, GitLab)។",
  ],
  input: true,
  options: [inp("Paste the README.md text.", "បិទភ្ជាប់អត្ថបទ README.md។")],
  samples: [
    {
      input: "# Demo\n\nA tool.\n\n## Install\n\n```bash\nnpm i\n\n## Usage\n\n![shot](shot.png)\n[docs](http://example.com)\n[empty]()\n",
    },
    { input: "# Demo\n\n## Install\n\n```bash\nnpm i\n```\n\n## License\n\nMIT\n" },
  ],
  related: rel("readme-markdown-preview", DOC_SLUGS, 4),
  refs: DOC_REFS,
  run: (_o, text) => {
    const L = text.split(/\r?\n/);
    const heads = L.map((l, i) => ({ m: /^(#{1,6})\s+(.*)$/.exec(l), i })).flatMap((x) =>
      x.m ? [{ level: x.m[1].length, text: x.m[2], line: x.i + 1 }] : [],
    );
    const P: string[] = [];
    if (!heads.length) P.push("No headings: add a title (`# Name`).");
    else if (heads[0].level !== 1) P.push("The first heading is not a level-1 title.");
    if (heads.filter((h) => h.level === 1).length > 1) P.push("More than one level-1 heading.");
    heads.forEach((h, i) => {
      if (i && h.level > heads[i - 1].level + 1) P.push(`Line ${h.line}: heading jumps from level ${heads[i - 1].level} to ${h.level}.`);
    });
    const fences = L.filter((l) => /^\s*```/.test(l)).length;
    if (fences % 2) P.push("A code fence (```) is not closed: everything after it renders as code.");
    L.forEach((l, i) => {
      if (/\]\(\s*\)/.test(l)) P.push(`Line ${i + 1}: link with an empty target.`);
      if (/!\[\]\(/.test(l)) P.push(`Line ${i + 1}: image without alt text.`);
      if (/\]\(http:\/\//.test(l)) P.push(`Line ${i + 1}: http:// link (prefer https).`);
      if (/\s+$/.test(l) && l.trim() && !/ {2}$/.test(l)) P.push(`Line ${i + 1}: trailing whitespace.`);
    });
    for (const w of ["install", "usage", "license"]) if (!heads.some((h) => h.text.toLowerCase().includes(w))) P.push(`No "${w}" section.`);
    return out(
      [
        `Headings: ${heads.length}; lines: ${L.length}; code fences: ${fences}`,
        "",
        "Outline:",
        ...heads.map((h) => `${"  ".repeat(h.level - 1)}- ${h.text}`),
        "",
        P.length ? "Problems:" : "No problems found.",
        ...P.map((p) => `- ${p}`),
      ].join("\n"),
      "readme-check.txt",
    );
  },
});

const contributing = gen(
  "contributing-md-generator",
  "កម្មវិធីបង្កើត CONTRIBUTING.md",
  "a CONTRIBUTING.md: setup, branch and commit rules, tests and the pull request process",
  "CONTRIBUTING.md៖ ការរៀបចំ ច្បាប់ branch និង commit តេស្ត និងដំណើរការ pull request",
  [
    tx("project", "my-project", "Project name.", "ឈ្មោះគម្រោង។"),
    se("branching", ["trunk", "feature-branch", "gitflow"], "feature-branch", "Branching model.", "គំរូ branch។"),
    se("commits", ["conventional", "free"], "conventional", "Commit message style.", "ទម្រង់សារ commit។"),
    tx("testCmd", "npm test", "Command that runs the tests.", "ពាក្យបញ្ជាដែលរត់តេស្ត។"),
    tx("contact", "", "Contact for questions (email or chat link; empty: use issues).", "ទំនាក់ទំនងសម្រាប់សំណួរ (ទទេ៖ ប្រើ issues)។"),
  ],
  [{}, { branching: "trunk", commits: "free", testCmd: "pytest" }],
  (o) => {
    const b = o.choice("branching", ["trunk", "feature-branch", "gitflow"] as const, "feature-branch"),
      c = o.choice("commits", ["conventional", "free"] as const, "conventional"),
      t = line(o.str("testCmd", "") ?? "", "testCmd", 100),
      co = line(o.str("contact", "") ?? "", "contact", 120);
    return [
      `# Contributing to ${md(line(o.str("project", "") ?? "", "project", 80))}`,
      "",
      "Thank you for helping. This page explains how to propose a change.",
      "",
      "## Getting started",
      "",
      "1. Fork the repository and clone your fork.",
      "2. Create a branch from the latest default branch:",
      "",
      "```bash",
      "git switch main && git pull --ff-only",
      b === "gitflow"
        ? "git switch develop && git switch -c feature/<short-name>"
        : b === "trunk"
          ? "git switch -c <short-name>   # keep it small, merge within a day or two"
          : "git switch -c feature/<short-name>",
      "```",
      "",
      "## Commit messages",
      "",
      c === "conventional"
        ? "Use [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`, for example `fix(api): return 404 for unknown id`."
        : "Write a short imperative summary (under 72 characters) and explain why in the body.",
      "",
      "## Tests",
      "",
      "```bash",
      t,
      "```",
      "",
      "All tests must pass before you open a pull request.",
      "",
      "## Pull requests",
      "",
      "- Keep one topic per pull request; link the issue it closes.",
      "- Describe what changed and how you tested it.",
      "- Be ready to rebase onto the default branch if asked: use `git push --force-with-lease`, never `--force`, on your own branch.",
      "",
      "## Questions",
      "",
      co ? `Contact: ${co}` : "Open an issue.",
      "",
    ].join("\n");
  },
);

const changelog = gen(
  "changelog-md-generator",
  "កម្មវិធីបង្កើត CHANGELOG.md",
  "a CHANGELOG.md in Keep a Changelog format from a list of changes",
  "CHANGELOG.md ជាទម្រង់ Keep a Changelog ពីបញ្ជីការផ្លាស់ប្តូរ",
  [
    tx("version", "1.0.0", "Release version (x.y.z).", "ជំនាន់ចេញផ្សាយ (x.y.z)។"),
    tx("date", "2026-01-15", "Release date (YYYY-MM-DD).", "កាលបរិច្ឆេទចេញផ្សាយ (YYYY-MM-DD)។"),
    tx(
      "changes",
      "added: First release\nfixed: Crash on empty input\nchanged: Faster start",
      "One change per line as `category: text`; categories: added, changed, deprecated, removed, fixed, security.",
      "ការផ្លាស់ប្តូរមួយក្នុងមួយបន្ទាត់ជា `category: text`។",
    ),
    tx("repo", "", "owner/repo for compare links (empty: none).", "owner/repo សម្រាប់តំណ compare (ទទេ៖ គ្មាន)។"),
  ],
  [{}, { version: "2.0.0", changes: "removed: Old API\nsecurity: Fix token leak", repo: "o/r" }],
  (o) => {
    const v = o.str("version", "") ?? "",
      d = o.str("date", "") ?? "";
    if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(v)) invalid("version must look like 1.2.3");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d)
      invalid("date must be a real calendar date in the form YYYY-MM-DD");
    const repo = (o.str("repo", "") ?? "").trim();
    if (repo && (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || repo.split("/").some((x) => /^\.+$/.test(x))))
      invalid("repo must look like owner/name");
    const cats = ["added", "changed", "deprecated", "removed", "fixed", "security"],
      by: Record<string, string[]> = {};
    for (const l of (o.str("changes", "") ?? "").split(/\r?\n/).filter((x) => x.trim())) {
      const m = /^\s*([A-Za-z]+)\s*:\s*(.+)$/.exec(l);
      if (!m || !cats.includes(m[1].toLowerCase())) invalid(`line "${l.slice(0, 40)}" must start with one of: ${cats.join(", ")}`);
      (by[(m as RegExpExecArray)[1].toLowerCase()] ??= []).push(oneLine((m as RegExpExecArray)[2], "change", 200));
    }
    return [
      "# Changelog",
      "",
      "All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).",
      "",
      "## [Unreleased]",
      "",
      `## [${v}] - ${d}`,
      "",
      ...cats.filter((c) => by[c]).flatMap((c) => [`### ${c[0].toUpperCase()}${c.slice(1)}`, "", ...by[c].map((x) => `- ${x}`), ""]),
      ...(repo
        ? [`[Unreleased]: https://github.com/${repo}/compare/v${v}...HEAD`, `[${v}]: https://github.com/${repo}/releases/tag/v${v}`, ""]
        : []),
    ].join("\n");
  },
  "CHANGELOG.md",
);

const security = gen(
  "security-md-generator",
  "កម្មវិធីបង្កើត SECURITY.md",
  "a SECURITY.md with supported versions, a private reporting channel and a response timeline",
  "SECURITY.md ដែលមានជំនាន់ដែលគាំទ្រ ឆានែលរាយការណ៍ឯកជន និងកាលកំណត់ឆ្លើយតប",
  [
    tx(
      "contact",
      "security@example.com",
      "Private contact (email or the host's private reporting page URL).",
      "ទំនាក់ទំនងឯកជន (អ៊ីមែល ឬ URL ទំព័ររាយការណ៍ឯកជន)។",
    ),
    tx("versions", "2.x, 1.x", "Supported versions, comma separated.", "ជំនាន់ដែលគាំទ្រ ផ្តាច់ដោយក្បៀស។"),
    tx("ackDays", "3", "Days to acknowledge a report.", "ចំនួនថ្ងៃដើម្បីទទួលស្គាល់របាយការណ៍។"),
    tx("fixDays", "90", "Target days to publish a fix.", "ចំនួនថ្ងៃគោលដៅដើម្បីចេញការជួសជុល។"),
  ],
  [{}, { contact: "https://example.com/security", versions: "main" }],
  (o) => {
    const c = line(o.str("contact", "") ?? "", "contact", 150),
      ack = Number(o.str("ackDays", "3")),
      fix = Number(o.str("fixDays", "90"));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && !/^https:\/\/\S+$/.test(c)) invalid("contact must be an email address or an https:// URL");
    if (!Number.isInteger(ack) || ack < 1 || ack > 60 || !Number.isInteger(fix) || fix < 1 || fix > 365) invalid("days are out of range");
    const vs = items(o.str("versions", "") ?? "").map((v) => oneLine(v, "version", 30));
    return [
      "# Security policy",
      "",
      "## Supported versions",
      "",
      "| Version | Supported |",
      "|---|---|",
      ...vs.map((v) => `| ${md(v)} | yes |`),
      "| older | no |",
      "",
      "## Reporting a vulnerability",
      "",
      "Please do not open a public issue for security problems.",
      "",
      `Report privately to: ${c}`,
      "",
      "Include: the affected version, steps to reproduce, the impact, and (if you have one) a proposed fix. Do not include real secrets or personal data.",
      "",
      "## What to expect",
      "",
      `- We acknowledge your report within ${ack} days.`,
      `- We aim to publish a fix within ${fix} days, depending on severity, and credit you if you wish.`,
      "- Please allow us time to fix the issue before disclosing it publicly.",
      "",
    ].join("\n");
  },
  "SECURITY.md",
);

const conduct = gen(
  "code-of-conduct-md-generator",
  "កម្មវិធីបង្កើត CODE_OF_CONDUCT.md",
  "a short CODE_OF_CONDUCT.md with expected behaviour, unacceptable behaviour, enforcement and a contact",
  "CODE_OF_CONDUCT.md ខ្លីដែលមានអាកប្បកិរិយាដែលរំពឹង អាកប្បកិរិយាមិនទទួលយក ការអនុវត្ត និងទំនាក់ទំនង",
  [
    tx("contact", "conduct@example.com", "Contact for reports.", "ទំនាក់ទំនងសម្រាប់របាយការណ៍។"),
    tx("project", "my-project", "Project name.", "ឈ្មោះគម្រោង។"),
  ],
  [{}, { project: "demo" }],
  (o) => {
    const c = line(o.str("contact", "") ?? "", "contact", 150);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && !/^https:\/\/\S+$/.test(c)) invalid("contact must be an email address or an https:// URL");
    return [
      `# Code of conduct for ${md(line(o.str("project", "") ?? "", "project", 80))}`,
      "",
      "This is a short, original statement. For a full, widely used text consider the [Contributor Covenant](https://www.contributor-covenant.org/), which you must attribute if you adopt it.",
      "",
      "## Our standard",
      "",
      "We want a project where everyone can take part without harassment. We expect people to be respectful, welcome different views and experience levels, give and accept constructive feedback, and focus on what is best for the community.",
      "",
      "## Unacceptable behaviour",
      "",
      "- Harassment, insults, threats or discriminatory language",
      "- Publishing other people's private information",
      "- Sustained disruption of discussions",
      "- Anything that would be inappropriate in a professional setting",
      "",
      "## Enforcement",
      "",
      `Report problems to ${c}. Maintainers will review reports promptly and privately, and may warn, restrict participation in, or remove people from the project.`,
      "",
      "This applies to all project spaces and to people representing the project in public.",
      "",
    ].join("\n");
  },
  "CODE_OF_CONDUCT.md",
);

const licenseTool = gen(
  "license-file-generator",
  "កម្មវិធីបង្កើតឯកសារអាជ្ញាប័ណ្ណ",
  "a LICENSE file: full text for MIT, BSD-2, BSD-3, ISC and Unlicense; a notice header with the SPDX id for Apache-2.0, GPL-3.0, LGPL-3.0, AGPL-3.0 and MPL-2.0",
  "ឯកសារ LICENSE៖ អត្ថបទពេញសម្រាប់ MIT BSD-2 BSD-3 ISC និង Unlicense និងបឋមកថាជាមួយ SPDX id សម្រាប់ Apache-2.0 GPL-3.0 LGPL-3.0 AGPL-3.0 និង MPL-2.0",
  [
    se(
      "license",
      Object.keys(LICENSES),
      "MIT",
      "License. Pick with your own or legal advice: this tool does not give legal advice.",
      "អាជ្ញាប័ណ្ណ។ ជ្រើសតាមដំបូន្មានផ្ទាល់ខ្លួន ឬផ្លូវច្បាប់៖ ឧបករណ៍នេះមិនផ្តល់ដំបូន្មានផ្លូវច្បាប់ទេ។",
    ),
    tx("holder", "Your Name", "Copyright holder.", "ម្ចាស់សិទ្ធិ។"),
    tx("year", "2026", "Copyright year or range (for example 2024-2026).", "ឆ្នាំសិទ្ធិ ឬចន្លោះ (ឧទាហរណ៍ 2024-2026)។"),
  ],
  [{}, { license: "Apache-2.0", holder: "Acme Ltd", year: "2025-2026" }],
  (o) => {
    const k = o.str("license", "MIT") ?? "MIT",
      def = LICENSES[k];
    if (!def) invalid("unknown license");
    const y = line(o.str("year", String(year())) ?? "", "year", 12);
    if (!/^\d{4}(-\d{4})?$/.test(y)) invalid("year must look like 2026 or 2024-2026");
    return def.text(y, line(o.str("holder", "") ?? "", "holder", 100));
  },
  "LICENSE",
);

const authors = gen(
  "authors-file-generator",
  "កម្មវិធីបង្កើតឯកសារ AUTHORS",
  "an AUTHORS file from names and emails, plus the git command that lists contributors",
  "ឯកសារ AUTHORS ពីឈ្មោះ និងអ៊ីមែល ព្រមទាំងពាក្យបញ្ជា git ដែលរាយអ្នកចូលរួម",
  [
    tx(
      "people",
      "Ada Lovelace <ada@example.com>\nAlan Turing",
      "One person per line: Name <email> (email optional).",
      "មនុស្សម្នាក់ក្នុងមួយបន្ទាត់៖ ឈ្មោះ <email> (email ជាជម្រើស)។",
    ),
    bo("includeEmail", false, "Keep emails in the file (they become public).", "រក្សាអ៊ីមែលក្នុងឯកសារ (ក្លាយជាសាធារណៈ)។"),
  ],
  [{}, { includeEmail: true }],
  (o) => {
    const ps = (o.str("people", "") ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!ps.length || ps.length > 500) invalid("give between 1 and 500 people");
    return [
      "# Authors",
      "",
      "# Generated from the list you gave; to list everyone who committed:",
      "#   git shortlog -sne HEAD",
      "",
      ...[
        ...new Set(
          ps.map((p) => {
            const m = /^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/.exec(p);
            const n = oneLine(m ? m[1] : p, "name", 100);
            if (/[<>]/.test(n)) invalid(`"${n.slice(0, 40)}" has an e-mail that is not name <user@host>`);
            return o.bool("includeEmail", false) && m ? `${n} <${m[2]}>` : n;
          }),
        ),
      ],
      "",
    ].join("\n");
  },
  "AUTHORS",
);

const maintainers = gen(
  "maintainers-file-generator",
  "កម្មវិធីបង្កើតឯកសារ MAINTAINERS",
  "a MAINTAINERS file with areas, owners and handles",
  "ឯកសារ MAINTAINERS ដែលមានផ្នែក ម្ចាស់ និង handle",
  [
    tx(
      "rows",
      "Core: @alice\nDocs: @bob, @carol\nCI: @dave",
      "One area per line: Area: @handle, @handle.",
      "ផ្នែកមួយក្នុងមួយបន្ទាត់៖ ផ្នែក៖ @handle, @handle។",
    ),
  ],
  [{}, { rows: "All: @owner" }],
  (o) => {
    const rows = (o.str("rows", "") ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const m = /^([^:]{1,60}):\s*(.+)$/.exec(l);
        if (!m) return invalid(`line "${l.slice(0, 40)}" must look like Area: @handle`);
        const hs = items(m[2]);
        if (!hs.length || hs.some((h) => !/^@[A-Za-z0-9_.-]{1,39}$/.test(h))) invalid(`handles of "${m[1]}" must look like @name`);
        return `| ${md(m[1])} | ${hs.join(", ")} |`;
      });
    if (!rows.length) invalid("give at least one area");
    return [
      "# Maintainers",
      "",
      "| Area | Maintainers |",
      "|---|---|",
      ...rows,
      "",
      "Maintainers review changes in their area. To become one, contribute regularly and ask an existing maintainer.",
      "",
      "Tip: the same mapping can be enforced for pull requests with a CODEOWNERS file.",
      "",
    ].join("\n");
  },
  "MAINTAINERS.md",
);

const support = gen(
  "support-md-generator",
  "កម្មវិធីបង្កើត SUPPORT.md",
  "a SUPPORT.md that says where to ask questions, report bugs and find documentation",
  "SUPPORT.md ដែលប្រាប់កន្លែងសួរសំណួរ រាយការណ៍កំហុស និងរកឯកសារ",
  [
    tx("docs", "https://example.com/docs", "Documentation URL (https).", "URL ឯកសារ (https)។"),
    tx("chat", "", "Chat or forum URL (empty: none).", "URL chat ឬវេទិកា (ទទេ៖ គ្មាន)។"),
    tx("email", "", "Support email (empty: none).", "អ៊ីមែលគាំទ្រ (ទទេ៖ គ្មាន)។"),
  ],
  [{}, { chat: "https://example.com/chat", email: "help@example.com" }],
  (o) => {
    const u = (v: string, n: string) => {
      const x = line(v, n, 200);
      if (x && !/^https:\/\/\S+$/.test(x)) invalid(`${n} must be an https:// URL`);
      return x;
    };
    const docs = u(o.str("docs", "") ?? "", "docs"),
      chat = u(o.str("chat", "") ?? "", "chat"),
      em = line(o.str("email", "") ?? "", "email", 120);
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) invalid("email does not look like an address");
    return [
      "# Support",
      "",
      "## Questions",
      "",
      chat ? `Ask in our community space: ${chat}` : "Open a discussion or an issue labelled `question`.",
      "",
      "## Bugs",
      "",
      "Open an issue with: the version, what you did, what you expected and what happened (logs without secrets).",
      "",
      ...(docs ? ["## Documentation", "", docs, ""] : []),
      ...(em ? ["## Private matters", "", `Email ${em}. Security problems: see SECURITY.md.`, ""] : []),
      "Support is provided on a best-effort basis.",
      "",
    ].join("\n");
  },
  "SUPPORT.md",
);

export const docsTools: Record<string, GitTool> = {
  "readme-generator": readme,
  "readme-template-generator": readmeTpl,
  "readme-markdown-preview": preview,
  "contributing-md-generator": contributing,
  "changelog-md-generator": changelog,
  "security-md-generator": security,
  "code-of-conduct-md-generator": conduct,
  "license-file-generator": licenseTool,
  "authors-file-generator": authors,
  "maintainers-file-generator": maintainers,
  "support-md-generator": support,
  ...docsMoreTools,
};
void ident;
