/* Cron Tools, Systemd Timer Tools (19 tools): .timer and .service generators, OnCalendar validator/explainer/calculator, analyzers and command generators. */
import { ident, int, line, lim, mk, out, se, ta, tx, bo, nu, O, shq, textOf, type CronTool, type Opts, type Pair } from "../core/b-kit";
import { now } from "../core/clock";
import {
  checkOnCalendar,
  explainCal,
  fmtIso,
  nextElapses,
  normalizeCal,
  parseOnCalendar,
  parseTimespan,
  validZone,
  ONCALENDAR_SHORTCUTS,
} from "../core/b-oncalendar";
import {
  TIMER_KEYS,
  TRIGGER_KEYS,
  SERVICE_KEYS,
  UNIT_KEYS,
  absCommand,
  get,
  parseUnit,
  serviceText,
  timerText,
  unitEsc,
} from "../core/b-unit";
import { troubleReport, type Rule } from "../core/b-trouble";
import { fail } from "../core/errors";

const LIM = lim(
  "Follows systemd.time(7), systemd.timer(5) and systemd.service(5). Options added in recent versions (FixedRandomDelay, DeferReactivation, time zones inside OnCalendar) need a newer systemd (v247, v252 or v235 respectively); check systemd-analyze calendar on the target machine. Next-run times use UTC or an IANA zone; a local time inside a daylight-saving gap may differ from systemd.",
  "ធ្វើតាម systemd.time(7), systemd.timer(5) និង systemd.service(5)។ ជម្រើសដែលបានបន្ថែមក្នុងកំណែថ្មី (FixedRandomDelay, DeferReactivation ល្វែងម៉ោងក្នុង OnCalendar) ត្រូវការ systemd ថ្មីជាង (v247 v252 v235 តាមលំដាប់) សូមពិនិត្យ systemd-analyze calendar នៅលើម៉ាស៊ីនគោលដៅ។ ពេលវេលារត់បន្ទាប់ប្រើ UTC ឬល្វែងម៉ោង IANA ម៉ោងមូលដ្ឋានក្នុងគម្លាត DST អាចខុសពី systemd។",
);
const REFS = ["systemd-time", "systemd-timer", "systemd-service"];
const FIXED = "2026-01-15T12:00:00Z";

const calOpt = tx(
  "onCalendar",
  "*-*-* 02:00:00",
  "OnCalendar expression (systemd.time syntax) or a shortcut: minutely, hourly, daily, weekly, monthly, quarterly, semiannually, yearly.",
  "កន្សោម OnCalendar (វាក្យសម្ព័ន្ធ systemd.time) ឬផ្លូវកាត់៖ minutely, hourly, daily, weekly, monthly, quarterly, semiannually, yearly។",
);
const spanOpt = (name: string, def: string, en: string, kh: string) => tx(name, def, en, kh);
const persistentOpt = bo(
  "persistent",
  true,
  "Persistent=true: run once at boot or timer start if a run was missed while the machine was off.",
  "Persistent=true៖ រត់មួយដងពេលចាប់ផ្តើមប្រព័ន្ធ ឬ timer ប្រសិនបើខកខានពេលម៉ាស៊ីនបិទ។",
);
const cmdOpt = tx(
  "command",
  "/usr/local/bin/backup.sh",
  "Command line for ExecStart (the program must be an absolute path).",
  "ពាក្យបញ្ជាសម្រាប់ ExecStart (កម្មវិធីត្រូវជាផ្លូវពេញ)។",
);
const unitName = tx(
  "name",
  "backup",
  "Unit base name: the files are NAME.timer and NAME.service.",
  "ឈ្មោះមូលដ្ឋាននៃ unit៖ ឯកសារគឺ NAME.timer និង NAME.service។",
);

const cal = (o: Opts, name = "onCalendar", def = "*-*-* 02:00:00"): string => {
  const v = line(o, name, def, true);
  const r = checkOnCalendar(v);
  if (!r.ok) fail("bBadCalendar", { detail: r.error });
  return v;
};
const span = (o: Opts, name: string, def: string): string => {
  const v = line(o, name, def);
  if (v === "") return "";
  if (parseTimespan(v) === null) fail("bBadTimespan", { name, value: v.slice(0, 40) });
  return v;
};
const exec = (o: Opts): string => {
  const c = line(o, "command", "/usr/local/bin/backup.sh", true);
  if (!absCommand(c)) fail("bNeedAbsolute");
  return c;
};

function pair(o: Opts): { timer: string; service: string; name: string } {
  const name = ident(o, "name", "backup");
  const desc = line(o, "description", `Run ${name}`);
  const tc = cal(o);
  const persistent = o.bool("persistent", true);
  const rnd = span(o, "randomizedDelay", "");
  const acc = span(o, "accuracy", "");
  const user = line(o, "user", "");
  if (user && !/^[A-Za-z_][A-Za-z0-9_.-]{0,31}$/.test(user)) fail("bBadName", { name: "user" });
  const timer = timerText({ description: `${desc} (timer)`, triggers: [`OnCalendar=${tc}`], persistent, accuracy: acc, randomized: rnd });
  const service = serviceText({ description: desc, exec: exec(o), user, harden: o.bool("harden", false), readWrite: [], identifier: name });
  return { timer, service, name };
}
const pairOpts = [
  unitName,
  tx("description", "Nightly backup", "Human description.", "ការពិពណ៌នាសម្រាប់មនុស្ស។"),
  calOpt,
  cmdOpt,
  tx("user", "", "User= for the service (empty = root for a system unit).", "User= សម្រាប់សេវា (ទទេ = root សម្រាប់ system unit)។"),
  persistentOpt,
  spanOpt("randomizedDelay", "", "RandomizedDelaySec, for example 15min (empty = none).", "RandomizedDelaySec ឧទាហរណ៍ 15min (ទទេ = គ្មាន)។"),
  spanOpt(
    "accuracy",
    "",
    "AccuracySec, for example 1min (default systemd value is 1min when empty).",
    "AccuracySec ឧទាហរណ៍ 1min (តម្លៃលំនាំដើមរបស់ systemd គឺ 1min ពេលទទេ)។",
  ),
  bo(
    "harden",
    false,
    "Add sandboxing options (ProtectSystem=strict, PrivateTmp, NoNewPrivileges...). The script may then need ReadWritePaths.",
    "បន្ថែមជម្រើស sandbox (ProtectSystem=strict, PrivateTmp, NoNewPrivileges...)។ ស្គ្រីបអាចត្រូវការ ReadWritePaths។",
  ),
];
const installNote = (n: string) =>
  `# Install (as root):\n#   cp ${n}.service ${n}.timer /etc/systemd/system/\n#   systemd-analyze verify /etc/systemd/system/${n}.service /etc/systemd/system/${n}.timer\n#   systemctl daemon-reload && systemctl enable --now ${n}.timer\n#   systemctl list-timers ${n}.timer\n`;

const timerGen = mk({
  kh: "កម្មវិធីបង្កើត Systemd Timer",
  subj: ["a systemd .timer and .service pair for a scheduled job", "គូ systemd .timer និង .service សម្រាប់ការងារតាមកាលវិភាគ"],
  lim: LIM,
  opts: pairOpts,
  s: [
    {},
    {
      name: "report",
      description: "Weekly report",
      onCalendar: "Mon *-*-* 06:30:00",
      command: "/opt/app/bin/report --weekly",
      user: "app",
      randomizedDelay: "10min",
      accuracy: "1s",
      harden: true,
    },
  ],
  rel: ["systemd-service-generator", "systemd-timer-validator", "systemd-timer-installation-script-generator"],
  refs: REFS,
  run: (o) => {
    const p = pair(o);
    return out(`# ${p.name}.timer\n${p.timer}\n# ${p.name}.service\n${p.service}\n${installNote(p.name)}`, `${p.name}.timer.txt`);
  },
});

