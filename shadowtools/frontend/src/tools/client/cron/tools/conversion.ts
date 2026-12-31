/* Cron conversion tools (part 1): between Unix, Quartz and Spring, 5/6/7 fields, macros and the platform dialects. Part 2: conversion-more.ts. */
import { FROM } from "../core/a-kit";
import { DIALECT_NAMES, MACRO_EXPANSION } from "../core/cron-dialects";
import { parseCron } from "../core/cron-parse";
import { convertCron } from "../core/cron-format";
import { exprLines, langOf, linesOpt, say, stop, strOpt, tzOpt } from "../core/cron-common";
import { out, type CronOption, type CronTool } from "../core/spec";
import { conversionMoreTools } from "./conversion-more";
import { conv } from "./conversion-util";

const secOpt: CronOption = strOpt(
  "seconds",
  "0",
  "Value of the new seconds field: 0-59, a list, a range or a step (*/10). A value other than 0 changes the schedule and is reported as changed.",
  "តម្លៃនៃវាលវិនាទីថ្មី៖ 0-59 បញ្ជី ជួរ ឬជំហាន (*/10)។ តម្លៃក្រៅពី 0 ប្តូរកាលវិភាគ ហើយត្រូវបានរាយការណ៍ថាប្តូរ។",
);
const yearOpt: CronOption = strOpt(
  "year",
  "*",
  "Year field to add: * for every year, a year, a list or a range such as 2026-2028.",
  "វាលឆ្នាំដែលត្រូវបន្ថែម៖ * សម្រាប់រាល់ឆ្នាំ ឆ្នាំ បញ្ជី ឬជួរដូចជា 2026-2028។",
);
const dropOpt: CronOption = {
  name: "dropYear",
  type: "boolean",
  default: false,
  desc: [
    "Allow dropping a restricted year field (the schedule then runs every year).",
    "អនុញ្ញាតឱ្យលុបវាលឆ្នាំដែលមានកំណត់ (កាលវិភាគនឹងដំណើរការរាល់ឆ្នាំ)។",
  ],
};

