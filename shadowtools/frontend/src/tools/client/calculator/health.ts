/* Calculator Tools - health, everyday, units and shapes (8), ported from shadowtools-worker/app/tools/calc_health_everyday.py.
 * The health tools are for general information only (not medical advice). */
import { ClientToolError, choice, noFiles, optBool, optStr, type Options, type ReportData, type ReportEngine } from "../shared/report";
import { CEIL, D, FLOOR, HALF_EVEN, amount, dec, integral, money as M, need, num, plain, type Dec } from "../shared/decimal";
import { Fraction } from "../shared/fraction";
import { PyRandom, SecureRandom, randint, sampleRange, type BitSource } from "../shared/py-random";
import { formatG } from "./expression";

const LB = new D("0.45359237");
const IN = new D("2.54");
const tooBig = () => new ClientToolError("NUMBER_TOO_LARGE", "The numbers are too large or too complicated to calculate safely.");

// ------------------------------------------------------------------------------------------------- body maths
function body(o: Options): { units: "metric" | "imperial"; w: Dec; h: Dec } {
  const units = choice(o, "units", ["metric", "imperial"] as const, "metric");
  let w = need(dec(o, "weight", { label: "the weight", positive: true, hi: 1500 }), "the weight");
  if (units === "imperial") w = w.mul(LB);
  if (w.lt(2) || w.gt(650)) throw new ClientToolError("INVALID_RANGE", "The weight must be between 2 kg (4.4 lb) and 650 kg (1,433 lb).");
  let h: Dec;
  if (units === "metric") {
    h = need(dec(o, "height", { label: "the height (cm)", positive: true, hi: 500 }), "the height");
  } else {
    const ft = dec(o, "heightFeet", { label: "the height in feet", def: 0, nonneg: true, hi: 9 }) ?? new D(0);
    const inch = dec(o, "heightInches", { label: "the height in inches", def: 0, nonneg: true, hi: 120 }) ?? new D(0);
    h = ft.mul(12).add(inch).mul(IN);
    if (h.lte(0)) throw new ClientToolError("MISSING_OPTION", "Please enter the height in feet and inches.");
  }
  if (h.lt(50) || h.gt(272))
    throw new ClientToolError("INVALID_RANGE", "The height must be between 50 cm (1 ft 8 in) and 272 cm (8 ft 11 in).");
  return { units, w, h };
}

const kgText = (kg: Dec, units: string) => (units === "imperial" ? `${plain(kg.div(LB), 1)} lb` : `${plain(kg, 1)} kg`);

export const bmiCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const { units, w, h } = body(o);
  const std = choice(o, "standard", ["who", "asian"] as const, "who");
  const m = h.div(100);
  const bmi = w.div(m.mul(m));
  const cuts = (std === "who" ? ["18.5", "25", "30", "35", "40"] : ["18.5", "23", "27.5", "32.5", "37.5"]).map((c) => new D(c));
  const names = ["Underweight", "Healthy weight", "Overweight", "Obese class I", "Obese class II", "Obese class III"];
  const cat = names[cuts.filter((c) => bmi.gte(c)).length];
  const lo = cuts[0].mul(m).mul(m);
  const hi = cuts[1].mul(m).mul(m).sub("0.05");
  const out: ReportData = {
    bmi: num(bmi, 1),
    catalog: cat,
    standard: std === "who" ? "WHO" : "Asian-Pacific",
    healthyWeightRange: `${kgText(lo, units)} to ${kgText(hi, units)}`,
    healthyBmiRange: `${cuts[0].toString()} to ${cuts[1].sub("0.1").toString()}`,
  };
  if (bmi.lt(cuts[0])) out.toReachHealthy = `gain about ${kgText(lo.sub(w), units)}`;
  else if (bmi.gte(cuts[1])) out.toReachHealthy = `lose about ${kgText(w.sub(hi), units)}`;
  else out.toReachHealthy = "you are already in the healthy range";
  out.ranges = names.map((n, i) => ({
    catalog: n,
    bmiFrom: i === 0 ? "0" : cuts[i - 1].toString(),
    bmiTo: i < cuts.length ? cuts[i].toString() : "above",
  }));
  out.note = "BMI is a screening number only. It does not measure body fat, muscle or health. Ask a doctor for advice.";
  return out;
};

const ACTIVITY = { sedentary: "1.2", light: "1.375", moderate: "1.55", active: "1.725", veryActive: "1.9" } as const;
type Activity = keyof typeof ACTIVITY;

