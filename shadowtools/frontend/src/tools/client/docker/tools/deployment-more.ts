/* Docker Tools: deployment automation (restart policy, systemd, scheduling, backup, monitoring, verification, checklist, Ansible, Terraform). Output only. */
import { readRunSpec, runArgs, runOptions } from "../core/c-deploy";
import { bo, ident, invalid, items, lim, nu, path, pick, se, shellOpt, ta, tool, tx, type DockerTool } from "../core/c-kit";
import { Script, cat, ref, shq, type Flavor } from "../core/c-script";
import { out } from "../core/spec";
import { deploymentOps } from "./deployment-ops";

const MD = "text/plain";
const ext = (f: Flavor) => (f === "bash" ? "sh" : "ps1");

// ------------------------------------------------------------------------------------------------- restart policy
const autoRestart = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ Auto-Restart របស់ Docker Service",
  ov: [
    "Shows how to set a restart policy for a container, in docker run, Compose, docker update for a running container, and Swarm, with what each policy does after a crash, a manual stop and a host reboot.",
    "បង្ហាញរបៀបកំណត់គោលនយោបាយ restart សម្រាប់ container ក្នុង docker run, Compose, docker update សម្រាប់ container ដែលកំពុងរត់ និង Swarm ជាមួយអ្វីដែលគោលនយោបាយនីមួយៗធ្វើបន្ទាប់ពីគាំង ការបញ្ឈប់ដោយដៃ និងការ reboot host។",
  ],
  use: [
    "Use it to pick the policy that fits a service: always-on, or a job that must not loop.",
    "ប្រើវាដើម្បីជ្រើសគោលនយោបាយដែលសមនឹង service៖ ដំណើរការជានិច្ច ឬការងារដែលមិនត្រូវ loop។",
  ],
  limit: lim(
    "A restart policy does not fix a crashing application, it only repeats it. Docker's back-off grows up to a minute; combine it with a health check and monitoring.",
    "គោលនយោបាយ restart មិនជួសជុលកម្មវិធីដែលគាំងទេ វាគ្រាន់តែធ្វើវាម្តងទៀត។ back-off របស់ Docker កើនរហូតដល់មួយនាទី៖ ផ្សំវាជាមួយ health check និងការត្រួតពិនិត្យ។",
    "generated",
  ),
  options: [
    tx("name", "web", "Container or service name.", "ឈ្មោះ container ឬ service។"),
    se("policy", ["no", "on-failure", "unless-stopped", "always"], "unless-stopped", "Restart policy.", "គោលនយោបាយ restart។"),
    nu("maxRetries", 5, 0, 100, "Maximum retries for on-failure (0 = unlimited).", "ចំនួនព្យាយាមអតិបរមាសម្រាប់ on-failure (0 = គ្មានដែនកំណត់)។"),
  ],
  samples: [{}, { name: "worker", policy: "on-failure", maxRetries: 3 }],
  related: ["docker-restart-policy-reference", "docker-systemd-service-generator", "docker-container-restart-loop-analyzer"],
  refs: ["run-reference", "compose-file"],
  run: (o) => {
    const name = ident(o.str("name", "web")!, "name");
    const pol = o.str("policy", "unless-stopped", false, ["no", "on-failure", "unless-stopped", "always"])!;
    const n = o.int("maxRetries", 5, 0, 100);
    const val = pol === "on-failure" && n > 0 ? `on-failure:${n}` : pol;
    const T: Record<string, [string, string]> = {
      no: ["Never restarts.", "មិនដែលចាប់ផ្តើមឡើងវិញ។"],
      "on-failure": [
        "Restarts only after a non-zero exit (not after docker stop); good for jobs.",
        "ចាប់ផ្តើមឡើងវិញតែបន្ទាប់ពី exit មិនមែនសូន្យ (មិនមែនបន្ទាប់ពី docker stop)៖ ល្អសម្រាប់ការងារ។",
      ],
      "unless-stopped": [
        "Restarts after crashes and after a daemon or host restart, except when you stopped it yourself.",
        "ចាប់ផ្តើមឡើងវិញបន្ទាប់ពីគាំង និងបន្ទាប់ពី daemon ឬ host restart លើកលែងតែអ្នកបានបញ្ឈប់វាខ្លួនឯង។",
      ],
      always: [
        "Restarts always, including after docker stop once the daemon restarts.",
        "ចាប់ផ្តើមឡើងវិញជានិច្ច រួមទាំងបន្ទាប់ពី docker stop ពេល daemon ចាប់ផ្តើមឡើងវិញ។",
      ],
    };
    const text = `# ${pick(T[pol])}

# docker run
docker run -d --name ${name} --restart ${val} IMAGE

# Compose (service level)
services:
  ${name}:
    image: IMAGE
    restart: ${pol === "on-failure" && n > 0 ? `on-failure:${n}` : pol}

# Change a container that is already running (no recreate)
docker update --restart ${val} ${name}

# Swarm (service level; the Swarm condition names differ)
docker service update --restart-condition ${pol === "no" ? "none" : pol === "on-failure" ? "on-failure" : "any"}${pol === "on-failure" && n > 0 ? ` --restart-max-attempts ${n}` : ""} ${name}

# Check
docker inspect --format '{{.HostConfig.RestartPolicy.Name}} {{.RestartCount}}' ${name}
`;
    return out(text, `restart-${name}.txt`, { policy: pol }, MD);
  },
});

