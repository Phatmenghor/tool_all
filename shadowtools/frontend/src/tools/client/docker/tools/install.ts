/* Docker Tools: installation and platform tools, part 1 (engine, plugins, Linux distributions, Desktop guides, WSL2). */
import { DISTROS, DISTRO_LABEL, repoInstall, distroOf, archOf, type Distro } from "../core/c-install";
import { bo, invalid, lim, nu, pick, se, tool, tx, type DockerOption, type DockerTool } from "../core/c-kit";
import { out } from "../core/spec";
import { installMore } from "./install-more";

const distroOpt = (def: Distro = "ubuntu"): DockerOption =>
  se("distro", DISTROS, def, "Linux distribution to install on.", "ការចែកចាយ Linux ដែលត្រូវដំឡើង។");
const flagOpts: DockerOption[] = [
  bo(
    "removeOld",
    true,
    "Remove unofficial conflicting packages first (docker.io, podman-docker and similar). Images and volumes are kept.",
    "ដកកញ្ចប់មិនផ្លូវការដែលប៉ះទង្គិចជាមុន (docker.io, podman-docker ។ល។)។ image និង volume ត្រូវបានរក្សា។",
  ),
  bo("enable", true, "Enable and start the docker service.", "បើក និងចាប់ផ្តើម service docker។"),
  bo(
    "addUser",
    false,
    "Add the current user to the docker group. The group is root-equivalent on the host.",
    "បន្ថែម user បច្ចុប្បន្នទៅក្រុម docker។ ក្រុមនេះស្មើ root លើ host។",
  ),
  bo("verify", true, "Finish with version checks and the hello-world container.", "បញ្ចប់ដោយការពិនិត្យកំណែ និង container hello-world។"),
];
const REFS = ["install", "engine-security", "rootless"];

function distroTool(d: Distro, kh: string, khUse: string): DockerTool {
  const name = DISTRO_LABEL[d];
  return tool({
    kh,
    ov: [
      `Generates a bash script that installs Docker Engine, the CLI, containerd, Buildx and the Compose plugin on ${name} from Docker's official repository.`,
      `បង្កើតស្គ្រីប bash ដែលដំឡើង Docker Engine, CLI, containerd, Buildx និង plugin Compose លើ ${name} ពី repository ផ្លូវការរបស់ Docker។`,
    ],
    use: [`Use it for a fresh ${name} server instead of copying commands from several pages.`, khUse],
    limit: lim(
      d === "rocky" || d === "almalinux"
        ? `${name} is not in Docker's list of supported distributions; the CentOS repository is used because the systems are binary compatible. Check the version support on docs.docker.com.`
        : `Follows the repository method of the Docker documentation for the current ${name} releases; release support changes, so confirm yours on docs.docker.com.`,
      d === "rocky" || d === "almalinux"
        ? `${name} មិនស្ថិតក្នុងបញ្ជីការចែកចាយដែល Docker គាំទ្រទេ៖ repository CentOS ត្រូវបានប្រើព្រោះប្រព័ន្ធត្រូវគ្នា binary។ ពិនិត្យការគាំទ្រកំណែលើ docs.docker.com។`
        : `ធ្វើតាមវិធី repository នៃឯកសារ Docker សម្រាប់ ${name} ចុងក្រោយ៖ ការគាំទ្រកំណែផ្លាស់ប្តូរ ដូច្នេះបញ្ជាក់របស់អ្នកលើ docs.docker.com។`,
      "generated",
    ),
    options: flagOpts,
    samples: [{}, { removeOld: false, addUser: true, verify: false }],
    related: [
      "docker-engine-installation-command-generator",
      "docker-installation-verification-script-generator",
      "docker-user-permission-setup-generator",
    ],
    refs: REFS,
    run: (o) =>
      out(
        repoInstall(d, {
          removeOld: o.bool("removeOld", true),
          addUser: o.bool("addUser", false),
          enable: o.bool("enable", true),
          verify: o.bool("verify", true),
        }).join("\n"),
        `install-docker-${d}.sh`,
        { distro: d },
        "text/x-shellscript",
      ),
  });
}

