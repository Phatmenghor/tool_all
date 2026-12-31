/* Service catalog and stack builder for the Compose stack generators and the environment configuration generators. Images are pinned to specific tags known at the time of writing: newer tags may exist. Secrets are never written: passwords are ${VAR:?} references (or Docker secrets files) and .env.example gets placeholders. */
import { PARTSPart1 } from "./stacks-p2";
import { appDeps } from "./stacks-p1";
import { pick } from "./c-kit";
import type { Json } from "./docker-common";
import { stringifyCompose } from "./compose";
import { StackOpts, Built, Ctx, clean, Part, appBase } from "./stacks-p1";
export * from "./stacks-p1";
export * from "./stacks-p2";

export const PARTS: Record<string, Part> = {
  ...PARTSPart1,
  traefik: (c) => {
    c.add(
      "traefik",
      clean({
        image: "traefik:v3.2",
        command: [
          "--providers.docker=true",
          "--providers.docker.exposedbydefault=false",
          "--entrypoints.web.address=:80",
          "--api.dashboard=true",
          "--api.insecure=false",
        ],
        ports: c.port(80, 80),
        volumes: ["/var/run/docker.sock:/var/run/docker.sock:ro"],
        security_opt: ["no-new-privileges:true"],
      }),
    );
    c.notes.push(
      pick([
        "WARNING: Traefik reads /var/run/docker.sock (read-only) to discover containers; a read-only mount still exposes container metadata. Put a docker-socket-proxy in front for production. Label services with traefik.enable=true to route them",
        "ការព្រមាន៖ Traefik អាន /var/run/docker.sock ដើម្បីរក container។ ទោះបីភ្ជាប់សម្រាប់តែអានក៏ដោយ វានៅតែបង្ហាញទិន្នន័យមេតារបស់ container។ សម្រាប់បរិស្ថានផលិតកម្ម សូមប្រើ docker-socket-proxy នៅពីមុខវា។ ដាក់ស្លាក traefik.enable=true លើសេវាដើម្បីបញ្ជូនចរាចរណ៍ទៅសេវាទាំងនោះ",
      ]),
    );
  },
  haproxy: (c) => {
    c.add(
      "haproxy",
      clean({
        image: "haproxy:3.0-alpine",
        ports: [...c.port(80, 80), ...c.port(8404, 8404)],
        volumes: ["./haproxy/haproxy.cfg:/usr/local/etc/haproxy/haproxy.cfg:ro"],
        depends_on: c.has("app") ? { app: { condition: "service_started" } } : undefined,
      }),
    );
    c.notes.push(
      pick([
        "create ./haproxy/haproxy.cfg (frontend, backend and a stats listener on 8404)",
        "បង្កើត ./haproxy/haproxy.cfg (frontend, backend និង stats listener នៅច្រក 8404)",
      ]),
    );
  },
  kong: (c) => {
    c.add(
      "kong",
      clean({
        image: "kong:3.8",
        environment: {
          KONG_DATABASE: "postgres",
          KONG_PG_HOST: "postgres",
          KONG_PG_USER: "kong",
          KONG_PG_PASSWORD: c.v("POSTGRES_PASSWORD", "change-me"),
          KONG_PROXY_LISTEN: "0.0.0.0:8000",
          KONG_ADMIN_LISTEN: "0.0.0.0:8001",
        },
        ports: [...c.port(8000, 8000), ...c.port(8001, 8001)],
        depends_on: { "kong-migrations": { condition: "service_completed_successfully" } },
        healthcheck: c.hc("kong health"),
      }),
    );
    c.add(
      "kong-migrations",
      clean({
        image: "kong:3.8",
        command: ["kong", "migrations", "bootstrap"],
        environment: {
          KONG_DATABASE: "postgres",
          KONG_PG_HOST: "postgres",
          KONG_PG_USER: "kong",
          KONG_PG_PASSWORD: c.v("POSTGRES_PASSWORD", "change-me"),
        },
        depends_on: c.dep("postgres"),
        restart: "no",
      }),
    );
    c.services.postgres = clean({
      image: "postgres:17",
      environment: { POSTGRES_DB: "kong", POSTGRES_USER: "kong", POSTGRES_PASSWORD: c.v("POSTGRES_PASSWORD", "change-me") },
      volumes: ["postgres-data:/var/lib/postgresql/data"],
      healthcheck: c.hc("pg_isready -U kong -d kong"),
    });
    if (!c.volumes.includes("postgres-data")) c.volumes.push("postgres-data");
    c.notes.push(
      pick([
        "the Kong admin API on 8001 has no authentication: keep it on loopback or a private network",
        "Kong admin API នៅច្រក 8001 មិនមានការផ្ទៀងផ្ទាត់ទេ៖ សូមទុកវានៅលើ loopback ឬបណ្តាញឯកជន",
      ]),
    );
  },
  wordpress: (c) => {
    c.add(
      "wordpress",
      clean({
        image: "wordpress:6.7-apache",
        environment: {
          WORDPRESS_DB_HOST: "mysql",
          WORDPRESS_DB_NAME: c.o.dbName,
          WORDPRESS_DB_USER: c.o.dbUser,
          WORDPRESS_DB_PASSWORD: c.v("MYSQL_PASSWORD", "change-me"),
        },
        ports: c.port(8080, 80),
        volumes: ["wordpress-data:/var/www/html"],
        depends_on: c.dep("mysql"),
      }),
      ["wordpress-data"],
    );
  },
  ollama: (c) => {
    c.add(
      "ollama",
      clean({
        image: "ollama/ollama:0.4.0",
        ports: c.port(11434, 11434),
        volumes: ["ollama-models:/root/.ollama"],
        healthcheck: c.hc("ollama list > /dev/null 2>&1", { start: "30s" }),
      }),
      ["ollama-models"],
    );
    c.notes.push(
      pick([
        "CPU only by default. For NVIDIA GPUs add deploy.resources.reservations.devices (driver: nvidia, count: all) and install the NVIDIA Container Toolkit on the host; GPU passthrough does not work on Docker Desktop for Mac",
        "លំនាំដើមប្រើតែ CPU។ សម្រាប់ NVIDIA GPU សូមបន្ថែម deploy.resources.reservations.devices (driver: nvidia, count: all) ហើយតំឡើង NVIDIA Container Toolkit លើម៉ាស៊ីន។ GPU passthrough មិនដំណើរការលើ Docker Desktop សម្រាប់ Mac ទេ",
      ]),
    );
  },
  "open-webui": (c) => {
    c.add(
      "open-webui",
      clean({
        image: "ghcr.io/open-webui/open-webui:0.4.8",
        environment: { OLLAMA_BASE_URL: "http://ollama:11434" },
        ports: c.port(3000, 8080),
        volumes: ["open-webui-data:/app/backend/data"],
        depends_on: { ollama: { condition: c.o.healthchecks ? "service_healthy" : "service_started" } },
      }),
      ["open-webui-data"],
    );
  },
  pgbouncer: (c) => {
    c.add(
      "pgbouncer",
      clean({
        image: "edoburu/pgbouncer:v1.23.1-p2",
        environment: {
          DB_HOST: "postgres",
          DB_USER: c.o.dbUser,
          DB_PASSWORD: c.v("POSTGRES_PASSWORD", "change-me"),
          DB_NAME: c.o.dbName,
          POOL_MODE: "transaction",
          AUTH_TYPE: "scram-sha-256",
          MAX_CLIENT_CONN: "200",
          DEFAULT_POOL_SIZE: "20",
        },
        ports: c.port(6432, 5432),
        depends_on: c.dep("postgres"),
      }),
    );
  },
  pgadmin: (c) => {
    c.add(
      "pgadmin",
      clean({
        image: "dpage/pgadmin4:8.13",
        environment: {
          PGADMIN_DEFAULT_EMAIL: c.v("PGADMIN_EMAIL", "admin@example.test"),
          PGADMIN_DEFAULT_PASSWORD: c.v("PGADMIN_PASSWORD", "change-me"),
        },
        ports: c.port(5050, 80),
        volumes: ["pgadmin-data:/var/lib/pgadmin"],
        depends_on: c.dep("postgres"),
      }),
      ["pgadmin-data"],
    );
  },
  phpmyadmin: (c) => {
    c.add(
      "phpmyadmin",
      clean({ image: "phpmyadmin:5.2", environment: { PMA_HOST: "mysql" }, ports: c.port(8081, 80), depends_on: c.dep("mysql") }),
    );
  },
  redisinsight: (c) => {
    c.add(
      "redisinsight",
      clean({
        image: "redis/redisinsight:2.60",
        ports: c.port(5540, 5540),
        volumes: ["redisinsight-data:/data"],
        depends_on: c.dep("redis"),
      }),
      ["redisinsight-data"],
    );
  },
  mongoexpress: (c) => {
    c.add(
      "mongo-express",
      clean({
        image: "mongo-express:1.0.2-20",
        environment: {
          ME_CONFIG_MONGODB_URL: `mongodb://root:\${MONGO_ROOT_PASSWORD:?set MONGO_ROOT_PASSWORD in .env}@mongodb:27017/`,
          ME_CONFIG_BASICAUTH_USERNAME: c.v("ME_USER", "admin"),
          ME_CONFIG_BASICAUTH_PASSWORD: c.v("ME_PASSWORD", "change-me"),
        },
        ports: c.port(8081, 8081),
        depends_on: c.dep("mongodb"),
      }),
    );
  },
  nginx: (c) => {
    c.add(
      "nginx",
      clean({
        image: "nginx:1.27-alpine",
        ports: c.port(80, 80),
        volumes: ["./nginx/default.conf:/etc/nginx/conf.d/default.conf:ro"],
        depends_on: c.has("app") ? { app: { condition: "service_started" } } : undefined,
        healthcheck: c.hc("wget -q --spider http://127.0.0.1/ || exit 1"),
      }),
    );
    c.notes.push(
      pick([
        "create ./nginx/default.conf with a server block that proxies to http://app:" + c.o.appPort,
        "បង្កើត ./nginx/default.conf ដែលមាន server block បញ្ជូនបន្តទៅ http://app:" + c.o.appPort,
      ]),
    );
  },
  spring: (c) =>
    c.add(
      "app",
      appBase(c, "backend", {
        SPRING_PROFILES_ACTIVE: c.o.mode === "prod" ? "prod" : "default",
        ...(c.has("postgres")
          ? {
              SPRING_DATASOURCE_URL: `jdbc:postgresql://postgres:5432/${c.o.dbName}`,
              SPRING_DATASOURCE_USERNAME: c.o.dbUser,
              SPRING_DATASOURCE_PASSWORD: c.v("POSTGRES_PASSWORD", "change-me"),
            }
          : {}),
        ...(c.has("mysql")
          ? {
              SPRING_DATASOURCE_URL: `jdbc:mysql://mysql:3306/${c.o.dbName}`,
              SPRING_DATASOURCE_USERNAME: c.o.dbUser,
              SPRING_DATASOURCE_PASSWORD: c.v("MYSQL_PASSWORD", "change-me"),
            }
          : {}),
        ...(c.has("redis") ? { SPRING_DATA_REDIS_HOST: "redis" } : {}),
        ...(c.has("kafka") || c.has("kafka-kraft") ? { SPRING_KAFKA_BOOTSTRAP_SERVERS: "kafka:9092" } : {}),
      }),
    ),
  next: (c) =>
    c.add(
      "frontend",
      clean({
        build: { context: "./frontend" },
        ports: c.port(3000, 3000),
        environment: {
          NODE_ENV: c.o.mode === "dev" ? "development" : "production",
          ...(c.has("app") ? { API_URL: `http://app:${c.o.appPort}` } : {}),
          ...(c.has("redis") ? { REDIS_URL: "redis://redis:6379" } : {}),
          ...(c.has("postgres") ? { DATABASE_URL: `postgresql://${c.o.dbUser}:\${POSTGRES_PASSWORD}@postgres:5432/${c.o.dbName}` } : {}),
        },
        depends_on: { ...(c.has("app") ? { app: { condition: "service_started" } } : {}), ...appDeps(c) },
      }),
    ),
  react: (c) =>
    c.add(
      "frontend",
      clean({
        build: { context: "./frontend" },
        ports: c.o.publish === "none" ? [] : [c.o.publish === "loopback" ? "127.0.0.1:3000:80" : "3000:80"],
        depends_on: c.has("app") ? { app: { condition: "service_started" } } : undefined,
      }),
    ),
  node: (c) =>
    c.add("app", appBase(c, "backend", { NODE_ENV: c.o.mode === "dev" ? "development" : "production", PORT: String(c.o.appPort) })),
  python: (c) => c.add("app", appBase(c, "app", { PYTHONUNBUFFERED: "1" })),
  fastapi: (c) => c.add("app", appBase(c, "app", { PYTHONUNBUFFERED: "1", WORKERS: "2" })),
  django: (c) =>
    c.add(
      "app",
      appBase(c, "app", {
        DJANGO_SETTINGS_MODULE: "config.settings",
        DJANGO_SECRET_KEY: c.v("DJANGO_SECRET_KEY", "change-me"),
        DJANGO_ALLOWED_HOSTS: "localhost,127.0.0.1",
      }),
    ),
  laravel: (c) =>
    c.add(
      "app",
      appBase(c, "app", {
        APP_ENV: c.o.mode === "prod" ? "production" : "local",
        APP_KEY: c.v("APP_KEY", "base64:generate-with-php-artisan-key:generate"),
        DB_CONNECTION: "mysql",
      }),
    ),
  generic: (c) => c.add("app", appBase(c, "app")),
};

