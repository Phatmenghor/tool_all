/* A03: Compose outputs must be accepted by the real `docker compose config` parser (read-only) and contain the values
 * the Compose specification gives for the inputs. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { output } from "./a03-util";

/** Parsed model from `docker compose config --format json`. Nothing is created or started. */
function model(yaml: string, base?: string): Record<string, any> {
  const dir = mkdtempSync(join(tmpdir(), "a03-compose-"));
  try {
    // only the YAML document: generated outputs may append shell commands after it
    const from = yaml.search(/^(name|services|networks|volumes|secrets|configs):/m);
    expect(from, yaml).toBeGreaterThanOrEqual(0);
    const body: string[] = [];
    for (const l of yaml.slice(from).split("\n")) {
      if (l === "" || /^[ \t#-]/.test(l) || /^[A-Za-z_][\w.-]*:(\s|$)/.test(l)) body.push(l);
      else break;
    }
    writeFileSync(join(dir, "compose.yaml"), body.join("\n"));
    const files = ["-f", join(dir, "compose.yaml")];
    if (base) {
      writeFileSync(join(dir, "base.yaml"), base);
      files.unshift("-f", join(dir, "base.yaml"));
    }
    // ${NAME:?message} variables are required on purpose: give them a placeholder value
    const env = { ...process.env, ...Object.fromEntries([...yaml.matchAll(/\$\{(\w+):\?/g)].map((x) => [x[1], "x"])) };
    for (const f of [".env", "app.env"]) writeFileSync(join(dir, f), "");
    const r = spawnSync("docker", ["compose", "-p", "a03", ...files, "--profile", "*", "config", "--format", "json"], {
      cwd: dir,
      encoding: "utf8",
      env,
    });
    expect(
      r.stderr.split("\n").filter((l) => /^(service|error|yaml|validating)|invalid|must be/i.test(l)),
      body.join("\n"),
    ).toEqual([]);
    expect(r.status, `${r.stderr}\n${body.join("\n")}`).toBe(0);
    return JSON.parse(r.stdout);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

type Row = [slug: string, options: Record<string, unknown>, input: string, check: (m: Record<string, any>) => void];
const svc = (m: Record<string, any>, n: string) => m.services[n];

const rows: Row[] = [
  [
    "docker-compose-service-generator",
    { service: "s1", image: "i:1", ports: "8080:80", environment: "A=1", restart: "always", command: "serve", dependsOn: "" },
    "",
    (m) => {
      expect(svc(m, "s1").image).toBe("i:1");
      expect(svc(m, "s1").restart).toBe("always");
      expect(svc(m, "s1").environment).toEqual({ A: "1" });
      expect(svc(m, "s1").ports[0]).toMatchObject({ target: 80, published: "8080" });
    },
  ],
  [
    "docker-compose-network-generator",
    { service: "s2", image: "i:1" },
    "front\nback internal subnet=10.4.0.0/24",
    (m) => {
      expect(m.networks.back.internal).toBe(true);
      expect(m.networks.back.ipam.config[0].subnet).toBe("10.4.0.0/24");
      expect(Object.keys(svc(m, "s2").networks).sort()).toEqual(["back", "front"]);
    },
  ],
  [
    "docker-compose-volume-generator",
    { service: "s3", image: "i:1" },
    "data local\nconf bind path=./conf ro",
    (m) => {
      expect(m.volumes.data).toBeDefined();
      const v = svc(m, "s3").volumes;
      expect(v.find((x: any) => x.type === "bind")).toMatchObject({ read_only: true });
      expect(v.find((x: any) => x.type === "volume").source).toBe("data");
    },
  ],
  [
    "docker-compose-environment-generator",
    { service: "s4", image: "i:1", style: "inline" },
    "APP_ENV=production\nLOG_LEVEL=info",
    (m) => {
      expect(svc(m, "s4").environment).toEqual({ APP_ENV: "production", LOG_LEVEL: "info" });
    },
  ],
  [
    "docker-compose-secrets-generator",
    { service: "s5", image: "i:1", fileVariable: "PW_FILE" },
    "pw",
    (m) => {
      expect(svc(m, "s5").secrets[0].source).toBe("pw");
      expect(svc(m, "s5").environment.PW_FILE).toBe("/run/secrets/pw");
      expect(m.secrets.pw.file).toBeTruthy();
    },
  ],
  [
    "docker-compose-config-generator",
    { service: "s6", image: "i:1", target: "/etc/app.conf", configName: "cfg", file: "./app.conf", content: "" },
    "",
    (m) => {
      expect(svc(m, "s6").configs[0]).toMatchObject({ source: "cfg", target: "/etc/app.conf" });
      expect(m.configs.cfg.file).toMatch(/app\.conf$/);
    },
  ],
  [
    "docker-compose-health-check-generator",
    { service: "s7", image: "i:1", type: "pg", interval: "15s", timeout: "4s", retries: 5, startPeriod: "1m" },
    "",
    (m) => {
      const h = svc(m, "s7").healthcheck;
      expect(h.test.join(" ")).toContain("pg_isready");
      expect(h.interval).toBe("15s");
      expect(h.timeout).toBe("4s");
      expect(h.retries).toBe(5);
      expect(h.start_period).toBe("1m0s");
    },
  ],
  [
    "docker-compose-restart-policy-generator",
    { service: "s8", image: "i:1", policy: "on-failure", maxRetries: 4, swarm: false },
    "",
    (m) => {
      expect(svc(m, "s8").restart).toBe("on-failure:4");
    },
  ],
  [
    "docker-compose-resource-limit-generator",
    { service: "s9", image: "i:1", cpus: "0.5", memory: "256m", memoryReservation: "128m", pids: 50 },
    "",
    (m) => {
      const d = svc(m, "s9").deploy.resources;
      expect(d.limits.cpus).toBe(0.5);
      expect(d.limits.memory).toBe("268435456");
      expect(d.limits.pids).toBe(50);
      expect(d.reservations.memory).toBe("134217728");
    },
  ],
  [
    "docker-compose-port-mapping-generator",
    { service: "p", image: "i:1", loopback: true },
    "8080:80\n53:53/udp",
    (m) => {
      expect(svc(m, "p").ports[0]).toMatchObject({ host_ip: "127.0.0.1", published: "8080", target: 80 });
      expect(svc(m, "p").ports[1]).toMatchObject({ protocol: "udp", target: 53 });
    },
  ],
  [
    "docker-compose-profile-generator",
    {},
    "web\nadminer=debug\ntests=test",
    (m) => {
      expect(svc(m, "adminer").profiles).toEqual(["debug"]);
      expect(svc(m, "tests").profiles).toEqual(["test"]);
      expect(svc(m, "web").profiles).toBeUndefined();
    },
  ],
  [
    "docker-compose-production-configuration-generator",
    { project: "p1", image: "r.test/p1:2", appPort: 9000, database: "postgres", redis: true, publish: "loopback" },
    "",
    (m) => {
      const app = Object.values<any>(m.services).find((s) => s.image === "r.test/p1:2");
      expect(app.ports[0]).toMatchObject({ host_ip: "127.0.0.1", target: 9000 });
      expect(app.restart).toBe("unless-stopped");
      const all = Object.values<any>(m.services)
        .map((s) => s.image)
        .join(" ");
      expect(all).toMatch(/postgres:/);
      expect(all).toMatch(/redis:/);
    },
  ],
  [
    "docker-compose-development-configuration-generator",
    { project: "p2", appPort: 3100, database: "mysql", redis: false, mail: true },
    "",
    (m) => {
      const all = Object.values<any>(m.services);
      expect(all.some((s) => /mysql:/.test(s.image ?? ""))).toBe(true);
      expect(all.some((s) => /mail/.test(s.image ?? ""))).toBe(true);
      expect(all.some((s) => /redis:/.test(s.image ?? ""))).toBe(false);
      expect(all.some((s) => s.ports?.some((p: any) => p.target === 3100))).toBe(true);
    },
  ],
  [
    "docker-compose-testing-configuration-generator",
    { project: "p3", appPort: 8080, database: "mariadb", redis: true, testCommand: "make test" },
    "",
    (m) => {
      const all = Object.values<any>(m.services);
      expect(all.some((s) => /mariadb:/.test(s.image ?? ""))).toBe(true);
      expect(JSON.stringify(all.map((s) => s.command))).toContain("test");
    },
  ],
  [
    "docker-compose-json-to-yaml",
    { reorder: true },
    '{"services":{"web":{"image":"i:1","ports":["8080:80"],"environment":{"A":"yes","B":"1.0"}}}}',
    (m) => {
      expect(svc(m, "web").environment).toEqual({ A: "yes", B: "1.0" });
      expect(svc(m, "web").image).toBe("i:1");
    },
  ],
  [
    "docker-compose-editor",
    { operation: "setImage", service: "web", value: "i:2" },
    "services:\n  web:\n    image: i:1\n    ports: ['8080:80']\n",
    (m) => {
      expect(svc(m, "web").image).toBe("i:2");
      expect(svc(m, "web").ports[0].target).toBe(80);
    },
  ],
  [
    "docker-compose-formatter",
    { indent: 2, sortKeys: true },
    "services:\n    web:\n        ports: ['8080:80']\n        image: i:1   # c\n",
    (m) => {
      expect(svc(m, "web").image).toBe("i:1");
      expect(svc(m, "web").ports[0].published).toBe("8080");
    },
  ],
  [
    "docker-compose-optimizer",
    { addRestart: true, addLogRotation: true, dropContainerName: true, noNewPrivileges: true },
    'version: "3.8"\nservices:\n  app:\n    image: i:1\n    container_name: x\n',
    (m) => {
      const a = svc(m, "app");
      expect(a.restart).toBe("unless-stopped");
      expect(a.logging.options["max-size"]).toBeTruthy();
      expect(a.container_name).toBeUndefined();
      expect(a.security_opt).toContain("no-new-privileges:true");
    },
  ],
  ["docker-compose-merger", {}, "services:\n  web:\n    image: a:1\n    environment:\n      A: '1'\n", () => {}],
  ["docker-compose-splitter", {}, "services:\n  web:\n    image: i:1\n  db:\n    image: d:1\n", () => {}],
  [
    "docker-compose-service-extractor",
    { services: "api", withDependencies: true },
    "services:\n  web:\n    image: w:1\n  api:\n    image: a:1\n    depends_on: [db]\n  db:\n    image: d:1\n",
    (m) => {
      expect(Object.keys(m.services).sort()).toEqual(["api", "db"]);
    },
  ],
  [
    "docker-compose-legacy-configuration-migrator",
    {},
    "web:\n  image: w:1\n  links:\n    - db\n  net: host\n  mem_limit: 256m\ndb:\n  image: d:1\n",
    (m) => {
      expect(svc(m, "web").network_mode).toBe("host");
      expect(svc(m, "db").image).toBe("d:1");
      expect(Object.keys(svc(m, "web").depends_on ?? {})).toEqual(["db"]);
    },
  ],
];

// merger and splitter have their own assertions on the text below
const skip = new Set(["docker-compose-merger", "docker-compose-splitter"]);

describe("A03 compose", () => {
  it.each(rows.filter((r) => !skip.has(r[0])))("%s", async (slug, options, input, assert) => {
    assert(model(await output(slug, options, input)));
  });

  it("docker-compose-override-generator", async () => {
    const base = "services:\n  web:\n    image: i:1\n";
    const m = model(await output("docker-compose-override-generator", { environment: "production" }, base), base);
    expect(svc(m, "web").image).toBe("i:1");
    expect(svc(m, "web").restart).toBe("unless-stopped");
    expect(svc(m, "web").security_opt).toContain("no-new-privileges:true");
  });

  it("docker-compose-merger", async () => {
    const out = await output(
      "docker-compose-merger",
      { other: "services:\n  web:\n    image: a:2\n    environment:\n      B: '2'\n  db:\n    image: d:1\n" },
      "services:\n  web:\n    image: a:1\n    environment:\n      A: '1'\n",
    );
    const m = model(out);
    expect(svc(m, "web").image).toBe("a:2");
    expect(svc(m, "web").environment).toEqual({ A: "1", B: "2" });
    expect(svc(m, "db").image).toBe("d:1");
  });

  it("docker-compose-splitter", async () => {
    const out = await output("docker-compose-splitter", {}, "services:\n  web:\n    image: w:1\n  db:\n    image: d:1\n");
    expect(out).toContain("w:1");
    expect(out).toContain("d:1");
    expect(out.match(/^services:/gm)?.length).toBe(2);
  });
});
