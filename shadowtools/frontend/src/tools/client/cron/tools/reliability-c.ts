/* Reliability and security, part 3: lock, shutdown, recovery planning, ordering, resource limit, privilege and checklist generators. */
import type { CronTool } from "../core/spec";
import {
  bool,
  envName,
  fence,
  h2,
  invalid,
  isKh,
  num,
  oneLine,
  opt,
  out,
  pick,
  safeName,
  safePath,
  selD,
  shq,
  tool,
  txt,
  type Pair,
} from "../core/c-kit";
import { cronOf, isoUtc, parseWhen, runsIn, zoneOf } from "../core/c-engine";
import { DIALECT_IDS, type DialectId } from "../core/cron-dialects";
import { now } from "../core/clock";
import { bilingual, fmtSeconds, table } from "../core/c-log";
import { CMD, cmdOf } from "../core/c-cmd";

const T = (en: string, kh: string): string => pick([en, kh] as Pair);
const TXT: [string, string] = [
  "Text only: nothing is run, installed or changed. Syntax follows the documented basic form of each tool and may need adapting to your version. Shell output was checked with bash -n; shellcheck was not available when this tool was tested.",
  "អត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានដំណើរការ ដំឡើង ឬផ្លាស់ប្តូរទេ។ វាក្យសម្ព័ន្ធតាមទម្រង់មូលដ្ឋានដែលបានចងក្រងនៃឧបករណ៍នីមួយៗ ហើយអាចត្រូវកែសម្រួលតាមកំណែរបស់អ្នក។ លទ្ធផល shell ត្រូវបានពិនិត្យដោយ bash -n៖ shellcheck មិនមាននៅពេលសាកល្បងឧបករណ៍នេះទេ។",
];
const refs = ["man-crontab-5", "flock"];

const flockCmd = tool({
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Flock សម្រាប់ Cron",
  ov: [
    "Builds the crontab line that wraps a command in flock: skip when busy (-n), wait up to N seconds (-w), a distinct exit code for lock timeouts (-E) and a lock file in a safe directory.",
    "បង្កើតបន្ទាត់ crontab ដែលរុំពាក្យបញ្ជាក្នុង flock៖ រំលងពេលរវល់ (-n) រង់ចាំរហូតដល់ N វិនាទី (-w) exit code ផ្សេងសម្រាប់ lock timeout (-E) និងឯកសារសោក្នុងថតសុវត្ថិភាព។",
  ],
  use: ["Use it for the one-line fix when a job sometimes overlaps itself.", "ប្រើជាការជួសជុលមួយបន្ទាត់ពេលការងារជួនកាលជាន់ខ្លួនឯង។"],
  limit: [
    `${TXT[0]} flock locks one host only and needs util-linux flock (not on macOS by default).`,
    `${TXT[1]} flock សោម៉ាស៊ីនតែមួយ ហើយត្រូវការ util-linux flock (មិនមានលើ macOS តាមលំនាំដើម)។`,
  ],
  options: [
    txt("schedule", "*/5 * * * *", ["Cron schedule.", "កាលវិភាគ cron។"]),
    txt("jobName", "import", ["Job name for the lock file.", "ឈ្មោះការងារសម្រាប់ឯកសារសោ។"]),
    CMD,
    num("waitSeconds", 0, ["Wait for the lock (0 = skip when busy).", "រង់ចាំសោ (0 = រំលងពេលរវល់)។"], 0, 3600),
    num("timeoutExit", 99, ["Exit code used when the wait times out.", "exit code ដែលប្រើពេលការរង់ចាំអស់ពេល។"], 1, 255),
    txt("logFile", "/var/log/import.log", ["Log file for output.", "ឯកសារកំណត់ហេតុសម្រាប់លទ្ធផល។"]),
  ],
  samples: [
    {},
    {
      schedule: "0 * * * *",
      jobName: "hourly-sync",
      command: "/opt/app/bin/sync --all",
      waitSeconds: 30,
      timeoutExit: 75,
      logFile: "/var/log/app/sync.log",
    },
  ],
  related: ["cron-job-lock-generator", "cron-concurrent-execution-prevention-generator", "cron-overlapping-execution-detector"],
  refs,
  run: (o) => {
    const schedule = (o.str("schedule", "") ?? "").trim();
    cronOf(schedule, "unix");
    const job = safeName(o.str("jobName", "") ?? "", "jobName");
    const cmd = cmdOf(o.str("command", "") ?? "");
    const wait = o.int("waitSeconds", 0, 0, 3600);
    const log = safePath(o.str("logFile", "") ?? "", "logFile");
    const ex = o.int("timeoutExit", 99, 1, 255);
    const flags = wait > 0 ? `-w ${wait} -E ${ex}` : "-n";
    const esc = (s: string) => s.replace(/%/g, "\\%");
    const line = `${schedule} /usr/bin/flock ${flags} /var/lock/${job}.lock /bin/bash -c ${esc(shq(cmd))} >> ${shq(log)} 2>&1`;
    return out(
      [
        `# flock`,
        "",
        fence(line, "crontab"),
        "",
        `- ${wait > 0 ? bilingual(`Waits up to ${wait}s for the lock, then exits ${ex} so you can tell a skipped run from a failure.`, `រង់ចាំសោរហូតដល់ ${wait}s ហើយចេញ ${ex} ដើម្បីឲ្យអ្នកញែកការដំណើរការដែលរំលងពីការបរាជ័យ។`) : bilingual("Exits 1 immediately when another run holds the lock (-n); change it with -E to a code you can monitor.", "ចេញ 1 ភ្លាមៗពេលការដំណើរការផ្សេងកាន់សោ (-n)៖ ប្តូរដោយ -E ទៅកូដដែលអ្នកអាចត្រួតពិនិត្យ។")}`,
        `- ${bilingual("The lock is released when the command ends or the process dies: no stale lock file problem.", "សោត្រូវបានដោះពេលពាក្យបញ្ជាបញ្ចប់ ឬដំណើរការស្លាប់៖ គ្មានបញ្ហាឯកសារសោចាស់ទេ។")}`,
        `- ${bilingual("Check: flock -n /var/lock/" + job + ".lock true && echo free", "ពិនិត្យ៖ flock -n /var/lock/" + job + ".lock true && echo free")}`,
      ].join("\n"),
      "flock-crontab.md",
      {},
      "text/markdown",
    );
  },
});

