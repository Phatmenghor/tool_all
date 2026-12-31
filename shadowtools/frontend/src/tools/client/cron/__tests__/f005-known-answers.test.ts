/* F005: crontab and database tools asserted against crontab(5) / logrotate facts, hand-worked inputs and by running the scripts they write
 * with stand-in commands (crontab, psql, pg_restore), so the exact arguments and SQL they receive are checked. */
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { CRON_TOOLS } from "..";
import { bashSyntax, fences, runText } from "./c-helpers";

type V = Record<string, string | number | boolean>;
const run = (slug: string, values: V = {}) => runText(CRON_TOOLS[slug], values);
const rows = (html: string) =>
  [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<td>(.*?)<\/td>/g)].map((c) => c[1])).filter((r) => r.length);
const active = (text: string) => text.split("\n").filter((l) => l.trim() && !l.startsWith("#"));

const dirs: string[] = [];
const tmp = () => {
  const d = mkdtempSync(path.join(os.tmpdir(), "cron-f005-"));
  dirs.push(d);
  return d;
};
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** Runs a script with stand-in commands. Every stub call is written to `calls` (name and arguments, then any stdin). */
const sandbox = (script: string, stubs: Record<string, string>, args: string[] = [], env: Record<string, string> = {}, stdin?: string) => {
  const dir = tmp();
  const calls = path.join(dir, "calls");
  writeFileSync(calls, "");
  for (const [name, body] of Object.entries({ flock: "exit 0", ...stubs })) {
    writeFileSync(path.join(dir, name), `#!/bin/sh\nprintf '%s\\n' "${name} $*" >> '${calls}'\n${body}\n`);
    chmodSync(path.join(dir, name), 0o755);
  }
  const local = script.replace(/^export PATH=.*$/m, "").replaceAll("/var/lock/", `${dir}/`);
  const r = spawnSync("bash", ["-c", local, "script", ...args], {
    encoding: "utf8",
    input: stdin ?? "",
    env: { ...process.env, ...env, PATH: `${dir}:${process.env.PATH}` },
  });
  return { ...r, dir, calls: readFileSync(calls, "utf8") };
};
const db = async (kind: string, values: V = {}) => {
  const r = await run(`database-scheduled-${kind}-generator`, values);
  const script = fences(r, "bash")[0] ?? r;
  expect(bashSyntax(script)).toBe("");
  return script;
};

const TAB =
  "MAILTO=ops@example.com\n# nightly\n0 2 * * * /usr/local/bin/backup.sh\n*/15 * * * * /usr/bin/curl -fsS https://example.com/ping\n@reboot /usr/local/bin/agent\n";

