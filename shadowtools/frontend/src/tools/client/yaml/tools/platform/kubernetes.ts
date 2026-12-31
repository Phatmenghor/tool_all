/* Stable Kubernetes workload and configuration resource generation. */
import { Opts } from "../../../shared/opts";
import { stringifyYaml, yamlValues } from "../../core";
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
  optionMap,
  report,
  str,
  type Finding,
  type Mapping,
} from "./shared";

export const resourceVersions: Readonly<Record<string, string>> = {
  Deployment: "apps/v1",
  Service: "v1",
  ConfigMap: "v1",
  Secret: "v1",
  Ingress: "networking.k8s.io/v1",
  Namespace: "v1",
  StatefulSet: "apps/v1",
  DaemonSet: "apps/v1",
  Job: "batch/v1",
  CronJob: "batch/v1",
  PersistentVolume: "v1",
  PersistentVolumeClaim: "v1",
  HorizontalPodAutoscaler: "autoscaling/v2",
  NetworkPolicy: "networking.k8s.io/v1",
  Role: "rbac.authorization.k8s.io/v1",
  RoleBinding: "rbac.authorization.k8s.io/v1",
  Pod: "v1",
};

const clusterScope = new Set(["PersistentVolume", "Namespace"]);
const nameField = field("name", "example");
const namespaceField = field("namespace", "default");
const imageField = field("image", "nginxinc/nginx-unprivileged:1.28-alpine");
const portField = numberField("port", 8080, 1, 65535);
const replicasField = numberField("replicas", 2, 0, 1000);
const storageField = field("storage", "1Gi");
const dataField = area("data", "example: value");
const workloadOptions = [nameField, namespaceField, imageField, portField];
const scopedOptions = [nameField, namespaceField];
const label = (name: string) => ({ app: name });

function dns(value: string, fieldName: string): string {
  if (value.length > 63 || !/^[a-z](?:[a-z0-9-]*[a-z0-9])?$/.test(value)) return fail(platformMessage("dnsLabel", { field: fieldName }));
  return value;
}

function resource(kind: string, options: Opts, content: Mapping): Mapping {
  const name = dns(str(options, "name", "example"), "name");
  const namespace = clusterScope.has(kind) ? {} : { namespace: dns(str(options, "namespace", "default"), "namespace") };
  return { apiVersion: resourceVersions[kind], kind, metadata: { name, ...namespace, labels: label(name) }, ...content };
}

export function workloadPod(name: string, image: string, port?: number, batch = false): Mapping {
  const probes = port ? { readinessProbe: { tcpSocket: { port } }, livenessProbe: { tcpSocket: { port } } } : {};
  return {
    metadata: { labels: label(name) },
    spec: {
      automountServiceAccountToken: false,
      ...(batch ? { restartPolicy: "Never" } : {}),
      securityContext: { runAsNonRoot: true, seccompProfile: { type: "RuntimeDefault" } },
      containers: [
        {
          name,
          image,
          ...(port ? { ports: [{ name: "http", containerPort: port }], ...probes } : {}),
          resources: { requests: { cpu: "50m", memory: "32Mi" }, limits: { cpu: "250m", memory: "128Mi" } },
          securityContext: { allowPrivilegeEscalation: false, capabilities: { drop: ["ALL"] } },
        },
      ],
    },
  };
}

function workload(kind: string, o: Opts): Mapping {
  const name = dns(str(o, "name", "example"), "name");
  const batch = kind === "Job" || kind === "CronJob";
  const image = str(o, "image", batch ? "busybox:1.37" : "nginxinc/nginx-unprivileged:1.28-alpine");
  const template = workloadPod(name, image, batch ? undefined : integer(o, "port", 8080, 1, 65535), batch);
  if (batch) {
    const spec = map(template.spec);
    spec.securityContext = { ...map(spec.securityContext), runAsUser: 65532, runAsGroup: 65532 };
    Object.assign(map(list(spec.containers)[0]), { command: ["true"] });
    const job = { template, backoffLimit: 2 };
    const schedule = str(o, "schedule", "0 2 * * *");
    if (kind === "CronJob" && !/^[\d*?,/-]+(?: [\d*?,/-]+){4}$/.test(schedule))
      return fail(platformMessage("provideANumericFiveFieldCron"));
    return resource(kind, o, { spec: kind === "CronJob" ? { schedule, concurrencyPolicy: "Forbid", jobTemplate: { spec: job } } : job });
  }
  const replicas = kind === "DaemonSet" ? {} : { replicas: integer(o, "replicas", 2, 0, 1000) };
  const serviceName = kind === "StatefulSet" ? { serviceName: dns(str(o, "serviceName", name), "serviceName") } : {};
  return resource(kind, o, { spec: { ...replicas, ...serviceName, selector: { matchLabels: label(name) }, template } });
}

