// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { run } from "../../dev/__tests__/w4-harness";

afterEach(() => document.documentElement.removeAttribute("lang"));
const kh = () => void (document.documentElement.lang = "km");
const LOG =
  "Jan 15 03:00:01 web1 CRON[1]: (www-data) CMD (php /var/www/artisan schedule:run)\nJan 15 03:05:01 web1 CRON[2]: (root) CMD (/a.sh)";

it.each([
  ["cron-job-security-analyzer", "ការត្រួតពិនិត្យសុវត្ថិភាពការងារ Cron"],
  ["cron-command-injection-risk-analyzer", "ហានិភ័យ command injection"],
  ["cron-hardcoded-secret-detector", "អាថ៌កំបាំងដែលសរសេរក្នុងអត្ថបទ"],
  ["cron-relative-path-detector", "ផ្លូវទាក់ទង"],
  ["cron-privileged-execution-detector", "ការប្រតិបត្តិដែលមានសិទ្ធិខ្ពស់"],
])("%s has a Khmer title in Khmer mode and an English one otherwise", async (slug, title) => {
  const input = "0 1 * * * root ./run.sh\n";
  kh();
  expect((await run("cron-tools", slug, { input, system: true })).split("\n")[0]).toBe(`# ${title}`);
  document.documentElement.lang = "en";
  expect((await run("cron-tools", slug, { input, system: true })).split("\n")[0]).not.toMatch(/[\u1780-\u17ff]/);
});

it("diagnostic analyzers show the footer in Khmer (not frozen at import time)", async () => {
  kh();
  const r = await run("cron-tools", "cron-error-analyzer", { input: "Jan 15 02:00:01 h CRON[1]: (x) CMD (a)\n/bin/sh: 1: foo: not found" });
  expect(r).toContain("ទាំងនេះជាមូលហេតុដែលអាចមាន");
  expect(r).not.toContain("These are possible causes");
});

it("monitoring report default title and log viewer kinds are Khmer", async () => {
  kh();
  const rep = await run("cron-tools", "cron-monitoring-report-generator", { input: LOG, year: 2026 });
  expect(rep.split("\n")[0]).toBe("# របាយការណ៍ការងារ Cron");
  const view = await run("cron-tools", "cron-log-viewer", { input: LOG, year: 2026 });
  expect(view).toContain("| ចាប់ផ្តើម |");
  expect(view).not.toMatch(/\| start \|/);
});

it("missing-newline detector labels are Khmer", async () => {
  kh();
  const r = await run("cron-tools", "cron-missing-newline-detector", { input: "0 1 * * * /a.sh" });
  expect(r).toContain("បាត់");
  expect(r).toContain("| ទេ |");
});

it("time mismatch rows use Khmer labels", async () => {
  kh();
  const r = await run("cron-tools", "cron-execution-time-mismatch-analyzer", {
    input: "2026-01-15T07:30:02Z\n2026-01-16T07:30:01Z",
    schedule: "30 2 * * *",
    intendedZone: "America/New_York",
    hostZone: "UTC",
  });
  expect(r).toContain("ដែលចង់បាន");
  expect(r).not.toMatch(/\| intended \(/);
});
