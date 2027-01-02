/* Written help for options that have their own syntax, and placeholder text for boxes that would otherwise only repeat
 * their label. Every example here is run through the engine that reads it in option-help.test.ts. */
import type { AssistKind } from "./option-assist";

export interface HelpTopic {
  /** Message key under optionAssist.explain. */
  explain: string;
  /** Code, and the message key under optionAssist.syntax that says what it does. */
  syntax: [string, string][];
  examples: string[];
}

const topic = (explain: string, syntax: [string, string][], examples: string[] = []): HelpTopic => ({ explain, syntax, examples });

const REGEX = topic(
  "regex",
  [
    ["\\d  \\w  \\s  .", "reClass"],
    ["+  *  ?  {2,4}", "reRepeat"],
    ["[a-z0-9]  [^ ]", "reSet"],
    ["^  $", "reEnds"],
    ["(a|b)", "reGroup"],
    ["(?P<name>\\w+)", "reNamed"],
    ["\\.  \\(  \\?", "reEscape"],
  ],
  ["\\d{3}-\\d{4}", "(?P<user>\\w+)@(\\w+)\\.com", "^\\s*$", "colou?r"],
);
const REPLACEMENT = topic(
  "replacement",
  [
    ["$1  \\1", "group"],
    ["$<name>  \\g<name>", "namedGroup"],
    ["$&", "wholeMatch"],
    ["$$", "dollar"],
  ],
  ["$1", "$2 at $1", "[$&]"],
);
const CRON = topic(
  "cron",
  [
    ["* * * * *", "cronFields"],
    ["*/30 * * * * *", "cronSeconds"],
    ["*", "cronAny"],
    ["1,15", "cronList"],
    ["9-17", "cronRange"],
    ["*/15", "cronStep"],
    ["jan-dec  sun-sat", "cronNames"],
    ["@hourly @daily @weekly @monthly @yearly", "cronMacro"],
  ],
  ["*/15 * * * *", "0 9 * * mon-fri", "30 2 1 * *", "@daily"],
);
const TIMESTAMP = topic(
  "timestamp",
  [
    ["1700000000", "unixSeconds"],
    ["1700000000000", "unixMillis"],
    ["2026-01-31T08:30:00Z", "isoDate"],
    ["now", "now"],
  ],
  ["now", "1700000000", "2026-01-31T08:30:00Z"],
);
const CALCULATION = topic(
  "calculation",
  [
    ["+ - * / %  //", "arithmetic"],
    ["^  **", "power"],
    ["( )", "brackets"],
    ["sqrt cbrt abs round floor ceil", "round"],
    ["sin cos tan ln log log2 log10 exp", "mathFns"],
    ["fact comb perm gcd lcm min max pow", "moreFns"],
    ["pi  e  tau", "constants"],
  ],
  ["(12 + 8) * 3 / 4", "sqrt(144) + 2^10", "round(pi * 5^2, 2)", "max(3, 9, 4)"],
);
const CLOCK = topic(
  "clock",
  [
    ["90", "seconds"],
    ["1:30", "minSec"],
    ["1:02:03.5", "hourMinSec"],
  ],
  ["0:30", "1:45", "90"],
);
const DATE = topic("date", [["YYYY-MM-DD", "isoDate"]], ["2026-01-31", "2026-12-25"]);
const DATETIME = topic(
  "dateTime",
  [
    ["YYYY-MM-DD", "isoDate"],
    ["YYYY-MM-DD HH:MM", "isoDateTime"],
  ],
  ["2026-01-31 09:30", "2026-12-31 23:59"],
);
const TIME = topic("time", [["HH:MM", "hourMin"]], ["08:30", "17:00"]);
const HOLIDAYS = topic("holidays", [["YYYY-MM-DD", "holidayLine"]], ["2026-12-25 Christmas\n2027-01-01 New Year"]);
const ZONES = topic("zones", [["Area/City", "zoneLine"]], ["Asia/Phnom_Penh\nEurope/London", "America/New_York\nAsia/Tokyo"]);
const RATIO = topic("ratio", [["5:7  5x7  5/7", "ratio"]], ["5:7", "21:9"]);
const COLOR = topic(
  "color",
  [
    ["#1e90ff  #fff", "hex"],
    ["rgb(30, 144, 255)", "rgb"],
    ["hsl(210, 100%, 56%)", "hsl"],
  ],
  ["#1e90ff", "rgb(30, 144, 255)", "hsl(210, 100%, 56%)"],
);
const STOPS = topic(
  "stops",
  [
    ["#ff512f", "stopColor"],
    ["#ff512f 40%", "stopAt"],
  ],
  ["#ff512f\n#dd2476", "#000000 0%\n#1e90ff 60%\n#ffffff 100%"],
);
const COLOR_LIST = topic(
  "colorList",
  [
    ["#1e90ff", "onePerLine"],
    ["Brand #1e90ff", "namedColor"],
  ],
  ["Brand #1e90ff\nText #222222\nPaper #ffffff"],
);
const OPERATIONS = topic("operations", [["count, sum, avg, min, max", "operations"]], ["count", "count,sum,avg", "min,max"]);
const RENAME = topic(
  "rename",
  [
    ["old=new", "onePerLine"],
    ["old -> new   old: new", "renameAlso"],
  ],
  ["name=fullName\nemail=mail"],
);
const FIELD_TYPES = topic(
  "fieldTypes",
  [
    ["name:type", "onePerLine"],
    ["id uuid name first last email phone city country", "typesPeople"],
    ["boolean int float age date datetime word text url color", "typesOther"],
  ],
  ["id:id\nname:name\nemail:email", "userId:uuid\njoined:date\nactive:boolean"],
);
const PATCH = topic(
  "jsonPatch",
  [
    ['{"op":"add","path":"/a","value":1}', "patchAdd"],
    ['{"op":"replace","path":"/a","value":2}', "patchReplace"],
    ['{"op":"remove","path":"/a"}', "patchRemove"],
    ['{"op":"move","from":"/a","path":"/b"}', "patchMove"],
    ["copy  test", "patchOther"],
  ],
  ['[{"op":"replace","path":"/name","value":"New"}]', '[{"op":"add","path":"/note","value":"Hi"}]'],
);
const MERGE_PATCH = topic(
  "mergePatch",
  [
    ['{"name":"New"}', "mergeSet"],
    ['{"note":null}', "mergeRemove"],
  ],
  ['{"name":"New","note":null}'],
);
const HEADERS = topic("headers", [["Name: value", "onePerLine"]], ["Authorization: Bearer TOKEN", "X-Request-Id: 123"]);
const NULL_WORDS = topic("nullWords", [["N/A, null, -", "commaList"]], ["N/A, null, -"]);
const CSV_VALUE = topic("csvValue", [
  ["Phnom Penh", "csvText"],
  ["100", "csvNumber"],
  ["^A.*n$", "csvRegex"],
]);
const FIND = topic("find", [
  ["plain / word", "findPlain"],
  ["regex:  \\d+  colou?r", "findRegex"],
]);

