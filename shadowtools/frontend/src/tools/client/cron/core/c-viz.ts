/* Helpers of the visualization and testing tools: schedule window, SVG building blocks and the HTML page with a text alternative.
 * Output is plain SVG inside HTML (no script, no external resource). Every user text is escaped. Nothing is executed. */
import type { Opts } from "../../shared/opts";
import { out, pick, selD, txt, num, isKh, invalid, type CronOption, type Pair } from "./c-kit";
import { cronOf, isoUtc, parseWhen, zoneOf } from "./c-engine";
import { now } from "./clock";
import { khHeader } from "./c-log";
import { DIALECT_IDS, type DialectId } from "./cron-dialects";
import { MAX_RUNS, runsBetween, countRuns, type Run } from "./cron-next";
import { localToInstants, type Zone } from "./cron-zone";
import type { Cron } from "./cron-parse";

export const DAY = 86_400_000;
export const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
export const T = (en: string, kh: string): string => pick([en, kh] as Pair);

export const VIZ_LIMIT: Pair = [
  "Everything is computed from the expression with the shared schedule engine (at most 1,000 runs and 100 years per calculation; larger counts use exact day-by-day counting). Zone rules come from the browser's IANA data. It shows what the expression means: a daemon may treat DST gaps, DST repeats, day-of-month plus day-of-week and special characters differently, and nothing is executed. The picture comes with a text alternative.",
  "ទាំងអស់ត្រូវបានគណនាពីកន្សោមដោយម៉ាស៊ីនកាលវិភាគរួម (យ៉ាងច្រើន 1,000 ដង និង 100 ឆ្នាំក្នុងការគណនាមួយ៖ ចំនួនធំជាងប្រើការរាប់ថ្ងៃទល់នឹងថ្ងៃតាមត្រឹមត្រូវ)។ ច្បាប់ល្វែងម៉ោងមកពីទិន្នន័យ IANA របស់កម្មវិធីរុករក។ វាបង្ហាញអត្ថន័យនៃកន្សោម៖ daemon អាចដោះស្រាយគម្លាត DST ការធ្វើម្តងទៀតនៃ DST ថ្ងៃក្នុងខែបូកថ្ងៃក្នុងសប្តាហ៍ និងតួអក្សរពិសេសខុសគ្នា ហើយគ្មានអ្វីត្រូវបានដំណើរការទេ។ រូបភាពមកជាមួយអត្ថបទជំនួស។",
];
export const limitWith = (en: string, kh: string): Pair => [`${en} ${VIZ_LIMIT[0]}`, `${kh} ${VIZ_LIMIT[1]}`];

export const SCHEDULE = txt("schedule", "*/15 9-17 * * 1-5", ["The cron expression.", "កន្សោម cron។"]);
export const DIALECT = selD("dialect", DIALECT_IDS, "unix", [
  "Dialect of the expression (unix = 5 fields, quartz/spring = 6 or 7 fields ...).",
  "Dialect នៃកន្សោម (unix = 5 វាល quartz/spring = 6 ឬ 7 វាល ...)។",
]);
export const ZONE = txt("scheduleZone", "UTC", [
  "IANA time zone in which the schedule is read, e.g. Asia/Phnom_Penh.",
  "ល្វែងម៉ោង IANA ដែលកាលវិភាគត្រូវបានអាន ឧទាហរណ៍ Asia/Phnom_Penh។",
]);
export const FROM = txt("from", "", ["Start of the window (ISO 8601, UTC). Empty = now.", "ការចាប់ផ្តើមនៃបង្អួច (ISO 8601 UTC)។ ទទេ = ឥឡូវ។"]);
export const SCHED_OPTS: CronOption[] = [SCHEDULE, DIALECT, ZONE, FROM];
export const DAYS = (def: number, max = 366): CronOption => num("days", def, ["Length of the window in days.", "ប្រវែងបង្អួចជាថ្ងៃ។"], 1, max);

export interface Win {
  cron: Cron;
  zone: Zone;
  expr: string;
  from: number;
  to: number;
}

/** Reads the schedule options. `align` moves the start back to the start of the local day. */
export function win(o: Opts, days: number, align = false, fromOverride?: number, exprOverride?: string): Win {
  const expr = (exprOverride ?? o.str("schedule", "") ?? "").trim();
  const cron = cronOf(expr, (o.str("dialect", "unix") ?? "unix") as DialectId);
  const zone = zoneOf(o.str("scheduleZone", "UTC") ?? "UTC");
  const f = (o.str("from", "") ?? "").trim();
  let from = fromOverride ?? (f ? parseWhen(f, now(), "from") : now());
  if (align) from = dayStart(zone, from);
  return { cron, zone, expr, from, to: from + days * DAY };
}

