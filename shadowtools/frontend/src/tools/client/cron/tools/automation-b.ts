/* Scheduled task and automation generators, part 2: file transfer, backup, log, report, notification, webhook and cache tools. */
import type { CronTool } from "../core/spec";
import { EMAIL, envName, httpUrl, invalid, lines, maskUrl, oneLine, opt, safePath, selD, shq, txt, num, bool } from "../core/c-kit";
import { cleanupLines, scriptTool, secretLines } from "../core/c-script";

const REMOTE = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:\/[A-Za-z0-9._/~+-]*$/;
const S3 = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9](\/[A-Za-z0-9._/-]*)?$/;
const remoteOf = (v: string, name: string): string => {
  const s = oneLine(v, name, 300);
  if (!REMOTE.test(s) && !S3.test(s)) invalid(`${name} must look like user@host:/path or s3://bucket/prefix`);
  return s;
};

const LIM_TRANSFER: [string, string] = [
  "Text only: nothing is copied. SSH keys are referenced by path and are never typed or stored here. Always try with DRY_RUN=1 first. Checked with bash -n.",
  "អត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានចម្លងទេ។ សោ SSH ត្រូវបានយោងតាមផ្លូវ ហើយមិនត្រូវបានវាយ ឬរក្សាទុកនៅទីនេះទេ។ សាកល្បងជាមួយ DRY_RUN=1 ជាមុនជានិច្ច។ ពិនិត្យដោយ bash -n។",
];

const upload = scriptTool({
  kh: "ឧបករណ៍បង្កើតការបញ្ជូនឯកសារឡើងតាមកាលវិភាគ",
  ov: [
    "Generates a script that uploads a file or folder with rsync over SSH, scp or the AWS CLI, with a timeout and an exit code you can alert on.",
    "បង្កើតស្គ្រីបដែលបញ្ជូនឯកសារ ឬថតឡើងដោយ rsync តាម SSH, scp ឬ AWS CLI ជាមួយ timeout និង exit code ដែលអ្នកអាចជូនដំណឹង។",
  ],
  use: [
    "Use it to ship backups or exports to a remote server or an S3 bucket every night.",
    "ប្រើដើម្បីផ្ញើការបម្រុងទុក ឬការនាំចេញទៅម៉ាស៊ីនបម្រើពីចម្ងាយ ឬ S3 bucket រាល់យប់។",
  ],
  limit: LIM_TRANSFER,
  defaultJob: "scheduled-upload",
  options: [
    selD("method", ["rsync-ssh", "scp", "aws-s3"], "rsync-ssh", ["Upload method.", "វិធីសាស្ត្របញ្ជូនឡើង។"]),
    txt("source", "/var/backups/app/", ["Absolute local path.", "ផ្លូវមូលដ្ឋានដាច់ខាត។"]),
    txt("target", "backup@storage.example.com:/srv/backups/app/", [
      "user@host:/path for rsync or scp, s3://bucket/prefix for aws-s3.",
      "user@host:/path សម្រាប់ rsync ឬ scp, s3://bucket/prefix សម្រាប់ aws-s3។",
    ]),
    txt("sshKey", "/home/backup/.ssh/id_ed25519", [
      "Path of the private key file (never its content). Empty uses the SSH agent or default key.",
      "ផ្លូវឯកសារសោឯកជន (មិនមែនខ្លឹមសាររបស់វា)។ ទទេប្រើ SSH agent ឬសោលំនាំដើម។",
    ]),
    num("timeoutSec", 3600, ["Seconds before the transfer is stopped.", "វិនាទីមុនការបញ្ជូនត្រូវបានបញ្ឈប់។"], 1, 86400),
  ],
  samples: [
    {},
    {
      jobName: "s3-offsite",
      schedule: "40 3 * * *",
      method: "aws-s3",
      source: "/var/backups/app/",
      target: "s3://example-backups/app",
      timeoutSec: 7200,
    },
  ],
  related: ["scheduled-file-transfer-generator", "scheduled-file-backup-generator", "scheduled-file-synchronization-generator"],
  refs: ["man-crontab-5", "flock"],
  bash: (o) => {
    const method = o.choice("method", ["rsync-ssh", "scp", "aws-s3"] as const, "rsync-ssh");
    const src = safePath(o.str("source", "") ?? "", "source");
    const target = remoteOf(o.str("target", "") ?? "", "target");
    const key = oneLine(o.str("sshKey", "") ?? "", "sshKey", 300);
    if (method === "aws-s3" && !S3.test(target)) invalid("target must be s3://bucket/prefix for aws-s3");
    if (method !== "aws-s3" && !REMOTE.test(target)) invalid("target must be user@host:/path for rsync and scp");
    const t = o.int("timeoutSec", 3600, 1, 86400);
    const ssh = `ssh -o BatchMode=yes -o StrictHostKeyChecking=yes${key ? ` -i ${shq(safePath(key, "sshKey", true))}` : ""}`;
    const l = [`SRC=${shq(src)}`, `TARGET=${shq(target)}`, '[ -e "$SRC" ] || { log "source $SRC does not exist"; exit 1; }'];
    if (method === "rsync-ssh")
      l.push(`timeout ${t} rsync -a --partial --timeout=60 \${DRY_RUN:+--dry-run} -e ${shq(ssh)} -- "$SRC" "$TARGET"`);
    else if (method === "scp")
      l.push(
        'if [ -n "${DRY_RUN:-}" ]; then log "dry run: would scp $SRC to $TARGET"; exit 0; fi',
        `timeout ${t} scp -r -o BatchMode=yes -o StrictHostKeyChecking=yes${key ? ` -i ${shq(safePath(key, "sshKey", true))}` : ""} -- "$SRC" "$TARGET"`,
      );
    else l.push(`timeout ${t} aws s3 sync \${DRY_RUN:+--dryrun} -- "$SRC" "$TARGET"`);
    l.push('log "upload finished"');
    return l;
  },
});

