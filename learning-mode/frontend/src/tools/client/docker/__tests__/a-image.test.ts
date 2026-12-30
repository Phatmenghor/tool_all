/* Agent A: image tools. */
import { describe, expect, it } from "vitest";
import { parseImageRef } from "../core/docker-common";
import { parseDockerWords } from "../core/cli-flags";
import { commandWords } from "../core/docker-common";
import { imageTools as T } from "../tools/image";
import { run, runAllSamples, yv } from "./a-util";

const H = "a".repeat(64);

describe("image tools", () => {
  it("has 26 tools and all samples run", async () => {
    expect(Object.keys(T)).toHaveLength(26);
    expect(await runAllSamples(T)).toEqual([]);
  }, 60_000);
  it("names and tags", async () => {
    const n = await run(T["docker-image-name-generator"], "", {
      registry: "ghcr.io",
      namespace: "ex",
      repository: "app",
      tag: "1.0",
      digest: "",
    });
    expect(n.text.split("\n")[0]).toBe("ghcr.io/ex/app:1.0");
    await expect(run(T["docker-image-name-generator"], "", { repository: "Bad Name" })).rejects.toThrow();
    const tg = await run(T["docker-image-tag-generator"], "", {
      image: "app",
      version: "1.4.2",
      gitSha: "9fceb02d0ae",
      branch: "main",
      floating: true,
      latest: true,
    });
    for (const t of ["app:1.4.2", "app:1.4", "app:1", "app:latest", "app:sha-9fceb02"]) expect(tg.text).toContain(t);
    for (const l of tg.text.split("\n").filter((x) => /^app:/.test(x))) expect(parseImageRef(l).issues).toEqual([]);
    const pre = await run(T["docker-image-tag-generator"], "", { image: "app", version: "2.0.0-rc.1", latest: true });
    expect(pre.text).not.toMatch(/app:latest|app:2\.0\n|app:2\n/);
    const br = await run(T["docker-image-tag-generator"], "", { image: "app", version: "", gitSha: "", branch: "feature/Login Page!" });
    expect(br.text).toContain("app:feature-login-page");
    await expect(run(T["docker-image-tag-generator"], "", { image: "app:1" })).rejects.toThrow();
    await expect(run(T["docker-image-tag-generator"], "", { image: "app", version: "1.2" })).rejects.toThrow();
    const v = await run(T["docker-image-tag-validator"], "1.0\n-x\nlatest\n" + "a".repeat(129));
    expect((v.json?.tags as { valid: boolean }[]).map((t) => t.valid)).toEqual([true, false, true, false]);
  });
  it("references and digests", async () => {
    const r = await run(T["docker-image-reference-parser"], `nginx\nlocalhost:5000/a/b:1@sha256:${H}\nBAD:x:y`);
    const refs = r.json?.references as { canonical: string | null; valid: boolean }[];
    expect(refs[0].canonical).toBe("docker.io/library/nginx:latest");
    expect(refs[1].valid).toBe(true);
    expect(refs[2].valid).toBe(false);
    const d = await run(T["docker-image-digest-inspector"], `x@sha256:${H}\nsha256:${"G".repeat(64)}\nsha256:abc123`);
    const ds = d.json?.digests as { valid: boolean }[];
    expect(ds[0].valid).toBe(true);
    expect(ds.slice(1).every((x) => !x.valid)).toBe(true);
  });
  it("metadata masks environment values", async () => {
    const j = JSON.stringify([{ Id: "sha256:" + H, Config: { Env: ["DB_PASSWORD=hunter2", "MODE=x"], Labels: { api_token: "zzz" } } }]);
    const r = await run(T["docker-image-metadata-viewer"], j);
    expect(r.text).not.toMatch(/hunter2|zzz/);
    await expect(run(T["docker-image-metadata-viewer"], "not json")).rejects.toThrow();
    await expect(run(T["docker-image-metadata-viewer"], "[]")).rejects.toThrow();
  });
  it("manifest generator output validates and round trips", async () => {
    const m = await run(T["docker-image-manifest-generator"], `sha256:${H} 100\nsha256:${"b".repeat(64)} 200`, {
      type: "image",
      config: `sha256:${"c".repeat(64)} 50`,
    });
    const v = await run(T["docker-image-manifest-validator"], m.text);
    expect(v.json?.valid).toBe(true);
    const view = await run(T["docker-image-manifest-viewer"], m.text);
    expect((view.json?.compressedTotal as { bytes: number }).bytes).toBe(350);
    const ix = await run(T["docker-image-manifest-generator"], `sha256:${H} 525 linux/amd64\nsha256:${"b".repeat(64)} 525 linux/arm64/v8`, {
      type: "index",
    });
    expect((await run(T["docker-image-manifest-validator"], ix.text)).json?.valid).toBe(true);
    expect(yv(ix.text).manifests[1].platform).toEqual({ architecture: "arm64", os: "linux", variant: "v8" });
    await expect(run(T["docker-image-manifest-generator"], "sha256:short 1", { type: "image", config: `sha256:${H} 1` })).rejects.toThrow();
  });
  it("validator reports problems", async () => {
    const r = await run(
      T["docker-image-manifest-validator"],
      JSON.stringify({ schemaVersion: 1, config: { digest: "sha256:1", size: -1 }, layers: [] }),
    );
    expect(r.json?.valid).toBe(false);
    expect((await run(T["docker-image-manifest-validator"], "{}")).json?.valid).toBe(false);
    await expect(run(T["docker-image-manifest-validator"], "[1]")).rejects.toThrow();
  });
  it("history analysis uses only pasted numbers and masks secrets", async () => {
    const h =
      "IMAGE          CREATED        CREATED BY                                      SIZE      COMMENT\nabc            2w ago         RUN /bin/sh -c apt-get install -y curl # buildkit   58.3MB    buildkit\n<missing>      2w ago         ENV API_TOKEN=abc123                            0B        buildkit\n<missing>      3w ago         /bin/sh -c #(nop)  ADD file:abc in /            77.8MB    \n";
    const r = await run(T["docker-image-history-analyzer"], h);
    expect(r.text).not.toContain("abc123");
    expect(r.json?.layers).toBe(3);
    expect(r.json?.totalBytes).toBe(Math.round(58.3e6) + Math.round(77.8e6));
    expect((r.json?.findings as { problem: string }[]).map((f) => f.problem).join()).toMatch(/apt-get install without removing/);
    const j = await run(T["docker-image-history-analyzer"], '{"CreatedBy":"RUN x","Size":"1.5kB"}');
    expect(j.json?.totalBytes).toBe(1500);
    await expect(run(T["docker-image-history-analyzer"], "hello")).rejects.toThrow();
  });
  it("layer and size tools", async () => {
    const s = await run(T["docker-image-layer-size-analyzer"], "a 50MB\nb 50MB");
    expect((s.json?.items as { percent: number }[]).map((x) => x.percent)).toEqual([50, 50]);
    const c = await run(T["docker-image-size-calculator"], "a 1GB", { mbps: 8000 });
    expect((c.json?.download as { seconds: number }).seconds).toBe(1);
    await expect(run(T["docker-image-size-calculator"], "a lots")).rejects.toThrow();
    const li = await run(T["docker-image-layer-inspector"], JSON.stringify([{ RootFS: { Layers: [`sha256:${H}`, `sha256:${H}`] } }]));
    expect((li.json?.repeated as unknown[]).length).toBe(1);
  });
  it("comparison hides env values", async () => {
    const a = JSON.stringify([
      { Id: "sha256:" + H, RepoTags: ["a:1"], Config: { Env: ["TOKEN=one"] }, RootFS: { Layers: ["sha256:1", "sha256:2"] } },
    ]);
    const b = JSON.stringify([
      { Id: "sha256:" + H, RepoTags: ["a:2"], Config: { Env: ["TOKEN=two", "X=1"] }, RootFS: { Layers: ["sha256:1", "sha256:3"] } },
    ]);
    const r = await run(T["docker-image-comparison"], a, { other: b });
    expect(r.text).not.toMatch(/one|two/);
    expect((r.json?.layers as { sharedPrefix: number }).sharedPrefix).toBe(1);
    await expect(run(T["docker-image-comparison"], a, { other: "" })).rejects.toThrow();
  });
  it("platforms", async () => {
    const p = await run(T["docker-image-platform-validator"], "linux/x86_64\nlinux/arm\nplan9/foo");
    const l = p.json?.platforms as { normalized: string; known: boolean }[];
    expect(l[0].normalized).toBe("linux/amd64");
    expect(l[2].known).toBe(false);
    const a = await run(T["docker-image-architecture-inspector"], "linux/amd64\nwindows/amd64", { host: "linux/arm64" });
    const v = (a.json?.platforms as { verdict: string }[]).map((x) => x.verdict);
    expect(v[0]).toMatch(/emulation/);
    expect(v[1]).toMatch(/not runnable/);
  });
  it("multi-arch script", async () => {
    const r = await run(T["docker-image-multi-architecture-build-generator"], "", {
      image: "ghcr.io/e/app:1",
      platforms: "linux/amd64,linux/aarch64",
      qemu: true,
      multiline: false,
    });
    expect(r.text).toContain("--platform linux/amd64,linux/arm64");
    expect(r.text).toMatch(/WARNING: this runs a privileged/);
    await expect(
      run(T["docker-image-multi-architecture-build-generator"], "", { image: "app", platforms: "linux/amd64" }),
    ).rejects.toThrow();
    await expect(
      run(T["docker-image-multi-architecture-build-generator"], "", { image: "app:1", platforms: "linux/foo" }),
    ).rejects.toThrow();
  });
  it("tag comparison orders SemVer correctly", async () => {
    const r = await run(T["docker-image-tag-comparison"], "v2.0.0\nv10.0.0\nv9.1.0\nlatest", { other: "v2.0.0" });
    expect(r.json?.semverFirst).toEqual(["v10.0.0", "v9.1.0", "v2.0.0"]);
    expect(r.json?.notSemver).toEqual(["latest"]);
  });
  it("dockerfile based analysis", async () => {
    const df =
      "FROM ubuntu\nRUN apt-get update && apt-get install -y curl git=1:2 && pip install flask requests==2.31.0\nADD https://u:p@example.com/x.tgz /opt/\nCOPY . /app\n";
    const d = await run(T["docker-image-dependency-analyzer"], df);
    const pk = d.json?.packages as { name: string; pinned: boolean; manager: string }[];
    expect(pk.find((p) => p.name === "git")?.pinned).toBe(true);
    expect(pk.find((p) => p.name === "curl")?.pinned).toBe(false);
    expect(pk.find((p) => p.name === "requests")?.manager).toBe("pip");
    expect(d.text).not.toContain("u:p@");
    const b = await run(T["docker-image-base-image-analyzer"], "FROM alpine:latest\nFROM gcr.io/distroless/static AS x");
    expect(b.text).toContain("floating tag latest");
    const o = await run(T["docker-image-optimization-advisor"], "FROM golang:1.23\nCOPY . .\nRUN go build -o /app\n");
    expect(JSON.stringify(o.json)).toMatch(/multi-stage/);
    await expect(run(T["docker-image-base-image-analyzer"], "")).rejects.toThrow();
  });
  it("command builders never force, never take secrets", async () => {
    const cl = await run(T["docker-image-cleanup-command-generator"], "", { mode: "unused" });
    expect(cl.text).toMatch(/WARNING/);
    expect(
      cl.text
        .split("\n")
        .filter((l) => !l.startsWith("#"))
        .join("\n"),
    ).not.toContain("--force");
    expect(cl.text.indexOf("image ls")).toBeLessThan(cl.text.indexOf("image prune"));
    expect((await run(T["docker-image-cleanup-command-generator"], "", { mode: "dangling", confirm: true })).text).toContain("--force");
    await expect(run(T["docker-image-cleanup-command-generator"], "", { mode: "pattern", pattern: "a;rm -rf /" })).rejects.toThrow();
    await expect(run(T["docker-image-cleanup-command-generator"], "", { mode: "older", until: "10d" })).rejects.toThrow();
    const bk = await run(T["docker-image-backup-command-generator"], "nginx:1.27\nredis:7", { compression: "gzip" });
    expect(bk.text).toContain("sha256sum");
    await expect(run(T["docker-image-backup-command-generator"], "nginx", { compression: "zstd", shell: "powershell" })).rejects.toThrow();
    await expect(run(T["docker-image-backup-command-generator"], "nginx", { output: "a b; rm" })).rejects.toThrow();
    const rs = await run(T["docker-image-restore-command-generator"], "", { file: "x.tar.gz" });
    expect(rs.text).toMatch(/sha256sum -c .* && docker load/);
    await expect(run(T["docker-image-restore-command-generator"], "", { file: "x; rm -rf /" })).rejects.toThrow();
    await expect(run(T["docker-image-push-command-builder"], "nginx", { source: "app:1" })).rejects.toThrow();
    const pull = await run(T["docker-image-pull-command-builder"], "nginx:1.27", { retries: 2 });
    expect(pull.text).toContain("seq 1 2");
    await expect(run(T["docker-image-pull-command-builder"], "bad image")).rejects.toThrow();
    for (const t of [pull, bk])
      expect(parseDockerWords(commandWords(t.text.split("\n").find((l) => /^docker /.test(l)) ?? "docker ps")).known).toBe(true);
  });
});
