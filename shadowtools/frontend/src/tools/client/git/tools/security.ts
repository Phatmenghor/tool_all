/* Git Security Tools (agent C), part 1: detectors that run on pasted text. A finding is shown as rule, location and a masked preview, never in full. */
import { scanDiff, pathsFromText } from "../core/c-diffscan";
import { RULE_TITLES, SENSITIVE_FILES, maskText, scanLine, scanText, type Finding, type ScanOptions } from "../core/c-secrets";
import { bo, inp, invalid, lines, out, rawLines, se, tool, tx, type GitOption, type GitTool, type Opts } from "../core/c-kit";
import { maskUrl } from "../core/git-url";
import { safeRegex } from "../core/c-hooks";
import { FAKE_AWS_KEY, FAKE_GH_TOKEN, SAMPLE_DIFF } from "../core/c-samples";
import { securityMoreTools } from "./security-more";

const REFS = ["github-secret-scanning", "gitleaks", "trufflehog"];
const ROTATE =
  "If a real secret is found, rotate (revoke and replace) it first. Removing it from the code or history does not make a leaked secret safe again.";
const FILTER = (): GitOption =>
  se(
    "format",
    ["text", "json"],
    "text",
    "Output format. JSON carries only the masked preview.",
    "ទម្រង់លទ្ធផល។ JSON មានតែការមើលជាមុនដែលបិទបាំងប៉ុណ្ណោះ។",
  );
const IN = (): GitOption =>
  inp(
    "Paste the text to scan (a diff, a patch, git show output, a file or any text).",
    "បិទភ្ជាប់អត្ថបទដែលត្រូវស្កេន (diff patch លទ្ធផល git show ឯកសារ ឬអត្ថបទណាមួយ)។",
  );
const SAMPLE_TEXT = `# settings\nDB_HOST=localhost\nGITHUB_TOKEN=${FAKE_GH_TOKEN}\npassword = "Tr0ub4dor&3xYz"\napi_url = https://deploy:s3cretpassw0rd@registry.example.com/v2/\n`;
const SAMPLE_CLEAN =
  "name: build\non: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ${{ secrets.NPM_TOKEN }}\n";

