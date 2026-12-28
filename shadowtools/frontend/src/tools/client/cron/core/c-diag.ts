/* Pattern rules for the troubleshooting analyzers. A rule that matches gives a POSSIBLE cause with the line that matched; nothing is
 * claimed as certain and nothing is executed. Evidence lines are masked with maskLine before they are shown. */
import { lines, type Pair } from "./c-kit";
import { maskLine } from "./c-sec";

export type Topic =
  | "general"
  | "syntax"
  | "notrun"
  | "service"
  | "perm"
  | "env"
  | "path"
  | "shell"
  | "notfound"
  | "cmdnf"
  | "cwd"
  | "mode"
  | "user"
  | "tz"
  | "dst"
  | "dup"
  | "timeout"
  | "lock"
  | "logging"
  | "mail"
  | "docker"
  | "selinux"
  | "k8s"
  | "spring"
  | "quartz";

export interface DiagRule {
  id: string;
  topics: readonly Topic[];
  re: RegExp;
  cause: Pair;
  check: Pair;
}

const D = (id: string, topics: Topic[], re: RegExp, ce: string, ck: string, he: string, hk: string): DiagRule => ({
  id,
  topics,
  re,
  cause: [ce, ck],
  check: [he, hk],
});

export const RULES: DiagRule[] = [
  // syntax
  D(
    "bad-field",
    ["syntax", "general"],
    /\bBAD (MINUTE|HOUR|DAY|MONTH|DAYOFWEEK|COMMAND|USERNAME)\b|bad (minute|hour|day-of-month|month|day-of-week|command|username)|errors? in crontab file/i,
    "cron rejected a schedule field or the command of a line.",
    "cron បដិសេធវាលកាលវិភាគ ឬពាក្យបញ្ជានៃបន្ទាត់មួយ។",
    "Check the five fields (ranges, steps, names) and, in /etc/crontab or /etc/cron.d, the user column.",
    "ពិនិត្យវាលទាំងប្រាំ (ជួរ ជំហាន ឈ្មោះ) ហើយក្នុង /etc/crontab ឬ /etc/cron.d ជួរអ្នកប្រើ។",
  ),
  D(
    "percent",
    ["syntax", "general", "shell"],
    /unexpected EOF while looking for matching|premature EOF|syntax error: unexpected end of file|unexpected EOF/i,
    "An unescaped % in the command was turned into a newline by cron, cutting the command in two.",
    "តួ % ដែលមិនបាន escape ក្នុងពាក្យបញ្ជាត្រូវបាន cron បម្លែងទៅជាបន្ទាត់ថ្មី ដែលកាត់ពាក្យបញ្ជាជាពីរ។",
    "Escape every % as \\% (typical with date +%F), or move the command into a script.",
    "escape គ្រប់ % ជា \\% (ជាទូទៅជាមួយ date +%F) ឬផ្លាស់ពាក្យបញ្ជាទៅក្នុងស្គ្រីប។",
  ),
  D(
    "no-newline",
    ["syntax", "notrun", "general"],
    /missing newline|no newline at end|incomplete last line/i,
    "The last crontab line has no newline, so some cron versions ignore it.",
    "បន្ទាត់ crontab ចុងក្រោយគ្មានបន្ទាត់ថ្មី ដូច្នេះ cron ខ្លះមិនអើពើវា។",
    "Add a final newline (open with crontab -e and save, or printf '\\n' >> file).",
    "បន្ថែមបន្ទាត់ថ្មីចុងក្រោយ (បើកដោយ crontab -e ហើយរក្សាទុក ឬ printf '\\n' >> file)។",
  ),
  D(
    "crlf",
    ["syntax", "shell", "general"],
    /\r|\^M|bad interpreter: No such file or directory|\/bin\/bash\^M/,
    "Windows line endings (CRLF) may be present: Linux treats the carriage return as part of the text.",
    "ប្រហែលជាមានចុងបន្ទាត់បែប Windows (CRLF)៖ Linux ចាត់ទុកតួ carriage return ជាផ្នែកនៃអត្ថបទ។",
    "Convert with dos2unix or sed -i 's/\\r$//' on the crontab and the scripts.",
    "បម្លែងដោយ dos2unix ឬ sed -i 's/\\r$//' លើ crontab និងស្គ្រីប។",
  ),
  // not running / access
  D(
    "not-allowed",
    ["notrun", "perm", "user", "general"],
    /not allowed to use this program|cron\.deny|cron\.allow|you \(\S+\) are not allowed|\(\S+\) (NOT ALLOWED|AUTH \(crontab command not allowed\))/i,
    "The user is blocked by /etc/cron.allow or /etc/cron.deny.",
    "អ្នកប្រើត្រូវបានរារាំងដោយ /etc/cron.allow ឬ /etc/cron.deny។",
    "Look at both files (if cron.allow exists only listed users may use cron) and add or remove the user.",
    "មើលឯកសារទាំងពីរ (បើមាន cron.allow មានតែអ្នកប្រើដែលបានរាយប្រើ cron បាន) ហើយបន្ថែម ឬដកអ្នកប្រើ។",
  ),
  D(
    "no-crontab",
    ["notrun", "general"],
    /no crontab for|crontab: no crontab/i,
    "The user has no crontab installed.",
    "អ្នកប្រើមិនមាន crontab ដែលបានដំឡើងទេ។",
    "Install it with crontab file (or crontab -e) as the right user; check you are not editing another user's.",
    "ដំឡើងដោយ crontab file (ឬ crontab -e) ជាអ្នកប្រើត្រឹមត្រូវ៖ ពិនិត្យថាអ្នកមិនកំពុងកែរបស់អ្នកដទៃ។",
  ),
  D(
    "reload",
    ["notrun", "general"],
    /\(\S+\) (RELOAD|REPLACE|BEGIN EDIT|END EDIT)/,
    "cron logged an edit or reload of a crontab (an informational line).",
    "cron បានកត់ត្រាការកែ ឬ reload crontab (បន្ទាត់ព័ត៌មាន)។",
    "Compare its time with the time the job should have run: a crontab replaced a moment before the run may have dropped the entry.",
    "ប្រៀបធៀបពេលរបស់វាជាមួយពេលដែលការងារគួរដំណើរការ៖ crontab ដែលត្រូវបានជំនួសមួយភ្លែតមុនការដំណើរការអាចបានលុបធាតុ។",
  ),
  D(
    "system-column",
    ["notrun", "user", "syntax"],
    /\(\*system\*\)|ERROR \(Syntax error, this crontab file will be ignored\)|this crontab file will be ignored/i,
    "The whole crontab file is ignored (often a syntax error or a missing user column in /etc/cron.d).",
    "ឯកសារ crontab ទាំងមូលត្រូវបានមិនអើពើ (ជារឿយៗកំហុសវាក្យសម្ព័ន្ធ ឬខ្វះជួរអ្នកប្រើក្នុង /etc/cron.d)។",
    "Files in /etc/cron.d need the user column and a trailing newline; check the dot in file names (names with a dot are skipped on Debian).",
    "ឯកសារក្នុង /etc/cron.d ត្រូវការជួរអ្នកប្រើ និងបន្ទាត់ថ្មីចុងក្រោយ៖ ពិនិត្យចំណុចក្នុងឈ្មោះឯកសារ (ឈ្មោះមានចំណុចត្រូវបានរំលងលើ Debian)។",
  ),
  D(
    "run-parts-name",
    ["notrun"],
    /run-parts|\.dpkg-(old|dist|new)|\.rpmsave|\.rpmnew/i,
    "run-parts skips names with a dot or an extension (cron.daily scripts must be plain names, executable).",
    "run-parts រំលងឈ្មោះដែលមានចំណុច ឬកន្ទុយ (ស្គ្រីប cron.daily ត្រូវតែជាឈ្មោះធម្មតា និងអាចប្រតិបត្តិ)។",
    "Test with run-parts --test /etc/cron.daily and rename or chmod +x.",
    "សាកល្បងដោយ run-parts --test /etc/cron.daily ហើយប្តូរឈ្មោះ ឬ chmod +x។",
  ),
  // service
  D(
    "svc-down",
    ["service", "notrun", "general"],
    /Active: (inactive|failed)|cron(d)?\.service: (Failed|Main process exited)|Unit (cron|crond)\.service (not found|could not be found)|Failed to start .*cron|could not be found/i,
    "The cron service is stopped, failed or not installed.",
    "សេវា cron ត្រូវបានបញ្ឈប់ បរាជ័យ ឬមិនបានដំឡើង។",
    "systemctl status cron (Debian) or crond (RHEL); journalctl -u cron -e; install cron/cronie if the unit does not exist.",
    "systemctl status cron (Debian) ឬ crond (RHEL); journalctl -u cron -e; ដំឡើង cron/cronie បើគ្មានឯកតា។",
  ),
  D(
    "svc-lock",
    ["service", "lock"],
    /can't lock .*crond?\.pid|already running|cron: can't open or create \/var\/run\/crond\.pid|otherpid may be/i,
    "Another cron daemon or a stale PID file blocks the service.",
    "daemon cron ផ្សេង ឬឯកសារ PID ចាស់រារាំងសេវា។",
    "pgrep -a cron; stop the duplicate; remove a stale /var/run/crond.pid only if no process owns it.",
    "pgrep -a cron; បញ្ឈប់ស្ទួន; លុប /var/run/crond.pid ចាស់តែពេលគ្មានដំណើរការជាម្ចាស់។",
  ),
  D(
    "svc-running",
    ["service"],
    /Active: active \(running\)/,
    "The cron service shows as running (so the daemon itself is probably not the problem).",
    "សេវា cron បង្ហាញថាកំពុងដំណើរការ (ដូច្នេះ daemon ខ្លួនឯងប្រហែលមិនមែនជាបញ្ហាទេ)។",
    "Look at the crontab, the user and the job's own output instead.",
    "មើល crontab អ្នកប្រើ និងលទ្ធផលរបស់ការងារជំនួស។",
  ),
  // permission
  D(
    "perm-denied",
    ["perm", "general"],
    /permission denied|operation not permitted|EACCES|EPERM|access denied/i,
    "A file, directory or device is not accessible to the user the job runs as.",
    "ឯកសារ ថត ឬឧបករណ៍មួយមិនអាចចូលដល់ដោយអ្នកប្រើដែលការងារដំណើរការជា។",
    "Run id and namei -l /path as that user; check execute bit, owner, mounts (noexec) and SELinux.",
    "ដំណើរការ id និង namei -l /path ជាអ្នកប្រើនោះ៖ ពិនិត្យប៊ីត execute ម្ចាស់ mount (noexec) និង SELinux។",
  ),
  D(
    "sudo-tty",
    ["perm", "general"],
    /sudo: (no tty present|a terminal is required|a password is required|sorry, you must have a tty)/i,
    "sudo wants a terminal or a password, which cron cannot give.",
    "sudo ចង់បាន terminal ឬពាក្យសម្ងាត់ ដែល cron មិនអាចផ្តល់។",
    "Use the right user's crontab or a NOPASSWD rule for the exact command; avoid requiretty.",
    "ប្រើ crontab របស់អ្នកប្រើត្រឹមត្រូវ ឬច្បាប់ NOPASSWD សម្រាប់ពាក្យបញ្ជាពិតប្រាកដ៖ ជៀសវាង requiretty។",
  ),
  D(
    "noexec",
    ["perm", "notfound"],
    /noexec|cannot execute binary file|Exec format error|bad interpreter/i,
    "The file is not executable here (mode, noexec mount, wrong architecture or shebang).",
    "ឯកសារមិនអាចប្រតិបត្តិនៅទីនេះ (mode mount noexec ស្ថាបត្យកម្មខុស ឬ shebang)។",
    "chmod +x, check mount options of the directory and the first line of the script.",
    "chmod +x ពិនិត្យជម្រើស mount របស់ថត និងបន្ទាត់ទីមួយនៃស្គ្រីប។",
  ),
  // environment
  D(
    "unbound",
    ["env", "shell", "general"],
    /unbound variable|parameter (null or )?not set|is not set|missing required (env|environment)|KeyError: ['"][A-Z_]+['"]|environment variable .* (not|is not) (set|defined)/i,
    "A variable the job needs is not set in cron's minimal environment.",
    "អថេរដែលការងារត្រូវការមិនត្រូវបានកំណត់ក្នុងបរិស្ថានតិចតួចរបស់ cron។",
    "Set it at the top of the crontab or load an env file in the script; cron does not read ~/.profile or ~/.bashrc.",
    "កំណត់វានៅខាងលើ crontab ឬផ្ទុកឯកសារ env ក្នុងស្គ្រីប៖ cron មិនអាន ~/.profile ឬ ~/.bashrc ទេ។",
  ),
  D(
    "home-user",
    ["env"],
    /\$(HOME|USER|LOGNAME)\b.*(empty|not set|unbound)|HOME: unbound|cannot determine home|No such file or directory: ''?/i,
    "HOME, USER or LOGNAME may not be what the script expects.",
    "HOME USER ឬ LOGNAME ប្រហែលមិនដូចអ្វីដែលស្គ្រីបរំពឹងទេ។",
    "cron sets HOME, LOGNAME and SHELL from the passwd entry; print env > /tmp/cron-env from a test job to compare.",
    "cron កំណត់ HOME LOGNAME និង SHELL ពី passwd៖ បោះពុម្ព env > /tmp/cron-env ពីការងារសាកល្បងដើម្បីប្រៀបធៀប។",
  ),
  D(
    "locale",
    ["env"],
    /locale|LC_ALL|LANG=|invalid or unsupported locale|UnicodeEncodeError|codec can't encode/i,
    "The locale differs under cron (often C/POSIX), breaking text encoding or sorting.",
    "locale ខុសក្នុង cron (ជារឿយៗ C/POSIX) ធ្វើឲ្យការអ៊ិនកូដអត្ថបទ ឬការតម្រៀបខូច។",
    "Set LANG=C.UTF-8 (or your locale) in the crontab.",
    "កំណត់ LANG=C.UTF-8 (ឬ locale របស់អ្នក) ក្នុង crontab។",
  ),
  // path / command not found
  D(
    "cmd-notfound",
    ["path", "cmdnf", "general", "notfound"],
    /command not found|exit (status|code) 127|: not found$|which: no \S+ in|Unable to find executable|executable file not found/i,
    "A program was not found on cron's short PATH (usually /usr/bin:/bin).",
    "រកមិនឃើញកម្មវិធីលើ PATH ខ្លីរបស់ cron (ជាធម្មតា /usr/bin:/bin)។",
    "Use the absolute path (command -v tool) or set PATH at the top of the crontab; nvm, pyenv and /usr/local/bin are typical misses.",
    "ប្រើផ្លូវដាច់ខាត (command -v tool) ឬកំណត់ PATH នៅខាងលើ crontab៖ nvm pyenv និង /usr/local/bin ជាកន្លែងខកខានទូទៅ។",
  ),
  D(
    "env-shebang",
    ["path", "cmdnf"],
    /env: .*: No such file or directory|\/usr\/bin\/env: .*(not found|No such)/,
    "The interpreter named in the script's #!/usr/bin/env line is not on PATH.",
    "ឧបករណ៍បកប្រែដែលមានឈ្មោះក្នុងបន្ទាត់ #!/usr/bin/env នៃស្គ្រីបមិនមានលើ PATH។",
    "Use an absolute interpreter in the shebang or set PATH.",
    "ប្រើឧបករណ៍បកប្រែដាច់ខាតក្នុង shebang ឬកំណត់ PATH។",
  ),
  D(
    "path-bare",
    ["path"],
    /\(\/usr\/bin:\/bin\)|PATH=\/usr\/bin:\/bin/,
    "The PATH shown is cron's default: no /usr/local/bin, no /sbin.",
    "PATH ដែលបង្ហាញគឺលំនាំដើមរបស់ cron៖ គ្មាន /usr/local/bin គ្មាន /sbin។",
    "Add PATH=... in the crontab with every directory the job needs.",
    "បន្ថែម PATH=... ក្នុង crontab ជាមួយគ្រប់ថតដែលការងារត្រូវការ។",
  ),
  // shell
  D(
    "bashism",
    ["shell", "general"],
    /Bad substitution|\[\[: not found|source: not found|Syntax error: "\(" unexpected|declare: not found|set: Illegal option -o pipefail|local: not in a function|: not found.*\[\[|\(\( *: not found|Illegal option -o/,
    "A bash-only feature ran under /bin/sh (dash): cron uses /bin/sh unless SHELL is set.",
    "លក្ខណៈពិសេសរបស់ bash តែប៉ុណ្ណោះបានដំណើរការក្រោម /bin/sh (dash)៖ cron ប្រើ /bin/sh លុះត្រាតែកំណត់ SHELL។",
    "Set SHELL=/bin/bash in the crontab, or start the script with #!/usr/bin/env bash and run it by path.",
    "កំណត់ SHELL=/bin/bash ក្នុង crontab ឬចាប់ផ្តើមស្គ្រីបដោយ #!/usr/bin/env bash ហើយដំណើរការតាមផ្លូវ។",
  ),
  D(
    "tty",
    ["shell", "env", "docker"],
    /not a tty|the input device is not a TTY|stdin: is not a tty|Inappropriate ioctl for device|TERM environment variable not set|Error opening terminal/i,
    "The command expects a terminal and cron has none.",
    "ពាក្យបញ្ជារំពឹងបាន terminal ហើយ cron គ្មាន។",
    "Remove -t/-i (docker run -it), set TERM, or pass -T / --batch / -y options.",
    "ដក -t/-i (docker run -it) កំណត់ TERM ឬបញ្ជូនជម្រើស -T / --batch / -y។",
  ),
  // file / cwd
  D(
    "nofile",
    ["notfound", "cwd", "general"],
    /No such file or directory|cannot (open|access|stat) '?[^']*'?: No such file|ENOENT|FileNotFoundError|can't open file|Could not open input file/i,
    "A file or directory does not exist at that path (for this user, at this time).",
    "ឯកសារ ឬថតមិនមាននៅផ្លូវនោះ (សម្រាប់អ្នកប្រើនេះ នៅពេលនេះ)។",
    "Print pwd and ls -l in a test job; check typos, a relative path, an unmounted disk and the user's home.",
    "បោះពុម្ព pwd និង ls -l ក្នុងការងារសាកល្បង៖ ពិនិត្យអក្ខរាវិរុទ្ធ ផ្លូវទាក់ទង ថាសមិនបាន mount និងផ្ទះរបស់អ្នកប្រើ។",
  ),
  D(
    "cwd-relative",
    ["cwd", "notfound"],
    /not a git repository|Cannot find module|Could not open input file: artisan|can't open file '[^/][^']*'|Gemfile not found|manage\.py|package\.json|No such file or directory: '\.\/|can't cd to/i,
    "The job relies on the current directory; cron starts in the user's home.",
    "ការងារពឹងលើថតបច្ចុប្បន្ន៖ cron ចាប់ផ្តើមក្នុងថតផ្ទះរបស់អ្នកប្រើ។",
    "Start the command with cd /absolute/dir && ... or use absolute paths and --directory options.",
    "ចាប់ផ្តើមពាក្យបញ្ជាដោយ cd /absolute/dir && ... ឬប្រើផ្លូវដាច់ខាត និងជម្រើស --directory។",
  ),
  // file mode
  D(
    "bad-mode",
    ["mode", "notrun", "general"],
    /WRONG FILE MODE|BAD FILE MODE|INSECURE MODE|NUMBER OF HARD LINKS EXCEEDS 1|bad mode|insecure (mode|file)/i,
    "cron refuses the crontab file because of its mode, owner or hard links.",
    "cron បដិសេធឯកសារ crontab ដោយសារ mode ម្ចាស់ ឬ hard link របស់វា។",
    "Files in /etc/cron.d must be owned by root, mode 0644 (not group/other writable), with one hard link; user crontabs 0600.",
    "ឯកសារក្នុង /etc/cron.d ត្រូវតែម្ចាស់ root mode 0644 (ក្រុម/អ្នកដទៃសរសេរមិនបាន) មាន hard link មួយ៖ crontab អ្នកប្រើ 0600។",
  ),
  // user
  D(
    "bad-user",
    ["user", "notrun", "general"],
    /getpwnam\(\) failed|bad username|unknown user|user '?\S+'? does not exist|ORPHAN|not in passwd|\(\S+\) ERROR \(getpwnam/i,
    "The user of the crontab or of the user column does not exist (or its account is locked or has no valid shell).",
    "អ្នកប្រើនៃ crontab ឬនៃជួរអ្នកប្រើមិនមាន (ឬគណនីត្រូវបានចាក់សោ ឬគ្មាន shell ត្រឹមត្រូវ)។",
    "getent passwd user; check the shell is listed in /etc/shells and that PAM account rules allow cron (pam_access, pam_nologin).",
    "getent passwd user៖ ពិនិត្យថា shell ត្រូវបានរាយក្នុង /etc/shells ហើយច្បាប់គណនី PAM អនុញ្ញាត cron (pam_access, pam_nologin)។",
  ),
  D(
    "pam",
    ["user", "notrun"],
    /pam_(access|nologin|limits|unix)|Authentication failure|account expired|Account locked|nologin/i,
    "PAM refused the account for the cron session.",
    "PAM បដិសេធគណនីសម្រាប់ session របស់ cron។",
    "Check /etc/pam.d/cron (or crond), /etc/security/access.conf and the account expiry (chage -l user).",
    "ពិនិត្យ /etc/pam.d/cron (ឬ crond) /etc/security/access.conf និងការផុតកំណត់គណនី (chage -l user)។",
  ),
  // time zone / dst
  D(
    "tz-text",
    ["tz", "dst", "general"],
    /time ?zone|CRON_TZ|\bTZ=|zoneinfo|tzdata|Unknown or invalid time zone|UnknownTimeZone|Etc\/UTC/i,
    "A time zone appears in the text: schedule time and host time may differ.",
    "ល្វែងម៉ោងលេចក្នុងអត្ថបទ៖ ម៉ោងកាលវិភាគ និងម៉ោងម៉ាស៊ីនអាចខុសគ្នា។",
    "Compare date, timedatectl and the CRON_TZ / spec.timeZone of the scheduler; cron daemons differ in how they handle a zone change.",
    "ប្រៀបធៀប date timedatectl និង CRON_TZ / spec.timeZone របស់កម្មវិធីកំណត់ពេល៖ daemon cron ខុសគ្នាក្នុងរបៀបដោះស្រាយការប្តូរល្វែងម៉ោង។",
  ),
  D(
    "tz-utc",
    ["tz"],
    /\bUTC\b|\+0000|Z\s/,
    "Times in the text are UTC: a local schedule will look shifted by the zone offset.",
    "ពេលក្នុងអត្ថបទជា UTC៖ កាលវិភាគមូលដ្ឋាននឹងមើលទៅផ្លាស់ទីដោយ offset ល្វែងម៉ោង។",
    "Convert before comparing (the time zone simulator tool can do it).",
    "បម្លែងមុនប្រៀបធៀប (ឧបករណ៍ក្លែងធ្វើល្វែងម៉ោងអាចធ្វើបាន)។",
  ),
  D(
    "dst-text",
    ["dst", "tz", "general"],
    /daylight|\bDST\b|spring forward|fall back|clock (change|was set|jumped)|time (jump|moved|went backward)|time change/i,
    "A clock change (daylight saving or a time sync) is mentioned.",
    "ការប្តូរនាឡិកា (ម៉ោងរដូវក្តៅ ឬការធ្វើសមកាលកម្មម៉ោង) ត្រូវបានលើកឡើង។",
    "Vixie cron adjusts for small changes (under 3 hours) but not all daemons do; avoid 01:00-03:59 local for critical jobs or run the host in UTC.",
    "Vixie cron កែសម្រួលសម្រាប់ការផ្លាស់ប្តូរតូច (ក្រោម 3 ម៉ោង) ប៉ុន្តែមិនមែនគ្រប់ daemon ទេ៖ ជៀសវាង 01:00-03:59 មូលដ្ឋានសម្រាប់ការងារសំខាន់ ឬដំណើរការម៉ាស៊ីនក្នុង UTC។",
  ),
  D(
    "ntp",
    ["dst", "tz", "dup"],
    /ntp|chrony|time sync|timesyncd|clock skew|clock drift|jumped/i,
    "Clock synchronisation is involved: a big step can skip or repeat runs.",
    "ការធ្វើសមកាលកម្មនាឡិកាពាក់ព័ន្ធ៖ ជំហានធំអាចរំលង ឬធ្វើម្តងទៀតការដំណើរការ។",
    "Check chronyc tracking / timedatectl; slewing is gentler than stepping.",
    "ពិនិត្យ chronyc tracking / timedatectl៖ slewing ទន់ជាង stepping។",
  ),
  // duplicates
  D(
    "two-crontabs",
    ["dup", "general"],
    /\/etc\/cron\.d|\/etc\/crontab|crontab -l|cron\.hourly|cron\.daily/i,
    "The same job may be defined in more than one place (user crontab, /etc/crontab, /etc/cron.d, cron.daily).",
    "ការងារដូចគ្នាអាចត្រូវបានកំណត់ក្នុងកន្លែងច្រើន (crontab អ្នកប្រើ /etc/crontab /etc/cron.d cron.daily)។",
    "grep -r the script name in /etc/cron* and /var/spool/cron, and on every host if several share the task.",
    "grep -r ឈ្មោះស្គ្រីបក្នុង /etc/cron* និង /var/spool/cron ហើយលើគ្រប់ម៉ាស៊ីនបើច្រើនចែករំលែកភារកិច្ច។",
  ),
  D(
    "multi-host",
    ["dup", "lock"],
    /replica|multiple (hosts|instances|nodes)|load balanc|scaled|autoscal|\binstance\b.*\binstance\b/i,
    "Several instances may run the same schedule.",
    "instance ច្រើនអាចដំណើរការកាលវិភាគដូចគ្នា។",
    "Use a distributed lock (ShedLock, Redis, database) or run the scheduler on one node.",
    "ប្រើសោចែកចាយ (ShedLock, Redis, មូលដ្ឋានទិន្នន័យ) ឬដំណើរការកម្មវិធីកំណត់ពេលលើ node មួយ។",
  ),
  // timeout
  D(
    "timeout-text",
    ["timeout", "general"],
    /timed out|time ?out|ETIMEDOUT|Connection timed out|deadline exceeded|DeadlineExceeded|exit (status|code) 124|Terminated$|Killed$|activeDeadlineSeconds|Read timed out/i,
    "Something took longer than a limit (network, command or scheduler).",
    "មានអ្វីមួយចំណាយពេលយូរជាងដែនកំណត់ (បណ្តាញ ពាក្យបញ្ជា ឬកម្មវិធីកំណត់ពេល)។",
    "Find which timeout fired (curl --max-time, timeout, activeDeadlineSeconds, systemd RuntimeMaxSec) and compare it with the measured run time.",
    "រកថាតើ timeout ណាដំណើរការ (curl --max-time, timeout, activeDeadlineSeconds, systemd RuntimeMaxSec) ហើយប្រៀបធៀបជាមួយពេលដំណើរការដែលបានវាស់។",
  ),
  D(
    "oom",
    ["timeout", "docker", "k8s", "general"],
    /Out of memory|oom-kill|OOMKilled|Killed process|exit (status|code) 137|Cannot allocate memory|MemoryError/i,
    "The process was killed for memory (out-of-memory killer, exit 137).",
    "ដំណើរការត្រូវបានសម្លាប់ដោយសារអង្គចងចាំ (out-of-memory killer exit 137)។",
    "dmesg -T | grep -i kill; raise the limit or reduce the job's memory use.",
    "dmesg -T | grep -i kill; បង្កើនដែនកំណត់ ឬកាត់បន្ថយការប្រើអង្គចងចាំរបស់ការងារ។",
  ),
  // lock
  D(
    "lock-held",
    ["lock", "general"],
    /another instance|already running|lock(file| file)? (exists|held)|Unable to acquire lock|could not (acquire|obtain) (the )?lock|Resource temporarily unavailable|flock:.*failed|stale lock|previous run is still active|LockException|Cannot lock/i,
    "A lock is held, so this run did not start (or waited).",
    "សោត្រូវបានកាន់ ដូច្នេះការដំណើរការនេះមិនចាប់ផ្តើម (ឬរង់ចាំ)។",
    "Check whether the holder is alive (lsof / pgrep, PID in the lock file); a crashed run can leave a stale lock unless flock is used.",
    "ពិនិត្យថាអ្នកកាន់នៅរស់ (lsof / pgrep PID ក្នុងឯកសារសោ)៖ ការដំណើរការដែលគាំងអាចទុកសោចាស់លុះត្រាតែប្រើ flock។",
  ),
  // logging
  D(
    "disk-full",
    ["logging", "general"],
    /No space left on device|Disk quota exceeded|Read-only file system|ENOSPC|Too many open files|inode/i,
    "The disk, quota or file handles are exhausted, or the file system is read-only.",
    "ថាស កូតា ឬ file handle អស់ ឬប្រព័ន្ធឯកសារសម្រាប់អានតែ។",
    "df -h, df -i, check the log directory and logrotate; a full disk can also stop mail and the cron daemon itself.",
    "df -h, df -i, ពិនិត្យថតកំណត់ហេតុ និង logrotate៖ ថាសពេញក៏អាចបញ្ឈប់សំបុត្រ និង daemon cron ខ្លួនឯង។",
  ),
  D(
    "log-perm",
    ["logging", "perm"],
    /\/var\/log\/\S+.*(Permission denied|Operation not permitted)|cannot create .*\.log|logger: .*(failed|error)|rsyslog|journald/i,
    "The job cannot write its log file (permission or missing directory), or the logging service reports a problem.",
    "ការងារមិនអាចសរសេរឯកសារកំណត់ហេតុរបស់វា (សិទ្ធិ ឬថតបាត់) ឬសេវាកត់ត្រារាយការណ៍បញ្ហា។",
    "Create the file with the right owner beforehand; the redirection is opened by the shell as the job user.",
    "បង្កើតឯកសារជាមួយម្ចាស់ត្រឹមត្រូវជាមុន៖ redirection ត្រូវបានបើកដោយ shell ជាអ្នកប្រើការងារ។",
  ),
  D(
    "no-log",
    ["logging", "general"],
    /> ?\/dev\/null 2>&1|>\/dev\/null/,
    "The job redirects its output to /dev/null, so errors are not recorded anywhere.",
    "ការងារបញ្ជូនលទ្ធផលទៅ /dev/null ដូច្នេះកំហុសមិនត្រូវបានកត់ត្រាកន្លែងណាទេ។",
    "Redirect to a log file (>> file 2>&1) while debugging.",
    "បញ្ជូនទៅឯកសារកំណត់ហេតុ (>> file 2>&1) ពេលបំបាត់កំហុស។",
  ),
  // mail
  D(
    "no-mta",
    ["mail", "logging", "general"],
    /No MTA installed|discarding output|sendmail: not found|mail: command not found|MAILTO|status 0x0001|mailed \d+ bytes of output/i,
    "cron wants to mail the output but there is no working MTA (or mail is addressed oddly).",
    "cron ចង់ផ្ញើលទ្ធផលតាមសំបុត្រ ប៉ុន្តែគ្មាន MTA ដែលដំណើរការ (ឬអាសយដ្ឋានសំបុត្រចម្លែក)។",
    'Install and test an MTA (postfix, msmtp), set MAILTO, or redirect output to a log; MAILTO="" silences mail.',
    'ដំឡើង និងសាកល្បង MTA (postfix, msmtp) កំណត់ MAILTO ឬបញ្ជូនលទ្ធផលទៅកំណត់ហេតុ៖ MAILTO="" បិទសំបុត្រ។',
  ),
  D(
    "smtp",
    ["mail"],
    /Relay access denied|Mail delivery failed|Undelivered Mail|Connection refused.*:25|postfix\/\w+.*(bounced|deferred)|550 |554 |Greylist|SPF|DKIM/i,
    "The MTA could not deliver the message (relay, refused, bounce or reputation).",
    "MTA មិនអាចបញ្ជូនសារ (relay ត្រូវបានបដិសេធ ត្រឡប់ ឬកេរ្តិ៍ឈ្មោះ)។",
    "Read the MTA log (mail.log, journalctl -u postfix); many networks block outgoing port 25: use an authenticated relay.",
    "អានកំណត់ហេតុ MTA (mail.log, journalctl -u postfix)៖ បណ្តាញច្រើនរារាំងច្រក 25 ចេញ៖ ប្រើ relay ដែលមានការផ្ទៀងផ្ទាត់។",
  ),
  // docker
  D(
    "docker-daemon",
    ["docker", "general"],
    /Cannot connect to the Docker daemon|docker: command not found|permission denied while trying to connect to the Docker|docker\.sock/i,
    "The job cannot reach Docker (daemon down, socket permission or docker not on PATH).",
    "ការងារមិនអាចទៅដល់ Docker (daemon ដាច់ សិទ្ធិ socket ឬ docker មិនមានលើ PATH)។",
    "Check systemctl status docker, the user's docker group and use /usr/bin/docker.",
    "ពិនិត្យ systemctl status docker ក្រុម docker របស់អ្នកប្រើ ហើយប្រើ /usr/bin/docker។",
  ),
  D(
    "docker-run",
    ["docker"],
    /OCI runtime exec failed|No such container|Error response from daemon|container .* is not running|exec format error|Conflict\. The container name|is already in use|pull access denied|manifest unknown/i,
    "Docker reported a container, image or name problem.",
    "Docker រាយការណ៍បញ្ហា container រូបភាព ឬឈ្មោះ។",
    "docker ps -a, docker logs; use --rm and unique names; check the image tag and registry login.",
    "docker ps -a, docker logs; ប្រើ --rm និងឈ្មោះមិនស្ទួន៖ ពិនិត្យ tag រូបភាព និងការចូល registry។",
  ),
  // selinux
  D(
    "avc",
    ["selinux", "perm", "general"],
    /avc: +denied|type=AVC|SELinux is preventing|denied +\{ (execute|read|write|open|getattr|name_connect|create)|crond_t|audit2allow|restorecon/i,
    "SELinux denied an action of the cron domain (a denial, not a Unix permission).",
    "SELinux បដិសេធសកម្មភាពរបស់ដែន cron (ការបដិសេធ មិនមែនសិទ្ធិ Unix ទេ)។",
    "ausearch -m avc -ts recent; fix the file context (restorecon, semanage fcontext) or a boolean before writing a custom policy.",
    "ausearch -m avc -ts recent; ជួសជុល file context (restorecon, semanage fcontext) ឬ boolean មុនសរសេរគោលនយោបាយផ្ទាល់ខ្លួន។",
  ),
  D(
    "apparmor",
    ["selinux", "perm"],
    /apparmor=\"DENIED\"|AppArmor|audit: type=1400/i,
    "AppArmor denied an action.",
    "AppArmor បដិសេធសកម្មភាពមួយ។",
    "dmesg | grep -i apparmor; adjust the profile (aa-logprof) in complain mode first.",
    "dmesg | grep -i apparmor; កែប្រវត្តិរូប (aa-logprof) ក្នុងរបៀប complain មុន។",
  ),
  // kubernetes
  D(
    "k8s-image",
    ["k8s", "docker", "general"],
    /ImagePullBackOff|ErrImagePull|ErrImageNeverPull|pull access denied|manifest unknown|Failed to pull image/i,
    "The node could not pull the image (name, tag, registry credentials or network).",
    "node មិនអាចទាញរូបភាព (ឈ្មោះ tag credentials registry ឬបណ្តាញ)។",
    "kubectl describe pod; check the tag, the imagePullSecret and the registry reachability.",
    "kubectl describe pod; ពិនិត្យ tag imagePullSecret និងការទៅដល់ registry។",
  ),
  D(
    "k8s-crash",
    ["k8s", "general"],
    /CrashLoopBackOff|BackoffLimitExceeded|Back-off restarting failed container|Error: |exit code [1-9]/i,
    "The container exits with an error and Kubernetes retried until the backoff limit.",
    "container ចេញដោយកំហុស ហើយ Kubernetes បានព្យាយាមរហូតដល់ដែនកំណត់ backoff។",
    "kubectl logs --previous for the failed pod; check backoffLimit and restartPolicy.",
    "kubectl logs --previous សម្រាប់ pod ដែលបរាជ័យ៖ ពិនិត្យ backoffLimit និង restartPolicy។",
  ),
  D(
    "k8s-missed",
    ["k8s", "dst", "notrun", "general"],
    /Too many missed start time|missed start time|startingDeadlineSeconds|MissingJob|Cannot determine if job needs to be started/i,
    "The CronJob controller counted too many missed schedules (controller down, deadline too short, clock or time zone problem).",
    "controller CronJob រាប់កាលវិភាគដែលខកខានច្រើនពេក (controller ដាច់ ពេលកំណត់ខ្លីពេក បញ្ហានាឡិកា ឬល្វែងម៉ោង)។",
    "Set a sensible startingDeadlineSeconds (above the controller's 10-second check period); more than 100 missed runs stops scheduling.",
    "កំណត់ startingDeadlineSeconds សមហេតុផល (លើសពីរយៈពេលពិនិត្យ 10 វិនាទីរបស់ controller)៖ ការដំណើរការខកខានលើស 100 បញ្ឈប់ការកំណត់ពេល។",
  ),
  D(
    "k8s-concurrency",
    ["k8s", "lock", "dup"],
    /JobAlreadyActive|concurrencyPolicy|Forbid|Replace|Allow|already active|Active: [1-9]/,
    "The concurrency policy decides what happens when the previous Job is still active.",
    "គោលនយោបាយ concurrency សម្រេចអ្វីដែលកើតឡើងពេល Job មុននៅសកម្ម។",
    "Forbid skips, Replace stops the old one, Allow overlaps: check which one you set and how long the Jobs run.",
    "Forbid រំលង Replace បញ្ឈប់ចាស់ Allow ជាន់គ្នា៖ ពិនិត្យថាអ្នកបានកំណត់មួយណា និងការងារដំណើរការយូរប៉ុនណា។",
  ),
  D(
    "k8s-sched",
    ["k8s", "general"],
    /FailedScheduling|Unschedulable|Insufficient (cpu|memory)|didn't match (Pod's )?node|taint|Evicted|Suspended: +true|suspend: true/i,
    "The pod cannot be scheduled (resources, taints, node selector) or the CronJob is suspended.",
    "pod មិនអាចត្រូវបានកំណត់ពេល (ធនធាន taint node selector) ឬ CronJob ត្រូវបានផ្អាក។",
    "kubectl describe cronjob / pod: Events and Suspend fields; kubectl get nodes.",
    "kubectl describe cronjob / pod៖ វាល Events និង Suspend; kubectl get nodes។",
  ),
  D(
    "k8s-rbac",
    ["k8s", "perm"],
    /forbidden: |Forbidden|cannot (get|list|create) resource|serviceaccount/i,
    "RBAC or admission denied an API call made by the job.",
    "RBAC ឬ admission បដិសេធការហៅ API ដែលធ្វើដោយការងារ។",
    "kubectl auth can-i --as system:serviceaccount:NS:SA ...; add a Role and RoleBinding.",
    "kubectl auth can-i --as system:serviceaccount:NS:SA ...; បន្ថែម Role និង RoleBinding។",
  ),
  // spring
  D(
    "spring-cron",
    ["spring", "syntax", "general"],
    /cron expression must consist of 6 fields|Invalid cron expression|CronExpression|IllegalArgumentException.*cron|Cron expression contains \d+ parts/i,
    "The Spring cron expression is not valid (Spring needs 6 fields: seconds first; no year).",
    "កន្សោម cron របស់ Spring មិនត្រឹមត្រូវ (Spring ត្រូវការ 6 វាល៖ វិនាទីមុន គ្មានឆ្នាំ)។",
    "Use second minute hour day month weekday; check with the Spring cron converter tools.",
    "ប្រើ វិនាទី នាទី ម៉ោង ថ្ងៃ ខែ ថ្ងៃសប្តាហ៍៖ ពិនិត្យដោយឧបករណ៍បម្លែង cron របស់ Spring។",
  ),
  D(
    "spring-enable",
    ["spring", "notrun", "general"],
    /@EnableScheduling|ScheduledAnnotationBeanPostProcessor|No qualifying bean|Unexpected error occurred in scheduled task|Scheduler(s)? .* not (started|configured)/i,
    "Scheduling may not be enabled or a scheduled method threw an exception.",
    "ការកំណត់ពេលប្រហែលមិនត្រូវបានបើក ឬវិធីដែលបានកំណត់ពេលបោះ exception។",
    "Add @EnableScheduling to a @Configuration class; read the stack trace after 'Unexpected error occurred in scheduled task'.",
    "បន្ថែម @EnableScheduling ទៅ class @Configuration៖ អាន stack trace ក្រោម 'Unexpected error occurred in scheduled task'។",
  ),
  D(
    "spring-pool",
    ["spring", "dup", "timeout", "general"],
    /TaskRejectedException|pool size|ThreadPoolTaskScheduler|poolSize|scheduler.*(blocked|busy)|SchedulingConfigurer/i,
    "The scheduler thread pool may be too small: Spring uses ONE thread by default, so a long task delays all others.",
    "ក្រុម thread របស់កម្មវិធីកំណត់ពេលអាចតូចពេក៖ Spring ប្រើ thread មួយតាមលំនាំដើម ដូច្នេះការងារយូរពន្យារអ្នកដទៃ។",
    "Set spring.task.scheduling.pool.size or define a TaskScheduler bean.",
    "កំណត់ spring.task.scheduling.pool.size ឬកំណត់ bean TaskScheduler។",
  ),
  D(
    "spring-lock",
    ["spring", "lock", "dup"],
    /ShedLock|net\.javacrumbs|LockProvider|lockAtMostFor|lockAtLeastFor/i,
    "ShedLock is involved: lock timing settings decide whether a node may start.",
    "ShedLock ពាក់ព័ន្ធ៖ ការកំណត់ពេលសោសម្រេចថា node អាចចាប់ផ្តើមឬអត់។",
    "lockAtMostFor must exceed the longest run; lockAtLeastFor protects against clock skew.",
    "lockAtMostFor ត្រូវតែលើសការដំណើរការវែងបំផុត៖ lockAtLeastFor ការពារពី clock skew។",
  ),
  // quartz
  D(
    "quartz-misfire",
    ["quartz", "notrun", "general"],
    /[Mm]isfire|missed their scheduled fire-time|Handling .* trigger misfire|misfireInstruction|misfireThreshold/,
    "Quartz recorded a misfire: a trigger could not fire on time (threads busy, scheduler down).",
    "Quartz កត់ត្រា misfire៖ trigger មិនអាចបាញ់ទាន់ពេល (thread រវល់ កម្មវិធីកំណត់ពេលដាច់)។",
    "Check thread pool size, the misfire instruction of the trigger and org.quartz.jobStore.misfireThreshold.",
    "ពិនិត្យទំហំ thread pool សេចក្តីណែនាំ misfire របស់ trigger និង org.quartz.jobStore.misfireThreshold។",
  ),
  D(
    "quartz-never",
    ["quartz", "syntax"],
    /will never fire|never fire|CronExpression.*(invalid|cannot)|UnsupportedOperationException: Support for specifying both a day-of-week AND a day-of-month|ParseException: Illegal characters/i,
    "The Quartz trigger can never fire (an impossible date) or the expression is invalid (day-of-week and day-of-month must not both be set; one must be ?).",
    "trigger របស់ Quartz មិនអាចបាញ់ (កាលបរិច្ឆេទមិនអាចកើតមាន) ឬកន្សោមមិនត្រឹមត្រូវ (ថ្ងៃសប្តាហ៍ និងថ្ងៃក្នុងខែមិនត្រូវកំណត់ទាំងពីរ៖ មួយត្រូវតែ ?)។",
    "Use ? in one of the two day fields; check month length (31 in April never fires).",
    "ប្រើ ? ក្នុងវាលថ្ងៃមួយក្នុងចំណោមទាំងពីរ៖ ពិនិត្យប្រវែងខែ (31 ក្នុងខែមេសាមិនបាញ់)។",
  ),
  D(
    "quartz-store",
    ["quartz", "lock", "general"],
    /JobPersistenceException|ObjectAlreadyExistsException|Couldn't acquire next trigger|Connection is not available|StaleStateException|ERROR_STATE|\bBLOCKED\b|ClusterManager|checkin/i,
    "The Quartz job store (database) or the cluster check-in has a problem.",
    "ឃ្លាំងការងាររបស់ Quartz (មូលដ្ឋានទិន្នន័យ) ឬ check-in របស់ cluster មានបញ្ហា។",
    "Check the database connection pool, table names/prefix, and clocks across cluster nodes.",
    "ពិនិត្យ pool ការតភ្ជាប់មូលដ្ឋានទិន្នន័យ ឈ្មោះតារាង/បុព្វបទ និងនាឡិកាឆ្លង node ក្នុង cluster។",
  ),
  D(
    "quartz-class",
    ["quartz", "spring", "general"],
    /ClassNotFoundException|NoClassDefFoundError|JobExecutionException|SchedulerException|NoSuchBeanDefinition/,
    "The job class failed to load or the job threw an exception.",
    "class ការងារផ្ទុកមិនបាន ឬការងារបោះ exception។",
    "Read the cause of the JobExecutionException; check the class name stored in the job store matches the deployed code.",
    "អានមូលហេតុនៃ JobExecutionException៖ ពិនិត្យថាឈ្មោះ class ដែលរក្សាទុកក្នុងឃ្លាំងការងារត្រូវនឹងកូដដែលបានដាក់។",
  ),
];

export interface Found {
  rule: DiagRule;
  count: number;
  firstLine: number;
  evidence: string;
}

/** Matches the rules of the given topics against the text; each rule reports how many lines matched and the first one. */
export function diagnose(text: string, topics: readonly Topic[]): Found[] {
  lines(text, 100_000);
  const ls = text.split(/\r\n|\r|\n/);
  const rules = RULES.filter((r) => r.topics.some((t) => topics.includes(t)));
  const found: Found[] = [];
  for (const r of rules) {
    let count = 0;
    let first = -1;
    for (let i = 0; i < ls.length; i += 1) {
      if (!ls[i].trim()) continue;
      const l = ls[i].length > 4000 ? ls[i].slice(0, 4000) : ls[i];
      if (r.re.test(l)) {
        count += 1;
        if (first < 0) first = i;
      }
    }
    if (count > 0) found.push({ rule: r, count, firstLine: first + 1, evidence: maskLine(ls[first].trim()).slice(0, 220) });
  }
  return found.sort((a, b) => b.count - a.count);
}
