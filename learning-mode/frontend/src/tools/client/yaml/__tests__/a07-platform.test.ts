import { load, loadAll } from "js-yaml";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "yaml-tools";
const yaml = (slug: string, source = "", options: Record<string, unknown> = {}) => run(category, slug, { source, ...options });
const python = "python -m unittest discover";
const ci = { job: "verify", task: "python", branch: "production" };
const targets = ["one.example.invalid:9090", "two.example.invalid:9191"];
const repo = "https://example.invalid/fixture.git";

const generatorCases = [
  [
    "helm-values-generator",
    { replicas: 4, imageRepository: "fixture/example", imageTag: "v2", port: 9091 },
    {
      replicaCount: 4,
      image: { repository: "fixture/example", tag: "v2", pullPolicy: "IfNotPresent" },
      service: { type: "ClusterIP", port: 9091 },
    },
  ],
  [
    "kustomize-config-generator",
    { resources: "../base\n\npatch.yaml", namespace: "fixture", namePrefix: "lab-" },
    {
      apiVersion: "kustomize.config.k8s.io/v1beta1",
      kind: "Kustomization",
      namespace: "fixture",
      resources: ["../base", "patch.yaml"],
      namePrefix: "lab-",
    },
  ],
  [
    "github-actions-workflow-generator",
    ci,
    {
      on: { push: { branches: ["production"] }, pull_request: {} },
      permissions: { contents: "read" },
      jobs: {
        verify: {
          "runs-on": "ubuntu-latest",
          steps: expect.arrayContaining([{ run: python }, expect.objectContaining({ with: { "python-version": "3.12" } })]),
        },
      },
    },
  ],
  [
    "gitlab-ci-cd-generator",
    { ...ci, image: "python:3.12-alpine" },
    {
      stages: ["test"],
      verify: { image: "python:3.12-alpine", stage: "test", script: [python] },
    },
  ],
  [
    "azure-pipelines-generator",
    ci,
    {
      trigger: ["production"],
      jobs: [
        {
          job: "verify",
          pool: { vmImage: "ubuntu-latest" },
          steps: [{ task: "UsePythonVersion@0", inputs: { versionSpec: "3.12" } }, { script: python }],
        },
      ],
    },
  ],
  [
    "bitbucket-pipelines-generator",
    { ...ci, image: "python:3.12-alpine" },
    {
      image: "python:3.12-alpine",
      pipelines: { default: [{ step: { name: "Run tests", script: [python] } }] },
    },
  ],
  [
    "circleci-config-generator",
    { ...ci, image: "cimg/python:3.12" },
    {
      version: 2.1,
      jobs: { verify: { docker: [{ image: "cimg/python:3.12" }], steps: ["checkout", { run: python }] } },
      workflows: { ci: { jobs: ["verify"] } },
    },
  ],
  [
    "ansible-playbook-generator",
    { hosts: "sandbox", message: "Hello fixture", gatherFacts: true },
    [
      {
        hosts: "sandbox",
        gather_facts: true,
        tasks: [{ "ansible.builtin.ping": {} }, { "ansible.builtin.debug": { msg: "Hello fixture" } }],
      },
    ],
  ],
  [
    "ansible-inventory-generator",
    { group: "fixture", hosts: "a.example.invalid\nb.example.invalid", remoteUser: "service" },
    {
      all: {
        children: {
          fixture: {
            hosts: {
              "a.example.invalid": { ansible_user: "service" },
              "b.example.invalid": { ansible_user: "service" },
            },
          },
        },
      },
    },
  ],
  [
    "argo-cd-application-generator",
    { name: "fixture", repository: repo, revision: "production", repositoryPath: "deploy", namespace: "sandbox" },
    {
      apiVersion: "argoproj.io/v1alpha1",
      kind: "Application",
      metadata: { name: "fixture", namespace: "argocd" },
      spec: {
        source: { repoURL: repo, targetRevision: "production", path: "deploy" },
        destination: { server: "https://kubernetes.default.svc", namespace: "sandbox" },
      },
    },
  ],
  [
    "tekton-pipeline-generator",
    { name: "fixture", taskName: "verify", taskRef: "python-tests" },
    {
      apiVersion: "tekton.dev/v1",
      kind: "Pipeline",
      metadata: { name: "fixture" },
      spec: { tasks: [{ name: "verify", taskRef: { name: "python-tests" } }] },
    },
  ],
  [
    "prometheus-config-generator",
    { job: "fixture", interval: "45s", targets: targets.join("\n") },
    {
      global: { scrape_interval: "45s" },
      scrape_configs: [{ job_name: "fixture", static_configs: [{ targets }] }],
    },
  ],
  [
    "alertmanager-config-generator",
    { receiver: "fixture", receiverUrl: "https://example.invalid/alerts", interval: "2h" },
    {
      route: { receiver: "fixture", repeat_interval: "2h" },
      receivers: [{ name: "fixture", webhook_configs: [{ url: "https://example.invalid/alerts", send_resolved: true }] }],
    },
  ],
  [
    "spring-boot-yaml-generator",
    { applicationName: "fixture", port: 8092, includeActuator: true },
    {
      spring: { application: { name: "fixture" } },
      server: { port: 8092 },
      management: { endpoints: { web: { exposure: { include: "health,info" } } } },
    },
  ],
  [
    "openapi-yaml-generator",
    { title: "Fixture", apiVersion: "2.0.0", route: "/items/{sku}", method: "put" },
    {
      openapi: "3.1.0",
      info: { title: "Fixture", version: "2.0.0" },
      paths: {
        "/items/{sku}": {
          put: {
            parameters: [{ name: "sku", in: "path", required: true, schema: { type: "string" } }],
            responses: { "200": { description: "Success" } },
          },
        },
      },
    },
  ],
  [
    "asyncapi-yaml-generator",
    { title: "Fixture", channel: "stock.changed", direction: "receive" },
    {
      asyncapi: "3.0.0",
      info: { title: "Fixture" },
      channels: { events: { address: "stock.changed" } },
      operations: {
        events: { action: "receive", channel: { $ref: "#/channels/events" }, messages: [{ $ref: "#/channels/events/messages/event" }] },
      },
    },
  ],
  [
    "traefik-config-generator",
    { name: "fixture", host: "example.invalid", upstreamUrl: "http://app:9090", tls: true },
    {
      http: {
        routers: { fixture: { rule: "Host(`example.invalid`)", service: "fixture", tls: {} } },
        services: { fixture: { loadBalancer: { servers: [{ url: "http://app:9090" }] } } },
      },
    },
  ],
  [
    "haproxy-data-plane-api-config-generator",
    { host: "127.0.0.2", port: 7777, configurationFile: "/tmp/fixture.cfg", userList: "fixture" },
    {
      config_version: 2,
      dataplaneapi: { host: "127.0.0.2", port: 7777, userlist: { userlist: "fixture" } },
      haproxy: { config_file: "/tmp/fixture.cfg" },
    },
  ],
] as const;

