/* Docker Tools: cleanup command generators and analyzers of pasted docker output (agent B).
 * Everything here only writes or reads text. Destructive commands carry a warning block, a read-only preview first, no -f unless the
 * "I understand" option is ticked, and a backup hint for volumes. */
import {
  O,
  arr,
  bo,
  head,
  block,
  cell,
  clip,
  cmt,
  dockerName,
  fail,
  fmtBytes,
  join,
  lim,
  line,
  mk,
  obj,
  out,
  parseBytes,
  parseJson,
  parseTable,
  pct,
  round,
  shellOf,
  top,
  tx,
  ta,
  warn,
  type DockerTool,
  type Opts,
  type Shell,
} from "../core/b-kit";
import { parseDf } from "../core/b-df";
import { cleanupMoreTools } from "./cleanup-more";

const REFS = ["prune", "cli-reference"];
const DESTROY = (en: string, kh: string) => lim("destroy", en, kh);
const BACKUP_HINT =
  "Named volumes hold your data. Back them up first (see the volume backup script generator) and read the preview output before you delete anything.";

export type PruneKind = "system" | "image" | "container" | "volume" | "network" | "builder" | "buildx";

const UNTIL = tx(
  "until",
  "",
  "Only objects older than this (24h, 72h, 168h). Empty = no age filter.",
  "តែវត្ថុចាស់ជាងនេះ (24h, 72h, 168h)។ ទទេ = គ្មានតម្រងអាយុ។",
);
const LABEL = tx(
  "label",
  "",
  "Only objects with this label (key or key=value). Prefix with ! to exclude: !keep=true.",
  "តែវត្ថុដែលមាន label នេះ (key ឬ key=value)។ ដាក់ ! ខាងមុខដើម្បីមិនរាប់បញ្ចូល៖ !keep=true។",
);
const ALL = bo(
  "all",
  false,
  "Include every unused object, not only dangling ones (-a).",
  "រួមបញ្ចូលវត្ថុដែលមិនបានប្រើទាំងអស់ មិនមែនតែ dangling ទេ (-a)។",
);

