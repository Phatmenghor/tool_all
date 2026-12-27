/* Application, API and infrastructure configuration profiles. */
import { CONVERT_TOOLS } from "../../../json/convert";
import { Opts } from "../../../shared/opts";
import { TextOut } from "../../../shared/report";
import { parseYaml, stringifyDocuments, stringifyYaml, yamlValues } from "../../core";
import { compileLocalYamlSchema } from "../../core/schema";
import { fromText, yamlText } from "../spec";
import {
  platformMessage,
  area,
  fail,
  field,
  finding,
  generator,
  integer,
  numberField,
  list,
  map,
  mapping,
  object,
  report,
  single,
  str,
  unknownKeys,
  validation,
  type Finding,
  type Mapping,
} from "./shared";

const titleField = field("title", "Example API");
const apiVersionField = field("apiVersion", "1.0.0");
const springName = field("applicationName", "example");
const springPort = numberField("port", 8080, 0, 65535);
const supportedOpenApi = ["3.0.3", "3.1.0"] as const;
const supportedAsyncApi = ["2.6.0", "3.0.0"] as const;
const methods = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

function springChecks(value: unknown, path: string): Finding[] {
  if (!mapping(value)) return [finding(path, platformMessage("springConfigurationDocumentsMustBeMappings"))];
  const found: Finding[] = [];
  const port = map(value.server).port ?? value["server.port"];
  if (
    port !== undefined &&
    !(typeof port === "string" && /^\$\{[^{}]+\}$/.test(port)) &&
    !(/^-?\d+$/.test(String(port)) && Number(port) >= -1 && Number(port) <= 65535)
  )
    found.push(finding(path + "/server/port", platformMessage("use1APortFrom0")));
  const spring = map(value.spring);
  const activeOnProfile = map(map(spring.config).activate)["on-profile"] ?? value["spring.config.activate.on-profile"];
  if (activeOnProfile !== undefined && (map(spring.profiles).active !== undefined || value["spring.profiles.active"] !== undefined)) {
    found.push(finding(path + "/spring/profiles/active", platformMessage("profileActivatedDocumentsCannotSetSpring")));
  }
  if (spring.profiles !== undefined && typeof spring.profiles === "string")
    found.push(finding(path + "/spring/profiles", platformMessage("useSpringConfigActivateOnProfile"), "warning"));
  return found;
}

function localReference(value: Mapping, ref: string): boolean {
  if (ref === "#") return true;
  if (!ref.startsWith("#/")) return true;
  try {
    const parts = decodeURIComponent(ref.slice(2))
      .split("/")
      .map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"));
    let current: unknown = value;
    for (const part of parts) {
      if ((!mapping(current) && !Array.isArray(current)) || !Object.hasOwn(current, part)) return false;
      current = (current as Mapping)[part];
    }
    return true;
  } catch {
    return false;
  }
}

function apiRefs(root: Mapping): Finding[] {
  const findings: Finding[] = [];
  const todo: [unknown, string][] = [[root, ""]];
  while (todo.length) {
    const [value, path] = todo.pop()!;
    if (!mapping(value) && !Array.isArray(value)) continue;
    for (const [key, child] of Object.entries(value)) {
      const at = path + "/" + key;
      if (key === "$ref" && typeof child === "string") {
        if (!child.startsWith("#")) findings.push(finding(at, platformMessage("externalReferencesAreLeftUnresolved"), "warning"));
        else if (!localReference(root, child)) findings.push(finding(at, platformMessage("referenceTargetDoesNotExist")));
      }
      todo.push([child, at]);
    }
  }
  return findings;
}

function apiInfo(value: Mapping): Finding[] {
  const info = map(value.info);
  return ["title", "version"].flatMap((field) =>
    typeof info[field] === "string" && info[field] ? [] : [finding("/info/" + field, platformMessage("aNonemptyStringIsRequired"))],
  );
}

