import { langOf, say } from "../core/cron-common";
/* Cron Tools, Crontab Management Tools, part 2: extractors, configuration generators, backup/restore/install/migrate scripts, permission checker. */
import {
  cronEscape,
  destructiveWarning,
  ident,
  line,
  lim,
  maskSecrets,
  mk,
  out,
  schedLine,
  se,
  ta,
  tx,
  bo,
  nu,
  O,
  shq,
  textOf,
  SECRET_NAME,
  type CronTool,
  type Opts,
} from "../core/b-kit";
import { jobKey, jobText, lintCrontab, parseCrontab, type Entry } from "../core/b-crontab";
import { vixieSchedule } from "../core/b-sched";
import { L, OTHER, REF, SAMPLE_CRONTAB, file, jobsOf, sysOpt } from "../core/b-ct-shared";
import { fail } from "../core/errors";

void OTHER;

const SHEBANG = "#!/usr/bin/env bash\nset -euo pipefail\numask 077";

const dedupe = mk({
  kh: "កម្មវិធីលុបការងារស្ទួននៃ Crontab",
  subj: ["a crontab without duplicate jobs and a list of what was dropped", "crontab ដែលគ្មានការងារស្ទួន និងបញ្ជីអ្វីដែលបានដក"],
  input: true,
  lim: L,
  opts: [
    sysOpt,
    bo(
      "ignoreSchedule",
      false,
      "Treat jobs with the same command as duplicates even when the schedule differs (keeps the first).",
      "ចាត់ទុកការងារដែលមានពាក្យបញ្ជាដូចគ្នាជាការស្ទួន ទោះកាលវិភាគខុសគ្នា (រក្សាមួយទីមួយ)។",
    ),
  ],
  s: [
    { input: "0 2 * * * /bin/a\n0 2 * * * /bin/a\n5 2 * * * /bin/a\n# note\n" },
    { input: "0 2 * * * /bin/a\n5 2 * * * /bin/a\n", ignoreSchedule: true },
  ],
  rel: ["crontab-merger", "crontab-comparison", "crontab-linter"],
  refs: REF,
  run: (o, text) => {
    const f = file(o, text);
    const ign = o.bool("ignoreSchedule", false);
    const seen = new Set<string>();
    const dropped: string[] = [];
    const kept: string[] = [];
    for (const e of f.entries) {
      if (e.kind === "job") {
        const k = ign ? `${e.user ?? ""}|${(e.command ?? "").trim()}` : jobKey(e);
        if (seen.has(k)) {
          dropped.push(`line ${e.line}: ${e.raw}`);
          continue;
        }
        seen.add(k);
      }
      kept.push(e.raw);
    }
    return out(
      `${kept.join("\n").replace(/\n+$/, "")}\n${dropped.length ? `\n# Removed ${dropped.length} duplicate job(s):\n${dropped.map((d) => `# ${d}`).join("\n")}\n` : ""}`,
      "crontab.txt",
      { removed: dropped.length },
    );
  },
});

const extractor = (kh: string, subj: [string, string], pick: (e: Entry) => string, samples: [string, string]) =>
  mk({
    kh,
    subj,
    input: true,
    lim: L,
    opts: [
      sysOpt,
      bo("unique", true, "Remove repeated values.", "លុបតម្លៃដែលស្ទួន។"),
      bo("includeDisabled", false, "Also read commented-out (disabled) jobs.", "អានការងារដែលបានដាក់មតិយោបល់ (បិទ) ផងដែរ។"),
    ],
    s: [{ input: SAMPLE_CRONTAB }, { input: samples[0] + "\n" + samples[1], includeDisabled: true, unique: false }],
    rel: ["crontab-parser", "crontab-job-extractor", "crontab-analyzer"],
    refs: REF,
    run: (o, text) => {
      const f = file(o, text);
      const inc = o.bool("includeDisabled", false);
      let vals = f.entries.filter((e) => e.kind === "job" || (inc && e.kind === "disabled")).map(pick);
      if (o.bool("unique", true)) vals = [...new Set(vals)];
      return out(vals.length ? vals.join("\n") : "(no jobs found)", "extract.txt", { count: vals.length });
    },
  });

const jobExtract = extractor(
  "កម្មវិធីស្រង់ការងារពី Crontab",
  ["every job line of a crontab (variables and comments removed)", "បន្ទាត់ការងារទាំងអស់នៃ crontab (ដកអថេរ និងមតិយោបល់)"],
  (e) => jobText(e),
  ["0 1 * * * /bin/a", "#30 4 * * 0 /bin/b"],
);
const cmdExtract = extractor(
  "កម្មវិធីស្រង់ពាក្យបញ្ជាពី Crontab",
  ["the command of every job in a crontab", "ពាក្យបញ្ជានៃការងារនីមួយៗក្នុង crontab"],
  (e) => e.command ?? "",
  ["0 1 * * * /bin/a", "#30 4 * * 0 /bin/b"],
);
const schedExtract = extractor(
  "កម្មវិធីស្រង់កាលវិភាគពី Crontab",
  ["the schedule (five fields or @macro) of every job", "កាលវិភាគ (វាលប្រាំ ឬ @macro) នៃការងារនីមួយៗ"],
  (e) => e.schedule ?? "",
  ["0 1 * * * /bin/a", "#30 4 * * 0 /bin/b"],
);

