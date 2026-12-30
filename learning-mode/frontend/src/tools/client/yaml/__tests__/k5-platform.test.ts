import { CORE_SCHEMA, load, loadAll } from "js-yaml";
import { expect, it } from "vitest";
import { YAML_ENGINES } from "..";
import { TextOut } from "../../shared/report";

const run = async (slug: string, text = "", options: Record<string, unknown> = {}) => YAML_ENGINES[slug]({ text, options });
const generated = async (slug: string, options: Record<string, unknown>, source = "") => {
  const out = await run(slug, source, options);
  expect(out).toBeInstanceOf(TextOut);
  return (out as TextOut).text;
};
const parse = (text: string) => load(text, { schema: CORE_SCHEMA });

it.each([
  [
    "deployment",
    "Deployment",
    "apps/v1",
    { name: "ledger", replicas: 0 },
    { spec: { replicas: 0, selector: { matchLabels: { app: "ledger" } } } },
  ],
  ["statefulset", "StatefulSet", "apps/v1", { name: "queue", serviceName: "queue-headless" }, { spec: { serviceName: "queue-headless" } }],
  [
    "daemonset",
    "DaemonSet",
    "apps/v1",
    { name: "agent", port: 1234 },
    { spec: { template: { spec: { containers: [expect.objectContaining({ ports: [{ name: "http", containerPort: 1234 }] })] } } } },
  ],
  [
    "service",
    "Service",
    "v1",
    { name: "billing", port: 80 },
    { spec: { selector: { app: "billing" }, ports: [{ port: 80, targetPort: "http" }] } },
  ],
  [
    "job",
    "Job",
    "batch/v1",
    { name: "cleanup", image: "busybox:1.36" },
    { spec: { template: { spec: { restartPolicy: "Never", containers: [expect.objectContaining({ image: "busybox:1.36" })] } } } },
  ],
  [
    "cronjob",
    "CronJob",
    "batch/v1",
    { name: "daily", schedule: "15 3 * * 1-5" },
    { spec: { schedule: "15 3 * * 1-5", concurrencyPolicy: "Forbid" } },
  ],
  [
    "ingress",
    "Ingress",
    "networking.k8s.io/v1",
    { name: "metrics", host: "metrics.test", port: 9090 },
    {
      spec: {
        rules: [
          expect.objectContaining({
            host: "metrics.test",
            http: { paths: [{ path: "/", pathType: "Prefix", backend: { service: { name: "metrics", port: { number: 9090 } } } }] },
          }),
        ],
      },
    },
  ],
  ["namespace", "Namespace", "v1", { name: "staging" }, {}],
  ["configmap", "ConfigMap", "v1", { name: "settings", data: 'id: "0042"' }, { data: { id: "0042" } }],
  ["secret", "Secret", "v1", { name: "sample", secretEncoding: "base64", data: 'test: "café"' }, { data: { test: "Y2Fmw6k=" } }],
  [
    "persistentvolume",
    "PersistentVolume",
    "v1",
    { name: "cache", storage: "15Gi", server: "nfs.test" },
    { spec: { capacity: { storage: "15Gi" }, nfs: { server: "nfs.test" } } },
  ],
  [
    "persistentvolumeclaim",
    "PersistentVolumeClaim",
    "v1",
    { name: "events", storage: "7Gi", storageClass: "fast" },
    { spec: { storageClassName: "fast", resources: { requests: { storage: "7Gi" } } } },
  ],
  [
    "hpa",
    "HorizontalPodAutoscaler",
    "autoscaling/v2",
    { name: "frontend", minReplicas: 2, maxReplicas: 8, cpuTarget: 65 },
    {
      spec: {
        minReplicas: 2,
        maxReplicas: 8,
        metrics: [{ type: "Resource", resource: { name: "cpu", target: { type: "Utilization", averageUtilization: 65 } } }],
      },
    },
  ],
  [
    "networkpolicy",
    "NetworkPolicy",
    "networking.k8s.io/v1",
    { name: "database", allowFromApp: "api", port: 5432 },
    { spec: { ingress: [{ from: [{ podSelector: { matchLabels: { app: "api" } } }], ports: [{ protocol: "TCP", port: 5432 }] }] } },
  ],
  [
    "rbac",
    "Role",
    "rbac.authorization.k8s.io/v1",
    { name: "observer", roleResource: "pods" },
    { rules: [{ apiGroups: [""], resources: ["pods"], verbs: ["get", "list"] }] },
  ],
] as const)("kubernetes-%s-generator emits the requested manifest fields", async (resource, kind, apiVersion, options, fields) => {
  const manifest = parse(await generated(`kubernetes-${resource}-generator`, options));
  expect(manifest).toMatchObject({ kind, apiVersion, metadata: { name: options.name }, ...fields });
  if (kind === "Namespace" || kind === "PersistentVolume") expect(manifest).not.toHaveProperty("metadata.namespace");
});

