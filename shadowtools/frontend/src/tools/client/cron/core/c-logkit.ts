/* Shared options and helpers of the log analysis tools. */
import type { Opts } from "../../shared/opts";
import { bool, inputD, num, opt, txt, type CronOption } from "./c-kit";
import { parseLog, zoneFor, type Entry, type ParseOpts } from "./c-log";

export const YEAR_OPT: CronOption = num(
  "year",
  0,
  ["Year of syslog lines that carry no year (0 = the current year).", "ឆ្នាំនៃបន្ទាត់ syslog ដែលគ្មានឆ្នាំ (0 = ឆ្នាំបច្ចុប្បន្ន)។"],
  0,
  9999,
);
export const ZONE_OPT: CronOption = txt("zone", "UTC", [
  "IANA time zone of timestamps that have no offset, for example Asia/Phnom_Penh.",
  "ល្វែងម៉ោង IANA នៃ timestamp ដែលគ្មាន offset ឧទាហរណ៍ Asia/Phnom_Penh។",
]);
export const LOG_INPUT: CronOption = inputD([
  "Paste the cron log: syslog, journalctl, /var/log/cron or the lines written by a generated wrapper script.",
  "បិទភ្ជាប់កំណត់ហេតុ cron៖ syslog, journalctl, /var/log/cron ឬបន្ទាត់ដែលសរសេរដោយស្គ្រីបរុំដែលបានបង្កើត។",
]);

export const logOpts = (o: Opts): ParseOpts => ({ year: o.int("year", 0, 0, 9999), zone: zoneFor(o.str("zone", "UTC") ?? "UTC") });
export const readLog = (o: Opts, text: string) => parseLog(text, logOpts(o));

/** Entries that describe one run start: CMD lines, anacron jobs and wrapper starts. */
export const isStart = (e: Entry): boolean => e.kind === "start" || e.kind === "wrapper-start" || e.kind === "anacron-start";
export const runKey = (e: Entry): string => (e.kind === "start" ? e.cmd : e.job || e.cmd);

export const CMD_FILTER: CronOption = txt("command", "", [
  "Only entries whose command or job name contains this text (optional).",
  "តែធាតុដែលពាក្យបញ្ជា ឬឈ្មោះការងារមានអត្ថបទនេះ (ស្រេចចិត្ត)។",
]);
export { bool, opt };

/** Sample log used by the documentation samples: two jobs, one failure, one mail, Debian style lines. */
export const SAMPLE_LOG = [
  "Jan 15 02:30:01 web1 CRON[2101]: (root) CMD (/usr/local/bin/backup.sh >> /var/log/backup.log 2>&1)",
  "Jan 15 02:30:01 web1 CRON[2101]: (root) CMDEND (/usr/local/bin/backup.sh >> /var/log/backup.log 2>&1)",
  "Jan 15 03:00:01 web1 CRON[2250]: (www-data) CMD (php /var/www/artisan schedule:run)",
  "Jan 15 03:00:03 web1 CRON[2250]: (www-data) CMDEND (php /var/www/artisan schedule:run)",
  "Jan 15 03:15:01 web1 CRON[2310]: (root) CMD (/usr/local/bin/cleanup.sh)",
  "Jan 15 03:15:01 web1 CRON[2309]: (CRON) info (No MTA installed, discarding output)",
  "Jan 15 04:00:01 web1 CRON[2402]: (root) CMD (/usr/local/bin/sync.sh)",
  "Jan 15 04:00:02 web1 CRON[2401]: (CRON) error (grandchild #2402 failed with exit status 127)",
  "Jan 15 04:00:02 web1 CRON[2402]: (root) MAIL (mailed 43 bytes of output but got status 0x0001)",
  "Jan 15 04:30:01 web1 CRON[2500]: (root) CMD (/usr/local/bin/backup.sh >> /var/log/backup.log 2>&1)",
  "Jan 15 04:30:01 web1 CRON[2501]: (root) CMD (/usr/local/bin/backup.sh >> /var/log/backup.log 2>&1)",
].join("\n");

export const LOG_LIMIT: [string, string] = [
  "Reads only the text you paste: it never opens /var/log or contacts a server. Formats recognised: syslog and journalctl lines of cron, cronie and anacron, rsyslog ISO timestamps and the start/done lines of generated wrapper scripts. Plain cron logs the start of a job, not its output or exit status, unless logging is raised (-L 15 on Debian). Up to 100,000 lines.",
  "អានតែអត្ថបទដែលអ្នកបិទភ្ជាប់៖ វាមិនដែលបើក /var/log ឬទាក់ទងម៉ាស៊ីនបម្រើទេ។ ទម្រង់ដែលស្គាល់៖ បន្ទាត់ syslog និង journalctl របស់ cron, cronie និង anacron, timestamp ISO របស់ rsyslog និងបន្ទាត់ start/done របស់ស្គ្រីបរុំដែលបានបង្កើត។ cron ធម្មតាកត់ត្រាការចាប់ផ្តើមនៃការងារ មិនមែនលទ្ធផល ឬ exit status ទេ លុះត្រាតែបង្កើនការកត់ត្រា (-L 15 លើ Debian)។ រហូតដល់ 100,000 បន្ទាត់។",
];
