/* API Tools: API client and server code generators (36 tools). One shared endpoint model (core/endpoints.ts) feeds the per-language templates. */
import {
  fromText,
  out,
  selectOpt,
  textOpt,
  inputOpt,
  type ApiOption,
  type ApiSample,
  type ApiTool,
  type ApiToolMap,
  type Pair,
} from "../core/spec";
import { AUTH_STYLES, bundle, buildCtx, type GenCtx, type GenFile } from "../core/endpoints";
import { dartClient, flutterService, goClient, goServer, kotlinClient, rubyClient, rustClient, swiftClient } from "../core/gen-native";
import { aspNetServer, csharpClient, laravelServer, phpClient } from "../core/gen-dotnet-php";
import { djangoRestServer, fastApiServer, flaskServer, pythonClient } from "../core/gen-py";
import { expressServer, jsClient, nestServer, nextRoute } from "../core/gen-js";
import {
  javaClient,
  springController,
  springCrud,
  springDtos,
  springFeign,
  springRestApi,
  springRestClient,
  springRestTemplate,
  springWebClient,
} from "../core/gen-java";
import { powershellScript, shellScript } from "../core/gen-shell";

const LIST_SAMPLE = `# One endpoint per line; an indented JSON block is the request body, "=>" starts the response.
GET /users?page:int&limit:int
GET /users/{id:int}
POST /users
{"name": "Ada Lovelace", "email": "ada@example.com", "age": 36}
=> 201 {"id": 1, "name": "Ada Lovelace", "email": "ada@example.com", "age": 36}
PUT /users/{id:int}
{"name": "Ada King", "email": "ada@example.com", "age": 37}
DELETE /users/{id:int}
`;

const OPENAPI_SAMPLE = `openapi: 3.0.3
info:
  title: Shop API
  version: "1.0"
servers:
  - url: https://api.shop.example/v2
paths:
  /orders:
    get:
      operationId: listOrders
      parameters:
        - { name: status, in: query, schema: { type: string } }
        - { name: limit, in: query, schema: { type: integer } }
      responses:
        "200":
          description: ok
          content:
            application/json:
              schema: { type: array, items: { $ref: "#/components/schemas/Order" } }
    post:
      operationId: createOrder
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: "#/components/schemas/NewOrder" }
      responses:
        "201":
          description: created
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Order" }
  /orders/{orderId}:
    get:
      operationId: getOrder
      parameters:
        - { name: orderId, in: path, required: true, schema: { type: integer } }
        - { name: X-Request-Id, in: header, schema: { type: string } }
      responses:
        "200":
          description: ok
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Order" }
    delete:
      operationId: deleteOrder
      parameters:
        - { name: orderId, in: path, required: true, schema: { type: integer } }
      responses:
        "204": { description: deleted }
components:
  schemas:
    Order:
      type: object
      required: [id, status]
      properties:
        id: { type: integer }
        status: { type: string }
        total: { type: number }
        items: { type: array, items: { type: string } }
    NewOrder:
      type: object
      required: [customer, items]
      properties:
        customer: { type: string }
        items: { type: array, items: { type: string } }
        note: { type: string }
`;

const OPT_DESC = {
  resource: [
    "Resource name used for class and file names (default: derived from the first path segment).",
    "ឈ្មោះ resource សម្រាប់ឈ្មោះ class និងឯកសារ (លំនាំដើម៖ យកពីផ្នែកដំបូងនៃផ្លូវ)។",
  ],
  package: ["Package or namespace of the generated code (dotted identifier).", "package ឬ namespace នៃកូដដែលបង្កើត (ឈ្មោះចុច)។"],
  className: [
    "Name of the generated client / controller class (default: resource name plus a suffix).",
    "ឈ្មោះ class client / controller ដែលបង្កើត (លំនាំដើម៖ ឈ្មោះ resource បូកបច្ច័យ)។",
  ],
  auth: [
    "Authentication style. Secrets are never written to the code: the generated code reads them from environment variables.",
    "រចនាប័ទ្មផ្ទៀងផ្ទាត់។ សម្ងាត់មិនត្រូវបានសរសេរក្នុងកូដទេ៖ កូដអានពីអថេរបរិស្ថាន។",
  ],
  apiKeyHeader: ["Header name used when auth is api-key.", "ឈ្មោះ header ពេល auth ជា api-key។"],
  baseUrl: [
    "Base URL of the API (empty: servers[0].url of an OpenAPI document, else https://api.example.com).",
    "URL មូលដ្ឋាននៃ API (ទទេ៖ servers[0].url នៃ OpenAPI បើមិនដូច្នោះ https://api.example.com)។",
  ],
} as const satisfies Record<string, Pair>;

function commonOptions(usesPackage: boolean): ApiOption[] {
  return [
    {
      ...inputOpt,
      desc: [
        "An OpenAPI 3 / Swagger 2 document (JSON or YAML) or an endpoint list such as `GET /users/{id}`.",
        "ឯកសារ OpenAPI 3 / Swagger 2 (JSON ឬ YAML) ឬបញ្ជី endpoint ដូច `GET /users/{id}`។",
      ],
    },
    { ...textOpt("baseUrl", ""), desc: OPT_DESC.baseUrl },
    { ...textOpt("resource", ""), desc: OPT_DESC.resource },
    ...(usesPackage ? [{ ...textOpt("package", ""), desc: OPT_DESC.package }] : []),
    { ...textOpt("className", ""), desc: OPT_DESC.className },
    { ...selectOpt("auth", AUTH_STYLES, "none"), desc: OPT_DESC.auth },
    { ...textOpt("apiKeyHeader", "X-API-Key"), desc: OPT_DESC.apiKeyHeader },
  ];
}