// ------------------------------------------------------------------------------------------------- systemd
const systemd = tool({
  kh: "ឧបករណ៍បង្កើត Systemd Service សម្រាប់ Docker",
  ov: [
    "Generates a systemd unit that runs a container (docker run in the foreground) or a Compose project, with start after Docker, restart on failure, a stop timeout, and the commands to enable it.",
    "បង្កើត systemd unit ដែលដំណើរការ container (docker run នៅផ្ទៃមុខ) ឬគម្រោង Compose ជាមួយចាប់ផ្តើមបន្ទាប់ពី Docker restart ពេលបរាជ័យ stop timeout និងពាក្យបញ្ជាដើម្បីបើកវា។",
  ],
  use: [
    "Use it when you want the host's init system, not Docker's restart policy, to own the lifecycle.",
    "ប្រើវាពេលអ្នកចង់ឱ្យប្រព័ន្ធ init របស់ host មិនមែនគោលនយោបាយ restart របស់ Docker គ្រប់គ្រងវដ្តជីវិត។",
  ],
  limit: lim(
    "The unit was not loaded by systemd here: run systemd-analyze verify on it. The container is removed when it exits (--rm); its data must live in volumes. Linux only.",
    "unit មិនត្រូវបានផ្ទុកដោយ systemd នៅទីនេះទេ៖ ដំណើរការ systemd-analyze verify លើវា។ container ត្រូវបានលុបពេលវាចេញ (--rm)៖ ទិន្នន័យរបស់វាត្រូវនៅក្នុង volume។ Linux តែប៉ុណ្ណោះ។",
    "generated",
  ),
  options: [
    ...runOptions.filter((x) => !["timeout", "restart"].includes(x.name)),
    se(
      "mode",
      ["container", "compose"],
      "container",
      "Run a single container or a Compose project.",
      "ដំណើរការ container តែមួយ ឬគម្រោង Compose។",
    ),
    tx("composeDir", "/srv/app", "Compose project directory (compose mode).", "ថតគម្រោង Compose (របៀប compose)។"),
    tx("composeFile", "compose.yaml", "Compose file name (compose mode).", "ឈ្មោះឯកសារ Compose (របៀប compose)។"),
  ],
  samples: [{}, { mode: "compose", composeDir: "/srv/shop", name: "shop" }],
  related: [
    "docker-service-auto-restart-configuration-generator",
    "docker-startup-script-generator",
    "docker-service-configuration-generator",
  ],
  refs: ["run-reference", "compose-cli", "install"],
  run: (o) => {
    const s = readRunSpec(o);
    const mode = o.str("mode", "container", false, ["container", "compose"]);
    const q = (a: unknown) => shq(String(a));
    let body: string;
    if (mode === "compose") {
      const dir = path(o.str("composeDir", "/srv/app")!, "composeDir");
      const file = path(o.str("composeFile", "compose.yaml")!, "composeFile");
      body = `Type=oneshot
RemainAfterExit=yes
WorkingDirectory=${dir}
ExecStart=/usr/bin/docker compose -f ${q(file)} up -d --wait
ExecStop=/usr/bin/docker compose -f ${q(file)} stop
TimeoutStartSec=300
TimeoutStopSec=120`;
    } else {
      const args = runArgs({ ...s, restart: "no" }).filter((a) => typeof a === "string") as string[];
      const fg = args.filter((a) => a !== "-d" && a !== "--restart" && a !== "no");
      const run = ["/usr/bin/docker", "run", "--rm", ...fg.slice(1)];
      body = `Type=simple
ExecStartPre=-/usr/bin/docker rm ${q(s.name)}
ExecStart=${run.map(q).join(" ")}
ExecStop=/usr/bin/docker stop -t ${s.stopTimeout} ${q(s.name)}
Restart=on-failure
RestartSec=5
TimeoutStopSec=${s.stopTimeout + 10}`;
    }
    const text = `# /etc/systemd/system/docker-${s.name}.service
[Unit]
Description=Docker ${mode === "compose" ? "Compose project" : "container"} ${s.name}
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
${body}

[Install]
WantedBy=multi-user.target

# Install and start (as root):
#   systemd-analyze verify /etc/systemd/system/docker-${s.name}.service
#   systemctl daemon-reload
#   systemctl enable --now docker-${s.name}.service
#   journalctl -u docker-${s.name}.service -f
`;
    return out(text, `docker-${s.name}.service`, {}, MD);
  },
});

