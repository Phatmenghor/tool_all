/* Normative links and verification commands used in the YAML guides. */
import { both } from "./content";
import type { DocLink } from "../types";

const link = (label: string, url: string): DocLink => ({ label: both(label, `ឯកសារផ្លូវការ ${label}`), url });
export const yamlStandard = link("YAML 1.2.2", "https://yaml.org/spec/1.2.2/");
export const legacyYaml = link("YAML 1.1", "https://yaml.org/spec/1.1/");
const schema = link("JSON Schema 2020-12", "https://json-schema.org/draft/2020-12");
const json = link("JSON RFC 8259", "https://www.rfc-editor.org/rfc/rfc8259");
const xml = link("XML 1.0", "https://www.w3.org/TR/xml/");
const toml = link("TOML 1.0", "https://toml.io/en/v1.0.0");
const csv = link("CSV RFC 4180", "https://www.rfc-editor.org/rfc/rfc4180");
const excel = link("Office Open XML ECMA-376", "https://ecma-international.org/publications-and-standards/standards/ecma-376/");
const github = link("GitHub Actions", "https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax");

const profiles: readonly [RegExp, DocLink, string?][] = [
  [
    /^docker-compose-/,
    link("Compose Specification", "https://docs.docker.com/reference/compose-file/"),
    "docker compose -f compose.yaml config",
  ],
  [
    /^kubernetes-/,
    link("Kubernetes API v1.34", "https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.34/"),
    "kubectl apply --dry-run=client -f manifest.yaml",
  ],
  [/^helm-/, link("Helm chart values", "https://helm.sh/docs/topics/charts/"), "helm template ./chart -f values.yaml"],
  [/^kustomize-/, link("Kustomize", "https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/"), "kubectl kustomize ."],
  [/^github-actions-|^ci-cd-yaml-reference$/, github, "actionlint .github/workflows/ci.yaml"],
  [/^gitlab-/, link("GitLab CI/CD", "https://docs.gitlab.com/ci/yaml/")],
  [/^azure-/, link("Azure Pipelines YAML", "https://learn.microsoft.com/en-us/azure/devops/pipelines/yaml-schema/")],
  [
    /^bitbucket-/,
    link("Bitbucket Pipelines", "https://support.atlassian.com/bitbucket-cloud/docs/bitbucket-pipelines-configuration-reference/"),
  ],
  [/^circleci-/, link("CircleCI configuration", "https://circleci.com/docs/configuration-reference/"), "circleci config validate"],
  [
    /^ansible-playbook-/,
    link("Ansible playbooks", "https://docs.ansible.com/ansible/latest/playbook_guide/playbooks_intro.html"),
    "ansible-playbook --syntax-check playbook.yaml",
  ],
  [
    /^ansible-inventory-/,
    link("Ansible inventory", "https://docs.ansible.com/ansible/latest/inventory_guide/intro_inventory.html"),
    "ansible-inventory -i inventory.yaml --list",
  ],
  [/^argo-cd-/, link("Argo CD Application", "https://argo-cd.readthedocs.io/en/stable/user-guide/application-specification/")],
  [/^tekton-/, link("Tekton Pipeline", "https://tekton.dev/docs/pipelines/pipelines/")],
  [
    /^prometheus-/,
    link("Prometheus configuration", "https://prometheus.io/docs/prometheus/latest/configuration/configuration/"),
    "promtool check config prometheus.yaml",
  ],
  [
    /^alertmanager-/,
    link("Alertmanager configuration", "https://prometheus.io/docs/alerting/latest/configuration/"),
    "amtool check-config alertmanager.yaml",
  ],
  [
    /^spring-boot-/,
    link("Spring Boot external configuration", "https://docs.spring.io/spring-boot/reference/features/external-config.html"),
  ],
  [/^openapi-|^swagger-/, link("OpenAPI 3.1", "https://spec.openapis.org/oas/v3.1.1.html")],
  [/^asyncapi-/, link("AsyncAPI 3.0", "https://www.asyncapi.com/docs/reference/specification/v3.0.0")],
  [/^traefik-/, link("Traefik routing", "https://doc.traefik.io/traefik/reference/routing-configuration/other-providers/file/")],
  [/^haproxy-/, link("HAProxy Data Plane API", "https://www.haproxy.com/documentation/haproxy-data-plane-api/")],
  [
    /^cloudformation-/,
    link("AWS CloudFormation template reference", "https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/template-reference.html"),
    "cfn-lint template.yaml",
  ],
  [/yaml-schema-|yaml-sample-data-generator/, schema],
  [/-(?:to-json|json-to-yaml)$|^json-to-yaml$/, json],
  [/yaml-to-xml|xml-to-yaml/, xml],
  [/toml/, toml],
  [/csv/, csv],
  [/excel/, excel],
  [/properties/, link("Java Properties", "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Properties.html")],
  [/env-to-yaml|yaml-to-env/, link("dotenv file syntax", "https://nodejs.org/api/environment_variables.html#dotenv")],
  [/yaml-to-sql/, link("PostgreSQL INSERT", "https://www.postgresql.org/docs/current/sql-insert.html")],
  [/yaml-to-markdown/, link("GitHub Flavored Markdown", "https://github.github.com/gfm/")],
  [/yaml-to-java$/, link("Java language specification", "https://docs.oracle.com/javase/specs/"), "javac YamlModel.java"],
  [/yaml-to-typescript/, link("TypeScript", "https://www.typescriptlang.org/docs/"), "npx tsc --noEmit model.ts"],
  [/yaml-to-python/, link("Python 3", "https://docs.python.org/3/"), "python3 -m py_compile model.py"],
  [/yaml-to-c-sharp/, link("C#", "https://learn.microsoft.com/en-us/dotnet/csharp/"), "dotnet build"],
  [/yaml-to-kotlin/, link("Kotlin", "https://kotlinlang.org/docs/home.html"), "kotlinc Model.kt -d model.jar"],
  [/yaml-to-go/, link("Go language specification", "https://go.dev/ref/spec"), "go test model.go"],
  [/yaml-to-php/, link("PHP manual", "https://www.php.net/manual/en/"), "php -l model.php"],
];

export function yamlStandardFor(slug: string) {
  return profiles.find(([pattern]) => pattern.test(slug));
}
