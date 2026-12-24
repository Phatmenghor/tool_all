import type { YamlGuide } from "../guide";

export const application: Record<string, YamlGuide> = {
  "spring-boot-yaml-generator": [
    [
      "Generate a starter Spring Boot application.yaml with spring.application.name, server.port, and optional Actuator web exposure.",
      "បង្កើតឯកសារ Spring Boot application.yaml មូលដ្ឋាន ដែលមាន spring.application.name, server.port និងជម្រើសបើក Actuator web exposure។",
    ],
    [
      "Scaffold clean, nested Spring Boot YAML keys without hand-indenting server and management.endpoints blocks.",
      "រៀបចំគ្រោងសោ Spring Boot YAML ដែលមានស្រទាប់ស្អាត ដោយមិនបាច់ចូលបន្ទាត់ប្លុក server និង management.endpoints ដោយដៃ។",
    ],
    [
      "Start with this builder when bootstrapping a new Spring Boot microservice or exposing health and info probes.",
      "ចាប់ផ្ដើមពីឧបករណ៍នេះពេលបង្កើត Spring Boot microservice ថ្មី ឬបើក endpoint health និង info សម្រាប់ពិនិត្យសុខភាពសេវា។",
    ],
    [
      "Type your service identifier in applicationName, pick a TCP listener in port, and toggle includeActuator for health endpoints.",
      "បញ្ចូលឈ្មោះសេវាក្នុង applicationName កំណត់ច្រកស្តាប់ TCP ក្នុង port ហើយបើក ឬបិទ includeActuator សម្រាប់ health endpoints។",
    ],
    [
      "Produce an application.yaml for an orders-service listening on port 8080 with Actuator health and info endpoints enabled.",
      "បង្កើត application.yaml សម្រាប់ orders-service ដែលស្តាប់លើ port 8080 ដោយបើកដំណើរការ Actuator health និង info endpoints។",
    ],
    [
      "Keep Actuator exposure minimal—such as health and info—and bind sensitive management endpoints to a separate internal port.",
      "បើកតែ Actuator endpoints ចាំបាច់ដូចជា health និង info ហើយដាក់ management endpoints សំខាន់ៗលើ port ខាងក្នុងដាច់ដោយឡែក។",
    ],
    [
      "Never place database passwords or JWT signing keys directly in application.yaml; reference environment placeholders instead.",
      "កុំដាក់ពាក្យសម្ងាត់មូលដ្ឋានទិន្នន័យ ឬសោ JWT ផ្ទាល់ក្នុង application.yaml; សូមយោងតាម environment placeholders ជំនួសវិញ។",
    ],
    "spring-boot-yaml-validator",
    "platform:use1APortFrom0",
    [
      "The port option is not an integer within the allowed TCP port range of 0 through 65535.",
      "ជម្រើស port មិនមែនជាចំនួនគត់ក្នុងជួរច្រក TCP ដែលអនុញ្ញាតពី 0 ដល់ 65535។",
    ],
    [
      "Enter a whole number such as 8080 or 0 for an ephemeral port, then regenerate the Spring Boot YAML.",
      "បញ្ចូលចំនួនគត់ដូចជា 8080 ឬ 0 សម្រាប់ច្រកបណ្ដោះអាសន្ន រួចបង្កើត Spring Boot YAML ម្ដងទៀត។",
    ],
  ],
  "spring-boot-yaml-validator": [
    [
      "Check single- or multi-document Spring Boot application.yaml files for valid server.port bounds and profile activation rules.",
      "ត្រួតពិនិត្យឯកសារ Spring Boot application.yaml មួយ ឬច្រើនផ្នែក ដើម្បីរកកំហុសជួរ server.port និងច្បាប់បើក profile។",
    ],
    [
      "Detect deprecated spring.profiles keys and illegal spring.profiles.active overrides inside profile-activated documents early.",
      "រកឃើញសោ spring.profiles ចាស់ និងការកំណត់ spring.profiles.active ដែលហាមឃាត់ក្នុងឯកសារបើកតាម profile តាំងពីមុនដំណើរការ។",
    ],
    [
      "Validate application.yaml whenever upgrading Spring Boot versions or consolidating multiple profile blocks into one file.",
      "ផ្ទៀងផ្ទាត់ application.yaml រាល់ពេលដំឡើងកំណែ Spring Boot ឬបញ្ចូលប្លុក profile ច្រើនទៅក្នុងឯកសារតែមួយ។",
    ],
    [
      "Paste your single or multi-document Spring configuration into source and run the check to inspect per-document findings.",
      "បិទភ្ជាប់ការកំណត់ Spring មួយ ឬច្រើនឯកសារទៅក្នុង source រួចដំណើរការពិនិត្យដើម្បីមើលលទ្ធផលតាមឯកសារនីមួយៗ។",
    ],
    [
      "Verify that a three-document application.yaml uses spring.config.activate.on-profile cleanly and allows ${PORT:8080} placeholders.",
      "ផ្ទៀងផ្ទាត់ថា application.yaml បីផ្នែកប្រើ spring.config.activate.on-profile ត្រឹមត្រូវ និងគាំទ្រ placeholder ${PORT:8080}។",
    ],
    [
      "Start the Spring Boot app with --debug after passing local checks to confirm final property-source precedence across jars.",
      "ដំណើរការកម្មវិធី Spring Boot ជាមួយ --debug ក្រោយឆ្លងកាត់ការពិនិត្យមូលដ្ឋាន ដើម្បីបញ្ជាក់លំដាប់អាទិភាព property-source។",
    ],
    [
      "Scrub real credentials from application.yaml before sharing diagnostic outputs or committing environment overrides.",
      "លុបព័ត៌មានសម្ងាត់ពិតចេញពី application.yaml មុនចែករំលែកលទ្ធផលវិនិច្ឆ័យ ឬ commit ការកំណត់តាមបរិស្ថាន។",
    ],
    "spring-boot-yaml-generator",
    "platform:springConfigurationDocumentsMustBeMappings",
    [
      "One of the YAML documents in source parses as a list or scalar value rather than a key-value mapping.",
      "ឯកសារ YAML ណាមួយក្នុង source ញែកបានជាបញ្ជី ឬតម្លៃ scalar ជំនួសឱ្យ mapping សោ និងតម្លៃ។",
    ],
    [
      "Ensure every --- separated document in source starts with mapping keys such as server or spring, then rerun.",
      "ត្រូវប្រាកដថាគ្រប់ឯកសារដែលបំបែកដោយ --- ក្នុង source ចាប់ផ្ដើមដោយសោ mapping ដូចជា server ឬ spring រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "spring-boot-properties-converter": [
    [
      "Convert Spring Boot configuration between hierarchical YAML and flat key=value application.properties while preserving key spelling.",
      "បម្លែងការកំណត់ Spring Boot រវាង YAML តាមស្រទាប់ និង application.properties បែប key=value ដោយរក្សារបៀបសរសេរសោដើម។",
    ],
    [
      "Migrate legacy application.properties files into readable YAML or flatten YAML back into Java properties safely.",
      "ផ្ទេរឯកសារ application.properties ចាស់ទៅជា YAML ងាយអាន ឬពង្រាប YAML ត្រឡប់ទៅ Java properties ដោយសុវត្ថិភាព។",
    ],
    [
      "Use this converter when standardizing configuration format across microservices or integrating tooling that expects properties.",
      "ប្រើកម្មវិធីបម្លែងនេះពេលធ្វើស្តង់ដារទម្រង់កំណត់ឆ្លង microservice ឬភ្ជាប់ជាមួយឧបករណ៍ដែលទាមទារឯកសារ properties។",
    ],
    [
      "Paste a single configuration document into source and choose properties or yaml in target to select conversion direction.",
      "បិទភ្ជាប់ឯកសារកំណត់តែមួយក្នុង source ហើយជ្រើស properties ឬ yaml ក្នុង target ដើម្បីកំណត់ទិសដៅបម្លែង។",
    ],
    [
      "Translate a Spring datasource and JPA properties snippet into nested application.yaml while keeping kebab-case keys intact.",
      "បម្លែងបំណែក datasource និង JPA properties របស់ Spring ទៅជា application.yaml តាមស្រទាប់ដោយរក្សាសោ kebab-case ដដែល។",
    ],
    [
      "Review conversion notes carefully because Java properties store all values as strings and omit YAML comments.",
      "អានកំណត់សម្គាល់ការបម្លែងឱ្យច្បាស់ ព្រោះ Java properties រក្សាតម្លៃទាំងអស់ជាខ្សែអក្សរ ហើយមិនរក្សាមតិយោបល់ YAML ទេ។",
    ],
    [
      "Check converted files for placeholder quoting and keep production secrets out of converted artifacts before committing.",
      "ពិនិត្យសញ្ញាសម្រង់លើ placeholder ក្នុងឯកសារដែលបានបម្លែង ហើយកុំដាក់ព័ត៌មានសម្ងាត់ production មុនពេល commit។",
    ],
    "spring-boot-yaml-validator",
    "platform:convertEachProfileDocumentSeparatelyTo",
    [
      "The properties input in source contains #--- multi-document profile separators that cannot be safely flattened in one pass.",
      "ទិន្នន័យ properties ក្នុង source មានសញ្ញាបំបែក #--- សម្រាប់ profile ច្រើន ដែលមិនអាចបម្លែងក្នុងពេលតែមួយដោយសុវត្ថិភាព។",
    ],
    [
      "Split each #--- profile section into its own run and recombine the converted YAML sections with --- dividers.",
      "បំបែកផ្នែក profile #--- នីមួយៗមកបម្លែងដាច់ដោយឡែក រួចផ្គុំផ្នែក YAML ដែលបានបម្លែងដោយប្រើសញ្ញា --- ឡើងវិញ។",
    ],
  ],
  "spring-boot-profile-generator": [
    [
      "Build a two-document Spring Boot application.yaml pairing base defaults with a profile-activated override block.",
      "បង្កើត application.yaml ពីរផ្នែកសម្រាប់ Spring Boot ដែលផ្គូផ្គងការកំណត់មូលដ្ឋានជាមួយប្លុកជាន់លើដែលបើកតាម profile។",
    ],
    [
      "Generate modern Spring Boot 2.4+ multi-document YAML using spring.config.activate.on-profile instead of legacy keys.",
      "បង្កើត multi-document YAML តាមស្តង់ដារ Spring Boot 2.4+ ដោយប្រើ spring.config.activate.on-profile ជំនួសសោជំនាន់ចាស់។",
    ],
    [
      "Use this builder when separating local dev, stage, or prod port bindings inside a single application.yaml file.",
      "ប្រើឧបករណ៍នេះពេលបំបែកការកំណត់ port សម្រាប់ dev, stage ឬ prod នៅក្នុងឯកសារ application.yaml តែមួយ។",
    ],
    [
      "Configure applicationName and base port, select dev, stage, or prod in profile, and assign the override in profilePort.",
      "កំណត់ applicationName និង port មូលដ្ឋាន ជ្រើស dev, stage ឬ prod ក្នុង profile ហើយបញ្ចូល port ជាន់លើក្នុង profilePort។",
    ],
    [
      "Generate a base service listening on 8080 with a dev profile section that overrides server.port to 8081.",
      "បង្កើតសេវាមូលដ្ឋានស្តាប់លើ 8080 ជាមួយផ្នែក dev profile ដែលកំណត់ជាន់លើ server.port ទៅ 8081។",
    ],
    [
      "Avoid putting spring.profiles.active inside the second document because Spring Boot rejects nested activation changes.",
      "កុំដាក់ spring.profiles.active ក្នុងឯកសារទីពីរ ព្រោះ Spring Boot បដិសេធការផ្លាស់ប្ដូរ profile សកម្មនៅក្នុងប្លុកតាមលក្ខខណ្ឌ។",
    ],
    [
      "Keep prod credentials in external secret mounts or environment variables rather than inside the prod profile document.",
      "រក្សាទុកព័ត៌មានសម្ងាត់ prod ក្នុង secret mounts ខាងក្រៅ ឬអថេរបរិស្ថាន ជំនួសការដាក់ក្នុងឯកសារ prod profile។",
    ],
    "spring-boot-yaml-validator",
    "platform:use1APortFrom0",
    [
      "Either port or profilePort was entered outside the valid integer range of 0 to 65535.",
      "តម្លៃ port ឬ profilePort ត្រូវបានបញ្ចូលនៅក្រៅជួរចំនួនគត់ត្រឹមត្រូវពី 0 ដល់ 65535។",
    ],
    [
      "Set both port and profilePort to integers between 0 and 65535, such as 8080 and 8081, then generate again.",
      "កំណត់ទាំង port និង profilePort ជាចំនួនគត់ចន្លោះ 0 និង 65535 ដូចជា 8080 និង 8081 រួចបង្កើតម្ដងទៀត។",
    ],
  ],
  "openapi-yaml-generator": [
    [
      "Create a valid OpenAPI 3.0.3 or 3.1.0 YAML skeleton with info metadata, an HTTP operation, and inferred path parameters.",
      "បង្កើតគ្រោង OpenAPI 3.0.3 ឬ 3.1.0 YAML ដែលមានទិន្នន័យ info, ប្រតិបត្តិការ HTTP និងប៉ារ៉ាម៉ែត្រផ្លូវដែលបង្កើតស្វ័យប្រវត្តិ។",
    ],
    [
      "Bootstrap contract-first REST API definitions without manually wiring required path parameter declarations and responses.",
      "ចាប់ផ្ដើមការកំណត់ REST API បែប contract-first ដោយមិនបាច់សរសេរការប្រកាស path parameters និង responses ដោយដៃ។",
    ],
    [
      "Reach for this generator when starting a new REST endpoint specification or prototyping an OpenAPI 3.1 contract.",
      "ប្រើឧបករណ៍នេះពេលចាប់ផ្ដើមសរសេរ specification សម្រាប់ REST endpoint ថ្មី ឬសាកល្បងគ្រោង OpenAPI 3.1។",
    ],
    [
      "Fill in title and apiVersion, select 3.0.3 or 3.1.0 in specVersion, set route with any {param} segments, and pick method.",
      "បំពេញ title និង apiVersion ជ្រើស 3.0.3 ឬ 3.1.0 ក្នុង specVersion កំណត់ផ្លូវ {param} ក្នុង route ហើយជ្រើស method។",
    ],
    [
      "Scaffold an OpenAPI 3.1.0 GET /orders/{orderId} endpoint with orderId automatically marked as a required string path parameter.",
      "បង្កើតគ្រោង OpenAPI 3.1.0 សម្រាប់ GET /orders/{orderId} ដែលកំណត់ orderId ជា required string path parameter ដោយស្វ័យប្រវត្តិ។",
    ],
    [
      "Expand the generated 200 response with typed media schemas, error status codes, and reusable components before publishing.",
      "ពង្រីកការឆ្លើយតប 200 ដោយបន្ថែម media schemas, លេខកូដកំហុស និង components ដែលប្រើឡើងវិញបានមុនផ្សព្វផ្ទាត់។",
    ],
    [
      "Declare explicit components.securitySchemes and omit real authorization tokens from example payloads in the spec.",
      "ប្រកាស components.securitySchemes ឱ្យច្បាស់ ហើយកុំដាក់ authorization token ពិតក្នុងឧទាហរណ៍ payload នៃឯកសារ spec។",
    ],
    "openapi-yaml-validator",
    "platform:routeMustStartWithAndContain",
    [
      "The route field either does not start with a forward slash / or includes spaces or line breaks.",
      "វាល route មិនបានចាប់ផ្ដើមដោយសញ្ញា / ឬមានដកឃ្លា ឬបន្ទាត់ថ្មីនៅខាងក្នុង។",
    ],
    [
      "Prefix route with / and remove whitespace—for example /v1/items/{id}—then regenerate the OpenAPI YAML.",
      "ចាប់ផ្ដើម route ដោយសញ្ញា / ហើយដកដកឃ្លាចេញ ឧទាហរណ៍ /v1/items/{id} រួចបង្កើត OpenAPI YAML ម្ដងទៀត។",
    ],
  ],
  "openapi-yaml-validator": [
    [
      "Validate OpenAPI 3.0.x and 3.1.x YAML offline for version format, paths, unique operationIds, parameters, responses, and #/ refs.",
      "ផ្ទៀងផ្ទាត់ OpenAPI 3.0.x និង 3.1.x YAML ក្រៅបណ្ដាញ លើកំណែ paths, operationId មិនស្ទួន ប៉ារ៉ាម៉ែត្រ responses និង #/ refs។",
    ],
    [
      "Catch broken internal $ref pointers, missing path parameters, and duplicate operationIds before code generation fails.",
      "ចាប់កំហុស $ref ខាងក្នុងដែលខូច ការខ្វះ path parameters និង operationId ស្ទួនមុនពេលការបង្កើតកូដ SDK បរាជ័យ។",
    ],
    [
      "Run this validator after editing API routes, renaming component schemas, or upgrading a specification from 3.0 to 3.1.",
      "ដំណើរការឧបករណ៍ផ្ទៀងផ្ទាត់នេះក្រោយកែ API routes ប្ដូរឈ្មោះ component schemas ឬដំឡើងកំណែ specification ពី 3.0 ទៅ 3.1។",
    ],
    [
      "Paste the complete OpenAPI YAML document into source and run validation to inspect every error path and warning.",
      "បិទភ្ជាប់ឯកសារ OpenAPI YAML ទាំងមូលទៅក្នុង source រួចដំណើរការផ្ទៀងផ្ទាត់ដើម្បីពិនិត្យផ្លូវកំហុស និងការព្រមានទាំងអស់។",
    ],
    [
      "Spot a missing required path parameter definition for /users/{userId} and a dangling #/components/schemas/User pointer.",
      "រកឃើញការខ្វះការប្រកាស path parameter ចាំបាច់សម្រាប់ /users/{userId} និងសេចក្ដីយោង #/components/schemas/User ដែលមិនមាន។",
    ],
    [
      "Use Redocly CLI or Spectral in CI as a follow-up when your specification splits schemas across external files.",
      "ប្រើ Redocly CLI ឬ Spectral ក្នុង CI បន្ថែម នៅពេល specification របស់អ្នកបំបែក schemas ទៅក្នុងឯកសារខាងក្រៅច្រើន។",
    ],
    [
      "External $ref URLs are never fetched by this browser tool; verify server URLs and scrub internal hostnames before sharing.",
      "ឧបករណ៍នេះមិនទាញយក URL $ref ខាងក្រៅឡើយ; សូមពិនិត្យ server URLs និងលុបឈ្មោះ host ខាងក្នុងមុនចែករំលែក។",
    ],
    "swagger-yaml-viewer",
    "platform:openapiDocumentsMustBeMappings",
    [
      "The YAML submitted in source is not a top-level mapping object with openapi, info, and paths keys.",
      "YAML ដែលបានបញ្ចូលក្នុង source មិនមែនជា mapping ថ្នាក់កំពូលដែលមានសោ openapi, info និង paths ទេ។",
    ],
    [
      "Provide a single OpenAPI YAML mapping document without leading sequence markers or extra --- documents, then rerun.",
      "ផ្ដល់ឯកសារ OpenAPI YAML mapping តែមួយដោយគ្មានសញ្ញាបញ្ជីខាងដើម ឬឯកសារ --- បន្ថែម រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "swagger-yaml-viewer": [
    [
      "Browse and search HTTP operations, parameters, and status codes from an OpenAPI 3.0.x or 3.1.x YAML specification offline.",
      "រុករក និងស្វែងរកប្រតិបត្តិការ HTTP, ប៉ារ៉ាម៉ែត្រ និងកូដឆ្លើយតបពីឯកសារ OpenAPI 3.0.x ឬ 3.1.x YAML ដោយគ្មានអ៊ីនធឺណិត។",
    ],
    [
      "Inspect endpoint summaries and validation findings side by side without sending live HTTP requests or loading remote UIs.",
      "ពិនិត្យសេចក្ដីសង្ខេប endpoint និងលទ្ធផលផ្ទៀងផ្ទាត់ទន្ទឹមគ្នា ដោយមិនផ្ញើសំណើ HTTP ផ្ទាល់ ឬផ្ទុក UI ពីចម្ងាយ។",
    ],
    [
      "Open this viewer when reviewing a teammate's OpenAPI pull request or locating a specific route in a large spec.",
      "បើកកម្មវិធីមើលនេះពេលពិនិត្យ OpenAPI pull request របស់សមាជិកក្រុម ឬស្វែងរក route ជាក់លាក់ក្នុងឯកសារ spec ធំ។",
    ],
    [
      "Paste the OpenAPI YAML into source and optionally type a path, HTTP method, or summary keyword into search to filter.",
      "បិទភ្ជាប់ OpenAPI YAML ទៅក្នុង source ហើយអាចវាយផ្លូវ វិធីសាស្ត្រ HTTP ឬពាក្យសង្ខេបក្នុង search ដើម្បីច្រោះលទ្ធផល។",
    ],
    [
      "Filter a 40-endpoint billing API specification by typing POST or invoices into search to inspect request parameters.",
      "ច្រោះឯកសារ billing API ដែលមាន 40 endpoints ដោយវាយ POST ឬ invoices ក្នុង search ដើម្បីពិនិត្យប៉ារ៉ាម៉ែត្រសំណើ។",
    ],
    [
      "Clear search to confirm total operation coverage and fix any reported OpenAPI structural findings before publishing docs.",
      "សម្អាត search ដើម្បីពិនិត្យប្រតិបត្តិការទាំងអស់ ហើយជួសជុលកំហុសរចនាសម្ព័ន្ធ OpenAPI មុនផ្សព្វផ្ទាត់ឯកសារ។",
    ],
    [
      "Because Try-It-Out is disabled locally, no credentials or network calls leave your browser; still review server URLs before testing.",
      "ដោយសារ Try-It-Out ត្រូវបានបិទ គ្មានព័ត៌មានសម្ងាត់ ឬការហៅបណ្ដាញចេញពីកម្មវិធីរុករកទេ; ប៉ុន្តែនៅតែត្រូវពិនិត្យ server URLs។",
    ],
    "openapi-yaml-validator",
    "platform:openapiDocumentsMustBeMappings",
    [
      "The pasted source did not parse as a single OpenAPI root mapping containing info and paths sections.",
      "ខ្លឹមសារដែលបិទភ្ជាប់ក្នុង source មិនអាចញែកជា OpenAPI root mapping តែមួយដែលមានផ្នែក info និង paths ទេ។",
    ],
    [
      "Paste one valid OpenAPI 3.0 or 3.1 YAML mapping into source and clear any extra document separators before viewing.",
      "បិទភ្ជាប់ OpenAPI 3.0 ឬ 3.1 YAML mapping ត្រឹមត្រូវមួយក្នុង source និងដកសញ្ញាបំបែកឯកសារលើសមុនពិនិត្យ។",
    ],
  ],
  "asyncapi-yaml-generator": [
    [
      "Generate an AsyncAPI 2.6.0 or 3.0.0 YAML contract defining event channels, typed message payloads, and send/receive operations.",
      "បង្កើតកិច្ចសន្យា AsyncAPI 2.6.0 ឬ 3.0.0 YAML ដែលកំណត់ event channels, message payloads មានប្រភេទ និងប្រតិបត្តិការ send/receive។",
    ],
    [
      "Switch smoothly between AsyncAPI 2.x publish/subscribe channel layouts and AsyncAPI 3.0 separated operations with $ref links.",
      "ប្ដូរបានយ៉ាងស្រួលរវាងប្លង់ publish/subscribe របស់ AsyncAPI 2.x និង operations ដាច់ដោយឡែកជាមួយ $ref របស់ AsyncAPI 3.0។",
    ],
    [
      "Use this builder when documenting a new Kafka topic, AMQP queue, MQTT topic, or WebSocket event stream.",
      "ប្រើឧបករណ៍នេះពេលសរសេរឯកសារសម្រាប់ Kafka topic, AMQP queue, MQTT topic ឬស្ទ្រីមព្រឹត្តិការណ៍ WebSocket ថ្មី។",
    ],
    [
      "Set title and apiVersion, choose 2.6.0 or 3.0.0 in specVersion, name the topic in channel, and select send or receive in direction.",
      "កំណត់ title និង apiVersion ជ្រើស 2.6.0 ឬ 3.0.0 ក្នុង specVersion ដាក់ឈ្មោះក្នុង channel ហើយជ្រើស send ឬ receive ក្នុង direction។",
    ],
    [
      "Draft an AsyncAPI 3.0.0 specification for an orders.created channel where the service performs a send operation.",
      "ព្រាង AsyncAPI 3.0.0 specification សម្រាប់ channel orders.created ដែលសេវាអនុវត្តប្រតិបត្តិការ send។",
    ],
    [
      "Check the difference between 2.x and 3.0 semantics carefully: 3.0 uses send/receive from the application's own perspective.",
      "ពិនិត្យភាពខុសគ្នារវាងអត្ថន័យ 2.x និង 3.0 ឱ្យច្បាស់៖ 3.0 ប្រើ send/receive តាមទស្សនៈរបស់កម្មវិធីផ្ទាល់។",
    ],
    [
      "Document broker security schemes under components and never embed live broker credentials inside server definitions.",
      "កត់ត្រាវិធីសាស្ត្រសុវត្ថិភាព broker ក្រោម components ហើយកុំដាក់ព័ត៌មានចូល broker ផ្ទាល់ក្នុងការកំណត់ servers។",
    ],
    "asyncapi-yaml-validator",
    "platform:aNonemptyStringIsRequired",
    [
      "One of the required AsyncAPI generator fields such as title, apiVersion, or channel was blank or invalid.",
      "វាលចាំបាច់ណាមួយរបស់ AsyncAPI generator ដូចជា title, apiVersion ឬ channel មានតម្លៃទទេ ឬមិនត្រឹមត្រូវ។",
    ],
    [
      "Enter non-empty strings for title, apiVersion, and channel, then choose a valid specVersion and direction.",
      "បញ្ចូលខ្សែអក្សរមិនទទេសម្រាប់ title, apiVersion និង channel រួចជ្រើស specVersion និង direction ដែលត្រឹមត្រូវ។",
    ],
  ],
  "asyncapi-yaml-validator": [
    [
      "Inspect AsyncAPI 2.x and 3.x YAML documents for required info fields, channel structures, operation actions, and local #/ refs.",
      "ត្រួតពិនិត្យឯកសារ AsyncAPI 2.x និង 3.x YAML លើវាល info ចាំបាច់ រចនាសម្ព័ន្ធ channel សកម្មភាព operation និង #/ refs ក្នុងឯកសារ។",
    ],
    [
      "Verify that AsyncAPI 2.x publish/subscribe messages and AsyncAPI 3.x operation channel references stay internally consistent.",
      "ផ្ទៀងផ្ទាត់ថាសារ publish/subscribe របស់ AsyncAPI 2.x និងសេចក្ដីយោង channel របស់ AsyncAPI 3.x ស្របគ្នានៅក្នុងឯកសារ។",
    ],
    [
      "Run this check after refactoring event schemas, migrating from AsyncAPI 2.6 to 3.0, or editing message references.",
      "ដំណើរការការពិនិត្យនេះក្រោយកែ event schemas, ផ្ទេរពី AsyncAPI 2.6 ទៅ 3.0 ឬកែសម្រួលសេចក្ដីយោងសារ។",
    ],
    [
      "Paste the AsyncAPI YAML file into source and execute validation to list version, channel, operation, and $ref diagnostics.",
      "បិទភ្ជាប់ឯកសារ AsyncAPI YAML ទៅក្នុង source ហើយដំណើរការផ្ទៀងផ្ទាត់ដើម្បីពិនិត្យរោគវិនិច្ឆ័យកំណែ channel, operation និង $ref។",
    ],
    [
      "Catch an AsyncAPI 3.0 operation whose channel.$ref points to a renamed channel key or uses publish instead of send.",
      "ចាប់កំហុស operation របស់ AsyncAPI 3.0 ដែល channel.$ref ចង្អុលទៅឈ្មោះ channel ចាស់ ឬប្រើ publish ជំនួស send។",
    ],
    [
      "Follow browser validation with the official AsyncAPI CLI when validating Kafka, AMQP, MQTT bindings, or Avro payloads.",
      "ប្រើ AsyncAPI CLI ផ្លូវការបន្ថែម នៅពេលផ្ទៀងផ្ទាត់ protocol bindings សម្រាប់ Kafka, AMQP, MQTT ឬ payload ទម្រង់ Avro។",
    ],
    [
      "External $ref targets remain unresolved offline; keep internal broker hostnames and credentials out of shared specs.",
      "គោលដៅ $ref ខាងក្រៅមិនត្រូវបានទាញយកក្រៅបណ្ដាញឡើយ; សូមលុបឈ្មោះ broker ខាងក្នុង និងព័ត៌មានសម្ងាត់មុនចែករំលែក។",
    ],
    "asyncapi-yaml-generator",
    "platform:asyncapiDocumentsMustBeMappings",
    [
      "The YAML pasted into source parses as a sequence or primitive instead of a root AsyncAPI mapping.",
      "YAML ដែលបានបិទភ្ជាប់ក្នុង source ញែកបានជា sequence ឬតម្លៃមូលដ្ឋានជំនួសឱ្យ AsyncAPI mapping ថ្នាក់កំពូល។",
    ],
    [
      "Supply a single mapping containing asyncapi, info, and channels (plus operations for 3.x), then rerun validation.",
      "ផ្ដល់ mapping តែមួយដែលមាន asyncapi, info និង channels (ព្រមទាំង operations សម្រាប់ 3.x) រួចផ្ទៀងផ្ទាត់ម្ដងទៀត។",
    ],
  ],
  "traefik-config-generator": [
    [
      "Produce a Traefik dynamic HTTP file-provider YAML wiring a Host router rule, optional TLS block, and loadBalancer backend.",
      "បង្កើតឯកសារ Traefik dynamic HTTP file-provider YAML ដែលភ្ជាប់ច្បាប់ Host router, ប្លុក TLS ជាជម្រើស និង loadBalancer backend។",
    ],
    [
      "Generate properly escaped Traefik Host(`...`) routing syntax and matching service names without manual typos.",
      "បង្កើតវាក្យសម្ពន្ធ Host(`...`) របស់ Traefik ដែលមានសញ្ញាត្រឹមត្រូវ និងឈ្មោះសេវាត្រូវគ្នា ដោយជៀសវាងកំហុសវាយអក្សរ។",
    ],
    [
      "Use this builder when adding a reverse-proxy route to Traefik's dynamic configuration directory.",
      "ប្រើឧបករណ៍នេះពេលបន្ថែមផ្លូវ reverse-proxy ថ្មីទៅក្នុងថតការកំណត់ dynamic របស់ Traefik។",
    ],
    [
      "Provide a router key in name, enter the literal DNS domain in host, set the backend in upstreamUrl, and toggle tls.",
      "បញ្ចូលឈ្មោះ router ក្នុង name ដាក់ឈ្មោះដែន DNS ក្នុង host កំណត់ម៉ាស៊ីនមេខាងក្រោយក្នុង upstreamUrl ហើយបើក ឬបិទ tls។",
    ],
    [
      "Create a dynamic route forwarding TLS traffic for api.example.com to an internal http://api-service:8080 backend.",
      "បង្កើត dynamic route ដែលបញ្ជូនចរាចរណ៍ TLS សម្រាប់ api.example.com ទៅកាន់ http://api-service:8080 ខាងក្នុង។",
    ],
    [
      "Attach a certResolver or certificate store under tls and restrict entryPoints to websecure before deploying to production.",
      "បន្ថែម certResolver ឬឃ្លាំងវិញ្ញាបនបត្រក្រោម tls ហើយកំណត់ entryPoints ទៅ websecure មុនដាក់ដំណើរការលើ production។",
    ],
    [
      "Keep host as a literal domain without backticks or operators so untrusted input cannot inject extra Traefik matcher clauses.",
      "រក្សា host ជាឈ្មោះដែនធម្មតាដោយគ្មាន backtick ឬសញ្ញាប្រមាណវិធី ដើម្បីការពារការចាក់បញ្ចូលច្បាប់ router បន្ថែមក្នុង Traefik។",
    ],
    "yaml-validator",
    "platform:provideALiteralHostNameAnd",
    [
      "Either host contains spaces, backticks, or URI schemes, or name uses characters outside letters, digits, dashes, and underscores.",
      "វាល host មានដកឃ្លា backtick ឬ scheme URL ឬវាល name ប្រើតួអក្សរក្រៅពីអក្សរ លេខ សញ្ញាដក និងគូសក្រោម។",
    ],
    [
      "Enter a bare hostname like app.example.com in host and a simple identifier like app_web in name, then run again.",
      "បញ្ចូលឈ្មោះ host សុទ្ធដូចជា app.example.com ក្នុង host និងឈ្មោះសម្គាល់សាមញ្ញដូចជា app_web ក្នុង name រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "haproxy-data-plane-api-config-generator": [
    [
      "Build a config_version 2 HAProxy Data Plane API YAML specifying bind host, port, userlist, config path, and systemd reload.",
      "បង្កើតឯកសារ HAProxy Data Plane API YAML កំណែ 2 ដែលកំណត់ host, port, userlist, ផ្លូវឯកសារកំណត់ និងការ reload តាម systemd។",
    ],
    [
      "Generate a clean dataplaneapi.yml baseline without guessing nested dataplaneapi and haproxy reload schema keys.",
      "បង្កើតឯកសារ dataplaneapi.yml មូលដ្ឋានស្អាត ដោយមិនបាច់ស្មានឈ្មោះសោស្រទាប់ក្នុងរបស់ dataplaneapi និងការ reload របស់ haproxy។",
    ],
    [
      "Reach for this generator when provisioning HAProxy Data Plane API v2 alongside an existing HAProxy server.",
      "ប្រើឧបករណ៍នេះពេលដំឡើង HAProxy Data Plane API v2 ជាមួយម៉ាស៊ីនមេ HAProxy ដែលមានស្រាប់។",
    ],
    [
      "Set the listen address in host, choose a numeric port, specify the HAProxy path in configurationFile, and name userList.",
      "កំណត់អាសយដ្ឋានស្តាប់ក្នុង host ជ្រើសលេខច្រកក្នុង port បញ្ជាក់ផ្លូវឯកសារក្នុង configurationFile ហើយកំណត់ឈ្មោះក្នុង userList។",
    ],
    [
      "Configure Data Plane API on 127.0.0.1:5555 managing /etc/haproxy/haproxy.cfg with credentials sourced from the dataplaneapi userlist.",
      "កំណត់ Data Plane API លើ 127.0.0.1:5555 ដើម្បីគ្រប់គ្រង /etc/haproxy/haproxy.cfg ដោយប្រើគណនីពី userlist ឈ្មោះ dataplaneapi។",
    ],
    [
      "Verify that the named userList exists in haproxy.cfg and that the systemd service unit matches your distribution paths.",
      "ផ្ទៀងផ្ទាត់ថា userList ដែលបានដាក់ឈ្មោះមានក្នុង haproxy.cfg ហើយសេវា systemd ត្រូវនឹងផ្លូវប្រព័ន្ធប្រតិបត្តិការរបស់អ្នក។",
    ],
    [
      "Bind the API to loopback 127.0.0.1 or a TLS-protected management network so unauthenticated callers cannot reconfigure HAProxy.",
      "ភ្ជាប់ API ទៅ loopback 127.0.0.1 ឬបណ្ដាញគ្រប់គ្រងដែលមាន TLS ដើម្បីការពារការកែការកំណត់ HAProxy ដោយគ្មានសិទ្ធិ។",
    ],
    "yaml-validator",
    "platform:expectedAPortFrom1To",
    [
      "The port setting is zero, negative, non-numeric, or higher than the maximum TCP port 65535.",
      "ការកំណត់ port មានតម្លៃសូន្យ អវិជ្ជមាន មិនមែនជាលេខ ឬខ្ពស់ជាងច្រក TCP អតិបរមា 65535។",
    ],
    [
      "Enter an integer between 1 and 65535 in port—such as the default 5555—and regenerate dataplaneapi.yml.",
      "បញ្ចូលចំនួនគត់ចន្លោះ 1 ដល់ 65535 ក្នុង port ដូចជាលំនាំដើម 5555 រួចបង្កើត dataplaneapi.yml ម្ដងទៀត។",
    ],
  ],
  "cloudformation-template-generator": [
    [
      "Wrap a validated YAML Resources mapping into an AWS CloudFormation template while preserving !Ref and !Sub intrinsic tags.",
      "រុំ Resources mapping ជា YAML ដែលបានផ្ទៀងផ្ទាត់រួចទៅជា AWS CloudFormation template ដោយរក្សា tag !Ref និង !Sub ដដែល។",
    ],
    [
      "Assemble AWSTemplateFormatVersion 2010-09-09 templates from a resource map while checking logical IDs and required properties.",
      "បង្កើត template កំណែ AWSTemplateFormatVersion 2010-09-09 ពីបញ្ជីធនធាន ព្រមទាំងពិនិត្យ logical ID និងលក្ខណៈសម្បត្តិចាំបាច់។",
    ],
    [
      "Use this tool when promoting a quick YAML resource snippet into a complete deployable CloudFormation stack template.",
      "ប្រើឧបករណ៍នេះពេលបំប្លែងបំណែកធនធាន YAML ខ្លីទៅជា CloudFormation stack template ពេញលេញសម្រាប់ដាក់ដំណើរការ។",
    ],
    [
      "Paste a single YAML mapping of logical resource IDs and Type/Properties blocks into source and run generation.",
      "បិទភ្ជាប់ YAML mapping តែមួយដែលមាន logical resource IDs និងប្លុក Type/Properties ទៅក្នុង source រួចដំណើរការបង្កើត។",
    ],
    [
      "Turn an S3 bucket and SQS queue mapping using !GetAtt into a complete CloudFormation YAML template ready for staging.",
      "បម្លែង mapping សម្រាប់ S3 bucket និង SQS queue ដែលប្រើ !GetAtt ទៅជា CloudFormation YAML template ពេញលេញ។",
    ],
    [
      "Review any warning for resource types outside the built-in 10-resource profile and verify full templates with cfn-lint.",
      "ពិនិត្យការព្រមានសម្រាប់ប្រភេទធនធានក្រៅទម្រង់ ១០ ប្រភេទដែលមានស្រាប់ ហើយផ្ទៀងផ្ទាត់ពេញលេញជាមួយ cfn-lint។",
    ],
    [
      "Use CloudFormation Parameters with NoEcho or Secrets Manager references instead of hardcoding secrets in Properties.",
      "ប្រើ CloudFormation Parameters ដែលមាន NoEcho ឬសេចក្ដីយោង Secrets Manager ជំនួសការសរសេរតម្លៃសម្ងាត់ផ្ទាល់ក្នុង Properties។",
    ],
    "cloudformation-template-validator",
    "platform:provideASingleResourcesMapping",
    [
      "The YAML in source contains multiple --- documents or is empty instead of a single Resources mapping.",
      "YAML ក្នុង source មានឯកសារ --- ច្រើន ឬទទេ ជំនួសឱ្យ Resources mapping តែមួយ។",
    ],
    [
      "Provide one mapping of alphanumeric logical resource IDs in source without extra document separators, then run again.",
      "ផ្ដល់ mapping តែមួយដែលមាន logical resource ID ជាអក្សរ និងលេខក្នុង source ដោយគ្មានសញ្ញាបំបែកឯកសារលើស រួចដំណើរការម្ដងទៀត។",
    ],
  ],
  "cloudformation-template-validator": [
    [
      "Validate AWS CloudFormation YAML templates offline for logical IDs, resource types, and required properties while keeping intrinsic tags intact.",
      "ផ្ទៀងផ្ទាត់ AWS CloudFormation YAML template ក្រៅបណ្ដាញ លើ logical ID, ប្រភេទធនធាន និងលក្ខណៈសម្បត្តិចាំបាច់ ដោយរក្សា intrinsic tags។",
    ],
    [
      "Catch invalid logical IDs, malformed AWS::Service::Resource types, and missing Lambda or DynamoDB properties before stack creation.",
      "ចាប់កំហុស logical ID មិនត្រឹមត្រូវ ទម្រង់ AWS::Service::Resource ខូច និងការខ្វះលក្ខណៈសម្បត្តិ Lambda ឬ DynamoDB មុនបង្កើត stack។",
    ],
    [
      "Audit CloudFormation YAML right after adding IAM roles, security groups, SSM parameters, or ZIP-packaged Lambda functions.",
      "ត្រួតពិនិត្យ CloudFormation YAML ភ្លាមៗក្រោយបន្ថែម IAM role, security group, SSM parameter ឬ Lambda function បែប ZIP។",
    ],
    [
      "Paste the complete CloudFormation template into source and run validation to inspect logical ID and property findings.",
      "បិទភ្ជាប់ CloudFormation template ទាំងមូលទៅក្នុង source ហើយដំណើរការផ្ទៀងផ្ទាត់ដើម្បីពិនិត្យកំហុស logical ID និងលក្ខណៈសម្បត្តិ។",
    ],
    [
      "Confirm a ZIP Lambda resource declares Code, Role, Runtime, and Handler while preserving !Ref and !Sub expressions.",
      "បញ្ជាក់ថាធនធាន ZIP Lambda បានប្រកាស Code, Role, Runtime និង Handler គ្រប់គ្រាន់ ខណៈរក្សាកន្សោម !Ref និង !Sub។",
    ],
    [
      "Run cfn-lint and aws cloudformation validate-template locally when your stack uses SAM transforms or less common AWS resources.",
      "ដំណើរការ cfn-lint និង aws cloudformation validate-template ក្នុងមូលដ្ឋាន ពេល stack ប្រើ SAM transforms ឬធនធាន AWS ផ្សេងទៀត។",
    ],
    [
      "Inspect IAM AssumeRolePolicyDocument and SecurityGroup ingress rules carefully so templates do not grant overly broad access.",
      "ពិនិត្យ IAM AssumeRolePolicyDocument និងច្បាប់ ingress របស់ SecurityGroup ឱ្យម៉ត់ចត់ កុំឱ្យ template ផ្ដល់សិទ្ធិទូលំទូលាយពេក។",
    ],
    "cloudformation-template-generator",
    "platform:defineAtLeastOneResource",
    [
      "The template in source omits the top-level Resources mapping or leaves Resources completely empty.",
      "Template ក្នុង source មិនបានដាក់ Resources mapping ថ្នាក់កំពូល ឬទុកផ្នែក Resources ទទេទាំងស្រុង។",
    ],
    [
      "Add a Resources mapping containing at least one valid logical ID and Type declaration, then revalidate the template.",
      "បន្ថែម Resources mapping ដែលមានយ៉ាងតិច logical ID និងការប្រកាស Type ត្រឹមត្រូវមួយ រួចផ្ទៀងផ្ទាត់ template ម្ដងទៀត។",
    ],
  ],
};