it.each([
  [
    "github-actions-workflow-generator",
    { branch: "release", job: "checks" },
    { on: { push: { branches: ["release"] } }, jobs: { checks: { "runs-on": "ubuntu-latest" } } },
  ],
  [
    "gitlab-ci-cd-generator",
    { job: "unit", image: "node:24-alpine" },
    { stages: ["test"], unit: { image: "node:24-alpine", stage: "test" } },
  ],
  [
    "azure-pipelines-generator",
    { branch: "develop", job: "build" },
    { trigger: ["develop"], jobs: [expect.objectContaining({ job: "build" })] },
  ],
  [
    "bitbucket-pipelines-generator",
    { image: "node:20-alpine" },
    {
      image: "node:20-alpine",
      pipelines: {
        default: [expect.objectContaining({ step: expect.objectContaining({ script: [expect.stringContaining("npm test")] }) })],
      },
    },
  ],
  ["circleci-config-generator", { job: "verify" }, { version: 2.1, workflows: { ci: { jobs: ["verify"] } } }],
  [
    "ansible-inventory-generator",
    { group: "edge", hosts: "a.example.test\nb.example.test", remoteUser: "ops" },
    { all: { children: { edge: { hosts: { "a.example.test": { ansible_user: "ops" }, "b.example.test": { ansible_user: "ops" } } } } } },
  ],
  [
    "argo-cd-application-generator",
    { name: "shop", revision: "v2", repositoryPath: "production" },
    { kind: "Application", metadata: { name: "shop" }, spec: { source: { targetRevision: "v2", path: "production" } } },
  ],
  [
    "tekton-pipeline-generator",
    { name: "release", taskName: "test", taskRef: "unit-suite" },
    { apiVersion: "tekton.dev/v1", spec: { tasks: [{ name: "test", taskRef: { name: "unit-suite" } }] } },
  ],
  [
    "prometheus-config-generator",
    { job: "backends", interval: "45s", targets: "api.test:9090\nmetrics.test:9091" },
    {
      global: { scrape_interval: "45s" },
      scrape_configs: [{ job_name: "backends", static_configs: [{ targets: ["api.test:9090", "metrics.test:9091"] }] }],
    },
  ],
  [
    "alertmanager-config-generator",
    { receiver: "ops", receiverUrl: "https://alert.test/notify" },
    {
      route: { receiver: "ops" },
      receivers: [expect.objectContaining({ name: "ops", webhook_configs: [{ url: "https://alert.test/notify", send_resolved: true }] })],
    },
  ],
  [
    "spring-boot-yaml-generator",
    { applicationName: "invoices", port: 9097 },
    { spring: { application: { name: "invoices" } }, server: { port: 9097 } },
  ],
  [
    "openapi-yaml-generator",
    { title: "Catalog", route: "/items", method: "post" },
    { openapi: "3.1.0", info: { title: "Catalog" }, paths: { "/items": { post: { responses: { "200": expect.any(Object) } } } } },
  ],
  [
    "asyncapi-yaml-generator",
    { title: "Orders", channel: "orders", direction: "send" },
    {
      asyncapi: "3.0.0",
      info: { title: "Orders" },
      channels: { events: { address: "orders" } },
      operations: { events: { action: "send", channel: { $ref: "#/channels/events" } } },
    },
  ],
  [
    "docker-compose-generator",
    { service: "dashboard", image: "nginx:1.28-alpine" },
    { services: { dashboard: { image: "nginx:1.28-alpine" } } },
  ],
  [
    "helm-values-generator",
    { imageRepository: "example/ui", imageTag: "2026.12" },
    { image: { repository: "example/ui", tag: "2026.12" } },
  ],
  [
    "kustomize-config-generator",
    { namespace: "qa", namePrefix: "qa-", resources: "../base\nquota.yaml" },
    { kind: "Kustomization", namespace: "qa", namePrefix: "qa-", resources: ["../base", "quota.yaml"] },
  ],
])("%s encodes functional settings in independently parsed YAML", async (slug, options, expected) => {
  expect(parse(await generated(slug as string, options as Record<string, unknown>))).toMatchObject(expected);
});

