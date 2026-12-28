/* Concise bilingual labels, help text, placeholders and select labels for all YAML workspace options. */
import type { OptionField } from "@/features/categories";
import enTools from "@/i18n/messages/parts/yaml-tools.en.json";
import khTools from "@/i18n/messages/parts/yaml-tools.kh.json";
import type { ToolShape } from "../../lib/types";

type Bilingual = readonly [en: string, kh: string];

const EN_FIELD_HELP: Record<string, string> = enTools.yamlTools.fields;
const KH_FIELD_HELP: Record<string, string> = khTools.yamlTools.fields;

/** Concise EN + KH labels for every option name declared across the YAML engines. */
export const YAML_FIELD_LABELS: Record<string, Bilingual> = {
  source: ["YAML input", "ទិន្នន័យ YAML"],
  input: ["Input", "ទិន្នន័យបញ្ចូល"],
  version: ["YAML version", "កំណែ YAML"],
  indent: ["Indent spaces", "ចន្លោះចូលបន្ទាត់"],
  sortKeys: ["Sort mapping keys", "តម្រៀបសោ mapping"],
  anchor: ["Anchor name", "ឈ្មោះ anchor"],
  replacement: ["Replacement", "តម្លៃជំនួស"],
  schema: ["JSON Schema", "គ្រោងការណ៍ JSON"],
  path: ["YAML path", "ផ្លូវ YAML"],
  equals: ["Match JSON value", "តម្លៃ JSON សម្រាប់ផ្គូផ្គង"],
  descending: ["Descending order", "លំដាប់ចុះ"],
  search: ["Find text", "ស្វែងរកអត្ថបទ"],
  other: ["Second YAML input", "ទិន្នន័យ YAML ទីពីរ"],
  environment: ["Environment", "បរិស្ថាន"],
  strategy: ["Merge strategy", "វិធីសាស្ត្របញ្ចូល"],
  key: ["Record identifier key", "សោសម្គាល់កំណត់ត្រា"],
  style: ["Path notation", "ទម្រង់ផ្លូវ"],
  keep: ["Duplicate key to keep", "សោស្ទួនដែលត្រូវរក្សា"],
  operation: ["Stream operation", "ប្រតិបត្តិការស្ទ្រីម"],
  delimiter: ["Column delimiter", "សញ្ញាបំបែកជួរឈរ"],
  header: ["Header row", "ជួរដេកក្បាលតារាង"],
  protect: ["Formula protection", "ការពាររូបមន្ត"],
  autoTypes: ["Infer scalar types", "សន្និដ្ឋានប្រភេទតម្លៃ"],
  sheet: ["Worksheet number", "លេខសន្លឹកការងារ"],
  table: ["Table name", "ឈ្មោះតារាង"],
  rootName: ["Root model name", "ឈ្មោះគំរូឫស"],
  allowFromApp: ["Allowed source app label", "Label កម្មវិធីប្រភពដែលអនុញ្ញាត"],
  apiVersion: ["API version", "កំណែ API"],
  applicationName: ["Application name", "ឈ្មោះកម្មវិធី"],
  branch: ["Trigger branch", "សាខាចាប់ផ្ដើម"],
  channel: ["Channel name", "ឈ្មោះឆានែល"],
  configurationFile: ["Configuration file path", "ផ្លូវឯកសារកំណត់"],
  cpuTarget: ["CPU target (%)", "គោលដៅ CPU (%)"],
  data: ["Key-value data (YAML)", "ទិន្នន័យសោ-តម្លៃ (YAML)"],
  direction: ["Operation direction", "ទិសដៅប្រតិបត្តិការ"],
  exportPath: ["NFS export path", "ផ្លូវនាំចេញ NFS"],
  gatherFacts: ["Gather host facts", "ប្រមូលព័ត៌មាន host"],
  group: ["Inventory group", "ក្រុម inventory"],
  healthcheck: ["Include health check", "ដាក់បញ្ចូលការពិនិត្យសុខភាព"],
  host: ["Host name", "ឈ្មោះ host"],
  hosts: ["Inventory hosts", "Host ក្នុង inventory"],
  image: ["Container image", "Image កុងតឺន័រ"],
  imageRepository: ["Image repository", "ឃ្លាំង image"],
  imageTag: ["Image tag", "Tag របស់ image"],
  includeActuator: ["Include Actuator", "ដាក់បញ្ចូល Actuator"],
  ingressClass: ["Ingress class", "ថ្នាក់ Ingress"],
  interpolate: ["Interpolate variables", "ជំនួសអថេរ"],
  interval: ["Interval", "ចន្លោះពេល"],
  job: ["Job name", "ឈ្មោះការងារ (job)"],
  maxReplicas: ["Maximum replicas", "ចំនួន replica អតិបរមា"],
  message: ["Message", "សារ"],
  method: ["HTTP method", "វិធីសាស្ត្រ HTTP"],
  minReplicas: ["Minimum replicas", "ចំនួន replica អប្បបរមា"],
  name: ["Resource name", "ឈ្មោះធនធាន"],
  namePrefix: ["Name prefix", "បុព្វបទឈ្មោះ"],
  namespace: ["Namespace", "Namespace"],
  patches: ["Patches (YAML)", "បំណះ (YAML)"],
  port: ["Port", "ច្រក (port)"],
  profile: ["Profile", "Profile"],
  profilePort: ["Profile port", "ច្រកសម្រាប់ profile"],
  receiver: ["Receiver name", "ឈ្មោះអ្នកទទួល"],
  receiverUrl: ["Webhook URL", "URL របស់ webhook"],
  remoteUser: ["Remote user", "អ្នកប្រើពីចម្ងាយ"],
  replicas: ["Replicas", "ចំនួន replica"],
  repository: ["Repository URL", "URL ឃ្លាំងកូដ"],
  repositoryPath: ["Repository path", "ផ្លូវក្នុងឃ្លាំង"],
  resources: ["Resource paths", "ផ្លូវធនធាន"],
  revision: ["Target revision", "កំណែគោលដៅ"],
  roleResource: ["Kubernetes resource", "ធនធាន Kubernetes"],
  route: ["HTTP route", "ផ្លូវ HTTP"],
  schedule: ["Cron schedule", "កាលវិភាគ cron"],
  secretEncoding: ["Secret encoding", "ការអ៊ិនកូដ Secret"],
  server: ["Server address", "អាសយដ្ឋានម៉ាស៊ីនមេ"],
  service: ["Service name", "ឈ្មោះសេវា"],
  serviceName: ["Headless service name", "ឈ្មោះសេវា headless"],
  serviceType: ["Service type", "ប្រភេទ Service"],
  specVersion: ["Specification version", "កំណែ specification"],
  storage: ["Storage capacity", "ទំហំផ្ទុក"],
  storageClass: ["StorageClass", "StorageClass"],
  target: ["Target format", "ទម្រង់គោលដៅ"],
  targets: ["Scrape targets", "គោលដៅប្រមូលទិន្នន័យ"],
  task: ["Runtime preset", "បរិស្ថានដំណើរការ"],
  taskName: ["Pipeline task name", "ឈ្មោះកិច្ចការ pipeline"],
  taskRef: ["Referenced Task name", "ឈ្មោះ Task ដែលយោង"],
  title: ["API title", "ចំណងជើង API"],
  tls: ["Enable TLS", "បើក TLS"],
  upstreamUrl: ["Upstream URL", "URL ប្រភព (upstream)"],
  userList: ["User list name", "ឈ្មោះបញ្ជីអ្នកប្រើ"],
  recoveryCopy: ["Include recovery copy", "បន្ថែមច្បាប់ចម្លងស្ដារឡើងវិញ"],
};