export const conversionTools: Record<string, CronTool> = {
  "unix-cron-to-quartz-cron": conv(
    "កម្មវិធីបម្លែង cron Unix ទៅ Quartz",
    [
      "Converts a Unix 5-field expression to Quartz: adds the seconds field, puts ? in one day field, renumbers weekdays (Quartz counts Sunday as 1) and splits the Unix 'either day' rule into two expressions.",
      "បម្លែងកន្សោម Unix 5 វាលទៅ Quartz៖ បន្ថែមវាលវិនាទី ដាក់ ? ក្នុងវាលថ្ងៃមួយ ដាក់លេខថ្ងៃក្នុងសប្តាហ៍ឡើងវិញ (Quartz រាប់អាទិត្យជា 1) និងបំបែកច្បាប់ 'ថ្ងៃណាមួយ' របស់ Unix ទៅជាពីរកន្សោម។",
    ],
    [
      "Use it to move a crontab job to a Quartz, Spring Batch or Java scheduler.",
      "ប្រើដើម្បីផ្លាស់ប្តូរការងារ crontab ទៅ Quartz Spring Batch ឬ scheduler Java។",
    ],
    "unix",
    "quartz",
    ["quartz-cron-to-unix-cron", "unix-cron-to-spring-cron", "cron-expression-compatibility-checker", "quartz-cron-validator"],
    ["0 9 * * 1-5", "0 0 13 * 5"],
  ),
  "quartz-cron-to-unix-cron": conv(
    "កម្មវិធីបម្លែង cron Quartz ទៅ Unix",
    [
      "Converts a Quartz expression to Unix 5 fields. It refuses when seconds, years, L, W or # would be lost, instead of writing a different schedule.",
      "បម្លែងកន្សោម Quartz ទៅ Unix 5 វាល។ វាបដិសេធពេលវិនាទី ឆ្នាំ L W ឬ # នឹងបាត់ ជំនួសការសរសេរកាលវិភាគខុសគ្នា។",
    ],
    ["Use it to move a schedule from a Java scheduler to a crontab.", "ប្រើដើម្បីផ្លាស់ប្តូរកាលវិភាគពី scheduler Java ទៅ crontab។"],
    "quartz",
    "unix",
    ["unix-cron-to-quartz-cron", "spring-cron-to-unix-cron", "cron-expression-compatibility-checker", "cron-to-human-readable-text"],
    ["0 0 9 ? * MON-FRI", "0 0 12 L * ?"],
  ),
  "unix-cron-to-spring-cron": conv(
    "កម្មវិធីបម្លែង cron Unix ទៅ Spring",
    [
      "Converts a Unix 5-field expression to Spring's 6 fields by adding the seconds field; Spring also accepts weekday names and 0 or 7 for Sunday.",
      "បម្លែងកន្សោម Unix 5 វាលទៅ 6 វាលរបស់ Spring ដោយបន្ថែមវាលវិនាទី Spring ក៏ទទួលឈ្មោះថ្ងៃ និង 0 ឬ 7 សម្រាប់អាទិត្យ។",
    ],
    ["Use it for @Scheduled(cron = ...) in Spring Boot.", "ប្រើសម្រាប់ @Scheduled(cron = ...) ក្នុង Spring Boot។"],
    "unix",
    "spring",
    ["spring-cron-to-unix-cron", "unix-cron-to-quartz-cron", "spring-boot-cron-generator", "spring-cron-validator"],
    ["*/15 9-17 * * mon-fri", "0 0 1 * *"],
  ),
  "spring-cron-to-unix-cron": conv(
    "កម្មវិធីបម្លែង cron Spring ទៅ Unix",
    [
      "Converts a Spring 6-field expression to Unix 5 fields. It refuses when the seconds are not 0 or the day rule would change.",
      "បម្លែងកន្សោម Spring 6 វាលទៅ Unix 5 វាល។ វាបដិសេធពេលវិនាទីមិនមែន 0 ឬច្បាប់ថ្ងៃនឹងប្តូរ។",
    ],
    ["Use it to run a Spring schedule from a plain crontab.", "ប្រើដើម្បីដំណើរការកាលវិភាគ Spring ពី crontab ធម្មតា។"],
    "spring",
    "unix",
    ["unix-cron-to-spring-cron", "quartz-cron-to-unix-cron", "spring-cron-validator", "cron-to-human-readable-text"],
    ["0 30 8 * * MON-FRI", "*/10 * * * * *"],
  ),
  "quartz-cron-to-spring-cron": conv(
    "កម្មវិធីបម្លែង cron Quartz ទៅ Spring",
    [
      "Converts a Quartz expression to Spring: ? becomes *, weekdays are renumbered, L, W and # are kept where Spring supports them, and a year field is refused.",
      "បម្លែងកន្សោម Quartz ទៅ Spring៖ ? ក្លាយជា * ដាក់លេខថ្ងៃក្នុងសប្តាហ៍ឡើងវិញ L W និង # ត្រូវបានរក្សាទុកពេល Spring គាំទ្រ ហើយវាលឆ្នាំត្រូវបដិសេធ។",
    ],
    ["Use it when a Quartz job moves into a Spring @Scheduled method.", "ប្រើពេលការងារ Quartz ផ្លាស់ទៅ method @Scheduled របស់ Spring។"],
    "quartz",
    "spring",
    ["spring-cron-to-quartz-cron", "quartz-cron-validator", "spring-cron-validator", "quartz-cron-to-unix-cron"],
    ["0 0 9 ? * MON-FRI", "0 15 10 ? * 6#3"],
  ),
  "spring-cron-to-quartz-cron": conv(
    "កម្មវិធីបម្លែង cron Spring ទៅ Quartz",
    [
      "Converts a Spring expression to Quartz: adds the ? rule, renumbers weekdays (Sunday is 1 in Quartz) and refuses when both day fields are restricted, because Spring needs both to match and Quartz cannot say that.",
      "បម្លែងកន្សោម Spring ទៅ Quartz៖ បន្ថែមច្បាប់ ? ដាក់លេខថ្ងៃក្នុងសប្តាហ៍ឡើងវិញ (អាទិត្យជា 1 ក្នុង Quartz) ហើយបដិសេធពេលវាលថ្ងៃទាំងពីរមានកំណត់ ព្រោះ Spring ត្រូវការទាំងពីរត្រូវគ្នា ហើយ Quartz មិនអាចនិយាយបាន។",
    ],
    ["Use it when a Spring job moves to a Quartz scheduler.", "ប្រើពេលការងារ Spring ផ្លាស់ទៅ scheduler Quartz។"],
    "spring",
    "quartz",
    ["quartz-cron-to-spring-cron", "spring-cron-validator", "quartz-cron-validator", "spring-cron-to-unix-cron"],
    ["0 0 9 * * MON-FRI", "0 0 9 1 * *"],
  ),
  "5-field-to-6-field-cron-converter": conv(
    "កម្មវិធីបម្លែង cron 5 វាលទៅ 6 វាល",
    [
      "Adds a seconds field to a 5-field expression (default 0), so the schedule keeps its meaning in a 6-field scheduler.",
      "បន្ថែមវាលវិនាទីទៅកន្សោម 5 វាល (លំនាំដើម 0) ដូច្នេះកាលវិភាគរក្សាន័យក្នុង scheduler 6 វាល។",
    ],
    [
      "Use it for Spring, Azure Functions and any scheduler with a seconds field.",
      "ប្រើសម្រាប់ Spring, Azure Functions និង scheduler ណាដែលមានវាលវិនាទី។",
    ],
    "unix",
    "cron6",
    ["6-field-to-5-field-cron-converter", "6-field-to-7-field-cron-converter", "unix-cron-to-spring-cron", "6-field-cron-generator"],
    ["30 8 * * 1-5", "0 0 * * *"],
    {
      post: (o, c, conv0) => {
        const s = (o.str("seconds", "0") ?? "0").trim() || "0";
        const r = parseCron(`${s} ${conv0.expressions[0].replace(/^0 /, "")}`, "cron6");
        if (!r.ok)
          return {
            expressions: [],
            cannot: r.issues.find((i) => i.severity === "error")?.msg ?? ["Invalid seconds value.", "តម្លៃវិនាទីមិនត្រឹមត្រូវ។"],
          };
        void c;
        return {
          expressions: [`${s} ${conv0.expressions[0].replace(/^0 /, "")}`],
          notes:
            s === "0"
              ? []
              : [
                  {
                    kind: "changed",
                    msg: [
                      `The seconds field is ${s}, not 0: the schedule now fires on those seconds of the minute.`,
                      `វាលវិនាទីគឺ ${s} មិនមែន 0 ទេ៖ កាលវិភាគឥឡូវដំណើរការលើវិនាទីទាំងនោះក្នុងនាទី។`,
                    ],
                  },
                ],
        };
      },
    },
    [secOpt],
    [{}, { seconds: "*/15" }],
  ),
  "6-field-to-5-field-cron-converter": conv(
    "កម្មវិធីបម្លែង cron 6 វាលទៅ 5 វាល",
    [
      "Removes the seconds field of a 6-field expression. It converts only when the seconds are exactly 0, otherwise it says 'cannot convert' because 5-field cron cannot run on seconds.",
      "លុបវាលវិនាទីនៃកន្សោម 6 វាល។ វាបម្លែងតែពេលវិនាទីគឺ 0 ពិតប្រាកដ បើមិនដូច្នោះទេវានិយាយថា 'មិនអាចបម្លែង' ព្រោះ cron 5 វាលមិនអាចដំណើរការលើវិនាទី។",
    ],
    ["Use it to move a Spring or NCRONTAB schedule to a plain crontab.", "ប្រើដើម្បីផ្លាស់ប្តូរកាលវិភាគ Spring ឬ NCRONTAB ទៅ crontab ធម្មតា។"],
    "cron6",
    "unix",
    [
      "5-field-to-6-field-cron-converter",
      "7-field-to-6-field-cron-converter",
      "spring-cron-to-unix-cron",
      "standard-5-field-cron-generator",
    ],
    ["0 30 8 * * 1-5", "*/10 * * * * *"],
  ),
  "6-field-to-7-field-cron-converter": conv(
    "កម្មវិធីបម្លែង cron 6 វាលទៅ 7 វាល",
    [
      "Adds the optional year field of Quartz to a 6-field expression (default * for every year, or a year range you give).",
      "បន្ថែមវាលឆ្នាំស្រេចចិត្តរបស់ Quartz ទៅកន្សោម 6 វាល (លំនាំដើម * សម្រាប់រាល់ឆ្នាំ ឬជួរឆ្នាំដែលអ្នកផ្តល់)។",
    ],
    ["Use it to limit a Quartz schedule to certain years.", "ប្រើដើម្បីកំណត់កាលវិភាគ Quartz ត្រឹមឆ្នាំមួយចំនួន។"],
    "quartz",
    "quartz",
    ["7-field-to-6-field-cron-converter", "7-field-cron-generator", "cron-year-field-parser", "quartz-cron-validator"],
    ["0 0 12 ? * MON", "0 30 8 1 * ?"],
    {
      post: (o, c, conv0) => {
        const y = (o.str("year", "*") ?? "*").trim() || "*";
        const base = conv0.expressions[0].split(" ").slice(0, 6).join(" ");
        const e = `${base} ${y}`;
        const r = parseCron(e, "quartz");
        if (!r.ok)
          return { expressions: [], cannot: r.issues.find((i) => i.severity === "error")?.msg ?? ["Invalid year.", "ឆ្នាំមិនត្រឹមត្រូវ។"] };
        void c;
        return {
          expressions: [e],
          notes:
            y === "*"
              ? [{ kind: "info", msg: ["Year * means every year: the schedule is unchanged.", "ឆ្នាំ * មានន័យថារាល់ឆ្នាំ៖ កាលវិភាគមិនប្តូរ។"] }]
              : [{ kind: "changed", msg: [`The schedule is now limited to year ${y}.`, `កាលវិភាគត្រូវបានកំណត់ត្រឹមឆ្នាំ ${y}។`] }],
        };
      },
    },
    [yearOpt],
    [{}, { year: "2026-2028" }],
  ),
  "7-field-to-6-field-cron-converter": conv(
    "កម្មវិធីបម្លែង cron 7 វាលទៅ 6 វាល",
    [
      "Removes the year field of a 7-field Quartz expression. If the year is restricted it refuses, unless you allow dropping it (then the schedule runs every year).",
      "លុបវាលឆ្នាំនៃកន្សោម Quartz 7 វាល។ បើឆ្នាំមានកំណត់ វាបដិសេធ លុះត្រាតែអ្នកអនុញ្ញាតឱ្យលុប (បន្ទាប់មកកាលវិភាគដំណើរការរាល់ឆ្នាំ)។",
    ],
    [
      "Use it to move a Quartz schedule to Spring or any 6-field scheduler.",
      "ប្រើដើម្បីផ្លាស់ប្តូរកាលវិភាគ Quartz ទៅ Spring ឬ scheduler 6 វាលណាមួយ។",
    ],
    "quartz",
    "quartz",
    ["6-field-to-7-field-cron-converter", "quartz-cron-to-spring-cron", "6-field-to-5-field-cron-converter", "quartz-cron-validator"],
    ["0 0 12 ? * MON *", "0 0 12 1 1 ? 2030"],
    {
      post: (o, c, conv0) => {
        const parts = conv0.expressions[0].split(" ");
        const restricted = c.hasYear && !c.fields.year.star;
        if (restricted && !o.bool("dropYear", false))
          return {
            expressions: [],
            cannot: [
              "The year field is restricted; dropping it would make the schedule run every year. Turn on 'dropYear' only if that is what you want.",
              "វាលឆ្នាំមានកំណត់ ការលុបវានឹងធ្វើឱ្យកាលវិភាគដំណើរការរាល់ឆ្នាំ។ បើកជម្រើស 'dropYear' តែបើនោះជាអ្វីដែលអ្នកចង់។",
            ],
          };
        return {
          expressions: [parts.slice(0, 6).join(" ")],
          notes: restricted ? [{ kind: "lost", msg: ["The year restriction was dropped.", "ការកំណត់ឆ្នាំត្រូវបានលុបចោល។"] }] : [],
        };
      },
    },
    [dropOpt],
    [{}, { dropYear: true }],
  ),
  ...conversionMoreTools,
};
void stop;
void exprLines;
void linesOpt;
void tzOpt;
void out;
void say;
void langOf;
void FROM;
void DIALECT_NAMES;
void MACRO_EXPANSION;
void convertCron;
