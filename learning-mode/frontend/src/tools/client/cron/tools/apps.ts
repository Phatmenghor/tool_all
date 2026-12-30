/* Cron Tools, Application Scheduler Tools part 1: Spring (9), Quartz (8) and plain Java (2). Part 2 (Node.js, Python, PHP, .NET, Go, Kotlin, Ruby, Rust) is in apps-more.ts. */
import { bo, int, line, mk, nu, out, pw, se, ta, tx, type CronTool, type Opts } from "../core/b-kit";
import { schedule } from "../core/b-dialect";
import { J, JAVA_LIM, JREFS_QUARTZ, JREFS_SPRING, javaId, javaPackage, jstr, pkgLine, zoneOf } from "../core/b-java";
import { fail } from "../core/errors";
import { appMore } from "./apps-more";

const SREL = ["spring-boot-scheduled-task-generator", "spring-cron-scheduler-generator", "spring-shedlock-configuration-generator"];

function springSched(o: Opts, kind: string): { ann: string; notes: string[] } {
  const zone = zoneOf(o);
  const prop = o.bool("property", false);
  const initial = o.int("initialDelayMs", 0, 0, 31_536_000_000);
  const interval = o.int("intervalMs", 60_000, 1, 31_536_000_000);
  const extra = initial > 0 ? `, initialDelay = ${initial}` : "";
  if (kind === "cron") {
    const s = schedule(o, "schedule", "0 0 2 * * *", "spring");
    const body = prop ? `"\${app.job.cron:${s.expr}}"` : jstr(s.expr);
    return { ann: `@Scheduled(cron = ${body}${zone ? `, zone = ${jstr(zone)}` : ""})`, notes: s.notes };
  }
  const attr = kind === "fixedRate" ? "fixedRate" : "fixedDelay";
  return {
    ann: prop
      ? `@Scheduled(${attr}String = "\${app.job.${attr}:${interval}}"${extra ? `, initialDelayString = "\${app.job.initialDelay:${initial}}"` : ""})`
      : `@Scheduled(${attr} = ${interval}${extra})`,
    notes: [],
  };
}

