/* Cron tools against a brute-force minute-by-minute matcher written here (Vixie crontab(5) rules). */
import { describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const C = "cron-tools" as const;
const FROM = "2026-01-15 12:00";
const T0 = Date.UTC(2026, 0, 15, 12, 0);
const T = async (slug: string, o: Record<string, unknown>) => {
  const r = await run(C, slug, { from: FROM, ...o });
  return typeof r === "string" ? r : JSON.stringify(r);
};

const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
function field(text: string, lo: number, hi: number, names: string[] = [], base = 0): Set<number> {
  const out = new Set<number>();
  const num = (s: string) => (names.includes(s.toLowerCase()) ? names.indexOf(s.toLowerCase()) + base : Number(s));
  for (const part of text.split(",")) {
    const [range, step] = part.split("/");
    const [a, end] = range === "*" ? [lo, hi] : range.split("-").map(num);
    const b = end ?? (step ? hi : a);
    for (let v = a; v <= b; v += Number(step ?? 1)) out.add(v);
  }
  return out;
}
function matcher(expr: string) {
  const [m, h, dom, mon, dow] = expr.trim().split(/\s+/);
  const M = field(m, 0, 59),
    H = field(h, 0, 23),
    D = field(dom, 1, 31),
    O = field(mon, 1, 12, MON, 1),
    W = field(dow, 0, 7, DOW);
  if (W.has(7)) W.add(0);
  return (t: number) => {
    const d = new Date(t);
    const dOk = D.has(d.getUTCDate()),
      wOk = W.has(d.getUTCDay());
    const day = dom.startsWith("*") || dow.startsWith("*") ? dOk && wOk : dOk || wOk;
    return M.has(d.getUTCMinutes()) && H.has(d.getUTCHours()) && O.has(d.getUTCMonth() + 1) && day;
  };
}
/** First n runs strictly after (or before) T0. */
function runs(exprs: string[], n: number, dir = 1): string[] {
  const ms = exprs.map(matcher);
  const out: string[] = [];
  for (let t = T0 + dir * 60000; out.length < n && Math.abs(t - T0) < 25 * 366 * 86400000; t += dir * 60000)
    if (ms.some((f) => f(t))) out.push(new Date(t).toISOString().slice(0, 19) + "Z");
  return out;
}
const isoIn = (s: string) => s.match(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ/g) ?? [];
const listed = (s: string, header: RegExp) => isoIn(s.split(header)[1]?.split(/\n\s*\n/)[0] ?? "");

const EXPRS = [
  "* * * * *",
  "*/20 9 * * 1-5",
  "30 2 * * *",
  "0 0 1 * *",
  "15,45 8-10 * * *",
  "0 12 13 * 5",
  "0 0 29 2 *",
  "5 4 * * sun",
  "0 22 * jan-mar mon-fri",
  "*/17 */5 * * *",
  "0 0 31 * *",
  "0 0 * * 7",
  "10-40/15 1 1,15 */2 *",
  "0 9 1-7 * 1",
  "59 23 31 12 *",
];

describe("execution calculators", () => {
  kat(
    C,
    "cron-next-n-executions-calculator",
    "brute-force matcher",
    async () => {
      for (const e of EXPRS)
        expect(listed(await T("cron-next-n-executions-calculator", { input: e, count: 6 }), /\(UTC\)\n\n/), e).toEqual(runs([e], 6));
    },
    120000,
  );
  kat(
    C,
    "cron-next-execution-calculator",
    "brute-force matcher",
    async () => {
      for (const e of EXPRS)
        expect((await T("cron-next-execution-calculator", { input: e })).split("Next run:")[1], e).toContain(runs([e], 1)[0]);
    },
    120000,
  );
  kat(
    C,
    "cron-previous-n-executions-calculator",
    "brute-force matcher",
    async () => {
      for (const e of EXPRS.filter((x) => !x.includes(" 29 2 ")))
        expect(listed(await T("cron-previous-n-executions-calculator", { input: e, count: 4 }), /\(UTC\)\n\n/), e).toEqual(
          runs([e], 4, -1),
        );
    },
    120000,
  );
  kat(
    C,
    "cron-previous-execution-calculator",
    "brute-force matcher",
    async () => {
      for (const e of EXPRS.slice(0, 6))
        expect((await T("cron-previous-execution-calculator", { input: e })).split("Previous run:")[1], e).toContain(runs([e], 1, -1)[0]);
    },
    120000,
  );
  kat(C, "cron-time-until-next-execution", "brute-force matcher", async () => {
    const out = await T("cron-time-until-next-execution", { input: "*/20 9 * * 1-5" });
    expect(out).toContain(runs(["*/20 9 * * 1-5"], 1)[0]);
    expect(out).toContain("21 h");
  });
  kat(C, "cron-time-since-last-scheduled-execution", "brute-force matcher", async () => {
    const out = await T("cron-time-since-last-scheduled-execution", { input: "*/20 9 * * 1-5" });
    expect(out).toContain(runs(["*/20 9 * * 1-5"], 1, -1)[0]);
    expect(out).toContain("2 h 20 min");
  });
  const E5 = "*/20 9 * * 1-5";
  const count = (from: number, ms: number) => {
    const f = matcher(E5);
    let n = 0;
    for (let t = from + 60000; t <= from + ms; t += 60000) if (f(t)) n += 1;
    return n;
  };
  for (const [slug, days, word] of [
    ["cron-executions-per-day-calculator", 1, "day"],
    ["cron-executions-per-week-calculator", 7, "week"],
    ["cron-executions-per-month-calculator", 30, "30 days"],
    ["cron-executions-per-year-calculator", 365, "365 days"],
  ] as const)
    kat(C, slug, "brute-force count", async () => {
      const out = await T(slug, { input: E5 });
      expect(out).toMatch(new RegExp(`Runs in the next ${word} \\([^)]*\\): ${count(T0, days * 86400000)}\\n`));
      expect(out).toContain(`Per year (exact): ${count(T0, 365 * 86400000)}`);
    });
  kat(C, "cron-executions-per-hour-calculator", "brute-force count", async () => {
    expect(await T("cron-executions-per-hour-calculator", { input: "*/7 * * * *" })).toMatch(
      new RegExp(`Runs in the next hour \\([^)]*\\): 9\\n`),
    );
  });
  for (const [slug, want] of [
    ["cron-minimum-execution-interval-calculator", "20 min"],
    ["cron-maximum-execution-interval-calculator", "2 d 23 h 20 min"],
  ] as const)
    kat(C, slug, "hand-computed gaps", async () => expect(await T(slug, { input: E5 })).toContain(want));
});

/** Generator output: "Cron expression (X):" block then "Next runs (UTC):". */
const exprLines = (s: string) =>
  s
    .split(/\n\s*\n/)[0]
    .split("\n")
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => /^[\d*]/.test(l));
describe("generators: expression matches the intent and the listed runs match the expression", () => {
  const G: [string, Record<string, unknown>, string[]][] = [
    ["every-minute-cron-generator", {}, ["* * * * *"]],
    ["every-5-minutes-cron-generator", {}, ["*/5 * * * *"]],
    ["every-10-minutes-cron-generator", {}, ["*/10 * * * *"]],
    ["every-15-minutes-cron-generator", {}, ["*/15 * * * *"]],
    ["every-30-minutes-cron-generator", {}, ["*/30 * * * *"]],
    ["hourly-cron-generator", {}, ["0 * * * *"]],
    ["every-n-hours-cron-generator", {}, ["0 */6 * * *"]],
    ["daily-cron-generator", {}, ["0 9 * * *"]],
    ["twice-daily-cron-generator", {}, ["0 8,20 * * *"]],
    ["weekly-cron-generator", {}, ["0 9 * * 1"]],
    ["monthly-cron-generator", {}, ["0 9 1 * *"]],
    ["yearly-cron-generator", {}, ["0 9 1 1 *"]],
    ["weekday-cron-generator", {}, ["0 9 * * 1-5"]],
    ["weekend-cron-generator", {}, ["0 3 * * 0,6"]], // not "*/6": Spring would read that as Monday and Sunday
    ["quarterly-cron-generator", {}, ["0 6 1 */3 *"]],
    ["midnight-cron-generator", {}, ["0 0 * * *"]],
    ["noon-cron-generator", {}, ["0 12 * * *"]],
    ["specific-time-cron-generator", {}, ["45 17 * * *"]],
    ["specific-day-of-month-cron-generator", {}, ["0 8 5,20 * *"]],
    ["first-day-of-month-cron-generator", {}, ["0 0 1 * *"]],
    ["multiple-daily-times-cron-generator", {}, ["0 6 * * *", "30 12 * * *", "45 18 * * *"]],
    ["custom-interval-schedule-generator", {}, ["*/7 * * * *"]],
  ];
  const five = { minute: "*/20", hour: "9", dom: "*", month: "*", days: "mon-fri" };
  for (const slug of [
    "cron-expression-generator",
    "standard-5-field-cron-generator",
    "unix-cron-generator",
    "kubernetes-cronjob-expression-generator",
    "github-actions-cron-generator",
    "gitlab-ci-cron-generator",
    "google-cloud-scheduler-cron-generator",
  ])
    G.push([slug, five, ["*/20 9 * * 1-5"]]);
  for (const [slug, opts, want] of G)
    kat(
      C,
      slug,
      "brute-force matcher",
      async () => {
        const out = await T(slug, opts);
        expect(
          exprLines(out).map((e) => e.replace(/mon-fri/i, "1-5")),
          out.slice(0, 200),
        ).toEqual(want);
        expect(listed(out, /Next runs \(UTC\):\n/)).toEqual(runs(want, 5));
      },
      120000,
    );
});