const PLATFORMS = ["crontab", "systemd", "kubernetes", "quartz", "spring", "github-actions", "windows"] as const;
const concurrent = tool({
  kh: "ឧបករណ៍បង្កើតការការពារការដំណើរការស្របគ្នារបស់ Cron",
  ov: [
    "Shows how to stop overlapping runs on the platform you use: flock for crontab, the one-instance behaviour of systemd units, concurrencyPolicy Forbid in Kubernetes, @DisallowConcurrentExecution in Quartz, ShedLock in Spring, concurrency groups in GitHub Actions and the Task Scheduler instance rule.",
    "បង្ហាញរបៀបបញ្ឈប់ការដំណើរការជាន់គ្នាលើវេទិកាដែលអ្នកប្រើ៖ flock សម្រាប់ crontab ឥរិយាបថមួយឧទាហរណ៍របស់ systemd concurrencyPolicy Forbid ក្នុង Kubernetes @DisallowConcurrentExecution ក្នុង Quartz ShedLock ក្នុង Spring ក្រុម concurrency ក្នុង GitHub Actions និងច្បាប់ instance របស់ Task Scheduler។",
  ],
  use: [
    "Use it when you move a job to another scheduler and must keep the no-overlap guarantee.",
    "ប្រើពេលអ្នកផ្លាស់ការងារទៅកម្មវិធីកំណត់ពេលផ្សេង ហើយត្រូវរក្សាការធានាមិនជាន់គ្នា។",
  ],
  limit: [
    `${TXT[0]} Each platform defines overlap differently (a cluster, a host, a branch): read the note under the snippet.`,
    `${TXT[1]} វេទិកានីមួយៗកំណត់ការជាន់គ្នាខុសគ្នា (cluster ម៉ាស៊ីន សាខា)៖ អានចំណាំក្រោមកូដ។`,
  ],
  options: [
    selD("platform", PLATFORMS, "crontab", ["Scheduler.", "កម្មវិធីកំណត់ពេល។"]),
    txt("jobName", "nightly-import", ["Job name used in the snippet.", "ឈ្មោះការងារដែលប្រើក្នុងកូដ។"]),
  ],
  samples: [{}, { platform: "kubernetes", jobName: "report" }],
  related: ["cron-flock-command-generator", "cron-job-lock-generator", "cron-distributed-lock-configuration-generator"],
  refs: [...refs, "k8s-cronjob", "quartz-crontrigger"],
  run: (o) => {
    const p = o.choice("platform", PLATFORMS, "crontab");
    const job = safeName(o.str("jobName", "") ?? "", "jobName");
    const S: Record<(typeof PLATFORMS)[number], { lang: string; code: string; en: string; kh: string }> = {
      crontab: {
        lang: "crontab",
        code: `*/5 * * * * /usr/bin/flock -n /var/lock/${job}.lock /usr/local/bin/${job}.sh`,
        en: "One host. The lock disappears when the process ends.",
        kh: "ម៉ាស៊ីនតែមួយ។ សោបាត់ពេលដំណើរការបញ្ចប់។",
      },
      systemd: {
        lang: "ini",
        code: `# ${job}.timer fires ${job}.service; a service that is still active is not started again.\n[Timer]\nOnCalendar=*:0/5\n\n# optional hard guard in the service:\n[Service]\nType=oneshot`,
        en: "A timer never starts a unit that is already activating or active; a long run just delays the next one.",
        kh: "timer មិនចាប់ផ្តើមឯកតាដែលកំពុងដំណើរការទេ៖ ការដំណើរការយូរគ្រាន់តែពន្យារការបន្ទាប់។",
      },
      kubernetes: {
        lang: "yaml",
        code: `apiVersion: batch/v1\nkind: CronJob\nmetadata:\n  name: ${job}\nspec:\n  schedule: "*/5 * * * *"\n  concurrencyPolicy: Forbid\n  startingDeadlineSeconds: 120`,
        en: "Forbid skips a new run while the previous Job is still running (Replace stops the old one, Allow overlaps). Skipped runs count as missed.",
        kh: "Forbid រំលងការដំណើរការថ្មីពេល Job មុននៅដំណើរការ (Replace បញ្ឈប់ចាស់ Allow ជាន់គ្នា)។ ការដំណើរការដែលរំលងរាប់ជាខកខាន។",
      },
      quartz: {
        lang: "java",
        code: `@DisallowConcurrentExecution\npublic class ${job.replace(/[^A-Za-z0-9]/g, "")}Job implements Job {\n    public void execute(JobExecutionContext ctx) { /* work */ }\n}`,
        en: "Applies per JobDetail (job key), and in a cluster Quartz coordinates it through the database job store.",
        kh: "អនុវត្តតាម JobDetail (job key) ហើយក្នុង cluster Quartz សម្របសម្រួលតាមរយៈ job store មូលដ្ឋានទិន្នន័យ។",
      },
      spring: {
        lang: "java",
        code: `@Scheduled(cron = "0 */5 * * * *")\n@SchedulerLock(name = "${job}", lockAtMostFor = "PT4M", lockAtLeastFor = "PT30S")\npublic void run() { /* work */ }`,
        en: "ShedLock (a library, needs a LockProvider such as JDBC) makes it one run across all instances. @Scheduled alone does not stop overlap across instances.",
        kh: "ShedLock (បណ្ណាល័យ ត្រូវការ LockProvider ដូច JDBC) ធ្វើឲ្យមានការដំណើរការមួយឆ្លងគ្រប់ instance។ @Scheduled តែមួយមិនបញ្ឈប់ការជាន់គ្នាឆ្លង instance ទេ។",
      },
      "github-actions": {
        lang: "yaml",
        code: `concurrency:\n  group: ${job}\n  cancel-in-progress: false`,
        en: "Per workflow and group: a new run waits (one pending at most) instead of overlapping.",
        kh: "តាម workflow និងក្រុម៖ ការដំណើរការថ្មីរង់ចាំ (ច្រើនបំផុតមួយរង់ចាំ) ជំនួសឲ្យការជាន់គ្នា។",
      },
      windows: {
        lang: "powershell",
        code: `# Task Scheduler > Settings > "If the task is already running, then the following rule applies:" Do not start a new instance\n$s = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew\nSet-ScheduledTask -TaskName '${job}' -Settings $s`,
        en: "IgnoreNew skips the trigger while an instance runs; Parallel overlaps; Queue starts it after the first ends; StopExisting stops the old one.",
        kh: "IgnoreNew រំលង trigger ពេល instance កំពុងដំណើរការ៖ Parallel ជាន់គ្នា Queue ចាប់ផ្តើមក្រោយទីមួយបញ្ចប់ StopExisting បញ្ឈប់ចាស់។",
      },
    };
    const s = S[p];
    return out(
      [
        `# ${bilingual("Prevent concurrent execution", "ការពារការដំណើរការស្របគ្នា")}: ${p}`,
        "",
        fence(s.code, s.lang === "powershell" ? "powershell" : s.lang),
        "",
        `- ${isKh() ? s.kh : s.en}`,
      ].join("\n"),
      "no-overlap.md",
      { platform: p },
      "text/markdown",
    );
  },
});

