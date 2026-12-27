/* Compose Specification model: parse (through the YAML family's bounded parser), merge keys, normalisation of short syntaxes (ports, volumes, depends_on, environment), dependency graph and cycles, interpolation variables, key ordering and stringify. Static only: nothing is started. */
import { isObj, isSecretName, str, type Json } from "./docker-common";
import {
  TOP_KEYS,
  SERVICE_KEYS,
  servicesOf,
  section,
  parsePort,
  portRange,
  VolumeMount,
  parseVolume,
  envEntries,
  dependenciesOf,
  dependencyGraph,
  findCycles,
  Sev,
  ComposeIssue,
  DB_IMAGE,
} from "./compose-p1";
export * from "./compose-p1";

export function lintCompose(c: Json): ComposeIssue[] {
  const r: ComposeIssue[] = [];
  const add = (rule: string, severity: Sev, category: ComposeIssue["category"], path: string, message: string, fix?: string): void => {
    r.push({ rule, severity, category, path, message, ...(fix ? { fix } : {}) });
  };
  for (const k of Object.keys(c))
    if (!k.startsWith("x-") && !(TOP_KEYS as readonly string[]).includes(k))
      add("unknownTopLevelKey", "warning", "correctness", k, `unknown top-level key ${k}`);
  if (Object.hasOwn(c, "version"))
    add(
      "obsoleteVersion",
      "warning",
      "best-practice",
      "version",
      "the top-level version key is obsolete in the Compose Specification and ignored by Compose v2",
      "remove it",
    );
  const svcs = servicesOf(c);
  if (Object.keys(svcs).length === 0 && !c.include) add("noServices", "error", "correctness", "services", "no services are defined");
  const nets = section(c, "networks");
  const vols = section(c, "volumes");
  const secs = section(c, "secrets");
  const cfgs = section(c, "configs");
  const names = new Map<string, string>();
  const hostPorts = new Map<string, string>();
  const g = dependencyGraph(c);
  for (const m of g.missing)
    add(
      "unknownDependency",
      "error",
      "correctness",
      `services.${m.from}.depends_on`,
      `${m.from} depends on ${m.to}, which is not a service in this file`,
    );
  for (const cyc of findCycles(g.nodes, g.edges))
    add("dependencyCycle", "error", "correctness", "services", `circular dependency: ${cyc.join(" -> ")}`);
  for (const [n, s] of Object.entries(svcs)) {
    const p = `services.${n}`;
    for (const k of Object.keys(s))
      if (!SERVICE_KEYS.has(k) && !k.startsWith("x-"))
        add("unknownServiceKey", "warning", "correctness", `${p}.${k}`, `unknown service key ${k}`);
    if (s.image === undefined && s.build === undefined && s.extends === undefined && s.provider === undefined)
      add("noImageOrBuild", "error", "correctness", p, "the service has no image, build or extends");
    const image = str(s.image);
    if (image !== "" && !/\$/.test(image)) {
      const last = image.split("/").pop() ?? "";
      const [, tag] = /^[^:@]+:([^@]+)/.exec(last) ?? [];
      if (!image.includes("@") && (tag === undefined || tag === "latest"))
        add(
          "imageLatest",
          "warning",
          "best-practice",
          `${p}.image`,
          `${image} uses the moving latest tag`,
          "pin a version tag or a digest",
        );
    }
    if (s.privileged === true)
      add(
        "privileged",
        "warning",
        "security",
        `${p}.privileged`,
        "privileged: true gives the container almost full access to the host",
        "grant only the needed capabilities with cap_add",
      );
    if (s.pid === "host" || s.ipc === "host" || s.userns_mode === "host")
      add("hostNamespace", "warning", "security", p, "the service shares a host namespace (pid, ipc or userns)");
    if (s.network_mode === "host")
      add(
        "hostNetwork",
        "info",
        "security",
        `${p}.network_mode`,
        "network_mode: host bypasses network isolation and does not work the same on Docker Desktop",
      );
    const caps = Array.isArray(s.cap_add) ? s.cap_add.map(String) : [];
    if (caps.some((x) => /^(?:ALL|SYS_ADMIN)$/i.test(x)))
      add("dangerousCapability", "warning", "security", `${p}.cap_add`, "cap_add ALL or SYS_ADMIN is close to privileged");
    if ((Array.isArray(s.security_opt) ? s.security_opt : []).some((x) => /unconfined/.test(str(x))))
      add("unconfined", "warning", "security", `${p}.security_opt`, "a seccomp or apparmor profile is set to unconfined");
    const vs = (Array.isArray(s.volumes) ? s.volumes : []).map(parseVolume).filter((x): x is VolumeMount => x !== null);
    for (const v of vs) {
      if (/docker\.sock/.test(v.source))
        add(
          "dockerSocket",
          "warning",
          "security",
          `${p}.volumes`,
          "mounting the Docker socket gives the container control of the host Docker daemon (root equivalent)",
        );
      if (v.type === "volume" && v.source !== "" && !Object.hasOwn(vols, v.source))
        add("undefinedVolume", "error", "correctness", `${p}.volumes`, `named volume ${v.source} is not declared under top-level volumes`);
      if (v.type === "bind" && v.source === "/")
        add("rootBind", "warning", "security", `${p}.volumes`, "the host root directory is bind mounted");
    }
    const sn = isObj(s.networks) ? Object.keys(s.networks) : Array.isArray(s.networks) ? s.networks.map(String) : [];
    for (const x of sn)
      if (x !== "default" && !Object.hasOwn(nets, x))
        add("undefinedNetwork", "error", "correctness", `${p}.networks`, `network ${x} is not declared under top-level networks`);
    for (const x of Array.isArray(s.secrets) ? s.secrets : []) {
      const k = isObj(x) ? str(x.source) : str(x);
      if (!Object.hasOwn(secs, k))
        add("undefinedSecret", "error", "correctness", `${p}.secrets`, `secret ${k} is not declared under top-level secrets`);
    }
    for (const x of Array.isArray(s.configs) ? s.configs : []) {
      const k = isObj(x) ? str(x.source) : str(x);
      if (!Object.hasOwn(cfgs, k))
        add("undefinedConfig", "error", "correctness", `${p}.configs`, `config ${k} is not declared under top-level configs`);
    }
    for (const e of envEntries(s))
      if (
        isSecretName(e.key) &&
        !/_FILE$/.test(e.key) &&
        e.value !== undefined &&
        e.value !== "" &&
        !/^\$\{?[A-Za-z_]/.test(e.value) &&
        !e.value.startsWith("/run/secrets/")
      )
        add(
          "plaintextSecret",
          "error",
          "security",
          `${p}.environment.${e.key}`,
          `${e.key} holds a literal secret value in the compose file`,
          "use a secrets: entry, an env_file kept out of version control, or ${VAR:?} from the environment",
        );
    for (const d of dependenciesOf(s))
      if (
        d.condition === "service_healthy" &&
        Object.hasOwn(svcs, d.name) &&
        svcs[d.name].healthcheck === undefined &&
        !/healthcheck/i.test(JSON.stringify(svcs[d.name].build ?? ""))
      )
        add(
          "healthConditionWithoutHealthcheck",
          "warning",
          "correctness",
          `${p}.depends_on.${d.name}`,
          `${n} waits for ${d.name} to be healthy, but ${d.name} defines no healthcheck (an image HEALTHCHECK may still exist)`,
        );
      else if (d.kind === "links")
        add(
          "linksDeprecated",
          "info",
          "best-practice",
          `${p}.links`,
          "links is legacy: services on the same network reach each other by name",
          "remove links and use depends_on",
        );
    if (s.container_name !== undefined) {
      const cn = str(s.container_name);
      const other = names.get(cn);
      if (other)
        add("duplicateContainerName", "error", "correctness", `${p}.container_name`, `container_name ${cn} is also used by ${other}`);
      names.set(cn, n);
      add(
        "containerNameFixed",
        "info",
        "best-practice",
        `${p}.container_name`,
        "a fixed container_name prevents scaling the service",
        "remove it unless another tool needs the name",
      );
    }
    for (const raw of Array.isArray(s.ports) ? s.ports : []) {
      const pm = parsePort(raw);
      if (!pm) {
        add(
          "badPort",
          "error",
          "correctness",
          `${p}.ports`,
          `cannot read the port mapping ${str(typeof raw === "string" ? raw : JSON.stringify(raw)).slice(0, 40)}`,
        );
        continue;
      }
      if (portRange(pm.target).includes(22) && !/\$/.test(pm.target))
        add("sshPort", "warning", "security", `${p}.ports`, "port 22 is published or exposed");
      if (pm.published !== "") {
        for (const hp of portRange(pm.published)) {
          const k = `${pm.hostIp || "*"}:${hp}/${pm.protocol}`;
          const prev = hostPorts.get(k);
          if (prev && prev !== n)
            add("portConflict", "error", "correctness", `${p}.ports`, `host port ${hp}/${pm.protocol} is published by ${prev} and ${n}`);
          else if (!prev) hostPorts.set(k, n);
        }
        if (DB_IMAGE.test(image) && pm.hostIp === "")
          add(
            "databasePublicPort",
            "warning",
            "security",
            `${p}.ports`,
            `${image} publishes ${pm.published} on all interfaces`,
            `bind to loopback: "127.0.0.1:${pm.published}:${pm.target}"`,
          );
      }
    }
    if (s.restart === undefined && s.deploy === undefined && s.profiles === undefined)
      add(
        "noRestartPolicy",
        "info",
        "best-practice",
        `${p}.restart`,
        "no restart policy: the container stays stopped after a crash or reboot",
        "add restart: unless-stopped",
      );
    if (s.healthcheck === undefined && s.image !== undefined)
      add("noHealthcheck", "info", "best-practice", `${p}.healthcheck`, "no healthcheck defined in the compose file");
    const lim = isObj(s.deploy) && isObj(s.deploy.resources) ? s.deploy.resources.limits : undefined;
    if (lim === undefined && s.mem_limit === undefined && s.cpus === undefined)
      add("noResourceLimits", "info", "performance", `${p}.deploy.resources`, "no CPU or memory limit: one service can starve the others");
  }
  return r;
}
