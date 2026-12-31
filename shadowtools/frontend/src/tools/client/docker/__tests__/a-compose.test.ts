/* Agent A: Compose tools. Every generated file is re-parsed and linted for errors. */
import { describe, expect, it, vi } from "vitest";
import { lintCompose, parseCompose, servicesOf } from "../core/compose";
import { composeTools } from "../tools/compose";
import { run, runAllSamples } from "./a-util";

const T = composeTools;
const BASE =
  "services:\n  web:\n    image: nginx:1.27\n    ports: ['8080:80']\n    depends_on: [api]\n  api:\n    image: ex/api:1.0\n    environment:\n      DB_PASSWORD: hunter2\n      A: '1'\n    depends_on:\n      db: {condition: service_healthy}\n  db:\n    image: postgres:17\n    volumes: [data:/var/lib/postgresql/data]\n    healthcheck: {test: [CMD-SHELL, pg_isready]}\nvolumes:\n  data:\n";

const errors = (text: string) => lintCompose(parseCompose(text)).filter((i) => i.severity === "error" && i.rule !== "plaintextSecret");

it("reports cycle guidance in Khmer while preserving the dependency path", async () => {
  vi.stubGlobal("document", { documentElement: { lang: "km" } });
  try {
    const tool = T["docker-compose-circular-dependency-detector"];
    const input = "services: {a: {image: x, depends_on: [b]}, b: {image: y, depends_on: [a]}}";
    expect((await run(tool, input)).json).toMatchObject({
      hasCycle: true,
      cycles: ["a -> b -> a"],
      advice: expect.stringMatching(/^ដើម្បីបំបែកវដ្ត.*depends_on/),
    });
    expect((await run(tool, BASE)).json).toMatchObject({
      hasCycle: false,
      cycles: [],
      advice: "រកមិនឃើញវដ្តពឹងផ្អែកគ្នាទេ",
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

describe("compose tools: samples", () => {
  it("has the 33 manifest tools", () => {
    expect(Object.keys(T)).toHaveLength(33);
  });
  it("runs both samples of every tool", async () => {
    expect(await runAllSamples(T)).toEqual([]);
  }, 60_000);
});

describe("compose generators produce valid files", () => {
  const cases: [string, Record<string, unknown>, string?][] = [
    [
      "docker-compose-service-generator",
      { service: "api", image: "x:1", ports: "8080:80", environment: "A=1\nDB_PASSWORD=zzz", volumes: "d:/d", dependsOn: "db" },
    ],
    ["docker-compose-network-generator", { service: "a", image: "x:1" }, "front\nback internal subnet=172.30.0.0/24"],
    [
      "docker-compose-volume-generator",
      { service: "a", image: "x:1" },
      "d local\nt tmpfs size=64m\nn nfs addr=1.2.3.4 device=:/x\nb bind path=./b ro\ne external name=ext",
    ],
    ["docker-compose-environment-generator", { service: "a", image: "x:1", style: "inline" }, "A=1\nAPI_TOKEN=abc"],
    ["docker-compose-secrets-generator", { service: "db", image: "postgres:17", fileVariable: "POSTGRES_PASSWORD_FILE" }, "db_password"],
    ["docker-compose-config-generator", { service: "a", image: "x:1" }],
    ["docker-compose-health-check-generator", { service: "a", image: "x:1", type: "tcp" }],
    ["docker-compose-restart-policy-generator", { service: "a", policy: "on-failure", maxRetries: 4, swarm: true }],
    ["docker-compose-resource-limit-generator", { service: "a", cpus: "0.5", memory: "256m", memoryReservation: "128m" }],
    ["docker-compose-port-mapping-generator", { service: "a" }, "8080:80\n9000-9001:9000-9001/udp\n5432"],
    ["docker-compose-profile-generator", {}, "web\ndbg=debug,tools"],
  ];
  for (const [slug, opts, input] of cases)
    it(slug, async () => {
      const r = await run(T[slug], input ?? "", opts);
      expect(errors(r.text), r.text).toEqual([]);
      expect(Object.keys(servicesOf(parseCompose(r.text))).length).toBeGreaterThan(0);
    });
  for (const kind of ["production", "development", "testing"])
    for (const db of ["none", "postgres", "mysql", "mongodb"])
      for (const redis of [false, true])
        it(`${kind} configuration: db=${db} redis=${redis}`, async () => {
          const r = await run(T[`docker-compose-${kind}-configuration-generator`], "", { project: "shop", database: db, redis });
          expect(errors(r.text), r.text).toEqual([]);
          expect(r.text).not.toMatch(/PASSWORD: (?!\$\{)[^\n]*[a-z]{4}/);
        });
  it("generators never write secret values and refuse them", async () => {
    const e = await run(T["docker-compose-environment-generator"], "DB_PASSWORD=topsecretvalue\nA=1", { style: "inline" });
    expect(e.text).not.toContain("topsecretvalue");
    expect(e.text).toContain("DB_PASSWORD:?");
    await expect(run(T["docker-compose-secrets-generator"], "db_password=hunter2")).rejects.toThrow();
    const s = await run(T["docker-compose-service-generator"], "", { environment: "DB_PASSWORD=zzzz" });
    expect(s.text).not.toContain("zzzz");
  });
  it("rejects bad input", async () => {
    await expect(run(T["docker-compose-port-mapping-generator"], "80:80\n80:81")).rejects.toThrow();
    await expect(run(T["docker-compose-resource-limit-generator"], "", { memory: "1m" })).rejects.toThrow();
    await expect(run(T["docker-compose-resource-limit-generator"], "", { memory: "256m", memoryReservation: "512m" })).rejects.toThrow();
    await expect(run(T["docker-compose-service-generator"], "", { service: "bad name!" })).rejects.toThrow();
  });
});

describe("compose analysis tools", () => {
  it("editor operations keep a valid file", async () => {
    for (const [operation, service, value] of [
      ["setImage", "web", "nginx:1.28"],
      ["addEnv", "web", "X=1"],
      ["addPort", "web", "9090:90"],
      ["addLabel", "web", "a=b"],
      ["addProfile", "web", "p"],
      ["setRestart", "web", "always"],
      ["setCommand", "api", "run --x"],
      ["addVolume", "web", "d2:/d2"],
      ["renameService", "db", "postgres"],
      ["removeService", "web", ""],
    ] as const) {
      const r = await run(T["docker-compose-editor"], BASE, { operation, service, value });
      const c = parseCompose(r.text);
      expect(Object.keys(servicesOf(c)).length, operation).toBeGreaterThan(0);
      if (operation === "renameService") expect(JSON.stringify(c)).not.toMatch(/"db"/);
    }
    await expect(run(T["docker-compose-editor"], BASE, { operation: "setImage", service: "ghost", value: "x" })).rejects.toThrow();
  });
  it("formatter keeps comments unless reordering", async () => {
    const keep = await run(T["docker-compose-formatter"], "services:\n  web:\n    image: nginx # the web\n");
    expect(keep.text).toContain("# the web");
    const re = await run(T["docker-compose-formatter"], "services:\n  web:\n    ports: ['1:2']\n    image: nginx\n", { reorder: true });
    expect(re.text.indexOf("image")).toBeLessThan(re.text.indexOf("ports"));
  });
  it("optimizer output is valid and lints better", async () => {
    const before = lintCompose(
      parseCompose("version: '3'\nservices:\n  a:\n    image: x:1\n    links: [b]\n  b:\n    image: y:1\n"),
    ).length;
    const r = await run(
      T["docker-compose-optimizer"],
      "version: '3'\nservices:\n  a:\n    image: x:1\n    links: [b]\n  b:\n    image: y:1\n",
    );
    const c = parseCompose(r.text);
    expect("version" in c).toBe(false);
    expect(servicesOf(c).a.depends_on).toEqual(["b"]);
    expect(lintCompose(c).filter((i) => i.rule === "obsoleteVersion" || i.rule === "linksDeprecated")).toEqual([]);
    expect(before).toBeGreaterThan(0);
  });
  it("security analyzer and comparison hide secret values", async () => {
    const r = await run(T["docker-compose-security-analyzer"], BASE);
    expect(r.text).toContain("plaintextSecret");
    expect(r.text).not.toContain("hunter2");
    const d = await run(T["docker-compose-comparison"], BASE, {
      other: BASE.replace("hunter2", "other-secret").replace("nginx:1.27", "nginx:1.28"),
    });
    expect(d.text).not.toMatch(/hunter2|other-secret/);
    expect(d.text).toContain("nginx:1.28");
  });
  it("merger, splitter and extractor", async () => {
    const m = await run(T["docker-compose-merger"], BASE, { other: "services:\n  web:\n    ports: ['9090:90']\n    image: nginx:1.28\n" });
    expect(servicesOf(parseCompose(m.text)).web.ports).toEqual(["8080:80", "9090:90"]);
    const sp = await run(T["docker-compose-splitter"], BASE);
    const files = sp.text.split(/^# ===== file: /m).slice(1);
    expect(files).toHaveLength(4);
    for (const f of files) {
      const body = f.slice(f.indexOf("\n") + 1);
      expect(() => parseCompose(body)).not.toThrow();
    }
    const ex = await run(T["docker-compose-service-extractor"], BASE, { services: "api", withDependencies: true });
    const c = parseCompose(ex.text);
    expect(Object.keys(servicesOf(c))).toEqual(["api", "db"]);
    expect(c.volumes).toEqual({ data: {} });
    expect(errors(ex.text)).toEqual([]);
    const solo = await run(T["docker-compose-service-extractor"], BASE, { services: "web", withDependencies: false });
    expect(errors(solo.text)).toEqual([]);
  });
  it("dependency, cycle, visualizer and port tools", async () => {
    const cyc = "services:\n  a: {image: x, depends_on: [b]}\n  b: {image: y, depends_on: [a]}\n";
    expect((await run(T["docker-compose-circular-dependency-detector"], cyc)).json?.hasCycle).toBe(true);
    expect((await run(T["docker-compose-circular-dependency-detector"], BASE)).json?.hasCycle).toBe(false);
    const viz = await run(T["docker-compose-dependency-visualizer"], BASE);
    expect(viz.text).toMatch(/^flowchart TD/);
    expect(viz.text).toContain("web -->|started| api");
    const pc = await run(
      T["docker-compose-port-conflict-detector"],
      "services:\n  a: {image: x, ports: ['80:80']}\n  b: {image: y, ports: ['80:81']}\n",
    );
    expect(pc.json?.conflicts).toBe(1);
    expect(
      (
        await run(
          T["docker-compose-port-conflict-detector"],
          "services:\n  a: {image: x, ports: ['127.0.0.1:80:80']}\n  b: {image: y, ports: ['127.0.0.2:80:81']}\n",
        )
      ).json?.conflicts,
    ).toBe(0);
  });
  it("environment variable validator and extractor", async () => {
    const c = "services:\n  a:\n    image: x:${TAG:-1}\n    environment:\n      P: ${PW:?needed}\n      Q: ${QQ}\n";
    const v = await run(T["docker-compose-environment-variable-validator"], c, { env: "PW=\nUNUSED=1" });
    expect(v.json?.valid).toBe(false);
    expect(JSON.stringify(v.json)).toContain("PW: empty (required)");
    expect(JSON.stringify(v.json)).not.toContain("UNUSED=1");
    expect((await run(T["docker-compose-environment-variable-validator"], c, { env: "PW=x\nQQ=1" })).json?.valid).toBe(true);
    const e = await run(T["docker-compose-environment-variable-extractor"], BASE);
    expect(e.text).not.toContain("hunter2");
  });
  it("json/yaml conversion round trips and migrator", async () => {
    const y = await run(T["docker-compose-yaml-to-json"], BASE);
    const back = await run(T["docker-compose-json-to-yaml"], y.text);
    expect(parseCompose(back.text)).toEqual(parseCompose(BASE));
    await expect(run(T["docker-compose-json-to-yaml"], "[1,2]")).rejects.toThrow();
    await expect(run(T["docker-compose-json-to-yaml"], "{bad")).rejects.toThrow();
    const m = await run(
      T["docker-compose-legacy-configuration-migrator"],
      "web:\n  image: nginx\n  links: [db]\n  net: host\ndb:\n  image: postgres:17\n",
    );
    const c = parseCompose(m.text);
    expect(Object.keys(servicesOf(c))).toEqual(["web", "db"]);
    expect(servicesOf(c).web.network_mode).toBe("host");
    expect(servicesOf(c).web.depends_on).toEqual(["db"]);
  });
  it("hostile compose inputs", async () => {
    await expect(run(T["docker-compose-linter"], "")).rejects.toThrow();
    await expect(run(T["docker-compose-linter"], "services: [\n")).rejects.toThrow();
    await expect(run(T["docker-compose-linter"], "x".repeat(300_000))).rejects.toThrow();
    const bomb = `a: &a [x,x,x,x,x,x,x,x,x]\n${Array.from(
      { length: 12 },
      (_v, i) =>
        `b${i}: &b${i} [${Array(9)
          .fill(i === 0 ? "*a" : `*b${i - 1}`)
          .join(",")}]`,
    ).join("\n")}\n`;
    await expect(run(T["docker-compose-formatter"], bomb)).rejects.toThrow();
    const r = await run(T["docker-compose-linter"], 'services:\n  a:\n    image: "x\\uD800y"\n');
    expect(r.json).toBeTruthy();
  });
});
