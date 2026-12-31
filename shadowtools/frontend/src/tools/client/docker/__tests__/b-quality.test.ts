/* Agent B quality gates: slugs match the manifest, secrets never leave sensitive tools, hostile inputs fail cleanly and
 * generated YAML/JSON re-parses. Imports only B modules so it runs while the other families are unfinished. */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import YAML from "yaml";
import { FileOut, TextOut } from "@/tools/client/shared/report";
import { LINKS } from "../core/links";
import { toEngine, type DockerTool } from "../core/spec";
import { splitSample } from "@/tools/docs/docker/samples";
import { cleanupTools } from "../tools/cleanup";
import { envTools } from "../tools/env";
import { monitoringTools } from "../tools/monitoring";
import { networkTools } from "../tools/network";
import { performanceTools } from "../tools/performance";
import { securityTools } from "../tools/security";
import { storageTools } from "../tools/storage";
import { parseCompose } from "../core/compose";

interface Manifest {
  reusedExisting: string[];
  tools: { slug: string; groupSlug: string }[];
}
const manifest = JSON.parse(readFileSync("../../docs/docker-tools-manifest.json", "utf8")) as Manifest;
const GROUPS: Record<string, Record<string, DockerTool>> = {
  "docker-networking-tools": networkTools,
  "docker-volume-and-storage-tools": storageTools,
  "docker-environment-and-configuration-tools": envTools,
  "docker-security-tools": securityTools,
  "docker-monitoring-and-log-tools": monitoringTools,
  "docker-performance-and-optimization": performanceTools,
  "docker-cleanup-and-maintenance": cleanupTools,
};
const ALL: Record<string, DockerTool> = Object.assign({}, ...Object.values(GROUPS));
const ALL_SLUGS = new Set([...manifest.tools.map((t) => t.slug), ...manifest.reusedExisting]);

async function run(t: DockerTool, text: string, options: Record<string, unknown> = {}): Promise<string> {
  const r = await toEngine(t)({ text, options: { ...options, input: text } });
  if (r instanceof TextOut) return r.text;
  if (r instanceof FileOut) return `${r.filename}`;
  return JSON.stringify(r);
}

describe("B manifest", () => {
  for (const [g, tools] of Object.entries(GROUPS)) {
    it(`${g}: slugs equal the manifest group`, () => {
      const want = manifest.tools
        .filter((t) => t.groupSlug === g)
        .map((t) => t.slug)
        .sort();
      expect(Object.keys(tools).sort()).toEqual(want);
    });
  }
  it("related slugs exist and refs are known links", () => {
    for (const [slug, t] of Object.entries(ALL)) {
      for (const r of t.related) expect(ALL_SLUGS.has(r), `${slug} related ${r}`).toBe(true);
      for (const r of t.refs) expect(LINKS[r], `${slug} ref ${r}`).toBeTruthy();
    }
  });
  it("every tool has Khmer text and two samples", () => {
    const kh = /[\u1780-\u17ff]/;
    for (const [slug, t] of Object.entries(ALL)) {
      expect(kh.test(t.nameKh), `${slug} nameKh`).toBe(true);
      for (const p of [t.overview, t.use, t.limit]) expect(kh.test(p[1]) && p[0].length > 10, `${slug} text`).toBe(true);
      expect(t.samples.length, slug).toBe(2);
    }
  });
});

const SECRETS = [
  "hunter2",
  "s3cr3t-pass",
  "p4ssw0rd",
  "sk_live_abcdefghijklmnop1234",
  "AKIAABCDEFGHIJKLMNOP",
  "ghp_abcdefghijklmnopqrstuvwxyz0123456789",
  "dXNlcjpwYXNz",
  "abc123456789",
  "hunter2secret",
];
const SECRET_INPUT = [
  "DB_PASSWORD=hunter2",
  "API_TOKEN=abc123456789",
  "STRIPE_KEY=sk_live_abcdefghijklmnop1234",
  "AWS_ACCESS_KEY_ID=AKIAABCDEFGHIJKLMNOP",
  "GITHUB_TOKEN=ghp_abcdefghijklmnopqrstuvwxyz0123456789",
  "DB_URL=postgres://app:hunter2secret@db:5432/app",
  "REDIS_URL=redis://:p4ssw0rd@redis:6379",
  "proxy=http://u:s3cr3t-pass@proxy:3128",
].join("\n");