// ------------------------------------------------------------------------------------------------- editor
const editor = mk({
  kh: "កម្មវិធីកែសម្រួល Systemd Timer",
  subj: ["an edited copy of a pasted .timer unit", "ច្បាប់ចម្លងដែលបានកែនៃ unit .timer ដែលបានបិទភ្ជាប់"],
  input: true,
  lim: LIM,
  opts: [
    se(
      "action",
      ["set", "remove", "add"],
      "set",
      "set replaces every line of the key (or adds it), remove deletes the key, add appends another line of the key.",
      "set ជំនួសគ្រប់បន្ទាត់នៃ key (ឬបន្ថែម) remove លុប key add បន្ថែមបន្ទាត់ទៀតនៃ key។",
    ),
    tx(
      "key",
      "OnCalendar",
      "Key inside [Timer], for example OnCalendar, Persistent, RandomizedDelaySec.",
      "Key ក្នុង [Timer] ឧទាហរណ៍ OnCalendar, Persistent, RandomizedDelaySec។",
    ),
    tx("value", "*-*-* 03:00:00", "New value (not used by remove).", "តម្លៃថ្មី (មិនប្រើដោយ remove)។"),
  ],
  s: [
    {
      input: "[Unit]\nDescription=Backup timer\n\n[Timer]\nOnCalendar=daily\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n",
      key: "OnCalendar",
      value: "*-*-* 03:00:00",
    },
    { input: "[Timer]\nOnCalendar=daily\nPersistent=true\n", action: "set", key: "RandomizedDelaySec", value: "30min" },
  ],
  rel: ["systemd-timer-validator", "systemd-timer-analyzer", "systemd-timer-generator"],
  refs: REFS,
  run: (o, text) => {
    const t = textOf(text, "timer unit");
    const action = o.choice("action", ["set", "remove", "add"], "set");
    const key = line(o, "key", "OnCalendar", true);
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(key)) fail("bBadName", { name: "key" });
    const value = line(o, "value", "");
    if (action !== "remove" && key === "OnCalendar" && value !== "") {
      const r = checkOnCalendar(value);
      if (!r.ok) fail("bBadCalendar", { detail: r.error });
    }
    const rows = t.replace(/\r\n?/g, "\n").split("\n");
    let inTimer = false;
    let lastTimerLine = -1;
    const res: string[] = [];
    let replaced = false;
    for (const r of rows) {
      const sec = /^\s*\[([^\]]+)\]\s*$/.exec(r);
      if (sec) inTimer = sec[1] === "Timer";
      if (inTimer && !sec && new RegExp(`^\\s*${key}\\s*=`).test(r)) {
        if (action === "remove") continue;
        if (action === "set") {
          if (!replaced) res.push(`${key}=${value}`);
          replaced = true;
          continue;
        }
      }
      res.push(r);
      if (inTimer) lastTimerLine = res.length;
    }
    if (action !== "remove" && !(action === "set" && replaced)) {
      if (lastTimerLine < 0) res.push("", "[Timer]", `${key}=${value}`);
      else res.splice(lastTimerLine, 0, `${key}=${value}`);
    }
    return out(`${res.join("\n").replace(/\n+$/, "")}\n`, "edited.timer");
  },
});

// ------------------------------------------------------------------------------------------------- validator / analyzer
interface Issue {
  severity: "error" | "warning" | "info";
  message: string;
}
function checkTimer(text: string): {
  issues: Issue[];
  triggers: string[];
  calendars: string[];
  expressions: string[];
  persistent: boolean;
} {
  const u = parseUnit(text);
  const issues: Issue[] = u.problems.map((m) => ({ severity: "error", message: m }));
  const add = (severity: Issue["severity"], message: string) => issues.push({ severity, message });
  if (!u.sections.includes("Timer")) add("error", "There is no [Timer] section.");
  const tkeys = u.entries.filter((e) => e.section === "Timer");
  const activeTriggers: typeof tkeys = [];
  const eventKeys = ["OnClockChange", "OnTimezoneChange"];
  const isTrue = (value: string) => /^(true|yes|on|1)$/i.test(value);
  for (const e of tkeys) {
    if (TRIGGER_KEYS.includes(e.key) && !eventKeys.includes(e.key)) {
      if (e.value === "") activeTriggers.length = 0;
      else activeTriggers.push(e);
    }
    if (!TIMER_KEYS.includes(e.key)) add("warning", `line ${e.line}: unknown [Timer] key ${e.key}= (typo?).`);
    if (
      ["OnActiveSec", "OnBootSec", "OnStartupSec", "OnUnitActiveSec", "OnUnitInactiveSec", "AccuracySec", "RandomizedDelaySec"].includes(
        e.key,
      ) &&
      e.value !== "" &&
      parseTimespan(e.value) === null
    )
      add("error", `line ${e.line}: ${e.key}=${e.value} is not a valid time span (examples: 30s, 5min, 2h, 1d 12h).`);
    if (e.key === "OnCalendar" && e.value !== "") {
      const r = checkOnCalendar(e.value);
      if (!r.ok) add("error", `line ${e.line}: OnCalendar=${e.value}: ${r.error}.`);
    }
    if (["Persistent", ...eventKeys].includes(e.key) && !/^(true|false|yes|no|on|off|1|0)$/i.test(e.value))
      add("error", `line ${e.line}: ${e.key} must be a boolean.`);
  }
  const triggers = activeTriggers.map((e) => `${e.key}=${e.value}`);
  for (const key of eventKeys) {
    const value = get(u, "Timer", key).at(-1) ?? "";
    if (isTrue(value)) triggers.push(`${key}=${value}`);
  }
  if (triggers.length === 0 && u.sections.includes("Timer")) add("error", `No trigger: add one of ${TRIGGER_KEYS.slice(0, 6).join(", ")}.`);
  const expressions = activeTriggers.filter((e) => e.key === "OnCalendar").map((e) => e.value);
  const calendars = expressions.flatMap((expr) => {
    const r = checkOnCalendar(expr);
    return r.ok ? [r.normalized] : [];
  });
  const persistent = isTrue(get(u, "Timer", "Persistent").at(-1) ?? "");
  if (persistent && calendars.length === 0) add("warning", "Persistent= only has an effect together with OnCalendar=.");
  if (!u.sections.includes("Install"))
    add("warning", "No [Install] section: `systemctl enable` has no effect; add WantedBy=timers.target.");
  else if (!get(u, "Install", "WantedBy").some((v) => v.split(/\s+/).includes("timers.target")))
    add("warning", "[Install] should contain WantedBy=timers.target.");
  const unitRef = get(u, "Timer", "Unit");
  if (unitRef.length === 0) add("info", "No Unit=: the timer starts the .service with the same name as the .timer file.");
  for (const e of u.entries.filter((x) => x.section === "Unit"))
    if (!UNIT_KEYS.includes(e.key)) add("info", `line ${e.line}: [Unit] key ${e.key}= is not in the common list (check the spelling).`);
  if (get(u, "Timer", "RandomizedDelaySec").length && get(u, "Timer", "AccuracySec").length === 0)
    add("info", "RandomizedDelaySec adds to the default AccuracySec of 1 minute; set AccuracySec=1s for precise starts.");
  return { issues, triggers, calendars, expressions, persistent };
}
const TIMER_SAMPLE =
  "[Unit]\nDescription=Nightly backup\n\n[Timer]\nOnCalendar=*-*-* 02:00:00\nPersistent=true\nRandomizedDelaySec=10min\n\n[Install]\nWantedBy=timers.target\n";
