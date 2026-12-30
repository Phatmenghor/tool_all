/* Cron dialect table: one entry per scheduler syntax the Cron Tools understand. The parser, the next-run engine, the explainer and the
 * converters read their rules from here, so a dialect difference lives in exactly one place. */
import type { Pair } from "./spec";

export type DialectId = "unix" | "cron6" | "quartz" | "spring" | "k8s" | "github" | "gitlab" | "jenkins" | "eventbridge" | "azure" | "gcp";
export type FieldKey = "second" | "minute" | "hour" | "dom" | "month" | "dow" | "year";

/** What a scheduler does with a local time that does not exist (spring-forward gap) or exists twice (fall-back fold). */
export interface DstPolicy {
  gap: "skip" | "shift" | "after";
  fold: "first" | "both" | "once";
  /** Vixie/cronie: schedules with a wildcard minute or hour run at every existing time and in both folds. */
  wildcardRunsAll?: boolean;
  note: Pair;
}

export interface Dialect {
  id: DialectId;
  label: string;
  /** Accepted field counts (without a leading CRON_TZ). */
  counts: readonly number[];
  /** Field order for each accepted count. */
  order: Readonly<Record<number, readonly FieldKey[]>>;
  /** Day-of-week number base: 0 means 0/7=Sunday, 1 means Quartz numbering 1=Sunday..7=Saturday. */
  dowBase: 0 | 1;
  /** Largest day-of-week number (7 accepts both 0 and 7 as Sunday). */
  dowMax: 6 | 7;
  names: boolean;
  question: boolean;
  special: boolean;
  lastOffset: boolean;
  hash: boolean;
  macros: readonly string[];
  /** How day-of-month and day-of-week combine when both are restricted. */
  rule: "or" | "and";
  /** Quartz style: exactly one of day-of-month and day-of-week must be `?`. */
  mustQuestion: boolean;
  startStep: boolean;
  /** Does `*` followed by a step larger than 1 still count as a wildcard for the OR rule. */
  starStepIsStar: boolean;
  wrapRanges: boolean;
  years: readonly [number, number];
  tz: "none" | "option" | "prefix";
  utcOnly: boolean;
  minIntervalMinutes: number;
  dst: DstPolicy;
  note: Pair;
  refs: readonly string[];
}

const MACROS_VIXIE = ["@reboot", "@yearly", "@annually", "@monthly", "@weekly", "@daily", "@midnight", "@hourly"] as const;
const MACROS_NO_REBOOT = ["@yearly", "@annually", "@monthly", "@weekly", "@daily", "@midnight", "@hourly"] as const;

const VIXIE_DST: DstPolicy = {
  gap: "after",
  fold: "once",
  wildcardRunsAll: true,
  note: [
    "Vixie/cronie: a job with a fixed time that falls in the spring-forward gap runs once right after the jump; a job with a wildcard minute or hour only runs at times that exist. In the fall-back repeat a fixed-time job runs once, a wildcard job runs in both passes. Implementations differ; check your cron version.",
    "Vixie/cronie៖ ការងារដែលមានម៉ោងថេរហើយធ្លាក់ក្នុងចន្លោះរំលងនៃការប្តូរម៉ោងរដូវក្តៅ នឹងដំណើរការម្តងភ្លាមក្រោយការលោត។ ការងារដែលមាន * ក្នុងនាទី ឬម៉ោង ដំណើរការតែនៅពេលដែលមានពិតប្រាកដ។ នៅពេលម៉ោងត្រូវរាប់ម្តងទៀត ការងារម៉ោងថេរដំណើរការម្តង ការងារ * ដំណើរការទាំងពីរដង។ ការអនុវត្តខុសគ្នា ត្រូវពិនិត្យកំណែ cron របស់អ្នក។",
  ],
};
const JAVA_DST: DstPolicy = {
  gap: "shift",
  fold: "first",
  note: [
    "Model of java.time / Calendar behaviour: a local time in the gap is moved forward by the length of the gap; in the repeated hour the earlier occurrence is used. Not guaranteed by the scheduler documentation.",
    "គំរូនៃឥរិយាបថ java.time / Calendar៖ ម៉ោងក្នុងចន្លោះរំលងត្រូវរុញទៅមុខតាមរយៈប្រវែងនៃចន្លោះ ហើយក្នុងម៉ោងដែលរាប់ម្តងទៀតប្រើលើកទីមួយ។ ឯកសាររបស់ scheduler មិនធានាទេ។",
  ],
};
const GO_DST: DstPolicy = {
  gap: "skip",
  fold: "first",
  note: [
    "Model of the Go cron library used by Kubernetes: a run inside the spring-forward gap is skipped and the repeated hour runs once. The documentation does not promise this; it can differ between Kubernetes versions.",
    "គំរូនៃបណ្ណាល័យ cron របស់ Go ដែល Kubernetes ប្រើ៖ ការដំណើរការក្នុងចន្លោះរំលងត្រូវរំលង ហើយម៉ោងដែលរាប់ម្តងទៀតដំណើរការម្តង។ ឯកសារមិនសន្យាទេ ហើយអាចខុសតាមកំណែ Kubernetes។",
  ],
};
const UTC_DST: DstPolicy = {
  gap: "skip",
  fold: "first",
  note: [
    "This scheduler evaluates the expression in UTC, which has no daylight saving time.",
    "scheduler នេះវាយតម្លៃកន្សោមជា UTC ដែលគ្មានការប្តូរម៉ោងរដូវក្តៅ។",
  ],
};

