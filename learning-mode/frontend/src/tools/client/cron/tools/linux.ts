/* Cron Tools, Linux Cron Command Generators (21 tools). Every tool returns shell text for the user to read and run; nothing is executed here. */
import {
  cronEscape,
  cronKh,
  destructiveWarning,
  ident,
  line,
  lim,
  mk,
  out,
  schedLine,
  se,
  ta,
  tx,
  bo,
  nu,
  O,
  shq,
  shw,
  type CronTool,
  type Opts,
  type Pair,
} from "../core/b-kit";
import { vixieSchedule } from "../core/b-sched";
import { fail } from "../core/errors";

const DISTROS = ["debian", "rhel", "arch", "alpine", "macos"] as const;
type Distro = (typeof DISTROS)[number];
const distroOpt = se(
  "distro",
  DISTROS,
  "debian",
  "Linux family: debian (Debian, Ubuntu), rhel (RHEL, Fedora, Rocky, Alma, CentOS), arch, alpine or macos (cron exists but launchd is preferred).",
  "គ្រួសារ Linux៖ debian (Debian, Ubuntu), rhel (RHEL, Fedora, Rocky, Alma, CentOS), arch, alpine ឬ macos (មាន cron ប៉ុន្តែ launchd ត្រូវបានពេញចិត្ត)។",
);
const userOpt = tx(
  "user",
  "",
  "User whose crontab is meant (empty = the current user).",
  "អ្នកប្រើដែល crontab ត្រូវបានចង់បាន (ទទេ = អ្នកប្រើបច្ចុប្បន្ន)។",
);

const LIM = lim(
  "Commands follow the Vixie/cronie crontab(1) interface and each distribution's service names (Debian cron, RHEL/Fedora crond, Arch cronie, Alpine OpenRC crond). BusyBox and fcron differ in flags. Run them as root or with sudo where shown.",
  "ពាក្យបញ្ជាធ្វើតាមចំណុចប្រទាក់ crontab(1) របស់ Vixie/cronie និងឈ្មោះសេវារបស់ចែកចាយនីមួយៗ (Debian cron, RHEL/Fedora crond, Arch cronie, Alpine OpenRC crond)។ BusyBox និង fcron មានទង់ខុសគ្នា។ រត់ជា root ឬជាមួយ sudo ដែលបានបង្ហាញ។",
);
const REFS = ["man-crontab-1", "man-cron-8"];

const dist = (o: Opts): Distro => o.choice("distro", DISTROS, "debian");
const uOf = (o: Opts): string => {
  const u = line(o, "user", "");
  if (u !== "" && !/^[A-Za-z_][A-Za-z0-9_.-]{0,31}\$?$/.test(u)) fail("bBadName", { name: "user" });
  return u;
};
const uf = (u: string): string => (u ? ` -u ${shw(u)}` : "");
const unitOf = (d: Distro): string => (d === "debian" ? "cron" : d === "arch" ? "cronie" : "crond");

function svc(d: Distro, action: string): string[] {
  const unit = unitOf(d);
  if (d === "alpine") {
    const m: Record<string, string> = {
      status: `rc-service ${unit} status`,
      start: `rc-service ${unit} start`,
      stop: `rc-service ${unit} stop`,
      restart: `rc-service ${unit} restart`,
      enable: `rc-update add ${unit} default`,
      disable: `rc-update del ${unit} default`,
    };
    return [cronKh() ? "# Alpine ប្រើ OpenRC" : `# Alpine uses OpenRC`, m[action]];
  }
  if (d === "macos")
    return [
      "# macOS runs cron from launchd (com.vix.cron). It is started on demand when a crontab exists.",
      ...(action === "status"
        ? ["sudo launchctl list | grep -i cron || echo 'cron is not loaded (it starts when a crontab is installed)'"]
        : []),
      ...(action === "start" || action === "enable"
        ? ["sudo launchctl load -w /System/Library/LaunchDaemons/com.vix.cron.plist   # may be blocked by System Integrity Protection"]
        : []),
      ...(action === "stop" || action === "disable" ? ["sudo launchctl unload -w /System/Library/LaunchDaemons/com.vix.cron.plist"] : []),
      ...(action === "restart"
        ? [
            "sudo launchctl unload /System/Library/LaunchDaemons/com.vix.cron.plist && sudo launchctl load /System/Library/LaunchDaemons/com.vix.cron.plist",
          ]
        : []),
      "# Apple recommends launchd jobs (see launchd.plist(5)) instead of cron.",
    ];
  const sysd: Record<string, string> = {
    status: `systemctl status ${unit} --no-pager`,
    start: `sudo systemctl start ${unit}`,
    stop: `sudo systemctl stop ${unit}`,
    restart: `sudo systemctl restart ${unit}`,
    enable: `sudo systemctl enable --now ${unit}`,
    disable: `sudo systemctl disable --now ${unit}`,
  };
  const sysv: Record<string, string> = {
    status: `service ${unit} status`,
    start: `sudo service ${unit} start`,
    stop: `sudo service ${unit} stop`,
    restart: `sudo service ${unit} restart`,
    enable: `sudo update-rc.d ${unit} defaults`,
    disable: `sudo update-rc.d ${unit} disable`,
  };
  // Arch has no SysV init; RHEL manages boot links with chkconfig, not update-rc.d.
  if (d === "arch") return [sysd[action]];
  if (d === "rhel") Object.assign(sysv, { enable: `sudo chkconfig ${unit} on`, disable: `sudo chkconfig ${unit} off` });
  return [sysd[action], `# without systemd (older SysV init): ${sysv[action]}`];
}

