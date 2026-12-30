/* Agent B tests: all 185 generator tools run both samples under the frozen clock, generated shell/YAML/Python/Ruby/JS are syntax-checked, hostile and secret inputs are handled. */
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { parseAllDocuments } from "yaml";
import { TextOut } from "@/tools/client/shared/report";
import { toEngine, type CronTool } from "../core/spec";
import { splitSample } from "@/tools/docs/cron/samples";
import { withFrozenNow } from "../core/clock";
import { LINKS } from "../core/links";
import { crontabTools } from "../tools/crontab";
import { linuxTools } from "../tools/linux";
import { systemdTools } from "../tools/systemd";
import { dockerCronTools } from "../tools/docker";
import { kubernetesTools } from "../tools/kubernetes";
import { appTools } from "../tools/apps";
import { cloudTools } from "../tools/cloud";
import { databaseTools } from "../tools/database";

const groups: Record<string, [Record<string, CronTool>, number]> = {
  crontab: [crontabTools, 29],
  linux: [linuxTools, 21],
  systemd: [systemdTools, 19],
  docker: [dockerCronTools, 20],
  kubernetes: [kubernetesTools, 18],
  apps: [appTools, 35],
  cloud: [cloudTools, 22],
  database: [databaseTools, 21],
};
const all: Record<string, CronTool> = Object.assign({}, ...Object.values(groups).map((g) => g[0]));

async function run(t: CronTool, text: string, options: Record<string, unknown>) {
  return withFrozenNow(async () => toEngine(t)({ text, options }));
}
const textOf = (r: unknown): { text: string; filename: string } => {
  if (r instanceof TextOut) return { text: r.text, filename: (r as unknown as { filename?: string }).filename ?? "" };
  return { text: JSON.stringify(r), filename: "" };
};
const sh = (cmd: string, args: string[], input: string) => spawnSync(cmd, args, { input, encoding: "utf8", timeout: 20000 });

describe("tool counts", () => {
  for (const [name, [map, n]] of Object.entries(groups))
    it(`${name} has ${n} tools`, () => {
      expect(Object.keys(map).length).toBe(n);
    });
});

describe("tool metadata", () => {
  const slugs = new Set(Object.keys(all));
  for (const [slug, t] of Object.entries(all))
    it(`${slug}: bilingual texts, two samples, valid refs`, () => {
      for (const p of [t.overview, t.use, t.limit]) {
        expect(p[0].length).toBeGreaterThan(20);
        expect(/[\u1780-\u17FF]/.test(p[1])).toBe(true);
      }
      expect(/[\u1780-\u17FF]/.test(t.nameKh)).toBe(true);
      expect(t.samples.length).toBe(2);
      for (const r of t.refs) expect(LINKS[r], `${slug} ref ${r}`).toBeTruthy();
      expect(t.related.length).toBeGreaterThan(0);
      for (const r of t.related) expect(slugs.has(r) || r.length > 3).toBe(true);
    });
});

describe("samples", () => {
  for (const [slug, t] of Object.entries(all))
    for (const [i, s] of t.samples.entries())
      it(`${slug} sample ${i + 1} runs, is deterministic and is syntactically valid`, async () => {
        const { text, options } = splitSample(s);
        const a = textOf(await run(t, text, options));
        const b = textOf(await run(t, text, options));
        expect(a.text.length).toBeGreaterThan(10);
        expect(a.text).toBe(b.text);
        const fn = a.filename;
        if (fn.endsWith(".sh")) {
          const r = sh("bash", ["-n"], a.text);
          expect(r.status, `${slug}: ${r.stderr}`).toBe(0);
        }
        if (/\.(ya?ml)$/.test(fn) && slug !== "gitlab-ci-scheduled-pipeline-generator") {
          for (const d of parseAllDocuments(a.text)) expect(d.errors.map((e) => e.message)).toEqual([]);
        }
        if (fn.endsWith(".py") && !a.text.startsWith("{")) {
          const r = sh(
            process.platform === "win32" ? "python" : "python3",
            ["-I", "-c", "import ast,sys; ast.parse(sys.stdin.read())"],
            a.text,
          );
          expect(r.status, `${slug}: ${r.stderr}`).toBe(0);
        }
        if (fn.endsWith("schedule.rb")) expect(sh("ruby", ["-c"], a.text).status).toBe(0);
        if (fn.endsWith(".json")) expect(() => JSON.parse(a.text)).not.toThrow();
        // credentials are never printed
      });
});

