import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "cron-tools";
const check = (slug: string, input: string, options: Record<string, unknown> = {}) =>
  run(category, slug, { input, lang: "en", from: "2027-01-01 00:00", ...options });

for (const [slug, input, dialect, expected] of [
  ["cron-minute-field-parser", "11-19/4 * * * *", "unix", "11, 15, 19"],
  ["cron-hour-field-parser", "* 0,6,23 * * *", "unix", "0, 6, 23"],
  ["cron-day-of-month-parser", "* * 2,29-31 * *", "unix", "2, 29, 30, 31"],
  ["cron-month-field-parser", "* * * mar-may *", "unix", "3 (March), 4 (April), 5 (May)"],
  ["cron-day-of-week-parser", "* * * * fri,sun", "unix", "0 (Sunday), 5 (Friday)"],
  ["cron-seconds-field-parser", "53-59/3 * * * * *", "cron6", "53, 56, 59"],
  ["cron-year-field-parser", "0 3 11 ? * MON 2029-2033/2", "quartz", "2029, 2031, 2033"],
] as const) {
  kat(category, slug, "hand-expanded cron field", async () => {
    const result = await check(slug, input, { dialect });
    expect(
      result
        .split("\n")
        .find((line: string) => line.startsWith("Selected values"))
        ?.split(": ")[1],
    ).toBe(expected);
    await expect(check(slug, "", { dialect })).rejects.toThrow();
  });
}

for (const [slug, input, expected] of [
  ["cron-to-natural-language", "17 8 * * *", ["at 08:17 (UTC)", "365 in the next year"]],
  ["cron-field-inspector", "7,52 11 1 * *", ["values: 7,52", "hours = 11"]],
  ["cron-wildcard-inspector", "8 11 3 * 6", ["EITHER the day of month OR the day of week"]],
  ["cron-range-inspector", "31-34 22 * * *", ["values (4): 31, 32, 33, 34"]],
  ["cron-step-value-inspector", "*/13 21 * * *", ["values (5): 0, 13, 26, 39, 52"]],
  ["cron-list-value-inspector", "7,9,9,11 20 * * *", ["Overlapping or repeated values: 9", "Sorted set: 7,9,11"]],
  ["cron-macro-inspector", "@monthly", ["0 0 1 * *"]],
  ["cron-macro-to-expression-converter", "@yearly", ["0 0 1 1 *"]],
  ["cron-expression-to-macro-converter", "0 0 * * 0", ["@weekly"]],
] as const) {
  kat(category, slug, "crontab(5) hand-calculated schedule", async () => {
    const result = await check(slug, input);
    for (const fragment of expected) expect(result).toContain(fragment);
  });
}

for (const [slug, valid, invalid, next] of [
  ["github-actions-cron-validator", "25 3 * * 1", "@weekly", "2027-01-04T03:25:00Z"],
  ["gitlab-ci-cron-validator", "13 6 * * 5", "13 6 * *", "2027-01-01T06:13:00Z"],
  ["jenkins-cron-validator", "31 7 * * 2", "H/90 * * * *", "2027-01-05T07:31:00Z"],
] as const) {
  kat(category, slug, "vendor field rules and UTC calendar", async () => {
    const result = await check(slug, valid);
    expect(result).toContain("Result: VALID");
    expect(result).toContain(next);
    expect(await check(slug, invalid)).toContain("Result: INVALID");
  });
}

for (const [slug, source, target, options] of [
  ["unix-cron-to-quartz-cron", "39 17 * * 1", "0 39 17 ? * 2", {}],
  ["quartz-cron-to-unix-cron", "0 37 11 ? * 7", "37 11 * * 6", {}],
  ["unix-cron-to-spring-cron", "51 16 * * 2", "0 51 16 * * 2", {}],
  ["spring-cron-to-unix-cron", "0 18 13 * * 4", "18 13 * * 4", {}],
  ["quartz-cron-to-spring-cron", "0 21 10 ? * 3", "0 21 10 * * 2", {}],
  ["spring-cron-to-quartz-cron", "0 23 15 * * 3", "0 23 15 ? * 4", {}],
  ["5-field-to-6-field-cron-converter", "42 8 * * *", "11 42 8 * * *", { seconds: "11" }],
  ["6-field-to-5-field-cron-converter", "0 33 7 * * *", "33 7 * * *", {}],
  ["6-field-to-7-field-cron-converter", "0 55 3 10 * ?", "0 55 3 10 * ? 2031", { year: "2031" }],
  ["7-field-to-6-field-cron-converter", "0 45 12 13 * ? 2031", "0 45 12 13 * ?", { dropYear: true }],
  ["bulk-cron-dialect-converter", "13 15 * * 1\n38 5 * * 1", "0 38 5 ? * 2", { target: "quartz", dialect: "unix" }],
] as const) {
  kat(category, slug, "hand conversion of cron field and weekday numbering", async () => {
    const result = await check(slug, source, options);
    expect(result.split("\n")).toContain(`  ${target}`);
    expect(await check(slug, "invalid expression", options)).toContain("INVALID");
  });
}

