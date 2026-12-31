/* Docker Tools: troubleshooting analyzers. One engine (core/c-diag.ts) matches pasted output against known patterns; each tool selects its own categories. */
import { renderFindings, scan, type Cat } from "../core/c-diag";
import { inputD, lim, pick, tool, type DockerTool } from "../core/c-kit";
import { out } from "../core/spec";
import { troubleshootingMore } from "./troubleshooting-more";

interface Cfg {
  slug: string;
  kh: string;
  title: string;
  titleKh?: string;
  /** English and Khmer noun phrase: "build errors". */
  what: [string, string];
  cats: readonly Cat[] | null;
  s: [string, string];
  sensitive?: boolean;
  related: string[];
  refs?: string[];
}

function analyzer(c: Cfg): DockerTool {
  return tool({
    kh: c.kh,
    ov: [
      `Matches pasted ${c.what[0]} against well-known Docker patterns and explains the likely cause, the fix and the read-only commands that confirm it.`,
      `ផ្គូផ្គង ${c.what[1]} ដែលបានបិទភ្ជាប់ជាមួយលំនាំ Docker ដែលស្គាល់ ហើយពន្យល់មូលហេតុប្រហែល ដំណោះស្រាយ និងពាក្យបញ្ជាអានតែប៉ុណ្ណោះដែលបញ្ជាក់វា។`,
    ],
    use: [
      `Use it when ${c.what[0]} appear and you want a quick explanation before you change or delete anything.`,
      `ប្រើវាពេល ${c.what[1]} លេចឡើង ហើយអ្នកចង់បានការពន្យល់រហ័សមុនផ្លាស់ប្តូរ ឬលុបអ្វីមួយ។`,
    ],
    limit: lim(
      "Matches common message texts, so a different wording or a new Docker version may not be recognised. It never suggests disabling TLS verification, --privileged or deleting data as a fix.",
      "ផ្គូផ្គងអត្ថបទសារទូទៅ ដូច្នេះពាក្យផ្សេង ឬកំណែ Docker ថ្មីអាចមិនត្រូវបានស្គាល់។ វាមិនដែលណែនាំឱ្យបិទការផ្ទៀងផ្ទាត់ TLS, --privileged ឬលុបទិន្នន័យជាដំណោះស្រាយទេ។",
      "pasted",
    ),
    input: true,
    sensitive: c.sensitive,
    options: [
      inputD(
        `Paste the ${c.what[0]} (log lines, command output). Up to 5 MB.`,
        `បិទភ្ជាប់ ${c.what[1]} (បន្ទាត់ log លទ្ធផលពាក្យបញ្ជា)។ រហូតដល់ 5 MB។`,
      ),
    ],
    samples: [{ input: c.s[0] }, { input: c.s[1] }],
    related: ["docker-troubleshooting-reference", ...c.related],
    refs: c.refs ?? ["cli-reference", "run-reference"],
    run: (_o, text) => {
      const r = scan(text, c.cats);
      return out(
        renderFindings(pick([c.title, c.titleKh ?? c.title]), r),
        "docker-analysis.md",
        { findings: r.findings.length },
        "text/markdown",
      );
    },
  });
}