const DL_BACKENDS = ["redis", "postgresql", "etcd", "shedlock"] as const;
const distLock = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់សោចែកចាយរបស់ Cron",
  ov: [
    "Generates a distributed lock so that only one of several hosts runs a job: Redis SET NX PX with a token and safe release, a PostgreSQL advisory lock, etcd lock or a Spring ShedLock setup.",
    "បង្កើតសោចែកចាយដើម្បីឲ្យម៉ាស៊ីនតែមួយក្នុងចំណោមច្រើនដំណើរការការងារ៖ Redis SET NX PX ជាមួយ token និងការដោះសោសុវត្ថិភាព សោ advisory របស់ PostgreSQL សោ etcd ឬការដំឡើង ShedLock របស់ Spring។",
  ],
  use: [
    "Use it for the same crontab on several servers or several application instances.",
    "ប្រើសម្រាប់ crontab ដូចគ្នាលើម៉ាស៊ីនបម្រើច្រើន ឬ instance កម្មវិធីច្រើន។",
  ],
  limit: [
    `A lock with a time limit (TTL) can expire while a slow job still runs, and a clock or network problem can let two holders run: keep the work idempotent. Credentials are read from the env file (REDISCLI_AUTH, DATABASE_URL), never written here; a host or URL you type is checked only. ${TXT[0]}`,
    `សោដែលមានដែនកំណត់ពេល (TTL) អាចផុតកំណត់ពេលការងារយឺតនៅដំណើរការ ហើយបញ្ហានាឡិកា ឬបណ្តាញអាចឲ្យអ្នកកាន់ពីរដំណើរការ៖ រក្សាការងារ idempotent។ Credentials ត្រូវបានអានពីឯកសារ env (REDISCLI_AUTH, DATABASE_URL) មិនត្រូវបានសរសេរនៅទីនេះទេ៖ host ឬ URL ដែលអ្នកវាយត្រូវបានពិនិត្យតែប៉ុណ្ណោះ។ ${TXT[1]}`,
  ],
  sensitive: true,
  options: [
    selD("backend", DL_BACKENDS, "redis", ["Lock backend.", "backend សោ។"]),
    txt("lockName", "nightly-import", ["Lock name.", "ឈ្មោះសោ។"]),
    CMD,
    num("ttlSeconds", 900, ["Lock lifetime in seconds (must be longer than the job).", "អាយុសោជាវិនាទី (ត្រូវតែយូរជាងការងារ)។"], 5, 86400),
    txt("host", "redis.internal", [
      "Redis host name (the password comes from REDISCLI_AUTH).",
      "ឈ្មោះម៉ាស៊ីន Redis (ពាក្យសម្ងាត់មកពី REDISCLI_AUTH)។",
    ]),
  ],
  samples: [{}, { backend: "postgresql", lockName: "report-builder", command: "/opt/app/bin/build-report", ttlSeconds: 1800 }],
  related: ["cron-job-lock-generator", "cron-flock-command-generator", "cron-concurrent-execution-prevention-generator"],
  refs: [...refs, "spring-scheduling"],
  run: (o) => {
    const b = o.choice("backend", DL_BACKENDS, "redis");
    const name = safeName(o.str("lockName", "") ?? "", "lockName");
    const cmd = cmdOf(o.str("command", "") ?? "");
    const ttl = o.int("ttlSeconds", 900, 5, 86400);
    const host = oneLine(o.str("host", "") ?? "", "host", 200);
    if (!/^[A-Za-z0-9.-]+$/.test(host)) invalid("host must be a host name");
    const env = 'ENV_FILE="${ENV_FILE:-/etc/cron-jobs/secrets.env}"\nif [ -r "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi';
    let code: string;
    let lang = "bash";
    let note: string;
    if (b === "redis") {
      note = T(
        "redis-cli reads REDISCLI_AUTH from the environment, so the password is not on the command line. The release script only deletes the key if it still holds this run's token.",
        "redis-cli អាន REDISCLI_AUTH ពីបរិស្ថាន ដូច្នេះពាក្យសម្ងាត់មិននៅលើបន្ទាត់ពាក្យបញ្ជាទេ។ ស្គ្រីបដោះលុប key តែពេលវានៅមាន token នៃការដំណើរការនេះ។",
      );
      code = [
        `#!/usr/bin/env bash`,
        `set -Eeuo pipefail`,
        env,
        `HOST=${shq(host)}`,
        `KEY=${shq(`cron:lock:${name}`)}`,
        `TTL_MS=${ttl * 1000}`,
        `CMD=${shq(cmd)}`,
        'token="$(cat /proc/sys/kernel/random/uuid)"',
        'got="$(redis-cli -h "$HOST" --no-auth-warning SET "$KEY" "$token" NX PX "$TTL_MS")"',
        'if [ "$got" != "OK" ]; then echo "lock held by another host, skipping"; exit 0; fi',
        `release() { redis-cli -h "$HOST" --no-auth-warning EVAL "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end" 1 "$KEY" "$token" > /dev/null; }`,
        "trap release EXIT",
        'bash -c "$CMD"',
      ].join("\n");
    } else if (b === "postgresql") {
      note = T(
        "The advisory lock lives as long as the psql session, which runs the command through \\! and releases it automatically if the connection drops. DATABASE_URL comes from the env file. The lock has no TTL here: the session is the lease.",
        "សោ advisory រស់ដរាបណា session psql ដែលដំណើរការពាក្យបញ្ជាតាម \\! ហើយដោះដោយស្វ័យប្រវត្តិបើការតភ្ជាប់ដាច់។ DATABASE_URL មកពីឯកសារ env។ សោគ្មាន TTL ទេ៖ session ជា lease។",
      );
      code = [
        `#!/usr/bin/env bash`,
        `set -Eeuo pipefail`,
        env,
        `: "\${DATABASE_URL:?DATABASE_URL is not set in $ENV_FILE}"`,
        `psql "$DATABASE_URL" -X -A -t -v ON_ERROR_STOP=1 <<'SQL'`,
        `SELECT pg_try_advisory_lock(hashtext('${name}')) AS got \\gset`,
        `\\if :got`,
        `\\! ${cmd.replace(/[\r\n]/g, " ")}`,
        `SELECT pg_advisory_unlock(hashtext('${name}'));`,
        `\\else`,
        `\\echo lock held by another session, skipping`,
        `\\endif`,
        `SQL`,
      ].join("\n");
      if (/[\\:]/.test(cmd))
        invalid(
          "for PostgreSQL the command must not contain a backslash or a colon (psql would interpret them): put it in a script file and give the script path",
        );
    } else if (b === "etcd") {
      note = T(
        "etcdctl lock keeps the lock while the command runs and releases it when the command exits; the lease is kept alive by etcdctl. Needs etcd v3 and endpoints/TLS options in the environment (ETCDCTL_*).",
        "etcdctl lock រក្សាសោពេលពាក្យបញ្ជាដំណើរការ ហើយដោះពេលពាក្យបញ្ជាចេញ៖ lease ត្រូវបានរក្សារស់ដោយ etcdctl។ ត្រូវការ etcd v3 និងជម្រើស endpoints/TLS ក្នុងបរិស្ថាន (ETCDCTL_*)។",
      );
      code = [
        `#!/usr/bin/env bash`,
        `set -Eeuo pipefail`,
        env,
        `CMD=${shq(cmd)}`,
        `etcdctl lock ${shq(`cron/${name}`)} -- bash -c "$CMD"`,
      ].join("\n");
    } else {
      lang = "java";
      note = T(
        "ShedLock stores the lock in a shared table. lockAtMostFor must be longer than the longest run (it is the safety expiry); lockAtLeastFor stops clock skew from letting a second node start right after.",
        "ShedLock រក្សាទុកសោក្នុងតារាងចែករំលែក។ lockAtMostFor ត្រូវតែយូរជាងការដំណើរការវែងបំផុត (វាជាការផុតកំណត់សុវត្ថិភាព)៖ lockAtLeastFor បញ្ឈប់ clock skew មិនឲ្យ node ទីពីរចាប់ផ្តើមភ្លាមៗ។",
      );
      code = [
        `@Configuration`,
        `@EnableScheduling`,
        `@EnableSchedulerLock(defaultLockAtMostFor = "PT${ttl}S")`,
        `public class SchedulerConfig {`,
        `    @Bean`,
        `    public LockProvider lockProvider(DataSource dataSource) {`,
        `        return new JdbcTemplateLockProvider(JdbcTemplateLockProvider.Configuration.builder()`,
        `            .withJdbcTemplate(new JdbcTemplate(dataSource)).usingDbTime().build());`,
        `    }`,
        `}`,
        ``,
        `@Scheduled(cron = "0 0 2 * * *")`,
        `@SchedulerLock(name = "${name}", lockAtMostFor = "PT${ttl}S", lockAtLeastFor = "PT30S")`,
        `public void run() { /* ${cmd.replace(/\*\//g, "* /").slice(0, 80)} */ }`,
        ``,
        `-- table: CREATE TABLE shedlock(name VARCHAR(64) NOT NULL PRIMARY KEY, lock_until TIMESTAMP(3) NOT NULL, locked_at TIMESTAMP(3) NOT NULL, locked_by VARCHAR(255) NOT NULL);`,
      ].join("\n");
    }
    return out(
      [
        `# ${bilingual("Distributed lock", "សោចែកចាយ")}: ${b}`,
        "",
        fence(code, lang),
        "",
        `- ${note}`,
        `- ${bilingual(`Lock lifetime ${fmtSeconds(ttl)}: it must be longer than the slowest run.`, `អាយុសោ ${fmtSeconds(ttl)}៖ ត្រូវតែយូរជាងការដំណើរការយឺតបំផុត។`)}`,
      ].join("\n"),
      "distributed-lock.md",
      { backend: b },
      "text/markdown",
    );
  },
});

const SHUT = ["bash-trap", "systemd", "kubernetes", "docker"] as const;
const graceful = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ Graceful Shutdown របស់ Cron",
  ov: [
    "Generates the settings that let a job finish or clean up when it is stopped: a bash trap that forwards TERM to the child, systemd TimeoutStopSec and KillMode, Kubernetes terminationGracePeriodSeconds and a Docker stop timeout.",
    "បង្កើតការកំណត់ដែលអនុញ្ញាតឲ្យការងារបញ្ចប់ ឬសម្អាតពេលវាត្រូវបានបញ្ឈប់៖ bash trap ដែលបញ្ជូន TERM ទៅកូន systemd TimeoutStopSec និង KillMode Kubernetes terminationGracePeriodSeconds និង Docker stop timeout។",
  ],
  use: [
    "Use it for jobs that write files or hold locks and must not be cut off in the middle.",
    "ប្រើសម្រាប់ការងារដែលសរសេរឯកសារ ឬកាន់សោ ហើយមិនត្រូវកាត់ពាក់កណ្តាលទេ។",
  ],
  limit: [
    `${TXT[0]} A grace period only helps if the program handles SIGTERM; SIGKILL cannot be caught and follows once the period ends.`,
    `${TXT[1]} រយៈពេលអត់ធ្មត់ជួយតែពេលកម្មវិធីដោះស្រាយ SIGTERM៖ SIGKILL មិនអាចចាប់បាន ហើយតាមក្រោយពេលរយៈពេលបញ្ចប់។`,
  ],
  options: [
    selD("kind", SHUT, "bash-trap", ["Where the job runs.", "កន្លែងដែលការងារដំណើរការ។"]),
    CMD,
    num("graceSeconds", 60, ["Seconds allowed to finish after TERM.", "វិនាទីដែលអនុញ្ញាតឲ្យបញ្ចប់ក្រោយ TERM។"], 1, 3600),
    txt("cleanupCommand", "rm -f /var/run/nightly-sync.pid", [
      "Command run on shutdown (bash trap only, optional).",
      "ពាក្យបញ្ជាដែលដំណើរការពេលបិទ (bash trap តែប៉ុណ្ណោះ ស្រេចចិត្ត)។",
    ]),
  ],
  samples: [{}, { kind: "kubernetes", graceSeconds: 120 }],
  related: ["cron-job-timeout-generator", "cron-job-resource-limit-generator", "cron-failure-recovery-script-generator"],
  refs: [...refs, "systemd-service", "k8s-cronjob"],
  run: (o) => {
    const k = o.choice("kind", SHUT, "bash-trap");
    const g = o.int("graceSeconds", 60, 1, 3600);
    let code: string;
    let lang = "bash";
    let note: string;
    if (k === "bash-trap") {
      const cmd = cmdOf(o.str("command", "") ?? "");
      const cl = oneLine(o.str("cleanupCommand", "") ?? "", "cleanupCommand", 500);
      note = T(
        "The trap forwards SIGTERM to the child and waits up to the grace period; the cleanup runs once on exit.",
        "trap បញ្ជូន SIGTERM ទៅកូន ហើយរង់ចាំរហូតដល់រយៈពេលអត់ធ្មត់៖ ការសម្អាតដំណើរការម្តងពេលចេញ។",
      );
      code = [
        `#!/usr/bin/env bash`,
        `set -uo pipefail`,
        `CMD=${shq(cmd)}`,
        `GRACE=${g}`,
        ...(cl ? [`CLEANUP=${shq(cl)}`] : []),
        "child=0",
        `cleanup() { ${cl ? 'bash -c "$CLEANUP" || true' : ":"}; }`,
        "on_term() {",
        '  echo "stop requested, forwarding TERM to $child"',
        '  [ "$child" -gt 0 ] && kill -TERM "$child" 2> /dev/null',
        '  for _ in $(seq 1 "$GRACE"); do kill -0 "$child" 2> /dev/null || break; sleep 1; done',
        '  kill -KILL "$child" 2> /dev/null || true',
        "}",
        "trap on_term TERM INT",
        "trap cleanup EXIT",
        'bash -c "$CMD" &',
        "child=$!",
        'wait "$child"',
      ].join("\n");
    } else if (k === "systemd") {
      lang = "ini";
      note = T(
        "systemd sends SIGTERM, waits TimeoutStopSec, then SIGKILL. KillMode=mixed sends TERM to the main process only and KILL to the rest.",
        "systemd ផ្ញើ SIGTERM រង់ចាំ TimeoutStopSec បន្ទាប់មក SIGKILL។ KillMode=mixed ផ្ញើ TERM ទៅដំណើរការមេតែប៉ុណ្ណោះ និង KILL ទៅដែលនៅសល់។",
      );
      code = `[Service]\nType=oneshot\nKillSignal=SIGTERM\nTimeoutStopSec=${g}\nKillMode=mixed\nSendSIGKILL=yes`;
    } else if (k === "kubernetes") {
      lang = "yaml";
      note = T(
        "The kubelet sends SIGTERM, waits terminationGracePeriodSeconds, then SIGKILL. The default is 30 seconds.",
        "kubelet ផ្ញើ SIGTERM រង់ចាំ terminationGracePeriodSeconds បន្ទាប់មក SIGKILL។ លំនាំដើមគឺ 30 វិនាទី។",
      );
      code = `spec:\n  jobTemplate:\n    spec:\n      template:\n        spec:\n          terminationGracePeriodSeconds: ${g}\n          restartPolicy: Never`;
    } else {
      lang = "bash";
      note = T(
        "docker stop sends SIGTERM and SIGKILL after the timeout. The main process must be PID 1 or use an init (--init) so the signal arrives.",
        "docker stop ផ្ញើ SIGTERM និង SIGKILL ក្រោយ timeout។ ដំណើរការមេត្រូវតែជា PID 1 ឬប្រើ init (--init) ដើម្បីឲ្យសញ្ញាមកដល់។",
      );
      code = `docker run --init --stop-timeout ${g} --name nightly-job example/job:1.0\n# or stop an existing one:\ndocker stop --time ${g} nightly-job`;
    }
    return out(
      [`# ${bilingual("Graceful shutdown", "Graceful shutdown")}: ${k}`, "", fence(code, lang), "", `- ${note}`].join("\n"),
      "graceful-shutdown.md",
      { kind: k },
      "text/markdown",
    );
  },
});