const SOURCE_LABELS: Record<string, Bilingual> = {
  "csv-to-yaml": ["CSV input", "ទិន្នន័យ CSV"],
  "toml-to-yaml": ["TOML input", "ទិន្នន័យ TOML"],
  "properties-to-yaml": ["Properties input", "ទិន្នន័យ Properties"],
  "env-to-yaml": [".env input", "ទិន្នន័យ .env"],
  "ini-to-yaml": ["INI input", "ទិន្នន័យ INI"],
  "spring-boot-properties-converter": ["YAML or Properties input", "ទិន្នន័យ YAML ឬ Properties"],
  "yaml-sample-data-generator": ["JSON Schema", "គ្រោងការណ៍ JSON"],
  "yaml-escape": ["Text to escape", "អត្ថបទដែលត្រូវដាក់សញ្ញាគេច"],
  "yaml-unescape": ["Escaped YAML string", "ខ្សែអក្សរ YAML ដែលបានគេច"],
  "yaml-diff-checker": ["First YAML input", "ទិន្នន័យ YAML ទីមួយ"],
  "yaml-semantic-comparison": ["First YAML input", "ទិន្នន័យ YAML ទីមួយ"],
  "yaml-merge": ["First YAML input", "ទិន្នន័យ YAML ទីមួយ"],
  "yaml-template-generator": ["YAML template", "ពុម្ព YAML"],
  "helm-values-validator": ["Helm values (YAML)", "តម្លៃ Helm (YAML)"],
  "cloudformation-template-generator": ["Resources YAML", "YAML ធនធាន (Resources)"],
};