const svcTool = (action: string, kh: string, subj: Pair, extra: string[], rel: string[]) =>
  mk({
    kh,
    subj,
    lim: LIM,
    opts: [distroOpt],
    s: [{ distro: "debian" }, { distro: "alpine" }],
    rel,
    refs: REFS,
    run: (o) => {
      const d = dist(o);
      const warn =
        action === "stop" || action === "disable"
          ? [
              `# WARNING: while cron is ${action === "stop" ? "stopped" : "disabled"} no scheduled job runs and nothing catches up the missed runs (anacron aside).`,
              "",
            ]
          : [];
      return out(`${[...warn, ...svc(d, action), ...extra].join("\n")}\n`, `cron-${action}.sh`);
    },
  });

const SVC_REL = ["cron-service-status-command-generator", "cron-service-restart-command-generator", "cron-service-log-command-generator"];

const list = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាបង្ហាញ Crontab",
  subj: ["commands that list crontabs (user, other users, system files)", "ពាក្យបញ្ជាដែលបង្ហាញ crontab (អ្នកប្រើ អ្នកប្រើផ្សេង ឯកសារប្រព័ន្ធ)"],
  lim: LIM,
  opts: [
    distroOpt,
    userOpt,
    bo(
      "all",
      false,
      "Also show how to list every user's crontab and the system files.",
      "បង្ហាញរបៀបរាយ crontab របស់អ្នកប្រើទាំងអស់ និងឯកសារប្រព័ន្ធផងដែរ។",
    ),
  ],
  s: [{}, { distro: "rhel", user: "deploy", all: true }],
  rel: ["crontab-edit-command-generator", "crontab-user-command-generator", "crontab-parser"],
  refs: REFS,
  run: (o) => {
    const d = dist(o);
    const u = uOf(o);
    const spool =
      d === "debian"
        ? "/var/spool/cron/crontabs"
        : d === "alpine"
          ? "/etc/crontabs"
          : d === "macos"
            ? "/usr/lib/cron/tabs"
            : "/var/spool/cron";
    const L2 = [
      `crontab -l${uf(u)}`,
      u ? `# as root: sudo crontab -l -u ${shw(u)}` : "# list another user's crontab as root: sudo crontab -l -u USER",
    ];
    if (o.bool("all", false))
      L2.push(
        "",
        "# every user's crontab (as root)",
        `for u in $(cut -d: -f1 /etc/passwd); do echo "== $u =="; sudo crontab -l -u "$u" 2>/dev/null; done`,
        `sudo ls -l ${spool}`,
        "",
        "# system-wide files",
        "cat /etc/crontab",
        "ls -l /etc/cron.d /etc/cron.hourly /etc/cron.daily /etc/cron.weekly /etc/cron.monthly",
      );
    return out(`${L2.join("\n")}\n`, "crontab-list.sh");
  },
});

const edit = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាកែ Crontab",
  subj: ["commands that open a crontab in your editor", "ពាក្យបញ្ជាដែលបើក crontab ក្នុងកម្មវិធីកែសម្រួលរបស់អ្នក"],
  lim: LIM,
  opts: [
    userOpt,
    se(
      "editor",
      ["default", "nano", "vim", "vi", "nvim", "emacs"],
      "default",
      "Editor to use for this run (default = $VISUAL or $EDITOR).",
      "កម្មវិធីកែសម្រួលសម្រាប់ដំណើរការនេះ (default = $VISUAL ឬ $EDITOR)។",
    ),
  ],
  s: [{}, { user: "www-data", editor: "nano" }],
  rel: ["crontab-list-command-generator", "crontab-install-command-generator", "crontab-formatter"],
  refs: REFS,
  run: (o) => {
    const u = uOf(o);
    const e = o.choice("editor", ["default", "nano", "vim", "vi", "nvim", "emacs"], "default");
    const pre = e === "default" ? "" : `EDITOR=${e} `;
    return out(
      `${pre}crontab -e${uf(u)}\n\n# crontab -e saves only when the editor exits normally and checks the syntax of the lines on save (Vixie/Debian).\n# ${cronKh() ? "សូមប្រាកដថាឯកសារបញ្ចប់ដោយតួចុះបន្ទាត់។" : "Make sure the file ends with a newline."}\n# Back up first: crontab -l${uf(u)} > crontab.backup\n`,
      "crontab-edit.sh",
    );
  },
});

