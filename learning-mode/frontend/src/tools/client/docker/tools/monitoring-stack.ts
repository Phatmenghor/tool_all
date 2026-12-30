/* Docker Tools: monitoring stack generators: Prometheus, Grafana, cAdvisor, Loki, a combined Compose stack and a report from a stats snapshot (agent B). */
import {
  O,
  bo,
  clip,
  cmt,
  doc,
  fail,
  fmtBytes,
  join,
  lim,
  mk,
  nu,
  out,
  plain,
  round,
  shellOf,
  tx,
  ta,
  listOpt,
  yq,
  block,
  warn,
  type DockerTool,
} from "../core/b-kit";
import { parseStats } from "../core/b-logs";

const REFS = ["compose-spec", "logging"];
const GEN = (en: string, kh: string) => lim("gen", en, kh);
const IMG = {
  prometheus: "prom/prometheus:v2.54.1",
  grafana: "grafana/grafana:11.2.0",
  cadvisor: "gcr.io/cadvisor/cadvisor:v0.49.1",
  node: "prom/node-exporter:v1.8.2",
  loki: "grafana/loki:3.1.1",
  alertmanager: "prom/alertmanager:v0.27.0",
};
const PIN = "Image versions are examples that were current when this tool was written: check the registry and pin the version you want.";
const PIN_KH = "កំណែរូបភាពជាឧទាហរណ៍ដែលទាន់សម័យពេលសរសេរឧបករណ៍នេះ៖ ពិនិត្យ registry ហើយខ្ទាស់កំណែដែលអ្នកចង់បាន។";
const host = (n: string, v: string): string => {
  const s = plain(n, v);
  if (!/^[A-Za-z0-9._-]+(:\d{1,5})?$/.test(s)) fail("bBadValue", { name: n, detail: clip(s, 40) });
  return s;
};
const port = (n: string, v: number): string => String(v || fail("bBadValue", { name: n, detail: "port" }));

function promYml(interval: string, jobs: string[], targets: string[], alerts: boolean): string {
  const L = [
    "global:",
    `  scrape_interval: ${interval}`,
    `  evaluation_interval: ${interval}`,
    ...(alerts ? ["", "rule_files:", "  - /etc/prometheus/rules.yml"] : []),
    "",
    "scrape_configs:",
    "  - job_name: prometheus",
    "    static_configs:",
    "      - targets: ['localhost:9090']",
  ];
  for (const j of jobs)
    L.push("", `  - job_name: ${yq(j)}`, "    static_configs:", `      - targets: [${targets.map((t) => `'${t}'`).join(", ")}]`);
  return L.join("\n");
}
const RULES =
  'groups:\n  - name: containers\n    rules:\n      - alert: TargetDown\n        expr: up == 0\n        for: 2m\n        labels:\n          severity: critical\n        annotations:\n          summary: "{{ $labels.job }} on {{ $labels.instance }} is down"\n      - alert: ContainerMemoryNearLimit\n        expr: (container_memory_working_set_bytes{name!=""} / container_spec_memory_limit_bytes{name!=""} > 0.9) and container_spec_memory_limit_bytes{name!=""} > 0\n        for: 5m\n        labels:\n          severity: warning\n        annotations:\n          summary: "{{ $labels.name }} uses more than 90% of its memory limit"';

