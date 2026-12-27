/* Agent A: the shared cron engine against published vectors (man 5 crontab, Quartz CronTrigger tutorial, EventBridge, Kubernetes, NCRONTAB docs),
 * daylight saving rules and hostile input. */
import { describe, expect, it } from "vitest";
import { parseCron, parseOnCalendar, detectDialect } from "../core/cron-parse";
import { nextRuns, prevRuns } from "../core/cron-next";
import { explainCron } from "../core/cron-explain";
import { convertCron } from "../core/cron-format";
import { getZone } from "../core/cron-zone";
import type { DialectId } from "../core/cron-dialects";

const at = (s: string) => Date.parse(s);
const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");
function runs(
  expr: string,
  dialect: DialectId | "auto",
  from: string,
  n: number,
  zone?: string,
  dst?: { gap: "skip" | "shift" | "after"; fold: "first" | "both" | "once" },
) {
  const p = parseCron(expr, dialect);
  expect(
    p.issues.filter((i) => i.severity === "error"),
    expr,
  ).toEqual([]);
  return nextRuns(p.cron!, at(from), n, { zone, dst }).map((r) => iso(r.utc));
}

describe("man 5 crontab examples (Vixie)", () => {
  const from = "2026-01-15T12:00:00Z";
  it("fixed times", () => {
    expect(runs("5 0 * * *", "unix", from, 2)).toEqual(["2026-01-16T00:05:00Z", "2026-01-17T00:05:00Z"]);
    expect(runs("15 14 1 * *", "unix", from, 2)).toEqual(["2026-02-01T14:15:00Z", "2026-03-01T14:15:00Z"]);
    expect(runs("0 22 * * 1-5", "unix", from, 3)).toEqual(["2026-01-15T22:00:00Z", "2026-01-16T22:00:00Z", "2026-01-19T22:00:00Z"]);
    expect(runs("23 0-23/2 * * *", "unix", from, 3)).toEqual(["2026-01-15T12:23:00Z", "2026-01-15T14:23:00Z", "2026-01-15T16:23:00Z"]);
    expect(runs("5 4 * * sun", "unix", from, 2)).toEqual(["2026-01-18T04:05:00Z", "2026-01-25T04:05:00Z"]);
  });
  it("macros", () => {
    expect(runs("@hourly", "unix", from, 2)).toEqual(["2026-01-15T13:00:00Z", "2026-01-15T14:00:00Z"]);
    expect(runs("@daily", "unix", from, 1)).toEqual(["2026-01-16T00:00:00Z"]);
    expect(runs("@weekly", "unix", from, 1)).toEqual(["2026-01-18T00:00:00Z"]);
    expect(runs("@monthly", "unix", from, 1)).toEqual(["2026-02-01T00:00:00Z"]);
    expect(runs("@yearly", "unix", from, 1)).toEqual(["2027-01-01T00:00:00Z"]);
    expect(runs("@annually", "unix", from, 1)).toEqual(["2027-01-01T00:00:00Z"]);
    expect(runs("@midnight", "unix", from, 1)).toEqual(["2026-01-16T00:00:00Z"]);
    expect(parseCron("@reboot", "unix").kind).toBe("reboot");
  });
  it("day-of-month OR day-of-week when both are restricted", () => {
    // 2026-02-13 is a Friday; the 13th OR any Friday
    const r = runs("0 0 13 * 5", "unix", "2026-02-01T00:00:00Z", 6);
    expect(r).toEqual([
      "2026-02-06T00:00:00Z",
      "2026-02-13T00:00:00Z",
      "2026-02-20T00:00:00Z",
      "2026-02-27T00:00:00Z",
      "2026-03-06T00:00:00Z",
      "2026-03-13T00:00:00Z",
    ]);
  });
  it("a star in either day field makes it AND", () => {
    const r = runs("0 0 */2 * 5", "unix", "2026-02-01T00:00:00Z", 3);
    // Fridays that are also odd days of the month (1,3,5,...): Feb 2026 Fridays are 6,13,20,27 -> 13, 27; March 13, 27
    expect(r).toEqual(["2026-02-13T00:00:00Z", "2026-02-27T00:00:00Z", "2026-03-13T00:00:00Z"]);
  });
  it("skips short months and handles leap years", () => {
    expect(runs("0 0 31 * *", "unix", "2026-01-15T00:00:00Z", 4)).toEqual([
      "2026-01-31T00:00:00Z",
      "2026-03-31T00:00:00Z",
      "2026-05-31T00:00:00Z",
      "2026-07-31T00:00:00Z",
    ]);
    expect(runs("0 0 29 2 *", "unix", "2026-01-01T00:00:00Z", 2)).toEqual(["2028-02-29T00:00:00Z", "2032-02-29T00:00:00Z"]);
    expect(runs("0 0 30 2 *", "unix", "2026-01-01T00:00:00Z", 1)).toEqual([]);
    expect(runs("0 0 1,15 * *", "unix", "2026-01-15T12:00:00Z", 3)).toEqual([
      "2026-02-01T00:00:00Z",
      "2026-02-15T00:00:00Z",
      "2026-03-01T00:00:00Z",
    ]);
  });
  it("previous runs", () => {
    const p = parseCron("0 9 * * 1-5", "unix").cron!;
    expect(prevRuns(p, at("2026-01-19T08:00:00Z"), 3).map((r) => iso(r.utc))).toEqual([
      "2026-01-16T09:00:00Z",
      "2026-01-15T09:00:00Z",
      "2026-01-14T09:00:00Z",
    ]);
  });
});