const FIELD_PLACEHOLDERS: Record<string, Bilingual> = {
  anchor: ["e.g. base", "ឧ. base"],
  path: ["e.g. $.services[*].name", "ឧ. $.services[*].name"],
  equals: ["e.g. true or 2", "ឧ. true ឬ 2"],
  key: ["e.g. id", "ឧ. id"],
  table: ["e.g. records", "ឧ. records"],
  rootName: ["e.g. YamlModel", "ឧ. YamlModel"],
  schedule: ["e.g. 0 2 * * *", "ឧ. 0 2 * * *"],
  storage: ["e.g. 1Gi", "ឧ. 1Gi"],
  interval: ["e.g. 30s", "ឧ. 30s"],
  route: ["e.g. /health", "ឧ. /health"],
  host: ["e.g. example.com", "ឧ. example.com"],
  upstreamUrl: ["e.g. http://web:8080", "ឧ. http://web:8080"],
  receiverUrl: ["e.g. https://alerts.example.com/notify", "ឧ. https://alerts.example.com/notify"],
  repository: ["e.g. https://github.com/example/platform.git", "ឧ. https://github.com/example/platform.git"],
};

const SELECT_OPTION_LABELS: Record<string, Record<string, Bilingual>> = {
  version: {
    "1.2": ["YAML 1.2 (Core)", "YAML 1.2 (Core)"],
    "1.1": ["YAML 1.1 (Legacy)", "YAML 1.1 (ជំនាន់ចាស់)"],
  },
  strategy: {
    deep: ["Deep merge", "បញ្ចូលតាមជាន់ (deep)"],
    replace: ["Replace", "ជំនួស (replace)"],
    append: ["Append arrays", "បន្ថែម array (append)"],
    "by-key": ["Merge arrays by key", "បញ្ចូល array តាមសោ (by-key)"],
  },
  style: {
    dot: ["Dot ($.a.b)", "ចំណុច ($.a.b)"],
    slash: ["Slash (/a/b)", "សញ្ញាទ្រេត (/a/b)"],
    bracket: ['Bracket ($["a"]["b"])', 'វង់ក្រចកជ្រុង ($["a"]["b"])'],
  },
  keep: {
    first: ["Keep first", "រក្សាសោទីមួយ"],
    last: ["Keep last", "រក្សាសោចុងក្រោយ"],
  },
  operation: {
    join: ["Join streams", "ភ្ជាប់ស្ទ្រីម"],
    validate: ["Validate documents", "ផ្ទៀងផ្ទាត់ឯកសារ"],
    reverse: ["Reverse order", "បញ្ច្រាសលំដាប់"],
  },
  delimiter: {
    comma: ["Comma (,)", "ក្បៀស (,)"],
    semicolon: ["Semicolon (;)", "ក្បៀសលើចំណុច (;)"],
    tab: ["Tab (\\t)", "Tab (\\t)"],
    pipe: ["Pipe (|)", "បំពង់ (|)"],
  },
  environment: {
    dev: ["Development (dev)", "អភិវឌ្ឍន៍ (dev)"],
    stage: ["Staging (stage)", "សាកល្បង (stage)"],
    prod: ["Production (prod)", "ផលិតកម្ម (prod)"],
  },
  profile: {
    dev: ["Development (dev)", "អភិវឌ្ឍន៍ (dev)"],
    stage: ["Staging (stage)", "សាកល្បង (stage)"],
    prod: ["Production (prod)", "ផលិតកម្ម (prod)"],
  },
  direction: {
    send: ["Send", "ផ្ញើ (send)"],
    receive: ["Receive", "ទទួល (receive)"],
  },
  secretEncoding: {
    stringData: ["Plain stringData", "stringData ធម្មតា"],
    base64: ["Base64 data", "data ជា Base64"],
  },
  task: {
    node: ["Node.js", "Node.js"],
    python: ["Python", "Python"],
  },
  target: {
    spec: ["Compose Specification", "Compose Specification"],
    v2: ["Compose v2.4", "Compose v2.4"],
    kubernetes: ["Kubernetes YAML", "Kubernetes YAML"],
    compose: ["Compose (from Kubernetes)", "Compose (ពី Kubernetes)"],
    properties: ["Properties (.properties)", "Properties (.properties)"],
    yaml: ["YAML (.yaml)", "YAML (.yaml)"],
  },
};