function stringData(o: Opts): Record<string, string> {
  return Object.fromEntries(
    Object.entries(optionMap(o, "data", "example: value")).map(([key, value]) => {
      if (!/^[\w.-]+$/.test(key) || typeof value !== "string") return fail(platformMessage("configmapAndSecretDataRequireString"));
      return [key, value];
    }),
  );
}

function base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function podFindings(pod: Mapping, path: string): Finding[] {
  const spec = map(pod.spec);
  const settings = map(spec.securityContext);
  const found: Finding[] = [];
  if (!mapping(pod.spec) || !Array.isArray(spec.containers) || !spec.containers.length)
    found.push(finding(path + "/spec/containers", platformMessage("aNonemptyContainerArrayIsRequired")));
  for (const [index, raw] of [...list(spec.containers), ...list(spec.initContainers)].entries()) {
    const container = map(raw);
    const at = path + "/spec/containers/" + index;
    const context = map(container.securityContext);
    if (typeof container.name !== "string") found.push(finding(at + "/name", platformMessage("containerNameIsRequired")));
    if (typeof container.image !== "string" || !container.image)
      found.push(finding(at + "/image", platformMessage("containerImageIsRequired")));
    else if (
      /(?:^|:)latest$/.test(container.image) ||
      (!container.image.includes("@") && !container.image.split("/").at(-1)?.includes(":"))
    ) {
      found.push(finding(at + "/image", platformMessage("useAnExplicitVersionOrImage"), "warning"));
    }
    const resources = map(container.resources);
    if (["limits", "requests"].some((key) => !map(resources[key]).memory || !map(resources[key]).cpu))
      found.push(finding(at + "/resources", platformMessage("setCPUAndMemoryRequestsAnd"), "warning"));
    if (context.privileged === true || context.allowPrivilegeEscalation !== false)
      found.push(finding(at + "/securityContext", platformMessage("setAllowPrivilegeEscalationToFalseAndAvoid"), "warning"));
    if ((context.runAsNonRoot ?? settings.runAsNonRoot) !== true || (context.runAsUser ?? settings.runAsUser) === 0)
      found.push(finding(at + "/securityContext/runAsNonRoot", platformMessage("runAsANonRootUser"), "warning"));
    if (spec.restartPolicy !== "Never" && index < list(spec.containers).length && (!container.readinessProbe || !container.livenessProbe))
      found.push(finding(at, platformMessage("configureReadinessAndLivenessProbesFor"), "warning"));
  }
  if (list(spec.volumes).some((volume) => Object.hasOwn(map(volume), "hostPath")))
    found.push(finding(path + "/spec/volumes", platformMessage("hostpathGrantsAccessToTheNode"), "warning"));
  for (const key of ["hostNetwork", "hostPID", "hostIPC"])
    if (spec[key] === true) found.push(finding(path + "/spec/" + key, platformMessage("hostNamespaceSharingWeakensIsolation"), "warning"));
  return found;
}

const requiredSpec: Record<string, string[]> = {
  Deployment: ["selector", "template"],
  StatefulSet: ["selector", "serviceName", "template"],
  DaemonSet: ["selector", "template"],
  Job: ["template"],
  CronJob: ["schedule", "jobTemplate"],
  Ingress: [],
  PersistentVolume: ["capacity", "accessModes"],
  PersistentVolumeClaim: ["accessModes", "resources"],
  HorizontalPodAutoscaler: ["scaleTargetRef", "maxReplicas"],
  NetworkPolicy: ["podSelector"],
  Service: [],
  Pod: ["containers"],
};

