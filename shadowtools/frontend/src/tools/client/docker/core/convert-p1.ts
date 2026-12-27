/* Conversions between docker run, Compose and other targets (Kubernetes, Helm, Swarm, Podman, shell scripts, Ansible, systemd, CI/CD). Pure functions: nothing is executed and each result lists what could not be converted. (part 1 of 2) */
import { dependencyGraph, parsePort, parseVolume, servicesOf } from "./compose";
import { isObj, isSecretName, joinCommand, parseDuration, parseImageRef, parseSize, str, type Json, type Shell } from "./docker-common";
import { stringifyYaml } from "../../yaml/core";

// ------------------------------------------------------------------------------------------------- shell translation
export const CWD = "__CWD__";
export const CWD_PATTERNS = [
  /"?\$\(pwd\)"?/g,
  /\$\{PWD\}/g,
  /\$PWD\b/g,
  /\$\{pwd\}/g,
  /\$\(Get-Location\)/gi,
  /\$pwd\b/gi,
  /%cd%/gi,
  /%CD%/g,
  /\$\{PWD\}/g,
];
export const normalizeCwd = (w: string): string => CWD_PATTERNS.reduce((a, r) => a.replace(r, CWD), w);

export type PathStyle = "keep" | "msys" | "wsl" | "windows";
/** Converts the host part of a bind mount between Windows, Git Bash (/c/...) and WSL (/mnt/c/...) spellings. */
export function convertHostPath(p: string, style: PathStyle): string {
  if (style === "keep") return p;
  let drive = "";
  let rest = "";
  let m = /^([A-Za-z]):[\\/](.*)$/.exec(p);
  if (m) [drive, rest] = [m[1], m[2]];
  else if ((m = /^\/mnt\/([a-z])\/(.*)$/.exec(p))) [drive, rest] = [m[1], m[2]];
  else if ((m = /^\/([a-z])\/(.*)$/.exec(p))) [drive, rest] = [m[1], m[2]];
  if (drive === "") return p;
  const r = rest.replace(/\\/g, "/");
  return style === "msys"
    ? `/${drive.toLowerCase()}/${r}`
    : style === "wsl"
      ? `/mnt/${drive.toLowerCase()}/${r}`
      : `${drive.toUpperCase()}:/${r}`;
}
/** Applies the path conversion to every -v / --volume / --mount value in a word list. */
export function translatePaths(words: readonly string[], style: PathStyle): string[] {
  const out = [...words];
  for (let i = 0; i < out.length; i += 1) {
    const w = out[i];
    const isVol = w === "-v" || w === "--volume";
    if (isVol && i + 1 < out.length) {
      const v = out[i + 1];
      const m = /^([A-Za-z]:[\\/][^:]*|\/mnt\/[a-z]\/[^:]*|\/[a-z]\/[^:]*)(:.*)$/.exec(v);
      if (m) out[i + 1] = convertHostPath(m[1], style) + m[2];
    } else if (w.startsWith("--volume=") || w.startsWith("-v=")) {
      const eq = w.indexOf("=");
      const m = /^([A-Za-z]:[\\/][^:]*|\/mnt\/[a-z]\/[^:]*|\/[a-z]\/[^:]*)(:.*)$/.exec(w.slice(eq + 1));
      if (m) out[i] = `${w.slice(0, eq + 1)}${convertHostPath(m[1], style)}${m[2]}`;
    }
  }
  return out;
}
export const DQ = (s: string, shell: Shell): string =>
  shell === "bash" ? s.replace(/[\\"$`]/g, "\\$&") : shell === "powershell" ? s.replace(/[`"$]/g, "`$&") : s.replace(/"/g, '\\"');
/** Joins words, then rewrites the words that contain the cwd placeholder so the shell expands the current folder. */
export function joinWithCwd(words: readonly string[], shell: Shell, multiline: boolean): string {
  const text = joinCommand(
    words.map((w) => normalizeCwd(w)),
    shell,
    multiline,
  );
  const v = shell === "bash" ? "$(pwd)" : shell === "powershell" ? "${PWD}" : "%cd%";
  return text.replace(
    /'([^']*__CWD__[^']*)'|"([^"]*__CWD__[^"]*)"|(\S*__CWD__\S*)/g,
    (_m, a: string | undefined, b: string | undefined, c: string | undefined) => {
      const inner = a ?? b ?? c ?? "";
      return `"${inner
        .split(CWD)
        .map((x) => DQ(x, shell))
        .join(v)}"`;
    },
  );
}

// ------------------------------------------------------------------------------------------------- names and images
export const dns1123 = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63) || "app";
export const qualifyImage = (image: string): string => {
  const r = parseImageRef(image);
  return r.isHub && !image.startsWith("docker.io/")
    ? `docker.io/${r.path.includes("/") ? r.path : `library/${r.path}`}${r.tag ? `:${r.tag}` : ""}${r.digest ? `@${r.digest}` : ""}`
    : image;
};
export const asList = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => str(x)) : v === undefined ? [] : [str(v)]);
export const envMap = (svc: Json): Record<string, string | null> => {
  const e = svc.environment;
  const out: Record<string, string | null> = {};
  if (Array.isArray(e))
    for (const x of e) {
      const s = str(x);
      const i = s.indexOf("=");
      out[i < 0 ? s : s.slice(0, i)] = i < 0 ? null : s.slice(i + 1);
    }
  else if (isObj(e)) for (const [k, v] of Object.entries(e)) out[k] = v === null || v === undefined ? null : str(v);
  return out;
};
export const cmdArray = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? v.map((x) => str(x)) : typeof v === "string" && v !== "" ? ["sh", "-c", v] : undefined;
export const cpuMilli = (v: unknown): string | undefined => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? `${Math.round(n * 1000)}m` : undefined;
};
export const k8sMem = (v: unknown): string | undefined => {
  const b = parseSize(str(v));
  if (b === null) return undefined;
  return b % 1024 ** 2 === 0 ? `${b / 1024 ** 2}Mi` : `${Math.ceil(b / 1024)}Ki`;
};

