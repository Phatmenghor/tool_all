/* Docker Tools: installation and platform tools, part 2 (offline, proxy, certificates, permissions, SELinux, firewall, daemon, verify, upgrade, uninstall). */
import { DISTROS, DISTRO_LABEL, PKGS, archOf, distroOf, isApt, pm, type Distro } from "../core/c-install";
import {
  bo,
  host,
  ident,
  inputD,
  invalid,
  items,
  lim,
  lines,
  nu,
  path,
  port,
  image,
  se,
  tool,
  tx,
  type DockerOption,
  type DockerTool,
} from "../core/c-kit";
import { Script, shq, type Flavor } from "../core/c-script";
import { out } from "../core/spec";

const REFS = ["install", "engine-security"];
const distroOpt = (def: Distro = "ubuntu"): DockerOption =>
  se("distro", DISTROS, def, "Linux distribution of the target host.", "ការចែកចាយ Linux នៃ host គោលដៅ។");
const shellOpt = se("shell", ["bash", "powershell"], "bash", "Script language: bash or PowerShell.", "ភាសាស្គ្រីប៖ bash ឬ PowerShell។");
const CIDR = /^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/;
const cidr = (v: string, what: string): string => {
  const s = v.trim();
  const ok =
    CIDR.test(s) &&
    s
      .split("/")[0]
      .split(".")
      .every((n) => Number(n) <= 255) &&
    Number(s.split("/")[1] ?? 0) <= 32;
  return ok ? s : invalid(`${what}: ${s.slice(0, 40)}`);
};

function offlineSteps(d: Distro, method: string, version: string, arch: string): string[] {
  if (method === "static")
    return [
      "#!/usr/bin/env bash",
      "# Run on a machine WITH internet access. Downloads Docker's static binaries (no package manager needed on the target).",
      "set -euo pipefail",
      `VERSION=${shq(version)}`,
      `ARCH=${shq(arch)}`,
      "mkdir -p docker-offline && cd docker-offline",
      'curl -fsSLO "https://download.docker.com/linux/static/stable/${ARCH}/docker-${VERSION}.tgz"',
      "sha256sum docker-*.tgz | tee SHA256SUMS",
      'echo "Copy the docker-offline directory to the offline host, then follow the offline installation guide."',
    ];
  if (isApt(d))
    return [
      "#!/usr/bin/env bash",
      `# Run on an ONLINE ${DISTRO_LABEL[d]} machine of the same release and architecture as the offline host, with Docker's apt repository configured.`,
      "# apt only downloads packages that are not installed yet, so use a clean machine or container.",
      "set -euo pipefail",
      "mkdir -p docker-offline/pkgs",
      "sudo apt-get update",
      `sudo apt-get install -y --download-only ${PKGS.join(" ")}`,
      "cp /var/cache/apt/archives/*.deb docker-offline/pkgs/",
      "(cd docker-offline && sha256sum pkgs/*.deb | tee SHA256SUMS)",
    ];
  return [
    "#!/usr/bin/env bash",
    `# Run on an ONLINE ${DISTRO_LABEL[d]} machine of the same release and architecture as the offline host, with Docker's yum repository configured.`,
    "set -euo pipefail",
    "mkdir -p docker-offline/pkgs",
    "sudo dnf -y install dnf-plugins-core",
    `sudo dnf download --resolve --alldeps --destdir docker-offline/pkgs ${PKGS.join(" ")}`,
    "(cd docker-offline && sha256sum pkgs/*.rpm | tee SHA256SUMS)",
  ];
}