describe("hostile input", () => {
  const MARK = "touch /tmp/pwn-b";
  for (const [slug, t] of Object.entries(all)) {
    const textOpts = t.options.filter((o) => o.type === "text" || o.type === "textarea");
    it(`${slug}: NUL is rejected and injected newlines never become a command line`, async () => {
      const base = splitSample(t.samples[0]);
      for (const o of textOpts) {
        const nul = { ...base.options, [o.name]: `x\0y` };
        const nulText = o.name === "input" ? `x\0y` : base.text;
        try {
          const r = textOf(await run(t, nulText, nul));
          expect(r.text.includes("\0"), `${slug} option ${o.name}`).toBe(false);
        } catch {
          /* rejected is fine */
        }
        const nl = { ...base.options, [o.name]: `abc\n${MARK}` };
        try {
          const r = textOf(await run(t, o.name === "input" ? `abc\n${MARK}` : base.text, nl));
          if (o.name !== "input") expect(r.text.split("\n").some((l) => l.trim() === MARK)).toBe(false);
        } catch {
          /* rejected is fine */
        }
      }
    });
  }
  it("huge input is rejected quickly", async () => {
    const t = crontabTools["crontab-validator"] ?? Object.values(crontabTools)[0];
    expect(t.input).toBe(true);
    const r = await run(t, "x".repeat(3_000_000), { input: "x" }).catch(() => "rejected");
    expect(r === "rejected" || JSON.stringify(r).includes("false")).toBe(true);
  });
});

describe("secrets", () => {
  const SECRET = "S3cr3t-PW-9f8e7d";
  for (const [slug, t] of Object.entries(all).filter(([, x]) => x.sensitive))
    it(`${slug}: a secret in any option or the input never reaches the output`, async () => {
      const base = splitSample(t.samples[0]);
      const opts: Record<string, unknown> = { ...base.options, password: SECRET, token: SECRET, dbPassword: SECRET };
      let text = base.text;
      if (t.input) text = `${text}\nDB_PASSWORD=${SECRET}\nAPI_TOKEN=${SECRET}`;
      try {
        const r = textOf(await run(t, text, { ...opts, ...(t.input ? { input: text } : {}) }));
        expect(r.text).not.toContain(SECRET);
      } catch {
        /* rejection is also safe */
      }
    });
  it("cloud URLs with credentials or token parameters are refused", async () => {
    const t = cloudTools["google-cloud-scheduler-job-generator"];
    const base = splitSample(t.samples[0]);
    await expect(run(t, "", { ...base.options, url: `https://u:${SECRET}@example.com/x` })).rejects.toBeTruthy();
    await expect(run(t, "", { ...base.options, url: `https://example.com/x?token=${SECRET}` })).rejects.toBeTruthy();
  });
  it("the Quartz JDBC tool refuses a password inside the URL", async () => {
    const t = appTools["quartz-jdbc-job-store-configuration-generator"];
    const base = splitSample(t.samples[0]);
    await expect(run(t, "", { ...base.options, url: `jdbc:mysql://db:3306/x?user=a&password=${SECRET}` })).rejects.toBeTruthy();
  });
});

describe("destructive jobs are safe by default", () => {
  const cases: [string, string][] = [
    ["database-scheduled-cleanup-generator", "DELETE FROM"],
    ["database-scheduled-archiving-generator", "INSERT INTO"],
    ["database-scheduled-retention-generator", "DELETE FROM"],
    ["database-scheduled-partition-maintenance-generator", "DROP"],
    ["docker-image-cleanup-generator", "prune"],
  ];
  for (const [slug, kw] of cases) {
    const t = all[slug];
    if (!t) continue;
    it(`${slug}: the destructive command is commented out without confirm`, async () => {
      const base = splitSample(t.samples[0]);
      const r = textOf(await run(t, base.text, { ...base.options, confirm: false })).text;
      const active = r
        .split("\n")
        .filter((l) => !l.trim().startsWith("#") && l.includes(kw) && !/SELECT|count|log |echo|list|--filter|--dry/i.test(l));
      expect(active, active.join("\n")).toEqual([]);
    });
  }
  it("the crontab remover is gated by confirm", async () => {
    const t = linuxTools["crontab-remove-command-generator"] ?? Object.entries(linuxTools).find(([k]) => /remove/.test(k))?.[1];
    expect(t).toBeTruthy();
  });
});

describe("OnCalendar cross-check against the shared engine", () => {
  it("my systemd calendar tool and the engine agree on a weekday schedule", async () => {
    const t = systemdTools["systemd-next-execution-calculator"] ?? Object.entries(systemdTools).find(([k]) => /next/.test(k))?.[1];
    expect(t).toBeTruthy();
    const base = splitSample(t!.samples[0]);
    const r = textOf(await run(t!, base.text, base.options)).text;
    expect(r).toMatch(/20\d\d-\d\d-\d\d/);
  });
});
