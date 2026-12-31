/* Docker Tools: one generator per Docker CLI subcommand, defined as data (see core/cmdgen.ts). Destructive ones carry a read-only preview and never add a force flag. */
import { DPart1 } from "./commands-more-p1";
import { cmdTool, type CmdDef } from "../core/cmdgen";
import type { DockerTool } from "../core/kit";
import { CLI, W } from "./commands-more-p1";
export * from "./commands-more-p1";

export const D: Record<string, CmdDef> = {
  ...DPart1,
  "docker-import-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Import",
    sub: ["import"],
    what: W(
      "creates an image from the contents of a tarball (a filesystem exported by docker export)",
      "បង្កើតរូបភាពពីមាតិកានៃ tarball (ប្រព័ន្ធឯកសារដែលនាំចេញដោយ docker export)",
    ),
    use: W("Use it to restore a flattened filesystem as a single-layer image.", "ប្រើដើម្បីស្តារប្រព័ន្ធឯកសារដែលបានបង្រួមជារូបភាពស្រទាប់តែមួយ។"),
    opts: ["message", "change", "platform", "archiveFile", "repository"],
    extra: {
      archiveFile: {
        kind: "p",
        type: "text",
        def: "web-fs.tar",
        en: "Tar file to import (or - for stdin).",
        kh: "ឯកសារ tar ដែលត្រូវនាំចូល (ឬ - សម្រាប់ stdin)។",
        check: (x) => (x === "" ? "required" : null),
      },
      repository: {
        kind: "p",
        type: "text",
        def: "myapp:imported",
        en: "Image name and tag to create.",
        kh: "ឈ្មោះរូបភាព និង tag ដែលត្រូវបង្កើត។",
        check: (x) => (x === "" ? "required" : null),
      },
    },
    lim: W(
      "Imported images lose CMD, ENTRYPOINT, ENV and the layer history: add them with --change.",
      "រូបភាពដែលបាននាំចូលបាត់ CMD ENTRYPOINT ENV និងប្រវត្តិស្រទាប់៖ បន្ថែមវាដោយ --change។",
    ),
    samples: [
      {
        archiveFile: "web-fs.tar",
        repository: "myapp:imported",
        message: "restored",
        change: 'CMD ["nginx", "-g", "daemon off;"]',
        platform: "",
      },
      { archiveFile: "-", repository: "base:rootfs", message: "", change: "", platform: "linux/amd64" },
    ],
    rel: ["docker-export-command-generator", "docker-load-command-generator", "docker-image-restore-command-generator"],
    refs: CLI,
  },
  "docker-save-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Save",
    sub: ["save"],
    what: W("saves images (with layers and tags) to a tar archive", "រក្សាទុករូបភាព (ជាមួយស្រទាប់ និង tag) ទៅបណ្ណសារ tar"),
    use: W(
      "Use it to move images to a machine without registry access (air-gapped) or to back them up.",
      "ប្រើដើម្បីផ្លាស់ទីរូបភាពទៅម៉ាស៊ីនដែលគ្មានការចូល registry (air-gapped) ឬបម្រុងទុក។",
    ),
    opts: ["output", "platform", "images"],
    extra: {
      images: {
        kind: "p",
        type: "text",
        def: "nginx:1.27-alpine",
        en: "Images to save, separated by spaces.",
        kh: "រូបភាពដែលត្រូវរក្សាទុក បំបែកដោយចន្លោះ។",
        check: (x) => (x.split(/\s+/).every((i) => i !== "") && x !== "" ? null : "required"),
      },
    },
    over: { output: { def: "images.tar" } },
    samples: [
      { images: "nginx:1.27-alpine", output: "nginx.tar", platform: "" },
      { images: "postgres:17 redis:7", output: "stack-images.tar", platform: "linux/amd64" },
    ],
    rel: ["docker-load-command-generator", "docker-image-backup-command-generator", "docker-export-command-generator"],
    refs: CLI,
  },
  "docker-load-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Load",
    sub: ["load"],
    what: W("loads images from a tar archive made by docker save", "ផ្ទុករូបភាពពីបណ្ណសារ tar ដែលបង្កើតដោយ docker save"),
    use: W("Use it on the target machine after copying the archive.", "ប្រើលើម៉ាស៊ីនគោលដៅបន្ទាប់ពីចម្លងបណ្ណសារ។"),
    opts: ["inputFile", "quiet", "platform"],
    over: { inputFile: { def: "images.tar" } },
    lim: W(
      "Only load archives you trust: a tarball can replace the tags of images you already have.",
      "ផ្ទុកតែបណ្ណសារដែលអ្នកទុកចិត្តប៉ុណ្ណោះ៖ tarball អាចជំនួស tag នៃរូបភាពដែលអ្នកមានស្រាប់។",
    ),
    samples: [
      { inputFile: "nginx.tar", quiet: false, platform: "" },
      { inputFile: "stack-images.tar", quiet: true, platform: "linux/amd64" },
    ],
    rel: ["docker-save-command-generator", "docker-image-restore-command-generator", "docker-import-command-generator"],
    refs: CLI,
  },
  "docker-pull-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Pull",
    sub: ["pull"],
    what: W("pulls an image or all tags of a repository from a registry", "ទាញរូបភាព ឬគ្រប់ tag នៃ repository ពី registry"),
    use: W(
      "Use it to fetch a pinned tag or digest, or one platform of a multi-architecture image.",
      "ប្រើដើម្បីទាញ tag ឬ digest ដែលបានខ្ទាស់ ឬប្រព័ន្ធមួយនៃរូបភាពពហុស្ថាបត្យកម្ម។",
    ),
    opts: ["allTags", "platform", "quiet", "image"],
    notes: (v) =>
      /:latest$|^[^:@]+$/.test(String(v.image)) && v.allTags !== true
        ? ["tip: latest changes over time; pin a version tag or a digest for reproducible pulls"]
        : [],
    samples: [
      { image: "nginx:1.27-alpine", allTags: false, platform: "", quiet: false },
      { image: "postgres:17", allTags: false, platform: "linux/arm64", quiet: true },
    ],
    rel: ["docker-image-pull-command-builder", "docker-push-command-generator", "docker-image-reference-parser"],
    refs: ["docker-hub", ...CLI],
  },
  "docker-push-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Push",
    sub: ["push"],
    what: W("pushes an image to a registry", "រុញរូបភាពទៅ registry"),
    use: W(
      "Use it after docker tag and docker login; the registry host must be part of the image name.",
      "ប្រើបន្ទាប់ពី docker tag និង docker login ម៉ាស៊ីន registry ត្រូវតែជាផ្នែកនៃឈ្មោះរូបភាព។",
    ),
    opts: ["allTags", "platform", "quiet", "image"],
    over: { image: { def: "ghcr.io/example/app:1.4.0" } },
    notes: (v) =>
      /^[^/]+$/.test(String(v.image).split(":")[0])
        ? ["WARNING: no registry or namespace in the name: this would push to Docker Hub under library/, which is not allowed"]
        : [],
    samples: [
      { image: "ghcr.io/example/app:1.4.0", allTags: false, platform: "", quiet: false },
      { image: "registry.example.com:5000/team/app", allTags: true, platform: "", quiet: true },
    ],
    rel: ["docker-image-push-command-builder", "docker-tag-command-generator", "docker-login-command-generator"],
    refs: ["docker-hub", ...CLI],
  },
  "docker-tag-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Tag",
    sub: ["tag"],
    what: W("creates a new tag (alias) for an image", "បង្កើត tag (ឈ្មោះក្លែង) ថ្មីសម្រាប់រូបភាព"),
    use: W(
      "Use it to retag a local image with the registry name before pushing.",
      "ប្រើដើម្បីដាក់ tag ថ្មីលើរូបភាពក្នុងម៉ាស៊ីនជាមួយឈ្មោះ registry មុនរុញ។",
    ),
    opts: ["sourceImage", "targetImage"],
    extra: {
      sourceImage: {
        kind: "p",
        type: "text",
        def: "app:latest",
        en: "Existing image (name:tag or id).",
        kh: "រូបភាពដែលមានស្រាប់ (name:tag ឬលេខសម្គាល់)។",
        check: (x) => (x === "" ? "required" : null),
      },
      targetImage: {
        kind: "p",
        type: "text",
        def: "ghcr.io/example/app:1.4.0",
        en: "New name and tag.",
        kh: "ឈ្មោះ និង tag ថ្មី។",
        check: (x) => (x === "" ? "required" : null),
      },
    },
    samples: [
      { sourceImage: "app:latest", targetImage: "ghcr.io/example/app:1.4.0" },
      { sourceImage: "sha256:0123456789ab", targetImage: "registry.example.com/team/app:rc1" },
    ],
    rel: ["docker-push-command-generator", "docker-image-tag-generator", "docker-image-tag-validator"],
    refs: CLI,
  },
  "docker-history-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker History",
    sub: ["history"],
    what: W("shows how an image was built, layer by layer", "បង្ហាញរបៀបដែលរូបភាពត្រូវបាន build ម្តងមួយស្រទាប់"),
    use: W(
      "Use it with --no-trunc and a Go format, then paste the output into the History Analyzer.",
      "ប្រើជាមួយ --no-trunc និងទម្រង់ Go ហើយបិទភ្ជាប់លទ្ធផលក្នុង History Analyzer។",
    ),
    opts: ["human", "noTrunc", "quiet", "format", "platform", "image"],
    samples: [
      { image: "nginx:1.27-alpine", human: true, noTrunc: true, quiet: false, format: "", platform: "" },
      { image: "app:1.0", human: false, noTrunc: false, quiet: true, format: "{{.Size}}\\t{{.CreatedBy}}", platform: "" },
    ],
    rel: ["docker-image-history-analyzer", "docker-image-layer-inspector", "docker-image-layer-size-analyzer"],
    refs: CLI,
  },
  "docker-system-df-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker System DF",
    sub: ["system", "df"],
    what: W("shows disk use of images, containers, volumes and build cache", "បង្ហាញការប្រើថាសរបស់រូបភាព container volume និង build cache"),
    use: W("Use it before a cleanup to see what is taking space (-v for each item).", "ប្រើមុនសម្អាតដើម្បីមើលអ្វីដែលកំពុងប្រើទំហំ (-v សម្រាប់ធាតុនីមួយៗ)។"),
    opts: ["verbose", "format"],
    samples: [
      { verbose: true, format: "" },
      { verbose: false, format: "table {{.Type}}\\t{{.Size}}\\t{{.Reclaimable}}" },
    ],
    rel: ["docker-image-cleanup-command-generator", "docker-image-size-calculator", "docker-system-info-command-generator"],
    refs: ["prune", ...CLI],
  },
  "docker-system-events-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker System Events",
    sub: ["system", "events"],
    what: W("streams real-time events from the Docker daemon", "ស្ទ្រីមព្រឹត្តិការណ៍ពេលវេលាជាក់ស្តែងពី Docker daemon"),
    use: W(
      "Use it to see container start, die, oom and health_status events while debugging.",
      "ប្រើដើម្បីមើលព្រឹត្តិការណ៍ container start die oom និង health_status ពេលបំបាត់កំហុស។",
    ),
    opts: ["since", "until", "filter", "format"],
    over: { filter: { def: "type=container\nevent=die" } },
    samples: [
      { since: "10m", until: "", filter: "type=container\nevent=die", format: "" },
      { since: "", until: "", filter: "event=oom", format: "{{json .}}" },
    ],
    rel: ["docker-logs-command-generator", "docker-container-exit-code-analyzer", "docker-wait-command-generator"],
    refs: CLI,
  },
  "docker-system-info-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker System Info",
    sub: ["system", "info"],
    what: W(
      "prints daemon-wide information such as the storage driver, cgroup version and runtimes",
      "បោះពុម្ពព័ត៌មាន daemon ទាំងមូលដូចជា storage driver កំណែ cgroup និង runtimes",
    ),
    use: W("Use it first when troubleshooting or filing an issue.", "ប្រើមុនគេពេលដោះស្រាយបញ្ហា ឬរាយការណ៍បញ្ហា។"),
    opts: ["format"],
    samples: [{ format: "" }, { format: "{{.ServerVersion}} {{.Driver}} {{.CgroupVersion}}" }],
    rel: ["docker-system-df-command-generator", "docker-context-command-generator", "docker-system-events-command-generator"],
    refs: CLI,
  },
};
export const NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
D["docker-start-command-generator"].extra!.attach.def = false;
D["docker-start-command-generator"].opts = ["attach", "interactive", "containers"];
D["docker-start-command-generator"].samples = [
  { containers: "web", interactive: false, attach: false },
  { containers: "web", interactive: true, attach: true },
];
D["docker-system-df-command-generator"].over = { verbose: { def: false } };
D["docker-top-command-generator"].lim = W(
  "docker top runs ps on the host for the container processes; the options available depend on the host.",
  "docker top ដំណើរការ ps លើម៉ាស៊ីនសម្រាប់ដំណើរការរបស់ container៖ ជម្រើសដែលមានអាស្រ័យលើម៉ាស៊ីន។",
);

export const commandMore: Record<string, DockerTool> = Object.fromEntries(Object.entries(D).map(([k, v]) => [k, cmdTool(v)]));
