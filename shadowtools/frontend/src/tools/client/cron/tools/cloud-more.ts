/* Cron Tools, Cloud and CI/CD Scheduler Tools part 2: Azure Functions, Logic Apps, Google Cloud, Vercel, Cloudflare and five scheduled CI/CD job generators (12 tools). */
import { bo, line, mk, nu, out, se, shq, tx, type CronTool, type Opts } from "../core/b-kit";
import { YAML, cloudLim, comment, platformSchedule, resName, safeUrl, schedOpt } from "../core/b-cloud";
import { validZone } from "../core/b-oncalendar";
import { partsOf } from "../core/b-dialect";
import { fail } from "../core/errors";

const tzOpt = tx("timezone", "UTC", "IANA time zone name.", "ឈ្មោះល្វែងម៉ោង IANA។");
const zoneOf = (o: Opts): string => {
  const z = line(o, "timezone", "UTC");
  if (!validZone(z)) fail("bBadZone", { value: z.slice(0, 40) });
  return z;
};
const region = tx("region", "europe-west1", "Region.", "តំបន់។");
const regionOf = (o: Opts): string => {
  const r = line(o, "region", "europe-west1");
  if (!/^[a-z]+-[a-z]+\d+$/.test(r)) fail("bBadName", { name: "region" });
  return r;
};

const azFn = mk({
  kh: "កម្មវិធីបង្កើត Azure Functions Timer Trigger",
  subj: [
    "an Azure Functions timer trigger (function.json and a C# / Python binding) with an NCRONTAB schedule",
    "timer trigger របស់ Azure Functions (function.json និង binding C# / Python) ជាមួយកាលវិភាគ NCRONTAB",
  ],
  lim: cloudLim(
    "Azure Functions NCRONTAB has six fields with SECONDS first; the time zone is UTC unless the app setting WEBSITE_TIME_ZONE is set. The timer runs once per schedule across scaled-out instances (a blob lease) and RunOnStartup is for development only.",
    "NCRONTAB របស់ Azure Functions មាន 6 វាលដែលវិនាទីមុន ល្វែងម៉ោងជា UTC លុះត្រាតែកំណត់ការកំណត់កម្មវិធី WEBSITE_TIME_ZONE។ timer រត់មួយដងក្នុងមួយកាលវិភាគលើ instance ច្រើន។",
  ),
  opts: [
    schedOpt(
      "0 30 2 * * *",
      "NCRONTAB (six fields, seconds first) or a Unix 5-field cron (converted).",
      "NCRONTAB (6 វាល វិនាទីមុន) ឬ cron Unix 5 វាល (បម្លែង)។",
    ),
    tx("name", "TimerFn", "Function name.", "ឈ្មោះមុខងារ។"),
    se("language", ["csharp", "python"], "csharp", "Language of the example.", "ភាសានៃឧទាហរណ៍។"),
  ],
  s: [{}, { schedule: "*/15 * * * *", name: "Poller", language: "python" }],
  rel: ["azure-logic-apps-recurrence-generator", "github-actions-scheduled-workflow-generator", "aws-lambda-scheduled-trigger-generator"],
  refs: ["azure-ncrontab"],
  run: (o) => {
    const s = platformSchedule(o, "azure", "0 30 2 * * *");
    const n = line(o, "name", "TimerFn");
    if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(n)) fail("bBadName", { name: "name" });
    if (o.choice("language", ["csharp", "python"], "csharp") === "python")
      return out(
        `${comment(s.notes)}# function_app.py (Python v2 model)
import logging
import azure.functions as func

app = func.FunctionApp()

@app.timer_trigger(schedule=${JSON.stringify(s.expr)}, arg_name="timer", run_on_startup=False, use_monitor=True)
def ${n}(timer: func.TimerRequest) -> None:
    if timer.past_due:
        logging.warning("timer is running late")
    # TODO: the work of the job
`,
        "function_app.py",
      );
    return out(
      `${comment(s.notes, "//")}// C# isolated worker
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;

public class ${n}(ILogger<${n}> log)
{
    [Function(nameof(${n}))]
    public void Run([TimerTrigger(${JSON.stringify(s.expr)}, RunOnStartup = false)] TimerInfo timer)
    {
        if (timer.IsPastDue) log.LogWarning("timer is running late");
        // TODO: the work of the job
    }
}
// Time zone: set the app setting WEBSITE_TIME_ZONE (for example "SE Asia Standard Time" on Windows plans, "Asia/Bangkok" on Linux).
`,
      `${n}.cs`,
    );
  },
});

