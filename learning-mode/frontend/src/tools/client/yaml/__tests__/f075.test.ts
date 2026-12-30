import { load, loadAll } from "js-yaml";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

function check(slug: string, oracle: string, source: string, options: Record<string, unknown>, assert: (value: any) => void) {
  kat("yaml-tools", slug, oracle, async () => assert(await run("yaml-tools", slug, { source, ...options })));
}
function manifest(slug: string, options: Record<string, unknown>, expected: object) {
  check(slug, "js-yaml and hand-mapped platform fields", "", options, (v) => expect(load(v)).toMatchObject(expected));
}
function report(slug: string, source: string, expected: object) {
  check(slug, "Hand-calculated report fields", source, {}, (v) => expect(v).toMatchObject(expected));
}
function stream(slug: string, source: string, expected: unknown[], options = {}) {
  check(slug, "js-yaml and expected document values", source, options, (v) => expect(loadAll(v)).toEqual(expected));
}
function reference(slug: string, search: string, expected: unknown[]) {
  check(slug, "Decoded example for " + search, "", { search }, (v) =>
    expect(loadAll(v.matches.find((m: { term: string }) => m.term === search).example)).toEqual(expected),
  );
}
report(
  "kubernetes-security-analyzer",
  "apiVersion: v1\nkind: Pod\nmetadata: {name: lab}\nspec: {hostPID: true, containers: [{name: lab, image: 'lab:1'}]}",
  { findings: expect.arrayContaining([expect.objectContaining({ path: "/0/spec/hostPID", severity: "warning" })]) },
);
manifest(
  "kubernetes-service-generator",
  { name: "lab", port: 8123 },
  { kind: "Service", spec: { selector: { app: "lab" }, ports: [{ port: 8123 }] } },
);
manifest(
  "kubernetes-statefulset-generator",
  { name: "lab", serviceName: "peer", replicas: 5 },
  { kind: "StatefulSet", spec: { serviceName: "peer", replicas: 5, selector: { matchLabels: { app: "lab" } } } },
);
reference("kubernetes-yaml-reference", "apiVersion / kind", [{ apiVersion: "apps/v1", kind: "Deployment" }]);
manifest(
  "kustomize-config-generator",
  { resources: "one.yaml\n\ntwo.yaml", namespace: "lab" },
  { kind: "Kustomization", resources: ["one.yaml", "two.yaml"], namespace: "lab" },
);
manifest(
  "openapi-yaml-generator",
  { route: "/labs/{id}", method: "get" },
  { paths: { "/labs/{id}": { get: { parameters: [{ name: "id", required: true, in: "path" }] } } } },
);
reference("openapi-yaml-reference", "paths / responses", [
  { paths: { "/items": { get: { responses: { "200": { description: "Item list" } } } } } },
]);
const api = "openapi: 3.1.0\ninfo: {title: Labs, version: v1}\npaths: {'/labs': {post: {responses: {'201': {description: Created}}}}}";
report("openapi-yaml-validator", api.replace("/labs", "/labs/{id}"), {
  valid: false,
  findings: [{ path: "/paths/labs/{id}/post/parameters" }],
});
manifest(
  "prometheus-config-generator",
  { job: "labs", targets: "lab:8888", interval: "30s" },
  { global: { scrape_interval: "30s" }, scrape_configs: [{ job_name: "labs", static_configs: [{ targets: ["lab:8888"] }] }] },
);
stream(
  "spring-boot-profile-generator",
  "",
  [
    { spring: { application: { name: "lab" } }, server: { port: 8083 } },
    { spring: { config: { activate: { "on-profile": "stage" } } }, server: { port: 8084 } },
  ],
  { applicationName: "lab", profile: "stage", port: 8083, profilePort: 8084 },
);
check("spring-boot-properties-converter", "Flatten nested property", "lab: {mode: qa}", {}, (v) => expect(v.trim()).toBe("lab.mode=qa"));
manifest(
  "spring-boot-yaml-generator",
  { applicationName: "labs", port: 8787 },
  { spring: { application: { name: "labs" } }, server: { port: 8787 } },
);
reference("spring-boot-yaml-reference", "multi-document precedence", [
  { server: { port: 8080 } },
  { "spring.config.activate.on-profile": "dev", server: { port: 8081 } },
]);
report("spring-boot-yaml-validator", "server: {port: 70000}", { valid: false, findings: [{ path: "/0/server/port" }] });
report("swagger-yaml-viewer", api, { operations: [{ method: "POST", path: "/labs", responses: "201" }] });
manifest(
  "tekton-pipeline-generator",
  { taskName: "lint", taskRef: "lint-task" },
  { kind: "Pipeline", spec: { tasks: [{ name: "lint", taskRef: { name: "lint-task" } }] } },
);
manifest(
  "traefik-config-generator",
  { name: "lab", upstreamUrl: "http://lab:8001" },
  { http: { services: { lab: { loadBalancer: { servers: [{ url: "http://lab:8001" }] } } } } },
);
reference("yaml-1-1-and-1-2-comparison", "yes/no/on/off", [{ switch: "on" }]);
const alias = "a: &x [ab, 2]\nb: *x";
// String characters only: keys a and b plus ab twice.
report("yaml-alias-expansion-analyzer", alias, { documents: [{ expandedNodes: 9, expandedCharacters: 6, aliases: 1 }] });
report("yaml-anchor-and-alias-validator", "x: *missing", {
  valid: false,
  documents: [{ issues: [{ kind: "unresolved", anchor: "missing" }] }],
});
reference("yaml-anchors-and-aliases-reference", "*alias", [{ main: { port: 8080 }, backup: { port: 8080 } }]);
stream("yaml-application-config-generator", "name: Lab\nport: 8210\nsettings: {count: 0}", [
  { application: { name: "Lab", settings: { count: 0 } }, server: { port: 8210 } },
]);
const mixed = "x: [false, 0, null, '00']";
for (const slug of ["yaml-configuration-generator", "yaml-formatter", "yaml-generator"])
  stream(slug, mixed, [{ x: [false, 0, null, "00"] }]);