const transfer = scriptTool({
  kh: "ឧបករណ៍បង្កើតការផ្ទេរឯកសារតាមកាលវិភាគ",
  ov: [
    "Generates an rsync transfer between two hosts (pull or push) with a bandwidth limit, a lock and a dry-run switch.",
    "បង្កើតការផ្ទេរ rsync រវាងម៉ាស៊ីនពីរ (ទាញ ឬរុញ) ជាមួយដែនកំណត់កម្រិតបញ្ជូន សោ និងកុងតាក់ dry-run។",
  ],
  use: [
    "Use it to move generated files from an application server to a processing server.",
    "ប្រើដើម្បីផ្លាស់ទីឯកសារដែលបានបង្កើតពីម៉ាស៊ីនបម្រើកម្មវិធីទៅម៉ាស៊ីនបម្រើដំណើរការ។",
  ],
  limit: LIM_TRANSFER,
  defaultJob: "scheduled-transfer",
  options: [
    selD("direction", ["push", "pull"], "pull", [
      "push sends local files to the remote; pull fetches remote files.",
      "push ផ្ញើឯកសារមូលដ្ឋានទៅពីចម្ងាយ៖ pull ទាញឯកសារពីចម្ងាយ។",
    ]),
    txt("local", "/srv/incoming/", ["Absolute local directory.", "ថតមូលដ្ឋានដាច់ខាត។"]),
    txt("remote", "svc@app01.example.com:/srv/export/", ["Remote target as user@host:/path.", "គោលដៅពីចម្ងាយជា user@host:/path។"]),
    txt("sshKey", "/home/svc/.ssh/id_ed25519", ["Path of the private key file.", "ផ្លូវឯកសារសោឯកជន។"]),
    num("bandwidthKb", 0, ["Limit in KB per second (0 = unlimited).", "ដែនកំណត់ KB ក្នុងមួយវិនាទី (0 = គ្មានដែនកំណត់)។"], 0, 10_000_000),
    bool("removeSource", false, [
      "Delete source files after a successful transfer (needs the confirmation tick).",
      "លុបឯកសារប្រភពក្រោយការផ្ទេរជោគជ័យ (ត្រូវការការធីកបញ្ជាក់)។",
    ]),
  ],
  destructive: true,
  samples: [
    {},
    {
      jobName: "export-pull",
      schedule: "*/20 * * * *",
      direction: "pull",
      local: "/srv/imports/",
      remote: "svc@app01.example.com:/srv/export/",
      bandwidthKb: 2048,
      removeSource: true,
      confirm: true,
    },
  ],
  related: ["scheduled-file-upload-generator", "scheduled-file-synchronization-generator", "cron-job-lock-generator"],
  refs: ["man-crontab-5", "flock"],
  bash: (o, c) => {
    const local = safePath(o.str("local", "") ?? "", "local");
    const remote = oneLine(o.str("remote", "") ?? "", "remote", 300);
    if (!REMOTE.test(remote)) invalid("remote must look like user@host:/path");
    const key = safePath(o.str("sshKey", "") ?? "", "sshKey", true);
    const bw = o.int("bandwidthKb", 0, 0, 10_000_000);
    const rm = o.bool("removeSource", false);
    const base = `rsync -a --partial --timeout=60 \${DRY_RUN:+--dry-run} ${bw ? `--bwlimit=${bw} ` : ""}`;
    const sshOpt = shq(`ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -i ${key}`);
    const dir = o.choice("direction", ["push", "pull"] as const, "pull");
    const args = dir === "push" ? '"$LOCAL" "$REMOTE"' : '"$REMOTE" "$LOCAL"';
    const l = [
      `LOCAL=${shq(local)}`,
      `REMOTE=${shq(remote)}`,
      `${base}-e ${sshOpt}${rm && c.confirm ? " --remove-source-files" : ""} -- ${args}`,
    ];
    if (rm && !c.confirm)
      l.push("# --remove-source-files is OFF: tick the confirmation option to delete the source files after a successful transfer");
    l.push('log "transfer finished"');
    return l;
  },
});