describe("Quartz CronTrigger tutorial", () => {
  const from = "2026-01-15T12:00:00Z";
  const q = (e: string, n = 2) => runs(e, "quartz", from, n);
  it("examples parse and run", () => {
    expect(q("0 0 12 * * ?", 2)).toEqual(["2026-01-16T12:00:00Z", "2026-01-17T12:00:00Z"]);
    expect(q("0 15 10 ? * *", 1)).toEqual(["2026-01-16T10:15:00Z"]);
    expect(q("0 15 10 * * ?", 1)).toEqual(["2026-01-16T10:15:00Z"]);
    expect(q("0 15 10 * * ? 2027", 1)).toEqual(["2027-01-01T10:15:00Z"]);
    expect(q("0 * 14 * * ?", 2)).toEqual(["2026-01-15T14:00:00Z", "2026-01-15T14:01:00Z"]);
    expect(q("0 0/5 14 * * ?", 3)).toEqual(["2026-01-15T14:00:00Z", "2026-01-15T14:05:00Z", "2026-01-15T14:10:00Z"]);
    expect(q("0 0/5 14,18 * * ?", 1)).toEqual(["2026-01-15T14:00:00Z"]);
    expect(q("0 0-5 14 * * ?", 2)).toEqual(["2026-01-15T14:00:00Z", "2026-01-15T14:01:00Z"]);
    expect(q("0 10,44 14 ? 3 WED", 2)).toEqual(["2026-03-04T14:10:00Z", "2026-03-04T14:44:00Z"]);
    expect(q("0 15 10 ? * MON-FRI", 2)).toEqual(["2026-01-16T10:15:00Z", "2026-01-19T10:15:00Z"]);
    expect(q("0 15 10 15 * ?", 2)).toEqual(["2026-02-15T10:15:00Z", "2026-03-15T10:15:00Z"]);
    expect(q("0 15 10 L * ?", 2)).toEqual(["2026-01-31T10:15:00Z", "2026-02-28T10:15:00Z"]);
    expect(q("0 15 10 L-2 * ?", 2)).toEqual(["2026-01-29T10:15:00Z", "2026-02-26T10:15:00Z"]);
    expect(q("0 15 10 ? * 6L", 2)).toEqual(["2026-01-30T10:15:00Z", "2026-02-27T10:15:00Z"]);
    expect(q("0 15 10 ? * 6L 2026-2027", 1)).toEqual(["2026-01-30T10:15:00Z"]);
    expect(q("0 15 10 ? * 6#3", 2)).toEqual(["2026-01-16T10:15:00Z", "2026-02-20T10:15:00Z"]);
    expect(q("0 0 12 1/5 * ?", 3)).toEqual(["2026-01-16T12:00:00Z", "2026-01-21T12:00:00Z", "2026-01-26T12:00:00Z"]);
    expect(q("0 11 11 11 11 ?", 1)).toEqual(["2026-11-11T11:11:00Z"]);
    expect(q("0 0 12 15W * ?", 2)).toEqual(["2026-02-16T12:00:00Z", "2026-03-16T12:00:00Z"]);
    expect(q("0 0 12 LW * ?", 2)).toEqual(["2026-01-30T12:00:00Z", "2026-02-27T12:00:00Z"]);
  });
  it("Quartz numbering: 1 is Sunday, SUN-SAT names agree", () => {
    expect(q("0 0 0 ? * 1", 1)).toEqual(runs("0 0 0 ? * SUN", "quartz", from, 1));
    expect(q("0 0 0 ? * 1", 1)).toEqual(["2026-01-18T00:00:00Z"]);
  });
  it("requires exactly one ? in the day fields", () => {
    expect(parseCron("0 0 12 * * *", "quartz").ok).toBe(false);
    expect(parseCron("0 0 12 ? * ?", "quartz").ok).toBe(false);
    expect(parseCron("0 0 12 1 * MON", "quartz").ok).toBe(false);
  });
  it("wraps reversed ranges in Quartz only", () => {
    expect(runs("0 0 22-1 * * ?", "quartz", from, 4)).toEqual([
      "2026-01-15T22:00:00Z",
      "2026-01-15T23:00:00Z",
      "2026-01-16T00:00:00Z",
      "2026-01-16T01:00:00Z",
    ]);
    expect(parseCron("0 22-1 * * *", "unix").ok).toBe(false);
  });
});

