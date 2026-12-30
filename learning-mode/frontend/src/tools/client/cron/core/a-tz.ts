/* Helpers of the time zone tools: zone lists, offsets, daylight saving tables and moving a schedule between zones. */
import type { Opts } from "../../shared/opts";
import { T } from "./a-kit";
import { DIALECTS } from "./cron-dialects";
import { canonical } from "./cron-format";
import { fmtRun, langOf, loadCron, readWhen, stop, say, shiftSchedule, strOpt, type Lang } from "./cron-common";
import { now } from "./clock";
import { daySlots, dayMatches, runsBetween } from "./cron-next";
import { out } from "./spec";
import type { Cron } from "./cron-parse";
import { getZone, offsetLabel, wallClock, UTC, type Zone } from "./cron-zone";
import type { CronOption, Pair } from "./spec";

export const zoneOpt = (name: string, def: string, en: string, kh: string): CronOption => strOpt(name, def, en, kh);

export function namedZone(o: Opts, name: string, def: string): Zone {
  const v = (o.str(name, def) ?? def).trim() || def;
  const z = getZone(v);
  if (!z)
    stop([
      `"${v}" is not a known time zone. Use an IANA name such as Asia/Phnom_Penh or a fixed offset such as +07:00.`,
      `"${v}" មិនមែនជាតំបន់ម៉ោងដែលស្គាល់ទេ។ សូមប្រើឈ្មោះ IANA ដូចជា Asia/Phnom_Penh ឬ offset ថេរដូចជា +07:00។`,
    ]);
  return z as Zone;
}

export function zoneList(o: Opts, name: string, def: string, max = 12): Zone[] {
  const names = (o.str(name, def) ?? def)
    .split(/[,;\n]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (names.length > max) stop([`At most ${max} time zones.`, `អតិបរមា ${max} តំបន់ម៉ោង។`]);
  return names.map((n) => {
    const z = getZone(n);
    if (!z) stop([`"${n}" is not a known time zone.`, `"${n}" មិនមែនជាតំបន់ម៉ោងដែលស្គាល់ទេ។`]);
    return z as Zone;
  });
}

export const hasDst = (z: Zone, ref: number): boolean => {
  const y = new Date(ref).getUTCFullYear();
  return z.transitionsIn(Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1)).length > 0;
};

export function transitionTable(z: Zone, year: number): string[] {
  return z.transitionsIn(Date.UTC(year, 0, 1), Date.UTC(year + 1, 0, 1)).map((t) => {
    const kind = t.after > t.before ? "forward (clock jumps ahead, one local hour is skipped)" : "back (clock repeats an hour)";
    return `${wallClock(t.at, UTC)}Z  ${offsetLabel(t.before)} -> ${offsetLabel(t.after)}  ${kind}   local before: ${wallClock(t.at, z)}`;
  });
}

export function zoneSummary(z: Zone, ref: number, lang: Lang): string[] {
  const y = new Date(ref).getUTCFullYear();
  const tr = z.transitionsIn(Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1));
  return [
    `${z.id}: ${offsetLabel(z.offsetAt(ref))} ${say(["at the reference time", "ត្រង់ម៉ោងយោង"], lang)}`,
    `  ${tr.length ? say([`daylight saving: ${tr.length} change(s) in ${y}`, `ម៉ោងរដូវក្តៅ៖ ប្តូរ ${tr.length} ដងក្នុង ${y}`], lang) : say([`no daylight saving change in ${y}`, `គ្មានការប្តូរម៉ោងរដូវក្តៅក្នុង ${y}`], lang)}`,
  ];
}

export const DST_WARN: Pair = [
  "One of the zones uses daylight saving time, so the offset between them changes during the year. A single cron expression cannot follow it: use a scheduler that supports a time zone (CRON_TZ, spring zone, Kubernetes timeZone, Cloud Scheduler) instead of converting to UTC.",
  "តំបន់ម៉ោងមួយប្រើម៉ោងរដូវក្តៅ ដូច្នេះចន្លោះរវាងពួកវាប្តូរក្នុងអំឡុងឆ្នាំ។ កន្សោម cron តែមួយមិនអាចតាមវាបានទេ សូមប្រើ scheduler ដែលគាំទ្រតំបន់ម៉ោង (CRON_TZ, zone របស់ spring, timeZone របស់ Kubernetes, Cloud Scheduler) ជំនួសការបម្លែងទៅ UTC។",
];

