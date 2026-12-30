import { gitLabel } from "../core/kh-table";
/* Git Branch Tools part 1 (agent A): names, conventions, typed branch generators and the branch command wrappers. */
import { gitLine, type Shell } from "../core/git-cli";
import {
  allLines,
  bo,
  c,
  destructive,
  fail,
  inp,
  line,
  mk,
  nu,
  out,
  se,
  tx,
  withRelated,
  type GitOption,
  type GitTool,
} from "../core/git-common";
import { checkRefName, slugify } from "../core/git-refs";
import { PROTECTED, viaCmd } from "../core/a-kit";
import { branchMoreTools } from "./branch-more";

const R = ["git-branch", "git-branching", "git-cli"];
const SH = (o: { choice: <T extends string>(n: string, c: readonly T[], d: T) => T }): Shell =>
  o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
const bname = (o: Parameters<typeof line>[0], k = "branch", d = "main"): string => {
  const v = line(o, k, d, true);
  if (v.startsWith("-")) fail("aOptionStart", { name: k });
  const r = checkRefName(v, { branch: true });
  if (!r.ok) fail("aBadRef", { name: k, detail: r.problems[0].en });
  return v;
};

const NAME_OPTS: GitOption[] = [
  tx("description", "add login form", "What the branch is for, in plain words.", "ការប្រើប្រាស់របស់ branch ជាពាក្យធម្មតា។"),
  c("ticket"),
  se("separator", ["-", "_"], "-", "Separator between words.", "សញ្ញាបំបែករវាងពាក្យ។"),
  nu("maxLength", 50, 10, 120, "Maximum length of the description part.", "ប្រវែងអតិបរមានៃផ្នែកការពិពណ៌នា។"),
];
function makeName(o: Parameters<typeof line>[0], prefix: string): string {
  const ticket = line(o, "ticket").replace(/[^A-Za-z0-9-]/g, "");
  const sep = o.str("separator", "-") ?? "-";
  const slug = slugify(line(o, "description"), o.int("maxLength", 50, 10, 120)).replace(/-/g, sep);
  if (!slug && !ticket) fail("emptyInput", { name: "description" });
  const name = `${prefix ? `${prefix}/` : ""}${[ticket.toLowerCase() === ticket ? ticket : ticket, slug].filter(Boolean).join(sep)}`;
  const r = checkRefName(name, { branch: true });
  if (!r.ok) fail("aBadRef", { name: "branch", detail: r.problems[0].en });
  return name;
}

const nameGen = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតឈ្មោះ Git Branch",
  ov: [
    "Turns a description (and an optional ticket key) into a valid branch name: lowercase, hyphenated, ASCII only, within the length limit and checked against the git check-ref-format rules.",
    "ប្តូរការពិពណ៌នា (និងលេខ ticket ជាជម្រើស) ទៅជាឈ្មោះ branch ត្រឹមត្រូវ៖ អក្សរតូច ដាក់សហសញ្ញា ASCII ប៉ុណ្ណោះ ក្នុងដែនកំណត់ប្រវែង និងត្រូវបានពិនិត្យតាមច្បាប់ git check-ref-format។",
  ],
  opts: [
    se(
      "type",
      ["feature", "bugfix", "hotfix", "release", "chore", "docs", "none"],
      "feature",
      "Branch type used as the prefix.",
      "ប្រភេទ branch ដែលប្រើជាបុព្វបទ។",
    ),
    ...NAME_OPTS,
  ],
  s: [
    { type: "feature", description: "Add login form", ticket: "PROJ-123" },
    { type: "bugfix", description: "Crash when the cart is empty (iOS)", separator: "_" },
  ],
  refs: R,
  run: (o) => {
    const t = o.str("type", "feature") ?? "feature";
    const n = makeName(o, t === "none" ? "" : t);
    return out(`${n}\n\n${gitLine(["switch", "--create", n], "bash")}`, "branch-name.txt");
  },
});

