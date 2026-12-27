/* Git Troubleshooting Tools (agent D), part 2: the read-only diagnostic script and the masked issue report. */
import { maskSecrets, oneLine, textLines } from "../core/d-kit";
import { inp, invalid, out, se, tool, tx, type GitTool } from "../core/c-kit";

const MASK_SH = `sed -E 's#(://)[^/@[:space:]]+@#\\1***@#g'`;
const MASK_PS = `-replace '(://)[^/@\\s]+@','$1***@'`;

const PROBLEMS = ["general", "network", "auth", "ssl", "performance", "corruption", "windows"] as const;

const diagnostic = tool({
  kh: "កម្មវិធីបង្កើត script វិនិច្ឆ័យ Git",
  kind: "gen",
  subj: [
    "a read-only diagnostic script that collects Git, network and configuration facts into one file",
    "script វិនិច្ឆ័យបែបអានតែប៉ុណ្ណោះ ដែលប្រមូលព័ត៌មាន Git បណ្តាញ និងការកំណត់ទៅក្នុងឯកសារតែមួយ",
  ],
  extra: [
    "The script only reads and writes one report file. Credentials inside URLs are masked, but read the file before sharing it.",
    "script អាន និងសរសេរតែឯកសាររបាយការណ៍មួយប៉ុណ្ណោះ។ ព័ត៌មានសម្ងាត់ក្នុង URL ត្រូវបានបិទបាំង ប៉ុន្តែសូមអានឯកសារមុនចែករំលែក។",
  ],
  options: [
    se(
      "shell",
      ["bash", "powershell"],
      "bash",
      "Script language: bash (Linux, macOS, Git Bash, WSL) or PowerShell.",
      "ភាសា script៖ bash (Linux, macOS, Git Bash, WSL) ឬ PowerShell។",
    ),
    se("problem", PROBLEMS, "general", "Kind of problem, to add targeted checks.", "ប្រភេទបញ្ហា ដើម្បីបន្ថែមការពិនិត្យត្រូវគោល។"),
    tx("host", "github.com", "Git host to test (network, auth and ssl checks).", "host Git ដែលត្រូវសាកល្បង (ការពិនិត្យបណ្តាញ auth និង ssl)។"),
    tx("report", "git-diagnostics.txt", "Report file name.", "ឈ្មោះឯកសាររបាយការណ៍។"),
  ],
  samples: [
    { shell: "bash", problem: "general" },
    { shell: "powershell", problem: "ssl", host: "gitlab.com", report: "diag.txt" },
  ],
  related: ["git-troubleshooting-report-generator", "git-error-analyzer", "git-installation-verification-generator"],
  refs: ["git-docs", "git-config", "git-fsck"],
  run: (o) => {
    const shell = o.choice("shell", ["bash", "powershell"] as const, "bash");
    const problem = o.choice("problem", PROBLEMS, "general");
    const host = oneLine(o.str("host", "github.com") ?? "", "host", 100).toLowerCase();
    if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host)) invalid("host must be a plain host name");
    const rep = oneLine(o.str("report", "git-diagnostics.txt") ?? "", "report", 60);
    if (!/^[A-Za-z0-9._-]+$/.test(rep)) invalid("report name may only contain letters, digits, . _ -");
    const bash = shell === "bash";
    const L: string[] = [];
    const sec = (title: string, cmds: string[]) => {
      if (bash) L.push(`section ${JSON.stringify(title)}`, ...cmds.map((c) => c));
      else L.push(`Section ${JSON.stringify(title)}`, ...cmds);
      L.push("");
    };
    if (bash)
      L.push(
        "#!/usr/bin/env bash",
        "# Read-only Git diagnostics. Writes " + rep + ". Nothing is modified.",
        "set -u",
        `OUT=${rep}`,
        ': > "$OUT"',
        'section() { printf "\\n=== %s ===\\n" "$1" >> "$OUT"; }',
        'run() { printf \'$ %s\\n\' "$*" >> "$OUT"; "$@" 2>&1 | ' + MASK_SH + ' >> "$OUT" || true; }',
        "",
      );
    else
      L.push(
        "# Read-only Git diagnostics (PowerShell). Writes " + rep + ". Nothing is modified.",
        `$Out = '${rep}'`,
        "Set-Content -Path $Out -Value ''",
        'function Section($t) { Add-Content $Out "`n=== $t ===" }',
        'function Run($cmd) { Add-Content $Out "$ $cmd"; (Invoke-Expression "$cmd 2>&1" | Out-String) ' + MASK_PS + " | Add-Content $Out }",
        "",
      );
    const R = (c: string) => (bash ? `run ${c}` : `Run '${c.replace(/'/g, "''")}'`);
    sec("Versions", [R("git --version"), bash ? R("uname -a") : R("systeminfo | Select-String 'OS Name','OS Version'")]);
    sec("Repository", [R("git rev-parse --show-toplevel"), R("git status --short --branch"), R("git remote -v"), R("git branch -vv")]);
    sec("Configuration (origins shown, URLs masked)", [R("git config --list --show-origin")]);
    if (problem === "network" || problem === "auth" || problem === "ssl" || problem === "general")
      sec("Reachability", [
        bash ? R(`curl -sS -I https://${host}`) : R(`curl.exe -sS -I https://${host}`),
        R(`ssh -o BatchMode=yes -T git@${host}`),
      ]);
    if (problem === "ssl")
      sec("TLS", [
        R("git config --show-origin --get-regexp '^http\\.'"),
        bash ? R(`curl -sv https://${host} -o /dev/null`) : R(`curl.exe -sv https://${host} -o NUL`),
      ]);
    if (problem === "auth")
      sec("Credentials (helper names only)", [R("git config --show-origin --get-all credential.helper"), R("ssh-add -l")]);
    if (problem === "performance")
      sec("Size and speed", [
        R("git count-objects -vH"),
        R("git config --show-origin --get-regexp '^(core.fsmonitor|core.untrackedCache|feature.manyFiles|gc.auto)'"),
      ]);
    if (problem === "corruption") sec("Integrity (read-only)", [R("git fsck --full --no-dangling")]);
    if (problem === "windows")
      sec("Windows settings", [
        R("git config --show-origin --get-regexp '^core\\.(autocrlf|longpaths|filemode|symlinks|ignorecase)'"),
        R("git config --show-origin --get credential.helper"),
      ]);
    L.push(
      bash
        ? 'echo "Wrote $OUT. Read it before sharing: secrets in remote URLs are masked, other content is not."'
        : 'Write-Host "Wrote $Out. Read it before sharing: secrets in remote URLs are masked, other content is not."',
    );
    return out(L.join("\n"), bash ? "git-diagnostics.sh" : "git-diagnostics.ps1", { shell, problem }, "text/plain");
  },
});

