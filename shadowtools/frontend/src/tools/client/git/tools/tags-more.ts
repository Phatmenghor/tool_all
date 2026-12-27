/* Git Tags & Release Tools part 2 (agent A): release versions, notes, changelogs, checklist, workflow, rollback and platform release configuration. */
import { parse as parseYaml } from "yaml";
import { gitLine, quoteArg } from "../core/git-cli";
import { bo, c, destructive, fail, inp, line, mk, out, readLines, se, tx, type GitTool } from "../core/git-common";
import { bumpOf, parseConventional, type ConventionalCommit } from "../core/conventional";
import { checkRefName } from "../core/git-refs";
import { BUMPS, formatSemver, incSemver, parseLoose, type Bump } from "../core/semver";
import { SAMPLE_LOG, SAMPLE_MESSAGES } from "../core/a-samples";
import { LOG_COMMAND } from "../core/git-log";
import { getLog } from "../core/a-kit";

const R = ["git-tag", "github-releases", "keep-a-changelog"];
const iso = (d: { y: number; mo: number; d: number } | null): string =>
  d ? `${d.y}-${String(d.mo).padStart(2, "0")}-${String(d.d).padStart(2, "0")}` : "";

interface Entry {
  hash: string;
  subject: string;
  cc: ConventionalCommit | null;
}
const SECTIONS: [string, string[]][] = [
  ["Breaking changes", []],
  ["Features", ["feat"]],
  ["Bug fixes", ["fix"]],
  ["Performance", ["perf"]],
  ["Documentation", ["docs"]],
  ["Refactoring", ["refactor"]],
  ["Tests", ["test"]],
  ["Build and CI", ["build", "ci"]],
  ["Reverts", ["revert"]],
  ["Other changes", []],
];
function entries(text: string): Entry[] {
  return getLog(text)
    .commits.filter((x) => !x.merge)
    .map((x) => ({ hash: x.hash, subject: x.subject, cc: parseConventional(`${x.subject}${x.body ? `\n\n${x.body}` : ""}`).commit }));
}
function section(e: Entry): string {
  if (e.cc?.breaking) return "Breaking changes";
  const hit = SECTIONS.find(([, t]) => e.cc && t.includes(e.cc.type));
  return hit ? hit[0] : "Other changes";
}
function render(es: Entry[], opts: { heading: string; level: number; links: string; hashes: boolean; skipChore: boolean }): string {
  const h = "#".repeat(opts.level);
  const by = new Map<string, Entry[]>();
  for (const e of es) {
    if (opts.skipChore && e.cc && ["chore", "style"].includes(e.cc.type) && !e.cc.breaking) continue;
    const s = section(e);
    by.set(s, [...(by.get(s) ?? []), e]);
  }
  const L = [`${h} ${opts.heading}`];
  for (const [name] of SECTIONS) {
    const list = by.get(name);
    if (!list?.length) continue;
    L.push("", `${h}# ${name}`, "");
    for (const e of list) {
      const desc = e.cc ? `${e.cc.scope ? `**${e.cc.scope}:** ` : ""}${e.cc.description}` : e.subject;
      const sha = e.hash.slice(0, 7);
      L.push(`- ${desc}${opts.hashes ? ` (${opts.links ? `[${sha}](${opts.links.replace(/\/$/, "")}/commit/${e.hash})` : sha})` : ""}`);
      if (e.cc?.breaking && e.cc.breakingText) L.push(`  - BREAKING: ${e.cc.breakingText}`);
    }
  }
  return L.join("\n");
}
const URLOPT = tx(
  "repoUrl",
  "",
  "Web address of the repository (https://host/owner/repo) to link commit hashes; empty for plain hashes.",
  "អាសយដ្ឋានគេហទំព័រនៃ repository (https://host/owner/repo) ដើម្បីភ្ជាប់ hash commit ទទេសម្រាប់ hash ធម្មតា។",
);
const webUrl = (o: Parameters<typeof line>[0]): string => {
  const u = line(o, "repoUrl");
  if (u && !/^https:\/\/[A-Za-z0-9.-]+(:\d+)?\/[\w./~-]+$/.test(u)) fail("aBadUrl", { name: "repoUrl" });
  return u;
};
const LOGHELP: [string, string] = [`Input: ${LOG_COMMAND}`, `ធាតុចូល៖ ${LOG_COMMAND}`];

