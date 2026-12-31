/* security-gitleaks.ts (agent C): continuation of security-reports.ts. */
import { mask } from "../core/c-secrets";
import { bo, inp, invalid, nu, out, pathArg, se, tool, tx, type GitTool } from "../core/c-kit";

const REFS = ["github-protected-branches", "github-secret-scanning", "gitleaks", "trufflehog"];

const glConfig = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ Gitleaks",
  kind: "gen",
  subj: [
    "a .gitleaks.toml that extends the default rules, adds your own rule and allowlists paths",
    "ឯកសារ .gitleaks.toml ដែលពង្រីកច្បាប់លំនាំដើម បន្ថែមច្បាប់ផ្ទាល់ខ្លួន និងអនុញ្ញាតផ្លូវ",
  ],
  extra: ["Allowlists hide findings: keep them narrow and review them.", "បញ្ជីអនុញ្ញាតលាក់លទ្ធផល៖ ធ្វើវាឱ្យតូច ហើយពិនិត្យវា។"],
  options: [
    tx("ruleId", "internal-api-key", "Id of your custom rule (empty for none).", "លេខសម្គាល់ច្បាប់ផ្ទាល់ខ្លួន (ទទេគឺគ្មាន)។"),
    tx("regex", "myco_[A-Za-z0-9]{32}", "Regular expression of your custom secret.", "កន្សោមធម្មតានៃអាថ៌កំបាំងផ្ទាល់ខ្លួន។"),
    tx("allowPaths", "docs/.*\\.md$, test/fixtures/", "Comma-separated path regexes to allowlist.", "regex ផ្លូវដែលត្រូវអនុញ្ញាត បំបែកដោយក្បៀស។"),
    tx(
      "allowRegexes",
      "EXAMPLE_KEY",
      "Comma-separated value regexes to allowlist (known test values).",
      "regex តម្លៃដែលត្រូវអនុញ្ញាត (តម្លៃសាកល្បង) បំបែកដោយក្បៀស។",
    ),
  ],
  samples: [{}, { ruleId: "", allowPaths: "vendor/", allowRegexes: "" }],
  related: ["gitleaks-report-analyzer", "git-history-secret-scan-command-generator", "git-secret-detection-hook-generator"],
  refs: ["gitleaks", "toml-spec"].filter((r) => r !== "toml-spec"),
  run: (o) => {
    const t = (s: string) => `'''${s.replace(/'''/g, "")}'''`;
    const list = (v: string | null | undefined) =>
      (v ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
    const id = (o.str("ruleId", "") ?? "").trim();
    if (id && !/^[a-z0-9-]{1,60}$/.test(id)) invalid("ruleId may use lowercase letters, digits and -");
    const bad = (s: string) => /[\u0000-\u001f]/.test(s) || s.length > 300;
    const regex = o.str("regex", "") ?? "";
    if (id && (!regex || bad(regex))) invalid("regex is required for a rule and must be one short line");
    const paths = list(o.str("allowPaths", ""));
    const vals = list(o.str("allowRegexes", ""));
    for (const x of [...paths, ...vals]) if (bad(x)) invalid("allowlist entries must be short single-line regular expressions");
    const lines = ['title = "project gitleaks configuration"', "", "[extend]", "useDefault = true   # keep every built-in rule", ""];
    if (id)
      lines.push(
        "[[rules]]",
        `id = "${id}"`,
        `description = "custom secret"`,
        `regex = ${t(regex)}`,
        'keywords = ["' + (regex.match(/^[A-Za-z0-9_-]{3,}/)?.[0] ?? id).toLowerCase() + '"]',
        "",
      );
    if (paths.length || vals.length)
      lines.push(
        "[allowlist]",
        'description = "reviewed false positives"',
        ...(paths.length ? [`paths = [${paths.map(t).join(", ")}]`] : []),
        ...(vals.length ? [`regexes = [${vals.map(t).join(", ")}]`] : []),
      );
    return out(lines.join("\n"), ".gitleaks.toml");
  },
});