export const bmrCalorieCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const { w, h } = body(o);
  const sex = choice(o, "sex", ["male", "female"] as const, "male");
  const age = need(dec(o, "age", { label: "the age", integer: true, lo: 15, hi: 100 }), "the age");
  const formula = choice(o, "formula", ["mifflin", "harris"] as const, "mifflin");
  const act = choice(o, "activity", Object.keys(ACTIVITY) as Activity[], "light");
  let bmr: Dec;
  if (formula === "mifflin")
    bmr = w
      .mul(10)
      .add(h.mul("6.25"))
      .sub(age.mul(5))
      .add(sex === "male" ? 5 : -161);
  else if (sex === "male") bmr = new D("88.362").add(w.mul("13.397")).add(h.mul("4.799")).sub(age.mul("5.677"));
  else bmr = new D("447.593").add(w.mul("9.247")).add(h.mul("3.098")).sub(age.mul("4.330"));
  const mult = new D(ACTIVITY[act]);
  const tdee = bmr.mul(mult);
  const goals: [string, number][] = [
    ["Lose weight steadily (about 0.5 kg / 1 lb a week)", -500],
    ["Maintain weight", 0],
    ["Gain weight steadily (about 0.5 kg / 1 lb a week)", 500],
  ];
  return {
    bmrCaloriesPerDay: num(integral(bmr), 0),
    maintenanceCaloriesPerDay: num(integral(tdee), 0),
    activityLevel: act,
    activityMultiplier: num(mult, 3),
    formula: formula === "mifflin" ? "Mifflin-St Jeor" : "Revised Harris-Benedict",
    goals: goals.map(([g, d]) => ({ goal: g, caloriesPerDay: num(integral(tdee.add(d)), 0) })),
    note: "These are estimates for healthy adults. Do not eat below 1,200 (women) or 1,500 (men) calories a day without a doctor's advice.",
  };
};

export const bodyFatCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const method = choice(o, "method", ["navy", "bmi"] as const, "navy");
  const sex = choice(o, "sex", ["male", "female"] as const, "male");
  const units = choice(o, "units", ["metric", "imperial"] as const, "metric");
  const k = units === "imperial" ? IN : new D(1);
  const wk = units === "imperial" ? LB : new D(1);
  const cm = (name: string, label: string) => need(dec(o, name, { label, positive: true, hi: 300 }), label).mul(k);
  let bf: Dec;
  let w: Dec | null = null;
  if (method === "navy") {
    const h = cm("height", "the height");
    const neck = cm("neck", "the neck size");
    const waist = cm("waist", "the waist size");
    if (sex === "male") {
      if (waist.lte(neck)) throw new ClientToolError("INVALID_RANGE", "The waist must be larger than the neck.");
      bf = new D(495).div(new D("1.0324").sub(new D("0.19077").mul(waist.sub(neck).log(10))).add(new D("0.15456").mul(h.log(10)))).sub(450);
    } else {
      const hip = cm("hip", "the hip size");
      if (waist.add(hip).lte(neck)) throw new ClientToolError("INVALID_RANGE", "Waist plus hip must be larger than the neck.");
      bf = new D(495)
        .div(new D("1.29579").sub(new D("0.35004").mul(waist.add(hip).sub(neck).log(10))).add(new D("0.22100").mul(h.log(10))))
        .sub(450);
    }
    const rawW = o.weight;
    if (rawW !== undefined && rawW !== null && rawW !== "")
      w = (dec(o, "weight", { label: "the weight", positive: true, hi: 1500 }) as Dec).mul(wk);
  } else {
    const h = cm("height", "the height");
    w = need(dec(o, "weight", { label: "the weight", positive: true, hi: 1500 }), "the weight").mul(wk);
    if (w.lt(2) || w.gt(650) || h.lt(50) || h.gt(272))
      throw new ClientToolError("INVALID_RANGE", "The weight must be 2 to 650 kg and the height 50 to 272 cm.");
    const age = need(dec(o, "age", { label: "the age", integer: true, lo: 15, hi: 100 }), "the age");
    const bmi = w.div(h.div(100).pow(2));
    bf = new D("1.20")
      .mul(bmi)
      .add(new D("0.23").mul(age))
      .sub(sex === "male" ? "10.8" : 0)
      .sub("5.4");
  }
  if (bf.lt(2) || bf.gt(75)) {
    throw new ClientToolError(
      "INVALID_RANGE",
      "These measurements give a body fat figure outside the normal range (2% to 75%). Please check them.",
    );
  }
  const cuts: [number, string][] =
    sex === "male"
      ? [
          [6, "Essential fat"],
          [14, "Athletes"],
          [18, "Fitness"],
          [25, "Average"],
          [101, "Above average"],
        ]
      : [
          [14, "Essential fat"],
          [21, "Athletes"],
          [25, "Fitness"],
          [32, "Average"],
          [101, "Above average"],
        ];
  const cat = cuts.find(([c]) => bf.lt(c))![1];
  const out: ReportData = {
    bodyFatPercent: num(bf, 1),
    catalog: cat,
    method: method === "navy" ? "US Navy tape measure" : "BMI-based estimate",
  };
  if (w !== null) {
    out.fatMass = kgText(w.mul(bf).div(100), units);
    out.leanMass = kgText(w.mul(new D(1).sub(bf.div(100))), units);
  }
  out.note = "This is an estimate. A DEXA scan or a doctor gives a more exact figure.";
  return out;
};