const install = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាដំឡើង Crontab",
  subj: ["commands that install a crontab from a file or append one line safely", "ពាក្យបញ្ជាដែលដំឡើង crontab ពីឯកសារ ឬបន្ថែមមួយបន្ទាត់ដោយសុវត្ថិភាព"],
  lim: LIM,
  opts: [userOpt, tx("file", "mycron.txt", "Crontab file to install.", "ឯកសារ crontab ដែលត្រូវដំឡើង។"), O.schedule, O.command],
  s: [{}, { user: "deploy", file: "/etc/myapp/deploy.cron", schedule: "30 3 * * *", command: "/usr/local/bin/cleanup.sh" }],
  rel: ["crontab-edit-command-generator", "crontab-remove-command-generator", "crontab-installation-script-generator"],
  refs: REFS,
  run: (o) => {
    const u = uOf(o);
    const f = line(o, "file", "mycron.txt", true);
    const sc = vixieSchedule(schedLine(o));
    const cmd = cronEscape(line(o, "command", "/usr/local/bin/backup.sh", true));
    return out(
      `# ${cronKh() ? "1. រក្សាទុក crontab បច្ចុប្បន្នជាមុន" : "1. Save the current crontab first"}
crontab -l${uf(u)} > "crontab.backup.$(date +%s)" 2>/dev/null || true

# ${cronKh() ? "2. ជំនួស crontab ទាំងមូលដោយឯកសារដែលបញ្ចប់ដោយតួចុះបន្ទាត់" : "2. Replace the whole crontab with a file (the file must end with a newline)"}
crontab${uf(u)} ${shq(f)}

# ${cronKh() ? "3. ឬបន្ថែមតែមួយបន្ទាត់ដោយមិនបាត់បន្ទាត់ផ្សេងទៀត" : "3. Or append ONE line without losing the others"}
( crontab -l${uf(u)} 2>/dev/null; echo ${shq(`${sc.text} ${cmd}`)} ) | crontab${uf(u)} -

# WARNING: step 2 and any command that ends in "| crontab -" replace everything. If "crontab -l" fails
# because of a typo the pipe can install an EMPTY crontab; keep the backup from step 1.
`,
      "crontab-install.sh",
    );
  },
});

const remove = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាលុប Crontab",
  subj: ["commands that remove a crontab, with a backup and a confirmation", "ពាក្យបញ្ជាដែលលុប crontab ជាមួយការបម្រុងទុក និងការបញ្ជាក់"],
  lim: lim(
    "crontab -r deletes the whole crontab immediately and without asking (the -i prompt exists on Debian and cronie only). The active line is written only when you tick confirm.",
    "crontab -r លុប crontab ទាំងមូលភ្លាមៗដោយមិនសួរ (ជម្រើស -i មាននៅ Debian និង cronie ប៉ុណ្ណោះ)។ បន្ទាត់សកម្មត្រូវបានសរសេរលុះត្រាតែអ្នកធីក confirm។",
  ),
  opts: [userOpt, O.confirm],
  s: [{}, { user: "deploy", confirm: true }],
  rel: ["crontab-list-command-generator", "crontab-install-command-generator", "crontab-backup-script-generator"],
  refs: REFS,
  run: (o) => {
    const u = uOf(o);
    const c = o.bool("confirm", false);
    return out(
      `${destructiveWarning("removes a crontab")}
# a. look at what would be removed
crontab -l${uf(u)}

# b. save it
crontab -l${uf(u)} > "crontab.backup.$(date +%s)"

# c. remove it (-i asks for confirmation on Debian and cronie)
${c ? "" : "# "}crontab -r${u ? uf(u) : ""} -i
`,
      "crontab-remove.sh",
    );
  },
});

const userCmd = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Crontab តាមអ្នកប្រើ",
  subj: [
    "commands that manage another user's crontab and the cron.allow / cron.deny lists",
    "ពាក្យបញ្ជាដែលគ្រប់គ្រង crontab របស់អ្នកប្រើផ្សេង និងបញ្ជី cron.allow / cron.deny",
  ],
  lim: LIM,
  opts: [
    tx("user", "deploy", "Target user.", "អ្នកប្រើគោលដៅ។"),
    se(
      "policy",
      ["allow", "deny", "none"],
      "allow",
      "Add the user to cron.allow, to cron.deny, or only show crontab commands.",
      "បន្ថែមអ្នកប្រើទៅ cron.allow ទៅ cron.deny ឬបង្ហាញតែពាក្យបញ្ជា crontab។",
    ),
  ],
  s: [{}, { user: "alice", policy: "deny" }],
  rel: ["crontab-list-command-generator", "cron-ownership-command-generator", "crontab-user-configuration-generator"],
  refs: REFS,
  run: (o) => {
    const u = ident(o, "user", "deploy");
    const p = o.choice("policy", ["allow", "deny", "none"], "allow");
    const L3 = [`sudo crontab -l -u ${u}`, `sudo crontab -e -u ${u}`, `sudo crontab -u ${u} file.cron`];
    if (p !== "none")
      L3.push(
        "",
        `# ${cronKh() ? "បើមាន /etc/cron.allow មានតែអ្នកប្រើក្នុងបញ្ជីប៉ុណ្ណោះអាចប្រើ crontab បាន។ បើគ្មាន ប្រព័ន្ធអាន /etc/cron.deny។" : "If /etc/cron.allow exists only the users listed in it may use crontab; otherwise /etc/cron.deny is read."}`,
        `echo ${u} | sudo tee -a /etc/cron.${p} > /dev/null`,
        `sudo chown root:root /etc/cron.${p} && sudo chmod 640 /etc/cron.${p}`,
        p === "allow" ? "# WARNING: creating /etc/cron.allow locks out every user not listed in it (root always may)." : "",
      );
    return out(`${L3.filter((x, i, a) => !(x === "" && a[i - 1] === "")).join("\n")}\n`, "crontab-user.sh");
  },
});