const TIMER_BAD = "[Timer]\nOnCalender=daily\nOnCalendar=Mon..Fri 25:00\nOnBootSec=5 minutes later\nPersistent=maybe\n";

const validator = mk({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Systemd Timer",
  subj: ["a validation report for a pasted .timer unit", "របាយការណ៍ផ្ទៀងផ្ទាត់សម្រាប់ unit .timer ដែលបានបិទភ្ជាប់"],
  input: true,
  lim: LIM,
  s: [{ input: TIMER_SAMPLE }, { input: TIMER_BAD }],
  rel: ["systemd-timer-analyzer", "systemd-oncalendar-expression-validator", "systemd-timer-troubleshooting-tool"],
  refs: REFS,
  run: (_o, text) => {
    const r = checkTimer(textOf(text, "timer unit"));
    return {
      valid: r.issues.every((i) => i.severity !== "error"),
      errors: r.issues.filter((i) => i.severity === "error").length,
      issues: r.issues,
      note: "Confirm on the target machine with: systemd-analyze verify NAME.timer",
    };
  },
});

const analyzer = mk({
  kh: "កម្មវិធីវិភាគ Systemd Timer",
  subj: [
    "an analysis of a .timer unit: triggers, next runs, missed-run behaviour and warnings",
    "ការវិភាគ unit .timer៖ ការចាប់ផ្តើម ការរត់បន្ទាប់ ឥរិយាបថនៃការរត់ដែលខកខាន និងការព្រមាន",
  ],
  input: true,
  volatile: true,
  lim: LIM,
  opts: [
    tx("timezone", "UTC", "IANA zone for the next runs.", "ល្វែងម៉ោង IANA សម្រាប់ការរត់បន្ទាប់។"),
    nu("count", 3, 1, 50, "Number of next runs.", "ចំនួនការរត់បន្ទាប់។"),
  ],
  s: [
    { input: TIMER_SAMPLE },
    { input: "[Timer]\nOnBootSec=15min\nOnUnitActiveSec=1h\n\n[Install]\nWantedBy=timers.target\n", timezone: "Asia/Phnom_Penh" },
  ],
  rel: ["systemd-timer-validator", "systemd-timer-next-execution-calculator", "systemd-persistent-timer-generator"],
  refs: REFS,
  run: (o, text) => {
    const t = textOf(text, "timer unit");
    const r = checkTimer(t);
    const zone = line(o, "timezone", "UTC");
    if (!validZone(zone)) fail("bBadZone", { value: zone.slice(0, 40) });
    const nextRuns = r.expressions.flatMap((c) => {
      const k = checkOnCalendar(c);
      return k.ok ? nextElapses(k.spec, now(), o.int("count", 3, 1, 50), zone).map((x) => fmtIso(x, zone)) : [];
    });
    return {
      triggers: r.triggers,
      realtime: r.calendars,
      monotonic: r.triggers.filter((x) => MONO.includes(x.split("=")[0])),
      persistent: r.persistent,
      missedRunBehaviour:
        r.persistent && r.calendars.length > 0
          ? "A run missed while the machine was off happens once at the next start."
          : "A missed run is skipped.",
      nextRuns: nextRuns.sort(),
      issues: r.issues,
    };
  },
});

// ------------------------------------------------------------------------------------------------- service
const serviceGen = mk({
  kh: "កម្មវិធីបង្កើត Systemd Service",
  subj: ["a oneshot .service unit that a timer can start", "unit .service oneshot ដែល timer អាចចាប់ផ្តើម"],
  lim: LIM,
  opts: [
    O.name,
    tx("description", "Nightly backup", "Description= text.", "អត្ថបទ Description=។"),
    cmdOpt,
    tx("user", "", "User= (empty = root).", "User= (ទទេ = root)។"),
    tx("group", "", "Group= (empty = the user's group).", "Group= (ទទេ = ក្រុមរបស់អ្នកប្រើ)។"),
    tx("workdir", "", "WorkingDirectory= (empty = none).", "WorkingDirectory= (ទទេ = គ្មាន)។"),
    tx(
      "envFile",
      "",
      "EnvironmentFile= path. Put secrets there with mode 600, not in the unit.",
      "ផ្លូវ EnvironmentFile=។ ដាក់អាថ៌កំបាំងនៅទីនោះជាមួយ mode 600 មិនមែនក្នុង unit។",
    ),
    ta("env", "Environment= values, one VAR=value per line (no secrets).", "តម្លៃ Environment= មួយ VAR=value ក្នុងមួយបន្ទាត់ (គ្មានអាថ៌កំបាំង)។"),
    spanOpt("timeout", "1h", "TimeoutStartSec (a hung job is killed after this).", "TimeoutStartSec (ការងារជាប់គាំងត្រូវបានសម្លាប់ក្រោយពេលនេះ)។"),
    bo("harden", true, "Add sandboxing options.", "បន្ថែមជម្រើស sandbox។"),
    tx(
      "readWrite",
      "",
      "Paths the job may write when hardening is on (space separated).",
      "ផ្លូវដែលការងារអាចសរសេរពេលបើក hardening (ខណ្ឌដោយចន្លោះ)។",
    ),
    tx(
      "onFailure",
      "",
      "OnFailure= unit to start when the job fails (for example notify@%n.service).",
      "OnFailure= unit ដែលត្រូវចាប់ផ្តើមពេលការងារបរាជ័យ។",
    ),
  ],
  s: [
    {},
    {
      name: "report",
      description: "Weekly report",
      command: "/opt/app/bin/report --weekly",
      user: "app",
      workdir: "/opt/app",
      env: "LANG=C.UTF-8\nREPORT_DIR=/var/lib/report",
      readWrite: "/var/lib/report",
      onFailure: "failure-notify@%n.service",
    },
  ],
  rel: ["systemd-timer-generator", "systemd-timer-dependency-generator", "systemd-timer-installation-script-generator"],
  refs: REFS,
  run: (o) => {
    const name = ident(o, "name", "nightly-backup");
    const env = (o.str("env", "", false, null, 20_000) ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const e of env) if (!/^[A-Za-z_][A-Za-z0-9_]*=[^\n]*$/.test(e)) fail("bBadAssignment", { line: e.slice(0, 40) });
    const u = line(o, "user", "");
    if (u && !/^[A-Za-z_][A-Za-z0-9_.-]{0,31}$/.test(u)) fail("bBadName", { name: "user" });
    const text = serviceText({
      description: line(o, "description", "Run job"),
      exec: exec(o),
      user: u,
      group: line(o, "group", ""),
      workdir: line(o, "workdir", ""),
      envFile: line(o, "envFile", ""),
      env,
      timeout: span(o, "timeout", "1h"),
      harden: o.bool("harden", true),
      readWrite: line(o, "readWrite", "").split(/\s+/).filter(Boolean),
      onFailure: line(o, "onFailure", ""),
      identifier: name,
    });
    return out(
      `# /etc/systemd/system/${name}.service\n${text}\n# This unit has no [Install] section on purpose: a ${name}.timer starts it.\n`,
      `${name}.service`,
    );
  },
});

