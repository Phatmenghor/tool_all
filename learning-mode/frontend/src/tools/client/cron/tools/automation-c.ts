/* Scheduled task and automation generators, part 3: cleanup, resource checks, services, Nginx, maintenance, retention and scan tools. */
import type { CronTool } from "../core/spec";
import { bool, envName, invalid, oneLine, opt, psq, safeName, safePath, selD, shq, txt, num } from "../core/c-kit";
import { cleanupLines, scriptTool, type Gen } from "../core/c-script";

const tmpClean = scriptTool({
  kh: "ឧបករណ៍បង្កើតការសម្អាតឯកសារបណ្តោះអាសន្នតាមកាលវិភាគ",
  ov: [
    "Generates a guarded cleanup of temporary files older than N days in one dedicated directory: listing first, deletion only after the confirmation, and empty directories pruned afterwards.",
    "បង្កើតការសម្អាតឯកសារបណ្តោះអាសន្នចាស់ជាង N ថ្ងៃក្នុងថតដាច់ដោយឡែកមួយដោយមានការការពារ៖ រាយជាមុន លុបតែក្រោយការបញ្ជាក់ ហើយសម្អាតថតទទេក្រោយ។",
  ],
  use: ["Use it for upload scratch folders, export folders and build directories.", "ប្រើសម្រាប់ថត scratch របស់ការផ្ទុកឡើង ថតនាំចេញ និងថត build។"],
  limit: [
    "Text only. Deleting is irreversible. Point it at a directory used only by your application, never at /tmp itself, which is shared and is refused. Files in use by a running program are removed from the directory but stay open until closed. Checked with bash -n; PowerShell not parsed here.",
    "អត្ថបទប៉ុណ្ណោះ។ ការលុបមិនអាចត្រឡប់វិញបានទេ។ ចង្អុលវាទៅថតដែលប្រើតែដោយកម្មវិធីរបស់អ្នក មិនដែលទៅ /tmp ខ្លួនឯងទេ ដែលជាថតចែករំលែក ហើយត្រូវបានបដិសេធ។ ឯកសារដែលកំពុងប្រើដោយកម្មវិធីដែលកំពុងដំណើរការត្រូវបានយកចេញពីថត ប៉ុន្តែនៅបើករហូតដល់បិទ។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "tmp-cleanup",
  destructive: true,
  options: [
    txt("tempDir", "/var/tmp/myapp", ["Absolute dedicated directory.", "ថតដាច់ដោយឡែកដាច់ខាត។"]),
    num("olderThanDays", 3, ["Delete files not modified for this many days.", "លុបឯកសារដែលមិនបានកែប្រែចំនួនថ្ងៃនេះ។"], 1, 3650),
    txt("namePattern", "*", ["File name pattern.", "លំនាំឈ្មោះឯកសារ។"]),
  ],
  samples: [
    {},
    {
      jobName: "upload-scratch",
      schedule: "45 2 * * *",
      tempDir: "/srv/app/uploads/tmp",
      olderThanDays: 1,
      namePattern: "upload-*",
      confirm: true,
    },
  ],
  related: ["scheduled-cache-cleanup-generator", "scheduled-data-retention-generator", "scheduled-system-maintenance-generator"],
  refs: ["man-crontab-5"],
  bash: (o, c) => {
    const dir = safePath(o.str("tempDir", "") ?? "", "tempDir");
    const pat = oneLine(o.str("namePattern", "*") ?? "*", "namePattern", 100);
    if (/[/\s'"`$\\]/.test(pat)) invalid("namePattern must not contain a slash, space or quote");
    return [
      `TEMP_DIR=${shq(dir)}`,
      `DAYS=${o.int("olderThanDays", 3, 1, 3650)}`,
      ...cleanupLines("the temporary files", "TEMP_DIR", `-name ${shq(pat)}`, c),
    ];
  },
  ps: (o, c) => {
    const dir = oneLine(o.str("tempDir", "") ?? "", "tempDir", 260);
    if (/^[A-Za-z]:\\?$/.test(dir) || dir === "") invalid("tempDir must be a dedicated directory, not a drive root");
    return [
      `$Dir = ${psq(dir)}`,
      `$Cutoff = (Get-Date).AddDays(-${o.int("olderThanDays", 3, 1, 3650)})`,
      'if (-not (Test-Path -LiteralPath $Dir -PathType Container)) { throw "$Dir is not a directory" }',
      `$old = Get-ChildItem -LiteralPath $Dir -File -Recurse -Filter ${psq(oneLine(o.str("namePattern", "*") ?? "*", "namePattern", 100))} | Where-Object { $_.LastWriteTime -lt $Cutoff }`,
      '$old | ForEach-Object { Write-Log ("match: {0}" -f $_.FullName) }',
      c.confirm ? "$old | Remove-Item -Force" : "# $old | Remove-Item -Force   # tick the confirmation to delete",
    ];
  },
});

const ALERT = opt(
  "alertCommand",
  "text",
  [
    "Command run when the check fails (optional), for example logger -p cron.err -t disk 'disk is full'.",
    "ពាក្យបញ្ជាដែលដំណើរការពេលការត្រួតពិនិត្យបរាជ័យ (ស្រេចចិត្ត) ឧទាហរណ៍ logger -p cron.err -t disk 'disk is full'។",
  ],
  { default: "" },
);
const alertLines = (o: Parameters<Gen["bash"]>[0]): string[] => {
  const a = oneLine(o.str("alertCommand", "") ?? "", "alertCommand", 500);
  return a ? [`ALERT_CMD=${shq(a)}`, 'bash -c "$ALERT_CMD" || true'] : [];
};
const CHECK_LIMIT: [string, string] = [
  "Text only: nothing is measured here. The script checks the machine that runs it, at the moment it runs, and exits non-zero on failure so cron mail or your monitor can react. Checked with bash -n; PowerShell not parsed here.",
  "អត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានវាស់នៅទីនេះទេ។ ស្គ្រីបត្រួតពិនិត្យម៉ាស៊ីនដែលដំណើរការវា នៅពេលដែលវាដំណើរការ ហើយចេញដោយមិនសូន្យពេលបរាជ័យ ដើម្បីឲ្យសំបុត្រ cron ឬ monitor របស់អ្នកឆ្លើយតប។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
];

const disk = scriptTool({
  kh: "ឧបករណ៍បង្កើតការត្រួតពិនិត្យការប្រើប្រាស់ថាសតាមកាលវិភាគ",
  ov: [
    "Generates a script that compares the used percentage and the inodes of chosen mount points with a threshold and fails when one is above it.",
    "បង្កើតស្គ្រីបដែលប្រៀបធៀបភាគរយប្រើប្រាស់ និង inode នៃចំណុច mount ដែលបានជ្រើសជាមួយកម្រិត ហើយបរាជ័យពេលមួយលើសកម្រិត។",
  ],
  use: [
    "Use it to be warned before a full disk stops databases and cron jobs.",
    "ប្រើដើម្បីទទួលការព្រមានមុនថាសពេញបញ្ឈប់មូលដ្ឋានទិន្នន័យ និងការងារ cron។",
  ],
  limit: CHECK_LIMIT,
  defaultJob: "disk-usage-check",
  noLock: true,
  options: [
    txt("mounts", "/, /var, /srv/data", ["Mount points separated by commas.", "ចំណុច mount បំបែកដោយក្បៀស។"]),
    num("thresholdPercent", 85, ["Fail when usage is at or above this percentage.", "បរាជ័យពេលការប្រើប្រាស់ស្មើ ឬលើសភាគរយនេះ។"], 1, 100),
    ALERT,
  ],
  samples: [
    {},
    {
      jobName: "data-disk",
      schedule: "*/30 * * * *",
      mounts: "/srv/data",
      thresholdPercent: 90,
      alertCommand: "logger -p cron.err -t disk 'data disk above 90 percent'",
    },
  ],
  related: ["scheduled-memory-usage-check-generator", "scheduled-cpu-usage-check-generator", "cron-monitoring-script-generator"],
  refs: ["man-crontab-5"],
  bash: (o) => {
    const mounts = (o.str("mounts", "/") ?? "").split(",").map((m) => safePath(m.trim() || "/", "mount", true));
    const th = o.int("thresholdPercent", 85, 1, 100);
    return [
      `THRESHOLD=${th}`,
      `MOUNTS=(${mounts.map(shq).join(" ")})`,
      "failed=0",
      'for m in "${MOUNTS[@]}"; do',
      '  use="$(df -P -- "$m" | awk \'NR==2 { gsub("%","",$5); print $5 }\')"',
      '  inodes="$(df -Pi -- "$m" | awk \'NR==2 { gsub("%","",$5); print $5 }\')"',
      '  log "$m: ${use}% space, ${inodes:-0}% inodes"',
      '  if [ "${use:-0}" -ge "$THRESHOLD" ] || [ "${inodes:-0}" -ge "$THRESHOLD" ]; then log "ALERT: $m is above ${THRESHOLD}%"; failed=1; fi',
      "done",
      '[ "$failed" -eq 0 ] || { ' + (alertLines(o).join("; ") || "true") + "; exit 1; }",
    ];
  },
  ps: (o) => {
    const th = o.int("thresholdPercent", 85, 1, 100);
    return [
      `$Threshold = ${th}`,
      "$failed = $false",
      "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {",
      "  $used = [math]::Round(100 - ($_.FreeSpace / $_.Size * 100), 1)",
      "  Write-Log ('{0} {1}% used' -f $_.DeviceID, $used)",
      "  if ($used -ge $Threshold) { Write-Log ('ALERT: {0} is above {1}%' -f $_.DeviceID, $Threshold); $failed = $true }",
      "}",
      "if ($failed) { throw 'disk threshold exceeded' }",
    ];
  },
});

const cpu = scriptTool({
  kh: "ឧបករណ៍បង្កើតការត្រួតពិនិត្យការប្រើប្រាស់ CPU តាមកាលវិភាគ",
  ov: [
    "Generates a script that measures CPU use over a few seconds (from /proc/stat) and the load average per core and fails above a threshold.",
    "បង្កើតស្គ្រីបដែលវាស់ការប្រើប្រាស់ CPU ក្នុងរយៈពេលពីរបីវិនាទី (ពី /proc/stat) និង load average ក្នុងមួយ core ហើយបរាជ័យពេលលើសកម្រិត។",
  ],
  use: ["Use it to catch a runaway process between monitoring samples.", "ប្រើដើម្បីចាប់ដំណើរការដែលរត់គេចរវាងគំរូតាមដាន។"],
  limit: [
    "Linux only for the bash variant (it reads /proc). A single sample is noisy: alert on repeated breaches. The Windows variant uses a performance counter and was not run here. Checked with bash -n; PowerShell not parsed here.",
    "តែ Linux សម្រាប់កំណែ bash (វាអាន /proc)។ គំរូតែមួយមានសំលេងរំខាន៖ ជូនដំណឹងពេលបំពានម្តងហើយម្តងទៀត។ កំណែ Windows ប្រើ performance counter ហើយមិនបានដំណើរការនៅទីនេះទេ។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "cpu-usage-check",
  noLock: true,
  options: [
    num("thresholdPercent", 90, ["Fail when CPU use is at or above this percentage.", "បរាជ័យពេលការប្រើប្រាស់ CPU ស្មើ ឬលើសភាគរយនេះ។"], 1, 100),
    num("sampleSeconds", 5, ["Seconds to sample.", "វិនាទីសម្រាប់យកគំរូ។"], 1, 60),
    ALERT,
  ],
  samples: [
    {},
    {
      jobName: "cpu-watch",
      schedule: "*/5 * * * *",
      thresholdPercent: 80,
      sampleSeconds: 10,
      alertCommand: "logger -p cron.warning -t cpu 'cpu above 80 percent'",
    },
  ],
  related: [
    "scheduled-memory-usage-check-generator",
    "scheduled-disk-usage-check-generator",
    "cron-prometheus-metrics-configuration-generator",
  ],
  refs: ["man-crontab-5"],
  bash: (o) => [
    `THRESHOLD=${o.int("thresholdPercent", 90, 1, 100)}`,
    `SAMPLE=${o.int("sampleSeconds", 5, 1, 60)}`,
    "read -r _ u1 n1 s1 i1 w1 q1 sq1 _ < /proc/stat",
    'sleep "$SAMPLE"',
    "read -r _ u2 n2 s2 i2 w2 q2 sq2 _ < /proc/stat",
    "busy=$(( (u2+n2+s2+q2+sq2) - (u1+n1+s1+q1+sq1) ))",
    "idle=$(( (i2+w2) - (i1+w1) ))",
    "total=$(( busy + idle ))",
    'pct=0; [ "$total" -gt 0 ] && pct=$(( 100 * busy / total ))',
    'load="$(cut -d" " -f1 /proc/loadavg)"; cores="$(nproc)"',
    'log "cpu ${pct}% over ${SAMPLE}s, load $load on $cores cores"',
    'if [ "$pct" -ge "$THRESHOLD" ]; then log "ALERT: cpu above ${THRESHOLD}%"; ' + (alertLines(o).join("; ") || "true") + "; exit 1; fi",
  ],
  ps: (o) => [
    `$Threshold = ${o.int("thresholdPercent", 90, 1, 100)}`,
    `$cpu = [math]::Round((Get-Counter '\\Processor(_Total)\\% Processor Time' -SampleInterval 1 -MaxSamples ${o.int("sampleSeconds", 5, 1, 60)} | ForEach-Object { $_.CounterSamples.CookedValue } | Measure-Object -Average).Average, 1)`,
    "Write-Log ('cpu {0}%' -f $cpu)",
    "if ($cpu -ge $Threshold) { throw ('cpu above {0}%' -f $Threshold) }",
  ],
});

const mem = scriptTool({
  kh: "ឧបករណ៍បង្កើតការត្រួតពិនិត្យការប្រើប្រាស់ Memory តាមកាលវិភាគ",
  ov: [
    "Generates a script that reads MemAvailable and swap use from /proc/meminfo and fails when available memory drops below a percentage.",
    "បង្កើតស្គ្រីបដែលអាន MemAvailable និងការប្រើ swap ពី /proc/meminfo ហើយបរាជ័យពេលអង្គចងចាំដែលមានធ្លាក់ក្រោមភាគរយ។",
  ],
  use: ["Use it to be warned before the OOM killer starts ending processes.", "ប្រើដើម្បីទទួលការព្រមានមុន OOM killer ចាប់ផ្តើមបញ្ចប់ដំណើរការ។"],
  limit: [
    "Linux only for bash (it reads /proc/meminfo). MemAvailable is the kernel's estimate and includes reclaimable cache. The Windows variant was not run here. Checked with bash -n; PowerShell not parsed here.",
    "តែ Linux សម្រាប់ bash (វាអាន /proc/meminfo)។ MemAvailable គឺជាការប៉ាន់ស្មានរបស់ kernel ហើយរួមបញ្ចូល cache ដែលអាចយកមកវិញបាន។ កំណែ Windows មិនបានដំណើរការនៅទីនេះទេ។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "memory-usage-check",
  noLock: true,
  options: [
    num(
      "minAvailablePercent",
      10,
      ["Fail when available memory is below this percentage of total.", "បរាជ័យពេលអង្គចងចាំដែលមានតិចជាងភាគរយនេះនៃសរុប។"],
      1,
      99,
    ),
    ALERT,
  ],
  samples: [
    {},
    {
      jobName: "memory-watch",
      schedule: "*/10 * * * *",
      minAvailablePercent: 15,
      alertCommand: "logger -p cron.err -t memory 'low memory'",
    },
  ],
  related: ["scheduled-cpu-usage-check-generator", "scheduled-disk-usage-check-generator", "cron-monitoring-script-generator"],
  refs: ["man-crontab-5"],
  bash: (o) => [
    `MIN_AVAILABLE=${o.int("minAvailablePercent", 10, 1, 99)}`,
    "total_kb=$(awk '/^MemTotal:/ { print $2 }' /proc/meminfo)",
    "avail_kb=$(awk '/^MemAvailable:/ { print $2 }' /proc/meminfo)",
    "swap_total=$(awk '/^SwapTotal:/ { print $2 }' /proc/meminfo)",
    "swap_free=$(awk '/^SwapFree:/ { print $2 }' /proc/meminfo)",
    '[ "${total_kb:-0}" -gt 0 ] || { log "cannot read /proc/meminfo"; exit 1; }',
    "pct=$(( 100 * avail_kb / total_kb ))",
    'log "available ${pct}% ($((avail_kb / 1024)) MB of $((total_kb / 1024)) MB), swap used $(( (swap_total - swap_free) / 1024 )) MB"',
    'if [ "$pct" -lt "$MIN_AVAILABLE" ]; then log "ALERT: available memory below ${MIN_AVAILABLE}%"; ' +
      (alertLines(o).join("; ") || "true") +
      "; exit 1; fi",
  ],
  ps: (o) => [
    `$MinAvailable = ${o.int("minAvailablePercent", 10, 1, 99)}`,
    "$os = Get-CimInstance Win32_OperatingSystem",
    "$pct = [math]::Round($os.FreePhysicalMemory / $os.TotalVisibleMemorySize * 100, 1)",
    "Write-Log ('available {0}%' -f $pct)",
    "if ($pct -lt $MinAvailable) { throw ('available memory below {0}%' -f $MinAvailable) }",
  ],
});

const network = scriptTool({
  kh: "ឧបករណ៍បង្កើតការត្រួតពិនិត្យការតភ្ជាប់បណ្តាញតាមកាលវិភាគ",
  ov: [
    "Generates a script that tests TCP connectivity to host:port targets with a timeout, using only bash, without ping or nmap.",
    "បង្កើតស្គ្រីបដែលសាកល្បងការតភ្ជាប់ TCP ទៅគោលដៅ host:port ជាមួយ timeout ដោយប្រើតែ bash ដោយគ្មាន ping ឬ nmap។",
  ],
  use: [
    "Use it to watch a database, a gateway or an external API from a server.",
    "ប្រើដើម្បីតាមដានមូលដ្ឋានទិន្នន័យ gateway ឬ API ខាងក្រៅពីម៉ាស៊ីនបម្រើ។",
  ],
  limit: [
    "Text only. A successful TCP connect only proves the port accepts connections, not that the service works. Run it only against hosts you own or may test. It uses bash's /dev/tcp (bash must be built with it). Checked with bash -n; PowerShell not parsed here.",
    "អត្ថបទប៉ុណ្ណោះ។ ការតភ្ជាប់ TCP ជោគជ័យបញ្ជាក់តែថាច្រកទទួលការតភ្ជាប់ មិនមែនថាសេវាដំណើរការទេ។ ដំណើរការវាលើតែម៉ាស៊ីនដែលអ្នកជាម្ចាស់ ឬអាចសាកល្បង។ វាប្រើ /dev/tcp របស់ bash (bash ត្រូវបានបង្កើតជាមួយវា)។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "network-check",
  noLock: true,
  options: [
    opt("targets", "textarea", ["host:port per line.", "host:port មួយក្នុងមួយបន្ទាត់។"], {
      default: "db.internal.example.com:5432\n1.1.1.1:443",
    }),
    num("timeoutSec", 5, ["Connect timeout in seconds.", "timeout តភ្ជាប់ជាវិនាទី។"], 1, 60),
    ALERT,
  ],
  samples: [{}, { jobName: "gateway-check", schedule: "* * * * *", targets: "10.0.0.1:22\nmail.example.com:587", timeoutSec: 3 }],
  related: [
    "scheduled-service-health-check-generator",
    "scheduled-http-health-check-generator",
    "cron-health-check-configuration-generator",
  ],
  refs: ["man-crontab-5"],
  bash: (o) => {
    const targets = (o.str("targets", "") ?? "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (targets.length === 0 || targets.length > 50) invalid("give 1 to 50 targets as host:port");
    for (const t of targets) {
      const m = /^([A-Za-z0-9.-]{1,253}|\[[0-9A-Fa-f:]+\]):(\d{1,5})$/.exec(t);
      if (!m || +m[2] < 1 || +m[2] > 65535) invalid(`target "${t.slice(0, 60)}" must look like host:port`);
    }
    return [
      "TARGETS=(",
      ...targets.map((t) => `  ${shq(t)}`),
      ")",
      "failed=0",
      'for t in "${TARGETS[@]}"; do',
      '  host="${t%:*}"; port="${t##*:}"',
      `  if timeout ${o.int("timeoutSec", 5, 1, 60)} bash -c 'exec 3<>"/dev/tcp/$0/$1"' "$host" "$port" 2>/dev/null; then log "open: $t"; else log "UNREACHABLE: $t"; failed=1; fi`,
      "done",
      '[ "$failed" -eq 0 ] || { ' + (alertLines(o).join("; ") || "true") + "; exit 1; }",
    ];
  },
  ps: (o) => {
    const targets = (o.str("targets", "") ?? "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (targets.length === 0 || targets.length > 50) invalid("give 1 to 50 targets as host:port");
    for (const t of targets)
      if (!/^([A-Za-z0-9.-]{1,253}):(\d{1,5})$/.test(t)) invalid(`target "${t.slice(0, 60)}" must look like host:port`);
    return [
      `$Targets = @(${targets.map(psq).join(", ")})`,
      "$failed = $false",
      "foreach ($t in $Targets) {",
      "  $h, $p = $t -split ':'",
      '  if (Test-NetConnection -ComputerName $h -Port ([int]$p) -InformationLevel Quiet -WarningAction SilentlyContinue) { Write-Log "open: $t" } else { Write-Log "UNREACHABLE: $t"; $failed = $true }',
      "}",
      "if ($failed) { throw 'a target is unreachable' }",
    ];
  },
});

const ssl = scriptTool({
  kh: "ឧបករណ៍បង្កើតការត្រួតពិនិត្យការផុតកំណត់វិញ្ញាបនបត្រ SSL តាមកាលវិភាគ",
  ov: [
    "Generates a script that connects to host:443, reads the certificate end date with openssl and fails when fewer than N days remain.",
    "បង្កើតស្គ្រីបដែលតភ្ជាប់ទៅ host:443 អានកាលបរិច្ឆេទផុតកំណត់វិញ្ញាបនបត្រដោយ openssl ហើយបរាជ័យពេលនៅសល់តិចជាង N ថ្ងៃ។",
  ],
  use: [
    "Use it as a safety net for certificates that renew automatically and might silently stop.",
    "ប្រើជាសំណាញ់សុវត្ថិភាពសម្រាប់វិញ្ញាបនបត្រដែលបន្តដោយស្វ័យប្រវត្តិ ហើយអាចឈប់ដោយស្ងៀមស្ងាត់។",
  ],
  limit: [
    "Text only. It reads the certificate the server presents (including for other names if SNI is wrong) and does not validate the chain. Uses GNU date -d (not available on macOS by default). Connect only to hosts you own or may test. Checked with bash -n; PowerShell not parsed here.",
    "អត្ថបទប៉ុណ្ណោះ។ វាអានវិញ្ញាបនបត្រដែលម៉ាស៊ីនបម្រើបង្ហាញ (រួមទាំងសម្រាប់ឈ្មោះផ្សេងបើ SNI ខុស) ហើយមិនផ្ទៀងផ្ទាត់ខ្សែសង្វាក់ទេ។ ប្រើ date -d របស់ GNU (មិនមានលើ macOS តាមលំនាំដើម)។ តភ្ជាប់តែទៅម៉ាស៊ីនដែលអ្នកជាម្ចាស់ ឬអាចសាកល្បង។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "ssl-expiry-check",
  noLock: true,
  options: [
    opt("hosts", "textarea", ["Host names (optionally host:port), one per line.", "ឈ្មោះ host (ស្រេចចិត្ត host:port) មួយក្នុងមួយបន្ទាត់។"], {
      default: "example.com\nwww.example.org:443",
    }),
    num("warnDays", 21, ["Fail when this many days or fewer remain.", "បរាជ័យពេលនៅសល់ចំនួនថ្ងៃនេះ ឬតិចជាង។"], 1, 365),
    ALERT,
  ],
  samples: [
    {},
    {
      jobName: "cert-watch",
      schedule: "0 7 * * *",
      hosts: "shop.example.com\nmail.example.com:993",
      warnDays: 30,
      alertCommand: "logger -p cron.err -t cert 'certificate expires soon'",
    },
  ],
  related: ["scheduled-website-availability-check-generator", "scheduled-http-health-check-generator", "cron-monitoring-script-generator"],
  refs: ["man-crontab-5"],
  bash: (o) => {
    const hosts = (o.str("hosts", "") ?? "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (hosts.length === 0 || hosts.length > 50) invalid("give 1 to 50 hosts");
    for (const h of hosts) if (!/^[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/.test(h)) invalid(`host "${h.slice(0, 60)}" is not valid`);
    return [
      `WARN_DAYS=${o.int("warnDays", 21, 1, 365)}`,
      "HOSTS=(",
      ...hosts.map((h) => `  ${shq(h)}`),
      ")",
      "failed=0",
      'for h in "${HOSTS[@]}"; do',
      '  name="${h%%:*}"; port=443; case "$h" in *:*) port="${h##*:}";; esac',
      '  end="$(printf \'\' | timeout 15 openssl s_client -servername "$name" -connect "$name:$port" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2 || true)"',
      '  if [ -z "$end" ]; then log "CANNOT READ certificate of $h"; failed=1; continue; fi',
      '  days=$(( ($(date -d "$end" +%s) - $(date +%s)) / 86400 ))',
      '  log "$h: expires $end ($days days)"',
      '  if [ "$days" -le "$WARN_DAYS" ]; then log "ALERT: $h expires in $days days"; failed=1; fi',
      "done",
      '[ "$failed" -eq 0 ] || { ' + (alertLines(o).join("; ") || "true") + "; exit 1; }",
    ];
  },
  ps: (o) => {
    const hosts = (o.str("hosts", "") ?? "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (hosts.length === 0 || hosts.length > 50) invalid("give 1 to 50 hosts");
    for (const h of hosts) if (!/^[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/.test(h)) invalid(`host "${h.slice(0, 60)}" is not valid`);
    return [
      `$Hosts = @(${hosts.map(psq).join(", ")})`,
      `$WarnDays = ${o.int("warnDays", 21, 1, 365)}`,
      "$failed = $false",
      "foreach ($h in $Hosts) {",
      "  $name, $port = $h -split ':'; if (-not $port) { $port = 443 }",
      "  $tcp = New-Object Net.Sockets.TcpClient($name, [int]$port)",
      "  $ssl = New-Object Net.Security.SslStream($tcp.GetStream(), $false, { $true })",
      "  $ssl.AuthenticateAsClient($name)",
      "  $days = [math]::Floor(([datetime]$ssl.RemoteCertificate.GetExpirationDateString() - (Get-Date)).TotalDays)",
      "  $ssl.Dispose(); $tcp.Dispose()",
      "  Write-Log ('{0}: {1} days left' -f $h, $days)",
      "  if ($days -le $WarnDays) { $failed = $true }",
      "}",
      "if ($failed) { throw 'a certificate expires soon' }",
    ];
  },
});

const service = scriptTool({
  kh: "ឧបករណ៍បង្កើតការត្រួតពិនិត្យសុខភាពសេវាតាមកាលវិភាគ",
  ov: [
    "Generates a script that checks that systemd units are active and, only if you allow it, restarts the ones that are not.",
    "បង្កើតស្គ្រីបដែលពិនិត្យថា systemd unit សកម្ម ហើយតែពេលអ្នកអនុញ្ញាត ចាប់ផ្តើមឡើងវិញនូវ unit ដែលមិនសកម្ម។",
  ],
  use: ["Use it as a simple watchdog for a few important services.", "ប្រើជា watchdog សាមញ្ញសម្រាប់សេវាសំខាន់ៗពីរបីមុខ។"],
  limit: [
    "Text only. Automatic restarts can hide a real fault or make it worse (restart loops, lost state): prefer systemd's own Restart= and use this for alerting. Restarting is behind the confirmation. Needs systemd. Checked with bash -n; PowerShell not parsed here.",
    "អត្ថបទប៉ុណ្ណោះ។ ការចាប់ផ្តើមឡើងវិញដោយស្វ័យប្រវត្តិអាចលាក់កំហុសពិត ឬធ្វើឲ្យវាអាក្រក់ជាង (រង្វិលជុំ restart ស្ថានភាពបាត់)៖ ចូលចិត្ត Restart= របស់ systemd ខ្លួនឯង ហើយប្រើវាសម្រាប់ជូនដំណឹង។ ការចាប់ផ្តើមឡើងវិញស្ថិតក្រោយការបញ្ជាក់។ ត្រូវការ systemd។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "service-health-check",
  destructive: true,
  options: [
    txt("units", "nginx.service, postgresql.service", ["systemd units separated by commas.", "systemd unit បំបែកដោយក្បៀស។"]),
    bool("restartFailed", false, [
      "Restart a unit that is not active (needs the confirmation).",
      "ចាប់ផ្តើម unit ដែលមិនសកម្មឡើងវិញ (ត្រូវការការបញ្ជាក់)។",
    ]),
    ALERT,
  ],
  samples: [
    {},
    { jobName: "web-watchdog", schedule: "*/2 * * * *", units: "php8.3-fpm.service,nginx.service", restartFailed: true, confirm: true },
  ],
  related: ["scheduled-nginx-restart-generator", "scheduled-application-restart-generator", "cron-health-check-configuration-generator"],
  refs: ["man-crontab-5", "systemd-service"],
  bash: (o, c) => {
    const units = (o.str("units", "") ?? "")
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);
    if (units.length === 0 || units.length > 30) invalid("give 1 to 30 units");
    for (const u of units)
      if (!/^[A-Za-z0-9:_.@-]{1,200}\.(service|socket|timer|target)$/.test(u))
        invalid(`unit "${u.slice(0, 60)}" must end with .service, .socket, .timer or .target`);
    const restart = o.bool("restartFailed", false);
    return [
      "UNITS=(",
      ...units.map((u) => `  ${shq(u)}`),
      ")",
      "failed=0",
      'for u in "${UNITS[@]}"; do',
      '  if systemctl is-active --quiet "$u"; then log "active: $u"; continue; fi',
      '  log "NOT ACTIVE: $u ($(systemctl is-active "$u" || true))"; failed=1',
      ...(restart
        ? [
            c.confirm
              ? '  systemctl restart "$u" || log "restart of $u failed"'
              : '  # systemctl restart "$u"   # tick the confirmation to restart failed units',
          ]
        : []),
      "done",
      '[ "$failed" -eq 0 ] || { ' + (alertLines(o).join("; ") || "true") + "; exit 1; }",
    ];
  },
  ps: (o, c) => {
    const units = (o.str("units", "") ?? "")
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);
    for (const u of units) if (!/^[A-Za-z0-9 _.$-]{1,100}$/.test(u)) invalid(`service "${u.slice(0, 60)}" is not a Windows service name`);
    const restart = o.bool("restartFailed", false);
    return [
      `$Services = @(${units.map(psq).join(", ")})`,
      "$failed = $false",
      "foreach ($s in $Services) {",
      "  $svc = Get-Service -Name $s",
      "  if ($svc.Status -ne 'Running') { Write-Log (\"NOT RUNNING: {0}\" -f $s); $failed = $true" +
        (restart ? (c.confirm ? "; Restart-Service -Name $s" : "; # Restart-Service -Name $s   # tick the confirmation") : "") +
        ' } else { Write-Log ("running: {0}" -f $s) }',
      "}",
      "if ($failed) { throw 'a service is not running' }",
    ];
  },
});

type NginxAction = "start" | "stop" | "restart" | "reload";
const nginx = (action: NginxAction, kh: string, ovEn: string, ovKh: string): CronTool => {
  const dangerous = action !== "reload";
  return scriptTool({
    kh,
    ov: [ovEn, ovKh],
    use: [
      `Use it for a planned Nginx ${action}, for example after certificates renew.`,
      `ប្រើសម្រាប់ ${action} Nginx ដែលបានគ្រោងទុក ឧទាហរណ៍ក្រោយវិញ្ញាបនបត្របន្ត។`,
    ],
    limit: [
      `Text only: Nginx is not touched. The script always runs nginx -t first and stops if the configuration is invalid. ${action === "stop" ? "Stopping takes the site offline: it needs the confirmation and a start job to bring it back." : action === "restart" ? "A restart drops open connections; prefer reload for configuration changes." : action === "start" ? "Starting does nothing when Nginx is already running." : "Reload keeps open connections and only fails if the new configuration is invalid."} Needs systemd and root. Checked with bash -n.`,
      `អត្ថបទប៉ុណ្ណោះ៖ Nginx មិនត្រូវបានប៉ះពាល់ទេ។ ស្គ្រីបដំណើរការ nginx -t ជាមុនជានិច្ច ហើយឈប់បើការកំណត់មិនត្រឹមត្រូវ។ ${action === "stop" ? "ការបញ្ឈប់ធ្វើឲ្យគេហទំព័រក្រៅបណ្តាញ៖ វាត្រូវការការបញ្ជាក់ និងការងារ start ដើម្បីនាំវាត្រឡប់មកវិញ។" : action === "restart" ? "ការ restart ទម្លាក់ការតភ្ជាប់ដែលបើក៖ ចូលចិត្ត reload សម្រាប់ការផ្លាស់ប្តូរការកំណត់។" : action === "start" ? "ការចាប់ផ្តើមមិនធ្វើអ្វីពេល Nginx កំពុងដំណើរការ។" : "Reload រក្សាការតភ្ជាប់ដែលបើក ហើយបរាជ័យតែពេលការកំណត់ថ្មីមិនត្រឹមត្រូវ។"} ត្រូវការ systemd និង root។ ពិនិត្យដោយ bash -n។`,
    ],
    defaultJob: `nginx-${action}`,
    destructive: dangerous,
    options: [
      txt("unit", "nginx.service", ["The systemd unit name.", "ឈ្មោះ systemd unit។"]),
      num("waitSeconds", 3, ["Seconds to wait before checking that Nginx is active.", "វិនាទីដែលត្រូវរង់ចាំមុនពិនិត្យថា Nginx សកម្ម។"], 0, 120),
    ],
    samples: [
      {},
      {
        jobName: `nginx-${action}-night`,
        schedule: "15 4 * * *",
        unit: "nginx.service",
        waitSeconds: 5,
        ...(dangerous ? { confirm: true } : {}),
      },
    ],
    related: ["scheduled-nginx-reload-generator", "scheduled-service-health-check-generator", "scheduled-application-restart-generator"],
    refs: ["man-crontab-5", "systemd-service"],
    bash: (o, c) => {
      const unit = oneLine(o.str("unit", "nginx.service") ?? "", "unit", 100);
      if (!/^[A-Za-z0-9:_.@-]+\.service$/.test(unit)) invalid("unit must end with .service");
      const wait = o.int("waitSeconds", 3, 0, 120);
      const cmd = `systemctl ${action} "$UNIT"`;
      const l = [`UNIT=${shq(unit)}`, 'nginx -t 2>&1 || { log "configuration test failed: not touching Nginx"; exit 1; }'];
      if (action === "stop") {
        l.push(
          c.confirm ? cmd : `# ${cmd}   # tick the confirmation: this takes the site offline`,
          ...(c.confirm ? ['log "nginx stopped"'] : ['log "stop is commented out (confirmation not ticked)"']),
        );
        return l;
      }
      if (dangerous && !c.confirm) {
        return [...l, `# ${cmd}   # tick the confirmation to ${action}`, `log "nginx ${action} skipped (confirmation not ticked)"`];
      }
      l.push(
        action === "start" ? 'systemctl is-active --quiet "$UNIT" && { log "already running"; exit 0; }' : "",
        cmd,
        wait ? `sleep ${wait}` : "",
        'systemctl is-active --quiet "$UNIT" || { log "nginx is NOT active after the change"; exit 1; }',
        `log "nginx ${action} finished"`,
      );
      return l.filter((x) => x !== "");
    },
  });
};

const appRestart = scriptTool({
  kh: "ឧបករណ៍បង្កើតការចាប់ផ្តើមកម្មវិធីឡើងវិញតាមកាលវិភាគ",
  ov: [
    "Generates a scheduled restart of an application (systemd unit, Docker container or PM2 process) followed by a health check that fails the job if the application does not come back.",
    "បង្កើតការចាប់ផ្តើមកម្មវិធីឡើងវិញតាមកាលវិភាគ (systemd unit, Docker container ឬដំណើរការ PM2) បន្ទាប់ដោយការត្រួតពិនិត្យសុខភាពដែលធ្វើឲ្យការងារបរាជ័យបើកម្មវិធីមិនត្រឡប់មកវិញ។",
  ],
  use: [
    "Use it as a stop-gap for an application with a memory leak while you fix it.",
    "ប្រើជាដំណោះស្រាយបណ្តោះអាសន្នសម្រាប់កម្មវិធីដែលលេចធ្លាយអង្គចងចាំ ខណៈអ្នកជួសជុលវា។",
  ],
  limit: [
    "Text only. A scheduled restart interrupts users and hides the cause of a problem: schedule it for a quiet time and fix the leak. It is behind the confirmation. The health URL is called with curl after the restart; if it is empty only the process state is checked. Checked with bash -n; PowerShell not parsed here.",
    "អត្ថបទប៉ុណ្ណោះ។ ការចាប់ផ្តើមឡើងវិញតាមកាលវិភាគរំខានអ្នកប្រើ ហើយលាក់មូលហេតុនៃបញ្ហា៖ កំណត់កាលវិភាគសម្រាប់ពេលស្ងាត់ ហើយជួសជុលការលេចធ្លាយ។ វាស្ថិតក្រោយការបញ្ជាក់។ URL សុខភាពត្រូវបានហៅដោយ curl ក្រោយការចាប់ផ្តើមឡើងវិញ៖ បើវាទទេ មានតែស្ថានភាពដំណើរការត្រូវបានពិនិត្យ។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "app-restart",
  destructive: true,
  options: [
    selD("kind", ["systemd", "docker", "pm2"], "systemd", ["How the application runs.", "របៀបដែលកម្មវិធីដំណើរការ។"]),
    txt("target", "myapp.service", ["Unit name, container name or PM2 name.", "ឈ្មោះ unit ឈ្មោះ container ឬឈ្មោះ PM2។"]),
    txt("healthUrl", "http://127.0.0.1:8080/health", [
      "URL that must answer 2xx after the restart (optional).",
      "URL ដែលត្រូវតែឆ្លើយ 2xx ក្រោយការចាប់ផ្តើមឡើងវិញ (ស្រេចចិត្ត)។",
    ]),
    num("waitSeconds", 20, ["Seconds to wait for the application.", "វិនាទីដែលត្រូវរង់ចាំកម្មវិធី។"], 1, 600),
  ],
  samples: [
    {},
    {
      jobName: "worker-restart",
      schedule: "30 4 * * *",
      kind: "docker",
      target: "queue-worker",
      healthUrl: "",
      waitSeconds: 30,
      confirm: true,
    },
  ],
  related: [
    "scheduled-service-health-check-generator",
    "scheduled-nginx-restart-generator",
    "cron-graceful-shutdown-configuration-generator",
  ],
  refs: ["man-crontab-5", "systemd-service", "docker-cli"],
  bash: (o, c) => {
    const kind = o.choice("kind", ["systemd", "docker", "pm2"] as const, "systemd");
    const target = oneLine(o.str("target", "") ?? "", "target", 100);
    if (!/^[A-Za-z0-9][A-Za-z0-9:_.@-]*$/.test(target)) invalid("target may only contain letters, digits and : _ . @ -");
    const health = oneLine(o.str("healthUrl", "") ?? "", "healthUrl", 500);
    const wait = o.int("waitSeconds", 20, 1, 600);
    const restart =
      kind === "systemd" ? 'systemctl restart "$TARGET"' : kind === "docker" ? 'docker restart "$TARGET"' : 'pm2 restart "$TARGET"';
    const active =
      kind === "systemd"
        ? 'systemctl is-active --quiet "$TARGET"'
        : kind === "docker"
          ? '[ "$(docker inspect -f \'{{.State.Running}}\' "$TARGET")" = true ]'
          : 'pm2 describe "$TARGET" > /dev/null';
    const l = [
      `TARGET=${shq(target)}`,
      c.confirm ? restart : `# ${restart}   # tick the confirmation to restart`,
      `sleep ${wait}`,
      `${active} || { log "$TARGET is not running after the restart"; exit 1; }`,
    ];
    if (health) {
      if (!/^https?:\/\/[^\s'"`$\\]+$/.test(health)) invalid("healthUrl must be an http(s) URL without spaces or quotes");
      l.push(`curl --fail --silent --show-error --max-time 10 --output /dev/null ${shq(health)} || { log "health check failed"; exit 1; }`);
    }
    l.push('log "restart verified"');
    return l;
  },
  ps: (o, c) => {
    const kind = o.choice("kind", ["systemd", "docker", "pm2"] as const, "systemd");
    const target = oneLine(o.str("target", "") ?? "", "target", 100);
    if (!/^[A-Za-z0-9 _.$:@-]{1,100}$/.test(target)) invalid("target is not a valid service, container or process name");
    const act =
      kind === "systemd" ? "Restart-Service -Name $Name -Force" : kind === "docker" ? "docker restart $Name" : "pm2 restart $Name";
    const check =
      kind === "systemd"
        ? "if ((Get-Service -Name $Name).Status -ne 'Running') { throw \"$Name is not running\" }"
        : kind === "docker"
          ? "if ((docker inspect -f '{{.State.Running}}' $Name) -ne 'true') { throw \"$Name is not running\" }"
          : "pm2 describe $Name | Out-Null";
    return [
      `$Name = ${psq(target)}`,
      c.confirm ? act : `# ${act}   # tick the confirmation`,
      `Start-Sleep -Seconds ${o.int("waitSeconds", 20, 1, 600)}`,
      check,
    ];
  },
});

const maintenance = scriptTool({
  kh: "ឧបករណ៍បង្កើតការថែទាំប្រព័ន្ធតាមកាលវិភាគ",
  ov: [
    "Generates a conservative maintenance script: report pending package updates, trim the systemd journal, run fstrim and flag a required reboot. Nothing is installed or rebooted.",
    "បង្កើតស្គ្រីបថែទាំប្រុងប្រយ័ត្ន៖ រាយការណ៍ការអាប់ដេតកញ្ចប់ដែលរង់ចាំ កាត់បន្ថយ systemd journal ដំណើរការ fstrim និងបង្ហាញថាត្រូវ reboot។ គ្មានអ្វីត្រូវបានដំឡើង ឬ reboot ទេ។",
  ],
  use: ["Use it for housekeeping on a small server that is looked after by one person.", "ប្រើសម្រាប់ការថែទាំលើម៉ាស៊ីនបម្រើតូចដែលមើលថែដោយមនុស្សម្នាក់។"],
  limit: [
    "Text only. Package updates are only listed, not installed: unattended upgrades and reboots should be decided on purpose. Journal vacuuming deletes old logs and is behind the confirmation. Debian and RHEL commands are chosen by checking which package manager exists. Checked with bash -n.",
    "អត្ថបទប៉ុណ្ណោះ។ ការអាប់ដេតកញ្ចប់ត្រូវបានរាយតែប៉ុណ្ណោះ មិនត្រូវបានដំឡើងទេ៖ ការអាប់ដេតដោយខ្លួនឯង និង reboot គួរត្រូវបានសម្រេចដោយចេតនា។ ការ vacuum journal លុបកំណត់ហេតុចាស់ ហើយស្ថិតក្រោយការបញ្ជាក់។ ពាក្យបញ្ជា Debian និង RHEL ត្រូវបានជ្រើសដោយពិនិត្យថាអ្នកគ្រប់គ្រងកញ្ចប់ណាមាន។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "system-maintenance",
  destructive: true,
  options: [
    num("journalDays", 14, ["Keep this many days of journal.", "រក្សា journal ចំនួនថ្ងៃនេះ។"], 1, 3650),
    bool("fstrim", true, ["Run fstrim -av (SSD and thin-provisioned disks).", "ដំណើរការ fstrim -av (SSD និងថាស thin-provisioned)។"]),
  ],
  samples: [{}, { jobName: "weekly-housekeeping", schedule: "0 5 * * SUN", journalDays: 30, fstrim: false, confirm: true }],
  related: [
    "scheduled-temporary-file-cleanup-generator",
    "scheduled-disk-usage-check-generator",
    "scheduled-security-scan-configuration-generator",
  ],
  refs: ["man-crontab-5", "systemd-service"],
  bash: (o, c) => [
    'log "pending package updates (listing only):"',
    "if command -v apt-get > /dev/null; then apt-get -s upgrade | grep '^Inst' || true",
    "elif command -v dnf > /dev/null; then dnf -q check-update || true",
    "fi",
    `DAYS=${o.int("journalDays", 14, 1, 3650)}`,
    'log "journal size: $(journalctl --disk-usage 2>/dev/null || echo unknown)"',
    c.confirm
      ? 'journalctl --vacuum-time="${DAYS}d"'
      : '# journalctl --vacuum-time="${DAYS}d"   # tick the confirmation to delete old journal files',
    ...(o.bool("fstrim", true) ? ['fstrim -av || log "fstrim is not supported here"'] : []),
    'if [ -f /var/run/reboot-required ]; then log "REBOOT REQUIRED"; fi',
    'log "maintenance finished"',
  ],
});

const retention = scriptTool({
  kh: "ឧបករណ៍បង្កើតការកំណត់រយៈពេលរក្សាទិន្នន័យតាមកាលវិភាគ",
  ov: [
    "Generates a retention job for files: keep everything younger than N days and always keep the newest K files, even if they are old. Lists first, deletes only after the confirmation.",
    "បង្កើតការងារកំណត់រយៈពេលរក្សាសម្រាប់ឯកសារ៖ រក្សាអ្វីៗដែលក្មេងជាង N ថ្ងៃ ហើយរក្សាឯកសារ K ថ្មីបំផុតជានិច្ច ទោះបីចាស់។ រាយជាមុន លុបតែក្រោយការបញ្ជាក់។",
  ],
  use: ["Use it to enforce a retention policy on exports, dumps and uploads.", "ប្រើដើម្បីអនុវត្តគោលនយោបាយរក្សាទុកលើការនាំចេញ dump និងការផ្ទុកឡើង។"],
  limit: [
    "Text only. Deleting is irreversible and retention rules can have legal meaning: confirm the policy with its owner. The minimum count protects against an upstream job that stopped and made every file look old. Checked with bash -n; PowerShell not parsed here.",
    "អត្ថបទប៉ុណ្ណោះ។ ការលុបមិនអាចត្រឡប់វិញបានទេ ហើយច្បាប់រក្សាទុកអាចមានអត្ថន័យផ្លូវច្បាប់៖ បញ្ជាក់គោលនយោបាយជាមួយម្ចាស់របស់វា។ ចំនួនអប្បបរមាការពារការងារ upstream ដែលឈប់ ហើយធ្វើឲ្យឯកសារទាំងអស់មើលទៅចាស់។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "data-retention",
  destructive: true,
  options: [
    txt("dir", "/var/backups/exports", ["Absolute directory.", "ថតដាច់ខាត។"]),
    txt("namePattern", "*.sql.gz", ["File name pattern.", "លំនាំឈ្មោះឯកសារ។"]),
    num("retainDays", 30, ["Keep files younger than this many days.", "រក្សាឯកសារដែលក្មេងជាងចំនួនថ្ងៃនេះ។"], 1, 36500),
    num("minKeep", 5, ["Always keep at least this many newest files.", "រក្សាយ៉ាងហោចណាស់ឯកសារថ្មីបំផុតចំនួននេះជានិច្ច។"], 0, 100000),
  ],
  samples: [
    {},
    {
      jobName: "dump-retention",
      schedule: "10 5 * * *",
      dir: "/srv/dumps",
      namePattern: "app-*.dump",
      retainDays: 14,
      minKeep: 3,
      confirm: true,
    },
  ],
  related: ["scheduled-cache-cleanup-generator", "scheduled-temporary-file-cleanup-generator", "cron-log-retention-generator"],
  refs: ["man-crontab-5"],
  bash: (o, c) => {
    const dir = safePath(o.str("dir", "") ?? "", "dir");
    const pat = oneLine(o.str("namePattern", "*") ?? "*", "namePattern", 100);
    if (/[/\s'"`$\\]/.test(pat)) invalid("namePattern must not contain a slash, space or quote");
    return [
      `DIR=${shq(dir)}`,
      `DAYS=${o.int("retainDays", 30, 1, 36500)}`,
      `MIN_KEEP=${o.int("minKeep", 5, 0, 100000)}`,
      '[ -d "$DIR" ] || { log "$DIR is not a directory"; exit 1; }',
      `list="$(mktemp)"; trap 'rm -f "$list"' EXIT`,
      `# newest first; skip the newest MIN_KEEP; keep anything younger than DAYS`,
      `find "$DIR" -maxdepth 1 -type f -name ${shq(pat)} -printf '%T@ %p\\n' | sort -rn | tail -n +$((MIN_KEEP + 1)) | cut -d' ' -f2- > "$list"`,
      'cutoff="$(date -d "-${DAYS} days" +%s)"',
      'candidates="$(mktemp)"; trap \'rm -f "$list" "$candidates"\' EXIT',
      'while IFS= read -r f; do [ -n "$f" ] && [ "$(stat -c %Y -- "$f")" -lt "$cutoff" ] && printf \'%s\\n\' "$f"; done < "$list" > "$candidates" || true',
      'log "files that match the retention rule: $(wc -l < "$candidates")"; cat "$candidates"',
      c.confirm
        ? 'while IFS= read -r f; do rm -f -- "$f"; done < "$candidates"'
        : '# while IFS= read -r f; do rm -f -- "$f"; done < "$candidates"   # tick the confirmation to delete',
    ];
  },
  ps: (o, c) => {
    const dir = oneLine(o.str("dir", "") ?? "", "dir", 260);
    if (!dir || /^[A-Za-z]:\\?$/.test(dir)) invalid("dir must be a dedicated directory");
    return [
      `$Dir = ${psq(dir)}`,
      `$Cutoff = (Get-Date).AddDays(-${o.int("retainDays", 30, 1, 36500)})`,
      `$Files = Get-ChildItem -LiteralPath $Dir -File -Filter ${psq(oneLine(o.str("namePattern", "*") ?? "*", "namePattern", 100))} | Sort-Object LastWriteTime -Descending`,
      `$Old = $Files | Select-Object -Skip ${o.int("minKeep", 5, 0, 100000)} | Where-Object { $_.LastWriteTime -lt $Cutoff }`,
      "$Old | ForEach-Object { Write-Log ('match: {0}' -f $_.FullName) }",
      c.confirm ? "$Old | Remove-Item -Force" : "# $Old | Remove-Item -Force   # tick the confirmation to delete",
    ];
  },
});

const SCANNERS = ["clamav", "lynis", "trivy-fs", "rkhunter"] as const;
const securityScan = scriptTool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ការស្កេនសុវត្ថិភាពតាមកាលវិភាគ",
  ov: [
    "Generates a scheduled scan of this host with a common open-source scanner (ClamAV, Lynis, Trivy filesystem mode or rkhunter), saving a dated report and failing when it finds something.",
    "បង្កើតការស្កេនម៉ាស៊ីននេះតាមកាលវិភាគដោយ scanner ប្រភពបើកចំហទូទៅ (ClamAV, Lynis, Trivy ក្នុងរបៀបប្រព័ន្ធឯកសារ ឬ rkhunter) រក្សាទុករបាយការណ៍មានកាលបរិច្ឆេទ ហើយបរាជ័យពេលរកឃើញអ្វីមួយ។",
  ],
  use: ["Use it for a baseline of regular scans on servers you administer.", "ប្រើសម្រាប់មូលដ្ឋានការស្កេនទៀងទាត់លើម៉ាស៊ីនបម្រើដែលអ្នកគ្រប់គ្រង។"],
  limit: [
    "Text only: no scanner is installed or run here. Scan only systems you own or are authorised to test. Scanners need up-to-date signature data, can use a lot of CPU and disk I/O (the job runs with nice and ionice), and report possible findings that need human review. Option flags follow each tool's documentation and can differ between versions. Checked with bash -n.",
    "អត្ថបទប៉ុណ្ណោះ៖ គ្មាន scanner ត្រូវបានដំឡើង ឬដំណើរការនៅទីនេះទេ។ ស្កេនតែប្រព័ន្ធដែលអ្នកជាម្ចាស់ ឬមានសិទ្ធិសាកល្បង។ scanner ត្រូវការទិន្នន័យ signature ទាន់សម័យ អាចប្រើ CPU និង disk I/O ច្រើន (ការងារដំណើរការជាមួយ nice និង ionice) ហើយរាយការណ៍ការរកឃើញដែលអាចមានដែលត្រូវការការពិនិត្យដោយមនុស្ស។ ជម្រើសតាមឯកសាររបស់ឧបករណ៍នីមួយៗ ហើយអាចខុសគ្នាតាមកំណែ។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "security-scan",
  options: [
    selD("scanner", SCANNERS, "clamav", ["Which scanner to call.", "scanner ណាដែលត្រូវហៅ។"]),
    txt("scanPath", "/srv", ["Absolute path to scan (ClamAV and Trivy).", "ផ្លូវដាច់ខាតដែលត្រូវស្កេន (ClamAV និង Trivy)។"]),
    txt("reportDir", "/var/log/security-scans", ["Directory for the dated reports.", "ថតសម្រាប់របាយការណ៍មានកាលបរិច្ឆេទ។"]),
  ],
  samples: [{}, { jobName: "weekly-lynis", schedule: "0 3 * * SUN", scanner: "lynis", scanPath: "/", reportDir: "/var/log/lynis-reports" }],
  related: ["scheduled-system-maintenance-generator", "cron-security-checklist-generator", "cron-job-security-analyzer"],
  refs: ["man-crontab-5"],
  bash: (o) => {
    const sc = o.choice("scanner", SCANNERS, "clamav");
    const path = safePath(o.str("scanPath", "/srv") ?? "/srv", "scanPath", true);
    const dir = safePath(o.str("reportDir", "") ?? "", "reportDir");
    const cmd: Record<(typeof SCANNERS)[number], string> = {
      clamav: 'nice -n 19 ionice -c3 clamscan --recursive --infected --no-summary -- "$SCAN_PATH" > "$report" || rc=$?',
      lynis: 'nice -n 19 ionice -c3 lynis audit system --cronjob --quiet --logfile "$report" || rc=$?',
      "trivy-fs":
        'nice -n 19 ionice -c3 trivy fs --exit-code 1 --severity HIGH,CRITICAL --quiet --output "$report" -- "$SCAN_PATH" || rc=$?',
      rkhunter: 'nice -n 19 ionice -c3 rkhunter --check --skip-keypress --report-warnings-only --logfile "$report" || rc=$?',
    };
    return [
      `SCAN_PATH=${shq(path)}`,
      `REPORT_DIR=${shq(dir)}`,
      'mkdir -p -- "$REPORT_DIR"',
      'report="$REPORT_DIR/${JOB}-$(date -u +%Y%m%d).txt"',
      "rc=0",
      cmd[sc],
      'log "report: $report (exit $rc)"',
      sc === "clamav" ? "# ClamAV exits 1 when an infected file is found, 2 on error" : "",
      '[ "$rc" -eq 0 ]',
    ].filter((x) => x !== "");
  },
});

export const automationOps: Record<string, CronTool> = {
  "scheduled-temporary-file-cleanup-generator": tmpClean,
  "scheduled-disk-usage-check-generator": disk,
  "scheduled-cpu-usage-check-generator": cpu,
  "scheduled-memory-usage-check-generator": mem,
  "scheduled-network-connectivity-check-generator": network,
  "scheduled-ssl-certificate-expiry-check-generator": ssl,
  "scheduled-service-health-check-generator": service,
  "scheduled-nginx-start-generator": nginx(
    "start",
    "ឧបករណ៍បង្កើតការចាប់ផ្តើម Nginx តាមកាលវិភាគ",
    "Generates a scheduled Nginx start that tests the configuration first and verifies the service is active afterwards.",
    "បង្កើតការចាប់ផ្តើម Nginx តាមកាលវិភាគដែលសាកល្បងការកំណត់ជាមុន ហើយផ្ទៀងផ្ទាត់ថាសេវាសកម្មក្រោយ។",
  ),
  "scheduled-nginx-stop-generator": nginx(
    "stop",
    "ឧបករណ៍បង្កើតការបញ្ឈប់ Nginx តាមកាលវិភាគ",
    "Generates a scheduled Nginx stop for a planned maintenance window; the stop command stays commented out until you confirm.",
    "បង្កើតការបញ្ឈប់ Nginx តាមកាលវិភាគសម្រាប់បង្អួចថែទាំដែលបានគ្រោង៖ ពាក្យបញ្ជាបញ្ឈប់នៅជាមតិយោបល់រហូតដល់អ្នកបញ្ជាក់។",
  ),
  "scheduled-nginx-restart-generator": nginx(
    "restart",
    "ឧបករណ៍បង្កើតការចាប់ផ្តើម Nginx ឡើងវិញតាមកាលវិភាគ",
    "Generates a scheduled Nginx restart that tests the configuration first and checks the service afterwards.",
    "បង្កើតការចាប់ផ្តើម Nginx ឡើងវិញតាមកាលវិភាគដែលសាកល្បងការកំណត់ជាមុន ហើយពិនិត្យសេវាក្រោយ។",
  ),
  "scheduled-nginx-reload-generator": nginx(
    "reload",
    "ឧបករណ៍បង្កើតការ Reload Nginx តាមកាលវិភាគ",
    "Generates a scheduled Nginx reload (new configuration or renewed certificates, no dropped connections) after a configuration test.",
    "បង្កើតការ reload Nginx តាមកាលវិភាគ (ការកំណត់ថ្មី ឬវិញ្ញាបនបត្របន្ត ដោយមិនទម្លាក់ការតភ្ជាប់) ក្រោយការសាកល្បងការកំណត់។",
  ),
  "scheduled-application-restart-generator": appRestart,
  "scheduled-system-maintenance-generator": maintenance,
  "scheduled-data-retention-generator": retention,
  "scheduled-security-scan-configuration-generator": securityScan,
};
void envName;
void safeName;