const POLICIES = ["run-once", "run-all", "skip"] as const;
const missedPlan = tool({
  kh: "ឧបករណ៍រៀបចំផែនការស្តារការងារ Cron ដែលខកខាន",
  ov: [
    "Computes the runs a schedule should have made between the last success and a reference time (default: now), then recommends how to recover: run once, run each missed slot, or skip, with the anacron, systemd Persistent=true and Kubernetes settings that do it for you.",
    "គណនាការដំណើរការដែលកាលវិភាគគួរបានធ្វើរវាងជោគជ័យចុងក្រោយ និងពេលយោង (លំនាំដើម៖ ឥឡូវ) ហើយណែនាំរបៀបស្តារ៖ ដំណើរការម្តង ដំណើរការរន្ធដែលខកខាននីមួយៗ ឬរំលង ជាមួយការកំណត់ anacron, systemd Persistent=true និង Kubernetes ដែលធ្វើវាឲ្យអ្នក។",
  ],
  use: ["Use it after an outage to decide what to run by hand.", "ប្រើក្រោយការដាច់ដើម្បីសម្រេចថាត្រូវដំណើរការអ្វីដោយដៃ។"],
  limit: [
    "Uses the shared schedule engine (at most 1,000 runs, 100 years). It lists slots from the expression only: it cannot know whether the job ran by other means. 'Run all' is only right if each run handles its own time window; most jobs want 'run once'.",
    "ប្រើម៉ាស៊ីនកាលវិភាគរួម (យ៉ាងច្រើន 1,000 ដង 100 ឆ្នាំ)។ វារាយរន្ធពីកន្សោមប៉ុណ្ណោះ៖ វាមិនអាចដឹងថាការងារដំណើរការតាមវិធីផ្សេងឬអត់ទេ។ 'ដំណើរការទាំងអស់' ត្រឹមត្រូវតែពេលការដំណើរការនីមួយៗដោះស្រាយបង្អួចពេលរបស់ខ្លួន៖ ការងារភាគច្រើនចង់បាន 'ដំណើរការម្តង'។",
  ],
  options: [
    txt("schedule", "0 2 * * *", ["The schedule of the job.", "កាលវិភាគរបស់ការងារ។"]),
    selD("dialect", DIALECT_IDS, "unix", ["Dialect.", "Dialect។"]),
    txt("scheduleZone", "UTC", ["IANA zone of the schedule.", "ល្វែងម៉ោង IANA នៃកាលវិភាគ។"]),
    txt("lastSuccess", "2026-01-12T02:00:00Z", ["Time of the last successful run (ISO 8601).", "ពេលនៃការដំណើរការជោគជ័យចុងក្រោយ (ISO 8601)។"]),
    txt("asOf", "", ["Reference time (ISO 8601). Empty = now.", "ពេលយោង (ISO 8601)។ ទទេ = ឥឡូវ។"]),
    selD("policy", POLICIES, "run-once", ["Recovery policy.", "គោលការណ៍ស្តារ។"]),
  ],
  samples: [{ asOf: "2026-01-15T12:00:00Z" }, { schedule: "*/30 * * * *", lastSuccess: "2026-01-15T09:00:00Z", policy: "run-all" }],
  related: ["cron-missed-execution-detector", "cron-misfire-simulator", "cron-failure-recovery-script-generator"],
  refs: [...refs, "anacron", "systemd-timer", "k8s-cronjob"],
  run: (o) => {
    const cron = cronOf(o.str("schedule", "") ?? "", o.choice("dialect", DIALECT_IDS, "unix") as DialectId);
    const zone = zoneOf(o.str("scheduleZone", "UTC") ?? "UTC");
    const last = parseWhen(o.str("lastSuccess", "") ?? "", now(), "lastSuccess");
    const asOfText = (o.str("asOf", "") ?? "").trim();
    const asOf = asOfText ? parseWhen(asOfText, now(), "asOf") : now();
    if (asOf < last) invalid("the reference time is before the last success");
    const policy = o.choice("policy", POLICIES, "run-once");
    const { runs, truncated } = runsIn(cron, last + 1, asOf, 1000, zone);
    const gapH = Math.round(((asOf - last) / 3600000) * 10) / 10;
    const rec =
      runs.length === 0
        ? bilingual("Nothing was missed: no scheduled slot lies between the two times.", "គ្មានអ្វីខកខានទេ៖ គ្មានរន្ធកាលវិភាគរវាងពេលទាំងពីរ។")
        : policy === "run-once"
          ? bilingual(
              `Run the job ONCE now: it covers everything since ${isoUtc(last)}. Do not replay ${runs.length} runs.`,
              `ដំណើរការការងារម្តងឥឡូវ៖ វាគ្របដណ្តប់អ្វីៗទាំងអស់តាំងពី ${isoUtc(last)}។ កុំលេងឡើងវិញ ${runs.length} ដង។`,
            )
          : policy === "run-all"
            ? bilingual(
                `Run the job ${runs.length} time(s), once per slot below, oldest first, each with its own scheduled time as input.`,
                `ដំណើរការការងារ ${runs.length} ដង ម្តងក្នុងមួយរន្ធខាងក្រោម ចាស់បំផុតមុន ជាមួយពេលកាលវិភាគរបស់វាជា input។`,
              )
            : bilingual(
                "Skip the missed runs and wait for the next scheduled one. Safe only if the data does not depend on them.",
                "រំលងការដំណើរការដែលខកខាន ហើយរង់ចាំការបន្ទាប់តាមកាលវិភាគ។ សុវត្ថិភាពតែពេលទិន្នន័យមិនពឹងលើវា។",
              );
    const days = Math.max(1, Math.ceil((asOf - last) / 86400000));
    return out(
      [
        `# ${bilingual("Missed job recovery plan", "ផែនការស្តារការងារដែលខកខាន")}`,
        "",
        `- ${bilingual("Last success", "ជោគជ័យចុងក្រោយ")}: ${isoUtc(last)}; ${bilingual("reference time", "ពេលយោង")}: ${isoUtc(asOf)} (${gapH} h)`,
        `- ${bilingual("Missed slots", "រន្ធដែលខកខាន")}: ${runs.length}${truncated ? "+" : ""}`,
        `- **${bilingual("Recommendation", "ការណែនាំ")}**: ${rec}`,
        "",
        runs.length
          ? table(
              ["#", "scheduled (UTC)", `local (${zone.id})`],
              runs.slice(0, 100).map((r, i) => [i + 1, isoUtc(r.utc), r.local]),
              100,
            )
          : "",
        "",
        h2("Prevent it next time", "ការពារលើកក្រោយ"),
        fence(
          `# anacron (/etc/anacrontab): period in days, delay in minutes, id, command\n${Math.min(days, 365)}  15  nightly-job  /usr/local/bin/nightly-job.sh\n\n# systemd timer: catch up after downtime\n[Timer]\nPersistent=true\n\n# Kubernetes CronJob: still start a late run within this many seconds\nstartingDeadlineSeconds: ${Math.min(Math.max(Math.round((asOf - last) / 1000), 60), 86400)}`,
        ),
      ].join("\n"),
      "missed-recovery-plan.md",
      { missed: runs.length },
      "text/markdown",
    );
  },
});