// ------------------------------------------------------------------------------------------------- OnCalendar tools
const freqs = ["minutely", "hourly", "daily", "weekly", "monthly", "yearly", "weekdays", "custom"];
const onCalGen = mk({
  kh: "កម្មវិធីបង្កើតកន្សោម OnCalendar របស់ Systemd",
  subj: ["an OnCalendar expression built from simple choices", "កន្សោម OnCalendar ដែលបង្កើតពីជម្រើសសាមញ្ញ"],
  lim: LIM,
  opts: [
    se(
      "frequency",
      freqs,
      "daily",
      "How often. weekdays means Monday to Friday. custom uses the custom field.",
      "ញឹកញាប់ប៉ុណ្ណា។ weekdays មានន័យថាច័ន្ទដល់សុក្រ។ custom ប្រើវាល custom។",
    ),
    tx("time", "02:30", "Time of day HH:MM or HH:MM:SS (for daily, weekly, monthly, yearly, weekdays).", "ម៉ោងក្នុងថ្ងៃ HH:MM ឬ HH:MM:SS។"),
    se("weekday", ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], "Mon", "Weekday for weekly.", "ថ្ងៃក្នុងសប្តាហ៍សម្រាប់ weekly។"),
    nu("day", 1, 1, 31, "Day of month for monthly and yearly.", "ថ្ងៃនៃខែសម្រាប់ monthly និង yearly។"),
    nu("month", 1, 1, 12, "Month for yearly.", "ខែសម្រាប់ yearly។"),
    nu(
      "everyMinutes",
      0,
      0,
      59,
      "When above 0 and frequency is minutely: every N minutes (*:0/N).",
      "ពេលធំជាង 0 និង frequency គឺ minutely៖ រាល់ N នាទី (*:0/N)។",
    ),
    tx("custom", "", "Expression for frequency custom.", "កន្សោមសម្រាប់ frequency custom។"),
  ],
  s: [{}, { frequency: "weekly", weekday: "Fri", time: "17:45" }],
  rel: ["systemd-oncalendar-expression-validator", "systemd-oncalendar-expression-explainer", "systemd-realtime-timer-generator"],
  refs: ["systemd-time"],
  run: (o) => {
    const f = o.choice("frequency", freqs, "daily");
    const t = line(o, "time", "02:30");
    if (!/^\d{1,2}:\d{2}(:\d{2})?$/.test(t)) fail("bBadCalendar", { detail: `time ${t.slice(0, 20)} must look like HH:MM` });
    const tt = t.split(":").length === 2 ? `${t}:00` : t;
    const everyM = o.int("everyMinutes", 0, 0, 59);
    const expr =
      f === "minutely"
        ? everyM > 0
          ? `*-*-* *:0/${everyM}:00`
          : "minutely"
        : f === "hourly"
          ? "hourly"
          : f === "daily"
            ? `*-*-* ${tt}`
            : f === "weekdays"
              ? `Mon..Fri *-*-* ${tt}`
              : f === "weekly"
                ? `${o.choice("weekday", ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], "Mon")} *-*-* ${tt}`
                : f === "monthly"
                  ? `*-*-${String(o.int("day", 1, 1, 31)).padStart(2, "0")} ${tt}`
                  : f === "yearly"
                    ? `*-${String(o.int("month", 1, 1, 12)).padStart(2, "0")}-${String(o.int("day", 1, 1, 31)).padStart(2, "0")} ${tt}`
                    : line(o, "custom", "", true);
    const r = checkOnCalendar(expr);
    if (!r.ok) fail("bBadCalendar", { detail: r.error });
    const ex = explainCal(r.spec);
    return out(
      `OnCalendar=${expr}\n\n# normalized: ${r.normalized}\n# meaning:    ${ex.en}\n# verify on the machine: systemd-analyze calendar '${expr.replace(/'/g, "")}'\n`,
      "oncalendar.txt",
      { normalized: r.normalized },
    );
  },
});

const CAL_SAMPLES: [Record<string, string>, Record<string, string>] = [{ input: "Mon..Fri *-*-* 09:00:00" }, { input: "*-*-1,15 03:30" }];
const calValidator = mk({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់កន្សោម OnCalendar របស់ Systemd",
  subj: [
    "a validation and normalized form of OnCalendar expressions (one per line)",
    "ការផ្ទៀងផ្ទាត់ និងទម្រង់ធម្មតានៃកន្សោម OnCalendar (មួយក្នុងមួយបន្ទាត់)",
  ],
  input: true,
  lim: LIM,
  s: [{ input: "Mon..Fri *-*-* 09:00:00\nweekly\n*-*-32 00:00" }, CAL_SAMPLES[1]],
  rel: ["systemd-oncalendar-expression-explainer", "systemd-timer-next-execution-calculator", "systemd-oncalendar-expression-generator"],
  refs: ["systemd-time"],
  run: (_o, text) => {
    const rows = textOf(text, "OnCalendar")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 5000);
    const res = rows.map((l) => {
      const r = checkOnCalendar(l.replace(/^OnCalendar=/, ""));
      return r.ok ? { expression: l, valid: true, normalized: r.normalized } : { expression: l, valid: false, error: r.error };
    });
    if (res.length === 1) return res[0];
    return { total: res.length, valid: res.filter((r) => r.valid).length, results: res, shortcuts: ONCALENDAR_SHORTCUTS };
  },
});

const explainer = mk({
  kh: "កម្មវិធីពន្យល់កន្សោម OnCalendar របស់ Systemd",
  subj: [
    "a plain-language explanation of an OnCalendar expression in English and Khmer",
    "ការពន្យល់ជាភាសាធម្មតានៃកន្សោម OnCalendar ជាអង់គ្លេស និងខ្មែរ",
  ],
  input: true,
  lim: LIM,
  s: CAL_SAMPLES.map((s) => s) as unknown as [Record<string, string>, Record<string, string>],
  rel: ["systemd-oncalendar-expression-validator", "systemd-timer-next-execution-calculator", "systemd-oncalendar-expression-generator"],
  refs: ["systemd-time"],
  run: (_o, text) => {
    const expr = textOf(text, "OnCalendar")
      .trim()
      .replace(/^OnCalendar=/, "");
    const r = checkOnCalendar(expr);
    if (!r.ok) fail("bBadCalendar", { detail: r.error });
    const ex = explainCal(r.spec);
    return { expression: expr, normalized: r.normalized, english: ex.en, khmer: ex.kh };
  },
});

