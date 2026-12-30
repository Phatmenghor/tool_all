import { expect, it } from "vitest";
import { DOCKER_ENGINES } from "..";
import { TextOut } from "../../shared/report";

// Terms that must be present to cover each page's specific topic. Each also exercises a distinct missing filter.
const topics: Record<string, RegExp> = {
  "docker-reference": /docker run/,
  "docker-engine-reference": /dockerd/,
  "docker-cli-command-reference": /docker ps/,
  "dockerfile-instruction-reference": /ENTRYPOINT/,
  "docker-compose-specification-reference": /services:/,
  "docker-compose-command-reference": /docker compose config/,
  "docker-image-reference": /digest/i,
  "docker-container-reference": /writable layer/i,
  "docker-registry-reference": /docker push/,
  "docker-network-reference": /docker network create/,
  "docker-network-driver-reference": /bridge.*overlay/is,
  "docker-volume-reference": /docker volume create/,
  "docker-storage-driver-reference": /overlay2/,
  "docker-environment-variable-reference": /--env-file/,
  "docker-build-argument-reference": /--build-arg/,
  "docker-buildkit-reference": /--mount=type=cache/,
  "docker-buildx-reference": /linux\/amd64.*linux\/arm64/is,
  "docker-multi-stage-build-reference": /COPY --from/,
  "docker-health-check-reference": /HEALTHCHECK/,
  "docker-restart-policy-reference": /unless-stopped/,
  "docker-resource-limit-reference": /--memory/,
  "docker-logging-driver-reference": /json-file/,
  "docker-security-reference": /no-new-privileges/,
  "docker-secrets-reference": /\/run\/secrets\//,
  "docker-rootless-mode-reference": /dockerd-rootless-setuptool/,
  "docker-swarm-reference": /docker swarm init/,
  "docker-context-reference": /docker context use/,
  "docker-manifest-reference": /one manifest per platform/i,
  "docker-oci-image-reference": /sha256/,
  "docker-exit-code-reference": /125.*126.*127/is,
  "docker-troubleshooting-reference": /docker inspect/,
  "docker-backup-and-restore-reference": /tar /,
  "docker-image-optimization-reference": /\.dockerignore/,
  "docker-ci-cd-reference": /--password-stdin/,
  "docker-production-deployment-reference": /healthcheck/i,
  "docker-offline-deployment-reference": /docker save.*docker load/is,
  "docker-vs-virtual-machine": /kernel/i,
  "docker-vs-podman": /daemonless/i,
  "docker-vs-kubernetes": /schedules and heals containers across a cluster/i,
  "docker-compose-vs-kubernetes": /PersistentVolumeClaims/,
  "docker-compose-vs-docker-swarm": /docker stack deploy/,
  "docker-named-volume-vs-bind-mount": /maps an existing host file or directory/i,
  "docker-bridge-vs-host-network": /--network[ =]host/,
  "docker-cmd-vs-entrypoint": /--entrypoint/,
  "docker-copy-vs-add": /tar/i,
  "docker-arg-vs-env": /--build-arg/,
  "docker-alpine-vs-slim-vs-distroless": /musl/i,
  "docker-development-best-practices": /\.dockerignore/,
  "docker-production-best-practices": /digest/i,
  "docker-security-best-practices": /docker\.sock/,
};

it.each(Object.entries(topics))("%s", async (slug, fact) => {
  const output = await DOCKER_ENGINES[slug]({ text: "", options: {} });
  if (!(output instanceof TextOut)) throw new Error("Expected reference text");
  expect(output.text).toMatch(fact);
  expect(output.text).toMatch(/^## Worked example$/m);
  await expect(async () => DOCKER_ENGINES[slug]({ text: `k1-nonmatching-${slug}`, options: {} })).rejects.toMatchObject({
    code: "C_INVALID",
  });
});