const verGen = mk({
  kind: "calc",
  kh: "ឧបករណ៍បង្កើតជំនាន់ចេញផ្សាយ Git",
  ov: [
    "Chooses the next release version from the current one and either a chosen bump or the commit subjects since the last tag (Conventional Commits: breaking = major, feat = minor, fix = patch).",
    "ជ្រើសរើសជំនាន់ចេញផ្សាយបន្ទាប់ពីជំនាន់បច្ចុប្បន្ន និងការកើនដែលបានជ្រើស ឬប្រធានបទ commit តាំងពី tag ចុងក្រោយ (Conventional Commits៖ breaking = major, feat = minor, fix = patch)។",
  ],
  opts: [
    tx("current", "1.4.2", "Current version (tag name with or without v).", "ជំនាន់បច្ចុប្បន្ន (ឈ្មោះ tag មានឬគ្មាន v)។"),
    se(
      "bump",
      ["auto", ...BUMPS],
      "auto",
      "auto reads the commit subjects in the text box; otherwise a fixed bump.",
      "auto អានប្រធានបទ commit ក្នុងប្រអប់អត្ថបទ បើមិនដូច្នោះការកើនថេរ។",
    ),
    tx("identifier", "rc", "Pre-release identifier for pre* bumps.", "អត្តសញ្ញាណ pre-release សម្រាប់ការកើន pre*។"),
    tx("prefix", "v", "Tag prefix.", "បុព្វបទ tag។"),
    {
      name: "input",
      type: "textarea",
      required: false,
      desc: ["Commit subjects since the last tag, one per line (for auto).", "ប្រធានបទ commit តាំងពី tag ចុងក្រោយ មួយក្នុងមួយបន្ទាត់ (សម្រាប់ auto)។"],
    },
  ],
  input: true,
  s: [
    { current: "1.4.2", bump: "auto", input: "feat(api): add export\nfix: null pointer\nchore: deps" },
    { current: "v2.0.0", bump: "prerelease", identifier: "rc" },
  ],
  refs: R,
  run: (o, text) => {
    const v = parseLoose(line(o, "current", "", true));
    if (!v) fail("aBadVersion", { value: line(o, "current") });
    let b = o.str("bump", "auto") ?? "auto";
    let why = "chosen bump";
    if (b === "auto") {
      const cs = readLines(text).map((l) => parseConventional(l).commit);
      const order = { none: 0, patch: 1, minor: 2, major: 3 } as const;
      let best: keyof typeof order = "none";
      for (const x of cs) if (x && order[bumpOf(x)] > order[best]) best = bumpOf(x);
      if (best === "none") fail("aNothing", { expected: "at least one feat, fix, perf or breaking Conventional Commit subject" });
      b = best === "major" && v.major === 0 ? "minor" : best;
      why = `${cs.filter(Boolean).length} of ${cs.length} subjects follow Conventional Commits; highest impact ${best}${best === "major" && v.major === 0 ? " (0.x: breaking changes only bump minor by common practice)" : ""}`;
    }
    const n = incSemver(v, b as Bump, line(o, "identifier", "rc"));
    return out(
      [
        `Current : ${formatSemver(v)}`,
        `Next    : ${formatSemver(n)}   (${b}; ${why})`,
        `Tag     : ${line(o, "prefix", "v")}${formatSemver(n)}`,
        "",
        `git tag --annotate ${quoteArg(`${line(o, "prefix", "v")}${formatSemver(n)}`, "bash")} --message ${quoteArg(`Release ${formatSemver(n)}`, "bash")}`,
      ].join("\n"),
      "release-version.txt",
    );
  },
});