// ------------------------------------------------------------------------------------------------- Kubernetes
export interface K8sOpts {
  namespace: string;
  replicas: number;
  serviceType: "ClusterIP" | "NodePort" | "LoadBalancer";
  storage: string;
}
export function composeToK8s(c: Json, o: K8sOpts): { docs: Json[]; notes: string[] } {
  const docs: Json[] = [];
  const notes: string[] = [];
  const ns = o.namespace ? { namespace: o.namespace } : {};
  if (o.namespace) docs.push({ apiVersion: "v1", kind: "Namespace", metadata: { name: o.namespace } });
  const named = new Set(Object.keys(isObj(c.volumes) ? c.volumes : {}));
  const pvcs = new Set<string>();
  for (const [rawName, svc] of Object.entries(servicesOf(c))) {
    const name = dns1123(rawName);
    if (name !== rawName) notes.push(`service ${rawName} is named ${name} in Kubernetes (lower-case letters, digits and - only)`);
    const labels = { "app.kubernetes.io/name": name };
    const ctr: Json = { name, image: str(svc.image) || `REPLACE_WITH_BUILT_IMAGE_FOR_${name.toUpperCase()}` };
    if (svc.image === undefined)
      notes.push(`${rawName} has no image (build: only): build and push an image, then set it in the Deployment`);
    const ep = cmdArray(svc.entrypoint);
    const cmd = cmdArray(svc.command);
    if (ep) ctr.command = ep;
    if (cmd) ctr.args = cmd;
    const env: Json[] = [];
    const secretKeys: string[] = [];
    for (const [k, v] of Object.entries(envMap(svc))) {
      if (v === null) notes.push(`${rawName}: ${k} has no value in the file; set it in the Deployment or a Secret`);
      if (isSecretName(k) || v === null) {
        secretKeys.push(k);
        env.push({ name: k, valueFrom: { secretKeyRef: { name: `${name}-env`, key: k } } });
      } else env.push({ name: k, value: v });
    }
    if (env.length > 0) ctr.env = env;
    if (secretKeys.length > 0)
      notes.push(
        `${rawName}: create the Secret ${name}-env with the keys ${secretKeys.join(", ")} (kubectl create secret generic ${name}-env --from-env-file=<file>); no value was written to the manifests`,
      );
    if (svc.env_file !== undefined)
      notes.push(
        `${rawName}: env_file is not converted; create a ConfigMap or Secret from it (kubectl create configmap ${name}-env --from-env-file=...)`,
      );
    const ports = (Array.isArray(svc.ports) ? svc.ports : [])
      .map(parsePort)
      .filter((p): p is NonNullable<ReturnType<typeof parsePort>> => p !== null);
    const containerPorts = [...new Set(ports.map((p) => `${p.target}/${p.protocol}`))]
      .map((x) => ({ containerPort: Number(x.split("/")[0]), protocol: x.split("/")[1].toUpperCase() }))
      .filter((p) => Number.isInteger(p.containerPort) && p.containerPort > 0);
    if (containerPorts.length > 0) ctr.ports = containerPorts;
    const res: Json = {};
    const dl = isObj(svc.deploy) && isObj(svc.deploy.resources) ? svc.deploy.resources : {};
    const lim = isObj(dl.limits) ? dl.limits : {};
    const rsv = isObj(dl.reservations) ? dl.reservations : {};
    const limits: Json = {};
    const requests: Json = {};
    const lc = cpuMilli(svc.cpus ?? lim.cpus);
    const lm = k8sMem(svc.mem_limit ?? lim.memory);
    if (lc) limits.cpu = lc;
    if (lm) limits.memory = lm;
    const rm = k8sMem(svc.mem_reservation ?? rsv.memory);
    const rc = cpuMilli(rsv.cpus);
    if (rm) requests.memory = rm;
    if (rc) requests.cpu = rc;
    if (Object.keys(limits).length) res.limits = limits;
    if (Object.keys(requests).length) res.requests = requests;
    if (Object.keys(res).length) ctr.resources = res;
    const hc = svc.healthcheck;
    if (isObj(hc) && hc.disable !== true && hc.test !== undefined) {
      const t = Array.isArray(hc.test) ? hc.test.map((x) => str(x)) : ["CMD-SHELL", str(hc.test)];
      const command = t[0] === "CMD-SHELL" ? ["sh", "-c", t.slice(1).join(" ")] : t[0] === "CMD" ? t.slice(1) : t;
      const sec = (v: unknown, d: number): number => {
        const ms = parseDuration(str(v));
        return ms === null ? d : Math.max(1, Math.round(ms / 1000));
      };
      ctr.livenessProbe = {
        exec: { command },
        periodSeconds: sec(hc.interval, 30),
        timeoutSeconds: sec(hc.timeout, 30),
        failureThreshold: Number(hc.retries ?? 3) || 3,
        ...(hc.start_period ? { initialDelaySeconds: sec(hc.start_period, 0) } : {}),
      };
    }
    const sc: Json = {};
    if (svc.read_only === true) sc.readOnlyRootFilesystem = true;
    if (svc.privileged === true) sc.privileged = true;
    const user = str(svc.user).split(":")[0];
    if (/^\d+$/.test(user)) sc.runAsUser = Number(user);
    else if (user) notes.push(`${rawName}: user ${user} is a name; Kubernetes needs a numeric runAsUser`);
    const caps: Json = {};
    if (asList(svc.cap_add).length) caps.add = asList(svc.cap_add);
    if (asList(svc.cap_drop).length) caps.drop = asList(svc.cap_drop);
    if (Object.keys(caps).length) sc.capabilities = caps;
    if (Object.keys(sc).length) ctr.securityContext = sc;
    const mounts: Json[] = [];
    const volumes: Json[] = [];
    for (const v of Array.isArray(svc.volumes) ? svc.volumes : []) {
      const m = parseVolume(v);
      if (!m) continue;
      if (m.type === "volume" && m.source !== "" && named.has(m.source)) {
        const vn = dns1123(m.source);
        pvcs.add(m.source);
        mounts.push({ name: vn, mountPath: m.target, ...(m.readOnly ? { readOnly: true } : {}) });
        if (!volumes.some((x) => x.name === vn)) volumes.push({ name: vn, persistentVolumeClaim: { claimName: vn } });
      } else if (m.type === "bind")
        notes.push(
          `${rawName}: the bind mount ${m.source} is not converted (it depends on the host); use a ConfigMap for files, a PVC for data or a hostPath only for a single-node cluster`,
        );
      else if (m.type === "volume" && m.source === "") {
        mounts.push({ name: `${name}-tmp-${mounts.length}`, mountPath: m.target });
        volumes.push({ name: `${name}-tmp-${volumes.length}`, emptyDir: {} });
      }
    }
    for (const t of asList(svc.tmpfs)) {
      const vn = `${name}-tmpfs-${volumes.length}`;
      mounts.push({ name: vn, mountPath: t.split(":")[0] });
      volumes.push({ name: vn, emptyDir: { medium: "Memory" } });
    }
    if (mounts.length) ctr.volumeMounts = mounts;
    if (svc.depends_on !== undefined)
      notes.push(
        `${rawName}: depends_on has no Kubernetes equivalent; use readiness probes and retries in the application, or initContainers`,
      );
    if (svc.restart !== undefined && svc.restart !== "no" && svc.restart !== "always" && svc.restart !== "unless-stopped")
      notes.push(`${rawName}: restart ${str(svc.restart)} is replaced by the Pod restart policy (Always)`);
    if (svc.build !== undefined) notes.push(`${rawName}: build is not converted; build and push the image first`);
    if (svc.network_mode === "host")
      notes.push(`${rawName}: network_mode host maps to hostNetwork: true in the Pod spec and is not set here`);
    const replicas = Number(isObj(svc.deploy) ? svc.deploy.replicas : undefined) || o.replicas;
    const podSpec: Json = { containers: [ctr], ...(volumes.length ? { volumes } : {}) };
    docs.push({
      apiVersion: "apps/v1",
      kind: "Deployment",
      metadata: { name, ...ns, labels },
      spec: { replicas, selector: { matchLabels: labels }, template: { metadata: { labels }, spec: podSpec } },
    });
    if (ports.length > 0) {
      const sp = [...new Map(ports.map((p) => [`${p.target}/${p.protocol}`, p])).values()].map((p) => {
        const first = Number(String(p.published).split("-")[0]);
        return {
          name: `p${p.target}-${p.protocol}`.slice(0, 15),
          port: Number.isInteger(first) && first > 0 ? first : Number(String(p.target).split("-")[0]),
          targetPort: Number(String(p.target).split("-")[0]),
          protocol: p.protocol.toUpperCase(),
        };
      });
      docs.push({
        apiVersion: "v1",
        kind: "Service",
        metadata: { name, ...ns, labels },
        spec: { type: o.serviceType, selector: labels, ports: sp },
      });
    }
  }
  for (const v of pvcs)
    docs.push({
      apiVersion: "v1",
      kind: "PersistentVolumeClaim",
      metadata: { name: dns1123(v), ...ns },
      spec: { accessModes: ["ReadWriteOnce"], resources: { requests: { storage: o.storage } } },
    });
  if (dependencyGraph(c).edges.length > 0 && !notes.some((n) => n.includes("depends_on")))
    notes.push("depends_on has no Kubernetes equivalent");
  return { docs, notes };
}
export const yamlDocs = (docs: readonly Json[]): string => docs.map((d) => stringifyYaml(d, { indent: 2 })).join("---\n");