for (const [slug, options, expected] of generatorCases) {
  kat(category, slug, "js-yaml readback of hand-mapped platform configuration", async () => {
    expect(load(await yaml(slug, "", options))).toMatchObject(expected);
  });
}

const workflow = "on: push\npermissions: {contents: read}\njobs:\n  verify:\n    runs-on: ubuntu-latest\n    steps: [{run: npm test}]";
const gitlab = "stages: [test]\nverify: {stage: test, script: [npm test]}";
const azure = "trigger: [main]\nsteps: [{script: npm test}]";
const ansible = "- hosts: sandbox\n  tasks: [{ansible.builtin.ping: {}}]";
const openapi =
  "openapi: 3.1.0\ninfo: {title: Fixture, version: '1.0'}\npaths:\n  /items:\n    get: {responses: {'200': {description: OK}}}";
const asyncapi =
  "asyncapi: 3.0.0\ninfo: {title: Fixture, version: '1.0'}\nchannels: {orders: {address: orders}}\noperations:\n  notify: {action: send, channel: {$ref: '#/channels/orders'}}";
const cloud = "Resources: {Queue: {Type: 'AWS::SQS::Queue'}}";
const validators = [
  [
    "helm-values-validator",
    "replicaCount: 3",
    "replicaCount: 0",
    "/replicaCount",
    { schema: '{"type":"object","properties":{"replicaCount":{"type":"integer","minimum":1}},"required":["replicaCount"]}' },
  ],
  ["github-actions-workflow-validator", workflow, workflow.replace("    runs-on: ubuntu-latest\n", ""), "/jobs/verify", {}],
  ["gitlab-ci-cd-validator", gitlab, gitlab.replace("stage: test", "stage: missing"), "/verify/stage", {}],
  ["azure-pipelines-validator", azure, azure.replace("[{script: npm test}]", "[]"), "/steps", {}],
  ["ansible-playbook-validator", ansible, ansible.replace("hosts: sandbox", "name: fixture"), "/0/hosts", {}],
  ["spring-boot-yaml-validator", "server: {port: 65535}", "server: {port: 65536}", "/0/server/port", {}],
  ["openapi-yaml-validator", openapi, openapi.replace("/items:", "/items/{sku}:"), "/paths/items/{sku}/get/parameters", {}],
  ["asyncapi-yaml-validator", asyncapi, asyncapi.replace("action: send", "action: publish"), "/operations/notify/action", {}],
  [
    "cloudformation-template-validator",
    cloud,
    "Resources: {Task: {Type: 'AWS::Lambda::Function', Properties: {Role: fixture, Code: {ZipFile: example}}}}",
    "/Resources/Task/Properties/Handler",
    {},
  ],
] as const;