const notes = mk({
  kind: "parse",
  kh: "ឧបករណ៍បង្កើតកំណត់ចំណាំចេញផ្សាយ Git",
  sensitive: true,
  ov: [
    "Writes release notes in Markdown from pasted git log output: Conventional Commits are grouped into breaking changes, features, fixes and more; other subjects go to Other changes. Merge commits are skipped.",
    "សរសេរកំណត់ចំណាំចេញផ្សាយជា Markdown ពីលទ្ធផល git log ដែលបានបិទភ្ជាប់៖ Conventional Commits ត្រូវបានដាក់ជាក្រុម breaking, features, fixes និងផ្សេងៗ ប្រធានបទផ្សេងទៀតទៅ Other changes។ merge commit ត្រូវបានរំលង។",
  ],
  limPlus: LOGHELP,
  opts: [
    inp("git log output (see the limits for the command).", "លទ្ធផល git log (មើលដែនកំណត់សម្រាប់ពាក្យបញ្ជា)។"),
    tx("version", "1.2.0", "Release version for the heading.", "ជំនាន់ចេញផ្សាយសម្រាប់ចំណងជើង។"),
    URLOPT,
    bo("hashes", true, "Show commit hashes.", "បង្ហាញ hash commit។"),
    bo("skipChore", true, "Leave out chore and style commits.", "ទុក commit chore និង style ចោល។"),
  ],
  s: [
    { input: SAMPLE_LOG, version: "1.2.0" },
    { input: SAMPLE_LOG, version: "2.0.0", repoUrl: "https://github.com/example/app", hashes: true, skipChore: false },
  ],
  refs: R,
  run: (o, text) =>
    out(
      render(entries(text), {
        heading: `Release ${line(o, "version", "", true)}`,
        level: 2,
        links: webUrl(o),
        hashes: o.bool("hashes", true),
        skipChore: o.bool("skipChore", true),
      }),
      "RELEASE_NOTES.md",
      {},
      "text/markdown",
    ),
});

const changelog = mk({
  kind: "parse",
  kh: "ឧបករណ៍បង្កើត Changelog Git",
  sensitive: true,
  ov: [
    "Builds a Keep a Changelog style entry from pasted git log output: Added, Changed, Fixed, Deprecated, Removed, Security, with a dated version heading. Commits are mapped by their Conventional Commit type or by the first word.",
    "បង្កើតធាតុបែប Keep a Changelog ពីលទ្ធផល git log ដែលបានបិទភ្ជាប់៖ Added, Changed, Fixed, Deprecated, Removed, Security ជាមួយចំណងជើងជំនាន់មានកាលបរិច្ឆេទ។ commit ត្រូវបានផ្គូផ្គងតាមប្រភេទ Conventional Commit ឬពាក្យដំបូង។",
  ],
  limPlus: LOGHELP,
  opts: [
    inp("git log output.", "លទ្ធផល git log។"),
    tx("version", "1.2.0", "Version for the heading.", "ជំនាន់សម្រាប់ចំណងជើង។"),
    tx(
      "date",
      "",
      "Release date YYYY-MM-DD (empty = the date of the newest commit).",
      "កាលបរិច្ឆេទចេញផ្សាយ YYYY-MM-DD (ទទេ = កាលបរិច្ឆេទ commit ថ្មីបំផុត)។",
    ),
  ],
  s: [
    { input: SAMPLE_LOG, version: "1.2.0" },
    { input: SAMPLE_LOG, version: "1.3.0", date: "2026-02-01" },
  ],
  refs: ["keep-a-changelog", "git-log"],
  run: (o, text) => {
    const lg = getLog(text);
    const date = line(o, "date") || iso(lg.commits.find((x) => x.date)?.date ?? null);
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) fail("aBadValue", { name: "date" });
    const map = (e: Entry): string => {
      const t = e.cc?.type ?? e.subject.split(/\s+/)[0].toLowerCase().replace(/[:,]/g, "");
      if (/^(feat|add|added|new|create)/.test(t)) return "Added";
      if (/^(fix|fixed|bug|hotfix)/.test(t)) return "Fixed";
      if (/^(remove|removed|delete|drop)/.test(t)) return "Removed";
      if (/^(deprecate|deprecated)/.test(t)) return "Deprecated";
      if (/^(security|sec|vuln)/.test(t) || /\bCVE-\d/.test(e.subject)) return "Security";
      return /^(chore|style|test|ci|build|docs)$/.test(t) ? "" : "Changed";
    };
    const by = new Map<string, string[]>();
    for (const e of entries(text)) {
      const s = map(e);
      if (s) by.set(s, [...(by.get(s) ?? []), e.cc ? `${e.cc.scope ? `**${e.cc.scope}:** ` : ""}${e.cc.description}` : e.subject]);
    }
    const L = [`## [${line(o, "version", "", true)}] - ${date || "unreleased"}`];
    for (const s of ["Added", "Changed", "Deprecated", "Removed", "Fixed", "Security"])
      if (by.get(s)) L.push("", `### ${s}`, "", ...by.get(s)!.map((x) => `- ${x}`));
    return out(L.join("\n"), "CHANGELOG-entry.md", {}, "text/markdown");
  },
});

