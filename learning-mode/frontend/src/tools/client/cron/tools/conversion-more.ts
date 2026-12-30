/* Cron conversion tools (part 2): macros, systemd, Windows, platform dialects, RRULE, iCalendar, JSON, YAML and bulk conversion. */
import { T, mk, FROM } from "../core/a-kit";
import { CONV_LIMIT, runConversion } from "../core/a-conv-run";
import { fieldData, fromRRule, toOnCalendar, toRRule, toSchtasks, toYaml, verifyExprs } from "../core/a-conv";
import { now } from "../core/clock";
import { DIALECTS, DIALECT_IDS, DIALECT_NAMES, MACRO_EXPANSION } from "../core/cron-dialects";
import { canonical, convertCron } from "../core/cron-format";
import { nextRuns } from "../core/cron-next";
import { parseCron, parseOnCalendar } from "../core/cron-parse";
import {
  dialectOpt,
  errorsOf,
  exprLines,
  exprOpt,
  explainText,
  fromOpt,
  issueText,
  langOf,
  langOpt,
  linesOpt,
  parseLine,
  readWhen,
  readZone,
  say,
  seedOpt,
  selOpt,
  stop,
  strOpt,
  tzOpt,
} from "../core/cron-common";
import { isoWithOffset, wallClock } from "../core/cron-zone";
import { out, type CronTool } from "../core/spec";
import { CREFS, baseOpts, conv } from "./conversion-util";

const SD_REFS = ["systemd-time", "systemd-timer", "man-crontab-5"];
const lim = (en: string, kh: string) => T(`${CONV_LIMIT[0]} ${en}`, `${CONV_LIMIT[1]} ${kh}`);
const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, "0");
};

