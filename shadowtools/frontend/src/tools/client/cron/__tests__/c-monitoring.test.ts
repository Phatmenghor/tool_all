import { describe, expect, it } from "vitest";
import { monitoringTools } from "../tools/monitoring";
import { LINKS } from "../core/links";
import { bashSyntax, fences, runText } from "./c-helpers";
import { parseLog } from "../core/c-log";
import { zoneFor } from "../core/c-log";
import { UTC } from "../core/cron-zone";

const entries = Object.entries(monitoringTools);
const LOG_TOOLS = entries.filter(([, t]) => t.input).map(([s]) => s);

describe("monitoring tools", () => {
  it("has 33 tools", () => expect(entries).toHaveLength(33));
  it("refs exist in LINKS", () => {
    for (const [, t] of entries) for (const r of t.refs) expect(LINKS[r], r).toBeDefined();
  });

  describe.each(entries)("%s", (slug, t) => {
    it.each([0, 1])("sample %i runs and is clean", async (i) => {
      const md = await runText(t, t.samples[i]);
      expect(md.length).toBeGreaterThan(20);
      expect(md).not.toMatch(/undefined|\[object Object\]|NaN|Infinity/);
      for (const lang of ["bash", "sh"]) for (const s of fences(md, lang)) expect(bashSyntax(s), `${slug} bash -n`).toBe("");
    });
  });

  it("log tools survive hostile input", async () => {
    const hostile = [
      "\u0000\u0001\u0002",
      "\ud800 lone surrogate",
      "a".repeat(200_000),
      "CRON[1]: (root) CMD (" + "(".repeat(5000),
      "Jan 99 99:99:99 h x",
      "\n\n\n",
      "<script>alert(1)</script>",
    ];
    for (const slug of LOG_TOOLS) {
      const t = monitoringTools[slug];
      for (const h of hostile) {
        try {
          const md = await runText(t, { ...t.samples[0], input: h });
          expect(typeof md).toBe("string");
        } catch (e) {
          expect(e).toBeInstanceOf(Error);
        }
      }
    }
  });

  it("refuses more than 100,000 lines", async () => {
    const t = monitoringTools["cron-log-viewer"];
    await expect(runText(t, { ...t.samples[0], input: "x\n".repeat(100_001) })).rejects.toThrow();
  });

  it("parses Debian, RHEL, ISO and wrapper lines", () => {
    const text = [
      "Jan 15 02:30:01 h CRON[1]: (root) CMD (a)",
      "2026-01-15T02:31:00+07:00 h CROND[2]: (bob) CMD (b)",
      "2026-01-15T03:00:00Z job start",
      "2026-01-15T03:00:09Z job done, exit code 0",
      "Jan 15 04:00:00 h anacron[3]: Job `cron.daily' started",
    ].join("\n");
    const r = parseLog(text, { year: 2026, zone: UTC });
    expect(r.entries.map((e) => e.kind)).toEqual(["start", "start", "wrapper-start", "wrapper-end", "anacron-start"]);
    expect(r.entries[1].t).toBe(Date.UTC(2026, 0, 14, 19, 31, 0));
    expect(r.entries[0].t).toBe(Date.UTC(2026, 0, 15, 2, 30, 1));
  });

  it("rejects an unknown time zone", () => expect(() => zoneFor("Mars/Base")).toThrow());

  it("exit code analyzer knows 127 and 137", async () => {
    const t = monitoringTools["cron-job-exit-code-analyzer"];
    const md = await runText(t, { input: "127\n137" });
    expect(md).toMatch(/not found/i);
    expect(md).toMatch(/signal 9/);
    await expect(runText(t, { input: "hello" })).rejects.toThrow();
  });

  it("missed detector finds the gap", async () => {
    const t = monitoringTools["cron-missed-execution-detector"];
    const md = await runText(t, t.samples[0]);
    expect(md).toContain("2026-01-15T02:00:00Z");
    expect(md).toMatch(/missing\*?\*?: 1|missing: 1|: 1;/i);
  });

  it("search refuses risky patterns and long queries", async () => {
    const t = monitoringTools["cron-log-search-tool"];
    for (const q of ["(a+)+$", "(.*)\\1", "(?=a)"]) await expect(runText(t, { ...t.samples[0], query: q, regex: true })).rejects.toThrow();
    await expect(runText(t, { ...t.samples[0], query: "x".repeat(300) })).rejects.toThrow();
    await expect(runText(t, { ...t.samples[0], query: "(", regex: true })).rejects.toThrow();
  });

  it("generators do not print typed secrets and read them from the env file", async () => {
    for (const slug of [
      "cron-job-heartbeat-configuration-generator",
      "cron-failure-notification-generator",
      "cron-success-notification-generator",
    ]) {
      const t = monitoringTools[slug];
      expect(t.sensitive).toBe(true);
      const md = await runText(t, {
        ...t.samples[1],
        pingUrl: "https://hc-ping.com/SECRETUUID",
        webhookUrl: "https://hooks.example.com/SECRETTOKEN",
        method: "webhook",
      });
      expect(md).not.toContain("SECRETUUID");
      expect(md).not.toContain("SECRETTOKEN");
      await expect(
        runText(t, { ...t.samples[1], pingUrl: "http://plain.example.com/x", webhookUrl: "http://plain.example.com/x" }),
      ).rejects.toThrow();
    }
  });

  it("generators reject hostile names, schedules, paths and commands", async () => {
    for (const slug of [
      "cron-log-redirection-generator",
      "cron-job-heartbeat-configuration-generator",
      "cron-monitoring-script-generator",
      "cron-prometheus-metrics-configuration-generator",
      "cron-log-retention-generator",
    ]) {
      const t = monitoringTools[slug];
      for (const [k, v] of [
        ["jobName", "a;b"],
        ["schedule", "* * *"],
        ["command", "x\nrm -rf /"],
        ["logFile", "../etc"],
      ] as const) {
        if (!t.options.some((o) => o.name === k)) continue;
        await expect(runText(t, { ...t.samples[0], [k]: v })).rejects.toThrow();
      }
    }
  });

  it("redirection escapes percent signs", async () => {
    const t = monitoringTools["cron-log-redirection-generator"];
    const md = await runText(t, { ...t.samples[0], command: "date +%F" });
    expect(md).toContain("date +\\%F");
  });
});