// ------------------------------------------------------------------------------------------------- scheduling
const CRON_FIELD = /^(\*|\d{1,2}(-\d{1,2})?)(\/\d{1,2})?(,(\*|\d{1,2}(-\d{1,2})?)(\/\d{1,2})?)*$/;
function cronExpr(v: string): string {
  const s = v.trim().replace(/\s+/g, " ");
  if (/^@(hourly|daily|weekly|monthly|reboot)$/.test(s)) return s;
  const f = s.split(" ");
  if (f.length !== 5 || !f.every((x) => CRON_FIELD.test(x))) invalid(`cron: ${s.slice(0, 40)}`);
  return s;
}
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** systemd OnCalendar (systemd.time(7)) for a cron expression, or null when it has no exact one-line equivalent. */
function onCalendar(cron: string): string | null {
  if (cron === "@hourly") return "*-*-* *:00:00";
  if (cron === "@daily") return "*-*-* 00:00:00";
  if (cron === "@weekly") return "Sun *-*-* 00:00:00"; // cron weekly is Sunday; systemd "weekly" is Monday
  if (cron === "@monthly") return "*-*-01 00:00:00";
  if (cron.startsWith("@")) return null;
  const [mi, h, dom, mon, dow] = cron.split(" ");
  // cron runs on day-of-month OR day-of-week when both are set; systemd would require both
  if (dom !== "*" && dow !== "*") return null;
  const pad = (v: string) => v.padStart(2, "0");
  const field = (f: string, first: number): string =>
    f
      .split(",")
      .map((part) => {
        const [range, step] = part.split("/");
        const [a, b] = range.split("-");
        const from = a === "*" ? (step ? pad(String(first)) : "*") : pad(a);
        return `${from}${b ? `..${pad(b)}` : ""}${step ? `/${step}` : ""}`;
      })
      .join(",");
  let days = "";
  if (dow !== "*") {
    if (!/^[0-7](-[0-7])?(,[0-7](-[0-7])?)*$/.test(dow)) return null;
    days = `${dow
      .split(",")
      .map((p) =>
        p
          .split("-")
          .map((d) => DOW[Number(d)])
          .join(".."),
      )
      .join(",")} `;
  }
  return `${days}*-${field(mon, 1)}-${field(dom, 1)} ${field(h, 0)}:${field(mi, 0)}:00`;
}