const SEV = { high: 0, medium: 1, low: 2 } as const;
export function render(found: Finding[], format: string, scope: string): string {
  const sorted = [...found].sort((a, b) => SEV[a.severity] - SEV[b.severity] || a.file.localeCompare(b.file) || a.line - b.line);
  if (format === "json")
    return JSON.stringify(
      {
        scope,
        count: sorted.length,
        findings: sorted.map(({ rule, severity, file, line, masked, length }) => ({ rule, severity, file, line, masked, length })),
        note: "heuristic scan; an empty result does not prove the text is clean",
      },
      null,
      2,
    );
  const head = sorted.length ? `${sorted.length} possible secret(s) in ${scope}` : `No secret patterns matched in ${scope}.`;
  return [
    head,
    "",
    ...sorted.slice(0, 1000).map((f) => `${f.severity.toUpperCase().padEnd(6)} ${f.file}:${f.line}  ${f.title}  ${f.masked}`),
    sorted.length > 1000 ? `... and ${sorted.length - 1000} more` : "",
    "",
    sorted.length
      ? ROTATE
      : "This is a heuristic scan: custom, encoded or split secrets are not found. Also run Gitleaks or TruffleHog over the full history.",
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n");
}

type Mode = "diff" | "patch" | "text";
export function scanInput(text: string, mode: Mode, opts: ScanOptions = {}, removed = false): { found: Finding[]; scope: string } {
  const ls = rawLines(text);
  const found: Finding[] = [];
  if (/^diff --git /m.test(text) || mode !== "text") {
    const d = scanDiff(ls);
    if (d.files.length || mode !== "text") {
      if (mode === "diff" && !d.files.length) invalid("no diff found: paste git diff or git show output");
      for (const l of d.added) found.push(...scanLine(l.text, l.file, l.line, { ...opts, envFile: opts.envFile || /\.env/.test(l.file) }));
      if (removed) for (const l of d.removed) found.push(...scanLine(l.text, `${l.file} (removed line, still in history)`, l.line, opts));
      if (mode === "patch") for (const l of d.outside) found.push(...scanLine(l.text, "(message or header)", l.line, opts));
      for (const f of d.files)
        if (f.status === "added" && SENSITIVE_FILES.some((s) => s.re.test(f.path)))
          found.push({
            rule: "sensitive-file",
            title: "Sensitive file added",
            group: "env",
            severity: "medium",
            file: f.path,
            line: 0,
            masked: "(file name matches a sensitive pattern)",
            length: 0,
          });
      return { found, scope: `${d.files.length} file(s) of the diff${removed ? " (added and removed lines)" : " (added lines only)"}` };
    }
  }
  return { found: scanText(text, "(input)", opts), scope: `${ls.length} line(s) of text` };
}
const OUT = (found: Finding[], o: Opts, scope: string, name: string) =>
  out(
    render(found, o.str("format", "text") ?? "text", scope),
    name,
    { findings: found.length },
    o.str("format", "text") === "json" ? "application/json" : "text/plain",
  );

const scanner = (
  kh: string,
  subj: [string, string],
  mode: Mode,
  only: string[] | null,
  samples: [Record<string, string>, Record<string, string>],
  related: string[],
  removed = false,
  env = false,
): GitTool =>
  tool({
    kh,
    kind: "scan",
    subj,
    input: true,
    sensitive: true,
    options: [IN(), FILTER()],
    samples,
    related,
    refs: REFS,
    run: (o, text) => {
      lines(text);
      const r = scanInput(text, mode, { only: only ? new Set(only) : undefined, envFile: env }, removed);
      return OUT(r.found, o, r.scope, "secret-scan.txt");
    },
  });

const REL = ["git-secret-masking-tool", "git-history-secret-scan-command-generator", "git-credential-rotation-checklist-generator"];
const detectors: Record<string, GitTool> = {
  "git-diff-secret-detector": scanner(
    "កម្មវិធីរកអាថ៌កំបាំងក្នុង Git Diff",
    [
      "a git diff (only the added lines) for secrets before you commit or push",
      "git diff (តែបន្ទាត់ដែលបានបន្ថែម) ដើម្បីរកអាថ៌កំបាំងមុន commit ឬ push",
    ],
    "diff",
    null,
    [
      { input: SAMPLE_DIFF },
      { input: "diff --git a/a.txt b/a.txt\n--- a/a.txt\n+++ b/a.txt\n@@ -1 +1,2 @@\n hello\n+nothing secret here\n", format: "json" },
    ],
    ["git-patch-secret-detector", "git-commit-secret-detector", "git-secret-detection-hook-generator"],
  ),
  "git-patch-secret-detector": scanner(
    "កម្មវិធីរកអាថ៌កំបាំងក្នុង Git Patch",
    [
      "a patch (git format-patch output, including its mail headers and message) for secrets",
      "patch (លទ្ធផល git format-patch រួមទាំងក្បាលសំបុត្រ និងសារ) ដើម្បីរកអាថ៌កំបាំង",
    ],
    "patch",
    null,
    [
      {
        input: `From 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b Mon Sep 17 00:00:00 2001\nFrom: Dev <dev@example.com>\nSubject: [PATCH] add config\n\nToken for testing: ${FAKE_GH_TOKEN}\n---\n a.env | 1 +\n\ndiff --git a/a.env b/a.env\nnew file mode 100644\n--- /dev/null\n+++ b/a.env\n@@ -0,0 +1 @@\n+AWS_ACCESS_KEY_ID=${FAKE_AWS_KEY}\n`,
      },
      {
        input:
          "From abc Mon Sep 17 00:00:00 2001\nSubject: [PATCH] docs\n\n---\ndiff --git a/R.md b/R.md\n--- a/R.md\n+++ b/R.md\n@@ -1 +1,2 @@\n x\n+y\n",
      },
    ],
    ["git-diff-secret-detector", "git-commit-secret-detector", "git-format-patch-command-generator"],
    true,
  ),
  "git-commit-secret-detector": scanner(
    "កម្មវិធីរកអាថ៌កំបាំងក្នុង Commit",
    [
      "git show or git log -p output: the message, the added lines and the removed lines (a removed secret is still in history)",
      "លទ្ធផល git show ឬ git log -p៖ សារ បន្ទាត់ដែលបានបន្ថែម និងបន្ទាត់ដែលបានលុប (អាថ៌កំបាំងដែលបានលុបនៅតែនៅក្នុងប្រវត្តិ)",
    ],
    "patch",
    null,
    [
      {
        input: `commit 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b\nAuthor: Dev <dev@example.com>\n\n    remove the token ${FAKE_GH_TOKEN}\n\ndiff --git a/c.env b/c.env\n--- a/c.env\n+++ b/c.env\n@@ -1,2 +1 @@\n-TOKEN=${FAKE_GH_TOKEN}\n API=1\n`,
      },
      { input: "commit 2b\nAuthor: A <a@e.com>\n\n    fix typo\n\ndiff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-teh\n+the\n" },
    ],
    ["git-diff-secret-detector", "git-history-secret-scan-command-generator", "git-history-secret-removal-planner"],
    true,
  ),
  "git-hardcoded-credential-detector": scanner(
    "កម្មវិធីរកព័ត៌មានសម្ងាត់ដែលសរសេរក្នុងកូដ",
    [
      "text or code for hard-coded credentials (passwords, secrets and credentials inside URLs)",
      "អត្ថបទ ឬកូដ ដើម្បីរកព័ត៌មានសម្ងាត់ដែលសរសេរក្នុងកូដ (ពាក្យសម្ងាត់ អាថ៌កំបាំង និងព័ត៌មានសម្ងាត់ក្នុង URL)",
    ],
    "text",
    ["generic-password", "generic-secret", "url-credentials", "azure-storage-key"],
    [{ input: SAMPLE_TEXT }, { input: SAMPLE_CLEAN }],
    REL,
  ),
  "git-api-key-detector": scanner(
    "កម្មវិធីរក API Key",
    [
      "text for API keys of well-known services (AWS, Google, Stripe, SendGrid, Twilio, Azure)",
      "អត្ថបទ ដើម្បីរក API key នៃសេវាល្បីៗ (AWS, Google, Stripe, SendGrid, Twilio, Azure)",
    ],
    "text",
    ["aws-access-key-id", "aws-secret-access-key", "google-api-key", "stripe-live-key", "sendgrid-key", "twilio-key", "azure-storage-key"],
    [
      { input: `aws_access_key_id = ${FAKE_AWS_KEY}\nsendgrid = SG.${"a1B2c3D4e5F6g7H8".repeat(2)}.${"i9J0k1L2m3N4o5P6".repeat(2)}\n` },
      { input: "const key = process.env.API_KEY;\n" },
    ],
    REL,
  ),
  "git-private-key-detector": scanner(
    "កម្មវិធីរក Private Key",
    [
      "text for private key blocks (RSA, EC, OpenSSH, PGP, PKCS#8); the key body is never shown",
      "អត្ថបទ ដើម្បីរកប្លុក private key (RSA, EC, OpenSSH, PGP, PKCS#8)៖ តួនៃ key មិនត្រូវបានបង្ហាញទេ",
    ],
    "text",
    ["private-key-block"],
    [
      { input: "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmU=\n-----END OPENSSH PRIVATE KEY-----\n" },
      { input: "-----BEGIN PUBLIC KEY-----\nMFkw\n-----END PUBLIC KEY-----\n" },
    ],
    ["git-sensitive-file-detector", "git-credential-rotation-checklist-generator", "ssh-public-key-viewer"],
  ),
  "git-password-detector": scanner(
    "កម្មវិធីរកពាក្យសម្ងាត់",
    ["text for hard-coded passwords and passwords inside URLs", "អត្ថបទ ដើម្បីរកពាក្យសម្ងាត់ដែលសរសេរក្នុងកូដ និងពាក្យសម្ងាត់ក្នុង URL"],
    "text",
    ["generic-password", "url-credentials"],
    [
      { input: 'db_password: "Tr0ub4dor&3xYz"\nurl = https://admin:hunter2hunter2@db.example.com/\n' },
      { input: 'password = "${DB_PASSWORD}"\nPASSWORD=changeme\n' },
    ],
    REL,
  ),
  "git-access-token-detector": scanner(
    "កម្មវិធីរក Access Token",
    ["text for access tokens (GitHub, GitLab, Slack, npm, JWT)", "អត្ថបទ ដើម្បីរក access token (GitHub, GitLab, Slack, npm, JWT)"],
    "text",
    ["github-token", "github-fine-grained-pat", "gitlab-pat", "slack-token", "npm-token", "jwt"],
    [
      { input: `Authorization: token ${FAKE_GH_TOKEN}\nSLACK=xoxb-123456789012-abcdefghijkl\n` },
      { input: "token: ${{ secrets.GITHUB_TOKEN }}\n" },
    ],
    REL,
  ),
  "git-sensitive-environment-file-detector": scanner(
    "កម្មវិធីរកឯកសារបរិស្ថានរសើប",
    [
      "an environment file (.env) for secret values next to secret-like names",
      "ឯកសារបរិស្ថាន (.env) ដើម្បីរកតម្លៃសម្ងាត់នៅជាប់ឈ្មោះដែលស្រដៀងអាថ៌កំបាំង",
    ],
    "text",
    null,
    [
      {
        input:
          "NODE_ENV=production\nDATABASE_PASSWORD=Pr0dP4ssw0rd!\nSESSION_SECRET=9f8e7d6c5b4a39281706f5e4d3c2b1a0\nPORT=3000\nSTRIPE_KEY=${STRIPE_KEY}\n",
      },
      { input: "export API_TOKEN=abc123def456ghi789\nDEBUG=true\n" },
    ],
    ["git-sensitive-file-detector", "git-secret-masking-tool", "git-sensitive-file-removal-planner"],
    false,
    true,
  ),
};

const maskTool = tool({
  kh: "ឧបករណ៍បិទបាំងអាថ៌កំបាំង",
  kind: "scan",
  subj: [
    "text and returns it with every secret it finds replaced by a masked preview (safe to share in a bug report)",
    "អត្ថបទ ហើយបញ្ជូនត្រឡប់វាវិញដោយអាថ៌កំបាំងគ្រប់យ៉ាងដែលរកឃើញត្រូវបានជំនួសដោយការមើលជាមុនដែលបិទបាំង (សុវត្ថិភាពក្នុងការចែករំលែកក្នុងរបាយការណ៍កំហុស)",
  ],
  extra: [
    "Masking only hides what the patterns find: read the result before you share it.",
    "ការបិទបាំងលាក់តែអ្វីដែលលំនាំរកឃើញ៖ អានលទ្ធផលមុនចែករំលែក។",
  ],
  input: true,
  sensitive: true,
  options: [IN()],
  samples: [{ input: SAMPLE_TEXT }, { input: "remote: https://ci-bot:ghp_unused@github.com/acme/repo.git\nnothing else\n" }],
  related: ["git-api-key-detector", "git-access-token-detector", "git-hardcoded-credential-detector"],
  refs: REFS,
  run: (_o, text) => {
    lines(text);
    const m = maskText(text, { envFile: false });
    return out(`# ${m.count} value(s) masked\n${m.text}`, "masked.txt", { masked: m.count });
  },
});

const sensFile = tool({
  kh: "កម្មវិធីរកឯកសាររសើប",
  kind: "scan",
  subj: [
    "a list of file paths (git ls-files, git diff --name-only) for files that usually hold secrets (.env, keys, credentials, state files)",
    "បញ្ជីផ្លូវឯកសារ (git ls-files, git diff --name-only) ដើម្បីរកឯកសារដែលជាធម្មតាមានអាថ៌កំបាំង (.env key credentials ឯកសារ state)",
  ],
  input: true,
  sensitive: true,
  options: [
    inp("Paste file paths, one per line (git ls-files output works).", "បិទភ្ជាប់ផ្លូវឯកសារ មួយក្នុងមួយបន្ទាត់ (លទ្ធផល git ls-files ប្រើបាន)។"),
    FILTER(),
  ],
  samples: [
    { input: ".env\nsrc/app.ts\nconfig/credentials.json\ndeploy/id_rsa\n.env.example\nterraform.tfstate\ndocs/readme.md" },
    { input: "src/main.rs\nCargo.toml\n", format: "json" },
  ],
  related: ["git-sensitive-file-removal-planner", "git-sensitive-environment-file-detector", "gitignore-generator"],
  refs: REFS,
  run: (o, text) => {
    const paths = pathsFromText(lines(text));
    if (!paths.length) invalid("no paths found");
    const hits = paths.flatMap((p) =>
      SENSITIVE_FILES.filter((s) => s.re.test(p))
        .slice(0, 1)
        .map((s) => ({ path: p, why: s.why, severity: s.severity })),
    );
    if (o.str("format", "text") === "json")
      return out(
        JSON.stringify({ checked: paths.length, hits, note: "name based; a file with a harmless name can still hold a secret" }, null, 2),
        "sensitive-files.json",
        { hits: hits.length },
        "application/json",
      );
    return out(
      [
        `${hits.length} of ${paths.length} path(s) look sensitive`,
        ...hits.map((h) => `${h.severity.toUpperCase().padEnd(6)} ${h.path}: ${h.why}`),
        "",
        hits.length
          ? "Stop tracking: git rm --cached -- <path>, add it to .gitignore, and rotate anything the file contained. History still has it: see the removal planner."
          : "No sensitive file names matched. This checks names only, not content.",
      ].join("\n"),
      "sensitive-files.txt",
      { hits: hits.length },
    );
  },
});

const histScan = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាស្កេនអាថ៌កំបាំងក្នុងប្រវត្តិ",
  kind: "cmd",
  subj: [
    "a command that scans the whole Git history for secrets with Gitleaks, TruffleHog or plain git",
    "ពាក្យបញ្ជាដែលស្កេនប្រវត្តិ Git ទាំងមូលដើម្បីរកអាថ៌កំបាំងដោយ Gitleaks, TruffleHog ឬ git ធម្មតា",
  ],
  extra: [
    "The commands only read the repository. The report they write contains secrets: restrict it (chmod 600) and delete it afterwards.",
    "ពាក្យបញ្ជាអានតែ repository ប៉ុណ្ណោះ។ របាយការណ៍ដែលពួកវាសរសេរមានអាថ៌កំបាំង៖ កម្រិតវា (chmod 600) ហើយលុបវាបន្ទាប់។",
  ],
  options: [
    se("tool", ["gitleaks", "trufflehog", "git"], "gitleaks", "Scanner.", "ឧបករណ៍ស្កេន។"),
    se(
      "scope",
      ["all", "branch", "since"],
      "all",
      "All refs, the current branch, or since a date.",
      "គ្រប់ ref, branch បច្ចុប្បន្ន ឬចាប់ពីកាលបរិច្ឆេទ។",
    ),
    tx("since", "2025-01-01", "Date for scope=since (YYYY-MM-DD).", "កាលបរិច្ឆេទសម្រាប់ scope=since (YYYY-MM-DD)។"),
    tx(
      "pattern",
      "AKIA[0-9A-Z]{16}",
      "Regular expression for the plain git variant (no quotes or backslashes).",
      "កន្សោមធម្មតាសម្រាប់ git ធម្មតា (គ្មានសញ្ញាសម្រង់ ឬ backslash)។",
    ),
  ],
  samples: [{}, { tool: "trufflehog", scope: "since", since: "2025-06-01" }],
  related: ["gitleaks-configuration-generator", "trufflehog-scan-command-generator", "git-history-secret-removal-planner"],
  refs: REFS,
  run: (o) => {
    const tool2 = o.choice("tool", ["gitleaks", "trufflehog", "git"] as const, "gitleaks");
    const scope = o.choice("scope", ["all", "branch", "since"] as const, "all");
    const since = o.str("since", "2025-01-01") ?? "";
    if (scope === "since" && !/^\d{4}-\d{2}-\d{2}$/.test(since)) invalid("since must be YYYY-MM-DD");
    const log = scope === "all" ? "--all" : scope === "since" ? `--all --since=${since}` : "HEAD";
    if (tool2 === "gitleaks")
      return out(
        [
          "# Gitleaks 8.19+; runs locally, no network",
          `gitleaks git --redact --verbose --log-opts="${log}" --report-format json --report-path gitleaks-report.json .`,
          "chmod 600 gitleaks-report.json   # the report lists findings: protect it, delete it when done",
          "# analyze the report with the Gitleaks report analyzer tool",
        ].join("\n"),
        "history-scan.sh",
      );
    if (tool2 === "trufflehog")
      return out(
        [
          "# --no-verification keeps the scan offline: without it TruffleHog sends found secrets to the provider to check whether they are live",
          `trufflehog git file://"$(pwd)" --no-verification --json${scope === "since" ? ` --since-commit="$(git rev-list -1 --before=${since} HEAD)"` : ""}${scope === "branch" ? ' --branch "$(git rev-parse --abbrev-ref HEAD)"' : ""} > trufflehog-report.json`,
          "chmod 600 trufflehog-report.json",
        ].join("\n"),
        "history-scan.sh",
      );
    const re = safeRegex(o.str("pattern", "AKIA[0-9A-Z]{16}") ?? "", "pattern");
    return out(
      [
        `# lists commits whose changes add or remove text matching the pattern (read-only)`,
        `git log ${log} --oneline --pickaxe-regex -S'${re}'`,
        "# then look at one commit without printing the value: git show --stat <commit>",
      ].join("\n"),
      "history-scan.sh",
    );
  },
});

