/* Cron Tools, Application Scheduler Tools part 2: Node.js, Python, PHP, .NET, Go, Kotlin, Ruby and Rust scheduler code generators (16 tools). */
import { bo, line, lim, mk, nu, out, se, tx, type CronTool, type Opts, type Pair } from "../core/b-kit";
import { dailyTime, partsOf, scheduleText, simpleInterval, type Parts } from "../core/b-dialect";
import { javaId, javaPackage, jstr, pkgLine, zoneOf } from "../core/b-java";
import { fail } from "../core/errors";

const mkLim = (platform: string, kh: string, extra = ""): Pair =>
  lim(
    `${platform} ${extra} The code is generated text and is not compiled or run here; check it with your own toolchain. Cron semantics follow the library's documentation, which may differ from Unix cron.`,
    `${kh} ${extra} កូដជាអត្ថបទដែលបានបង្កើត មិនត្រូវបាន compile ឬរត់នៅទីនេះទេ សូមពិនិត្យជាមួយឧបករណ៍របស់អ្នក។ ន័យ cron ធ្វើតាមឯកសារបណ្ណាល័យ ដែលអាចខុសពី Unix cron។`,
  );
const schedOpt = (
  def: string,
  en = "Schedule as a Unix 5-field cron (other dialects are converted when possible).",
  kh = "កាលវិភាគជា cron Unix 5 វាល (គ្រាមភាសាផ្សេងត្រូវបានបម្លែងពេលអាច)។",
) => tx("schedule", def, en, kh);
const tzOpt = tx("timezone", "UTC", "IANA time zone name.", "ឈ្មោះល្វែងម៉ោង IANA។");

/** Plain per-field parts of a schedule, refusing schedules the target cannot express. `and` targets cannot take both day fields (Vixie uses OR). */
function parts(o: Opts, def: string, opts: { and?: boolean; target?: "unix" | "cron6" } = {}): { p: Parts; expr: string; notes: string[] } {
  const s = scheduleText(line(o, "schedule", def, true), opts.target ?? "unix", line(o, "name", "job"));
  const p = partsOf(s.cron);
  if (!p) fail("bConvert", { detail: "L, W and # day rules cannot be written in this scheduler" });
  if (opts.and && p.bothDays)
    fail("bConvert", {
      detail: "day-of-month and day-of-week are both restricted: this scheduler requires BOTH to match, Unix cron runs when EITHER matches",
    });
  return { p, expr: s.expr, notes: s.notes };
}
const zone = (o: Opts): string => zoneOf(o, "timezone");
const cm = (n: string[], c: string): string => (n.length ? `${n.map((x) => `${c} ${x}`).join("\n")}\n` : "");
const pys = (s: string) => JSON.stringify(s);
const pyId = (o: Opts, k: string, d: string): string => {
  const v = line(o, k, d, true);
  if (
    !/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(v) ||
    [
      "def",
      "class",
      "import",
      "from",
      "lambda",
      "return",
      "pass",
      "None",
      "True",
      "False",
      "if",
      "else",
      "for",
      "while",
      "try",
      "with",
      "as",
      "del",
      "in",
      "is",
      "not",
      "or",
      "and",
      "global",
      "yield",
      "raise",
      "assert",
      "async",
      "await",
      "break",
      "continue",
      "except",
      "finally",
      "nonlocal",
      "elif",
    ].includes(v)
  )
    fail("bBadName", { name: k });
  return v;
};
const jsId = (o: Opts, k: string, d: string): string => {
  const v = line(o, k, d, true);
  if (
    !/^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/.test(v) ||
    [
      "function",
      "class",
      "const",
      "let",
      "var",
      "return",
      "new",
      "delete",
      "default",
      "export",
      "import",
      "if",
      "else",
      "for",
      "while",
      "do",
      "switch",
      "case",
      "this",
      "typeof",
      "void",
      "with",
      "yield",
      "await",
      "async",
      "null",
      "true",
      "false",
      "in",
      "of",
      "try",
      "catch",
      "throw",
      "finally",
      "super",
      "enum",
      "break",
      "continue",
      "debugger",
      "extends",
      "instanceof",
    ].includes(v)
  )
    fail("bBadName", { name: k });
  return v;
};
const phpq = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

const nodeOpts = [
  schedOpt("*/5 * * * *"),
  tzOpt,
  bo(
    "seconds",
    false,
    "Use a six-field schedule with seconds first (node-cron, node-schedule and NestJS accept it).",
    "ប្រើកាលវិភាគ 6 វាលដែលមានវិនាទីមុន (node-cron node-schedule និង NestJS ទទួលវា)។",
  ),
  tx("jobName", "myJob", "Function or job name.", "ឈ្មោះ function ឬការងារ។"),
];
const nodeExpr = (o: Opts): { expr: string; notes: string[] } => {
  const sec = o.bool("seconds", false);
  const s = scheduleText(line(o, "schedule", "*/5 * * * *", true), sec ? "cron6" : "unix", "job");
  return { expr: s.expr, notes: s.notes };
};

const nodeCron = mk({
  kh: "កម្មវិធីបង្កើត node-cron សម្រាប់ Node.js",
  subj: ["a node-cron script with validation, time zone and graceful shutdown", "ស្គ្រីប node-cron ដែលមានការផ្ទៀងផ្ទាត់ ល្វែងម៉ោង និងការបិទដោយទន់ភ្លន់"],
  lim: mkLim(
    "Targets the node-cron package (v3 and v4 API: cron.schedule, cron.validate, options timezone). It runs inside one Node process: with several instances every instance runs the task.",
    "ផ្តោតលើកញ្ចប់ node-cron (API v3 និង v4)។ វារត់ក្នុង process Node មួយ៖ ជាមួយ instance ច្រើន គ្រប់ instance រត់កិច្ចការ។",
  ),
  opts: nodeOpts,
  s: [{}, { schedule: "30 2 * * 1-5", timezone: "Asia/Phnom_Penh", jobName: "report" }],
  rel: ["nodejs-node-schedule-generator", "nestjs-schedule-generator", "cron-service-status-command-generator"],
  refs: ["node-cron"],
  run: (o) => {
    const { expr, notes } = nodeExpr(o);
    const fn = jsId(o, "jobName", "myJob");
    return out(
      `${cm(notes, "//")}// npm install node-cron
const cron = require("node-cron");

if (!cron.validate(${JSON.stringify(expr)})) throw new Error("invalid cron expression");

async function ${fn}() {
  try {
    // TODO: the work of the job
  } catch (err) {
    console.error("${fn} failed", err); // an uncaught error here would not stop the schedule but would be lost
  }
}

const task = cron.schedule(${JSON.stringify(expr)}, ${fn}, { timezone: ${JSON.stringify(zone(o))} });

process.on("SIGTERM", () => { task.stop(); process.exit(0); });
`,
      `${fn}.js`,
    );
  },
});

