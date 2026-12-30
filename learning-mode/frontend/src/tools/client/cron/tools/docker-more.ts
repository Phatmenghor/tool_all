/* Cron Tools, Docker Cron Tools part 2: backups, log rotation, pruning (dry-run first), verification, environment and logging configuration, permission analyzer, troubleshooting. */
import {
  cronKh,
  destructiveWarning,
  line,
  maskSecrets,
  mk,
  out,
  se,
  ta,
  tx,
  bo,
  shq,
  textOf,
  SECRET_NAME,
  type CronTool,
} from "../core/b-kit";
import { DLIM, DOCKER_REFS, O2, dname, hostTool, imageRef } from "../core/b-docker";
import { troubleReport, analyzeText, type Rule } from "../core/b-trouble";
import { vixieSchedule } from "../core/b-sched";
import { fail } from "../core/errors";

const names = (o: import("../core/b-kit").Opts, key: string, def: string, check: (s: string) => boolean): string[] => {
  const l = (o.str(key, def, false, null, 20_000) ?? def)
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  if (l.length === 0 || l.length > 200) fail(l.length === 0 ? "emptyInput" : "tooManyLines", { name: key, max: 200 });
  for (const x of l) if (!check(x)) fail("bBadName", { name: key });
  return l;
};
const okName = (s: string) => /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(s);
const okImage = (s: string) => /^[A-Za-z0-9][A-Za-z0-9._\-/:@]{0,255}$/.test(s) && !s.includes("..");
const okDir = (s: string) => /^\/[A-Za-z0-9._/-]*$/.test(s) && !s.includes("..");
const destOpt = tx("dest", "/var/backups/docker", "Directory that receives the backups.", "ថតដែលទទួលការបម្រុងទុក។");
const dest = (o: import("../core/b-kit").Opts): string => {
  const d = line(o, "dest", "/var/backups/docker", true);
  if (!okDir(d)) fail("bBadDir", { value: d.slice(0, 60) });
  return d;
};
const pruneBlock = (pattern: string, days: number): string[] => [
  `log "files older than ${days} days:"`,
  `find "$DEST" -maxdepth 1 -type f -name ${shq(pattern)} -mtime +${days} -print`,
  `if [ "\${PRUNE:-0}" = "1" ]; then find "$DEST" -maxdepth 1 -type f -name ${shq(pattern)} -mtime +${days} -delete; log "old backups removed"; fi`,
];

const imageBackup = hostTool({
  slug: "docker-scheduled-image-backup-generator",
  file: "docker-image-backup",
  desc: "Scheduled docker save of images. Old files are only listed unless PRUNE=1.",
  kh: "កម្មវិធីបង្កើតការបម្រុងទុករូបភាព Docker តាមកាលវិភាគ",
  subj: ["a script that saves images with docker save and keeps N days", "ស្គ្រីបដែលរក្សាទុករូបភាពដោយ docker save ហើយរក្សា N ថ្ងៃ"],
  noContainer: true,
  extra: [ta("images", "Images to save, one per line.", "រូបភាពដែលត្រូវរក្សាទុក មួយក្នុងមួយបន្ទាត់។", "nginx:1.27-alpine\nredis:7"), destOpt, O2.keep],
  samples: [{}, { images: "myapp:2.1", dest: "/srv/backup/images", keepDays: 30, schedule: "0 1 * * 0" }],
  rel: ["docker-scheduled-volume-backup-generator", "docker-scheduled-image-prune-generator", "docker-scheduled-database-backup-generator"],
  body: (o) => {
    const imgs = names(o, "images", "nginx:1.27-alpine", okImage);
    return [
      `DEST=${shq(dest(o))}`,
      `mkdir -p -- "$DEST"`,
      `STAMP="$(date +%Y%m%d-%H%M%S)"`,
      `for IMG in ${imgs.map(shq).join(" ")}; do`,
      `  SAFE="$(printf '%s' "$IMG" | tr '/:@' '___')"`,
      `  OUT="$DEST/image-$SAFE-$STAMP.tar.gz"`,
      `  docker save "$IMG" | gzip > "$OUT.part"`,
      `  gzip -t "$OUT.part" && mv -- "$OUT.part" "$OUT" && log "saved $IMG -> $OUT"`,
      `done`,
      ...pruneBlock("image-*.tar.gz", o.int("keepDays", 7, 1, 3650)),
    ];
  },
});

