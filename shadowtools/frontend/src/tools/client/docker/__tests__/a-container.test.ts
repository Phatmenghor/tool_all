/* Agent A: container tools. */
import { describe, expect, it } from "vitest";
import { containerTools as T, explainExit } from "../tools/container";
import { CONTAINER_SAMPLE } from "../tools/container-more";
import { run, runAllSamples } from "./a-util";

describe("container tools", () => {
  it("has 25 tools and all samples run", async () => {
    expect(Object.keys(T)).toHaveLength(25);
    expect(await runAllSamples(T)).toEqual([]);
  }, 60_000);
  it("never prints environment values", async () => {
    for (const s of [
      "docker-container-inspect-json-viewer",
      "docker-container-environment-variable-inspector",
      "docker-container-inspect-json-analyzer",
      "docker-container-migration-script-generator",
    ]) {
      const r = await run(T[s], CONTAINER_SAMPLE, { target: "u@h" });
      expect(r.text, s).not.toContain("hunter2");
    }
  });
  it("flags docker.sock and open ports", async () => {
    const r = await run(T["docker-container-inspect-json-analyzer"], CONTAINER_SAMPLE);
    expect(r.text).toContain("docker.sock");
    expect(r.text).toContain("every interface");
  });
  it("exit codes", () => {
    expect(explainExit(137).meaning).toMatch(/SIGKILL/);
    expect(explainExit(143).meaning).toMatch(/SIGTERM/);
    expect(explainExit(200).meaning).toMatch(/application specific/);
    expect(explainExit(150).meaning).toMatch(/signal 22/);
  });
  it("exit code tool rejects out of range", async () => {
    const r = await run(T["docker-container-exit-code-analyzer"], "300\nabc");
    expect(r.text).toContain("0 to 255");
  });
  it("status text", async () => {
    const r = await run(T["docker-container-status-analyzer"], "Exited (137) 3 minutes ago\nUp 2 hours (unhealthy)");
    expect(r.text).toContain("SIGKILL");
    expect(r.text).toContain("healthcheck");
  });
  it("calculators", async () => {
    const c = await run(T["docker-container-cpu-limit-calculator"], "", { hostCpus: 8, cores: "2", percent: "", weights: "a 2\nb 1" });
    expect(c.json?.cfs).toMatchObject({ quotaMicroseconds: 200000 });
    await expect(run(T["docker-container-cpu-limit-calculator"], "", { hostCpus: 2, cores: "4" })).rejects.toThrow();
    const m = await run(T["docker-container-memory-limit-calculator"], "", {
      heapMb: 512,
      metaspaceMb: 128,
      threads: 50,
      stackKb: 1024,
      nativeMb: 64,
      marginPercent: 20,
    });
    expect(m.json?.requiredMb).toBe(Math.ceil((512 + 128 + 50 + 64) * 1.2));
    await expect(
      run(T["docker-container-memory-reservation-calculator"], "", { limit: "100m", percent: 50, hostMemory: "x" }),
    ).rejects.toThrow();
    await expect(run(T["docker-container-resource-limit-generator"], "", { memory: "512m", memoryReservation: "1g" })).rejects.toThrow();
    await expect(run(T["docker-container-ulimit-generator"], "nofile=10:5")).rejects.toThrow();
  });
  it("generators are safe", async () => {
    const cfg = await run(T["docker-container-configuration-generator"], "", {
      image: "app:1",
      name: "a",
      ports: "8080:80",
      env: "DB_PASSWORD=x",
      hardened: true,
    });
    expect(cfg.text).toContain("127.0.0.1:8080:80");
    expect(cfg.text).not.toContain("DB_PASSWORD=x");
    await expect(run(T["docker-container-configuration-generator"], "", { name: "bad name; rm" })).rejects.toThrow();
    await expect(run(T["docker-container-name-generator"], "", { project: "a b" })).rejects.toThrow();
    const back = await run(T["docker-container-backup-command-generator"], "", { kind: "volume", target: "v", output: "o" });
    expect(back.text).toContain(":ro");
    await expect(run(T["docker-container-backup-command-generator"], "", { target: "v; rm -rf /" })).rejects.toThrow();
    const rs = await run(T["docker-container-restore-command-generator"], "", {
      kind: "postgres",
      target: "db",
      file: "a.dump",
      confirm: false,
    });
    expect(
      rs.text
        .split("\n")
        .filter((l) => !l.startsWith("#"))
        .join("\n"),
    ).not.toContain("--clean");
    const rs2 = await run(T["docker-container-restore-command-generator"], "", {
      kind: "postgres",
      target: "db",
      file: "a.dump",
      confirm: true,
    });
    expect(rs2.text).toContain("--clean");
    const mg = await run(T["docker-container-migration-script-generator"], CONTAINER_SAMPLE, { target: "u@h", volumes: "web-data" });
    expect(mg.text).not.toMatch(/StrictHostKeyChecking|-o\s+UserKnownHostsFile/);
    await expect(run(T["docker-container-migration-script-generator"], CONTAINER_SAMPLE, { target: "h; rm -rf /" })).rejects.toThrow();
  });
});
