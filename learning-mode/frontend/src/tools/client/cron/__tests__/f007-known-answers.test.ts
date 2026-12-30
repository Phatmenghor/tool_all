/* F007: Kubernetes, database, library and scripting generators. YAML is parsed, scripts are run against stand-in commands,
 * and Python / Node / Ruby code is executed with stand-in libraries that record the schedule they were given. */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import ts from "typescript";
import { afterAll, describe, expect, it } from "vitest";
import { parseAllDocuments } from "yaml";
import { CRON_TOOLS } from "..";
import { bashSyntax, fences, python3Available, runText } from "./c-helpers";

type V = Record<string, string | number | boolean>;
/** The form sends every declared default, so do the same. */
const run = (slug: string, values: V = {}) => {
  const tool = CRON_TOOLS[slug] as unknown as { options?: { name: string; def?: string | number | boolean }[] };
  const defaults = Object.fromEntries((tool.options ?? []).filter((o) => o.def !== undefined).map((o) => [o.name, o.def!]));
  return runText(CRON_TOOLS[slug], { ...defaults, ...values });
};
const dirs: string[] = [];
const tmp = () => {
  const d = mkdtempSync(path.join(os.tmpdir(), "cron-f007-"));
  dirs.push(d);
  return d;
};
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const sandbox = (script: string, stubs: Record<string, string> = {}, env: Record<string, string> = {}) => {
  const dir = tmp();
  const calls = path.join(dir, "calls");
  writeFileSync(calls, "");
  for (const [name, body] of Object.entries({ flock: "exit 0", sleep: "exit 0", ...stubs })) {
    writeFileSync(path.join(dir, name), `#!/bin/sh\nprintf '%s\\n' "${name} $*" >> '${calls}'\n${body}\n`);
    chmodSync(path.join(dir, name), 0o755);
  }
  const local = script.replace(/^export PATH=.*$/m, "").replaceAll("/var/lock/", `${dir}/`);
  const r = spawnSync("bash", ["-c", local], {
    encoding: "utf8",
    env: { ...process.env, ...env, PATH: `${dir}:${process.env.PATH}`, LOCK_FILE: `${dir}/lock` },
  });
  return { ...r, calls: readFileSync(calls, "utf8") };
};
const bashOf = async (slug: string, values: V = {}) => {
  const r = await run(slug, values);
  const script = fences(r, "bash")[0] ?? r;
  expect(bashSyntax(script)).toBe("");
  return script;
};

describe("F007 reference pages", () => {
  it.each([
    ["kubernetes-cronjob-reference", [/creates a Job/, /Forbid/, /startingDeadlineSeconds/, /timeZone/]],
    ["linux-cron-command-reference", [/crontab -l/, /crontab -e/, /crontab -r/, /\/etc\/cron\.hourly, daily/]],
    ["linux-crond-service-reference", [/cron or crond/, /systemctl/, /service crond/]],
    ["mysql-event-scheduler-reference", [/CREATE EVENT/, /event_scheduler/, /does not use cron syntax/]],
    ["oracle-dbms-scheduler-reference", [/FREQ=/, /BYHOUR/, /calendar syntax, not cron/]],
    ["postgresql-pg-cron-reference", [/shared_preload_libraries/, /cron\.schedule/, /cron\.job_run_details/]],
    ["quartz-cron-reference", [/6 or 7 field/, /seconds/, /1-7|SUN-SAT/]],
  ])("%s", async (slug, facts) => {
    const text = await run(slug);
    for (const fact of facts) expect(text).toMatch(fact);
  });
});

