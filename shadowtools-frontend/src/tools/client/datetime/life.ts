/* Date & Time Tools - everyday time and astronomy (5), ported from time_life.py. */
import { ClientToolError, choice, optStr, type Options, type ReportData } from "../shared/report";
import { addDays, daysInMonth, diffDays, isLeap, toOrdinal, weekday, type Ymd } from "../shared/dates";
import { pyRound, timedeltaOf, totalSeconds } from "../shared/py";
import { UTC, addSeconds, atZone, hm, isoDate, naiveFromEpoch, naiveOf, nowUtc, stamp, stampNaive, toZone, tzIn, wall, ymdOf, type Aware, type Naive } from "../shared/tz";
import { MONTHS, WEEKDAYS, intOpt, isoYmd, parseDate, parseDt, parseTime, yearIn } from "./common";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const MAX_BLOCKS = 100;
const pad = (n: number) => String(n).padStart(2, "0");

// ------------------------------------------------------------------------------------------------- period progress
function period(name: string, start: Ymd, days: number, at: Naive): ReportData {
  const total = days * 86400;
  const done = totalSeconds((at.ord - toOrdinal(start)) * 86400 + at.sec, at.us);
  const pct = Math.max(0, Math.min(100, (done / total) * 100));
  const dayNo = at.ord - toOrdinal(start) + 1;
  const end = addDays(start, days - 1);
  return {
    period: name, starts: isoYmd(start), ends: isoYmd(end), dayNumber: dayNo, totalDays: days, percentElapsed: pyRound(pct, 2),
    percentRemaining: pyRound(100 - pct, 2), daysRemaining: days - dayNo,
  };
}

export function periodProgressCalculator(o: Options): ReportData {
  const raw = (optStr(o, "date", "") ?? "").trim();
  const at = raw ? parseDt(raw, "the date", [0, 0, 0]) : (() => {
    const w = wall(nowUtc());
    return { ...w, us: 0 };
  })();
  const sunday = choice(o, "weekStart", ["monday", "sunday"], "monday") === "sunday";
  const d = ymdOf(at);
  let rows: ReportData[];
  try {
    const wk0 = addDays(d, -(sunday ? (weekday(d) + 1) % 7 : weekday(d)));
    const q0m = Math.floor((d.m - 1) / 3) * 3 + 1;
    const qdays = [q0m, q0m + 1, q0m + 2].reduce((s, m) => s + daysInMonth(d.y, m), 0);
    rows = [
      period("Week", wk0, 7, at), period("Month", { y: d.y, m: d.m, d: 1 }, daysInMonth(d.y, d.m), at), period("Quarter", { y: d.y, m: q0m, d: 1 }, qdays, at),
      period("Year", { y: d.y, m: 1, d: 1 }, isLeap(d.y) ? 366 : 365, at),
    ];
  } catch {
    throw E("INVALID_DATE", "That date is too close to the start of year 1 for a week to be worked out.");
  }
  const y = rows[3];
  return {
    answer: `${y.percentElapsed}% of ${d.y} has passed, ${y.daysRemaining} days left`, date: stampNaive(at), weekday: WEEKDAYS[weekday(d)],
    weekPercent: rows[0].percentElapsed, monthPercent: rows[1].percentElapsed, quarterPercent: rows[2].percentElapsed, yearPercent: y.percentElapsed,
    daysLeftInYear: y.daysRemaining, periods: rows,
  };
}

// ------------------------------------------------------------------------------------------------- sleep cycles
export function sleepCycleBedtimeCalculator(o: Options): ReportData {
  const mode = choice(o, "mode", ["bedtime", "wakeup"], "bedtime");
  const t = parseTime(optStr(o, "time", "") ?? "", "the time");
  const fall = intOpt(o, "fallAsleepMinutes", "minutes to fall asleep", 15, 0, 120) || 0;
  const cyc = intOpt(o, "cycleMinutes", "sleep cycle length", 90, 60, 120) || 90;
  const base = naiveOf({ y: 2000, m: 1, d: 2 }, t[0], t[1]);
  const rows = [7, 6, 5, 4, 3].map((n) => {
    const sleep = n * cyc;
    const at = mode === "bedtime" ? addSeconds(base, -(sleep + fall) * 60) : addSeconds(base, (fall + sleep) * 60);
    const day = at.ord - base.ord;
    return {
      cycles: n, sleepHours: pyRound(sleep / 60, 2), time: hm(at), day: day === 0 ? "same day" : day < 0 ? "the day before" : "the next day",
      quality: sleep >= 420 && sleep <= 540 ? "best (7 to 9 hours)" : sleep >= 360 ? "ok" : "short",
    };
  });
  const best = rows.find((r) => r.cycles === 5)!;
  const tt = `${pad(t[0])}:${pad(t[1])}`;
  return {
    answer: mode === "bedtime"
      ? `For a ${tt} wake-up, go to bed at ${rows[1].time} (6 cycles) or ${best.time} (5 cycles)`
      : `If you go to bed at ${tt}, wake up at ${rows[1].time} (6 cycles) or ${best.time} (5 cycles)`,
    mode: mode === "bedtime" ? "bedtimes for a wake-up time" : "wake-up times for a bedtime", inputTime: tt, minutesToFallAsleep: fall, cycleMinutes: cyc,
    options: rows, note: "A general guide for adults, not medical advice. Sleep needs differ from person to person.",
  };
}

