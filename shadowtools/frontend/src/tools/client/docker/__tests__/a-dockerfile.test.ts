/* Agent A: Dockerfile tools, generators and .dockerignore. */
import { describe, expect, it } from "vitest";
import { parseDockerfile } from "../core/dockerfile";
import { lintDockerfile } from "../core/dockerfile-lint";
import { LANGS } from "../core/dockerfile-gen";
import { cleanPattern, isIgnored, parseIgnore } from "../core/dockerignore";
import { dockerfileTools } from "../tools/dockerfile";
import { run, runAllSamples } from "./a-util";

const T = dockerfileTools;

describe("dockerfile tools: every sample runs", () => {
  it("has the 29 manifest tools", () => {
    expect(Object.keys(T)).toHaveLength(29);
  });
  it("runs both samples of every tool", async () => {
    expect(await runAllSamples(T)).toEqual([]);
  }, 60_000);
});

describe("dockerfile generator", () => {
  for (const lang of LANGS)
    for (const multistage of [false, true])
      for (const nonRoot of [false, true])
        it(`${lang} multistage=${multistage} nonRoot=${nonRoot}: parses and has no lint errors`, async () => {
          const { text } = await run(T["dockerfile-generator"], "", { language: lang, multistage, nonRoot, healthcheck: true });
          const df = parseDockerfile(text);
          expect(df.problems).toEqual([]);
          expect(df.stages.length).toBeGreaterThan(multistage ? 1 : 0);
          const errs = lintDockerfile(df).filter((i) => i.severity === "error");
          expect(errs, text).toEqual([]);
          const last = df.stages[df.stages.length - 1].instructions;
          if (nonRoot && lang !== "php" && lang !== "static") expect(last.some((i) => i.cmd === "USER")).toBe(true);
        });
  it("rejects nothing silently: the generated user is numeric-safe", async () => {
    const { text } = await run(T["dockerfile-non-root-user-generator"], "", { family: "alpine", user: "svc", uid: 20000 });
    expect(text).toContain("USER 20000:20000");
    await expect(run(T["dockerfile-non-root-user-generator"], "", { user: "bad user; rm -rf /" })).rejects.toThrow();
  });
});

describe("dockerfile analysis tools", () => {
  const BAD =
    "FROM ubuntu\nENV DB_PASSWORD=hunter2\nRUN apt-get update\nRUN apt-get install -y curl\nADD https://x.test/a.tgz /a\nEXPOSE 22";
  it("security analyzer reports names never values", async () => {
    const r = await run(T["dockerfile-security-analyzer"], BAD);
    expect(r.text).toContain("secretInEnv");
    expect(r.text).not.toContain("hunter2");
  });
  it("env extractor masks secrets unless asked", async () => {
    expect((await run(T["dockerfile-environment-variable-extractor"], BAD)).text).not.toContain("hunter2");
    expect((await run(T["dockerfile-environment-variable-extractor"], BAD, { reveal: true })).text).toContain("hunter2");
  });
  it("optimizer output re-parses, merges RUNs and adds flags", async () => {
    const r = await run(
      T["dockerfile-optimizer"],
      'FROM ubuntu:24.04\nRUN apt-get update\nRUN apt-get install -y curl\nADD app.py /app/\nCMD ["x"]',
    );
    const df = parseDockerfile(r.text);
    expect(df.problems).toEqual([]);
    const runs = df.stages[0].instructions.filter((i) => i.cmd === "RUN");
    expect(runs).toHaveLength(1);
    expect(runs[0].args).toContain("--no-install-recommends");
    expect(runs[0].args).toContain("rm -rf /var/lib/apt/lists/*");
    expect(df.stages[0].instructions.some((i) => i.cmd === "COPY")).toBe(true);
    const again = await run(T["dockerfile-optimizer"], r.text);
    expect(again.text).toBe(r.text);
  });
  it("multi-stage converter keeps metadata and re-parses", async () => {
    const r = await run(
      T["dockerfile-multi-stage-build-converter"],
      'FROM golang:1.23\nWORKDIR /src\nCOPY . .\nRUN go build -o /app/app .\nEXPOSE 8080\nCMD ["/app/app"]',
      { runtimeImage: "alpine:3.20", artifacts: "/app/app" },
    );
    const df = parseDockerfile(r.text);
    expect(df.stages).toHaveLength(2);
    expect(df.stages[1].instructions.map((i) => i.cmd)).toEqual(expect.arrayContaining(["RUN", "COPY", "EXPOSE", "USER", "CMD"]));
    await expect(run(T["dockerfile-multi-stage-build-converter"], "FROM a\nFROM b", { artifacts: "/x" })).rejects.toThrow();
  });
  it("editor applies operations", async () => {
    const base = 'FROM node:20 AS build\nRUN npm ci\nFROM node:20-alpine\nCMD ["node", "a.js"]';
    expect((await run(T["dockerfile-editor"], base, { operation: "setBaseImage", value: "node:22" })).text).not.toContain("node:20");
    expect((await run(T["dockerfile-editor"], base, { operation: "setUser", value: "10001" })).text).toContain("USER 10001");
    expect((await run(T["dockerfile-editor"], base, { operation: "setCmd", value: "node b.js --x" })).text).toContain(
      'CMD ["node", "b.js", "--x"]',
    );
    expect((await run(T["dockerfile-editor"], base, { operation: "removeInstruction", value: "cmd" })).text).not.toContain("CMD");
    const added = await run(T["dockerfile-editor"], base, { operation: "addEnv", value: "TZ=UTC" });
    expect(parseDockerfile(added.text).problems).toEqual([]);
  });
  it("build argument generator refuses secret names", async () => {
    await expect(run(T["dockerfile-build-argument-generator"], "NPM_TOKEN=abc")).rejects.toThrow();
    const ok = await run(T["dockerfile-build-argument-generator"], "NODE_VERSION=22\nAPP=x", {
      baseArg: "NODE_VERSION",
      shell: "powershell",
    });
    expect(ok.text).toContain("ARG NODE_VERSION=22\nFROM image:${NODE_VERSION}");
    expect(ok.text).toContain("`");
  });
  it("generated single instructions are valid Dockerfile lines", async () => {
    const lines = [
      (await run(T["dockerfile-health-check-generator"], "", { type: "http-curl", port: 8080 })).text,
      (await run(T["dockerfile-copy-instruction-generator"], "a.txt\nb.txt", { dest: "/x", chown: "1000:1000" })).text,
      (await run(T["dockerfile-run-instruction-generator"], "curl\ngit", { mode: "apt", cache: true })).text,
      (await run(T["dockerfile-label-generator"], "com.example.a=b", { title: "t", version: "1" })).text,
      (await run(T["dockerfile-cmd-generator"], "node server.js")).text,
      (await run(T["dockerfile-entrypoint-generator"], "app --x", {})).text,
    ];
    for (const l of lines) {
      const df = parseDockerfile(`FROM alpine\n${l.replace(/^#.*\n/gm, "")}`);
      expect(df.problems, l).toEqual([]);
      expect(df.stages[0].instructions.length, l).toBeGreaterThan(0);
    }
    expect((await run(T["dockerfile-copy-instruction-generator"], "a\nb", { dest: "/x" })).text).toContain("/x/");
  });
  it("hostile Dockerfile inputs do not hang or crash", async () => {
    await expect(run(T["dockerfile-linter"], "FROM a\u0000b")).rejects.toThrow();
    await expect(run(T["dockerfile-linter"], "   \n")).rejects.toThrow();
    const many = `FROM alpine\n${"RUN echo x \\\n".repeat(30_000)}echo end\n`;
    const t0 = Date.now();
    await run(T["dockerfile-linter"], many);
    expect(Date.now() - t0).toBeLessThan(4000);
    const unterminated = await run(T["dockerfile-validator"], "FROM alpine\nRUN <<EOF\necho a\n");
    expect(unterminated.json?.valid).toBe(false);
    await run(T["dockerfile-analyzer"], `FROM alpine\nRUN echo ${"\uD800"}${"x".repeat(1000)}\n`);
  });
});

