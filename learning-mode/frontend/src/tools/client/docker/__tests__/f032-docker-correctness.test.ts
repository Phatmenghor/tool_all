import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
/* F032-F034 correctness: independent oracles (bash -n, JSON.parse, js-yaml + Compose Specification rules) over every sample. */
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { load, loadAll } from "js-yaml";
import { DOCKER_TOOLS, DOCKER_ENGINES } from "..";
import { splitSample } from "@/tools/docs/docker/samples";
import { TextOut } from "../../shared/report";

const SLUGS = [
  "docker-buildx-cache-cleanup-generator",
  "docker-buildx-configuration-generator",
  "docker-buildx-installation-command-generator",
  "docker-cadvisor-configuration-generator",
  "docker-canary-deployment-configuration-generator",
  "docker-capability-configuration-generator",
  "docker-capability-drop-generator",
  "docker-centos-stream-setup-generator",
  "docker-ci-cd-configuration-validator",
  "docker-ci-cd-pipeline-analyzer",
  "docker-ci-cd-rollback-pipeline-generator",
  "docker-circleci-configuration-generator",
  "docker-cis-benchmark-checklist",
  "docker-cleanup-impact-analyzer",
  "docker-cleanup-preview-tool",
  "docker-cleanup-script-generator",
  "docker-command-builder",
  "docker-command-to-ansible-task",
  "docker-command-to-bash",
  "docker-command-to-ci-cd-pipeline",
  "docker-command-to-powershell",
  "docker-command-to-systemd-service",
  "docker-command-to-windows-cmd",
  "docker-compose-circular-dependency-detector",
  "docker-compose-command-generator",
  "docker-compose-comparison",
  "docker-compose-config-generator",
  "docker-compose-dependency-analyzer",
  "docker-compose-dependency-visualizer",
  "docker-compose-deployment-script-generator",
  "docker-compose-development-configuration-generator",
  "docker-compose-editor",
  "docker-compose-environment-generator",
  "docker-compose-environment-variable-extractor",
  "docker-compose-environment-variable-validator",
  "docker-compose-formatter",
  "docker-compose-health-check-generator",
  "docker-compose-installation-command-generator",
  "docker-compose-json-to-yaml",
  "docker-compose-legacy-configuration-migrator",
  "docker-compose-linter",
  "docker-compose-merger",
  "docker-compose-network-generator",
  "docker-compose-optimizer",
  "docker-compose-override-generator",
  "docker-compose-performance-analyzer",
  "docker-compose-port-conflict-detector",
  "docker-compose-port-mapping-generator",
  "docker-compose-production-configuration-generator",
  "docker-compose-profile-generator",
];
const TOP = new Set(["name", "version", "include", "services", "networks", "volumes", "secrets", "configs", "models"]);
const RESTART = /^(no|always|unless-stopped|on-failure(:\d+)?)$/;
const SVC_KEYS_BAD = ["container-name", "env_files"];

async function out(slug: string, i: number): Promise<string> {
  const { text, options } = splitSample(DOCKER_TOOLS[slug].samples[i]);
  const r = await DOCKER_ENGINES[slug]({ text, options });
  return r instanceof TextOut ? r.text : JSON.stringify(r);
}