describe("explain and validate", () => {
  const VALID = EXPRS;
  const INVALID = [
    "60 * * * *",
    "* 24 * * *",
    "* * 0 * *",
    "* * 32 * *",
    "* * * 13 *",
    "* * * * 8",
    "* * * *",
    "*/0 * * * *",
    "5-1 * * * *",
    "a * * * *",
    "",
  ];
  for (const slug of ["cron-expression-validator", "standard-cron-validator", "kubernetes-cron-validator"])
    kat(
      C,
      slug,
      "hand accept/reject table",
      async () => {
        // robfig/cron (Kubernetes) allows day of week 0-6 only.
        for (const e of VALID.filter((x) => !(slug.startsWith("kubernetes") && x.endsWith(" 7"))))
          expect(await T(slug, { input: e }), e).toMatch(/Result: VALID/);
        for (const e of INVALID) expect(await T(slug, { input: e }), e).not.toMatch(/Result: VALID/);
      },
      120000,
    );
  for (const [slug, good, bad] of [
    [
      "quartz-cron-validator",
      ["0 15 10 ? * 6#3", "0 0 12 L * ?", "0 0 12 * * ? 2030", "0/5 * * * * ?"],
      ["0 0 12 * * *", "0 0 12 * *", "0 60 * ? * *", "0 0 24 ? * *", "0 0 0 ? * 8"],
    ],
    ["spring-cron-validator", ["0 0 9 * * MON-FRI", "*/10 * * * * *"], ["0 9 * * *", "60 0 0 * * *", "0 0 25 * * *"]],
    ["aws-eventbridge-cron-validator", ["0 10 * * ? *", "cron(15 12 ? * MON-FRI 2030)"], ["0 10 * * * *", "0 10 * * ?", "0 25 * * ? *"]],
    ["azure-ncrontab-validator", ["0 */5 * * * *", "30 0 9 * * 1-5"], ["*/5 * * * *", "60 * * * * *"]],
  ] as const)
    kat(C, slug, "vendor cron reference accept/reject", async () => {
      for (const e of good) expect(await T(slug, { input: e }), e).toMatch(/Result: VALID/);
      for (const e of bad) expect(await T(slug, { input: e }), e).toMatch(/Result: INVALID/);
      if (slug === "aws-eventbridge-cron-validator") expect(await T(slug, { input: "0 10 * * ?" })).toMatch(/year field/i);
    });
  kat(C, "bulk-cron-expression-validator", "hand counts", async () => {
    expect(await T("bulk-cron-expression-validator", { input: "*/5 * * * *\n61 * * * *\n@daily\nnope" })).toMatch(
      /4 lines: 2 valid, 2 invalid/,
    );
  });
  const MEANING: [string, string][] = [
    ["* * * * *", "Every minute"],
    ["*/5 * * * *", "Every 5 minutes"],
    ["0 9 * * 1-5", "At 09:00, on Monday through Friday"],
    ["30 2 1 * *", "At 02:30, on day 1 of the month"],
    ["0 0 1 1 *", "At 00:00, on day 1 of the month, in January"],
    ["0 8,20 * * *", "At 08:00 and 20:00"],
  ];
  for (const slug of [
    "cron-expression-explainer",
    "cron-to-human-readable-text",
    "cron-expression-decoder",
    "bulk-cron-expression-explainer",
  ])
    kat(C, slug, "hand-written meanings", async () => {
      for (const [e, m] of MEANING) expect(await T(slug, { input: e }), e).toContain(m);
    });
  kat(C, "cron-expression-compatibility-checker", "hand dialect forms", async () => {
    const out = await T("cron-expression-compatibility-checker", { input: "*/20 9 * * 1-5" });
    for (const line of [
      "6-field cron: 0 */20 9 * * 1-5",
      "Quartz: 0 */20 9 ? * 2-6",
      "Spring: 0 */20 9 * * 1-5",
      "AWS EventBridge: cron(*/20 9 ? * 2-6 *)",
    ])
      expect(out).toContain(line);
  });
  kat(C, "cron-impossible-schedule-detector", "calendar", async () => {
    expect(await T("cron-impossible-schedule-detector", { input: "0 0 30 2 *" })).toMatch(/impossible|never/i);
    expect(await T("cron-impossible-schedule-detector", { input: "0 0 29 2 *" })).toContain("2028-02-29");
  });
});