// ------------------------------------------------------------------------------------------------- Helm
export function composeToHelm(c: Json, chart: { name: string; version: string }): { files: Record<string, string>; notes: string[] } {
  const { docs, notes } = composeToK8s(c, { namespace: "", replicas: 1, serviceType: "ClusterIP", storage: "1Gi" });
  const services: Json = {};
  for (const d of docs) {
    if (d.kind !== "Deployment") continue;
    const spec = d.spec as Json;
    const ctr = (((spec.template as Json).spec as Json).containers as Json[])[0];
    const image = str(ctr.image);
    const r = parseImageRef(image);
    services[str((d.metadata as Json).name)] = {
      image: { repository: image.replace(/(?<!:\/)(:[^:/@]+)?(@.*)?$/, "") || r.repository, tag: r.tag ?? "latest" },
      replicas: spec.replicas,
      ...(ctr.command ? { command: ctr.command } : {}),
      ...(ctr.args ? { args: ctr.args } : {}),
      ...(Array.isArray(ctr.ports) ? { ports: (ctr.ports as Json[]).map((p) => p.containerPort) } : {}),
      env: Object.fromEntries(
        ((ctr.env as Json[] | undefined) ?? []).filter((e) => e.value !== undefined).map((e) => [str(e.name), str(e.value)]),
      ),
      ...(ctr.resources ? { resources: ctr.resources } : {}),
    };
  }
  const secretNotes = notes.filter((n) => /create the Secret/.test(n));
  const files: Record<string, string> = {
    "Chart.yaml": stringifyYaml(
      {
        apiVersion: "v2",
        name: chart.name,
        description: `Generated from a Compose file`,
        type: "application",
        version: chart.version,
        appVersion: "1.0.0",
      },
      { indent: 2 },
    ),
    "values.yaml": stringifyYaml({ services, service: { type: "ClusterIP" } }, { indent: 2 }),
    "templates/deployment.yaml": `{{- range $name, $svc := .Values.services }}
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ printf "%s-%s" $.Release.Name $name | trunc 63 | trimSuffix "-" }}
  labels:
    app.kubernetes.io/name: {{ $name }}
    app.kubernetes.io/instance: {{ $.Release.Name }}
spec:
  replicas: {{ $svc.replicas | default 1 }}
  selector:
    matchLabels:
      app.kubernetes.io/name: {{ $name }}
      app.kubernetes.io/instance: {{ $.Release.Name }}
  template:
    metadata:
      labels:
        app.kubernetes.io/name: {{ $name }}
        app.kubernetes.io/instance: {{ $.Release.Name }}
    spec:
      containers:
        - name: {{ $name }}
          image: "{{ $svc.image.repository }}:{{ $svc.image.tag }}"
          {{- with $svc.command }}
          command:
            {{- toYaml . | nindent 12 }}
          {{- end }}
          {{- with $svc.args }}
          args:
            {{- toYaml . | nindent 12 }}
          {{- end }}
          {{- if $svc.ports }}
          ports:
            {{- range $svc.ports }}
            - containerPort: {{ . }}
            {{- end }}
          {{- end }}
          {{- if $svc.env }}
          env:
            {{- range $k, $v := $svc.env }}
            - name: {{ $k }}
              value: {{ $v | quote }}
            {{- end }}
          {{- end }}
          {{- with $svc.resources }}
          resources:
            {{- toYaml . | nindent 12 }}
          {{- end }}
{{- end }}
`,
    "templates/service.yaml": `{{- range $name, $svc := .Values.services }}
{{- if $svc.ports }}
---
apiVersion: v1
kind: Service
metadata:
  name: {{ printf "%s-%s" $.Release.Name $name | trunc 63 | trimSuffix "-" }}
  labels:
    app.kubernetes.io/name: {{ $name }}
    app.kubernetes.io/instance: {{ $.Release.Name }}
spec:
  type: {{ $.Values.service.type }}
  selector:
    app.kubernetes.io/name: {{ $name }}
    app.kubernetes.io/instance: {{ $.Release.Name }}
  ports:
    {{- range $svc.ports }}
    - name: p{{ . }}
      port: {{ . }}
      targetPort: {{ . }}
    {{- end }}
{{- end }}
{{- end }}
`,
  };
  return {
    files,
    notes: [
      ...notes.filter((n) => !/create the Secret/.test(n)),
      ...secretNotes,
      "the chart is a generic template: secrets, volumes, probes and security contexts are listed in the notes and not templated",
    ],
  };
}