const nextCalc = mk({
  kh: "កម្មវិធីគណនាការប្រតិបត្តិបន្ទាប់របស់ Systemd Timer",
  subj: ["the next elapse times of an OnCalendar expression", "ពេលវេលាប្រតិបត្តិបន្ទាប់នៃកន្សោម OnCalendar"],
  input: true,
  volatile: true,
  lim: LIM,
  opts: [
    nu("count", 5, 1, 1000, "How many runs (at most 1,000).", "ចំនួនការរត់ (អតិបរមា 1,000)។"),
    tx("timezone", "UTC", "IANA zone used when the expression has none.", "ល្វែងម៉ោង IANA ប្រើពេលកន្សោមគ្មាន។"),
    tx("from", "", "Start instant as ISO 8601 (empty = now).", "ពេលចាប់ផ្តើមជា ISO 8601 (ទទេ = ឥឡូវ)។"),
    nu("maxYears", 100, 1, 100, "Search at most this many years ahead.", "ស្វែងរកមុខច្រើនបំផុតប៉ុន្មានឆ្នាំ។"),
  ],
  s: [
    { input: "*-*-* 02:30:00", count: 3 },
    { input: "Mon..Fri *-*-* 09:00", count: 4, timezone: "Asia/Phnom_Penh", from: FIXED },
  ],
  rel: ["systemd-oncalendar-expression-validator", "systemd-oncalendar-expression-explainer", "systemd-timer-analyzer"],
  refs: ["systemd-time"],
  run: (o, text) => {
    const expr = textOf(text, "OnCalendar")
      .trim()
      .replace(/^OnCalendar=/, "");
    const r = checkOnCalendar(expr);
    if (!r.ok) fail("bBadCalendar", { detail: r.error });
    const zone = line(o, "timezone", "UTC");
    if (!validZone(zone)) fail("bBadZone", { value: zone.slice(0, 40) });
    const fromText = line(o, "from", "");
    const from = fromText ? Date.parse(fromText) : now();
    if (Number.isNaN(from)) fail("bBadDate", { value: fromText.slice(0, 40) });
    const z = r.spec.zone && validZone(r.spec.zone) ? r.spec.zone : zone;
    const list = nextElapses(r.spec, from, o.int("count", 5, 1, 1000), zone, o.int("maxYears", 100, 1, 100));
    return {
      expression: expr,
      normalized: r.normalized,
      zone: z,
      from: fmtIso(from, z),
      found: list.length,
      next: list.map((x) => ({ local: fmtIso(x, z), utc: new Date(x).toISOString() })),
    };
  },
});

// ------------------------------------------------------------------------------------------------- monotonic / realtime / persistent / randomized
const MONO = ["OnBootSec", "OnStartupSec", "OnActiveSec", "OnUnitActiveSec", "OnUnitInactiveSec"];
const monotonic = mk({
  kh: "កម្មវិធីបង្កើត Systemd Monotonic Timer",
  subj: [
    "a monotonic .timer that fires relative to boot, start-up or the last run",
    "timer ម៉ូណូតូនិក .timer ដែលរត់ទាក់ទងនឹងការចាប់ផ្តើម ឬការរត់ចុងក្រោយ",
  ],
  lim: LIM,
  opts: [
    unitName,
    spanOpt(
      "onBootSec",
      "15min",
      "OnBootSec: time after the machine booted (empty = not used).",
      "OnBootSec៖ ពេលក្រោយម៉ាស៊ីនចាប់ផ្តើម (ទទេ = មិនប្រើ)។",
    ),
    spanOpt(
      "onStartupSec",
      "",
      "OnStartupSec: time after the service manager started (differs from boot for user managers).",
      "OnStartupSec៖ ពេលក្រោយអ្នកគ្រប់គ្រងសេវាចាប់ផ្តើម។",
    ),
    spanOpt(
      "onActiveSec",
      "",
      "OnActiveSec: time after the timer itself was activated.",
      "OnActiveSec៖ ពេលក្រោយ timer ខ្លួនឯងត្រូវបានធ្វើឲ្យសកម្ម។",
    ),
    spanOpt(
      "onUnitActiveSec",
      "1h",
      "OnUnitActiveSec: repeat this long after the service last started (the usual way to repeat).",
      "OnUnitActiveSec៖ ធ្វើម្តងទៀតយូរប៉ុណ្ណេះក្រោយសេវាចាប់ផ្តើមចុងក្រោយ។",
    ),
    spanOpt(
      "onUnitInactiveSec",
      "",
      "OnUnitInactiveSec: repeat this long after the service last finished.",
      "OnUnitInactiveSec៖ ធ្វើម្តងទៀតយូរប៉ុណ្ណេះក្រោយសេវាបញ្ចប់ចុងក្រោយ។",
    ),
    spanOpt("accuracy", "", "AccuracySec (empty = default 1min).", "AccuracySec (ទទេ = លំនាំដើម 1min)។"),
  ],
  s: [{}, { name: "poll", onBootSec: "2min", onUnitActiveSec: "", onUnitInactiveSec: "30s", accuracy: "1s" }],
  rel: ["systemd-timer-generator", "systemd-realtime-timer-generator", "systemd-timer-analyzer"],
  refs: ["systemd-timer", "systemd-time"],
  run: (o) => {
    const name = ident(o, "name", "poll");
    const trig = MONO.flatMap((k) => {
      const key = k.charAt(0).toLowerCase() + k.slice(1);
      const v = span(o, key, "");
      const fallback =
        o.raw[key] === undefined && Object.keys(o.raw).every((x) => !/^on[A-Z]/.test(x))
          ? ({ onBootSec: "15min", onUnitActiveSec: "1h" } as Record<string, string>)[key]
          : undefined;
      const val = v || fallback;
      return val ? [`${k}=${val}`] : [];
    });
    if (trig.length === 0) fail("bNeedTrigger");
    const text = timerText({ description: `${name} (monotonic timer)`, triggers: trig, accuracy: span(o, "accuracy", "") });
    const note =
      trig.some((t) => t.startsWith("OnUnitActiveSec") || t.startsWith("OnUnitInactiveSec")) &&
      !trig.some((t) => /^On(Boot|Startup|Active)Sec/.test(t))
        ? "# NOTE: OnUnitActiveSec alone never starts the first run; add OnBootSec or OnActiveSec.\n"
        : "";
    return out(
      `# ${name}.timer\n${text}${note}# Monotonic timers do not catch up after a reboot: the clock restarts at boot.\n`,
      `${name}.timer`,
    );
  },
});

const realtime = mk({
  kh: "កម្មវិធីបង្កើត Systemd Realtime Timer",
  subj: ["a realtime (wall-clock) .timer using OnCalendar", "timer ពេលវេលាពិត (នាឡិកាជញ្ជាំង) .timer ដោយប្រើ OnCalendar"],
  lim: LIM,
  opts: [
    unitName,
    calOpt,
    persistentOpt,
    spanOpt("randomizedDelay", "", "RandomizedDelaySec (empty = none).", "RandomizedDelaySec (ទទេ = គ្មាន)។"),
    tx("description", "Realtime timer", "Description.", "ការពិពណ៌នា។"),
  ],
  s: [{}, { name: "monthly-clean", onCalendar: "monthly", randomizedDelay: "1h", persistent: false }],
  rel: ["systemd-oncalendar-expression-generator", "systemd-persistent-timer-generator", "systemd-timer-generator"],
  refs: ["systemd-timer", "systemd-time"],
  run: (o) => {
    const name = ident(o, "name", "backup");
    const text = timerText({
      description: line(o, "description", name),
      triggers: [`OnCalendar=${cal(o)}`],
      persistent: o.bool("persistent", true),
      randomized: span(o, "randomizedDelay", ""),
    });
    return out(`# ${name}.timer\n${text}`, `${name}.timer`);
  },
});