const nameValidator = mk({
  kind: "parse",
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ឈ្មោះ Git Branch",
  ov: [
    "Validates branch names against git check-ref-format --branch and common team rules: no uppercase, no spaces, a type prefix, a sensible length and no names that look like options or reserved words.",
    "ផ្ទៀងផ្ទាត់ឈ្មោះ branch តាម git check-ref-format --branch និងច្បាប់ក្រុមទូទៅ៖ គ្មានអក្សរធំ គ្មានចន្លោះ មានបុព្វបទប្រភេទ ប្រវែងសមរម្យ និងគ្មានឈ្មោះដែលដូចជម្រើស ឬពាក្យបម្រុង។",
  ],
  opts: [
    inp("One branch name per line.", "ឈ្មោះ branch មួយក្នុងមួយបន្ទាត់។"),
    bo(
      "strict",
      true,
      "Also apply the team rules (lowercase, type prefix, 3 to 60 characters).",
      "អនុវត្តច្បាប់ក្រុមផងដែរ (អក្សរតូច បុព្វបទប្រភេទ 3 ដល់ 60 តួអក្សរ)។",
    ),
  ],
  s: [
    { input: "feature/login-form\nbugfix/PROJ-12-crash\nmain" },
    { input: "-D\nfeature/my branch\nFeature/Login\nHEAD\nfoo..bar\nx".replace("x", "ok-name"), strict: true },
  ],
  refs: [...R, "git-check-ref-format"],
  run: (o, text) => {
    const res: string[] = [];
    for (const n of allLines(text)
      .map((x) => x.trim())
      .filter(Boolean)) {
      const r = checkRefName(n, { branch: true });
      const p = r.problems.map((x) => x.en);
      if (n.startsWith("-")) p.unshift("starts with a dash: Git would read it as an option (git branch -D ...)");
      if (n === "HEAD") p.push("HEAD is reserved");
      if (o.bool("strict", true) && r.ok) {
        if (/[A-Z]/.test(n)) p.push("contains uppercase letters (case-insensitive file systems may clash)");
        if (!/^(feature|bugfix|hotfix|release|chore|docs|fix|feat|refactor|test)\//.test(n) && !PROTECTED.test(n))
          p.push("no type prefix like feature/ or bugfix/");
        if (n.length < 3 || n.length > 60) p.push("length should be 3 to 60 characters");
      }
      res.push(`${p.length ? gitLabel("INVALID") : gitLabel("OK").padEnd(7)} ${n}`, ...p.map((x) => `        ${x}`));
    }
    return out(res.join("\n"), "branch-names.txt");
  },
});

const convention = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតអនុសញ្ញាឈ្មោះ Git Branch",
  ov: [
    "Generates a branch naming convention: the pattern, a regular expression, examples, and a pre-push hook plus the GitHub ruleset pattern that enforce it.",
    "បង្កើតអនុសញ្ញាដាក់ឈ្មោះ branch៖ លំនាំ កន្សោមទៀងទាត់ ឧទាហរណ៍ និង pre-push hook ព្រមទាំងលំនាំ GitHub ruleset ដែលបង្ខំវា។",
  ],
  opts: [
    tx("types", "feature,bugfix,hotfix,release,chore,docs", "Allowed type prefixes, comma separated.", "បុព្វបទប្រភេទដែលអនុញ្ញាត បំបែកដោយក្បៀស។"),
    bo("ticket", true, "Require a ticket key such as PROJ-123 after the prefix.", "ទាមទារលេខ ticket ដូចជា PROJ-123 បន្ទាប់ពីបុព្វបទ។"),
    nu("max", 60, 20, 120, "Maximum branch name length.", "ប្រវែងអតិបរមានៃឈ្មោះ branch។"),
  ],
  s: [
    { types: "feature,bugfix", ticket: true },
    { types: "feature,fix,release", ticket: false, max: 40 },
  ],
  refs: [...R, "github-rulesets"],
  run: (o) => {
    const types = line(o, "types", "feature", true)
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    if (types.some((x) => !/^[a-z][a-z0-9-]*$/.test(x))) fail("aBadValue", { name: "types" });
    const max = o.int("max", 60, 20, 120);
    const t = o.bool("ticket", true);
    const re = `^(${types.join("|")})/${t ? "[A-Z][A-Z0-9]+-[0-9]+-" : ""}[a-z0-9]+(-[a-z0-9]+)*$`;
    const ex = types.slice(0, 2).map((x) => `${x}/${t ? "PROJ-123-" : ""}short-description`);
    return out(
      [
        `Pattern : <${types.join("|")}>/${t ? "<TICKET>-" : ""}<lowercase-words-with-hyphens>`,
        `Regex   : ${re}`,
        `Length  : at most ${max} characters`,
        "Examples:",
        ...ex.map((x) => `  ${x}`),
        "",
        "# .git/hooks/pre-push (or a shared hook): refuse a push of a badly named branch",
        "#!/usr/bin/env bash",
        'branch="$(git rev-parse --abbrev-ref HEAD)"',
        `if ! [[ "$branch" =~ ${re} ]] && ! [[ "$branch" =~ ^(main|master|develop)$ ]] || [ \${#branch} -gt ${max} ]; then`,
        "  echo \"Branch name '$branch' does not follow the convention\" >&2",
        "  exit 1",
        "fi",
        "",
        "# GitHub ruleset: Settings > Rules > New branch ruleset > Restrict branch names (metadata restrictions)",
        `#   Branch name must match regex: ${re}`,
      ].join("\n"),
      "branch-convention.txt",
    );
  },
});