export function filters(o: Opts, kinds: { until?: boolean; label?: boolean }): string[][] {
  const f: string[][] = [];
  const u = (o.str("until", "") ?? "").trim();
  if (u && kinds.until !== false) {
    if (!/^\d{1,6}[smh]$/.test(u) && !/^\d{4}-\d{2}-\d{2}(T[\d:.Z+-]+)?$/.test(u))
      fail("bBadValue", { name: "until", detail: `${clip(u, 20)}: use a duration like 24h or a timestamp` });
    f.push(["--filter", `until=${u}`]);
  }
  const l = (o.str("label", "") ?? "").trim();
  if (l && kinds.label !== false) {
    const neg = l.startsWith("!");
    const body = neg ? l.slice(1) : l;
    if (!/^[A-Za-z0-9][A-Za-z0-9_.\-/]{0,100}(=[^\s'"`$;&|<>\\]{0,100})?$/.test(body))
      fail("bBadValue", { name: "label", detail: clip(l, 30) });
    const eq = body.indexOf("=");
    f.push(["--filter", neg ? (eq > 0 ? `label!=${body}` : `label!=${body}`) : `label=${body}`]);
  }
  return f;
}

const PREVIEW: Record<PruneKind, string[][]> = {
  system: [["docker", "system", "df", "-v"]],
  image: [
    ["docker", "image", "ls", "--filter", "dangling=true"],
    ["docker", "image", "ls", "-a"],
  ],
  container: [["docker", "container", "ls", "-a", "--filter", "status=exited", "--filter", "status=created"]],
  volume: [
    ["docker", "volume", "ls", "--filter", "dangling=true"],
    ["docker", "system", "df", "-v"],
  ],
  network: [["docker", "network", "ls"]],
  builder: [["docker", "builder", "du"]],
  buildx: [["docker", "buildx", "du"]],
};
const WHAT: Record<PruneKind, string> = {
  system:
    "stopped containers, unused networks, dangling images and build cache (with --all: every unused image; with --volumes: unused volumes)",
  image: "dangling images (with --all: every image that no container uses)",
  container: "ALL stopped containers (their writable layers and anonymous volume links are lost)",
  volume: "unused volumes (since Docker 23.0 only anonymous ones, unless --all is set: then named volumes too, with their data)",
  network: "networks that no container uses",
  builder: "build cache (with --all: also cache that is still referenced)",
  buildx: "build cache of the current buildx builder",
};

/** The warning, preview and the prune command for one kind. */
export function pruneScript(shell: Shell, kind: PruneKind, o: Opts, extra: string[][] = []): string {
  const force = o.bool("iUnderstand", false);
  const all = o.bool("all", false);
  const vol = kind === "system" && o.bool("volumes", false);
  const base =
    kind === "system"
      ? ["docker", "system", "prune"]
      : kind === "builder"
        ? ["docker", "builder", "prune"]
        : kind === "buildx"
          ? ["docker", "buildx", "prune"]
          : ["docker", kind, "prune"];
  const flags: string[][] = [];
  if (all) flags.push(["--all"]);
  if (vol) flags.push(["--volumes"]);
  flags.push(...filters(o, { until: kind !== "volume", label: true }), ...extra);
  if (force) flags.push(["--force"]);
  const dataLoss = kind === "volume" || vol || kind === "container";
  return join(
    head(shell, `docker ${kind} prune`, "Linux, macOS, Windows (Docker Desktop or Engine)"),
    warn(
      `This deletes ${WHAT[kind]}.`,
      dataLoss
        ? "Deleted volumes and container layers cannot be recovered. Nothing here asks again once -f/--force is used."
        : "Deleted objects cannot be restored, only pulled or rebuilt again.",
      "Check the target first: docker context ls  (and 'docker info' for the host you are on).",
    ),
    cmt("1. Read-only preview: see what exists before you delete (these commands change nothing)."),
    PREVIEW[kind].map((p) => line(shell, ...p)).join("\n"),
    (kind === "volume" || vol || kind === "system") && cmt(BACKUP_HINT),
    cmt(
      force
        ? "2. Prune WITHOUT a confirmation prompt (you ticked 'I understand'):"
        : "2. Prune. Docker shows the list size and asks for confirmation (y/N); no -f is added:",
    ),
    block(shell, base, flags),
    cmt("3. Check the result: docker system df"),
  );
}

const PRUNE_BASE = [UNTIL, LABEL, ALL, O.force, O.shell];
const pruneTool = (
  kind: PruneKind,
  kh: string,
  ovEn: string,
  ovKh: string,
  rel: string[],
  opts = PRUNE_BASE,
  extra?: (o: Opts) => string[][],
) =>
  mk({
    kh,
    ov: [ovEn, ovKh],
    use: [
      "Use it to plan a clean-up with a preview first, then run the generated command yourself on the right host.",
      "ប្រើវាដើម្បីរៀបចំការសម្អាតដោយមើលជាមុន បន្ទាប់មកដំណើរការពាក្យបញ្ជាដែលបានបង្កើតដោយខ្លួនឯងលើ host ត្រឹមត្រូវ។",
    ],
    lim: DESTROY(
      `Prune deletes: ${WHAT[kind]}. The tool never runs anything and cannot know what is on your host: always read the preview.`,
      `Prune លុប៖ វត្ថុដែលមិនបានប្រើ។ ឧបករណ៍នេះមិនដំណើរការអ្វីទេ ហើយមិនអាចដឹងថាមានអ្វីលើ host របស់អ្នកទេ៖ សូមអានការមើលជាមុនជានិច្ច។`,
    ),
    input: false,
    opts,
    s: [
      {},
      Object.fromEntries(
        Object.entries({ until: "168h", label: "!keep=true", all: true, shell: "powershell" }).filter(([k]) =>
          opts.some((x) => x.name === k),
        ),
      ),
    ],
    rel,
    refs: REFS,
    run: (o) =>
      out(pruneScript(shellOf(o), kind, o, extra ? extra(o) : []), `docker-${kind}-prune.${shellOf(o) === "bash" ? "sh" : "ps1"}`),
  });

// ------------------------------------------------------------------------------------------------- pasted output readers
export interface ImgRow {
  repo: string;
  tag: string;
  id: string;
  size: number;
  created: string;
}
export function imageRows(text: string): ImgRow[] {
  const t = parseTable(text);
  if (!t.header.some((h) => /^(IMAGE ID|ID)$/i.test(h)))
    fail("bNoData", { what: "docker images table (REPOSITORY, TAG, IMAGE ID, CREATED, SIZE)" });
  return t.rows.map((r) => ({
    repo: cell(r, "REPOSITORY"),
    tag: cell(r, "TAG"),
    id: cell(r, "IMAGE ID", "ID"),
    size: parseBytes(cell(r, "SIZE")) ?? 0,
    created: cell(r, "CREATED", "CREATED SINCE"),
  }));
}
export interface CtrRow {
  id: string;
  image: string;
  name: string;
  status: string;
  running: boolean;
  exitedAgo: string;
  names: string;
}
export function containerRows(text: string): CtrRow[] {
  const t = parseTable(text);
  if (!t.header.some((h) => /^STATUS$/i.test(h)) || !t.header.some((h) => /^IMAGE$/i.test(h)))
    fail("bNoData", { what: "docker ps -a table (CONTAINER ID, IMAGE, STATUS, NAMES)" });
  return t.rows.map((r) => {
    const status = cell(r, "STATUS");
    const m = /^Exited \(-?\d+\)\s+(.*?)(?:\s+ago)?$/i.exec(status);
    return {
      id: cell(r, "CONTAINER ID", "ID"),
      image: cell(r, "IMAGE"),
      name: cell(r, "NAMES"),
      names: cell(r, "NAMES"),
      status,
      running: /^(Up|Restarting|Running|Paused)/i.test(status),
      exitedAgo: m ? m[1] : "",
    };
  });
}
const imageUsed = (img: ImgRow, c: CtrRow[]): boolean =>
  c.some(
    (x) =>
      x.image === `${img.repo}:${img.tag}` ||
      x.image === img.repo ||
      (x.image.length >= 6 && img.id.startsWith(x.image)) ||
      x.image === img.id,
  );

export const cleanupTools: Record<string, DockerTool> = {
  "docker-cleanup-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបសម្អាត Docker",
    ov: [
      "Writes one clean-up script for the targets you choose (containers, images, networks, build cache, volumes), with an age filter, a preview of every step and a prompt before each deletion.",
      "សរសេរស្គ្រីបសម្អាតមួយសម្រាប់គោលដៅដែលអ្នកជ្រើស (container, រូបភាព, បណ្តាញ, build cache, volume) ជាមួយតម្រងអាយុ ការមើលជាមុននៃជំហាននីមួយៗ និងការសួរមុនលុបនីមួយៗ។",
    ],
    use: ["Use it for a manual spring-clean of a build server or a dev laptop.", "ប្រើវាសម្រាប់ការសម្អាតដោយដៃលើម៉ាស៊ីន build ឬកុំព្យូទ័រយួរដៃអភិវឌ្ឍន៍។"],
    lim: DESTROY(
      "Volumes are only included when you tick them, and then only unused anonymous ones unless 'all' is on.",
      "volume ត្រូវបានរួមបញ្ចូលតែពេលអ្នកធីកវា ហើយមានតែ anonymous ដែលមិនបានប្រើ លុះត្រាតែបើក 'all'។",
    ),
    input: false,
    opts: [
      bo("containers", true, "Stopped containers.", "container ដែលបានបញ្ឈប់។"),
      bo("images", true, "Dangling images.", "រូបភាព dangling។"),
      bo("networks", true, "Unused networks.", "បណ្តាញដែលមិនបានប្រើ។"),
      bo("buildCache", false, "Build cache.", "build cache។"),
      bo("volumes", false, "Unused volumes (data!).", "volume ដែលមិនបានប្រើ (ទិន្នន័យ!)។"),
      UNTIL,
      LABEL,
      ALL,
      O.force,
      O.shell,
    ],
    s: [
      { containers: true, images: true, networks: true },
      { buildCache: true, volumes: true, until: "168h", shell: "powershell" },
    ],
    rel: ["docker-system-prune-command-generator", "docker-cleanup-preview-tool", "docker-scheduled-cleanup-generator"],
    refs: REFS,
    run: (o) => {
      const shell = shellOf(o);
      const force = o.bool("iUnderstand", false);
      const steps: { kind: PruneKind; on: boolean }[] = [
        { kind: "container", on: o.bool("containers", true) },
        { kind: "image", on: o.bool("images", true) },
        { kind: "network", on: o.bool("networks", true) },
        { kind: "builder", on: o.bool("buildCache", false) },
        { kind: "volume", on: o.bool("volumes", false) },
      ];
      const chosen = steps.filter((s) => s.on);
      if (chosen.length === 0) fail("bBadValue", { name: "targets", detail: "choose at least one target" });
      const fl = filters(o, { until: true, label: true });
      const ask =
        shell === "bash"
          ? 'read -r -p "Continue with the next step? [y/N] " a; [ "$a" = y ] || exit 0'
          : "if ((Read-Host 'Continue with the next step? [y/N]') -ne 'y') { exit 0 }";
      const L: (string | false)[] = [
        head(shell, "Docker clean-up", "Linux, macOS, Windows (Docker Desktop or Engine)"),
        warn(
          "Deletes unused Docker objects. Read the output of every preview before you continue.",
          "Check the target first: docker context ls",
        ),
        cmt("Before: docker system df"),
        line(shell, "docker", "system", "df"),
      ];
      for (const s of chosen) {
        const flags = [
          ...(o.bool("all", false) && s.kind !== "volume" ? [["--all"]] : []),
          ...(s.kind === "volume" && o.bool("all", false) ? [["--all"]] : []),
          ...fl.filter(() => s.kind !== "volume"),
          ...(force ? [["--force"]] : []),
        ];
        L.push(
          cmt(`--- ${s.kind}: preview (read-only)`),
          PREVIEW[s.kind].map((p) => line(shell, ...p)).join("\n"),
          s.kind === "volume" && cmt(BACKUP_HINT),
          ask,
          block(shell, s.kind === "builder" ? ["docker", "builder", "prune"] : ["docker", s.kind, "prune"], flags),
        );
      }
      L.push(cmt("After: docker system df"), line(shell, "docker", "system", "df"));
      return out(join(...L), `docker-cleanup.${shell === "bash" ? "sh" : "ps1"}`);
    },
  }),

  "docker-system-prune-command-generator": pruneTool(
    "system",
    "កម្មវិធីបង្កើតពាក្យបញ្ជា docker system prune",
    "Writes docker system prune with age and label filters, optional --all and --volumes, a preview first and no -f by default.",
    "សរសេរ docker system prune ជាមួយតម្រងអាយុ និង label, --all និង --volumes ជាជម្រើស ការមើលជាមុន និងគ្មាន -f ជាលំនាំដើម។",
    ["docker-cleanup-preview-tool", "docker-volume-prune-command-generator", "docker-disk-space-recovery-calculator"],
    [
      UNTIL,
      LABEL,
      ALL,
      bo("volumes", false, "Also remove unused volumes (--volumes): DATA LOSS.", "ក៏លុប volume ដែលមិនបានប្រើ (--volumes)៖ បាត់បង់ទិន្នន័យ។"),
      O.force,
      O.shell,
    ],
  ),
  "docker-image-prune-command-generator": pruneTool(
    "image",
    "កម្មវិធីបង្កើតពាក្យបញ្ជា docker image prune",
    "Writes docker image prune: dangling images by default, every unused image with --all, with age and label filters.",
    "សរសេរ docker image prune៖ រូបភាព dangling តាមលំនាំដើម រូបភាពមិនបានប្រើទាំងអស់ជាមួយ --all ជាមួយតម្រងអាយុ និង label។",
    ["docker-dangling-image-detector", "docker-unused-image-analyzer", "docker-system-prune-command-generator"],
  ),
  "docker-container-prune-command-generator": pruneTool(
    "container",
    "កម្មវិធីបង្កើតពាក្យបញ្ជា docker container prune",
    "Writes docker container prune for all stopped containers with age and label filters.",
    "សរសេរ docker container prune សម្រាប់ container ដែលបានបញ្ឈប់ទាំងអស់ ជាមួយតម្រងអាយុ និង label។",
    ["docker-unused-container-analyzer", "docker-system-prune-command-generator", "docker-cleanup-impact-analyzer"],
    [UNTIL, LABEL, O.force, O.shell],
  ),
  "docker-volume-prune-command-generator": pruneTool(
    "volume",
    "កម្មវិធីបង្កើតពាក្យបញ្ជា docker volume prune",
    "Writes docker volume prune. Docker 23.0+ removes only anonymous volumes; --all also removes named volumes and their data. A backup hint and a preview come first.",
    "សរសេរ docker volume prune។ Docker 23.0+ លុបតែ volume អនាមិក៖ --all ក៏លុប volume មានឈ្មោះ និងទិន្នន័យរបស់វា។ ការណែនាំបម្រុងទុក និងការមើលជាមុនមកមុន។",
    ["docker-unused-volume-analyzer", "docker-volume-backup-script-generator", "docker-cleanup-impact-analyzer"],
    [LABEL, ALL, O.force, O.shell],
  ),
  "docker-network-prune-command-generator": pruneTool(
    "network",
    "កម្មវិធីបង្កើតពាក្យបញ្ជា docker network prune",
    "Writes docker network prune for networks without containers, with age and label filters. Built-in networks are never removed.",
    "សរសេរ docker network prune សម្រាប់បណ្តាញដែលគ្មាន container ជាមួយតម្រងអាយុ និង label។ បណ្តាញភ្ជាប់មកជាមួយមិនត្រូវបានលុបទេ។",
    ["docker-unused-network-analyzer", "docker-system-prune-command-generator", "docker-network-inspect-json-viewer"],
    [UNTIL, LABEL, O.force, O.shell],
  ),
  "docker-builder-prune-command-generator": pruneTool(
    "builder",
    "កម្មវិធីបង្កើតពាក្យបញ្ជា docker builder prune",
    "Writes docker builder prune for the build cache, with age filter, --all and a keep-storage cap.",
    "សរសេរ docker builder prune សម្រាប់ build cache ជាមួយតម្រងអាយុ --all និងកម្រិត keep-storage។",
    ["docker-buildx-cache-cleanup-generator", "docker-build-cache-analyzer", "docker-disk-space-recovery-calculator"],
    [
      UNTIL,
      ALL,
      tx("keepStorage", "", "Keep this much cache (for example 10GB). Empty = no cap.", "រក្សា cache ប៉ុណ្ណេះ (ឧទាហរណ៍ 10GB)។ ទទេ = គ្មានកម្រិត។"),
      O.force,
      O.shell,
    ],
    (o) => keep(o),
  ),
  "docker-buildx-cache-cleanup-generator": pruneTool(
    "buildx",
    "កម្មវិធីបង្កើតការសម្អាត cache របស់ Docker buildx",
    "Writes docker buildx du and docker buildx prune for one named builder, with age filter, --all and a keep-storage cap.",
    "សរសេរ docker buildx du និង docker buildx prune សម្រាប់ builder ដែលមានឈ្មោះ ជាមួយតម្រងអាយុ --all និងកម្រិត keep-storage។",
    ["docker-builder-prune-command-generator", "docker-buildx-configuration-generator", "docker-build-cache-configuration-generator"],
    [
      tx(
        "builder",
        "",
        "Builder name (empty = the current one; see docker buildx ls).",
        "ឈ្មោះ builder (ទទេ = បច្ចុប្បន្ន៖ មើល docker buildx ls)។",
      ),
      UNTIL,
      ALL,
      tx("keepStorage", "", "Keep this much cache (for example 10GB). Empty = no cap.", "រក្សា cache ប៉ុណ្ណេះ (ឧទាហរណ៍ 10GB)។ ទទេ = គ្មានកម្រិត។"),
      O.force,
      O.shell,
    ],
    (o) => {
      const b = (o.str("builder", "") ?? "").trim();
      return [...(b ? [["--builder", dockerName("builder", b)]] : []), ...keep(o)];
    },
  ),

  "docker-dangling-image-detector": mk({
    kh: "កម្មវិធីរករូបភាព dangling របស់ Docker",
    ov: [
      "Reads docker images (or docker images -a) and lists the <none> images, the space they take and the command to remove them.",
      "អាន docker images (ឬ docker images -a) ហើយរាយរូបភាព <none> ទំហំដែលវាប្រើ និងពាក្យបញ្ជាលុបវា។",
    ],
    use: [
      "Use it after many builds: every rebuild of a tag leaves the old image untagged.",
      "ប្រើវាក្រោយ build ច្រើន៖ ការ build ឡើងវិញនៃ tag នីមួយៗទុករូបភាពចាស់ដោយគ្មាន tag។",
    ],
    lim: lim(
      "ana",
      "An untagged image can still be the parent layer of a tagged image or be used by a stopped container; docker image prune handles those cases itself. Sizes are the ones docker printed (shared layers are counted once per image there).",
      "រូបភាពគ្មាន tag នៅតែអាចជា layer មេនៃរូបភាពដែលមាន tag ឬត្រូវបានប្រើដោយ container ដែលបានបញ្ឈប់៖ docker image prune ដោះស្រាយករណីទាំងនោះខ្លួនឯង។ ទំហំគឺដូចដែល docker បោះពុម្ព (layer ចែករំលែករាប់ម្តងក្នុងមួយរូបភាពនៅទីនោះ)។",
    ),
    s: [
      {
        input:
          "REPOSITORY   TAG       IMAGE ID       CREATED        SIZE\n<none>       <none>    a1b2c3d4e5f6   3 weeks ago    412MB\nmyapp        latest    b2c3d4e5f6a1   2 days ago     180MB\n<none>       <none>    c3d4e5f6a1b2   2 months ago   1.2GB",
      },
      { input: "REPOSITORY   TAG   IMAGE ID   CREATED   SIZE\nnginx        1.27  d4e5f6a1b2c3   5 days ago  192MB" },
    ],
    rel: ["docker-image-prune-command-generator", "docker-unused-image-analyzer", "docker-disk-space-recovery-calculator"],
    refs: REFS,
    run: (_o, text) => {
      const rows = imageRows(text);
      const d = rows.filter((r) => r.repo === "<none>" || r.tag === "<none>");
      const bytes = d.reduce((s, r) => s + r.size, 0);
      return {
        images: rows.length,
        dangling: d.length,
        danglingSize: fmtBytes(bytes),
        results: top(d.map((r) => ({ id: r.id, repository: r.repo, tag: r.tag, created: r.created, size: fmtBytes(r.size) }))).rows,
        previewCommand: "docker image ls --filter dangling=true",
        removeCommand: "docker image prune   (asks for confirmation; add --all to include every unused image)",
      };
    },
  }),

  "docker-unused-image-analyzer": mk({
    kh: "កម្មវិធីវិភាគរូបភាពដែលមិនបានប្រើរបស់ Docker",
    ov: [
      "Compares 'docker images' with 'docker ps -a' and lists the images that no container (running or stopped) uses, largest first, with the space they take.",
      "ប្រៀបធៀប 'docker images' ជាមួយ 'docker ps -a' ហើយរាយរូបភាពដែលគ្មាន container (កំពុងដំណើរការ ឬបានបញ្ឈប់) ប្រើ ធំជាងមុន ជាមួយទំហំដែលវាប្រើ។",
    ],
    use: [
      "Paste the images table in the main box and the 'docker ps -a' table in the second box.",
      "បិទភ្ជាប់តារាងរូបភាពក្នុងប្រអប់ចម្បង និងតារាង 'docker ps -a' ក្នុងប្រអប់ទីពីរ។",
    ],
    lim: lim(
      "ana",
      "An image that a Compose file or a script would pull or start tomorrow looks unused now. Parent layers of used images are not listed by docker images and cannot be judged.",
      "រូបភាពដែលឯកសារ Compose ឬស្គ្រីបនឹងទាញ ឬចាប់ផ្តើមថ្ងៃស្អែកមើលទៅមិនបានប្រើឥឡូវនេះ។ layer មេនៃរូបភាពដែលបានប្រើមិនត្រូវបានរាយដោយ docker images ហើយមិនអាចវិនិច្ឆ័យបានទេ។",
    ),
    opts: [ta("containers", "Output of docker ps -a.", "លទ្ធផលនៃ docker ps -a។")],
    s: [
      {
        input:
          "REPOSITORY   TAG      IMAGE ID       CREATED       SIZE\nnginx        1.27     d4e5f6a1b2c3   5 days ago    192MB\nredis        7        e5f6a1b2c3d4   3 weeks ago   117MB\nold-api      1.0      f6a1b2c3d4e5   6 months ago  890MB",
        containers:
          'CONTAINER ID   IMAGE      COMMAND   CREATED   STATUS         PORTS   NAMES\n1a2b3c4d5e6f   nginx:1.27 "nginx"   2 days ago Up 2 days   80/tcp  web',
      },
      {
        input: "REPOSITORY   TAG   IMAGE ID   CREATED   SIZE\nalpine   3.20   aaaaaaaaaaaa   2 weeks ago   8MB",
        containers:
          'CONTAINER ID   IMAGE   COMMAND   CREATED   STATUS   PORTS   NAMES\n1a2b3c4d5e6f   alpine   "sh"   2 days ago   Exited (0) 1 day ago      job',
      },
    ],
    rel: ["docker-image-prune-command-generator", "docker-dangling-image-detector", "docker-cleanup-impact-analyzer"],
    refs: REFS,
    run: (o, text) => {
      const imgs = imageRows(text);
      const ctrs = containerRows(o.str("containers", "") ?? "");
      if (ctrs.length === 0) fail("bNoData", { what: "container row in the 'containers' box" });
      const unused = imgs.filter((i) => !imageUsed(i, ctrs)).sort((a, b) => b.size - a.size);
      return {
        images: imgs.length,
        containers: ctrs.length,
        unused: unused.length,
        unusedSize: fmtBytes(unused.reduce((s, r) => s + r.size, 0)),
        results: top(
          unused.map((r) => ({
            image: `${r.repo}:${r.tag}`,
            id: r.id,
            created: r.created,
            size: fmtBytes(r.size),
            removeCommand: r.repo === "<none>" ? `docker image rm ${r.id}` : `docker image rm ${r.repo}:${r.tag}`,
          })),
        ).rows,
        note: "Check the list, then remove one by one, or use docker image prune --all (asks before it deletes).",
      };
    },
  }),

  "docker-unused-container-analyzer": mk({
    kh: "កម្មវិធីវិភាគ container ដែលមិនបានប្រើរបស់ Docker",
    ov: [
      "Reads 'docker ps -a' and lists stopped, exited and created containers with how long ago they stopped, the exit state and the command to remove each.",
      "អាន 'docker ps -a' ហើយរាយ container ដែលបានបញ្ឈប់ ចេញ និងបានបង្កើត ជាមួយរយៈពេលចាប់តាំងពីបញ្ឈប់ ស្ថានភាពចេញ និងពាក្យបញ្ជាលុបនីមួយៗ។",
    ],
    use: [
      "Use it to find leftovers of docker run without --rm and of finished jobs.",
      "ប្រើវាដើម្បីរកសំណល់នៃ docker run ដោយគ្មាន --rm និងការងារដែលបានបញ្ចប់។",
    ],
    lim: lim(
      "ana",
      "A stopped container may be a database you restart on demand: its writable layer and anonymous volumes disappear with it. Age is read from the STATUS text.",
      "container ដែលបានបញ្ឈប់អាចជា database ដែលអ្នកចាប់ផ្តើមតាមតម្រូវការ៖ layer សរសេរបាន និង volume អនាមិករបស់វាបាត់ជាមួយវា។ អាយុត្រូវបានអានពីអត្ថបទ STATUS។",
    ),
    s: [
      {
        input:
          'CONTAINER ID   IMAGE         COMMAND   CREATED        STATUS                     PORTS   NAMES\n1a2b3c4d5e6f   nginx:1.27    "nginx"   2 days ago     Up 2 days                  80/tcp  web\n2b3c4d5e6f7a   alpine:3.20   "sh"      3 weeks ago    Exited (0) 3 weeks ago             job1\n3c4d5e6f7a8b   postgres:16   "pg"      2 months ago   Exited (137) 2 months ago          olddb\n4d5e6f7a8b9c   busybox       "sh"      1 hour ago     Created                            tmp',
      },
      {
        input:
          'CONTAINER ID   IMAGE   COMMAND   CREATED   STATUS   PORTS   NAMES\n1a2b3c4d5e6f   nginx   "nginx"   1 day ago   Up 1 day   80/tcp   web',
      },
    ],
    rel: ["docker-container-prune-command-generator", "docker-unused-image-analyzer", "docker-cleanup-impact-analyzer"],
    refs: REFS,
    run: (_o, text) => {
      const rows = containerRows(text);
      const idle = rows.filter((r) => !r.running);
      return {
        containers: rows.length,
        running: rows.length - idle.length,
        notRunning: idle.length,
        results: top(
          idle.map((r) => ({
            name: r.name,
            id: r.id,
            image: r.image,
            state: /^Exited \(0\)/i.test(r.status) ? "exited normally" : /^Exited/i.test(r.status) ? "exited with an error code" : r.status,
            stoppedAgo: r.exitedAgo || "(not stated)",
            removeCommand: `docker container rm ${r.name || r.id}`,
          })),
        ).rows,
        note: "Inspect a container before removing it: docker logs NAME and docker inspect NAME. Volumes are not removed by 'docker container rm' unless -v is given.",
      };
    },
  }),

  "docker-unused-volume-analyzer": mk({
    kh: "កម្មវិធីវិភាគ volume ដែលមិនបានប្រើរបស់ Docker",
    ov: [
      "Reads 'docker volume ls' and a list of volume names that containers use, then lists the volumes nobody uses, marks anonymous (hash-named) ones and explains which would be pruned.",
      "អាន 'docker volume ls' និងបញ្ជីឈ្មោះ volume ដែល container ប្រើ ហើយរាយ volume ដែលគ្មានអ្នកប្រើ សម្គាល់ volume អនាមិក (ឈ្មោះ hash) និងពន្យល់ថាមួយណានឹងត្រូវ prune។",
    ],
    use: [
      "Get the used names with: docker ps -a --format '{{.Names}}: {{.Mounts}}', and paste them in the second box.",
      "ទទួលឈ្មោះដែលបានប្រើដោយ៖ docker ps -a --format '{{.Names}}: {{.Mounts}}' ហើយបិទភ្ជាប់ក្នុងប្រអប់ទីពីរ។",
    ],
    lim: lim(
      "ana",
      "A volume with no container today can still hold the only copy of important data (a stopped database). Compose volumes for services that are down also look unused. Never prune named volumes without a backup.",
      "volume ដែលគ្មាន container ថ្ងៃនេះអាចនៅតែមានច្បាប់ចម្លងតែមួយនៃទិន្នន័យសំខាន់ (database ដែលបានបញ្ឈប់)។ volume របស់ Compose សម្រាប់សេវាដែលបិទក៏មើលទៅមិនបានប្រើ។ កុំ prune volume មានឈ្មោះដោយគ្មានការបម្រុងទុក។",
    ),
    opts: [
      ta(
        "used",
        "Volume names used by containers (one per line, or the Mounts column text).",
        "ឈ្មោះ volume ដែល container ប្រើ (មួយក្នុងមួយបន្ទាត់ ឬអត្ថបទជួរ Mounts)។",
      ),
    ],
    s: [
      {
        input:
          "DRIVER    VOLUME NAME\nlocal     pgdata\nlocal     redisdata\nlocal     0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\nlocal     old_uploads",
        used: "web: pgdata, redisdata",
      },
      { input: "DRIVER    VOLUME NAME\nlocal     cache", used: "none" },
    ],
    rel: ["docker-volume-prune-command-generator", "docker-volume-backup-script-generator", "docker-storage-usage-analyzer"],
    refs: ["volumes", ...REFS],
    run: (o, text) => {
      const t = parseTable(text);
      const names = t.rows.map((r) => cell(r, "VOLUME NAME", "NAME")).filter(Boolean);
      if (names.length === 0) fail("bNoData", { what: "docker volume ls table (DRIVER, VOLUME NAME)" });
      const usedText = o.str("used", "") ?? "";
      const used = new Set(
        names.filter((n) => new RegExp(`(^|[\\s,:;"'])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[\\s,:;"'])`).test(usedText)),
      );
      const unused = names.filter((n) => !used.has(n));
      const anon = (n: string) => /^[0-9a-f]{64}$/.test(n);
      return {
        volumes: names.length,
        inUse: used.size,
        unused: unused.length,
        results: top(
          unused.map((n) => ({
            volume: n,
            kind: anon(n) ? "anonymous" : "named",
            prunedBy: anon(n) ? "docker volume prune" : "docker volume prune --all only (named: data loss)",
            backupFirst: anon(n) ? "optional" : "yes",
          })),
        ).rows,
        advice: BACKUP_HINT,
      };
    },
  }),

  "docker-unused-network-analyzer": mk({
    kh: "កម្មវិធីវិភាគបណ្តាញដែលមិនបានប្រើរបស់ Docker",
    ov: [
      "Reads 'docker network ls' plus the names of networks containers use (or a docker network inspect JSON array) and lists user-defined networks without containers.",
      "អាន 'docker network ls' បូកឈ្មោះបណ្តាញដែល container ប្រើ (ឬអារេ JSON docker network inspect) ហើយរាយបណ្តាញដែលអ្នកកំណត់ដោយគ្មាន container។",
    ],
    use: [
      "Use it before 'docker network prune'. Built-in networks (bridge, host, none) are always skipped.",
      "ប្រើវាមុន 'docker network prune'។ បណ្តាញភ្ជាប់មកជាមួយ (bridge, host, none) ត្រូវបានរំលងជានិច្ច។",
    ],
    lim: lim(
      "ana",
      "A Compose network of a stack that is stopped looks unused but is recreated by 'up'. Only the pasted data is used.",
      "បណ្តាញ Compose នៃ stack ដែលបានបញ្ឈប់មើលទៅមិនបានប្រើ ប៉ុន្តែត្រូវបានបង្កើតឡើងវិញដោយ 'up'។ ប្រើតែទិន្នន័យដែលបានបិទភ្ជាប់។",
    ),
    opts: [
      ta(
        "used",
        "Network names used by containers (one per line, or the Networks column of docker ps).",
        "ឈ្មោះបណ្តាញដែល container ប្រើ (មួយក្នុងមួយបន្ទាត់ ឬជួរ Networks របស់ docker ps)។",
      ),
    ],
    s: [
      {
        input:
          "NETWORK ID     NAME        DRIVER    SCOPE\n1111aaaa1111   bridge      bridge    local\n2222bbbb2222   host        host      local\n3333cccc3333   none        null      local\n4444dddd4444   app_net     bridge    local\n5555eeee5555   old_net     bridge    local",
        used: "app_net",
      },
      {
        input:
          '[{"Name":"lonely","Driver":"bridge","Containers":{}},{"Name":"busy","Driver":"bridge","Containers":{"abc":{"Name":"web"}}}]',
      },
    ],
    rel: ["docker-network-prune-command-generator", "docker-network-inspect-json-viewer", "docker-cleanup-impact-analyzer"],
    refs: ["networking", ...REFS],
    run: (o, text) => {
      const BUILTIN = new Set(["bridge", "host", "none", "ingress", "docker_gwbridge"]);
      let rows: { name: string; driver: string; used: boolean }[];
      if (text.trim().startsWith("[")) {
        rows = arr(parseJson(text))
          .map((n) => obj(n))
          .map((n) => ({ name: String(n.Name ?? ""), driver: String(n.Driver ?? ""), used: Object.keys(obj(n.Containers)).length > 0 }));
      } else {
        const usedText = o.str("used", "") ?? "";
        rows = parseTable(text).rows.map((r) => ({
          name: cell(r, "NAME"),
          driver: cell(r, "DRIVER"),
          used: usedText.split(/[\s,;]+/).includes(cell(r, "NAME")),
        }));
      }
      rows = rows.filter((r) => r.name);
      if (rows.length === 0) fail("bNoData", { what: "network" });
      const unused = rows.filter((r) => !r.used && !BUILTIN.has(r.name));
      return {
        networks: rows.length,
        unused: unused.length,
        results: top(unused.map((r) => ({ network: r.name, driver: r.driver, removeCommand: `docker network rm ${r.name}` }))).rows,
        skippedBuiltin: rows.filter((r) => BUILTIN.has(r.name)).map((r) => r.name),
      };
    },
  }),

  "docker-cleanup-preview-tool": mk({
    kh: "កម្មវិធីមើលជាមុននៃការសម្អាត Docker",
    ov: [
      "Reads the summary of 'docker system df' and shows, per type, how much each prune command would reclaim according to Docker's own RECLAIMABLE column, plus the preview and prune command for each.",
      "អានសេចក្តីសង្ខេបនៃ 'docker system df' ហើយបង្ហាញតាមប្រភេទថាពាក្យបញ្ជា prune នីមួយៗនឹងយកមកវិញប៉ុន្មានតាមជួរ RECLAIMABLE របស់ Docker ផ្ទាល់ ព្រមទាំងការមើលជាមុន និងពាក្យបញ្ជា prune នីមួយៗ។",
    ],
    use: [
      "Run 'docker system df' on the host, paste the table, then decide which prune is worth it.",
      "ដំណើរការ 'docker system df' លើ host បិទភ្ជាប់តារាង បន្ទាប់មកសម្រេចថា prune មួយណាមានតម្លៃ។",
    ],
    lim: lim(
      "ana",
      "The reclaimable figures are Docker's estimates: images that share layers are counted per image, so the sum can be larger than what is really freed. Nothing is deleted by this tool.",
      "តួលេខ reclaimable ជាការប៉ាន់ស្មានរបស់ Docker៖ រូបភាពដែលចែករំលែក layer ត្រូវបានរាប់ម្តងក្នុងមួយរូបភាព ដូច្នេះផលបូកអាចធំជាងអ្វីដែលពិតជាត្រូវបានដោះលែង។ គ្មានអ្វីត្រូវបានលុបដោយឧបករណ៍នេះទេ។",
    ),
    s: [
      {
        input:
          "TYPE            TOTAL   ACTIVE   SIZE      RECLAIMABLE\nImages          25      6        9.8GB     7.2GB (73%)\nContainers      14      4        120MB     80MB (66%)\nLocal Volumes   9       3        15GB      9GB (60%)\nBuild Cache     312     0        6.4GB     6.4GB",
      },
      { input: "TYPE   TOTAL   ACTIVE   SIZE   RECLAIMABLE\nImages   3   3   1.2GB   0B (0%)" },
    ],
    rel: ["docker-system-prune-command-generator", "docker-disk-space-recovery-calculator", "docker-cleanup-impact-analyzer"],
    refs: REFS,
    run: (_o, text) => {
      const rows = parseDf(text);
      const cmd: Record<string, string> = {
        Images: "docker image prune --all",
        Containers: "docker container prune",
        "Local Volumes": "docker volume prune --all   (named volumes: DATA LOSS, back up first)",
        "Build Cache": "docker builder prune",
      };
      const total = rows.reduce((s, r) => s + r.reclaimableBytes, 0);
      return {
        totalReclaimableByDocker: fmtBytes(total),
        perType: rows.map((r) => ({
          type: r.type,
          total: r.total,
          active: r.active,
          size: fmtBytes(r.sizeBytes),
          reclaimable: fmtBytes(r.reclaimableBytes),
          percent: r.reclaimablePct ?? pct(r.reclaimableBytes, r.sizeBytes),
          pruneCommand: cmd[r.type] ?? "(no prune command for this type)",
          previewCommand:
            r.type === "Images"
              ? "docker image ls -a"
              : r.type === "Containers"
                ? "docker ps -a"
                : r.type === "Local Volumes"
                  ? "docker volume ls --filter dangling=true"
                  : "docker buildx du",
        })),
        warning:
          "Volumes hold data: the reclaimable volume figure counts only volumes without a container, which may include a stopped database.",
      };
    },
  }),

  "docker-cleanup-impact-analyzer": mk({
    kh: "កម្មវិធីវិភាគផលប៉ះពាល់នៃការសម្អាត Docker",
    ov: [
      "Reads a list of clean-up commands (prune, rm, rmi, volume rm, compose down -v) and explains for each what it deletes, whether it asks for confirmation, how risky it is and what to do first.",
      "អានបញ្ជីពាក្យបញ្ជាសម្អាត (prune, rm, rmi, volume rm, compose down -v) ហើយពន្យល់សម្រាប់នីមួយៗថាវាលុបអ្វី វាសួរបញ្ជាក់ឬអត់ ហានិភ័យប៉ុណ្ណា និងត្រូវធ្វើអ្វីមុន។",
    ],
    use: ["Paste a script or a runbook before you run it on a server.", "បិទភ្ជាប់ស្គ្រីប ឬ runbook មុនដំណើរការលើម៉ាស៊ីនបម្រើ។"],
    lim: lim(
      "ana",
      "It reads command text with fixed patterns: shell variables, loops and aliases are not expanded, so a dangerous command hidden behind a variable is not seen.",
      "វាអានអត្ថបទពាក្យបញ្ជាដោយគំរូថេរ៖ អថេរ shell រង្វិលជុំ និង alias មិនត្រូវបានពង្រីកទេ ដូច្នេះពាក្យបញ្ជាគ្រោះថ្នាក់ដែលលាក់ក្រោយអថេរមិនត្រូវបានឃើញទេ។",
    ),
    s: [
      { input: "docker system prune -a --volumes -f\ndocker volume rm pgdata\ndocker image prune\ndocker compose down -v" },
      { input: "docker container prune --filter until=72h\ndocker builder prune --keep-storage 10GB" },
    ],
    rel: ["docker-cleanup-preview-tool", "docker-system-prune-command-generator", "docker-volume-backup-script-generator"],
    refs: REFS,
    run: (_o, text) => {
      const res: { line: number; command: string; deletes: string; confirms: string; risk: string; before: string }[] = [];
      text
        .split(/\r?\n/)
        .slice(0, 20000)
        .forEach((l, i) => {
          const c = l.trim();
          if (!/\bdocker\b/.test(c) || c.startsWith("#")) return;
          const force = /(\s-f\b|--force|-[a-z]*f[a-z]*\b)/.test(c.replace(/--filter\S*/g, ""));
          const confirms = force ? "no (forced)" : "yes (y/N prompt)";
          const add = (deletes: string, risk: string, before: string) =>
            res.push({ line: i + 1, command: clip(c, 100), deletes, confirms, risk, before });
          if (/\bsystem\s+prune\b/.test(c))
            add(
              `stopped containers, unused networks, dangling ${/(\s-a\b|--all)/.test(c) ? "AND all unused images" : "images"}, build cache${/--volumes/.test(c) ? ", AND UNUSED VOLUMES (data)" : ""}`,
              /--volumes/.test(c) ? "high" : /(\s-a\b|--all)/.test(c) ? "medium" : "low",
              /--volumes/.test(c) ? "back up named volumes; run docker system df -v" : "docker system df",
            );
          else if (/\bvolume\s+prune\b/.test(c))
            add(
              /(\s-a\b|--all)/.test(c)
                ? "all unused volumes including NAMED ones (data)"
                : "unused anonymous volumes (Docker 23.0+; older versions: all unused volumes)",
              /(\s-a\b|--all)/.test(c) ? "high" : "medium",
              "docker volume ls --filter dangling=true; back up",
            );
          else if (/\bvolume\s+rm\b/.test(c)) add("the named volumes (their data)", "high", "back up the volume with a tar container");
          else if (/\bimage\s+prune\b|\bimage\s+rm\b|\brmi\b/.test(c))
            add(/(\s-a\b|--all)/.test(c) ? "all images no container uses" : "dangling or the named images", "low", "docker image ls");
          else if (/\bcontainer\s+prune\b|\bcontainer\s+rm\b|\bdocker\s+rm\b/.test(c))
            add(
              "stopped containers (writable layer; anonymous volumes with -v)",
              /\s-v\b|--volumes/.test(c) ? "medium" : "low",
              "docker ps -a",
            );
          else if (/\bnetwork\s+(prune|rm)\b/.test(c)) add("unused networks", "low", "docker network ls");
          else if (/\bbuild(?:er|x)\s+prune\b/.test(c)) add("build cache (slower next build)", "low", "docker buildx du");
          else if (/\bcompose\b.*\bdown\b/.test(c))
            add(
              `containers and networks${/(\s-v\b|--volumes)/.test(c) ? " AND the volumes declared in the file (data)" : ""}${/--rmi/.test(c) ? " and images" : ""}`,
              /(\s-v\b|--volumes)/.test(c) ? "high" : "low",
              "docker compose ps; back up volumes if -v",
            );
          else if (/\bdocker\s+(kill|stop)\b.*\$\(/.test(c))
            add("stops every container listed by the inner command", "medium", "run the inner command alone first");
        });
      if (res.length === 0) fail("bNoData", { what: "docker clean-up command" });
      const rank: Record<string, number> = { high: 0, medium: 1, low: 2 };
      return {
        commandsAnalyzed: res.length,
        highRisk: res.filter((r) => r.risk === "high").length,
        results: res.sort((a, b) => rank[a.risk] - rank[b.risk] || a.line - b.line),
        advice: BACKUP_HINT,
      };
    },
  }),

  "docker-disk-space-recovery-calculator": mk({
    kh: "កម្មវិធីគណនាការយកទំហំថាសមកវិញរបស់ Docker",
    ov: [
      "Reads 'docker system df', lets you pick which prune types you will run and estimates the space freed and the disk usage afterwards if you give the disk size and used space.",
      "អាន 'docker system df' អនុញ្ញាតឲ្យអ្នកជ្រើស prune ប្រភេទណាដែលអ្នកនឹងដំណើរការ ហើយប៉ាន់ស្មានទំហំដែលដោះលែង និងការប្រើថាសបន្ទាប់ ប្រសិនបើអ្នកផ្តល់ទំហំថា និងទំហំដែលបានប្រើ។",
    ],
    use: ["Use it to see if a clean-up is enough or if you need a bigger disk.", "ប្រើវាដើម្បីមើលថាការសម្អាតគ្រប់គ្រាន់ ឬអ្នកត្រូវការថាសធំជាង។"],
    lim: lim(
      "ana",
      "An estimate from Docker's RECLAIMABLE column (shared layers are counted more than once) and the disk figures you type; the real result differs.",
      "ការប៉ាន់ស្មានពីជួរ RECLAIMABLE របស់ Docker (layer ចែករំលែករាប់ច្រើនដង) និងតួលេខថាសដែលអ្នកវាយ៖ លទ្ធផលពិតខុសគ្នា។",
    ),
    opts: [
      bo("images", true, "Include images.", "រួមបញ្ចូលរូបភាព។"),
      bo("containers", true, "Include containers.", "រួមបញ្ចូល container។"),
      bo("volumes", false, "Include volumes (data).", "រួមបញ្ចូល volume (ទិន្នន័យ)។"),
      bo("buildCache", true, "Include build cache.", "រួមបញ្ចូល build cache។"),
      tx("diskSize", "", "Disk size (for example 100GB).", "ទំហំថា (ឧទាហរណ៍ 100GB)។"),
      tx("diskUsed", "", "Used space on the disk (for example 82GB).", "ទំហំដែលបានប្រើលើថា (ឧទាហរណ៍ 82GB)។"),
    ],
    s: [
      {
        input:
          "TYPE            TOTAL   ACTIVE   SIZE      RECLAIMABLE\nImages          25      6        9.8GB     7.2GB (73%)\nContainers      14      4        120MB     80MB (66%)\nLocal Volumes   9       3        15GB      9GB (60%)\nBuild Cache     312     0        6.4GB     6.4GB",
        diskSize: "100GB",
        diskUsed: "82GB",
      },
      {
        input: "TYPE   TOTAL   ACTIVE   SIZE   RECLAIMABLE\nImages   3   1   2GB   1GB (50%)\nBuild Cache   10   0   1GB   1GB",
        volumes: false,
      },
    ],
    rel: ["docker-cleanup-preview-tool", "docker-system-prune-command-generator", "docker-storage-capacity-calculator"],
    refs: REFS,
    run: (o, text) => {
      const rows = parseDf(text);
      const pick: Record<string, boolean> = {
        Images: o.bool("images", true),
        Containers: o.bool("containers", true),
        "Local Volumes": o.bool("volumes", false),
        "Build Cache": o.bool("buildCache", true),
      };
      const freed = rows.filter((r) => pick[r.type]).reduce((s, r) => s + r.reclaimableBytes, 0);
      const size = parseBytes(o.str("diskSize", "") ?? "");
      const used = parseBytes(o.str("diskUsed", "") ?? "");
      const r: Record<string, unknown> = {
        selected: rows.filter((x) => pick[x.type]).map((x) => x.type),
        estimatedFreed: fmtBytes(freed),
        note: "Docker's estimate: shared layers may be counted twice.",
      };
      if (size && used) {
        const after = Math.max(0, used - freed);
        Object.assign(r, {
          diskUsedBefore: `${fmtBytes(used)} (${pct(used, size)}%)`,
          diskUsedAfter: `${fmtBytes(after)} (${pct(after, size)}%)`,
          freeAfter: fmtBytes(Math.max(0, size - after)),
          enough: pct(after, size) < 80 ? "yes: below 80% used" : "no: still 80% or more used",
        });
      }
      void round;
      return r;
    },
  }),

  ...cleanupMoreTools,
};

function keep(o: Opts): string[][] {
  const k = (o.str("keepStorage", "") ?? "").trim();
  if (!k) return [];
  if (!/^\d+(\.\d+)?\s?(b|kb|mb|gb|tb|kib|mib|gib|tib|k|m|g|t)?$/i.test(k)) fail("bBadValue", { name: "keepStorage", detail: clip(k, 20) });
  return [["--keep-storage", k.replace(/\s/g, "")]];
}