const envExtract = mk({
  kh: "កម្មវិធីស្រង់អថេរបរិស្ថានពី Crontab",
  subj: ["the environment variables set in a crontab", "អថេរបរិស្ថានដែលបានកំណត់ក្នុង crontab"],
  input: true,
  sensitive: true,
  lim: lim(
    "Values of variables whose name looks secret (PASSWORD, TOKEN, KEY, SECRET...) or that look like credentials in a URL are masked as *** unless you tick reveal. Only variable assignments at the top level of the file are read.",
    "តម្លៃនៃអថេរដែលឈ្មោះមើលទៅសម្ងាត់ (PASSWORD TOKEN KEY SECRET...) ត្រូវបានបិទបាំងជា *** លុះត្រាតែអ្នកធីក reveal។ អានតែការកំណត់អថេរកម្រិតកំពូលនៃឯកសារប៉ុណ្ណោះ។",
  ),
  opts: [
    sysOpt,
    bo("reveal", false, "Show masked values.", "បង្ហាញតម្លៃដែលបានបិទបាំង។"),
    se(
      "format",
      ["lines", "export", "json"],
      "lines",
      "Output format: NAME=value lines, shell export lines or JSON.",
      "ទម្រង់លទ្ធផល៖ បន្ទាត់ NAME=value បន្ទាត់ export ឬ JSON។",
    ),
  ],
  s: [
    { input: SAMPLE_CRONTAB },
    { input: "API_TOKEN=abc123\nDB_URL=postgres://u:pw@db/x\nSHELL=/bin/bash\n0 1 * * * /bin/a\n", format: "export" },
  ],
  rel: ["crontab-environment-variable-generator", "crontab-parser", "crontab-path-configuration-generator"],
  refs: REF,
  run: (o, text) => {
    const f = file(o, text);
    const rev = o.bool("reveal", false);
    const items = f.entries
      .filter((e) => e.kind === "var")
      .map((e) => {
        const secret = SECRET_NAME.test(e.name ?? "") || maskSecrets(e.value ?? "") !== (e.value ?? "");
        return { name: e.name ?? "", value: secret && !rev ? "***" : (e.value ?? "") };
      });
    const fmt = o.choice("format", ["lines", "export", "json"], "lines");
    if (fmt === "json")
      return out(
        JSON.stringify(Object.fromEntries(items.map((i) => [i.name, i.value])), null, 2),
        "env.json",
        { count: items.length },
        "application/json",
      );
    const body = items.map((i) => (fmt === "export" ? `export ${i.name}=${shq(i.value)}` : `${i.name}=${i.value}`)).join("\n");
    return out(body || "(no variables found)", "env.txt", { count: items.length });
  },
});

