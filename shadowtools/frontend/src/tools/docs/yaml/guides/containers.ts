import type { YamlGuide } from "../guide";

export const containers: Record<string, YamlGuide> = {
  "docker-compose-generator": [
    [
      "Build a Compose Specification service block with port publishing, environment pairs, profiles, and an optional probe.",
      "បង្កើតប្លុកសេវា Docker Compose Specification ដែលមានការបើក port, អថេរបរិស្ថាន, profile និងការត្រួតពិនិត្យសុខភាព។",
    ],
    [
      "Bootstrap a repeatable single-service stack file without remembering nested Compose YAML indentation rules.",
      "ចាប់ផ្ដើមឯកសារ stack សេវាមួយដែលអាចប្រើឡើងវិញបាន ដោយមិនបាច់ចាំរចនាសម្ព័ន្ធចូលបន្ទាត់របស់ Docker Compose។",
    ],
    [
      "Start here when spinning up a local container stack for a web frontend, worker, or lightweight dev dependency.",
      "ប្រើពេលចាប់ផ្ដើមបង្កើត container ក្នុងម៉ាស៊ីនផ្ទាល់ សម្រាប់កម្មវិធីគេហទំព័រ, worker ឬសេវាជំនួយអភិវឌ្ឍន៍។",
    ],
    [
      "Fill in service, image, and port, supply optional environment YAML and profile text, toggle healthcheck, and run.",
      "បំពេញ service, image និង port រួចបញ្ចូល environment និង profile តាមតម្រូវការ បើកឬបិទ healthcheck ហើយដំណើរការ។",
    ],
    [
      "Scaffold an unprivileged NGINX gateway exposing port 8080 under a debug profile with a 30-second wget probe.",
      "បង្កើតគ្រោង NGINX មិនប្រើសិទ្ធិ root ដែលបើក port 8080 ក្រោម profile debug ជាមួយការពិនិត្យ wget រៀងរាល់ 30 វិនាទី។",
    ],
    [
      "Pin an immutable image tag or digest and expand the generated service with restart policies before team sharing.",
      "កំណត់ image tag ឬ digest ឱ្យជាក់លាក់ ហើយបន្ថែមគោលការណ៍ restart លើសេវាដែលបានបង្កើតមុនចែករំលែកក្នុងក្រុម។",
    ],
    [
      "Dollar signs in environment values are escaped to prevent accidental host variable substitution; keep secrets in env files.",
      "សញ្ញាដុល្លារក្នុងតម្លៃ environment ត្រូវបានបម្លែងដើម្បីការពារការជំនួសអថេរដោយចៃដន្យ; រក្សាព័ត៌មានសម្ងាត់ក្នុងឯកសារ env។",
    ],
    "docker-compose-validator",
    "platform:serviceNamesMustUseAlphanumericCharacters",
    [
      "The service field includes spaces, slashes, or punctuation outside letters, digits, dots, dashes, and underscores.",
      "វាល service មានដកឃ្លា សញ្ញាបន្ទាត់ទ្រេត ឬតួអក្សរពិសេសក្រៅពីអក្សរ លេខ ចំណុច សញ្ញាដក និងសញ្ញាគូសក្រោម។",
    ],
    [
      "Rename service to a concise Compose identifier such as api_server or web-app and regenerate the YAML.",
      "ប្ដូរឈ្មោះ service ទៅជាអត្តសញ្ញាណ Docker Compose សាមញ្ញដូចជា api_server ឬ web-app រួចបង្កើត YAML ម្ដងទៀត។",
    ],
  ],
  "docker-compose-validator": [
    [
      "Verify Docker Compose root keys, service schemas, dependency graphs, and container runtime risk warnings offline.",
      "ផ្ទៀងផ្ទាត់សោថ្នាក់កំពូលរបស់ Docker Compose, រចនាសម្ព័ន្ធសេវា, ទំនាក់ទំនង depends_on និងការព្រមានហានិភ័យក្នុងកម្មវិធីរុករក។",
    ],
    [
      "Catch typoed service properties, broken depends_on targets, and unsafe container flags before committing compose.yaml.",
      "រកឃើញសោសេវាដែលសរសេរខុស, គោលដៅ depends_on ដែលមិនមាន និងទង់សុវត្ថិភាពមិនល្អមុនពេល commit ឯកសារ compose.yaml។",
    ],
    [
      "Reach for this check right before opening a pull request or running docker compose up on a multi-service stack.",
      "ប្រើការពិនិត្យនេះភ្លាមមុនពេលបើក pull request ឬមុនដំណើរការ docker compose up លើ stack ដែលមានសេវាច្រើន។",
    ],
    [
      "Paste the complete Compose file into source and execute the validator to inspect structural errors and warnings.",
      "បិទភ្ជាប់ឯកសារ Docker Compose ទាំងមូលចូលក្នុង source រួចដំណើរការដើម្បីពិនិត្យកំហុសរចនាសម្ព័ន្ធ និងការព្រមាន។",
    ],
    [
      "Audit a five-service application file to confirm every service_healthy dependency points to a defined healthcheck.",
      "ត្រួតពិនិត្យឯកសារកម្មវិធីដែលមានសេវាប្រាំ ដើម្បីប្រាកដថាគ្រប់លក្ខខណ្ឌ service_healthy ភ្ជាប់ទៅ healthcheck ដែលមានស្រាប់។",
    ],
    [
      "Follow browser validation with docker compose config locally to verify external env_file paths and build contexts.",
      "បន្ទាប់ពីផ្ទៀងផ្ទាត់ក្នុងកម្មវិធីរុករក សូមរត់ docker compose config ដើម្បីពិនិត្យផ្លូវ env_file និងបរិបទ build ជាក់ស្ដែង។",
    ],
    [
      "Review warnings for privileged mode, unpinned latest images, and docker.sock bind mounts that grant host control.",
      "ពិនិត្យការព្រមានអំពី privileged mode, image ប្រើ latest និងការភ្ជាប់ docker.sock ដែលអាចផ្ដល់សិទ្ធិគ្រប់គ្រងម៉ាស៊ីនមេ។",
    ],
    "docker-compose-analyzer",
    "platform:provideAtLeastOneComposeService",
    [
      "The submitted document omits the top-level services mapping or leaves it completely empty.",
      "ឯកសារដែលបានបញ្ចូលខ្វះផ្នែក services នៅថ្នាក់កំពូល ឬទុកផ្នែក services ឱ្យទទេគ្មានសេវាណាមួយ។",
    ],
    [
      "Add a services block containing at least one named service mapping with an image, build, extends, or provider key.",
      "បន្ថែមប្លុក services ដែលមានសេវាយ៉ាងហោចណាស់មួយ ដោយកំណត់ image, build, extends ឬ provider ឱ្យត្រឹមត្រូវ។",
    ],
  ],
  "docker-compose-analyzer": [
    [
      "Catalog Docker Compose services, images, dependency links, profiles, and resolved variable interpolations in one report.",
      "សង្ខេបបញ្ជីសេវា Docker Compose, image, ភាពពឹងផ្អែក, profile និងលទ្ធផលជំនួសអថេរក្នុងរបាយការណ៍តែមួយ។",
    ],
    [
      "Understand how a complex multi-container stack wires services together and how shell placeholders expand at runtime.",
      "ស្វែងយល់ពីរបៀបដែល stack ច្រើន container ភ្ជាប់សេវាជាមួយគ្នា និងរបៀបដែលអថេរជំនួសពង្រីកតម្លៃពេលដំណើរការ។",
    ],
    [
      "Inspect unfamiliar repositories or preview variable fallbacks when debugging environment-specific Compose behavior.",
      "ប្រើពេលពិនិត្យកូដគម្រោងថ្មី ឬមើលតម្លៃបម្រុងរបស់អថេរ នៅពេលកែកំហុស Docker Compose តាមបរិស្ថាននីមួយៗ។",
    ],
    [
      "Paste the Compose YAML into source, enable interpolate if desired, provide key-value pairs in environment, and analyze.",
      "បិទភ្ជាប់ Docker Compose YAML ក្នុង source, បើក interpolate តាមត្រូវការ, បំពេញតម្លៃក្នុង environment ហើយវិភាគ។",
    ],
    [
      "Resolve TAG and API_PORT variables across a staging Compose file to verify final image references and startup order.",
      "ជំនួសអថេរ TAG និង API_PORT ក្នុងឯកសារ Compose សម្រាប់ staging ដើម្បីផ្ទៀងផ្ទាត់ឈ្មោះ image និងលំដាប់ចាប់ផ្ដើម។",
    ],
    [
      "Test both populated and empty environment maps to confirm default operators like :- behave safely when omitted.",
      "សាកល្បងទាំង environment មានតម្លៃ និងទទេ ដើម្បីប្រាកដថាសញ្ញាជំនួសលំនាំដើមដូចជា :- ដំណើរការដោយសុវត្ថិភាព។",
    ],
    [
      "Supply placeholder tokens instead of production passwords in environment so interpolated previews never expose credentials.",
      "បញ្ចូលតម្លៃសាកល្បងជំនួសពាក្យសម្ងាត់ពិតក្នុង environment ដើម្បីកុំឱ្យរបាយការណ៍បង្ហាញព័ត៌មានសម្ងាត់ពិត។",
    ],
    "docker-compose-validator",
    "platform:missingComposeVariable",
    [
      "An expression using the required ${VAR:?message} or ${VAR?message} operator has no matching entry in environment.",
      "កន្សោមអថេរដែលប្រើ ${VAR:?message} ឬ ${VAR?message} មិនមានតម្លៃត្រូវគ្នានៅក្នុងវាល environment ទេ។",
    ],
    [
      "Define the missing variable key inside environment or disable interpolate when inspecting raw unexpanded placeholders.",
      "បន្ថែមឈ្មោះអថេរដែលខ្វះចូលក្នុង environment ឬបិទ interpolate នៅពេលចង់ពិនិត្យទម្រង់អថេរដើម។",
    ],
  ],
  "docker-compose-converter": [
    [
      "Translate between Compose Specification, legacy Compose v2.4, and Kubernetes Deployment plus Service manifests.",
      "បម្លែងឯកសារទៅមករវាង Docker Compose Specification, Compose v2.4 ចាស់ និង Kubernetes Deployment រួមជាមួយ Service។",
    ],
    [
      "Accelerate version upgrades, downgrades, or initial migrations from local Docker Compose stacks into Kubernetes clusters.",
      "ជួយពន្លឿនការប្ដូរកំណែ Compose ឬការចាប់ផ្ដើមផ្លាស់ទីសេវាពី Docker Compose ទៅដំណើរការលើ Kubernetes cluster។",
    ],
    [
      "Use this bridge when modernizing an older versioned compose file or drafting baseline Kubernetes YAML from existing services.",
      "ប្រើឧបករណ៍បម្លែងនេះពេលធ្វើបច្ចុប្បន្នភាពឯកសារ Compose ចាស់ ឬបង្កើតគ្រោង Kubernetes ដំបូងពីសេវាដែលមានស្រាប់។",
    ],
    [
      "Paste the Compose or Kubernetes YAML into source, pick spec, v2, kubernetes, or compose in target, and run conversion.",
      "បិទភ្ជាប់ YAML ចូលក្នុង source រួចជ្រើស spec, v2, kubernetes ឬ compose ក្នុង target ហើយដំណើរការបម្លែង។",
    ],
    [
      "Convert a two-service prebuilt Compose stack into separated Kubernetes Deployment and ClusterIP Service documents.",
      "បម្លែង stack Docker Compose ពីរសេវាដែលមាន image ស្រាប់ ទៅជាឯកសារ Kubernetes Deployment និង Service ដាច់ដោយឡែក។",
    ],
    [
      "Read every conversion note carefully because build contexts, volumes, profiles, and healthchecks require manual migration.",
      "អានកំណត់សម្គាល់ការបម្លែងឱ្យលម្អិត ព្រោះ build, volumes, profiles និង healthcheck ត្រូវកែសម្រួលបន្ថែមដោយដៃ។",
    ],
    [
      "Replace literal environment secrets carried across formats with dedicated Kubernetes Secret references before deployment.",
      "ជំនួសអថេរបរិស្ថានសម្ងាត់ដែលត្រូវបានចម្លងឆ្លងទម្រង់ ដោយសេចក្ដីយោង Kubernetes Secret មុនពេលដាក់ដំណើរការ។",
    ],
    "kubernetes-deployment-generator",
    "platform:eachServiceMustSpecifyAPrebuilt",
    [
      "Converting to Kubernetes failed because a Compose service relies on a local build directory without an image field.",
      "ការបម្លែងទៅ Kubernetes បរាជ័យ ដោយសារសេវា Compose មួយពឹងផ្អែកលើ build ក្នុងម៉ាស៊ីនដោយគ្មានវាល image។",
    ],
    [
      "Push the container image to a registry and declare its pinned image reference on every service before selecting kubernetes.",
      "បញ្ជូន container image ទៅ registry ហើយកំណត់វាល image ជាក់លាក់លើគ្រប់សេវាមុនជ្រើស target ជា kubernetes។",
    ],
  ],
  "kubernetes-deployment-generator": [
    [
      "Author a hardened Kubernetes Deployment manifest for stateless rolling pods with probes, resource bounds, and replica scaling.",
      "បង្កើតឯកសារ Kubernetes Deployment ដែលមានសុវត្ថិភាពរឹងមាំសម្រាប់ pod គ្មានស្ថានភាព មាន probe, ដែនធនធាន និងចំនួន replica។",
    ],
    [
      "Produce an apps/v1 rollout controller configured with matching selectors, non-root defaults, and predictable container limits.",
      "ផលិតឧបករណ៍គ្រប់គ្រង rollout កំណែ apps/v1 ដែលមាន selector ត្រូវគ្នា ការកំណត់មិនប្រើ root និងដែនធនធានច្បាស់លាស់។",
    ],
    [
      "Choose this generator whenever deploying stateless APIs, web frontends, or microservices that support rolling replacements.",
      "ជ្រើសឧបករណ៍នេះរាល់ពេលដាក់ដំណើរការ API, កម្មវិធីគេហទំព័រ ឬ microservice ដែលអាចប្ដូរកំណែបន្តបន្ទាប់ដោយគ្មានការរអាក់រអួល។",
    ],
    [
      "Enter DNS labels for name and namespace, specify the container image, set port and replicas, and generate the manifest.",
      "បញ្ចូលឈ្មោះ DNS សម្រាប់ name និង namespace, កំណត់ container image, រើស port និង replicas រួចបង្កើតឯកសារ។",
    ],
    [
      "Create a three-replica checkout API rollout listening on TCP port 8080 inside the production namespace.",
      "បង្កើតឯកសារដាក់ដំណើរការ checkout API ចំនួន 3 replicas ដែលស្ដាប់លើ TCP port 8080 ក្នុង namespace production។",
    ],
    [
      "Tune the starter CPU and memory requests to observed workload profiles and swap TCP probes for HTTP health endpoints.",
      "កែសម្រួលសំណើ CPU និង memory តាមការប្រើប្រាស់ជាក់ស្ដែង ហើយប្ដូរ TCP probe ទៅជា HTTP endpoint ពិនិត្យសុខភាព។",
    ],
    [
      "Preserve the generated runAsNonRoot, RuntimeDefault seccompProfile, dropped capabilities, and disabled service account token.",
      "រក្សាទុកការកំណត់ runAsNonRoot, seccompProfile RuntimeDefault, ការដក capabilities ទាំងអស់ និងការបិទ token គណនីសេវា។",
    ],
    "kubernetes-service-generator",
    "platform:dnsLabel",
    [
      "Either name or namespace contains uppercase letters, underscores, leading digits, or exceeds 63 characters.",
      "វាល name ឬ namespace មានអក្សរធំ សញ្ញាគូសក្រោម ចាប់ផ្ដើមដោយលេខ ឬមានប្រវែងលើស 63 តួអក្សរ។",
    ],
    [
      "Use lowercase RFC 1123 DNS labels starting with a letter and using only letters, digits, and hyphens.",
      "ប្រើឈ្មោះ DNS អក្សរតូចតាមស្តង់ដារ RFC 1123 ដែលចាប់ផ្ដើមដោយអក្សរ និងមានតែអក្សរ លេខ និងសញ្ញាដកប៉ុណ្ណោះ។",
    ],
  ],
  "kubernetes-service-generator": [
    [
      "Emit a Kubernetes Service manifest assigning a stable virtual IP and port mapping across pods selected by label.",
      "បង្កើតឯកសារ Kubernetes Service ដែលផ្ដល់អាសយដ្ឋាន IP និម្មិតថេរ និងភ្ជាប់ port ទៅកាន់ pod តាមស្លាក selector។",
    ],
    [
      "Decouple client traffic from ephemeral pod IP addresses using ClusterIP, NodePort, or cloud LoadBalancer routing.",
      "ផ្ដាច់ការភ្ជាប់របស់អតិថិជនពីអាសយដ្ឋាន IP pod ដែលផ្លាស់ប្ដូរញឹកញាប់ ដោយប្រើការបញ្ជូនបន្ត ClusterIP, NodePort ឬ LoadBalancer។",
    ],
    [
      "Use this right after defining a workload so other cluster components or an Ingress controller can discover its endpoint.",
      "ប្រើឧបករណ៍នេះភ្លាមក្រោយបង្កើត workload ដើម្បីឱ្យសេវាផ្សេងក្នុង cluster ឬ Ingress អាចស្វែងរក និងភ្ជាប់ទៅវាបាន។",
    ],
    [
      "Set name and namespace to match your workload, configure the exposed port, select serviceType, and generate the YAML.",
      "កំណត់ name និង namespace ឱ្យត្រូវនឹង workload, បំពេញ port ដែលបើក, ជ្រើស serviceType ហើយបង្កើត YAML។",
    ],
    [
      "Expose an internal billing Deployment on port 8080 through a ClusterIP Service targeting the named http container port.",
      "បើកការភ្ជាប់ទៅ billing Deployment ក្នុង cluster លើ port 8080 តាមរយៈ ClusterIP Service ទៅកាន់ port ឈ្មោះ http។",
    ],
    [
      "Keep backend services as ClusterIP and terminate public internet traffic centrally at an Ingress or API gateway.",
      "រក្សាសេវាផ្នែកខាងក្រោយជា ClusterIP ហើយគ្រប់គ្រងចរាចរណ៍សាធារណៈពីខាងក្រៅរួមគ្នានៅ Ingress ឬ API gateway។",
    ],
    [
      "Avoid exposing administrative ports via NodePort or LoadBalancer without firewall rules or restrictive source IP ranges.",
      "ជៀសវាងការបើក port គ្រប់គ្រងតាម NodePort ឬ LoadBalancer ដោយគ្មានច្បាប់ firewall ឬការកម្រិតជួរ IP ប្រភព។",
    ],
    "kubernetes-ingress-generator",
    "platform:expectedAPortFrom1To",
    [
      "The port number falls outside the valid TCP/UDP range of 1 to 65535 or is not an integer.",
      "លេខ port ស្ថិតនៅក្រៅជួរ TCP/UDP ដែលអនុញ្ញាតពី 1 ដល់ 65535 ឬមិនមែនជាចំនួនគត់។",
    ],
    [
      "Provide a whole number between 1 and 65535 such as 80, 443, or 8080 and regenerate the Service manifest.",
      "បញ្ចូលចំនួនគត់ចន្លោះពី 1 ដល់ 65535 ដូចជា 80, 443 ឬ 8080 ហើយបង្កើតឯកសារ Service ម្ដងទៀត។",
    ],
  ],
  "kubernetes-configmap-generator": [
    [
      "Construct a Kubernetes ConfigMap resource holding non-sensitive string settings separate from container images.",
      "បង្កើតធនធាន Kubernetes ConfigMap សម្រាប់ផ្ទុកការកំណត់ជាខ្សែអក្សរដែលមិនសម្ងាត់ ដាច់ដោយឡែកពី container image។",
    ],
    [
      "Externalize feature flags, log levels, and upstream URLs so the same built image runs cleanly across environments.",
      "បំបែកទង់មុខងារ, កម្រិត log និង URL ខាងក្រៅចេញពី image ដើម្បីឱ្យ image ដូចគ្នាដំណើរការបានគ្រប់បរិស្ថាន។",
    ],
    [
      "Use whenever application behavior should change between dev, staging, and prod without rebuilding artifacts.",
      "ប្រើនៅពេលត្រូវការប្ដូរការកំណត់កម្មវិធីរវាងបរិស្ថាន dev, staging និង prod ដោយមិនបាច់ build container ឡើងវិញ។",
    ],
    [
      "Specify name and namespace, paste key-to-string YAML mappings into data, and generate the ConfigMap manifest.",
      "កំណត់ name និង namespace រួចបិទភ្ជាប់គូសោនិងតម្លៃអក្សរ YAML ក្នុង data ហើយបង្កើតឯកសារ ConfigMap។",
    ],
    [
      "Package LOG_LEVEL, CACHE_TTL, and API_BASE_URL entries for injection via envFrom into a microservices Deployment.",
      "ខ្ចប់ការកំណត់ LOG_LEVEL, CACHE_TTL និង API_BASE_URL សម្រាប់បញ្ចូលតាម envFrom ទៅក្នុង Deployment។",
    ],
    [
      'Quote numeric or boolean-like values such as "true" or "8080" inside data so YAML parses every entry as a string.',
      'ដាក់សញ្ញាសម្រង់លើតម្លៃដូចជា "true" ឬ "8080" ក្នុង data ដើម្បីឱ្យ YAML ញែកគ្រប់ធាតុជាខ្សែអក្សរត្រឹមត្រូវ។',
    ],
    [
      "Never place passwords, private keys, or bearer tokens inside a ConfigMap because its contents are stored in cleartext.",
      "កុំដាក់ពាក្យសម្ងាត់ សោឯកជន ឬ token ចូលក្នុង ConfigMap ព្រោះទិន្នន័យរបស់វាត្រូវបានរក្សាទុកជាអក្សរធម្មតា។",
    ],
    "kubernetes-secret-generator",
    "platform:configmapAndSecretDataRequireString",
    [
      "One or more entries in data use a non-string value (like a number or nested map) or an invalid key character.",
      "ធាតុមួយ ឬច្រើនក្នុង data ប្រើតម្លៃមិនមែនខ្សែអក្សរ (ដូចជាលេខ ឬ map រង) ឬឈ្មោះសោមានតួអក្សរមិនត្រឹមត្រូវ។",
    ],
    [
      "Limit keys to letters, digits, dots, dashes, and underscores, and quote every value in data as a plain string.",
      "កម្រិតឈ្មោះសោឱ្យមានតែអក្សរ លេខ ចំណុច សញ្ញាដក និងគូសក្រោម ហើយដាក់សញ្ញាសម្រង់លើគ្រប់តម្លៃក្នុង data ជាខ្សែអក្សរ។",
    ],
  ],
  "kubernetes-secret-generator": [
    [
      "Produce an Opaque Kubernetes Secret manifest supporting either readable stringData or Base64-encoded data fields.",
      "បង្កើតឯកសារ Kubernetes Secret ប្រភេទ Opaque ដែលគាំទ្រទាំងទម្រង់ stringData ងាយអាន និងទម្រង់ data អ៊ិនកូដ Base64។",
    ],
    [
      "Format credential key-value pairs into valid v1 Secret YAML ready for sealed-secret encryption or cluster testing.",
      "រៀបចំគូសោព័ត៌មានសម្ងាត់ទៅជា v1 Secret YAML ត្រឹមត្រូវ សម្រាប់អ៊ិនគ្រីបបន្តជាមួយ Sealed Secrets ឬសាកល្បងក្នុង cluster។",
    ],
    [
      "Use this when preparing local Secret templates or encoding non-production test credentials into Base64 payload fields.",
      "ប្រើពេលរៀបចំពុម្ព Secret ក្នុងម៉ាស៊ីនផ្ទាល់ ឬបម្លែងព័ត៌មានសាកល្បងទៅជា Base64 ក្នុងវាល data។",
    ],
    [
      "Fill name and namespace, enter YAML string pairs in data, pick stringData or base64 in secretEncoding, and generate.",
      "បំពេញ name និង namespace, បញ្ចូលគូសោខ្សែអក្សរក្នុង data, ជ្រើស stringData ឬ base64 ក្នុង secretEncoding រួចបង្កើត។",
    ],
    [
      "Encode a staging database connection string and webhook signing key into Base64 data for an ephemeral preview cluster.",
      "បម្លែងខ្សែតភ្ជាប់មូលដ្ឋានទិន្នន័យ staging និងសោ webhook ទៅជា Base64 សម្រាប់ cluster សាកល្បងបណ្ដោះអាសន្ន។",
    ],
    [
      "Enable cluster encryption at rest and pair generated templates with External Secrets Operator or SOPS in production.",
      "បើកការអ៊ិនគ្រីបទិន្នន័យក្នុង cluster ហើយប្រើពុម្ពនេះរួមជាមួយ External Secrets Operator ឬ SOPS ក្នុងបរិស្ថានផលិតកម្ម។",
    ],
    [
      "Base64 is reversible encoding, not encryption; never commit real credentials in Secret YAML to version control.",
      "Base64 គ្រាន់តែជាការបម្លែងកូដដែលអាចបកវិញបាន មិនមែនជាការអ៊ិនគ្រីបទេ; កុំ commit ព័ត៌មានសម្ងាត់ពិតចូល Git។",
    ],
    "kubernetes-configmap-generator",
    "platform:configmapAndSecretDataRequireString",
    [
      "The data mapping contains a nested object, array, numeric scalar, or a key containing unsupported punctuation.",
      "ផ្នែក data មានវត្ថុរង, បញ្ជី, តម្លៃលេខ ឬឈ្មោះសោដែលមានសញ្ញាវណ្ណយុត្តិមិនត្រូវបានគាំទ្រ។",
    ],
    [
      "Supply a flat YAML mapping where every key matches alphanumeric/dot/dash/underscore rules and every value is quoted text.",
      "បញ្ចូល YAML mapping មួយជាន់ដែលគ្រប់សោប្រើអក្សរ លេខ ចំណុច សញ្ញាដក ឬគូសក្រោម ហើយគ្រប់តម្លៃជាខ្សែអក្សរក្នុងសញ្ញាសម្រង់។",
    ],
  ],
  "kubernetes-ingress-generator": [
    [
      "Generate a networking.k8s.io/v1 Ingress resource routing HTTP host requests to a backend Kubernetes Service.",
      "បង្កើតធនធាន networking.k8s.io/v1 Ingress ដើម្បីបញ្ជូនសំណើ HTTP តាមឈ្មោះ domain ទៅកាន់ Kubernetes Service ខាងក្រោយ។",
    ],
    [
      "Map an external domain and ingress controller class directly onto a prefix path targeting your internal service port.",
      "ភ្ជាប់ឈ្មោះ domain ខាងក្រៅ និង ingress controller class ទៅកាន់ផ្លូវ prefix ដែលចង្អុលទៅ port នៃសេវាខាងក្នុង។",
    ],
    [
      "Pick this tool when exposing HTTP or HTTPS web applications through NGINX, Traefik, or cloud ingress controllers.",
      "ជ្រើសឧបករណ៍នេះពេលត្រូវការបើកដំណើរការកម្មវិធី HTTP ឬ HTTPS តាមរយៈ NGINX, Traefik ឬ cloud ingress controller។",
    ],
    [
      "Provide name and namespace for the backend Service, enter host, ingressClass, and port, then generate the Ingress YAML.",
      "បំពេញ name និង namespace នៃ Service ខាងក្រោយ, បញ្ចូល host, ingressClass និង port រួចបង្កើតឯកសារ Ingress YAML។",
    ],
    [
      "Route traffic for shop.example.com through the nginx ingress class to the storefront Service listening on port 8080.",
      "បញ្ជូនចរាចរណ៍សម្រាប់ shop.example.com តាមរយៈ nginx ingress class ទៅកាន់សេវា storefront លើ port 8080។",
    ],
    [
      "Extend the output with a tls block and cert-manager annotations before serving public users over HTTPS.",
      "បន្ថែមប្លុក tls និង annotation របស់ cert-manager លើលទ្ធផល មុនពេលផ្ដល់សេវា HTTPS ដល់អ្នកប្រើប្រាស់សាធារណៈ។",
    ],
    [
      "Restrict sensitive admin paths with authentication annotations or separate internal Ingress classes away from public load balancers.",
      "ការពារផ្លូវគ្រប់គ្រងសំខាន់ៗដោយការផ្ទៀងផ្ទាត់អត្តសញ្ញាណ ឬប្រើ Ingress class ផ្ទៃក្នុងដាច់ពី load balancer សាធារណៈ។",
    ],
    "kubernetes-service-generator",
    "platform:dnsLabel",
    [
      "One of name, namespace, or ingressClass violates Kubernetes lowercase DNS label naming constraints.",
      "វាល name, namespace ឬ ingressClass ណាមួយមិនគោរពតាមច្បាប់ឈ្មោះ DNS អក្សរតូចរបស់ Kubernetes។",
    ],
    [
      "Replace uppercase characters or symbols in name, namespace, and ingressClass with lowercase letters, digits, and hyphens.",
      "ប្ដូរអក្សរធំ ឬនិមិត្តសញ្ញាក្នុង name, namespace និង ingressClass ទៅជាអក្សរតូច លេខ និងសញ្ញាដក។",
    ],
  ],
  "kubernetes-namespace-generator": [
    [
      "Create a cluster-scoped Kubernetes Namespace manifest to partition workloads, quotas, and access policies cleanly.",
      "បង្កើតឯកសារ Kubernetes Namespace កម្រិត cluster ដើម្បីបែងចែក workload, កូតាធនធាន និងគោលការណ៍សិទ្ធិឱ្យដាច់ពីគ្នា។",
    ],
    [
      "Establish a dedicated logical boundary with consistent labeling before deploying team services or RBAC rules.",
      "បង្កើតព្រំដែនឡូជីខលដាច់ដោយឡែកដែលមានស្លាកស្របគ្នា មុនពេលដាក់ដំណើរការសេវាក្រុម ឬច្បាប់ RBAC។",
    ],
    [
      "Use this first when onboarding a new application environment, tenant sandbox, or isolated staging stack.",
      "ប្រើឧបករណ៍នេះមុនគេ នៅពេលបង្កើតបរិស្ថានកម្មវិធីថ្មី, តំបន់សាកល្បងសម្រាប់ក្រុម ឬបរិស្ថាន staging ដាច់ដោយឡែក។",
    ],
    [
      "Enter a valid lowercase DNS identifier in name and run the generator to produce the v1 Namespace YAML.",
      "បញ្ចូលឈ្មោះសម្គាល់ DNS អក្សរតូចដែលត្រឹមត្រូវក្នុង name រួចដំណើរការដើម្បីបង្កើតឯកសារ v1 Namespace YAML។",
    ],
    [
      "Provision a dedicated payments-staging Namespace so staging Deployments never collide with production Services.",
      "បង្កើត Namespace ឈ្មោះ payments-staging ដាច់ដោយឡែក ដើម្បីកុំឱ្យ Deployment សាកល្បងជាន់គ្នាជាមួយផលិតកម្ម។",
    ],
    [
      "Pair every new Namespace with a ResourceQuota, LimitRange, and Pod Security Admission label in your cluster repository.",
      "ភ្ជាប់គ្រប់ Namespace ថ្មីជាមួយ ResourceQuota, LimitRange និងស្លាក Pod Security Admission ក្នុងឃ្លាំងកូដ cluster។",
    ],
    [
      "Namespaces alone do not block pod-to-pod traffic; apply NetworkPolicy and RBAC controls to enforce tenant isolation.",
      "Namespace តែឯងមិនអាចទប់ស្កាត់ចរាចរណ៍រវាង pod ទេ; ត្រូវអនុវត្ត NetworkPolicy និង RBAC ដើម្បីញែកសុវត្ថិភាពពិតប្រាកដ។",
    ],
    "kubernetes-rbac-generator",
    "platform:dnsLabel",
    [
      "The requested name starts with a digit or hyphen, contains uppercase characters, or exceeds 63 characters.",
      "ឈ្មោះ name ដែលបានបញ្ចូលចាប់ផ្ដើមដោយលេខ ឬសញ្ញាដក មានអក្សរធំ ឬមានប្រវែងលើស 63 តួអក្សរ។",
    ],
    [
      "Choose a lowercase label like team-alpha or staging-eu beginning with a letter and ending with a letter or digit.",
      "ជ្រើសឈ្មោះអក្សរតូចដូចជា team-alpha ឬ staging-eu ដែលចាប់ផ្ដើមដោយអក្សរ និងបញ្ចប់ដោយអក្សរ ឬលេខ។",
    ],
  ],
  "kubernetes-statefulset-generator": [
    [
      "Draft an apps/v1 StatefulSet manifest with sticky ordinal pod identities and a headless peer discovery service.",
      "បង្កើតឯកសារ apps/v1 StatefulSet ដែលរក្សាអត្តសញ្ញាណ pod តាមលេខលំដាប់ថេរ និងភ្ជាប់ជាមួយ headless service សម្រាប់ស្វែងរកគ្នា។",
    ],
    [
      "Orchestrate ordered startup, graceful sequential shutdown, and stable DNS hostnames for stateful clustered software.",
      "គ្រប់គ្រងការចាប់ផ្ដើមតាមលំដាប់ ការបិទតាមលំដាប់ និងឈ្មោះ DNS ថេរសម្រាប់កម្មវិធី cluster ដែលត្រូវការរក្សាស្ថានភាព។",
    ],
    [
      "Select this over a Deployment when running distributed databases, message brokers, or leader-elected consensus nodes.",
      "ជ្រើសឧបករណ៍នេះជំនួស Deployment នៅពេលដំណើរការមូលដ្ឋានទិន្នន័យចែកចាយ, message broker ឬ node ដែលត្រូវបោះឆ្នោតជ្រើសមេ។",
    ],
    [
      "Configure name, namespace, image, port, and replicas, set the governing headless serviceName, and generate the YAML.",
      "កំណត់ name, namespace, image, port និង replicas រួចបញ្ចូល serviceName សម្រាប់ headless service ហើយបង្កើត YAML។",
    ],
    [
      "Spin up a three-node cache cluster named redis-cluster bound to headless service redis-headless on port 6379.",
      "បង្កើត cache cluster ចំនួន 3 node ឈ្មោះ redis-cluster ដែលភ្ជាប់ទៅ headless service ឈ្មោះ redis-headless លើ port 6379។",
    ],
    [
      "Add volumeClaimTemplates and a matching clusterIP: None Service so each ordinal pod retains its dedicated disk.",
      "បន្ថែម volumeClaimTemplates និង Service ដែលមាន clusterIP: None ដើម្បីឱ្យ pod តាមលំដាប់នីមួយៗរក្សាថាសផ្ទុកផ្ទាល់ខ្លួន។",
    ],
    [
      "Keep the non-root securityContext intact and isolate peer replication ports using a dedicated NetworkPolicy.",
      "រក្សា securityContext មិនប្រើ root ឱ្យនៅដដែល ហើយការពារ port ធ្វើសមកាលកម្មទិន្នន័យដោយប្រើ NetworkPolicy។",
    ],
    "kubernetes-persistentvolumeclaim-generator",
    "platform:dnsLabel",
    [
      "The name, namespace, or serviceName field fails Kubernetes DNS label validation.",
      "វាល name, namespace ឬ serviceName មិនត្រឹមត្រូវតាមច្បាប់ឈ្មោះ DNS label របស់ Kubernetes។",
    ],
    [
      "Enter lowercase alphanumeric-and-hyphen names for name, namespace, and serviceName and run the generator again.",
      "បញ្ចូលឈ្មោះអក្សរតូច លេខ និងសញ្ញាដកសម្រាប់ name, namespace និង serviceName រួចដំណើរការបង្កើតម្ដងទៀត។",
    ],
  ],
  "kubernetes-daemonset-generator": [
    [
      "Generate an apps/v1 DaemonSet manifest scheduling one hardened pod copy onto every eligible Kubernetes cluster node.",
      "បង្កើតឯកសារ apps/v1 DaemonSet ដើម្បីដំណើរការ pod មានសុវត្ថិភាពរឹងមាំមួយច្បាប់លើគ្រប់ node ទាំងអស់ក្នុង Kubernetes cluster។",
    ],
    [
      "Guarantee cluster-wide node coverage automatically as machines join or leave without maintaining a manual replica count.",
      "ធានាការគ្របដណ្ដប់លើគ្រប់ម៉ាស៊ីន node ដោយស្វ័យប្រវត្តិពេល node ចូល ឬចេញ ដោយមិនបាច់កំណត់ចំនួន replica ដោយដៃ។",
    ],
    [
      "Choose this controller for per-node log shippers, metrics exporters, security sensors, or host telemetry agents.",
      "ជ្រើសឧបករណ៍គ្រប់គ្រងនេះសម្រាប់កម្មវិធីប្រមូល log តាម node, metrics exporter, ឧបករណ៍ត្រួតពិនិត្យសុវត្ថិភាព ឬ agent តាមម៉ាស៊ីន។",
    ],
    [
      "Set name, namespace, container image, and metrics or health port, then execute to emit the DaemonSet YAML.",
      "កំណត់ name, namespace, container image និង port សម្រាប់ metrics ឬសុខភាព រួចដំណើរការដើម្បីបង្កើត DaemonSet YAML។",
    ],
    [
      "Deploy a node-exporter agent across worker nodes in the monitoring namespace serving Prometheus scrapes on port 9100.",
      "ដាក់ដំណើរការ node-exporter agent លើគ្រប់ worker node ក្នុង namespace monitoring ដោយបើក port 9100 សម្រាប់ Prometheus។",
    ],
    [
      "Add nodeSelector rules or tolerations when the agent should target specific node pools or control-plane machines.",
      "បន្ថែម nodeSelector ឬ tolerations នៅពេល agent ត្រូវដំណើរការតែលើក្រុម node ជាក់លាក់ ឬម៉ាស៊ីន control-plane។",
    ],
    [
      "Because DaemonSet pods run on every host, avoid hostPath mounts or elevated privileges unless strictly required and audited.",
      "ដោយសារ DaemonSet ដំណើរការលើគ្រប់ម៉ាស៊ីន node សូមជៀសវាងការភ្ជាប់ hostPath ឬសិទ្ធិខ្ពស់លើកលែងតែចាំបាច់ និងបានត្រួតពិនិត្យ។",
    ],
    "kubernetes-manifest-validator",
    "platform:fieldInteger",
    [
      "The port option is missing, fractional, or outside the 1 to 65535 integer range required for container ports.",
      "ជម្រើស port ទទេ មានក្បៀសទសភាគ ឬស្ថិតក្រៅចន្លោះចំនួនគត់ពី 1 ដល់ 65535 ដែលតម្រូវសម្រាប់ container port។",
    ],
    [
      "Enter a valid integer port between 1 and 65535 such as 9100 or 8080 and regenerate the DaemonSet manifest.",
      "បញ្ចូលលេខ port ជាចំនួនគត់ចន្លោះពី 1 ដល់ 65535 ដូចជា 9100 ឬ 8080 ហើយបង្កើតឯកសារ DaemonSet ម្ដងទៀត។",
    ],
  ],
  "kubernetes-job-generator": [
    [
      "Build a batch/v1 Job manifest for finite run-to-completion tasks with non-root UID defaults and a bounded retry limit.",
      "បង្កើតឯកសារ batch/v1 Job សម្រាប់កិច្ចការ batch ដែលដំណើរការដល់ចប់ ដោយប្រើ UID មិនមែន root និងដែនកំណត់ការសាកល្បងឡើងវិញ។",
    ],
    [
      "Execute one-off container commands reliably until exit code zero while capping repeated failures via backoffLimit.",
      "ដំណើរការពាក្យបញ្ជា container ម្ដងដល់ជោគជ័យ (exit code 0) ដោយកម្រិតចំនួនដងបរាជ័យតាមរយៈ backoffLimit។",
    ],
    [
      "Use this for schema migrations, data backfills, cache warmups, or release smoke tests that should terminate cleanly.",
      "ប្រើសម្រាប់ការធ្វើ migration មូលដ្ឋានទិន្នន័យ, បំពេញទិន្នន័យឡើងវិញ, កម្ដៅ cache ឬការសាកល្បងក្រោយ release ដែលត្រូវបញ្ចប់ដោយខ្លួនឯង។",
    ],
    [
      "Supply DNS labels for name and namespace, specify the runner image, and generate the batch/v1 Job manifest.",
      "បញ្ចូលឈ្មោះ DNS សម្រាប់ name និង namespace, កំណត់ runner image រួចបង្កើតឯកសារ batch/v1 Job។",
    ],
    [
      "Create a db-migrate Job in the billing namespace using a pinned migration image before rolling out a new API version.",
      "បង្កើត Job ឈ្មោះ db-migrate ក្នុង namespace billing ដោយប្រើ image migration ជាក់លាក់មុនដាក់ដំណើរការ API កំណែថ្មី។",
    ],
    [
      "Replace the placeholder command with your actual entrypoint and set ttlSecondsAfterFinished so old pods clean up automatically.",
      "ជំនួសពាក្យបញ្ជាគំរូដោយពាក្យបញ្ជាពិតរបស់អ្នក ហើយបន្ថែម ttlSecondsAfterFinished ដើម្បីសម្អាត pod ចាស់ដោយស្វ័យប្រវត្តិ។",
    ],
    [
      "Keep runAsUser and runAsGroup set to non-root UID 65532 and inject sensitive connection strings via Secret references.",
      "រក្សា runAsUser និង runAsGroup នៅតម្លៃ UID មិនមែន root 65532 ហើយបញ្ចូលព័ត៌មានភ្ជាប់សម្ងាត់តាមរយៈ Secret។",
    ],
    "kubernetes-cronjob-generator",
    "platform:dnsLabel",
    [
      "Either name or namespace contains characters or length disallowed in Kubernetes object metadata.",
      "វាល name ឬ namespace មានតួអក្សរ ឬប្រវែងដែលមិនត្រូវបានអនុញ្ញាតក្នុង metadata របស់ធនធាន Kubernetes។",
    ],
    [
      "Provide lowercase letters, digits, and hyphens for name and namespace, starting with a letter, then rerun.",
      "បញ្ចូលអក្សរតូច លេខ និងសញ្ញាដកសម្រាប់ name និង namespace ដោយចាប់ផ្ដើមពីអក្សរ រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "kubernetes-cronjob-generator": [
    [
      "Author a batch/v1 CronJob manifest running recurring batch containers on a five-field cron timetable with overlap prevention.",
      "បង្កើតឯកសារ batch/v1 CronJob សម្រាប់ដំណើរការ container ជាប្រចាំតាមកាលវិភាគ cron ប្រាំវាល ដោយការពារការរត់ត្រួតគ្នា។",
    ],
    [
      "Automate periodic cluster chores using concurrencyPolicy: Forbid, non-root batch security settings, and explicit retry limits.",
      "ដំណើរការកិច្ចការប្រចាំក្នុង cluster ដោយស្វ័យប្រវត្តិជាមួយ concurrencyPolicy: Forbid, សុវត្ថិភាពមិនប្រើ root និងដែនសាកល្បងឡើងវិញ។",
    ],
    [
      "Reach for a CronJob when scheduling nightly backups, expired session purges, billing reconciliations, or report exports.",
      "ប្រើ CronJob នៅពេលកំណត់កាលវិភាគ backup ពេលយប់, លុប session ផុតកំណត់, ផ្ទៀងផ្ទាត់វិក្កយបត្រ ឬនាំចេញរបាយការណ៍ប្រចាំថ្ងៃ។",
    ],
    [
      "Enter name, namespace, and container image, define a five-field cron expression in schedule, and build the CronJob YAML.",
      "បញ្ចូល name, namespace និង container image, កំណត់កន្សោម cron ប្រាំវាលក្នុង schedule រួចបង្កើតឯកសារ CronJob YAML។",
    ],
    [
      'Schedule a nightly audit-cleanup task at 02:00 UTC using schedule "0 2 * * *" inside the ops namespace.',
      'កំណត់កាលវិភាគកិច្ចការ audit-cleanup នៅម៉ោង 02:00 UTC រៀងរាល់យប់ដោយប្រើ schedule "0 2 * * *" ក្នុង namespace ops។',
    ],
    [
      "Configure timeZone and successfulJobsHistoryLimit in the output if your schedule depends on local business hours.",
      "បន្ថែម timeZone និង successfulJobsHistoryLimit ក្នុងលទ្ធផល ប្រសិនបើកាលវិភាគអាស្រ័យលើម៉ោងធ្វើការតាមតំបន់។",
    ],
    [
      "Keep concurrencyPolicy set to Forbid for stateful cleanup scripts so slow runs never collide or corrupt shared records.",
      "រក្សា concurrencyPolicy ជា Forbid សម្រាប់ស្គ្រីបសម្អាតទិន្នន័យ ដើម្បីកុំឱ្យការដំណើរការយឺតបុកគ្នា ឬធ្វើឱ្យខូចទិន្នន័យ។",
    ],
    "kubernetes-job-generator",
    "platform:provideANumericFiveFieldCron",
    [
      "The schedule field uses macros like @daily, month names, or fewer or more than five space-separated numeric cron fields.",
      "វាល schedule ប្រើឈ្មោះខ្លីដូចជា @daily, ឈ្មោះខែ ឬមានចំនួនវាល cron ខុសពីប្រាំវាលជាលេខ។",
    ],
    [
      'Write five numeric fields for minute, hour, day-of-month, month, and day-of-week such as "15 3 * * 1-5".',
      'សរសេរវាលលេខចំនួនប្រាំសម្រាប់ នាទី ម៉ោង ថ្ងៃក្នុងខែ ខែ និងថ្ងៃក្នុងសប្ដាហ៍ ដូចជា "15 3 * * 1-5"។',
    ],
  ],
  "kubernetes-persistentvolume-generator": [
    [
      "Define a cluster-scoped PersistentVolume manifest backed by an NFS network export with Retain reclaim protection.",
      "បង្កើតឯកសារ PersistentVolume កម្រិត cluster ដែលភ្ជាប់ទៅ NFS export តាមបណ្ដាញ ជាមួយគោលការណ៍រក្សាទិន្នន័យ Retain។",
    ],
    [
      "Register pre-provisioned shared network storage capacity that multiple pods can mount simultaneously under ReadWriteMany.",
      "ចុះបញ្ជីទំហំផ្ទុកបណ្ដាញដែលបានរៀបចំទុកជាមុន ដើម្បីឱ្យ pod ច្រើនអាចភ្ជាប់ប្រើរួមគ្នាបានក្រោមរបៀប ReadWriteMany។",
    ],
    [
      "Use this when cluster administrators statically expose an existing NFS file share for Kubernetes workloads.",
      "ប្រើនៅពេលអ្នកគ្រប់គ្រង cluster បង្ហាញ NFS file share ដែលមានស្រាប់ដោយផ្ទាល់សម្រាប់ workload ក្នុង Kubernetes។",
    ],
    [
      "Specify the volume name, capacity in storage, the NFS hostname in server, and directory in exportPath, then generate.",
      "បំពេញឈ្មោះ volume ក្នុង name, ទំហំក្នុង storage, អាសយដ្ឋានម៉ាស៊ីន NFS ក្នុង server និងផ្លូវថតក្នុង exportPath រួចបង្កើត។",
    ],
    [
      "Publish a 20Gi shared media volume pointing to nfs.internal.lan at /exports/media with Retain reclaim behavior.",
      "បង្កើត volume ចែករំលែកទំហំ 20Gi ដែលចង្អុលទៅ nfs.internal.lan ត្រង់ /exports/media ជាមួយគោលការណ៍ Retain។",
    ],
    [
      "Verify that capacity units follow Kubernetes quantity syntax (Mi, Gi, Ti) and match the corresponding claim's access mode.",
      "ផ្ទៀងផ្ទាត់ថាឯកតាទំហំគោរពតាមទម្រង់ Kubernetes (Mi, Gi, Ti) និងត្រូវគ្នានឹង accessModes របស់ PersistentVolumeClaim។",
    ],
    [
      "Restrict NFS server export rules to cluster node CIDR ranges and enable root_squash to limit unintended file ownership.",
      "កម្រិតច្បាប់ NFS export ឱ្យអនុញ្ញាតតែជួរ IP របស់ cluster node ហើយបើក root_squash ដើម្បីកាត់បន្ថយហានិភ័យសិទ្ធិឯកសារ។",
    ],
    "kubernetes-persistentvolumeclaim-generator",
    "platform:dnsLabel",
    [
      "The PersistentVolume name includes uppercase letters, slashes, or characters invalid in a Kubernetes DNS label.",
      "ឈ្មោះ PersistentVolume ក្នុង name មានអក្សរធំ សញ្ញាបន្ទាត់ទ្រេត ឬតួអក្សរដែលមិនត្រឹមត្រូវសម្រាប់ DNS label។",
    ],
    [
      "Use a lowercase identifier like shared-nfs-vol with only letters, digits, and hyphens and generate again.",
      "ប្រើឈ្មោះសម្គាល់អក្សរតូចដូចជា shared-nfs-vol ដែលមានតែអក្សរ លេខ និងសញ្ញាដក ហើយបង្កើតម្ដងទៀត។",
    ],
  ],
  "kubernetes-persistentvolumeclaim-generator": [
    [
      "Emit a namespaced PersistentVolumeClaim requesting durable ReadWriteOnce disk capacity from a CSI StorageClass.",
      "បង្កើតឯកសារ PersistentVolumeClaim តាម namespace ដើម្បីស្នើសុំទំហំថាសផ្ទុក ReadWriteOnce ពី CSI StorageClass។",
    ],
    [
      "Allow workloads to dynamically allocate block storage without coupling manifests to underlying cloud disk identifiers.",
      "អនុញ្ញាតឱ្យ workload ស្នើសុំទំហំថាសផ្ទុកដោយស្វ័យប្រវត្តិ ដោយមិនចាំបាច់ភ្ជាប់ផ្ទាល់ទៅអត្តសញ្ញាណថាសរបស់ cloud។",
    ],
    [
      "Use this when attaching persistent database volumes, upload caches, or queue directories to a Pod or Deployment.",
      "ប្រើពេលភ្ជាប់ថាសផ្ទុកជាប់លាប់សម្រាប់មូលដ្ឋានទិន្នន័យ, ថតឯកសារបង្ហោះ ឬទិន្នន័យ queue ទៅកាន់ Pod ឬ Deployment។",
    ],
    [
      "Enter name and namespace, specify the requested disk size in storage, set storageClass, and generate the claim YAML.",
      "បំពេញ name និង namespace, កំណត់ទំហំថាសក្នុង storage, បញ្ចូល storageClass រួចបង្កើតឯកសារ PersistentVolumeClaim។",
    ],
    [
      "Request a 10Gi ReadWriteOnce volume named postgres-data from the gp3-encrypted StorageClass in the database namespace.",
      "ស្នើសុំថាសផ្ទុក ReadWriteOnce ទំហំ 10Gi ឈ្មោះ postgres-data ពី StorageClass gp3-encrypted ក្នុង namespace database។",
    ],
    [
      "Confirm the target storageClass exists in your cluster and supports volume expansion if you plan to grow capacity later.",
      "ពិនិត្យឱ្យប្រាកដថា storageClass នោះមានក្នុង cluster ហើយគាំទ្រការពង្រីកទំហំ ប្រសិនបើអ្នកគ្រោងបង្កើនទំហំពេលក្រោយ។",
    ],
    [
      "Select an encrypted StorageClass with VolumeBindingMode WaitForFirstConsumer for sensitive persisted application data.",
      "ជ្រើសរើស StorageClass ដែលមានការអ៊ិនគ្រីប និងរបៀប WaitForFirstConsumer សម្រាប់ទិន្នន័យកម្មវិធីដែលមានភាពរសើប។",
    ],
    "kubernetes-persistentvolume-generator",
    "platform:dnsLabel",
    [
      "The claim name or namespace fails lowercase RFC 1123 DNS label formatting rules.",
      "ឈ្មោះ claim ក្នុង name ឬ namespace មិនត្រឹមត្រូវតាមទម្រង់ DNS label អក្សរតូច RFC 1123។",
    ],
    [
      "Adjust name and namespace to start with a lowercase letter and contain only lowercase alphanumerics and hyphens.",
      "កែសម្រួល name និង namespace ឱ្យចាប់ផ្ដើមដោយអក្សរតូច និងមានតែអក្សរតូច លេខ និងសញ្ញាដកប៉ុណ្ណោះ។",
    ],
  ],
  "kubernetes-hpa-generator": [
    [
      "Create an autoscaling/v2 HorizontalPodAutoscaler targeting a Deployment based on average CPU utilization thresholds.",
      "បង្កើតឯកសារ autoscaling/v2 HorizontalPodAutoscaler ដើម្បីពង្រីក ឬបង្រួមចំនួន pod របស់ Deployment តាមកម្រិតប្រើប្រាស់ CPU។",
    ],
    [
      "Automatically scale replica counts up during traffic spikes and back down during quiet windows within explicit bounds.",
      "បង្កើនចំនួន replica ដោយស្វ័យប្រវត្តិពេលចរាចរណ៍កើនឡើង និងបន្ថយមកវិញពេលស្ងាត់ នៅក្នុងដែនកំណត់ច្បាស់លាស់។",
    ],
    [
      "Add an HPA once a Deployment already defines CPU requests and handles stateless horizontal concurrency.",
      "បន្ថែម HPA បន្ទាប់ពី Deployment បានកំណត់ CPU requests រួចរាល់ និងអាចចែករំលែកបន្ទុកការងារឆ្លង pod ច្រើនបាន។",
    ],
    [
      "Match name and namespace to your Deployment, set minReplicas, maxReplicas, and cpuTarget percentage, then generate.",
      "បំពេញ name និង namespace ឱ្យត្រូវនឹង Deployment, កំណត់ minReplicas, maxReplicas និងភាគរយ cpuTarget រួចបង្កើត។",
    ],
    [
      "Scale the storefront Deployment between 2 and 12 pods whenever average container CPU utilization exceeds 65 percent.",
      "ពង្រីក storefront Deployment ចន្លោះពី 2 ដល់ 12 pods នៅពេលការប្រើប្រាស់ CPU មធ្យមលើសពី 65 ភាគរយ។",
    ],
    [
      "Ensure the target Deployment declares CPU requests on every container and install metrics-server so utilization computes.",
      "ប្រាកដថា Deployment គោលដៅបានកំណត់ CPU requests លើគ្រប់ container ហើយមាន metrics-server ដើម្បីគណនាភាគរយ CPU។",
    ],
    [
      "Cap maxReplicas realistically so sudden abusive traffic bursts cannot exhaust cluster node quotas or cloud budgets.",
      "កំណត់ដែន maxReplicas ឱ្យសមហេតុផល ដើម្បីកុំឱ្យចរាចរណ៍ខុសប្រក្រតី ឬការវាយប្រហារអស់កូតា cluster ឬថវិកា cloud។",
    ],
    "kubernetes-deployment-generator",
    "platform:maximumMustBeAnIntegerNo",
    [
      "The maxReplicas bound is smaller than minReplicas, below 1, or not an integer value.",
      "តម្លៃ maxReplicas តូចជាង minReplicas, តូចជាង 1 ឬមិនមែនជាចំនួនគត់ត្រឹមត្រូវ។",
    ],
    [
      "Set maxReplicas to an integer greater than or equal to minReplicas and keep cpuTarget between 1 and 1000.",
      "កំណត់ maxReplicas ជាចំនួនគត់ដែលធំជាង ឬស្មើ minReplicas ហើយរក្សា cpuTarget ចន្លោះពី 1 ដល់ 1000។",
    ],
  ],
  "kubernetes-networkpolicy-generator": [
    [
      "Generate a networking.k8s.io/v1 NetworkPolicy acting as a label-based ingress firewall for selected application pods.",
      "បង្កើតឯកសារ networking.k8s.io/v1 NetworkPolicy ជាជញ្ជាំងភ្លើង ingress តាមស្លាកសម្រាប់ការពារ pod កម្មវិធីដែលបានជ្រើស។",
    ],
    [
      "Restrict inbound TCP connections so only pods carrying an approved source label can reach a protected backend port.",
      "កម្រិតការតភ្ជាប់ TCP ចូល ដើម្បីអនុញ្ញាតតែ pod ដែលមានស្លាកប្រភពត្រឹមត្រូវប៉ុណ្ណោះអាចភ្ជាប់ទៅ port ខាងក្រោយបាន។",
    ],
    [
      "Apply this micro-segmentation rule when locking down internal databases, payment APIs, or multi-tenant services.",
      "អនុវត្តច្បាប់បែងចែកបណ្ដាញនេះ នៅពេលចាក់សោការពារមូលដ្ឋានទិន្នន័យផ្ទៃក្នុង, payment API ឬសេវាច្រើនក្រុម។",
    ],
    [
      "Enter target workload name and namespace, specify the permitted caller label in allowFromApp, set port, and generate.",
      "បញ្ចូល name និង namespace នៃ workload គោលដៅ, កំណត់ស្លាកអ្នកហៅដែលអនុញ្ញាតក្នុង allowFromApp, កំណត់ port រួចបង្កើត។",
    ],
    [
      "Allow only pods labeled app: web-gateway to connect over TCP port 5432 to pods labeled app: orders-db.",
      "អនុញ្ញាតតែ pod ដែលមានស្លាក app: web-gateway ភ្ជាប់តាម TCP port 5432 ទៅកាន់ pod ដែលមានស្លាក app: orders-db។",
    ],
    [
      "Confirm your cluster CNI plugin (such as Calico, Cilium, or Antrea) actually enforces NetworkPolicy objects.",
      "ផ្ទៀងផ្ទាត់ថា CNI plugin របស់ cluster អ្នក (ដូចជា Calico, Cilium ឬ Antrea) ពិតជាគាំទ្រការអនុវត្ត NetworkPolicy។",
    ],
    [
      "Pair explicit allow policies with a namespace default-deny rule and add egress controls for defense in depth.",
      "ផ្គូផ្គងច្បាប់អនុញ្ញាតជាក់លាក់ជាមួយច្បាប់ default-deny ក្នុង namespace ហើយបន្ថែមការត្រួតពិនិត្យ egress សម្រាប់សុវត្ថិភាពជ្រៅ។",
    ],
    "kubernetes-security-analyzer",
    "platform:expectedAPortFrom1To",
    ["The TCP port is outside 1 to 65535 or contains non-integer characters.", "លេខ TCP port ស្ថិតក្រៅចន្លោះពី 1 ដល់ 65535 ឬមានតួអក្សរមិនមែនចំនួនគត់។"],
    [
      "Supply an integer port between 1 and 65535 matching the backend container port and regenerate the NetworkPolicy.",
      "បញ្ចូលលេខ port ជាចំនួនគត់ចន្លោះពី 1 ដល់ 65535 ឱ្យត្រូវនឹង port របស់ container ខាងក្រោយ រួចបង្កើតម្ដងទៀត។",
    ],
  ],
  "kubernetes-rbac-generator": [
    [
      "Emit a namespaced rbac.authorization.k8s.io/v1 Role granting least-privilege read-only API verbs on one resource type.",
      "បង្កើតឯកសារ rbac.authorization.k8s.io/v1 Role តាម namespace ដែលផ្ដល់សិទ្ធិអានកម្រិតអប្បបរមាលើប្រភេទធនធានតែមួយ។",
    ],
    [
      "Draft clean RBAC permission rules limited to get and list actions without accidentally granting wildcard or write access.",
      "ព្រាងច្បាប់សិទ្ធិ RBAC ស្អាតដែលកម្រិតត្រឹមសកម្មភាព get និង list ដោយមិនផ្ដល់សិទ្ធិ wildcard ឬសិទ្ធិកែប្រែដោយចៃដន្យ។",
    ],
    [
      "Use when a controller, health checker, or sidecar service account needs scoped read visibility inside one namespace.",
      "ប្រើនៅពេល controller, កម្មវិធីពិនិត្យសុខភាព ឬ sidecar service account ត្រូវការសិទ្ធិអានមានកំណត់ក្នុង namespace មួយ។",
    ],
    [
      "Provide name and namespace for the Role, pick configmaps, pods, or services in roleResource, and generate the YAML.",
      "បញ្ចូល name និង namespace សម្រាប់ Role រួចជ្រើស configmaps, pods ឬ services ក្នុង roleResource ហើយបង្កើត YAML។",
    ],
    [
      "Create a config-reader Role in the checkout namespace permitting only get and list requests against configmaps.",
      "បង្កើត Role ឈ្មោះ config-reader ក្នុង namespace checkout ដែលអនុញ្ញាតតែសំណើ get និង list លើ configmaps ប៉ុណ្ណោះ។",
    ],
    [
      "Bind the generated Role to a dedicated workload ServiceAccount via a RoleBinding rather than the default account.",
      "ភ្ជាប់ Role ដែលបានបង្កើតទៅ ServiceAccount ដាច់ដោយឡែកតាមរយៈ RoleBinding ជំនួសឱ្យការប្រើគណនី default។",
    ],
    [
      "Avoid adding secrets, wildcard resources, or write verbs unless audited, and restrict resourceNames whenever possible.",
      "ជៀសវាងការបន្ថែម secrets, ធនធាន wildcard ឬសិទ្ធិសរសេរដោយគ្មានការត្រួតពិនិត្យ ហើយកម្រិត resourceNames ពេលអាចធ្វើបាន។",
    ],
    "kubernetes-namespace-generator",
    "platform:dnsLabel",
    [
      "Either name or namespace does not conform to Kubernetes lowercase DNS label syntax.",
      "វាល name ឬ namespace មិនស្របតាមវាក្យសម្ពន្ធឈ្មោះ DNS អក្សរតូចរបស់ Kubernetes។",
    ],
    [
      "Enter lowercase hyphen-separated names like pod-viewer and app-prod for name and namespace, then regenerate.",
      "បញ្ចូលឈ្មោះអក្សរតូចភ្ជាប់ដោយសញ្ញាដកដូចជា pod-viewer និង app-prod សម្រាប់ name និង namespace រួចបង្កើតម្ដងទៀត។",
    ],
  ],
  "kubernetes-manifest-validator": [
    [
      "Validate single- or multi-document Kubernetes manifests offline against a strict v1.34 structural resource profile.",
      "ផ្ទៀងផ្ទាត់ឯកសារ Kubernetes YAML មួយ ឬច្រើនផ្នែកដោយគ្មានអ៊ីនធឺណិត តាមទម្រង់រចនាសម្ព័ន្ធធនធាន v1.34។",
    ],
    [
      "Detect wrong apiVersion strings, missing required spec sections, invalid Ingress backends, and mismatched pod selectors.",
      "រកឃើញ apiVersion ខុស, ផ្នែក spec ចាំបាច់ដែលខ្វះ, backend របស់ Ingress មិនត្រឹមត្រូវ និង selector ដែលមិនត្រូវនឹងស្លាក pod។",
    ],
    [
      "Run this pre-flight gate before applying hand-edited YAML streams or merging cluster manifests in continuous integration.",
      "ដំណើរការការផ្ទៀងផ្ទាត់នេះមុនពេល apply ឯកសារ YAML ដែលកែដោយដៃ ឬមុន merge ឯកសារ cluster ក្នុង CI។",
    ],
    [
      "Paste one or more --- separated Kubernetes manifests into source and run validation to surface blocking schema errors.",
      "បិទភ្ជាប់ឯកសារ Kubernetes មួយ ឬច្រើនដែលខណ្ឌដោយ --- ចូលក្នុង source រួចដំណើរការដើម្បីរកកំហុសរចនាសម្ព័ន្ធសំខាន់ៗ។",
    ],
    [
      "Check a combined Deployment, Service, and Ingress bundle to confirm every apiVersion matches Kubernetes v1.34.",
      "ពិនិត្យកញ្ចប់ឯកសារ Deployment, Service និង Ingress រួមគ្នា ដើម្បីប្រាកដថាគ្រប់ apiVersion ត្រូវនឹង Kubernetes v1.34។",
    ],
    [
      "Follow local validation with kubectl apply --dry-run=server to verify cluster admission webhooks and CRD schemas.",
      "បន្ទាប់ពីពិនិត្យក្នុងកម្មវិធីរុករក សូមរត់ kubectl apply --dry-run=server ដើម្បីផ្ទៀងផ្ទាត់ admission webhook និង CRD លើ cluster។",
    ],
    [
      "Unknown kinds and CustomResourceDefinitions fail explicitly rather than silently passing so unverified objects stand out.",
      "ប្រភេទធនធានដែលមិនស្គាល់ និង CRD នឹងរាយការណ៍កំហុសយ៉ាងច្បាស់ ជំនួសឱ្យការអនុញ្ញាតស្ងាត់ៗដោយគ្មានការផ្ទៀងផ្ទាត់។",
    ],
    "kubernetes-manifest-analyzer",
    "platform:resourceKindIsOutsideTheSupported",
    [
      "A document declares a CustomResourceDefinition or cluster kind outside the 18 built-in Kubernetes kinds checked locally.",
      "ឯកសារមួយប្រកាស CustomResourceDefinition ឬប្រភេទធនធានក្រៅពីប្រភេទ Kubernetes ទាំង 18 ដែលគាំទ្រក្នុងឧបករណ៍នេះ។",
    ],
    [
      "Validate core built-in resources here and verify CRDs separately against your cluster API server with kubectl.",
      "ផ្ទៀងផ្ទាត់ធនធានស្នូលទាំង 18 នៅទីនេះ ហើយពិនិត្យ CRD ដាច់ដោយឡែកជាមួយ cluster API server តាមរយៈ kubectl។",
    ],
  ],
  "kubernetes-manifest-analyzer": [
    [
      "Inventory every resource in a Kubernetes YAML stream while reporting structural errors and operational best-practice warnings.",
      "សង្ខេបបញ្ជីធនធានទាំងអស់ក្នុងឯកសារ Kubernetes YAML ព្រមទាំងរាយការណ៍ទាំងកំហុសរចនាសម្ព័ន្ធ និងការព្រមានប្រតិបត្តិការ។",
    ],
    [
      "Extract kind, apiVersion, name, and namespace metadata alongside reliability checks for probes, limits, and pinned images.",
      "ស្រង់ព័ត៌មាន kind, apiVersion, name និង namespace រួមជាមួយការពិនិត្យ probe, ដែនធនធាន និង image tag ជាក់លាក់។",
    ],
    [
      "Use when reviewing large rendered Helm or Kustomize bundles to inspect what resources exist and spot missing safeguards.",
      "ប្រើពេលពិនិត្យឯកសារដែលបាន render ពី Helm ឬ Kustomize ដើម្បីមើលបញ្ជីធនធានទាំងអស់ និងរកចំណុចការពារដែលខ្វះ។",
    ],
    [
      "Paste the multi-document Kubernetes YAML into source and run the analyzer to inspect the resource table and findings.",
      "បិទភ្ជាប់ឯកសារ Kubernetes YAML ច្រើនផ្នែកក្នុង source រួចដំណើរការដើម្បីមើលតារាងធនធាន និងលទ្ធផលវិភាគ។",
    ],
    [
      "Summarize a 12-document release bundle to verify namespace consistency and catch Deployments missing readiness probes.",
      "សង្ខេបកញ្ចប់ release 12 ឯកសារ ដើម្បីផ្ទៀងផ្ទាត់ភាពស្របគ្នានៃ namespace និងរក Deployment ដែលខ្វះ readinessProbe។",
    ],
    [
      "Address warning-level findings like unpinned images and absent resource limits before promoting manifests to production.",
      "ដោះស្រាយការព្រមានដូចជា image មិនកំណត់កំណែ និងការខ្វះដែនធនធាន មុនពេលដាក់ឯកសារចូលបរិស្ថានផលិតកម្ម។",
    ],
    [
      "Review reported Secret objects carefully because the analyzer flags embedded Secret data that should not live in Git.",
      "ពិនិត្យធនធាន Secret ដែលបានរាយការណ៍ដោយប្រុងប្រយ័ត្ន ព្រោះឧបករណ៍នឹងព្រមានអំពីទិន្នន័យ Secret ដែលមិនគួររក្សាទុកក្នុង Git។",
    ],
    "kubernetes-security-analyzer",
    "platform:selectorLabelsDoNotMatchPod",
    [
      "A workload's spec.selector.matchLabels key-value pair is missing from or differs from spec.template.metadata.labels.",
      "គូសោ-តម្លៃក្នុង spec.selector.matchLabels របស់ workload មិនមាន ឬខុសពីស្លាកក្នុង spec.template.metadata.labels។",
    ],
    [
      "Make sure every label listed under spec.selector.matchLabels appears identically inside spec.template.metadata.labels.",
      "ប្រាកដថាគ្រប់ស្លាកក្នុង spec.selector.matchLabels មានវត្តមាន និងតម្លៃដូចគ្នាបេះបិទនៅក្នុង spec.template.metadata.labels។",
    ],
  ],
  "kubernetes-security-analyzer": [
    [
      "Audit Kubernetes pod templates, containers, initContainers, volumes, and Secrets for container hardening weaknesses.",
      "ត្រួតពិនិត្យ pod template, container, initContainer, volume និង Secret របស់ Kubernetes ដើម្បីរកចំណុចខ្សោយសុវត្ថិភាព។",
    ],
    [
      "Surface privilege escalation paths, root execution, host namespace sharing, hostPath mounts, and plaintext Secret payloads.",
      "បង្ហាញហានិភ័យការឡើងសិទ្ធិ, ការដំណើរការជា root, ការប្រើ host namespace រួម, ការភ្ជាប់ hostPath និងទិន្នន័យ Secret ក្នុងឯកសារ។",
    ],
    [
      "Run this security posture review before approving workload changes or preparing clusters for Pod Security Standards.",
      "ដំណើរការការត្រួតពិនិត្យសុវត្ថិភាពនេះមុនអនុម័តការកែប្រែ workload ឬមុនរៀបចំ cluster សម្រាប់ Pod Security Standards។",
    ],
    [
      "Paste the Kubernetes manifest stream into source and run the scan to count and inspect each security warning by path.",
      "បិទភ្ជាប់ឯកសារ Kubernetes ចូលក្នុង source រួចដំណើរការស្កេនដើម្បីរាប់ និងពិនិត្យរាល់ការព្រមានសុវត្ថិភាពតាមទីតាំង។",
    ],
    [
      "Scan a vendor-supplied CronJob and DaemonSet bundle to flag privileged containers and hostNetwork before installation.",
      "ស្កេនកញ្ចប់ CronJob និង DaemonSet ពីភាគីទីបី ដើម្បីរក container ប្រើ privileged ឬ hostNetwork មុនពេលដំឡើង។",
    ],
    [
      "Enforce Pod Security Admission in restricted mode at the namespace level so policy violations are blocked at admission.",
      "អនុវត្ត Pod Security Admission កម្រិត restricted លើ namespace ដើម្បីឱ្យ cluster រារាំងការបំពានគោលការណ៍ដោយស្វ័យប្រវត្តិ។",
    ],
    [
      "Browser scanning complements but does not replace live OPA Gatekeeper, Kyverno, or container image CVE scanners.",
      "ការស្កេនក្នុងកម្មវិធីរុករកជួយពិនិត្យបឋម ប៉ុន្តែមិនអាចជំនួស OPA Gatekeeper, Kyverno ឬការស្កេន CVE លើ image បានទេ។",
    ],
    "kubernetes-networkpolicy-generator",
    "platform:setAllowPrivilegeEscalationToFalseAndAvoid",
    [
      "A container or initContainer enables privileged: true or omits allowPrivilegeEscalation: false in securityContext.",
      "container ឬ initContainer មួយបានបើក privileged: true ឬភ្លេចកំណត់ allowPrivilegeEscalation: false ក្នុង securityContext។",
    ],
    [
      "Remove privileged: true and explicitly set securityContext.allowPrivilegeEscalation: false on every container.",
      "ដក privileged: true ចេញ ហើយកំណត់ securityContext.allowPrivilegeEscalation: false ឱ្យច្បាស់លាស់លើគ្រប់ container។",
    ],
  ],
  "helm-values-generator": [
    [
      "Generate a clean starter Helm values.yaml mapping defining replicaCount, image coordinates, and ClusterIP service port.",
      "បង្កើតឯកសារចាប់ផ្ដើម Helm values.yaml ស្អាតដែលកំណត់ replicaCount, ព័ត៌មាន image និង port របស់ ClusterIP Service។",
    ],
    [
      "Produce predictable chart release override files without manually typing nested image and service boilerplate.",
      "ផលិតឯកសារកំណត់តម្លៃសម្រាប់ Helm chart release ដោយមិនចាំបាច់វាយរចនាសម្ព័ន្ធ image និង service ឡើងវិញដោយដៃ។",
    ],
    [
      "Use when initializing per-environment override files such as values-staging.yaml or values-prod.yaml for a Helm chart.",
      "ប្រើពេលបង្កើតឯកសារកំណត់តម្លៃតាមបរិស្ថានដូចជា values-staging.yaml ឬ values-prod.yaml សម្រាប់ Helm chart។",
    ],
    [
      "Fill imageRepository and imageTag, choose the target replicas count and service port, then generate the values YAML.",
      "បំពេញ imageRepository និង imageTag, កំណត់ចំនួន replicas និង service port រួចបង្កើតឯកសារ values YAML។",
    ],
    [
      "Create a release override file pinning ghcr.io/acme/billing tag 2.4.1 with 3 replicas and service port 8080.",
      "បង្កើតឯកសារកំណត់តម្លៃ release ដោយកំណត់ ghcr.io/acme/billing tag 2.4.1 ចំនួន 3 replicas និង service port 8080។",
    ],
    [
      "Match top-level keys to your specific chart's values.yaml structure and validate overrides with helm template before install.",
      "ផ្គូផ្គងសោថ្នាក់កំពូលឱ្យត្រូវនឹងរចនាសម្ព័ន្ធ values.yaml របស់ chart អ្នក រួចផ្ទៀងផ្ទាត់ជាមួយ helm template មុនដំឡើង។",
    ],
    [
      "Avoid putting plaintext API keys inside committed values files; inject secrets through sealed values or external stores.",
      "ជៀសវាងការដាក់ API key ជាអក្សរធម្មតាក្នុងឯកសារ values ដែល commit; ប្រើ sealed values ឬឃ្លាំងសម្ងាត់ខាងក្រៅជំនួស។",
    ],
    "helm-values-validator",
    "platform:fieldInteger",
    [
      "Either replicas or port is non-numeric, fractional, or outside its permitted integer bounds.",
      "វាល replicas ឬ port មិនមែនជាលេខ, មានទសភាគ ឬស្ថិតក្រៅដែនចំនួនគត់ដែលអនុញ្ញាត។",
    ],
    [
      "Enter a whole number between 0 and 1000 for replicas and between 1 and 65535 for port, then regenerate.",
      "បញ្ចូលចំនួនគត់ពី 0 ដល់ 1000 សម្រាប់ replicas និងពី 1 ដល់ 65535 សម្រាប់ port រួចបង្កើតម្ដងទៀត។",
    ],
  ],
  "helm-values-validator": [
    [
      "Verify that a Helm values.yaml file parses as a single YAML mapping and optionally conforms to a local values.schema.json.",
      "ផ្ទៀងផ្ទាត់ថាឯកសារ Helm values.yaml ញែកបានជា YAML mapping តែមួយ និងអាចពិនិត្យផ្ទៀងផ្ទាត់ជាមួយ values.schema.json។",
    ],
    [
      "Catch invalid override types, missing required chart keys, and accidental multi-document YAML before running helm upgrade.",
      "រកឃើញប្រភេទទិន្នន័យខុស, សោចាំបាច់របស់ chart ដែលខ្វះ និង YAML ច្រើនឯកសារដោយចៃដន្យ មុនដំណើរការ helm upgrade។",
    ],
    [
      "Use this whenever editing environment override values or testing a chart's JSON Schema contract offline in the browser.",
      "ប្រើរាល់ពេលកែសម្រួលឯកសារ values តាមបរិស្ថាន ឬសាកល្បង JSON Schema contract របស់ Helm chart ដោយគ្មានអ៊ីនធឺណិត។",
    ],
    [
      "Paste the values.yaml content into source, optionally paste a local JSON Schema into schema, and run validation.",
      "បិទភ្ជាប់ខ្លឹមសារ values.yaml ក្នុង source, បិទភ្ជាប់ JSON Schema ក្នុង schema តាមតម្រូវការ រួចដំណើរការផ្ទៀងផ្ទាត់។",
    ],
    [
      "Validate a production override mapping against values.schema.json to ensure replicaCount and image.tag satisfy schema rules.",
      "ផ្ទៀងផ្ទាត់ឯកសារ values ផលិតកម្មជាមួយ values.schema.json ដើម្បីប្រាកដថា replicaCount និង image.tag ត្រឹមត្រូវតាមច្បាប់។",
    ],
    [
      "Run helm lint and helm template locally afterward to verify Go template logic and subchart value inheritance.",
      "ដំណើរការ helm lint និង helm template លើម៉ាស៊ីនផ្ទាល់បន្ទាប់មក ដើម្បីផ្ទៀងផ្ទាត់ Go template និងការទទួលតម្លៃពី subchart។",
    ],
    [
      "The schema engine runs strictly offline without fetching remote $ref URLs, keeping private chart definitions inside the browser.",
      "កម្មវិធីផ្ទៀងផ្ទាត់ schema ដំណើរការគ្មានអ៊ីនធឺណិតដោយមិនទាញ $ref ពីចម្ងាយ ដូច្នេះរក្សាទម្រង់ chart ឯកជនក្នុងកម្មវិធីរុករក។",
    ],
    "helm-values-generator",
    "platform:helmValuesMustBeAMapping",
    [
      "The root of source parses as a YAML list, scalar string, or null rather than a key-value mapping.",
      "ឫសរបស់ source ញែកចេញជាបញ្ជី YAML, តម្លៃទោល ឬ null ជំនួសឱ្យ mapping គូសោនិងតម្លៃ។",
    ],
    [
      "Wrap top-level chart settings in a single YAML mapping of named keys and remove stray list markers or extra documents.",
      "រៀបចំការកំណត់ chart ថ្នាក់កំពូលជា YAML mapping តែមួយ ហើយដកសញ្ញាបញ្ជីលើស ឬឯកសារបន្ថែមចេញ។",
    ],
  ],
  "kustomize-config-generator": [
    [
      "Build a kustomize.config.k8s.io/v1beta1 Kustomization overlay declaring base resources, namespace, namePrefix, and patches.",
      "បង្កើតឯកសារ overlay kustomize.config.k8s.io/v1beta1 Kustomization ដែលកំណត់ resources, namespace, namePrefix និង patches។",
    ],
    [
      "Compose template-free Kubernetes environment overlays that customize shared base manifests without duplicating YAML files.",
      "ផ្សំ overlay Kubernetes តាមបរិស្ថានដោយមិនប្រើ template ដើម្បីកែសម្រួលឯកសារមូលដ្ឋានរួម ដោយមិនបាច់ចម្លង YAML ស្ទួន។",
    ],
    [
      "Use when setting up dev, staging, or production overlay directories that stamp namespaces, prefixes, or strategic patches.",
      "ប្រើពេលរៀបចំថត overlay សម្រាប់ dev, staging ឬ production ដើម្បីកំណត់ namespace, បុព្វបទឈ្មោះ ឬការប៉ះកែសម្រួល។",
    ],
    [
      "List one base path per line in resources, enter namespace and optional namePrefix, supply inline YAML in patches, and generate.",
      "រាយផ្លូវឯកសារមូលដ្ឋានមួយក្នុងមួយបន្ទាត់ក្នុង resources, បំពេញ namespace និង namePrefix, បញ្ចូល YAML ក្នុង patches រួចបង្កើត។",
    ],
    [
      "Create a staging overlay referencing ../base with namespace staging, namePrefix stg-, and an inline replica patch.",
      "បង្កើត overlay សម្រាប់ staging ដែលយោងទៅ ../base ដោយប្រើ namespace staging, namePrefix stg- និង patch កែចំនួន replica។",
    ],
    [
      "Preview the rendered manifests with kubectl kustomize and inspect transformed selectors before applying to a cluster.",
      "មើលលទ្ធផលឯកសារដែលបានផ្សំដោយប្រើ kubectl kustomize ហើយពិនិត្យ selector ដែលបានបំប្លែងមុន apply ទៅ cluster។",
    ],
    [
      "Audit every referenced base path and patch document so overlays only modify intended resources inside the target namespace.",
      "ត្រួតពិនិត្យផ្លូវមូលដ្ឋាន និងឯកសារ patch ទាំងអស់ ដើម្បីឱ្យ overlay កែសម្រួលតែធនធានគោលដៅក្នុង namespace ដែលបានកំណត់។",
    ],
    "kubernetes-manifest-validator",
    "core:duplicateKey",
    [
      "An inline patch document supplied in patches declares the same mapping key twice at the same indentation level.",
      "ឯកសារ patch ដែលបញ្ចូលក្នុងវាល patches ប្រកាសឈ្មោះសោ mapping ដូចគ្នាពីរដងនៅកម្រិតចូលបន្ទាត់តែមួយ។",
    ],
    [
      "Remove or merge duplicate keys inside patches so every inline patch parses cleanly as unambiguous YAML.",
      "លុប ឬបញ្ចូលគ្នានូវសោដែលស្ទួនក្នុង patches ដើម្បីឱ្យគ្រប់ patch ញែកបានជា YAML ច្បាស់លាស់គ្មានភាពស្រពិចស្រពិល។",
    ],
  ],
};
