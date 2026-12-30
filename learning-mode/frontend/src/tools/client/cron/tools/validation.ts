/* Cron validation tools (part 1): the validators for each dialect, syntax and range checkers, compatibility and dialect detection. */
import { T, mk, FROM } from "../core/a-kit";
import { acceptedBy, compat, keysOf, SPECIALS, specialsUsed } from "../core/a-analyze";
import { seedFrom, validateOne, verdictOf } from "../core/a-valid";
import { DIALECTS, DIALECT_IDS, DIALECT_NAMES, boundsOf, type DialectId } from "../core/cron-dialects";
import { FIELD_LABEL, detectDialect } from "../core/cron-parse";
import {
  dialectOpt,
  errorsOf,
  exprLines,
  exprOpt,
  fromOpt,
  issueText,
  langOf,
  langOpt,
  linesOpt,
  say,
  seedOpt,
  tzOpt,
} from "../core/cron-common";
import { out, type CronOption, type CronTool } from "../core/spec";
import { validationMoreTools } from "./validation-more";

const L_VALID = T(
  "Checks the syntax and ranges of the chosen dialect and adds warnings for schedules that run but probably not as intended. It validates text only: it cannot know how your platform treats an edge case, and nothing is executed.",
  "ពិនិត្យវាក្យសម្ព័ន្ធ និងជួរនៃគ្រាមភាសាដែលបានជ្រើស ហើយបន្ថែមការព្រមានសម្រាប់កាលវិភាគដែលដំណើរការ ប៉ុន្តែប្រហែលមិនដូចបំណង។ វាពិនិត្យតែអត្ថបទ មិនអាចដឹងថាវេទិការបស់អ្នកគ្រប់គ្រងករណីពិសេសយ៉ាងណាទេ ហើយគ្មានអ្វីដំណើរការទេ។",
);
const REFS = ["man-crontab-5", "quartz-crontrigger", "spring-cronexpression", "eventbridge-cron"];
const s2 = (a: string, b: string, extra: Record<string, string | number | boolean> = {}) =>
  [
    { input: a, from: FROM, ...extra },
    { input: b, from: FROM, ...extra },
  ] as const;
const vopts = (def: DialectId | "auto", locked = false): CronOption[] => [
  exprOpt(),
  ...(locked ? [] : [dialectOpt(def)]),
  tzOpt(),
  fromOpt,
  seedOpt,
  langOpt,
];

function dialectValidator(id: DialectId, kh: string, label: string, good: string, bad: string, rel: string[], refs: string[]): CronTool {
  const d = DIALECTS[id];
  return mk({
    kh,
    ov: T(
      `Validates an expression strictly as ${label}: field count, ranges, special characters and the rules of that scheduler, with the reason for every error.`,
      `ផ្ទៀងផ្ទាត់កន្សោមយ៉ាងតឹងរ៉ឹងជា ${label}៖ ចំនួនវាល ជួរ តួអក្សរពិសេស និងច្បាប់របស់ scheduler នោះ ជាមួយមូលហេតុនៃកំហុសនីមួយៗ។`,
    ),
    use: T(
      `Use it before you commit a ${label} schedule. If the expression is valid in another dialect the tool tells you which.`,
      `ប្រើមុនពេល commit កាលវិភាគ ${label}។ បើកន្សោមត្រឹមត្រូវក្នុងគ្រាមភាសាផ្សេង ឧបករណ៍ប្រាប់ថាគ្រាមភាសាណា។`,
    ),
    lim: T(`${L_VALID[0]} Rules follow: ${d.note[0]}`, `${L_VALID[1]} ច្បាប់តាម៖ ${d.note[1]}`),
    opts: vopts(id, true),
    s: s2(good, bad),
    rel,
    refs,
    input: true,
    run: (o, text) => validateOne(o, text, id, `${id}-validation.txt`),
  });
}

