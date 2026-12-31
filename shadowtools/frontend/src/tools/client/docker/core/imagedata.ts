/* Parsers for pasted image data: docker image inspect JSON, OCI / Docker manifests and indexes, and docker history output. Only what is pasted is read: sizes and digests are never invented. */
import { fail } from "./errors";
import { isObj, isSecretName, mask, parseJson, parseSize, requireText, str, type Json } from "./docker-common";

export const SHA256 = /^sha256:[0-9a-f]{64}$/;
export const DIGEST_ANY = /^[a-z][a-z0-9]*(?:[+._-][a-z][a-z0-9]*)*:[0-9a-fA-F]{32,}$/;

export interface InspectData {
  id: string;
  repoTags: string[];
  repoDigests: string[];
  created: string;
  os: string;
  arch: string;
  variant: string;
  size: number | null;
  layers: string[];
  user: string;
  workdir: string;
  entrypoint: string[];
  cmd: string[];
  env: { key: string; hasValue: boolean }[];
  ports: string[];
  volumes: string[];
  labels: Record<string, string>;
  healthcheck: boolean;
  /** Names of the keys that are present, to tell docker inspect from an OCI config. */
  source: "docker-inspect" | "oci-config";
}
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => str(x)) : typeof v === "string" && v !== "" ? [v] : []);

export function parseInspect(text: string): InspectData[] {
  const j = parseJson(requireText(text, "docker image inspect JSON"), "docker image inspect JSON");
  const list = Array.isArray(j) ? j : [j];
  const out = list.filter(isObj).map((o): InspectData => {
    const cfg = isObj(o.Config) ? o.Config : isObj(o.config) ? o.config : {};
    const rootfs = isObj(o.RootFS) ? o.RootFS : isObj(o.rootfs) ? o.rootfs : {};
    const env = arr(cfg.Env ?? cfg.env).map((e) => ({
      key: e.split("=")[0],
      hasValue: e.includes("=") && e.slice(e.indexOf("=") + 1) !== "",
    }));
    const labels: Record<string, string> = {};
    const lab = cfg.Labels ?? cfg.labels;
    if (isObj(lab)) for (const [k, v] of Object.entries(lab)) labels[k] = isSecretName(k) ? mask("") : str(v);
    const sz = o.Size ?? o.size;
    return {
      id: str(o.Id ?? o.id),
      repoTags: arr(o.RepoTags),
      repoDigests: arr(o.RepoDigests),
      created: str(o.Created ?? o.created),
      os: str(o.Os ?? o.os),
      arch: str(o.Architecture ?? o.architecture),
      variant: str(o.Variant ?? o.variant),
      size: typeof sz === "number" ? sz : null,
      layers: arr(rootfs.Layers ?? rootfs.diff_ids),
      user: str(cfg.User ?? cfg.user),
      workdir: str(cfg.WorkingDir ?? cfg.workingDir),
      entrypoint: arr(cfg.Entrypoint ?? cfg.entrypoint),
      cmd: arr(cfg.Cmd ?? cfg.cmd),
      env,
      ports: isObj(cfg.ExposedPorts ?? cfg.exposedPorts) ? Object.keys((cfg.ExposedPorts ?? cfg.exposedPorts) as Json) : [],
      volumes: isObj(cfg.Volumes ?? cfg.volumes) ? Object.keys((cfg.Volumes ?? cfg.volumes) as Json) : [],
      labels,
      healthcheck: isObj(cfg.Healthcheck) && Array.isArray(cfg.Healthcheck.Test) && str(cfg.Healthcheck.Test[0]) !== "NONE",
      source: "Id" in o ? "docker-inspect" : "oci-config",
    };
  });
  if (out.length === 0) fail("badInput", { message: "no image object found in the JSON" });
  return out;
}

export interface Descriptor {
  mediaType: string;
  digest: string;
  size: number | null;
  platform?: { os: string; arch: string; variant: string };
  annotations?: Record<string, string>;
  artifactType?: string;
}
export interface ManifestData {
  kind: "manifest" | "index" | "schema1";
  schemaVersion: number | null;
  mediaType: string;
  config: Descriptor | null;
  layers: Descriptor[];
  manifests: Descriptor[];
  annotations: Record<string, string>;
  subject: Descriptor | null;
  artifactType: string;
}
const desc = (v: unknown): Descriptor => {
  const o = isObj(v) ? v : {};
  const p = isObj(o.platform) ? o.platform : null;
  return {
    mediaType: str(o.mediaType),
    digest: str(o.digest),
    size: typeof o.size === "number" ? o.size : null,
    ...(p ? { platform: { os: str(p.os), arch: str(p.architecture), variant: str(p.variant) } } : {}),
    ...(isObj(o.annotations) ? { annotations: Object.fromEntries(Object.entries(o.annotations).map(([k, x]) => [k, str(x)])) } : {}),
    ...(o.artifactType ? { artifactType: str(o.artifactType) } : {}),
  };
};
export function parseManifest(text: string): ManifestData {
  const j = parseJson(requireText(text, "manifest JSON"), "manifest JSON");
  if (!isObj(j)) fail("badInput", { message: "a manifest is a JSON object" });
  const kind = Array.isArray(j.manifests) ? "index" : Array.isArray(j.fsLayers) ? "schema1" : "manifest";
  return {
    kind,
    schemaVersion: typeof j.schemaVersion === "number" ? j.schemaVersion : null,
    mediaType: str(j.mediaType),
    config: isObj(j.config) ? desc(j.config) : null,
    layers: Array.isArray(j.layers) ? j.layers.map(desc) : [],
    manifests: Array.isArray(j.manifests) ? j.manifests.map(desc) : [],
    annotations: isObj(j.annotations) ? Object.fromEntries(Object.entries(j.annotations).map(([k, x]) => [k, str(x)])) : {},
    subject: isObj(j.subject) ? desc(j.subject) : null,
    artifactType: str(j.artifactType),
  };
}