describe(".dockerignore", () => {
  it("matches like Docker: last match wins, ** crosses directories, a directory hides its contents", () => {
    const rules = parseIgnore("node_modules\n*.log\n!keep.log\n**/secret*\ndocs/*.md\n!docs/README.md\n");
    const t = (p: string) => isIgnored(rules, p).ignored;
    expect(t("node_modules/a/b.js")).toBe(true);
    expect(t("app.log")).toBe(true);
    expect(t("keep.log")).toBe(false);
    expect(t("a/b/secret.txt")).toBe(true);
    expect(t("secret")).toBe(true);
    expect(t("docs/a.md")).toBe(true);
    expect(t("docs/README.md")).toBe(false);
    expect(t("docs/sub/a.md")).toBe(false);
    expect(t("src/main.js")).toBe(false);
    expect(cleanPattern("/./a//b/../c/")).toBe("a/c");
    const all = parseIgnore("*\n!src\n!package.json");
    expect(isIgnored(all, "README.md").ignored).toBe(true);
    expect(isIgnored(all, "src/deep/x.ts").ignored).toBe(false);
  });
  it("optimizer keeps the exclusion behaviour", async () => {
    const input = "node_modules/\n./node_modules\nnode_modules/.cache\n*.log\n*.log\n.git\nbuild\nbuild/out";
    const o = await run(T["dockerignore-optimizer"], input);
    const before = parseIgnore(input);
    const after = parseIgnore(o.text);
    for (const p of ["node_modules/x", "node_modules/.cache/y", "a.log", ".git/config", "build/out/z", "src/a.ts", "x/build"])
      expect(isIgnored(after, p).ignored, p).toBe(isIgnored(before, p).ignored);
    expect(after.length).toBeLessThan(before.length);
  });
  it("validator flags bad patterns and generator output is valid", async () => {
    const v = await run(T["dockerignore-validator"], "[abc\n!\n*.log\n*.log\n");
    expect(v.json?.valid).toBe(false);
    const g = await run(T["dockerignore-generator"], "", { language: "python" });
    expect(parseIgnore(g.text).every((r) => !r.error)).toBe(true);
    expect(g.text).toContain("__pycache__");
  });
  it("pattern tester caps huge path lists", async () => {
    await expect(run(T["dockerignore-pattern-tester"], "*", { paths: "a\n".repeat(30_000) })).rejects.toThrow();
  });
});
