/* Docker Tools: storage analyzers, planners and retention generators (agent B). */
import {
  arr,
  clip,
  cmt,
  dockerName,
  fail,
  head,
  isObj,
  join,
  lim,
  mk,
  nu,
  obj,
  out,
  parseBytes,
  parseJson,
  parseTable,
  cell,
  fmtBytes,
  pct,
  plain,
  readLines,
  round,
  se,
  shellOf,
  str,
  tx,
  yq,
  bo,
  O,
  type DockerTool,
} from "../core/b-kit";
import { hasColumn, parseDf } from "../core/b-df";

const VOL_REFS = ["volumes", "cli-reference"];

function modeBits(perm: string, cls: 0 | 1 | 2): { r: boolean; w: boolean; x: boolean } {
  const s = perm.slice(1 + cls * 3, 4 + cls * 3);
  return { r: s[0] === "r", w: s[1] === "w", x: s[2] === "x" || s[2] === "s" || s[2] === "t" };
}

const PRESETS: Record<string, { image: string; path: string; env: string[]; extra?: string[]; note?: string }> = {
  postgres: {
    image: "postgres:16",
    path: "/var/lib/postgresql/data",
    env: ["POSTGRES_PASSWORD"],
    note: "Postgres 18+ images keep data in /var/lib/postgresql (check the image notes before upgrading).",
  },
  mysql: { image: "mysql:8.4", path: "/var/lib/mysql", env: ["MYSQL_ROOT_PASSWORD"] },
  mariadb: { image: "mariadb:11.4", path: "/var/lib/mysql", env: ["MARIADB_ROOT_PASSWORD"] },
  mongo: { image: "mongo:7", path: "/data/db", env: ["MONGO_INITDB_ROOT_USERNAME", "MONGO_INITDB_ROOT_PASSWORD"] },
  redis: { image: "redis:7", path: "/data", env: [], extra: ['command: ["redis-server", "--appendonly", "yes"]'] },
  mssql: {
    image: "mcr.microsoft.com/mssql/server:2022-latest",
    path: "/var/opt/mssql",
    env: ["MSSQL_SA_PASSWORD"],
    extra: ["environment:", '  ACCEPT_EULA: "Y"'],
  },
  elasticsearch: {
    image: "docker.elastic.co/elasticsearch/elasticsearch:8.15.0",
    path: "/usr/share/elasticsearch/data",
    env: [],
    note: "Set vm.max_map_count=262144 on the host; the data directory must be writable by uid 1000.",
  },
  rabbitmq: { image: "rabbitmq:3.13-management", path: "/var/lib/rabbitmq", env: ["RABBITMQ_DEFAULT_USER", "RABBITMQ_DEFAULT_PASS"] },
  grafana: {
    image: "grafana/grafana:11.2.0",
    path: "/var/lib/grafana",
    env: [],
    note: "Grafana runs as uid 472: fix ownership of bind mounts.",
  },
  prometheus: { image: "prom/prometheus:v2.54.1", path: "/prometheus", env: [] },
  minio: {
    image: "minio/minio:latest",
    path: "/data",
    env: ["MINIO_ROOT_USER", "MINIO_ROOT_PASSWORD"],
    extra: ['command: server /data --console-address ":9001"'],
  },
  influxdb: { image: "influxdb:2.7", path: "/var/lib/influxdb2", env: ["DOCKER_INFLUXDB_INIT_PASSWORD"] },
};