const comments = (n: string[]): string => (n.length ? `${n.map((x) => `// ${x}`).join("\n")}\n` : "");
const kindOpt = J.kind;

const bootTask = mk({
  kh: "កម្មវិធីបង្កើតកិច្ចការតាមកាលវិភាគរបស់ Spring Boot",
  subj: [
    "a Spring Boot application class with @EnableScheduling and a scheduled component",
    "class កម្មវិធី Spring Boot ដែលមាន @EnableScheduling និង component តាមកាលវិភាគ",
  ],
  lim: JAVA_LIM,
  opts: [
    J.pkg,
    J.cls,
    J.method,
    kindOpt,
    tx(
      "schedule",
      "0 0 2 * * *",
      "Spring cron (six fields, seconds first) for kind cron. A Unix 5-field cron is converted.",
      "cron របស់ Spring (6 វាល វិនាទីមុន) សម្រាប់ kind cron។ cron Unix 5 វាល ត្រូវបានបម្លែង។",
    ),
    J.zone,
    J.interval,
    J.initial,
    J.property,
  ],
  s: [{}, { kind: "fixedDelay", className: "SyncTask", methodName: "sync", intervalMs: 30000, initialDelayMs: 5000 }],
  rel: ["spring-scheduled-annotation-generator", "spring-taskscheduler-configuration-generator", "spring-shedlock-configuration-generator"],
  refs: JREFS_SPRING,
  run: (o) => {
    const pkg = javaPackage(o);
    const cls = javaId(o, "className", "NightlyJob");
    const m = javaId(o, "methodName", "run");
    const k = o.choice("kind", ["cron", "fixedRate", "fixedDelay"], "cron");
    const { ann, notes } = springSched(o, k);
    return out(
      `${pkgLine(pkg)}${comments(notes)}import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
@EnableScheduling
public class Application {
    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }
}

@Component
class ${cls} {
    private static final Logger log = LoggerFactory.getLogger(${cls}.class);

    ${ann}
    public void ${m}() {
        log.info("${cls}.${m} started");
        try {
            // TODO: the work of the job. An exception here is logged and the schedule continues.
        } catch (Exception e) {
            log.error("${cls}.${m} failed", e);
        }
    }
}
// By default Spring uses ONE scheduler thread: a slow task delays the others. See the TaskScheduler / thread pool generators.
// With several application instances every instance runs the task: use ShedLock or a Kubernetes CronJob to run it once.
`,
      `${cls}.java`,
    );
  },
});

const annotation = mk({
  kh: "កម្មវិធីបង្កើត Annotation @Scheduled របស់ Spring",
  subj: [
    "a @Scheduled annotation with cron, fixedRate or fixedDelay attributes",
    "annotation @Scheduled ដែលមានគុណលក្ខណៈ cron, fixedRate ឬ fixedDelay",
  ],
  lim: JAVA_LIM,
  opts: [
    kindOpt,
    tx("schedule", "0 */5 * * * *", "Spring cron for kind cron.", "cron របស់ Spring សម្រាប់ kind cron។"),
    J.zone,
    J.interval,
    J.initial,
    J.property,
  ],
  s: [{}, { kind: "fixedRate", intervalMs: 5000, initialDelayMs: 1000, property: true }],
  rel: ["spring-boot-scheduled-task-generator", "spring-fixed-rate-scheduler-generator", "spring-cron-scheduler-generator"],
  refs: JREFS_SPRING,
  run: (o) => {
    const k = o.choice("kind", ["cron", "fixedRate", "fixedDelay"], "cron");
    const r = springSched(o, k);
    return out(
      `${comments(r.notes)}${r.ann}\n// The annotated method must return void and take no arguments; @EnableScheduling must be on a @Configuration class.\n`,
      "scheduled.java",
    );
  },
});

const fixed = (kind: "fixedRate" | "fixedDelay") =>
  mk({
    kh: kind === "fixedRate" ? "កម្មវិធីបង្កើត Fixed Rate Scheduler របស់ Spring" : "កម្មវិធីបង្កើត Fixed Delay Scheduler របស់ Spring",
    subj: [`a Spring @Scheduled(${kind}) task`, `កិច្ចការ Spring @Scheduled(${kind})`],
    lim: JAVA_LIM,
    opts: [
      J.pkg,
      J.cls,
      J.method,
      J.interval,
      J.initial,
      bo(
        "seconds",
        false,
        "Write the interval in seconds with timeUnit (Spring 5.3.10+) instead of milliseconds.",
        "សរសេរចន្លោះជាវិនាទីជាមួយ timeUnit (Spring 5.3.10+) ជំនួសមីលីវិនាទី។",
      ),
      J.property,
    ],
    s: [{ intervalMs: 10000 }, { intervalMs: 90000, initialDelayMs: 15000, seconds: true, className: "Poller", methodName: "poll" }],
    rel: [
      "spring-boot-scheduled-task-generator",
      kind === "fixedRate" ? "spring-fixed-delay-scheduler-generator" : "spring-fixed-rate-scheduler-generator",
      "spring-taskscheduler-configuration-generator",
    ],
    refs: JREFS_SPRING,
    run: (o) => {
      const pkg = javaPackage(o);
      const cls = javaId(o, "className", "Poller");
      const m = javaId(o, "methodName", "run");
      const ms = o.int("intervalMs", 60000, 1, 31_536_000_000);
      const init = o.int("initialDelayMs", 0, 0, 31_536_000_000);
      const sec = o.bool("seconds", false);
      if (sec && (ms % 1000 !== 0 || init % 1000 !== 0)) fail("bBadNumber", { name: "intervalMs" });
      const unit = sec ? ", timeUnit = TimeUnit.SECONDS" : "";
      const v = (n: number) => (sec ? n / 1000 : n);
      const ann = o.bool("property", false)
        ? `@Scheduled(${kind}String = "\${app.job.${kind}:${v(ms)}}"${init ? `, initialDelayString = "\${app.job.initialDelay:${v(init)}}"` : ""}${unit})`
        : `@Scheduled(${kind} = ${v(ms)}${init ? `, initialDelay = ${v(init)}` : ""}${unit})`;
      const text =
        kind === "fixedRate"
          ? "fixedRate starts a run every interval measured from the START of the previous run. A run longer than the interval makes the next one start late (single thread) or overlap (several threads)."
          : "fixedDelay waits the interval after the previous run FINISHED, so runs never overlap.";
      return out(
        `${pkgLine(pkg)}${sec ? "import java.util.concurrent.TimeUnit;\n" : ""}import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ${cls} {
    // ${text}
    ${ann}
    public void ${m}() {
        // TODO: the work of the job
    }
}
`,
        `${cls}.java`,
      );
    },
  });

const cronSched = mk({
  kh: "កម្មវិធីបង្កើត Cron Scheduler របស់ Spring",
  subj: [
    "a Spring @Scheduled(cron) task with the six-field Spring cron and a time zone",
    "កិច្ចការ Spring @Scheduled(cron) ដែលមាន cron Spring 6 វាល និងល្វែងម៉ោង",
  ],
  lim: JAVA_LIM,
  opts: [
    J.pkg,
    J.cls,
    J.method,
    tx(
      "schedule",
      "0 30 2 * * MON-FRI",
      'Spring cron: second minute hour day-of-month month day-of-week. A Unix 5-field cron is converted. "-" disables the task.',
      'cron របស់ Spring៖ វិនាទី នាទី ម៉ោង ថ្ងៃនៃខែ ខែ ថ្ងៃក្នុងសប្តាហ៍។ cron Unix 5 វាល ត្រូវបានបម្លែង។ "-" បិទកិច្ចការ។',
    ),
    J.zone,
    J.property,
  ],
  s: [{}, { schedule: "15 4 * * 1-5", zone: "Asia/Phnom_Penh", property: true, className: "ReportTask" }],
  rel: ["spring-scheduled-annotation-generator", "spring-boot-scheduled-task-generator", "quartz-crontrigger-generator"],
  refs: JREFS_SPRING,
  run: (o) => {
    const pkg = javaPackage(o);
    const cls = javaId(o, "className", "ReportTask");
    const m = javaId(o, "methodName", "run");
    const r = springSched(o, "cron");
    return out(
      `${pkgLine(pkg)}${comments(r.notes)}import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ${cls} {
    // Spring cron: when both day-of-month and day-of-week are restricted BOTH must match (unlike Vixie cron, which uses OR).
    // Daylight saving: a time in the spring-forward gap is skipped for that day by CronExpression; verify with a test around the change.
    ${r.ann}
    public void ${m}() {
        // TODO: the work of the job
    }
}
`,
      `${cls}.java`,
    );
  },
});

const taskScheduler = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ TaskScheduler របស់ Spring",
  subj: [
    "a Spring configuration with a ThreadPoolTaskScheduler bean for @Scheduled",
    "ការកំណត់ Spring ដែលមាន bean ThreadPoolTaskScheduler សម្រាប់ @Scheduled",
  ],
  lim: JAVA_LIM,
  opts: [
    J.pkg,
    nu("poolSize", 4, 1, 256, "Number of scheduler threads.", "ចំនួន thread របស់ scheduler។"),
    tx("prefix", "sched-", "Thread name prefix.", "បុព្វបទឈ្មោះ thread។"),
    bo("waitForTasks", true, "Wait for running tasks on shutdown.", "រង់ចាំកិច្ចការដែលកំពុងរត់ពេលបិទ។"),
    nu("awaitSeconds", 30, 0, 3600, "Seconds to wait on shutdown.", "ចំនួនវិនាទីដែលរង់ចាំពេលបិទ។"),
    bo("removeOnCancel", true, "Remove cancelled tasks from the queue.", "លុបកិច្ចការដែលបានលុបចោលពីជួរ។"),
  ],
  s: [{}, { poolSize: 10, prefix: "jobs-", waitForTasks: false, awaitSeconds: 0 }],
  rel: [
    "spring-scheduling-thread-pool-generator",
    "spring-boot-scheduled-task-generator",
    "spring-distributed-scheduler-configuration-generator",
  ],
  refs: JREFS_SPRING,
  run: (o) => {
    const pkg = javaPackage(o);
    const prefix = line(o, "prefix", "sched-");
    if (!/^[A-Za-z0-9_.-]{0,40}$/.test(prefix)) fail("bBadName", { name: "prefix" });
    return out(
      `${pkgLine(pkg)}import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@Configuration
@EnableScheduling
public class SchedulerConfig {
    private static final Logger log = LoggerFactory.getLogger(SchedulerConfig.class);

    @Bean
    public ThreadPoolTaskScheduler taskScheduler() {
        ThreadPoolTaskScheduler s = new ThreadPoolTaskScheduler();
        s.setPoolSize(${o.int("poolSize", 4, 1, 256)});
        s.setThreadNamePrefix(${jstr(prefix)});
        s.setWaitForTasksToCompleteOnShutdown(${o.bool("waitForTasks", true)});
        s.setAwaitTerminationSeconds(${o.int("awaitSeconds", 30, 0, 3600)});
        s.setRemoveOnCancelPolicy(${o.bool("removeOnCancel", true)});
        s.setErrorHandler(t -> log.error("Scheduled task failed", t));
        return s;
    }
}
// Spring Boot picks a bean of type TaskScheduler for @Scheduled tasks. With this bean present the spring.task.scheduling.* properties do not apply to it.
`,
      "SchedulerConfig.java",
    );
  },
});