const VAR_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const envGen = mk({
  kh: "កម្មវិធីបង្កើតអថេរបរិស្ថានសម្រាប់ Crontab",
  subj: ["a block of crontab variable assignments", "ប្លុកនៃការកំណត់អថេរ crontab"],
  sensitive: true,
  lim: lim(
    "cron does not expand $VARIABLE inside assignments and does not read your login files, so every variable a job needs must be set here or inside the script. Values of secret-looking names are written as *** unless you tick reveal; do not keep real secrets in a crontab, read them from a file with mode 600.",
    "cron មិនពង្រីក $VARIABLE ក្នុងការកំណត់ និងមិនអានឯកសារចូលរបស់អ្នកទេ ដូច្នេះអថេរដែលការងារត្រូវការត្រូវកំណត់នៅទីនេះ ឬក្នុងស្គ្រីប។ តម្លៃដែលឈ្មោះមើលទៅសម្ងាត់ត្រូវបានសរសេរជា *** លុះត្រាតែអ្នកធីក reveal កុំទុកអាថ៌កំបាំងពិតក្នុង crontab។",
  ),
  opts: [
    ta(
      "variables",
      "One NAME=value per line.",
      "មួយ NAME=value ក្នុងមួយបន្ទាត់។",
      "SHELL=/bin/bash\nPATH=/usr/local/bin:/usr/bin:/bin\nMAILTO=ops@example.com\nTZ=UTC",
    ),
    bo("reveal", false, "Write the real values of secret-looking variables.", "សរសេរតម្លៃពិតនៃអថេរដែលមើលទៅសម្ងាត់។"),
    bo("quote", true, "Quote values that contain spaces.", "ដាក់សញ្ញាបើកបិទលើតម្លៃដែលមានចន្លោះ។"),
  ],
  s: [{}, { variables: "LANG=en_US.UTF-8\nAPI_TOKEN=s3cret\nGREETING=hello world", reveal: false }],
  rel: ["crontab-environment-variable-extractor", "crontab-path-configuration-generator", "crontab-shell-configuration-generator"],
  refs: REF,
  run: (o) => {
    const raw = (
      o.str("variables", "SHELL=/bin/bash\nPATH=/usr/local/bin:/usr/bin:/bin\nMAILTO=ops@example.com\nTZ=UTC", false, null, 100_000) ?? ""
    )
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .filter((l) => l.trim() !== "");
    if (raw.length === 0) fail("emptyInput", { name: "variables" });
    if (raw.length > 500) fail("tooManyLines", { max: 500 });
    const rev = o.bool("reveal", false);
    const q = o.bool("quote", true);
    const notes: string[] = [];
    const res = raw.map((l) => {
      const i = l.indexOf("=");
      if (i < 1) fail("bBadAssignment", { line: l.slice(0, 40) });
      const name = l.slice(0, i).trim();
      if (!VAR_NAME.test(name)) fail("bBadAssignment", { line: l.slice(0, 40) });
      let val = l
        .slice(i + 1)
        .trim()
        .replace(/^(["'])(.*)\1$/, "$2");
      if (SECRET_NAME.test(name) || maskSecrets(val) !== val) {
        notes.push(`# ${name} looks like a secret: keep it in a file with mode 600 and read it in the script instead of storing it here.`);
        if (!rev) val = "***";
      }
      if (/\$[A-Za-z_{]/.test(val)) notes.push(`# ${name}: cron does not expand $VARIABLES in assignments.`);
      return `${name}=${q && /\s/.test(val) ? `"${val.replace(/"/g, "")}"` : val}`;
    });
    return out(`${[...res, ...[...new Set(notes)]].join("\n")}\n`, "crontab-env.txt", { variables: res.length });
  },
});

interface Cfg {
  kind: "user" | "system" | "root";
}
function configText(o: Opts, c: Cfg): string {
  const sc = vixieSchedule(schedLine(o));
  const cmd = cronEscape(line(o, "command", "/usr/local/bin/backup.sh", true));
  const user = c.kind === "root" ? "root" : line(o, "user", "deploy", true);
  if (!/^[a-z_][a-z0-9_-]*\$?$/i.test(user)) fail("bBadName", { name: "user" });
  const mailto = line(o, "mailto", "");
  const extra = (o.str("extra", "", false, null, 100_000) ?? "").replace(/\r\n?/g, "\n").trim();
  const withUser = c.kind === "system";
  const head =
    c.kind === "system"
      ? [
          "# /etc/crontab or /etc/cron.d/<name>: system-wide crontab.",
          "# Fields: minute hour day-of-month month day-of-week USER command",
          "# Files in /etc/cron.d must be owned by root, mode 0644, and the name may contain only letters, digits, - and _ on Debian.",
        ]
      : c.kind === "root"
        ? [
            "# root's crontab. Edit with: sudo crontab -e   (or: sudo crontab -u root -e)",
            "# Jobs here run as root; give each job the least work it needs and prefer a service account when possible.",
          ]
        : [
            `# Crontab of user ${user}. Edit with: crontab -e   (as root: crontab -u ${user} -e)`,
            "# Fields: minute hour day-of-month month day-of-week command",
          ];
  const vars = [
    `SHELL=${line(o, "shell", "/bin/bash")}`,
    `PATH=${line(o, "path", "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin")}`,
    ...(mailto ? [`MAILTO=${mailto}`] : []),
  ];
  const job = [sc.text, ...(withUser ? [user] : []), cmd].join(" ");
  const lines = [...head, "", ...vars, "", job, ...(extra ? ["", extra] : [])];
  const check = parseCrontab(`${lines.join("\n")}\n`, withUser);
  const errs = lintCrontab(check, withUser).filter((x) => x.severity === "error");
  if (errs.length > 0) fail("bBadSchedule", { detail: errs[0].message });
  return `${lines.join("\n")}\n`;
}
const cfgOpts = [
  O.schedule,
  O.command,
  tx(
    "user",
    "deploy",
    "User the job runs as (system crontab) or owns the crontab (user crontab). Ignored for root.",
    "អ្នកប្រើដែលការងារដំណើរការជា ឬជាម្ចាស់ crontab។ មិនប្រើសម្រាប់ root។",
  ),
  tx("mailto", "", "MAILTO address, empty for none.", "អាសយដ្ឋាន MAILTO ទទេបើគ្មាន។"),
  tx("shell", "/bin/bash", "SHELL variable.", "អថេរ SHELL។"),
  tx("path", "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", "PATH variable.", "អថេរ PATH។"),
  ta("extra", "Extra lines appended as they are (more jobs, comments).", "បន្ទាត់បន្ថែមដែលបន្ថែមដូចដើម (ការងារ មតិយោបល់បន្ថែម)។"),
];
const cfg = (kh: string, kind: Cfg["kind"], subj: [string, string], rel: string[]) =>
  mk({
    kh,
    subj,
    lim: L,
    opts: kind === "root" ? cfgOpts.filter((x) => x.name !== "user") : cfgOpts,
    s: [
      kind === "root" ? {} : { user: "deploy" },
      {
        schedule: "@daily",
        command: "/usr/bin/apt-get -qq update",
        ...(kind === "root" ? {} : { user: "root" }),
        mailto: "root",
        extra: "# weekly\n0 4 * * 0 root /usr/local/bin/weekly.sh",
      },
    ],
    rel,
    refs: REF,
    run: (o) => out(configText(o, { kind }), kind === "system" ? "crontab-system.txt" : "crontab.txt"),
  });
const userCfg = cfg(
  "កម្មវិធីបង្កើតការកំណត់ Crontab អ្នកប្រើ",
  "user",
  ["a ready crontab for one user", "crontab រួចរាល់សម្រាប់អ្នកប្រើម្នាក់"],
  ["crontab-system-configuration-generator", "crontab-root-configuration-generator", "crontab-install-command-generator"],
);
const sysCfg = cfg(
  "កម្មវិធីបង្កើតការកំណត់ Crontab ប្រព័ន្ធ",
  "system",
  ["a system crontab file with the user column (for /etc/cron.d)", "ឯកសារ crontab ប្រព័ន្ធដែលមានជួរអ្នកប្រើ (សម្រាប់ /etc/cron.d)"],
  ["crontab-user-configuration-generator", "crontab-root-configuration-generator", "crontab-file-configuration-analyzer"],
);
const rootCfg = cfg(
  "កម្មវិធីបង្កើតការកំណត់ Crontab Root",
  "root",
  ["a root crontab", "crontab របស់ root"],
  ["crontab-user-configuration-generator", "crontab-system-configuration-generator", "cron-ownership-command-generator"],
);

const mailtoGen = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ MAILTO នៃ Crontab",
  subj: ["MAILTO (and optional MAILFROM) lines with notes", "បន្ទាត់ MAILTO (និង MAILFROM ស្រេចចិត្ត) ជាមួយកំណត់ចំណាំ"],
  lim: lim(
    "MAILTO is read by Vixie cron, Debian cron and cronie. MAILFROM is supported by cronie only. Mail is sent only if the host has a working MTA (postfix, exim, msmtp...) and cron produced output.",
    "MAILTO ត្រូវបានអានដោយ Vixie cron, Debian cron និង cronie។ MAILFROM គាំទ្រដោយ cronie ប៉ុណ្ណោះ។ អ៊ីមែលត្រូវបានផ្ញើលុះត្រាតែម៉ាស៊ីនមាន MTA ដំណើរការ និង cron បង្កើតលទ្ធផល។",
  ),
  opts: [
    se(
      "mode",
      ["address", "multiple", "off"],
      "address",
      "One address, several addresses (comma separated) or off (MAILTO= empty).",
      "អាសយដ្ឋានមួយ ច្រើន (ខណ្ឌដោយក្បៀស) ឬបិទ (MAILTO= ទទេ)។",
    ),
    tx("mailto", "ops@example.com", "Address or addresses.", "អាសយដ្ឋាន។"),
    tx("mailfrom", "", "Sender (cronie only), empty for none.", "អ្នកផ្ញើ (cronie តែប៉ុណ្ណោះ) ទទេបើគ្មាន។"),
  ],
  s: [{}, { mode: "off" }],
  rel: ["crontab-environment-variable-generator", "crontab-shell-configuration-generator", "crontab-linter"],
  refs: REF,
  run: (o) => {
    const mode = o.choice("mode", ["address", "multiple", "off"], "address");
    const to = line(o, "mailto", "ops@example.com");
    const from = line(o, "mailfrom", "");
    const addr = /^[^\s@,]+@[^\s@,]+$/;
    const list = to.split(",").map((s) => s.trim());
    if (mode !== "off" && (list.length === 0 || !list.every((a) => addr.test(a)))) fail("bBadAddress", { value: to.slice(0, 60) });
    const body =
      mode === "off"
        ? ["# Turn mail off: cron discards the output (redirect output to a log file instead)", 'MAILTO=""']
        : [`MAILTO=${mode === "multiple" ? list.join(",") : list[0]}`, ...(from ? [`MAILFROM=${from}`] : [])];
    const tips = [
      "",
      "# Put these lines above the jobs. cron mails any output (stdout or stderr) of a job to MAILTO.",
      "# Quiet jobs send no mail. To send mail only on failure, wrap the job so it prints only on error.",
    ];
    return out(`${[...body, ...tips].join("\n")}\n`, "mailto.txt");
  },
});

