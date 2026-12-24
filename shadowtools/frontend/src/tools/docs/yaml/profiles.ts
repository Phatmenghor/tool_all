/* Bilingual implementation profiles shared by the YAML workspace and guides. */
import type { DocText } from "../types";

export interface YamlProfileDoc {
  supported: DocText;
  unsupported: DocText;
}

const yamlPath: YamlProfileDoc = {
  supported: {
    en: 'Evaluates a non-evaluating JSONPath/yq path subset against the YAML AST: root $ or ., dot identifiers (.key), JSON-quoted bracket keys (["a.b"]), zero-based array indices ([0]), and wildcards (.* or [*]) up to 64 steps.',
    kh: 'វាយតម្លៃទម្រង់ផ្លូវ JSONPath/yq ដែលមិនដំណើរការកូដលើ YAML AST៖ ឫស $ ឬ ., សោតាមចំណុច (.key), សោក្នុងសញ្ញាសម្រង់ (["a.b"]), លេខលំដាប់ចាប់ពីសូន្យ ([0]) និង wildcard (.* ឬ [*]) រហូតដល់ ៦៤ ជំហាន។',
  },
  unsupported: {
    en: "Recursive descent (..), filter predicates ([?(@.x)]), array slices, union indices, arithmetic or script expressions, and arbitrary yq pipes are rejected.",
    kh: "ការស្វែងរកជាន់ជ្រៅ (..), លក្ខខណ្ឌតម្រង ([?(@.x)]), ការកាត់ array, សន្ទស្សន៍ច្រើនរួមគ្នា, កន្សោមគណនា ឬស្គ្រីប និងបំពង់ yq ទូទៅត្រូវបានបដិសេធ។",
  },
};

const localSchema: YamlProfileDoc = {
  supported: {
    en: "Validates JSON-compatible YAML values offline against JSON Schema draft 2020-12 (default), draft-07, and draft 2019-09 with internal fragment references (#/...), up to 25,000 characters, 2,000 nodes, depth 24, and short literal patterns.",
    kh: "ផ្ទៀងផ្ទាត់តម្លៃ YAML ដែលត្រូវនឹង JSON ដោយគ្មានអ៊ីនធឺណិត តាម JSON Schema draft 2020-12 (លំនាំដើម), draft-07 និង draft 2019-09 ជាមួយសេចក្ដីយោងខាងក្នុង (#/...), ទំហំអតិបរមា 25,000 តួអក្សរ, 2,000 ថ្នាំង, ជម្រៅ 24 និងលំនាំអក្សរខ្លី។",
  },
  unsupported: {
    en: "External HTTP or file $ref/$dynamicRef targets, patternProperties, arbitrary regular expressions, custom format validators, and non-JSON YAML types (such as non-string mapping keys or binary tags) are rejected.",
    kh: "សេចក្ដីយោងខាងក្រៅ HTTP ឬឯកសារ ($ref/$dynamicRef), patternProperties, កន្សោមធម្មតាទូទៅ, កម្មវិធីផ្ទៀងផ្ទាត់ទម្រង់ផ្ទាល់ខ្លួន និងប្រភេទ YAML ក្រៅ JSON (ដូចជាសោមិនមែនខ្សែអក្សរ ឬ binary) ត្រូវបានបដិសេធ។",
  },
};

