import { parse } from "yaml";
import { expect, it } from "vitest";
import { DOCKER_ENGINES } from "..";
import { TextOut } from "../../shared/report";

async function generate(slug: string, options: Record<string, unknown>) {
  const output = await DOCKER_ENGINES[slug]({ text: "", options });
  if (!(output instanceof TextOut)) throw new Error("Expected YAML output");
  return parse(output.text);
}

// Required services are specified by each stack's advertised technologies.
const stacks = {
  "spring-boot-postgresql": "app postgres",
  "spring-boot-mysql": "app mysql",
  "spring-boot-redis": "app redis",
  "spring-boot-kafka": "app kafka",
  "nextjs-spring-boot": "app frontend",
  "nextjs-spring-boot-postgresql-redis": "app frontend postgres redis",
  "nextjs-nodejs": "app frontend",
  "nextjs-postgresql": "frontend postgres",
  "nextjs-redis": "frontend redis",
  "react-spring-boot": "app frontend",
  "python-postgresql": "app postgres",
  "fastapi-redis": "app redis",
  "django-postgresql": "app postgres",
  "laravel-mysql": "app mysql",
  "nginx-backend": "app nginx",
  "nginx-reverse-proxy": "app nginx",
  postgresql: "postgres",
  "postgresql-pgbouncer": "postgres pgbouncer",
  "postgresql-pgadmin": "postgres pgadmin",
  "mysql-phpmyadmin": "mysql phpmyadmin",
  mariadb: "mariadb",
  redis: "redis",
  "redis-redis-insight": "redis redisinsight",
  mongodb: "mongodb",
  "mongodb-mongo-express": "mongodb mongo-express",
  kafka: "kafka",
  "kafka-kraft": "kafka",
  "kafka-kafka-ui": "kafka kafka-ui",
  rabbitmq: "rabbitmq",
  elasticsearch: "elasticsearch",
  "elasticsearch-kibana": "elasticsearch kibana",
  opensearch: "opensearch",
  "prometheus-grafana": "prometheus grafana",
  "loki-grafana": "loki grafana",
  opentelemetry: "otel-collector",
  jenkins: "jenkins",
  gitlab: "gitlab",
  sonarqube: "sonarqube postgres",
  "nexus-repository": "nexus",
  minio: "minio",
  keycloak: "keycloak postgres",
  vault: "vault",
  portainer: "portainer",
  traefik: "traefik",
  haproxy: "haproxy",
  "kong-api-gateway": "kong kong-migrations postgres",
  wordpress: "mysql wordpress",
  ollama: "ollama",
  "local-ai-development": "ollama open-webui",
};

const cases = [
  ...Object.entries(stacks).map(([name, services]) => [`${name}-stack-generator`, services] as const),
  ["full-stack-application-generator", "app frontend nginx postgres redis"],
] as const;

it.each(cases)("%s", async (slug, required) => {
  const project = `k1-${slug.replace(/-generator$/, "")}`;
  const config = await generate(slug, { project, publish: "loopback" });
  expect(config.name).toBe(project);
  expect(Object.keys(config.services)).toEqual(expect.arrayContaining(required.split(" ")));
  for (const service of Object.values<{ ports?: string[]; depends_on?: Record<string, unknown> }>(config.services)) {
    for (const port of service.ports ?? []) expect(port).toMatch(/^127\.0\.0\.1:\d+:\d+(?:\/\w+)?$/);
    for (const dependency of Object.keys(service.depends_on ?? {})) expect(config.services).toHaveProperty(dependency);
  }

  const privateConfig = await generate(slug, { project, publish: "none" });
  for (const service of Object.values(privateConfig.services)) expect(service).not.toHaveProperty("ports");
  await expect(generate(slug, { project: "K1 Invalid!" })).rejects.toMatchObject({ code: "BAD_INPUT" });
});

it("ollama-qwen-stack-generator", async () => {
  const config = await generate("ollama-qwen-stack-generator", { project: "k1-qwen", model: "qwen2.5:3b", webui: false });
  expect(Object.keys(config.services).sort()).toEqual(["ollama", "ollama-pull"]);
  expect(config.services["ollama-pull"]).toMatchObject({
    entrypoint: ["ollama", "pull", "qwen2.5:3b"],
    environment: { OLLAMA_HOST: "http://ollama:11434" },
    restart: "no",
  });
});

it("harbor-stack-generator", async () => {
  const config = await generate("harbor-stack-generator", {
    hostname: "registry.k1.test",
    https: false,
    httpPort: 5080,
    dataVolume: "/srv/registry",
  });
  expect(config).toMatchObject({ hostname: "registry.k1.test", http: { port: 5080 }, data_volume: "/srv/registry" });
  expect(config).not.toHaveProperty("https");
});

it("microservices-stack-generator", async () => {
  const config = await generate("microservices-stack-generator", {
    project: "k1-commerce",
    services: "catalog:9010\nbilling:9020",
    postgres: true,
    redis: true,
  });
  expect(config.services.catalog).toMatchObject({
    build: { context: "./services/catalog" },
    environment: { PORT: "9010", DB_HOST: "postgres" },
  });
  expect(config.services.billing).toMatchObject({ build: { context: "./services/billing" }, environment: { PORT: "9020" } });
  expect(config.services.gateway.ports).toEqual(["127.0.0.1:8080:80"]);
  for (const dependency of ["postgres", "redis", "catalog", "billing"]) {
    expect(config.services[dependency]).not.toHaveProperty("ports");
  }
});

it("custom-multi-service-stack-generator", async () => {
  const slug = "custom-multi-service-stack-generator";
  const config = await generate(slug, { project: "k1-mixed", blocks: "redis\npython", publish: "none" });
  expect(config.services.app.depends_on).toEqual({ redis: { condition: "service_healthy" } });
  expect(Object.keys(config.services).sort()).toEqual(["app", "redis"]);
  await expect(generate(slug, { blocks: "constructor" })).rejects.toMatchObject({ code: "BAD_INPUT" });
  await expect(generate(slug, { blocks: "" })).rejects.toMatchObject({ code: "EMPTY_INPUT" });
});
