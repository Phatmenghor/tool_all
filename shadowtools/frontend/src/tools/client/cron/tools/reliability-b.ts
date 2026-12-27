/* Reliability and security, part 2: script generators (timeout, retry, backoff, lock, idempotency, recovery, dependency, window). */
import type { CronTool } from "../core/spec";
import { bool, invalid, num, oneLine, opt, selD, shq, txt } from "../core/c-kit";
import { scriptTool } from "../core/c-script";
import { reliabilityCfg } from "./reliability-c";

const SH: [string, string] = [
  "Text only: nothing is run. Shell output was checked with bash -n; shellcheck and PowerShell were not available when this tool was tested. The wrapper adds protection around your command but cannot make a non-idempotent command safe to repeat.",
  "អត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានដំណើរការទេ។ លទ្ធផល shell ត្រូវបានពិនិត្យដោយ bash -n៖ shellcheck និង PowerShell មិនមាននៅពេលសាកល្បងឧបករណ៍នេះទេ។ ស្គ្រីបរុំបន្ថែមការការពារជុំវិញពាក្យបញ្ជារបស់អ្នក ប៉ុន្តែមិនអាចធ្វើឲ្យពាក្យបញ្ជាដែលមិន idempotent សុវត្ថិភាពក្នុងការធ្វើម្តងទៀតបានទេ។",
];
import { CMD, cmdOf } from "../core/c-cmd";
const refs = ["man-crontab-5", "flock"];

const timeoutGen = scriptTool({
  kh: "ឧបករណ៍បង្កើត Timeout របស់ការងារ Cron",
  ov: [
    "Generates a wrapper that stops a job after a time limit: TERM first, then KILL after a grace period, with the exit code reported (124 timed out, 137 killed).",
    "បង្កើតស្គ្រីបរុំដែលបញ្ឈប់ការងារក្រោយដែនកំណត់ពេល៖ TERM មុន បន្ទាប់មក KILL ក្រោយរយៈពេលអត់ធ្មត់ ជាមួយ exit code ដែលបានរាយការណ៍ (124 អស់ពេល 137 ត្រូវបានសម្លាប់)។",
  ],
  use: [
    "Use it so a hung job cannot hold locks, connections or the next run forever.",
    "ប្រើដើម្បីកុំឲ្យការងារព្យួរកាន់សោ ការតភ្ជាប់ ឬការដំណើរការបន្ទាប់រហូត។",
  ],
  limit: [
    `Uses GNU timeout from coreutils (not on every BSD or macOS system). It stops the command it started and, with --kill-after, its process group; a child that changed its own process group can survive. ${SH[0]}`,
    `ប្រើ GNU timeout ពី coreutils (មិនមានលើគ្រប់ប្រព័ន្ធ BSD ឬ macOS ទេ)។ វាបញ្ឈប់ពាក្យបញ្ជាដែលវាចាប់ផ្តើម ហើយជាមួយ --kill-after ក្រុមដំណើរការរបស់វា៖ កូនដែលបានប្តូរក្រុមដំណើរការអាចនៅរស់។ ${SH[1]}`,
  ],
  defaultJob: "job-with-timeout",
  options: [
    CMD,
    num("timeoutSeconds", 600, ["Time limit in seconds.", "ដែនកំណត់ពេលជាវិនាទី។"], 1, 604800),
    num("killAfterSeconds", 30, ["Seconds between TERM and KILL.", "វិនាទីរវាង TERM និង KILL។"], 1, 3600),
  ],
  samples: [
    {},
    {
      jobName: "report-timeout",
      schedule: "0 6 * * *",
      command: "/opt/app/bin/make-report --all",
      timeoutSeconds: 3600,
      killAfterSeconds: 60,
    },
  ],
  related: ["cron-job-retry-generator", "cron-job-resource-limit-generator", "cron-long-running-job-detector"],
  refs,
  bash: (o) => [
    `CMD=${shq(cmdOf(o.str("command", "") ?? ""))}`,
    `TIMEOUT=${o.int("timeoutSeconds", 600, 1, 604800)}`,
    `KILL_AFTER=${o.int("killAfterSeconds", 30, 1, 3600)}`,
    'if timeout --signal=TERM --kill-after="$KILL_AFTER" "$TIMEOUT" bash -c "$CMD"; then rc=0; else rc=$?; fi',
    'if [ "$rc" -eq 124 ]; then log "timed out after ${TIMEOUT}s (TERM sent)"; exit 124; fi',
    'if [ "$rc" -eq 137 ]; then log "did not stop after TERM, killed after ${KILL_AFTER}s"; exit 137; fi',
    'if [ "$rc" -ne 0 ]; then log "command failed with exit $rc"; exit "$rc"; fi',
  ],
});

