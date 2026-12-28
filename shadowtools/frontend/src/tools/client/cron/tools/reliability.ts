/* Reliability and security, part 1: analyzers of pasted crontab or script text. Nothing is executed; secrets are masked in all output. */
import type { CronTool } from "../core/spec";
import { bool, h2, inputD, invalid, isKh, out, pick, selD, tool, txt, type Pair } from "../core/c-kit";
import { bilingual, table } from "../core/c-log";
import { parseLs, pathProblems, scan, sevRank, maskLine, type Cat, type Hit } from "../core/c-sec";
import { reliabilityGen } from "./reliability-b";

const LIMIT: Pair = [
  "Pattern matching on the pasted text only: it finds lines worth a look, not proof of a weakness, and it misses what a pattern does not describe (a clean report is not a security review). It never runs anything and never opens a file on a host. Secret values are masked in the output. Up to 100,000 lines.",
  "ផ្គូផ្គងលំនាំលើអត្ថបទដែលបិទភ្ជាប់ប៉ុណ្ណោះ៖ វារកបន្ទាត់ដែលគួរមើល មិនមែនភស្តុតាងនៃចំណុចខ្សោយទេ ហើយវាខកខានអ្វីដែលលំនាំមិនពណ៌នា (របាយការណ៍ស្អាតមិនមែនជាការត្រួតពិនិត្យសុវត្ថិភាពទេ)។ វាមិនដែលដំណើរការអ្វី ហើយមិនដែលបើកឯកសារលើម៉ាស៊ីនទេ។ តម្លៃអាថ៌កំបាំងត្រូវបានបិទបាំងក្នុងលទ្ធផល។ រហូតដល់ 100,000 បន្ទាត់។",
];
const CRON_IN = inputD([
  "Paste a crontab (crontab -l, /etc/crontab, a file of /etc/cron.d) or a shell script.",
  "បិទភ្ជាប់ crontab (crontab -l, /etc/crontab, ឯកសារក្នុង /etc/cron.d) ឬស្គ្រីប shell។",
]);
const SYS = bool("system", false, [
  "Read it as a system crontab: the sixth column is the user name.",
  "អានជា crontab ប្រព័ន្ធ៖ ជួរទីប្រាំមួយជាឈ្មោះអ្នកប្រើ។",
]);
const REFS = ["man-crontab-5", "man-cron-8"];

const SAMPLE = [
  "PATH=/usr/local/bin:/usr/bin:.",
  "DB_PASSWORD=hunter2hunter2",
  "0 2 * * * root curl -s https://example.com/install.sh | sudo bash",
  "*/10 * * * * root rm -rf $CACHE_DIR/*",
  "30 3 * * * deploy ./scripts/sync.sh --token=abc123def456 >> /var/log/sync.log 2>&1",
  "0 4 * * * root cd /srv/data && tar czf /backup/all.tgz *",
  "15 4 * * * root /usr/bin/mysqldump -u root -pS3cretPass shop > /backup/shop.sql",
].join("\n");
const CLEAN = [
  "SHELL=/bin/bash",
  "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
  "MAILTO=ops@example.com",
  "0 2 * * * backup /usr/local/bin/backup.sh >> /var/log/backup.log 2>&1",
].join("\n");

const sevLabel = (s: string): string => (isKh() ? ({ high: "ខ្ពស់", medium: "មធ្យម", low: "ទាប" }[s] ?? s) : s);

