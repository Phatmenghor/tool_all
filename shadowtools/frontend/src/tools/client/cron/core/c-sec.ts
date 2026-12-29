/* Pattern rules for the reliability and security analyzers. They look at pasted crontab or script text, never run it, and always
 * mask secret values before anything is shown. A hit means "worth a look", never proof. */
import { parseCrontab, type Entry } from "./b-crontab";
import { lines, type Pair } from "./c-kit";

export type Sev = "high" | "medium" | "low";
export type Cat = "privilege" | "unsafe" | "secret" | "env" | "path" | "relative" | "injection";

export interface SecRule {
  id: string;
  cat: Cat;
  sev: Sev;
  re: RegExp;
  what: Pair;
  fix: Pair;
}

const R = (id: string, cat: Cat, sev: Sev, re: RegExp, en: string, kh: string, fixEn: string, fixKh: string): SecRule => ({
  id,
  cat,
  sev,
  re,
  what: [en, kh],
  fix: [fixEn, fixKh],
});

export const RULES: SecRule[] = [
  R(
    "sudo",
    "privilege",
    "medium",
    /(^|[\s;&|(])sudo\s/,
    "Uses sudo inside a scheduled job.",
    "ប្រើ sudo ក្នុងការងារតាមកាលវិភាគ។",
    "Run the job from the right user's crontab, or allow one exact command in sudoers (NOPASSWD only for that path).",
    "ដំណើរការការងារពី crontab របស់អ្នកប្រើត្រឹមត្រូវ ឬអនុញ្ញាតពាក្យបញ្ជាមួយពិតប្រាកដក្នុង sudoers (NOPASSWD តែសម្រាប់ផ្លូវនោះ)។",
  ),
  R(
    "su",
    "privilege",
    "medium",
    /(^|[\s;&|(])su\s+(-|[a-z_])/,
    "Switches user with su.",
    "ប្ដូរអ្នកប្រើដោយ su។",
    "Put the job in that user's crontab instead.",
    "ដាក់ការងារក្នុង crontab របស់អ្នកប្រើនោះជំនួស។",
  ),
  R(
    "setuid",
    "privilege",
    "high",
    /chmod\s+(-[A-Za-z]+\s+)?([ugo]*\+s|[2467][0-7]{3})\b/,
    "Sets the setuid or setgid bit.",
    "កំណត់ប៊ីត setuid ឬ setgid។",
    "Avoid setuid helpers for scheduled work; use a dedicated user and sudoers rule.",
    "ជៀសវាង setuid helper សម្រាប់ការងារតាមកាលវិភាគ៖ ប្រើអ្នកប្រើជាក់លាក់ និងច្បាប់ sudoers។",
  ),
  R(
    "docker-priv",
    "privilege",
    "high",
    /docker\s+run\b[^|;&]*(--privileged|-v\s*\/:|--volume[= ]\/:|--pid[= ]host|--cap-add[= ]ALL)/,
    "Starts a privileged container or mounts the host root.",
    "ចាប់ផ្តើម container មានសិទ្ធិខ្ពស់ ឬ mount root របស់ host។",
    "Drop --privileged; grant only the one capability or device needed.",
    "ដក --privileged៖ ផ្តល់តែ capability ឬឧបករណ៍មួយដែលត្រូវការ។",
  ),
  R(
    "chmod777",
    "unsafe",
    "high",
    /chmod\s+(-[A-Za-z]+\s+)?(0?777|a\+rwx|ugo\+rwx|o\+w)\b/,
    "Makes files world-writable.",
    "ធ្វើឲ្យឯកសារអ្នកណាក៏សរសេរបាន។",
    "Use the narrowest mode (0640, 0750) and the right owner.",
    "ប្រើ mode តូចបំផុត (0640, 0750) និងម្ចាស់ត្រឹមត្រូវ។",
  ),
  R(
    "pipe-sh",
    "unsafe",
    "high",
    /(curl|wget|fetch)\b[^|;]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/,
    "Downloads and runs a script in one step.",
    "ទាញយក និងដំណើរការស្គ្រីបក្នុងជំហានតែមួយ។",
    "Download to a file, verify a checksum or signature, review, then run a pinned copy.",
    "ទាញយកទៅឯកសារ ផ្ទៀងផ្ទាត់ checksum ឬហត្ថលេខា ពិនិត្យ រួចដំណើរការច្បាប់ចម្លងដែលបានកំណត់។",
  ),
  R(
    "rm-var",
    "unsafe",
    "high",
    /rm\s+(-[A-Za-z]*[rf][A-Za-z]*\s+)+[^;&|]*(\$\{?[A-Za-z_]|\*)/,
    "Recursive delete with a variable or wildcard.",
    "លុបបែប recursive ជាមួយអថេរ ឬ wildcard។",
    "Guard against an empty variable (${VAR:?}), list first with find -print, and avoid wildcards at the root of a path.",
    "ការពារអថេរទទេ (${VAR:?}) រាយជាមុនដោយ find -print ហើយជៀសវាង wildcard នៅឫសផ្លូវ។",
  ),
  R(
    "rm-root",
    "unsafe",
    "high",
    /rm\s+(-[A-Za-z]+\s+)*\/(\s|\*|$)/,
    "Deletes from the filesystem root.",
    "លុបពីឫសប្រព័ន្ធឯកសារ។",
    "Never delete from /; use a dedicated directory.",
    "កុំលុបពី /៖ ប្រើថតជាក់លាក់។",
  ),
  R(
    "eval",
    "unsafe",
    "medium",
    /(^|[\s;&|(])eval\s/,
    "Uses eval.",
    "ប្រើ eval។",
    "Avoid eval; build the command with arrays and quoting.",
    "ជៀសវាង eval៖ បង្កើតពាក្យបញ្ជាដោយ array និងសម្រង់។",
  ),
  R(
    "insecure-tls",
    "unsafe",
    "medium",
    /(curl\b[^|;]*\s(-k|--insecure)\b|wget\b[^|;]*--no-check-certificate)/,
    "Turns off TLS certificate checking.",
    "បិទការពិនិត្យវិញ្ញាបនបត្រ TLS។",
    "Fix the certificate chain instead; pin a CA file with --cacert.",
    "កែខ្សែវិញ្ញាបនបត្រជំនួស៖ ចង CA file ដោយ --cacert។",
  ),
  R(
    "dd-dev",
    "unsafe",
    "high",
    /\b(dd\b[^|;]*of=\/dev\/|mkfs(\.[a-z0-9]+)?\s|>\s*\/dev\/sd[a-z])/,
    "Writes to a block device.",
    "សរសេរទៅឧបករណ៍ block។",
    "A scheduled job should never format or overwrite disks.",
    "ការងារតាមកាលវិភាគមិនគួរ format ឬសរសេរជាន់ថាសទេ។",
  ),
  R(
    "tmp-exec",
    "unsafe",
    "medium",
    /(^|[\s;&|(])(\/tmp|\/var\/tmp|\/dev\/shm)\/[^\s;&|]+\.(sh|py|pl|rb)\b/,
    "Runs a script from a world-writable directory.",
    "ដំណើរការស្គ្រីបពីថតដែលអ្នកណាក៏សរសេរបាន។",
    "Keep scripts in a root-owned directory such as /usr/local/bin.",
    "រក្សាស្គ្រីបក្នុងថតដែលម្ចាស់ root ដូច /usr/local/bin។",
  ),
  R(
    "secret-kv",
    "secret",
    "high",
    /(pass(word|wd)?|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credential)s?\s*[=:]\s*['"]?[^\s'"$][^\s'"]*/i,
    "A password, token or key appears to be written in the text.",
    "ពាក្យសម្ងាត់ token ឬ key ហាក់ដូចជាត្រូវបានសរសេរក្នុងអត្ថបទ។",
    "Move it to a root-owned env file with mode 0600 and read it at run time; rotate the value because it was exposed.",
    "ផ្លាស់ទៅឯកសារ env ម្ចាស់ root សិទ្ធិ 0600 ហើយអានពេលដំណើរការ៖ ប្តូរតម្លៃព្រោះវាត្រូវបានលាតត្រដាង។",
  ),
  R(
    "secret-url",
    "secret",
    "high",
    /[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/i,
    "A URL contains a user name and password.",
    "URL មានឈ្មោះអ្នកប្រើ និងពាក្យសម្ងាត់។",
    "Use a credentials file (.netrc, .pgpass, .my.cnf with mode 0600) or an env file.",
    "ប្រើឯកសារ credentials (.netrc, .pgpass, .my.cnf សិទ្ធិ 0600) ឬឯកសារ env។",
  ),
  R(
    "secret-aws",
    "secret",
    "high",
    /\b(AKIA|ASIA)[0-9A-Z]{16}\b/,
    "Looks like an AWS access key id.",
    "ហាក់ដូចជា AWS access key id។",
    "Use an instance role or a profile file, and rotate this key.",
    "ប្រើ instance role ឬឯកសារ profile ហើយប្តូរ key នេះ។",
  ),
  R(
    "secret-tokens",
    "secret",
    "high",
    /\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|glpat-[A-Za-z0-9_-]{15,}|sk-[A-Za-z0-9]{20,})/,
    "Looks like a service access token.",
    "ហាក់ដូចជា access token របស់សេវា។",
    "Revoke it and store the new one in an env file with mode 0600.",
    "ដកហូតវា ហើយរក្សាថ្មីក្នុងឯកសារ env សិទ្ធិ 0600។",
  ),
  R(
    "secret-bearer",
    "secret",
    "high",
    /(authorization:\s*(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}|\s-H\s*['"]?x-api-key:\s*\S{8,})/i,
    "An authorization header with a literal value.",
    "header authorization ដែលមានតម្លៃពិត។",
    "Read the header from a file (curl --config) so it stays out of the process list.",
    "អាន header ពីឯកសារ (curl --config) ដើម្បីកុំឲ្យនៅក្នុងបញ្ជីដំណើរការ។",
  ),
  R(
    "secret-private",
    "secret",
    "high",
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    "A private key block is in the text.",
    "ប្លុក private key មានក្នុងអត្ថបទ។",
    "Keep keys in files with mode 0600, never in a crontab or script.",
    "រក្សា key ក្នុងឯកសារសិទ្ធិ 0600 មិនដែលក្នុង crontab ឬស្គ្រីបទេ។",
  ),
  R(
    "secret-mysql",
    "secret",
    "high",
    /\b(mysql|mysqldump|mysqladmin|mysqlcheck|mysqlimport|mariadb|mariadb-dump)\b[^|;]*\s-p[^\s-][^\s]*/,
    "A MySQL password follows -p on the command line.",
    "ពាក្យសម្ងាត់ MySQL តាម -p លើបន្ទាត់ពាក្យបញ្ជា។",
    "Use --defaults-extra-file with a 0600 file; command lines are visible in ps.",
    "ប្រើ --defaults-extra-file ជាមួយឯកសារ 0600៖ បន្ទាត់ពាក្យបញ្ជាអាចមើលឃើញក្នុង ps។",
  ),
  R(
    "secret-sshpass",
    "secret",
    "high",
    /\bsshpass\s+-p\s*['"]?[^\s'"]+/,
    "sshpass passes a password on the command line.",
    "sshpass បញ្ជូនពាក្យសម្ងាត់លើបន្ទាត់ពាក្យបញ្ជា។",
    "Use an SSH key (ssh-agent or a 0600 key file) instead of a password.",
    "ប្រើ SSH key (ssh-agent ឬឯកសារ key សិទ្ធិ 0600) ជំនួសពាក្យសម្ងាត់។",
  ),
  R(
    "env-export",
    "env",
    "medium",
    /(^|[\s;&|(])(export\s+)?[A-Z][A-Z0-9_]*(SECRET|TOKEN|PASSWORD|PASSWD|KEY|CREDENTIAL)[A-Z0-9_]*=\S+/,
    "A sensitive variable is set in the line.",
    "អថេរងាយរងគ្រោះត្រូវបានកំណត់ក្នុងបន្ទាត់។",
    "Load it from an env file (set -a; . file; set +a) instead; variables in a crontab are readable with crontab -l and often in /proc.",
    "ផ្ទុកវាពីឯកសារ env (set -a; . file; set +a) ជំនួស៖ អថេរក្នុង crontab អាចអានបានដោយ crontab -l ហើយជារឿយៗក្នុង /proc។",
  ),
  R(
    "inj-eval-var",
    "injection",
    "high",
    /(\b(sh|bash)\s+-c\s+["']?\$|\beval\s+["']?\$|\bxargs\b[^|;]*\b(sh|bash)\s+-c)/,
    "Runs text from a variable or input as a command.",
    "ដំណើរការអត្ថបទពីអថេរ ឬ input ជាពាក្យបញ្ជា។",
    "Never build a command from data: pass values as arguments and quote them.",
    "កុំបង្កើតពាក្យបញ្ជាពីទិន្នន័យ៖ បញ្ជូនតម្លៃជាអាគុយម៉ង់ ហើយដាក់សម្រង់។",
  ),
  R(
    "inj-unquoted",
    "injection",
    "medium",
    /(^|[\s;&|(])(rm|mv|cp|chmod|chown|tar|rsync|scp|cat|cd)\s+[^;&|#]*[^"'\\]\$\{?[A-Za-z_][A-Za-z0-9_]*\}?(\s|\/|$)/,
    "An unquoted variable is used as a file argument.",
    "អថេរគ្មានសម្រង់ត្រូវបានប្រើជាអាគុយម៉ង់ឯកសារ។",
    'Quote it ("$VAR") so spaces and glob characters in the value cannot split or expand.',
    'ដាក់សម្រង់ ("$VAR") ដើម្បីកុំឲ្យចន្លោះ និងតួ glob ក្នុងតម្លៃបំបែក ឬពង្រីក។',
  ),
  R(
    "inj-wildcard",
    "injection",
    "medium",
    /(^|[\s;&|(])(tar|rsync|chown|chmod|zip|cp|mv)\b[^;&|#]*\s\*(\s|$)/,
    "A bare * is passed to a tool that reads options.",
    "* ឥតសម្រង់ត្រូវបានបញ្ជូនទៅឧបករណ៍ដែលអានជម្រើស។",
    "Use ./* or -- before the names; a file called --checkpoint-action=... can otherwise become an option.",
    "ប្រើ ./* ឬ -- មុនឈ្មោះ៖ ឯកសារឈ្មោះ --checkpoint-action=... អាចក្លាយជាជម្រើស។",
  ),
  R(
    "inj-xargs",
    "injection",
    "medium",
    /\bfind\b[^|;]*\|\s*xargs\b(?![^|;]*(-0|-d))/,
    "find | xargs without -print0 / -0.",
    "find | xargs គ្មាន -print0 / -0។",
    "Use find -print0 | xargs -0, or find -exec ... +.",
    "ប្រើ find -print0 | xargs -0 ឬ find -exec ... +។",
  ),
  R(
    "inj-subst",
    "injection",
    "medium",
    /\$\(\s*(cat|curl|wget|head|tail)\s[^)]*\)\s*(\||;|&|$)/,
    "Command output is substituted unquoted into the line.",
    "លទ្ធផលពាក្យបញ្ជាត្រូវបានជំនួសដោយគ្មានសម្រង់ក្នុងបន្ទាត់។",
    "Quote the substitution and validate the content before use.",
    "ដាក់សម្រង់ការជំនួស ហើយផ្ទៀងផ្ទាត់មាតិកាមុនប្រើ។",
  ),
  R(
    "rel-dot",
    "relative",
    "medium",
    /(^|[\s;&|(])(\.\/|\.\.\/)[^\s;&|]+/,
    "Runs a program by a relative path (./ or ../).",
    "ដំណើរការកម្មវិធីតាមផ្លូវទាក់ទង (./ ឬ ../)។",
    "cron starts in the user's home directory: use absolute paths.",
    "cron ចាប់ផ្តើមក្នុងថតផ្ទះរបស់អ្នកប្រើ៖ ប្រើផ្លូវដាច់ខាត។",
  ),
  R(
    "rel-tilde",
    "relative",
    "low",
    /(^|[\s;&|(=])~\/\S+/,
    "Uses ~ for the home directory.",
    "ប្រើ ~ សម្រាប់ថតផ្ទះ។",
    "~ is expanded by the shell, which can differ under cron: use $HOME or the absolute path.",
    "~ ត្រូវបានពង្រីកដោយ shell ដែលអាចខុសក្នុង cron៖ ប្រើ $HOME ឬផ្លូវដាច់ខាត។",
  ),
];

// not a pattern of the command: in a system crontab the user column itself says the job runs as root
const ROOT_ENTRY = R(
  "root-entry",
  "privilege",
  "low",
  /(?!)/,
  "Runs as root in a system crontab.",
  "ដំណើរការជា root ក្នុង crontab ប្រព័ន្ធ។",
  "Check whether a dedicated unprivileged user could run this job.",
  "ពិនិត្យថាអ្នកប្រើពិសេសដែលគ្មានសិទ្ធិខ្ពស់អាចដំណើរការការងារនេះបានឬទេ។",
);

export const sevRank: Record<Sev, number> = { high: 0, medium: 1, low: 2 };

/** Replaces the value of everything that looks like a secret, so no output ever repeats it. */
export function maskLine(s: string): string {
  return s
    .replace(/([a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:)[^\s/@]+@/gi, "$1***@")
    .replace(
      /((?:pass(?:word|wd)?|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credential)s?\s*[=:]\s*['"]?)[^\s'"]+/gi,
      "$1***",
    )
    .replace(/\b(AKIA|ASIA)[0-9A-Z]{16}\b/g, "$1****************")
    .replace(/\b(ghp_|github_pat_|xox[baprs]-|glpat-|sk-)[A-Za-z0-9_-]{6,}/g, "$1***")
    .replace(/(authorization:\s*(?:bearer|basic)\s+)\S+/gi, "$1***")
    .replace(/(x-api-key:\s*)\S+/gi, "$1***")
    .replace(/(\s-p)[^\s-]\S*/g, "$1***")
    .replace(/(sshpass\s+-p\s*['"]?)[^\s'"]+/g, "$1***")
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*/g, "-----BEGIN PRIVATE KEY----- ***")
    .slice(0, 220);
}

export interface Hit {
  line: number;
  rule: SecRule;
  evidence: string;
  user?: string;
}

export interface Scan {
  hits: Hit[];
  jobs: number;
  scanned: number;
  entries: Entry[];
}

/** Scans crontab text or plain script text (every non-comment line is a unit). */
export function scan(text: string, cats: readonly Cat[], system: boolean): Scan {
  lines(text, 100_000);
  const file = parseCrontab(text.slice(0, 5_000_000), system);
  const hits: Hit[] = [];
  let scanned = 0;
  let jobs = 0;
  for (const e of file.entries) {
    let unit = "";
    if (e.kind === "job") {
      jobs += 1;
      unit = `${e.command ?? ""}`;
    } else if (e.kind === "var") unit = e.raw;
    else if (e.kind === "invalid" || e.kind === "disabled") unit = e.kind === "invalid" ? e.raw : "";
    else continue;
    if (!unit.trim() || unit.length > 4000) continue;
    scanned += 1;
    if (system && e.kind === "job" && e.user === "root" && cats.includes("privilege"))
      hits.push({ line: e.line, rule: ROOT_ENTRY, evidence: maskLine(e.raw.trim()), user: e.user });
    for (const r of RULES) {
      if (!cats.includes(r.cat)) continue;
      if (r.re.test(unit)) hits.push({ line: e.line, rule: r, evidence: maskLine(e.raw.trim()), user: e.user });
    }
  }
  return { hits, jobs, scanned, entries: file.entries };
}

/** Rows for the PATH analysis (var entries named PATH). */
export function pathProblems(value: string): { entry: string; why: Pair }[] {
  const out: { entry: string; why: Pair }[] = [];
  const parts = value.split(":");
  parts.forEach((p, i) => {
    if (p === "")
      out.push({
        entry: i === 0 ? "(leading :)" : i === parts.length - 1 ? "(trailing :)" : "(empty ::)",
        why: ["An empty PATH entry means the current directory.", "ធាតុ PATH ទទេមានន័យថាថតបច្ចុប្បន្ន។"],
      });
    else if (p === ".")
      out.push({
        entry: ".",
        why: [
          "The current directory is searched first or last: a planted file there runs as the job.",
          "ថតបច្ចុប្បន្នត្រូវបានស្វែងរក៖ ឯកសារដែលដាក់ទីនោះដំណើរការជាការងារ។",
        ],
      });
    else if (!p.startsWith("/"))
      out.push({ entry: p, why: ["A relative PATH entry depends on the working directory.", "ធាតុ PATH ទាក់ទងអាស្រ័យលើថតការងារ។"] });
    else if (/^\/(tmp|var\/tmp|dev\/shm)(\/|$)/.test(p))
      out.push({
        entry: p,
        why: [
          "A world-writable directory in PATH lets any user plant a command.",
          "ថតដែលអ្នកណាក៏សរសេរបានក្នុង PATH អនុញ្ញាតឲ្យអ្នកប្រើណាក៏ដាក់ពាក្យបញ្ជាបាន។",
        ],
      });
    else if (p.startsWith("/home/") || p.startsWith("/Users/") || p.includes("~"))
      out.push({
        entry: p,
        why: [
          "A user-writable directory in PATH of a privileged job lets that user take over the job.",
          "ថតដែលអ្នកប្រើសរសេរបានក្នុង PATH នៃការងារមានសិទ្ធិ អនុញ្ញាតឲ្យអ្នកប្រើនោះគ្រប់គ្រងការងារ។",
        ],
      });
  });
  return out;
}

export interface LsRow {
  line: number;
  mode: string;
  octal: string;
  owner: string;
  group: string;
  path: string;
  type: string;
  raw: string;
}

/** Parses `ls -l` output (also `ls -ld`), `stat -c '%A %U %G %n'` style lines are accepted when they have 4+ fields with a mode first. */
export function parseLs(text: string): LsRow[] {
  const rows: LsRow[] = [];
  lines(text, 100_000).forEach((raw, i) => {
    const m =
      /^([-dlbcps][-rwxsStT]{9})[.+@]?\s+(?:\d+\s+)?(\S+)\s+(\S+)\s+(?:\S+\s+(?:\w{3}\s+\d+\s+[\d:]+|\d{4}-\d\d-\d\d\s+[\d:]+)\s+)?(\/?\S.*)$/.exec(
        raw.trim(),
      );
    if (!m) return;
    const mode = m[1].slice(1);
    let n = 0;
    for (let k = 0; k < 9; k += 3) {
      const t = mode.slice(k, k + 3);
      n = n * 8 + (t[0] === "r" ? 4 : 0) + (t[1] === "w" ? 2 : 0) + (/[xst]/i.test(t[2]) && t[2] !== "S" && t[2] !== "T" ? 1 : 0);
    }
    const special =
      (mode[2] === "s" || mode[2] === "S" ? 4 : 0) +
      (mode[5] === "s" || mode[5] === "S" ? 2 : 0) +
      (mode[8] === "t" || mode[8] === "T" ? 1 : 0);
    rows.push({
      line: i + 1,
      mode: m[1],
      octal: `${special || ""}${n.toString(8).padStart(3, "0")}`,
      owner: m[2],
      group: m[3],
      path: m[4].trim(),
      type: m[1][0],
      raw: raw.trim().slice(0, 200),
    });
  });
  return rows;
}
