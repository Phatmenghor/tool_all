/* Cron parsing and explanation tools: decoder, explainers, field parsers, inspectors, breakdown, comparison and bulk explainer. */
import { T, mk, FROM } from "../core/a-kit";
import { SPECIALS, fieldTable, frequency, keysOf, sameSchedule, specialsUsed } from "../core/a-analyze";
import { now } from "../core/clock";
import { DIALECTS, DIALECT_IDS, DIALECT_NAMES, MACRO_EXPANSION, type FieldKey } from "../core/cron-dialects";
import { convertCron, canonical } from "../core/cron-format";
import { explainField, explainItem, DOW_EN, MONTH_EN } from "../core/cron-explain";
import { nextRuns } from "../core/cron-next";
import { FIELD_LABEL, parseCron, type Cron } from "../core/cron-parse";
import {
  countOpt,
  dialectOpt,
  errorsOf,
  exprLines,
  exprOpt,
  explainText,
  fromOpt,
  issueText,
  json,
  langOf,
  langOpt,
  linesOpt,
  loadCron,
  parseLine,
  readWhen,
  readZone,
  runList,
  say,
  seedOpt,
  tzOpt,
} from "../core/cron-common";
import { out, type CronOption, type CronTool, type Pair } from "../core/spec";

const L_PARSE = T(
  "Reads Unix/Vixie, 6-field, Quartz, Spring, Kubernetes, GitHub Actions, GitLab, Jenkins, AWS EventBridge, Azure NCRONTAB and Google Cloud Scheduler expressions (auto-detected, or choose the dialect). When several dialects fit a six-field expression the detection is a guess: pick the dialect yourself. Nothing is executed.",
  "អានកន្សោម Unix/Vixie 6 វាល Quartz Spring Kubernetes GitHub Actions GitLab Jenkins AWS EventBridge Azure NCRONTAB និង Google Cloud Scheduler (រកឃើញដោយស្វ័យប្រវត្តិ ឬជ្រើសគ្រាមភាសា)។ ពេលគ្រាមភាសាច្រើនត្រូវនឹងកន្សោម 6 វាល ការរកឃើញគ្រាន់តែជាការស្មាន សូមជ្រើសគ្រាមភាសាខ្លួនឯង។ គ្មានអ្វីដំណើរការទេ។",
);
const REFS = ["man-crontab-5", "quartz-crontrigger", "spring-cronexpression", "eventbridge-cron"];
const E = (expr: string, extra: Record<string, string | number | boolean> = {}) => ({ input: expr, ...extra });
/** For tools that declare the `from` option (withZone). */
const EF = (expr: string, extra: Record<string, string | number | boolean> = {}) => ({ input: expr, from: FROM, ...extra });
const base = (): CronOption[] => [exprOpt(), dialectOpt(), langOpt];
const withZone = (): CronOption[] => [exprOpt(), dialectOpt(), tzOpt(), fromOpt, countOpt(5, 100), seedOpt, langOpt];

const head = (l: ReturnType<typeof loadCron>): string[] => [
  `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
  `${say(["Dialect", "គ្រាមភាសា"], l.lang)}: ${DIALECTS[l.dialect].label}${l.command ? `\n${say(["Command part (ignored)", "ផ្នែកពាក្យបញ្ជា (មិនគិត)"], l.lang)}: ${l.command}` : ""}`,
];
const issuesOf = (l: ReturnType<typeof loadCron>): string[] =>
  l.pr.issues.filter((i) => i.severity !== "error").map((i) => issueText(i, l.lang));

function fieldParser(key: FieldKey, kh: string, en: string, ovKh: string, rel: string[], s: [string, string]): CronTool {
  const label = FIELD_LABEL[key];
  return mk({
    kh,
    ov: T(
      `Parses only the ${label[0]} field of a cron expression: lists every value it selects, explains each item and flags what is unusual.`,
      `វិភាគតែវាល${label[1]}នៃកន្សោម cron៖ រាយតម្លៃទាំងអស់ដែលវាជ្រើស ពន្យល់ធាតុនីមួយៗ និងសម្គាល់អ្វីដែលមិនធម្មតា។`,
    ),
    use: T(
      `Use it to check exactly which ${label[0]} values an expression selects, for example before you change a step or a range.`,
      `ប្រើដើម្បីពិនិត្យថាកន្សោមជ្រើសតម្លៃ${label[1]}ណាខ្លះ ឧទាហរណ៍មុនពេលអ្នកប្តូរជំហាន ឬជួរ។`,
    ),
    lim: L_PARSE,
    opts: base(),
    s: [E(s[0]), E(s[1])],
    rel,
    refs: REFS,
    input: true,
    run: (o, text) => {
      void en;
      void ovKh;
      const l = loadCron(o, text);
      const keys = keysOf(l.c);
      const lang = l.lang;
      const lines = [...head(l), ""];
      if (!keys.includes(key)) {
        lines.push(
          say(
            [
              `This dialect has no ${label[0]} field: it is fixed at ${key === "second" ? "0" : "every value"}.`,
              `គ្រាមភាសានេះគ្មានវាល${label[1]}ទេ វាថេរត្រឹម ${key === "second" ? "0" : "គ្រប់តម្លៃ"}។`,
            ],
            lang,
          ),
        );
        return out(lines.join("\n"), `${key}-field.txt`);
      }
      const f = l.c.fields[key];
      lines.push(`${say(label, lang)} (#${keys.indexOf(key) + 1}): ${f.text}`);
      const names = (v: number) => (key === "dow" ? `${v} (${DOW_EN[v]})` : key === "month" ? `${v} (${MONTH_EN[v - 1]})` : String(v));
      const extra =
        key === "dom"
          ? [
              ...(l.c.domX.last ? ["L"] : []),
              ...(l.c.domX.lastWeekday ? ["LW"] : []),
              ...l.c.domX.lastOffsets.map((n) => `L-${n}`),
              ...l.c.domX.nearest.map((n) => `${n}W`),
            ]
          : key === "dow"
            ? [...l.c.dowX.nth.map((t) => `${t.dow}#${t.n}`), ...l.c.dowX.last.map((w) => `${w}L`)]
            : [];
      lines.push(
        `${say(["Selected values", "តម្លៃដែលបានជ្រើស"], lang)} (${f.values.length}${f.question ? ", ?" : ""}): ${f.question ? "?" : f.values.length > 60 ? `${f.values.slice(0, 60).map(names).join(", ")} ...` : f.values.map(names).join(", ") || "-"}`,
      );
      if (extra.length) lines.push(`${say(["Rule-based days", "ថ្ងៃតាមច្បាប់"], lang)}: ${extra.join(", ")}`);
      lines.push(`${say(["Meaning", "អត្ថន័យ"], lang)}: ${say(explainField(l.c, key), lang)}`, "", `${say(["Items", "ធាតុ"], lang)}:`);
      for (const it of f.items) lines.push(`  ${it.text.padEnd(10)} ${say(explainItem(key, it), lang)}`);
      if (key === "dow" && DIALECTS[l.dialect].dowBase === 1)
        lines.push("", say(["Numbers in this dialect: 1 = Sunday ... 7 = Saturday.", "លេខក្នុងគ្រាមភាសានេះ៖ 1 = អាទិត្យ ... 7 = សៅរ៍។"], lang));
      const notes = issuesOf(l).filter((s) => s.includes(`[${key}]`));
      if (notes.length) lines.push("", ...notes);
      return out(lines.join("\n"), `${key}-field.txt`, { values: f.values.length });
    },
  });
}

