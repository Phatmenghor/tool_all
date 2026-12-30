/* Agent A: Compose parser, merge, graph, lint, docker run parsing and run/compose conversion. */
import { describe, expect, it } from "vitest";
import { parseDockerWords } from "../core/cli-flags";
import {
  applyMergeKeys,
  dependencyGraph,
  envEntries,
  findCycles,
  interpolations,
  lintCompose,
  mergeCompose,
  parseCompose,
  parsePort,
  parseVolume,
  portRange,
  servicesOf,
  startOrder,
  stringifyCompose,
} from "../core/compose";
import { commandWords } from "../core/docker-common";
import { parseRun, runToService, runWords, runsToCompose, serviceToRun } from "../core/dockerrun";

/* Examples from the Compose Specification and the Compose file reference. */
const SPEC_EXAMPLE = `name: myapp
services:
  frontend:
    image: example/webapp
    ports:
      - "443:8043"
    networks:
      - front-tier
      - back-tier
    configs:
      - httpd-config
    secrets:
      - server-certificate
  backend:
    image: example/database
    volumes:
      - db-data:/etc/data
    networks:
      - back-tier
volumes:
  db-data:
    driver: flocker
    driver_opts:
      size: "10GiB"
configs:
  httpd-config:
    external: true
secrets:
  server-certificate:
    external: true
networks:
  front-tier: {}
  back-tier: {}
`;

const ANCHORS = `x-common: &common
  restart: unless-stopped
  environment:
    TZ: UTC
services:
  a:
    <<: *common
    image: nginx:1.27
  b:
    <<: *common
    image: redis:7
    environment:
      TZ: Asia/Phnom_Penh
`;

describe("parseCompose", () => {
  it("parses the Compose Specification example and round-trips through stringify", () => {
    const c = parseCompose(SPEC_EXAMPLE);
    expect(Object.keys(servicesOf(c))).toEqual(["frontend", "backend"]);
    const back = parseCompose(stringifyCompose(c));
    expect(back).toEqual(c);
    expect(lintCompose(c).filter((i) => i.severity === "error")).toEqual([]);
  });
  it("resolves anchors and merge keys, explicit keys win", () => {
    const c = parseCompose(ANCHORS);
    const s = servicesOf(c);
    expect(s.a.restart).toBe("unless-stopped");
    expect(s.b.environment).toEqual({ TZ: "Asia/Phnom_Penh" });
    expect(
      applyMergeKeys({
        "<<": [
          { a: 1, b: 1 },
          { a: 2, c: 2 },
        ],
        b: 9,
      }),
    ).toEqual({ a: 1, b: 9, c: 2 });
  });
  it("rejects hostile input", () => {
    expect(() => parseCompose("")).toThrow();
    expect(() => parseCompose("- a\n- b\n")).toThrow();
    expect(() => parseCompose("a: 1\n---\nb: 2\n")).toThrow();
    expect(() => parseCompose("a: [\n")).toThrow();
    const bomb = `a: &a [x,x,x,x,x,x,x,x,x]\n${Array.from({ length: 12 }, (_v, i) => `b${i}: &b${i} [${i === 0 ? "*a,*a,*a,*a,*a,*a,*a,*a,*a" : `*b${i - 1},*b${i - 1},*b${i - 1},*b${i - 1},*b${i - 1},*b${i - 1},*b${i - 1},*b${i - 1},*b${i - 1}`}]`).join("\n")}\n`;
    expect(() => parseCompose(bomb)).toThrow();
    expect(() => parseCompose("a: 1\u0000")).toThrow();
  });
  it("normalises ports and volumes", () => {
    expect(parsePort("127.0.0.1:8080:80/udp")).toMatchObject({ hostIp: "127.0.0.1", published: "8080", target: "80", protocol: "udp" });
    expect(parsePort("[::1]:5432:5432")).toMatchObject({ hostIp: "::1", published: "5432" });
    expect(parsePort(80)).toMatchObject({ target: "80" });
    expect(parsePort({ target: 80, published: 8080 })).toMatchObject({ published: "8080" });
    expect(portRange("8000-8003")).toEqual([8000, 8001, 8002, 8003]);
    expect(portRange("${PORT}")).toEqual([]);
    expect(parseVolume("./data:/var/lib/data:ro")).toMatchObject({ type: "bind", readOnly: true, target: "/var/lib/data" });
    expect(parseVolume("db:/data")).toMatchObject({ type: "volume", source: "db" });
    expect(parseVolume("C:\\data:/data")).toMatchObject({ type: "bind", source: "C:\\data", target: "/data" });
    expect(envEntries({ environment: ["A=1", "B"] })).toEqual([
      { key: "A", value: "1" },
      { key: "B", value: undefined },
    ]);
  });
  it("finds dependency cycles and start order", () => {
    const c = parseCompose(
      "services:\n  a: {image: x, depends_on: [b]}\n  b: {image: x, depends_on: {c: {condition: service_healthy}}}\n  c: {image: x, depends_on: [a]}\n  d: {image: x}\n",
    );
    const g = dependencyGraph(c);
    expect(findCycles(g.nodes, g.edges)).toHaveLength(1);
    expect(lintCompose(c).map((i) => i.rule)).toContain("dependencyCycle");
    const ok = dependencyGraph(
      parseCompose("services:\n  web: {image: x, depends_on: [db, cache]}\n  db: {image: y}\n  cache: {image: z, depends_on: [db]}\n"),
    );
    expect(startOrder(ok.nodes, ok.edges).levels).toEqual([["db"], ["cache"], ["web"]]);
    const long = Array.from({ length: 1500 }, (_v, i) => `  s${i}: {image: x${i === 1499 ? "" : `, depends_on: [s${i + 1}]`}}`).join("\n");
    const lg = dependencyGraph(parseCompose(`services:\n${long}\n`));
    expect(findCycles(lg.nodes, lg.edges)).toEqual([]);
  });
  it("lints security and correctness", () => {
    const c = parseCompose(`version: "3.8"
services:
  db:
    image: postgres
    ports: ["5432:5432"]
    environment:
      POSTGRES_PASSWORD: hunter2
  agent:
    image: portainer/agent:2.21.0
    privileged: true
    volumes: ["/var/run/docker.sock:/var/run/docker.sock", "data:/data"]
    ports: ["5432:22"]
    networks: [ghost]
`);
    const r = lintCompose(c).map((i) => i.rule);
    for (const x of [
      "obsoleteVersion",
      "imageLatest",
      "databasePublicPort",
      "plaintextSecret",
      "privileged",
      "dockerSocket",
      "undefinedVolume",
      "undefinedNetwork",
      "portConflict",
      "sshPort",
    ])
      expect(r, x).toContain(x);
    expect(JSON.stringify(lintCompose(c))).not.toContain("hunter2");
  });
  it("extracts interpolation variables", () => {
    const v = interpolations(parseCompose("services:\n  a:\n    image: ${IMG:-nginx}:${TAG:?set TAG}\n    command: echo $$HOME $USER\n"));
    expect(v.map((x) => [x.name, x.operator, x.required])).toEqual([
      ["IMG", ":-", false],
      ["TAG", ":?", true],
      ["USER", "", false],
    ]);
  });
  it("merges like docker compose -f a -f b", () => {
    const m = mergeCompose(
      parseCompose(
        "services:\n  web:\n    image: a\n    command: [x]\n    ports: ['80:80']\n    environment: [A=1, B=2]\n    volumes: ['./a:/a']\n",
      ),
      parseCompose(
        "services:\n  web:\n    image: b\n    command: [y]\n    ports: ['81:80']\n    environment: {B: 3, C: 4}\n    volumes: ['./b:/a', './c:/c']\n",
      ) as never,
    ) as Record<string, unknown>;
    const w = servicesOf(m).web;
    expect(w.image).toBe("b");
    expect(w.command).toEqual(["y"]);
    expect(w.ports).toEqual(["80:80", "81:80"]);
    expect(w.environment).toEqual({ A: "1", B: 3, C: 4 });
    expect(w.volumes).toEqual(["./b:/a", "./c:/c"]);
  });
});

