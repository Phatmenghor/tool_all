/* Official references by key (tools list the keys in `refs`). Only URLs of long-lived primary sources. Append-only: ask agent E to add a key before a tool uses it. */
import type { Pair } from "./spec";

const entry = (label: Pair, url: string): { label: Pair; url: string } => ({ label, url });

export const LINKS: Record<string, { label: Pair; url: string }> = {
  "man-crontab-5": entry(
    ["crontab(5) manual page (Vixie cron)", "ទំព័រណែនាំ crontab(5) (Vixie cron)"],
    "https://man7.org/linux/man-pages/man5/crontab.5.html",
  ),
  "man-crontab-1": entry(["crontab(1) manual page", "ទំព័រណែនាំ crontab(1)"], "https://man7.org/linux/man-pages/man1/crontab.1.html"),
  "man-cron-8": entry(["cron(8) manual page", "ទំព័រណែនាំ cron(8)"], "https://man7.org/linux/man-pages/man8/cron.8.html"),
  "systemd-time": entry(
    ["systemd.time(7): calendar events", "systemd.time(7): ព្រឹត្តិការណ៍ប្រតិទិន"],
    "https://www.freedesktop.org/software/systemd/man/latest/systemd.time.html",
  ),
  "systemd-timer": entry(
    ["systemd.timer(5)", "systemd.timer(5)"],
    "https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html",
  ),
  "systemd-service": entry(
    ["systemd.service(5)", "systemd.service(5)"],
    "https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html",
  ),
  anacron: entry(["anacron(8) manual page", "ទំព័រណែនាំ anacron(8)"], "https://man7.org/linux/man-pages/man8/anacron.8.html"),
  flock: entry(["flock(1) manual page", "ទំព័រណែនាំ flock(1)"], "https://man7.org/linux/man-pages/man1/flock.1.html"),
  "quartz-crontrigger": entry(
    ["Quartz: CronTrigger tutorial", "Quartz: មេរៀន CronTrigger"],
    "https://www.quartz-scheduler.org/documentation/quartz-2.3.0/tutorials/crontrigger.html",
  ),
  "spring-scheduling": entry(
    ["Spring Framework: Scheduling Tasks", "Spring Framework: ការកំណត់កាលវិភាគការងារ"],
    "https://docs.spring.io/spring-framework/reference/integration/scheduling.html",
  ),
  "spring-cronexpression": entry(
    ["Spring CronExpression (Javadoc)", "Spring CronExpression (Javadoc)"],
    "https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/scheduling/support/CronExpression.html",
  ),
  "k8s-cronjob": entry(
    ["Kubernetes: CronJob", "Kubernetes: CronJob"],
    "https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/",
  ),
  "k8s-cronjob-task": entry(
    ["Kubernetes: Running automated tasks with a CronJob", "Kubernetes: ដំណើរការការងារស្វ័យប្រវត្តិដោយ CronJob"],
    "https://kubernetes.io/docs/tasks/job/automated-tasks-with-cron-jobs/",
  ),
  "github-actions-schedule": entry(
    ["GitHub Actions: schedule event", "GitHub Actions: ព្រឹត្តិការណ៍ schedule"],
    "https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#schedule",
  ),
  "gitlab-pipeline-schedules": entry(
    ["GitLab: Pipeline schedules", "GitLab: កាលវិភាគ pipeline"],
    "https://docs.gitlab.com/ee/ci/pipelines/schedules.html",
  ),
  "jenkins-cron": entry(
    ["Jenkins: Build triggers (cron syntax, H)", "Jenkins: ការជំរុញ build (វាក្យសម្ព័ន្ធ cron, H)"],
    "https://www.jenkins.io/doc/book/pipeline/syntax/#triggers",
  ),
  "eventbridge-schedule": entry(
    ["AWS EventBridge: schedule expressions", "AWS EventBridge: កន្សោមកាលវិភាគ"],
    "https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-scheduled-rule-pattern.html",
  ),
  "eventbridge-cron": entry(
    ["AWS EventBridge Scheduler: schedule types", "AWS EventBridge Scheduler: ប្រភេទកាលវិភាគ"],
    "https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html",
  ),
  "azure-ncrontab": entry(
    ["Azure Functions: timer trigger (NCRONTAB)", "Azure Functions: timer trigger (NCRONTAB)"],
    "https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-timer",
  ),
  "cloud-scheduler": entry(
    ["Google Cloud Scheduler: cron job schedules", "Google Cloud Scheduler: កាលវិភាគការងារ cron"],
    "https://cloud.google.com/scheduler/docs/configuring/cron-job-schedules",
  ),
  "cloud-run-jobs-schedule": entry(
    ["Google Cloud Run: schedule jobs", "Google Cloud Run: កំណត់កាលវិភាគការងារ"],
    "https://cloud.google.com/run/docs/execute/jobs-on-schedule",
  ),
  hangfire: entry(
    ["Hangfire: recurring jobs", "Hangfire: ការងារដដែលៗ"],
    "https://docs.hangfire.io/en/latest/background-methods/performing-recurrent-tasks.html",
  ),
  "laravel-scheduling": entry(["Laravel: Task scheduling", "Laravel: កាលវិភាគការងារ"], "https://laravel.com/docs/scheduling"),
  "wp-cron": entry(
    ["WordPress: Cron (plugin handbook)", "WordPress: Cron (សៀវភៅណែនាំ plugin)"],
    "https://developer.wordpress.org/plugins/cron/",
  ),
  "node-cron": entry(["node-cron", "node-cron"], "https://github.com/node-cron/node-cron"),
  apscheduler: entry(
    ["APScheduler: cron trigger", "APScheduler: cron trigger"],
    "https://apscheduler.readthedocs.io/en/3.x/modules/triggers/cron.html",
  ),
  "pg-cron": entry(["pg_cron", "pg_cron"], "https://github.com/citusdata/pg_cron"),
  "mysql-events": entry(
    ["MySQL: Event Scheduler", "MySQL: Event Scheduler"],
    "https://dev.mysql.com/doc/refman/8.4/en/event-scheduler.html",
  ),
  "oracle-scheduler": entry(
    ["Oracle: DBMS_SCHEDULER", "Oracle: DBMS_SCHEDULER"],
    "https://docs.oracle.com/en/database/oracle/oracle-database/19/arpls/DBMS_SCHEDULER.html",
  ),
  "sql-server-agent": entry(
    ["SQL Server Agent: schedule jobs", "SQL Server Agent: កំណត់កាលវិភាគការងារ"],
    "https://learn.microsoft.com/en-us/ssms/agent/schedule-a-job",
  ),
  "windows-task-scheduler": entry(
    ["Windows: Task Scheduler", "Windows: Task Scheduler"],
    "https://learn.microsoft.com/en-us/windows/win32/taskschd/task-scheduler-start-page",
  ),
  schtasks: entry(
    ["Windows: schtasks", "Windows: schtasks"],
    "https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/schtasks",
  ),
  launchd: entry(
    ["Apple: Creating launch daemons and agents", "Apple: ការបង្កើត launch daemon និង agent"],
    "https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/CreatingLaunchdJobs.html",
  ),
  "docker-cli": entry(["Docker CLI reference", "ឯកសារយោង Docker CLI"], "https://docs.docker.com/reference/cli/docker/"),
  "iana-tz": entry(["IANA Time Zone Database", "មូលដ្ឋានទិន្នន័យល្វែងម៉ោង IANA"], "https://www.iana.org/time-zones"),
  "mdn-intl-datetimeformat": entry(
    ["MDN: Intl.DateTimeFormat", "MDN: Intl.DateTimeFormat"],
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat",
  ),
  rfc3339: entry(
    ["RFC 3339: Date and Time on the Internet", "RFC 3339: កាលបរិច្ឆេទ និងពេលវេលាលើអ៊ីនធឺណិត"],
    "https://www.rfc-editor.org/rfc/rfc3339",
  ),
  "iso-8601": entry(["ISO 8601 (overview)", "ISO 8601 (ទិដ្ឋភាពទូទៅ)"], "https://www.iso.org/iso-8601-date-and-time-format.html"),
  rfc5545: entry(["RFC 5545: iCalendar (RRULE)", "RFC 5545: iCalendar (RRULE)"], "https://www.rfc-editor.org/rfc/rfc5545"),
  cronie: entry(["cronie (CRON_TZ and extensions)", "cronie (CRON_TZ និងផ្នែកបន្ថែម)"], "https://github.com/cronie-crond/cronie"),
  "azure-devops-schedules": entry(
    ["Azure Pipelines: scheduled triggers", "Azure Pipelines: ការជំរុញតាមកាលវិភាគ"],
    "https://learn.microsoft.com/en-us/azure/devops/pipelines/process/scheduled-triggers",
  ),
  "bitbucket-schedules": entry(
    ["Bitbucket Pipelines: scheduled pipelines", "Bitbucket Pipelines: pipeline តាមកាលវិភាគ"],
    "https://support.atlassian.com/bitbucket-cloud/docs/pipeline-triggers/",
  ),
  "vercel-cron": entry(["Vercel: Cron Jobs", "Vercel: Cron Jobs"], "https://vercel.com/docs/cron-jobs"),
  "cloudflare-cron": entry(
    ["Cloudflare Workers: Cron Triggers", "Cloudflare Workers: Cron Triggers"],
    "https://developers.cloudflare.com/workers/configuration/cron-triggers/",
  ),
  "celery-beat": entry(
    ["Celery: periodic tasks (beat)", "Celery: ភារកិច្ចតាមកាលកំណត់ (beat)"],
    "https://docs.celeryq.dev/en/stable/userguide/periodic-tasks.html",
  ),
  shedlock: entry(["ShedLock", "ShedLock"], "https://github.com/lukas-krecan/ShedLock"),
  pgagent: entry(["pgAgent", "pgAgent"], "https://www.pgadmin.org/docs/pgadmin4/latest/pgagent.html"),
  supercronic: entry(["supercronic", "supercronic"], "https://github.com/aptible/supercronic"),
  ofelia: entry(["Ofelia (Docker job scheduler)", "Ofelia (កាលវិភាគការងារ Docker)"], "https://github.com/mcuadros/ofelia"),
  "systemd-analyze": entry(
    ["systemd-analyze(1)", "systemd-analyze(1)"],
    "https://www.freedesktop.org/software/systemd/man/latest/systemd-analyze.html",
  ),
  "quartz-misfire": entry(
    ["Quartz: triggers and misfire instructions", "Quartz: trigger និងការណែនាំ misfire"],
    "https://www.quartz-scheduler.org/documentation/quartz-2.3.0/tutorials/tutorial-lesson-04.html",
  ),
  "quartz-jdbc": entry(
    ["Quartz: JDBC JobStore clustering", "Quartz: JDBC JobStore clustering"],
    "https://www.quartz-scheduler.org/documentation/quartz-2.3.0/configuration/ConfigJDBCJobStoreClustering.html",
  ),
  "quartz-triggers": entry(
    ["Quartz: working with triggers", "Quartz: ការប្រើ trigger"],
    "https://www.quartz-scheduler.org/documentation/quartz-2.3.0/tutorials/tutorial-lesson-04.html",
  ),
  "man-logrotate": entry(["logrotate(8) manual page", "ទំព័រណែនាំ logrotate(8)"], "https://man7.org/linux/man-pages/man8/logrotate.8.html"),
  "man-journalctl": entry(
    ["journalctl(1) manual page", "ទំព័រណែនាំ journalctl(1)"],
    "https://man7.org/linux/man-pages/man1/journalctl.1.html",
  ),
  "systemd-exec": entry(
    ["systemd.exec(5)", "systemd.exec(5)"],
    "https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html",
  ),
  "man-sudoers": entry(["sudoers(5) manual page", "ទំព័រណែនាំ sudoers(5)"], "https://man7.org/linux/man-pages/man5/sudoers.5.html"),
  "man-run-parts": entry(["run-parts(8) manual page", "ទំព័រណែនាំ run-parts(8)"], "https://man7.org/linux/man-pages/man8/run-parts.8.html"),
};
