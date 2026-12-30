/* Docker Tools: volume and mount generators and script generators (agent B). Text generation only. */
import {
  O,
  Opts,
  bo,
  doc,
  dq,
  block,
  cmt,
  dockerName,
  fail,
  head,
  join,
  line,
  lim,
  listOpt,
  mk,
  nu,
  out,
  parseBytes,
  plain,
  readLines,
  se,
  shellOf,
  ta,
  tx,
  warn,
  yq,
  type DockerOption,
  type DockerTool,
  type Shell,
} from "../core/b-kit";
import {
  PROPAGATION,
  checkMount,
  composeLong,
  composeShort,
  emptyMount,
  mountArg,
  parseMountString,
  shortFlag,
  type MountSpec,
} from "../core/b-mount";
import { storageMoreTools } from "./storage-more";

const VOL_REFS = ["volumes", "bind-mounts", "cli-reference"];
const IMG = tx("image", "alpine:3.20", "Image of the helper or application container.", "រូបភាពនៃ container ជំនួយ ឬកម្មវិធី។");
const SRC = (def: string) => tx("source", def, "Volume name or host path.", "ឈ្មោះ volume ឬផ្លូវ host។");
const TGT = (def: string) => tx("target", def, "Absolute path inside the container.", "ផ្លូវពិតប្រាកដក្នុង container។");
const RO = bo("readonly", false, "Mount read-only.", "mount បានតែអាន។");
const SELX = se(
  "selinux",
  ["", "z", "Z"],
  "",
  "SELinux relabel: z shared, Z private (bind mounts on SELinux hosts).",
  "ដាក់ស្លាក SELinux ឡើងវិញ៖ z ចែករំលែក Z ឯកជន (bind mount លើ host SELinux)។",
);
const PROP = se("propagation", [...PROPAGATION], "", "Bind propagation (Linux).", "ការផ្សព្វផ្សាយ bind (Linux)។");

function readMount(o: Opts, type: MountSpec["type"]): MountSpec {
  const m = emptyMount();
  m.type = type;
  m.source = plain("source", o.str("source", "") ?? "");
  m.target = plain("target", o.str("target", "/data") ?? "");
  m.readonly = o.bool("readonly", false);
  m.selinux = o.choice("selinux", ["", "z", "Z"] as const, "");
  m.propagation = o.choice("propagation", PROPAGATION, "");
  m.nocopy = o.bool("nocopy", false);
  m.subpath = plain("subpath", o.str("subpath", "") ?? "");
  const sz = (o.str("size", "") ?? "").trim();
  if (sz) {
    const b = parseBytes(sz);
    if (b === null || b < 1) fail("bBadValue", { name: "size", detail: "like 64m or 1g" });
    m.size = Math.round(b);
  }
  m.mode = (o.str("mode", "") ?? "").trim();
  checkMount(m);
  return m;
}

function mountOutput(shell: Shell, m: MountSpec, image: string, notes: string[]): string {
  return join(
    doc(shell, `${m.type} mount to ${m.target}`, "Linux, macOS, Windows (Docker Desktop, WSL2)"),
    cmt("docker run with --mount (explicit, recommended):"),
    block(shell, ["docker", "run", "--rm", "-it"], [["--mount", mountArg(m)]], [image]),
    cmt("docker run with the short flag:"),
    block(shell, ["docker", "run", "--rm", "-it"], [shortFlag(m)], [image]),
    cmt("Compose Specification, short syntax:"),
    `services:\n  app:\n    image: ${yq(image)}\n    volumes:\n      ${composeShort(m)}${m.type === "volume" ? `\nvolumes:\n  ${yq(m.source || "data")}: {}` : ""}`,
    cmt("Compose Specification, long syntax:"),
    `services:\n  app:\n    image: ${yq(image)}\n    volumes:\n${composeLong(m).join("\n")}`,
    notes.length > 0 && cmt("Notes:", ...notes.map((n) => `- ${n}`)),
  );
}

const mountOpts = (src: DockerOption, tgt: DockerOption, extra: DockerOption[] = []): DockerOption[] => [
  src,
  tgt,
  RO,
  IMG,
  ...extra,
  O.shell,
];
const mountRel = ["docker-mount-configuration-validator", "docker-volume-mount-generator", "docker-mount-path-converter"];

const stamp = (shell: Shell) => (shell === "bash" ? 'ts="$(date +%Y%m%d-%H%M%S)"' : "$ts = Get-Date -Format 'yyyyMMdd-HHmmss'");
const tsRef = (shell: Shell) => (shell === "bash" ? "${ts}" : "$ts");

function volumeNames(o: Opts, key = "volumes"): string[] {
  const v = listOpt(o, key).map((x) => dockerName(key, x));
  if (v.length === 0) fail("emptyInput", { name: key });
  if (v.length > 200) fail("tooManyLines", { max: 200 });
  return v;
}

