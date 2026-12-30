/* Compose Specification generation, inspection and interchange. */
import { stringifyYaml } from "../../core";
import { fromText, yamlText } from "../spec";
import { workloadPod } from "./kubernetes";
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
  optionMap,
  report,
  single,
  str,
  unknownKeys,
  validation,
  type Mapping,
} from "./shared";

const composeOptions = [
  field("service", "web"),
  field("image", "nginxinc/nginx-unprivileged:1.28-alpine"),
  numberField("port", 8080, 1, 65535),
  area("environment", "{}"),
  field("profile", ""),
  field("healthcheck", false),
];
const envField = area("environment", "{}");
const topKeys = ["name", "version", "services", "volumes", "networks", "configs", "secrets", "include", "models"];
const serviceKeys =
  "annotations attach blkio_config build cap_add cap_drop cgroup cgroup_parent command configs container_name cpu_count cpu_percent cpu_period cpu_quota cpu_rt_runtime cpu_rt_period cpu_shares cpus cpuset credential_spec depends_on deploy develop device_cgroup_rules devices dns dns_opt dns_search domainname entrypoint env_file environment expose extends extra_hosts gpus group_add healthcheck hostname image init ipc isolation labels label_file links logging mac_address mem_limit mem_reservation mem_swappiness memswap_limit models network_mode networks oom_kill_disable oom_score_adj pid pids_limit platform ports post_start pre_stop privileged profiles provider pull_policy read_only restart runtime scale security_opt shm_size secrets stdin_open stop_grace_period stop_signal storage_opt sysctls tmpfs tty ulimits use_api_socket user userns_mode uts volumes volumes_from working_dir".split(
    " ",
  );

function composeFindings(value: unknown) {
  if (!mapping(value) || !mapping(value.services) || !Object.keys(value.services).length)
    return [finding("/services", platformMessage("provideAtLeastOneComposeService"))];
  const root = value;
  const found = unknownKeys(root, topKeys, "");
  const services = map(root.services);
  for (const [name, raw] of Object.entries(services)) {
    const path = "/services/" + name;
    if (!mapping(raw)) {
      found.push(finding(path, platformMessage("serviceMustBeAMapping")));
      continue;
    }
    const service = raw;
    found.push(...unknownKeys(service, serviceKeys, path));
    if (!service.image && !service.build && !service.extends && !service.provider)
      found.push(finding(path, platformMessage("serviceRequiresImageBuildExtendsOr")));
    for (const key of ["ports", "profiles", "volumes", "expose"]) {
      if (service[key] !== undefined && !Array.isArray(service[key]))
        found.push(finding(path + "/" + key, platformMessage("expectedAList")));
    }
    const dependencies = Array.isArray(service.depends_on)
      ? service.depends_on.map((key) => [String(key), {}] as const)
      : Object.entries(map(service.depends_on));
    for (const [key, rawDep] of dependencies) {
      const dep = map(rawDep);
      if (!Object.hasOwn(services, key) && dep.required !== false)
        found.push(finding(path + "/depends_on", platformMessage("unknownServiceDependency", { service: key })));
      if (dep.condition && !["service_started", "service_healthy", "service_completed_successfully"].includes(String(dep.condition)))
        found.push(finding(path + "/depends_on/" + key, platformMessage("unsupportedDependencyCondition")));
      if (dep.condition === "service_healthy" && !map(services[key]).healthcheck)
        found.push(finding(path + "/depends_on/" + key, platformMessage("healthConditionDependsOnAnImage"), "warning"));
    }
    if (service.privileged === true)
      found.push(finding(path + "/privileged", platformMessage("privilegedContainersCanAccessTheHost"), "warning"));
    if (typeof service.image === "string" && (service.image.endsWith(":latest") || !/[@:]/.test(service.image.split("/").at(-1) ?? "")))
      found.push(finding(path + "/image", platformMessage("pinTheImageVersionOrDigest"), "warning"));
    if (list(service.volumes).some((item) => typeof item === "string" && item.includes("docker.sock")))
      found.push(finding(path + "/volumes", platformMessage("dockerSocketAccessIsEquivalentTo"), "warning"));
  }
  return found;
}