// ------------------------------------------------------------------------------------------------- unit converter
type UnitTable = Record<string, [Fraction, string[]]>;
const f = (s: string | number) => Fraction.of(s);
const ratio = (a: number, b: number) => new Fraction(BigInt(a), BigInt(b));

export const UNITS: Record<string, UnitTable> = {
  length: {
    mm: [f("0.001"), ["millimeter", "millimetre", "millimeters", "millimetres"]],
    cm: [f("0.01"), ["centimeter", "centimetre", "centimeters", "centimetres"]],
    m: [f(1), ["meter", "metre", "meters", "metres"]],
    km: [f(1000), ["kilometer", "kilometre", "kilometers", "kilometres"]],
    in: [f("0.0254"), ["inch", "inches", '"']],
    ft: [f("0.3048"), ["foot", "feet", "'"]],
    yd: [f("0.9144"), ["yard", "yards"]],
    mi: [f("1609.344"), ["mile", "miles"]],
    nmi: [f(1852), ["nauticalmile", "nauticalmiles"]],
    um: [f("0.000001"), ["micrometer", "micron", "µm"]],
  },
  mass: {
    mg: [f("0.000001"), ["milligram", "milligrams"]],
    g: [f("0.001"), ["gram", "grams"]],
    kg: [f(1), ["kilogram", "kilograms", "kilo", "kilos"]],
    t: [f(1000), ["tonne", "tonnes", "metricton"]],
    oz: [f("0.028349523125"), ["ounce", "ounces"]],
    lb: [f("0.45359237"), ["lbs", "pound", "pounds"]],
    st: [f("6.35029318"), ["stone", "stones"]],
    ton: [f("907.18474"), ["ustons", "shortton", "shorttons"]],
  },
  volume: {
    ml: [f("0.001"), ["milliliter", "millilitre", "milliliters", "millilitres", "cc"]],
    l: [f(1), ["liter", "litre", "liters", "litres"]],
    m3: [f(1000), ["cubicmeter", "cubicmetre"]],
    tsp: [f("0.00492892159375"), ["teaspoon", "teaspoons"]],
    tbsp: [f("0.01478676478125"), ["tablespoon", "tablespoons"]],
    floz: [f("0.0295735295625"), ["fluidounce", "fluidounces", "usfloz"]],
    cup: [f("0.2365882365"), ["cups", "uscup"]],
    pt: [f("0.473176473"), ["pint", "pints"]],
    qt: [f("0.946352946"), ["quart", "quarts"]],
    gal: [f("3.785411784"), ["gallon", "gallons", "usgallon"]],
    galuk: [f("4.54609"), ["ukgallon", "imperialgallon"]],
  },
  area: {
    mm2: [f("0.000001"), []],
    cm2: [f("0.0001"), ["squarecentimeter"]],
    m2: [f(1), ["squaremeter", "sqm"]],
    ha: [f(10000), ["hectare", "hectares"]],
    km2: [f(1000000), ["squarekilometer", "sqkm"]],
    in2: [f("0.00064516"), ["squareinch", "sqin"]],
    ft2: [f("0.09290304"), ["squarefoot", "squarefeet", "sqft"]],
    yd2: [f("0.83612736"), ["squareyard", "sqyd"]],
    acre: [f("4046.8564224"), ["acres"]],
    mi2: [f("2589988.110336"), ["squaremile", "sqmi"]],
  },
  speed: {
    mps: [f(1), ["m/s", "meterpersecond"]],
    kph: [ratio(5, 18), ["km/h", "kmh", "kmph", "kilometerperhour"]],
    mph: [f("0.44704"), ["mi/h", "mileperhour", "milesperhour"]],
    knot: [ratio(463, 900), ["knots", "kn", "kt"]],
    fps: [f("0.3048"), ["ft/s"]],
  },
  time: {
    ms: [f("0.001"), ["millisecond", "milliseconds"]],
    s: [f(1), ["sec", "second", "seconds"]],
    min: [f(60), ["minute", "minutes", "mins"]],
    h: [f(3600), ["hr", "hour", "hours", "hrs"]],
    day: [f(86400), ["days", "d"]],
    week: [f(604800), ["weeks", "wk"]],
    month: [f(2629746), ["months"]],
    year: [f(31556952), ["years", "yr", "yrs"]],
  },
  data: {
    bit: [ratio(1, 8), ["bits"]],
    B: [f(1), ["byte", "bytes"]],
    KB: [f(1000), ["kilobyte", "kilobytes"]],
    MB: [f(10 ** 6), ["megabyte", "megabytes"]],
    GB: [f(10 ** 9), ["gigabyte", "gigabytes"]],
    TB: [f(10 ** 12), ["terabyte", "terabytes"]],
    PB: [f(10 ** 15), ["petabyte", "petabytes"]],
    KiB: [f(1024), ["kibibyte"]],
    MiB: [f(1024 ** 2), ["mebibyte"]],
    GiB: [f(1024 ** 3), ["gibibyte"]],
    TiB: [f(1024 ** 4), ["tebibyte"]],
  },
  energy: {
    J: [f(1), ["joule", "joules"]],
    kJ: [f(1000), ["kilojoule", "kilojoules"]],
    cal: [f("4.184"), ["calorie", "calories"]],
    kcal: [f(4184), ["kilocalorie", "kilocalories", "Cal"]],
    Wh: [f(3600), ["watthour"]],
    kWh: [f(3600000), ["kilowatthour", "kilowatthours"]],
    BTU: [f("1055.05585262"), ["btu"]],
  },
  pressure: {
    Pa: [f(1), ["pascal", "pascals"]],
    kPa: [f(1000), ["kilopascal"]],
    bar: [f(100000), ["bars"]],
    psi: [f("6894.757293168"), ["poundpersquareinch"]],
    atm: [f(101325), ["atmosphere", "atmospheres"]],
    mmHg: [f("133.322387415"), ["torr"]],
  },
  temperature: { C: [f(1), ["celsius", "°c", "degc"]], F: [f(1), ["fahrenheit", "°f", "degf"]], K: [f(1), ["kelvin"]] },
};