const GIVE_UP = txt("noRetryCodes", "126,127", [
  "Exit codes that are not retried (command not found or not executable do not fix themselves). Comma separated.",
  "exit code ដែលមិនព្យាយាមឡើងវិញ (រកមិនឃើញពាក្យបញ្ជា ឬមិនអាចប្រតិបត្តិមិនជួសជុលដោយខ្លួនឯងទេ)។ ញែកដោយក្បៀស។",
]);
const codes = (v: string): number[] => {
  const t = v.trim();
  if (!t) return [];
  return t.split(",").map((x) => {
    const n = Number(x.trim());
    if (!Number.isInteger(n) || n < 1 || n > 255) invalid("noRetryCodes must be comma separated numbers from 1 to 255");
    return n;
  });
};
const retryLimit: [string, string] = [
  `Retries repeat the whole command: use it only when repeating is safe (idempotent) or the failure happens before any change. ${SH[0]}`,
  `ការព្យាយាមឡើងវិញធ្វើម្តងទៀតពាក្យបញ្ជាទាំងមូល៖ ប្រើតែពេលការធ្វើម្តងទៀតមានសុវត្ថិភាព (idempotent) ឬការបរាជ័យកើតមុនការផ្លាស់ប្តូរណាមួយ។ ${SH[1]}`,
];

const retry = scriptTool({
  kh: "ឧបករណ៍បង្កើតការព្យាយាមឡើងវិញរបស់ការងារ Cron",
  ov: [
    "Generates a wrapper that retries a failing command a fixed number of times with a fixed pause, skips retries for exit codes that cannot be fixed by waiting and exits with the last code.",
    "បង្កើតស្គ្រីបរុំដែលព្យាយាមពាក្យបញ្ជាបរាជ័យឡើងវិញចំនួនដងថេរជាមួយការផ្អាកថេរ រំលងការព្យាយាមសម្រាប់ exit code ដែលការរង់ចាំមិនអាចជួសជុល និងចេញជាមួយកូដចុងក្រោយ។",
  ],
  use: ["Use it for short network or lock hiccups.", "ប្រើសម្រាប់បញ្ហាបណ្តាញ ឬសោខ្លីៗ។"],
  limit: retryLimit,
  defaultJob: "job-with-retry",
  options: [
    CMD,
    num("attempts", 3, ["Total attempts (first run included).", "ចំនួនការព្យាយាមសរុប (រួមទាំងការដំណើរការដំបូង)។"], 1, 20),
    num("delaySeconds", 30, ["Pause between attempts.", "ការផ្អាករវាងការព្យាយាម។"], 1, 3600),
    GIVE_UP,
  ],
  samples: [
    {},
    {
      jobName: "upload-retry",
      schedule: "10 * * * *",
      command: "/opt/app/bin/upload --batch",
      attempts: 5,
      delaySeconds: 60,
      noRetryCodes: "2,126,127",
    },
  ],
  related: ["cron-exponential-backoff-generator", "cron-job-timeout-generator", "cron-retry-simulator"],
  refs,
  bash: (o) => [
    `CMD=${shq(cmdOf(o.str("command", "") ?? ""))}`,
    `ATTEMPTS=${o.int("attempts", 3, 1, 20)}`,
    `DELAY=${o.int("delaySeconds", 30, 1, 3600)}`,
    `NO_RETRY=" ${codes(o.str("noRetryCodes", "") ?? "").join(" ")} "`,
    "n=1",
    "while :; do",
    '  if bash -c "$CMD"; then log "succeeded on attempt $n"; break; else rc=$?; fi',
    '  case "$NO_RETRY" in *" $rc "*) log "exit $rc is not retried"; exit "$rc" ;; esac',
    '  if [ "$n" -ge "$ATTEMPTS" ]; then log "giving up after $n attempts (last exit $rc)"; exit "$rc"; fi',
    '  log "attempt $n failed with exit $rc, retrying in ${DELAY}s"',
    '  sleep "$DELAY"',
    "  n=$((n + 1))",
    "done",
  ],
});