const pathGen = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ PATH នៃ Crontab",
  subj: ["a PATH line for a crontab", "បន្ទាត់ PATH សម្រាប់ crontab"],
  lim: L,
  opts: [
    ta("dirs", "One directory per line (absolute paths).", "ថត មួយក្នុងមួយបន្ទាត់ (ផ្លូវពេញ)។", "/usr/local/bin\n/usr/bin\n/bin"),
    bo("sbin", false, "Also add /usr/local/sbin, /usr/sbin and /sbin.", "បន្ថែម /usr/local/sbin /usr/sbin និង /sbin ផងដែរ។"),
  ],
  s: [{}, { dirs: "/opt/app/bin\n/usr/local/bin\n/usr/bin\n/bin", sbin: true }],
  rel: ["crontab-environment-variable-generator", "crontab-shell-configuration-generator", "cron-job-environment-test-command-generator"],
  refs: REF,
  run: (o) => {
    const dirs = (o.str("dirs", "/usr/local/bin\n/usr/bin\n/bin", false, null, 20_000) ?? "")
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((d) => d.trim())
      .filter(Boolean);
    if (dirs.length > 100) fail("tooManyLines", { max: 100 });
    for (const d of dirs) if (!d.startsWith("/") || /[:\0\s]/.test(d) || d === "/") fail("bBadDir", { value: d.slice(0, 60) });
    const all = [...dirs, ...(o.bool("sbin", false) ? ["/usr/local/sbin", "/usr/sbin", "/sbin"] : [])];
    const u = [...new Set(all)];
    return out(`# cron's default PATH is only /usr/bin:/bin. Set PATH above the jobs.\nPATH=${u.join(":")}\n`, "path.txt", {
      directories: u.length,
    });
  },
});

const SHELLS: Record<string, string> = {
  bash: "/bin/bash",
  sh: "/bin/sh",
  dash: "/bin/dash",
  zsh: "/bin/zsh",
  ksh: "/bin/ksh",
  custom: "",
};
const shellGen = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ SHELL នៃ Crontab",
  subj: ["a SHELL line for a crontab with notes on shell differences", "បន្ទាត់ SHELL សម្រាប់ crontab ជាមួយកំណត់ចំណាំអំពីភាពខុសគ្នានៃសែល"],
  lim: L,
  opts: [
    se("shell", Object.keys(SHELLS), "bash", "Shell for cron to run job commands with.", "សែលសម្រាប់ cron ប្រើដំណើរការពាក្យបញ្ជាការងារ។"),
    tx("path", "", "Absolute path when the shell is custom.", "ផ្លូវពេញនៅពេលសែលជាផ្ទាល់ខ្លួន។"),
  ],
  s: [{}, { shell: "custom", path: "/usr/bin/fish" }],
  rel: ["crontab-path-configuration-generator", "crontab-environment-variable-generator", "cron-job-environment-test-command-generator"],
  refs: REF,
  run: (o) => {
    const k = o.choice("shell", Object.keys(SHELLS), "bash");
    const p = k === "custom" ? line(o, "path", "", true) : SHELLS[k];
    if (!/^\/[A-Za-z0-9._/-]+$/.test(p)) fail("bBadDir", { value: p.slice(0, 60) });
    return out(
      `SHELL=${p}\n\n# By default cron runs commands with /bin/sh (dash on Debian and Ubuntu).\n# bash-only syntax ([[ ]], arrays, <(...) , {a,b}) fails under /bin/sh; with SHELL=${p} it follows that shell.\n# cron does not read ~/.bashrc or ~/.profile, whatever SHELL is.\n# The first unescaped % in a command is a newline for cron in every shell: write \\%.\n`,
      "shell.txt",
    );
  },
});

const commentGen = mk({
  kh: "កម្មវិធីបង្កើតមតិយោបល់ Crontab",
  subj: ["a structured comment block above a crontab job", "ប្លុកមតិយោបល់មានរចនាសម្ព័ន្ធពីលើការងារ crontab"],
  lim: L,
  opts: [
    O.schedule,
    O.command,
    tx("purpose", "Nightly backup of /srv/data", "What the job does.", "អ្វីដែលការងារធ្វើ។"),
    tx("owner", "ops team", "Owner or contact.", "ម្ចាស់ ឬអ្នកទំនាក់ទំនង។"),
    tx("date", "2026-01-15", "Date written (text, kept as given).", "កាលបរិច្ឆេទសរសេរ (អត្ថបទ រក្សាតាមដែលបានផ្តល់)។"),
    tx("ticket", "", "Ticket or change reference.", "លេខសំបុត្រ ឬឯកសារយោងការផ្លាស់ប្តូរ។"),
  ],
  s: [{}, { schedule: "*/5 * * * *", command: "/usr/local/bin/check.sh", purpose: "Health check", owner: "sre", ticket: "OPS-42" }],
  rel: ["crontab-generator", "crontab-formatter", "crontab-job-enable-disable-generator"],
  refs: REF,
  run: (o) => {
    const sc = vixieSchedule(schedLine(o));
    const cmd = cronEscape(line(o, "command", "/usr/local/bin/backup.sh", true));
    const c = (k: string, d: string) => line(o, k, d).replace(/\s+/g, " ");
    const ticket = c("ticket", "");
    const lang = langOf(o);
    return out(
      `${[`# ${say(["Purpose ", "គោលបំណង"], lang)}: ${c("purpose", "")}`, `# ${say(["Owner   ", "ម្ចាស់"], lang)}: ${c("owner", "")}`, `# ${say(["Added   ", "ថ្ងៃបន្ថែម"], lang)}: ${c("date", "")}`, ...(ticket ? [`# ${say(["Ticket  ", "លេខសំណើ"], lang)}: ${ticket}`] : []), `# ${say(["Schedule", "កាលវិភាគ"], lang)}: ${sc.text}`, `${sc.text} ${cmd}`].join("\n")}\n`,
      "crontab.txt",
    );
  },
});

