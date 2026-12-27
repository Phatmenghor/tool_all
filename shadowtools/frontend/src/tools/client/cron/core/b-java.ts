/* Java/Kotlin code generator helpers: identifier checks, string literals and the shared options of the Spring and Quartz tools. */
import { bo, line, lim, nu, se, tx, type Opts } from "./b-kit";
import { validZone } from "./b-oncalendar";
import { fail } from "./errors";

export const JAVA_LIM = lim(
  "Generates source text for Spring Framework 6 / Spring Boot 3 (jakarta namespace) and Quartz 2.3. Spring cron has six fields (seconds first) and supports L, W and # from Spring 5.3; Quartz cron has six or seven fields with ? for one of the day fields. The code is not compiled here; check it in your build.",
  "បង្កើតអត្ថបទប្រភពសម្រាប់ Spring Framework 6 / Spring Boot 3 (namespace jakarta) និង Quartz 2.3។ cron របស់ Spring មាន 6 វាល (វិនាទីមុន) ហើយគាំទ្រ L, W និង # ពី Spring 5.3 cron របស់ Quartz មាន 6 ឬ 7 វាល ជាមួយ ? សម្រាប់វាលថ្ងៃមួយ។ កូដមិនត្រូវបាន compile នៅទីនេះទេ សូមពិនិត្យក្នុងការ build របស់អ្នក។",
);

export const JREFS_SPRING = ["spring-scheduling", "spring-cronexpression"];
export const JREFS_QUARTZ = ["quartz-crontrigger"];

export function javaId(o: Opts, key: string, def: string): string {
  const v = line(o, key, def, true);
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(v) || JAVA_RESERVED.has(v)) fail("bBadName", { name: key });
  return v;
}
export function javaPackage(o: Opts, key = "package", def = "com.example.jobs"): string {
  const v = line(o, key, def);
  if (v === "") return "";
  if (!/^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*){0,8}$/.test(v) || v.split(".").some((p) => JAVA_RESERVED.has(p)))
    fail("bBadName", { name: key });
  return v;
}
const JAVA_RESERVED = new Set([
  "abstract",
  "class",
  "default",
  "enum",
  "extends",
  "final",
  "import",
  "interface",
  "new",
  "package",
  "private",
  "public",
  "return",
  "static",
  "void",
  "int",
  "long",
  "if",
  "else",
  "for",
  "while",
  "do",
  "this",
  "super",
  "try",
  "catch",
  "throw",
  "throws",
  "switch",
  "case",
  "break",
  "continue",
  "null",
  "true",
  "false",
  "goto",
  "const",
]);

/** A Java/Kotlin double-quoted string literal. `$` is escaped for Kotlin when `kotlin` is true. */
export function jstr(s: string, kotlin = false): string {
  const e = JSON.stringify(s)
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return kotlin ? e.replace(/\$/g, "\\$") : e;
}

export const pkgLine = (p: string): string => (p ? `package ${p};\n\n` : "");

export const J = {
  pkg: tx("package", "com.example.jobs", "Java package of the generated class.", "កញ្ចប់ Java នៃ class ដែលបានបង្កើត។"),
  cls: tx("className", "NightlyJob", "Class name.", "ឈ្មោះ class។"),
  method: tx("methodName", "run", "Method name.", "ឈ្មោះ method។"),
  zone: tx(
    "zone",
    "UTC",
    "IANA time zone for the schedule (empty = the server's default zone, which is risky).",
    "ល្វែងម៉ោង IANA សម្រាប់កាលវិភាគ (ទទេ = ល្វែងម៉ោងលំនាំដើមរបស់ម៉ាស៊ីន ដែលមានហានិភ័យ)។",
  ),
  interval: nu("intervalMs", 60_000, 1, 31_536_000_000, "Interval in milliseconds.", "ចន្លោះជាមីលីវិនាទី។"),
  initial: nu("initialDelayMs", 0, 0, 31_536_000_000, "Initial delay in milliseconds.", "ការពន្យារដំបូងជាមីលីវិនាទី។"),
  kind: se("kind", ["cron", "fixedRate", "fixedDelay"], "cron", "How the task is triggered.", "របៀបដែលកិច្ចការត្រូវបានកេះ។"),
  property: bo(
    "property",
    false,
    "Read the schedule from a property (${app.job.cron}) so it can change without a rebuild.",
    "អានកាលវិភាគពី property (${app.job.cron}) ដើម្បីអាចប្តូរដោយមិនបាច់ rebuild។",
  ),
};

export function zoneOf(o: Opts, key = "zone"): string {
  const z = line(o, key, "UTC");
  if (z !== "" && !validZone(z)) fail("bBadZone", { value: z.slice(0, 40) });
  return z;
}
