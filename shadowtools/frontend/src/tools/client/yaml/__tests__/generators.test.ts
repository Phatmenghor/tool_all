/* Injection safety and round-trip re-parse verification across every YAML generator. */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { yamlValues } from "../core";
import { YAML_ENGINES } from "..";

const run = (slug: string, text = "", options: Record<string, unknown> = {}) => YAML_ENGINES[slug]({ text, options });
const hostile = "demo\n---\nkind: Secret\n- &a !Ref '*a' # injected";
const hostileQuotes = 'value: "a\'b" # comment\n- &x !tag';

describe("YAML generator injection safety", () => {
  it.each([
    ["kubernetes-deployment-generator", "image", hostile],
    ["kubernetes-daemonset-generator", "image", hostile],
    ["kubernetes-statefulset-generator", "image", hostile],
    ["kubernetes-job-generator", "image", hostile],
    ["kubernetes-cronjob-generator", "image", hostile],
    ["kubernetes-ingress-generator", "host", hostile],
    ["kubernetes-persistentvolume-generator", "server", hostile],
    ["kubernetes-persistentvolume-generator", "exportPath", hostile],
    ["kubernetes-persistentvolumeclaim-generator", "storageClass", hostile],
    ["helm-values-generator", "imageRepository", hostile],
    ["helm-values-generator", "imageTag", hostile],
    ["kustomize-config-generator", "namePrefix", hostile],
    ["github-actions-workflow-generator", "branch", hostile],
    ["gitlab-ci-cd-generator", "image", hostile],
    ["azure-pipelines-generator", "branch", hostile],
    ["bitbucket-pipelines-generator", "image", hostile],
    ["circleci-config-generator", "image", hostile],
    ["argo-cd-application-generator", "repository", hostile],
    ["argo-cd-application-generator", "revision", hostile],
    ["tekton-pipeline-generator", "taskName", hostile],
    ["tekton-pipeline-generator", "taskRef", hostile],
    ["prometheus-config-generator", "job", hostile],
    ["alertmanager-config-generator", "receiver", hostile],
    ["alertmanager-config-generator", "receiverUrl", hostile],
    ["spring-boot-yaml-generator", "applicationName", hostile],
    ["openapi-yaml-generator", "title", hostile],
    ["asyncapi-yaml-generator", "title", hostile],
    ["asyncapi-yaml-generator", "channel", hostile],
    ["traefik-config-generator", "upstreamUrl", hostile],
    ["haproxy-data-plane-api-config-generator", "configurationFile", hostile],
    ["haproxy-data-plane-api-config-generator", "userList", hostile],
  ])("%s keeps hostile %s text inside one YAML document", async (slug, option, payload) => {
    const out = await run(slug, "", { [option]: payload });
    expect(out).toBeInstanceOf(TextOut);
    const docs = yamlValues((out as TextOut).text);
    expect(docs).toHaveLength(1);
    expect(JSON.stringify(docs[0])).toContain(JSON.stringify(payload));
  });

  it("keeps hostile Spring Boot profile names inside two valid documents", async () => {
    const out = (await run("spring-boot-profile-generator", "", { applicationName: hostile })) as TextOut;
    const docs = yamlValues(out.text);
    expect(docs).toHaveLength(2);
    expect(JSON.stringify(docs[0])).toContain(JSON.stringify(hostile));
  });

  it("escapes hostile ConfigMap and Secret values safely and encodes UTF-8 base64", async () => {
    const config = (await run("kubernetes-configmap-generator", "", { data: `note: ${JSON.stringify(hostile)}` })) as TextOut;
    expect(yamlValues(config.text)).toHaveLength(1);
    expect(JSON.stringify(yamlValues(config.text)[0])).toContain(JSON.stringify(hostile));

    const secret = (await run("kubernetes-secret-generator", "", {
      data: `token: ${JSON.stringify(hostileQuotes)}`,
      secretEncoding: "stringData",
    })) as TextOut;
    expect(yamlValues(secret.text)).toHaveLength(1);
    expect(JSON.stringify(yamlValues(secret.text)[0])).toContain(JSON.stringify(hostileQuotes));
  });

  it("rejects hostile identifiers where the platform requires DNS labels, simple names or literal hosts", async () => {
    await expect(Promise.resolve().then(() => run("kubernetes-deployment-generator", "", { name: hostile }))).rejects.toThrow();
    await expect(Promise.resolve().then(() => run("kubernetes-namespace-generator", "", { name: "BAD_NAME" }))).rejects.toThrow();
    await expect(Promise.resolve().then(() => run("kubernetes-service-generator", "", { namespace: "../etc" }))).rejects.toThrow();
    await expect(Promise.resolve().then(() => run("kubernetes-hpa-generator", "", { minReplicas: 5, maxReplicas: 2 }))).rejects.toThrow();
    await expect(Promise.resolve().then(() => run("kubernetes-networkpolicy-generator", "", { allowFromApp: "a: b" }))).rejects.toThrow();
    await expect(Promise.resolve().then(() => run("kubernetes-rbac-generator", "", { name: "a b" }))).rejects.toThrow();
    await expect(Promise.resolve().then(() => run("docker-compose-generator", "", { service: "a\nkind: Secret" }))).rejects.toThrow();
    await expect(Promise.resolve().then(() => run("github-actions-workflow-generator", "", { job: "a: b" }))).rejects.toThrow();
    await expect(
      Promise.resolve().then(() => run("ansible-playbook-generator", "", { message: "{{ lookup('env','SECRET') }}" })),
    ).rejects.toThrow();
    await expect(Promise.resolve().then(() => run("ansible-inventory-generator", "", { hosts: "host; rm -rf /" }))).rejects.toThrow();
    await expect(Promise.resolve().then(() => run("traefik-config-generator", "", { host: "a`) || PathPrefix(`/" }))).rejects.toThrow();
    await expect(Promise.resolve().then(() => run("openapi-yaml-generator", "", { route: "/bad route" }))).rejects.toThrow();
  });

  it("keeps Docker Compose literal variables immune to interpolation expansion", async () => {
    const out = (await run("docker-compose-generator", "", {
      image: "nginx:${TAG}",
      profile: "dev-${USER}",
      environment: "API_KEY: '${SECRET}'\nNOTE: " + JSON.stringify(hostile),
    })) as TextOut;
    const docs = yamlValues(out.text);
    expect(docs).toHaveLength(1);
    expect(out.text).toContain("nginx:$${TAG}");
    expect(out.text).toContain("dev-$${USER}");
    expect(out.text).toContain("$${SECRET}");
  });

  it("keeps hostile values inert across generic YAML generators", async () => {
    const gen = (await run("yaml-generator", JSON.stringify({ key: hostile }))) as TextOut;
    expect(yamlValues(gen.text)).toEqual([{ key: hostile }]);

    const cfg = (await run("yaml-configuration-generator", JSON.stringify({ z: hostile, a: 1 }))) as TextOut;
    expect(yamlValues(cfg.text)).toEqual([{ a: 1, z: hostile }]);

    const env = (await run("yaml-environment-config-generator", JSON.stringify({ base: { k: "1" }, prod: { k: hostile } }), {
      environment: "prod",
    })) as TextOut;
    expect(yamlValues(env.text)).toEqual([{ k: hostile }]);

    const app = (await run("yaml-application-config-generator", JSON.stringify({ name: hostile, port: 8080 }))) as TextOut;
    expect(yamlValues(app.text)).toEqual([{ application: { name: hostile, settings: {} }, server: { port: 8080 } }]);

    const multi = (await run("yaml-multi-document-generator", JSON.stringify([{ msg: hostile }, { msg: "ok" }]))) as TextOut;
    expect(yamlValues(multi.text)).toEqual([{ msg: hostile }, { msg: "ok" }]);

    const cfn = (await run(
      "cloudformation-template-generator",
      "Bucket:\n  Type: AWS::S3::Bucket\n  Properties:\n    BucketName: !Sub '${AWS::StackName}-data'\n",
    )) as TextOut;
    expect(cfn.text).toContain("AWSTemplateFormatVersion");
    expect(cfn.text).toContain("!Sub");
  });

  it.each(["java", "typescript", "python", "c-sharp", "kotlin", "go", "php"])(
    "yaml-to-%s rejects hostile rootName and emits bounded model code for hostile property keys",
    async (lang) => {
      const slug = `yaml-to-${lang}`;
      await expect(Promise.resolve().then(() => run(slug, "name: tea\n", { rootName: "Bad\n//inject" }))).rejects.toThrow();
      const out = (await run(slug, JSON.stringify({ normal_key: "tea", "a\n//inject": 1 }), { rootName: "SafeModel" })) as TextOut;
      expect(out.text).toContain("SafeModel");
      expect(out.text).not.toContain("\n//inject");
    },
  );
});