/** Names the macro whose expansion equals the expression, if any. */
function macroFor(c: Cron): string | null {
  const r = convertCron(c, "unix");
  const e = r.ok ? r.expressions[0] : null;
  if (!e) return null;
  const hit = Object.entries(MACRO_EXPANSION).find(([, v]) => v === e);
  return hit ? hit[0] : null;
}

export const parsingTools: Record<string, CronTool> = {
  "cron-expression-decoder": mk({
    kh: "កម្មវិធីឌិកូដកន្សោម cron",
    ov: T(
      "Decodes a cron expression into machine-readable JSON: dialect, every field with its selected values and items, the canonical text and the plain-language meaning.",
      "ឌិកូដកន្សោម cron ទៅជា JSON សម្រាប់ម៉ាស៊ីនអាន៖ គ្រាមភាសា វាលនីមួយៗជាមួយតម្លៃ និងធាតុដែលបានជ្រើស អត្ថបទស្តង់ដារ និងអត្ថន័យជាភាសាមនុស្ស។",
    ),
    use: T(
      "Use it to feed a cron expression into scripts, tests or documentation as structured data.",
      "ប្រើដើម្បីបញ្ចូលកន្សោម cron ទៅស្គ្រីប ការធ្វើតេស្ត ឬឯកសារជាទិន្នន័យមានរចនាសម្ព័ន្ធ។",
    ),
    lim: L_PARSE,
    opts: withZone(),
    s: [EF("*/15 9-17 * * 1-5"), EF("0 0 12 ? * 6#3", { dialect: "quartz" })],
    rel: ["cron-expression-explainer", "cron-field-inspector", "cron-to-json-converter", "cron-expression-breakdown"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const runs = nextRuns(l.c, l.from, o.int("count", 5, 1, 100), { zone: l.zone });
      return out(
        json({
          expression: l.expr,
          dialect: l.dialect,
          dialectName: DIALECT_NAMES[l.dialect][0],
          timeZone: l.zoneName,
          canonical: canonical(l.c),
          macro: l.c.macro,
          meaning: explainText(l.c, "en"),
          meaningKh: explainText(l.c, "kh"),
          fields: fieldTable(l.c, "en"),
          nextRuns: runs.map((r) => ({ local: r.local, offset: r.offset, utc: new Date(r.utc).toISOString(), flags: r.flags })),
          notes: l.pr.issues.filter((i) => i.severity !== "error").map((i) => i.msg[0]),
        }),
        "cron-decoded.json",
        { fields: keysOf(l.c).length },
        "application/json",
      );
    },
  }),
  "cron-expression-explainer": mk({
    kh: "កម្មវិធីពន្យល់កន្សោម cron",
    ov: T(
      "Explains a cron expression in plain English and Khmer and lists the next run times in a time zone, so you can check the explanation against real dates.",
      "ពន្យល់កន្សោម cron ជាភាសាអង់គ្លេស និងខ្មែរធម្មតា ហើយរាយម៉ោងដំណើរការបន្ទាប់ក្នុងតំបន់ម៉ោង ដើម្បីឱ្យអ្នកផ្ទៀងផ្ទាត់ការពន្យល់ជាមួយកាលបរិច្ឆេទពិត។",
    ),
    use: T(
      "Use it before you deploy a schedule, or to understand a crontab line somebody else wrote.",
      "ប្រើមុនដាក់ពង្រាយកាលវិភាគ ឬដើម្បីយល់បន្ទាត់ crontab ដែលអ្នកដទៃសរសេរ។",
    ),
    lim: L_PARSE,
    opts: withZone(),
    s: [EF("*/5 * * * *", { count: 3 }), EF("30 2 * * 1-5", { timezone: "America/New_York", count: 3 })],
    rel: ["cron-to-human-readable-text", "cron-expression-decoder", "cron-next-n-executions-calculator", "bulk-cron-expression-explainer"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const lines = [
        ...head(l),
        "",
        `${say(["Meaning", "អត្ថន័យ"], l.lang)}:`,
        `  ${explainText(l.c, l.lang).replace(/\n/g, "\n  ")}`,
        "",
        `${say(["Next runs", "ការដំណើរការបន្ទាប់"], l.lang)} (${l.zoneName}):`,
        runList(nextRuns(l.c, l.from, o.int("count", 5, 1, 100), { zone: l.zone }), l.lang),
      ];
      const notes = issuesOf(l);
      if (notes.length) lines.push("", ...notes);
      return out(lines.join("\n"), "cron-explained.txt");
    },
  }),
  "cron-to-human-readable-text": mk({
    kh: "កម្មវិធីបម្លែង cron ទៅអត្ថបទអានបាន",
    ov: T(
      "Turns a cron expression into one short readable phrase in English and Khmer, such as 'At 09:00, on Monday through Friday'.",
      "បម្លែងកន្សោម cron ទៅជាឃ្លាខ្លីអានបានមួយ ជាភាសាអង់គ្លេស និងខ្មែរ ដូចជា 'At 09:00, on Monday through Friday'។",
    ),
    use: T("Use it for labels in dashboards, ticket descriptions and documentation.", "ប្រើសម្រាប់ស្លាកក្នុង dashboard ការពិពណ៌នា ticket និងឯកសារ។"),
    lim: L_PARSE,
    opts: [exprOpt(), dialectOpt(), langOpt],
    s: [E("0 9 * * 1-5"), E("0 0 1 */3 *")],
    rel: ["cron-to-natural-language", "cron-expression-explainer", "bulk-cron-expression-explainer", "natural-language-to-cron-generator"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      return out(explainText(l.c, l.lang === "en" ? "both" : l.lang), "cron-text.txt");
    },
  }),
  "cron-to-natural-language": mk({
    kh: "កម្មវិធីបម្លែង cron ទៅភាសាធម្មជាតិ",
    ov: T(
      "Writes a full sentence about a cron schedule: when it runs, in which time zone and about how often per day, week and year.",
      "សរសេរប្រយោគពេញអំពីកាលវិភាគ cron៖ ពេលដំណើរការ តំបន់ម៉ោង និងប្រហែលប៉ុន្មានដងក្នុងមួយថ្ងៃ សប្តាហ៍ និងឆ្នាំ។",
    ),
    use: T(
      "Use it to paste a sentence into a runbook or an on-call handover instead of a bare expression.",
      "ប្រើដើម្បីបិទភ្ជាប់ប្រយោគក្នុង runbook ឬការប្រគល់ការងារ on-call ជំនួសកន្សោមទទេ។",
    ),
    lim: L_PARSE,
    opts: withZone(),
    s: [EF("30 6 * * *", { timezone: "Asia/Phnom_Penh" }), EF("0 0 1 1 *")],
    rel: [
      "cron-to-human-readable-text",
      "cron-execution-frequency-calculator",
      "cron-expression-explainer",
      "cron-executions-per-year-calculator",
    ],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const f = frequency(l.c, l.zone, l.from);
      const r = (n: number) => (n >= 10 ? Math.round(n).toString() : n.toFixed(2).replace(/\.?0+$/, ""));
      const parts: Pair[] = [];
      if (f.perYear >= 365) parts.push([`about ${r(f.perDay)} time(s) per day`, `ប្រហែល ${r(f.perDay)} ដងក្នុងមួយថ្ងៃ`]);
      if (f.perYear >= 52) parts.push([`${r(f.perWeek)} per week`, `${r(f.perWeek)} ក្នុងមួយសប្តាហ៍`]);
      else if (f.perYear >= 12) parts.push([`${r(f.perMonth)} per month`, `${r(f.perMonth)} ក្នុងមួយខែ`]);
      parts.push([`${f.perYear} in the next year`, `${f.perYear} ក្នុងមួយឆ្នាំខាងមុខ`]);
      const en = `This schedule runs ${explainText(l.c, "en").replace(/^./, (x) => x.toLowerCase())} (${l.zoneName}), ${parts.map((p) => p[0]).join(", ")}.`;
      const kh = `កាលវិភាគនេះដំណើរការ ${explainText(l.c, "kh")} (${l.zoneName}) ${parts.map((p) => p[1]).join(" ")}។`;
      return out(l.lang === "kh" ? kh : l.lang === "both" ? `${en}\n${kh}` : en, "cron-sentence.txt");
    },
  }),
  "cron-field-inspector": mk({
    kh: "កម្មវិធីពិនិត្យវាល cron",
    ov: T(
      "Shows every field of a cron expression in a table: position, text, selected values and what each item means.",
      "បង្ហាញវាលទាំងអស់នៃកន្សោម cron ក្នុងតារាង៖ ទីតាំង អត្ថបទ តម្លៃដែលបានជ្រើស និងអត្ថន័យនៃធាតុនីមួយៗ។",
    ),
    use: T("Use it to see which part of an expression does what, field by field.", "ប្រើដើម្បីមើលថាផ្នែកណានៃកន្សោមធ្វើអ្វី វាលម្តងមួយៗ។"),
    lim: L_PARSE,
    opts: base(),
    s: [E("*/20 8-18 1,15 * mon-fri"), E("0 0/30 9-17 ? * MON-FRI 2026-2028", { dialect: "quartz" })],
    rel: ["cron-expression-breakdown", "cron-minute-field-parser", "cron-expression-decoder", "cron-special-character-inspector"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const lines = [...head(l), ""];
      fieldTable(l.c, l.lang).forEach((r, i) => {
        lines.push(
          `${i + 1}. ${r.field} = ${r.text}`,
          `   ${say(["values", "តម្លៃ"], l.lang)}: ${r.values || "-"}`,
          `   ${say(["meaning", "អត្ថន័យ"], l.lang)}: ${r.meaning}`,
        );
        for (const it of r.items as { item: string; meaning: string }[]) lines.push(`     ${it.item}: ${it.meaning}`);
      });
      return out(lines.join("\n"), "cron-fields.txt");
    },
  }),
  "cron-minute-field-parser": fieldParser(
    "minute",
    "កម្មវិធីវិភាគវាលនាទី cron",
    "minute",
    "",
    ["cron-hour-field-parser", "cron-step-value-inspector", "cron-seconds-field-parser", "cron-field-inspector"],
    ["*/15 * * * *", "5,35 * * * *"],
  ),
  "cron-hour-field-parser": fieldParser(
    "hour",
    "កម្មវិធីវិភាគវាលម៉ោង cron",
    "hour",
    "",
    ["cron-minute-field-parser", "cron-range-inspector", "cron-field-inspector", "cron-day-of-month-parser"],
    ["0 9-17 * * *", "0 */6 * * *"],
  ),
  "cron-day-of-month-parser": fieldParser(
    "dom",
    "កម្មវិធីវិភាគវាលថ្ងៃក្នុងខែ cron",
    "day of month",
    "",
    ["cron-day-of-week-parser", "cron-month-field-parser", "cron-day-of-month-and-day-of-week-analyzer", "cron-invalid-date-detector"],
    ["0 0 1,15 * *", "0 0 12 L-2 * ?"],
  ),
  "cron-month-field-parser": fieldParser(
    "month",
    "កម្មវិធីវិភាគវាលខែ cron",
    "month",
    "",
    ["cron-day-of-month-parser", "cron-year-field-parser", "cron-field-inspector", "seasonal-schedule-generator"],
    ["0 0 1 1,4,7,10 *", "0 0 1 JAN-MAR *"],
  ),
  "cron-day-of-week-parser": fieldParser(
    "dow",
    "កម្មវិធីវិភាគវាលថ្ងៃក្នុងសប្តាហ៍ cron",
    "day of week",
    "",
    [
      "cron-day-of-month-parser",
      "cron-wildcard-inspector",
      "specific-day-of-week-cron-generator",
      "cron-day-of-month-and-day-of-week-analyzer",
    ],
    ["0 9 * * 1-5", "0 9 * * SAT,SUN"],
  ),
  "cron-seconds-field-parser": fieldParser(
    "second",
    "កម្មវិធីវិភាគវាលវិនាទី cron",
    "seconds",
    "",
    ["cron-minute-field-parser", "every-second-cron-generator", "6-field-cron-generator", "cron-field-inspector"],
    ["*/10 * * * * *", "0,30 * * * * *"],
  ),
  "cron-year-field-parser": fieldParser(
    "year",
    "កម្មវិធីវិភាគវាលឆ្នាំ cron",
    "year",
    "",
    ["cron-month-field-parser", "7-field-cron-generator", "quartz-cron-validator", "cron-field-inspector"],
    ["0 0 12 * * ? 2026-2028", "0 0 12 1 1 ? 2030"],
  ),
  "cron-special-character-inspector": mk({
    kh: "កម្មវិធីពិនិត្យតួអក្សរពិសេស cron",
    ov: T(
      "Lists every special character used in an expression (* , - / ? L W # H @), where it sits, what it means and which dialects support it.",
      "រាយតួអក្សរពិសេសទាំងអស់ដែលប្រើក្នុងកន្សោម (* , - / ? L W # H @) ទីតាំង អត្ថន័យ និងគ្រាមភាសាដែលគាំទ្រ។",
    ),
    use: T(
      "Use it when an expression fails in one tool but works in another: the special characters are the usual cause.",
      "ប្រើពេលកន្សោមបរាជ័យក្នុងឧបករណ៍មួយ ប៉ុន្តែដំណើរការក្នុងឧបករណ៍មួយទៀត៖ តួអក្សរពិសេសជាមូលហេតុធម្មតា។",
    ),
    lim: L_PARSE,
    opts: [exprOpt(), langOpt],
    s: [{ input: "0 0 12 ? * 6#3" }, { input: "*/5 9-17 * * mon-fri" }],
    rel: [
      "cron-special-character-validator",
      "cron-wildcard-inspector",
      "cron-expression-compatibility-checker",
      "cron-special-characters-reference",
    ],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const line = exprLines(text)[0] ?? "";
      const used = specialsUsed(line);
      const lines = [`Expression: ${line}`, ""];
      if (!used.length)
        lines.push(say(["No special characters: only plain numbers and names.", "គ្មានតួអក្សរពិសេសទេ មានតែលេខ និងឈ្មោះធម្មតា។"], lang));
      const seen = new Set<string>();
      for (const u of used) {
        const s = SPECIALS.find((x) => x.ch === u.ch)!;
        lines.push(`"${u.ch}" ${say(s.name, lang)}  - ${say(["field", "វាលទី"], lang)} ${u.field} (${u.token})`);
        if (!seen.has(u.ch)) {
          seen.add(u.ch);
          lines.push(
            `    ${say(s.meaning, lang)}`,
            `    ${say(["Supported in", "គាំទ្រក្នុង"], lang)}: ${s.support.length === DIALECT_IDS.length ? say(["all dialects", "គ្រប់គ្រាមភាសា"], lang) : s.support.map((id) => DIALECT_NAMES[id][0]).join(", ")}`,
          );
        }
      }
      return out(lines.join("\n"), "cron-specials.txt", { used: used.length });
    },
  }),
  "cron-wildcard-inspector": mk({
    kh: "កម្មវិធីពិនិត្យ wildcard cron",
    ov: T(
      "Shows which fields of an expression are wildcards (* or ?) and how that changes the day rule: with a wildcard in one day field the other decides; with both restricted most cron runs when either matches.",
      "បង្ហាញវាលណាក្នុងកន្សោមជា wildcard (* ឬ ?) និងរបៀបដែលវាប្តូរច្បាប់ថ្ងៃ៖ ពេលមាន wildcard ក្នុងវាលថ្ងៃមួយ វាលម្ខាងទៀតសម្រេច ហើយពេលកំណត់ទាំងពីរ cron ភាគច្រើនដំណើរការពេលណាមួយត្រូវ។",
    ),
    use: T("Use it to understand why a job runs on more days than you expected.", "ប្រើដើម្បីយល់ពីមូលហេតុដែលការងារដំណើរការច្រើនថ្ងៃជាងអ្នករំពឹង។"),
    lim: L_PARSE,
    opts: base(),
    s: [E("0 9 13 * 5"), E("0 9 */2 * 5")],
    rel: [
      "cron-day-of-month-and-day-of-week-analyzer",
      "cron-day-of-week-parser",
      "cron-special-character-inspector",
      "cron-range-inspector",
    ],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const lang = l.lang;
      const lines = [...head(l), ""];
      for (const key of keysOf(l.c)) {
        const f = l.c.fields[key];
        lines.push(
          `${say(FIELD_LABEL[key], lang)}: ${f.text}  ->  ${f.question ? say(["? (no specific value)", "? (គ្មានតម្លៃជាក់លាក់)"], lang) : f.star ? say(["* (every value)", "* (គ្រប់តម្លៃ)"], lang) : f.starFlag ? say(["starts with * (counts as a wildcard for the day rule)", "ចាប់ផ្តើមដោយ * (រាប់ជា wildcard សម្រាប់ច្បាប់ថ្ងៃ)"], lang) : say(["restricted", "មានកំណត់"], lang)}`,
        );
      }
      const d = DIALECTS[l.dialect];
      const f = l.c.fields;
      const rule =
        d.rule === "and" ? "and" : f.dom.starFlag || f.dow.starFlag ? "and" : f.dom.items.length && f.dow.items.length ? "or" : "and";
      lines.push(
        "",
        say(
          rule === "or"
            ? [
                "Day rule: both day fields are restricted, so a day matches when EITHER the day of month OR the day of week matches (Vixie rule).",
                "ច្បាប់ថ្ងៃ៖ វាលថ្ងៃទាំងពីរមានកំណត់ ដូច្នេះថ្ងៃត្រូវគ្នាពេលថ្ងៃក្នុងខែ ឬថ្ងៃក្នុងសប្តាហ៍ណាមួយត្រូវ (ច្បាប់ Vixie)។",
              ]
            : [
                "Day rule: a day must match both day fields (a wildcard matches everything, so the restricted field decides).",
                "ច្បាប់ថ្ងៃ៖ ថ្ងៃត្រូវតែត្រូវវាលថ្ងៃទាំងពីរ (wildcard ត្រូវគ្រប់យ៉ាង ដូច្នេះវាលដែលមានកំណត់សម្រេច)។",
              ],
          lang,
        ),
      );
      return out(lines.join("\n"), "cron-wildcards.txt");
    },
  }),
  "cron-range-inspector": rangeInspector(
    "range",
    "កម្មវិធីពិនិត្យជួរ cron",
    "ranges (a-b)",
    ["range", "rangeStep"],
    ["0 9-17 * * 1-5", "0 0 22-2 * * ?"],
    ["cron-step-value-inspector", "cron-list-value-inspector", "cron-field-range-validator", "cron-hour-field-parser"],
  ),
  "cron-step-value-inspector": rangeInspector(
    "step",
    "កម្មវិធីពិនិត្យជំហាន cron",
    "steps (/n)",
    ["step", "rangeStep", "startStep", "hash"],
    ["*/7 * * * *", "0 10-20/3 * * *"],
    ["cron-range-inspector", "cron-schedule-gap-analyzer", "custom-interval-schedule-generator", "cron-minute-field-parser"],
  ),
  "cron-list-value-inspector": mk({
    kh: "កម្មវិធីពិនិត្យបញ្ជីតម្លៃ cron",
    ov: T(
      "Shows every list item (comma separated values and ranges) per field, the sorted set it produces, duplicates and overlaps.",
      "បង្ហាញធាតុបញ្ជីនីមួយៗ (តម្លៃ និងជួរចែកដោយក្បៀស) ក្នុងវាលនីមួយៗ សំណុំតម្រៀបដែលវាបង្កើត ធាតុស្ទួន និងការត្រួតគ្នា។",
    ),
    use: T(
      "Use it to clean up long lists such as 1,2,3,5,6,7 and to find items that repeat.",
      "ប្រើដើម្បីសម្អាតបញ្ជីវែងដូចជា 1,2,3,5,6,7 និងរកធាតុដែលស្ទួន។",
    ),
    lim: L_PARSE,
    opts: base(),
    s: [E("0,15,30,45 8,9,10,11 1,15,15 * *"), E("5,10-20,15 */2 * * 1,2,3,4,5")],
    rel: ["cron-range-inspector", "cron-step-value-inspector", "cron-expression-breakdown", "cron-duplicate-schedule-detector"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const lines = [...head(l), ""];
      for (const key of keysOf(l.c)) {
        const f = l.c.fields[key];
        if (f.items.length < 2) continue;
        const all = f.items.flatMap((i) => i.values);
        const dup = all.filter((v, i) => all.indexOf(v) !== i);
        lines.push(
          `${say(FIELD_LABEL[key], l.lang)}: ${f.items.length} ${say(["items", "ធាតុ"], l.lang)} -> ${f.values.length} ${say(["distinct values", "តម្លៃខុសគ្នា"], l.lang)}`,
          `  ${f.items.map((i) => `${i.text} (${i.values.length})`).join("  ")}`,
        );
        if (dup.length)
          lines.push(`  ${say(["Overlapping or repeated values", "តម្លៃត្រួតគ្នា ឬស្ទួន"], l.lang)}: ${[...new Set(dup)].join(", ")}`);
        lines.push(`  ${say(["Sorted set", "សំណុំតម្រៀប"], l.lang)}: ${f.values.join(",")}`);
      }
      if (lines.length === 3) lines.push(say(["No field contains a list.", "គ្មានវាលណាមានបញ្ជីទេ។"], l.lang));
      return out(lines.join("\n"), "cron-lists.txt");
    },
  }),
  "cron-macro-inspector": mk({
    kh: "កម្មវិធីពិនិត្យ macro cron",
    ov: T(
      "Expands a macro such as @daily or @weekly to its fields, shows the macro for an expression when one exists, and lists which dialects accept each macro.",
      "ពង្រីក macro ដូចជា @daily ឬ @weekly ទៅជាវាល បង្ហាញ macro សម្រាប់កន្សោមពេលមាន និងរាយគ្រាមភាសាដែលទទួលយក macro នីមួយៗ។",
    ),
    use: T(
      "Use it to check what @weekly really means (Sunday 00:00) before you rely on it.",
      "ប្រើដើម្បីពិនិត្យថា @weekly មានន័យអ្វីពិតប្រាកដ (អាទិត្យ 00:00) មុនពេលពឹងផ្អែក។",
    ),
    lim: T(
      "Macro expansions follow crontab(5). @reboot runs at daemon start and has no calendar time; macros are not accepted by every dialect (GitHub Actions and EventBridge reject them).",
      "ការពង្រីក macro តាម crontab(5)។ @reboot ដំណើរការពេល daemon ចាប់ផ្តើម ហើយគ្មានម៉ោងប្រតិទិន ហើយគ្រាមភាសាមិនទាំងអស់ទទួល macro ទេ (GitHub Actions និង EventBridge បដិសេធ)។",
    ),
    opts: [
      exprOpt("A macro such as @daily, or any expression to find its macro.", "macro ដូចជា @daily ឬកន្សោមណាមួយដើម្បីរក macro របស់វា។"),
      langOpt,
    ],
    s: [{ input: "@weekly" }, { input: "0 0 1 * *" }],
    rel: ["cron-macro-to-expression-converter", "cron-expression-to-macro-converter", "cron-macro-reference", "cron-expression-explainer"],
    refs: ["man-crontab-5", "k8s-cronjob"],
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const line = exprLines(text)[0] ?? "";
      const lines: string[] = [];
      const lower = line.toLowerCase();
      if (lower.startsWith("@")) {
        if (lower === "@reboot")
          lines.push(
            "@reboot: " +
              say(
                ["runs once when the cron daemon starts; no calendar schedule.", "ដំណើរការម្តងពេល cron daemon ចាប់ផ្តើម គ្មានកាលវិភាគប្រតិទិនទេ។"],
                lang,
              ),
          );
        else if (MACRO_EXPANSION[lower]) {
          const c = parseCron(lower, "unix").cron!;
          lines.push(
            `${lower} = ${MACRO_EXPANSION[lower]}`,
            `  ${explainText(c, lang)}`,
            `  ${say(["Supported in", "គាំទ្រក្នុង"], lang)}: ${DIALECT_IDS.filter((id) => DIALECTS[id].macros.includes(lower))
              .map((id) => DIALECT_NAMES[id][0])
              .join(", ")}`,
          );
        } else lines.push(say([`"${line}" is not a known macro.`, `"${line}" មិនមែនជា macro ដែលស្គាល់ទេ។`], lang));
      } else {
        const l = loadCron(o, text, "unix");
        const m = macroFor(l.c);
        lines.push(m ? `${l.expr} = ${m}` : say(["This expression has no macro equivalent.", "កន្សោមនេះគ្មាន macro ស្មើគ្នាទេ។"], lang));
      }
      lines.push("", say(["All macros", "macro ទាំងអស់"], lang) + ":");
      for (const [k, v] of Object.entries(MACRO_EXPANSION)) lines.push(`  ${k.padEnd(10)} ${v}`);
      lines.push("  @reboot    (daemon start)");
      return out(lines.join("\n"), "cron-macros.txt");
    },
  }),
  "cron-expression-breakdown": mk({
    kh: "កម្មវិធីបំបែកកន្សោម cron",
    ov: T(
      "Draws a cron expression with a line under each field showing its name, allowed range and meaning, like the diagram in the crontab manual.",
      "គូរកន្សោម cron ជាមួយបន្ទាត់ក្រោមវាលនីមួយៗបង្ហាញឈ្មោះ ជួរដែលអនុញ្ញាត និងអត្ថន័យ ដូចដ្យាក្រាមក្នុងសៀវភៅណែនាំ crontab។",
    ),
    use: T(
      "Use it in documentation, code comments and training to show what each part of a schedule does.",
      "ប្រើក្នុងឯកសារ មតិយោបល់កូដ និងការបណ្តុះបណ្តាលដើម្បីបង្ហាញថាផ្នែកនីមួយៗនៃកាលវិភាគធ្វើអ្វី។",
    ),
    lim: L_PARSE,
    opts: base(),
    s: [E("*/15 9-17 * * 1-5"), E("0 0 12 L * ?", { dialect: "quartz" })],
    rel: ["cron-field-inspector", "cron-expression-decoder", "cron-expression-explainer", "crontab-comment-generator"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const keys = keysOf(l.c);
      const toks = keys.map((k) => l.c.fields[k].text);
      const lines = [toks.join(" ")];
      const cols: number[] = [];
      let pos = 0;
      for (const t of toks) {
        cols.push(pos);
        pos += t.length + 1;
      }
      keys.forEach((k, i) => {
        const prefix = cols.slice(0, i).map((c) => `${" ".repeat(Math.max(0, c - 0))}`);
        void prefix;
        const bars = cols.slice(0, i).reduce((s, c) => s.padEnd(c, " ") + "|", "");
        lines.push(`${bars.padEnd(cols[i], " ")}+-- ${say(FIELD_LABEL[k], l.lang)}: ${say(explainField(l.c, k), l.lang)}`);
      });
      lines.push("", say(explainTextPair(l.c), l.lang));
      return out(lines.join("\n"), "cron-breakdown.txt");
    },
  }),
  "cron-expression-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀបកន្សោម cron",
    ov: T(
      "Compares two cron expressions field by field and by their real run times, and says whether they are the same schedule.",
      "ប្រៀបធៀបកន្សោម cron ពីរតាមវាល និងតាមម៉ោងដំណើរការពិត ហើយប្រាប់ថាវាជាកាលវិភាគដូចគ្នាឬអត់។",
    ),
    use: T(
      "Use it to check that a rewritten or converted expression still means the same, for example 0 0 * * 0 and @weekly.",
      "ប្រើដើម្បីពិនិត្យថាកន្សោមដែលសរសេរឡើងវិញ ឬបម្លែងនៅតែមានន័យដូចគ្នា ឧទាហរណ៍ 0 0 * * 0 និង @weekly។",
    ),
    lim: T(
      `${L_PARSE[0]} Equality is judged on the next 400 runs in the chosen zone, which is exact for normal schedules but cannot see a difference that starts only after those runs.`,
      `${L_PARSE[1]} ភាពស្មើគ្នាវិនិច្ឆ័យលើ 400 ការដំណើរការបន្ទាប់ក្នុងតំបន់ដែលបានជ្រើស ដែលត្រឹមត្រូវសម្រាប់កាលវិភាគធម្មតា ប៉ុន្តែមើលមិនឃើញភាពខុសគ្នាដែលចាប់ផ្តើមក្រោយការដំណើរការទាំងនោះ។`,
    ),
    opts: [exprOpt("Two expressions, one per line.", "កន្សោមពីរ មួយក្នុងមួយបន្ទាត់។"), dialectOpt(), tzOpt(), fromOpt, langOpt],
    s: [
      { input: "0 0 * * 0\n@weekly", from: FROM },
      { input: "0 9 * * 1-5\n0 0 9 ? * MON-FRI", from: FROM },
    ],
    rel: [
      "cron-schedule-comparison",
      "cron-duplicate-schedule-detector",
      "cron-expression-compatibility-checker",
      "cron-overlapping-schedule-detector",
    ],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const lines = exprLines(text);
      if (lines.length < 2)
        return out(say(["Enter two expressions, one per line.", "សូមបញ្ចូលកន្សោមពីរ មួយក្នុងមួយបន្ទាត់។"], lang), "cron-compare.txt");
      const dialect = o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto");
      const ps = [lines[0], lines[1]].map((x) => parseLine(x, dialect));
      for (const p of ps)
        if (!p.pr.ok)
          return out(
            `${p.expr}\n${errorsOf(p.pr)
              .map((i) => issueText(i, lang))
              .join("\n")}`,
            "cron-compare.txt",
          );
      const [a, b] = ps.map((p) => p.pr.cron!);
      const { zone, name } = readZone(o, a.tz);
      const from = readWhen(o, "from", zone, now());
      const out2: string[] = [
        `A: ${ps[0].expr}  (${DIALECT_NAMES[a.dialect][0]})`,
        `   ${explainText(a, lang)}`,
        `B: ${ps[1].expr}  (${DIALECT_NAMES[b.dialect][0]})`,
        `   ${explainText(b, lang)}`,
        "",
      ];
      const ka = keysOf(a);
      for (const key of ["second", "minute", "hour", "dom", "month", "dow", "year"] as const) {
        if (!ka.includes(key) && !keysOf(b).includes(key)) continue;
        const same =
          a.fields[key].values.join(",") === b.fields[key].values.join(",") &&
          JSON.stringify(a.domX) === JSON.stringify(b.domX) &&
          JSON.stringify(a.dowX) === JSON.stringify(b.dowX);
        out2.push(`${same ? "=" : "!"} ${say(FIELD_LABEL[key], lang)}: A ${a.fields[key].text}  |  B ${b.fields[key].text}`);
      }
      const eq = sameSchedule(a, b, zone, from);
      out2.push(
        "",
        say(
          eq
            ? [`Same schedule: the next 400 runs are identical (${name}).`, `កាលវិភាគដូចគ្នា៖ 400 ការដំណើរការបន្ទាប់ដូចគ្នាទាំងអស់ (${name})។`]
            : [`Different schedules (${name}). First runs:`, `កាលវិភាគខុសគ្នា (${name})។ ការដំណើរការដំបូង៖`],
          lang,
        ),
      );
      if (!eq) {
        out2.push("A:", runList(nextRuns(a, from, 3, { zone }), lang, false), "B:", runList(nextRuns(b, from, 3, { zone }), lang, false));
      }
      return out(out2.join("\n"), "cron-compare.txt", { equal: eq });
    },
  }),
  "bulk-cron-expression-explainer": mk({
    kh: "កម្មវិធីពន្យល់កន្សោម cron ជាបណ្តុំ",
    ov: T(
      "Explains many cron expressions at once, one per line, with the dialect found and the plain-language meaning, and marks the invalid lines.",
      "ពន្យល់កន្សោម cron ច្រើនក្នុងពេលតែមួយ មួយក្នុងមួយបន្ទាត់ ជាមួយគ្រាមភាសាដែលរកឃើញ និងអត្ថន័យជាភាសាមនុស្ស ហើយសម្គាល់បន្ទាត់មិនត្រឹមត្រូវ។",
    ),
    use: T(
      "Use it to review a whole crontab or a list of schedules from a config repository.",
      "ប្រើដើម្បីពិនិត្យ crontab ទាំងមូល ឬបញ្ជីកាលវិភាគពី repository កំណត់រចនាសម្ព័ន្ធ។",
    ),
    lim: T(
      `${L_PARSE[0]} Pasted crontab lines are accepted (the command is shown but not run). At most 20,000 expressions per run.`,
      `${L_PARSE[1]} អាចបិទភ្ជាប់បន្ទាត់ crontab (ពាក្យបញ្ជាត្រូវបង្ហាញ ប៉ុន្តែមិនដំណើរការ)។ អតិបរមា 20,000 កន្សោមក្នុងមួយដង។`,
    ),
    opts: [linesOpt(), dialectOpt(), seedOpt, langOpt],
    s: [
      { input: "*/5 * * * *\n0 9 * * 1-5 /usr/bin/report\n@daily\n61 * * * *" },
      { input: "0 0 12 * * ?\n0 15 10 ? * 6#3\ncron(0 8 1 * ? *)\nrate(5 minutes)", dialect: "auto" },
    ],
    rel: ["cron-expression-explainer", "bulk-cron-expression-validator", "bulk-cron-dialect-converter", "cron-to-human-readable-text"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const dialect = o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto");
      const rows = exprLines(text).map((line) => {
        const p = parseLine(line, dialect, o.str("seed", "my-job") ?? "my-job");
        if (!p.pr.ok) return `${line}\n   ERROR: ${errorsOf(p.pr)[0] ? say(errorsOf(p.pr)[0].msg, lang) : "invalid"}`;
        if (p.pr.kind === "rate")
          return `${p.expr}\n   [EventBridge] ${say(["fixed rate, counted from rule creation", "អត្រាថេរ រាប់ពីពេលបង្កើតច្បាប់"], lang)}`;
        if (p.pr.kind === "at") return `${p.expr}\n   [EventBridge] ${say(["runs once at that time", "ដំណើរការម្តងនៅម៉ោងនោះ"], lang)}`;
        if (p.pr.kind === "reboot")
          return `${p.expr}\n   [${DIALECT_NAMES[p.pr.dialect][0]}] ${say(["runs when the daemon starts", "ដំណើរការពេល daemon ចាប់ផ្តើម"], lang)}`;
        return `${p.expr}${p.command ? `   # ${p.command}` : ""}\n   [${DIALECT_NAMES[p.pr.dialect][0]}] ${explainText(p.pr.cron!, lang)}`;
      });
      return out(rows.join("\n"), "cron-bulk-explained.txt", { expressions: rows.length });
    },
  }),
};

