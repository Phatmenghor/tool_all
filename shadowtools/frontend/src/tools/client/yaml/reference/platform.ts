/* Offline references for configuration keys and platform verification. */
import type { Entry } from "./language";

export const compose: Entry[] = [
  [
    "services",
    "Maps a name to each Compose workload. Supply an image or a supported build definition.",
    "ផ្គូផ្គងឈ្មោះទៅសេវា Compose នីមួយៗ។ ផ្ដល់ image ឬការកំណត់ build ដែលគាំទ្រ។",
    "services:\n  web:\n    image: nginx:1.28",
  ],
  [
    "ports",
    "Maps published host ports to service ports. Quote the short form to keep it a string.",
    "ផ្គូផ្គងច្រក host ដែលបានបើកទៅច្រកសេវា។ ដាក់សញ្ញាសម្រង់លើទម្រង់ខ្លីដើម្បីរក្សាជាខ្សែអក្សរ។",
    "ports: ['127.0.0.1:8080:80']",
  ],
  [
    "environment",
    "Sets container variables. Quote values that look like YAML booleans.",
    "កំណត់អថេរ container។ ដាក់សញ្ញាសម្រង់លើតម្លៃដែលមានទម្រង់ដូច boolean របស់ YAML។",
    "environment: {FEATURE_FLAG: 'true'}",
  ],
  [
    "interpolation",
    "Compose expands variable expressions in supported values. Use a double dollar to keep a literal dollar.",
    "Compose ពង្រីកកន្សោមអថេរនៅក្នុងតម្លៃដែលគាំទ្រ។ ប្រើសញ្ញា $ ពីរដើម្បីរក្សាសញ្ញា $ មួយ។",
    "image: 'nginx:${TAG:-1.28}'",
  ],
  [
    "profiles",
    "Services assigned to a profile can be enabled by selecting that profile.",
    "សេវាដែលកំណត់ឱ្យ profile អាចបើកបានដោយជ្រើស profile នោះ។",
    "profiles: [debug]",
  ],
  [
    "depends_on / healthcheck",
    "Long-form depends_on can wait for a declared service healthcheck to pass.",
    "depends_on ទម្រង់វែងអាចរង់ចាំការត្រួតពិនិត្យសុខភាពសេវាដែលបានប្រកាសឱ្យជោគជ័យ។",
    "depends_on:\n  db:\n    condition: service_healthy",
  ],
  [
    "networks / volumes",
    "Declare shared networks and named volumes at the top level, then reference them by service.",
    "ប្រកាសបណ្ដាញរួម និង volume មានឈ្មោះនៅកម្រិតលើ រួចយោងពីសេវានីមួយៗ។",
    "volumes:\n  db-data: {}",
  ],
  [
    "secrets / configs",
    "Declare named data resources and grant them to individual services. Keep secret files out of source control.",
    "ប្រកាសធនធានទិន្នន័យមានឈ្មោះ ហើយអនុញ្ញាតឱ្យសេវានីមួយៗប្រើ។ កុំដាក់ឯកសារសម្ងាត់ក្នុងប្រព័ន្ធគ្រប់គ្រងកំណែ។",
    "secrets:\n  db-password:\n    file: ./secrets/db-password.txt",
  ],
];