const volumeBackup = hostTool({
  slug: "docker-scheduled-volume-backup-generator",
  file: "docker-volume-backup",
  desc: "Scheduled tar backup of named volumes through a throw-away container. Old files are only listed unless PRUNE=1.",
  kh: "កម្មវិធីបង្កើតការបម្រុងទុក Volume របស់ Docker តាមកាលវិភាគ",
  subj: [
    "a script that archives named volumes read-only with a temporary container",
    "ស្គ្រីបដែលរក្សាទុក volume ដែលមានឈ្មោះជា tar ដោយអានតែប៉ុណ្ណោះតាមរយៈ container បណ្តោះអាសន្ន",
  ],
  noContainer: true,
  extra: [
    ta("volumes", "Volume names, one per line.", "ឈ្មោះ volume មួយក្នុងមួយបន្ទាត់។", "app_data\nuploads"),
    destOpt,
    O2.keep,
    tx(
      "stop",
      "",
      "Container to stop during the copy so files are consistent (empty = no stop). It is started again even when the copy fails.",
      "container ដែលត្រូវបញ្ឈប់ពេលចម្លងដើម្បីឲ្យឯកសារស៊ីសង្វាក់ (ទទេ = មិនបញ្ឈប់)។ វាត្រូវបានចាប់ផ្តើមម្តងទៀតទោះចម្លងបរាជ័យ។",
    ),
  ],
  samples: [{}, { volumes: "pgdata", stop: "db", dest: "/srv/backup/vol", keepDays: 14 }],
  rel: ["docker-scheduled-database-backup-generator", "docker-scheduled-image-backup-generator", "docker-cron-permission-analyzer"],
  body: (o) => {
    const vols = names(o, "volumes", "app_data", okName);
    const stop = line(o, "stop", "");
    if (stop && !okName(stop)) fail("bBadName", { name: "stop" });
    return [
      `DEST=${shq(dest(o))}`,
      `mkdir -p -- "$DEST"`,
      `STAMP="$(date +%Y%m%d-%H%M%S)"`,
      ...(stop ? [`STOP=${shq(stop)}`, `docker stop -- "$STOP"`, `trap 'docker start -- "$STOP" > /dev/null' EXIT`] : []),
      `for VOL in ${vols.map(shq).join(" ")}; do`,
      `  docker volume inspect -- "$VOL" > /dev/null`,
      `  docker run --rm -v "$VOL":/data:ro -v "$DEST":/backup alpine:3.20 tar czf "/backup/volume-$VOL-$STAMP.tar.gz.part" -C /data .`,
      `  mv -- "$DEST/volume-$VOL-$STAMP.tar.gz.part" "$DEST/volume-$VOL-$STAMP.tar.gz"`,
      `  log "archived $VOL"`,
      `done`,
      ...pruneBlock("volume-*.tar.gz", o.int("keepDays", 7, 1, 3650)),
    ];
  },
});

const ENGINES = ["postgres", "mysql", "mariadb", "mongodb"] as const;
const dbBackup = hostTool({
  slug: "docker-scheduled-database-backup-generator",
  file: "docker-db-backup",
  desc: "Scheduled dump of a database that runs in a container. The password is read from a protected env file, never written here.",
  kh: "កម្មវិធីបង្កើតការបម្រុងទុកមូលដ្ឋានទិន្នន័យ Docker តាមកាលវិភាគ",
  subj: [
    "a script that dumps a containerized PostgreSQL, MySQL, MariaDB or MongoDB database",
    "ស្គ្រីបដែលបោះចោលមូលដ្ឋានទិន្នន័យ PostgreSQL, MySQL, MariaDB ឬ MongoDB ក្នុង container",
  ],
  extra: [
    se("engine", [...ENGINES], "postgres", "Database engine in the container.", "ម៉ាស៊ីនមូលដ្ឋានទិន្នន័យក្នុង container។"),
    tx("database", "app", "Database name.", "ឈ្មោះមូលដ្ឋានទិន្នន័យ។"),
    tx("dbUser", "app", "Database user.", "អ្នកប្រើមូលដ្ឋានទិន្នន័យ។"),
    tx(
      "envFile",
      "/etc/docker-backup.env",
      "File (mode 600, owner = the cron user) that defines the password variable: PGPASSWORD, MYSQL_PWD or MONGO_PASSWORD.",
      "ឯកសារ (mode 600) ដែលកំណត់អថេរពាក្យសម្ងាត់៖ PGPASSWORD, MYSQL_PWD ឬ MONGO_PASSWORD។",
    ),
    destOpt,
    O2.keep,
  ],
  samples: [
    { container: "db" },
    { container: "mysql", engine: "mysql", database: "shop", dbUser: "backup", envFile: "/root/.backup.env", keepDays: 14 },
  ],
  rel: [
    "docker-scheduled-volume-backup-generator",
    "docker-scheduled-image-backup-generator",
    "database-scheduled-backup-verification-generator",
  ],
  body: (o, c) => {
    const e = o.choice("engine", [...ENGINES], "postgres");
    const db = line(o, "database", "app");
    const u = line(o, "dbUser", "app");
    if (!okName(db) || !okName(u)) fail("bBadName", { name: "database" });
    const env = line(o, "envFile", "/etc/docker-backup.env");
    if (!okDir(env)) fail("bBadDir", { value: env.slice(0, 60) });
    const dump =
      e === "postgres"
        ? `docker exec -e PGPASSWORD "$NAME" pg_dump -U ${shq(u)} --no-owner ${shq(db)}`
        : e === "mongodb"
          ? `docker exec -e MONGO_PASSWORD "$NAME" sh -c 'mongodump --archive --db ${db.replace(/'/g, "")} -u ${u.replace(/'/g, "")} -p "$MONGO_PASSWORD" --authenticationDatabase admin'`
          : `docker exec -e MYSQL_PWD "$NAME" ${e === "mariadb" ? "mariadb-dump" : "mysqldump"} -u ${shq(u)} --single-transaction --routines ${shq(db)}`;
    return [
      `NAME=${shq(c)}`,
      `DEST=${shq(dest(o))}`,
      `ENVFILE=${shq(env)}`,
      `[ -r "$ENVFILE" ] || { log "cannot read $ENVFILE"; exit 1; }`,
      `[ "$(stat -c %a -- "$ENVFILE")" = "600" ] || { log "$ENVFILE must have mode 600"; exit 1; }`,
      `set -a; . "$ENVFILE"; set +a`,
      `mkdir -p -- "$DEST"`,
      `OUT="$DEST/${e}-${db}-$(date +%Y%m%d-%H%M%S).${e === "mongodb" ? "archive" : "sql"}.gz"`,
      `${dump} | gzip > "$OUT.part"`,
      `gzip -t "$OUT.part" && [ -s "$OUT.part" ] && mv -- "$OUT.part" "$OUT" && log "dump written: $OUT"`,
      ...pruneBlock(`${e}-*.gz`, o.int("keepDays", 7, 1, 3650)),
    ];
  },
});

