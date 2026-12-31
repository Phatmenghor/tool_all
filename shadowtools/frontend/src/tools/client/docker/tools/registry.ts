/* Docker Tools: registry server configuration, authentication, TLS, storage, maintenance, API requests and inspection of pasted registry data. */
import { registryMore } from "./registry-more";
import { registryToolsPart1 } from "./registry-p2";
import { registryToolsPart2 } from "./registry-p3";
import { clip } from "../core/docker-common";
import { parseManifest } from "../core/imagedata";
import { limit, mk, type DockerTool } from "../core/kit";

export * from "./registry-p1";
export * from "./registry-p2";
export * from "./registry-p3";

export const registryTools: Record<string, DockerTool> = {
  ...registryToolsPart1,
  ...registryToolsPart2,
  "docker-registry-manifest-inspector": mk({
    kh: "កម្មវិធីពិនិត្យ Manifest Docker Registry",
    ov: [
      "Checks a manifest or image index fetched from a registry: media type against the structure, config and layer descriptors (digest shape, size), the platforms of an index and attestation entries, duplicate layers, and which Accept header and which digest a client or a delete request needs.",
      "ពិនិត្យ manifest ឬ image index ដែលបានទាញពី registry៖ media type ធៀបនឹងរចនាសម្ព័ន្ធ descriptor របស់ config និងស្រទាប់ (រូបរាង digest ទំហំ) ប្រព័ន្ធនៃ index និងធាតុ attestation ស្រទាប់ស្ទួន និង Accept header ណា និង digest ណាដែលអតិថិជន ឬសំណើលុបត្រូវការ។",
    ],
    use: [
      "Use it on the body of GET /v2/NAME/manifests/TAG to see whether the registry content is well formed.",
      "ប្រើលើតួនៃ GET /v2/NAME/manifests/TAG ដើម្បីមើលថាតើមាតិកា registry មានទម្រង់ត្រឹមត្រូវឬអត់។",
    ],
    lim: limit(
      "A pasted body cannot prove its digest: the digest of a manifest is the SHA-256 of the exact bytes the registry returned, and any reformatting changes it.",
      "តួដែលបានបិទភ្ជាប់មិនអាចបញ្ជាក់ digest របស់វាទេ៖ digest នៃ manifest គឺ SHA-256 នៃបៃពិតប្រាកដដែល registry ត្រឡប់ ហើយការកែទម្រង់ណាមួយផ្លាស់ប្តូរវា។",
      ["pasted"],
    ),
    s: [
      {
        input: JSON.stringify({
          schemaVersion: 2,
          mediaType: "application/vnd.oci.image.manifest.v1+json",
          config: { mediaType: "application/vnd.oci.image.config.v1+json", digest: "sha256:" + "c".repeat(64), size: 1470 },
          layers: [{ mediaType: "application/vnd.oci.image.layer.v1.tar+gzip", digest: "sha256:" + "d".repeat(64), size: 2811478 }],
        }),
      },
      {
        input: JSON.stringify({
          schemaVersion: 2,
          mediaType: "application/vnd.oci.image.index.v1+json",
          manifests: [
            {
              mediaType: "application/vnd.oci.image.manifest.v1+json",
              digest: "sha256:" + "a".repeat(64),
              size: 500,
              platform: { os: "linux", architecture: "amd64" },
            },
            {
              mediaType: "application/vnd.oci.image.manifest.v1+json",
              digest: "sha256:" + "b".repeat(64),
              size: 500,
              platform: { os: "unknown", architecture: "unknown" },
              annotations: { "vnd.docker.reference.type": "attestation-manifest" },
            },
          ],
        }),
      },
    ],
    rel: ["docker-image-manifest-viewer", "docker-image-manifest-validator", "docker-registry-api-request-generator"],
    refs: ["oci-image-spec", "oci-distribution-spec"],
    run: (_o, t) => {
      const m = parseManifest(t);
      const issues: string[] = [];
      const dig = (d: { digest: string; size: number | null }, where: string): void => {
        if (!/^sha256:[0-9a-f]{64}$/.test(d.digest)) issues.push(`${where}: digest is not a sha256:64-hex value`);
        if (d.size === null || d.size < 0) issues.push(`${where}: size is missing`);
      };
      const expected =
        m.kind === "index"
          ? ["application/vnd.oci.image.index.v1+json", "application/vnd.docker.distribution.manifest.list.v2+json"]
          : ["application/vnd.oci.image.manifest.v1+json", "application/vnd.docker.distribution.manifest.v2+json"];
      if (m.kind === "schema1") issues.push("schema 1 manifests are deprecated and rejected by current registries and Docker");
      else if (m.mediaType && !expected.includes(m.mediaType)) issues.push(`mediaType ${m.mediaType} does not match a ${m.kind}`);
      else if (!m.mediaType) issues.push("mediaType is missing (allowed in OCI, but the Content-Type header then decides)");
      if (m.schemaVersion !== 2 && m.kind !== "schema1") issues.push("schemaVersion must be 2");
      if (m.kind === "manifest") {
        if (!m.config) issues.push("config descriptor is missing");
        else dig(m.config, "config");
        m.layers.forEach((l, i) => dig(l, `layer ${i}`));
        const d = m.layers.map((l) => l.digest);
        if (new Set(d).size !== d.length) issues.push("the same layer digest appears more than once (valid, but unusual)");
        if (m.layers.length === 0) issues.push("no layers");
      }
      if (m.kind === "index") {
        m.manifests.forEach((x, i) => dig(x, `manifest ${i}`));
        if (m.manifests.length === 0) issues.push("the index lists no manifests");
        const seen = new Set<string>();
        for (const x of m.manifests) {
          const k = x.platform ? `${x.platform.os}/${x.platform.arch}/${x.platform.variant}` : "none";
          if (seen.has(k) && !x.annotations?.["vnd.docker.reference.type"]) issues.push(`platform ${k} is listed twice`);
          seen.add(k);
        }
      }
      return {
        kind: m.kind,
        mediaType: m.mediaType || null,
        valid: issues.filter((i) => !/allowed in OCI|valid, but unusual/.test(i)).length === 0,
        issues,
        acceptHeaderNeeded:
          m.kind === "index"
            ? "application/vnd.oci.image.index.v1+json (and the Docker manifest list type)"
            : "application/vnd.oci.image.manifest.v1+json (and the Docker manifest v2 type)",
        platforms: m.manifests.map((x) => ({
          platform: x.platform ? [x.platform.os, x.platform.arch, x.platform.variant].filter(Boolean).join("/") : "(none)",
          digest: x.digest,
          attestation: x.annotations?.["vnd.docker.reference.type"] === "attestation-manifest",
        })),
        layerCount: m.layers.length,
        deleteNote:
          m.kind === "index"
            ? "deleting the index digest does not delete the per-platform manifests it lists; they are separate digests"
            : "a delete request must use the manifest digest (Docker-Content-Digest header), not a tag",
        subject: m.subject?.digest ?? null,
        preview: clip(m.config?.digest ?? "", 80),
      };
    },
  }),
  ...registryMore,
};