const persistentGen = mk({
  kh: "កម្មវិធីបង្កើត Systemd Persistent Timer",
  subj: [
    "a .timer with Persistent=true and an explanation of missed-run catch-up",
    "timer .timer ដែលមាន Persistent=true និងការពន្យល់អំពីការដេញតាមការរត់ដែលខកខាន",
  ],
  lim: lim(
    "Persistent=true stores the last trigger time on disk (in /var/lib/systemd/timers for system timers) and runs the job once at start if a scheduled time passed while the timer was inactive. It does nothing for monotonic timers and runs only ONE catch-up, however many runs were missed.",
    "Persistent=true រក្សាទុកពេលវេលាកេះចុងក្រោយលើថាស (ក្នុង /var/lib/systemd/timers) ហើយរត់ការងារមួយដងពេលចាប់ផ្តើមប្រសិនបើពេលកំណត់បានកន្លងផុតពេល timer មិនសកម្ម។ វាមិនធ្វើអ្វីសម្រាប់ timer ម៉ូណូតូនិកទេ ហើយរត់ត្រឹមតែមួយដងប៉ុណ្ណោះ មិនថាខកខានប៉ុន្មានដង។",
  ),
  opts: [unitName, calOpt, spanOpt("randomizedDelay", "5min", "RandomizedDelaySec.", "RandomizedDelaySec។")],
  s: [{}, { name: "weekly-report", onCalendar: "Sun *-*-* 03:00", randomizedDelay: "" }],
  rel: ["systemd-realtime-timer-generator", "systemd-randomized-delay-generator", "systemd-timer-analyzer"],
  refs: ["systemd-timer"],
  run: (o) => {
    const name = ident(o, "name", "backup");
    const text = timerText({
      description: `${name} (persistent timer)`,
      triggers: [`OnCalendar=${cal(o)}`],
      persistent: true,
      randomized: span(o, "randomizedDelay", ""),
    });
    return out(
      `# ${name}.timer\n${text}\n# Check the stored stamp: ls -l /var/lib/systemd/timers/stamp-${name}.timer\n# Persistent catch-up does not run if the stamp file was removed or the timer never ran before.\n`,
      `${name}.timer`,
    );
  },
});

const randomized = mk({
  kh: "កម្មវិធីបង្កើតការពន្យារពេលចៃដន្យរបស់ Systemd",
  subj: [
    "a .timer with RandomizedDelaySec, AccuracySec and the resulting start window",
    "timer .timer ដែលមាន RandomizedDelaySec, AccuracySec និងចន្លោះពេលចាប់ផ្តើមជាលទ្ធផល",
  ],
  lim: LIM,
  opts: [
    unitName,
    calOpt,
    spanOpt(
      "randomizedDelay",
      "30min",
      "RandomizedDelaySec: spread starts over this window.",
      "RandomizedDelaySec៖ ចែកការចាប់ផ្តើមលើចន្លោះពេលនេះ។",
    ),
    spanOpt(
      "accuracy",
      "1min",
      "AccuracySec: systemd may delay up to this long to coalesce wake-ups.",
      "AccuracySec៖ systemd អាចពន្យារដល់ប៉ុណ្ណេះដើម្បីបូកបញ្ចូលការភ្ញាក់។",
    ),
    bo(
      "fixedRandom",
      false,
      "FixedRandomDelay=true (systemd 247+): the same delay every run for this machine.",
      "FixedRandomDelay=true (systemd 247+)៖ ការពន្យារដូចគ្នារាល់ការរត់សម្រាប់ម៉ាស៊ីននេះ។",
    ),
  ],
  s: [{}, { name: "update", onCalendar: "daily", randomizedDelay: "2h", accuracy: "10min", fixedRandom: true }],
  rel: ["systemd-persistent-timer-generator", "systemd-realtime-timer-generator", "systemd-timer-analyzer"],
  refs: ["systemd-timer"],
  run: (o) => {
    const name = ident(o, "name", "backup");
    const rnd = span(o, "randomizedDelay", "30min");
    const acc = span(o, "accuracy", "1min");
    const window = (parseTimespan(rnd) ?? 0) + (parseTimespan(acc) ?? 0);
    const text = timerText({
      description: `${name} (randomized timer)`,
      triggers: [`OnCalendar=${cal(o)}`],
      persistent: true,
      randomized: rnd,
      accuracy: acc,
      fixedRandom: o.bool("fixedRandom", false),
    });
    return out(
      `# ${name}.timer\n${text}\n# The job starts somewhere between the scheduled time and +${Math.round(window / 1000)}s (RandomizedDelaySec + AccuracySec).\n# Use this for fleets that should not hit one server at the same second.\n`,
      `${name}.timer`,
    );
  },
});

const dependency = mk({
  kh: "កម្មវិធីបង្កើតភាពអាស្រ័យ Systemd Timer",
  subj: [
    "a service with ordering and dependency options (network, mounts, conditions) and its timer",
    "សេវាដែលមានជម្រើសលំដាប់ និងភាពអាស្រ័យ (បណ្តាញ mount លក្ខខណ្ឌ) និង timer របស់វា",
  ],
  lim: LIM,
  opts: [
    unitName,
    calOpt,
    cmdOpt,
    tx("after", "network-online.target", "After= units, space separated.", "unit After= ខណ្ឌដោយចន្លោះ។"),
    tx("wants", "network-online.target", "Wants= units, space separated.", "unit Wants= ខណ្ឌដោយចន្លោះ។"),
    tx("requiresMount", "", "Path whose mount must exist (RequiresMountsFor=).", "ផ្លូវដែល mount ត្រូវតែមាន (RequiresMountsFor=)។"),
    tx("conditionPath", "", "Run only if this path exists (ConditionPathExists=).", "រត់តែបើផ្លូវនេះមាន (ConditionPathExists=)។"),
    tx("onFailure", "", "OnFailure= unit.", "unit OnFailure=។"),
  ],
  s: [
    {},
    {
      name: "sync",
      onCalendar: "hourly",
      command: "/usr/bin/rsync -a /srv/a/ /mnt/backup/a/",
      after: "network-online.target remote-fs.target",
      wants: "network-online.target",
      requiresMount: "/mnt/backup",
      conditionPath: "/mnt/backup/.ready",
    },
  ],
  rel: ["systemd-service-generator", "systemd-timer-generator", "systemd-timer-troubleshooting-tool"],
  refs: ["systemd-service", "systemd-timer"],
  run: (o) => {
    const name = ident(o, "name", "backup");
    const units = (key: string) =>
      line(o, key, o.raw[key] == null ? "network-online.target" : "")
        .split(/\s+/)
        .filter(Boolean);
    const after = units("after");
    const wants = units("wants");
    const names = [...after, ...wants];
    for (const n of names) if (!/^[A-Za-z0-9:_.\\@-]+$/.test(n)) fail("bBadName", { name: n.slice(0, 40) });
    let svc = serviceText({
      description: `${name} job`,
      exec: exec(o),
      after,
      wants,
      onFailure: line(o, "onFailure", ""),
      identifier: name,
    });
    const extra = [] as string[];
    const rm = line(o, "requiresMount", "");
    const cp = line(o, "conditionPath", "");
    if (rm) extra.push(`RequiresMountsFor=${rm}`);
    if (cp) extra.push(`ConditionPathExists=${cp}`);
    if (extra.length) svc = svc.replace("\n\n[Service]", `\n${extra.join("\n")}\n\n[Service]`);
    const timer = timerText({ description: `${name} timer`, triggers: [`OnCalendar=${cal(o)}`], persistent: true });
    return out(
      `# ${name}.service\n${svc}\n# ${name}.timer\n${timer}\n# After=network-online.target only orders; it works together with Wants=network-online.target and a network-wait service (systemd-networkd-wait-online or NetworkManager-wait-online).\n`,
      `${name}.units.txt`,
    );
  },
});