export function validateOpenApi(value: unknown): Finding[] {
  if (!mapping(value)) return [finding("/", platformMessage("openapiDocumentsMustBeMappings"))];
  const found = [...apiInfo(value), ...apiRefs(value)];
  const version = String(value.openapi);
  if (!/^3\.[01]\.\d+$/.test(version)) found.push(finding("/openapi", platformMessage("expectedAnOpenAPI30X")));
  if (!mapping(value.paths) && (version.startsWith("3.0") || (!mapping(value.components) && !mapping(value.webhooks))))
    found.push(finding("/paths", platformMessage("providePathsOrComponentsWebhooksFor")));
  const operationIds = new Set<string>();
  for (const [path, entry] of Object.entries(map(value.paths))) {
    if (path.startsWith("x-")) continue;
    if (!path.startsWith("/") || !mapping(entry)) {
      found.push(finding("/paths/" + path, platformMessage("pathKeysBeginWithAndMap")));
      continue;
    }
    found.push(...unknownKeys(entry, [...methods, "$ref", "summary", "description", "servers", "parameters"], "/paths" + path));
    for (const method of methods.filter((method) => Object.hasOwn(entry, method))) {
      const at = "/paths" + path + "/" + method;
      const op = map(entry[method]);
      if (!mapping(op.responses) || !Object.keys(op.responses).length)
        found.push(finding(at + "/responses", platformMessage("anOperationNeedsAtLeastOne")));
      for (const [status, rawResponse] of Object.entries(map(op.responses))) {
        if (status.startsWith("x-")) continue;
        const response = map(rawResponse);
        if (!/^(?:default|[1-5](?:[0-9]{2}|XX))$/.test(status))
          found.push(finding(at + "/responses/" + status, platformMessage("invalidResponseStatusKey")));
        if (!response.$ref && typeof response.description !== "string")
          found.push(finding(at + "/responses/" + status, platformMessage("responseDescriptionIsRequired")));
      }
      if (typeof op.operationId === "string") {
        if (operationIds.has(op.operationId)) found.push(finding(at + "/operationId", platformMessage("operationIDsMustBeUnique")));
        operationIds.add(op.operationId);
      }
      const params = [...list(entry.parameters), ...list(op.parameters)].map(map);
      if (!params.some((item) => item.$ref))
        for (const match of path.matchAll(/\{([^}]+)\}/g)) {
          if (!params.some((item) => item.name === match[1] && item.in === "path" && item.required === true))
            found.push(finding(at + "/parameters", platformMessage("requiredPathParameter", { parameter: match[1] })));
        }
    }
  }
  return found;
}

function validateAsyncApi(value: unknown): Finding[] {
  if (!mapping(value)) return [finding("/", platformMessage("asyncapiDocumentsMustBeMappings"))];
  const found = [...apiInfo(value), ...apiRefs(value)];
  const version = String(value.asyncapi);
  if (!/^[23]\.\d+\.\d+$/.test(version)) found.push(finding("/asyncapi", platformMessage("expectedAnAsyncAPI2XOr")));
  if (version.startsWith("2.") && !mapping(value.channels)) found.push(finding("/channels", platformMessage("asyncapi2RequiresChannels")));
  else if (value.channels !== undefined && !mapping(value.channels))
    found.push(finding("/channels", platformMessage("channelMustBeAMapping")));
  for (const [key, channel] of Object.entries(map(value.channels))) {
    if (!mapping(channel)) found.push(finding("/channels/" + key, platformMessage("channelMustBeAMapping")));
    if (mapping(channel) && version.startsWith("2."))
      for (const op of ["publish", "subscribe"]) {
        if (channel[op] && !mapping(map(channel[op]).message))
          found.push(finding("/channels/" + key + "/" + op + "/message", platformMessage("anOperationNeedsAMessage")));
      }
  }
  if (version.startsWith("3."))
    for (const [key, item] of Object.entries(map(value.operations))) {
      const op = map(item);
      if (op.$ref) continue;
      if (op.action !== "send" && op.action !== "receive")
        found.push(finding("/operations/" + key + "/action", platformMessage("chooseSendOrReceive")));
      if (typeof map(op.channel).$ref !== "string")
        found.push(finding("/operations/" + key + "/channel", platformMessage("referenceAnExistingChannel")));
    }
  return found;
}

