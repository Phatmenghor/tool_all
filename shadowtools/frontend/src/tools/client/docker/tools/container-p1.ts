/* Docker Tools: analysis of pasted docker inspect output (containers) plus the container generators, calculators and scripts. (part 1 of 2) */
import { parseContainers, type ContainerData } from "../core/containerdata";
import { clip, formatBytes, requireText, unique } from "../core/docker-common";
import { limit, mk, type DockerTool } from "../core/kit";
import { CONTAINER_SAMPLE } from "./container-more";

export const PASTED = limit("", "", ["pasted", "secrets"]);
export const REFS = ["cli-reference", "engine-security"];
export const S = CONTAINER_SAMPLE;
export const first = (t: string): ContainerData[] => parseContainers(requireText(t, "docker inspect JSON"));
export const sec = (ns: number): string => (ns === 0 ? "default" : `${Math.round(ns / 1e6) / 1000}s`);

export const EXIT: Record<number, [string, string]> = {
  0: [
    "clean exit",
    "the main process finished successfully; a service that should keep running is exiting by itself (a foreground process is needed, not a daemon that forks)",
  ],
  1: ["general application error", "the application reported an error: read docker logs"],
  2: ["misuse of a shell command or application usage error", "check the command and arguments (CMD and ENTRYPOINT)"],
  125: [
    "docker run itself failed",
    "the Docker daemon could not start the container: an invalid flag, a name already in use or a port conflict",
  ],
  126: ["command cannot be executed", "the file exists but is not executable (permissions, wrong architecture or a directory)"],
  127: [
    "command not found",
    "the command in CMD or ENTRYPOINT is not in the image or not in PATH (check shell form, and for scripts the #! line)",
  ],
  128: ["invalid exit argument", "the process called exit with an invalid value"],
  130: ["terminated by SIGINT (Ctrl+C)", "interrupted from the keyboard or by docker kill --signal INT"],
  134: ["aborted (SIGABRT)", "the process called abort(): often an assertion failure or a failed allocation in native code"],
  137: [
    "killed by SIGKILL",
    "docker kill, a docker stop that timed out, or the kernel OOM killer: check OOMKilled in docker inspect and the memory limit",
  ],
  139: ["segmentation fault (SIGSEGV)", "a crash in native code: wrong architecture or libc (musl vs glibc), or a bug in a native library"],
  143: ["terminated by SIGTERM", "a normal docker stop: the application received SIGTERM and exited"],
  255: ["exit status out of range or SSH error", "the application returned -1 or a wrapper reported a failure"],
};
export function explainExit(code: number): { code: number; meaning: string; hint: string; signal?: string } {
  const known = EXIT[code];
  if (known) return { code, meaning: known[0], hint: known[1], ...(code > 128 && code < 192 ? { signal: `SIGNAL ${code - 128}` } : {}) };
  if (code > 128 && code < 192)
    return {
      code,
      meaning: `terminated by signal ${code - 128}`,
      hint: "the process was ended by a signal (128 + signal number); see man 7 signal",
      signal: `signal ${code - 128}`,
    };
  return { code, meaning: "application specific exit code", hint: "the application chose this code: see its documentation or logs" };
}

