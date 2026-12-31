import { spawnSync } from "node:child_process";
import { expect } from "vitest";
import ts from "typescript";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { withFrozenNow } from "../core/clock";

const category = "cron-tools";
const test = (slug: string, oracle: string, check: () => Promise<void>) => kat(category, slug, oracle, check);
const tool = (slug: string, options: Record<string, unknown> = {}, input?: string) => run(category, slug, options, input);
const includes = (output: string, ...parts: string[]) => parts.forEach((part) => expect(output).toContain(part));
const timer =
  "[Timer]\nOnCalendar=daily\nOnBootSec=1min\nOnCalendar=\nOnCalendar=weekly\nPersistent=true\n[Install]\nWantedBy=timers.target\n";

test("systemd-oncalendar-expression-generator", "systemd.time weekly syntax", async () => {
  const result = await tool("systemd-oncalendar-expression-generator", { frequency: "weekly", weekday: "Tue", time: "07:15" });
  expect(result.split("\n")[0]).toBe("OnCalendar=Tue *-*-* 07:15:00");
});

test("systemd-oncalendar-expression-validator", "systemd.time weekly shortcut and hour bounds", async () => {
  const result = await tool("systemd-oncalendar-expression-validator", {}, "weekly\n*-*-* 24:00:00");
  expect(result.valid).toBe(1);
  expect(result.results[0]).toMatchObject({ valid: true, normalized: "Mon *-*-* 00:00:00" });
  expect(result.results[1].valid).toBe(false);
});

test("systemd-persistent-timer-generator", "systemd.timer calendar and persistent catch-up directives", async () => {
  includes(
    await tool("systemd-persistent-timer-generator", { onCalendar: "weekly" }),
    "[Timer]\nOnCalendar=weekly\nPersistent=true\n",
    "WantedBy=timers.target",
  );
});

test("systemd-randomized-delay-generator", "systemd.timer options and 120 + 5 seconds", async () => {
  includes(
    await tool("systemd-randomized-delay-generator", { randomizedDelay: "2min", accuracy: "5s", fixedRandom: true }),
    "RandomizedDelaySec=2min\n",
    "AccuracySec=5s\n",
    "FixedRandomDelay=true\n",
    "+125s",
  );
});

test("systemd-realtime-timer-generator", "systemd.timer wall clock without persistent catch-up", async () => {
  const result = await tool("systemd-realtime-timer-generator", { onCalendar: "monthly", persistent: false, randomizedDelay: "4s" });
  includes(result, "[Timer]\nOnCalendar=monthly\n", "RandomizedDelaySec=4s\n");
  expect(result).not.toContain("Persistent=true");
});

test("systemd-service-generator", "systemd.service and systemd.exec oneshot fields", async () => {
  const result = await tool("systemd-service-generator", {
    name: "report",
    command: "/usr/bin/true",
    user: "app",
    workdir: "/srv/app",
    timeout: "2min",
  });
  includes(
    result,
    "[Service]\nType=oneshot\nExecStart=/usr/bin/true\n",
    "User=app\n",
    "WorkingDirectory=/srv/app\n",
    "TimeoutStartSec=2min\n",
  );
  expect(result).not.toMatch(/^\[Install\]$/m);
});

test("systemd-timer-analyzer", "systemd.timer reset clears calendar and monotonic triggers; January 19 2026 is Monday", async () => {
  const result = await withFrozenNow(() => tool("systemd-timer-analyzer", { count: 1 }, timer));
  expect(result).toMatchObject({
    triggers: ["OnCalendar=weekly"],
    monotonic: [],
    realtime: ["Mon *-*-* 00:00:00"],
    persistent: true,
  });
  expect(result.nextRuns.map((x: string) => new Date(x).toISOString())).toEqual(["2026-01-19T00:00:00.000Z"]);
});

test("systemd-timer-dependency-generator", "systemd.unit dependencies belong to the service Unit section", async () => {
  const result = await tool("systemd-timer-dependency-generator", {
    name: "sync",
    command: "/usr/bin/true",
    onCalendar: "hourly",
    requiresMount: "/mnt/data",
    conditionPath: "/mnt/data/ready",
  });
  const [service, timerOutput] = result.split("# sync.timer\n");
  includes(
    service.split("[Service]")[0],
    "[Unit]",
    "After=network-online.target\n",
    "Wants=network-online.target\n",
    "RequiresMountsFor=/mnt/data\n",
    "ConditionPathExists=/mnt/data/ready\n",
  );
  includes(timerOutput, "[Timer]\nOnCalendar=hourly\n");
});