// ------------------------------------------------------------------------------------------------- repository and configuration analysis
const repoAnalyzer = tool({
  kh: "កម្មវិធីវិភាគសុវត្ថិភាព Repository",
  kind: "analyze",
  subj: [
    "a repository file list (git ls-files) for tracked secrets, missing security files and risky CI settings",
    "បញ្ជីឯកសារ repository (git ls-files) ដើម្បីរកអាថ៌កំបាំងដែលបានតាមដាន ឯកសារសុវត្ថិភាពដែលបាត់ និងការកំណត់ CI ដែលប្រថុយ",
  ],
  extra: [
    "It sees only the file names you paste, not their content or the host settings.",
    "វាឃើញតែឈ្មោះឯកសារដែលអ្នកបិទភ្ជាប់ មិនមែនមាតិកា ឬការកំណត់ host ទេ។",
  ],
  input: true,
  sensitive: true,
  options: [inp("Paste git ls-files output.", "បិទភ្ជាប់លទ្ធផល git ls-files។")],
  samples: [
    { input: "README.md\nsrc/main.ts\n.env\n.github/workflows/ci.yml\npackage.json\nconfig/id_rsa\n" },
    {
      input: "README.md\nSECURITY.md\n.gitignore\n.github/CODEOWNERS\n.github/dependabot.yml\n.github/workflows/ci.yml\nsrc/a.go\ngo.sum\n",
    },
  ],
  related: ["git-sensitive-file-detector", "git-security-checklist-generator", "git-configuration-security-checker"],
  refs: REFS,
  run: (_o, text) => {
    const paths = pathsFromText(lines(text));
    const has = (re: RegExp) => paths.some((p) => re.test(p));
    const f: string[] = [];
    for (const p of paths)
      for (const s of SENSITIVE_FILES)
        if (s.re.test(p)) {
          f.push(`${s.severity.toUpperCase()}: ${p} is tracked (${s.why})`);
          break;
        }
    if (!has(/(^|\/)SECURITY\.md$/i)) f.push("INFO: no SECURITY.md (how to report a vulnerability)");
    if (!has(/(^|\/)\.gitignore$/)) f.push("WARN: no .gitignore");
    if (!has(/(^|\/)CODEOWNERS$/)) f.push("INFO: no CODEOWNERS");
    if (!has(/dependabot\.ya?ml$|renovate(\.json5?|rc)?$/i)) f.push("INFO: no Dependabot or Renovate configuration");
    if (has(/\.github\/workflows\//) && !has(/codeql|security|scan/i))
      f.push("INFO: workflows exist but none looks like a security scan (CodeQL or similar)");
    if (!has(/(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|go\.sum|Cargo\.lock|Gemfile\.lock|composer\.lock)$/))
      f.push("INFO: no lock file found: builds are not reproducible");
    if (has(/\.(?:exe|dll|so|dylib|jar)$/i)) f.push("WARN: compiled binaries are tracked; they cannot be reviewed");
    return out(
      [
        `${paths.length} paths checked`,
        ...(f.length ? f : ["No findings from file names."]),
        "",
        "Also check the host settings: branch protection, secret scanning and push protection, 2FA, and who has access.",
      ].join("\n"),
      "repository-security.txt",
      { findings: f.length },
    );
  },
});

export function parseConfig(text: string): { key: string; value: string; line: number }[] {
  const res: { key: string; value: string; line: number }[] = [];
  let section = "";
  rawLines(text).forEach((raw, i) => {
    const l = raw.trim();
    if (!l || l.startsWith("#") || l.startsWith(";")) return;
    const s = /^\[\s*([A-Za-z0-9.-]+)(?:\s+"((?:[^"\\]|\\.)*)")?\s*\]$/.exec(l);
    if (s) {
      section = s[2] !== undefined ? `${s[1].toLowerCase()}.${s[2]}` : s[1].toLowerCase();
      return;
    }
    const kv = /^([A-Za-z][A-Za-z0-9-]*)\s*=\s*(.*)$/.exec(l);
    if (kv && section) res.push({ key: `${section}.${kv[1].toLowerCase()}`, value: kv[2].replace(/^"(.*)"$/, "$1"), line: i + 1 });
    else {
      const ll = /^([A-Za-z0-9.-]+(?:\.[^=\s]+)*\.[A-Za-z][A-Za-z0-9-]*)=(.*)$/.exec(l);
      if (ll) {
        const idx = ll[1].lastIndexOf(".");
        res.push({
          key: `${ll[1].slice(0, idx).replace(/^([^.]+)/, (m) => m.toLowerCase())}.${ll[1].slice(idx + 1).toLowerCase()}`,
          value: ll[2],
          line: i + 1,
        });
      }
    }
  });
  return res;
}
export function checkConfig(text: string): string[] {
  const f: string[] = [];
  const cfg = parseConfig(text);
  if (!cfg.length) invalid("no configuration entries found: paste .gitconfig or git config --list output");
  const val = (v: string) => (v.length > 60 ? `${v.slice(0, 57)}...` : v);
  for (const { key, value, line } of cfg) {
    const v = value.toLowerCase();
    if (/(^|\.)sslverify$/.test(key) && ["false", "no", "off", "0"].includes(v))
      f.push(
        `HIGH   line ${line}: ${key} = false turns TLS verification off (man-in-the-middle risk). Fix the certificate instead: http.sslCAInfo.`,
      );
    if (key === "credential.helper" && v === "store")
      f.push(
        `MEDIUM line ${line}: credential.helper = store keeps passwords in plain text (~/.git-credentials). Use osxkeychain, manager or libsecret.`,
      );
    if (key.startsWith("credential.") && key.endsWith(".helper") && v.startsWith("!"))
      f.push(`MEDIUM line ${line}: ${key} runs a shell command (${val(value)}); make sure you wrote it.`);
    if (
      /^remote\..*\.(?:url|pushurl)$|^url\..*\.insteadof$|^url\..*\.pushinsteadof$|^http\.proxy$/.test(key) &&
      /\/\/[^/@\s]+(?::[^/@\s]*)?@/.test(value)
    )
      f.push(`HIGH   line ${line}: ${key} contains credentials (${maskUrl(value)}). Use a credential helper or SSH.`);
    if (key === "core.sshcommand" && /StrictHostKeyChecking\s*=?\s*(?:no|off)|UserKnownHostsFile\s*=?\s*\/dev\/null/i.test(value))
      f.push(`HIGH   line ${line}: core.sshCommand disables host key checking.`);
    if (/^protocol\.(?:.*\.)?allow$/.test(key) && v === "always")
      f.push(
        `MEDIUM line ${line}: ${key} = always enables a transport that is restricted by default (ext and file clones can run commands or read local files).`,
      );
    if (key === "safe.directory" && value.trim() === "*")
      f.push(`MEDIUM line ${line}: safe.directory = * disables the ownership check for every repository.`);
    if (/^(?:transfer|fetch|receive)\.fsckobjects$/.test(key) && ["false", "no", "off", "0"].includes(v))
      f.push(`LOW    line ${line}: ${key} = false skips object validation.`);
    if (key === "core.hookspath" && /^(?:\/tmp|\/var\/tmp|~?\/?\.\.|\/dev\/shm)/.test(value))
      f.push(`MEDIUM line ${line}: core.hooksPath points to a shared or parent location (${val(value)}); hooks there run on every commit.`);
    if (/^url\..*\.insteadof$/.test(key) && /^git:\/\//.test(value))
      f.push(`LOW    line ${line}: ${key} rewrites to the unauthenticated git:// protocol.`);
    if (key === "commit.gpgsign" && ["false", "no", "off", "0"].includes(v)) f.push(`LOW    line ${line}: commit signing is turned off.`);
    if (/^(?:http|https)\.[^.]+.*\.extraheader$|^http\.extraheader$/.test(key) && /authorization|token|bearer/i.test(value))
      f.push(`HIGH   line ${line}: ${key} stores an authorization header in the configuration.`);
  }
  if (!cfg.some((c) => c.key === "credential.helper"))
    f.push("INFO   no credential.helper set in the pasted configuration (fine if it is set elsewhere).");
  return f;
}
const confCheck = tool({
  kh: "កម្មវិធីពិនិត្យសុវត្ថិភាពការកំណត់ Git",
  kind: "analyze",
  subj: [
    "a Git configuration (.gitconfig or git config --list) for insecure settings",
    "ការកំណត់ Git (.gitconfig ឬ git config --list) ដើម្បីរកការកំណត់មិនសុវត្ថិភាព",
  ],
  extra: ["Credentials found in values are masked in the report.", "ព័ត៌មានសម្ងាត់ដែលរកឃើញក្នុងតម្លៃត្រូវបានបិទបាំងក្នុងរបាយការណ៍។"],
  input: true,
  sensitive: true,
  options: [inp("Paste .gitconfig content or git config --list output.", "បិទភ្ជាប់មាតិកា .gitconfig ឬលទ្ធផល git config --list។")],
  samples: [
    {
      input:
        '[http]\n\tsslVerify = false\n[credential]\n\thelper = store\n[remote "origin"]\n\turl = https://dev:s3cretpassw0rd@git.example.com/app.git\n[safe]\n\tdirectory = *\n',
    },
    { input: "user.name=Ada\ncredential.helper=osxkeychain\ncommit.gpgsign=true\nprotocol.file.allow=always\n" },
  ],
  related: ["git-repository-security-analyzer", "git-security-checklist-generator", "git-ssh-commit-signing-configuration-generator"],
  refs: ["git-config", "git-credential", "git-http-ssl"],
  run: (_o, text) => {
    const f = checkConfig(text);
    return out(
      f.length ? [`${f.length} finding(s)`, ...f].join("\n") : "No insecure settings found in the pasted configuration.",
      "config-security.txt",
      { findings: f.length },
    );
  },
});

export const securityTools: Record<string, GitTool> = {
  "git-repository-security-analyzer": repoAnalyzer,
  "git-configuration-security-checker": confCheck,
  ...detectors,
  "git-history-secret-scan-command-generator": histScan,
  "git-sensitive-file-detector": sensFile,
  "git-secret-masking-tool": maskTool,
  ...securityMoreTools,
};
void bo;
void RULE_TITLES;
