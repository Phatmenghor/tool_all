/* Written help for options that have their own syntax, and placeholder text for boxes that would otherwise only repeat
 * their label. Every example here is run through the engine that reads it in option-help.test.ts. */
import type { AssistKind } from "./option-assist";

export interface HelpTopic {
  /** Message key under optionAssist.explain. */
  explain: string;
  /** Ready values: the code, and the message key under optionAssist.row that says what it does. */
  rows: [string, string][];
}

const topic = (explain: string, ...rows: [string, string][]): HelpTopic => ({ explain, rows });

const REGEX = topic(
  "regex",
  ["\\d+", "reNumbers"],
  ["[\\w.+-]+@[\\w-]+\\.\\w+", "reEmails"],
  ["(?P<user>\\w+)@(\\w+)\\.com", "reNamed"],
  ["https?://\\S+", "reLinks"],
  ["\\d{3}-\\d{4}", "rePhone"],
  ["^.+$", "reLines"],
  ["\\b[A-Z]\\w*", "reCapital"],
  ["colou?r", "reOptional"],
);
const REPLACEMENT = topic(
  "replacement",
  ["[$&]", "wholeMatch"],
  ["$1", "group"],
  ["$2 $1", "swap"],
  ["\\g<user>", "namedGroup"],
  ["$$1", "dollar"],
);
const CRON = topic(
  "cron",
  ["*/15 * * * *", "every15"],
  ["0 * * * *", "hourly"],
  ["30 2 * * *", "dailyAt"],
  ["0 9 * * mon-fri", "weekdays"],
  ["0 0 1 * *", "monthly"],
  ["0 8,12,18 * * *", "threeTimes"],
  ["0 9-17 * * *", "officeHours"],
  ["*/30 * * * * *", "seconds30"],
  ["@daily", "daily"],
  ["@weekly", "weekly"],
);
const TIMESTAMP = topic(
  "timestamp",
  ["now", "now"],
  ["1700000000", "unixSeconds"],
  ["1700000000000", "unixMillis"],
  ["2026-01-31T08:30:00Z", "isoDate"],
);
const CALCULATION = topic(
  "calculation",
  ["(12 + 8) * 3 / 4", "brackets"],
  ["sqrt(144) + 2^10", "rootPower"],
  ["1500 * 7%10", "remainder"],
  ["round(pi * 5^2, 2)", "circle"],
  ["max(3, 9, 4)", "largest"],
  ["factorial(5)", "factorial"],
  ["sin(30)", "sine"],
  ["log10(1000)", "logarithm"],
);
const CLOCK = topic("clock", ["0:30", "half"], ["90", "seconds90"], ["1:45", "minSec"], ["1:02:03.5", "hourMinSec"]);
const DATE = topic("date", ["2026-01-31", "isoDate"], ["2026-12-25", "isoDate"]);
const DATETIME = topic("dateTime", ["2026-01-31 09:30", "isoDateTime"], ["2026-12-31 23:59", "yearEnd"], ["2026-12-31", "isoDate"]);
const TIME = topic("time", ["08:30", "morning"], ["17:00", "evening"]);
const HOLIDAYS = topic("holidays", ["2026-12-25 Christmas\n2027-01-01 New Year", "holidayLines"]);
const ZONES = topic("zones", ["Asia/Phnom_Penh\nEurope/London", "zonesTwo"], ["America/New_York\nAsia/Tokyo", "zonesTwo"]);
const RATIO = topic("ratio", ["5:7", "portrait"], ["21:9", "cinema"]);
const COLOR = topic("color", ["#1e90ff", "hex"], ["rgb(30, 144, 255)", "rgb"], ["hsl(210, 100%, 56%)", "hsl"]);
const STOPS = topic("stops", ["#ff512f\n#dd2476", "twoColors"], ["#000000 0%\n#1e90ff 60%\n#ffffff 100%", "stopAt"]);
const COLOR_LIST = topic("colorList", ["Brand #1e90ff\nText #222222\nPaper #ffffff", "namedColor"]);
const OPERATIONS = topic("operations", ["count", "count"], ["count,sum,avg", "sumAvg"], ["min,max", "minMax"]);
const RENAME = topic("rename", ["name=fullName", "renameOne"], ["name=fullName\nemail=mail", "renameTwo"], ["id -> userId", "renameArrow"]);
const FIELD_TYPES = topic(
  "fieldTypes",
  ["id:id\nname:name\nemail:email", "people"],
  ["userId:uuid\njoined:date\nactive:boolean", "records"],
  ["age:age\nscore:float\ncity:city", "numbers"],
);
const PATCH = topic(
  "jsonPatch",
  ['[{"op":"add","path":"/note","value":"Hi"}]', "patchAdd"],
  ['[{"op":"replace","path":"/name","value":"New"}]', "patchReplace"],
  ['[{"op":"remove","path":"/name"}]', "patchRemove"],
  ['[{"op":"move","from":"/name","path":"/title"}]', "patchMove"],
);
const MERGE_PATCH = topic("mergePatch", ['{"name":"New"}', "mergeSet"], ['{"note":null}', "mergeRemove"]);
const HEADERS = topic("headers", ["Authorization: Bearer TOKEN", "token"], ["X-Request-Id: 123", "requestId"]);
const NULL_WORDS = topic("nullWords", ["N/A, null, -", "commaList"]);
const CSV_VALUE = topic("csvValue", ["Phnom Penh", "csvText"], ["30", "csvNumber"], ["^S.*p$", "csvRegex"]);
const FIND = topic("find", ["Phnom", "findPlain"], ["\\d+", "findRegex"]);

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
  const first = [input.example, input.help?.rows[0]?.[0], input.kind ? syntax[input.kind] : undefined, input.defaultValue]
    .map((v) => (typeof v === "string" || typeof v === "number" ? String(v).trim().split("\n")[0] : ""))
    .find(Boolean);
  if (!first) return undefined;
  return eg(first.length > PLACEHOLDER_MAX ? `${first.slice(0, PLACEHOLDER_MAX - 1)}…` : first);
}