function checkResourceFields(kind: string, spec: Mapping, path: string): Finding[] {
  const results: Finding[] = [];
  const add = (key: string, message: string) => results.push(finding(path + "/spec/" + key, message));
  const validPort = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 65535;
  for (const key of ["selector", "template", "jobTemplate", "podSelector", "resources", "capacity", "scaleTargetRef"]) {
    if (spec[key] !== undefined && !mapping(spec[key])) add(key, platformMessage("expectedAMapping"));
  }
  for (const key of ["ports", "rules", "accessModes", "ingress", "egress", "policyTypes"]) {
    if (spec[key] !== undefined && !Array.isArray(spec[key])) add(key, platformMessage("expectedAList"));
  }
  if (kind === "Ingress")
    for (const [index, rule] of list(spec.rules).entries()) {
      const paths = list(map(map(rule).http).paths);
      if (!paths.length) add("rules/" + index + "/http/paths", platformMessage("provideAtLeastOnePath"));
      for (const [key, value] of paths.entries()) {
        const entry = map(value);
        const at = "rules/" + index + "/http/paths/" + key;
        if (!["Exact", "Prefix", "ImplementationSpecific"].includes(String(entry.pathType)))
          add(at + "/pathType", platformMessage("invalidOrMissingPathType"));
        const backend = map(entry.backend);
        const service = map(backend.service);
        const port = map(service.port);
        if (!backend.resource && (typeof service.name !== "string" || (!validPort(port.number) && typeof port.name !== "string"))) {
          add(at + "/backend", platformMessage("provideAResourceOrANamed"));
        }
      }
    }
  if (kind === "Service") {
    if (spec.type === "ExternalName" && typeof spec.externalName !== "string")
      add("externalName", platformMessage("externalnameServiceRequiresADNSName"));
    for (const [index, entry] of list(spec.ports).entries())
      if (!validPort(map(entry).port)) add("ports/" + index + "/port", platformMessage("expectedAPortFrom1To"));
  }
  if (kind === "HorizontalPodAutoscaler") {
    const maximum = spec.maxReplicas;
    if (typeof maximum !== "number" || !Number.isInteger(maximum) || maximum < 1 || maximum < Number(spec.minReplicas ?? 1)) {
      add("maxReplicas", platformMessage("maximumMustBeAnIntegerNo"));
    }
    for (const key of ["apiVersion", "kind", "name"])
      if (typeof map(spec.scaleTargetRef)[key] !== "string")
        add("scaleTargetRef/" + key, platformMessage("provideTheScaleTargetReferenceField"));
  }
  if (kind === "PersistentVolume" && !map(spec.capacity).storage) add("capacity/storage", platformMessage("storageCapacityIsRequired"));
  if (kind === "PersistentVolumeClaim" && !map(map(spec.resources).requests).storage)
    add("resources/requests/storage", platformMessage("requestedStorageIsRequired"));
  if (kind === "CronJob" && (typeof spec.schedule !== "string" || !spec.schedule.trim()))
    add("schedule", platformMessage("cronjobScheduleMustBeANonempty"));
  return results;
}