const MAXREPORT = 5_000_000;
const glReport = tool({
  kh: "កម្មវិធីវិភាគរបាយការណ៍ Gitleaks",
  kind: "analyze",
  subj: [
    "a Gitleaks JSON report: findings by rule, file and commit; the secret values are never shown",
    "របាយការណ៍ JSON របស់ Gitleaks៖ លទ្ធផលតាមច្បាប់ ឯកសារ និង commit៖ តម្លៃអាថ៌កំបាំងមិនត្រូវបានបង្ហាញទេ",
  ],
  input: true,
  sensitive: true,
  options: [
    inp(
      "Paste the JSON report (gitleaks ... --report-format json). Use --redact when creating it.",
      "បិទភ្ជាប់របាយការណ៍ JSON (gitleaks ... --report-format json)។ ប្រើ --redact នៅពេលបង្កើតវា។",
    ),
  ],
  samples: [
    {
      input: JSON.stringify([
        {
          RuleID: "github-pat",
          Description: "GitHub PAT",
          File: "config/app.env",
          StartLine: 3,
          Commit: "1a2b3c4d5e6f7a8b9c0d1e2f",
          Author: "dev",
          Date: "2025-02-01T10:00:00Z",
          Secret: "ghp_" + "x".repeat(36),
          Match: "TOKEN=ghp_xxxx",
        },
        {
          RuleID: "aws-access-token",
          Description: "AWS",
          File: "scripts/deploy.sh",
          StartLine: 12,
          Commit: "9f8e7d6c5b4a3210",
          Author: "dev",
          Secret: "REDACTED",
        },
      ]),
    },
    { input: "[]" },
  ],
  related: ["git-history-secret-removal-planner", "git-credential-rotation-checklist-generator", "gitleaks-configuration-generator"],
  refs: ["gitleaks", "github-secret-scanning"],
  run: (_o, text) => {
    if (text.length > MAXREPORT) invalid("report is too large");
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return invalid("not valid JSON");
    }
    if (!Array.isArray(parsed)) return invalid("a Gitleaks JSON report is an array");
    const j: unknown[] = parsed;
    const s = (v: unknown, n = 80) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").slice(0, n) : "");
    const items = j.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null);
    const by = (k: string) => {
      const m = new Map<string, number>();
      for (const x of items) m.set(s(x[k]) || "?", (m.get(s(x[k]) || "?") ?? 0) + 1);
      return [...m].sort((a, b) => b[1] - a[1]).slice(0, 15);
    };
    const commits = new Set(items.map((x) => s(x.Commit, 40)).filter(Boolean));
    const unredacted = items.filter(
      (x) => typeof x.Secret === "string" && x.Secret !== "REDACTED" && !/^REDACTED/.test(x.Secret as string),
    ).length;
    return out(
      [
        `${items.length} finding(s) in ${new Set(items.map((x) => s(x.File))).size} file(s) and ${commits.size} commit(s)`,
        "",
        "By rule",
        ...by("RuleID").map(([k, n]) => `  ${String(n).padStart(4)}  ${k}`),
        "",
        "By file",
        ...by("File").map(([k, n]) => `  ${String(n).padStart(4)}  ${k}`),
        "",
        "First findings (secret masked)",
        ...items
          .slice(0, 20)
          .map(
            (x) =>
              `  ${s(x.RuleID)}  ${s(x.File)}:${typeof x.StartLine === "number" ? x.StartLine : "?"}  ${s(x.Commit, 8)}  ${typeof x.Secret === "string" ? mask(x.Secret) : "(no secret field)"}`,
          ),
        "",
        ...(unredacted
          ? [
              `Note: ${unredacted} finding(s) hold the real secret in the report file. Restrict or delete the file, and create the next report with --redact.`,
            ]
          : []),
        items.length
          ? "Rotate every real secret first, then plan the history cleanup. Decide which findings are false positives before you allowlist them."
          : "No findings in this report. That does not prove the repository is clean.",
      ].join("\n"),
      "gitleaks-analysis.txt",
      { findings: items.length },
    );
  },
});