export const kubernetes: Entry[] = [
  [
    "apiVersion / kind",
    "Together these identify the resource schema and API version.",
    "វាលទាំងពីរកំណត់ schema ធនធាន និងកំណែ API។",
    "apiVersion: apps/v1\nkind: Deployment",
  ],
  [
    "metadata",
    "Set the object's name and optional namespace, labels and annotations.",
    "កំណត់ឈ្មោះធនធាន និង namespace, label និង annotation តាមតម្រូវការ។",
    "metadata:\n  name: web\n  labels: {app: web}",
  ],
  [
    "spec / status",
    "The spec describes desired state. Controllers normally update status to report observed state.",
    "spec ពិពណ៌នាស្ថានភាពដែលចង់បាន។ Controller ជាធម្មតាធ្វើបច្ចុប្បន្នភាព status ដើម្បីបង្ហាញស្ថានភាពជាក់ស្ដែង។",
    "spec:\n  replicas: 2",
  ],
  [
    "selector / template",
    "For Deployments the selector must match the labels on the pod template.",
    "សម្រាប់ Deployment វាល selector ត្រូវត្រូវគ្នានឹង label លើពុម្ព pod។",
    "selector:\n  matchLabels: {app: web}\ntemplate:\n  metadata:\n    labels: {app: web}",
  ],
  [
    "requests / limits",
    "Requests inform scheduling. Limits constrain a container's resource usage.",
    "requests ផ្ដល់ព័ត៌មានដល់អ្នកកំណត់ទីតាំង pod។ limits កំណត់ការប្រើធនធានរបស់ container។",
    "resources:\n  requests: {cpu: 100m, memory: 64Mi}\n  limits: {cpu: 250m, memory: 128Mi}",
  ],
  [
    "readinessProbe / livenessProbe",
    "Readiness controls whether traffic reaches a pod. Liveness can trigger container restart.",
    "readiness កំណត់ថា pod អាចទទួលចរាចរណ៍ឬអត់។ liveness អាចបណ្ដាលឱ្យ container ចាប់ផ្ដើមឡើងវិញ។",
    "readinessProbe:\n  httpGet: {path: /health, port: 8080}",
  ],
  [
    "securityContext",
    "Define workload identity, privilege and process restrictions at pod and container scope.",
    "កំណត់អត្តសញ្ញាណ សិទ្ធិ និងការរឹតត្បិតដំណើរការនៅកម្រិត pod និង container។",
    "securityContext:\n  allowPrivilegeEscalation: false\n  capabilities: {drop: [ALL]}",
  ],
  [
    "Secret data / stringData",
    "data accepts base64 text. stringData accepts cleartext input. Either form requires secret handling.",
    "data ទទួលអត្ថបទ base64។ stringData ទទួលអត្ថបទធម្មតា។ ទម្រង់ទាំងពីរត្រូវការការគ្រប់គ្រងសម្ងាត់។",
    "stringData:\n  username: demo",
  ],
  [
    "stable API groups",
    "Ingress and NetworkPolicy use networking.k8s.io/v1, HPA uses autoscaling/v2, and CronJob uses batch/v1.",
    "Ingress និង NetworkPolicy ប្រើ networking.k8s.io/v1, HPA ប្រើ autoscaling/v2 ហើយ CronJob ប្រើ batch/v1។",
    "apiVersion: batch/v1\nkind: CronJob",
  ],
];

export const ci: Entry[] = [
  [
    "on / trigger / pipelines",
    "Event keys vary by provider. GitHub uses on, Azure supports trigger and Bitbucket uses pipelines for its pipeline definitions.",
    "សោព្រឹត្តិការណ៍ខុសគ្នាតាមសេវាកម្ម។ GitHub ប្រើ on, Azure គាំទ្រ trigger ហើយ Bitbucket ប្រើ pipelines សម្រាប់កំណត់ pipeline។",
    "'on': [push, pull_request]",
  ],
  [
    "jobs / steps",
    "A GitHub job defines a runner and ordered steps. GitLab defines jobs as named top-level mappings with a script or trigger.",
    "ការងារ GitHub កំណត់ runner និងជំហានតាមលំដាប់។ GitLab កំណត់ការងារជា mapping មានឈ្មោះនៅកម្រិតលើជាមួយ script ឬ trigger។",
    "jobs:\n  verify:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm test",
  ],
  [
    "stages / needs",
    "Stages give GitLab jobs an execution order. A needs dependency can make a job run as soon as the named prerequisites finish.",
    "stages ផ្ដល់លំដាប់ដំណើរការដល់ការងារ GitLab។ needs អាចឱ្យការងារដំណើរការភ្លាមពេលការងារដែលវាពឹងផ្អែកបានបញ្ចប់។",
    "stages: [build, test]\nverify: {stage: test, script: [npm test]}",
  ],
  [
    "matrix",
    "A GitHub strategy matrix expands a job over combinations of supplied values.",
    "strategy matrix របស់ GitHub ពង្រីកការងារមួយតាមបន្សំតម្លៃដែលបានផ្ដល់។",
    "strategy:\n  matrix:\n    node: [22, 24]",
  ],
  [
    "expressions",
    "GitHub expressions use ${{ ... }}. Pass untrusted expression values into a step through environment variables and quote shell expansions.",
    "កន្សោម GitHub ប្រើ ${{ ... }}។ ផ្ញើតម្លៃដែលមិនអាចទុកចិត្តទៅជំហានតាមអថេរបរិស្ថាន និងដាក់សញ្ញាសម្រង់ពេលពង្រីកក្នុង shell។",
    "env:\n  REF_NAME: ${{ github.ref_name }}",
  ],
  [
    "permissions / actions",
    "Limit the workflow token's permissions and review external action references. Pin a reviewed third-party action to a full commit SHA.",
    "កំណត់សិទ្ធិ token របស់ workflow ឱ្យតិចបំផុត និងពិនិត្យ action ខាងក្រៅ។ ភ្ជាប់ action ភាគីទីបីដែលបានពិនិត្យទៅ SHA ពេញលេញរបស់ commit។",
    "permissions: {contents: read}",
  ],
];