interface Def {
  nameKh: string;
  desc: Pair;
  use: Pair;
  side: "client" | "server";
  pkg?: string;
  suffix?: string;
  usesPackage?: boolean;
  gen: (ctx: GenCtx) => GenFile[];
  related: string[];
  advancedOptions?: Record<string, unknown>;
  verify?: ApiTool["verify"];
  limits?: Pair;
}

const CLIENT_LIMITS: Pair = [
  "Methods return the parsed or raw response without typed models (OpenAPI schemas only drive parameter lists). Only the first 2xx response and one request body type per operation are used.",
  "method ត្រឡប់ការឆ្លើយតបដែលបានវិភាគ ឬឆៅ ដោយគ្មាន model មានប្រភេទ (schema OpenAPI គ្រាន់តែកំណត់បញ្ជីប៉ារ៉ាម៉ែត្រ)។ ប្រើតែការឆ្លើយតប 2xx ដំបូង និងប្រភេទ body មួយក្នុងមួយ operation។",
];
const SERVER_LIMITS: Pair = [
  "A scaffold: handlers return the fixed sample response from the input and mark where your logic goes. Authentication checks the credential only against environment variables; there is no user store or token verification beyond that.",
  "ជាស៊ុមគំរូ៖ handler ត្រឡប់ការឆ្លើយតបគំរូថេរពី input ហើយសម្គាល់កន្លែងដាក់តក្កវិជ្ជារបស់អ្នក។ ការផ្ទៀងផ្ទាត់ត្រួតពិនិត្យតែនឹងអថេរបរិស្ថាន គ្មានការផ្ទៀងផ្ទាត់ token ឬ user store ផ្សេងទេ។",
];

function make(slug: string, d: Def): ApiTool {
  const opts = commonOptions(d.usesPackage ?? false);
  const basic: ApiSample = { input: LIST_SAMPLE, options: {} };
  const advanced: ApiSample = {
    input: OPENAPI_SAMPLE,
    options: {
      auth: "bearer",
      ...(d.usesPackage ? { package: d.pkg === "apiclient" ? "shopclient" : "com.shop.api" } : {}),
      ...(d.advancedOptions ?? {}),
    },
  };
  return {
    nameKh: d.nameKh,
    desc: d.desc,
    use: d.use,
    kind: "generator",
    options: opts,
    samples: [basic, advanced],
    limits: d.limits ?? (d.side === "client" ? CLIENT_LIMITS : SERVER_LIMITS),
    sensitive: true,
    related: d.related,
    ui: { inputLanguage: "text", outputLanguage: "code" },
    tips: [
      [
        "Secrets are never part of the output: tokens, keys and passwords are read from environment variables (API_TOKEN, API_KEY, API_USER, API_PASSWORD).",
        "សម្ងាត់មិនស្ថិតក្នុងលទ្ធផលទេ៖ token សោ និងពាក្យសម្ងាត់ត្រូវបានអានពីអថេរបរិស្ថាន (API_TOKEN, API_KEY, API_USER, API_PASSWORD)។",
      ],
      [
        "Operation names, parameter names and paths are sanitized and every string is escaped for the target language, so hostile names cannot inject code.",
        "ឈ្មោះ operation ឈ្មោះប៉ារ៉ាម៉ែត្រ និងផ្លូវត្រូវបានសម្អាត ហើយខ្សែអក្សរទាំងអស់ត្រូវ escape តាមភាសាគោលដៅ ដូច្នេះឈ្មោះអាក្រក់មិនអាចបញ្ចូលកូដបានទេ។",
      ],
    ],
    ...(d.verify ? { verify: d.verify } : {}),
    run: fromText((text, o) => {
      const ctx = buildCtx(text, o, { pkg: d.pkg ?? "com.example.api", classSuffix: d.suffix ?? (d.side === "client" ? "Client" : "Api") });
      const files = d.gen(ctx);
      return out(bundle(files), `${slug}.txt`, "text/plain", {
        files: files.length,
        endpoints: ctx.model.endpoints.length,
        auth: ctx.auth,
      });
    }),
  };
}

const T = (en: string, kh: string): Pair => [en, kh];