export const conversionMoreTools: Record<string, CronTool> = {
  "cron-macro-to-expression-converter": mk({
    kh: "កម្មវិធីបម្លែង macro cron ទៅកន្សោម",
    ov: T(
      "Expands @yearly, @monthly, @weekly, @daily, @midnight, @hourly (and @annually) to their five fields, and explains that @reboot has no calendar time.",
      "ពង្រីក @yearly @monthly @weekly @daily @midnight @hourly (និង @annually) ទៅវាលប្រាំរបស់វា ហើយពន្យល់ថា @reboot គ្មានម៉ោងប្រតិទិនទេ។",
    ),
    use: T(
      "Use it before you copy a crontab to a scheduler that does not know macros (GitHub Actions, AWS, Quartz).",
      "ប្រើមុនចម្លង crontab ទៅ scheduler ដែលមិនស្គាល់ macro (GitHub Actions, AWS, Quartz)។",
    ),
    lim: lim(
      "Macros are a Vixie/cronie extension; @reboot cannot be converted because it depends on the daemon start.",
      "macro ជាផ្នែកបន្ថែមរបស់ Vixie/cronie ហើយ @reboot មិនអាចបម្លែងបានទេ ព្រោះវាអាស្រ័យលើការចាប់ផ្តើម daemon។",
    ),
    opts: [
      linesOpt("Macros such as @daily, one per line (other lines pass through).", "macro ដូចជា @daily មួយក្នុងមួយបន្ទាត់ (បន្ទាត់ផ្សេងឆ្លងកាត់)។"),
      selOpt(
        "dialect",
        ["unix", "quartz", "spring", "k8s", "github", "eventbridge", "azure"],
        "unix",
        "Dialect to write the expansion in.",
        "គ្រាមភាសាដែលត្រូវសរសេរការពង្រីក។",
      ),
      langOpt,
    ],
    s: [{ input: "@daily\n@weekly\n@reboot" }, { input: "@monthly\n@hourly", dialect: "quartz" }],
    rel: ["cron-expression-to-macro-converter", "cron-macro-inspector", "cron-macro-reference", "cron-expression-explainer"],
    refs: ["man-crontab-5", "k8s-cronjob"],
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const target = o.choice("dialect", ["unix", "quartz", "spring", "k8s", "github", "eventbridge", "azure"] as const, "unix");
      const rows = exprLines(text).map((l) => {
        const m = l.trim().split(/\s+/)[0].toLowerCase();
        if (m === "@reboot")
          return `${l}  ->  ${say(["cannot convert: @reboot runs once when the daemon starts and has no calendar time", "មិនអាចបម្លែង៖ @reboot ដំណើរការម្តងពេល daemon ចាប់ផ្តើម ហើយគ្មានម៉ោងប្រតិទិន"], lang)}`;
        if (!MACRO_EXPANSION[m])
          return `${l}  ->  ${l.startsWith("@") ? say(["unknown macro", "macro មិនស្គាល់"], lang) : say(["not a macro (unchanged)", "មិនមែន macro (មិនប្តូរ)"], lang)}`;
        const r = parseCron(MACRO_EXPANSION[m], "unix").cron;
        const c = r ? convertCron(r, target) : null;
        return `${m}  ->  ${c?.ok ? c.expressions.join("  |  ") : MACRO_EXPANSION[m]}`;
      });
      return out(rows.join("\n"), "macros-expanded.txt");
    },
  }),
  "cron-expression-to-macro-converter": mk({
    kh: "កម្មវិធីបម្លែងកន្សោម cron ទៅ macro",
    ov: T(
      "Finds the @macro that equals a 5-field expression exactly (0 0 * * 0 is @weekly) and says when there is none.",
      "រក @macro ដែលស្មើនឹងកន្សោម 5 វាលយ៉ាងពិតប្រាកដ (0 0 * * 0 គឺ @weekly) ហើយប្រាប់ពេលគ្មាន។",
    ),
    use: T("Use it to make a crontab shorter and easier to read.", "ប្រើដើម្បីធ្វើឱ្យ crontab ខ្លីជាង និងងាយអានជាង។"),
    lim: lim(
      "Only exact matches are converted; 0 3 * * * has no macro. Macros need Vixie/cronie or a compatible cron.",
      "បម្លែងតែករណីត្រូវគ្នាពិតប្រាកដ 0 3 * * * គ្មាន macro ទេ។ macro ត្រូវការ Vixie/cronie ឬ cron ដែលឆបគ្នា។",
    ),
    opts: [linesOpt(), dialectOpt("unix", ["unix", "cron6"], "dialect"), langOpt],
    s: [{ input: "0 0 * * 0\n0 0 1 * *\n0 * * * *\n30 2 * * *" }, { input: "0 0 1 1 *\n0 0 * * *" }],
    rel: ["cron-macro-to-expression-converter", "cron-macro-inspector", "unix-cron-generator", "cron-expression-explainer"],
    refs: ["man-crontab-5"],
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const rows = exprLines(text).map((l) => {
        const lp = parseLine(l, "unix");
        if (!lp.pr.ok || !lp.pr.cron) return `${l}  ->  ${say(["INVALID", "មិនត្រឹមត្រូវ"], lang)}`;
        const u = convertCron(lp.pr.cron, "unix");
        const e = u.ok ? u.expressions[0] : null;
        const hit = e
          ? Object.entries(MACRO_EXPANSION).find(
              ([, v]) =>
                v === e && !["@annually", "@midnight"].includes(Object.keys(MACRO_EXPANSION).find((k) => MACRO_EXPANSION[k] === v) ?? ""),
            )
          : null;
        return `${lp.expr}  ->  ${hit ? hit[0] : say(["no macro (keep the expression)", "គ្មាន macro (រក្សាកន្សោម)"], lang)}`;
      });
      return out(rows.join("\n"), "macros.txt");
    },
  }),
  "cron-to-systemd-timer-converter": mk({
    kh: "កម្មវិធីបម្លែង cron ទៅ systemd timer",
    ov: T(
      "Converts a cron expression to systemd OnCalendar= lines (two lines when cron's 'either day' rule is used), with a ready .timer and .service pair and the systemd-analyze check command.",
      "បម្លែងកន្សោម cron ទៅបន្ទាត់ systemd OnCalendar= (ពីរបន្ទាត់ពេលប្រើច្បាប់ 'ថ្ងៃណាមួយ' របស់ cron) ជាមួយគូ .timer និង .service ស្រេច និងពាក្យបញ្ជាពិនិត្យ systemd-analyze។",
    ),
    use: T(
      "Use it to replace a crontab entry with a systemd timer, which logs to the journal and can catch up after downtime (Persistent=true).",
      "ប្រើដើម្បីជំនួសធាតុ crontab ដោយ systemd timer ដែលកត់ត្រាទៅ journal និងអាចសង្គ្រោះបន្ទាប់ពីការផ្អាក (Persistent=true)។",
    ),
    lim: lim(
      "systemd has no W, # or last weekday; those are refused. systemd also adds options cron does not have (RandomizedDelaySec, Persistent): they are suggestions, not part of the conversion.",
      "systemd គ្មាន W # ឬថ្ងៃធ្វើការចុងក្រោយទេ ហើយត្រូវបដិសេធ។ systemd ក៏មានជម្រើសដែល cron មិនមាន (RandomizedDelaySec, Persistent) ជាសំណូមពរ មិនមែនជាផ្នែកនៃការបម្លែងទេ។",
    ),
    opts: baseOpts("auto", [
      strOpt("name", "backup", "Name of the timer and service units.", "ឈ្មោះ unit របស់ timer និង service។"),
      strOpt("command", "/usr/local/bin/backup.sh", "ExecStart command (text only).", "ពាក្យបញ្ជា ExecStart (អត្ថបទប៉ុណ្ណោះ)។"),
    ]),
    s: [{ input: "30 2 * * 1-5" }, { input: "0 9 1,15 * mon", name: "report" }],
    rel: [
      "systemd-timer-to-cron-converter",
      "cron-expression-compatibility-checker",
      "cron-expression-explainer",
      "cron-macro-to-expression-converter",
    ],
    refs: SD_REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const lp = parseLine(
        exprLines(text)[0] ?? "",
        o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto"),
        o.str("seed", "my-job") ?? "my-job",
      );
      if (!lp.pr.ok || !lp.pr.cron)
        return stop(errorsOf(lp.pr)[0]?.msg ?? ["Not a calendar cron expression.", "មិនមែនជាកន្សោម cron ប្រតិទិនទេ។"]);
      const r = toOnCalendar(lp.pr.cron, null);
      if (!r.ok) return out(`${lp.expr}\n${say(["CANNOT CONVERT", "មិនអាចបម្លែង"], lang)}: ${say(r.reason, lang)}`, "systemd.txt");
      const v = verifyExprs(lp.pr.cron, r.lines, "systemd", (e) => parseOnCalendar(e).cron ?? null, now());
      const name = (o.str("name", "backup") ?? "backup").replace(/[^A-Za-z0-9_-]/g, "-") || "job";
      const cmd = (o.str("command", "/usr/local/bin/backup.sh") ?? "").trim();
      return out(
        [
          `${lp.expr}  ->`,
          ...r.lines.map((l) => `  OnCalendar=${l}`),
          "",
          ...r.notes.map((n) => `- ${say(n, lang)}`),
          `${v.status === "same" ? "OK" : v.status === "differs" ? "!!" : "??"} ${say(v.detail, lang)}`,
          "",
          `# ${name}.timer`,
          "[Unit]",
          `Description=Timer for ${name}`,
          "",
          "[Timer]",
          ...r.lines.map((l) => `OnCalendar=${l}`),
          "Persistent=true",
          "",
          "[Install]",
          "WantedBy=timers.target",
          "",
          `# ${name}.service`,
          "[Unit]",
          `Description=${name}`,
          "",
          "[Service]",
          "Type=oneshot",
          `ExecStart=${cmd}`,
          "",
          `# check: systemd-analyze calendar "${r.lines[0]}" --iterations=5`,
          `# enable: systemctl enable --now ${name}.timer`,
        ].join("\n"),
        "cron-to-systemd.txt",
        { lines: r.lines.length },
      );
    },
  }),
  "systemd-timer-to-cron-converter": mk({
    kh: "កម្មវិធីបម្លែង systemd timer ទៅ cron",
    ov: T(
      "Converts systemd OnCalendar= expressions (Mon..Fri *-*-* 09:00:00, daily, *-*-01 00:00) to cron, and refuses anything cron cannot say, such as seconds, years or the ~ last-day syntax in plain cron.",
      "បម្លែងកន្សោម systemd OnCalendar= (Mon..Fri *-*-* 09:00:00, daily, *-*-01 00:00) ទៅ cron ហើយបដិសេធអ្វីដែល cron មិនអាចនិយាយ ដូចជាវិនាទី ឆ្នាំ ឬវាក្យសម្ព័ន្ធ ~ ថ្ងៃចុងក្រោយក្នុង cron ធម្មតា។",
    ),
    use: T(
      "Use it when you move a systemd timer to a container, CI system or Kubernetes CronJob.",
      "ប្រើពេលអ្នកផ្លាស់ប្តូរ systemd timer ទៅ container ប្រព័ន្ធ CI ឬ Kubernetes CronJob។",
    ),
    lim: lim(
      "Reads the OnCalendar= value only (not the whole unit file) and uses UTC unless the expression ends with a zone. Relative timers (OnBootSec, OnUnitActiveSec) are not calendar schedules and cannot be converted.",
      "អានតែតម្លៃ OnCalendar= (មិនមែនឯកសារ unit ទាំងមូល) ហើយប្រើ UTC លុះត្រាតែកន្សោមបញ្ចប់ដោយតំបន់។ timer ទាក់ទង (OnBootSec, OnUnitActiveSec) មិនមែនជាកាលវិភាគប្រតិទិនទេ ហើយមិនអាចបម្លែងបាន។",
    ),
    opts: [
      exprOpt(
        "OnCalendar values, one per line (with or without 'OnCalendar=').",
        "តម្លៃ OnCalendar មួយក្នុងមួយបន្ទាត់ (មាន ឬគ្មាន 'OnCalendar=')។",
      ),
      selOpt("target", DIALECT_IDS, "unix", "Dialect to write the result in.", "គ្រាមភាសាដែលត្រូវសរសេរលទ្ធផល។"),
      langOpt,
    ],
    s: [{ input: "Mon..Fri *-*-* 09:00:00" }, { input: "*-*-01 03:30:00\nweekly", target: "quartz" }],
    rel: [
      "cron-to-systemd-timer-converter",
      "cron-expression-explainer",
      "cron-expression-compatibility-checker",
      "cron-to-kubernetes-cronjob-converter",
    ],
    refs: SD_REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const target = o.choice("target", DIALECT_IDS, "unix");
      const rows = exprLines(text).map((raw) => {
        const l = raw.replace(/^OnCalendar\s*=\s*/i, "").trim();
        const p = parseOnCalendar(l);
        if (!p.ok || !p.cron)
          return `${l}\n  ${say(["INVALID", "មិនត្រឹមត្រូវ"], lang)}: ${errorsOf(p)[0] ? say(errorsOf(p)[0].msg, lang) : ""}`;
        const c = convertCron(p.cron, target);
        if (!c.ok) return `${l}\n  ${say(["CANNOT CONVERT", "មិនអាចបម្លែង"], lang)}: ${say(c.error ?? ["", ""], lang)}`;
        const v = verifyExprs(p.cron, c.expressions, target, undefined, now());
        return [
          l,
          ...c.expressions.map((e) => `  ${e}`),
          ...c.notes.filter((n) => n.kind !== "info").map((n) => `  - [${n.kind}] ${say(n.msg, lang)}`),
          `  ${v.status === "same" ? "OK" : "!!"} ${say(v.detail, lang)}`,
        ].join("\n");
      });
      return out(rows.join("\n\n"), "systemd-to-cron.txt");
    },
  }),
  "cron-to-windows-task-scheduler-converter": mk({
    kh: "កម្មវិធីបម្លែង cron ទៅ Windows Task Scheduler",
    ov: T(
      "Converts a cron expression to schtasks /Create commands (every N minutes, hourly, daily, weekly on given days, monthly on given days) when its shape fits, and says 'cannot convert' when it does not.",
      "បម្លែងកន្សោម cron ទៅពាក្យបញ្ជា schtasks /Create (រាល់ N នាទី រាល់ម៉ោង ប្រចាំថ្ងៃ ប្រចាំសប្តាហ៍លើថ្ងៃដែលបានផ្តល់ ប្រចាំខែលើថ្ងៃដែលបានផ្តល់) ពេលរូបរាងត្រូវ ហើយនិយាយថា 'មិនអាចបម្លែង' ពេលមិនត្រូវ។",
    ),
    use: T(
      "Use it to bring a Linux job to a Windows server or to write the matching trigger in the task GUI.",
      "ប្រើដើម្បីនាំការងារ Linux មកម៉ាស៊ីនបម្រើ Windows ឬសរសេរ trigger ដែលត្រូវគ្នាក្នុង GUI របស់កិច្ចការ។",
    ),
    lim: lim(
      "Task Scheduler runs in the machine's local time and has no cron syntax, no 'either day' rule, no L/W/# and no seconds. The commands are text only and are not run; test them with schtasks /Query.",
      "Task Scheduler ដំណើរការតាមម៉ោងក្នុងម៉ាស៊ីន ហើយគ្មានវាក្យសម្ព័ន្ធ cron គ្មានច្បាប់ 'ថ្ងៃណាមួយ' គ្មាន L/W/# និងគ្មានវិនាទីទេ។ ពាក្យបញ្ជាគ្រាន់តែជាអត្ថបទ ហើយមិនដំណើរការទេ សាកល្បងវាជាមួយ schtasks /Query។",
    ),
    opts: baseOpts("auto", [
      strOpt("name", "CronTask", "Task name.", "ឈ្មោះកិច្ចការ។"),
      strOpt("command", "C:\\Scripts\\job.bat", "Program or script to run (text only).", "កម្មវិធី ឬស្គ្រីបដែលត្រូវដំណើរការ (អត្ថបទប៉ុណ្ណោះ)។"),
    ]),
    s: [{ input: "30 8 * * 1-5" }, { input: "*/15 * * * *", name: "Poll" }],
    rel: [
      "cron-expression-explainer",
      "cron-to-systemd-timer-converter",
      "cron-expression-compatibility-checker",
      "cron-to-json-converter",
    ],
    refs: ["windows-task-scheduler", "man-crontab-5"],
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const lp = parseLine(
        exprLines(text)[0] ?? "",
        o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto"),
        o.str("seed", "my-job") ?? "my-job",
      );
      if (!lp.pr.ok || !lp.pr.cron)
        return stop(errorsOf(lp.pr)[0]?.msg ?? ["Not a calendar cron expression.", "មិនមែនជាកន្សោម cron ប្រតិទិនទេ។"]);
      const r = toSchtasks(lp.pr.cron, o.str("name", "CronTask") ?? "CronTask", (o.str("command", "C:\\Scripts\\job.bat") ?? "").trim());
      if (!r.ok) return out(`${lp.expr}\n${say(["CANNOT CONVERT", "មិនអាចបម្លែង"], lang)}: ${say(r.reason, lang)}`, "schtasks.txt");
      return out(
        [lp.expr, `${explainText(lp.pr.cron, lang)}`, "", ...r.commands, "", ...r.notes.map((n) => `- ${say(n, lang)}`)].join("\n"),
        "schtasks.txt",
        { commands: r.commands.length },
      );
    },
  }),
  "cron-to-kubernetes-cronjob-converter": conv(
    "កម្មវិធីបម្លែង cron ទៅ Kubernetes CronJob",
    [
      "Converts an expression to the 5-field form Kubernetes accepts and lists what changes (seconds, years, Quartz specials and the day rule).",
      "បម្លែងកន្សោមទៅទម្រង់ 5 វាលដែល Kubernetes ទទួល ហើយរាយអ្វីដែលប្តូរ (វិនាទី ឆ្នាំ ពិសេសរបស់ Quartz និងច្បាប់ថ្ងៃ)។",
    ],
    [
      "Use it to move a Quartz, Spring or crontab job into a CronJob manifest.",
      "ប្រើដើម្បីផ្លាស់ប្តូរការងារ Quartz Spring ឬ crontab ទៅ manifest CronJob។",
    ],
    "auto",
    "k8s",
    [
      "kubernetes-cron-validator",
      "kubernetes-cronjob-expression-generator",
      "kubernetes-cronjob-time-zone-generator",
      "cron-to-github-actions-schedule-converter",
    ],
    ["0 0 2 * * ?", "*/5 * * * *"],
    {},
    [],
    [{ dialect: "quartz" }, {}],
    ["k8s-cronjob", "iana-tz"],
  ),
  "cron-to-github-actions-schedule-converter": conv(
    "កម្មវិធីបម្លែង cron ទៅកាលវិភាគ GitHub Actions",
    [
      "Converts an expression to the 5-field UTC form of a GitHub Actions schedule and flags the 5-minute minimum and the missing time zone support.",
      "បម្លែងកន្សោមទៅទម្រង់ UTC 5 វាលនៃកាលវិភាគ GitHub Actions ហើយសម្គាល់អប្បបរមា 5 នាទី និងការខ្វះការគាំទ្រតំបន់ម៉ោង។",
    ],
    ["Use it to move a nightly job from crontab or Jenkins to a workflow.", "ប្រើដើម្បីផ្លាស់ប្តូរការងារពេលយប់ពី crontab ឬ Jenkins ទៅ workflow។"],
    "auto",
    "github",
    [
      "github-actions-cron-validator",
      "github-actions-cron-generator",
      "cron-to-gitlab-ci-schedule-converter",
      "cron-local-time-to-utc-converter",
    ],
    ["0 3 * * *", "*/2 * * * *"],
    {},
    [],
    [{}, {}],
    ["github-actions-schedule", "man-crontab-5"],
  ),
  "cron-to-gitlab-ci-schedule-converter": conv(
    "កម្មវិធីបម្លែង cron ទៅកាលវិភាគ GitLab CI",
    [
      "Converts an expression to a GitLab pipeline schedule pattern (5 fields; the time zone is a separate setting).",
      "បម្លែងកន្សោមទៅលំនាំ pipeline schedule របស់ GitLab (5 វាល តំបន់ម៉ោងជាការកំណត់ដាច់ដោយឡែក)។",
    ],
    ["Use it to create a scheduled pipeline from an existing cron job.", "ប្រើដើម្បីបង្កើត scheduled pipeline ពីការងារ cron ដែលមានស្រាប់។"],
    "auto",
    "gitlab",
    [
      "gitlab-ci-cron-validator",
      "gitlab-ci-cron-generator",
      "cron-to-github-actions-schedule-converter",
      "cron-to-kubernetes-cronjob-converter",
    ],
    ["30 1 * * 1", "0 0 1 * *"],
    {},
    [],
    [{}, {}],
    ["gitlab-pipeline-schedules", "man-crontab-5"],
  ),
  "cron-to-aws-eventbridge-schedule-converter": conv(
    "កម្មវិធីបម្លែង cron ទៅកាលវិភាគ AWS EventBridge",
    [
      "Converts an expression to EventBridge cron(...) with six fields (and year): ? in one day field, weekdays renumbered 1-7 with Sunday as 1, and refuses when both day fields are restricted with the 'AND' rule.",
      "បម្លែងកន្សោមទៅ cron(...) របស់ EventBridge ដែលមានប្រាំមួយវាល (និងឆ្នាំ)៖ ? ក្នុងវាលថ្ងៃមួយ ដាក់លេខថ្ងៃក្នុងសប្តាហ៍ 1-7 ដោយអាទិត្យជា 1 ហើយបដិសេធពេលវាលថ្ងៃទាំងពីរមានកំណត់ជាមួយច្បាប់ 'AND'។",
    ],
    ["Use it to move a crontab job to a scheduled Lambda or ECS task.", "ប្រើដើម្បីផ្លាស់ប្តូរការងារ crontab ទៅ Lambda ឬ ECS task តាមកាលវិភាគ។"],
    "auto",
    "eventbridge",
    ["aws-eventbridge-cron-validator", "aws-eventbridge-cron-generator", "unix-cron-to-quartz-cron", "cron-utc-to-local-time-converter"],
    ["30 8 * * 1-5", "0 12 1 * *"],
    {},
    [],
    [{}, {}],
    ["eventbridge-cron", "eventbridge-schedule"],
  ),
  "cron-to-azure-functions-schedule-converter": conv(
    "កម្មវិធីបម្លែង cron ទៅកាលវិភាគ Azure Functions",
    [
      "Converts an expression to six-field NCRONTAB (seconds first) for a timer trigger.",
      "បម្លែងកន្សោមទៅ NCRONTAB ប្រាំមួយវាល (វិនាទីមុន) សម្រាប់ timer trigger។",
    ],
    [
      "Use it to move a Linux job to an Azure timer-triggered function.",
      "ប្រើដើម្បីផ្លាស់ប្តូរការងារ Linux ទៅ function របស់ Azure ដែលចាប់ផ្តើមដោយ timer។",
    ],
    "auto",
    "azure",
    [
      "azure-ncrontab-validator",
      "azure-functions-ncrontab-generator",
      "5-field-to-6-field-cron-converter",
      "cron-to-aws-eventbridge-schedule-converter",
    ],
    ["*/5 * * * *", "0 30 9 * * 1-5"],
    {},
    [],
    [{}, {}],
    ["azure-ncrontab", "man-crontab-5"],
  ),
  "cron-to-google-cloud-scheduler-converter": conv(
    "កម្មវិធីបម្លែង cron ទៅ Google Cloud Scheduler",
    [
      "Converts an expression to the unix-cron 5-field form that Cloud Scheduler accepts; the time zone is a separate setting of the job.",
      "បម្លែងកន្សោមទៅទម្រង់ unix-cron 5 វាលដែល Cloud Scheduler ទទួល តំបន់ម៉ោងជាការកំណត់ដាច់ដោយឡែករបស់ការងារ។",
    ],
    ["Use it to move a schedule to Cloud Scheduler or Cloud Run jobs.", "ប្រើដើម្បីផ្លាស់ប្តូរកាលវិភាគទៅ Cloud Scheduler ឬ Cloud Run job។"],
    "auto",
    "gcp",
    [
      "google-cloud-scheduler-cron-generator",
      "google-cloud-run-job-schedule-generator",
      "cloud-scheduler-time-zone-generator",
      "cron-to-kubernetes-cronjob-converter",
    ],
    ["0 0 12 ? * MON-FRI", "0 3 * * *"],
    {},
    [],
    [{ dialect: "quartz" }, {}],
    ["cloud-scheduler", "iana-tz"],
  ),
  "cron-to-rrule-converter": mk({
    kh: "កម្មវិធីបម្លែង cron ទៅ RRULE",
    ov: T(
      "Converts a cron schedule to an iCalendar RRULE (FREQ=DAILY with BYHOUR, BYMINUTE, BYDAY, BYMONTHDAY ...) and a DTSTART at the first run, so calendar apps can repeat it.",
      "បម្លែងកាលវិភាគ cron ទៅ RRULE របស់ iCalendar (FREQ=DAILY ជាមួយ BYHOUR BYMINUTE BYDAY BYMONTHDAY ...) និង DTSTART នៅការដំណើរការដំបូង ដើម្បីឱ្យកម្មវិធីប្រតិទិនធ្វើម្តងទៀតបាន។",
    ),
    use: T(
      "Use it to show a job's schedule in Google Calendar, Outlook or any calendar that reads RRULE.",
      "ប្រើដើម្បីបង្ហាញកាលវិភាគរបស់ការងារក្នុង Google Calendar, Outlook ឬប្រតិទិនណាដែលអាន RRULE។",
    ),
    lim: lim(
      "RRULE (RFC 5545) has no 'either day' cron rule (two rules are written) and no W (nearest weekday); both day fields restricted with the AND rule of Quartz becomes one rule. Calendar apps differ in how they show rules with many times a day.",
      "RRULE (RFC 5545) គ្មានច្បាប់ 'ថ្ងៃណាមួយ' របស់ cron (សរសេរពីរច្បាប់) និងគ្មាន W (ថ្ងៃធ្វើការជិតបំផុត) ទេ ហើយវាលថ្ងៃទាំងពីរមានកំណត់ជាមួយច្បាប់ AND របស់ Quartz ក្លាយជាច្បាប់មួយ។ កម្មវិធីប្រតិទិនខុសគ្នាក្នុងការបង្ហាញច្បាប់ដែលមានម៉ោងច្រើនក្នុងមួយថ្ងៃ។",
    ),
    opts: [exprOpt(), dialectOpt(), tzOpt(), fromOpt, seedOpt, langOpt],
    s: [
      { input: "30 9 * * 1-5", from: FROM, timezone: "Asia/Phnom_Penh" },
      { input: "0 0 12 ? * 6#3", dialect: "quartz", from: FROM },
    ],
    rel: ["rrule-to-cron-converter", "cron-to-icalendar-converter", "cron-expression-explainer", "cron-next-n-executions-calculator"],
    refs: ["rfc5545", "man-crontab-5"],
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const lp = parseLine(
        exprLines(text)[0] ?? "",
        o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto"),
        o.str("seed", "my-job") ?? "my-job",
      );
      if (!lp.pr.ok || !lp.pr.cron)
        return stop(errorsOf(lp.pr)[0]?.msg ?? ["Not a calendar cron expression.", "មិនមែនជាកន្សោម cron ប្រតិទិនទេ។"]);
      const c = lp.pr.cron;
      const { zone, name } = readZone(o, c.tz);
      const from = readWhen(o, "from", zone, now());
      const r = toRRule(c);
      if (!r.ok) return out(`${lp.expr}\n${say(["CANNOT CONVERT", "មិនអាចបម្លែង"], lang)}: ${say(r.reason, lang)}`, "rrule.txt");
      const first = nextRuns(c, from, 1, { zone })[0];
      const dt = first ? first.local.replace(/[-:]/g, "").replace(" ", "T") : "20260101T000000";
      const dtLine = zone.isFixed && zone.offsetAt(from) === 0 ? `DTSTART:${dt}Z` : `DTSTART;TZID=${name}:${dt}`;
      return out(
        [
          lp.expr,
          explainText(c, lang),
          "",
          dtLine,
          ...r.rules.map((x) => `RRULE:${x}`),
          "",
          ...r.notes.map((n) => `- ${say(n, lang)}`),
        ].join("\n"),
        "cron.rrule",
        { rules: r.rules.length },
      );
    },
  }),
  "rrule-to-cron-converter": mk({
    kh: "កម្មវិធីបម្លែង RRULE ទៅ cron",
    ov: T(
      "Converts an iCalendar RRULE (with an optional DTSTART for the time of day) to cron, for the rules cron can state exactly (every N minutes or hours, daily, weekly on days, monthly on days, yearly) and refuses the rest.",
      "បម្លែង RRULE របស់ iCalendar (ជាមួយ DTSTART ស្រេចចិត្តសម្រាប់ម៉ោងក្នុងថ្ងៃ) ទៅ cron សម្រាប់ច្បាប់ដែល cron អាចនិយាយបានពិតប្រាកដ (រាល់ N នាទី ឬម៉ោង ប្រចាំថ្ងៃ ប្រចាំសប្តាហ៍លើថ្ងៃ ប្រចាំខែលើថ្ងៃ ប្រចាំឆ្នាំ) ហើយបដិសេធអ្វីផ្សេង។",
    ),
    use: T("Use it to turn a calendar recurrence into a job schedule.", "ប្រើដើម្បីបម្លែងការកើតឡើងម្តងទៀតក្នុងប្រតិទិនទៅជាកាលវិភាគការងារ។"),
    lim: lim(
      "INTERVAL above 1 for DAILY, WEEKLY, MONTHLY and YEARLY, BYSETPOS, BYWEEKNO, BYYEARDAY and exceptions cannot be written in cron and are refused; COUNT and UNTIL are not kept (reported as lost). Time zones are not converted: the hours are read as written.",
      "INTERVAL លើស 1 សម្រាប់ DAILY WEEKLY MONTHLY និង YEARLY BYSETPOS BYWEEKNO BYYEARDAY និងការលើកលែងមិនអាចសរសេរក្នុង cron ហើយត្រូវបដិសេធ COUNT និង UNTIL មិនត្រូវបានរក្សា (រាយការណ៍ថាបាត់)។ តំបន់ម៉ោងមិនត្រូវបានបម្លែងទេ ម៉ោងត្រូវបានអានតាមដែលសរសេរ។",
    ),
    opts: [
      exprOpt("An RRULE line, optionally with a DTSTART line above it.", "បន្ទាត់ RRULE ជាមួយបន្ទាត់ DTSTART ខាងលើស្រេចចិត្ត។"),
      selOpt("target", DIALECT_IDS, "unix", "Dialect to write the result in.", "គ្រាមភាសាដែលត្រូវសរសេរលទ្ធផល។"),
      langOpt,
    ],
    s: [
      { input: "DTSTART:20260115T093000\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" },
      { input: "RRULE:FREQ=MONTHLY;BYDAY=3FR;BYHOUR=12;BYMINUTE=0", target: "quartz" },
    ],
    rel: ["cron-to-rrule-converter", "cron-to-icalendar-converter", "cron-expression-explainer", "cron-expression-validator"],
    refs: ["rfc5545", "man-crontab-5"],
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const r = fromRRule(text);
      if (!r.ok) return out(`${say(["CANNOT CONVERT", "មិនអាចបម្លែង"], lang)}: ${say(r.reason, lang)}`, "rrule-to-cron.txt");
      const target = o.choice("target", DIALECT_IDS, "unix");
      const p = parseCron(r.line, r.dialect);
      if (!p.ok || !p.cron) return out(`${say(["CANNOT CONVERT", "មិនអាចបម្លែង"], lang)}: ${r.line}`, "rrule-to-cron.txt");
      const c = convertCron(p.cron, target);
      if (!c.ok)
        return out(
          `${r.line} (${r.dialect})\n${say(["CANNOT CONVERT", "មិនអាចបម្លែង"], lang)}: ${say(c.error ?? ["", ""], lang)}`,
          "rrule-to-cron.txt",
        );
      return out(
        [
          ...c.expressions,
          "",
          explainText(p.cron, lang),
          "",
          ...r.notes.map((n) => `- ${say(n, lang)}`),
          ...c.notes.filter((n) => n.kind !== "info").map((n) => `- [${n.kind}] ${say(n.msg, lang)}`),
        ].join("\n"),
        "rrule-to-cron.txt",
      );
    },
  }),
  "cron-to-icalendar-converter": mk({
    kh: "កម្មវិធីបម្លែង cron ទៅ iCalendar",
    ov: T(
      "Writes an .ics calendar file (VCALENDAR with one VEVENT, CRLF line endings) that repeats a cron schedule through RRULE, with the first run as DTSTART and a duration you choose.",
      "សរសេរឯកសារប្រតិទិន .ics (VCALENDAR មាន VEVENT មួយ ចុងបន្ទាត់ CRLF) ដែលធ្វើម្តងទៀតតាមកាលវិភាគ cron តាម RRULE ដោយការដំណើរការដំបូងជា DTSTART និងរយៈពេលដែលអ្នកជ្រើស។",
    ),
    use: T("Use it to put maintenance windows or recurring jobs into a team calendar.", "ប្រើដើម្បីដាក់បង្អួចថែទាំ ឬការងារដដែលៗក្នុងប្រតិទិនក្រុម។"),
    lim: lim(
      "The file refers to the time zone by name (TZID) without a VTIMEZONE block; most calendars understand common IANA names, some do not. See the RRULE converter for what RRULE cannot express.",
      "ឯកសារយោងតំបន់ម៉ោងតាមឈ្មោះ (TZID) ដោយគ្មានប្លុក VTIMEZONE ប្រតិទិនភាគច្រើនយល់ឈ្មោះ IANA ទូទៅ ខ្លះមិនយល់។ មើលឧបករណ៍បម្លែង RRULE សម្រាប់អ្វីដែល RRULE មិនអាចបង្ហាញ។",
    ),
    opts: [
      exprOpt(),
      dialectOpt(),
      tzOpt(),
      fromOpt,
      strOpt("summary", "Scheduled job", "Title of the calendar event.", "ចំណងជើងនៃព្រឹត្តិការណ៍ប្រតិទិន។"),
      {
        name: "duration",
        type: "number",
        default: 30,
        min: 1,
        max: 1440,
        desc: ["Length of each event in minutes.", "រយៈពេលនៃព្រឹត្តិការណ៍នីមួយៗជានាទី។"],
      },
      seedOpt,
      langOpt,
    ],
    s: [
      { input: "0 2 * * 0", from: FROM, summary: "Weekly backup", timezone: "Asia/Phnom_Penh" },
      { input: "30 9 * * 1-5", from: FROM, duration: 15 },
    ],
    rel: ["cron-to-rrule-converter", "rrule-to-cron-converter", "cron-expression-explainer", "cron-next-n-executions-calculator"],
    refs: ["rfc5545", "man-crontab-5"],
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const lp = parseLine(
        exprLines(text)[0] ?? "",
        o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto"),
        o.str("seed", "my-job") ?? "my-job",
      );
      if (!lp.pr.ok || !lp.pr.cron)
        return stop(errorsOf(lp.pr)[0]?.msg ?? ["Not a calendar cron expression.", "មិនមែនជាកន្សោម cron ប្រតិទិនទេ។"]);
      const c = lp.pr.cron;
      const { zone, name } = readZone(o, c.tz);
      const from = readWhen(o, "from", zone, now());
      const r = toRRule(c);
      if (!r.ok) return out(`${lp.expr}\n${say(["CANNOT CONVERT", "មិនអាចបម្លែង"], lang)}: ${say(r.reason, lang)}`, "cron.ics");
      const first = nextRuns(c, from, 1, { zone })[0];
      if (!first) return out(say(["The schedule has no run time.", "កាលវិភាគគ្មានម៉ោងដំណើរការទេ។"], lang), "cron.ics");
      const dur = o.int("duration", 30, 1, 1440);
      const dt = first.local.replace(/[-:]/g, "").replace(" ", "T");
      const end = wallClock(first.utc + dur * 60_000, zone)
        .replace(/[-:]/g, "")
        .replace(" ", "T");
      const utcZone = zone.isFixed && zone.offsetAt(from) === 0;
      const stamp = new Date(now())
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d+Z$/, "Z");
      const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
      const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//LearningMode//Cron to iCalendar//EN",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        `UID:cron-${hash(lp.expr + name)}@shadowtools.invalid`,
        `DTSTAMP:${stamp}`,
        utcZone ? `DTSTART:${dt}Z` : `DTSTART;TZID=${name}:${dt}`,
        utcZone ? `DTEND:${end}Z` : `DTEND;TZID=${name}:${end}`,
        ...r.rules.map((x) => `RRULE:${x}`),
        `SUMMARY:${esc((o.str("summary", "Scheduled job") ?? "").trim() || "Scheduled job")}`,
        `DESCRIPTION:${esc(`Cron: ${lp.expr}`)}`,
        "END:VEVENT",
        "END:VCALENDAR",
      ];
      return out(lines.join("\r\n") + "\r\n", "cron.ics", { rules: r.rules.length }, "text/calendar");
    },
  }),
  "cron-to-json-converter": mk({
    kh: "កម្មវិធីបម្លែង cron ទៅ JSON",
    ov: T(
      "Writes a cron schedule as structured JSON: dialect, each field with its text and selected values, the meaning in English and Khmer, and the equivalent expression in every dialect that can say the same thing.",
      "សរសេរកាលវិភាគ cron ជា JSON មានរចនាសម្ព័ន្ធ៖ គ្រាមភាសា វាលនីមួយៗជាមួយអត្ថបទ និងតម្លៃដែលបានជ្រើស អត្ថន័យជាភាសាអង់គ្លេស និងខ្មែរ និងកន្សោមស្មើគ្នាក្នុងគ្រាមភាសាទាំងអស់ដែលអាចនិយាយដូចគ្នា។",
    ),
    use: T(
      "Use it to feed schedules into scripts, config generators and documentation.",
      "ប្រើដើម្បីបញ្ចូលកាលវិភាគទៅស្គ្រីប ឧបករណ៍បង្កើតការកំណត់ និងឯកសារ។",
    ),
    lim: lim(
      "Dialects that cannot express the schedule show the reason instead of an expression.",
      "គ្រាមភាសាដែលមិនអាចបង្ហាញកាលវិភាគបង្ហាញមូលហេតុជំនួសកន្សោម។",
    ),
    opts: baseOpts("auto"),
    s: [{ input: "30 9 * * 1-5" }, { input: "0 0 12 ? * 6#3", dialect: "quartz" }],
    rel: ["cron-to-yaml-converter", "cron-expression-decoder", "bulk-cron-dialect-converter", "cron-expression-explainer"],
    refs: ["man-crontab-5", "quartz-crontrigger"],
    input: true,
    run: (o, text) =>
      out(JSON.stringify(dataOf(o, text), null, 2), "cron.json", { expressions: exprLines(text).length }, "application/json"),
  }),
  "cron-to-yaml-converter": mk({
    kh: "កម្មវិធីបម្លែង cron ទៅ YAML",
    ov: T(
      "Writes a cron schedule as YAML with the same content as the JSON form, ready to paste into a config file or a Kubernetes-style manifest.",
      "សរសេរកាលវិភាគ cron ជា YAML ដែលមានមាតិកាដូចទម្រង់ JSON ស្រេចសម្រាប់បិទភ្ជាប់ក្នុងឯកសារកំណត់ ឬ manifest បែប Kubernetes។",
    ),
    use: T("Use it for infrastructure-as-code documentation and config files.", "ប្រើសម្រាប់ឯកសារ infrastructure-as-code និងឯកសារកំណត់។"),
    lim: lim(
      "The YAML is written by a small built-in writer: it quotes values that could be read as numbers or booleans, but check it with your own YAML parser.",
      "YAML ត្រូវបានសរសេរដោយកម្មវិធីសរសេរតូចដែលភ្ជាប់មកជាមួយ៖ វាដាក់សញ្ញាសម្រង់លើតម្លៃដែលអាចត្រូវអានជាលេខ ឬ boolean ប៉ុន្តែសូមពិនិត្យជាមួយ YAML parser របស់អ្នក។",
    ),
    opts: baseOpts("auto"),
    s: [{ input: "*/15 9-17 * * 1-5" }, { input: "0 0 1 */3 *" }],
    rel: ["cron-to-json-converter", "cron-expression-decoder", "bulk-cron-dialect-converter", "cron-expression-explainer"],
    refs: ["man-crontab-5", "k8s-cronjob"],
    input: true,
    run: (o, text) => out(toYaml(dataOf(o, text)), "cron.yaml", { expressions: exprLines(text).length }, "application/yaml"),
  }),
  "bulk-cron-dialect-converter": mk({
    kh: "កម្មវិធីបម្លែងគ្រាមភាសា cron ជាបណ្តុំ",
    ov: T(
      "Converts many expressions at once to one target dialect: each line gets the result, or 'cannot convert' with the reason, and the lost or changed parts, plus a summary.",
      "បម្លែងកន្សោមច្រើនក្នុងពេលតែមួយទៅគ្រាមភាសាគោលដៅមួយ៖ បន្ទាត់នីមួយៗទទួលលទ្ធផល ឬ 'មិនអាចបម្លែង' ជាមួយមូលហេតុ និងផ្នែកដែលបាត់ ឬប្តូរ ជាមួយសេចក្តីសង្ខេប។",
    ),
    use: T(
      "Use it to migrate a whole crontab or a list of schedules to Kubernetes, Quartz, GitHub Actions or another platform.",
      "ប្រើដើម្បីផ្លាស់ប្តូរ crontab ទាំងមូល ឬបញ្ជីកាលវិភាគទៅ Kubernetes Quartz GitHub Actions ឬវេទិកាផ្សេង។",
    ),
    lim: lim(
      "Up to 2000 lines per run; every line is converted on its own and verified the same way as in the single converters. Source dialects are detected per line, so check the dialect shown next to each line.",
      "អតិបរមា 2000 បន្ទាត់ក្នុងមួយដង បន្ទាត់នីមួយៗត្រូវបានបម្លែងដាច់ដោយឡែក និងផ្ទៀងផ្ទាត់ដូចឧបករណ៍បម្លែងតែមួយ។ គ្រាមភាសាប្រភពត្រូវបានរកឃើញតាមបន្ទាត់ ដូច្នេះពិនិត្យគ្រាមភាសាដែលបង្ហាញជាប់បន្ទាត់នីមួយៗ។",
    ),
    opts: [
      linesOpt(),
      dialectOpt("auto", ["auto", ...DIALECT_IDS], "dialect"),
      selOpt("target", DIALECT_IDS, "quartz", "Dialect to convert every line to.", "គ្រាមភាសាដែលត្រូវបម្លែងបន្ទាត់នីមួយៗទៅ។"),
      seedOpt,
      langOpt,
    ],
    s: [
      { input: "*/5 * * * *\n0 9 * * 1-5 /usr/bin/report\n@daily\n0 0 13 * 5", target: "quartz" },
      { input: "0 0 12 L * ?\n0 15 10 ? * 6#3\n0 0 9 * * MON-FRI", dialect: "quartz", target: "k8s" },
    ],
    rel: [
      "bulk-cron-expression-validator",
      "bulk-cron-expression-explainer",
      "cron-expression-compatibility-checker",
      "cron-to-kubernetes-cronjob-converter",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => runConversion(o, text, { src: "auto", file: "bulk-converted.txt", compact: true }),
  }),
};

function dataOf(o: Parameters<CronTool["run"]>[0], text: string) {
  const lines = exprLines(text).slice(0, 200);
  const items = lines.map((l) => {
    const lp = parseLine(l, o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto"), o.str("seed", "my-job") ?? "my-job");
    if (!lp.pr.ok || !lp.pr.cron) return { expression: lp.expr, valid: false, errors: errorsOf(lp.pr).map((e) => issueText(e, "en")) };
    const c = lp.pr.cron;
    const conversions: Record<string, unknown> = {};
    for (const id of DIALECT_IDS) {
      const r = convertCron(c, id);
      conversions[id] = r.ok ? r.expressions : { cannotConvert: r.error?.[0] };
    }
    return {
      expression: lp.expr,
      valid: true,
      dialect: c.dialect,
      dialectName: DIALECT_NAMES[c.dialect][0],
      timeZone: c.tz,
      canonical: canonical(c),
      meaning: explainText(c, "en"),
      meaningKh: explainText(c, "kh"),
      fields: fieldData(c),
      conversions,
    };
  });
  return lines.length === 1 ? items[0] : items;
}
void DIALECTS;
void linesOpt;
void isoWithOffset;
void strOpt;
void T;
void langOpt;