const thCommand = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាស្កេន TruffleHog",
  kind: "cmd",
  subj: [
    "a TruffleHog v3 scan command for a repository, a branch range, a GitHub organization or a filesystem",
    "ពាក្យបញ្ជាស្កេន TruffleHog v3 សម្រាប់ repository ជួរ branch អង្គការ GitHub ឬប្រព័ន្ធឯកសារ",
  ],
  extra: [
    "Verification contacts the provider with the found secret: it is off here unless you turn it on.",
    "ការផ្ទៀងផ្ទាត់ទាក់ទងអ្នកផ្តល់សេវាជាមួយអាថ៌កំបាំងដែលរកឃើញ៖ វាបិទនៅទីនេះលុះត្រាតែអ្នកបើក។",
  ],
  options: [
    se("source", ["git", "github-org", "filesystem"], "git", "What to scan.", "អ្វីដែលត្រូវស្កេន។"),
    tx(
      "target",
      ".",
      "Path for git/filesystem or organization name for github-org.",
      "ផ្លូវសម្រាប់ git/filesystem ឬឈ្មោះអង្គការសម្រាប់ github-org។",
    ),
    tx("since", "", "Only commits after this commit id (git source, empty for all).", "តែ commit បន្ទាប់ពី commit នេះ (git ទទេគឺទាំងអស់)។"),
    bo(
      "verify",
      false,
      "Verify found secrets against the provider (sends them to the provider).",
      "ផ្ទៀងផ្ទាត់អាថ៌កំបាំងដែលរកឃើញជាមួយអ្នកផ្តល់សេវា (ផ្ញើវាទៅអ្នកផ្តល់សេវា)។",
    ),
    bo(
      "onlyVerified",
      false,
      "Report only verified (live) secrets; needs verify.",
      "រាយការណ៍តែអាថ៌កំបាំងដែលបានផ្ទៀងផ្ទាត់ (នៅដំណើរការ)។ ត្រូវការ verify។",
    ),
  ],
  samples: [{}, { source: "github-org", target: "acme", verify: true, onlyVerified: true }],
  related: ["trufflehog-report-analyzer", "git-history-secret-scan-command-generator", "gitleaks-configuration-generator"],
  refs: ["trufflehog", "github-secret-scanning"],
  run: (o) => {
    const src = o.choice("source", ["git", "github-org", "filesystem"] as const, "git");
    const t = (o.str("target", ".") ?? ".").trim();
    const since = (o.str("since", "") ?? "").trim();
    if (since && !/^[0-9a-fA-F]{7,40}$/.test(since)) invalid("since must be a commit id");
    const v = o.bool("verify", false);
    const flags = `${v ? "" : "--no-verification "}${v && o.bool("onlyVerified", false) ? "--results=verified " : ""}--json`;
    if (src === "github-org") {
      if (!/^[A-Za-z0-9-]{1,39}$/.test(t)) invalid("organization names use letters, digits and -");
      return out(
        [
          "# the token is read from the environment; do not type it into the command",
          `export GITHUB_TOKEN=...   # a fine-grained read-only token`,
          `trufflehog github --org=${t} ${flags} > trufflehog-report.json`,
          "chmod 600 trufflehog-report.json",
        ].join("\n"),
        "trufflehog-scan.sh",
      );
    }
    const p = pathArg(t, "target");
    if (!/^[A-Za-z0-9._/~-]+$/.test(p)) invalid("target may use letters, digits and . _ - / ~");
    return out(
      [
        src === "git"
          ? `trufflehog git file://${p === "." ? '"$(pwd)"' : p} ${since ? `--since-commit ${since} ` : ""}${flags} > trufflehog-report.json`
          : `trufflehog filesystem ${p} ${flags} > trufflehog-report.json`,
        "chmod 600 trufflehog-report.json   # the report may contain secrets; delete it when done",
        ...(v ? ["# verification sent the found secrets to their providers"] : []),
      ].join("\n"),
      "trufflehog-scan.sh",
    );
  },
});

