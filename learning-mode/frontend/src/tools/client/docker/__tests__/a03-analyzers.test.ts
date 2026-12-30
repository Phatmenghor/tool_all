/* A03: analyzers. Each input has a known answer worked out by hand (which service is wrong, which number results). */
import { describe, it } from "vitest";
import { check, type Row } from "./a03-util";

const h = (s: string) => ({ has: s });
const n = (s: string) => ({ no: s });
const chain =
  "services:\n  web:\n    image: n:1\n    depends_on: [api]\n  api:\n    image: a:1\n    depends_on: [db]\n  db:\n    image: p:1\n";
const cycle = "services:\n  aa:\n    image: x:1\n    depends_on: [bb]\n  bb:\n    image: y:1\n    depends_on: [aa]\n";
const vars = "services:\n  web:\n    image: n:${TAG:-1.27}\n    environment:\n      A: ${AAA}\n      B: ${BBB:?set it}\n";
const bad =
  "services:\n  app:\n    image: myapp\n    privileged: true\n    network_mode: host\n    volumes: ['/var/run/docker.sock:/var/run/docker.sock']\n";
const ports =
  "services:\n  one:\n    image: x:1\n    ports: ['8088:80']\n  two:\n    image: y:1\n    ports: ['8088:81']\n  three:\n    image: z:1\n    ports: ['9099:80']\n";
const dockerfile =
  "FROM ubuntu\nMAINTAINER me@x.test\nENV DB_PASSWORD=hunter2\nRUN apt-get update\nRUN apt-get install curl\nADD . /app\nCMD node app.js\n";
const good =
  "FROM node:22-alpine AS build\nWORKDIR /app\nCOPY . .\nRUN npm ci\nFROM nginx:1.27\nCOPY --from=build /app/dist /usr/share/nginx/html\nUSER nginx\n";
const inspect = JSON.stringify([
  {
    Name: "/web-x",
    RestartCount: 7,
    State: {
      Status: "restarting",
      ExitCode: 137,
      OOMKilled: true,
      Health: { Status: "unhealthy", FailingStreak: 4, Log: [{ ExitCode: 7, Output: "curl: (7) Failed to connect" }] },
    },
    Config: {
      Image: "img:9",
      User: "",
      Env: ["API_TOKEN=abcdef123456", "MODE=prod"],
      Healthcheck: { Test: ["CMD", "curl", "-f", "http://localhost/hz"], Retries: 3 },
    },
    HostConfig: {
      RestartPolicy: { Name: "always", MaximumRetryCount: 0 },
      Privileged: true,
      Memory: 134217728,
      NetworkMode: "appnet",
      PortBindings: { "80/tcp": [{ HostIp: "", HostPort: "8095" }] },
    },
    NetworkSettings: {
      Ports: { "80/tcp": [{ HostIp: "0.0.0.0", HostPort: "8095" }] },
      Networks: { appnet: { IPAddress: "172.20.0.5", Gateway: "172.20.0.1" } },
    },
    Mounts: [{ Type: "volume", Name: "vol-q", Source: "/var/lib/docker/volumes/vol-q/_data", Destination: "/srv/q", RW: true }],
  },
]);
const network = JSON.stringify([
  {
    Name: "netq",
    Driver: "bridge",
    Scope: "local",
    Internal: false,
    IPAM: { Config: [{ Subnet: "172.30.0.0/24", Gateway: "172.30.0.1" }] },
    Containers: { abc: { Name: "c-one", IPv4Address: "172.30.0.2/24" } },
  },
]);
const image = JSON.stringify([
  {
    Id: "sha256:" + "a".repeat(64),
    RepoTags: ["app:3"],
    Architecture: "arm64",
    Os: "linux",
    Size: 52428800,
    Created: "2026-01-02T03:04:05Z",
    Config: { Env: ["PATH=/bin"], ExposedPorts: { "3000/tcp": {} }, Cmd: ["node", "s.js"], User: "node" },
    RootFS: { Type: "layers", Layers: ["sha256:l1", "sha256:l2", "sha256:l3"] },
  },
]);
const trivy = JSON.stringify({
  ArtifactName: "app:1",
  Results: [
    {
      Target: "app:1",
      Vulnerabilities: [
        { VulnerabilityID: "CVE-2024-1", PkgName: "openssl", InstalledVersion: "1.0", FixedVersion: "1.1", Severity: "CRITICAL" },
        { VulnerabilityID: "CVE-2024-2", PkgName: "zlib", InstalledVersion: "1.2", Severity: "LOW" },
      ],
    },
  ],
});
const grype = JSON.stringify({
  matches: [
    {
      vulnerability: { id: "CVE-2024-9", severity: "Critical", fix: { versions: ["2.0"], state: "fixed" } },
      artifact: { name: "openssl", version: "1.0" },
    },
    {
      vulnerability: { id: "CVE-2024-8", severity: "Low", fix: { versions: [], state: "not-fixed" } },
      artifact: { name: "zlib", version: "1.2" },
    },
  ],
});
const sbom = JSON.stringify({
  bomFormat: "CycloneDX",
  specVersion: "1.5",
  components: [
    { name: "openssl", version: "3.0.1", type: "library", licenses: [{ license: { id: "Apache-2.0" } }] },
    { name: "zlib", version: "1.3", type: "library" },
  ],
});