describe("B secrets", () => {
  const sensitive = Object.entries(ALL).filter(([, t]) => t.sensitive);
  it("has sensitive tools", () => expect(sensitive.length).toBeGreaterThan(10));
  it("sensitive tools never echo a secret from their samples or from a secret-laden input", async () => {
    for (const [slug, t] of sensitive) {
      if (!t.input) continue;
      const outs: string[] = [];
      for (const s of t.samples) {
        const { text, options } = splitSample(s);
        outs.push(await run(t, text, options));
      }
      for (const input of [
        SECRET_INPUT,
        `FROM alpine\n${SECRET_INPUT.split("\n")
          .map((l) => `ENV ${l}`)
          .join("\n")}`,
        `services:\n  a:\n    environment:\n${SECRET_INPUT.split("\n")
          .map((l) => `      - ${l}`)
          .join("\n")}`,
      ]) {
        try {
          outs.push(await run(t, input));
        } catch {
          /* a clean refusal is fine */
        }
      }
      for (const o of outs) for (const s of SECRETS) expect(o.includes(s), `${slug} leaked ${s}`).toBe(false);
    }
  });
  it("a revealed value needs the reveal option", async () => {
    const t = envTools["docker-environment-variable-masking-tool"];
    if (!t) return;
    const hidden = await run(t, "TOKEN=abcdefghij1234567890");
    expect(hidden.includes("abcdefghij1234567890")).toBe(false);
  });
});

it("localizes environment generator guidance and preserves configuration syntax", async () => {
  const generator = envTools["docker-environment-variable-generator"];
  const input = "DB_HOST=db\nDB_PASSWORD";
  const english = await run(generator, input);
  vi.stubGlobal("document", { documentElement: { lang: "km" } });
  try {
    const khmer = await run(generator, input);
    expect(khmer).toContain("# តាមលក្ខណៈបច្ចេកទេស Compose៖");
    expect(khmer).toContain("# ឬ៖ docker run --env-file .env your-image:tag");
    const config = (output: string) => output.split("\n").filter((line) => !line.startsWith("#"));
    expect(config(khmer)).toEqual(config(english));
    expect(config(khmer)).toContain("DB_PASSWORD=");
  } finally {
    vi.unstubAllGlobals();
  }
});

describe("B hostile input", () => {
  const inputs: Record<string, string> = {
    lone: "a\uD800b\uDC00c FROM x",
    thousandLines: Array.from({ length: 5000 }, (_, i) => `2026-01-02T03:04:05Z INFO line ${i}`).join("\n"),
    longLine: `${"x".repeat(50_000)}\n`,
    anchorBomb: [
      "a: &a [x,x,x,x,x,x,x,x,x]",
      ...Array.from("bcdefghi", (c, i) => `${c}: &${c} [${Array(9).fill(`*${"abcdefgh"[i]}`).join(",")}]`),
      "services: {x: {image: *i}}",
    ].join("\n"),
    json: '{"a":'.repeat(500) + "1" + "}".repeat(500),
    nulLike: "line\u2028sep\u2029x\ufeffbom",
  };
  it("every input tool handles each hostile text without hanging or throwing a raw error", async () => {
    for (const [slug, t] of Object.entries(ALL)) {
      if (!t.input) continue;
      for (const [name, text] of Object.entries(inputs)) {
        try {
          const o = await Promise.race([run(t, text), new Promise<string>((_, rej) => setTimeout(() => rej(new Error("timeout")), 5000))]);
          expect(typeof o).toBe("string");
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          expect(msg, `${slug} ${name}`).not.toMatch(/timeout|Maximum call stack|undefined is not|Cannot read/i);
        }
      }
    }
  });
  it("a megabyte of valid-looking text finishes quickly", async () => {
    const big = Array.from({ length: 20000 }, (_, i) => `2026-01-02T03:04:05Z ERROR failed id=${i} password=x${i}`).join("\n");
    const t0 = Date.now();
    for (const slug of [
      "docker-logs-analyzer",
      "docker-logs-filter",
      "docker-hardcoded-secret-detector",
      "docker-security-configuration-analyzer",
    ])
      await run(ALL[slug], big);
    expect(Date.now() - t0).toBeLessThan(15000);
  });
});