it("ansible-playbook-generator keeps host group and ordered tasks", async () => {
  const yaml = await generated("ansible-playbook-generator", { hosts: "storage", message: "Storage online", gatherFacts: true });
  expect(parse(yaml)).toMatchObject([
    {
      hosts: "storage",
      gather_facts: true,
      tasks: [
        expect.objectContaining({ "ansible.builtin.ping": {} }),
        expect.objectContaining({ "ansible.builtin.debug": { msg: "Storage online" } }),
      ],
    },
  ]);
});

it("spring-boot-profile-generator scopes the alternate port to its profile", async () => {
  const yaml = await generated("spring-boot-profile-generator", {
    applicationName: "stock",
    port: 8085,
    profile: "stage",
    profilePort: 9095,
  });
  expect(loadAll(yaml, { schema: CORE_SCHEMA })).toMatchObject([
    { spring: { application: { name: "stock" } }, server: { port: 8085 } },
    { spring: { config: { activate: { "on-profile": "stage" } } }, server: { port: 9095 } },
  ]);
});

it.each([
  ["docker-compose-validator", "services: []"],
  ["kubernetes-manifest-validator", "apiVersion: v1\nkind: Service\nmetadata: {name: work}\nspec: {ports: []}"],
  ["github-actions-workflow-validator", "on: push\njobs: {}"],
  ["gitlab-ci-cd-validator", "unit: {stage: test}"],
  ["azure-pipelines-validator", "steps: []"],
  ["ansible-playbook-validator", "- tasks: []"],
  ["spring-boot-yaml-validator", "server: {port: 65536}"],
  ["openapi-yaml-validator", "openapi: 3.1.0\ninfo: {title: Demo, version: '1'}\npaths: []"],
  ["asyncapi-yaml-validator", "asyncapi: 3.0.0\ninfo: {title: Demo, version: '1'}\nchannels: []"],
  ["cloudformation-template-validator", "Resources: {Queue: {Properties: {}}}"],
])("%s rejects missing or malformed required platform fields", async (slug, source) => {
  expect(await run(slug, source)).toHaveProperty("valid", false);
});

it.each([
  ["yaml-generator", '{"model":{"value":true}}', {}, [{ model: { value: true } }]],
  [
    "yaml-template-generator",
    "note: '{{message}}'\n",
    { other: '{"message":"line 1: text\nline 2"}'.replace("\n", "\\n") },
    [{ note: "line 1: text\nline 2" }],
  ],
  ["yaml-configuration-generator", '{"z":0,"a":null}', {}, [{ a: null, z: 0 }]],
  [
    "yaml-environment-config-generator",
    '{"base":{"port":80,"name":"site"},"stage":{"port":8080}}',
    { environment: "stage" },
    [{ port: 8080, name: "site" }],
  ],
  [
    "yaml-application-config-generator",
    '{"name":"edge","port":8888}',
    {},
    [{ application: { name: "edge", settings: {} }, server: { port: 8888 } }],
  ],
  ["yaml-multi-document-generator", '[{"region":"eu"},{"region":"us"}]', {}, [{ region: "eu" }, { region: "us" }]],
])("%s preserves scalar types through an independent YAML parser", async (slug, source, options, expected) => {
  const yaml = await generated(slug as string, options as Record<string, unknown>, source as string);
  expect(loadAll(yaml, { schema: CORE_SCHEMA })).toEqual(expected);
});
