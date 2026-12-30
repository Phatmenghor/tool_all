import { expect, it } from "vitest";
import { DOCKER_ENGINES } from "..";
import { TextOut } from "../../shared/report";

const errors = [
  ["error-analyzer", "Cannot connect to the Docker daemon at unix:///tmp/k1.sock. Is the docker daemon running?", "daemon-not-running"],
  ["build-error-analyzer", "E: Unable to locate package k1-missing", "build-apt-package"],
  ["compose-error-analyzer", "yaml: line 8: mapping values are not allowed in this context", "compose-yaml"],
  ["container-startup-error-analyzer", 'exec: "./start-k1.sh": permission denied', "startup-exec-permission"],
  ["container-permission-error-analyzer", "EACCES: permission denied, open '/data/k1.db'", "perm-eacces"],
  ["container-network-error-analyzer", "dial tcp 192.0.2.1:9001: connect: connection refused", "net-refused"],
  ["container-dns-error-analyzer", "lookup api.k1.test: no such host", "dns-no-such-host"],
  ["port-binding-error-analyzer", "listen tcp 0.0.0.0:9123: bind: address already in use", "port-allocated"],
  ["volume-mount-error-analyzer", "bind source path does not exist: /srv/k1-data", "volume-bind-missing"],
  ["image-pull-error-analyzer", "manifest unknown: manifest unknown", "pull-manifest"],
  ["image-push-error-analyzer", "tag invalid: tag already exists (immutable tag)", "push-immutable"],
  ["registry-authentication-error-analyzer", "unauthorized: authentication required", "auth-unauthorized"],
  ["tls-certificate-error-analyzer", "x509: certificate signed by unknown authority", "tls-unknown-authority"],
  ["proxy-connection-error-analyzer", "proxyconnect tcp: dial tcp 192.0.2.2:3128: connect: connection refused", "proxy-connect"],
  ["architecture-compatibility-analyzer", "exec /usr/local/bin/k1: exec format error", "arch-exec-format"],
  ["disk-space-error-analyzer", "write /srv/docker/k1.tar: no space left on device", "disk-full"],
  ["build-cache-error-analyzer", "Cache export is not supported for the docker driver.", "cache-driver"],
  ["environment-variable-error-analyzer", 'The "K1_REGION" variable is not set. Defaulting to a blank string.', "env-missing-var"],
  ["daemon-connection-error-analyzer", "Cannot connect to the Docker daemon at unix:///tmp/another.sock", "daemon-not-running"],
  ["selinux-permission-error-analyzer", 'avc: denied { read } for comm="k1-worker"', "selinux-denied"],
  [
    "compose-dependency-error-analyzer",
    'service "k1-web" depends on undefined service "store": invalid compose project',
    "compose-undefined-ref",
  ],
] as const;

it.each(errors.map(([slug, input, cause]) => [`docker-${slug}`, input, cause] as const))("%s", async (slug, text, cause) => {
  const output = await DOCKER_ENGINES[slug]({ text, options: {} });
  if (!(output instanceof TextOut)) throw new Error("Expected diagnostic output");
  expect(output.text).toMatch(new RegExp(`^## \\d+\\. ${cause} \\(`, "m"));
  const unrelated = await DOCKER_ENGINES[slug]({ options: {}, text: `the kettle has boiled` });
  expect(unrelated).toMatchObject({ meta: { findings: 0 } });
});