const LOGS: Record<Distro, string[]> = {
  debian: [
    "sudo grep CRON /var/log/syslog | tail -n 50",
    "sudo journalctl -u cron --since '1 hour ago' --no-pager",
    "# Ubuntu minimal images may not write /var/log/syslog; use journalctl.",
  ],
  rhel: ["sudo tail -n 50 /var/log/cron", "sudo journalctl -u crond --since '1 hour ago' --no-pager"],
  arch: ["sudo journalctl -u cronie --since '1 hour ago' --no-pager"],
  alpine: ["sudo tail -n 50 /var/log/messages   # crond logs through syslog; start crond with -L /var/log/cron.log to write a file"],
  macos: ["log show --last 1h --predicate 'process == \"cron\"'"],
};
const logCmd = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាមើលកំណត់ហេតុ Cron",
  subj: ["commands that show the cron service log", "ពាក្យបញ្ជាដែលបង្ហាញកំណត់ហេតុសេវា cron"],
  lim: LIM,
  opts: [
    distroOpt,
    tx(
      "filter",
      "",
      "Only lines containing this text (a user name or part of a command).",
      "តែបន្ទាត់ដែលមានអត្ថបទនេះ (ឈ្មោះអ្នកប្រើ ឬផ្នែកនៃពាក្យបញ្ជា)។",
    ),
  ],
  s: [{}, { distro: "rhel", filter: "backup" }],
  rel: ["cron-journalctl-command-generator", "cron-job-verification-command-generator", "cron-service-status-command-generator"],
  refs: REFS,
  run: (o) => {
    const f = line(o, "filter", "");
    const body = LOGS[dist(o)].map((l) => (f && !l.startsWith("#") ? `${l.replace(/ #.*$/, "")} | grep -F -- ${shq(f)}` : l));
    return out(
      `${body.join("\n")}\n\n# ${cronKh() ? "កំណត់ហេតុបង្ហាញពេល cron ចាប់ផ្ដើមការងារ តែមិនបញ្ជាក់ពីជោគជ័យទេ។ លទ្ធផលត្រូវផ្ញើទៅអ៊ីមែល ឬឯកសារកំណត់ហេតុរបស់អ្នក។" : "The log shows when cron STARTED a job, not whether the command succeeded; the output goes to mail or your own log file."}\n`,
      "cron-log.sh",
    );
  },
});

const journalctl = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Journalctl សម្រាប់ Cron",
  subj: ["a journalctl command for the cron service with time range and filters", "ពាក្យបញ្ជា journalctl សម្រាប់សេវា cron ជាមួយចន្លោះពេល និងតម្រង"],
  lim: LIM,
  opts: [
    se(
      "unit",
      ["cron", "crond", "cronie", "anacron"],
      "cron",
      "Systemd unit name (cron on Debian, crond on RHEL, cronie on Arch).",
      "ឈ្មោះ unit របស់ systemd (cron នៅ Debian, crond នៅ RHEL, cronie នៅ Arch)។",
    ),
    tx(
      "since",
      "1 hour ago",
      "Start of the time range (journalctl --since syntax).",
      "ចំណុចចាប់ផ្តើមនៃចន្លោះពេល (វាក្យសម្ព័ន្ធ journalctl --since)។",
    ),
    tx("until", "", "End of the time range (empty = now).", "ចុងបញ្ចប់នៃចន្លោះពេល (ទទេ = ឥឡូវ)។"),
    nu("lines", 100, 1, 100000, "Number of lines (-n).", "ចំនួនបន្ទាត់ (-n)។"),
    se("priority", ["any", "err", "warning", "notice", "info"], "any", "Minimum priority.", "អទិភាពអប្បបរមា។"),
    bo("follow", false, "Follow new lines (-f).", "តាមដានបន្ទាត់ថ្មី (-f)។"),
    tx("grep", "", "Show only messages matching this regular expression (--grep).", "បង្ហាញតែសារដែលត្រូវនឹង regex នេះ (--grep)។"),
  ],
  s: [{}, { unit: "crond", since: "yesterday", until: "today", priority: "warning", follow: false, grep: "backup" }],
  rel: ["cron-service-log-command-generator", "cron-job-verification-command-generator", "systemd-timer-status-command-generator"],
  refs: ["man-cron-8", "systemd-service"],
  run: (o) => {
    const q = (v: string) => shq(v);
    const parts = ["journalctl", "-u", o.choice("unit", ["cron", "crond", "cronie", "anacron"], "cron"), "--no-pager"];
    const since = line(o, "since", "1 hour ago");
    const until = line(o, "until", "");
    if (since) parts.push("--since", q(since));
    if (until) parts.push("--until", q(until));
    const pr = o.choice("priority", ["any", "err", "warning", "notice", "info"], "any");
    if (pr !== "any") parts.push("-p", pr);
    const g = line(o, "grep", "");
    if (g) parts.push("--grep", q(g));
    parts.push("-n", String(o.int("lines", 100, 1, 100000)));
    if (o.bool("follow", false)) parts.push("-f");
    return out(
      `${parts.join(" ")}\n\n# ${cronKh() ? "បន្ថែម -o short-iso សម្រាប់ពេលវេលាទម្រង់ ISO ឬ -o json សម្រាប់លទ្ធផលដែលម៉ាស៊ីនអាចអានបាន។" : "Add -o short-iso for ISO timestamps or -o json for machine-readable output."}\n`,
      "journalctl.sh",
    );
  },
});