const fileOpt = tx("file", "/var/backups/crontabs", "Directory where backups are stored.", "ថតដែលរក្សាទុកការបម្រុងទុក។");
const dirOk = (v: string): string => {
  if (!/^\/[A-Za-z0-9._/@+-]*$/.test(v) || v.includes("..")) fail("bBadDir", { value: v.slice(0, 60) });
  return v;
};

const backupScript = mk({
  kh: "កម្មវិធីបង្កើតស្គ្រីបបម្រុងទុក Crontab",
  subj: ["a bash script that backs up user crontabs and /etc/cron* files", "ស្គ្រីប bash ដែលបម្រុងទុក crontab អ្នកប្រើ និងឯកសារ /etc/cron*"],
  lim: lim(
    "Targets Debian/Ubuntu and RHEL-family crontab commands (crontab -l -u). The script only prints files that would be pruned unless you run it with PRUNE=1. It is syntax checked with bash -n, not run.",
    "សម្រាប់ពាក្យបញ្ជា crontab របស់ Debian/Ubuntu និងគ្រួសារ RHEL (crontab -l -u)។ ស្គ្រីបគ្រាន់តែបង្ហាញឯកសារដែលនឹងត្រូវលុប លុះត្រាតែអ្នករត់ជាមួយ PRUNE=1។ វាត្រូវបានពិនិត្យវាក្យសម្ព័ន្ធដោយ bash -n មិនត្រូវបានរត់ទេ។",
  ),
  opts: [
    fileOpt,
    ta("users", "Users whose crontab is saved, one per line.", "អ្នកប្រើដែល crontab ត្រូវរក្សាទុក មួយក្នុងមួយបន្ទាត់។", "root\ndeploy"),
    nu(
      "keep",
      14,
      1,
      3650,
      "Days of backups to keep (older ones are only listed unless PRUNE=1).",
      "ចំនួនថ្ងៃនៃការបម្រុងទុកដែលត្រូវរក្សា (ចាស់ជាងនេះគ្រាន់តែបង្ហាញ លុះត្រាតែ PRUNE=1)។",
    ),
  ],
  s: [{}, { file: "/srv/backups/cron", users: "www-data", keep: 30 }],
  rel: ["crontab-restore-script-generator", "crontab-migration-script-generator", "crontab-installation-script-generator"],
  refs: REF,
  run: (o) => {
    const dir = dirOk(line(o, "file", "/var/backups/crontabs"));
    const users = (o.str("users", "root", false, null, 5000) ?? "")
      .split("\n")
      .map((u) => u.trim())
      .filter(Boolean);
    for (const u of users) if (!/^[a-z_][a-z0-9_-]{0,31}$/i.test(u)) fail("bBadName", { name: "users" });
    const keep = o.int("keep", 14, 1, 3650);
    return out(
      `${SHEBANG}
${destructiveWarning("saves crontabs and can prune old backups")}
# Usage: ./backup-crontabs.sh            (save, list old backups)
#        PRUNE=1 ./backup-crontabs.sh    (also delete backups older than ${keep} days)
DEST=${shq(dir)}
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p -- "$DEST"
for u in ${users.map(shq).join(" ")}; do
  if crontab -l -u "$u" > "$DEST/crontab-$u-$STAMP.bak" 2>/dev/null; then
    echo "saved crontab of $u"
  else
    rm -f -- "$DEST/crontab-$u-$STAMP.bak"
    echo "no crontab for $u"
  fi
done
for f in /etc/crontab /etc/anacrontab; do
  [ -f "$f" ] && cp -p -- "$f" "$DEST/$(basename "$f")-$STAMP.bak"
done
[ -d /etc/cron.d ] && tar -czf "$DEST/etc-cron.d-$STAMP.tar.gz" -C /etc cron.d
echo "Backups older than ${keep} days:"
find "$DEST" -maxdepth 1 -type f \\( -name 'crontab-*.bak' -o -name '*.tar.gz' -o -name '*.bak' \\) -mtime +${keep} -print
if [ "\${PRUNE:-0}" = "1" ]; then
  find "$DEST" -maxdepth 1 -type f \\( -name 'crontab-*.bak' -o -name '*.tar.gz' -o -name '*.bak' \\) -mtime +${keep} -delete
  echo "pruned"
fi
`,
      "backup-crontabs.sh",
    );
  },
});

const restoreScript = mk({
  kh: "កម្មវិធីបង្កើតស្គ្រីបស្តារ Crontab",
  subj: [
    "a bash script that restores a crontab from a backup file after a diff and a safety copy",
    "ស្គ្រីប bash ដែលស្តារ crontab ពីឯកសារបម្រុងទុកបន្ទាប់ពីប្រៀបធៀប និងចម្លងសុវត្ថិភាព",
  ],
  lim: lim(
    "Replacing a crontab discards the current one; the script saves a safety copy and needs CONFIRM=yes. Uses `crontab -u user file`, which exists on Vixie, cronie and Debian cron.",
    "ការជំនួស crontab បោះបង់អ្វីដែលមានបច្ចុប្បន្ន ស្គ្រីបរក្សាទុកច្បាប់ចម្លងសុវត្ថិភាព ហើយត្រូវការ CONFIRM=yes។",
  ),
  opts: [
    tx("user", "deploy", "User whose crontab is restored.", "អ្នកប្រើដែល crontab ត្រូវស្តារ។"),
    tx("backup", "/var/backups/crontabs/crontab-deploy-latest.bak", "Backup file to restore.", "ឯកសារបម្រុងទុកដែលត្រូវស្តារ។"),
  ],
  s: [{}, { user: "root", backup: "/srv/backups/cron/crontab-root.bak" }],
  rel: ["crontab-backup-script-generator", "crontab-installation-script-generator", "crontab-list-command-generator"],
  refs: REF,
  run: (o) => {
    const u = ident(o, "user", "deploy");
    const b = dirOk(line(o, "backup", "/var/backups/crontabs/x.bak", true));
    return out(
      `${SHEBANG}
# Restores the crontab of ${u} from ${b}.
# Usage: ./restore-crontab.sh            (shows the difference, changes nothing)
#        CONFIRM=yes ./restore-crontab.sh (replaces the crontab after saving a safety copy)
USER_NAME=${shq(u)}
BACKUP=${shq(b)}
[ -s "$BACKUP" ] || { echo "backup file missing or empty: $BACKUP" >&2; exit 1; }
tail -c1 "$BACKUP" | od -An -c | grep -q '\\\\n' || { echo "backup does not end with a newline: cron may ignore the last line" >&2; exit 1; }
CURRENT="$(mktemp)"
trap 'rm -f -- "$CURRENT"' EXIT
crontab -l -u "$USER_NAME" > "$CURRENT" 2>/dev/null || : > "$CURRENT"
echo "--- difference (current -> backup) ---"
diff -u "$CURRENT" "$BACKUP" || true
if [ "\${CONFIRM:-no}" != "yes" ]; then
  echo "Dry run only. Run with CONFIRM=yes to restore."
  exit 0
fi
SAFETY="$BACKUP.before-restore.$(date +%Y%m%d-%H%M%S)"
cp -- "$CURRENT" "$SAFETY"
crontab -u "$USER_NAME" "$BACKUP"
echo "restored; previous crontab saved at $SAFETY"
`,
      "restore-crontab.sh",
    );
  },
});

