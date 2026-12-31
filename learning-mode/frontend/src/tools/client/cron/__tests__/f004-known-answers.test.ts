/* F004 known answers: times and counts computed here, generated shell executed in a throwaway container. */
import { expect } from "vitest";
import { kat } from "../../dev/__tests__/w4-harness";
import { T, box, boxed, code, rows, stub } from "./f-box";

const C = "cron-tools" as const;
const FROM = "2026-01-15T00:00:00Z";
const START = Date.parse(FROM);
const iso = (t: number) => new Date(t).toISOString().slice(0, 19) + "Z";
const cells = (...v: (string | number)[]) => v.map((x) => `<td>${x}</td>`).join("");

kat(C, "cron-schedule-frequency-chart", "0 */2 * * 1-5 counted minute by minute over 365 days", async () => {
  const hour = Array(24).fill(0);
  const day = Array(7).fill(0);
  const month = Array(12).fill(0);
  let n = 0;
  for (let t = START; t < START + 365 * 86400000; t += 3600000) {
    const d = new Date(t);
    if (d.getUTCHours() % 2 || d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    n++;
    hour[d.getUTCHours()]++;
    day[d.getUTCDay()]++;
    month[d.getUTCMonth()]++;
  }
  const r = await T("cron-schedule-frequency-chart", { schedule: "0 */2 * * 1-5", from: FROM });
  expect(r).toContain(`${n} runs in 365 days`);
  for (const v of [hour, day, month]) expect(r).toContain(`<td>${v.join(" ")}</td>`);
});

kat(C, "cron-schedule-overlap-visualizer", "a at 02:00, b at 02:00 and 02:30: one shared minute a day", async () => {
  const r = await T("cron-schedule-overlap-visualizer", { input: "a: 0 2 * * *\nb: */30 2 * * *", from: FROM, days: 2 });
  expect(r).toContain("2 minutes with two or more");
  expect(r).toContain(cells("2026-01-15T02:00:00Z", "a, b"));
  expect(r).toContain(cells("2026-01-16T02:00:00Z", "a, b"));
  expect(r).not.toContain("02:30:00Z");
});

kat(C, "cron-schedule-simulator", "every 6 h for 7 days = 28 runs, 360 min apart", async () => {
  const r = await T("cron-schedule-simulator", { schedule: "0 */6 * * *", from: FROM, days: 7 });
  expect(r).toContain("Runs in window: 28; shortest gap: 360 min; longest gap: 360 min");
  expect(r).toContain(cells(28, "2026-01-21 18:00:00", "2026-01-21T18:00:00Z"));
});

kat(C, "cron-schedule-timeline", "*/20 in hours 8-18 = 11 x 3 = 33 runs", async () => {
  const r = await T("cron-schedule-timeline", { schedule: "*/20 8-18 * * *", from: FROM, hours: 24 });
  expect(r).toContain("33 runs");
  expect(r).toContain(cells(33, "2026-01-15 18:40:00", "2026-01-15T18:40:00Z"));
});

const FIRST3 = [0, 15, 30].map((m) => Date.UTC(2026, 0, 15, 9, m));
const export3 = (slug: string) => T(slug, { schedule: "*/15 9-17 * * 1-5", from: FROM, count: 3, title: "Nightly job" });

kat(C, "cron-schedule-to-csv", "09:00, 09:15, 09:30 written as RFC 4180 rows with a plain offset", async () => {
  const lines = (await export3("cron-schedule-to-csv")).trim().split("\r\n");
  expect(lines).toEqual([
    "index,local,utc,offset,name,expression,zone",
    ...FIRST3.map(
      (t, i) => `${i + 1},"${iso(t).slice(0, 19).replace("T", " ")}","${iso(t)}","+00:00","Nightly job","*/15 9-17 * * 1-5","UTC"`,
    ),
  ]);
});

kat(C, "cron-schedule-to-excel", "parsed with DOMParser: header and 3 data rows with the computed times", async () => {
  const xml = new DOMParser().parseFromString(await export3("cron-schedule-to-excel"), "application/xml");
  expect(xml.getElementsByTagName("parsererror")).toHaveLength(0);
  const table = [...xml.getElementsByTagName("Row")].map((r) => [...r.getElementsByTagName("Data")].map((d) => d.textContent));
  expect(table).toHaveLength(4);
  expect(table.slice(1).map((r) => r[2])).toEqual(FIRST3.map(iso));
});

kat(C, "cron-schedule-to-icalendar", "3 VEVENTs of 15 minutes at the computed UTC instants", async () => {
  const r = await export3("cron-schedule-to-icalendar");
  const stamp = (t: number) => iso(t).replace(/[-:]/g, "");
  expect(r.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  for (const t of FIRST3) expect(r).toContain(`DTSTART:${stamp(t)}\r\nDTEND:${stamp(t + 900000)}`);
});

kat(C, "cron-schedule-to-json", "parsed JSON equals the computed runs", async () => {
  const j = JSON.parse(await export3("cron-schedule-to-json"));
  expect(j.count).toBe(3);
  expect(j.runs.map((x: { utc: string }) => x.utc)).toEqual(FIRST3.map(iso));
});

kat(C, "cron-scheduling-best-practices", "facts of the text; 17 3 is an odd off-peak minute", async () => {
  const r = await T("cron-scheduling-best-practices");
  expect(r).toContain("17 3 * * * flock -n /run/lock/etl.lock timeout 45m /opt/etl/run.sh >> /var/log/etl.log 2>&1 && curl");
  expect(r).toContain("Avoid 01:00-03:00 local time where clocks change");
});

boxed("cron-secure-environment-generator", "run the wrapper: empty value refused, filled values reach the job", async () => {
  const s = code((await T("cron-secure-environment-generator", { variables: "A_KEY", envFile: "/tmp/e" })).split("## Wrapper")[1], "bash");
  const files = { "/tmp/w.sh": s, "/usr/local/bin/nightly-job": stub('echo "got=$A_KEY"') };
  const bad = box('echo "A_KEY=" > /tmp/e; bash /tmp/w.sh; echo "rc=$?"', files).out;
  expect(bad).toContain("A_KEY is not set");
  expect(bad).not.toContain("got=");
  expect(box('echo "A_KEY=v1" > /tmp/e; bash /tmp/w.sh', files).out).toContain("got=v1");
});

boxed("cron-security-best-practices", "run the example guard: unset TARGET fails, old file listed and kept", async () => {
  const example = code((await T("cron-security-best-practices")).split("## Worked example")[1], "");
  const s = example.slice(example.indexOf("# cleanup.sh"));
  const files = { "/tmp/c.sh": s };
  expect(box('bash /tmp/c.sh; echo "rc=$?"', files).out).toMatch(/TARGET is required\nrc=1/);
  const r = box(
    'mkdir /tmp/t; touch -d "40 days ago" /tmp/t/old; touch /tmp/t/new; TARGET=/tmp/t bash /tmp/c.sh; ls /tmp/t | tr "\\n" " "',
    files,
  ).out;
  expect(r).toContain("/tmp/t/old\nnew old");
});

kat(C, "cron-security-checklist-generator", "covers the crontab(5)/CIS controls", async () => {
  const r = await T("cron-security-checklist-generator");
  for (const s of [
    "cron.allow",
    "mode 0600",
    "not writable by group or others",
    "no '.'",
    "no curl | sh",
    "lock against overlap",
    "heartbeat",
  ])
    expect(r).toContain(s);
  expect(r.match(/- \[ \]/g)!.length).toBeGreaterThanOrEqual(15);
});

const analyzers: [string, string, string[]][] = [
  [
    "cron-selinux-permission-error-analyzer",
    "ok line\ntype=AVC msg=audit(1.1:1): avc:  denied  { read } for pid=1 scontext=system_u:system_r:crond_t:s0",
    ["| 1 | line 2:", "SELinux"],
  ],
  ["cron-shell-compatibility-analyzer", "/bin/sh: 1: [[: not found\nfine\n/bin/sh: 2: source: not found", ["| 2 | line 1:", "/bin/sh"]],
  [
    "cron-spring-scheduler-error-analyzer",
    'java.lang.IllegalArgumentException: Cron expression must consist of 6 fields (found 5 in "0 2 * * *")',
    ["| 1 | line 1:", "6 fields"],
  ],
  ["cron-syntax-error-analyzer", 'crontab: installing new crontab\n"/tmp/c":3: bad minute', ["| 1 | line 2:", "cron rejected"]],
];
for (const [slug, input, want] of analyzers)
  kat(C, slug, "matching lines counted by hand", async () => {
    const table = rows(await T(slug, { input })).slice(2);
    expect(table).toHaveLength(1);
    for (const s of want) expect(table[0]).toContain(s);
  });

kat(
  C,
  "cron-service-not-running-analyzer",
  "a failed unit is one cause; the normal 'pidfile fd' start message is not a second daemon",
  async () => {
    const input = "cron[411]: (CRON) INFO (pidfile fd = 3)\n   Active: failed (Result: exit-code)";
    const table = rows(await T("cron-service-not-running-analyzer", { input })).slice(2);
    expect(table).toHaveLength(1);
    expect(table[0]).toContain("| 1 | line 2:");
    const dup = await T("cron-service-not-running-analyzer", {
      input: "cron: can't lock /var/run/crond.pid, otherpid may be 12: Resource temporarily unavailable",
    });
    expect(dup).toContain("Another cron daemon");
  },
);

kat(C, "cron-troubleshooting-report-generator", "3 planted problems reported with their line numbers", async () => {
  const r = await T("cron-troubleshooting-report-generator", {
    input: "(alice) NOT ALLOWED\n/bin/sh: 1: node: not found\nDisk quota exceeded",
    host: "h9",
    jobName: "j9",
  });
  expect(r).toContain("Host: h9; job: j9");
  for (const n of [1, 2, 3]) expect(r).toContain(`line ${n}:`);
});

kat(C, "cron-sensitive-environment-variable-detector", "one secret variable, masked; PATH ignored", async () => {
  const r = await T("cron-sensitive-environment-variable-detector", {
    input: "PATH=/usr/bin\nSMTP_PASSWORD=pa55wordpa55\n0 1 * * * /a.sh",
  });
  expect(r).toContain("possible issues: 1");
  expect(r).toContain("| medium | 2 |");
  expect(r).not.toContain("pa55wordpa55");
});

kat(C, "cron-unsafe-command-detector", "curl|sh and rm -rf $VAR/* flagged, harmless job not", async () => {
  const r = await T("cron-unsafe-command-detector", {
    input: "0 1 * * * /opt/ok.sh\n0 2 * * * wget -qO- http://x/i.sh | sh\n0 3 * * * rm -rf $D/*",
  });
  expect(r).toContain("possible issues: 2");
  expect(r).toContain("| high | 2 |");
  expect(r).toContain("| high | 3 |");
});

kat(C, "cron-unsafe-command-detector", "inline secrets are findings (high) and the values are never echoed", async () => {
  const input = [
    "DB_PASSWORD=Zq81xLmvPw",
    "0 1 * * * /opt/ok.sh",
    "0 2 * * * /opt/sync.sh --token=Tk93abQQrs",
    "0 3 * * * mysqldump -u root -pM4rkerSecret shop > /b/s.sql",
    "0 4 * * * /opt/run.sh --password=Pw55ZzyyXx",
    "0 5 * * * sshpass -p Ssh77Wooq ssh host true",
    "0 6 * * * curl -H 'x-api-key: AK1234567890abcd' https://x.example/y",
  ].join("\n");
  const r = await T("cron-unsafe-command-detector", { input });
  // independent expectation: lines 1,3,4,5,6,7 carry a literal secret, line 2 (/opt/ok.sh) does not
  expect(r).toContain("possible issues: ");
  for (const ln of [1, 3, 4, 5, 6, 7]) expect(r).toMatch(new RegExp(`\\| high \\| ${ln} \\|`));
  expect(r).not.toMatch(/\| (high|medium|low) \| 2 \|/);
  for (const v of ["Zq81xLmvPw", "Tk93abQQrs", "M4rkerSecret", "Pw55ZzyyXx", "Ssh77Wooq", "AK1234567890abcd"]) expect(r).not.toContain(v);
});

kat(C, "cron-unsafe-command-detector", "a clean job has no secret findings", async () => {
  const r = await T("cron-unsafe-command-detector", { input: "0 2 * * * /usr/local/bin/backup.sh >> /var/log/b.log 2>&1" });
  expect(r).toContain("possible issues: 0");
});

kat(C, "cron-unsafe-path-detector", "'.' and /tmp are unsafe PATH entries, /usr/bin is not", async () => {
  const r = await T("cron-unsafe-path-detector", { input: "PATH=/usr/bin:/tmp:.\n0 1 * * * x" });
  expect(r).toContain("| 1 | `.` |");
  expect(r).toContain("| 1 | `/tmp` |");
  expect(r).not.toContain("| `/usr/bin` |");
});

/* unit and command names from each distribution's packaging: Debian cron, RHEL crond, Arch cronie, Alpine OpenRC crond */
const service: Record<string, [string, string, string, string, string]> = {
  status: ["systemctl status cron ", "systemctl status crond ", "systemctl status cronie ", "rc-service crond status", "launchctl list"],
  start: ["systemctl start cron\n", "systemctl start crond\n", "systemctl start cronie\n", "rc-service crond start", "launchctl load -w"],
  stop: ["systemctl stop cron\n", "systemctl stop crond\n", "systemctl stop cronie\n", "rc-service crond stop", "launchctl unload -w"],
  restart: [
    "systemctl restart cron\n",
    "systemctl restart crond\n",
    "systemctl restart cronie\n",
    "rc-service crond restart",
    "launchctl unload",
  ],
  enable: [
    "systemctl enable --now cron\n",
    "systemctl enable --now crond\n",
    "systemctl enable --now cronie\n",
    "rc-update add crond default",
    "launchctl load -w",
  ],
  disable: [
    "systemctl disable --now cron\n",
    "systemctl disable --now crond\n",
    "systemctl disable --now cronie\n",
    "rc-update del crond default",
    "launchctl unload -w",
  ],
};
const DISTROS = ["debian", "rhel", "arch", "alpine", "macos"];
for (const [action, want] of Object.entries(service))
  kat(C, `cron-service-${action}-command-generator`, "unit names and verbs per distribution; no update-rc.d outside Debian", async () => {
    for (const [i, distro] of DISTROS.entries()) {
      const r = await T(`cron-service-${action}-command-generator`, { distro });
      expect(r).toContain(want[i]);
      if (distro !== "debian") expect(r).not.toContain("update-rc.d");
      if (distro === "rhel" && action === "enable") expect(r).toContain("chkconfig crond on");
    }
  });

kat(C, "cron-service-log-command-generator", "log locations per distribution", async () => {
  const want = ["/var/log/syslog", "/var/log/cron\n", "journalctl -u cronie", "/var/log/messages", "log show"];
  for (const [i, distro] of DISTROS.entries()) expect(await T("cron-service-log-command-generator", { distro })).toContain(want[i]);
});

kat(C, "cron-special-characters-reference", "crontab(5), Quartz and Jenkins support matrix", async () => {
  const r = await T("cron-special-characters-reference");
  for (const s of [
    "| * , - / | yes | yes | yes | yes | yes |",
    "| ? | no | yes | yes | yes | no |",
    "| H | no | no | no | no | yes |",
    "6#3 = third Friday",
  ])
    expect(r).toContain(s);
});

kat(C, "cron-step-value-reference", "step values enumerated here", async () => {
  const step = (lo: number, hi: number, n: number) => Array.from({ length: Math.floor((hi - lo) / n) + 1 }, (_, i) => lo + i * n);
  const r = await T("cron-step-value-reference");
  expect(r).toContain(`*/15 is ${step(0, 59, 15).join(",")}`);
  expect(r).toContain(`10-40/10 is ${step(10, 40, 10).join(",")}`);
  expect(step(0, 59, 25)).toEqual([0, 25, 50]);
  expect(r).toContain("gaps 25, 25, 10");
  expect(step(1, 31, 2)).toContain(31);
  expect(step(1, 31, 2)).toContain(1);
  expect(r).toContain("31 January and 1 February are both selected");
});

kat(C, "cron-time-zone-reference", "08:00 in Phnom Penh is 01:00 UTC according to Intl", async () => {
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Phnom_Penh", hour: "2-digit", minute: "2-digit" }).format(
    new Date("2026-07-01T01:00:00Z"),
  );
  expect(hm).toBe("08:00");
  const r = await T("cron-time-zone-reference");
  expect(r).toContain("# 08:00 in Phnom Penh = 01:00 UTC");
  expect(r).toContain("stable since 1.27");
});

kat(C, "cron-vs-anacron", "anacrontab(5) line: period, delay, identifier, command", async () => {
  const r = await T("cron-vs-anacron");
  expect(r).toContain("anacron: 1 15 backup cmd   once a day, 15 minutes after anacron starts");
});

kat(C, "cron-vs-fixed-delay-scheduler", "40 s runs: rate 0,60,120; delay 0,100,200", async () => {
  const starts = (gap: (s: number) => number) => [0, 1, 2].reduce<number[]>((a) => [...a, a.length ? gap(a[a.length - 1]) : 0], []);
  expect(starts((s) => s + 40 + 60)).toEqual([0, 100, 200]);
  const r = await T("cron-vs-fixed-delay-scheduler");
  expect(r).toContain("fixedRate 60 s   starts: 0   60  120");
  expect(r).toContain("fixedDelay 60 s  starts: 0  100  200");
});

/** Runs the crontab command of a redirect generator with a job that prints "out" and "err". */
async function redirect(slug: string, mode: string) {
  const md = await T(slug, { command: "/usr/local/bin/job", mode, outFile: "/tmp/o", errFile: "/tmp/e" });
  const line = code(md, "crontab")
    .trim()
    .replace(/^(\S+\s+){5}/, "")
    .replace(/\\%/g, "%");
  return box(
    'echo old > /tmp/o; echo old > /tmp/e; sh /tmp/line > /tmp/so 2> /tmp/se; for f in so se o e; do echo "$f=$(cat /tmp/$f | tr "\\n" " ")"; done; ls /tmp/o*',
    {
      "/tmp/line": line,
      "/usr/local/bin/job": stub("echo out; echo err >&2"),
      "/usr/local/sbin/logger": stub("cat > /tmp/log"),
    },
  ).out;
}

boxed("cron-standard-output-configuration-generator", "run each redirect: append, overwrite, dated, discard", async () => {
  expect(await redirect("cron-standard-output-configuration-generator", "append")).toContain("so=\nse=err \no=old out \ne=old ");
  expect(await redirect("cron-standard-output-configuration-generator", "overwrite")).toContain("so=\nse=err \no=out \n");
  expect(await redirect("cron-standard-output-configuration-generator", "discard")).toContain("so=\nse=err \no=old \n");
  expect(await redirect("cron-standard-output-configuration-generator", "dated")).toMatch(/\/tmp\/o\S*\d{4}-?\d\d/);
});

boxed("cron-standard-error-configuration-generator", "run each redirect: file, merge, discard", async () => {
  expect(await redirect("cron-standard-error-configuration-generator", "file")).toContain("so=out \nse=\no=old \ne=old err ");
  expect(await redirect("cron-standard-error-configuration-generator", "merge-to-stdout")).toContain("so=out err \nse=\n");
  expect(await redirect("cron-standard-error-configuration-generator", "discard")).toContain("so=out \nse=\no=old \ne=old ");
});

kat(C, "cron-stuck-job-detector", "started 01:00, reference 09:00:05: 8 h old; finished job not listed", async () => {
  const input = "2026-01-16T01:00:00Z alpha start\n2026-01-16T09:00:00Z beta start\n2026-01-16T09:00:05Z beta done, exit code 0";
  const r = await T("cron-stuck-job-detector", { input, threshold: "1h" });
  expect(r).toContain("| alpha | 2026-01-16T01:00:00Z | 8 h 0 min |");
  expect(r).not.toContain("| beta |");
});

boxed("cron-success-notification-generator", "run in bash: mail only after success, failure keeps its code", async () => {
  const s = code(await T("cron-success-notification-generator", { command: "/usr/local/bin/job" }), "bash");
  const go = (rc: number) =>
    box('bash /tmp/s.sh; echo "rc=$?"; cat /tmp/mail', {
      "/tmp/s.sh": s,
      "/usr/local/bin/job": stub(`exit ${rc}`),
      "/usr/local/sbin/mail": stub('cat >/dev/null; echo "SUBJECT=$2" >> /tmp/mail'),
    }).out;
  expect(go(0)).toMatch(/rc=0\nSUBJECT=notify-on-success succeeded on \S+ \(\d+s\)/);
  expect(go(2)).toContain("rc=2\ncat: /tmp/mail: No such file");
});

kat(C, "cron-time-zone-converter", "New York 09:30 is 14:30 UTC in winter (-5) and 13:30 in summer (-4)", async () => {
  const r = await T("cron-time-zone-converter", {
    input: "30 9 * * 1-5",
    fromZone: "America/New_York",
    toZone: "UTC",
    from: "2026-01-15 12:00",
  });
  expect(r).toContain("30 14 * * 1-5");
  expect(r).toContain("30 13 * * 1-5");
  expect(r).toContain("2026-01-16T14:30:00Z");
});

kat(C, "cron-time-zone-error-analyzer", "-300 min before the 8 March 2026 DST change, -240 after", async () => {
  const r = await T("cron-time-zone-error-analyzer", {
    input: "Time zone: Etc/UTC",
    schedule: "30 12 * * *",
    scheduleZone: "America/New_York",
    from: "2026-03-07T00:00:00Z",
    count: 3,
  });
  expect(r).toContain("2026-03-07T17:30:00Z");
  expect(r).toContain("2026-03-08T16:30:00Z");
  expect(r).toContain("-300 min");
  expect(r).toContain("-240 min");
});

kat(C, "cron-time-zone-simulator", "09:00 New York = 14:00 London = 21:00 Phnom Penh in January", async () => {
  const r = await T("cron-time-zone-simulator", {
    schedule: "0 9 * * 1-5",
    zones: "America/New_York, Europe/London, Asia/Phnom_Penh",
    from: FROM,
    count: 2,
  });
  expect(r).toContain(cells(1, "2026-01-15T14:00:00Z", "2026-01-15 09:00", "2026-01-15 14:00", "2026-01-15 21:00"));
});

kat(C, "cron-utc-to-cambodia-time-converter", "Monday 20:30 UTC is Tuesday 03:30 at UTC+7", async () => {
  const r = await T("cron-utc-to-cambodia-time-converter", { input: "30 20 * * 1", from: "2026-01-15 12:00" });
  expect(r).toContain("30 3 * * 2");
  expect(r).toContain("2026-01-20 03:30:00 +07:00");
});

kat(C, "cron-utc-to-local-time-converter", "02:00 UTC is 07:30 in Kolkata (+05:30)", async () => {
  const r = await T("cron-utc-to-local-time-converter", { input: "0 2 * * *", toZone: "Asia/Kolkata", from: "2026-01-15 12:00" });
  expect(r).toContain("30 7 * * *");
  expect(r).toContain("2026-01-16 07:30:00 +05:30");
});

const converters: [string, Record<string, string>, string][] = [
  ["cron-to-aws-eventbridge-schedule-converter", { input: "0 6 * * 0" }, "cron(0 6 ? * 1 *)"],
  ["cron-to-azure-functions-schedule-converter", { input: "*/10 * * * *" }, "\n  0 */10 * * * *\n"],
  ["cron-to-github-actions-schedule-converter", { input: "5 4 * * *" }, "\n  5 4 * * *\n"],
  ["cron-to-gitlab-ci-schedule-converter", { input: "45 23 * * 6" }, "\n  45 23 * * 6\n"],
  ["cron-to-google-cloud-scheduler-converter", { input: "0 30 6 ? * SUN", dialect: "quartz" }, "\n  30 6 * * 0\n"],
];
for (const [slug, o, want] of converters)
  kat(C, slug, "target syntax written by hand from the target's documentation", async () => {
    const r = await T(slug, o);
    expect(r).toContain("1 converted, 0 not converted");
    expect(r).toContain(want);
  });

kat(C, "cron-to-icalendar-converter", "18 Jan 2026 is the first Sunday after Thu 15 Jan", async () => {
  expect(new Date("2026-01-18T00:00:00Z").getUTCDay()).toBe(0);
  const r = await T("cron-to-icalendar-converter", {
    input: "0 2 * * 0",
    from: "2026-01-15 12:00",
    timezone: "Asia/Phnom_Penh",
    summary: "W",
  });
  expect(r).toContain("DTSTART;TZID=Asia/Phnom_Penh:20260118T020000");
  expect(r).toContain("RRULE:FREQ=DAILY;BYDAY=SU;BYHOUR=2;BYMINUTE=0;BYSECOND=0");
});

kat(C, "cron-to-json-converter", "field values of 30 9 * * 1-5 listed by hand", async () => {
  const j = JSON.parse(await T("cron-to-json-converter", { input: "30 9 * * 1-5" }));
  expect(j.valid).toBe(true);
  expect(j.fields.minute.values).toEqual([30]);
  expect(j.fields.hour.values).toEqual([9]);
  expect(j.fields.dayOfWeek.values).toEqual([1, 2, 3, 4, 5]);
});

kat(C, "cron-to-yaml-converter", "parsed YAML has the hand-listed field values", async () => {
  const YAML = await import("yaml");
  const y = YAML.parse(await T("cron-to-yaml-converter", { input: "*/15 9-17 * * 1-5" }));
  expect(y.fields.minute.values).toEqual([0, 15, 30, 45]);
  expect(y.fields.hour.values).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
});
