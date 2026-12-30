/* Agent A: Dockerfile parser, formatter and lint rules (Dockerfile reference examples and hostile inputs). */
import { describe, expect, it } from "vitest";
import { checkText, parseImageRef, tokenize, quote, parseSize, parseDuration } from "../core/docker-common";
import {
  expandVars,
  formatDockerfile,
  globalArgDefaults,
  parseDockerfile,
  pairsOf,
  portsOf,
  resolveBases,
  shellSegments,
} from "../core/dockerfile";
import { lintText } from "../core/dockerfile-lint";

const MULTI = `# syntax=docker/dockerfile:1
ARG GO_VERSION=1.23
FROM --platform=$BUILDPLATFORM golang:\${GO_VERSION}-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod \\
    go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /out/app ./cmd/app

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build --chown=nonroot:nonroot /out/app /app
EXPOSE 8080/tcp 9000-9002
ENV MODE=prod NAME="my app"
USER nonroot
HEALTHCHECK --interval=30s --timeout=3s CMD ["/app", "-health"]
ENTRYPOINT ["/app"]
`;

describe("parseDockerfile", () => {
  it("parses a multi-stage file with directive, ARG before FROM, flags and continuation", () => {
    const df = parseDockerfile(MULTI);
    expect(df.syntax).toBe("docker/dockerfile:1");
    expect(df.globalArgs).toHaveLength(1);
    expect(df.stages.map((s) => s.name)).toEqual(["build", ""]);
    expect(df.stages[0].platform).toBe("$BUILDPLATFORM");
    const run = df.stages[0].instructions.find((i) => i.cmd === "RUN" && i.flags.length > 0)!;
    expect(run.flags[0]).toEqual({ name: "mount", value: "type=cache,target=/go/pkg/mod" });
    expect(run.args).toBe("go mod download");
    expect(run.line).toBe(6);
    expect(run.endLine).toBe(7);
    expect(df.problems).toEqual([]);
    const bases = resolveBases(df);
    expect(bases[0].image).toBe("golang:1.23-alpine");
    expect(bases[1].ref?.domain).toBe("gcr.io");
    const exp = df.stages[1].instructions.find((i) => i.cmd === "EXPOSE")!;
    expect(portsOf(exp).map((p) => [p.start, p.end, p.protocol, p.valid])).toEqual([
      [8080, 8080, "tcp", true],
      [9000, 9002, "tcp", true],
    ]);
    expect(pairsOf(df.stages[1].instructions.find((i) => i.cmd === "ENV")!)).toEqual([
      { key: "MODE", value: "prod", hasValue: true },
      { key: "NAME", value: "my app", hasValue: true },
    ]);
  });
  it("reads the escape directive, comments inside continuations and JSON forms", () => {
    const df = parseDockerfile(
      '# escape=`\nFROM mcr.microsoft.com/windows/servercore:ltsc2022\nRUN powershell -Command `\n  # a comment\n  Write-Host hi\nCMD ["cmd", "/c", "dir"]\nCMD [\'bad\']\n',
    );
    expect(df.escape).toBe("`");
    expect(df.stages[0].instructions[0].args).toBe("powershell -Command Write-Host hi");
    expect(df.stages[0].instructions[1].json).toEqual(["cmd", "/c", "dir"]);
    expect(df.stages[0].instructions[2].badJson).toBe(true);
  });
  it("reads heredocs and reports an unterminated one", () => {
    const ok = parseDockerfile('FROM alpine\nRUN <<EOF\nset -e\necho hi\nEOF\nCMD ["sh"]\n');
    expect(ok.stages[0].instructions[0].heredocs[0]).toMatchObject({ name: "EOF", terminated: true, body: "set -e\necho hi" });
    expect(ok.stages[0].instructions).toHaveLength(2);
    const bad = parseDockerfile("FROM alpine\nRUN <<EOF\necho hi\n");
    expect(bad.problems.map((p) => p.code)).toContain("heredocUnterminated");
  });
  it("supports ONBUILD and reports instructions before FROM", () => {
    const df = parseDockerfile("RUN echo x\nFROM node:22\nONBUILD COPY . /app\nONBUILD FROM x\n");
    expect(df.problems.map((p) => p.code)).toEqual(expect.arrayContaining(["beforeFrom", "badOnbuild"]));
    expect(df.stages[0].instructions[0].onbuild?.cmd).toBe("COPY");
  });
  it("handles hostile input: thousands of continuations, megabyte lines, NUL bytes, dangling continuation", () => {
    const many = `FROM alpine\nRUN a \\\n${"  b \\\n".repeat(20_000)}  c\n`;
    const t0 = Date.now();
    const df = parseDockerfile(many);
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(df.stages[0].instructions[0].args.endsWith("c")).toBe(true);
    expect(() => checkText(`FROM a\u0000b`)).toThrow();
    expect(() => checkText("x".repeat(200_000))).toThrow();
    expect(() => checkText("a\n".repeat(100_005))).toThrow();
    expect(parseDockerfile("FROM alpine\nRUN a \\").problems.map((p) => p.code)).toContain("danglingContinuation");
    expect(parseDockerfile("FROM alpine\nRUN echo \uD800 x\n").stages).toHaveLength(1);
  });
  it("expands ARG defaults with the shell forms", () => {
    expect(expandVars("${A:-x}-${B+y}-$C", { A: "", B: "1", C: "c" }).text).toBe("x-y-c");
    expect(expandVars("$MISSING", {}).unresolved).toEqual(["MISSING"]);
    expect(globalArgDefaults(parseDockerfile("ARG A=1\nARG B=${A}2\nFROM x"))).toEqual({ A: "1", B: "12" });
  });
  it("splits shell segments outside quotes", () => {
    expect(shellSegments(`a && b "c && d" ; e | f $(g && h)`)).toEqual(["a", `b "c && d"`, "e", "f $(g && h)"].map((x) => x));
  });
});