const nodeSchedule = mk({
  kh: "កម្មវិធីបង្កើត node-schedule សម្រាប់ Node.js",
  subj: ["a node-schedule script (cron-style rule with time zone)", "ស្គ្រីប node-schedule (ច្បាប់ប្រភេទ cron ជាមួយល្វែងម៉ោង)"],
  lim: mkLim(
    "Targets the node-schedule package (scheduleJob with a cron-style rule and tz). Jobs live in memory only.",
    "ផ្តោតលើកញ្ចប់ node-schedule។ ការងារមានតែក្នុងអង្គចងចាំ។",
  ),
  opts: nodeOpts,
  s: [{}, { schedule: "0 */6 * * *", timezone: "Europe/London", jobName: "refresh" }],
  rel: ["nodejs-node-cron-generator", "nestjs-schedule-generator", "python-apscheduler-generator"],
  refs: ["node-cron"],
  run: (o) => {
    const { expr, notes } = nodeExpr(o);
    const fn = jsId(o, "jobName", "myJob");
    return out(
      `${cm(notes, "//")}// npm install node-schedule
const schedule = require("node-schedule");

const job = schedule.scheduleJob(${JSON.stringify(fn)}, { rule: ${JSON.stringify(expr)}, tz: ${JSON.stringify(zone(o))} }, async (fireDate) => {
  try {
    // TODO: the work of the job; fireDate is the time it was scheduled for
  } catch (err) {
    console.error("${fn} failed", err);
  }
});
if (!job) throw new Error("invalid rule");

process.on("SIGTERM", async () => { await schedule.gracefulShutdown(); process.exit(0); });
`,
      `${fn}.js`,
    );
  },
});