const thReport = tool({
  kh: "កម្មវិធីវិភាគរបាយការណ៍ TruffleHog",
  kind: "analyze",
  subj: [
    "a TruffleHog JSON lines report: detectors, verification status, files and commits; secret values are never shown",
    "របាយការណ៍ JSON lines របស់ TruffleHog៖ detector ស្ថានភាពផ្ទៀងផ្ទាត់ ឯកសារ និង commit៖ តម្លៃអាថ៌កំបាំងមិនត្រូវបានបង្ហាញទេ",
  ],
  input: true,
  sensitive: true,
  options: [
    inp(
      "Paste the JSON lines output (trufflehog ... --json), one object per line.",
      "បិទភ្ជាប់លទ្ធផល JSON lines (trufflehog ... --json) មួយ object ក្នុងមួយបន្ទាត់។",
    ),
  ],
  samples: [
    {
      input: [
        JSON.stringify({
          DetectorName: "Github",
          Verified: true,
          Raw: "ghp_" + "y".repeat(36),
          SourceMetadata: { Data: { Git: { file: "ci/deploy.sh", line: 4, commit: "abcdef0123456789", email: "dev@example.com" } } },
        }),
        JSON.stringify({
          DetectorName: "AWS",
          Verified: false,
          Raw: "AKIA" + "Z".repeat(16),
          SourceMetadata: { Data: { Git: { file: "README.md", line: 20, commit: "0123456789abcdef" } } },
        }),
      ].join("\n"),
    },
    { input: JSON.stringify({ level: "info", msg: "finished scanning" }) },
  ],
  related: ["git-history-secret-removal-planner", "git-credential-rotation-checklist-generator", "trufflehog-scan-command-generator"],
  refs: ["trufflehog", "github-secret-scanning"],
  run: (_o, text) => {
    if (text.length > MAXREPORT) invalid("report is too large");
    const rows: Record<string, unknown>[] = [];
    let bad = 0;
    for (const l of text.split("\n")) {
      const t = l.trim();
      if (!t) continue;
      try {
        const j = JSON.parse(t) as unknown;
        if (typeof j === "object" && j !== null) rows.push(j as Record<string, unknown>);
      } catch {
        bad++;
      }
    }
    if (!rows.length && bad) invalid("no JSON lines found");
    const s = (v: unknown, n = 60) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").slice(0, n) : "");
    const finds = rows.filter((r) => typeof r.DetectorName === "string");
    const git = (r: Record<string, unknown>) =>
      ((r.SourceMetadata as { Data?: { Git?: Record<string, unknown> } } | undefined)?.Data?.Git ?? {}) as Record<string, unknown>;
    const verified = finds.filter((r) => r.Verified === true).length;
    const det = new Map<string, number>();
    for (const r of finds) det.set(s(r.DetectorName), (det.get(s(r.DetectorName)) ?? 0) + 1);
    return out(
      [
        `${finds.length} finding(s): ${verified} verified (live), ${finds.length - verified} unverified${bad ? `, ${bad} line(s) were not JSON` : ""}`,
        "",
        "By detector",
        ...[...det].sort((a, b) => b[1] - a[1]).map(([k, n]) => `  ${String(n).padStart(4)}  ${k}`),
        "",
        "Findings (secret masked)",
        ...finds
          .slice(0, 30)
          .map(
            (r) =>
              `  ${r.Verified === true ? "LIVE " : "     "}${s(r.DetectorName)}  ${s(git(r).file)}:${typeof git(r).line === "number" ? git(r).line : "?"}  ${s(git(r).commit, 8)}  ${typeof r.Raw === "string" ? mask(r.Raw) : "(no value)"}`,
          ),
        "",
        verified
          ? "Verified secrets are active right now: rotate them first."
          : "Unverified does not mean harmless: the secret may be live but unchecked, or in a format the detector cannot verify.",
        "The report holds the raw secrets: restrict or delete the file.",
      ].join("\n"),
      "trufflehog-analysis.txt",
      { findings: finds.length },
    );
  },
});