const DEFS: Record<string, Def> = {
  "java-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត Java API Client",
    desc: T(
      "Generates a dependency-free Java 11+ client class on java.net.http.HttpClient with one method per operation.",
      "បង្កើត class client Java 11+ ដែលមិនត្រូវការ dependency លើ java.net.http.HttpClient ដោយមាន method មួយក្នុងមួយ operation។",
    ),
    use: T(
      "Use it when a Java service must call a REST API without pulling in Spring or a third-party HTTP library.",
      "ប្រើពេល service Java ត្រូវហៅ REST API ដោយមិនចង់ទាញយក Spring ឬបណ្ណាល័យ HTTP ភាគីទីបី។",
    ),
    side: "client",
    usesPackage: true,
    gen: javaClient,
    related: ["spring-restclient-generator", "kotlin-api-client-generator"],
    verify: { label: T("Compile with javac", "Compile ដោយ javac"), command: "javac -d out src/main/java/**/*.java" },
  },
  "spring-boot-rest-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត Spring Boot REST API",
    desc: T(
      "Generates a runnable Spring Boot 3 project skeleton: pom.xml, application class, controller, validated DTO records and a 400 error handler.",
      "បង្កើតគម្រោង Spring Boot 3 ដែលអាចដំណើរការបាន៖ pom.xml, application class, controller, DTO record មាន validation និង handler កំហុស 400។",
    ),
    use: T(
      "Use it to bootstrap a whole REST service from an OpenAPI document or endpoint list.",
      "ប្រើដើម្បីចាប់ផ្តើម REST service ទាំងមូលពីឯកសារ OpenAPI ឬបញ្ជី endpoint។",
    ),
    side: "server",
    usesPackage: true,
    suffix: "Api",
    gen: springRestApi,
    related: ["spring-boot-crud-api-generator", "spring-boot-controller-generator", "spring-boot-dto-generator"],
  },
  "spring-boot-crud-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត Spring Boot CRUD API",
    desc: T(
      "Generates a working in-memory CRUD service (entity record, request record, repository, controller with 404 handling) for one resource inferred from the input.",
      "បង្កើត service CRUD ក្នុងមេម៉ូរីដែលដំណើរការបាន (entity record, request record, repository, controller មានការដោះស្រាយ 404) សម្រាប់ resource មួយដែលទាញពី input។",
    ),
    use: T(
      "Use it when you need list/get/create/update/delete for a single resource quickly, then swap the repository for a database.",
      "ប្រើពេលត្រូវការ list/get/create/update/delete សម្រាប់ resource មួយយ៉ាងឆាប់ រួចជំនួស repository ដោយមូលដ្ឋានទិន្នន័យ។",
    ),
    side: "server",
    usesPackage: true,
    suffix: "Api",
    gen: springCrud,
    related: ["spring-boot-rest-api-generator", "spring-boot-dto-generator"],
    limits: T(
      "The repository keeps data in memory (lost on restart, not shared between instances). Fields come from the first request body found in the input.",
      "repository រក្សាទិន្នន័យក្នុងមេម៉ូរី (បាត់ពេលចាប់ផ្តើមឡើងវិញ មិនចែករំលែករវាង instance)។ វាលយកពី body សំណើដំបូងក្នុង input។",
    ),
  },
  "spring-boot-controller-generator": {
    nameKh: "ឧបករណ៍បង្កើត Spring Boot Controller",
    desc: T(
      "Generates one @RestController with a mapped method per operation (path, query and header binding, @Valid bodies) plus the DTO records it needs.",
      "បង្កើត @RestController មួយដែលមាន method ផ្គូផ្គងមួយក្នុងមួយ operation (ចងផ្លូវ query header, body @Valid) ព្រមទាំង DTO record ដែលត្រូវការ។",
    ),
    use: T(
      "Use it to add controller code to an existing Spring Boot application.",
      "ប្រើដើម្បីបន្ថែមកូដ controller ទៅកម្មវិធី Spring Boot ដែលមានស្រាប់។",
    ),
    side: "server",
    usesPackage: true,
    suffix: "Controller",
    gen: (c) => springController(c),
    related: ["spring-boot-rest-api-generator", "spring-boot-dto-generator"],
  },
  "spring-boot-dto-generator": {
    nameKh: "ឧបករណ៍បង្កើត Spring Boot DTO",
    desc: T(
      "Generates immutable Java records with Jackson @JsonProperty names and Jakarta validation annotations from request and response shapes.",
      "បង្កើត Java record មិនអាចកែប្រែ ជាមួយឈ្មោះ Jackson @JsonProperty និង annotation validation របស់ Jakarta ពីរូបរាងសំណើ និងការឆ្លើយតប។",
    ),
    use: T(
      "Use it when you only need the data classes, for example to share them between a controller and tests.",
      "ប្រើពេលត្រូវការតែ class ទិន្នន័យ ឧទាហរណ៍ចែករំលែករវាង controller និងតេស្ត។",
    ),
    side: "server",
    usesPackage: true,
    gen: springDtos,
    related: ["spring-boot-controller-generator", "spring-boot-crud-api-generator"],
    limits: T(
      "Only top-level properties are typed; nested objects become Map<String, Object>.",
      "តែលក្ខណៈកម្រិតកំពូលប៉ុណ្ណោះមានប្រភេទ៖ object ខាងក្នុងក្លាយជា Map<String, Object>។",
    ),
  },
  "spring-restclient-generator": {
    nameKh: "ឧបករណ៍បង្កើត Spring RestClient",
    desc: T(
      "Generates a Spring 6.1+ @Component around the fluent RestClient, using UriBuilder templates for path and query variables.",
      "បង្កើត @Component របស់ Spring 6.1+ ជុំវិញ RestClient ដោយប្រើ template UriBuilder សម្រាប់អថេរផ្លូវ និង query។",
    ),
    use: T(
      "Use it for new synchronous Spring code; it is the recommended replacement for RestTemplate.",
      "ប្រើសម្រាប់កូដ Spring synchronous ថ្មី ព្រោះវាជាអ្នកជំនួស RestTemplate ដែលណែនាំ។",
    ),
    side: "client",
    usesPackage: true,
    gen: springRestClient,
    related: ["spring-webclient-generator", "spring-resttemplate-generator", "spring-openfeign-client-generator"],
  },
  "spring-webclient-generator": {
    nameKh: "ឧបករណ៍បង្កើត Spring WebClient",
    desc: T(
      "Generates a reactive Spring WebClient component whose methods return Mono values, with a base URL property and header defaults.",
      "បង្កើត component Spring WebClient reactive ដែល method ត្រឡប់តម្លៃ Mono ជាមួយ property URL មូលដ្ឋាន និង header លំនាំដើម។",
    ),
    use: T(
      "Use it in WebFlux or any code that wants non-blocking calls and back-pressure.",
      "ប្រើក្នុង WebFlux ឬកូដណាដែលចង់ហៅដោយមិនទប់ thread និង back-pressure។",
    ),
    side: "client",
    usesPackage: true,
    gen: springWebClient,
    related: ["spring-restclient-generator", "spring-resttemplate-generator"],
  },
  "spring-resttemplate-generator": {
    nameKh: "ឧបករណ៍បង្កើត Spring RestTemplate",
    desc: T(
      "Generates a RestTemplate based component built with RestTemplateBuilder, UriComponentsBuilder and explicit HttpEntity headers.",
      "បង្កើត component ផ្អែកលើ RestTemplate ដោយប្រើ RestTemplateBuilder, UriComponentsBuilder និង header HttpEntity ច្បាស់លាស់។",
    ),
    use: T(
      "Use it to match legacy Spring projects that still standardize on RestTemplate.",
      "ប្រើដើម្បីឲ្យត្រូវនឹងគម្រោង Spring ចាស់ដែលនៅប្រើ RestTemplate។",
    ),
    side: "client",
    usesPackage: true,
    gen: springRestTemplate,
    related: ["spring-restclient-generator", "spring-webclient-generator"],
  },
  "spring-openfeign-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត Spring OpenFeign Client",
    desc: T(
      "Generates a declarative @FeignClient interface with @PathVariable, @RequestParam and @RequestHeader bindings and an optional credential interceptor.",
      "បង្កើត interface @FeignClient បែប declarative ជាមួយការចង @PathVariable, @RequestParam, @RequestHeader និង interceptor អត្តសញ្ញាណជាជម្រើស។",
    ),
    use: T(
      "Use it in Spring Cloud microservices where service-to-service calls are written as interfaces.",
      "ប្រើក្នុង microservice របស់ Spring Cloud ដែលការហៅរវាង service សរសេរជា interface។",
    ),
    side: "client",
    usesPackage: true,
    gen: springFeign,
    related: ["spring-restclient-generator", "java-api-client-generator"],
  },
  "javascript-fetch-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត JavaScript Fetch API",
    desc: T(
      "Generates a dependency-free ES module client on fetch with AbortSignal timeouts, a typed ApiError and injectable fetch for tests.",
      "បង្កើត client ES module ដែលមិនត្រូវការ dependency លើ fetch ជាមួយ timeout AbortSignal, ApiError និង fetch ដែលអាចចាក់បញ្ចូលសម្រាប់តេស្ត។",
    ),
    use: T(
      "Use it for browser or Node 18+ code that should stay free of HTTP libraries.",
      "ប្រើសម្រាប់កូដ browser ឬ Node 18+ ដែលមិនចង់មានបណ្ណាល័យ HTTP។",
    ),
    side: "client",
    gen: (c) => jsClient(c, "fetch"),
    related: ["typescript-api-client-generator", "axios-api-client-generator", "nodejs-api-client-generator"],
    verify: { label: T("Syntax check", "ពិនិត្យ syntax"), command: "node --check src/*.js" },
  },
  "axios-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត Axios API Client",
    desc: T(
      "Generates a class around an axios instance with timeout, response size cap and an interceptor that attaches credentials from the environment.",
      "បង្កើត class ជុំវិញ axios instance ជាមួយ timeout ការកំណត់ទំហំការឆ្លើយតប និង interceptor ដែលភ្ជាប់អត្តសញ្ញាណពីបរិស្ថាន។",
    ),
    use: T(
      "Use it in projects that already depend on axios and want its interceptors and error model.",
      "ប្រើក្នុងគម្រោងដែលមាន axios រួចហើយ ហើយចង់បាន interceptor និងម៉ូដែលកំហុសរបស់វា។",
    ),
    side: "client",
    gen: (c) => jsClient(c, "axios"),
    related: ["javascript-fetch-api-generator", "typescript-api-client-generator"],
  },
  "typescript-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត TypeScript API Client",
    desc: T(
      "Generates a fully typed fetch client: exported interfaces for request and response bodies, typed parameters and Promise return types.",
      "បង្កើត client fetch ដែលមានប្រភេទពេញលេញ៖ interface សម្រាប់ body សំណើ និងការឆ្លើយតប ប៉ារ៉ាម៉ែត្រមានប្រភេទ និងប្រភេទត្រឡប់ Promise។",
    ),
    use: T(
      "Use it when the frontend or Node service is written in TypeScript and you want compile-time safety on API calls.",
      "ប្រើពេល frontend ឬ service Node សរសេរជា TypeScript ហើយចង់បានសុវត្ថិភាពពេល compile លើការហៅ API។",
    ),
    side: "client",
    gen: (c) => jsClient(c, "ts"),
    related: ["javascript-fetch-api-generator", "nextjs-api-client-generator"],
  },
  "nodejs-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត Node.js API Client",
    desc: T(
      "Generates a zero-dependency client on node:http and node:https with a streamed response size limit and per-request timeout.",
      "បង្កើត client ដែលគ្មាន dependency លើ node:http និង node:https ជាមួយដែនកំណត់ទំហំការឆ្លើយតប និង timeout ក្នុងមួយសំណើ។",
    ),
    use: T(
      "Use it for scripts and services on older Node versions or locked-down environments without fetch.",
      "ប្រើសម្រាប់ script និង service លើ Node កំណែចាស់ ឬបរិស្ថានបិទជិតដែលគ្មាន fetch។",
    ),
    side: "client",
    gen: (c) => jsClient(c, "node"),
    related: ["javascript-fetch-api-generator", "express-api-generator"],
    verify: { label: T("Syntax check", "ពិនិត្យ syntax"), command: "node --check src/*.js" },
  },
  "express-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត Express API",
    desc: T(
      "Generates an Express 4 server: router, body-size limit, required-field checks, error handler and a constant-time credential guard.",
      "បង្កើត server Express 4៖ router ដែនកំណត់ទំហំ body ការពិនិត្យវាលចាំបាច់ handler កំហុស និង guard អត្តសញ្ញាណដែលប្រៀបធៀបក្នុងពេលថេរ។",
    ),
    use: T("Use it to scaffold a Node REST server from a contract.", "ប្រើដើម្បីបង្កើតស៊ុម server REST ក្នុង Node ពីកិច្ចសន្យា API។"),
    side: "server",
    gen: expressServer,
    related: ["nestjs-api-generator", "nextjs-api-route-generator", "nodejs-api-client-generator"],
    verify: { label: T("Syntax check", "ពិនិត្យ syntax"), command: "node --check src/server.js" },
  },
  "nestjs-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត NestJS API",
    desc: T(
      "Generates a NestJS module, controller with decorators (@Get, @Param, @Query, @Body, @HttpCode) and class-validator DTO classes.",
      "បង្កើត module NestJS controller ជាមួយ decorator (@Get, @Param, @Query, @Body, @HttpCode) និង class DTO របស់ class-validator។",
    ),
    use: T(
      "Use it for structured TypeScript back ends with global validation pipes.",
      "ប្រើសម្រាប់ back end TypeScript មានរចនាសម្ព័ន្ធជាមួយ validation pipe សកល។",
    ),
    side: "server",
    gen: nestServer,
    related: ["express-api-generator", "nextjs-api-route-generator"],
    limits: T(
      "Authentication is not generated for NestJS (add a Guard); the scaffold returns fixed samples.",
      "មិនបង្កើត authentication សម្រាប់ NestJS ទេ (បន្ថែម Guard) ស៊ុមត្រឡប់គំរូថេរ។",
    ),
  },
  "nextjs-api-route-generator": {
    nameKh: "ឧបករណ៍បង្កើត Next.js API Route",
    desc: T(
      "Generates App Router route.ts files (app/api/.../route.ts) with GET/POST/... handlers, async params and JSON body validation.",
      "បង្កើតឯកសារ route.ts របស់ App Router (app/api/.../route.ts) ជាមួយ handler GET/POST/... params async និង validation body JSON។",
    ),
    use: T(
      "Use it to stand up Next.js Route Handlers that match an existing contract.",
      "ប្រើដើម្បីបង្កើត Route Handler របស់ Next.js ដែលត្រូវនឹងកិច្ចសន្យាដែលមាន។",
    ),
    side: "server",
    gen: nextRoute,
    related: ["nextjs-api-client-generator", "express-api-generator"],
    limits: T(
      "Authentication is not generated for route handlers (use middleware); the scaffold returns fixed samples.",
      "មិនបង្កើត authentication សម្រាប់ route handler ទេ (ប្រើ middleware) ស៊ុមត្រឡប់គំរូថេរ។",
    ),
  },
  "nextjs-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត Next.js API Client",
    desc: T(
      "Generates a server-only TypeScript client for Server Components and Route Handlers with Next.js fetch caching (revalidate, tags).",
      "បង្កើត client TypeScript សម្រាប់តែ server ចំពោះ Server Component និង Route Handler ជាមួយ cache fetch របស់ Next.js (revalidate, tags)។",
    ),
    use: T(
      "Use it to call a backend from Next.js while keeping credentials out of the browser bundle.",
      "ប្រើដើម្បីហៅ backend ពី Next.js ដោយរក្សាអត្តសញ្ញាណឲ្យនៅក្រៅ bundle browser។",
    ),
    side: "client",
    gen: (c) => jsClient(c, "next"),
    related: ["typescript-api-client-generator", "nextjs-api-route-generator"],
  },
  "python-requests-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត Python Requests API",
    desc: T(
      "Generates a class on requests.Session with quoted path segments, None-skipping query parameters and an ApiError.",
      "បង្កើត class លើ requests.Session ជាមួយផ្នែកផ្លូវ quote ប៉ារ៉ាម៉ែត្រ query ដែលរំលង None និង ApiError។",
    ),
    use: T(
      "Use it for scripts, notebooks and back ends that call REST APIs synchronously.",
      "ប្រើសម្រាប់ script notebook និង back end ដែលហៅ REST API ដោយ synchronous។",
    ),
    side: "client",
    gen: (c) => pythonClient(c, "requests"),
    related: ["python-httpx-api-generator", "fastapi-endpoint-generator"],
    verify: { label: T("Syntax check", "ពិនិត្យ syntax"), command: "python3 -m py_compile api_client.py" },
  },
  "python-httpx-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត Python HTTPX API",
    desc: T(
      "Generates both a sync httpx.Client class and an async AsyncClient class from the same operations, with timeouts and no redirects followed.",
      "បង្កើតទាំង class httpx.Client sync និង class AsyncClient async ពី operation ដូចគ្នា ជាមួយ timeout និងមិនតាម redirect។",
    ),
    use: T(
      "Use it with asyncio, FastAPI or anywhere you want HTTP/2-capable async calls.",
      "ប្រើជាមួយ asyncio, FastAPI ឬកន្លែងណាដែលចង់ហៅ async ដែលគាំទ្រ HTTP/2។",
    ),
    side: "client",
    gen: (c) => pythonClient(c, "httpx"),
    related: ["python-requests-api-generator", "fastapi-endpoint-generator"],
    verify: { label: T("Syntax check", "ពិនិត្យ syntax"), command: "python3 -m py_compile api_client.py" },
  },
  "fastapi-endpoint-generator": {
    nameKh: "ឧបករណ៍បង្កើត FastAPI Endpoint",
    desc: T(
      "Generates a FastAPI app with Pydantic v2 models (field aliases for odd wire names), typed path/query/header parameters and a Depends-based credential check.",
      "បង្កើតកម្មវិធី FastAPI ជាមួយ model Pydantic v2 (alias វាលសម្រាប់ឈ្មោះចម្លែក) ប៉ារ៉ាម៉ែត្រ path/query/header មានប្រភេទ និងការពិនិត្យអត្តសញ្ញាណតាម Depends។",
    ),
    use: T(
      "Use it to get an OpenAPI-documented Python service from a contract.",
      "ប្រើដើម្បីទទួលបាន service Python ដែលមានឯកសារ OpenAPI ពីកិច្ចសន្យា។",
    ),
    side: "server",
    gen: fastApiServer,
    related: ["flask-api-generator", "django-rest-api-generator", "python-httpx-api-generator"],
    verify: { label: T("Syntax check", "ពិនិត្យ syntax"), command: "python3 -m py_compile main.py" },
  },
  "flask-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត Flask API",
    desc: T(
      "Generates a Flask 3 app with typed route converters, request-size limit, JSON validation and a before_request credential check.",
      "បង្កើតកម្មវិធី Flask 3 ជាមួយ route converter មានប្រភេទ ដែនកំណត់ទំហំសំណើ validation JSON និងការពិនិត្យអត្តសញ្ញាណ before_request។",
    ),
    use: T(
      "Use it for small Python services where Flask is already the team standard.",
      "ប្រើសម្រាប់ service Python តូចៗដែល Flask ជាស្តង់ដាររបស់ក្រុមរួចហើយ។",
    ),
    side: "server",
    gen: flaskServer,
    related: ["fastapi-endpoint-generator", "django-rest-api-generator"],
    verify: { label: T("Syntax check", "ពិនិត្យ syntax"), command: "python3 -m py_compile app.py" },
  },
  "django-rest-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត Django REST API",
    desc: T(
      "Generates Django REST Framework APIView classes, serializers and urls.py, plus a permission class that checks credentials from the environment.",
      "បង្កើត class APIView របស់ Django REST Framework serializer និង urls.py ព្រមទាំង permission class ដែលពិនិត្យអត្តសញ្ញាណពីបរិស្ថាន។",
    ),
    use: T("Use it to add an API app to a Django project.", "ប្រើដើម្បីបន្ថែម app API ទៅគម្រោង Django។"),
    side: "server",
    gen: djangoRestServer,
    related: ["fastapi-endpoint-generator", "flask-api-generator"],
    verify: { label: T("Syntax check", "ពិនិត្យ syntax"), command: "python3 -m py_compile api/views.py" },
  },
  "csharp-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត C# API Client",
    desc: T(
      "Generates an async HttpClient wrapper (.NET 8) with CancellationToken support, invariant-culture query building and an ApiException.",
      "បង្កើត wrapper HttpClient async (.NET 8) ជាមួយ CancellationToken ការបង្កើត query តាម culture មិនប្រែប្រួល និង ApiException។",
    ),
    use: T(
      "Use it in .NET services that should keep a thin, dependency-free API layer.",
      "ប្រើក្នុង service .NET ដែលចង់រក្សាស្រទាប់ API ស្តើងគ្មាន dependency។",
    ),
    side: "client",
    pkg: "Example.Api",
    usesPackage: true,
    gen: csharpClient,
    related: ["asp-net-core-api-generator", "powershell-api-request-generator"],
  },
  "asp-net-core-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត ASP.NET Core API",
    desc: T(
      "Generates an ASP.NET Core 8 project: Program.cs, an [ApiController] with Http* attributes and bound parameters, record DTOs and a constant-time auth middleware.",
      "បង្កើតគម្រោង ASP.NET Core 8៖ Program.cs, [ApiController] ជាមួយ attribute Http* និងប៉ារ៉ាម៉ែត្រចង DTO record និង middleware auth ប្រៀបធៀបក្នុងពេលថេរ។",
    ),
    use: T("Use it to scaffold a C# web API controller layer from a contract.", "ប្រើដើម្បីបង្កើតស្រទាប់ controller របស់ web API C# ពីកិច្ចសន្យា។"),
    side: "server",
    pkg: "Example.Api",
    usesPackage: true,
    suffix: "Api",
    gen: aspNetServer,
    related: ["csharp-api-client-generator"],
  },
  "php-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត PHP API Client",
    desc: T(
      "Generates a strict-types PHP 8 client on ext-curl with protocol restriction to HTTP(S), no redirect following and header injection stripping.",
      "បង្កើត client PHP 8 strict-types លើ ext-curl ដែលកម្រិតពិធីការត្រឹម HTTP(S) មិនតាម redirect និងលុបការចាក់បញ្ចូល header។",
    ),
    use: T("Use it in plain PHP or any framework when you do not want Guzzle.", "ប្រើក្នុង PHP សុទ្ធ ឬ framework ណាមួយពេលមិនចង់ប្រើ Guzzle។"),
    side: "client",
    pkg: "Example.Api",
    usesPackage: true,
    gen: phpClient,
    related: ["laravel-api-generator"],
  },
  "laravel-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត Laravel API",
    desc: T(
      "Generates routes/api.php, a controller with request validation rules and an optional hash_equals credential middleware.",
      "បង្កើត routes/api.php controller ជាមួយច្បាប់ validation សំណើ និង middleware អត្តសញ្ញាណ hash_equals ជាជម្រើស។",
    ),
    use: T("Use it to scaffold Laravel API endpoints from a contract.", "ប្រើដើម្បីបង្កើតស៊ុម endpoint API របស់ Laravel ពីកិច្ចសន្យា។"),
    side: "server",
    gen: laravelServer,
    related: ["php-api-client-generator"],
  },
  "go-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត Go API Client",
    desc: T(
      "Generates a Go package with a Client type on net/http: context on every call, pointer-typed optional parameters, capped response reads and no silent redirects.",
      "បង្កើត package Go ជាមួយប្រភេទ Client លើ net/http៖ context ក្នុងគ្រប់ការហៅ ប៉ារ៉ាម៉ែត្រស្រេចចិត្តជា pointer ការអានការឆ្លើយតបមានកំណត់ និងគ្មាន redirect ស្ងាត់។",
    ),
    use: T("Use it for Go services and CLIs that call REST APIs.", "ប្រើសម្រាប់ service Go និង CLI ដែលហៅ REST API។"),
    side: "client",
    pkg: "apiclient",
    usesPackage: true,
    gen: goClient,
    related: ["go-rest-api-generator"],
  },
  "go-rest-api-generator": {
    nameKh: "ឧបករណ៍បង្កើត Go REST API",
    desc: T(
      "Generates a Go 1.22 net/http server using method-aware ServeMux patterns, JSON structs, body limits and constant-time auth.",
      "បង្កើត server Go 1.22 net/http ដោយប្រើ pattern ServeMux ដែលស្គាល់ method struct JSON ដែនកំណត់ body និង auth ប្រៀបធៀបក្នុងពេលថេរ។",
    ),
    use: T("Use it for dependency-free Go REST services.", "ប្រើសម្រាប់ service REST ក្នុង Go ដែលគ្មាន dependency។"),
    side: "server",
    pkg: "apiserver",
    usesPackage: true,
    gen: goServer,
    related: ["go-api-client-generator"],
  },
  "kotlin-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត Kotlin API Client",
    desc: T(
      "Generates an idiomatic Kotlin class on java.net.http with default and nullable parameters, vararg query building and $-safe string literals.",
      "បង្កើត class Kotlin បែប idiomatic លើ java.net.http ជាមួយប៉ារ៉ាម៉ែត្រលំនាំដើម និង nullable ការបង្កើត query vararg និងខ្សែអក្សរសុវត្ថិភាពចំពោះ $។",
    ),
    use: T(
      "Use it for Kotlin/JVM services and Android code that avoid extra HTTP dependencies.",
      "ប្រើសម្រាប់ service Kotlin/JVM និងកូដ Android ដែលចៀសវាង dependency HTTP បន្ថែម។",
    ),
    side: "client",
    usesPackage: true,
    gen: kotlinClient,
    related: ["java-api-client-generator", "spring-restclient-generator"],
  },
  "rust-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត Rust API Client",
    desc: T(
      "Generates a blocking reqwest client with a typed ApiError enum, serde_json values, percent-encoded paths and a Cargo.toml.",
      "បង្កើត client reqwest blocking ជាមួយ enum ApiError មានប្រភេទ តម្លៃ serde_json ផ្លូវ percent-encode និង Cargo.toml។",
    ),
    use: T("Use it for Rust CLIs and tools that call REST APIs.", "ប្រើសម្រាប់ CLI និងឧបករណ៍ Rust ដែលហៅ REST API។"),
    side: "client",
    gen: rustClient,
    related: ["go-api-client-generator"],
  },
  "ruby-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត Ruby API Client",
    desc: T(
      "Generates a Net::HTTP client with keyword arguments for optional parameters, a nested ApiError and form or JSON bodies.",
      "បង្កើត client Net::HTTP ជាមួយ keyword argument សម្រាប់ប៉ារ៉ាម៉ែត្រស្រេចចិត្ត ApiError ដែលដាក់ក្នុង class និង body ជា form ឬ JSON។",
    ),
    use: T(
      "Use it in Rails apps and scripts that should not add a gem for HTTP.",
      "ប្រើក្នុងកម្មវិធី Rails និង script ដែលមិនចង់បន្ថែម gem សម្រាប់ HTTP។",
    ),
    side: "client",
    gen: rubyClient,
    related: ["python-requests-api-generator"],
    verify: { label: T("Syntax check", "ពិនិត្យ syntax"), command: "ruby -c lib/*.rb" },
  },
  "swift-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត Swift API Client",
    desc: T(
      "Generates an async/await URLSession client with percent-encoding helpers, URLComponents query items and a throwing ApiError.",
      "បង្កើត client URLSession async/await ជាមួយ helper percent-encoding, query item របស់ URLComponents និង ApiError ដែល throw។",
    ),
    use: T("Use it in iOS, macOS and server-side Swift code.", "ប្រើក្នុងកូដ iOS, macOS និង Swift ខាង server។"),
    side: "client",
    gen: swiftClient,
    related: ["dart-api-client-generator", "kotlin-api-client-generator"],
    verify: { label: T("Parse check", "ពិនិត្យ parse"), command: "swiftc -parse Sources/*.swift" },
  },
  "dart-api-client-generator": {
    nameKh: "ឧបករណ៍បង្កើត Dart API Client",
    desc: T(
      "Generates a package:http client with named optional parameters, a timeout and an ApiException for command-line and server Dart.",
      "បង្កើត client package:http ជាមួយប៉ារ៉ាម៉ែត្រស្រេចចិត្តមានឈ្មោះ timeout និង ApiException សម្រាប់ Dart ខាង command-line និង server។",
    ),
    use: T(
      "Use it for Dart CLIs and servers; for Flutter apps prefer the Flutter service generator.",
      "ប្រើសម្រាប់ CLI និង server Dart ចំពោះកម្មវិធី Flutter សូមប្រើឧបករណ៍បង្កើត Flutter service។",
    ),
    side: "client",
    gen: dartClient,
    related: ["flutter-api-service-generator", "swift-api-client-generator"],
    verify: { label: T("Format check", "ពិនិត្យ format"), command: "dart format --output=none --set-exit-if-changed lib" },
  },
  "flutter-api-service-generator": {
    nameKh: "ឧបករណ៍បង្កើត Flutter API Service",
    desc: T(
      "Generates a Flutter service plus typed model classes with fromJson/toJson; secrets are passed with --dart-define, never stored in code.",
      "បង្កើត service Flutter ព្រមទាំង class model មានប្រភេទជាមួយ fromJson/toJson សម្ងាត់ត្រូវបានបញ្ជូនតាម --dart-define មិនរក្សាក្នុងកូដទេ។",
    ),
    use: T(
      "Use it in Flutter apps that need typed responses and a single service class.",
      "ប្រើក្នុងកម្មវិធី Flutter ដែលត្រូវការការឆ្លើយតបមានប្រភេទ និង class service តែមួយ។",
    ),
    side: "client",
    gen: flutterService,
    related: ["dart-api-client-generator"],
    verify: { label: T("Format check", "ពិនិត្យ format"), command: "dart format --output=none --set-exit-if-changed lib" },
    limits: T(
      "Models cover top-level properties only; secrets via --dart-define are compiled into the app binary, so never ship a real production secret in a public Flutter app.",
      "model គ្របដណ្តប់តែលក្ខណៈកម្រិតកំពូល៖ សម្ងាត់តាម --dart-define ត្រូវ compile ចូលក្នុង binary កម្មវិធី ដូច្នេះកុំដាក់សម្ងាត់ production ពិតក្នុងកម្មវិធី Flutter សាធារណៈ។",
    ),
  },
  "powershell-api-request-generator": {
    nameKh: "ឧបករណ៍បង្កើត PowerShell API Request",
    desc: T(
      "Generates a .ps1 module of Invoke-RestMethod functions with mandatory typed parameters, escaped URIs and no redirect following.",
      "បង្កើត module .ps1 នៃ function Invoke-RestMethod ជាមួយប៉ារ៉ាម៉ែត្រចាំបាច់មានប្រភេទ URI ដែល escape និងមិនតាម redirect។",
    ),
    use: T(
      "Use it for Windows automation and admin scripts that call REST APIs.",
      "ប្រើសម្រាប់ស្វ័យប្រវត្តិកម្ម Windows និង script រដ្ឋបាលដែលហៅ REST API។",
    ),
    side: "client",
    gen: powershellScript,
    related: ["shell-api-request-generator", "csharp-api-client-generator"],
    limits: T(
      "Not syntax-checked in CI (no PowerShell toolchain); keep -MaximumRedirection 0 unless you trust the server.",
      "មិនត្រូវបានពិនិត្យ syntax ក្នុង CI ទេ (គ្មាន PowerShell) រក្សា -MaximumRedirection 0 លើកលែងតែទុកចិត្ត server។",
    ),
  },
  "shell-api-request-generator": {
    nameKh: "ឧបករណ៍បង្កើត Shell API Request",
    desc: T(
      "Generates a bash script of curl helper functions that URL-encode parameters in pure bash and pass credentials through a curl config pipe so they never show in ps.",
      "បង្កើត script bash នៃ function curl ដែល URL-encode ប៉ារ៉ាម៉ែត្រក្នុង bash សុទ្ធ និងបញ្ជូនអត្តសញ្ញាណតាម config pipe របស់ curl ដើម្បីកុំឲ្យបង្ហាញក្នុង ps។",
    ),
    use: T(
      "Use it for CI jobs and cron scripts that need a few API calls without extra tooling.",
      "ប្រើសម្រាប់ job CI និង script cron ដែលត្រូវការការហៅ API ខ្លះៗដោយគ្មានឧបករណ៍បន្ថែម។",
    ),
    side: "client",
    gen: shellScript,
    related: ["powershell-api-request-generator"],
    verify: { label: T("Syntax check", "ពិនិត្យ syntax"), command: "bash -n api.sh" },
  },
};

export const CODEGEN_TOOLS: ApiToolMap = Object.fromEntries(Object.entries(DEFS).map(([slug, d]) => [slug, make(slug, d)]));