const logicApps = mk({
  kh: "កម្មវិធីបង្កើត Azure Logic Apps Recurrence",
  subj: [
    "an Azure Logic Apps Recurrence trigger JSON (frequency, interval, schedule, time zone)",
    "JSON trigger Recurrence របស់ Azure Logic Apps (frequency interval schedule និងល្វែងម៉ោង)",
  ],
  lim: cloudLim(
    "Logic Apps Recurrence does not use cron: it takes frequency, interval and an optional schedule with hours, minutes and weekDays. Only schedules that fit that shape (every N minutes/hours, or a daily/weekly set of times) can be produced; others are refused with the reason. Time zone names are Windows names.",
    "Logic Apps Recurrence មិនប្រើ cron ទេ៖ វាយក frequency interval និង schedule ស្រេចចិត្តដែលមាន hours minutes និង weekDays។ មានតែកាលវិភាគដែលសមនឹងទម្រង់នោះប៉ុណ្ណោះអាចបង្កើតបាន។ ឈ្មោះល្វែងម៉ោងជាឈ្មោះ Windows។",
  ),
  opts: [schedOpt("30 2 * * 1-5"), tx("timeZone", "SE Asia Standard Time", "Windows time zone name.", "ឈ្មោះល្វែងម៉ោង Windows។")],
  s: [{}, { schedule: "*/10 * * * *", timeZone: "UTC" }],
  rel: ["azure-functions-timer-trigger-generator", "azure-devops-scheduled-pipeline-generator", "aws-rate-expression-generator"],
  refs: ["azure-ncrontab"],
  run: (o) => {
    const s = platformSchedule(o, "unix", "30 2 * * 1-5");
    const p = partsOf(s.cron);
    const f = s.cron.fields;
    const tz = line(o, "timeZone", "SE Asia Standard Time");
    if (!/^[A-Za-z0-9 ().,+-]{1,60}$/.test(tz)) fail("bBadName", { name: "timeZone" });
    if (!p || !f.dom.star || !f.month.star)
      fail("bConvert", {
        detail:
          "Recurrence cannot express day-of-month or month restrictions with cron; use a Unix cron with only minute, hour and weekday",
      });
    let rec: Record<string, unknown>;
    const step = /^\*\/(\d+)$/.exec(p.minute);
    if (f.hour.star && f.dow.star && step) rec = { frequency: "Minute", interval: Number(step[1]) };
    else if (f.hour.star && f.dow.star && f.minute.values.length === 1)
      rec = { frequency: "Hour", interval: 1, schedule: { minutes: f.minute.values } };
    else {
      rec = {
        frequency: f.dow.star ? "Day" : "Week",
        interval: 1,
        schedule: {
          hours: f.hour.values,
          minutes: f.minute.values,
          ...(f.dow.star
            ? {}
            : { weekDays: f.dow.values.map((d) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]) }),
        },
      };
    }
    const j = {
      definition: {
        $schema: "https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#",
        triggers: { Recurrence: { type: "Recurrence", recurrence: { ...rec, timeZone: tz } } },
        actions: {},
        contentVersion: "1.0.0.0",
      },
    };
    return out(`${JSON.stringify(j, null, 2)}\n`, "logic-app-recurrence.json", { notes: s.notes });
  },
});