export function dayStart(zone: Zone, ms: number): number {
  const local = ms + zone.offsetAt(ms);
  const d0 = Math.floor(local / DAY) * DAY;
  return localToInstants(zone, d0).instants[0] ?? d0 - zone.offsetAt(d0);
}
/** Start of the local day that is `n` calendar days after the local day of `ms`. */
export function addDays(zone: Zone, ms: number, n: number): number {
  const local = ms + zone.offsetAt(ms);
  const d0 = Math.floor(local / DAY) * DAY + n * DAY;
  return localToInstants(zone, d0).instants[0] ?? d0 - zone.offsetAt(d0);
}
export const localParts = (ms: number, zone: Zone): { y: number; mo: number; d: number; h: number; mi: number; dow: number } => {
  const d = new Date(ms + zone.offsetAt(ms));
  return {
    y: d.getUTCFullYear(),
    mo: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    h: d.getUTCHours(),
    mi: d.getUTCMinutes(),
    dow: d.getUTCDay(),
  };
};

export function runsOf(w: Win, cap = MAX_RUNS): { runs: Run[]; truncated: boolean } {
  return runsBetween(w.cron, w.from, w.to, cap, { zone: w.zone });
}
export const countIn = (w: Win, from: number, to: number): number => countRuns(w.cron, from, to, { zone: w.zone });

export const DOW_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DOW_KH = ["អា", "ច", "អ", "ពុ", "ព្រ", "សុ", "ស"];
export const MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MON_KH = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];
export const dowName = (i: number): string => (isKh() ? DOW_KH : DOW_EN)[i];
export const monName = (i: number): string => (isKh() ? MON_KH : MON_EN)[i];

