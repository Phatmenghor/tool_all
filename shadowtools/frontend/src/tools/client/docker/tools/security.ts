/* Docker Tools: security detectors and analyzers (agent B). They match known bad patterns and pasted scanner reports only; secret values are never echoed. */
import { arr, clip, fail, isObj, lim, mk, obj, parseJson, str, needText, type DockerTool, type Json } from "../core/b-kit";
import { analyzePorts } from "../core/b-net";
import { parseMountString } from "../core/b-mount";
import { isSecretKey, urlPassword } from "../core/b-env";
import {
  RULES,
  findSecrets,
  maskLine,
  normalizeReport,
  rulesIn,
  scan,
  scanInput,
  summarize,
  vulnSummary,
  type Finding,
  type Rule,
} from "../core/b-sec";
import { parseDockerfile, allInstructions } from "../core/dockerfile";
import { parseCompose, servicesOf, parseVolume } from "../core/compose";
import { securityMoreTools } from "./security-more";
import { securityGenTools } from "./security-gen";

const SEC_REFS = ["engine-security", "cli-reference"];
const rel = [
  "docker-security-configuration-analyzer",
  "docker-container-security-analyzer",
  "docker-security-hardening-checklist-generator",
];
const RUN_SAMPLE =
  "docker run -d --privileged -v /var/run/docker.sock:/var/run/docker.sock --network host -p 0.0.0.0:5432:5432 -e DB_PASSWORD=hunter2 --cap-add SYS_ADMIN myapp:latest";
const RUN_GOOD =
  "docker run -d --read-only --cap-drop ALL --security-opt no-new-privileges:true --user 10001:10001 -p 127.0.0.1:8080:8080 myorg/app:1.4.2";
const INSPECT_SAMPLE =
  '[{"Name":"/web","Config":{"User":"","Env":["API_TOKEN=abcdef123456","PATH=/usr/bin"],"Image":"nginx:latest"},"HostConfig":{"Privileged":true,"CapAdd":["SYS_ADMIN"],"CapDrop":null,"SecurityOpt":null,"ReadonlyRootfs":false,"PidMode":"host","NetworkMode":"host","IpcMode":"private","UsernsMode":"","Memory":0,"PidsLimit":null,"PortBindings":{"80/tcp":[{"HostIp":"0.0.0.0","HostPort":"8080"}]}},"Mounts":[{"Type":"bind","Source":"/var/run/docker.sock","Destination":"/var/run/docker.sock","RW":true}]}]';

const detector = (groups: string[], extra?: (text: string, f: Finding[]) => Record<string, unknown>) => (_o: unknown, text: string) => {
  const f = scan(scanInput(text), rulesIn(...groups));
  return {
    ...summarize(f),
    ...(extra ? extra(text, f) : {}),
    verdict: f.length ? "patterns found" : "no known bad pattern found (this does not prove the configuration is safe)",
  };
};