const DEFAULT_PAIR: Record<string, [string, string]> = {
  length: ["km", "mi"],
  mass: ["kg", "lb"],
  volume: ["l", "gal"],
  area: ["m2", "ft2"],
  speed: ["kph", "mph"],
  time: ["h", "min"],
  data: ["GB", "MB"],
  energy: ["kWh", "kJ"],
  pressure: ["bar", "psi"],
  temperature: ["C", "F"],
};

const normUnit = (s: string) => s.replace(/[\s._-]/g, "").toLowerCase();

function aliasMap(cat: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const [code, [, al]] of Object.entries(UNITS[cat])) for (const a of [code, ...al]) m.set(normUnit(a), code);
  for (const code of Object.keys(UNITS[cat])) m.set(code, code);
  return m;
}

function unitOf(cat: string, text: string): string {
  const t = (text ?? "").trim();
  const amap = aliasMap(cat);
  let key = amap.has(t) ? t : normUnit(t);
  if (!amap.has(key) && key.endsWith("s") && amap.has(key.slice(0, -1))) key = key.slice(0, -1);
  const hit = amap.get(key);
  if (!hit)
    throw new ClientToolError(
      "INVALID_OPTION",
      `'${t.slice(0, 30)}' is not a ${cat} unit I know. Try one of: ${Object.keys(UNITS[cat]).join(", ")}.`,
    );
  return hit;
}

const ABS_ZERO = f("273.15");
const NINE_FIFTHS = ratio(9, 5);