export function inspectKubernetes(value: unknown, path = ""): Finding[] {
  if (!mapping(value)) return [finding(path, platformMessage("eachKubernetesResourceMustBeA"))];
  if (value.kind === "List")
    return Array.isArray(value.items)
      ? value.items.flatMap((item, index) => inspectKubernetes(item, path + "/items/" + index))
      : [finding(path + "/items", platformMessage("listItemsMustBeAnArray"))];
  const kind = typeof value.kind === "string" ? value.kind : "";
  const found: Finding[] = [];
  if (!Object.hasOwn(resourceVersions, kind)) return [finding(path + "/kind", platformMessage("resourceKindIsOutsideTheSupported"))];
  if (resourceVersions[kind] !== value.apiVersion)
    found.push(finding(path + "/apiVersion", platformMessage("apiVersionForKind", { version: resourceVersions[kind], kind })));
  const metadata = map(value.metadata);
  if (typeof (metadata.name ?? metadata.generateName) !== "string")
    found.push(finding(path + "/metadata/name", platformMessage("provideNameOrGenerateName")));
  const spec = map(value.spec);
  if (Object.hasOwn(requiredSpec, kind)) {
    if (!mapping(value.spec)) found.push(finding(path + "/spec", platformMessage("specMustBeAMapping")));
    for (const key of requiredSpec[kind])
      if (!Object.hasOwn(spec, key)) found.push(finding(path + "/spec/" + key, platformMessage("requiredField")));
  }
  found.push(...checkResourceFields(kind, spec, path));
  if (kind === "Ingress" && !spec.defaultBackend && !list(spec.rules).length)
    found.push(finding(path + "/spec", platformMessage("provideRulesOrADefaultBackend")));
  if (kind === "Service" && (spec.type ?? "ClusterIP") !== "ExternalName" && !list(spec.ports).length)
    found.push(finding(path + "/spec/ports", platformMessage("provideAServicePort")));
  if (kind === "Role" && !Array.isArray(value.rules)) found.push(finding(path + "/rules", platformMessage("roleRulesMustBeAnArray")));
  if (kind === "RoleBinding" && !mapping(value.roleRef)) found.push(finding(path + "/roleRef", platformMessage("provideARoleReference")));
  if (kind === "ConfigMap" || kind === "Secret") {
    for (const key of kind === "Secret" ? ["data", "stringData"] : ["data"]) {
      if (value[key] !== undefined && (!mapping(value[key]) || Object.values(map(value[key])).some((item) => typeof item !== "string")))
        found.push(finding(path + "/" + key, platformMessage("keysMustMapToStrings")));
    }
    if (kind === "Secret" && (value.stringData || value.data))
      found.push(finding(path, platformMessage("keepSecretsOutOfSourceControl"), "warning"));
  }
  if (["Deployment", "StatefulSet", "DaemonSet", "Job"].includes(kind)) {
    const template = map(spec.template);
    found.push(...podFindings(template, path + "/spec/template"));
    const selectors = map(map(spec.selector).matchLabels);
    const labels = map(map(template.metadata).labels);
    if (Object.entries(selectors).some(([key, entry]) => !Object.hasOwn(labels, key) || labels[key] !== entry))
      found.push(finding(path + "/spec/selector", platformMessage("selectorLabelsDoNotMatchPod")));
  }
  if (kind === "CronJob")
    found.push(...podFindings(map(map(map(spec.jobTemplate).spec).template), path + "/spec/jobTemplate/spec/template"));
  if (kind === "Pod") found.push(...podFindings(value, path));
  return found;
}

function inspection(mode: "validate" | "analyze" | "security") {
  return fromText((source) => {
    const docs = yamlValues(source);
    const findings = docs.flatMap((doc, index) => inspectKubernetes(doc, "/" + index));
    const summary =
      mode === "analyze"
        ? {
            resources: docs.map((doc) => {
              const { name, namespace } = map(map(doc).metadata);
              return { kind: map(doc).kind, apiVersion: map(doc).apiVersion, name, namespace };
            }),
          }
        : mode === "security"
          ? {
              securityWarnings: findings.filter((entry) => entry.severity === "warning").length,
            }
          : {};
    return report(mode === "validate" ? findings.filter((entry) => entry.severity === "error") : findings, {
      documents: docs.length,
      ...summary,
    });
  });
}