describe("Spring, Kubernetes, GitHub, EventBridge, Azure, Jenkins, systemd", () => {
  const from = "2026-01-15T12:00:00Z";
  it("Spring 6 fields use AND for both day fields and 0/7 Sunday", () => {
    expect(runs("0 0 9 * * MON-FRI", "spring", from, 2)).toEqual(["2026-01-16T09:00:00Z", "2026-01-19T09:00:00Z"]);
    expect(runs("0 0 0 13 * 5", "spring", "2026-01-01T00:00:00Z", 3)).toEqual([
      "2026-02-13T00:00:00Z",
      "2026-03-13T00:00:00Z",
      "2026-11-13T00:00:00Z",
    ]);
    expect(runs("0 0 0 * * 7", "spring", from, 1)).toEqual(runs("0 0 0 * * 0", "spring", from, 1));
    expect(runs("*/10 * * * * *", "spring", from, 2)).toEqual(["2026-01-15T12:00:10Z", "2026-01-15T12:00:20Z"]);
    expect(runs("0 0 0 ? * 5#3", "spring", from, 1)).toEqual(["2026-01-16T00:00:00Z"]);
  });
  it("Kubernetes five fields, no 7 for Sunday, macros", () => {
    expect(runs("*/5 * * * *", "k8s", from, 2)).toEqual(["2026-01-15T12:05:00Z", "2026-01-15T12:10:00Z"]);
    expect(parseCron("0 0 * * 7", "k8s").ok).toBe(false);
    expect(runs("@hourly", "k8s", from, 1)).toEqual(["2026-01-15T13:00:00Z"]);
    expect(parseCron("CRON_TZ=Asia/Phnom_Penh 0 9 * * *", "k8s").issues.some((i) => i.code === "tzPrefix")).toBe(true);
  });
  it("GitHub rejects macros and 7", () => {
    expect(parseCron("@daily", "github").ok).toBe(false);
    expect(parseCron("0 0 * * 7", "github").ok).toBe(false);
    expect(runs("30 5,17 * * *", "github", from, 2)).toEqual(["2026-01-15T17:30:00Z", "2026-01-16T05:30:00Z"]);
  });
  it("EventBridge cron, rate and at", () => {
    expect(runs("cron(0 18 ? * MON-FRI *)", "auto", from, 2)).toEqual(["2026-01-15T18:00:00Z", "2026-01-16T18:00:00Z"]);
    expect(runs("cron(0 8 1 * ? *)", "auto", from, 1)).toEqual(["2026-02-01T08:00:00Z"]);
    expect(runs("cron(0/15 * * * ? *)", "auto", from, 2)).toEqual(["2026-01-15T12:15:00Z", "2026-01-15T12:30:00Z"]);
    expect(runs("cron(0 9 ? * 2#1 *)", "auto", from, 1)).toEqual(["2026-02-02T09:00:00Z"]);
    expect(runs("cron(15 10 ? * 6L 2026-2027)", "auto", from, 1)).toEqual(["2026-01-30T10:15:00Z"]);
    expect(parseCron("rate(5 minutes)", "auto").rateMs).toBe(300_000);
    expect(parseCron("rate(1 hour)", "auto").rateMs).toBe(3_600_000);
    expect(parseCron("rate(1 hours)", "auto").ok).toBe(false);
    expect(parseCron("rate(5 minute)", "auto").ok).toBe(false);
    expect(parseCron("rate(0 minutes)", "auto").ok).toBe(false);
    expect(parseCron("at(2026-03-01T09:30:00)", "auto").at).toBe("2026-03-01T09:30:00");
    expect(parseCron("at(2026-02-30T09:30:00)", "auto").ok).toBe(false);
    expect(parseCron("cron(0 18 * * * *)", "auto").ok).toBe(false);
  });
  it("Azure NCRONTAB", () => {
    expect(runs("0 */5 * * * *", "azure", from, 2)).toEqual(["2026-01-15T12:05:00Z", "2026-01-15T12:10:00Z"]);
    expect(runs("0 30 9 * * 1-5", "azure", from, 1)).toEqual(["2026-01-16T09:30:00Z"]);
    expect(runs("0 0 */6 * * *", "azure", from, 1)).toEqual(["2026-01-15T18:00:00Z"]);
    expect(parseCron("0 0 * * *", "azure").ok).toBe(false);
  });
  it("Jenkins H is stable and inside its range", () => {
    const a = parseCron("H H(0-7) * * *", "jenkins", { seed: "job-a" });
    const b = parseCron("H H(0-7) * * *", "jenkins", { seed: "job-a" });
    expect(a.ok).toBe(true);
    expect(a.cron!.fields.minute.values).toEqual(b.cron!.fields.minute.values);
    expect(a.cron!.fields.hour.values[0]).toBeLessThanOrEqual(7);
    const s = parseCron("H/15 * * * *", "jenkins", { seed: "x" }).cron!.fields.minute.values;
    expect(s).toHaveLength(4);
    expect(parseCron("H * * * *", "unix").ok).toBe(false);
  });
  it("systemd OnCalendar", () => {
    const p = parseOnCalendar("Mon..Fri *-*-* 09:30:00");
    expect(p.ok).toBe(true);
    expect(nextRuns(p.cron!, at(from), 2).map((r) => iso(r.utc))).toEqual(["2026-01-16T09:30:00Z", "2026-01-19T09:30:00Z"]);
    expect(parseOnCalendar("daily").ok).toBe(true);
    expect(nextRuns(parseOnCalendar("*-*~01 00:00:00").cron!, at(from), 2).map((r) => iso(r.utc))).toEqual([
      "2026-01-31T00:00:00Z",
      "2026-02-28T00:00:00Z",
    ]);
    expect(nextRuns(parseOnCalendar("*:0/15").cron!, at(from), 2).map((r) => iso(r.utc))).toEqual([
      "2026-01-15T12:15:00Z",
      "2026-01-15T12:30:00Z",
    ]);
    expect(parseOnCalendar("garbage here").ok).toBe(false);
  });
  it("detects dialects", () => {
    expect(detectDialect("cron(0 1 * * ? *)").best).toBe("eventbridge");
    expect(detectDialect("0 0 12 * * ? 2030").best).toBe("quartz");
    expect(detectDialect("H/5 * * * *").best).toBe("jenkins");
    expect(detectDialect("0 0 12 * * ?").best).toBe("quartz");
    expect(detectDialect("*/5 * * * *").best).toBe("unix");
  });
});