for (const [slug, valid, invalid, path, options] of validators) {
  kat(category, slug, "Hand-labeled valid fixture and missing or invalid platform field", async () => {
    expect(await yaml(slug, valid, options)).toMatchObject({ valid: true, findings: [] });
    expect(await yaml(slug, invalid, options)).toMatchObject({
      valid: false,
      findings: expect.arrayContaining([expect.objectContaining({ path, severity: "error" })]),
    });
  });
}

kat(category, "spring-boot-properties-converter", "Hand-flattened Spring properties keys and values", async () => {
  const output = await yaml("spring-boot-properties-converter", "spring:\n  application:\n    name: fixture\nserver:\n  port: 8092");
  expect(
    Object.fromEntries(
      output
        .trim()
        .split("\n")
        .map((line: string) => line.split("=")),
    ),
  ).toEqual({
    "spring.application.name": "fixture",
    "server.port": "8092",
  });
});

kat(category, "spring-boot-profile-generator", "js-yaml stream decoding of base and profile override", async () => {
  const output = await yaml("spring-boot-profile-generator", "", {
    applicationName: "fixture",
    port: 8092,
    profile: "stage",
    profilePort: 9192,
  });
  expect(loadAll(output)).toEqual([
    { spring: { application: { name: "fixture" } }, server: { port: 8092 } },
    { spring: { config: { activate: { "on-profile": "stage" } } }, server: { port: 9192 } },
  ]);
});

kat(category, "swagger-yaml-viewer", "Hand-extracted OpenAPI operation and filtered result", async () => {
  expect(await yaml("swagger-yaml-viewer", openapi, { search: "items" })).toMatchObject({
    valid: true,
    title: "Fixture",
    version: "3.1.0",
    operations: [{ method: "GET", path: "/items", responses: "200", parameters: [] }],
  });
  expect(await yaml("swagger-yaml-viewer", openapi, { search: "missing" })).toMatchObject({ valid: true, operations: [] });
});

kat(category, "cloudformation-template-generator", "js-yaml decoding of a hand-wrapped SQS resource template", async () => {
  const output = await yaml(
    "cloudformation-template-generator",
    "Queue:\n  Type: AWS::SQS::Queue\n  Properties: {QueueName: fixture-queue}",
  );
  expect(load(output)).toEqual({
    AWSTemplateFormatVersion: "2010-09-09",
    Resources: { Queue: { Type: "AWS::SQS::Queue", Properties: { QueueName: "fixture-queue" } } },
  });
});