const backoff = scriptTool({
  kh: "ឧបករណ៍បង្កើត Exponential Backoff របស់ការងារ Cron",
  ov: [
    "Generates a retry wrapper whose pause doubles after each failure up to a cap, with optional random jitter so many hosts do not retry in the same second.",
    "បង្កើតស្គ្រីបរុំព្យាយាមឡើងវិញដែលការផ្អាកកើនទ្វេដងក្រោយបរាជ័យនីមួយៗរហូតដល់ដែនកំណត់ ជាមួយ jitter ចៃដន្យជាជម្រើស ដើម្បីកុំឲ្យម៉ាស៊ីនច្រើនព្យាយាមក្នុងវិនាទីដូចគ្នា។",
  ],
  use: ["Use it for calls to an API or database that may be overloaded.", "ប្រើសម្រាប់ការហៅ API ឬមូលដ្ឋានទិន្នន័យដែលអាចផ្ទុកលើស។"],
  limit: retryLimit,
  defaultJob: "job-with-backoff",
  options: [
    CMD,
    num("attempts", 6, ["Total attempts.", "ចំនួនការព្យាយាមសរុប។"], 1, 20),
    num("baseSeconds", 5, ["First pause; then 2x, 4x, 8x ...", "ការផ្អាកដំបូង បន្ទាប់ 2x, 4x, 8x ...។"], 1, 3600),
    num("maxSeconds", 300, ["Cap of one pause.", "ដែនកំណត់នៃការផ្អាកមួយ។"], 1, 86400),
    bool("jitter", true, ["Add up to 50% random jitter.", "បន្ថែម jitter ចៃដន្យរហូតដល់ 50%។"]),
    GIVE_UP,
  ],
  samples: [
    {},
    {
      jobName: "api-pull",
      schedule: "*/30 * * * *",
      command: "/opt/app/bin/pull-orders",
      attempts: 4,
      baseSeconds: 10,
      maxSeconds: 120,
      jitter: false,
      noRetryCodes: "",
    },
  ],
  related: ["cron-job-retry-generator", "cron-retry-simulator", "cron-job-timeout-generator"],
  refs,
  bash: (o) => [
    `CMD=${shq(cmdOf(o.str("command", "") ?? ""))}`,
    `ATTEMPTS=${o.int("attempts", 6, 1, 20)}`,
    `BASE=${o.int("baseSeconds", 5, 1, 3600)}`,
    `CAP=${o.int("maxSeconds", 300, 1, 86400)}`,
    `NO_RETRY=" ${codes(o.str("noRetryCodes", "") ?? "").join(" ")} "`,
    "n=1",
    "delay=$BASE",
    "while :; do",
    '  if bash -c "$CMD"; then log "succeeded on attempt $n"; break; else rc=$?; fi',
    '  case "$NO_RETRY" in *" $rc "*) log "exit $rc is not retried"; exit "$rc" ;; esac',
    '  if [ "$n" -ge "$ATTEMPTS" ]; then log "giving up after $n attempts (last exit $rc)"; exit "$rc"; fi',
    ...(o.bool("jitter", true) ? ["  wait_s=$(( delay + RANDOM % (delay / 2 + 1) ))"] : ["  wait_s=$delay"]),
    '  log "attempt $n failed with exit $rc, waiting ${wait_s}s"',
    '  sleep "$wait_s"',
    '  delay=$(( delay * 2 )); [ "$delay" -le "$CAP" ] || delay=$CAP',
    "  n=$((n + 1))",
    "done",
  ],
});