const installScript = mk({
  kh: "កម្មវិធីបង្កើតស្គ្រីបដំឡើង Systemd Timer",
  subj: [
    "a bash script that writes the unit files, verifies them and enables the timer",
    "ស្គ្រីប bash ដែលសរសេរឯកសារ unit ផ្ទៀងផ្ទាត់ និងបើក timer",
  ],
  lim: lim(
    "The script writes to /etc/systemd/system and needs root. It runs systemd-analyze verify before enabling and stops on a problem. It is syntax checked with bash -n; the units themselves are not started here.",
    "ស្គ្រីបសរសេរទៅ /etc/systemd/system ហើយត្រូវការ root។ វារត់ systemd-analyze verify មុនបើក ហើយឈប់ពេលមានបញ្ហា។ ស្គ្រីបត្រូវបានពិនិត្យវាក្យសម្ព័ន្ធដោយ bash -n។",
  ),
  opts: pairOpts,
  s: [{}, { name: "cleanup", onCalendar: "*-*-* 04:00", command: "/usr/local/bin/cleanup.sh", user: "app", harden: true }],
  rel: ["systemd-timer-generator", "systemd-timer-enable-disable-generator", "systemd-timer-status-command-generator"],
  refs: REFS,
  run: (o) => {
    const p = pair(o);
    return out(
      `#!/usr/bin/env bash
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run as root" >&2; exit 1; }
DIR=/etc/systemd/system
NAME=${shq(p.name)}
cat > "$DIR/$NAME.service" <<'UNIT_EOF'
${p.service.trimEnd()}
UNIT_EOF
cat > "$DIR/$NAME.timer" <<'UNIT_EOF'
${p.timer.trimEnd()}
UNIT_EOF
chmod 644 "$DIR/$NAME.service" "$DIR/$NAME.timer"
systemd-analyze verify "$DIR/$NAME.service" "$DIR/$NAME.timer"
systemctl daemon-reload
systemctl enable --now "$NAME.timer"
systemctl list-timers "$NAME.timer" --no-pager
`,
      "install-timer.sh",
    );
  },
});

const unitArg = tx("name", "backup", "Timer base name (without .timer).", "ឈ្មោះមូលដ្ឋាន timer (គ្មាន .timer)។");
const userMode = bo(
  "userMode",
  false,
  "A user timer (systemctl --user) instead of a system timer.",
  "timer អ្នកប្រើ (systemctl --user) ជំនួស timer ប្រព័ន្ធ។",
);
const sc = (o: Opts) => (o.bool("userMode", false) ? "systemctl --user" : "sudo systemctl");
const statusCmd = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាស្ថានភាព Systemd Timer",
  subj: ["commands that show the status, next run and log of a timer", "ពាក្យបញ្ជាដែលបង្ហាញស្ថានភាព ការរត់បន្ទាប់ និងកំណត់ហេតុរបស់ timer"],
  lim: LIM,
  opts: [unitArg, userMode],
  s: [{}, { name: "report", userMode: true }],
  rel: ["systemd-timer-list-command-generator", "systemd-timer-troubleshooting-tool", "cron-journalctl-command-generator"],
  refs: ["systemd-timer"],
  run: (o) => {
    const n = ident(o, "name", "backup");
    const s = o.bool("userMode", false) ? "systemctl --user" : "systemctl";
    const j = o.bool("userMode", false) ? "journalctl --user" : "journalctl";
    return out(
      `${s} status ${n}.timer --no-pager\n${s} list-timers ${n}.timer --no-pager\n${s} show ${n}.timer -p NextElapseUSecRealtime -p LastTriggerUSec -p Result\n${s} status ${n}.service --no-pager\n${j} -u ${n}.service -n 50 --no-pager\n`,
      "timer-status.sh",
    );
  },
});
const listCmd = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាបញ្ជី Systemd Timer",
  subj: ["commands that list timers (active, all, user)", "ពាក្យបញ្ជាដែលរាយ timer (សកម្ម ទាំងអស់ អ្នកប្រើ)"],
  lim: LIM,
  opts: [
    bo("all", true, "Include inactive timers (--all).", "រួមបញ្ចូល timer ដែលមិនសកម្ម (--all)។"),
    userMode,
    tx("pattern", "", "Only timers matching this pattern, for example 'backup*'.", "តែ timer ដែលត្រូវនឹងលំនាំនេះ ឧទាហរណ៍ 'backup*'។"),
  ],
  s: [{}, { all: false, userMode: true, pattern: "backup*" }],
  rel: ["systemd-timer-status-command-generator", "systemd-timer-enable-disable-generator", "systemd-timer-troubleshooting-tool"],
  refs: ["systemd-timer"],
  run: (o) => {
    const s = o.bool("userMode", false) ? "systemctl --user" : "systemctl";
    const p = line(o, "pattern", "");
    if (p && !/^[A-Za-z0-9*?.@_-]+$/.test(p)) fail("bBadName", { name: "pattern" });
    return out(
      `${s} list-timers${o.bool("all", true) ? " --all" : ""} --no-pager${p ? ` ${shq(p)}` : ""}\n\n# Columns: NEXT, LEFT, LAST, PASSED, UNIT, ACTIVATES. "n/a" in NEXT means the timer has no future trigger.\n`,
      "list-timers.sh",
    );
  },
});
const enableDisable = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាបើក / បិទ Systemd Timer",
  subj: ["commands that enable, start, stop or disable a timer", "ពាក្យបញ្ជាដែលបើក ចាប់ផ្តើម បញ្ឈប់ ឬបិទ timer"],
  lim: LIM,
  opts: [unitArg, se("action", ["enable", "disable", "start", "stop", "mask", "unmask"], "enable", "Action.", "សកម្មភាព។"), userMode],
  s: [{}, { name: "report", action: "disable", userMode: true }],
  rel: ["systemd-timer-status-command-generator", "systemd-timer-installation-script-generator", "systemd-timer-troubleshooting-tool"],
  refs: ["systemd-timer"],
  run: (o) => {
    const n = ident(o, "name", "backup");
    const a = o.choice("action", ["enable", "disable", "start", "stop", "mask", "unmask"], "enable");
    const s = sc(o);
    const lines: string[] = [];
    if (a === "enable")
      lines.push(`${s} enable --now ${n}.timer`, "# --now also starts it. Enabling the .service is not needed: the timer starts it.");
    if (a === "disable")
      lines.push(`${s} disable --now ${n}.timer`, `# A job that is running now keeps running; stop it with: ${s} stop ${n}.service`);
    if (a === "start") lines.push(`${s} start ${n}.timer`, `# To run the job once right now: ${s} start ${n}.service`);
    if (a === "stop") lines.push(`${s} stop ${n}.timer`, "# The timer starts again at boot unless it is disabled.");
    if (a === "mask") lines.push(`# WARNING: a masked unit cannot be started at all, not even by hand.`, `${s} mask ${n}.timer`);
    if (a === "unmask") lines.push(`${s} unmask ${n}.timer`);
    return out(`${lines.join("\n")}\n`, "timer-action.sh");
  },
});