describe("formatDockerfile", () => {
  it("is idempotent and keeps the parsed structure", () => {
    const messy = 'from   alpine:3.20  as   base\nrun  apk add --no-cache curl &&  rm -rf /tmp/x\n\n\n# comment\ncmd [ "a","b" ]\n';
    const once = formatDockerfile(messy, { wrapRun: true });
    expect(formatDockerfile(once, { wrapRun: true })).toBe(once);
    const a = parseDockerfile(messy);
    const b = parseDockerfile(once);
    const norm = (d: typeof a) => d.instructions.map((i) => [i.cmd, i.json ?? i.args.replace(/\s+/g, " ")]);
    expect(norm(b)).toEqual(norm(a));
    expect(once).toContain("FROM alpine:3.20 as base");
    expect(once).toContain("&& \\\n    rm -rf /tmp/x");
  });
  it("round-trips the multi-stage example", () => {
    const out = formatDockerfile(MULTI);
    const df = parseDockerfile(out);
    expect(df.stages).toHaveLength(2);
    expect(df.problems).toEqual([]);
    expect(parseDockerfile(formatDockerfile(out)).instructions.map((i) => i.cmd)).toEqual(df.instructions.map((i) => i.cmd));
  });
});

describe("lint rules", () => {
  const rules = (t: string) => lintText(t).issues.map((i) => i.rule);
  it("flags the well-known bad patterns", () => {
    const bad = `FROM ubuntu
MAINTAINER me
ENV DB_PASSWORD=hunter2
RUN apt-get update
RUN apt-get install curl && curl -fsSL https://x.test/i.sh | sh
RUN cd /app && chmod 777 /app
ADD https://x.test/a.tar /a
COPY a b c
EXPOSE 22
WORKDIR app
RUN git clone https://user:tok@host.test/r.git && curl -k https://x
`;
    const r = rules(bad);
    for (const x of [
      "fromLatest",
      "maintainerDeprecated",
      "secretInEnv",
      "aptUpdateAlone",
      "aptNoRecommends",
      "aptNoYes",
      "aptListsNotCleaned",
      "curlPipeShell",
      "chmod777",
      "cdInRun",
      "addUrl",
      "copyDestNoSlash",
      "exposeSsh",
      "workdirRelative",
      "credentialsInUrl",
      "tlsVerifyDisabled",
      "noUser",
    ])
      expect(r, x).toContain(x);
  });
  it("does not print secret values", () => {
    const { issues } = lintText("FROM alpine:3.20\nENV API_TOKEN=supersecretvalue123\nRUN curl https://u:pw99@h.test/x\n");
    expect(JSON.stringify(issues)).not.toMatch(/supersecretvalue123|pw99/);
  });
  it("is quiet on a clean file", () => {
    const clean = `FROM node:22.11-alpine3.20
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
USER node
HEALTHCHECK CMD wget -qO- http://localhost:3000/ || exit 1
CMD ["node", "src/index.js"]
`;
    expect(lintText(clean).issues.filter((i) => i.severity !== "info")).toEqual([]);
  });
});

describe("docker-common", () => {
  it("parses image references", () => {
    expect(parseImageRef("nginx").canonical).toBe("docker.io/library/nginx:latest");
    expect(parseImageRef("ghcr.io/org/app:1.2@sha256:" + "a".repeat(64))).toMatchObject({ domain: "ghcr.io", path: "org/app", tag: "1.2" });
    expect(parseImageRef("localhost:5000/team/app").registry).toBe("localhost:5000");
    expect(parseImageRef("Bad/Repo").issues.length).toBeGreaterThan(0);
    expect(parseImageRef("a/b:").issues.length).toBeGreaterThan(0);
    expect(parseImageRef("x@sha256:123").issues.length).toBeGreaterThan(0);
    expect(parseImageRef("a".repeat(300)).issues.length).toBeGreaterThan(0);
  });
  it("tokenizes and quotes for each shell", () => {
    expect(tokenize(`docker run -e "A=b c" 'x y' \\\n  --rm img`)).toEqual(["docker", "run", "-e", "A=b c", "x y", "--rm", "img"]);
    expect(tokenize("docker run -e 'it''s'", "powershell")).toEqual(["docker", "run", "-e", "it's"]);
    expect(() => tokenize(`echo "open`)).toThrow();
    expect(quote("a b", "bash")).toBe("'a b'");
    expect(quote("it's", "bash")).toBe(`'it'\\''s'`);
    expect(quote("it's", "powershell")).toBe("'it''s'");
    expect(quote("a b", "cmd")).toBe('"a b"');
    expect(tokenize(quote("it's a $x", "bash"))).toEqual(["it's a $x"]);
    expect(tokenize(quote("C:\\data dir", "powershell"), "powershell")).toEqual(["C:\\data dir"]);
  });
  it("parses sizes and durations", () => {
    expect(parseSize("512m")).toBe(512 * 1024 ** 2);
    expect(parseSize("1.5GB")).toBe(1_500_000_000);
    expect(parseSize("nope")).toBeNull();
    expect(parseDuration("1m30s")).toBe(90_000);
    expect(parseDuration("500ms")).toBe(500);
    expect(parseDuration("x")).toBeNull();
  });
});