const threadPool = mk({
  kh: "កម្មវិធីបង្កើត Thread Pool សម្រាប់ Spring Scheduling",
  subj: [
    "spring.task.scheduling.* properties for the scheduler thread pool",
    "ទ្រព្យ spring.task.scheduling.* សម្រាប់ thread pool របស់ scheduler",
  ],
  lim: JAVA_LIM,
  opts: [
    nu("poolSize", 4, 1, 256, "Scheduler threads (default is 1).", "ចំនួន thread របស់ scheduler (លំនាំដើម 1)។"),
    tx("prefix", "scheduling-", "Thread name prefix.", "បុព្វបទឈ្មោះ thread។"),
    bo("shutdownWait", true, "Wait for tasks on shutdown.", "រង់ចាំកិច្ចការពេលបិទ។"),
    tx("awaitPeriod", "30s", "Await termination period (a duration such as 30s).", "រយៈពេលរង់ចាំការបញ្ចប់ (រយៈពេលដូចជា 30s)។"),
    se("format", ["properties", "yaml"], "properties", "File format.", "ទម្រង់ឯកសារ។"),
    bo("virtual", false, "Show the virtual threads option (Spring Boot 3.2+).", "បង្ហាញជម្រើស virtual threads (Spring Boot 3.2+)។"),
  ],
  s: [{}, { poolSize: 8, format: "yaml", awaitPeriod: "1m", virtual: true }],
  rel: [
    "spring-taskscheduler-configuration-generator",
    "spring-boot-scheduled-task-generator",
    "spring-distributed-scheduler-configuration-generator",
  ],
  refs: JREFS_SPRING,
  run: (o) => {
    const n = o.int("poolSize", 4, 1, 256);
    const pre = line(o, "prefix", "scheduling-");
    const ap = line(o, "awaitPeriod", "30s");
    if (!/^[A-Za-z0-9_.-]{0,40}$/.test(pre) || !/^\d{1,6}(ms|s|m|h)$/.test(ap)) fail("bBadName", { name: "prefix" });
    const w = o.bool("shutdownWait", true);
    const v = o.bool("virtual", false);
    const yaml = o.choice("format", ["properties", "yaml"], "properties") === "yaml";
    const text = yaml
      ? `spring:\n  task:\n    scheduling:\n      pool:\n        size: ${n}\n      thread-name-prefix: ${JSON.stringify(pre)}\n      shutdown:\n        await-termination: ${w}\n        await-termination-period: ${ap}\n${v ? "  threads:\n    virtual:\n      enabled: true\n" : ""}`
      : `spring.task.scheduling.pool.size=${n}\nspring.task.scheduling.thread-name-prefix=${pre}\nspring.task.scheduling.shutdown.await-termination=${w}\nspring.task.scheduling.shutdown.await-termination-period=${ap}\n${v ? "spring.threads.virtual.enabled=true\n" : ""}`;
    return out(
      `${text}${v ? "# With virtual threads Spring Boot uses a SimpleAsyncTaskScheduler and pool.size is ignored.\n" : ""}`.replace(
        /^# /gm,
        yaml ? "# " : "# ",
      ),
      yaml ? "application.yml" : "application.properties",
    );
  },
});

const distributed = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ Scheduler ចែកចាយរបស់ Spring",
  subj: [
    "a strategy and configuration so a Spring scheduled task runs once across many instances",
    "យុទ្ធសាស្ត្រ និងការកំណត់ដើម្បីឲ្យកិច្ចការ Spring តាមកាលវិភាគរត់តែមួយដងលើ instance ច្រើន",
  ],
  lim: lim4(
    "A scheduled task runs on EVERY instance of an application unless you add a lock, a clustered scheduler or an external trigger. The generated snippets are starting points.",
  ),
  opts: [
    se(
      "strategy",
      ["shedlock", "quartz-cluster", "kubernetes-cronjob"],
      "shedlock",
      "ShedLock (database lock), Quartz cluster (JDBC) or a Kubernetes CronJob that calls the app.",
      "ShedLock (សោមូលដ្ឋានទិន្នន័យ) Quartz cluster (JDBC) ឬ Kubernetes CronJob ដែលហៅកម្មវិធី។",
    ),
  ],
  s: [{}, { strategy: "quartz-cluster" }],
  rel: ["spring-shedlock-configuration-generator", "quartz-cluster-configuration-generator", "kubernetes-cronjob-yaml-generator"],
  refs: ["spring-scheduling", "quartz-crontrigger", "k8s-cronjob"],
  run: (o) => {
    const s = o.choice("strategy", ["shedlock", "quartz-cluster", "kubernetes-cronjob"], "shedlock");
    const m: Record<string, string> = {
      shedlock: `# ShedLock: every instance wakes up, the first to get the database lock runs the task.\n# + simple, works with @Scheduled   - needs clocks in sync (NTP) and lockAtMostFor longer than the task\n# See the ShedLock Configuration Generator for the code and the lock table.\n`,
      "quartz-cluster": `# Quartz cluster: instances share a JDBC job store and Quartz decides which instance fires a trigger.\n# + persistent jobs, misfire handling, failover   - more moving parts, needs the Quartz tables and NTP\n# See the Quartz Cluster Configuration Generator.\n`,
      "kubernetes-cronjob": `# Kubernetes CronJob: the cluster starts ONE Pod per run (for example curl to an internal endpoint or a CLI entrypoint of the app).\n# + exactly the scheduling semantics of Kubernetes (concurrencyPolicy)   - the app must expose the job as an endpoint or command\n# Remove @Scheduled from the app and use the Kubernetes CronJob YAML Generator.\n`,
    };
    return out(
      `${m[s]}# Whatever you choose: make the job idempotent. A lock does not protect against a run that is retried after a crash.\n`,
      "distributed-scheduler.txt",
    );
  },
});
function lim4(extra: string): import("../core/b-kit").Pair {
  return [`${JAVA_LIM[0]} ${extra}`, `${JAVA_LIM[1]} ${extra}`];
}

