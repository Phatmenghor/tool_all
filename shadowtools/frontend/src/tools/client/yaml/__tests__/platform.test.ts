/* Execution, interoperability and hostile-input checks for configuration tools. */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { yamlValues } from "../core";
import { platformTools } from "../tools/platform";
import { inspectGithub } from "../tools/platform/ci";
import { inspectKubernetes } from "../tools/platform/kubernetes";
import { advancedPlatformSamples, platformSamples } from "../tools/platform/samples";
import { list, map } from "../tools/platform/shared";

async function run(slug: string, text = "", options: Record<string, unknown> = {}) {
  return platformTools[slug].run({ text, options });
}

describe("YAML configuration tools", () => {
  it.each(Object.keys(platformTools))("%s executes its supported example", async (slug) => {
    const sample = platformSamples[slug];
    const output = await run(slug, sample?.source, sample?.options);
    if (output instanceof TextOut) {
      expect(output.text.trim()).not.toBe("");
      if (output.mime === "application/yaml") {
        const values = yamlValues(output.text);
        expect(values.length).toBeGreaterThan(0);
        if (slug.startsWith("kubernetes-")) expect(inspectKubernetes(values[0]).filter(({ severity }) => severity === "error")).toEqual([]);
      }
    } else {
      expect(output).toHaveProperty("valid", true);
    }
  });

  it.each(Object.entries(advancedPlatformSamples))("%s executes its advanced example", async (slug, sample) => {
    const output = await run(slug, sample.source, sample.options);
    if (output instanceof TextOut)
      expect(output.mime === "application/yaml" ? yamlValues(output.text).length : output.text.length).toBeGreaterThan(0);
    else expect(output).toHaveProperty("valid", true);
  });

  it.each([
    ["github-actions-workflow-generator", "github-actions-workflow-validator"],
    ["gitlab-ci-cd-generator", "gitlab-ci-cd-validator"],
    ["azure-pipelines-generator", "azure-pipelines-validator"],
    ["ansible-playbook-generator", "ansible-playbook-validator"],
    ["docker-compose-generator", "docker-compose-validator"],
    ["helm-values-generator", "helm-values-validator"],
    ["spring-boot-yaml-generator", "spring-boot-yaml-validator"],
    ["spring-boot-profile-generator", "spring-boot-yaml-validator"],
    ["openapi-yaml-generator", "openapi-yaml-validator"],
    ["asyncapi-yaml-generator", "asyncapi-yaml-validator"],
    ["cloudformation-template-generator", "cloudformation-template-validator"],
  ])("%s round-trips through %s", async (generator, validator) => {
    const output = (await run(generator, platformSamples[generator]?.source)) as TextOut;
    expect(await run(validator, output.text)).toHaveProperty("valid", true);
  });

  it("maps application send to the AsyncAPI 2 consumer-facing subscribe operation", async () => {
    const output = (await run("asyncapi-yaml-generator", "", { specVersion: "2.6.0", direction: "send" })) as TextOut;
    const root = map(yamlValues(output.text)[0]);
    expect(map(map(root.channels).events)).toHaveProperty("subscribe");
  });

  it("keeps YAML-looking user text in a single scalar", async () => {
    const hostile = "demo\n---\nkind: Secret\n- &a !Ref '*a' # injected";
    for (const [slug, name] of [
      ["openapi-yaml-generator", "title"],
      ["github-actions-workflow-generator", "branch"],
      ["spring-boot-yaml-generator", "applicationName"],
    ]) {
      const result = await run(slug, "", { [name]: hostile });
      expect(result).toBeInstanceOf(TextOut);
      const docs = yamlValues((result as TextOut).text);
      expect(docs).toHaveLength(1);
      expect(JSON.stringify(docs[0])).toContain(JSON.stringify(hostile));
    }
  });

  it("escapes Compose interpolation in generated literal environment variables", async () => {
    const output = (await run("docker-compose-generator", "", { environment: "VALUE: '${DO_NOT_EXPAND}'" })) as TextOut;
    expect(output.text).toContain("$${DO_NOT_EXPAND}");
  });

  it("encodes Unicode Secret data and carries a warning", async () => {
    const output = (await run("kubernetes-secret-generator", "", { data: "token: 'ខ្មែរ'", secretEncoding: "base64" })) as TextOut;
    const root = map(yamlValues(output.text)[0]);
    const binary = atob(String(map(root.data).token));
    expect(new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)))).toBe("ខ្មែរ");
    expect(output.meta.notes).toBeDefined();
  });

  it("finds Kubernetes API, selector and privilege errors", () => {
    const results = inspectKubernetes({
      apiVersion: "extensions/v1beta1",
      kind: "Deployment",
      metadata: { name: "web" },
      spec: {
        selector: { matchLabels: { app: "web" } },
        template: {
          metadata: { labels: { app: "wrong" } },
          spec: { containers: [{ name: "web", image: "nginx:latest", securityContext: { privileged: true } }] },
        },
      },
    });
    expect(results.map((result) => result.path)).toEqual(
      expect.arrayContaining(["/apiVersion", "/spec/selector", "/spec/template/spec/containers/0/securityContext"]),
    );
  });

  it("reports cyclic and unresolved GitHub workflow dependencies", () => {
    const jobs = { first: { needs: ["second", "missing"] }, second: { needs: "first" } };
    const findings = inspectGithub({ on: "push", jobs });
    expect(findings.some(({ message }) => message.includes("Cyclic"))).toBe(true);
    expect(findings.some(({ message }) => message.includes("Unknown dependency"))).toBe(true);
  });

  it("checks Helm values against a user schema and leaves external references inaccessible", async () => {
    const report = await run("helm-values-validator", "replicaCount: 0", { schema: '{"properties":{"replicaCount":{"minimum":1}}}' });
    expect(report).toHaveProperty("valid", false);
    await expect(
      run("helm-values-validator", "replicaCount: 1", { schema: '{"$ref":"https://example.com/schema.json"}' }),
    ).rejects.toThrow();
  });

  it("keeps CloudFormation intrinsic tags in generated template resources", async () => {
    const output = (await run(
      "cloudformation-template-generator",
      advancedPlatformSamples["cloudformation-template-generator"].source,
    )) as TextOut;
    expect(output.text).toContain("!Sub");
  });

  it("converts Compose and Kubernetes without changing exposed container ports", async () => {
    const source = platformSamples["docker-compose-converter"].source;
    const kube = (await run("docker-compose-converter", source, { target: "kubernetes" })) as TextOut;
    const docs = yamlValues(kube.text);
    expect(docs).toHaveLength(2);
    expect(map(docs[1]).kind).toBe("Service");
    const compose = (await run("docker-compose-converter", kube.text, { target: "compose" })) as TextOut;
    expect(list(map(map(map(yamlValues(compose.text)[0]).services).web).expose)).toEqual([8080]);
  });
});