const verify = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាផ្ទៀងផ្ទាត់ការងារ Cron",
  subj: ["commands that check a cron job is installed and has run", "ពាក្យបញ្ជាដែលពិនិត្យថាការងារ cron ត្រូវបានដំឡើង និងបានដំណើរការ"],
  lim: LIM,
  opts: [
    distroOpt,
    userOpt,
    tx(
      "pattern",
      "backup.sh",
      "Text that identifies the job in the crontab and the log.",
      "អត្ថបទដែលកំណត់អត្តសញ្ញាណការងារក្នុង crontab និងកំណត់ហេតុ។",
    ),
  ],
  s: [{}, { distro: "rhel", user: "deploy", pattern: "report" }],
  rel: ["cron-service-log-command-generator", "cron-job-manual-execution-command-generator", "cron-journalctl-command-generator"],
  refs: REFS,
  run: (o) => {
    const d = dist(o);
    const u = uOf(o);
    const p = shq(line(o, "pattern", "backup.sh", true));
    return out(
      `# 1. is the daemon running?
${svc(d, "status").filter((x) => !x.startsWith("#"))[0]}

# 2. is the job in a crontab?
crontab -l${uf(u)} | grep -F -- ${p}
grep -rF -- ${p} /etc/crontab /etc/cron.d/ 2>/dev/null

# 3. did cron start it?
${LOGS[d][0].replace(/ #.*$/, "")} | grep -F -- ${p}

# 4. did the command write what you expect? Check the log file or the mail of the user:
#    sudo tail -n 20 /var/mail/${u || "$USER"}
`,
      "cron-verify.sh",
    );
  },
});

const PKG: Record<Distro, string[]> = {
  debian: ["sudo apt-get update", "sudo apt-get install -y cron", "sudo systemctl enable --now cron"],
  rhel: ["sudo dnf install -y cronie", "sudo systemctl enable --now crond   # on older systems use yum instead of dnf"],
  arch: ["sudo pacman -S --needed cronie", "sudo systemctl enable --now cronie"],
  alpine: [
    "apk add --no-cache dcron   # or busybox crond, already present",
    "rc-update add dcron default && rc-service dcron start",
    "# BusyBox crond: crond -b -L /var/log/cron.log",
  ],
  macos: ["# cron is built in; there is nothing to install. Prefer launchd.", "crontab -e"],
};
const installCron = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាដំឡើង Cron",
  subj: ["package commands that install and start cron", "ពាក្យបញ្ជាកញ្ចប់ដែលដំឡើង និងចាប់ផ្តើម cron"],
  lim: LIM,
  opts: [distroOpt],
  s: [{}, { distro: "rhel" }],
  rel: ["cron-service-enable-command-generator", "cron-service-status-command-generator", "crontab-edit-command-generator"],
  refs: REFS,
  run: (o) => out(`${PKG[dist(o)].join("\n")}\n`, "cron-install.sh"),
});

