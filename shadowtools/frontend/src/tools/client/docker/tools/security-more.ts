/* Docker Tools: rootless check, registry configuration analyzer, SBOM viewer, scanner report analyzers and checklists (agent B). */
import { arr, bo, clip, fail, isObj, lim, mk, obj, out, parseJson, se, str, type DockerTool } from "../core/b-kit";
import { SEV_ORDER, normalizeReport, vulnSummary, type Sev, type Vuln } from "../core/b-sec";
import { isSecretKey } from "../core/b-env";

const SEC_REFS = ["engine-security", "cli-reference"];
const REPORT_LIM = (tool: string, kh: string) =>
  lim(
    "sec",
    `Only what the ${tool} report contains is analyzed; this tool does not scan, has no vulnerability database and does not know whether a finding is exploitable in your setup.`,
    `វិភាគតែអ្វីដែលរបាយការណ៍ ${tool} មាន៖ ឧបករណ៍នេះមិនស្កេន គ្មានមូលដ្ឋានទិន្នន័យភាពងាយរងគ្រោះ ហើយមិនដឹងថាលទ្ធផលអាចត្រូវបានកេងប្រវ័ញ្ចក្នុងបរិស្ថានរបស់អ្នកឬអត់ទេ។${kh}`,
  );
const SEV_OPT = se(
  "minSeverity",
  ["info", "low", "medium", "high", "critical"],
  "info",
  "Show only this severity and above.",
  "បង្ហាញតែកម្រិតនេះ និងខ្ពស់ជាងនេះ។",
);
const FIX_OPT = bo("onlyFixable", false, "Only vulnerabilities that list a fixed version.", "តែភាពងាយរងគ្រោះដែលរាយកំណែជួសជុល។");

function filtered(vulns: Vuln[], min: string, fixable: boolean): Vuln[] {
  const lim2 = SEV_ORDER.indexOf(min as Sev);
  return vulns.filter((v) => SEV_ORDER.indexOf(v.severity) <= lim2 && (!fixable || v.fixed));
}