export function stackCompose(sel: Set<string>, o: { bind: string; promPort: number; grafanaPort: number }): string {
  const b = o.bind;
  const S: string[] = ["services:"];
  if (sel.has("prometheus"))
    S.push(
      "  prometheus:",
      `    image: ${IMG.prometheus}`,
      "    restart: unless-stopped",
      "    volumes:",
      "      - ./prometheus.yml:/etc/prometheus/prometheus.yml:ro",
      ...(sel.has("rules") ? ["      - ./rules.yml:/etc/prometheus/rules.yml:ro"] : []),
      "      - prometheus-data:/prometheus",
      "    command:",
      "      - --config.file=/etc/prometheus/prometheus.yml",
      "      - --storage.tsdb.retention.time=15d",
      "    ports:",
      `      - "${b}:${o.promPort}:9090"`,
      "    networks: [monitoring]",
    );
  if (sel.has("grafana"))
    S.push(
      "  grafana:",
      `    image: ${IMG.grafana}`,
      "    restart: unless-stopped",
      "    environment:",
      "      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_ADMIN_PASSWORD:?set GRAFANA_ADMIN_PASSWORD in an .env file that is not committed}",
      '      GF_USERS_ALLOW_SIGN_UP: "false"',
      "    volumes:",
      "      - grafana-data:/var/lib/grafana",
      "      - ./grafana/provisioning:/etc/grafana/provisioning:ro",
      "    ports:",
      `      - "${b}:${o.grafanaPort}:3000"`,
      "    networks: [monitoring]",
    );
  if (sel.has("cadvisor"))
    S.push(
      "  cadvisor:",
      `    image: ${IMG.cadvisor}`,
      "    restart: unless-stopped",
      "    privileged: false",
      "    volumes:",
      "      - /:/rootfs:ro",
      "      - /var/run:/var/run:ro",
      "      - /sys:/sys:ro",
      "      - /var/lib/docker/:/var/lib/docker:ro",
      "    devices:",
      "      - /dev/kmsg",
      "    networks: [monitoring]",
    );
  if (sel.has("node-exporter"))
    S.push(
      "  node-exporter:",
      `    image: ${IMG.node}`,
      "    restart: unless-stopped",
      "    command:",
      "      - --path.rootfs=/host",
      "    volumes:",
      "      - /:/host:ro,rslave",
      "    pid: host",
      "    networks: [monitoring]",
    );
  if (sel.has("loki"))
    S.push(
      "  loki:",
      `    image: ${IMG.loki}`,
      "    restart: unless-stopped",
      "    command: -config.file=/etc/loki/config.yaml",
      "    volumes:",
      "      - ./loki-config.yaml:/etc/loki/config.yaml:ro",
      "      - loki-data:/loki",
      "    ports:",
      `      - "${b}:3100:3100"`,
      "    networks: [monitoring]",
    );
  const vols = [sel.has("prometheus") && "prometheus-data", sel.has("grafana") && "grafana-data", sel.has("loki") && "loki-data"].filter(
    (x): x is string => !!x,
  );
  S.push("", "networks:", "  monitoring: {}");
  if (vols.length) S.push("", "volumes:", ...vols.map((v) => `  ${v}: {}`));
  return S.join("\n");
}
const LOKI =
  "auth_enabled: false\n\nserver:\n  http_listen_port: 3100\n\ncommon:\n  path_prefix: /loki\n  replication_factor: 1\n  ring:\n    kvstore:\n      store: inmemory\n  storage:\n    filesystem:\n      chunks_directory: /loki/chunks\n      rules_directory: /loki/rules\n\nschema_config:\n  configs:\n    - from: 2024-01-01\n      store: tsdb\n      object_store: filesystem\n      schema: v13\n      index:\n        prefix: index_\n        period: 24h\n\nlimits_config:\n  retention_period: RETENTION\n\ncompactor:\n  working_directory: /loki/compactor\n  retention_enabled: true\n  delete_request_store: filesystem";
const loki = (days: number): string => LOKI.replace("RETENTION", `${days * 24}h`);

const BIND = tx(
  "bind",
  "127.0.0.1",
  "Host address the web ports are published on (127.0.0.1 = this machine only).",
  "អាសយដ្ឋាន host ដែលច្រកគេហទំព័របោះផ្សាយ (127.0.0.1 = ម៉ាស៊ីននេះតែប៉ុណ្ណោះ)។",
);

