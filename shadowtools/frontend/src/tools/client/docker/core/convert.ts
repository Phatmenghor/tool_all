/* Conversions between docker run, Compose and other targets (Kubernetes, Helm, Swarm, Podman, shell scripts, Ansible, systemd, CI/CD). Pure functions: nothing is executed and each result lists what could not be converted. */
import { dependencyGraph, parseVolume, servicesOf, startOrder, stringifyCompose } from "./compose";
import { isObj, isSecretName, quote, str, type Json, type Shell } from "./docker-common";
import { runWords, serviceToRun, type RunSpec } from "./dockerrun";
import { stringifyYaml } from "../../yaml/core";
import { joinWithCwd, qualifyImage } from "./convert-p1";
export * from "./convert-p1";

// ------------------------------------------------------------------------------------------------- Podman
export function composeToPodman(c: Json, selinux: boolean): { compose: Json; notes: string[] } {
  const notes: string[] = [];
  const out: Json = JSON.parse(JSON.stringify(c)) as Json;
  delete out.version;
  for (const [n, s] of Object.entries(servicesOf(out))) {
    if (typeof s.image === "string") {
      const q = qualifyImage(s.image);
      if (q !== s.image) {
        s.image = q;
      }
    }
    if (Array.isArray(s.volumes)) {
      s.volumes = s.volumes.map((v) => {
        if (typeof v !== "string") return v;
        const m = parseVolume(v);
        if (!m) return v;
        if (/docker\.sock/.test(v)) {
          notes.push(`${n}: docker.sock is replaced by the Podman socket (enable it with systemctl --user enable --now podman.socket)`);
          return v.replace(/\/var\/run\/docker\.sock/, "${XDG_RUNTIME_DIR}/podman/podman.sock");
        }
        if (selinux && m.type === "bind") {
          const parts = v.split(":");
          return parts.length >= 3 ? [...parts.slice(0, -1), `${parts[parts.length - 1]},Z`].join(":") : `${v}:Z`;
        }
        return v;
      });
    }
    if (Array.isArray(s.extra_hosts))
      s.extra_hosts = s.extra_hosts.map((h) => str(h).replace("host.docker.internal", "host.containers.internal"));
    if (isObj(s.extra_hosts)) notes.push(`${n}: host.docker.internal is host.containers.internal in Podman`);
    if (s.depends_on !== undefined && isObj(s.depends_on))
      notes.push(
        `${n}: depends_on conditions (service_healthy) need podman-compose or Podman 4.7+ with docker-compose; test the start order`,
      );
    if (s.deploy !== undefined) notes.push(`${n}: deploy.* is mostly ignored outside Swarm; podman-compose maps only some resource limits`);
    if (
      typeof s.ports === "object" &&
      Array.isArray(s.ports) &&
      s.ports.some((p) => /^(?:\d+:)?(?:[0-9]{1,3}):/.test(str(p)) && Number(str(p).split(":")[0]) < 1024)
    )
      notes.push(`${n}: rootless Podman cannot bind ports below 1024 unless net.ipv4.ip_unprivileged_port_start is lowered`);
  }
  notes.push("image names are fully qualified (docker.io/...) because Podman asks which registry to use for short names");
  if (selinux)
    notes.push(
      "bind mounts got the Z option so SELinux relabels them for the container (use z for shared content; do not use it on system folders)",
    );
  return { compose: out, notes: [...new Set(notes)] };
}
export function runToPodman(spec: RunSpec, selinux: boolean): { words: string[]; notes: string[] } {
  const s: RunSpec = JSON.parse(JSON.stringify(spec)) as RunSpec;
  const notes: string[] = [];
  s.image = qualifyImage(s.image);
  s.volume = s.volume.map((v) => {
    if (/docker\.sock/.test(v)) {
      notes.push("docker.sock is replaced by the Podman socket: enable it with systemctl --user enable --now podman.socket");
      return v.replace("/var/run/docker.sock", "$XDG_RUNTIME_DIR/podman/podman.sock");
    }
    const m = parseVolume(v);
    if (selinux && m?.type === "bind") return v.split(":").length >= 3 ? `${v},Z` : `${v}:Z`;
    return v;
  });
  s.addHost = s.addHost.map((h) => h.replace("host.docker.internal", "host.containers.internal"));
  if (s.publish.some((p) => Number((p.split(":").slice(-2)[0] ?? "").replace(/\D/g, "")) > 0 && Number(p.split(":").slice(-2)[0]) < 1024))
    notes.push("rootless Podman cannot bind ports below 1024 unless net.ipv4.ip_unprivileged_port_start is lowered");
  if (s.user && s.volume.length > 0)
    notes.push("with bind mounts and --user, rootless Podman may need --userns=keep-id so file owners match");
  if (s.restart && s.restart !== "no")
    notes.push("--restart is only honoured by Podman with systemd: generate a unit with podman generate systemd or use Quadlet");
  if (s.privileged) notes.push("--privileged is much weaker under rootless Podman, but still avoid it");
  const words = runWords(s, "run");
  words[0] = "podman";
  notes.push("short image names are fully qualified (docker.io/...) because Podman asks which registry to use");
  return { words, notes: [...new Set(notes)] };
}

