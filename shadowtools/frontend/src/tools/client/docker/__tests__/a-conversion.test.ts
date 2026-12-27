/* Agent A: conversion tools. */
import { describe, expect, it } from "vitest";
import { lintCompose, parseCompose, servicesOf } from "../core/compose";
import { parseDockerWords } from "../core/cli-flags";
import { commandWords } from "../core/docker-common";
import { parseRun } from "../core/dockerrun";
import { conversionTools as T } from "../tools/conversion";
import { run, runAllSamples, yv } from "./a-util";

const RUN =
  "docker run -d --name web -p 8080:80 -v data:/usr/share/nginx/html --restart unless-stopped -e MODE=prod --memory 512m nginx:1.27-alpine";
const C =
  "services:\n  web:\n    image: nginx:1.27-alpine\n    ports: ['8080:80']\n    volumes: ['data:/d']\n    depends_on: [api]\n  api:\n    image: ex/api:1.0\n    environment: {LOG: info, API_TOKEN: secretvalue}\n    healthcheck: {test: [CMD-SHELL, 'wget -q --spider http://127.0.0.1/'], interval: 30s}\nvolumes:\n  data:\n";
const body = (t: string) =>
  t
    .split("\n")
    .filter((l) => !/^(#|REM )/.test(l))
    .join("\n");

describe("conversion tools", () => {
  it("has 16 tools, all samples run", async () => {
    expect(Object.keys(T)).toHaveLength(16);
    expect(await runAllSamples(T)).toEqual([]);
  }, 60_000);
  it("run -> compose -> run keeps the meaning", async () => {
    const c = await run(T["docker-run-to-docker-compose"], RUN);
    const doc = parseCompose(body(c.text));
    expect(lintCompose(doc).filter((i) => i.severity === "error")).toEqual([]);
    const back = await run(T["docker-compose-to-docker-run"], body(c.text), { multiline: false, project: "x" });
    const r = parseRun(back.text.split("\n").filter((l) => l.startsWith("docker"))[0]);
    expect(r.image).toBe("nginx:1.27-alpine");
    expect(r.publish).toEqual(["8080:80"]);
    expect(r.volume).toEqual(["data:/usr/share/nginx/html"]);
    expect(r.restart).toBe("unless-stopped");
    expect(r.memory).toBe("512m");
  });
  it("secrets never travel into generated compose, k8s, ansible, systemd or pipelines", async () => {
    const withSecret = "docker run -d --name api -e DB_PASSWORD=hunter2 -e MODE=prod x/y:1";
    for (const slug of [
      "docker-run-to-docker-compose",
      "docker-run-to-kubernetes-manifest",
      "docker-command-to-ansible-task",
      "docker-command-to-systemd-service",
      "docker-command-to-ci-cd-pipeline",
      "docker-run-to-shell-script",
    ]) {
      const r = await run(T[slug], withSecret);
      expect(slug === "docker-run-to-shell-script" ? true : !r.text.includes("hunter2"), slug).toBe(true);
    }
    const k = await run(T["docker-compose-to-kubernetes-manifest"], C);
    expect(k.text).not.toContain("secretvalue");
    expect(k.text).toContain("secretKeyRef");
  });
  it("kubernetes manifests parse as YAML documents with the right kinds", async () => {
    const r = await run(T["docker-compose-to-kubernetes-manifest"], C, { namespace: "demo", replicas: 2 });
    const docs = r.text
      .split(/^---$/m)
      .map(
        (d) =>
          yv(
            d
              .split("\n")
              .filter((l) => !l.startsWith("# note"))
              .join("\n"),
          ) as Record<string, unknown>,
      )
      .filter((d) => d && d.kind);
    const kinds = docs.map((d) => d.kind);
    expect(kinds).toEqual(expect.arrayContaining(["Namespace", "Deployment", "Service", "PersistentVolumeClaim"]));
    for (const d of docs)
      if (d.kind !== "Namespace") expect((d.metadata as { name: string }).name).toMatch(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/);
  });
  it("helm chart has valid Chart and values", async () => {
    const r = await run(T["docker-compose-to-helm-chart"], C, { chartName: "demo" });
    const files = r.text.split(/^# ===== file: /m).slice(1);
    expect(files).toHaveLength(4);
    const chart = yv(
      files
        .find((f) => f.startsWith("demo/Chart.yaml"))!
        .split("\n")
        .slice(1)
        .join("\n"),
    ) as Record<string, unknown>;
    expect(chart.apiVersion).toBe("v2");
    const values = yv(
      files
        .find((f) => f.startsWith("demo/values.yaml"))!
        .split("\n")
        .slice(1)
        .join("\n"),
    ) as { services: Record<string, unknown> };
    expect(Object.keys(values.services)).toEqual(["web", "api"]);
    await expect(run(T["docker-compose-to-helm-chart"], C, { chartName: "Bad Name" })).rejects.toThrow();
    await expect(run(T["docker-compose-to-helm-chart"], C, { chartVersion: "1" })).rejects.toThrow();
  });
  it("swarm stack drops ignored keys and keeps a valid file", async () => {
    const r = await run(
      T["docker-compose-to-docker-swarm-stack"],
      "version: '3'\nservices:\n  a:\n    build: .\n    container_name: x\n    restart: always\n    mem_limit: 256m\n    depends_on: [b]\n  b:\n    image: y:1\n",
    );
    const c = parseCompose(body(r.text));
    const a = servicesOf(c).a;
    expect(a.build).toBeUndefined();
    expect(a.container_name).toBeUndefined();
    expect((a.deploy as { restart_policy: { condition: string } }).restart_policy.condition).toBe("any");
    expect(c.version).toBeUndefined();
  });
  it("podman conversions qualify images", async () => {
    const r = await run(T["docker-run-to-podman-run"], "docker run -v /var/run/docker.sock:/var/run/docker.sock nginx", { selinux: true });
    expect(r.text).toContain("docker.io/library/nginx");
    expect(r.text).toContain("podman.sock");
    const c = await run(T["docker-compose-to-podman-compose"], C, { selinux: true });
    expect(servicesOf(parseCompose(body(c.text))).web.image).toBe("docker.io/library/nginx:1.27-alpine");
  });
  it("scripts: bash is syntactically plausible and never removes containers", async () => {
    for (const shell of ["bash", "powershell", "cmd"]) {
      const r = await run(T["docker-compose-to-shell-script"], C, { shell, project: "demo" });
      expect(r.text).not.toMatch(/docker rm|rm -f|--force/);
      expect(r.text).toContain("docker network");
    }
    const b = await run(T["docker-compose-to-shell-script"], C, { project: "demo" });
    expect(b.text.indexOf("--name demo-api-1")).toBeLessThan(b.text.indexOf("--name demo-web-1"));
    expect(b.text).toMatch(/^if ! docker container inspect/m);
  });
  it("shell translation preserves words and the current folder", async () => {
    const ps = await run(T["docker-command-to-powershell"], "docker run --rm -v \"$(pwd)\":/app -w /app node:22 sh -c 'echo $HOME'", {
      from: "bash",
      multiline: false,
    });
    expect(ps.text).toContain("${PWD}");
    const words = commandWords(ps.text.replace(/"\$\{PWD\}"/, "X"), "powershell");
    expect(words).toContain("echo $HOME");
    const cmd = await run(T["docker-command-to-windows-cmd"], "docker run -v C:\\Users\\me\\d:/d alpine", {
      from: "cmd",
      paths: "msys",
      multiline: false,
    });
    expect(cmd.text).toContain("/c/Users/me/d:/d");
    const wsl = await run(T["docker-command-to-bash"], "docker run -v C:\\Users\\me\\d:/d alpine", {
      from: "powershell",
      paths: "wsl",
      multiline: false,
    });
    expect(wsl.text).toContain("/mnt/c/Users/me/d:/d");
    await expect(run(T["docker-command-to-bash"], "docker ps | grep x")).rejects.toThrow();
    expect(parseDockerWords(commandWords(wsl.text)).known).toBe(true);
  });
  it("systemd unit has no -d/--restart and quotes safely", async () => {
    const r = await run(T["docker-command-to-systemd-service"], "docker run -d --restart always --name w -e MSG='a $b %c' nginx");
    const exec = r.text.split("\n").find((l) => l.startsWith("ExecStart="))!;
    expect(exec).not.toMatch(/ -d | --restart|--detach/);
    expect(exec).toContain("$$b");
    expect(exec).toContain("%%c");
    await expect(run(T["docker-command-to-systemd-service"], RUN, { docker: "docker" })).rejects.toThrow();
  });
  it("pipelines are YAML for github/gitlab/azure and use stdin login", async () => {
    for (const ci of ["github", "gitlab", "azure"]) {
      const r = await run(T["docker-command-to-ci-cd-pipeline"], "docker build -t a/b:1 .\ndocker push a/b:1", { ci, registry: "ghcr.io" });
      expect(yv(r.text)).toBeTruthy();
      expect(r.text).toContain("--password-stdin");
    }
    expect((await run(T["docker-command-to-ci-cd-pipeline"], "docker build .", { ci: "jenkins" })).text).toContain("pipeline {");
  });
  it("hostile input", async () => {
    await expect(run(T["docker-run-to-docker-compose"], "")).rejects.toThrow();
    await expect(run(T["docker-run-to-docker-compose"], "echo hello")).rejects.toThrow();
    await expect(run(T["docker-compose-to-docker-run"], "services: [")).rejects.toThrow();
    await expect(run(T["docker-compose-to-docker-run"], "a: 1")).rejects.toThrow();
  });
});
