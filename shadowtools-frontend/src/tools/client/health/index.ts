/* All 20 Health & Fitness Tools (100% browser-side, port of hlth_tools.py). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/health-fitness-tools.json";
import { addDays, diffDays, iso, parseIsoDate, today, type Ymd } from "../shared/dates";
import { pyRound } from "../shared/py";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const rPy = (x: number, nd = 0) => Number(pyRound(x, nd));
const f1 = (x: number, nd = 1) => rPy(x, nd).toFixed(nd);
const fmtG = (x: number) => String(Number(x.toPrecision(6)));

function parseTime(s: string, label = "Time"): number {
  const t = String(s).trim();
  if (!t) throw xErr("EMPTY_INPUT", `${label} is empty.`);
  const parts = t.split(":");
  const vals = parts.map((x) => {
    const n = Number(x);
    if (x.trim() === "" || !Number.isFinite(n)) throw xErr("INVALID_TIME", `${label} must look like 25:30 or 1:45:00 (got '${t.slice(0, 15)}').`);
    return n;
  });
  if (vals.length > 3 || vals.some((v) => v < 0)) throw xErr("INVALID_TIME", `${label} must look like 25:30 or 1:45:00.`);
  let sec = 0;
  for (const v of vals) sec = sec * 60 + v;
  if (vals.length === 1) sec = vals[0] * 60;
  return sec;
}

function fmtTime(secIn: number): string {
  const sec = rPy(secIn);
  const h = Math.floor(sec / 3600), r = sec % 3600, m = Math.floor(r / 60), s = r % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

function fmtPace(secIn: number): string {
  const s = rPy(secIn);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function parseDateOpt(s: string, label: string): Ymd {
  const d = parseIsoDate(String(s).trim());
  if (!d) throw xErr("INVALID_DATE", `${label} must be a date like 2026-01-15.`);
  return d;
}

function clockMin(s: string, label: string): number {
  const m = /^\s*([01]?\d|2[0-3]):([0-5]\d)\s*$/.exec(String(s));
  if (!m) throw xErr("INVALID_TIME", `${label} must be a clock time like 23:30 (got '${String(s).slice(0, 10)}').`);
  return Number(m[1]) * 60 + Number(m[2]);
}

const SPLIT: Record<string, [number, number, number, string]> = {
  cut: [40, 30, 30, "Cut: higher protein to protect muscle while eating less"],
  maintain: [30, 40, 30, "Maintain: balanced split"],
  bulk: [25, 50, 25, "Bulk: more carbs to fuel training and growth"],
  keto: [25, 5, 70, "Low-carb / keto style"],
};

const MET: Record<string, number> = {
  "Walking, slow (3 km/h)": 2.8, "Walking, moderate (5 km/h)": 3.5, "Walking, brisk (6.4 km/h)": 5.0, Hiking: 6.0,
  "Running, 8 km/h": 8.3, "Running, 9.7 km/h": 9.8, "Running, 11 km/h": 11.0, "Running, 12.9 km/h": 11.8,
  "Cycling, leisure": 4.0, "Cycling, moderate": 8.0, "Cycling, vigorous": 10.0,
  "Swimming, easy": 5.8, "Swimming, vigorous": 9.8, "Jumping rope": 11.8, Yoga: 2.5, Pilates: 3.0,
  "Weight training, light": 3.5, "Weight training, vigorous": 6.0, "HIIT / circuit training": 8.0, Aerobics: 7.3,
  Dancing: 5.5, "Basketball game": 8.0, "Football (soccer)": 7.0, "Tennis singles": 8.0, Badminton: 5.5,
  Volleyball: 3.0, "Table tennis": 4.0, "Golf, walking": 4.8, "Rowing machine": 7.0, "Elliptical trainer": 5.0,
  "Stair climbing machine": 9.0, "Martial arts": 10.3, "Boxing, sparring": 7.8, Gardening: 4.0,
  "House cleaning": 3.3, "Rock climbing": 8.0, "Sitting, office work": 1.3, Sleeping: 0.95,
};

export const HEALTH_ENGINES = xkitEngine(catalog, {
  "macro-nutrient-split-calculator": (p) => {
    const [pp, cp, fp, note] = SPLIT[p.goal];
    const k = p.calories, pg = (k * pp) / 100 / 4, cg = (k * cp) / 100 / 4, fg = (k * fp) / 100 / 9, n = p.meals;
    const d: Record<string, unknown> = {
      answer: `Protein ${f1(pg, 0)} g, carbs ${f1(cg, 0)} g, fat ${f1(fg, 0)} g per day`,
      proteinG: f1(pg), carbsG: f1(cg), fatG: f1(fg), caloriesPerMeal: f1(k / n, 0), goalNote: note,
    };
    if (p.weight > 0) d.proteinPerKg = (pg / p.weight).toFixed(2);
    d.macros = [
      { nutrient: "Protein", percent: pp, "grams per day": f1(pg), calories: f1(pg * 4), "grams per meal": f1(pg / n) },
      { nutrient: "Carbohydrate", percent: cp, "grams per day": f1(cg), calories: f1(cg * 4), "grams per meal": f1(cg / n) },
      { nutrient: "Fat", percent: fp, "grams per day": f1(fg), calories: f1(fg * 9), "grams per meal": f1(fg / n) },
    ];
    return d;
  },

  "running-pace-split-race-predictor": (p) => {
    const km = p.distance * (p.unit === "mi" ? 1.609344 : 1);
    const sec = p.time.trim() ? parseTime(p.time, "Time") : p.pace.trim() ? parseTime(p.pace, "Pace") * p.distance : (() => { throw xErr("EMPTY_INPUT", "Give either a time or a pace."); })();
    if (sec <= 0) throw xErr("INVALID_TIME", "The time must be above zero.");
    const perKm = sec / km, kmh = km / (sec / 3600);
    if (kmh > 45) throw xErr("UNREALISTIC", "That speed is faster than a human can run. Check the time and distance.");
    const races: [string, number][] = [["5K", 5], ["10K", 10], ["Half marathon", 21.0975], ["Marathon", 42.195]];
    const pred = races.map(([n, d]) => ({
      race: n,
      "predicted time": fmtTime(sec * (d / km) ** 1.06),
      "pace per km": fmtPace((sec * (d / km) ** 1.06) / d),
      "pace per mile": fmtPace(((sec * (d / km) ** 1.06) / d) * 1.609344),
    }));
    const splits = Array.from({ length: Math.min(Math.trunc(km), 50) }, (_, idx) => ({
      km: idx + 1, "cumulative time": fmtTime(perKm * (idx + 1)),
    }));
    const d: Record<string, unknown> = {
      answer: `${fmtPace(perKm)} per km (${fmtPace(perKm * 1.609344)} per mile)`,
      totalTime: fmtTime(sec), paceMinPerKm: fmtPace(perKm), paceMinPerMile: fmtPace(perKm * 1.609344),
      speedKmh: f1(kmh, 2), speedMph: f1(kmh / 1.609344, 2), distanceKm: km.toFixed(3), racePredictions: pred,
    };
    if (splits.length) d.splits = splits;
    return d;
  },

  "heart-rate-training-zones-calculator": (p) => {
    const mx = ({ tanaka: 208 - 0.7 * p.age, classic: 220 - p.age, custom: p.max_hr } as Record<string, number>)[p.formula];
    if (mx <= p.resting + 20) throw xErr("INVALID_HEART_RATE", "The maximum heart rate must be well above the resting rate. Check the numbers.");
    const res = mx - p.resting;
    const names: [string, number, number, string][] = [
      ["Zone 1 Very light", 50, 60, "Warm-up, recovery"],
      ["Zone 2 Light", 60, 70, "Fat burning, base endurance"],
      ["Zone 3 Moderate", 70, 80, "Aerobic fitness"],
      ["Zone 4 Hard", 80, 90, "Threshold, speed"],
      ["Zone 5 Maximum", 90, 100, "Short sprints only"],
    ];
    return {
      answer: `Max ${mx.toFixed(0)} bpm, reserve ${res.toFixed(0)} bpm`,
      maxHeartRate: rPy(mx), heartRateReserve: rPy(res), restingHeartRate: p.resting,
      zones: names.map(([n, a, b, u]) => ({ zone: n, intensity: `${a}-${b}%`, "from bpm": rPy(p.resting + (res * a) / 100), "to bpm": rPy(p.resting + (res * b) / 100), use: u })),
    };
  },

  "one-rep-max-strength-calculator": (p) => {
    const w = p.weight, r = p.reps;
    const ep = r > 1 ? w * (1 + r / 30) : w, br = r > 1 ? (w * 36) / (37 - r) : w, avg = (ep + br) / 2, rd = p.round;
    const table = [[95, 2], [90, 4], [85, 6], [80, 8], [75, 10], [70, 12], [65, 15], [60, 20], [55, 25], [50, 30]].map(([pc, reps]) => ({
      "percent of 1RM": `${pc}%`, load: `${fmtG(rPy((avg * pc) / 100 / rd) * rd)} ${p.unit}`, "typical reps": reps,
    }));
    return {
      answer: `1RM about ${avg.toFixed(1)} ${p.unit}`, epley: f1(ep), brzycki: f1(br), averageOneRepMax: f1(avg),
      unit: p.unit, accuracyNote: "Estimates are most accurate for 10 reps or fewer.", trainingLoads: table,
    };
  },

  "daily-water-hydration-calculator": (p) => {
    const base = p.weight * 33, act = p.minutes * 12;
    const mult = ({ cool: 0.95, temperate: 1, hot: 1.1, "hot-humid": 1.2 } as Record<string, number>)[p.climate];
    const total = (base + act) * mult;
    const wk = parseTime(p.wake, "Wake time") / 60, sl = parseTime(p.sleep, "Bedtime") / 60;
    if (sl <= wk) throw xErr("INVALID_TIME", "Bedtime must be after wake time (same day).");
    const nb = Math.max(1, Math.ceil(total / p.bottle - 1e-9)), step = (sl - wk - 1) / nb;
    const sched = Array.from({ length: nb }, (_, i) => {
      const t = wk + 0.5 + i * step;
      return {
        bottle: i + 1,
        time: `${String(Math.trunc(t) % 24).padStart(2, "0")}:${String(rPy((t - Math.trunc(t)) * 60) % 60).padStart(2, "0")}`,
        "amount ml": Math.min(p.bottle, rPy(total - i * p.bottle)),
      };
    });
    return {
      answer: `${(total / 1000).toFixed(2)} L per day (${(total / 29.5735).toFixed(0)} fl oz)`,
      totalMl: rPy(total), totalLitres: (total / 1000).toFixed(2), totalFlOz: (total / 29.5735).toFixed(1),
      totalCups: (total / 236.588).toFixed(1), baseMl: rPy(base), exerciseMl: rPy(act), climateFactor: mult, bottlesNeeded: nb,
      note: "About 20% of your water comes from food. Drink more if you are ill, pregnant or breastfeeding, and ask a doctor if you have kidney or heart conditions.",
      schedule: sched,
    };
  },

  "ideal-body-weight-lean-mass-calculator": (p) => {
    const inch = p.height / 2.54, over = Math.max(inch - 60, 0), m = p.sex === "male";
    const f: Record<string, number> = {
      Devine: (m ? 50 : 45.5) + 2.3 * over,
      Robinson: (m ? 52 : 49) + (m ? 1.9 : 1.7) * over,
      Miller: (m ? 56.2 : 53.1) + (m ? 1.41 : 1.36) * over,
      Hamwi: (m ? 48 : 45.5) + (m ? 2.7 : 2.2) * over,
    };
    const w = p.weight, h = p.height;
    const boer = m ? 0.407 * w + 0.267 * h - 19.2 : 0.252 * w + 0.473 * h - 48.3;
    const james = m ? 1.1 * w - 128 * (w / h) ** 2 : 1.07 * w - 148 * (w / h) ** 2;
    const avg = Object.values(f).reduce((a, b) => a + b, 0) / 4;
    return {
      answer: `Ideal weight about ${avg.toFixed(1)} kg (average of 4 formulas)`,
      averageIdealKg: f1(avg),
      healthyBmiRangeKg: `${(18.5 * (h / 100) ** 2).toFixed(1)} to ${(24.9 * (h / 100) ** 2).toFixed(1)}`,
      leanBodyMassBoerKg: f1(boer), leanBodyMassJamesKg: f1(james), leanPercentBoer: f1((boer / w) * 100),
      note: "Ideal weight formulas are rough guides. They ignore muscle, bone structure and age.",
      formulas: Object.entries(f).map(([k, v]) => ({ formula: k, "ideal weight kg": f1(v), "ideal weight lb": f1(v * 2.20462) })),
    };
  },

  "waist-to-hip-height-ratio-calculator": (p) => {
    const r = p.waist / p.hip, ht = p.waist / p.height, m = p.sex === "male", [lo, hi] = m ? [0.9, 1.0] : [0.8, 0.85];
    const cat = r < lo ? "low risk" : r < hi ? "moderate risk" : "high risk";
    const htc = ht < 0.4 ? "take care: waist is under 40% of height (may be underweight)" : ht < 0.5 ? "healthy range (0.4 to 0.49)" : ht < 0.6 ? "increased risk (0.5 to 0.59)" : "high risk (0.6 or more)";
    return {
      answer: `WHR ${r.toFixed(2)} (${cat}), WHtR ${ht.toFixed(2)}`,
      waistToHipRatio: r.toFixed(3), whrCategory: cat, waistToHeightRatio: ht.toFixed(3), whtrCategory: htc,
      keepWaistUnderCm: `${(p.height / 2).toFixed(0)} (half your height)`, note: "Ratios are screening tools, not a diagnosis.",
    };
  },

  "vo2-max-fitness-estimator": (p) => {
    const VO2: Record<"M" | "F", Record<number, number[]>> = {
      M: { 20: [33, 36.5, 42.5, 46.5, 52.4], 30: [31.5, 35.4, 40.9, 45, 49.4], 40: [30.2, 33.5, 38.1, 42.4, 48], 50: [26.1, 30.9, 35.2, 39.7, 45.3], 60: [20.5, 26, 32.2, 36.4, 44.2] },
      F: { 20: [29, 31.6, 35.2, 40, 44.2], 30: [27.2, 29.9, 33.8, 37.4, 41], 40: [24.2, 27, 30.9, 34.1, 38.1], 50: [22.8, 24.5, 28.2, 31.3, 34.5], 60: [20.8, 21.7, 25, 28.5, 31.6] },
    };
    const male = p.sex === "male";
    let v: number;
    if (p.method === "cooper") v = (p.distance - 504.9) / 44.73;
    else if (p.method === "rockport") {
      const t = parseTime(p.walk_time, "Walk time") / 60;
      v = 132.853 - 0.0769 * p.weight * 2.20462 - 0.3877 * p.age + (male ? 6.315 : 0) - 3.2649 * t - 0.1565 * p.end_hr;
    } else {
      if (p.max_hr <= p.rest_hr) throw xErr("INVALID_HEART_RATE", "The maximum heart rate must be higher than the resting rate.");
      v = (15.3 * p.max_hr) / p.rest_hr;
    }
    if (v < 5 || v > 95) throw xErr("UNREALISTIC", `The result (${v.toFixed(1)}) is outside a believable range. Check the numbers.`);
    const band = p.age < 30 ? 20 : p.age < 40 ? 30 : p.age < 50 ? 40 : p.age < 60 ? 50 : 60;
    const cut = VO2[male ? "M" : "F"][band], pcs = [10, 25, 50, 75, 90];
    let pc = 50;
    if (v <= cut[0]) pc = Math.max(1, (10 * v) / cut[0]);
    else if (v >= cut[4]) pc = Math.min(99, 90 + (9 * (v - cut[4])) / (cut[4] * 0.25));
    else for (let i = 0; i < 4; i++) if (cut[i] <= v && v <= cut[i + 1]) pc = pcs[i] + ((pcs[i + 1] - pcs[i]) * (v - cut[i])) / (cut[i + 1] - cut[i]);
    const lvl = pc < 10 ? "very poor" : pc < 25 ? "poor" : pc < 50 ? "fair" : pc < 75 ? "good" : pc < 90 ? "excellent" : "superior";
    return {
      answer: `VO2 max about ${v.toFixed(1)} ml/kg/min (${lvl})`, vo2MaxMlKgMin: f1(v), approxPercentile: pc.toFixed(0),
      fitnessLevel: lvl, metsAtMax: f1(v / 3.5),
      note: "Field-test estimates are typically within 10 to 15% of a lab test. Percentiles are interpolated from published norm tables.",
    };
  },

  "calories-burned-activity-calculator": (p) => {
    const met = p.custom_met > 0 ? p.custom_met : MET[p.activity];
    const hrs = p.minutes / 60, kcal = met * p.weight * hrs;
    const ref = Object.entries(MET)
      .filter(([k, v]) => [2.8, 5.0, 8.3, 11.8].includes(v) && (k.startsWith("Walking") || k.startsWith("Running")))
      .map(([k, v]) => ({ activity: k, "kcal in the same time": f1(v * p.weight * hrs, 0) }));
    return {
      answer: `${f1(kcal, 0)} kcal`, caloriesBurned: f1(kcal, 0), kilojoules: f1(kcal * 4.184, 0), metValue: met,
      perHour: f1(met * p.weight, 0), fatEquivalentGrams: f1(kcal / 7.7, 0),
      note: "Estimate = MET × weight (kg) × hours. Real burn varies with fitness, age and technique.", compare: ref,
    };
  },

  "pregnancy-due-date-trimester-calculator": (p) => {
    const d0 = parseDateOpt(p.date, "The date");
    const td = p.as_of.trim() ? parseDateOpt(p.as_of, "Today's date") : today();
    let lmp = p.method === "lmp" ? addDays(d0, -(p.cycle - 28)) : p.method === "conception" ? addDays(d0, -14) : addDays(d0, -(14 + Number(p.embryo)));
    let edd = addDays(lmp, 280), ga = diffDays(td, lmp);
    if (p.method === "lmp" && p.cycle !== 28) {
      lmp = d0;
      edd = addDays(d0, 280 + p.cycle - 28);
      ga = diffDays(td, d0) - (p.cycle - 28);
    }
    const tri = ga < 0 ? "not pregnant yet / before the start date" : ga < 14 * 7 ? "first trimester" : ga < 28 * 7 ? "second trimester" : ga <= 42 * 7 ? "third trimester" : "past 42 weeks";
    const ms: [string, number][] = [
      ["Heartbeat can usually be seen", 6], ["End of the first-trimester risk period", 12], ["Second trimester starts", 14],
      ["Anatomy scan (usual window)", 20], ["Third trimester starts", 28], ["Early term", 37], ["Full term", 39], ["Estimated due date", 40], ["Overdue after", 42],
    ];
    const base = addDays(edd, -280);
    const weeks = ga >= 0 ? Math.floor(ga / 7) : 0, days = ga >= 0 ? ga % 7 : 0;
    const until = diffDays(edd, td);
    return {
      answer: ga >= 0 ? `Due ${iso(edd)}; today you are ${weeks} weeks ${days} days` : `Due ${iso(edd)}`,
      estimatedDueDate: iso(edd), lastPeriodEquivalent: iso(base),
      gestationalAge: ga >= 0 ? `${weeks} weeks ${days} days` : "not started", trimester: tri, daysUntilDue: until,
      weeksRemaining: (Math.max(until, 0) / 7).toFixed(1),
      note: "Only about 5% of babies arrive on the due date. An early ultrasound dating is more accurate than any calculator, so follow your doctor or midwife.",
      milestones: ms.map(([milestone, week]) => ({ milestone, week, date: iso(addDays(base, week * 7)) })),
    };
  },

  "sleep-debt-caffeine-half-life-calculator": (p) => {
    const bedH = parseTime(p.bedtime, "Bedtime") / 60;
    const rows: Record<string, unknown>[] = [];
    let total = 0, rem = 0;
    for (const ln of linesOf(p.intake, 60)) {
      const m = /^(\d{1,2}:\d{2})\s+(\d+(?:\.\d+)?)\s*(?:mg)?$/.exec(ln.trim());
      if (!m) throw xErr("INVALID_LINE", `'${ln.trim().slice(0, 30)}' must look like 08:00 95 (time, then mg).`);
      const t = parseTime(m[1], "Intake time") / 60, mg = Number(m[2]);
      if (t > bedH) continue;
      const left = mg * 0.5 ** ((bedH - t) / p.half);
      total += mg; rem += left;
      rows.push({ time: m[1], "caffeine mg": f1(mg, 0), "hours before bed": f1(bedH - t), "still in body at bedtime mg": f1(left) });
    }
    const d: Record<string, unknown> = {
      caffeineBeforeBedtimeMg: f1(total, 0), caffeineRemainingAtBedtimeMg: f1(rem),
      percentRemaining: total ? f1((rem / total) * 100) : "0",
      bedtimeLevel: rem > p.safe_mg ? "above your safe level: it may delay sleep" : "at or below your safe level",
    };
    if (total && rem > p.safe_mg) d.hoursUntilBelowSafe = p.safe_mg > 0 ? f1(p.half * Math.log2(rem / p.safe_mg)) : "never reaches zero";
    const nights = p.slept.trim() ? p.slept.trim().split(/[,\s;]+/).filter(Boolean).map(Number) : [];
    let debt = 0;
    if (nights.length) {
      if (nights.length > 14 || nights.some((x: number) => !Number.isFinite(x) || x < 0 || x > 24)) {
        throw xErr("INVALID_NUMBER", "Give up to 14 nightly sleep hours between 0 and 24.");
      }
      debt = nights.reduce((a: number, x: number) => a + (p.need - x), 0);
      d.nightsEntered = nights.length;
      d.averageSleepHours = f1(nights.reduce((a: number, x: number) => a + x, 0) / nights.length, 2);
      d.sleepDebtHours = f1(debt, 2);
      d.sleepDebtStatus = debt > 0 ? "you are in debt" : "no debt (a surplus)";
      d.extraSleepPerNightToRepayInAWeek = f1(Math.max(debt, 0) / 7, 2);
    }
    d.answer = `${f1(rem, 0)} mg of caffeine at bedtime${nights.length ? `; sleep debt ${f1(debt, 1)} h` : ""}`;
    if (rows.length) d.drinks = rows;
    return d;
  },

  "blood-pressure-map-pp-classifier": (p) => {
    const s = p.systolic, d_ = p.diastolic;
    if (s <= d_) throw xErr("INVALID_READING", "The systolic (top) number must be higher than the diastolic (bottom) number.");
    const mapv = d_ + (s - d_) / 3, pp = s - d_;
    const [cat, act] = s > 180 || d_ > 120 ? ["Hypertensive crisis", "Seek medical care at once, and call emergency services if you have chest pain, breathlessness or weakness."]
      : s >= 140 || d_ >= 90 ? ["Hypertension stage 2", "See a doctor soon about treatment."]
      : s >= 130 || d_ >= 80 ? ["Hypertension stage 1", "Talk to a doctor about lifestyle changes and whether you need treatment."]
      : s >= 120 ? ["Elevated", "Healthy habits can stop this rising. Recheck regularly."]
      : ["Normal", "Keep up healthy habits."];
    const ppNote = pp < s * 0.25 ? "narrow (under 25% of systolic)" : pp > 60 ? "wide (over 60 mmHg)" : pp >= 40 ? "usual range (40 to 60)" : "low (under 40)";
    return {
      answer: `${cat}: MAP ${mapv.toFixed(1)}, pulse pressure ${pp}`, category: cat, meanArterialPressure: f1(mapv),
      mapNote: mapv >= 70 && mapv <= 100 ? "70 to 100 mmHg is the usual range" : "outside the usual 70 to 100 range",
      pulsePressure: pp, pulsePressureNote: ppNote, suggestion: act,
      note: "Based on AHA/ACC 2017 categories for adults. One reading is not a diagnosis. Measure seated and rested, several times, and show the results to a doctor.",
    };
  },

  "tdee-daily-calorie-goal-calculator": (p) => {
    const ACT: Record<string, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, athlete: 1.9 };
    const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === "male" ? 5 : -161);
    const mult = ACT[p.activity], tdee = bmr * mult;
    const delta = (({ lose_quarter: -0.25, lose_half: -0.5, maintain: 0, gain_quarter: 0.25, gain_half: 0.5 } as Record<string, number>)[p.goal] * 7700) / 7;
    const target = tdee + delta, floor = p.sex === "male" ? 1500 : 1200;
    const d: Record<string, unknown> = {
      answer: `About ${target.toFixed(0)} kcal a day to reach your goal (maintenance ${tdee.toFixed(0)})`,
      bmr: rPy(bmr), activityMultiplier: mult, tdee: rPy(tdee), dailyAdjustment: rPy(delta), targetCalories: rPy(target),
      weeklyChangeKg: rPy((delta * 7) / 7700, 2),
      weeksToChange5Kg: delta ? rPy(5 / Math.abs((delta * 7) / 7700), 1) : "n/a",
      belowSuggestedFloor: target < floor ? "yes" : "no",
      note: "Estimates only. Do not eat below about 1,200 (women) or 1,500 (men) kcal a day without a doctor's advice.",
    };
    if (target < floor) d.warning = `This target is under ${floor} kcal. Pick a gentler goal or talk to a doctor or dietitian.`;
    return d;
  },

  "protein-intake-goal-calculator": (p) => {
    const [lo, hi] = ({ sedentary: [0.8, 0.8], older: [1.0, 1.2], active: [1.2, 1.6], strength: [1.6, 2.2], endurance: [1.2, 1.7] } as Record<string, [number, number]>)[p.profile];
    const glo = p.weight * lo, ghi = p.weight * hi, mid = (glo + ghi) / 2;
    const d: Record<string, unknown> = {
      answer: `${glo.toFixed(0)} to ${ghi.toFixed(0)} g of protein a day (${lo} to ${hi} g per kg)`,
      lowGrams: rPy(glo), highGrams: rPy(ghi), middleGrams: rPy(mid), gramsPerKgRange: `${lo} to ${hi}`,
      gramsPerMealAtMiddle: rPy(mid / p.meals, 1),
      examples: [
        { food: "Egg (large)", "protein g": 6 }, { food: "Chicken breast 100 g cooked", "protein g": 31 },
        { food: "Tofu 100 g", "protein g": 8 }, { food: "Lentils 100 g cooked", "protein g": 9 }, { food: "Greek yoghurt 150 g", "protein g": 15 },
      ],
      note: "People with kidney disease or other conditions should ask a doctor first.",
    };
    if (p.calories > 0) d.percentOfCaloriesAtMiddle = ((mid * 4) / p.calories * 100).toFixed(1);
    return d;
  },

  "cycling-power-watts-ftp-zones-calculator": (p) => {
    const ftp = p.watts * (p.source === "test20" ? 0.95 : 1);
    const zs: [string, number, number | null][] = [
      ["Z1 Active recovery", 0, 55], ["Z2 Endurance", 56, 75], ["Z3 Tempo", 76, 90], ["Z4 Threshold", 91, 105],
      ["Z5 VO2 max", 106, 120], ["Z6 Anaerobic", 121, 150], ["Z7 Neuromuscular", 151, null],
    ];
    const wkg = ftp / p.weight;
    const lvl = wkg < 2 ? "beginner" : wkg < 3 ? "recreational" : wkg < 4 ? "good club rider" : wkg < 5 ? "strong amateur" : "elite level";
    return {
      answer: `FTP ${ftp.toFixed(0)} W (${wkg.toFixed(2)} W/kg, ${lvl})`,
      ftpWatts: rPy(ftp), wattsPerKg: rPy(wkg, 2), level: lvl,
      zones: zs.map(([n, a, b]) => ({ zone: n, "percent of FTP": b ? `${a}-${b}%` : `over ${a - 1}%`, "from watts": rPy((ftp * a) / 100), "to watts": b ? rPy((ftp * b) / 100) : "max effort" })),
      note: "FTP from a 20-minute test is the average power times 0.95.",
    };
  },

  "swim-pace-css-split-calculator": (p) => {
    const a = parseTime(p.t400, "The 400 m time"), b = parseTime(p.t200, "The 200 m time");
    if (a <= b) throw xErr("INVALID_TIMES", "The 400 m time must be longer than the 200 m time.");
    if (b < 60 || a > 3600) throw xErr("INVALID_TIMES", "Check the times: they should be like 2:50 and 6:00.");
    const css = 200 / (a - b), pace = 100 / css;
    const zones: [string, number][] = [["Easy / aerobic", pace * 1.12], ["Steady", pace * 1.05], ["CSS threshold", pace], ["Fast (VO2)", pace * 0.95], ["Sprint effort", pace * 0.88]];
    return {
      answer: `CSS ${fmtPace(pace)} per 100 m (${css.toFixed(3)} m/s)`,
      cssMetersPerSecond: rPy(css, 3), cssPacePer100m: fmtPace(pace), cssPacePer50m: fmtTime(pace / 2),
      lapTimeAtCss: fmtTime((pace * p.pool) / 100),
      trainingPaces: zones.map(([zone, v]) => ({ zone, "pace per 100 m": fmtPace(v) })),
      splits: [50, 100, 200, 400, 800, 1500].map((d) => ({ distance: `${d} m`, "time at CSS": fmtTime((pace * d) / 100), laps: fmtG(d / p.pool) })),
    };
  },

  "blood-alcohol-bac-estimator": (p) => {
    const grams = p.drinks * 14, r = p.sex === "male" ? 0.68 : 0.55;
    const peak = (grams / (r * p.weight * 1000)) * 100, bac = Math.max(0, peak - 0.015 * p.hours), left = bac / 0.015;
    const lvl = bac < 0.005 ? "none" : bac < 0.03 ? "under 0.03%: mild effects" : bac < 0.06 ? "0.03-0.059%: relaxed, slower reactions" : bac < 0.08 ? "0.06-0.079%: impaired judgement" : bac < 0.15 ? "0.08-0.149%: over many legal limits, clearly impaired" : "0.15%+: severe impairment, risk of harm";
    return {
      answer: `Estimated BAC about ${bac.toFixed(3)}% (${lvl}). Do not drive after drinking.`,
      alcoholGrams: rPy(grams, 1), peakBacPercent: rPy(peak, 3), estimatedBacPercent: rPy(bac, 3), level: lvl,
      hoursUntilZero: rPy(left, 1), gramsPerLitreEquivalent: rPy(bac * 10, 2),
      overCommonLimit0_05: bac >= 0.05 ? "yes" : "no", overCommonLimit0_08: bac >= 0.08 ? "yes" : "no",
      warning: "This is a rough estimate. Food, medicines, health and drink strength change real BAC. Never use it to decide whether to drive. If you have been drinking, do not drive.",
    };
  },

  "body-surface-area-bsa-calculator": (p) => {
    const h = p.height, w = p.weight;
    const f = {
      Mosteller: Math.sqrt((h * w) / 3600),
      DuBois: 0.007184 * w ** 0.425 * h ** 0.725,
      Haycock: 0.024265 * w ** 0.5378 * h ** 0.3964,
      "Gehan-George": 0.0235 * w ** 0.51456 * h ** 0.42246,
    };
    const vals = Object.values(f), avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return {
      answer: `BSA about ${f.Mosteller.toFixed(2)} m2 (Mosteller)`,
      mosteller: rPy(f.Mosteller, 3), duBois: rPy(f.DuBois, 3), haycock: rPy(f.Haycock, 3), gehanGeorge: rPy(f["Gehan-George"], 3),
      average: rPy(avg, 3), spreadBetweenFormulas: rPy(Math.max(...vals) - Math.min(...vals), 3),
      note: "Doctors choose the formula. Never use this to work out a medicine dose yourself.",
    };
  },

  "target-steps-distance-calories-converter": (p) => {
    const stride = (p.height / 100) * (p.sex === "male" ? 0.415 : 0.413);
    const met = p.speed < 4.5 ? 2.8 : p.speed < 5.5 ? 3.5 : p.speed < 6.5 ? 4.3 : 5.0;
    const perKmKcal = (met * p.weight) / p.speed;
    const km = p.from === "steps" ? (p.value * stride) / 1000 : p.from === "km" ? p.value : p.value / perKmKcal;
    const steps = (km * 1000) / stride, hours = km / p.speed;
    return {
      answer: `${rPy(steps).toLocaleString("en-US")} steps = ${km.toFixed(2)} km, about ${(hours * 60).toFixed(0)} min and ${(km * perKmKcal).toFixed(0)} kcal`,
      steps: rPy(steps), distanceKm: rPy(km, 3), distanceMiles: rPy(km / 1.609344, 3),
      strideLengthCm: rPy(stride * 100, 1), walkingMinutes: rPy(hours * 60, 1), caloriesBurned: rPy(km * perKmKcal),
      met, stepsPerMinute: rPy(steps / (hours * 60)),
      note: "Stride length is estimated from height. Measuring your own stride gives a better result.",
    };
  },

  "sleep-efficiency-schedule-analyzer": (p) => {
    const rows: Record<string, unknown>[] = [], effs: number[] = [], beds: number[] = [], sleeps: number[] = [];
    linesOf(p.nights, 60).forEach((ln, idx) => {
      const i = idx + 1, parts = ln.split("|").map((x) => x.trim());
      if (parts.length < 3) throw xErr("INVALID_LINE", `Line ${i} ('${ln.slice(0, 40)}') needs: date | bedtime | wake time | fall-asleep minutes | awake minutes.`);
      const b = clockMin(parts[1], `Bedtime on line ${i}`), w = clockMin(parts[2], `Wake time on line ${i}`);
      const tib = (((w - b) % 1440) + 1440) % 1440;
      if (tib === 0) throw xErr("INVALID_TIME", `Line ${i}: bedtime and wake time are the same.`);
      const lat = parts[3] ? Number(parts[3]) : 0, awk = parts[4] ? Number(parts[4]) : 0;
      if (lat < 0 || awk < 0 || lat + awk >= tib) throw xErr("INVALID_NUMBER", `Line ${i}: the minutes awake must be below the time in bed (${tib} min).`);
      const sl = tib - lat - awk, eff = (sl / tib) * 100;
      effs.push(eff); sleeps.push(sl); beds.push(b + (b < 720 ? 1440 : 0));
      rows.push({
        night: parts[0],
        "time in bed": `${Math.floor(tib / 60)}h ${String(tib % 60).padStart(2, "0")}m`,
        asleep: `${Math.floor(sl / 60)}h ${String(Math.round(sl % 60)).padStart(2, "0")}m`,
        efficiency: `${eff.toFixed(1)}%`,
        rating: eff >= 85 ? "good (85%+)" : eff >= 75 ? "fair (75-84%)" : "low (under 75%)",
      });
    });
    if (!rows.length) throw xErr("EMPTY_INPUT", "Please add at least one night.");
    const avgEff = effs.reduce((a, b) => a + b, 0) / effs.length, avgSl = sleeps.reduce((a, b) => a + b, 0) / sleeps.length;
    const meanB = beds.reduce((a, b) => a + b, 0) / beds.length;
    const sd = Math.sqrt(beds.reduce((a, x) => a + (x - meanB) ** 2, 0) / beds.length);
    const debt = Math.max(0, p.need * 60 - avgSl) * rows.length;
    return {
      answer: `Average sleep ${(avgSl / 60).toFixed(1)} h at ${avgEff.toFixed(1)}% efficiency`,
      nights: rows.length, averageEfficiencyPercent: rPy(avgEff, 1), averageSleepHours: rPy(avgSl / 60, 2),
      bedtimeVariationMinutes: rPy(sd), regularity: sd < 30 ? "very regular" : sd < 60 ? "fairly regular" : "irregular",
      sleepDebtHours: rPy(debt / 60, 1), nightsTable: rows,
      note: "Educational only. See a doctor if you have trouble sleeping for weeks.",
    };
  },
});
