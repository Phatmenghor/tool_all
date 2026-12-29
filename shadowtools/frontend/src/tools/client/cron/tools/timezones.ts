/* Cron time zone tools (part 1): converters, comparison, previews, validation, offsets and daylight saving analysis. */
import { T, mk, FROM } from "../core/a-kit";
import { TZ_LIMIT, TZ_REFS, hasDst, moveSchedule, namedZone, dstReport, zoneList, zoneOpt } from "../core/a-tz";
import { nextRuns } from "../core/cron-next";
import { UTC, getZone, localToInstants, offsetLabel, wallClock, type Zone } from "../core/cron-zone";
import {
  countOpt,
  dialectOpt,
  exprOpt,
  fromOpt,
  langOf,
  langOpt,
  loadCron,
  numOpt,
  parseWhen,
  readWhen,
  runList,
  say,
  seedOpt,
  stop,
  tzOpt,
} from "../core/cron-common";
import { now } from "../core/clock";
import { out, type CronOption, type CronTool } from "../core/spec";
import { timezoneMoreTools } from "./timezones-more";

const fromZ = zoneOpt(
  "fromZone",
  "UTC",
  "Time zone the time or schedule is written in (IANA name or +07:00).",
  "តំបន់ម៉ោងដែលម៉ោង ឬកាលវិភាគត្រូវបានសរសេរ (ឈ្មោះ IANA ឬ +07:00)។",
);
const toZ = zoneOpt("toZone", "Asia/Phnom_Penh", "Time zone to convert to.", "តំបន់ម៉ោងដែលត្រូវបម្លែងទៅ។");
const REF: CronOption = fromOpt;
const X = (extra: Record<string, string | number | boolean>) => ({ from: FROM, ...extra });

/** Converts either a list of date-times or the time of day of a cron schedule between two zones. */
function convert(o: Parameters<CronTool["run"]>[0], text: string, fz: Zone, tz: Zone, file: string) {
  const lang = langOf(o);
  const ref = readWhen(o, "from", fz, now());
  const lines = text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith("#"));
  if (!lines.length)
    stop(["Enter date-times (2026-03-08 09:00) or a cron expression.", "សូមបញ្ចូលកាលបរិច្ឆេទ-ម៉ោង (2026-03-08 09:00) ឬកន្សោម cron។"]);
  const res: string[] = [`${fz.id} (${offsetLabel(fz.offsetAt(ref))}) -> ${tz.id} (${offsetLabel(tz.offsetAt(ref))})`, ""];
  const dateLike = lines.every((l) => /^\d{4}-\d{2}-\d{2}|^\d{10,13}$/.test(l));
  if (dateLike) {
    for (const l of lines.slice(0, 500)) {
      const ms = parseWhen(l, fz);
      if (ms === null) {
        res.push(`${l}  ->  ${say(["not a date-time", "មិនមែនកាលបរិច្ឆេទ-ម៉ោង"], lang)}`);
        continue;
      }
      const local = localToInstants(
        fz,
        Date.UTC(
          +l.slice(0, 4),
          +l.slice(5, 7) - 1,
          +l.slice(8, 10),
          +(l.slice(11, 13) || 0),
          +(l.slice(14, 16) || 0),
          +(l.slice(17, 19) || 0),
        ),
      );
      const note =
        /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(l) && !/(Z|[+-]\d{2}:?\d{2})$/i.test(l)
          ? local.instants.length === 0
            ? `  [${say(["this local time does not exist; moved forward", "ម៉ោងក្នុងតំបន់នេះមិនមាន ត្រូវរុញទៅមុខ"], lang)}]`
            : local.instants.length > 1
              ? `  [${say(["this local time occurs twice; first one used", "ម៉ោងក្នុងតំបន់នេះកើតឡើងពីរដង ប្រើលើកទីមួយ"], lang)}]`
              : ""
          : "";
      res.push(
        `${l}  ->  ${wallClock(ms, tz)} ${offsetLabel(tz.offsetAt(ms))}  (UTC ${new Date(ms).toISOString().slice(0, 16).replace("T", " ")})${note}`,
      );
    }
    return out(res.join("\n"), file, { converted: Math.min(lines.length, 500) });
  }
  const l = loadCron(o, lines[0], "auto");
  const mv = moveSchedule(l.c, fz, tz, ref, lang);
  res.push(`${say(["Schedule", "កាលវិភាគ"], lang)} (${fz.id}): ${l.expr}`, ...mv.lines);
  const a = nextRuns(l.c, ref, 3, { zone: fz });
  res.push("", `${say(["Next runs", "ការដំណើរការបន្ទាប់"], lang)} (${fz.id}):`, runList(a, lang));
  res.push(
    "",
    `${say(["Same instants in", "ពេលដូចគ្នាក្នុង"], lang)} ${tz.id}:`,
    ...a.map((r) => `  ${wallClock(r.utc, tz)} ${offsetLabel(tz.offsetAt(r.utc))}`),
  );
  return out(res.join("\n"), file, { ok: mv.ok });
}

