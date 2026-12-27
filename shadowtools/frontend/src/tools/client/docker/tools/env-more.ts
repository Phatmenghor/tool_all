/* Docker Tools: secrets, configs, daemon.json and engine configuration generators (agent B). */
import {
  O,
  arr,
  bo,
  block,
  clip,
  cmt,
  dockerName,
  fail,
  head,
  isObj,
  join,
  line,
  lim,
  listOpt,
  mk,
  nu,
  obj,
  out,
  parseBytes,
  parseJson,
  plain,
  readLines,
  se,
  shellOf,
  str,
  ta,
  tx,
  warn,
  yq,
  type DockerTool,
  type Json,
} from "../core/b-kit";
import { DAEMON_KEYS, DAEMON_REMOVED, LOG_DRIVERS } from "../core/b-daemon";
import { checkLogOpts, composeLogging, daemonJson, runLine } from "../core/b-logging";

const D_REFS = ["engine-security", "cli-reference"];
const OSES = ["linux", "windows", "desktop"] as const;
const OSOPT = se(
  "os",
  [...OSES],
  "linux",
  "Where the Docker Engine runs: Linux host, Windows host (containers) or Docker Desktop.",
  "កន្លែងដែល Docker Engine ដំណើរការ៖ host Linux, host Windows (container) ឬ Docker Desktop។",
);
const where = (os: string): string =>
  os === "windows"
    ? "Windows: C:\\ProgramData\\docker\\config\\daemon.json, then: Restart-Service docker"
    : os === "desktop"
      ? "Docker Desktop: Settings, Docker Engine (edit the JSON there), then Apply & restart. The file ~/.docker/daemon.json is not used by Desktop."
      : "Linux: /etc/docker/daemon.json (or ~/.config/docker/daemon.json for rootless), then: sudo systemctl restart docker";