/** Builds services, volumes, variables and notes for the given parts (dependencies are not added automatically). */
export function buildStack(parts: readonly string[], o: StackOpts): Built {
  const c = new Ctx(o, parts);
  for (const p of parts) {
    const fn = PARTS[p];
    if (fn) fn(c);
  }
  if (
    o.secrets === "file" &&
    c.secretNames.length > 0 &&
    parts.some((p) =>
      [
        "spring",
        "next",
        "node",
        "python",
        "fastapi",
        "django",
        "laravel",
        "generic",
        "wordpress",
        "keycloak",
        "sonarqube",
        "kong",
        "pgadmin",
        "pgbouncer",
        "mongoexpress",
      ].includes(p),
    )
  )
    c.notes.push(
      pick([
        "applications and tools that connect to the database still read its password from .env (their images do not support *_FILE variables)",
        "កម្មវិធី និងឧបករណ៍ដែលភ្ជាប់ទៅមូលដ្ឋានទិន្នន័យនៅតែអានពាក្យសម្ងាត់ពី .env ព្រោះ image របស់វាមិនគាំទ្រអថេរ *_FILE",
      ]),
    );
  for (const [n, s] of Object.entries(c.services)) {
    if (o.restart && o.restart !== "no" && s.restart === undefined && n !== "kong-migrations") s.restart = o.restart;
    if (o.mode === "prod" || o.mode === "default") s.logging ??= { driver: "json-file", options: { "max-size": "10m", "max-file": "3" } };
    if (o.limits && n !== "kong-migrations") s.deploy = { resources: { limits: { cpus: "1.0", memory: "1g" } } };
    if (c.svcSecrets[n]) s.secrets = [...new Set(c.svcSecrets[n])];
    if (o.mode === "test" && s.restart !== undefined) delete s.restart;
  }
  return { services: c.services, volumes: c.volumes, vars: c.vars, secrets: c.secretNames, notes: c.notes };
}

