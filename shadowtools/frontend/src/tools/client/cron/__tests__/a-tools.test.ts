/* Agent A: tool level checks beyond the samples: natural language, conversion round trips, systemd/RRULE, time zone tools, hostile input. */
import { describe, expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { nlToCron } from "../core/a-nl";
import { fromRRule, toOnCalendar, toRRule, toSchtasks, verifyExprs } from "../core/a-conv";
import { DIALECT_IDS } from "../core/cron-dialects";
import { convertCron } from "../core/cron-format";
import { parseCron, parseOnCalendar } from "../core/cron-parse";
import { scheduleTools } from "../tools/schedules";
import { parsingTools } from "../tools/parsing";
import { validationTools } from "../tools/validation";
import { calculatorTools } from "../tools/calculators";
import { timezoneTools } from "../tools/timezones";
import { generatorTools } from "../tools/generators";
import { conversionTools } from "../tools/conversion";
import type { CronTool } from "../core/spec";
import { withFrozenNow } from "../core/clock";

const ALL: Record<string, CronTool> = {
  ...scheduleTools,
  ...parsingTools,
  ...validationTools,
  ...calculatorTools,
  ...timezoneTools,
  ...generatorTools,
  ...conversionTools,
};
const run = async (slug: string, input: string, options: Record<string, unknown> = {}) => {
  const r = await withFrozenNow(() => ALL[slug].run(new Opts({ from: "2026-01-15 12:00", ...options }), input));
  return typeof r === "object" && r !== null && "text" in r ? String((r as { text: string }).text) : String(r);
};

describe("A tool inventory", () => {
  it("has 180 tools across the seven groups", () => {
    expect(Object.keys(ALL).length).toBe(180);
  });
});

describe("A natural language grammar", () => {
  const cases: [string, string][] = [
    ["every weekday at 9:30am", "30 9 * * 1,2,3,4,5"],
    ["every 5 minutes", "*/5 * * * *"],
    ["every minute", "* * * * *"],
    ["hourly", "0 * * * *"],
    ["daily at 14:30", "30 14 * * *"],
    ["every monday at 8am", "0 8 * * 1"],
    ["on weekends at 10pm", "0 22 * * 0,6"],
    ["every 2 hours", "0 */2 * * *"],
    ["on the 1st and 15th at noon", "0 12 1,15 * *"],
    ["at midnight on the 1st of january", "0 0 1 1 *"],
    ["every 15 minutes between 9am and 5pm on weekdays", "*/15 9-17 * * 1,2,3,4,5"],
  ];
  for (const [phrase, line] of cases) it(phrase, () => expect(nlToCron(phrase)).toMatchObject({ ok: true, line }));
  it("last day uses Quartz", () =>
    expect(nlToCron("last day of the month at 23:00")).toMatchObject({ ok: true, dialect: "quartz", line: "0 0 23 L * ?" }));
  it("seconds use 6 fields", () => expect(nlToCron("every 30 seconds")).toMatchObject({ ok: true, dialect: "cron6" }));
  it("refuses what it cannot read", () => {
    for (const bad of ["", "make me a sandwich", "every 99 minutes", "at 25:00", "x".repeat(600)])
      expect(nlToCron(bad).ok, bad).toBe(false);
  });
  it("refuses times with different minutes", () => expect(nlToCron("at 8:15am and 6:45pm").ok).toBe(false));
  it("is deterministic and total on random garbage", () => {
    for (let i = 0; i < 300; i += 1) {
      const s = Array.from({ length: 1 + (i % 40) }, (_, k) => String.fromCharCode(32 + ((i * 31 + k * 17) % 95))).join("");
      expect(() => nlToCron(s)).not.toThrow();
    }
  });
});

const SOURCES = [
  "0 9 * * 1-5",
  "*/15 9-17 * * *",
  "0 0 1 */3 *",
  "30 2 1,15 * *",
  "0 0 * * 0",
  "5,35 */6 * * 1,3,5",
  "0 0 13 * 5",
  "0 12 29 2 *",
];
describe("A conversions are verified, never silently different", () => {
  for (const src of SOURCES)
    for (const target of DIALECT_IDS) {
      it(`${src} -> ${target}`, () => {
        const c = parseCron(src, "unix").cron!;
        const r = convertCron(c, target);
        if (!r.ok) {
          expect(r.error?.[0].length).toBeGreaterThan(10);
          return;
        }
        const v = verifyExprs(c, r.expressions, target, undefined, Date.UTC(2026, 0, 15, 12), 40);
        expect(v.status, `${r.expressions.join(" | ")}`).toBe("same");
      });
    }
});

describe("A systemd, RRULE and Windows conversions", () => {
  for (const src of SOURCES.filter((s) => s !== "0 12 29 2 *")) {
    it(`systemd round trip ${src}`, () => {
      const c = parseCron(src, "unix").cron!;
      const sd = toOnCalendar(c, null);
      expect(sd.ok).toBe(true);
      if (sd.ok)
        expect(
          verifyExprs(c, sd.lines, "systemd", (e) => parseOnCalendar(e).cron ?? null, Date.UTC(2026, 0, 15, 12), 40).status,
          sd.lines.join(" | "),
        ).toBe("same");
    });
  }
  it("OR rule becomes two systemd lines", () => {
    const sd = toOnCalendar(parseCron("0 0 13 * 5", "unix").cron!, null);
    expect(sd.ok && sd.lines.length).toBe(2);
  });
  it("Quartz last day maps to ~01 and W is refused", () => {
    const l = toOnCalendar(parseCron("0 0 12 L * ?", "quartz").cron!, null);
    expect(l.ok && l.lines[0]).toContain("~01");
    expect(toOnCalendar(parseCron("0 0 12 15W * ?", "quartz").cron!, null).ok).toBe(false);
  });
  it("RRULE round trips simple schedules", () => {
    for (const src of ["30 9 * * 1-5", "0 0 * * *", "0 6 1,15 * *", "15 */2 * * *", "*/10 * * * *"]) {
      const r = toRRule(parseCron(src, "unix").cron!);
      expect(r.ok, src).toBe(true);
      if (!r.ok) continue;
      const back = fromRRule(`DTSTART:20260115T000000\nRRULE:${r.rules[0]}`);
      expect(back.ok, r.rules[0]).toBe(true);
      if (back.ok) {
        const a = parseCron(src, "unix").cron!;
        const b = parseCron(back.line, back.dialect).cron!;
        expect(
          verifyExprs(a, [back.line], back.dialect, undefined, Date.UTC(2026, 0, 15, 12), 30).status,
          `${src} -> ${r.rules[0]} -> ${back.line}`,
        ).toBe("same");
        void b;
      }
    }
  });
  it("RRULE refuses what cron cannot say", () => {
    for (const bad of [
      "RRULE:FREQ=DAILY;INTERVAL=2",
      "RRULE:FREQ=MINUTELY;INTERVAL=7",
      "RRULE:FREQ=MONTHLY;BYSETPOS=-1;BYDAY=MO,TU",
      "no rule here",
      "RRULE:FREQ=SECONDLY",
    ])
      expect(fromRRule(bad).ok, bad).toBe(false);
  });
  it("schtasks shapes", () => {
    const c = (s: string) => toSchtasks(parseCron(s, "unix").cron!, "T", "x.bat");
    expect(c("*/15 * * * *")).toMatchObject({ ok: true });
    expect(c("30 8 * * 1-5")).toMatchObject({ ok: true });
    expect(c("0 0 13 * 5").ok).toBe(false);
    expect(toSchtasks(parseCron("0 0 12 L * ?", "quartz").cron!, "T", "x").ok).toBe(false);
  });
});

describe("A tools in use", () => {
  it("5 to 6 field adds seconds and 6 to 5 refuses non-zero seconds", async () => {
    expect(await run("5-field-to-6-field-cron-converter", "30 8 * * 1-5")).toContain("0 30 8 * * 1-5");
    expect(await run("6-field-to-5-field-cron-converter", "*/10 * * * * *", { dialect: "cron6" })).toContain("CANNOT CONVERT");
  });
  it("7 to 6 refuses a restricted year unless allowed", async () => {
    expect(await run("7-field-to-6-field-cron-converter", "0 0 12 1 1 ? 2030")).toContain("CANNOT CONVERT");
    expect(await run("7-field-to-6-field-cron-converter", "0 0 12 1 1 ? 2030", { dropYear: true })).toContain("0 0 12 1 1 ?");
  });
  it("Quartz to Unix refuses L", async () => expect(await run("quartz-cron-to-unix-cron", "0 0 12 L * ?")).toContain("CANNOT CONVERT"));
  it("Unix OR rule to Quartz gives two expressions", async () =>
    expect(await run("unix-cron-to-quartz-cron", "0 0 13 * 5")).toMatch(/Use all of these lines/));
  it("UTC to Cambodia adds seven hours", async () =>
    expect(await run("cron-utc-to-cambodia-time-converter", "0 2 * * *")).toContain("0 9 * * *"));
  it("Cambodia to UTC across midnight changes the day", async () =>
    expect(await run("cron-cambodia-time-to-utc-converter", "0 5 * * 1")).toContain("0 22 * * 0"));
  it("London to UTC shows both offsets", async () => {
    const t = await run("cron-local-time-to-utc-converter", "30 6 * * *", { fromZone: "Europe/London" });
    expect(t).toContain("30 6 * * *");
    expect(t).toContain("30 5 * * *");
  });
  it("DST analyser finds the New York gap", async () => {
    const t = await run("cron-missing-local-time-detector", "30 2 * * *", { timezone: "America/New_York", year: 2026 });
    expect(t).toContain("2026-03-08");
    expect(t).toContain("1 scheduled time");
  });
  it("fold detector finds the autumn overlap", async () =>
    expect(await run("cron-ambiguous-local-time-detector", "30 1 * * *", { timezone: "America/New_York", year: 2026 })).toContain(
      "2026-11-01",
    ));
  it("zone validator rejects abbreviations", async () =>
    expect(await run("cron-time-zone-validator", "EST\nAsia/Phnom_Penh\nNo/Where")).toMatch(/2 invalid/));
  it("next execution of 30 Feb is none", async () => expect(await run("cron-next-execution-calculator", "0 0 30 2 *")).toContain("No run"));
  it("executions per year counts leap days", async () =>
    expect(await run("cron-executions-per-year-calculator", "0 0 29 2 *", { from: "2027-03-01 00:00" })).toContain(
      "Runs in the next 365 days",
    ));
  it("executions per day of */15 is 96", async () =>
    expect(await run("cron-executions-per-day-calculator", "*/15 * * * *")).toContain("96"));
  it("missed schedule uses the Kubernetes 100 rule", async () => {
    const t = await run("cron-missed-schedule-calculator", "* * * * *", { dialect: "k8s", lastRun: "2026-01-14 12:00" });
    expect(t).toContain("too many missed start times");
  });
  it("runtime overlap detects an overlap", async () =>
    expect(await run("cron-job-runtime-overlap-calculator", "*/5 * * * *", { runtimeMinutes: 7 })).toContain("Overlap"));
  it("duplicate detector groups equivalents", async () =>
    expect(await run("cron-duplicate-schedule-detector", "0 0 * * 0\n@weekly\n0 0 * * SUN")).toContain("1 duplicate group"));
  it("expression comparison says same and different", async () => {
    expect(await run("cron-expression-comparison", "0 0 * * 0\n@weekly")).toContain("Same schedule");
    expect(await run("cron-expression-comparison", "0 0 * * 0\n0 1 * * 0")).toContain("Different schedules");
  });
  it("validators accept and reject", async () => {
    expect(await run("quartz-cron-validator", "0 15 10 ? * 6#3")).toContain("VALID");
    expect(await run("quartz-cron-validator", "0 15 10 * * MON")).toContain("INVALID");
    expect(await run("github-actions-cron-validator", "@daily")).toContain("INVALID");
  });
  it("generators write real snippets", async () => {
    expect(
      await run("spring-boot-cron-generator", "", { minute: "30", hour: "8", days: "mon-fri", timezone: "Asia/Phnom_Penh" }),
    ).toContain('@Scheduled(cron = "0 30 8 * * 1-5", zone = "Asia/Phnom_Penh")');
    expect(await run("github-actions-cron-generator", "", { minute: "0", hour: "8", days: "*", timezone: "Asia/Phnom_Penh" })).toContain(
      '- cron: "0 1 * * *"',
    );
    expect(
      await run("kubernetes-cronjob-expression-generator", "", { minute: "0", hour: "1", days: "*", timezone: "Asia/Phnom_Penh" }),
    ).toContain('timeZone: "Asia/Phnom_Penh"');
  });
  it("wordpress generator uses intervals", async () =>
    expect(await run("wordpress-cron-schedule-generator", "", { every: 15, unit: "minutes" })).toContain("'interval' => 900"));
  it("bulk validator counts", async () =>
    expect(await run("bulk-cron-expression-validator", "*/5 * * * *\n61 * * * *\n@daily")).toContain("2 valid, 1 invalid"));
});

describe("A hostile input never crashes a tool", () => {
  const evil = [
    "x".repeat(1_000_000),
    "*/0 * * * *",
    "0 0 * * *\0",
    "\uD800 * * * *",
    Array.from({ length: 5000 }, (_, i) => i % 60).join(",") + " * * * *",
    "0 0 * * * 9999",
    "60 25 32 13 8",
    "@reboot",
    "rate(0 minutes)",
    "9999-99-99",
    "a\nb\nc\n".repeat(1000),
    "0 0 29 2 * 9999",
  ];
  for (const [slug, tool] of Object.entries(ALL)) {
    if (!tool.input) continue;
    it(slug, async () => {
      for (const e of evil) {
        try {
          const r = await withFrozenNow(() => tool.run(new Opts({ from: "2026-01-15 12:00" }), e));
          expect(String(JSON.stringify(r)).length).toBeGreaterThan(0);
        } catch (err) {
          expect((err as Error).name, `${slug}: ${String(err).slice(0, 120)}`).toBe("ClientToolError");
        }
      }
    });
  }
});
