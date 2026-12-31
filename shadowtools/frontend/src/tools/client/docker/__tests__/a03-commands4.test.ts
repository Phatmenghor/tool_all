/* A03: install pages of docs.docker.com/engine/install, logging driver docs, and figures computed by hand from the input. */
import { describe, it } from "vitest";
import { check, type Row } from "./a03-util";

const h = (s: string) => ({ has: s });
const PKG = "docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin";
const apt = (d: string): Row[2 | 3] =>
  [
    h(`https://download.docker.com/linux/${d}/gpg`),
    h("/etc/apt/keyrings/docker."),
    h("apt-get update"),
    h(PKG),
    h("systemctl enable --now docker"),
    h("hello-world"),
  ] as never;
const rpm = (d: string) => [
  h(`https://download.docker.com/linux/${d}/docker-ce.repo`),
  h("dnf"),
  h(PKG),
  h("systemctl enable --now docker"),
];

const LOG = [
  "2026-01-02T03:04:05Z INFO server started",
  "2026-01-02T03:04:07Z WARN slow query 900ms",
  "2026-01-02T03:05:01Z ERROR connection refused to db",
  "2026-01-02T03:05:02Z ERROR connection refused to db",
  "2026-01-02T03:06:00Z INFO recovered",
].join("\n");
const STATS = [
  "CONTAINER ID   NAME   CPU %     MEM USAGE / LIMIT     MEM %     NET I/O          BLOCK I/O        PIDS",
  "aaaaaaaaaaaa   web    150.00%   512MiB / 1GiB         50.00%    1MB / 2MB        3MB / 4MB        5",
  "bbbbbbbbbbbb   db     10.00%    1.8GiB / 2GiB         90.00%    10MB / 20MB      30GB / 40GB      20",
].join("\n");