export interface MovedSchedule {
  lines: string[];
  ok: boolean;
}

/** Re-expresses the time of day of a schedule from one zone in another. One block per distinct offset difference during the year. */
export function moveSchedule(c: Cron, from: Zone, to: Zone, ref: number, lang: Lang): MovedSchedule {
  const y = new Date(ref).getUTCFullYear();
  const probes = [ref, Date.UTC(y, 0, 15, 12), Date.UTC(y, 6, 15, 12)];
  const deltas = new Map<number, number>();
  for (const t of probes) {
    const d = (to.offsetAt(t) - from.offsetAt(t)) / 60_000;
    if (!deltas.has(d)) deltas.set(d, t);
  }
  const lines: string[] = [];
  let ok = true;
  for (const [delta, probe] of deltas) {
    const r = shiftSchedule(c, delta);
    const label = `${delta >= 0 ? "+" : "-"}${Math.floor(Math.abs(delta) / 60)}h${Math.abs(delta) % 60 ? `${Math.abs(delta) % 60}m` : ""}`;
    if (!r.ok) {
      ok = false;
      lines.push(`${say(["Cannot convert", "មិនអាចបម្លែង"], lang)} (${label}): ${say(r.reason, lang)}`);
      continue;
    }
    lines.push(
      `${deltas.size > 1 ? `${say(["Offset difference", "ភាពខុសគ្នា offset"], lang)} ${label} (${say(["in effect on", "មានសុពលភាពនៅ"], lang)} ${wallClock(probe, UTC).slice(0, 10)}):` : `${say(["Offset difference", "ភាពខុសគ្នា offset"], lang)} ${label}:`}`,
    );
    for (const p of r.parts)
      lines.push(
        `  ${p.expr}${p.dayShift ? `   (${say(["lands on the", "ធ្លាក់លើ"], lang)} ${p.dayShift > 0 ? say(["next day", "ថ្ងៃបន្ទាប់"], lang) : say(["previous day", "ថ្ងៃមុន"], lang)})` : ""}`,
      );
    for (const n of r.notes) lines.push(`  - ${say(n, lang)}`);
  }
  if (deltas.size > 1) lines.push("", say(DST_WARN, lang));
  return { lines, ok };
}

export const TZ_LIMIT = T(
  "Uses the time zone data of your browser (Intl) and the IANA names it knows, so very new or renamed zones may differ by browser version. Offsets and daylight saving rules for far-future dates assume today's rules: governments change them. Nothing is executed.",
  "ប្រើទិន្នន័យតំបន់ម៉ោងរបស់កម្មវិធីរុករក (Intl) និងឈ្មោះ IANA ដែលវាស្គាល់ ដូច្នេះតំបន់ថ្មី ឬប្តូរឈ្មោះអាចខុសតាមកំណែ browser។ Offset និងច្បាប់ម៉ោងរដូវក្តៅសម្រាប់កាលបរិច្ឆេទអនាគតឆ្ងាយសន្មតថាជាច្បាប់ថ្ងៃនេះ ដោយសារអាជ្ញាធរអាចប្តូរវា។ គ្មានអ្វីដំណើរការទេ។",
);
export const TZ_REFS = ["iana-tz", "mdn-intl-datetimeformat", "man-crontab-5"];
export const dialectTzSupport = (id: keyof typeof DIALECTS): Pair =>
  DIALECTS[id].tz === "none" ? ["no time zone support (UTC only)", "មិនគាំទ្រតំបន់ម៉ោង (UTC ប៉ុណ្ណោះ)"] : ["supports a time zone", "គាំទ្រតំបន់ម៉ោង"];