/** The full compose text with a header and the .env.example as trailing comments. */
export function stackCompose(title: string, b: Built, o: StackOpts): string {
  const compose: Json = { name: o.project, services: b.services };
  if (b.volumes.length > 0) compose.volumes = Object.fromEntries(b.volumes.map((v) => [v, {}]));
  if (b.secrets.length > 0) compose.secrets = Object.fromEntries(b.secrets.map((s) => [s, { file: `./secrets/${s}.txt` }]));
  const head = [
    `# ${title}`,
    `# ${pick(["generated by Docker Tools: review before use; the file is never run by this page", "បង្កើតដោយ Docker Tools។ សូមពិនិត្យមុនប្រើ។ ទំព័រនេះមិនដំណើរការឯកសារនេះទេ"])}`,
    ...b.notes.map((n) => `# ${pick(["note", "ចំណាំ"])}: ${n}`),
    "",
  ].join("\n");
  const env =
    Object.keys(b.vars).length > 0
      ? [
          "",
          pick([
            "# ---- .env.example (copy to .env and set real values; never commit .env) ----",
            "# ---- .env.example (ចម្លងទៅ .env ហើយកំណត់តម្លៃពិត។ កុំ commit ឯកសារ .env) ----",
          ]),
          ...Object.entries(b.vars).map(([k, v]) => `# ${k}=${v}`),
        ]
      : [];
  const sec =
    b.secrets.length > 0
      ? [
          "",
          pick([
            "# ---- secrets: create each file with a random value, readable only by you ----",
            "# ---- secrets៖ បង្កើតឯកសារនីមួយៗដោយប្រើតម្លៃចៃដន្យ ហើយកំណត់ឱ្យមានតែអ្នកដែលអាចអានបាន ----",
          ]),
          ...b.secrets.map((s) => `# ./secrets/${s}.txt`),
        ]
      : [];
  return `${head}${stringifyCompose(compose)}${[...env, ...sec].join("\n")}${env.length + sec.length > 0 ? "\n" : ""}`;
}