describe("time zones, daylight saving and brute-force cross check", () => {
  it("America/New_York spring gap and fall fold follow the policy", () => {
    const gap = (dst: "skip" | "shift" | "after") =>
      runs("30 2 * * *", "unix", "2026-03-07T00:00:00Z", 3, "America/New_York", { gap: dst, fold: "first" });
    expect(gap("after")).toEqual(["2026-03-07T07:30:00Z", "2026-03-08T07:00:00Z", "2026-03-09T06:30:00Z"]);
    expect(gap("shift")).toEqual(["2026-03-07T07:30:00Z", "2026-03-08T07:30:00Z", "2026-03-09T06:30:00Z"]);
    expect(gap("skip")).toEqual(["2026-03-07T07:30:00Z", "2026-03-09T06:30:00Z", "2026-03-10T06:30:00Z"]);
    const fold = (f: "first" | "both") =>
      runs("30 1 * * *", "unix", "2026-10-31T12:00:00Z", 3, "America/New_York", { gap: "skip", fold: f });
    expect(fold("first")).toEqual(["2026-11-01T05:30:00Z", "2026-11-02T06:30:00Z", "2026-11-03T06:30:00Z"]);
    expect(fold("both")).toEqual(["2026-11-01T05:30:00Z", "2026-11-01T06:30:00Z", "2026-11-02T06:30:00Z"]);
  });
  it("Vixie default: fixed time once, wildcard hour runs in both passes", () => {
    expect(runs("30 1 * * *", "unix", "2026-10-31T12:00:00Z", 3, "America/New_York")).toEqual([
      "2026-11-01T05:30:00Z",
      "2026-11-02T06:30:00Z",
      "2026-11-03T06:30:00Z",
    ]);
    expect(runs("30 * * * *", "unix", "2026-11-01T04:00:00Z", 4, "America/New_York")).toEqual([
      "2026-11-01T04:30:00Z",
      "2026-11-01T05:30:00Z",
      "2026-11-01T06:30:00Z",
      "2026-11-01T07:30:00Z",
    ]);
  });
  it("Spring (java.time model) shifts a gap time forward", () => {
    expect(runs("0 30 2 * * *", "spring", "2026-03-07T12:00:00Z", 2, "America/New_York")).toEqual([
      "2026-03-08T07:30:00Z",
      "2026-03-09T06:30:00Z",
    ]);
  });
  it("Asia/Phnom_Penh has no DST; London, Lord_Howe, Kolkata offsets", () => {
    expect(runs("0 9 * * *", "unix", "2026-01-15T00:00:00Z", 1, "Asia/Phnom_Penh")).toEqual(["2026-01-15T02:00:00Z"]);
    expect(runs("0 9 * * *", "unix", "2026-01-15T00:00:00Z", 1, "Asia/Kolkata")).toEqual(["2026-01-15T03:30:00Z"]);
    expect(runs("0 9 * * *", "unix", "2026-07-15T00:00:00Z", 1, "Europe/London")).toEqual(["2026-07-15T08:00:00Z"]);
    expect(runs("0 9 * * *", "unix", "2026-01-15T00:00:00Z", 1, "Australia/Lord_Howe")).toEqual(["2026-01-15T22:00:00Z"]);
    expect(runs("0 9 * * *", "unix", "2026-07-15T00:00:00Z", 1, "Australia/Lord_Howe")).toEqual(["2026-07-15T22:30:00Z"]);
  });
  it("Pacific/Apia skips 30 December 2011 entirely", () => {
    const r = runs("0 12 * * *", "unix", "2011-12-28T00:00:00Z", 4, "Pacific/Apia", { gap: "skip", fold: "first" });
    expect(r).toHaveLength(4);
    const p = parseCron("0 12 * * *", "unix").cron!;
    const w = nextRuns(p, at("2011-12-28T00:00:00Z"), 4, { zone: "Pacific/Apia", dst: { gap: "skip", fold: "first" } });
    expect(w.map((x) => x.local.slice(0, 10))).toEqual(["2011-12-28", "2011-12-29", "2011-12-31", "2012-01-01"]);
  });

  // independent reference: scan every minute, derive the wall clock directly from Intl
  const wallFields = (zone: string) => {
    const f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    const cache = new Map<number, number>();
    return (ms: number) => {
      const key = Math.floor(ms / 1_800_000);
      let off = cache.get(key);
      if (off === undefined) {
        const parts = f.formatToParts(new Date(key * 1_800_000));
        const g = (t: string) => Number(parts.find((p) => p.type === t)!.value);
        off = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"), g("second")) - key * 1_800_000;
        cache.set(key, off);
      }
      const d = new Date(ms + off);
      return {
        y: d.getUTCFullYear(),
        m: d.getUTCMonth() + 1,
        d: d.getUTCDate(),
        h: d.getUTCHours(),
        mi: d.getUTCMinutes(),
        w: d.getUTCDay(),
      };
    };
  };
  type F = { y: number; m: number; d: number; h: number; mi: number; w: number };
  const dim = (f: F) => new Date(Date.UTC(f.y, f.m, 0)).getUTCDate();
  const wd = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const lastWeekday = (f: F) => {
    let d = dim(f);
    while ([0, 6].includes(wd(f.y, f.m, d))) d -= 1;
    return d;
  };
  const nearest = (f: F, n: number) => {
    const w = wd(f.y, f.m, n);
    if (w >= 1 && w <= 5) return n;
    if (w === 6) return n > 1 ? n - 1 : n + 2;
    return n < dim(f) ? n + 1 : n - 2;
  };
  // independent predicates: written from the documentation of each expression, not from the engine
  const tricky: [string, DialectId, (f: F) => boolean][] = [
    ["*/7 */3 * * *", "unix", (f) => f.h % 3 === 0 && f.mi % 7 === 0],
    ["30 2 * * *", "unix", (f) => f.h === 2 && f.mi === 30],
    ["0 0 29 2 *", "unix", (f) => f.m === 2 && f.d === 29 && f.h === 0 && f.mi === 0],
    ["0 0 31 * *", "unix", (f) => f.d === 31 && f.h === 0 && f.mi === 0],
    ["15 */4 13 * 5", "unix", (f) => (f.d === 13 || f.w === 5) && f.h % 4 === 0 && f.mi === 15],
    ["0 0 12 ? * 6#3", "spring", (f) => f.w === 6 && Math.ceil(f.d / 7) === 3 && f.h === 12 && f.mi === 0],
    ["0 15 10 L * ?", "quartz", (f) => f.d === dim(f) && f.h === 10 && f.mi === 15],
    ["0 0 9 LW * ?", "quartz", (f) => f.d === lastWeekday(f) && f.h === 9 && f.mi === 0],
    ["0 0 8 15W * ?", "quartz", (f) => f.d === nearest(f, 15) && f.h === 8 && f.mi === 0],
    ["0 45 23 ? * 5L", "quartz", (f) => f.w === 4 && f.d + 7 > dim(f) && f.h === 23 && f.mi === 45],
    ["0 0 0 L-3 * ?", "quartz", (f) => f.d === dim(f) - 3 && f.h === 0 && f.mi === 0],
    ["0 1 */2 1,7 *", "unix", (f) => [1, 7].includes(f.m) && (f.d - 1) % 2 === 0 && f.h === 1 && f.mi === 0],
  ];
  const zonesToCheck = [
    "Europe/London",
    "America/New_York",
    "Australia/Lord_Howe",
    "Asia/Kolkata",
    "Asia/Phnom_Penh",
    "Pacific/Apia",
    "UTC",
  ];
  for (const zone of zonesToCheck) {
    it(`matches a minute-by-minute scan in ${zone}`, () => {
      const w = wallFields(zone);
      const start = Date.UTC(2023, 0, 1);
      const end = Date.UTC(2025, 0, 1);
      for (const [expr, dialect, pred] of tricky) {
        const c = parseCron(expr, dialect).cron!;
        const expected: number[] = [];
        for (let t = start; t < end; t += 60_000) {
          const f = w(t);
          if (pred({ y: f.y, m: f.m, d: f.d, h: f.h, mi: f.mi, w: f.w })) expected.push(t);
        }
        const got: number[] = [];
        let cursor = start - 1;
        for (;;) {
          const batch = nextRuns(c, cursor, 1000, { zone, dst: { gap: "skip", fold: "both" }, maxYears: 3 });
          if (!batch.length) break;
          for (const r of batch) if (r.utc < end) got.push(r.utc);
          cursor = batch[batch.length - 1].utc;
          if (cursor >= end) break;
        }
        expect(got.length, `${expr} ${zone}`).toBe(expected.length);
        expect(got, `${expr} ${zone}`).toEqual(expected);
      }
    }, 240_000);
  }
});