// ------------------------------------------------------------------------------------------------- svg
const FONT = 'font-family="system-ui, sans-serif"';
export function svgDoc(w: number, h: number, title: string, desc: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-labelledby="t d"><title id="t">${esc(title)}</title><desc id="d">${esc(desc)}</desc><rect width="${w}" height="${h}" fill="#ffffff"/>${body}</svg>`;
}
export const svgText = (x: number, y: number, s: string, size = 11, anchor = "start", fill = "#1f2937"): string =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="${fill}" ${FONT}>${esc(s)}</text>`;
export const svgRect = (x: number, y: number, w: number, h: number, fill: string, extra = ""): string =>
  `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0, w).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" fill="${fill}" ${extra}/>`;
export const svgLine = (x1: number, y1: number, x2: number, y2: number, stroke = "#d1d5db"): string =>
  `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="1"/>`;
/** Light to dark blue; 0 is a pale grey. */
export const shade = (v: number, max: number): string =>
  v <= 0 || max <= 0 ? "#f3f4f6" : `hsl(217, 85%, ${Math.round(92 - 58 * Math.min(1, v / max))}%)`;

export function barChart(title: string, labels: string[], values: number[], opts: { w?: number; h?: number } = {}): string {
  const w = opts.w ?? Math.max(360, labels.length * 26 + 70);
  const h = opts.h ?? 220;
  const left = 44;
  const top = 24;
  const base = h - 34;
  const max = Math.max(1, ...values);
  const bw = (w - left - 12) / Math.max(1, labels.length);
  let b =
    svgText(left, 14, title, 12) +
    svgLine(left, base, w - 8, base, "#9ca3af") +
    svgText(left - 6, base, "0", 10, "end") +
    svgText(left - 6, top + 8, String(max), 10, "end");
  values.forEach((v, i) => {
    const bh = (v / max) * (base - top);
    b += `<rect x="${(left + i * bw + 2).toFixed(1)}" y="${(base - bh).toFixed(1)}" width="${Math.max(0, bw - 4).toFixed(1)}" height="${bh.toFixed(1)}" fill="#2563eb"><title>${esc(`${labels[i]}: ${v}`)}</title></rect>`;
    b += svgText(left + i * bw + bw / 2, base + 13, labels[i], 9, "middle");
  });
  return svgDoc(w, h, title, `${title}: ${labels.map((l, i) => `${l} ${values[i]}`).join(", ")}`, b);
}

export function heatGrid(title: string, rowLabels: string[], colLabels: string[], values: number[][], cell = 18): string {
  const left = 44;
  const top = 34;
  const w = left + colLabels.length * cell + 10;
  const h = top + rowLabels.length * cell + 24;
  const max = Math.max(1, ...values.flat());
  let b = svgText(left, 14, title, 12);
  colLabels.forEach((c, i) => {
    if (colLabels.length <= 31 || i % 2 === 0) b += svgText(left + i * cell + cell / 2, top - 6, c, 9, "middle");
  });
  rowLabels.forEach((r, j) => {
    b += svgText(left - 6, top + j * cell + cell * 0.7, r, 10, "end");
    colLabels.forEach((c, i) => {
      const v = values[j][i];
      b += `<rect x="${left + i * cell}" y="${top + j * cell}" width="${cell - 1}" height="${cell - 1}" fill="${shade(v, max)}"><title>${esc(`${r} ${c}: ${v}`)}</title></rect>`;
    });
  });
  b += svgText(left, h - 6, `max ${max}`, 10);
  return svgDoc(w, h, title, `${title}. ${rowLabels.length} rows by ${colLabels.length} columns, highest value ${max}.`, b);
}

/** Lanes of spans on a time axis [from, to]: lanes = [{label, spans:[[start,end]]}]. */
export function laneChart(
  title: string,
  from: number,
  to: number,
  lanes: { label: string; spans: [number, number][] }[],
  zone: Zone,
  w = 760,
): string {
  const left = 120;
  const top = 30;
  const lane = 22;
  const h = top + lanes.length * lane + 30;
  const span = Math.max(1, to - from);
  const X = (t: number) => left + ((Math.min(Math.max(t, from), to) - from) / span) * (w - left - 12);
  let b = svgText(left, 14, title, 12);
  const ticks = 6;
  for (let i = 0; i <= ticks; i += 1) {
    const t = from + (span * i) / ticks;
    const lp = localParts(t, zone);
    b +=
      svgLine(X(t), top - 4, X(t), h - 24) +
      svgText(
        X(t),
        h - 10,
        span >= 3 * DAY
          ? `${lp.mo}-${String(lp.d).padStart(2, "0")}`
          : `${String(lp.h).padStart(2, "0")}:${String(lp.mi).padStart(2, "0")}`,
        9,
        "middle",
      );
  }
  lanes.forEach((l, j) => {
    b += svgText(left - 6, top + j * lane + 14, l.label.slice(0, 18), 10, "end");
    for (const [s, e] of l.spans)
      b += `<rect x="${X(s).toFixed(1)}" y="${top + j * lane + 3}" width="${Math.max(2, X(e) - X(s)).toFixed(1)}" height="${lane - 8}" fill="#2563eb" fill-opacity="0.75"/>`;
  });
  return svgDoc(w, h, title, `${title}: ${lanes.map((l) => `${l.label} ${l.spans.length} spans`).join("; ")}.`, b);
}

export function htmlTable(head: string[], rows: (string | number)[][], max = 300): string {
  const shown = rows.slice(0, max);
  return `<table><thead><tr>${head.map((h) => `<th>${esc(isKh() ? khHeader(h) : h)}</th>`).join("")}</tr></thead><tbody>${shown.map((r) => `<tr>${r.map((c) => `<td>${esc(String(c))}</td>`).join("")}</tr>`).join("")}</tbody></table>${rows.length > max ? `<p>${esc(T(`Showing ${max} of ${rows.length} rows.`, `បង្ហាញ ${max} ពី ${rows.length} ជួរ។`))}</p>` : ""}`;
}

/** The result page: heading, summary, figure (SVG) and a text alternative table. */
export function page(
  title: string,
  summary: string[],
  svg: string,
  altHead: string[],
  altRows: (string | number)[][],
  notes: string[] = [],
): string {
  return [
    `<section>`,
    `<h2>${esc(title)}</h2>`,
    ...summary.map((s) => `<p>${esc(s)}</p>`),
    svg ? `<figure>${svg}<figcaption>${esc(title)}</figcaption></figure>` : "",
    altRows.length || altHead.length ? `<h3>${esc(T("Text alternative", "អត្ថបទជំនួស"))}</h3>${htmlTable(altHead, altRows)}` : "",
    ...notes.map((n) => `<p><small>${esc(n)}</small></p>`),
    `</section>`,
  ].join("\n");
}

export const viz = (html: string, name: string, meta: Record<string, unknown> = {}) => out(html, `${name}.html`, meta, "text/html");
export { isoUtc, invalid };