const installScript = mk({
  kh: "កម្មវិធីបង្កើតស្គ្រីបដំឡើង Crontab",
  subj: [
    "a bash script that installs a crontab file safely (backup, checks, install)",
    "ស្គ្រីប bash ដែលដំឡើងឯកសារ crontab ដោយសុវត្ថិភាព (បម្រុងទុក ពិនិត្យ ដំឡើង)",
  ],
  lim: lim(
    "Installs with `crontab file`, which replaces the whole crontab of the user. The script refuses an empty file or a file without a final newline and saves the old crontab first.",
    "ដំឡើងដោយ `crontab file` ដែលជំនួស crontab ទាំងមូលរបស់អ្នកប្រើ។ ស្គ្រីបបដិសេធឯកសារទទេ ឬគ្មានបន្ទាត់ថ្មីចុងក្រោយ ហើយរក្សាទុក crontab ចាស់មុន។",
  ),
  opts: [
    tx("user", "deploy", "User that receives the crontab.", "អ្នកប្រើដែលទទួល crontab។"),
    tx("source", "./deploy.cron", "Crontab file to install.", "ឯកសារ crontab ដែលត្រូវដំឡើង។"),
  ],
  s: [{}, { user: "root", source: "/etc/myapp/root.cron" }],
  rel: ["crontab-backup-script-generator", "crontab-restore-script-generator", "crontab-install-command-generator"],
  refs: REF,
  run: (o) => {
    const u = ident(o, "user", "deploy");
    const src = line(o, "source", "./deploy.cron", true);
    return out(
      `${SHEBANG}
USER_NAME=${shq(u)}
SOURCE=${shq(src)}
[ -s "$SOURCE" ] || { echo "file missing or empty: $SOURCE" >&2; exit 1; }
[ -z "$(tail -c1 "$SOURCE")" ] || { echo "$SOURCE must end with a newline" >&2; exit 1; }
if grep -q $'\\r' "$SOURCE"; then echo "$SOURCE has CRLF line endings" >&2; exit 1; fi
SAVED="$(mktemp)"
crontab -l -u "$USER_NAME" > "$SAVED" 2>/dev/null || : > "$SAVED"
echo "previous crontab saved at $SAVED"
crontab -u "$USER_NAME" "$SOURCE"
echo "installed; check with: crontab -l -u $USER_NAME"
`,
      "install-crontab.sh",
    );
  },
});

const migrateScript = mk({
  kh: "កម្មវិធីបង្កើតស្គ្រីបធ្វើចំណាកស្រុក Crontab",
  subj: [
    "a bash script that exports crontabs on the old host and imports them on the new host",
    "ស្គ្រីប bash ដែលនាំចេក crontab នៅម៉ាស៊ីនចាស់ ហើយនាំចូលនៅម៉ាស៊ីនថ្មី",
  ],
  lim: lim(
    "Two modes in one file: `export` writes a tar archive on the old host, `import` reads it on the new host and only shows differences unless CONFIRM=yes. It does not copy the archive between hosts (use scp or rsync yourself) and does not recreate users or scripts the jobs need.",
    "មានពីរម៉ូដក្នុងឯកសារតែមួយ៖ `export` សរសេរ tar នៅម៉ាស៊ីនចាស់ `import` អានវានៅម៉ាស៊ីនថ្មី ហើយបង្ហាញតែភាពខុសគ្នា លុះត្រាតែ CONFIRM=yes។ វាមិនចម្លងប័ណ្ណសាររវាងម៉ាស៊ីនទេ ហើយមិនបង្កើតអ្នកប្រើ ឬស្គ្រីបដែលការងារត្រូវការ។",
  ),
  opts: [
    ta("users", "Users whose crontab is migrated, one per line.", "អ្នកប្រើដែល crontab ត្រូវធ្វើចំណាកស្រុក មួយក្នុងមួយបន្ទាត់។", "root\ndeploy"),
    tx("archive", "/tmp/crontabs-migration.tar", "Archive path.", "ផ្លូវប័ណ្ណសារ។"),
  ],
  s: [{}, { users: "www-data", archive: "/root/cron-move.tar" }],
  rel: ["crontab-backup-script-generator", "crontab-restore-script-generator", "crontab-installation-script-generator"],
  refs: REF,
  run: (o) => {
    const users = (o.str("users", "root", false, null, 5000) ?? "")
      .split("\n")
      .map((u) => u.trim())
      .filter(Boolean);
    for (const u of users) if (!/^[a-z_][a-z0-9_-]{0,31}$/i.test(u)) fail("bBadName", { name: "users" });
    const arc = dirOk(line(o, "archive", "/tmp/crontabs-migration.tar", true));
    return out(
      `${SHEBANG}
# Usage: ./migrate-crontabs.sh export     (old host: writes the archive)
#        ./migrate-crontabs.sh import     (new host: shows differences)
#        CONFIRM=yes ./migrate-crontabs.sh import   (new host: replaces the crontabs)
MODE="\${1:-}"
ARCHIVE=${shq(arc)}
USERS=(${users.map(shq).join(" ")})
case "$MODE" in
  export)
    WORK="$(mktemp -d)"
    trap 'rm -rf -- "$WORK"' EXIT
    for u in "\${USERS[@]}"; do crontab -l -u "$u" > "$WORK/$u.cron" 2>/dev/null || rm -f -- "$WORK/$u.cron"; done
    [ -d /etc/cron.d ] && cp -a /etc/cron.d "$WORK/cron.d"
    tar -cf "$ARCHIVE" -C "$WORK" .
    echo "wrote $ARCHIVE; copy it to the new host yourself"
    ;;
  import)
    [ -f "$ARCHIVE" ] || { echo "missing $ARCHIVE" >&2; exit 1; }
    WORK="$(mktemp -d)"
    trap 'rm -rf -- "$WORK"' EXIT
    tar -xf "$ARCHIVE" -C "$WORK"
    for u in "\${USERS[@]}"; do
      [ -f "$WORK/$u.cron" ] || continue
      echo "=== $u ==="
      diff -u <(crontab -l -u "$u" 2>/dev/null || true) "$WORK/$u.cron" || true
      if [ "\${CONFIRM:-no}" = "yes" ]; then crontab -u "$u" "$WORK/$u.cron" && echo "installed for $u"; fi
    done
    [ "\${CONFIRM:-no}" = "yes" ] || echo "Dry run only. Run with CONFIRM=yes to install."
    ;;
  *) echo "usage: $0 export|import" >&2; exit 2 ;;
esac
`,
      "migrate-crontabs.sh",
    );
  },
});