const rows: Row[] = [
  ["docker-ubuntu-setup-generator", { addUser: true }, "", [...(apt("ubuntu") as never[]), h("usermod -aG docker")]],
  ["docker-debian-setup-generator", {}, "", [...(apt("debian") as never[]), { no: "linux/ubuntu" }]],
  ["docker-rhel-setup-generator", {}, "", rpm("rhel")],
  ["docker-rocky-linux-setup-generator", {}, "", rpm("centos")],
  ["docker-almalinux-setup-generator", {}, "", rpm("centos")],
  ["docker-fedora-setup-generator", {}, "", rpm("fedora")],
  ["docker-centos-stream-setup-generator", {}, "", rpm("centos")],
  [
    "docker-engine-installation-command-generator",
    { distro: "fedora", method: "convenience-script" },
    "",
    [h("curl -fsSL https://get.docker.com -o get-docker.sh"), h("sh get-docker.sh")],
  ],
  [
    "docker-compose-installation-command-generator",
    { method: "binary", os: "linux", arch: "aarch64", version: "v2.35.1" },
    "",
    [
      "FILE=docker-compose-linux-aarch64",
      h("https://github.com/docker/compose/releases/download/v2.35.1/$FILE"),
      h("sha256sum -c"),
      h("cli-plugins/docker-compose"),
      h("install -m 0755"),
      h("docker compose version"),
    ],
  ],
  [
    "docker-buildx-installation-command-generator",
    { method: "binary", os: "linux", arch: "x86_64", version: "v0.21.2" },
    "",
    [
      "FILE=buildx-v0.21.2.linux-amd64",
      h("https://github.com/docker/buildx/releases/download/v0.21.2/$FILE"),
      h("sha256sum -c"),
      h("cli-plugins/docker-buildx"),
      h("install -m 0755"),
      h("docker buildx version"),
    ],
  ],
  [
    "docker-windows-setup-guide-generator",
    { backend: "wsl2", installer: "winget" },
    "",
    [h("winget install"), h("Docker.DockerDesktop"), h("wsl --install")],
  ],
  [
    "docker-macos-setup-guide-generator",
    { chip: "intel", installer: "homebrew" },
    "",
    [h("brew install --cask docker"), h("docker version")],
  ],
  [
    "docker-wsl2-configuration-generator",
    { memory: 6, processors: 3, swap: 1, networkingMode: "mirrored", systemd: true },
    "",
    ["[wsl2]", "memory=6GB", "processors=3", "swap=1GB", "networkingMode=mirrored", "[boot]", "systemd=true"],
  ],
  [
    "docker-offline-installation-guide-generator",
    { distro: "debian", method: "static" },
    "",
    [h("sha256sum -c SHA256SUMS"), h("tar xzvf"), h("/usr/bin/"), h("dockerd")],
  ],
  [
    "docker-offline-package-download-script-generator",
    { distro: "ubuntu", method: "static", version: "28.0.4", arch: "aarch64" },
    "",
    ["VERSION=28.0.4", "ARCH=aarch64", h("https://download.docker.com/linux/static/stable/${ARCH}/docker-${VERSION}.tgz"), h("sha256sum")],
  ],
  [
    "docker-offline-image-transfer-script-generator",
    { platform: "linux/arm64" },
    "nginx:1.27\npostgres:17",
    [h("docker pull --platform linux/arm64"), h("nginx:1.27"), h("postgres:17"), h("docker save"), h("docker load")],
  ],
  [
    "docker-proxy-setup-generator",
    { httpProxy: "http://p.test:3128", httpsProxy: "http://p.test:3129", noProxy: "localhost,.test", scope: "both" },
    "",
    [
      h("/etc/systemd/system/docker.service.d/"),
      h('Environment="HTTP_PROXY=http://p.test:3128"'),
      h('Environment="HTTPS_PROXY=http://p.test:3129"'),
      h('Environment="NO_PROXY=localhost,.test"'),
      h('"httpProxy": "http://p.test:3128"'),
      h('"noProxy": "localhost,.test"'),
      h("systemctl daemon-reload"),
      h("systemctl restart docker"),
    ],
  ],
  [
    "docker-corporate-ca-certificate-setup-generator",
    { registry: "r.test:5000", caFile: "ca.crt", os: "linux-debian" },
    "",
    [h("/etc/docker/certs.d/r.test:5000/ca.crt"), h("/usr/local/share/ca-certificates/"), h("update-ca-certificates")],
  ],
  [
    "docker-user-permission-setup-generator",
    { user: "bo", action: "add" },
    "",
    [h("usermod -aG docker bo"), h("newgrp docker"), h("root")],
  ],
  [
    "docker-selinux-setup-generator",
    { hostPath: "/srv/d", containerPath: "/d", label: "z", image: "i:1" },
    "",
    [h("-v /srv/d:/d:z"), h("getenforce"), h("container_file_t")],
  ],
  [
    "docker-firewall-setup-generator",
    { tool: "iptables", ports: "8080,8443", source: "10.0.0.0/8", iface: "eth0" },
    "",
    [h("DOCKER-USER"), h("-i eth0"), h("10.0.0.0/8"), h("--ctorigdstport 8080"), h("--ctorigdstport 8443")],
  ],
  [
    "docker-service-configuration-generator",
    {
      logMaxSize: "20m",
      logMaxFile: 5,
      liveRestore: true,
      dataRoot: "/data/d",
      registryMirrors: "https://m.test",
      poolBase: "10.99.0.0/16",
      poolSize: 26,
    },
    "",
    [
      h('"log-driver": "json-file"'),
      h('"max-size": "20m"'),
      h('"max-file": "5"'),
      h('"live-restore": true'),
      h('"data-root": "/data/d"'),
      h('"https://m.test"'),
      h('"base": "10.99.0.0/16"'),
      h('"size": 26'),
    ],
  ],
  [
    "docker-installation-verification-script-generator",
    { runHello: true, plugins: true },
    "",
    [h("docker version"), h("docker info"), h("docker run --rm hello-world"), h("docker compose version"), h("docker buildx version")],
  ],
  [
    "docker-upgrade-script-generator",
    { distro: "ubuntu", pinVersion: "5:28.0.4-1~ubuntu.24.04~noble" },
    "",
    [h("apt-get update"), h("docker-ce=5:28.0.4-1~ubuntu.24.04~noble"), h("docker-ce-cli=5:28.0.4-1~ubuntu.24.04~noble")],
  ],
  [
    "docker-uninstallation-script-generator",
    { distro: "ubuntu", removeData: true, confirm: true },
    "",
    [h("apt-get purge"), h("docker-ce"), h("docker-ce-rootless-extras"), "sudo rm -rf /var/lib/docker /var/lib/containerd"],
  ],

  ["docker-logs-filter", { level: "error" }, LOG, [h("03:05:01"), h("03:05:02"), { no: "slow query" }, { no: "started" }]],
  [
    "docker-logs-search-tool",
    { query: "slow", context: 1 },
    LOG,
    [h("server started"), h("slow query 900ms"), h("connection refused"), { no: "recovered" }],
  ],
  ["docker-error-log-extractor", { level: "error" }, LOG, [h("connection refused to db"), { no: "slow query" }, { no: "recovered" }]],
  ["docker-log-timestamp-converter", { to: "epoch-s" }, "2026-01-02T03:04:05Z a", [h("1767323045")]],
  ["docker-log-size-calculator", { maxSizeMb: 10, maxFile: 3 }, LOG, [h("30")]],
  [
    "docker-log-rotation-configuration-generator",
    { driver: "local", maxSize: "15m", maxFile: 4, compress: true },
    "",
    [h('"log-driver": "local"'), h('"max-size": "15m"'), h('"max-file": "4"'), h("--log-opt max-size=15m")],
  ],
  [
    "docker-log-retention-configuration-generator",
    { days: 10, mbPerDay: 40, fileMb: 25 },
    "",
    [h('"max-size": "25m"'), h('"max-file": "16"')],
  ],
  [
    "docker-syslog-configuration-generator",
    { address: "udp://s.test:514", facility: "local0", format: "rfc3164", tag: "{{.Name}}" },
    "",
    [
      h('"log-driver": "syslog"'),
      h('"syslog-address": "udp://s.test:514"'),
      h('"syslog-facility": "local0"'),
      h('"syslog-format": "rfc3164"'),
      { no: "syslog-tls-ca-cert" },
    ],
  ],
  [
    "docker-fluentd-configuration-generator",
    { address: "f.test:24224", tag: "docker.{{.Name}}", async: true, bufferLimit: "2097152" },
    "",
    [
      h('"log-driver": "fluentd"'),
      h('"fluentd-address": "f.test:24224"'),
      h('"fluentd-async": "true"'),
      h('"fluentd-buffer-limit": "2097152"'),
    ],
  ],
  [
    "docker-gelf-logging-configuration-generator",
    { address: "udp://g.test:12201", compression: "zlib", tag: "{{.Name}}", labels: "env" },
    "",
    [h('"log-driver": "gelf"'), h('"gelf-address": "udp://g.test:12201"'), h('"gelf-compression-type": "zlib"'), h('"labels": "env"')],
  ],
  [
    "docker-journald-configuration-generator",
    { tag: "{{.Name}}", maxRetention: "7day", maxUse: "1G" },
    "",
    [h('"log-driver": "journald"'), "[Journal]", "MaxRetentionSec=7day", "SystemMaxUse=1G", h("journalctl")],
  ],
  [
    "docker-health-check-generator",
    { kind: "postgres", interval: "10s", timeout: "3s", retries: 4, startPeriod: "15s" },
    "",
    [h("pg_isready"), h("--interval=10s"), h("--timeout=3s"), h("--retries=4"), h("--start-period=15s"), h("HEALTHCHECK")],
  ],
  [
    "docker-monitoring-configuration-generator",
    { metricsAddr: "127.0.0.1:9400", interval: "30s" },
    "",
    [h('"metrics-addr": "127.0.0.1:9400"'), h("30s")],
  ],
  [
    "docker-prometheus-configuration-generator",
    { jobs: "node=n.test:9100", interval: "20s", alerts: true },
    "",
    [h("scrape_interval: 20s"), h("job_name: node"), h("n.test:9100"), h("groups:"), h("alert:")],
  ],
  [
    "docker-grafana-configuration-generator",
    { prometheusUrl: "http://p.test:9090", lokiUrl: "http://l.test:3100", bind: "127.0.0.1", port: 3333 },
    "",
    [
      h("apiVersion: 1"),
      h("type: prometheus"),
      h("url: http://p.test:9090"),
      h("type: loki"),
      h("url: http://l.test:3100"),
      h("127.0.0.1:3333:3000"),
    ],
  ],
  [
    "docker-cadvisor-configuration-generator",
    { bind: "127.0.0.1", port: 9999, housekeeping: "45s" },
    "",
    [h("gcr.io/cadvisor/cadvisor"), h("127.0.0.1:9999:8080"), h("/var/lib/docker/:/var/lib/docker:ro"), h("--housekeeping_interval=45s")],
  ],
  [
    "docker-loki-configuration-generator",
    { retentionDays: 5, bind: "127.0.0.1" },
    "",
    [h("retention_period: 120h"), h("retention_enabled: true"), h("127.0.0.1:3100:3100")],
  ],
  [
    "docker-monitoring-stack-generator",
    { prometheus: true, grafana: true, cadvisor: true, nodeExporter: true, loki: false, bind: "127.0.0.1", retentionDays: 9 },
    "",
    [h("prom/prometheus"), h("grafana/grafana"), h("cadvisor"), h("node-exporter"), h("9100"), { no: "grafana/loki" }],
  ],

  ["docker-stats-analyzer", { cpuWarn: 80, memWarn: 80 }, STATS, [h("web"), h("150"), h("db"), h("90")]],
  ["docker-memory-usage-analyzer", { hostMemoryGb: 8, warn: 85 }, STATS, [h("db"), h("90")]],
  ["docker-disk-i-o-analyzer", { heavyGb: 10 }, STATS, [h("db"), h("30")]],
];

describe("A03 docker commands 4", () => {
  it.each(rows)("%s", (...row) => check(row as Row));
});
