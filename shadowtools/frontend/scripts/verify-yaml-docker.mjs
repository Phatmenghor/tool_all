/* Optional local-image verification for generated YAML and compiled model examples. */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const entry = (key, label, image, command, ...fixtures) => ({
  label,
  image: process.env[`YAML_VERIFY_${key}_IMAGE`] || image,
  command,
  fixtures,
});
const text = (slug, file) => ({ slug, file });
const fixtures = [
  text("docker-compose-generator", "compose.yaml"),
  text("github-actions-workflow-generator", "workflow.yaml"),
  text("ansible-playbook-generator", "playbook.yaml"),
  text("helm-values-generator", "chart/values.yaml"),
  text("prometheus-config-generator", "prometheus.yaml"),
  text("alertmanager-config-generator", "alertmanager.yaml"),
  text("openapi-yaml-generator", "openapi.yaml"),
  text("asyncapi-yaml-generator", "asyncapi.yaml"),
  text("cloudformation-template-generator", "cloudformation.yaml"),
  text("yaml-to-java", "Model.java"),
  text("yaml-to-typescript", "model.ts"),
  text("yaml-to-python", "model.py"),
  text("yaml-to-c-sharp", "Model.cs"),
  text("yaml-to-kotlin", "Model.kt"),
  text("yaml-to-go", "model.go"),
  text("yaml-to-php", "Model.php"),
];

const resources = [
  "deployment",
  "service",
  "configmap",
  "secret",
  "ingress",
  "namespace",
  "statefulset",
  "daemonset",
  "job",
  "cronjob",
  "persistentvolume",
  "persistentvolumeclaim",
  "hpa",
  "networkpolicy",
  "rbac",
].map((kind) => text(`kubernetes-${kind}-generator`, `kubernetes/${kind}.yaml`));

const checks = [
  entry(
    "YAMLLINT",
    "yamllint",
    "cytopia/yamllint:latest",
    ["yamllint", "-d", "{rules: {syntax: enable, key-duplicates: enable}}"],
    "compose.yaml",
    "workflow.yaml",
    "playbook.yaml",
    "openapi.yaml",
    "asyncapi.yaml",
    "prometheus.yaml",
    "alertmanager.yaml",
  ),
  entry(
    "KUBECONFORM",
    "kubeconform Kubernetes 1.34",
    "ghcr.io/yannh/kubeconform:v0.7.0",
    [
      "kubeconform",
      "-strict",
      "-summary",
      "-kubernetes-version",
      "1.34.0",
      "-schema-location",
      "/schemas/{{.NormalizedKubernetesVersion}}-standalone{{.StrictSuffix}}/{{.ResourceKind}}{{.KindSuffix}}.json",
    ],
    "kubernetes",
  ),
  entry("COMPOSE", "docker compose config", "docker:cli", ["docker", "compose", "-f", "compose.yaml", "config", "--quiet"]),
  entry("ACTIONLINT", "actionlint", "rhysd/actionlint:1.7.7", ["actionlint", "workflow.yaml"]),
  entry("ANSIBLE", "Ansible syntax", "cytopia/ansible:latest", ["ansible-playbook", "-i", "localhost,", "--syntax-check"], "playbook.yaml"),
  entry("HELM", "Helm lint and template", "alpine/helm:3.17.3", [
    "sh",
    "-ec",
    "helm lint chart && helm template yaml-tools chart >/tmp/chart.yaml",
  ]),
  entry("PROMETHEUS", "promtool", "prom/prometheus:v3.5.0", ["/bin/promtool", "check", "config", "prometheus.yaml"]),
  entry("ALERTMANAGER", "amtool", "prom/alertmanager:v0.28.1", ["/bin/amtool", "check-config", "alertmanager.yaml"]),
  entry("OPENAPI", "OpenAPI validator", "pythonopenapi/openapi-spec-validator:latest", [
    "python",
    "-m",
    "openapi_spec_validator",
    "openapi.yaml",
  ]),
  entry("ASYNCAPI", "AsyncAPI validator", "asyncapi/cli:latest", ["asyncapi", "validate", "asyncapi.yaml"]),
  entry("CLOUDFORMATION", "cfn-lint", "ghcr.io/aws-cloudformation/cfn-lint:latest", ["cfn-lint", "cloudformation.yaml"]),
  entry("JAVA", "Java compilation", "eclipse-temurin:25-jdk", ["sh", "-ec", "javac -d /tmp ./*.java"]),
  entry("NODE", "TypeScript compilation", "node:24-alpine", ["node", "/typescript/bin/tsc", "--strict", "--noEmit", "model.ts"]),
  entry("PYTHON", "Python compilation", "python:3.13-alpine", [
    "python",
    "-X",
    "pycache_prefix=/tmp/pycache",
    "-m",
    "py_compile",
    "model.py",
  ]),
  entry("DOTNET", "C# compilation", "mcr.microsoft.com/dotnet/sdk:8.0", [
    "sh",
    "-ec",
    'set -- /usr/share/dotnet/sdk/*/Roslyn/bincore/csc.dll; csc="$1"; set -- /usr/share/dotnet/packs/Microsoft.NETCore.App.Ref/*/ref/net*; ref="$1"; dotnet "$csc" -nologo -nostdlib -target:library -out:/tmp/Model.dll -reference:"$ref"/System.Runtime.dll -reference:"$ref"/System.Collections.dll -reference:"$ref"/System.Text.Json.dll Model.cs',
  ]),
  entry("KOTLIN", "Kotlin compilation", "zenika/kotlin:latest", ["kotlinc", "Model.kt", "-d", "/tmp/model.jar"]),
  entry("GO", "Go compilation", "golang:1.24", ["go", "tool", "compile", "-o", "/tmp/model.o", "model.go"]),
  entry("PHP", "PHP syntax", "php:8.3-cli", ["php", "-n", "-l", "Model.php"]),
];

