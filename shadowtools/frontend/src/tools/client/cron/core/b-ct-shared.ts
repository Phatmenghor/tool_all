/* Shared constants and helpers of the Crontab Management tools (samples, options, limit text, file reader). */
import { bo, lim, ta, textOf, type Opts } from "./b-kit";
import { parseCrontab, type CrontabFile, type Entry } from "./b-crontab";

export const SAMPLE_CRONTAB = [
  "MAILTO=ops@example.com",
  "PATH=/usr/local/bin:/usr/bin:/bin",
  "# nightly backup",
  "0 2 * * * /usr/local/bin/backup.sh >> /var/log/backup.log 2>&1",
  "*/15 * * * * /usr/bin/curl -fsS https://example.com/ping",
  "@reboot /usr/local/bin/start-agent",
].join("\n");

export const BAD_CRONTAB = [
  "PATH=/usr/bin:.",
  "0 3 * * * /usr/bin/date +%F > /tmp/d",
  "60 25 * * * /usr/local/bin/x",
  "30 1 1 * 1 /usr/local/bin/report",
  "0 3 * * * /usr/bin/date +%F > /tmp/d",
  "rm -rf $CACHE/*",
].join("\n");

export const sysOpt = bo(
  "system",
  false,
  "Read the file as a system crontab (/etc/crontab or /etc/cron.d): the sixth column is the user name.",
  "អានឯកសារជា crontab ប្រព័ន្ធ (/etc/crontab ឬ /etc/cron.d)៖ ជួរទីប្រាំមួយជាឈ្មោះអ្នកប្រើ។",
);
export const OTHER = ta("other", "The second crontab to compare with or merge in.", "crontab ទីពីរសម្រាប់ប្រៀបធៀប ឬបញ្ចូលគ្នា។");
export const L = lim(
  "Covers the Vixie/ISC cron file format (crontab(5), Debian and cronie variants): variables, five fields, @macros, the % rule and the system user column. Other cron implementations (BusyBox, fcron, macOS) accept slightly different syntax.",
  "គ្របដណ្តប់ទម្រង់ឯកសារ cron Vixie/ISC (crontab(5) បំរែបំរួល Debian និង cronie)៖ អថេរ វាលប្រាំ @macro ច្បាប់ % និងជួរអ្នកប្រើប្រព័ន្ធ។ cron ផ្សេង (BusyBox, fcron, macOS) ទទួលវាក្យសម្ព័ន្ធខុសបន្តិចបន្តួច។",
);
export const REF = ["man-crontab-5", "man-crontab-1"];

export const file = (o: Opts, text: string): CrontabFile => parseCrontab(textOf(text, "crontab"), o.bool("system", false));

export const jobsOf = (f: CrontabFile): Entry[] => f.entries.filter((e) => e.kind === "job");