const gcpScheduler = mk({
  kh: "កម្មវិធីបង្កើត Google Cloud Scheduler Job",
  subj: [
    "gcloud commands that create a Cloud Scheduler HTTP job with OIDC authentication and a retry policy",
    "ពាក្យបញ្ជា gcloud ដែលបង្កើតការងារ HTTP របស់ Cloud Scheduler ជាមួយការផ្ទៀងផ្ទាត់ OIDC និងគោលនយោបាយព្យាយាមឡើងវិញ",
  ],
  sensitive: true,
  lim: cloudLim(
    "Cloud Scheduler uses unix-cron with an explicit time zone; the shortest interval is one minute. The target URL must not contain a token (a URL with credentials or token parameters is refused): use OIDC with a service account instead. Run the commands yourself after review.",
    "Cloud Scheduler ប្រើ cron ទម្រង់ unix ជាមួយល្វែងម៉ោងច្បាស់លាស់ ចន្លោះខ្លីបំផុតមួយនាទី។ URL គោលដៅមិនត្រូវមាន token ទេ (URL ដែលមានព័ត៌មានសម្ងាត់ត្រូវបានបដិសេធ)៖ ប្រើ OIDC ជាមួយ service account ជំនួស។",
  ),
  opts: [
    schedOpt("0 */6 * * *"),
    tzOpt,
    tx("name", "nightly-job", "Job name.", "ឈ្មោះការងារ។"),
    tx(
      "url",
      "https://example.com/tasks/run",
      "HTTPS endpoint to call (no credentials or tokens in it).",
      "ចំណុចបញ្ចប់ HTTPS ដែលត្រូវហៅ (គ្មានព័ត៌មានសម្ងាត់)។",
    ),
    tx(
      "serviceAccount",
      "scheduler@my-project.iam.gserviceaccount.com",
      "Service account for the OIDC token.",
      "service account សម្រាប់ token OIDC។",
    ),
    region,
    nu("retries", 3, 0, 5, "Retry count.", "ចំនួនព្យាយាមឡើងវិញ។"),
  ],
  s: [{}, { schedule: "30 3 * * 1", timezone: "Asia/Phnom_Penh", name: "weekly", retries: 0, region: "asia-southeast1" }],
  rel: [
    "google-cloud-run-scheduled-job-generator",
    "google-cloud-functions-scheduled-trigger-generator",
    "aws-eventbridge-scheduler-generator",
  ],
  refs: ["cloud-scheduler"],
  run: (o) => {
    const s = platformSchedule(o, "gcp", "0 */6 * * *");
    const sa = line(o, "serviceAccount", "scheduler@my-project.iam.gserviceaccount.com");
    if (!/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.gserviceaccount\.com$/.test(sa)) fail("bBadName", { name: "serviceAccount" });
    return out(
      `${comment(s.notes)}gcloud scheduler jobs create http ${shq(resName(o, "name", "nightly-job"))} \\
  --location=${shq(regionOf(o))} \\
  --schedule=${shq(s.expr)} \\
  --time-zone=${shq(zoneOf(o))} \\
  --uri=${shq(safeUrl(o, "url", "https://example.com/tasks/run"))} \\
  --http-method=POST \\
  --oidc-service-account-email=${shq(sa)} \\
  --max-retry-attempts=${o.int("retries", 3, 0, 5)} \\
  --attempt-deadline=180s
# Dry review: gcloud scheduler jobs describe NAME --location=REGION   Pause: gcloud scheduler jobs pause NAME
`,
      "scheduler-job.sh",
    );
  },
});