// ------------------------------------------------------------------------------------------------- permission checker
interface Perm {
  path: string;
  mode: number;
  owner: string;
  group: string;
  type: string;
}
function parsePerms(text: string): Perm[] {
  const res: Perm[] = [];
  const tri = (s: string) => (s[0] === "r" ? 4 : 0) + (s[1] === "w" ? 2 : 0) + (/[xst]/.test(s[2]) ? 1 : 0);
  for (const l of text.split("\n")) {
    const t = l.trim();
    if (!t) continue;
    const ls =
      /^([-dl])([rwx-]{2}[rwxsStT-])([rwx-]{2}[rwxsStT-])([rwx-]{2}[rwxsStT-])[.+@]?\s+\d+\s+(\S+)\s+(\S+)\s+\d+\s+\S+\s+\S+\s+\S+\s+(.+)$/.exec(
        t,
      );
    if (ls) {
      res.push({
        type: ls[1],
        mode: tri(ls[2]) * 64 + tri(ls[3]) * 8 + tri(ls[4]),
        owner: ls[5],
        group: ls[6],
        path: ls[7].replace(/ -> .*/, ""),
      });
      continue;
    }
    const st = /^([0-7]{3,4})\s+([^\s:]+):(\S+)\s+(\/\S.*)$/.exec(t);
    if (st) res.push({ type: "-", mode: parseInt(st[1], 8) & 0o777, owner: st[2], group: st[3], path: st[4] });
  }
  return res;
}
const oct = (m: number) => m.toString(8).padStart(3, "0");

function permFindings(p: Perm): string[] {
  const f: string[] = [];
  const gw = (p.mode & 0o020) !== 0;
  const ow = (p.mode & 0o002) !== 0;
  const base = p.path.split("/").pop() ?? "";
  if (p.type === "l")
    f.push("is a symbolic link: cron implementations refuse or ignore symlinked crontab files (Debian cron ignores them)");
  if (p.path === "/etc/crontab" || p.path.startsWith("/etc/cron.d/")) {
    if (p.owner !== "root") f.push(`owner is ${p.owner}, must be root`);
    if (gw || ow) f.push("writable by group or others: cron refuses it (INSECURE MODE)");
    if ((p.mode & 0o111) !== 0 && p.path.startsWith("/etc/cron.d/"))
      f.push("has execute bits; /etc/cron.d files are data, mode 0644 is expected");
    if (p.path.startsWith("/etc/cron.d/") && !/^[A-Za-z0-9_-]+$/.test(base))
      f.push("name has a dot or other characters: Debian cron ignores /etc/cron.d files whose name is not letters, digits, - and _");
  } else if (/^\/etc\/cron\.(hourly|daily|weekly|monthly)\//.test(p.path)) {
    if (p.owner !== "root") f.push(`owner is ${p.owner}, should be root (run-parts runs it as root)`);
    if (gw || ow) f.push("writable by group or others: anyone with write access gets root");
    if ((p.mode & 0o100) === 0) f.push("not executable: run-parts skips it");
    if (!/^[A-Za-z0-9_-]+$/.test(base)) f.push("name has a dot: run-parts skips files whose name is not letters, digits, - and _");
  } else if (/^\/var\/spool\/cron(\/crontabs)?\/[^/]+$/.test(p.path)) {
    if (p.mode !== 0o600) f.push(`mode is ${oct(p.mode)}, expected 600 (crontab(1) uses 600; Debian uses 600 with group crontab)`);
    if (p.owner !== base && p.owner !== "root") f.push(`owner is ${p.owner}, expected ${base}`);
  } else if (/^\/etc\/cron\.(allow|deny)$/.test(p.path)) {
    if (p.owner !== "root") f.push("owner should be root");
    if (ow || gw) f.push("writable by group or others: anyone could change who may use cron");
  } else f.push("path is not a known cron file; only generic checks applied");
  return f;
}

const permChecker = mk({
  kh: "កម្មវិធីពិនិត្យសិទ្ធិឯកសារ Crontab",
  subj: ["a permission check of cron files from pasted ls -l or stat output", "ការពិនិត្យសិទ្ធិឯកសារ cron ពីលទ្ធផល ls -l ឬ stat ដែលបិទភ្ជាប់"],
  input: true,
  lim: lim(
    "Reads only the text you paste (ls -l lines or `stat -c '%a %U:%G %n'` lines) and applies Debian/Ubuntu and RHEL conventions for /etc/crontab, /etc/cron.d, /etc/cron.{hourly,daily,weekly,monthly}, /var/spool/cron and cron.allow/cron.deny. It cannot see ACLs, SELinux labels or file attributes.",
    "អានតែអត្ថបទដែលអ្នកបិទភ្ជាប់ (បន្ទាត់ ls -l ឬ `stat -c '%a %U:%G %n'`) ហើយអនុវត្តអនុសញ្ញា Debian/Ubuntu និង RHEL។ វាមើលមិនឃើញ ACL ស្លាក SELinux ឬ attribute ឯកសារ។",
  ),
  s: [
    {
      input:
        "-rw-r--r-- 1 root root 722 Jan  1 10:00 /etc/crontab\n-rw-rw-r-- 1 root root 120 Jan  1 10:00 /etc/cron.d/backup.sh\n-rw------- 1 deploy crontab 300 Jan 1 10:00 /var/spool/cron/crontabs/deploy",
    },
    {
      input:
        "644 root:root /etc/crontab\n755 deploy:deploy /etc/cron.daily/cleanup\n777 root:root /etc/cron.allow\n600 root:root /var/spool/cron/root",
    },
  ],
  rel: ["crontab-file-configuration-analyzer", "cron-file-permission-command-generator", "cron-ownership-command-generator"],
  refs: REF,
  run: (_o, text) => {
    const items = parsePerms(textOf(text, "ls -l output"));
    if (items.length === 0) fail("bNoPerms");
    const rows = items.slice(0, 2000).map((p) => {
      const fs = permFindings(p);
      return { path: p.path, mode: oct(p.mode), owner: `${p.owner}:${p.group}`, ok: fs.length === 0, problems: fs };
    });
    return { checked: rows.length, withProblems: rows.filter((r) => !r.ok).length, results: rows };
  },
});

