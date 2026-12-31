/* Agent C: troubleshooting analyzers match their own samples, handle hostile input and never print secrets. */
import { describe, expect, it, vi } from "vitest";
import { redact } from "../core/c-kit";
import { ALL_RULES } from "../core/c-diag";
import { troubleshootingTools } from "../tools/troubleshooting";
import { run } from "./a-util";

const PATTERN = Object.entries(troubleshootingTools).filter(
  ([slug]) => slug.endsWith("-analyzer") && !/restart-loop|oom|health-check/.test(slug),
);
const text = async (slug: string, input: string, o: Record<string, unknown> = {}) => (await run(troubleshootingTools[slug], input, o)).text;

describe("troubleshooting tools", () => {
  it("has 28 tools", () => expect(Object.keys(troubleshootingTools)).toHaveLength(28));
  it.each([
    ["docker-image-pull-error-analyzer", "manifest unknown: manifest unknown", "ការវិភាគកំហុសទាញ Docker Image", "pull-manifest"],
    [
      "docker-image-push-error-analyzer",
      "tag invalid: tag already exists (immutable tag)",
      "ការវិភាគកំហុស Push Docker Image",
      "push-immutable",
    ],
    [
      "docker-compose-error-analyzer",
      "yaml: line 7: mapping values are not allowed in this context",
      "ការវិភាគកំហុស Docker Compose",
      "compose-yaml",
    ],
    [
      "docker-compose-dependency-error-analyzer",
      "dependency failed to start: container db is unhealthy",
      "ការវិភាគកំហុសភាពអាស្រ័យ Docker Compose",
      "health-unhealthy",
    ],
  ])("localizes the heading of %s while preserving the diagnostic identifier", async (slug, input, title, rule) => {
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    try {
      const report = await text(slug, input);
      expect(report.split("\n")[0]).toBe(`# ${title}`);
      expect(report).toContain(`## 1. ${rule} (error)`);
      expect(report).toContain(input);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it.each([
    ["docker-error-analyzer", "ការវិភាគកំហុស Docker", "compose-name-conflict"],
    ["docker-disk-space-error-analyzer", "ការវិភាគកំហុសទំហំថាស Docker", "disk-full"],
    ["docker-environment-variable-error-analyzer", "ការវិភាគកំហុសអថេរបរិស្ថាន Docker", "env-missing-var"],
    ["docker-daemon-connection-error-analyzer", "ការវិភាគកំហុសតភ្ជាប់ Docker Daemon", "daemon-not-running"],
    ["docker-port-binding-error-analyzer", "ការវិភាគកំហុសចងច្រក Docker", "port-allocated"],
    ["docker-registry-authentication-error-analyzer", "ការវិភាគកំហុសផ្ទៀងផ្ទាត់អត្តសញ្ញាណ Registry", "auth-unauthorized"],
    ["docker-proxy-connection-error-analyzer", "ការវិភាគកំហុសតភ្ជាប់ Proxy", "net-refused"],
    ["docker-selinux-permission-error-analyzer", "ការវិភាគកំហុសសិទ្ធិ SELinux", "selinux-denied"],
  ])("renders the Khmer heading for %s", async (slug, title, rule) => {
    const { input } = troubleshootingTools[slug].samples[0];
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    try {
      const report = await text(slug, String(input));
      expect(report.split("\n")[0]).toBe(`# ${title}`);
      expect(report).toContain(`## 1. ${rule} (`);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("rules have unique ids, Khmer text and valid regexes", () => {
    const ids = new Set<string>();
    for (const r of ALL_RULES) {
      expect(ids.has(r.id), r.id).toBe(false);
      ids.add(r.id);
      expect(r.c[1], r.id).toMatch(/[\u1780-\u17ff]/);
      expect(r.f.length, r.id).toBeGreaterThan(0);
      for (const f of r.f) expect(f[1], r.id).toMatch(/[\u1780-\u17ff]/);
      for (const c of r.cmd ?? []) expect(c, r.id).not.toMatch(/\b(rm|prune|kill|force|-f\b|--force|volume rm|system prune|docker run)\b/);
    }
  });
  it.each(PATTERN.flatMap(([slug, t]) => t.samples.map((s, i) => [slug, i, (s as { input: string }).input] as const)))(
    "%s sample %i matches a known pattern",
    async (slug, _i, input) => {
      const out = await text(slug, input);
      expect(out).not.toContain("No known pattern matched");
      expect(out).toMatch(/Likely cause|What to do|##/);
    },
  );
  it("matching is not catastrophic on long hostile lines", async () => {
    const evil = `${"a".repeat(1900)}Cannot connect to the Docker daemon ${" ".repeat(50)}`;
    const t0 = Date.now();
    await text("docker-error-analyzer", `${evil}\n`.repeat(200));
    expect(Date.now() - t0).toBeLessThan(5000);
  });
  it("rejects NUL, empty, too many lines and over-long lines", async () => {
    const t = "docker-error-analyzer";
    await expect(text(t, "a\u0000b")).rejects.toThrow();
    await expect(text(t, "")).rejects.toThrow();
    await expect(text(t, "x\n".repeat(100_001))).rejects.toThrow();
    await expect(text(t, "y".repeat(200_000))).rejects.toThrow();
  });
  it("handles a 1 MB log and lone surrogates", async () => {
    const out = await text(
      "docker-error-analyzer",
      `${"INFO started ok\n".repeat(60_000)}Bind for 0.0.0.0:8080 failed: port is already allocated\n\ud800 broken`,
    );
    expect(out).toContain("8080");
  });
  it("masks credentials in matched lines and in the report", async () => {
    const t =
      "Error response from daemon: Get https://user:s3cr3tpass@registry.example.com/v2/: unauthorized password=hunter2 token=ghp_abcdefghijklmnopqrstuvwxyz0123456789";
    for (const slug of [
      "docker-registry-authentication-error-analyzer",
      "docker-error-analyzer",
      "docker-troubleshooting-report-generator",
    ]) {
      const out = await text(slug, t);
      expect(out, slug).not.toContain("s3cr3tpass");
      expect(out, slug).not.toContain("hunter2");
      expect(out, slug).not.toContain("ghp_abcdefghijklmnopqrstuvwxyz0123456789");
    }
  });
  it("redact covers common secret shapes", () => {
    for (const s of [
      "Authorization: Bearer abcdefghijklmnop1234",
      "AKIAABCDEFGHIJKLMNOP",
      "glpat-abcdefghij1234567890",
      "dckr_pat_abcdefghijklmnop",
      "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----",
    ]) {
      const r = redact(s);
      expect(r.length).toBeLessThanOrEqual(s.length + 10);
      expect(r).not.toContain("abcdefghij");
    }
  });
});

describe("exit code lookup", () => {
  it("localizes report headings and preserves standard signal names in Khmer", async () => {
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    try {
      const report = await text("docker-container-exit-code-lookup", "127\n137\n42\n138");
      expect(report.split("\n")[0]).toBe("# កូដចាកចេញ");
      expect(report).toContain("## 127: រកពាក្យបញ្ជាមិនឃើញ");
      expect(report).toContain("## 137: SIGKILL (128+9)");
      expect(report).toContain("## 42: កំណត់ដោយកម្មវិធី");
      expect(report).toContain("## 138: សញ្ញា 10 (128+10)");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("explains known codes, signals and application codes", async () => {
    const out = await text("docker-container-exit-code-lookup", "137\n143\n130\n139\n127\n42\n255");
    expect(out).toContain("SIGKILL");
    expect(out).toContain("SIGTERM");
    expect(out).toContain("SIGINT");
    expect(out).toContain("SIGSEGV");
    expect(out).toContain("command not found");
    expect(out).toContain("application-defined");
    await expect(text("docker-container-exit-code-lookup", "no numbers here")).rejects.toThrow();
  });
});

describe("inspect based analyzers", () => {
  const inspect = (c: unknown) => JSON.stringify([c]);
  it("restart loop reads only the fields it needs and never prints environment variables", async () => {
    const out = await text(
      "docker-container-restart-loop-analyzer",
      inspect({
        Name: "/w",
        RestartCount: 9,
        Config: { Env: ["DB_PASSWORD=hunter2topsecret"] },
        State: {
          Status: "restarting",
          ExitCode: 137,
          OOMKilled: true,
          StartedAt: "2026-01-01T00:00:00Z",
          FinishedAt: "2026-01-01T00:00:03Z",
        },
        HostConfig: { RestartPolicy: { Name: "always" } },
      }),
    );
    expect(out).not.toContain("hunter2topsecret");
    expect(out).toContain("137");
    expect(out).toMatch(/OOM|memory/i);
  });
  it("OOM analyzer computes the pasted usage percentage", async () => {
    const out = await text("docker-container-oom-error-analyzer", "NAME CPU % MEM USAGE / LIMIT MEM %\napi 1% 450MiB / 500MiB 90%");
    expect(out).toContain("90%");
  });
  it("health analyzer masks probe output", async () => {
    const out = await text(
      "docker-container-health-check-error-analyzer",
      inspect({
        Name: "/a",
        Config: { Healthcheck: { Test: ["CMD", "curl", "http://u:pw12345@x"] } },
        State: { Health: { Status: "unhealthy", FailingStreak: 3, Log: [{ ExitCode: 1, Output: "token=abcdef123456" }] } },
      }),
    );
    expect(out).not.toContain("pw12345");
    expect(out).not.toContain("abcdef123456");
  });
  it("inspect JSON that is not an array or is malformed does not crash", async () => {
    for (const s of ["{", "[1,2,3]", '{"State": 5}', "null", "[[]]"])
      await expect(text("docker-container-restart-loop-analyzer", s)).resolves.toBeTypeOf("string");
  });
});

describe("script generators", () => {
  it("connectivity diagnostic accepts only host:port targets", async () => {
    const t = "docker-container-connectivity-diagnostic-generator";
    await expect(text(t, "db:5432; id")).rejects.toThrow();
    await expect(text(t, "db:99999")).rejects.toThrow();
    expect(await text(t, "db:5432")).toContain("getent");
  });
  it("system diagnostic script is read-only and keeps inspect off by default", async () => {
    const out = await text("docker-system-diagnostic-script-generator", "", {});
    expect(out).not.toMatch(/\b(rm|prune|kill|rmi|stop|volume rm)\b/);
    expect(out).not.toContain("docker inspect");
    expect(await text("docker-system-diagnostic-script-generator", "", { inspect: true })).toContain("contains environment variables");
  });
});