test("systemd-timer-editor", "change only repeated keys in Timer; an empty value resets triggers", async () => {
  const original = "[Unit]\nDescription=Daily\n[Timer]\nOnCalendar=daily\nOnCalendar=weekly\nPersistent=true\n";
  expect(await tool("systemd-timer-editor", { action: "set", value: "monthly" }, original)).toBe(
    "[Unit]\nDescription=Daily\n[Timer]\nOnCalendar=monthly\nPersistent=true\n",
  );
  expect(await tool("systemd-timer-editor", { action: "add", value: "" }, original)).toContain("\nOnCalendar=\n");
});

test("systemd-timer-enable-disable-generator", "systemctl disable --now disables and stops the named user timer", async () => {
  const result = await tool("systemd-timer-enable-disable-generator", { name: "report", action: "disable", userMode: true });
  expect(result.split("\n")[0]).toBe("systemctl --user disable --now report.timer");
});

test("systemd-timer-generator", "systemd.timer same-name service activation and install target", async () => {
  const result = await tool("systemd-timer-generator", { name: "report", command: "/usr/bin/true", onCalendar: "hourly" });
  includes(
    result,
    "# report.timer\n",
    "[Timer]\nOnCalendar=hourly\n",
    "WantedBy=timers.target\n",
    "# report.service\n",
    "ExecStart=/usr/bin/true\n",
  );
});

test("systemd-timer-installation-script-generator", "bash parser; verify before reload and activation", async () => {
  const result = await tool("systemd-timer-installation-script-generator", {
    name: "report",
    command: "/usr/bin/true",
    onCalendar: "hourly",
  });
  expect(spawnSync("bash", ["-n"], { input: result, encoding: "utf8" }).status).toBe(0);
  includes(result, "NAME='report'", "ExecStart=/usr/bin/true\n", "OnCalendar=hourly\n");
  expect(result.split("\n").filter((line: string) => line.startsWith("systemd"))).toEqual([
    'systemd-analyze verify "$DIR/$NAME.service" "$DIR/$NAME.timer"',
  ]);
  expect(result).toMatch(/systemd-analyze verify[^\n]+\nsystemctl daemon-reload\nsystemctl enable --now "\$NAME.timer"/);
});

test("systemd-timer-list-command-generator", "systemctl list-timers user scope and shell-quoted glob", async () => {
  const result = await tool("systemd-timer-list-command-generator", { all: true, userMode: true, pattern: "report*" });
  expect(result.split("\n")[0]).toBe("systemctl --user list-timers --all --no-pager 'report*'");
});

test("systemd-timer-next-execution-calculator", "Friday and Monday 09:00 at UTC+07 are 02:00 UTC", async () => {
  const result = await tool(
    "systemd-timer-next-execution-calculator",
    {
      count: 2,
      timezone: "Asia/Phnom_Penh",
      from: "2026-01-15T02:00:00Z",
    },
    "Mon..Fri *-*-* 09:00",
  );
  expect(result.next.map((x: { utc: string }) => x.utc)).toEqual(["2026-01-16T02:00:00.000Z", "2026-01-19T02:00:00.000Z"]);
});

test("systemd-timer-reference", "systemd.timer matching service, persistence and timers.target", async () => {
  includes(await tool("systemd-timer-reference"), "systemctl enable --now backup.timer", "OnBootSec", "Persistent=true");
});

test("systemd-timer-status-command-generator", "systemctl scopes timer and service status to the user manager", async () => {
  const result = await tool("systemd-timer-status-command-generator", { name: "report", userMode: true });
  includes(
    result,
    "systemctl --user status report.timer --no-pager\n",
    "systemctl --user list-timers report.timer --no-pager\n",
    "systemctl --user status report.service --no-pager\n",
    "journalctl --user -u report.service -n 50 --no-pager",
  );
});