const nest = mk({
  kh: "កម្មវិធីបង្កើត NestJS Schedule",
  subj: ["a NestJS @Cron job with time zone, a name and an interval job", "ការងារ NestJS @Cron ដែលមានល្វែងម៉ោង ឈ្មោះ និងការងារចន្លោះ"],
  lim: mkLim(
    "Targets @nestjs/schedule (the cron package: five or six fields, seconds first when six). Each application instance runs its own jobs.",
    "ផ្តោតលើ @nestjs/schedule (កញ្ចប់ cron៖ 5 ឬ 6 វាល វិនាទីមុនពេល 6)។ instance កម្មវិធីនីមួយៗរត់ការងាររបស់ខ្លួន។",
  ),
  opts: [
    ...nodeOpts,
    nu(
      "intervalMs",
      0,
      0,
      31_536_000_000,
      "Also add an @Interval job (milliseconds, 0 = none).",
      "បន្ថែមការងារ @Interval ផងដែរ (មីលីវិនាទី 0 = គ្មាន)។",
    ),
  ],
  s: [{}, { schedule: "*/30 * * * * *", seconds: true, timezone: "UTC", jobName: "poll", intervalMs: 10000 }],
  rel: ["nodejs-node-cron-generator", "nodejs-node-schedule-generator", "spring-cron-scheduler-generator"],
  refs: ["node-cron"],
  run: (o) => {
    const { expr, notes } = nodeExpr(o);
    const fn = jsId(o, "jobName", "myJob");
    const iv = o.int("intervalMs", 0, 0, 31_536_000_000);
    return out(
      `${cm(notes, "//")}// npm install @nestjs/schedule
import { Injectable, Logger } from "@nestjs/common";
import { Cron, ${iv ? "Interval, " : ""}SchedulerRegistry } from "@nestjs/schedule";

// app.module.ts: imports: [ScheduleModule.forRoot()]
@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);
  constructor(private readonly registry: SchedulerRegistry) {}

  @Cron(${JSON.stringify(expr)}, { name: ${JSON.stringify(fn)}, timeZone: ${JSON.stringify(zone(o))} })
  async ${fn}() {
    try {
      // TODO: the work of the job
    } catch (e) {
      this.logger.error("${fn} failed", e as Error);
    }
  }
${iv ? `\n  @Interval("${fn}Interval", ${iv})\n  async ${fn}Interval() {\n    // TODO\n  }\n` : ""}
  pause() {
    this.registry.getCronJob(${JSON.stringify(fn)}).stop();
  }
}
`,
      "tasks.service.ts",
    );
  },
});

const apscheduler = mk({
  kh: "កម្មវិធីបង្កើត Python APScheduler",
  subj: [
    "an APScheduler 3 cron job with time zone, coalescing and misfire grace",
    "ការងារ cron របស់ APScheduler 3 ជាមួយល្វែងម៉ោង coalescing និង misfire grace",
  ],
  lim: mkLim(
    "Targets APScheduler 3.x (add_job with the cron trigger). APScheduler matches day-of-month AND day-of-week, unlike Unix cron's OR, so a schedule that restricts both is refused. Weekdays are written as names so no numbering convention can be misread.",
    "ផ្តោតលើ APScheduler 3.x (add_job ជាមួយ trigger cron)។ APScheduler ផ្គូផ្គងថ្ងៃនៃខែ និងថ្ងៃក្នុងសប្តាហ៍ទាំងពីរ (AND) ខុសពី OR របស់ Unix cron ដូច្នេះកាលវិភាគដែលកំណត់ទាំងពីរត្រូវបានបដិសេធ។",
  ),
  opts: [
    schedOpt("30 2 * * mon-fri"),
    tzOpt,
    tx("jobName", "my_job", "Function name.", "ឈ្មោះ function។"),
    nu("misfireGrace", 300, 1, 86400, "misfire_grace_time in seconds.", "misfire_grace_time ជាវិនាទី។"),
  ],
  s: [{}, { schedule: "*/15 8-18 * * 1-5", timezone: "Asia/Phnom_Penh", jobName: "sync", misfireGrace: 60 }],
  rel: ["python-celery-beat-generator", "fastapi-scheduled-task-generator", "python-schedule-library-generator"],
  refs: ["apscheduler"],
  run: (o) => {
    const { p, notes } = parts(o, "30 2 * * mon-fri", { and: true });
    const fn = pyId(o, "jobName", "my_job");
    const kw = [
      `minute=${pys(p.minute)}`,
      `hour=${pys(p.hour)}`,
      `day=${pys(p.dom)}`,
      `month=${pys(p.month.toLowerCase())}`,
      `day_of_week=${pys(p.dowNames.toLowerCase())}`,
    ].join(", ");
    return out(
      `${cm(notes, "#")}# pip install apscheduler
from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger


def ${fn}():
    # TODO: the work of the job
    pass


scheduler = BlockingScheduler(timezone=${pys(zone(o))})
scheduler.add_job(
    ${fn},
    CronTrigger(${kw}, timezone=${pys(zone(o))}),
    id=${pys(fn)},
    max_instances=1,  # never run two copies at once
    coalesce=True,  # collapse several missed runs into one
    misfire_grace_time=${o.int("misfireGrace", 300, 1, 86400)},
    replace_existing=True,
)

if __name__ == "__main__":
    scheduler.start()  # blocks; use BackgroundScheduler inside a web app
`,
      `${fn}.py`,
    );
  },
});

const DOW_CELERY = (names: string) => names.toLowerCase();
const celery = mk({
  kh: "កម្មវិធីបង្កើត Python Celery Beat",
  subj: ["a Celery beat_schedule entry with crontab()", "ធាតុ beat_schedule របស់ Celery ជាមួយ crontab()"],
  lim: mkLim(
    "Targets Celery 5 beat_schedule with celery.schedules.crontab. Celery matches day_of_month AND day_of_week, unlike Unix cron's OR, so a schedule that restricts both is refused. beat itself must run as exactly one process.",
    "ផ្តោតលើ Celery 5 beat_schedule ជាមួយ crontab។ Celery ផ្គូផ្គងទាំងថ្ងៃនៃខែ និងថ្ងៃក្នុងសប្តាហ៍ (AND) ដូច្នេះកាលវិភាគដែលកំណត់ទាំងពីរត្រូវបានបដិសេធ។ beat ខ្លួនឯងត្រូវរត់ជា process តែមួយ។",
  ),
  opts: [
    schedOpt("0 4 * * 1"),
    tzOpt,
    tx("task", "tasks.cleanup", "Dotted task name.", "ឈ្មោះ task ដោយចុច។"),
    tx("app", "proj", "Celery app module name.", "ឈ្មោះ module កម្មវិធី Celery។"),
  ],
  s: [{}, { schedule: "*/20 * * * *", timezone: "Asia/Phnom_Penh", task: "reports.build", app: "shop" }],
  rel: ["python-apscheduler-generator", "django-scheduled-task-generator", "python-schedule-library-generator"],
  refs: ["apscheduler"],
  run: (o) => {
    const { p, notes } = parts(o, "0 4 * * 1", { and: true });
    const task = line(o, "task", "tasks.cleanup");
    const app = pyId(o, "app", "proj");
    if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(task)) fail("bBadName", { name: "task" });
    return out(
      `${cm(notes, "#")}# celery.py / settings: run ONE beat process:  celery -A ${app} beat -l info
from celery import Celery
from celery.schedules import crontab

app = Celery(${pys(app)})
app.conf.timezone = ${pys(zone(o))}
app.conf.enable_utc = True
app.conf.beat_schedule = {
    "scheduled-task": {
        "task": ${pys(task)},
        "schedule": crontab(minute=${pys(p.minute)}, hour=${pys(p.hour)}, day_of_month=${pys(p.dom)}, month_of_year=${pys(p.month.toLowerCase().replace(/\b\w/g, (m) => m))}, day_of_week=${pys(DOW_CELERY(p.dowNames))}),
        "options": { "expires": 3600 },
    },
}
`,
      "celery_beat.py",
    );
  },
});

const WEEKDAY = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const scheduleLib = mk({
  kh: "កម្មវិធីបង្កើត Python Schedule Library",
  subj: [
    "code for the Python schedule library (every N units, daily or weekly at a time)",
    "កូដសម្រាប់បណ្ណាល័យ schedule របស់ Python (រាល់ N ឯកតា ប្រចាំថ្ងៃ ឬប្រចាំសប្តាហ៍តាមម៉ោង)",
  ],
  lim: mkLim(
    "The schedule library has no cron syntax and no time zones (it uses the local clock). Only schedules that are a plain interval, daily at one time, or weekly at one time can be converted; anything else is refused with the reason.",
    "បណ្ណាល័យ schedule គ្មានវាក្យសម្ព័ន្ធ cron និងគ្មានល្វែងម៉ោងទេ (វាប្រើនាឡិកាមូលដ្ឋាន)។ មានតែកាលវិភាគចន្លោះសាមញ្ញ ប្រចាំថ្ងៃមួយម៉ោង ឬប្រចាំសប្តាហ៍មួយម៉ោងប៉ុណ្ណោះអាចបម្លែងបាន ផ្សេងទៀតត្រូវបានបដិសេធ។",
  ),
  opts: [schedOpt("30 2 * * *"), tx("jobName", "job", "Function name.", "ឈ្មោះ function។")],
  s: [{}, { schedule: "*/10 * * * *", jobName: "poll" }],
  rel: ["python-apscheduler-generator", "python-celery-beat-generator", "django-scheduled-task-generator"],
  refs: ["apscheduler"],
  run: (o) => {
    const s = scheduleText(line(o, "schedule", "30 2 * * *", true), "unix");
    const fn = pyId(o, "jobName", "job");
    const iv = simpleInterval(s.cron);
    const dt = dailyTime(s.cron);
    let call: string;
    if (iv)
      call =
        iv.seconds % 3600 === 0
          ? `schedule.every(${iv.seconds / 3600}).hours`
          : iv.seconds % 60 === 0
            ? `schedule.every(${iv.seconds / 60}).minutes`
            : `schedule.every(${iv.seconds}).seconds`;
    else if (dt) call = `schedule.every().day.at(${pys(dt)})`;
    else {
      const p = partsOf(s.cron);
      const f = s.cron.fields;
      if (!p || f.minute.values.length !== 1 || f.hour.values.length !== 1 || !f.dom.star || !f.month.star || f.dow.star)
        fail("bConvert", { detail: "the schedule library only does plain intervals, a daily time or weekdays at one time" });
      const t = `${String(f.hour.values[0]).padStart(2, "0")}:${String(f.minute.values[0]).padStart(2, "0")}`;
      call = f.dow.values.map((d) => `schedule.every().${WEEKDAY[d]}.at(${pys(t)})`).join("\n") + "\n";
      return out(
        `${cm(s.notes, "#")}# pip install schedule\nimport time\nimport schedule\n\n\ndef ${fn}():\n    pass  # TODO: the work of the job\n\n\n${call
          .trim()
          .split("\n")
          .map((c) => `${c}.do(${fn})`)
          .join("\n")}\n\nwhile True:\n    schedule.run_pending()\n    time.sleep(1)\n`,
        `${fn}.py`,
      );
    }
    return out(
      `${cm(s.notes, "#")}# pip install schedule
import time
import schedule


def ${fn}():
    pass  # TODO: the work of the job


${call}.do(${fn})

while True:
    schedule.run_pending()
    time.sleep(1)
# A long job blocks the loop; run it in a thread if needed. There is no time zone support: the machine's local time is used.
`,
      `${fn}.py`,
    );
  },
});

const django = mk({
  kh: "កម្មវិធីបង្កើតកិច្ចការតាមកាលវិភាគរបស់ Django",
  subj: [
    "a Django management command and the crontab line (or django-crontab setting) that runs it",
    "ពាក្យបញ្ជាគ្រប់គ្រងរបស់ Django និងបន្ទាត់ crontab (ឬការកំណត់ django-crontab) ដែលរត់វា",
  ],
  lim: mkLim(
    "Django has no scheduler of its own. The generated management command is run by the system cron (with flock) or by django-crontab; use Celery beat for task queues.",
    "Django គ្មាន scheduler ផ្ទាល់ខ្លួនទេ។ ពាក្យបញ្ជាគ្រប់គ្រងដែលបានបង្កើតត្រូវបានរត់ដោយ cron ប្រព័ន្ធ (ជាមួយ flock) ឬ django-crontab។",
  ),
  opts: [
    schedOpt("0 3 * * *"),
    tx("app", "reports", "Django app name.", "ឈ្មោះកម្មវិធី Django។"),
    tx("command", "send_report", "Management command name.", "ឈ្មោះពាក្យបញ្ជាគ្រប់គ្រង។"),
    tx("project", "/srv/site", "Project directory on the server.", "ថតគម្រោងលើម៉ាស៊ីនបម្រើ។"),
    tx("python", "/srv/site/venv/bin/python", "Python of the virtualenv.", "Python នៃ virtualenv។"),
  ],
  s: [
    {},
    { schedule: "*/30 * * * *", app: "billing", command: "sync_invoices", project: "/opt/shop", python: "/opt/shop/.venv/bin/python" },
  ],
  rel: ["python-celery-beat-generator", "crontab-generator", "fastapi-scheduled-task-generator"],
  refs: ["man-crontab-5"],
  run: (o) => {
    const s = scheduleText(line(o, "schedule", "0 3 * * *", true), "unix");
    const app = pyId(o, "app", "reports");
    const cmd = pyId(o, "command", "send_report");
    const dir = line(o, "project", "/srv/site");
    const py = line(o, "python", "/srv/site/venv/bin/python");
    if (!/^\/[A-Za-z0-9._/-]*$/.test(dir) || !/^\/[A-Za-z0-9._/-]*$/.test(py)) fail("bBadDir", { value: dir.slice(0, 40) });
    return out(
      `${cm(s.notes, "#")}# ${app}/management/commands/${cmd}.py  (also create empty __init__.py in management/ and commands/)
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Scheduled job"

    def handle(self, *args, **options):
        # TODO: the work of the job; raise an exception to exit non-zero
        self.stdout.write("done")


# crontab (crontab -e as the app user). flock stops two runs overlapping.
# ${s.expr} cd ${dir} && /usr/bin/flock -n /tmp/${cmd}.lock ${py} manage.py ${cmd} >> /var/log/${cmd}.log 2>&1

# or with django-crontab (pip install django-crontab; add "django_crontab" to INSTALLED_APPS; python manage.py crontab add)
# CRONJOBS = [(${pys(s.expr)}, "django.core.management.call_command", [${pys(cmd)}], {}, ">> /var/log/${cmd}.log 2>&1")]
`,
      `${cmd}.py`,
    );
  },
});

const fastapi = mk({
  kh: "កម្មវិធីបង្កើតកិច្ចការតាមកាលវិភាគរបស់ FastAPI",
  subj: [
    "a FastAPI app that starts an APScheduler AsyncIOScheduler in its lifespan",
    "កម្មវិធី FastAPI ដែលចាប់ផ្តើម APScheduler AsyncIOScheduler ក្នុង lifespan",
  ],
  lim: mkLim(
    "Uses APScheduler 3.x AsyncIOScheduler. Each worker process starts its own scheduler: with several uvicorn/gunicorn workers the job runs once per worker, so run the scheduler in a single worker or a separate process. Day-of-month AND day-of-week semantics as in APScheduler.",
    "ប្រើ APScheduler 3.x AsyncIOScheduler។ worker process នីមួយៗចាប់ផ្តើម scheduler ខ្លួនឯង៖ ជាមួយ worker uvicorn/gunicorn ច្រើន ការងាររត់មួយដងក្នុងមួយ worker។",
  ),
  opts: [schedOpt("*/5 * * * *"), tzOpt, tx("jobName", "tick", "Function name.", "ឈ្មោះ function។")],
  s: [{}, { schedule: "0 6 * * mon-fri", timezone: "Asia/Phnom_Penh", jobName: "morning_report" }],
  rel: ["python-apscheduler-generator", "python-celery-beat-generator", "django-scheduled-task-generator"],
  refs: ["apscheduler"],
  run: (o) => {
    const { p, notes } = parts(o, "*/5 * * * *", { and: true });
    const fn = pyId(o, "jobName", "tick");
    const kw = [
      `minute=${pys(p.minute)}`,
      `hour=${pys(p.hour)}`,
      `day=${pys(p.dom)}`,
      `month=${pys(p.month.toLowerCase())}`,
      `day_of_week=${pys(p.dowNames.toLowerCase())}`,
    ].join(", ");
    return out(
      `${cm(notes, "#")}# pip install fastapi apscheduler uvicorn
from contextlib import asynccontextmanager

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from fastapi import FastAPI

scheduler = AsyncIOScheduler(timezone=${pys(zone(o))})


async def ${fn}():
    # TODO: the work of the job (async)
    pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler.add_job(${fn}, CronTrigger(${kw}, timezone=${pys(zone(o))}), id=${pys(fn)}, max_instances=1, coalesce=True, replace_existing=True)
    scheduler.start()
    yield
    scheduler.shutdown(wait=False)


app = FastAPI(lifespan=lifespan)
`,
      "main.py",
    );
  },
});

const laravel = mk({
  kh: "កម្មវិធីបង្កើត Laravel Task Scheduler",
  subj: ["a Laravel schedule definition and the one crontab line that drives it", "និយមន័យកាលវិភាគ Laravel និងបន្ទាត់ crontab តែមួយដែលជំរុញវា"],
  lim: mkLim(
    "Targets Laravel 11 (routes/console.php with the Schedule facade; in Laravel 10 use app/Console/Kernel.php). Laravel evaluates the schedule once a minute from `schedule:run`, so the shortest interval is one minute (sub-minute needs everySecond helpers and a long-running schedule:work). onOneServer needs a shared cache driver.",
    "ផ្តោតលើ Laravel 11 (routes/console.php ជាមួយ facade Schedule)។ Laravel វាយតម្លៃកាលវិភាគរាល់នាទីពី `schedule:run` ដូច្នេះចន្លោះខ្លីបំផុតគឺមួយនាទី។ onOneServer ត្រូវការ cache driver ចែករំលែក។",
  ),
  opts: [
    schedOpt("30 2 * * *"),
    tzOpt,
    tx("artisan", "reports:send", "Artisan command.", "ពាក្យបញ្ជា Artisan។"),
    tx("project", "/var/www/app", "Project directory on the server.", "ថតគម្រោងលើម៉ាស៊ីនបម្រើ។"),
    bo(
      "oneServer",
      true,
      "onOneServer(): run on one server only (shared cache needed).",
      "onOneServer()៖ រត់លើម៉ាស៊ីនបម្រើតែមួយ (ត្រូវការ cache ចែករំលែក)។",
    ),
    bo("noOverlap", true, "withoutOverlapping(): skip a run while the previous still runs.", "withoutOverlapping()៖ រំលងពេលការរត់មុនកំពុងរត់។"),
  ],
  s: [{}, { schedule: "0 */4 * * 1-5", timezone: "Asia/Phnom_Penh", artisan: "inventory:sync", oneServer: false }],
  rel: ["php-cron-script-generator", "crontab-generator", "spring-cron-scheduler-generator"],
  refs: ["laravel-scheduling", "man-crontab-5"],
  run: (o) => {
    const s = scheduleText(line(o, "schedule", "30 2 * * *", true), "unix");
    const art = line(o, "artisan", "reports:send");
    const dir = line(o, "project", "/var/www/app");
    if (!/^[A-Za-z0-9:_.-]+$/.test(art) || !/^\/[A-Za-z0-9._/-]*$/.test(dir)) fail("bBadName", { name: "artisan" });
    return out(
      `${cm(s.notes, "//")}<?php
// routes/console.php
use Illuminate\\Support\\Facades\\Schedule;

Schedule::command(${phpq(art)})
    ->cron(${phpq(s.expr)})
    ->timezone(${phpq(zone(o))})${o.bool("noOverlap", true) ? "\n    ->withoutOverlapping()" : ""}${o.bool("oneServer", true) ? "\n    ->onOneServer()" : ""}
    ->appendOutputTo(storage_path('logs/scheduler.log'));

# crontab (one line for ALL scheduled tasks; Laravel decides which are due)
# * * * * * cd ${dir} && php artisan schedule:run >> /dev/null 2>&1
`,
      "console.php",
    );
  },
});

const phpScript = mk({
  kh: "កម្មវិធីបង្កើតស្គ្រីប PHP Cron",
  subj: [
    "a PHP CLI script with a lock file, logging and exit codes, plus its crontab line",
    "ស្គ្រីប PHP CLI ដែលមានឯកសារសោ កំណត់ហេតុ និងកូដចេញ ព្រមទាំងបន្ទាត់ crontab របស់វា",
  ],
  lim: mkLim(
    "Plain PHP CLI run by the system cron (Vixie syntax). The script exits when run from a web server (php_sapi_name), takes a flock lock and logs with error_log.",
    "PHP CLI ធម្មតាដែលរត់ដោយ cron ប្រព័ន្ធ (វាក្យសម្ព័ន្ធ Vixie)។ ស្គ្រីបចេញនៅពេលរត់ពីម៉ាស៊ីនបម្រើវេប យកសោ flock និងកត់ត្រាជាមួយ error_log។",
  ),
  opts: [
    schedOpt("*/10 * * * *"),
    tx("script", "/var/www/app/bin/job.php", "Path of the PHP script on the server.", "ផ្លូវស្គ្រីប PHP លើម៉ាស៊ីនបម្រើ។"),
    tx("php", "/usr/bin/php", "PHP binary.", "កម្មវិធី PHP។"),
    tx("lock", "/tmp/job.lock", "Lock file path.", "ផ្លូវឯកសារសោ។"),
  ],
  s: [{}, { schedule: "0 1 * * *", script: "/srv/app/cron/cleanup.php", lock: "/var/lock/cleanup.lock" }],
  rel: ["laravel-task-scheduler-generator", "crontab-generator", "cron-job-debug-script-generator"],
  refs: ["man-crontab-5"],
  run: (o) => {
    const s = scheduleText(line(o, "schedule", "*/10 * * * *", true), "unix");
    const sp = line(o, "script", "/var/www/app/bin/job.php");
    const php = line(o, "php", "/usr/bin/php");
    const lock = line(o, "lock", "/tmp/job.lock");
    for (const x of [sp, php, lock]) if (!/^\/[A-Za-z0-9._/-]*$/.test(x)) fail("bBadDir", { value: x.slice(0, 40) });
    return out(
      `${cm(s.notes, "//")}<?php
// ${sp}
if (php_sapi_name() !== 'cli') { http_response_code(403); exit(1); }   // never run from the web

$lock = fopen(${phpq(lock)}, 'c');
if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) { error_log('job: previous run still active'); exit(0); }

try {
    // TODO: the work of the job
    error_log('job: done');
    exit(0);
} catch (Throwable $e) {
    error_log('job failed: ' . $e->getMessage());
    exit(1);   // non-zero so cron mail / monitoring notices
} finally {
    flock($lock, LOCK_UN);
}

# crontab
# ${s.expr} ${php} ${sp} >> /var/log/job.log 2>&1
`,
      "job.php",
    );
  },
});

const aspnet = mk({
  kh: "កម្មវិធីបង្កើត ASP.NET Core Background Service",
  subj: [
    "an ASP.NET Core BackgroundService that runs on an interval or a cron schedule (Cronos)",
    "BackgroundService របស់ ASP.NET Core ដែលរត់តាមចន្លោះ ឬកាលវិភាគ cron (Cronos)",
  ],
  lim: mkLim(
    "Targets .NET 8 BackgroundService with PeriodicTimer or the Cronos package (five fields, or six with seconds). The time zone id is IANA on Linux/macOS and may be a Windows id on Windows. Every instance of the app runs the service.",
    "ផ្តោតលើ BackgroundService របស់ .NET 8 ជាមួយ PeriodicTimer ឬកញ្ចប់ Cronos (5 វាល ឬ 6 វាលដែលមានវិនាទី)។ ល្វែងម៉ោង id ជា IANA លើ Linux/macOS ហើយអាចជា id របស់ Windows។",
  ),
  opts: [
    se(
      "mode",
      ["cron", "interval"],
      "cron",
      "Cronos cron schedule or a PeriodicTimer interval.",
      "កាលវិភាគ cron ដោយ Cronos ឬចន្លោះ PeriodicTimer។",
    ),
    schedOpt("*/5 * * * *"),
    tzOpt,
    tx("className", "ReportWorker", "Class name.", "ឈ្មោះ class។"),
    nu("intervalSeconds", 60, 1, 86400, "Seconds for interval mode.", "វិនាទីសម្រាប់ម៉ូដចន្លោះ។"),
  ],
  s: [{}, { mode: "interval", intervalSeconds: 30, className: "PollWorker" }],
  rel: ["hangfire-recurring-job-generator", "spring-boot-scheduled-task-generator", "kotlin-scheduled-task-generator"],
  refs: ["hangfire"],
  run: (o) => {
    const cls = javaId(o, "className", "ReportWorker");
    if (o.choice("mode", ["cron", "interval"], "cron") === "interval")
      return out(
        `using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

public sealed class ${cls}(ILogger<${cls}> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(${o.int("intervalSeconds", 60, 1, 86400)}));
        while (await timer.WaitForNextTickAsync(stop))
        {
            try { /* TODO: the work of the job */ }
            catch (Exception e) when (e is not OperationCanceledException) { log.LogError(e, "${cls} failed"); }
        }
    }
}
// Program.cs: builder.Services.AddHostedService<${cls}>();
// PeriodicTimer skips ticks while the work is still running, so runs never overlap.
`,
        `${cls}.cs`,
      );
    const typed = line(o, "schedule", "*/5 * * * *", true);
    const withSeconds = typed.trim().split(/\s+/).length === 6;
    const sec = scheduleText(typed, withSeconds ? "cron6" : "unix");
    return out(
      `${cm(sec.notes, "//")}// dotnet add package Cronos