const cloudRun = mk({
  kh: "កម្មវិធីបង្កើត Google Cloud Run Scheduled Job",
  subj: [
    "gcloud commands for a Cloud Run job and the Cloud Scheduler trigger that executes it",
    "ពាក្យបញ្ជា gcloud សម្រាប់ការងារ Cloud Run និង trigger Cloud Scheduler ដែលប្រតិបត្តិវា",
  ],
  lim: cloudLim(
    "A Cloud Run job is executed by a Cloud Scheduler HTTP job calling the Cloud Run Admin API run endpoint with an OAuth service account; task timeout default is 10 minutes. Image and project names are placeholders.",
    "ការងារ Cloud Run ត្រូវបានប្រតិបត្តិដោយការងារ HTTP របស់ Cloud Scheduler ដែលហៅ endpoint run របស់ Cloud Run Admin API ជាមួយ OAuth service account។",
  ),
  opts: [
    schedOpt("0 2 * * *"),
    tzOpt,
    tx("name", "report-job", "Cloud Run job name.", "ឈ្មោះការងារ Cloud Run។"),
    tx("image", "europe-docker.pkg.dev/my-project/repo/job:latest", "Container image.", "image container។"),
    tx("project", "my-project", "Project id.", "លេខសម្គាល់គម្រោង។"),
    region,
    tx(
      "serviceAccount",
      "scheduler@my-project.iam.gserviceaccount.com",
      "Service account that may run the job.",
      "service account ដែលអាចរត់ការងារ។",
    ),
    nu("timeout", 600, 1, 86400, "Task timeout seconds.", "ពេលកំណត់ task វិនាទី។"),
  ],
  s: [{}, { schedule: "*/30 * * * *", name: "sync-job", project: "acme-prod", region: "asia-southeast1", timeout: 300 }],
  rel: ["google-cloud-scheduler-job-generator", "google-cloud-functions-scheduled-trigger-generator", "kubernetes-cronjob-yaml-generator"],
  refs: ["cloud-run-jobs-schedule", "cloud-scheduler"],
  run: (o) => {
    const s = platformSchedule(o, "gcp", "0 2 * * *");
    const n = resName(o, "name", "report-job");
    const img = line(o, "image", "europe-docker.pkg.dev/my-project/repo/job:latest");
    const pr = line(o, "project", "my-project");
    const sa = line(o, "serviceAccount", "scheduler@my-project.iam.gserviceaccount.com");
    if (
      !/^[A-Za-z0-9][A-Za-z0-9._\-/:@]{0,255}$/.test(img) ||
      !/^[a-z][a-z0-9-]{4,29}$/.test(pr) ||
      !/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.gserviceaccount\.com$/.test(sa)
    )
      fail("bBadName", { name: "image" });
    const r = regionOf(o);
    return out(
      `${comment(s.notes)}gcloud run jobs create ${shq(n)} --image=${shq(img)} --region=${shq(r)} --project=${shq(pr)} --task-timeout=${o.int("timeout", 600, 1, 86400)}s --max-retries=1

gcloud scheduler jobs create http ${shq(`${n}-trigger`)} \\
  --location=${shq(r)} --project=${shq(pr)} \\
  --schedule=${shq(s.expr)} --time-zone=${shq(zoneOf(o))} \\
  --uri=${shq(`https://${r}-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/${pr}/jobs/${n}:run`)} \\
  --http-method=POST \\
  --oauth-service-account-email=${shq(sa)}
`,
      "cloud-run-job.sh",
    );
  },
});

const gcpFn = mk({
  kh: "កម្មវិធីបង្កើត Google Cloud Functions Scheduled Trigger",
  subj: [
    "gcloud commands for a Pub/Sub topic, a Cloud Scheduler job and a function triggered by it",
    "ពាក្យបញ្ជា gcloud សម្រាប់ Pub/Sub topic ការងារ Cloud Scheduler និងមុខងារដែលត្រូវបានកេះដោយវា",
  ],
  lim: cloudLim(
    "Uses the Pub/Sub pattern: Cloud Scheduler publishes to a topic and a 2nd-gen function with --trigger-topic runs. Runtime and entry point are examples.",
    "ប្រើលំនាំ Pub/Sub៖ Cloud Scheduler បោះផ្សាយទៅ topic ហើយមុខងារជំនាន់ទី 2 ដែលមាន --trigger-topic រត់។",
  ),
  opts: [
    schedOpt("*/5 * * * *"),
    tzOpt,
    tx("name", "tick", "Base name for topic, job and function.", "ឈ្មោះមូលដ្ឋានសម្រាប់ topic ការងារ និងមុខងារ។"),
    se("runtime", ["python312", "nodejs20", "go122", "java21"], "python312", "Runtime.", "runtime។"),
    region,
    tx("entryPoint", "handler", "Entry point.", "ចំណុចចូល។"),
  ],
  s: [{}, { schedule: "0 8 * * 1-5", name: "morning", runtime: "nodejs20", entryPoint: "run" }],
  rel: ["google-cloud-scheduler-job-generator", "google-cloud-run-scheduled-job-generator", "aws-lambda-scheduled-trigger-generator"],
  refs: ["cloud-scheduler"],
  run: (o) => {
    const s = platformSchedule(o, "gcp", "*/5 * * * *");
    const n = resName(o, "name", "tick");
    const ep = line(o, "entryPoint", "handler");
    if (!/^[A-Za-z_][A-Za-z0-9_.]{0,63}$/.test(ep)) fail("bBadName", { name: "entryPoint" });
    const r = regionOf(o);
    return out(
      `${comment(s.notes)}gcloud pubsub topics create ${shq(`${n}-topic`)}
gcloud scheduler jobs create pubsub ${shq(`${n}-job`)} --location=${shq(r)} --schedule=${shq(s.expr)} --time-zone=${shq(zoneOf(o))} --topic=${shq(`${n}-topic`)} --message-body='tick'
gcloud functions deploy ${shq(n)} --gen2 --region=${shq(r)} --runtime=${shq(o.choice("runtime", ["python312", "nodejs20", "go122", "java21"], "python312"))} --source=. --entry-point=${shq(ep)} --trigger-topic=${shq(`${n}-topic`)}
`,
      "functions-schedule.sh",
    );
  },
});

const vercel = mk({
  kh: "កម្មវិធីបង្កើត Vercel Cron Job",
  subj: ["a vercel.json crons block and a protected route handler", "ប្លុក crons របស់ vercel.json និង route handler ដែលត្រូវបានការពារ"],
  lim: cloudLim(
    "Vercel Cron: five-field cron expression in UTC only, no named days or months and no seconds; day-of-month and day-of-week cannot both be restricted. Vercel calls your path with a GET and, if you set CRON_SECRET, an Authorization Bearer header (verify it). Limits depend on the plan.",
    "Vercel Cron៖ កន្សោម cron 5 វាលតែ UTC គ្មានឈ្មោះថ្ងៃ ឬខែ និងគ្មានវិនាទី ថ្ងៃនៃខែ និងថ្ងៃក្នុងសប្តាហ៍មិនអាចកំណត់ទាំងពីរបានទេ។ Vercel ហៅផ្លូវរបស់អ្នកជាមួយ GET និង Authorization Bearer ប្រសិនបើកំណត់ CRON_SECRET។",
  ),
  opts: [schedOpt("0 5 * * *"), tx("path", "/api/cron", "Route path Vercel calls.", "ផ្លូវ route ដែល Vercel ហៅ។")],
  s: [{}, { schedule: "*/10 * * * *", path: "/api/cron/sync" }],
  rel: ["cloudflare-cron-trigger-generator", "github-actions-scheduled-workflow-generator", "aws-eventbridge-rule-generator"],
  refs: ["github-actions-schedule"],
  run: (o) => {
    const s = platformSchedule(o, "unix", "0 5 * * *");
    const p = partsOf(s.cron);
    if (!p || p.bothDays || /[A-Za-z]/.test(s.expr)) fail("bConvert", { detail: "Vercel does not accept day names or both day fields" });
    const path = line(o, "path", "/api/cron");
    if (!/^\/[A-Za-z0-9._~/-]*$/.test(path)) fail("bBadPath", { value: path.slice(0, 40) });
    return out(
      `${comment(s.notes, "//")}// vercel.json
${JSON.stringify({ crons: [{ path, schedule: s.expr }] }, null, 2)}

// app/${path.replace(/^\//, "")}/route.ts (Next.js App Router)
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== \`Bearer \${secret}\`) {
    return new Response("Unauthorized", { status: 401 });
  }
  // TODO: the work of the job
  return Response.json({ ok: true });
}
// Set CRON_SECRET in the project environment variables. Times are UTC.
`,
      "vercel-cron.txt",
    );
  },
});