interface Item {
  s: string;
  t: string;
  c: string;
}
const CIS: Item[] = [
  { s: "host", t: "Keep the host OS and kernel patched", c: "uname -r; apt list --upgradable / dnf check-update" },
  { s: "host", t: "Put /var/lib/docker on its own partition or volume", c: "findmnt /var/lib/docker" },
  { s: "host", t: "Only trusted users in the docker group (it equals root)", c: "getent group docker" },
  {
    s: "host",
    t: "Audit the Docker daemon, /var/lib/docker, /etc/docker and docker.service/socket with auditd",
    c: "auditctl -l | grep -i docker",
  },
  { s: "daemon", t: "Run the daemon rootless where possible", c: "docker info --format '{{.SecurityOptions}}'" },
  {
    s: "daemon",
    t: "Restrict traffic between containers on the default bridge (icc=false) or use user-defined networks",
    c: "docker network inspect bridge --format '{{json .Options}}'",
  },
  { s: "daemon", t: "Log level info; do not leave debug on", c: "docker info | grep -i debug" },
  { s: "daemon", t: "Let Docker manage iptables (do not set iptables=false)", c: "iptables -S DOCKER" },
  { s: "daemon", t: "No insecure registries", c: "docker info --format '{{.RegistryConfig.InsecureRegistryCIDRs}}'" },
  { s: "daemon", t: "Do not use the removed aufs/devicemapper storage drivers", c: "docker info --format '{{.Driver}}'" },
  { s: "daemon", t: "TLS with client certificates on any TCP API socket", c: "ss -ltnp | grep -E ':2375|:2376'" },
  { s: "daemon", t: "Set default ulimits", c: "docker info --format '{{json .DefaultUlimits}}'" },
  { s: "daemon", t: "Use user namespace remapping where it fits", c: "docker info --format '{{.SecurityOptions}}'" },
  { s: "daemon", t: "Send logs to a remote or rotated destination (max-size/max-file)", c: "docker info --format '{{.LoggingDriver}}'" },
  { s: "daemon", t: "Enable live-restore", c: "docker info --format '{{.LiveRestoreEnabled}}'" },
  {
    s: "daemon",
    t: "Keep the default seccomp profile; no experimental features in production",
    c: "docker info --format '{{.SecurityOptions}} {{.ExperimentalBuild}}'",
  },
  { s: "daemon", t: "Consider no-new-privileges as the daemon default", c: "grep no-new-privileges /etc/docker/daemon.json" },
  {
    s: "files",
    t: "docker.service and docker.socket owned by root, mode 644 or tighter",
    c: "stat -c '%U:%G %a %n' /lib/systemd/system/docker.service /lib/systemd/system/docker.socket",
  },
  {
    s: "files",
    t: "/etc/docker and daemon.json owned by root, not world-writable",
    c: "stat -c '%U:%G %a %n' /etc/docker /etc/docker/daemon.json",
  },
  { s: "files", t: "/var/run/docker.sock owned root:docker, mode 660", c: "stat -c '%U:%G %a %n' /var/run/docker.sock" },
  {
    s: "files",
    t: "TLS certificates and keys readable only by root (keys 400)",
    c: "stat -c '%U:%G %a %n' /etc/docker/certs.d/* 2>/dev/null",
  },
  {
    s: "images",
    t: "Containers run as a non-root USER",
    c: "docker ps -q | xargs docker inspect --format '{{.Name}} user={{.Config.User}}'",
  },
  { s: "images", t: "Use trusted, minimal, pinned base images", c: "docker history --no-trunc IMAGE" },
  { s: "images", t: "Scan images for vulnerabilities in CI", c: "trivy image IMAGE   (or grype / docker scout cves)" },
  { s: "images", t: "HEALTHCHECK present", c: "docker inspect --format '{{json .Config.Healthcheck}}' IMAGE" },
  {
    s: "images",
    t: "No secrets in the image or its history; prefer COPY to ADD; no 'apt-get update' on its own line",
    c: "docker history --no-trunc IMAGE | grep -iE 'password|secret|token'",
  },
  { s: "images", t: "Verify signatures (cosign / Docker Content Trust) for images you rely on", c: "cosign verify IMAGE ..." },
  {
    s: "runtime",
    t: "No privileged containers",
    c: "docker ps -q | xargs docker inspect --format '{{.Name}} privileged={{.HostConfig.Privileged}}'",
  },
  {
    s: "runtime",
    t: "Drop capabilities; add only what is needed",
    c: "docker ps -q | xargs docker inspect --format '{{.Name}} {{.HostConfig.CapAdd}} {{.HostConfig.CapDrop}}'",
  },
  {
    s: "runtime",
    t: "Do not mount sensitive host directories or the Docker socket",
    c: "docker ps -q | xargs docker inspect --format '{{.Name}} {{range .Mounts}}{{.Source}} {{end}}'",
  },
  {
    s: "runtime",
    t: "No sshd in containers; no host PID/IPC/UTS/network namespaces",
    c: "docker ps -q | xargs docker inspect --format '{{.Name}} {{.HostConfig.PidMode}} {{.HostConfig.NetworkMode}}'",
  },
  { s: "runtime", t: "Publish only needed ports, bound to a specific interface", c: "docker ps --format '{{.Names}} {{.Ports}}'" },
  { s: "runtime", t: "Set memory, CPU and pids limits", c: "docker stats --no-stream" },
  {
    s: "runtime",
    t: "Read-only root file system where possible; no-new-privileges; restart policy on-failure with a limit",
    c: "docker ps -q | xargs docker inspect --format '{{.Name}} ro={{.HostConfig.ReadonlyRootfs}} {{.HostConfig.SecurityOpt}} {{.HostConfig.RestartPolicy.Name}}'",
  },
  {
    s: "runtime",
    t: "Keep AppArmor/SELinux profiles on; do not use the default bridge for production traffic",
    c: "docker ps -q | xargs docker inspect --format '{{.Name}} {{.AppArmorProfile}}'",
  },
  { s: "operations", t: "Remove unused images and containers regularly (image and container sprawl)", c: "docker system df" },
  { s: "operations", t: "Back up volumes and the compose files; test the restore", c: "docker volume ls" },
  { s: "operations", t: "Update Docker Engine and Compose on a schedule", c: "docker version" },
  {
    s: "swarm",
    t: "Enable Swarm only if you use it; mutual TLS and autolock on managers; use secrets",
    c: "docker info --format '{{.Swarm.LocalNodeState}}'",
  },
];