export const storageTools: Record<string, DockerTool> = {
  "docker-volume-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ volume របស់ Docker",
    ov: [
      "Writes a Compose volumes block and the matching docker volume create command for local, NFS, CIFS, tmpfs and bind-backed volumes.",
      "សរសេរប្លុក volumes របស់ Compose និងពាក្យបញ្ជា docker volume create ត្រូវគ្នា សម្រាប់ volume local, NFS, CIFS, tmpfs និង bind។",
    ],
    use: [
      "Use it when a volume must live on NFS or another driver, or must carry labels and driver options.",
      "ប្រើវាពេល volume ត្រូវនៅលើ NFS ឬ driver ផ្សេង ឬត្រូវមាន label និងជម្រើស driver។",
    ],
    lim: lim(
      "gen",
      "NFS and CIFS options (address, version, credentials) must match your server; credentials are never written here, reference a credentials file instead.",
      "ជម្រើស NFS និង CIFS ត្រូវត្រូវនឹងម៉ាស៊ីនបម្រើរបស់អ្នក ព័ត៌មានសម្ងាត់មិនត្រូវបានសរសេរនៅទីនេះទេ សូមយោងឯកសារព័ត៌មានសម្ងាត់ជំនួស។",
    ),
    input: false,
    opts: [
      tx("name", "data", "Volume name.", "ឈ្មោះ volume។"),
      se("kind", ["local", "nfs", "cifs", "tmpfs", "bind"], "local", "Backing store.", "ទីតាំងផ្ទុក។"),
      tx("server", "", "NFS/CIFS server address, or host path for bind.", "អាសយដ្ឋានម៉ាស៊ីនបម្រើ NFS/CIFS ឬផ្លូវ host សម្រាប់ bind។"),
      tx("path", "/exports/data", "Exported path (NFS) or share (CIFS).", "ផ្លូវដែលនាំចេញ (NFS) ឬ share (CIFS)។"),
      tx("options", "", "Extra mount options, comma separated.", "ជម្រើស mount បន្ថែម ផ្តាច់ដោយក្បៀស។"),
      tx("labels", "", "Labels key=value, comma separated.", "label key=value ផ្តាច់ដោយក្បៀស។"),
      O.shell,
    ],
    s: [
      { name: "pgdata", kind: "local" },
      {
        name: "media",
        kind: "nfs",
        server: "10.0.0.5",
        path: "/exports/media",
        options: "nfsvers=4,rw",
        labels: "backup=daily",
        shell: "powershell",
      },
    ],
    rel: ["docker-volume-create-command-generator", "docker-persistent-storage-configuration-generator", "docker-named-volume-generator"],
    refs: VOL_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const name = dockerName("name", o.str("name", "data") ?? "");
      const kind = o.choice("kind", ["local", "nfs", "cifs", "tmpfs", "bind"] as const, "local");
      const server = plain("server", o.str("server", "") ?? "");
      const path = plain("path", o.str("path", "") ?? "");
      const extra = listOpt(o, "options").map((x) => plain("options", x));
      const labels = listOpt(o, "labels").map((x) => plain("labels", x));
      const opts: [string, string][] = [];
      if (kind === "nfs") {
        if (!server || !path.startsWith("/"))
          fail("bBadValue", { name: "server/path", detail: "NFS needs a server and an absolute export path" });
        opts.push(["type", "nfs"], ["o", [`addr=${server}`, ...(extra.length ? extra : ["rw"])].join(",")], ["device", `:${path}`]);
      } else if (kind === "cifs") {
        if (!server || !path) fail("bBadValue", { name: "server/path", detail: "CIFS needs a server and a share" });
        opts.push(
          ["type", "cifs"],
          ["device", `//${server}/${path.replace(/^\/+/, "")}`],
          ["o", [...extra, "credentials=/etc/docker-cifs-credentials"].join(",")],
        );
      } else if (kind === "tmpfs") opts.push(["type", "tmpfs"], ["device", "tmpfs"], ["o", extra.length ? extra.join(",") : "size=100m"]);
      else if (kind === "bind") {
        if (!server.startsWith("/") && !/^[A-Za-z]:[\\/]/.test(server))
          fail("bBadValue", { name: "server", detail: "absolute host path expected" });
        opts.push(["type", "none"], ["o", "bind"], ["device", server]);
      }
      const y = [`volumes:`, `  ${yq(name)}:`];
      if (kind !== "local" || labels.length) y.push("    driver: local");
      if (opts.length) y.push("    driver_opts:", ...opts.map(([k, v]) => `      ${k}: ${JSON.stringify(v)}`));
      if (labels.length)
        y.push("    labels:", ...labels.map((l) => `      ${yq(l.split("=")[0])}: ${JSON.stringify(l.split("=").slice(1).join("="))}`));
      if (y.length === 2) y[1] += " {}";
      return out(
        join(
          doc(shell, `Volume ${name} (${kind})`, "Linux, macOS, Windows"),
          cmt("Read-only: does it exist already?"),
          line(shell, "docker", "volume", "ls", "--filter", `name=^${name}$`),
          block(
            shell,
            ["docker", "volume", "create"],
            [["--driver", "local"], ...opts.map(([k, v]) => ["--opt", `${k}=${v}`]), ...labels.map((l) => ["--label", l])],
            [name],
          ),
          cmt("Compose Specification equivalent:"),
          y.join("\n"),
          kind === "cifs" &&
            cmt(
              "CIFS credentials: create /etc/docker-cifs-credentials (mode 600) with username= and password= lines yourself; this tool never writes a password.",
            ),
        ),
        "docker-volume.sh",
      );
    },
  }),

  "docker-volume-create-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា docker volume create",
    ov: [
      "Writes docker volume create with labels and driver options, with a check that the name is free.",
      "សរសេរ docker volume create ជាមួយ label និងជម្រើស driver ព្រមទាំងការពិនិត្យថាឈ្មោះទំនេរ។",
    ],
    use: ["Use it for a quick, correctly quoted create command.", "ប្រើវាសម្រាប់ពាក្យបញ្ជាបង្កើតលឿន និងដាក់សញ្ញាត្រឹមត្រូវ។"],
    lim: lim(
      "gen",
      "Volume names are unique per host; creating an existing name succeeds silently and keeps the old data.",
      "ឈ្មោះ volume ត្រូវតែមានតែមួយលើ host នីមួយៗ៖ ការបង្កើតឈ្មោះដែលមានរួចជោគជ័យស្ងាត់ៗ ហើយរក្សាទិន្នន័យចាស់។",
    ),
    input: false,
    opts: [
      tx("name", "data", "Volume name.", "ឈ្មោះ volume។"),
      tx("driver", "local", "Volume driver.", "Driver volume។"),
      tx(
        "opts",
        "",
        "Driver options key=value, comma separated, or one per line when a value contains commas.",
        "ជម្រើស driver key=value ផ្តាច់ដោយក្បៀស ឬមួយបន្ទាត់មួយ បើតម្លៃមានក្បៀស។",
      ),
      tx("labels", "", "Labels key=value, comma separated.", "label key=value ផ្តាច់ដោយក្បៀស។"),
      O.shell,
    ],
    s: [
      { name: "data" },
      { name: "cache", driver: "local", opts: "type=tmpfs,device=tmpfs,o=size=200m", labels: "team=web,env=dev", shell: "powershell" },
    ],
    rel: ["docker-volume-configuration-generator", "docker-named-volume-generator", "docker-volume-inspect-json-viewer"],
    refs: VOL_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const name = dockerName("name", o.str("name", "data") ?? "");
      const driver = dockerName("driver", o.str("driver", "local") ?? "");
      // One option per line keeps commas inside a value (NFS: o=addr=10.0.0.2,rw); a single line is split on commas.
      const rawOps = (o.str("opts", "") ?? "").trim();
      const ops = (
        /\n/.test(rawOps)
          ? rawOps
              .split(/\r?\n/)
              .map((x) => x.trim())
              .filter(Boolean)
          : listOpt(o, "opts")
      ).map((x) => plain("opts", x));
      for (const x of ops) if (!x.includes("=")) fail("bBadValue", { name: "opts", detail: "key=value expected" });
      const labels = listOpt(o, "labels").map((x) => plain("labels", x));
      return out(
        join(
          head(shell, `Create volume ${name}`, "Linux, macOS, Windows"),
          line(shell, "docker", "volume", "ls", "--filter", `name=^${name}$`),
          block(
            shell,
            ["docker", "volume", "create"],
            [["--driver", driver], ...ops.map((x) => ["--opt", x]), ...labels.map((x) => ["--label", x])],
            [name],
          ),
          line(shell, "docker", "volume", "inspect", name),
        ),
        "volume-create.sh",
      );
    },
  }),

  "docker-volume-mount-generator": mk({
    kh: "កម្មវិធីបង្កើតការ mount volume របស់ Docker",
    ov: [
      "Writes a volume mount in every syntax: --mount, -v and Compose short and long.",
      "សរសេរការ mount volume ក្នុងគ្រប់វាក្យសម្ព័ន្ធ៖ --mount, -v និង Compose ខ្លី និងវែង។",
    ],
    use: [
      "Use it to avoid mixing up -v and --mount rules (--mount fails when the source is missing, -v creates it).",
      "ប្រើវាដើម្បីជៀសវាងការច្រលំច្បាប់ -v និង --mount (--mount បរាជ័យពេលប្រភពបាត់ -v បង្កើតវា)។",
    ],
    lim: lim(
      "gen",
      "Bind-style and volume-style are different: a volume starts with the image's files copied in, a bind mount hides them.",
      "bind និង volume ខុសគ្នា៖ volume ចាប់ផ្តើមដោយចម្លងឯកសាររូបភាពចូល ឯ bind mount បាំងវា។",
    ),
    input: false,
    opts: mountOpts(SRC("appdata"), TGT("/var/lib/app"), [
      bo("nocopy", false, "Do not copy image content into an empty volume (nocopy).", "កុំចម្លងមាតិការូបភាពចូល volume ទទេ (nocopy)។"),
      tx("subpath", "", "Mount only a sub-directory of the volume (Engine 26+).", "mount តែថតរងនៃ volume (Engine 26+)។"),
    ]),
    s: [
      { source: "appdata", target: "/var/lib/app" },
      { source: "shared", target: "/srv/shared", readonly: true, nocopy: true, subpath: "site1", image: "nginx:1.27", shell: "powershell" },
    ],
    rel: mountRel,
    refs: VOL_REFS,
    run: (o) => {
      const m = readMount(o, "volume");
      if (!m.source) fail("bBadValue", { name: "source", detail: "volume name expected (empty means anonymous volume)" });
      return out(
        mountOutput(shellOf(o), m, o.str("image", "alpine:3.20") ?? "alpine:3.20", [
          "volume-subpath needs Docker Engine 26.0 or newer.",
          "Back it up before you remove the container: see the volume backup script generator.",
        ]),
        "volume-mount.sh",
      );
    },
  }),

  "docker-bind-mount-generator": mk({
    kh: "កម្មវិធីបង្កើតការ bind mount របស់ Docker",
    ov: [
      "Writes a bind mount for a host directory with the right path style for Linux, macOS and Windows, read-only and SELinux options.",
      "សរសេរ bind mount សម្រាប់ថតរបស់ host ជាមួយរចនាប័ទ្មផ្លូវត្រឹមត្រូវសម្រាប់ Linux, macOS និង Windows ជម្រើសបានតែអាន និង SELinux។",
    ],
    use: [
      "Use it to share source code or config files with a container during development.",
      "ប្រើវាដើម្បីចែករំលែកកូដប្រភព ឬឯកសារកំណត់ជាមួយ container ពេលអភិវឌ្ឍ។",
    ],
    lim: lim(
      "gen",
      "A bind mount gives the container the host's real files with the host's permissions; use :ro where you can. Missing host paths are created as root-owned directories with -v.",
      "bind mount ផ្តល់ឯកសារពិតរបស់ host ជាមួយការអនុញ្ញាតរបស់ host ដល់ container សូមប្រើ :ro ពេលអាច។ ផ្លូវ host ដែលបាត់ត្រូវបានបង្កើតជាថតរបស់ root ជាមួយ -v។",
    ),
    input: false,
    opts: mountOpts(SRC("./src"), TGT("/app"), [SELX, PROP]),
    s: [
      { source: "./src", target: "/app" },
      { source: "/srv/config", target: "/etc/app", readonly: true, selinux: "Z", propagation: "rprivate", shell: "bash" },
    ],
    rel: mountRel,
    refs: VOL_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const m = readMount(o, "bind");
      const pwd = shell === "bash" ? '"$(pwd)"' : "${PWD}";
      return out(
        join(
          mountOutput(shell, m, o.str("image", "alpine:3.20") ?? "alpine:3.20", [
            m.readonly
              ? "Read-only: the container cannot change host files."
              : "Writable: the container can change or delete host files; consider :ro.",
            `Relative sources work in Compose only. With docker run use an absolute path, for example ${pwd}/src.`,
            "Windows: a path such as C:\\Users\\me\\app works with Docker Desktop; in WSL2 keep the project inside the Linux file system (\\\\wsl$) for speed.",
            "macOS: the folder must be shared with Docker Desktop (Settings, Resources, File sharing).",
          ]),
        ),
        "bind-mount.sh",
      );
    },
  }),

  "docker-named-volume-generator": mk({
    kh: "កម្មវិធីបង្កើត named volume របស់ Docker",
    ov: [
      "Writes a named volume for one or more services with the top-level volumes declaration.",
      "សរសេរ named volume សម្រាប់សេវាមួយ ឬច្រើនជាមួយការប្រកាស volumes កម្រិតលើ។",
    ],
    use: [
      "Use it for databases and uploads that must survive container removal.",
      "ប្រើវាសម្រាប់ database និងការផ្ទុកឡើងដែលត្រូវនៅរស់ពេល container ត្រូវបានលុប។",
    ],
    lim: lim(
      "gen",
      "Named volumes are removed by 'docker compose down -v' and 'docker volume prune -a'; take backups.",
      "named volume ត្រូវបានលុបដោយ 'docker compose down -v' និង 'docker volume prune -a'៖ សូមបម្រុងទុក។",
    ),
    opts: [
      IMG,
      bo("external", false, "Declare the volume as external (created outside Compose).", "ប្រកាស volume ជាខាងក្រៅ (បង្កើតក្រៅ Compose)។"),
      O.shell,
    ],
    s: [
      { input: "pgdata:/var/lib/postgresql/data\nuploads:/srv/uploads:ro" },
      { input: "cache:/cache", external: true, image: "redis:7", shell: "powershell" },
    ],
    rel: [
      "docker-volume-configuration-generator",
      "docker-persistent-storage-configuration-generator",
      "docker-volume-backup-script-generator",
    ],
    refs: VOL_REFS,
    run: (o, text) => {
      const shell = shellOf(o);
      const img = o.str("image", "alpine:3.20") ?? "alpine:3.20";
      const ext = o.bool("external", false);
      const rows = readLines(text, { keepComments: false }).slice(0, 200);
      const names = new Set<string>();
      const items = rows.map((r) => {
        const m = parseMountString(r);
        if (m.problems.length || !m.source)
          fail("bBadValue", { name: "line", detail: `${r.slice(0, 40)} ${m.problems[0] ?? "needs name:/path"}` });
        dockerName("volume", m.source);
        names.add(m.source);
        return `      - ${JSON.stringify(r)}`;
      });
      return out(
        join(
          doc(shell, "Named volumes", "Linux, macOS, Windows"),
          `services:\n  app:\n    image: ${yq(img)}\n    volumes:\n${items.join("\n")}\nvolumes:\n${[...names].map((n) => `  ${yq(n)}:${ext ? "\n    external: true" : " {}"}`).join("\n")}`,
          cmt("Plain docker run:"),
          block(
            shell,
            ["docker", "run", "-d"],
            rows.map((r) => ["-v", r.replace(/^-\s*/, "")]),
            [img],
          ),
          ext && cmt("External volumes must exist first:", ...[...names].map((n) => line(shell, "docker", "volume", "create", n))),
        ),
        "named-volume.sh",
      );
    },
  }),

  "docker-anonymous-volume-generator": mk({
    kh: "កម្មវិធីបង្កើត anonymous volume របស់ Docker",
    ov: [
      "Writes anonymous volume mounts (a path with no name) and explains how to find and clean them up.",
      "សរសេរ anonymous volume (ផ្លូវគ្មានឈ្មោះ) ហើយពន្យល់របៀបរក និងសម្អាតវា។",
    ],
    use: [
      "Use it to keep a path out of a bind mount (the node_modules trick) or to see what the VOLUME instruction creates.",
      "ប្រើវាដើម្បីរក្សាផ្លូវក្រៅ bind mount (កលល្បិច node_modules) ឬមើលអ្វីដែលបញ្ជា VOLUME បង្កើត។",
    ],
    lim: lim(
      "gen",
      "Anonymous volumes get a random id, are not reused by a new container and pile up silently: prefer named volumes for data.",
      "anonymous volume ទទួលបាន id ចៃដន្យ មិនត្រូវបានប្រើឡើងវិញដោយ container ថ្មី ហើយកកស្ទះស្ងាត់ៗ៖ ពេញចិត្ត named volume សម្រាប់ទិន្នន័យ។",
    ),
    input: false,
    opts: [TGT("/app/node_modules"), IMG, O.shell],
    s: [{ target: "/app/node_modules" }, { target: "/var/lib/data", image: "mysql:8.4", shell: "powershell" }],
    rel: ["docker-named-volume-generator", "docker-volume-cleanup-command-generator", "docker-unused-volume-analyzer"],
    refs: VOL_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const t = plain("target", o.str("target", "/data") ?? "");
      const img = plain("image", o.str("image", "alpine:3.20") ?? "");
      const m = emptyMount();
      m.target = t;
      checkMount(m);
      return out(
        join(
          doc(shell, `Anonymous volume at ${t}`, "Linux, macOS, Windows"),
          block(shell, ["docker", "run", "-d", "--name", "anon-demo"], [["-v", t]], [img]),
          cmt("Compose:"),
          `services:\n  app:\n    image: ${yq(img)}\n    volumes:\n      - ${JSON.stringify(t)}`,
          cmt("Find the generated volume (read-only):"),
          line(shell, "docker", "inspect", "--format", "{{range .Mounts}}{{.Name}} {{.Destination}}{{println}}{{end}}", "anon-demo"),
          cmt(
            "Anonymous volumes stay behind after 'docker rm'; use 'docker rm -v' or the volume prune generator to review and remove them.",
          ),
        ),
        "anonymous-volume.sh",
      );
    },
  }),

  "docker-tmpfs-mount-generator": mk({
    kh: "កម្មវិធីបង្កើតការ mount tmpfs របស់ Docker",
    ov: [
      "Writes a tmpfs mount with size and mode in --tmpfs, --mount and Compose syntax.",
      "សរសេរការ mount tmpfs ជាមួយទំហំ និង mode ក្នុងវាក្យសម្ព័ន្ធ --tmpfs, --mount និង Compose។",
    ],
    use: [
      "Use it for scratch space and secrets that must never reach disk, or for read-only containers that still need /tmp.",
      "ប្រើវាសម្រាប់ទីតាំងធ្វើការ និងអាថ៌កំបាំងដែលមិនត្រូវទៅដល់ disk ឬសម្រាប់ container បានតែអានដែលនៅតែត្រូវការ /tmp។",
    ],
    lim: lim(
      "gen",
      "tmpfs lives in RAM and is lost when the container stops; it counts against the container's memory limit and is Linux-only (on Windows containers it is unsupported).",
      "tmpfs នៅក្នុង RAM ហើយបាត់ពេល container ឈប់៖ វាត្រូវបានរាប់ក្នុងដែនកំណត់អង្គចងចាំ ហើយមានតែ Linux (Windows containers មិនគាំទ្រ)។",
    ),
    input: false,
    opts: [
      TGT("/tmp"),
      tx("size", "64m", "Maximum size (64m, 1g).", "ទំហំអតិបរមា (64m, 1g)។"),
      tx("mode", "1777", "Octal mode.", "mode គោលប្រាំបី។"),
      IMG,
      O.shell,
    ],
    s: [
      { target: "/tmp", size: "64m", mode: "1777" },
      { target: "/run/secrets-tmp", size: "8m", mode: "0700", image: "myorg/app:2", shell: "powershell" },
    ],
    rel: ["docker-read-only-mount-generator", "docker-read-only-filesystem-generator", "docker-memory-resource-calculator"],
    refs: ["tmpfs", ...VOL_REFS],
    run: (o) => {
      const m = readMount(o, "tmpfs");
      return out(
        mountOutput(shellOf(o), m, o.str("image", "alpine:3.20") ?? "alpine:3.20", [
          "The size counts against the container memory limit.",
          "Contents are never written to disk and vanish on stop.",
        ]),
        "tmpfs-mount.sh",
      );
    },
  }),

  "docker-read-only-mount-generator": mk({
    kh: "កម្មវិធីបង្កើតការ mount បានតែអានរបស់ Docker",
    ov: [
      "Writes read-only mounts (:ro, readonly) and, optionally, a read-only root filesystem with tmpfs for the paths that must stay writable.",
      "សរសេរ mount បានតែអាន (:ro, readonly) និងជាជម្រើស root filesystem បានតែអានជាមួយ tmpfs សម្រាប់ផ្លូវដែលត្រូវសរសេរបាន។",
    ],
    use: [
      "Use it to give a container config or data it can read but never change.",
      "ប្រើវាដើម្បីផ្តល់ config ឬទិន្នន័យដល់ container ដែលអានបានតែមិនអាចកែ។",
    ],
    lim: lim(
      "gen",
      "Read-only applies to this mount only (a sub-mount below it can still be writable); apps that write logs or pid files fail with 'Read-only file system'.",
      "បានតែអានអនុវត្តតែ mount នេះប៉ុណ្ណោះ (mount រងខាងក្រោមអាចនៅតែសរសេរបាន)៖ កម្មវិធីដែលសរសេរ log ឬ pid file បរាជ័យដោយ 'Read-only file system'។",
    ),
    input: false,
    opts: [
      SRC("./config"),
      TGT("/etc/app"),
      IMG,
      bo(
        "readOnlyRoot",
        false,
        "Also make the root filesystem read-only with /tmp and /run on tmpfs.",
        "ធ្វើឲ្យ root filesystem បានតែអានដែរ ជាមួយ /tmp និង /run លើ tmpfs។",
      ),
      O.shell,
    ],
    s: [
      { source: "./config", target: "/etc/app" },
      { source: "/srv/www", target: "/usr/share/nginx/html", image: "nginx:1.27", readOnlyRoot: true, shell: "powershell" },
    ],
    rel: ["docker-read-only-filesystem-generator", "docker-tmpfs-mount-generator", "docker-bind-mount-generator"],
    refs: VOL_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const raw = plain("source", o.str("source", "") ?? "");
      const m = readMount(new Opts({ ...o.raw, source: raw, readonly: true }), /^(\/|\.|~|[A-Za-z]:)/.test(raw) ? "bind" : "volume");
      const img = o.str("image", "alpine:3.20") ?? "alpine:3.20";
      const ro = o.bool("readOnlyRoot", false);
      return out(
        join(
          mountOutput(shell, m, img, ["Container side is read-only; the host copy can still change."]),
          ro && cmt("Whole container read-only (stricter):"),
          ro && block(shell, ["docker", "run", "-d"], [["--read-only"], ["--tmpfs", "/tmp"], ["--tmpfs", "/run"], shortFlag(m)], [img]),
          ro && `services:\n  app:\n    image: ${yq(img)}\n    read_only: true\n    tmpfs:\n      - /tmp\n      - /run`,
        ),
        "read-only-mount.sh",
      );
    },
  }),

  "docker-mount-configuration-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ការកំណត់ mount របស់ Docker",
    ov: [
      "Checks -v, --mount and Compose short-syntax volume lines: absolute container path, option names, colons, Windows drive letters, unknown keys.",
      "ពិនិត្យបន្ទាត់ -v, --mount និង volume វាក្យសម្ព័ន្ធខ្លីរបស់ Compose៖ ផ្លូវ container ពិតប្រាកដ ឈ្មោះជម្រើស សញ្ញា colon អក្សរ drive Windows និង key មិនស្គាល់។",
    ],
    use: [
      "Paste one mount per line before you run the container to catch 'invalid mount config' errors.",
      "បិទភ្ជាប់មួយ mount ក្នុងមួយបន្ទាត់ មុនដំណើរការ container ដើម្បីចាប់កំហុស 'invalid mount config'។",
    ],
    lim: lim(
      "ana",
      "Syntax and common mistakes only; whether the host path exists or is shared with Docker Desktop is not known here.",
      "វាក្យសម្ព័ន្ធ និងកំហុសទូទៅប៉ុណ្ណោះ ផ្លូវ host មានឬអត់ ឬចែករំលែកជាមួយ Docker Desktop មិនស្គាល់ទេ។",
    ),
    s: [
      { input: "pgdata:/var/lib/postgresql/data\n./src:/app:ro\ntype=bind,source=/srv/x,target=/x,readonly" },
      { input: "data:relative/path\n./a:/a:ro,rw\ntype=bind,target=/x\nC:\\Users\\me:/win:ro\ntype=volume,src=v,dst=/v,bogus=1" },
    ],
    rel: ["docker-mount-path-converter", "docker-unsafe-mount-detector", "docker-bind-mount-generator"],
    refs: VOL_REFS,
    run: (_o, text) => {
      const rows = readLines(text, { keepComments: false })
        .slice(0, 5000)
        .map((l) => {
          const p = parseMountString(l);
          return {
            input: l.slice(0, 80),
            valid: p.problems.length === 0,
            kind: p.kind,
            source: p.source || "(anonymous)",
            target: p.target,
            problems: p.problems,
          };
        });
      return { total: rows.length, invalid: rows.filter((r) => !r.valid).length, results: rows };
    },
  }),

  "docker-mount-path-converter": mk({
    kh: "កម្មវិធីបម្លែងផ្លូវ mount របស់ Docker",
    ov: [
      "Converts a host path between Windows (C:\\), forward-slash, Git Bash (/c/), WSL (/mnt/c/) and Docker Desktop styles.",
      "បម្លែងផ្លូវ host រវាងរចនាប័ទ្ម Windows (C:\\) forward-slash Git Bash (/c/) WSL (/mnt/c/) និង Docker Desktop។",
    ],
    use: [
      "Use it when a -v path that works in PowerShell fails in Git Bash or WSL.",
      "ប្រើវាពេលផ្លូវ -v ដែលដំណើរការក្នុង PowerShell បរាជ័យក្នុង Git Bash ឬ WSL។",
    ],
    lim: lim(
      "ana",
      "Text conversion only; the path is not checked on disk. Git Bash may also rewrite paths on its own (set MSYS_NO_PATHCONV=1 or use //c/...).",
      "ការបម្លែងអត្ថបទប៉ុណ្ណោះ ផ្លូវមិនត្រូវបានពិនិត្យលើ disk ទេ។ Git Bash ក៏អាចសរសេរផ្លូវឡើងវិញដោយខ្លួនឯង (កំណត់ MSYS_NO_PATHCONV=1 ឬប្រើ //c/...)។",
    ),
    opts: [se("from", ["auto", "windows", "wsl", "gitbash", "posix"], "auto", "Style of the input paths.", "រចនាប័ទ្មនៃផ្លូវដែលបញ្ចូល។")],
    s: [{ input: "C:\\Users\\me\\app\nD:/data/db" }, { input: "/mnt/c/Users/me/app\n/home/me/project", from: "wsl" }],
    rel: ["docker-bind-mount-generator", "docker-mount-configuration-validator", "docker-volume-configuration-generator"],
    refs: ["bind-mounts", "desktop-windows", "desktop-wsl"],
    run: (o, text) => {
      const from = o.choice("from", ["auto", "windows", "wsl", "gitbash", "posix"] as const, "auto");
      const rows = readLines(text, { keepComments: false })
        .slice(0, 5000)
        .map((p) => {
          let drive = "";
          let rest = "";
          let m: RegExpExecArray | null;
          if ((from === "auto" || from === "windows") && (m = /^([A-Za-z]):[\\/]?(.*)$/.exec(p)))
            [drive, rest] = [m[1].toLowerCase(), m[2]];
          else if ((from === "auto" || from === "wsl") && (m = /^\/mnt\/([A-Za-z])(?:\/(.*))?$/.exec(p)))
            [drive, rest] = [m[1].toLowerCase(), m[2] ?? ""];
          else if (from === "gitbash" && (m = /^\/{1,2}([A-Za-z])(?:\/(.*))?$/.exec(p))) [drive, rest] = [m[1].toLowerCase(), m[2] ?? ""];
          if (/^\\\\/.test(p))
            return {
              input: p,
              note: "UNC path: mount it with an SMB/CIFS volume (docker volume create --driver local --opt type=cifs ...), a UNC bind path is not portable",
            };
          const slash = rest.replace(/\\/g, "/");
          if (drive)
            return {
              input: p,
              windows: `${drive.toUpperCase()}:\\${slash.replace(/\//g, "\\")}`,
              windowsForwardSlash: `${drive.toUpperCase()}:/${slash}`,
              gitBash: `/${drive}/${slash}`,
              gitBashNoConversion: `//${drive}/${slash}`,
              wsl: `/mnt/${drive}/${slash}`,
              dockerDesktopHost: `/run/desktop/mnt/host/${drive}/${slash}`,
            };
          return {
            input: p,
            posix: p.replace(/\\/g, "/"),
            powershellRelative: "${PWD}",
            note: "A POSIX path inside WSL or Linux can be used as is; from PowerShell use \\\\wsl$\\<distro>\\path",
          };
        });
      return { total: rows.length, results: rows };
    },
  }),

  "docker-volume-ownership-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាម្ចាស់ volume របស់ Docker",
    ov: [
      "Writes the one-off helper container that sets owner and mode on a volume, plus the read-only listing to run before and after.",
      "សរសេរ container ជំនួយមួយដងដែលកំណត់ម្ចាស់ និង mode លើ volume ព្រមទាំងបញ្ជីបានតែអានដើម្បីដំណើរការមុន និងក្រោយ។",
    ],
    use: [
      "Use it when an app running as a non-root user gets 'permission denied' on a named volume or bind mount.",
      "ប្រើវាពេលកម្មវិធីដំណើរការជាអ្នកប្រើមិនមែន root ទទួលបាន 'permission denied' លើ named volume ឬ bind mount។",
    ],
    lim: lim(
      "destroy",
      "chown -R and chmod -R rewrite every file in the volume; back it up first and double-check the path (never run it on '/').",
      "chown -R និង chmod -R សរសេរឯកសារទាំងអស់ក្នុង volume ឡើងវិញ៖ បម្រុងទុកជាមុន ហើយពិនិត្យផ្លូវពីរដង (កុំដំណើរការលើ '/')។",
    ),
    input: false,
    opts: [
      tx("volume", "appdata", "Volume name.", "ឈ្មោះ volume។"),
      nu("uid", 1000, 0, 4294967294, "Numeric user id.", "លេខសម្គាល់អ្នកប្រើ។"),
      nu("gid", 1000, 0, 4294967294, "Numeric group id.", "លេខសម្គាល់ក្រុម។"),
      tx("chmod", "", "Optional mode such as u=rwX,g=rX,o= (symbolic) or 750.", "mode ជាជម្រើសដូច u=rwX,g=rX,o= ឬ 750។"),
      O.force,
      O.shell,
    ],
    s: [
      { volume: "appdata", uid: 1000, gid: 1000 },
      { volume: "pgdata", uid: 999, gid: 999, chmod: "700", iUnderstand: true, shell: "powershell" },
    ],
    rel: ["docker-volume-permission-analyzer", "docker-volume-backup-script-generator", "docker-root-user-detector"],
    refs: VOL_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const vol = dockerName("volume", o.str("volume", "appdata") ?? "");
      const uid = o.int("uid", 1000, 0, 4294967294);
      const gid = o.int("gid", 1000, 0, 4294967294);
      const mode = (o.str("chmod", "") ?? "").trim();
      if (mode && !/^([0-7]{3,4}|[ugoa]*[-+=][rwxXst]*(,[ugoa]*[-+=][rwxXst]*)*)$/.test(mode))
        fail("bBadValue", { name: "chmod", detail: "octal or symbolic mode" });
      const sh = `chown -R ${uid}:${gid} /data${mode ? ` && chmod -R ${mode} /data` : ""}`;
      return out(
        join(
          head(shell, `Set owner of volume ${vol}`, "Linux, macOS, Windows"),
          warn(
            "chown -R rewrites ownership of every file in the volume.",
            "Back it up first (volume backup script generator) and stop containers that use it.",
          ),
          cmt("1. Read-only: current owners (numeric):"),
          block(shell, ["docker", "run", "--rm"], [["-v", `${vol}:/data:ro`]], ["alpine:3.20", "ls", "-ln", "/data"]),
          cmt("2. Change owner" + (mode ? " and mode" : "") + " (runs as root in a throw-away container):"),
          block(shell, ["docker", "run", "--rm"], [["-v", `${vol}:/data`]], ["alpine:3.20", "sh", "-c", sh]),
          cmt("3. Check again with the command from step 1."),
          cmt(
            "Alternatives: set 'user: \"" +
              uid +
              ":" +
              gid +
              "\"' in Compose, or build the image with a matching USER and a chown in the Dockerfile.",
          ),
          o.bool("iUnderstand", false) ? cmt("Confirmation ticked: no extra flag is needed; this tool never adds --force.") : "",
        ),
        "volume-ownership.sh",
      );
    },
  }),

  "docker-volume-backup-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបបម្រុងទុក volume របស់ Docker",
    ov: [
      "Writes a script that archives one or more volumes to a .tar.gz in a host folder with a timestamp and a SHA-256 checksum, using a throw-away container.",
      "សរសេរស្គ្រីបដែលបម្រុងទុក volume មួយ ឬច្រើនជា .tar.gz ក្នុងថត host ជាមួយ timestamp និង checksum SHA-256 ដោយប្រើ container បណ្តោះអាសន្ន។",
    ],
    use: [
      "Use it before upgrades, migrations or cleanups. For databases prefer the database's own dump (pg_dump, mysqldump).",
      "ប្រើវាមុនការធ្វើឲ្យប្រសើរ ការផ្លាស់ប្តូរ ឬការសម្អាត។ សម្រាប់ database ពេញចិត្ត dump របស់ database (pg_dump, mysqldump)។",
    ],
    lim: lim(
      "gen",
      "A file-level copy of a running database can be inconsistent: stop the container first. The archive holds your data in clear text: protect it.",
      "ការចម្លងកម្រិតឯកសារនៃ database ដែលកំពុងដំណើរការអាចមិនស៊ីសង្វាក់៖ ឈប់ container ជាមុន។ ឯកសារបម្រុងមានទិន្នន័យរបស់អ្នកជាអត្ថបទសាមញ្ញ៖ សូមការពារវា។",
    ),
    input: false,
    opts: [
      ta("volumes", "Volume names, one per line or comma separated.", "ឈ្មោះ volume មួយក្នុងមួយបន្ទាត់ ឬផ្តាច់ដោយក្បៀស។", "pgdata\nuploads"),
      tx(
        "dest",
        "backups",
        "Host folder for the archives (relative to the current directory).",
        "ថត host សម្រាប់ឯកសារបម្រុង (ធៀបនឹងថតបច្ចុប្បន្ន)។",
      ),
      IMG,
      O.shell,
    ],
    s: [
      { volumes: "pgdata", dest: "backups" },
      { volumes: "pgdata,uploads,redis-data", dest: "volume-backups", image: "busybox:1.36", shell: "powershell" },
    ],
    rel: [
      "docker-volume-restore-script-generator",
      "docker-backup-verification-script-generator",
      "docker-volume-retention-configuration-generator",
    ],
    refs: VOL_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const vols = volumeNames(o);
      const dest = plain("dest", o.str("dest", "backups") ?? "");
      if (!/^[A-Za-z0-9_./-]+$/.test(dest) || dest.startsWith("/") || dest.includes(".."))
        fail("bBadValue", { name: "dest", detail: "relative folder name without .." });
      const img = plain("image", o.str("image", "alpine:3.20") ?? "");
      const body = vols
        .map((v) => {
          const f = `${v}-${tsRef(shell)}.tar.gz`;
          return join(
            cmt(`Volume ${v}`),
            block(
              shell,
              ["docker", "run", "--rm"],
              [
                ["-v", `${v}:/source:ro`],
                ["-v", dq(shell === "bash" ? `$(pwd)/${dest}:/backup` : `\${PWD}/${dest}:/backup`)],
              ],
              [img, "tar", "czf", dq(`/backup/${f}`), "-C", "/source", "."],
            ),
            shell === "bash"
              ? `sha256sum "${dest}/${f}" | tee -a "${dest}/SHA256SUMS"`
              : `Get-FileHash "${dest}/${f}" -Algorithm SHA256 | ForEach-Object { "$($_.Hash.ToLower())  ${f}" } | Add-Content "${dest}/SHA256SUMS"`,
          );
        })
        .join("\n\n");
      return out(
        join(
          head(shell, "Volume backup", "Linux, macOS, Windows (Docker Desktop, WSL2)"),
          cmt(
            "Read-only: list volumes and the containers that use them:",
            line(shell, "docker", "ps", "--format", "{{.Names}}: {{.Mounts}}"),
          ),
          stamp(shell),
          shell === "bash" ? `mkdir -p "${dest}"` : `New-Item -ItemType Directory -Force "${dest}" | Out-Null`,
          body,
          cmt("The archives hold raw data (possibly secrets): keep them out of git and restrict access."),
        ),
        "volume-backup.sh",
      );
    },
  }),

  "docker-volume-restore-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបស្តារ volume របស់ Docker",
    ov: [
      "Writes a restore script: it lists the archive, checks the checksum, creates the volume if needed and extracts into it.",
      "សរសេរស្គ្រីបស្តារ៖ វារាយឯកសារបម្រុង ពិនិត្យ checksum បង្កើត volume បើត្រូវការ ហើយស្រាយចូលវា។",
    ],
    use: [
      "Use it to bring back a volume from a backup made with the backup script generator.",
      "ប្រើវាដើម្បីយក volume មកវិញពីការបម្រុងទុកដែលបង្កើតដោយកម្មវិធីបង្កើតស្គ្រីបបម្រុងទុក។",
    ],
    lim: lim(
      "destroy",
      "Extraction overwrites files that have the same names in the target volume; restore into a new, empty volume first and compare.",
      "ការស្រាយសរសេរជាន់ឯកសារដែលមានឈ្មោះដូចគ្នាក្នុង volume គោលដៅ៖ ស្តារចូល volume ថ្មីទទេមុន ហើយប្រៀបធៀប។",
    ),
    input: false,
    opts: [
      tx("volume", "pgdata-restored", "Target volume (use a new name to stay safe).", "volume គោលដៅ (ប្រើឈ្មោះថ្មីដើម្បីសុវត្ថិភាព)។"),
      tx(
        "archive",
        "backups/pgdata-20260101-120000.tar.gz",
        "Archive path relative to the current directory.",
        "ផ្លូវឯកសារបម្រុងធៀបនឹងថតបច្ចុប្បន្ន។",
      ),
      IMG,
      O.shell,
    ],
    s: [
      { volume: "pgdata-restored", archive: "backups/pgdata-20260101-120000.tar.gz" },
      { volume: "uploads", archive: "backups/uploads.tar.gz", image: "busybox:1.36", shell: "powershell" },
    ],
    rel: [
      "docker-volume-backup-script-generator",
      "docker-backup-verification-script-generator",
      "docker-volume-migration-script-generator",
    ],
    refs: VOL_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const vol = dockerName("volume", o.str("volume", "") ?? "");
      const ar = plain("archive", o.str("archive", "") ?? "");
      if (!/^[A-Za-z0-9_./-]+\.(tar\.gz|tgz)$/.test(ar) || ar.startsWith("/") || ar.includes(".."))
        fail("bBadValue", { name: "archive", detail: "relative .tar.gz path without .." });
      const dir = ar.includes("/") ? ar.slice(0, ar.lastIndexOf("/")) : ".";
      const file = ar.slice(ar.lastIndexOf("/") + 1);
      const img = plain("image", o.str("image", "alpine:3.20") ?? "");
      const mount = dq(shell === "bash" ? `$(pwd)/${dir}:/backup:ro` : `\${PWD}/${dir}:/backup:ro`);
      return out(
        join(
          head(shell, `Restore ${ar} into ${vol}`, "Linux, macOS, Windows"),
          warn(
            `Extraction overwrites files with the same name in volume ${vol}.`,
            "Stop every container that uses the volume. Prefer a new, empty volume.",
          ),
          cmt("1. Read-only: what is inside the archive?"),
          block(shell, ["docker", "run", "--rm"], [["-v", mount]], [img, "tar", "tzf", `/backup/${file}`]),
          cmt("2. Read-only: is the target volume empty? (creates nothing if it does not exist)"),
          line(shell, "docker", "volume", "inspect", vol),
          cmt("3. Create the volume and extract:"),
          line(shell, "docker", "volume", "create", vol),
          block(
            shell,
            ["docker", "run", "--rm"],
            [
              ["-v", `${vol}:/target`],
              ["-v", mount],
            ],
            [img, "tar", "xzf", `/backup/${file}`, "-C", "/target"],
          ),
          cmt("4. Verify: list the files: docker run --rm -v " + vol + ":/target:ro " + img + " ls -la /target"),
        ),
        "volume-restore.sh",
      );
    },
  }),

  "docker-volume-migration-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបផ្លាស់ប្តូរ volume របស់ Docker",
    ov: [
      "Writes a script that copies a volume to another volume on the same host, or streams it over SSH to another Docker host.",
      "សរសេរស្គ្រីបដែលចម្លង volume ទៅ volume ផ្សេងលើ host ដូចគ្នា ឬផ្ញើតាម SSH ទៅ host Docker ផ្សេង។",
    ],
    use: [
      "Use it to rename a volume (Docker cannot) or to move data to a new server.",
      "ប្រើវាដើម្បីប្តូរឈ្មោះ volume (Docker មិនអាច) ឬផ្លាស់ទិន្នន័យទៅម៉ាស៊ីនបម្រើថ្មី។",
    ],
    lim: lim(
      "gen",
      "The source is mounted read-only and never deleted by the script. Stop writers first; permissions and ownership are kept with tar -p / cp -a but not ACLs on every filesystem.",
      "ប្រភពត្រូវបាន mount បានតែអាន ហើយស្គ្រីបមិនលុបវាទេ។ ឈប់ការសរសេរជាមុន៖ ការអនុញ្ញាត និងម្ចាស់ត្រូវបានរក្សាដោយ tar -p / cp -a តែមិនមែន ACL លើគ្រប់ filesystem ទេ។",
    ),
    input: false,
    opts: [
      tx("from", "olddata", "Source volume.", "volume ប្រភព។"),
      tx("to", "newdata", "Target volume.", "volume គោលដៅ។"),
      tx(
        "sshTarget",
        "",
        "Optional user@host of the other Docker host (empty = same host).",
        "user@host ជាជម្រើសនៃ host Docker ផ្សេង (ទទេ = host ដូចគ្នា)។",
      ),
      IMG,
      O.shell,
    ],
    s: [
      { from: "olddata", to: "newdata" },
      { from: "pgdata", to: "pgdata", sshTarget: "deploy@new-server.example.com", shell: "bash" },
    ],
    rel: ["docker-volume-copy-command-generator", "docker-volume-backup-script-generator", "docker-volume-restore-script-generator"],
    refs: VOL_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const from = dockerName("from", o.str("from", "") ?? "");
      const to = dockerName("to", o.str("to", "") ?? "");
      const ssh = (o.str("sshTarget", "") ?? "").trim();
      const img = plain("image", o.str("image", "alpine:3.20") ?? "");
      if (!ssh && from === to) fail("bBadValue", { name: "to", detail: "source and target must differ on the same host" });
      if (ssh && !/^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/.test(ssh)) fail("bBadValue", { name: "sshTarget", detail: "user@host expected" });
      const body = ssh
        ? shell === "bash"
          ? `docker run --rm -v ${from}:/from:ro ${img} tar cf - -C /from . \\\n  | ssh ${ssh} 'docker volume create ${to} && docker run --rm -i -v ${to}:/to ${img} tar xf - -C /to'`
          : cmt(
              "PowerShell pipes mangle binary data: run this part from WSL or Git Bash, or copy through an archive file (backup and restore generators).",
            )
        : join(
            line(shell, "docker", "volume", "create", to),
            block(
              shell,
              ["docker", "run", "--rm"],
              [
                ["-v", `${from}:/from:ro`],
                ["-v", `${to}:/to`],
              ],
              [img, "sh", "-c", "cd /from && cp -a . /to/"],
            ),
          );
      return out(
        join(
          head(shell, `Migrate volume ${from} -> ${to}`, "Linux, macOS, Windows"),
          cmt("The source is mounted read-only and is not deleted. Stop containers that write to it first.", "Read-only size check:"),
          block(shell, ["docker", "run", "--rm"], [["-v", `${from}:/from:ro`]], [img, "du", "-sh", "/from"]),
          body,
          cmt(
            "Verify then compare file counts on both sides; remove the old volume only after you have tested the new one (docker volume rm " +
              from +
              ").",
          ),
        ),
        "volume-migration.sh",
      );
    },
  }),

  "docker-volume-copy-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាចម្លង volume របស់ Docker",
    ov: [
      "Writes the correct docker cp commands (host to container, container to host, directories) and the helper-container way to copy into or out of a volume.",
      "សរសេរពាក្យបញ្ជា docker cp ត្រឹមត្រូវ (host ទៅ container, container ទៅ host, ថត) និងវិធី container ជំនួយដើម្បីចម្លងចូល ឬចេញពី volume។",
    ],
    use: ["Use it to move a few files without writing a full backup script.", "ប្រើវាដើម្បីផ្លាស់ឯកសារមួយចំនួនដោយមិនសរសេរស្គ្រីបបម្រុងពេញលេញ។"],
    lim: lim(
      "gen",
      "docker cp overwrites existing files without asking and follows symlinks differently with a trailing /. on the source.",
      "docker cp សរសេរជាន់ឯកសារដែលមានដោយមិនសួរ ហើយតាម symlink ខុសគ្នាជាមួយ /. នៅចុងប្រភព។",
    ),
    input: false,
    opts: [
      tx("container", "web", "Container name.", "ឈ្មោះ container។"),
      tx("containerPath", "/var/log/app", "Path inside the container.", "ផ្លូវក្នុង container។"),
      tx("hostPath", "./out", "Path on the host.", "ផ្លូវលើ host។"),
      tx("volume", "appdata", "Volume for the helper variant.", "volume សម្រាប់ជម្រើសជំនួយ។"),
      O.shell,
    ],
    s: [
      { container: "web", containerPath: "/var/log/app", hostPath: "./out" },
      { container: "db", containerPath: "/var/lib/data", hostPath: "C:\\temp\\db", volume: "pgdata", shell: "powershell" },
    ],
    rel: ["docker-volume-migration-script-generator", "docker-volume-backup-script-generator", "docker-volume-restore-script-generator"],
    refs: VOL_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const c = dockerName("container", o.str("container", "web") ?? "");
      const cp = plain("containerPath", o.str("containerPath", "") ?? "");
      const hp = plain("hostPath", o.str("hostPath", "") ?? "");
      const v = dockerName("volume", o.str("volume", "appdata") ?? "");
      if (!cp.startsWith("/")) fail("bBadValue", { name: "containerPath", detail: "absolute path expected" });
      return out(
        join(
          head(shell, "Copy files", "Linux, macOS, Windows"),
          cmt("Container to host (-a keeps owners; a trailing /. copies the directory contents):"),
          line(shell, "docker", "cp", "-a", `${c}:${cp.replace(/\/$/, "")}/.`, hp),
          cmt("Host to container (overwrites same-name files without asking):"),
          line(shell, "docker", "cp", `${hp.replace(/[\\/]$/, "")}${hp.includes("\\") ? "\\." : "/."}`, `${c}:${cp}`),
          cmt("Into or out of a volume with no running container (helper container, read-only on the way out):"),
          block(
            shell,
            ["docker", "run", "--rm"],
            [
              ["-v", `${v}:/data:ro`],
              ["-v", dq(`${shell === "bash" ? "$(pwd)" : "${PWD}"}/out:/out`)],
            ],
            ["alpine:3.20", "cp", "-a", "/data/.", "/out/"],
          ),
        ),
        "volume-copy.sh",
      );
    },
  }),

  "docker-volume-cleanup-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាសម្អាត volume របស់ Docker",
    ov: [
      "Turns a list of volume names into a safe sequence: list unused ones, back them up, remove them one by one. Never uses -f unless you tick the confirmation.",
      "ប្តូរបញ្ជីឈ្មោះ volume ទៅជាលំដាប់សុវត្ថិភាព៖ រាយ volume ដែលមិនប្រើ បម្រុងទុក ហើយលុបម្តងមួយ។ មិនប្រើ -f ទេ លុះត្រាតែអ្នកធីកការបញ្ជាក់។",
    ],
    use: [
      "Use it after the unused volume analyzer to remove exactly the volumes you reviewed.",
      "ប្រើវាបន្ទាប់ពីកម្មវិធីវិភាគ volume ដែលមិនប្រើ ដើម្បីលុប volume ដែលអ្នកបានពិនិត្យយ៉ាងពិតប្រាកដ។",
    ],
    lim: lim(
      "destroy",
      "Removal is permanent. A volume used by any container (even a stopped one) is refused by Docker; do not force it unless you know why.",
      "ការលុបជាអចិន្ត្រៃយ៍។ volume ដែលប្រើដោយ container ណាមួយ (សូម្បីឈប់) ត្រូវបានបដិសេធដោយ Docker៖ កុំបង្ខំលុះត្រាតែអ្នកដឹងមូលហេតុ។",
    ),
    opts: [O.force, O.shell],
    s: [{ input: "old_cache\ntmp_data" }, { input: "pgdata_old\nuploads_2023\nredis-test", iUnderstand: true, shell: "powershell" }],
    rel: ["docker-volume-prune-command-generator", "docker-unused-volume-analyzer", "docker-volume-backup-script-generator"],
    refs: ["prune", ...VOL_REFS],
    run: (o, text) => {
      const shell = shellOf(o);
      const names = readLines(text, { keepComments: false })
        .slice(0, 500)
        .map((n) => dockerName("volume", n));
      const force = o.bool("iUnderstand", false);
      return out(
        join(
          head(shell, "Remove selected volumes", "Linux, macOS, Windows"),
          warn("Removing a volume deletes its data permanently.", "Nothing below is run by this tool. Back up first."),
          cmt("1. Read-only preview: which containers still use them?"),
          ...names.map((n) => line(shell, "docker", "ps", "-a", "--filter", `volume=${n}`, "--format", "{{.Names}} {{.Status}}")),
          cmt("2. Read-only: sizes (docker system df -v lists every volume)"),
          line(shell, "docker", "system", "df", "-v"),
          cmt("3. Backup hint, per volume (see the volume backup script generator):"),
          ...names
            .slice(0, 5)
            .map((n) => `# docker run --rm -v ${n}:/source:ro -v "$(pwd)":/backup alpine:3.20 tar czf /backup/${n}.tar.gz -C /source .`),
          cmt(
            "4. Remove" +
              (force ? " (force ticked: -f added; it skips the in-use safety check)" : " (no -f: Docker refuses volumes that are in use)") +
              ":",
          ),
          ...names.map((n) => line(shell, "docker", "volume", "rm", ...(force ? ["-f"] : []), n)),
        ),
        "volume-cleanup.sh",
      );
    },
  }),

  ...storageMoreTools,
};