/** Checks a parsed daemon.json; returns findings as "level code: text". */
export function checkDaemon(j: Json): string[] {
  const f: string[] = [];
  for (const [k, v] of Object.entries(j)) {
    if (DAEMON_REMOVED[k]) {
      f.push(`error removedKey ${k}: ${DAEMON_REMOVED[k]}`);
      continue;
    }
    const t = DAEMON_KEYS[k];
    if (!t) {
      f.push(`warning unknownKey ${k}: not a documented daemon.json option (dockerd refuses unknown keys)`);
      continue;
    }
    const ok = t === "array" ? Array.isArray(v) : t === "object" ? isObj(v) : typeof v === t;
    if (!ok) f.push(`error wrongType ${k}: expected ${t}`);
  }
  const lo = obj(j["log-opts"]);
  for (const [k, v] of Object.entries(lo))
    if (typeof v !== "string") f.push(`error logOptNotString log-opts.${k}: values must be strings ("${k}": "${String(v)}")`);
  const ld = str(j["log-driver"]);
  if (ld && !(LOG_DRIVERS as readonly string[]).includes(ld))
    f.push(`warning logDriver ${ld}: not a built-in driver (a plugin must be installed)`);
  if ((ld === "json-file" || !ld) && !lo["max-size"]) f.push("warning noLogRotation: json-file without max-size grows without limit");
  const lvl = j["log-level"];
  if (typeof lvl === "string" && !["debug", "info", "warn", "error", "fatal"].includes(lvl))
    f.push(`error logLevel: ${clip(lvl, 20)} is not debug, info, warn, error or fatal`);
  const hosts = arr(j.hosts).map((h) => str(h));
  if (hosts.length)
    f.push(
      "info hostsKey: 'hosts' in daemon.json conflicts with -H in the systemd unit (fd://): use a drop-in that clears ExecStart flags or remove one",
    );
  for (const h of hosts)
    if (/^tcp:\/\//.test(h) && !(j.tls === true || j.tlsverify === true))
      f.push(`error tcpWithoutTls ${clip(h, 40)}: a TCP API socket without TLS gives root access to anyone who reaches it`);
  if (j.tls === true && j.tlsverify !== true) f.push("warning tlsNoVerify: tls encrypts but does not authenticate clients: set tlsverify");
  if (j.tlsverify === true && !(j.tlscacert && j.tlscert && j.tlskey))
    f.push("error tlsFiles: tlsverify needs tlscacert, tlscert and tlskey");
  const ins = arr(j["insecure-registries"]).map((x) => str(x));
  if (ins.length)
    f.push(
      `warning insecureRegistries ${clip(ins.join(","), 60)}: traffic to these registries is not verified; use a CA-signed or locally trusted certificate instead`,
    );
  if (j["userland-proxy"] === undefined) f.push('info userlandProxy: consider "userland-proxy": false (hairpin NAT) on Linux');
  if (j["live-restore"] === undefined)
    f.push('info liveRestore: "live-restore": true keeps containers running while the daemon restarts (not with Swarm)');
  if (j["no-new-privileges"] === undefined) f.push('info noNewPrivileges: "no-new-privileges": true makes it the default for containers');
  if (j.experimental === true) f.push("warning experimental: experimental features are on");
  if (j.debug === true) f.push("info debug: debug logging is on");
  if (j.icc === true || j.icc === undefined)
    f.push('info icc: containers on the default bridge can talk to each other; "icc": false restricts it');
  if (str(j["storage-driver"]) === "devicemapper" || str(j["storage-driver"]) === "aufs")
    f.push(`error storageDriver ${str(j["storage-driver"])}: removed from current Docker Engine`);
  return f;
}

const sev = (f: string[], l: string): number => f.filter((x) => x.startsWith(l)).length;

export const envMoreTools: Record<string, DockerTool> = {
  "docker-secrets-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ secrets របស់ Docker",
    ov: [
      "Writes Compose secrets (from a file or an environment variable), how a service reads them (/run/secrets/NAME or the _FILE convention) and the Swarm docker secret create commands. It takes secret names only, never values.",
      "សរសេរ secrets របស់ Compose (ពីឯកសារ ឬអថេរបរិស្ថាន) របៀបដែលសេវាអានវា (/run/secrets/NAME ឬអនុសញ្ញា _FILE) និងពាក្យបញ្ជា docker secret create របស់ Swarm។ វាយកតែឈ្មោះ secret មិនមែនតម្លៃទេ។",
    ],
    use: ["Use it instead of putting passwords in environment: blocks.", "ប្រើវាជំនួសឲ្យការដាក់ពាក្យសម្ងាត់ក្នុងប្លុក environment:។"],
    lim: lim(
      "gen",
      "File-based secrets are bind-mounted read-only into /run/secrets; the application must read the file (many official images support VAR_FILE). Swarm secrets are stored encrypted in the Raft log, plain Compose secrets are only files.",
      "secrets ផ្អែកលើឯកសារត្រូវបាន mount បានតែអានចូល /run/secrets៖ កម្មវិធីត្រូវអានឯកសារ (រូបភាពផ្លូវការជាច្រើនគាំទ្រ VAR_FILE)។ Swarm secrets ត្រូវបានរក្សាទុកដោយអ៊ិនគ្រីបក្នុង Raft log ឯ Compose secrets ធម្មតាគ្រាន់តែជាឯកសារ។",
    ),
    sensitive: true,
    opts: [
      tx("service", "app", "Service that uses the secrets.", "សេវាដែលប្រើ secrets។"),
      se("source", ["file", "environment"], "file", "Where Compose reads each secret from.", "កន្លែងដែល Compose អាន secret នីមួយៗ។"),
      bo("swarm", false, "Also write docker secret create commands for Swarm.", "សរសេរពាក្យបញ្ជា docker secret create សម្រាប់ Swarm ផងដែរ។"),
      O.shell,
    ],
    s: [
      { input: "db_password\napi_key" },
      { input: "db_password", source: "environment", swarm: true, service: "db", shell: "powershell" },
    ],
    rel: ["docker-configs-generator", "docker-hardcoded-secret-detector", "docker-environment-variable-masking-tool"],
    refs: ["compose-secrets", "swarm-secrets"],
    run: (o, text) => {
      const shell = shellOf(o);
      const svc = dockerName("service", o.str("service", "app") ?? "");
      const names = readLines(text, { keepComments: false })
        .slice(0, 100)
        .map((n) => dockerName("secret", n));
      const src = o.choice("source", ["file", "environment"] as const, "file");
      const secrets = names
        .map((n) => `  ${yq(n)}:\n    ${src === "file" ? `file: ./secrets/${n}.txt` : `environment: ${n.toUpperCase()}`}`)
        .join("\n");
      return out(
        join(
          cmt("Compose Specification:"),
          `services:\n  ${yq(svc)}:\n    image: your-image:tag\n    secrets:\n${names.map((n) => `      - ${yq(n)}`).join("\n")}\n    environment:\n${names.map((n) => `      ${n.toUpperCase()}_FILE: /run/secrets/${n}`).join("\n")}\nsecrets:\n${secrets}`,
          src === "file"
            ? cmt(
                "Create the files yourself, outside git, with restrictive permissions:",
                ...names.map((n) =>
                  shell === "bash"
                    ? `install -m 600 /dev/null secrets/${n}.txt   # then edit it`
                    : `New-Item secrets/${n}.txt -ItemType File   # then edit it`,
                ),
                "Add secrets/ to .gitignore.",
              )
            : cmt(
                "The variables " +
                  names.map((n) => n.toUpperCase()).join(", ") +
                  " must exist in the shell that runs 'docker compose up' (not written to disk by Compose).",
              ),
          o.bool("swarm", false)
            ? cmt(
                "Swarm: the value is read from stdin, never typed on the command line:",
                ...names.map((n) =>
                  shell === "bash"
                    ? `read -rsp '${n}: ' V; printf %s "$V" | docker secret create ${n} - ; unset V`
                    : `Read-Host -MaskInput '${n}' | docker secret create ${n} -   # PowerShell 7.1+`,
                ),
              )
            : "",
          cmt("Read-only check: docker exec CONTAINER ls -l /run/secrets"),
        ),
        "secrets.compose.txt",
      );
    },
  }),

  "docker-configs-generator": mk({
    kh: "កម្មវិធីបង្កើត configs របស់ Docker",
    ov: [
      "Writes Compose configs (from a file or inline content), the service mount with target path and mode, and the Swarm docker config create command.",
      "សរសេរ configs របស់ Compose (ពីឯកសារ ឬមាតិកាក្នុងបន្ទាត់) ការ mount សេវាជាមួយផ្លូវគោលដៅ និង mode និងពាក្យបញ្ជា docker config create របស់ Swarm។",
    ],
    use: [
      "Use it for non-secret configuration files such as nginx.conf that you do not want to bake into the image.",
      "ប្រើវាសម្រាប់ឯកសារកំណត់ដែលមិនសម្ងាត់ ដូច nginx.conf ដែលអ្នកមិនចង់ដាក់ក្នុងរូបភាព។",
    ],
    lim: lim(
      "gen",
      "Configs are not encrypted: put credentials in secrets. Lines are 'name source-file target-path'.",
      "configs មិនត្រូវបានអ៊ិនគ្រីបទេ៖ ដាក់ព័ត៌មានសម្ងាត់ក្នុង secrets។ បន្ទាត់គឺ 'name source-file target-path'។",
    ),
    opts: [
      tx("service", "web", "Service that mounts the configs.", "សេវាដែល mount configs។"),
      tx("mode", "0444", "File mode inside the container.", "mode ឯកសារក្នុង container។"),
      O.shell,
    ],
    s: [
      { input: "nginx_conf ./nginx.conf /etc/nginx/nginx.conf" },
      {
        input: "app_cfg ./app.yaml /etc/app/app.yaml\nlogging ./log.json /etc/app/log.json",
        service: "api",
        mode: "0440",
        shell: "powershell",
      },
    ],
    rel: ["docker-secrets-configuration-generator", "docker-bind-mount-generator", "docker-persistent-storage-configuration-generator"],
    refs: ["compose-file", "swarm-secrets"],
    run: (o, text) => {
      const shell = shellOf(o);
      const svc = dockerName("service", o.str("service", "web") ?? "");
      const mode = plain("mode", o.str("mode", "0444") ?? "");
      if (!/^0?[0-7]{3,4}$/.test(mode)) fail("bBadValue", { name: "mode", detail: "octal such as 0444" });
      const rows = readLines(text, { keepComments: false })
        .slice(0, 100)
        .map((l) => {
          const [n, f, t] = l.split(/\s+/);
          dockerName("config", n ?? "");
          if (!f || !t || !t.startsWith("/")) fail("bBadValue", { name: "line", detail: `${clip(l, 50)}: name source target expected` });
          return { n, f, t };
        });
      return out(
        join(
          cmt("Compose Specification:"),
          `services:\n  ${yq(svc)}:\n    image: your-image:tag\n    configs:\n${rows.map((r) => `      - source: ${yq(r.n)}\n        target: ${yq(r.t)}\n        mode: 0${mode.replace(/^0/, "")}`).join("\n")}\nconfigs:\n${rows.map((r) => `  ${yq(r.n)}:\n    file: ${yq(r.f)}`).join("\n")}`,
          cmt("Swarm (stores the file in the cluster):"),
          ...rows.map((r) => line(shell, "docker", "config", "create", r.n, r.f)),
          cmt("Read-only check: docker config ls; docker config inspect --pretty NAME"),
        ),
        "configs.compose.txt",
      );
    },
  }),

  "docker-daemon-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ daemon.json របស់ Docker",
    ov: [
      "Builds a daemon.json from options (log rotation, data-root, DNS, mirrors, live-restore, address pools, cgroup driver, userland proxy) and checks it, with the file path and restart command for your OS.",
      "បង្កើត daemon.json ពីជម្រើស (ការបង្វិល log, data-root, DNS, mirror, live-restore, address pool, cgroup driver, userland proxy) ហើយពិនិត្យវា ជាមួយផ្លូវឯកសារ និងពាក្យបញ្ជាចាប់ផ្តើមឡើងវិញសម្រាប់ OS របស់អ្នក។",
    ],
    use: ["Use it for a safe starting daemon.json on a new server.", "ប្រើវាសម្រាប់ daemon.json ចាប់ផ្តើមសុវត្ថិភាពលើម៉ាស៊ីនបម្រើថ្មី។"],
    lim: lim(
      "gen",
      "Restarting the daemon stops containers unless live-restore is on. A syntax error in daemon.json prevents the daemon from starting: keep a copy of the old file.",
      "ការចាប់ផ្តើម daemon ឡើងវិញបញ្ឈប់ container លុះត្រាតែបើក live-restore។ កំហុសវាក្យសម្ព័ន្ធក្នុង daemon.json រារាំង daemon មិនឲ្យចាប់ផ្តើម៖ រក្សាច្បាប់ចម្លងនៃឯកសារចាស់។",
    ),
    input: false,
    opts: [
      OSOPT,
      se("logDriver", ["json-file", "local"], "json-file", "Log driver.", "Log driver។"),
      tx("maxSize", "10m", "Log max-size.", "max-size របស់ log។"),
      nu("maxFile", 3, 1, 1000, "Log max-file.", "max-file របស់ log។"),
      tx("dataRoot", "", "data-root (empty = default).", "data-root (ទទេ = លំនាំដើម)។"),
      tx("dns", "", "DNS servers, comma separated.", "ម៉ាស៊ីនបម្រើ DNS ផ្តាច់ដោយក្បៀស។"),
      bo("liveRestore", true, "Keep containers running while the daemon restarts.", "រក្សា container ឲ្យដំណើរការពេល daemon ចាប់ផ្តើមឡើងវិញ។"),
      bo("userlandProxyOff", false, "Disable the userland proxy (Linux).", "បិទ userland proxy (Linux)។"),
      bo("noNewPrivileges", false, "Containers get no-new-privileges by default.", "container ទទួលបាន no-new-privileges តាមលំនាំដើម។"),
      tx(
        "poolBase",
        "",
        "Default address pool base, e.g. 10.200.0.0/16 (empty = default).",
        "មូលដ្ឋាន address pool លំនាំដើម ឧ. 10.200.0.0/16 (ទទេ = លំនាំដើម)។",
      ),
      nu("poolSize", 24, 8, 30, "Subnet size cut from the pool.", "ទំហំ subnet ដែលកាត់ពី pool។"),
      bo(
        "systemdCgroup",
        false,
        "Use the systemd cgroup driver (Linux with systemd).",
        "ប្រើ cgroup driver របស់ systemd (Linux ជាមួយ systemd)។",
      ),
    ],
    s: [
      { os: "linux" },
      {
        os: "linux",
        logDriver: "local",
        maxSize: "20m",
        maxFile: 5,
        dataRoot: "/mnt/docker",
        dns: "10.0.0.2,1.1.1.1",
        noNewPrivileges: true,
        userlandProxyOff: true,
        poolBase: "10.200.0.0/16",
        poolSize: 24,
        systemdCgroup: true,
      },
    ],
    rel: ["docker-daemon-json-validator", "docker-daemon-configuration-analyzer", "docker-log-rotation-configuration-generator"],
    refs: D_REFS,
    run: (o) => {
      const os = o.choice("os", OSES, "linux");
      const j: Json = {};
      const lo: Record<string, string> = {
        "max-size": plain("maxSize", o.str("maxSize", "10m") ?? ""),
        "max-file": String(o.int("maxFile", 3, 1, 1000)),
      };
      if (parseBytes(lo["max-size"]) === null) fail("bBadValue", { name: "maxSize", detail: "like 10m or 1g" });
      j["log-driver"] = o.str("logDriver", "json-file");
      j["log-opts"] = lo;
      const dr = (o.str("dataRoot", "") ?? "").trim();
      if (dr) {
        if (!dr.startsWith("/") && !/^[A-Za-z]:[\\/]/.test(dr)) fail("bBadValue", { name: "dataRoot", detail: "absolute path" });
        j["data-root"] = dr;
      }
      const dns = listOpt(o, "dns");
      if (dns.length) j.dns = dns;
      if (o.bool("liveRestore", true) && os !== "desktop") j["live-restore"] = true;
      if (o.bool("userlandProxyOff", false)) j["userland-proxy"] = false;
      if (o.bool("noNewPrivileges", false)) j["no-new-privileges"] = true;
      const pb = (o.str("poolBase", "") ?? "").trim();
      if (pb) {
        if (!/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(pb)) fail("bBadValue", { name: "poolBase", detail: "IPv4 CIDR" });
        j["default-address-pools"] = [{ base: pb, size: o.int("poolSize", 24, 8, 30) }];
      }
      if (o.bool("systemdCgroup", false) && os === "linux") j["exec-opts"] = ["native.cgroupdriver=systemd"];
      const f = checkDaemon(j).filter((x) => x.startsWith("error"));
      return out(
        join(
          cmt("daemon.json (strict JSON: no comments allowed in the real file)"),
          JSON.stringify(j, null, 2),
          cmt(
            where(os),
            "Back up the old file first; validate with the daemon.json validator.",
            ...(f.length ? f : ["Checked: no errors."]),
          ),
        ),
        "daemon.json",
        {},
        "application/json",
      );
    },
  }),

  "docker-daemon-json-editor": mk({
    kh: "កម្មវិធីកែសម្រួល daemon.json របស់ Docker",
    ov: [
      "Edits an existing daemon.json: set keys (key=JSON value) and remove keys, and returns tidy JSON plus the check results.",
      "កែ daemon.json ដែលមានស្រាប់៖ កំណត់ key (key=តម្លៃ JSON) និងលុប key ហើយបញ្ជូនមក JSON ស្អាតជាមួយលទ្ធផលពិនិត្យ។",
    ],
    use: [
      "Use it to change one option without hand-editing and breaking the JSON.",
      "ប្រើវាដើម្បីផ្លាស់ប្តូរជម្រើសមួយ ដោយមិនកែដោយដៃ ហើយធ្វើឲ្យ JSON ខូច។",
    ],
    lim: lim(
      "gen",
      'Values are parsed as JSON when possible (true, 3, ["a"]), otherwise kept as text. The daemon still needs a restart.',
      'តម្លៃត្រូវបានញែកជា JSON ពេលអាច (true, 3, ["a"]) បើមិនអាចត្រូវបានរក្សាជាអត្ថបទ។ daemon នៅតែត្រូវការចាប់ផ្តើមឡើងវិញ។',
    ),
    opts: [
      ta("set", "key=value lines (value is JSON when it parses).", "បន្ទាត់ key=value (តម្លៃជា JSON ពេលញែកបាន)។"),
      ta("unset", "Keys to remove, one per line.", "key ដែលត្រូវលុប មួយក្នុងមួយបន្ទាត់។"),
    ],
    s: [
      { input: '{"log-driver":"json-file"}', set: 'log-opts={"max-size":"10m","max-file":"3"}\nlive-restore=true' },
      { input: '{"debug":true,"experimental":true}', unset: "debug\nexperimental", set: 'dns=["1.1.1.1"]' },
    ],
    rel: ["docker-daemon-json-validator", "docker-daemon-configuration-generator", "docker-daemon-configuration-analyzer"],
    refs: D_REFS,
    run: (o, t) => {
      const j = obj(parseJson(t));
      for (const k of listOpt(o, "unset")) delete j[k];
      for (const l of (o.str("set", "") ?? "").split(/\r?\n/).filter((x) => x.trim())) {
        const i = l.indexOf("=");
        if (i < 1) fail("bBadValue", { name: "set", detail: "key=value expected" });
        const k = l.slice(0, i).trim();
        const raw = l.slice(i + 1).trim();
        if (k === "__proto__" || k === "constructor") fail("bBadValue", { name: "set", detail: "reserved key" });
        let v: unknown = raw;
        try {
          v = JSON.parse(raw);
        } catch {
          v = raw;
        }
        j[k] = v;
      }
      const f = checkDaemon(j);
      return out(join(JSON.stringify(j, null, 2), cmt("Findings:", ...(f.length ? f : ["none"]))), "daemon.json", {}, "application/json");
    },
  }),

  "docker-daemon-json-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ daemon.json របស់ Docker",
    ov: [
      "Validates daemon.json: strict JSON, unknown and removed keys, value types (log-opts must be strings), TLS pairs, hosts conflicts and risky settings.",
      "ផ្ទៀងផ្ទាត់ daemon.json៖ JSON តឹងរឹង key មិនស្គាល់ និងត្រូវបានលុប ប្រភេទតម្លៃ (log-opts ត្រូវតែជាខ្សែអក្សរ) គូ TLS ជម្លោះ hosts និងការកំណត់ប្រថុយប្រថាន។",
    ],
    use: [
      "Use it before restarting dockerd: a bad daemon.json makes the daemon refuse to start.",
      "ប្រើវាមុនចាប់ផ្តើម dockerd ឡើងវិញ៖ daemon.json ខុសធ្វើឲ្យ daemon បដិសេធចាប់ផ្តើម។",
    ],
    lim: lim(
      "ana",
      "The key list follows the documented options of current Docker Engine releases; a key from a very new or very old version may be reported as unknown. The daemon is the final judge (dockerd --validate).",
      "បញ្ជី key តាមជម្រើសឯកសាររបស់ Docker Engine ថ្មីៗ៖ key ពីកំណែថ្មីខ្លាំង ឬចាស់ខ្លាំងអាចត្រូវបានរាយការណ៍ថាមិនស្គាល់។ daemon ជាអ្នកកាត់សេចក្តីចុងក្រោយ (dockerd --validate)។",
    ),
    sensitive: true,
    s: [
      { input: '{"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"},"live-restore":true}' },
      {
        input:
          '{"graph":"/data","log-opts":{"max-file":3},"hosts":["tcp://0.0.0.0:2375"],"foo":1,"insecure-registries":["reg.local:5000"]}',
      },
    ],
    rel: ["docker-daemon-configuration-analyzer", "docker-daemon-json-editor", "docker-tls-configuration-generator"],
    refs: D_REFS,
    run: (_o, t) => {
      const j = obj(parseJson(t));
      const f = checkDaemon(j);
      return {
        valid: sev(f, "error") === 0,
        errors: sev(f, "error"),
        warnings: sev(f, "warning"),
        keys: Object.keys(j).length,
        findings: f.length ? f : ["ok"],
      };
    },
  }),

  "docker-daemon-configuration-analyzer": mk({
    kh: "កម្មវិធីវិភាគការកំណត់ daemon របស់ Docker",
    ov: [
      "Reviews a daemon.json for operations and security: log rotation, live-restore, TLS on the API socket, insecure registries, default no-new-privileges, storage and network defaults.",
      "ពិនិត្យ daemon.json សម្រាប់ប្រតិបត្តិការ និងសុវត្ថិភាព៖ ការបង្វិល log live-restore TLS លើ API socket registry មិនសុវត្ថិភាព no-new-privileges លំនាំដើម storage និងលំនាំដើមបណ្តាញ។",
    ],
    use: ["Use it as a quick review of a server's Docker settings.", "ប្រើវាជាការពិនិត្យរហ័សនៃការកំណត់ Docker របស់ម៉ាស៊ីនបម្រើ។"],
    lim: lim(
      "sec",
      "It judges the file only; command-line flags in the systemd unit or Docker Desktop settings may override it.",
      "វាវិនិច្ឆ័យតែឯកសារប៉ុណ្ណោះ៖ ទង់ command-line ក្នុង systemd unit ឬការកំណត់ Docker Desktop អាចជំនួសវា។",
    ),
    sensitive: true,
    s: [
      { input: '{"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"},"live-restore":true,"no-new-privileges":true}' },
      { input: '{"hosts":["unix:///var/run/docker.sock","tcp://0.0.0.0:2375"],"icc":true,"experimental":true}' },
    ],
    rel: ["docker-daemon-json-validator", "docker-security-configuration-analyzer", "docker-security-hardening-checklist-generator"],
    refs: D_REFS,
    run: (_o, t) => {
      const j = obj(parseJson(t));
      const f = checkDaemon(j);
      const score = Math.max(0, 100 - sev(f, "error") * 25 - sev(f, "warning") * 10 - sev(f, "info") * 2);
      return {
        scoreOutOf100: score,
        scoreNote: "a rough count of findings, not a certification",
        errors: sev(f, "error"),
        warnings: sev(f, "warning"),
        infos: sev(f, "info"),
        findings: f.length ? f : ["ok"],
      };
    },
  }),

  "docker-registry-mirror-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ registry mirror របស់ Docker",
    ov: [
      "Writes registry-mirrors for daemon.json and the matching BuildKit buildkitd.toml section. HTTPS mirrors only.",
      "សរសេរ registry-mirrors សម្រាប់ daemon.json និងផ្នែក buildkitd.toml របស់ BuildKit ត្រូវគ្នា។ mirror HTTPS តែប៉ុណ្ណោះ។",
    ],
    use: [
      "Use it to pull Docker Hub images through a local cache and avoid rate limits.",
      "ប្រើវាដើម្បីទាញរូបភាព Docker Hub តាមឃ្លាំងសម្ងាត់ក្នុងស្រុក និងជៀសវាងដែនកំណត់អត្រា។",
    ],
    lim: lim(
      "gen",
      "registry-mirrors apply to Docker Hub only. An http:// mirror is refused here; add the CA of a private mirror to the host trust store instead of using insecure-registries.",
      "registry-mirrors អនុវត្តតែ Docker Hub ប៉ុណ្ណោះ។ mirror http:// ត្រូវបានបដិសេធនៅទីនេះ៖ បន្ថែម CA របស់ mirror ឯកជនទៅកន្លែងទុកចិត្ត host ជំនួសឲ្យ insecure-registries។",
    ),
    input: false,
    opts: [
      ta("mirrors", "Mirror URLs, one per line (https://...).", "URL mirror មួយក្នុងមួយបន្ទាត់ (https://...)។", "https://mirror.example.com"),
      OSOPT,
    ],
    s: [
      { mirrors: "https://mirror.example.com" },
      { mirrors: "https://mirror1.example.com\nhttps://mirror2.example.com:5000", os: "desktop" },
    ],
    rel: [
      "docker-registry-security-configuration-analyzer",
      "docker-daemon-configuration-generator",
      "docker-proxy-configuration-generator",
    ],
    refs: D_REFS,
    run: (o) => {
      const ms = listOpt(o, "mirrors");
      if (ms.length === 0) fail("emptyInput", { name: "mirrors" });
      for (const m of ms)
        if (!/^https:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[^\s]*)?$/.test(m))
          fail("bBadValue", { name: "mirrors", detail: `${clip(m, 40)}: an https:// URL without credentials is required` });
      const toml = `[registry."docker.io"]\n  mirrors = [${ms.map((m) => JSON.stringify(m.replace(/^https:\/\//, ""))).join(", ")}]`;
      return out(
        join(
          cmt("daemon.json"),
          JSON.stringify({ "registry-mirrors": ms }, null, 2),
          cmt("BuildKit builder config (buildkitd.toml):"),
          toml,
          cmt(where(o.choice("os", OSES, "linux")), "Verify: docker info --format '{{.RegistryConfig.Mirrors}}'"),
        ),
        "registry-mirrors.txt",
      );
    },
  }),

  "docker-proxy-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ proxy របស់ Docker",
    ov: [
      "Writes the three places a proxy is configured: the daemon (daemon.json proxies and a systemd drop-in), container defaults (~/.docker/config.json) and build arguments. A password in a proxy URL is masked in the output.",
      "សរសេរបីកន្លែងដែល proxy ត្រូវបានកំណត់៖ daemon (proxies ក្នុង daemon.json និង systemd drop-in) លំនាំដើមរបស់ container (~/.docker/config.json) និង build argument។ ពាក្យសម្ងាត់ក្នុង URL proxy ត្រូវបានបិទបាំងក្នុងលទ្ធផល។",
    ],
    use: ["Use it behind a corporate proxy when image pulls or builds time out.", "ប្រើវានៅក្រោយ proxy ក្រុមហ៊ុន ពេលការទាញរូបភាព ឬ build អស់ពេល។"],
    lim: lim(
      "gen",
      "Credentials in a proxy URL end up in config files: prefer a proxy that authenticates by IP or a credential helper. TLS inspection proxies need their CA installed; never turn verification off.",
      "ព័ត៌មានសម្ងាត់ក្នុង URL proxy ទៅដល់ឯកសារកំណត់៖ ពេញចិត្ត proxy ដែលផ្ទៀងផ្ទាត់តាម IP ។ proxy ដែលត្រួតពិនិត្យ TLS ត្រូវការ CA របស់វាត្រូវបានដំឡើង៖ កុំបិទការផ្ទៀងផ្ទាត់។",
      true,
    ),
    input: false,
    sensitive: true,
    opts: [
      tx("http", "http://proxy.example.com:3128", "HTTP proxy URL.", "URL proxy HTTP។"),
      tx("https", "", "HTTPS proxy URL (empty = same as HTTP).", "URL proxy HTTPS (ទទេ = ដូច HTTP)។"),
      tx("noProxy", "localhost,127.0.0.0/8,.internal", "No-proxy list.", "បញ្ជី no-proxy។"),
    ],
    s: [
      { http: "http://proxy.example.com:3128" },
      { http: "http://user:hunter2@proxy.corp:8080", https: "http://user:hunter2@proxy.corp:8080", noProxy: "localhost,10.0.0.0/8" },
    ],
    rel: ["docker-registry-mirror-configuration-generator", "docker-daemon-configuration-generator", "docker-network-troubleshooting-tool"],
    refs: D_REFS,
    run: (o) => {
      const clean = (name: string, v: string): string => {
        const s = plain(name, v);
        if (!s) return s;
        if (!/^https?:\/\/[^\s/]+(:\d+)?\/?$/.test(s) && !/^https?:\/\/[^\s@/]+@[^\s/]+(:\d+)?\/?$/.test(s))
          fail("bBadValue", { name, detail: "http(s)://host:port expected" });
        return s.replace(/^(https?:\/\/[^:/@\s]+):[^@\s]*@/, "$1:***@");
      };
      const http = clean("http", o.str("http", "") ?? "");
      if (!http) fail("emptyInput", { name: "http" });
      const https = clean("https", o.str("https", "") ?? "") || http;
      const no = plain("noProxy", o.str("noProxy", "") ?? "");
      return out(
        join(
          warn("Passwords in proxy URLs are shown as *** here; put the real value in yourself or use a credential-free proxy."),
          cmt("1. Docker Engine 23+, daemon.json:"),
          JSON.stringify({ proxies: { "http-proxy": http, "https-proxy": https, "no-proxy": no } }, null, 2),
          cmt("   or a systemd drop-in /etc/systemd/system/docker.service.d/http-proxy.conf:"),
          `[Service]\nEnvironment="HTTP_PROXY=${http}"\nEnvironment="HTTPS_PROXY=${https}"\nEnvironment="NO_PROXY=${no}"`,
          cmt("   then: sudo systemctl daemon-reload && sudo systemctl restart docker", "   Verify: docker info | grep -i proxy"),
          cmt("2. Containers started by this user (~/.docker/config.json):"),
          JSON.stringify({ proxies: { default: { httpProxy: http, httpsProxy: https, noProxy: no } } }, null, 2),
          cmt(
            "3. A single build:",
            `   docker build --build-arg HTTP_PROXY=${http} --build-arg HTTPS_PROXY=${https} --build-arg NO_PROXY=${no} .`,
            "Docker Desktop: Settings, Resources, Proxies.",
          ),
        ),
        "proxy.txt",
      );
    },
  }),

  "docker-dns-configuration-builder": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ DNS ក្នុងកម្រិត daemon",
    ov: [
      "Builds the daemon-wide DNS settings (dns, dns-search, dns-opts) and explains how the host's resolver (systemd-resolved at 127.0.0.53) is handled.",
      "បង្កើតការកំណត់ DNS ទូទាំង daemon (dns, dns-search, dns-opts) ហើយពន្យល់ពីរបៀបដែល resolver របស់ host (systemd-resolved នៅ 127.0.0.53) ត្រូវបានគ្រប់គ្រង។",
    ],
    use: [
      "Use it when containers cannot resolve names on a host that uses a local stub resolver or a VPN.",
      "ប្រើវាពេល container មិនអាចដោះស្រាយឈ្មោះ លើ host ដែលប្រើ stub resolver ក្នុងស្រុក ឬ VPN។",
    ],
    lim: lim(
      "gen",
      "Per-container --dns settings override this. Containers on user-defined networks still use Docker's embedded DNS first.",
      "ការកំណត់ --dns សម្រាប់ container នីមួយៗជំនួសវា។ container លើបណ្តាញកំណត់ដោយអ្នកប្រើនៅតែប្រើ DNS បង្កប់របស់ Docker មុន។",
    ),
    input: false,
    opts: [
      OSOPT,
      tx("dns", "10.0.0.2,1.1.1.1", "DNS servers, comma separated.", "ម៉ាស៊ីនបម្រើ DNS ផ្តាច់ដោយក្បៀស។"),
      tx("search", "", "Search domains.", "search domain។"),
      tx("opts", "", "resolv.conf options (ndots:2).", "ជម្រើស resolv.conf (ndots:2)។"),
    ],
    s: [{ dns: "10.0.0.2,1.1.1.1" }, { dns: "192.168.1.1", search: "corp.example.com", opts: "ndots:2", os: "desktop" }],
    rel: ["docker-dns-configuration-generator", "docker-daemon-configuration-generator", "docker-network-troubleshooting-tool"],
    refs: ["networking", "cli-reference"],
    run: (o) => {
      const dns = listOpt(o, "dns");
      if (!dns.length) fail("emptyInput", { name: "dns" });
      for (const d of dns)
        if (!/^[0-9a-fA-F:.]+$/.test(d) || d.startsWith("127."))
          fail("bBadValue", {
            name: "dns",
            detail: `${clip(d, 30)}: a routable DNS server IP is required (127.x is not reachable from containers)`,
          });
      const j: Json = { dns };
      const s = listOpt(o, "search");
      const p = listOpt(o, "opts");
      if (s.length) j["dns-search"] = s;
      if (p.length) j["dns-opts"] = p;
      return out(
        join(
          cmt("daemon.json"),
          JSON.stringify(j, null, 2),
          cmt(
            where(o.choice("os", OSES, "linux")),
            "On a host whose /etc/resolv.conf points to 127.0.0.53 (systemd-resolved) Docker already uses /run/systemd/resolve/resolv.conf for containers: setting dns here is only needed when that file is wrong.",
            "Verify: docker run --rm busybox:1.36 cat /etc/resolv.conf",
          ),
        ),
        "dns-daemon.txt",
      );
    },
  }),

  "docker-context-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ context របស់ Docker",
    ov: [
      "Writes docker context create for an SSH or TLS remote engine, plus use, ls, inspect and export. TLS only takes file paths, never key contents.",
      "សរសេរ docker context create សម្រាប់ engine ពីចម្ងាយតាម SSH ឬ TLS ព្រមទាំង use, ls, inspect និង export។ TLS យកតែផ្លូវឯកសារ មិនមែនមាតិកាគ្រាប់ចុចទេ។",
    ],
    use: [
      "Use it to manage a remote Docker host from your own shell without exposing a plain TCP socket.",
      "ប្រើវាដើម្បីគ្រប់គ្រង host Docker ពីចម្ងាយពី shell របស់អ្នក ដោយមិនបង្ហាញ TCP socket ធម្មតា។",
    ],
    lim: lim(
      "gen",
      "SSH contexts need key-based login and the docker CLI on the remote user's PATH. A tcp:// context without TLS is refused here.",
      "context SSH ត្រូវការការចូលដោយគ្រាប់ចុច និង docker CLI ក្នុង PATH របស់អ្នកប្រើពីចម្ងាយ។ context tcp:// ដោយគ្មាន TLS ត្រូវបានបដិសេធនៅទីនេះ។",
    ),
    input: false,
    opts: [
      tx("name", "prod", "Context name.", "ឈ្មោះ context។"),
      se("kind", ["ssh", "tls"], "ssh", "Connection type.", "ប្រភេទការតភ្ជាប់។"),
      tx(
        "host",
        "deploy@server.example.com",
        "ssh: user@host (or user@host:port). tls: host:2376.",
        "ssh៖ user@host (ឬ user@host:port)។ tls៖ host:2376។",
      ),
      tx("ca", "~/.docker/prod/ca.pem", "TLS CA file path.", "ផ្លូវឯកសារ CA របស់ TLS។"),
      tx("cert", "~/.docker/prod/cert.pem", "TLS client cert path.", "ផ្លូវ cert អតិថិជន TLS។"),
      tx("key", "~/.docker/prod/key.pem", "TLS client key path.", "ផ្លូវគ្រាប់ចុចអតិថិជន TLS។"),
      O.shell,
    ],
    s: [
      { name: "prod", kind: "ssh", host: "deploy@server.example.com" },
      { name: "lab", kind: "tls", host: "10.0.0.9:2376", shell: "powershell" },
    ],
    rel: ["docker-tls-configuration-generator", "docker-tls-certificate-setup-generator", "docker-rootless-configuration-generator"],
    refs: ["cli-reference", "engine-security"],
    run: (o) => {
      const shell = shellOf(o);
      const name = dockerName("name", o.str("name", "prod") ?? "");
      const kind = o.choice("kind", ["ssh", "tls"] as const, "ssh");
      const host = plain("host", o.str("host", "") ?? "");
      let spec: string;
      if (kind === "ssh") {
        if (!/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+(:\d{1,5})?$/.test(host)) fail("bBadValue", { name: "host", detail: "user@host expected" });
        spec = `host=ssh://${host}`;
      } else {
        if (!/^[A-Za-z0-9.-]+:\d{1,5}$/.test(host)) fail("bBadValue", { name: "host", detail: "host:port expected" });
        const ca = plain("ca", o.str("ca", "") ?? "");
        const cert = plain("cert", o.str("cert", "") ?? "");
        const key = plain("key", o.str("key", "") ?? "");
        if (/[,]/.test(ca + cert + key) || !ca || !cert || !key)
          fail("bBadValue", { name: "tls files", detail: "three paths without commas" });
        spec = `host=tcp://${host},ca=${ca},cert=${cert},key=${key}`;
      }
      return out(
        join(
          head(shell, `Docker context ${name}`, "Linux, macOS, Windows"),
          line(shell, "docker", "context", "ls"),
          line(shell, "docker", "context", "create", name, "--docker", spec),
          line(shell, "docker", "context", "inspect", name),
          cmt("Run one command against it without switching:"),
          line(shell, "docker", "--context", name, "ps"),
          cmt(
            "Switch: " + line(shell, "docker", "context", "use", name) + "   Back: docker context use default",
            "Share (no secrets for ssh): " + line(shell, "docker", "context", "export", name),
          ),
        ),
        "docker-context.sh",
      );
    },
  }),

  "docker-rootless-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ Docker rootless",
    ov: [
      "Writes the step-by-step rootless Docker setup for a distribution: packages, subuid/subgid, the setup tool, systemd user service, linger, DOCKER_HOST and the privileged-port workaround.",
      "សរសេរជំហានដំឡើង Docker rootless សម្រាប់ distribution៖ កញ្ចប់ subuid/subgid ឧបករណ៍ដំឡើង systemd user service linger DOCKER_HOST និងដំណោះស្រាយច្រកឯកសិទ្ធិ។",
    ],
    use: [
      "Use it to run the daemon and containers without root privileges on a Linux server.",
      "ប្រើវាដើម្បីដំណើរការ daemon និង container ដោយគ្មានសិទ្ធិ root លើម៉ាស៊ីនបម្រើ Linux។",
    ],
    lim: lim(
      "gen",
      "Linux only. Rootless has limits (no host networking features that need root, ports below 1024 need a sysctl, some storage drivers and AppArmor are unavailable). Follow the distribution notes in the Docker docs for your version.",
      "សម្រាប់តែ Linux។ rootless មានដែនកំណត់ (គ្មានមុខងារបណ្តាញ host ដែលត្រូវការ root ច្រកក្រោម 1024 ត្រូវការ sysctl storage driver និង AppArmor ខ្លះមិនមាន)។ សូមតាមកំណត់សម្គាល់ distribution ក្នុងឯកសារ Docker សម្រាប់កំណែរបស់អ្នក។",
    ),
    input: false,
    opts: [
      se("distro", ["ubuntu-debian", "fedora-rhel", "arch"], "ubuntu-debian", "Distribution family.", "គ្រួសារ distribution។"),
      bo("lowPorts", false, "Allow binding ports below 1024.", "អនុញ្ញាតការ bind ច្រកក្រោម 1024។"),
    ],
    s: [{ distro: "ubuntu-debian" }, { distro: "fedora-rhel", lowPorts: true }],
    rel: [
      "docker-rootless-security-checker",
      "docker-user-namespace-configuration-generator",
      "docker-security-hardening-checklist-generator",
    ],
    refs: ["rootless", "engine-security"],
    run: (o) => {
      const d = o.choice("distro", ["ubuntu-debian", "fedora-rhel", "arch"] as const, "ubuntu-debian");
      const pkg =
        d === "ubuntu-debian"
          ? "sudo apt-get install -y uidmap dbus-user-session"
          : d === "fedora-rhel"
            ? "sudo dnf install -y shadow-utils fuse-overlayfs iptables"
            : "sudo pacman -S --needed shadow fuse-overlayfs";
      return out(
        join(
          cmt(
            "Rootless Docker setup (Linux, run as the normal user unless 'sudo' is shown). Read each step first.",
            "Prerequisite: Docker CE packages installed (docker-ce-rootless-extras) and a kernel with user namespaces.",
          ),
          cmt("1. Packages:"),
          pkg,
          cmt("2. Read-only check: your subordinate id ranges (each needs 65536 ids):"),
          'grep "^$(whoami):" /etc/subuid /etc/subgid',
          cmt("3. If a rootful daemon is running, stop it so the sockets do not clash (this stops running containers):"),
          "sudo systemctl disable --now docker.service docker.socket",
          cmt("4. Install and start the rootless daemon:"),
          'dockerd-rootless-setuptool.sh install\nsystemctl --user enable --now docker\nsudo loginctl enable-linger "$(whoami)"',
          cmt("5. Point the CLI at it (add to ~/.bashrc):"),
          'export DOCKER_HOST="unix://$XDG_RUNTIME_DIR/docker.sock"',
          o.bool("lowPorts", false)
            ? cmt(
                "6. Ports below 1024 (system-wide change, weigh the security impact):",
                "echo 'net.ipv4.ip_unprivileged_port_start=80' | sudo tee /etc/sysctl.d/99-docker-rootless.conf && sudo sysctl --system",
              )
            : cmt("6. Ports below 1024 are not allowed; publish a high port or use a reverse proxy."),
          cmt(
            "Verify: docker info --format '{{.SecurityOptions}}'   (should contain name=rootless)",
            "Config file: ~/.config/docker/daemon.json",
          ),
        ),
        "rootless.sh",
      );
    },
  }),

  "docker-logging-driver-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ logging driver របស់ Docker",
    ov: [
      "Writes daemon.json, Compose and docker run settings for a logging driver and validates its options. Options that disable TLS verification are refused.",
      "សរសេរ daemon.json, Compose និងការកំណត់ docker run សម្រាប់ logging driver ហើយផ្ទៀងផ្ទាត់ជម្រើសរបស់វា។ ជម្រើសដែលបិទការផ្ទៀងផ្ទាត់ TLS ត្រូវបានបដិសេធ។",
    ],
    use: [
      "Use it to pick a driver (json-file, local, syslog, journald, gelf, fluentd, awslogs, splunk) and get all three forms at once.",
      "ប្រើវាដើម្បីជ្រើស driver (json-file, local, syslog, journald, gelf, fluentd, awslogs, splunk) ហើយទទួលបានទម្រង់ទាំងបីក្នុងពេលតែមួយ។",
    ],
    lim: lim(
      "gen",
      "With a remote driver (not json-file or local) 'docker logs' may not work. Tokens such as splunk-token are shown only as the text you type: prefer a daemon-level secret store.",
      "ជាមួយ driver ពីចម្ងាយ (មិនមែន json-file ឬ local) 'docker logs' ប្រហែលមិនដំណើរការ។ token ដូច splunk-token បង្ហាញតែជាអត្ថបទដែលអ្នកវាយ៖ ពេញចិត្តកន្លែងរក្សាអាថ៌កំបាំងកម្រិត daemon។",
    ),
    input: false,
    sensitive: true,
    opts: [
      se("driver", [...LOG_DRIVERS], "json-file", "Logging driver.", "Logging driver។"),
      ta("options", "Driver options, one key=value per line.", "ជម្រើស driver មួយ key=value ក្នុងមួយបន្ទាត់។", "max-size=10m\nmax-file=3"),
      tx("image", "nginx:1.27", "Image for the docker run example.", "រូបភាពសម្រាប់ឧទាហរណ៍ docker run។"),
      O.shell,
    ],
    s: [
      { driver: "json-file", options: "max-size=10m\nmax-file=3" },
      { driver: "fluentd", options: "fluentd-address=localhost:24224\ntag=docker.{{.Name}}", shell: "powershell" },
    ],
    rel: ["docker-log-rotation-configuration-generator", "docker-syslog-configuration-generator", "docker-fluentd-configuration-generator"],
    refs: ["logging"],
    run: (o) => {
      const shell = shellOf(o);
      const driver = o.str("driver", "json-file") ?? "json-file";
      const opts = checkLogOpts(driver, listOpt(o, "options"));
      return out(
        join(
          cmt("daemon.json (all log-opts values must be strings):"),
          daemonJson(driver, opts),
          cmt("Compose Specification:"),
          `services:\n  app:\n    image: ${yq(plain("image", o.str("image", "nginx:1.27") ?? ""))}\n${composeLogging(driver, opts)}`,
          cmt("docker run:"),
          runLine(shell, driver, opts, plain("image", o.str("image", "nginx:1.27") ?? "")),
          cmt("Existing containers keep their old driver until they are recreated."),
        ),
        "logging.txt",
      );
    },
  }),

  "docker-default-resource-limit-generator": mk({
    kh: "កម្មវិធីបង្កើតដែនកំណត់ធនធានលំនាំដើមរបស់ Docker",
    ov: [
      "Writes resource defaults you can really set: daemon default-ulimits and default-shm-size, a reusable Compose limits block (memory, CPUs, pids) and the docker run flags.",
      "សរសេរលំនាំដើមធនធានដែលអ្នកអាចកំណត់ពិតៗ៖ default-ulimits និង default-shm-size របស់ daemon ប្លុកដែនកំណត់ Compose ដែលប្រើឡើងវិញបាន (memory, CPUs, pids) និងទង់ docker run។",
    ],
    use: ["Use it to stop a single container from taking the whole host.", "ប្រើវាដើម្បីបញ្ឈប់ container តែមួយមិនឲ្យយក host ទាំងមូល។"],
    lim: lim(
      "gen",
      "Docker has no daemon-wide default for memory or CPU: limits are per container or per Compose service (YAML anchors share them). A memory limit without a swap limit still lets a container use swap.",
      "Docker គ្មានលំនាំដើមទូទាំង daemon សម្រាប់ memory ឬ CPU ទេ៖ ដែនកំណត់ជាក្នុងមួយ container ឬសេវា Compose (YAML anchor ចែករំលែកវា)។ ដែនកំណត់ memory ដោយគ្មានដែនកំណត់ swap នៅតែអនុញ្ញាតឲ្យ container ប្រើ swap។",
    ),
    input: false,
    opts: [
      tx("memory", "512m", "Memory limit (512m, 2g).", "ដែនកំណត់ memory (512m, 2g)។"),
      nu("cpus", 1, 0.01, 1024, "CPU limit (1.5 = one and a half cores).", "ដែនកំណត់ CPU (1.5 = មួយស្នូលកន្លះ)។"),
      nu("pids", 200, 1, 4194304, "Maximum processes per container.", "ដំណើរការអតិបរមាក្នុងមួយ container។"),
      nu("nofile", 65536, 64, 10000000, "Default open files (nofile) ulimit.", "ulimit ឯកសារបើកលំនាំដើម (nofile)។"),
      tx("shm", "64m", "default-shm-size.", "default-shm-size។"),
      O.shell,
    ],
    s: [
      { memory: "512m", cpus: 1 },
      { memory: "2g", cpus: 2.5, pids: 500, nofile: 1048576, shm: "256m", shell: "powershell" },
    ],
    rel: ["docker-resource-limit-advisor", "docker-cpu-resource-calculator", "docker-memory-resource-calculator"],
    refs: ["resource-constraints"],
    run: (o) => {
      const shell = shellOf(o);
      const mem = plain("memory", o.str("memory", "512m") ?? "");
      if (!parseBytes(mem)) fail("bBadValue", { name: "memory", detail: "like 512m or 2g" });
      const shm = plain("shm", o.str("shm", "64m") ?? "");
      if (!parseBytes(shm)) fail("bBadValue", { name: "shm", detail: "like 64m" });
      const cpus = o.num("cpus", 1, 0.01, 1024);
      const pids = o.int("pids", 200, 1, 4194304);
      const nf = o.int("nofile", 65536, 64, 10000000);
      return out(
        join(
          cmt("daemon.json (daemon-wide defaults that exist):"),
          JSON.stringify({ "default-ulimits": { nofile: { Name: "nofile", Hard: nf, Soft: nf } }, "default-shm-size": shm }, null, 2),
          cmt("Compose Specification: one block reused by every service (x- extension + anchor):"),
          `x-limits: &limits\n  mem_limit: ${yq(mem)}\n  memswap_limit: ${yq(mem)}\n  cpus: ${cpus}\n  pids_limit: ${pids}\n\nservices:\n  web:\n    image: nginx:1.27\n    <<: *limits\n  worker:\n    image: your-worker:tag\n    <<: *limits`,
          cmt("docker run:"),
          block(
            shell,
            ["docker", "run", "-d"],
            [
              ["--memory", mem],
              ["--memory-swap", mem],
              ["--cpus", String(cpus)],
              ["--pids-limit", String(pids)],
              ["--ulimit", `nofile=${nf}:${nf}`],
            ],
            ["nginx:1.27"],
          ),
          cmt("Verify: docker stats --no-stream; docker inspect --format '{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}}' NAME"),
        ),
        "resource-limits.txt",
      );
    },
  }),
};
