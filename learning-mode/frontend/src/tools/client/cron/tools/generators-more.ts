/* Cron expression generators (part 2): CI and cloud platforms and language libraries. */
import { T, mk, FROM } from "../core/a-kit";
import { FIELD_OPTS, f, platform, platformOpts, sourceLine, toUtcLine } from "../core/a-gen";
import { emitSchedule } from "../core/a-sched";
import { nlToCron, NL_FORMS } from "../core/a-nl";
import { parseCron } from "../core/cron-parse";
import { convertCron } from "../core/cron-format";
import { countOpt, fromOpt, langOf, langOpt, numOpt, say, selOpt, stop, tzOpt } from "../core/cron-common";
import { out, type CronTool, type Sample } from "../core/spec";
import { UTC } from "../core/cron-zone";
import { GEN_LIMIT, NAMES } from "./generators-util";
import { parseDays } from "../core/a-sched";

const B: Sample = { minute: "30", hour: "8", dom: "*", month: "*", days: "mon-fri", from: FROM };
const S2 = (extra: Sample): Sample => ({ ...B, ...extra });
const L = (extra: [string, string]) => T(`${GEN_LIMIT[0]} ${extra[0]}`, `${GEN_LIMIT[1]} ${extra[1]}`);
const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
const daysNames = (o: Parameters<CronTool["run"]>[0]) => {
  const d = (o.str("days", "*") ?? "*").trim();
  return d === "*" ? null : parseDays(d).map((x) => NAMES[x].toLowerCase());
};

