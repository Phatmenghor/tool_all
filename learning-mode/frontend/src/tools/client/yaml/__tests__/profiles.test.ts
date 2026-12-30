/* Security scanners and bounded-profile unsupported-construct tests for YAML Tools. */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { YAML_PROFILE_DOCS } from "@/tools/docs/yaml/profiles";
import { yamlValues } from "../core";
import { YAML_ENGINES } from "..";

const run = (slug: string, text = "", options: Record<string, unknown> = {}) => YAML_ENGINES[slug]({ text, options });

describe("YAML security tools", () => {
  it("detects unsafe tags across PyYAML, SnakeYAML, Ruby, JavaScript and custom ecosystems without executing them", async () => {
    const source = [
      "py: !!python/object/apply:os.system ['echo hi']",
      "java: !!javax.script.ScriptEngineManager []",
      "ruby: !ruby/object:Gem::Installer {}",
      "js: !!js/function 'function(){}'",
      "custom: !AppWidget 'ok'",
      "safe: !!str 42",
    ].join("\n");
    const report = (await run("yaml-unsafe-tag-detector", source)) as { documents: { tag: string; ecosystem: string }[][] };
    const ecosystems = report.documents[0].map((entry) => entry.ecosystem);
    expect(ecosystems).toEqual(["PyYAML", "SnakeYAML", "Ruby", "JavaScript", "custom"]);
  });

  it("detects pattern secrets, high-entropy values, comment secrets and sensitive keys", async () => {
    const fakeKey = "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----";
    const source = [
      "# leak: postgres://user:pass@db.example.test/app",
      "password: my-password",
      "aws: AKIAIOSFODNN7EXAMPLE",
      "token: ghp_1234567890abcdefghij1234567890",
      "entropy: aB3dE6gH9jK2mN5pQ8rS1tU4vW7xY0zZ",
      `pem: ${JSON.stringify(fakeKey)}`,
    ].join("\n");
    const scanned = (await run("yaml-secret-scanner", source)) as { documents: { rule: string }[][] };
    const rules = scanned.documents[0].map((item) => item.rule);
    expect(rules).toEqual(expect.arrayContaining(["secret-key", "secret-pattern", "high-entropy", "secret-in-comment"]));
    const detected = (await run("yaml-sensitive-data-detector", source)) as { documents: { rule: string }[][] };
    expect(detected.documents[0].some((item) => item.rule === "high-entropy")).toBe(false);
    expect(detected.documents[0].some((item) => item.rule === "secret-key")).toBe(true);
  });

  it("sanitizes secrets, comments, and custom tags while preserving safe fields", async () => {
    const source = "# postgres://u:p@h/db\nsecret_token: s3cr3t\nobj: !!python/object:foo 'val'\nsafe: ok\n";
    const out = (await run("yaml-sanitizer", source, { replacement: "[MASKED]" })) as TextOut;
    expect(out.text).not.toContain("s3cr3t");
    expect(out.text).not.toContain("postgres://");
    expect(out.text).not.toContain("python/object");
    expect(yamlValues(out.text)[0]).toEqual({ secret_token: "[MASKED]", obj: "val", safe: "ok" });
  });

  it("flags insecure container and TLS settings in configuration security checker", async () => {
    const source = "privileged: true\nhostNetwork: true\nrunAsUser: 0\nverify_tls: false\nhostPath: /var/run\nimage: nginx:latest\n";
    const report = (await run("yaml-configuration-security-checker", source)) as { documents: { rule: string }[][] };
    const rules = report.documents[0].map((item) => item.rule);
    expect(rules).toEqual(
      expect.arrayContaining(["privileged-or-debug", "root-user", "disabled-protection", "host-filesystem", "unpinned-image"]),
    );
  });
});