const sync = scriptTool({
  kh: "ឧបករណ៍បង្កើតការធ្វើសមកាលកម្មឯកសារតាមកាលវិភាគ",
  ov: [
    "Generates an rsync job that keeps a destination folder equal to a source folder, with the dangerous --delete option shown only behind the confirmation.",
    "បង្កើតការងារ rsync ដែលរក្សាថតគោលដៅឲ្យស្មើនឹងថតប្រភព ដោយជម្រើស --delete ដ៏គ្រោះថ្នាក់បង្ហាញតែក្រោយការបញ្ជាក់។",
  ],
  use: ["Use it to mirror a folder to a second disk or host.", "ប្រើដើម្បីចម្លងថតទៅថាសទីពីរ ឬម៉ាស៊ីនទីពីរ។"],
  limit: [
    "Text only. A mirror with --delete removes files from the destination that no longer exist in the source, including after an accidental deletion: a sync is not a backup. Swapping source and destination is a classic mistake. Checked with bash -n.",
    "អត្ថបទប៉ុណ្ណោះ។ ការចម្លងជាមួយ --delete លុបឯកសារពីគោលដៅដែលលែងមាននៅប្រភព រួមទាំងក្រោយការលុបដោយចៃដន្យ៖ ការធ្វើសមកាលកម្មមិនមែនជាការបម្រុងទុកទេ។ ការប្តូរប្រភព និងគោលដៅគឺជាកំហុសបុរាណ។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "scheduled-sync",
  destructive: true,
  options: [
    txt("source", "/srv/www/uploads/", ["Absolute source directory.", "ថតប្រភពដាច់ខាត។"]),
    txt("destination", "/mnt/mirror/uploads/", ["Absolute destination directory.", "ថតគោលដៅដាច់ខាត។"]),
    bool("mirrorDelete", false, [
      "Make the destination an exact mirror (rsync --delete).",
      "ធ្វើឲ្យគោលដៅជាច្បាប់ចម្លងពិតប្រាកដ (rsync --delete)។",
    ]),
    txt("exclude", "*.tmp,cache/", ["Comma separated rsync exclude patterns.", "លំនាំ exclude របស់ rsync បំបែកដោយក្បៀស។"]),
  ],
  samples: [
    {},
    {
      jobName: "uploads-mirror",
      schedule: "*/30 * * * *",
      source: "/srv/www/uploads/",
      destination: "/mnt/mirror/uploads/",
      mirrorDelete: true,
      confirm: true,
      exclude: "*.tmp,.cache/",
    },
  ],
  related: ["scheduled-file-transfer-generator", "scheduled-directory-backup-generator", "scheduled-data-retention-generator"],
  refs: ["man-crontab-5", "flock"],
  bash: (o, c) => {
    const src = safePath(o.str("source", "") ?? "", "source");
    const dst = safePath(o.str("destination", "") ?? "", "destination");
    if (src === dst) invalid("source and destination are the same directory");
    const ex = (o.str("exclude", "") ?? "")
      .split(",")
      .map((s) => oneLine(s, "exclude", 100))
      .filter(Boolean);
    const del = o.bool("mirrorDelete", false);
    const l = [
      `SRC=${shq(src.replace(/\/?$/, "/"))}`,
      `DST=${shq(dst.replace(/\/?$/, "/"))}`,
      '[ -d "$SRC" ] || { log "source is not a directory"; exit 1; }',
      '[ -n "$(ls -A -- "$SRC" 2>/dev/null)" ] || { log "source is empty: refusing to sync"; exit 1; }',
    ];
    const ops = ["rsync -a --itemize-changes ${DRY_RUN:+--dry-run}", ...ex.map((e) => `--exclude=${shq(e)}`)].join(" ");
    if (del && c.confirm) l.push(`${ops} --delete -- "$SRC" "$DST"   # mirror: files removed from the source are removed here`);
    else {
      l.push(`${ops} -- "$SRC" "$DST"`);
      if (del) l.push(`# ${ops} --delete -- "$SRC" "$DST"   # confirmation not ticked: --delete is OFF`);
    }
    l.push('log "sync finished"');
    return l;
  },
});

const KEEP = (n: number) => num("keep", n, ["How many newest backups to keep.", "ចំនួនការបម្រុងទុកថ្មីបំផុតដែលត្រូវរក្សា។"], 1, 3650);
const pruneLines = (dirVar: string, pattern: string, confirm: boolean): string[] => [
  `# retention: keep the newest $KEEP, list the rest`,
  `old="$(ls -1t -- "$${dirVar}"/${pattern} 2>/dev/null | tail -n +$((KEEP + 1)) || true)"`,
  'if [ -n "$old" ]; then',
  '  log "older backups:"; printf \'%s\\n\' "$old"',
  confirm
    ? '  printf \'%s\\n\' "$old" | while IFS= read -r f; do rm -f -- "$f"; done'
    : '  # printf \'%s\\n\' "$old" | while IFS= read -r f; do rm -f -- "$f"; done   # tick the confirmation to delete',
  "fi",
];

const fileBackup = scriptTool({
  kh: "ឧបករណ៍បង្កើតការបម្រុងទុកឯកសារតាមកាលវិភាគ",
  ov: [
    "Generates a script that archives chosen files into a dated .tar.gz, writes a SHA-256 file and removes old archives beyond a count (listed first, deleted only after confirmation).",
    "បង្កើតស្គ្រីបដែលបង្ហាប់ឯកសារដែលបានជ្រើសទៅជា .tar.gz មានកាលបរិច្ឆេទ សរសេរឯកសារ SHA-256 និងលុបបណ្ណសារចាស់លើសចំនួន (រាយជាមុន លុបតែក្រោយការបញ្ជាក់)។",
  ],
  use: [
    "Use it for config files, certificates and small data that change rarely.",
    "ប្រើសម្រាប់ឯកសារកំណត់រចនាសម្ព័ន្ធ វិញ្ញាបនបត្រ និងទិន្នន័យតូចៗដែលផ្លាស់ប្តូរកម្រ។",
  ],
  limit: [
    "Text only. A backup you have never restored is a hope, not a backup: test the restore and keep a copy off the machine. Archives are not encrypted. Checked with bash -n; PowerShell not parsed here.",
    "អត្ថបទប៉ុណ្ណោះ។ ការបម្រុងទុកដែលអ្នកមិនដែលស្ដារគឺជាក្តីសង្ឃឹម មិនមែនការបម្រុងទុកទេ៖ សាកល្បងការស្ដារ ហើយរក្សាច្បាប់ចម្លងក្រៅម៉ាស៊ីន។ បណ្ណសារមិនត្រូវបានអ៊ិនគ្រីបទេ។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "scheduled-file-backup",
  destructive: true,
  options: [
    opt("files", "textarea", ["Absolute paths to include, one per line.", "ផ្លូវដាច់ខាតដែលត្រូវរួមបញ្ចូល មួយក្នុងមួយបន្ទាត់។"], {
      default: "/etc/nginx/nginx.conf\n/etc/letsencrypt/renewal",
    }),
    txt("backupDir", "/var/backups/files", ["Directory that receives the archives.", "ថតដែលទទួលបណ្ណសារ។"]),
    KEEP(14),
  ],
  samples: [
    {},
    {
      jobName: "etc-backup",
      schedule: "10 2 * * *",
      files: "/etc/ssh/sshd_config\n/etc/fstab\n/etc/crontab",
      backupDir: "/var/backups/etc",
      keep: 30,
      confirm: true,
    },
  ],
  related: ["scheduled-directory-backup-generator", "scheduled-file-upload-generator", "scheduled-data-retention-generator"],
  refs: ["man-crontab-5", "flock"],
  bash: (o, c) => {
    const files = lines(o.str("files", "") ?? "", 100).map((f) => safePath(f.trim(), "file", true));
    const dir = safePath(o.str("backupDir", "") ?? "", "backupDir");
    return [
      `BACKUP_DIR=${shq(dir)}`,
      `KEEP=${o.int("keep", 14, 1, 3650)}`,
      "FILES=(",
      ...files.map((f) => `  ${shq(f)}`),
      ")",
      'mkdir -p -- "$BACKUP_DIR"',
      'archive="$BACKUP_DIR/${JOB}-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"',
      'tar --create --gzip --file "$archive" --absolute-names -- "${FILES[@]}"',
      '( cd "$BACKUP_DIR" && sha256sum -- "$(basename "$archive")" > "$(basename "$archive").sha256" )',
      'log "created $archive ($(du -h -- "$archive" | cut -f1))"',
      ...pruneLines("BACKUP_DIR", '"${JOB}"-*.tar.gz', c.confirm),
    ];
  },
  ps: (o) => {
    const files = lines(o.str("files", "") ?? "", 100).map((f) => oneLine(f, "file", 260));
    const dir = oneLine(o.str("backupDir", "") ?? "", "backupDir", 260);
    return [
      `$Files = @(${files.map((f) => `'${f.replace(/'/g, "''")}'`).join(", ")})`,
      `$Dir = '${dir.replace(/'/g, "''")}'`,
      "New-Item -ItemType Directory -Force -Path $Dir | Out-Null",
      "$Archive = Join-Path $Dir ('{0}-{1}.zip' -f $Job, (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ'))",
      "Compress-Archive -Path $Files -DestinationPath $Archive",
      '(Get-FileHash -Algorithm SHA256 $Archive).Hash | Set-Content "$Archive.sha256"',
      'Write-Log "created $Archive"',
      "# retention: the older archives are not deleted by this script; list them with Get-ChildItem and delete by hand",
    ];
  },
});