/** Plugin installer for Compose or Buildx: package manager or a checksum-verified binary in ~/.docker/cli-plugins. */
function pluginTool(kind: "compose" | "buildx"): DockerTool {
  const isC = kind === "compose";
  const cap = isC ? "Compose" : "Buildx";
  return tool({
    kh: isC ? "ឧបករណ៍បង្កើតពាក្យបញ្ជាដំឡើង Docker Compose" : "ឧបករណ៍បង្កើតពាក្យបញ្ជាដំឡើង Docker Buildx",
    ov: [
      `Generates commands that install the Docker ${cap} CLI plugin with the package manager, or by downloading a release binary into ~/.docker/cli-plugins and checking its SHA-256.`,
      `បង្កើតពាក្យបញ្ជាដែលដំឡើង plugin CLI ${cap} របស់ Docker ដោយ package manager ឬដោយទាញ binary ចេញផ្សាយចូល ~/.docker/cli-plugins ហើយពិនិត្យ SHA-256 របស់វា។`,
    ],
    use: [
      `Use it when the package repository is not available or you need a specific ${cap} version.`,
      `ប្រើវាពេល repository កញ្ចប់មិនមាន ឬអ្នកត្រូវការកំណែ ${cap} ជាក់លាក់។`,
    ],
    limit: lim(
      `The version number is yours to choose and was not looked up: check the releases page of docker/${isC ? "compose" : "buildx"} first. The checksum file name follows the project's current release layout.`,
      `លេខកំណែជាជម្រើសរបស់អ្នក ហើយមិនត្រូវបានស្វែងរកទេ៖ ពិនិត្យទំព័រ releases របស់ docker/${isC ? "compose" : "buildx"} ជាមុន។ ឈ្មោះឯកសារ checksum តាមប្លង់ចេញផ្សាយបច្ចុប្បន្នរបស់គម្រោង។`,
      "generated",
    ),
    options: [
      se(
        "method",
        ["package", "binary"],
        "package",
        "Install with the package manager (recommended) or from a release binary.",
        "ដំឡើងដោយ package manager (ណែនាំ) ឬពី binary ចេញផ្សាយ។",
      ),
      se("os", ["linux", "darwin"], "linux", "Operating system of the binary download.", "ប្រព័ន្ធប្រតិបត្តិការនៃការទាញ binary។"),
      se("arch", ["x86_64", "aarch64"], "x86_64", "CPU architecture of the binary download.", "architecture CPU នៃការទាញ binary។"),
      tx("version", isC ? "v2.35.1" : "v0.21.2", "Release tag to download, for example v2.35.1.", "tag ចេញផ្សាយដែលត្រូវទាញ ឧទាហរណ៍ v2.35.1។"),
      se(
        "scope",
        ["user", "system"],
        "user",
        "Install for the current user (~/.docker/cli-plugins) or for every user (/usr/local/lib/docker/cli-plugins).",
        "ដំឡើងសម្រាប់ user បច្ចុប្បន្ន (~/.docker/cli-plugins) ឬគ្រប់ user (/usr/local/lib/docker/cli-plugins)។",
      ),
    ],
    samples: [{}, { method: "binary", version: isC ? "v2.35.1" : "v0.21.2", arch: "aarch64", scope: "system" }],
    related: [
      "docker-engine-installation-command-generator",
      "docker-installation-verification-script-generator",
      isC ? "docker-compose-command-reference" : "docker-buildx-reference",
    ],
    refs: REFS,
    run: (o) => {
      const method = o.str("method", "package")!;
      if (method === "package")
        return out(
          [
            "# With Docker's repository configured (see the Docker Engine installation tool):",
            "# Debian and Ubuntu",
            `sudo apt-get update && sudo apt-get install -y docker-${kind}-plugin`,
            "# RHEL, Rocky, AlmaLinux, Fedora, CentOS Stream",
            `sudo dnf install -y docker-${kind}-plugin`,
            "",
            "# Check",
            `docker ${kind} version`,
          ].join("\n"),
          `install-${kind}.sh`,
        );
      const version = o.str("version", "")!;
      if (!/^v\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(version)) invalid(`version: ${version.slice(0, 30)}`);
      const os = o.str("os", "linux")!;
      const arch = archOf(o.str("arch", "x86_64")!);
      const dir = o.str("scope", "user") === "system" ? "/usr/local/lib/docker/cli-plugins" : "$HOME/.docker/cli-plugins";
      const sudo = o.str("scope", "user") === "system" ? "sudo " : "";
      const file = isC ? `docker-compose-${os}-${arch}` : `buildx-${version}.${os}-${arch === "x86_64" ? "amd64" : "arm64"}`;
      const base = `https://github.com/docker/${kind}/releases/download/${version}`;
      return out(
        [
          "#!/usr/bin/env bash",
          `# Install Docker ${cap} ${version} (${os}/${arch}) as a CLI plugin, verifying the SHA-256 first.`,
          "set -euo pipefail",
          `FILE=${file}`,
          'TMP="$(mktemp -d)"',
          "trap 'rm -rf \"$TMP\"' EXIT",
          `curl -fsSL -o "$TMP/$FILE" ${base}/$FILE`,
          `curl -fsSL -o "$TMP/checksums.txt" ${base}/checksums.txt`,
          `# The next line fails (and stops the script) if the file is missing from the list or the hash differs.`,
          '(cd "$TMP" && grep -F "$FILE" checksums.txt | sha256sum -c -)',
          `${sudo}mkdir -p "${dir}"`,
          `${sudo}install -m 0755 "$TMP/$FILE" "${dir}/docker-${kind}"`,
          `docker ${kind} version`,
        ].join("\n"),
        `install-${kind}-binary.sh`,
        { version },
        "text/x-shellscript",
      );
    },
  });
}

