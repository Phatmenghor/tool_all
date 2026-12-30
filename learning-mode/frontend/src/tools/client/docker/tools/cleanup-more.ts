/* Docker Tools: log clean-up, scheduling, backup, restore, maintenance, upgrade and rollback script generators (agent B). Text only. */
import {
  O,
  bo,
  clip,
  cmt,
  dockerName,
  fail,
  head,
  join,
  lim,
  mk,
  nu,
  out,
  plain,
  se,
  shellOf,
  tx,
  ta,
  warn,
  listOpt,
  type DockerTool,
  type Opts,
  type Shell,
} from "../core/b-kit";

const REFS = ["prune", "cli-reference"];
const NAME = (o: Opts, n: string, d: string) => dockerName(n, o.str(n, d) ?? d);
const PATHRE = /^[A-Za-z0-9_./~:\\-]{1,200}$/;
const path = (n: string, v: string): string => {
  const s = plain(n, v);
  if (!PATHRE.test(s) || s.startsWith("-")) fail("bBadValue", { name: n, detail: clip(s, 40) });
  return s;
};
const ext = (s: Shell) => (s === "bash" ? "sh" : "ps1");
const BACKUP_FIRST = "Back up named volumes before any deletion (see the volume backup script generator).";

export const cleanupMoreTools: Record<string, DockerTool> = {
  "docker-log-cleanup-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបសម្អាត log របស់ Docker",
    ov: [
      "Writes commands that show how big container log files are and truncate one container's json-file log (or all of them), and the permanent fix: log rotation in daemon.json.",
      "សរសេរពាក្យបញ្ជាបង្ហាញទំហំឯកសារ log របស់ container និងកាត់ log json-file របស់ container មួយ (ឬទាំងអស់) និងដំណោះស្រាយអចិន្ត្រៃយ៍៖ ការបង្វិល log ក្នុង daemon.json។",
    ],
    use: [
      "Use it when /var/lib/docker/containers fills the disk with *-json.log files.",
      "ប្រើវានៅពេល /var/lib/docker/containers ពេញថាសដោយឯកសារ *-json.log។",
    ],
    lim: lim(
      "destroy",
      "Truncation deletes the log history of that container for good. It needs root on a Linux host and does not apply to Docker Desktop (the files live inside its VM) or to other log drivers. Rotation only affects containers created after the change.",
      "ការកាត់ log លុបប្រវត្តិ log របស់ container នោះជាអចិន្ត្រៃយ៍។ ត្រូវការ root លើ host Linux ហើយមិនអនុវត្តចំពោះ Docker Desktop (ឯកសារនៅក្នុង VM របស់វា) ឬ log driver ផ្សេងទេ។ ការបង្វិលប៉ះពាល់តែ container ដែលបង្កើតក្រោយការផ្លាស់ប្តូរ។",
    ),
    input: false,
    opts: [
      tx("container", "", "Container name or id (empty = all containers).", "ឈ្មោះ ឬ id container (ទទេ = container ទាំងអស់)។"),
      nu("maxSizeMb", 10, 1, 10000, "Rotation max-size in MB for the permanent fix.", "max-size ក្នុង MB សម្រាប់ដំណោះស្រាយអចិន្ត្រៃយ៍។"),
      nu("maxFile", 3, 1, 100, "Rotation max-file.", "max-file របស់ការបង្វិល។"),
      O.force,
      O.shell,
    ],
    s: [{ container: "web" }, { container: "", maxSizeMb: 50, maxFile: 5, iUnderstand: true, shell: "bash" }],
    rel: ["docker-log-rotation-configuration-generator", "docker-log-size-calculator", "docker-maintenance-script-generator"],
    refs: ["logging", ...REFS],
    run: (o) => {
      const shell = shellOf(o);
      const c = (o.str("container", "") ?? "").trim();
      if (c) dockerName("container", c);
      const force = o.bool("iUnderstand", false);
      const mb = o.int("maxSizeMb", 10, 1, 10000);
      const mf = o.int("maxFile", 3, 1, 100);
      const sizes =
        shell === "bash"
          ? `sudo sh -c 'ls -lhS /var/lib/docker/containers/*/*-json.log | head -20'`
          : "# Linux only: run this part inside WSL2 or on the Linux host, the files are not on Windows.";
      const target = c ? [c] : null;
      const trunc =
        shell === "bash"
          ? target
            ? `sudo truncate -s 0 "$(docker inspect --format='{{.LogPath}}' ${target[0]})"`
            : `docker ps -aq | while read -r id; do\n  sudo truncate -s 0 "$(docker inspect --format='{{.LogPath}}' "$id")"\ndone`
          : "# Not available in PowerShell on Windows: the log files are inside the Docker VM.";
      return out(
        join(
          shell === "bash"
            ? head(shell, "Docker log clean-up", "Linux host with the json-file or local log driver")
            : "# Docker log clean-up\n# For: Linux host with json-file logs (run the bash version there). Windows: use the rotation settings only.",
          warn("Truncating a log deletes its history permanently.", "Needs root. Not for Docker Desktop. Check the target host first."),
          cmt("1. Read-only: where is the space?"),
          sizes,
          cmt("2. Last lines of one container log before you truncate it: docker logs --tail 50 NAME"),
          cmt(
            force
              ? "3. Truncate (you ticked 'I understand'; no prompt):"
              : "3. Truncate (commented out: tick 'I understand', or remove the # after checking the target):",
          ),
          // the deleting lines only run once the user has acknowledged the loss
          force ? trunc : trunc.replace(/^(?!#)/gm, "# "),
          cmt(
            "4. Permanent fix: /etc/docker/daemon.json, then 'sudo systemctl restart docker' and re-create the containers (the setting applies to new containers only).",
          ),
          JSON.stringify({ "log-driver": "json-file", "log-opts": { "max-size": `${mb}m`, "max-file": String(mf) } }, null, 2),
        ),
        `docker-log-cleanup.${ext(shell)}`,
      );
    },
  }),

  "docker-scheduled-cleanup-generator": mk({
    kh: "កម្មវិធីបង្កើតការសម្អាតតាមកាលកំណត់របស់ Docker",
    ov: [
      "Writes a scheduled clean-up for cron, a systemd timer, Windows Task Scheduler or launchd. By default the schedule only logs 'docker system df' (safe). Ticking 'I understand' makes it prune unattended with an age filter.",
      "សរសេរការសម្អាតតាមកាលកំណត់សម្រាប់ cron, systemd timer, Windows Task Scheduler ឬ launchd។ តាមលំនាំដើម កាលវិភាគគ្រាន់តែកត់ត្រា 'docker system df' (សុវត្ថិភាព)។ ការធីក 'I understand' ធ្វើឲ្យវា prune ដោយមិនមានអ្នកមើលជាមួយតម្រងអាយុ។",
    ],
    use: [
      "Use it to keep a build server from filling its disk. Linked from the Cron tools too.",
      "ប្រើវាដើម្បីកុំឲ្យម៉ាស៊ីន build ពេញថា។ ភ្ជាប់ពីឧបករណ៍ Cron ផងដែរ។",
    ],
    lim: lim(
      "destroy",
      "An unattended prune cannot ask for confirmation, so it is limited to dangling images, stopped containers and build cache older than the age you set, and never touches volumes. Test the command by hand once, and read the log it writes.",
      "prune ដោយគ្មានអ្នកមើលមិនអាចសួរបញ្ជាក់ទេ ដូច្នេះវាត្រូវបានកំណត់ត្រឹមរូបភាព dangling container ដែលបានបញ្ឈប់ និង build cache ចាស់ជាងអាយុដែលអ្នកកំណត់ ហើយមិនប៉ះ volume ទេ។ សាកល្បងពាក្យបញ្ជាដោយដៃម្តង ហើយអាន log ដែលវាសរសេរ។",
    ),
    input: false,
    opts: [
      se("scheduler", ["cron", "systemd", "schtasks", "launchd"], "cron", "Scheduler.", "កម្មវិធីកំណត់ពេល។"),
      tx("time", "03:30", "Time of day HH:MM (24h).", "ម៉ោងក្នុងមួយថ្ងៃ HH:MM (24h)។"),
      se("day", ["daily", "sun", "mon", "tue", "wed", "thu", "fri", "sat"], "sun", "How often.", "ញឹកញាប់ប៉ុណ្ណា។"),
      tx("until", "168h", "Only delete objects older than this (24h..).", "លុបតែវត្ថុដែលចាស់ជាងនេះ (24h..)។"),
      tx("log", "/var/log/docker-cleanup.log", "Log file.", "ឯកសារ log។"),
      O.force,
    ],
    s: [{ scheduler: "cron" }, { scheduler: "systemd", time: "02:00", day: "daily", until: "72h", iUnderstand: true }],
    rel: ["docker-cleanup-script-generator", "docker-maintenance-script-generator", "docker-disk-space-recovery-calculator"],
    refs: REFS,
    run: (o) => {
      const sch = o.choice("scheduler", ["cron", "systemd", "schtasks", "launchd"] as const, "cron");
      const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((o.str("time", "03:30") ?? "").trim());
      if (!m) fail("bBadValue", { name: "time", detail: "HH:MM" });
      const [hh, mm] = [Number(m[1]), Number(m[2])];
      const day = o.choice("day", ["daily", "sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const, "sun");
      const until = (o.str("until", "168h") ?? "").trim();
      if (!/^\d{1,5}h$/.test(until)) fail("bBadValue", { name: "until", detail: "hours such as 168h" });
      const log = path("log", o.str("log", "/var/log/docker-cleanup.log") ?? "");
      const force = o.bool("iUnderstand", false);
      const win = sch === "schtasks";
      const cmdParts = force
        ? [
            `docker image prune --force --filter until=${until}`,
            `docker container prune --force --filter until=${until}`,
            `docker builder prune --force --filter until=${until}`,
          ]
        : ["docker system df"];
      const dow = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(day);
      const body = win ? cmdParts.map((c) => `${c} >> ${log} 2>&1`).join(" & ") : `${cmdParts.join(" && ")} >> ${log} 2>&1`;
      const head2 = [
        `# Scheduled Docker clean-up (${force ? "UNATTENDED PRUNE" : "read-only report"})`,
        `# For: ${sch === "cron" ? "Linux, macOS (crontab -e)" : sch === "systemd" ? "Linux with systemd" : sch === "schtasks" ? "Windows (Task Scheduler, run as an admin or docker user)" : "macOS (launchd)"}.`,
        "# Generated text: review it before you install it.",
        force
          ? warn(
              "This prunes without asking: dangling images, stopped containers and build cache older than the age filter. Volumes are never touched.",
              "Back up first if a stopped container matters: " + BACKUP_FIRST,
            ).replace(/^/gm, "")
          : "# Safe mode: it only appends 'docker system df' to the log. Tick 'I understand' to add the prune commands.",
      ].join("\n");
      let text: string;
      if (sch === "cron")
        text = join(
          head2,
          `${mm} ${hh} * * ${day === "daily" ? "*" : dow} ${body}`,
          cmt("Install: crontab -e   (cron has a short PATH: use the full path of docker if the job fails, see 'which docker')"),
        );
      else if (sch === "systemd") {
        text = join(
          head2,
          cmt("/etc/systemd/system/docker-cleanup.service"),
          `[Unit]\nDescription=Docker clean-up\nAfter=docker.service\nRequires=docker.service\n\n[Service]\nType=oneshot\nExecStart=/bin/sh -c '${body.replace(/'/g, "'\\''")}'`,
          cmt("/etc/systemd/system/docker-cleanup.timer"),
          `[Unit]\nDescription=Docker clean-up schedule\n\n[Timer]\nOnCalendar=${day === "daily" ? "" : `${day.charAt(0).toUpperCase()}${day.slice(1)} `}*-*-* ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00\nPersistent=true\n\n[Install]\nWantedBy=timers.target`,
          cmt(
            "Enable: sudo systemctl daemon-reload && sudo systemctl enable --now docker-cleanup.timer",
            "Check: systemctl list-timers docker-cleanup.timer ; journalctl -u docker-cleanup.service",
          ),
        );
      } else if (sch === "schtasks") {
        text = join(
          head2,
          `schtasks /Create /TN "Docker Cleanup" /SC ${day === "daily" ? "DAILY" : `WEEKLY /D ${day.toUpperCase()}`} /ST ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} /TR "cmd /c ${body.replace(/"/g, "'")}"`,
          cmt('Check: schtasks /Query /TN "Docker Cleanup" /V /FO LIST', 'Remove: schtasks /Delete /TN "Docker Cleanup"'),
        );
      } else {
        text = join(
          head2,
          cmt("~/Library/LaunchAgents/local.docker-cleanup.plist"),
          `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n  <key>Label</key><string>local.docker-cleanup</string>\n  <key>ProgramArguments</key>\n  <array><string>/bin/sh</string><string>-c</string><string>${body.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</string></array>\n  <key>StartCalendarInterval</key>\n  <dict>${day === "daily" ? "" : `<key>Weekday</key><integer>${dow}</integer>`}<key>Hour</key><integer>${hh}</integer><key>Minute</key><integer>${mm}</integer></dict>\n</dict>\n</plist>`,
          cmt(
            "Load: launchctl load ~/Library/LaunchAgents/local.docker-cleanup.plist",
            "Docker Desktop must be running at that time; the job needs docker in PATH (use its full path).",
          ),
        );
      }
      return out(text, `docker-cleanup-schedule.${sch === "systemd" ? "txt" : sch === "launchd" ? "plist.txt" : "txt"}`);
    },
  }),

  "docker-backup-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបបម្រុងទុក Docker",
    ov: [
      "Writes a script that backs up named volumes to .tar.gz files with a throw-away container, saves the Compose file and optionally images with docker save, and writes SHA-256 checksums.",
      "សរសេរស្គ្រីបដែលបម្រុងទុក volume មានឈ្មោះទៅឯកសារ .tar.gz ដោយ container ប្រើតែម្តង រក្សាទុកឯកសារ Compose និងរូបភាព (ជម្រើស) ដោយ docker save ហើយសរសេរ checksum SHA-256។",
    ],
    use: [
      "Use it before upgrades, prunes or moving a stack. Stop the writers (database) first for a consistent copy.",
      "ប្រើវាមុនធ្វើឲ្យទាន់សម័យ prune ឬផ្លាស់ទី stack។ បញ្ឈប់ម្ចាស់សរសេរ (database) ជាមុនសម្រាប់ច្បាប់ចម្លងស្របគ្នា។",
    ],
    lim: lim(
      "gen",
      "A file-level copy of a running database can be inconsistent: stop it, or use the database's own dump tool. Restore is tested only if you run the verification script.",
      "ច្បាប់ចម្លងកម្រិតឯកសារនៃ database ដែលកំពុងដំណើរការអាចមិនស្របគ្នា៖ បញ្ឈប់វា ឬប្រើឧបករណ៍ dump របស់ database ខ្លួនឯង។ ការស្តារត្រូវបានសាកល្បងតែពេលអ្នកដំណើរការស្គ្រីបផ្ទៀងផ្ទាត់។",
    ),
    input: false,
    opts: [
      ta("volumes", "Volume names, one per line.", "ឈ្មោះ volume មួយក្នុងមួយបន្ទាត់។", "pgdata\nuploads"),
      tx("dir", "./backups", "Backup directory.", "ថតបម្រុងទុក។"),
      tx("composeFile", "compose.yaml", "Compose file to copy (empty = none).", "ឯកសារ Compose ដែលត្រូវចម្លង (ទទេ = គ្មាន)។"),
      ta("images", "Images to save with docker save, one per line (optional).", "រូបភាពដែលត្រូវរក្សាដោយ docker save មួយក្នុងមួយបន្ទាត់ (ជម្រើស)។"),
      tx("helper", "alpine:3.20", "Helper image for tar.", "រូបភាពជំនួយសម្រាប់ tar។"),
      O.shell,
    ],
    s: [
      { volumes: "pgdata\nuploads" },
      { volumes: "data", dir: "D:/backups", composeFile: "", images: "myorg/app:1.4.2", shell: "powershell" },
    ],
    rel: ["docker-restore-script-generator", "docker-backup-verification-script-generator", "docker-volume-backup-script-generator"],
    refs: ["volumes", ...REFS],
    run: (o) => {
      const shell = shellOf(o);
      const vols = listOpt(o, "volumes").map((v) => dockerName("volumes", v));
      if (vols.length === 0) fail("bNoData", { what: "volume name" });
      const dir = path("dir", o.str("dir", "./backups") ?? "");
      const cf = (o.str("composeFile", "") ?? "").trim();
      const imgs = listOpt(o, "images").map((i) => plain("images", i));
      for (const i of imgs)
        if (!/^[A-Za-z0-9][A-Za-z0-9._/:@-]{0,254}$/.test(i)) fail("bBadValue", { name: "images", detail: clip(i, 30) });
      const helper = plain("helper", o.str("helper", "alpine:3.20") ?? "");
      if (!/^[A-Za-z0-9][A-Za-z0-9._/:@-]{0,254}$/.test(helper)) fail("bBadValue", { name: "helper", detail: clip(helper, 30) });
      if (shell === "bash") {
        return out(
          join(
            head(shell, "Docker backup", "Linux, macOS, WSL2, Git Bash"),
            `DIR="${dir}/$(date +%Y%m%d-%H%M%S)"`,
            'mkdir -p "$DIR"',
            cmt("Stop the services that write to these volumes first (docker compose stop) for a consistent copy."),
            `for v in ${vols.join(" ")}; do\n  docker volume inspect "$v" >/dev/null\n  docker run --rm -v "$v":/data:ro -v "$(cd "$DIR" && pwd)":/backup ${helper} tar czf "/backup/$v.tar.gz" -C /data .\n  echo "saved $v"\ndone`,
            cf && `cp ${cf} "$DIR/"`,
            ...imgs.map((i) => `docker save ${i} | gzip > "$DIR/${i.replace(/[/:@]/g, "_")}.tar.gz"`),
            '( cd "$DIR" && sha256sum * > SHA256SUMS )',
            'echo "Backup written to $DIR"',
            cmt("Next: run the backup verification script, and test a restore on another host."),
          ),
          "docker-backup.sh",
        );
      }
      return out(
        join(
          head(shell, "Docker backup", "Windows (PowerShell 5.1+ or pwsh) with Docker Desktop"),
          `$Dir = Join-Path '${dir}' (Get-Date -Format 'yyyyMMdd-HHmmss')`,
          "New-Item -ItemType Directory -Force -Path $Dir | Out-Null",
          cmt("Stop the services that write to these volumes first (docker compose stop)."),
          `foreach ($v in @(${vols.map((v) => `'${v}'`).join(", ")})) {\n  docker volume inspect $v | Out-Null\n  docker run --rm -v "\${v}:/data:ro" -v "\${Dir}:/backup" ${helper} tar czf "/backup/$v.tar.gz" -C /data .\n  Write-Host "saved $v"\n}`,
          cf && `Copy-Item '${cf}' $Dir`,
          ...imgs.map((i) => `docker save ${i} -o (Join-Path $Dir '${i.replace(/[/:@]/g, "_")}.tar')`),
          "Get-ChildItem $Dir -File | Get-FileHash -Algorithm SHA256 | ForEach-Object { \"$($_.Hash)  $(Split-Path $_.Path -Leaf)\" } | Set-Content (Join-Path $Dir 'SHA256SUMS.txt')",
          'Write-Host "Backup written to $Dir"',
        ),
        "docker-backup.ps1",
      );
    },
  }),

  "docker-restore-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបស្តារ Docker",
    ov: [
      "Writes a script that restores a volume from a .tar.gz backup into a volume that must be empty (it refuses to overwrite data), with a checksum check first.",
      "សរសេរស្គ្រីបដែលស្តារ volume ពីការបម្រុងទុក .tar.gz ទៅក្នុង volume ដែលត្រូវតែទទេ (វាបដិសេធការសរសេរជាន់ទិន្នន័យ) ដោយពិនិត្យ checksum ជាមុន។",
    ],
    use: [
      "Use it to restore on a new host or after data loss. Stop the services that use the volume.",
      "ប្រើវាដើម្បីស្តារលើ host ថ្មី ឬក្រោយបាត់បង់ទិន្នន័យ។ បញ្ឈប់សេវាដែលប្រើ volume។",
    ],
    lim: lim(
      "destroy",
      "Restoring writes into a volume. The script stops if the volume is not empty; removing the old data first is a separate decision that is not generated here. File ownership comes from the archive.",
      "ការស្តារសរសេរចូល volume។ ស្គ្រីបឈប់ប្រសិនបើ volume មិនទទេ៖ ការលុបទិន្នន័យចាស់ជាមុនជាការសម្រេចចិត្តដាច់ដោយឡែក ដែលមិនត្រូវបានបង្កើតនៅទីនេះទេ។ ម្ចាស់ឯកសារមកពីប័ណ្ណសារ។",
    ),
    input: false,
    opts: [
      tx("volume", "pgdata", "Target volume name (created if missing).", "ឈ្មោះ volume គោលដៅ (បង្កើតបើបាត់)។"),
      tx("archive", "./backups/20260101-030000/pgdata.tar.gz", "Backup archive path.", "ផ្លូវប័ណ្ណសារបម្រុងទុក។"),
      tx("helper", "alpine:3.20", "Helper image.", "រូបភាពជំនួយ។"),
      O.shell,
    ],
    s: [
      { volume: "pgdata", archive: "./backups/20260101-030000/pgdata.tar.gz" },
      { volume: "uploads", archive: "D:/backups/uploads.tar.gz", shell: "powershell" },
    ],
    rel: ["docker-backup-script-generator", "docker-backup-verification-script-generator", "docker-volume-restore-script-generator"],
    refs: ["volumes", ...REFS],
    run: (o) => {
      const shell = shellOf(o);
      const v = NAME(o, "volume", "pgdata");
      const a = path("archive", o.str("archive", "") ?? "");
      const helper = plain("helper", o.str("helper", "alpine:3.20") ?? "");
      if (!/^[A-Za-z0-9][A-Za-z0-9._/:@-]{0,254}$/.test(helper)) fail("bBadValue", { name: "helper", detail: clip(helper, 30) });
      if (shell === "bash")
        return out(
          join(
            head(shell, `Restore volume ${v}`, "Linux, macOS, WSL2, Git Bash"),
            warn(
              "Writes into the volume. It stops when the volume already holds files.",
              "Stop the services that use it first. Run the verification script on the archive before this.",
            ),
            `ARCHIVE="${a}"`,
            `[ -f "$ARCHIVE" ] || { echo "archive not found"; exit 1; }`,
            'gzip -t "$ARCHIVE"',
            `docker volume create ${v} >/dev/null`,
            `if [ -n "$(docker run --rm -v ${v}:/data ${helper} ls -A /data)" ]; then echo "volume ${v} is not empty: refusing to overwrite"; exit 1; fi`,
            `docker run --rm -v ${v}:/data -v "$(cd "$(dirname "$ARCHIVE")" && pwd)":/backup:ro ${helper} tar xzf "/backup/$(basename "$ARCHIVE")" -C /data`,
            `echo "restored ${v}"`,
            cmt("Check: docker run --rm -v " + v + ":/data " + helper + " ls -la /data"),
          ),
          "docker-restore.sh",
        );
      return out(
        join(
          head(shell, `Restore volume ${v}`, "Windows (PowerShell) with Docker Desktop"),
          warn("Writes into the volume. It stops when the volume already holds files.", "Stop the services that use it first."),
          `$Archive = (Resolve-Path '${a}').Path`,
          "$Dir = Split-Path $Archive; $File = Split-Path $Archive -Leaf",
          `docker volume create ${v} | Out-Null`,
          `$existing = docker run --rm -v ${v}:/data ${helper} ls -A /data`,
          `if ($existing) { throw "volume ${v} is not empty: refusing to overwrite" }`,
          `docker run --rm -v ${v}:/data -v "\${Dir}:/backup:ro" ${helper} tar xzf "/backup/$File" -C /data`,
          `Write-Host "restored ${v}"`,
        ),
        "docker-restore.ps1",
      );
    },
  }),

  "docker-backup-verification-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបផ្ទៀងផ្ទាត់ការបម្រុងទុក Docker",
    ov: [
      "Writes a script that verifies backups: checksum file, gzip integrity, tar listing, and a test restore into a temporary volume that is removed afterwards, with a file count.",
      "សរសេរស្គ្រីបដែលផ្ទៀងផ្ទាត់ការបម្រុងទុក៖ ឯកសារ checksum ភាពត្រឹមត្រូវ gzip បញ្ជី tar និងការស្តារសាកល្បងចូល volume បណ្តោះអាសន្នដែលត្រូវបានលុបបន្ទាប់ ជាមួយចំនួនឯកសារ។",
    ],
    use: [
      "Run it after every backup and on a schedule: a backup that was never restored is only a hope.",
      "ដំណើរការវាក្រោយការបម្រុងទុកនីមួយៗ និងតាមកាលកំណត់៖ ការបម្រុងទុកដែលមិនធ្លាប់ស្តារគ្រាន់តែជាក្តីសង្ឃឹម។",
    ],
    lim: lim(
      "gen",
      "It proves the archive can be read and unpacked, not that an application starts with the data. The temporary volume it creates has a unique name and is removed at the end.",
      "វាបញ្ជាក់ថាប័ណ្ណសារអាចអាន និងពន្លាបាន មិនមែនថាកម្មវិធីចាប់ផ្តើមជាមួយទិន្នន័យទេ។ volume បណ្តោះអាសន្នដែលវាបង្កើតមានឈ្មោះតែមួយ ហើយត្រូវបានលុបនៅចុង។",
    ),
    input: false,
    opts: [
      tx("dir", "./backups/20260101-030000", "Backup directory to verify.", "ថតបម្រុងទុកដែលត្រូវផ្ទៀងផ្ទាត់។"),
      tx("helper", "alpine:3.20", "Helper image.", "រូបភាពជំនួយ។"),
      O.shell,
    ],
    s: [{ dir: "./backups/20260101-030000" }, { dir: "D:/backups/latest", shell: "powershell" }],
    rel: ["docker-backup-script-generator", "docker-restore-script-generator", "docker-maintenance-script-generator"],
    refs: ["volumes", ...REFS],
    run: (o) => {
      const shell = shellOf(o);
      const d = path("dir", o.str("dir", "") ?? "");
      const helper = plain("helper", o.str("helper", "alpine:3.20") ?? "");
      if (!/^[A-Za-z0-9][A-Za-z0-9._/:@-]{0,254}$/.test(helper)) fail("bBadValue", { name: "helper", detail: clip(helper, 30) });
      if (shell === "bash")
        return out(
          join(
            head(shell, "Verify Docker backups", "Linux, macOS, WSL2, Git Bash"),
            `DIR="${d}"`,
            'cd "$DIR"',
            cmt("1. Checksums (written by the backup script)"),
            "sha256sum -c SHA256SUMS",
            cmt("2. Each volume archive: gzip test, then a test restore into a temporary volume"),
            `for f in *.tar.gz; do\n  gzip -t "$f"\n  tmp="verify_$(date +%s)_$$"\n  docker volume create "$tmp" >/dev/null\n  docker run --rm -v "$tmp":/data -v "$PWD":/backup:ro ${helper} tar xzf "/backup/$f" -C /data\n  n=$(docker run --rm -v "$tmp":/data ${helper} sh -c 'find /data -type f | wc -l')\n  docker volume rm "$tmp" >/dev/null\n  echo "$f OK: $n files"\ndone`,
          ),
          "docker-backup-verify.sh",
        );
      return out(
        join(
          head(shell, "Verify Docker backups", "Windows (PowerShell) with Docker Desktop"),
          `$Dir = (Resolve-Path '${d}').Path`,
          cmt("1. Checksums"),
          "Get-Content (Join-Path $Dir 'SHA256SUMS.txt') | ForEach-Object {\n  $h, $f = $_ -split '\\s+', 2\n  $actual = (Get-FileHash (Join-Path $Dir $f) -Algorithm SHA256).Hash\n  if ($actual -ne $h) { throw \"checksum mismatch: $f\" } else { Write-Host \"$f checksum OK\" }\n}",
          cmt("2. Test restore of each archive into a temporary volume"),
          `Get-ChildItem $Dir -Filter *.tar.gz | ForEach-Object {\n  $tmp = "verify_$([int](Get-Date -UFormat %s))_$PID"\n  docker volume create $tmp | Out-Null\n  docker run --rm -v "\${tmp}:/data" -v "\${Dir}:/backup:ro" ${helper} tar xzf "/backup/$($_.Name)" -C /data\n  $n = docker run --rm -v "\${tmp}:/data" ${helper} sh -c 'find /data -type f | wc -l'\n  docker volume rm $tmp | Out-Null\n  Write-Host "$($_.Name) OK: $n files"\n}`,
        ),
        "docker-backup-verify.ps1",
      );
    },
  }),

  "docker-maintenance-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបថែទាំ Docker",
    ov: [
      "Writes a maintenance script: version and info, disk usage, unhealthy and restarting containers, images older than a limit, and optional prune steps that only run when 'I understand' is ticked.",
      "សរសេរស្គ្រីបថែទាំ៖ កំណែ និងព័ត៌មាន ការប្រើថា container មិនមានសុខភាព និងចាប់ផ្តើមឡើងវិញ រូបភាពចាស់ជាងកម្រិត និងជំហាន prune ជាជម្រើសដែលដំណើរការតែពេលធីក 'I understand'។",
    ],
    use: [
      "Use it as a weekly health and tidy-up routine; pair it with the scheduled clean-up generator.",
      "ប្រើវាជាទម្លាប់សុខភាព និងរៀបចំប្រចាំសប្តាហ៍៖ ផ្គូផ្គងជាមួយកម្មវិធីបង្កើតការសម្អាតតាមកាលកំណត់។",
    ],
    lim: lim(
      "destroy",
      "The read-only checks are always safe. The prune steps are off by default, never include volumes, and use an age filter.",
      "ការពិនិត្យបានតែអានមានសុវត្ថិភាពជានិច្ច។ ជំហាន prune បិទតាមលំនាំដើម មិនរួមបញ្ចូល volume ទេ ហើយប្រើតម្រងអាយុ។",
    ),
    input: false,
    opts: [tx("until", "168h", "Age filter for prune steps.", "តម្រងអាយុសម្រាប់ជំហាន prune។"), O.force, O.shell],
    s: [{}, { until: "72h", iUnderstand: true, shell: "powershell" }],
    rel: ["docker-scheduled-cleanup-generator", "docker-cleanup-script-generator", "docker-upgrade-checklist-generator"],
    refs: REFS,
    run: (o) => {
      const shell = shellOf(o);
      const u = (o.str("until", "168h") ?? "").trim();
      if (!/^\d{1,5}h$/.test(u)) fail("bBadValue", { name: "until", detail: "hours such as 168h" });
      const force = o.bool("iUnderstand", false);
      const L = [
        head(shell, "Docker maintenance", "Linux, macOS, Windows"),
        cmt("Read-only checks"),
        "docker version",
        "docker info --format 'containers={{.Containers}} running={{.ContainersRunning}} images={{.Images}}'",
        "docker system df",
        "docker ps --filter health=unhealthy",
        "docker ps --filter status=restarting",
        "docker ps -a --filter status=exited",
      ];
      if (force)
        L.push(
          warn("The next lines delete objects older than " + u + " without asking. Volumes are not touched."),
          `docker image prune --all --force --filter until=${u}`,
          `docker container prune --force --filter until=${u}`,
          `docker builder prune --force --filter until=${u}`,
          "docker system df",
        );
      else
        L.push(
          cmt("Prune steps are not included. Tick 'I understand' to add age-filtered prune commands (volumes are never pruned here)."),
        );
      return out(
        join(
          ...L.map((x) =>
            shell === "powershell"
              ? x.replace(
                  "--format 'containers={{.Containers}} running={{.ContainersRunning}} images={{.Images}}'",
                  "--format 'containers={{.Containers}} running={{.ContainersRunning}} images={{.Images}}'",
                )
              : x,
          ),
        ),
        `docker-maintenance.${ext(shell)}`,
      );
    },
  }),

  "docker-upgrade-checklist-generator": mk({
    kh: "កម្មវិធីបង្កើតបញ្ជីត្រួតពិនិត្យការអាប់ដេត Docker",
    ov: [
      "Builds an upgrade checklist for Docker Engine or Docker Desktop: before (backup, release notes, compatibility), during, after (verification) and the way back.",
      "បង្កើតបញ្ជីត្រួតពិនិត្យការអាប់ដេតសម្រាប់ Docker Engine ឬ Docker Desktop៖ មុន (បម្រុងទុក កំណត់ចេញផ្សាយ ភាពត្រូវគ្នា) ពេល ក្រោយ (ផ្ទៀងផ្ទាត់) និងផ្លូវត្រឡប់។",
    ],
    use: ["Use it as the change ticket for a server upgrade.", "ប្រើវាជា ticket ផ្លាស់ប្តូរសម្រាប់ការអាប់ដេតម៉ាស៊ីនបម្រើ។"],
    lim: lim(
      "gen",
      "A generic checklist: read the release notes of the exact versions yourself, no version-specific breaking change is claimed here.",
      "បញ្ជីទូទៅ៖ សូមអានកំណត់ចេញផ្សាយនៃកំណែពិតប្រាកដដោយខ្លួនឯង គ្មានការផ្លាស់ប្តូរដែលធ្វើឲ្យខូចជាក់លាក់តាមកំណែត្រូវបានអះអាងនៅទីនេះទេ។",
    ),
    input: false,
    opts: [
      tx("from", "26.1", "Current version.", "កំណែបច្ចុប្បន្ន។"),
      tx("to", "28.0", "Target version.", "កំណែគោលដៅ។"),
      se("platform", ["engine", "desktop"], "engine", "Engine on a server or Docker Desktop.", "Engine លើម៉ាស៊ីនបម្រើ ឬ Docker Desktop។"),
      bo("swarm", false, "Swarm cluster.", "ចង្កោម Swarm។"),
      bo("compose", true, "Compose stacks.", "stack Compose។"),
    ],
    s: [
      { from: "26.1", to: "28.0" },
      { from: "4.30", to: "4.40", platform: "desktop", swarm: false, compose: true },
    ],
    rel: ["docker-version-compatibility-checker", "docker-backup-script-generator", "docker-deployment-rollback-script-generator"],
    refs: ["install", "cli-reference"],
    run: (o) => {
      const f = plain("from", o.str("from", "") ?? "");
      const t = plain("to", o.str("to", "") ?? "");
      for (const [n, v] of [
        ["from", f],
        ["to", t],
      ] as const)
        if (!/^[0-9][0-9A-Za-z.+-]{0,30}$/.test(v)) fail("bBadValue", { name: n, detail: clip(v, 20) });
      const eng = o.choice("platform", ["engine", "desktop"] as const, "engine") === "engine";
      const L = [
        `# Docker ${eng ? "Engine" : "Desktop"} upgrade ${f} -> ${t}`,
        "",
        "## Before",
        "- [ ] Read the release notes of every version between " + f + " and " + t + " (deprecations, removed flags, default changes)",
        "- [ ] Record the current state: docker version, docker info, docker ps -a, docker compose ls",
        "- [ ] " + BACKUP_FIRST,
        "- [ ] Export compose files, daemon.json and unit overrides to version control",
        "- [ ] Try the new version on a staging host with a copy of the data",
        "- [ ] Plan a maintenance window; tell the users",
        eng
          ? "- [ ] Check live-restore in daemon.json (containers can keep running while dockerd restarts)"
          : "- [ ] Close running work; Docker Desktop restarts its VM",
      ];
      if (o.bool("swarm", false)) L.push("- [ ] Swarm: upgrade managers one at a time, keep a quorum, drain a node before upgrading it");
      L.push(
        "",
        "## Upgrade",
        eng
          ? "- [ ] Update the package repository metadata, then install the pinned target version of docker-ce, docker-ce-cli, containerd.io, docker-buildx-plugin, docker-compose-plugin"
          : "- [ ] Install the new Docker Desktop release over the old one",
        "- [ ] Restart the service and check: docker version, docker info",
      );
      L.push(
        "",
        "## After",
        "- [ ] docker ps: every expected container is up; docker ps --filter health=unhealthy is empty",
        "- [ ] Application smoke test and log check (docker logs --since 10m)",
        o.bool("compose", true) ? "- [ ] docker compose config -q for each project; docker compose up -d only where images changed" : "",
        "- [ ] Check disk use (docker system df): older versions may keep data in a different image store",
        "- [ ] Record the new versions in your inventory",
        "",
        "## Way back",
        "- [ ] Keep the previous packages or installer",
        "- [ ] Know the downgrade command and that data written by a newer version may not open in an older one",
        "- [ ] Restore from the verified backup if the data directory was changed",
      );
      return out(`${L.filter((x) => x !== "").join("\n")}\n`, "docker-upgrade-checklist.md", {}, "text/markdown");
    },
  }),

  "docker-version-compatibility-checker": mk({
    kh: "កម្មវិធីពិនិត្យភាពត្រូវគ្នានៃកំណែ Docker",
    ov: [
      "Reads 'docker version' output (or plain versions like 'engine 24.0.7, compose 2.20.1') and tells which of a short list of well-known features your versions have or lack.",
      "អានលទ្ធផល 'docker version' (ឬកំណែធម្មតាដូចជា 'engine 24.0.7, compose 2.20.1') ហើយប្រាប់ថាមុខងារល្បីៗក្នុងបញ្ជីខ្លីណាដែលកំណែរបស់អ្នកមាន ឬខ្វះ។",
    ],
    use: [
      "Use it to see why a Compose or run option is rejected by an older engine.",
      "ប្រើវាដើម្បីមើលថាហេតុអ្វីជម្រើស Compose ឬ run ត្រូវបានបដិសេធដោយ engine ចាស់។",
    ],
    lim: lim(
      "ana",
      "The table is short, from the official release notes as the author knows them, and not complete: check the release notes of your versions before you rely on it. The tool never contacts a daemon.",
      "តារាងខ្លី មកពីកំណត់ចេញផ្សាយផ្លូវការតាមអ្វីដែលអ្នកនិពន្ធដឹង ហើយមិនពេញលេញទេ៖ សូមពិនិត្យកំណត់ចេញផ្សាយនៃកំណែរបស់អ្នកមុនពឹងផ្អែក។ ឧបករណ៍នេះមិនទាក់ទង daemon ទេ។",
    ),
    s: [
      {
        input:
          "Client:\n Version:           24.0.7\n API version:       1.43\nServer: Docker Engine - Community\n Engine:\n  Version:          24.0.7\n compose 2.21.0",
      },
      { input: "engine 20.10.17, compose 2.5.0" },
    ],
    rel: ["docker-upgrade-checklist-generator", "docker-compose-validator", "docker-health-check-generator"],
    refs: ["install", "compose-spec"],
    run: (_o, text) => {
      // the server is the engine: in full 'docker version' output the client version comes first and must not win
      const ev =
        /Server:[\s\S]*?Engine:[\s\S]*?Version:\s*v?(\d+)\.(\d+)(?:\.(\d+))?/i.exec(text) ??
        /(?:engine\s+v?|^\s*Version:\s*)(\d+)\.(\d+)(?:\.(\d+))?/im.exec(text);
      const cv =
        /compose\s+(?:version\s+)?v?(\d+)\.(\d+)(?:\.(\d+))?/i.exec(text) ??
        /Docker Compose version v?(\d+)\.(\d+)(?:\.(\d+))?/i.exec(text);
      if (!ev && !cv) fail("bNoData", { what: "Docker version" });
      const cmp = (m: RegExpExecArray | null): [number, number] | null => (m ? [Number(m[1]), Number(m[2])] : null);
      const e = cmp(ev);
      const c = cmp(cv);
      const ge = (v: [number, number] | null, a: number, b: number): string =>
        v ? (v[0] > a || (v[0] === a && v[1] >= b) ? "yes" : "no") : "unknown (no version given)";
      const F: [string, "engine" | "compose", number, number][] = [
        ["BuildKit is the default builder (Linux)", "engine", 23, 0],
        ["docker volume prune removes only anonymous volumes unless --all", "engine", 23, 0],
        ["docker buildx and docker compose plugins shipped in the packages", "engine", 23, 0],
        ["healthcheck start_interval", "engine", 25, 0],
        ["volume subpath in --mount", "engine", 26, 0],
        ["Compose v2 (docker compose) as a plugin", "compose", 2, 0],
        ["Compose 'include' element", "compose", 2, 20],
        ["Compose watch (develop.watch)", "compose", 2, 22],
        ["Compose profiles", "compose", 1, 28],
      ];
      return {
        engine: e ? `${e[0]}.${e[1]}` : "not found",
        compose: c ? `${c[0]}.${c[1]}` : "not found",
        features: F.map(([n, w, a, b]) => ({ feature: n, needs: `${w} ${a}.${b}+`, available: ge(w === "engine" ? e : c, a, b) })),
        note: "Only a short, well-known list. Read the release notes for the rest.",
      };
    },
  }),

  "docker-deployment-rollback-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបត្រឡប់ការដាក់ពង្រាយ Docker",
    ov: [
      "Writes a Compose deployment script that records the running image, deploys a new tag, waits for the health check and rolls back to the previous tag automatically when it fails.",
      "សរសេរស្គ្រីបដាក់ពង្រាយ Compose ដែលកត់ត្រារូបភាពកំពុងដំណើរការ ដាក់ពង្រាយ tag ថ្មី រង់ចាំការពិនិត្យសុខភាព ហើយត្រឡប់ទៅ tag មុនដោយស្វ័យប្រវត្តិពេលបរាជ័យ។",
    ],
    use: [
      "Use it for single-host Compose deployments where the image tag is a variable in the compose file (image: myorg/app:${TAG}).",
      "ប្រើវាសម្រាប់ការដាក់ពង្រាយ Compose លើ host តែមួយ ដែល tag រូបភាពជាអថេរក្នុងឯកសារ compose (image: myorg/app:${TAG})។",
    ],
    lim: lim(
      "gen",
      "Needs a health check on the service, and a schema or data migration is not rolled back by this script. Database changes need their own plan.",
      "ត្រូវការការពិនិត្យសុខភាពលើសេវា ហើយការផ្លាស់ប្តូរ schema ឬទិន្នន័យមិនត្រូវបានត្រឡប់ដោយស្គ្រីបនេះទេ។ ការផ្លាស់ប្តូរ database ត្រូវការផែនការផ្ទាល់ខ្លួន។",
    ),
    input: false,
    opts: [
      tx("service", "app", "Compose service name.", "ឈ្មោះសេវា Compose។"),
      tx("image", "myorg/app", "Image repository (no tag).", "ឃ្លាំងរូបភាព (គ្មាន tag)។"),
      tx("newTag", "1.5.0", "New tag.", "tag ថ្មី។"),
      tx("composeFile", "compose.yaml", "Compose file.", "ឯកសារ Compose។"),
      nu("timeout", 120, 10, 3600, "Seconds to wait for healthy.", "វិនាទីរង់ចាំឲ្យមានសុខភាព។"),
      O.shell,
    ],
    s: [
      { service: "app", image: "myorg/app", newTag: "1.5.0" },
      { service: "web", image: "registry.example.com/team/web", newTag: "2.0.1", timeout: 300, shell: "powershell" },
    ],
    rel: ["docker-upgrade-checklist-generator", "docker-health-check-generator", "docker-backup-script-generator"],
    refs: ["compose-cli", ...REFS],
    run: (o) => {
      const shell = shellOf(o);
      const svc = NAME(o, "service", "app");
      const img = plain("image", o.str("image", "") ?? "");
      if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,200}$/.test(img)) fail("bBadValue", { name: "image", detail: clip(img, 30) });
      const tag = plain("newTag", o.str("newTag", "") ?? "");
      if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(tag)) fail("bBadValue", { name: "newTag", detail: clip(tag, 30) });
      const f = path("composeFile", o.str("composeFile", "compose.yaml") ?? "");
      const to = o.int("timeout", 120, 10, 3600);
      if (shell === "bash")
        return out(
          join(
            head(shell, `Deploy ${img}:${tag} with rollback`, "Linux, macOS, WSL2, Git Bash"),
            cmt("Needs: image: " + img + ":${TAG} in " + f + " and a healthcheck on " + svc),
            `SERVICE=${svc}`,
            `NEW_TAG=${tag}`,
            `FILE=${f}`,
            `PREV_TAG="$(docker compose -f "$FILE" ps -q "$SERVICE" | head -n1 | xargs -r docker inspect --format '{{.Config.Image}}' | sed 's/.*://')"`,
            'echo "previous tag: ${PREV_TAG:-none}"',
            `TAG="$NEW_TAG" docker compose -f "$FILE" pull "$SERVICE"`,
            `TAG="$NEW_TAG" docker compose -f "$FILE" up -d "$SERVICE"`,
            `ok=0\nfor i in $(seq 1 ${Math.ceil(to / 5)}); do\n  s="$(docker compose -f "$FILE" ps -q "$SERVICE" | head -n1 | xargs -r docker inspect --format '{{.State.Health.Status}}')"\n  [ "$s" = healthy ] && { ok=1; break; }\n  sleep 5\ndone`,
            `if [ "$ok" != 1 ]; then\n  echo "new version is not healthy: rolling back to \${PREV_TAG:-none}"\n  [ -n "$PREV_TAG" ] && TAG="$PREV_TAG" docker compose -f "$FILE" up -d "$SERVICE"\n  exit 1\nfi`,
            'echo "deployed $NEW_TAG"',
          ),
          "docker-deploy-rollback.sh",
        );
      return out(
        join(
          head(shell, `Deploy ${img}:${tag} with rollback`, "Windows (PowerShell 5.1+ or pwsh) with Docker Desktop"),
          cmt("Needs: image: " + img + ":${TAG} in " + f + " and a healthcheck on " + svc),
          `$Service = '${svc}'; $New = '${tag}'; $File = '${f}'`,
          "$cid = docker compose -f $File ps -q $Service | Select-Object -First 1",
          "$Prev = if ($cid) { (docker inspect --format '{{.Config.Image}}' $cid) -replace '.*:', '' } else { '' }",
          'Write-Host "previous tag: $Prev"',
          "$env:TAG = $New",
          "docker compose -f $File pull $Service",
          "docker compose -f $File up -d $Service",
          `$ok = $false\nfor ($i = 0; $i -lt ${Math.ceil(to / 5)}; $i++) {\n  $cid = docker compose -f $File ps -q $Service | Select-Object -First 1\n  if ($cid -and (docker inspect --format '{{.State.Health.Status}}' $cid) -eq 'healthy') { $ok = $true; break }\n  Start-Sleep -Seconds 5\n}`,
          `if (-not $ok) {\n  Write-Host "new version is not healthy: rolling back to $Prev"\n  if ($Prev) { $env:TAG = $Prev; docker compose -f $File up -d $Service }\n  exit 1\n}`,
          'Write-Host "deployed $New"',
        ),
        "docker-deploy-rollback.ps1",
      );
    },
  }),
};