export const storageMoreTools: Record<string, DockerTool> = {
  "docker-volume-inspect-json-viewer": mk({
    kh: "កម្មវិធីមើល JSON នៃ docker volume inspect",
    ov: [
      "Reads docker volume inspect JSON and shows name, driver, mount point, scope, labels, driver options, Compose ownership and whether the name looks like an anonymous volume.",
      "អាន JSON docker volume inspect ហើយបង្ហាញឈ្មោះ driver ចំណុច mount scope label ជម្រើស driver ម្ចាស់ Compose និងថាឈ្មោះមើលទៅដូច anonymous volume ឬអត់។",
    ],
    use: [
      "Paste 'docker volume inspect NAME' to see where the data really lives.",
      "បិទភ្ជាប់ 'docker volume inspect NAME' ដើម្បីមើលថាទិន្នន័យពិតនៅទីណា។",
    ],
    lim: lim(
      "ana",
      "The Mountpoint is a path inside the Docker host (the VM on Docker Desktop), not on your computer.",
      "Mountpoint ជាផ្លូវក្នុង host Docker (VM លើ Docker Desktop) មិនមែនលើកុំព្យូទ័ររបស់អ្នកទេ។",
    ),
    s: [
      {
        input:
          '[{"CreatedAt":"2026-01-02T03:04:05Z","Driver":"local","Labels":{"com.docker.compose.project":"shop","com.docker.compose.volume":"pgdata"},"Mountpoint":"/var/lib/docker/volumes/shop_pgdata/_data","Name":"shop_pgdata","Options":null,"Scope":"local"}]',
      },
      {
        input:
          '{"Name":"4f2c1a8b9d3e7f6a5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a","Driver":"local","Mountpoint":"/var/lib/docker/volumes/x/_data","Scope":"local","Options":{"type":"nfs","o":"addr=10.0.0.5,rw","device":":/exports/data"},"Labels":null}',
      },
    ],
    rel: ["docker-volume-configuration-generator", "docker-storage-usage-analyzer", "docker-unused-volume-analyzer"],
    refs: VOL_REFS,
    run: (_o, text) => {
      const j = parseJson(text);
      const list = (Array.isArray(j) ? j : [j]).filter(isObj);
      if (list.length === 0) fail("bNoData", { what: "volume" });
      return {
        volumes: list.length,
        results: list.slice(0, 1000).map((v) => {
          const labels = obj(v.Labels);
          const opts = obj(v.Options);
          return {
            name: str(v.Name),
            driver: str(v.Driver),
            scope: str(v.Scope),
            mountpoint: str(v.Mountpoint),
            createdAt: str(v.CreatedAt),
            anonymous: /^[0-9a-f]{64}$/.test(str(v.Name)),
            composeProject: str(labels["com.docker.compose.project"]) || "(none)",
            labels: Object.keys(labels).length,
            driverOptions: Object.keys(opts).length ? opts : "(none)",
            remote: str(opts.type) === "nfs" || str(opts.type) === "cifs",
          };
        }),
      };
    },
  }),

  "docker-volume-permission-analyzer": mk({
    kh: "កម្មវិធីវិភាគការអនុញ្ញាតរបស់ volume Docker",
    ov: [
      "Reads 'ls -l' or 'ls -ln' lines and tells whether a given uid and gid can read, write and enter each path.",
      "អានបន្ទាត់ 'ls -l' ឬ 'ls -ln' ហើយប្រាប់ថា uid និង gid ដែលផ្តល់អាចអាន សរសេរ និងចូលផ្លូវនីមួយៗបានឬអត់។",
    ],
    use: [
      "Run docker run --rm -v VOL:/data alpine ls -ln /data, paste it and enter the uid your app runs as.",
      "ដំណើរការ docker run --rm -v VOL:/data alpine ls -ln /data បិទភ្ជាប់ ហើយបញ្ចូល uid ដែលកម្មវិធីរបស់អ្នកដំណើរការ។",
    ],
    lim: lim(
      "ana",
      "Classic owner/group/other bits only: ACLs, root's bypass, SELinux labels and read-only mounts are not considered. Names are matched literally (root is uid 0).",
      "ប៊ីតម្ចាស់/ក្រុម/ផ្សេងតែប៉ុណ្ណោះ៖ ACL, ការរំលងរបស់ root, ស្លាក SELinux និង mount បានតែអានមិនត្រូវបានគិតទេ។ ឈ្មោះត្រូវបានផ្គូផ្គងតាមអក្សរ (root គឺ uid 0)។",
    ),
    opts: [
      nu("uid", 1000, 0, 4294967294, "User id of the application.", "លេខសម្គាល់អ្នកប្រើនៃកម្មវិធី។"),
      nu("gid", 1000, 0, 4294967294, "Primary group id.", "លេខសម្គាល់ក្រុមចម្បង។"),
      tx("groups", "", "Extra group ids or names, comma separated.", "លេខសម្គាល់ក្រុមបន្ថែម ផ្តាច់ដោយក្បៀស។"),
      tx("userName", "", "Name of that user, when ls prints names.", "ឈ្មោះអ្នកប្រើនោះ ពេល ls បោះពុម្ពឈ្មោះ។"),
    ],
    s: [
      {
        input:
          "drwxr-xr-x 2 root root 4096 Jan  1 12:00 data\n-rw-r----- 1 1000 1000 120 Jan  1 12:00 app.conf\ndrwx------ 2 999 999 4096 Jan  1 12:00 pg",
        uid: 1000,
        gid: 1000,
      },
      {
        input: "-rwxr-x--- 1 www-data www-data 10 Jan 1 12:00 run.sh\n-rw-rw-rw- 1 root root 5 Jan 1 12:00 open.txt",
        uid: 33,
        gid: 33,
        userName: "www-data",
        groups: "www-data",
      },
    ],
    rel: ["docker-volume-ownership-command-generator", "docker-root-user-detector", "docker-bind-mount-generator"],
    refs: VOL_REFS,
    run: (o, text) => {
      const uid = o.int("uid", 1000, 0, 4294967294);
      const gid = o.int("gid", 1000, 0, 4294967294);
      const un = (o.str("userName", "") ?? "").trim();
      const gs = new Set([
        String(gid),
        ...(o.str("groups", "") ?? "")
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
      ]);
      const rows = readLines(text, { keepComments: false })
        .slice(0, 5000)
        .filter((l) => !/^total\s+\d+/.test(l))
        .map((l) => {
          const m = /^([-dlcbps][-rwxsStT]{9})[.+@]?\s+\d+\s+(\S+)\s+(\S+)\s+(?:\S+\s+){1,4}?(.+)$/.exec(l);
          if (!m) return { line: clip(l, 60), problem: "not an ls -l line" };
          const [, perm, owner, group, rest] = m;
          const name = rest.replace(/^.*\d{1,2}:\d{2}\s+|^.*\d{4}\s+/, "").trim() || rest;
          const isOwner = owner === String(uid) || (!!un && owner === un) || (uid === 0 && owner === "root");
          const inGroup = gs.has(group) || (gid === 0 && group === "root");
          const cls = uid === 0 ? 0 : isOwner ? 0 : inGroup ? 1 : 2;
          const b = modeBits(perm, cls);
          const dir = perm[0] === "d";
          return {
            name: clip(name, 60),
            type: dir ? "directory" : "file",
            mode: perm,
            owner,
            group,
            appliesClass: ["owner", "group", "other"][cls],
            canRead: uid === 0 || b.r,
            canWrite: uid === 0 || b.w,
            canEnter: dir ? uid === 0 || b.x : undefined,
            ...(uid === 0 ? { note: "root bypasses permission bits (not on all mounts)" } : {}),
          };
        });
      return { uid, gid, entries: rows.length, results: rows };
    },
  }),

  "docker-storage-usage-analyzer": mk({
    kh: "កម្មវិធីវិភាគការប្រើប្រាស់ទំហំផ្ទុករបស់ Docker",
    ov: [
      "Reads docker system df and shows size and reclaimable space per type with each type's share of the total.",
      "អាន docker system df ហើយបង្ហាញទំហំ និងទំហំដែលអាចយកមកវិញតាមប្រភេទ ជាមួយចំណែករបស់ប្រភេទនីមួយៗនៃសរុប។",
    ],
    use: [
      "Paste 'docker system df' to see whether images, volumes or build cache take your disk.",
      "បិទភ្ជាប់ 'docker system df' ដើម្បីមើលថារូបភាព volume ឬ build cache ប្រើ disk របស់អ្នក។",
    ],
    lim: lim(
      "ana",
      "RECLAIMABLE is Docker's own estimate; shared layers can make the real gain smaller. Nothing is deleted.",
      "RECLAIMABLE ជាការប៉ាន់ស្មានរបស់ Docker៖ layer ដែលចែករំលែកអាចធ្វើឲ្យការទទួលបានពិតតូចជាង។ គ្មានអ្វីត្រូវបានលុបទេ។",
    ),
    s: [
      {
        input:
          "TYPE            TOTAL     ACTIVE    SIZE      RECLAIMABLE\nImages          12        4         3.2GB     2.1GB (65%)\nContainers      6         2         120MB     80MB (66%)\nLocal Volumes   9         3         5.5GB     1.5GB (27%)\nBuild Cache     85        0         2.4GB     2.4GB",
      },
      {
        input:
          "TYPE            TOTAL     ACTIVE    SIZE      RECLAIMABLE\nImages          1         1         140MB     0B (0%)\nContainers      1         1         0B        0B\nLocal Volumes   0         0         0B        0B\nBuild Cache     0         0         0B        0B",
      },
    ],
    rel: ["docker-disk-space-recovery-calculator", "docker-cleanup-preview-tool", "docker-disk-usage-calculator"],
    refs: ["prune", ...VOL_REFS],
    run: (_o, text) => {
      const rows = parseDf(text);
      const total = rows.reduce((a, r) => a + r.sizeBytes, 0);
      const rec = rows.reduce((a, r) => a + r.reclaimableBytes, 0);
      return {
        totalSize: fmtBytes(total, 1000),
        reclaimableEstimate: fmtBytes(rec, 1000),
        reclaimableOfTotalPercent: pct(rec, total),
        byType: rows.map((r) => ({
          type: r.type,
          total: r.total,
          active: r.active,
          size: fmtBytes(r.sizeBytes, 1000),
          shareOfTotalPercent: pct(r.sizeBytes, total),
          reclaimable: fmtBytes(r.reclaimableBytes, 1000),
          reclaimablePercent: r.reclaimablePct ?? pct(r.reclaimableBytes, r.sizeBytes),
        })),
        biggest: rows.length ? [...rows].sort((a, b) => b.sizeBytes - a.sizeBytes)[0].type : "",
      };
    },
  }),

  "docker-disk-usage-calculator": mk({
    kh: "កម្មវិធីគណនាការប្រើប្រាស់ disk របស់ Docker",
    ov: [
      "Adds up sizes from 'name size' lines or from the SIZE column of docker images, in both decimal (GB) and binary (GiB) units, with an optional share of your disk.",
      "បូកទំហំពីបន្ទាត់ 'name size' ឬជួរឈរ SIZE នៃ docker images ជាឯកតាទសភាគ (GB) និងគោលពីរ (GiB) ជាមួយចំណែកនៃ disk ជាជម្រើស។",
    ],
    use: ["Use it to total a hand-picked list of images or volumes.", "ប្រើវាដើម្បីបូកបញ្ជីរូបភាព ឬ volume ដែលជ្រើសដោយដៃ។"],
    lim: lim(
      "ana",
      "Shared layers are counted once per image here, so the total can be larger than the real disk use of the images.",
      "layer ដែលចែករំលែកត្រូវបានរាប់ម្តងក្នុងមួយរូបភាពនៅទីនេះ ដូច្នេះសរុបអាចធំជាងការប្រើ disk ពិតរបស់រូបភាព។",
    ),
    opts: [nu("diskGb", 0, 0, 1000000, "Disk size in GB to compute the share (0 = skip).", "ទំហំ disk ជា GB ដើម្បីគណនាចំណែក (0 = រំលង)។")],
    s: [
      { input: "postgres 431MB\nredis 117MB\nmyapp 1.2GB" },
      {
        input:
          "REPOSITORY   TAG      IMAGE ID       CREATED       SIZE\nnginx        1.27     abc123def456   2 weeks ago   192MB\nalpine       3.20     fedcba654321   3 weeks ago   7.8MB",
        diskGb: 100,
      },
    ],
    rel: ["docker-storage-usage-analyzer", "docker-storage-capacity-calculator", "docker-disk-space-recovery-calculator"],
    refs: VOL_REFS,
    run: (o, text) => {
      const items: { name: string; bytes: number }[] = [];
      if (/^\s*REPOSITORY\s+/i.test(text) || /^\s*IMAGE\s+/i.test(text)) {
        const t = parseTable(text);
        if (!hasColumn(t, "SIZE")) fail("bNoData", { what: "SIZE column" });
        for (const r of t.rows) {
          const b = parseBytes(cell(r, "SIZE"));
          if (b !== null) items.push({ name: `${cell(r, "REPOSITORY", "IMAGE")}:${cell(r, "TAG")}`, bytes: b });
        }
      } else
        for (const l of readLines(text, { keepComments: false }).slice(0, 5000)) {
          const m = /^(.*?)\s+([0-9.]+\s*[A-Za-z]*)$/.exec(l);
          const b = m ? parseBytes(m[2]) : null;
          if (!m || b === null) fail("bBadValue", { name: "line", detail: clip(l, 50) });
          items.push({ name: m[1], bytes: b });
        }
      if (items.length === 0) fail("bNoData", { what: "size" });
      const total = items.reduce((a, i) => a + i.bytes, 0);
      const disk = o.num("diskGb", 0, 0, 1_000_000) * 1e9;
      return {
        items: items.length,
        totalDecimal: fmtBytes(total, 1000),
        totalBinary: fmtBytes(total, 1024),
        bytes: Math.round(total),
        ...(disk > 0 ? { shareOfDiskPercent: pct(total, disk) } : {}),
        largest: [...items]
          .sort((a, b) => b.bytes - a.bytes)
          .slice(0, 10)
          .map((i) => ({ name: clip(i.name, 60), size: fmtBytes(i.bytes, 1000) })),
      };
    },
  }),

  "docker-storage-driver-inspector": mk({
    kh: "កម្មវិធីត្រួតពិនិត្យ storage driver របស់ Docker",
    ov: [
      "Reads docker info (text or JSON) and reports the storage driver, backing filesystem, d_type support and the data root, with advice on each.",
      "អាន docker info (អត្ថបទ ឬ JSON) ហើយរាយការណ៍ storage driver backing filesystem ការគាំទ្រ d_type និង data root ជាមួយដំបូន្មានលើនីមួយៗ។",
    ],
    use: [
      "Paste 'docker info' to confirm you run overlay2 on a supported filesystem before you plan disk or move the data root.",
      "បិទភ្ជាប់ 'docker info' ដើម្បីបញ្ជាក់ថាអ្នកដំណើរការ overlay2 លើ filesystem ដែលគាំទ្រ មុនគ្រោង disk ឬផ្លាស់ data root។",
    ],
    lim: lim(
      "ana",
      "Advice follows the Docker storage driver documentation; whether xfs has ftype=1 cannot be seen in docker info (run xfs_info).",
      "ដំបូន្មានតាមឯកសារ storage driver របស់ Docker៖ ថា xfs មាន ftype=1 ឬអត់មិនអាចមើលឃើញក្នុង docker info ទេ (ដំណើរការ xfs_info)។",
    ),
    s: [
      {
        input:
          "Server:\n Storage Driver: overlay2\n  Backing Filesystem: extfs\n  Supports d_type: true\n  Using metacopy: false\n  Native Overlay Diff: true\n Logging Driver: json-file\n Cgroup Driver: systemd\n Docker Root Dir: /var/lib/docker",
      },
      {
        input:
          '{"Driver":"vfs","DriverStatus":[["Backing Filesystem","xfs"],["Supports d_type","false"]],"DockerRootDir":"/mnt/data/docker"}',
      },
    ],
    rel: ["docker-storage-configuration-analyzer", "docker-daemon-configuration-analyzer", "docker-storage-usage-analyzer"],
    refs: ["volumes"],
    run: (_o, text) => {
      const kv: Record<string, string> = {};
      const t = text.trim();
      if (t.startsWith("{")) {
        const j = obj(parseJson(t));
        kv["Storage Driver"] = str(j.Driver);
        kv["Docker Root Dir"] = str(j.DockerRootDir);
        for (const p of arr(j.DriverStatus)) if (Array.isArray(p) && p.length >= 2) kv[str(p[0])] = str(p[1]);
      } else
        for (const l of text.split(/\r?\n/).slice(0, 5000)) {
          const m = /^\s*([A-Za-z][A-Za-z _/.-]*?):\s*(.*)$/.exec(l);
          if (m) kv[m[1].trim()] = m[2].trim();
        }
      const drv = kv["Storage Driver"] ?? "";
      if (!drv) fail("bNoData", { what: "Storage Driver" });
      const fs = kv["Backing Filesystem"] ?? "";
      const advice: string[] = [];
      if (drv === "overlay2") {
        advice.push("overlay2 is the recommended driver on current Linux kernels.");
        if (kv["Supports d_type"] === "false")
          advice.push(
            "ERROR: d_type is not supported: overlay2 can misbehave; recreate the filesystem with ftype=1 (xfs) or enable dir_index/d_type (ext4).",
          );
        if (fs && !/^(extfs|xfs)$/.test(fs))
          advice.push(`Backing filesystem ${fs} is not one of the supported ones for overlay2 (ext4, xfs).`);
        if (fs === "xfs") advice.push("xfs needs ftype=1: verify with 'xfs_info /var/lib/docker'.");
      } else if (drv === "vfs")
        advice.push("vfs makes a full copy per layer: very slow and disk hungry; use it only when nothing else works.");
      else if (drv === "devicemapper" || drv === "aufs")
        advice.push(`${drv} is deprecated and removed from current Docker Engine releases: migrate to overlay2.`);
      else if (/overlayfs|containerd/i.test(drv + (kv["driver-type"] ?? "")))
        advice.push(
          "The containerd image store (snapshotter) is in use; image and layer sizes are reported differently from the classic overlay2 graph driver.",
        );
      else if (drv === "btrfs" || drv === "zfs")
        advice.push(`${drv} needs the data root on a ${drv} filesystem and has its own snapshot semantics.`);
      const root = kv["Docker Root Dir"] ?? "";
      if (root === "/var/lib/docker")
        advice.push(
          "Data root is the default: make sure /var/lib/docker has its own large partition or move it with data-root in daemon.json.",
        );
      return {
        storageDriver: drv,
        backingFilesystem: fs || "(not shown)",
        supportsDType: kv["Supports d_type"] ?? "(not shown)",
        dockerRootDir: root || "(not shown)",
        loggingDriver: kv["Logging Driver"] ?? "(not shown)",
        advice,
      };
    },
  }),

  "docker-storage-configuration-analyzer": mk({
    kh: "កម្មវិធីវិភាគការកំណត់ storage របស់ Docker",
    ov: [
      "Checks the storage-related keys of daemon.json: data-root, storage-driver, storage-opts and log settings that fill the disk.",
      "ពិនិត្យ key ទាក់ទង storage នៃ daemon.json៖ data-root, storage-driver, storage-opts និងការកំណត់ log ដែលបំពេញ disk។",
    ],
    use: ["Paste daemon.json before changing the disk layout.", "បិទភ្ជាប់ daemon.json មុនផ្លាស់ប្តូរប្លង់ disk។"],
    lim: lim(
      "ana",
      "Only the storage keys are judged; use the daemon.json validator for the rest.",
      "វិនិច្ឆ័យតែ key storage ប៉ុណ្ណោះ ប្រើកម្មវិធីផ្ទៀងផ្ទាត់ daemon.json សម្រាប់ផ្សេងទៀត។",
    ),
    s: [
      { input: '{"data-root":"/mnt/docker","storage-driver":"overlay2","log-driver":"json-file"}' },
      { input: '{"storage-driver":"devicemapper","storage-opts":["dm.thinpooldev=/dev/mapper/pool","overlay2.size=20G"]}' },
    ],
    rel: ["docker-storage-driver-inspector", "docker-daemon-json-validator", "docker-log-rotation-configuration-generator"],
    refs: ["volumes", "logging"],
    run: (_o, text) => {
      const j = obj(parseJson(text));
      const f: string[] = [];
      const drv = str(j["storage-driver"]);
      const opts = arr(j["storage-opts"]).map((x) => str(x));
      if (!j["data-root"])
        f.push("info: data-root not set: data lives in /var/lib/docker (C:\\ProgramData\\docker on Windows containers).");
      else if (!String(j["data-root"]).startsWith("/") && !/^[A-Za-z]:/.test(String(j["data-root"])))
        f.push("error: data-root must be an absolute path.");
      if (drv === "devicemapper" || drv === "aufs") f.push(`warning: storage-driver ${drv} is removed in current Docker Engine releases.`);
      if (opts.some((x) => x.startsWith("overlay2.size")) && drv && drv !== "overlay2")
        f.push("error: overlay2.size is set but the storage-driver is not overlay2.");
      if (opts.some((x) => x.startsWith("overlay2.size"))) f.push("info: overlay2.size needs xfs with the pquota mount option.");
      if (opts.some((x) => x.startsWith("dm.")) && drv !== "devicemapper") f.push("error: dm.* options need storage-driver devicemapper.");
      const ld = str(j["log-driver"], "json-file");
      const lo = obj(j["log-opts"]);
      if (ld === "json-file" && !lo["max-size"])
        f.push("warning: json-file logs have no max-size: container logs can fill the disk (set log-opts max-size and max-file).");
      if (j["live-restore"] === undefined) f.push("info: live-restore is not set.");
      return {
        storageDriver: drv || "(default)",
        dataRoot: str(j["data-root"], "(default)"),
        findings: f.length ? f : ["ok: no storage problem found"],
      };
    },
  }),

  "docker-persistent-storage-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ទំហំផ្ទុកអចិន្ត្រៃយ៍",
    ov: [
      "Writes a Compose service with a named data volume at the right data path for common databases and services, with passwords taken from the environment instead of the file.",
      "សរសេរសេវា Compose ដែលមាន data volume មានឈ្មោះនៅផ្លូវទិន្នន័យត្រឹមត្រូវ សម្រាប់ database និងសេវាទូទៅ ជាមួយពាក្យសម្ងាត់ដែលយកពីបរិស្ថានជំនួសឯកសារ។",
    ],
    use: [
      "Use it to start a stateful service so that data survives 'docker compose down'.",
      "ប្រើវាដើម្បីចាប់ផ្តើមសេវាដែលមានស្ថានភាព ដើម្បីឲ្យទិន្នន័យនៅរស់ពី 'docker compose down'។",
    ],
    lim: lim(
      "gen",
      "Data paths follow the official images at the pinned tags shown; a different major version can move them. Passwords are references like ${VAR:?}: put real values in an untracked .env.",
      "ផ្លូវទិន្នន័យតាមរូបភាពផ្លូវការនៅ tag ដែលបានបង្ហាញ៖ កំណែធំផ្សេងអាចផ្លាស់វា។ ពាក្យសម្ងាត់ជាការយោងដូច ${VAR:?}៖ ដាក់តម្លៃពិតក្នុង .env ដែលមិនតាមដាន។",
    ),
    input: false,
    opts: [
      se("service", Object.keys(PRESETS), "postgres", "Service preset.", "ការកំណត់ជាមុនរបស់សេវា។"),
      tx("image", "", "Override the image (empty = preset).", "ជំនួសរូបភាព (ទទេ = ការកំណត់ជាមុន)។"),
      tx("volume", "", "Volume name (empty = <service>_data).", "ឈ្មោះ volume (ទទេ = <service>_data)។"),
      bo("backupLabel", true, "Add a backup label to the volume.", "បន្ថែម label បម្រុងទុកទៅ volume។"),
    ],
    s: [{ service: "postgres" }, { service: "mongo", volume: "mongo_store", backupLabel: false, image: "mongo:7.0" }],
    rel: [
      "docker-volume-configuration-generator",
      "docker-volume-backup-script-generator",
      "docker-volume-retention-configuration-generator",
    ],
    refs: VOL_REFS,
    run: (o) => {
      const key = o.choice("service", Object.keys(PRESETS) as [string, ...string[]], "postgres");
      const p = PRESETS[key];
      const img = plain("image", o.str("image", "") ?? "") || p.image;
      const vol = (o.str("volume", "") ?? "").trim() ? dockerName("volume", o.str("volume", "") ?? "") : `${key}_data`;
      const L = ["services:", `  ${key}:`, `    image: ${yq(img)}`, "    restart: unless-stopped"];
      const extra = p.extra ?? [];
      const envExtra = extra.filter((x) => x === "environment:" || x.startsWith("  "));
      if (p.env.length || envExtra.length) {
        L.push("    environment:");
        for (const e of p.env) L.push(`      ${e}: \${${e}:?set ${e} in .env}`);
        for (const e of envExtra.filter((x) => x.startsWith("  "))) L.push(`    ${e}`);
      }
      for (const e of extra.filter((x) => x !== "environment:" && !x.startsWith("  "))) L.push(`    ${e}`);
      L.push("    volumes:", `      - ${yq(vol)}:${p.path}`, "volumes:", `  ${yq(vol)}:`);
      if (o.bool("backupLabel", true)) L.push("    labels:", '      backup: "daily"');
      else L[L.length - 1] += " {}";
      return out(
        join(
          cmt(
            "Compose Specification (no top-level version: key).",
            "Create .env next to it with " + (p.env.length ? p.env.join(", ") : "your settings") + "; keep .env out of git.",
          ),
          L.join("\n"),
          p.note ? cmt("Note: " + p.note) : "",
          cmt("Check: docker compose config -q   (parses and validates the file)"),
        ),
        "compose.persistent.yaml",
        {},
        "text/yaml",
      );
    },
  }),

  "docker-volume-retention-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់រក្សាទុកបម្រុងទុកនៃ volume",
    ov: [
      "Writes a retention script for backup archives: keep the newest N files and optionally drop those older than D days. It lists what it would delete and only deletes when you switch dry-run off.",
      "សរសេរស្គ្រីបរក្សាទុកសម្រាប់ឯកសារបម្រុង៖ រក្សា N ឯកសារថ្មីបំផុត និងជាជម្រើសលុបឯកសារចាស់ជាង D ថ្ងៃ។ វារាយអ្វីដែលនឹងលុប ហើយលុបតែពេលអ្នកបិទ dry-run។",
    ],
    use: [
      "Use it with the backup script generator so backups do not fill the disk.",
      "ប្រើវាជាមួយកម្មវិធីបង្កើតស្គ្រីបបម្រុងទុក ដើម្បីកុំឲ្យការបម្រុងទុកបំពេញ disk។",
    ],
    lim: lim(
      "destroy",
      "Deleted backups cannot be recovered. The script defaults to dry-run; keep at least one backup on another machine.",
      "ការបម្រុងទុកដែលលុបមិនអាចយកមកវិញបានទេ។ ស្គ្រីបលំនាំដើមជា dry-run៖ រក្សាយ៉ាងហោចណាស់មួយការបម្រុងទុកលើម៉ាស៊ីនផ្សេង។",
    ),
    input: false,
    opts: [
      tx("dir", "backups", "Backup folder.", "ថតបម្រុងទុក។"),
      tx("pattern", "*.tar.gz", "File name pattern.", "គំរូឈ្មោះឯកសារ។"),
      nu("keep", 7, 1, 10000, "Newest files to keep.", "ឯកសារថ្មីបំផុតដែលត្រូវរក្សា។"),
      nu(
        "olderThanDays",
        0,
        0,
        36500,
        "Also delete files older than this many days (0 = off; the newest `keep` are always kept).",
        "ក៏លុបឯកសារចាស់ជាងថ្ងៃនេះផង (0 = បិទ៖ `keep` ថ្មីបំផុតតែងតែរក្សា)។",
      ),
      O.shell,
    ],
    s: [
      { dir: "backups", pattern: "*.tar.gz", keep: 7 },
      { dir: "volume-backups", pattern: "pgdata-*.tar.gz", keep: 14, olderThanDays: 30, shell: "powershell" },
    ],
    rel: ["docker-volume-backup-script-generator", "docker-scheduled-cleanup-generator", "docker-backup-verification-script-generator"],
    refs: VOL_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const dir = plain("dir", o.str("dir", "backups") ?? "");
      const pat = plain("pattern", o.str("pattern", "*.tar.gz") ?? "");
      if (!/^[A-Za-z0-9_./-]+$/.test(dir) || dir.includes("..") || dir === "/" || dir === ".")
        fail("bBadValue", { name: "dir", detail: "a specific folder without .." });
      if (!/^[A-Za-z0-9_.*?-]+$/.test(pat)) fail("bBadValue", { name: "pattern", detail: "letters, digits and * ? . _ -" });
      const keep = o.int("keep", 7, 1, 10000);
      const days = o.int("olderThanDays", 0, 0, 36500);
      const body =
        shell === "bash"
          ? [
              `DRY_RUN="\${DRY_RUN:-1}"   # 1 = only list; run with DRY_RUN=0 to delete`,
              `cd "${dir}"`,
              `# newest first; skip the ${keep} newest`,
              `ls -1t -- ${pat} 2>/dev/null | tail -n +${keep + 1} | while IFS= read -r f; do`,
              ...(days ? [`  [ -n "$(find "$f" -mtime +${days} -print)" ] || continue`] : []),
              `  if [ "$DRY_RUN" = "1" ]; then echo "would delete: $f"; else rm -- "$f"; echo "deleted: $f"; fi`,
              "done",
            ].join("\n")
          : [
              `$DryRun = if ($env:DRY_RUN -eq '0') { $false } else { $true }   # set $env:DRY_RUN='0' to delete`,
              `Get-ChildItem -Path '${dir}' -Filter '${pat}' -File | Sort-Object LastWriteTime -Descending | Select-Object -Skip ${keep} | ${days ? `Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-${days}) } | ` : ""}ForEach-Object {`,
              `  if ($DryRun) { "would delete: $($_.Name)" } else { Remove-Item -LiteralPath $_.FullName; "deleted: $($_.Name)" }`,
              "}",
            ].join("\n");
      return out(
        join(
          head(shell, "Backup retention", "Linux, macOS, Windows"),
          warn2(),
          body,
          cmt("Schedule it: cron (0 3 * * *), a systemd timer, or Windows Task Scheduler; see the scheduled cleanup generator."),
        ),
        "backup-retention.sh",
      );
    },
  }),

  "docker-storage-capacity-planner": mk({
    kh: "កម្មវិធីគ្រោងសមត្ថភាពទំហំផ្ទុករបស់ Docker",
    ov: [
      "Plans disk for a data volume from its current size, growth, number of replicas, kept backups and headroom, and says when a given disk fills.",
      "គ្រោង disk សម្រាប់ data volume ពីទំហំបច្ចុប្បន្ន កំណើន ចំនួនច្បាប់ចម្លង ការបម្រុងទុកដែលរក្សា និងកន្លែងទំនេរ ហើយប្រាប់ពេល disk ដែលផ្តល់ពេញ។",
    ],
    use: ["Use it before buying disk or choosing a retention policy.", "ប្រើវាមុនទិញ disk ឬជ្រើសគោលនយោបាយរក្សាទុក។"],
    lim: lim(
      "ana",
      "A straight-line projection from the numbers you type; real growth is rarely linear. Nothing is measured.",
      "ការព្យាករណ៍ត្រង់ពីលេខដែលអ្នកវាយ៖ កំណើនពិតកម្រត្រង់ណាស់។ គ្មានអ្វីត្រូវបានវាស់ទេ។",
    ),
    input: false,
    opts: [
      nu("currentGb", 20, 0, 1000000, "Current data size (GB).", "ទំហំទិន្នន័យបច្ចុប្បន្ន (GB)។"),
      nu("growthGbPerDay", 0.5, 0, 100000, "Growth per day (GB).", "កំណើនក្នុងមួយថ្ងៃ (GB)។"),
      nu("planDays", 365, 1, 3650, "Planning horizon (days).", "ចន្លោះពេលគ្រោង (ថ្ងៃ)។"),
      nu("replicas", 1, 1, 100, "Copies of the data (replicas).", "ច្បាប់ចម្លងទិន្នន័យ។"),
      nu("backups", 7, 0, 1000, "Backups kept.", "ការបម្រុងទុកដែលរក្សា។"),
      nu("compression", 0.5, 0.05, 1, "Backup size as a fraction of data (0.5 = half).", "ទំហំបម្រុងទុកជាប្រភាគនៃទិន្នន័យ (0.5 = ពាក់កណ្តាល)។"),
      nu("headroomPercent", 20, 0, 500, "Free space to keep (percent).", "កន្លែងទំនេរដែលត្រូវរក្សា (ភាគរយ)។"),
      nu("diskGb", 500, 0, 10000000, "Your disk size (GB, 0 = skip).", "ទំហំ disk របស់អ្នក (GB, 0 = រំលង)។"),
    ],
    s: [
      { currentGb: 20, growthGbPerDay: 0.5, planDays: 365 },
      { currentGb: 200, growthGbPerDay: 2, planDays: 180, replicas: 2, backups: 14, compression: 0.4, headroomPercent: 30, diskGb: 1000 },
    ],
    rel: ["docker-storage-capacity-calculator", "docker-disk-usage-calculator", "docker-volume-retention-configuration-generator"],
    refs: VOL_REFS,
    run: (o) => {
      const cur = o.num("currentGb", 20, 0, 1e6);
      const g = o.num("growthGbPerDay", 0.5, 0, 1e5);
      const days = o.int("planDays", 365, 1, 3650);
      const rep = o.int("replicas", 1, 1, 100);
      const bk = o.int("backups", 7, 0, 1000);
      const comp = o.num("compression", 0.5, 0.05, 1);
      const head2 = o.num("headroomPercent", 20, 0, 500);
      const disk = o.num("diskGb", 500, 0, 1e7);
      const end = cur + g * days;
      const data = end * rep;
      const backups = end * comp * bk;
      const need = (data + backups) * (1 + head2 / 100);
      const perDayAll = g * rep + g * comp * bk;
      const free = disk - (cur * rep + cur * comp * bk) * (1 + head2 / 100);
      return {
        dataAtEndGb: round(end),
        replicasGb: round(data),
        backupsGb: round(backups),
        requiredWithHeadroomGb: round(need),
        ...(disk > 0
          ? {
              diskGb: disk,
              fitsAtEnd: need <= disk,
              daysUntilFull: perDayAll > 0 ? Math.max(0, Math.floor(free / perDayAll)) : "never at this growth",
            }
          : {}),
      };
    },
  }),
};

function warn2(): string {
  return "# WARNING: this deletes backup files. DRY_RUN defaults to 1 (list only).";
}