const lockGen = scriptTool({
  kh: "ឧបករណ៍បង្កើតសោការងារ Cron",
  ov: [
    "Generates a job lock that stops two runs from overlapping: flock on a file descriptor (released automatically) or an atomic mkdir lock with a PID file and stale-lock detection for systems without flock.",
    "បង្កើតសោការងារដែលបញ្ឈប់ការដំណើរការពីរមិនឲ្យជាន់គ្នា៖ flock លើ file descriptor (ដោះដោយស្វ័យប្រវត្តិ) ឬសោ mkdir អាតូមិកជាមួយឯកសារ PID និងការរកសោចាស់សម្រាប់ប្រព័ន្ធគ្មាន flock។",
  ],
  use: ["Use it for any job that can run longer than its interval.", "ប្រើសម្រាប់ការងារណាដែលអាចដំណើរការយូរជាងចន្លោះរបស់វា។"],
  limit: [
    `A file lock protects one host only: for several hosts use the distributed lock generator. flock works on local file systems; on NFS it depends on the version. The mkdir method detects a stale lock by checking whether the PID in the file is alive, which can be fooled by PID reuse. ${SH[0]}`,
    `សោឯកសារការពារម៉ាស៊ីនតែមួយ៖ សម្រាប់ម៉ាស៊ីនច្រើនប្រើឧបករណ៍សោចែកចាយ។ flock ដំណើរការលើប្រព័ន្ធឯកសារមូលដ្ឋាន៖ លើ NFS វាអាស្រ័យលើកំណែ។ វិធី mkdir រកសោចាស់ដោយពិនិត្យថា PID ក្នុងឯកសារនៅរស់ ដែលអាចត្រូវបានបោកបញ្ឆោតដោយការប្រើ PID ឡើងវិញ។ ${SH[1]}`,
  ],
  defaultJob: "job-with-lock",
  noLock: true,
  options: [
    CMD,
    selD("method", ["flock", "mkdir"], "flock", ["Locking method.", "វិធីសោ។"]),
    num("waitSeconds", 0, ["Wait this long for the lock (0 = skip when busy).", "រង់ចាំសោប៉ុណ្ណេះ (0 = រំលងពេលរវល់)។"], 0, 3600),
  ],
  samples: [{}, { jobName: "import-lock", schedule: "*/5 * * * *", command: "/opt/app/bin/import", method: "mkdir", waitSeconds: 0 }],
  related: [
    "cron-flock-command-generator",
    "cron-concurrent-execution-prevention-generator",
    "cron-distributed-lock-configuration-generator",
  ],
  refs,
  bash: (o, c) => {
    const cmd = cmdOf(o.str("command", "") ?? "");
    const wait = o.int("waitSeconds", 0, 0, 3600);
    if (o.choice("method", ["flock", "mkdir"] as const, "flock") === "flock")
      return [
        `CMD=${shq(cmd)}`,
        `LOCK_FILE="\${LOCK_FILE:-/var/lock/${c.job}.lock}"`,
        'exec 9>"$LOCK_FILE"',
        wait > 0
          ? `if ! flock -w ${wait} 9; then log "could not get the lock in ${wait}s, skipping"; exit 0; fi`
          : 'if ! flock -n 9; then log "previous run is still active, skipping"; exit 0; fi',
        'bash -c "$CMD"',
      ];
    return [
      `CMD=${shq(cmd)}`,
      `LOCK_DIR="\${LOCK_DIR:-/var/lock/${c.job}.d}"`,
      `WAIT=${wait}`,
      "waited=0",
      'until mkdir "$LOCK_DIR" 2> /dev/null; do',
      '  old="$(cat "$LOCK_DIR/pid" 2> /dev/null || true)"',
      '  if [ -n "$old" ] && ! kill -0 "$old" 2> /dev/null; then log "removing stale lock of dead pid $old"; rm -rf "$LOCK_DIR"; continue; fi',
      '  if [ "$waited" -ge "$WAIT" ]; then log "previous run (pid ${old:-unknown}) is still active, skipping"; exit 0; fi',
      "  sleep 1; waited=$((waited + 1))",
      "done",
      "trap 'rm -rf \"$LOCK_DIR\"' EXIT",
      'echo "$$" > "$LOCK_DIR/pid"',
      'bash -c "$CMD"',
    ];
  },
});