const run = (args) => spawnSync("docker", args, { encoding: "utf8", timeout: 120_000 });
const count = (passed, failed, skipped) => console.log(`Docker checks: ${passed} passed, ${failed} failed, ${skipped} skipped`);

export function runYamlDocker(outputs) {
  const daemon = run(["info", "--format", "{{.ServerVersion}}"]);
  if (daemon.status !== 0) {
    const reason = daemon.error?.message || daemon.stderr.trim() || "daemon unavailable";
    for (const { label } of checks) console.log(`SKIP ${label}: ${reason}`);
    count(0, 0, checks.length);
    return 0;
  }
  const backupsDir = fileURLToPath(new URL("../../../backups", import.meta.url));
  mkdirSync(backupsDir, { recursive: true });
  const root = mkdtempSync(join(backupsDir, "yaml-docker-"));
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  try {
    for (const index of [0, 1]) {
      const dir = join(root, String(index));
      mkdirSync(join(dir, "chart/templates"), { recursive: true });
      mkdirSync(join(dir, "kubernetes"), { recursive: true });
      for (const { slug, file } of [...fixtures, ...resources]) {
        const result = outputs.get(slug)[index];
        const filename = file === "Model.java" ? result.match(/^public class (\w+)/m)[1] + ".java" : file;
        writeFileSync(join(dir, filename), result);
      }
      writeFileSync(join(dir, "chart/Chart.yaml"), "apiVersion: v2\nname: verification\nversion: 0.1.0\n");
      writeFileSync(
        join(dir, "chart/templates/config.yaml"),
        "apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: {{ .Release.Name }}\ndata:\n  values: |\n{{ .Values | toYaml | indent 4 }}\n",
      );
    }
    for (const { label, image, command, fixtures } of checks) {
      const available = run(["image", "inspect", "--format", "{{.Id}}", image]);
      if (available.status !== 0) {
        console.log(`SKIP ${label}: local image ${image} is unavailable`);
        skipped++;
        continue;
      }
      const mounts = [];
      if (label.startsWith("kubeconform")) {
        const schemaDir = process.env.YAML_VERIFY_K8S_SCHEMAS;
        if (!schemaDir || !existsSync(schemaDir)) {
          console.log("SKIP kubeconform: YAML_VERIFY_K8S_SCHEMAS must point to a local Kubernetes schemas directory");
          skipped++;
          continue;
        }
        mounts.push("--volume", `${resolve(schemaDir)}:/schemas:ro`);
      }
      if (label === "TypeScript compilation") {
        const typescript = fileURLToPath(new URL("../node_modules/typescript", import.meta.url));
        mounts.push("--volume", `${typescript}:/typescript:ro`);
      }
      const [executable, ...args] = command;
      for (const index of [0, 1]) {
        const result = run([
          "run",
          "--rm",
          "--pull=never",
          "--network=none",
          "--volume",
          `${join(root, String(index))}:/fixtures:ro`,
          ...mounts,
          "--workdir",
          "/fixtures",
          "--entrypoint",
          executable,
          available.stdout.trim(),
          ...args,
          ...fixtures,
        ]);
        if (result.status === 0) {
          passed++;
          console.log(`PASS ${label} example ${index + 1}`);
        } else {
          failed++;
          console.error(
            `FAIL ${label} example ${index + 1}: ${result.error?.message || result.stderr.trim() || result.stdout.trim() || result.status}`,
          );
        }
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  count(passed, failed, skipped);
  return failed;
}