const shedlock = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ ShedLock របស់ Spring",
  subj: [
    "ShedLock dependencies, the lock table, the LockProvider bean and an annotated task",
    "ភាពអាស្រ័យ ShedLock តារាងសោ bean LockProvider និងកិច្ចការដែលមាន annotation",
  ],
  lim: lim4(
    "ShedLock needs synchronized clocks and a lockAtMostFor longer than the task but shorter than the schedule. It is not a transaction guarantee. The version number below may be outdated; check Maven Central.",
  ),
  opts: [
    J.pkg,
    tx("lockName", "nightlyJob", "Lock name (unique per task).", "ឈ្មោះសោ (មិនស្ទួនក្នុងកិច្ចការនីមួយៗ)។"),
    tx(
      "lockAtMostFor",
      "PT10M",
      "ISO-8601 duration the lock is kept at most (a crash safety net).",
      "រយៈពេល ISO-8601 ដែលសោត្រូវរក្សាអតិបរមា (សុវត្ថិភាពពេលគាំង)។",
    ),
    tx(
      "lockAtLeastFor",
      "PT30S",
      "ISO-8601 duration the lock is kept at least (stops fast tasks running twice on skewed clocks).",
      "រយៈពេល ISO-8601 ដែលសោត្រូវរក្សាយ៉ាងតិច។",
    ),
    tx("schedule", "0 0 2 * * *", "Spring cron of the task.", "cron របស់ Spring នៃកិច្ចការ។"),
    se("db", ["postgresql", "mysql", "generic"], "postgresql", "Database for the lock table DDL.", "មូលដ្ឋានទិន្នន័យសម្រាប់ DDL តារាងសោ។"),
  ],
  s: [{}, { lockName: "cleanup", lockAtMostFor: "PT1H", lockAtLeastFor: "PT5M", db: "mysql", schedule: "0 */15 * * * *" }],
  rel: ["spring-distributed-scheduler-configuration-generator", "spring-boot-scheduled-task-generator", "spring-cron-scheduler-generator"],
  refs: JREFS_SPRING,
  run: (o) => {
    const pkg = javaPackage(o);
    const name = line(o, "lockName", "nightlyJob");
    if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(name)) fail("bBadName", { name: "lockName" });
    const iso = (k: string, d: string) => {
      const v = line(o, k, d);
      if (!/^PT?(\d+D)?(T(\d+H)?(\d+M)?(\d+S)?)?$/.test(v) || v === "PT" || v === "P") fail("bBadName", { name: k });
      return v;
    };
    const most = iso("lockAtMostFor", "PT10M");
    const least = iso("lockAtLeastFor", "PT30S");
    const sc = schedule(o, "schedule", "0 0 2 * * *", "spring");
    const db = o.choice("db", ["postgresql", "mysql", "generic"], "postgresql");
    const ddl =
      db === "postgresql"
        ? `CREATE TABLE shedlock(name VARCHAR(64) NOT NULL, lock_until TIMESTAMP NOT NULL, locked_at TIMESTAMP NOT NULL, locked_by VARCHAR(255) NOT NULL, PRIMARY KEY (name));`
        : db === "mysql"
          ? `CREATE TABLE shedlock(name VARCHAR(64) NOT NULL, lock_until TIMESTAMP(3) NOT NULL, locked_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), locked_by VARCHAR(255) NOT NULL, PRIMARY KEY (name));`
          : `CREATE TABLE shedlock(name VARCHAR(64) NOT NULL, lock_until TIMESTAMP NOT NULL, locked_at TIMESTAMP NOT NULL, locked_by VARCHAR(255) NOT NULL, PRIMARY KEY (name));`;
    return out(
      `// pom.xml (check the current version on Maven Central)
// <dependency><groupId>net.javacrumbs.shedlock</groupId><artifactId>shedlock-spring</artifactId><version>5.16.0</version></dependency>
// <dependency><groupId>net.javacrumbs.shedlock</groupId><artifactId>shedlock-provider-jdbc-template</artifactId><version>5.16.0</version></dependency>

-- lock table
${ddl}

${pkgLine(pkg)}${comments(sc.notes)}import javax.sql.DataSource;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.provider.jdbctemplate.JdbcTemplateLockProvider;
import net.javacrumbs.shedlock.spring.annotation.EnableSchedulerLock;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Configuration
@EnableScheduling
@EnableSchedulerLock(defaultLockAtMostFor = ${jstr(most)})
class ShedLockConfig {
    @Bean
    LockProvider lockProvider(DataSource dataSource) {
        // usingDbTime() makes the database clock the reference and avoids clock skew between instances.
        return new JdbcTemplateLockProvider(JdbcTemplateLockProvider.Configuration.builder()
            .withJdbcTemplate(new JdbcTemplate(dataSource))
            .usingDbTime()
            .build());
    }
}

@Component
class LockedTask {
    @Scheduled(cron = ${jstr(sc.expr)})
    @SchedulerLock(name = ${jstr(name)}, lockAtMostFor = ${jstr(most)}, lockAtLeastFor = ${jstr(least)})
    public void run() {
        // TODO: the work of the job; make it idempotent
    }
}
`,
      "shedlock.java",
    );
  },
});

// ------------------------------------------------------------------------------------------------- Quartz
const jobIdent = tx("jobName", "nightly-report", "Job name (Quartz identity).", "ឈ្មោះការងារ (អត្តសញ្ញាណ Quartz)។");
const group = tx("group", "DEFAULT", "Group name.", "ឈ្មោះក្រុម។");
const qName = (o: Opts, k: string, d: string): string => {
  const v = line(o, k, d);
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(v)) fail("bBadName", { name: k });
  return v;
};

const quartzJob = mk({
  kh: "កម្មវិធីបង្កើត Quartz Job",
  subj: ["a Quartz Job class and its JobDetail", "class Job របស់ Quartz និង JobDetail របស់វា"],
  lim: JAVA_LIM,
  opts: [
    J.pkg,
    J.cls,
    jobIdent,
    group,
    bo(
      "disallowConcurrent",
      true,
      "@DisallowConcurrentExecution: never run two instances of this JobDetail at once.",
      "@DisallowConcurrentExecution៖ មិនរត់ពីរ instance របស់ JobDetail នេះក្នុងពេលតែមួយ។",
    ),
    bo(
      "persistData",
      false,
      "@PersistJobDataAfterExecution: keep JobDataMap changes (needs a JDBC job store to survive restarts).",
      "@PersistJobDataAfterExecution៖ រក្សាការផ្លាស់ប្តូរ JobDataMap។",
    ),
    bo("durable", false, "storeDurably(): keep the job even when no trigger points at it.", "storeDurably()៖ រក្សាការងារទោះគ្មាន trigger។"),
  ],
  s: [{}, { className: "SyncJob", jobName: "sync", group: "ops", disallowConcurrent: false, persistData: true, durable: true }],
  rel: ["quartz-trigger-generator", "quartz-crontrigger-generator", "quartz-scheduler-configuration-generator"],
  refs: JREFS_QUARTZ,
  run: (o) => {
    const pkg = javaPackage(o);
    const cls = javaId(o, "className", "ReportJob");
    const n = qName(o, "jobName", "nightly-report");
    const g = qName(o, "group", "DEFAULT");
    return out(
      `${pkgLine(pkg)}import org.quartz.*;

${o.bool("disallowConcurrent", true) ? "@DisallowConcurrentExecution\n" : ""}${o.bool("persistData", false) ? "@PersistJobDataAfterExecution\n" : ""}public class ${cls} implements Job {
    @Override
    public void execute(JobExecutionContext context) throws JobExecutionException {
        try {
            JobDataMap data = context.getMergedJobDataMap();
            // TODO: the work of the job
        } catch (Exception e) {
            // refireImmediately=false: do not retry in a tight loop
            throw new JobExecutionException(e, false);
        }
    }

    public static JobDetail detail() {
        return JobBuilder.newJob(${cls}.class)
            .withIdentity(${jstr(n)}, ${jstr(g)})${o.bool("durable", false) ? "\n            .storeDurably()" : ""}
            .build();
    }
}
`,
      `${cls}.java`,
    );
  },
});