const idem = scriptTool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ Idempotency របស់ការងារ Cron",
  ov: [
    "Generates a wrapper that runs the command at most once per window (hour, day, week or month): a marker file named after the window is written only after success, so a duplicate trigger, a retry or a DST repeat does nothing.",
    "បង្កើតស្គ្រីបរុំដែលដំណើរការពាក្យបញ្ជាយ៉ាងច្រើនម្តងក្នុងមួយបង្អួច (ម៉ោង ថ្ងៃ សប្តាហ៍ ឬខែ)៖ ឯកសារសម្គាល់ដែលដាក់ឈ្មោះតាមបង្អួចត្រូវបានសរសេរតែក្រោយជោគជ័យ ដូច្នេះការ trigger ស្ទួន ការព្យាយាមឡើងវិញ ឬការធ្វើម្តងទៀតនៃ DST មិនធ្វើអ្វីទេ។",
  ],
  use: [
    "Use it for jobs that must not repeat: invoices, emails, monthly closes.",
    "ប្រើសម្រាប់ការងារដែលមិនត្រូវធ្វើម្តងទៀត៖ វិក្កយបត្រ អ៊ីមែល ការបិទប្រចាំខែ។",
  ],
  limit: [
    `The marker is local to one host and one directory. If the command succeeds but the script dies before writing the marker, it can run twice: make the command itself safe to repeat where it matters (unique keys, upserts). The window name uses the host's local date. ${SH[0]}`,
    `ឯកសារសម្គាល់ជាមូលដ្ឋានចំពោះម៉ាស៊ីនមួយ និងថតមួយ។ បើពាក្យបញ្ជាជោគជ័យ ប៉ុន្តែស្គ្រីបស្លាប់មុនសរសេរឯកសារសម្គាល់ វាអាចដំណើរការពីរដង៖ ធ្វើឲ្យពាក្យបញ្ជាខ្លួនឯងមានសុវត្ថិភាពក្នុងការធ្វើម្តងទៀតកន្លែងសំខាន់ (key តែមួយ upsert)។ ឈ្មោះបង្អួចប្រើកាលបរិច្ឆេទមូលដ្ឋានរបស់ម៉ាស៊ីន។ ${SH[1]}`,
  ],
  defaultJob: "once-per-window",
  options: [
    CMD,
    selD("window", ["hour", "day", "week", "month"], "day", ["How often at most.", "ញឹកញាប់ប៉ុនណាយ៉ាងច្រើន។"]),
    txt("markerDir", "/var/lib/cron-markers", ["Directory of the marker files.", "ថតនៃឯកសារសម្គាល់។"]),
    num("keepMarkers", 30, ["Marker files to keep.", "ឯកសារសម្គាល់ដែលត្រូវរក្សា។"], 1, 1000),
  ],
  samples: [
    {},
    {
      jobName: "monthly-invoices",
      schedule: "0 6 1 * *",
      command: "/opt/billing/run-invoices",
      window: "month",
      markerDir: "/var/lib/billing/markers",
      keepMarkers: 12,
    },
  ],
  related: ["cron-job-lock-generator", "cron-failure-recovery-script-generator", "cron-duplicate-execution-detector"],
  refs,
  bash: (o, c) => {
    const dir = oneLine(o.str("markerDir", "") ?? "", "markerDir", 300);
    if (!dir.startsWith("/") || dir.split("/").includes("..") || dir.split("/").filter(Boolean).length < 2)
      invalid("markerDir must be a dedicated absolute directory such as /var/lib/app/markers");
    const fmt = { hour: "%Y-%m-%dT%H", day: "%Y-%m-%d", week: "%G-W%V", month: "%Y-%m" }[
      o.choice("window", ["hour", "day", "week", "month"] as const, "day")
    ];
    return [
      `CMD=${shq(cmdOf(o.str("command", "") ?? ""))}`,
      `MARKER_DIR=${shq(dir)}`,
      `KEEP=${o.int("keepMarkers", 30, 1, 1000)}`,
      'mkdir -p "$MARKER_DIR"',
      `window_id="$(date +${shq(fmt)})"`,
      `MARKER="$MARKER_DIR/${c.job}.$window_id.done"`,
      'if [ -e "$MARKER" ]; then log "already done for window $window_id, nothing to do"; exit 0; fi',
      'bash -c "$CMD"',
      'date -u +%Y-%m-%dT%H:%M:%SZ > "$MARKER.tmp" && mv "$MARKER.tmp" "$MARKER"',
      'log "marker written for window $window_id"',
      "# keep only the newest markers of this job",
      `ls -1t "$MARKER_DIR/${c.job}."*.done 2> /dev/null | tail -n +$((KEEP + 1)) | while IFS= read -r old; do rm -f -- "$old"; done`,
    ];
  },
});