report("yaml-configuration-security-checker", "runAsUser: 0", { documents: [[{ rule: "root-user", offset: 0 }]] });
report("yaml-data-type-analyzer", mixed, { types: { sequence: 1, boolean: 1, integer: 1, null: 1, string: 1 } });
reference("yaml-data-types-reference", "integer", [{ mode: 493 }]);
check("yaml-diff-checker", "Numeric scalar change", "x: 8", { other: "x: 9" }, (v) => expect(v).toContain("- 8\n+ 9"));
stream("yaml-environment-config-generator", "base: {x: 1, y: 2}\nstage: {x: 0}", [{ x: 0, y: 2 }], { environment: "stage" });
report("yaml-indentation-checker", "a:\n  b:\n\tc: 1", { valid: false, tabLines: [3] });
report("yaml-linter", "x: 0\ny: 1 ", { valid: false, diagnostics: [{ line: 2, rule: "trailing-whitespace" }] });
stream("yaml-multi-document-generator", "- {x: 0}\n- {x: false}", [{ x: 0 }, { x: false }]);
reference("yaml-multiline-strings-reference", "> folded", [{ text: "one sentence across two lines\n" }]);
check("yaml-path-tester", "Zero-based third item", "x: [1,2,7]", { path: "$.x[2]" }, (v) =>
  expect(v.documents[0].matches[0].value).toBe("7"),
);
stream("yaml-sample-data-generator", '{"type":"object","required":["x"],"properties":{"x":{"const":75}}}', [{ x: 75 }]);
const secret = "x: 0\npassword: placeholder";
stream("yaml-sanitizer", secret, [{ x: 0, password: "[REDACTED]" }]);
reference("yaml-schema-reference", "core", [{ data: { ok: true, count: 16, empty: null } }]);
const finding = { rule: "secret-key", offset: 15 };
for (const slug of ["yaml-secret-scanner", "yaml-sensitive-data-detector"]) report(slug, secret, { documents: [[finding]] });
report("yaml-security-analyzer", secret, { documents: [{ findings: [finding] }] });
stream("yaml-sensitive-data-masking", secret, [{ x: 0, password: "hidden" }], { replacement: "hidden" });
report("yaml-statistics-analyzer", "x: é", { lines: 1, characters: 4, bytes: 5, nodes: 3 });
report("yaml-structure-analyzer", alias, { documents: [{ collections: 2, mappings: 1, depth: 3, aliases: 1, anchors: 1 }] });
reference("yaml-syntax-reference", "documents", [{ a: 1 }, { a: 2 }]);
check("yaml-tags-reference", "Local tag syntax", "", { search: "!local" }, (v) =>
  expect(v.matches.find((m: { term: string }) => m.term === "!local").example).toMatch(/!Ref\s+DataBucket/),
);
stream("yaml-template-generator", 'url: "https://{{ host }}/"', [{ url: "https://lab.invalid/" }], { other: "host: lab.invalid" });
for (const [slug, field] of [
  ["yaml-to-c-sharp", "public long LabId"],
  ["yaml-to-go", "LabId int64"],
  ["yaml-to-kotlin", "val labId: Long"],
])
  check(slug, "Integer field and name mapping", "lab_id: 75", {}, (v) => expect(v).toContain(field));