const f = (...k: FieldKey[]): readonly FieldKey[] => k;
const O5 = f("minute", "hour", "dom", "month", "dow");
const O6S = f("second", "minute", "hour", "dom", "month", "dow");
const O7S = f("second", "minute", "hour", "dom", "month", "dow", "year");
const OEB = f("minute", "hour", "dom", "month", "dow", "year");

const base = (d: Partial<Dialect> & Pick<Dialect, "id" | "label" | "counts" | "order" | "note">): Dialect => ({
  dowBase: 0,
  dowMax: 7,
  names: true,
  question: false,
  special: false,
  lastOffset: false,
  hash: false,
  macros: [],
  rule: "or",
  mustQuestion: false,
  startStep: false,
  starStepIsStar: true,
  wrapRanges: false,
  years: [1970, 2199],
  tz: "none",
  utcOnly: false,
  minIntervalMinutes: 0,
  dst: VIXIE_DST,
  refs: [],
  ...d,
});

export const DIALECTS: Record<DialectId, Dialect> = {
  unix: base({
    id: "unix",
    label: "Unix / Vixie cron (5 fields)",
    counts: [5],
    order: { 5: O5 },
    macros: MACROS_VIXIE,
    tz: "prefix",
    refs: ["man-crontab-5"],
    note: [
      "Five fields: minute hour day-of-month month day-of-week. When both day fields are restricted a day matches if either field matches.",
      "វាលប្រាំ៖ នាទី ម៉ោង ថ្ងៃក្នុងខែ ខែ ថ្ងៃក្នុងសប្តាហ៍។ ពេលវាលថ្ងៃទាំងពីរមានកំណត់ ថ្ងៃត្រូវគ្នាប្រសិនបើវាលណាមួយត្រូវ។",
    ],
  }),
  cron6: base({
    id: "cron6",
    label: "Six-field cron with seconds (Node, Go, Unix-style libraries)",
    counts: [5, 6],
    order: { 5: O5, 6: O6S },
    macros: MACROS_NO_REBOOT,
    startStep: true,
    dst: JAVA_DST,
    refs: ["node-cron"],
    note: [
      "Optional leading seconds field before the five Unix fields. Day semantics vary between libraries; treated like Vixie cron here.",
      "វាលវិនាទីស្រេចចិត្តនៅមុនវាល Unix ទាំងប្រាំ។ ន័យថ្ងៃខុសគ្នារវាងបណ្ណាល័យ ហើយនៅទីនេះចាត់ទុកដូច Vixie cron។",
    ],
  }),
  quartz: base({
    id: "quartz",
    label: "Quartz (6 or 7 fields)",
    counts: [6, 7],
    order: { 6: O6S, 7: O7S },
    dowBase: 1,
    dowMax: 7,
    question: true,
    special: true,
    lastOffset: true,
    rule: "and",
    mustQuestion: true,
    startStep: true,
    wrapRanges: true,
    years: [1970, 2199],
    dst: JAVA_DST,
    refs: ["quartz-crontrigger"],
    note: [
      "Seconds minute hour day-of-month month day-of-week [year]. Day-of-week is 1 (Sunday) to 7 (Saturday). One of the two day fields must be `?`. Supports L, W, LW, L-n and #.",
      "វិនាទី នាទី ម៉ោង ថ្ងៃក្នុងខែ ខែ ថ្ងៃក្នុងសប្តាហ៍ [ឆ្នាំ]។ ថ្ងៃក្នុងសប្តាហ៍ពី ១ (អាទិត្យ) ដល់ ៧ (សៅរ៍)។ វាលថ្ងៃមួយក្នុងពីរត្រូវតែជា `?`។ គាំទ្រ L, W, LW, L-n និង #។",
    ],
  }),
  spring: base({
    id: "spring",
    label: "Spring @Scheduled (6 fields)",
    counts: [6],
    order: { 6: O6S },
    question: true,
    special: true,
    lastOffset: true,
    macros: MACROS_NO_REBOOT,
    rule: "and",
    startStep: true,
    dst: JAVA_DST,
    tz: "option",
    refs: ["spring-cronexpression", "spring-scheduling"],
    note: [
      "Seconds minute hour day-of-month month day-of-week. Day-of-week 0 or 7 is Sunday, 1 is Monday. Both day fields must match (AND). Supports L, W and # and the zone attribute.",
      "វិនាទី នាទី ម៉ោង ថ្ងៃក្នុងខែ ខែ ថ្ងៃក្នុងសប្តាហ៍។ ថ្ងៃក្នុងសប្តាហ៍ ០ ឬ ៧ គឺអាទិត្យ ១ គឺច័ន្ទ។ វាលថ្ងៃទាំងពីរត្រូវតែត្រូវគ្នា (AND)។ គាំទ្រ L, W, # និង zone។",
    ],
  }),
  k8s: base({
    id: "k8s",
    label: "Kubernetes CronJob (5 fields)",
    counts: [5],
    order: { 5: O5 },
    dowMax: 6,
    question: true,
    macros: MACROS_NO_REBOOT,
    tz: "option",
    dst: GO_DST,
    starStepIsStar: false,
    startStep: true,
    refs: ["k8s-cronjob"],
    note: [
      "Five fields plus the spec.timeZone field. Day-of-week is 0 to 6. `CRON_TZ=` or `TZ=` inside the schedule is not an officially supported way to set a zone.",
      "វាលប្រាំបូកវាល spec.timeZone។ ថ្ងៃក្នុងសប្តាហ៍ពី ០ ដល់ ៦។ `CRON_TZ=` ឬ `TZ=` ក្នុងកាលវិភាគមិនមែនជាវិធីផ្លូវការដើម្បីកំណត់តំបន់ម៉ោងទេ។",
    ],
  }),
  github: base({
    id: "github",
    label: "GitHub Actions schedule (5 fields, UTC)",
    counts: [5],
    order: { 5: O5 },
    dowMax: 6,
    utcOnly: true,
    minIntervalMinutes: 5,
    dst: UTC_DST,
    refs: ["github-actions-schedule"],
    note: [
      "POSIX five fields, always UTC. The shortest documented interval is 5 minutes and runs can be delayed or dropped under load. No macros, `?`, L, W or #.",
      "វាល POSIX ប្រាំ ជា UTC ជានិច្ច។ ចន្លោះខ្លីបំផុតក្នុងឯកសារគឺ ៥ នាទី ហើយការដំណើរការអាចយឺត ឬបាត់ពេលផ្ទុកធ្ងន់។ គ្មាន macro, `?`, L, W ឬ # ទេ។",
    ],
  }),
  gitlab: base({
    id: "gitlab",
    label: "GitLab CI pipeline schedule (5 fields)",
    counts: [5],
    order: { 5: O5 },
    tz: "option",
    refs: ["gitlab-pipeline-schedules"],
    note: [
      "Five Unix fields; the time zone is a separate setting of the schedule. The instance may enforce a minimum interval.",
      "វាល Unix ប្រាំ ហើយតំបន់ម៉ោងជាការកំណត់ដាច់ដោយឡែកនៃកាលវិភាគ។ ម៉ាស៊ីនបម្រើអាចកំណត់ចន្លោះអប្បបរមា។",
    ],
  }),
  jenkins: base({
    id: "jenkins",
    label: "Jenkins (5 fields with H)",
    counts: [5],
    order: { 5: O5 },
    hash: true,
    macros: MACROS_NO_REBOOT,
    tz: "prefix",
    starStepIsStar: true,
    refs: ["jenkins-cron"],
    note: [
      "Five fields where `H` picks a stable per-job value to spread load. Jenkins computes H from the job name; this tool uses a documented stand-in value.",
      "វាលប្រាំដែល `H` ជ្រើសតម្លៃថេរសម្រាប់ការងារនីមួយៗដើម្បីបែងចែកបន្ទុក។ Jenkins គណនា H ពីឈ្មោះការងារ ហើយឧបករណ៍នេះប្រើតម្លៃជំនួសដែលបានបញ្ជាក់។",
    ],
  }),
  eventbridge: base({
    id: "eventbridge",
    label: "AWS EventBridge cron (6 fields with year)",
    counts: [6],
    order: { 6: OEB },
    dowBase: 1,
    question: true,
    special: true,
    rule: "and",
    mustQuestion: true,
    names: true,
    startStep: true,
    utcOnly: true,
    dst: UTC_DST,
    refs: ["eventbridge-cron", "eventbridge-schedule"],
    note: [
      "cron(minutes hours day-of-month month day-of-week year). Day-of-week 1 (Sunday) to 7; one day field must be `?`. EventBridge rules use UTC; EventBridge Scheduler also accepts a time zone.",
      "cron(នាទី ម៉ោង ថ្ងៃក្នុងខែ ខែ ថ្ងៃក្នុងសប្តាហ៍ ឆ្នាំ)។ ថ្ងៃក្នុងសប្តាហ៍ពី ១ (អាទិត្យ) ដល់ ៧ ហើយវាលថ្ងៃមួយត្រូវតែជា `?`។ ច្បាប់ EventBridge ប្រើ UTC ហើយ EventBridge Scheduler ក៏ទទួលតំបន់ម៉ោងដែរ។",
    ],
  }),
  azure: base({
    id: "azure",
    label: "Azure Functions NCRONTAB (6 fields)",
    counts: [6],
    order: { 6: O6S },
    dowMax: 6,
    rule: "and",
    dst: UTC_DST,
    tz: "option",
    refs: ["azure-ncrontab"],
    note: [
      "Six fields starting with seconds. Day-of-week is 0 to 6. Default time zone is UTC unless the app sets WEBSITE_TIME_ZONE or the trigger sets useMonitor/timezone options.",
      "វាលប្រាំមួយចាប់ផ្តើមដោយវិនាទី។ ថ្ងៃក្នុងសប្តាហ៍ពី ០ ដល់ ៦។ តំបន់ម៉ោងលំនាំដើមគឺ UTC លុះត្រាតែកម្មវិធីកំណត់ WEBSITE_TIME_ZONE។",
    ],
  }),
  gcp: base({
    id: "gcp",
    label: "Google Cloud Scheduler (unix-cron, 5 fields)",
    counts: [5],
    order: { 5: O5 },
    tz: "option",
    refs: ["cloud-scheduler"],
    note: [
      "unix-cron five fields; the time zone is a separate job field (default Etc/UTC).",
      "unix-cron វាលប្រាំ ហើយតំបន់ម៉ោងជាវាលដាច់ដោយឡែករបស់ការងារ (លំនាំដើម Etc/UTC)។",
    ],
  }),
};