describe("F007 Kubernetes", () => {
  const job = async (slug: string, values: V) => {
    const docs = parseAllDocuments(await run(slug, { name: "j1", namespace: "ops", schedule: "5 1 * * *", image: "app:2", ...values })).map(
      (d) => d.toJS(),
    );
    const cron = docs.find((d) => d.kind === "CronJob");
    expect(cron).toMatchObject({ apiVersion: "batch/v1", metadata: { name: "j1", namespace: "ops" }, spec: { schedule: "5 1 * * *" } });
    return { docs, spec: cron.spec, jobSpec: cron.spec.jobTemplate.spec, pod: cron.spec.jobTemplate.spec.template.spec };
  };
  it("yaml generator", async () => {
    const r = await job("kubernetes-cronjob-yaml-generator", { timeZone: "Asia/Phnom_Penh", concurrencyPolicy: "Replace", suspend: true });
    expect(r.spec).toMatchObject({ timeZone: "Asia/Phnom_Penh", concurrencyPolicy: "Replace", suspend: true });
    expect(r.pod.containers[0].image).toBe("app:2");
  });
  it("resource limits", async () => {
    const r = await job("kubernetes-cronjob-resource-limit-generator", {
      requestsCpu: "150m",
      requestsMemory: "64Mi",
      limitsCpu: "1",
      limitsMemory: "512Mi",
    });
    expect(r.pod.containers[0].resources).toEqual({ requests: { cpu: "150m", memory: "64Mi" }, limits: { cpu: "1", memory: "512Mi" } });
  });
  it("restart policy, retry, deadline and suspend", async () => {
    expect((await job("kubernetes-cronjob-restart-policy-generator", { restartPolicy: "Never", backoffLimit: 4 })).jobSpec).toMatchObject({
      backoffLimit: 4,
      template: { spec: { restartPolicy: "Never" } },
    });
    expect(
      (await job("kubernetes-cronjob-retry-configuration-generator", { backoffLimit: 5, activeDeadlineSeconds: 900 })).jobSpec,
    ).toMatchObject({ backoffLimit: 5, activeDeadlineSeconds: 900 });
    expect(
      (await job("kubernetes-cronjob-starting-deadline-generator", { startingDeadlineSeconds: 120 })).spec.startingDeadlineSeconds,
    ).toBe(120);
    expect((await job("kubernetes-cronjob-suspend-configuration-generator", { suspend: true })).spec.suspend).toBe(true);
  });
  it("secret configuration never carries a real value", async () => {
    const r = await job("kubernetes-cronjob-secret-configuration-generator", {
      secretName: "s1",
      keys: "DB_PASSWORD\nTOKEN",
      consume: "env",
    });
    expect(r.docs[0]).toMatchObject({
      kind: "Secret",
      metadata: { name: "s1", namespace: "ops" },
      stringData: { DB_PASSWORD: "REPLACE_ME", TOKEN: "REPLACE_ME" },
    });
    expect(r.pod.containers[0].envFrom).toEqual([{ secretRef: { name: "s1" } }]);
  });
  it("volume configuration", async () => {
    const r = await job("kubernetes-cronjob-volume-configuration-generator", {
      kind: "pvc",
      volumeName: "data",
      source: "claim1",
      mountPath: "/data",
      readOnly: true,
    });
    expect(r.pod.volumes).toEqual([{ name: "data", persistentVolumeClaim: { claimName: "claim1" } }]);
    expect(r.pod.containers[0].volumeMounts).toEqual([{ name: "data", mountPath: "/data", readOnly: true }]);
  });
  it("validator accepts a correct manifest and rejects a bad schedule and Always", async () => {
    const good = await run("kubernetes-cronjob-yaml-generator");
    expect(JSON.parse(await run("kubernetes-cronjob-validator", { input: good })).valid).toBe(true);
    const bad = JSON.parse(
      await run("kubernetes-cronjob-validator", {
        input: good.replace("schedule: 0 2 * * *", "schedule: 61 2 * * *").replace("restartPolicy: OnFailure", "restartPolicy: Always"),
      }),
    );
    expect(bad.valid).toBe(false);
    expect(JSON.stringify(bad)).toMatch(/schedule/i);
    expect(JSON.stringify(bad)).toMatch(/Always|restartPolicy/);
  });
  it("troubleshooting tool finds the image pull failure on its line", async () => {
    const r = await run("kubernetes-cronjob-troubleshooting-tool", { input: "NAME READY STATUS\nnightly-1 0/1 ImagePullBackOff" });
    expect(r).toMatch(/image/i);
    expect(r).toMatch(/line.{0,4}2|\| 2:|"line":\s*2/);
  });
});