function explainTextPair(c: Cron): [string, string] {
  return [explainText(c, "en"), explainText(c, "kh")];
}

function rangeInspector(
  kind: "range" | "step",
  kh: string,
  what: string,
  kinds: string[],
  samples: [string, string],
  rel: string[],
): CronTool {
  return mk({
    kh,
    ov: T(
      `Finds every ${what} in an expression and shows the values each one selects, with warnings for ${kind === "range" ? "ranges that wrap around or select a single value" : "steps that do not divide the field size, so the gap changes when the pattern restarts"}.`,
      `រកគ្រប់ ${what} ក្នុងកន្សោម ហើយបង្ហាញតម្លៃដែលនីមួយៗជ្រើស ជាមួយការព្រមានអំពី${kind === "range" ? "ជួរដែលវិលជុំ ឬជ្រើសតម្លៃតែមួយ" : "ជំហានដែលមិនចែកទំហំវាលដាច់ ដូច្នេះចន្លោះប្តូរពេលលំនាំចាប់ផ្តើមឡើងវិញ"}។`,
    ),
    use: T(
      kind === "range"
        ? "Use it to check that a range such as 9-17 includes the hours you expect (17 means 17:00 to 17:59)."
        : "Use it to see that */7 minutes gives 0, 7, 14 ... 56 and then a 4-minute gap at the next hour.",
      kind === "range"
        ? "ប្រើដើម្បីពិនិត្យថាជួរដូចជា 9-17 រួមម៉ោងដែលអ្នករំពឹង (17 មានន័យថា 17:00 ដល់ 17:59)។"
        : "ប្រើដើម្បីមើលថា */7 នាទីផ្តល់ 0, 7, 14 ... 56 ហើយបន្ទាប់មកចន្លោះ 4 នាទីនៅម៉ោងបន្ទាប់។",
    ),
    lim: L_PARSE,
    opts: base(),
    s: [E(samples[0]), E(samples[1])],
    rel,
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const lines = [...head(l), ""];
      let n = 0;
      for (const key of keysOf(l.c))
        for (const it of l.c.fields[key].items)
          if (kinds.includes(it.kind)) {
            n += 1;
            lines.push(
              `${say(FIELD_LABEL[key], l.lang)}: ${it.text}  - ${say(explainItem(key, it), l.lang)}`,
              `   ${say(["values", "តម្លៃ"], l.lang)} (${it.values.length}): ${it.values.slice(0, 60).join(", ")}${it.values.length > 60 ? " ..." : ""}`,
            );
            const size = key === "minute" || key === "second" ? 60 : key === "hour" ? 24 : 0;
            if (kind === "step" && it.step && size && size % it.step !== 0 && it.step > 1)
              lines.push(
                `   ${say([`Note: ${it.step} does not divide ${size}; the last gap before the pattern restarts is shorter.`, `ចំណាំ៖ ${it.step} មិនចែក ${size} ដាច់ ដូច្នេះចន្លោះចុងក្រោយមុនលំនាំចាប់ផ្តើមឡើងវិញខ្លីជាង។`], l.lang)}`,
              );
            if (kind === "range" && it.from !== undefined && it.to !== undefined && it.from > it.to)
              lines.push(
                `   ${say(["Note: the range wraps around the end of the field (Quartz only).", "ចំណាំ៖ ជួរវិលជុំលើសចុងវាល (Quartz ប៉ុណ្ណោះ)។"], l.lang)}`,
              );
          }
      if (!n) lines.push(say([`No ${what} found in this expression.`, `រកមិនឃើញ ${what} ក្នុងកន្សោមនេះទេ។`], l.lang));
      return out(lines.join("\n"), `cron-${kind}s.txt`, { found: n });
    },
  });
}