export const monitoringStackTools: Record<string, DockerTool> = {
  "docker-monitoring-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ monitoring របស់ Docker",
    ov: [
      "Writes the pieces that make Docker observable: the daemon metrics endpoint (metrics-addr), the matching Prometheus scrape job, and a cAdvisor run command for per-container metrics.",
      "សរសេរផ្នែកដែលធ្វើឲ្យ Docker អាចសង្កេតបាន៖ endpoint ម៉ែត្រ daemon (metrics-addr) job scrape Prometheus ដែលត្រូវគ្នា និងពាក្យបញ្ជា run របស់ cAdvisor សម្រាប់ម៉ែត្រក្នុងមួយ container។",
    ],
    use: [
      "Use it when you already run Prometheus and only need the Docker side; for a whole stack use the monitoring stack generator.",
      "ប្រើវាពេលអ្នកដំណើរការ Prometheus ស្រាប់ ហើយត្រូវការតែផ្នែក Docker៖ សម្រាប់ stack ទាំងមូលប្រើកម្មវិធីបង្កើត monitoring stack។",
    ],
    lim: GEN(
      `The daemon metrics endpoint has no authentication: bind it to 127.0.0.1 or a private address only. daemon.json changes need a Docker restart. ${PIN}`,
      `endpoint ម៉ែត្ររបស់ daemon គ្មានការផ្ទៀងផ្ទាត់៖ bind វាទៅ 127.0.0.1 ឬអាសយដ្ឋានឯកជនតែប៉ុណ្ណោះ។ ការផ្លាស់ប្តូរ daemon.json ត្រូវចាប់ផ្តើម Docker ឡើងវិញ។ ${PIN_KH}`,
    ),
    input: false,
    opts: [
      tx("metricsAddr", "127.0.0.1:9323", "metrics-addr (host:port).", "metrics-addr (host:port)។"),
      tx("interval", "15s", "Scrape interval.", "ចន្លោះ scrape។"),
      O.shell,
    ],
    s: [{}, { metricsAddr: "10.0.0.5:9323", interval: "30s", shell: "powershell" }],
    rel: ["docker-prometheus-configuration-generator", "docker-cadvisor-configuration-generator", "docker-monitoring-stack-generator"],
    refs: ["logging", "cli-reference"],
    run: (o) => {
      const shell = shellOf(o);
      const m = host("metricsAddr", o.str("metricsAddr", "127.0.0.1:9323") ?? "");
      if (m.startsWith("0.0.0.0"))
        fail("bBadValue", { name: "metricsAddr", detail: "do not expose unauthenticated metrics on every interface" });
      const iv = plain("interval", o.str("interval", "15s") ?? "");
      if (!/^\d{1,4}[smh]$/.test(iv)) fail("bBadValue", { name: "interval", detail: "15s" });
      return out(
        join(
          doc(shell, "Docker monitoring pieces", "Linux (daemon.json at /etc/docker), Docker Desktop (Settings > Docker Engine)"),
          cmt("1. daemon.json: Docker engine metrics (restart Docker afterwards)"),
          JSON.stringify({ "metrics-addr": m }, null, 2),
          cmt("2. prometheus.yml: scrape the engine and cAdvisor"),
          promYml(iv, ["docker"], [m], false).replace("targets: ['" + m + "']", `targets: ['${m}']`) +
            `\n\n  - job_name: cadvisor\n    static_configs:\n      - targets: ['cadvisor:8080']`,
          cmt("3. cAdvisor on the host (read-only mounts; see the cAdvisor generator for Compose):"),
          block(
            shell,
            ["docker", "run", "-d", "--name=cadvisor"],
            [
              ["--restart", "unless-stopped"],
              ["-p", "127.0.0.1:8080:8080"],
              ["-v", "/:/rootfs:ro"],
              ["-v", "/var/run:/var/run:ro"],
              ["-v", "/sys:/sys:ro"],
              ["-v", "/var/lib/docker/:/var/lib/docker:ro"],
              ["--device", "/dev/kmsg"],
            ],
            [IMG.cadvisor],
          ),
          cmt("Check: curl -s http://" + m + "/metrics | head"),
        ),
        "monitoring-config.txt",
      );
    },
  }),

  "docker-prometheus-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ Prometheus របស់ Docker",
    ov: [
      "Writes prometheus.yml with scrape jobs for the targets you list (cAdvisor, node exporter, the Docker engine, your apps) and an optional alert rules file.",
      "សរសេរ prometheus.yml ជាមួយ job scrape សម្រាប់គោលដៅដែលអ្នករាយ (cAdvisor, node exporter, engine Docker, កម្មវិធីរបស់អ្នក) និងឯកសារច្បាប់ព្រមានជាជម្រើស។",
    ],
    use: ["Enter one job per line as name=host:port[,host:port].", "បញ្ចូលមួយ job ក្នុងមួយបន្ទាត់ជា name=host:port[,host:port]។"],
    lim: GEN(
      "Static targets only (no service discovery). Alert rules use cAdvisor metric names and need cAdvisor to be scraped. Test with: promtool check config prometheus.yml.",
      "គោលដៅស្ថិតតែប៉ុណ្ណោះ (គ្មានការរកឃើញសេវា)។ ច្បាប់ព្រមានប្រើឈ្មោះម៉ែត្រ cAdvisor ហើយត្រូវការ scrape cAdvisor។ សាកល្បងដោយ៖ promtool check config prometheus.yml។",
    ),
    input: false,
    opts: [
      ta(
        "jobs",
        "Jobs, one per line: name=host:port[,host:port].",
        "job មួយក្នុងមួយបន្ទាត់៖ name=host:port[,host:port]។",
        "cadvisor=cadvisor:8080\nnode=node-exporter:9100\ndocker=host.docker.internal:9323",
      ),
      tx("interval", "15s", "Scrape interval.", "ចន្លោះ scrape។"),
      bo("alerts", true, "Also write alert rules (rules.yml).", "ក៏សរសេរច្បាប់ព្រមាន (rules.yml)។"),
    ],
    s: [{}, { jobs: "api=api:8080", interval: "30s", alerts: false }],
    rel: ["docker-monitoring-stack-generator", "docker-grafana-configuration-generator", "docker-cadvisor-configuration-generator"],
    refs: REFS,
    run: (o) => {
      const iv = plain("interval", o.str("interval", "15s") ?? "");
      if (!/^\d{1,4}[smh]$/.test(iv)) fail("bBadValue", { name: "interval", detail: "15s" });
      const jobs = listOpt(o, "jobs");
      if (jobs.length === 0) fail("bNoData", { what: "job" });
      const L = [
        "global:",
        `  scrape_interval: ${iv}`,
        `  evaluation_interval: ${iv}`,
        ...(o.bool("alerts", true) ? ["", "rule_files:", "  - /etc/prometheus/rules.yml"] : []),
        "",
        "scrape_configs:",
        "  - job_name: prometheus",
        "    static_configs:",
        "      - targets: ['localhost:9090']",
      ];
      for (const j of jobs.slice(0, 100)) {
        const i = j.indexOf("=");
        if (i < 1) fail("bBadValue", { name: "jobs", detail: `${clip(j, 30)}: name=host:port expected` });
        const name = plain("jobs", j.slice(0, i));
        if (!/^[A-Za-z_][A-Za-z0-9_-]{0,60}$/.test(name)) fail("bBadValue", { name: "job name", detail: clip(name, 30) });
        const ts = j
          .slice(i + 1)
          .split(",")
          .map((t) => host("jobs", t.trim()));
        L.push("", `  - job_name: ${name}`, "    static_configs:", `      - targets: [${ts.map((t) => `'${t}'`).join(", ")}]`);
      }
      return out(
        join(
          cmt("prometheus.yml"),
          L.join("\n"),
          o.bool("alerts", true) && join(cmt("rules.yml"), RULES),
          cmt("Check: promtool check config prometheus.yml && promtool check rules rules.yml"),
        ),
        "prometheus.yml.txt",
      );
    },
  }),

  "docker-grafana-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ Grafana របស់ Docker",
    ov: [
      "Writes Grafana provisioning files: data sources for Prometheus and Loki, a dashboard provider, and the Compose service with the admin password read from a variable you set outside the file.",
      "សរសេរឯកសារ provisioning របស់ Grafana៖ data source សម្រាប់ Prometheus និង Loki អ្នកផ្តល់ dashboard និងសេវា Compose ជាមួយពាក្យសម្ងាត់ admin អានពីអថេរដែលអ្នកកំណត់ក្រៅឯកសារ។",
    ],
    use: [
      "Mount the files under ./grafana/provisioning and start Grafana; import a dashboard JSON into the dashboards folder.",
      "mount ឯកសារក្រោម ./grafana/provisioning ហើយចាប់ផ្តើម Grafana៖ នាំចូល JSON dashboard ទៅថត dashboards។",
    ],
    lim: GEN(
      `No password is written: GF_SECURITY_ADMIN_PASSWORD is required from the environment. ${PIN}`,
      `គ្មានពាក្យសម្ងាត់ត្រូវបានសរសេរទេ៖ GF_SECURITY_ADMIN_PASSWORD ត្រូវតែមកពី environment។ ${PIN_KH}`,
    ),
    input: false,
    opts: [
      tx("prometheusUrl", "http://prometheus:9090", "Prometheus URL.", "URL Prometheus។"),
      tx("lokiUrl", "", "Loki URL (empty = no Loki data source).", "URL Loki (ទទេ = គ្មាន data source Loki)។"),
      BIND,
      nu("port", 3000, 1, 65535, "Host port.", "ច្រក host។"),
    ],
    s: [{}, { lokiUrl: "http://loki:3100", bind: "0.0.0.0", port: 3001 }],
    rel: ["docker-prometheus-configuration-generator", "docker-loki-configuration-generator", "docker-monitoring-stack-generator"],
    refs: REFS,
    run: (o) => {
      const url = (n: string, v: string) => {
        const s = plain(n, v);
        if (!/^https?:\/\/[A-Za-z0-9._-]+(:\d{1,5})?(\/[A-Za-z0-9._/-]*)?$/.test(s)) fail("bBadValue", { name: n, detail: clip(s, 40) });
        return s;
      };
      const p = url("prometheusUrl", o.str("prometheusUrl", "") ?? "");
      const l = (o.str("lokiUrl", "") ?? "").trim() ? url("lokiUrl", o.str("lokiUrl", "") ?? "") : "";
      const bind = host("bind", o.str("bind", "127.0.0.1") ?? "");
      const ds = [
        "apiVersion: 1",
        "datasources:",
        "  - name: Prometheus",
        "    type: prometheus",
        "    access: proxy",
        `    url: ${p}`,
        "    isDefault: true",
        ...(l ? ["  - name: Loki", "    type: loki", "    access: proxy", `    url: ${l}`] : []),
      ].join("\n");
      const prov =
        "apiVersion: 1\nproviders:\n  - name: default\n    type: file\n    options:\n      path: /etc/grafana/provisioning/dashboards-json";
      const svc = `services:\n  grafana:\n    image: ${IMG.grafana}\n    restart: unless-stopped\n    environment:\n      GF_SECURITY_ADMIN_PASSWORD: \${GRAFANA_ADMIN_PASSWORD:?set GRAFANA_ADMIN_PASSWORD outside this file}\n      GF_USERS_ALLOW_SIGN_UP: "false"\n    volumes:\n      - grafana-data:/var/lib/grafana\n      - ./grafana/provisioning:/etc/grafana/provisioning:ro\n    ports:\n      - "${bind}:${port("port", o.int("port", 3000, 1, 65535))}:3000"\n\nvolumes:\n  grafana-data: {}`;
      return out(
        join(
          cmt("grafana/provisioning/datasources/datasources.yaml"),
          ds,
          cmt("grafana/provisioning/dashboards/dashboards.yaml (put dashboard JSON files in grafana/provisioning/dashboards-json)"),
          prov,
          cmt("compose.yaml (service)"),
          svc,
          cmt("Set GRAFANA_ADMIN_PASSWORD in a git-ignored .env file or your secret store."),
        ),
        "grafana-config.txt",
      );
    },
  }),

  "docker-cadvisor-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ cAdvisor របស់ Docker",
    ov: [
      "Writes the cAdvisor docker run command and Compose service with the standard read-only host mounts, with the web port bound to localhost by default and the housekeeping interval.",
      "សរសេរពាក្យបញ្ជា docker run របស់ cAdvisor និងសេវា Compose ជាមួយ mount host បានតែអានស្តង់ដារ ច្រកគេហទំព័រ bind ទៅ localhost តាមលំនាំដើម និង housekeeping interval។",
    ],
    use: [
      "Use it to get per-container CPU, memory, network and disk metrics for Prometheus.",
      "ប្រើវាដើម្បីទទួលម៉ែត្រ CPU ការចងចាំ បណ្តាញ និងថាសក្នុងមួយ container សម្រាប់ Prometheus។",
    ],
    lim: GEN(
      `cAdvisor needs read access to host directories; it does NOT need privileged mode or the Docker socket in this form. Linux hosts: Docker Desktop shows the VM, not your Mac or Windows host. ${PIN}`,
      `cAdvisor ត្រូវការសិទ្ធិអានថតរបស់ host៖ វា មិន ត្រូវការរបៀប privileged ឬ Docker socket ក្នុងទម្រង់នេះទេ។ host Linux៖ Docker Desktop បង្ហាញ VM មិនមែន Mac ឬ Windows របស់អ្នកទេ។ ${PIN_KH}`,
    ),
    input: false,
    opts: [
      BIND,
      nu("port", 8080, 1, 65535, "Host port.", "ច្រក host។"),
      tx("housekeeping", "30s", "--housekeeping_interval.", "--housekeeping_interval។"),
      O.shell,
    ],
    s: [{}, { bind: "0.0.0.0", port: 8081, housekeeping: "10s", shell: "powershell" }],
    rel: ["docker-prometheus-configuration-generator", "docker-monitoring-stack-generator", "docker-stats-analyzer"],
    refs: REFS,
    run: (o) => {
      const shell = shellOf(o);
      const bind = host("bind", o.str("bind", "127.0.0.1") ?? "");
      const pt = o.int("port", 8080, 1, 65535);
      const hk = plain("housekeeping", o.str("housekeeping", "30s") ?? "");
      if (!/^\d{1,4}[smh]$/.test(hk)) fail("bBadValue", { name: "housekeeping", detail: "30s" });
      const svc = `services:\n  cadvisor:\n    image: ${IMG.cadvisor}\n    restart: unless-stopped\n    command:\n      - --housekeeping_interval=${hk}\n      - --docker_only=true\n    volumes:\n      - /:/rootfs:ro\n      - /var/run:/var/run:ro\n      - /sys:/sys:ro\n      - /var/lib/docker/:/var/lib/docker:ro\n    devices:\n      - /dev/kmsg\n    ports:\n      - "${bind}:${pt}:8080"`;
      return out(
        join(
          doc(shell, "cAdvisor", "Linux hosts"),
          bind === "0.0.0.0" &&
            warn(
              "cAdvisor has no login: port is published on every interface. Put a firewall or a reverse proxy with authentication in front.",
            ),
          block(
            shell,
            ["docker", "run", "-d", "--name=cadvisor"],
            [
              ["--restart", "unless-stopped"],
              ["-p", `${bind}:${pt}:8080`],
              ["-v", "/:/rootfs:ro"],
              ["-v", "/var/run:/var/run:ro"],
              ["-v", "/sys:/sys:ro"],
              ["-v", "/var/lib/docker/:/var/lib/docker:ro"],
              ["--device", "/dev/kmsg"],
            ],
            [IMG.cadvisor, `--housekeeping_interval=${hk}`, "--docker_only=true"],
          ),
          cmt("Compose Specification:"),
          svc,
          cmt(`Metrics: http://${bind === "0.0.0.0" ? "HOST" : bind}:${pt}/metrics`),
        ),
        "cadvisor.txt",
      );
    },
  }),

  "docker-loki-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ Loki របស់ Docker",
    ov: [
      "Writes a single-node Loki config (filesystem storage, TSDB schema, retention), the Compose service, and how to send container logs to it with the Loki Docker driver plugin or a Fluent Bit/Promtail collector.",
      "សរសេរការកំណត់ Loki node តែមួយ (ទំនិញឯកសារ schema TSDB ការរក្សា) សេវា Compose និងរបៀបផ្ញើ log container ទៅវាដោយ plugin driver Docker របស់ Loki ឬឧបករណ៍ប្រមូល Fluent Bit/Promtail។",
    ],
    use: [
      "Use it for a small host or a lab; for production plan object storage and authentication.",
      "ប្រើវាសម្រាប់ host តូច ឬមន្ទីរពិសោធន៍៖ សម្រាប់ production រៀបចំ object storage និងការផ្ទៀងផ្ទាត់។",
    ],
    lim: GEN(
      `Loki has no authentication in this config (auth_enabled: false): keep it on a private network. The driver plugin must be installed on every host and applies to new containers. ${PIN}`,
      `Loki គ្មានការផ្ទៀងផ្ទាត់ក្នុងការកំណត់នេះ (auth_enabled: false)៖ រក្សាវាលើបណ្តាញឯកជន។ plugin driver ត្រូវដំឡើងលើគ្រប់ host ហើយអនុវត្តចំពោះ container ថ្មី។ ${PIN_KH}`,
    ),
    input: false,
    opts: [nu("retentionDays", 7, 1, 3650, "Log retention in days.", "ការរក្សា log ជាថ្ងៃ។"), BIND, O.shell],
    s: [{}, { retentionDays: 30, bind: "10.0.0.5", shell: "powershell" }],
    rel: ["docker-grafana-configuration-generator", "docker-fluentd-configuration-generator", "docker-monitoring-stack-generator"],
    refs: REFS,
    run: (o) => {
      const shell = shellOf(o);
      const bind = host("bind", o.str("bind", "127.0.0.1") ?? "");
      const d = o.int("retentionDays", 7, 1, 3650);
      return out(
        join(
          doc(shell, "Loki", "Linux, Docker Desktop"),
          cmt("loki-config.yaml"),
          loki(d),
          cmt("compose.yaml (service)"),
          stackCompose(new Set(["loki"]), { bind, promPort: 9090, grafanaPort: 3000 }),
          cmt("Send container logs: install the driver plugin once per host (needs Docker restart-free plugin enable):"),
          shell === "bash"
            ? "docker plugin install grafana/loki-docker-driver:latest --alias loki --grant-all-permissions"
            : "docker plugin install grafana/loki-docker-driver:latest --alias loki --grant-all-permissions",
          cmt("daemon.json (new containers):"),
          JSON.stringify(
            {
              "log-driver": "loki",
              "log-opts": {
                "loki-url": `http://${bind === "0.0.0.0" ? "localhost" : bind}:3100/loki/api/v1/push`,
                "loki-batch-size": "400",
                "max-size": "10m",
                "max-file": "3",
              },
            },
            null,
            2,
          ),
          cmt("Read-only check: curl -s http://" + (bind === "0.0.0.0" ? "localhost" : bind) + ":3100/ready"),
        ),
        "loki-config.txt",
      );
    },
  }),

  "docker-monitoring-stack-generator": mk({
    kh: "កម្មវិធីបង្កើត monitoring stack របស់ Docker",
    ov: [
      "Writes a Compose monitoring stack from the parts you tick (Prometheus, Grafana, cAdvisor, node exporter, Loki) with matching prometheus.yml and Loki config, ports on localhost by default and the Grafana password taken from the environment.",
      "សរសេរ monitoring stack Compose ពីផ្នែកដែលអ្នកធីក (Prometheus, Grafana, cAdvisor, node exporter, Loki) ជាមួយ prometheus.yml និងការកំណត់ Loki ដែលត្រូវគ្នា ច្រកលើ localhost តាមលំនាំដើម និងពាក្យសម្ងាត់ Grafana យកពី environment។",
    ],
    use: [
      "Save the files side by side and run 'docker compose up -d' after setting GRAFANA_ADMIN_PASSWORD.",
      "រក្សាទុកឯកសារអមគ្នា ហើយដំណើរការ 'docker compose up -d' ក្រោយកំណត់ GRAFANA_ADMIN_PASSWORD។",
    ],
    lim: GEN(
      `Single host, no TLS and no login on Prometheus, cAdvisor or Loki: keep ports on localhost or a private network. ${PIN} Validate with: docker compose config -q.`,
      `host តែមួយ គ្មាន TLS និងគ្មានការចូលលើ Prometheus, cAdvisor ឬ Loki៖ រក្សាច្រកលើ localhost ឬបណ្តាញឯកជន។ ${PIN_KH} ផ្ទៀងផ្ទាត់ដោយ៖ docker compose config -q។`,
    ),
    input: false,
    opts: [
      bo("prometheus", true, "Include Prometheus.", "រួមបញ្ចូល Prometheus។"),
      bo("grafana", true, "Include Grafana.", "រួមបញ្ចូល Grafana។"),
      bo("cadvisor", true, "Include cAdvisor.", "រួមបញ្ចូល cAdvisor។"),
      bo("nodeExporter", false, "Node exporter (host metrics)", "Node exporter (ម៉ែត្រ host)"),
      bo("loki", false, "Include Loki.", "រួមបញ្ចូល Loki។"),
      BIND,
      nu("retentionDays", 7, 1, 3650, "Loki retention (days).", "ការរក្សា Loki (ថ្ងៃ)។"),
    ],
    s: [{}, { nodeExporter: true, loki: true, bind: "10.0.0.5", retentionDays: 14 }],
    rel: ["docker-prometheus-configuration-generator", "docker-grafana-configuration-generator", "docker-cadvisor-configuration-generator"],
    refs: REFS,
    run: (o) => {
      const bind = host("bind", o.str("bind", "127.0.0.1") ?? "");
      const sel = new Set<string>();
      for (const [k, n] of [
        ["prometheus", "prometheus"],
        ["grafana", "grafana"],
        ["cadvisor", "cadvisor"],
        ["nodeExporter", "node-exporter"],
        ["loki", "loki"],
      ] as const)
        if (o.bool(k, k === "prometheus" || k === "grafana" || k === "cadvisor")) sel.add(n);
      if (sel.size === 0) fail("bBadValue", { name: "components", detail: "tick at least one" });
      if (sel.has("prometheus")) sel.add("rules");
      const targets: string[] = [];
      const jobs: [string, string][] = [];
      if (sel.has("cadvisor")) jobs.push(["cadvisor", "cadvisor:8080"]);
      if (sel.has("node-exporter")) jobs.push(["node", "node-exporter:9100"]);
      void targets;
      const pr = [
        "global:",
        "  scrape_interval: 15s",
        "  evaluation_interval: 15s",
        "",
        "rule_files:",
        "  - /etc/prometheus/rules.yml",
        "",
        "scrape_configs:",
        "  - job_name: prometheus",
        "    static_configs:",
        "      - targets: ['localhost:9090']",
        ...jobs.flatMap(([n, t]) => ["", `  - job_name: ${n}`, "    static_configs:", `      - targets: ['${t}']`]),
      ].join("\n");
      const ds = [
        "apiVersion: 1",
        "datasources:",
        ...(sel.has("prometheus")
          ? ["  - name: Prometheus", "    type: prometheus", "    access: proxy", "    url: http://prometheus:9090", "    isDefault: true"]
          : []),
        ...(sel.has("loki") ? ["  - name: Loki", "    type: loki", "    access: proxy", "    url: http://loki:3100"] : []),
      ].join("\n");
      return out(
        join(
          cmt("compose.yaml"),
          stackCompose(sel, { bind, promPort: 9090, grafanaPort: 3000 }),
          sel.has("prometheus") && join(cmt("prometheus.yml"), pr, cmt("rules.yml"), RULES),
          sel.has("grafana") && join(cmt("grafana/provisioning/datasources/datasources.yaml"), ds),
          sel.has("loki") && join(cmt("loki-config.yaml"), loki(o.int("retentionDays", 7, 1, 3650))),
          cmt(
            "Start: export GRAFANA_ADMIN_PASSWORD=...  (or a git-ignored .env)  then  docker compose up -d",
            "Open Grafana at http://" + (bind === "0.0.0.0" ? "HOST" : bind) + ":3000",
          ),
        ),
        "monitoring-stack.txt",
      );
    },
  }),

  "docker-monitoring-report-generator": mk({
    kh: "កម្មវិធីបង្កើតរបាយការណ៍ monitoring របស់ Docker",
    ov: [
      "Builds a Markdown report from a 'docker stats --no-stream' snapshot (and optional notes): totals, top consumers, containers near limits, containers without a memory limit, and next steps.",
      "បង្កើតរបាយការណ៍ Markdown ពីរូបថត 'docker stats --no-stream' (និងកំណត់ចំណាំជាជម្រើស)៖ សរុប អ្នកប្រើប្រាស់កំពូល container ជិតដែនកំណត់ container គ្មានដែនកំណត់ការចងចាំ និងជំហានបន្ទាប់។",
    ],
    use: ["Use it for a ticket or a handover note about the state of a host.", "ប្រើវាសម្រាប់ ticket ឬកំណត់ចំណាំប្រគល់ការងារអំពីស្ថានភាពរបស់ host។"],
    lim: lim(
      "ana",
      "It describes one snapshot only. Numbers come from your paste; nothing is measured. The notes you add are copied as written.",
      "វាពិពណ៌នារូបថតមួយតែប៉ុណ្ណោះ។ លេខមកពីអ្វីដែលអ្នកបិទភ្ជាប់៖ គ្មានអ្វីត្រូវបានវាស់ទេ។ កំណត់ចំណាំដែលអ្នកបន្ថែមត្រូវបានចម្លងដូចដែលបានសរសេរ។",
    ),
    opts: [
      tx("host", "server-01", "Host name for the title.", "ឈ្មោះ host សម្រាប់ចំណងជើង។"),
      nu("hostMemoryGb", 8, 1, 100000, "Host memory (GB).", "ការចងចាំ host (GB)។"),
      ta("notes", "Notes to include.", "កំណត់ចំណាំដែលត្រូវបញ្ចូល។"),
    ],
    s: [
      {
        input:
          "CONTAINER ID   NAME     CPU %     MEM USAGE / LIMIT     MEM %     NET I/O           BLOCK I/O        PIDS\n1a2b3c4d5e6f   web      0.07%     25.5MiB / 512MiB      4.98%     1.2MB / 3.4MB     0B / 0B          5\n2b3c4d5e6f7a   db       182.40%   1.9GiB / 2GiB         95.01%    900kB / 1.1MB     820MB / 4.5GB    38\n3c4d5e6f7a8b   cache    0.40%     12MiB / 7.67GiB       0.15%     4kB / 2kB         0B / 0B          4",
        host: "server-01",
        hostMemoryGb: 8,
      },
      {
        input:
          "CONTAINER ID   NAME   CPU %   MEM USAGE / LIMIT   MEM %   NET I/O   BLOCK I/O   PIDS\n1a2b3c4d5e6f   api    3.20%   120MiB / 1GiB       11.72%  5MB / 8MB   0B / 0B     12",
        host: "lab",
        notes: "Quiet period.",
      },
    ],
    rel: ["docker-stats-analyzer", "docker-performance-report-generator", "docker-resource-usage-calculator"],
    refs: ["cli-reference", "resource-constraints"],
    run: (o, text) => {
      const r = parseStats(text);
      const hostMem = o.int("hostMemoryGb", 8, 1, 100000) * 1024 ** 3;
      const h = plain("host", o.str("host", "host") ?? "host").replace(/[^\w .-]/g, "");
      const cpu = r.reduce((s, x) => s + x.cpu, 0);
      const mem = r.reduce((s, x) => s + x.memUsed, 0);
      const noLim = r.filter((x) => x.memLimit >= hostMem * 0.9).map((x) => x.name || x.id);
      const hot = r.filter((x) => x.cpu >= 80 || x.memPct >= 85).map((x) => `${x.name || x.id} (CPU ${x.cpu}%, memory ${x.memPct}%)`);
      const L = [
        `# Docker monitoring report: ${h}`,
        "",
        "Source: one 'docker stats --no-stream' snapshot (not a trend).",
        "",
        "## Summary",
        `- Containers: ${r.length}`,
        `- CPU in use: ${round(cpu / 100, 2)} cores`,
        `- Memory in use: ${fmtBytes(mem)} of ${fmtBytes(hostMem)} (${round((mem / hostMem) * 100, 1)}%)`,
        "",
        "## Top consumers",
        ...[...r]
          .sort((a, b) => b.cpu - a.cpu)
          .slice(0, 3)
          .map((x) => `- CPU: ${x.name || x.id} ${x.cpu}%`),
        ...[...r]
          .sort((a, b) => b.memUsed - a.memUsed)
          .slice(0, 3)
          .map((x) => `- Memory: ${x.name || x.id} ${fmtBytes(x.memUsed)}`),
        "",
        "## Attention",
        ...(hot.length ? hot.map((x) => `- Near a limit: ${x}`) : ["- No container is above 80% CPU or 85% memory."]),
        ...(noLim.length ? [`- No memory limit: ${noLim.join(", ")}`] : []),
        "",
        "## Next steps",
        "- Collect several snapshots under load before you change limits.",
        "- Set --memory (and --cpus) for containers without limits.",
        "- Add Prometheus and cAdvisor for history (see the monitoring stack generator).",
      ];
      const n = (o.str("notes", "") ?? "").trim();
      if (n) L.push("", "## Notes", n);
      return out(`${L.join("\n")}\n`, "docker-monitoring-report.md", {}, "text/markdown");
    },
  }),
};