/** Khmer form of the dialect label (field counts and qualifiers); names of products stay as they are. */
const khLabel = (en: string): string =>
  en
    .replace("Six-field cron with seconds (Node, Go, Unix-style libraries)", "cron 6 វាលមានវិនាទី (Node, Go, បណ្ណាល័យបែប Unix)")
    .replace("6 or 7 fields", "6 ឬ 7 វាល")
    .replace(/(\d) fields with H/, "$1 វាលមាន H")
    .replace(/(\d) fields with year/, "$1 វាលមានឆ្នាំ")
    .replace(/(\d) fields/, "$1 វាល");
for (const d of Object.values(DIALECTS)) {
  const en = d.label;
  Object.defineProperty(d, "label", {
    enumerable: true,
    get: () => (typeof document !== "undefined" && document.documentElement.lang === "km" ? khLabel(en) : en),
  });
}

export const DIALECT_IDS = Object.keys(DIALECTS) as DialectId[];

/** Display names for a dialect (English, Khmer). */
export const DIALECT_NAMES: Record<DialectId, Pair> = {
  unix: ["Unix cron", "Unix cron"],
  cron6: ["6-field cron", "cron ៦ វាល"],
  quartz: ["Quartz", "Quartz"],
  spring: ["Spring", "Spring"],
  k8s: ["Kubernetes", "Kubernetes"],
  github: ["GitHub Actions", "GitHub Actions"],
  gitlab: ["GitLab CI", "GitLab CI"],
  jenkins: ["Jenkins", "Jenkins"],
  eventbridge: ["AWS EventBridge", "AWS EventBridge"],
  azure: ["Azure NCRONTAB", "Azure NCRONTAB"],
  gcp: ["Google Cloud Scheduler", "Google Cloud Scheduler"],
};

export const MONTH_NAMES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;
export const DOW_NAMES = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;

export interface FieldBounds {
  min: number;
  max: number;
}
/** Value bounds of a field for a dialect, in the dialect's own numbering. */
export function boundsOf(d: Dialect, key: FieldKey): FieldBounds {
  switch (key) {
    case "second":
    case "minute":
      return { min: 0, max: 59 };
    case "hour":
      return { min: 0, max: 23 };
    case "dom":
      return { min: 1, max: 31 };
    case "month":
      return { min: 1, max: 12 };
    case "dow":
      return d.dowBase === 1 ? { min: 1, max: 7 } : { min: 0, max: d.dowMax };
    case "year":
      return { min: d.years[0], max: d.years[1] };
  }
}

/** Macro expansions in Unix five-field form. */
export const MACRO_EXPANSION: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};
