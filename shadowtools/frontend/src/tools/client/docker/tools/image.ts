/* Docker Tools: image names, tags, digests, metadata, manifests, history and layers. All inspection tools read pasted data only; nothing is pulled and no size is estimated. */
import { imageMore } from "./image-more";

import { imageToolsPart1 } from "./image-p1";
import { fail } from "../core/errors";
import { clip, formatBytes, parseSize, requireText, type Json } from "../core/docker-common";
import { DIGEST_ANY, SHA256, parseHistory, parseInspect, parseManifest, stepOf } from "../core/imagedata";
import { limit, mk, nu, se, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { REFS, PASTED, HIST_S, INSPECT_S, MANIFEST_S, lines } from "./image-p1";
export * from "./image-p1";

export const imageTools: Record<string, DockerTool> = {
  ...imageToolsPart1,
  "docker-image-manifest-generator": mk({
    kh: "កម្មវិធីបង្កើត Manifest រូបភាព Docker",
    ov: [
      "Generates an OCI image manifest from a config digest and layer lines (digest and compressed size), or an image index from lines of manifest digest, size and platform.",
      "បង្កើត manifest រូបភាព OCI ពី digest របស់ config និងបន្ទាត់ស្រទាប់ (digest និងទំហំបង្រួម) ឬ image index ពីបន្ទាត់ digest manifest ទំហំ និងប្រព័ន្ធ។",
    ],
    use: [
      "Use it to learn the structure or to assemble a manifest for tools such as crane and oras.",
      "ប្រើដើម្បីរៀនរចនាសម្ព័ន្ធ ឬផ្គុំ manifest សម្រាប់ឧបករណ៍ដូចជា crane និង oras។",
    ],
    lim: limit(
      "The digests and sizes are the ones you provide: the blobs are not read or checked, so a manifest with wrong values is refused by the registry.",
      "digest និងទំហំគឺជាអ្វីដែលអ្នកផ្តល់៖ blob មិនត្រូវបានអាន ឬពិនិត្យទេ ដូច្នេះ manifest ដែលមានតម្លៃខុសត្រូវបានបដិសេធដោយ registry។",
      ["generated"],
    ),
    opts: [
      se(
        "type",
        ["image", "index"],
        "image",
        "image: manifest of one platform; index: list of manifests.",
        "image៖ manifest នៃប្រព័ន្ធមួយ index៖ បញ្ជី manifest។",
      ),
      tx("config", "sha256:" + "c".repeat(64) + " 1470", "image: config digest and size.", "image៖ digest និងទំហំនៃ config។"),
    ],
    s: [
      {
        input: "sha256:" + "d".repeat(64) + " 2811478\nsha256:" + "e".repeat(64) + " 5402",
        type: "image",
        config: "sha256:" + "c".repeat(64) + " 1470",
      },
      {
        input: "sha256:" + "a".repeat(64) + " 525 linux/amd64\nsha256:" + "b".repeat(64) + " 525 linux/arm64/v8",
        type: "index",
        config: "",
      },
    ],
    rel: ["docker-image-manifest-validator", "docker-image-manifest-viewer", "docker-image-multi-architecture-build-generator"],
    refs: ["oci-image-spec"],
    run: (o, t) => {
      const type = o.choice("type", ["image", "index"] as const, "image");
      const pair = (l: string): [string, number, string[]] => {
        const [d, s, ...rest] = l.split(/\s+/);
        const n = Number(s);
        if (!DIGEST_ANY.test(d) || !Number.isInteger(n) || n < 0)
          fail("badInput", { message: `bad line "${clip(l, 60)}": expected "sha256:<64 hex> <size in bytes>"` });
        return [d, n, rest];
      };
      let doc: Json;
      if (type === "image") {
        const [cd, cs] = pair((o.str("config", "") ?? "").trim());
        doc = {
          schemaVersion: 2,
          mediaType: "application/vnd.oci.image.manifest.v1+json",
          config: { mediaType: "application/vnd.oci.image.config.v1+json", digest: cd, size: cs },
          layers: lines(requireText(t, "layer line"))
            .map(pair)
            .map(([d, s]) => ({ mediaType: "application/vnd.oci.image.layer.v1.tar+gzip", digest: d, size: s })),
        };
      } else {
        doc = {
          schemaVersion: 2,
          mediaType: "application/vnd.oci.image.index.v1+json",
          manifests: lines(requireText(t, "manifest line"))
            .map(pair)
            .map(([d, s, r]) => {
              const [os, arch, variant] = (r[0] ?? "").split("/");
              if (!os || !arch) fail("badInput", { message: "each index line needs a platform such as linux/amd64" });
              return {
                mediaType: "application/vnd.oci.image.manifest.v1+json",
                digest: d,
                size: s,
                platform: { architecture: arch, os, ...(variant ? { variant } : {}) },
              };
            }),
        };
      }
      return out(JSON.stringify(doc, null, 2), "manifest.json", {}, "application/json");
    },
  }),
  "docker-image-history-analyzer": mk({
    kh: "កម្មវិធីវិភាគប្រវត្តិរូបភាព Docker",
    ov: [
      "Analyses docker history output (table or --format '{{json .}}'): total size, the biggest layers, empty layers, and layers that show typical problems such as apt-get install without cleaning the lists, apk add without --no-cache, ADD of a URL or a recursive chown. Secret-looking values are masked.",
      "វិភាគលទ្ធផល docker history (តារាង ឬ --format '{{json .}}')៖ ទំហំសរុប ស្រទាប់ធំបំផុត ស្រទាប់ទទេ និងស្រទាប់ដែលបង្ហាញបញ្ហាធម្មតាដូចជា apt-get install ដោយមិនសម្អាតបញ្ជី apk add ដោយគ្មាន --no-cache ADD នៃ URL ឬ chown ដដែលៗ។ តម្លៃដែលមើលទៅដូចសម្ងាត់ត្រូវបានបិទបាំង។",
    ],
    use: [
      "Use it with docker history --no-trunc IMAGE to find which instruction made an image large.",
      "ប្រើជាមួយ docker history --no-trunc IMAGE ដើម្បីរកថាពាក្យបញ្ជាណាធ្វើឲ្យរូបភាពធំ។",
    ],
    lim: PASTED,
    sensitive: true,
    opts: [nu("top", 5, 1, 50, "How many of the biggest layers to list.", "ចំនួនស្រទាប់ធំបំផុតដែលត្រូវរាយ។")],
    s: [
      { input: HIST_S, top: 3 },
      {
        input:
          '{"ID":"<missing>","CreatedBy":"RUN /bin/sh -c apk add curl # buildkit","Size":"12.5MB"}\n{"ID":"<missing>","CreatedBy":"ENV API_TOKEN=abc123","Size":"0B"}',
        top: 5,
      },
    ],
    rel: ["docker-image-layer-size-analyzer", "docker-image-optimization-advisor", "docker-history-command-generator"],
    refs: ["dockerfile-best-practices", "build-cache"],
    run: (o, t) => {
      const rows = parseHistory(t);
      const clean = (s: string): string =>
        stepOf(s).replace(/\b([A-Za-z_]*(?:PASS|SECRET|TOKEN|KEY|CREDENTIAL)[A-Za-z_]*)=\S+/gi, "$1=***");
      const total = rows.reduce((a, r) => a + (r.size ?? 0), 0);
      const known = rows.filter((r) => r.size !== null);
      const findings: { layer: number; problem: string }[] = [];
      rows.forEach((r, i) => {
        const s = stepOf(r.createdBy);
        if (/apt-get install/.test(s) && !/rm -rf \/var\/lib\/apt\/lists/.test(s))
          findings.push({ layer: i, problem: "apt-get install without removing /var/lib/apt/lists in the same layer" });
        if (/apk add/.test(s) && !/--no-cache/.test(s) && !/rm -rf \/var\/cache\/apk/.test(s))
          findings.push({ layer: i, problem: "apk add without --no-cache" });
        if (/\bADD (?:https?|ftp):/.test(s)) findings.push({ layer: i, problem: "ADD of a remote URL (not cacheable or verifiable)" });
        if (/chown -R|chmod -R/.test(s) && (r.size ?? 0) > 1_000_000)
          findings.push({ layer: i, problem: "a recursive chown/chmod copied files into a new layer: use COPY --chown" });
        if (/^ENV\s+\S*(PASS|SECRET|TOKEN|KEY)\S*=/i.test(s))
          findings.push({ layer: i, problem: "a secret-looking ENV is stored in the image history" });
        if (/curl[^|]*\|\s*(?:sh|bash)/.test(s)) findings.push({ layer: i, problem: "pipes a download into a shell" });
      });
      const sized = rows.map((r, i) => ({
        layer: i,
        size: r.size,
        sizeText: r.size === null ? null : formatBytes(r.size),
        step: clip(clean(r.createdBy), 160),
      }));
      return {
        layers: rows.length,
        emptyLayers: known.filter((r) => r.size === 0).length,
        unknownSizes: rows.length - known.length,
        totalBytes: total,
        total: formatBytes(total),
        note: "listed top to bottom as docker history prints them (newest first)",
        biggest: sized
          .filter((x) => (x.size ?? 0) > 0)
          .sort((a, b) => (b.size ?? 0) - (a.size ?? 0))
          .slice(0, o.int("top", 5, 1, 50)),
        findings: findings.map((x) => ({ ...x, step: sized[x.layer].step })),
      };
    },
  }),
  "docker-image-layer-inspector": mk({
    kh: "កម្មវិធីពិនិត្យស្រទាប់រូបភាព Docker",
    ov: [
      "Lists the layers of an image from docker image inspect (RootFS.Layers, uncompressed diff IDs) or from a manifest (compressed blob digests), flags repeated layers and checks digest shape.",
      "រាយស្រទាប់នៃរូបភាពពី docker image inspect (RootFS.Layers diff ID ដែលមិនបង្រួម) ឬពី manifest (digest blob ដែលបានបង្រួម) សម្គាល់ស្រទាប់ដដែលៗ និងពិនិត្យរូបរាង digest។",
    ],
    use: [
      "Use it to see how many layers an image has and which are shared between two images.",
      "ប្រើដើម្បីមើលថារូបភាពមានស្រទាប់ប៉ុន្មាន និងស្រទាប់ណាចែករំលែករវាងរូបភាពពីរ។",
    ],
    lim: limit(
      "diff IDs (uncompressed) and blob digests (compressed) are different hashes for the same layer: compare like with like.",
      "diff ID (មិនបង្រួម) និង digest blob (បង្រួម) ជា hash ផ្សេងគ្នាសម្រាប់ស្រទាប់ដូចគ្នា៖ ប្រៀបធៀបប្រភេទដូចគ្នា។",
      ["pasted"],
    ),
    s: [{ input: INSPECT_S }, { input: MANIFEST_S }],
    rel: ["docker-image-layer-size-analyzer", "docker-image-history-analyzer", "docker-image-comparison"],
    refs: ["oci-image-spec"],
    run: (_o, t) => {
      const txt = requireText(t, "inspect or manifest JSON");
      let layers: { digest: string; size: number | null }[];
      let kind: string;
      try {
        const m = parseManifest(txt);
        if (m.layers.length > 0 || m.config) {
          layers = m.layers.map((l) => ({ digest: l.digest, size: l.size }));
          kind = "compressed blob digests (manifest)";
        } else throw new Error("not a manifest");
      } catch {
        layers = parseInspect(txt)[0].layers.map((d) => ({ digest: d, size: null }));
        kind = "uncompressed diff IDs (image config)";
      }
      const count = new Map<string, number>();
      layers.forEach((l) => count.set(l.digest, (count.get(l.digest) ?? 0) + 1));
      return {
        digestKind: kind,
        layers: layers.length,
        repeated: [...count].filter(([, n]) => n > 1).map(([d, n]) => ({ digest: d, times: n })),
        list: layers.map((l, i) => ({
          index: i,
          digest: l.digest,
          shape: SHA256.test(l.digest) ? "ok" : "unexpected",
          ...(l.size !== null ? { size: l.size, sizeText: formatBytes(l.size) } : {}),
        })),
      };
    },
  }),
  "docker-image-layer-size-analyzer": mk({
    kh: "កម្មវិធីវិភាគទំហំស្រទាប់រូបភាព Docker",
    ov: [
      "Computes each layer's share of the total from pasted sizes: lines of 'name size' (7.5MB, 1.2GiB, bytes) or docker history output. Shows percentages, a cumulative total and the largest layers.",
      "គណនាចំណែករបស់ស្រទាប់នីមួយៗពីទំហំដែលបានបិទភ្ជាប់៖ បន្ទាត់ 'ឈ្មោះ ទំហំ' (7.5MB 1.2GiB បៃ) ឬលទ្ធផល docker history។ បង្ហាញភាគរយ ផលបូកបន្តបន្ទាប់ និងស្រទាប់ធំបំផុត។",
    ],
    use: ["Use it to decide which layer to optimise first.", "ប្រើដើម្បីសម្រេចថាស្រទាប់ណាត្រូវបង្កើនប្រសិទ្ធភាពមុនគេ។"],
    lim: limit(
      "Percentages are exact for the numbers you paste. Note the difference between decimal units (MB: docker history prints these) and binary units (MiB).",
      "ភាគរយត្រឹមត្រូវសម្រាប់លេខដែលអ្នកបិទភ្ជាប់។ ចំណាំភាពខុសគ្នារវាងឯកតាទសភាគ (MB៖ docker history បោះពុម្ពទាំងនេះ) និងឯកតាគោលពីរ (MiB)។",
      ["pasted"],
    ),
    s: [{ input: "base 77.8MB\ndeps 210MB\napp 1.2MB" }, { input: HIST_S }],
    rel: ["docker-image-history-analyzer", "docker-image-size-calculator", "docker-image-optimization-advisor"],
    refs: ["dockerfile-best-practices"],
    run: (_o, t) => {
      const txt = requireText(t, "layer sizes");
      let items: { name: string; size: number }[] = [];
      if (/CREATED BY/.test(txt) || txt.trimStart().startsWith("{"))
        items = parseHistory(txt)
          .filter((r) => r.size !== null)
          .map((r, i) => ({ name: `${i}: ${clip(stepOf(r.createdBy), 70)}`, size: r.size as number }));
      else
        for (const l of lines(txt)) {
          const m = /^(.*?)\s+([0-9]+(?:\.[0-9]+)?\s*[A-Za-z]*)$/.exec(l);
          const sz = m ? parseSize(m[2]) : null;
          if (!m || sz === null) fail("badInput", { message: `cannot read the size in "${clip(l, 60)}" (example: app 1.2MB)` });
          items.push({ name: m[1], size: sz });
        }
      const total = items.reduce((a, b) => a + b.size, 0);
      let cum = 0;
      return {
        layers: items.length,
        totalBytes: total,
        total: formatBytes(total),
        items: items.map((x) => {
          cum += x.size;
          return {
            name: x.name,
            bytes: x.size,
            size: formatBytes(x.size),
            percent: total === 0 ? 0 : Math.round((x.size / total) * 1000) / 10,
            cumulativePercent: total === 0 ? 0 : Math.round((cum / total) * 1000) / 10,
          };
        }),
        largest: [...items]
          .sort((a, b) => b.size - a.size)
          .slice(0, 3)
          .map((x) => x.name),
      };
    },
  }),
  "docker-image-size-calculator": mk({
    kh: "កម្មវិធីគណនាទំហំរូបភាព Docker",
    ov: [
      "Adds up sizes you paste (lines like 'name 120MB'), converts between bytes, KB, KiB, MB, MiB, GB and GiB, and computes how long a download of that size takes at a bandwidth you choose, with the formula shown.",
      "បូកទំហំដែលអ្នកបិទភ្ជាប់ (បន្ទាត់ដូចជា 'name 120MB') បម្លែងរវាងបៃ KB KiB MB MiB GB និង GiB ហើយគណនាពេលទាញយកទំហំនោះនៅកម្រិតបញ្ជូនដែលអ្នកជ្រើស ជាមួយរូបមន្តដែលបានបង្ហាញ។",
    ],
    use: [
      "Use it to total a stack's images and to estimate pull time on a given link.",
      "ប្រើដើម្បីបូកសរុបរូបភាពនៃ stack និងប៉ាន់ស្មានពេលទាញលើតំណជាក់លាក់។",
    ],
    lim: limit(
      "Download time is size divided by the bandwidth you enter; real pulls are slower (registry limits, many small layers, decompression) and a cached layer is not downloaded again.",
      "ពេលទាញយកគឺទំហំចែកនឹងកម្រិតបញ្ជូនដែលអ្នកបញ្ចូល៖ ការទាញពិតយឺតជាង (ដែនកំណត់ registry ស្រទាប់តូចៗច្រើន ការពន្លា) ហើយស្រទាប់ដែលបានទុកមិនត្រូវទាញម្តងទៀតទេ។",
      ["pasted"],
    ),
    opts: [nu("mbps", 100, 1, 100000, "Bandwidth in megabits per second.", "កម្រិតបញ្ជូនជាមេកាប៊ីតក្នុងមួយវិនាទី។")],
    s: [
      { input: "nginx 192MB\npostgres 435MB\nredis 128MB", mbps: 100 },
      { input: "app 1.5GiB\nbase 78MB", mbps: 1000 },
    ],
    rel: ["docker-image-layer-size-analyzer", "docker-image-history-analyzer", "docker-system-df-command-generator"],
    refs: REFS,
    run: (o, t) => {
      const items = lines(requireText(t, "size")).map((l) => {
        const m = /^(.*?)\s*([0-9]+(?:\.[0-9]+)?\s*[A-Za-z]*)$/.exec(l);
        const sz = m ? parseSize(m[2]) : null;
        if (!m || sz === null) fail("badInput", { message: `cannot read the size in "${clip(l, 60)}"` });
        return { name: m[1] || "(unnamed)", bytes: sz };
      });
      const total = items.reduce((a, b) => a + b.bytes, 0);
      const mbps = o.int("mbps", 100, 1, 100000);
      const secs = (total * 8) / (mbps * 1_000_000);
      const fmt = (s: number): string =>
        s < 60
          ? `${s.toFixed(1)} s`
          : s < 3600
            ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`
            : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
      return {
        items: items.map((x) => ({
          name: x.name,
          bytes: x.bytes,
          binary: formatBytes(x.bytes),
          decimalMB: Math.round((x.bytes / 1e6) * 100) / 100,
        })),
        totalBytes: total,
        totalBinary: formatBytes(total),
        totalDecimalMB: Math.round((total / 1e6) * 100) / 100,
        download: {
          bandwidthMbps: mbps,
          seconds: Math.round(secs * 10) / 10,
          text: fmt(secs),
          formula: "seconds = bytes x 8 / (Mbps x 1,000,000)",
        },
      };
    },
  }),
  ...imageMore,
};
