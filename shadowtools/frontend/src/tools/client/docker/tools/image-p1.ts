/* Docker Tools: image names, tags, digests, metadata, manifests, history and layers. All inspection tools read pasted data only; nothing is pulled and no size is estimated. (part 1 of 2) */
import { fail } from "../core/errors";
import { clip, formatBytes, isSecretName, maskUrlCredentials, parseImageRef, requireText, unique } from "../core/docker-common";
import { DIGEST_ANY, SHA256, semver, parseInspect, parseManifest, type Descriptor } from "../core/imagedata";
import { limit, mk, tx, bo, type DockerTool } from "../core/kit";
import { out } from "../core/spec";

export const REFS = ["oci-image-spec", "docker-hub"];
export const PASTED = limit("", "", ["pasted", "secrets"]);
export const HIST_S =
  'IMAGE          CREATED        CREATED BY                                      SIZE      COMMENT\nabc123def456   2 weeks ago    CMD ["nginx" "-g" "daemon off;"]            0B        buildkit.dockerfile.v0\n<missing>      2 weeks ago    RUN /bin/sh -c apt-get update && apt-get install -y curl # buildkit   58.3MB    buildkit.dockerfile.v0\n<missing>      2 weeks ago    COPY . /app # buildkit                          1.2MB     buildkit.dockerfile.v0\n<missing>      3 weeks ago    /bin/sh -c #(nop)  ADD file:abc in /            77.8MB    \n';
export const INSPECT_S = JSON.stringify(
  [
    {
      Id: "sha256:" + "a".repeat(64),
      RepoTags: ["app:1.0"],
      RepoDigests: ["app@sha256:" + "b".repeat(64)],
      Created: "2025-01-02T03:04:05Z",
      Os: "linux",
      Architecture: "arm64",
      Variant: "v8",
      Size: 123456789,
      Config: {
        User: "app",
        Env: ["PATH=/usr/bin", "API_TOKEN=abc"],
        Cmd: ["node", "server.js"],
        ExposedPorts: { "3000/tcp": {} },
        WorkingDir: "/app",
        Labels: { "org.opencontainers.image.source": "https://github.com/example/app" },
      },
      RootFS: { Type: "layers", Layers: ["sha256:" + "1".repeat(64), "sha256:" + "2".repeat(64)] },
    },
  ],
  null,
  1,
);
export const MANIFEST_S = JSON.stringify(
  {
    schemaVersion: 2,
    mediaType: "application/vnd.oci.image.manifest.v1+json",
    config: { mediaType: "application/vnd.oci.image.config.v1+json", digest: "sha256:" + "c".repeat(64), size: 1470 },
    layers: [
      { mediaType: "application/vnd.oci.image.layer.v1.tar+gzip", digest: "sha256:" + "d".repeat(64), size: 2811478 },
      { mediaType: "application/vnd.oci.image.layer.v1.tar+gzip", digest: "sha256:" + "e".repeat(64), size: 5402 },
    ],
  },
  null,
  1,
);
export const INDEX_S = JSON.stringify(
  {
    schemaVersion: 2,
    mediaType: "application/vnd.oci.image.index.v1+json",
    manifests: [
      {
        mediaType: "application/vnd.oci.image.manifest.v1+json",
        digest: "sha256:" + "a".repeat(64),
        size: 525,
        platform: { architecture: "amd64", os: "linux" },
      },
      {
        mediaType: "application/vnd.oci.image.manifest.v1+json",
        digest: "sha256:" + "b".repeat(64),
        size: 525,
        platform: { architecture: "arm64", os: "linux", variant: "v8" },
      },
    ],
  },
  null,
  1,
);

export const TAG = /^[\w][\w.-]{0,127}$/;
export const FLOATING = new Set(["latest", "stable", "edge", "nightly", "main", "master", "dev", "develop", "current", "lts", "rolling"]);
export const lines = (t: string): string[] =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));

