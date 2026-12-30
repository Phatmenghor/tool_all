/* Shared pieces of the Docker Cron generators: names, host script header, crontab line, option builders and limit text. */
import {
  cronEscape,
  line,
  lim,
  mk,
  out,
  tx,
  bo,
  se,
  nu,
  shq,
  type CronOption,
  type CronTool,
  type Opts,
  type Pair,
  type Sample,
} from "./b-kit";
import { vixieSchedule } from "./b-sched";
import { fail } from "./errors";

export const DOCKER_REFS = ["docker-cli", "man-crontab-5"];

export const DLIM = lim(
  "Generates text for the Docker Engine CLI and a Vixie/cronie host crontab or an in-container cron. cron does not give jobs your login environment: the scripts set PATH and use absolute paths. Commands are never run here; test the script by hand before you schedule it.",
  "បង្កើតអត្ថបទសម្រាប់ Docker Engine CLI និង crontab របស់ម៉ាស៊ីន Vixie/cronie ឬ cron ក្នុង container។ cron មិនផ្តល់បរិស្ថានចូលរបស់អ្នកដល់ការងារទេ ស្គ្រីបកំណត់ PATH និងប្រើផ្លូវពេញ។ ពាក្យបញ្ជាមិនត្រូវបានរត់នៅទីនេះទេ សូមសាកល្បងស្គ្រីបដោយដៃមុនកំណត់កាលវិភាគ។",
);

/** Docker object name (container, volume, network): letters, digits, _ . - ; at most 128. */
export function dname(o: Opts, name: string, def: string): string {
  const v = line(o, name, def, true);
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(v)) fail("bBadName", { name });
  return v;
}

/** Image reference: name[:tag][@digest] with an optional registry; no spaces or shell characters. */
export function imageRef(o: Opts, name: string, def: string): string {
  const v = line(o, name, def, true);
  if (!/^[A-Za-z0-9][A-Za-z0-9._\-/:@]{0,255}$/.test(v) || v.includes("..")) fail("bBadName", { name });
  return v;
}

export const O2 = {
  schedule: tx(
    "schedule",
    "0 3 * * *",
    "Five-field Vixie cron schedule (or an @macro) for the host crontab line.",
    "កាលវិភាគ cron Vixie 5 វាល (ឬ @macro) សម្រាប់បន្ទាត់ crontab របស់ម៉ាស៊ីន។",
  ),
  container: tx("container", "web", "Container name.", "ឈ្មោះ container។"),
  dir: tx("dir", "/opt/docker", "Directory where the scripts and logs live on the host.", "ថតដែលស្គ្រីប និងកំណត់ហេតុរស់នៅលើម៉ាស៊ីន។"),
  log: tx("log", "/var/log/docker-cron.log", "Log file the crontab line appends to.", "ឯកសារកំណត់ហេតុដែលបន្ទាត់ crontab បន្ថែមទៅ។"),
  user: tx(
    "user",
    "root",
    "User whose crontab runs the job (must be allowed to use Docker).",
    "អ្នកប្រើដែល crontab របស់គាត់រត់ការងារ (ត្រូវមានសិទ្ធិប្រើ Docker)។",
  ),
  confirm: bo(
    "confirm",
    false,
    "I understand this removes data: write the removing command for real. Off by default, so only the listing (dry-run) command is active.",
    "ខ្ញុំយល់ថាវាលុបទិន្នន័យ៖ សរសេរពាក្យបញ្ជាលុបជាក់ស្តែង។ បិទជាលំនាំដើម ដូច្នេះមានតែពាក្យបញ្ជាបង្ហាញបញ្ជី (សាកល្បង) ដែលសកម្ម។",
  ),
  keep: nu("keepDays", 7, 1, 3650, "Days of data kept.", "ចំនួនថ្ងៃនៃទិន្នន័យដែលត្រូវរក្សា។"),
  mode: se("mode", ["host-cron", "ofelia", "in-container"], "host-cron", "Where the scheduler runs.", "កន្លែងដែលអ្នកកំណត់កាលវិភាគដំណើរការ។"),
};

/** Script header with strict mode, a fixed PATH and a non-blocking lock so two runs never overlap. */
export function scriptHead(name: string, desc: string): string {
  return `#!/usr/bin/env bash
# ${desc}
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin
exec 9> "/var/lock/${name}.lock"
flock -n 9 || { echo "$(date -Is) ${name}: previous run still active, skipping" >&2; exit 0; }
log() { printf '%s %s\\n' "$(date -Is)" "$*"; }`;
}

/** The crontab line that calls a script, with output appended to a log. */
export function cronLine(o: Opts, scriptPath: string): string {
  const sc = vixieSchedule(line(o, "schedule", "0 3 * * *", true));
  return `${sc.text} ${cronEscape(scriptPath)} >> ${cronEscape(line(o, "log", "/var/log/docker-cron.log"))} 2>&1`;
}

export const crontabBlock = (o: Opts, scriptPath: string): string =>
  `# crontab of ${line(o, "user", "root")} (edit with: crontab -e${line(o, "user", "root") === "root" ? "" : ` -u ${line(o, "user", "root")}`})\nPATH=/usr/local/bin:/usr/bin:/bin\n${cronLine(o, scriptPath)}\n`;

export const q = shq;

// ------------------------------------------------------------------------------------------------- host scripts
interface Host {
  slug: string;
  file: string;
  desc: string;
  body: (o: Opts, c: string) => string[];
  extra?: readonly CronOption[];
  samples: [Sample, Sample];
  kh: string;
  subj: Pair;
  rel: string[];
  noContainer?: boolean;
}
export function hostTool(h: Host): CronTool {
  return mk({
    kh: h.kh,
    subj: h.subj,
    lim: DLIM,
    opts: [...(h.noContainer ? [] : [O2.container]), O2.schedule, O2.dir, O2.log, O2.user, ...(h.extra ?? [])],
    s: h.samples,
    rel: h.rel,
    refs: DOCKER_REFS,
    run: (o) => {
      const c = h.noContainer ? "" : dname(o, "container", "web");
      const dir = line(o, "dir", "/opt/docker");
      if (!/^\/[A-Za-z0-9._/-]*$/.test(dir) || dir.includes("..")) fail("bBadDir", { value: dir.slice(0, 60) });
      const path = `${dir}/${h.file}.sh`;
      const script = [scriptHead(h.file, h.desc), ...h.body(o, c)].join("\n");
      return out(`# ${path}  (chmod 750; test it by hand first)\n${script}\n\n${crontabBlock(o, path)}`, `${h.file}.sh`);
    },
  });
}