/** Compose Specification rules a parser can check without a daemon. */
const FRAGMENT = new Set([
  "docker-compose-override-generator",
  "docker-container-graceful-shutdown-configuration-generator",
  "docker-cpu-resource-calculator",
  "docker-env-file-to-yaml",
]);
export function composeProblems(doc: any, fragment = false): string[] {
  const p: string[] = [];
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return ["not a mapping"];
  for (const k of Object.keys(doc)) if (!TOP.has(k) && !k.startsWith("x-")) p.push(`unknown top-level key ${k}`);
  const svcs = doc.services ?? {};
  const declaredVol = new Set(Object.keys(doc.volumes ?? {}));
  const declaredNet = new Set(Object.keys(doc.networks ?? {}));
  const declaredSec = new Set(Object.keys(doc.secrets ?? {}));
  const declaredCfg = new Set(Object.keys(doc.configs ?? {}));
  for (const [n, s] of Object.entries<any>(svcs)) {
    if (!s || typeof s !== "object") {
      p.push(`${n}: not a mapping`);
      continue;
    }
    if (!fragment && !s.image && !s.build && !s.extends) p.push(`${n}: no image/build`);
    for (const b of SVC_KEYS_BAD) if (b in s) p.push(`${n}: bad key ${b}`);
    if (s.restart !== undefined && !RESTART.test(String(s.restart))) p.push(`${n}: restart ${s.restart}`);
    for (const pt of s.ports ?? [])
      if (typeof pt === "string" && !/^((\d{1,3}(\.\d{1,3}){3}|\[[^\]]+\]):)?(\d+(-\d+)?:)?\d+(-\d+)?(\/(tcp|udp))?$/.test(pt))
        p.push(`${n}: port ${pt}`);
    const dep = Array.isArray(s.depends_on) ? s.depends_on : Object.keys(s.depends_on ?? {});
    for (const d of dep) if (!(d in svcs)) p.push(`${n}: depends_on unknown ${d}`);
    for (const v of s.volumes ?? []) {
      const src = typeof v === "string" ? v.split(":")[0] : v.source;
      const isNamed = typeof v === "string" ? v.includes(":") && /^[A-Za-z0-9][\w.-]*$/.test(src) : v.type === "volume" && v.source;
      if (isNamed && !declaredVol.has(src)) p.push(`${n}: volume ${src} not declared`);
    }
    const nets = Array.isArray(s.networks) ? s.networks : Object.keys(s.networks ?? {});
    for (const x of nets) if (x !== "default" && !declaredNet.has(x)) p.push(`${n}: network ${x} not declared`);
    for (const x of s.secrets ?? []) {
      const k = typeof x === "string" ? x : x.source;
      if (!declaredSec.has(k)) p.push(`${n}: secret ${k} not declared`);
    }
    for (const x of s.configs ?? []) {
      const k = typeof x === "string" ? x : x.source;
      if (!declaredCfg.has(k)) p.push(`${n}: config ${k} not declared`);
    }
    const hc = s.healthcheck;
    if (hc)
      for (const k of Object.keys(hc))
        if (!["test", "interval", "timeout", "retries", "start_period", "start_interval", "disable"].includes(k))
          p.push(`${n}: healthcheck key ${k}`);
  }
  return p;
}

/** The first YAML block that starts at a column-0 `services:` line, ending at the first blank line followed by a non-indented line. */
function servicesBlock(t: string): string | null {
  const lines = t.split("\n");
  const s0 = lines.findIndex((l) => l === "services:");
  const x0 = lines.findIndex((l) => /^x-[\w-]+:/.test(l));
  const s = x0 >= 0 && x0 < s0 ? x0 : s0;
  if (s0 < 0) return null;
  const keep: string[] = [];
  for (let i = s; i < lines.length; i++) {
    const l = lines[i];
    if (l !== "" && !/^\s/.test(l) && !/^(services|networks|volumes|secrets|configs|name|x-[\w-]+):/.test(l)) break;
    keep.push(l);
  }
  return keep.join("\n");
}

const PLAIN_SHELL = new Set([
  "docker-command-builder",
  "docker-command-to-bash",
  "docker-container-backup-command-generator",
  "docker-container-ulimit-generator",
  "docker-container-pid-limit-generator",
  "docker-container-resource-limit-generator",
  "docker-compose-command-generator",
  "docker-container-configuration-generator",
  "docker-compose-to-docker-run",
  "docker-buildx-installation-command-generator",
  "docker-compose-installation-command-generator",
  "docker-container-restore-command-generator",
  "docker-cron-job-generator",
]);
export const rows: { slug: string; i: number; oracle: string }[] = [];
const hasFail: string[] = [];