const logRotation = mk({
  kh: "កម្មវិធីបង្កើតការបង្វិលកំណត់ហេតុ Docker តាមកាលវិភាគ",
  subj: [
    "daemon.json log limits and a logrotate file for container logs",
    "ដែនកំណត់កំណត់ហេតុ daemon.json និងឯកសារ logrotate សម្រាប់កំណត់ហេតុ container",
  ],
  lim: lim2(
    "daemon.json log-opts apply only to containers created after the Docker daemon restarts. The logrotate option uses copytruncate, which can lose a few lines during rotation; prefer max-size and max-file when you can.",
  ),
  opts: [
    tx("maxSize", "10m", "json-file max-size.", "max-size របស់ json-file។"),
    tx("maxFile", "5", "json-file max-file.", "max-file របស់ json-file។"),
    bo("compress", true, "Compress rotated files (json-file option).", "បង្ហាប់ឯកសារដែលបានបង្វិល (ជម្រើស json-file)។"),
    nuDays(),
  ],
  s: [{}, { maxSize: "50m", maxFile: "3", compress: false, keepDays: 14 }],
  rel: ["docker-cron-logging-configuration-generator", "docker-compose-cron-service-generator", "docker-scheduled-cache-cleanup-generator"],
  refs: DOCKER_REFS,
  run: (o) => {
    const size = line(o, "maxSize", "10m");
    const files = line(o, "maxFile", "5");
    if (!/^\d+[kmg]$/i.test(size) || !/^\d{1,3}$/.test(files)) fail("bBadName", { name: "maxSize" });
    return out(
      `# 1. /etc/docker/daemon.json (merge with your existing settings), then: sudo systemctl restart docker
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "${size.toLowerCase()}", "max-file": "${files}", "compress": "${o.bool("compress", true)}" }
}

# 2. alternative for existing containers: /etc/logrotate.d/docker-containers
/var/lib/docker/containers/*/*.log {
  daily
  rotate ${o.int("keepDays", 7, 1, 3650)}
  missingok
  notifempty
  compress
  delaycompress
  copytruncate
}
# Test without changing anything: sudo logrotate -d /etc/logrotate.d/docker-containers
# logrotate runs from cron.daily or a systemd timer, so no extra crontab line is needed.
`,
      "docker-log-rotation.txt",
    );
  },
});
function lim2(extra: string): import("../core/b-kit").Pair {
  return [`${DLIM[0]} ${extra}`, `${DLIM[1]} ${extra}`];
}
function nuDays() {
  return O2.keep;
}