const recovery = scriptTool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីបស្តារការបរាជ័យរបស់ Cron",
  ov: [
    "Generates a wrapper that, when the command fails, runs a recovery command you supply (clean a partial output, restart a service, release a lock) and then optionally retries once, recording the state.",
    "បង្កើតស្គ្រីបរុំដែលពេលពាក្យបញ្ជាបរាជ័យ ដំណើរការពាក្យបញ្ជាស្តារដែលអ្នកផ្តល់ (សម្អាតលទ្ធផលដែលមិនពេញ ចាប់ផ្តើមសេវាឡើងវិញ ដោះសោ) ហើយបន្ទាប់មកព្យាយាមម្តងទៀតជាជម្រើស ដោយកត់ត្រាស្ថានភាព។",
  ],
  use: ["Use it when a known failure has a known, safe repair.", "ប្រើពេលការបរាជ័យដែលស្គាល់មានការជួសជុលដែលស្គាល់ និងមានសុវត្ថិភាព។"],
  limit: [
    `The recovery command is yours: this tool does not know whether it is safe. Keep it small and idempotent; a recovery that deletes data should be reviewed twice. ${SH[0]}`,
    `ពាក្យបញ្ជាស្តារជារបស់អ្នក៖ ឧបករណ៍នេះមិនដឹងថាវាមានសុវត្ថិភាពទេ។ រក្សាវាតូច និង idempotent៖ ការស្តារដែលលុបទិន្នន័យគួរត្រូវបានពិនិត្យពីរដង។ ${SH[1]}`,
  ],
  defaultJob: "job-with-recovery",
  options: [
    CMD,
    txt("recoveryCommand", "systemctl restart app.service", [
      "Command run after a failure (one line).",
      "ពាក្យបញ្ជាដែលដំណើរការក្រោយបរាជ័យ (មួយបន្ទាត់)។",
    ]),
    bool("retryAfterRecovery", true, [
      "Run the main command once more after a successful recovery.",
      "ដំណើរការពាក្យបញ្ជាមេម្តងទៀតក្រោយការស្តារជោគជ័យ។",
    ]),
    txt("stateFile", "/var/lib/cron-state/recovery.state", ["File that records the last outcome.", "ឯកសារដែលកត់ត្រាលទ្ធផលចុងក្រោយ។"]),
  ],
  samples: [
    {},
    {
      jobName: "queue-worker-recovery",
      schedule: "*/10 * * * *",
      command: "/opt/app/bin/drain-queue",
      recoveryCommand: "rm -f /var/lib/app/queue.lock",
      retryAfterRecovery: false,
      stateFile: "/var/lib/app/recovery.state",
    },
  ],
  related: ["cron-job-retry-generator", "cron-missed-job-recovery-planner", "cron-failure-notification-generator"],
  refs,
  bash: (o) => {
    const st = oneLine(o.str("stateFile", "") ?? "", "stateFile", 300);
    if (!st.startsWith("/") || st.split("/").includes("..")) invalid("stateFile must be an absolute path without ..");
    return [
      `CMD=${shq(cmdOf(o.str("command", "") ?? ""))}`,
      `RECOVERY=${shq(oneLine(o.str("recoveryCommand", "") ?? "", "recoveryCommand", 1000))}`,
      `STATE=${shq(st)}`,
      'mkdir -p "$(dirname "$STATE")"',
      'state() { printf \'%s %s\\n\' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" > "$STATE"; }',
      'if bash -c "$CMD"; then state ok; exit 0; else rc=$?; fi',
      'log "command failed with exit $rc, running the recovery command"',
      'if ! bash -c "$RECOVERY"; then log "recovery failed"; state recovery-failed; exit "$rc"; fi',
      ...(o.bool("retryAfterRecovery", true)
        ? [
            'if bash -c "$CMD"; then log "succeeded after recovery"; state recovered; exit 0; fi',
            'log "still failing after recovery"; state failed-after-recovery; exit "$rc"',
          ]
        : ["state recovered-no-retry", 'log "recovery done; the command was not retried"; exit "$rc"']),
    ];
  },
});

export interface Step {
  cmd: string;
  after: string[];
}
/** Parses "name: command [after: a, b]" lines and returns the steps in dependency order; rejects cycles and unknown names. */
export function orderSteps(text: string): { order: string[]; steps: Map<string, Step> } {
  const raw = text
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  if (raw.length === 0 || raw.length > 60) invalid("give 1 to 60 steps");
  const steps = new Map<string, Step>();
  for (const l of raw) {
    const m = /^([A-Za-z0-9_-]{1,40}):\s*(.+?)(?:\s+after:\s*([A-Za-z0-9_, -]+))?$/.exec(l);
    if (!m) invalid(`step line not understood: "${l.slice(0, 50)}"`);
    const name = m![1];
    if (steps.has(name)) invalid(`step "${name}" appears twice`);
    steps.set(name, {
      cmd: oneLine(m![2], "command", 500),
      after: m![3]
        ? m![3]
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    });
  }
  for (const [n, s] of steps) for (const a of s.after) if (!steps.has(a)) invalid(`step "${n}" depends on unknown step "${a}"`);
  const order: string[] = [];
  const state = new Map<string, number>();
  const visit = (n: string, chain: string[]): void => {
    const st = state.get(n) ?? 0;
    if (st === 2) return;
    if (st === 1) invalid(`dependency cycle: ${[...chain, n].join(" -> ")}`);
    state.set(n, 1);
    for (const a of (steps.get(n) as Step).after) visit(a, [...chain, n]);
    state.set(n, 2);
    order.push(n);
  };
  for (const n of steps.keys()) visit(n, []);
  return { order, steps };
}