const order = tool({
  kh: "ឧបករណ៍បង្កើតលំដាប់ដំណើរការរបស់ការងារ Cron",
  ov: [
    "Staggers several jobs into one crontab so they run one after another: each starts after the previous one's duration plus a buffer, so they do not compete for the same disk or database.",
    "រៀបការងារច្រើនក្នុង crontab មួយឲ្យដំណើរការម្តងមួយ៖ ការងារនីមួយៗចាប់ផ្តើមក្រោយរយៈពេលរបស់ការងារមុនបូកសតិបណ្តោះអាសន្ន ដូច្នេះវាមិនប្រជែងថាស ឬមូលដ្ឋានទិន្នន័យតែមួយទេ។",
  ],
  use: ["Use it for the nightly block of backup, report and cleanup jobs.", "ប្រើសម្រាប់ប្លុកប្រចាំយប់នៃការងារបម្រុងទុក របាយការណ៍ និងសម្អាត។"],
  limit: [
    "The start times assume each job lasts no longer than the duration you give: a slower run still overlaps the next one (cron does not wait). For a hard order use the dependency generator, which runs the steps in one script. Times are in the zone of the host's cron; the block must fit inside one day.",
    "ពេលចាប់ផ្តើមសន្មតថាការងារនីមួយៗមិនយូរជាងរយៈពេលដែលអ្នកផ្តល់ទេ៖ ការដំណើរការយឺតជាងនៅតែជាន់ការបន្ទាប់ (cron មិនរង់ចាំ)។ សម្រាប់លំដាប់តឹងរឹងប្រើឧបករណ៍ភាពអាស្រ័យ ដែលដំណើរការជំហានក្នុងស្គ្រីបមួយ។ ពេលវេលាតាមល្វែងម៉ោងរបស់ cron នៃម៉ាស៊ីន៖ ប្លុកត្រូវតែសមក្នុងមួយថ្ងៃ។",
  ],
  input: true,
  options: [
    opt(
      "input",
      "textarea",
      ["One job per line: name | longest duration in minutes | command", "ការងារមួយក្នុងមួយបន្ទាត់៖ name | រយៈពេលវែងបំផុតជានាទី | command"],
      { required: true },
    ),
    txt("start", "01:00", ["Start time of the first job (HH:MM).", "ពេលចាប់ផ្តើមការងារទីមួយ (HH:MM)។"]),
    num("bufferMinutes", 5, ["Gap added after each job.", "គម្លាតបន្ថែមក្រោយការងារនីមួយៗ។"], 0, 720),
    txt("dow", "*", ["Day-of-week field of every line (e.g. * or 1-5).", "វាលថ្ងៃក្នុងសប្តាហ៍នៃបន្ទាត់នីមួយៗ (ឧ. * ឬ 1-5)។"]),
  ],
  samples: [
    { input: "backup | 30 | /usr/local/bin/backup.sh\nreport | 15 | /usr/local/bin/report.sh\ncleanup | 10 | /usr/local/bin/cleanup.sh" },
    { input: "dump | 45 | /opt/db/dump.sh\nupload | 20 | /opt/db/upload.sh", start: "21:30", bufferMinutes: 10, dow: "1-5" },
  ],
  related: ["cron-job-dependency-generator", "cron-schedule-conflict-simulator", "cron-multiple-job-timeline"],
  refs: ["man-crontab-5"],
  run: (o, text) => {
    const ls = text
      .split(/\r\n|\r|\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    if (ls.length === 0 || ls.length > 100) invalid("give 1 to 100 jobs");
    const m0 = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((o.str("start", "") ?? "").trim());
    if (!m0) invalid("start must look like 01:00");
    let t = Number((m0 as RegExpExecArray)[1]) * 60 + Number((m0 as RegExpExecArray)[2]);
    const buf = o.int("bufferMinutes", 5, 0, 720);
    const dow = (o.str("dow", "*") ?? "*").trim();
    if (!/^[0-7A-Za-z*,\-/]{1,30}$/.test(dow)) invalid("dow is not a day-of-week field");
    const rows: string[] = [];
    const tbl: (string | number)[][] = [];
    for (const l of ls) {
      const p = l.split("|").map((s) => s.trim());
      if (p.length < 3) invalid(`line not understood: "${l.slice(0, 50)}" (name | minutes | command)`);
      const name = safeName(p[0], "name");
      const dur = Number(p[1]);
      if (!Number.isInteger(dur) || dur < 1 || dur > 1440) invalid(`duration of ${name} must be 1 to 1440 minutes`);
      const cmd = cmdOf(p.slice(2).join("|"));
      if (t + dur > 1440) invalid("the block does not fit inside one day: shorten the jobs or start earlier");
      const hh = Math.floor(t / 60);
      const mm = t % 60;
      rows.push(`${mm} ${hh} * * ${dow} ${cmd.replace(/%/g, "\\%")} >> /var/log/${name}.log 2>&1`);
      tbl.push([
        name,
        `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
        dur,
        `${String(Math.floor(Math.min(t + dur, 1439) / 60)).padStart(2, "0")}:${String(Math.min(t + dur, 1439) % 60).padStart(2, "0")}`,
      ]);
      t += dur + buf;
    }
    return out(
      [
        `# ${bilingual("Job execution order", "លំដាប់ដំណើរការការងារ")}`,
        "",
        fence(rows.join("\n"), "crontab"),
        "",
        table(["job", "starts", "minutes", "latest end"], tbl),
        "",
        `- ${bilingual("A run longer than its duration overlaps the next job. Add a lock or use the dependency generator for a hard order.", "ការដំណើរការយូរជាងរយៈពេលរបស់វាជាន់ការងារបន្ទាប់។ បន្ថែមសោ ឬប្រើឧបករណ៍ភាពអាស្រ័យសម្រាប់លំដាប់តឹងរឹង។")}`,
      ].join("\n"),
      "job-order.md",
      { jobs: tbl.length },
      "text/markdown",
    );
  },
});

const LIMITS = ["systemd-run", "ulimit-nice", "cgroup-v2", "docker", "kubernetes"] as const;
const resource = tool({
  kh: "ឧបករណ៍បង្កើតដែនកំណត់ធនធានរបស់ការងារ Cron",
  ov: [
    "Generates the commands that cap CPU, memory, IO and run time of a job: systemd-run properties, ulimit with nice and ionice, a cgroup v2 setup, Docker run flags or Kubernetes requests and limits.",
    "បង្កើតពាក្យបញ្ជាដែលកំណត់ CPU អង្គចងចាំ IO និងពេលដំណើរការនៃការងារ៖ ទ្រព្យសម្បត្តិ systemd-run ulimit ជាមួយ nice និង ionice ការដំឡើង cgroup v2 ជម្រើស Docker run ឬ requests និង limits របស់ Kubernetes។",
  ],
  use: [
    "Use it so a runaway batch cannot starve the web server on the same machine.",
    "ប្រើដើម្បីកុំឲ្យ batch រត់ហួសកម្រិតបង្អត់ម៉ាស៊ីនបម្រើវ៉ិបលើម៉ាស៊ីនតែមួយ។",
  ],
  limit: [
    `${TXT[0]} Limits kill or throttle the job when reached (memory limits end in the OOM killer): size them from measurements. systemd-run and cgroup v2 need a recent systemd and root.`,
    `${TXT[1]} ដែនកំណត់សម្លាប់ ឬបន្ថយល្បឿនការងារពេលដល់ (ដែនកំណត់អង្គចងចាំបញ្ចប់ដោយ OOM killer)៖ កំណត់ទំហំពីការវាស់។ systemd-run និង cgroup v2 ត្រូវការ systemd ថ្មី និង root។`,
  ],
  options: [
    selD("kind", LIMITS, "systemd-run", ["Where limits are applied.", "កន្លែងដែលដែនកំណត់ត្រូវបានអនុវត្ត។"]),
    CMD,
    num("cpuPercent", 50, ["CPU limit, percent of one core.", "ដែនកំណត់ CPU ភាគរយនៃស្នូលមួយ។"], 1, 6400),
    num("memoryMb", 512, ["Memory limit in MB.", "ដែនកំណត់អង្គចងចាំជា MB។"], 16, 1048576),
    num("maxSeconds", 3600, ["Run time limit in seconds.", "ដែនកំណត់ពេលដំណើរការជាវិនាទី។"], 1, 604800),
  ],
  samples: [{}, { kind: "docker", cpuPercent: 100, memoryMb: 1024, maxSeconds: 1800 }],
  related: ["cron-job-timeout-generator", "cron-graceful-shutdown-configuration-generator", "cron-least-privilege-configuration-generator"],
  refs: [...refs, "systemd-exec", "docker-cli", "k8s-cronjob"].filter((r) => r !== "systemd-exec"),
  run: (o) => {
    const k = o.choice("kind", LIMITS, "systemd-run");
    const cmd = cmdOf(o.str("command", "") ?? "");
    const cpu = o.int("cpuPercent", 50, 1, 6400);
    const mem = o.int("memoryMb", 512, 16, 1048576);
    const sec = o.int("maxSeconds", 3600, 1, 604800);
    let code: string;
    let lang = "bash";
    if (k === "systemd-run")
      code = `systemd-run --wait --collect --pipe -p CPUQuota=${cpu}% -p MemoryMax=${mem}M -p MemorySwapMax=0 -p IOWeight=50 -p RuntimeMaxSec=${sec} -- /bin/bash -c ${shq(cmd)}`;
    else if (k === "ulimit-nice")
      code = `# ulimit -v is in KB of virtual memory; cpu time is in seconds of CPU, not wall time\n(\n  ulimit -v ${mem * 1024}\n  ulimit -t ${sec}\n  exec nice -n 10 ionice -c2 -n7 timeout ${sec} /bin/bash -c ${shq(cmd)}\n)`;
    else
      code =
        k === "cgroup-v2"
          ? `# needs root and the cpu and memory controllers enabled in the parent cgroup\nCG=/sys/fs/cgroup/cron-job\nmkdir -p "$CG"\necho "${Math.round(cpu * 1000)} 100000" > "$CG/cpu.max"\necho ${mem * 1024 * 1024} > "$CG/memory.max"\necho 0 > "$CG/memory.swap.max"\necho $$ > "$CG/cgroup.procs"\nexec timeout ${sec} /bin/bash -c ${shq(cmd)}`
          : "";
    if (k === "docker")
      code = `docker run --rm --cpus=${(cpu / 100).toFixed(2)} --memory=${mem}m --memory-swap=${mem}m --pids-limit=256 --stop-timeout=30 example/job:1.0 timeout ${sec} /bin/sh -c ${shq(cmd)}`;
    if (k === "kubernetes") {
      lang = "yaml";
      code = `spec:\n  jobTemplate:\n    spec:\n      activeDeadlineSeconds: ${sec}\n      template:\n        spec:\n          containers:\n            - name: job\n              resources:\n                requests: {cpu: "${Math.max(10, Math.round(cpu / 2))}m", memory: "${Math.round(mem / 2)}Mi"}\n                limits: {cpu: "${cpu * 10}m", memory: "${mem}Mi"}`;
    }
    return out(
      [
        `# ${bilingual("Job resource limits", "ដែនកំណត់ធនធានការងារ")}: ${k}`,
        "",
        fence(code, lang),
        "",
        `- ${bilingual("Measure the real peak first and leave headroom: a limit that is too low turns a slow job into a killed one.", "វាស់កំពូលពិតជាមុន ហើយទុកចន្លោះ៖ ដែនកំណត់ទាបពេកធ្វើឲ្យការងារយឺតទៅជាការងារដែលត្រូវបានសម្លាប់។")}`,
      ].join("\n"),
      "resource-limits.md",
      { kind: k },
      "text/markdown",
    );
  },
});

const USER = /^[a-z_][a-z0-9_-]{0,31}$/;
const leastPriv = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់សិទ្ធិតិចបំផុតរបស់ Cron",
  ov: [
    "Generates the pieces of a least-privilege setup: a dedicated system user, cron.allow, file modes, one sudoers rule limited to a single command and systemd hardening options.",
    "បង្កើតផ្នែកនៃការដំឡើងសិទ្ធិតិចបំផុត៖ អ្នកប្រើប្រព័ន្ធជាក់លាក់ cron.allow mode ឯកសារ ច្បាប់ sudoers មួយដែលកំណត់ត្រឹមពាក្យបញ្ជាតែមួយ និងជម្រើស systemd hardening។",
  ],
  use: [
    "Use it to move a root job to a user that can only do what the job needs.",
    "ប្រើដើម្បីផ្លាស់ការងារ root ទៅអ្នកប្រើដែលអាចធ្វើតែអ្វីដែលការងារត្រូវការ។",
  ],
  limit: [
    `${TXT[0]} Always validate sudoers with visudo -cf before installing it: a broken sudoers file locks sudo out. Hardening options depend on the systemd version.`,
    `${TXT[1]} ផ្ទៀងផ្ទាត់ sudoers ដោយ visudo -cf ជានិច្ចមុនដំឡើង៖ ឯកសារ sudoers ខូចចាក់សោ sudo ចេញ។ ជម្រើស hardening អាស្រ័យលើកំណែ systemd។`,
  ],
  options: [
    txt("user", "cronjob", ["Dedicated user name.", "ឈ្មោះអ្នកប្រើជាក់លាក់។"]),
    txt("scriptPath", "/usr/local/bin/nightly-job.sh", ["Absolute path of the script the job runs.", "ផ្លូវដាច់ខាតនៃស្គ្រីបដែលការងារដំណើរការ។"]),
    txt("privilegedCommand", "/usr/bin/systemctl restart app.service", [
      "The single command that needs root (optional, becomes the only sudoers rule).",
      "ពាក្យបញ្ជាតែមួយដែលត្រូវការ root (ស្រេចចិត្ត ក្លាយជាច្បាប់ sudoers តែមួយ)។",
    ]),
    txt("dataDir", "/var/lib/nightly-job", ["Directory the job may write.", "ថតដែលការងារអាចសរសេរ។"]),
  ],
  samples: [{}, { user: "etl", scriptPath: "/opt/etl/bin/run.sh", privilegedCommand: "", dataDir: "/srv/etl/data" }],
  related: ["cron-privileged-execution-detector", "cron-secure-environment-generator", "cron-security-checklist-generator"],
  refs: ["man-crontab-5", "man-cron-8"],
  run: (o) => {
    const u = (o.str("user", "") ?? "").trim();
    if (!USER.test(u)) invalid("user must be a lower-case system user name");
    if (u === "root") invalid("pick a dedicated user, not root");
    const script = safePath(o.str("scriptPath", "") ?? "", "scriptPath");
    const data = safePath(o.str("dataDir", "") ?? "", "dataDir");
    const priv = oneLine(o.str("privilegedCommand", "") ?? "", "privilegedCommand", 300);
    if (priv && (!priv.startsWith("/") || /[*?\\\n,:=!()]/.test(priv)))
      invalid("privilegedCommand must be one absolute path with plain arguments (no wildcard, comma, colon or backslash)");
    const unit = [
      "[Service]",
      `User=${u}`,
      "NoNewPrivileges=yes",
      "PrivateTmp=yes",
      "ProtectSystem=strict",
      "ProtectHome=yes",
      `ReadWritePaths=${data}`,
      "CapabilityBoundingSet=",
      "RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6",
      "SystemCallFilter=@system-service",
    ].join("\n");
    return out(
      [
        `# ${bilingual("Least privilege setup", "ការដំឡើងសិទ្ធិតិចបំផុត")}: ${u}`,
        "",
        h2("1. User and files", "1. អ្នកប្រើ និងឯកសារ"),
        fence(
          [
            `useradd --system --home-dir ${shq(data)} --create-home --shell /usr/sbin/nologin ${u}`,
            `install -d -o ${u} -g ${u} -m 0750 ${shq(data)}`,
            `chown root:root ${shq(script)}`,
            `chmod 0755 ${shq(script)}   # root-owned: the job user cannot edit what it runs`,
            `echo ${u} >> /etc/cron.allow   # only listed users may use crontab`,
          ].join("\n"),
          "bash",
        ),
        "",
        h2("2. Crontab of that user", "2. Crontab របស់អ្នកប្រើនោះ"),
        fence(`# crontab -u ${u} -e\n17 2 * * * ${script} >> ${data}/job.log 2>&1`, "crontab"),
        ...(priv
          ? [
              "",
              h2("3. One sudoers rule", "3. ច្បាប់ sudoers មួយ"),
              fence(
                `# /etc/sudoers.d/${u}  (edit with: visudo -f /etc/sudoers.d/${u}; check: visudo -cf /etc/sudoers.d/${u})\n${u} ALL=(root) NOPASSWD: ${priv}`,
              ),
            ]
          : []),
        "",
        h2("systemd service hardening (if the job runs as a service)", "systemd service hardening (ប្រសិនបើការងារដំណើរការជា service)"),
        fence(unit, "ini"),
      ].join("\n"),
      "least-privilege.md",
      { user: u },
      "text/markdown",
    );
  },
});