const triggerGen = mk({
  kh: "កម្មវិធីបង្កើត Quartz Trigger",
  subj: [
    "a Quartz Trigger of the type you choose (cron, simple, calendar interval, daily time interval)",
    "Trigger របស់ Quartz តាមប្រភេទដែលអ្នកជ្រើស (cron, simple, calendar interval, daily time interval)",
  ],
  lim: JAVA_LIM,
  opts: [
    jobIdent,
    group,
    se("type", ["cron", "simple", "calendarInterval", "dailyTimeInterval"], "cron", "Trigger type.", "ប្រភេទ trigger។"),
    tx(
      "schedule",
      "0 0 2 * * ?",
      "Quartz cron for type cron (a Unix 5-field cron is converted).",
      "cron របស់ Quartz សម្រាប់ type cron (cron Unix 5 វាល ត្រូវបានបម្លែង)។",
    ),
    nu("every", 5, 1, 100000, "Interval size for the other types.", "ទំហំចន្លោះសម្រាប់ប្រភេទផ្សេងទៀត។"),
    se("unit", ["SECOND", "MINUTE", "HOUR", "DAY", "WEEK", "MONTH"], "MINUTE", "Interval unit.", "ឯកតាចន្លោះ។"),
    J.zone,
  ],
  s: [{}, { type: "calendarInterval", every: 1, unit: "MONTH", zone: "Asia/Phnom_Penh" }],
  rel: ["quartz-crontrigger-generator", "quartz-simpletrigger-generator", "quartz-misfire-policy-generator"],
  refs: JREFS_QUARTZ,
  run: (o) => {
    const n = qName(o, "jobName", "nightly-report");
    const g = qName(o, "group", "DEFAULT");
    const type = o.choice("type", ["cron", "simple", "calendarInterval", "dailyTimeInterval"], "cron");
    const every = o.int("every", 5, 1, 100000);
    const unit = o.choice("unit", ["SECOND", "MINUTE", "HOUR", "DAY", "WEEK", "MONTH"], "MINUTE");
    const zone = zoneOf(o);
    const tz = `TimeZone.getTimeZone(${jstr(zone || "UTC")})`;
    let notes: string[] = [];
    let sched: string;
    if (type === "cron") {
      const s = schedule(o, "schedule", "0 0 2 * * ?", "quartz");
      notes = s.notes;
      sched = `CronScheduleBuilder.cronSchedule(${jstr(s.expr)}).inTimeZone(${tz})`;
    } else if (type === "simple") {
      const m = { SECOND: "Seconds", MINUTE: "Minutes", HOUR: "Hours", DAY: "Hours", WEEK: "Hours", MONTH: "Hours" }[unit];
      const mult = unit === "DAY" ? 24 : unit === "WEEK" ? 168 : unit === "MONTH" ? 720 : 1;
      sched = `SimpleScheduleBuilder.simpleSchedule().withIntervalIn${m}(${every * mult}).repeatForever()`;
      if (unit === "MONTH") notes.push("a simple trigger counts a fixed 720 hours; use calendarInterval for real months");
    } else if (type === "calendarInterval") {
      const m = { SECOND: "Seconds", MINUTE: "Minutes", HOUR: "Hours", DAY: "Days", WEEK: "Weeks", MONTH: "Months" }[unit];
      sched = `CalendarIntervalScheduleBuilder.calendarIntervalSchedule().withIntervalIn${m}(${every}).inTimeZone(${tz})`;
    } else {
      sched = `DailyTimeIntervalScheduleBuilder.dailyTimeIntervalSchedule().startingDailyAt(TimeOfDay.hourAndMinuteOfDay(8, 0)).endingDailyAt(TimeOfDay.hourAndMinuteOfDay(18, 0)).withInterval(${every}, DateBuilder.IntervalUnit.${unit === "SECOND" || unit === "MINUTE" || unit === "HOUR" ? unit : "MINUTE"}).inTimeZone(${tz})`;
    }
    return out(
      `${comments(notes)}import org.quartz.*;
import java.util.TimeZone;

Trigger trigger = TriggerBuilder.newTrigger()
    .withIdentity(${jstr(`${n}-trigger`)}, ${jstr(g)})
    .forJob(${jstr(n)}, ${jstr(g)})
    .startNow()
    .withSchedule(${sched})
    .build();
`,
      "trigger.java",
    );
  },
});

const MISFIRE_CRON: Record<string, string> = {
  smart: "",
  fireOnceNow: ".withMisfireHandlingInstructionFireAndProceed()",
  doNothing: ".withMisfireHandlingInstructionDoNothing()",
  ignore: ".withMisfireHandlingInstructionIgnoreMisfires()",
};
const cronTrigger = mk({
  kh: "កម្មវិធីបង្កើត Quartz CronTrigger",
  subj: ["a Quartz CronTrigger with time zone and misfire instruction", "CronTrigger របស់ Quartz ដែលមានល្វែងម៉ោង និងការណែនាំ misfire"],
  lim: JAVA_LIM,
  opts: [
    jobIdent,
    group,
    tx(
      "schedule",
      "0 15 10 ? * MON-FRI",
      "Quartz cron (six or seven fields, ? in one day field). A Unix 5-field cron is converted.",
      "cron របស់ Quartz (6 ឬ 7 វាល ? ក្នុងវាលថ្ងៃមួយ)។ cron Unix 5 វាល ត្រូវបានបម្លែង។",
    ),
    J.zone,
    se(
      "misfire",
      Object.keys(MISFIRE_CRON),
      "smart",
      "Misfire instruction: smart (default), fireOnceNow, doNothing or ignore.",
      "ការណែនាំ misfire៖ smart (លំនាំដើម) fireOnceNow doNothing ឬ ignore។",
    ),
  ],
  s: [{}, { schedule: "30 4 * * 1-5", zone: "Europe/London", misfire: "doNothing" }],
  rel: ["quartz-trigger-generator", "quartz-misfire-policy-generator", "spring-cron-scheduler-generator"],
  refs: JREFS_QUARTZ,
  run: (o) => {
    const n = qName(o, "jobName", "nightly-report");
    const g = qName(o, "group", "DEFAULT");
    const s = schedule(o, "schedule", "0 15 10 ? * MON-FRI", "quartz");
    const zone = zoneOf(o);
    const mf = MISFIRE_CRON[o.choice("misfire", Object.keys(MISFIRE_CRON), "smart")];
    return out(
      `${comments(s.notes)}import org.quartz.*;
import java.util.TimeZone;

// Quartz: when day-of-month and day-of-week are both restricted one of them must be ?; the second field is seconds.
CronTrigger trigger = TriggerBuilder.newTrigger()
    .withIdentity(${jstr(`${n}-cron`)}, ${jstr(g)})
    .forJob(${jstr(n)}, ${jstr(g)})
    .withSchedule(CronScheduleBuilder.cronSchedule(${jstr(s.expr)})
        .inTimeZone(TimeZone.getTimeZone(${jstr(zone || "UTC")}))${mf ? `\n        ${mf}` : ""})
    .build();
`,
      "cron-trigger.java",
    );
  },
});

