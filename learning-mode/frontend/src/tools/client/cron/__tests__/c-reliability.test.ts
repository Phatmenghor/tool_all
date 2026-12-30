import { describe, expect, it } from "vitest";
import { reliabilityTools } from "../tools/reliability";
import { LINKS } from "../core/links";
import { bashSyntax, fences, runText } from "./c-helpers";

const entries = Object.entries(reliabilityTools);
const INPUT = entries.filter(([, t]) => t.input).map(([s]) => s);

describe("reliability and security tools", () => {
  it("has 28 tools", () => expect(entries).toHaveLength(28));
  it("refs exist", () => {
    for (const [, t] of entries) for (const r of t.refs) expect(LINKS[r], r).toBeDefined();
  });

  describe.each(entries)("%s", (slug, t) => {
    it.each([0, 1])("sample %i runs, is clean and its shell parses", async (i) => {
      const md = await runText(t, t.samples[i]);
      expect(md.length).toBeGreaterThan(40);
      expect(md).not.toMatch(/undefined|\[object Object\]|NaN|Infinity/);
      for (const lang of ["bash", "sh"]) for (const s of fences(md, lang)) expect(bashSyntax(s), `${slug} bash -n`).toBe("");
    });
  });

  it("analyzers survive hostile input", async () => {
    const hostile = [
      "\u0000\u0001",
      "\ud800 lone",
      "a".repeat(300_000),
      "* * * * * " + "$(".repeat(3000),
      "\n\n",
      "PATH=" + ":".repeat(5000),
      "-rwx" + "r".repeat(100000),
    ];
    for (const slug of INPUT) {
      const t = reliabilityTools[slug];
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

  it("secret detector masks values and never repeats them", async () => {
    const t = reliabilityTools["cron-hardcoded-secret-detector"];
    const text =
      "0 1 * * * app mysqldump -u r -pS3cretPass db\nDB_PASSWORD=hunter2hunter2\n0 2 * * * app curl https://bob:topsecret@host/x\n5 5 * * * app AKIAABCDEFGHIJKLMNOP\n6 6 * * * a curl -H 'Authorization: Bearer tokenvalue12345' u";
    const md = await runText(t, { input: text });
    for (const s of ["S3cretPass", "hunter2hunter2", "topsecret", "ABCDEFGHIJKLMNOP", "tokenvalue12345"]) expect(md).not.toContain(s);
    expect(md).toContain("***");
  });

  it("security analyzer finds the sample issues", async () => {
    const t = reliabilityTools["cron-job-security-analyzer"];
    const md = await runText(t, t.samples[0]);
    for (const w of ["sudo", "variable or wildcard", "password"]) expect(md.toLowerCase()).toContain(w.split(" ")[0]);
    const clean = await runText(t, t.samples[1]);
    expect(clean).toContain("No pattern matched");
  });

  it("PATH analyzer flags dot and tmp", async () => {
    const md = await runText(reliabilityTools["cron-unsafe-path-detector"], { input: "PATH=/usr/bin:.:/tmp/x:" });
    expect(md).toContain("current directory");
    expect(md).toContain("world-writable");
  });

  it("permission analyzer flags world-writable and cron.d group write", async () => {
    const md = await runText(
      reliabilityTools["cron-file-permission-analyzer"],
      reliabilityTools["cron-file-permission-analyzer"].samples[0],
    );
    expect(md).toContain("/usr/local/bin/backup.sh");
    expect(md).toContain("/etc/cron.d/app");
  });

  it("generators reject hostile values", async () => {
    for (const [slug, key] of [
      ["cron-job-timeout-generator", "command"],
      ["cron-job-retry-generator", "command"],
      ["cron-job-lock-generator", "jobName"],
      ["cron-flock-command-generator", "jobName"],
      ["cron-idempotency-configuration-generator", "markerDir"],
      ["cron-maintenance-window-generator", "timeZone"],
    ] as const) {
      const t = reliabilityTools[slug];
      await expect(runText(t, { ...t.samples[0], [key]: "x\nrm -rf /" })).rejects.toThrow();
    }
    const t = reliabilityTools["cron-maintenance-window-generator"];
    await expect(runText(t, { ...t.samples[0], windowStart: "25:00" })).rejects.toThrow();
    await expect(runText(reliabilityTools["cron-job-retry-generator"], { noRetryCodes: "0,abc" })).rejects.toThrow();
  });

  it("dependency generator orders steps and rejects cycles and unknown names", async () => {
    const t = reliabilityTools["cron-job-dependency-generator"];
    const md = await runText(t, { steps: "b: run-b after: a\na: run-a" });
    expect(md.indexOf("run_step 'a'")).toBeLessThan(md.indexOf("run_step 'b'"));
    await expect(runText(t, { steps: "a: x after: b\nb: y after: a" })).rejects.toThrow();
    await expect(runText(t, { steps: "a: x after: nope" })).rejects.toThrow();
  });

  it("missed job planner uses the frozen clock and the engine", async () => {
    const t = reliabilityTools["cron-missed-job-recovery-planner"];
    const md = await runText(t, { schedule: "0 2 * * *", lastSuccess: "2026-01-12T02:00:00Z" });
    expect(md).toContain("2026-01-15T12:00:00Z");
    expect(md).toContain("2026-01-13T02:00:00Z");
    await expect(runText(t, { lastSuccess: "2026-02-01T00:00:00Z" })).rejects.toThrow();
    await expect(runText(t, { schedule: "*/0 * * * *" })).rejects.toThrow();
  });

  it("execution order staggers jobs and rejects overflow", async () => {
    const t = reliabilityTools["cron-job-execution-order-generator"];
    const md = await runText(t, t.samples[0]);
    expect(md).toContain("0 1 * * *");
    expect(md).toContain("35 1 * * *");
    await expect(runText(t, { input: "a | 900 | x\nb | 900 | y", start: "01:00" })).rejects.toThrow();
  });

  it("least privilege refuses root and dangerous sudoers commands", async () => {
    const t = reliabilityTools["cron-least-privilege-configuration-generator"];
    await expect(runText(t, { ...t.samples[0], user: "root" })).rejects.toThrow();
    await expect(runText(t, { ...t.samples[0], privilegedCommand: "/usr/bin/rm -rf /*" })).rejects.toThrow();
    await expect(runText(t, { ...t.samples[0], privilegedCommand: "systemctl restart x" })).rejects.toThrow();
  });

  it("distributed lock is sensitive and rejects psql metacharacters", async () => {
    const t = reliabilityTools["cron-distributed-lock-configuration-generator"];
    expect(t.sensitive).toBe(true);
    await expect(runText(t, { ...t.samples[1], command: "echo a:b" })).rejects.toThrow();
    await expect(runText(t, { host: "bad host;x" })).rejects.toThrow();
  });
});
