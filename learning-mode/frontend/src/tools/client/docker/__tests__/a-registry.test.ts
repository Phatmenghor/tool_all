/* Agent A: registry tools. */
import { describe, expect, it } from "vitest";
import { registryTools as T } from "../tools/registry";
import { run, runAllSamples, yv } from "./a-util";

describe("registry tools", () => {
  it("has 22 tools and all samples run", async () => {
    expect(Object.keys(T)).toHaveLength(22);
    expect(await runAllSamples(T)).toEqual([]);
  }, 60_000);
  it("generated YAML parses", async () => {
    for (const s of [
      "docker-registry-configuration-generator",
      "docker-registry-authentication-configuration-generator",
      "docker-registry-tls-configuration-generator",
      "docker-registry-storage-configuration-generator",
      "docker-registry-mirror-generator",
      "private-docker-registry-setup-generator",
      "harbor-configuration-generator",
    ]) {
      for (const sample of T[s].samples) {
        const r = await run(T[s], "", { ...sample });
        expect(yv(r.text), s).toBeTruthy();
      }
    }
    const c = await run(T["docker-registry-configuration-generator"], "", {
      storage: "s3",
      bucket: "my-bucket",
      region: "us-east-1",
      auth: "none",
      tls: false,
    });
    expect(yv(c.text).storage.s3.bucket).toBe("my-bucket");
    expect(c.text).toContain("no authentication");
    expect(c.text).not.toMatch(/accesskey:|secretkey:/);
  });
  it("login commands never take a password on the command line", async () => {
    for (const [slug, o] of [
      ["aws-ecr-login-command-generator", {}],
      ["azure-acr-login-command-generator", { method: "service-principal", appId: "11111111-2222-3333-4444-555555555555" }],
      ["google-artifact-registry-login-command-generator", { method: "token" }],
      ["github-container-registry-configuration-generator", {}],
      ["private-docker-registry-setup-generator", {}],
    ] as const) {
      for (const shell of ["bash", "powershell", "cmd"]) {
        const r = await run(T[slug], "", { ...T[slug].samples[0], ...o, shell });
        expect(r.text, slug).not.toMatch(/docker login[^\n]*\s(?:-p|--password)\s+\S/);
        expect(r.text, slug).not.toMatch(/--insecure|\s-k\s|insecure-skip|--no-check-certificate/);
      }
    }
    const e = await run(T["aws-ecr-login-command-generator"], "", {
      account: "123456789012",
      region: "eu-west-1",
      repository: "a/b",
      tag: "1",
    });
    expect(e.text).toContain("--password-stdin");
    expect(e.text).toContain("123456789012.dkr.ecr.eu-west-1.amazonaws.com");
    await expect(run(T["aws-ecr-login-command-generator"], "", { account: "123", region: "us-east-1" })).rejects.toThrow();
    await expect(run(T["azure-acr-login-command-generator"], "", { registry: "BAD_NAME" })).rejects.toThrow();
    await expect(run(T["google-artifact-registry-login-command-generator"], "", { project: "x; rm" })).rejects.toThrow();
  });
  it.each(["az-login", "token", "service-principal"])("localizes Azure ACR %s instructions", async (method) => {
    const tool = T["azure-acr-login-command-generator"];
    const opts = { ...tool.samples[0], method, shell: "bash" };
    const originalLanguage = document.documentElement.lang;
    try {
      document.documentElement.lang = "en";
      const english = (await run(tool, "", opts)).text.split("\n");
      document.documentElement.lang = "km";
      const khmer = (await run(tool, "", opts)).text.split("\n");
      const comments = khmer.filter((line) => line.startsWith("#"));
      expect(comments.length).toBeGreaterThan(0);
      for (const line of comments) expect(line).toMatch(/[\u1780-\u17ff]/);
      expect(khmer.filter((line) => !line.startsWith("#"))).toEqual(english.filter((line) => !line.startsWith("#")));
    } finally {
      document.documentElement.lang = originalLanguage;
    }
  });
  it("destructive tools preview first and gate the real action", async () => {
    const gc = await run(T["docker-registry-garbage-collection-command-generator"], "", {
      container: "registry",
      config: "/etc/docker/registry/config.yml",
      confirm: false,
    });
    expect(gc.text).toContain("--dry-run");
    expect(
      gc.text
        .split("\n")
        .filter((l) => !l.startsWith("#") && l.includes("garbage-collect"))
        .every((l) => l.includes("--dry-run")),
    ).toBe(true);
    const gc2 = await run(T["docker-registry-garbage-collection-command-generator"], "", {
      container: "registry",
      config: "/etc/docker/registry/config.yml",
      confirm: true,
    });
    expect(gc2.text.split("\n").filter((l) => !l.startsWith("#") && l.includes("garbage-collect") && !l.includes("--dry-run")).length).toBe(
      1,
    );
    const del = await run(T["docker-registry-api-request-generator"], "", {
      operation: "delete-manifest",
      registry: "r.example.com",
      repository: "a/b",
      reference: "sha256:" + "a".repeat(64),
      confirm: false,
    });
    expect(del.text).not.toContain('DELETE"');
    expect(
      del.text
        .split("\n")
        .filter((l) => !l.startsWith("#"))
        .join("\n"),
    ).not.toContain("DELETE");
    const del2 = await run(T["docker-registry-api-request-generator"], "", {
      operation: "delete-manifest",
      registry: "r.example.com",
      repository: "a/b",
      reference: "sha256:" + "a".repeat(64),
      confirm: true,
    });
    expect(del2.text).toContain("DELETE");
    const rs = await run(T["docker-registry-restore-script-generator"], "", {
      archive: "a.tar.gz",
      container: "registry",
      volume: "v",
      host: "h:5000",
      confirm: false,
    });
    expect(rs.text).toContain("v-restored");
    await expect(run(T["docker-registry-restore-script-generator"], "", { archive: "../etc/passwd" })).rejects.toThrow();
  });
  it("api requests keep TLS on and read secrets from the environment", async () => {
    const r = await run(T["docker-registry-api-request-generator"], "", {
      operation: "manifest",
      registry: "r.example.com",
      repository: "a/b",
      reference: "1.0",
      auth: "bearer",
      shell: "bash",
    });
    expect(r.text).toContain("$REGISTRY_TOKEN");
    expect(r.text).not.toMatch(/\s-k\s|--insecure/);
    expect(r.text).toContain("application/vnd.oci.image.index.v1+json");
    await expect(
      run(T["docker-registry-api-request-generator"], "", { operation: "tags", registry: "r.example.com", repository: "A/B;rm" }),
    ).rejects.toThrow();
    await expect(
      run(T["docker-registry-api-request-generator"], "", { operation: "tags", registry: "r.example.com; ls", repository: "a" }),
    ).rejects.toThrow();
  });
  it("tag viewer and manifest inspector", async () => {
    const t = await run(
      T["docker-registry-image-tag-viewer"],
      JSON.stringify({ name: "x", tags: ["1.2.0", "1.10.0", "1.9.0", "latest", "2.0.0-rc.1"] }),
    );
    expect((t.json?.versions as string[])[0]).toBe("1.10.0");
    expect(t.json?.preReleases).toEqual(["2.0.0-rc.1"]);
    await expect(run(T["docker-registry-image-tag-viewer"], '{"nope":1}')).rejects.toThrow();
    const m = await run(
      T["docker-registry-manifest-inspector"],
      JSON.stringify({
        schemaVersion: 2,
        mediaType: "application/vnd.oci.image.index.v1+json",
        config: {},
        layers: [{ digest: "bad", size: 1 }],
      }),
    );
    expect(m.json?.valid).toBeDefined();
    await expect(run(T["docker-registry-manifest-inspector"], "[1]")).rejects.toThrow();
  });
  it("hub inspector", async () => {
    const r = await run(T["docker-hub-image-reference-inspector"], "nginx\nbitnami/redis:7");
    const refs = r.json?.references as { official: boolean; hubPage: string }[];
    expect(refs[0].official).toBe(true);
    expect(refs[0].hubPage).toBe("https://hub.docker.com/_/nginx");
    expect(refs[1].hubPage).toBe("https://hub.docker.com/r/bitnami/redis");
  });
  it("policies and harbor", async () => {
    const e = await run(T["docker-registry-image-retention-policy-generator"], "", {
      target: "ecr",
      keepLast: 5,
      untaggedDays: 7,
      protectPatterns: "v*",
    });
    expect(JSON.parse(e.text).rules.length).toBe(3);
    const h = await run(T["harbor-project-configuration-generator"], "", { harbor: "h.example.com", project: "p1", public: false });
    expect(h.text).toContain("project_name");
    await expect(run(T["harbor-project-configuration-generator"], "", { harbor: "h.example.com", project: "Bad Name" })).rejects.toThrow();
    await expect(run(T["docker-registry-image-retention-policy-generator"], "", { protectPatterns: "a b" })).rejects.toThrow();
    await expect(
      run(T["docker-registry-migration-script-generator"], "", { source: "a.io", target: "b.io", images: "bad image" }),
    ).rejects.toThrow();
    const mg = await run(T["docker-registry-migration-script-generator"], "", {
      source: "a.io",
      target: "b.io",
      images: "x/y:1",
      dryRun: true,
    });
    expect(mg.text).toContain("skopeo copy --all");
  });
});
