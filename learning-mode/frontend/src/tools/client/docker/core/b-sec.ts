/* Agent B: security knowledge shared by the detectors: bad-pattern rules, secret patterns (values are never echoed) and a normalizer for
 * Trivy, Grype and Docker Scout (SARIF) reports. Static matching only: a clean result is not a safety statement. */
import { clip, isObj, obj, arr, str, fail, readLines } from "./b-kit";
import { SECRET_KEY } from "./b-env";

export type Sev = "critical" | "high" | "medium" | "low" | "info";
export interface Rule {
  id: string;
  sev: Sev;
  re: RegExp;
  msg: string;
  fix: string;
  group: string;
}
export interface Finding {
  rule: string;
  severity: Sev;
  line: number;
  excerpt: string;
  message: string;
  fix: string;
}

const R = (id: string, sev: Sev, group: string, re: RegExp, msg: string, fix: string): Rule => ({ id, sev, group, re, msg, fix });
export const RULES: Rule[] = [
  R(
    "privileged",
    "critical",
    "privileged",
    /--privileged(?:=true|\s|$)|\bprivileged:\s*["']?true|"Privileged":\s*true/i,
    "Privileged container: all capabilities, all devices, no seccomp/AppArmor confinement.",
    "Remove it; add only the capability or device you need (--cap-add, --device).",
  ),
  R(
    "capAll",
    "critical",
    "capability",
    /--cap-add[= ]+["']?ALL\b|cap_add:[^\n]*\bALL\b|"CapAdd":\s*\[[^\]]*"ALL"/i,
    "All Linux capabilities are added.",
    "Drop ALL and add back only what is required.",
  ),
  R(
    "dockerSocket",
    "critical",
    "socket",
    /\/var\/run\/docker\.sock|\/run\/docker\.sock|npipe:\/{2,4}\.\/pipe\/docker_engine|\\\\\.\\pipe\\docker_engine|\/run\/user\/\d+\/docker\.sock/i,
    "The Docker socket is exposed: whoever controls the container controls the host.",
    "Do not mount it; use a socket proxy with a read-only allow-list, or rootless Docker.",
  ),
  R(
    "tcpApi",
    "critical",
    "socket",
    /tcp:\/\/0\.0\.0\.0:237[56]|-H\s+tcp:\/\/0\.0\.0\.0|"tcp:\/\/0\.0\.0\.0:237[56]"/i,
    "The Docker API listens on every interface over TCP.",
    "Use SSH contexts, or TLS with client certificates (tlsverify) bound to a private address.",
  ),
  R(
    "hostNetwork",
    "high",
    "namespace",
    /--(?:network|net)[= ]+["']?host\b|network_mode:\s*["']?host|"NetworkMode":\s*"host"/i,
    "Host network namespace: no network isolation.",
    "Use a user-defined bridge and publish only the ports you need.",
  ),
  R(
    "hostPid",
    "high",
    "namespace",
    /--pid[= ]+["']?host\b|\bpid:\s*["']?host\b|"PidMode":\s*"host"/i,
    "Host PID namespace: the container can see and signal every host process.",
    "Remove --pid=host.",
  ),
  R(
    "hostIpc",
    "high",
    "namespace",
    /--ipc[= ]+["']?host\b|\bipc:\s*["']?host\b|"IpcMode":\s*"host"/i,
    "Host IPC namespace: shared memory with the host.",
    "Remove --ipc=host.",
  ),
  R(
    "hostUts",
    "medium",
    "namespace",
    /--uts[= ]+["']?host\b|\buts:\s*["']?host\b|"UTSMode":\s*"host"/i,
    "Host UTS namespace: the container can change the host name.",
    "Remove --uts=host.",
  ),
  R(
    "hostUserns",
    "high",
    "namespace",
    /--userns[= ]+["']?host\b|userns_mode:\s*["']?host|"UsernsMode":\s*"host"/i,
    "Disables user namespace remapping for this container.",
    "Remove it unless the workload truly needs it.",
  ),
  R(
    "seccompOff",
    "high",
    "confinement",
    /seccomp[=:]\s*["']?unconfined|"seccomp(?::|=)unconfined"/i,
    "Seccomp filtering is switched off.",
    "Keep the default profile, or supply a custom profile.",
  ),
  R(
    "apparmorOff",
    "high",
    "confinement",
    /apparmor[=:]\s*["']?unconfined/i,
    "AppArmor confinement is switched off.",
    "Keep the default docker-default profile.",
  ),
  R(
    "labelOff",
    "medium",
    "confinement",
    /label[=:]\s*["']?disable\b/i,
    "SELinux separation is switched off for the container.",
    "Use the right :z or :Z labels instead.",
  ),
  R(
    "noNewPrivsFalse",
    "medium",
    "confinement",
    /no-new-privileges[=:]\s*["']?false/i,
    "no-new-privileges is explicitly false.",
    "Set no-new-privileges:true.",
  ),
  R(
    "sysAdmin",
    "critical",
    "capability",
    /\bSYS_ADMIN\b|\bCAP_SYS_ADMIN\b/,
    "CAP_SYS_ADMIN is close to root on the host.",
    "Find a narrower capability.",
  ),
  R(
    "devices",
    "high",
    "device",
    /--device[= ]+["']?\/dev\/(mem|kmem|sda|nvme|disk|mapper|fuse)\b|devices:[\s\S]{0,40}\/dev\/(mem|kmem|sd[a-z])/i,
    "A raw host device is passed to the container.",
    "Pass only the specific device that is needed and keep it read-only where possible.",
  ),
  R(
    "curlPipeShell",
    "high",
    "build",
    /(?:curl|wget)\b[^|\n]*\|\s*(?:sudo\s+)?(?:ba|da|z)?sh\b/i,
    "A downloaded script is piped straight into a shell.",
    "Download, verify a checksum or signature, then run it.",
  ),
  R(
    "addUrl",
    "medium",
    "build",
    /^\s*ADD\s+(?:--\S+\s+)*https?:\/\//im,
    "ADD fetches a remote URL without verification.",
    "Use RUN curl with a checksum, or ADD --checksum.",
  ),
  R(
    "chmod777",
    "medium",
    "build",
    /chmod\s+(?:-R\s+)?0?777\b/,
    "World-writable permissions.",
    "Use the narrowest mode (for example 750) and the right owner.",
  ),
  R(
    "sudoInside",
    "low",
    "build",
    /\bsudo\b/,
    "sudo inside an image build or entrypoint hides a missing USER instruction.",
    "Use USER and a pre-configured file ownership instead.",
  ),
  R(
    "exposeSsh",
    "medium",
    "port",
    /^\s*EXPOSE\s+(?:[^\n]*\s)?22(?:\/\w+)?(?:\s|$)/im,
    "SSH is exposed: containers should not run sshd.",
    "Use docker exec or an orchestrator instead of SSH.",
  ),
  R(
    "latestTag",
    "low",
    "image",
    /^\s*(?:FROM\s+(?:--\S+\s+)*|image:\s*["']?)[^\s"'$]+:latest\b/im,
    "The :latest tag is not reproducible.",
    "Pin a version tag or, better, a digest.",
  ),
  R(
    "insecureRegistry",
    "high",
    "registry",
    /--insecure-registry|insecure-registries|--tls-verify=false|--insecure\b|"insecure-registries"/i,
    "An insecure (unverified) registry is configured.",
    "Trust the registry's CA instead of disabling verification.",
  ),
  R(
    "contentTrustOff",
    "medium",
    "registry",
    /DOCKER_CONTENT_TRUST\s*=\s*0|--disable-content-trust(?:=true)?\b/i,
    "Content trust is switched off.",
    "Verify signatures with cosign or Docker Content Trust where you rely on them.",
  ),
  R(
    "tlsOff",
    "high",
    "registry",
    /NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*0|GIT_SSL_NO_VERIFY|--no-check-certificate|curl\s+[^\n]*\s(?:-k|--insecure)\b|pip\s+[^\n]*--trusted-host|strict-ssl\s+false|sslverify\s*=\s*false/i,
    "TLS certificate verification is turned off.",
    "Install the correct CA certificate instead of disabling verification.",
  ),
  R(
    "aptNoVerify",
    "medium",
    "build",
    /--allow-unauthenticated|--force-yes|--no-gpg-check|--nogpgcheck|gpgcheck\s*=\s*0/i,
    "Package signature checks are disabled.",
    "Keep package signature verification on.",
  ),
  R(
    "rootUserFlag",
    "medium",
    "user",
    /(?:--user|-u)[= ]+["']?(?:root|0)(?::\S+)?["']?(?:\s|$)|\buser:\s*["']?(?:root|0)(?::\S+)?["']?\s*$|^\s*USER\s+(?:root|0)\s*$|"User":\s*"(?:root|0)"/im,
    "The container is explicitly run as root.",
    "Run as a numeric non-root user.",
  ),
  R(
    "hostMountRoot",
    "critical",
    "mount",
    /(?:-v|--volume)[= ]+["']?\/:\/|source=\/,|source=\/(?:\s|,|$)|^\s*-\s*["']?\/:\//m,
    "The host root file system is mounted into the container.",
    "Mount only the directory you need, read-only.",
  ),
  R(
    "hostMountSensitive",
    "high",
    "mount",
    /(?:-v|--volume|source=|^\s*-\s*["']?)\/(?:etc|proc|sys|dev|boot|root|var\/lib\/docker|var\/lib\/kubelet|usr)(?:\/[^\s:,"']*)?(?::|,|\s|"|')/m,
    "A sensitive host directory is mounted.",
    "Mount a specific file or a narrower path, read-only (:ro).",
  ),
  R(
    "hostPortAll",
    "info",
    "port",
    /(?:^|[\s"'-])0\.0\.0\.0:\d+:\d+/,
    "A port is published on every interface.",
    "Bind to 127.0.0.1 or a private address unless it must be public.",
  ),
  R(
    "readWriteRoot",
    "info",
    "confinement",
    /"ReadonlyRootfs":\s*false/,
    "The root file system is writable.",
    "Use --read-only with tmpfs for the paths that must be writable.",
  ),
  R(
    "memoryUnlimited",
    "info",
    "resource",
    /"Memory":\s*0\b/,
    "No memory limit is set.",
    "Set --memory (and --pids-limit) to contain a runaway process.",
  ),
];
export const rulesIn = (...groups: string[]): Rule[] => RULES.filter((r) => groups.includes(r.group) || groups.includes(r.id));

const SECRET_VALUE =
  /((?:^|[\s,;{"'&?])(?:[A-Za-z0-9_.-]*(?:pass(?:word|wd|phrase)?|secret|token|api[_-]?key|private[_-]?key|access[_-]?key|credential|auth)[A-Za-z0-9_.-]*)\s*["']?\s*[=:]\s*["']?)([^\s"',;}&]+)/gi;
/** Masks a source line so it can be shown without leaking secrets: values after secret-looking keys, URL passwords and known token shapes. */
export function maskLine(l: string): string {
  let s = l.replace(SECRET_VALUE, (_m, a: string, v: string) => (/^(\$\{?|<|\*\*\*|changeme$|example)/i.test(v) ? a + v : `${a}***`));
  s = s.replace(/(:\/\/[^/\s:@]*:)[^/\s@]+@/g, "$1***@");
  for (const p of TOKEN_SHAPES) s = s.replace(new RegExp(p.re.source, "g"), `[${p.type}]`);
  return clip(s.trim(), 140);
}

/** Scans text line by line with the given rules. Matches never include secret values. */
export function scan(text: string, rules: Rule[], maxFindings = 2000): Finding[] {
  const found: Finding[] = [];
  const lines = text.split(/\r?\n/);
  const seen = new Set<string>();
  for (const r of rules) {
    const single = new RegExp(r.re.source, r.re.flags.replace("g", "").replace("m", ""));
    const multi = r.re.source.includes("^") || r.re.source.includes("[\\s\\S]");
    if (multi && r.re.flags.includes("m")) {
      const g = new RegExp(r.re.source, r.re.flags.includes("g") ? r.re.flags : `${r.re.flags}g`);
      for (const m of text.matchAll(g)) {
        const line = text.slice(0, m.index ?? 0).split("\n").length;
        const k = `${r.id}:${line}`;
        if (!seen.has(k) && found.length < maxFindings) {
          seen.add(k);
          found.push({ rule: r.id, severity: r.sev, line, excerpt: maskLine(lines[line - 1] ?? ""), message: r.msg, fix: r.fix });
        }
      }
      continue;
    }
    for (let i = 0; i < lines.length && found.length < maxFindings; i += 1) {
      if (lines[i].length > 20_000) continue;
      if (single.test(lines[i]))
        found.push({ rule: r.id, severity: r.sev, line: i + 1, excerpt: maskLine(lines[i]), message: r.msg, fix: r.fix });
    }
  }
  return found.sort((a, b) => a.line - b.line);
}

export const SEV_ORDER: Sev[] = ["critical", "high", "medium", "low", "info"];
export function summarize(f: Finding[]): Record<string, unknown> {
  const c: Record<string, number> = {};
  for (const s of SEV_ORDER) c[s] = f.filter((x) => x.severity === s).length;
  return { findingCount: f.length, bySeverity: c, findings: f };
}

/** JSON from docker inspect is scanned as pretty text so the same rules and line numbers apply. */
export function scanInput(text: string): string {
  const t = text.trim();
  if (t.startsWith("[") || t.startsWith("{")) {
    try {
      return JSON.stringify(JSON.parse(t), null, 1);
    } catch {
      return text;
    }
  }
  return text;
}

// ------------------------------------------------------------------------------------------------- secret shapes
export const TOKEN_SHAPES: { type: string; re: RegExp }[] = [
  { type: "aws-access-key-id", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { type: "github-token", re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{50,}\b/ },
  { type: "gitlab-token", re: /\bglpat-[A-Za-z0-9_-]{20,}\b/ },
  { type: "slack-token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { type: "stripe-live-key", re: /\b[sr]k_live_[0-9A-Za-z]{16,}\b/ },
  { type: "google-api-key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { type: "npm-token", re: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { type: "docker-hub-pat", re: /\bdckr_pat_[A-Za-z0-9_-]{20,}\b/ },
  { type: "sendgrid-key", re: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/ },
  { type: "jwt", re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/ },
  { type: "private-key-block", re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----/ },
  { type: "basic-auth-header", re: /Authorization:\s*Basic\s+[A-Za-z0-9+/=]{8,}/i },
  { type: "url-with-password", re: /\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@]*:[^/\s@$<{]{3,}@[^\s/]+/i },
];
const GENERIC =
  /(?:^|[\s,;{"'&?])([A-Za-z0-9_.-]*(?:pass(?:word|wd)?|secret|token|api[_-]?key|private[_-]?key|access[_-]?key|client[_-]?secret)[A-Za-z0-9_.-]*)\s*["']?\s*[=:]\s*["']?([^\s"',;}&]{6,})/gi;
const PLACEHOLDER =
  /^(\$\{?[A-Za-z_]|<.*>|\*+|changeme|change-me|example|your[-_]|xxx|todo|none|null|false|true|secret|password|\/run\/secrets)/i;
export interface SecretHit {
  type: string;
  line: number;
  key: string;
  length: number;
}
/** Finds secrets by shape and by key name. Returns the key name, the position and the length: never the value. */
export function findSecrets(text: string): SecretHit[] {
  const hits: SecretHit[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length && hits.length < 5000; i += 1) {
    const l = lines[i];
    if (l.length > 20_000) continue;
    for (const p of TOKEN_SHAPES) {
      const m = p.re.exec(l);
      if (m)
        hits.push({
          type: p.type,
          line: i + 1,
          key: (/([A-Za-z0-9_.-]+)\s*[=:]/.exec(l.slice(0, m.index))?.[1] ?? "").slice(0, 60),
          length: m[0].length,
        });
    }
    for (const m of l.matchAll(GENERIC)) {
      const v = m[2];
      if (PLACEHOLDER.test(v) || /^\$/.test(v)) continue;
      if (!SECRET_KEY.test(m[1]) && !/pass|secret|token|key/i.test(m[1])) continue;
      if (hits.some((h) => h.line === i + 1 && h.key === m[1])) continue;
      hits.push({ type: "secret-assignment", line: i + 1, key: m[1].slice(0, 60), length: v.length });
    }
  }
  return hits;
}

// ------------------------------------------------------------------------------------------------- vulnerability reports
export interface Vuln {
  id: string;
  pkg: string;
  version: string;
  fixed: string;
  severity: Sev;
  target: string;
}
const sevOf = (s: string): Sev => {
  const l = s.toLowerCase();
  return l === "critical"
    ? "critical"
    : l === "high"
      ? "high"
      : l === "medium" || l === "moderate"
        ? "medium"
        : l === "low"
          ? "low"
          : "info";
};
export type ReportKind = "trivy" | "grype" | "scout" | "unknown";
export function detectReport(j: unknown): ReportKind {
  if (!isObj(j)) return "unknown";
  if (Array.isArray(j.Results) || "ArtifactName" in j || "SchemaVersion" in j) return "trivy";
  if (Array.isArray(j.matches) && ("descriptor" in j || "distro" in j || "source" in j || j.matches.length >= 0)) return "grype";
  if (Array.isArray(j.runs)) return "scout";
  return "unknown";
}
export function normalizeReport(j: unknown, want?: ReportKind): { kind: ReportKind; vulns: Vuln[]; target: string } {
  const kind = detectReport(j);
  if (want && kind !== want) fail("bBadValue", { name: "report", detail: `this is not a ${want} JSON report (looks like ${kind})` });
  const o = obj(j);
  const vulns: Vuln[] = [];
  let target = "";
  if (kind === "trivy") {
    target = str(o.ArtifactName);
    for (const r of arr(o.Results).map(obj))
      for (const v of arr(r.Vulnerabilities).map(obj))
        vulns.push({
          id: str(v.VulnerabilityID),
          pkg: str(v.PkgName),
          version: str(v.InstalledVersion),
          fixed: str(v.FixedVersion),
          severity: sevOf(str(v.Severity)),
          target: str(r.Target),
        });
  } else if (kind === "grype") {
    target = str(obj(obj(o.source).target).userInput) || str(obj(obj(o.source).target).imageID);
    for (const m of arr(o.matches).map(obj)) {
      const v = obj(m.vulnerability);
      const a = obj(m.artifact);
      vulns.push({
        id: str(v.id),
        pkg: str(a.name),
        version: str(a.version),
        fixed: arr(obj(v.fix).versions)
          .map((x) => str(x))
          .join(","),
        severity: sevOf(str(v.severity)),
        target: str(a.type),
      });
    }
  } else if (kind === "scout") {
    const rules = new Map<string, number>();
    for (const run of arr(o.runs).map(obj)) {
      for (const ru of arr(obj(obj(run.tool).driver).rules).map(obj)) {
        const s = Number(obj(ru.properties)["security-severity"]);
        if (Number.isFinite(s)) rules.set(str(ru.id), s);
      }
      for (const r of arr(run.results).map(obj)) {
        const id = str(r.ruleId);
        const score = rules.get(id);
        const lvl = str(r.level);
        const sev: Sev =
          score !== undefined
            ? score >= 9
              ? "critical"
              : score >= 7
                ? "high"
                : score >= 4
                  ? "medium"
                  : score > 0
                    ? "low"
                    : "info"
            : lvl === "error"
              ? "high"
              : lvl === "warning"
                ? "medium"
                : "low";
        const msg = str(obj(r.message).text);
        const pm = /(?:Package|package)[:\s]+(\S+)/.exec(msg);
        const fv = /(?:Fixed version|fixed in)[:\s]+([^\s,]+)/i.exec(msg);
        vulns.push({
          id,
          pkg: pm?.[1] ?? "",
          version: "",
          fixed: fv?.[1] ?? "",
          severity: sev,
          target: str(
            obj(obj(arr(r.locations).map(obj)[0]).physicalLocation).artifactLocation &&
              obj(obj(obj(arr(r.locations).map(obj)[0]).physicalLocation).artifactLocation).uri,
          ),
        });
      }
    }
  } else fail("bBadValue", { name: "report", detail: "not a Trivy, Grype or Docker Scout (SARIF) JSON report" });
  return { kind, vulns, target };
}
export function vulnSummary(vulns: Vuln[], list = 25): Record<string, unknown> {
  const by: Record<string, number> = {};
  for (const s of SEV_ORDER) by[s] = vulns.filter((v) => v.severity === s).length;
  const pk = new Map<string, number>();
  for (const v of vulns) pk.set(v.pkg || "(unknown)", (pk.get(v.pkg || "(unknown)") ?? 0) + 1);
  const rank = (v: Vuln) => SEV_ORDER.indexOf(v.severity);
  const serious = vulns.filter((v) => v.severity === "critical" || v.severity === "high").sort((a, b) => rank(a) - rank(b));
  return {
    total: vulns.length,
    bySeverity: by,
    withFixAvailable: vulns.filter((v) => v.fixed).length,
    withoutFix: vulns.filter((v) => !v.fixed).length,
    topPackages: [...pk.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({ name, count })),
    criticalAndHigh: serious
      .slice(0, list)
      .map((v) => ({ id: v.id, severity: v.severity, package: v.pkg, installed: v.version, fixedIn: v.fixed || "(none listed)" })),
    note: "Counts come only from the pasted report; they say nothing about vulnerabilities the scanner did not look for.",
  };
}
export { readLines };