/** Cloudflare counts weekdays 1 = Sunday, unlike cron's 0 = Sunday, so numbers are written as names it cannot misread. */
function cloudflareDays(expr: string): string {
  const names = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const f = expr.trim().split(/\s+/);
  if (f.length !== 5) return expr;
  f[4] = f[4]
    .split(",")
    .map((token) => {
      const m = /^(\d)(?:-(\d))?(\/\d+)?(L|#\d)?$/i.exec(token);
      if (!m) return token;
      const [, from, to, step = "", tail = ""] = m;
      // a range that ends on 7 (Sunday again) would run backwards as names, so it is listed day by day
      if (to === "7") {
        const days: string[] = [];
        for (let d = Number(from); d <= 7; d += Number(step.slice(1) || 1)) days.push(names[d % 7]);
        return days.join(",");
      }
      return names[Number(from) % 7] + (to === undefined ? "" : `-${names[Number(to)]}`) + step + tail;
    })
    .join(",");
  return f.join(" ");
}

const cloudflare = mk({
  kh: "កម្មវិធីបង្កើត Cloudflare Cron Trigger",
  subj: [
    "a wrangler.toml cron trigger and the scheduled() handler of a Worker",
    "cron trigger នៃ wrangler.toml និង handler scheduled() របស់ Worker",
  ],
  lim: cloudLim(
    "Cloudflare Workers Cron Triggers use five-field cron in UTC; day names are accepted, the shortest interval is one minute, and the handler is called as scheduled(controller, env, ctx). The Worker name and date are examples.",
    "Cloudflare Workers Cron Triggers ប្រើ cron 5 វាលជា UTC ទទួលឈ្មោះថ្ងៃ ចន្លោះខ្លីបំផុតមួយនាទី ហើយ handler ត្រូវបានហៅជា scheduled(controller, env, ctx)។",
  ),
  opts: [
    schedOpt("*/15 * * * *"),
    tx("name", "my-worker", "Worker name.", "ឈ្មោះ Worker។"),
    se("style", ["modules", "toml-only"], "modules", "Handler style.", "របៀប handler។"),
  ],
  s: [{}, { schedule: "0 0 * * mon", name: "weekly-job" }],
  rel: ["vercel-cron-job-generator", "aws-eventbridge-rule-generator", "github-actions-scheduled-workflow-generator"],
  refs: ["github-actions-schedule"],
  run: (o) => {
    const s = platformSchedule(o, "unix", "*/15 * * * *");
    const n = resName(o, "name", "my-worker");
    return out(
      `${comment(s.notes)}# wrangler.toml
name = ${JSON.stringify(n)}
main = "src/index.ts"
compatibility_date = "2025-01-01"

[triggers]
crons = [${JSON.stringify(cloudflareDays(s.expr))}]

// src/index.ts
export default {
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    // controller.cron is the expression that fired; controller.scheduledTime is the planned time (ms)
    ctx.waitUntil(doWork(env));
  },
};
async function doWork(env: Env) { /* TODO */ }
// Test locally: wrangler dev --test-scheduled   then   curl "http://localhost:8787/__scheduled?cron=*+*+*+*+*"
`,
      "wrangler.toml",
    );
  },
});

// ------------------------------------------------------------------------------------------------- scheduled CI/CD jobs
type Kind = "deployment" | "test" | "security-scan" | "backup" | "cleanup";
interface KindInfo {
  slug: string;
  kh: string;
  what: [string, string];
  def: string;
  cmd: string;
  sample: string;
}
const KINDS: Record<Kind, KindInfo> = {
  deployment: {
    slug: "scheduled-ci-cd-deployment-generator",
    kh: "កម្មវិធីបង្កើត Scheduled CI/CD Deployment",
    what: [
      "a scheduled deployment job (staging by default, production behind a protected environment)",
      "ការងារដាក់ឲ្យប្រើតាមកាលវិភាគ (staging តាមលំនាំដើម production នៅពីក្រោយ environment ដែលបានការពារ)",
    ],
    def: "0 6 * * 1-5",
    cmd: "./scripts/deploy.sh",
    sample: "make deploy-staging",
  },
  test: {
    slug: "scheduled-ci-cd-test-generator",
    kh: "កម្មវិធីបង្កើត Scheduled CI/CD Test",
    what: ["a scheduled test job (nightly regression run)", "ការងារសាកល្បងតាមកាលវិភាគ (ការរត់ regression រាល់យប់)"],
    def: "0 1 * * *",
    cmd: "npm ci && npm test",
    sample: "pytest -q",
  },
  "security-scan": {
    slug: "scheduled-ci-cd-security-scan-generator",
    kh: "កម្មវិធីបង្កើត Scheduled CI/CD Security Scan",
    what: ["a scheduled dependency and image security scan job", "ការងារស្កេនសុវត្ថិភាពភាពអាស្រ័យ និង image តាមកាលវិភាគ"],
    def: "0 3 * * 1",
    cmd: "npm audit --audit-level=high",
    sample: "trivy fs --exit-code 1 --severity HIGH,CRITICAL .",
  },
  backup: {
    slug: "scheduled-ci-cd-backup-generator",
    kh: "កម្មវិធីបង្កើត Scheduled CI/CD Backup",
    what: [
      "a scheduled backup job that reads credentials from the platform secret store",
      "ការងារបម្រុងទុកតាមកាលវិភាគដែលអានព័ត៌មានសម្ងាត់ពីកន្លែងផ្ទុកអាថ៌កំបាំងរបស់វេទិកា",
    ],
    def: "30 2 * * *",
    cmd: "./scripts/backup.sh",
    sample: "./scripts/backup.sh --target s3",
  },
  cleanup: {
    slug: "scheduled-ci-cd-cleanup-generator",
    kh: "កម្មវិធីបង្កើត Scheduled CI/CD Cleanup",
    what: [
      "a scheduled cleanup job that LISTS what would be removed first and removes only when you opt in",
      "ការងារសម្អាតតាមកាលវិភាគដែលបង្ហាញបញ្ជីអ្វីដែលនឹងត្រូវលុបជាមុន ហើយលុបតែពេលអ្នកជ្រើស",
    ],
    def: "0 4 * * 0",
    cmd: "./scripts/cleanup.sh",
    sample: "./scripts/cleanup.sh --older-than 30d",
  },
};
const ciKind = (k: Kind): CronTool =>
  mk({
    kh: KINDS[k].kh,
    subj: [KINDS[k].what[0], KINDS[k].what[1]],
    lim: cloudLim(
      "Writes a GitHub Actions workflow or a GitLab CI job. GitHub schedules are UTC with a 5-minute minimum and may be delayed; GitLab schedules are created in the project settings and the YAML only selects the job.",
      "សរសេរ workflow របស់ GitHub Actions ឬការងារ GitLab CI។ កាលវិភាគ GitHub ជា UTC ចន្លោះអប្បបរមា 5 នាទី ហើយអាចពន្យារ កាលវិភាគ GitLab ត្រូវបានបង្កើតក្នុងការកំណត់គម្រោង។",
    ),
    opts: [
      se("platform", ["github", "gitlab"], "github", "CI platform.", "វេទិកា CI។"),
      schedOpt(KINDS[k].def),
      tx("name", `scheduled-${k}`, "Job name.", "ឈ្មោះការងារ។"),
      tx("command", KINDS[k].cmd, "Command (one line).", "ពាក្យបញ្ជា (មួយបន្ទាត់)។"),
      ...(k === "cleanup"
        ? [
            bo(
              "confirm",
              false,
              "Run the removing command; off = dry-run only (the command gets --dry-run).",
              "រត់ពាក្យបញ្ជាលុប៖ បិទ = សាកល្បងតែប៉ុណ្ណោះ (ពាក្យបញ្ជាទទួល --dry-run)។",
            ),
          ]
        : []),
      ...(k === "deployment"
        ? [
            tx(
              "environment",
              "staging",
              "Environment name (use a protected environment for production).",
              "ឈ្មោះ environment (ប្រើ environment ដែលបានការពារសម្រាប់ production)។",
            ),
          ]
        : []),
    ],
    s: [{}, { platform: "gitlab", name: `nightly-${k}`, command: KINDS[k].sample }],
    rel: ["github-actions-scheduled-workflow-generator", "gitlab-ci-scheduled-pipeline-generator", "jenkins-scheduled-build-generator"],
    refs: ["github-actions-schedule", "gitlab-pipeline-schedules"],
    run: (o) => {
      const gh = o.choice("platform", ["github", "gitlab"], "github") === "github";
      const s = platformSchedule(o, gh ? "github" : "gitlab", KINDS[k].def);
      const name = resName(o, "name", `scheduled-${k}`);
      let cmd = line(o, "command", KINDS[k].cmd, true);
      if (k === "cleanup" && !o.bool("confirm", false)) cmd = `${cmd} --dry-run`;
      const secretNote =
        k === "backup" ? "# Credentials come from the platform secret store (secrets.* / CI/CD variables), never from this file.\n" : "";
      if (gh) {
        const job: Record<string, unknown> = {
          "runs-on": "ubuntu-latest",
          "timeout-minutes": 30,
          ...(k === "deployment" ? { environment: line(o, "environment", "staging") } : {}),
          steps: [{ uses: "actions/checkout@v4" }, { name: k, run: cmd }],
        };
        return out(
          `${comment(s.notes)}${secretNote}${YAML({ name, on: { schedule: [{ cron: s.expr }], workflow_dispatch: {} }, permissions: { contents: "read" }, concurrency: { group: name, "cancel-in-progress": false }, jobs: { [k]: job } })}\n`,
          `${name}.yml`,
        );
      }
      return out(
        `${comment(s.notes)}${secretNote}${YAML({ [name]: { stage: "test", script: [cmd], rules: [{ if: '$CI_PIPELINE_SOURCE == "schedule"' }], ...(k === "deployment" ? { environment: line(o, "environment", "staging") } : {}) } })}\n# Create the schedule in CI/CD > Schedules with cron: ${s.expr}\n`,
        `${name}.gitlab-ci.yml`,
      );
    },
  });

export const cloudMore: Record<string, CronTool> = {
  "azure-functions-timer-trigger-generator": azFn,
  "azure-logic-apps-recurrence-generator": logicApps,
  "google-cloud-scheduler-job-generator": gcpScheduler,
  "google-cloud-run-scheduled-job-generator": cloudRun,
  "google-cloud-functions-scheduled-trigger-generator": gcpFn,
  "vercel-cron-job-generator": vercel,
  "cloudflare-cron-trigger-generator": cloudflare,
  ...Object.fromEntries((Object.keys(KINDS) as Kind[]).map((k) => [KINDS[k].slug, ciKind(k)])),
};