// ------------------------------------------------------------------------------------------------- scripts
export const shellCommentChar = (s: Shell): string => (s === "cmd" ? "REM" : "#");
export const waitHealthy = (shell: Shell, container: string): string[] =>
  shell === "bash"
    ? [`until [ "$(docker inspect -f '{{.State.Health.Status}}' ${quote(container)})" = "healthy" ]; do sleep 2; done`]
    : shell === "powershell"
      ? [
          `while ((docker inspect -f '{{.State.Health.Status}}' ${quote(container, "powershell")}) -ne 'healthy') { Start-Sleep -Seconds 2 }`,
        ]
      : [`REM cmd: wait until ${container} is healthy (docker inspect -f "{{.State.Health.Status}}" ${container})`];

export function guardedRun(words: readonly string[], name: string, shell: Shell, multiline: boolean): string {
  const cmd = joinWithCwd(words, shell, multiline);
  if (shell === "bash")
    return `if ! docker container inspect ${quote(name)} >/dev/null 2>&1; then\n${cmd
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n")}\nelse\n  echo "${name.replace(/[$`"\\]/g, "")} already exists; skipping"\nfi`;
  if (shell === "powershell")
    return `docker container inspect ${quote(name, "powershell")} *> $null\nif ($LASTEXITCODE -ne 0) {\n${cmd
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n")}\n} else {\n  Write-Host '${name.replace(/'/g, "''")} already exists; skipping'\n}`;
  return `docker container inspect ${quote(name, "cmd")} >nul 2>&1 || ${cmd}`;
}
export const header = (shell: Shell, title: string): string[] =>
  shell === "bash"
    ? ["#!/usr/bin/env bash", `# ${title}`, "set -euo pipefail", ""]
    : shell === "powershell"
      ? [`# ${title}`, "$ErrorActionPreference = 'Stop'", ""]
      : ["@echo off", `REM ${title}`, ""];

export function runsToScript(specs: readonly RunSpec[], shell: Shell, multiline: boolean): { text: string; notes: string[] } {
  const lines = header(shell, "Generated from docker run commands. Review before running; existing containers are skipped, never removed.");
  const nets = new Set(
    specs.map((s) => s.network).filter((n) => n && !["bridge", "host", "none", "default"].includes(n) && !n.startsWith("container:")),
  );
  const vols = new Set<string>();
  for (const s of specs)
    for (const v of s.volume) {
      const src = v.split(":")[0];
      if (src && !/^[./~$]|^[A-Za-z]:[\\/]|^\//.test(src)) vols.add(src);
    }
  const cm = shellCommentChar(shell);
  for (const n of nets)
    lines.push(
      shell === "bash"
        ? `docker network inspect ${quote(n)} >/dev/null 2>&1 || docker network create ${quote(n)}`
        : shell === "powershell"
          ? `docker network inspect ${quote(n, "powershell")} *> $null; if ($LASTEXITCODE -ne 0) { docker network create ${quote(n, "powershell")} }`
          : `docker network inspect ${quote(n, "cmd")} >nul 2>&1 || docker network create ${quote(n, "cmd")}`,
    );
  for (const v of vols)
    lines.push(
      `docker volume create ${quote(v, shell)}${shell === "powershell" ? " | Out-Null" : shell === "bash" ? " >/dev/null" : " >nul"}`,
    );
  if (nets.size + vols.size > 0) lines.push("");
  specs.forEach((s, i) => {
    const name = s.name || `container-${i + 1}`;
    const w = runWords({ ...s, name }, "run");
    lines.push(`${cm} ${name}`, guardedRun(w, name, shell, multiline), "");
  });
  return { text: lines.join(shell === "cmd" ? "\r\n" : "\n").replace(/\r\n/g, "\n"), notes: [] };
}

export function composeToScript(c: Json, project: string, shell: Shell, multiline: boolean): { text: string; notes: string[] } {
  const g = dependencyGraph(c);
  const order = startOrder(g.nodes, g.edges).order;
  const svcs = servicesOf(c);
  const net = `${project}_default`;
  const notes: string[] = [
    "healthchecks, depends_on conditions and restart policies are applied by Docker only when each container is started in order; the script waits for service_healthy dependencies with a loop",
  ];
  const lines = header(
    shell,
    `Generated from a Compose file (project ${project}). It approximates docker compose up; prefer Compose itself when it is available.`,
  );
  lines.push(
    shell === "bash"
      ? `docker network inspect ${net} >/dev/null 2>&1 || docker network create ${net}`
      : shell === "powershell"
        ? `docker network inspect ${net} *> $null; if ($LASTEXITCODE -ne 0) { docker network create ${net} }`
        : `docker network inspect ${net} >nul 2>&1 || docker network create ${net}`,
  );
  const vols = Object.keys(isObj(c.volumes) ? c.volumes : {});
  for (const v of vols)
    lines.push(
      `docker volume create ${project}_${v}${shell === "powershell" ? " | Out-Null" : shell === "bash" ? " >/dev/null" : " >nul"}`,
    );
  lines.push("");
  const cm = shellCommentChar(shell);
  for (const n of order) {
    const svc = svcs[n];
    if (!svc) continue;
    const spec = serviceToRun(n, svc, project);
    spec.detach = true;
    spec.name = str(svc.container_name, `${project}-${n}-1`);
    if (spec.network === "") {
      spec.network = net;
      spec.networkAlias = [...new Set([n, ...spec.networkAlias])];
    }
    spec.volume = spec.volume.map((v) => {
      const src = v.split(":")[0];
      return vols.includes(src) ? `${project}_${v}` : v;
    });
    spec.warnings.forEach((w) => notes.push(w));
    lines.push(`${cm} service ${n}`);
    if (svc.build !== undefined) {
      const b = svc.build;
      const ctx = isObj(b) ? str(b.context, ".") : str(b, ".");
      const df = isObj(b) ? str(b.dockerfile) : "";
      lines.push(joinWithCwd(["docker", "build", "-t", spec.image, ...(df ? ["-f", df] : []), ctx], shell, false));
    }
    for (const d of g.edges.filter((e) => e.from === n && e.condition === "service_healthy"))
      lines.push(...waitHealthy(shell, str(svcs[d.to]?.container_name, `${project}-${d.to}-1`)));
    lines.push(guardedRun(runWords(spec, "run"), spec.name, shell, multiline), "");
    void notes;
  }
  return { text: lines.join("\n"), notes: [...new Set(notes)] };
}

// ------------------------------------------------------------------------------------------------- Ansible
export function runToAnsible(s: RunSpec): { play: Json; notes: string[] } {
  const notes: string[] = [];
  const t: Json = { name: `Run ${s.name || s.image}`, "community.docker.docker_container": {} };
  const m = t["community.docker.docker_container"] as Json;
  m.name = s.name || s.image.split(/[/:@]/).filter(Boolean).pop();
  m.image = s.image;
  m.state = "started";
  if (s.pull) m.pull = s.pull === "always" ? "always" : s.pull === "never" ? "never" : "missing";
  if (s.restart) m.restart_policy = s.restart === "no" ? "no" : s.restart.split(":")[0];
  if (s.publish.length) m.published_ports = s.publish;
  if (s.volume.length) m.volumes = s.volume;
  if (s.command.length) m.command = s.command;
  if (s.entrypoint) m.entrypoint = s.entrypoint.split(" ");
  if (s.user) m.user = s.user;
  if (s.workdir) m.working_dir = s.workdir;
  if (s.hostname) m.hostname = s.hostname;
  if (s.privileged) m.privileged = true;
  if (s.readOnly) m.read_only = true;
  if (s.init) m.init = true;
  if (s.tty) m.tty = true;
  if (s.interactive) m.interactive = true;
  if (s.memory) m.memory = s.memory;
  if (s.cpus) m.cpus = Number(s.cpus);
  if (s.capAdd.length) m.capabilities = s.capAdd;
  if (s.capDrop.length) m.cap_drop = s.capDrop;
  if (s.securityOpt.length) m.security_opts = s.securityOpt;
  if (s.network && !["bridge", "default"].includes(s.network)) {
    if (["host", "none"].includes(s.network) || s.network.startsWith("container:")) m.network_mode = s.network;
    else m.networks = [{ name: s.network, ...(s.networkAlias.length ? { aliases: s.networkAlias } : {}) }];
  }
  if (s.label.length)
    m.labels = Object.fromEntries(
      s.label.map((l) => [l.split("=")[0], l.slice(l.indexOf("=") + 1) === l ? "" : l.slice(l.indexOf("=") + 1)]),
    );
  if (s.env.length) {
    const env: Json = {};
    for (const e of s.env) {
      const i = e.indexOf("=");
      const k = i < 0 ? e : e.slice(0, i);
      if (i < 0 || isSecretName(k)) {
        env[k] = `{{ ${k.toLowerCase()} }}`;
        notes.push(`${k}: the value is a variable ({{ ${k.toLowerCase()} }}); define it in an Ansible Vault file, not in the playbook`);
      } else env[k] = e.slice(i + 1);
    }
    m.env = env;
  }
  if (s.envFile.length) {
    m.env_file = s.envFile[0];
    if (s.envFile.length > 1) notes.push("only the first env file is used (the module takes one)");
  }
  if (s.healthCmd)
    m.healthcheck = {
      test: ["CMD-SHELL", s.healthCmd],
      ...(s.healthInterval ? { interval: s.healthInterval } : {}),
      ...(s.healthTimeout ? { timeout: s.healthTimeout } : {}),
      ...(s.healthRetries ? { retries: Number(s.healthRetries) } : {}),
      ...(s.healthStartPeriod ? { start_period: s.healthStartPeriod } : {}),
    };
  for (const e of s.extra) notes.push(`flag not converted: ${e.split(" ")[0]}`);
  if (s.rm) notes.push("--rm: the module has auto_remove: true, which was added");
  if (s.rm) m.auto_remove = true;
  notes.push("requires the community.docker collection: ansible-galaxy collection install community.docker");
  return { play: { name: "Deploy container", hosts: "docker_hosts", become: true, tasks: [t] }, notes };
}

// ------------------------------------------------------------------------------------------------- systemd
export const systemdQuote = (w: string): string =>
  /^[A-Za-z0-9_@+=:,./-]+$/.test(w) ? w : `"${w.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/%/g, "%%").replace(/\$/g, "$$$$")}"`;
export function runToSystemd(s: RunSpec, unit: { description: string; docker: string }): { text: string; notes: string[] } {
  const notes: string[] = [];
  const name = s.name || s.image.split(/[/:@]/).filter(Boolean).pop() || "app";
  const sp: RunSpec = { ...s, name, detach: false, interactive: false, tty: false, rm: true, restart: "" };
  if (s.restart && s.restart !== "no")
    notes.push("--restart was removed: systemd restarts the service (Restart=always) instead of the Docker daemon");
  const env = s.env.filter((e) => e.includes("=") && !isSecretName(e.split("=")[0]));
  const secret = s.env.filter((e) => !e.includes("=") || isSecretName(e.split("=")[0])).map((e) => e.split("=")[0]);
  sp.env = env;
  if (secret.length) {
    sp.envFile = [...sp.envFile, `/etc/${name}.env`];
    notes.push(
      `${secret.join(", ")}: values were removed; put them in /etc/${name}.env (chmod 600, owned by root) which the unit passes with --env-file`,
    );
  }
  const w = runWords(sp, "run");
  w[0] = unit.docker;
  const exec = w.map(systemdQuote).join(" ");
  const text = [
    "[Unit]",
    `Description=${unit.description}`,
    "After=docker.service network-online.target",
    "Requires=docker.service",
    "Wants=network-online.target",
    "",
    "[Service]",
    "Restart=always",
    "RestartSec=5",
    "TimeoutStartSec=0",
    `ExecStartPre=-${unit.docker} rm ${systemdQuote(name)}`,
    `ExecStart=${exec}`,
    `ExecStop=${unit.docker} stop ${systemdQuote(name)}`,
    "",
    "[Install]",
    "WantedBy=multi-user.target",
    "",
  ].join("\n");
  notes.push(
    `install: sudo cp ${name}.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now ${name}`,
  );
  return { text, notes };
}

// ------------------------------------------------------------------------------------------------- CI/CD
export type Ci = "github" | "gitlab" | "azure" | "jenkins";
export function commandsToPipeline(
  commands: readonly string[],
  ci: Ci,
  login: { registry: string; userVar: string; tokenVar: string } | null,
): string {
  const loginCmd = login
    ? `echo "$${login.tokenVar}" | docker login ${login.registry} --username "$${login.userVar}" --password-stdin`
    : "";
  if (ci === "github")
    return stringifyYaml(
      {
        name: "docker",
        on: { push: { branches: ["main"] }, pull_request: {} },
        jobs: {
          docker: {
            "runs-on": "ubuntu-latest",
            steps: [
              { uses: "actions/checkout@v4" },
              ...(login
                ? [
                    {
                      name: "Log in to the registry",
                      env: { [login.tokenVar]: `\${{ secrets.${login.tokenVar} }}`, [login.userVar]: `\${{ secrets.${login.userVar} }}` },
                      run: loginCmd,
                    },
                  ]
                : []),
              ...commands.map((c) => ({ name: c.slice(0, 60), run: c })),
            ],
          },
        },
      },
      { indent: 2 },
    );
  if (ci === "gitlab")
    return stringifyYaml(
      {
        image: "docker:27",
        services: ["docker:27-dind"],
        variables: { DOCKER_TLS_CERTDIR: "/certs" },
        docker: { stage: "build", script: [...(login ? [loginCmd] : []), ...commands] },
      },
      { indent: 2 },
    );
  if (ci === "azure")
    return stringifyYaml(
      {
        trigger: ["main"],
        pool: { vmImage: "ubuntu-latest" },
        steps: [
          ...(login
            ? [
                {
                  script: loginCmd,
                  displayName: "Log in to the registry",
                  env: { [login.tokenVar]: `$(${login.tokenVar})`, [login.userVar]: `$(${login.userVar})` },
                },
              ]
            : []),
          ...commands.map((c) => ({ script: c, displayName: c.slice(0, 60) })),
        ],
      },
      { indent: 2 },
    );
  const q = (x: string): string => x.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  return `pipeline {\n  agent any\n  stages {\n    stage('Docker') {\n      steps {\n${login ? `        withCredentials([string(credentialsId: '${login.tokenVar}', variable: '${login.tokenVar}'), string(credentialsId: '${login.userVar}', variable: '${login.userVar}')]) {\n          sh '''\n            ${loginCmd}\n          '''\n        }\n` : ""}${commands.map((c) => `        sh '${q(c)}'`).join("\n")}\n      }\n    }\n  }\n}\n`;
}
export const composeText = stringifyCompose;