const dependency = scriptTool({
  kh: "ឧបករណ៍បង្កើតភាពអាស្រ័យរវាងការងារ Cron",
  ov: [
    "Generates one script that runs named steps in dependency order (topological sort): a step runs only when everything it depends on succeeded, and a failure stops the dependants but not the independent steps.",
    "បង្កើតស្គ្រីបមួយដែលដំណើរការជំហានដែលមានឈ្មោះតាមលំដាប់ភាពអាស្រ័យ (តម្រៀប topological)៖ ជំហានដំណើរការតែពេលអ្វីដែលវាពឹងលើជោគជ័យ ហើយការបរាជ័យបញ្ឈប់អ្នកពឹងលើ ប៉ុន្តែមិនបញ្ឈប់ជំហានឯករាជ្យទេ។",
  ],
  use: ["Use it instead of guessing that job B starts after job A by clock time.", "ប្រើជំនួសការស្មានថាការងារ B ចាប់ផ្តើមក្រោយការងារ A តាមម៉ោង។"],
  limit: [
    `Each line is: name: command [after: a, b]. Cycles and unknown names are rejected. Steps run one after another on one host; it is not a workflow engine (no parallelism, no resume after a crash). ${SH[0]}`,
    `បន្ទាត់នីមួយៗគឺ៖ name: command [after: a, b]។ វដ្ត និងឈ្មោះមិនស្គាល់ត្រូវបានបដិសេធ។ ជំហានដំណើរការម្តងមួយលើម៉ាស៊ីនតែមួយ៖ វាមិនមែនជា workflow engine ទេ (គ្មានភាពស្របគ្នា គ្មានការបន្តក្រោយគាំង)។ ${SH[1]}`,
  ],
  defaultJob: "job-pipeline",
  options: [
    opt(
      "steps",
      "textarea",
      [
        "One step per line: name: command [after: a, b]. Names are letters, digits, dash, underscore.",
        "ជំហានមួយក្នុងមួយបន្ទាត់៖ name: command [after: a, b]។ ឈ្មោះជាអក្សរ លេខ សហសញ្ញា សញ្ញាគូសក្រោម។",
      ],
      {
        default:
          "extract: /opt/etl/extract.sh\ntransform: /opt/etl/transform.sh after: extract\nload: /opt/etl/load.sh after: transform\nnotify: /opt/etl/notify.sh after: load\ncleanup: /opt/etl/cleanup.sh",
      },
    ),
  ],
  samples: [
    {},
    {
      jobName: "two-steps",
      schedule: "30 1 * * *",
      steps: "dump: /usr/local/bin/dump-db.sh\nupload: /usr/local/bin/upload-dump.sh after: dump",
    },
  ],
  related: ["cron-job-execution-order-generator", "cron-job-lock-generator", "cron-failure-notification-generator"],
  refs,
  bash: (o) => {
    const { order, steps } = orderSteps(o.str("steps", "") ?? "");
    const l: string[] = [
      "declare -A STATUS",
      "overall=0",
      "run_step() { # name command dependencies...",
      '  local name="$1" cmd="$2"; shift 2',
      '  for dep in "$@"; do',
      '    if [ "${STATUS[$dep]:-skipped}" != ok ]; then log "step $name skipped: $dep did not succeed"; STATUS[$name]=skipped; return 0; fi',
      "  done",
      '  log "step $name start"',
      '  if bash -c "$cmd"; then STATUS[$name]=ok; log "step $name ok"; else STATUS[$name]=failed; overall=1; log "step $name FAILED"; fi',
      "}",
    ];
    for (const n of order) {
      const s = steps.get(n) as Step;
      l.push(`run_step ${shq(n)} ${shq(s.cmd)}${s.after.map((a) => ` ${shq(a)}`).join("")}`);
    }
    l.push('exit "$overall"');
    return l;
  },
});