using Cronos;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

public sealed class ${cls}(ILogger<${cls}> log) : BackgroundService
{
    private static readonly CronExpression Cron = CronExpression.Parse(${JSON.stringify(sec.expr)}, ${withSeconds ? "CronFormat.IncludeSeconds" : "CronFormat.Standard"});
    private static readonly TimeZoneInfo Zone = TimeZoneInfo.FindSystemTimeZoneById(${JSON.stringify(zone(o))});

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        while (!stop.IsCancellationRequested)
        {
            var next = Cron.GetNextOccurrence(DateTimeOffset.UtcNow, Zone);
            if (next is null) return;
            var delay = next.Value - DateTimeOffset.UtcNow;
            if (delay > TimeSpan.Zero) await Task.Delay(delay, stop);
            try { /* TODO: the work of the job */ }
            catch (Exception e) when (e is not OperationCanceledException) { log.LogError(e, "${cls} failed"); }
        }
    }
}
// Program.cs: builder.Services.AddHostedService<${cls}>();
// Cronos handles daylight saving time: a time in the gap runs at the end of the gap; a repeated time runs once.
`,
      `${cls}.cs`,
    );
  },
});

const hangfire = mk({
  kh: "កម្មវិធីបង្កើតការងារ Hangfire Recurring Job",
  subj: [
    "a Hangfire RecurringJob.AddOrUpdate registration with time zone and misfire behaviour",
    "ការចុះឈ្មោះ RecurringJob.AddOrUpdate របស់ Hangfire ជាមួយល្វែងម៉ោង និងឥរិយាបថ misfire",
  ],
  lim: mkLim(
    "Targets Hangfire 1.8 (RecurringJobOptions, Cronos cron: five fields, or six with seconds). The time zone id is IANA on Linux/macOS; on Windows use a Windows id. Hangfire runs recurring jobs from its storage, so several servers share one schedule.",
    "ផ្តោតលើ Hangfire 1.8 (RecurringJobOptions cron របស់ Cronos៖ 5 វាល ឬ 6 វាលដែលមានវិនាទី)។ Hangfire រត់ការងារដដែលៗពីកន្លែងផ្ទុករបស់វា ដូច្នេះម៉ាស៊ីនបម្រើច្រើនចែករំលែកកាលវិភាគតែមួយ។",
  ),
  opts: [
    schedOpt("30 2 * * *"),
    tzOpt,
    tx("jobId", "nightly-report", "Recurring job id.", "លេខសម្គាល់ការងារដដែលៗ។"),
    tx(
      "method",
      "ReportService.RunAsync",
      "Class.Method to call (a public method on a class registered with DI).",
      "Class.Method ដែលត្រូវហៅ។",
    ),
    se("misfire", ["relaxed", "strict", "ignorable"], "relaxed", "MisfireHandling mode (Hangfire 1.8.?+).", "របៀប MisfireHandling។"),
  ],
  s: [{}, { schedule: "0 */2 * * *", timezone: "Asia/Phnom_Penh", jobId: "sync", method: "SyncService.RunAsync", misfire: "ignorable" }],
  rel: ["asp-net-core-background-service-generator", "spring-cron-scheduler-generator", "quartz-crontrigger-generator"],
  refs: ["hangfire"],
  run: (o) => {
    const s = scheduleText(line(o, "schedule", "30 2 * * *", true), "unix");
    const id = line(o, "jobId", "nightly-report");
    const m = line(o, "method", "ReportService.RunAsync");
    if (!/^[A-Za-z0-9_.-]{1,100}$/.test(id) || !/^[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*$/.test(m))
      fail("bBadName", { name: "method" });
    const [cls, meth] = m.split(".");
    const mis = {
      relaxed: "MisfireHandlingMode.Relaxed",
      strict: "MisfireHandlingMode.Strict",
      ignorable: "MisfireHandlingMode.Ignorable",
    }[o.choice("misfire", ["relaxed", "strict", "ignorable"], "relaxed")];
    return out(
      `${cm(s.notes, "//")}// dotnet add package Hangfire.AspNetCore  (plus a storage package)