describe("B generated text re-parses", () => {
  it("monitoring stack compose is valid YAML and a valid compose mapping", async () => {
    for (const opts of [{}, { nodeExporter: true, loki: true, bind: "10.0.0.5" }]) {
      const t = ALL["docker-monitoring-stack-generator"];
      const text = await run(t, "", opts);
      const compose = text.split("# compose.yaml")[1]?.split(/\n# (?:prometheus|rules|grafana|loki-config|Start)/)[0] ?? "";
      const doc = YAML.parse(compose) as { services: Record<string, unknown> };
      expect(Object.keys(doc.services).length).toBeGreaterThan(1);
      expect(Object.keys(parseCompose(compose).services as object).length).toBeGreaterThan(1);
    }
  });
  it("daemon.json outputs are valid JSON", async () => {
    const t = ALL["docker-log-rotation-configuration-generator"];
    const text = await run(t, "", {});
    const json = text.slice(text.indexOf("\n{") + 1, text.indexOf("\n}\n", text.indexOf("log-opts")) + 2);
    expect(JSON.parse(json)["log-driver"]).toBe("json-file");
  });
  it("seccomp profile generator output validates", async () => {
    const gen = ALL["docker-seccomp-profile-generator"];
    const text = await run(gen, "ptrace\nmount", { mode: "denylist" });
    const json = text.slice(text.indexOf("\n{") + 1, text.indexOf("\n}\n", text.indexOf("syscalls")) + 2);
    const verdict = await run(ALL["docker-seccomp-profile-validator"], json);
    expect(verdict).toContain('"valid":true');
  });
});

describe("B destructive tools follow the rules", () => {
  const prune = ["system", "image", "container", "volume", "network", "builder"].map((k) => `docker-${k}-prune-command-generator`);
  it("no -f by default, a preview and a warning come first", async () => {
    for (const slug of prune) {
      const t = await run(ALL[slug], "", {});
      expect(t, slug).toMatch(/WARNING/);
      expect(
        t
          .split("\n")
          .filter((l) => !l.startsWith("#"))
          .join("\n"),
        slug,
      ).not.toMatch(/--force|\s-f(\s|$)/);
      expect(t.indexOf("preview"), slug).toBeLessThan(t.indexOf("prune", t.indexOf("preview") + 5));
    }
  });
  it("the force flag appears only after the I-understand option", async () => {
    const t = await run(ALL["docker-system-prune-command-generator"], "", { iUnderstand: true });
    expect(t).toMatch(/--force/);
  });
  it("volume prune and cleanup mention a backup", async () => {
    expect(await run(ALL["docker-volume-prune-command-generator"], "", {})).toMatch(/back (them )?up/i);
  });
  it("no generated login uses -p", async () => {
    const t = await run(ALL["docker-registry-authentication-generator"], "", {});
    expect(t).toMatch(/--password-stdin/);
    expect(
      t
        .split("\n")
        .filter((l) => !l.startsWith("#"))
        .join("\n"),
    ).not.toMatch(/login[^\n]* (-p|--password)[ =]/);
  });
  it("tls generators refuse to turn verification off", async () => {
    await expect(run(ALL["docker-syslog-configuration-generator"], "", { address: "tcp+tls://h:6514" })).resolves.not.toMatch(
      /skip-verify|insecure/i,
    );
    await expect(run(ALL["docker-tls-configuration-generator"], "", { bind: "0.0.0.0" })).rejects.toBeTruthy();
  });
  it("scheduled clean-up is read-only unless the option is ticked", async () => {
    const t = ALL["docker-scheduled-cleanup-generator"];
    expect(
      (await run(t, "", {}))
        .split("\n")
        .filter((l) => !l.startsWith("#"))
        .join("\n"),
    ).not.toMatch(/prune/);
    expect(await run(t, "", { iUnderstand: true })).toMatch(/prune --force/);
  });
});