describe("F007 database schedulers", () => {
  it.each(["mysql-event-scheduler-generator", "mariadb-event-scheduler-generator"])("%s: every day at 04:30", async (slug) => {
    const sql = await run(slug, { schedule: "30 4 * * *", eventName: "purge", command: "DELETE FROM t;" });
    expect(sql).toMatch(/CREATE EVENT IF NOT EXISTS `purge`\s+ON SCHEDULE EVERY 1 DAY\s+STARTS TIMESTAMP\(CURRENT_DATE, '04:30:00'\)/);
    expect(sql).toMatch(/BEGIN\s+DELETE FROM t;\s+END\$\$/);
  });
  it("oracle-dbms-scheduler-job-generator", async () => {
    const sql = await run("oracle-dbms-scheduler-job-generator", {
      schedule: "30 4 * * 1",
      jobName: "WEEKLY_X",
      plsql: "BEGIN p; END;",
      timezone: "Asia/Phnom_Penh",
    });
    expect(sql).toContain("DBMS_SCHEDULER.CREATE_JOB(");
    expect(sql).toMatch(/job_name\s+=> 'WEEKLY_X'/);
    expect(sql).toMatch(/repeat_interval => 'FREQ=DAILY;BYDAY=MON;BYHOUR=4;BYMINUTE=30'/);
    expect(sql).toContain("AT TIME ZONE 'Asia/Phnom_Penh'");
  });
  it("postgresql-pg-cron-job-generator and configuration", async () => {
    const job = await run("postgresql-pg-cron-job-generator", { schedule: "10 3 * * 0", jobName: "vac", command: "VACUUM" });
    expect(job).toContain("SELECT cron.schedule('vac', '10 3 * * 0', $job$VACUUM$job$);");
    const conf = await run("postgresql-pg-cron-configuration-generator", {
      database: "appdb",
      timezone: "Asia/Phnom_Penh",
      role: "runner",
      maxRunning: 3,
    });
    for (const line of [
      "shared_preload_libraries = 'pg_cron'",
      "cron.database_name = 'appdb'",
      "cron.timezone = 'Asia/Phnom_Penh'",
      "cron.max_running_jobs = 3",
      "CREATE EXTENSION IF NOT EXISTS pg_cron;",
      "GRANT USAGE ON SCHEMA cron TO runner;",
    ])
      expect(conf).toContain(line);
  });
  it("postgresql-pgagent-job-generator: boolean arrays for 04:30 on the 1st or on Mondays", async () => {
    const sql = await run("postgresql-pgagent-job-generator", { schedule: "30 4 1 * 1" });
    const arrays = [...sql.matchAll(/'\{([tf,]+)\}'/g)].map((m) => m[1].split(","));
    const on = (a: string[]) => a.flatMap((v, i) => (v === "t" ? [i] : []));
    expect(arrays.map((a) => a.length)).toEqual([60, 24, 7, 32, 12]);
    // weekdays: index 0 is Sunday; month days: index 0 is the 1st
    expect(arrays.map(on).slice(0, 4)).toEqual([[30], [4], [1], [0]]);
    expect(on(arrays[4])).toHaveLength(12);
  });
  const pg = (slug: string, values: V = {}) => bashOf(`postgresql-scheduled-${slug}-generator`, values);
  it("analyze, vacuum and maintenance send the expected SQL", async () => {
    const psql = 'case "$*" in *" -c "*) ;; *) cat >> "$SQL";; esac';
    expect(sandbox(await pg("analyze", { table: "public.t", verbose: true }), { psql }).calls).toContain(
      'psql --no-password -v ON_ERROR_STOP=1 -c ANALYZE VERBOSE "public"."t"',
    );
    expect(sandbox(await pg("vacuum", { table: "public.t", full: false }), { psql }).calls).toContain(
      '-c VACUUM (ANALYZE, VERBOSE) "public"."t"',
    );
    const sqlFile = path.join(tmp(), "sql");
    const r = sandbox(await pg("maintenance", { database: "appdb", reindex: true }), { psql }, { SQL: sqlFile });
    expect(r.status).toBe(0);
    expect(readFileSync(sqlFile, "utf8") + r.calls).toContain("REINDEX");
    expect(readFileSync(sqlFile, "utf8")).toContain("ANALYZE;");
  });
  it("the printed crontab lines log under /var/log", async () => {
    for (const slug of ["analyze", "vacuum", "maintenance", "replication-check", "backup"]) {
      const script = await pg(slug);
      expect(script).toMatch(/^# 0 2 \* \* \* \S+\.sh >> \/var\/log\/pg-[a-z-]+\.log 2>&1$/m);
      expect(script).not.toContain("# # ");
    }
  });
  it("replication check: exit 0 in time, 1 when late, 3 on a primary", async () => {
    const script = await pg("replication-check", { maxLagSeconds: 60 });
    const check = (lag: number, recovery: string) =>
      sandbox(script, { psql: `case "$*" in *pg_is_in_recovery\\(\\)*) echo ${recovery};; *) echo ${lag};; esac` }).status;
    expect([check(60, "t"), check(61, "t"), check(0, "f")]).toEqual([0, 1, 3]);
  });
  it("backup: writes the dump and its checksum, deletes old dumps only when confirmed", async () => {
    for (const confirm of [false, true]) {
      const dir = tmp();
      const old = path.join(dir, "appdb-old.dump");
      writeFileSync(old, "x");
      spawnSync("touch", ["-t", "202001010000", old]);
      const r = sandbox(await pg("backup", { dir, keepDays: 7, confirm }), {
        pg_dump: 'for a in "$@"; do case "$a" in --file=*) echo dump > "${a#--file=}";; esac; done',
      });
      expect(r.status).toBe(0);
      const files = readdirSync(dir);
      expect(files.filter((f) => /^appdb-\d{8}-\d{6}\.dump(\.sha256)?$/.test(f))).toHaveLength(2);
      expect(files.includes("appdb-old.dump")).toBe(!confirm);
    }
  });
});

describe("F007 library code runs with stand-in libraries", () => {
  const node = (code: string, stubs: string) => {
    const r = spawnSync(
      "node",
      ["-e", `const log=[];const process_on=process.on;${stubs}\n${code}\n;console.log(JSON.stringify(log));process.exit(0)`],
      { encoding: "utf8" },
    );
    expect(r.stderr).toBe("");
    return JSON.parse(r.stdout.trim().split("\n").at(-1)!);
  };
  it("nodejs-node-cron-generator", async () => {
    const code = await run("nodejs-node-cron-generator", { schedule: "7 6 * * 2", timezone: "Asia/Phnom_Penh", jobName: "report" });
    expect(node(code, "require=()=>({validate:()=>true,schedule:(e,f,o)=>{log.push([e,f.name,o]);return{stop(){}}}});")).toEqual([
      ["7 6 * * 2", "report", { timezone: "Asia/Phnom_Penh" }],
    ]);
  });
  it("nodejs-node-schedule-generator", async () => {
    const code = await run("nodejs-node-schedule-generator", { schedule: "7 6 * * 2", timezone: "Asia/Phnom_Penh", jobName: "report" });
    expect(node(code, "require=()=>({scheduleJob:(n,s)=>{log.push([n,s]);return{}}});")).toEqual([
      ["report", { rule: "7 6 * * 2", tz: "Asia/Phnom_Penh" }],
    ]);
  });
  it("nestjs-schedule-generator", async () => {
    const source = await run("nestjs-schedule-generator", { schedule: "7 6 * * 2", timezone: "Asia/Phnom_Penh", jobName: "report" });
    const out = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, experimentalDecorators: true, target: ts.ScriptTarget.ES2022 },
      reportDiagnostics: true,
    });
    expect(out.diagnostics).toEqual([]);
    const stubs = `const exports={};require=(n)=>n==="@nestjs/common"?{Injectable:()=>(c)=>c,Logger:class{}}:{SchedulerRegistry:class{},Cron:(e,o)=>(t,k,d)=>{log.push([e,k,o]);return d}};`;
    expect(node(out.outputText, stubs)).toEqual([["7 6 * * 2", "report", { name: "report", timeZone: "Asia/Phnom_Penh" }]]);
  });

  /** Runs Python source with fake modules that write every call to `log`, then prints the log. */
  const python = (code: string, modules: Record<string, string>) => {
    const dir = tmp();
    for (const [name, body] of Object.entries(modules)) {
      const file = path.join(dir, `${name.replaceAll(".", "/")}.py`);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, body);
    }
    writeFileSync(path.join(dir, "rec.py"), "log = []\n");
    const r = spawnSync(
      "python3",
      [
        "-I",
        "-c",
        "import sys,json\nsys.path.insert(0, sys.argv[1])\nimport rec\nexec(sys.stdin.read(), {'__name__': '__main__'})\nprint(json.dumps(rec.log))",
        dir,
      ],
      { input: code, encoding: "utf8" },
    );
    expect(r.stderr).toBe("");
    return JSON.parse(r.stdout.trim().split("\n").at(-1)!);
  };
  it.runIf(python3Available())("python-apscheduler-generator", async () => {
    const code = await run("python-apscheduler-generator", {
      schedule: "7 6 * * 2",
      timezone: "Asia/Phnom_Penh",
      jobName: "report",
      misfireGrace: 90,
    });
    const got = python(code, {
      "apscheduler.schedulers.blocking":
        "import rec\nclass BlockingScheduler:\n    def __init__(self, **k): pass\n    def add_job(self, f, trigger, **k): rec.log.append(['job', f.__name__, k['id'], k['misfire_grace_time']])\n    def start(self): pass\n",
      "apscheduler.triggers.cron": "import rec\ndef CronTrigger(**k): rec.log.append(['cron', k])\n",
    });
    expect(got).toEqual([
      ["cron", { minute: "7", hour: "6", day: "*", month: "*", day_of_week: "tue", timezone: "Asia/Phnom_Penh" }],
      ["job", "report", "report", 90],
    ]);
  });
  it.runIf(python3Available())("python-celery-beat-generator", async () => {
    const code = await run("python-celery-beat-generator", {
      schedule: "7 6 * * 2",
      timezone: "Asia/Phnom_Penh",
      task: "tasks.report",
      app: "shop",
    });
    const got = python(code, {
      "celery/__init__":
        "import rec\nclass Conf:\n    def __setattr__(s, k, v): rec.log.append([k, v])\nclass Celery:\n    def __init__(s, name): s.conf = Conf()\n",
      "celery/schedules": "def crontab(**k): return k\n",
    });
    expect(Object.fromEntries(got)).toMatchObject({
      timezone: "Asia/Phnom_Penh",
      beat_schedule: {
        "scheduled-task": {
          task: "tasks.report",
          schedule: { minute: "7", hour: "6", day_of_month: "*", month_of_year: "*", day_of_week: "tue" },
        },
      },
    });
  });
  it.runIf(python3Available())("python-schedule-library-generator", async () => {
    const code = (await run("python-schedule-library-generator", { schedule: "45 23 * * *", jobName: "report" })).replace(
      "while True:",
      "while False:",
    );
    const got = python(code, {
      schedule:
        "import rec\nclass E:\n    @property\n    def day(s): return s\n    def at(s, t): rec.log.append(['day', t]); return s\n    def do(s, f): rec.log.append(['do', f.__name__])\ndef every(*a): return E()\ndef run_pending(): pass\n",
    });
    expect(got).toEqual([
      ["day", "23:45"],
      ["do", "report"],
    ]);
  });
  it("ruby-whenever-scheduler-generator", async () => {
    const code = await run("ruby-whenever-scheduler-generator", {
      schedule: "7 6 * * 2",
      kind: "rake",
      task: "db:sweep",
      log: "log/c.log",
    });
    const stubs =
      'def set(k,v); puts "set #{k} #{v}"; end\ndef every(s); puts "every #{s}"; yield; end\ndef rake(t); puts "rake #{t}"; end\n';
    const r = spawnSync("ruby", ["-e", stubs + code], { encoding: "utf8" });
    expect(r.stderr).toBe("");
    expect(r.stdout).toContain("set output log/c.log");
    expect(r.stdout).toContain("every 7 6 * * 2\nrake db:sweep");
  });
});

