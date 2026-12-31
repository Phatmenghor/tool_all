import { parse } from "yaml";
import { expect, it } from "vitest";
import { DOCKER_ENGINES } from "..";
import { TextOut } from "../../shared/report";

async function textResult(slug: string, text: string, options: Record<string, unknown>) {
  const output = await DOCKER_ENGINES[slug]({ text, options });
  if (!(output instanceof TextOut)) throw new Error("Expected text output");
  return output.text;
}

const compose: [string, string, Record<string, unknown>, Record<string, unknown>][] = [
  [
    "service-generator",
    "",
    { service: "api-k1", image: "acme/api:4", ports: "127.0.0.1:9120:8080", environment: "REGION=local" },
    { services: { "api-k1": { image: "acme/api:4", ports: ["127.0.0.1:9120:8080"], environment: { REGION: "local" } } } },
  ],
  [
    "network-generator",
    "testnet internal subnet=192.0.2.0/24 gateway=192.0.2.1",
    { service: "edge" },
    {
      services: { edge: { networks: ["testnet"] } },
      networks: { testnet: { internal: true, ipam: { config: [{ subnet: "192.0.2.0/24", gateway: "192.0.2.1" }] } } },
    },
  ],
  [
    "volume-generator",
    "scratch tmpfs size=32m",
    { service: "cache" },
    { services: { cache: { volumes: [{ type: "tmpfs", tmpfs: { size: 33_554_432 } }] } } },
  ],
  [
    "environment-generator",
    "REGION=local\nDB_PASSWORD=example-value",
    { service: "worker", style: "inline" },
    { services: { worker: { environment: { REGION: "local", DB_PASSWORD: "${DB_PASSWORD:?set DB_PASSWORD in .env}" } } } },
  ],
  [
    "secrets-generator",
    "api_key",
    { service: "server", fileVariable: "API_KEY_FILE" },
    {
      services: { server: { secrets: ["api_key"], environment: { API_KEY_FILE: "/run/secrets/api_key" } } },
      secrets: { api_key: { file: "./secrets/api_key.txt" } },
    },
  ],
  [
    "config-generator",
    "",
    { service: "cache", configName: "custom_conf", file: "./local.conf", target: "/etc/cache/local.conf" },
    {
      services: { cache: { configs: [{ source: "custom_conf", target: "/etc/cache/local.conf", mode: 292 }] } },
      configs: { custom_conf: { file: "./local.conf" } },
    },
  ],
  [
    "health-check-generator",
    "",
    { service: "search", type: "http-wget", port: 9342, path: "/ready", interval: "17s", retries: 6 },
    {
      services: {
        search: {
          healthcheck: { interval: "17s", retries: 6, test: ["CMD-SHELL", expect.stringContaining("http://127.0.0.1:9342/ready")] },
        },
        "search-client": { depends_on: { search: { condition: "service_healthy" } } },
      },
    },
  ],
  [
    "restart-policy-generator",
    "",
    { service: "queue", policy: "on-failure", maxRetries: 5, swarm: false },
    { services: { queue: { restart: "on-failure:5" } } },
  ],
  [
    "resource-limit-generator",
    "",
    { service: "db", cpus: "0.75", memory: "384m", memoryReservation: "128m" },
    { services: { db: { deploy: { resources: { limits: { cpus: "0.75", memory: "384m" }, reservations: { memory: "128m" } } } } } },
  ],
  ["port-mapping-generator", "127.0.0.1:9099:99/udp", { service: "dns" }, { services: { dns: { ports: ["127.0.0.1:9099:99/udp"] } } }],
  ["profile-generator", "debugger=debug,dev", {}, { services: { debugger: { profiles: ["debug", "dev"] } } }],
  [
    "editor",
    "services: {app: {image: alpine:3.20}}",
    { operation: "setImage", service: "app", value: "alpine:3.22" },
    { services: { app: { image: "alpine:3.22" } } },
  ],
  [
    "formatter",
    "services: {lab: {image: node:22, command: [node, server.js]}}",
    {},
    { services: { lab: { image: "node:22", command: ["node", "server.js"] } } },
  ],
  [
    "json-to-yaml",
    '{"services":{"api":{"image":"example/api:0.3","command":["serve","--debug"]}}}',
    {},
    { services: { api: { image: "example/api:0.3", command: ["serve", "--debug"] } } },
  ],
  [
    "legacy-configuration-migrator",
    "api: {image: app:5, net: host}\ncache: {image: redis:7}",
    {},
    { services: { api: { network_mode: "host", image: "app:5" }, cache: { image: "redis:7" } } },
  ],
  [
    "service-extractor",
    "services: {api: {image: app:3, depends_on: [db]}, db: {image: postgres:17}}",
    { services: "api", withDependencies: true },
    { services: { api: { depends_on: ["db"] }, db: { image: "postgres:17" } } },
  ],
  [
    "merger",
    "services: {lab: {image: alpine:3.20, environment: {X: 'old'}}}",
    { other: "services: {lab: {image: alpine:3.22, environment: {Y: 'new'}}}" },
    { services: { lab: { image: "alpine:3.22", environment: { X: "old", Y: "new" } } } },
  ],
];

it.each(compose.map(([name, text, options, expected]) => [`docker-compose-${name}`, text, options, expected] as const))(
  "%s",
  async (slug, text, options, expected) => {
    expect(parse(await textResult(slug, text, options))).toMatchObject(expected);
  },
);

it("docker-compose-yaml-to-json", async () => {
  const input = "services:\n  cache:\n    image: redis:7\n    command: [redis-server, '--appendonly', 'yes']\n";
  expect(JSON.parse(await textResult("docker-compose-yaml-to-json", input, {}))).toEqual({
    services: { cache: { image: "redis:7", command: ["redis-server", "--appendonly", "yes"] } },
  });
});

it("docker-compose-circular-dependency-detector", async () => {
  const slug = "docker-compose-circular-dependency-detector";
  const cyclic = "services: {a: {image: x, depends_on: [b]}, b: {image: x, depends_on: [c]}, c: {image: x, depends_on: [a]}}";
  expect(await DOCKER_ENGINES[slug]({ text: cyclic, options: {} })).toMatchObject({ hasCycle: true });
  expect(await DOCKER_ENGINES[slug]({ text: cyclic.replace(", depends_on: [a]", ""), options: {} })).toMatchObject({ hasCycle: false });
});

it("docker-compose-port-conflict-detector", async () => {
  const slug = "docker-compose-port-conflict-detector";
  const input = "services: {dns1: {image: service:1, ports: ['1099:53/udp']}, dns2: {image: service:2, ports: ['1099:54/udp']}}";
  expect(await DOCKER_ENGINES[slug]({ text: input, options: {} })).toMatchObject({ conflicts: 1 });
  expect(await DOCKER_ENGINES[slug]({ text: input.replace("54/udp", "54/tcp"), options: {} })).toMatchObject({ conflicts: 0 });
});