describe("docker run", () => {
  const CMD = `docker run -d --name web --restart unless-stopped -p 8080:80 -p 127.0.0.1:9443:443/tcp -e A=1 -e "B=two words" -v data:/data -v ./conf:/etc/conf:ro --network appnet --memory 512m --cpus 1.5 --health-cmd "curl -f http://localhost/ || exit 1" --health-interval 30s nginx:1.27 nginx -g "daemon off;"`;
  it("parses flags, image and command", () => {
    const r = parseRun(CMD);
    expect(r).toMatchObject({
      name: "web",
      detach: true,
      restart: "unless-stopped",
      image: "nginx:1.27",
      memory: "512m",
      cpus: "1.5",
      network: "appnet",
    });
    expect(r.publish).toEqual(["8080:80", "127.0.0.1:9443:443/tcp"]);
    expect(r.env).toEqual(["A=1", "B=two words"]);
    expect(r.command).toEqual(["nginx", "-g", "daemon off;"]);
    expect(r.warnings).toEqual([]);
  });
  it("handles clusters, attached values, sudo, container run and continuation lines", () => {
    const r = parseRun("sudo docker container run -itd --rm -p8080:80 \\\n  --name=x alpine sh -c 'echo hi'");
    expect(r).toMatchObject({ interactive: true, tty: true, detach: true, rm: true, name: "x", image: "alpine" });
    expect(r.publish).toEqual(["8080:80"]);
    expect(r.command).toEqual(["sh", "-c", "echo hi"]);
  });
  it("keeps flags after the image for the container command", () => {
    const r = parseRun("docker run alpine ls -la --color");
    expect(r.command).toEqual(["ls", "-la", "--color"]);
  });
  it("warns on unknown flags and other subcommands", () => {
    expect(parseRun("docker run --bogus=1 alpine").warnings.join()).toMatch(/not in the flag table/);
    expect(parseRun("docker ps").warnings.join()).toMatch(/not docker run/);
  });
  it("converts run to compose and back", () => {
    const r = parseRun(CMD);
    const { compose } = runsToCompose([r]);
    const text = stringifyCompose(compose);
    const back = parseCompose(text);
    expect(lintCompose(back).filter((i) => i.severity === "error")).toEqual([]);
    const svc = servicesOf(back).web;
    expect(svc).toMatchObject({ image: "nginx:1.27", restart: "unless-stopped", mem_limit: "512m", cpus: 1.5 });
    expect(back.volumes).toEqual({ data: {} });
    expect(back.networks).toEqual({ appnet: { external: true } });
    const again = serviceToRun("web", svc);
    expect(again.publish).toEqual(r.publish);
    expect(again.volume).toEqual(r.volume);
    expect(again.env).toEqual(r.env);
    expect(again.healthCmd).toBe(r.healthCmd);
    expect(runWords(again).includes("nginx:1.27")).toBe(true);
    expect(runToService(r).notes.join()).toMatch(/docker compose up -d/);
  });
  it("parses docker words with global flags and compose subcommands", () => {
    const p = parseDockerWords(commandWords("docker --context prod compose -f a.yml up -d --build web"));
    expect(p.sub).toBe("compose up");
    expect(p.flags.map((f) => f.name)).toEqual(["detach", "build"]);
    expect(p.args).toEqual(["web"]);
  });
});