const fileOpts = [
  tx("user", "deploy", "User that owns the crontab or script.", "អ្នកប្រើដែលជាម្ចាស់ crontab ឬស្គ្រីប។"),
  tx("script", "/usr/local/bin/backup.sh", "Script the job runs.", "ស្គ្រីបដែលការងារដំណើរការ។"),
  distroOpt,
];
const perm = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាសិទ្ធិឯកសារ Cron",
  subj: ["chmod commands for the cron files and the job script", "ពាក្យបញ្ជា chmod សម្រាប់ឯកសារ cron និងស្គ្រីបការងារ"],
  lim: LIM,
  opts: fileOpts,
  s: [{}, { user: "www-data", script: "/opt/app/job.sh", distro: "rhel" }],
  rel: ["cron-ownership-command-generator", "crontab-permission-checker", "cron-job-manual-execution-command-generator"],
  refs: REFS,
  run: (o) => {
    const d = dist(o);
    const u = ident(o, "user", "deploy");
    const s = line(o, "script", "/usr/local/bin/backup.sh", true);
    const spool = d === "debian" ? `/var/spool/cron/crontabs/${u}` : `/var/spool/cron/${u}`;
    return out(
      `sudo chmod 644 /etc/crontab
sudo chmod 644 /etc/cron.d/*          # data files, not executable
sudo chmod 755 /etc/cron.daily/*      # run-parts only runs executable files
sudo chmod 600 ${spool}   # user crontabs are private
sudo chmod 750 ${shq(s)}              # the job script: executable by owner and group, not world-writable
sudo chmod 640 /etc/cron.allow /etc/cron.deny 2>/dev/null || true
ls -l /etc/crontab /etc/cron.d ${spool} ${shq(s)}
`,
      "cron-permissions.sh",
    );
  },
});
const owner = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាម្ចាស់ឯកសារ Cron",
  subj: ["chown commands for the cron files and the job script", "ពាក្យបញ្ជា chown សម្រាប់ឯកសារ cron និងស្គ្រីបការងារ"],
  lim: LIM,
  opts: fileOpts,
  s: [{}, { user: "backup", script: "/srv/backup/run.sh", distro: "arch" }],
  rel: ["cron-file-permission-command-generator", "crontab-permission-checker", "crontab-user-command-generator"],
  refs: REFS,
  run: (o) => {
    const d = dist(o);
    const u = ident(o, "user", "deploy");
    const s = line(o, "script", "/usr/local/bin/backup.sh", true);
    const spool = d === "debian" ? `/var/spool/cron/crontabs/${u}` : `/var/spool/cron/${u}`;
    return out(
      `sudo chown root:root /etc/crontab /etc/cron.d/*        # cron refuses these files when they are not owned by root
sudo chown ${u}:${d === "debian" ? "crontab" : u} ${spool}
sudo chown ${u}:${u} ${shq(s)}
# Prefer 'crontab -u ${u} -e' over editing the spool file by hand.
`,
      "cron-ownership.sh",
    );
  },
});

const manual = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជារត់ការងារ Cron ដោយដៃ",
  subj: ["a command that runs a job the way cron would (minimal environment)", "ពាក្យបញ្ជាដែលរត់ការងារដូចដែល cron នឹងរត់ (បរិស្ថានតិចតួចបំផុត)"],
  lim: lim(
    "Approximates cron's environment (HOME, LOGNAME, SHELL=/bin/sh, PATH=/usr/bin:/bin, no terminal). Some cron versions differ in PATH and variables, and the real run also differs in time zone, mail and resource limits. The command is only shown; it runs when you paste it.",
    "ប្រហាក់ប្រហែលបរិស្ថានរបស់ cron (HOME, LOGNAME, SHELL=/bin/sh, PATH=/usr/bin:/bin គ្មានស្ថានីយ)។ cron ខ្លះមាន PATH និងអថេរខុសគ្នា ហើយការរត់ពិតក៏ខុសក្នុងល្វែងម៉ោង អ៊ីមែល និងដែនកំណត់ធនធាន។ ពាក្យបញ្ជាត្រូវបានបង្ហាញប៉ុណ្ណោះ វារត់ពេលអ្នកបិទភ្ជាប់។",
  ),
  opts: [O.command, userOpt, tx("path", "/usr/bin:/bin", "PATH given to the job.", "PATH ដែលផ្តល់ឲ្យការងារ។")],
  s: [{}, { command: "/usr/bin/date +%F > /tmp/today", user: "deploy" }],
  rel: ["cron-job-environment-test-command-generator", "cron-job-dry-run-script-generator", "cron-job-debug-script-generator"],
  refs: REFS,
  run: (o) => {
    const cmd = line(o, "command", "/usr/local/bin/backup.sh", true);
    const u = uOf(o);
    const p = line(o, "path", "/usr/bin:/bin");
    const home = u ? `$(getent passwd ${shw(u)} | cut -d: -f6)` : "$HOME";
    const run = `env -i HOME="${home}" LOGNAME=${u ? shw(u) : '"$(id -un)"'} SHELL=/bin/sh PATH=${shq(p)} /bin/sh -c ${shq(cmd)}`;
    return out(
      `# In a crontab the command line is the same, except that a literal % must be written as \\% there.
${u ? `sudo -u ${shw(u)} ` : ""}${run} < /dev/null; echo "exit status: $?"
`,
      "cron-run-manually.sh",
    );
  },
});

const envTest = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាសាកល្បងបរិស្ថានការងារ Cron",
  subj: [
    "a temporary crontab job that records the environment cron really gives a job",
    "ការងារ crontab បណ្តោះអាសន្នដែលកត់ត្រាបរិស្ថានដែល cron ផ្តល់ឲ្យការងារពិតប្រាកដ",
  ],
  lim: LIM,
  opts: [tx("outfile", "/tmp/cron-env.txt", "File that receives the environment.", "ឯកសារដែលទទួលបរិស្ថាន។")],
  s: [{}, { outfile: "/var/tmp/cron-env-check.txt" }],
  rel: ["cron-job-manual-execution-command-generator", "crontab-path-configuration-generator", "cron-job-debug-script-generator"],
  refs: REFS,
  run: (o) => {
    const f = line(o, "outfile", "/tmp/cron-env.txt", true);
    if (!/^\/[A-Za-z0-9._/-]+$/.test(f)) fail("bBadDir", { value: f.slice(0, 60) });
    return out(
      `# 1. add this line with: crontab -e   (it runs every minute: REMOVE it after one run)
* * * * * { date; id; pwd; echo "SHELL=$SHELL"; echo "PATH=$PATH"; env | sort; } > ${f} 2>&1

# 2. after a minute compare with your interactive shell
sleep 70; cat ${f}
diff <(sort ${f} | grep -E '^(PATH|SHELL|HOME|LOGNAME)=') <(env | sort | grep -E '^(PATH|SHELL|HOME|LOGNAME)=')

# 3. remove the test line again, then delete the file
#    crontab -e
rm -f ${f}
`,
      "cron-env-test.txt",
    );
  },
});