function temp(v: Fraction, a: string, b: string): Fraction {
  const c = a === "C" ? v : a === "F" ? v.sub(f(32)).mul(ratio(5, 9)) : v.sub(ABS_ZERO);
  if (c.cmp(ABS_ZERO.neg()) < 0)
    throw new ClientToolError("INVALID_RANGE", "That is below absolute zero (-273.15 °C), which is not possible.");
  return b === "C" ? c : b === "F" ? c.mul(NINE_FIFTHS).add(f(32)) : c.add(ABS_ZERO);
}

const fracDec = (fr: Fraction) => new D(fr.num.toString()).div(fr.den.toString());

function sig(x: Dec): string {
  if (x.isZero()) return "0";
  if (x.abs().gte("1e12") || x.abs().lt("1e-9")) return formatG(x.toNumber(), 10);
  const s = x.toDecimalPlaces(10, HALF_EVEN).toFixed(10).replace(/0+$/, "").replace(/\.$/, "");
  return s || "0";
}

export const unitConverter: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const cat = choice(o, "catalog", Object.keys(UNITS), "length");
  const v = need(dec(o, "value", { label: "the value" }), "the value");
  const [d0, d1] = DEFAULT_PAIR[cat];
  const a = unitOf(cat, optStr(o, "fromUnit", d0, 40) || d0);
  const b = unitOf(cat, optStr(o, "toUnit", d1, 40) || d1);
  const fv = Fraction.parse(v.toFixed());
  const tbl = UNITS[cat];
  const conv = (x: Fraction, u: string, w: string) => (cat === "temperature" ? temp(x, u, w) : x.mul(tbl[u][0]).div(tbl[w][0]));
  const res = fracDec(conv(fv, a, b));
  const out: ReportData = {
    catalog: cat,
    value: plain(v, 10),
    from: a,
    to: b,
    converted: sig(res),
    sentence: `${plain(v, 10)} ${a} = ${sig(res)} ${b}`,
  };
  if (cat !== "temperature") out.oneFromEquals = `1 ${a} = ${sig(fracDec(conv(f(1), a, b)))} ${b}`;
  out.allUnits = Object.keys(tbl).map((u) => ({ unit: u, value: sig(fracDec(conv(fv, a, u))) }));
  return out;
};

// ------------------------------------------------------------------------------------------------- fuel and power
const GAL = new D("3.785411784");
const MI = new D("1.609344");

export const fuelTripCostCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const dist = need(amount(o, "distance", "the distance", { positive: true }), "the distance");
  if (dist.gt(1_000_000)) throw new ClientToolError("INVALID_RANGE", "The distance cannot be more than 1,000,000.");
  const dunit = choice(o, "distanceUnit", ["km", "mi"] as const, "km");
  const eunit = choice(o, "efficiencyUnit", ["l100km", "kmpl", "mpg"] as const, "l100km");
  const eff = need(dec(o, "efficiency", { label: "the fuel efficiency", positive: true, hi: 1000 }), "the fuel efficiency");
  const price = need(amount(o, "fuelPrice", "the fuel price"), "the fuel price");
  const punit = choice(o, "priceUnit", ["liter", "gallon"] as const, "liter");
  const rt = optBool(o, "roundTrip", false);
  const people =
    (dec(o, "passengers", { label: "the number of people sharing", def: 1, integer: true, lo: 1, hi: 100 }) ?? new D(1)).toNumber() || 1;
  let km = dunit === "km" ? dist : dist.mul(MI);
  if (rt) km = km.mul(2);
  const liters = eunit === "l100km" ? km.mul(eff).div(100) : eunit === "kmpl" ? km.div(eff) : km.div(MI).div(eff).mul(GAL);
  const cost = punit === "liter" ? liters.mul(price) : liters.div(GAL).mul(price);
  return {
    tripDistance: `${plain(km, 2)} km (${plain(km.div(MI), 2)} mi)`,
    fuelNeededLiters: num(liters, 2),
    fuelNeededGallons: num(liters.div(GAL), 2),
    totalFuelCost: M(cost),
    costPerKm: km.isZero() ? "0.00" : M(cost.div(km)),
    costPerMile: M(cost.div(km.div(MI))),
    eachPersonPays: M(cost.div(people)),
    co2Kg: num(liters.mul("2.31"), 1),
    note: "CO2 is an estimate for petrol (2.31 kg per liter).",
  };
};