const dirBackup = scriptTool({
  kh: "ឧបករណ៍បង្កើតការបម្រុងទុកថតតាមកាលវិភាគ",
  ov: [
    "Generates a snapshot backup of a directory: a dated folder where unchanged files are hard-linked to the previous snapshot (rsync --link-dest), so each snapshot looks complete but costs little space.",
    "បង្កើតការបម្រុងទុកបែប snapshot នៃថត៖ ថតមានកាលបរិច្ឆេទដែលឯកសារមិនផ្លាស់ប្តូរត្រូវបានភ្ជាប់ hard-link ទៅ snapshot មុន (rsync --link-dest) ដូច្នេះ snapshot នីមួយៗមើលទៅពេញលេញ ប៉ុន្តែចំណាយទំហំតិច។",
  ],
  use: [
    "Use it for application data and home directories on a disk that supports hard links.",
    "ប្រើសម្រាប់ទិន្នន័យកម្មវិធី និងថតផ្ទះលើថាសដែលគាំទ្រ hard link។",
  ],
  limit: [
    "Text only. Snapshots live on the same disk unless the destination is another disk: that protects against deletion, not against disk failure. Hard links need a Unix file system (ext4, xfs, btrfs), not FAT or most network shares. Old snapshots are listed, and deleted only after the confirmation. Checked with bash -n.",
    "អត្ថបទប៉ុណ្ណោះ។ snapshot នៅលើថាសតែមួយលុះត្រាតែគោលដៅជាថាសផ្សេង៖ នោះការពារពីការលុប មិនមែនពីថាសខូចទេ។ hard link ត្រូវការប្រព័ន្ធឯកសារ Unix (ext4, xfs, btrfs) មិនមែន FAT ឬ network share ភាគច្រើនទេ។ snapshot ចាស់ត្រូវបានរាយ ហើយលុបតែក្រោយការបញ្ជាក់។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "scheduled-directory-backup",
  destructive: true,
  options: [
    txt("source", "/srv/app/data/", ["Absolute directory to back up.", "ថតដាច់ខាតដែលត្រូវបម្រុងទុក។"]),
    txt("backupDir", "/mnt/backup/app", ["Directory that holds the snapshots.", "ថតដែលផ្ទុក snapshot។"]),
    txt("exclude", "*.log,tmp/", ["Comma separated exclude patterns.", "លំនាំ exclude បំបែកដោយក្បៀស។"]),
    KEEP(7),
  ],
  samples: [
    {},
    {
      jobName: "home-snapshots",
      schedule: "30 1 * * *",
      source: "/home/alice/",
      backupDir: "/mnt/backup/alice",
      exclude: ".cache/,node_modules/",
      keep: 14,
      confirm: true,
    },
  ],
  related: ["scheduled-file-backup-generator", "scheduled-file-synchronization-generator", "scheduled-data-retention-generator"],
  refs: ["man-crontab-5", "flock"],
  bash: (o, c) => {
    const src = safePath(o.str("source", "") ?? "", "source");
    const dir = safePath(o.str("backupDir", "") ?? "", "backupDir");
    const ex = (o.str("exclude", "") ?? "")
      .split(",")
      .map((s) => oneLine(s, "exclude", 100))
      .filter(Boolean);
    return [
      `SRC=${shq(src.replace(/\/?$/, "/"))}`,
      `BACKUP_DIR=${shq(dir)}`,
      `KEEP=${o.int("keep", 7, 1, 3650)}`,
      '[ -d "$SRC" ] || { log "source is not a directory"; exit 1; }',
      'mkdir -p -- "$BACKUP_DIR"',
      'stamp="$(date -u +%Y%m%dT%H%M%SZ)"',
      'previous="$(ls -1d -- "$BACKUP_DIR"/snap-* 2>/dev/null | tail -n 1 || true)"',
      `rsync -a --delete-excluded ${ex.map((e) => `--exclude=${shq(e)}`).join(" ")} \${previous:+--link-dest="$previous"} -- "$SRC" "$BACKUP_DIR/snap-$stamp.partial/"`,
      'mv -- "$BACKUP_DIR/snap-$stamp.partial" "$BACKUP_DIR/snap-$stamp"',
      'log "snapshot snap-$stamp created"',
      "# retention: keep the newest $KEEP snapshots",
      'old="$(ls -1d -- "$BACKUP_DIR"/snap-* 2>/dev/null | head -n -"$KEEP" || true)"',
      'if [ -n "$old" ]; then',
      '  log "older snapshots:"; printf \'%s\\n\' "$old"',
      c.confirm
        ? '  printf \'%s\\n\' "$old" | while IFS= read -r d; do rm -rf -- "$d"; done'
        : '  # printf \'%s\\n\' "$old" | while IFS= read -r d; do rm -rf -- "$d"; done   # tick the confirmation to delete',
      "fi",
    ];
  },
});

const logRotation = scriptTool({
  kh: "ឧបករណ៍បង្កើតការបង្វិលកំណត់ហេតុតាមកាលវិភាគ",
  ov: [
    "Generates a logrotate configuration for application logs (frequency, number of rotations, compression, size limit, signal after rotation) and the test commands.",
    "បង្កើតការកំណត់ logrotate សម្រាប់កំណត់ហេតុកម្មវិធី (ប្រេកង់ ចំនួនការបង្វិល ការបង្ហាប់ ដែនកំណត់ទំហំ សញ្ញាក្រោយការបង្វិល) និងពាក្យបញ្ជាសាកល្បង។",
  ],
  use: ["Use it when a job or application log grows without limit.", "ប្រើពេលកំណត់ហេតុការងារ ឬកម្មវិធីលូតលាស់គ្មានដែនកំណត់។"],
  limit: [
    "Text only. Rotation deletes the oldest rotated logs once the rotate count is exceeded: that is the intended behaviour but it is not reversible. logrotate itself is normally started by a systemd timer or /etc/cron.daily, so the crontab entry is only needed to force a run. Test with logrotate -d (debug, changes nothing).",
    "អត្ថបទប៉ុណ្ណោះ។ ការបង្វិលលុបកំណត់ហេតុបង្វិលចាស់បំផុតពេលលើសចំនួនបង្វិល៖ នោះជាឥរិយាបថដែលចង់បាន ប៉ុន្តែមិនអាចត្រឡប់វិញបានទេ។ logrotate ខ្លួនឯងជាធម្មតាត្រូវបានចាប់ផ្តើមដោយ systemd timer ឬ /etc/cron.daily ដូច្នេះបន្ទាត់ crontab ត្រូវការតែដើម្បីបង្ខំឲ្យដំណើរការ។ សាកល្បងដោយ logrotate -d (debug មិនផ្លាស់ប្តូរអ្វី)។",
  ],
  defaultJob: "app-logs",
  destructive: true,
  noLock: true,
  options: [
    txt("logPath", "/var/log/app/*.log", ["Absolute path or glob of the logs.", "ផ្លូវដាច់ខាត ឬ glob នៃកំណត់ហេតុ។"]),
    selD("frequency", ["daily", "weekly", "monthly"], "daily", ["Rotation frequency.", "ប្រេកង់ការបង្វិល។"]),
    num("rotate", 14, ["Rotated files to keep.", "ឯកសារបង្វិលដែលត្រូវរក្សា។"], 1, 3650),
    txt("maxSize", "", [
      "Rotate early when a log passes this size, for example 100M (optional).",
      "បង្វិលមុនពេលកំណត់ហេតុលើសទំហំនេះ ឧទាហរណ៍ 100M (ស្រេចចិត្ត)។",
    ]),
    bool("copytruncate", false, [
      "Copy then truncate the log instead of renaming it (for programs that cannot reopen their log; a few lines can be lost).",
      "ចម្លងរួចកាត់កំណត់ហេតុជំនួសឲ្យការប្តូរឈ្មោះ (សម្រាប់កម្មវិធីដែលមិនអាចបើកកំណត់ហេតុឡើងវិញ៖ អាចបាត់ពីរបីបន្ទាត់)។",
    ]),
    txt("postrotate", "systemctl kill -s HUP app.service", [
      "Command run after rotation to make the program reopen its log (empty for none).",
      "ពាក្យបញ្ជាដែលដំណើរការក្រោយការបង្វិល ដើម្បីឲ្យកម្មវិធីបើកកំណត់ហេតុឡើងវិញ (ទទេបើគ្មាន)។",
    ]),
  ],
  samples: [
    {},
    {
      jobName: "worker-logs",
      schedule: "5 0 * * *",
      logPath: "/var/log/worker/*.log",
      frequency: "weekly",
      rotate: 8,
      maxSize: "200M",
      copytruncate: true,
      postrotate: "",
      confirm: true,
    },
  ],
  related: ["cron-log-rotation-generator", "scheduled-log-archiving-generator", "cron-log-retention-generator"],
  refs: ["man-crontab-5", "man-cron-8"],
  bash: () => [],
  config: {
    file: "/etc/logrotate.d/<jobName>",
    lang: "conf",
    build: (o, c) => {
      const path = oneLine(o.str("logPath", "") ?? "", "logPath", 300);
      if (!path.startsWith("/") || /[\s{}"';]/.test(path) || path.split("/").includes(".."))
        invalid("logPath must be an absolute path or glob without spaces");
      const size = (o.str("maxSize", "") ?? "").trim();
      if (size && !/^\d+[kMG]?$/.test(size)) invalid("maxSize must look like 100M");
      const post = oneLine(o.str("postrotate", "") ?? "", "postrotate", 300);
      if (/[\n\r]/.test(post)) invalid("postrotate must be one line");
      const rot = o.int("rotate", 14, 1, 3650);
      const body = [
        `${path} {`,
        `    ${o.choice("frequency", ["daily", "weekly", "monthly"] as const, "daily")}`,
        `    rotate ${rot}`,
        ...(size ? [`    maxsize ${size}`] : []),
        "    missingok",
        "    notifempty",
        "    compress",
        "    delaycompress",
        o.bool("copytruncate", false) ? "    copytruncate" : "    create 0640 root adm",
        ...(post ? ["    sharedscripts", "    postrotate", `        ${post} || true`, "    endscript"] : []),
        "}",
      ];
      void c;
      return body.join("\n");
    },
  },
  cronCmd: (o, c) =>
    `/usr/sbin/logrotate --state /var/lib/logrotate/${c.job}.status /etc/logrotate.d/${c.job}${c.confirm ? "" : " --debug"}`,
  notes: [
    [
      "Test first: logrotate --debug /etc/logrotate.d/<job>. The crontab line uses --debug (no changes) until you tick the confirmation.",
      "សាកល្បងជាមុន៖ logrotate --debug /etc/logrotate.d/<job>។ បន្ទាត់ crontab ប្រើ --debug (គ្មានការផ្លាស់ប្តូរ) រហូតដល់អ្នកធីកការបញ្ជាក់។",
    ],
  ],
});

const logArchive = scriptTool({
  kh: "ឧបករណ៍បង្កើតការរក្សាទុកកំណត់ហេតុជាបណ្ណសារតាមកាលវិភាគ",
  ov: [
    "Generates a script that packs logs older than N days into a compressed archive with a checksum and deletes the originals only after the archive was verified and the confirmation is ticked.",
    "បង្កើតស្គ្រីបដែលវេចខ្ចប់កំណត់ហេតុចាស់ជាង N ថ្ងៃទៅក្នុងបណ្ណសារបង្ហាប់ជាមួយ checksum ហើយលុបដើមតែក្រោយបណ្ណសារត្រូវបានផ្ទៀងផ្ទាត់ និងការបញ្ជាក់ត្រូវបានធីក។",
  ],
  use: ["Use it to move old logs off a busy disk but keep them for audits.", "ប្រើដើម្បីផ្លាស់ទីកំណត់ហេតុចាស់ចេញពីថាសរវល់ ប៉ុន្តែរក្សាទុកសម្រាប់សវនកម្ម។"],
  limit: [
    "Text only. Files that a program still has open are skipped only by age: do not archive the current log. The listing always runs; deletion is commented out until you tick the confirmation. Checked with bash -n.",
    "អត្ថបទប៉ុណ្ណោះ។ ឯកសារដែលកម្មវិធីនៅបើកគឺរំលងតែតាមអាយុ៖ កុំរក្សាទុកកំណត់ហេតុបច្ចុប្បន្ន។ ការរាយដំណើរការជានិច្ច៖ ការលុបត្រូវបានដាក់ជាមតិយោបល់រហូតដល់អ្នកធីកការបញ្ជាក់។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "scheduled-log-archive",
  destructive: true,
  options: [
    txt("logDir", "/var/log/app", ["Directory that holds the logs.", "ថតដែលផ្ទុកកំណត់ហេតុ។"]),
    txt("pattern", "*.log.1", ["File name pattern (no slash).", "លំនាំឈ្មោះឯកសារ (គ្មានសញ្ញា /)។"]),
    num("olderThanDays", 7, ["Only files older than this many days.", "តែឯកសារចាស់ជាងចំនួនថ្ងៃនេះ។"], 1, 3650),
    txt("archiveDir", "/var/log/archive", ["Directory that receives the archives.", "ថតដែលទទួលបណ្ណសារ។"]),
  ],
  samples: [
    {},
    {
      jobName: "nginx-archive",
      schedule: "20 3 * * 0",
      logDir: "/var/log/nginx",
      pattern: "access.log.*",
      olderThanDays: 30,
      archiveDir: "/srv/log-archive/nginx",
      confirm: true,
    },
  ],
  related: ["scheduled-log-rotation-generator", "cron-log-retention-generator", "scheduled-data-retention-generator"],
  refs: ["man-crontab-5"],
  bash: (o, c) => {
    const dir = safePath(o.str("logDir", "") ?? "", "logDir");
    const pat = oneLine(o.str("pattern", "") ?? "", "pattern", 100);
    if (!pat || /[/\s]/.test(pat)) invalid("pattern must be a file name pattern without slash or spaces");
    const arch = safePath(o.str("archiveDir", "") ?? "", "archiveDir");
    return [
      `LOG_DIR=${shq(dir)}`,
      `ARCHIVE_DIR=${shq(arch)}`,
      `DAYS=${o.int("olderThanDays", 7, 1, 3650)}`,
      '[ -d "$LOG_DIR" ] || { log "log directory does not exist"; exit 1; }',
      'mkdir -p -- "$ARCHIVE_DIR"',
      `list="$(mktemp)"; trap 'rm -f "$list"' EXIT`,
      `find "$LOG_DIR" -maxdepth 1 -type f -name ${shq(pat)} -mtime +"$DAYS" -print0 > "$list"`,
      '[ -s "$list" ] || { log "nothing to archive"; exit 0; }',
      "log \"files to archive:\"; tr '\\0' '\\n' < \"$list\"",
      'archive="$ARCHIVE_DIR/${JOB}-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"',
      'tar --create --gzip --file "$archive" --null --files-from "$list" --absolute-names',
      "tar --test-label --file /dev/null 2>/dev/null || true",
      'tar --list --gzip --file "$archive" > /dev/null',
      '( cd "$ARCHIVE_DIR" && sha256sum -- "$(basename "$archive")" > "$(basename "$archive").sha256" )',
      'log "archive verified: $archive"',
      c.confirm
        ? 'xargs -0 rm -f -- < "$list"'
        : '# xargs -0 rm -f -- < "$list"   # tick the confirmation to delete the archived originals',
    ];
  },
});

const report = scriptTool({
  kh: "ឧបករណ៍បង្កើតរបាយការណ៍តាមកាលវិភាគ",
  ov: [
    "Generates a script that runs a report command, saves the output with a date and e-mails it with the local mail command.",
    "បង្កើតស្គ្រីបដែលដំណើរការពាក្យបញ្ជារបាយការណ៍ រក្សាទុកលទ្ធផលជាមួយកាលបរិច្ឆេទ ហើយផ្ញើអ៊ីមែលវាដោយពាក្យបញ្ជា mail មូលដ្ឋាន។",
  ],
  use: [
    "Use it for a daily disk, user or order summary sent to a team mailbox.",
    "ប្រើសម្រាប់សេចក្តីសង្ខេបថាស អ្នកប្រើ ឬការបញ្ជាទិញប្រចាំថ្ងៃដែលផ្ញើទៅប្រអប់សំបុត្រក្រុម។",
  ],
  limit: [
    "Text only: nothing is sent. It needs a working local mail transfer agent and the mail (mailx) command; cron itself can also mail output through MAILTO. The report command runs as the job user with the cron environment. Checked with bash -n.",
    "អត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានផ្ញើទេ។ វាត្រូវការ mail transfer agent មូលដ្ឋានដែលដំណើរការ និងពាក្យបញ្ជា mail (mailx)៖ cron ខ្លួនឯងក៏អាចផ្ញើលទ្ធផលតាម MAILTO ដែរ។ ពាក្យបញ្ជារបាយការណ៍ដំណើរការជាអ្នកប្រើការងារជាមួយបរិស្ថាន cron។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "daily-report",
  options: [
    txt("reportCommand", "df -h --output=source,pcent,target", [
      "Command whose output is the report (one line).",
      "ពាក្យបញ្ជាដែលលទ្ធផលជារបាយការណ៍ (មួយបន្ទាត់)។",
    ]),
    txt("to", "ops@example.com", ["Recipient addresses separated by commas.", "អាសយដ្ឋានអ្នកទទួលបំបែកដោយក្បៀស។"]),
    txt("subject", "Daily report", ["Subject line.", "ប្រធានបទ។"]),
    txt("reportDir", "/var/reports", ["Directory where dated copies are kept.", "ថតដែលរក្សាច្បាប់ចម្លងមានកាលបរិច្ឆេទ។"]),
  ],
  samples: [
    {},
    {
      jobName: "weekly-users",
      schedule: "0 8 * * MON",
      reportCommand: "last -n 20 -w",
      to: "ops@example.com,lead@example.com",
      subject: "Weekly logins",
      reportDir: "/var/reports/logins",
    },
  ],
  related: ["scheduled-email-notification-generator", "cron-monitoring-report-generator", "scheduled-disk-usage-check-generator"],
  refs: ["man-crontab-5"],
  bash: (o) => {
    const cmd = oneLine(o.str("reportCommand", "") ?? "", "reportCommand", 1000);
    if (!cmd) invalid("reportCommand is empty");
    const to = (o.str("to", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (to.length === 0 || to.length > 20 || to.some((a) => !EMAIL.test(a))) invalid("to must be 1 to 20 valid e-mail addresses");
    const subject = oneLine(o.str("subject", "Report") ?? "", "subject", 200);
    const dir = safePath(o.str("reportDir", "") ?? "", "reportDir");
    return [
      `REPORT_DIR=${shq(dir)}`,
      `TO=${shq(to.join(","))}`,
      `SUBJECT=${shq(subject)}`,
      `REPORT_CMD=${shq(cmd)}`,
      'mkdir -p -- "$REPORT_DIR"',
      'file="$REPORT_DIR/${JOB}-$(date -u +%Y%m%d).txt"',
      'bash -c "$REPORT_CMD" > "$file"',
      '[ -s "$file" ] || { log "the report is empty"; exit 1; }',
      'mail -s "$SUBJECT" "$TO" < "$file"',
      'log "report sent to $TO"',
    ];
  },
});

const email = scriptTool({
  kh: "ឧបករណ៍បង្កើតការជូនដំណឹងតាមអ៊ីមែលតាមកាលវិភាគ",
  ov: [
    "Generates a script that sends an e-mail with the local mail command, sendmail or curl over SMTPS, reading the SMTP password from a protected file.",
    "បង្កើតស្គ្រីបដែលផ្ញើអ៊ីមែលដោយពាក្យបញ្ជា mail មូលដ្ឋាន sendmail ឬ curl តាម SMTPS ដោយអានពាក្យសម្ងាត់ SMTP ពីឯកសារដែលការពារ។",
  ],
  use: ["Use it for scheduled reminders and notices.", "ប្រើសម្រាប់ការរំលឹក និងសេចក្តីជូនដំណឹងតាមកាលវិភាគ។"],
  limit: [
    "Text only: nothing is sent. The SMTP password is never written in the script: the script reads SMTP_USER and SMTP_PASSWORD from the protected env file, and curl receives them on standard input. Host values are checked for syntax only. Checked with bash -n.",
    "អត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានផ្ញើទេ។ ពាក្យសម្ងាត់ SMTP មិនត្រូវបានសរសេរក្នុងស្គ្រីបទេ៖ ស្គ្រីបអាន SMTP_USER និង SMTP_PASSWORD ពីឯកសារ env ដែលការពារ ហើយ curl ទទួលវាលើ standard input។ តម្លៃ host ត្រូវបានពិនិត្យតែវាក្យសម្ព័ន្ធ។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "scheduled-email",
  sensitive: true,
  options: [
    selD("method", ["mail", "sendmail", "curl-smtps"], "mail", ["How the message is sent.", "របៀបផ្ញើសារ។"]),
    txt("from", "cron@example.com", ["Sender address.", "អាសយដ្ឋានអ្នកផ្ញើ។"]),
    txt("to", "team@example.com", ["Recipient address.", "អាសយដ្ឋានអ្នកទទួល។"]),
    txt("subject", "Scheduled reminder", ["Subject line.", "ប្រធានបទ។"]),
    txt("message", "The weekly backup window starts at 02:00.", ["Message body, one line.", "ខ្លឹមសារសារ ជាមួយបន្ទាត់។"]),
    txt("smtpHost", "smtp.example.com", ["SMTP host for curl-smtps (port 465).", "ម៉ាស៊ីន SMTP សម្រាប់ curl-smtps (ច្រក 465)។"]),
  ],
  samples: [
    {},
    {
      jobName: "smtp-notice",
      schedule: "0 9 * * MON",
      method: "curl-smtps",
      from: "alerts@example.com",
      to: "ops@example.com",
      subject: "Monday check",
      message: "Please review the backup report.",
      smtpHost: "smtp.example.com",
    },
  ],
  related: ["scheduled-report-generator", "scheduled-webhook-generator", "cron-failure-notification-generator"],
  refs: ["man-crontab-5"],
  bash: (o, c) => {
    const method = o.choice("method", ["mail", "sendmail", "curl-smtps"] as const, "mail");
    const from = oneLine(o.str("from", "") ?? "", "from", 200);
    const to = oneLine(o.str("to", "") ?? "", "to", 200);
    if (!EMAIL.test(from) || !EMAIL.test(to)) invalid("from and to must be valid e-mail addresses");
    const subject = oneLine(o.str("subject", "") ?? "", "subject", 200);
    const msg = oneLine(o.str("message", "") ?? "", "message", 2000);
    const l = [`FROM=${shq(from)}`, `TO=${shq(to)}`, `SUBJECT=${shq(subject)}`, `MESSAGE=${shq(msg)}`];
    if (method === "mail") l.push('printf \'%s\\n\' "$MESSAGE" | mail -s "$SUBJECT" -r "$FROM" "$TO"');
    else if (method === "sendmail")
      l.push('printf \'From: %s\\nTo: %s\\nSubject: %s\\n\\n%s\\n\' "$FROM" "$TO" "$SUBJECT" "$MESSAGE" | /usr/sbin/sendmail -t -oi');
    else {
      const host = oneLine(o.str("smtpHost", "") ?? "", "smtpHost", 200);
      if (!/^[A-Za-z0-9.-]+$/.test(host)) invalid("smtpHost must be a host name");
      l.push(...secretLines(c.job, ["SMTP_USER", "SMTP_PASSWORD"]), `SMTP_URL=${shq(`smtps://${host}:465`)}`);
      l.push(
        'mailfile="$(mktemp)"; trap \'rm -f "$mailfile"\' EXIT',
        'printf \'From: %s\\nTo: %s\\nSubject: %s\\n\\n%s\\n\' "$FROM" "$TO" "$SUBJECT" "$MESSAGE" > "$mailfile"',
        'printf \'user = "%s:%s"\\n\' "$SMTP_USER" "$SMTP_PASSWORD" | curl --silent --show-error --ssl-reqd --url "$SMTP_URL" --mail-from "$FROM" --mail-rcpt "$TO" --upload-file "$mailfile" --config -',
      );
    }
    l.push('log "message sent to $TO"');
    return l;
  },
});

const HOOK_KINDS = ["generic", "slack", "discord", "teams"] as const;
const webhook = scriptTool({
  kh: "ឧបករណ៍បង្កើត Webhook តាមកាលវិភាគ",
  ov: [
    "Generates a script that posts a JSON message to a Slack, Discord, Microsoft Teams or generic webhook, reading the webhook URL from a protected file.",
    "បង្កើតស្គ្រីបដែលផ្ញើសារ JSON ទៅ webhook របស់ Slack, Discord, Microsoft Teams ឬ webhook ទូទៅ ដោយអាន URL webhook ពីឯកសារដែលការពារ។",
  ],
  use: [
    "Use it for scheduled announcements and for job status messages in a chat channel.",
    "ប្រើសម្រាប់សេចក្តីប្រកាសតាមកាលវិភាគ និងសារស្ថានភាពការងារក្នុងឆានែលជជែក។",
  ],
  limit: [
    "Text only: nothing is posted. A webhook URL is a secret: anyone who has it can post to the channel. The URL you type is only checked and shown masked; the script reads WEBHOOK_URL from the env file. The JSON field names follow each service's documented incoming webhook format and may change. Checked with bash -n.",
    "អត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានផ្ញើទេ។ URL webhook ជាអាថ៌កំបាំង៖ អ្នកណាមានវាអាចផ្ញើទៅឆានែល។ URL ដែលអ្នកវាយត្រូវបានពិនិត្យ និងបង្ហាញបិទបាំងប៉ុណ្ណោះ៖ ស្គ្រីបអាន WEBHOOK_URL ពីឯកសារ env។ ឈ្មោះវាល JSON តាមទម្រង់ incoming webhook ដែលបានចងក្រងរបស់សេវានីមួយៗ ហើយអាចផ្លាស់ប្តូរ។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "scheduled-webhook",
  sensitive: true,
  options: [
    selD("kind", HOOK_KINDS, "generic", ["Service format.", "ទម្រង់សេវា។"]),
    opt(
      "webhookUrl",
      "password",
      [
        "The https webhook URL (optional, only checked and masked; it is not written into the output).",
        "URL webhook https (ស្រេចចិត្ត ពិនិត្យ និងបិទបាំងប៉ុណ្ណោះ មិនត្រូវបានសរសេរក្នុងលទ្ធផលទេ)។",
      ],
      { default: "" },
    ),
    txt("urlVar", "WEBHOOK_URL", ["Variable that holds the URL in the env file.", "អថេរដែលផ្ទុក URL ក្នុងឯកសារ env។"]),
    txt("message", "Nightly job finished on $(hostname)", [
      "Message text. Shell command substitution is NOT evaluated: the text is sent as typed.",
      "អត្ថបទសារ។ ការជំនួសពាក្យបញ្ជា shell មិនត្រូវបានវាយតម្លៃទេ៖ អត្ថបទត្រូវបានផ្ញើដូចដែលវាយ។",
    ]),
  ],
  samples: [
    {},
    {
      jobName: "chat-standup",
      schedule: "55 8 * * MON-FRI",
      kind: "slack",
      webhookUrl: "https://hooks.slack.com/services/T000/B000/XXXXXXXX",
      message: "Stand-up starts in 5 minutes",
    },
  ],
  related: ["scheduled-email-notification-generator", "cron-failure-notification-generator", "scheduled-api-request-generator"],
  refs: ["man-crontab-5"],
  bash: (o, c) => {
    const kind = o.choice("kind", HOOK_KINDS, "generic");
    const raw = (o.str("webhookUrl", "") ?? "").trim();
    const masked = raw ? maskUrl(httpUrl(raw, "webhookUrl", true, true)) : "";
    const v = envName(o.str("urlVar", "WEBHOOK_URL") ?? "WEBHOOK_URL", "urlVar");
    const msg = oneLine(o.str("message", "") ?? "", "message", 1000);
    const key = kind === "slack" ? "text" : kind === "discord" ? "content" : kind === "teams" ? "text" : "message";
    return [
      ...secretLines(c.job, [v]),
      ...(masked ? [`# webhook checked: ${masked}`] : []),
      `MESSAGE=${shq(msg)}`,
      "json_escape() { printf '%s' \"$1\" | sed -e 's/\\\\/\\\\\\\\/g' -e 's/\"/\\\\\"/g' | tr -d '\\000-\\037'; }",
      `payload="$(printf '{\"${key}\":\"%s\"}' "$(json_escape "$MESSAGE")")"`,
      `printf 'url = "%s"\\n' "$${v}" | curl --silent --show-error --fail --max-time 20 --header 'Content-Type: application/json' --data-binary "$payload" --config -`,
      'log "webhook posted"',
    ];
  },
});

const cacheRefresh = scriptTool({
  kh: "ឧបករណ៍បង្កើតការធ្វើឲ្យ Cache ស្រស់តាមកាលវិភាគ",
  ov: [
    "Generates a script that warms a cache by requesting a list of URLs with limited parallelism, optionally after running a purge command.",
    "បង្កើតស្គ្រីបដែលកក់ក្តៅ cache ដោយស្នើបញ្ជី URL ជាមួយភាពស្របគ្នាមានកម្រិត ស្រេចចិត្តក្រោយដំណើរការពាក្យបញ្ជា purge។",
  ],
  use: [
    "Use it after a deploy or a cache expiry so the first visitor does not pay for a cold cache.",
    "ប្រើក្រោយ deploy ឬ cache ផុតកំណត់ ដើម្បីកុំឲ្យអ្នកទស្សនាដំបូងចំណាយលើ cache ត្រជាក់។",
  ],
  limit: [
    "Text only. Warm only URLs you own and keep the parallelism low: a warm-up can look like an attack to a rate limiter. The purge command runs exactly as typed. Checked with bash -n.",
    "អត្ថបទប៉ុណ្ណោះ។ កក់ក្តៅតែ URL ដែលអ្នកជាម្ចាស់ ហើយរក្សាភាពស្របគ្នាទាប៖ ការកក់ក្តៅអាចមើលទៅដូចការវាយប្រហារចំពោះ rate limiter។ ពាក្យបញ្ជា purge ដំណើរការដូចដែលវាយ។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "cache-warm",
  options: [
    opt("urls", "textarea", ["URLs to request, one per line.", "URL ដែលត្រូវស្នើ មួយក្នុងមួយបន្ទាត់។"], {
      default: "https://example.com/\nhttps://example.com/products\nhttps://example.com/blog",
    }),
    num("parallel", 2, ["Requests at the same time.", "សំណើក្នុងពេលតែមួយ។"], 1, 10),
    txt("purgeCommand", "", [
      "Command to run before warming (optional), for example redis-cli -n 1 flushdb.",
      "ពាក្យបញ្ជាដែលដំណើរការមុនកក់ក្តៅ (ស្រេចចិត្ត) ឧទាហរណ៍ redis-cli -n 1 flushdb។",
    ]),
  ],
  samples: [
    {},
    {
      jobName: "warm-after-deploy",
      schedule: "5 */4 * * *",
      urls: "https://shop.example.com/\nhttps://shop.example.com/sale",
      parallel: 1,
      purgeCommand: "/usr/local/bin/purge-cache",
    },
  ],
  related: ["scheduled-cache-cleanup-generator", "scheduled-http-health-check-generator", "scheduled-api-request-generator"],
  refs: ["man-crontab-5"],
  bash: (o) => {
    const urls = lines(o.str("urls", "") ?? "", 200).map((s) => httpUrl(s.trim(), "url").href);
    const purge = oneLine(o.str("purgeCommand", "") ?? "", "purgeCommand", 500);
    return [
      ...(purge ? [`PURGE_CMD=${shq(purge)}`, 'log "purging"', 'bash -c "$PURGE_CMD"'] : []),
      "URLS=(",
      ...urls.map((u) => `  ${shq(u)}`),
      ")",
      `printf '%s\\0' "\${URLS[@]}" | xargs -0 -n 1 -P ${o.int("parallel", 2, 1, 10)} curl --silent --output /dev/null --max-time 30 --write-out '%{http_code} %{url_effective}\\n'`,
      'log "warm-up finished (${#URLS[@]} URLs)"',
    ];
  },
});

const cacheCleanup = scriptTool({
  kh: "ឧបករណ៍បង្កើតការសម្អាត Cache តាមកាលវិភាគ",
  ov: [
    "Generates a guarded cleanup of old cache files: it lists the matches first and deletes only after the confirmation, never outside the given directory.",
    "បង្កើតការសម្អាតឯកសារ cache ចាស់ដោយមានការការពារ៖ វារាយការផ្គូផ្គងជាមុន ហើយលុបតែក្រោយការបញ្ជាក់ មិនដែលក្រៅថតដែលបានផ្តល់។",
  ],
  use: ["Use it for application cache directories that fill the disk.", "ប្រើសម្រាប់ថត cache របស់កម្មវិធីដែលបំពេញថាស។"],
  limit: [
    "Text only. Deleting is irreversible. The directory must be a dedicated sub-directory (system directories are refused) and the script stays on one file system (-xdev). The empty-variable guard stops rm on an unset path. Test with the listing first. Checked with bash -n.",
    "អត្ថបទប៉ុណ្ណោះ។ ការលុបមិនអាចត្រឡប់វិញបានទេ។ ថតត្រូវជាថតរងដាច់ដោយឡែក (ថតប្រព័ន្ធត្រូវបានបដិសេធ) ហើយស្គ្រីបនៅលើប្រព័ន្ធឯកសារតែមួយ (-xdev)។ ការការពារអថេរទទេបញ្ឈប់ rm លើផ្លូវដែលមិនកំណត់។ សាកល្បងដោយការរាយជាមុន។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "cache-cleanup",
  destructive: true,
  options: [
    txt("cacheDir", "/var/cache/myapp", ["Absolute cache directory.", "ថត cache ដាច់ខាត។"]),
    num("olderThanDays", 7, ["Delete files not modified for this many days.", "លុបឯកសារដែលមិនបានកែប្រែចំនួនថ្ងៃនេះ។"], 1, 3650),
    txt("namePattern", "*", ["File name pattern, for example *.cache.", "លំនាំឈ្មោះឯកសារ ឧទាហរណ៍ *.cache។"]),
  ],
  samples: [
    {},
    {
      jobName: "thumbs-cleanup",
      schedule: "25 3 * * *",
      cacheDir: "/var/cache/thumbs",
      olderThanDays: 30,
      namePattern: "*.jpg",
      confirm: true,
    },
  ],
  related: ["scheduled-temporary-file-cleanup-generator", "scheduled-cache-refresh-generator", "scheduled-data-retention-generator"],
  refs: ["man-crontab-5"],
  bash: (o, c) => {
    const dir = safePath(o.str("cacheDir", "") ?? "", "cacheDir");
    const pat = oneLine(o.str("namePattern", "*") ?? "*", "namePattern", 100);
    if (/[/\s'"`$\\]/.test(pat)) invalid("namePattern must not contain a slash, space or quote");
    return [
      `CACHE_DIR=${shq(dir)}`,
      `DAYS=${o.int("olderThanDays", 7, 1, 3650)}`,
      ...cleanupLines("the cache", "CACHE_DIR", `-name ${shq(pat)}`, c),
    ];
  },
});

export const automationMore: Record<string, CronTool> = {
  "scheduled-file-upload-generator": upload,
  "scheduled-file-transfer-generator": transfer,
  "scheduled-file-synchronization-generator": sync,
  "scheduled-file-backup-generator": fileBackup,
  "scheduled-directory-backup-generator": dirBackup,
  "scheduled-log-rotation-generator": logRotation,
  "scheduled-log-archiving-generator": logArchive,
  "scheduled-report-generator": report,
  "scheduled-email-notification-generator": email,
  "scheduled-webhook-generator": webhook,
  "scheduled-cache-refresh-generator": cacheRefresh,
  "scheduled-cache-cleanup-generator": cacheCleanup,
};