// ------------------------------------------------------------------------------------------------- capabilities
const CAP_RISK: Record<string, [string, string]> = {
  ALL: ["critical", "every capability"],
  SYS_ADMIN: ["critical", "mount, namespaces, cgroups: nearly root on the host"],
  SYS_MODULE: ["critical", "load kernel modules"],
  SYS_RAWIO: ["critical", "raw I/O to devices and memory"],
  SYS_PTRACE: ["high", "trace and read other processes (needed by debuggers; escapes seccomp when combined with host PID)"],
  DAC_READ_SEARCH: ["critical", "bypass file read checks (the 'shocker' escape)"],
  SYS_BOOT: ["high", "reboot the host"],
  MAC_ADMIN: ["critical", "change MAC (AppArmor/SELinux) policy"],
  MAC_OVERRIDE: ["critical", "override MAC policy"],
  BPF: ["high", "load eBPF programs"],
  PERFMON: ["high", "performance monitoring, side channels"],
  SYSLOG: ["medium", "read and clear the kernel log"],
  NET_ADMIN: ["high", "reconfigure interfaces, routes and firewall"],
  NET_RAW: ["medium", "raw sockets and packet spoofing (granted by default in Docker)"],
  SYS_TIME: ["high", "change the host clock"],
  DAC_OVERRIDE: ["medium", "bypass file permission checks (default)"],
  MKNOD: ["medium", "create device nodes (default)"],
  SETFCAP: ["medium", "set file capabilities (default)"],
  SYS_CHROOT: ["low", "use chroot (default)"],
  AUDIT_CONTROL: ["high", "configure kernel auditing"],
  LINUX_IMMUTABLE: ["high", "change immutable file attributes"],
  SYS_RESOURCE: ["medium", "override resource limits"],
  SYS_NICE: ["low", "change scheduling priority"],
  IPC_LOCK: ["low", "lock memory"],
  CHECKPOINT_RESTORE: ["medium", "checkpoint and restore processes"],
};
export const DEFAULT_CAPS = [
  "CHOWN",
  "DAC_OVERRIDE",
  "FSETID",
  "FOWNER",
  "MKNOD",
  "NET_RAW",
  "SETGID",
  "SETUID",
  "SETFCAP",
  "SETPCAP",
  "NET_BIND_SERVICE",
  "SYS_CHROOT",
  "KILL",
  "AUDIT_WRITE",
];
const normCap = (c: string): string => c.trim().replace(/^CAP_/i, "").toUpperCase();
export function capsFrom(text: string): { add: { cap: string; line: number }[]; drop: { cap: string; line: number }[] } {
  const add: { cap: string; line: number }[] = [];
  const drop: { cap: string; line: number }[] = [];
  const lines = scanInput(text).split(/\r?\n/);
  let mode: "add" | "drop" | "" = "";
  lines.forEach((l, i) => {
    for (const m of l.matchAll(/--cap-(add|drop)(?:=|\s+)["']?([A-Za-z_]+)/g))
      (m[1] === "add" ? add : drop).push({ cap: normCap(m[2]), line: i + 1 });
    const key = /^\s*"?(cap_add|cap_drop|CapAdd|CapDrop)"?\s*:\s*(.*)$/.exec(l);
    if (key) {
      mode = /add/i.test(key[1]) ? "add" : "drop";
      const inline = key[2];
      for (const x of inline.matchAll(/["']?([A-Za-z_]{2,})["']?/g))
        if (/^[A-Za-z_]{2,}$/.test(x[1]) && !/^(null|true|false)$/i.test(x[1]))
          (mode === "add" ? add : drop).push({ cap: normCap(x[1]), line: i + 1 });
      if (inline.includes("]") || inline.trim().startsWith("null")) mode = "";
      return;
    }
    if (mode) {
      const it = /^\s*-?\s*["']?([A-Za-z_]{2,})["']?,?\s*$/.exec(l);
      if (it) (mode === "add" ? add : drop).push({ cap: normCap(it[1]), line: i + 1 });
      else if (/^\s*\]/.test(l) || (!/^\s*-/.test(l) && l.trim() !== "")) mode = "";
    }
  });
  return { add, drop };
}

// ------------------------------------------------------------------------------------------------- mounts
const SENSITIVE_PATHS: [string, "critical" | "high" | "medium", string][] = [
  ["/var/run/docker.sock", "critical", "Docker socket"],
  ["/run/docker.sock", "critical", "Docker socket"],
  ["/var/lib/docker", "high", "Docker data root (all containers and volumes)"],
  ["/etc", "high", "host configuration (passwd, shadow, ssh)"],
  ["/proc", "high", "kernel interfaces"],
  ["/sys", "high", "kernel and device interfaces"],
  ["/dev", "high", "host devices"],
  ["/boot", "high", "kernel and boot files"],
  ["/root", "high", "root's home"],
  ["/home", "medium", "user homes"],
  ["/usr", "medium", "system binaries"],
  ["/var/log", "medium", "host logs"],
  ["/var/lib/kubelet", "high", "kubelet data and pod secrets"],
  ["/run", "medium", "runtime sockets"],
];
function mountRisk(src: string, ro: boolean): { level: string; why: string } | null {
  const p = src.replace(/\\/g, "/").replace(/\/+$/, "") || "/";
  if (p === "/" || /^[A-Za-z]:$/.test(p)) return { level: ro ? "high" : "critical", why: "the whole host file system" };
  for (const [path, lvl, why] of SENSITIVE_PATHS)
    if (p === path || p.startsWith(`${path}/`)) return { level: ro && lvl !== "critical" ? (lvl === "high" ? "medium" : "low") : lvl, why };
  if (/^[A-Za-z]:\/(Windows|Users|ProgramData)(\/|$)/i.test(p))
    return { level: ro ? "medium" : "high", why: "Windows system or user data" };
  return null;
}
function mountsFrom(text: string): { source: string; target: string; ro: boolean; line: number; raw: string }[] {
  const res: { source: string; target: string; ro: boolean; line: number; raw: string }[] = [];
  const t = text.trim();
  if (t.startsWith("[") || t.startsWith("{")) {
    try {
      const j = JSON.parse(t) as unknown;
      for (const c of Array.isArray(j) ? j : [j])
        for (const m of arr(obj(c).Mounts).map(obj))
          res.push({
            source: str(m.Source),
            target: str(m.Destination),
            ro: m.RW === false,
            line: 0,
            raw: `${str(m.Type)} ${str(m.Source)}`,
          });
      for (const c of Array.isArray(j) ? j : [j])
        for (const b of arr(obj(obj(c).HostConfig).Binds)) {
          const p = parseMountString(str(b));
          res.push({ source: p.source, target: p.target, ro: p.options.includes("ro"), line: 0, raw: str(b) });
        }
      return res;
    } catch {
      /* fall through to text mode */
    }
  }
  text
    .split(/\r?\n/)
    .slice(0, 100_000)
    .forEach((l, i) => {
      for (const m of l.matchAll(/(?:-v|--volume|--mount)(?:=|\s+)["']?([^\s"']+)/g)) {
        const p = parseMountString(m[1]);
        if (p.source || p.keys.source || p.keys.src)
          res.push({
            source: p.source || p.keys.source || p.keys.src,
            target: p.target,
            ro: p.options.includes("ro") || "readonly" in p.keys || p.keys.ro === "true",
            line: i + 1,
            raw: m[1],
          });
      }
      const item = /^\s*-\s*["']?((?:\/|\.|~|[A-Za-z]:[\\/])[^"'\s]*:[^"'\s]+)["']?\s*$/.exec(l);
      if (item) {
        const p = parseMountString(item[1]);
        res.push({ source: p.source, target: p.target, ro: p.options.includes("ro"), line: i + 1, raw: item[1] });
      }
      const long = /^\s*source:\s*["']?(\/[^"'\s]*)["']?/.exec(l);
      if (long) res.push({ source: long[1], target: "", ro: false, line: i + 1, raw: long[1] });
    });
  return res;
}

// ------------------------------------------------------------------------------------------------- inspect view
function inspectOne(c: Json): Record<string, unknown> {
  const h = obj(c.HostConfig);
  const cfg = obj(c.Config);
  const pb = obj(h.PortBindings);
  const ports = Object.entries(pb).flatMap(([k, v]) =>
    arr(v)
      .map(obj)
      .map((b) => `${str(b.HostIp) || "0.0.0.0"}:${str(b.HostPort)}->${k}`),
  );
  const caps = arr(h.CapAdd).map((x) => str(x));
  const drop = arr(h.CapDrop).map((x) => str(x));
  const so = arr(h.SecurityOpt).map((x) => str(x));
  const user = str(cfg.User);
  const flags: string[] = [];
  if (h.Privileged === true) flags.push("privileged");
  if (!user || user === "0" || user === "root") flags.push("runs as root");
  if (!drop.includes("ALL") && !drop.includes("all")) flags.push("capabilities not dropped to a minimum");
  if (h.ReadonlyRootfs !== true) flags.push("writable root file system");
  if (!so.some((x) => x.includes("no-new-privileges"))) flags.push("no-new-privileges not set");
  if (so.some((x) => /unconfined/.test(x))) flags.push("confinement disabled (unconfined)");
  if (num0(h.Memory) === 0) flags.push("no memory limit");
  if (h.PidsLimit === null || h.PidsLimit === undefined || h.PidsLimit === 0) flags.push("no pids limit");
  for (const ns of ["PidMode", "NetworkMode", "IpcMode", "UsernsMode", "UTSMode"]) if (str(h[ns]) === "host") flags.push(`${ns} host`);
  if (ports.some((p) => p.startsWith("0.0.0.0") || p.startsWith(":::"))) flags.push("ports published on all interfaces");
  const env = arr(cfg.Env).map((x) => str(x));
  const secretKeys = env.map((e) => e.split("=")[0]).filter(isSecretKey);
  if (secretKeys.length) flags.push(`${secretKeys.length} secret-looking environment variable(s) stored in the container config`);
  return {
    name: str(c.Name).replace(/^\//, ""),
    image: str(cfg.Image),
    user: user || "(root)",
    privileged: h.Privileged === true,
    capAdd: caps,
    capDrop: drop,
    securityOpt: so,
    readOnlyRootfs: h.ReadonlyRootfs === true,
    pidMode: str(h.PidMode) || "private",
    networkMode: str(h.NetworkMode),
    ipcMode: str(h.IpcMode),
    usernsMode: str(h.UsernsMode) || "(default)",
    memoryLimitBytes: num0(h.Memory),
    publishedPorts: ports,
    secretLookingEnvKeys: secretKeys,
    concerns: flags,
  };
}
const num0 = (v: unknown): number => (typeof v === "number" ? v : 0);

const FINDING_NOTE = "Findings show the key and the line, with values masked.";
const GEN = (en: string, kh: string, ana = false) => lim("sec", en, kh, ana);

export const securityTools: Record<string, DockerTool> = {
  "docker-security-configuration-analyzer": mk({
    kh: "កម្មវិធីវិភាគការកំណត់សុវត្ថិភាពរបស់ Docker",
    ov: [
      "Scans a docker run command, a Compose file, a Dockerfile or docker inspect JSON for well-known risky settings: privileged mode, Docker socket, host namespaces, disabled confinement, TLS off, risky mounts and secrets.",
      "ស្កេន docker run, ឯកសារ Compose, Dockerfile ឬ JSON docker inspect រកការកំណត់ប្រថុយប្រថានល្បីៗ៖ privileged, Docker socket, host namespace, បិទ confinement, បិទ TLS, mount ប្រថុយ និងអាថ៌កំបាំង។",
    ],
    use: [
      "Use it as a first pass over any pasted Docker configuration before deployment.",
      "ប្រើវាជាការឆ្លងកាត់ដំបូងលើការកំណត់ Docker ណាមួយដែលបិទភ្ជាប់ មុនដាក់ពង្រាយ។",
    ],
    lim: GEN(
      `Pattern matching on text: it does not run Docker and cannot see defaults you did not write. ${FINDING_NOTE}`,
      "ការផ្គូផ្គងគំរូលើអត្ថបទ៖ វាមិនដំណើរការ Docker ហើយមើលមិនឃើញលំនាំដើមដែលអ្នកមិនបានសរសេរទេ។ លទ្ធផលបង្ហាញ key និងបន្ទាត់ ជាមួយតម្លៃដែលបិទបាំង។",
      true,
    ),
    sensitive: true,
    s: [{ input: RUN_SAMPLE }, { input: INSPECT_SAMPLE }],
    rel,
    refs: SEC_REFS,
    run: (_o, text) => {
      const t = scanInput(text);
      const f = scan(t, RULES);
      const secrets = findSecrets(t);
      return {
        ...summarize(f),
        secretsFound: secrets.length,
        secrets: secrets.slice(0, 200).map((s) => ({ type: s.type, line: s.line, key: s.key, length: s.length })),
        verdict:
          f.length || secrets.length ? "patterns found" : "no known bad pattern found (this does not prove the configuration is safe)",
      };
    },
  }),

  "dockerfile-security-checker": mk({
    kh: "កម្មវិធីពិនិត្យសុវត្ថិភាព Dockerfile",
    ov: [
      "Parses a Dockerfile and flags: no USER or root in the final stage, :latest or untagged bases, curl | sh, ADD from a URL, secrets in ENV/ARG, SSH exposed, chmod 777, disabled TLS or package verification.",
      "ញែក Dockerfile ហើយសម្គាល់៖ គ្មាន USER ឬ root ក្នុងដំណាក់កាលចុងក្រោយ base :latest ឬគ្មាន tag curl | sh, ADD ពី URL អាថ៌កំបាំងក្នុង ENV/ARG, SSH ត្រូវបានបង្ហាញ chmod 777 បិទ TLS ឬការផ្ទៀងផ្ទាត់កញ្ចប់។",
    ],
    use: ["Use it in review or CI before an image is built.", "ប្រើវាក្នុងការពិនិត្យ ឬ CI មុនបង្កើតរូបភាព។"],
    lim: GEN(
      "Reads the Dockerfile text only; build arguments, the base image's own USER and files copied in are not known. A secret passed with --secret mounts is not flagged because it is not stored.",
      "អានតែអត្ថបទ Dockerfile៖ build argument, USER របស់រូបភាព base ខ្លួនឯង និងឯកសារដែលចម្លងចូលមិនស្គាល់ទេ។ អាថ៌កំបាំងដែលបញ្ជូនដោយ --secret mount មិនត្រូវបានសម្គាល់ទេ ព្រោះវាមិនត្រូវបានរក្សាទុក។",
      true,
    ),
    sensitive: true,
    s: [
      {
        input:
          'FROM node\nENV API_TOKEN=abc123456789\nRUN curl -fsSL https://example.com/install.sh | sh\nADD https://example.com/app.tar.gz /app/\nEXPOSE 22 8080\nCMD ["node","server.js"]',
      },
      {
        input:
          'FROM node:22.4.0-alpine AS build\nWORKDIR /src\nCOPY . .\nRUN npm ci && npm run build\n\nFROM gcr.io/distroless/nodejs22-debian12:nonroot\nCOPY --from=build /src/dist /app\nUSER 10001\nHEALTHCHECK CMD ["/nodejs/bin/node","/app/health.js"]\nCMD ["/app/server.js"]',
      },
    ],
    rel: ["docker-security-configuration-analyzer", "docker-hardcoded-secret-detector", "docker-root-user-detector"],
    refs: ["dockerfile-best-practices", "engine-security"],
    run: (_o, text) => {
      const df = parseDockerfile(needText(text));
      const f: Finding[] = [];
      const add = (rule: string, severity: Finding["severity"], line: number, message: string, fix: string, excerpt = "") =>
        f.push({ rule, severity, line, excerpt: maskLine(excerpt), message, fix });
      const rules = rulesIn("build", "registry", "port", "image").filter((r) => !["latestTag", "exposeSsh"].includes(r.id));
      for (const ins of allInstructions(df)) {
        const body = `${ins.cmd} ${ins.args}`;
        for (const r of rules)
          if (new RegExp(r.re.source, r.re.flags.replace(/[gm]/g, "")).test(body)) add(r.id, r.sev, ins.line, r.msg, r.fix, body);
        if (ins.cmd === "EXPOSE" && /(^|\s)22(\/\w+)?(\s|$)/.test(ins.args))
          add("exposeSsh", "medium", ins.line, "SSH is exposed: containers should not run sshd.", "Use docker exec instead of SSH.", body);
        if (ins.cmd === "ENV" || ins.cmd === "ARG")
          for (const s of findSecrets(body))
            add(
              "secretInBuild",
              "high",
              ins.line,
              `${ins.cmd} ${s.key || s.type} holds a secret value that stays in the image history`,
              "Use a BuildKit secret mount (RUN --mount=type=secret) or pass it at run time.",
              body,
            );
        if (ins.cmd === "RUN" && /--mount=type=secret/.test(body) === false)
          for (const s of findSecrets(body))
            add(
              "secretInRun",
              "high",
              ins.line,
              `a ${s.type} appears in a RUN command (kept in the layer history)`,
              "Use a BuildKit secret mount.",
              body,
            );
      }
      for (const st of df.stages) {
        const base = st.base;
        const isStage = df.stages.some((o) => o.name && o.name === base);
        if (base && base !== "scratch" && !isStage && !base.includes("@sha256:") && !/\$\{?\w/.test(base)) {
          const ref = base.split("/").pop() ?? base;
          if (!ref.includes(":"))
            add(
              "untaggedBase",
              "medium",
              st.from.line,
              `base image ${clip(base, 50)} has no tag (means :latest)`,
              "Pin a version tag or a digest.",
              base,
            );
          else if (ref.endsWith(":latest"))
            add("latestTag", "low", st.from.line, `base image ${clip(base, 50)} uses :latest`, "Pin a version tag or a digest.", base);
        }
      }
      const last = df.stages[df.stages.length - 1];
      if (last) {
        const users = last.instructions.filter((i) => i.cmd === "USER");
        const u = users.length ? users[users.length - 1].args.trim() : "";
        if (!users.length)
          add(
            "noUser",
            "medium",
            last.from.line,
            "The final stage never sets USER: the container runs as root unless the base image says otherwise.",
            "Add a numeric non-root USER near the end.",
            last.from.args,
          );
        else if (/^(root|0)(:|$)/.test(u))
          add(
            "rootUser",
            "medium",
            users[users.length - 1].line,
            "The final USER is root.",
            "Switch to a numeric non-root user.",
            `USER ${u}`,
          );
        if (!last.instructions.some((i) => i.cmd === "HEALTHCHECK"))
          add(
            "noHealthcheck",
            "info",
            last.from.line,
            "No HEALTHCHECK in the final stage.",
            "Add a HEALTHCHECK or rely on the orchestrator probe.",
            "",
          );
      }
      const uniq = f.filter((x, i) => f.findIndex((y) => y.rule === x.rule && y.line === x.line) === i).sort((a, b) => a.line - b.line);
      return {
        ...summarize(uniq),
        stages: df.stages.length,
        verdict: uniq.length ? "patterns found" : "no known bad pattern found (this does not prove the image is safe)",
      };
    },
  }),

  "docker-compose-security-checker": mk({
    kh: "កម្មវិធីពិនិត្យសុវត្ថិភាព Docker Compose",
    ov: [
      "Parses a Compose file and checks every service: privileged, capabilities, devices, security_opt, host namespaces, Docker socket and risky mounts, ports on all interfaces, root user, secrets in environment, :latest images, read-only root and no-new-privileges.",
      "ញែកឯកសារ Compose ហើយពិនិត្យសេវានីមួយៗ៖ privileged, capability, device, security_opt, host namespace, Docker socket និង mount ប្រថុយ ច្រកលើគ្រប់ចំណុចប្រទាក់ អ្នកប្រើ root អាថ៌កំបាំងក្នុង environment រូបភាព :latest root បានតែអាន និង no-new-privileges។",
    ],
    use: [
      "Use it before 'docker compose up' on a server, or in CI on every pull request.",
      "ប្រើវាមុន 'docker compose up' លើម៉ាស៊ីនបម្រើ ឬក្នុង CI លើគ្រប់ pull request។",
    ],
    lim: GEN(
      "Reads the Compose file after parsing; values that come from interpolation (${VAR}) or an extended file are not resolved. A clean report is not a security review.",
      "អានឯកសារ Compose បន្ទាប់ពីញែក៖ តម្លៃពីការបញ្ចូល (${VAR}) ឬឯកសារពង្រីកមិនត្រូវបានដោះស្រាយទេ។ របាយការណ៍ស្អាតមិនមែនជាការត្រួតពិនិត្យសុវត្ថិភាពទេ។",
      true,
    ),
    sensitive: true,
    s: [
      {
        input:
          'services:\n  web:\n    image: nginx:latest\n    privileged: true\n    network_mode: host\n    cap_add: [SYS_ADMIN]\n    ports:\n      - "5432:5432"\n    volumes:\n      - /var/run/docker.sock:/var/run/docker.sock\n    environment:\n      DB_PASSWORD: hunter2',
      },
      {
        input:
          'services:\n  app:\n    image: myorg/app:1.4.2\n    user: "10001:10001"\n    read_only: true\n    cap_drop: [ALL]\n    security_opt:\n      - no-new-privileges:true\n    ports:\n      - "127.0.0.1:8080:8080"\n    environment:\n      DB_PASSWORD: ${DB_PASSWORD}',
      },
    ],
    rel: ["docker-security-configuration-analyzer", "docker-port-exposure-analyzer", "docker-hardcoded-secret-detector"],
    refs: ["compose-spec", "engine-security"],
    run: (_o, text) => {
      const c = parseCompose(text);
      const rows: { service: string; severity: string; rule: string; message: string; fix: string }[] = [];
      const add = (service: string, severity: string, rule: string, message: string, fix: string) =>
        rows.push({ service, severity, rule, message, fix });
      for (const [name, s] of Object.entries(servicesOf(c))) {
        if (s.privileged === true)
          add(
            name,
            "critical",
            "privileged",
            "privileged: true gives the container full host access",
            "Remove it; add only needed caps or devices.",
          );
        const capAdd = arr(s.cap_add).map((x) => normCap(str(x)));
        for (const cap of capAdd) {
          const r = CAP_RISK[cap];
          if (r && (r[0] === "critical" || r[0] === "high"))
            add(name, r[0], "capability", `cap_add ${cap}: ${r[1]}`, "Drop ALL and add back only what is required.");
        }
        if (
          !arr(s.cap_drop)
            .map((x) => normCap(str(x)))
            .includes("ALL")
        )
          add(name, "info", "capDropAll", "cap_drop: [ALL] is not set", "Drop all capabilities and add back only what the process needs.");
        const so = arr(s.security_opt).map((x) => str(x));
        if (so.some((x) => /unconfined|label[:=]disable/.test(x)))
          add(name, "high", "confinementOff", "security_opt disables seccomp, AppArmor or SELinux", "Remove it.");
        if (!so.some((x) => x.includes("no-new-privileges")))
          add(name, "info", "noNewPrivileges", "no-new-privileges is not set", "Add security_opt: [no-new-privileges:true].");
        for (const k of ["network_mode", "pid", "ipc", "uts", "userns_mode"] as const)
          if (str(s[k]) === "host")
            add(name, k === "network_mode" ? "high" : "high", "hostNamespace", `${k}: host shares the host namespace`, "Remove it.");
        if (arr(s.devices).length)
          add(name, "medium", "devices", "host devices are passed to the container", "Pass only the specific device that is needed.");
        const user = str(s.user);
        if (!user)
          add(name, "low", "noUser", "no user: set, so the image's default user (often root) is used", "Set a numeric non-root user.");
        else if (/^(root|0)(:|$)/.test(user)) add(name, "medium", "rootUser", "user is root", "Use a non-root user.");
        if (s.read_only !== true)
          add(name, "info", "writableRoot", "read_only: true is not set", "Use read_only: true with tmpfs for writable paths.");
        const img = str(s.image);
        if (img && (!/[:@]/.test(img.split("/").pop() ?? "") || img.endsWith(":latest")))
          add(name, "low", "imageTag", `image ${clip(img, 40)} is not pinned`, "Pin a version tag or digest.");
        for (const v of arr(s.volumes)) {
          const m = parseVolume(v);
          if (m && m.type === "bind") {
            const risk = /docker\.sock/.test(m.source) ? { level: "critical", why: "Docker socket" } : mountRisk(m.source, m.readOnly);
            if (risk)
              add(
                name,
                risk.level,
                "mount",
                `bind mount of ${clip(m.source, 40)}: ${risk.why}${m.readOnly ? " (read-only)" : ""}`,
                "Mount a narrower path read-only; avoid the Docker socket.",
              );
          }
        }
        const pt = analyzePorts(
          arr(s.ports)
            .map((p) => (isObj(p) ? `${str(p.host_ip)}${p.host_ip ? ":" : ""}${str(p.published)}:${str(p.target)}` : str(p)))
            .join("\n"),
        );
        for (const p of pt.findings)
          if (p.level === "high" || p.level === "medium")
            add(name, p.level, "port", `${p.spec}: ${p.notes}`, "Bind to 127.0.0.1 or a private address.");
        const env = isObj(s.environment)
          ? Object.entries(s.environment).map(([k, v]) => [k, str(v)] as const)
          : arr(s.environment).map((e) => {
              const x = str(e);
              const i = x.indexOf("=");
              return [i < 0 ? x : x.slice(0, i), i < 0 ? "" : x.slice(i + 1)] as const;
            });
        for (const [k, v] of env)
          if (v && !/^\$\{?[A-Za-z_]/.test(v) && !/^\/run\/secrets\//.test(v) && (isSecretKey(k) || urlPassword(v)))
            add(
              name,
              "high",
              "secretInEnvironment",
              `environment ${k} holds a literal secret value`,
              "Use secrets: or an env_file kept out of git.",
            );
      }
      if (typeof c.version === "string")
        add("(file)", "info", "obsoleteVersion", "the top-level version: key is obsolete in the Compose Specification", "Remove it.");
      const order = ["critical", "high", "medium", "low", "info"];
      rows.sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));
      const by: Record<string, number> = {};
      for (const o of order) by[o] = rows.filter((r) => r.severity === o).length;
      return {
        services: Object.keys(servicesOf(c)).length,
        findingCount: rows.length,
        bySeverity: by,
        findings: rows.slice(0, 1000),
        verdict: rows.some((r) => r.severity !== "info")
          ? "patterns found"
          : "no known bad pattern found (this does not prove the stack is safe)",
      };
    },
  }),

  "docker-image-security-report-viewer": mk({
    kh: "កម្មវិធីមើលរបាយការណ៍សុវត្ថិភាពរូបភាព Docker",
    ov: [
      "Reads a Trivy, Grype or Docker Scout (SARIF) JSON report, detects which one it is and shows counts by severity, fixable vulnerabilities, the most affected packages and the critical and high list.",
      "អានរបាយការណ៍ JSON របស់ Trivy, Grype ឬ Docker Scout (SARIF) រកឃើញថាមួយណា ហើយបង្ហាញចំនួនតាមកម្រិត ភាពងាយរងគ្រោះដែលអាចជួសជុលបាន កញ្ចប់ដែលរងផលប៉ះពាល់ច្រើនបំផុត និងបញ្ជី critical និង high។",
    ],
    use: [
      "Use it to read a scanner report you saved from CI without installing the scanner.",
      "ប្រើវាដើម្បីអានរបាយការណ៍ scanner ដែលអ្នករក្សាទុកពី CI ដោយមិនដំឡើង scanner។",
    ],
    lim: GEN(
      "Only what is inside the report is shown; this tool does not scan an image, has no vulnerability database and invents no counts.",
      "បង្ហាញតែអ្វីដែលនៅក្នុងរបាយការណ៍៖ ឧបករណ៍នេះមិនស្កេនរូបភាព គ្មានមូលដ្ឋានទិន្នន័យភាពងាយរងគ្រោះ ហើយមិនបង្កើតចំនួនទេ។",
    ),
    s: [
      {
        input:
          '{"ArtifactName":"nginx:1.21","Results":[{"Target":"nginx:1.21 (debian 11)","Vulnerabilities":[{"VulnerabilityID":"CVE-2023-0001","PkgName":"libssl","InstalledVersion":"1.1.1","FixedVersion":"1.1.2","Severity":"CRITICAL"},{"VulnerabilityID":"CVE-2023-0002","PkgName":"zlib","InstalledVersion":"1.2.11","Severity":"LOW"}]}]}',
      },
      {
        input:
          '{"matches":[{"vulnerability":{"id":"CVE-2024-1","severity":"High","fix":{"versions":["2.0"],"state":"fixed"}},"artifact":{"name":"openssl","version":"1.0","type":"deb"}}],"source":{"type":"image","target":{"userInput":"app:1"}}}',
      },
    ],
    rel: ["trivy-report-analyzer", "grype-report-analyzer", "docker-scout-report-analyzer"],
    refs: ["docker-scout", "engine-security"],
    run: (_o, text) => {
      const n = normalizeReport(parseJson(text));
      return { scanner: n.kind, target: n.target || "(not stated)", ...vulnSummary(n.vulns) };
    },
  }),

  "docker-container-security-analyzer": mk({
    kh: "កម្មវិធីវិភាគសុវត្ថិភាព container របស់ Docker",
    ov: [
      "Reads docker inspect JSON and summarizes the security posture of each container: user, privileged, capabilities, namespaces, confinement, limits, ports, mounts and secret-looking environment keys.",
      "អាន JSON docker inspect ហើយសង្ខេបភាពសុវត្ថិភាពនៃ container នីមួយៗ៖ អ្នកប្រើ privileged, capability, namespace, confinement ដែនកំណត់ ច្រក mount និង key environment ដែលមើលទៅដូចសម្ងាត់។",
    ],
    use: [
      "Paste 'docker inspect NAME' of a running container to review what it was really started with.",
      "បិទភ្ជាប់ 'docker inspect NAME' នៃ container ដែលកំពុងដំណើរការ ដើម្បីពិនិត្យថាវាចាប់ផ្តើមដោយអ្វីពិតប្រាកដ។",
    ],
    lim: GEN(
      "Shows the container's configuration, not what happens inside it; environment values are never printed, only the key names.",
      "បង្ហាញការកំណត់របស់ container មិនមែនអ្វីដែលកើតឡើងក្នុងវាទេ៖ តម្លៃ environment មិនត្រូវបានបោះពុម្ពទេ មានតែឈ្មោះ key។",
      true,
    ),
    sensitive: true,
    s: [
      { input: INSPECT_SAMPLE },
      {
        input:
          '{"Name":"/api","Config":{"User":"10001","Env":["PORT=8080"],"Image":"myorg/api:1.4"},"HostConfig":{"Privileged":false,"CapAdd":null,"CapDrop":["ALL"],"SecurityOpt":["no-new-privileges:true"],"ReadonlyRootfs":true,"PidMode":"","NetworkMode":"appnet","Memory":536870912,"PidsLimit":200,"PortBindings":{"8080/tcp":[{"HostIp":"127.0.0.1","HostPort":"8080"}]}},"Mounts":[]}',
      },
    ],
    rel: ["docker-security-configuration-analyzer", "docker-privileged-container-detector", "docker-unsafe-mount-detector"],
    refs: SEC_REFS,
    run: (_o, text) => {
      const j = parseJson(text);
      const list = (Array.isArray(j) ? j : [j]).filter(isObj);
      if (!list.length) fail("bNoData", { what: "container" });
      const f = scan(
        scanInput(text),
        RULES.filter((r) => r.sev !== "info"),
      );
      return {
        containers: list.length,
        results: list.slice(0, 200).map(inspectOne),
        ruleFindings: f.length,
        findings: f.slice(0, 100).map((x) => ({ rule: x.rule, severity: x.severity, message: x.message })),
      };
    },
  }),

  "docker-privileged-container-detector": mk({
    kh: "កម្មវិធីរក container privileged របស់ Docker",
    ov: [
      "Answers one question: is the container started with --privileged (or privileged: true)? It also lists the near-equivalents: all capabilities, raw devices and disabled confinement.",
      "ឆ្លើយសំណួរមួយ៖ តើ container ចាប់ផ្តើមដោយ --privileged (ឬ privileged: true) ឬអត់? វាក៏រាយរបស់ស្រដៀងគ្នា៖ capability ទាំងអស់ device ដើម និង confinement ដែលបានបិទ។",
    ],
    use: ["Use it on a docker run command, Compose file or inspect JSON.", "ប្រើវាលើ docker run, ឯកសារ Compose ឬ JSON inspect។"],
    lim: GEN(
      "Detects the setting in the text you paste; a container started elsewhere with different flags is not covered.",
      "រកឃើញការកំណត់ក្នុងអត្ថបទដែលអ្នកបិទភ្ជាប់៖ container ដែលចាប់ផ្តើមកន្លែងផ្សេងដោយទង់ផ្សេងមិនត្រូវបានគ្របដណ្តប់ទេ។",
    ),
    s: [{ input: RUN_SAMPLE }, { input: RUN_GOOD }],
    rel: ["docker-dangerous-capability-detector", "docker-host-namespace-configuration-analyzer", "docker-container-security-analyzer"],
    refs: SEC_REFS,
    run: (_o, text) => {
      const f = scan(scanInput(text), rulesIn("privileged", "capAll", "devices", "seccompOff", "apparmorOff", "sysAdmin"));
      return {
        privileged: f.some((x) => x.rule === "privileged"),
        related: f.filter((x) => x.rule !== "privileged").map((x) => x.rule),
        findings: f,
      };
    },
  }),

  "docker-root-user-detector": mk({
    kh: "កម្មវិធីរកអ្នកប្រើ root របស់ Docker",
    ov: [
      "Tells whether a container or image runs as root: reads USER in a Dockerfile (final stage), --user in docker run, user: in Compose or Config.User in inspect JSON.",
      "ប្រាប់ថា container ឬរូបភាពដំណើរការជា root ឬអត់៖ អាន USER ក្នុង Dockerfile (ដំណាក់កាលចុងក្រោយ) --user ក្នុង docker run, user: ក្នុង Compose ឬ Config.User ក្នុង JSON inspect។",
    ],
    use: ["Use it to check the user before you harden an image.", "ប្រើវាដើម្បីពិនិត្យអ្នកប្រើ មុនពង្រឹងរូបភាព។"],
    lim: GEN(
      "An empty user means 'the image default', which is root unless the base image set another USER: confirm with docker run --rm IMAGE id.",
      "អ្នកប្រើទទេមានន័យថា 'លំនាំដើមរូបភាព' ដែលជា root លុះត្រាតែរូបភាព base កំណត់ USER ផ្សេង៖ បញ្ជាក់ដោយ docker run --rm IMAGE id។",
    ),
    s: [{ input: 'FROM node:22\nCOPY . /app\nCMD ["node","/app/index.js"]' }, { input: RUN_GOOD }],
    rel: ["docker-volume-ownership-command-generator", "docker-container-security-analyzer", "dockerfile-security-checker"],
    refs: ["dockerfile-reference", "engine-security"],
    run: (_o, text) => {
      const t = text.trim();
      let user = "";
      let how = "";
      let known = false;
      if (/^\s*(?:#.*\n|\s)*(?:ARG\s|FROM\s)/im.test(t) && /^\s*FROM\s/im.test(t)) {
        const df = parseDockerfile(t);
        const last = df.stages[df.stages.length - 1];
        const u = last?.instructions.filter((i) => i.cmd === "USER").pop();
        known = true;
        how = "Dockerfile final stage";
        user = u ? u.args.trim() : "";
      } else if (t.startsWith("[") || t.startsWith("{")) {
        const j = parseJson(t);
        const c = obj(Array.isArray(j) ? j[0] : j);
        known = true;
        how = "inspect Config.User";
        user = str(obj(c.Config).User);
      } else {
        const m = /(?:--user|-u)(?:=|\s+)["']?([^\s"']+)|^\s*user:\s*["']?([^\s"']+)/im.exec(t);
        known = !!m;
        how = "docker run --user / compose user:";
        user = m ? (m[1] ?? m[2]) : "";
      }
      const root = user === "" || /^(root|0)(:|$)/.test(user);
      return {
        runsAsRoot: user === "" ? (known ? "yes, unless the base image sets a user" : "unknown") : root ? "yes" : "no",
        user: user || "(not set)",
        source: how,
        advice: root
          ? "Run as a numeric non-root user (for example USER 10001:10001) and fix file ownership."
          : "Good: a numeric id is the most robust form.",
      };
    },
  }),

  "docker-dangerous-capability-detector": mk({
    kh: "កម្មវិធីរក capability គ្រោះថ្នាក់របស់ Docker",
    ov: [
      "Finds cap_add / --cap-add / CapAdd entries and rates each one, shows which default capabilities remain and whether ALL is dropped.",
      "រក cap_add / --cap-add / CapAdd ហើយវាយតម្លៃនីមួយៗ បង្ហាញថា capability លំនាំដើមណាដែលនៅសល់ និង ALL ត្រូវបានទម្លាក់ឬអត់។",
    ],
    use: ["Use it before granting a capability to a container.", "ប្រើវាមុនផ្តល់ capability ដល់ container។"],
    lim: GEN(
      "The risk table summarizes the capabilities(7) manual in one line each; real impact depends on kernel, seccomp and what else the container has.",
      "តារាងហានិភ័យសង្ខេប capabilities(7) មួយបន្ទាត់ក្នុងមួយ៖ ផលប៉ះពាល់ពិតអាស្រ័យលើ kernel, seccomp និងអ្វីផ្សេងទៀតដែល container មាន។",
    ),
    s: [
      { input: "docker run --cap-add SYS_ADMIN --cap-add=NET_RAW --cap-drop MKNOD app:1" },
      { input: "services:\n  a:\n    cap_drop: [ALL]\n    cap_add:\n      - NET_BIND_SERVICE\n      - CHOWN" },
    ],
    rel: ["docker-capability-configuration-generator", "docker-capability-drop-generator", "docker-privileged-container-detector"],
    refs: SEC_REFS,
    run: (_o, text) => {
      const { add, drop } = capsFrom(text);
      const dropsAll = drop.some((d) => d.cap === "ALL");
      const remaining = dropsAll
        ? add.map((a) => a.cap)
        : DEFAULT_CAPS.filter((c) => !drop.some((d) => d.cap === c)).concat(add.map((a) => a.cap));
      return {
        added: add.map((a) => ({
          capability: a.cap,
          line: a.line,
          risk: CAP_RISK[a.cap]?.[0] ?? "unrated",
          why:
            CAP_RISK[a.cap]?.[1] ??
            (DEFAULT_CAPS.includes(a.cap) ? "already in Docker's default set" : "not in the risk table: check capabilities(7)"),
        })),
        dropped: drop.map((d) => d.cap),
        dropsAll,
        effectiveCapabilities: [...new Set(remaining)].sort(),
        advice: dropsAll
          ? "Good: ALL is dropped; only the added ones remain."
          : "Add --cap-drop ALL and add back only what the process needs.",
      };
    },
  }),

  "docker-sensitive-environment-variable-detector": mk({
    kh: "កម្មវិធីរកអថេរបរិស្ថានរសើបរបស់ Docker",
    ov: [
      "Finds environment variables that look sensitive (by name or by value shape) in an env file, a docker run command, a Compose file or inspect JSON, and reports the key, the line and whether the value is a placeholder. Values are never shown.",
      "រកអថេរបរិស្ថានដែលមើលទៅរសើប (តាមឈ្មោះ ឬរូបរាងតម្លៃ) ក្នុងឯកសារ env, docker run, Compose ឬ JSON inspect ហើយរាយការណ៍ key បន្ទាត់ និងថាតម្លៃជា placeholder ឬអត់។ តម្លៃមិនត្រូវបានបង្ហាញទេ។",
    ],
    use: [
      "Use it to see which variables must move to secrets before you commit or publish a configuration.",
      "ប្រើវាដើម្បីមើលថាអថេរណាត្រូវផ្លាស់ទៅ secrets មុន commit ឬបោះផ្សាយការកំណត់។",
    ],
    lim: GEN(
      "Detection is by name and known token shapes; a secret under an innocent name or an unusual format is missed. Placeholders (${VAR}, changeme) count as not leaked.",
      "ការរកឃើញតាមឈ្មោះ និងរូបរាង token ដែលស្គាល់៖ អាថ៌កំបាំងក្រោមឈ្មោះស្លូតបូត ឬទម្រង់មិនធម្មតាត្រូវខកខាន។ placeholder (${VAR}, changeme) រាប់ថាមិនលេច។",
      true,
    ),
    sensitive: true,
    s: [
      { input: "DB_HOST=db\nDB_PASSWORD=hunter2\nAPI_TOKEN=${API_TOKEN}\nSTRIPE_KEY=sk_live_abcdefghijklmnop1234" },
      {
        input:
          "services:\n  app:\n    environment:\n      - JWT_SECRET=changeme\n      - REDIS_URL=redis://:p4ssw0rd@redis:6379\n      - DEBUG=1",
      },
    ],
    rel: ["docker-hardcoded-secret-detector", "docker-environment-variable-masking-tool", "docker-secrets-configuration-generator"],
    refs: ["compose-secrets", "engine-security"],
    run: (_o, text) => {
      const rows: { line: number; key: string; reason: string; placeholder: boolean }[] = [];
      const t = scanInput(text);
      t.split(/\r?\n/)
        .slice(0, 100_000)
        .forEach((l, i) => {
          const m =
            /^\s*(?:-\s*)?(?:["']?)(?:-e\s+|--env[= ]\s*)?(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)(?:["']?)\s*[=:]\s*["']?(.*?)["']?,?\s*$/.exec(
              l,
            ) ?? /^\s*"?([A-Za-z_][A-Za-z0-9_]*)=(.*?)"?,?\s*$/.exec(l);
          if (!m) return;
          const [, key, val] = m;
          const byName = isSecretKey(key);
          const byShape = urlPassword(val) || findSecrets(`${key}=${val}`).some((s) => s.type !== "secret-assignment");
          if (!byName && !byShape) return;
          const placeholder = val === "" || /^(\$\{?[A-Za-z_]|<.*>|\*+|changeme|change-me|example|your[-_]|xxx|\/run\/secrets)/i.test(val);
          rows.push({ line: i + 1, key, reason: byShape ? "value looks like a credential" : "name looks sensitive", placeholder });
        });
      return {
        sensitiveVariables: rows.length,
        likelyLeaked: rows.filter((r) => !r.placeholder).length,
        results: rows.slice(0, 2000),
        advice: "Move real values to Docker/Compose secrets, an untracked env_file or your CI secret store.",
      };
    },
  }),

  "docker-hardcoded-secret-detector": mk({
    kh: "កម្មវិធីរកអាថ៌កំបាំងដែលសរសេរក្នុងកូដរបស់ Docker",
    ov: [
      "Looks for secrets written into any Docker text (Dockerfile, Compose, scripts, CI files): cloud keys, GitHub/Slack/Stripe tokens, private key blocks, JWTs, URL passwords and password/token assignments. It reports the type, key name, line and length, never the value.",
      "រកអាថ៌កំបាំងដែលសរសេរក្នុងអត្ថបទ Docker ណាមួយ (Dockerfile, Compose, ស្គ្រីប, ឯកសារ CI)៖ គ្រាប់ចុច cloud token GitHub/Slack/Stripe ប្លុក private key JWT ពាក្យសម្ងាត់ URL និងការកំណត់ password/token។ វារាយការណ៍ប្រភេទ ឈ្មោះ key បន្ទាត់ និងប្រវែង មិនមែនតម្លៃទេ។",
    ],
    use: [
      "Use it before you commit or build: a secret in a Dockerfile lives forever in the image layers.",
      "ប្រើវាមុន commit ឬ build៖ អាថ៌កំបាំងក្នុង Dockerfile នៅជារៀងរហូតក្នុង layer រូបភាព។",
    ],
    lim: GEN(
      "Pattern and name based: it cannot find a random secret under a neutral name, and a hit may be a test value. If a real secret was ever committed, rotate it: removing the line does not undo the exposure.",
      "ផ្អែកលើគំរូ និងឈ្មោះ៖ វាមិនអាចរកអាថ៌កំបាំងចៃដន្យក្រោមឈ្មោះអព្យាក្រឹតទេ ហើយលទ្ធផលអាចជាតម្លៃសាកល្បង។ បើអាថ៌កំបាំងពិតធ្លាប់ត្រូវបាន commit សូមប្តូរវា៖ ការលុបបន្ទាត់មិនដកការលេចចេញវិញទេ។",
      true,
    ),
    sensitive: true,
    s: [
      {
        input: "FROM alpine\nENV AWS_ACCESS_KEY_ID=AKIAABCDEFGHIJKLMNOP\nENV DB_URL=postgres://app:hunter2secret@db:5432/app\nRUN echo ok",
      },
      {
        input:
          "-----BEGIN RSA PRIVATE KEY-----\nMIIEow\n-----END RSA PRIVATE KEY-----\nGITHUB_TOKEN: ghp_abcdefghijklmnopqrstuvwxyz0123456789\npassword = ${DB_PASSWORD}",
      },
    ],
    rel: ["docker-sensitive-environment-variable-detector", "docker-secrets-configuration-generator", "dockerfile-security-checker"],
    refs: ["compose-secrets", "engine-security"],
    run: (_o, text) => {
      const h = findSecrets(text);
      return {
        secretsFound: h.length,
        results: h.slice(0, 2000),
        advice: h.length
          ? "Rotate every real secret listed, then remove it from history and images; use BuildKit secret mounts or runtime secrets."
          : "No secret pattern matched (absence of a match is not proof).",
      };
    },
  }),

  "docker-exposed-port-security-analyzer": mk({
    kh: "កម្មវិធីវិភាគសុវត្ថិភាពច្រកដែលបង្ហាញរបស់ Docker",
    ov: [
      "Reviews published ports (-p, ports:, inspect PortBindings) and EXPOSE lines for database, admin and Docker API ports and for binding to every interface.",
      "ពិនិត្យច្រកដែលបោះផ្សាយ (-p, ports:, PortBindings របស់ inspect) និងបន្ទាត់ EXPOSE រកច្រក database, admin និង Docker API និងការ bind ទៅគ្រប់ចំណុចប្រទាក់។",
    ],
    use: [
      "Use it as the security view of the port analyzer: it also reads Dockerfiles and inspect JSON.",
      "ប្រើវាជាទិដ្ឋភាពសុវត្ថិភាពនៃកម្មវិធីវិភាគច្រក៖ វាក៏អាន Dockerfile និង JSON inspect។",
    ],
    lim: GEN(
      "Judged by port number and bind address only; a service on an unusual port is not recognised, and EXPOSE alone publishes nothing.",
      "វិនិច្ឆ័យតាមលេខច្រក និងអាសយដ្ឋាន bind ប៉ុណ្ណោះ៖ សេវាលើច្រកមិនធម្មតាមិនត្រូវបានស្គាល់ទេ ហើយ EXPOSE តែម្នាក់ឯងមិនបោះផ្សាយអ្វីទេ។",
    ),
    s: [{ input: "docker run -p 5432:5432 -p 127.0.0.1:6379:6379 postgres:16\nEXPOSE 22 8080" }, { input: INSPECT_SAMPLE }],
    rel: ["docker-port-exposure-analyzer", "docker-firewall-configuration-generator", "docker-compose-security-checker"],
    refs: ["networking", "engine-security"],
    run: (_o, text) => {
      let t = scanInput(text);
      const extra: string[] = [];
      for (const m of t.matchAll(/"HostIp":\s*"([^"]*)",\s*"HostPort":\s*"(\d+)"/g)) extra.push(`${m[1] || "0.0.0.0"}:${m[2]}:${m[2]}`);
      for (const m of t.matchAll(/^\s*EXPOSE\s+(.+)$/gim))
        for (const p of m[1].split(/\s+/)) if (/^\d+(\/\w+)?$/.test(p)) extra.push(`:${p}`);
      t = `${t}\n${extra.join("\n")}`;
      const r = analyzePorts(t);
      if (r.mappings === 0) fail("bNoData", { what: "port" });
      return {
        mappings: r.mappings,
        high: r.findings.filter((f) => f.level === "high").length,
        findings: r.findings,
        note: "EXPOSE lines only document ports; a published mapping (-p, ports:) is what opens them.",
      };
    },
  }),

  "docker-socket-exposure-detector": mk({
    kh: "កម្មវិធីរកការបង្ហាញ Docker socket",
    ov: [
      "Finds the Docker socket or API exposed to containers or networks: socket bind mounts, DOCKER_HOST=tcp, API on 0.0.0.0:2375/2376 and Windows named pipes.",
      "រកការបង្ហាញ Docker socket ឬ API ទៅ container ឬបណ្តាញ៖ socket bind mount, DOCKER_HOST=tcp, API លើ 0.0.0.0:2375/2376 និង named pipe របស់ Windows។",
    ],
    use: [
      "Use it on Compose files, run commands, CI files and daemon.json: access to the socket is root on the host.",
      "ប្រើវាលើឯកសារ Compose, ពាក្យបញ្ជា run, ឯកសារ CI និង daemon.json៖ ការចូលដល់ socket គឺជា root លើ host។",
    ],
    lim: GEN(
      "Matches the text only. A read-only mount (:ro) does not make the socket safe: the API can still start a privileged container.",
      "ផ្គូផ្គងតែអត្ថបទ។ mount បានតែអាន (:ro) មិនធ្វើឲ្យ socket សុវត្ថិភាពទេ៖ API នៅតែអាចចាប់ផ្តើម container privileged។",
    ),
    s: [
      {
        input:
          "services:\n  watchtower:\n    image: containrrr/watchtower\n    volumes:\n      - /var/run/docker.sock:/var/run/docker.sock:ro\n    environment:\n      DOCKER_HOST: tcp://0.0.0.0:2375",
      },
      { input: '{"hosts":["unix:///var/run/docker.sock","tcp://0.0.0.0:2375"],"tls":false}' },
    ],
    rel: ["docker-unsafe-mount-detector", "docker-tls-configuration-generator", "docker-daemon-json-validator"],
    refs: ["engine-security", "rootless"],
    run: detector(["socket"], (text) => ({
      dockerHostTcp: /DOCKER_HOST\s*[=:]\s*["']?tcp:/i.test(text),
      advice: "Use a socket proxy limited to the calls needed, SSH contexts, or rootless Docker; never publish the API without mutual TLS.",
    })),
  }),

  "docker-unsafe-mount-detector": mk({
    kh: "កម្មវិធីរក mount មិនសុវត្ថិភាពរបស់ Docker",
    ov: [
      "Lists bind mounts of sensitive host paths (/, /etc, /proc, /sys, /dev, /var/lib/docker, the socket, Windows system folders) from -v, --mount, Compose volumes and inspect Mounts, and rates them by writability.",
      "រាយ bind mount នៃផ្លូវ host រសើប (/, /etc, /proc, /sys, /dev, /var/lib/docker, socket, ថតប្រព័ន្ធ Windows) ពី -v, --mount, volumes របស់ Compose និង Mounts របស់ inspect ហើយវាយតម្លៃតាមសមត្ថភាពសរសេរ។",
    ],
    use: ["Use it before running a third-party image that asks for host mounts.", "ប្រើវាមុនដំណើរការរូបភាពភាគីទីបីដែលស្នើ mount របស់ host។"],
    lim: GEN(
      "Only the paths you paste are judged; a mount that points to a symlink to a sensitive directory is not seen.",
      "វិនិច្ឆ័យតែផ្លូវដែលអ្នកបិទភ្ជាប់៖ mount ដែលចង្អុលទៅ symlink នៃថតរសើបមិនត្រូវបានឃើញទេ។",
    ),
    s: [
      { input: "docker run -v /:/host -v /etc:/cfg:ro -v ./data:/data -v /var/run/docker.sock:/var/run/docker.sock img" },
      { input: "services:\n  a:\n    volumes:\n      - /proc:/hostproc\n      - C:\\Windows:/win:ro\n      - appdata:/data" },
    ],
    rel: ["docker-socket-exposure-detector", "docker-mount-configuration-validator", "docker-read-only-mount-generator"],
    refs: ["bind-mounts", "engine-security"],
    run: (_o, text) => {
      const ms = mountsFrom(text);
      const rows = ms.map((m) => ({ ...m, risk: mountRisk(m.source, m.ro) })).filter((m) => m.risk);
      return {
        mountsRead: ms.length,
        risky: rows.length,
        results: rows.slice(0, 1000).map((m) => ({
          line: m.line,
          source: clip(m.source, 60),
          target: clip(m.target, 60),
          readOnly: m.ro,
          level: m.risk!.level,
          why: m.risk!.why,
        })),
        advice: "Mount the narrowest path, read-only (:ro) and never the Docker socket or host root.",
      };
    },
  }),

  "docker-host-namespace-configuration-analyzer": mk({
    kh: "កម្មវិធីវិភាគការកំណត់ host namespace របស់ Docker",
    ov: [
      "Checks which namespaces are shared with the host (network, PID, IPC, UTS, user, cgroup) in run flags, Compose keys or inspect JSON and explains what each one exposes.",
      "ពិនិត្យថា namespace ណាចែករំលែកជាមួយ host (network, PID, IPC, UTS, user, cgroup) ក្នុងទង់ run, key Compose ឬ JSON inspect ហើយពន្យល់ពីអ្វីដែលនីមួយៗបង្ហាញ។",
    ],
    use: [
      "Use it to confirm a container is isolated before you give it sensitive data.",
      "ប្រើវាដើម្បីបញ្ជាក់ថា container ត្រូវបានញែក មុនផ្តល់ទិន្នន័យរសើបដល់វា។",
    ],
    lim: GEN(
      "Reads settings that are written in the pasted text; unspecified means the Docker default (private namespaces).",
      "អានការកំណត់ដែលសរសេរក្នុងអត្ថបទដែលបិទភ្ជាប់៖ មិនបានបញ្ជាក់មានន័យថាលំនាំដើម Docker (namespace ឯកជន)។",
    ),
    s: [
      { input: "docker run --pid=host --network host --ipc private --uts host app" },
      { input: "services:\n  a:\n    pid: host\n    userns_mode: host\n    cgroup: host" },
    ],
    rel: [
      "docker-privileged-container-detector",
      "docker-user-namespace-configuration-generator",
      "docker-host-network-configuration-generator",
    ],
    refs: ["engine-security", "networking"],
    run: (_o, text) => {
      const t = scanInput(text);
      const defs: [string, RegExp, string][] = [
        [
          "network",
          /--(?:network|net)[= ]+["']?host\b|network_mode:\s*["']?host|"NetworkMode":\s*"host"/i,
          "no network isolation; can reach host-only services",
        ],
        ["pid", /--pid[= ]+["']?host\b|\bpid:\s*["']?host\b|"PidMode":\s*"host"/i, "sees and can signal all host processes"],
        ["ipc", /--ipc[= ]+["']?host\b|\bipc:\s*["']?host\b|"IpcMode":\s*"host"/i, "shared memory segments with the host"],
        ["uts", /--uts[= ]+["']?host\b|\buts:\s*["']?host\b|"UTSMode":\s*"host"/i, "can change the host name"],
        [
          "user",
          /--userns[= ]+["']?host\b|userns_mode:\s*["']?host|"UsernsMode":\s*"host"/i,
          "no user namespace remapping (root in the container is root on the host)",
        ],
        ["cgroup", /--cgroupns[= ]+["']?host\b|\bcgroup:\s*["']?host\b|"CgroupnsMode":\s*"host"/i, "sees the host cgroup tree"],
      ];
      const rows = defs.map(([ns, re, why]) => ({
        namespace: ns,
        sharedWithHost: re.test(t),
        exposure: re.test(t) ? why : "private (default)",
      }));
      return { sharedCount: rows.filter((r) => r.sharedWithHost).length, namespaces: rows };
    },
  }),

  ...securityMoreTools,
  ...securityGenTools,
};

export type { Rule };