const clocks = { start: CLOCK, end: CLOCK };

const TOPICS: Record<string, Record<string, HelpTopic>> = {
  "regex-tester": { pattern: REGEX, replacement: REPLACEMENT },
  "find-and-replace-text": { find: FIND, replace: REPLACEMENT },
  "json-search-replace": { find: FIND },
  "cron-expression-parser": { input: CRON, startFrom: DATETIME },
  "unix-timestamp-converter": { input: TIMESTAMP },
  "scientific-calculator": { expression: CALCULATION },
  "audio-trimmer-cutter": clocks,
  "audio-ringtone-maker": { start: CLOCK },
  "video-trimmer-cutter": clocks,
  "video-to-audio-extractor": clocks,
  "video-to-gif-converter": { start: CLOCK },
  "video-resizer-aspect-ratio-cropper": { custom_ratio: RATIO },
  "age-calculator": { birthDate: DATE, onDate: DATE },
  "working-days-calculator": { startDate: DATE, endDate: DATE, holidays: HOLIDAYS },
  "world-clock-meeting-planner": { zones: ZONES, date: DATE, workStart: TIME, workEnd: TIME },
  "timezone-converter": { dateTime: DATETIME, toZones: ZONES },
  "add-subtract-time-calculator": { start: DATETIME },
  "countdown-target-calculator": { target: DATETIME, now: DATETIME },
  "color-picker-inspector": { color: COLOR },
  "color-harmony-generator": { color: COLOR },
  "tints-and-shades-generator": { color: COLOR },
  "css-gradient-generator": { stops: STOPS },
  "color-contrast-matrix-checker": { colors: COLOR_LIST },
  "json-array-aggregator": { operations: OPERATIONS },
  "json-key-renamer": { map: RENAME },
  "json-data-generator": { fields: FIELD_TYPES },
  "json-patch-apply": { patch: PATCH },
  "json-merge-patch": { patch: MERGE_PATCH },
  "json-to-curl": { headers: HEADERS },
  "clean-csv-data": { nullTokens: NULL_WORDS },
  "filter-csv-rows": { value: CSV_VALUE, value2: CSV_VALUE },
};

export const helpTopic = (slug: string, name: string): HelpTopic | null => TOPICS[slug]?.[name] ?? null;

const PLACEHOLDER_MAX = 40;

/** What an empty box should show when a field says nothing useful itself: "e.g." plus a real value. */
export function fallbackPlaceholder(
  input: {
    label: string;
    placeholder?: string;
    example?: unknown;
    defaultValue?: unknown;
    secret?: boolean;
    help?: HelpTopic | null;
    kind?: AssistKind | null;
  },
  eg: (value: string) => string,
): string | undefined {
  const plain = (s: string) => s.toLowerCase().replace(/^enter\s+|[\s.:*…]+$/g, "");
  const own = input.placeholder?.trim();
  if (own && plain(own) !== plain(input.label)) return input.placeholder;
  if (input.secret) return undefined;
  const syntax: Partial<Record<AssistKind, string>> = {
    expression: "sum(items.price) > 100",
    condition: "price > 10",
    jsonpath: "$.items[*].name",
    jmespath: "items[*].name",
    pointer: "/items/0/name",
  };
  const first = [input.example, input.help?.examples[0], input.kind ? syntax[input.kind] : undefined, input.defaultValue]
    .map((v) => (typeof v === "string" || typeof v === "number" ? String(v).trim().split("\n")[0] : ""))
    .find(Boolean);
  if (!first) return undefined;
  return eg(first.length > PLACEHOLDER_MAX ? `${first.slice(0, PLACEHOLDER_MAX - 1)}…` : first);
}