export { canonical };

export function dstReport(o: Opts, text: string, kind: "analysis" | "preview" | "gap" | "fold") {
  const lang = langOf(o);
  const hasExpr = text.trim().length > 0;
  const l = hasExpr ? loadCron(o, text) : null;
  const zone = l ? l.zone : namedZone(o, "timezone", "America/New_York");
  const ref = l ? l.from : readWhen(o, "from", zone, now());
  const year = o.int("year", 0, 0, 9000) || new Date(ref).getUTCFullYear();
  const tr = zone.transitionsIn(Date.UTC(year, 0, 1), Date.UTC(year + 1, 0, 1));
  const res = [
    `${zone.id}, ${year}`,
    ...(l ? [`${say(["Expression", "កន្សោម"], lang)}: ${l.expr}  (${l.dialect})`] : []),
    "",
  ];
  if (!tr.length)
    res.push(
      say(
        [
          `No daylight saving change in ${year}: nothing is skipped or repeated.`,
          `គ្មានការប្តូរម៉ោងរដូវក្តៅក្នុង ${year} គ្មានអ្វីត្រូវរំលង ឬធ្វើម្តងទៀតទេ។`,
        ],
        lang,
      ),
    );
  let affected = 0;
  for (const t of tr) {
    const forward = t.after > t.before;
    if (kind === "gap" && !forward) continue;
    if (kind === "fold" && forward) continue;
    res.push(
      `${wallClock(t.at, UTC)}Z  ${offsetLabel(t.before)} -> ${offsetLabel(t.after)}  ${forward ? say(["clock jumps forward: local times in the gap do not exist", "នាឡិកាលោតទៅមុខ៖ ម៉ោងក្នុងចន្លោះមិនមាន"], lang) : say(["clock goes back: local times in the overlap happen twice", "នាឡិកាថយក្រោយ៖ ម៉ោងក្នុងការត្រួតគ្នាកើតឡើងពីរដង"], lang)}`,
    );
    const lo = forward ? t.at + t.before : t.at + t.after;
    const hi = forward ? t.at + t.after : t.at + t.before;
    res.push(
      `   ${say(["local interval", "ចន្លោះម៉ោងក្នុងតំបន់"], lang)}: ${new Date(lo).toISOString().slice(0, 16).replace("T", " ")} - ${new Date(hi).toISOString().slice(11, 16)}`,
    );
    if (l) {
      const slots = daySlots(l.c);
      const d = new Date(lo);
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const day = d.getUTCDate();
      const inRange = dayMatches(l.c, y, m, day)
        ? slots.filter((s) => lo <= Date.UTC(y, m - 1, day) + s * 1000 && Date.UTC(y, m - 1, day) + s * 1000 < hi)
        : [];
      const { runs } = runsBetween(l.c, t.at - 6 * 3_600_000, t.at + 6 * 3_600_000, 200, { zone });
      if (inRange.length) affected += 1;
      res.push(
        `   ${inRange.length ? say([`${inRange.length} scheduled time(s) fall into the ${forward ? "gap" : "overlap"}`, `${inRange.length} ម៉ោងតាមកាលវិភាគធ្លាក់ក្នុង${forward ? "ចន្លោះ" : "ការត្រួតគ្នា"}`], lang) : say(["this schedule is not affected", "កាលវិភាគនេះមិនរងផលប៉ះពាល់ទេ"], lang)}`,
      );
      if (kind !== "analysis" || inRange.length) for (const r of runs.slice(0, 12)) res.push(`     ${fmtRun(r, lang, false)}`);
    }
  }
  if (l && tr.length)
    res.push(
      "",
      say([`${affected} of ${tr.length} change(s) touch this schedule.`, `${affected} ក្នុង ${tr.length} ការប្តូរប៉ះពាល់កាលវិភាគនេះ។`], lang),
      "",
    );
  return out(res.filter((x) => x !== "").join("\n"), `dst-${kind}.txt`, { transitions: tr.length, affected });
}