export const electricityCostCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const power = need(amount(o, "power", "the power", { positive: true }), "the power");
  const punit = choice(o, "powerUnit", ["W", "kW"] as const, "W");
  const hours = need(dec(o, "hoursPerDay", { label: "the hours used per day", positive: true, hi: 24 }), "the hours per day");
  const days = dec(o, "daysPerMonth", { label: "the days used per month", def: 30, positive: true, hi: 31 }) as Dec;
  const price = need(amount(o, "pricePerKwh", "the price per kWh"), "the price per kWh");
  const qty =
    (dec(o, "quantity", { label: "the number of devices", def: 1, integer: true, lo: 1, hi: 100000 }) ?? new D(1)).toNumber() || 1;
  const kw = (punit === "W" ? power.div(1000) : power).mul(qty);
  const day = kw.mul(hours);
  const month = day.mul(days);
  const year = day.mul(days).mul(12);
  return {
    powerUsed: `${plain(kw.mul(1000), 2)} W`,
    kwhPerDay: num(day, 4),
    kwhPerMonth: num(month, 3),
    kwhPerYear: num(year, 2),
    costPerHour: M(kw.mul(price)),
    costPerDay: M(day.mul(price)),
    costPerMonth: M(month.mul(price)),
    costPerYear: M(year.mul(price)),
  };
};

// ------------------------------------------------------------------------------------------------- geometry
const SHAPES = [
  "circle",
  "ellipse",
  "rectangle",
  "square",
  "triangle",
  "triangleSides",
  "trapezoid",
  "parallelogram",
  "regularPolygon",
  "sphere",
  "cube",
  "cuboid",
  "cylinder",
  "cone",
  "pyramid",
] as const;

function g(x: number): number {
  if (!Number.isFinite(x)) throw tooBig();
  return num(new D(x), 6) as number;
}

export const geometryAreaVolumeCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const shape = choice(o, "shape", SHAPES, "circle");
  const n = (name: string, label: string) => need(dec(o, name, { label, positive: true, hi: 1_000_000_000 }), label).toNumber();
  const pi = Math.PI;
  const out: ReportData = { shape };
  const set = (vals: Record<string, number>) => Object.entries(vals).forEach(([k, v]) => (out[k] = g(v)));
  if (shape === "circle") {
    const r = n("radius", "the radius");
    set({ area: pi * r * r, circumference: 2 * pi * r, diameter: 2 * r });
  } else if (shape === "ellipse") {
    const a = n("radius", "the first radius");
    const b = n("radius2", "the second radius");
    set({ area: pi * a * b, perimeterApprox: pi * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))) });
  } else if (shape === "rectangle") {
    const l = n("length", "the length");
    const w = n("width", "the width");
    set({ area: l * w, perimeter: 2 * (l + w), diagonal: Math.hypot(l, w) });
  } else if (shape === "square") {
    const s = n("side", "the side");
    set({ area: s * s, perimeter: 4 * s, diagonal: s * Math.SQRT2 });
  } else if (shape === "triangle") {
    const b = n("base", "the base");
    const h = n("height", "the height");
    set({ area: (b * h) / 2 });
  } else if (shape === "triangleSides") {
    const a = n("side", "side a");
    const b = n("side2", "side b");
    const c = n("side3", "side c");
    if (a + b <= c || a + c <= b || b + c <= a) {
      throw new ClientToolError(
        "INVALID_RANGE",
        "These three sides cannot make a triangle: each side must be shorter than the other two added together.",
      );
    }
    const s = (a + b + c) / 2;
    const area = Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - c)));
    set({ area, perimeter: a + b + c, heightOnSideA: (2 * area) / a });
  } else if (shape === "trapezoid") {
    const a = n("base", "the first base");
    const b = n("base2", "the second base");
    const h = n("height", "the height");
    set({ area: ((a + b) / 2) * h });
  } else if (shape === "parallelogram") {
    const b = n("base", "the base");
    const h = n("height", "the height");
    set({ area: b * h });
    if (o.side !== undefined && o.side !== null && o.side !== "") set({ perimeter: 2 * (b + n("side", "the slanted side")) });
  } else if (shape === "regularPolygon") {
    const k = need(dec(o, "sides", { label: "the number of sides", integer: true, lo: 3, hi: 1000 }), "the number of sides").toNumber();
    const s = n("side", "the side length");
    out.sides = k;
    set({ area: (k * s * s) / (4 * Math.tan(pi / k)), perimeter: k * s, apothem: s / (2 * Math.tan(pi / k)) });
  } else if (shape === "sphere") {
    const r = n("radius", "the radius");
    set({ volume: (4 / 3) * pi * r ** 3, surfaceArea: 4 * pi * r * r, diameter: 2 * r });
  } else if (shape === "cube") {
    const s = n("side", "the side");
    set({ volume: s ** 3, surfaceArea: 6 * s * s, spaceDiagonal: s * Math.sqrt(3) });
  } else if (shape === "cuboid") {
    const l = n("length", "the length");
    const w = n("width", "the width");
    const h = n("height", "the height");
    set({ volume: l * w * h, surfaceArea: 2 * (l * w + l * h + w * h), spaceDiagonal: Math.sqrt(l * l + w * w + h * h) });
  } else if (shape === "cylinder") {
    const r = n("radius", "the radius");
    const h = n("height", "the height");
    set({ volume: pi * r * r * h, lateralArea: 2 * pi * r * h, surfaceArea: 2 * pi * r * (r + h) });
  } else if (shape === "cone") {
    const r = n("radius", "the radius");
    const h = n("height", "the height");
    const sl = Math.hypot(r, h);
    set({ volume: (pi * r * r * h) / 3, slantHeight: sl, surfaceArea: pi * r * (r + sl) });
  } else {
    const b = n("base", "the base side");
    const h = n("height", "the height");
    const sl = Math.sqrt(h * h + (b / 2) ** 2);
    set({ volume: (b * b * h) / 3, slantHeight: sl, surfaceArea: b * b + 2 * b * sl });
  }
  return out;
};