const dryRun = mk({
  kh: "កម្មវិធីបង្កើតស្គ្រីបសាកល្បងការងារ Cron (Dry-Run)",
  subj: ["a wrapper script that shows what a cron job would do without running it", "ស្គ្រីបរុំដែលបង្ហាញអ្វីដែលការងារ cron នឹងធ្វើដោយមិនរត់វា"],
  lim: lim(
    "The script only checks that the command exists and is executable, prints the environment, working directory and user, and shows the command line. It starts the job itself only when you run it with RUN=1.",
    "ស្គ្រីបគ្រាន់តែពិនិត្យថាពាក្យបញ្ជាមាន និងអាចប្រតិបត្តិបាន បង្ហាញបរិស្ថាន ថតការងារ និងអ្នកប្រើ ហើយបង្ហាញបន្ទាត់ពាក្យបញ្ជា។ វាចាប់ផ្តើមការងារខ្លួនឯងលុះត្រាតែអ្នករត់ជាមួយ RUN=1។",
  ),
  opts: [
    O.command,
    tx("workdir", "/", "Working directory cron would use (usually the user's home).", "ថតការងារដែល cron នឹងប្រើ (ជាធម្មតាថតផ្ទះរបស់អ្នកប្រើ)។"),
  ],
  s: [{}, { command: "/opt/app/bin/cleanup --older-than 30d", workdir: "/opt/app" }],
  rel: ["cron-job-debug-script-generator", "cron-job-manual-execution-command-generator", "crontab-linter"],
  refs: REFS,
  run: (o) => {
    const cmd = line(o, "command", "/usr/local/bin/backup.sh", true);
    const wd = line(o, "workdir", "/");
    return out(
      `#!/usr/bin/env bash
set -euo pipefail
# Dry run of a cron job. Nothing is started unless you run:  RUN=1 ./dry-run.sh
CMD=${shq(cmd)}
WORKDIR=${shq(wd)}
echo "user:    $(id -un) (uid $(id -u))"
echo "workdir: $WORKDIR"
echo "command: $CMD"
FIRST="\${CMD%% *}"
if command -v -- "$FIRST" > /dev/null 2>&1; then echo "found:   $(command -v -- "$FIRST")"; else echo "NOT FOUND: $FIRST is not in PATH=$PATH" >&2; fi
[ -d "$WORKDIR" ] || echo "WARNING: workdir does not exist" >&2
case "$CMD" in *%*) echo "WARNING: contains % (write \\\\% in a crontab)" >&2 ;; esac
echo "--- environment (cron gives a much smaller one) ---"
env | sort | head -n 40
if [ "\${RUN:-0}" = "1" ]; then
  cd -- "$WORKDIR"
  env -i HOME="$HOME" LOGNAME="$(id -un)" SHELL=/bin/sh PATH=/usr/bin:/bin /bin/sh -c "$CMD" < /dev/null
  echo "exit status: $?"
else
  echo "Dry run only: set RUN=1 to start the command."
fi
`,
      "cron-dry-run.sh",
    );
  },
});