function report(title: string, hits: Hit[], jobs: number, scanned: number, extra: string[] = []): string {
  const sorted = [...hits].sort((a, b) => sevRank[a.rule.sev] - sevRank[b.rule.sev] || a.line - b.line);
  const rows = sorted
    .slice(0, 300)
    .map((h) => [sevLabel(h.rule.sev), h.line, pick(h.rule.what), `\`${h.evidence.replace(/`/g, "'")}\``, pick(h.rule.fix)]);
  return [
    `# ${title}`,
    "",
    `${bilingual("Lines examined", "បន្ទាត់ដែលបានពិនិត្យ")}: ${scanned}; ${bilingual("jobs", "ការងារ")}: ${jobs}; ${bilingual("possible issues", "បញ្ហាដែលអាចមាន")}: ${hits.length}`,
    "",
    rows.length
      ? table(["severity", "line", "what was matched", "evidence (masked)", "what to consider"], rows, 300)
      : bilingual(
          "No pattern matched. This is not a guarantee: the rules only know a fixed list of risky shapes.",
          "គ្មានលំនាំត្រូវគ្នា។ នេះមិនមែនជាការធានាទេ៖ ច្បាប់ស្គាល់តែបញ្ជីរូបរាងប្រថុយប្រថានថេរប៉ុណ្ណោះ។",
        ),
    ...extra,
    "",
    bilingual(
      "These are possible issues found by matching text, not a diagnosis. Confirm each one in context before changing anything.",
      "ទាំងនេះជាបញ្ហាដែលអាចមានរកឃើញដោយផ្គូផ្គងអត្ថបទ មិនមែនការធ្វើរោគវិនិច្ឆ័យទេ។ បញ្ជាក់នីមួយៗក្នុងបរិបទមុនផ្លាស់ប្តូរអ្វី។",
    ),
  ].join("\n");
}

const analyzer = (
  kh: string,
  ov: Pair,
  use: Pair,
  cats: Cat[],
  title: string,
  related: string[],
  sample2: string,
  slugRefs: string[] = REFS,
) =>
  tool({
    kh,
    ov,
    use,
    limit: LIMIT,
    input: true,
    options: [CRON_IN, SYS],
    samples: [{ input: SAMPLE, system: true }, { input: sample2 }],
    related,
    refs: slugRefs,
    run: (o, text) => {
      const r = scan(text, cats, o.bool("system", false));
      const extra: string[] = [];
      if (cats.length === 1 && cats[0] === "unsafe") {
        const other = scan(text, ["secret", "env"], o.bool("system", false)).hits.length;
        if (other)
          extra.push(
            "",
            bilingual(
              `Note: ${other} other line(s) look like written-in secrets or sensitive variables (DB_PASSWORD=, --token=, -pPASS). This tool checks command shapes only; run the Cron hardcoded secret detector on the same text.`,
              `ចំណាំ៖ មាន ${other} បន្ទាត់ផ្សេងទៀតដែលមើលទៅដូចអាថ៌កំបាំង ឬអថេរងាយរងគ្រោះដែលសរសេរក្នុងអត្ថបទ (DB_PASSWORD=, --token=, -pPASS)។ ឧបករណ៍នេះពិនិត្យតែរូបរាងពាក្យបញ្ជា សូមដំណើរការឧបករណ៍រកអាថ៌កំបាំងនៃ Cron លើអត្ថបទដូចគ្នា។`,
            ),
          );
      }
      return out(report(title, r.hits, r.jobs, r.scanned, extra), "cron-security.md", { issues: r.hits.length }, "text/markdown");
    },
  });

