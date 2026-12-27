/* Cron Tools, Cloud and CI/CD Scheduler Tools part 1: CI pipelines (GitHub Actions, GitLab, Jenkins, Azure DevOps, Bitbucket) and AWS (EventBridge, Scheduler, Lambda, rate). Part 2 is in cloud-more.ts. */
import { bo, line, mk, nu, out, se, shq, tx, type CronTool, type Opts } from "../core/b-kit";
import { YAML, cloudLim, comment, eventBridgeExpr, logicalId, platformSchedule, resName, schedOpt } from "../core/b-cloud";
import { validZone } from "../core/b-oncalendar";
import { fail } from "../core/errors";
import { cloudMore } from "./cloud-more";

const CMD_OK = (s: string): string => {
  if (/[\0\r]/.test(s)) fail("bSingleLine", { name: "command" });
  return s;
};
const runCmd = tx(
  "command",
  "./scripts/job.sh",
  "Command the job runs (one line). Put secrets in the platform's secret store, never here.",
  "ពាក្យបញ្ជាដែលការងាររត់ (មួយបន្ទាត់)។ ដាក់អាថ៌កំបាំងក្នុងកន្លែងផ្ទុកអាថ៌កំបាំងរបស់វេទិកា មិនមែននៅទីនេះទេ។",
);
const jobName = tx("name", "nightly", "Name of the job or workflow.", "ឈ្មោះការងារ ឬ workflow។");
const branch = tx("branch", "main", "Branch the schedule runs on.", "សាខាដែលកាលវិភាគរត់។");
const refName = (o: Opts): string => {
  const b = line(o, "branch", "main");
  if (!/^[A-Za-z0-9._/-]{1,100}$/.test(b) || b.includes("..")) fail("bBadName", { name: "branch" });
  return b;
};

const github = mk({
  kh: "កម្មវិធីបង្កើត GitHub Actions Scheduled Workflow",
  subj: [
    "a GitHub Actions workflow with on.schedule, manual trigger, least permissions and concurrency",
    "workflow របស់ GitHub Actions ដែលមាន on.schedule កេះដោយដៃ សិទ្ធិតិចបំផុត និង concurrency",
  ],
  lim: cloudLim(
    "GitHub Actions schedule: five-field cron in UTC only, shortest interval 5 minutes, runs may be delayed or dropped under load, and scheduled workflows run only on the default branch and are disabled after 60 days without repository activity in public repositories.",
    "កាលវិភាគ GitHub Actions៖ cron 5 វាលតែ UTC ចន្លោះខ្លីបំផុត 5 នាទី ការរត់អាចពន្យារ ឬលុបពេលផ្ទុកខ្ពស់ ហើយ workflow តាមកាលវិភាគរត់លើសាខាលំនាំដើមប៉ុណ្ណោះ ហើយត្រូវបិទក្រោយ 60 ថ្ងៃដោយគ្មានសកម្មភាពក្នុង repository សាធារណៈ។",
  ),
  opts: [schedOpt("30 2 * * *"), jobName, runCmd, nu("timeout", 15, 1, 360, "timeout-minutes of the job.", "timeout-minutes នៃការងារ។")],
  s: [{}, { schedule: "*/15 * * * 1-5", name: "health-check", command: "curl -fsS https://example.com/health", timeout: 5 }],
  rel: ["scheduled-ci-cd-test-generator", "gitlab-ci-scheduled-pipeline-generator", "azure-devops-scheduled-pipeline-generator"],
  refs: ["github-actions-schedule"],
  run: (o) => {
    const s = platformSchedule(o, "github", "30 2 * * *");
    const name = resName(o, "name", "nightly");
    const wf = {
      name,
      on: { schedule: [{ cron: s.expr }], workflow_dispatch: {} },
      permissions: { contents: "read" },
      concurrency: { group: `${name}-\${{ github.ref }}`, "cancel-in-progress": false },
      jobs: {
        run: {
          "runs-on": "ubuntu-latest",
          "timeout-minutes": o.int("timeout", 15, 1, 360),
          steps: [{ uses: "actions/checkout@v4" }, { name: "Run", run: CMD_OK(line(o, "command", "./scripts/job.sh", true)) }],
        },
      },
    };
    return out(
      `${comment([...s.notes, "Times are UTC. GitHub may delay or skip runs under load; do not rely on exact minutes."])}${YAML(wf)}\n`,
      ".github-workflows-schedule.yml",
    );
  },
});