// ------------------------------------------------------------------------------------------------- Swarm
export function composeToSwarm(c: Json): { compose: Json; notes: string[] } {
  const notes: string[] = [];
  const out: Json = JSON.parse(JSON.stringify(c)) as Json;
  delete out.version;
  const svcs = servicesOf(out);
  for (const [n, s] of Object.entries(svcs)) {
    const deploy: Json = isObj(s.deploy) ? { ...s.deploy } : {};
    if (s.build !== undefined) {
      notes.push(`${n}: build is ignored by docker stack deploy; build and push the image to a registry every node can reach`);
      delete s.build;
      if (s.image === undefined) s.image = `REPLACE_WITH_REGISTRY/${n}:TAG`;
    }
    for (const k of [
      "container_name",
      "depends_on",
      "links",
      "external_links",
      "network_mode",
      "security_opt",
      "tmpfs",
      "devices",
      "cgroup_parent",
      "userns_mode",
      "profiles",
      "init",
      "pull_policy",
      "stdin_open",
      "tty",
    ]) {
      if (s[k] !== undefined) {
        delete s[k];
        notes.push(`${n}: ${k} is ignored by docker stack deploy and was removed`);
      }
    }
    if (s.restart !== undefined) {
      const r = str(s.restart);
      deploy.restart_policy = {
        condition: r === "no" ? "none" : r.startsWith("on-failure") ? "on-failure" : "any",
        delay: "5s",
        ...(r.includes(":") ? { max_attempts: Number(r.split(":")[1]) || undefined } : {}),
      };
      delete s.restart;
    }
    const res: Json = isObj(deploy.resources) ? { ...deploy.resources } : {};
    const limits: Json = isObj(res.limits) ? { ...res.limits } : {};
    if (s.mem_limit !== undefined) {
      limits.memory = str(s.mem_limit);
      delete s.mem_limit;
    }
    if (s.cpus !== undefined) {
      limits.cpus = str(s.cpus);
      delete s.cpus;
    }
    if (Object.keys(limits).length) res.limits = limits;
    if (s.mem_reservation !== undefined) {
      res.reservations = { ...(isObj(res.reservations) ? res.reservations : {}), memory: str(s.mem_reservation) };
      delete s.mem_reservation;
    }
    if (Object.keys(res).length) deploy.resources = res;
    deploy.replicas ??= 1;
    deploy.update_config ??= { parallelism: 1, order: "start-first", failure_action: "rollback" };
    s.deploy = deploy;
    for (const v of Array.isArray(s.volumes) ? s.volumes : []) {
      const m = parseVolume(v);
      if (m?.type === "bind")
        notes.push(
          `${n}: the bind mount ${m.source} must exist on every node that can run the service, or use a named volume with a shared driver`,
        );
    }
  }
  notes.push("named volumes are local to each node unless you configure a volume driver; replicas on different nodes do not share data");
  notes.push("deploy with: docker stack deploy --compose-file <file> <stack> (a swarm must be initialised first: docker swarm init)");
  return { compose: out, notes: [...new Set(notes)] };
}
