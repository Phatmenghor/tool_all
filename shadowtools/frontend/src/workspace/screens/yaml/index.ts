/* Layouts, profile notices and syntax modes for the shared YAML workspace. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { excelYamlInput } from "./excel-input";
import { YamlEditorLayout, YamlFileLayout, YamlFormLayout } from "./panels";
import { YamlResult } from "./results";

const formatLanguages: Record<string, CodeLanguage> = {
  json: "json",
  xml: "html",
  csv: "csv",
  toml: "code",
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

const textInputs = new Set(["yaml-escape", "spring-boot-properties-converter"]);
const textOutputs = new Set(["yaml-diff-checker", "yaml-unescape"]);
const references = new Set(["yaml-1-1-and-1-2-comparison"]);
const primaryOptions = [
  "path",
  "equals",
  "descending",
  "anchor",
  "operation",
  "strategy",
  "key",
  "style",
  "keep",
  "target",
  "delimiter",
  "search",
  "replacement",
  "environment",
  "table",
  "rootName",
  "sheet",
  "header",
];
const extraInlineOptions: Record<string, string[]> = {
  "yaml-indentation-fixer": ["indent"],
  "docker-compose-analyzer": ["interpolate"],
};
const schemaEditors = new Set(["yaml-schema-validator", "helm-values-validator"]);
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

// Linked JSON/YAML and XML/YAML converters keep their registrations in json-developer.ts and xml/index.ts.
for (const slug of CLIENT_CATEGORY_SLUGS["yaml-tools"]) {
  const conversion = /^(yaml-to-(.+)|(.+)-to-yaml)$/.exec(slug);
  const reference = slug.endsWith("-reference") || references.has(slug);
  const formGenerator = formGenerators.has(slug);
  const fileInput = slug === "excel-to-yaml";
  const form = reference || formGenerator;
  const inputLanguage = conversion
    ? (formatLanguages[conversion[3] ?? "yaml"] ?? "text")
    : slug === "yaml-sample-data-generator"
      ? "json"
      : textInputs.has(slug)
        ? "text"
        : "yaml";
  const outputLanguage = conversion
    ? (formatLanguages[conversion[2] ?? "yaml"] ?? "text")
    : slug === "yaml-schema-generator" || reference
      ? "json"
      : textOutputs.has(slug)
        ? "text"
        : "yaml";
  const inlineOptions = extraInlineOptions[slug] ? [...primaryOptions, ...extraInlineOptions[slug]] : primaryOptions;
  registerToolScreen(slug, {
    layout: fileInput ? "file-batch" : form ? "form-result" : "editor-output",
    Layout: fileInput ? YamlFileLayout : form ? YamlFormLayout : YamlEditorLayout,
    ...(formGenerator ? { formFields: "all" as const } : {}),
    ...(!form ? { inlineOptions } : {}),
    ...(schemaEditors.has(slug) ? { fieldLanguages: { schema: "json" } as const } : {}),
    inputLanguage,
    outputLanguage,
    live: false,
    regenerate: false,
    panels: {
      ...(fileInput ? { input: excelYamlInput } : {}),
      output: YamlResult,
    },
  });
}