using Hangfire;

RecurringJob.AddOrUpdate<${cls}>(
    ${JSON.stringify(id)},
    job => job.${meth}(),
    ${JSON.stringify(s.expr)},
    new RecurringJobOptions
    {
        TimeZone = TimeZoneInfo.FindSystemTimeZoneById(${JSON.stringify(zone(o))}),
        MisfireHandling = ${mis},
    });
// Hangfire retries a failed job 10 times by default: decorate the method with [AutomaticRetry(Attempts = 0)] to disable it.
`,
      "RecurringJobs.cs",
    );
  },
});

const golang = mk({
  kh: "កម្មវិធីបង្កើត Go Cron Scheduler",
  subj: [
    "a Go program using robfig/cron v3 with time zone, overlap protection and recovery",
    "កម្មវិធី Go ដែលប្រើ robfig/cron v3 ជាមួយល្វែងម៉ោង ការការពារការត្រួតគ្នា និងការស្តារ",
  ],
  lim: mkLim(
    "Targets github.com/robfig/cron/v3 (five fields, or six with WithSeconds). Like Unix cron it runs a job when either day field matches if both are restricted. A job that panics is recovered by cron.Recover.",
    "ផ្តោតលើ github.com/robfig/cron/v3 (5 វាល ឬ 6 វាលជាមួយ WithSeconds)។ ដូច Unix cron វារត់ការងារពេលវាលថ្ងៃណាមួយត្រូវ ប្រសិនបើកំណត់ទាំងពីរ។",
  ),
  opts: [
    schedOpt("*/5 * * * *"),
    tzOpt,
    bo("seconds", false, "Six-field schedule with seconds first.", "កាលវិភាគ 6 វាលដែលមានវិនាទីមុន។"),
    tx("jobName", "work", "Function name.", "ឈ្មោះ function។"),
  ],
  s: [{}, { schedule: "15 30 2 * * *", seconds: true, timezone: "Asia/Phnom_Penh" }],
  rel: ["rust-cron-scheduler-generator", "nodejs-node-cron-generator", "crontab-generator"],
  refs: ["man-crontab-5"],
  run: (o) => {
    const sec = o.bool("seconds", false);
    const s = scheduleText(line(o, "schedule", "*/5 * * * *", true), sec ? "cron6" : "unix");
    const fn = jsId(o, "jobName", "work");
    return out(
      `${cm(s.notes, "//")}// go get github.com/robfig/cron/v3