const until = tx(
  "until",
  "168h",
  "Only objects older than this (a duration such as 24h, 168h, 720h).",
  "តែវត្ថុដែលចាស់ជាងនេះ (រយៈពេលដូចជា 24h, 168h, 720h)។",
);
const okUntil = (v: string) => /^\d{1,5}h$/.test(v) || /^\d{1,5}m$/.test(v);
const pruneTool = (
  kind: "image" | "container" | "builder",
  kh: string,
  subj: [string, string],
  list: string,
  prune: string,
  rel: string[],
) =>
  hostTool({
    slug: `docker-scheduled-${kind}-prune-generator`,
    file: `docker-${kind}-prune`,
    desc: `Scheduled docker ${kind} prune. ${kind === "container" ? "Removes stopped containers." : kind === "image" ? "Removes unused images." : "Removes build cache."}`,
    kh,
    subj,
    noContainer: true,
    extra: [
      until,
      O2.confirm,
      ...(kind === "image"
        ? [
            bo(
              "all",
              false,
              "Also remove images that are not used by any container (-a), not only untagged ones. Needs confirm.",
              "លុបរូបភាពដែលមិនត្រូវបានប្រើដោយ container ណាមួយ (-a) មិនមែនត្រឹមរូបភាពគ្មាន tag ប៉ុណ្ណោះ។ ត្រូវការ confirm។",
            ),
          ]
        : []),
    ],
    samples: [
      { schedule: "0 4 * * 0" },
      { until: "720h", confirm: true, schedule: "30 3 1 * *", ...(kind === "image" ? { all: true } : {}) },
    ],
    rel,
    body: (o) => {
      const u = line(o, "until", "168h");
      if (!okUntil(u)) fail("bBadName", { name: "until" });
      const c = o.bool("confirm", false);
      const a = kind === "image" && o.bool("all", false) ? " -a" : "";
      const cmd = `${prune}${a} -f --filter "until=${u}"`;
      return [
        destructiveWarning(`removes Docker ${kind === "builder" ? "build cache" : `${kind}s`}`),
        cronKh()
          ? "# សាកល្បងបង្ហាញអ្វីដែលមានបច្ចុប្បន្ន (ពាក្យបញ្ជាទាំងនេះមិនលុបអ្វីឡើយ)"
          : `# Dry run: what exists now (nothing is removed by these commands)`,
        list,
        `docker system df`,
        `log "listing done"`,
        `# Removal (${c ? "ACTIVE because you ticked confirm" : "commented out: tick confirm after you checked the list above"}); only objects older than ${u}:`,
        `${c ? "" : "# "}${cmd}`,
      ];
    },
  });

const imagePrune = pruneTool(
  "image",
  "កម្មវិធីបង្កើតការសម្អាតរូបភាព Docker តាមកាលវិភាគ",
  [
    "a script that lists, then (only with confirm) prunes unused Docker images older than N hours",
    "ស្គ្រីបដែលរាយ រួចសម្អាត (តែជាមួយ confirm) រូបភាព Docker ដែលមិនប្រើដែលចាស់ជាង N ម៉ោង",
  ],
  "docker image ls --filter dangling=true",
  "docker image prune",
  ["docker-scheduled-container-prune-generator", "docker-scheduled-cache-cleanup-generator", "docker-scheduled-image-backup-generator"],
);
const containerPrune = pruneTool(
  "container",
  "កម្មវិធីបង្កើតការសម្អាត Container Docker តាមកាលវិភាគ",
  [
    "a script that lists, then (only with confirm) prunes stopped containers older than N hours",
    "ស្គ្រីបដែលរាយ រួចសម្អាត (តែជាមួយ confirm) container ដែលឈប់ដែលចាស់ជាង N ម៉ោង",
  ],
  "docker ps -a --filter status=exited --filter status=created",
  "docker container prune",
  ["docker-scheduled-image-prune-generator", "docker-scheduled-cache-cleanup-generator", "docker-scheduled-container-start-generator"],
);
const cacheCleanup = pruneTool(
  "builder",
  "កម្មវិធីបង្កើតការសម្អាតឃ្លាំងសម្ងាត់ Docker តាមកាលវិភាគ",
  [
    "a script that shows disk use, then (only with confirm) prunes the Docker build cache older than N hours",
    "ស្គ្រីបដែលបង្ហាញការប្រើថាស រួចសម្អាត (តែជាមួយ confirm) ឃ្លាំងសម្ងាត់បង្កើត Docker ដែលចាស់ជាង N ម៉ោង",
  ],
  "docker buildx du 2>/dev/null || docker system df -v",
  "docker builder prune",
  ["docker-scheduled-image-prune-generator", "docker-scheduled-container-prune-generator", "docker-scheduled-log-rotation-generator"],
);