const convLog = mk({
  kind: "parse",
  kh: "ឧបករណ៍បង្កើត Conventional Changelog",
  ov: [
    "Groups Conventional Commit messages (one per line) into a changelog with scopes, breaking changes first and a suggested version bump. Lines that are not Conventional Commits are listed separately.",
    "ដាក់សារ Conventional Commit (មួយក្នុងមួយបន្ទាត់) ជាក្រុមក្នុង changelog ជាមួយ scope breaking changes មុន និងការកើនជំនាន់ដែលបានណែនាំ។ បន្ទាត់ដែលមិនមែន Conventional Commit ត្រូវបានរាយដោយឡែក។",
  ],
  opts: [
    inp("Commit subjects, one per line (git log --format=%s).", "ប្រធានបទ commit មួយក្នុងមួយបន្ទាត់ (git log --format=%s)។"),
    tx("version", "", "Heading version; empty = Unreleased.", "ជំនាន់ចំណងជើង ទទេ = Unreleased។"),
  ],
  s: [
    { input: "feat(api)!: drop v1\nfeat(ui): dark mode\nfix(ui): focus ring\nchore: deps\nupdated readme" },
    { input: SAMPLE_MESSAGES, version: "0.3.0" },
  ],
  refs: ["conventional-commits", "keep-a-changelog"],
  run: (o, text) => {
    const es: Entry[] = [];
    const other: string[] = [];
    for (const l of readLines(text)) {
      const cc = parseConventional(l).commit;
      if (cc) es.push({ hash: "", subject: l, cc });
      else other.push(l);
    }
    if (!es.length) fail("aNothing", { expected: "Conventional Commit subjects like feat(scope): text" });
    const rank = { major: 3, minor: 2, patch: 1, none: 0 } as const;
    const best = es.map((e) => bumpOf(e.cc!)).reduce((a, b) => (rank[b] > rank[a] ? b : a), "none" as keyof typeof rank);
    return out(
      [
        render(es, { heading: line(o, "version") || "Unreleased", level: 2, links: "", hashes: false, skipChore: false }),
        "",
        `Suggested bump: ${best}`,
        ...(other.length ? ["", `Not Conventional Commits (${other.length}):`, ...other.map((x) => `- ${x}`)] : []),
      ].join("\n"),
      "CHANGELOG.md",
      {},
      "text/markdown",
    );
  },
});