export const kubernetesTools = {
  "kubernetes-deployment-generator": generator([...workloadOptions, replicasField], (o) => workload("Deployment", o)),
  "kubernetes-daemonset-generator": generator(workloadOptions, (o) => workload("DaemonSet", o)),
  "kubernetes-statefulset-generator": generator([...workloadOptions, replicasField, field("serviceName", "example")], (o) =>
    workload("StatefulSet", o),
  ),
  "kubernetes-job-generator": generator([...scopedOptions, field("image", "busybox:1.37")], (o) => workload("Job", o)),
  "kubernetes-cronjob-generator": generator([...scopedOptions, field("image", "busybox:1.37"), field("schedule", "0 2 * * *")], (o) =>
    workload("CronJob", o),
  ),
  "kubernetes-service-generator": generator(
    [...scopedOptions, portField, field("serviceType", "ClusterIP", ["ClusterIP", "NodePort", "LoadBalancer"])],
    (o) =>
      resource("Service", o, {
        spec: {
          type: o.choice("serviceType", ["ClusterIP", "NodePort", "LoadBalancer"] as const, "ClusterIP"),
          selector: label(str(o, "name", "example")),
          ports: [{ port: integer(o, "port", 8080, 1, 65535), targetPort: "http" }],
        },
      }),
  ),
  "kubernetes-configmap-generator": generator([...scopedOptions, dataField], (o) => resource("ConfigMap", o, { data: stringData(o) })),
  "kubernetes-secret-generator": {
    options: [...scopedOptions, dataField, field("secretEncoding", "stringData", ["stringData", "base64"])],
    run: ({ options }: Parameters<ReturnType<typeof generator>["run"]>[0]) => {
      const o = new Opts(options);
      const values = stringData(o);
      const content =
        o.choice("secretEncoding", ["stringData", "base64"] as const, "stringData") === "base64"
          ? { data: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, base64(value)])) }
          : { stringData: values };
      return yamlText(stringifyYaml(resource("Secret", o, { type: "Opaque", ...content })), {
        notes: [platformMessage("keepRealCredentialsOutOfSource")],
      });
    },
  },
  "kubernetes-ingress-generator": generator(
    [...scopedOptions, field("host", "example.com"), field("ingressClass", "nginx"), portField],
    (o) =>
      resource("Ingress", o, {
        spec: {
          ingressClassName: dns(str(o, "ingressClass", "nginx"), "ingressClass"),
          rules: [
            {
              host: str(o, "host", "example.com"),
              http: {
                paths: [
                  {
                    path: "/",
                    pathType: "Prefix",
                    backend: { service: { name: str(o, "name", "example"), port: { number: integer(o, "port", 8080, 1, 65535) } } },
                  },
                ],
              },
            },
          ],
        },
      }),
  ),
  "kubernetes-namespace-generator": generator([nameField], (o) => resource("Namespace", o, {})),
  "kubernetes-persistentvolume-generator": generator(
    [nameField, storageField, field("server", "nfs.example.com"), field("exportPath", "/exports/example")],
    (o) =>
      resource("PersistentVolume", o, {
        spec: {
          capacity: { storage: str(o, "storage", "1Gi") },
          accessModes: ["ReadWriteMany"],
          persistentVolumeReclaimPolicy: "Retain",
          nfs: { server: str(o, "server", "nfs.example.com"), path: str(o, "exportPath", "/exports/example") },
        },
      }),
  ),
  "kubernetes-persistentvolumeclaim-generator": generator([...scopedOptions, storageField, field("storageClass", "standard")], (o) =>
    resource("PersistentVolumeClaim", o, {
      spec: {
        accessModes: ["ReadWriteOnce"],
        storageClassName: str(o, "storageClass", "standard"),
        resources: { requests: { storage: str(o, "storage", "1Gi") } },
      },
    }),
  ),
  "kubernetes-hpa-generator": generator(
    [
      ...scopedOptions,
      numberField("minReplicas", 1, 1, 1000),
      numberField("maxReplicas", 5, 1, 1000),
      numberField("cpuTarget", 70, 1, 1000),
    ],
    (o) => {
      const minReplicas = integer(o, "minReplicas", 1, 1, 1000);
      return resource("HorizontalPodAutoscaler", o, {
        spec: {
          minReplicas,
          maxReplicas: integer(o, "maxReplicas", 5, minReplicas, 1000),
          scaleTargetRef: { apiVersion: "apps/v1", kind: "Deployment", name: str(o, "name", "example") },
          metrics: [
            {
              type: "Resource",
              resource: { name: "cpu", target: { type: "Utilization", averageUtilization: integer(o, "cpuTarget", 70, 1, 1000) } },
            },
          ],
        },
      });
    },
  ),
  "kubernetes-networkpolicy-generator": generator([...scopedOptions, field("allowFromApp", "frontend"), portField], (o) =>
    resource("NetworkPolicy", o, {
      spec: {
        podSelector: { matchLabels: label(str(o, "name", "example")) },
        policyTypes: ["Ingress"],
        ingress: [
          {
            from: [{ podSelector: { matchLabels: label(dns(str(o, "allowFromApp", "frontend"), "allowFromApp")) } }],
            ports: [{ protocol: "TCP", port: integer(o, "port", 8080, 1, 65535) }],
          },
        ],
      },
    }),
  ),
  "kubernetes-rbac-generator": generator([...scopedOptions, field("roleResource", "configmaps", ["configmaps", "pods", "services"])], (o) =>
    resource("Role", o, {
      rules: [
        {
          apiGroups: [""],
          resources: [o.choice("roleResource", ["configmaps", "pods", "services"] as const, "configmaps")],
          verbs: ["get", "list"],
        },
      ],
    }),
  ),
  "kubernetes-manifest-validator": inspection("validate"),
  "kubernetes-manifest-analyzer": inspection("analyze"),
  "kubernetes-security-analyzer": inspection("security"),
};