const verify = hostTool({
  slug: "docker-scheduled-service-verification-generator",
  file: "docker-verify",
  desc: "Scheduled check that containers run and URLs answer. Exits non-zero when something is wrong.",
  kh: "កម្មវិធីបង្កើតការផ្ទៀងផ្ទាត់សេវា Docker តាមកាលវិភាគ",
  subj: ["a script that checks containers are running and URLs answer", "ស្គ្រីបដែលពិនិត្យថា container កំពុងរត់ និង URL ឆ្លើយតប"],
  noContainer: true,
  extra: [
    ta("containers", "Container names, one per line.", "ឈ្មោះ container មួយក្នុងមួយបន្ទាត់។", "web\ndb"),
    ta(
      "urls",
      "URLs that must answer with a 2xx status, one per line (no credentials in the URL).",
      "URL ដែលត្រូវតែឆ្លើយតបដោយស្ថានភាព 2xx មួយក្នុងមួយបន្ទាត់ (គ្មានព័ត៌មានសម្ងាត់ក្នុង URL)។",
      "http://localhost:8080/health",
    ),
  ],
  samples: [{}, { containers: "api", urls: "https://example.com/health\nhttp://127.0.0.1:9000/ready", schedule: "*/1 * * * *" }],
  rel: [
    "docker-scheduled-container-health-check-generator",
    "docker-cron-troubleshooting-tool",
    "docker-scheduled-container-restart-generator",
  ],
  body: (o) => {
    const cs = names(o, "containers", "web", okName);
    const urls = (o.str("urls", "", false, null, 20_000) ?? "")
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    for (const u of urls) {
      if (!/^https?:\/\/[^\s'"`$\\]+$/i.test(u)) fail("bBadUrl", { value: u.slice(0, 60) });
      if (/^https?:\/\/[^/]*@/i.test(u)) fail("bUrlCredentials");
    }
    return [
      `FAIL=0`,
      `for C in ${cs.map(shq).join(" ")}; do`,
      `  S="$(docker inspect -f '{{.State.Status}}' -- "$C" 2>/dev/null || echo missing)"`,
      `  if [ "$S" != "running" ]; then log "FAIL container $C is $S"; FAIL=1; else log "ok   container $C"; fi`,
      `done`,
      ...(urls.length
        ? [
            `for U in ${urls.map(shq).join(" ")}; do`,
            `  if curl -fsS --max-time 10 -o /dev/null -- "$U"; then log "ok   $U"; else log "FAIL $U"; FAIL=1; fi`,
            `done`,
          ]
        : []),
      `exit "$FAIL"`,
    ];
  },
});

const envConfig = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់បរិស្ថាន Docker Cron",
  subj: [
    "the crontab header and env file a host cron job needs to call docker correctly",
    "ក្បាល crontab និងឯកសារ env ដែលការងារ cron របស់ម៉ាស៊ីនត្រូវការដើម្បីហៅ docker ឲ្យត្រឹមត្រូវ",
  ],
  sensitive: true,
  lim: lim2(
    "Secret-looking variables are written as placeholders; keep real secrets in a root-owned file with mode 600 and read it in the script.",
  ),
  opts: [
    tx(
      "dockerHost",
      "",
      "DOCKER_HOST, for example unix:///var/run/docker.sock or a rootless socket (empty = default).",
      "DOCKER_HOST ឧទាហរណ៍ unix:///var/run/docker.sock ឬ socket rootless (ទទេ = លំនាំដើម)។",
    ),
    tx("composeProject", "", "COMPOSE_PROJECT_NAME (empty = not set).", "COMPOSE_PROJECT_NAME (ទទេ = មិនកំណត់)។"),
    tx(
      "home",
      "/root",
      "HOME of the cron user (docker reads ~/.docker/config.json).",
      "HOME របស់អ្នកប្រើ cron (docker អាន ~/.docker/config.json)។",
    ),
    ta("vars", "Extra variables, one NAME=value per line (no secrets).", "អថេរបន្ថែម មួយ NAME=value ក្នុងមួយបន្ទាត់ (គ្មានអាថ៌កំបាំង)។", "TZ=UTC"),
  ],
  s: [
    {},
    {
      dockerHost: "unix:///run/user/1000/docker.sock",
      composeProject: "shop",
      home: "/home/deploy",
      vars: "TZ=Asia/Phnom_Penh\nDB_PASSWORD=hunter2",
    },
  ],
  rel: ["docker-cron-permission-analyzer", "docker-cron-troubleshooting-tool", "docker-cron-logging-configuration-generator"],
  refs: DOCKER_REFS,
  run: (o) => {
    const rows = ["SHELL=/bin/bash", "PATH=/usr/local/bin:/usr/bin:/bin", `HOME=${line(o, "home", "/root")}`];
    const dh = line(o, "dockerHost", "");
    if (dh) {
      if (!/^(unix|tcp|ssh):\/\/[^\s'"`$\\]+$/.test(dh) || /\/\/[^/]*:[^/]*@/.test(dh)) fail("bBadUrl", { value: dh.slice(0, 60) });
      rows.push(`DOCKER_HOST=${dh}`);
    }
    const cp = line(o, "composeProject", "");
    if (cp) rows.push(`COMPOSE_PROJECT_NAME=${dname(o, "composeProject", cp)}`);
    const warnings: string[] = [];
    for (const l of (o.str("vars", "", false, null, 20_000) ?? "")
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean)) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(l);
      if (!m) fail("bBadAssignment", { line: l.slice(0, 40) });
      if (SECRET_NAME.test(m[1]) || maskSecrets(m[2]) !== m[2]) {
        rows.push(`# ${m[1]} is a secret: load it from a file with mode 600 inside the script (set -a; . /etc/app.env; set +a)`);
        warnings.push(m[1]);
      } else rows.push(`${m[1]}=${m[2]}`);
    }
    return out(
      `# Put these lines at the top of the crontab that runs docker commands.\n# cron does not read ~/.profile, so docker and docker compose see only what is set here.\n${rows.join("\n")}\n\n# The cron user must be able to use the Docker socket: member of the docker group (root-equivalent) or rootless Docker.\n`,
      "docker-cron-env.txt",
      { secretsMasked: warnings.length },
    );
  },
});