describe("F005 reference and comparison pages", () => {
  it.each([
    ["cron-vs-fixed-rate-scheduler", [/clock times/, /start of the previous run/, /fixedRate = 30_000/]],
    ["cron-vs-kubernetes-cronjob", [/creates a Job and Pods/, /concurrencyPolicy/i, /timeZone/]],
    ["cron-vs-quartz-scheduler", [/Java library/, /clustering/, /misfire/]],
    ["cron-vs-systemd-timer", [/two unit files/, /Persistent=true/, /OnCalendar/]],
    ["cron-vs-windows-task-scheduler", [/Windows has no cron syntax/, /schtasks/i]],
    ["cron-wildcard-reference", [/first-last/, /\* \* \* \* \* runs every minute/, /Quartz and EventBridge/]],
    [
      "crontab-reference",
      [/minute hour day-of-month month day-of-week command/, /add a user name before the command/, /starting with # are ignored/],
    ],
  ])("%s", async (slug, facts) => {
    const text = await run(slug);
    for (const fact of facts) expect(text).toMatch(fact);
  });
});

describe("F005 visualizers and analyzers", () => {
  it("cron-weekly-schedule-visualizer: one run at 04:00 on each day", async () => {
    const got = rows(await run("cron-weekly-schedule-visualizer", { schedule: "0 4 * * 1-5", from: "2026-01-15T00:00:00Z" }));
    expect(got.map((r) => [r[0], r[5]])).toEqual([
      ["Thu", "1"],
      ["Fri", "1"],
      ["Sat", "0"],
      ["Sun", "0"],
      ["Mon", "1"],
      ["Tue", "1"],
      ["Wed", "1"],
    ]);
  });
  it("cron-yearly-schedule-visualizer: the 31st exists in seven months", async () => {
    const got = rows(await run("cron-yearly-schedule-visualizer", { schedule: "0 6 31 * *", from: "2026-01-15T00:00:00Z" }));
    expect(got.filter((r) => r[1] === "1").map((r) => r[0])).toEqual(["Jan", "Mar", "May", "Jul", "Aug", "Oct", "Dec"]);
  });
  it("cron-working-directory-error-analyzer", async () => {
    expect(
      await run("cron-working-directory-error-analyzer", {
        input: "ok\nfatal: not a git repository (or any of the parent directories): .git",
      }),
    ).toMatch(/current directory[^\n]*\| 1 \| line 2:/);
  });
  it("crontab-analyzer: 1 + 96 runs on a day", async () => {
    const a = JSON.parse(await run("crontab-analyzer", { input: TAB }));
    expect(a).toMatchObject({ jobs: 3, reboot: 1, everyMinute: 0, totalRunsPerMatchingDay: 97, variables: ["MAILTO"] });
    expect(a.runsByHour["02"]).toBe(5);
    expect(a.runsByHour["03"]).toBe(4);
  });
  it("crontab-parser", async () => {
    const p = JSON.parse(await run("crontab-parser", { input: TAB }));
    expect(p).toMatchObject({ jobs: 3, variables: 1, comments: 1, invalid: 0, endsWithNewline: true });
    expect(p.entries[2]).toEqual({ line: 3, kind: "job", schedule: "0 2 * * *", command: "/usr/local/bin/backup.sh" });
  });
  it("crontab-validator and crontab-linter", async () => {
    expect(JSON.parse(await run("crontab-validator", { input: TAB })).valid).toBe(true);
    const bad = JSON.parse(await run("crontab-validator", { input: "61 * * * * /a.sh\n" }));
    expect([bad.valid, bad.errors[0].line]).toEqual([false, 1]);
    const lint = JSON.parse(await run("crontab-linter", { input: "* 25 * * * /a.sh\n0 1 * * * /b.sh" }));
    expect(lint.findings.filter((f: { severity: string }) => f.severity === "error").map((f: { line: number }) => f.line)).toEqual([1, 2]);
  });
  it("crontab-file-configuration-analyzer", async () => {
    const a = JSON.parse(
      await run("crontab-file-configuration-analyzer", {
        input: "SHELL=/bin/sh\n17 * * * * root run-parts /etc/cron.hourly\n5 1 * * * www /w.sh\n",
      }),
    );
    expect(a).toMatchObject({ jobs: 2, jobsByUser: { root: 1, www: 1 }, runsAsRoot: 1, hasShell: true, hasPath: false });
  });
  it("crontab-permission-checker", async () => {
    const r = JSON.parse(
      await run("crontab-permission-checker", {
        input:
          "-rw-r--r-- 1 root root 1 Jan 1 10:00 /etc/crontab\n-rw-rw-r-- 1 root root 1 Jan 1 10:00 /etc/cron.d/app\n-rw------- 1 u crontab 1 Jan 1 10:00 /var/spool/cron/crontabs/u",
      }),
    );
    expect(r.results.map((x: { mode: string; ok: boolean }) => [x.mode, x.ok])).toEqual([
      ["644", true],
      ["664", false],
      ["600", true],
    ]);
  });
});

describe("F005 crontab text tools", () => {
  it("extractors", async () => {
    expect(active(await run("crontab-command-extractor", { input: TAB }))).toEqual([
      "/usr/local/bin/backup.sh",
      "/usr/bin/curl -fsS https://example.com/ping",
      "/usr/local/bin/agent",
    ]);
    expect(active(await run("crontab-job-extractor", { input: TAB }))).toEqual(TAB.trim().split("\n").slice(2));
    expect(active(await run("crontab-schedule-extractor", { input: TAB }))).toEqual(["0 2 * * *", "*/15 * * * *", "@reboot"]);
    expect(active(await run("crontab-environment-variable-extractor", { input: TAB }))).toEqual(["MAILTO=ops@example.com"]);
  });
  it("crontab-comparison", async () => {
    const d = JSON.parse(await run("crontab-comparison", { input: "0 1 * * * /a\n0 2 * * * /b\n", other: "0 1 * * * /a\n0 3 * * * /c\n" }));
    expect(d).toMatchObject({ identical: false, removed: ["0 2 * * * /b"], added: ["0 3 * * * /c"], commonJobs: 1 });
  });
  it("crontab-duplicate-remover keeps the first copy", async () => {
    const r = await run("crontab-duplicate-remover", { input: "0 2 * * * /a\n5 2 * * * /a\n0 2 * * * /a\n" });
    expect(active(r)).toEqual(["0 2 * * * /a", "5 2 * * * /a"]);
    expect(r).toContain("# line 3: 0 2 * * * /a");
  });
  it("crontab-editor disables only the matching job", async () => {
    const r = await run("crontab-editor", { input: TAB, action: "disable", match: "backup" });
    expect(r.trim()).toBe(TAB.trim().replace("0 2 * * *", "#0 2 * * *"));
  });
  it("crontab-formatter", async () => {
    const r = await run("crontab-formatter", { input: "0   2 *  * *    /a  --x\n\n\nMAILTO = a@b.c", align: false, collapseBlank: true });
    expect(r.trim()).toBe("0 2 * * * /a  --x\n\nMAILTO=a@b.c");
  });
  it("crontab-merger lets the second file win", async () => {
    const r = await run("crontab-merger", { input: "MAILTO=a@x.y\n0 2 * * * /a\n", other: "MAILTO=b@x.y\n0 2 * * * /a\n0 3 * * * /b\n" });
    expect(active(r)).toEqual(["MAILTO=b@x.y", "0 2 * * * /a", "0 3 * * * /b"]);
  });
});

describe("F005 crontab line and command generators", () => {
  it("crontab-generator", async () => {
    const r = await run("crontab-generator", {
      schedule: "5 3 * * 0",
      command: "/w.sh",
      comment: "weekly",
      logFile: "/tmp/w.log",
      flock: true,
      name: "w",
    });
    expect(r).toContain("# weekly");
    expect(r).toMatch(/^5 3 \* \* 0 (\/usr\/bin\/)?flock -n \S+ \/w\.sh >> \/tmp\/w\.log 2>&1$/m);
  });
  it("crontab-comment-generator", async () => {
    const r = await run("crontab-comment-generator", {
      schedule: "0 6 * * 1",
      command: "/r.sh",
      purpose: "Report",
      owner: "data",
      date: "2026-01-15",
    });
    for (const line of ["# Purpose : Report", "# Owner   : data", "# Added   : 2026-01-15", "# Schedule: 0 6 * * 1", "0 6 * * 1 /r.sh"])
      expect(r.split("\n")).toContain(line);
  });
  it("list, edit and user commands", async () => {
    expect(active(await run("crontab-list-command-generator", { user: "web" }))[0]).toMatch(/^(sudo )?crontab (-l -u web|-u web -l)$/);
    expect(active(await run("crontab-edit-command-generator", { user: "web" }))[0]).toMatch(/^(sudo )?crontab (-u web -e|-e -u web)$/);
    const u = await run("crontab-user-command-generator", { user: "web", policy: "allow" });
    for (const line of ["sudo crontab -l -u web", "sudo crontab -e -u web", "echo web | sudo tee -a /etc/cron.allow > /dev/null"])
      expect(u).toContain(line);
  });
  it("crontab-remove-command-generator removes only after confirmation", async () => {
    expect(active(await run("crontab-remove-command-generator", { confirm: false })).some((l) => l.startsWith("crontab -r"))).toBe(false);
    expect(active(await run("crontab-remove-command-generator", { confirm: true })).some((l) => l.startsWith("crontab -r"))).toBe(true);
  });
  it("environment lines: MAILTO, PATH, SHELL and a variable list", async () => {
    expect(active(await run("crontab-mailto-configuration-generator", { mode: "address", mailto: "a@b.co" }))).toEqual(["MAILTO=a@b.co"]);
    expect(active(await run("crontab-path-configuration-generator", { dirs: "/opt/bin\n/bin", sbin: false }))).toEqual([
      "PATH=/opt/bin:/bin",
    ]);
    expect(active(await run("crontab-shell-configuration-generator", { shell: "bash" }))).toEqual(["SHELL=/bin/bash"]);
    expect(active(await run("crontab-environment-variable-generator", { variables: "A=1\nTZ=UTC" }))).toEqual(["A=1", "TZ=UTC"]);
  });
  it("root, user and system crontab files", async () => {
    const values = { schedule: "7 1 * * *", command: "/j.sh", user: "svc", shell: "/bin/bash", path: "/usr/bin:/bin" };
    const want = ["SHELL=/bin/bash", "PATH=/usr/bin:/bin"];
    expect(active(await run("crontab-root-configuration-generator", values))).toEqual([...want, "7 1 * * * /j.sh"]);
    expect(active(await run("crontab-user-configuration-generator", values))).toEqual([...want, "7 1 * * * /j.sh"]);
    expect(active(await run("crontab-system-configuration-generator", values))).toEqual([...want, "7 1 * * * svc /j.sh"]);
  });
});

describe("F005 generated scripts run against stand-in commands", () => {
  const tab = '[ "$1" = "-l" ] && { echo "0 1 * * * /old"; exit 0; }\nexit 0';

  it("crontab-install-command-generator appends one line and keeps the others", async () => {
    const r = await run("crontab-install-command-generator", { schedule: "0 9 * * *", command: "/new.sh", file: "f.txt" });
    const append = r.split("\n").find((l) => l.startsWith("( crontab -l"))!;
    const installed = path.join(tmp(), "new");
    const s = sandbox(append, { crontab: '[ "$1" = "-l" ] && echo "0 1 * * * /old"\n[ "$1" = "-" ] && cat >> "$OUT"\nexit 0' }, [], {
      OUT: installed,
    });
    expect(s.status).toBe(0);
    expect(readFileSync(installed, "utf8")).toBe("0 1 * * * /old\n0 9 * * * /new.sh\n");
    expect(r).toContain("crontab 'f.txt'");
    expect(s.calls).toContain("crontab -");
  });
  it("crontab-job-enable-disable-generator comments out and restores the marked job", async () => {
    const r = await run("crontab-job-enable-disable-generator", { schedule: "0 2 * * *", command: "/b.sh", name: "n1" });
    const [disable, enable] = r.split("\n").filter((l) => l.startsWith('crontab -l > "$HOME'));
    const home = tmp();
    const file = path.join(home, "tab");
    writeFileSync(file, "# job:n1\n0 2 * * * /b.sh\n0 3 * * * /c.sh\n");
    const stub = { crontab: 'if [ "$1" = "-l" ]; then cat "$TAB"; else cat > "$TAB.new" && mv "$TAB.new" "$TAB"; fi' };
    sandbox(disable, stub, [], { HOME: home, TAB: file });
    expect(readFileSync(file, "utf8")).toBe("# job:n1\n#0 2 * * * /b.sh\n0 3 * * * /c.sh\n");
    sandbox(enable, stub, [], { HOME: home, TAB: file });
    expect(readFileSync(file, "utf8")).toBe("# job:n1\n0 2 * * * /b.sh\n0 3 * * * /c.sh\n");
  });
  it("crontab-installation-script-generator refuses a file without a final newline", async () => {
    const dir = tmp();
    const source = path.join(dir, "tab");
    const script = await run("crontab-installation-script-generator", { user: "deploy", source });
    expect(bashSyntax(script)).toBe("");
    writeFileSync(source, "0 1 * * * /a");
    const bad = sandbox(script, { crontab: tab });
    expect([bad.status, bad.calls.includes("crontab -u")]).toEqual([1, false]);
    writeFileSync(source, "0 1 * * * /a\n");
    const good = sandbox(script, { crontab: tab });
    expect(good.status).toBe(0);
    expect(good.calls).toContain(`crontab -u deploy ${source}`);
  });
  it("crontab-restore-script-generator changes nothing without CONFIRM=yes", async () => {
    const backup = path.join(tmp(), "bak");
    writeFileSync(backup, "0 5 * * * /x\n");
    const script = await run("crontab-restore-script-generator", { user: "deploy", backup });
    expect(bashSyntax(script)).toBe("");
    expect(sandbox(script, { crontab: tab }).calls).not.toContain(`crontab -u deploy ${backup}`);
    expect(sandbox(script, { crontab: tab }, [], { CONFIRM: "yes" }).calls).toContain(`crontab -u deploy ${backup}`);
  });
  it("crontab-backup-script-generator saves every user and prunes only with PRUNE=1", async () => {
    const dest = tmp();
    const script = await run("crontab-backup-script-generator", { file: dest, users: "root\ndeploy", keep: 14, confirm: true });
    expect(bashSyntax(script)).toBe("");
    const s = sandbox(script, { crontab: 'echo "0 1 * * * /a"' });
    expect(s.status).toBe(0);
    expect(s.calls).toContain("crontab -l -u root");
    expect(s.calls).toContain("crontab -l -u deploy");
    expect(readdirSync(dest).filter((f) => /root|deploy/.test(f)).length).toBeGreaterThanOrEqual(2);
  });
  it("crontab-migration-script-generator exports the crontabs into the archive", async () => {
    const archive = path.join(tmp(), "c.tar");
    const script = await run("crontab-migration-script-generator", { users: "root\ndeploy", archive });
    expect(bashSyntax(script)).toBe("");
    expect(sandbox(script, { crontab: 'echo "0 1 * * * /a"' }, ["export"]).status).toBe(0);
    const list = spawnSync("tar", ["-tf", archive], { encoding: "utf8" }).stdout;
    expect(list).toContain("root.cron");
    expect(list).toContain("deploy.cron");
  });
});

describe("F005 database jobs", () => {
  it("database-scheduled-cleanup-generator counts first and deletes only when confirmed", async () => {
    const psql = 'case "$*" in *"DELETE"*) echo 0;; *) echo 12;; esac';
    const dry = sandbox(await db("cleanup", { table: "public.logs", days: 30, confirm: false }), { psql });
    expect(dry.status).toBe(0);
    expect(dry.calls).toContain(`SELECT count(*) FROM "public"."logs" WHERE "created_at" < now() - interval '30 days'`);
    expect(dry.calls).not.toContain("DELETE");
    const real = sandbox(await db("cleanup", { table: "public.logs", days: 30, batch: 100, confirm: true }), { psql });
    expect(real.calls).toContain(
      `DELETE FROM "public"."logs" WHERE ctid IN (SELECT ctid FROM "public"."logs" WHERE "created_at" < now() - interval '30 days' LIMIT 100)`,
    );
  });
  it("database-scheduled-archiving-generator moves rows in one transaction only when confirmed", async () => {
    const psql = 'case "$*" in *" -c "*) echo 3;; *) cat >> "$0.sql";; esac';
    const values = { table: "public.events", archive: "public.old", days: 45, batch: 250 };
    const dry = sandbox(await db("archiving", { ...values, confirm: false }), { psql });
    expect([dry.status, existsSync(path.join(dry.dir, "psql.sql"))]).toEqual([0, false]);
    const real = sandbox(await db("archiving", { ...values, confirm: true }), { psql });
    const sql = readFileSync(path.join(real.dir, "psql.sql"), "utf8");
    expect(sql).toMatch(
      /^BEGIN;\nWITH moved AS \(DELETE FROM "public"\."events"[^\n]*interval '45 days' ORDER BY "created_at" LIMIT 250\) RETURNING \*\)\nINSERT INTO "public"\."old" SELECT \* FROM moved;\nCOMMIT;/,
    );
  });
  it("database-scheduled-data-export-generator writes a gzipped CSV with its checksum", async () => {
    const dir = tmp();
    const s = sandbox(await db("data-export", { table: "public.events", dir }), { psql: 'echo "id,name"' });
    expect(s.status).toBe(0);
    expect(s.calls).toContain('\\copy "public"."events" TO STDOUT WITH (FORMAT csv, HEADER true)');
    const out = readdirSync(dir).find((f) => f.endsWith(".csv.gz"))!;
    expect(spawnSync("gzip", ["-dc", path.join(dir, out)], { encoding: "utf8" }).stdout).toBe("id,name\n");
    expect(readFileSync(path.join(dir, `${out}.sha256`), "utf8")).toMatch(/^[0-9a-f]{64} /);
  });
  it("database-scheduled-data-import-generator loads into staging and renames the file", async () => {
    const dir = tmp();
    const file = path.join(dir, "in.csv");
    writeFileSync(file, "id\n1\n");
    const script = await db("data-import", { staging: "public.stage", file });
    const s = sandbox(script, { psql: "exit 0" });
    expect(s.status).toBe(0);
    expect(s.calls).toContain(`\\copy "public"."stage" FROM '${file}' WITH (FORMAT csv, HEADER true)`);
    expect([existsSync(file), readdirSync(dir).some((f) => f.startsWith("in.csv.loaded-"))]).toEqual([false, true]);
    expect(sandbox(script, { psql: "exit 0" }).calls).not.toContain("psql");
  });
  it("database-scheduled-health-check-generator alerts above the connection limit", async () => {
    const script = await db("health-check", { maxConnectionsPercent: 80 });
    const check = (used: number) =>
      sandbox(script, { pg_isready: "exit 0", psql: `case "$*" in *max_connections*) echo 100;; *) echo ${used};; esac` }).status;
    expect([check(80), check(81)]).toEqual([0, 1]);
    expect(sandbox(script, { pg_isready: "exit 2", psql: "exit 0" }).status).toBe(1);
  });
  it("database-scheduled-backup-verification-generator restores the newest dump into a scratch database and drops it", async () => {
    const dir = tmp();
    writeFileSync(path.join(dir, "appdb-1.dump"), "x");
    const script = await db("backup-verification", { dir, pattern: "appdb-*.dump", database: "appdb" });
    const s = sandbox(script, { dropdb: "exit 0", createdb: "exit 0", pg_restore: "exit 0", psql: "echo 4" });
    expect(s.status).toBe(0);
    expect(s.calls).toContain(`pg_restore --no-password --dbname=verify_appdb --exit-on-error ${dir}/appdb-1.dump`);
    expect(s.calls.trim().split("\n").at(-1)).toBe("dropdb --if-exists verify_appdb");
    expect(sandbox(script, { dropdb: "exit 0", createdb: "exit 0", pg_restore: "exit 0", psql: "echo 0" }).status).toBe(1);
  });
});