package main

import (
\t"log"
\t"os"
\t"os/signal"
\t"syscall"
\t"time"

\t"github.com/robfig/cron/v3"
)

func ${fn}() {
\t// TODO: the work of the job
}

func main() {
\tloc, err := time.LoadLocation(${JSON.stringify(zone(o))})
\tif err != nil {
\t\tlog.Fatal(err)
\t}
\tlogger := cron.VerbosePrintfLogger(log.New(os.Stdout, "cron: ", log.LstdFlags))
\tc := cron.New(cron.WithLocation(loc)${sec ? ", cron.WithSeconds()" : ""}, cron.WithChain(cron.Recover(logger), cron.SkipIfStillRunning(logger)))
\tif _, err := c.AddFunc(${JSON.stringify(s.expr)}, ${fn}); err != nil {
\t\tlog.Fatal(err)
\t}
\tc.Start()
\tstop := make(chan os.Signal, 1)
\tsignal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
\t<-stop
\t<-c.Stop().Done() // waits for running jobs
}
`,
      "main.go",
    );
  },
});

const kotlin = mk({
  kh: "កម្មវិធីបង្កើត Kotlin Scheduled Task",
  subj: [
    "a Kotlin scheduled task (Spring @Scheduled, or a coroutine loop)",
    "កិច្ចការ Kotlin តាមកាលវិភាគ (Spring @Scheduled ឬ loop coroutine)",
  ],
  lim: mkLim(
    "Spring style needs spring-boot with @EnableScheduling and the Spring six-field cron. The coroutine style computes the next daily time with java.time (daily at one local time or a fixed interval only).",
    "របៀប Spring ត្រូវការ spring-boot ជាមួយ @EnableScheduling និង cron 6 វាលរបស់ Spring។ របៀប coroutine គណនាម៉ោងប្រចាំថ្ងៃបន្ទាប់ដោយ java.time (តែប្រចាំថ្ងៃមួយម៉ោងមូលដ្ឋាន ឬចន្លោះថេរ)។",
  ),
  opts: [
    se(
      "style",
      ["spring", "coroutine"],
      "spring",
      "Spring @Scheduled or kotlinx.coroutines loop.",
      "Spring @Scheduled ឬ loop kotlinx.coroutines។",
    ),
    schedOpt(
      "0 0 2 * * *",
      "Spring cron (six fields) for style spring, or a Unix cron for coroutine (interval or daily time).",
      "cron Spring (6 វាល) សម្រាប់ style spring ឬ cron Unix សម្រាប់ coroutine។",
    ),
    tzOpt,
    tx("package", "com.example.jobs", "Kotlin package.", "កញ្ចប់ Kotlin។"),
    tx("className", "NightlyJob", "Class name.", "ឈ្មោះ class។"),
  ],
  s: [{}, { style: "coroutine", schedule: "30 3 * * *", timezone: "Asia/Phnom_Penh", className: "DailyReport" }],
  rel: ["spring-cron-scheduler-generator", "java-scheduledexecutorservice-generator", "asp-net-core-background-service-generator"],
  refs: ["spring-scheduling"],
  run: (o) => {
    const pkg = javaPackage(o);
    const cls = javaId(o, "className", "NightlyJob");
    const z = zone(o);
    if (o.choice("style", ["spring", "coroutine"], "spring") === "spring") {
      const s = scheduleText(line(o, "schedule", "0 0 2 * * *", true), "spring");
      return out(
        `${cm(s.notes, "//")}${pkg ? `package ${pkg}\n\n` : ""}import org.slf4j.LoggerFactory
