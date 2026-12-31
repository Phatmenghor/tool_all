import { Buffer } from "node:buffer";
import { load, loadAll } from "js-yaml";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "yaml-tools";
const yaml = (slug: string, source: string, options: Record<string, unknown> = {}) => run(category, slug, { source, ...options });

const source = "base: &x [é, false, 2, null]\ncopy: *x";
kat(category, "yaml-structure-analyzer", "Hand-counted collections and alias depth", async () => {
  expect(await yaml("yaml-structure-analyzer", source)).toEqual({
    documents: [{ collections: 2, mappings: 1, depth: 3, aliases: 1, anchors: 1 }],
  });
});
kat(category, "yaml-statistics-analyzer", "Node Buffer and hand-counted YAML nodes", async () => {
  expect(await yaml("yaml-statistics-analyzer", source)).toEqual({
    documents: 1,
    lines: 2,
    characters: source.length,
    bytes: Buffer.byteLength(source),
    nodes: 9,
  });
});
kat(category, "yaml-data-type-analyzer", "YAML 1.2 scalar rules and hand counts", async () => {
  expect(await yaml("yaml-data-type-analyzer", source)).toMatchObject({
    types: { mapping: 1, sequence: 2, string: 2, boolean: 2, integer: 2, null: 2 },
    tags: [],
  });
});
kat(category, "yaml-anchor-and-alias-validator", "YAML 1.2 alias ordering", async () => {
  expect(await yaml("yaml-anchor-and-alias-validator", source)).toMatchObject({
    valid: true,
    documents: [{ aliases: 1, anchors: 1, issues: [] }],
  });
  expect(await yaml("yaml-anchor-and-alias-validator", "a: *x\nb: &x 1")).toMatchObject({
    valid: false,
    documents: [{ issues: [{ kind: "unresolved", anchor: "x" }] }],
  });
});
kat(category, "yaml-indentation-checker", "YAML 1.2 block indentation rules", async () => {
  expect(await yaml("yaml-indentation-checker", "a:\n  b: 1")).toMatchObject({ valid: true, tabLines: [] });
  expect(await yaml("yaml-indentation-checker", "a:\n\tb: 1")).toMatchObject({ valid: false, tabLines: [2] });
});
kat(category, "yaml-linter", "Hand-marked trailing whitespace and line length", async () => {
  expect(await yaml("yaml-linter", "a: 1 \nb: " + "z".repeat(120))).toMatchObject({
    valid: false,
    diagnostics: [
      { line: 1, rule: "trailing-whitespace" },
      { line: 2, rule: "line-length" },
    ],
  });
});

const generators: [string, string, Record<string, unknown>, unknown[]][] = [
  ["yaml-generator", source, {}, [{ base: ["é", false, 2, null], copy: ["é", false, 2, null] }]],
  ["yaml-sample-data-generator", '{"type":"object","required":["count"],"properties":{"count":{"const":4}}}', {}, [{ count: 4 }]],
  [
    "yaml-template-generator",
    'address: "{{ host }}:443"\nretries: "{{ count }}"',
    { other: "host: test.example\ncount: 3" },
    [{ address: "test.example:443", retries: 3 }],
  ],
  ["yaml-configuration-generator", "z: 3\na: false", {}, [{ a: false, z: 3 }]],
  [
    "yaml-environment-config-generator",
    "base: {db: {port: 5432, host: local}, debug: true}\nprod: {db: {host: remote}, debug: false}",
    { environment: "prod" },
    [{ db: { port: 5432, host: "remote" }, debug: false }],
  ],
  [
    "yaml-application-config-generator",
    "name: Demo\nport: 9000\nsettings: {enabled: true}",
    {},
    [{ application: { name: "Demo", settings: { enabled: true } }, server: { port: 9000 } }],
  ],
  ["yaml-multi-document-generator", "- {enabled: true}\n- [1, null]", {}, [{ enabled: true }, [1, null]]],
  [
    "docker-compose-generator",
    "",
    { service: "fixture", image: "example/app:1", port: 8081, environment: 'LABEL: "$demo"' },
    [{ services: { fixture: { image: "example/app:1", ports: ["8081:8081"], environment: { LABEL: "$$demo" } } } }],
  ],
  [
    "docker-compose-converter",
    'version: "2.4"\nservices: {web: {image: "example/app:1"}}',
    { target: "spec" },
    [{ services: { web: { image: "example/app:1" } } }],
  ],
];