export const generatorMoreTools: Record<string, CronTool> = {
  "github-actions-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron GitHub Actions",
    ov: T(
      "Writes the on: schedule: - cron: block of a GitHub Actions workflow. GitHub runs schedules in UTC only, so a local time is converted to UTC and the daylight saving problem is flagged.",
      "សរសេរប្លុក on: schedule: - cron: នៃ workflow របស់ GitHub Actions។ GitHub ដំណើរការកាលវិភាគជា UTC ប៉ុណ្ណោះ ដូច្នេះម៉ោងក្នុងតំបន់ត្រូវបម្លែងទៅ UTC ហើយបញ្ហាម៉ោងរដូវក្តៅត្រូវបានសម្គាល់។",
    ),
    use: T(
      "Use it for nightly builds, dependency checks and report workflows.",
      "ប្រើសម្រាប់ការបង្កើតពេលយប់ ការពិនិត្យ dependency និង workflow របាយការណ៍។",
    ),
    lim: L([
      "Scheduled workflows run on the default branch, can be delayed at busy times (start of the hour), and are disabled after 60 days without repository activity in public repositories. The shortest interval is 5 minutes. Syntax only: nothing is pushed.",
      "workflow តាមកាលវិភាគដំណើរការលើ branch លំនាំដើម អាចយឺតពេលមមាញឹក (ដើមម៉ោង) ហើយត្រូវបានបិទបន្ទាប់ពី 60 ថ្ងៃគ្មានសកម្មភាព repository សាធារណៈ។ ចន្លោះខ្លីបំផុត 5 នាទី។ ត្រឹមតែវាក្យសម្ព័ន្ធ គ្មានអ្វីត្រូវបាន push ទេ។",
    ]),
    opts: platformOpts(),
    s: [B, S2({ minute: "0", hour: "8", timezone: "Asia/Phnom_Penh" })],
    rel: [
      "github-actions-cron-validator",
      "cron-to-github-actions-schedule-converter",
      "cron-local-time-to-utc-converter",
      "gitlab-ci-cron-generator",
    ],
    refs: ["github-actions-schedule", "iana-tz", "man-crontab-5"],
    run: (o) => {
      const { lines, warn } = toUtcLine(o, sourceLine(o));
      const rr = lines.map((l) => parseCron(l, "unix"));
      if (rr.some((r) => !r.ok)) stop(["The expression is not valid.", "កន្សោមមិនត្រឹមត្រូវ។"]);
      const text = `on:\n  schedule:\n${lines.map((l) => `    - cron: "${l}"`).join("\n")}\n  workflow_dispatch:  # manual run button`;
      return emitSchedule(o, {
        srcs: lines,
        target: "github",
        zone: UTC,
        extra: [{ title: ["GitHub Actions workflow", "workflow របស់ GitHub Actions"], text }],
        notes: warn ? [warn] : [],
        file: "github-schedule.yml",
      });
    },
  }),
  "gitlab-ci-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron GitLab CI",
    ov: T(
      "Writes the values for a GitLab pipeline schedule (Interval Pattern and Cron Timezone) and the .gitlab-ci.yml rule that limits a job to scheduled pipelines.",
      "សរសេរតម្លៃសម្រាប់ pipeline schedule របស់ GitLab (Interval Pattern និង Cron Timezone) និងច្បាប់ .gitlab-ci.yml ដែលកំណត់ការងារទៅ scheduled pipeline ប៉ុណ្ណោះ។",
    ),
    use: T(
      "Use it to create a nightly or weekly pipeline in the GitLab web interface or API.",
      "ប្រើដើម្បីបង្កើត pipeline ពេលយប់ ឬប្រចាំសប្តាហ៍ក្នុងចំណុចប្រទាក់ web ឬ API របស់ GitLab។",
    ),
    lim: L([
      "The schedule is created in GitLab (Build > Pipeline schedules), not in the YAML file. GitLab.com runs schedules at most every 60 minutes unless the instance changes it, and a busy instance may start them a few minutes late.",
      "កាលវិភាគត្រូវបានបង្កើតក្នុង GitLab (Build > Pipeline schedules) មិនមែនក្នុងឯកសារ YAML ទេ។ GitLab.com ដំណើរការកាលវិភាគយ៉ាងច្រើនរាល់ 60 នាទី លុះត្រាតែ instance ប្តូរ ហើយ instance មមាញឹកអាចចាប់ផ្តើមយឺតពីរបីនាទី។",
    ]),
    opts: platformOpts(),
    s: [B, S2({ minute: "0", hour: "2", days: "*", timezone: "Asia/Phnom_Penh" })],
    rel: ["gitlab-ci-cron-validator", "cron-to-gitlab-ci-schedule-converter", "github-actions-cron-generator", "cron-time-zone-converter"],
    refs: ["gitlab-pipeline-schedules", "iana-tz"],
    run: (o) =>
      platform(o, "gitlab", (e, c) => ({
        title: ["GitLab pipeline schedule", "កាលវិភាគ pipeline របស់ GitLab"],
        text: `Interval Pattern (custom): ${e[0]}\nCron Timezone: ${c.zone}\n\n# .gitlab-ci.yml: run a job only in scheduled pipelines\nnightly-job:\n  rules:\n    - if: $CI_PIPELINE_SOURCE == "schedule"\n  script:\n    - echo "scheduled run"`,
      })),
  }),
  "jenkins-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron Jenkins",
    ov: T(
      "Writes the Jenkins cron trigger for a Jenkinsfile and the Jenkins H (hash) form, which spreads jobs over time instead of starting them all at minute 0.",
      "សរសេរ cron trigger របស់ Jenkins សម្រាប់ Jenkinsfile និងទម្រង់ H (hash) របស់ Jenkins ដែលបែងចែកការងារតាមពេលវេលា ជំនួសការចាប់ផ្តើមទាំងអស់នៅនាទី 0។",
    ),
    use: T(
      "Use it for pipeline triggers { cron(...) } and freestyle job 'Build periodically'.",
      "ប្រើសម្រាប់ triggers { cron(...) } របស់ pipeline និង 'Build periodically' របស់ freestyle job។",
    ),
    lim: L([
      "Jenkins H is a hash of the job name, so the real minute differs per job; the run list uses a stand-in value and is only an example. Jenkins uses the controller's time zone unless TZ= is set in the field.",
      "H របស់ Jenkins គឺជា hash នៃឈ្មោះការងារ ដូច្នេះនាទីពិតខុសតាមការងារ បញ្ជីការដំណើរការប្រើតម្លៃតំណាង ហើយគ្រាន់តែជាឧទាហរណ៍។ Jenkins ប្រើតំបន់ម៉ោងរបស់ controller លុះត្រាតែកំណត់ TZ= ក្នុងវាល។",
    ]),
    opts: platformOpts(
      selOpt(
        "hash",
        ["no", "yes"],
        "yes",
        "Use H for the minute so Jenkins spreads the load (recommended).",
        "ប្រើ H សម្រាប់នាទី ដើម្បីឱ្យ Jenkins បែងចែកបន្ទុក (ណែនាំ)។",
      ),
      f("name", "my-job", "Job name used in the snippet.", "ឈ្មោះការងារដែលប្រើក្នុង snippet។"),
    ),
    s: [B, S2({ minute: "0", hour: "2", days: "*", hash: "no", timezone: "Asia/Phnom_Penh" })],
    rel: [
      "jenkins-cron-validator",
      "cron-to-github-actions-schedule-converter",
      "standard-5-field-cron-generator",
      "cron-special-character-inspector",
    ],
    refs: ["jenkins-cron", "iana-tz"],
    run: (o) =>
      platform(o, "jenkins", (e, c) => {
        const hashed = o.choice("hash", ["no", "yes"] as const, "yes") === "yes" ? e.map((x) => x.replace(/^(\d+)\b/, "H")) : e;
        const tz = c.zone !== "UTC" ? `TZ=${c.zone}\n` : "";
        return {
          title: ["Jenkinsfile", "Jenkinsfile"],
          text: `pipeline {\n  agent any\n  triggers {\n    cron('${tz.replace("\n", "\\n")}${hashed[0]}')\n  }\n  stages {\n    stage('Build') { steps { echo 'scheduled' } }\n  }\n}\n\n// freestyle job: "Build periodically" field\n${tz}${hashed[0]}`,
        };
      }),
  }),
  "aws-eventbridge-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron AWS EventBridge",
    ov: T(
      "Writes the EventBridge cron(...) expression with its six fields (minute, hour, day of month, month, day of week, year), the rate() alternative for fixed intervals, and the CLI and Terraform lines.",
      "សរសេរកន្សោម cron(...) របស់ EventBridge ដែលមានប្រាំមួយវាល (នាទី ម៉ោង ថ្ងៃក្នុងខែ ខែ ថ្ងៃក្នុងសប្តាហ៍ ឆ្នាំ) ជំនួស rate() សម្រាប់ចន្លោះថេរ និងបន្ទាត់ CLI និង Terraform។",
    ),
    use: T(
      "Use it for scheduled Lambda functions, ECS tasks and Step Functions.",
      "ប្រើសម្រាប់ Lambda function ECS task និង Step Functions តាមកាលវិភាគ។",
    ),
    lim: L([
      "EventBridge rules run in UTC; use EventBridge Scheduler for a time zone. One of the two day fields must be ?, so a schedule that restricts both is refused. The command text is never run.",
      "ច្បាប់ EventBridge ដំណើរការជា UTC ប្រើ EventBridge Scheduler សម្រាប់តំបន់ម៉ោង។ វាលថ្ងៃមួយក្នុងពីរត្រូវតែជា ? ដូច្នេះកាលវិភាគដែលកំណត់ទាំងពីរត្រូវបានបដិសេធ។ អត្ថបទពាក្យបញ្ជាមិនដំណើរការទេ។",
    ]),
    opts: platformOpts(f("name", "my-rule", "Rule name.", "ឈ្មោះច្បាប់។")),
    s: [B, S2({ minute: "0", hour: "18", days: "*", dom: "1" })],
    rel: [
      "aws-eventbridge-cron-validator",
      "cron-to-aws-eventbridge-schedule-converter",
      "cron-utc-to-local-time-converter",
      "quartz-cron-generator",
    ],
    refs: ["eventbridge-cron", "eventbridge-schedule", "iana-tz"],
    run: (o) =>
      platform(o, "eventbridge", (e, c) => {
        const m = /^\*\/(\d+) \* \* \* \?? ?\*?/.exec(sourceLine(o));
        const rate = m ? `rate(${m[1]} ${m[1] === "1" ? "minute" : "minutes"})` : null;
        return {
          title: ["AWS EventBridge", "AWS EventBridge"],
          text: `Schedule expression: ${e[0]}${rate ? `\nEquivalent fixed rate: ${rate}` : ""}\n\naws events put-rule --name ${c.name} --schedule-expression "${e[0]}"\n\n# Terraform\nresource "aws_cloudwatch_event_rule" "${c.name.replace(/[^A-Za-z0-9_]/g, "_")}" {\n  name                = "${c.name}"\n  schedule_expression = "${e[0]}"\n}`,
        };
      }),
  }),
  "azure-functions-ncrontab-generator": mk({
    kh: "កម្មវិធីបង្កើត NCRONTAB Azure Functions",
    ov: T(
      "Writes the six-field NCRONTAB expression (seconds first) for an Azure Functions timer trigger, with the C# attribute and function.json forms.",
      "សរសេរកន្សោម NCRONTAB ប្រាំមួយវាល (វិនាទីមុន) សម្រាប់ timer trigger របស់ Azure Functions ជាមួយទម្រង់ attribute C# និង function.json។",
    ),
    use: T("Use it for timer-triggered functions.", "ប្រើសម្រាប់ function ដែលចាប់ផ្តើមដោយ timer។"),
    lim: L([
      "Azure Functions uses UTC unless the app setting WEBSITE_TIME_ZONE is set (Windows) or TZ (Linux). NCRONTAB has no ?, L, W or #.",
      "Azure Functions ប្រើ UTC លុះត្រាតែកំណត់ app setting WEBSITE_TIME_ZONE (Windows) ឬ TZ (Linux)។ NCRONTAB គ្មាន ? L W ឬ # ទេ។",
    ]),
    opts: platformOpts(f("name", "TimerFunction", "Function name.", "ឈ្មោះ function។")),
    s: [B, S2({ minute: "*/5", hour: "*", days: "*" })],
    rel: ["azure-ncrontab-validator", "cron-to-azure-functions-schedule-converter", "6-field-cron-generator", "spring-boot-cron-generator"],
    refs: ["azure-ncrontab", "iana-tz"],
    run: (o) =>
      platform(o, "azure", (e, c) => ({
        title: ["Azure Functions", "Azure Functions"],
        text: `[Function("${c.name}")]\npublic void Run([TimerTrigger("${e[0]}")] TimerInfo timer)\n{\n    // job body\n}\n\n// function.json\n{ "bindings": [ { "name": "timer", "type": "timerTrigger", "direction": "in", "schedule": "${e[0]}" } ] }${c.zone !== "UTC" ? `\n\n// app setting: WEBSITE_TIME_ZONE=${c.zone}  (Linux: TZ=${c.zone})` : ""}`,
      })),
  }),
  "google-cloud-scheduler-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron Google Cloud Scheduler",
    ov: T(
      "Writes the unix-cron schedule and the gcloud scheduler jobs create http command for a Google Cloud Scheduler job, with the time zone flag.",
      "សរសេរកាលវិភាគ unix-cron និងពាក្យបញ្ជា gcloud scheduler jobs create http សម្រាប់ការងារ Google Cloud Scheduler ជាមួយទង់តំបន់ម៉ោង។",
    ),
    use: T(
      "Use it to call an HTTP endpoint, Pub/Sub topic or App Engine handler on a schedule.",
      "ប្រើដើម្បីហៅ HTTP endpoint ប្រធានបទ Pub/Sub ឬ handler របស់ App Engine តាមកាលវិភាគ។",
    ),
    lim: L([
      "Cloud Scheduler uses standard unix-cron five fields (also its own App Engine cron.yaml syntax, which is different). The command is only text.",
      "Cloud Scheduler ប្រើ unix-cron ស្តង់ដារប្រាំវាល (ក៏មាន cron.yaml របស់ App Engine ដែលខុសគ្នា)។ ពាក្យបញ្ជាគ្រាន់តែជាអត្ថបទ។",
    ]),
    opts: platformOpts(
      f("name", "my-job", "Job name.", "ឈ្មោះការងារ។"),
      f("uri", "https://example.com/run", "URL the job calls.", "URL ដែលការងារហៅ។"),
    ),
    s: [B, S2({ minute: "0", hour: "6", days: "*", timezone: "Asia/Phnom_Penh" })],
    rel: [
      "google-cloud-run-job-schedule-generator",
      "cloud-scheduler-time-zone-generator",
      "cron-to-google-cloud-scheduler-converter",
      "standard-5-field-cron-generator",
    ],
    refs: ["cloud-scheduler", "iana-tz"],
    run: (o) =>
      platform(o, "gcp", (e, c) => ({
        title: ["gcloud command", "ពាក្យបញ្ជា gcloud"],
        text: `gcloud scheduler jobs create http ${c.name} \\\n  --schedule="${e[0]}" \\\n  --time-zone="${c.zone}" \\\n  --uri="${q((o.str("uri", "https://example.com/run") ?? "").trim())}" \\\n  --http-method=POST`,
      })),
  }),
  "google-cloud-run-job-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគ Google Cloud Run Job",
    ov: T(
      "Writes the Cloud Scheduler job that starts a Cloud Run job through its :run endpoint, with the service account flag, and the unix-cron schedule.",
      "សរសេរការងារ Cloud Scheduler ដែលចាប់ផ្តើម Cloud Run job តាមរយៈ endpoint :run របស់វា ជាមួយទង់ service account និងកាលវិភាគ unix-cron។",
    ),
    use: T(
      "Use it to run a batch container (a Cloud Run job) every night or every hour.",
      "ប្រើដើម្បីដំណើរការ batch container (Cloud Run job) រាល់យប់ ឬរាល់ម៉ោង។",
    ),
    lim: L([
      "The service account needs the Cloud Run Invoker role on the job. Project, region and job names are placeholders you replace. The command is only text.",
      "service account ត្រូវការតួនាទី Cloud Run Invoker លើការងារ។ ឈ្មោះគម្រោង តំបន់ និងការងារជាកន្លែងដែលអ្នកជំនួស។ ពាក្យបញ្ជាគ្រាន់តែជាអត្ថបទ។",
    ]),
    opts: platformOpts(
      f("name", "run-my-job", "Scheduler job name.", "ឈ្មោះការងារ Scheduler។"),
      f("project", "my-project", "Google Cloud project id.", "លេខសម្គាល់គម្រោង Google Cloud។"),
      f("region", "asia-southeast1", "Region of the Cloud Run job.", "តំបន់នៃ Cloud Run job។"),
      f("job", "my-job", "Cloud Run job name.", "ឈ្មោះ Cloud Run job។"),
    ),
    s: [B, S2({ minute: "0", hour: "1", days: "*", timezone: "Asia/Phnom_Penh", region: "asia-southeast1" })],
    rel: [
      "google-cloud-scheduler-cron-generator",
      "cloud-scheduler-time-zone-generator",
      "cron-to-google-cloud-scheduler-converter",
      "kubernetes-cronjob-expression-generator",
    ],
    refs: ["cloud-run-jobs-schedule", "cloud-scheduler", "iana-tz"],
    run: (o) => {
      const g = (n: string, d: string) => (o.str(n, d) ?? d).trim() || d;
      return platform(o, "gcp", (e, c) => ({
        title: ["gcloud command", "ពាក្យបញ្ជា gcloud"],
        text: `gcloud scheduler jobs create http ${c.name} \\\n  --location=${g("region", "asia-southeast1")} \\\n  --schedule="${e[0]}" \\\n  --time-zone="${c.zone}" \\\n  --uri="https://${g("region", "asia-southeast1")}-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/${g("project", "my-project")}/jobs/${g("job", "my-job")}:run" \\\n  --http-method=POST \\\n  --oauth-service-account-email=scheduler@${g("project", "my-project")}.iam.gserviceaccount.com`,
      }));
    },
  }),
  "nodejs-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron Node.js",
    ov: T(
      "Writes the schedule for the node-cron package (5 fields, optional seconds) and the cron package (CronJob with seconds first), with the time zone option.",
      "សរសេរកាលវិភាគសម្រាប់ package node-cron (5 វាល វិនាទីស្រេចចិត្ត) និង package cron (CronJob ដែលមានវិនាទីមុន) ជាមួយជម្រើសតំបន់ម៉ោង។",
    ),
    use: T("Use it for in-process scheduled tasks in a Node.js service.", "ប្រើសម្រាប់កិច្ចការតាមកាលវិភាគក្នុងដំណើរការនៃសេវា Node.js។"),
    lim: L([
      "In-process schedulers run only while the Node.js process is up and are not shared across instances: with several replicas every replica runs the job. The code is only text.",
      "scheduler ក្នុងដំណើរការដំណើរការតែពេល process Node.js ដំណើរការ ហើយមិនចែករំលែករវាង instance ទេ៖ ពេលមាន replica ច្រើន replica នីមួយៗដំណើរការការងារ។ កូដគ្រាន់តែជាអត្ថបទ។",
    ]),
    opts: platformOpts(),
    s: [B, S2({ minute: "0", hour: "9", timezone: "Asia/Phnom_Penh" })],
    rel: ["python-cron-generator", "standard-5-field-cron-generator", "6-field-cron-generator", "cron-expression-validator"],
    refs: ["node-cron", "iana-tz"],
    run: (o) =>
      platform(o, "cron6", (e, c) => {
        const five = e[0].replace(/^0 /, "");
        return {
          title: ["Node.js", "Node.js"],
          text: `// node-cron\nconst cron = require('node-cron');\ncron.schedule('${five}', () => {\n  // job body\n}, { timezone: '${c.zone}' });\n\n// cron (CronJob)\nconst { CronJob } = require('cron');\nnew CronJob('${e[0]}', () => {\n  // job body\n}, null, true, '${c.zone}');`,
        };
      }),
  }),
  "python-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron Python",
    ov: T(
      "Writes Python code for APScheduler (CronTrigger with named weekdays), croniter (next run times) and python-crontab (a crontab entry).",
      "សរសេរកូដ Python សម្រាប់ APScheduler (CronTrigger ដែលមានឈ្មោះថ្ងៃ) croniter (ម៉ោងដំណើរការបន្ទាប់) និង python-crontab (ធាតុ crontab)។",
    ),
    use: T(
      "Use it to schedule jobs inside a Python application or to compute run times in a script.",
      "ប្រើដើម្បីកំណត់ពេលការងារក្នុងកម្មវិធី Python ឬគណនាម៉ោងដំណើរការក្នុងស្គ្រីប។",
    ),
    lim: L([
      "APScheduler numbers weekdays from Monday = 0 in numeric form, unlike classic cron (Sunday = 0), so the code uses weekday names. The code is only text.",
      "APScheduler រាប់ថ្ងៃពីច័ន្ទ = 0 ក្នុងទម្រង់លេខ ខុសពី cron បុរាណ (អាទិត្យ = 0) ដូច្នេះកូដប្រើឈ្មោះថ្ងៃ។ កូដគ្រាន់តែជាអត្ថបទ។",
    ]),
    opts: platformOpts(),
    s: [B, S2({ minute: "0", hour: "7", days: "*", timezone: "Asia/Phnom_Penh" })],
    rel: ["nodejs-cron-generator", "standard-5-field-cron-generator", "cron-next-n-executions-calculator", "cron-expression-validator"],
    refs: ["man-crontab-5", "iana-tz"],
    run: (o) =>
      platform(o, "unix", (e, c) => {
        const d = daysNames(o);
        const [mi, ho, dom, mo] = e[0].split(" ");
        return {
          title: ["Python", "Python"],
          text: `# APScheduler\nfrom apscheduler.schedulers.blocking import BlockingScheduler\nfrom apscheduler.triggers.cron import CronTrigger\nsched = BlockingScheduler()\nsched.add_job(job, CronTrigger(minute="${mi}", hour="${ho}", day="${dom}", month="${mo}"${d ? `, day_of_week="${d.join(",")}"` : ""}, timezone="${c.zone}"))\n\n# croniter\nfrom croniter import croniter\nfrom datetime import datetime\nit = croniter("${e[0]}", datetime.now())\nprint(it.get_next(datetime))\n\n# python-crontab\nfrom crontab import CronTab\ncron = CronTab(user=True)\njob = cron.new(command="/path/to/command")\njob.setall("${e[0]}")\n# cron.write()  # installs the entry: run it yourself only after review`,
        };
      }),
  }),
  "hangfire-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron Hangfire",
    ov: T(
      "Writes the Hangfire RecurringJob.AddOrUpdate call with the cron expression and a TimeZoneInfo, using the 5-field form that Hangfire (Cronos) reads.",
      "សរសេរការហៅ RecurringJob.AddOrUpdate របស់ Hangfire ជាមួយកន្សោម cron និង TimeZoneInfo ដោយប្រើទម្រង់ 5 វាលដែល Hangfire (Cronos) អាន។",
    ),
    use: T("Use it for recurring background jobs in an ASP.NET application.", "ប្រើសម្រាប់ការងារផ្ទៃខាងក្រោយដដែលៗក្នុងកម្មវិធី ASP.NET។"),
    lim: L([
      "Hangfire uses the Cronos library: five fields (an optional sixth seconds field when enabled), and it accepts L, W and #. Time zone ids are Windows ids on Windows and IANA ids on Linux. The code is only text.",
      "Hangfire ប្រើបណ្ណាល័យ Cronos៖ ប្រាំវាល (វាលវិនាទីទីប្រាំមួយស្រេចចិត្តពេលបើក) ហើយទទួល L W និង #។ លេខសម្គាល់តំបន់ម៉ោងជាលេខសម្គាល់ Windows លើ Windows និង IANA លើ Linux។ កូដគ្រាន់តែជាអត្ថបទ។",
    ]),
    opts: platformOpts(f("name", "my-job", "Recurring job id.", "លេខសម្គាល់ការងារដដែលៗ។")),
    s: [B, S2({ minute: "0", hour: "3", days: "*", timezone: "Asia/Phnom_Penh" })],
    rel: [
      "standard-5-field-cron-generator",
      "laravel-scheduler-expression-generator",
      "quartz-cron-generator",
      "cron-expression-validator",
    ],
    refs: ["man-crontab-5", "iana-tz"],
    run: (o) =>
      platform(o, "unix", (e, c) => ({
        title: ["Hangfire", "Hangfire"],
        text: `RecurringJob.AddOrUpdate(\n    "${c.name}",\n    () => Console.WriteLine("job body"),\n    "${e[0]}",\n    new RecurringJobOptions { TimeZone = TimeZoneInfo.FindSystemTimeZoneById("${c.zone}") });`,
      })),
  }),
  "laravel-scheduler-expression-generator": mk({
    kh: "កម្មវិធីបង្កើតកន្សោម Laravel Scheduler",
    ov: T(
      "Writes the Laravel scheduler line: the fluent helper (everyMinute, dailyAt, weeklyOn ...) when the schedule matches one, and always ->cron('...') with the timezone() call.",
      "សរសេរបន្ទាត់ Laravel scheduler៖ helper fluent (everyMinute, dailyAt, weeklyOn ...) ពេលកាលវិភាគត្រូវនឹងមួយ ហើយជានិច្ចកាល ->cron('...') ជាមួយ timezone()។",
    ),
    use: T(
      "Use it to define tasks in routes/console.php or the Kernel schedule method.",
      "ប្រើដើម្បីកំណត់កិច្ចការក្នុង routes/console.php ឬ method schedule របស់ Kernel។",
    ),
    lim: L([
      "Laravel's scheduler is started by one real cron entry (* * * * * php artisan schedule:run) that runs every minute: this tool writes the task definition, not that entry (shown below). The code is only text.",
      "scheduler របស់ Laravel ត្រូវបានចាប់ផ្តើមដោយធាតុ cron ពិតមួយ (* * * * * php artisan schedule:run) ដែលដំណើរការរាល់នាទី៖ ឧបករណ៍នេះសរសេរនិយមន័យកិច្ចការ មិនមែនធាតុនោះទេ (បង្ហាញខាងក្រោម)។ កូដគ្រាន់តែជាអត្ថបទ។",
    ]),
    opts: platformOpts(f("command", "emails:send", "Artisan command or job name.", "ពាក្យបញ្ជា Artisan ឬឈ្មោះការងារ។")),
    s: [B, S2({ minute: "0", hour: "0", days: "*", timezone: "Asia/Phnom_Penh" })],
    rel: ["standard-5-field-cron-generator", "hangfire-cron-generator", "wordpress-cron-schedule-generator", "cron-expression-validator"],
    refs: ["laravel-scheduling", "iana-tz"],
    run: (o) =>
      platform(o, "unix", (e, c) => {
        const [mi, ho, dom, mo, dw] = e[0].split(" ");
        const cmd = (o.str("command", "emails:send") ?? "emails:send").trim().replace(/'/g, "");
        let fluent = "";
        if (e[0] === "* * * * *") fluent = "->everyMinute()";
        else if (/^\*\/(2|3|5|10|15|20|30)$/.test(mi) && ho === "*" && dom === "*" && mo === "*" && dw === "*")
          fluent = `->every${{ 2: "Two", 3: "Three", 5: "Five", 10: "Ten", 15: "Fifteen", 20: "Twenty", 30: "Thirty" }[mi.slice(2) as "2"]}Minutes()`;
        else if (/^\d+$/.test(mi) && ho === "*" && dom === "*" && mo === "*" && dw === "*")
          fluent = mi === "0" ? "->hourly()" : `->hourlyAt(${mi})`;
        else if (/^\d+$/.test(mi) && /^\d+$/.test(ho) && dom === "*" && mo === "*" && dw === "*")
          fluent = `->dailyAt('${ho.padStart(2, "0")}:${mi.padStart(2, "0")}')`;
        else if (/^\d+$/.test(mi) && /^\d+$/.test(ho) && dom === "*" && mo === "*" && dw === "1-5")
          fluent = `->weekdays()->at('${ho.padStart(2, "0")}:${mi.padStart(2, "0")}')`;
        else if (/^\d+$/.test(mi) && /^\d+$/.test(ho) && dom === "1" && mo === "*" && dw === "*")
          fluent = `->monthlyOn(1, '${ho.padStart(2, "0")}:${mi.padStart(2, "0")}')`;
        const tz = c.zone !== "UTC" ? `->timezone('${c.zone}')` : "";
        return {
          title: ["Laravel", "Laravel"],
          text: `${fluent ? `Schedule::command('${cmd}')${fluent}${tz};\n\n// the same schedule as a cron string\n` : ""}Schedule::command('${cmd}')->cron('${e[0]}')${tz};\n\n# the one real crontab entry Laravel needs\n* * * * * cd /path-to-project && php artisan schedule:run >> /dev/null 2>&1`,
        };
      }),
  }),
  "wordpress-cron-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគ WordPress Cron",
    ov: T(
      "Writes the PHP for a custom WP-Cron interval (cron_schedules filter) and wp_schedule_event. WP-Cron does not use cron expressions, only repeating intervals, so this tool takes a number and a unit.",
      "សរសេរ PHP សម្រាប់ចន្លោះ WP-Cron ផ្ទាល់ខ្លួន (filter cron_schedules) និង wp_schedule_event។ WP-Cron មិនប្រើកន្សោម cron ទេ គឺប្រើតែចន្លោះដដែលៗ ដូច្នេះឧបករណ៍នេះទទួលលេខ និងឯកតា។",
    ),
    use: T(
      "Use it for plugin or theme tasks such as cache cleanups and digest emails.",
      "ប្រើសម្រាប់កិច្ចការ plugin ឬ theme ដូចជាការសម្អាត cache និងអ៊ីមែលសង្ខេប។",
    ),
    lim: T(
      "WP-Cron is triggered by visits to the site, so a quiet site runs jobs late, and it cannot say 'every Monday at 09:00'. For an exact time disable it (DISABLE_WP_CRON) and call wp-cron.php from a real cron. Only the repeating interval is generated; the code is only text.",
      "WP-Cron ត្រូវបានបង្កឡើងដោយការចូលមើលគេហទំព័រ ដូច្នេះគេហទំព័រស្ងាត់ដំណើរការការងារយឺត ហើយវាមិនអាចនិយាយថា 'រាល់ថ្ងៃច័ន្ទម៉ោង 09:00' បានទេ។ សម្រាប់ម៉ោងពិតប្រាកដ សូមបិទវា (DISABLE_WP_CRON) ហើយហៅ wp-cron.php ពី cron ពិត។ បង្កើតតែចន្លោះដដែលៗ កូដគ្រាន់តែជាអត្ថបទ។",
    ),
    opts: [
      numOpt("every", 15, 1, 100_000, "Repeat every this many units.", "ធ្វើម្តងទៀតរាល់ប៉ុន្មានឯកតា។"),
      selOpt("unit", ["minutes", "hours", "days"], "minutes", "The unit of the interval.", "ឯកតានៃចន្លោះ។"),
      f("hook", "my_plugin_task", "Name of the action hook that runs the task.", "ឈ្មោះ action hook ដែលដំណើរការកិច្ចការ។"),
      langOpt,
    ],
    s: [
      { every: 15, unit: "minutes", hook: "my_plugin_task" },
      { every: 6, unit: "hours", hook: "my_digest" },
    ],
    rel: [
      "every-15-minutes-cron-generator",
      "custom-interval-schedule-generator",
      "linux-cron-generator",
      "laravel-scheduler-expression-generator",
    ],
    refs: ["wp-cron", "man-crontab-5"],
    run: (o) => {
      const n = o.int("every", 15, 1, 100_000);
      const unit = o.choice("unit", ["minutes", "hours", "days"] as const, "minutes");
      const seconds = n * { minutes: 60, hours: 3600, days: 86400 }[unit];
      const hook = ((o.str("hook", "my_plugin_task") ?? "").trim() || "my_plugin_task").replace(/[^A-Za-z0-9_]/g, "_");
      const key = `every_${n}_${unit}`;
      const text = `add_filter('cron_schedules', function ($schedules) {\n    $schedules['${key}'] = ['interval' => ${seconds}, 'display' => 'Every ${n} ${unit}'];\n    return $schedules;\n});\n\nif (!wp_next_scheduled('${hook}')) {\n    wp_schedule_event(time(), '${key}', '${hook}');\n}\nadd_action('${hook}', 'my_task_function');\n\n# optional: run wp-cron.php from a real cron instead of visits\n# wp-config.php: define('DISABLE_WP_CRON', true);\n*/${Math.max(1, Math.min(59, Math.round(seconds / 60)))} * * * * curl -s https://example.com/wp-cron.php?doing_wp_cron >/dev/null 2>&1`;
      return out(`${say(["Interval", "ចន្លោះ"], langOf(o))}: ${seconds} s (${n} ${unit})\n\n${text}`, "wp-cron.php", { seconds });
    },
  }),
  "docker-cron-expression-generator": mk({
    kh: "កម្មវិធីបង្កើតកន្សោម cron សម្រាប់ Docker",
    ov: T(
      "Writes the host crontab line that runs a command in a container (docker exec) or a throw-away container (docker run --rm), and the container-side crontab and Dockerfile lines when cron runs inside the container.",
      "សរសេរបន្ទាត់ crontab លើម៉ាស៊ីនដែលដំណើរការពាក្យបញ្ជាក្នុង container (docker exec) ឬ container បោះចោល (docker run --rm) និងបន្ទាត់ crontab និង Dockerfile ខាងក្នុង container ពេល cron ដំណើរការក្នុង container។",
    ),
    use: T(
      "Use it to schedule container tasks such as backups and cleanups without a separate scheduler.",
      "ប្រើដើម្បីកំណត់ពេលកិច្ចការ container ដូចជាការបម្រុងទុក និងការសម្អាត ដោយមិនត្រូវការ scheduler ដាច់ដោយឡែក។",
    ),
    lim: L([
      "Cron inside a container needs the cron daemon in the foreground (cron -f), logs to files not the container log unless redirected to /proc/1/fd/1, and does not inherit the container environment. A host crontab is simpler. The text is never run.",
      "cron ក្នុង container ត្រូវការ cron daemon នៅផ្ទៃមុខ (cron -f) កត់ត្រាទៅឯកសារ មិនមែន log របស់ container លុះត្រាតែបញ្ជូនទៅ /proc/1/fd/1 ហើយមិនទទួលមរតកបរិយាកាសរបស់ container ទេ។ crontab លើម៉ាស៊ីនសាមញ្ញជាង។ អត្ថបទមិនដំណើរការទេ។",
    ]),
    opts: platformOpts(
      f("container", "my-app", "Container name for docker exec.", "ឈ្មោះ container សម្រាប់ docker exec។"),
      f("image", "alpine:3.20", "Image for docker run --rm.", "image សម្រាប់ docker run --rm។"),
      f("command", "/app/cleanup.sh", "Command to run inside (text only).", "ពាក្យបញ្ជាដែលត្រូវដំណើរការខាងក្នុង (អត្ថបទប៉ុណ្ណោះ)។"),
    ),
    s: [B, S2({ minute: "0", hour: "3", days: "*", container: "web", command: "/app/cleanup.sh" })],
    rel: ["linux-cron-generator", "standard-5-field-cron-generator", "kubernetes-cronjob-expression-generator", "unix-cron-generator"],
    refs: ["man-crontab-5", "docker-cli"],
    run: (o) => {
      const g = (n: string, d: string) => (o.str(n, d) ?? d).trim() || d;
      const cmd = g("command", "/app/cleanup.sh");
      return platform(o, "unix", (e) => ({
        title: ["Docker", "Docker"],
        text: `# host crontab: run in an existing container\n${e[0]} docker exec ${g("container", "my-app")} ${cmd}\n\n# host crontab: throw-away container\n${e[0]} docker run --rm ${g("image", "alpine:3.20")} ${cmd}\n\n# cron inside the container (file /etc/cron.d/job, mode 0644, ends with a newline)\n${e[0]} root ${cmd} >> /proc/1/fd/1 2>&1\n\n# Dockerfile\nRUN apt-get update && apt-get install -y cron\nCOPY job /etc/cron.d/job\nRUN chmod 0644 /etc/cron.d/job\nCMD ["cron", "-f"]`,
      }));
    },
  }),
  "natural-language-to-cron-generator": mk({
    kh: "កម្មវិធីបម្លែងភាសាធម្មជាតិទៅ cron",
    ov: T(
      "Reads an English phrase such as 'every weekday at 9:30am' or 'every 15 minutes between 9am and 5pm' and writes the cron expression, with the meaning and next runs so you can check that it understood you.",
      "អានឃ្លាអង់គ្លេសដូចជា 'every weekday at 9:30am' ឬ 'every 15 minutes between 9am and 5pm' ហើយសរសេរកន្សោម cron ជាមួយអត្ថន័យ និងការដំណើរការបន្ទាប់ ដើម្បីឱ្យអ្នកពិនិត្យថាវាយល់ត្រូវ។",
    ),
    use: T(
      "Use it as a quick start, then read the meaning and the next runs before you trust the result.",
      "ប្រើជាការចាប់ផ្តើមលឿន បន្ទាប់មកអានអត្ថន័យ និងការដំណើរការបន្ទាប់មុនពេលទុកចិត្តលទ្ធផល។",
    ),
    lim: L([
      "Understands English phrases of a small fixed grammar (see the forms below); anything else is refused, not guessed. Khmer input is not understood. A phrase with no time defaults to 00:00 and says so.",
      "យល់ឃ្លាអង់គ្លេសនៃវេយ្យាករណ៍តូចថេរ (មើលទម្រង់ខាងក្រោម) អ្វីផ្សេងត្រូវបានបដិសេធ មិនស្មានទេ។ មិនយល់ការបញ្ចូលជាភាសាខ្មែរទេ។ ឃ្លាដែលគ្មានម៉ោងលំនាំដើម 00:00 ហើយប្រាប់ពីរឿងនេះ។",
    ]),
    opts: [
      f(
        "input",
        "every weekday at 9:30am",
        "The phrase, for example 'every monday at 8am' or 'every 15 minutes between 9am and 5pm on weekdays'.",
        "ឃ្លា ឧទាហរណ៍ 'every monday at 8am' ឬ 'every 15 minutes between 9am and 5pm on weekdays'។",
      ),
      selOpt(
        "dialect",
        ["unix", "quartz", "spring", "k8s", "github", "eventbridge", "azure", "gcp"],
        "unix",
        "Dialect to write the result in.",
        "គ្រាមភាសាដែលត្រូវសរសេរលទ្ធផល។",
      ),
      tzOpt(),
      fromOpt,
      countOpt(5, 100),
      langOpt,
    ],
    s: [
      { input: "every weekday at 9:30am", from: FROM },
      { input: "every 15 minutes between 9am and 5pm on weekdays", from: FROM, dialect: "quartz" },
    ],
    rel: ["cron-expression-generator", "cron-to-natural-language", "cron-to-human-readable-text", "advanced-cron-expression-builder"],
    refs: ["man-crontab-5", "quartz-crontrigger"],
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const r = nlToCron(text);
      if (!r.ok)
        return out(`${say(["Cannot read the phrase.", "មិនអាចអានឃ្លាបានទេ។"], lang)}\n${say(r.reason, lang)}`, "nl-cron.txt", {
          understood: false,
        });
      const res = emitSchedule(o, {
        srcs: [r.line],
        src: r.dialect,
        notes: [
          [`Phrase: "${text.trim().slice(0, 200)}" was read as: ${r.line}`, `ឃ្លា៖ "${text.trim().slice(0, 200)}" ត្រូវបានយល់ថា៖ ${r.line}`],
          ...r.notes,
        ],
      });
      void NL_FORMS;
      void convertCron;
      return res;
    },
  }),
};
void FIELD_OPTS;