export const installMore: Record<string, DockerTool> = {
  "docker-offline-installation-guide-generator": tool({
    kh: "ឧបករណ៍បង្កើតមគ្គុទ្ទេសក៍ដំឡើង Docker ក្រៅអ៊ីនធឺណិត",
    ov: [
      "Generates a step-by-step guide to install Docker Engine on a host without internet access: what to download, how to verify and move it, install, start and load images.",
      "បង្កើតមគ្គុទ្ទេសក៍ជំហានម្តងមួយៗដើម្បីដំឡើង Docker Engine លើ host ដែលគ្មានអ៊ីនធឺណិត៖ អ្វីដែលត្រូវទាញ របៀបផ្ទៀងផ្ទាត់ និងផ្លាស់ទី ដំឡើង ចាប់ផ្តើម និង load image។",
    ],
    use: ["Use it for air-gapped servers and secured networks.", "ប្រើវាសម្រាប់ server ដាច់ពីអ៊ីនធឺណិត និងបណ្តាញសុវត្ថិភាព។"],
    limit: lim(
      "Package files must match the release and architecture of the offline host. Follow your organisation's rules for moving files into a secured network.",
      "ឯកសារកញ្ចប់ត្រូវត្រូវនឹងកំណែ និង architecture របស់ host ក្រៅអ៊ីនធឺណិត។ ធ្វើតាមច្បាប់អង្គការរបស់អ្នកសម្រាប់ការផ្លាស់ទីឯកសារចូលបណ្តាញសុវត្ថិភាព។",
      "generated",
    ),
    options: [
      distroOpt(),
      se(
        "method",
        ["packages", "static"],
        "packages",
        "Distribution packages (.deb/.rpm) or Docker's static binaries.",
        "កញ្ចប់ការចែកចាយ (.deb/.rpm) ឬ binary static របស់ Docker។",
      ),
    ],
    samples: [{}, { distro: "rhel", method: "static" }],
    related: [
      "docker-offline-package-download-script-generator",
      "docker-offline-image-transfer-script-generator",
      "docker-offline-deployment-reference",
    ],
    refs: REFS,
    run: (o) => {
      const d = distroOf(o.str("distro", "ubuntu")!);
      const st = o.str("method", "packages") === "static";
      const inst = st
        ? [
            "```bash",
            "tar xzvf docker-*.tgz",
            "sudo cp docker/* /usr/bin/",
            "sudo dockerd &   # or create a systemd unit; see docs.docker.com/engine/install/binaries/",
            "```",
          ]
        : [
            "```bash",
            isApt(d) ? "sudo dpkg -i ./pkgs/*.deb" : "sudo dnf install -y ./pkgs/*.rpm",
            "sudo systemctl enable --now docker",
            "```",
          ];
      return out(
        [
          `# Offline installation of Docker Engine (${DISTRO_LABEL[d]}, ${st ? "static binaries" : "packages"})`,
          "",
          "## 1. On an online machine",
          "Run the offline package download script (see the Offline Package Download Script tool). It creates a docker-offline directory with a SHA256SUMS file.",
          "",
          "## 2. Move the files",
          "Copy docker-offline to the offline host (removable media or an approved file transfer). Verify the files arrived intact:",
          "```bash",
          "cd docker-offline && sha256sum -c SHA256SUMS",
          "```",
          "",
          "## 3. Install on the offline host",
          ...inst,
          "",
          "## 4. Verify",
          "```bash",
          "sudo docker version",
          "```",
          "",
          "## 5. Load images",
          "Transfer images with docker save on the online side and docker load -i on the offline host (see the Offline Image Transfer Script tool), or run a private registry inside the network.",
          "",
          "Always match the CPU architecture (x86_64 or aarch64) of packages and images with the offline host.",
        ].join("\n"),
        "docker-offline-install.md",
        {},
        "text/markdown",
      );
    },
  }),
  "docker-offline-package-download-script-generator": tool({
    kh: "ឧបករណ៍បង្កើតស្គ្រីបទាញកញ្ចប់ Docker សម្រាប់ដំឡើងក្រៅអ៊ីនធឺណិត",
    ov: [
      "Generates a script, to run on an online machine, that downloads Docker's packages (or static binaries) with their dependencies and writes SHA-256 checksums for the transfer.",
      "បង្កើតស្គ្រីបដើម្បីដំណើរការលើម៉ាស៊ីនដែលមានអ៊ីនធឺណិត ដែលទាញកញ្ចប់ Docker (ឬ binary static) ជាមួយ dependency និងសរសេរ checksum SHA-256 សម្រាប់ការផ្ទេរ។",
    ],
    use: ["Use it to prepare the media for an offline installation.", "ប្រើវាដើម្បីរៀបចំមេឌៀសម្រាប់ការដំឡើងក្រៅអ៊ីនធឺណិត។"],
    limit: lim(
      "Run it on a machine of the same distribution release and architecture as the offline host. The static version must exist at download.docker.com/linux/static/stable/.",
      "ដំណើរការវាលើម៉ាស៊ីនដែលមានកំណែការចែកចាយ និង architecture ដូច host ក្រៅអ៊ីនធឺណិត។ កំណែ static ត្រូវមានលើ download.docker.com/linux/static/stable/។",
      "generated",
    ),
    options: [
      distroOpt(),
      se("method", ["packages", "static"], "packages", "Distribution packages or static binaries.", "កញ្ចប់ការចែកចាយ ឬ binary static។"),
      tx("version", "28.0.4", "Static binary version (only for the static method).", "កំណែ binary static (សម្រាប់វិធី static តែប៉ុណ្ណោះ)។"),
      se(
        "arch",
        ["x86_64", "aarch64"],
        "x86_64",
        "CPU architecture of the offline host (static method).",
        "architecture CPU នៃ host ក្រៅអ៊ីនធឺណិត (វិធី static)។",
      ),
    ],
    samples: [{}, { method: "static", version: "28.0.4", arch: "aarch64" }],
    related: [
      "docker-offline-installation-guide-generator",
      "docker-offline-image-transfer-script-generator",
      "docker-engine-installation-command-generator",
    ],
    refs: REFS,
    run: (o) => {
      const version = o.str("version", "28.0.4")!;
      if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(version)) invalid(`version: ${version.slice(0, 30)}`);
      return out(
        offlineSteps(distroOf(o.str("distro", "ubuntu")!), o.str("method", "packages")!, version, archOf(o.str("arch", "x86_64")!)).join(
          "\n",
        ),
        "docker-offline-download.sh",
        {},
        "text/x-shellscript",
      );
    },
  }),
  "docker-offline-image-transfer-script-generator": tool({
    kh: "ឧបករណ៍បង្កើតស្គ្រីបផ្ទេរ Docker image ក្រៅអ៊ីនធឺណិត",
    ov: [
      "Generates the save script (online side) and the load script (offline side) for a list of images, with a SHA-256 check between them. Output for bash or PowerShell.",
      "បង្កើតស្គ្រីប save (ផ្នែកមានអ៊ីនធឺណិត) និងស្គ្រីប load (ផ្នែកគ្មានអ៊ីនធឺណិត) សម្រាប់បញ្ជី image ជាមួយការពិនិត្យ SHA-256 រវាងពួកវា។ លទ្ធផលសម្រាប់ bash ឬ PowerShell។",
    ],
    use: ["Use it to move images to a host that cannot reach a registry.", "ប្រើវាដើម្បីផ្លាស់ទី image ទៅ host ដែលមិនអាចទៅដល់ registry។"],
    limit: lim(
      "Pin the platform: an image saved for arm64 will not run on an amd64 host. Image names are validated; digests are not checked against any registry here.",
      "ខ្ទាស់ platform៖ image ដែលរក្សាទុកសម្រាប់ arm64 មិនដំណើរការលើ host amd64 ទេ។ ឈ្មោះ image ត្រូវបានផ្ទៀងផ្ទាត់ ប៉ុន្តែ digest មិនត្រូវបានពិនិត្យនឹង registry ណាមួយនៅទីនេះទេ។",
      "generated",
    ),
    input: true,
    options: [
      inputD("One image per line, for example nginx:1.27-alpine.", "image មួយក្នុងមួយបន្ទាត់ ឧទាហរណ៍ nginx:1.27-alpine។"),
      se("platform", ["linux/amd64", "linux/arm64"], "linux/amd64", "Platform of the offline host.", "platform នៃ host ក្រៅអ៊ីនធឺណិត។"),
      shellOpt,
    ],
    samples: [
      { input: "nginx:1.27-alpine\npostgres:17-alpine" },
      { input: "ghcr.io/acme/api:1.4.2", platform: "linux/arm64", shell: "powershell" },
    ],
    related: ["docker-offline-installation-guide-generator", "docker-backup-and-restore-reference", "docker-offline-deployment-reference"],
    refs: ["install", "oci-image-spec"],
    run: (o, text) => {
      const imgs = lines(text, 200).map((l) => image(l));
      const platform = o.str("platform", "linux/amd64")!;
      const f = o.str("shell", "bash") as Flavor;
      const bash = f === "bash";
      const save = new Script(f, "ONLINE side: pull and save the images");
      for (const i of imgs) save.docker("pull", "--platform", platform, i);
      if (bash) {
        save.raw(`docker save -o images.tar ${imgs.map(shq).join(" ")}`);
        save.raw("gzip -f images.tar");
        save.raw("sha256sum images.tar.gz > images.tar.gz.sha256");
      } else {
        save.raw(`docker save -o images.tar ${imgs.map((i) => `'${i}'`).join(" ")}`);
        save.raw("if ($LASTEXITCODE -ne 0) { throw 'docker save failed' }");
        save.raw("(Get-FileHash images.tar -Algorithm SHA256).Hash.ToLower() + '  images.tar' | Set-Content images.tar.sha256");
      }
      const load = new Script(f, "OFFLINE side: verify and load the images");
      if (bash) {
        load.raw("sha256sum -c images.tar.gz.sha256");
        load.raw("gunzip -c images.tar.gz | docker load");
      } else {
        load.raw("$expected = (Get-Content images.tar.sha256).Split(' ')[0]");
        load.raw("if ((Get-FileHash images.tar -Algorithm SHA256).Hash.ToLower() -ne $expected) { throw 'checksum mismatch' }");
        load.docker("load", "-i", "images.tar");
      }
      load.docker("image", "ls");
      return out(
        `${save}\n${bash ? "# ---- offline side (second script) ----\n" : "# ---- offline side (second script) ----\n"}${load}`,
        bash ? "docker-image-transfer.sh" : "docker-image-transfer.ps1",
        { images: imgs.length },
      );
    },
  }),
  "docker-proxy-setup-generator": tool({
    kh: "ឧបករណ៍បង្កើតការកំណត់ proxy សម្រាប់ Docker",
    ov: [
      "Generates the proxy settings for the Docker daemon (systemd drop-in) and for containers (~/.docker/config.json), with the commands to apply and check them.",
      "បង្កើតការកំណត់ proxy សម្រាប់ Docker daemon (systemd drop-in) និងសម្រាប់ container (~/.docker/config.json) ជាមួយពាក្យបញ្ជាអនុវត្ត និងពិនិត្យ។",
    ],
    use: [
      "Use it on networks where docker pull fails because the internet is reached through a proxy.",
      "ប្រើវាលើបណ្តាញដែល docker pull បរាជ័យព្រោះអ៊ីនធឺណិតត្រូវចូលតាម proxy។",
    ],
    limit: lim(
      "Proxy URLs with a user name or password are refused: credentials would be stored in clear text in a unit file. Restarting the daemon stops containers unless live-restore is on. The proxy's own TLS inspection needs the corporate CA tool.",
      "URL proxy ដែលមាន user name ឬពាក្យសម្ងាត់ត្រូវបានបដិសេធ៖ ព័ត៌មានសម្ងាត់នឹងត្រូវរក្សាទុកជាអត្ថបទច្បាស់ក្នុងឯកសារ unit។ ការចាប់ផ្តើម daemon ឡើងវិញបញ្ឈប់ container លុះត្រាតែ live-restore បើក។ TLS inspection របស់ proxy ត្រូវការឧបករណ៍ CA ក្រុមហ៊ុន។",
      "generated",
    ),
    sensitive: true,
    options: [
      tx("httpProxy", "http://proxy.example.com:3128", "HTTP proxy URL without credentials.", "URL HTTP proxy ដោយគ្មានព័ត៌មានសម្ងាត់។"),
      tx(
        "httpsProxy",
        "http://proxy.example.com:3128",
        "HTTPS proxy URL (usually the same host), without credentials.",
        "URL HTTPS proxy (ជាធម្មតា host ដូចគ្នា) ដោយគ្មានព័ត៌មានសម្ងាត់។",
      ),
      tx(
        "noProxy",
        "localhost,127.0.0.1,.internal.example.com",
        "Hosts that bypass the proxy, comma separated.",
        "host ដែលរំលង proxy បំបែកដោយសញ្ញាក្បៀស។",
      ),
      se(
        "scope",
        ["daemon", "containers", "both"],
        "both",
        "Configure the daemon (pulls), the containers (runtime and builds) or both.",
        "កំណត់ daemon (ការទាញ) container (runtime និង build) ឬទាំងពីរ។",
      ),
    ],
    samples: [
      {},
      { httpProxy: "http://10.0.0.5:8080", httpsProxy: "http://10.0.0.5:8080", noProxy: "localhost,127.0.0.1", scope: "daemon" },
    ],
    related: [
      "docker-corporate-ca-certificate-setup-generator",
      "docker-proxy-connection-error-analyzer",
      "docker-service-configuration-generator",
    ],
    refs: ["install", "engine-security"],
    run: (o) => {
      const url = (k: string, v: string) =>
        /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?\/?$/.test(v)
          ? v.replace(/\/$/, "")
          : invalid(`${k}: must be http(s)://host[:port] without credentials`);
      const hp = url("httpProxy", o.str("httpProxy", "")!);
      const sp = url("httpsProxy", o.str("httpsProxy", "")!);
      const np = o.str("noProxy", "localhost,127.0.0.1")!;
      if (!/^[A-Za-z0-9.,:*/_-]{0,500}$/.test(np)) invalid("noProxy");
      const scope = o.str("scope", "both")!;
      const L = ["#!/usr/bin/env bash", "set -euo pipefail", ""];
      if (scope !== "containers")
        L.push(
          "# Daemon: used by docker pull and docker push.",
          "sudo mkdir -p /etc/systemd/system/docker.service.d",
          "sudo tee /etc/systemd/system/docker.service.d/http-proxy.conf >/dev/null <<'EOF'",
          "[Service]",
          `Environment="HTTP_PROXY=${hp}"`,
          `Environment="HTTPS_PROXY=${sp}"`,
          `Environment="NO_PROXY=${np}"`,
          "EOF",
          "# Restarting the daemon stops running containers unless live-restore is enabled.",
          "sudo systemctl daemon-reload",
          "sudo systemctl restart docker",
          "systemctl show --property=Environment docker",
          "",
        );
      if (scope !== "daemon")
        L.push(
          "# Containers and builds: Docker passes these to every container started by this user.",
          "mkdir -p ~/.docker",
          "# If ~/.docker/config.json already exists, merge the proxies block by hand instead of overwriting.",
          "cat > ~/.docker/config.json.proxy <<'EOF'",
          JSON.stringify({ proxies: { default: { httpProxy: hp, httpsProxy: sp, noProxy: np } } }, null, 2),
          "EOF",
          "",
        );
      L.push("# Check", "docker pull hello-world");
      return out(L.join("\n"), "docker-proxy.sh", {}, "text/x-shellscript");
    },
  }),
  "docker-corporate-ca-certificate-setup-generator": tool({
    kh: "ឧបករណ៍បង្កើតការដំឡើងវិញ្ញាបនបត្រ CA ក្រុមហ៊ុនសម្រាប់ Docker",
    ov: [
      "Generates the steps to make Docker trust a corporate or private CA: the operating system trust store, the per-registry certs.d directory and, for builds, the image.",
      "បង្កើតជំហានដើម្បីឱ្យ Docker ទុកចិត្ត CA ក្រុមហ៊ុន ឬឯកជន៖ trust store របស់ប្រព័ន្ធប្រតិបត្តិការ ថត certs.d ក្នុងមួយ registry និងសម្រាប់ build គឺ image។",
    ],
    use: [
      "Use it to fix 'x509: certificate signed by unknown authority' correctly.",
      "ប្រើវាដើម្បីដោះស្រាយ 'x509: certificate signed by unknown authority' ឱ្យត្រឹមត្រូវ។",
    ],
    limit: lim(
      "Install only the public CA certificate (never a private key) from your IT team. The tool never suggests disabling certificate verification or insecure-registries: both remove the protection TLS gives.",
      "ដំឡើងតែវិញ្ញាបនបត្រ CA សាធារណៈ (កុំដំឡើងសោឯកជន) ពីក្រុម IT របស់អ្នក។ ឧបករណ៍មិនណែនាំឱ្យបិទការផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រ ឬ insecure-registries ទេ៖ ទាំងពីរដកការការពារដែល TLS ផ្តល់។",
      "generated",
    ),
    options: [
      tx(
        "registry",
        "registry.example.com:5000",
        "Registry host and optional port that uses the private CA.",
        "host registry និងច្រកស្រេចចិត្តដែលប្រើ CA ឯកជន។",
      ),
      tx(
        "caFile",
        "corp-root-ca.crt",
        "File name of the PEM certificate (public part only).",
        "ឈ្មោះឯកសារនៃវិញ្ញាបនបត្រ PEM (ផ្នែកសាធារណៈតែប៉ុណ្ណោះ)។",
      ),
      se(
        "os",
        ["linux-debian", "linux-rhel", "macos", "windows"],
        "linux-debian",
        "Operating system of the Docker host.",
        "ប្រព័ន្ធប្រតិបត្តិការនៃ host Docker។",
      ),
    ],
    samples: [{}, { registry: "harbor.corp.local", caFile: "corp-ca.pem", os: "linux-rhel" }],
    related: ["docker-tls-certificate-error-analyzer", "docker-proxy-setup-generator", "docker-registry-reference"],
    refs: ["install", "engine-security", "login-reference"],
    run: (o) => {
      const reg = host(o.str("registry", "")!, "registry");
      const ca = path(o.str("caFile", "corp-root-ca.crt")!, "caFile");
      const os = o.str("os", "linux-debian")!;
      const L = ["# Trust a private CA in Docker", `# Registry: ${reg}    Certificate: ${ca}`, ""];
      if (os === "linux-debian")
        L.push(
          "# 1. System trust store (Debian, Ubuntu)",
          `sudo cp ${shq(ca)} /usr/local/share/ca-certificates/${shq(ca.replace(/\.pem$/, ".crt"))}`,
          "sudo update-ca-certificates",
        );
      if (os === "linux-rhel")
        L.push(
          "# 1. System trust store (RHEL, Rocky, AlmaLinux, Fedora, CentOS)",
          `sudo cp ${shq(ca)} /etc/pki/ca-trust/source/anchors/`,
          "sudo update-ca-trust",
        );
      if (os === "macos")
        L.push(
          "# 1. System keychain (Docker Desktop reads it)",
          `sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain ${shq(ca)}`,
        );
      if (os === "windows")
        L.push(
          "# 1. Windows trust store (PowerShell as Administrator)",
          `Import-Certificate -FilePath ${shq(ca)} -CertStoreLocation Cert:\\LocalMachine\\Root`,
        );
      if (os.startsWith("linux"))
        L.push(
          "",
          "# 2. Docker's per-registry directory (the directory name includes the port)",
          `sudo mkdir -p /etc/docker/certs.d/${reg}`,
          `sudo cp ${shq(ca)} /etc/docker/certs.d/${reg}/ca.crt`,
          "sudo systemctl restart docker   # stops running containers unless live-restore is on",
        );
      else L.push("", "# 2. Restart Docker Desktop so that it reads the trust store.");
      L.push(
        "",
        "# 3. Check",
        `docker login ${reg}   # enter the password at the prompt, or use --password-stdin`,
        `docker pull ${reg}/library/hello-world`,
        "",
        "# For image builds that download over HTTPS from inside the build, copy the CA into the image:",
        "#   COPY corp-root-ca.crt /usr/local/share/ca-certificates/corp-root-ca.crt",
        "#   RUN update-ca-certificates",
        "",
        "# Do not use: insecure-registries, curl -k, or GIT_SSL_NO_VERIFY. They hide the problem and remove TLS protection.",
      );
      return out(L.join("\n"), "docker-private-ca.sh", {}, "text/x-shellscript");
    },
  }),
  "docker-user-permission-setup-generator": tool({
    kh: "ឧបករណ៍បង្កើតការកំណត់សិទ្ធិ user សម្រាប់ Docker",
    ov: [
      "Generates the commands that let a user run docker without sudo (the docker group), remove that access again, or use rootless mode instead.",
      "បង្កើតពាក្យបញ្ជាដែលអនុញ្ញាតឱ្យ user ដំណើរការ docker ដោយគ្មាន sudo (ក្រុម docker) ដកសិទ្ធិនោះវិញ ឬប្រើ rootless mode ជំនួស។",
    ],
    use: [
      "Use it to fix 'permission denied while trying to connect to the Docker daemon socket'.",
      "ប្រើវាដើម្បីដោះស្រាយ 'permission denied while trying to connect to the Docker daemon socket'។",
    ],
    limit: lim(
      "Members of the docker group can start a container that mounts the host file system, which is the same as root. Add only trusted users; on shared hosts prefer rootless mode.",
      "សមាជិកក្រុម docker អាចចាប់ផ្តើម container ដែល mount ប្រព័ន្ធឯកសារ host ដែលដូច root។ បន្ថែមតែ user ដែលទុកចិត្ត៖ លើ host ចែករំលែក ពេញចិត្ត rootless mode។",
      "generated",
    ),
    options: [
      tx("user", "deploy", "Linux user name.", "ឈ្មោះ user Linux។"),
      se(
        "action",
        ["add", "remove", "rootless"],
        "add",
        "Add the user to the docker group, remove the user from it, or set up rootless mode.",
        "បន្ថែម user ទៅក្រុម docker ដក user ចេញ ឬរៀបចំ rootless mode។",
      ),
    ],
    samples: [{}, { user: "alice", action: "rootless" }],
    related: ["docker-rootless-mode-reference", "docker-daemon-connection-error-analyzer", "docker-security-best-practices"],
    refs: ["rootless", "engine-security", "install"],
    run: (o) => {
      const u = ident(o.str("user", "deploy")!, "user");
      const a = o.str("action", "add")!;
      const L = ["#!/usr/bin/env bash", "set -euo pipefail", ""];
      if (a === "add")
        L.push(
          "# WARNING: the docker group is root-equivalent on this host.",
          "getent group docker >/dev/null || sudo groupadd docker",
          `sudo usermod -aG docker ${u}`,
          "# The user must log out and in again; to test in the current shell: newgrp docker",
          `sudo -u ${u} -g docker docker version   # check (the group applies to new sessions)`,
        );
      if (a === "remove")
        L.push("# Takes docker access away from the user (running containers are not stopped).", `sudo gpasswd -d ${u} docker`, `id ${u}`);
      if (a === "rootless")
        L.push(
          "# Rootless mode: the daemon and containers run as the user, not as root.",
          "# Prerequisites (Debian/Ubuntu): sudo apt-get install -y uidmap dbus-user-session docker-ce-rootless-extras",
          `grep ${u} /etc/subuid /etc/subgid   # both must list a range`,
          `sudo -u ${u} -H dockerd-rootless-setuptool.sh install`,
          `sudo loginctl enable-linger ${u}   # keep the daemon running after logout`,
          "# In the user's shell:",
          'export DOCKER_HOST="unix://$XDG_RUNTIME_DIR/docker.sock"',
          "docker info --format '{{.SecurityOptions}}'   # contains name=rootless",
        );
      return out(L.join("\n"), "docker-user-permissions.sh", {}, "text/x-shellscript");
    },
  }),
  "docker-selinux-setup-generator": tool({
    kh: "ឧបករណ៍បង្កើតការកំណត់ SELinux សម្រាប់ Docker",
    ov: [
      "Generates the SELinux steps for Docker on RHEL-family hosts: check the mode, label bind mounts with :z or :Z, set a persistent file context and read the denials.",
      "បង្កើតជំហាន SELinux សម្រាប់ Docker លើ host ក្រុម RHEL៖ ពិនិត្យរបៀប ដាក់ស្លាក bind mount ដោយ :z ឬ :Z កំណត់ file context ជាប់លាប់ និងអានការបដិសេធ។",
    ],
    use: [
      "Use it when a bind-mounted directory gives 'permission denied' on Fedora, RHEL, Rocky or AlmaLinux although the Unix permissions are right.",
      "ប្រើវាពេលថតដែល bind mount ផ្តល់ 'permission denied' លើ Fedora, RHEL, Rocky ឬ AlmaLinux ទោះបីសិទ្ធិ Unix ត្រឹមត្រូវ។",
    ],
    limit: lim(
      "Never fix this by disabling SELinux. setenforce 0 is shown only as a short diagnostic. :Z relabels the host directory for one container: do not use it on /home, /etc or other shared system paths.",
      "កុំដោះស្រាយដោយបិទ SELinux។ setenforce 0 បង្ហាញតែជាការវិនិច្ឆ័យខ្លី។ :Z ដាក់ស្លាកថត host ឡើងវិញសម្រាប់ container មួយ៖ កុំប្រើលើ /home, /etc ឬផ្លូវប្រព័ន្ធចែករំលែកផ្សេង។",
      "generated",
    ),
    options: [
      tx("hostPath", "/srv/app/data", "Host directory that is bind-mounted into the container.", "ថត host ដែល bind mount ចូល container។"),
      tx("containerPath", "/data", "Mount point inside the container.", "ចំណុច mount ក្នុង container។"),
      se(
        "label",
        ["z", "Z"],
        "Z",
        "z: shared label (several containers), Z: private label (one container).",
        "z៖ ស្លាកចែករំលែក (container ច្រើន) Z៖ ស្លាកឯកជន (container មួយ)។",
      ),
      tx("image", "nginx:1.27-alpine", "Image used in the example command.", "image ដែលប្រើក្នុងពាក្យបញ្ជាឧទាហរណ៍។"),
    ],
    samples: [{}, { hostPath: "/var/lib/myapp", containerPath: "/var/lib/app", label: "z", image: "postgres:17-alpine" }],
    related: ["docker-selinux-permission-error-analyzer", "docker-named-volume-vs-bind-mount", "docker-volume-mount-error-analyzer"],
    refs: ["bind-mounts", "install"],
    run: (o) => {
      const hp = path(o.str("hostPath", "/srv/app/data")!, "hostPath");
      const cp = path(o.str("containerPath", "/data")!, "containerPath");
      const lb = o.str("label", "Z", false, ["z", "Z"])!;
      const img = image(o.str("image", "nginx:1.27-alpine")!);
      return out(
        [
          "# 1. Is SELinux enforcing?",
          "getenforce",
          "# 2. Is the denial an SELinux denial? (needs the audit tools)",
          "sudo ausearch -m avc -ts recent | audit2why",
          "",
          `# 3. Fix for one run: let Docker relabel the directory (:${lb})`,
          `docker run --rm -v ${shq(`${hp}:${cp}:${lb}`)} ${img} ls ${shq(cp)}`,
          "",
          "# 4. Fix for a path you manage yourself: persistent file context, then apply it",
          `sudo semanage fcontext -a -t container_file_t '${hp}(/.*)?'`,
          `sudo restorecon -Rv ${shq(hp)}`,
          `ls -dZ ${shq(hp)}   # should show container_file_t`,
          "",
          "# Package that provides the container policy (installed with docker-ce on most systems):",
          "#   sudo dnf install -y container-selinux",
          "",
          "# Diagnostic only, do not leave it: switch to permissive until the next reboot to see whether SELinux is the cause.",
          "#   sudo setenforce 0   ...test...   sudo setenforce 1",
          "# Last resort for a single container (removes its SELinux confinement): --security-opt label=disable",
        ].join("\n"),
        "docker-selinux.sh",
        {},
        "text/x-shellscript",
      );
    },
  }),
  "docker-firewall-setup-generator": tool({
    kh: "ឧបករណ៍បង្កើតការកំណត់ firewall សម្រាប់ Docker",
    ov: [
      "Generates firewall rules for ufw, firewalld or plain iptables that restrict who can reach published container ports, using the DOCKER-USER chain that Docker keeps for your rules.",
      "បង្កើតច្បាប់ firewall សម្រាប់ ufw, firewalld ឬ iptables ធម្មតា ដែលកំណត់អ្នកអាចចូលដល់ច្រក container ដែលបាន publish ដោយប្រើ chain DOCKER-USER ដែល Docker រក្សាសម្រាប់ច្បាប់របស់អ្នក។",
    ],
    use: [
      "Use it because a published port is reachable from outside even when ufw or firewalld seems to block it.",
      "ប្រើវាព្រោះច្រកដែលបាន publish អាចចូលដល់ពីខាងក្រៅ ទោះ ufw ឬ firewalld ហាក់ដូចជាបិទ។",
    ],
    limit: lim(
      "iptables rules are not persistent by themselves and the exact behaviour depends on your Docker, nftables and firewalld versions. Test from another machine and keep console access in case you lock yourself out.",
      "ច្បាប់ iptables មិនជាប់លាប់ដោយខ្លួនឯងទេ ហើយអាកប្បកិរិយាពិតអាស្រ័យលើកំណែ Docker, nftables និង firewalld។ សាកល្បងពីម៉ាស៊ីនផ្សេង និងរក្សាសិទ្ធិចូល console ក្រែងលោចាក់សោខ្លួនឯង។",
      "generated",
    ),
    options: [
      se("tool", ["ufw", "firewalld", "iptables"], "iptables", "Firewall front end in use.", "firewall front end ដែលកំពុងប្រើ។"),
      tx("ports", "8080,8443", "Published host ports to restrict, comma separated.", "ច្រក host ដែលបាន publish ដែលត្រូវកំណត់ បំបែកដោយសញ្ញាក្បៀស។"),
      tx("source", "10.0.0.0/8", "Address range that may connect, in CIDR notation.", "ជួរអាសយដ្ឋានដែលអាចភ្ជាប់ក្នុងទម្រង់ CIDR។"),
      tx("iface", "eth0", "External network interface.", "network interface ខាងក្រៅ។"),
    ],
    samples: [{}, { tool: "firewalld", ports: "443", source: "192.168.1.0/24", iface: "ens3" }],
    related: ["docker-port-binding-error-analyzer", "docker-security-best-practices", "docker-network-reference"],
    refs: ["networking", "engine-security"],
    run: (o) => {
      const ports = items(o.str("ports", "")!, 50).map((p) => port(Number(p), "port"));
      if (!ports.length) invalid("ports");
      const src = cidr(o.str("source", "")!, "source");
      const iface = ident(o.str("iface", "eth0")!, "iface");
      const tl = o.str("tool", "iptables")!;
      const L = [
        `# Restrict published ports ${ports.join(", ")} to ${src}`,
        "# Docker's own rules run before ufw/firewalld rules for published ports, so the filter goes in DOCKER-USER.",
        "# Rules in DOCKER-USER see the packet after address translation: match the ORIGINAL destination port with conntrack.",
        "",
      ];
      if (tl === "firewalld") {
        for (const p of ports) {
          L.push(
            `sudo firewall-cmd --permanent --direct --add-rule ipv4 filter DOCKER-USER 0 -i ${iface} ! -s ${src} -p tcp -m conntrack --ctorigdstport ${p} --ctdir ORIGINAL -j DROP`,
          );
        }
        L.push("sudo firewall-cmd --reload", "sudo firewall-cmd --direct --get-all-rules");
      } else {
        L.push("# Order matters: DROP rules are inserted at position 1 one by one.");
        for (const p of ports)
          L.push(`sudo iptables -I DOCKER-USER -i ${iface} ! -s ${src} -p tcp -m conntrack --ctorigdstport ${p} --ctdir ORIGINAL -j DROP`);
        L.push("sudo iptables -L DOCKER-USER -n -v --line-numbers");
        if (tl === "ufw")
          L.push(
            "",
            "# ufw does not filter published container ports by itself. To keep these rules after a reboot, add them to /etc/ufw/after.rules inside the *filter section",
            "# (as '-A DOCKER-USER ...' lines) or install iptables-persistent. Host services (not containers) are filtered by ufw normally:",
            `sudo ufw allow from ${src} to any port 22 proto tcp`,
          );
        else
          L.push(
            "",
            "# Persist: Debian/Ubuntu: sudo apt-get install iptables-persistent && sudo netfilter-persistent save; RHEL: use the firewalld variant.",
          );
      }
      L.push(
        "",
        '# Alternative that needs no firewall rule: publish only on loopback, e.g. ports: ["127.0.0.1:8080:80"], and put a reverse proxy in front.',
      );
      return out(L.join("\n"), "docker-firewall.sh", { ports: ports.length }, "text/x-shellscript");
    },
  }),
  "docker-service-configuration-generator": tool({
    kh: "ឧបករណ៍បង្កើតការកំណត់ service Docker (daemon.json)",
    ov: [
      "Generates /etc/docker/daemon.json with log rotation, live-restore, data-root, registry mirrors and default address pools, plus the commands to validate and apply it.",
      "បង្កើត /etc/docker/daemon.json ជាមួយការបង្វិល log, live-restore, data-root, registry mirror និង address pool លំនាំដើម បូកពាក្យបញ្ជាផ្ទៀងផ្ទាត់ និងអនុវត្ត។",
    ],
    use: [
      "Use it to prevent logs from filling the disk and to move Docker's data to a bigger disk.",
      "ប្រើវាដើម្បីការពារ log មិនឱ្យពេញថាស និងផ្លាស់ទីទិន្នន័យ Docker ទៅថាសធំជាង។",
    ],
    limit: lim(
      "Changing data-root does not move existing images and volumes: stop Docker and copy the old directory first. Keys that conflict with flags in the systemd unit make dockerd refuse to start; validate before restarting.",
      "ការផ្លាស់ប្តូរ data-root មិនផ្លាស់ទី image និង volume ដែលមានស្រាប់ទេ៖ បញ្ឈប់ Docker ហើយចម្លងថតចាស់ជាមុន។ គន្លឹះដែលប៉ះទង្គិចជាមួយទង់ក្នុង unit systemd ធ្វើឱ្យ dockerd មិនចាប់ផ្តើម៖ ផ្ទៀងផ្ទាត់មុនចាប់ផ្តើមឡើងវិញ។",
      "generated",
    ),
    options: [
      tx("logMaxSize", "10m", "Maximum size of one log file (for example 10m).", "ទំហំអតិបរមានៃឯកសារ log មួយ (ឧទាហរណ៍ 10m)។"),
      nu("logMaxFile", 3, 1, 100, "Number of rotated log files to keep.", "ចំនួនឯកសារ log ដែលបានបង្វិលដែលត្រូវរក្សា។"),
      bo("liveRestore", true, "Keep containers running while the daemon restarts.", "រក្សា container ឱ្យដំណើរការពេល daemon ចាប់ផ្តើមឡើងវិញ។"),
      tx("dataRoot", "", "Optional data directory (default /var/lib/docker).", "ថតទិន្នន័យស្រេចចិត្ត (លំនាំដើម /var/lib/docker)។"),
      tx(
        "registryMirrors",
        "",
        "Optional registry mirrors (https URLs, comma separated).",
        "registry mirror ស្រេចចិត្ត (URL https បំបែកដោយសញ្ញាក្បៀស)។",
      ),
      tx(
        "poolBase",
        "",
        "Optional default address pool base in CIDR (for example 10.200.0.0/16).",
        "មូលដ្ឋាន address pool លំនាំដើមស្រេចចិត្តជា CIDR (ឧទាហរណ៍ 10.200.0.0/16)។",
      ),
      nu("poolSize", 24, 8, 30, "Subnet size cut from the pool (24 gives /24 networks).", "ទំហំ subnet កាត់ពី pool (24 ផ្តល់ network /24)។"),
    ],
    samples: [
      {},
      {
        logMaxSize: "50m",
        logMaxFile: 5,
        dataRoot: "/data/docker",
        registryMirrors: "https://mirror.example.com",
        poolBase: "10.200.0.0/16",
        poolSize: 24,
      },
    ],
    related: ["docker-engine-reference", "docker-logging-driver-reference", "docker-disk-space-error-analyzer"],
    refs: ["logging", "install"],
    run: (o) => {
      const size = o.str("logMaxSize", "10m")!;
      if (!/^\d{1,6}[kmg]$/.test(size)) invalid(`logMaxSize: ${size.slice(0, 20)}`);
      const cfg: Record<string, unknown> = {
        "log-driver": "json-file",
        "log-opts": { "max-size": size, "max-file": String(o.int("logMaxFile", 3, 1, 100)) },
      };
      if (o.bool("liveRestore", true)) cfg["live-restore"] = true;
      const dr = o.str("dataRoot", "")!;
      if (dr) cfg["data-root"] = path(dr, "dataRoot");
      const mirrors = items(o.str("registryMirrors", "")!, 10);
      for (const m of mirrors)
        if (!/^https:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[A-Za-z0-9._~/-]*)?$/.test(m)) invalid(`mirror: ${m.slice(0, 50)}`);
      if (mirrors.length) cfg["registry-mirrors"] = mirrors;
      const pb = o.str("poolBase", "")!;
      if (pb) cfg["default-address-pools"] = [{ base: cidr(pb, "poolBase"), size: o.int("poolSize", 24, 8, 30) }];
      return out(
        [
          "# /etc/docker/daemon.json",
          JSON.stringify(cfg, null, 2),
          "",
          "# Apply",
          "sudo cp -a /etc/docker/daemon.json /etc/docker/daemon.json.bak 2>/dev/null || true",
          "sudoedit /etc/docker/daemon.json          # paste the JSON above",
          "sudo dockerd --validate --config-file=/etc/docker/daemon.json",
          ...(dr
            ? [
                `# data-root changed: stop Docker and copy the old data first:  sudo systemctl stop docker && sudo rsync -aHAX /var/lib/docker/ ${shq(dr)}/`,
              ]
            : []),
          "sudo systemctl restart docker",
          "docker info --format '{{.LoggingDriver}} live-restore={{.LiveRestoreEnabled}}'",
          "",
          "# Log settings apply to containers created after the restart; recreate existing containers to pick them up.",
        ].join("\n"),
        "daemon.json.txt",
        {},
        "text/plain",
      );
    },
  }),
  "docker-installation-verification-script-generator": tool({
    kh: "ឧបករណ៍បង្កើតស្គ្រីបផ្ទៀងផ្ទាត់ការដំឡើង Docker",
    ov: [
      "Generates a script (bash or PowerShell) that checks the Docker installation: client and server versions, Compose and Buildx plugins, daemon settings and a hello-world run.",
      "បង្កើតស្គ្រីប (bash ឬ PowerShell) ដែលពិនិត្យការដំឡើង Docker៖ កំណែ client និង server, plugin Compose និង Buildx, ការកំណត់ daemon និងការដំណើរការ hello-world។",
    ],
    use: ["Use it after an installation or an upgrade, and in provisioning scripts.", "ប្រើវាក្រោយការដំឡើង ឬការធ្វើបច្ចុប្បន្នភាព និងក្នុងស្គ្រីបរៀបចំ។"],
    limit: lim(
      "The hello-world step pulls an image from Docker Hub, so it needs internet access; switch it off on an offline host. A passing script shows the basics work, not that your applications will.",
      "ជំហាន hello-world ទាញ image ពី Docker Hub ដូច្នេះត្រូវការអ៊ីនធឺណិត៖ បិទវាលើ host ក្រៅអ៊ីនធឺណិត។ ស្គ្រីបដែលជាប់បង្ហាញថាមូលដ្ឋានដំណើរការ មិនមែនថាកម្មវិធីរបស់អ្នកនឹងដំណើរការទេ។",
      "generated",
    ),
    options: [
      shellOpt,
      bo("runHello", true, "Run the hello-world container (needs internet access).", "ដំណើរការ container hello-world (ត្រូវការអ៊ីនធឺណិត)។"),
      bo("plugins", true, "Check the Compose and Buildx plugins.", "ពិនិត្យ plugin Compose និង Buildx។"),
    ],
    samples: [{}, { shell: "powershell", runHello: false }],
    related: [
      "docker-engine-installation-command-generator",
      "docker-system-diagnostic-script-generator",
      "docker-upgrade-script-generator",
    ],
    refs: ["install", "cli-reference"],
    run: (o) => {
      const f = o.str("shell", "bash") as Flavor;
      const s = new Script(f, "Docker installation check");
      s.docker("version");
      s.docker(
        "info",
        "--format",
        "server {{.ServerVersion}}, storage driver {{.Driver}}, cgroup {{.CgroupVersion}}, root {{.DockerRootDir}}",
      );
      if (o.bool("plugins", true)) {
        s.docker("compose", "version");
        s.docker("buildx", "version");
      }
      if (o.bool("runHello", true)) s.docker("run", "--rm", "hello-world");
      if (f === "bash") s.raw("systemctl is-enabled docker 2>/dev/null || true   # Linux with systemd: should print enabled");
      s.echo("Docker installation check finished.");
      return out(s.toString(), f === "bash" ? "docker-verify.sh" : "docker-verify.ps1");
    },
  }),
  "docker-upgrade-script-generator": tool({
    kh: "ឧបករណ៍បង្កើតស្គ្រីបធ្វើបច្ចុប្បន្នភាព Docker",
    ov: [
      "Generates a script that upgrades Docker Engine from the official repository: records the current state, backs up daemon.json, upgrades the packages and verifies the result.",
      "បង្កើតស្គ្រីបដែលធ្វើបច្ចុប្បន្នភាព Docker Engine ពី repository ផ្លូវការ៖ កត់ត្រាស្ថានភាពបច្ចុប្បន្ន បម្រុងទុក daemon.json ធ្វើបច្ចុប្បន្នភាពកញ្ចប់ និងផ្ទៀងផ្ទាត់លទ្ធផល។",
    ],
    use: ["Use it for planned maintenance on a single host.", "ប្រើវាសម្រាប់ការថែទាំដែលបានគ្រោងលើ host តែមួយ។"],
    limit: lim(
      "The daemon restarts during the upgrade, which stops containers unless live-restore is on. Read the release notes first and test on a non-production host; major upgrades can change defaults.",
      "daemon ចាប់ផ្តើមឡើងវិញក្នុងអំឡុងធ្វើបច្ចុប្បន្នភាព ដែលបញ្ឈប់ container លុះត្រាតែ live-restore បើក។ អានកំណត់ចំណាំចេញផ្សាយជាមុន និងសាកល្បងលើ host ដែលមិនមែន production៖ ការធ្វើបច្ចុប្បន្នភាពធំអាចផ្លាស់ប្តូរលំនាំដើម។",
      "generated",
    ),
    options: [
      distroOpt(),
      tx(
        "pinVersion",
        "",
        "Optional exact package version from apt-cache madison docker-ce or dnf list docker-ce --showduplicates; empty upgrades to the latest.",
        "កំណែកញ្ចប់ពិតប្រាកដស្រេចចិត្តពី apt-cache madison docker-ce ឬ dnf list docker-ce --showduplicates៖ ទទេធ្វើបច្ចុប្បន្នភាពទៅចុងក្រោយ។",
      ),
    ],
    samples: [{}, { distro: "fedora", pinVersion: "3:28.0.4-1.fc41" }],
    related: [
      "docker-installation-verification-script-generator",
      "docker-engine-installation-command-generator",
      "docker-production-deployment-reference",
    ],
    refs: ["install"],
    run: (o) => {
      const d = distroOf(o.str("distro", "ubuntu")!);
      const pin = o.str("pinVersion", "")!;
      if (pin && !/^[0-9A-Za-z.:~+_-]{1,80}$/.test(pin)) invalid(`pinVersion: ${pin.slice(0, 30)}`);
      const m = pm(d);
      const L = [
        "#!/usr/bin/env bash",
        `# Upgrade Docker Engine on ${DISTRO_LABEL[d]}.`,
        "set -euo pipefail",
        "",
        "# 1. Record the current state",
        "docker version --format 'before: client {{.Client.Version}} server {{.Server.Version}}'",
        "docker ps --format '{{.Names}}\\t{{.Status}}' | tee /tmp/docker-running-before.txt",
        "sudo cp -a /etc/docker/daemon.json /etc/docker/daemon.json.bak 2>/dev/null || true",
        "",
        "# 2. Upgrade (the daemon restarts; containers stop unless live-restore is enabled)",
        m.update,
        ...(pin
          ? [
              isApt(d)
                ? `${m.install} ${PKGS.filter((p) => p === "docker-ce" || p === "docker-ce-cli")
                    .map((p) => `${p}=${pin}`)
                    .join(" ")} containerd.io docker-buildx-plugin docker-compose-plugin`
                : `${m.install} ${PKGS.filter((p) => p === "docker-ce" || p === "docker-ce-cli")
                    .map((p) => `${p}-${pin}`)
                    .join(" ")} containerd.io docker-buildx-plugin docker-compose-plugin`,
            ]
          : [`${m.upgrade} ${PKGS.join(" ")}`]),
        "sudo systemctl restart docker",
        "",
        "# 3. Verify",
        "docker version --format 'after: client {{.Client.Version}} server {{.Server.Version}}'",
        "docker ps --format '{{.Names}}\\t{{.Status}}'",
        "diff <(sort /tmp/docker-running-before.txt) <(docker ps --format '{{.Names}}\\t{{.Status}}' | sort) || echo 'Some containers differ: check restart policies.'",
      ];
      return out(L.join("\n"), "docker-upgrade.sh", { distro: d }, "text/x-shellscript");
    },
  }),
  "docker-uninstallation-script-generator": tool({
    kh: "ឧបករណ៍បង្កើតស្គ្រីបលុប Docker",
    ov: [
      "Generates a script that removes the Docker Engine packages. Deleting images, containers and volumes is a separate, clearly marked step that stays commented out unless you tick both options.",
      "បង្កើតស្គ្រីបដែលលុបកញ្ចប់ Docker Engine។ ការលុប image, container និង volume ជាជំហានដាច់ដោយឡែកដែលសម្គាល់ច្បាស់ ហើយនៅជាចំណារ លុះត្រាតែអ្នកធីកទាំងពីរជម្រើស។",
    ],
    use: ["Use it to decommission a host or to reinstall from scratch.", "ប្រើវាដើម្បីបិទ host ឬដំឡើងឡើងវិញពីដើម។"],
    limit: lim(
      "Removing /var/lib/docker deletes every image, container and named volume on the host and cannot be undone: back up the volumes first. Only the preview commands and the package removal run unless you opt in.",
      "ការលុប /var/lib/docker លុបគ្រប់ image, container និង named volume លើ host ហើយមិនអាចមិនធ្វើវិញបានទេ៖ បម្រុងទុក volume ជាមុន។ មានតែពាក្យបញ្ជាមើលជាមុន និងការលុបកញ្ចប់ប៉ុណ្ណោះដែលដំណើរការ លុះត្រាតែអ្នកជ្រើស។",
      "destructive",
    ),
    options: [
      distroOpt(),
      bo(
        "removeData",
        false,
        "Include the commands that delete /var/lib/docker and /var/lib/containerd.",
        "រួមបញ្ចូលពាក្យបញ្ជាដែលលុប /var/lib/docker និង /var/lib/containerd។",
      ),
      bo(
        "confirm",
        false,
        "I understand this permanently deletes all Docker data on the host (needed together with the option above).",
        "ខ្ញុំយល់ថាវាលុបទិន្នន័យ Docker ទាំងអស់លើ host ជាអចិន្ត្រៃយ៍ (ត្រូវការរួមជាមួយជម្រើសខាងលើ)។",
      ),
    ],
    samples: [{}, { distro: "debian", removeData: true, confirm: true }],
    related: ["docker-volume-reference", "docker-backup-and-restore-reference", "docker-engine-installation-command-generator"],
    refs: ["install", "prune"],
    run: (o) => {
      const d = distroOf(o.str("distro", "ubuntu")!);
      const m = pm(d);
      const wipe = o.bool("removeData", false) && o.bool("confirm", false);
      const pre = wipe ? "" : "# ";
      return out(
        [
          "#!/usr/bin/env bash",
          `# Remove Docker Engine from ${DISTRO_LABEL[d]}.`,
          "set -euo pipefail",
          "",
          "# WARNING: read the preview first. Nothing below is run for you.",
          "# 1. Preview (read-only): what exists on this host",
          "docker ps -a",
          "docker volume ls",
          "docker system df",
          "# 2. Back up the volumes you need (see the Docker Backup and Restore Reference).",
          "",
          "# 3. Stop the services and remove the packages (data under /var/lib/docker is kept by this step)",
          "sudo systemctl stop docker.service docker.socket containerd.service",
          `${m.remove} ${PKGS.join(" ")} docker-ce-rootless-extras`,
          "",
          wipe
            ? "# 4. Delete ALL Docker data (you ticked both options). This cannot be undone."
            : "# 4. Delete ALL Docker data: left commented out. Tick both 'removeData' and 'confirm' to enable.",
          `${pre}sudo rm -rf /var/lib/docker /var/lib/containerd`,
          `${pre}sudo rm -f /etc/docker/daemon.json   # also removes your daemon settings`,
        ].join("\n"),
        "docker-uninstall.sh",
        { wipe },
        "text/x-shellscript",
      );
    },
  }),
};
