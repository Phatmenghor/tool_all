/* F002 known answers. Logs and counts are worked out by hand; generated shell is executed for real in a throwaway
   Linux container (local image, no network) with stub commands. Docker tests are skipped when the image is absent. */
import { expect } from "vitest";
import { kat } from "../../dev/__tests__/w4-harness";
import { T, box, boxed, code, log, rows, stub } from "./f-box";

kat("cron-tools", "cron-duplicate-execution-detector", "two starts 30 s apart counted by hand", async () => {
  const input = [
    log("02:00:00", 1, "CMD", "/a.sh"),
    log("02:00:30", 2, "CMD", "/a.sh"),
    log("03:00:00", 3, "CMD", "/b.sh"),
    log("04:00:00", 4, "CMD", "/b.sh"),
  ].join("\n");
  const r = await T("cron-duplicate-execution-detector", { input, year: 2026 });
  expect(r).toContain("| /a.sh | 2026-01-15T02:00:00Z | 2026-01-15T02:00:30Z | 30 s |");
  expect(r).not.toContain("/b.sh");
});

const causes: [string, string, [number, number][], RegExp[]][] = [
  [
    "cron-email-notification-error-analyzer",
    "CRON[1]: (CRON) info (No MTA installed, discarding output)\nhello\nCRON[2]: (CRON) info (No MTA installed, discarding output)",
    [[2, 1]],
    [/MTA/],
  ],
  ["cron-environment-variable-error-analyzer", "x.sh: line 1: API_KEY: unbound variable", [[1, 1]], [/variable the job needs is not set/]],
  [
    "cron-error-analyzer",
    "/bin/sh: 1: node: not found\n/bin/sh: 1: /opt/x.sh: Permission denied",
    [
      [1, 1],
      [1, 2],
    ],
    [/not found on cron's short PATH/, /[Pp]ermission/],
  ],
  ["cron-file-not-found-analyzer", "cat: /nope: No such file or directory", [[1, 1]], [/does not exist/]],
  [
    "cron-invalid-user-analyzer",
    "cron[5]: (bob) ORPHAN (no passwd entry)\ncron[5]: (x) ERROR (getpwnam() failed)\nok",
    [[2, 1]],
    [/does not exist/],
  ],
  ["cron-job-lock-error-analyzer", "flock: failed to get lock: Resource temporarily unavailable\nall good", [[1, 1]], [/lock is held/]],
  [
    "cron-job-not-running-analyzer",
    "You (amy) are not allowed to use this program (crontab)\nnoise\ncron[1]: (root) INSECURE MODE (mode 0664 expected 0644) (/etc/cron.d/a)",
    [
      [1, 1],
      [1, 3],
    ],
    [/cron\.allow/, /mode/],
  ],
];
for (const [slug, input, expected, texts] of causes)
  kat("cron-tools", slug, "matching lines counted by hand per cause", async () => {
    const table = rows(await T(slug, { input })).slice(2);
    expect(table).toHaveLength(expected.length);
    expected.forEach(([count, line]) => expect(table.some((r) => r.includes(`| ${count} | line ${line}:`))).toBe(true));
    for (const t of texts) expect(table.join("\n")).toMatch(t);
  });

kat("cron-tools", "cron-error-log-extractor", "1 failure line and 1 mail line picked out of 3 by hand", async () => {
  const fail = "Jan 15 04:00:02 h CRON[1]: (CRON) error (grandchild #2 failed with exit status 2)";
  const mail = "Jan 15 04:00:03 h CRON[1]: (CRON) info (No MTA installed, discarding output)";
  const r = await T("cron-error-log-extractor", { input: `${log("04:00:00", 2, "CMD", "/fine.sh")}\n${fail}\n${mail}`, year: 2026 });
  expect(r).toContain(`failure status (1)\n\n\`\`\`\n${fail}`);
  expect(r).toContain(`job output (1)\n\n\`\`\`\n${mail}`);
  expect(r).not.toContain("/fine.sh");
});

kat("cron-tools", "cron-execution-delay-analyzer", "delays 5 s and 65 s: mean 35 s, worst 65 s", async () => {
  const input = "2026-03-01T02:30:05Z h CRON[1]: (root) CMD (/a.sh)\n2026-03-02T02:31:05Z h CRON[2]: (root) CMD (/a.sh)";
  const r = await T("cron-execution-delay-analyzer", { input, schedule: "30 2 * * *" });
  expect(r).toContain("Matched runs: 2; average delay: 35 s; worst: 1 min 5 s");
  expect(r).toContain("| 65 s |");
});

kat("cron-tools", "cron-execution-duration-analyzer", "durations 10, 20, 60 s: min 10, mean 30, median 20, max 60", async () => {
  const pair = (h: string, s: number, pid: number) => [
    log(`${h}:00:00`, pid, "CMD", "/a.sh"),
    log(`${h}:0${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, pid, "CMDEND", "/a.sh"),
  ];
  const r = await T("cron-execution-duration-analyzer", {
    input: [...pair("01", 10, 1), ...pair("02", 20, 2), ...pair("03", 60, 3)].join("\n"),
    year: 2026,
  });
  expect(r).toMatch(/\| root \/a\.sh \| 3 \| 10 s \| 30 s \| 20 s \| [^|]+ \| 1 min 0 s \|/);
});

kat("cron-tools", "cron-execution-history-analyzer", "three hourly runs: 2 gaps of 1 h", async () => {
  const r = await T("cron-execution-history-analyzer", {
    input: [1, 2, 3].map((h) => log(`0${h}:00:00`, h, "CMD", "/a.sh")).join("\n"),
    year: 2026,
  });
  expect(r).toContain("| /a.sh | 3 | 2026-01-15T01:00:00Z | 2026-01-15T03:00:00Z | 1 h 0 min | 1 h 0 min | 1 h 0 min |");
});

kat(
  "cron-tools",
  "cron-execution-time-mismatch-analyzer",
  "July: New York is UTC-4, so 02:30 is 06:30Z; host UTC is off 240 min",
  async () => {
    const r = await T("cron-execution-time-mismatch-analyzer", {
      input: "2026-07-01T06:30:00Z\n2026-07-02T06:30:00Z",
      schedule: "30 2 * * *",
      scheduleZone: "America/New_York",
      hostZone: "UTC",
    });
    expect(r).toContain("| intended (America/New_York) | 2 / 2 |");
    expect(r).toContain("| host (UTC) | 0 / 2 | 240 .. 240 min |");
  },
);

kat(
  "cron-tools",
  "cron-execution-frequency-reference",
  "runs per day/week/30 days and Mondays per year counted by brute force",
  async () => {
    const r = await T("cron-execution-frequency-reference");
    for (const [expr, every] of [
      ["* * * * *", 1],
      ["*/5 * * * *", 5],
      ["*/15 * * * *", 15],
      ["0 * * * *", 60],
      ["0 0 * * *", 1440],
    ] as const) {
      let day = 0;
      for (let m = 0; m < 1440; m++) if (m % every === 0) day++;
      const n = (x: number) => x.toLocaleString("en-US");
      expect(r).toContain(`| ${expr} | ${n(day)} | ${n(day * 7)} | ${n(day * 30)} |`);
    }
    const mondays = new Set<number>();
    for (let y = 2000; y < 2100; y++) {
      let c = 0;
      for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 86400000) if (new Date(t).getUTCDay() === 1) c++;
      mondays.add(c);
    }
    expect([...mondays].sort()).toEqual([52, 53]);
    expect(r).toContain("52 or 53 per year");
  },
);

kat("cron-tools", "cron-execution-heatmap", "6 runs an hour x 2 weeks = 12 in Mon-Fri 09-17, 0 elsewhere", async () => {
  const r = await T("cron-execution-heatmap", { schedule: "*/10 9-17 * * 1-5", from: "2026-01-15T00:00:00Z", weeks: 2 });
  ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((d, i) => {
    const want = Array.from({ length: 24 }, (_, h) => (i > 0 && i < 6 && h >= 9 && h <= 17 ? 12 : 0));
    expect(r).toContain(`<td>${d}</td>${want.map((v) => `<td>${v}</td>`).join("")}`);
  });
});

kat("cron-tools", "cron-expression-playground", "Phnom Penh is UTC+7 and 17/18 Jan 2026 are a weekend", async () => {
  const r = await T("cron-expression-playground", {
    schedule: "30 2 * * 1-5",
    scheduleZone: "Asia/Phnom_Penh",
    from: "2026-01-15T00:00:00Z",
  });
  expect(r).toContain("<td>2026-01-16 02:30:00</td><td>2026-01-15T19:30:00Z</td>");
  expect(r).toContain("<td>2</td><td>2026-01-19 02:30:00</td><td>2026-01-18T19:30:00Z</td>");
});

kat(
  "cron-tools",
  "cron-expression-syntax-reference",
  "crontab(5) OR rule, Spring CronExpression AND rule, last run of */15 9-17",
  async () => {
    const r = await T("cron-expression-syntax-reference");
    let last = "";
    for (let h = 9; h <= 17; h++) for (let m = 0; m < 60; m += 15) last = `${h}:${m}`;
    expect(last).toBe("17:45");
    expect(r).toContain("the last run is 17:45");
    expect(r).toContain("when both day fields are restricted");
    expect(r).toContain("Spring requires both to match");
    expect(r).not.toContain("Quartz and Spring");
    expect(r).toContain("| Quartz | 6-7 | s m h dom mon dow [year] | ? L W # supported, dow 1-7 = SUN-SAT |");
  },
);

kat("cron-tools", "cron-field-reference", "months with a 31st and leap years computed with the calendar", async () => {
  const r = await T("cron-field-reference");
  const long = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].filter(
    (_, m) => new Date(Date.UTC(2026, m + 1, 0)).getUTCDate() === 31,
  );
  expect(r).toContain(`only ${long.join(", ")}`);
  expect([2026, 2027, 2028, 2029, 2030, 2031, 2032].filter((y) => new Date(Date.UTC(y, 2, 0)).getUTCDate() === 29)).toEqual([2028, 2032]);
  expect(r).toContain("2028, 2032");
  for (const row of [
    "| minute | 0-59 |",
    "| hour | 0-23 |",
    "| day of month | 1-31 |",
    "| month | 1-12 | JAN-DEC |",
    "| day of week | 0-7 | SUN-SAT |",
  ])
    expect(r).toContain(row);
});

kat("cron-tools", "cron-environment-variable-reference", "crontab(5): SHELL=/bin/sh, empty MAILTO, no expansion", async () => {
  const r = await T("cron-environment-variable-reference");
  for (const s of ["SHELL=/bin/sh", "MAILTO (empty string disables mail)", "there is no expansion", "CRON_TZ"]) expect(r).toContain(s);
});

kat("cron-tools", "cron-job-misfire-reference", "Quartz misfireThreshold default 60 s; 600 s = 10 min", async () => {
  const r = await T("cron-job-misfire-reference");
  for (const s of [
    "misfireThreshold (60 s default)",
    "startingDeadlineSeconds: 600",
    "later than 10 minutes",
    "withMisfireHandlingInstructionFireAndProceed",
    "IsPastDue",
  ])
    expect(r).toContain(s);
});

kat("cron-tools", "cron-file-ownership-analyzer", "only the root job script owned by another user is a risk", async () => {
  const input = "-rwxr-xr-x 1 bob bob 10 Jan 10 09:00 /usr/local/bin/x.sh\n-rwxr-xr-x 1 root root 10 Jan 10 09:00 /usr/local/bin/y.sh";
  const r = await T("cron-file-ownership-analyzer", { input, jobUser: "root" });
  expect(r).toContain("| high | 1 | /usr/local/bin/x.sh | bob:bob |");
  expect(r).not.toContain("y.sh");
});

kat("cron-tools", "cron-file-permission-analyzer", "octal modes worked out from the rwx strings", async () => {
  const input =
    "-rwxrwxrwx 1 a a 1 Jan 1 00:00 /opt/open.sh\n-rwx------ 1 a a 1 Jan 1 00:00 /opt/safe.sh\n-rw-r--r-- 1 a a 1 Jan 1 00:00 /opt/app/secrets.env";
  const r = await T("cron-file-permission-analyzer", { input });
  expect(r).toContain("| high | 1 | /opt/open.sh | 777 |");
  expect(r).toContain("| high | 3 | /opt/app/secrets.env | 644 |");
  expect(r).not.toContain("safe.sh");
});

kat("cron-tools", "cron-hardcoded-secret-detector", "2 planted secrets found and masked, clean line ignored", async () => {
  const r = await T("cron-hardcoded-secret-detector", {
    input: "API_TOKEN=zzTOPsecret99\n0 1 * * * /opt/clean.sh\n0 2 * * * /opt/x.sh --password=Sup3rS3cretPw",
  });
  expect(r).toContain("possible issues: 2");
  expect(r).not.toContain("zzTOPsecret99");
  expect(r).not.toContain("Sup3rS3cretPw");
  expect(r).not.toContain("clean.sh");
});

kat("cron-tools", "cron-installation-command-generator", "distribution package and service names", async () => {
  expect(await T("cron-installation-command-generator")).toContain("apt-get install -y cron\nsudo systemctl enable --now cron");
  expect(await T("cron-installation-command-generator", { distro: "rhel" })).toContain(
    "dnf install -y cronie\nsudo systemctl enable --now crond",
  );
  expect(await T("cron-installation-command-generator", { distro: "arch" })).toContain(
    "pacman -S --needed cronie\nsudo systemctl enable --now cronie",
  );
  expect(await T("cron-installation-command-generator", { distro: "alpine" })).toContain("apk add --no-cache dcron");
});

kat("cron-tools", "cron-job-duration-simulator", "10 min gap minus 3, 8, 20 min = 7, 2, -10", async () => {
  const r = await T("cron-job-duration-simulator", { schedule: "*/10 * * * *", from: "2026-01-15T00:00:00Z" });
  for (const [d, room] of [
    [3, 7],
    [8, 2],
    [20, -10],
  ])
    expect(r).toContain(`<td>${d}</td><td>${room}</td>`);
});

kat(
  "cron-tools",
  "cron-job-execution-order-generator",
  "start 21:00, 45+5 and 30 min: second job 21:50 to 22:20; midnight refused",
  async () => {
    const input = "a | 45 | /a.sh\nb | 30 | /b.sh";
    const r = await T("cron-job-execution-order-generator", { input, start: "21:00", bufferMinutes: 5 });
    expect(r).toContain("0 21 * * * /a.sh");
    expect(r).toContain("50 21 * * * /b.sh");
    expect(r).toContain("| b | 21:50 | 30 | 22:20 |");
    await expect(T("cron-job-execution-order-generator", { input, start: "23:00" })).rejects.toThrow("does not fit inside one day");
  },
);

kat("cron-tools", "cron-job-exit-code-analyzer", "shell convention: 128 + signal number (INT 2, KILL 9, TERM 15)", async () => {
  const r = await T("cron-job-exit-code-analyzer", { input: "126\n130\n143\n143" });
  expect(r).toMatch(/\| 126 \| 1 \|[^|]*not (be )?executed|\| 126 \| 1 \|[^|]*execut/i);
  expect(r).toMatch(/\| 130 \| 1 \|[^|]*signal 2 \(SIGINT\)/);
  expect(r).toMatch(/\| 143 \| 2 \|[^|]*signal 15 \(SIGTERM\)/);
});

kat("cron-tools", "cron-job-failure-analyzer", "1 failure among 2 starts = 50%", async () => {
  const input = [
    log("01:00:00", 1, "CMD", "/a.sh"),
    log("02:00:00", 2, "CMD", "/a.sh"),
    "Jan 15 02:00:01 web1 CRON[2]: (CRON) error (grandchild #3 failed with exit status 126)",
  ].join("\n");
  const r = await T("cron-job-failure-analyzer", { input, year: 2026 });
  expect(r).toContain("Starts: 2; failure lines: 1 (50%)");
  expect(r).toMatch(/\| 126 \| 1 \| 2026-01-15T02:00:01Z/);
});

kat("cron-tools", "cron-job-failure-rate-calculator", "Wilson score interval computed here", async () => {
  const [k, n, z] = [20, 400, 1.959964];
  const p = k / n;
  const mid = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const half = (z / (1 + (z * z) / n)) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  const pc = (x: number) => (x * 100).toFixed(2);
  const r = await T("cron-job-failure-rate-calculator", { runs: n, failures: k, runsPerDay: 48 });
  expect(r).toContain(`Failure rate: 5.00% (95%: ${pc(mid - half)}% .. ${pc(mid + half)}%)`);
  expect(r).toContain("Runs per failure: 20");
  expect(r).toContain(`Expected failures in 30 days: ${(p * 48 * 30).toFixed(1)}`);
});

kat("cron-tools", "cron-job-runtime-calculator", "45, 70, 52, 65, 180 s summed and ranked by hand", async () => {
  const r = await T("cron-job-runtime-calculator", { input: "45s\n1m10s\n52\n00:01:05\n3m" });
  for (const s of [
    "| total | 6 min 52 s |",
    "| average | 1 min 22 s |",
    "| median | 1 min 5 s |",
    "| p95 | 2 min 38 s |",
    "| longest | 3 min 0 s |",
  ])
    expect(r).toContain(s);
});

const JOB = "/usr/local/bin/job";
const script = async (slug: string, o: Record<string, unknown> = {}) => code(await T(slug, { command: JOB, ...o }), "bash");
/** A job that fails `n` times with `rc`, then succeeds; every call is counted in /tmp/calls. */
const flaky = (n: number, rc: number) => stub(`echo x >> /tmp/calls; [ $(wc -l < /tmp/calls) -gt ${n} ] || exit ${rc}`);
const SLEEP = { "/usr/local/sbin/sleep": stub('echo "$1" >> /tmp/sleeps') };
const report = 'echo "rc=$?"; echo "calls=$(wc -l < /tmp/calls)"; echo "sleeps=$(cat /tmp/sleeps 2>/dev/null | tr \'\\n\' \' \')"';

boxed("cron-exponential-backoff-generator", "run in bash: waits 2,4,8 s without jitter; 127 not retried", async () => {
  const s = await script("cron-exponential-backoff-generator", { jitter: false, baseSeconds: 2, attempts: 4 });
  expect(box(`bash /tmp/s.sh; ${report}`, { "/tmp/s.sh": s, [JOB]: flaky(99, 3), ...SLEEP }).out).toContain("rc=3\ncalls=4\nsleeps=2 4 8 ");
  expect(box(`bash /tmp/s.sh; ${report}`, { "/tmp/s.sh": s, [JOB]: flaky(99, 127), ...SLEEP }).out).toContain("rc=127\ncalls=1\n");
});

boxed("cron-job-retry-generator", "run in bash: two failures then success = 3 calls, waits 7,7", async () => {
  const s = await script("cron-job-retry-generator", { delaySeconds: 7 });
  expect(box(`bash /tmp/s.sh; ${report}`, { "/tmp/s.sh": s, [JOB]: flaky(2, 1), ...SLEEP }).out).toContain("rc=0\ncalls=3\nsleeps=7 7 ");
});

boxed("cron-failure-notification-generator", "run in bash: mail only on failure, exit code kept", async () => {
  const s = await script("cron-failure-notification-generator");
  const mail = { "/usr/local/sbin/mail": stub('echo "SUBJECT=$2 TO=$3" >> /tmp/mail; cat >> /tmp/mail') };
  const bad = box('bash /tmp/s.sh; echo "rc=$?"; cat /tmp/mail', { "/tmp/s.sh": s, [JOB]: stub("echo disk full; exit 3"), ...mail }).out;
  expect(bad).toContain("rc=3");
  expect(bad).toMatch(/SUBJECT=notify-on-failure failed on \S+ \(exit 3, \d+s\) TO=ops@example\.com\ndisk full/);
  expect(box("bash /tmp/s.sh; ls /tmp/mail", { "/tmp/s.sh": s, [JOB]: stub("true"), ...mail }).out).toContain("No such file");
});

boxed("cron-failure-recovery-script-generator", "run in bash: recovery runs, retry succeeds, state recorded", async () => {
  const s = await script("cron-failure-recovery-script-generator", { recoveryCommand: "touch /tmp/fixed" });
  const r = box('bash /tmp/s.sh; echo "rc=$?"; cat /var/lib/cron-state/recovery.state', {
    "/tmp/s.sh": s,
    [JOB]: stub("[ -e /tmp/fixed ]"),
  });
  expect(r.out).toMatch(/rc=0\n\S+ recovered/);
});

boxed(
  "cron-idempotency-configuration-generator",
  "run in bash: second run in the window does nothing; failure leaves no marker",
  async () => {
    const s = await script("cron-idempotency-configuration-generator");
    expect(box(`bash /tmp/s.sh; bash /tmp/s.sh; ${report}`, { "/tmp/s.sh": s, [JOB]: flaky(0, 1) }).out).toContain("calls=1\n");
    expect(box(`bash /tmp/s.sh; bash /tmp/s.sh; ${report}`, { "/tmp/s.sh": s, [JOB]: flaky(1, 1) }).out).toContain("calls=2\n");
  },
);

boxed("cron-job-dependency-generator", "run in bash: failed step skips its dependants only, exit 1", async () => {
  const s = code(
    await T("cron-job-dependency-generator", {
      steps: "a: /usr/local/bin/a\nb: /usr/local/bin/b after: a\nc: /usr/local/bin/c after: b\nd: /usr/local/bin/d",
    }),
    "bash",
  );
  const step = (n: string, rc: number) => stub(`echo ${n} >> /tmp/ran; exit ${rc}`);
  const r = box('bash /tmp/s.sh; echo "rc=$?"; echo "ran=$(tr "\\n" " " < /tmp/ran)"', {
    "/tmp/s.sh": s,
    "/usr/local/bin/a": step("a", 0),
    "/usr/local/bin/b": step("b", 1),
    "/usr/local/bin/c": step("c", 0),
    "/usr/local/bin/d": step("d", 0),
  });
  expect(r.out).toContain("rc=1\nran=a b d ");
});

boxed("cron-job-heartbeat-configuration-generator", "run in bash: curl receives /start then success or /exit code", async () => {
  const s = await script("cron-job-heartbeat-configuration-generator");
  const curl = { "/usr/local/sbin/curl": stub("cat >> /tmp/ping") };
  const go = (rc: number) =>
    box('HEARTBEAT_URL=https://hb.test/u bash /tmp/s.sh; echo "rc=$?"; cat /tmp/ping', {
      "/tmp/s.sh": s,
      [JOB]: stub(`exit ${rc}`),
      ...curl,
    }).out;
  expect(go(0)).toContain('rc=0\nurl = "https://hb.test/u/start"\nurl = "https://hb.test/u"\n');
  expect(go(4)).toContain('rc=4\nurl = "https://hb.test/u/start"\nurl = "https://hb.test/u/4"\n');
});

boxed("cron-job-lock-generator", "run with real flock: held lock skips the job, free lock runs it", async () => {
  const s = await script("cron-job-lock-generator");
  const files = { "/tmp/s.sh": s, [JOB]: flaky(0, 1) };
  const held = box('exec 8>/tmp/l; flock -n 8; LOCK_FILE=/tmp/l bash /tmp/s.sh; echo "rc=$?"; ls /tmp/calls', files).out;
  expect(held).toContain("skipping");
  expect(held).toContain("No such file");
  expect(box(`LOCK_FILE=/tmp/l bash /tmp/s.sh; ${report}`, files).out).toContain("rc=0\ncalls=1\n");
});

boxed("cron-flock-command-generator", "run the crontab command with real flock", async () => {
  const line = code(await T("cron-flock-command-generator", { command: JOB, logFile: "/tmp/log" }), "crontab").replace(/^(\S+\s+){5}/, "");
  const files = { "/tmp/line": line, [JOB]: stub("echo ran") };
  expect(box('exec 8>/var/lock/import.lock; flock -n 8; sh /tmp/line; echo "rc=$?"; cat /tmp/log', files).out.trim()).toBe("rc=1");
  expect(box('sh /tmp/line; echo "rc=$?"; cat /tmp/log', files).out.trim()).toBe("rc=0\nran");
});

boxed("cron-job-locking-reference", "flock(1) behaviour checked: exit 1 while held, free after the holder dies", async () => {
  expect(await T("cron-job-locking-reference")).toContain("flock exits with status 1");
  const r = box(
    'flock -n /tmp/l sleep 30 & p=$!; sleep 0.5; flock -n /tmp/l true; echo "held=$?"; pkill -9 -P $p 2>/dev/null || kill -9 $(cat /proc/$p/task/$p/children); wait $p; flock -n /tmp/l true; echo "after=$?"',
  );
  expect(r.out).toContain("held=1");
  expect(r.out).toContain("after=0");
});

boxed("cron-job-logging-reference", "the redirect of the worked example captures stdout and stderr", async () => {
  const r = await T("cron-job-logging-reference");
  expect(r).toContain(">> /var/log/sync.log 2>&1");
  expect(box("/opt/app/sync.sh >> /tmp/l 2>&1; cat /tmp/l", { "/opt/app/sync.sh": stub("echo out; echo err >&2") }).out.trim()).toBe(
    "out\nerr",
  );
});

boxed("cron-job-retry-reference", "worked example run with stubs: 4 calls, waits 2^i plus 0..2 s", async () => {
  const example = code((await T("cron-job-retry-reference")).split("## Worked example")[1], "");
  const r = box(`bash /tmp/s.sh; ${report}`, {
    "/tmp/s.sh": example,
    "/usr/local/sbin/curl": stub("echo x >> /tmp/calls; exit 22"),
    ...SLEEP,
  }).out;
  expect(r).toContain("rc=1\ncalls=4\n");
  const waits = /sleeps=(.*)/.exec(r)![1].trim().split(" ").map(Number);
  waits.forEach((w, i) => expect(w - 2 ** (i + 1)).toBeGreaterThanOrEqual(0));
  waits.forEach((w, i) => expect(w - 2 ** (i + 1)).toBeLessThanOrEqual(2));
  expect(waits).toHaveLength(4);
});

boxed("cron-graceful-shutdown-configuration-generator", "run in bash: TERM reaches the child and cleanup runs", async () => {
  const s = await script("cron-graceful-shutdown-configuration-generator", { cleanupCommand: "touch /tmp/cleaned" });
  const job = stub("trap 'echo got-term; exit 0' TERM; echo up; for i in $(seq 300); do /bin/sleep 0.1; done");
  const r = box(
    'bash /tmp/s.sh > /tmp/o & p=$!; /bin/sleep 1; SECONDS=0; kill -TERM $p; wait $p; /bin/sleep 1; cat /tmp/o; ls /tmp/cleaned; echo "t=$SECONDS"',
    { "/tmp/s.sh": s, [JOB]: job },
  );
  expect(r.out).toContain("got-term");
  expect(r.out).toContain("/tmp/cleaned\n");
  expect(r.out).toMatch(/t=[0-9]\b/);
});

boxed("cron-health-check-configuration-generator", "run the check: fresh stamp healthy, 3 h old or missing unhealthy", async () => {
  const r = await T("cron-health-check-configuration-generator", { stampFile: "/tmp/stamp" });
  const cmd = JSON.parse(/CMD (\[.*\])/.exec(r)![1]) as string[];
  const out = box(
    'touch /tmp/stamp; sh /tmp/c; echo "fresh=$?"; touch -d "3 hours ago" /tmp/stamp; sh /tmp/c; echo "old=$?"; rm /tmp/stamp; sh /tmp/c; echo "gone=$?"',
    { "/tmp/c": cmd[2] },
  ).out;
  expect(out).toContain("fresh=0\nold=1\ngone=1");
});

boxed("cron-file-permission-command-generator", "run the commands, then stat the resulting modes", async () => {
  const s = await T("cron-file-permission-command-generator");
  const r = box(
    "mkdir -p /etc/cron.d /etc/cron.daily /var/spool/cron/crontabs /usr/local/bin; touch /etc/crontab /etc/cron.d/x /etc/cron.daily/y /var/spool/cron/crontabs/deploy /usr/local/bin/backup.sh /etc/cron.allow /etc/cron.deny; sudo() { \"$@\"; }; . /tmp/s.sh >/dev/null; stat -c '%a' /etc/crontab /etc/cron.d/x /etc/cron.daily/y /var/spool/cron/crontabs/deploy /usr/local/bin/backup.sh /etc/cron.allow | tr '\\n' ' '",
    { "/tmp/s.sh": s },
  );
  expect(r.out).toContain("644 644 755 600 750 640 ");
});

boxed("cron-job-debug-script-generator", "run the wrapper: output and exit status 5 are logged", async () => {
  const s = await T("cron-job-debug-script-generator", { logfile: "/tmp/d.log" });
  const r = box('bash /tmp/s.sh /usr/local/bin/job a1; echo "rc=$?"; cat /tmp/d.log', {
    "/tmp/s.sh": s,
    [JOB]: stub('echo "arg=$1"; exit 5'),
  }).out;
  for (const t of ["rc=5", "arg=a1", "user=root", "exit status 5 after"]) expect(r).toContain(t);
});

boxed("cron-job-dry-run-script-generator", "run it: nothing starts without RUN=1; with it, minimal PATH", async () => {
  const s = await T("cron-job-dry-run-script-generator", { command: JOB });
  const files = { "/tmp/s.sh": s, [JOB]: stub('echo "ran PATH=$PATH"') };
  expect(box("bash /tmp/s.sh", files).out).not.toContain("ran PATH");
  expect(box("RUN=1 bash /tmp/s.sh", files).out).toContain("ran PATH=/usr/bin:/bin\nexit status: 0");
});

boxed("cron-job-environment-test-command-generator", "run the crontab command: the file records user and environment", async () => {
  const line = (await T("cron-job-environment-test-command-generator", { outfile: "/tmp/e.txt" }))
    .split("\n")
    .find((l) => l.startsWith("* * * * * "))!
    .slice(10);
  const r = box("SHELL=/bin/sh sh /tmp/line; cat /tmp/e.txt", { "/tmp/line": line }).out;
  for (const t of ["uid=0(root)", "SHELL=/bin/sh", "PATH=/"]) expect(r).toContain(t);
});

boxed("cron-job-manual-execution-command-generator", "run the command: LOGNAME is the real user, cron PATH, exit status", async () => {
  const s = await T("cron-job-manual-execution-command-generator", { command: JOB });
  const r = box("USER=root bash /tmp/s.sh", { "/tmp/s.sh": s, [JOB]: stub('echo "L=$LOGNAME S=$SHELL P=$PATH"; exit 6') }).out;
  expect(r).toContain("L=root S=/bin/sh P=/usr/bin:/bin\nexit status: 6");
});

boxed("cron-job-resource-limit-generator", "run the ulimit variant: 512 MB and 3600 CPU s are in force", async () => {
  const s = code(await T("cron-job-resource-limit-generator", { kind: "ulimit-nice", command: JOB }), "bash");
  const r = box("bash /tmp/s.sh", {
    "/tmp/s.sh": s,
    [JOB]: stub('echo "v=$(ulimit -v) t=$(ulimit -t) n=$(nice)"'),
    "/usr/local/sbin/ionice": stub('shift 2; exec "$@"'),
  });
  expect(r.out).toContain("v=524288 t=3600 n=10");
  expect(await T("cron-job-resource-limit-generator")).toContain(
    "-p CPUQuota=50% -p MemoryMax=512M -p MemorySwapMax=0 -p IOWeight=50 -p RuntimeMaxSec=3600",
  );
});