const checklist = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតបញ្ជីត្រួតពិនិត្យចេញផ្សាយ Git",
  ov: [
    "Generates a release checklist in Markdown with the exact commands for the chosen version and branch: clean tree, tests, version bump, changelog, annotated tag, push, release page and post-release checks.",
    "បង្កើតបញ្ជីត្រួតពិនិត្យចេញផ្សាយជា Markdown ជាមួយពាក្យបញ្ជាពិតប្រាកដសម្រាប់ជំនាន់ និង branch ដែលបានជ្រើស៖ ដើមឈើស្អាត តេស្ត ការកើនជំនាន់ changelog annotated tag push ទំព័រចេញផ្សាយ និងការត្រួតពិនិត្យក្រោយចេញផ្សាយ។",
  ],
  opts: [
    c("version", "1.2.0"),
    c("branch"),
    c("remote"),
    se("platform", ["github", "gitlab", "none"], "github", "Hosting platform for the release page step.", "វេទិកាបង្ហោះសម្រាប់ជំហានទំព័រចេញផ្សាយ។"),
    bo("signed", false, "Sign the tag.", "ចុះហត្ថលេខា tag។"),
  ],
  s: [{ version: "1.2.0" }, { version: "2.0.0-rc.1", platform: "gitlab", signed: true, branch: "release/2.0" }],
  refs: R,
  run: (o) => {
    const v = parseLoose(line(o, "version", "", true));
    if (!v) fail("aBadVersion", { value: line(o, "version") });
    const ver = formatSemver(v, false);
    const br = line(o, "branch", "main", true);
    const rm = line(o, "remote", "origin", true);
    if (!checkRefName(br, { branch: true }).ok || br.startsWith("-") || rm.startsWith("-"))
      fail("aBadRef", { name: "branch", detail: "invalid" });
    const g = (...a: string[]) => gitLine(a, "bash");
    const pl = o.str("platform", "github");
    return out(
      [
        `# Release checklist v${ver}`,
        "",
        "- [ ] On the right branch and up to date",
        "  ```",
        `  ${g("switch", br)}`,
        `  ${g("pull", "--ff-only", rm, br)}`,
        `  ${g("status", "--short")}   # must print nothing`,
        "  ```",
        "- [ ] CI is green on this commit and the tests pass locally",
        "- [ ] Version bumped in the project files, changelog updated",
        "  ```",
        `  ${g("log", "--oneline", "$(git describe --tags --abbrev=0)..HEAD")}`,
        `  ${g("commit", "--all", "--message", `chore(release): ${ver}`)}`,
        "  ```",
        `- [ ] Create the ${o.bool("signed") ? "signed" : "annotated"} tag`,
        "  ```",
        `  ${g("tag", o.bool("signed") ? "--sign" : "--annotate", `v${ver}`, "--message", `Release ${ver}`)}`,
        `  ${g("show", "--no-patch", `v${ver}`)}`,
        "  ```",
        "- [ ] Push the branch and the tag (dry run first)",
        "  ```",
        `  ${g("push", "--dry-run", rm, br, `refs/tags/v${ver}`)}`,
        `  ${g("push", rm, br, `refs/tags/v${ver}`)}`,
        "  ```",
        ...(pl === "github"
          ? [
              "- [ ] Create the release page",
              "  ```",
              `  gh release create v${ver} --title "v${ver}" --notes-file RELEASE_NOTES.md${v.pre.length ? " --prerelease" : ""}`,
              "  ```",
            ]
          : pl === "gitlab"
            ? ["- [ ] Create the release page", "  ```", `  glab release create v${ver} --notes-file RELEASE_NOTES.md`, "  ```"]
            : []),
        "- [ ] Packages or images published and install tested",
        "- [ ] Announce, and open the next milestone",
      ].join("\n"),
      "release-checklist.md",
      {},
      "text/markdown",
    );
  },
});