const fileAnalyzer = mk({
  kh: "កម្មវិធីវិភាគការកំណត់ឯកសារ Crontab",
  subj: [
    "an analysis of a system crontab file (/etc/crontab, /etc/cron.d): users, variables, risks",
    "ការវិភាគឯកសារ crontab ប្រព័ន្ធ (/etc/crontab, /etc/cron.d)៖ អ្នកប្រើ អថេរ ហានិភ័យ",
  ],
  input: true,
  lim: L,
  s: [
    {
      input:
        "SHELL=/bin/sh\nPATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin\n17 * * * * root cd / && run-parts --report /etc/cron.hourly\n25 6 * * * root test -x /usr/sbin/anacron || run-parts --report /etc/cron.daily\n",
    },
    { input: "0 3 * * * backup /usr/local/bin/b.sh\n*/5 * * * * www-data /var/www/job.sh\n0 4 * * * /usr/bin/missing-user-field\n" },
  ],
  rel: ["crontab-permission-checker", "crontab-analyzer", "crontab-linter"],
  refs: REF,
  run: (_o, text) => {
    const f = parseCrontab(textOf(text, "system crontab"), true);
    const js = jobsOf(f);
    const byUser: Record<string, number> = {};
    for (const e of js) byUser[e.user ?? "?"] = (byUser[e.user ?? "?"] ?? 0) + 1;
    const vars = Object.fromEntries(f.entries.filter((e) => e.kind === "var").map((e) => [e.name, e.value]));
    const findings = lintCrontab(f, true).filter((x) => x.severity !== "info" || x.rule === "reboot");
    return {
      jobs: js.length,
      jobsByUser: byUser,
      runsAsRoot: byUser.root ?? 0,
      variables: vars,
      hasPath: "PATH" in vars,
      hasShell: "SHELL" in vars,
      hasMailto: "MAILTO" in vars,
      findings,
    };
  },
});

const toggleGen = mk({
  kh: "កម្មវិធីបង្កើតការបើក / បិទការងារ Crontab",
  subj: [
    "a marked crontab job plus safe shell commands to disable and enable it",
    "ការងារ crontab ដែលមានសញ្ញាសម្គាល់ ព្រមទាំងពាក្យបញ្ជាសែលសុវត្ថិភាពដើម្បីបិទ និងបើកវា",
  ],
  lim: lim(
    "The disable and enable commands match a marker comment (# job:NAME) placed on the line above the job, rewrite the crontab through a temporary file and save a backup first. They need awk and the Vixie-style `crontab -l` / `crontab file` interface.",
    "ពាក្យបញ្ជាបិទ និងបើកត្រូវនឹងមតិយោបល់សញ្ញាសម្គាល់ (# job:NAME) ដែលដាក់នៅបន្ទាត់ពីលើការងារ សរសេរ crontab ឡើងវិញតាមឯកសារបណ្តោះអាសន្ន ហើយរក្សាទុកការបម្រុងទុកមុន។",
  ),
  opts: [O.schedule, O.command, O.name],
  s: [{}, { schedule: "@hourly", command: "/usr/local/bin/sync.sh", name: "sync" }],
  rel: ["crontab-editor", "crontab-comment-generator", "crontab-backup-script-generator"],
  refs: REF,
  run: (o) => {
    const sc = vixieSchedule(schedLine(o));
    const cmd = cronEscape(line(o, "command", "/usr/local/bin/backup.sh", true));
    const name = ident(o, "name", "nightly-backup");
    const awk = (on: boolean) =>
      on
        ? `awk -v m=${shq(`# job:${name}`)} '$0==m{print;g=1;next} g&&/^#[^#]/{sub(/^#/,"");g=0} {g=0;print}'`
        : `awk -v m=${shq(`# job:${name}`)} '$0==m{print;g=1;next} g&&!/^#/{print "#" $0;g=0;next} {g=0;print}'`;
    return out(
      `# --- the job (add to your crontab) ---
# job:${name}
${sc.text} ${cmd}

# --- disable (comment the line below the marker out) ---
crontab -l > "$HOME/crontab.backup.$(date +%s)" && crontab -l | ${awk(false)} | crontab -

# --- enable (remove the leading # again) ---
crontab -l > "$HOME/crontab.backup.$(date +%s)" && crontab -l | ${awk(true)} | crontab -
`,
      "toggle.txt",
    );
  },
});

export const crontabMore: Record<string, CronTool> = {
  "crontab-duplicate-remover": dedupe,
  "crontab-job-extractor": jobExtract,
  "crontab-command-extractor": cmdExtract,
  "crontab-schedule-extractor": schedExtract,
  "crontab-environment-variable-extractor": envExtract,
  "crontab-environment-variable-generator": envGen,
  "crontab-user-configuration-generator": userCfg,
  "crontab-system-configuration-generator": sysCfg,
  "crontab-root-configuration-generator": rootCfg,
  "crontab-mailto-configuration-generator": mailtoGen,
  "crontab-path-configuration-generator": pathGen,
  "crontab-shell-configuration-generator": shellGen,
  "crontab-comment-generator": commentGen,
  "crontab-backup-script-generator": backupScript,
  "crontab-restore-script-generator": restoreScript,
  "crontab-installation-script-generator": installScript,
  "crontab-migration-script-generator": migrateScript,
  "crontab-permission-checker": permChecker,
  "crontab-file-configuration-analyzer": fileAnalyzer,
  "crontab-job-enable-disable-generator": toggleGen,
};