const typed = (slug: string, prefix: string, kh: string, en: string, khEn: string, base: string, extra: string): [string, GitTool] => [
  slug,
  mk({
    kind: "gen",
    kh,
    ov: [en, khEn],
    opts: [
      ...NAME_OPTS,
      c("base", base),
      c("remote"),
      c("shell"),
      bo("push", true, "Also show the push with upstream.", "បង្ហាញការ push ជាមួយ upstream ផងដែរ។"),
    ],
    s: [
      { description: "Add login form", ticket: "PROJ-123", base },
      { description: "Fix cart crash", base, push: false, separator: "_" },
    ],
    refs: R,
    run: (o) => {
      const sh = SH(o);
      const n = makeName(o, prefix);
      const base0 = bname(o, "base", base);
      const rm = line(o, "remote", "origin", true);
      if (rm.startsWith("-")) fail("aOptionStart", { name: "remote" });
      const g = (...a: string[]) => gitLine(a, sh);
      return out(
        [
          `# ${extra}`,
          g("fetch", rm),
          g("switch", "--create", n, `${rm}/${base0}`),
          ...(o.bool("push", true) ? ["", "# first push, sets the upstream", g("push", "--set-upstream", rm, n)] : []),
          "",
          "# Git older than 2.23",
          g("checkout", "-b", n, `${rm}/${base0}`),
        ].join("\n"),
        "branch-create.txt",
      );
    },
  }),
];

const rename = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជាប្តូរឈ្មោះ Git Branch",
  ov: [
    "Generates the commands that rename a branch locally and, when it was pushed, on the remote: the new name is pushed first and the old remote branch is deleted only after you confirm.",
    "បង្កើតពាក្យបញ្ជាប្តូរឈ្មោះ branch នៅមូលដ្ឋាន ហើយនៅពេលវាត្រូវបាន push នៅលើ remote៖ ឈ្មោះថ្មីត្រូវបាន push មុន ហើយ branch remote ចាស់ត្រូវបានលុបតែបន្ទាប់ពីអ្នកបញ្ជាក់។",
  ],
  limPlus: [
    "Teammates must update their clones; open pull requests of the old name close.",
    "មិត្តរួមការងារត្រូវធ្វើបច្ចុប្បន្នភាព clone របស់ពួកគេ pull request ដែលបើកជាមួយឈ្មោះចាស់នឹងបិទ។",
  ],
  opts: [
    tx("old", "feature/login", "Current branch name.", "ឈ្មោះ branch បច្ចុប្បន្ន។"),
    tx("new", "feature/signin", "New branch name.", "ឈ្មោះ branch ថ្មី។"),
    c("remote"),
    bo("remoteToo", true, "Also rename the branch on the remote.", "ប្តូរឈ្មោះ branch លើ remote ផងដែរ។"),
    c("confirm"),
    c("shell"),
  ],
  s: [
    { old: "feature/login", new: "feature/signin", remoteToo: false },
    { old: "feature/login", new: "feature/signin", remote: "origin", remoteToo: true, confirm: true },
  ],
  refs: R,
  run: (o) => {
    const sh = SH(o);
    const a = bname(o, "old", "feature/login");
    const b = bname(o, "new", "feature/new");
    const rm = line(o, "remote", "origin", true);
    if (rm.startsWith("-")) fail("aOptionStart", { name: "remote" });
    if (a === b) fail("aBadValue", { name: "new" });
    const g = (...x: string[]) => gitLine(x, sh);
    const L = ["# Local rename (safe; the commits are untouched)", g("branch", "--move", a, b)];
    if (o.bool("remoteToo", true))
      L.push(
        "",
        "# Remote: publish the new name and point its upstream at it",
        g("push", "--set-upstream", rm, b),
        "",
        destructive({
          warn: `Deleting ${rm}/${a} breaks open pull requests and clones that still use the old name. Everyone must run git fetch --prune and switch to ${b}.`,
          preview: [g("ls-remote", "--heads", rm, a, b), g("push", "--dry-run", "--delete", rm, a)],
          backup: [g("branch", `backup/${a}`, `${rm}/${a}`)],
          command: [g("push", "--delete", rm, a)],
          confirm: o.bool("confirm"),
          recover: `git push ${rm} backup/${a}:refs/heads/${a}`,
        }),
      );
    return out(L.join("\n"), "branch-rename.txt");
  },
});