// ------------------------------------------------------------------------------------------------- work blocks
export function workScheduleBlockBuilder(o: Options): ReportData {
  const t = parseTime(optStr(o, "startTime", "") ?? "", "the start time");
  const sess = intOpt(o, "sessionMinutes", "the session length", 50, 5, 480) || 50;
  const brk = intOpt(o, "breakMinutes", "the break length", 10, 0, 240) || 0;
  const n = intOpt(o, "blocks", "the number of blocks", 4, 1, MAX_BLOCKS) || 1;
  const every = intOpt(o, "longBreakEvery", "long break after every N blocks", 0, 0, MAX_BLOCKS) || 0;
  const longb = intOpt(o, "longBreakMinutes", "the long break length", 30, 0, 480) || 0;
  const start0 = naiveOf({ y: 2000, m: 1, d: 1 }, t[0], t[1]);
  let cur = start0;
  const rows: ReportData[] = [];
  let work = 0;
  const st = (x: Naive) => {
    const k = x.ord - start0.ord;
    return hm(x) + (k ? ` (+${k}d)` : "");
  };
  for (let i = 1; i <= n; i++) {
    let end = addSeconds(cur, sess * 60);
    rows.push({ no: rows.length + 1, type: `Work ${i}`, start: st(cur), end: st(end), minutes: sess });
    work += sess;
    cur = end;
    if (i < n) {
      const isLong = !!every && i % every === 0;
      const m = isLong ? longb : brk;
      if (m) {
        end = addSeconds(cur, m * 60);
        rows.push({ no: rows.length + 1, type: isLong && longb ? "Long break" : "Break", start: st(cur), end: st(end), minutes: m });
        cur = end;
      }
    }
  }
  const total = Math.floor(((cur.ord - start0.ord) * 86400 + cur.sec - start0.sec) / 60);
  return {
    answer: `${n} work blocks from ${pad(t[0])}:${pad(t[1])} to ${st(cur)} (${work} minutes of work)`, startTime: `${pad(t[0])}:${pad(t[1])}`, endTime: st(cur),
    workBlocks: n, workMinutes: work, breakMinutes: total - work, totalMinutes: total, totalHours: pyRound(total / 60, 2), schedule: rows,
  };
}

// ------------------------------------------------------------------------------------------------- astronomy
function deltaT(y: number): number {
  if (y < 1900 || y > 2150) {
    const u = (y - 1820) / 100;
    return -20 + 32 * u * u;
  }
  let t: number;
  if (y < 1920) {
    t = y - 1900;
    return -2.79 + 1.494119 * t - 0.0598939 * t ** 2 + 0.0061966 * t ** 3 - 0.000197 * t ** 4;
  }
  if (y < 1941) {
    t = y - 1920;
    return 21.2 + 0.84493 * t - 0.0761 * t ** 2 + 0.0020936 * t ** 3;
  }
  if (y < 1961) {
    t = y - 1950;
    return 29.07 + 0.407 * t - t ** 2 / 233 + t ** 3 / 2547;
  }
  if (y < 1986) {
    t = y - 1975;
    return 45.45 + 1.067 * t - t ** 2 / 260 - t ** 3 / 718;
  }
  if (y < 2005) {
    t = y - 2000;
    return 63.86 + 0.3345 * t - 0.060374 * t ** 2 + 0.0017275 * t ** 3 + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5;
  }
  t = y - 2000;
  return 62.92 + 0.32217 * t + 0.005589 * t * t;
}

const A = [485, 203, 199, 182, 156, 136, 77, 74, 70, 58, 52, 50, 45, 44, 29, 18, 17, 16, 14, 12, 12, 12, 9, 8];
const B = [324.96, 337.23, 342.08, 27.85, 73.14, 171.52, 222.54, 296.72, 243.58, 119.81, 297.17, 21.02, 247.54, 325.15, 60.93, 155.12, 288.79, 198.04, 199.76, 95.39, 287.11, 320.81, 227.73, 15.45];
const C = [1934.136, 32964.467, 20.186, 445267.112, 45036.886, 22518.443, 65928.934, 3034.906, 9037.513, 33718.147, 150.678, 2281.226, 29929.562, 31555.956, 4443.417, 67555.328, 4562.452, 62894.029,
  31436.921, 14577.848, 31931.756, 34777.259, 1222.114, 16859.074];