function isReferenceSlug(slug: string): boolean {
  return slug.endsWith("-reference") || slug === "yaml-1-1-and-1-2-comparison";
}

function contextOverride(
  slug: string,
  field: OptionField,
): { label?: Bilingual; help?: Bilingual; placeholder?: Bilingual } | null {
  if (field.name === "source" && SOURCE_LABELS[slug]) {
    return { label: SOURCE_LABELS[slug] };
  }
  if (field.name === "other") {
    if (slug === "yaml-template-generator") {
      return {
        label: ["Template variables (YAML)", "អថេរពុម្ព (YAML)"],
        help: [
          "YAML mapping whose keys fill {{name}} placeholders in the template.",
          "Mapping YAML ដែលផ្ដល់តម្លៃសម្រាប់ជំនួស {{name}} ក្នុងពុម្ព។",
        ],
      };
    }
    if (slug === "yaml-multi-document-processor") {
      return {
        label: ["Second YAML stream (optional)", "ស្ទ្រីម YAML ទីពីរ (ជម្រើស)"],
      };
    }
  }
  if (field.name === "replacement") {
    if (slug === "yaml-anchor-and-alias-editor") {
      return { label: ["New anchor name", "ឈ្មោះ anchor ថ្មី"], placeholder: ["e.g. defaultSettings", "ឧ. defaultSettings"] };
    }
    if (slug === "yaml-search-and-replace") {
      return { label: ["Replace with", "ជំនួសដោយ"] };
    }
    if (slug === "yaml-data-transformer") {
      return {
        label: ["Replacement JSON", "តម្លៃ JSON សម្រាប់ជំនួស"],
        placeholder: ['e.g. true or {"a":1}', 'ឧ. true ឬ {"a":1}'],
      };
    }
    if (slug === "yaml-sensitive-data-masking" || slug === "yaml-sanitizer") {
      return { label: ["Mask text", "អត្ថបទបិទបាំង"], placeholder: ["e.g. [REDACTED]", "ឧ. [REDACTED]"] };
    }
  }
  if (field.name === "search") {
    if (isReferenceSlug(slug)) {
      return {
        label: ["Search terms", "ពាក្យស្វែងរក"],
        help: [
          "Filter entries by term, description, or example. Leave blank to show all.",
          "ត្រងធាតុតាមពាក្យ ការពណ៌នា ឬឧទាហរណ៍។ ទុកទទេដើម្បីបង្ហាញទាំងអស់។",
        ],
        placeholder: ["e.g. anchors", "ឧ. anchors"],
      };
    }
    if (slug === "swagger-yaml-viewer") {
      return {
        label: ["Filter operations", "ត្រងប្រតិបត្តិការ"],
        help: [
          "Filter HTTP operations by path, method, or summary. Leave blank to show all.",
          "ត្រងប្រតិបត្តិការ HTTP តាមផ្លូវ វិធីសាស្ត្រ ឬសេចក្ដីសង្ខេប។ ទុកទទេដើម្បីបង្ហាញទាំងអស់។",
        ],
        placeholder: ["e.g. /status or get", "ឧ. /status ឬ get"],
      };
    }
  }
  if (field.name === "schema" && slug === "helm-values-validator") {
    return { label: ["values.schema.json (optional)", "values.schema.json (ជម្រើស)"] };
  }
  if (field.name === "environment" && field.type === "textarea") {
    return { label: ["Environment variables (YAML)", "អថេរបរិស្ថាន (YAML)"] };
  }
  if (field.name === "header" && slug === "excel-to-yaml") {
    return { label: ["First row contains column names", "ជួរដេកទីមួយមានឈ្មោះជួរឈរ"] };
  }
  return null;
}