const checklist = tool({
  kh: "កម្មវិធីបង្កើតបញ្ជីត្រួតពិនិត្យសុវត្ថិភាព Git",
  kind: "gen",
  subj: [
    "a Git repository security checklist (before first push, ongoing, and incident response)",
    "បញ្ជីត្រួតពិនិត្យសុវត្ថិភាព Git repository (មុន push ដំបូង ជាប្រចាំ និងការឆ្លើយតបឧប្បត្តិហេតុ)",
  ],
  options: [
    se("phase", ["all", "setup", "ongoing", "incident"], "all", "Which part.", "ផ្នែកណា។"),
    bo("signing", true, "Include commit signing.", "រួមបញ្ចូលការចុះហត្ថលេខា commit។"),
    nu("max", 100, 5, 200, "Maximum number of items.", "ចំនួនធាតុអតិបរមា។"),
  ],
  samples: [{}, { phase: "incident", signing: false }],
  related: ["git-repository-security-analyzer", "git-repository-access-review-checklist", "git-credential-rotation-checklist-generator"],
  refs: REFS,
  run: (o) => {
    const ph = o.choice("phase", ["all", "setup", "ongoing", "incident"] as const, "all");
    const sign = o.bool("signing", true);
    const sections: Record<string, string[]> = {
      setup: [
        "Add a .gitignore for env files, keys, build output and local config before the first commit",
        "Never commit secrets: use a secret manager or CI secrets; commit .env.example only",
        "Install a pre-commit secret scan (Gitleaks or similar) and run it in CI",
        "Turn on secret scanning and push protection on the host",
        "Require pull requests, reviews and status checks on the default branch",
        "Disable force push and branch deletion on protected branches",
        "Require two-factor authentication",
        ...(sign ? ["Sign commits and tags (GPG or SSH) and verify them in CI"] : []),
        "Use SSH or a credential helper; never put credentials in remote URLs",
        "Keep sslVerify on (fix certificates instead of disabling checks)",
        "Add SECURITY.md and CODEOWNERS",
        "Enable Dependabot or Renovate and a code scanning workflow",
      ],
      ongoing: [
        "Review members, deploy keys, tokens and apps every quarter",
        "Rotate long-lived tokens; prefer short-lived and fine-grained ones",
        "Scan the full history periodically with Gitleaks and TruffleHog",
        "Pin CI actions to a commit and give workflows least-privilege permissions",
        "Review third-party hooks and submodule URLs before running them",
        "Audit .gitattributes and LFS files for sensitive content",
      ],
      incident: [
        "Rotate (revoke and replace) the leaked secret first",
        "Check the provider logs for use you do not recognize",
        "Remove the file from the tree and add it to .gitignore",
        "Plan the history rewrite: backup, filter-repo, verify, force push with lease, re-clone",
        "Ask the host to purge cached views and pull request refs; check forks",
        "Write down what happened and add a control that would have caught it",
      ],
    };
    const keys = ph === "all" ? ["setup", "ongoing", "incident"] : [ph];
    const names: Record<string, string> = { setup: "Setting up", ongoing: "Ongoing", incident: "If a secret leaks" };
    const total: string[] = [];
    for (const k of keys) total.push(`## ${names[k]}`, ...sections[k].map((x) => `- [ ] ${x}`), "");
    return out(
      total
        .slice(0, o.int("max", 100, 5, 200) + keys.length * 2)
        .join("\n")
        .trimEnd(),
      "git-security-checklist.md",
      {},
      "text/markdown",
    );
  },
});

export const securityGitTools: Record<string, GitTool> = {
  "gitleaks-configuration-generator": glConfig,
  "gitleaks-report-analyzer": glReport,
  "trufflehog-scan-command-generator": thCommand,
  "trufflehog-report-analyzer": thReport,
  "git-security-checklist-generator": checklist,
};