kat(category, "cron-macro-to-expression-converter", "crontab(5) macros across target dialects", async () => {
  const input = "@monthly\n@reboot\n@missing";
  expect(await check("cron-macro-to-expression-converter", input, { dialect: "k8s" })).toMatch(/^@monthly  ->  0 0 1 \* \*/);
  const quartz = await check("cron-macro-to-expression-converter", input, { dialect: "quartz" });
  expect(quartz).toContain("@monthly  ->  0 0 0 1 * ?");
  expect(quartz).toContain("@reboot  ->  cannot convert");
  expect(quartz).toContain("@missing  ->  unknown macro");
});

for (const [slug, distro, expected] of [
  ["cron-service-status-command-generator", "debian", "systemctl status cron --no-pager"],
  ["cron-service-start-command-generator", "rhel", "sudo systemctl start crond"],
  ["cron-service-stop-command-generator", "arch", "sudo systemctl stop cronie"],
  ["cron-service-restart-command-generator", "alpine", "rc-service crond restart"],
  ["cron-service-enable-command-generator", "alpine", "rc-update add crond default"],
  ["cron-service-disable-command-generator", "debian", "sudo systemctl disable --now cron"],
] as const) {
  kat(category, slug, "manual service-manager command contract", async () => {
    expect((await check(slug, "", { distro })).split("\n")).toContain(expected);
  });
}

for (const [slug, input, options, expected] of [
  ["crontab-job-extractor", "MAILTO=\n3 * * * * /opt/check\n# 9 * * * * /opt/batch", {}, "3 * * * * /opt/check"],
  ["crontab-command-extractor", "17 9 * * * /opt/check --quiet\n* * * * * /opt/check --quiet", {}, "/opt/check --quiet"],
  ["crontab-schedule-extractor", "8 6 * * * /opt/report\n33 22 * * * /opt/rollup", {}, "8 6 * * *\n33 22 * * *"],
  ["crontab-environment-variable-extractor", "MODE=production\n0 7 * * * /opt/batch\nDISPLAY=:7", {}, "MODE=production\nDISPLAY=:7"],
] as const) {
  kat(category, slug, "crontab(5) hand-separated job and environment fields", async () => {
    expect((await check(slug, input, options)).trim()).toBe(expected);
  });
}

for (const [slug, user, job] of [
  ["crontab-user-configuration-generator", "reporting", "5 3 * * * /opt/report"],
  ["crontab-system-configuration-generator", "exports", "35 7 * * * exports /opt/report"],
  ["crontab-root-configuration-generator", "ignored", "15 4 * * * /opt/report"],
] as const) {
  kat(category, slug, "crontab(5) system-versus-user field count", async () => {
    const schedule = job.split(" ").slice(0, 5).join(" ");
    const result = await check(slug, "", { user, schedule, command: "/opt/report", shell: "/bin/sh" });
    expect(result.split("\n").filter((line: string) => line && !line.startsWith("#") && !line.includes("="))).toEqual([job]);
    expect(result.split("\n")).toContain("SHELL=/bin/sh");
  });
}

for (const [slug, date, options, expected] of [
  ["cron-time-zone-converter", "2027-01-01 23:15", { fromZone: "Asia/Kathmandu", toZone: "UTC" }, "2027-01-01 17:30"],
  ["cron-utc-to-local-time-converter", "2027-04-03T22:15Z", { toZone: "Asia/Tokyo" }, "2027-04-04 07:15"],
  ["cron-local-time-to-utc-converter", "2027-01-01 04:30", { fromZone: "America/New_York" }, "2027-01-01 09:30"],
  ["cron-utc-to-cambodia-time-converter", "2027-12-31T19:12Z", {}, "2028-01-01 02:12"],
  ["cron-cambodia-time-to-utc-converter", "2027-03-01 00:30", {}, "2027-02-28 17:30"],
] as const) {
  kat(category, slug, "IANA standard offsets and calendar rollover", async () => {
    expect(await check(slug, date, options)).toMatch(new RegExp(` ->  ${expected}`));
  });
}