const convOpts = (withFrom: boolean, withTo: boolean): CronOption[] => [
  exprOpt(
    "Date-times (one per line, 2026-03-08 09:00) or one cron expression.",
    "កាលបរិច្ឆេទ-ម៉ោង (មួយក្នុងមួយបន្ទាត់ 2026-03-08 09:00) ឬកន្សោម cron មួយ។",
  ),
  ...(withFrom ? [fromZ] : []),
  ...(withTo ? [toZ] : []),
  dialectOpt(),
  REF,
  seedOpt,
  langOpt,
];

function conv(
  kh: string,
  en: string,
  ov: [string, string],
  use: [string, string],
  from: string | null,
  to: string | null,
  rel: string[],
  s: [string, string],
): CronTool {
  return mk({
    kh,
    ov: T(ov[0], ov[1]),
    use: T(use[0], use[1]),
    lim: T(
      `${TZ_LIMIT[0]} Converting a cron schedule changes only the time of day and the weekday or day of month that goes with it; schedules with L, W, # or years are refused.`,
      `${TZ_LIMIT[1]} ការបម្លែងកាលវិភាគ cron ប្តូរតែម៉ោងក្នុងថ្ងៃ និងថ្ងៃក្នុងសប្តាហ៍ ឬថ្ងៃក្នុងខែដែលទាក់ទង កាលវិភាគដែលមាន L W # ឬឆ្នាំត្រូវបានបដិសេធ។`,
    ),
    opts: convOpts(from === null, to === null),
    s: [
      X({ input: s[0], ...(from ? {} : { fromZone: "America/New_York", toZone: "UTC" }) }),
      X({ input: s[1], ...(from ? {} : { fromZone: "UTC", toZone: "Asia/Phnom_Penh" }) }),
    ],
    rel,
    refs: TZ_REFS,
    input: true,
    run: (o, text) =>
      convert(
        o,
        text,
        from ? namedZone(o, "x", from) : namedZone(o, "fromZone", "UTC"),
        to ? namedZone(o, "y", to) : namedZone(o, "toZone", "Asia/Phnom_Penh"),
        `${en}.txt`,
      ),
  });
}