const NEW = [[2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057], [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003],
  [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078], [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032]];
const OLD = [[1721139.29189, 365242.1374, 0.06134, 0.00111, -0.00071], [1721233.25401, 365241.72562, -0.05323, 0.00907, 0.00025],
  [1721325.70455, 365242.49558, -0.11677, -0.00297, 0.00074], [1721414.39987, 365242.88257, -0.00769, -0.00933, -0.00006]];
const rad = (x: number) => (x * Math.PI) / 180;

export function seasonJd(year: number, k: number): number {
  const isNew = year >= 1000;
  const y = isNew ? (year - 2000) / 1000 : year / 1000;
  const [a, b, c, d, e] = (isNew ? NEW : OLD)[k];
  const jde0 = a + b * y + c * y ** 2 + d * y ** 3 + e * y ** 4;
  const t = (jde0 - 2451545.0) / 36525;
  const w = rad(35999.373 * t - 2.47);
  const dl = 1 + 0.0334 * Math.cos(w) + 0.0007 * Math.cos(2 * w);
  let s = 0;
  for (let i = 0; i < A.length; i++) s += A[i] * Math.cos(rad(B[i] + C[i] * t));
  const jde = jde0 + (0.00001 * s) / dl;
  return jde - deltaT(year + (k * 3 + 2.5) / 12) / 86400;
}

export function jdToDt(jd: number): Aware {
  try {
    const [s, us] = timedeltaOf(jd - 2440587.5, 86400e6);
    return atZone(s, us, UTC);
  } catch {
    throw E("INVALID_DATE", "That year is outside the supported range (1 to 9999).");
  }
}

const diffDaysF = (a: Aware, b: Aware) => totalSeconds(a.epoch - b.epoch, a.us - b.us) / 86400;

export function solsticeEquinoxFinder(o: Options): ReportData {
  const year = yearIn(o, "year", "the year");
  const [zname, ztz] = tzIn(optStr(o, "zone", "UTC") || "UTC");
  const names: [string, string, string][] = [
    ["March equinox", "Spring starts", "Autumn starts"], ["June solstice", "Summer starts", "Winter starts"],
    ["September equinox", "Autumn starts", "Spring starts"], ["December solstice", "Winter starts", "Summer starts"],
  ];
  const rows = names.map(([n, north, south], k) => {
    const raw = jdToDt(seasonJd(year, k));
    const plus = raw.epoch + 30 + (raw.us >= 1e6 ? 1 : 0);
    const u = atZone(plus - (((plus % 60) + 60) % 60), 0, UTC);
    const loc = toZone(u, ztz);
    return { event: n, utc: stamp(u), local: stamp(loc), weekday: WEEKDAYS[weekday(ymdOf(wall(loc)))], northernHemisphere: north, southernHemisphere: south };
  });
  const spring = jdToDt(seasonJd(year, 0));
  const summer = jdToDt(seasonJd(year, 1));
  return {
    answer: `${year}: equinoxes on ${rows[0].utc.slice(0, 10)} and ${rows[2].utc.slice(0, 10)}, solstices on ${rows[1].utc.slice(0, 10)} and ${rows[3].utc.slice(0, 10)}`,
    year, zone: zname, marchEquinoxUtc: rows[0].utc, juneSolsticeUtc: rows[1].utc, septemberEquinoxUtc: rows[2].utc, decemberSolsticeUtc: rows[3].utc,
    springLengthDays: pyRound(diffDaysF(jdToDt(seasonJd(year, 1)), spring), 2), summerLengthDays: pyRound(diffDaysF(jdToDt(seasonJd(year, 2)), summer), 2),
    events: rows,
    accuracy: "Within about a minute for years 1000 to 3000 and less exact outside them. Dates use the Gregorian calendar extended to all years.",
  };
}

