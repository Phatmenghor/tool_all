/* A03: figures worked out by hand from the input (see the comment on each group). */
import { describe, it } from "vitest";
import { check, type Row } from "./a03-util";

const h = (s: string) => ({ has: s });
const n = (s: string) => ({ no: s });
const STATS = [
  "CONTAINER ID   NAME   CPU %     MEM USAGE / LIMIT     MEM %     NET I/O          BLOCK I/O        PIDS",
  "aaaaaaaaaaaa   web    150.00%   512MiB / 1GiB         50.00%    1MB / 2MB        3MB / 4MB        5",
  "bbbbbbbbbbbb   db     10.00%    1.5GiB / 2GiB         75.00%    10MB / 20MB      30GB / 40GB      20",
].join("\n");
const LOG = [
  "2026-01-02T03:04:05Z INFO server started",
  "2026-01-02T03:04:07Z WARN slow query 900ms",
  "2026-01-02T03:05:01Z ERROR connection refused to db",
  "2026-01-02T03:05:02Z ERROR connection refused to db",
  "2026-01-02T03:06:00Z INFO recovered",
].join("\n");
const EVENTS = ["03:04:05", "03:04:15", "03:04:25"]
  .map((t) => `2026-01-02T${t}Z container die aaa (exitCode=137, image=db:1, name=dbx)`)
  .concat("2026-01-02T03:04:30Z container start bbb (image=n:1, name=webx)")
  .join("\n");
const D = "sha256:" + "d".repeat(64);
const E = "sha256:" + "e".repeat(64);
const manifest = JSON.stringify({
  schemaVersion: 2,
  mediaType: "application/vnd.oci.image.manifest.v1+json",
  config: { mediaType: "application/vnd.oci.image.config.v1+json", digest: D, size: 1000 },
  layers: [
    { mediaType: "application/vnd.oci.image.layer.v1.tar+gzip", digest: E, size: 2000000 },
    { mediaType: "application/vnd.oci.image.layer.v1.tar+gzip", digest: D, size: 3000000 },
  ],
});
const slow = "FROM node:22\nWORKDIR /app\nCOPY . .\nRUN npm install\nRUN apt-get update\nRUN apt-get install -y curl\nCMD node x.js\n";
const build =
  "#1 [internal] load build definition from Dockerfile\n#1 DONE 0.1s\n\n#2 [1/3] FROM docker.io/library/node:22\n#2 CACHED\n\n#3 [2/3] COPY . .\n#3 DONE 2.0s\n\n#4 [3/3] RUN npm ci\n#4 DONE 40.0s\n";