describe("bounded YAML profiles reject or flag unsupported constructs", () => {
  it("has a registered profile document for every bounded tool", () => {
    expect(Object.keys(YAML_PROFILE_DOCS).length).toBeGreaterThanOrEqual(24);
    for (const [slug, profile] of Object.entries(YAML_PROFILE_DOCS)) {
      expect(profile!.supported.en.length, slug).toBeGreaterThanOrEqual(40);
      expect(profile!.supported.kh, slug).toMatch(/[\u1780-\u17ff]/);
      expect(profile!.unsupported.en.length, slug).toBeGreaterThanOrEqual(40);
      expect(profile!.unsupported.kh, slug).toMatch(/[\u1780-\u17ff]/);
    }
  });

  it("rejects unsupported YAML path constructs across query tools", () => {
    const source = "items: [{name: a}, {name: b}]\n";
    for (const badPath of ["$..name", "$.items[?(@.name=='a')]", "$.items[0:1]", "$[invalid]", "." + "a.".repeat(66) + "z"]) {
      expect(() => run("yaml-path-tester", source, { path: badPath }), badPath).toThrow(/supported YAML path/i);
      expect(() => run("yaml-node-remover", source, { path: badPath }), badPath).toThrow(/supported YAML path/i);
    }
    expect(() => run("yaml-node-filter", "scalar: 1\n", { path: "$.scalar" })).toThrow(/mapping or sequence/i);
    expect(() => run("yaml-node-sorter", "scalar: 1\n", { path: "$.scalar" })).toThrow(/mapping or sequence/i);
  });

  it("rejects external schema refs, patternProperties, ReDoS patterns and non-JSON data", () => {
    expect(() => run("yaml-schema-validator", "a: 1\n", { schema: '{"$ref":"https://example.invalid/s.json"}' })).toThrow(
      /current schema/i,
    );
    expect(() => run("yaml-schema-validator", "a: 1\n", { schema: '{"$dynamicRef":"https://example.invalid/s.json"}' })).toThrow(
      /current schema/i,
    );
    expect(() => run("yaml-schema-validator", "a: 1\n", { schema: '{"patternProperties":{"^a":{"type":"number"}}}' })).toThrow(
      /literal pattern/i,
    );
    expect(() => run("yaml-schema-validator", "a: 1\n", { schema: '{"properties":{"a":{"type":"string","pattern":"(a+)+$"}}}' })).toThrow(
      /literal pattern/i,
    );
    expect(() => run("yaml-schema-validator", "1: one\n", { schema: '{"type":"object"}' })).toThrow(/JSON-compatible/i);
    expect(() => run("yaml-sample-data-generator", '{"type":"string","minLength":5,"maxLength":2}')).toThrow(/matching all schema/i);
  });

  it("rejects ambiguous indentation or tabs inside block scalars in yaml-indentation-fixer", () => {
    expect(() => run("yaml-indentation-fixer", "text: |\n\tkeep tab\n  bad\n")).toThrow(/Invalid YAML/i);
    expect(() => run("yaml-indentation-fixer", "a: [1, 2\n")).toThrow(/Invalid YAML/i);
  });

  it("explicitly fails Kubernetes validation on unsupported CRD kinds and deprecated APIs", async () => {
    const crd = "apiVersion: cert-manager.io/v1\nkind: Certificate\nmetadata:\n  name: web\n";
    const result = (await run("kubernetes-manifest-validator", crd)) as { valid: boolean; findings: { message: string }[] };
    expect(result.valid).toBe(false);
    expect(result.findings[0].message).toMatch(/outside the supported Kubernetes/i);
  });

  it("flags unsupported Compose v2 keys, missing interpolation vars and invalid K8s conversions", async () => {
    const badCompose =
      "services:\n  web:\n    image: nginx:1.28\n    unknown_option: true\n    depends_on:\n      db:\n        condition: bad_cond\n";
    const report = (await run("docker-compose-validator", badCompose)) as { valid: boolean; findings: { path: string }[] };
    expect(report.valid).toBe(false);
    expect(report.findings.map((f) => f.path)).toEqual(
      expect.arrayContaining(["/services/web/unknown_option", "/services/web/depends_on", "/services/web/depends_on/db"]),
    );
    expect(() =>
      run("docker-compose-analyzer", "services:\n  web:\n    image: ${IMG:?missing}\n", { interpolate: true, environment: "{}" }),
    ).toThrow(/Missing Compose interpolation/i);
    await expect(
      run("docker-compose-converter", "name: demo\nservices:\n  web:\n    image: nginx:1.28\n", { target: "v2" }),
    ).rejects.toThrow(/Compose Specification-only/i);
    await expect(
      run("docker-compose-converter", "services:\n  BAD_NAME:\n    image: nginx:1.28\n", { target: "kubernetes" }),
    ).rejects.toThrow(/DNS labels/i);
  });

  it("flags structural and security violations across GitHub Actions, GitLab CI, Azure Pipelines and Ansible validators", async () => {
    const gh = (await run(
      "github-actions-workflow-validator",
      "on: push\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v2\n      - run: echo ${{ github.event.issue.title }}\n",
    )) as { valid: boolean; findings: { message: string }[] };
    expect(gh.findings.some((f) => /obsolete|commit SHA/i.test(f.message))).toBe(true);
    expect(gh.findings.some((f) => /least privileges/i.test(f.message))).toBe(true);
    expect(gh.findings.some((f) => /environment variables/i.test(f.message))).toBe(true);

    const gl = (await run("gitlab-ci-cd-validator", "stages: [build]\ntest:\n  stage: deploy\n  script: [echo ok]\n")) as {
      valid: boolean;
      findings: { message: string }[];
    };
    expect(gl.valid).toBe(false);
    expect(gl.findings.some((f) => /Stage was not declared/i.test(f.message))).toBe(true);

    const az = (await run("azure-pipelines-validator", "stages: [{stage: a}]\njobs: [{job: b}]\n")) as {
      valid: boolean;
      findings: { message: string }[];
    };
    expect(az.valid).toBe(false);
    expect(az.findings.some((f) => /exactly one root layout/i.test(f.message))).toBe(true);

    const ans = (await run("ansible-playbook-validator", "- name: missing hosts\n  tasks:\n    - name: empty\n")) as {
      valid: boolean;
      findings: { message: string }[];
    };
    expect(ans.valid).toBe(false);
    expect(ans.findings.some((f) => /Specify hosts/i.test(f.message))).toBe(true);
  });

  it("flags profile boundaries across Spring Boot, OpenAPI, AsyncAPI and CloudFormation validators", async () => {
    const sb = (await run(
      "spring-boot-yaml-validator",
      "spring:\n  config:\n    activate:\n      on-profile: dev\n  profiles:\n    active: prod\nserver:\n  port: 99999\n",
    )) as { valid: boolean; findings: { message: string }[] };
    expect(sb.valid).toBe(false);
    expect(sb.findings.some((f) => /spring\.profiles\.active/i.test(f.message))).toBe(true);
    expect(sb.findings.some((f) => /65535/i.test(f.message))).toBe(true);

    const oas = (await run(
      "openapi-yaml-validator",
      "openapi: 2.0\ninfo:\n  title: Old\n  version: '1'\npaths:\n  /items/{id}:\n    get:\n      responses:\n        '200':\n          $ref: https://example.invalid/r.yaml\n",
    )) as { valid: boolean; findings: { message: string }[] };
    expect(oas.valid).toBe(false);
    expect(oas.findings.some((f) => /3\.0\.x or 3\.1\.x/i.test(f.message))).toBe(true);
    expect(oas.findings.some((f) => /External references/i.test(f.message))).toBe(true);
    expect(oas.findings.some((f) => /required path parameter id/i.test(f.message))).toBe(true);

    const asyncApi = (await run(
      "asyncapi-yaml-validator",
      "asyncapi: 3.0.0\ninfo:\n  title: Events\n  version: '1'\noperations:\n  bad:\n    action: publish\n    channel:\n      $ref: '#/channels/missing'\n",
    )) as { valid: boolean; findings: { message: string }[] };
    expect(asyncApi.valid).toBe(false);
    expect(asyncApi.findings.some((f) => /send or receive/i.test(f.message))).toBe(true);

    const cfn = (await run(
      "cloudformation-template-validator",
      "Resources:\n  Fn:\n    Type: AWS::Lambda::Function\n    Properties: {}\n  Other:\n    Type: AWS::RDS::DBInstance\n    Properties: {}\n",
    )) as { valid: boolean; findings: { severity: string; message: string }[] };
    expect(cfn.valid).toBe(false);
    expect(cfn.findings.some((f) => /outside the local property profile/i.test(f.message))).toBe(true);
    expect(cfn.findings.some((f) => f.severity === "error")).toBe(true);
  });
});