const report = tool({
  kh: "កម្មវិធីបង្កើតរបាយការណ៍ដោះស្រាយបញ្ហា Git",
  kind: "analyze",
  subj: [
    "a Git problem report (environment, steps, expected, actual) with secrets masked",
    "របាយការណ៍បញ្ហា Git (បរិស្ថាន ជំហាន លទ្ធផលរំពឹង លទ្ធផលពិត) ដោយបិទបាំងសម្ងាត់",
  ],
  extra: [
    "Masking covers URL credentials and common token formats only. Read the report before posting it in an issue or chat.",
    "ការបិទបាំងគ្របដណ្តប់តែព័ត៌មានសម្ងាត់ក្នុង URL និងទម្រង់ token ទូទៅប៉ុណ្ណោះ។ សូមអានរបាយការណ៍មុនបង្ហោះ។",
  ],
  input: true,
  sensitive: true,
  options: [
    inp("Paste the error output or the log lines that show the problem.", "បិទភ្ជាប់លទ្ធផលកំហុស ឬបន្ទាត់ log ដែលបង្ហាញបញ្ហា។"),
    tx("title", "git push fails with 403", "Short title of the problem.", "ចំណងជើងខ្លីនៃបញ្ហា។"),
    tx("command", "git push origin main", "The command that fails.", "ពាក្យបញ្ជាដែលបរាជ័យ។"),
    tx("gitVersion", "", "Output of git --version (optional).", "លទ្ធផលនៃ git --version (ស្រេចចិត្ត)។"),
    se("os", ["linux", "macos", "windows", "wsl"], "linux", "Operating system.", "ប្រព័ន្ធប្រតិបត្តិការ។"),
    tx("expected", "The push succeeds.", "What you expected to happen.", "អ្វីដែលអ្នករំពឹងថានឹងកើតឡើង។"),
    tx("steps", "Clone the repository; commit; push", "Steps to reproduce, separated by semicolons.", "ជំហានបង្កើតឡើងវិញ ផ្តាច់ដោយ semicolon។"),
  ],
  samples: [
    {
      input:
        "remote: Permission to acme/app.git denied to mallory.\nfatal: unable to access 'https://mallory:ghp_abcdefghijklmnop1234567890@github.com/acme/app.git/': The requested URL returned error: 403",
      title: "push fails with 403",
      command: "git push origin main",
      os: "linux",
    },
    {
      input: "fatal: detected dubious ownership in repository at 'C:/work/app'",
      title: "dubious ownership on a shared drive",
      command: "git status",
      os: "windows",
      gitVersion: "git version 2.43.0.windows.1",
      expected: "status prints",
      steps: "open the folder from another user; run git status",
    },
  ],
  related: ["git-error-analyzer", "git-diagnostic-script-generator", "git-authentication-error-analyzer"],
  refs: ["git-docs", "pro-git"],
  run: (o, text) => {
    if (!text.trim()) invalid("paste the error output first");
    const lines = textLines(text, 2000).map((l) => maskSecrets(l));
    const steps = (o.str("steps", "") ?? "")
      .split(";")
      .map((s) => oneLine(s, "step", 200))
      .filter(Boolean);
    const md = [
      `## ${oneLine(o.str("title", "Git problem") ?? "", "title")}`,
      "",
      "### Environment",
      `- OS: ${o.str("os", "linux")}`,
      `- Git: ${oneLine(o.str("gitVersion", "") ?? "", "gitVersion", 120) || "(not given)"}`,
      "",
      "### Command",
      "```",
      oneLine(o.str("command", "") ?? "", "command", 300),
      "```",
      "",
      "### Steps to reproduce",
      ...(steps.length ? steps.map((s, i) => `${i + 1}. ${s}`) : ["(not given)"]),
      "",
      "### Expected",
      oneLine(o.str("expected", "") ?? "", "expected", 300) || "(not given)",
      "",
      "### Actual output (secrets masked)",
      "```",
      ...lines.slice(0, 200),
      "```",
      "",
      "### Already tried",
      "- [ ] git fetch / git status",
      "- [ ] the read-only commands suggested by the Git error analyzers",
    ];
    return out(md.join("\n"), "git-problem-report.md", {}, "text/markdown");
  },
});

export const troubleshootingMoreTools: Record<string, GitTool> = {
  "git-diagnostic-script-generator": diagnostic,
  "git-troubleshooting-report-generator": report,
};
