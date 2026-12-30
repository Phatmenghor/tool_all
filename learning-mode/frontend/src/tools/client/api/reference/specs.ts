/* Reference data: OpenAPI, Swagger 2.0 and JSON Schema. */
import { sec, table, type RefSection } from "./core";

const OAS = "https://spec.openapis.org/oas/v3.1.0";

export const openapiSections: RefSection[] = [
  sec(
    "root",
    "Document structure (3.0 and 3.1)",
    "រចនាសម្ព័ន្ធឯកសារ (3.0 និង 3.1)",
    table(
      `
openapi|Required. The semantic version of the specification used: "3.0.3" or "3.1.0". Selects which rules apply.|តម្រូវ។ កំណែ semantic នៃ specification ដែលប្រើ៖ "3.0.3" ឬ "3.1.0"។ ជ្រើសច្បាប់ដែលអនុវត្ត។|openapi: 3.1.0|${OAS}#openapi-object
info|Required. title and version (the API version, not the spec), plus description, termsOfService, contact, license (3.1 adds summary).|តម្រូវ។ title និង version (កំណែ API មិនមែន spec) បូក description, termsOfService, contact, license (3.1 បន្ថែម summary)។|info: {title: Pets, version: 1.0.0}|${OAS}#info-object
servers|Array of Server Objects (url, description, variables with enum/default). Defaults to "/" when omitted. URLs may be relative.|អារេនៃ Server Object (url, description, variables ជាមួយ enum/default)។ លំនាំដើម "/" ពេលលុប។ URL អាចជាទាក់ទង។|servers: [{url: "https://api.example.com/v1"}]|${OAS}#server-object
paths|The Paths Object: keys start with / and may contain {templated} segments; each maps to a Path Item. Required in 3.0, optional in 3.1 (a document needs at least paths, components or webhooks).|Paths Object៖ key ចាប់ផ្ដើមដោយ / ហើយអាចមាន {templated} segment។ នីមួយៗគូសផែនទីទៅ Path Item។ តម្រូវក្នុង 3.0 ស្រេចចិត្តក្នុង 3.1។|paths: {"/pets/{id}": {...}}|${OAS}#paths-object
webhooks|3.1 only: map of named Path Items describing requests the API sends to the consumer (incoming from the provider's view).|3.1 តែប៉ុណ្ណោះ៖ ផែនទីនៃ Path Item ដែលមានឈ្មោះ ពិពណ៌នាសំណើដែល API ផ្ញើទៅអ្នកប្រើ។|webhooks: {newPet: {post: {...}}}|${OAS}#oas-webhooks
components|Reusable objects: schemas, responses, parameters, examples, requestBodies, headers, securitySchemes, links, callbacks (3.1: pathItems). Reference with $ref: '#/components/schemas/Pet'.|វត្ថុប្រើឡើងវិញ៖ schemas, responses, parameters, examples, requestBodies, headers, securitySchemes, links, callbacks (3.1៖ pathItems)។ យោងជាមួយ $ref: '#/components/schemas/Pet'។|$ref: '#/components/schemas/Pet'|${OAS}#components-object
security|Top-level Security Requirement array: alternatives (OR) of schemes (AND inside an object). An empty object {} makes auth optional.|អារេ Security Requirement កម្រិតកំពូល៖ ជម្រើស (OR) នៃ scheme (AND ក្នុង object)។ object ទទេ {} ធ្វើឲ្យ auth ស្រេចចិត្ត។|security: [{bearerAuth: []}]|${OAS}#security-requirement-object
tags|Tag Objects with name, description, externalDocs: order and describe the groups shown in docs.|Tag Object ជាមួយ name, description, externalDocs៖ តម្រៀប និងពិពណ៌នាក្រុមដែលបង្ហាញក្នុងឯកសារ។|tags: [{name: pets}]|${OAS}#tag-object
externalDocs|Link to extended documentation (url required).|តំណទៅឯកសារបន្ថែម (url តម្រូវ)។|externalDocs: {url: "https://docs.example.com"}|${OAS}#external-documentation-object
jsonSchemaDialect|3.1 only: default $schema dialect for Schema Objects.|3.1 តែប៉ុណ្ណោះ៖ dialect $schema លំនាំដើមសម្រាប់ Schema Object។|jsonSchemaDialect: https://spec.openapis.org/oas/3.1/dialect/base|${OAS}#openapi-object
`.replace(/\$\{OAS\}/g, OAS),
    ),
  ),
  sec(
    "operations",
    "Path items and operations",
    "Path item និង operation",
    table(
      `
Path Item Object|Holds get, put, post, delete, options, head, patch, trace (3.1 does not add QUERY), shared parameters and servers, summary, description and $ref.|ផ្ទុក get, put, post, delete, options, head, patch, trace ព្រមទាំង parameters និង servers រួម summary description និង $ref។|"/pets": {get: {...}, post: {...}}|${OAS}#path-item-object
Operation Object|tags, summary, description, operationId (unique, used by code generators), parameters, requestBody, responses (required), callbacks, deprecated, security, servers.|tags, summary, description, operationId (មិនស្ទួន ប្រើដោយ code generator) parameters, requestBody, responses (តម្រូវ) callbacks, deprecated, security, servers។|operationId: listPets|${OAS}#operation-object
Parameter Object|name, in (query, header, path, cookie), required (path is always true), schema or content, style/explode, deprecated, example(s).|name, in (query, header, path, cookie) required (path គឺ true ជានិច្ច) schema ឬ content style/explode deprecated example(s)។|{name: limit, in: query, schema: {type: integer}}|${OAS}#parameter-object
Parameter style|simple (path, header default), form (query, cookie default; explode true), matrix, label, spaceDelimited, pipeDelimited, deepObject.|simple (លំនាំដើម path, header) form (លំនាំដើម query, cookie; explode true) matrix, label, spaceDelimited, pipeDelimited, deepObject។|style: deepObject, explode: true|${OAS}#style-values
Request Body Object|description, content (media type map) and required (default false). GET/HEAD/DELETE bodies have undefined semantics.|description, content (ផែនទី media type) និង required (លំនាំដើម false)។ body ក្នុង GET/HEAD/DELETE មិនមានអត្ថន័យកំណត់។|requestBody: {content: {application/json: {schema: {...}}}}|${OAS}#request-body-object
Media Type Object|schema, example(s), encoding (multipart and urlencoded part details: contentType, headers, style). Keys may be wildcards like image/*.|schema, example(s) encoding (ព័ត៌មានលម្អិតផ្នែក multipart និង urlencoded៖ contentType, headers, style)។ key អាចជា wildcard ដូច image/*។|application/json: {schema: {$ref: ...}}|${OAS}#media-type-object
Responses Object|Keys are status codes ("200"), ranges ("4XX") or default. At least one response is required; a successful one should be documented.|key ជាកូដស្ថានភាព ("200") ជួរ ("4XX") ឬ default។ តម្រូវការឆ្លើយតបយ៉ាងតិចមួយ គួរចងក្រងឯកសារមួយជោគជ័យ។|responses: {"200": {description: OK}, default: {...}}|${OAS}#responses-object
Response Object|description (required), headers, content, links.|description (តម្រូវ) headers, content, links។|"200": {description: OK, content: {...}}|${OAS}#response-object
Header Object|Same as a Parameter without name and in; used in responses and encoding.|ដូច Parameter ដោយគ្មាន name និង in ប្រើក្នុង responses និង encoding។|headers: {X-Rate-Limit: {schema: {type: integer}}}|${OAS}#header-object
Callback Object|Map of runtime expressions ("{$request.body#/callbackUrl}") to Path Items: out-of-band requests the API makes after an operation.|ផែនទីនៃ runtime expression ("{$request.body#/callbackUrl}") ទៅ Path Item៖ សំណើក្រៅដែល API ធ្វើបន្ទាប់ពី operation។|"{$request.body#/url}": {post: {...}}|${OAS}#callback-object
Link Object|Design-time links from a response to another operation (operationId + parameters with runtime expressions).|តំណពេលរចនាពីការឆ្លើយតបទៅ operation ផ្សេង (operationId + parameters ជាមួយ runtime expression)។|links: {GetUser: {operationId: getUser, parameters: {id: "$response.body#/id"}}}|${OAS}#link-object
Example Object|summary, description, value or externalValue (mutually exclusive).|summary, description, value ឬ externalValue (មិនអាចរួមគ្នា)។|examples: {ok: {value: {id: 1}}}|${OAS}#example-object
`.replace(/\$\{OAS\}/g, OAS),
    ),
  ),
  sec(
    "schema",
    "Schema Object and security",
    "Schema Object និងសុវត្ថិភាព",
    table(
      `
Schema Object 3.0|A superset-subset of JSON Schema draft 4/5: type (single), nullable: true, exclusiveMinimum boolean, example, discriminator, xml, externalDocs.|ក្រុមរង/ក្រុមធំនៃ JSON Schema draft 4/5៖ type (មួយ) nullable: true, exclusiveMinimum boolean, example, discriminator, xml, externalDocs។|type: string, nullable: true|https://spec.openapis.org/oas/v3.0.3#schema-object
Schema Object 3.1|Full JSON Schema 2020-12: type arrays (["string","null"]), const, examples, $defs, prefixItems, if/then/else, contentEncoding; nullable is removed.|JSON Schema 2020-12 ពេញលេញ៖ type array (["string","null"]) const, examples, $defs, prefixItems, if/then/else, contentEncoding។ nullable ត្រូវបានលុប។|type: [string, "null"]|${OAS}#schema-object
Composition|allOf (all), oneOf (exactly one), anyOf (one or more), not. Combine with discriminator for polymorphism.|allOf (ទាំងអស់) oneOf (មួយប៉ុណ្ណោះ) anyOf (មួយ ឬច្រើន) not។ ផ្សំជាមួយ discriminator សម្រាប់ polymorphism។|oneOf: [{$ref: Cat}, {$ref: Dog}]|${OAS}#composition-and-inheritance-polymorphism
Discriminator|propertyName (+ mapping) tells tools which oneOf/anyOf/allOf branch applies from the value of a property.|propertyName (+ mapping) ប្រាប់ឧបករណ៍ថាសាខា oneOf/anyOf/allOf ណាអនុវត្តពីតម្លៃនៃ property។|discriminator: {propertyName: petType}|${OAS}#discriminator-object
Security Scheme Object|type: apiKey (name, in), http (scheme basic/bearer, bearerFormat), oauth2 (flows), openIdConnect (openIdConnectUrl), mutualTLS (3.1).|type: apiKey (name, in) http (scheme basic/bearer, bearerFormat) oauth2 (flows) openIdConnect (openIdConnectUrl) mutualTLS (3.1)។|bearerAuth: {type: http, scheme: bearer, bearerFormat: JWT}|${OAS}#security-scheme-object
OAuth Flows Object|implicit, password, clientCredentials, authorizationCode; each has authorizationUrl/tokenUrl, refreshUrl and a scopes map.|implicit, password, clientCredentials, authorizationCode នីមួយៗមាន authorizationUrl/tokenUrl, refreshUrl និងផែនទី scopes។|flows: {clientCredentials: {tokenUrl: ..., scopes: {read: Read}}}|${OAS}#oauth-flows-object
Specification extensions|Keys starting x- are allowed almost anywhere for vendor data (x-internal, x-codegen).|key ចាប់ផ្ដើមដោយ x- ត្រូវបានអនុញ្ញាតស្ទើរគ្រប់ទីកន្លែងសម្រាប់ទិន្នន័យអ្នកលក់ (x-internal, x-codegen)។|x-internal: true|${OAS}#specification-extensions
Migrating 3.0 to 3.1|Replace nullable with type arrays, exclusiveMinimum booleans with numbers, example with examples, allow $ref siblings, move file upload to contentMediaType.|ជំនួស nullable ដោយ type array, exclusiveMinimum boolean ដោយលេខ example ដោយ examples អនុញ្ញាត sibling របស់ $ref ផ្លាស់ទីការផ្ទុកឡើងឯកសារទៅ contentMediaType។||https://www.openapis.org/blog/2021/02/16/migrating-from-openapi-3-0-to-3-1-0
`.replace(/\$\{OAS\}/g, OAS),
    ),
  ),
];