export interface HistoryRow {
  id: string;
  created: string;
  createdBy: string;
  size: number | null;
  comment: string;
}
const HEAD = /^IMAGE\s+CREATED\s+CREATED BY\s+SIZE(?:\s+COMMENT)?\s*$/;
/** Reads `docker history` output: the default table, or one JSON object per line from --format '{{json .}}'. */
export function parseHistory(text: string): HistoryRow[] {
  const src = requireText(text, "docker history output");
  const lines = src.split("\n").filter((l) => l.trim() !== "");
  const rows: HistoryRow[] = [];
  if (lines[0].trimStart().startsWith("{")) {
    for (const l of lines) {
      const o = parseJson(l, "docker history line");
      if (!isObj(o)) continue;
      const s = str(o.Size);
      rows.push({
        id: str(o.ID),
        created: str(o.CreatedAt ?? o.CreatedSince),
        createdBy: str(o.CreatedBy),
        size: s === "" ? null : parseSize(s.replace(/^0$/, "0B")),
        comment: str(o.Comment),
      });
    }
  } else {
    const head = lines.findIndex((l) => HEAD.test(l.trim()));
    if (head < 0)
      fail("badInput", {
        message: "expected the table printed by docker history (IMAGE, CREATED, CREATED BY, SIZE) or JSON lines from --format '{{json .}}'",
      });
    const h = lines[head];
    const at = ["IMAGE", "CREATED", "CREATED BY", "SIZE", "COMMENT"].map((c) => h.indexOf(c));
    // "CREATED" also matches inside "CREATED BY": take the first occurrence for CREATED and the exact one for CREATED BY.
    const cols = [at[0], at[1], at[2], at[3], at[4]];
    for (const l of lines.slice(head + 1)) {
      // The size column is found by shape and by its distance to the header position, so rows that overflow their column still parse.
      const hits = [...l.matchAll(/(?<=\s)(\d+(?:\.\d+)?\s?(?:[kKMGT]i?)?B)(?=\s|$)/g)].sort(
        (x, y) => Math.abs((x.index ?? 0) - cols[3]) - Math.abs((y.index ?? 0) - cols[3]),
      );
      const hit = hits[0];
      const at2 = hit?.index ?? l.length;
      rows.push({
        id: l.slice(cols[0], cols[1]).trim(),
        created: l.slice(cols[1], cols[2]).trim(),
        createdBy: l.slice(cols[2], at2).trim(),
        size: hit ? parseSize(hit[1].replace(/\s/g, "")) : null,
        comment: hit ? l.slice(at2 + hit[1].length).trim() : "",
      });
    }
  }
  if (rows.length === 0) fail("badInput", { message: "no history rows found" });
  return rows;
}
export const stepOf = (createdBy: string): string =>
  createdBy
    .replace(/^\/bin\/sh -c #\(nop\)\s*/, "")
    .replace(/^\/bin\/sh -c\s*/, "RUN ")
    .replace(/^RUN\s*\|\d+ [^\s]+ (?:\S+=\S* )*\/bin\/sh -c\s*/, "RUN ")
    .trim();

const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
export const semver = (s: string): { major: number; minor: number; patch: number; pre: string } | null => {
  const m = SEMVER.exec(s);
  return m ? { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] ?? "" } : null;
};
/** Orders two SemVer strings (pre-releases sort before the release); non-SemVer values return null. */
export function compareSemver(a: string, b: string): number | null {
  const x = semver(a);
  const y = semver(b);
  if (!x || !y) return null;
  for (const k of ["major", "minor", "patch"] as const) if (x[k] !== y[k]) return x[k] - y[k];
  if (x.pre === y.pre) return 0;
  if (x.pre === "") return 1;
  if (y.pre === "") return -1;
  return x.pre < y.pre ? -1 : 1;
}
