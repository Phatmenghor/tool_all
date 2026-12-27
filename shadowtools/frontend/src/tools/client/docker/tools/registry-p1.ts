/* Docker Tools: registry server configuration, authentication, TLS, storage, maintenance, API requests and inspection of pasted registry data. (part 1 of 4) */
import { stringifyYaml } from "../../yaml/core";
import { type Json, type Shell } from "../core/docker-common";
import { fail } from "../core/errors";
import { limit } from "../core/kit";

export const SHELL = ["bash", "powershell", "cmd"] as const;
export const GEN = limit(
  "The output is generated and never run here. Registry keys follow the distribution/registry configuration reference: compare them with the version you run.",
  "លទ្ធផលត្រូវបានបង្កើត ហើយមិនដំណើរការទីនេះទេ។ កូនសោ registry តាមឯកសារយោងការកំណត់របស់ distribution/registry៖ សូមប្រៀបធៀបជាមួយកំណែដែលអ្នករត់។",
  ["generated"],
);
export const HOST =
  /^(?=.{1,253}$)[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*(?::\d{1,5})?$/;
export const REPO = /^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*)*$/;
export const REF = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$|^sha256:[0-9a-f]{64}$/;
export const NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
export const REFS = ["oci-distribution-spec", "docker-hub", "engine-security"];
export const nl = (s: Shell): string => (s === "cmd" ? "\r\n" : "\n");
export const host = (v: string | null, what = "host"): string => {
  const x = (v ?? "").trim();
  if (!HOST.test(x)) fail("badInput", { message: `${what} is not a valid host name (optional :port)` });
  return x;
};
export const path = (v: string | null, what: string): string => {
  const x = (v ?? "").trim();
  if (!/^[\w./:\\-]+$/.test(x) || x.includes("..")) fail("badInput", { message: `${what}: letters, digits and / . _ - : only` });
  return x;
};
export const yaml = (o: Json): string => stringifyYaml(o, { indent: 2, sortKeys: false });
export const regSecretNote =
  "credentials are never written here: set them with the REGISTRY_* environment variables or your secret manager";

export function registryConfig(o: {
  storage: string;
  dir: string;
  bucket: string;
  region: string;
  container: string;
  addr: string;
  tls: boolean;
  cert: string;
  key: string;
  auth: string;
  htpasswd: string;
  delete: boolean;
  redis: string;
}): Json {
  const storage: Json =
    o.storage === "filesystem"
      ? { filesystem: { rootdirectory: o.dir } }
      : o.storage === "s3"
        ? { s3: { bucket: o.bucket, region: o.region, ...(o.region ? {} : {}) } }
        : o.storage === "azure"
          ? { azure: { container: o.container } }
          : o.storage === "gcs"
            ? { gcs: { bucket: o.bucket } }
            : { inmemory: {} };
  storage.delete = { enabled: o.delete };
  storage.cache = o.redis ? { blobdescriptor: "redis" } : { blobdescriptor: "inmemory" };
  storage.maintenance = { uploadpurging: { enabled: true, age: "168h", interval: "24h", dryrun: false }, readonly: { enabled: false } };
  const http: Json = { addr: o.addr, headers: { "X-Content-Type-Options": ["nosniff"] } };
  if (o.tls) http.tls = { certificate: o.cert, key: o.key, minimumtls: "tls1.2" };
  const c: Json = {
    version: "0.1",
    log: { level: "info", fields: { service: "registry" } },
    storage,
    http,
    health: { storagedriver: { enabled: true, interval: "10s", threshold: 3 } },
  };
  if (o.redis) c.redis = { addrs: [o.redis], db: 0 };
  if (o.auth === "htpasswd") c.auth = { htpasswd: { realm: "Registry Realm", path: o.htpasswd } };
  return c;
}