describe("hostile input", () => {
  it("rejects a megabyte expression quickly", () => {
    const t0 = Date.now();
    const r = parseCron("*".repeat(1_000_000), "unix");
    expect(r.ok).toBe(false);
    expect(Date.now() - t0).toBeLessThan(500);
  });
  it("rejects thousands of list items", () => {
    const list = Array.from({ length: 3000 }, (_, i) => i % 60).join(",");
    expect(parseCron(`${list} * * * *`, "unix").ok).toBe(false);
    const many = Array.from({ length: 450 }, (_, i) => i % 60).join(",");
    expect(parseCron(`${many} * * * *`, "unix").issues.some((i) => i.code === "tooManyItems")).toBe(true);
  });
  it("rejects */0, reversed ranges, out of range values and huge steps", () => {
    for (const e of [
      "*/0 * * * *",
      "5-1 * * * *",
      "60 * * * *",
      "* 24 * * *",
      "* * 0 * *",
      "* * * 13 *",
      "* * * * 8",
      "*/70 * * * *",
      "1,,2 * * * *",
      "- * * * *",
      "1-2-3 * * * *",
      "*/ * * * *",
      "1/2/3 * * * *",
      "5/10 * * * *",
    ])
      expect(parseCron(e, "unix").ok, e).toBe(false);
  });
  it("rejects year 9999, NUL bytes, control characters and lone surrogates", () => {
    expect(parseCron("0 0 12 * * ? 9999", "quartz").ok).toBe(false);
    expect(parseCron("0 0 12 * * ? 1969", "quartz").ok).toBe(false);
    expect(parseCron("0 0\u0000 * * *", "unix").ok).toBe(false);
    expect(parseCron("0 0 * * *\u0007", "unix").ok).toBe(false);
    expect(parseCron("0 0 * * \ud800", "unix").ok).toBe(false);
    expect(parseCron("0 0 * * \udc00x", "unix").ok).toBe(false);
    expect(parseCron("", "unix").ok).toBe(false);
    expect(parseCron("   ", "unix").ok).toBe(false);
  });
  it("invalid time zones are reported, valid ones accepted", () => {
    expect(getZone("Mars/Olympus")).toBeNull();
    expect(getZone("")).toBeNull();
    expect(getZone("Asia/Phnom_Penh")).not.toBeNull();
    expect(getZone("UTC+7")?.offsetAt(0)).toBe(7 * 3_600_000);
    expect(getZone("+05:30")?.offsetAt(0)).toBe(19_800_000);
    expect(getZone("x".repeat(500))).toBeNull();
  });
  it("impossible schedules end quickly with no runs", () => {
    const t0 = Date.now();
    expect(runs("0 0 31 2 *", "unix", "2026-01-01T00:00:00Z", 5)).toEqual([]);
    expect(runs("0 0 0 31 4,6,9,11 ?", "quartz", "2026-01-01T00:00:00Z", 5)).toEqual([]);
    expect(Date.now() - t0).toBeLessThan(3000);
  });
  it("caps requests at 1000 runs", () => {
    const c = parseCron("* * * * * *", "cron6").cron!;
    expect(nextRuns(c, 0, 5000)).toHaveLength(1000);
  });
});