export const timezoneTools: Record<string, CronTool> = {
  "cron-time-zone-converter": conv(
    "កម្មវិធីបម្លែងតំបន់ម៉ោង cron",
    "time-zone-converter",
    [
      "Converts date-times, or the time of day of a cron schedule, from one time zone to another and shows the same run times in both.",
      "បម្លែងកាលបរិច្ឆេទ-ម៉ោង ឬម៉ោងក្នុងថ្ងៃនៃកាលវិភាគ cron ពីតំបន់ម៉ោងមួយទៅមួយទៀត ហើយបង្ហាញម៉ោងដំណើរការដូចគ្នាក្នុងទាំងពីរ។",
    ],
    [
      "Use it when a schedule must run at a fixed local time but your scheduler only knows another zone.",
      "ប្រើពេលកាលវិភាគត្រូវដំណើរការនៅម៉ោងក្នុងតំបន់ថេរ ប៉ុន្តែ scheduler របស់អ្នកស្គាល់តែតំបន់ផ្សេង។",
    ],
    null,
    null,
    ["cron-utc-to-local-time-converter", "cron-local-time-to-utc-converter", "cron-time-zone-comparison", "cron-multi-time-zone-preview"],
    ["30 9 * * 1-5", "2026-03-08 09:00\n2026-11-01 01:30"],
  ),
  "cron-utc-to-local-time-converter": mk({
    kh: "កម្មវិធីបម្លែង cron ពី UTC ទៅម៉ោងក្នុងតំបន់",
    ov: T(
      "Converts UTC date-times, or a cron schedule written in UTC (the usual case for cloud schedulers), to the local time of a zone you choose.",
      "បម្លែងកាលបរិច្ឆេទ-ម៉ោង UTC ឬកាលវិភាគ cron ដែលសរសេរជា UTC (ករណីធម្មតាសម្រាប់ cloud scheduler) ទៅម៉ោងក្នុងតំបន់ដែលអ្នកជ្រើស។",
    ),
    use: T("Use it to see when a UTC cron job really runs for your team.", "ប្រើដើម្បីមើលថាការងារ cron UTC ដំណើរការពេលណាពិតសម្រាប់ក្រុមរបស់អ្នក។"),
    lim: T(`${TZ_LIMIT[0]}`, `${TZ_LIMIT[1]}`),
    opts: [
      exprOpt(
        "Date-times (one per line) or one cron expression written in UTC.",
        "កាលបរិច្ឆេទ-ម៉ោង (មួយក្នុងមួយបន្ទាត់) ឬកន្សោម cron មួយដែលសរសេរជា UTC។",
      ),
      toZ,
      dialectOpt(),
      REF,
      seedOpt,
      langOpt,
    ],
    s: [
      X({ input: "0 2 * * *", toZone: "Asia/Phnom_Penh" }),
      X({ input: "2026-07-01 12:00\n2026-12-01 12:00", toZone: "America/New_York" }),
    ],
    rel: [
      "cron-local-time-to-utc-converter",
      "cron-utc-to-cambodia-time-converter",
      "cron-time-zone-converter",
      "cron-time-zone-offset-calculator",
    ],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => convert(o, text, UTC, namedZone(o, "toZone", "Asia/Phnom_Penh"), "utc-to-local.txt"),
  }),
  "cron-local-time-to-utc-converter": mk({
    kh: "កម្មវិធីបម្លែង cron ពីម៉ោងក្នុងតំបន់ទៅ UTC",
    ov: T(
      "Converts local date-times, or a cron schedule written in local time, to UTC, including the day change and the daylight saving warning.",
      "បម្លែងកាលបរិច្ឆេទ-ម៉ោងក្នុងតំបន់ ឬកាលវិភាគ cron ដែលសរសេរជាម៉ោងក្នុងតំបន់ ទៅ UTC រួមទាំងការប្តូរថ្ងៃ និងការព្រមានម៉ោងរដូវក្តៅ។",
    ),
    use: T(
      "Use it before you put a local schedule into a scheduler that runs in UTC only (GitHub Actions, GitLab, EventBridge rules).",
      "ប្រើមុនដាក់កាលវិភាគក្នុងតំបន់ទៅ scheduler ដែលដំណើរការជា UTC ប៉ុណ្ណោះ (GitHub Actions, GitLab, EventBridge)។",
    ),
    lim: T(
      `${TZ_LIMIT[0]} With daylight saving the UTC time of a fixed local time moves twice a year; the tool then shows one expression per period.`,
      `${TZ_LIMIT[1]} ពេលមានម៉ោងរដូវក្តៅ ម៉ោង UTC នៃម៉ោងក្នុងតំបន់ថេរប្តូរពីរដងក្នុងមួយឆ្នាំ ឧបករណ៍បង្ហាញកន្សោមមួយក្នុងមួយរយៈពេល។`,
    ),
    opts: [
      exprOpt(
        "Date-times (one per line) or one cron expression written in local time.",
        "កាលបរិច្ឆេទ-ម៉ោង (មួយក្នុងមួយបន្ទាត់) ឬកន្សោម cron មួយដែលសរសេរជាម៉ោងក្នុងតំបន់។",
      ),
      zoneOpt("fromZone", "Europe/London", "The local time zone of the input.", "តំបន់ម៉ោងក្នុងតំបន់នៃទិន្នន័យបញ្ចូល។"),
      dialectOpt(),
      REF,
      seedOpt,
      langOpt,
    ],
    s: [X({ input: "0 9 * * 1-5", fromZone: "Asia/Phnom_Penh" }), X({ input: "30 6 * * *", fromZone: "Europe/London" })],
    rel: [
      "cron-utc-to-local-time-converter",
      "cron-cambodia-time-to-utc-converter",
      "cron-time-zone-converter",
      "cron-daylight-saving-time-analyzer",
    ],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => convert(o, text, namedZone(o, "fromZone", "Europe/London"), UTC, "local-to-utc.txt"),
  }),
  "cron-utc-to-cambodia-time-converter": mk({
    kh: "កម្មវិធីបម្លែង cron ពី UTC ទៅម៉ោងកម្ពុជា",
    ov: T(
      "Converts UTC date-times or a UTC cron schedule to Cambodia time (Asia/Phnom_Penh, UTC+7, no daylight saving).",
      "បម្លែងកាលបរិច្ឆេទ-ម៉ោង UTC ឬកាលវិភាគ cron UTC ទៅម៉ោងកម្ពុជា (Asia/Phnom_Penh, UTC+7 គ្មានម៉ោងរដូវក្តៅ)។",
    ),
    use: T(
      "Use it to read cloud schedules (which run in UTC) in Phnom Penh time: 0 2 * * * UTC is 09:00 in Cambodia.",
      "ប្រើដើម្បីអានកាលវិភាគ cloud (ដែលដំណើរការជា UTC) ជាម៉ោងភ្នំពេញ៖ 0 2 * * * UTC គឺម៉ោង 09:00 នៅកម្ពុជា។",
    ),
    lim: T(
      `${TZ_LIMIT[0]} Cambodia has used UTC+7 all year for decades, so the shift is constant.`,
      `${TZ_LIMIT[1]} កម្ពុជាប្រើ UTC+7 ពេញមួយឆ្នាំជាច្រើនទសវត្សរ៍ ដូច្នេះការផ្លាស់ប្តូរថេរ។`,
    ),
    opts: [
      exprOpt(
        "Date-times (one per line) or one cron expression written in UTC.",
        "កាលបរិច្ឆេទ-ម៉ោង (មួយក្នុងមួយបន្ទាត់) ឬកន្សោម cron មួយដែលសរសេរជា UTC។",
      ),
      dialectOpt(),
      REF,
      seedOpt,
      langOpt,
    ],
    s: [X({ input: "0 2 * * *" }), X({ input: "2026-01-15 00:00\n2026-01-15 17:30" })],
    rel: [
      "cron-cambodia-time-to-utc-converter",
      "cron-utc-to-local-time-converter",
      "cron-time-zone-converter",
      "cron-time-zone-comparison",
    ],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => convert(o, text, UTC, namedZone(o, "x", "Asia/Phnom_Penh"), "utc-to-cambodia.txt"),
  }),
  "cron-cambodia-time-to-utc-converter": mk({
    kh: "កម្មវិធីបម្លែង cron ពីម៉ោងកម្ពុជាទៅ UTC",
    ov: T(
      "Converts Cambodia local date-times or a cron schedule written in Phnom Penh time to UTC (subtract 7 hours).",
      "បម្លែងកាលបរិច្ឆេទ-ម៉ោងម៉ោងកម្ពុជា ឬកាលវិភាគ cron ដែលសរសេរជាម៉ោងភ្នំពេញ ទៅ UTC (ដក 7 ម៉ោង)។",
    ),
    use: T(
      "Use it before you enter a Phnom Penh schedule in a UTC-only scheduler: 0 8 * * * Cambodia is 0 1 * * * UTC.",
      "ប្រើមុនបញ្ចូលកាលវិភាគភ្នំពេញទៅ scheduler ដែលប្រើតែ UTC៖ 0 8 * * * កម្ពុជា គឺ 0 1 * * * UTC។",
    ),
    lim: T(
      `${TZ_LIMIT[0]} Cambodia has no daylight saving, so one UTC expression is exact all year.`,
      `${TZ_LIMIT[1]} កម្ពុជាគ្មានម៉ោងរដូវក្តៅ ដូច្នេះកន្សោម UTC តែមួយត្រឹមត្រូវពេញមួយឆ្នាំ។`,
    ),
    opts: [
      exprOpt(
        "Date-times (one per line) or one cron expression written in Cambodia time.",
        "កាលបរិច្ឆេទ-ម៉ោង (មួយក្នុងមួយបន្ទាត់) ឬកន្សោម cron មួយដែលសរសេរជាម៉ោងកម្ពុជា។",
      ),
      dialectOpt(),
      REF,
      seedOpt,
      langOpt,
    ],
    s: [X({ input: "0 8 * * 1-5" }), X({ input: "30 5 * * *" })],
    rel: [
      "cron-utc-to-cambodia-time-converter",
      "cron-local-time-to-utc-converter",
      "cron-time-zone-converter",
      "cron-time-zone-comparison",
    ],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => convert(o, text, namedZone(o, "x", "Asia/Phnom_Penh"), UTC, "cambodia-to-utc.txt"),
  }),
  "cron-time-zone-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀបតំបន់ម៉ោង cron",
    ov: T(
      "Shows one moment on the clocks of several time zones side by side, with each offset and the difference to the first zone.",
      "បង្ហាញពេលមួយនៅលើនាឡិកានៃតំបន់ម៉ោងច្រើនគ្នា ជាមួយ offset នីមួយៗ និងភាពខុសគ្នាពីតំបន់ដំបូង។",
    ),
    use: T(
      "Use it to pick a run time that is sensible for every office, for example 09:00 in Phnom Penh.",
      "ប្រើដើម្បីជ្រើសម៉ោងដំណើរការដែលសមរម្យសម្រាប់ការិយាល័យនីមួយៗ ឧទាហរណ៍ 09:00 ក្នុងភ្នំពេញ។",
    ),
    lim: TZ_LIMIT,
    opts: [
      exprOpt(
        "The moment to compare (2026-01-15 09:00). Empty uses the reference time.",
        "ពេលដែលត្រូវប្រៀបធៀប (2026-01-15 09:00)។ ទទេ ប្រើពេលយោង។",
      ),
      zoneOpt(
        "zones",
        "Asia/Phnom_Penh,UTC,Europe/London,America/New_York,Australia/Sydney",
        "Comma separated list of time zones. The first one is the base.",
        "បញ្ជីតំបន់ម៉ោងចែកដោយក្បៀស។ តំបន់ដំបូងជាមូលដ្ឋាន។",
      ),
      REF,
      langOpt,
    ],
    s: [
      { input: "2026-01-15 09:00", zones: "Asia/Phnom_Penh,UTC,Europe/London,America/New_York" },
      { input: "2026-07-01 09:00", zones: "Europe/London,America/New_York,Asia/Kolkata,Australia/Lord_Howe,Pacific/Apia" },
    ],
    rel: ["cron-multi-time-zone-preview", "cron-time-zone-offset-calculator", "cron-time-zone-converter", "cron-time-zone-validator"],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const zs = zoneList(o, "zones", "Asia/Phnom_Penh,UTC,Europe/London,America/New_York");
      const t = text.trim() ? parseWhen(text.trim().split(/\r?\n/)[0], zs[0]) : readWhen(o, "from", zs[0], now());
      if (t === null) stop(["Not a date-time. Use 2026-01-15 09:00.", "មិនមែនកាលបរិច្ឆេទ-ម៉ោងទេ។ សូមប្រើ 2026-01-15 09:00។"]);
      const base = zs[0].offsetAt(t as number);
      return out(
        [
          `${say(["Moment", "ពេល"], lang)}: ${new Date(t as number).toISOString()}`,
          "",
          ...zs.map(
            (z) =>
              `${z.id.padEnd(24)} ${wallClock(t as number, z)}  ${offsetLabel(z.offsetAt(t as number))}  ${z === zs[0] ? "(base)" : `${(z.offsetAt(t as number) - base) / 3_600_000 >= 0 ? "+" : ""}${(z.offsetAt(t as number) - base) / 3_600_000} h`}`,
          ),
        ].join("\n"),
        "time-zone-comparison.txt",
        { zones: zs.length },
      );
    },
  }),
  "cron-multi-time-zone-preview": mk({
    kh: "កម្មវិធីមើលតំបន់ម៉ោងច្រើននៃ cron",
    ov: T(
      "Previews the next runs of a cron schedule and shows each run on the clock of several time zones at once.",
      "មើលការដំណើរការបន្ទាប់នៃកាលវិភាគ cron ជាមុន ហើយបង្ហាញការដំណើរការនីមួយៗលើនាឡិកានៃតំបន់ម៉ោងច្រើនក្នុងពេលតែមួយ។",
    ),
    use: T(
      "Use it for a schedule shared by teams in different countries, to see who is awake when it runs.",
      "ប្រើសម្រាប់កាលវិភាគរួមរបស់ក្រុមនៅប្រទេសផ្សេងៗ ដើម្បីមើលថាអ្នកណាភ្ញាក់ពេលវាដំណើរការ។",
    ),
    lim: TZ_LIMIT,
    opts: [
      exprOpt(),
      zoneOpt(
        "zones",
        "UTC,Asia/Phnom_Penh,Europe/London,America/New_York",
        "Comma separated time zones to display.",
        "តំបន់ម៉ោងចែកដោយក្បៀសដែលត្រូវបង្ហាញ។",
      ),
      tzOpt(),
      dialectOpt(),
      REF,
      countOpt(5, 100),
      seedOpt,
      langOpt,
    ],
    s: [
      X({ input: "0 9 * * 1-5", timezone: "Asia/Phnom_Penh", count: 3 }),
      X({ input: "30 14 * * *", zones: "UTC,America/Los_Angeles,Asia/Kolkata", count: 4 }),
    ],
    rel: ["cron-time-zone-comparison", "cron-time-zone-converter", "cron-next-n-executions-calculator", "cron-dst-transition-preview"],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const zs = zoneList(o, "zones", "UTC,Asia/Phnom_Penh,Europe/London,America/New_York");
      const rs = nextRuns(l.c, l.from, o.int("count", 5, 1, 100), { zone: l.zone });
      const res = [`Expression: ${l.expr}  (${l.zoneName})`, ""];
      for (const r of rs)
        res.push(
          `${r.local} ${r.offset}${r.flags.length ? "  [" + r.flags.join(",") + "]" : ""}`,
          ...zs.map((z) => `   ${z.id.padEnd(22)} ${wallClock(r.utc, z)} ${offsetLabel(z.offsetAt(r.utc))}`),
        );
      return out(res.join("\n"), "multi-time-zone-preview.txt", { runs: rs.length });
    },
  }),
  "cron-time-zone-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់តំបន់ម៉ោង cron",
    ov: T(
      "Checks time zone names (one per line): valid or not, current offset, whether the zone has daylight saving this year, and which cron dialects can use a zone name at all.",
      "ពិនិត្យឈ្មោះតំបន់ម៉ោង (មួយក្នុងមួយបន្ទាត់)៖ ត្រឹមត្រូវឬអត់ offset បច្ចុប្បន្ន តំបន់មានម៉ោងរដូវក្តៅឆ្នាំនេះឬអត់ និងគ្រាមភាសា cron ណាអាចប្រើឈ្មោះតំបន់។",
    ),
    use: T(
      "Use it before you paste a zone name into CRON_TZ, a Kubernetes timeZone or Cloud Scheduler: a typo there silently breaks a schedule.",
      "ប្រើមុនបិទភ្ជាប់ឈ្មោះតំបន់ទៅ CRON_TZ timeZone របស់ Kubernetes ឬ Cloud Scheduler៖ ការវាយខុសបំបែកកាលវិភាគដោយស្ងៀមស្ងាត់។",
    ),
    lim: T(
      `${TZ_LIMIT[0]} A name valid here may still be rejected by a platform whose tz database is older. Abbreviations such as EST or ICT are not IANA zones and are rejected.`,
      `${TZ_LIMIT[1]} ឈ្មោះដែលត្រឹមត្រូវនៅទីនេះអាចត្រូវវេទិកាបដិសេធ បើមូលដ្ឋានទិន្នន័យ tz របស់វាចាស់។ អក្សរកាត់ដូចជា EST ឬ ICT មិនមែនជាតំបន់ IANA ទេ ហើយត្រូវបដិសេធ។`,
    ),
    opts: [exprOpt("Time zone names, one per line.", "ឈ្មោះតំបន់ម៉ោង មួយក្នុងមួយបន្ទាត់។"), REF, langOpt],
    s: [
      { input: "Asia/Phnom_Penh\nEurope/London\nAmerica/Nowhere", from: FROM },
      { input: "EST\nUTC\n+07:00\nAustralia/Lord_Howe", from: FROM },
    ],
    rel: [
      "cron-time-zone-offset-calculator",
      "cron-tz-configuration-generator",
      "kubernetes-cronjob-time-zone-generator",
      "cron-time-zone-comparison",
    ],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const ref = readWhen(o, "from", UTC, now());
      const names = text
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 500);
      let bad = 0;
      const res = names.map((n) => {
        const z = /^[A-Za-z]+(?:\/[A-Za-z0-9_+-]+)+$|^UTC$/.test(n) || /^[+-]\d/.test(n) ? getZone(n) : null;
        if (!z) {
          bad += 1;
          return `${say(["INVALID", "មិនត្រឹមត្រូវ"], lang)}  ${n}${/^[A-Z]{3,4}$/.test(n) ? `  (${say(["abbreviations are not IANA zones", "អក្សរកាត់មិនមែនជាតំបន់ IANA ទេ"], lang)})` : ""}`;
        }
        return `${say(["OK", "ត្រឹមត្រូវ"], lang)}       ${n}  ${offsetLabel(z.offsetAt(ref))}  ${z.isFixed ? say(["fixed offset (not a named zone: CRON_TZ and Kubernetes need an IANA name)", "offset ថេរ (មិនមែនតំបន់មានឈ្មោះទេ CRON_TZ និង Kubernetes ត្រូវការឈ្មោះ IANA)"], lang) : hasDst(z, ref) ? say(["has daylight saving this year", "មានម៉ោងរដូវក្តៅឆ្នាំនេះ"], lang) : say(["no daylight saving this year", "គ្មានម៉ោងរដូវក្តៅឆ្នាំនេះ"], lang)}`;
      });
      return out(
        [`${names.length} ${say(["names", "ឈ្មោះ"], lang)}, ${bad} ${say(["invalid", "មិនត្រឹមត្រូវ"], lang)}`, "", ...res].join("\n"),
        "time-zone-validation.txt",
        { invalid: bad },
      );
    },
  }),
  "cron-time-zone-offset-calculator": mk({
    kh: "កម្មវិធីគណនា offset តំបន់ម៉ោង cron",
    ov: T(
      "Calculates the UTC offset of one or more zones on a given date and the difference in hours between the first zone and the others, including the standard and daylight offsets of the year.",
      "គណនា offset UTC នៃតំបន់មួយ ឬច្រើននៅកាលបរិច្ឆេទជាក់លាក់ និងភាពខុសគ្នាជាម៉ោងរវាងតំបន់ដំបូងនិងតំបន់ផ្សេង រួមទាំង offset ស្តង់ដារ និងរដូវក្តៅនៃឆ្នាំ។",
    ),
    use: T(
      "Use it to know how many hours to add or subtract when you move a schedule between zones.",
      "ប្រើដើម្បីដឹងថាត្រូវបូក ឬដកប៉ុន្មានម៉ោងពេលផ្លាស់ប្តូរកាលវិភាគរវាងតំបន់។",
    ),
    lim: TZ_LIMIT,
    opts: [
      exprOpt("Optional date-time of the calculation (empty uses the reference time).", "កាលបរិច្ឆេទ-ម៉ោងស្រេចចិត្តនៃការគណនា (ទទេ ប្រើពេលយោង)។"),
      zoneOpt(
        "zones",
        "Asia/Phnom_Penh,Europe/London,America/New_York",
        "Comma separated time zones. The first is the base.",
        "តំបន់ម៉ោងចែកដោយក្បៀស។ តំបន់ដំបូងជាមូលដ្ឋាន។",
      ),
      REF,
      langOpt,
    ],
    s: [
      { input: "2026-01-15 12:00", zones: "Asia/Phnom_Penh,Europe/London,America/New_York" },
      { input: "2026-07-15 12:00", zones: "UTC,Australia/Lord_Howe,Asia/Kolkata,Pacific/Apia" },
    ],
    rel: ["cron-time-zone-comparison", "cron-time-zone-converter", "cron-daylight-saving-time-analyzer", "cron-time-zone-validator"],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const zs = zoneList(o, "zones", "Asia/Phnom_Penh,Europe/London,America/New_York");
      const t = text.trim() ? parseWhen(text.trim().split(/\r?\n/)[0], UTC) : readWhen(o, "from", UTC, now());
      if (t === null) stop(["Not a date-time.", "មិនមែនកាលបរិច្ឆេទ-ម៉ោងទេ។"]);
      const at = t as number;
      const res = [`${say(["At", "នៅ"], lang)} ${new Date(at).toISOString()}:`, ""];
      for (const z of zs) {
        const y = new Date(at).getUTCFullYear();
        const offs = [...new Set([z.offsetAt(Date.UTC(y, 0, 1)), z.offsetAt(Date.UTC(y, 6, 1))])].sort((a, b) => a - b);
        res.push(
          `${z.id.padEnd(24)} ${offsetLabel(z.offsetAt(at))}  ${z === zs[0] ? "(base)" : `${(z.offsetAt(at) - zs[0].offsetAt(at)) / 3_600_000} h ${say(["from base", "ពីមូលដ្ឋាន"], lang)}`}   ${say(["offsets in", "offset ក្នុង"], lang)} ${y}: ${offs.map(offsetLabel).join(", ")}`,
        );
      }
      return out(res.join("\n"), "time-zone-offsets.txt");
    },
  }),
  "cron-daylight-saving-time-analyzer": mk({
    kh: "កម្មវិធីវិភាគម៉ោងរដូវក្តៅ cron",
    ov: T(
      "Lists the daylight saving changes of a zone in a year and, if you give a cron expression, counts the runs that are skipped, shifted or repeated because of them.",
      "រាយការប្តូរម៉ោងរដូវក្តៅនៃតំបន់ក្នុងមួយឆ្នាំ ហើយបើអ្នកផ្តល់កន្សោម cron រាប់ការដំណើរការដែលត្រូវរំលង រុញ ឬធ្វើម្តងទៀតដោយសារវា។",
    ),
    use: T(
      "Use it to see whether a nightly job at 02:30 survives the clock change in spring and autumn.",
      "ប្រើដើម្បីមើលថាការងារពេលយប់ម៉ោង 02:30 រួចផុតពីការប្តូរនាឡិកាពេលរដូវផ្ការីក និងរដូវស្លឹកឈើជ្រុះឬអត់។",
    ),
    lim: T(
      `${TZ_LIMIT[0]} What happens in a gap or fold depends on the scheduler; the tool uses the model of the chosen dialect, which is labelled in the output and is not a guarantee.`,
      `${TZ_LIMIT[1]} អ្វីដែលកើតឡើងក្នុងចន្លោះ ឬការបត់ អាស្រ័យលើ scheduler ឧបករណ៍ប្រើគំរូនៃគ្រាមភាសាដែលបានជ្រើស ដែលមានស្លាកក្នុងលទ្ធផល ហើយមិនមែនជាការធានាទេ។`,
    ),
    opts: [
      exprOpt("Optional cron expression to check against the changes.", "កន្សោម cron ស្រេចចិត្តដើម្បីពិនិត្យជាមួយការប្តូរ។"),
      tzOpt(),
      dialectOpt(),
      REF,
      numOpt("year", 0, 0, 9000, "Year to analyse (0 = year of the reference time).", "ឆ្នាំដែលត្រូវវិភាគ (0 = ឆ្នាំនៃពេលយោង)។"),
      seedOpt,
      langOpt,
    ],
    s: [
      X({ input: "30 2 * * *", timezone: "America/New_York", year: 2026 }),
      X({ input: "", timezone: "Australia/Lord_Howe", year: 2026 }),
    ],
    rel: [
      "cron-dst-transition-preview",
      "cron-ambiguous-local-time-detector",
      "cron-missing-local-time-detector",
      "cron-time-zone-schedule-generator",
    ],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => dstReport(o, text, "analysis"),
  }),
  "cron-dst-transition-preview": mk({
    kh: "កម្មវិធីមើលការប្តូរម៉ោងរដូវក្តៅ cron",
    ov: T(
      "Shows the runs of a schedule in the hours around each daylight saving change of a year, flagged as shifted, skipped or repeated.",
      "បង្ហាញការដំណើរការនៃកាលវិភាគក្នុងម៉ោងជុំវិញការប្តូរម៉ោងរដូវក្តៅនីមួយៗក្នុងមួយឆ្នាំ ដោយសម្គាល់ថារុញ រំលង ឬធ្វើម្តងទៀត។",
    ),
    use: T(
      "Use it to rehearse what your job does on the spring-forward and fall-back nights.",
      "ប្រើដើម្បីហាត់មើលថាការងារធ្វើអ្វីនៅយប់ប្តូរម៉ោងទៅមុខ និងថយក្រោយ។",
    ),
    lim: T(
      `${TZ_LIMIT[0]} The behaviour shown is the model of the dialect, not a guarantee of your platform.`,
      `${TZ_LIMIT[1]} អាកប្បកិរិយាដែលបង្ហាញជាគំរូនៃគ្រាមភាសា មិនមែនជាការធានារបស់វេទិកាអ្នកទេ។`,
    ),
    opts: [
      exprOpt(),
      tzOpt(),
      dialectOpt(),
      REF,
      numOpt("year", 0, 0, 9000, "Year to preview (0 = year of the reference time).", "ឆ្នាំដែលត្រូវមើល (0 = ឆ្នាំនៃពេលយោង)។"),
      seedOpt,
      langOpt,
    ],
    s: [
      X({ input: "30 2 * * *", timezone: "America/New_York", year: 2026 }),
      X({ input: "0 */1 * * *", timezone: "Europe/London", year: 2026 }),
    ],
    rel: [
      "cron-daylight-saving-time-analyzer",
      "cron-ambiguous-local-time-detector",
      "cron-missing-local-time-detector",
      "cron-multi-time-zone-preview",
    ],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => dstReport(o, text, "preview"),
  }),
  ...timezoneMoreTools,
};