const RULES: Rule[] = [
  {
    id: "not-found",
    re: /(Unit .*\.(timer|service) (could not be found|not found)|Failed to (enable|start) unit: Unit file .* does not exist|Unit file .* does not exist)/i,
    cause: "The unit file is not where systemd looks (or its name is misspelled).",
    fix: "Copy it to /etc/systemd/system, run systemctl daemon-reload, check the exact name with systemctl list-unit-files.",
  },
  {
    id: "inactive-dead",
    re: /Active:\s+inactive \(dead\)/i,
    cause: "The unit is not active. A timer that was never started or enabled does not fire.",
    fix: "systemctl enable --now NAME.timer, then systemctl list-timers.",
  },
  {
    id: "bad-calendar",
    re: /(Failed to parse calendar specification|Invalid calendar|Failed to parse calendar|Calendar event expression)/i,
    cause: "OnCalendar= could not be parsed.",
    fix: "Check it with systemd-analyze calendar 'EXPR'.",
  },
  {
    id: "bad-timespan",
    re: /(Failed to parse (time span|timespan)|Invalid time span)/i,
    cause: "A time span (OnBootSec, AccuracySec...) is not valid.",
    fix: "Use values such as 30s, 5min, 2h, 1d.",
  },
  {
    id: "no-next",
    re: /^\s*n\/a\s+n\/a\s+.*\.timer/i,
    cause: "list-timers shows n/a for NEXT: the timer has no future trigger (never activated, or all monotonic triggers already passed).",
    fix: "Check Active: state, restart the timer, and make sure OnCalendar or OnUnitActiveSec has a starting trigger.",
  },
  {
    id: "exec-203",
    re: /status=203\/EXEC|Failed to execute command: (No such file|Permission denied|Exec format)/i,
    cause: "ExecStart could not be executed: wrong path, missing execute permission or missing shebang.",
    fix: "Use an absolute path, chmod +x, and test the command as the service user.",
  },
  {
    id: "chdir-200",
    re: /status=200\/CHDIR/i,
    cause: "WorkingDirectory= does not exist or is not accessible.",
    fix: "Create the directory or fix its permissions.",
  },
  {
    id: "user-217",
    re: /status=217\/USER/i,
    cause: "User= or Group= does not exist on this system.",
    fix: "Create the account or fix the name.",
  },
  {
    id: "namespace-226",
    re: /status=226\/NAMESPACE|Failed to set up mount namespacing/i,
    cause: "A sandboxing option (ProtectSystem, ReadWritePaths, PrivateTmp) refers to a path that does not exist.",
    fix: "Create the path or remove it from ReadWritePaths/ReadOnlyPaths.",
  },
  {
    id: "exit-code",
    re: /code=exited, status=([1-9]\d*)|Main process exited, code=exited, status=/i,
    cause: "The job ran but exited with a non-zero status.",
    fix: "Read the job output with journalctl -u NAME.service and fix the script.",
  },
  {
    id: "timeout",
    re: /(timed out|Timed out|Failed with result 'timeout'|start operation timed out)/,
    cause: "The job ran longer than TimeoutStartSec and was killed.",
    fix: "Raise TimeoutStartSec or make the job faster; oneshot services have no startup timeout by default.",
  },
  {
    id: "start-limit",
    re: /(start request repeated too quickly|Start request repeated too quickly)/i,
    cause: "The unit was started too often and hit StartLimitBurst.",
    fix: "Fix the cause of the repeated start; reset with systemctl reset-failed NAME.service.",
  },
  {
    id: "masked",
    re: /(is masked|Loaded: masked)/i,
    cause: "The unit is masked and can never start.",
    fix: "systemctl unmask NAME.timer (if you really want it).",
  },
  {
    id: "condition",
    re: /(Condition check resulted in .* being skipped|ConditionPathExists=.* failed|Condition.*failed)/i,
    cause: "A Condition*= line is false, so the service was skipped.",
    fix: "Check the condition path or setting.",
  },
  {
    id: "dependency",
    re: /Dependency failed for|Job .* failed because a required dependency failed/i,
    cause: "A dependency (Requires=, network, mount) failed.",
    fix: "Check the dependency with systemctl status.",
  },
  {
    id: "bus",
    re: /Failed to connect to bus|XDG_RUNTIME_DIR/i,
    cause: "User timers need a user session bus (XDG_RUNTIME_DIR). Over ssh or in cron it may be missing.",
    fix: "Use loginctl enable-linger USER and export XDG_RUNTIME_DIR=/run/user/$(id -u).",
  },
  {
    id: "no-install",
    re: /(The unit files have no installation config|has no installation config)/i,
    cause: "The unit has no [Install] section, so enable does nothing.",
    fix: "Add [Install] WantedBy=timers.target to the .timer.",
  },
  {
    id: "unused-reload",
    re: /(changed on disk|Run 'systemctl daemon-reload')/i,
    cause: "The unit file changed on disk and systemd still uses the old copy.",
    fix: "systemctl daemon-reload, then restart the timer.",
  },
  {
    id: "permission",
    re: /Permission denied/i,
    cause: "A permission problem (file access, SELinux or sandboxing).",
    fix: "Check file modes, SELinux (ausearch -m avc) and ReadWritePaths.",
  },
];
const trouble = mk({
  kh: "ឧបករណ៍ដោះស្រាយបញ្ហា Systemd Timer",
  subj: [
    "a list of likely causes found in pasted systemctl status / list-timers / journal text",
    "បញ្ជីមូលហេតុដែលអាចកើតមានដែលរកឃើញក្នុងអត្ថបទ systemctl status / list-timers / journal ដែលបានបិទភ្ជាប់",
  ],
  input: true,
  lim: lim(
    "Matches known message patterns in the text you paste and shows the line it matched. It cannot see your machine, so it can miss a cause and never proves one.",
    "ផ្គូផ្គងលំនាំសារដែលស្គាល់ក្នុងអត្ថបទដែលអ្នកបិទភ្ជាប់ ហើយបង្ហាញបន្ទាត់ដែលវាត្រូវនឹង។ វាមើលមិនឃើញម៉ាស៊ីនរបស់អ្នក ដូច្នេះអាចខកខានមូលហេតុ ហើយមិនដែលបញ្ជាក់ពីមូលហេតុណាមួយទេ។",
  ),
  s: [
    {
      input:
        "● backup.service - Nightly backup\n   Loaded: loaded (/etc/systemd/system/backup.service; static)\n   Active: failed (Result: exit-code) since Thu 2026-01-15 02:00:03 UTC\n  Process: 812 ExecStart=/usr/local/bin/backup.sh (code=exited, status=203/EXEC)\n",
    },
    {
      input:
        "NEXT LEFT LAST PASSED UNIT ACTIVATES\nn/a n/a n/a n/a backup.timer backup.service\nFailed to parse calendar specification 'Mon..Fri 25:00'\n",
    },
  ],
  rel: ["systemd-timer-validator", "systemd-timer-status-command-generator", "cron-journalctl-command-generator"],
  refs: REFS,
  run: (_o, text) => troubleReport(textOf(text, "systemctl output"), RULES, "systemd timer"),
});

void unitEsc;
void SERVICE_KEYS;
void normalizeCal;
void parseOnCalendar;
void int;
void ({} as Pair);

export const systemdTools: Record<string, CronTool> = {
  "systemd-timer-generator": timerGen,
  "systemd-timer-editor": editor,
  "systemd-timer-validator": validator,
  "systemd-timer-analyzer": analyzer,
  "systemd-service-generator": serviceGen,
  "systemd-oncalendar-expression-generator": onCalGen,
  "systemd-oncalendar-expression-validator": calValidator,
  "systemd-oncalendar-expression-explainer": explainer,
  "systemd-timer-next-execution-calculator": nextCalc,
  "systemd-monotonic-timer-generator": monotonic,
  "systemd-realtime-timer-generator": realtime,
  "systemd-persistent-timer-generator": persistentGen,
  "systemd-randomized-delay-generator": randomized,
  "systemd-timer-dependency-generator": dependency,
  "systemd-timer-installation-script-generator": installScript,
  "systemd-timer-status-command-generator": statusCmd,
  "systemd-timer-list-command-generator": listCmd,
  "systemd-timer-enable-disable-generator": enableDisable,
  "systemd-timer-troubleshooting-tool": trouble,
};