const workflow = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Release Workflow Git",
  ov: [
    "Generates a CI release workflow that runs when a version tag is pushed: GitHub Actions (checks out, tests, creates the release with generated notes) or GitLab CI (release job with the release keyword). The YAML is parsed back to prove it is valid.",
    "បង្កើត workflow ចេញផ្សាយ CI ដែលដំណើរការនៅពេល tag ជំនាន់ត្រូវបាន push៖ GitHub Actions (checkout តេស្ត បង្កើតការចេញផ្សាយជាមួយកំណត់ចំណាំដែលបង្កើត) ឬ GitLab CI (job ចេញផ្សាយជាមួយពាក្យ release)។ YAML ត្រូវបានវិភាគត្រឡប់ដើម្បីបញ្ជាក់ថាត្រឹមត្រូវ។",
  ],
  opts: [
    se("platform", ["github", "gitlab"], "github", "CI platform.", "វេទិកា CI។"),
    tx("testCommand", "npm test", "Command that runs the tests.", "ពាក្យបញ្ជាដែលដំណើរការតេស្ត។"),
    tx("tagPattern", "v*.*.*", "Tag glob that triggers the release.", "លំនាំ glob របស់ tag ដែលបង្កឲ្យចេញផ្សាយ។"),
  ],
  s: [{ platform: "github" }, { platform: "gitlab", testCommand: "make test", tagPattern: "v*" }],
  refs: ["github-actions-workflow-syntax", "gitlab-ci-yaml", "github-releases"],
  run: (o) => {
    const test = line(o, "testCommand", "npm test", true);
    const pat = line(o, "tagPattern", "v*.*.*", true);
    if (/[\n\r"'`$]/.test(test) || /[\s"'`$]/.test(pat)) fail("aBadValue", { name: "testCommand or tagPattern" });
    const gh = `name: Release\non:\n  push:\n    tags:\n      - '${pat}'\npermissions:\n  contents: write\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          fetch-depth: 0\n      - name: Test\n        run: ${test}\n      - name: Create release\n        env:\n          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}\n        run: gh release create "\${GITHUB_REF_NAME}" --generate-notes\n`;
    const gl = `stages: [test, release]\ntest:\n  stage: test\n  script:\n    - ${test}\nrelease:\n  stage: release\n  image: registry.gitlab.com/gitlab-org/release-cli:latest\n  rules:\n    - if: $CI_COMMIT_TAG =~ /^v\\d/\n  script:\n    - echo "Creating release $CI_COMMIT_TAG"\n  release:\n    tag_name: $CI_COMMIT_TAG\n    description: 'Release $CI_COMMIT_TAG'\n`;
    const y = o.str("platform", "github") === "gitlab" ? gl : gh;
    parseYaml(y);
    return out(y, o.str("platform") === "gitlab" ? ".gitlab-ci.yml" : "release.yml", {}, "text/yaml");
  },
});