for (const [slug, input, options, expected] of generators) {
  kat(category, slug, "Hand-written fixture parsed by js-yaml", async () => {
    expect(loadAll(await yaml(slug, input, options))).toEqual(expected);
  });
}

kat(category, "docker-compose-validator", "Compose service dependency requirement", async () => {
  const input = "services:\n  web: {image: 'example/app:1', depends_on: [db]}";
  expect(await yaml("docker-compose-validator", input)).toMatchObject({ valid: false });
  expect(await yaml("docker-compose-validator", input + "\n  db: {image: 'postgres:16'}")).toMatchObject({ valid: true });
});
kat(category, "docker-compose-analyzer", "Hand-mapped service dependency and profile", async () => {
  expect(
    await yaml(
      "docker-compose-analyzer",
      "services:\n  web: {image: 'example/app:1', depends_on: [db], profiles: [demo]}\n  db: {image: 'postgres:16'}",
    ),
  ).toMatchObject({
    valid: true,
    services: [
      { name: "web", image: "example/app:1", dependencies: ["db"], profiles: ["demo"], healthcheck: false },
      { name: "db", image: "postgres:16", dependencies: [], profiles: [], healthcheck: false },
    ],
  });
});

const metadata = { name: "demo", namespace: "fixture", labels: { app: "demo" } };
const template = {
  metadata: { labels: { app: "demo" } },
  spec: { containers: [{ name: "demo", image: "example/app:1", ports: [{ name: "http", containerPort: 9000 }] }] },
};
const selector = { matchLabels: { app: "demo" } };
const batchTemplate = {
  metadata: { labels: { app: "demo" } },
  spec: { restartPolicy: "Never", containers: [{ name: "demo", image: "example/app:1", command: ["true"] }] },
};

const manifests: [string, string, string, Record<string, unknown>, Record<string, unknown>][] = [
  ["deployment", "Deployment", "apps/v1", { replicas: 3 }, { spec: { replicas: 3, selector, template } }],
  ["daemonset", "DaemonSet", "apps/v1", {}, { spec: { selector, template } }],
  [
    "statefulset",
    "StatefulSet",
    "apps/v1",
    { serviceName: "headless", replicas: 3 },
    { spec: { serviceName: "headless", replicas: 3, selector, template } },
  ],
  ["job", "Job", "batch/v1", {}, { spec: { template: batchTemplate } }],
  [
    "cronjob",
    "CronJob",
    "batch/v1",
    { schedule: "15 6 * * 1" },
    { spec: { schedule: "15 6 * * 1", jobTemplate: { spec: { template: batchTemplate } } } },
  ],
  [
    "service",
    "Service",
    "v1",
    { serviceType: "NodePort" },
    { spec: { type: "NodePort", selector: { app: "demo" }, ports: [{ port: 9000, targetPort: "http" }] } },
  ],
  ["configmap", "ConfigMap", "v1", { data: 'flag: "false"' }, { data: { flag: "false" } }],
  [
    "secret",
    "Secret",
    "v1",
    { data: "fixture: é", secretEncoding: "base64" },
    { type: "Opaque", data: { fixture: Buffer.from("é").toString("base64") } },
  ],
  [
    "ingress",
    "Ingress",
    "networking.k8s.io/v1",
    { host: "demo.example", ingressClass: "fixture" },
    {
      spec: {
        ingressClassName: "fixture",
        rules: [
          {
            host: "demo.example",
            http: { paths: [{ path: "/", pathType: "Prefix", backend: { service: { name: "demo", port: { number: 9000 } } } }] },
          },
        ],
      },
    },
  ],
  ["namespace", "Namespace", "v1", {}, {}],
  [
    "persistentvolume",
    "PersistentVolume",
    "v1",
    { storage: "4Gi", server: "nfs.example", exportPath: "/demo" },
    {
      spec: { capacity: { storage: "4Gi" }, accessModes: ["ReadWriteMany"], nfs: { server: "nfs.example", path: "/demo" } },
    },
  ],
  [
    "persistentvolumeclaim",
    "PersistentVolumeClaim",
    "v1",
    { storage: "4Gi", storageClass: "ssd" },
    {
      spec: { accessModes: ["ReadWriteOnce"], storageClassName: "ssd", resources: { requests: { storage: "4Gi" } } },
    },
  ],
  [
    "hpa",
    "HorizontalPodAutoscaler",
    "autoscaling/v2",
    { minReplicas: 2, maxReplicas: 7, cpuTarget: 60 },
    {
      spec: {
        minReplicas: 2,
        maxReplicas: 7,
        scaleTargetRef: { apiVersion: "apps/v1", kind: "Deployment", name: "demo" },
        metrics: [{ type: "Resource", resource: { name: "cpu", target: { type: "Utilization", averageUtilization: 60 } } }],
      },
    },
  ],
  [
    "networkpolicy",
    "NetworkPolicy",
    "networking.k8s.io/v1",
    { allowFromApp: "web" },
    {
      spec: {
        podSelector: selector,
        policyTypes: ["Ingress"],
        ingress: [{ from: [{ podSelector: { matchLabels: { app: "web" } } }], ports: [{ protocol: "TCP", port: 9000 }] }],
      },
    },
  ],
  [
    "rbac",
    "Role",
    "rbac.authorization.k8s.io/v1",
    { roleResource: "pods" },
    { rules: [{ apiGroups: [""], resources: ["pods"], verbs: ["get", "list"] }] },
  ],
];