export const spring: Entry[] = [
  [
    "application.yaml",
    "Spring Boot reads external configuration from supported sources including YAML and Java properties.",
    "Spring Boot អានការកំណត់ខាងក្រៅពីប្រភពដែលគាំទ្រ ដូចជា YAML និង Java properties។",
    "server:\n  port: 8080",
  ],
  [
    "relaxed binding",
    "Spring Boot can bind supported key variants to a configuration property. Prefer lowercase kebab case for keys in configuration files.",
    "Spring Boot អាចផ្គូផ្គងទម្រង់សោដែលគាំទ្រទៅ property នៃការកំណត់។ ក្នុងឯកសារ គួរប្រើអក្សរតូចដោយបំបែកពាក្យជាមួយសញ្ញា -។",
    "demo:\n  connection-timeout: 3s",
  ],
  [
    "profiles",
    "Set spring.config.activate.on-profile on a document to load it conditionally for a matching profile.",
    "កំណត់ spring.config.activate.on-profile លើឯកសារដើម្បីផ្ទុកវាតាំងពីពេល profile ត្រូវគ្នា។",
    "spring:\n  config:\n    activate:\n      on-profile: dev",
  ],
  [
    "placeholders",
    "Use ${name:default} to read a property with a fallback. Supply sensitive values from a separate configuration source.",
    "ប្រើ ${name:default} ដើម្បីអាន property និងតម្លៃបម្រុង។ ផ្ដល់តម្លៃសម្ងាត់ពីប្រភពកំណត់ដាច់ដោយឡែក។",
    "server:\n  port: '${PORT:8080}'",
  ],
  [
    "multi-document precedence",
    "Later active documents can override properties from earlier documents in the same file.",
    "ឯកសារដែលសកម្មនៅខាងក្រោយអាចកំណត់តម្លៃ property ជាន់លើឯកសារមុនក្នុងឯកសារមេតែមួយ។",
    "server: {port: 8080}\n---\nspring.config.activate.on-profile: dev\nserver: {port: 8081}",
  ],
];

export const openapi: Entry[] = [
  [
    "openapi / info",
    "The openapi field identifies the specification version. info.title and info.version describe the API.",
    "វាល openapi បញ្ជាក់កំណែ specification។ info.title និង info.version ពិពណ៌នា API។",
    "openapi: 3.1.1\ninfo: {title: Shop API, version: 1.0.0}",
  ],
  [
    "paths / responses",
    "Paths contain HTTP operation objects. Each operation declares responses, keyed by HTTP status or default.",
    "Paths ផ្ទុក HTTP operation។ Operation នីមួយៗប្រកាស responses ដែលមានសោជាស្ថានភាព HTTP ឬ default។",
    "paths:\n  /items:\n    get:\n      responses:\n        '200': {description: Item list}",
  ],
  [
    "servers",
    "A Server Object describes an API base URL. Be deliberate about the environment you select when testing.",
    "Server Object ពិពណ៌នា URL មូលដ្ឋានរបស់ API។ ពិនិត្យបរិស្ថានដែលបានជ្រើសពេលសាកល្បង។",
    "servers: [{url: 'https://api.example.test'}]",
  ],
  [
    "components / $ref",
    "Components store reusable descriptions. A local reference points into the current document with a fragment identifier.",
    "Components រក្សាទុកការពិពណ៌នាដែលអាចប្រើឡើងវិញ។ សេចក្ដីយោងមូលដ្ឋានចង្អុលទៅក្នុងឯកសារបច្ចុប្បន្នដោយប្រើ fragment។",
    "schema: {$ref: '#/components/schemas/Item'}",
  ],
  [
    "3.0 / 3.1 schema",
    "OpenAPI 3.1 aligns its schema dialect with JSON Schema 2020-12. In 3.0 a typed nullable schema uses nullable: true.",
    "Schema របស់ OpenAPI 3.1 ស្របជាមួយ JSON Schema 2020-12។ ក្នុង 3.0 ប្រើ nullable: true សម្រាប់ schema ដែលមានប្រភេទ និងអាចទទួល null។",
    "type: [string, 'null']",
  ],
  [
    "securitySchemes / security",
    "Declare authentication mechanisms under components and list required schemes at API or operation level.",
    "ប្រកាសវិធីផ្ទៀងផ្ទាត់អត្តសញ្ញាណក្រោម components និងរាយវិធីដែលទាមទារនៅកម្រិត API ឬ operation។",
    "security: [{bearerAuth: []}]",
  ],
];