export const securityMoreTools: Record<string, DockerTool> = {
  "docker-rootless-security-checker": mk({
    kh: "កម្មវិធីពិនិត្យសុវត្ថិភាព Docker rootless",
    ov: [
      "Reads docker info (text or JSON) and checks the security options: rootless, seccomp, AppArmor, cgroup namespace, user namespace remapping and the cgroup version.",
      "អាន docker info (អត្ថបទ ឬ JSON) ហើយពិនិត្យជម្រើសសុវត្ថិភាព៖ rootless, seccomp, AppArmor, cgroup namespace, user namespace remapping និងកំណែ cgroup។",
    ],
    use: [
      "Paste 'docker info' to see whether the daemon runs rootless and which confinements are active.",
      "បិទភ្ជាប់ 'docker info' ដើម្បីមើលថា daemon ដំណើរការ rootless ឬអត់ និង confinement ណាសកម្ម។",
    ],
    lim: lim(
      "sec",
      "Reads the pasted info text only; it says what the daemon reports, not whether the host is hardened.",
      "អានតែអត្ថបទ info ដែលបិទភ្ជាប់៖ វាប្រាប់អ្វីដែល daemon រាយការណ៍ មិនមែនថា host ត្រូវបានពង្រឹងឬអត់ទេ។",
    ),
    s: [
      {
        input:
          "Security Options:\n  seccomp\n   Profile: builtin\n  rootless\n  cgroupns\n Cgroup Driver: systemd\n Cgroup Version: 2\n Docker Root Dir: /home/dev/.local/share/docker",
      },
      {
        input: '{"SecurityOptions":["name=apparmor","name=seccomp,profile=builtin"],"CgroupVersion":"1","DockerRootDir":"/var/lib/docker"}',
      },
    ],
    rel: [
      "docker-rootless-configuration-generator",
      "docker-user-namespace-configuration-generator",
      "docker-security-hardening-checklist-generator",
    ],
    refs: ["rootless", ...SEC_REFS],
    run: (_o, text) => {
      let opts = "";
      let cg = "";
      let root = "";
      const t = text.trim();
      if (t.startsWith("{")) {
        const j = obj(parseJson(t));
        opts = arr(j.SecurityOptions)
          .map((x) => str(x))
          .join(" ");
        cg = str(j.CgroupVersion);
        root = str(j.DockerRootDir);
      } else {
        const m = /Security Options:\s*([\s\S]*?)(?:\n\s*\n|\n[A-Z][A-Za-z ]+:)/.exec(text);
        opts = (m ? m[1] : text).replace(/\s+/g, " ");
        cg = /Cgroup Version:\s*(\d)/.exec(text)?.[1] ?? "";
        root = /Docker Root Dir:\s*(\S+)/.exec(text)?.[1] ?? "";
      }
      if (!opts.trim()) fail("bNoData", { what: "Security Options" });
      const has = (w: string) => new RegExp(`\\b${w}\\b`, "i").test(opts);
      const rows = [
        {
          check: "rootless daemon",
          present: has("rootless"),
          advice: has("rootless")
            ? "The daemon runs without root."
            : "The daemon runs as root: a container escape gives host root. Consider rootless mode.",
        },
        {
          check: "seccomp",
          present: has("seccomp"),
          advice: has("seccomp") ? "Seccomp is active." : "No seccomp reported: containers run without syscall filtering.",
        },
        {
          check: "AppArmor",
          present: has("apparmor"),
          advice: has("apparmor") ? "AppArmor is active." : "No AppArmor (normal on SELinux or non-Debian hosts).",
        },
        {
          check: "SELinux",
          present: has("selinux"),
          advice: has("selinux") ? "SELinux is active." : "No SELinux reported (normal on Debian/Ubuntu).",
        },
        {
          check: "cgroup namespace",
          present: has("cgroupns"),
          advice: has("cgroupns") ? "Containers get a private cgroup namespace." : "No cgroupns reported.",
        },
        {
          check: "user namespace remap",
          present: has("userns"),
          advice: has("userns") ? "userns-remap is on." : "Not remapped: root in a container is root on the host (unless rootless).",
        },
      ];
      return { cgroupVersion: cg || "(not shown)", dockerRootDir: root || "(not shown)", checks: rows };
    },
  }),

  "docker-registry-security-configuration-analyzer": mk({
    kh: "កម្មវិធីវិភាគការកំណត់សុវត្ថិភាព registry របស់ Docker",
    ov: [
      "Reviews ~/.docker/config.json and daemon.json for registry risks: credentials stored as base64 in auths, no credential helper, insecure registries, plain-HTTP mirrors, proxy passwords. It lists registry names and never prints any credential.",
      "ពិនិត្យ ~/.docker/config.json និង daemon.json រកហានិភ័យ registry៖ ព័ត៌មានសម្ងាត់ត្រូវបានរក្សាជា base64 ក្នុង auths គ្មាន credential helper registry មិនសុវត្ថិភាព mirror HTTP ធម្មតា និងពាក្យសម្ងាត់ proxy។ វារាយឈ្មោះ registry ហើយមិនបោះពុម្ពព័ត៌មានសម្ងាត់ណាទេ។",
    ],
    use: ["Use it before sharing a config file or when you set up a CI runner.", "ប្រើវាមុនចែករំលែកឯកសារកំណត់ ឬពេលដំឡើង CI runner។"],
    lim: lim(
      "sec",
      "A base64 'auth' value is only an encoded password: anyone with the file has the login. Credentials are never printed, only the registry name.",
      "តម្លៃ 'auth' base64 គ្រាន់តែជាពាក្យសម្ងាត់ដែលអ៊ិនកូដ៖ អ្នកណាមានឯកសារមានការចូល។ ព័ត៌មានសម្ងាត់មិនត្រូវបានបោះពុម្ពទេ មានតែឈ្មោះ registry។",
      true,
    ),
    sensitive: true,
    s: [
      { input: '{"auths":{"registry.example.com":{"auth":"dXNlcjpwYXNz"},"https://index.docker.io/v1/":{}},"credsStore":""}' },
      {
        input:
          '{"credsStore":"osxkeychain","credHelpers":{"gcr.io":"gcloud"},"registry-mirrors":["http://mirror.local:5000"],"insecure-registries":["reg.local:5000"],"proxies":{"default":{"httpProxy":"http://u:pw@proxy:3128"}}}',
      },
    ],
    rel: ["docker-registry-authentication-generator", "docker-registry-mirror-configuration-generator", "docker-daemon-json-validator"],
    refs: ["login-reference", ...SEC_REFS],
    run: (_o, text) => {
      const j = obj(parseJson(text));
      const f: { level: string; item: string; note: string }[] = [];
      const auths = obj(j.auths);
      for (const [reg, v] of Object.entries(auths))
        if (isObj(v) && (v.auth || v.identitytoken || v.registrytoken))
          f.push({ level: "high", item: clip(reg, 60), note: "credential stored in config.json (base64 is not encryption)" });
      if (Object.keys(auths).length && !j.credsStore && !Object.keys(obj(j.credHelpers)).length)
        f.push({
          level: "medium",
          item: "credsStore",
          note: "no credential helper configured: use osxkeychain, wincred, secretservice or pass",
        });
      if (j.credsStore === "") f.push({ level: "low", item: "credsStore", note: "credsStore is empty: logins are written to config.json" });
      for (const r of arr(j["insecure-registries"]))
        f.push({ level: "high", item: clip(str(r), 60), note: "insecure registry: certificates are not verified" });
      for (const m of arr(j["registry-mirrors"]))
        if (/^http:\/\//.test(str(m)))
          f.push({ level: "high", item: clip(str(m).replace(/\/\/[^@/]*@/, "//***@"), 60), note: "mirror over plain HTTP" });
      const px = JSON.stringify(j.proxies ?? "");
      if (/:\/\/[^/"]+:[^@/"]+@/.test(px)) f.push({ level: "medium", item: "proxies", note: "a proxy URL contains a password" });
      return {
        findingCount: f.length,
        findings: f.length ? f : [{ level: "ok", item: "-", note: "no registry risk found in this file" }],
        keysSeen: Object.keys(j).filter((k) => !isSecretKey(k) || k === "credsStore"),
      };
    },
  }),

  "docker-sbom-viewer": mk({
    kh: "កម្មវិធីមើល SBOM របស់ Docker",
    ov: [
      "Reads an SBOM in SPDX JSON, CycloneDX JSON or Syft JSON and lists packages with version, type and license, with counts by type and the packages that have no license.",
      "អាន SBOM ជា SPDX JSON, CycloneDX JSON ឬ Syft JSON ហើយរាយកញ្ចប់ជាមួយកំណែ ប្រភេទ និងអាជ្ញាប័ណ្ណ ជាមួយចំនួនតាមប្រភេទ និងកញ្ចប់ដែលគ្មានអាជ្ញាប័ណ្ណ។",
    ],
    use: [
      "Use it to inspect an SBOM produced by syft, docker buildx --sbom or trivy.",
      "ប្រើវាដើម្បីពិនិត្យ SBOM ដែលបង្កើតដោយ syft, docker buildx --sbom ឬ trivy។",
    ],
    lim: lim(
      "ana",
      "Shows only what the SBOM declares; a package the generator missed is not listed and vulnerabilities are not looked up.",
      "បង្ហាញតែអ្វីដែល SBOM ប្រកាស៖ កញ្ចប់ដែលអ្នកបង្កើតខកខានមិនត្រូវបានរាយ ហើយភាពងាយរងគ្រោះមិនត្រូវបានស្វែងរកទេ។",
    ),
    s: [
      {
        input:
          '{"bomFormat":"CycloneDX","specVersion":"1.5","components":[{"name":"openssl","version":"3.0.2","purl":"pkg:deb/ubuntu/openssl@3.0.2","licenses":[{"license":{"id":"Apache-2.0"}}]},{"name":"left-pad","version":"1.3.0","purl":"pkg:npm/left-pad@1.3.0"}]}',
      },
      {
        input:
          '{"spdxVersion":"SPDX-2.3","packages":[{"name":"zlib","versionInfo":"1.2.13","licenseConcluded":"Zlib","externalRefs":[{"referenceType":"purl","referenceLocator":"pkg:apk/alpine/zlib@1.2.13"}]},{"name":"busybox","versionInfo":"1.36","licenseConcluded":"NOASSERTION"}]}',
      },
    ],
    rel: ["docker-sbom-generator-command-builder", "docker-image-security-report-viewer", "docker-scout-report-analyzer"],
    refs: ["docker-scout", "engine-security"],
    run: (_o, text) => {
      const j = obj(parseJson(text));
      const pk: { name: string; version: string; type: string; license: string }[] = [];
      const purlType = (p: string) => /^pkg:([^/]+)\//.exec(p)?.[1] ?? "";
      let format = "";
      if (Array.isArray(j.components)) {
        format = "CycloneDX";
        for (const c of arr(j.components).map(obj))
          pk.push({
            name: str(c.name),
            version: str(c.version),
            type: purlType(str(c.purl)) || str(c.type),
            license: arr(c.licenses)
              .map((l) => str(obj(obj(l).license).id) || str(obj(obj(l).license).name) || str(obj(l).expression))
              .filter(Boolean)
              .join(" AND "),
          });
      } else if (Array.isArray(j.packages)) {
        format = "SPDX";
        for (const p of arr(j.packages).map(obj))
          pk.push({
            name: str(p.name),
            version: str(p.versionInfo),
            type: purlType(
              str(
                arr(p.externalRefs)
                  .map(obj)
                  .find((r) => str(r.referenceType) === "purl")?.referenceLocator,
              ),
            ),
            license: str(p.licenseConcluded) === "NOASSERTION" ? "" : str(p.licenseConcluded),
          });
      } else if (Array.isArray(j.artifacts)) {
        format = "Syft";
        for (const a of arr(j.artifacts).map(obj))
          pk.push({
            name: str(a.name),
            version: str(a.version),
            type: str(a.type),
            license: arr(a.licenses)
              .map((l) => str(obj(l).value) || str(l))
              .filter(Boolean)
              .join(" AND "),
          });
      } else fail("bBadValue", { name: "sbom", detail: "not SPDX, CycloneDX or Syft JSON" });
      const types: Record<string, number> = {};
      for (const p of pk) types[p.type || "(unknown)"] = (types[p.type || "(unknown)"] ?? 0) + 1;
      return {
        format,
        packages: pk.length,
        byType: types,
        withoutLicense: pk.filter((p) => !p.license).length,
        results: pk.slice(0, 2000).map((p) => ({ ...p, license: p.license || "(none declared)" })),
        truncated: pk.length > 2000,
      };
    },
  }),

  "trivy-report-analyzer": mk({
    kh: "កម្មវិធីវិភាគរបាយការណ៍ Trivy",
    ov: [
      "Analyzes a Trivy JSON report (trivy image -f json): counts by severity, fixable ones, affected packages, secrets and misconfigurations found by Trivy, and the critical and high list.",
      "វិភាគរបាយការណ៍ JSON របស់ Trivy (trivy image -f json)៖ ចំនួនតាមកម្រិត ដែលអាចជួសជុលបាន កញ្ចប់ដែលរងផលប៉ះពាល់ អាថ៌កំបាំង និងការកំណត់ខុសដែល Trivy រកឃើញ និងបញ្ជី critical និង high។",
    ],
    use: ["Use it to triage a saved Trivy report.", "ប្រើវាដើម្បីចាត់ថ្នាក់របាយការណ៍ Trivy ដែលបានរក្សាទុក។"],
    lim: REPORT_LIM("Trivy", ""),
    opts: [SEV_OPT, FIX_OPT],
    sensitive: true,
    s: [
      {
        input:
          '{"ArtifactName":"app:1","Results":[{"Target":"app:1 (alpine 3.19)","Vulnerabilities":[{"VulnerabilityID":"CVE-2024-0001","PkgName":"openssl","InstalledVersion":"3.1.0","FixedVersion":"3.1.1","Severity":"HIGH"},{"VulnerabilityID":"CVE-2024-0002","PkgName":"busybox","InstalledVersion":"1.36","Severity":"MEDIUM"}],"Secrets":[{"RuleID":"aws-access-key-id","Severity":"CRITICAL","Title":"AWS Access Key ID"}]}]}',
      },
      {
        input:
          '{"ArtifactName":"x","Results":[{"Target":"x","Vulnerabilities":[{"VulnerabilityID":"CVE-1","PkgName":"a","InstalledVersion":"1","FixedVersion":"2","Severity":"CRITICAL"}]}]}',
        minSeverity: "high",
        onlyFixable: true,
      },
    ],
    rel: ["trivy-scan-command-generator", "docker-image-security-report-viewer", "docker-vulnerability-scan-command-generator"],
    refs: ["docker-scout", "engine-security"],
    run: (o, text) => {
      const j = parseJson(text);
      const n = normalizeReport(j, "trivy");
      const v = filtered(n.vulns, o.str("minSeverity", "info") ?? "info", o.bool("onlyFixable", false));
      const results = arr(obj(j).Results).map(obj);
      const secrets = results
        .flatMap((r) => arr(r.Secrets).map(obj))
        .map((s) => ({ rule: str(s.RuleID), severity: str(s.Severity), title: clip(str(s.Title), 60) }));
      const mis = results
        .flatMap((r) => arr(r.Misconfigurations).map(obj))
        .map((m) => ({ id: str(m.ID), severity: str(m.Severity), title: clip(str(m.Title), 80) }));
      return {
        target: n.target || "(not stated)",
        ...vulnSummary(v),
        secretsReportedByTrivy: secrets.length,
        secrets: secrets.slice(0, 100),
        misconfigurationsReportedByTrivy: mis.length,
        misconfigurations: mis.slice(0, 100),
      };
    },
  }),

  "grype-report-analyzer": mk({
    kh: "កម្មវិធីវិភាគរបាយការណ៍ Grype",
    ov: [
      "Analyzes a Grype JSON report (grype IMAGE -o json): counts by severity, fixable ones, affected packages and the critical and high list.",
      "វិភាគរបាយការណ៍ JSON របស់ Grype (grype IMAGE -o json)៖ ចំនួនតាមកម្រិត ដែលអាចជួសជុលបាន កញ្ចប់ដែលរងផលប៉ះពាល់ និងបញ្ជី critical និង high។",
    ],
    use: ["Use it to triage a saved Grype report.", "ប្រើវាដើម្បីចាត់ថ្នាក់របាយការណ៍ Grype ដែលបានរក្សាទុក។"],
    lim: REPORT_LIM("Grype", ""),
    opts: [SEV_OPT, FIX_OPT],
    s: [
      {
        input:
          '{"matches":[{"vulnerability":{"id":"CVE-2024-9","severity":"Critical","fix":{"versions":["1.2.4"],"state":"fixed"}},"artifact":{"name":"libxml2","version":"1.2.3","type":"deb"}},{"vulnerability":{"id":"CVE-2023-5","severity":"Low","fix":{"versions":[],"state":"not-fixed"}},"artifact":{"name":"tar","version":"1.34","type":"deb"}}],"source":{"type":"image","target":{"userInput":"app:1"}}}',
      },
      { input: '{"matches":[],"source":{"type":"image","target":{"userInput":"clean:1"}}}' },
    ],
    rel: ["grype-scan-command-generator", "docker-image-security-report-viewer", "trivy-report-analyzer"],
    refs: ["docker-scout", "engine-security"],
    run: (o, text) => {
      const n = normalizeReport(parseJson(text), "grype");
      return {
        target: n.target || "(not stated)",
        ...vulnSummary(filtered(n.vulns, o.str("minSeverity", "info") ?? "info", o.bool("onlyFixable", false))),
      };
    },
  }),

  "docker-scout-report-analyzer": mk({
    kh: "កម្មវិធីវិភាគរបាយការណ៍ Docker Scout",
    ov: [
      "Analyzes a Docker Scout report saved as SARIF (docker scout cves --format sarif): counts by severity (from the rule's security-severity score), fixed versions when stated, and the critical and high list.",
      "វិភាគរបាយការណ៍ Docker Scout ដែលរក្សាទុកជា SARIF (docker scout cves --format sarif)៖ ចំនួនតាមកម្រិត (ពីពិន្ទុ security-severity របស់ច្បាប់) កំណែជួសជុលពេលបានបញ្ជាក់ និងបញ្ជី critical និង high។",
    ],
    use: ["Use it to read the SARIF file Scout produced in CI.", "ប្រើវាដើម្បីអានឯកសារ SARIF ដែល Scout បង្កើតក្នុង CI។"],
    lim: REPORT_LIM("Docker Scout", " វាអានតែទម្រង់ SARIF ប៉ុណ្ណោះ។"),
    opts: [SEV_OPT, FIX_OPT],
    s: [
      {
        input:
          '{"version":"2.1.0","runs":[{"tool":{"driver":{"name":"docker scout","rules":[{"id":"CVE-2024-1111","properties":{"security-severity":"9.8"}},{"id":"CVE-2023-2222","properties":{"security-severity":"5.0"}}]}},"results":[{"ruleId":"CVE-2024-1111","level":"error","message":{"text":"Vulnerability CVE-2024-1111 Package: openssl Fixed version: 3.0.14"}},{"ruleId":"CVE-2023-2222","level":"warning","message":{"text":"Package: zlib"}}]}]}',
      },
      {
        input:
          '{"version":"2.1.0","runs":[{"tool":{"driver":{"name":"x","rules":[]}},"results":[{"ruleId":"CVE-3","level":"note","message":{"text":"Package: tar"}}]}]}',
      },
    ],
    rel: ["docker-scout-command-generator", "docker-image-security-report-viewer", "trivy-report-analyzer"],
    refs: ["docker-scout", "engine-security"],
    run: (o, text) => {
      const n = normalizeReport(parseJson(text), "scout");
      return { ...vulnSummary(filtered(n.vulns, o.str("minSeverity", "info") ?? "info", o.bool("onlyFixable", false))) };
    },
  }),

  "docker-cis-benchmark-checklist": mk({
    kh: "បញ្ជីត្រួតពិនិត្យ CIS Benchmark សម្រាប់ Docker",
    ov: [
      "A checklist organized like the CIS Docker Benchmark areas (host, daemon, configuration files, images and build, container runtime, operations, Swarm), each with a read-only command to check it.",
      "បញ្ជីត្រួតពិនិត្យតាមតំបន់ CIS Docker Benchmark (host, daemon, ឯកសារកំណត់ រូបភាព និង build, runtime របស់ container, ប្រតិបត្តិការ, Swarm) ជាមួយពាក្យបញ្ជាបានតែអានដើម្បីពិនិត្យនីមួយៗ។",
    ],
    use: [
      "Use it to prepare an audit, then confirm with the official CIS document or docker-bench-security.",
      "ប្រើវាដើម្បីរៀបចំសវនកម្ម បន្ទាប់មកបញ្ជាក់ជាមួយឯកសារ CIS ផ្លូវការ ឬ docker-bench-security។",
    ],
    lim: lim(
      "sec",
      "This is a topic checklist in our own words, not the CIS document and not an automated audit: recommendation numbers differ between benchmark versions, so none are quoted. Nothing is checked for you.",
      "នេះជាបញ្ជីប្រធានបទក្នុងពាក្យរបស់យើង មិនមែនឯកសារ CIS ហើយមិនមែនសវនកម្មស្វ័យប្រវត្តិទេ៖ លេខអនុសាសន៍ខុសគ្នារវាងកំណែ benchmark ដូច្នេះមិនបានដកស្រង់ទេ។ គ្មានអ្វីត្រូវបានពិនិត្យឲ្យអ្នកទេ។",
    ),
    input: false,
    opts: [
      se(
        "section",
        ["all", "host", "daemon", "files", "images", "runtime", "operations", "swarm"],
        "all",
        "Benchmark area.",
        "តំបន់ benchmark។",
      ),
    ],
    s: [{ section: "all" }, { section: "runtime" }],
    rel: ["docker-security-hardening-checklist-generator", "docker-daemon-configuration-analyzer", "docker-container-security-analyzer"],
    refs: ["engine-security", "rootless"],
    run: (o) => {
      const sec2 = o.str("section", "all") ?? "all";
      const items = CIS.filter((i) => sec2 === "all" || i.s === sec2);
      const names: Record<string, string> = {
        host: "Host configuration",
        daemon: "Docker daemon configuration",
        files: "Docker daemon files and permissions",
        images: "Container images and build files",
        runtime: "Container runtime",
        operations: "Security operations",
        swarm: "Docker Swarm",
      };
      const L: string[] = [
        "# Docker security checklist (CIS Docker Benchmark areas)",
        "Compare with the official CIS Docker Benchmark for your Docker version. For an automated audit run docker-bench-security on a test host.",
        "",
      ];
      let cur = "";
      for (const i of items) {
        if (i.s !== cur) {
          cur = i.s;
          L.push(`## ${names[i.s]}`);
        }
        L.push(`- [ ] ${i.t}`, `      check: ${i.c}`);
      }
      return out(`${L.join("\n")}\n`, "docker-cis-checklist.md", { items: items.length }, "text/markdown");
    },
  }),

  "docker-security-hardening-checklist-generator": mk({
    kh: "កម្មវិធីបង្កើតបញ្ជីត្រួតពិនិត្យពង្រឹងសុវត្ថិភាព Docker",
    ov: [
      "Builds a hardening checklist for your setup: choose Compose, CI, a private registry, remote API access or Swarm and get the matching tasks as a Markdown checklist.",
      "បង្កើតបញ្ជីត្រួតពិនិត្យពង្រឹងសុវត្ថិភាពសម្រាប់ការរៀបចំរបស់អ្នក៖ ជ្រើស Compose, CI, registry ឯកជន ការចូល API ពីចម្ងាយ ឬ Swarm ហើយទទួលបានកិច្ចការត្រូវគ្នាជាបញ្ជី Markdown។",
    ],
    use: [
      "Use it as the starting task list for a security review or a new server.",
      "ប្រើវាជាបញ្ជីកិច្ចការចាប់ផ្តើមសម្រាប់ការត្រួតពិនិត្យសុវត្ថិភាព ឬម៉ាស៊ីនបម្រើថ្មី។",
    ],
    lim: lim("sec", "A generic list: it does not look at your systems and is not exhaustive.", "បញ្ជីទូទៅ៖ វាមិនមើលប្រព័ន្ធរបស់អ្នក ហើយមិនពេញលេញទេ។"),
    input: false,
    opts: [
      bo("compose", true, "I use Docker Compose.", "ខ្ញុំប្រើ Docker Compose។"),
      bo("ci", true, "Images are built in CI.", "រូបភាពត្រូវបាន build ក្នុង CI។"),
      bo("registry", false, "I run or use a private registry.", "ខ្ញុំដំណើរការ ឬប្រើ registry ឯកជន។"),
      bo("remoteApi", false, "The Docker API is used remotely.", "Docker API ត្រូវបានប្រើពីចម្ងាយ។"),
      bo("swarm", false, "I use Swarm.", "ខ្ញុំប្រើ Swarm។"),
    ],
    s: [
      { compose: true, ci: true },
      { compose: false, ci: false, registry: true, remoteApi: true, swarm: true },
    ],
    rel: ["docker-cis-benchmark-checklist", "docker-compose-security-checker", "dockerfile-security-checker"],
    refs: ["engine-security", "rootless"],
    run: (o) => {
      const L = [
        "# Docker hardening checklist",
        "",
        "## Always",
        "- [ ] Keep Docker Engine, containerd and the kernel updated",
        "- [ ] Run containers as a non-root numeric USER",
        "- [ ] Drop all capabilities, add back only what is needed (cap_drop: [ALL])",
        "- [ ] Set no-new-privileges, a read-only root file system, memory and pids limits",
        "- [ ] Never mount the Docker socket or host root; never use --privileged",
        "- [ ] Publish ports on 127.0.0.1 unless they must be public (published ports bypass ufw)",
        "- [ ] Keep secrets out of images, ENV and git; use secrets or a vault",
        "- [ ] Pin image versions or digests; scan images and keep an SBOM",
        "- [ ] Consider rootless Docker or user namespace remapping",
      ];
      if (o.bool("compose", true))
        L.push(
          "",
          "## Compose",
          "- [ ] No obsolete top-level version: key",
          "- [ ] Use secrets: and env_file kept out of git",
          "- [ ] Healthchecks and restart policies on every service",
          "- [ ] Separate frontend and internal networks; mark backend networks internal: true",
        );
      if (o.bool("ci", true))
        L.push(
          "",
          "## CI/CD",
          "- [ ] Scan images (Trivy, Grype or Scout) and fail on critical findings",
          "- [ ] Sign images and verify signatures at deploy time",
          "- [ ] Use BuildKit secret mounts instead of build args for credentials",
          "- [ ] Short-lived registry credentials; docker login --password-stdin",
        );
      if (o.bool("registry", false))
        L.push(
          "",
          "## Registry",
          "- [ ] TLS with a trusted certificate (no insecure-registries)",
          "- [ ] Authentication and per-repository access control",
          "- [ ] Credential helper instead of plain config.json",
          "- [ ] Retention and garbage collection",
        );
      if (o.bool("remoteApi", false))
        L.push(
          "",
          "## Remote API",
          "- [ ] Prefer SSH contexts; otherwise TLS with client certificates (tlsverify)",
          "- [ ] Never expose tcp port 2375",
          "- [ ] Firewall the API port to known addresses",
        );
      if (o.bool("swarm", false))
        L.push(
          "",
          "## Swarm",
          "- [ ] Autolock managers; rotate join tokens",
          "- [ ] Use Swarm secrets and configs",
          "- [ ] Open only the Swarm ports between nodes (2377, 7946, 4789)",
          "- [ ] Encrypt overlay networks that carry sensitive traffic",
        );
      return out(`${L.join("\n")}\n`, "docker-hardening-checklist.md", {}, "text/markdown");
    },
  }),
};