const MISFIRE_SIMPLE: Record<string, string> = {
  smart: "",
  fireNow: ".withMisfireHandlingInstructionFireNow()",
  nextWithExistingCount: ".withMisfireHandlingInstructionNextWithExistingCount()",
  nextWithRemainingCount: ".withMisfireHandlingInstructionNextWithRemainingCount()",
  nowWithExistingCount: ".withMisfireHandlingInstructionNowWithExistingCount()",
  nowWithRemainingCount: ".withMisfireHandlingInstructionNowWithRemainingCount()",
  ignore: ".withMisfireHandlingInstructionIgnoreMisfires()",
};
const simpleTrigger = mk({
  kh: "កម្មវិធីបង្កើត Quartz SimpleTrigger",
  subj: [
    "a Quartz SimpleTrigger with interval, repeat count and misfire instruction",
    "SimpleTrigger របស់ Quartz ដែលមានចន្លោះ ចំនួនធ្វើម្តងទៀត និងការណែនាំ misfire",
  ],
  lim: JAVA_LIM,
  opts: [
    jobIdent,
    group,
    J.interval,
    nu(
      "repeatCount",
      -1,
      -1,
      1_000_000,
      "Extra repeats after the first run (-1 = forever, 0 = once).",
      "ចំនួនធ្វើម្តងទៀតបន្ថែមបន្ទាប់ពីការរត់ដំបូង (-1 = ជារៀងរហូត 0 = មួយដង)។",
    ),
    se("misfire", Object.keys(MISFIRE_SIMPLE), "smart", "Misfire instruction.", "ការណែនាំ misfire។"),
  ],
  s: [{}, { intervalMs: 30000, repeatCount: 9, misfire: "nextWithRemainingCount" }],
  rel: ["quartz-trigger-generator", "quartz-misfire-policy-generator", "java-scheduledexecutorservice-generator"],
  refs: JREFS_QUARTZ,
  run: (o) => {
    const n = qName(o, "jobName", "poller");
    const g = qName(o, "group", "DEFAULT");
    const rc = o.int("repeatCount", -1, -1, 1_000_000);
    const mf = MISFIRE_SIMPLE[o.choice("misfire", Object.keys(MISFIRE_SIMPLE), "smart")];
    return out(
      `import org.quartz.*;

SimpleTrigger trigger = TriggerBuilder.newTrigger()
    .withIdentity(${jstr(`${n}-simple`)}, ${jstr(g)})
    .forJob(${jstr(n)}, ${jstr(g)})
    .startNow()
    .withSchedule(SimpleScheduleBuilder.simpleSchedule()
        .withIntervalInMilliseconds(${o.int("intervalMs", 60000, 1, 31_536_000_000)}L)
        ${rc < 0 ? ".repeatForever()" : `.withRepeatCount(${rc})`}${mf ? `\n        ${mf}` : ""})
    .build();
// repeatCount ${rc}: the trigger fires ${rc < 0 ? "forever" : `${rc + 1} time(s) in total`}.
`,
      "simple-trigger.java",
    );
  },
});

const schedulerCfg = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ Quartz Scheduler",
  subj: [
    "quartz.properties for an in-memory scheduler and the Spring Boot equivalent",
    "quartz.properties សម្រាប់ scheduler ក្នុងអង្គចងចាំ និងសមមូលរបស់ Spring Boot",
  ],
  lim: JAVA_LIM,
  opts: [
    tx("instanceName", "AppScheduler", "org.quartz.scheduler.instanceName.", "org.quartz.scheduler.instanceName។"),
    nu("threads", 10, 1, 200, "Worker threads of the thread pool.", "ចំនួន thread របស់ thread pool។"),
    nu("misfireMs", 60000, 1000, 86_400_000, "misfireThreshold in milliseconds.", "misfireThreshold ជាមីលីវិនាទី។"),
  ],
  s: [{}, { instanceName: "BatchScheduler", threads: 25, misfireMs: 120000 }],
  rel: ["quartz-jdbc-job-store-configuration-generator", "quartz-cluster-configuration-generator", "quartz-misfire-policy-generator"],
  refs: JREFS_QUARTZ,
  run: (o) => {
    const inst = qName(o, "instanceName", "AppScheduler");
    return out(
      `# quartz.properties (RAMJobStore: jobs live in memory and are lost on restart)
org.quartz.scheduler.instanceName = ${inst}
org.quartz.scheduler.skipUpdateCheck = true
org.quartz.threadPool.class = org.quartz.simpl.SimpleThreadPool
org.quartz.threadPool.threadCount = ${o.int("threads", 10, 1, 200)}
org.quartz.jobStore.misfireThreshold = ${o.int("misfireMs", 60000, 1000, 86_400_000)}
org.quartz.jobStore.class = org.quartz.simpl.RAMJobStore

# Spring Boot (application.properties) with spring-boot-starter-quartz
spring.quartz.job-store-type=memory
spring.quartz.scheduler-name=${inst}
spring.quartz.properties.org.quartz.threadPool.threadCount=${o.int("threads", 10, 1, 200)}
spring.quartz.properties.org.quartz.jobStore.misfireThreshold=${o.int("misfireMs", 60000, 1000, 86_400_000)}
`,
      "quartz.properties",
    );
  },
});

const misfire = mk({
  kh: "កម្មវិធីបង្កើតគោលការណ៍ Misfire របស់ Quartz",
  subj: [
    "the Quartz misfire instructions for cron and simple triggers with what each does",
    "ការណែនាំ misfire របស់ Quartz សម្រាប់ trigger cron និង simple ជាមួយអ្វីដែលនីមួយៗធ្វើ",
  ],
  lim: JAVA_LIM,
  opts: [
    se("trigger", ["cron", "simple"], "cron", "Trigger type.", "ប្រភេទ trigger។"),
    se(
      "policy",
      ["smart", "fireOnceNow", "doNothing", "ignore"],
      "doNothing",
      "Policy for cron: smart, fireOnceNow, doNothing or ignore. For simple use the Simple Trigger tool for the full list.",
      "គោលការណ៍សម្រាប់ cron។",
    ),
  ],
  s: [{}, { trigger: "simple", policy: "smart" }],
  rel: ["quartz-crontrigger-generator", "quartz-simpletrigger-generator", "quartz-scheduler-configuration-generator"],
  refs: JREFS_QUARTZ,
  run: (o) => {
    const simple = o.choice("trigger", ["cron", "simple"], "cron") === "simple";
    const p = o.choice("policy", ["smart", "fireOnceNow", "doNothing", "ignore"], "doNothing");
    const cron = `// CronTrigger: ${p}\n${MISFIRE_CRON[p] ? `CronScheduleBuilder.cronSchedule("0 0 2 * * ?")${MISFIRE_CRON[p]}` : "// smart policy: no call, Quartz picks MISFIRE_INSTRUCTION_SMART_POLICY (= FireOnceNow for cron triggers)"}`;
    const doc = `// A misfire is a trigger that could not fire on time (all threads busy, scheduler down) by more than org.quartz.jobStore.misfireThreshold (default 60000 ms).
// CronTrigger: FireAndProceed (fire once now, then follow the schedule) | DoNothing (wait for the next scheduled time) | IgnoreMisfires (fire every missed run now).
// SimpleTrigger: FireNow | NowWithExistingCount | NowWithRemainingCount | NextWithExistingCount | NextWithRemainingCount | IgnoreMisfires.`;
    return out(
      `${doc}\n\n${simple ? "// SimpleTrigger\nSimpleScheduleBuilder.simpleSchedule().withIntervalInMinutes(5).repeatForever().withMisfireHandlingInstructionNextWithRemainingCount()" : cron}\n`,
      "misfire.java",
    );
  },
});

