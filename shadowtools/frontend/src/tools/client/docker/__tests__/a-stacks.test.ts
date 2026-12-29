/* Agent A: Compose stack generators. */
import { describe, expect, it, vi } from "vitest";
import { lintCompose, parseCompose } from "../core/compose";
import { PARTS } from "../core/stacks";
import { stackTools as T } from "../tools/stacks";
import { run, runAllSamples, yv } from "./a-util";

describe("stack generators", () => {
  it("has 54 tools and all samples run", async () => {
    expect(Object.keys(T)).toHaveLength(54);
    expect(await runAllSamples(T)).toEqual([]);
  }, 120_000);
  it("every generated compose file re-parses and has no lint errors", async () => {
    for (const [slug, t] of Object.entries(T)) {
      if (slug === "harbor-stack-generator") continue;
      for (const s of t.samples) {
        const r = await run(t, "", { ...s });
        const doc = yv(r.text);
        expect(Object.keys(doc.services).length, slug).toBeGreaterThan(0);
        const parsed = parseCompose(r.text);
        const errs = lintCompose(parsed).filter((f) => f.severity === "error" && f.rule !== "plaintextSecret");
        expect(errs, slug).toEqual([]);
      }
    }
  }, 120_000);
  it("passwords are never literal", async () => {
    const r = await run(T["postgresql-stack-generator"], "", { project: "p" });
    expect(r.text).toContain("${POSTGRES_PASSWORD:?");
    const f = await run(T["postgresql-stack-generator"], "", { project: "p", secretFiles: true });
    expect(f.text).toContain("POSTGRES_PASSWORD_FILE");
    expect(f.text).toContain("secrets:");
  });
  it("ports default to loopback", async () => {
    const r = await run(T["redis-stack-generator"], "", { project: "p" });
    expect(r.text).toContain("127.0.0.1:6379:6379");
    const n = await run(T["redis-stack-generator"], "", { project: "p", publish: "none" });
    expect(n.text).not.toMatch(/6379:6379/);
  });
  it("docker.sock stacks warn", async () => {
    for (const s of ["portainer-stack-generator", "traefik-stack-generator"])
      expect((await run(T[s], "", { project: "p" })).text).toContain("WARNING");
  });
  it.each([
    ["python-postgresql-stack-generator", "Stack សម្រាប់ Python + PostgreSQL"],
    ["sonarqube-stack-generator", "SonarQube ត្រូវការ vm.max_map_count=262144"],
    ["spring-boot-kafka-stack-generator", "ភ្ជាប់ទៅ localhost:29092 ហើយ container ភ្ជាប់ទៅ kafka:9092"],
    ["traefik-stack-generator", "ការព្រមាន៖ Traefik អាន /var/run/docker.sock"],
    ["vault-stack-generator", "ចាប់ផ្តើម Vault ដោយប្រើ vault operator init"],
  ])("localizes generated guidance for %s", async (slug, guidance) => {
    const tool = T[slug];
    const options = { project: "demo", secretFiles: true };
    const english = (await run(tool, "", options)).text;
    vi.stubGlobal("document", { documentElement: { lang: "km" } });

    try {
      const khmer = (await run(tool, "", options)).text;
      expect(khmer).toContain("បង្កើតដោយ Docker Tools");
      expect(khmer).toContain(guidance);
      expect(khmer).not.toContain("review before use");
      expect(yv(khmer)).toEqual(yv(english));
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("harbor writes harbor.yml with placeholder passwords", async () => {
    const r = await run(T["harbor-stack-generator"], "", { hostname: "registry.example.com", https: true });
    const d = yv(r.text);
    expect(d.hostname).toBe("registry.example.com");
    expect(d.harbor_admin_password).toMatch(/CHANGE_ME/);
    expect(r.text).not.toMatch(/Harbor12345|root123/);
    await expect(run(T["harbor-stack-generator"], "", { hostname: "bad host; rm" })).rejects.toThrow();
    await expect(run(T["harbor-stack-generator"], "", { hostname: "a.b", version: "latest" })).rejects.toThrow();
  });
  it("custom and microservices reject bad input", async () => {
    await expect(run(T["custom-multi-service-stack-generator"], "", { blocks: "spring\nnode" })).rejects.toThrow();
    await expect(run(T["custom-multi-service-stack-generator"], "", { blocks: "nosuch" })).rejects.toThrow();
    await expect(run(T["custom-multi-service-stack-generator"], "", { blocks: "postgres\nkeycloak" })).rejects.toThrow();
    await expect(run(T["microservices-stack-generator"], "", { services: "a\na" })).rejects.toThrow();
    await expect(run(T["microservices-stack-generator"], "", { services: "Bad Name" })).rejects.toThrow();
    await expect(run(T["microservices-stack-generator"], "", { services: "postgres" })).rejects.toThrow();
    await expect(run(T["postgresql-stack-generator"], "", { project: "Bad Project" })).rejects.toThrow();
    await expect(run(T["postgresql-stack-generator"], "", { dbName: "x; drop" })).rejects.toThrow();
    await expect(run(T["ollama-qwen-stack-generator"], "", { model: "x y" })).rejects.toThrow();
  });
  it("every part builds", async () => {
    const custom = T["custom-multi-service-stack-generator"];
    for (const p of Object.keys(PARTS)) {
      if (["sonarqube", "keycloak", "kong"].includes(p) || ["spring", "node", "python", "fastapi", "django", "laravel"].includes(p))
        continue;
      const r = await run(custom, "", { blocks: p });
      expect(Object.keys(yv(r.text).services).length, p).toBeGreaterThan(0);
    }
  });
});