const SW = "https://swagger.io/specification/v2/";

export const swaggerSections: RefSection[] = [
  sec(
    "root",
    "Swagger 2.0 root fields",
    "វាលឫស Swagger 2.0",
    table(
      `
swagger|Required, must be the string "2.0".|តម្រូវ ត្រូវតែជាខ្សែអក្សរ "2.0"។|swagger: "2.0"|${SW}
info|title, version required; description, termsOfService, contact, license.|title, version តម្រូវ description, termsOfService, contact, license។|info: {title: Pets, version: "1"}|${SW}
host / basePath / schemes|Replace OpenAPI 3 servers: host (name[:port]), basePath (starts with /), schemes (http, https, ws, wss).|ជំនួស servers របស់ OpenAPI 3៖ host (name[:port]) basePath (ចាប់ផ្ដើមដោយ /) schemes (http, https, ws, wss)។|host: api.example.com, basePath: /v1, schemes: [https]|${SW}
consumes / produces|Global lists of media types for request and response bodies; operations may override.|បញ្ជីសកលនៃ media type សម្រាប់ body សំណើ និងការឆ្លើយតប operation អាចបដិសេធ។|produces: [application/json]|${SW}
paths|Path Item with operations; parameters in: path, query, header, formData, body.|Path Item ជាមួយ operation parameters in: path, query, header, formData, body។|paths: {/pets: {get: {...}}}|${SW}
definitions|Reusable schemas (OpenAPI 3: components/schemas). Referenced as $ref: '#/definitions/Pet'.|schema ប្រើឡើងវិញ (OpenAPI 3៖ components/schemas)។ យោងជា $ref: '#/definitions/Pet'។|$ref: '#/definitions/Pet'|${SW}
parameters / responses|Reusable parameters and responses at the root (in 3.0 under components).|parameters និង responses ប្រើឡើងវិញនៅឫស (ក្នុង 3.0 ក្រោម components)។|$ref: '#/parameters/limit'|${SW}
securityDefinitions|basic, apiKey (name, in header/query) and oauth2 (flow: implicit, password, application, accessCode; scopes).|basic, apiKey (name, in header/query) និង oauth2 (flow: implicit, password, application, accessCode; scopes)។|securityDefinitions: {api_key: {type: apiKey, name: X-Key, in: header}}|${SW}
security / tags / externalDocs|Same ideas as OpenAPI 3.|គំនិតដូច OpenAPI 3។|security: [{api_key: []}]|${SW}
`.replace(/\$\{SW\}/g, SW),
    ),
  ),
  sec(
    "differences",
    "Swagger 2.0 vs OpenAPI 3.x",
    "Swagger 2.0 ធៀប OpenAPI 3.x",
    table(`
Request body|2.0: a parameter with in: body (one) or formData. 3.x: dedicated requestBody with per-media-type schemas.|2.0៖ parameter ជាមួយ in: body (មួយ) ឬ formData។ 3.x៖ requestBody ជាក់លាក់ជាមួយ schema ក្នុងមួយ media type។||https://spec.openapis.org/oas/v3.0.3
Servers|2.0: host + basePath + schemes. 3.x: servers array with variables.|2.0៖ host + basePath + schemes។ 3.x៖ អារេ servers ជាមួយ variables។||
Components|2.0: definitions/parameters/responses/securityDefinitions at root. 3.x: everything under components.|2.0៖ definitions/parameters/responses/securityDefinitions នៅឫស។ 3.x៖ អ្វីៗទាំងអស់ក្រោម components។||
Polymorphism and composition|2.0: allOf and discriminator only. 3.x adds oneOf, anyOf, not.|2.0៖ allOf និង discriminator តែប៉ុណ្ណោះ។ 3.x បន្ថែម oneOf, anyOf, not។||
Callbacks and links|Not in 2.0; added in 3.0. Webhooks arrive in 3.1.|មិនមានក្នុង 2.0 បន្ថែមក្នុង 3.0។ Webhook មកដល់ក្នុង 3.1។||
Tooling name|"Swagger" now means the SmartBear tooling (Swagger UI, Editor, Codegen); the specification itself is the OpenAPI Specification since 3.0. Swagger 2.0 is still widely deployed and should be migrated.|"Swagger" ឥឡូវមានន័យថាឧបករណ៍ SmartBear (Swagger UI, Editor, Codegen) ខ្លួន specification គឺ OpenAPI Specification តាំងពី 3.0។ Swagger 2.0 នៅតែដាក់ពង្រាយទូលំទូលាយ ហើយគួរធ្វើចំណាកស្រុក។||https://swagger.io/specification/v2/
Converting|swagger2openapi or the Swagger Converter turn 2.0 into 3.0; review nullable, file uploads and examples afterwards.|swagger2openapi ឬ Swagger Converter បម្លែង 2.0 ទៅ 3.0 ពិនិត្យ nullable ការផ្ទុកឡើងឯកសារ និងឧទាហរណ៍ក្រោយ។||https://converter.swagger.io/
`),
  ),
  sec(
    "tooling",
    "Swagger tooling",
    "ឧបករណ៍ Swagger",
    table(`
Swagger UI|Renders interactive docs with Try it out from an OpenAPI document. Disable Try it out or restrict servers in production.|បង្ហាញឯកសារអន្តរកម្មជាមួយ Try it out ពីឯកសារ OpenAPI។ បិទ Try it out ឬកំណត់ servers ក្នុងផលិតកម្ម។||https://swagger.io/tools/swagger-ui/
Swagger Editor|Browser editor with live validation and preview.|កម្មវិធីកែសម្រួលក្នុងកម្មវិធីរុករកជាមួយការផ្ទៀងផ្ទាត់ និងការមើលជាមុនផ្ទាល់។||https://swagger.io/tools/swagger-editor/
Swagger Codegen / OpenAPI Generator|Generate clients, servers and stubs for dozens of languages from the spec.|បង្កើត client, server និង stub សម្រាប់ភាសាច្រើនសិបពី spec។||https://openapi-generator.tech/
springdoc-openapi|Spring Boot libraries (springdoc-openapi-starter-webmvc-ui) generate OpenAPI 3 from controllers; replaces springfox for Swagger 2.|បណ្ណាល័យ Spring Boot (springdoc-openapi-starter-webmvc-ui) បង្កើត OpenAPI 3 ពី controller ជំនួស springfox សម្រាប់ Swagger 2។||https://springdoc.org/
`),
  ),
];