const loggingConfig = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់កំណត់ហេតុ Docker Cron",
  subj: ["logging configuration for a Compose service and for the cron job output", "ការកំណត់កំណត់ហេតុសម្រាប់សេវា Compose និងលទ្ធផលការងារ cron"],
  lim: DLIM,
  opts: [
    se("driver", ["json-file", "local", "journald", "syslog"], "json-file", "Docker logging driver.", "កម្មវិធីបញ្ជាកំណត់ហេតុ Docker។"),
    tx("maxSize", "10m", "max-size (json-file and local).", "max-size (json-file និង local)។"),
    tx("maxFile", "3", "max-file.", "max-file។"),
    tx("service", "cron", "Compose service name.", "ឈ្មោះសេវា Compose។"),
  ],
  s: [{}, { driver: "journald", service: "scheduler" }],
  rel: ["docker-scheduled-log-rotation-generator", "docker-compose-cron-service-generator", "docker-cron-troubleshooting-tool"],
  refs: DOCKER_REFS,
  run: (o) => {
    const d = o.choice("driver", ["json-file", "local", "journald", "syslog"], "json-file");
    const sv = dname(o, "service", "cron");
    const size = line(o, "maxSize", "10m");
    const files = line(o, "maxFile", "3");
    if (!/^\d+[kmg]$/i.test(size) || !/^\d{1,3}$/.test(files)) fail("bBadName", { name: "maxSize" });
    const opts =
      d === "json-file" || d === "local"
        ? `\n      options:\n        max-size: "${size.toLowerCase()}"\n        max-file: "${files}"`
        : d === "syslog"
          ? `\n      options:\n        tag: "${sv}"`
          : "";
    return out(
      `services:
  ${sv}:
    logging:
      driver: ${d}${opts}
# Inside the container, send job output to the container log (PID 1) so docker logs shows it:
#   * * * * * /app/job.sh >> /proc/1/fd/1 2>> /proc/1/fd/2
# supercronic already logs to stdout. Read it with: docker logs --since 1h ${sv}
`,
      "logging.yaml",
    );
  },
});