const rows: Row[] = [
  ["docker-compose-dependency-analyzer", {}, chain, [h("db"), h("api"), h("web")]],
  ["docker-compose-dependency-visualizer", { direction: "LR" }, chain, [h("LR"), h("-->")]],
  ["docker-compose-circular-dependency-detector", {}, cycle, [h("aa"), h("bb"), h("cycle")]],
  ["docker-compose-environment-variable-extractor", {}, vars, [h("TAG"), h("1.27"), h("AAA"), h("BBB")]],
  ["docker-compose-environment-variable-validator", { env: "AAA=1" }, vars, [h("BBB")]],
  ["docker-compose-security-analyzer", {}, bad, [h('"rule":"privileged"'), h('"rule":"dockerSocket"'), h('"rule":"hostNetwork"')]],
  ["docker-compose-security-checker", {}, bad, [h("rivileged"), h("docker.sock"), h("host")]],
  ["docker-compose-linter", {}, "services:\n  app:\n    image: myapp\n", [h("app"), h("tag")]],
  [
    "docker-compose-port-conflict-detector",
    {},
    ports,
    [h('"conflicts":1'), h('"port":"8088/tcp","between":["first file/one@all interfaces","first file/two@all interfaces"]')],
  ],
  ["docker-compose-comparison", { other: chain.replace("p:1", "p:2") }, chain, [h("db"), h("p:1"), h("p:2")]],
  ["docker-compose-yaml-to-json", { indent: 2 }, "services:\n  a:\n    image: x:1\n", ['"services": {', '"image": "x:1"']],

  ["dockerfile-linter", {}, dockerfile, [h("MAINTAINER"), h("ADD"), h("latest"), h("apt-get")]],
  ["dockerfile-security-analyzer", {}, dockerfile, [h("DB_PASSWORD"), h("root"), n("hunter2")]],
  ["dockerfile-analyzer", {}, good, [h("node:22-alpine"), h("nginx:1.27"), h("build")]],
  ["dockerfile-comparison", { other: good.replace("nginx:1.27", "nginx:1.28") }, good, [h("nginx:1.27"), h("nginx:1.28")]],
  [
    "dockerfile-instruction-inspector",
    { instruction: "COPY" },
    good,
    [h('"total":7,"shown":2'), h('"flags":["--from=build"]'), h("/app/dist /usr/share/nginx/html"), n("npm ci")],
  ],
  [
    "dockerfile-dependency-analyzer",
    {},
    "FROM python:3.12-slim\nRUN apt-get update && apt-get install -y libpq5 curl\nRUN pip install flask==3.0.0\n",
    [h("libpq5"), h("curl"), h("flask")],
  ],
  [
    "dockerfile-layer-analyzer",
    {},
    good,
    [
      h('"stage":"build","base":"node:22-alpine","layers":2,"run":1,"copy":1'),
      h('"totalLayerInstructions":3'),
      h("copy the dependency manifest first"),
    ],
  ],
  ["dockerignore-validator", {}, "node_modules/\n!keep.log\n[abc\n", [h("abc")]],
  ["docker-image-dependency-analyzer", {}, good, [h("node:22-alpine"), h("nginx:1.27"), h("build")]],
  ["docker-image-base-image-analyzer", {}, "FROM ubuntu\nRUN true\n", [h("ubuntu"), h("latest")]],
  [
    "docker-image-optimization-advisor",
    {},
    "FROM ubuntu:latest\nRUN apt-get update && apt-get install -y curl\n",
    [h("latest"), h("--no-install-recommends")],
  ],

  ["docker-environment-variable-validator", {}, "OK_NAME=1\n1BAD=2\nDUP=a\nDUP=b\n", [h("1BAD"), h("DUP")]],
  ["docker-env-file-validator", {}, "OK_NAME=1\nnot a line\nDUP=a\nDUP=b\n", [h("line 2 noEquals"), h("line 4 duplicateKey: DUP")]],
  [
    "docker-environment-variable-comparison",
    { other: "A=1\nB=changed\nD=4" },
    "A=1\nB=2\nC=3",
    [
      h('"onlyInFirst":["C"]'),
      h('"onlyInSecond":["D"]'),
      h('"changed":[{"key":"B","first":"2","second":"changed"}]'),
      h('"unchangedCount":1'),
    ],
  ],
  ["docker-daemon-configuration-analyzer", {}, '{"hosts":["tcp://0.0.0.0:2375"],"log-driver":"json-file"}', [h("2375"), h("max-size")]],

  ["docker-container-inspect-json-viewer", {}, inspect, [h("web-x"), h("img:9"), h("restarting")]],
  ["docker-container-inspect-json-analyzer", {}, inspect, [h("web-x"), h("rivileged")]],
  ["docker-container-status-analyzer", {}, "Exited (137) 3 minutes ago\nUp 2 hours (unhealthy)", [h("137"), h("unhealthy")]],
  ["docker-container-restart-policy-analyzer", {}, inspect, [h("web-x"), h("always"), h("7")]],
  ["docker-container-health-check-analyzer", {}, inspect, [h("unhealthy"), h("http://localhost/hz")]],
  ["docker-container-port-mapping-inspector", {}, inspect, [h("8095"), h("80/tcp")]],
  [
    "docker-container-environment-variable-inspector",
    {},
    inspect,
    [h('"secretLooking":["API_TOKEN"]'), h('"name":"MODE"'), n("abcdef123456")],
  ],
  ["docker-container-mount-inspector", {}, inspect, [h("vol-q"), h("/srv/q")]],
  ["docker-container-network-inspector", {}, inspect, [h("appnet"), h("172.20.0.5"), h("172.20.0.1")]],
  ["docker-container-security-analyzer", {}, inspect, [h("rivileged"), h("API_TOKEN"), h("root"), n("abcdef123456")]],
  [
    "docker-privileged-container-detector",
    {},
    "docker run -d --privileged -v /var/run/docker.sock:/var/run/docker.sock --network host i:1",
    [h("privileged"), h("docker.sock"), h("host")],
  ],
  [
    "docker-rootless-security-checker",
    {},
    "Security Options:\n  seccomp\n   Profile: builtin\n  cgroupns\n Server Version: 28.0.4",
    [h("rootless")],
  ],

  ["docker-container-exit-code-lookup", {}, "Exited (137) 3 minutes ago", [h("137"), h("SIGKILL")]],
  ["docker-container-restart-loop-analyzer", {}, inspect, [h("web-x"), h("7"), h("137")]],
  ["docker-container-oom-error-analyzer", {}, inspect, [h("OOM"), h("128")]],
  ["docker-container-health-check-error-analyzer", {}, inspect, [h("curl: (7) Failed to connect"), h("4")]],
  [
    "docker-container-connectivity-diagnostic-generator",
    { container: "api-1" },
    "db.test:5432",
    [h("docker exec api-1"), h("db.test"), h("5432")],
  ],
  ["docker-system-diagnostic-script-generator", {}, "", [h("docker version"), h("docker info"), h("docker system df"), h("docker ps")]],
  ["docker-troubleshooting-report-generator", { title: "T-77", excerptLines: 5 }, "l1\nl2\nERROR boom-42", [h("T-77"), h("boom-42")]],

  [
    "docker-volume-inspect-json-viewer",
    {},
    '[{"Driver":"local","Name":"vol-z","Mountpoint":"/var/lib/docker/volumes/vol-z/_data","Scope":"local","CreatedAt":"2026-01-02T03:04:05Z"}]',
    [h("vol-z"), h("/var/lib/docker/volumes/vol-z/_data")],
  ],
  ["docker-mount-configuration-validator", {}, "relative/path:not-absolute", [h("absolute")]],
  [
    "docker-volume-permission-analyzer",
    { uid: 1000, gid: 1000 },
    "drwxr-xr-x 2 root root 4096 Jan  1 12:00 data\n-rw-r----- 1 1000 1000 120 Jan  1 12:00 mine",
    [h("data"), h("mine")],
  ],
  [
    "docker-storage-usage-analyzer",
    {},
    "TYPE            TOTAL     ACTIVE    SIZE      RECLAIMABLE\nImages          12        3         4GB       3GB (75%)\nContainers      2         1         10MB      5MB (50%)\nLocal Volumes   1         1         1GB       0B (0%)\nBuild Cache     0         0         0B        0B",
    [h("Images"), h("75")],
  ],
  ["docker-disk-usage-calculator", { diskGb: 100 }, "postgres 431MB\nredis 117MB\nmyapp 1.2GB", [h("1.75")]],
  [
    "docker-storage-driver-inspector",
    {},
    "Server:\n Storage Driver: overlay2\n  Backing Filesystem: xfs\n  Supports d_type: false",
    [h("overlay2"), h("xfs"), h("d_type")],
  ],
  [
    "docker-storage-configuration-analyzer",
    {},
    '{"data-root":"/mnt/dk","storage-driver":"devicemapper"}',
    [h("devicemapper"), h("/mnt/dk")],
  ],

  ["docker-network-inspect-json-viewer", {}, network, [h("netq"), h("172.30.0.0/24"), h("c-one"), h("172.30.0.2")]],
  ["docker-network-topology-visualizer", {}, network, [h("netq"), h("c-one")]],
  [
    "docker-network-configuration-validator",
    { name: "n1", driver: "bridge", subnet: "172.28.0.0/16", gateway: "10.0.0.1" },
    "",
    [h("error gatewayOutsideSubnet"), h('"valid":false')],
  ],
  ["docker-port-mapping-validator", {}, "8080:80\n8080:81\n70000:80", [h("8080"), h("70000")]],
  ["docker-port-exposure-analyzer", {}, "-p 5432:5432\n-p 127.0.0.1:6379:6379", [h("5432"), h("127.0.0.1")]],
  [
    "docker-network-troubleshooting-tool",
    {},
    "Error response from daemon: Bind for 0.0.0.0:8080 failed: port is already allocated",
    [h("8080"), h("already")],
  ],

  [
    "docker-image-reference-parser",
    {},
    "nginx\nlocalhost:5000/team/app:2",
    [h("docker.io"), h("library/nginx"), h("latest"), h("localhost:5000"), h("team/app")],
  ],
  ["docker-image-tag-validator", {}, "1.4.2\n-bad\n.dot\nok_tag", [h("-bad"), h(".dot")]],
  [
    "docker-image-digest-inspector",
    {},
    "Digest: sha256:" + "a".repeat(64) + "\nsha256:abcd",
    [h('"found":2'), h('"digest":"sha256:abcd","algorithm":"sha256","hexLength":4,"valid":false')],
  ],
  ["docker-image-metadata-viewer", {}, image, [h("arm64"), h("3000/tcp"), h("app:3"), h("50")]],
  ["docker-image-layer-inspector", {}, image, [h("sha256:l1"), h("sha256:l3")]],
  [
    "docker-image-comparison",
    { other: image.replace("52428800", "104857600") },
    image,
    [h('"sizeBytes":{"first":52428800,"second":104857600}'), h('"sharedPrefix":3')],
  ],
  ["docker-image-size-calculator", { mbps: 100 }, "a 100MB\nb 25MB", [h("125"), h("10")]],
  ["docker-image-layer-size-analyzer", {}, "base 75MB\ndeps 200MB\napp 25MB", [h("300"), h("deps"), h("66.7")]],
  [
    "docker-image-architecture-inspector",
    { host: "linux/arm64" },
    "linux/amd64\nlinux/arm64/v8",
    [h("linux/amd64"), h("linux/arm64/v8"), h("emulat")],
  ],
  ["docker-image-platform-validator", {}, "linux/x86_64\nlinux/aarch64\nbogus/zzz", [h("linux/amd64"), h("linux/arm64"), h("bogus/zzz")]],
  ["docker-image-tag-comparison", { other: "1.0.0\n1.1.1" }, "1.0.0\n1.2.0", [h("1.2.0"), h("1.1.1")]],

  ["trivy-report-analyzer", { minSeverity: "high" }, trivy, [h("CVE-2024-1"), h("openssl"), h("1.1"), n("CVE-2024-2")]],
  [
    "docker-image-security-report-viewer",
    {},
    trivy,
    [h('"total":2'), h('"critical":1,"high":0,"medium":0,"low":1'), h('"withFixAvailable":1,"withoutFix":1')],
  ],
  ["grype-report-analyzer", { onlyFixable: true }, grype, [h("CVE-2024-9"), n("CVE-2024-8")]],
  ["docker-sbom-viewer", {}, sbom, [h("openssl"), h("3.0.1"), h("Apache-2.0"), h("zlib")]],
];

describe("A03 docker analyzers", () => {
  it.each(rows)("%s", (...row) => check(row as Row));
});