export const installTools: Record<string, DockerTool> = {
  "docker-engine-installation-command-generator": tool({
    kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជាដំឡើង Docker Engine",
    ov: [
      "Generates the installation commands for Docker Engine on a chosen Linux distribution: the official repository method, or Docker's convenience script with a dry-run first.",
      "បង្កើតពាក្យបញ្ជាដំឡើង Docker Engine លើការចែកចាយ Linux ដែលបានជ្រើស៖ វិធី repository ផ្លូវការ ឬស្គ្រីបងាយស្រួលរបស់ Docker ដោយ dry-run ជាមុន។",
    ],
    use: [
      "Use it to get a correct, reviewable install script for any supported distribution.",
      "ប្រើវាដើម្បីទទួលស្គ្រីបដំឡើងត្រឹមត្រូវ និងអាចពិនិត្យបានសម្រាប់ការចែកចាយណាមួយដែលគាំទ្រ។",
    ],
    limit: lim(
      "Linux only: for macOS and Windows use the Docker Desktop guides. The convenience script is meant for testing; for production use the repository method.",
      "សម្រាប់តែ Linux៖ សម្រាប់ macOS និង Windows ប្រើមគ្គុទ្ទេសក៍ Docker Desktop។ ស្គ្រីបងាយស្រួលសម្រាប់សាកល្បង៖ សម្រាប់ production ប្រើវិធី repository។",
      "generated",
    ),
    options: [
      distroOpt(),
      se(
        "method",
        ["repository", "convenience-script"],
        "repository",
        "Official repository (recommended) or Docker's get.docker.com convenience script.",
        "repository ផ្លូវការ (ណែនាំ) ឬស្គ្រីបងាយស្រួល get.docker.com របស់ Docker។",
      ),
      ...flagOpts,
    ],
    samples: [{}, { distro: "rocky", method: "repository", addUser: true }],
    related: [
      "docker-ubuntu-setup-generator",
      "docker-compose-installation-command-generator",
      "docker-installation-verification-script-generator",
    ],
    refs: REFS,
    run: (o) => {
      const d = distroOf(o.str("distro", "ubuntu")!);
      if (o.str("method", "repository") === "convenience-script")
        return out(
          [
            "#!/usr/bin/env bash",
            "# Docker's convenience script: for testing and development, not recommended for production.",
            "set -euo pipefail",
            "curl -fsSL https://get.docker.com -o get-docker.sh",
            "# 1. Read what it would do (nothing is installed by --dry-run).",
            "sh get-docker.sh --dry-run",
            "# 2. After reviewing the script and the dry-run output, run it:",
            "sudo sh get-docker.sh",
          ].join("\n"),
          "get-docker.sh.txt",
          { distro: d },
          "text/x-shellscript",
        );
      return out(
        repoInstall(d, {
          removeOld: o.bool("removeOld", true),
          addUser: o.bool("addUser", false),
          enable: o.bool("enable", true),
          verify: o.bool("verify", true),
        }).join("\n"),
        `install-docker-${d}.sh`,
        { distro: d },
        "text/x-shellscript",
      );
    },
  }),
  "docker-compose-installation-command-generator": pluginTool("compose"),
  "docker-buildx-installation-command-generator": pluginTool("buildx"),
  "docker-ubuntu-setup-generator": distroTool(
    "ubuntu",
    "ឧបករណ៍បង្កើតស្គ្រីបរៀបចំ Docker លើ Ubuntu",
    "ប្រើវាសម្រាប់ server Ubuntu ថ្មី ជំនួសការចម្លងពាក្យបញ្ជាពីទំព័រជាច្រើន។",
  ),
  "docker-debian-setup-generator": distroTool(
    "debian",
    "ឧបករណ៍បង្កើតស្គ្រីបរៀបចំ Docker លើ Debian",
    "ប្រើវាសម្រាប់ server Debian ថ្មី ជំនួសការចម្លងពាក្យបញ្ជាពីទំព័រជាច្រើន។",
  ),
  "docker-rhel-setup-generator": distroTool(
    "rhel",
    "ឧបករណ៍បង្កើតស្គ្រីបរៀបចំ Docker លើ RHEL",
    "ប្រើវាសម្រាប់ server Red Hat Enterprise Linux ថ្មី ជំនួសការចម្លងពាក្យបញ្ជាពីទំព័រជាច្រើន។",
  ),
  "docker-rocky-linux-setup-generator": distroTool(
    "rocky",
    "ឧបករណ៍បង្កើតស្គ្រីបរៀបចំ Docker លើ Rocky Linux",
    "ប្រើវាសម្រាប់ server Rocky Linux ថ្មី ជំនួសការចម្លងពាក្យបញ្ជាពីទំព័រជាច្រើន។",
  ),
  "docker-almalinux-setup-generator": distroTool(
    "almalinux",
    "ឧបករណ៍បង្កើតស្គ្រីបរៀបចំ Docker លើ AlmaLinux",
    "ប្រើវាសម្រាប់ server AlmaLinux ថ្មី ជំនួសការចម្លងពាក្យបញ្ជាពីទំព័រជាច្រើន។",
  ),
  "docker-fedora-setup-generator": distroTool(
    "fedora",
    "ឧបករណ៍បង្កើតស្គ្រីបរៀបចំ Docker លើ Fedora",
    "ប្រើវាសម្រាប់ Fedora ថ្មី ជំនួសការចម្លងពាក្យបញ្ជាពីទំព័រជាច្រើន។",
  ),
  "docker-centos-stream-setup-generator": distroTool(
    "centos",
    "ឧបករណ៍បង្កើតស្គ្រីបរៀបចំ Docker លើ CentOS Stream",
    "ប្រើវាសម្រាប់ server CentOS Stream ថ្មី ជំនួសការចម្លងពាក្យបញ្ជាពីទំព័រជាច្រើន។",
  ),
  "docker-windows-setup-guide-generator": tool({
    kh: "ឧបករណ៍បង្កើតមគ្គុទ្ទេសក៍រៀបចំ Docker លើ Windows",
    ov: [
      "Generates a step-by-step Docker Desktop setup guide for Windows with the WSL 2 or Hyper-V backend and the PowerShell commands for each step.",
      "បង្កើតមគ្គុទ្ទេសក៍រៀបចំ Docker Desktop ជំហានម្តងមួយៗសម្រាប់ Windows ជាមួយ backend WSL 2 ឬ Hyper-V និងពាក្យបញ្ជា PowerShell សម្រាប់ជំហាននីមួយៗ។",
    ],
    use: [
      "Use it to prepare a Windows PC for Linux containers or to explain the steps to a teammate.",
      "ប្រើវាដើម្បីរៀបចំ PC Windows សម្រាប់ Linux container ឬពន្យល់ជំហានដល់មិត្តរួមក្រុម។",
    ],
    limit: lim(
      "Docker Desktop has its own license terms: larger companies may need a paid subscription. Windows containers (not Linux containers) need Windows Server or a Pro/Enterprise edition and are a separate setup.",
      "Docker Desktop មានលក្ខខណ្ឌអាជ្ញាប័ណ្ណផ្ទាល់ខ្លួន៖ ក្រុមហ៊ុនធំៗអាចត្រូវការការជាវបង់ប្រាក់។ Windows container (មិនមែន Linux container) ត្រូវការ Windows Server ឬកំណែ Pro/Enterprise ហើយជាការរៀបចំដាច់ដោយឡែក។",
      "generated",
    ),
    options: [
      se(
        "backend",
        ["wsl2", "hyper-v"],
        "wsl2",
        "Docker Desktop backend: WSL 2 (recommended, also for Windows Home) or Hyper-V (Pro, Enterprise, Education).",
        "backend របស់ Docker Desktop៖ WSL 2 (ណែនាំ ក៏សម្រាប់ Windows Home) ឬ Hyper-V (Pro, Enterprise, Education)។",
      ),
      se(
        "installer",
        ["winget", "download"],
        "winget",
        "Install with winget or from the installer download.",
        "ដំឡើងដោយ winget ឬពីឯកសារដំឡើងដែលទាញយក។",
      ),
    ],
    samples: [{}, { backend: "hyper-v", installer: "download" }],
    related: [
      "docker-wsl2-configuration-generator",
      "docker-macos-setup-guide-generator",
      "docker-installation-verification-script-generator",
    ],
    refs: ["desktop-windows", "desktop-wsl", "install"],
    run: (o) => {
      const wsl = o.str("backend", "wsl2") === "wsl2";
      const L = [
        "# Docker Desktop on Windows",
        "",
        "## 1. Requirements",
        "- 64-bit Windows 10 or 11 with virtualization enabled in the firmware (check Task Manager, Performance, CPU: Virtualization Enabled).",
        wsl
          ? "- WSL 2 (works on Home, Pro, Enterprise and Education)."
          : "- Windows Pro, Enterprise or Education with the Hyper-V feature (not available on Home).",
        "",
        "## 2. Prepare the backend (PowerShell as Administrator)",
        ...(wsl
          ? ["```powershell", "wsl --install", "wsl --update", "wsl --status", "```", "Restart Windows if asked."]
          : ["```powershell", "Enable-WindowsOptionalFeature -Online -FeatureName Microsoft-Hyper-V -All", "```", "Restart Windows."]),
        "",
        "## 3. Install Docker Desktop",
        ...(o.str("installer", "winget") === "winget"
          ? ["```powershell", "winget install -e --id Docker.DockerDesktop", "```"]
          : [
              "Download Docker Desktop Installer.exe from https://docs.docker.com/desktop/setup/install/windows-install/ and run it.",
              wsl ? "Keep 'Use WSL 2 instead of Hyper-V' ticked." : "Untick 'Use WSL 2 instead of Hyper-V'.",
            ]),
        "Start Docker Desktop and accept the license agreement. Wait for the whale icon to report that Docker is running.",
        "",
        "## 4. Verify (PowerShell)",
        "```powershell",
        "docker version",
        "docker compose version",
        "docker run --rm hello-world",
        "```",
        "",
        "## 5. Good to know",
        '- Paths in bind mounts: use `${PWD}` in PowerShell (`-v "${PWD}:/app"`), `%cd%` in cmd, or /c/Users/... in Git Bash. Keep project files inside the WSL file system for speed.',
        "- From a container, the host is reachable as host.docker.internal.",
        wsl
          ? "- Limit memory and CPUs for the WSL 2 VM with a .wslconfig file (see the WSL2 configuration tool)."
          : "- Memory and CPU limits are set in Docker Desktop, Settings, Resources.",
        "- Switching to Windows containers: right-click the tray icon, Switch to Windows containers (needs Pro or higher).",
        "- Docker Desktop's license may require a paid plan for larger organizations: check docker.com/pricing.",
      ];
      return out(L.join("\n"), "docker-windows-setup.md", { backend: o.str("backend", "wsl2") }, "text/markdown");
    },
  }),
  "docker-macos-setup-guide-generator": tool({
    kh: "ឧបករណ៍បង្កើតមគ្គុទ្ទេសក៍រៀបចំ Docker លើ macOS",
    ov: [
      "Generates a step-by-step Docker Desktop setup guide for macOS on Apple silicon or Intel, with Homebrew or the installer and a check of the result.",
      "បង្កើតមគ្គុទ្ទេសក៍រៀបចំ Docker Desktop ជំហានម្តងមួយៗសម្រាប់ macOS លើ Apple silicon ឬ Intel ជាមួយ Homebrew ឬឯកសារដំឡើង និងការពិនិត្យលទ្ធផល។",
    ],
    use: [
      "Use it to set up a Mac for container development, including amd64 images on Apple silicon.",
      "ប្រើវាដើម្បីរៀបចំ Mac សម្រាប់ការអភិវឌ្ឍ container រួមទាំង image amd64 លើ Apple silicon។",
    ],
    limit: lim(
      "Docker Desktop has its own license terms for larger organizations. Running amd64 images on Apple silicon uses emulation and can be slow or behave differently from a native server.",
      "Docker Desktop មានលក្ខខណ្ឌអាជ្ញាប័ណ្ណសម្រាប់អង្គការធំៗ។ ការដំណើរការ image amd64 លើ Apple silicon ប្រើ emulation ហើយអាចយឺត ឬដំណើរការខុសពី server ដើម។",
      "generated",
    ),
    options: [
      se(
        "chip",
        ["apple-silicon", "intel"],
        "apple-silicon",
        "Mac processor: Apple silicon (M-series) or Intel.",
        "ដំណើរការ Mac៖ Apple silicon (M-series) ឬ Intel។",
      ),
      se(
        "installer",
        ["homebrew", "dmg"],
        "homebrew",
        "Install with Homebrew or from the .dmg download.",
        "ដំឡើងដោយ Homebrew ឬពី .dmg ដែលទាញយក។",
      ),
    ],
    samples: [{}, { chip: "intel", installer: "dmg" }],
    related: ["docker-windows-setup-guide-generator", "docker-installation-verification-script-generator", "docker-vs-podman"],
    refs: ["desktop-mac", "install"],
    run: (o) => {
      const si = o.str("chip", "apple-silicon") === "apple-silicon";
      const L = [
        pick(["# Docker Desktop on macOS", "# Docker Desktop លើ macOS"]),
        "",
        pick(["## 1. Install", "## 1. ដំឡើង"]),
        ...(o.str("installer", "homebrew") === "homebrew"
          ? ["```bash", "brew install --cask docker", "```"]
          : [
              pick([
                `Download the ${si ? "Apple silicon" : "Intel"} .dmg from https://docs.docker.com/desktop/setup/install/mac-install/, open it and drag Docker to Applications.`,
                `ទាញយកឯកសារ .dmg សម្រាប់ ${si ? "Apple silicon" : "Intel"} ពី https://docs.docker.com/desktop/setup/install/mac-install/ រួចបើកឯកសារ ហើយអូស Docker ទៅថត Applications។`,
              ]),
            ]),
        pick([
          "Open Docker from Applications and accept the license agreement. Wait for the whale icon to report that Docker is running.",
          "បើក Docker ពីថត Applications ហើយយល់ព្រមតាមលក្ខខណ្ឌអាជ្ញាប័ណ្ណ។ រង់ចាំរហូតដល់រូបត្រីបាឡែនបង្ហាញថា Docker កំពុងដំណើរការ។",
        ]),
        "",
        ...(si
          ? [
              pick(["## 2. Apple silicon: Rosetta (only for amd64 images)", "## 2. Apple silicon៖ Rosetta (សម្រាប់តែ image amd64)"]),
              "```bash",
              "softwareupdate --install-rosetta --agree-to-license",
              "```",
              pick([
                "Docker Desktop's setting 'Use Rosetta for x86_64/amd64 emulation' makes amd64 images faster.",
                "ការកំណត់ Use Rosetta for x86_64/amd64 emulation ក្នុង Docker Desktop ជួយឱ្យ image amd64 ដំណើរការលឿនជាងមុន។",
              ]),
              "",
            ]
          : []),
        pick([`## ${si ? "3" : "2"}. Verify`, `## ${si ? "3" : "2"}. ផ្ទៀងផ្ទាត់`]),
        "```bash",
        "docker version",
        "docker compose version",
        "docker run --rm hello-world",
        si
          ? pick([
              "docker run --rm --platform linux/amd64 alpine uname -m   # x86_64 under emulation",
              "docker run --rm --platform linux/amd64 alpine uname -m   # ត្រាប់តាមស្ថាបត្យកម្ម x86_64",
            ])
          : "docker run --rm alpine uname -m",
        "```",
        "",
        pick(["## Good to know", "## ចំណុចគួរដឹង"]),
        pick([
          "- Docker runs in a Linux virtual machine: set memory, CPUs and disk in Settings, Resources.",
          "- Docker ដំណើរការក្នុងម៉ាស៊ីននិម្មិត Linux។ កំណត់អង្គចងចាំ CPU និងថាសក្នុង Settings > Resources។",
        ]),
        pick([
          "- Bind mounts cross the VM boundary and are slower than named volumes; prefer volumes for databases and node_modules.",
          "- Bind mount ឆ្លងកាត់ព្រំដែនម៉ាស៊ីននិម្មិត ហើយយឺតជាង named volume។ សម្រាប់មូលដ្ឋានទិន្នន័យ និង node_modules គួរប្រើ volume។",
        ]),
        pick([
          "- --network host is limited because the host is the VM; publish ports with -p. Containers reach your Mac as host.docker.internal.",
          "- ជម្រើស --network host មានដែនកំណត់ ព្រោះ host ជាម៉ាស៊ីននិម្មិត។ ប្រើ -p ដើម្បីបើកច្រក។ Container អាចភ្ជាប់ទៅ Mac របស់អ្នកតាម host.docker.internal។",
        ]),
        pick([
          "- Alternatives with the same CLI: Colima, Rancher Desktop, Podman Desktop.",
          "- ជម្រើសផ្សេងទៀតដែលប្រើ CLI ដូចគ្នា៖ Colima, Rancher Desktop និង Podman Desktop។",
        ]),
      ];
      return out(L.join("\n"), "docker-macos-setup.md", { chip: o.str("chip", "apple-silicon") }, "text/markdown");
    },
  }),
  "docker-wsl2-configuration-generator": tool({
    kh: "ឧបករណ៍បង្កើតការកំណត់ WSL2 សម្រាប់ Docker",
    ov: [
      "Generates the .wslconfig (limits for the WSL 2 virtual machine that Docker Desktop uses) and the optional /etc/wsl.conf for a distribution.",
      "បង្កើត .wslconfig (ដែនកំណត់សម្រាប់ម៉ាស៊ីននិម្មិត WSL 2 ដែល Docker Desktop ប្រើ) និង /etc/wsl.conf ស្រេចចិត្តសម្រាប់ការចែកចាយ។",
    ],
    use: [
      "Use it when Docker on Windows uses too much memory or when you need systemd inside WSL.",
      "ប្រើវាពេល Docker លើ Windows ប្រើអង្គចងចាំច្រើនពេក ឬពេលត្រូវការ systemd ក្នុង WSL។",
    ],
    limit: lim(
      "The file goes in your Windows user profile (%UserProfile%\\.wslconfig) and applies after wsl --shutdown. networkingMode=mirrored needs a recent Windows 11 and WSL version.",
      "ឯកសារដាក់ក្នុងប្រូហ្វាល user Windows របស់អ្នក (%UserProfile%\\.wslconfig) ហើយមានប្រសិទ្ធភាពបន្ទាប់ពី wsl --shutdown។ networkingMode=mirrored ត្រូវការ Windows 11 និងកំណែ WSL ថ្មីៗ។",
      "generated",
    ),
    options: [
      nu("memory", 8, 1, 1024, "Memory limit for the WSL 2 VM in GB.", "ដែនកំណត់អង្គចងចាំសម្រាប់ VM WSL 2 គិតជា GB។"),
      nu("processors", 4, 1, 256, "Number of virtual processors for the WSL 2 VM.", "ចំនួនដំណើរការនិម្មិតសម្រាប់ VM WSL 2។"),
      nu("swap", 2, 0, 1024, "Swap size in GB (0 disables swap).", "ទំហំ swap គិតជា GB (0 បិទ swap)។"),
      se(
        "networkingMode",
        ["nat", "mirrored"],
        "nat",
        "WSL networking: NAT (default) or mirrored (shares the Windows network interfaces).",
        "បណ្តាញ WSL៖ NAT (លំនាំដើម) ឬ mirrored (ចែករំលែក interface បណ្តាញរបស់ Windows)។",
      ),
      bo(
        "systemd",
        true,
        "Also generate /etc/wsl.conf with systemd enabled (for running dockerd inside a distribution).",
        "បង្កើត /etc/wsl.conf ជាមួយ systemd បើកផងដែរ (សម្រាប់ដំណើរការ dockerd ក្នុងការចែកចាយ)។",
      ),
    ],
    samples: [{}, { memory: 12, processors: 6, swap: 0, networkingMode: "mirrored", systemd: false }],
    related: [
      "docker-windows-setup-guide-generator",
      "docker-resource-limit-reference",
      "docker-installation-verification-script-generator",
    ],
    refs: ["desktop-wsl", "desktop-windows"],
    run: (o) => {
      const L = [
        "# %UserProfile%\\.wslconfig",
        "[wsl2]",
        `memory=${o.int("memory", 8, 1, 1024)}GB`,
        `processors=${o.int("processors", 4, 1, 256)}`,
        `swap=${o.int("swap", 2, 0, 1024)}GB`,
        ...(o.str("networkingMode", "nat") === "mirrored" ? ["networkingMode=mirrored"] : []),
        "",
        "# Apply: PowerShell",
        "#   wsl --shutdown",
        "#   (then start Docker Desktop or your distribution again)",
      ];
      if (o.bool("systemd", true))
        L.push(
          "",
          "# /etc/wsl.conf inside the distribution",
          "[boot]",
          "systemd=true",
          "",
          "[automount]",
          "enabled=true",
          'options="metadata"',
        );
      return out(L.join("\n"), "wslconfig.txt", {}, "text/plain");
    },
  }),
  ...installMore,
};
