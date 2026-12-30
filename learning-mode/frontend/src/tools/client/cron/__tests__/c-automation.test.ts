import { describe, expect, it } from "vitest";
import { automationTools } from "../tools/automation";
import { bashSyntax, fences, psBalanced, pythonSyntax, python3Available, runText, shellcheck, shellcheckAvailable } from "./c-helpers";

const entries = Object.entries(automationTools);
const sc = shellcheckAvailable();

describe("automation generators", () => {
  it("has 36 tools", () => expect(entries).toHaveLength(36));

  describe.each(entries)("%s", (slug, t) => {
    it.each([0, 1])("sample %i produces valid bash/python/powershell", async (i) => {
      const md = await runText(t, t.samples[i]);
      expect(md.length).toBeGreaterThan(100);
      for (const lang of ["bash", "sh"])
        for (const s of fences(md, lang)) {
          expect(bashSyntax(s), `${slug} bash -n`).toBe("");
          if (sc) expect(shellcheck(s), `${slug} shellcheck`).toBe("");
        }
      if (python3Available()) for (const s of fences(md, "python")) expect(pythonSyntax(s)).toBe("");
      for (const s of fences(md, "powershell")) expect(psBalanced(s), `${slug} powershell balanced`).toBe(true);
      expect(md).not.toMatch(/undefined|\[object Object\]|NaN/);
    });
    it("rejects hostile input without throwing anything but a user error", async () => {
      if (slug === "windows-task-scheduler-configuration-generator") return;
      for (const key of ["jobName", "schedule", "logFile"]) {
        await expect(runText(t, { ...t.samples[0], [key]: "x\nrm -rf /" })).rejects.toThrow();
      }
      await expect(runText(t, { ...t.samples[0], schedule: "* * * *" })).rejects.toThrow();
      await expect(runText(t, { ...t.samples[0], jobName: "a b;c" })).rejects.toThrow();
    });
  });

  it("windows platform output for tools that support it parses balanced", async () => {
    for (const [slug, t] of entries) {
      if (!t.options.some((o) => o.name === "platform")) continue;
      for (const s of t.samples) {
        const md = await runText(t, { ...s, platform: "powershell" });
        expect(fences(md, "powershell").length, slug).toBeGreaterThan(0);
        for (const f of fences(md, "powershell")) expect(psBalanced(f), slug).toBe(true);
      }
    }
  });

  it("destructive tools comment the delete out without the confirmation and activate it with it", async () => {
    const t = automationTools["scheduled-cache-cleanup-generator"];
    const off = await runText(t, { ...t.samples[0], confirm: false });
    const on = await runText(t, { ...t.samples[0], confirm: true });
    expect(off).toContain("# find");
    expect(off).toMatch(/-delete +# tick/);
    expect(on).not.toContain("# find");
    expect(on).toContain("-delete");
    expect(off).toContain("WARNING");
  });

  it("refuses system directories and an empty path guard exists", async () => {
    const t = automationTools["scheduled-cache-cleanup-generator"];
    for (const d of ["/", "/etc", "/home", "/tmp", "relative/dir", "/var/../etc/x", "/a"])
      await expect(runText(t, { ...t.samples[0], cacheDir: d })).rejects.toThrow();
    const md = await runText(t, t.samples[0]);
    expect(md).toContain('case "$CACHE_DIR" in');
  });

  it("never prints a typed secret", async () => {
    const hook = automationTools["scheduled-webhook-generator"];
    const md = await runText(hook, { ...hook.samples[1], webhookUrl: "https://hooks.example.com/services/SECRETTOKEN123" });
    expect(md).not.toContain("SECRETTOKEN123");
    expect(md).toContain("WEBHOOK_URL");
    const api = automationTools["scheduled-api-request-generator"];
    await expect(runText(api, { ...api.samples[1], url: "https://api.example.com/x?token=SECRETQUERY" })).rejects.toThrow();
    await expect(runText(api, { ...api.samples[1], url: "https://user:pw@api.example.com/x" })).rejects.toThrow();
    expect(hook.sensitive).toBe(true);
    expect(api.sensitive).toBe(true);
    expect(automationTools["scheduled-email-notification-generator"].sensitive).toBe(true);
  });

  it("quotes hostile command text so it stays data", async () => {
    const t = automationTools["scheduled-shell-script-generator"];
    const md = await runText(t, { command: "echo 'a'; $(touch /tmp/pwn); `id`" });
    const script = fences(md, "sh")[0];
    expect(bashSyntax(script)).toBe("");
    expect(script).toContain("COMMAND='echo '\\''a'\\''; $(touch /tmp/pwn); `id`'");
  });

  it("windows task scheduler rejects quotes and bad times", async () => {
    const t = automationTools["windows-task-scheduler-configuration-generator"];
    await expect(runText(t, { ...t.samples[0], program: 'C:\\a" /RU x' })).rejects.toThrow();
    await expect(runText(t, { ...t.samples[0], startTime: "25:99" })).rejects.toThrow();
    const md = await runText(t, { ...t.samples[1] });
    expect(md).toContain("/SC MINUTE /MO 15");
  });
});