const maintenance = scriptTool({
  kh: "ឧបករណ៍បង្កើតបង្អួចថែទាំរបស់ការងារ Cron",
  ov: [
    "Generates a guard that runs the command only inside (or only outside) a daily time window, including windows that cross midnight, in a chosen time zone.",
    "បង្កើតការការពារដែលដំណើរការពាក្យបញ្ជាតែក្នុង (ឬតែក្រៅ) បង្អួចពេលប្រចាំថ្ងៃ រួមទាំងបង្អួចដែលឆ្លងកាត់អធ្រាត្រ ក្នុងល្វែងម៉ោងដែលបានជ្រើស។",
  ],
  use: [
    "Use it to keep heavy jobs inside a maintenance window or away from business hours.",
    "ប្រើដើម្បីរក្សាការងារធ្ងន់ក្នុងបង្អួចថែទាំ ឬឆ្ងាយពីម៉ោងធ្វើការ។",
  ],
  limit: [
    `Compares the current local time of the chosen zone with HH:MM boundaries on each run; cron still starts the script, it just exits when outside the rule. Days of the week are not checked here: put them in the schedule. DST shifts move the window with the clock. ${SH[0]}`,
    `ប្រៀបធៀបម៉ោងមូលដ្ឋានបច្ចុប្បន្នរបស់ល្វែងម៉ោងដែលបានជ្រើសជាមួយព្រំដែន HH:MM ក្នុងការដំណើរការនីមួយៗ៖ cron នៅតែចាប់ផ្តើមស្គ្រីប វាគ្រាន់តែចេញពេលនៅក្រៅច្បាប់។ ថ្ងៃក្នុងសប្តាហ៍មិនត្រូវបានពិនិត្យនៅទីនេះទេ៖ ដាក់វាក្នុងកាលវិភាគ។ ការប្តូរ DST ផ្លាស់ទីបង្អួចតាមនាឡិកា។ ${SH[1]}`,
  ],
  defaultJob: "windowed-job",
  options: [
    CMD,
    txt("windowStart", "01:00", ["Window start HH:MM.", "ចាប់ផ្តើមបង្អួច HH:MM។"]),
    txt("windowEnd", "05:00", [
      "Window end HH:MM (may be earlier than the start: crosses midnight).",
      "បញ្ចប់បង្អួច HH:MM (អាចមុនការចាប់ផ្តើម៖ ឆ្លងកាត់អធ្រាត្រ)។",
    ]),
    selD("mode", ["only-inside", "only-outside"], "only-inside", [
      "Run only inside the window, or only outside it.",
      "ដំណើរការតែក្នុងបង្អួច ឬតែក្រៅបង្អួច។",
    ]),
    txt("timeZone", "UTC", ["IANA time zone of the window, e.g. Asia/Phnom_Penh.", "ល្វែងម៉ោង IANA នៃបង្អួច ឧទាហរណ៍ Asia/Phnom_Penh។"]),
  ],
  samples: [
    {},
    {
      jobName: "business-hours-sync",
      schedule: "*/20 * * * *",
      command: "/opt/app/bin/sync",
      windowStart: "22:00",
      windowEnd: "06:00",
      mode: "only-outside",
      timeZone: "Asia/Phnom_Penh",
    },
  ],
  related: ["cron-schedule-conflict-simulator", "cron-job-dependency-generator", "cron-time-zone-simulator"],
  refs,
  bash: (o) => {
    const hm = (v: string, n: string): string => {
      const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((v ?? "").trim());
      if (!m) return invalid(`${n} must look like 05:30`);
      return `${m[1]}${m[2]}`;
    };
    const tz = (o.str("timeZone", "UTC") ?? "UTC").trim();
    if (!/^[A-Za-z][A-Za-z0-9_+\-/]{0,60}$/.test(tz) || tz.includes("..")) invalid("timeZone must look like Asia/Phnom_Penh");
    const inside = o.choice("mode", ["only-inside", "only-outside"] as const, "only-inside") === "only-inside";
    return [
      `CMD=${shq(cmdOf(o.str("command", "") ?? ""))}`,
      `START=${hm(o.str("windowStart", "") ?? "", "windowStart")}`,
      `END=${hm(o.str("windowEnd", "") ?? "", "windowEnd")}`,
      `now_hm="$(TZ=${shq(tz)} date +%H%M)"`,
      "now_n=$((10#$now_hm)); start_n=$((10#$START)); end_n=$((10#$END))",
      'if [ "$start_n" -le "$end_n" ]; then',
      '  if [ "$now_n" -ge "$start_n" ] && [ "$now_n" -lt "$end_n" ]; then in_window=1; else in_window=0; fi',
      "else",
      '  if [ "$now_n" -ge "$start_n" ] || [ "$now_n" -lt "$end_n" ]; then in_window=1; else in_window=0; fi',
      "fi",
      inside
        ? 'if [ "$in_window" -ne 1 ]; then log "outside the window, skipping"; exit 0; fi'
        : 'if [ "$in_window" -eq 1 ]; then log "inside the window, skipping"; exit 0; fi',
      'bash -c "$CMD"',
    ];
  },
});

export const reliabilityGen: Record<string, CronTool> = {
  "cron-job-timeout-generator": timeoutGen,
  "cron-job-retry-generator": retry,
  "cron-exponential-backoff-generator": backoff,
  "cron-job-lock-generator": lockGen,
  "cron-idempotency-configuration-generator": idem,
  "cron-failure-recovery-script-generator": recovery,
  "cron-job-dependency-generator": dependency,
  "cron-maintenance-window-generator": maintenance,
  ...reliabilityCfg,
};