const rollback = mk({
  kind: "gen",
  kh: "ឧបករណ៍រៀបចំផែនការ Rollback ការចេញផ្សាយ Git",
  ov: [
    "Plans a release rollback without rewriting history: revert the release commits, publish a fixed version, and, only after confirmation, delete the bad tag and release. Previews and backups come first.",
    "រៀបចំផែនការ rollback ការចេញផ្សាយដោយមិនសរសេរប្រវត្តិឡើងវិញ៖ revert commit ចេញផ្សាយ ចេញផ្សាយជំនាន់ដែលបានជួសជុល ហើយតែបន្ទាប់ពីបញ្ជាក់ទើបលុប tag និងការចេញផ្សាយដែលមិនល្អ។ ការមើលជាមុន និងការបម្រុងទុកមកមុន។",
  ],
  limPlus: [
    "Reverting is the safe default; deleting a published tag can break users who already fetched it.",
    "ការ revert គឺជាលំនាំដើមសុវត្ថិភាព ការលុប tag ដែលបានបោះពុម្ពអាចធ្វើឲ្យអ្នកប្រើដែលបាន fetch រួចមានបញ្ហា។",
  ],
  opts: [
    tx("badTag", "v1.2.0", "Tag of the bad release.", "tag នៃការចេញផ្សាយមិនល្អ។"),
    tx("goodTag", "v1.1.0", "Last good tag.", "tag ល្អចុងក្រោយ។"),
    c("remote"),
    c("branch"),
    c("confirm"),
  ],
  s: [
    { badTag: "v1.2.0", goodTag: "v1.1.0" },
    { badTag: "v1.2.0", goodTag: "v1.1.0", confirm: true },
  ],
  refs: R,
  run: (o) => {
    const bad = line(o, "badTag", "", true);
    const good = line(o, "goodTag", "", true);
    const rm = line(o, "remote", "origin", true);
    const br = line(o, "branch", "main", true);
    for (const [n, v] of [
      ["badTag", bad],
      ["goodTag", good],
      ["remote", rm],
      ["branch", br],
    ] as const)
      if (v.startsWith("-") || !checkRefName(v, { allowOneLevel: true }).ok) fail("aBadRef", { name: n, detail: "invalid" });
    const g = (...a: string[]) => gitLine(a, "bash");
    const safe = [
      `# Option 1 (recommended): undo with new commits; history is not rewritten`,
      g("fetch", rm, "--tags"),
      g("switch", br),
      g("log", "--oneline", `${good}..${bad}`),
      g("revert", "--no-commit", `${good}..${bad}`),
      g("commit", "--message", `Revert release ${bad}`),
      g("push", rm, br),
      "",
      "# Then publish a fixed version (for example a patch bump) instead of reusing the tag name.",
    ].join("\n");
    return out(
      [
        safe,
        "",
        "# Option 2: withdraw the bad tag and release page",
        destructive({
          warn: `Deleting ${bad} on ${rm} removes the tag for everyone; anyone who fetched it keeps it, and packages built from it stay published.`,
          preview: [g("show", "--no-patch", bad), g("ls-remote", "--tags", rm, `refs/tags/${bad}`)],
          backup: [g("rev-parse", bad), g("bundle", "create", `before-rollback-${bad}.bundle`, bad)],
          command: [
            g("push", "--delete", rm, `refs/tags/${bad}`),
            g("tag", "--delete", bad),
            "# GitHub: gh release delete " + quoteArg(bad, "bash") + " (also deletes the release page, not the tag)",
          ],
          confirm: o.bool("confirm"),
          recover: `git tag ${bad} <hash> && git push ${rm} refs/tags/${bad}`,
        }),
      ].join("\n"),
      "release-rollback.txt",
    );
  },
});

const ghConfig = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការកំណត់ GitHub Release",
  ov: [
    "Generates .github/release.yml (categories for automatically generated release notes by label, excluded labels and authors) and the gh release create command.",
    "បង្កើត .github/release.yml (ប្រភេទសម្រាប់កំណត់ចំណាំចេញផ្សាយដែលបង្កើតដោយស្វ័យប្រវត្តិតាម label label និងអ្នកនិពន្ធដែលដកចេញ) និងពាក្យបញ្ជា gh release create។",
  ],
  opts: [
    tx("tag", "v1.2.0", "Tag for the example command.", "tag សម្រាប់ពាក្យបញ្ជាគំរូ។"),
    tx("excludeLabels", "ignore-for-release", "Labels to exclude, comma separated.", "label ដែលត្រូវដកចេញ បំបែកដោយក្បៀស។"),
    tx("excludeAuthors", "dependabot[bot]", "Authors to exclude, comma separated.", "អ្នកនិពន្ធដែលត្រូវដកចេញ បំបែកដោយក្បៀស។"),
    bo("prerelease", false, "Add --prerelease.", "បន្ថែម --prerelease។"),
  ],
  s: [{ tag: "v1.2.0" }, { tag: "v2.0.0-rc.1", prerelease: true, excludeLabels: "skip-changelog,wip", excludeAuthors: "" }],
  refs: ["github-releases"],
  run: (o) => {
    const lst = (k: string) =>
      line(o, k)
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
    for (const x of [...lst("excludeLabels"), ...lst("excludeAuthors")]) if (/[\n"']/.test(x)) fail("aBadValue", { name: "exclude" });
    const t = line(o, "tag", "", true);
    if (t.startsWith("-") || !checkRefName(t, { allowOneLevel: true }).ok) fail("aBadRef", { name: "tag", detail: "invalid" });
    const q = (a: string[]) => a.map((x) => `      - "${x}"`).join("\n");
    const y = `changelog:\n  exclude:\n    labels:\n${lst("excludeLabels").length ? q(lst("excludeLabels")) : '      - "ignore-for-release"'}\n${lst("excludeAuthors").length ? `    authors:\n${q(lst("excludeAuthors"))}\n` : ""}  categories:\n    - title: Breaking changes\n      labels: ["breaking-change"]\n    - title: Features\n      labels: ["enhancement", "feature"]\n    - title: Bug fixes\n      labels: ["bug"]\n    - title: Other changes\n      labels: ["*"]\n`;
    parseYaml(y);
    return out(
      `# .github/release.yml\n${y}\n# Create the release (notes are generated from the pull requests)\ngh release create ${quoteArg(t, "bash")} --generate-notes${o.bool("prerelease") ? " --prerelease" : ""}`,
      "release.yml",
      {},
      "text/yaml",
    );
  },
});