test("systemd-timer-troubleshooting-tool", "systemd.exec EXIT_EXEC 203; identify matching evidence line", async () => {
  const evidence = "Process exited, status=203/EXEC";
  const result = await tool("systemd-timer-troubleshooting-tool", {}, "Loaded: loaded\n" + evidence);
  expect(result.possibleCauses).toEqual([expect.objectContaining({ id: "exec-203", line: 2, evidence })]);
  const timedOut = await tool("systemd-timer-troubleshooting-tool", {}, "report.service: start operation timed out");
  expect(timedOut.possibleCauses).toEqual([
    expect.objectContaining({ id: "timeout", fix: expect.stringContaining("no startup timeout by default") }),
  ]);
});

test("systemd-timer-validator", "systemd.timer clears all triggers on reset and requires an active trigger", async () => {
  expect(await tool("systemd-timer-validator", {}, timer)).toMatchObject({ valid: true, errors: 0 });
  expect(await tool("systemd-timer-validator", {}, "[Timer]\nOnBootSec=1min\nOnCalendar=\n")).toMatchObject({ valid: false });
  expect(await tool("systemd-timer-validator", {}, "[Timer]\nOnClockChange=true\nOnCalendar=\n")).toMatchObject({ valid: true });
  expect(await tool("systemd-timer-validator", {}, "[Timer]\nOnClockChange=false\n")).toMatchObject({ valid: false });
});

test("vercel-cron-job-generator", "Vercel crons schema and execution of a handler with and without configured authorization", async () => {
  const result = await tool("vercel-cron-job-generator", { schedule: "15 3 * * *", path: "/api/reports" });
  const [config, handler] = result.split("// vercel.json\n")[1].split("\n\n// app/");
  expect(JSON.parse(config)).toEqual({ crons: [{ path: "/api/reports", schedule: "15 3 * * *" }] });
  const source = handler.slice(handler.indexOf("export async function"));
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const response = async (secret: string | undefined, authorization: string) => {
    const exported = {} as { GET: (request: Request) => Promise<Response> };
    new Function("exports", "process", js)(exported, { env: { CRON_SECRET: secret } });
    return exported.GET(new Request("https://example.test/api/reports", { headers: { authorization } }));
  };
  expect((await response(undefined, "Bearer undefined")).status).toBe(401);
  expect((await response("fixture", "Bearer wrong")).status).toBe(401);
  expect(await (await response("fixture", "Bearer fixture")).json()).toEqual({ ok: true });
});

test(
  "windows-task-scheduler-configuration-generator",
  "Microsoft schtasks LASTDAY uses one /MO, /M for month selection; PowerShell has no monthly trigger",
  async () => {
    const result = await tool("windows-task-scheduler-configuration-generator", {
      program: "C:\\tools\\report.exe",
      scheduleType: "MONTHLY",
      days: "LASTDAY",
      startTime: "05:45",
    });
    expect(result).toContain('/SC MONTHLY /MO LASTDAY /M * /ST 05:45 /TR "C:\\tools\\report.exe"');
    expect(result.match(/\/MO /g)).toHaveLength(1);
    expect(result).not.toContain("Register-ScheduledTask");
    const weekly = await tool("windows-task-scheduler-configuration-generator", {
      program: "C:\\tools\\report.exe",
      scheduleType: "WEEKLY",
      days: "MON,WED",
      every: 2,
    });
    includes(weekly, "/SC WEEKLY /MO 2 /D MON,WED", "-Weekly -WeeksInterval 2 -DaysOfWeek Monday,Wednesday");
    const minutely = await tool("windows-task-scheduler-configuration-generator", {
      program: "C:\\tools\\report.exe",
      scheduleType: "MINUTE",
      every: 15,
      startTime: "06:45",
    });
    includes(minutely, "/SC MINUTE /MO 15 /ST 06:45", "-Once -At '06:45' -RepetitionInterval (New-TimeSpan -Minutes 15)");
    await expect(
      tool("windows-task-scheduler-configuration-generator", {
        program: "C:\\tools\\report.exe",
        scheduleType: "HOURLY",
        every: 24,
      }),
    ).rejects.toThrow("at most 23");
  },
);

test("windows-task-scheduler-reference", "Microsoft schtasks schedule types and ScheduledTasks instance policy", async () => {
  includes(
    await tool("windows-task-scheduler-reference"),
    "/SC DAILY /ST 02:30",
    "/D MON,TUE",
    "/MO LASTDAY",
    "-MultipleInstances IgnoreNew",
  );
});