import org.springframework.scheduling.annotation.EnableScheduling
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

@Component
@EnableScheduling
class ${cls} {
    private val log = LoggerFactory.getLogger(javaClass)

    @Scheduled(cron = ${jstr(s.expr, true)}, zone = ${jstr(z, true)})
    fun run() {
        try {
            // TODO: the work of the job
        } catch (e: Exception) {
            log.error("job failed", e)
        }
    }
}
`,
        `${cls}.kt`,
      );
    }
    const s = scheduleText(line(o, "schedule", "30 3 * * *", true), "unix");
    const iv = simpleInterval(s.cron);
    const dt = dailyTime(s.cron);
    if (!iv && !dt) fail("bConvert", { detail: "the coroutine loop only handles a fixed interval or one daily time" });
    const wait = iv
      ? `delay(${iv.seconds * 1000}L)`
      : `val zone = ZoneId.of(${jstr(z, true)})\n            val now = ZonedDateTime.now(zone)\n            var next = now.with(LocalTime.of(${Number(dt?.slice(0, 2))}, ${Number(dt?.slice(3, 5))}))\n            if (!next.isAfter(now)) next = now.plusDays(1).with(LocalTime.of(${Number(dt?.slice(0, 2))}, ${Number(dt?.slice(3, 5))}))\n            delay(Duration.between(now, next).toMillis())`;
    return out(
      `${cm(s.notes, "//")}${pkg ? `package ${pkg}\n\n` : ""}import java.time.*