// ------------------------------------------------------------------------------------------------- analyzer / troubleshooting
const PERM_RULES: Rule[] = [
  {
    id: "sock-rw",
    re: /\/var\/run\/docker\.sock:\/var\/run\/docker\.sock(?!:ro)\s*$|\/var\/run\/docker\.sock:\/var\/run\/docker\.sock:rw/,
    cause: "The Docker socket is mounted read-write: anything in the container controls the host (root-equivalent).",
    fix: "Avoid it, or use a socket proxy limited to the calls the job needs.",
  },
  {
    id: "sock-ro",
    re: /docker\.sock.*:ro/,
    cause:
      "The Docker socket is mounted :ro. That only prevents replacing the socket file; the API is still fully usable (root-equivalent).",
    fix: "Treat it as full access; prefer a restricted socket proxy.",
  },
  {
    id: "privileged",
    re: /(privileged:\s*true|--privileged)/,
    cause: "The container is privileged: it can access host devices and bypass most isolation.",
    fix: "Drop privileged and add only the capabilities you need.",
  },
  {
    id: "cap-sys-admin",
    re: /(SYS_ADMIN|--cap-add\s*=?\s*ALL)/,
    cause: "Broad Linux capability (SYS_ADMIN/ALL) is granted.",
    fix: "Remove it unless the job really needs it.",
  },
  {
    id: "user-nonroot-cron",
    re: /^\s*USER\s+(?!root\b)\S+/i,
    cause: "The image switches to a non-root USER. Debian cron and BusyBox crond need root to run; supercronic works as non-root.",
    fix: "Use supercronic for non-root containers, or run cron as root and drop privileges in the job (su-exec, gosu).",
  },
  {
    id: "crond-perm",
    re: /(COPY|ADD)\s+\S+\s+\/etc\/cron\.d\//,
    cause: "A file is copied into /etc/cron.d. cron ignores it unless it is owned by root, mode 0644 and ends with a newline.",
    fix: "Add RUN chmod 0644 /etc/cron.d/NAME and make sure the file ends with a newline.",
  },
  {
    id: "chmod-777",
    re: /chmod\s+(-R\s+)?0?777/,
    cause: "World-writable permissions (777).",
    fix: "Use the least permissive mode that works (644 for data, 755 for scripts).",
  },
  {
    id: "crlf",
    re: /\r$/,
    cause: "Windows (CRLF) line endings: cron and shell scripts fail with strange errors.",
    fix: "Convert to LF (dos2unix) and set .gitattributes eol=lf for these files.",
  },
  {
    id: "sock-group",
    re: /srw-rw----\s+\d+\s+root\s+docker\s+.*docker\.sock/,
    cause: "docker.sock is group-readable only by group docker: the cron user must be in that group.",
    fix: "usermod -aG docker USER (and log in again); this is root-equivalent.",
  },
  {
    id: "tty",
    re: /docker\s+(exec|run)\s+(?:\S+\s+)*?-[a-zA-Z]*t[a-zA-Z]*(\s|$)/,
    cause: "docker exec/run with -t in a cron job: cron has no terminal, so Docker fails with 'the input device is not a TTY'.",
    fix: "Remove -t (and -i unless you pipe input).",
  },
  {
    id: "latest",
    re: /(FROM|image:)\s*\S+:latest\b|image:\s*[a-z0-9./_-]+\s*$/i,
    cause: "An unpinned or :latest image: scheduled rebuilds can pull different software each run.",
    fix: "Pin a version tag or digest.",
  },
];
const permAnalyzer = mk({
  kh: "កម្មវិធីវិភាគសិទ្ធិ Docker Cron",
  subj: [
    "a security and permission review of a pasted Dockerfile, Compose file, crontab or ls -l output",
    "ការពិនិត្យសុវត្ថិភាព និងសិទ្ធិនៃ Dockerfile ឯកសារ Compose crontab ឬលទ្ធផល ls -l ដែលបានបិទភ្ជាប់",
  ],
  input: true,
  lim: lim2("It matches known risky patterns in the text you paste; it cannot see the running system."),
  s: [
    { input: 'FROM debian:12-slim\nCOPY crontab /etc/cron.d/app\nUSER app\nCMD ["cron", "-f"]\n' },
    {
      input:
        "services:\n  ofelia:\n    image: mcuadros/ofelia:latest\n    privileged: true\n    volumes:\n      - /var/run/docker.sock:/var/run/docker.sock\n",
    },
  ],
  rel: ["docker-cron-troubleshooting-tool", "docker-cron-environment-configuration-generator", "crontab-permission-checker"],
  refs: DOCKER_REFS,
  run: (_o, text) => {
    const t = textOf(text, "Dockerfile, Compose file or crontab");
    const findings = analyzeText(t, PERM_RULES);
    const rows = t.split("\n");
    const extra =
      /\bcron\b/.test(t) && !t.endsWith("\n") && !/^\s*(services:|FROM)/m.test(t)
        ? [
            {
              id: "no-final-newline",
              cause: "The crontab text does not end with a newline: the last job may be ignored.",
              fix: "End the file with a newline.",
              evidence: rows[rows.length - 1].slice(0, 100),
              line: rows.length,
            },
          ]
        : [];
    return {
      reviewed: rows.length,
      findings: [...findings, ...extra],
      note: "Pattern matching on the pasted text only; review the real files and the running container too.",
    };
  },
});