export const containerToolsPart1: Record<string, DockerTool> = {
  "docker-container-inspect-json-viewer": mk({
    kh: "កម្មវិធីមើល Inspect JSON Container Docker",
    ov: [
      "Turns the long docker inspect JSON of a container into a readable summary: name, image, state, restart policy, limits, ports, mounts, networks, user, command, labels and environment variable names (values are masked).",
      "បម្លែង JSON docker inspect វែងរបស់ container ទៅជាសេចក្តីសង្ខេបអានបាន៖ ឈ្មោះ រូបភាព ស្ថានភាព គោលនយោបាយចាប់ផ្តើមឡើងវិញ ដែនកំណត់ ច្រក mount បណ្តាញ អ្នកប្រើ ពាក្យបញ្ជា ស្លាក និងឈ្មោះអថេរបរិស្ថាន (តម្លៃត្រូវបានបិទបាំង)។",
    ],
    use: [
      "Use it on docker inspect CONTAINER to review a container without scrolling through 200 lines of JSON.",
      "ប្រើលើ docker inspect CONTAINER ដើម្បីពិនិត្យ container ដោយមិនរមូរ JSON 200 បន្ទាត់។",
    ],
    lim: PASTED,
    sensitive: true,
    s: [{ input: S }, { input: JSON.stringify([{ Name: "/job", Config: { Image: "alpine" }, State: { Status: "exited", ExitCode: 0 } }]) }],
    rel: ["docker-container-inspect-json-analyzer", "docker-inspect-command-generator", "docker-container-status-analyzer"],
    refs: REFS,
    run: (_o, t) => ({
      containers: first(t).map((c) => ({
        name: c.name,
        id: c.id,
        image: c.image,
        platform: c.platform,
        state: { status: c.state.status, exitCode: c.state.exitCode, oomKilled: c.state.oomKilled, health: c.state.health || null },
        restart: { policy: c.host.restart || "no", count: c.restartCount },
        limits: {
          memory: c.host.memory ? formatBytes(c.host.memory) : "none",
          cpus: c.host.nanoCpus ? c.host.nanoCpus / 1e9 : "none",
          pids: c.host.pidsLimit && c.host.pidsLimit > 0 ? c.host.pidsLimit : "none",
        },
        user: c.config.user || "(image default, usually root)",
        entrypoint: c.config.entrypoint,
        cmd: c.config.cmd,
        ports: c.livePorts,
        mounts: c.mounts.map((m) => `${m.type}: ${m.source || m.name} -> ${m.destination}${m.rw ? "" : " (ro)"}`),
        networks: c.networks.map((n) => `${n.name} ${n.ip}`),
        labels: c.config.labels,
        environment: c.config.env.map((e) => ({ name: e.name, value: e.hasValue ? "***" : "(empty)" })),
      })),
    }),
  }),
  "docker-container-inspect-json-analyzer": mk({
    kh: "កម្មវិធីវិភាគ Inspect JSON Container Docker",
    ov: [
      "Checks a container's inspect JSON for risky or fragile settings: privileged mode, root user, docker.sock or system folders mounted, host network or PID namespace, added capabilities, a writable root filesystem, no limits, no healthcheck, ports open on every interface and secrets in environment variable names.",
      "ពិនិត្យ JSON inspect របស់ container សម្រាប់ការកំណត់គ្រោះថ្នាក់ ឬងាយបាក់៖ របៀប privileged អ្នកប្រើ root ការ mount docker.sock ឬថតប្រព័ន្ធ បណ្តាញ ឬ PID namespace របស់ម៉ាស៊ីន សមត្ថភាពដែលបានបន្ថែម ប្រព័ន្ធឯកសារ root សរសេរបាន គ្មានដែនកំណត់ គ្មាន healthcheck ច្រកបើកលើគ្រប់ចំណុចប្រទាក់ និងព័ត៌មានសម្ងាត់ក្នុងឈ្មោះអថេរបរិស្ថាន។",
    ],
    use: ["Use it as a quick security review of a running container.", "ប្រើជាការពិនិត្យសុវត្ថិភាពរហ័សនៃ container ដែលកំពុងរត់។"],
    lim: limit(
      "Rules look only at the inspect data: they do not scan the image for vulnerabilities or test the application. Environment values are never shown.",
      "ច្បាប់មើលតែទិន្នន័យ inspect៖ វាមិនស្កេនរូបភាពរកភាពងាយរងគ្រោះ ឬសាកល្បងកម្មវិធីទេ។ តម្លៃបរិស្ថានមិនត្រូវបានបង្ហាញទេ។",
      ["pasted", "secrets"],
    ),
    sensitive: true,
    s: [
      { input: S },
      {
        input: JSON.stringify([
          {
            Name: "/safe",
            Config: { Image: "app:1", User: "10001" },
            HostConfig: {
              ReadonlyRootfs: true,
              CapDrop: ["ALL"],
              Memory: 536870912,
              NanoCpus: 1000000000,
              PidsLimit: 100,
              SecurityOpt: ["no-new-privileges:true"],
            },
            State: { Running: true },
          },
        ]),
      },
    ],
    rel: ["docker-container-inspect-json-viewer", "docker-compose-security-analyzer", "docker-container-mount-inspector"],
    refs: ["engine-security", "rootless"],
    run: (_o, t) => ({
      containers: first(t).map((c) => {
        const f: { severity: "high" | "medium" | "low"; message: string; fix: string }[] = [];
        const add = (severity: "high" | "medium" | "low", message: string, fix: string): void => void f.push({ severity, message, fix });
        if (c.host.privileged) add("high", "runs privileged", "remove --privileged; add only the capability or device it needs");
        if (c.mounts.some((m) => /docker\.sock/.test(m.source)))
          add(
            "high",
            "mounts docker.sock (root-equivalent control of the host)",
            "use a docker socket proxy with read-only API access, or avoid the mount",
          );
        for (const m of c.mounts)
          if (m.type === "bind" && /^\/(?:etc|proc|sys|root|boot|dev|var\/lib\/docker)?$/.test(m.source) && m.rw)
            add("high", `bind mounts ${m.source} read-write`, "mount only the folder it needs, read-only if possible");
        if (c.host.networkMode === "host")
          add("medium", "uses the host network (no network isolation)", "use a bridge network with published ports");
        if (c.host.pidMode === "host") add("high", "shares the host PID namespace", "remove --pid=host");
        if (c.host.capAdd.some((x) => /SYS_ADMIN|ALL|NET_ADMIN|SYS_PTRACE|SYS_MODULE/.test(x)))
          add("high", `adds powerful capabilities: ${c.host.capAdd.join(", ")}`, "remove them or replace with narrower capabilities");
        if (!c.host.capDrop.includes("ALL"))
          add("low", "does not drop capabilities", "add --cap-drop ALL and --cap-add only what is needed");
        if (c.config.user === "" || c.config.user === "root" || c.config.user === "0")
          add("medium", "runs as root", "set USER or --user to a non-root uid");
        if (!c.host.readOnly) add("low", "writable root filesystem", "use --read-only with --tmpfs for the folders that need writes");
        if (!c.host.securityOpt.some((s) => /no-new-privileges/.test(s)))
          add("low", "no-new-privileges is not set", "add --security-opt no-new-privileges:true");
        if (c.host.memory === 0) add("medium", "no memory limit", "set --memory (and --memory-reservation)");
        if (c.host.nanoCpus === 0 && c.host.cpuQuota === 0) add("low", "no CPU limit", "set --cpus");
        if (c.host.pidsLimit === null || c.host.pidsLimit <= 0) add("low", "no process limit", "set --pids-limit");
        if (!c.config.healthcheck) add("low", "no healthcheck", "add HEALTHCHECK or --health-cmd");
        for (const [p, b] of Object.entries(c.livePorts))
          if (b?.some((x) => x.ip === "0.0.0.0" || x.ip === "::" || x.ip === ""))
            add("medium", `port ${p} is open on every interface`, "bind it to 127.0.0.1 or put a reverse proxy in front");
        const secrets = c.config.env.filter((e) => /pass|secret|token|key|credential/i.test(e.name) && e.hasValue).map((e) => e.name);
        if (secrets.length)
          add(
            "medium",
            `secrets in environment variables: ${secrets.join(", ")}`,
            "use Docker secrets or mounted files (*_FILE variables)",
          );
        if (c.host.restart === "" || c.host.restart === "no") add("low", "no restart policy", "set --restart unless-stopped for services");
        const order = { high: 0, medium: 1, low: 2 };
        return {
          name: c.name,
          findings: f.sort((a, b) => order[a.severity] - order[b.severity]),
          counts: {
            high: f.filter((x) => x.severity === "high").length,
            medium: f.filter((x) => x.severity === "medium").length,
            low: f.filter((x) => x.severity === "low").length,
          },
        };
      }),
    }),
  }),
  "docker-container-status-analyzer": mk({
    kh: "កម្មវិធីវិភាគស្ថានភាព Container Docker",
    ov: [
      "Explains the state of containers from docker inspect JSON or from docker ps STATUS text such as 'Exited (137) 3 minutes ago', 'Up 2 hours (unhealthy)' or 'Restarting (1) 5 seconds ago', and suggests the next command to run.",
      "ពន្យល់ស្ថានភាពរបស់ container ពី JSON docker inspect ឬពីអត្ថបទ STATUS របស់ docker ps ដូចជា 'Exited (137) 3 minutes ago' 'Up 2 hours (unhealthy)' ឬ 'Restarting (1) 5 seconds ago' ហើយណែនាំពាក្យបញ្ជាបន្ទាប់។",
    ],
    use: ["Use it when a container is not running and you want to know why.", "ប្រើពេល container មិនរត់ ហើយអ្នកចង់ដឹងមូលហេតុ។"],
    lim: PASTED,
    sensitive: true,
    s: [
      { input: "Exited (137) 3 minutes ago\nUp 2 hours (unhealthy)\nRestarting (1) 5 seconds ago\nCreated\nUp 5 minutes (healthy)" },
      {
        input: JSON.stringify([
          { Name: "/api", State: { Status: "exited", ExitCode: 137, OOMKilled: true, Error: "" }, HostConfig: { Memory: 268435456 } },
        ]),
      },
    ],
    rel: ["docker-container-exit-code-analyzer", "docker-ps-command-generator", "docker-logs-command-generator"],
    refs: ["cli-reference"],
    run: (_o, t) => {
      const txt = requireText(t, "container status");
      if (txt.trimStart().startsWith("[") || txt.trimStart().startsWith("{"))
        return {
          containers: first(txt).map((c) => {
            const s = c.state;
            const next: string[] = [];
            if (s.oomKilled)
              next.push(
                `the kernel killed it for memory${c.host.memory ? ` (limit ${formatBytes(c.host.memory)})` : ""}: raise --memory or fix the leak`,
              );
            if (s.exitCode !== null && !s.running) next.push(explainExit(s.exitCode).hint);
            if (s.restarting) next.push(`crash loop: restart count ${c.restartCount ?? "unknown"}; read docker logs --tail 100 ${c.name}`);
            if (s.health === "unhealthy") next.push("the healthcheck is failing: see the Health Check Analyzer");
            if (s.error) next.push(`daemon error: ${clip(s.error, 160)}`);
            next.push(`docker logs --tail 100 ${c.name}`);
            return {
              name: c.name,
              status: s.status || (s.running ? "running" : "not running"),
              exitCode: s.exitCode,
              oomKilled: s.oomKilled,
              health: s.health || null,
              startedAt: s.startedAt,
              finishedAt: s.finishedAt,
              explanation: s.running ? "running" : explainExit(s.exitCode ?? 0).meaning,
              next: unique(next),
            };
          }),
        };
      return {
        statuses: txt
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .map((l) => {
            const m = /^(Up|Exited|Created|Restarting|Paused|Dead|Removal In Progress)\b(?:\s*\((\d+)\))?/i.exec(l);
            const state = m?.[1]?.toLowerCase() ?? "unknown";
            const code = m?.[2] ? Number(m[2]) : null;
            const health = /\((healthy|unhealthy|health: starting)\)/i.exec(l)?.[1] ?? null;
            const note =
              state === "up"
                ? health === "unhealthy"
                  ? "running but the healthcheck fails: docker inspect --format '{{json .State.Health}}' NAME"
                  : "running"
                : state === "exited"
                  ? `stopped${code !== null ? `: ${explainExit(code).meaning}` : ""}`
                  : state === "restarting"
                    ? "crash loop: it keeps exiting and the restart policy starts it again; read the logs"
                    : state === "created"
                      ? "created but never started: docker start NAME"
                      : state === "paused"
                        ? "frozen: docker unpause NAME"
                        : state === "dead"
                          ? "the daemon could not remove it: restart the daemon, then docker rm"
                          : "not recognised as a docker ps STATUS";
            return { text: clip(l, 120), state, exitCode: code, health, explanation: note };
          }),
      };
    },
  }),
  "docker-container-exit-code-analyzer": mk({
    kh: "កម្មវិធីវិភាគកូដចេញ Container Docker",
    ov: [
      "Explains container exit codes (one per line, or text such as 'Exited (137)'): 0, 1, 2, 125, 126, 127, 130, 134, 137, 139, 143 and any 128+N signal, with the usual cause and the next thing to check.",
      "ពន្យល់កូដចេញរបស់ container (មួយក្នុងមួយបន្ទាត់ ឬអត្ថបទដូចជា 'Exited (137)')៖ 0 1 2 125 126 127 130 134 137 139 143 និងសញ្ញា 128+N ណាមួយ ជាមួយមូលហេតុធម្មតា និងអ្វីដែលត្រូវពិនិត្យបន្ទាប់។",
    ],
    use: ["Use it for the number at the end of 'Exited (N)' in docker ps -a.", "ប្រើសម្រាប់លេខនៅចុង 'Exited (N)' ក្នុង docker ps -a។"],
    lim: limit(
      "Exit codes above 128 follow the shell convention (128 + signal), but applications may return any code for their own reasons: the application's logs always have the final word.",
      "កូដចេញលើសពី 128 តាមអនុសញ្ញាសែល (128 + សញ្ញា) ប៉ុន្តែកម្មវិធីអាចត្រឡប់កូដណាមួយសម្រាប់ហេតុផលផ្ទាល់ខ្លួន៖ កំណត់ហេតុរបស់កម្មវិធីមានពាក្យចុងក្រោយជានិច្ច។",
      ["pasted"],
    ),
    s: [{ input: "137\n143\n127\n0" }, { input: "Exited (139) 5 minutes ago\n1\n200" }],
    rel: ["docker-container-status-analyzer", "docker-wait-command-generator", "docker-container-memory-limit-calculator"],
    refs: ["cli-reference", "resource-constraints"],
    run: (_o, t) => ({
      codes: requireText(t, "exit code")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const m = /(-?\d{1,3})/.exec(l);
          const n = m ? Number(m[1]) : NaN;
          if (!Number.isInteger(n) || n < 0 || n > 255)
            return { input: clip(l, 40), error: "an exit code is a whole number from 0 to 255" };
          return explainExit(n);
        }),
    }),
  }),
  "docker-container-restart-policy-analyzer": mk({
    kh: "កម្មវិធីវិភាគគោលនយោបាយចាប់ផ្តើមឡើងវិញ Container Docker",
    ov: [
      "Reads a container's restart policy, restart count and last exit from inspect JSON and tells whether the policy fits (a crash loop with always, a job with unless-stopped, an on-failure limit already reached).",
      "អានគោលនយោបាយចាប់ផ្តើមឡើងវិញ ចំនួនចាប់ផ្តើមឡើងវិញ និងការចេញចុងក្រោយរបស់ container ពី JSON inspect ហើយប្រាប់ថាតើគោលនយោបាយសមឬអត់ (រង្វិលគាំងជាមួយ always ការងារជាមួយ unless-stopped ដែនកំណត់ on-failure ដែលបានដល់)។",
    ],
    use: [
      "Use it when a container keeps restarting or does not come back after a reboot.",
      "ប្រើពេល container ចាប់ផ្តើមឡើងវិញជានិច្ច ឬមិនត្រឡប់មកវិញបន្ទាប់ពីចាប់ផ្តើមម៉ាស៊ីនឡើងវិញ។",
    ],
    lim: PASTED,
    sensitive: true,
    s: [
      { input: S },
      {
        input: JSON.stringify([
          {
            Name: "/job",
            HostConfig: { RestartPolicy: { Name: "on-failure", MaximumRetryCount: 3 }, AutoRemove: false },
            RestartCount: 3,
            State: { Status: "exited", ExitCode: 1, Running: false },
          },
        ]),
      },
    ],
    rel: ["docker-compose-restart-policy-generator", "docker-container-exit-code-analyzer", "docker-update-command-generator"],
    refs: ["compose-file", "cli-reference"],
    run: (_o, t) => ({
      containers: first(t).map((c) => {
        const p = c.host.restart || "no";
        const n: string[] = [];
        if (p === "no") n.push("never restarts: after a crash or a reboot it stays stopped (use unless-stopped for services)");
        if (p === "always")
          n.push("always restarts, even after docker stop when the daemon restarts; use unless-stopped to respect a manual stop");
        if (p === "on-failure" && c.host.restartMax > 0 && (c.restartCount ?? 0) >= c.host.restartMax)
          n.push(`the limit of ${c.host.restartMax} retries is used up: it will not restart again`);
        if ((c.restartCount ?? 0) > 3 && c.state.running)
          n.push(`restarted ${c.restartCount} times and is running now: look for a crash loop (docker logs)`);
        if (c.host.autoRemove && p !== "no") n.push("--rm and a restart policy conflict");
        return {
          name: c.name,
          policy: p,
          maxRetries: c.host.restartMax || null,
          restartCount: c.restartCount,
          running: c.state.running,
          lastExitCode: c.state.exitCode,
          analysis: n.length ? n : ["the policy looks consistent with the current state"],
        };
      }),
    }),
  }),
  "docker-container-health-check-analyzer": mk({
    kh: "កម្មវិធីវិភាគ Health Check Container Docker",
    ov: [
      "Reads the Health section and the configured healthcheck from inspect JSON: status, failing streak, the latest probe outputs (clipped) and whether the interval, timeout, retries and start period are sensible for the command.",
      "អានផ្នែក Health និង healthcheck ដែលបានកំណត់ពី JSON inspect៖ ស្ថានភាព ខ្សែបរាជ័យ លទ្ធផល probe ចុងក្រោយ (កាត់) និងថាតើ interval timeout retries និង start period សមហេតុផលសម្រាប់ពាក្យបញ្ជាឬអត់។",
    ],
    use: ["Use it when a container is 'unhealthy' or stays in 'starting'.", "ប្រើពេល container 'unhealthy' ឬនៅ 'starting' ជានិច្ច។"],
    lim: PASTED,
    sensitive: true,
    s: [
      { input: S },
      {
        input: JSON.stringify([
          {
            Name: "/db",
            Config: {
              Healthcheck: { Test: ["CMD-SHELL", "pg_isready"], Interval: 30000000000, Timeout: 30000000000, Retries: 3, StartPeriod: 0 },
            },
            State: { Running: true, Health: { Status: "starting", FailingStreak: 0, Log: [] } },
          },
        ]),
      },
    ],
    rel: ["docker-compose-health-check-generator", "dockerfile-health-check-generator", "docker-container-status-analyzer"],
    refs: ["dockerfile-reference", "compose-spec"],
    run: (_o, t) => ({
      containers: first(t).map((c) => {
        const h = c.config.healthcheck;
        const n: string[] = [];
        if (!h) n.push("no healthcheck is configured: Docker cannot report healthy or unhealthy");
        else {
          if (h.interval > 0 && h.interval < 5e9) n.push("an interval under 5 s adds load: 10-30 s is typical");
          if (h.timeout >= h.interval && h.interval > 0) n.push("the timeout is not shorter than the interval");
          if (h.startPeriod === 0 && c.state.health === "starting")
            n.push("no start_period: slow starters fail probes before they are ready (failures during the start period do not count)");
          if (h.test[0] === "CMD-SHELL")
            n.push("CMD-SHELL needs a shell in the image; the tool it calls (curl, wget, pg_isready) must exist too");
        }
        for (const l of c.state.healthLog.slice(-1))
          if (l.exitCode === 127) n.push("the last probe exited 127: the probe command was not found in the image");
        return {
          name: c.name,
          status: c.state.health || (h ? "starting or unknown" : "none"),
          failingStreak: c.state.failingStreak,
          configured: h
            ? { test: h.test, interval: sec(h.interval), timeout: sec(h.timeout), retries: h.retries, startPeriod: sec(h.startPeriod) }
            : null,
          recentProbes: c.state.healthLog.slice(-3).map((l) => ({
            exitCode: l.exitCode,
            output: clip(l.output.replace(/\b([A-Za-z_]*(?:PASS|SECRET|TOKEN|KEY)[A-Za-z_]*)=\S+/gi, "$1=***"), 160),
            end: l.end,
          })),
          analysis: n,
        };
      }),
    }),
  }),
  "docker-container-port-mapping-inspector": mk({
    kh: "កម្មវិធីពិនិត្យការផ្គូផ្គងច្រក Container Docker",
    ov: [
      "Shows published ports from inspect JSON, docker port output or the PORTS column of docker ps (0.0.0.0:8080->80/tcp), and flags the ones open on every interface or published without a host address.",
      "បង្ហាញច្រកដែលបានបោះពុម្ពពី JSON inspect លទ្ធផល docker port ឬជួរ PORTS របស់ docker ps (0.0.0.0:8080->80/tcp) ហើយសម្គាល់ច្រកដែលបើកលើគ្រប់ចំណុចប្រទាក់ ឬបោះពុម្ពដោយគ្មានអាសយដ្ឋានម៉ាស៊ីន។",
    ],
    use: ["Use it to check what a container exposes to the network.", "ប្រើដើម្បីពិនិត្យអ្វីដែល container បង្ហាញដល់បណ្តាញ។"],
    lim: PASTED,
    s: [{ input: S }, { input: "0.0.0.0:8080->80/tcp, :::8080->80/tcp, 127.0.0.1:5432->5432/tcp, 3000/tcp" }],
    rel: ["docker-compose-port-mapping-generator", "docker-compose-port-conflict-detector", "docker-container-network-inspector"],
    refs: ["networking"],
    run: (_o, t) => {
      const txt = requireText(t, "ports");
      const rows: { host: string; hostPort: string; container: string; open: boolean }[] = [];
      if (txt.trimStart().startsWith("[") || txt.trimStart().startsWith("{"))
        for (const c of first(txt))
          for (const [p, b] of Object.entries(c.livePorts))
            for (const x of b ?? [])
              rows.push({
                host: x.ip || "0.0.0.0",
                hostPort: x.port,
                container: p,
                open: x.ip === "" || x.ip === "0.0.0.0" || x.ip === "::",
              });
      else
        for (const part of txt
          .split(/[,\n]/)
          .map((x) => x.trim())
          .filter(Boolean)) {
          const m = /^(?:(\[[0-9a-f:]*\]|[0-9a-f:.]*?):)?(\d+(?:-\d+)?)->(\d+(?:-\d+)?\/\w+)$/i.exec(part) ?? null;
          if (m) {
            const ip = (m[1] ?? "").replace(/[\[\]]/g, "") || "0.0.0.0";
            rows.push({ host: ip, hostPort: m[2], container: m[3], open: ip === "0.0.0.0" || ip === "::" || ip === "" });
          }
        }
      return {
        published: rows.length,
        openOnAllInterfaces: rows.filter((r) => r.open).length,
        ports: rows.map((r) => ({
          ...r,
          advice: r.open
            ? `reachable from other machines: publish as 127.0.0.1:${r.hostPort}:${r.container.split("/")[0]} if only this host needs it`
            : "bound to a specific address",
        })),
        note: rows.length === 0 ? "no published ports found (the ports may be exposed only inside Docker networks)" : undefined,
      };
    },
  }),
  "docker-container-environment-variable-inspector": mk({
    kh: "កម្មវិធីពិនិត្យអថេរបរិស្ថាន Container Docker",
    ov: [
      "Lists the environment variables of a container from inspect JSON or from docker exec env output: names, empty values, duplicates and which look like secrets. Values are never displayed; only their presence.",
      "រាយអថេរបរិស្ថានរបស់ container ពី JSON inspect ឬលទ្ធផល docker exec env៖ ឈ្មោះ តម្លៃទទេ ស្ទួន និងអ្វីដែលមើលទៅដូចសម្ងាត់។ តម្លៃមិនត្រូវបានបង្ហាញទេ មានតែវត្តមានរបស់វា។",
    ],
    use: ["Use it to audit which variables a container receives, safely.", "ប្រើដើម្បីសវនកម្មអថេរដែល container ទទួល ដោយសុវត្ថិភាព។"],
    lim: PASTED,
    sensitive: true,
    s: [{ input: S }, { input: "PATH=/usr/bin\nAPI_TOKEN=abc\nAPI_TOKEN=def\nEMPTY=\nHOME=/root" }],
    rel: [
      "docker-compose-environment-variable-extractor",
      "docker-compose-environment-generator",
      "docker-container-inspect-json-analyzer",
    ],
    refs: ["compose-env", "engine-security"],
    run: (_o, t) => {
      const txt = requireText(t, "environment");
      const items =
        txt.trimStart().startsWith("[") || txt.trimStart().startsWith("{")
          ? first(txt).flatMap((c) => c.config.env.map((e) => ({ name: e.name, hasValue: e.hasValue })))
          : txt
              .split("\n")
              .map((l) => l.trim())
              .filter(Boolean)
              .map((l) => ({ name: l.split("=")[0], hasValue: l.includes("=") && l.slice(l.indexOf("=") + 1) !== "" }));
      const count = new Map<string, number>();
      items.forEach((i) => count.set(i.name, (count.get(i.name) ?? 0) + 1));
      return {
        variables: items.length,
        secretLooking: unique(items.filter((i) => /pass|secret|token|key|credential|auth/i.test(i.name) && i.hasValue).map((i) => i.name)),
        empty: items.filter((i) => !i.hasValue).map((i) => i.name),
        duplicates: [...count].filter(([, n]) => n > 1).map(([n]) => n),
        list: items.map((i) => ({ name: i.name, value: i.hasValue ? "***" : "(empty)" })),
      };
    },
  }),
};