const gitlab = mk({
  kh: "កម្មវិធីបង្កើត GitLab CI Scheduled Pipeline",
  subj: [
    "a .gitlab-ci.yml job that runs only for schedules, plus the API call that creates the schedule",
    "ការងារ .gitlab-ci.yml ដែលរត់តែសម្រាប់កាលវិភាគ និងការហៅ API ដែលបង្កើតកាលវិភាគ",
  ],
  lim: cloudLim(
    "GitLab CI: a pipeline schedule is NOT written in .gitlab-ci.yml; it is created in the project (CI/CD > Schedules) or through the API, with a cron expression and a time zone. The YAML only selects the job with rules on CI_PIPELINE_SOURCE. The shortest interval is limited by the instance setting for pipeline schedules.",
    "GitLab CI៖ កាលវិភាគ pipeline មិនត្រូវបានសរសេរក្នុង .gitlab-ci.yml ទេ វាត្រូវបានបង្កើតក្នុងគម្រោង (CI/CD > Schedules) ឬតាម API ជាមួយកន្សោម cron និងល្វែងម៉ោង។ YAML ជ្រើសតែការងារជាមួយ rules លើ CI_PIPELINE_SOURCE។",
  ),
  opts: [
    schedOpt("0 1 * * *"),
    jobName,
    runCmd,
    branch,
    tx("timezone", "UTC", "cron_timezone of the schedule.", "cron_timezone នៃកាលវិភាគ។"),
    tx("host", "https://gitlab.example.com", "GitLab base URL for the API example.", "URL មូលដ្ឋានរបស់ GitLab សម្រាប់ឧទាហរណ៍ API។"),
  ],
  s: [{}, { schedule: "0 */6 * * *", name: "sync", command: "make sync", branch: "main", timezone: "Asia/Phnom_Penh" }],
  rel: ["github-actions-scheduled-workflow-generator", "jenkins-scheduled-build-generator", "scheduled-ci-cd-test-generator"],
  refs: ["gitlab-pipeline-schedules"],
  run: (o) => {
    const s = platformSchedule(o, "gitlab", "0 1 * * *");
    const name = resName(o, "name", "nightly");
    const tz = line(o, "timezone", "UTC");
    if (!validZone(tz)) fail("bBadZone", { value: tz.slice(0, 40) });
    const host = line(o, "host", "https://gitlab.example.com");
    if (!/^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(host)) fail("bBadUrl", { value: host.slice(0, 40) });
    const yml = {
      [name]: {
        stage: "test",
        script: [CMD_OK(line(o, "command", "make sync", true))],
        rules: [{ if: '$CI_PIPELINE_SOURCE == "schedule"' }],
      },
    };
    return out(
      `${comment(s.notes)}# .gitlab-ci.yml
${YAML(yml)}

# Create the schedule (token from your environment, never typed into a file):
curl --fail --request POST --header "PRIVATE-TOKEN: $GITLAB_TOKEN" \\
  --form ${shq(`description=${name}`)} --form ${shq(`ref=${refName(o)}`)} \\
  --form ${shq(`cron=${s.expr}`)} --form ${shq(`cron_timezone=${tz}`)} --form active=true \\
  "${host}/api/v4/projects/$PROJECT_ID/pipeline_schedules"
`,
      ".gitlab-ci.yml",
    );
  },
});