for (const [tool, kind, apiVersion, options, expected] of manifests) {
  const slug = `kubernetes-${tool}-generator`;
  kat(category, slug, "Hand-written Kubernetes manifest and js-yaml", async () => {
    const manifest = load(await yaml(slug, "", { name: "demo", namespace: "fixture", image: "example/app:1", port: 9000, ...options }));
    const clusterScoped = kind === "Namespace" || kind === "PersistentVolume";
    expect(manifest).toMatchObject({ kind, apiVersion, metadata: clusterScoped ? { name: "demo" } : metadata, ...expected });
    if (clusterScoped) expect(manifest).not.toHaveProperty("metadata.namespace");
  });
}

const service = "apiVersion: v1\nkind: Service\nmetadata: {name: demo, namespace: fixture}\nspec: {ports: [{port: 8080}]}";
kat(category, "kubernetes-manifest-validator", "Kubernetes Service port range", async () => {
  expect(await yaml("kubernetes-manifest-validator", service)).toMatchObject({ valid: true, findings: [] });
  expect(await yaml("kubernetes-manifest-validator", service.replace("8080", "65536"))).toMatchObject({
    valid: false,
    findings: [{ path: "/0/spec/ports/0/port", severity: "error" }],
  });
});
kat(category, "kubernetes-manifest-analyzer", "Hand-mapped Kubernetes resource metadata", async () => {
  expect(
    await yaml("kubernetes-manifest-analyzer", service + "\n---\napiVersion: v1\nkind: Namespace\nmetadata: {name: fixture}"),
  ).toMatchObject({
    documents: 2,
    resources: [
      { kind: "Service", name: "demo", namespace: "fixture", apiVersion: "v1" },
      { kind: "Namespace", name: "fixture", apiVersion: "v1" },
    ],
  });
});
kat(category, "kubernetes-security-analyzer", "Hand-identified host namespace sharing", async () => {
  const pod = `apiVersion: v1
kind: Pod
metadata: {name: demo}
spec:
  hostPID: true
  restartPolicy: Never
  securityContext: {runAsNonRoot: true}
  containers:
    - name: demo
      image: example/app:1
      securityContext: {allowPrivilegeEscalation: false}
      resources:
        limits: {cpu: 100m, memory: 32Mi}
        requests: {cpu: 50m, memory: 16Mi}`;
  expect(await yaml("kubernetes-security-analyzer", pod)).toMatchObject({
    valid: true,
    securityWarnings: 1,
    findings: [{ path: "/0/spec/hostPID", severity: "warning" }],
  });
});