const kubernetes: YamlProfileDoc = {
  supported: {
    en: "Checks a local Kubernetes v1.34 structural and security profile covering Deployment, StatefulSet, DaemonSet, Job, CronJob, Pod, Service, ConfigMap, Secret, Ingress, Namespace, PersistentVolume, PersistentVolumeClaim, HorizontalPodAutoscaler, NetworkPolicy, Role, RoleBinding, and List.",
    kh: "ពិនិត្យទម្រង់រចនាសម្ព័ន្ធ និងសុវត្ថិភាព Kubernetes v1.34 ក្នុងកម្មវិធីរុករក សម្រាប់ Deployment, StatefulSet, DaemonSet, Job, CronJob, Pod, Service, ConfigMap, Secret, Ingress, Namespace, PersistentVolume, PersistentVolumeClaim, HorizontalPodAutoscaler, NetworkPolicy, Role, RoleBinding និង List។",
  },
  unsupported: {
    en: "CustomResourceDefinitions (CRDs), other cluster resource kinds, admission webhooks, OPA/Kyverno policies, and live cluster API version negotiation are outside this profile and unknown kinds fail validation explicitly.",
    kh: "CustomResourceDefinitions (CRDs), ប្រភេទធនធាន cluster ផ្សេងទៀត, admission webhook, គោលការណ៍ OPA/Kyverno និងការផ្ទៀងផ្ទាត់ជាមួយ cluster ផ្ទាល់ស្ថិតក្រៅទម្រង់នេះ ហើយប្រភេទធនធានដែលមិនស្គាល់នឹងរាយការណ៍កំហុសយ៉ាងច្បាស់។",
  },
};

const compose: YamlProfileDoc = {
  supported: {
    en: "Checks the Compose Specification root keys, service keys, dependency targets and conditions, health checks, profiles, variable interpolation syntax, and common container security warnings locally.",
    kh: "ពិនិត្យសោថ្នាក់កំពូល និងសោសេវារបស់ Compose Specification, គោលដៅ និងលក្ខខណ្ឌ depends_on, healthcheck, profiles, វាក្យសម្ពន្ធជំនួសអថេរ និងការព្រមានសុវត្ថិភាពកុងតឺន័រក្នុងកម្មវិធីរុករក។",
  },
  unsupported: {
    en: "Local filesystem build contexts, external env_file loading, Compose include resolution, Swarm deploy constraints, and Docker daemon runtime checks require running docker compose config.",
    kh: "បរិបទ build លើប្រព័ន្ធឯកសារ, ការផ្ទុក env_file ខាងក្រៅ, ការដោះស្រាយ include, លក្ខខណ្ឌ Swarm deploy និងការពិនិត្យ Docker daemon ត្រូវការពាក្យបញ្ជា docker compose config។",
  },
};

const ciProfile = (platform: string, cli: string): YamlProfileDoc => ({
  supported: {
    en: `Checks a local ${platform} structural and semantic rule set including root layout, job/stage/play declarations, dependency cycles, unknown references, and common plaintext-credential or shell-injection risks.`,
    kh: `ពិនិត្យច្បាប់រចនាសម្ព័ន្ធ និងអត្ថន័យក្នុងមូលដ្ឋានសម្រាប់ ${platform} រួមមានប្លង់ថ្នាក់កំពូល ការប្រកាស job/stage/play ភាពពឹងផ្អែកជារង្វង់ សេចក្ដីយោងដែលមិនស្គាល់ និងហានិភ័យព័ត៌មានសម្ងាត់ ឬការចាក់បញ្ចូល shell។`,
  },
  unsupported: {
    en: `Official remote SchemaStore bundles, external include/template expansion, runner-specific plugin schemas, and live expression evaluation are outside this local check; verify final files with ${cli}.`,
    kh: `កញ្ចប់ SchemaStore ផ្លូវការពីចម្ងាយ ការពង្រីក include/template ខាងក្រៅ schema របស់ plugin តាម runner និងការវាយតម្លៃកន្សោមផ្ទាល់ស្ថិតក្រៅការពិនិត្យនេះ; សូមផ្ទៀងផ្ទាត់ឯកសារចុងក្រោយជាមួយ ${cli}។`,
  },
});