const glConfig = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការកំណត់ GitLab Release",
  ov: [
    "Generates a .gitlab-ci.yml release job that uses the release keyword (tag_name, name, description, assets links) and runs on version tags; the YAML is parsed back to prove it is valid.",
    "បង្កើត job ចេញផ្សាយ .gitlab-ci.yml ដែលប្រើពាក្យ release (tag_name, name, description, assets links) និងដំណើរការលើ tag ជំនាន់៖ YAML ត្រូវបានវិភាគត្រឡប់ដើម្បីបញ្ជាក់ថាត្រឹមត្រូវ។",
  ],
  opts: [
    tx("assetName", "", "Name of an asset link (empty = none).", "ឈ្មោះតំណទ្រព្យ (ទទេ = គ្មាន)។"),
    tx("assetUrl", "", "https URL of the asset (no credentials).", "URL https របស់ទ្រព្យ (គ្មានព័ត៌មានសម្ងាត់)។"),
    tx("description", "Release $CI_COMMIT_TAG", "Release description.", "ការពិពណ៌នាការចេញផ្សាយ។"),
  ],
  s: [{}, { assetName: "binary", assetUrl: "https://example.com/dl/app.tar.gz" }],
  refs: ["gitlab-releases", "gitlab-ci-yaml"],
  run: (o) => {
    const an = line(o, "assetName");
    const au = line(o, "assetUrl");
    const d = line(o, "description", "Release $CI_COMMIT_TAG");
    if (/[\n"']/.test(d + an)) fail("aBadValue", { name: "description" });
    if (au && !/^https:\/\/[^\s@]+$/.test(au)) fail("aBadUrl", { name: "assetUrl" });
    const y = `release:\n  stage: release\n  image: registry.gitlab.com/gitlab-org/release-cli:latest\n  rules:\n    - if: $CI_COMMIT_TAG =~ /^v\\d/\n  script:\n    - echo "Releasing $CI_COMMIT_TAG"\n  release:\n    tag_name: $CI_COMMIT_TAG\n    name: 'Release $CI_COMMIT_TAG'\n    description: '${d}'\n${an && au ? `    assets:\n      links:\n        - name: '${an}'\n          url: '${au}'\n` : ""}`;
    parseYaml(y);
    return out(y, ".gitlab-ci.yml", {}, "text/yaml");
  },
});

export const tagsMoreTools: Record<string, GitTool> = {
  "git-release-version-generator": verGen,
  "git-release-notes-generator": notes,
  "git-changelog-generator": changelog,
  "conventional-changelog-generator": convLog,
  "git-release-checklist-generator": checklist,
  "git-release-workflow-generator": workflow,
  "git-release-rollback-planner": rollback,
  "github-release-configuration-generator": ghConfig,
  "gitlab-release-configuration-generator": glConfig,
};