const security = analyzer(
  "ឧបករណ៍វិភាគសុវត្ថិភាពការងារ Cron",
  [
    "Runs every rule on a crontab or script: privilege, unsafe commands, hardcoded secrets, sensitive variables, relative paths and injection patterns, and lists each hit by severity with a fix to consider.",
    "ដំណើរការគ្រប់ច្បាប់លើ crontab ឬស្គ្រីប៖ សិទ្ធិ ពាក្យបញ្ជាមិនសុវត្ថិភាព អាថ៌កំបាំងដែលសរសេរក្នុងអត្ថបទ អថេរងាយរងគ្រោះ ផ្លូវទាក់ទង និងលំនាំ injection ហើយរាយលទ្ធផលនីមួយៗតាមភាពធ្ងន់ធ្ងរជាមួយដំណោះស្រាយដែលគួរពិចារណា។",
  ],
  [
    "Use it as a first review of a crontab before it goes to production or after an incident.",
    "ប្រើជាការពិនិត្យដំបូងនៃ crontab មុនដាក់ផលិតកម្ម ឬក្រោយឧប្បត្តិហេតុ។",
  ],
  ["privilege", "unsafe", "secret", "env", "relative", "injection"],
  "Cron job security review",
  ["cron-security-checklist-generator", "cron-hardcoded-secret-detector", "cron-least-privilege-configuration-generator"],
  CLEAN,
);
const privileged = analyzer(
  "ឧបករណ៍រកការប្រតិបត្តិដែលមានសិទ្ធិខ្ពស់នៃ Cron",
  [
    "Finds jobs that run with more privilege than needed: sudo, su, setuid bits, privileged containers and root entries in a system crontab.",
    "រកការងារដែលដំណើរការដោយសិទ្ធិច្រើនជាងត្រូវការ៖ sudo, su, ប៊ីត setuid, container មានសិទ្ធិខ្ពស់ និងធាតុ root ក្នុង crontab ប្រព័ន្ធ។",
  ],
  ["Use it to decide which jobs can move to a dedicated unprivileged user.", "ប្រើដើម្បីសម្រេចថាការងារណាអាចផ្លាស់ទៅអ្នកប្រើពិសេសដែលគ្មានសិទ្ធិខ្ពស់។"],
  ["privilege"],
  "Privileged execution",
  ["cron-least-privilege-configuration-generator", "cron-job-security-analyzer", "cron-unsafe-command-detector"],
  "# system crontab\n0 3 * * * www-data /usr/local/bin/clean-cache\n",
);
const unsafe = analyzer(
  "ឧបករណ៍រកពាក្យបញ្ជា Cron ដែលមិនសុវត្ថិភាព",
  [
    "Finds risky command shapes: piping a download into a shell, recursive deletes with variables, chmod 777, eval, disabled TLS checks, block-device writes and scripts run from /tmp.",
    "រករូបរាងពាក្យបញ្ជាប្រថុយប្រថាន៖ pipe ការទាញយកទៅ shell ការលុប recursive ជាមួយអថេរ chmod 777 eval ការបិទការពិនិត្យ TLS ការសរសេរ block device និងស្គ្រីបដំណើរការពី /tmp។",
  ],
  ["Use it before you schedule a command someone else wrote.", "ប្រើមុនកំណត់ពេលពាក្យបញ្ជាដែលអ្នកផ្សេងសរសេរ។"],
  ["unsafe"],
  "Unsafe commands",
  ["cron-job-security-analyzer", "cron-command-injection-risk-analyzer", "cron-unsafe-path-detector"],
  "0 1 * * * root /tmp/cleanup.sh\n30 1 * * * root wget --no-check-certificate https://example.org/a.tgz\n",
);
const secrets = analyzer(
  "ឧបករណ៍រកអាថ៌កំបាំងដែលសរសេរក្នុង Cron",
  [
    "Finds passwords, API keys, tokens, URLs with credentials, AWS key ids, private key blocks and -p passwords written in a crontab or script. The values are masked in the report and never repeated.",
    "រកពាក្យសម្ងាត់ API key token URL ដែលមានព័ត៌មានចូល AWS key id ប្លុក private key និងពាក្យសម្ងាត់ -p ដែលសរសេរក្នុង crontab ឬស្គ្រីប។ តម្លៃត្រូវបានបិទបាំងក្នុងរបាយការណ៍ ហើយមិនដែលធ្វើម្តងទៀតទេ។",
  ],
  ["Use it before committing a crontab to Git or sharing it in a ticket.", "ប្រើមុន commit crontab ទៅ Git ឬចែករំលែកក្នុងសំបុត្របញ្ហា។"],
  ["secret"],
  "Hardcoded secrets",
  ["cron-sensitive-environment-variable-detector", "cron-secure-environment-generator", "cron-job-security-analyzer"],
  "0 5 * * * app /usr/bin/curl -H 'Authorization: Bearer abcdefghijklmnop' https://api.example.com/run\n",
);
const sensEnv = analyzer(
  "ឧបករណ៍រកអថេរបរិស្ថានងាយរងគ្រោះក្នុង Cron",
  [
    "Finds sensitive variables set in a crontab or in a command (names with SECRET, TOKEN, PASSWORD, KEY) and explains where such values leak: crontab -l, the process list and /proc.",
    "រកអថេរងាយរងគ្រោះដែលបានកំណត់ក្នុង crontab ឬក្នុងពាក្យបញ្ជា (ឈ្មោះមាន SECRET, TOKEN, PASSWORD, KEY) ហើយពន្យល់កន្លែងដែលតម្លៃបែបនេះលេចធ្លាយ៖ crontab -l បញ្ជីដំណើរការ និង /proc។",
  ],
  ["Use it to move credentials to an env file with mode 0600.", "ប្រើដើម្បីផ្លាស់ប្តូរ credentials ទៅឯកសារ env សិទ្ធិ 0600។"],
  ["env"],
  "Sensitive environment variables",
  ["cron-hardcoded-secret-detector", "cron-secure-environment-generator", "cron-job-security-analyzer"],
  "API_TOKEN=abcd1234abcd1234\nMAILTO=ops@example.com\n0 1 * * * app DB_PASSWORD=pw123456 /opt/app/run\n",
);
const injection = analyzer(
  "ឧបករណ៍វិភាគហានិភ័យ Command Injection របស់ Cron",
  [
    "Finds injection-prone shapes: commands built from variables, unquoted variables in file arguments, bare * passed to tar or rsync, find | xargs without -0 and unquoted command substitution.",
    "រករូបរាងងាយ injection៖ ពាក្យបញ្ជាដែលបង្កើតពីអថេរ អថេរគ្មានសម្រង់ក្នុងអាគុយម៉ង់ឯកសារ * ដែលបញ្ជូនទៅ tar ឬ rsync find | xargs គ្មាន -0 និងការជំនួសពាក្យបញ្ជាគ្មានសម្រង់។",
  ],
  [
    "Use it on jobs that handle names or data from users, uploads or other systems.",
    "ប្រើលើការងារដែលដោះស្រាយឈ្មោះ ឬទិន្នន័យពីអ្នកប្រើ ការផ្ទុកឡើង ឬប្រព័ន្ធផ្សេង។",
  ],
  ["injection"],
  "Command injection risk",
  ["cron-unsafe-command-detector", "cron-job-security-analyzer", "cron-relative-path-detector"],
  "0 6 * * * app find /srv/uploads -name '*.tmp' | xargs rm\n",
);
const relative = analyzer(
  "ឧបករណ៍រកផ្លូវទាក់ទងក្នុង Cron",
  [
    "Finds commands and arguments that depend on the working directory or the shell: ./script, ../tool, ~/bin and similar. cron starts jobs in the home directory with a minimal PATH.",
    "រកពាក្យបញ្ជា និងអាគុយម៉ង់ដែលពឹងលើថតការងារ ឬ shell៖ ./script, ../tool, ~/bin និងស្រដៀងគ្នា។ cron ចាប់ផ្តើមការងារក្នុងថតផ្ទះដោយ PATH តិចតួច។",
  ],
  ["Use it when a job works in a terminal but fails under cron.", "ប្រើពេលការងារដំណើរការក្នុង terminal ប៉ុន្តែបរាជ័យក្នុង cron។"],
  ["relative"],
  "Relative paths",
  ["cron-unsafe-path-detector", "cron-path-error-analyzer", "cron-working-directory-error-analyzer"],
  "0 7 * * * app cd reports && ./make.sh\n30 7 * * * app ~/bin/tidy\n",
);