// ------------------------------------------------------------------------------------------------- random
export const randomNumberGenerator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const lo = dec(o, "min", { label: "the minimum", def: 1 }) as Dec;
  const hi = dec(o, "max", { label: "the maximum", def: 100 }) as Dec;
  const dp = (dec(o, "decimals", { label: "the decimal places", def: 0, integer: true, lo: 0, hi: 8 }) ?? new D(0)).toNumber();
  const count = (dec(o, "count", { label: "how many numbers", def: 1, integer: true, lo: 1, hi: 1000 }) ?? new D(1)).toNumber() || 1;
  if (lo.gt(hi)) throw new ClientToolError("INVALID_RANGE", "The minimum cannot be bigger than the maximum.");
  const scale = new D(10).pow(dp);
  const a = BigInt(integral(lo.mul(scale), CEIL).toFixed(0));
  const b = BigInt(integral(hi.mul(scale), FLOOR).toFixed(0));
  if (a > b) throw new ClientToolError("INVALID_RANGE", "There is no number in that range with the decimal places you chose.");
  const unique = optBool(o, "unique", false);
  const srt = optBool(o, "sorted", false);
  const seed = (optStr(o, "seed", "", 100) ?? "").trim();
  const rng: BitSource = seed ? new PyRandom(seed) : new SecureRandom();
  const span = b - a + 1n;
  let vals: bigint[];
  if (unique) {
    if (BigInt(count) > span) {
      throw new ClientToolError(
        "INVALID_RANGE",
        `You asked for ${count} different numbers but the range only has ${span}. Widen the range or lower the count.`,
      );
    }
    if (span <= 2_000_000n) {
      vals = sampleRange(rng, a, b, count);
    } else {
      vals = [...new Set(Array.from({ length: count * 2 }, () => randint(rng, a, b)))].slice(0, count);
    }
    while (vals.length < count) {
      const x = randint(rng, a, b);
      if (!vals.includes(x)) vals.push(x);
    }
  } else {
    vals = Array.from({ length: count }, () => randint(rng, a, b));
  }
  if (srt) vals.sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
  const nums = vals.map((v) => new D(v.toString()).div(scale));
  const fmt = (x: Dec) => (dp ? x.toDecimalPlaces(dp, HALF_EVEN).toFixed(dp) : x.trunc().toFixed(0));
  const total = nums.reduce((acc, x) => acc.add(x), new D(0));
  const out: ReportData = {
    count,
    range: `${fmt(new D(a.toString()).div(scale))} to ${fmt(new D(b.toString()).div(scale))}`,
    numbers: nums.map(fmt).join(", "),
    sum: plain(total, dp),
    average: plain(total.div(count), Math.max(dp, 2)),
    uniqueNumbers: unique,
    source: seed ? "repeatable (seed given)" : "cryptographically secure",
  };
  if (count === 1) out.number = fmt(nums[0]);
  return out;
};