const CFG: Cfg[] = [
  {
    slug: "docker-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុស Docker",
    title: "Docker Error Analysis",
    titleKh: "ការវិភាគកំហុស Docker",
    what: ["Docker errors", "កំហុស Docker"],
    cats: null,
    s: [
      'docker: Error response from daemon: Conflict. The container name "/web" is already in use by container "4f3a2b". You have to remove (or rename) that container to be able to reuse that name.',
      "Error response from daemon: driver failed programming external connectivity on endpoint web: Bind for 0.0.0.0:8080 failed: port is already allocated",
    ],
    related: ["docker-build-error-analyzer", "docker-container-startup-error-analyzer"],
  },
  {
    slug: "docker-build-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុស Docker Build",
    title: "Docker Build Error Analysis",
    what: ["build errors", "កំហុស build"],
    cats: ["build", "cache", "arch", "disk"],
    s: [
      'ERROR: failed to solve: process "/bin/sh -c apt-get install -y curl" did not complete successfully: exit code: 100\nE: Unable to locate package curl',
      'ERROR: failed to solve: failed to compute cache key: failed to calculate checksum of ref: "/package.json": not found',
    ],
    related: ["docker-build-cache-error-analyzer", "dockerfile-instruction-reference"],
    refs: ["dockerfile-reference", "buildkit", "dockerfile-best-practices"],
  },
  {
    slug: "docker-compose-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុស Docker Compose",
    title: "Docker Compose Error Analysis",
    titleKh: "ការវិភាគកំហុស Docker Compose",
    what: ["Compose errors", "កំហុស Compose"],
    cats: ["compose", "dependency", "env"],
    s: [
      "yaml: line 7: mapping values are not allowed in this context",
      'time="2026-01-01T00:00:00Z" level=warning msg="the attribute `version` is obsolete, it will be ignored"\nservice "web" depends on undefined service "db": invalid compose project',
    ],
    related: ["docker-compose-dependency-error-analyzer", "docker-compose-specification-reference"],
    refs: ["compose-spec", "compose-file", "compose-cli"],
  },
  {
    slug: "docker-container-startup-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសចាប់ផ្តើម Container",
    title: "Container Startup Error Analysis",
    what: ["container startup errors", "កំហុសចាប់ផ្តើម container"],
    cats: ["startup", "permission", "arch"],
    s: [
      'docker: Error response from daemon: failed to create task for container: OCI runtime create failed: runc create failed: unable to start container process: exec: "./entrypoint.sh": permission denied: unknown',
      "exec /usr/local/bin/app: exec format error",
    ],
    related: ["docker-container-exit-code-lookup", "docker-cmd-vs-entrypoint"],
  },
  {
    slug: "docker-container-permission-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសសិទ្ធិ Container",
    title: "Container Permission Error Analysis",
    what: ["permission errors", "កំហុសសិទ្ធិ"],
    cats: ["permission", "selinux", "volume"],
    s: ["Error: EACCES: permission denied, open '/app/data/db.json'", "touch: cannot touch '/data/x': Read-only file system"],
    related: ["docker-volume-mount-error-analyzer", "docker-selinux-permission-error-analyzer"],
    refs: ["engine-security", "bind-mounts", "volumes"],
  },
  {
    slug: "docker-container-network-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសបណ្តាញ Container",
    title: "Container Network Error Analysis",
    what: ["container network errors", "កំហុសបណ្តាញ container"],
    cats: ["network", "dns", "port"],
    s: [
      "dial tcp 172.18.0.3:5432: connect: connection refused",
      "curl: (7) Failed to connect to localhost port 3000 after 0 ms: Connection refused",
    ],
    related: ["docker-container-dns-error-analyzer", "docker-network-reference"],
    refs: ["networking", "compose-spec"],
  },
  {
    slug: "docker-container-dns-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុស DNS Container",
    title: "Container DNS Error Analysis",
    what: ["DNS errors", "កំហុស DNS"],
    cats: ["dns"],
    s: ['Get "http://db:5432": dial tcp: lookup db on 127.0.0.11:53: no such host', "curl: (6) Could not resolve host: api.internal"],
    related: ["docker-container-network-error-analyzer", "docker-network-reference"],
    refs: ["networking"],
  },
  {
    slug: "docker-port-binding-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសចងច្រក Docker",
    title: "Port Binding Error Analysis",
    titleKh: "ការវិភាគកំហុសចងច្រក Docker",
    what: ["port binding errors", "កំហុសចងច្រក"],
    cats: ["port"],
    s: ["Bind for 0.0.0.0:8080 failed: port is already allocated", "Error: listen EADDRINUSE: address already in use :::3000"],
    related: ["docker-firewall-setup-generator", "docker-container-network-error-analyzer"],
    refs: ["networking", "run-reference"],
  },
  {
    slug: "docker-volume-mount-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុស Mount Volume",
    title: "Volume Mount Error Analysis",
    what: ["volume and mount errors", "កំហុស volume និង mount"],
    cats: ["volume", "permission", "selinux"],
    s: [
      'docker: Error response from daemon: invalid mount config for type "bind": bind source path does not exist: /home/me/data.',
      "Error response from daemon: remove pgdata: volume is in use - [4f3a2b1c9d]",
    ],
    related: ["docker-named-volume-vs-bind-mount", "docker-volume-reference"],
    refs: ["volumes", "bind-mounts"],
  },
  {
    slug: "docker-image-pull-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសទាញ Docker Image",
    title: "Image Pull Error Analysis",
    titleKh: "ការវិភាគកំហុសទាញ Docker Image",
    what: ["image pull errors", "កំហុសទាញ image"],
    cats: ["pull", "network", "tls", "proxy", "arch", "auth"],
    s: [
      "Error response from daemon: pull access denied for acme/app, repository does not exist or may require 'docker login': denied: requested access to the resource is denied",
      "toomanyrequests: You have reached your unauthenticated pull rate limit. https://www.docker.com/increase-rate-limit",
    ],
    related: ["docker-registry-authentication-error-analyzer", "docker-image-reference"],
    refs: ["docker-hub", "login-reference", "oci-distribution-spec"],
  },
  {
    slug: "docker-image-push-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុស Push Docker Image",
    title: "Image Push Error Analysis",
    titleKh: "ការវិភាគកំហុស Push Docker Image",
    what: ["image push errors", "កំហុស push image"],
    cats: ["push", "auth", "network", "tls"],
    s: ["denied: requested access to the resource is denied", "received unexpected HTTP status: 413 Request Entity Too Large"],
    related: ["docker-registry-authentication-error-analyzer", "docker-registry-reference"],
    refs: ["docker-hub", "login-reference", "oci-distribution-spec"],
  },
  {
    slug: "docker-registry-authentication-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសផ្ទៀងផ្ទាត់ Registry",
    title: "Registry Authentication Error Analysis",
    titleKh: "ការវិភាគកំហុសផ្ទៀងផ្ទាត់អត្តសញ្ញាណ Registry",
    what: ["registry login errors", "កំហុសចូល registry"],
    cats: ["auth", "push", "pull"],
    sensitive: true,
    s: [
      'Error response from daemon: Get "https://registry-1.docker.io/v2/": unauthorized: incorrect username or password',
      "Error saving credentials: error storing credentials - err: exit status 1, out: `User interaction is not allowed.`",
    ],
    related: ["docker-registry-login-script-generator", "docker-image-push-error-analyzer"],
    refs: ["login-reference", "docker-hub"],
  },
  {
    slug: "docker-tls-certificate-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសវិញ្ញាបនបត្រ TLS",
    title: "TLS Certificate Error Analysis",
    what: ["TLS certificate errors", "កំហុសវិញ្ញាបនបត្រ TLS"],
    cats: ["tls", "proxy"],
    s: [
      'Get "https://registry.corp.local/v2/": tls: failed to verify certificate: x509: certificate signed by unknown authority',
      "x509: certificate has expired or is not yet valid: current time 2026-01-01T00:00:00Z is after 2025-12-31T00:00:00Z",
    ],
    related: ["docker-corporate-ca-certificate-setup-generator", "docker-proxy-connection-error-analyzer"],
    refs: ["engine-security", "login-reference"],
  },
  {
    slug: "docker-proxy-connection-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសតភ្ជាប់ Proxy",
    title: "Proxy Connection Error Analysis",
    titleKh: "ការវិភាគកំហុសតភ្ជាប់ Proxy",
    what: ["proxy errors", "កំហុស proxy"],
    cats: ["proxy", "network", "tls"],
    sensitive: true,
    s: [
      'Get "https://registry-1.docker.io/v2/": proxyconnect tcp: dial tcp 10.0.0.5:3128: connect: connection refused',
      "curl: (56) Received HTTP code 407 from proxy after CONNECT: Proxy Authentication Required",
    ],
    related: ["docker-proxy-setup-generator", "docker-image-pull-error-analyzer"],
    refs: ["install", "engine-security"],
  },
  {
    slug: "docker-architecture-compatibility-analyzer",
    kh: "ឧបករណ៍វិភាគភាពត្រូវគ្នា Architecture Docker",
    title: "Architecture Compatibility Analysis",
    what: ["architecture and platform errors", "កំហុស architecture និង platform"],
    cats: ["arch"],
    s: [
      "exec /app/server: exec format error",
      "WARNING: The requested image's platform (linux/amd64) does not match the detected host platform (linux/arm64/v8) and no specific platform was requested",
    ],
    related: ["docker-manifest-reference", "docker-buildx-reference"],
    refs: ["buildkit", "oci-image-spec"],
  },
  {
    slug: "docker-disk-space-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសទំហំថាស Docker",
    title: "Disk Space Error Analysis",
    titleKh: "ការវិភាគកំហុសទំហំថាស Docker",
    what: ["disk space errors", "កំហុសទំហំថាស"],
    cats: ["disk", "cache"],
    s: [
      "write /var/lib/docker/tmp/GetImageBlob123: no space left on device",
      "ERROR: failed to solve: failed to copy: write /var/lib/docker/overlay2/x/diff/app: no space left on device",
    ],
    related: ["docker-storage-driver-reference", "docker-backup-and-restore-reference"],
    refs: ["prune", "volumes"],
  },
  {
    slug: "docker-build-cache-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុស Build Cache",
    title: "Build Cache Error Analysis",
    what: ["build cache errors", "កំហុស build cache"],
    cats: ["cache", "build", "disk"],
    s: [
      "ERROR: Cache export is not supported for the docker driver.",
      "failed to get digest sha256:1f2e3d4c: content digest sha256:1f2e3d4c: not found",
    ],
    related: ["docker-build-cache-ci-configuration-generator", "docker-buildkit-reference"],
    refs: ["build-cache", "buildkit"],
  },
  {
    slug: "docker-environment-variable-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសអថេរបរិស្ថាន Docker",
    title: "Environment Variable Error Analysis",
    titleKh: "ការវិភាគកំហុសអថេរបរិស្ថាន Docker",
    what: ["environment variable errors", "កំហុសអថេរបរិស្ថាន"],
    cats: ["env", "compose"],
    sensitive: true,
    s: [
      'WARN[0000] The "DB_PASSWORD" variable is not set. Defaulting to a blank string.',
      "env file /srv/app/.env not found: stat /srv/app/.env: no such file or directory",
    ],
    related: ["docker-environment-variable-reference", "docker-arg-vs-env"],
    refs: ["compose-env", "compose-secrets"],
  },
  {
    slug: "docker-daemon-connection-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសតភ្ជាប់ Docker Daemon",
    title: "Daemon Connection Error Analysis",
    titleKh: "ការវិភាគកំហុសតភ្ជាប់ Docker Daemon",
    what: ["daemon connection errors", "កំហុសតភ្ជាប់ daemon"],
    cats: ["daemon", "permission"],
    s: [
      "Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?",
      'permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock: Get "http://%2Fvar%2Frun%2Fdocker.sock/v1.47/containers/json": dial unix /var/run/docker.sock: connect: permission denied',
    ],
    related: ["docker-user-permission-setup-generator", "docker-context-reference"],
    refs: ["install", "engine-security"],
  },
  {
    slug: "docker-selinux-permission-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសសិទ្ធិ SELinux",
    title: "SELinux Permission Error Analysis",
    titleKh: "ការវិភាគកំហុសសិទ្ធិ SELinux",
    what: ["SELinux denials", "ការបដិសេធ SELinux"],
    cats: ["selinux", "permission", "volume"],
    s: [
      'type=AVC msg=audit(1700000000.123:456): avc:  denied  { read } for  pid=1234 comm="nginx" scontext=system_u:system_r:container_t:s0:c1,c2 tcontext=unconfined_u:object_r:user_home_t:s0 tclass=file',
      "SELinux is preventing /usr/bin/python3.12 from read access on the file /srv/data/app.db.",
    ],
    related: ["docker-selinux-setup-generator", "docker-named-volume-vs-bind-mount"],
    refs: ["bind-mounts", "install"],
  },
  {
    slug: "docker-compose-dependency-error-analyzer",
    kh: "ឧបករណ៍វិភាគកំហុសពឹងផ្អែក Docker Compose",
    title: "Compose Dependency Error Analysis",
    titleKh: "ការវិភាគកំហុសភាពអាស្រ័យ Docker Compose",
    what: ["Compose dependency errors", "កំហុសពឹងផ្អែក Compose"],
    cats: ["dependency", "compose", "health"],
    s: [
      "dependency failed to start: container myapp-db-1 is unhealthy",
      'service "api" depends on undefined service "cache": invalid compose project',
    ],
    related: ["docker-health-check-reference", "docker-compose-specification-reference"],
    refs: ["compose-file", "compose-spec"],
  },
];

export const troubleshootingTools: Record<string, DockerTool> = {
  ...Object.fromEntries(CFG.map((c) => [c.slug, analyzer(c)])),
  ...troubleshootingMore,
};