/** Profile descriptions indexed by the workspace slug for bounded YAML engines. */
export const YAML_PROFILE_DOCS: Readonly<Partial<Record<string, YamlProfileDoc>>> = {
  "yaml-indentation-fixer": {
    supported: {
      en: "Normalizes valid YAML indentation to the selected width (1–8 spaces) and repairs simple leading tabs on lines outside block scalars when that replacement yields a valid document.",
      kh: "រៀបចំការចូលបន្ទាត់ YAML ដែលត្រឹមត្រូវតាមទទឹងដែលបានជ្រើស (1–8 ដកឃ្លា) និងជួសជុល tab ខាងដើមបន្ទាត់ក្រៅ block scalar នៅពេលការជំនួសនោះបង្កើតឯកសារត្រឹមត្រូវ។",
    },
    unsupported: {
      en: "Ambiguous space-only misalignment, broken block scalar indentation, and unclosed flow brackets are rejected with line and column diagnostics rather than guessed.",
      kh: "ការចូលបន្ទាត់ដកឃ្លាដែលមិនច្បាស់លាស់ ការចូលបន្ទាត់ block scalar ដែលខូច និងសញ្ញាវង់ក្រចក flow ដែលមិនបិទ ត្រូវបានបដិសេធដោយបង្ហាញបន្ទាត់ និងជួរឈរ ជំនួសឱ្យការស្មាន។",
    },
  },
  "yaml-schema-validator": localSchema,
  "yaml-sample-data-generator": {
    supported: {
      en:
        localSchema.supported.en +
        " Generates YAML from defaults, examples, enums, types, and basic numeric/array bounds, then validates the generated output before returning it.",
      kh: localSchema.supported.kh + " បង្កើត YAML ពី default, example, enum, type និងដែនកំណត់លេខ/array មូលដ្ឋាន រួចផ្ទៀងផ្ទាត់លទ្ធផលមុនបង្ហាញ។",
    },
    unsupported: {
      en:
        localSchema.unsupported.en +
        " Complex allOf/oneOf/not constraint solving or custom format synthesis may require providing an explicit example in the schema.",
      kh:
        localSchema.unsupported.kh +
        " ការដោះស្រាយលក្ខខណ្ឌស្មុគស្មាញ allOf/oneOf/not ឬការសំយោគ format ផ្ទាល់ខ្លួនអាចតម្រូវឱ្យបញ្ចូល example ច្បាស់លាស់ក្នុង schema។",
    },
  },
  "yaml-path-tester": yamlPath,
  "yaml-path-generator": yamlPath,
  "yaml-value-extractor": yamlPath,
  "yaml-key-extractor": yamlPath,
  "yaml-node-filter": yamlPath,
  "yaml-node-sorter": yamlPath,
  "yaml-node-remover": yamlPath,
  "yaml-data-transformer": yamlPath,
  "docker-compose-validator": compose,
  "docker-compose-analyzer": compose,
  "docker-compose-converter": {
    supported: {
      en: "Converts between Compose Specification, Compose v2.4, and Kubernetes Deployment + Service manifests for single-container services with prebuilt images, numeric TCP container ports, and literal environment mappings.",
      kh: "បម្លែងរវាង Compose Specification, Compose v2.4 និង Kubernetes Deployment + Service សម្រាប់សេវាកុងតឺន័រតែមួយដែលមាន image ស្រាប់, port TCP ជាលេខ និងអថេរបរិស្ថានជាតម្លៃផ្ទាល់។",
    },
    unsupported: {
      en: "Build contexts, depends_on ordering, volumes, networks, health checks, profiles, UDP/range ports, multi-container Pods, and Ingress/RBAC policies are outside automated conversion and require manual migration.",
      kh: "បរិបទ build, លំដាប់ depends_on, volumes, networks, healthcheck, profiles, port UDP/ជួរលេខ, Pod មានកុងតឺន័រច្រើន និងគោលការណ៍ Ingress/RBAC ស្ថិតក្រៅការបម្លែងស្វ័យប្រវត្តិ និងត្រូវកែសម្រួលដោយដៃ។",
    },
  },
  "kubernetes-manifest-validator": kubernetes,
  "kubernetes-manifest-analyzer": kubernetes,
  "kubernetes-security-analyzer": kubernetes,
  "helm-values-validator": {
    supported: {
      en: "Checks that values.yaml parses as a single YAML mapping and optionally validates it against a local values.schema.json under the bounded offline JSON Schema profile.",
      kh: "ពិនិត្យថា values.yaml ញែកបានជា YAML mapping តែមួយ ហើយអាចផ្ទៀងផ្ទាត់ជាមួយ values.schema.json ក្នុងមូលដ្ឋានតាមទម្រង់ JSON Schema គ្មានអ៊ីនធឺណិតដែលមានដែនកំណត់។",
    },
    unsupported: {
      en: "Go template rendering, Chart.yaml dependencies, subchart value inheritance, and external schema $ref URLs are outside browser checks; run helm lint and helm template locally.",
      kh: "ការបង្ហាញ Go template, ភាពពឹងផ្អែក Chart.yaml, ការទទួលតម្លៃពី subchart និង URL $ref ខាងក្រៅស្ថិតក្រៅការពិនិត្យក្នុងកម្មវិធីរុករក; សូមដំណើរការ helm lint និង helm template។",
    },
  },
  "github-actions-workflow-validator": ciProfile("GitHub Actions workflow", "actionlint"),
  "gitlab-ci-cd-validator": ciProfile("GitLab CI/CD", "GitLab CI Lint"),
  "azure-pipelines-validator": ciProfile("Azure Pipelines", "Azure DevOps pipeline validation"),
  "ansible-playbook-validator": ciProfile("Ansible playbook", "ansible-playbook --syntax-check"),
  "spring-boot-yaml-validator": {
    supported: {
      en: "Checks multi-document Spring Boot application.yaml mappings for server.port bounds or placeholders, spring.config.activate.on-profile usage, and forbidden spring.profiles.active inside profile-activated documents.",
      kh: "ពិនិត្យឯកសារ Spring Boot application.yaml មួយ ឬច្រើន សម្រាប់ជួរ server.port ឬ placeholder, ការប្រើ spring.config.activate.on-profile និងការហាមប្រើ spring.profiles.active ក្នុងឯកសារដែលបើកតាម profile។",
    },
    unsupported: {
      en: "Full Spring Boot configuration-metadata binding across arbitrary third-party starters and live property-source precedence require starting the Spring Boot application.",
      kh: "ការផ្ទៀងផ្ទាត់ metadata ការកំណត់ពេញលេញរបស់ starter ភាគីទីបី និងលំដាប់អាទិភាព property-source ផ្ទាល់ ត្រូវការដំណើរការកម្មវិធី Spring Boot។",
    },
  },
  "openapi-yaml-validator": {
    supported: {
      en: "Checks OpenAPI 3.0.x and 3.1.x root structure, info fields, path item keys, HTTP operations, unique operationIds, required path parameters, response status codes/descriptions, and internal #/ references.",
      kh: "ពិនិត្យរចនាសម្ព័ន្ធថ្នាក់កំពូល OpenAPI 3.0.x និង 3.1.x, វាល info, ផ្លូវ paths, ប្រតិបត្តិការ HTTP, operationId មិនស្ទួន, ប៉ារ៉ាម៉ែត្រផ្លូវចាំបាច់, លេខកូដ/ការពិពណ៌នា response និងសេចក្ដីយោង #/ ខាងក្នុង។",
    },
    unsupported: {
      en: "External $ref URLs or multi-file specs, full JSON Schema draft 2020-12 dialect validation inside component schemas, and vendor x- extensions are not resolved locally.",
      kh: "URL $ref ខាងក្រៅ ឬឯកសារច្រើនផ្នែក, ការផ្ទៀងផ្ទាត់ JSON Schema ពេញលេញក្នុង component schemas និងផ្នែកបន្ថែម x- មិនត្រូវបានដោះស្រាយក្នុងកម្មវិធីរុករកទេ។",
    },
  },
  "swagger-yaml-viewer": {
    supported: {
      en: "Parses a pasted OpenAPI 3.0.x or 3.1.x YAML document offline, validates its local profile, and extracts searchable HTTP operations, parameters, and response codes.",
      kh: "ញែកឯកសារ OpenAPI 3.0.x ឬ 3.1.x YAML ដែលបានបិទភ្ជាប់ដោយគ្មានអ៊ីនធឺណិត ផ្ទៀងផ្ទាត់តាមទម្រង់មូលដ្ឋាន និងស្រង់ប្រតិបត្តិការ HTTP ប៉ារ៉ាម៉ែត្រ និងកូដ response ដែលអាចស្វែងរកបាន។",
    },
    unsupported: {
      en: "Swagger 2.0 documents, remote $ref fetching, OAuth flows, and live Try-It-Out HTTP requests are excluded so no network calls leave the browser.",
      kh: "ឯកសារ Swagger 2.0, ការទាញយក $ref ពីចម្ងាយ, លំហូរ OAuth និងការផ្ញើសំណើ HTTP ផ្ទាល់ត្រូវបានដកចេញ ដើម្បីកុំឱ្យមានការតភ្ជាប់បណ្ដាញចេញពីកម្មវិធីរុករក។",
    },
  },
  "asyncapi-yaml-validator": {
    supported: {
      en: "Checks AsyncAPI 2.x (channels with publish/subscribe messages) and AsyncAPI 3.x (channels plus operations with send/receive action and channel $ref) plus internal #/ reference resolution.",
      kh: "ពិនិត្យ AsyncAPI 2.x (channels ដែលមានសារ publish/subscribe) និង AsyncAPI 3.x (channels និង operations ដែលមានសកម្មភាព send/receive និង channel $ref) ព្រមទាំងការដោះស្រាយសេចក្ដីយោង #/ ខាងក្នុង។",
    },
    unsupported: {
      en: "External $ref targets, protocol-specific binding schemas (Kafka, AMQP, MQTT), and Avro/Protobuf payload schema dialects require the official AsyncAPI CLI.",
      kh: "គោលដៅ $ref ខាងក្រៅ, schema binding តាមពិធីការ (Kafka, AMQP, MQTT) និងទម្រង់ payload Avro/Protobuf ត្រូវការ AsyncAPI CLI ផ្លូវការ។",
    },
  },
  "cloudformation-template-validator": {
    supported: {
      en: "Preserves CloudFormation intrinsic short tags (!Ref, !Sub, !GetAtt, etc.) as AST data, validates logical IDs and resource type syntax, and checks required properties for 10 common AWS resource types (S3, SQS, SNS, DynamoDB, Lambda, IAM Role, EC2 Instance/SecurityGroup, Logs, SSM Parameter).",
      kh: "រក្សា tag intrinsic ខ្លីរបស់ CloudFormation (!Ref, !Sub, !GetAtt ជាដើម) ជាទិន្នន័យ AST, ផ្ទៀងផ្ទាត់លេខសម្គាល់ logical ID និងវាក្យសម្ពន្ធប្រភេទធនធាន និងពិនិត្យលក្ខណៈសម្បត្តិចាំបាច់សម្រាប់ធនធាន AWS ទូទៅ ១០ ប្រភេទ។",
    },
    unsupported: {
      en: "Other AWS/Custom resource schemas, SAM/CDK transform expansion, intrinsic function return-type checking, and account/region quotas are outside this local profile (unknown resource types raise an explicit warning; run cfn-lint for full coverage).",
      kh: "schema ធនធាន AWS/Custom ផ្សេងទៀត, ការពង្រីក SAM/CDK transform, ការពិនិត្យប្រភេទលទ្ធផលអនុគមន៍ intrinsic និងកូតាគណនី/តំបន់ ស្ថិតក្រៅទម្រង់មូលដ្ឋាននេះ (ប្រភេទធនធានផ្សេងនឹងបង្ហាញការព្រមានច្បាស់; ប្រើ cfn-lint សម្រាប់ការពិនិត្យពេញលេញ)។",
    },
  },
};