describe("F007 Quartz and cron libraries", () => {
  it("cron expressions gain a seconds field and ? for the unused day field", async () => {
    expect(await run("quartz-crontrigger-generator", { schedule: "15 10 * * 1-5", jobName: "r", zone: "Asia/Phnom_Penh" })).toContain(
      'cronSchedule("0 15 10 ? * 2-6")',
    ); // Quartz counts 1 = Sunday;
    expect(await run("quartz-trigger-generator", { type: "cron", schedule: "0 2 1 * *", zone: "UTC" })).toContain(
      'cronSchedule("0 0 2 1 * ?")',
    );
    expect(await run("rust-cron-scheduler-generator", { schedule: "30 2 * * 1-5" })).toContain(
      'Schedule::from_str("0 30 2 * * MON-FRI *")',
    );
  });
  it("quartz-simpletrigger and misfire policy use the Quartz builder names", async () => {
    const simple = await run("quartz-simpletrigger-generator", { intervalMs: 5000, repeatCount: 3 });
    expect(simple).toContain(".withIntervalInMilliseconds(5000L)");
    expect(simple).toContain(".withRepeatCount(3)");
    expect(await run("quartz-misfire-policy-generator", { trigger: "cron", policy: "doNothing" })).toContain(
      "withMisfireHandlingInstructionDoNothing()",
    );
    expect(await run("quartz-misfire-policy-generator", { trigger: "cron", policy: "fireOnceNow" })).toContain(
      "withMisfireHandlingInstructionFireAndProceed()",
    );
  });
  const properties = (text: string) =>
    Object.fromEntries(text.split("\n").flatMap((l) => (/^[a-z][\w.]*\s*=/i.test(l) ? [l.split(/\s*=\s*/, 2)] : [])));
  it("quartz property files", async () => {
    expect(
      properties(await run("quartz-scheduler-configuration-generator", { instanceName: "S1", threads: 4, misfireMs: 30000 })),
    ).toMatchObject({
      "org.quartz.scheduler.instanceName": "S1",
      "org.quartz.threadPool.threadCount": "4",
      "org.quartz.jobStore.misfireThreshold": "30000",
      "org.quartz.jobStore.class": "org.quartz.simpl.RAMJobStore",
    });
    expect(
      properties(await run("quartz-cluster-configuration-generator", { instanceName: "C1", checkin: 15000, threads: 7 })),
    ).toMatchObject({
      "org.quartz.scheduler.instanceId": "AUTO",
      "org.quartz.jobStore.class": "org.quartz.impl.jdbcjobstore.JobStoreTX",
      "org.quartz.jobStore.isClustered": "true",
      "org.quartz.jobStore.clusterCheckinInterval": "15000",
      "org.quartz.threadPool.threadCount": "7",
    });
    expect(
      properties(await run("quartz-jdbc-job-store-configuration-generator", { db: "postgresql", prefix: "Q_", pool: 6 })),
    ).toMatchObject({
      "org.quartz.jobStore.driverDelegateClass": "org.quartz.impl.jdbcjobstore.PostgreSQLDelegate",
      "org.quartz.jobStore.tablePrefix": "Q_",
      "org.quartz.dataSource.quartzDS.driver": "org.postgresql.Driver",
      "org.quartz.dataSource.quartzDS.maxConnections": "6",
    });
  });
  it("rrule-to-cron-converter", async () => {
    expect((await run("rrule-to-cron-converter", { input: "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;BYHOUR=9;BYMINUTE=30" })).split("\n")[0]).toBe(
      "30 9 * * 1,3",
    );
    expect((await run("rrule-to-cron-converter", { input: "FREQ=MONTHLY;BYMONTHDAY=15;BYHOUR=0;BYMINUTE=5" })).split("\n")[0]).toBe(
      "5 0 15 * *",
    );
  });
});