const rows: Row[] = [
  // 1.5 of 8 cores = 18.8%; CFS quota = 1.5 * period 100000; shares = 1.5 * 1024
  [
    "docker-cpu-resource-calculator",
    {},
    "",
    [h("--cpus 1.5"), h("18.8% of 8 cores"), h("--cpu-period=100000 --cpu-quota=150000"), h("--cpu-shares=1536")],
  ],
  // 75% of 512 MB = 384; GOMEMLIMIT = 90% of 512 MiB
  [
    "docker-memory-resource-calculator",
    {},
    "",
    [h("--memory 512m"), h("--memory-reservation 384m"), h("--memory-swap 512m"), h("GOMEMLIMIT=460MiB")],
  ],
  // 3*0.5 + 2*1 + 1*2 = 5.5 cores; 3*0.5 + 2*1 + 4 = 7.5 GiB; host 8*0.75 = 6 cores, 16*0.75 - 1 = 11 GiB
  [
    "docker-resource-capacity-planner",
    { hostCores: 8, hostMemoryGb: 16, headroomPct: 25, overheadMb: 1024 },
    "api 0.5 512m 3\nworker 1 1g 2\ndb 2 4g 1",
    [h('"totalCpu":5.5'), h('"totalMemory":"7.5 GiB"'), h('"usablePerHost":"6 cores, 11 GiB"'), h('"hostsNeeded":1')],
  ],
  // floor(8*0.8/0.5) = 12; floor(16384*0.8/266) = 49
  ["docker-container-density-calculator", {}, "", [h('"byCpu":12,"byMemory":49,"fits":12,"limitedBy":"CPU"')]],
  // 10 * 300 MB * (1 + 2*0.4) = 5400 MB; 20 GB * 1.5; 10 * 30 MB; + 10 GB; * 1.25
  [
    "docker-storage-capacity-calculator",
    {},
    "",
    [
      h('"images":"5.03 GiB"'),
      h('"volumesInOneYear":"27.94 GiB"'),
      h('"logs":"286.1 MiB"'),
      h('"subtotal":"42.56 GiB"'),
      h('"recommendedDisk":"53.2 GiB"'),
    ],
  ],
  // 500 rps * 2 KB * 8 * 1.1 = 8.8 Mbit/s; * 50 KB = 220; 500 MB * 8 / 1000 = 4 s
  [
    "docker-network-bandwidth-calculator",
    {},
    "",
    [h('"incomingMbps":8.8,"outgoingMbps":220,"outgoingOfLink":"22%"'), h('"imagePullSeconds":4')],
  ],
  // +50% headroom: 512 MiB -> 768m, 1.5 GiB -> 2.25 GiB rounded up to the next size 3g; 1.5 cores -> 2.25
  [
    "docker-resource-limit-advisor",
    {},
    STATS,
    [h('"suggestedMemory":"768m","suggestedCpus":2.25'), h('"suggestedMemory":"3g","suggestedCpus":0.25')],
  ],
  ["docker-cpu-usage-analyzer", {}, STATS, [h('"totalCores":1.6,"hostLoadPercent":40')]],
  ["docker-network-usage-analyzer", {}, STATS, [h('"totalReceived":"11 MB","totalSent":"22 MB"'), h('"share":"90.91%"')]],
  [
    "docker-resource-usage-calculator",
    {},
    STATS,
    [
      h('"cpuUsed":"1.6 of 4 cores (40%)"'),
      h('"memoryUsed":"2 GiB of 8 GiB (25%)"'),
      h('"memoryHeadroom":"4.4 GiB"'),
      h('"moreContainersLikeTheAverage":2'),
    ],
  ],
  [
    "docker-stats-output-parser",
    {},
    STATS,
    [
      '"memoryBytes": 536870912,',
      '"memoryLimitBytes": 2147483648,',
      '"netRxBytes": 1000000,',
      '"blockWriteBytes": 40000000000,',
      '"cpuPercent": 150,',
    ],
  ],
  [
    "docker-monitoring-report-generator",
    { host: "host-q", hostMemoryGb: 8 },
    STATS,
    ["- Memory in use: 2 GiB of 8 GiB (25%)", "- CPU in use: 1.6 cores", "- CPU: web 150%", "- Memory: db 1.5 GiB", h("host-q")],
  ],
  ["docker-base-image-comparison", { needGlibc: true }, "", [h('"recommendation":"debian slim (-slim)"')]],
  [
    "docker-distroless-image-configuration-generator",
    { language: "go", entry: "app" },
    "",
    [h("CGO_ENABLED=0"), h("gcr.io/distroless/static"), h("COPY --from=build"), h('["/app"]')],
  ],
  [
    "docker-build-cache-configuration-generator",
    { image: "r.test/a", type: "gha", ecosystem: "npm" },
    "",
    [h("--cache-from type=gha"), h("--cache-to type=gha,mode=max"), h("--mount=type=cache,target=/root/.npm")],
  ],
  [
    "docker-buildkit-configuration-generator",
    { gcGb: 30, parallelism: 3, mirror: "m.test" },
    "",
    [h("[worker.oci]"), h("max-parallelism = 3"), h('mirrors = ["m.test"]'), h("30")],
  ],
  [
    "docker-buildx-configuration-generator",
    { image: "r.test/a", tag: "4.0", platforms: "linux/amd64,linux/arm64", push: true },
    "",
    [h("docker buildx create"), h("--platform linux/amd64,linux/arm64"), h("r.test/a:4.0"), h("--push")],
  ],
  [
    "docker-build-benchmark-script-generator",
    { context: "./c", touchFile: "R.md", runs: 4, csv: "t.csv" },
    "",
    [h("docker build --no-cache"), h("./c"), h("R.md"), h("t.csv"), h("4")],
  ],

  ["docker-build-optimization-analyzer", {}, slow, [h("npm"), h("apt-get")]],
  ["docker-multi-stage-build-optimizer", {}, slow, [h("AS build"), h("--from=build")]],
  ["docker-image-layer-optimization-advisor", {}, slow, [h("apt-get")]],
  [
    "docker-alpine-image-compatibility-checker",
    {},
    "FROM python:3.12\nRUN apt-get update && apt-get install -y libpq-dev gcc\nRUN pip install numpy\n",
    [h("apt-get"), h("libpq-dev"), h("numpy")],
  ],
  [
    "docker-image-size-optimization-advisor",
    {},
    "IMAGE          CREATED        CREATED BY                                      SIZE      COMMENT\nabc123         2 days ago     RUN /bin/sh -c apt-get install -y gcc            350MB\ndef456         2 days ago     COPY . /app                                      5MB",
    [h('"size":"333.79 MiB","share":"98.59%"'), h("Compilers were installed in the final image")],
  ],
  [
    "docker-image-history-analyzer",
    { top: 1 },
    "IMAGE          CREATED        CREATED BY                                      SIZE      COMMENT\nabc123         2 days ago     RUN /bin/sh -c apt-get install -y gcc            350MB\ndef456         2 days ago     COPY . /app                                      5MB",
    [h("338.55 MiB"), h("333.79 MiB"), h("gcc"), n('"createdBy":"COPY')],
  ],
  ["docker-build-time-analyzer", { top: 1 }, build, [h("npm ci"), h("40"), h("42.1")]],
  ["docker-build-cache-analyzer", {}, build, [h('"cached":1')]],
  [
    "docker-container-startup-time-analyzer",
    {},
    '[{"Name":"/api-s","Created":"2026-01-02T03:04:00Z","State":{"StartedAt":"2026-01-02T03:04:07.5Z"}}]',
    [h("api-s"), h("7.5")],
  ],
  [
    "docker-compose-performance-analyzer",
    {},
    "services:\n  web:\n    image: n:1\n    volumes: ['./src:/usr/share/x']\n",
    [h("web"), h("limit")],
  ],
  ["docker-performance-report-generator", { title: "R-55" }, slow, [h("R-55"), h("npm")]],

  ["docker-logs-viewer", { level: "warn" }, LOG, [h("slow query"), h("connection refused"), n("server started")]],
  ["docker-logs-parser", {}, "2026-01-02T03:04:05Z level=info msg=up port=8081", [h("port"), h("8081"), h("info")]],
  ["docker-logs-formatter", { time: "none" }, LOG, [h("server started"), n("2026-01-02")]],
  ["docker-logs-analyzer", {}, LOG, [h('"error":2'), h('"warn":1'), h('"info":2')]],
  [
    "docker-logs-comparison",
    { other: "2026-01-03T00:00:00Z ERROR disk full now" },
    LOG,
    [h("disk full now"), h("connection refused to db")],
  ],
  [
    "docker-json-log-viewer",
    { fields: "msg,port" },
    '{"level":"info","msg":"started","port":8082,"zzz":"hidden-f"}',
    [h("started"), h("8082"), n("hidden-f")],
  ],
  ["docker-log-frequency-analyzer", { bucket: "minute" }, LOG, [h("03:04"), h("03:05"), h("03:06")]],
  ["docker-events-parser", {}, EVENTS, [h("dbx"), h("137"), h("webx"), h("die")]],
  ["docker-events-analyzer", { flapAfter: 3 }, EVENTS, [h("dbx"), h("3")]],
  [
    "docker-health-check-validator",
    {},
    "FROM n:1\nHEALTHCHECK --interval=2s --timeout=30s CMD curl -f http://localhost/ || exit 1\n",
    [h("timeout"), h("interval")],
  ],
  [
    "docker-health-check-status-analyzer",
    {},
    '[{"Name":"/dbq","State":{"Status":"running","Health":{"Status":"unhealthy","FailingStreak":6,"Log":[{"ExitCode":1,"Output":"refused-77"}]}}}]',
    [h("dbq"), h("unhealthy"), h("6"), h("refused-77")],
  ],

  // 1000 + 2,000,000 + 3,000,000 = 5,001,000 bytes
  ["docker-image-manifest-viewer", {}, manifest, [h(D), h(E), h("5")]],
  ["docker-registry-manifest-inspector", {}, manifest, [h('"kind":"manifest"'), h('"layerCount":2'), h('"valid":true')]],
  ["docker-image-manifest-validator", {}, manifest.replace(E, "sha256:zz"), [h("digest"), h("false")]],
  [
    "docker-image-manifest-generator",
    { type: "image", config: `${D} 1234` },
    `${E} 2811478`,
    [
      h('"schemaVersion": 2'),
      h('"mediaType": "application/vnd.oci.image.manifest.v1+json"'),
      h(`"digest": "${D}"`),
      h(`"digest": "${E}"`),
      h('"size": 2811478'),
    ],
  ],

  [
    "docker-dangling-image-detector",
    {},
    "REPOSITORY   TAG       IMAGE ID       CREATED        SIZE\n<none>       <none>    abc111abc111   2 days ago     100MB\nnginx        1.27      def222def222   2 days ago     190MB",
    [h('"dangling":1,"danglingSize":"95.37 MiB"'), h("abc111abc111"), n("def222def222")],
  ],
  [
    "docker-unused-image-analyzer",
    {
      containers:
        'CONTAINER ID   IMAGE        COMMAND   CREATED      STATUS      PORTS     NAMES\nccc333ccc333   nginx:1.27   "n"       2 days ago   Up 2 days             web1',
    },
    "REPOSITORY   TAG      IMAGE ID       CREATED       SIZE\nnginx        1.27     aaa111aaa111   2 days ago    190MB\nredis        7        bbb222bbb222   2 days ago    117MB",
    [h("redis"), h("111.58 MiB"), n("aaa111aaa111")],
  ],
  [
    "docker-unused-container-analyzer",
    {},
    'CONTAINER ID   IMAGE     COMMAND   CREATED        STATUS                     PORTS     NAMES\naaa111aaa111   n:1       "x"       2 days ago     Exited (0) 2 days ago                run-old\nbbb222bbb222   n:1       "x"       2 days ago     Up 2 days                            run-live',
    [h("run-old"), n("run-live")],
  ],
  [
    "docker-unused-volume-analyzer",
    { used: "pgdata" },
    "DRIVER    VOLUME NAME\nlocal     pgdata\nlocal     orphan-v",
    [h("orphan-v"), h('"unused"')],
  ],
  [
    "docker-unused-network-analyzer",
    { used: "appnet" },
    "NETWORK ID     NAME        DRIVER    SCOPE\n1111aaaa1111   bridge      bridge    local\n2222bbbb2222   appnet      bridge    local\n3333cccc3333   stale-n     bridge    local",
    [h("stale-n")],
  ],
  [
    "docker-cleanup-preview-tool",
    {},
    "TYPE            TOTAL   ACTIVE   SIZE      RECLAIMABLE\nImages          25      3        10GB      7GB (70%)\nContainers      4       1        1GB       500MB (50%)\nLocal Volumes   2       1        2GB       1GB (50%)\nBuild Cache     9       0        3GB       3GB",
    [h('"totalReclaimableByDocker":"10.71 GiB"'), h('"reclaimable":"476.84 MiB","percent":50'), h("docker image prune --all")],
  ],
  [
    "docker-cleanup-impact-analyzer",
    {},
    "docker volume rm pgdata\ndocker image prune -f",
    [h("docker volume rm pgdata"), h("data"), h("docker image prune -f")],
  ],
  // images 7 + containers 0.5 + build cache 3 = 10.5 GB
  [
    "docker-disk-space-recovery-calculator",
    { images: true, containers: true, volumes: false, buildCache: true },
    "TYPE            TOTAL   ACTIVE   SIZE      RECLAIMABLE\nImages          25      3        10GB      7GB (70%)\nContainers      4       1        1GB       500MB (50%)\nLocal Volumes   2       1        2GB       1GB (50%)\nBuild Cache     9       0        3GB       3GB",
    [h('"estimatedFreed":"9.78 GiB"')],
  ],
  [
    "docker-version-compatibility-checker",
    {},
    "Client:\n Version:           24.0.7\n API version:       1.43\nServer: Docker Engine - Community\n Engine:\n  Version:          20.10.0\n  API version:      1.41 (minimum version 1.12)",
    [h('"engine":"20.10"'), h('"feature":"BuildKit is the default builder (Linux)","needs":"engine 23.0+","available":"no"')],
  ],

  [
    "docker-swarm-node-inspect-analyzer",
    {},
    '[{"ID":"n1","Spec":{"Role":"manager","Availability":"drain"},"Description":{"Hostname":"host-z","Resources":{"NanoCPUs":4000000000,"MemoryBytes":8589934592}},"Status":{"State":"down"},"ManagerStatus":{"Leader":false,"Reachability":"unreachable"}}]',
    [h("host-z"), h("drain"), h("down"), h("unreachable")],
  ],
  [
    "docker-swarm-stack-validator",
    {},
    "services:\n  web:\n    image: n:latest\n    build: .\n    container_name: w\n",
    [h("build"), h("container_name")],
  ],
  [
    "docker-swarm-topology-visualizer",
    {},
    [
      "ID".padEnd(30) +
        "HOSTNAME".padEnd(11) +
        "STATUS".padEnd(10) +
        "AVAILABILITY".padEnd(15) +
        "MANAGER STATUS".padEnd(17) +
        "ENGINE VERSION",
      "abc111 *".padEnd(30) + "mgr-1".padEnd(11) + "Ready".padEnd(10) + "Active".padEnd(15) + "Leader".padEnd(17) + "28.0.4",
      "def222".padEnd(30) + "wrk-1".padEnd(11) + "Ready".padEnd(10) + "Active".padEnd(15) + "".padEnd(17) + "28.0.4",
    ].join("\n"),
    [h("mgr-1"), h("wrk-1"), h("Leader")],
  ],
  [
    "docker-swarm-configuration-analyzer",
    {},
    "services:\n  solo:\n    image: n:1\n    deploy:\n      replicas: 1\n",
    [h("solo"), h("replica")],
  ],
  [
    "docker-swarm-troubleshooting-tool",
    {},
    'Error response from daemon: This node is not a swarm manager. Use "docker swarm init" or "docker swarm join" to connect this node to swarm and try again.',
    [h("manager"), h("docker swarm")],
  ],
  [
    "docker-ci-cd-configuration-validator",
    {},
    "name: c\non: push\njobs:\n  b:\n    runs-on: ubuntu-latest\n    steps:\n      - run: docker login -u me -p hunter2\n",
    [h("password"), n("hunter2")],
  ],
  [
    "docker-ci-cd-pipeline-analyzer",
    {},
    "name: c\non:\n  push:\n    branches: [trunk-q]\njobs:\n  build-q:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: docker/build-push-action@v6\n",
    ["System: github", "| build | yes |", "| push | no |", "| vulnerability scan | no |"],
  ],
  [
    "docker-scout-report-analyzer",
    { minSeverity: "high" },
    JSON.stringify({
      version: "2.1.0",
      runs: [
        {
          tool: {
            driver: {
              name: "docker scout",
              rules: [
                { id: "CVE-2025-1", properties: { "security-severity": "9.8" } },
                { id: "CVE-2025-2", properties: { "security-severity": "2.0" } },
              ],
            },
          },
          results: [
            { ruleId: "CVE-2025-1", level: "error", message: { text: "Vulnerability CVE-2025-1 Package: openssl Fixed version: 3.1" } },
            { ruleId: "CVE-2025-2", level: "note", message: { text: "Package: zlib" } },
          ],
        },
      ],
    }),
    [h('"critical":1'), h('"total":1'), h('"id":"CVE-2025-1"'), h('"fixedIn":"3.1"'), n("CVE-2025-2")],
  ],
  [
    "docker-container-dependency-analyzer",
    {},
    '[{"Name":"/app-d","Config":{"Env":["DB_HOST=db-d"],"Labels":{"com.docker.compose.depends_on":"db-d:service_started:false","com.docker.compose.service":"app-d"}},"NetworkSettings":{"Networks":{"n1":{}}}},{"Name":"/db-d","Config":{"Env":[],"Labels":{"com.docker.compose.service":"db-d"}},"NetworkSettings":{"Networks":{"n1":{}}}}]',
    [h("app-d"), h("db-d")],
  ],
  [
    "docker-container-migration-script-generator",
    { target: "u@h.test", volumes: "vol-m" },
    '[{"Name":"/mig","Config":{"Image":"i:5"},"HostConfig":{},"NetworkSettings":{"Networks":{}},"Mounts":[{"Type":"volume","Name":"vol-m","Destination":"/d"}]}]',
    [h("u@h.test"), h("vol-m"), h("i:5"), h("docker save"), h("ssh")],
  ],
];

describe("A03 docker calculators and analyzers", () => {
  it.each(rows)("%s", (...row) => check(row as Row));
});