const switchTool = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជាប្តូរ Git Branch",
  ov: [
    "Generates the commands that move to another branch safely: check for uncommitted work first, then git switch (or checkout for old Git), with the stash variant when files would be overwritten.",
    "បង្កើតពាក្យបញ្ជាដែលផ្លាស់ទៅ branch ផ្សេងដោយសុវត្ថិភាព៖ ពិនិត្យការងារមិនទាន់ commit មុន បន្ទាប់មក git switch (ឬ checkout សម្រាប់ Git ចាស់) ជាមួយ stash នៅពេលឯកសារនឹងត្រូវសរសេរជាន់។",
  ],
  opts: [c("branch"), bo("create", false, "Create the branch.", "បង្កើត branch។"), c("base"), c("shell")],
  s: [{ branch: "develop" }, { branch: "feature/new", create: true, base: "main" }],
  refs: [...R, "git-switch"],
  run: (o) => {
    const sh = SH(o);
    const b = bname(o, "branch", "main");
    const g = (...x: string[]) => gitLine(x, sh);
    return out(
      [
        "# 1. Anything uncommitted? (read-only)",
        g("status", "--short"),
        "",
        o.bool("create")
          ? `# 2. Create and switch\n${g("switch", "--create", b, bname(o, "base", "main"))}`
          : `# 2. Switch\n${g("switch", b)}`,
        "",
        "# If Git refuses because local changes would be overwritten: keep them aside, switch, bring them back",
        g("stash", "push", "--message", "before switch"),
        g("switch", b),
        g("stash", "pop"),
        "",
        "# Older Git (before 2.23)",
        g("checkout", b),
      ].join("\n"),
      "branch-switch.txt",
    );
  },
});

const tracking = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការកំណត់ Tracking របស់ Git Branch",
  ov: [
    "Generates branch tracking configuration: set, change or remove the upstream, the branch.<name>.* keys and the commands that show tracking status.",
    "បង្កើតការកំណត់ tracking របស់ branch៖ កំណត់ ប្តូរ ឬលុប upstream key branch.<name>.* និងពាក្យបញ្ជាដែលបង្ហាញស្ថានភាព tracking។",
  ],
  opts: [
    c("branch", "feature/login"),
    c("remote"),
    tx("remoteBranch", "", "Remote branch when it differs from the local name.", "remote branch ពេលវាខុសពីឈ្មោះមូលដ្ឋាន។"),
    bo("rebase", false, "Configure branch.<name>.rebase true.", "កំណត់ branch.<name>.rebase true។"),
    c("shell"),
  ],
  s: [
    { branch: "feature/login", remote: "origin" },
    { branch: "main", remote: "upstream", remoteBranch: "develop", rebase: true },
  ],
  refs: R,
  run: (o) => {
    const sh = SH(o);
    const b = bname(o, "branch", "feature/login");
    const rm = line(o, "remote", "origin", true);
    const rb = line(o, "remoteBranch") || b;
    if (rm.startsWith("-")) fail("aOptionStart", { name: "remote" });
    if (!checkRefName(rb, { branch: true }).ok) fail("aBadRef", { name: "remoteBranch", detail: "invalid" });
    const g = (...x: string[]) => gitLine(x, sh);
    return out(
      [
        "# Set the upstream",
        g("branch", `--set-upstream-to=${rm}/${rb}`, b),
        "# equals these configuration keys",
        g("config", `branch.${b}.remote`, rm),
        g("config", `branch.${b}.merge`, `refs/heads/${rb}`),
        ...(o.bool("rebase") ? [g("config", `branch.${b}.rebase`, "true")] : []),
        "",
        "# Remove it",
        g("branch", "--unset-upstream", b),
        "",
        "# Show it",
        g("branch", "--verbose", "--verbose"),
        g("rev-parse", "--abbrev-ref", `${b}@{upstream}`),
      ].join("\n"),
      "branch-tracking.txt",
    );
  },
});

