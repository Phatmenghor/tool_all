import { describe, expect, it } from "vitest";
import { troubleshootingTools } from "../tools/troubleshooting";
import { LINKS } from "../core/links";
import { bashSyntax, fences, runText } from "./c-helpers";

const entries = Object.entries(troubleshootingTools);
const INPUT = entries.filter(([, t]) => t.input).map(([s]) => s);

describe("troubleshooting tools", () => {
  it("has 29 tools", () => expect(entries).toHaveLength(29));
  it("refs exist", () => {
    for (const [, t] of entries) for (const r of t.refs) expect(LINKS[r], r).toBeDefined();
  });

  describe.each(entries)("%s", (slug, t) => {
    it.each([0, 1])("sample %i runs and is clean", async (i) => {
      const md = await runText(t, t.samples[i]);
      expect(md.length).toBeGreaterThan(40);
      expect(md).not.toMatch(/undefined|\[object Object\]|NaN|Infinity/);
      for (const lang of ["bash", "sh"]) for (const s of fences(md, lang)) expect(bashSyntax(s), `${slug} bash -n`).toBe("");
    });
  });

  it("every analyzer survives hostile input", async () => {
    const hostile = [
      "\u0000\u0001",
      "\ud800 lone",
      "a".repeat(100_000),
      "\n\n\n",
      "x\n".repeat(3000),
      "(".repeat(50_000),
      "<script>alert(1)</script>",
    ];
    for (const slug of INPUT) {
      const t = troubleshootingTools[slug];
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

  it("lists the matched evidence and never claims certainty", async () => {
    const t = troubleshootingTools["cron-path-error-analyzer"];
    const md = await runText(t, t.samples[0]);
    expect(md).toContain("not found");
    expect(md).toContain("line 1");
    expect(md).toMatch(/not a diagnosis/);
    expect(md).not.toMatch(/\bcertain(ly)?\b|definitely|the cause is/i);
  });

  it("says so when nothing matches", async () => {
    const md = await runText(troubleshootingTools["cron-error-analyzer"], { input: "everything is fine here" });
    expect(md).toContain("No known pattern matched");
  });

  it("masks secrets in evidence lines", async () => {
    const md = await runText(troubleshootingTools["cron-permission-error-analyzer"], {
      input: "curl https://u:topsecretpw@h/x Permission denied password=hunter2hunter2",
    });
    expect(md).not.toContain("topsecretpw");
    expect(md).not.toContain("hunter2hunter2");
  });

  it("missing newline detector spots a missing final newline and CRLF", async () => {
    const t = troubleshootingTools["cron-missing-newline-detector"];
    expect(await runText(t, t.samples[0])).toContain("MISSING");
    expect(await runText(t, t.samples[1])).toContain("CRLF");
  });

  it("time zone and mismatch tools use the engine", async () => {
    const md = await runText(
      troubleshootingTools["cron-time-zone-error-analyzer"],
      troubleshootingTools["cron-time-zone-error-analyzer"].samples[1],
    );
    expect(md).toContain("Asia/Phnom_Penh");
    const mm = await runText(
      troubleshootingTools["cron-execution-time-mismatch-analyzer"],
      troubleshootingTools["cron-execution-time-mismatch-analyzer"].samples[0],
    );
    expect(mm).toMatch(/intended/);
    await expect(runText(troubleshootingTools["cron-execution-time-mismatch-analyzer"], { input: "no times here" })).rejects.toThrow();
    await expect(runText(troubleshootingTools["cron-time-zone-error-analyzer"], { scheduleZone: "Mars/Base" })).rejects.toThrow();
    await expect(runText(troubleshootingTools["cron-time-zone-error-analyzer"], { schedule: "*/0 * * * *" })).rejects.toThrow();
  });

  it("DST analyzer flags a run in the spring gap", async () => {
    const t = troubleshootingTools["cron-daylight-saving-time-error-analyzer"];
    const md = await runText(t, t.samples[0]);
    expect(md).toMatch(/gap/);
  });

  it("diagnostic script is read-only and rejects hostile values", async () => {
    const t = troubleshootingTools["cron-diagnostic-script-generator"];
    const md = await runText(t, t.samples[0]);
    expect(md).not.toMatch(/\brm\b|\bkill\b|systemctl (restart|stop|start)|chmod 0777/);
    await expect(runText(t, { ...t.samples[0], jobPattern: "x; rm -rf /" })).rejects.toThrow();
    await expect(runText(t, { ...t.samples[0], targetUser: "a b" })).rejects.toThrow();
  });

  it("report uses the frozen date", async () => {
    const t = troubleshootingTools["cron-troubleshooting-report-generator"];
    const md = await runText(t, t.samples[0]);
    expect(md).toContain("2026-01-15");
    expect(md).toContain("unverified");
  });
});