/** Replaces verbose seeded sentence-labels with concise bilingual labels, moves descriptions to help, and localizes select choices. */
export function enrichYamlField(field: OptionField, slug: string): OptionField {
  const override = contextOverride(slug, field);
  const labelPair = override?.label ?? YAML_FIELD_LABELS[field.name];
  const fallbackHelpEn = EN_FIELD_HELP[field.name];
  const fallbackHelpKh = KH_FIELD_HELP[field.name];
  const helpPair: Bilingual | undefined =
    override?.help ?? (fallbackHelpEn && fallbackHelpKh ? [fallbackHelpEn, fallbackHelpKh] : undefined);
  const placeholderPair = override?.placeholder ?? FIELD_PLACEHOLDERS[field.name];
  const optionLabels = SELECT_OPTION_LABELS[field.name];

  return {
    ...field,
    label: labelPair ? labelPair[0] : field.label,
    labelKh: labelPair ? labelPair[1] : field.labelKh,
    help: field.help ?? helpPair?.[0],
    helpKh: field.helpKh ?? helpPair?.[1],
    placeholder: field.placeholder ?? placeholderPair?.[0],
    placeholderKh: field.placeholderKh ?? placeholderPair?.[1],
    ...(field.options && optionLabels
      ? {
          options: field.options.map((opt) => {
            const pair = optionLabels[opt.value];
            return pair ? { ...opt, label: pair[0], labelKh: pair[1] } : opt;
          }),
        }
      : {}),
  };
}

/** Enriches every input, inline, option and form field of a YAML tool shape for clean bilingual presentation. */
export function enrichYamlShape(shape: ToolShape, slug: string): ToolShape {
  return {
    ...shape,
    inputs: shape.inputs.map((input) => (input.kind === "field" ? { ...input, field: enrichYamlField(input.field, slug) } : input)),
    inlineFields: shape.inlineFields.map((field) => enrichYamlField(field, slug)),
    optionFields: shape.optionFields.map((field) => enrichYamlField(field, slug)),
    formFields: shape.formFields.map((field) => enrichYamlField(field, slug)),
  };
}