const jdbc = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ Quartz JDBC Job Store",
  subj: [
    "quartz.properties and Spring Boot settings for a JDBC job store (credentials read from the environment)",
    "quartz.properties និងការកំណត់ Spring Boot សម្រាប់ JDBC job store (ព័ត៌មានសម្ងាត់អានពីបរិស្ថាន)",
  ],
  sensitive: true,
  lim: lim4(
    "Credentials are never written into the output: it uses environment placeholders. Create the Quartz tables with the script for your database from the Quartz distribution (tables_*.sql) or Spring Boot's schema initialization.",
  ),
  opts: [
    se(
      "db",
      ["postgresql", "mysql", "oracle", "sqlserver"],
      "postgresql",
      "Database (selects the driver delegate).",
      "មូលដ្ឋានទិន្នន័យ (ជ្រើស driver delegate)។",
    ),
    tx("url", "jdbc:postgresql://db:5432/app", "JDBC URL (no password inside it).", "JDBC URL (គ្មានពាក្យសម្ងាត់ក្នុងវា)។"),
    tx("user", "quartz", "Database user.", "អ្នកប្រើមូលដ្ឋានទិន្នន័យ។"),
    pw(
      "password",
      "Not used. The output reads the password from the QUARTZ_DB_PASSWORD environment variable; anything typed here is ignored and never shown.",
      "មិនប្រើ។ លទ្ធផលអានពាក្យសម្ងាត់ពីអថេរ QUARTZ_DB_PASSWORD អ្វីដែលវាយនៅទីនេះត្រូវបានមិនអើពើ និងមិនបង្ហាញ។",
    ),
    tx("prefix", "QRTZ_", "Table prefix.", "បុព្វបទតារាង។"),
    nu("pool", 10, 1, 200, "Connection pool size.", "ទំហំ connection pool។"),
  ],
  s: [{}, { db: "mysql", url: "jdbc:mysql://db:3306/jobs", user: "svc_quartz", prefix: "QZ_", pool: 20 }],
  rel: [
    "quartz-cluster-configuration-generator",
    "quartz-scheduler-configuration-generator",
    "spring-distributed-scheduler-configuration-generator",
  ],
  refs: JREFS_QUARTZ,
  run: (o) => {
    const db = o.choice("db", ["postgresql", "mysql", "oracle", "sqlserver"], "postgresql");
    const dlg = {
      postgresql: "org.quartz.impl.jdbcjobstore.PostgreSQLDelegate",
      mysql: "org.quartz.impl.jdbcjobstore.StdJDBCDelegate",
      oracle: "org.quartz.impl.jdbcjobstore.oracle.OracleDelegate",
      sqlserver: "org.quartz.impl.jdbcjobstore.MSSQLDelegate",
    }[db];
    const drv = {
      postgresql: "org.postgresql.Driver",
      mysql: "com.mysql.cj.jdbc.Driver",
      oracle: "oracle.jdbc.OracleDriver",
      sqlserver: "com.microsoft.sqlserver.jdbc.SQLServerDriver",
    }[db];
    const url = line(o, "url", "jdbc:postgresql://db:5432/app");
    if (!/^jdbc:[a-z0-9]+:[^\s'"`$\\]+$/i.test(url) || /\/\/[^/]*:[^/]*@/.test(url) || /[?&;](password|pwd)=/i.test(url))
      fail("bBadUrl", { value: "JDBC URL (remove the password)" });
    const user = line(o, "user", "quartz");
    if (!/^[A-Za-z0-9_.@-]{1,64}$/.test(user)) fail("bBadName", { name: "user" });
    const prefix = line(o, "prefix", "QRTZ_");
    if (!/^[A-Za-z0-9_]{1,20}$/.test(prefix)) fail("bBadName", { name: "prefix" });
    return out(
      `# quartz.properties (JobStoreTX)
org.quartz.jobStore.class = org.quartz.impl.jdbcjobstore.JobStoreTX
org.quartz.jobStore.driverDelegateClass = ${dlg}
org.quartz.jobStore.tablePrefix = ${prefix}
org.quartz.jobStore.useProperties = true
org.quartz.jobStore.dataSource = quartzDS
org.quartz.dataSource.quartzDS.driver = ${drv}
org.quartz.dataSource.quartzDS.URL = ${url}
org.quartz.dataSource.quartzDS.user = ${user}
# The password comes from the environment: Quartz does not expand \${...}, so set it in code:
#   props.setProperty("org.quartz.dataSource.quartzDS.password", System.getenv("QUARTZ_DB_PASSWORD"));
org.quartz.dataSource.quartzDS.maxConnections = ${o.int("pool", 10, 1, 200)}

# Spring Boot alternative (application.properties)
spring.quartz.job-store-type=jdbc
spring.quartz.jdbc.initialize-schema=never
spring.quartz.properties.org.quartz.jobStore.driverDelegateClass=${dlg}
spring.quartz.properties.org.quartz.jobStore.tablePrefix=${prefix}
spring.quartz.properties.org.quartz.jobStore.useProperties=true
# datasource: spring.datasource.url=${url}  spring.datasource.username=${user}  spring.datasource.password=\${QUARTZ_DB_PASSWORD}
`,
      "quartz-jdbc.properties",
    );
  },
});

const cluster = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ Quartz Cluster",
  subj: ["quartz.properties for a clustered JDBC job store", "quartz.properties សម្រាប់ JDBC job store ជាចង្កោម"],
  lim: lim4(
    "A Quartz cluster only coordinates through the database: all nodes need synchronized clocks (NTP), the same quartz.properties and no RAMJobStore. Cluster failover detects a dead node after about clusterCheckinInterval.",
  ),
  opts: [
    tx("instanceName", "AppScheduler", "Scheduler name, the same on every node.", "ឈ្មោះ scheduler ដូចគ្នានៅគ្រប់ node។"),
    nu("checkin", 20000, 1000, 600000, "clusterCheckinInterval in ms.", "clusterCheckinInterval ជា ms។"),
    nu("threads", 10, 1, 200, "Worker threads per node.", "ចំនួន thread ក្នុងមួយ node។"),
    bo(
      "acquireTriggersWithinLock",
      true,
      "Recommended for batch acquisition with clustering (acquireTriggersWithinLock).",
      "ណែនាំសម្រាប់ការទទួល trigger ជាបាច់ជាមួយចង្កោម។",
    ),
  ],
  s: [{}, { instanceName: "OrdersScheduler", checkin: 10000, threads: 20 }],
  rel: [
    "quartz-jdbc-job-store-configuration-generator",
    "spring-distributed-scheduler-configuration-generator",
    "quartz-misfire-policy-generator",
  ],
  refs: JREFS_QUARTZ,
  run: (o) => {
    const inst = qName(o, "instanceName", "AppScheduler");
    return out(
      `org.quartz.scheduler.instanceName = ${inst}
org.quartz.scheduler.instanceId = AUTO
org.quartz.jobStore.class = org.quartz.impl.jdbcjobstore.JobStoreTX
org.quartz.jobStore.isClustered = true
org.quartz.jobStore.clusterCheckinInterval = ${o.int("checkin", 20000, 1000, 600000)}
org.quartz.jobStore.acquireTriggersWithinLock = ${o.bool("acquireTriggersWithinLock", true)}
org.quartz.threadPool.threadCount = ${o.int("threads", 10, 1, 200)}
# Data source and delegate: see the Quartz JDBC Job Store Configuration Generator (same on every node).
# All nodes: NTP running, same Quartz version, same job classes on the classpath.
`,
      "quartz-cluster.properties",
    );
  },
});

