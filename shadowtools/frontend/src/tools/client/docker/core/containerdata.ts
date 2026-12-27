/* Parser for pasted docker inspect output of containers. Environment values are not kept: only names and whether a value exists. */
import { fail } from "./errors";
import { isObj, isSecretName, parseJson, requireText, str, type Json } from "./docker-common";
import { emptyRun, type RunSpec } from "./dockerrun";

export interface Mount {
  type: string;
  name: string;
  source: string;
  destination: string;
  rw: boolean;
  mode: string;
  propagation: string;
}
export interface NetInfo {
  name: string;
  ip: string;
  gateway: string;
  mac: string;
  aliases: string[];
  prefixLen: number | null;
}
export interface ContainerData {
  name: string;
  id: string;
  image: string;
  platform: string;
  created: string;
  state: {
    status: string;
    running: boolean;
    paused: boolean;
    restarting: boolean;
    oomKilled: boolean;
    dead: boolean;
    exitCode: number | null;
    error: string;
    startedAt: string;
    finishedAt: string;
    pid: number | null;
    health: string;
    failingStreak: number | null;
    healthLog: { exitCode: number | null; output: string; end: string }[];
  };
  restartCount: number | null;
  host: {
    privileged: boolean;
    networkMode: string;
    pidMode: string;
    ipcMode: string;
    usernsMode: string;
    restart: string;
    restartMax: number;
    memory: number;
    memoryReservation: number;
    memorySwap: number;
    nanoCpus: number;
    cpuShares: number;
    cpuQuota: number;
    cpuPeriod: number;
    cpuset: string;
    pidsLimit: number | null;
    readOnly: boolean;
    capAdd: string[];
    capDrop: string[];
    securityOpt: string[];
    binds: string[];
    ulimits: { name: string; soft: number; hard: number }[];
    devices: string[];
    logDriver: string;
    autoRemove: boolean;
    dns: string[];
    extraHosts: string[];
    shm: number;
    init: boolean;
  };
  portBindings: Record<string, { ip: string; port: string }[]>;
  livePorts: Record<string, { ip: string; port: string }[] | null>;
  config: {
    user: string;
    env: { name: string; hasValue: boolean }[];
    cmd: string[];
    entrypoint: string[];
    workdir: string;
    labels: Record<string, string>;
    healthcheck: { test: string[]; interval: number; timeout: number; retries: number; startPeriod: number } | null;
    exposed: string[];
    stopSignal: string;
    stopTimeout: number | null;
    hostname: string;
    tty: boolean;
    openStdin: boolean;
  };
  mounts: Mount[];
  networks: NetInfo[];
}
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => str(x)) : []);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function parseContainers(text: string): ContainerData[] {
  const j = parseJson(requireText(text, "docker inspect JSON"), "docker inspect JSON");
  const list = (Array.isArray(j) ? j : [j]).filter(isObj);
  if (list.length === 0) fail("badInput", { message: "no container object found in the JSON" });
  return list.map((o): ContainerData => {
    const st = isObj(o.State) ? o.State : {};
    const hc = isObj(o.HostConfig) ? o.HostConfig : {};
    const cf = isObj(o.Config) ? o.Config : {};
    const ns = isObj(o.NetworkSettings) ? o.NetworkSettings : {};
    const health = isObj(st.Health) ? st.Health : {};
    const rp = isObj(hc.RestartPolicy) ? hc.RestartPolicy : {};
    const pb = isObj(hc.PortBindings) ? hc.PortBindings : {};
    const lp = isObj(ns.Ports) ? ns.Ports : {};
    const hcfg = isObj(cf.Healthcheck) ? cf.Healthcheck : null;
    const nets = isObj(ns.Networks) ? ns.Networks : {};
    const bindings = (v: unknown): { ip: string; port: string }[] =>
      Array.isArray(v) ? v.filter(isObj).map((b) => ({ ip: str(b.HostIp), port: str(b.HostPort) })) : [];
    const labels: Record<string, string> = {};
    if (isObj(cf.Labels)) for (const [k, v] of Object.entries(cf.Labels)) labels[k] = isSecretName(k) ? "***" : str(v);
    return {
      name: str(o.Name).replace(/^\//, ""),
      id: str(o.Id).slice(0, 12),
      image: str(cf.Image ?? o.Image),
      platform: str(o.Platform),
      created: str(o.Created),
      state: {
        status: str(st.Status),
        running: st.Running === true,
        paused: st.Paused === true,
        restarting: st.Restarting === true,
        oomKilled: st.OOMKilled === true,
        dead: st.Dead === true,
        exitCode: typeof st.ExitCode === "number" ? st.ExitCode : null,
        error: str(st.Error),
        startedAt: str(st.StartedAt),
        finishedAt: str(st.FinishedAt),
        pid: typeof st.Pid === "number" ? st.Pid : null,
        health: str(health.Status),
        failingStreak: typeof health.FailingStreak === "number" ? health.FailingStreak : null,
        healthLog: Array.isArray(health.Log)
          ? health.Log.filter(isObj).map((l) => ({
              exitCode: typeof l.ExitCode === "number" ? l.ExitCode : null,
              output: str(l.Output).slice(0, 300),
              end: str(l.End),
            }))
          : [],
      },
      restartCount: typeof o.RestartCount === "number" ? o.RestartCount : null,
      host: {
        privileged: hc.Privileged === true,
        networkMode: str(hc.NetworkMode),
        pidMode: str(hc.PidMode),
        ipcMode: str(hc.IpcMode),
        usernsMode: str(hc.UsernsMode),
        restart: str(rp.Name),
        restartMax: num(rp.MaximumRetryCount),
        memory: num(hc.Memory),
        memoryReservation: num(hc.MemoryReservation),
        memorySwap: num(hc.MemorySwap),
        nanoCpus: num(hc.NanoCpus),
        cpuShares: num(hc.CpuShares),
        cpuQuota: num(hc.CpuQuota),
        cpuPeriod: num(hc.CpuPeriod),
        cpuset: str(hc.CpusetCpus),
        pidsLimit: typeof hc.PidsLimit === "number" ? hc.PidsLimit : null,
        readOnly: hc.ReadonlyRootfs === true,
        capAdd: arr(hc.CapAdd),
        capDrop: arr(hc.CapDrop),
        securityOpt: arr(hc.SecurityOpt),
        binds: arr(hc.Binds),
        ulimits: Array.isArray(hc.Ulimits)
          ? hc.Ulimits.filter(isObj).map((u) => ({ name: str(u.Name), soft: num(u.Soft), hard: num(u.Hard) }))
          : [],
        devices: Array.isArray(hc.Devices) ? hc.Devices.filter(isObj).map((d) => str(d.PathOnHost)) : [],
        logDriver: isObj(hc.LogConfig) ? str(hc.LogConfig.Type) : "",
        autoRemove: hc.AutoRemove === true,
        dns: arr(hc.Dns),
        extraHosts: arr(hc.ExtraHosts),
        shm: num(hc.ShmSize),
        init: hc.Init === true,
      },
      portBindings: Object.fromEntries(Object.entries(pb).map(([k, v]) => [k, bindings(v)])),
      livePorts: Object.fromEntries(Object.entries(lp).map(([k, v]) => [k, v === null ? null : bindings(v)])),
      config: {
        user: str(cf.User),
        env: arr(cf.Env).map((e) => ({ name: e.split("=")[0], hasValue: e.includes("=") && e.slice(e.indexOf("=") + 1) !== "" })),
        cmd: arr(cf.Cmd),
        entrypoint: arr(cf.Entrypoint),
        workdir: str(cf.WorkingDir),
        labels,
        healthcheck:
          hcfg && Array.isArray(hcfg.Test) && str(hcfg.Test[0]) !== "NONE"
            ? {
                test: arr(hcfg.Test),
                interval: num(hcfg.Interval),
                timeout: num(hcfg.Timeout),
                retries: num(hcfg.Retries),
                startPeriod: num(hcfg.StartPeriod),
              }
            : null,
        exposed: isObj(cf.ExposedPorts) ? Object.keys(cf.ExposedPorts) : [],
        stopSignal: str(cf.StopSignal),
        stopTimeout: typeof cf.StopTimeout === "number" ? cf.StopTimeout : null,
        hostname: str(cf.Hostname),
        tty: cf.Tty === true,
        openStdin: cf.OpenStdin === true,
      },
      mounts: Array.isArray(o.Mounts)
        ? o.Mounts.filter(isObj).map((m) => ({
            type: str(m.Type),
            name: str(m.Name),
            source: str(m.Source),
            destination: str(m.Destination),
            rw: m.RW !== false,
            mode: str(m.Mode),
            propagation: str(m.Propagation),
          }))
        : [],
      networks: Object.entries(nets).map(([name, n]) => {
        const x = isObj(n) ? n : {};
        return {
          name,
          ip: str(x.IPAddress),
          gateway: str(x.Gateway),
          mac: str(x.MacAddress),
          aliases: arr(x.Aliases),
          prefixLen: typeof x.IPPrefixLen === "number" ? x.IPPrefixLen : null,
        };
      }),
    };
  });
}

/** Rebuilds a docker run spec from inspected data. Environment values are never copied: secrets and values are referenced by name only. */
export function inspectToRun(c: ContainerData): RunSpec {
  const r = emptyRun();
  r.image = c.image;
  r.name = c.name;
  r.detach = true;
  r.user = c.config.user;
  r.workdir = c.config.workdir;
  r.restart =
    c.host.restart && c.host.restart !== "no"
      ? c.host.restart === "on-failure" && c.host.restartMax > 0
        ? `on-failure:${c.host.restartMax}`
        : c.host.restart
      : "";
  r.privileged = c.host.privileged;
  r.readOnly = c.host.readOnly;
  r.init = c.host.init;
  r.tty = c.config.tty;
  r.interactive = c.config.openStdin;
  r.network = ["default", "bridge"].includes(c.host.networkMode) ? "" : c.host.networkMode;
  r.capAdd = c.host.capAdd;
  r.capDrop = c.host.capDrop;
  r.securityOpt = c.host.securityOpt;
  r.env = c.config.env.map((e) => e.name);
  r.memory = c.host.memory > 0 ? String(c.host.memory) : "";
  r.memoryReservation = c.host.memoryReservation > 0 ? String(c.host.memoryReservation) : "";
  r.cpus = c.host.nanoCpus > 0 ? String(c.host.nanoCpus / 1e9) : "";
  r.pidsLimit = c.host.pidsLimit && c.host.pidsLimit > 0 ? String(c.host.pidsLimit) : "";
  for (const [p, b] of Object.entries(c.portBindings))
    for (const x of b) r.publish.push(`${x.ip && x.ip !== "0.0.0.0" ? `${x.ip}:` : ""}${x.port}:${p.replace("/tcp", "")}`);
  for (const m of c.mounts)
    if (m.type === "volume" && m.name) r.volume.push(`${m.name}:${m.destination}${m.rw ? "" : ":ro"}`);
    else if (m.type === "bind") r.volume.push(`${m.source}:${m.destination}${m.rw ? "" : ":ro"}`);
  r.label = Object.entries(c.config.labels)
    .filter(([k]) => !k.startsWith("com.docker.compose.") && !k.startsWith("org.opencontainers."))
    .map(([k, v]) => `${k}=${v}`);
  r.warnings.push("environment values are not copied: variables are passed by name (-e NAME) from your shell or an env file");
  return r;
}
export type { Json };