// ------------------------------------------------------------------------------------------------- zodiac
const WEST: [[number, number], string, string, string][] = [
  [[1, 20], "Aquarius", "Water Bearer", "Air"], [[2, 19], "Pisces", "Fish", "Water"], [[3, 21], "Aries", "Ram", "Fire"], [[4, 20], "Taurus", "Bull", "Earth"],
  [[5, 21], "Gemini", "Twins", "Air"], [[6, 21], "Cancer", "Crab", "Water"], [[7, 23], "Leo", "Lion", "Fire"], [[8, 23], "Virgo", "Maiden", "Earth"],
  [[9, 23], "Libra", "Scales", "Air"], [[10, 23], "Scorpio", "Scorpion", "Water"], [[11, 22], "Sagittarius", "Archer", "Fire"], [[12, 22], "Capricorn", "Sea-Goat", "Earth"],
];
const ANIMALS = ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"];
const ELEMENTS = ["Wood", "Wood", "Fire", "Fire", "Earth", "Earth", "Metal", "Metal", "Water", "Water"];
const STONE = ["Garnet", "Amethyst", "Aquamarine", "Diamond", "Emerald", "Pearl (or Alexandrite)", "Ruby", "Peridot", "Sapphire", "Opal (or Tourmaline)", "Topaz (or Citrine)", "Turquoise (or Tanzanite)"];
const FLOWER = ["Carnation", "Violet", "Daffodil", "Daisy", "Lily of the valley", "Rose", "Larkspur", "Gladiolus", "Aster", "Marigold", "Chrysanthemum", "Narcissus"];
const pmod = (a: number, b: number) => ((a % b) + b) % b;

function westSign(m: number, d: number) {
  let cur = WEST[WEST.length - 1];
  for (const e of WEST) if (m > e[0][0] || (m === e[0][0] && d >= e[0][1])) cur = e;
  return cur;
}

function newMoonJde(k: number): number {
  const t = k / 1236.85;
  const jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * t * t;
  const e = 1 - 0.002516 * t - 0.0000074 * t * t;
  const m = rad(pmod(2.5534 + 29.1053567 * k - 0.0000014 * t * t, 360));
  const mp = rad(pmod(201.5643 + 385.81693528 * k + 0.0107582 * t * t, 360));
  const f = rad(pmod(160.7108 + 390.67050284 * k - 0.0016118 * t * t, 360));
  const corr = -0.4072 * Math.sin(mp) + 0.17241 * e * Math.sin(m) + 0.01608 * Math.sin(2 * mp) + 0.01039 * Math.sin(2 * f) + 0.00739 * e * Math.sin(mp - m)
    - 0.00514 * e * Math.sin(mp + m) + 0.00208 * e * e * Math.sin(2 * m) - 0.00111 * Math.sin(mp - 2 * f) - 0.00057 * Math.sin(mp + 2 * f)
    + 0.00056 * e * Math.sin(2 * mp + m) - 0.00042 * Math.sin(3 * mp) + 0.00042 * e * Math.sin(m + 2 * f) + 0.00038 * e * Math.sin(m - 2 * f) - 0.00024 * e * Math.sin(2 * mp - m);
  return jde + corr;
}

export function lunarNewYear(year: number): Ymd {
  const day = (jd: number) => Math.floor(jd + 0.5 + 8 / 24);
  const sol = day(seasonJd(year - 1, 3));
  let k = Math.floor((seasonJd(year - 1, 3) - 2451550.09766) / 29.530588861);
  while (day(newMoonJde(k)) > sol) k -= 1;
  while (day(newMoonJde(k + 1)) <= sol) k += 1;
  const jde = newMoonJde(k + 2) - deltaT(year) / 86400;
  const a = jdToDt(jde);
  return ymdOf(naiveFromEpoch(a.epoch + 8 * 3600, a.us));
}

export function zodiacBirthstoneFinder(o: Options): ReportData {
  const b = parseDate(optStr(o, "birthDate", "") ?? "", "the birth date");
  const sign = westSign(b.m, b.d);
  const cny = b.y >= 2 ? lunarNewYear(b.y) : { y: b.y, m: 2, d: 1 };
  const cy = diffDays(b, cny) >= 0 ? b.y : b.y - 1;
  const near = Math.abs(diffDays(b, cny)) <= 1;
  const animal = ANIMALS[pmod(cy - 4, 12)];
  return {
    answer: `${sign[1]} (${sign[2]}), Year of the ${animal}, ${STONE[b.m - 1]}, ${FLOWER[b.m - 1]}`, birthDate: isoYmd(b), weekday: WEEKDAYS[weekday(b)],
    westernSign: sign[1], westernSymbol: sign[2], westernElement: sign[3], chineseAnimal: animal, chineseElement: ELEMENTS[pmod(cy - 4, 10)],
    chineseYear: cy, lunarNewYear: isoYmd(cny), birthstone: STONE[b.m - 1], birthFlower: FLOWER[b.m - 1], birthMonth: MONTHS[b.m - 1],
    note: near
      ? "This birthday is within a day of the lunar new year, so the Chinese animal may differ by one year. Check a lunar calendar."
      : "Western signs use the usual tropical dates. The lunar new year is worked out from the moon's cycle and can be a day off in rare years. Birthstones and flowers follow the modern list for the month.",
  };
}

export { isoDate };