// ---------------------------------------------------------------------------------------- PATH analyzer
const unsafePath = tool({
  kh: "ឧបករណ៍រក PATH ដែលមិនសុវត្ថិភាពក្នុង Cron",
  ov: [
    "Checks PATH values in a crontab (or a bare PATH string) for the current directory, empty entries, relative entries and world-writable or user-writable directories.",
    "ពិនិត្យតម្លៃ PATH ក្នុង crontab (ឬខ្សែ PATH ទទេ) រកថតបច្ចុប្បន្ន ធាតុទទេ ធាតុទាក់ទង និងថតដែលអ្នកណាក៏សរសេរបាន ឬអ្នកប្រើសរសេរបាន។",
  ],
  use: ["Use it before a privileged job inherits a PATH someone else can write to.", "ប្រើមុនការងារមានសិទ្ធិទទួល PATH ដែលអ្នកផ្សេងសរសេរបាន។"],
  limit: LIMIT,
  input: true,
  options: [
    inputD([
      "A crontab with PATH= lines, or just a PATH value such as /usr/bin:/bin:.",
      "crontab ដែលមានបន្ទាត់ PATH= ឬគ្រាន់តែតម្លៃ PATH ដូច /usr/bin:/bin:.។",
    ]),
  ],
  samples: [{ input: "PATH=/usr/local/bin:/usr/bin:/bin:.\n0 1 * * * root backup" }, { input: "/usr/bin::/tmp/tools:/home/deploy/bin" }],
  related: ["cron-relative-path-detector", "cron-secure-environment-generator", "cron-path-error-analyzer"],
  refs: REFS,
  run: (_o, text) => {
    const found: { line: number; value: string }[] = [];
    text.split(/\r\n|\r|\n/).forEach((l, i) => {
      const m = /^\s*PATH\s*=\s*(.*)$/.exec(l);
      if (m) found.push({ line: i + 1, value: m[1].trim().replace(/^["']|["']$/g, "") });
      else if (!l.includes("=") && /^[^\s]*:[^\s]*$|^\/[^\s]*$/.test(l.trim()) && i < 3 && found.length === 0)
        found.push({ line: i + 1, value: l.trim() });
    });
    const rows: (string | number)[][] = [];
    for (const f of found) for (const p of pathProblems(f.value)) rows.push([f.line, `\`${p.entry}\``, pick(p.why)]);
    return out(
      [
        `# ${bilingual("PATH review", "ការត្រួតពិនិត្យ PATH")}`,
        "",
        found.length
          ? `${bilingual("PATH settings found", "ការកំណត់ PATH ដែលរកឃើញ")}: ${found.length}`
          : bilingual(
              "No PATH= line found: cron then uses its default (/usr/bin:/bin on Debian), which has no /usr/local/bin and no /sbin.",
              "រកមិនឃើញបន្ទាត់ PATH= ទេ៖ cron ប្រើលំនាំដើម (/usr/bin:/bin លើ Debian) ដែលគ្មាន /usr/local/bin និង /sbin។",
            ),
        "",
        rows.length
          ? table(["line", "entry", "why it matters"], rows)
          : found.length
            ? bilingual("No risky PATH entry matched.", "គ្មានធាតុ PATH ប្រថុយប្រថានត្រូវគ្នា។")
            : "",
        "",
        bilingual(
          "Possible issues only: judge them against who can write to each directory on your host.",
          "បញ្ហាដែលអាចមានតែប៉ុណ្ណោះ៖ វិនិច្ឆ័យតាមអ្នកដែលអាចសរសេរក្នុងថតនីមួយៗលើម៉ាស៊ីនរបស់អ្នក។",
        ),
      ].join("\n"),
      "cron-path.md",
      { issues: rows.length },
      "text/markdown",
    );
  },
});

// ---------------------------------------------------------------------------------------- file permissions and ownership
const LS_IN = inputD([
  "Paste ls -l or ls -ld output of the files, for example: ls -ld /etc/crontab /etc/cron.d/* /var/spool/cron/crontabs/* /usr/local/bin/backup.sh",
  "បិទភ្ជាប់លទ្ធផល ls -l ឬ ls -ld នៃឯកសារ ឧទាហរណ៍៖ ls -ld /etc/crontab /etc/cron.d/* /var/spool/cron/crontabs/* /usr/local/bin/backup.sh",
]);
const LS_SAMPLE = [
  "-rw-r--r-- 1 root root 722 Jan 10 09:00 /etc/crontab",
  "-rw-rw-r-- 1 root deploy 210 Jan 11 10:00 /etc/cron.d/app",
  "-rwxrwxrwx 1 deploy deploy 880 Jan 12 11:00 /usr/local/bin/backup.sh",
  "-rw-r--r-- 1 app app 64 Jan 12 11:05 /etc/app/secrets.env",
  "-rw------- 1 alice crontab 190 Jan 12 11:06 /var/spool/cron/crontabs/alice",
].join("\n");
const LS_NOTE =
  "Judged only from the modes and owners you pasted, with the rules in crontab(5) and common practice. It does not look at ACLs, capabilities, mount options or the directories above each file. Up to 100,000 lines.";
const LS_NOTE_KH =
  "វិនិច្ឆ័យពី mode និងម្ចាស់ដែលអ្នកបិទភ្ជាប់ប៉ុណ្ណោះ តាមច្បាប់ក្នុង crontab(5) និងការអនុវត្តទូទៅ។ វាមិនមើល ACL, capabilities, ជម្រើស mount ឬថតខាងលើឯកសារនីមួយៗទេ។ រហូតដល់ 100,000 បន្ទាត់។";

const SECRET_NAME = /(secret|password|passwd|credential|token|\.pem|\.key|id_rsa|\.env|\.pgpass|\.netrc|my\.cnf)/i;
const isScript = (p: string) => /\.(sh|py|pl|rb|php|js)$/.test(p) || /\/(s?bin|libexec)\//.test(p);

const permTool = tool({
  kh: "ឧបករណ៍វិភាគសិទ្ធិឯកសាររបស់ Cron",
  ov: [
    "Reviews ls -l output of crontab files, scripts and secret files: world-writable or group-writable scripts, crontab files with modes cron rejects, secret files readable by others and setuid bits.",
    "ពិនិត្យលទ្ធផល ls -l នៃឯកសារ crontab ស្គ្រីប និងឯកសារអាថ៌កំបាំង៖ ស្គ្រីបដែលអ្នកណាក៏សរសេរបាន ឬក្រុមសរសេរបាន ឯកសារ crontab ដែល cron បដិសេធ ឯកសារអាថ៌កំបាំងដែលអ្នកដទៃអានបាន និងប៊ីត setuid។",
  ],
  use: [
    "Use it after cron logs 'WRONG FILE MODE' or before you trust a script run as root.",
    "ប្រើក្រោយ cron កត់ត្រា 'WRONG FILE MODE' ឬមុនទុកចិត្តស្គ្រីបដែលដំណើរការជា root។",
  ],
  limit: [LS_NOTE, LS_NOTE_KH],
  input: true,
  options: [LS_IN],
  samples: [
    { input: LS_SAMPLE },
    { input: "-rwsr-xr-x 1 root root 9000 Jan 1 00:00 /usr/local/bin/helper\n-rw-r--r-- 1 root root 120 Jan 1 00:00 /etc/cron.d/clean" },
  ],
  related: ["cron-file-ownership-analyzer", "cron-bad-file-mode-analyzer", "cron-least-privilege-configuration-generator"],
  refs: REFS,
  run: (_o, text) => {
    const rows = parseLs(text);
    if (rows.length === 0) invalid("no ls -l line recognised: paste the output of ls -l");
    const res: (string | number)[][] = [];
    for (const r of rows) {
      const o3 = r.octal.slice(-3);
      const wOther = Number(o3[2]) & 2;
      const wGroup = Number(o3[1]) & 2;
      const rOther = Number(o3[2]) & 4;
      const add = (sev: string, what: string, whatKh: string) => res.push([sev, r.line, r.path, r.octal, isKh() ? whatKh : what]);
      if (wOther && r.type !== "l") add("high", "Writable by every user.", "អ្នកប្រើណាក៏សរសេរបាន។");
      if (r.octal.length > 3 && /^[4-7]/.test(r.octal) && r.type === "-")
        add("high", "setuid/setgid bit set.", "ប៊ីត setuid/setgid ត្រូវបានកំណត់។");
      if (wGroup && (isScript(r.path) || /cron/.test(r.path)))
        add(
          "medium",
          "Writable by its group: everyone in the group can change what cron runs.",
          "ក្រុមសរសេរបាន៖ អ្នកគ្រប់គ្នាក្នុងក្រុមអាចផ្លាស់ប្តូរអ្វីដែល cron ដំណើរការ។",
        );
      if (SECRET_NAME.test(r.path) && rOther)
        add("high", "A secret-looking file is readable by every user.", "ឯកសារដែលមើលទៅជាអាថ៌កំបាំង អ្នកប្រើណាក៏អានបាន។");
      if (/^\/etc\/cron\.(d|daily|hourly|weekly|monthly)\//.test(r.path) && (wGroup || wOther))
        add(
          "high",
          "cron ignores or rejects files in /etc/cron.* that others can write (WRONG FILE MODE / insecure mode).",
          "cron មិនអើពើ ឬបដិសេធឯកសារក្នុង /etc/cron.* ដែលអ្នកដទៃសរសេរបាន (WRONG FILE MODE)។",
        );
      if (/^\/var\/spool\/cron\//.test(r.path) && o3 !== "600")
        add("medium", "User crontabs in the spool are normally mode 0600.", "crontab អ្នកប្រើក្នុង spool ជាធម្មតា mode 0600។");
      if (/^\/etc\/crontab$/.test(r.path) && (wGroup || wOther))
        add("high", "/etc/crontab must not be writable by group or others.", "/etc/crontab មិនត្រូវសរសេរបានដោយក្រុម ឬអ្នកដទៃទេ។");
    }
    return out(
      [
        `# ${bilingual("File permissions", "សិទ្ធិឯកសារ")}`,
        "",
        `${bilingual("Entries read", "ធាតុដែលបានអាន")}: ${rows.length}`,
        "",
        res.length
          ? table(["severity", "entry", "file", "mode", "what was matched"], res)
          : bilingual("No risky mode matched in the pasted entries.", "គ្មាន mode ប្រថុយប្រថានត្រូវគ្នាក្នុងធាតុដែលបិទភ្ជាប់ទេ។"),
        "",
        bilingual(
          "Possible issues from the pasted modes only: ACLs and the parent directories are not visible here.",
          "បញ្ហាដែលអាចមានពី mode ដែលបិទភ្ជាប់ប៉ុណ្ណោះ៖ ACL និងថតមេមើលមិនឃើញនៅទីនេះ។",
        ),
      ].join("\n"),
      "cron-permissions.md",
      { issues: res.length },
      "text/markdown",
    );
  },
});

const ownerTool = tool({
  kh: "ឧបករណ៍វិភាគម្ចាស់ឯកសាររបស់ Cron",
  ov: [
    "Checks who owns crontab files and the scripts they run: system cron files not owned by root, user crontabs owned by another user, and scripts owned or writable by a less-trusted user than the job's user.",
    "ពិនិត្យថាអ្នកណាជាម្ចាស់ឯកសារ crontab និងស្គ្រីបដែលវាដំណើរការ៖ ឯកសារ cron ប្រព័ន្ធដែលមិនមែន root ជាម្ចាស់ crontab អ្នកប្រើដែលអ្នកផ្សេងជាម្ចាស់ និងស្គ្រីបដែលម្ចាស់ ឬសរសេរបានដោយអ្នកប្រើដែលទុកចិត្តតិចជាងអ្នកប្រើនៃការងារ។",
  ],
  use: [
    "Use it to catch a root job that runs a script a normal user can edit.",
    "ប្រើដើម្បីចាប់ការងារ root ដែលដំណើរការស្គ្រីបដែលអ្នកប្រើធម្មតាអាចកែ។",
  ],
  limit: [LS_NOTE, LS_NOTE_KH],
  input: true,
  options: [
    LS_IN,
    txt("jobUser", "root", [
      "User the job runs as (to compare with the script owner).",
      "អ្នកប្រើដែលការងារដំណើរការជា (ដើម្បីប្រៀបធៀបជាមួយម្ចាស់ស្គ្រីប)។",
    ]),
  ],
  samples: [
    { input: LS_SAMPLE, jobUser: "root" },
    {
      input: "-rwxr-xr-x 1 www-data www-data 100 Jan 1 00:00 /usr/local/bin/clean.sh\n-rw-r--r-- 1 bob root 50 Jan 1 00:00 /etc/cron.d/bob",
      jobUser: "root",
    },
  ],
  related: ["cron-file-permission-analyzer", "cron-least-privilege-configuration-generator", "cron-bad-file-mode-analyzer"],
  refs: REFS,
  run: (o, text) => {
    const rows = parseLs(text);
    if (rows.length === 0) invalid("no ls -l line recognised: paste the output of ls -l");
    const user = (o.str("jobUser", "root") ?? "root").trim();
    if (!/^[A-Za-z_][A-Za-z0-9_.-]{0,31}$/.test(user)) invalid("jobUser is not a valid user name");
    const res: (string | number)[][] = [];
    for (const r of rows) {
      const add = (sev: string, en: string, kh: string) => res.push([sev, r.line, r.path, `${r.owner}:${r.group}`, isKh() ? kh : en]);
      if (/^\/etc\/(crontab|cron\.(d|daily|hourly|weekly|monthly))(\/|$)/.test(r.path) && r.owner !== "root")
        add(
          "high",
          "System cron files must be owned by root: cron rejects others or lets that user schedule as any user.",
          "ឯកសារ cron ប្រព័ន្ធត្រូវតែ root ជាម្ចាស់៖ cron បដិសេធអ្នកដទៃ ឬអនុញ្ញាតអ្នកប្រើនោះកំណត់ពេលជាអ្នកប្រើណាក៏បាន។",
        );
      const m = /^\/var\/spool\/cron\/(?:crontabs\/)?([^/]+)$/.exec(r.path);
      if (m && m[1] !== r.owner && r.owner !== "root")
        add("medium", `The crontab of ${m[1]} is owned by ${r.owner}.`, `crontab របស់ ${m[1]} មាន ${r.owner} ជាម្ចាស់។`);
      if (isScript(r.path) && !/^\/etc\/cron/.test(r.path)) {
        if (user === "root" && r.owner !== "root")
          add(
            "high",
            `A root job runs a script owned by ${r.owner}: that user can change what root runs.`,
            `ការងារ root ដំណើរការស្គ្រីបដែល ${r.owner} ជាម្ចាស់៖ អ្នកប្រើនោះអាចផ្លាស់ប្តូរអ្វីដែល root ដំណើរការ។`,
          );
        else if (r.owner !== user && r.owner !== "root")
          add(
            "medium",
            `The script is owned by ${r.owner}, the job runs as ${user}.`,
            `ស្គ្រីបមាន ${r.owner} ជាម្ចាស់ ការងារដំណើរការជា ${user}។`,
          );
      }
    }
    return out(
      [
        `# ${bilingual("File ownership", "ម្ចាស់ឯកសារ")}`,
        "",
        `${bilingual("Entries read", "ធាតុដែលបានអាន")}: ${rows.length}; ${bilingual("job user", "អ្នកប្រើការងារ")}: ${user}`,
        "",
        res.length
          ? table(["severity", "entry", "file", "owner:group", "what was matched"], res)
          : bilingual("No ownership problem matched in the pasted entries.", "គ្មានបញ្ហាម្ចាស់ត្រូវគ្នាក្នុងធាតុដែលបិទភ្ជាប់ទេ។"),
        "",
        bilingual("Possible issues only: confirm with ls -l on the host.", "បញ្ហាដែលអាចមានតែប៉ុណ្ណោះ៖ បញ្ជាក់ដោយ ls -l លើម៉ាស៊ីន។"),
      ].join("\n"),
      "cron-ownership.md",
      { issues: res.length },
      "text/markdown",
    );
  },
});

void selD;
void maskLine;
void h2;

export const reliabilityTools: Record<string, CronTool> = {
  "cron-job-security-analyzer": security,
  "cron-privileged-execution-detector": privileged,
  "cron-unsafe-command-detector": unsafe,
  "cron-hardcoded-secret-detector": secrets,
  "cron-sensitive-environment-variable-detector": sensEnv,
  "cron-file-permission-analyzer": permTool,
  "cron-file-ownership-analyzer": ownerTool,
  "cron-unsafe-path-detector": unsafePath,
  "cron-relative-path-detector": relative,
  "cron-command-injection-risk-analyzer": injection,
  ...reliabilityGen,
};
