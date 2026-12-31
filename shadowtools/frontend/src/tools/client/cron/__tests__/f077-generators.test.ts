/* F077: ASP.NET generator (no dotnet here: structure only), test-case generator against hand-known instants, and the
   production checklist against the fixed sections of the reference. */
import { expect } from "vitest";
import { kat } from "../../dev/__tests__/w4-harness";
import { T } from "./f-box";

const C = "cron-tools" as const;
const balanced = (s: string) => {
  let d = 0;
  for (const ch of s.replace(/"(?:[^"\\]|\\.)*"/g, "")) {
    if ("({[".includes(ch)) d++;
    if (")}]".includes(ch)) d--;
    if (d < 0) return false;
  }
  return d === 0;
};

kat(
  C,
  "asp-net-core-background-service-generator",
  "typed cron/class/zone reach C# (Cronos API); interval mode uses PeriodicTimer; braces balanced",
  async () => {
    const r = await T("asp-net-core-background-service-generator", {
      schedule: "15 3 * * 1",
      timezone: "Asia/Phnom_Penh",
      className: "SyncWorker",
    });
    expect(r).toContain('CronExpression.Parse("15 3 * * 1", CronFormat.Standard)');
    expect(r).toContain('FindSystemTimeZoneById("Asia/Phnom_Penh")');
    expect(r).toContain("public sealed class SyncWorker(ILogger<SyncWorker> log) : BackgroundService");
    expect(r).toContain("AddHostedService<SyncWorker>");
    expect(balanced(r)).toBe(true);
    const six = await T("asp-net-core-background-service-generator", { schedule: "*/10 * * * * *" });
    expect(six).toContain("CronFormat.IncludeSeconds");
    const iv = await T("asp-net-core-background-service-generator", { mode: "interval", intervalSeconds: 90 });
    expect(iv).toContain("PeriodicTimer");
    expect(iv).toMatch(/FromSeconds\(90\)/);
    expect(balanced(iv)).toBe(true);
    await expect(T("asp-net-core-background-service-generator", { schedule: "61 * * * *" })).rejects.toThrow();
  },
);

kat(
  C,
  "cron-expression-test-case-generator",
  "daily 04:17: matching instants are exactly 04:17 each day, non-matching one minute before; offset zone shifts instants",
  async () => {
    const r = await T("cron-expression-test-case-generator", { schedule: "17 4 * * *", scheduleZone: "UTC", from: "2026-01-15T00:00:00Z" });
    for (const d of ["15", "16", "17", "18", "19"]) {
      expect(r).toContain(`<td>2026-01-${d}T04:17:00Z</td><td>2026-01-${d} 04:17:00</td><td>yes</td>`);
      expect(r).toContain(`<td>2026-01-${d}T04:16:00Z</td><td></td><td>no</td>`);
    }
    // Asia/Phnom_Penh is UTC+7 with no DST: 04:17 local = 21:17Z of the previous day
    const kh = await T("cron-expression-test-case-generator", {
      schedule: "17 4 * * *",
      scheduleZone: "Asia/Phnom_Penh",
      from: "2026-01-15T00:00:00Z",
    });
    expect(kh).toMatch(/<td>2026-01-1\dT21:17:00Z<\/td><td>2026-01-1\d 04:17:00<\/td><td>yes<\/td>/);
    expect(kh).not.toContain("T04:17:00Z</td><td>2026");
    await expect(T("cron-expression-test-case-generator", { schedule: "99 * * * *" })).rejects.toThrow();
  },
);

kat(
  C,
  "cron-production-deployment-best-practices",
  "reference text: the documented sections and checklist items exist; citations are the crontab(5) and systemd manuals",
  async () => {
    const r = await T("cron-production-deployment-best-practices", {});
    for (const h of ["## Before the deploy", "## Rollout", "## Observe", "## Worked example", "## References"]) expect(r).toContain(h);
    expect(r).toContain("https://man7.org/linux/man-pages/man5/crontab.5.html");
    expect(r).toContain("https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html");
    expect(r.match(/\[ \]/g)!.length).toBe(7);
  },
);