const tools: Record<string, GitTool> = {
  "git-branch-name-generator": nameGen,
  "git-branch-name-validator": nameValidator,
  "git-branch-naming-convention-generator": convention,
  ...Object.fromEntries([
    typed(
      "git-feature-branch-generator",
      "feature",
      "ឧបករណ៍បង្កើត Feature Branch",
      "Builds a feature branch name and the commands that create it from the latest remote main branch and publish it.",
      "បង្កើតឈ្មោះ feature branch និងពាក្យបញ្ជាដែលបង្កើតវាពី main branch ចុងក្រោយនៅលើ remote ហើយបោះពុម្ពវា។",
      "main",
      "Feature branch: new work, merged back by pull request",
    ),
    typed(
      "git-bugfix-branch-generator",
      "bugfix",
      "ឧបករណ៍បង្កើត Bugfix Branch",
      "Builds a bugfix branch name and the commands that create it from the development line.",
      "បង្កើតឈ្មោះ bugfix branch និងពាក្យបញ្ជាដែលបង្កើតវាពីបន្ទាត់អភិវឌ្ឍ។",
      "develop",
      "Bugfix branch: a fix that is not urgent for production",
    ),
    typed(
      "git-hotfix-branch-generator",
      "hotfix",
      "ឧបករណ៍បង្កើត Hotfix Branch",
      "Builds a hotfix branch name and the commands that create it from the production branch for an urgent fix.",
      "បង្កើតឈ្មោះ hotfix branch និងពាក្យបញ្ជាដែលបង្កើតវាពី production branch សម្រាប់ការជួសជុលបន្ទាន់។",
      "main",
      "Hotfix branch: urgent production fix; merge to main and to develop, then tag",
    ),
    typed(
      "git-release-branch-generator",
      "release",
      "ឧបករណ៍បង្កើត Release Branch",
      "Builds a release branch name (release/1.2.0 style) and the commands that cut it from the development line.",
      "បង្កើតឈ្មោះ release branch (បែប release/1.2.0) និងពាក្យបញ្ជាដែលកាត់វាពីបន្ទាត់អភិវឌ្ឍ។",
      "develop",
      "Release branch: stabilise, only fixes; merge to main and develop, then tag",
    ),
    typed(
      "git-development-branch-generator",
      "",
      "ឧបករណ៍បង្កើត Development Branch",
      "Builds a long-lived development branch (develop, dev, next) and the commands that create it from main and publish it.",
      "បង្កើត development branch រយៈពេលវែង (develop, dev, next) និងពាក្យបញ្ជាដែលបង្កើតវាពី main ហើយបោះពុម្ពវា។",
      "main",
      "Development branch: integration line for the next release",
    ),
  ]),
  "git-branch-creation-command-generator": viaCmd({
    sub: "branch",
    mode: "create",
    kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជាបង្កើត Git Branch",
    ov: [
      "Generates git branch <name> [start-point] with optional tracking; the name is validated and quoted.",
      "បង្កើត git branch <name> [start-point] ជាមួយ tracking ជាជម្រើស៖ ឈ្មោះត្រូវបានផ្ទៀងផ្ទាត់ និងដាក់សញ្ញាសម្រង់។",
    ],
    s: [
      { branch: "feature/login", startPoint: "main" },
      { branch: "bugfix/crash", startPoint: "origin/develop", track: true },
    ],
  }),
  "git-branch-rename-command-generator": rename,
  "git-branch-deletion-command-generator": viaCmd({
    sub: "branch",
    mode: "delete",
    kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជាលុប Git Branch",
    ov: [
      "Generates git branch --delete; the forced form (-D) comes with a warning, a merged check, a backup branch and the recovery command, and only after confirmation.",
      "បង្កើត git branch --delete៖ ទម្រង់បង្ខំ (-D) មកជាមួយការព្រមាន ការពិនិត្យ merged branch បម្រុងទុក និងពាក្យបញ្ជាស្តារ ហើយតែបន្ទាប់ពីការបញ្ជាក់។",
    ],
    s: [{ branch: "feature/done" }, { branch: "feature/old", force: true, confirm: true }],
  }),
  "git-branch-switch-command-generator": switchTool,
  "git-branch-tracking-configuration-generator": tracking,
  ...branchMoreTools,
};

export const branchTools: Record<string, GitTool> = withRelated(tools);