describe("F007 shell script generators", () => {
  it("scheduled-api-request-generator sends the request and checks the status", async () => {
    const script = await bashOf("scheduled-api-request-generator", {
      platform: "bash",
      url: "https://api.example.com/x",
      method: "POST",
      body: '{"a":1}',
      tokenVar: "API_TOKEN",
      expectStatus: 201,
      retries: 2,
      timeoutSec: 7,
    });
    const ok = sandbox(script, { curl: "cat > /dev/null; printf 201" }, { API_TOKEN: "t0ken", ENV_FILE: "/nonexistent" });
    expect(ok.status).toBe(0);
    for (const part of ["--max-time 7", "--retry 2", "--request POST", '--data-binary {"a":1}', "https://api.example.com/x"])
      expect(ok.calls).toContain(part);
    expect(ok.calls).not.toContain("t0ken");
    expect(sandbox(script, { curl: "cat > /dev/null; printf 500" }, { API_TOKEN: "t", ENV_FILE: "/nonexistent" }).status).toBe(1);
  });
  it("scheduled-application-restart-generator restarts, then checks service and health", async () => {
    const script = await bashOf("scheduled-application-restart-generator", {
      kind: "systemd",
      target: "app.service",
      confirm: true,
      healthUrl: "http://localhost/h",
    });
    const r = sandbox(script, { systemctl: "exit 0", curl: "exit 0" });
    expect(r.status).toBe(0);
    expect(r.calls).toMatch(/systemctl restart app\.service\n(sleep [^\n]*\n)?systemctl is-active --quiet app\.service\ncurl /);
    expect(sandbox(script, { systemctl: "exit 0", curl: "exit 22" }).status).toBe(1);
    const dry = await bashOf("scheduled-application-restart-generator", { kind: "systemd", target: "app.service", confirm: false });
    expect(sandbox(dry, { systemctl: "exit 0", curl: "exit 0" }).calls).not.toContain("systemctl restart");
  });
  it.each([
    [false, ["one"], 1],
    [true, ["one", "three"], 1],
  ])("scheduled-bash-script-generator continueOnError=%s", async (continueOnError, ran, status) => {
    const script = await bashOf("scheduled-bash-script-generator", { commands: "echo one\nfalse\necho three", continueOnError });
    const r = sandbox(script, { timeout: 'shift; exec "$@"' });
    expect(r.status).toBe(status);
    expect(r.stdout.split("\n").filter((l) => l === "one" || l === "three")).toEqual(ran);
  });
});