const secureEnv = tool({
  kh: "ឧបករណ៍បង្កើតបរិស្ថានសុវត្ថិភាពរបស់ Cron",
  ov: [
    "Generates a predictable, minimal crontab environment: explicit SHELL, PATH and MAILTO, a protected env file template listing only variable NAMES, and a wrapper that starts the job with a clean environment (env -i).",
    "បង្កើតបរិស្ថាន crontab តិចតួច និងអាចទាយបាន៖ SHELL PATH និង MAILTO ច្បាស់លាស់ ពុម្ពឯកសារ env ដែលការពារដែលរាយតែ ឈ្មោះ អថេរ និងស្គ្រីបរុំដែលចាប់ផ្តើមការងារដោយបរិស្ថានស្អាត (env -i)។",
  ],
  use: [
    "Use it to stop jobs depending on whatever the login shell happened to export.",
    "ប្រើដើម្បីបញ្ឈប់ការងារមិនឲ្យពឹងលើអ្វីដែល login shell បាន export។",
  ],
  limit: [
    `${TXT[0]} Only variable names are used: put the values into the env file on the host yourself, with mode 0600; nothing secret is asked for or printed here.`,
    `${TXT[1]} ប្រើតែឈ្មោះអថេរ៖ ដាក់តម្លៃក្នុងឯកសារ env លើម៉ាស៊ីនដោយខ្លួនឯង សិទ្ធិ 0600៖ គ្មានអ្វីសម្ងាត់ត្រូវបានសុំ ឬបោះពុម្ពនៅទីនេះទេ។`,
  ],
  options: [
    selD("shell", ["/bin/bash", "/bin/sh"], "/bin/bash", ["Shell for crontab lines.", "shell សម្រាប់បន្ទាត់ crontab។"]),
    txt("path", "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", [
      "Explicit PATH (absolute directories only).",
      "PATH ច្បាស់លាស់ (ថតដាច់ខាតតែប៉ុណ្ណោះ)។",
    ]),
    txt("mailto", "ops@example.com", ["Where job output mail goes (empty = nobody).", "កន្លែងដែលសំបុត្រលទ្ធផលការងារទៅ (ទទេ = គ្មាននរណា)។"]),
    txt("variables", "DB_HOST, DB_USER, DB_PASSWORD", [
      "Names of the variables the job needs, comma separated.",
      "ឈ្មោះអថេរដែលការងារត្រូវការ ញែកដោយក្បៀស។",
    ]),
    txt("envFile", "/etc/cron-jobs/nightly.env", ["Path of the protected env file.", "ផ្លូវឯកសារ env ដែលការពារ។"]),
  ],
  samples: [{}, { shell: "/bin/sh", path: "/usr/bin:/bin", mailto: "", variables: "API_URL, API_TOKEN", envFile: "/etc/app/cron.env" }],
  related: [
    "cron-hardcoded-secret-detector",
    "cron-sensitive-environment-variable-detector",
    "cron-least-privilege-configuration-generator",
  ],
  refs: ["man-crontab-5"],
  run: (o) => {
    const path = oneLine(o.str("path", "") ?? "", "path", 500);
    if (!path.split(":").every((p) => p.startsWith("/") && !p.includes("..") && !/^\/(tmp|var\/tmp|dev\/shm)(\/|$)/.test(p)))
      invalid("path must list absolute directories only and none in /tmp");
    const mail = (o.str("mailto", "") ?? "").trim();
    if (mail && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(mail)) invalid("mailto must be an e-mail address or empty");
    const names = (o.str("variables", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((n) => envName(n, "variables"));
    if (names.length > 50) invalid("at most 50 variables");
    const env = safePath(o.str("envFile", "") ?? "", "envFile");
    return out(
      [
        `# ${bilingual("Secure cron environment", "បរិស្ថាន cron សុវត្ថិភាព")}`,
        "",
        h2("Top of the crontab", "ខាងលើនៃ crontab"),
        fence(
          [
            `SHELL=${o.str("shell", "/bin/bash")}`,
            `PATH=${path}`,
            `MAILTO=${mail ? `"${mail}"` : '""'}`,
            "",
            `17 2 * * * /usr/bin/env -i HOME=/var/lib/nightly PATH=${path} /usr/local/bin/run-with-env.sh >> /var/log/nightly.log 2>&1`,
          ].join("\n"),
          "crontab",
        ),
        "",
        h2(`Env file template: ${env}`, `ពុម្ពឯកសារ env: ${env}`),
        fence(names.map((n) => `${n}=`).join("\n") || "# no variables", "bash"),
        fence([`install -m 0600 -o root -g root /dev/null ${shq(env)}`, `# then edit ${env} and fill in the values`].join("\n"), "bash"),
        "",
        h2("Wrapper: /usr/local/bin/run-with-env.sh", "ស្គ្រីបរុំ: /usr/local/bin/run-with-env.sh"),
        fence(
          [
            "#!/usr/bin/env bash",
            "set -Eeuo pipefail",
            "umask 077",
            `ENV_FILE=${shq(env)}`,
            'set -a; . "$ENV_FILE"; set +a',
            ...names.map((n) => `: "\${${n}:?${n} is not set in $ENV_FILE}"`),
            'exec /usr/local/bin/nightly-job "$@"',
          ].join("\n"),
          "bash",
        ),
        "",
        `- ${bilingual("Values never appear in the crontab, the process list or this page.", "តម្លៃមិនលេចក្នុង crontab បញ្ជីដំណើរការ ឬទំព័រនេះទេ។")}`,
      ].join("\n"),
      "secure-environment.md",
      { variables: names.length },
      "text/markdown",
    );
  },
});

interface Item {
  area: Pair;
  text: Pair;
  scopes: readonly string[];
}
const ITEMS: Item[] = [
  {
    area: ["Access", "ការចូលប្រើ"],
    text: [
      "Only listed users can use cron (cron.allow) and crontab files are mode 0600.",
      "មានតែអ្នកប្រើដែលបានរាយអាចប្រើ cron (cron.allow) ហើយឯកសារ crontab មាន mode 0600។",
    ],
    scopes: ["user", "system"],
  },
  {
    area: ["Access", "ការចូលប្រើ"],
    text: [
      "Each job runs as a dedicated user with the fewest rights it needs, not as root.",
      "ការងារនីមួយៗដំណើរការជាអ្នកប្រើជាក់លាក់ដែលមានសិទ្ធិតិចបំផុត មិនមែន root ទេ។",
    ],
    scopes: ["user", "system", "container"],
  },
  {
    area: ["Files", "ឯកសារ"],
    text: [
      "Scripts and /etc/cron.* files are owned by root and not writable by group or others.",
      "ស្គ្រីប និងឯកសារ /etc/cron.* មាន root ជាម្ចាស់ ហើយក្រុម ឬអ្នកដទៃមិនអាចសរសេរបាន។",
    ],
    scopes: ["system"],
  },
  {
    area: ["Files", "ឯកសារ"],
    text: [
      "Scripts run by a privileged job are not editable by the user the job serves.",
      "ស្គ្រីបដែលដំណើរការដោយការងារមានសិទ្ធិមិនអាចកែដោយអ្នកប្រើដែលការងារបម្រើ។",
    ],
    scopes: ["user", "system"],
  },
  {
    area: ["Files", "ឯកសារ"],
    text: [
      "Log and data directories are dedicated, with mode 0750, and logs are rotated.",
      "ថតកំណត់ហេតុ និងទិន្នន័យជាថតជាក់លាក់ mode 0750 ហើយកំណត់ហេតុត្រូវបានបង្វិល។",
    ],
    scopes: ["user", "system", "container"],
  },
  {
    area: ["Secrets", "អាថ៌កំបាំង"],
    text: [
      "No password, token or key in the crontab, the script or the command line; they come from a 0600 env file or a secret store.",
      "គ្មានពាក្យសម្ងាត់ token ឬ key ក្នុង crontab ស្គ្រីប ឬបន្ទាត់ពាក្យបញ្ជាទេ៖ ពួកវាមកពីឯកសារ env 0600 ឬឃ្លាំងអាថ៌កំបាំង។",
    ],
    scopes: ["user", "system", "container"],
  },
  {
    area: ["Secrets", "អាថ៌កំបាំង"],
    text: [
      "Anything that was ever pasted into a ticket, chat or repository is rotated.",
      "អ្វីដែលធ្លាប់បានបិទភ្ជាប់ក្នុងសំបុត្របញ្ហា ជជែក ឬ repository ត្រូវបានប្តូរ។",
    ],
    scopes: ["user", "system", "container"],
  },
  {
    area: ["Environment", "បរិស្ថាន"],
    text: [
      "SHELL, PATH and MAILTO are set explicitly; PATH has no '.', no empty entry and no world-writable directory.",
      "SHELL PATH និង MAILTO ត្រូវបានកំណត់ច្បាស់លាស់៖ PATH គ្មាន '.' គ្មានធាតុទទេ និងគ្មានថតដែលអ្នកណាក៏សរសេរបាន។",
    ],
    scopes: ["user", "system"],
  },
  {
    area: ["Environment", "បរិស្ថាន"],
    text: [
      "Commands use absolute paths; no job depends on the working directory or on ~.",
      "ពាក្យបញ្ជាប្រើផ្លូវដាច់ខាត៖ គ្មានការងារពឹងលើថតការងារ ឬ ~។",
    ],
    scopes: ["user", "system", "container"],
  },
  {
    area: ["Commands", "ពាក្យបញ្ជា"],
    text: [
      "Variables are quoted, no eval, no curl | sh, no chmod 777, no wildcard passed to tar or rsync without ./ or --.",
      "អថេរមានសម្រង់ គ្មាន eval គ្មាន curl | sh គ្មាន chmod 777 គ្មាន wildcard បញ្ជូនទៅ tar ឬ rsync ដោយគ្មាន ./ ឬ --។",
    ],
    scopes: ["user", "system", "container"],
  },
  {
    area: ["Commands", "ពាក្យបញ្ជា"],
    text: [
      "Destructive commands list first, guard against empty variables and are limited to a dedicated directory.",
      "ពាក្យបញ្ជាបំផ្លាញរាយជាមុន ការពារអថេរទទេ និងកំណត់ត្រឹមថតជាក់លាក់។",
    ],
    scopes: ["user", "system", "container"],
  },
  {
    area: ["Reliability", "ភាពអាចទុកចិត្តបាន"],
    text: [
      "Every job has a lock against overlap, a timeout, and an exit code that means something.",
      "ការងារនីមួយៗមានសោប្រឆាំងការជាន់គ្នា timeout និង exit code ដែលមានអត្ថន័យ។",
    ],
    scopes: ["user", "system", "container"],
  },
  {
    area: ["Reliability", "ភាពអាចទុកចិត្តបាន"],
    text: [
      "Retries only wrap idempotent work, with a cap and a growing pause.",
      "ការព្យាយាមឡើងវិញរុំតែការងារ idempotent ជាមួយដែនកំណត់ និងការផ្អាកកើនឡើង។",
    ],
    scopes: ["user", "system", "container"],
  },
  {
    area: ["Monitoring", "ការត្រួតពិនិត្យ"],
    text: [
      "A failure reaches a person (mail, chat) and a missing run is noticed (heartbeat or stamp check).",
      "ការបរាជ័យទៅដល់មនុស្ស (សំបុត្រ ជជែក) ហើយការដំណើរការដែលបាត់ត្រូវបានកត់សម្គាល់ (heartbeat ឬការត្រួតពិនិត្យត្រា)។",
    ],
    scopes: ["user", "system", "container"],
  },
  {
    area: ["Monitoring", "ការត្រួតពិនិត្យ"],
    text: [
      "Job output goes to a log with a timestamp; changes to crontab files are audited.",
      "លទ្ធផលការងារទៅកំណត់ហេតុមាន timestamp៖ ការផ្លាស់ប្តូរឯកសារ crontab ត្រូវបានសវនកម្ម។",
    ],
    scopes: ["user", "system"],
  },
  {
    area: ["Time", "ពេលវេលា"],
    text: [
      "The time zone is explicit, DST gaps and repeats are considered, and jobs are not at 02:00-03:00 local if that matters.",
      "ល្វែងម៉ោងច្បាស់លាស់ គម្លាត និងការធ្វើម្តងទៀតនៃ DST ត្រូវបានពិចារណា ហើយការងារមិននៅម៉ោង 02:00-03:00 មូលដ្ឋានបើវាសំខាន់។",
    ],
    scopes: ["user", "system", "container"],
  },
  {
    area: ["Container", "Container"],
    text: [
      "The container runs as a non-root user, read-only root file system, no --privileged, with CPU and memory limits.",
      "container ដំណើរការជាអ្នកប្រើមិនមែន root ប្រព័ន្ធឯកសារឫសសម្រាប់អានតែ គ្មាន --privileged ជាមួយដែនកំណត់ CPU និងអង្គចងចាំ។",
    ],
    scopes: ["container"],
  },
  {
    area: ["Container", "Container"],
    text: [
      "Images are pinned by digest or tag you control, and secrets are mounted, not baked into the image.",
      "រូបភាពត្រូវបានចងដោយ digest ឬ tag ដែលអ្នកគ្រប់គ្រង ហើយអាថ៌កំបាំងត្រូវបាន mount មិនដាក់ក្នុងរូបភាពទេ។",
    ],
    scopes: ["container"],
  },
];
const checklist = tool({
  kh: "ឧបករណ៍បង្កើតបញ្ជីត្រួតពិនិត្យសុវត្ថិភាព Cron",
  ov: [
    "Generates a Markdown checklist for reviewing a cron setup, grouped by access, files, secrets, environment, commands, reliability, monitoring and time, for a user crontab, a system cron host or a container.",
    "បង្កើតបញ្ជីត្រួតពិនិត្យ Markdown សម្រាប់ពិនិត្យការដំឡើង cron ដាក់ជាក្រុមតាមការចូលប្រើ ឯកសារ អាថ៌កំបាំង បរិស្ថាន ពាក្យបញ្ជា ភាពអាចទុកចិត្តបាន ការត្រួតពិនិត្យ និងពេលវេលា សម្រាប់ crontab អ្នកប្រើ ម៉ាស៊ីន cron ប្រព័ន្ធ ឬ container។",
  ],
  use: ["Use it as the review list before a crontab goes to production.", "ប្រើជាបញ្ជីពិនិត្យមុន crontab ទៅផលិតកម្ម។"],
  limit: [
    "A general checklist, not a standard or a compliance guarantee: it does not know your environment, so every item is a question to answer for your host. Passing the list does not make a setup secure.",
    "បញ្ជីត្រួតពិនិត្យទូទៅ មិនមែនស្តង់ដារ ឬការធានាការអនុលោមទេ៖ វាមិនស្គាល់បរិស្ថានរបស់អ្នក ដូច្នេះធាតុនីមួយៗជាសំណួរត្រូវឆ្លើយសម្រាប់ម៉ាស៊ីនរបស់អ្នក។ ការឆ្លងបញ្ជីមិនធ្វើឲ្យការដំឡើងមានសុវត្ថិភាពទេ។",
  ],
  options: [
    selD("scope", ["user", "system", "container"], "system", ["What is being reviewed.", "អ្វីដែលកំពុងត្រូវបានពិនិត្យ។"]),
    txt("title", "Cron security review", ["Title of the checklist.", "ចំណងជើងនៃបញ្ជីត្រួតពិនិត្យ។"]),
  ],
  samples: [{}, { scope: "container", title: "Container cron review" }],
  related: ["cron-job-security-analyzer", "cron-least-privilege-configuration-generator", "cron-secure-environment-generator"],
  refs: ["man-crontab-5", "man-cron-8"],
  run: (o) => {
    const scope = o.choice("scope", ["user", "system", "container"] as const, "system");
    const title = oneLine(o.str("title", "") ?? "", "title", 100).replace(/[#`]/g, "");
    const items = ITEMS.filter((i) => i.scopes.includes(scope));
    const areas = [...new Set(items.map((i) => pick(i.area)))];
    return out(
      [
        `# ${title}`,
        "",
        ...areas.flatMap((a) => [`## ${a}`, ...items.filter((i) => pick(i.area) === a).map((i) => `- [ ] ${pick(i.text)}`), ""]),
        bilingual(
          "Answer each item for your host and write the evidence next to it (command output, file mode, ticket).",
          "ឆ្លើយធាតុនីមួយៗសម្រាប់ម៉ាស៊ីនរបស់អ្នក ហើយសរសេរភស្តុតាងក្បែរវា (លទ្ធផលពាក្យបញ្ជា file mode សំបុត្របញ្ហា)។",
        ),
      ].join("\n"),
      "cron-security-checklist.md",
      { items: items.length },
      "text/markdown",
    );
  },
});

void bool;
export const reliabilityCfg: Record<string, CronTool> = {
  "cron-flock-command-generator": flockCmd,
  "cron-concurrent-execution-prevention-generator": concurrent,
  "cron-distributed-lock-configuration-generator": distLock,
  "cron-graceful-shutdown-configuration-generator": graceful,
  "cron-missed-job-recovery-planner": missedPlan,
  "cron-job-execution-order-generator": order,
  "cron-job-resource-limit-generator": resource,
  "cron-least-privilege-configuration-generator": leastPriv,
  "cron-secure-environment-generator": secureEnv,
  "cron-security-checklist-generator": checklist,
};
