/* Layouts, profile notices and syntax modes for the shared YAML workspace. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { YAML_PROFILE_DOCS } from "@/tools/docs/yaml/profiles";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { excelYamlInput } from "./excel-input";
import { yamlProfileNotice } from "./profile-notice";
import { YamlResult } from "./results";

const formatLanguages: Record<string, CodeLanguage> = {
  json: "json",
  xml: "html",
  csv: "csv",
  sql: "sql",
  typescript: "typescript",
  markdown: "markdown",
  yaml: "yaml",
  java: "code",
  kotlin: "code",
  python: "code",
  "c-sharp": "code",
  go: "code",
  php: "code",
};

const textInputs = new Set(["yaml-escape", "yaml-sample-data-generator"]);
const textOutputs = new Set(["yaml-diff-checker", "yaml-unescape"]);
const references = new Set(["yaml-1-1-and-1-2-comparison"]);
const formGenerators = new Set([
  "docker-compose-generator",
  "kubernetes-deployment-generator",
  "kubernetes-service-generator",
  "kubernetes-configmap-generator",
  "kubernetes-secret-generator",
  "kubernetes-ingress-generator",
  "kubernetes-namespace-generator",
  "kubernetes-statefulset-generator",
  "kubernetes-daemonset-generator",
  "kubernetes-job-generator",
  "kubernetes-cronjob-generator",
  "kubernetes-persistentvolume-generator",
  "kubernetes-persistentvolumeclaim-generator",
  "kubernetes-hpa-generator",
  "kubernetes-networkpolicy-generator",
  "kubernetes-rbac-generator",
  "helm-values-generator",
  "kustomize-config-generator",
  "github-actions-workflow-generator",
  "gitlab-ci-cd-generator",
  "azure-pipelines-generator",
  "bitbucket-pipelines-generator",
  "circleci-config-generator",
  "ansible-playbook-generator",
  "ansible-inventory-generator",
  "argo-cd-application-generator",
  "tekton-pipeline-generator",
  "prometheus-config-generator",
  "alertmanager-config-generator",
  "spring-boot-yaml-generator",
  "spring-boot-profile-generator",
  "openapi-yaml-generator",
  "asyncapi-yaml-generator",
  "traefik-config-generator",
  "haproxy-data-plane-api-config-generator",
]);

for (const slug of [...CLIENT_CATEGORY_SLUGS["yaml-tools"], "yaml-to-json", "json-to-yaml", "yaml-to-xml", "xml-to-yaml"]) {
  const conversion = /^(yaml-to-(.+)|(.+)-to-yaml)$/.exec(slug);
  const reference = slug.endsWith("-reference") || references.has(slug);
  const formGenerator = formGenerators.has(slug);
  const inputLanguage = conversion ? (formatLanguages[conversion[3] ?? "yaml"] ?? "text") : textInputs.has(slug) ? "text" : "yaml";
  const outputLanguage = conversion
    ? (formatLanguages[conversion[2] ?? "yaml"] ?? "text")
    : textOutputs.has(slug) || reference
      ? "text"
      : "yaml";
  registerToolScreen(slug, {
    layout: slug === "excel-to-yaml" ? "file-batch" : reference || formGenerator ? "form-result" : "editor-output",
    ...(formGenerator ? { formFields: "all" as const } : {}),
    inputLanguage,
    outputLanguage,
    live: false,
    panels: {
      ...(slug === "excel-to-yaml" ? { input: excelYamlInput } : {}),
      output: YamlResult,
      ...(YAML_PROFILE_DOCS[slug] ? { inputNotice: yamlProfileNotice } : {}),
    },
  });
}