const T_RULES: Rule[] = [
  {
    id: "sock-denied",
    re: /permission denied while trying to connect to the (Docker|docker) daemon socket/i,
    cause: "The cron user cannot use the Docker socket.",
    fix: "Run the job as root, or add the user to the docker group (root-equivalent), or use rootless Docker with DOCKER_HOST.",
  },
  {
    id: "no-daemon",
    re: /(Cannot connect to the Docker daemon|Is the docker daemon running)/i,
    cause: "docker cannot reach the daemon: it is stopped, or DOCKER_HOST is not set in the cron environment.",
    fix: "Start Docker; set DOCKER_HOST in the crontab for rootless Docker.",
  },
  {
    id: "not-tty",
    re: /the input device is not a TTY/i,
    cause: "docker exec/run was called with -t from cron.",
    fix: "Remove -t (use -i only when you pipe input).",
  },
  {
    id: "no-docker",
    re: /(docker|docker-compose): (command )?not found/i,
    cause: "cron's PATH does not contain docker (default PATH is /usr/bin:/bin).",
    fix: "Set PATH=/usr/local/bin:/usr/bin:/bin in the crontab or call /usr/bin/docker.",
  },
  {
    id: "no-container",
    re: /(No such container|Error response from daemon: (No such|container .* is not running))/i,
    cause: "The container name does not exist, or it is stopped.",
    fix: "Check docker ps -a; for docker exec the container must be running.",
  },
  {
    id: "restarting",
    re: /is restarting, wait until the container is running/i,
    cause: "The container is in a restart loop.",
    fix: "Read docker logs NAME to see why it keeps exiting.",
  },
  {
    id: "compose-missing",
    re: /(no configuration file provided: not found|docker-compose\.ya?ml.*(not found|no such file))/i,
    cause: "docker compose ran in the wrong directory (cron starts in the user's home).",
    fix: "cd to the project directory in the script or pass -f /path/docker-compose.yml.",
  },
  {
    id: "bad-crontab",
    re: /(errors in crontab file, can't install|bad (minute|hour|day-of-month|month|day-of-week|command)|bad user)/i,
    cause: "The crontab file has a syntax error.",
    fix: "Check the five fields, the user column of /etc/cron.d files, and the line named in the message.",
  },
  {
    id: "cron-d-ignored",
    re: /(INSECURE MODE|WRONG FILE MODE|BAD FILE MODE|not a regular file|wrong owner)/i,
    cause: "cron refuses a /etc/cron.d file because of its mode or owner.",
    fix: "chown root:root and chmod 0644 the file.",
  },
  {
    id: "pid-lock",
    re: /(can't lock .*crond?\.pid|cron already running|another cron)/i,
    cause: "A stale PID file or a second cron daemon.",
    fix: "Remove the stale PID file in the entrypoint (rm -f /var/run/crond.pid) and run only one cron.",
  },
  {
    id: "env-empty",
    re: /(variable is not set|unbound variable|environment variable .* is not set)/i,
    cause: "The job does not see the container environment variables (cron does not pass them on).",
    fix: "Dump the environment to a file at start (printenv > /etc/environment) or use supercronic.",
  },
  {
    id: "oom",
    re: /(OOMKilled|Killed\b.*memory|exit code 137)/i,
    cause: "The job or container was killed (exit 137): out of memory or stopped by docker stop.",
    fix: "Raise the memory limit or reduce the job's memory use.",
  },
  {
    id: "exit-126-127",
    re: /(exit(ed)? (code|status) (126|127)|exec: .*: (permission denied|not found))/i,
    cause: "The command could not be executed (126) or was not found (127).",
    fix: "Check the path, execute bit and shebang inside the container.",
  },
  {
    id: "tz",
    re: /(tzdata|Unknown time zone|timezone .* not found)/i,
    cause: "Time zone data is missing in the image, so TZ is ignored.",
    fix: "Install tzdata in the image.",
  },
];
const trouble = mk({
  kh: "ឧបករណ៍ដោះស្រាយបញ្ហា Docker Cron",
  subj: [
    "likely causes found in pasted cron mail, docker errors or container logs",
    "មូលហេតុដែលអាចកើតមានដែលរកឃើញក្នុងសំបុត្រ cron កំហុស docker ឬកំណត់ហេតុ container ដែលបានបិទភ្ជាប់",
  ],
  input: true,
  lim: lim2(
    "It matches known message patterns and shows the line it matched. It cannot see your host, so it can miss a cause and never proves one.",
  ),
  s: [
    { input: "docker: Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?\n" },
    { input: "/bin/sh: 1: docker: not found\nthe input device is not a TTY\n" },
  ],
  rel: [
    "docker-cron-permission-analyzer",
    "docker-cron-environment-configuration-generator",
    "docker-scheduled-container-health-check-generator",
  ],
  refs: DOCKER_REFS,
  run: (_o, text) => troubleReport(textOf(text, "log text"), T_RULES, "Docker cron"),
});

void vixieSchedule;
void imageRef;

export const dockerMore: Record<string, CronTool> = {
  "docker-scheduled-image-backup-generator": imageBackup,
  "docker-scheduled-volume-backup-generator": volumeBackup,
  "docker-scheduled-database-backup-generator": dbBackup,
  "docker-scheduled-log-rotation-generator": logRotation,
  "docker-scheduled-image-prune-generator": imagePrune,
  "docker-scheduled-container-prune-generator": containerPrune,
  "docker-scheduled-cache-cleanup-generator": cacheCleanup,
  "docker-scheduled-service-verification-generator": verify,
  "docker-cron-environment-configuration-generator": envConfig,
  "docker-cron-logging-configuration-generator": loggingConfig,
  "docker-cron-permission-analyzer": permAnalyzer,
  "docker-cron-troubleshooting-tool": trouble,
};