function cloudFormation(source: string) {
  const docs = parseYaml(source);
  if (docs.length !== 1) return [finding("/", platformMessage("provideExactlyOneTemplateDocument"))];
  const [value] = yamlValues(source);
  const root = map(value);
  const results: Finding[] = [];
  if (!mapping(root.Resources) || !Object.keys(root.Resources).length)
    return [finding("/Resources", platformMessage("defineAtLeastOneResource"))];
  const required = {
    "AWS::SQS::Queue": [],
    "AWS::SNS::Topic": [],
    "AWS::S3::Bucket": [],
    "AWS::DynamoDB::Table": ["AttributeDefinitions", "KeySchema"],
    "AWS::Lambda::Function": ["Code", "Role"],
    "AWS::IAM::Role": ["AssumeRolePolicyDocument"],
    "AWS::EC2::Instance": [],
    "AWS::EC2::SecurityGroup": ["GroupDescription"],
    "AWS::Logs::LogGroup": [],
    "AWS::SSM::Parameter": ["Type", "Value"],
  } as const;
  for (const [key, entry] of Object.entries(root.Resources)) {
    const resource = map(entry);
    const type = resource.Type;
    const at = "/Resources/" + key;
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(key)) results.push(finding(at, platformMessage("logicalIDsMustBeAlphanumericAnd")));
    if (typeof type !== "string" || !/^(?:[A-Za-z0-9]+::[A-Za-z0-9]+::[A-Za-z0-9]+|Custom::[A-Za-z0-9_@-]+)$/.test(type)) {
      results.push(finding(at + "/Type", platformMessage("provideAValidResourceType")));
      continue;
    }
    const props = map(resource.Properties);
    if (!Object.hasOwn(required, type)) results.push(finding(at + "/Type", platformMessage("thisResourceTypeIsOutsideThe"), "warning"));
    else
      for (const name of required[type as keyof typeof required])
        if (!Object.hasOwn(props, name)) results.push(finding(at + "/Properties/" + name, platformMessage("requiredProperty")));
    if (type === "AWS::Lambda::Function" && (props.PackageType ?? "Zip") === "Zip")
      for (const name of ["Runtime", "Handler"]) {
        if (!Object.hasOwn(props, name)) results.push(finding(at + "/Properties/" + name, platformMessage("requiredForZIPFunctions")));
      }
  }
  return results;
}