const escapeInterpolation = (value: string) => value.replaceAll("$", () => "$$");

function interpolate(value: unknown, environment: Mapping): unknown {
  if (Array.isArray(value)) return value.map((item) => interpolate(item, environment));
  if (mapping(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, interpolate(item, environment)]));
  if (typeof value !== "string") return value;
  return value.replace(
    /\$\$|\$\{([A-Za-z_][\w]*)(?:(:?[-+?])([^{}]*))?\}|\$([A-Za-z_][\w]*)/g,
    (match, braced, operator, fallback, simple) => {
      if (match === "$$") return "$";
      const key = String(braced ?? simple);
      const isSet = Object.hasOwn(environment, key);
      const text = isSet ? String(environment[key]) : "";
      const active = isSet && (!String(operator).startsWith(":") || text !== "");
      switch (operator) {
        case ":-":
        case "-":
          return active ? text : fallback;
        case ":+":
        case "+":
          return active ? fallback : "";
        case ":?":
        case "?":
          return active ? text : fail(platformMessage("missingComposeVariable", { key }));
        default:
          return text;
      }
    },
  );
}

function composeToKubernetes(root: Mapping): unknown[] {
  const resources: unknown[] = [];
  for (const [name, raw] of Object.entries(map(root.services))) {
    const service = map(raw);
    if (!/^[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) return fail(platformMessage("serviceNamesMustBeKubernetesDNS"));
    if (typeof service.image !== "string") return fail(platformMessage("eachServiceMustSpecifyAPrebuilt"));
    const ports = list(service.ports).map((item) => {
      const result = mapping(item) ? item.target : /(?:^|:)(\d+)(?:\/tcp)?$/.exec(String(item))?.[1];
      const number = Number(result);
      if (!Number.isInteger(number) || number < 1 || number > 65535) return fail(platformMessage("onlyNumericTCPContainerPortsCan"));
      return number;
    });
    const template = workloadPod(name, service.image, ports[0]);
    const container = map(list(map(template.spec).containers)[0]);
    const env = Array.isArray(service.environment)
      ? Object.fromEntries(
          service.environment.map((item) => {
            const index = String(item).indexOf("=");
            if (index < 1) return fail(platformMessage("supplyExplicitKEYValueEnvironmentEntries"));
            return [String(item).slice(0, index), String(item).slice(index + 1)];
          }),
        )
      : map(service.environment);
    if (Object.keys(env).length) container.env = Object.entries(env).map(([key, value]) => ({ name: key, value: String(value ?? "") }));
    if (ports.length) container.ports = ports.map((port) => ({ containerPort: port }));
    resources.push({
      apiVersion: "apps/v1",
      kind: "Deployment",
      metadata: { name },
      spec: { selector: { matchLabels: { app: name } }, template },
    });
    if (ports.length)
      resources.push({
        apiVersion: "v1",
        kind: "Service",
        metadata: { name },
        spec: { selector: { app: name }, ports: ports.map((port, index) => ({ name: "port-" + index, port, targetPort: port })) },
      });
  }
  return resources;
}

function kubernetesToCompose(docs: unknown[]) {
  const services: [string, Mapping][] = [];
  for (const doc of docs) {
    const deployment = map(doc);
    if (deployment.kind !== "Deployment") continue;
    const name = map(deployment.metadata).name;
    const containers = list(map(map(map(deployment.spec).template).spec).containers);
    if (typeof name !== "string" || containers.length !== 1) return fail(platformMessage("eachDeploymentMustHaveAName"));
    const container = map(containers[0]);
    if (typeof container.image !== "string") return fail(platformMessage("deploymentContainerNeedsAnImage"));
    if (services.some(([key]) => key === name)) return fail(platformMessage("deploymentNamesMustBeUnique"));
    const ports = list(container.ports)
      .map((port) => map(port).containerPort)
      .filter((port) => Number.isInteger(port));
    services.push([name, { image: escapeInterpolation(container.image), ...(ports.length ? { expose: ports } : {}) }]);
  }
  if (!services.length) return fail(platformMessage("provideAtLeastOneKubernetesDeployment"));
  return { services: Object.fromEntries(services) };
}

export const composeTools = {
  "docker-compose-generator": generator(composeOptions, (o) => {
    const service = str(o, "service", "web");
    if (!/^[A-Za-z0-9][\w.-]*$/.test(service)) return fail(platformMessage("serviceNamesMustUseAlphanumericCharacters"));
    const port = integer(o, "port", 8080, 1, 65535);
    const profile = str(o, "profile", "");
    const environment = Object.fromEntries(
      Object.entries(optionMap(o, "environment")).map(([key, value]) => {
        if (!/^[A-Za-z_][\w]*$/.test(key) || (value !== null && !["string", "number", "boolean"].includes(typeof value)))
          return fail(platformMessage("environmentRequiresVariableNamesMappedTo"));
        return [key, value === null ? null : escapeInterpolation(String(value))];
      }),
    );
    return {
      services: {
        [service]: {
          image: escapeInterpolation(str(o, "image", "nginxinc/nginx-unprivileged:1.28-alpine")),
          ports: [port + ":" + port],
          ...(Object.keys(environment).length ? { environment } : {}),
          ...(profile ? { profiles: [escapeInterpolation(profile)] } : {}),
          ...(o.bool("healthcheck")
            ? {
                healthcheck: {
                  test: ["CMD", "wget", "-q", "-O", "/dev/null", "http://localhost:" + port],
                  interval: "30s",
                  timeout: "5s",
                  retries: 3,
                },
              }
            : {}),
        },
      },
    };
  }),
  "docker-compose-validator": validation(composeFindings),
  "docker-compose-analyzer": fromText(
    (source, o) => {
      const sourceData = object(single(source), "Compose");
      const data = map(o.bool("interpolate") ? interpolate(sourceData, optionMap(o, "environment")) : sourceData);
      const services = Object.entries(map(data.services)).map(([name, value]) => ({
        name,
        image: map(value).image,
        dependencies: Object.keys(map(map(value).depends_on)).concat(list(map(value).depends_on).map(String)),
        profiles: list(map(value).profiles),
        healthcheck: mapping(map(value).healthcheck),
      }));
      return report(composeFindings(data), { services });
    },
    [field("interpolate", false), envField],
  ),
  "docker-compose-converter": fromText(
    async (source, o) => {
      const mode = o.choice("target", ["spec", "v2", "kubernetes", "compose"] as const, "spec");
      if (mode === "compose") {
        const { yamlValues } = await import("../../core");
        return yamlText(stringifyYaml(kubernetesToCompose(yamlValues(source))), {
          notes: [platformMessage("deploymentImageAndExposedContainerPorts")],
        });
      }
      const { version, ...rest } = object(single(source), "Compose");
      const problems = composeFindings(rest);
      if (problems.some(({ severity }) => severity === "error")) return report(problems);
      if (mode === "kubernetes") {
        const values = composeToKubernetes(rest);
        return yamlText(values.map((value) => "---\n" + stringifyYaml(value)).join(""), {
          notes: [platformMessage("imagesContainerPortsAndLiteralEnvironment")],
        });
      }
      if (mode === "v2" && ["name", "include", "models"].some((key) => Object.hasOwn(rest, key)))
        return fail(platformMessage("removeComposeSpecificationOnlyRootKeys"));
      return yamlText(stringifyYaml(mode === "v2" ? { version: "2.4", ...rest } : rest), {
        notes: [
          version ? platformMessage("theSourceVersionFieldWasReplaced") : platformMessage("theTargetFormatDeterminesWhetherA"),
          platformMessage("checkOptionalKeysAgainstTheTarget"),
        ],
      });
    },
    [field("target", "spec", ["spec", "v2", "kubernetes", "compose"])],
  ),
};