const jenkins = mk({
  kh: "កម្មវិធីបង្កើត Jenkins Scheduled Build",
  subj: [
    "a declarative Jenkinsfile with a cron trigger (H hash) and options",
    "Jenkinsfile ប្រភេទ declarative ដែលមាន trigger cron (hash H) និងជម្រើស",
  ],
  lim: cloudLim(
    "Jenkins cron: five fields with H (hash of the job name, spreads load) and the macros @daily and so on. Jenkins reads the time zone of the controller unless the first line is TZ=Area/City. A build can start a few seconds to minutes late.",
    "cron របស់ Jenkins៖ 5 វាលជាមួយ H (hash នៃឈ្មោះការងារ ចែកបន្ទុក) និង macro ដូចជា @daily។ Jenkins អានល្វែងម៉ោងរបស់ controller លុះត្រាតែបន្ទាត់ទីមួយជា TZ=Area/City។",
  ),
  opts: [
    schedOpt(
      "H 2 * * *",
      "Jenkins cron, for example H 2 * * 1-5 (H spreads the minute).",
      "cron របស់ Jenkins ឧទាហរណ៍ H 2 * * 1-5 (H ចែកនាទី)។",
    ),
    tx("timezone", "", "TZ= prefix (empty = controller time zone).", "បុព្វបទ TZ= (ទទេ = ល្វែងម៉ោង controller)។"),
    runCmd,
    nu("timeout", 30, 1, 1440, "Timeout in minutes.", "ពេលកំណត់ជានាទី។"),
    bo("noConcurrent", true, "disableConcurrentBuilds().", "disableConcurrentBuilds()។"),
  ],
  s: [{}, { schedule: "H H(2-4) * * 1-5", timezone: "Asia/Phnom_Penh", command: "make nightly", timeout: 60 }],
  rel: ["jenkins-poll-scm-schedule-generator", "github-actions-scheduled-workflow-generator", "scheduled-ci-cd-deployment-generator"],
  refs: ["jenkins-cron"],
  run: (o) => {
    const s = platformSchedule(o, "jenkins", "H 2 * * *");
    const tz = line(o, "timezone", "");
    if (tz && !validZone(tz)) fail("bBadZone", { value: tz.slice(0, 40) });
    const cmd = CMD_OK(line(o, "command", "make nightly", true)).replace(/'/g, "'\\''");
    return out(
      `${comment(s.notes, "//")}pipeline {
  agent any
  triggers {
    cron(${tz ? `'TZ=${tz}\\n${s.expr}'` : `'${s.expr.replace(/'/g, "")}'`})
  }
  options {
    timeout(time: ${o.int("timeout", 30, 1, 1440)}, unit: 'MINUTES')${o.bool("noConcurrent", true) ? "\n    disableConcurrentBuilds()" : ""}
  }
  stages {
    stage('Run') {
      steps {
        sh '${cmd}'
      }
    }
  }
}
// H lets Jenkins pick a stable minute from the job name so many jobs do not all start at :00.
`,
      "Jenkinsfile",
    );
  },
});

const pollScm = mk({
  kh: "កម្មវិធីបង្កើតកាលវិភាគ Jenkins Poll SCM",
  subj: ["a Jenkins pollSCM trigger schedule", "កាលវិភាគ trigger pollSCM របស់ Jenkins"],
  lim: cloudLim(
    "Jenkins pollSCM asks the repository for changes on the schedule and builds only when there are some; a push webhook is cheaper and faster. Frequent polling loads the SCM server.",
    "pollSCM របស់ Jenkins សួរ repository រកការផ្លាស់ប្តូរតាមកាលវិភាគ ហើយបង្កើតតែពេលមានការផ្លាស់ប្តូរ webhook ទាញលើកទឹកចិត្តជាង។",
  ),
  opts: [
    schedOpt(
      "H/5 * * * *",
      "Jenkins cron, for example H/5 * * * * (about every 5 minutes).",
      "cron របស់ Jenkins ឧទាហរណ៍ H/5 * * * * (ប្រហែលរាល់ 5 នាទី)។",
    ),
    bo("ignorePostCommit", false, "Ignore post-commit hooks (pure polling).", "មិនអើពើ hook post-commit (ស្ទង់មតិសុទ្ធ)។"),
  ],
  s: [{}, { schedule: "H H/4 * * *", ignorePostCommit: true }],
  rel: ["jenkins-scheduled-build-generator", "github-actions-scheduled-workflow-generator", "scheduled-ci-cd-test-generator"],
  refs: ["jenkins-cron"],
  run: (o) => {
    const s = platformSchedule(o, "jenkins", "H/5 * * * *");
    return out(
      `${comment(s.notes, "//")}triggers {
  pollSCM(${JSON.stringify(s.expr).replace(/^"|"$/g, "'")}${o.bool("ignorePostCommit", false) ? ", ignorePostCommitHooks: true" : ""})
}
// Freestyle job: "Poll SCM" > Schedule:  ${s.expr}
// Prefer a webhook (GitHub/GitLab plugin) and keep polling only as a fallback.
`,
      "pollscm.groovy",
    );
  },
});

const azureDevops = mk({
  kh: "កម្មវិធីបង្កើត Azure DevOps Scheduled Pipeline",
  subj: ["an azure-pipelines.yml with a schedules cron block", "azure-pipelines.yml ដែលមានប្លុក schedules cron"],
  lim: cloudLim(
    "Azure DevOps YAML schedules use five-field cron in UTC. A schedule in YAML overrides schedules set in the web UI. With always: true the pipeline runs even without code changes; without it only when the branch changed since the last scheduled run.",
    "កាលវិភាគ YAML របស់ Azure DevOps ប្រើ cron 5 វាលជា UTC។ កាលវិភាគក្នុង YAML បដិសេធកាលវិភាគដែលកំណត់ក្នុង UI។ ជាមួយ always: true pipeline រត់ទោះគ្មានការផ្លាស់ប្តូរកូដ។",
  ),
  opts: [
    schedOpt("0 3 * * *"),
    tx("displayName", "Nightly build", "Schedule display name.", "ឈ្មោះបង្ហាញកាលវិភាគ។"),
    branch,
    bo("always", false, "always: true.", "always: true។"),
    runCmd,
  ],
  s: [{}, { schedule: "0 */4 * * 1-5", displayName: "Weekday builds", always: true, command: "make test" }],
  rel: [
    "github-actions-scheduled-workflow-generator",
    "gitlab-ci-scheduled-pipeline-generator",
    "bitbucket-scheduled-pipeline-configuration-generator",
  ],
  refs: ["github-actions-schedule"],
  run: (o) => {
    const s = platformSchedule(o, "unix", "0 3 * * *");
    const dn = line(o, "displayName", "Nightly build");
    const y = {
      trigger: "none",
      schedules: [{ cron: s.expr, displayName: dn, branches: { include: [refName(o)] }, always: o.bool("always", false) }],
      pool: { vmImage: "ubuntu-latest" },
      steps: [{ script: CMD_OK(line(o, "command", "make test", true)), displayName: "Run" }],
    };
    return out(`${comment([...s.notes, "Azure DevOps cron is UTC."])}${YAML(y)}\n`, "azure-pipelines.yml");
  },
});

const bitbucket = mk({
  kh: "កម្មវិធីបង្កើត Bitbucket Scheduled Pipeline",
  subj: [
    "a bitbucket-pipelines.yml custom pipeline and the schedule setting that triggers it",
    "pipeline ផ្ទាល់ខ្លួននៃ bitbucket-pipelines.yml និងការកំណត់កាលវិភាគដែលកេះវា",
  ],
  lim: cloudLim(
    "In Bitbucket Cloud a schedule is NOT in the YAML: the YAML defines a custom pipeline and the schedule (UI: Pipelines > Schedules, or the REST API) points at it. The API documents a Quartz-style cron_pattern with seconds and year; the example below is that form, check the current API reference.",
    "ក្នុង Bitbucket Cloud កាលវិភាគមិនមែនក្នុង YAML ទេ៖ YAML កំណត់ pipeline ផ្ទាល់ខ្លួន ហើយកាលវិភាគ (UI ឬ REST API) ចង្អុលទៅវា។ API ឯកសារ cron_pattern ទម្រង់ Quartz ដែលមានវិនាទី និងឆ្នាំ។",
  ),
  opts: [
    schedOpt(
      "0 2 * * *",
      "Schedule (Unix cron is converted to the Quartz-style pattern).",
      "កាលវិភាគ (cron Unix ត្រូវបានបម្លែងទៅលំនាំទម្រង់ Quartz)។",
    ),
    tx("pipeline", "nightly", "Custom pipeline name.", "ឈ្មោះ pipeline ផ្ទាល់ខ្លួន។"),
    runCmd,
    branch,
  ],
  s: [{}, { schedule: "30 6 * * 1", pipeline: "weekly-report", command: "./report.sh" }],
  rel: [
    "azure-devops-scheduled-pipeline-generator",
    "gitlab-ci-scheduled-pipeline-generator",
    "github-actions-scheduled-workflow-generator",
  ],
  refs: ["github-actions-schedule"],
  run: (o) => {
    const s = platformSchedule(o, "quartz", "0 2 * * *");
    const p = resName(o, "pipeline", "nightly");
    const y = {
      image: "atlassian/default-image:4",
      pipelines: { custom: { [p]: [{ step: { name: "Run", script: [CMD_OK(line(o, "command", "./report.sh", true))] } }] } },
    };
    const body = JSON.stringify({
      enabled: true,
      cron_pattern: s.expr,
      target: { ref_type: "branch", ref_name: refName(o), selector: { type: "custom", pattern: p } },
    });
    return out(
      `${comment(s.notes)}${YAML(y)}

# Create the schedule through the REST API (token from the environment):
# curl -X POST -H "Authorization: Bearer $BITBUCKET_TOKEN" -H "Content-Type: application/json" \\
#   -d ${shq(body)} \\
#   "https://api.bitbucket.org/2.0/repositories/$WORKSPACE/$REPO/pipelines_config/schedules/"
`,
      "bitbucket-pipelines.yml",
    );
  },
});

// ------------------------------------------------------------------------------------------------- AWS
const ebTarget = tx(
  "lambdaId",
  "Worker",
  "CloudFormation logical id of the Lambda function the rule calls (letters and digits).",
  "លេខសម្គាល់ឡូជីខលរបស់ CloudFormation នៃមុខងារ Lambda ដែលច្បាប់ហៅ។",
);
const EB_LIM = cloudLim(
  "Amazon EventBridge: six-field cron(...) with a year field and ? in one day field, always UTC for rules; rate(...) needs a singular unit for 1 (minute) and plural otherwise; the shortest rate is 1 minute; events can arrive more than once, so make the target idempotent.",
  "Amazon EventBridge៖ cron(...) 6 វាលដែលមានវាលឆ្នាំ និង ? ក្នុងវាលថ្ងៃមួយ ជា UTC ជានិច្ចសម្រាប់ច្បាប់ rate(...) ត្រូវការឯកតាឯកវចនៈសម្រាប់ 1 (minute) ហើយពហុវចនៈផ្សេងទៀត ចន្លោះខ្លីបំផុត 1 នាទី ព្រឹត្តិការណ៍អាចមកលើសពីមួយដង។",
);
const ebRule = mk({
  kh: "កម្មវិធីបង្កើតច្បាប់ AWS EventBridge",
  subj: [
    "a CloudFormation AWS::Events::Rule with a schedule expression and a Lambda target",
    "AWS::Events::Rule របស់ CloudFormation ដែលមានកន្សោមកាលវិភាគ និងគោលដៅ Lambda",
  ],
  lim: EB_LIM,
  opts: [
    schedOpt(
      "30 2 * * *",
      "Unix cron (converted to cron(...)), cron(...), rate(...) or at(...).",
      "cron Unix (បម្លែងទៅ cron(...)) cron(...) rate(...) ឬ at(...)។",
    ),
    tx("ruleName", "nightly-job", "Rule name.", "ឈ្មោះច្បាប់។"),
    ebTarget,
    se("state", ["ENABLED", "DISABLED"], "ENABLED", "Rule state.", "ស្ថានភាពច្បាប់។"),
  ],
  s: [{}, { schedule: "rate(5 minutes)", ruleName: "poller", lambdaId: "PollFn", state: "DISABLED" }],
  rel: ["aws-eventbridge-scheduler-generator", "aws-lambda-scheduled-trigger-generator", "aws-rate-expression-generator"],
  refs: ["eventbridge-schedule", "eventbridge-cron"],
  run: (o) => {
    const e = eventBridgeExpr(line(o, "schedule", "30 2 * * *", true));
    const lid = logicalId(o, "lambdaId", "Worker");
    const rule = resName(o, "ruleName", "nightly-job");
    const t = {
      AWSTemplateFormatVersion: "2010-09-09",
      Resources: {
        ScheduleRule: {
          Type: "AWS::Events::Rule",
          Properties: {
            Name: rule,
            ScheduleExpression: e.expr,
            State: o.choice("state", ["ENABLED", "DISABLED"], "ENABLED"),
            Targets: [{ Id: `${rule}-target`, Arn: { "Fn::GetAtt": [lid, "Arn"] } }],
          },
        },
        InvokePermission: {
          Type: "AWS::Lambda::Permission",
          Properties: {
            FunctionName: { Ref: lid },
            Action: "lambda:InvokeFunction",
            Principal: "events.amazonaws.com",
            SourceArn: { "Fn::GetAtt": ["ScheduleRule", "Arn"] },
          },
        },
      },
    };
    return out(
      `${comment([...e.notes, "Rules always evaluate in UTC. The Lambda function resource (logical id " + lid + ") must exist in the same template."])}${YAML(t)}\n`,
      "eventbridge-rule.yaml",
    );
  },
});

const ebScheduler = mk({
  kh: "កម្មវិធីបង្កើត AWS EventBridge Scheduler",
  subj: [
    "a CloudFormation AWS::Scheduler::Schedule with time zone, flexible window and retry policy",
    "AWS::Scheduler::Schedule របស់ CloudFormation ជាមួយល្វែងម៉ោង ផ្ទាំងបត់បែន និងគោលនយោបាយព្យាយាមឡើងវិញ",
  ],
  lim: cloudLim(
    "EventBridge Scheduler (not rules): supports a time zone (ScheduleExpressionTimezone), one-time at(...) schedules, a flexible time window and retries. cron(...) has six fields with a year and ? in a day field. The role and target ARNs below are placeholders you must replace.",
    "EventBridge Scheduler (មិនមែនច្បាប់)៖ គាំទ្រល្វែងម៉ោង កាលវិភាគមួយដង at(...) ផ្ទាំងពេលវេលាបត់បែន និងការព្យាយាមឡើងវិញ។ ARN របស់ role និងគោលដៅខាងក្រោមជា placeholder ដែលអ្នកត្រូវជំនួស។",
  ),
  opts: [
    schedOpt(
      "30 2 * * *",
      "Unix cron (converted), cron(...), rate(...) or at(2026-12-31T10:00:00).",
      "cron Unix (បម្លែង) cron(...) rate(...) ឬ at(2026-12-31T10:00:00)។",
    ),
    tx("name", "nightly-job", "Schedule name.", "ឈ្មោះកាលវិភាគ។"),
    tx("timezone", "UTC", "ScheduleExpressionTimezone (IANA).", "ScheduleExpressionTimezone (IANA)។"),
    nu("flexMinutes", 0, 0, 1440, "Flexible time window in minutes (0 = OFF).", "ផ្ទាំងពេលវេលាបត់បែនជានាទី (0 = OFF)។"),
    nu("retries", 3, 0, 185, "MaximumRetryAttempts.", "MaximumRetryAttempts។"),
    tx("targetArn", "arn:aws:lambda:eu-west-1:123456789012:function:worker", "Target ARN (placeholder).", "ARN គោលដៅ (placeholder)។"),
    tx("roleArn", "arn:aws:iam::123456789012:role/scheduler-invoke", "Execution role ARN (placeholder).", "ARN role ប្រតិបត្តិ (placeholder)។"),
  ],
  s: [{}, { schedule: "at(2027-01-01T00:00:00)", name: "new-year", timezone: "Asia/Phnom_Penh", flexMinutes: 15, retries: 0 }],
  rel: ["aws-eventbridge-rule-generator", "aws-lambda-scheduled-trigger-generator", "aws-rate-expression-generator"],
  refs: ["eventbridge-schedule", "eventbridge-cron"],
  run: (o) => {
    const e = eventBridgeExpr(line(o, "schedule", "30 2 * * *", true));
    const tz = line(o, "timezone", "UTC");
    if (!validZone(tz)) fail("bBadZone", { value: tz.slice(0, 40) });
    const arn = (k: string, d: string) => {
      const v = line(o, k, d, true);
      if (!/^arn:aws[a-z-]*:[a-z0-9-]+:[a-z0-9-]*:\d{0,12}:[A-Za-z0-9:/_.+=,@-]+$/.test(v)) fail("bBadName", { name: k });
      return v;
    };
    const flex = o.int("flexMinutes", 0, 0, 1440);
    const t = {
      AWSTemplateFormatVersion: "2010-09-09",
      Resources: {
        Schedule: {
          Type: "AWS::Scheduler::Schedule",
          Properties: {
            Name: resName(o, "name", "nightly-job"),
            ScheduleExpression: e.expr,
            ScheduleExpressionTimezone: tz,
            FlexibleTimeWindow: flex ? { Mode: "FLEXIBLE", MaximumWindowInMinutes: flex } : { Mode: "OFF" },
            Target: {
              Arn: arn("targetArn", "arn:aws:lambda:eu-west-1:123456789012:function:worker"),
              RoleArn: arn("roleArn", "arn:aws:iam::123456789012:role/scheduler-invoke"),
              RetryPolicy: { MaximumRetryAttempts: o.int("retries", 3, 0, 185) },
            },
          },
        },
      },
    };
    return out(
      `${comment([...e.notes, "Unlike EventBridge rules, Scheduler evaluates the expression in ScheduleExpressionTimezone (daylight saving aware)."])}${YAML(t)}\n`,
      "eventbridge-scheduler.yaml",
    );
  },
});

const lambdaTrigger = mk({
  kh: "កម្មវិធីបង្កើត AWS Lambda Scheduled Trigger",
  subj: ["an AWS SAM template where a schedule event invokes a Lambda function", "ទម្រង់ AWS SAM ដែលព្រឹត្តិការណ៍កាលវិភាគហៅមុខងារ Lambda"],
  lim: EB_LIM,
  opts: [
    schedOpt(
      "0 */6 * * *",
      "Unix cron (converted to cron(...)), cron(...) or rate(...).",
      "cron Unix (បម្លែងទៅ cron(...)) cron(...) ឬ rate(...)។",
    ),
    tx("functionName", "ScheduledFn", "SAM function logical id.", "លេខសម្គាល់ឡូជីខលមុខងារ SAM។"),
    se("runtime", ["python3.12", "nodejs20.x", "java21", "dotnet8"], "python3.12", "Lambda runtime.", "runtime របស់ Lambda។"),
    tx("handler", "app.handler", "Handler.", "Handler។"),
    nu("timeout", 60, 1, 900, "Timeout seconds (max 900).", "ពេលកំណត់វិនាទី (អតិបរមា 900)។"),
  ],
  s: [{}, { schedule: "rate(1 hour)", functionName: "HourlyFn", runtime: "nodejs20.x", handler: "index.handler", timeout: 30 }],
  rel: ["aws-eventbridge-rule-generator", "aws-eventbridge-scheduler-generator", "aws-rate-expression-generator"],
  refs: ["eventbridge-schedule"],
  run: (o) => {
    const e = eventBridgeExpr(line(o, "schedule", "0 */6 * * *", true));
    const id = logicalId(o, "functionName", "ScheduledFn");
    const h = line(o, "handler", "app.handler");
    if (!/^[A-Za-z0-9_./:-]{1,128}$/.test(h)) fail("bBadName", { name: "handler" });
    const t = {
      AWSTemplateFormatVersion: "2010-09-09",
      Transform: "AWS::Serverless-2016-10-31",
      Resources: {
        [id]: {
          Type: "AWS::Serverless::Function",
          Properties: {
            Handler: h,
            Runtime: o.choice("runtime", ["python3.12", "nodejs20.x", "java21", "dotnet8"], "python3.12"),
            CodeUri: "src/",
            Timeout: o.int("timeout", 60, 1, 900),
            Events: { Schedule: { Type: "Schedule", Properties: { Schedule: e.expr, Enabled: true } } },
          },
        },
      },
    };
    return out(
      `${comment(e.notes)}${YAML(t)}\n# sam validate && sam deploy --guided   (nothing is deployed by this tool)\n`,
      "template.yaml",
    );
  },
});