describe("explain and convert", () => {
  const ex = (e: string, d: DialectId = "unix") => explainCron(parseCron(e, d).cron!);
  it("explains in English and Khmer", () => {
    expect(ex("*/5 * * * *")[0]).toBe("Every 5 minutes");
    expect(ex("0 9 * * 1-5")[0]).toBe("At 09:00, on Monday through Friday");
    expect(ex("30 2 1 * *")[0]).toBe("At 02:30, on day 1 of the month");
    expect(ex("0 0 * * *")[0]).toBe("At 00:00");
    expect(ex("0 0 1 1 *")[0]).toBe("At 00:00, on day 1 of the month, in January");
    expect(ex("0 15 10 L * ?", "quartz")[0]).toBe("At 10:15, on the last day of the month");
    expect(ex("0 15 10 ? * 6#3", "quartz")[0]).toBe("At 10:15, on the 3rd Friday of the month");
    for (const e of ["*/5 * * * *", "0 9 * * 1-5", "0 0 1 1 *"]) expect(ex(e)[1]).toMatch(/[\u1780-\u17ff]/);
  });
  it("converts unix to Quartz and flags the OR rule", () => {
    const c = parseCron("30 9 * * 1-5", "unix").cron!;
    expect(convertCron(c, "quartz").expressions).toEqual(["0 30 9 ? * 2-6"]);
    expect(convertCron(c, "spring").expressions).toEqual(["0 30 9 * * 1-5"]);
    expect(convertCron(c, "eventbridge").expressions).toEqual(["cron(30 9 ? * 2-6 *)"]);
    expect(convertCron(c, "azure").expressions).toEqual(["0 30 9 * * 1-5"]);
    const both = convertCron(parseCron("0 0 13 * 5", "unix").cron!, "quartz");
    expect(both.ok).toBe(true);
    expect(both.expressions).toEqual(["0 0 0 13 * ?", "0 0 0 ? * 6"]);
    expect(both.notes.some((n) => n.kind === "changed")).toBe(true);
    const and = convertCron(parseCron("0 0 0 13 * 5", "spring").cron!, "unix");
    expect(and.ok).toBe(false);
    expect(and.error![0]).toMatch(/AND/);
  });
  it("refuses conversions that would change the schedule", () => {
    expect(convertCron(parseCron("0 15 10 L * ?", "quartz").cron!, "unix").ok).toBe(false);
    expect(convertCron(parseCron("*/10 * * * * *", "spring").cron!, "unix").ok).toBe(false);
    expect(convertCron(parseCron("0 0 12 * * ? 2030", "quartz").cron!, "spring").ok).toBe(false);
    expect(convertCron(parseCron("0 0 12 * * ? 2030", "quartz").cron!, "eventbridge").expressions).toEqual(["cron(0 12 * * ? 2030)"]);
    expect(convertCron(parseCron("CRON_TZ=Europe/London 0 9 * * *", "unix").cron!, "github").ok).toBe(false);
    const gh = convertCron(parseCron("*/2 * * * *", "unix").cron!, "github");
    expect(gh.notes.some((n) => /5 minutes/.test(n.msg[0]))).toBe(true);
  });
  it("conversions keep the same run times", () => {
    const from = at("2026-01-15T12:00:00Z");
    const a = parseCron("15 10 * * 1,3,5", "unix").cron!;
    for (const t of ["quartz", "spring", "k8s", "eventbridge", "azure", "gcp", "gitlab", "jenkins", "cron6"] as DialectId[]) {
      const conv = convertCron(a, t);
      expect(conv.ok, t).toBe(true);
      const b = parseCron(conv.expressions[0], t);
      expect(b.ok, `${t}: ${conv.expressions[0]}`).toBe(true);
      expect(
        nextRuns(b.cron!, from, 8).map((r) => r.utc),
        t,
      ).toEqual(nextRuns(a, from, 8).map((r) => r.utc));
    }
  });
});