import kotlinx.coroutines.*

class ${cls}(private val scope: CoroutineScope) {
    fun start(): Job = scope.launch {
        while (isActive) {
            ${wait}
            try {
                // TODO: the work of the job
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                println("job failed: $e")
            }
        }
    }
}
`,
      `${cls}.kt`,
    );
  },
});

const whenever = mk({
  kh: "កម្មវិធីបង្កើត Ruby Whenever Scheduler",
  subj: [
    "a Whenever schedule.rb (runner, rake or command) and the commands that install it",
    "schedule.rb របស់ Whenever (runner, rake ឬ command) និងពាក្យបញ្ជាដែលដំឡើងវា",
  ],
  lim: mkLim(
    "Targets the whenever gem, which writes a crontab block: the schedule is a Vixie cron expression that whenever passes through. Output goes to a log file with set :output.",
    "ផ្តោតលើ gem whenever ដែលសរសេរប្លុក crontab៖ កាលវិភាគជាកន្សោម cron Vixie ដែល whenever បញ្ជូនបន្ត។",
  ),
  opts: [
    schedOpt("30 2 * * *"),
    se("kind", ["runner", "rake", "command"], "runner", "What to run.", "អ្វីដែលត្រូវរត់។"),
    tx(
      "task",
      "Report.generate",
      "Ruby code for runner, task name for rake, or a shell command.",
      "កូដ Ruby សម្រាប់ runner ឈ្មោះ task សម្រាប់ rake ឬពាក្យបញ្ជា shell។",
    ),
    tx("log", "log/cron.log", "Log file (relative to the app).", "ឯកសារកំណត់ហេតុ (ធៀបនឹងកម្មវិធី)។"),
  ],
  s: [{}, { schedule: "0 */3 * * *", kind: "rake", task: "reports:build" }],
  rel: ["crontab-generator", "laravel-task-scheduler-generator", "php-cron-script-generator"],
  refs: ["man-crontab-5"],
  run: (o) => {
    const s = scheduleText(line(o, "schedule", "30 2 * * *", true), "unix");
    const kind = o.choice("kind", ["runner", "rake", "command"], "runner");
    const task = line(o, "task", "Report.generate", true);
    const log = line(o, "log", "log/cron.log");
    if (!/^[A-Za-z0-9_./-]+$/.test(log)) fail("bBadDir", { value: log.slice(0, 40) });
    if (kind === "rake" && !/^[A-Za-z0-9_:.-]+$/.test(task)) fail("bBadName", { name: "task" });
    const rq = (x: string) => `'${x.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
    return out(
      `${cm(s.notes, "#")}# config/schedule.rb  (gem install whenever; wheneverize .)
set :output, ${rq(log)}
set :environment, "production"

every ${rq(s.expr)} do
  ${kind} ${rq(task)}
end

# Preview the crontab:   bundle exec whenever
# Install it:            bundle exec whenever --update-crontab
# Remove it again:       bundle exec whenever --clear-crontab
`,
      "schedule.rb",
    );
  },
});

const rust = mk({
  kh: "កម្មវិធីបង្កើត Rust Cron Scheduler",
  subj: ["a Rust tokio program using the cron crate with a time zone", "កម្មវិធី Rust tokio ដែលប្រើ crate cron ជាមួយល្វែងម៉ោង"],
  lim: mkLim(
    "Targets the cron crate (seven fields: seconds first, year last) with chrono-tz. The crate matches day-of-month AND day-of-week, unlike Unix cron's OR, so a schedule that restricts both is refused. Weekdays are written as names.",
    "ផ្តោតលើ crate cron (7 វាល៖ វិនាទីមុន ឆ្នាំចុងក្រោយ) ជាមួយ chrono-tz។ crate ផ្គូផ្គងថ្ងៃនៃខែ និងថ្ងៃក្នុងសប្តាហ៍ទាំងពីរ (AND) ដូច្នេះកាលវិភាគដែលកំណត់ទាំងពីរត្រូវបានបដិសេធ។",
  ),
  opts: [schedOpt("30 2 * * mon-fri"), tzOpt],
  s: [{}, { schedule: "*/15 * * * *", timezone: "Asia/Phnom_Penh" }],
  rel: ["go-cron-scheduler-generator", "nodejs-node-cron-generator", "crontab-generator"],
  refs: ["man-crontab-5"],
  run: (o) => {
    const { p, notes } = parts(o, "30 2 * * mon-fri", { and: true });
    const expr = `0 ${p.minute} ${p.hour} ${p.dom} ${p.month} ${p.dowNames} *`;
    return out(
      `${cm(notes, "//")}// Cargo.toml: cron = "0.12", chrono = "0.4", chrono-tz = "0.9", tokio = { version = "1", features = ["full"] }
use chrono::Utc;
use chrono_tz::Tz;
use cron::Schedule;
use std::str::FromStr;

#[tokio::main]
async fn main() {
    let schedule = Schedule::from_str(${JSON.stringify(expr)}).expect("invalid cron expression");
    let tz: Tz = ${JSON.stringify(zone(o))}.parse().expect("unknown time zone");
    loop {
        let now = Utc::now().with_timezone(&tz);
        let Some(next) = schedule.after(&now).next() else { return };
        let wait = (next.with_timezone(&Utc) - Utc::now()).to_std().unwrap_or_default();
        tokio::time::sleep(wait).await;
        // TODO: the work of the job (spawn it if it can be slow)
    }
}
`,
      "main.rs",
    );
  },
});

void pkgLine;

export const appMore: Record<string, CronTool> = {
  "nodejs-node-cron-generator": nodeCron,
  "nodejs-node-schedule-generator": nodeSchedule,
  "nestjs-schedule-generator": nest,
  "python-apscheduler-generator": apscheduler,
  "python-celery-beat-generator": celery,
  "python-schedule-library-generator": scheduleLib,
  "django-scheduled-task-generator": django,
  "fastapi-scheduled-task-generator": fastapi,
  "laravel-task-scheduler-generator": laravel,
  "php-cron-script-generator": phpScript,
  "asp-net-core-background-service-generator": aspnet,
  "hangfire-recurring-job-generator": hangfire,
  "go-cron-scheduler-generator": golang,
  "kotlin-scheduled-task-generator": kotlin,
  "ruby-whenever-scheduler-generator": whenever,
  "rust-cron-scheduler-generator": rust,
};
