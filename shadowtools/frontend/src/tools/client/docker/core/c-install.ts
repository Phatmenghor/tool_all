/* Installation data and script builders for Docker Engine on the supported Linux distributions (agent C). */
import { invalid } from "./c-kit";

export type Distro = "ubuntu" | "debian" | "rhel" | "rocky" | "almalinux" | "fedora" | "centos";
export const DISTROS: readonly Distro[] = ["ubuntu", "debian", "rhel", "rocky", "almalinux", "fedora", "centos"];
export const DISTRO_LABEL: Record<Distro, string> = {
  ubuntu: "Ubuntu",
  debian: "Debian",
  rhel: "Red Hat Enterprise Linux",
  rocky: "Rocky Linux",
  almalinux: "AlmaLinux",
  fedora: "Fedora",
  centos: "CentOS Stream",
};
export const isApt = (d: Distro) => d === "ubuntu" || d === "debian";
/** Docker publishes repositories for ubuntu, debian, rhel, fedora and centos; Rocky and Alma use the CentOS repository (compatible, not officially listed). */
export const repoName = (d: Distro): string => (d === "rocky" || d === "almalinux" ? "centos" : d);
export const PKGS = ["docker-ce", "docker-ce-cli", "containerd.io", "docker-buildx-plugin", "docker-compose-plugin"] as const;

export function distroOf(v: string): Distro {
  if ((DISTROS as readonly string[]).includes(v)) return v as Distro;
  return invalid(`distribution: ${v.slice(0, 40)}`);
}

export interface InstallOpts {
  removeOld: boolean;
  addUser: boolean;
  enable: boolean;
  verify: boolean;
}

/** The documented repository installation for one distribution, as bash lines. */
export function repoInstall(d: Distro, o: InstallOpts): string[] {
  const L: string[] = [
    "#!/usr/bin/env bash",
    `# Install Docker Engine on ${DISTRO_LABEL[d]} from Docker's official repository.`,
    "# Review before running. Needs sudo. Based on docs.docker.com/engine/install/.",
    "set -euo pipefail",
    "",
  ];
  if (isApt(d)) {
    if (o.removeOld) {
      L.push(
        "# 1. Remove unofficial packages that conflict (images, containers and volumes under /var/lib/docker are kept).",
        "for pkg in docker.io docker-doc docker-compose docker-compose-v2 podman-docker containerd runc; do",
        '  sudo apt-get remove -y "$pkg" || true',
        "done",
        "",
      );
    }
    L.push(
      "# 2. Add Docker's apt repository.",
      "sudo apt-get update",
      "sudo apt-get install -y ca-certificates curl",
      "sudo install -m 0755 -d /etc/apt/keyrings",
      `sudo curl -fsSL https://download.docker.com/linux/${d}/gpg -o /etc/apt/keyrings/docker.asc`,
      "sudo chmod a+r /etc/apt/keyrings/docker.asc",
      d === "ubuntu"
        ? 'echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null'
        : 'echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null',
      "sudo apt-get update",
      "",
      "# 3. Install the engine, CLI, containerd, Buildx and Compose plugins.",
      `sudo apt-get install -y ${PKGS.join(" ")}`,
    );
  } else {
    const repo = repoName(d);
    if (o.removeOld) {
      L.push(
        "# 1. Remove unofficial packages that conflict (data under /var/lib/docker is kept).",
        "sudo dnf remove -y docker docker-client docker-client-latest docker-common docker-latest docker-latest-logrotate docker-logrotate docker-engine podman runc || true",
        "",
      );
    }
    if (d === "rocky" || d === "almalinux")
      L.push(`# ${DISTRO_LABEL[d]} is RHEL-compatible: Docker documents RHEL and CentOS; the CentOS repository is used here.`);
    L.push(
      "# 2. Add Docker's yum repository.",
      "sudo dnf -y install dnf-plugins-core",
      d === "fedora"
        ? "sudo dnf config-manager addrepo --from-repofile=https://download.docker.com/linux/fedora/docker-ce.repo   # dnf5 (Fedora 41 and later)"
        : `sudo dnf config-manager --add-repo https://download.docker.com/linux/${repo}/docker-ce.repo`,
      "",
      "# 3. Install the engine, CLI, containerd, Buildx and Compose plugins (accept the GPG key after checking its fingerprint).",
      `sudo dnf install -y ${PKGS.join(" ")}`,
    );
  }
  L.push("");
  if (o.enable) L.push("# 4. Start Docker now and at boot.", "sudo systemctl enable --now docker", "");
  if (o.addUser)
    L.push(
      "# 5. Optional: run docker without sudo. WARNING: members of the docker group have root-equivalent access to this host.",
      'sudo usermod -aG docker "$USER"',
      "# Log out and in again (or run: newgrp docker) for the group to apply.",
      "",
    );
  if (o.verify) L.push("# Verify.", "sudo docker version", "sudo docker compose version", "sudo docker run --rm hello-world");
  return L;
}

/** Package manager commands used by the offline, upgrade and uninstall tools. */
export function pm(d: Distro) {
  return isApt(d)
    ? {
        name: "apt" as const,
        install: "sudo apt-get install -y",
        upgrade: "sudo apt-get install -y --only-upgrade",
        remove: "sudo apt-get purge -y",
        update: "sudo apt-get update",
      }
    : {
        name: "dnf" as const,
        install: "sudo dnf install -y",
        upgrade: "sudo dnf upgrade -y",
        remove: "sudo dnf remove -y",
        update: "sudo dnf makecache",
      };
}

const ARCH: Record<string, string> = { x86_64: "x86_64", amd64: "x86_64", aarch64: "aarch64", arm64: "aarch64" };
export const archOf = (a: string): string => ARCH[a] ?? invalid(`architecture: ${a.slice(0, 20)}`);