describe("F032-F034 independent oracles over every sample", () => {
  for (const slug of SLUGS) {
    it(slug, async () => {
      expect(DOCKER_TOOLS[slug], slug).toBeTruthy();
      for (const i of [0, 1]) {
        const o = await out(slug, i);
        expect(o.trim().length, `${slug}#${i} empty`).toBeGreaterThan(0);
        const t = o.trim();
        const used: string[] = [];
        if (/^#!\/(usr\/bin\/env bash|bin\/bash|bin\/sh)/.test(t)) {
          const sh = t.includes("bin/sh") ? "sh" : "bash";
          const r = spawnSync(sh, ["-n"], { input: o, encoding: "utf8" });
          expect(r.status, `${slug}#${i} ${sh} -n: ${r.stderr}`).toBe(0);
          used.push(`${sh} -n`);
        }
        if (/^[[{]\s*["{\]\n]/.test(t)) {
          expect(() => JSON.parse(t.split(/\n\n# /)[0]), `${slug}#${i} JSON`).not.toThrow();
          used.push("JSON.parse");
        } else {
          const blk = /^(\s*#.*\n)*services:/m.test(o) && !/=====/.test(o) ? servicesBlock(o) : null;
          if (blk) {
            const doc = load(blk) as any;
            if (Array.isArray(doc?.services)) used.push("js-yaml (GitLab services list)");
            else {
              const pr = composeProblems(doc, FRAGMENT.has(slug));
              expect(pr, `${slug}#${i} compose problems`).toEqual([]);
              used.push("js-yaml+compose-spec");
            }
          }
        }
        if (PLAIN_SHELL.has(slug) && !used.some((u) => u.endsWith("-n"))) {
          const sh = spawnSync("bash", ["-n"], { input: o.split("\n\n# Compose")[0].split("\n\n# 2) systemd")[0], encoding: "utf8" });
          expect(sh.status, `${slug}#${i} bash -n: ${sh.stderr}`).toBe(0);
          used.push("bash -n");
        }
        if (/=====\s*file:/.test(o)) {
          const parts = o.split(/^# ===== file: (.+?) =====\n/m);
          for (let k = 1; k < parts.length; k += 2) {
            if (!/\.ya?ml$/.test(parts[k]) || parts[k + 1].includes("{{")) continue;
            expect(() => loadAll(parts[k + 1]), `${slug}#${i} ${parts[k]}`).not.toThrow();
            used.push(`js-yaml ${parts[k]}`);
          }
        }
        rows.push({ slug, i, oracle: used.join("+") || "none" });
        if (!used.length) hasFail.push(`${slug}#${i}`);
      }
    });
  }
  it("report", () => {
    writeFileSync(join(tmpdir(), "f032-oracle-rows.json"), JSON.stringify(rows));
  });
});
void loadAll;

const run = async (slug: string, options: Record<string, unknown> = {}, text = ""): Promise<string> => {
  const r = await DOCKER_ENGINES[slug]({ text, options: { ...(text ? { input: text } : {}), ...options } });
  return r instanceof TextOut ? r.text : JSON.stringify(r);
};
const rejects = async (slug: string, options: Record<string, unknown>, text = ""): Promise<void> => {
  await expect(run(slug, options, text)).rejects.toBeTruthy();
};
const words = (t: string): string[] => t.replace(/\\\n/g, " ").split(/\s+/).filter(Boolean);
const yaml = (t: string): any =>
  load(
    t
      .split("\n")
      .filter((l) => !l.startsWith("#"))
      .join("\n"),
  );

describe("F032 known answers (hand derived)", () => {
  it("compose-command-generator: tokens, empty files, validation", async () => {
    const o = await run("docker-compose-command-generator", {
      composeFiles: "compose.yaml\ncompose.prod.yaml",
      projectName: "shop",
      verb: "up",
      detach: true,
      wait: true,
      removeOrphans: true,
      buildUp: true,
    });
    expect(words(o)).toEqual(
      "docker compose -f compose.yaml -f compose.prod.yaml -p shop up --detach --build --wait --remove-orphans".split(" "),
    );
    expect(words(await run("docker-compose-command-generator", { composeFiles: "", multiline: false }))).toEqual([
      "docker",
      "compose",
      "up",
      "--detach",
    ]);
    await rejects("docker-compose-command-generator", { projectName: "Bad Name!" });
    await rejects("docker-compose-command-generator", { verb: "down", volumesDown: true });
    await rejects("docker-compose-command-generator", { verb: "exec", services: "" });
  });
  it("command-builder keeps every flag in order", async () => {
    const o = await run("docker-command-builder", {
      subcommand: "run",
      flags: "-d\n--name web\n-p 127.0.0.1:8080:80\n--restart unless-stopped",
      arguments: "nginx:1.27-alpine",
    });
    expect(words(o)).toEqual("docker run -d --name web -p 127.0.0.1:8080:80 --restart unless-stopped nginx:1.27-alpine".split(" "));
    expect(spawnSync("bash", ["-n"], { input: o }).status).toBe(0);
  });
  it("shell dialect conversion: bash, PowerShell and cmd", async () => {
    const cmd = 'docker run --rm -v "$(pwd)":/app -w /app node:22 npm test';
    const ps = await run("docker-command-to-powershell", { from: "bash", paths: "keep" }, cmd);
    expect(ps).toContain('-v "${PWD}:/app"');
    expect(ps).not.toContain("$(pwd)");
    const w = await run("docker-command-to-windows-cmd", { from: "bash", paths: "keep" }, cmd);
    expect(w).toContain('-v "%cd%:/app"');
    expect(
      w
        .split(/\r?\n/)
        .filter(Boolean)
        .slice(0, -1)
        .every((l) => l.endsWith(" ^")),
    ).toBe(true);
    const b = await run(
      "docker-command-to-bash",
      { from: "powershell", paths: "keep" },
      "docker run --rm -it -v ${PWD}:/app -w /app node:22 npm test",
    );
    expect(b).toContain('-v "$(pwd):/app"');
    expect(spawnSync("bash", ["-n"], { input: b }).status).toBe(0);
  });
  it("capability-drop: Docker default capability set from the docs", async () => {
    const o = await run("docker-capability-drop-generator", { mode: "all" });
    expect(yaml(o.split("# Compose Specification:")[1].split("# Docker's default")[0]).services.app.cap_drop).toEqual(["ALL"]);
    const dflt = /# Docker's default capability set: (.+)\./.exec(o)![1].split(", ");
    expect(dflt).toEqual([
      "CHOWN",
      "DAC_OVERRIDE",
      "FSETID",
      "FOWNER",
      "MKNOD",
      "NET_RAW",
      "SETGID",
      "SETUID",
      "SETFCAP",
      "SETPCAP",
      "NET_BIND_SERVICE",
      "SYS_CHROOT",
      "KILL",
      "AUDIT_WRITE",
    ]);
  });
  it("capability-configuration: drop ALL then add exactly the requested list", async () => {
    const o = await run("docker-capability-configuration-generator", {}, "NET_BIND_SERVICE\nCHOWN\nSETUID\nSETGID");
    const svc = load(servicesBlock(o)!) as any;
    expect(svc.services.app.cap_drop).toEqual(["ALL"]);
    expect(svc.services.app.cap_add).toEqual(["NET_BIND_SERVICE", "CHOWN", "SETUID", "SETGID"]);
    expect(o).toContain("--cap-add SETGID");
  });
  it("compose-merger: later file wins for scalars, maps merge, ports append", async () => {
    const base = "services:\n  web:\n    image: nginx\n    ports: ['80:80']\n    environment: [A=1]\n";
    const other = "services:\n  web:\n    image: nginx:1.27\n    ports: ['443:443']\n    environment:\n      B: '2'\n";
    expect(load(await run("docker-compose-merger", { other }, base))).toEqual({
      services: { web: { image: "nginx:1.27", environment: { A: "1", B: "2" }, ports: ["80:80", "443:443"] } },
    });
    await rejects("docker-compose-merger", { other }, "");
  });
  it("compose-json-to-yaml round-trips and rejects bad JSON", async () => {
    const j = { services: { web: { image: "nginx", ports: ["8080:80"], environment: { A: "1" } } } };
    expect(load(await run("docker-compose-json-to-yaml", {}, JSON.stringify(j)))).toEqual(j);
    await rejects("docker-compose-json-to-yaml", {}, "{not json");
    await rejects("docker-compose-json-to-yaml", {}, "");
  });
  it("compose-legacy migrator: v1 flat file to services (links to depends_on, net to network_mode)", async () => {
    const o = await run(
      "docker-compose-legacy-configuration-migrator",
      {},
      "web:\n  image: nginx\n  links:\n    - db\n  net: host\n  mem_limit: 256m\ndb:\n  image: postgres:17\n",
    );
    expect(load(o)).toEqual({
      services: { web: { image: "nginx", network_mode: "host", depends_on: ["db"], mem_limit: "256m" }, db: { image: "postgres:17" } },
    });
  });
  it("compose-port-mapping: loopback binding by default, bad ports rejected", async () => {
    const d = yaml(await run("docker-compose-port-mapping-generator", { service: "web", image: "nginx:1.27-alpine" }, "8080:80\n443:443"));
    expect(d.services.web.ports).toEqual(["127.0.0.1:8080:80", "127.0.0.1:443:443"]);
    await rejects("docker-compose-port-mapping-generator", { service: "web", image: "nginx" }, "8080:abc");
    await rejects("docker-compose-port-mapping-generator", { service: "web", image: "nginx" }, "70000:80");
  });
  it("compose-profile-generator: profiles per service, services without = always on", async () => {
    const d = yaml(await run("docker-compose-profile-generator", {}, "web\nadminer=debug\ntests=test"));
    expect(d.services.web.profiles).toBeUndefined();
    expect(d.services.adminer.profiles).toEqual(["debug"]);
    expect(d.services.tests.profiles).toEqual(["test"]);
  });
  it("circular dependency detector: finds a->b->c->a, none in a DAG", async () => {
    const cyc = JSON.parse(
      await run(
        "docker-compose-circular-dependency-detector",
        {},
        "services:\n  a: {image: x, depends_on: [b]}\n  b: {image: y, depends_on: [c]}\n  c: {image: z, depends_on: [a]}\n",
      ),
    );
    expect(cyc.hasCycle).toBe(true);
    expect(cyc.cycles).toEqual(["a -> b -> c -> a"]);
    expect(cyc.edges).toBe(3);
    const dag = JSON.parse(
      await run("docker-compose-circular-dependency-detector", {}, "services:\n  a: {image: x, depends_on: [b]}\n  b: {image: y}\n"),
    );
    expect(dag.hasCycle).toBe(false);
    const self = JSON.parse(await run("docker-compose-circular-dependency-detector", {}, "services:\n  a: {image: x, depends_on: [a]}\n"));
    expect(self.hasCycle).toBe(true);
    await rejects("docker-compose-circular-dependency-detector", {}, "");
  });
  it("compose-comparison: exact changed paths, identical files", async () => {
    const a = "services:\n  web:\n    image: nginx:1.27\n    ports: ['8080:80']\n";
    const b = "services:\n  web:\n    image: nginx:1.28\n    ports: ['9090:80']\n";
    const r = JSON.parse(await run("docker-compose-comparison", { other: b }, a));
    expect(r.differences).toBe(2);
    expect(r.changes.map((c: any) => [c.path, c.before, c.after])).toEqual([
      ["services.web.image", "nginx:1.27", "nginx:1.28"],
      ["services.web.ports", ["8080:80"], ["9090:80"]],
    ]);
    expect(JSON.parse(await run("docker-compose-comparison", { other: a }, a)).identical).toBe(true);
  });
  it("compose environment variable validator: required-empty, default, unused", async () => {
    const r = JSON.parse(
      await run(
        "docker-compose-environment-variable-validator",
        { env: "DB_PASSWORD=\nUNUSED=1\nTZ=UTC" },
        "services:\n  db:\n    image: postgres:${PG_TAG:-17}\n    environment:\n      POSTGRES_PASSWORD: ${DB_PASSWORD:?set DB_PASSWORD}\n      TZ: ${TZ}\n",
      ),
    );
    expect(r.valid).toBe(false);
    expect(r.problems).toEqual(["DB_PASSWORD: empty (required)"]);
    expect(r.unusedInEnv).toEqual(["UNUSED"]);
    expect(r.referenced).toBe(3);
    const ok = JSON.parse(
      await run(
        "docker-compose-environment-variable-validator",
        { env: "DB_PASSWORD=x\nTZ=UTC" },
        "services:\n  db:\n    image: postgres\n    environment:\n      A: ${DB_PASSWORD:?m}\n      TZ: ${TZ}\n",
      ),
    );
    expect(ok.valid).toBe(true);
  });
  it("compose environment variable extractor: required, default and masked secrets", async () => {
    const r = JSON.parse(
      await run(
        "docker-compose-environment-variable-extractor",
        {},
        "services:\n  api:\n    image: x\n    environment:\n      DB_PASSWORD: ${DB_PASSWORD:?required}\n      DB_HOST: db\n  db:\n    image: postgres:${PG_TAG:-17}\n",
      ),
    );
    expect(r.interpolated).toEqual([
      { name: "DB_PASSWORD", required: true, usedIn: ["services.api.environment.DB_PASSWORD"] },
      { name: "PG_TAG", default: "17", required: false, usedIn: ["services.db.image"] },
    ]);
    expect([...r.serviceEnvironment[0].variables].sort((a: any, b: any) => a.name.localeCompare(b.name))).toEqual([
      { name: "DB_HOST", value: "db" },
      { name: "DB_PASSWORD", value: "***" },
    ]);
  });
  it("override generator output merges with its base into a valid Compose file", async () => {
    const base = "services:\n  web:\n    build: ./web\n    ports: ['8080:80']\n  db:\n    image: postgres:17\n    ports: ['5432:5432']\n";
    const ov = await run("docker-compose-override-generator", { environment: "development" }, base);
    const merged = load(
      await run(
        "docker-compose-merger",
        {
          other: ov
            .split("\n")
            .filter((l) => !l.startsWith("#"))
            .join("\n"),
        },
        base,
      ),
    ) as any;
    expect(composeProblems(merged)).toEqual([]);
    expect(Object.keys(merged.services)).toEqual(["web", "db"]);
    expect(yaml(ov).services.web.ports).toEqual(["127.0.0.1:8080:80"]);
  });
  it("canary: split percentage and invalid values", async () => {
    const o = await run("docker-canary-deployment-configuration-generator", {
      name: "api",
      percent: 25,
      stableImage: "acme/api:1.0.0",
      canaryImage: "acme/api:1.1.0",
      containerPort: 3000,
      listen: 8080,
    });
    expect(o).toMatch(/25%\s+api_canary;/);
    expect(o).toContain("listen 8080;");
    await rejects("docker-canary-deployment-configuration-generator", { percent: 0 });
    await rejects("docker-canary-deployment-configuration-generator", { percent: 100 });
  });
  it("cadvisor: port, bind and housekeeping reach the command", async () => {
    const o = await run("docker-cadvisor-configuration-generator", { bind: "0.0.0.0", port: 8081, housekeeping: "10s" });
    expect(o).toContain("-p 0.0.0.0:8081:8080");
    expect(o).toContain("--housekeeping_interval=10s");
    await rejects("docker-cadvisor-configuration-generator", { port: 70000 });
  });
  it("buildx cache cleanup: filter and --all, destructive warning present", async () => {
    const o = await run("docker-buildx-cache-cleanup-generator", { until: "168h", all: true });
    const pr = words(o.slice(o.indexOf("docker buildx prune \\")).split("\n\n")[0]);
    expect(pr).toEqual(["docker", "buildx", "prune", "--all", "--filter", "until=168h"]);
    expect(o).toContain("WARNING");
    expect(spawnSync("bash", ["-n"], { input: o }).status).toBe(0);
  });
});

describe("F032 empty and hostile input never crashes with an engine bug", () => {
  const BAD = [new TypeError().name, new ReferenceError().name, new RangeError().name];
  for (const slug of SLUGS) {
    it(slug, async () => {
      for (const text of ["", "   \n", "{{{ ::: \u0000 ]]]", "a".repeat(5000), "services: [", "x: &a [*a]"]) {
        try {
          await DOCKER_ENGINES[slug]({ text, options: { input: text } });
        } catch (e) {
          expect(BAD, `${slug} on ${JSON.stringify(text.slice(0, 20))}: ${(e as Error).message}`).not.toContain((e as Error).name);
        }
      }
    });
  }
});
