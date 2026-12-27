import { describe, expect, it } from "vitest";
import { visualizationTools } from "../tools/visualization";
import { LINKS } from "../core/links";
import { runText } from "./c-helpers";

const entries = Object.entries(visualizationTools);
const rt = (slug: string, o: Record<string, string | number | boolean>) => runText(visualizationTools[slug], o);

describe("visualization and testing tools", () => {
  it("has 31 tools", () => expect(entries).toHaveLength(31));
  it("refs exist", () => {
    for (const [, t] of entries) for (const r of t.refs) expect(LINKS[r], r).toBeDefined();
  });

  describe.each(entries)("%s", (slug, t) => {
    it.each([0, 1])("sample %i runs, is deterministic and clean", async (i) => {
      const a = await runText(t, t.samples[i]);
      expect(a.length).toBeGreaterThan(40);
      expect(a).not.toMatch(/undefined|\[object Object\]|NaN|Infinity/);
      expect(await runText(t, t.samples[i])).toBe(a);
      if (a.includes("<svg")) {
        expect(a).toMatch(/<title id="t">/);
        expect(a).toMatch(/<desc id="d">/);
        expect(a).not.toMatch(/<script|onload=|onclick=|javascript:/i);
        expect((a.match(/<svg/g) ?? []).length).toBe((a.match(/<\/svg>/g) ?? []).length);
      }
    });
  });

  it("hostile schedule input is rejected or escaped", async () => {
    for (const bad of ["*/0 * * * *", "\u0000", "a".repeat(100_000), "<script>alert(1)</script>", "\ud800", "99 99 99 99 99"]) {
      await expect(rt("cron-expression-playground", { schedule: bad })).rejects.toThrow();
    }
    await expect(rt("cron-expression-playground", { schedule: "* * * * *", scheduleZone: "Mars/Base" })).rejects.toThrow();
    await expect(rt("cron-expression-playground", { schedule: "* * * * *", from: "not a date" })).rejects.toThrow();
  });

  it("escapes user text in the output", async () => {
    const md = await rt("cron-schedule-to-csv", {
      schedule: "0 9 * * *",
      title: '=HYPERLINK("http://x")',
      from: "2026-01-15T00:00:00Z",
      count: 1,
    });
    expect(md).toContain("\"'=HYPERLINK");
    const x = await rt("cron-schedule-to-excel", { schedule: "0 9 * * *", title: "<b>&", from: "2026-01-15T00:00:00Z", count: 1 });
    expect(x).toContain("&lt;b&gt;&amp;");
    const d = await rt("cron-schedule-dry-run-simulator", {
      schedule: "0 9 * * *",
      command: "echo <img src=x onerror=alert(1)>",
      from: "2026-01-15T00:00:00Z",
    });
    expect(d).not.toContain("<img");
    await expect(rt("cron-schedule-dry-run-simulator", { schedule: "0 9 * * *", command: "x", user: "a b;rm" })).rejects.toThrow();
  });

  it("calendar and testers validate their parameters", async () => {
    await expect(rt("cron-schedule-calendar", { schedule: "* * * * *", month: "2026-13" })).rejects.toThrow();
    await expect(rt("cron-leap-year-schedule-tester", { schedule: "0 0 29 2 *", year: "99999" })).rejects.toThrow();
    await expect(rt("cron-boundary-date-tester", { input: "2026-02-31", schedule: "* * * * *" })).rejects.toThrow();
    await expect(rt("cron-multiple-job-timeline", { input: "a: nonsense" })).rejects.toThrow();
    await expect(rt("cron-multiple-job-timeline", { input: "x\n".repeat(21) })).rejects.toThrow();
  });

  it("leap year tester sees 29 February only in a leap year", async () => {
    const md = await rt("cron-leap-year-schedule-tester", { schedule: "0 6 29 2 *", year: "2028", month: "2" });
    expect(md).toContain("2028-02-29");
    expect(md).not.toContain("2029-02-29");
  });

  it("simulators give consistent numbers", async () => {
    const f = await rt("cron-concurrent-execution-simulator", {
      schedule: "*/10 * * * *",
      durationMinutes: 25,
      policy: "forbid",
      days: 1,
      from: "2026-01-15T00:00:00Z",
    });
    expect(f).toMatch(/skipped/);
    const r = await rt("cron-retry-simulator", {
      schedule: "*/5 * * * *",
      failures: 3,
      delayMinutes: 5,
      factor: 2,
      from: "2026-01-15T00:00:00Z",
    });
    expect(r).toContain("overlap");
    const m = await rt("cron-misfire-simulator", {
      schedule: "0 * * * *",
      downFrom: "2026-01-15T00:00:00Z",
      downTo: "2026-01-15T03:30:00Z",
    });
    expect(m).toContain("4");
    await expect(
      rt("cron-misfire-simulator", { schedule: "0 * * * *", downFrom: "2026-01-16T00:00:00Z", downTo: "2026-01-15T00:00:00Z" }),
    ).rejects.toThrow();
  });

  it("exports have the right shape", async () => {
    const ics = await rt("cron-schedule-to-icalendar", { schedule: "0 9 * * *", from: "2026-01-15T00:00:00Z", count: 2 });
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain("DTSTAMP:20260115T120000Z");
    const j = JSON.parse(await rt("cron-schedule-to-json", { schedule: "0 9 * * *", from: "2026-01-15T00:00:00Z", count: 3 }));
    expect(j.runs).toHaveLength(3);
  });

  it("large windows stay bounded", async () => {
    const md = await rt("cron-schedule-simulator", { schedule: "* * * * *", days: 90, from: "2026-01-15T00:00:00Z" });
    expect(md.length).toBeLessThan(2_000_000);
  });
});