export const imageToolsPart1: Record<string, DockerTool> = {
  "docker-image-name-generator": mk({
    kh: "កម្មវិធីបង្កើតឈ្មោះរូបភាព Docker",
    ov: [
      "Builds a valid image name from registry, namespace, repository, tag and digest, checks it against the reference grammar, and shows the canonical form Docker resolves it to.",
      "បង្កើតឈ្មោះរូបភាពត្រឹមត្រូវពី registry namespace repository tag និង digest ពិនិត្យតាមវេយ្យាករណ៍ឯកសារយោង ហើយបង្ហាញទម្រង់ canonical ដែល Docker បកស្រាយ។",
    ],
    use: [
      "Use it before tagging or pushing to be sure the name is accepted by the registry.",
      "ប្រើមុន tag ឬ push ដើម្បីប្រាកដថា registry ទទួលយកឈ្មោះ។",
    ],
    lim: limit(
      "The grammar is checked, not whether the repository exists or you may push to it; registries add their own rules (Docker Hub needs a namespace, GHCR needs lower-case owner names).",
      "វេយ្យាករណ៍ត្រូវបានពិនិត្យ មិនមែនថា repository មាន ឬអ្នកអាច push បានទេ៖ registry បន្ថែមច្បាប់ផ្ទាល់ខ្លួន (Docker Hub ត្រូវការ namespace GHCR ត្រូវការឈ្មោះម្ចាស់អក្សរតូច)។",
      ["generated"],
    ),
    input: false,
    opts: [
      tx("registry", "ghcr.io", "Registry host (empty: Docker Hub).", "ម៉ាស៊ីន registry (ទទេ៖ Docker Hub)។"),
      tx("namespace", "example", "User, organisation or project.", "អ្នកប្រើ អង្គការ ឬគម្រោង។"),
      tx("repository", "my-app", "Repository name.", "ឈ្មោះ repository។"),
      tx("tag", "1.4.0", "Tag (empty: none).", "tag (ទទេ៖ គ្មាន)។"),
      tx("digest", "", "Digest to pin (sha256:...).", "digest ដែលត្រូវខ្ទាស់ (sha256:...)។"),
    ],
    s: [
      { registry: "ghcr.io", namespace: "example", repository: "my-app", tag: "1.4.0", digest: "" },
      { registry: "", namespace: "", repository: "nginx", tag: "1.27-alpine", digest: "" },
    ],
    rel: ["docker-image-reference-parser", "docker-image-tag-validator", "docker-tag-command-generator"],
    refs: [...REFS, "oci-distribution-spec"],
    run: (o) => {
      const g = (n: string): string => (o.str(n, "") ?? "").trim().replace(/^\/+|\/+$/g, "");
      const name =
        [g("registry"), g("namespace"), g("repository")].filter(Boolean).join("/") +
        (g("tag") ? `:${g("tag")}` : "") +
        (g("digest") ? `@${g("digest")}` : "");
      if (g("repository") === "") fail("emptyInput", { name: "repository" });
      const r = parseImageRef(name);
      if (r.issues.length) fail("badInput", { message: r.issues[0] });
      return out(
        `${name}\n# canonical: ${r.canonical}\n# registry: ${r.domain}, repository path: ${r.path}${r.implicitLatest ? " (no tag: Docker uses :latest)" : ""}\n`,
        "image-name.txt",
      );
    },
  }),
  "docker-image-tag-generator": mk({
    kh: "កម្មវិធីបង្កើត Tag រូបភាព Docker",
    ov: [
      "Creates a consistent set of tags from a version, git commit, branch and build date: the exact version, major.minor and major floating tags for releases, a short commit tag, a branch tag and an optional latest, plus docker tag commands. Pre-releases never get floating tags.",
      "បង្កើតសំណុំ tag ស្របគ្នាពីកំណែ git commit សាខា និងកាលបរិច្ឆេទ build៖ កំណែពិតប្រាកដ tag អណ្តែត major.minor និង major សម្រាប់ការចេញផ្សាយ tag commit ខ្លី tag សាខា និង latest ជាជម្រើស បូកពាក្យបញ្ជា docker tag។ ការចេញផ្សាយមុនមិនទទួល tag អណ្តែតទេ។",
    ],
    use: [
      "Use it in CI to tag every build immutably and promote floating tags only on releases.",
      "ប្រើក្នុង CI ដើម្បី tag រាល់ build ដោយមិនផ្លាស់ប្តូរ ហើយលើក tag អណ្តែតតែលើការចេញផ្សាយ។",
    ],
    lim: limit(
      "The date and commit are taken from your input (the page never reads a clock or a repository), so the same input always gives the same tags. Floating tags move: deploy by digest or exact tag.",
      "កាលបរិច្ឆេទ និង commit ត្រូវបានយកពីធាតុចូលរបស់អ្នក (ទំព័រមិនអានម៉ោង ឬ repository ទេ) ដូច្នេះធាតុចូលដូចគ្នាផ្តល់ tag ដូចគ្នា។ tag អណ្តែតផ្លាស់ទី៖ ដាក់ពង្រាយតាម digest ឬ tag ពិតប្រាកដ។",
      ["generated"],
    ),
    input: false,
    opts: [
      tx("image", "ghcr.io/example/app", "Image name without tag.", "ឈ្មោះរូបភាពគ្មាន tag។"),
      tx(
        "version",
        "1.4.2",
        "Release version (SemVer, optional leading v). Empty for non-release builds.",
        "កំណែចេញផ្សាយ (SemVer v នាំមុខជាជម្រើស)។ ទទេសម្រាប់ build មិនមែនការចេញផ្សាយ។",
      ),
      tx("gitSha", "9fceb02d0ae598e95dc970b74767f19372d61af8", "Git commit (7 to 40 hex digits).", "git commit (ខ្ទង់ hex 7 ដល់ 40)។"),
      tx("branch", "main", "Git branch (sanitised for a tag).", "សាខា git (សម្អាតសម្រាប់ tag)។"),
      tx("buildDate", "", "Build date as YYYYMMDD (optional).", "កាលបរិច្ឆេទ build ជា YYYYMMDD (ជាជម្រើស)។"),
      bo("floating", true, "Add major.minor and major tags for stable releases.", "បន្ថែម tag major.minor និង major សម្រាប់ការចេញផ្សាយស្ថិរភាព។"),
      bo("latest", false, "Add latest for stable releases.", "បន្ថែម latest សម្រាប់ការចេញផ្សាយស្ថិរភាព។"),
    ],
    s: [
      {
        image: "ghcr.io/example/app",
        version: "1.4.2",
        gitSha: "9fceb02d0ae598e95dc970b74767f19372d61af8",
        branch: "main",
        buildDate: "20250102",
        floating: true,
        latest: true,
      },
      { image: "app", version: "", gitSha: "9fceb02", branch: "feature/Login Page", buildDate: "", floating: true, latest: false },
    ],
    rel: ["docker-image-tag-validator", "docker-image-tag-comparison", "docker-tag-command-generator"],
    refs: REFS,
    run: (o) => {
      const image = (o.str("image", "app") ?? "").trim();
      const ir = parseImageRef(image);
      if (ir.tag || ir.digest || ir.issues.length) fail("badInput", { message: ir.issues[0] ?? "enter the image name without a tag" });
      const v = (o.str("version", "") ?? "").trim();
      const sha = (o.str("gitSha", "") ?? "").trim().toLowerCase();
      const date = (o.str("buildDate", "") ?? "").trim();
      if (sha !== "" && !/^[0-9a-f]{7,40}$/.test(sha)) fail("badInput", { message: "the commit must be 7 to 40 hex digits" });
      if (date !== "" && !/^\d{8}$/.test(date)) fail("badInput", { message: "the build date must look like 20250102" });
      const tags: string[] = [];
      const sv = v === "" ? null : semver(v);
      if (v !== "" && !sv) fail("badInput", { message: "the version must be SemVer (1.2.3 or 1.2.3-rc.1)" });
      if (sv) {
        const exact = `${sv.major}.${sv.minor}.${sv.patch}${sv.pre ? `-${sv.pre}` : ""}`;
        tags.push(exact);
        if (!sv.pre && o.bool("floating", true)) tags.push(`${sv.major}.${sv.minor}`, `${sv.major}`);
        if (!sv.pre && o.bool("latest", false)) tags.push("latest");
      }
      if (sha) tags.push(`sha-${sha.slice(0, 7)}`);
      const branch = (o.str("branch", "") ?? "")
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^[-.]+|[-.]+$/g, "")
        .slice(0, 100);
      if (branch && !sv) tags.push(date ? `${branch}-${date}` : branch);
      if (date && sv) tags.push(`${exactOf(sv)}-${date}`);
      const list = unique(tags).filter((t) => TAG.test(t));
      if (list.length === 0) fail("emptyInput", { name: "version, commit or branch" });
      return out(
        [
          ...list.map((t) => `${image}:${t}`),
          "",
          "# docker tag commands (source: the image you just built)",
          ...list.map((t) => `docker tag ${image}:build ${image}:${t}`),
        ].join("\n"),
        "tags.txt",
        { tags: list.length },
      );
    },
  }),
  "docker-image-tag-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Tag រូបភាព Docker",
    ov: [
      "Validates image tags (one per line): allowed characters, 128 character limit, leading dot or dash, and warns about floating tags such as latest and tags that look like secrets or contain upper case.",
      "ផ្ទៀងផ្ទាត់ tag រូបភាព (មួយក្នុងមួយបន្ទាត់)៖ តួអក្សរដែលអនុញ្ញាត ដែនកំណត់ 128 តួអក្សរ ចំណុច ឬសហសញ្ញានាំមុខ ហើយព្រមានអំពី tag អណ្តែតដូចជា latest និង tag ដែលមើលទៅដូចសម្ងាត់។",
    ],
    use: ["Use it before pushing release tags.", "ប្រើមុន push tag ចេញផ្សាយ។"],
    lim: limit(
      "Only the tag grammar is checked; a valid tag can still already exist in the registry.",
      "មានតែវេយ្យាករណ៍ tag ប៉ុណ្ណោះត្រូវបានពិនិត្យ៖ tag ត្រឹមត្រូវអាចមានរួចហើយក្នុង registry។",
      ["static"],
    ),
    s: [{ input: "1.4.2\nlatest\nv2.0.0-rc.1\n-bad\nfeature/login" }, { input: "sha-9fceb02\nstable\nthis-tag-is-fine_1.0" }],
    rel: ["docker-image-tag-generator", "docker-image-tag-comparison", "docker-image-name-generator"],
    refs: REFS,
    run: (_o, t) => {
      const rows = lines(requireText(t, "tag")).map((tag) => {
        const issues: string[] = [];
        const warnings: string[] = [];
        if (!TAG.test(tag))
          issues.push(
            tag.length > 128
              ? "longer than 128 characters"
              : /^[.-]/.test(tag)
                ? "must not start with . or -"
                : "only letters, digits, _ . - are allowed",
          );
        if (FLOATING.has(tag.toLowerCase())) warnings.push("a floating tag: it points to different images over time");
        if (tag !== tag.toLowerCase() && issues.length === 0)
          warnings.push("contains upper case: allowed, but many tools lower-case names");
        if (isSecretName(tag)) warnings.push("looks like it contains a secret word; tags are public in the registry");
        return { tag: clip(tag, 140), valid: issues.length === 0, issues, warnings };
      });
      return { total: rows.length, valid: rows.filter((r) => r.valid).length, invalid: rows.filter((r) => !r.valid).length, tags: rows };
    },
  }),
  "docker-image-reference-parser": mk({
    kh: "កម្មវិធីវិភាគឯកសារយោងរូបភាព Docker",
    ov: [
      "Splits image references (one per line) into registry, repository path, tag and digest following the Docker distribution grammar, shows the canonical name and says when :latest is implied.",
      "បំបែកឯកសារយោងរូបភាព (មួយក្នុងមួយបន្ទាត់) ទៅជា registry ផ្លូវ repository tag និង digest តាមវេយ្យាករណ៍ Docker បង្ហាញឈ្មោះ canonical និងប្រាប់ពេល :latest ត្រូវបានបញ្ជាក់។",
    ],
    use: [
      "Use it to understand names such as ghcr.io/org/app:1.2@sha256:... or localhost:5000/team/app.",
      "ប្រើដើម្បីយល់ឈ្មោះដូចជា ghcr.io/org/app:1.2@sha256:... ឬ localhost:5000/team/app។",
    ],
    lim: limit(
      "Syntax only: the registry is not contacted, so existence and access are not checked.",
      "វាក្យសម្ព័ន្ធតែប៉ុណ្ណោះ៖ registry មិនត្រូវបានទាក់ទង ដូច្នេះការមាន និងការចូលដំណើរការមិនត្រូវបានពិនិត្យទេ។",
      ["static"],
    ),
    s: [
      { input: "nginx\nghcr.io/example/app:1.4.0\nlocalhost:5000/team/app@sha256:" + "a".repeat(64) },
      { input: "docker.io/library/redis:7-alpine\nBad_Name:tag" },
    ],
    rel: ["docker-image-name-generator", "docker-hub-image-reference-inspector", "docker-image-digest-inspector"],
    refs: [...REFS, "oci-distribution-spec"],
    run: (_o, t) => ({
      references: lines(requireText(t, "image reference")).map((l) => {
        const r = parseImageRef(l);
        return {
          input: clip(maskUrlCredentials(l)),
          valid: r.issues.length === 0,
          registry: r.domain,
          repositoryPath: r.path,
          tag: r.tag || null,
          digest: r.digest || null,
          canonical: r.issues.length ? null : r.canonical,
          impliesLatest: r.implicitLatest,
          dockerHub: r.isHub,
          issues: r.issues,
        };
      }),
    }),
  }),
  "docker-image-digest-inspector": mk({
    kh: "កម្មវិធីពិនិត្យ Digest រូបភាព Docker",
    ov: [
      "Finds digests (sha256:...) in pasted text such as docker pull output, RepoDigests or image@sha256 references, validates their algorithm and length, and explains whether each pins an image, a manifest or a layer.",
      "រក digest (sha256:...) ក្នុងអត្ថបទដែលបានបិទភ្ជាប់ដូចជាលទ្ធផល docker pull RepoDigests ឬឯកសារយោង image@sha256 ផ្ទៀងផ្ទាត់ក្បួនដោះស្រាយ និងប្រវែង ហើយពន្យល់ថាតើនីមួយៗខ្ទាស់រូបភាព manifest ឬស្រទាប់។",
    ],
    use: [
      "Use it to check a digest before pinning FROM image@sha256:... in a Dockerfile.",
      "ប្រើដើម្បីពិនិត្យ digest មុនខ្ទាស់ FROM image@sha256:... ក្នុង Dockerfile។",
    ],
    lim: limit(
      "A digest is checked for shape only; this page cannot recompute it from the content or confirm it exists in a registry. A tag digest and a per-platform digest differ.",
      "digest ត្រូវបានពិនិត្យតែរូបរាងប៉ុណ្ណោះ៖ ទំព័រនេះមិនអាចគណនាវាឡើងវិញពីមាតិកា ឬបញ្ជាក់ថាវាមានក្នុង registry ទេ។ digest របស់ tag និង digest ក្នុងមួយប្រព័ន្ធខុសគ្នា។",
      ["static"],
    ),
    s: [
      { input: "Digest: sha256:" + "a".repeat(64) + "\nStatus: Downloaded newer image for nginx:latest\nnginx@sha256:" + "b".repeat(64) },
      { input: "sha256:1234\nsha512:" + "c".repeat(128) },
    ],
    rel: ["docker-image-reference-parser", "docker-image-manifest-viewer", "docker-image-layer-inspector"],
    refs: ["oci-image-spec", "oci-distribution-spec"],
    run: (_o, t) => {
      const text = requireText(t, "text with digests");
      const found = unique(text.match(/[a-z][a-z0-9]*(?:[+._-][a-z][a-z0-9]*)*:[0-9a-zA-Z]{4,}/g) ?? []).filter(
        (d) => /^(sha256|sha512|sha384|blake3):/.test(d) || DIGEST_ANY.test(d),
      );
      return {
        found: found.length,
        digests: found.map((d) => {
          const [alg, hex] = d.split(":");
          const need = alg === "sha256" ? 64 : alg === "sha512" ? 128 : alg === "sha384" ? 96 : 0;
          const valid = /^[0-9a-f]+$/.test(hex) && (need === 0 ? hex.length >= 32 : hex.length === need);
          return {
            digest: d,
            algorithm: alg,
            hexLength: hex.length,
            valid,
            note: valid
              ? alg === "sha256"
                ? "usable as image@sha256:... or as a manifest or layer digest"
                : "valid shape; Docker and OCI registries normally use sha256"
              : need
                ? `${alg} digests have ${need} lower-case hex digits`
                : "unknown algorithm or too short",
          };
        }),
      };
    },
  }),
  "docker-image-metadata-viewer": mk({
    kh: "កម្មវិធីមើល Metadata រូបភាព Docker",
    ov: [
      "Shows the useful fields of docker image inspect JSON: id, tags, digests, platform, creation time, size, user, working directory, entrypoint, command, exposed ports, volumes, labels, healthcheck and environment variable names (values are masked).",
      "បង្ហាញវាលមានប្រយោជន៍នៃ JSON docker image inspect៖ id tag digest ប្រព័ន្ធ ពេលបង្កើត ទំហំ អ្នកប្រើ ថតការងារ entrypoint ពាក្យបញ្ជា ច្រកបង្ហាញ volume ស្លាក healthcheck និងឈ្មោះអថេរបរិស្ថាន (តម្លៃត្រូវបានបិទបាំង)។",
    ],
    use: [
      "Use it on the output of docker image inspect IMAGE to review how an image is configured.",
      "ប្រើលើលទ្ធផលនៃ docker image inspect IMAGE ដើម្បីពិនិត្យរបៀបកំណត់រចនាសម្ព័ន្ធរូបភាព។",
    ],
    lim: PASTED,
    sensitive: true,
    s: [
      { input: INSPECT_S },
      {
        input: JSON.stringify({
          architecture: "amd64",
          os: "linux",
          config: { Cmd: ["sh"], Env: ["PATH=/usr/bin"] },
          rootfs: { type: "layers", diff_ids: ["sha256:" + "1".repeat(64)] },
        }),
      },
    ],
    rel: ["docker-inspect-command-generator", "docker-image-architecture-inspector", "docker-image-layer-inspector"],
    refs: REFS,
    run: (_o, t) => ({
      images: parseInspect(t).map((i) => ({
        id: i.id,
        tags: i.repoTags,
        digests: i.repoDigests,
        platform: [i.os, i.arch, i.variant].filter(Boolean).join("/"),
        created: i.created,
        sizeBytes: i.size,
        size: i.size === null ? null : formatBytes(i.size),
        layers: i.layers.length,
        user: i.user || "(root: no USER set)",
        workdir: i.workdir,
        entrypoint: i.entrypoint,
        cmd: i.cmd,
        exposedPorts: i.ports,
        volumes: i.volumes,
        labels: i.labels,
        healthcheck: i.healthcheck,
        environment: i.env.map((e) => ({ name: e.key, value: e.hasValue ? "***" : "(empty)" })),
        source: i.source,
      })),
    }),
  }),
  "docker-image-manifest-viewer": mk({
    kh: "កម្មវិធីមើល Manifest រូបភាព Docker",
    ov: [
      "Reads an OCI or Docker manifest or image index (from docker manifest inspect, a registry API response or crane/skopeo) and lists its media type, config, layers with sizes and, for an index, every platform.",
      "អាន manifest OCI ឬ Docker ឬ image index (ពី docker manifest inspect ការឆ្លើយតប API របស់ registry ឬ crane/skopeo) ហើយរាយប្រភេទ media config ស្រទាប់ជាមួយទំហំ និងសម្រាប់ index គ្រប់ប្រព័ន្ធ។",
    ],
    use: [
      "Use it to see what a tag really contains and how big the compressed download is.",
      "ប្រើដើម្បីមើលអ្វីដែល tag មានពិតប្រាកដ និងទំហំទាញយកដែលបានបង្រួម។",
    ],
    lim: limit(
      "Sizes are the compressed sizes written in the manifest; the unpacked size on disk is larger and is not in a manifest.",
      "ទំហំគឺជាទំហំបង្រួមដែលសរសេរក្នុង manifest៖ ទំហំដែលបានពន្លាលើថាសធំជាង ហើយមិនមានក្នុង manifest ទេ។",
      ["pasted"],
    ),
    s: [{ input: MANIFEST_S }, { input: INDEX_S }],
    rel: ["docker-image-manifest-validator", "docker-image-architecture-inspector", "docker-registry-manifest-inspector"],
    refs: ["oci-image-spec", "oci-distribution-spec"],
    run: (_o, t) => {
      const m = parseManifest(t);
      const total = m.layers.reduce((a, l) => a + (l.size ?? 0), 0) + (m.config?.size ?? 0);
      return {
        kind: m.kind,
        schemaVersion: m.schemaVersion,
        mediaType: m.mediaType || "(not set)",
        config: m.config,
        layers: m.layers.map((l, i) => ({
          index: i,
          mediaType: l.mediaType,
          digest: l.digest,
          size: l.size,
          sizeText: l.size === null ? null : formatBytes(l.size),
        })),
        layerCount: m.layers.length,
        compressedTotal: m.kind === "manifest" ? { bytes: total, text: formatBytes(total) } : null,
        platforms: m.manifests.map((d) => ({
          platform: d.platform ? [d.platform.os, d.platform.arch, d.platform.variant].filter(Boolean).join("/") : "(none)",
          digest: d.digest,
          size: d.size,
          mediaType: d.mediaType,
          ...(d.annotations?.["vnd.docker.reference.type"] ? { attestation: true } : {}),
        })),
        annotations: m.annotations,
        subject: m.subject,
        note: m.kind === "schema1" ? "Docker image manifest schema 1 is deprecated and not shown in detail" : undefined,
      };
    },
  }),
  "docker-image-manifest-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Manifest រូបភាព Docker",
    ov: [
      "Checks a manifest or index against the OCI image specification: schemaVersion 2, known media types, config and layer descriptors with valid digests and non-negative sizes, duplicate layers, and platform entries in an index.",
      "ពិនិត្យ manifest ឬ index តាមលក្ខណៈបច្ចេកទេសរូបភាព OCI៖ schemaVersion 2 ប្រភេទ media ដែលស្គាល់ descriptor របស់ config និងស្រទាប់ជាមួយ digest ត្រឹមត្រូវ និងទំហំមិនអវិជ្ជមាន ស្រទាប់ស្ទួន និងធាតុប្រព័ន្ធក្នុង index។",
    ],
    use: [
      "Use it before pushing a hand-made manifest or when a registry rejects one.",
      "ប្រើមុន push manifest ធ្វើដោយដៃ ឬពេល registry បដិសេធ។",
    ],
    lim: limit(
      "Structure and formats are checked; digests are not recomputed and blobs are not fetched, so a manifest can pass here and still point to missing blobs.",
      "រចនាសម្ព័ន្ធ និងទម្រង់ត្រូវបានពិនិត្យ៖ digest មិនត្រូវបានគណនាឡើងវិញ ហើយ blob មិនត្រូវបានទាញយកទេ ដូច្នេះ manifest អាចឆ្លងទីនេះ ហើយនៅតែចង្អុលទៅ blob ដែលបាត់។",
      ["static"],
    ),
    s: [
      { input: MANIFEST_S },
      {
        input: JSON.stringify({
          schemaVersion: 1,
          config: { digest: "sha256:123", size: -1 },
          layers: [
            { digest: "sha256:" + "d".repeat(64), size: 1 },
            { digest: "sha256:" + "d".repeat(64), size: 1 },
          ],
        }),
      },
    ],
    rel: ["docker-image-manifest-viewer", "docker-image-manifest-generator", "docker-registry-manifest-inspector"],
    refs: ["oci-image-spec", "oci-distribution-spec"],
    run: (_o, t) => {
      const m = parseManifest(t);
      const f: { severity: "error" | "warning"; message: string }[] = [];
      const e = (message: string): void => void f.push({ severity: "error", message });
      const w = (message: string): void => void f.push({ severity: "warning", message });
      if (m.schemaVersion !== 2) e(`schemaVersion must be 2 (found ${m.schemaVersion ?? "none"})`);
      const MT = [
        "application/vnd.oci.image.manifest.v1+json",
        "application/vnd.oci.image.index.v1+json",
        "application/vnd.docker.distribution.manifest.v2+json",
        "application/vnd.docker.distribution.manifest.list.v2+json",
      ];
      if (m.mediaType === "") w("mediaType is not set (optional in OCI, required by Docker v2 and recommended)");
      else if (!MT.includes(m.mediaType)) e(`unknown mediaType ${m.mediaType}`);
      const chk = (d: Descriptor, where: string): void => {
        if (!DIGEST_ANY.test(d.digest)) e(`${where}: invalid digest "${clip(d.digest, 30)}"`);
        else if (d.digest.startsWith("sha256:") && !SHA256.test(d.digest)) e(`${where}: sha256 digests have 64 lower-case hex digits`);
        if (d.size === null || !Number.isInteger(d.size) || d.size < 0) e(`${where}: size must be a non-negative integer`);
        if (d.mediaType === "") w(`${where}: mediaType is missing`);
      };
      if (m.kind === "schema1") e("this is a Docker schema 1 manifest (fsLayers), which is deprecated");
      else if (m.kind === "index") {
        if (m.manifests.length === 0) e("an index needs at least one manifest");
        m.manifests.forEach((d, i) => {
          chk(d, `manifests[${i}]`);
          if (!d.platform && !d.annotations?.["vnd.docker.reference.type"]) w(`manifests[${i}] has no platform`);
        });
        if (new Set(m.manifests.map((d) => `${d.platform?.os}/${d.platform?.arch}/${d.platform?.variant}`)).size < m.manifests.length)
          w("two entries have the same platform");
      } else {
        if (!m.config) e("config is missing");
        else chk(m.config, "config");
        if (m.layers.length === 0) w("no layers (valid for a scratch image or an artifact)");
        m.layers.forEach((l, i) => chk(l, `layers[${i}]`));
        if (new Set(m.layers.map((l) => l.digest)).size < m.layers.length)
          w("the same layer digest appears more than once (allowed, usually identical empty layers)");
      }
      return {
        valid: !f.some((x) => x.severity === "error"),
        errors: f.filter((x) => x.severity === "error").length,
        warnings: f.filter((x) => x.severity === "warning").length,
        findings: f,
      };
    },
  }),
};

export const exactOf = (s: { major: number; minor: number; patch: number; pre: string }): string =>
  `${s.major}.${s.minor}.${s.patch}${s.pre ? `-${s.pre}` : ""}`;