/** schtasks arguments for a plain "every day" or "one weekday" time, otherwise null. */
function schtasksWhen(cron: string): string | null {
  const m = /^(\d{1,2}) (\d{1,2}) \* \* (\*|[0-7])$/.exec(cron);
  if (!m) return null;
  const at = `/ST ${m[2].padStart(2, "0")}:${m[1].padStart(2, "0")}`;
  return m[3] === "*" ? `/SC DAILY ${at}` : `/SC WEEKLY /D ${DOW[Number(m[3])].toUpperCase()} ${at}`;
}

const DOCKER_CMD = /^docker [A-Za-z0-9 _./:=@,-]+$/;

const SCHED: Record<string, { slug: string; kh: string; en: string; verb: string; cmd: (c: string) => string }> = {
  start: {
    slug: "docker-scheduled-start-generator",
    kh: "ឧបករណ៍បង្កើតការចាប់ផ្តើមតាមកាលវិភាគរបស់ Docker",
    en: "start",
    verb: "starts",
    cmd: (c) => `docker start ${c}`,
  },
  stop: {
    slug: "docker-scheduled-stop-generator",
    kh: "ឧបករណ៍បង្កើតការបញ្ឈប់តាមកាលវិភាគរបស់ Docker",
    en: "stop",
    verb: "stops",
    cmd: (c) => `docker stop -t 30 ${c}`,
  },
  restart: {
    slug: "docker-scheduled-restart-generator",
    kh: "ឧបករណ៍បង្កើតការចាប់ផ្តើមឡើងវិញតាមកាលវិភាគរបស់ Docker",
    en: "restart",
    verb: "restarts",
    cmd: (c) => `docker restart -t 30 ${c}`,
  },
  custom: {
    slug: "docker-cron-job-generator",
    kh: "ឧបករណ៍បង្កើត Cron Job សម្រាប់ Docker",
    en: "run a command on",
    verb: "runs a docker command for",
    cmd: (c) => c,
  },
};
function scheduled(key: keyof typeof SCHED): DockerTool {
  const t = SCHED[key];
  return tool({
    kh: t.kh,
    ov: [
      `Generates the entries that ${t.verb} a container on a schedule: a crontab line with flock and a log file, a systemd timer with its service, and a Windows Task Scheduler command.`,
      `បង្កើតធាតុដែល ${key === "custom" ? "ដំណើរការពាក្យបញ្ជា docker សម្រាប់" : key === "start" ? "ចាប់ផ្តើម" : key === "stop" ? "បញ្ឈប់" : "ចាប់ផ្តើមឡើងវិញ"} container តាមកាលវិភាគ៖ បន្ទាត់ crontab ជាមួយ flock និងឯកសារ log, systemd timer ជាមួយ service របស់វា និងពាក្យបញ្ជា Windows Task Scheduler។`,
    ],
    use: [
      `Use it to ${t.en} a container at fixed times (maintenance windows, nightly jobs, dev machines).`,
      `ប្រើវាដើម្បី${key === "start" ? "ចាប់ផ្តើម" : key === "stop" ? "បញ្ឈប់" : key === "restart" ? "ចាប់ផ្តើមឡើងវិញ" : "ដំណើរការពាក្យបញ្ជា"} container នៅពេលកំណត់ (ពេលថែទាំ ការងារពេលយប់ ម៉ាស៊ីនអភិវឌ្ឍ)។`,
    ],
    limit: lim(
      "Cron uses the server's time zone, and a missed run (host off) is not repeated; systemd timers can catch up with Persistent=true. Only docker commands made of plain words are accepted: no pipes, redirects or substitutions.",
      "cron ប្រើល្វែងម៉ោងរបស់ server ហើយការដំណើរការដែលខកខាន (host បិទ) មិនត្រូវបានធ្វើម្តងទៀតទេ៖ systemd timer អាចតាមទាន់ជាមួយ Persistent=true។ ទទួលតែពាក្យបញ្ជា docker ដែលមានពាក្យធម្មតា៖ គ្មាន pipe redirect ឬ substitution។",
      "generated",
    ),
    options: [
      tx("container", "web", "Container name.", "ឈ្មោះ container។"),
      tx(
        "schedule",
        "0 3 * * *",
        "Cron expression (5 fields) or @daily, @hourly, @weekly, @monthly, @reboot.",
        "កន្សោម cron (៥ វាល) ឬ @daily, @hourly, @weekly, @monthly, @reboot។",
      ),
      ...(key === "custom"
        ? [
            tx(
              "command",
              "docker exec web php artisan schedule:run",
              "The docker command to run (plain words only).",
              "ពាក្យបញ្ជា docker ដែលត្រូវដំណើរការ (ពាក្យធម្មតាតែប៉ុណ្ណោះ)។",
            ),
          ]
        : []),
      tx("logFile", "/var/log/docker-schedule.log", "Log file for the cron job.", "ឯកសារ log សម្រាប់ cron job។"),
    ],
    samples:
      key === "custom"
        ? [{}, { schedule: "*/15 * * * *", command: "docker exec api node jobs/cleanup.js", logFile: "/var/log/cleanup.log" }]
        : [{}, { container: "worker", schedule: "30 1 * * 1-5" }],
    related: ["docker-scheduled-backup-generator", "docker-systemd-service-generator", "docker-health-monitoring-script-generator"],
    refs: ["cli-reference", "run-reference"],
    run: (o) => {
      const sched = cronExpr(o.str("schedule", "0 3 * * *")!);
      const c = ident(o.str("container", "web")!, "container");
      const cmd = key === "custom" ? o.str("command", "")!.trim() : t.cmd(c);
      if (!DOCKER_CMD.test(cmd) || cmd.length > 300) invalid("command");
      const log = o.str("logFile", "/var/log/docker-schedule.log")!;
      if (!/^\/[A-Za-z0-9_./-]{1,200}$/.test(log) || log.includes("..")) invalid("logFile");
      const unit = `docker-${key === "custom" ? ident(c, "container") : `${key}-${c}`}`;
      const cal = onCalendar(sched);
      const win = schtasksWhen(sched);
      const text = `# 1) crontab (crontab -e). flock stops two runs overlapping.
${sched} flock -n /tmp/${unit}.lock /usr/bin/${cmd} >> ${log} 2>&1

# 2) systemd timer: /etc/systemd/system/${unit}.service
[Unit]
Description=${cmd}
[Service]
Type=oneshot
ExecStart=/usr/bin/${cmd}

# /etc/systemd/system/${unit}.timer   (check with: systemd-analyze calendar)
${
  cal
    ? `[Timer]\nOnCalendar=${cal}\nPersistent=true\n[Install]\nWantedBy=timers.target\n# systemctl enable --now ${unit}.timer`
    : `# No one-line OnCalendar equivalent of "${sched}": use the crontab line above.`
}

# 3) Windows Task Scheduler
${win ? `schtasks /Create /TN "${unit}" ${win} /TR "docker ${cmd.slice(7)}"` : `# "${sched}" has no simple schtasks form: create the trigger in Task Scheduler.`}
`;
      return out(text, `${unit}.txt`, {}, MD);
    },
  });
}

// ------------------------------------------------------------------------------------------------- backup
const backup = tool({
  kh: "ឧបករណ៍បង្កើត Backup តាមកាលវិភាគរបស់ Docker",
  ov: [
    "Generates a script that archives named volumes to tar.gz files (read-only mount), writes a checksum, previews which old backups are past retention, and deletes them only when you tick the option.",
    "បង្កើតស្គ្រីបដែលរក្សាទុក volume ដែលមានឈ្មោះទៅជាឯកសារ tar.gz (mount អានតែប៉ុណ្ណោះ) សរសេរ checksum មើលជាមុនថា backup ចាស់មួយណាហួសរយៈពេលរក្សា ហើយលុបវាតែពេលអ្នកធីកជម្រើស។",
  ],
  use: ["Use it for nightly volume backups paired with a scheduled run.", "ប្រើវាសម្រាប់ backup volume ពេលយប់ផ្គូផ្គងជាមួយការដំណើរការតាមកាលវិភាគ។"],
  limit: lim(
    "A file-level copy of a running database volume may be inconsistent: stop the writer or use the database's own dump tool for those. A backup you never restored is not proven: test a restore. Retention deletion needs both options ticked.",
    "ការចម្លងកម្រិតឯកសារនៃ volume មូលដ្ឋានទិន្នន័យដែលកំពុងរត់អាចមិនស៊ីសង្វាក់៖ បញ្ឈប់អ្នកសរសេរ ឬប្រើឧបករណ៍ dump របស់មូលដ្ឋានទិន្នន័យ។ backup ដែលអ្នកមិនដែលស្តារមិនត្រូវបានបញ្ជាក់៖ សាកល្បងស្តារ។ ការលុបតាមរយៈពេលរក្សាត្រូវការជម្រើសទាំងពីរ។",
    "generated",
    "destructive",
  ),
  input: true,
  options: [
    ta("input", "Volume names to back up, one per line.", "ឈ្មោះ volume ដែលត្រូវ backup មួយក្នុងមួយបន្ទាត់។", "", true),
    tx("backupDir", "/srv/backups/docker", "Directory on the host for the archives.", "ថតលើ host សម្រាប់ឯកសារ archive។"),
    nu("retentionDays", 14, 1, 3650, "Backups older than this many days are listed as expired.", "backup ចាស់ជាងចំនួនថ្ងៃនេះត្រូវបានរាយជាផុតកំណត់។"),
    bo(
      "deleteExpired",
      false,
      "Delete the expired backups (otherwise they are only listed).",
      "លុប backup ដែលផុតកំណត់ (បើមិនដូច្នេះទេ ត្រូវបានរាយប៉ុណ្ណោះ)។",
    ),
    bo("confirm", false, "I understand that deleting expired backups cannot be undone.", "ខ្ញុំយល់ថាការលុប backup ដែលផុតកំណត់មិនអាចត្រឡប់វិញបានទេ។"),
    shellOpt,
  ],
  samples: [
    { input: "pgdata\nuploads" },
    { input: "wpdata", backupDir: "D:\\backups", retentionDays: 7, deleteExpired: true, confirm: true, shell: "powershell" },
  ],
  related: ["docker-backup-and-restore-reference", "docker-cron-job-generator", "docker-volume-reference"],
  refs: ["volumes", "cli-reference"],
  run: (o, text) => {
    const vols = items(text, 50).map((v) => ident(v, "volume"));
    if (!vols.length) invalid("no volume");
    const dir = path(o.str("backupDir", "/srv/backups/docker")!, "backupDir");
    const days = o.int("retentionDays", 14, 1, 3650);
    const del = o.bool("deleteExpired", false);
    const f = o.str("shell", "bash") as Flavor;
    if (del && !o.bool("confirm", false)) invalid("tick the confirmation to delete expired backups");
    const sc = new Script(f, "Back up Docker volumes (volumes are mounted read-only)");
    sc.set("DIR", dir);
    if (sc.bash) sc.raw('mkdir -p "$DIR"').raw('STAMP="$(date +%Y%m%d-%H%M%S)"');
    else sc.raw("New-Item -ItemType Directory -Force -Path $DIR | Out-Null").raw("$STAMP = Get-Date -Format yyyyMMdd-HHmmss");
    for (const v of vols) {
      sc.blank().comment(`Volume ${v}`);
      sc.docker(
        "run",
        "--rm",
        "-v",
        `${v}:/data:ro`,
        "-v",
        cat(ref("DIR"), ":/backup"),
        "alpine:3.21",
        "tar",
        "czf",
        cat("/backup/", v, "-", ref("STAMP"), ".tar.gz"),
        "-C",
        "/data",
        ".",
      );
    }
    sc.blank().comment(`Backups older than ${days} days (preview, nothing is deleted here):`);
    if (sc.bash) {
      sc.raw(`find "$DIR" -name '*.tar.gz' -mtime +${days} -print`);
      if (del) sc.comment("Deletion was requested and confirmed:").raw(`find "$DIR" -name '*.tar.gz' -mtime +${days} -delete`);
    } else {
      sc.raw(
        `Get-ChildItem -Path $DIR -Filter *.tar.gz | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-${days}) } | ForEach-Object { $_.FullName }`,
      );
      if (del)
        sc.comment("Deletion was requested and confirmed:").raw(
          `Get-ChildItem -Path $DIR -Filter *.tar.gz | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-${days}) } | Remove-Item`,
        );
    }
    sc.echo(cat("Backups are in ", ref("DIR"), ". Test a restore before you rely on them."));
    return out(sc.toString(), `backup-volumes.${ext(f)}`, { volumes: vols.length }, MD);
  },
});

// ------------------------------------------------------------------------------------------------- monitoring
const monitor = tool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីបត្រួតពិនិត្យសុខភាព Docker",
  ov: [
    "Generates a script that checks the listed containers (running, health status, restart count) once or in a loop and posts a JSON message to a webhook when one is wrong. The webhook URL is read from an environment variable and is never written into the script.",
    "បង្កើតស្គ្រីបដែលពិនិត្យ container ក្នុងបញ្ជី (running ស្ថានភាពសុខភាព ចំនួន restart) ម្តង ឬក្នុង loop ហើយផ្ញើសារ JSON ទៅ webhook ពេលមួយមានបញ្ហា។ URL webhook ត្រូវបានអានពីអថេរបរិស្ថាន ហើយមិនត្រូវបានសរសេរចូលស្គ្រីបទេ។",
  ],
  use: [
    "Use it for a lightweight alert on a single host when you do not run a monitoring stack.",
    "ប្រើវាសម្រាប់ការជូនដំណឹងស្រាលលើ host តែមួយ ពេលអ្នកមិនដំណើរការ monitoring stack។",
  ],
  limit: lim(
    "It sees only what Docker reports; an application that is up but wrong looks healthy without a good health check. It alerts on every run while the problem lasts, so use a sensible interval.",
    "វាឃើញតែអ្វីដែល Docker រាយការណ៍៖ កម្មវិធីដែលដំណើរការប៉ុន្តែខុសមើលទៅ healthy បើគ្មាន health check ល្អ។ វាជូនដំណឹងគ្រប់ការដំណើរការ ខណៈពេលបញ្ហានៅ ដូច្នេះប្រើចន្លោះពេលសមរម្យ។",
    "generated",
    "secrets",
  ),
  input: true,
  sensitive: true,
  options: [
    ta("input", "Container names to watch, one per line.", "ឈ្មោះ container ដែលត្រូវតាមដាន មួយក្នុងមួយបន្ទាត់។", "", true),
    tx(
      "webhookVar",
      "ALERT_WEBHOOK_URL",
      "Name of the environment variable that holds the webhook URL.",
      "ឈ្មោះអថេរបរិស្ថានដែលផ្ទុក URL webhook។",
    ),
    nu("maxRestarts", 3, 0, 1000, "Alert when the restart count is above this number.", "ជូនដំណឹងពេលចំនួន restart លើសពីលេខនេះ។"),
    nu(
      "interval",
      0,
      0,
      3600,
      "Seconds between checks in a loop (0 = check once, for cron).",
      "វិនាទីរវាងការពិនិត្យក្នុង loop (0 = ពិនិត្យម្តង សម្រាប់ cron)។",
    ),
    shellOpt,
  ],
  samples: [{ input: "web\ndb" }, { input: "api", maxRestarts: 5, interval: 60, webhookVar: "SLACK_HOOK", shell: "powershell" }],
  related: ["docker-container-health-check-error-analyzer", "docker-cron-job-generator", "docker-deployment-verification-script-generator"],
  refs: ["cli-reference", "run-reference"],
  run: (o, text) => {
    const names = items(text, 50).map((n) => ident(n, "container"));
    if (!names.length) invalid("no container");
    const v = o.str("webhookVar", "ALERT_WEBHOOK_URL")!;
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(v)) invalid("webhookVar");
    const maxR = o.int("maxRestarts", 3, 0, 1000);
    const itv = o.int("interval", 0, 0, 3600);
    const f = o.str("shell", "bash") as Flavor;
    const bash = f === "bash";
    const L: string[] = bash
      ? [
          "#!/usr/bin/env bash",
          "# Alert on unhealthy, stopped or restarting containers. The webhook URL comes from the environment.",
          "set -u",
          `: "\${${v}:?set ${v} to your webhook URL}"`,
          `NAMES=(${names.map(shq).join(" ")})`,
        ]
      : [
          "# Alert on unhealthy, stopped or restarting containers. The webhook URL comes from the environment.",
          `if (-not $env:${v}) { throw 'set ${v} to your webhook URL' }`,
          `$names = @(${names.map((n) => `'${n}'`).join(", ")})`,
        ];
    const fmt = "{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}|{{.RestartCount}}";
    if (bash) {
      L.push(
        "check_once() {",
        '  for n in "${NAMES[@]}"; do',
        `    info="$(docker inspect --format '${fmt}' "$n" 2>/dev/null)" || info="missing|none|0"`,
        '    IFS="|" read -r st hl rc <<<"$info"',
        "    problem=''",
        '    [ "$st" != "running" ] && problem="state $st"',
        '    [ "$hl" = "unhealthy" ] && problem="unhealthy"',
        `    [ "$rc" -gt ${maxR} ] 2>/dev/null && problem="restarted $rc times"`,
        '    if [ -n "$problem" ]; then',
        '      echo "ALERT $n: $problem"',
        `      curl -fsS -m 10 -H 'Content-Type: application/json' -d "{\\"text\\":\\"docker $n: $problem on $(hostname)\\"}" "$${v}" >/dev/null || echo "webhook failed" >&2`,
        "    fi",
        "  done",
        "}",
      );
      L.push(itv > 0 ? `while true; do check_once; sleep ${itv}; done` : "check_once");
    } else {
      L.push(
        "function Check-Once {",
        "  foreach ($n in $names) {",
        `    $info = docker inspect --format '${fmt}' $n 2>$null`,
        "    if ($LASTEXITCODE -ne 0) { $info = 'missing|none|0' }",
        "    $st, $hl, $rc = $info -split '\\|'",
        "    $problem = ''",
        "    if ($st -ne 'running') { $problem = \"state $st\" }",
        "    if ($hl -eq 'unhealthy') { $problem = 'unhealthy' }",
        `    if ([int]$rc -gt ${maxR}) { $problem = "restarted $rc times" }`,
        "    if ($problem) {",
        '      Write-Host "ALERT $n: $problem"',
        '      $body = @{ text = "docker ${n}: $problem on $env:COMPUTERNAME" } | ConvertTo-Json',
        `      try { Invoke-RestMethod -Method Post -Uri $env:${v} -ContentType 'application/json' -Body $body | Out-Null } catch { Write-Host 'webhook failed' }`,
        "    }",
        "  }",
        "}",
      );
      L.push(itv > 0 ? `while ($true) { Check-Once; Start-Sleep -Seconds ${itv} }` : "Check-Once");
    }
    return out(L.join("\n"), `monitor.${ext(f)}`, { containers: names.length }, MD);
  },
});

export const deploymentMore: Record<string, DockerTool> = {
  "docker-service-auto-restart-configuration-generator": autoRestart,
  "docker-systemd-service-generator": systemd,
  "docker-cron-job-generator": scheduled("custom"),
  "docker-scheduled-start-generator": scheduled("start"),
  "docker-scheduled-stop-generator": scheduled("stop"),
  "docker-scheduled-restart-generator": scheduled("restart"),
  "docker-scheduled-backup-generator": backup,
  "docker-health-monitoring-script-generator": monitor,
  ...deploymentOps,
};