export const validationTools: Record<string, CronTool> = {
  "cron-expression-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់កន្សោម cron",
    ov: T(
      "Validates a cron expression in any supported dialect (detected from its shape or chosen by you), lists errors and warnings, and shows the next runs.",
      "ផ្ទៀងផ្ទាត់កន្សោម cron ក្នុងគ្រាមភាសាណាមួយដែលគាំទ្រ (រកឃើញពីរូបរាង ឬអ្នកជ្រើស) រាយកំហុស និងការព្រមាន ហើយបង្ហាញការដំណើរការបន្ទាប់។",
    ),
    use: T(
      "Use it as the general check when you do not know which dialect a schedule uses.",
      "ប្រើជាការពិនិត្យទូទៅពេលអ្នកមិនដឹងថាកាលវិភាគប្រើគ្រាមភាសាអ្វី។",
    ),
    lim: L_VALID,
    opts: vopts("auto"),
    s: s2("0 9 * * 1-5", "0 61 * * *"),
    rel: ["cron-syntax-checker", "cron-dialect-detector", "bulk-cron-expression-validator", "cron-expression-explainer"],
    refs: REFS,
    input: true,
    run: (o, text) => validateOne(o, text, o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto")),
  }),
  "standard-cron-validator": dialectValidator(
    "unix",
    "កម្មវិធីផ្ទៀងផ្ទាត់ cron ស្តង់ដារ",
    "Unix / Vixie cron",
    "30 2 * * 1-5",
    "*/0 * * * *",
    ["cron-syntax-checker", "cron-field-range-validator", "crontab-validator", "cron-day-of-month-and-day-of-week-analyzer"],
    ["man-crontab-5", "man-crontab-1"],
  ),
  "quartz-cron-validator": dialectValidator(
    "quartz",
    "កម្មវិធីផ្ទៀងផ្ទាត់ cron Quartz",
    "Quartz",
    "0 15 10 ? * 6#3",
    "0 15 10 * * MON",
    ["spring-cron-validator", "unix-cron-to-quartz-cron", "cron-year-field-parser", "quartz-cron-reference"],
    ["quartz-crontrigger"],
  ),
  "spring-cron-validator": dialectValidator(
    "spring",
    "កម្មវិធីផ្ទៀងផ្ទាត់ cron Spring",
    "Spring @Scheduled",
    "0 0 9 * * MON-FRI",
    "0 9 * * *",
    ["quartz-cron-validator", "spring-cron-to-unix-cron", "spring-boot-cron-generator", "spring-scheduler-reference"],
    ["spring-cronexpression", "spring-scheduling"],
  ),
  "kubernetes-cron-validator": dialectValidator(
    "k8s",
    "កម្មវិធីផ្ទៀងផ្ទាត់ cron Kubernetes",
    "Kubernetes CronJob",
    "*/10 * * * *",
    "0 0 * * 7",
    [
      "github-actions-cron-validator",
      "cron-to-kubernetes-cronjob-converter",
      "kubernetes-cronjob-expression-generator",
      "kubernetes-cronjob-reference",
    ],
    ["k8s-cronjob"],
  ),
  "github-actions-cron-validator": dialectValidator(
    "github",
    "កម្មវិធីផ្ទៀងផ្ទាត់ cron GitHub Actions",
    "GitHub Actions",
    "15 3 * * 1",
    "@daily",
    [
      "gitlab-ci-cron-validator",
      "cron-to-github-actions-schedule-converter",
      "github-actions-cron-generator",
      "github-actions-schedule-reference",
    ],
    ["github-actions-schedule"],
  ),
  "gitlab-ci-cron-validator": dialectValidator(
    "gitlab",
    "កម្មវិធីផ្ទៀងផ្ទាត់ cron GitLab CI",
    "GitLab CI",
    "0 4 * * *",
    "0 4 * *",
    ["github-actions-cron-validator", "cron-to-gitlab-ci-schedule-converter", "gitlab-ci-cron-generator", "gitlab-ci-schedule-reference"],
    ["gitlab-pipeline-schedules"],
  ),
  "jenkins-cron-validator": dialectValidator(
    "jenkins",
    "កម្មវិធីផ្ទៀងផ្ទាត់ cron Jenkins",
    "Jenkins",
    "H H(2-4) * * 1-5",
    "H/90 * * * *",
    ["standard-cron-validator", "jenkins-cron-generator", "jenkins-cron-reference", "cron-special-character-inspector"],
    ["jenkins-cron"],
  ),
  "aws-eventbridge-cron-validator": dialectValidator(
    "eventbridge",
    "កម្មវិធីផ្ទៀងផ្ទាត់ cron AWS EventBridge",
    "AWS EventBridge",
    "cron(0 18 ? * MON-FRI *)",
    "cron(0 18 * * * *)",
    [
      "cron-to-aws-eventbridge-schedule-converter",
      "aws-eventbridge-cron-generator",
      "aws-eventbridge-scheduler-reference",
      "quartz-cron-validator",
    ],
    ["eventbridge-cron", "eventbridge-schedule"],
  ),
  "azure-ncrontab-validator": dialectValidator(
    "azure",
    "កម្មវិធីផ្ទៀងផ្ទាត់ NCRONTAB Azure",
    "Azure Functions NCRONTAB",
    "0 */5 * * * *",
    "*/5 * * * *",
    [
      "cron-to-azure-functions-schedule-converter",
      "azure-functions-ncrontab-generator",
      "azure-ncrontab-reference",
      "spring-cron-validator",
    ],
    ["azure-ncrontab"],
  ),
  "cron-syntax-checker": mk({
    kh: "កម្មវិធីពិនិត្យវាក្យសម្ព័ន្ធ cron",
    ov: T(
      "Checks the syntax of an expression against every dialect at once and shows, for each dialect, whether it is accepted and the first error if not.",
      "ពិនិត្យវាក្យសម្ព័ន្ធនៃកន្សោមជាមួយគ្រប់គ្រាមភាសាក្នុងពេលតែមួយ ហើយបង្ហាញថាតើគ្រាមភាសានីមួយៗទទួលយកឬអត់ និងកំហុសដំបូងបើមិនទទួល។",
    ),
    use: T(
      "Use it to find out which scheduler an expression was written for, or why one tool rejects it.",
      "ប្រើដើម្បីដឹងថាកន្សោមត្រូវបានសរសេរសម្រាប់ scheduler អ្វី ឬហេតុអ្វីឧបករណ៍មួយបដិសេធវា។",
    ),
    lim: L_VALID,
    opts: [exprOpt(), langOpt],
    s: [{ input: "0 0 12 ? * MON" }, { input: "*/5 * * * *" }],
    rel: [
      "cron-expression-validator",
      "cron-dialect-detector",
      "cron-expression-compatibility-checker",
      "cron-special-character-validator",
    ],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const line = exprLines(text)[0] ?? "";
      const res = [`${say(["Expression", "កន្សោម"], lang)}: ${line}`, ""];
      for (const a of acceptedBy(line))
        res.push(
          `${a.ok ? say(["OK    ", "ត្រឹមត្រូវ  "], lang) : say(["FAIL  ", "បរាជ័យ  "], lang)} ${say(DIALECT_NAMES[a.id], lang).padEnd(24)} ${a.ok ? "" : a.first ? say(a.first.msg, lang) : ""}`,
        );
      return out(res.join("\n"), "cron-syntax.txt", { accepted: acceptedBy(line).filter((a) => a.ok).length });
    },
  }),
  "cron-field-range-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ជួរវាល cron",
    ov: T(
      "Checks every number in an expression against the allowed range of its field in the chosen dialect and prints the allowed ranges.",
      "ពិនិត្យលេខនីមួយៗក្នុងកន្សោមជាមួយជួរដែលអនុញ្ញាតនៃវាលរបស់វាក្នុងគ្រាមភាសាដែលបានជ្រើស ហើយបោះពុម្ពជួរដែលអនុញ្ញាត។",
    ),
    use: T(
      "Use it to find the out-of-range value in a long expression, such as minute 60 or month 13.",
      "ប្រើដើម្បីរកតម្លៃក្រៅជួរក្នុងកន្សោមវែង ដូចជានាទី 60 ឬខែ 13។",
    ),
    lim: L_VALID,
    opts: vopts("auto"),
    s: s2("0 24 32 13 8", "0 9 * * 1-5"),
    rel: ["cron-expression-validator", "cron-syntax-checker", "cron-minute-field-parser", "cron-special-character-validator"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const line = exprLines(text)[0] ?? "";
      const dialect = o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto");
      const v = verdictOf(line, dialect === "auto" ? detectDialect(line).best : dialect, seedFrom(o));
      const d = DIALECTS[v.pr.dialect];
      const res = [
        `${say(["Expression", "កន្សោម"], lang)}: ${line}`,
        `${say(["Dialect", "គ្រាមភាសា"], lang)}: ${d.label}`,
        "",
        `${say(["Allowed ranges", "ជួរដែលអនុញ្ញាត"], lang)}:`,
      ];
      for (const k of d.order[d.counts[d.counts.length - 1]]) {
        const b = boundsOf(d, k);
        res.push(`  ${say(FIELD_LABEL[k], lang).padEnd(14)} ${b.min}-${b.max}`);
      }
      const bad = v.errors.filter((e) => e.code === "outOfRange");
      res.push(
        "",
        bad.length
          ? say(["Out of range:", "ក្រៅជួរ៖"], lang)
          : v.ok
            ? "OK: all values are inside their ranges."
            : say(["No range error, but the expression has other errors:", "គ្មានកំហុសជួរទេ ប៉ុន្តែកន្សោមមានកំហុសផ្សេង៖"], lang),
      );
      for (const e of bad.length ? bad : v.errors) res.push(`  ${issueText(e, lang)}`);
      return out(res.join("\n"), "cron-ranges.txt", { rangeErrors: bad.length });
    },
  }),
  "cron-special-character-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់តួអក្សរពិសេស cron",
    ov: T(
      "Checks that the special characters (? L W # H @ and steps) used in an expression are allowed in the chosen dialect and in that field.",
      "ពិនិត្យថាតួអក្សរពិសេស (? L W # H @ និងជំហាន) ដែលប្រើក្នុងកន្សោមត្រូវបានអនុញ្ញាតក្នុងគ្រាមភាសាដែលបានជ្រើស និងក្នុងវាលនោះ។",
    ),
    use: T(
      "Use it when a scheduler says 'unsupported character': it names the character and the dialects that do support it.",
      "ប្រើពេល scheduler និយាយថា 'តួអក្សរមិនគាំទ្រ'៖ វាបញ្ជាក់តួអក្សរ និងគ្រាមភាសាដែលគាំទ្រ។",
    ),
    lim: L_VALID,
    opts: vopts("auto"),
    s: s2("0 0 12 L * ?", "0 9 L * 5#2"),
    rel: ["cron-special-character-inspector", "cron-syntax-checker", "cron-expression-compatibility-checker", "quartz-cron-validator"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const line = exprLines(text)[0] ?? "";
      const dialect = o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto");
      const id: DialectId = dialect === "auto" ? detectDialect(line).best : dialect;
      const used = specialsUsed(line).filter((u) => !"*,-/".includes(u.ch));
      const res = [`${say(["Expression", "កន្សោម"], lang)}: ${line}`, `${say(["Dialect", "គ្រាមភាសា"], lang)}: ${DIALECTS[id].label}`, ""];
      if (!used.length) res.push(say(["No dialect-specific special characters are used.", "មិនបានប្រើតួអក្សរពិសេសជាក់លាក់នៃគ្រាមភាសាទេ។"], lang));
      for (const u of used) {
        const s = SPECIALS.find((x) => x.ch === u.ch)!;
        const ok = s.support.includes(id);
        res.push(
          `${ok ? "OK  " : "FAIL"} "${u.ch}" in field ${u.field} (${u.token}): ${ok ? say(s.meaning, lang) : `${say(["not supported here; supported in", "មិនគាំទ្រនៅទីនេះ គាំទ្រក្នុង"], lang)} ${s.support.map((x) => DIALECT_NAMES[x][0]).join(", ")}`}`,
        );
      }
      const v = verdictOf(line, id, seedFrom(o));
      const special = v.errors.filter((e) => /special|question|hash|startStep|lastOffset|macro|names/i.test(e.code));
      if (special.length) res.push("", ...special.map((e) => issueText(e, lang)));
      return out(res.join("\n"), "cron-special-validation.txt");
    },
  }),
  "cron-expression-compatibility-checker": mk({
    kh: "កម្មវិធីពិនិត្យភាពឆបគ្នារបស់ cron",
    ov: T(
      "Shows which dialects accept an expression and what each one would change or lose when the expression is converted to it.",
      "បង្ហាញថាគ្រាមភាសាណាទទួលយកកន្សោម និងអ្វីដែលនីមួយៗនឹងប្តូរ ឬបាត់បង់ពេលបម្លែងកន្សោមទៅវា។",
    ),
    use: T(
      "Use it before moving a schedule between platforms, for example from crontab to Kubernetes or Quartz.",
      "ប្រើមុនផ្លាស់ប្តូរកាលវិភាគរវាងវេទិកា ឧទាហរណ៍ពី crontab ទៅ Kubernetes ឬ Quartz។",
    ),
    lim: T(
      `${L_VALID[0]} Conversions list what is lost; they say "cannot convert" instead of guessing.`,
      `${L_VALID[1]} ការបម្លែងរាយអ្វីដែលបាត់បង់ ហើយនិយាយថា "មិនអាចបម្លែង" ជំនួសការស្មាន។`,
    ),
    opts: vopts("auto"),
    s: s2("30 2 * * 1-5", "0 15 10 L * ?"),
    rel: ["cron-syntax-checker", "bulk-cron-dialect-converter", "cron-dialect-detector", "unix-cron-to-quartz-cron"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const line = exprLines(text)[0] ?? "";
      const dialect = o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto");
      const v = verdictOf(line, dialect, seedFrom(o));
      if (!v.pr.cron)
        return out(
          `${say(["The expression is not valid:", "កន្សោមមិនត្រឹមត្រូវ៖"], lang)}\n${v.errors.map((e) => issueText(e, lang)).join("\n")}`,
          "cron-compat.txt",
        );
      const res = [`${say(["Expression", "កន្សោម"], lang)}: ${v.line} (${DIALECT_NAMES[v.pr.dialect][0]})`, ""];
      for (const r of compat(v.pr.cron)) {
        res.push(
          `${r.ok ? "OK    " : "NO    "}${r.name[0]}: ${r.ok ? r.expressions.join("  |  ") : say(r.reason ?? ["cannot convert", "មិនអាចបម្លែង"], lang)}`,
        );
        for (const n of r.notes) res.push(`        - ${say(n, lang)}`);
      }
      return out(res.join("\n"), "cron-compat.txt", { compatible: compat(v.pr.cron, true).length });
    },
  }),
  "cron-dialect-detector": mk({
    kh: "កម្មវិធីរកគ្រាមភាសា cron",
    ov: T(
      "Guesses which scheduler an expression was written for from its field count, special characters and names, and lists every dialect that accepts it.",
      "ស្មានថាកន្សោមត្រូវបានសរសេរសម្រាប់ scheduler អ្វីពីចំនួនវាល តួអក្សរពិសេស និងឈ្មោះ ហើយរាយគ្រាមភាសាទាំងអស់ដែលទទួលយកវា។",
    ),
    use: T(
      "Use it on an expression you found in a config file when you do not know which tool it belongs to.",
      "ប្រើលើកន្សោមដែលអ្នករកឃើញក្នុងឯកសារកំណត់រចនាសម្ព័ន្ធ ពេលអ្នកមិនដឹងថាវាជារបស់ឧបករណ៍អ្វី។",
    ),
    lim: T(
      "Detection looks only at the shape of the text. Six-field expressions without special characters fit several dialects (Spring, Azure, Quartz, generic seconds cron), so the answer is a ranked guess, not a fact.",
      "ការរកឃើញមើលតែរូបរាងអត្ថបទ។ កន្សោម 6 វាលដែលគ្មានតួអក្សរពិសេសត្រូវនឹងគ្រាមភាសាច្រើន (Spring, Azure, Quartz, cron វិនាទីទូទៅ) ដូច្នេះចម្លើយជាការស្មានតាមលំដាប់ មិនមែនការពិតទេ។",
    ),
    opts: [exprOpt(), langOpt],
    s: [{ input: "0 0 12 * * ?" }, { input: "H/15 * * * *" }],
    rel: ["cron-syntax-checker", "cron-expression-compatibility-checker", "cron-expression-validator", "cron-expression-decoder"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const line = exprLines(text)[0] ?? "";
      const d = detectDialect(line);
      const acc = acceptedBy(line)
        .filter((a) => a.ok)
        .map((a) => DIALECT_NAMES[a.id][0]);
      return out(
        [
          `${say(["Expression", "កន្សោម"], lang)}: ${line}`,
          `${say(["Most likely", "ទំនងបំផុត"], lang)}: ${DIALECTS[d.best].label}`,
          `${say(["Why", "មូលហេតុ"], lang)}: ${say(d.reason, lang)}`,
          `${say(["Also plausible", "ក៏អាចជា"], lang)}: ${d.candidates.map((c) => DIALECT_NAMES[c][0]).join(", ") || "-"}`,
          `${say(["Accepted by", "ទទួលដោយ"], lang)}: ${acc.join(", ") || say(["no dialect", "គ្មានគ្រាមភាសា"], lang)}`,
        ].join("\n"),
        "cron-dialect.txt",
        { best: d.best },
      );
    },
  }),
  ...validationMoreTools,
};
void keysOf;
void errorsOf;
void linesOpt;
