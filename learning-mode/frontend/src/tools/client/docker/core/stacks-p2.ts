/* Service catalog and stack builder for the Compose stack generators and the environment configuration generators. Images are pinned to specific tags known at the time of writing: newer tags may exist. Secrets are never written: passwords are ${VAR:?} references (or Docker secrets files) and .env.example gets placeholders. (part 2 of 3) */
import { pick } from "./c-kit";
import { clean, Part } from "./stacks-p1";

export const PARTSPart1: Record<string, Part> = {
  postgres: (c) => {
    const [pk, pv] = c.pw("postgres", "POSTGRES_PASSWORD", "POSTGRES_PASSWORD_FILE");
    c.add(
      "postgres",
      clean({
        image: "postgres:17",
        environment: { POSTGRES_DB: c.o.dbName, POSTGRES_USER: c.o.dbUser, [pk]: pv },
        ports: c.port(5432, 5432),
        volumes: ["postgres-data:/var/lib/postgresql/data"],
        healthcheck: c.hc(`pg_isready -U ${c.o.dbUser} -d ${c.o.dbName}`),
      }),
      ["postgres-data"],
    );
  },
  mysql: (c) => {
    const [pk, pv] = c.pw("mysql", "MYSQL_PASSWORD", "MYSQL_PASSWORD_FILE");
    const [rk, rv] = c.pw("mysql", "MYSQL_ROOT_PASSWORD", "MYSQL_ROOT_PASSWORD_FILE");
    c.add(
      "mysql",
      clean({
        image: "mysql:8.4",
        environment: { MYSQL_DATABASE: c.o.dbName, MYSQL_USER: c.o.dbUser, [pk]: pv, [rk]: rv },
        ports: c.port(3306, 3306),
        volumes: ["mysql-data:/var/lib/mysql"],
        healthcheck: c.hc("mysqladmin ping -h 127.0.0.1 --silent", { start: "30s" }),
      }),
      ["mysql-data"],
    );
  },
  mariadb: (c) => {
    const [pk, pv] = c.pw("mariadb", "MARIADB_PASSWORD", "MARIADB_PASSWORD_FILE");
    const [rk, rv] = c.pw("mariadb", "MARIADB_ROOT_PASSWORD", "MARIADB_ROOT_PASSWORD_FILE");
    c.add(
      "mariadb",
      clean({
        image: "mariadb:11.4",
        environment: { MARIADB_DATABASE: c.o.dbName, MARIADB_USER: c.o.dbUser, [pk]: pv, [rk]: rv },
        ports: c.port(3306, 3306),
        volumes: ["mariadb-data:/var/lib/mysql"],
        healthcheck: c.hc("healthcheck.sh --connect --innodb_initialized", { start: "30s" }),
      }),
      ["mariadb-data"],
    );
  },
  redis: (c) => {
    c.add(
      "redis",
      clean({
        image: "redis:7.4-alpine",
        command: ["redis-server", "--appendonly", "yes", ...(c.o.mode === "test" ? ["--save", ""] : [])],
        ports: c.port(6379, 6379),
        volumes: c.o.mode === "test" ? [] : ["redis-data:/data"],
        healthcheck: c.hc("redis-cli ping | grep -q PONG", { interval: "10s" }),
      }),
      c.o.mode === "test" ? [] : ["redis-data"],
    );
  },
  mongodb: (c) => {
    const [pk, pv] =
      c.o.secrets === "file"
        ? c.pw("mongodb", "MONGO_ROOT_PASSWORD", "MONGO_INITDB_ROOT_PASSWORD_FILE")
        : ["MONGO_INITDB_ROOT_PASSWORD", c.v("MONGO_ROOT_PASSWORD", "change-me")];
    c.add(
      "mongodb",
      clean({
        image: "mongo:8.0",
        environment: { MONGO_INITDB_ROOT_USERNAME: "root", [pk]: pv },
        ports: c.port(27017, 27017),
        volumes: ["mongodb-data:/data/db"],
        healthcheck: c.hc("mongosh --quiet --eval 'db.adminCommand({ping: 1}).ok' | grep -q 1", { start: "30s" }),
      }),
      ["mongodb-data"],
    );
  },
  kafka: (c) => {
    c.add(
      "zookeeper",
      clean({
        image: "confluentinc/cp-zookeeper:7.7.1",
        environment: { ZOOKEEPER_CLIENT_PORT: "2181", ZOOKEEPER_TICK_TIME: "2000" },
        volumes: ["zookeeper-data:/var/lib/zookeeper/data"],
      }),
      ["zookeeper-data"],
    );
    c.add(
      "kafka",
      clean({
        image: "confluentinc/cp-kafka:7.7.1",
        environment: {
          KAFKA_BROKER_ID: "1",
          KAFKA_ZOOKEEPER_CONNECT: "zookeeper:2181",
          KAFKA_LISTENERS: "PLAINTEXT://:9092,PLAINTEXT_HOST://:29092",
          KAFKA_ADVERTISED_LISTENERS: "PLAINTEXT://kafka:9092,PLAINTEXT_HOST://localhost:29092",
          KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: "PLAINTEXT:PLAINTEXT,PLAINTEXT_HOST:PLAINTEXT",
          KAFKA_INTER_BROKER_LISTENER_NAME: "PLAINTEXT",
          KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: "1",
          KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: "1",
          KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: "1",
        },
        ports: c.port(29092, 29092),
        volumes: ["kafka-data:/var/lib/kafka/data"],
        depends_on: { zookeeper: { condition: "service_started" } },
        healthcheck: c.hc("kafka-broker-api-versions --bootstrap-server localhost:9092 > /dev/null 2>&1", { start: "40s" }),
      }),
      ["kafka-data"],
    );
    c.notes.push(
      pick([
        "host clients connect to localhost:29092, containers to kafka:9092",
        "កម្មវិធីភ្ញៀវនៅលើម៉ាស៊ីនមេភ្ជាប់ទៅ localhost:29092 ហើយ container ភ្ជាប់ទៅ kafka:9092",
      ]),
    );
  },
  "kafka-kraft": (c) => {
    c.add(
      "kafka",
      clean({
        image: "apache/kafka:3.8.0",
        environment: {
          KAFKA_NODE_ID: "1",
          KAFKA_PROCESS_ROLES: "broker,controller",
          KAFKA_LISTENERS: "PLAINTEXT://:9092,CONTROLLER://:9093,EXTERNAL://:9094",
          KAFKA_ADVERTISED_LISTENERS: "PLAINTEXT://kafka:9092,EXTERNAL://localhost:9094",
          KAFKA_CONTROLLER_LISTENER_NAMES: "CONTROLLER",
          KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: "CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT,EXTERNAL:PLAINTEXT",
          KAFKA_INTER_BROKER_LISTENER_NAME: "PLAINTEXT",
          KAFKA_CONTROLLER_QUORUM_VOTERS: "1@kafka:9093",
          KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: "1",
          KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: "1",
          KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: "1",
          KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS: "0",
        },
        ports: c.port(9094, 9094),
        volumes: ["kafka-data:/var/lib/kafka/data"],
        healthcheck: c.hc("/opt/kafka/bin/kafka-broker-api-versions.sh --bootstrap-server localhost:9092 > /dev/null 2>&1", {
          start: "40s",
        }),
      }),
      ["kafka-data"],
    );
    c.notes.push(
      pick([
        "KRaft mode, one combined broker and controller (development size): host clients connect to localhost:9094, containers to kafka:9092",
        "ម៉ូដ KRaft ដែល broker និង controller រួមគ្នាមួយ (ទំហំសម្រាប់អភិវឌ្ឍន៍)៖ កម្មវិធីភ្ញៀវលើម៉ាស៊ីនភ្ជាប់ទៅ localhost:9094 ហើយ container ភ្ជាប់ទៅ kafka:9092",
      ]),
    );
  },
  "kafka-ui": (c) => {
    c.add(
      "kafka-ui",
      clean({
        image: "provectuslabs/kafka-ui:v0.7.2",
        environment: { KAFKA_CLUSTERS_0_NAME: "local", KAFKA_CLUSTERS_0_BOOTSTRAPSERVERS: "kafka:9092" },
        ports: c.port(8085, 8080),
        depends_on: { kafka: { condition: c.o.healthchecks ? "service_healthy" : "service_started" } },
      }),
    );
  },
  rabbitmq: (c) => {
    const [pk, pv] = c.pw("rabbitmq", "RABBITMQ_DEFAULT_PASS", "RABBITMQ_DEFAULT_PASS_FILE");
    c.add(
      "rabbitmq",
      clean({
        image: "rabbitmq:4.0-management-alpine",
        environment: { RABBITMQ_DEFAULT_USER: c.o.dbUser, [pk]: pv },
        ports: [...c.port(5672, 5672), ...c.port(15672, 15672)],
        volumes: ["rabbitmq-data:/var/lib/rabbitmq"],
        healthcheck: c.hc("rabbitmq-diagnostics -q ping", { start: "30s" }),
      }),
      ["rabbitmq-data"],
    );
  },
  elasticsearch: (c) => {
    c.add(
      "elasticsearch",
      clean({
        image: "docker.elastic.co/elasticsearch/elasticsearch:8.15.3",
        environment: {
          "discovery.type": "single-node",
          "xpack.security.enabled": "true",
          ELASTIC_PASSWORD: c.v("ELASTIC_PASSWORD", "change-me"),
          ES_JAVA_OPTS: "-Xms512m -Xmx512m",
        },
        ports: c.port(9200, 9200),
        volumes: ["elasticsearch-data:/usr/share/elasticsearch/data"],
        ulimits: { memlock: { soft: -1, hard: -1 } },
        healthcheck: c.hc(
          'curl -s -u elastic:$$ELASTIC_PASSWORD http://localhost:9200/_cluster/health | grep -qE \'"status":"(green|yellow)"\'',
          { start: "60s", retries: 10 },
        ),
      }),
      ["elasticsearch-data"],
    );
    c.notes.push(
      pick([
        "Elasticsearch needs vm.max_map_count=262144 on the Docker host (sysctl -w vm.max_map_count=262144; on Docker Desktop set it in the WSL or VM)",
        "Elasticsearch ត្រូវការ vm.max_map_count=262144 នៅលើម៉ាស៊ីនដែលដំណើរការ Docker (sysctl -w vm.max_map_count=262144; លើ Docker Desktop សូមកំណត់វាក្នុង WSL ឬ VM)",
      ]),
    );
  },
  kibana: (c) => {
    c.add(
      "kibana",
      clean({
        image: "docker.elastic.co/kibana/kibana:8.15.3",
        environment: {
          ELASTICSEARCH_HOSTS: "http://elasticsearch:9200",
          ELASTICSEARCH_USERNAME: "kibana_system",
          ELASTICSEARCH_PASSWORD: c.v("KIBANA_PASSWORD", "change-me"),
        },
        ports: c.port(5601, 5601),
        depends_on: { elasticsearch: { condition: c.o.healthchecks ? "service_healthy" : "service_started" } },
      }),
    );
    c.notes.push(
      pick([
        "set the kibana_system password once: docker compose exec elasticsearch bin/elasticsearch-reset-password -u kibana_system -i",
        "កំណត់ពាក្យសម្ងាត់ kibana_system ម្តង៖ docker compose exec elasticsearch bin/elasticsearch-reset-password -u kibana_system -i",
      ]),
    );
  },
  opensearch: (c) => {
    c.add(
      "opensearch",
      clean({
        image: "opensearchproject/opensearch:2.17.1",
        environment: {
          "discovery.type": "single-node",
          OPENSEARCH_INITIAL_ADMIN_PASSWORD: c.v("OPENSEARCH_INITIAL_ADMIN_PASSWORD", "ChangeMe-1aA!"),
          OPENSEARCH_JAVA_OPTS: "-Xms512m -Xmx512m",
        },
        ports: [...c.port(9200, 9200)],
        volumes: ["opensearch-data:/usr/share/opensearch/data"],
        ulimits: { memlock: { soft: -1, hard: -1 } },
        healthcheck: c.hc("curl -sk -u admin:$$OPENSEARCH_INITIAL_ADMIN_PASSWORD https://localhost:9200 > /dev/null", {
          start: "60s",
          retries: 10,
        }),
      }),
      ["opensearch-data"],
    );
    c.add(
      "opensearch-dashboards",
      clean({
        image: "opensearchproject/opensearch-dashboards:2.17.1",
        environment: { OPENSEARCH_HOSTS: '["https://opensearch:9200"]' },
        ports: c.port(5601, 5601),
        depends_on: { opensearch: { condition: c.o.healthchecks ? "service_healthy" : "service_started" } },
      }),
    );
  },
  prometheus: (c) => {
    c.add(
      "prometheus",
      clean({
        image: "prom/prometheus:v2.55.0",
        command: ["--config.file=/etc/prometheus/prometheus.yml", "--storage.tsdb.path=/prometheus", "--storage.tsdb.retention.time=15d"],
        ports: c.port(9090, 9090),
        volumes: ["./prometheus/prometheus.yml:/etc/prometheus/prometheus.yml:ro", "prometheus-data:/prometheus"],
        healthcheck: c.hc("wget -q --spider http://localhost:9090/-/healthy"),
      }),
      ["prometheus-data"],
    );
    c.notes.push(
      pick([
        "create ./prometheus/prometheus.yml with at least: scrape_configs: [{job_name: prometheus, static_configs: [{targets: ['localhost:9090']}]}]",
        "បង្កើត ./prometheus/prometheus.yml យ៉ាងហោចណាស់ដូចនេះ៖ scrape_configs: [{job_name: prometheus, static_configs: [{targets: ['localhost:9090']}]}]",
      ]),
    );
  },
  grafana: (c) => {
    const [pk, pv] = c.pw("grafana", "GF_SECURITY_ADMIN_PASSWORD", "GF_SECURITY_ADMIN_PASSWORD__FILE");
    c.add(
      "grafana",
      clean({
        image: "grafana/grafana:11.3.0",
        environment: { [pk]: pv, GF_USERS_ALLOW_SIGN_UP: "false" },
        ports: c.port(3000, 3000),
        volumes: ["grafana-data:/var/lib/grafana"],
        healthcheck: c.hc("wget -q --spider http://localhost:3000/api/health"),
        depends_on: c.has("prometheus")
          ? { prometheus: { condition: "service_started" } }
          : c.has("loki")
            ? { loki: { condition: "service_started" } }
            : undefined,
      }),
      ["grafana-data"],
    );
  },
  loki: (c) => {
    c.add(
      "loki",
      clean({
        image: "grafana/loki:3.2.0",
        command: ["-config.file=/etc/loki/local-config.yaml"],
        ports: c.port(3100, 3100),
        volumes: ["loki-data:/loki"],
        healthcheck: c.hc("wget -q --spider http://localhost:3100/ready", { start: "30s" }),
      }),
      ["loki-data"],
    );
  },
  otel: (c) => {
    c.add(
      "otel-collector",
      clean({
        image: "otel/opentelemetry-collector-contrib:0.111.0",
        command: ["--config=/etc/otelcol/config.yaml"],
        ports: [...c.port(4317, 4317), ...c.port(4318, 4318)],
        volumes: ["./otel/config.yaml:/etc/otelcol/config.yaml:ro"],
      }),
    );
    c.notes.push(
      pick([
        "create ./otel/config.yaml (receivers: otlp, exporters of your choice)",
        "បង្កើត ./otel/config.yaml (receivers: otlp, exporters តាមការជ្រើសរើសរបស់អ្នក)",
      ]),
    );
  },
  jenkins: (c) => {
    c.add(
      "jenkins",
      clean({
        image: "jenkins/jenkins:lts-jdk17",
        ports: [...c.port(8080, 8080), ...c.port(50000, 50000)],
        volumes: ["jenkins-home:/var/jenkins_home"],
        healthcheck: c.hc("curl -fsS http://localhost:8080/login > /dev/null", { start: "90s", retries: 10 }),
      }),
      ["jenkins-home"],
    );
    c.notes.push(
      pick([
        "Jenkins runs builds on agents: this stack does not mount the Docker socket; add a Docker agent or a socket proxy deliberately if builds need Docker",
        "Jenkins ដំណើរការការបង្កើតលើ agent៖ stack នេះមិនភ្ជាប់ Docker socket ទេ។ ប្រសិនបើការបង្កើតត្រូវការ Docker សូមបន្ថែម Docker agent ឬ socket proxy ដោយចេតនា",
      ]),
    );
  },
  gitlab: (c) => {
    c.add(
      "gitlab",
      clean({
        image: "gitlab/gitlab-ce:17.5.1-ce.0",
        hostname: c.v("GITLAB_HOST", "gitlab.example.test"),
        environment: { GITLAB_OMNIBUS_CONFIG: `external_url 'http://\${GITLAB_HOST}'\n` },
        ports: [...c.port(8929, 80), ...c.port(2224, 22)],
        volumes: ["gitlab-config:/etc/gitlab", "gitlab-logs:/var/log/gitlab", "gitlab-data:/var/opt/gitlab"],
        shm_size: "256m",
        healthcheck: c.hc("/opt/gitlab/bin/gitlab-healthcheck --fail --max-time 10", { interval: "60s", start: "300s", retries: 5 }),
      }),
      ["gitlab-config", "gitlab-logs", "gitlab-data"],
    );
    c.notes.push(
      pick([
        "GitLab needs about 4 GB of RAM; the first start takes several minutes; the initial root password is in /etc/gitlab/initial_root_password inside the container for 24 hours",
        "GitLab ត្រូវការ RAM ប្រហែល 4 GB។ ការចាប់ផ្តើមលើកដំបូងចំណាយពេលច្រើននាទី។ ពាក្យសម្ងាត់ root ដំបូងស្ថិតនៅ /etc/gitlab/initial_root_password ក្នុង container រយៈពេល 24 ម៉ោង",
      ]),
    );
  },
  sonarqube: (c) => {
    c.add(
      "sonarqube",
      clean({
        image: "sonarqube:10.7-community",
        environment: {
          SONAR_JDBC_URL: "jdbc:postgresql://postgres:5432/sonar",
          SONAR_JDBC_USERNAME: "sonar",
          SONAR_JDBC_PASSWORD: c.v("POSTGRES_PASSWORD", "change-me"),
        },
        ports: c.port(9000, 9000),
        volumes: [
          "sonarqube-data:/opt/sonarqube/data",
          "sonarqube-logs:/opt/sonarqube/logs",
          "sonarqube-extensions:/opt/sonarqube/extensions",
        ],
        depends_on: c.dep("postgres"),
        healthcheck: c.hc("wget -q --spider http://localhost:9000/api/system/status", { start: "90s", retries: 10 }),
      }),
      ["sonarqube-data", "sonarqube-logs", "sonarqube-extensions"],
    );
    c.services.postgres = clean({
      image: "postgres:17",
      environment: { POSTGRES_DB: "sonar", POSTGRES_USER: "sonar", POSTGRES_PASSWORD: c.v("POSTGRES_PASSWORD", "change-me") },
      volumes: ["postgres-data:/var/lib/postgresql/data"],
      healthcheck: c.hc("pg_isready -U sonar -d sonar"),
    });
    if (!c.volumes.includes("postgres-data")) c.volumes.push("postgres-data");
    c.notes.push(
      pick([
        "SonarQube needs vm.max_map_count=262144 on the Docker host",
        "SonarQube ត្រូវការ vm.max_map_count=262144 នៅលើម៉ាស៊ីនដែលដំណើរការ Docker",
      ]),
    );
  },
  nexus: (c) => {
    c.add(
      "nexus",
      clean({
        image: "sonatype/nexus3:3.74.0",
        ports: [...c.port(8081, 8081), ...c.port(5000, 5000)],
        volumes: ["nexus-data:/nexus-data"],
        healthcheck: c.hc("curl -fsS http://localhost:8081/service/rest/v1/status > /dev/null", { start: "120s", retries: 10 }),
      }),
      ["nexus-data"],
    );
    c.notes.push(
      pick([
        "the admin password is in /nexus-data/admin.password after the first start; port 5000 is for a Docker repository you create in the UI",
        "ពាក្យសម្ងាត់ admin ស្ថិតនៅ /nexus-data/admin.password បន្ទាប់ពីចាប់ផ្តើមលើកដំបូង។ ច្រក 5000 សម្រាប់ Docker repository ដែលអ្នកបង្កើតក្នុង UI",
      ]),
    );
  },
  minio: (c) => {
    const [uk, uv] = ["MINIO_ROOT_USER", c.v("MINIO_ROOT_USER", "minioadmin-change")];
    const [pk, pv] = c.pw("minio", "MINIO_ROOT_PASSWORD", "MINIO_ROOT_PASSWORD_FILE");
    c.add(
      "minio",
      clean({
        image: "minio/minio:RELEASE.2024-10-13T13-34-11Z",
        command: ["server", "/data", "--console-address", ":9001"],
        environment: { [uk]: uv, [pk]: pv },
        ports: [...c.port(9000, 9000), ...c.port(9001, 9001)],
        volumes: ["minio-data:/data"],
        healthcheck: c.hc("mc ready local || curl -fsS http://localhost:9000/minio/health/live"),
      }),
      ["minio-data"],
    );
  },
  keycloak: (c) => {
    c.add(
      "keycloak",
      clean({
        image: "quay.io/keycloak/keycloak:26.0",
        command: ["start-dev"],
        environment: {
          KC_BOOTSTRAP_ADMIN_USERNAME: c.v("KEYCLOAK_ADMIN", "admin"),
          KC_BOOTSTRAP_ADMIN_PASSWORD: c.v("KEYCLOAK_ADMIN_PASSWORD", "change-me"),
          KC_DB: "postgres",
          KC_DB_URL: "jdbc:postgresql://postgres:5432/keycloak",
          KC_DB_USERNAME: "keycloak",
          KC_DB_PASSWORD: c.v("POSTGRES_PASSWORD", "change-me"),
        },
        ports: c.port(8180, 8080),
        depends_on: c.dep("postgres"),
      }),
    );
    c.services.postgres = clean({
      image: "postgres:17",
      environment: { POSTGRES_DB: "keycloak", POSTGRES_USER: "keycloak", POSTGRES_PASSWORD: c.v("POSTGRES_PASSWORD", "change-me") },
      volumes: ["postgres-data:/var/lib/postgresql/data"],
      healthcheck: c.hc("pg_isready -U keycloak -d keycloak"),
    });
    if (!c.volumes.includes("postgres-data")) c.volumes.push("postgres-data");
    c.notes.push(
      pick([
        "start-dev is for development; production needs start with a hostname, TLS and an optimised build (see the Keycloak guide)",
        "start-dev សម្រាប់ការអភិវឌ្ឍន៍។ ផលិតកម្មត្រូវប្រើ start ជាមួយ hostname, TLS និងការបង្កើតដែលបានបង្កើនប្រសិទ្ធភាព (មើលមគ្គុទ្ទេសក៍ Keycloak)",
      ]),
    );
  },
  vault: (c) => {
    c.add(
      "vault",
      clean({
        image: "hashicorp/vault:1.18",
        command: ["server"],
        environment: {
          VAULT_LOCAL_CONFIG:
            '{"storage":{"file":{"path":"/vault/file"}},"listener":[{"tcp":{"address":"0.0.0.0:8200","tls_disable":true}}],"ui":true,"disable_mlock":true}',
        },
        cap_add: ["IPC_LOCK"],
        ports: c.port(8200, 8200),
        volumes: ["vault-data:/vault/file"],
      }),
      ["vault-data"],
    );
    c.notes.push(
      pick([
        "file storage with TLS disabled is for development; initialise and unseal Vault yourself (vault operator init) and enable TLS for anything real",
        "ការផ្ទុកជាឯកសារដោយបិទ TLS គឺសម្រាប់ការអភិវឌ្ឍ។ សូមចាប់ផ្តើម Vault ដោយប្រើ vault operator init រួចដោះសោ Vault ហើយបើក TLS សម្រាប់ការប្រើប្រាស់ជាក់ស្តែង",
      ]),
    );
  },
  portainer: (c) => {
    c.add(
      "portainer",
      clean({
        image: "portainer/portainer-ce:2.21.4",
        ports: c.port(9443, 9443),
        volumes: ["portainer-data:/data", "/var/run/docker.sock:/var/run/docker.sock"],
      }),
      ["portainer-data"],
    );
    c.notes.push(
      "WARNING: Portainer mounts /var/run/docker.sock, which gives it full control of the host Docker daemon (root equivalent). Do not expose it to the internet; protect it with a strong admin password",
    );
  },
};