// ------------------------------------------------------------------------------------------------- plain Java
const executor = mk({
  kh: "កម្មវិធីបង្កើត Java ScheduledExecutorService",
  subj: [
    "a Java ScheduledExecutorService task (fixed rate, fixed delay or daily at a time)",
    "កិច្ចការ Java ScheduledExecutorService (អត្រាថេរ ការពន្យារថេរ ឬរាល់ថ្ងៃតាមម៉ោង)",
  ],
  lim: lim4(
    "ScheduledExecutorService has no cron support: a daily time is computed with java.time and ScheduledExecutorService re-arms itself each run so that DST changes are followed. A task that throws stops being rescheduled, so the code catches Throwable.",
  ),
  opts: [
    J.pkg,
    J.cls,
    se(
      "mode",
      ["fixedRate", "fixedDelay", "daily"],
      "fixedRate",
      "fixedRate, fixedDelay or daily at a local time.",
      "fixedRate, fixedDelay ឬរាល់ថ្ងៃតាមម៉ោងមូលដ្ឋាន។",
    ),
    nu("periodSeconds", 60, 1, 31_536_000, "Period in seconds (fixedRate, fixedDelay).", "ចន្លោះជាវិនាទី (fixedRate, fixedDelay)។"),
    tx("time", "02:30", "Local time HH:MM for daily.", "ម៉ោងមូលដ្ឋាន HH:MM សម្រាប់ daily។"),
    J.zone,
    nu("threads", 1, 1, 64, "Pool size.", "ទំហំ pool។"),
  ],
  s: [{}, { mode: "daily", time: "03:15", zone: "Asia/Phnom_Penh", className: "DailyJob" }],
  rel: ["java-timertask-generator", "spring-fixed-rate-scheduler-generator", "quartz-simpletrigger-generator"],
  refs: ["spring-scheduling"],
  run: (o) => {
    const pkg = javaPackage(o);
    const cls = javaId(o, "className", "ScheduledWork");
    const mode = o.choice("mode", ["fixedRate", "fixedDelay", "daily"], "fixedRate");
    const sec = o.int("periodSeconds", 60, 1, 31_536_000);
    const time = line(o, "time", "02:30");
    const tm = /^(\d{1,2}):(\d{2})$/.exec(time);
    if (mode === "daily" && (!tm || Number(tm[1]) > 23 || Number(tm[2]) > 59)) fail("bBadNumber", { name: "time" });
    const zone = zoneOf(o);
    const thr = o.int("threads", 1, 1, 64);
    const body =
      mode === "daily"
        ? `    private static final ZoneId ZONE = ZoneId.of(${jstr(zone || "UTC")});
    private static final LocalTime AT = LocalTime.of(${Number(tm?.[1] ?? 2)}, ${Number(tm?.[2] ?? 30)});
    private final ScheduledExecutorService pool = Executors.newScheduledThreadPool(${thr});

    public void start() {
        scheduleNext();
    }

    private void scheduleNext() {
        ZonedDateTime now = ZonedDateTime.now(ZONE);
        ZonedDateTime next = now.with(AT);
        if (!next.isAfter(now)) next = now.plusDays(1).with(AT);
        long delayMs = Duration.between(now, next).toMillis();
        pool.schedule(() -> {
            try {
                work();
            } catch (Throwable t) {
                t.printStackTrace();
            } finally {
                scheduleNext(); // recomputed from the wall clock, so DST changes are followed
            }
        }, delayMs, TimeUnit.MILLISECONDS);
    }`
        : `    private final ScheduledExecutorService pool = Executors.newScheduledThreadPool(${thr});

    public void start() {
        pool.${mode === "fixedRate" ? "scheduleAtFixedRate" : "scheduleWithFixedDelay"}(() -> {
            try {
                work();
            } catch (Throwable t) { // an uncaught exception would cancel all future runs
                t.printStackTrace();
            }
        }, 0, ${sec}, TimeUnit.SECONDS);
    }`;
    return out(
      `${pkgLine(pkg)}import java.time.*;
import java.util.concurrent.*;

public class ${cls} {
${body}

    private void work() {
        // TODO: the work of the job
    }

    public void stop() throws InterruptedException {
        pool.shutdown();
        pool.awaitTermination(30, TimeUnit.SECONDS);
    }
}
`,
      `${cls}.java`,
    );
  },
});

const timerTask = mk({
  kh: "កម្មវិធីបង្កើត Java TimerTask",
  subj: ["a java.util.Timer / TimerTask example", "ឧទាហរណ៍ java.util.Timer / TimerTask"],
  lim: lim4(
    "java.util.Timer uses ONE thread and an uncaught exception ends the timer for good; the generated code catches exceptions. Prefer ScheduledExecutorService for new code.",
  ),
  opts: [
    J.pkg,
    J.cls,
    se(
      "mode",
      ["fixedRate", "fixedDelay"],
      "fixedRate",
      "scheduleAtFixedRate or schedule (fixed delay).",
      "scheduleAtFixedRate ឬ schedule (ការពន្យារថេរ)។",
    ),
    J.interval,
    J.initial,
  ],
  s: [{}, { mode: "fixedDelay", intervalMs: 5000, initialDelayMs: 1000, className: "Heartbeat" }],
  rel: ["java-scheduledexecutorservice-generator", "spring-fixed-delay-scheduler-generator", "quartz-simpletrigger-generator"],
  refs: ["spring-scheduling"],
  run: (o) => {
    const pkg = javaPackage(o);
    const cls = javaId(o, "className", "Heartbeat");
    const fixedRate = o.choice("mode", ["fixedRate", "fixedDelay"], "fixedRate") === "fixedRate";
    return out(
      `${pkgLine(pkg)}import java.util.Timer;
import java.util.TimerTask;

public class ${cls} {
    public static void main(String[] args) {
        Timer timer = new Timer("${cls}", false);
        timer.${fixedRate ? "scheduleAtFixedRate" : "schedule"}(new TimerTask() {
            @Override
            public void run() {
                try {
                    // TODO: the work of the job
                } catch (Throwable t) {
                    t.printStackTrace(); // never let it escape: an exception cancels the Timer
                }
            }
        }, ${o.int("initialDelayMs", 0, 0, 31_536_000_000)}L, ${o.int("intervalMs", 60000, 1, 31_536_000_000)}L);
        Runtime.getRuntime().addShutdownHook(new Thread(timer::cancel));
    }
}
`,
      `${cls}.java`,
    );
  },
});

void int;
void ta;

export const appTools: Record<string, CronTool> = {
  "spring-boot-scheduled-task-generator": bootTask,
  "spring-scheduled-annotation-generator": annotation,
  "spring-fixed-rate-scheduler-generator": fixed("fixedRate"),
  "spring-fixed-delay-scheduler-generator": fixed("fixedDelay"),
  "spring-cron-scheduler-generator": cronSched,
  "spring-taskscheduler-configuration-generator": taskScheduler,
  "spring-scheduling-thread-pool-generator": threadPool,
  "spring-distributed-scheduler-configuration-generator": distributed,
  "spring-shedlock-configuration-generator": shedlock,
  "quartz-job-generator": quartzJob,
  "quartz-trigger-generator": triggerGen,
  "quartz-crontrigger-generator": cronTrigger,
  "quartz-simpletrigger-generator": simpleTrigger,
  "quartz-scheduler-configuration-generator": schedulerCfg,
  "quartz-misfire-policy-generator": misfire,
  "quartz-jdbc-job-store-configuration-generator": jdbc,
  "quartz-cluster-configuration-generator": cluster,
  "java-scheduledexecutorservice-generator": executor,
  "java-timertask-generator": timerTask,
  ...appMore,
};
void SREL;
