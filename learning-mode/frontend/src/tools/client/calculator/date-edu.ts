/* Calculator Tools - dates, time and school (4), ported from shadowtools-worker/app/tools/calc_date_edu.py. */
import { ClientToolError, noFiles, type ReportEngine } from "../shared/report";
import { WEEKDAYS, cmp, dateIn, daysInMonth, diffDays, iso, isLeap, today, weekday, type Ymd } from "../shared/dates";
import { runtimeT } from "@/i18n/runtime";
import { khActive, spanText, weekdayText } from "./kh";

/** Whole years, months and days from a to b (a <= b). */
function ymdBetween(a: Ymd, b: Ymd): [number, number, number] {
  let y = b.y - a.y;
  let m = b.m - a.m;
  let d = b.d - a.d;
  if (d < 0) {
    m -= 1;
    const pm = b.m - 1 || 12;
    const py = b.m > 1 ? b.y : b.y - 1;
    d += daysInMonth(py, pm);
    // still negative: the birth day does not exist in that month (31 Jan -> February), so count from its last day
    if (d < 0) d = b.d;
  }
  if (m < 0) {
    y -= 1;
    m += 12;
  }
  return [y, m, d];
}

function nextBirthday(born: Ymd, on: Ymd): Ymd {
  const at = (year: number): Ymd =>
    born.m === 2 && born.d === 29 && !isLeap(year) ? { y: year, m: 3, d: 1 } : { y: year, m: born.m, d: born.d };
  const nb = at(on.y);
  return cmp(nb, on) >= 0 ? nb : at(on.y + 1);
}

export const ageCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const born = dateIn(o, "birthDate", "the birth date") as Ymd;
  const on = dateIn(o, "onDate", "the date to calculate on", false) ?? today();
  if (cmp(born, on) > 0) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.theBirthDateMustBe"));
  const [y, m, d] = ymdBetween(born, on);
  const days = diffDays(on, born);
  const nb = nextBirthday(born, on);
  return {
    birthDate: iso(born),
    onDate: iso(on),
    age: khActive() ? spanText(y, m, d) : `${y} years, ${m} months, ${d} days`,
    years: y,
    months: y * 12 + m,
    weeks: Math.floor(days / 7),
    days,
    hours: days * 24,
    minutes: days * 1440,
    bornOnA: weekdayText(WEEKDAYS[weekday(born)]),
    nextBirthday: iso(nb),
    daysUntilNextBirthday: diffDays(nb, on),
    nextBirthdayWeekday: weekdayText(WEEKDAYS[weekday(nb)]),
  };
};