const JS = "https://json-schema.org/understanding-json-schema/reference/";

export const jsonSchemaSections: RefSection[] = [
  sec(
    "drafts",
    "Drafts and dialects",
    "draft និង dialect",
    table(`
Draft-04|Older; exclusiveMinimum/Maximum are booleans, id (not $id), no const. Basis of OpenAPI 3.0 and Swagger.|ចាស់ជាងគេ exclusiveMinimum/Maximum ជា boolean id (មិនមែន $id) គ្មាន const។ មូលដ្ឋានរបស់ OpenAPI 3.0 និង Swagger។|"$schema": "http://json-schema.org/draft-04/schema#"|https://json-schema.org/specification-links
Draft-07|Adds if/then/else, readOnly/writeOnly, $comment, contentMediaType. The most widely supported (Ajv default).|បន្ថែម if/then/else, readOnly/writeOnly, $comment, contentMediaType។ គាំទ្រទូលំទូលាយបំផុត (លំនាំដើម Ajv)។|"$schema": "http://json-schema.org/draft-07/schema#"|https://json-schema.org/specification-links
2019-09|Adds $defs, $anchor, $recursiveRef, unevaluatedProperties/Items, dependentRequired/Schemas, minContains/maxContains.|បន្ថែម $defs, $anchor, $recursiveRef, unevaluatedProperties/Items, dependentRequired/Schemas, minContains/maxContains។|"$schema": "https://json-schema.org/draft/2019-09/schema"|https://json-schema.org/specification-links
2020-12|Current: prefixItems replaces tuple items, $dynamicRef/$dynamicAnchor, vocabularies. Used by OpenAPI 3.1.|បច្ចុប្បន្ន៖ prefixItems ជំនួស items tuple, $dynamicRef/$dynamicAnchor, vocabularies។ ប្រើដោយ OpenAPI 3.1។|"$schema": "https://json-schema.org/draft/2020-12/schema"|https://json-schema.org/specification-links
$schema / $id|$schema picks the dialect; $id gives the base URI for resolving $ref. Always declare $schema.|$schema ជ្រើស dialect $id ផ្តល់ base URI សម្រាប់ដោះស្រាយ $ref។ ប្រកាស $schema ជានិច្ច។|"$id": "https://example.com/pet.json"|https://json-schema.org/understanding-json-schema/structuring
`),
  ),
  sec(
    "general",
    "Types and generic keywords",
    "ប្រភេទ និងពាក្យគន្លឹះទូទៅ",
    table(
      `
type|One of null, boolean, object, array, number, integer, string, or an array of them (draft 4+).|មួយក្នុង null, boolean, object, array, number, integer, string ឬអារេនៃពួកវា (draft 4+)។|{"type": ["string", "null"]}|${JS}type
enum|Value must equal one of the listed values.|តម្លៃត្រូវតែស្មើនឹងតម្លៃមួយក្នុងបញ្ជី។|{"enum": ["red", "green"]}|${JS}enum
const|Value must equal exactly this one value (draft 6+).|តម្លៃត្រូវតែស្មើនឹងតម្លៃនេះតែមួយ (draft 6+)។|{"const": "v1"}|${JS}const
default / examples|Annotations only: they are not applied by validation. examples is an array.|ជា annotation តែប៉ុណ្ណោះ៖ validation មិនអនុវត្តវាទេ។ examples ជាអារេ។|{"default": 10}|${JS}annotations
title / description|Human-readable annotations used by documentation and form generators.|annotation អានបានសម្រាប់មនុស្ស ប្រើដោយឯកសារ និង form generator។|{"title": "Age"}|${JS}annotations
readOnly / writeOnly|Property is set by the server only / by the client only (never returned).|property ត្រូវបានកំណត់ដោយម៉ាស៊ីនមេតែប៉ុណ្ណោះ / ដោយ client តែប៉ុណ្ណោះ (មិនត្រូវបានត្រឡប់)។|{"readOnly": true}|${JS}annotations
deprecated|2019-09+: the instance should no longer be used.|2019-09+៖ instance មិនគួរត្រូវបានប្រើទៀតទេ។|{"deprecated": true}|${JS}annotations
$ref|Reference another schema by URI or JSON Pointer. In draft 7 and earlier it replaces siblings; from 2019-09 siblings apply.|យោង schema ផ្សេងដោយ URI ឬ JSON Pointer។ ក្នុង draft 7 និងមុន វាជំនួស sibling ចាប់ពី 2019-09 sibling អនុវត្ត។|{"$ref": "#/$defs/address"}|https://json-schema.org/understanding-json-schema/structuring
$defs / definitions|Container for reusable subschemas ($defs in 2019-09+, definitions before).|កុងតេន័រសម្រាប់ subschema ប្រើឡើងវិញ ($defs ក្នុង 2019-09+ definitions មុននោះ)។|{"$defs": {"id": {"type": "integer"}}}|https://json-schema.org/understanding-json-schema/structuring
`.replace(/\$\{JS\}/g, JS),
    ),
  ),
  sec(
    "string",
    "String, number, object and array keywords",
    "ពាក្យគន្លឹះ string, number, object និង array",
    table(
      `
minLength / maxLength|Unicode code point length of a string.|ប្រវែង code point Unicode នៃ string។|{"type":"string","minLength":1,"maxLength":64}|${JS}string
pattern|ECMA-262 regular expression, unanchored (use ^ and $). Beware catastrophic patterns.|កន្សោមទៀងទាត់ ECMA-262 មិនមាន anchor (ប្រើ ^ និង $)។ ប្រយ័ត្នលំនាំ catastrophic។|{"pattern": "^[A-Z]{2}\\\\d{4}$"}|${JS}string
format|Semantic hint: date-time, date, time, email, hostname, ipv4, ipv6, uri, uuid, regex, json-pointer. An annotation unless the validator enables format assertion.|ការណែនាំតាមន័យ៖ date-time, date, time, email, hostname, ipv4, ipv6, uri, uuid, regex, json-pointer។ ជា annotation លើកលែងតែ validator បើក format assertion។|{"format": "date-time"}|${JS}string#built-in-formats
contentEncoding / contentMediaType|Describe encoded string content (base64, application/json) as annotations (2019-09+).|ពិពណ៌នាខ្លឹមសារ string ដែលអ៊ិនកូដ (base64, application/json) ជា annotation (2019-09+)។|{"contentEncoding": "base64"}|${JS}string#media
minimum / maximum|Inclusive numeric bounds; exclusiveMinimum / exclusiveMaximum are numbers in draft 6+ (booleans in draft 4).|ព្រំដែនលេខរួមបញ្ចូល exclusiveMinimum / exclusiveMaximum ជាលេខក្នុង draft 6+ (boolean ក្នុង draft 4)។|{"minimum": 0, "exclusiveMaximum": 100}|${JS}numeric
multipleOf|Number must be a multiple of the value (beware floating point: 0.1 steps).|លេខត្រូវតែជាពហុគុណនៃតម្លៃ (ប្រយ័ត្ន floating point៖ ជំហាន 0.1)។|{"multipleOf": 0.01}|${JS}numeric
properties / required|properties describes named members; required (array of names) lists mandatory ones. Undeclared members are allowed unless restricted.|properties ពិពណ៌នាសមាជិកដែលមានឈ្មោះ required (អារេឈ្មោះ) រាយសមាជិកចាំបាច់។ សមាជិកមិនបានប្រកាសត្រូវបានអនុញ្ញាតលើកលែងតែកំណត់។|{"required": ["id"]}|${JS}object
additionalProperties|false (or a schema) restricts members not in properties/patternProperties. Beware: it ignores properties from allOf branches; use unevaluatedProperties.|false (ឬ schema) កំណត់សមាជិកដែលមិនមានក្នុង properties/patternProperties។ ប្រយ័ត្ន៖ វាមិនអើពើ properties ពីសាខា allOf ប្រើ unevaluatedProperties។|{"additionalProperties": false}|${JS}object#additionalproperties
patternProperties / propertyNames|Schemas applied to members whose names match a regex / to every property name.|schema អនុវត្តលើសមាជិកដែលឈ្មោះត្រូវនឹង regex / លើគ្រប់ឈ្មោះ property។|{"propertyNames": {"pattern": "^[a-z]+$"}}|${JS}object
minProperties / maxProperties|Bounds on the member count.|ព្រំដែនលើចំនួនសមាជិក។|{"maxProperties": 10}|${JS}object
dependentRequired / dependentSchemas|2019-09: if a property exists, other properties are required / another schema applies (replaces dependencies).|2019-09៖ បើ property មាន property ផ្សេងត្រូវបានតម្រូវ / schema ផ្សេងអនុវត្ត (ជំនួស dependencies)។|{"dependentRequired": {"card": ["cvv"]}}|${JS}conditionals
items / prefixItems|2020-12: prefixItems = positional (tuple) schemas, items = schema for the rest. Before 2020-12 items could be an array and additionalItems the rest.|2020-12៖ prefixItems = schema តាមទីតាំង (tuple) items = schema សម្រាប់ផ្សេងទៀត។ មុន 2020-12 items អាចជាអារេ ហើយ additionalItems ជាផ្សេងទៀត។|{"prefixItems":[{"type":"number"}],"items":false}|${JS}array
contains / minContains / maxContains|At least (or between) N items must match a subschema.|ធាតុយ៉ាងតិច (ឬចន្លោះ) N ត្រូវតែត្រូវនឹង subschema។|{"contains": {"type":"integer"}, "minContains": 2}|${JS}array#contains
minItems / maxItems / uniqueItems|Length bounds and distinctness of array items.|ព្រំដែនប្រវែង និងភាពខុសគ្នានៃធាតុអារេ។|{"minItems": 1, "uniqueItems": true}|${JS}array
`.replace(/\$\{JS\}/g, JS),
    ),
  ),
  sec(
    "logic",
    "Composition and conditionals",
    "ការផ្សំ និងលក្ខខណ្ឌ",
    table(
      `
allOf|Valid against every subschema (AND); used for inheritance and mixins.|ត្រឹមត្រូវចំពោះរាល់ subschema (AND) ប្រើសម្រាប់ inheritance និង mixin។|{"allOf": [{"$ref": "#/$defs/base"}]}|${JS}combining
anyOf|Valid against at least one subschema (OR).|ត្រឹមត្រូវចំពោះ subschema យ៉ាងតិចមួយ (OR)។|{"anyOf": [{"type":"string"},{"type":"number"}]}|${JS}combining
oneOf|Valid against exactly one subschema (XOR); overlapping branches make it fail.|ត្រឹមត្រូវចំពោះ subschema មួយប៉ុណ្ណោះ (XOR) សាខាត្រួតគ្នាធ្វើឲ្យវាបរាជ័យ។|{"oneOf": [{"type":"integer"},{"type":"string"}]}|${JS}combining
not|Must not be valid against the subschema.|មិនត្រូវត្រឹមត្រូវចំពោះ subschema។|{"not": {"type": "null"}}|${JS}combining
if / then / else|Conditional validation (draft 7+): if if passes then must pass, else else must pass.|validation មានលក្ខខណ្ឌ (draft 7+)៖ បើ if ជាប់ នោះ then ត្រូវជាប់ បើមិនដូច្នោះ else ត្រូវជាប់។|{"if":{"properties":{"c":{"const":"US"}}},"then":{"required":["zip"]}}|${JS}conditionals
unevaluatedProperties / unevaluatedItems|2019-09+: restrict members and items not covered by any adjacent keyword, including through $ref and allOf.|2019-09+៖ កំណត់សមាជិក និងធាតុដែលមិនត្រូវបានគ្របដណ្តប់ដោយពាក្យគន្លឹះជិតខាងណាមួយ រួមទាំងតាម $ref និង allOf។|{"unevaluatedProperties": false}|${JS}object#unevaluatedproperties
Validators|Ajv (JavaScript), networknt json-schema-validator and Everit (Java), jsonschema (Python). Check which drafts and formats they support; run the official JSON-Schema-Test-Suite.|Ajv (JavaScript) networknt json-schema-validator និង Everit (Java) jsonschema (Python)។ ពិនិត្យថា draft និង format ណាដែលពួកគេគាំទ្រ ដំណើរការ JSON-Schema-Test-Suite ផ្លូវការ។||https://github.com/json-schema-org/JSON-Schema-Test-Suite
`.replace(/\$\{JS\}/g, JS),
    ),
  ),
];