function springProperties(source: string, direction: string) {
  const convertingToYaml = direction === "yaml";
  if (convertingToYaml && /^\s*#---\s*$/m.test(source)) return fail(platformMessage("convertEachProfileDocumentSeparatelyTo"));
  const input = convertingToYaml
    ? source
    : JSON.stringify(single(source), (_key, value: unknown) => (typeof value === "bigint" ? String(value) : value));
  const convert = CONVERT_TOOLS[convertingToYaml ? "properties-to-json" : "json-to-properties"];
  return Promise.resolve(convert(new Opts({ input, autoTypes: false }))).then((result) => {
    if (!(result instanceof TextOut)) return fail(platformMessage("expectedATextConversionResult"));
    const meta = {
      notes: [platformMessage("springRelaxedBindingIsPreservedBy")],
    };
    return convertingToYaml
      ? yamlText(stringifyYaml(JSON.parse(result.text)), meta)
      : new TextOut(result.text, "application.properties", "text/plain", meta);
  });
}

export const applicationTools = {
  "spring-boot-yaml-generator": generator([springName, springPort, field("includeActuator", false)], (o) => ({
    spring: { application: { name: str(o, "applicationName", "example") } },
    server: { port: integer(o, "port", 8080, 0, 65535) },
    ...(o.bool("includeActuator") ? { management: { endpoints: { web: { exposure: { include: "health,info" } } } } } : {}),
  })),
  "spring-boot-yaml-validator": fromText((source) => {
    const docs = yamlValues(source);
    return report(
      docs.flatMap((doc, index) => springChecks(doc, "/" + index)),
      { documents: docs.length },
    );
  }),
  "spring-boot-properties-converter": fromText(
    (source, o) => springProperties(source, o.choice("target", ["yaml", "properties"] as const, "properties")),
    [field("target", "properties", ["properties", "yaml"])],
  ),
  "spring-boot-profile-generator": {
    options: [springName, springPort, field("profile", "dev", ["dev", "stage", "prod"]), numberField("profilePort", 8081, 0, 65535)],
    run: ({ options }: { options: Mapping }) => {
      const o = new Opts(options);
      return yamlText(
        stringifyYaml({
          spring: { application: { name: str(o, "applicationName", "example") } },
          server: { port: integer(o, "port", 8080, 0, 65535) },
        }) +
          "---\n" +
          stringifyYaml({
            spring: { config: { activate: { "on-profile": o.choice("profile", ["dev", "stage", "prod"] as const, "dev") } } },
            server: { port: integer(o, "profilePort", 8081, 0, 65535) },
          }),
      );
    },
  },
  "openapi-yaml-generator": generator(
    [
      titleField,
      apiVersionField,
      field("specVersion", "3.1.0", supportedOpenApi),
      field("route", "/health"),
      field("method", "get", methods),
    ],
    (o) => {
      const route = str(o, "route", "/health");
      if (!route.startsWith("/") || /\s/.test(route)) return fail(platformMessage("routeMustStartWithAndContain"));
      const method = o.choice("method", methods, "get");
      const parameters = [...new Set(Array.from(route.matchAll(/\{([^{}]+)\}/g), (match) => match[1]))].map((name) => ({
        name,
        in: "path",
        required: true,
        schema: { type: "string" },
      }));
      return {
        openapi: o.choice("specVersion", supportedOpenApi, "3.1.0"),
        info: { title: str(o, "title", "Example API"), version: str(o, "apiVersion", "1.0.0") },
        paths: {
          [route]: { [method]: { ...(parameters.length ? { parameters } : {}), responses: { "200": { description: "Success" } } } },
        },
      };
    },
  ),
  "openapi-yaml-validator": validation(validateOpenApi),
  "swagger-yaml-viewer": fromText(
    (source, o) => {
      const api = object(single(source), "OpenAPI");
      const search = str(o, "search", "").toLowerCase();
      const operations = Object.entries(map(api.paths)).flatMap(([path, value]) =>
        Object.entries(map(value)).flatMap(([method, raw]) => {
          if (!methods.includes(method)) return [];
          const op = map(raw);
          const title = String(op.summary ?? op.operationId ?? "");
          if (search && ![path, method, title].some((field) => field.toLowerCase().includes(search))) return [];
          return [
            {
              method: method.toUpperCase(),
              path,
              title,
              description: op.description,
              parameters: op.parameters ?? map(value).parameters ?? [],
              responses: Object.keys(map(op.responses)).join(", "),
            },
          ];
        }),
      );
      return report(validateOpenApi(api), { title: map(api.info).title, version: api.openapi, operations });
    },
    [field("search", "")],
  ),
  "asyncapi-yaml-generator": generator(
    [
      titleField,
      apiVersionField,
      field("specVersion", "3.0.0", supportedAsyncApi),
      field("channel", "events"),
      field("direction", "send", ["send", "receive"]),
    ],
    (o) => {
      const version = o.choice("specVersion", supportedAsyncApi, "3.0.0");
      const channel = str(o, "channel", "events");
      const action = o.choice("direction", ["send", "receive"] as const, "send");
      const info = { title: str(o, "title", "Example API"), version: str(o, "apiVersion", "1.0.0") };
      const message = { name: "event", payload: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } };
      return version.startsWith("2.")
        ? { asyncapi: version, info, channels: { [channel]: { [action === "send" ? "subscribe" : "publish"]: { message } } } }
        : {
            asyncapi: version,
            info,
            channels: { events: { address: channel, messages: { event: message } } },
            operations: {
              events: { action, channel: { $ref: "#/channels/events" }, messages: [{ $ref: "#/channels/events/messages/event" }] },
            },
          };
    },
  ),
  "asyncapi-yaml-validator": validation(validateAsyncApi),
  "traefik-config-generator": generator(
    [field("name", "example"), field("host", "example.com"), field("upstreamUrl", "http://web:8080"), field("tls", false)],
    (o) => {
      const name = str(o, "name", "example");
      const host = str(o, "host", "example.com");
      if (!/^[A-Za-z0-9.-]+$/.test(host) || !/^[A-Za-z0-9_-]+$/.test(name)) return fail(platformMessage("provideALiteralHostNameAnd"));
      return {
        http: {
          routers: { [name]: { rule: "Host(`" + host + "`)", service: name, ...(o.bool("tls") ? { tls: {} } : {}) } },
          services: { [name]: { loadBalancer: { servers: [{ url: str(o, "upstreamUrl", "http://web:8080") }] } } },
        },
      };
    },
  ),
  "haproxy-data-plane-api-config-generator": generator(
    [
      field("host", "127.0.0.1"),
      numberField("port", 5555, 1, 65535),
      field("configurationFile", "/etc/haproxy/haproxy.cfg"),
      field("userList", "dataplaneapi"),
    ],
    (o) => ({
      config_version: 2,
      dataplaneapi: {
        host: str(o, "host", "127.0.0.1"),
        port: integer(o, "port", 5555, 1, 65535),
        userlist: { userlist: str(o, "userList", "dataplaneapi") },
      },
      haproxy: {
        config_file: str(o, "configurationFile", "/etc/haproxy/haproxy.cfg"),
        haproxy_bin: "/usr/sbin/haproxy",
        reload: { reload_strategy: "systemd", reload_delay: 5 },
      },
    }),
  ),
  "cloudformation-template-generator": fromText((source) => {
    const docs = parseYaml(source);
    if (docs.length !== 1) return fail(platformMessage("provideASingleResourcesMapping"));
    const doc = docs[0];
    const resources = doc.contents;
    const found = cloudFormation(stringifyYaml({ Resources: single(source) }));
    if (found.some(({ severity }) => severity === "error")) return report(found);
    doc.contents = doc.createNode({ AWSTemplateFormatVersion: "2010-09-09", Resources: resources });
    return yamlText(stringifyDocuments(docs));
  }),
  "cloudformation-template-validator": fromText((source) => report(cloudFormation(source))),
  "helm-values-generator": generator(
    [
      field("imageRepository", "nginxinc/nginx-unprivileged"),
      field("imageTag", "1.28-alpine"),
      numberField("replicas", 2, 0, 1000),
      numberField("port", 8080, 1, 65535),
    ],
    (o) => ({
      replicaCount: integer(o, "replicas", 2, 0, 1000),
      image: {
        repository: str(o, "imageRepository", "nginxinc/nginx-unprivileged"),
        tag: str(o, "imageTag", "1.28-alpine"),
        pullPolicy: "IfNotPresent",
      },
      service: { type: "ClusterIP", port: integer(o, "port", 8080, 1, 65535) },
    }),
  ),
  "helm-values-validator": validation(
    (value, o) => {
      const shape = mapping(value) ? [] : [finding("/", platformMessage("helmValuesMustBeAMapping"))];
      const schema = o.str("schema", "", false, null, 25_000);
      if (!schema || shape.length) return shape;
      const validate = compileLocalYamlSchema(schema);
      if (!validate) return [finding("/", platformMessage("theSchemaCouldNotBeCompiled"))];
      validate(value);
      return (validate.errors ?? []).map(({ instancePath, message, keyword }) => finding(instancePath || "/", message ?? keyword));
    },
    [area("schema", "")],
  ),
  "kustomize-config-generator": generator(
    [area("resources", "../base"), field("namespace", "default"), field("namePrefix", ""), area("patches", "")],
    (o) => ({
      apiVersion: "kustomize.config.k8s.io/v1beta1",
      kind: "Kustomization",
      resources: str(o, "resources", "../base")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
      namespace: str(o, "namespace", "default"),
      ...(str(o, "namePrefix", "") ? { namePrefix: str(o, "namePrefix", "") } : {}),
      ...(str(o, "patches", "") ? { patches: yamlValues(str(o, "patches", "")).map((patch) => ({ patch: stringifyYaml(patch) })) } : {}),
    }),
  ),
};
