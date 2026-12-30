/* Official references by key (tools list the keys in `refs`). Only URLs of long-lived primary sources. Append-only: ask agent E to add a key before a tool uses it. */
import type { Pair } from "./spec";

const docs = (path: string, en: string, kh: string): { label: Pair; url: string } => ({
  label: [`Docker docs: ${en}`, `ឯកសារ Docker: ${kh}`],
  url: `https://docs.docker.com/${path}`,
});

export const LINKS: Record<string, { label: Pair; url: string }> = {
  "dockerfile-reference": docs("reference/dockerfile/", "Dockerfile reference", "ឯកសារយោង Dockerfile"),
  "dockerfile-best-practices": docs("build/building/best-practices/", "Building best practices", "ការអនុវត្តល្អបំផុតក្នុងការ build"),
  "multi-stage": docs("build/building/multi-stage/", "Multi-stage builds", "multi-stage build"),
  "build-cache": docs("build/cache/", "Build cache", "ឃ្លាំងសម្ងាត់ build"),
  buildkit: docs("build/buildkit/", "BuildKit", "BuildKit"),
  "build-checks": docs("build/checks/", "Build checks", "ការត្រួតពិនិត្យ build"),
  "cli-reference": docs("reference/cli/docker/", "docker CLI reference", "ឯកសារយោង docker CLI"),
  "run-reference": docs("reference/cli/docker/container/run/", "docker container run", "docker container run"),
  "compose-spec": { label: ["Compose Specification", "លក្ខណៈបច្ចេកទេស Compose"], url: "https://compose-spec.io/" },
  "compose-file": docs("reference/compose-file/", "Compose file reference", "ឯកសារយោងឯកសារ Compose"),
  "compose-cli": docs("reference/cli/docker/compose/", "docker compose", "docker compose"),
  "compose-profiles": docs("compose/how-tos/profiles/", "Compose profiles", "Compose profiles"),
  "compose-env": docs("compose/how-tos/environment-variables/", "Environment variables in Compose", "អថេរបរិស្ថានក្នុង Compose"),
  "compose-secrets": docs("compose/how-tos/use-secrets/", "Secrets in Compose", "អាថ៌កំបាំងក្នុង Compose"),
  "compose-watch": docs("compose/how-tos/file-watch/", "Compose watch", "Compose watch"),
  networking: docs("engine/network/", "Networking overview", "ទិដ្ឋភាពទូទៅបណ្តាញ"),
  volumes: docs("engine/storage/volumes/", "Volumes", "Volumes"),
  "bind-mounts": docs("engine/storage/bind-mounts/", "Bind mounts", "Bind mounts"),
  tmpfs: docs("engine/storage/tmpfs/", "tmpfs mounts", "tmpfs mounts"),
  "engine-security": docs("engine/security/", "Docker Engine security", "សុវត្ថិភាព Docker Engine"),
  rootless: docs("engine/security/rootless/", "Rootless mode", "Rootless mode"),
  "resource-constraints": docs("engine/containers/resource_constraints/", "Resource constraints", "ការកំណត់ធនធាន"),
  logging: docs("engine/logging/configure/", "Logging drivers", "Logging drivers"),
  prune: docs("engine/manage-resources/pruning/", "Prune unused objects", "សម្អាតវត្ថុមិនប្រើ"),
  swarm: docs("engine/swarm/", "Swarm mode", "Swarm mode"),
  "swarm-secrets": docs("engine/swarm/secrets/", "Swarm secrets", "Swarm secrets"),
  "docker-hub": docs("docker-hub/", "Docker Hub", "Docker Hub"),
  "login-reference": docs("reference/cli/docker/login/", "docker login (--password-stdin)", "docker login (--password-stdin)"),
  install: docs("engine/install/", "Install Docker Engine", "ដំឡើង Docker Engine"),
  "desktop-mac": docs("desktop/setup/install/mac-install/", "Docker Desktop for Mac", "Docker Desktop សម្រាប់ Mac"),
  "desktop-windows": docs("desktop/setup/install/windows-install/", "Docker Desktop for Windows", "Docker Desktop សម្រាប់ Windows"),
  "desktop-wsl": docs("desktop/features/wsl/", "Docker Desktop WSL 2 backend", "Docker Desktop WSL 2 backend"),
  "docker-scout": docs("scout/", "Docker Scout", "Docker Scout"),
  "github-actions": docs("build/ci/github-actions/", "Docker build in GitHub Actions", "Docker build ក្នុង GitHub Actions"),
  "oci-image-spec": {
    label: ["OCI Image Format Specification", "លក្ខណៈបច្ចេកទេសទម្រង់រូបភាព OCI"],
    url: "https://github.com/opencontainers/image-spec",
  },
  "oci-distribution-spec": {
    label: ["OCI Distribution Specification", "លក្ខណៈបច្ចេកទេស OCI Distribution"],
    url: "https://github.com/opencontainers/distribution-spec",
  },
  "oci-runtime-spec": {
    label: ["OCI Runtime Specification", "លក្ខណៈបច្ចេកទេស OCI Runtime"],
    url: "https://github.com/opencontainers/runtime-spec",
  },
  "oci-annotations": {
    label: ["OCI image annotations", "ចំណារពន្យល់រូបភាព OCI"],
    url: "https://github.com/opencontainers/image-spec/blob/main/annotations.md",
  },
  podman: { label: ["Podman documentation", "ឯកសារ Podman"], url: "https://docs.podman.io/" },
  kubernetes: { label: ["Kubernetes documentation", "ឯកសារ Kubernetes"], url: "https://kubernetes.io/docs/home/" },
  helm: { label: ["Helm documentation", "ឯកសារ Helm"], url: "https://helm.sh/docs/" },
  rfc3986: { label: ["RFC 3986: URI Generic Syntax", "RFC 3986: វាក្យសម្ព័ន្ធទូទៅនៃ URI"], url: "https://www.rfc-editor.org/rfc/rfc3986" },
  "yaml-spec": { label: ["YAML 1.2 specification", "លក្ខណៈបច្ចេកទេស YAML 1.2"], url: "https://yaml.org/spec/1.2.2/" },
  "daemon-json": {
    label: ["Docker daemon configuration (daemon.json)", "ការកំណត់ Docker daemon (daemon.json)"],
    url: "https://docs.docker.com/reference/cli/dockerd/#daemon-configuration-file",
  },
  seccomp: {
    label: ["Docker: seccomp security profiles", "Docker: ប្រូហ្វាល់សុវត្ថិភាព seccomp"],
    url: "https://docs.docker.com/engine/security/seccomp/",
  },
  apparmor: {
    label: ["Docker: AppArmor security profiles", "Docker: ប្រូហ្វាល់សុវត្ថិភាព AppArmor"],
    url: "https://docs.docker.com/engine/security/apparmor/",
  },
  "content-trust": { label: ["Docker Content Trust", "Docker Content Trust"], url: "https://docs.docker.com/engine/security/trust/" },
  "protect-access": {
    label: ["Docker: protect the daemon socket (TLS)", "Docker: ការពារ socket របស់ daemon (TLS)"],
    url: "https://docs.docker.com/engine/security/protect-access/",
  },
  "storage-drivers": {
    label: ["Docker: storage drivers", "Docker: storage driver"],
    url: "https://docs.docker.com/engine/storage/drivers/",
  },
  healthcheck: {
    label: ["Dockerfile reference: HEALTHCHECK", "ឯកសារយោង Dockerfile: HEALTHCHECK"],
    url: "https://docs.docker.com/reference/dockerfile/#healthcheck",
  },
  trivy: { label: ["Trivy", "Trivy"], url: "https://trivy.dev/latest/docs/" },
  grype: { label: ["Grype", "Grype"], url: "https://github.com/anchore/grype" },
  cosign: { label: ["Sigstore Cosign", "Sigstore Cosign"], url: "https://docs.sigstore.dev/cosign/overview/" },
  prometheus: { label: ["Prometheus documentation", "ឯកសារ Prometheus"], url: "https://prometheus.io/docs/introduction/overview/" },
};