const rateGen = mk({
  kh: "កម្មវិធីបង្កើតកន្សោម AWS Rate",
  subj: ["a valid rate(...) expression and the CLI command that uses it", "កន្សោម rate(...) ត្រឹមត្រូវ និងពាក្យបញ្ជា CLI ដែលប្រើវា"],
  lim: EB_LIM,
  opts: [
    nu("value", 5, 1, 1000000, "Number of units.", "ចំនួនឯកតា។"),
    se(
      "unit",
      ["minute", "hour", "day"],
      "minute",
      "Unit (singular or plural is chosen for you).",
      "ឯកតា (ឯកវចនៈ ឬពហុវចនៈត្រូវបានជ្រើសឲ្យអ្នក)។",
    ),
    tx("ruleName", "poller", "Rule name for the CLI example.", "ឈ្មោះច្បាប់សម្រាប់ឧទាហរណ៍ CLI។"),
  ],
  s: [{}, { value: 1, unit: "day" }],
  rel: ["aws-eventbridge-rule-generator", "aws-eventbridge-scheduler-generator", "aws-lambda-scheduled-trigger-generator"],
  refs: ["eventbridge-schedule"],
  run: (o) => {
    const v = o.int("value", 5, 1, 1_000_000);
    const u = o.choice("unit", ["minute", "hour", "day"], "minute");
    const expr = `rate(${v} ${v === 1 ? u : `${u}s`})`;
    const rule = resName(o, "ruleName", "poller");
    return out(
      `${expr}\n\n# aws events put-rule --name ${shq(rule)} --schedule-expression ${shq(expr)} --state ENABLED\n# rate() runs every N units from the moment the rule is created; use cron() for fixed clock times.\n`,
      "rate.txt",
      { expression: expr },
    );
  },
});

export const cloudTools: Record<string, CronTool> = {
  "github-actions-scheduled-workflow-generator": github,
  "gitlab-ci-scheduled-pipeline-generator": gitlab,
  "jenkins-scheduled-build-generator": jenkins,
  "jenkins-poll-scm-schedule-generator": pollScm,
  "azure-devops-scheduled-pipeline-generator": azureDevops,
  "bitbucket-scheduled-pipeline-configuration-generator": bitbucket,
  "aws-eventbridge-rule-generator": ebRule,
  "aws-eventbridge-scheduler-generator": ebScheduler,
  "aws-lambda-scheduled-trigger-generator": lambdaTrigger,
  "aws-rate-expression-generator": rateGen,
  ...cloudMore,
};