const debug = mk({
  kh: "កម្មវិធីបង្កើតស្គ្រីបបំបាត់កំហុសការងារ Cron",
  subj: ["a wrapper script that logs environment, output and exit code of a cron job", "ស្គ្រីបរុំដែលកត់ត្រាបរិស្ថាន លទ្ធផល និងកូដចេញរបស់ការងារ cron"],
  lim: lim(
    "The wrapper runs the command you give it as arguments (so it is part of your crontab line) and appends to a log file. The environment dump can contain secrets: keep the log mode 600 and delete it after debugging.",
    "ស្គ្រីបរុំរត់ពាក្យបញ្ជាដែលអ្នកផ្តល់ជាអាគុយម៉ង់ ហើយបន្ថែមទៅឯកសារកំណត់ហេតុ។ ការបោះចោលបរិស្ថានអាចមានអាថ៌កំបាំង៖ រក្សាកំណត់ហេតុជា 600 ហើយលុបវាបន្ទាប់ពីបំបាត់កំហុស។",
  ),
  opts: [
    tx("logfile", "/var/log/cron-debug.log", "Log file written by the wrapper.", "ឯកសារកំណត់ហេតុដែលស្គ្រីបរុំសរសេរ។"),
    tx(
      "scriptPath",
      "/usr/local/bin/cron-debug.sh",
      "Where you install the wrapper (used in the crontab example).",
      "កន្លែងដែលអ្នកដំឡើងស្គ្រីបរុំ (ប្រើក្នុងឧទាហរណ៍ crontab)។",
    ),
    O.schedule,
  ],
  s: [{}, { logfile: "/tmp/job-debug.log", scriptPath: "/home/deploy/bin/cron-debug.sh", schedule: "*/5 * * * *" }],
  rel: ["cron-job-dry-run-script-generator", "cron-job-environment-test-command-generator", "cron-job-manual-execution-command-generator"],
  refs: REFS,
  run: (o) => {
    const log = line(o, "logfile", "/var/log/cron-debug.log", true);
    const sp = line(o, "scriptPath", "/usr/local/bin/cron-debug.sh", true);
    const sc = vixieSchedule(schedLine(o));
    if (!/^\/[A-Za-z0-9._/-]+$/.test(log)) fail("bBadDir", { value: log.slice(0, 60) });
    return out(
      `#!/usr/bin/env bash
# ${sp}: wrap a cron command and log what happens.
# Crontab line:  ${sc.text} ${sp} /path/to/real-job --args
set -u
LOG=${shq(log)}
umask 077
{
  echo "===== $(date -u +%Y-%m-%dT%H:%M:%SZ) start: $* ====="
  echo "user=$(id -un) pwd=$(pwd) shell=\${SHELL:-} path=$PATH"
  ulimit -a | head -n 5
  START=$(date +%s)
  "$@"
  RC=$?
  echo "===== exit status $RC after $(( $(date +%s) - START ))s ====="
  exit "$RC"
} >> "$LOG" 2>&1
`,
      "cron-debug.sh",
    );
  },
});

export const linuxTools: Record<string, CronTool> = {
  "crontab-list-command-generator": list,
  "crontab-edit-command-generator": edit,
  "crontab-install-command-generator": install,
  "crontab-remove-command-generator": remove,
  "crontab-user-command-generator": userCmd,
  "cron-service-status-command-generator": svcTool(
    "status",
    "កម្មវិធីបង្កើតពាក្យបញ្ជាមើលស្ថានភាពសេវា Cron",
    ["commands that show whether the cron service runs", "ពាក្យបញ្ជាដែលបង្ហាញថាសេវា cron កំពុងដំណើរការឬអត់"],
    ["pgrep -a cron || pgrep -a crond"],
    SVC_REL,
  ),
  "cron-service-start-command-generator": svcTool(
    "start",
    "កម្មវិធីបង្កើតពាក្យបញ្ជាចាប់ផ្តើមសេវា Cron",
    ["commands that start the cron service", "ពាក្យបញ្ជាដែលចាប់ផ្តើមសេវា cron"],
    [],
    SVC_REL,
  ),
  "cron-service-stop-command-generator": svcTool(
    "stop",
    "កម្មវិធីបង្កើតពាក្យបញ្ជាបញ្ឈប់សេវា Cron",
    ["commands that stop the cron service", "ពាក្យបញ្ជាដែលបញ្ឈប់សេវា cron"],
    [],
    SVC_REL,
  ),
  "cron-service-restart-command-generator": svcTool(
    "restart",
    "កម្មវិធីបង្កើតពាក្យបញ្ជាចាប់ផ្តើមសេវា Cron ឡើងវិញ",
    ["commands that restart the cron service", "ពាក្យបញ្ជាដែលចាប់ផ្តើមសេវា cron ឡើងវិញ"],
    ["# cron rereads crontab files on its own; a restart is rarely needed after editing a crontab."],
    SVC_REL,
  ),
  "cron-service-enable-command-generator": svcTool(
    "enable",
    "កម្មវិធីបង្កើតពាក្យបញ្ជាបើកសេវា Cron នៅពេលចាប់ផ្ដើមប្រព័ន្ធ",
    ["commands that enable the cron service at boot", "ពាក្យបញ្ជាដែលបើកសេវា cron នៅពេលចាប់ផ្តើមប្រព័ន្ធ"],
    [],
    SVC_REL,
  ),
  "cron-service-disable-command-generator": svcTool(
    "disable",
    "កម្មវិធីបង្កើតពាក្យបញ្ជាបិទសេវា Cron នៅពេលចាប់ផ្ដើមប្រព័ន្ធ",
    ["commands that disable the cron service at boot", "ពាក្យបញ្ជាដែលបិទសេវា cron នៅពេលចាប់ផ្តើមប្រព័ន្ធ"],
    [],
    SVC_REL,
  ),
  "cron-service-log-command-generator": logCmd,
  "cron-journalctl-command-generator": journalctl,
  "cron-job-verification-command-generator": verify,
  "cron-installation-command-generator": installCron,
  "cron-file-permission-command-generator": perm,
  "cron-ownership-command-generator": owner,
  "cron-job-manual-execution-command-generator": manual,
  "cron-job-environment-test-command-generator": envTest,
  "cron-job-dry-run-script-generator": dryRun,
  "cron-job-debug-script-generator": debug,
};

void ta;
