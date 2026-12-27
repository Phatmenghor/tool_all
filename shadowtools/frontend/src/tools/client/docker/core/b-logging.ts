/* Agent B: logging driver option model: validates driver options and renders daemon.json, Compose and docker run forms. */
import { block, fail, yq, type Shell } from "./b-kit";

const COMMON = ["tag", "labels", "labels-regex", "env", "env-regex"];
export const DRIVER_OPTS: Record<string, string[]> = {
  "json-file": ["max-size", "max-file", "compress", ...COMMON],
  local: ["max-size", "max-file", "compress"],
  syslog: ["syslog-address", "syslog-facility", "syslog-tls-ca-cert", "syslog-tls-cert", "syslog-tls-key", "syslog-format", ...COMMON],
  journald: COMMON,
  gelf: ["gelf-address", "gelf-compression-type", "gelf-compression-level", ...COMMON],
  fluentd: [
    "fluentd-address",
    "fluentd-async",
    "fluentd-buffer-limit",
    "fluentd-retry-wait",
    "fluentd-max-retries",
    "fluentd-sub-second-precision",
    ...COMMON,
  ],
  awslogs: [
    "awslogs-region",
    "awslogs-group",
    "awslogs-stream",
    "awslogs-create-group",
    "awslogs-datetime-format",
    "awslogs-multiline-pattern",
    "awslogs-endpoint",
    ...COMMON,
  ],
  splunk: [
    "splunk-token",
    "splunk-url",
    "splunk-source",
    "splunk-sourcetype",
    "splunk-index",
    "splunk-capath",
    "splunk-caname",
    "splunk-verify-connection",
    "splunk-format",
    ...COMMON,
  ],
  gcplogs: ["gcp-project", "gcp-log-cmd", "labels", "env"],
  etwlogs: [],
  none: [],
};
const INSECURE = /^(syslog-tls-skip-verify|splunk-insecureskipverify)$/;

/** Validates `key=value` options for a driver; refuses options that disable TLS verification. Returns the cleaned list. */
export function checkLogOpts(driver: string, opts: string[]): [string, string][] {
  const allowed = DRIVER_OPTS[driver];
  if (!allowed) fail("bBadValue", { name: "driver", detail: `unknown logging driver ${driver.slice(0, 30)}` });
  const res: [string, string][] = [];
  for (const o of opts) {
    const i = o.indexOf("=");
    if (i < 1) fail("bBadValue", { name: "options", detail: `${o.slice(0, 40)}: key=value expected` });
    const k = o.slice(0, i).trim();
    const v = o.slice(i + 1).trim();
    if (INSECURE.test(k))
      fail("bBadValue", { name: k, detail: "disabling TLS certificate verification is not generated; install the CA instead" });
    if (!allowed.includes(k)) fail("bBadValue", { name: k, detail: `not an option of the ${driver} driver` });
    if (/[\u0000-\u001f]/.test(v)) fail("bBadValue", { name: k, detail: "control character" });
    res.push([k, v]);
  }
  return res;
}

export function daemonJson(driver: string, opts: [string, string][]): string {
  const o: Record<string, unknown> = { "log-driver": driver };
  if (opts.length) o["log-opts"] = Object.fromEntries(opts);
  return JSON.stringify(o, null, 2);
}
export function composeLogging(driver: string, opts: [string, string][], pad = "    "): string {
  const L = [`${pad}logging:`, `${pad}  driver: ${yq(driver)}`];
  if (opts.length) L.push(`${pad}  options:`, ...opts.map(([k, v]) => `${pad}    ${yq(k)}: ${JSON.stringify(v)}`));
  return L.join("\n");
}
export function runFlags(driver: string, opts: [string, string][]): string[][] {
  return [["--log-driver", driver], ...opts.map(([k, v]) => ["--log-opt", `${k}=${v}`])];
}
export const runLine = (shell: Shell, driver: string, opts: [string, string][], image = "nginx:1.27"): string =>
  block(shell, ["docker", "run", "-d"], runFlags(driver, opts), [image]);
