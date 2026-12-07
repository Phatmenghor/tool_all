/* All 20 Household & Daily Life Tools (100% browser-side, port of home_tools.py). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/household-daily-life-tools.json";
import { buildPdfDoc } from "../shared/pdf-doc";
import { pyRound } from "../shared/py";
import { FileOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const rPy = (x: number, nd = 2) => Number(pyRound(x, nd));
const rInt = (x: number) => Number(pyRound(x, 0));
const fN = (x: number, nd: number) => rPy(x, nd).toFixed(nd);
const pyFloatStr = (x: number) => (Number.isInteger(x) ? `${x}.0` : String(x));
const gFmt = (x: number) => String(Number(x.toPrecision(6)));

function parseNum(v: unknown, label = "A number", lo?: number, hi?: number): number {
  const s = String(v ?? "").trim().replace(/,/g, "");
  const x = s === "" ? NaN : Number(s);
  if (Number.isNaN(x)) throw xErr("INVALID_NUMBER", `${label} must be a number, not '${String(v).slice(0, 20)}'.`);
  if (!Number.isFinite(x) || (lo !== undefined && x < lo) || (hi !== undefined && x > hi)) {
    throw xErr("INVALID_NUMBER", `${label} is out of range.`);
  }
  return x;
}

function parseRows(raw: string, n: number, label = "line", cap = 500, minc?: number): string[][] {
  const out: string[][] = [];
  for (const ln of linesOf(raw, cap)) {
    const parts = ln.split("|").map((x) => x.trim());
    if (parts.length < (minc ?? n)) {
      throw xErr("INVALID_LINE", `Line '${ln.slice(0, 40)}' needs ${minc ?? n} parts separated by | (${label}).`);
    }
    while (parts.length < n) parts.push("");
    out.push(parts);
  }
  if (!out.length) throw xErr("EMPTY_INPUT", `Add at least one ${label} line.`);
  return out;
}

function allocLargestRemainder(total: number, weights: number[]): number[] {
  const s = weights.reduce((a, b) => a + b, 0);
  if (s <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / s);
  const out = raw.map((x) => Math.floor(x));
  const remCount = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - out[i], i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < remCount; k++) out[order[k][1]] += 1;
  return out;
}

const VOL_MAP: Record<string, number> = {
  sofa: 1.8, armchair: 0.8, "double bed": 1.6, "single bed": 1.0, mattress: 0.6,
  wardrobe: 1.4, dresser: 0.8, bookshelf: 0.7, "dining table": 1.0, "dining chair": 0.2,
  desk: 0.8, "office chair": 0.3, tv: 0.3, fridge: 1.0, "washing machine": 0.6,
  microwave: 0.1, "coffee table": 0.3, bicycle: 0.5, box: 0.07, "large box": 0.1,
};
const TRUCKS: [string, number][] = [
  ["Small van", 8], ["Medium van (3.5 t)", 15], ["7.5 t truck", 28], ["12 t truck", 40], ["Large 18 t truck", 55],
];

const CARE_MAP: Record<string, string> = {
  "wash 30": "Machine wash at up to 30 C (a tub with one dot or the number 30). Gentle colors and synthetics.",
  "wash 40": "Machine wash at up to 40 C. Most everyday cottons and blends.",
  "wash 60": "Machine wash at up to 60 C. White cotton, bedding and towels.",
  "wash 95": "Machine wash at up to 95 C. Heavy white cotton only.",
  "hand wash": "A tub with a hand. Wash by hand in lukewarm water and do not wring or twist.",
  "do not wash": "A crossed-out tub. Do not wash in water. Dry clean or spot clean only.",
  "do not bleach": "A crossed-out triangle. Do not use any bleach.",
  "bleach ok": "An empty triangle. Any bleach may be used when needed.",
  "non-chlorine bleach": "A triangle with lines. Use only oxygen (non-chlorine) bleach.",
  "tumble dry low": "A square with a circle and one dot. Tumble dry on low heat.",
  "tumble dry normal": "A square with a circle and two dots. Tumble dry on normal heat.",
  "do not tumble dry": "A crossed-out square with a circle. Air dry instead.",
  "line dry": "A square with a curved line at the top. Hang to dry.",
  "dry flat": "A square with a horizontal line. Lay flat to dry.",
  "iron low": "An iron with one dot (up to 110 C). Silk, acrylic, nylon.",
  "iron medium": "An iron with two dots (up to 150 C). Wool, polyester.",
  "iron high": "An iron with three dots (up to 200 C). Cotton and linen.",
  "do not iron": "A crossed-out iron. Do not iron.",
  "dry clean": "A circle. Professional dry clean only. A letter inside tells the cleaner which solvent to use.",
  "do not dry clean": "A crossed-out circle. Do not dry clean.",
};

const STAIN_MAP: Record<string, string> = {
  coffee: "Rinse with cool water from the back. Dab with a mix of dish soap and white vinegar. Wash as usual. Old stains: soak in oxygen bleach.",
  "red wine": "Blot, do not rub. Cover with salt or baking soda for 10 minutes, rinse with cold water, then treat with dish soap and hydrogen peroxide on white cotton.",
  grease: "Sprinkle baking soda or cornstarch for 15 minutes, brush off, rub with dish soap, then wash on the hottest setting the label allows.",
  blood: "Always use COLD water. Soak, rub with plain soap, or dab with hydrogen peroxide on white cotton. Hot water sets the stain.",
  ink: "Dab with rubbing alcohol on a clean cloth under the stain, working from the edges in. Rinse and wash.",
  grass: "Pretreat with a little liquid laundry detergent and a soft brush. Soak 30 minutes, then wash. Use alcohol on cotton only.",
  sweat: "Soak in a mix of white vinegar and water for 30 minutes or use an enzyme detergent, then wash.",
  mud: "Let it dry fully, brush off the dirt, then wash with detergent.",
  tomato: "Rinse with cold water from the back, treat with dish soap, and wash. Sunlight helps fade the last of it on whites.",
  chocolate: "Scrape off, rinse with cold water, treat with detergent and warm water, then wash.",
  wax: "Freeze or chill, scrape off the hard wax, place paper towel over it and press with a warm iron to lift the rest.",
  "chewing gum": "Freeze with an ice pack until hard, then scrape it off. Treat any mark with dish soap.",
  rust: "Use lemon juice and salt in sun, or a rust remover made for fabric. Do not use chlorine bleach.",
  turmeric: "Rub with dish soap, then place in direct sun for a few hours. Wash as usual.",
};

const FAB_MAP: Record<string, string> = {
  cotton: "Cotton is tough. Use warm water and normal detergent.",
  silk: "Silk is delicate. Use cool water and mild soap, no hot water, no hard rubbing, and test on a hidden spot.",
  wool: "Wool is delicate. Cool water and wool detergent only, no wringing.",
  polyester: "Polyester tolerates warm water and dries fast. Avoid high heat.",
  linen: "Linen handles warm water. Iron damp.",
  denim: "Wash inside out in cold water to protect the color.",
  any: "",
};

const PACK_MAP: Record<string, string[]> = {
  basics: ["Passport / ID", "Phone and charger", "Wallet, cards and some cash", "Medication and small first-aid kit", "Toothbrush and toiletries", "Travel insurance details", "Power adapter", "Reusable water bottle"],
  hot: ["Light breathable clothes", "Sunscreen", "Sunglasses and hat", "Sandals", "Swimwear", "Insect repellent"],
  mild: ["Layers: t-shirts and a light jacket", "Comfortable walking shoes", "Compact umbrella"],
  cold: ["Warm coat", "Thermal base layers", "Gloves, scarf and beanie", "Warm socks", "Waterproof boots", "Lip balm and moisturizer"],
  beach: ["Swimwear and cover-up", "Beach towel", "Flip-flops", "Waterproof phone pouch"],
  hiking: ["Hiking boots", "Daypack", "Rain shell", "Headlamp", "Blister plasters", "Trail snacks"],
  business: ["Formal outfits", "Laptop and charger", "Business cards", "Notebook and pen", "Dress shoes"],
  city: ["Comfortable shoes", "Small crossbody bag", "Portable battery pack", "Offline maps downloaded"],
};

const MAINT_BASE: Record<string, string[]> = {
  Spring: ["Check the roof, gutters and downspouts for winter damage", "Service the air conditioner before the hot season", "Inspect windows, doors and seals", "Test smoke and carbon monoxide alarms; change batteries", "Clean outdoor furniture, deck and patio", "Look for pests, leaks and damp in the basement or loft", "Fertilize the lawn and prune shrubs"],
  Summer: ["Clean AC filters monthly", "Check outdoor lights and fences", "Clean the barbecue and outdoor kitchen", "Inspect and repair caulking around windows", "Water the garden early in the morning", "Check the sprinklers and irrigation timers", "Clean the dryer vent"],
  Fall: ["Clean gutters after the leaves fall", "Service the heating system", "Seal gaps and add weather-stripping", "Drain and store garden hoses", "Test the sump pump", "Rake leaves and aerate the lawn", "Stock emergency supplies and a flashlight"],
  Winter: ["Insulate exposed pipes", "Check for ice dams and clear snow from vents", "Replace furnace filters", "Test smoke and carbon monoxide alarms", "Reverse ceiling fans for warmth", "Check for drafts around windows", "Keep a spare key and a torch ready"],
};
const MAINT_EXTRA: Record<string, string[]> = {
  garden: ["Prune trees away from the house and wires", "Mulch beds and weed"],
  pool: ["Test and balance pool water weekly", "Clean pool filter and skimmer"],
  fireplace: ["Have the chimney swept and inspected", "Check the damper and use dry wood"],
  garage: ["Test the garage door auto-reverse", "Sort and clear stored items"],
};
const APT_SKIP = ["roof", "gutter", "lawn", "sump", "hose", "fence", "barbecue", "sprinkler", "basement", "deck", "shrub", "leaves", "snow"];

const KIDS_SIZES: [number, string, string][] = [
  [50, "0-1 month", "Newborn"], [56, "1-2 months", "0-3 months"], [62, "3 months", "3 months"],
  [68, "6 months", "6 months"], [74, "9 months", "9 months"], [80, "12 months", "12 months"],
  [86, "18-24 months", "18-24 months"], [92, "2-3 years", "2T"], [98, "3-4 years", "3T"],
  [104, "4-5 years", "4T"], [110, "5-6 years", "5"], [116, "6-7 years", "6"],
  [122, "7-8 years", "7"], [128, "8-9 years", "8"], [134, "9-10 years", "10"],
  [140, "10-11 years", "10-12"], [146, "11-12 years", "12"], [152, "12-13 years", "12-14"],
  [158, "13-14 years", "14"], [164, "14-15 years", "14-16"],
];

const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export const HOME_ENGINES = xkitEngine(catalog, {
  "household-50-30-20-budget-planner": (p) => {
    const inc = parseNum(p.income, "Income", 0.01);
    const tot: Record<string, number> = { need: 0.0, want: 0.0, saving: 0.0 };
    const rows: Record<string, unknown>[] = [];
    for (const [n, aRaw, kRaw] of parseRows(p.expenses, 3, "expense")) {
      const k = kRaw.toLowerCase().replace(/s+$/, "");
      if (!(k in tot)) throw xErr("INVALID_TYPE", `'${k.slice(0, 15)}' must be need, want or saving.`);
      const a = parseNum(aRaw, `Amount for ${n.slice(0, 20)}`, 0);
      tot[k] += a;
      rows.push({ name: n, amount: rPy(a), type: k });
    }
    const tg: Record<string, number> = { need: 50, want: 30, saving: 20 };
    const cats = Object.keys(tot).map((k) => {
      const t = (inc * tg[k]) / 100;
      return {
        category: k !== "saving" ? `${k[0].toUpperCase()}${k.slice(1)}s` : "Savings",
        targetPct: tg[k],
        target: rPy(t),
        actual: rPy(tot[k]),
        actualPct: rPy((100 * tot[k]) / inc, 1),
        variance: rPy(t - tot[k]),
        status: tot[k] > t && k !== "saving" ? "over" : tot[k] < t && k === "saving" ? "short" : "ok",
      };
    });
    const spent = Object.values(tot).reduce((a, b) => a + b, 0);
    return {
      answer: `Needs ${pyFloatStr(cats[0].actualPct)}%, wants ${pyFloatStr(cats[1].actualPct)}%, savings ${pyFloatStr(cats[2].actualPct)}%`,
      income: rPy(inc),
      totalPlanned: rPy(spent),
      unallocated: rPy(inc - spent),
      overBudget: spent > inc ? "yes" : "no",
      categories: cats,
      expenses: rows,
    };
  },

  "group-expense-debt-settler": (p) => {
    const people = String(p.people).split(/[,\n]+/).map((x) => x.trim()).filter(Boolean);
    if (new Set(people).size !== people.length || people.length < 2) {
      throw xErr("INVALID_PEOPLE", "List at least two different people.");
    }
    const bal: Record<string, number> = {};
    for (const x of people) bal[x] = 0;
    for (const [payer, amt, sh] of parseRows(p.expenses, 4, "expense", 500, 2)) {
      if (!(payer in bal)) throw xErr("UNKNOWN_PERSON", `'${payer.slice(0, 20)}' is not in the people list.`);
      const cents = rInt(parseNum(amt, "Amount", 0.01) * 100);
      const whoList = sh.split(",").map((x) => x.trim()).filter(Boolean);
      const who = whoList.length ? whoList : people;
      for (const w of who) {
        if (!(w in bal)) throw xErr("UNKNOWN_PERSON", `'${w.slice(0, 20)}' is not in the people list.`);
      }
      const base = Math.floor(cents / who.length);
      const rem = cents % who.length;
      bal[payer] += cents;
      who.forEach((w, i) => {
        bal[w] -= base + (i < rem ? 1 : 0);
      });
    }
    const cred = people.filter((k) => bal[k] > 0).map((k) => [bal[k], k] as [number, string]).sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? 1 : -1));
    const debt = people.filter((k) => bal[k] < 0).map((k) => [-bal[k], k] as [number, string]).sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? 1 : -1));
    const tr: Record<string, unknown>[] = [];
    let i = 0;
    let j = 0;
    while (i < debt.length && j < cred.length) {
      const m = Math.min(debt[i][0], cred[j][0]);
      tr.push({ from: debt[i][1], to: cred[j][1], amount: m / 100 });
      debt[i][0] -= m;
      cred[j][0] -= m;
      if (!debt[i][0]) i += 1;
      if (!cred[j][0]) j += 1;
    }
    return {
      answer: `${tr.length} transfer(s) settle ${people.length} people`,
      balances: people.map((k) => ({
        person: k,
        balance: bal[k] / 100,
        status: bal[k] > 0 ? "is owed" : bal[k] < 0 ? "owes" : "settled",
      })),
      transfers: tr,
      note: "Amounts are split to the cent and the extra cents go to the first people listed.",
    };
  },

  "multi-appliance-electricity-bill-estimator": (p) => {
    const items: Record<string, any>[] = [];
    let total = 0.0;
    for (const [n, wRaw, hRaw, qRaw] of parseRows(p.appliances, 4, "appliance", 500, 3)) {
      const w = parseNum(wRaw, "Watts", 0);
      const h = parseNum(hRaw, "Hours", 0, 24);
      const q = parseNum(qRaw || "1", "Quantity", 0);
      const kwh = (w * h * q * p.days) / 1000;
      total += kwh;
      items.push({ appliance: n, kWhMonth: rPy(kwh, 1) });
    }
    const tiers: [number, number][] = [];
    for (const [u, rRaw] of parseRows(p.tiers, 2, "tier")) {
      const lim = ["rest", "*", "above"].includes(u.toLowerCase()) ? Infinity : parseNum(u, "Tier limit", 0);
      tiers.push([lim, parseNum(rRaw, "Price", 0)]);
    }
    if (tiers[tiers.length - 1][0] !== Infinity) tiers.push([Infinity, tiers[tiers.length - 1][1]]);
    for (let i = 0; i < tiers.length - 1; i++) {
      if (tiers[i][0] >= tiers[i + 1][0]) throw xErr("INVALID_TIERS", "Tier limits must go up from one line to the next.");
    }
    let left = total;
    let prev = 0.0;
    let bill = 0.0;
    const br: Record<string, unknown>[] = [];
    for (const [lim, rate] of tiers) {
      const used = Math.min(left, lim - prev);
      if (used > 0) {
        br.push({
          tier: `${gFmt(prev)}-${lim === Infinity ? "rest" : gFmt(lim)} kWh`,
          kWh: rPy(used, 1),
          rate,
          cost: rPy(used * rate),
        });
        bill += used * rate;
        left -= used;
      }
      prev = lim;
    }
    const c = p.currency;
    for (const it of items) {
      it.costMonth = total ? rPy((it.kWhMonth / total) * bill) : 0.0;
      it.share = `${total ? pyFloatStr(rPy((100 * it.kWhMonth) / total, 1)) : 0}%`;
    }
    items.sort((a, b) => b.kWhMonth - a.kWhMonth);
    return {
      answer: `${rPy(total, 1)} kWh = ${c}${rPy(bill)} per month`,
      kWhMonth: rPy(total, 1),
      billMonth: rPy(bill),
      billYear: rPy(bill * 12),
      averageRatePerKwh: total ? rPy(bill / total, 4) : 0,
      tiers: br,
      appliances: items,
    };
  },

  "water-usage-drip-leak-cost-calculator": (p) => {
    const d = p.days;
    const parts: [string, number][] = [
      ["Showers", p.people * p.shower_min * p.flow * d],
      ["Laundry", (p.laundry * p.laundry_l * d) / 7],
      ["Dishwasher", (p.dish * p.dish_l * d) / 7],
      ["Other household use", p.people * p.other_l * d],
    ];
    const drip = (p.drip_per_min * 1440 * d * 0.05) / 1000;
    const tot = parts.reduce((a, [, v]) => a + v, 0) + drip;
    const k = p.unit === "liters" ? 1 : 0.264172;
    const cost = (l: number) => rPy((l / 1000) * p.price);
    const rows = [
      ...parts.map(([use, v]) => ({ use, volume: rPy(v * k, 1), cost: cost(v) })),
      { use: "Dripping faucet", volume: rPy(drip * k, 1), cost: cost(drip) },
    ];
    return {
      answer: `${gFmt(rPy(tot * k, 0))} ${p.unit} per month costs ${rPy((tot / 1000) * p.price)}`,
      unit: p.unit,
      monthlyVolume: rPy(tot * k, 1),
      monthlyCost: cost(tot),
      yearlyCost: rPy((tot / 1000) * p.price * 12),
      dripLitersPerMonth: rPy(drip, 1),
      dripCostPerYear: rPy(((drip * 12) / 1000) * p.price),
      breakdown: rows,
      note: "A drop is about 0.05 mL. Fix a dripping tap: it wastes water all day and night.",
    };
  },

  "ac-btu-room-cooling-calculator": (p) => {
    const m = p.unit === "metric" ? 1 : 0.3048;
    const areaM2 = p.length * p.width * m * m;
    const h = p.height * m;
    const base = areaM2 * 600 * (h / 2.5);
    const sun = ({ shaded: 0.9, normal: 1.0, sunny: 1.1 } as Record<string, number>)[p.sun];
    const adds: [string, number][] = [
      ["extra people", Math.max(0, p.people - 2) * 600],
      ["kitchen", p.kitchen ? 4000 : 0],
      ["large windows", p.windows * 400],
      ["electronics", p.electronics_w * 3.412],
    ];
    const btu = base * sun + adds.reduce((a, [, v]) => a + v, 0);
    const rec = Math.ceil(btu / 500) * 500;
    const extras = adds.filter(([, v]) => v).map(([k, v]) => `${k} +${rInt(v).toLocaleString("en-US")}`).join(", ") || "none";
    const stdSizes = [5000, 6000, 8000, 9000, 10000, 12000, 15000, 18000, 24000, 30000, 36000, 48000, 60000];
    return {
      answer: `About ${rec.toLocaleString("en-US")} BTU/h (${rPy(rec / 3412, 2)} kW, ${rPy(rec / 12000, 2)} tons)`,
      roomAreaM2: rPy(areaM2, 1),
      roomAreaFt2: rPy(areaM2 * 10.7639, 1),
      baseBtu: rPy(base),
      sunFactor: sun,
      extras,
      recommendedBtuPerHour: rec,
      coolingKw: rPy(rec / 3412, 2),
      tons: rPy(rec / 12000, 2),
      commonSizeToBuy: stdSizes.find((s) => s >= rec) ?? "multiple units",
      note: "A rule-of-thumb sizing (about 600 BTU per square meter). Very large, very small or oddly shaped rooms need a professional load calculation.",
    };
  },

  "home-solar-backup-sizing-calculator": (p) => {
    let wh = 0.0;
    let peak = 0.0;
    const rows: Record<string, unknown>[] = [];
    for (const [n, wRaw, hRaw] of parseRows(p.loads, 3, "load")) {
      const w = parseNum(wRaw, "Watts", 0);
      const h = parseNum(hRaw, "Hours", 0, 24);
      wh += w * h;
      peak += w;
      rows.push({ load: n, watts: w, hours: h, wh: rPy(w * h, 1) });
    }
    const need = wh * p.days;
    const battWh = need / (p.dod / 100) / (p.eff / 100);
    const volt = Number(p.volt);
    const inv = Math.ceil((peak * (1 + p.surge / 100)) / 100) * 100;
    const kwp = need / (p.eff / 100) / p.sun / 0.75 / 1000;
    return {
      answer: `Inverter ${inv} W, battery ${gFmt(rPy(battWh / volt, 0))} Ah at ${volt} V, solar ${rPy(kwp, 2)} kWp`,
      dailyWh: rPy(wh, 1),
      energyForBackupWh: rPy(need, 1),
      totalPeakWatts: rPy(peak, 1),
      inverterWatts: inv,
      batteryWh: rPy(battWh, 0),
      batteryAh: rPy(battWh / volt, 0),
      batteryVoltage: volt,
      solarKwp: rPy(kwp, 2),
      panels400w: Math.ceil((kwp * 1000) / 400),
      loads: rows,
      note: "Planning estimate only. Motors (pumps, fridges, AC) draw a big surge on start. Have an installer check the wiring, fuses and battery chemistry.",
    };
  },

  "moving-box-truck-volume-estimator": (p) => {
    let total = 0.0;
    const rows: Record<string, unknown>[] = [];
    for (const [n, qRaw, vRaw] of parseRows(p.items, 3, "item", 500, 2)) {
      const q = parseNum(qRaw, "Quantity", 0);
      const key = n.toLowerCase();
      let each: number;
      if (vRaw) each = parseNum(vRaw, "Volume", 0.001);
      else if (key in VOL_MAP) each = VOL_MAP[key];
      else {
        throw xErr("UNKNOWN_ITEM", `'${n.slice(0, 25)}' is not in the list. Add its volume in m³ as a third part, or use: ${Object.keys(VOL_MAP).sort().slice(0, 8).join(", ")}...`);
      }
      total += q * each;
      rows.push({ item: n, qty: q, m3Each: each, m3: rPy(q * each) });
    }
    const boxes = p.rooms * p.boxes_per_room;
    total += boxes * VOL_MAP.box;
    const packed = total * (1 + p.margin / 100);
    const truck = TRUCKS.find(([, c]) => c >= packed)?.[0] ?? "More than one large truck";
    return {
      answer: `${rPy(packed, 1)} m³ (${gFmt(rPy(packed * 35.3147, 0))} ft³): ${truck}`,
      itemsVolumeM3: rPy(total - boxes * VOL_MAP.box, 2),
      boxCount: boxes,
      boxesVolumeM3: rPy(boxes * VOL_MAP.box, 2),
      totalWithMarginM3: rPy(packed, 2),
      totalWithMarginFt3: rPy(packed * 35.3147, 1),
      suggestedTruck: truck,
      items: rows,
    };
  },

  "laundry-care-symbol-stain-guide": (p) => {
    if (p.mode === "all_symbols") {
      return {
        answer: `${Object.keys(CARE_MAP).length} care symbols`,
        symbols: Object.entries(CARE_MAP).map(([symbol, meaning]) => ({ symbol, meaning })),
      };
    }
    if (p.mode === "symbol") {
      return {
        answer: `${titleCase(p.symbol)}: ${CARE_MAP[p.symbol]}`,
        symbol: p.symbol,
        meaning: CARE_MAP[p.symbol],
      };
    }
    return {
      answer: `${titleCase(p.stain)} on ${p.fabric}`,
      stain: p.stain,
      fabric: p.fabric,
      steps: STAIN_MAP[p.stain],
      fabricNote: FAB_MAP[p.fabric] || "-",
      tip: "Act fast, work from the back of the fabric, test on a hidden spot first, and check the label before you use heat.",
    };
  },

  "pet-age-calorie-feeding-calculator": (p) => {
    const a = p.age;
    const w = p.weight;
    let human: number;
    if (p.species === "cat") {
      human = a <= 1 ? 15 : a <= 2 ? 24 : 24 + (a - 2) * 4;
    } else {
      const per = ({ small: 4, medium: 5, large: 6 } as Record<string, number>)[p.size];
      human = a <= 1 ? 15 * a : a <= 2 ? 15 + 9 * (a - 1) : 24 + per * (a - 2);
    }
    const rer = 70 * w ** 0.75;
    let f: number;
    let stage: string;
    if (a < 0.33) {
      f = 3.0;
      stage = "young puppy or kitten";
    } else if (a < 1) {
      f = 2.0;
      stage = "growing";
    } else if (p.species === "dog") {
      f = ({ low: p.neutered ? 1.2 : 1.4, normal: p.neutered ? 1.6 : 1.8, high: 3.0 } as Record<string, number>)[p.activity];
      stage = "adult";
    } else {
      f = ({ low: 1.0, normal: p.neutered ? 1.2 : 1.4, high: 1.6 } as Record<string, number>)[p.activity];
      stage = "adult";
    }
    f *= ({ lose: 0.8, maintain: 1.0, gain: 1.2 } as Record<string, number>)[p.goal];
    const der = rer * f;
    const g = (der / p.kcal_per_100g) * 100;
    const notes = ["A starting point only. Adjust by body condition every 2 to 4 weeks.", "Treats should be under 10% of daily calories."];
    if (a >= (p.species === "dog" ? 7 : 10)) notes.push("Your pet is a senior. Ask a vet about senior diets and check-ups.");
    return {
      answer: `About ${rInt(der)} kcal and ${rInt(g)} g of food a day; human age about ${rInt(human)}`,
      humanAgeYears: rPy(human, 1),
      lifeStage: stage,
      rerKcal: rInt(rer),
      factor: rPy(f, 2),
      derKcal: rInt(der),
      dailyGrams: rInt(g),
      gramsPerMeal2: rInt(g / 2),
      notes: notes.join("\n"),
    };
  },

  "garden-soil-mulch-plant-spacing-calculator": (p) => {
    let L: number;
    let W: number;
    let sp: number;
    let soilM3: number;
    let mulM3: number;
    if (p.unit === "metric") {
      L = p.length;
      W = p.width;
      sp = p.spacing / 100;
      soilM3 = (L * W * p.depth) / 100;
      mulM3 = (L * W * p.mulch_depth) / 100;
    } else {
      L = p.length * 0.3048;
      W = p.width * 0.3048;
      sp = p.spacing * 0.0254;
      soilM3 = L * W * p.depth * 0.0254;
      mulM3 = L * W * p.mulch_depth * 0.0254;
    }
    const k = 1 + p.waste / 100;
    const soilL = soilM3 * 1000 * k;
    const mulL = mulM3 * 1000 * k;
    const cols = sp <= L + 1e-9 ? Math.floor((L + 1e-9) / sp) : 0;
    const rows_ = sp <= W + 1e-9 ? Math.floor((W + 1e-9) / sp) : 0;
    let plants = cols * rows_;
    if (p.layout === "staggered" && rows_ > 0) {
      const rr = W >= sp - 1e-9 ? Math.floor((W - sp + 1e-9) / (sp * 0.866)) + 1 : 0;
      plants = 0;
      for (let i = 0; i < rr; i++) {
        plants += Math.max(cols - (i % 2 && L - cols * sp < sp / 2 ? 1 : 0), 0);
      }
    }
    return {
      answer: `${gFmt(rPy(soilL, 0))} L soil (${Math.ceil(soilL / p.bag_l)} bags), ${gFmt(rPy(mulL, 0))} L mulch, ${plants} plants`,
      bedAreaM2: rPy(L * W, 2),
      soilLiters: rPy(soilL, 1),
      soilCubicFeet: rPy(soilL / 28.3168, 1),
      soilCubicYards: rPy(soilL / 764.555, 2),
      soilBags: Math.ceil(soilL / p.bag_l),
      mulchLiters: rPy(mulL, 1),
      mulchCubicFeet: rPy(mulL / 28.3168, 1),
      mulchBags: mulL ? Math.ceil(mulL / p.bag_l) : 0,
      plantsAcross: cols,
      plantRows: rows_,
      totalPlants: plants,
    };
  },

  "car-ev-vs-gas-cost-depreciation-calculator": (p) => {
    const side = (buy: number, energy: number, maint: number, dep: number) => {
      const resale = buy * (1 - dep / 100) ** p.years;
      const run = (energy + maint) * p.years;
      return {
        purchase: rPy(buy),
        energyPerYear: rPy(energy),
        maintenancePerYear: rPy(maint),
        energyAndMaintenance: rPy(run),
        resaleValue: rPy(resale),
        depreciation: rPy(buy - resale),
        totalCostOfOwnership: rPy(buy - resale + run),
        perKm: rPy((buy - resale + run) / (p.km * p.years), 3),
      };
    };
    const g = side(p.gas_buy, (p.km / 100) * p.l100 * p.gas_price, p.gas_maint, p.gas_dep);
    const e = side(p.ev_buy, (p.km / 100) * p.kwh100 * p.kwh_price, p.ev_maint, p.ev_dep);
    const diff = g.totalCostOfOwnership - e.totalCostOfOwnership;
    const runSave = g.energyPerYear + g.maintenancePerYear - (e.energyPerYear + e.maintenancePerYear);
    let be: number | string = "n/a";
    if (runSave > 0 && p.ev_buy > p.gas_buy) be = rPy((p.ev_buy - p.gas_buy) / runSave, 1);
    return {
      answer: `${diff > 0 ? "EV" : "Gas car"} is cheaper by ${rPy(Math.abs(diff))} over ${p.years} years`,
      cheaper: diff > 0 ? "EV" : "Gas car",
      difference: rPy(Math.abs(diff)),
      yearlyRunningSavingWithEv: rPy(runSave),
      breakEvenYearsOnPurchaseGap: be,
      gasCar: g,
      ev: e,
      note: "Depreciation is shown as a yearly percent of the previous value. Insurance, tax and charger installation are not included.",
    };
  },

  "travel-packing-checklist-budget-pdf": async (p) => {
    const acts = String(p.activities).split(/[,\n]+/).map((a) => a.trim().toLowerCase()).filter(Boolean);
    for (const a of acts) {
      if (!(a in PACK_MAP)) throw xErr("UNKNOWN_ACTIVITY", `'${a.slice(0, 20)}' is not known. Use: beach, hiking, business, city.`);
    }
    const groups: [string, string[]][] = [
      ["Essentials", [...PACK_MAP.basics]],
      [`Clothes for ${p.climate} weather`, [...PACK_MAP[p.climate]]],
    ];
    for (const a of acts) groups.push([titleCase(a), [...PACK_MAP[a]]]);
    const ex = linesOf(p.extras, 100);
    if (ex.length) groups.push(["My items", ex]);
    const days = p.days;
    if (days > 7) groups[0][1].push(`Laundry plan: pack for 7 days and wash (trip is ${days} days)`);
    const clothes = Math.min(days, 7);
    groups[1][1].push(`${clothes} tops`, `${clothes} underwear and socks`, `${Math.max(1, Math.floor(clothes / 2))} bottoms`);
    const split: [string, number][] = [["Stay", 0.4], ["Food", 0.25], ["Transport", 0.15], ["Activities", 0.12], ["Buffer", 0.08]];
    const daily = p.budget / days;
    const bud = split.map(([category, v]) => ({ category, percent: Math.round(v * 100), perDay: rPy(daily * v), total: rPy(p.budget * v) }));
    const n = groups.reduce((acc, [, v]) => acc + v.length, 0);
    if (p.output === "pdf") {
      const secs: [string, string][] = [
        ...groups.map(([g, v]): [string, string] => [g.toUpperCase(), v.map((i) => `[  ] ${i}`).join("\n")]),
        ["DAILY BUDGET", bud.map((b) => `${b.category} (${b.percent}%): ${b.perDay} ${p.currency} per day`).join("\n")],
      ];
      const pdf = await buildPdfDoc({
        title: "Packing checklist",
        fromBlock: p.destination,
        meta: [["Days", String(days)], ["Climate", p.climate], ["Budget", `${fN(p.budget, 2)} ${p.currency}`], ["Per day", `${fN(daily, 2)} ${p.currency}`]],
        sections: secs,
        footer: "Packing checklist - ShadowTools",
      });
      return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), "packing-checklist.pdf", {
        answer: `${n} items, ${rPy(daily)} ${p.currency} per day`,
      });
    }
    return {
      answer: `${n} items to pack; budget ${pyFloatStr(rPy(daily))} ${p.currency} per day`,
      perDayBudget: rPy(daily),
      checklist: groups.map(([section, v]) => ({ section, items: v.map((i) => `[ ] ${i}`).join("\n") })),
      budgetSplit: bud,
    };
  },

  "subscription-tracker-annual-cost-auditor": (p) => {
    const mult: Record<string, number> = { monthly: 12, month: 12, yearly: 1, annual: 1, year: 1, weekly: 52, week: 52, quarterly: 4, quarter: 4 };
    const rows: Record<string, any>[] = [];
    for (const [n, prRaw, per] of parseRows(p.subs, 3, "subscription")) {
      const perLow = per.toLowerCase();
      if (!(perLow in mult)) throw xErr("INVALID_PERIOD", `'${per.slice(0, 15)}' must be weekly, monthly, quarterly or yearly.`);
      const pr = parseNum(prRaw, `Price for ${n.slice(0, 20)}`, 0);
      const yr = pr * mult[perLow];
      rows.push({ name: n, price: rPy(pr), period: perLow, perMonth: rPy(yr / 12), perYear: rPy(yr) });
    }
    rows.sort((a, b) => b.perYear - a.perYear);
    const tot = rows.reduce((a, r) => a + r.perYear, 0);
    for (const r of rows) r.share = `${tot ? rPy((100 * r.perYear) / tot, 1) : 0}%`;
    const top = rows.slice(0, p.cancel_top);
    const save = top.reduce((a, r) => a + r.perYear, 0);
    return {
      answer: `${p.currency}${rPy(tot / 12)} per month, ${p.currency}${rPy(tot)} per year`,
      count: rows.length,
      perMonth: rPy(tot / 12),
      perYear: rPy(tot),
      perFiveYears: rPy(tot * 5),
      biggestSpender: rows[0].name,
      yearlySavingIfTopCancelled: rPy(save),
      cancelledNames: top.map((r) => r.name).join(", ") || "-",
      subscriptions: rows,
    };
  },

  "roommate-chore-rotation-schedule-pdf": async (p) => {
    const ppl = linesOf(p.people, 30);
    const chs = linesOf(p.chores, 30);
    if (ppl.length < 2 || new Set(ppl).size !== ppl.length) throw xErr("INVALID_PEOPLE", "Enter at least two different roommates.");
    if (!chs.length) throw xErr("EMPTY_INPUT", "Enter at least one chore.");
    const n = ppl.length;
    const sched = Array.from({ length: p.weeks }, (_, w) =>
      chs.length <= n
        ? chs.map((_, i) => ppl[(w + i) % n])
        : chs.map((_, i) => ppl[(w * chs.length + i) % n]),
    );
    const cnt: Record<string, number> = {};
    for (const x of ppl) cnt[x] = 0;
    for (const r of sched) for (const x of r) cnt[x] += 1;
    const spread = Math.max(...Object.values(cnt)) - Math.min(...Object.values(cnt));
    const m = /^(.*?)(\d+)$/.exec(String(p.start).trim());
    const lab = m ? (w: number) => `${m[1]}${Number(m[2]) + w}` : (w: number) => `${String(p.start).trim() || "Week"} ${w + 1}`;
    if (p.output === "pdf") {
      const pdf = await buildPdfDoc({
        title: "Chore schedule",
        fromBlock: ppl.join(", "),
        columns: ["Week", ...chs],
        rows: sched.map((r, w) => [lab(w), ...r]),
        colWidths: [0.16, ...chs.map(() => 0.84 / chs.length)],
        meta: [["Weeks", String(p.weeks)], ["Roommates", String(n)]],
        sections: [["Fair share", Object.entries(cnt).map(([k, v]) => `${k}: ${v} chore turns`).join("; ")]],
        footer: "Chore rotation - ShadowTools",
      });
      return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), "chore-schedule.pdf", {
        answer: `${p.weeks} weeks, ${chs.length} chores, ${n} people`,
      });
    }
    return {
      answer: `${p.weeks} weeks; chore turns differ by at most ${spread}`,
      turnsPerPerson: Object.entries(cnt).map(([person, turns]) => ({ person, turns })),
      schedule: sched.map((r, w) => {
        const row: Record<string, string> = { week: lab(w) };
        chs.forEach((c, i) => {
          row[c] = r[i];
        });
        return row;
      }),
    };
  },

  "itemized-receipt-tax-tip-splitter": (p) => {
    const ppl = linesOf(p.people, 50);
    if (ppl.length < 1 || new Set(ppl).size !== ppl.length) throw xErr("INVALID_PEOPLE", "List each person once.");
    const sub = new Array<number>(ppl.length).fill(0);
    for (const [n, prRaw, who] of parseRows(p.items, 3, "item", 500, 2)) {
      const cents = rInt(parseNum(prRaw, `Price of ${n.slice(0, 20)}`, 0) * 100);
      const shList = who.split(",").map((x) => x.trim()).filter(Boolean);
      const sh = shList.length ? shList : ppl;
      const idx = sh.map((x) => {
        const k = ppl.indexOf(x);
        if (k === -1) throw xErr("UNKNOWN_PERSON", `'${x.slice(0, 20)}' is not in the people list.`);
        return k;
      });
      const shares = allocLargestRemainder(cents, idx.map(() => 1));
      idx.forEach((personIdx, pos) => {
        sub[personIdx] += shares[pos];
      });
    }
    const totSub = sub.reduce((a, b) => a + b, 0);
    const tax = rInt((totSub * p.tax_pct) / 100);
    const tip = rInt((totSub * p.tip_pct) / 100);
    const taxes = allocLargestRemainder(tax, sub);
    const tips = allocLargestRemainder(tip, sub);
    const rows = ppl.map((person, i) => ({
      person,
      items: sub[i] / 100,
      tax: taxes[i] / 100,
      tip: tips[i] / 100,
      total: (sub[i] + taxes[i] + tips[i]) / 100,
    }));
    const grand = totSub + tax + tip;
    return {
      answer: `Grand total ${p.currency}${fN(grand / 100, 2)} for ${ppl.length} people`,
      subtotal: totSub / 100,
      tax: tax / 100,
      tip: tip / 100,
      grandTotal: grand / 100,
      perPerson: rows,
    };
  },

  "emergency-fund-runway-calculator": (p) => {
    const ex = parseRows(p.expenses, 2, "expense");
    const mon = ex.reduce((acc, [n, a]) => acc + parseNum(a, `Amount for ${n.slice(0, 20)}`, 0), 0);
    if (mon <= 0) throw xErr("INVALID_NUMBER", "Essential expenses must add up to more than zero.");
    const target = mon * p.target_months;
    const gap = Math.max(0.0, target - p.savings);
    const need = gap / p.goal_months;
    const d: Record<string, unknown> = {
      answer: `Runway ${pyFloatStr(rPy(p.savings / mon, 1))} months; gap ${pyFloatStr(rPy(gap))}; save ${pyFloatStr(rPy(need))} per month`,
      monthlyEssentials: rPy(mon),
      targetAmount: rPy(target),
      currentRunwayMonths: rPy(p.savings / mon, 1),
      percentOfGoal: rPy(Math.min(100, (100 * p.savings) / target), 1),
      gap: rPy(gap),
      monthlySavingNeeded: rPy(need),
      goalReached: gap === 0 ? "yes" : "no",
    };
    if (p.monthly_save > 0 && gap > 0) {
      const m = Math.ceil(gap / p.monthly_save);
      d.monthsAtYourSavingRate = m;
      d.onTrackForGoal = m <= p.goal_months ? "yes" : "no";
    }
    return d;
  },

  "tire-size-speedometer-error-calculator": (p) => {
    const tire = (code: string, label: string) => {
      const m = /^\s*(\d{3})\s*\/\s*(\d{2})\s*(?:Z?R|-)\s*(\d{2})\s*$/i.exec(code);
      if (!m) throw xErr("INVALID_TIRE", `${label} must look like 205/55R16 (width/aspect R rim).`);
      const w = Number(m[1]);
      const a = Number(m[2]);
      const r = Number(m[3]);
      if (w < 125 || w > 395 || a < 20 || a > 90 || r < 10 || r > 28) {
        throw xErr("INVALID_TIRE", `${label} has values outside the normal range.`);
      }
      const dia = (2 * w * a) / 100 + r * 25.4;
      return {
        code: `${w}/${a}R${r}`,
        widthMm: w,
        sidewallMm: rPy((w * a) / 100, 1),
        rimInch: r,
        diameterMm: rPy(dia, 1),
        diameterInch: rPy(dia / 25.4, 2),
        circumferenceMm: rPy(dia * Math.PI, 0),
        revsPerKm: rPy(1e6 / (dia * Math.PI), 1),
      };
    };
    const a = tire(p.oem, "The original tire");
    const b = tire(p.new, "The new tire");
    const ratio = b.diameterMm / a.diameterMm;
    const trueSpeed = p.speed * ratio;
    const errPct = (ratio - 1) * 100;
    const notes: string[] = [];
    if (Math.abs(errPct) > 3) {
      notes.push("More than 3% diameter change can upset the speedometer, ABS and traction control, and may cause rubbing. Check with a tire shop.");
    }
    if (b.widthMm > a.widthMm + 30) notes.push("The new tire is much wider. Check the rim width and wheel-well clearance.");
    return {
      answer: `Diameter ${errPct >= 0 ? "+" : ""}${fN(errPct, 2)}%: when the speedometer reads ${gFmt(p.speed)} the true speed is ${fN(trueSpeed, 1)}`,
      diameterChangePct: rPy(errPct, 2),
      speedometerError: errPct > 0.05 ? "reads LOW (you go faster than shown)" : errPct < -0.05 ? "reads HIGH (you go slower than shown)" : "no real change",
      trueSpeedWhenShown: rPy(trueSpeed, 1),
      originalTire: a,
      newTire: b,
      circumferenceChangeMm: rPy(b.circumferenceMm - a.circumferenceMm, 0),
      notes: notes.join("\n") || "(within the usual 3% guide)",
    };
  },

  "gift-event-budget-planner": (p) => {
    const rows: Record<string, any>[] = [];
    let caps = 0.0;
    let spent = 0.0;
    for (const [n, cRaw, sRaw] of parseRows(p.items, 3, "item", 500, 2)) {
      const c = parseNum(cRaw, `Budget for ${n.slice(0, 20)}`, 0);
      const s = parseNum(sRaw || "0", `Spent for ${n.slice(0, 20)}`, 0);
      caps += c;
      spent += s;
      rows.push({
        item: n,
        budget: rPy(c),
        spent: rPy(s),
        remaining: rPy(c - s),
        status: s > c ? "over budget" : s === 0 ? "not started" : "ok",
      });
    }
    const total = p.total_budget || caps;
    const overList = rows.filter((r) => r.status === "over budget");
    return {
      answer: `${p.currency}${pyFloatStr(rPy(total - spent))} left of ${p.currency}${pyFloatStr(rPy(total))}; ${overList.length} over budget`,
      totalBudget: rPy(total),
      sumOfCaps: rPy(caps),
      totalSpent: rPy(spent),
      totalRemaining: rPy(total - spent),
      overallStatus: spent > total ? "over" : "within budget",
      overBudgetItems: overList.map((r) => r.item).join(", ") || "-",
      items: rows,
    };
  },

  "home-maintenance-seasonal-checklist-pdf": async (p) => {
    const seasons = p.season === "all" ? Object.keys(MAINT_BASE) : [p.season];
    const entries: [string, string[]][] = seasons.map((s) => {
      let jobs = [...MAINT_BASE[s]];
      if (p.home_type === "apartment") jobs = jobs.filter((j) => !APT_SKIP.some((k) => j.toLowerCase().includes(k)));
      for (const k of ["garden", "pool", "fireplace", "garage"]) {
        if (p[k]) jobs.push(...MAINT_EXTRA[k]);
      }
      return [s, jobs];
    });
    const n = entries.reduce((a, [, v]) => a + v.length, 0);
    if (p.output === "pdf") {
      const pdf = await buildPdfDoc({
        title: "Home maintenance",
        fromBlock: p.address,
        meta: [["Home type", p.home_type], ["Jobs", String(n)]],
        sections: entries.map(([s, v]): [string, string] => [s, v.map((j) => `[  ] ${j}`).join("\n")]),
        footer: "Home maintenance checklist - ShadowTools",
      });
      return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), "home-maintenance-checklist.pdf", {
        answer: `${n} jobs in ${entries.length} season(s)`,
      });
    }
    return {
      answer: `${n} jobs in ${entries.length} season(s)`,
      checklist: entries.map(([season, v]) => ({ season, jobs: v.map((j) => `[ ] ${j}`).join("\n") })),
    };
  },

  "shoe-ring-clothing-gift-size-finder": (p) => {
    const v = p.value;
    const m = p.mode;
    if (m === "ring") {
      const d = p.ring_from === "us" ? 11.63 + 0.8128 * v : p.ring_from === "diameter" ? v : v / Math.PI;
      const c = d * Math.PI;
      if (d < 12 || d > 25) throw xErr("OUT_OF_RANGE", "That ring size is outside the usual range (inside diameter 12 to 25 mm).");
      const us = (d - 11.63) / 0.8128;
      const idx = rInt((c - 37.8) / 1.2827);
      const uk =
        idx >= 0 && idx <= 25
          ? String.fromCharCode(65 + idx) + (Math.abs((c - 37.8) / 1.2827 - idx) < 0.25 ? "" : "½")
          : "-";
      return {
        answer: `US ${gFmt(rInt(us * 4) / 4)} / UK ${uk} / EU ${rInt(c)}`,
        usSize: rInt(us * 4) / 4,
        ukSize: uk,
        euSize: rInt(c),
        circumferenceMm: rPy(c, 1),
        diameterMm: rPy(d, 2),
        note: "UK letters and half sizes are approximate. Measure at the end of the day, when fingers are largest, and allow for a wide band.",
      };
    }
    if (m === "hat") {
      if (v < 40 || v > 70) throw xErr("OUT_OF_RANGE", "Head circumference should be 40 to 70 cm.");
      const us = v / 2.54 / Math.PI;
      const fracs = ["", "1/8", "1/4", "3/8", "1/2", "5/8", "3/4", "7/8"];
      const frac = (x: number) => {
        const ix = Math.trunc(x);
        const r8 = rInt((x - ix) * 8);
        return r8 < 8 ? `${ix} ${fracs[r8 % 8]}`.trim() : String(ix + 1);
      };
      return {
        answer: `US ${frac(us)}, EU ${rInt(v)}`,
        headCm: v,
        headInches: rPy(v / 2.54, 1),
        usSize: frac(us),
        ukSize: frac(us - 1 / 8),
        euSize: rInt(v),
        sizeLabel: v < 53 ? "XS" : v < 55 ? "S" : v < 57 ? "M" : v < 59 ? "L" : v < 61 ? "XL" : "XXL",
      };
    }
    if (m === "shoe") {
      if (v < 8 || v > 36) throw xErr("OUT_OF_RANGE", "Foot length should be 8 to 36 cm.");
      const inch = v / 2.54;
      const men = 3 * inch - 22;
      return {
        answer: `EU ${gFmt(rPy((v + 1.5) * 1.5, 1))}, US men ${gFmt(rPy(men, 1))}, US women ${gFmt(rPy(men + 1.5, 1))}, UK ${gFmt(rPy(men - 1, 1))}`,
        footLengthCm: v,
        footLengthInches: rPy(inch, 2),
        euSize: rPy((v + 1.5) * 1.5, 1),
        usMen: rPy(men, 1),
        usWomen: rPy(men + 1.5, 1),
        ukSize: rPy(men - 1, 1),
        note: "Sizes differ by brand. Measure the longer foot and add about 1 cm of room. For children, check the brand chart.",
      };
    }
    if (v < 45 || v > 190) throw xErr("OUT_OF_RANGE", "Child height should be 45 to 190 cm.");
    const pick = KIDS_SIZES.find(([h]) => v <= h) ?? KIDS_SIZES[KIDS_SIZES.length - 1];
    return {
      answer: `Size ${pick[0]} cm (EU) / ${pick[2]} (US) for about ${pick[1]}`,
      heightCm: v,
      euSize: pick[0],
      usSize: pick[2],
      typicalAge: pick[1],
      tip: "If your child is between sizes, buy the larger one. Check the brand's own chart.",
    };
  },
});
