/* All 20 Cooking & Recipe Tools (100% browser-side, port of cook_tools.py). */
import Decimal from "decimal.js";
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/cooking-recipe-tools.json";
import { Fraction } from "../shared/fraction";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const UNI: Record<string, string> = {
  "½": " 1/2", "¼": " 1/4", "¾": " 3/4", "⅓": " 1/3", "⅔": " 2/3",
  "⅛": " 1/8", "⅜": " 3/8", "⅝": " 5/8", "⅞": " 7/8", "⅙": " 1/6", "⅕": " 1/5",
};
const norm = (s: string) => Object.entries(UNI).reduce((acc, [k, v]) => acc.split(k).join(v), s);
const money = (x: number) => new Decimal(String(x)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
const g1 = (x: number, nd = 1) => x.toFixed(nd);
const nRound = (x: number, nd = 1) => Number(x.toFixed(nd));
const fmtG = (x: number) => String(Number(x.toPrecision(6)));
const fmtSign = (x: number, nd = 0) => (x >= 0 ? `+${x.toFixed(nd)}` : x.toFixed(nd));

const toNum = (f: Fraction) => Number(f.num) / Number(f.den);

function parseFraction(s: string): Fraction {
  const t = s.trim();
  if (t.includes("/")) {
    const [a, b] = t.split("/", 2);
    return new Fraction(BigInt(a.trim()), BigInt(b.trim()));
  }
  return Fraction.parse(t);
}

function limitDen(f: Fraction, maxDen: number): Fraction {
  if (f.den <= BigInt(maxDen)) return f;
  let p0 = 0n, q0 = 1n, p1 = 1n, q1 = 0n;
  let n = f.num < 0n ? -f.num : f.num, d = f.den;
  while (true) {
    const a = n / d;
    const q2 = q0 + a * q1;
    if (q2 > BigInt(maxDen)) break;
    [p0, q0, p1, q1] = [p1, q1, p0 + a * p1, q2];
    const rem = n % d;
    if (rem === 0n) break;
    n = d;
    d = rem;
  }
  const k = (BigInt(maxDen) - q0) / q1;
  const b1 = new Fraction(p0 + k * p1, q0 + k * q1);
  const b2 = new Fraction(p1, q1);
  const absF = new Fraction(f.num < 0n ? -f.num : f.num, f.den);
  const d1 = absF.sub(b1), d2 = absF.sub(b2);
  const absD1 = d1.num < 0n ? d1.neg() : d1;
  const absD2 = d2.num < 0n ? d2.neg() : d2;
  const best = absD2.cmp(absD1) <= 0 ? b2 : b1;
  return f.num < 0n ? best.neg() : best;
}

function parseQ(s: string): Fraction {
  const t = s.trim();
  if (t.includes(" ")) {
    const [w, f] = t.split(/\s+/, 2);
    return new Fraction(BigInt(w)).add(parseFraction(f));
  }
  return parseFraction(t);
}

function pretty(qIn: Fraction | number): string {
  const q = limitDen(typeof qIn === "number" ? parseFraction(String(Number(qIn.toPrecision(10)))) : qIn, 1000);
  if (q.num === 0n) return "0";
  const whole = Number(q.num / q.den);
  const rem = toNum(q) - whole;
  let best: [number, number] | null = null;
  for (const den of [2, 3, 4, 8]) {
    for (let n = 1; n < den; n++) {
      if (Math.abs(rem - n / den) < 0.02 && (!best || den < best[1])) best = [n, den];
    }
  }
  if (rem < 0.02) return String(whole);
  if (rem > 0.98) return String(whole + 1);
  if (best) return whole ? `${whole} ${best[0]}/${best[1]}` : `${best[0]}/${best[1]}`;
  return toNum(q).toFixed(2).replace(/\.?0+$/, "");
}

const PL: Record<string, string> = {
  cup: "cups", clove: "cloves", egg: "eggs", slice: "slices", stick: "sticks", can: "cans", piece: "pieces",
  pinch: "pinches", dash: "dashes", bunch: "bunches", sprig: "sprigs", fillet: "fillets",
  onion: "onions", carrot: "carrots", potato: "potatoes", tomato: "tomatoes",
};
const SG = Object.fromEntries(Object.entries(PL).map(([k, v]) => [v, k]));

function pluralUnit(rest: string, q: Fraction): string {
  const m = /^(\S+)([\s\S]*)$/.exec(rest);
  if (!m) return rest;
  const w = m[1].toLowerCase();
  const tail = m[2];
  if (w in SG || w in PL) {
    const sing = SG[w] ?? w;
    return (toNum(q) <= 1 ? sing : PL[sing]) + tail;
  }
  return rest;
}

const Q_PAT = "(\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?)";

export const COOK_ENGINES = xkitEngine(catalog, {
  "recipe-serving-scaler": (p) => {
    const k = parseFraction(String(p.to_servings)).div(parseFraction(String(p.from_servings)));
    const out: string[] = [];
    const rows: Record<string, unknown>[] = [];
    let kept = 0;
    const re = new RegExp(`^\\s*${Q_PAT}(?:\\s*(?:-|–|to)\\s*${Q_PAT})?\\s*(.*)$`);
    for (const ln of linesOf(p.ingredients, 200)) {
      const s = norm(ln.trim());
      const m = re.exec(s);
      if (!m) {
        out.push(ln.trim());
        rows.push({ original: ln.trim(), scaled: ln.trim(), note: "no amount, left as is" });
        kept++;
        continue;
      }
      const a = parseQ(m[1]);
      const b = m[2] ? parseQ(m[2]) : null;
      const newVal = pretty(a.mul(k)) + (b ? `-${pretty(b.mul(k))}` : "");
      const rest = pluralUnit(m[3].trim(), (b ?? a).mul(k));
      const line = `${newVal} ${rest}`.trim();
      out.push(line);
      rows.push({ original: ln.trim(), scaled: line, note: "" });
    }
    if (!rows.length) throw xErr("EMPTY_INPUT", "Please paste at least one ingredient.");
    return {
      answer: `Scaled by ${Number(toNum(k).toPrecision(3))}x (${fmtG(p.from_servings)} to ${fmtG(p.to_servings)} servings)`,
      factor: toNum(k).toFixed(4),
      linesScaled: rows.length - kept,
      linesLeftAsIs: kept,
      scaledList: out.join("\n"),
      ingredients: rows,
      tip: "Seasoning, baking powder and cooking time do not always scale in a straight line. Taste and test when scaling a lot.",
    };
  },

  "bakers-percentage-dough-calculator": (p) => {
    const lvF = p.levain ? p.levain / (1 + p.levain_hydration / 100) : 0;
    const lvW = p.levain - lvF;
    const totalPct = 100 + p.hydration + p.salt + p.yeast + p.sugar + p.fat + p.levain;
    const flour = p.basis === "flour" ? p.amount : (p.amount / totalPct) * 100;
    const mk = (pct: number) => (flour * pct) / 100;
    const water = mk(p.hydration), tf = flour + mk(lvF), tw = water + mk(lvW);
    const rows = [
      { ingredient: "Flour", percent: "100", grams: g1(flour) },
      { ingredient: "Water", percent: fmtG(p.hydration), grams: g1(water) },
      { ingredient: "Salt", percent: fmtG(p.salt), grams: g1(mk(p.salt), 2) },
      { ingredient: "Yeast", percent: fmtG(p.yeast), grams: g1(mk(p.yeast), 2) },
    ];
    for (const [nm, k] of [["Sugar", "sugar"], ["Oil / butter", "fat"], ["Levain", "levain"]] as const) {
      if (p[k]) rows.push({ ingredient: nm, percent: fmtG(p[k]), grams: g1(mk(p[k])) });
    }
    return {
      answer: `Flour ${g1(flour, 0)} g, water ${g1(water, 0)} g, total dough ${g1((flour * totalPct) / 100, 0)} g`,
      flourGrams: g1(flour),
      waterGrams: g1(water),
      totalDoughGrams: g1((flour * totalPct) / 100),
      totalHydrationPercent: p.levain ? g1((tw / tf) * 100) : g1(p.hydration),
      ingredients: rows,
    };
  },

  "baking-pan-size-converter": (p) => {
    const vol = (shape: string, a: number, b: number, depth: number): [number | null, number] => {
      if (shape === "round") return [Math.PI * (a / 2) ** 2, Math.PI * (a / 2) ** 2 * depth];
      if (shape === "square") return [a * a, a * a * depth];
      if (shape === "rect") return [a * b, a * b * depth];
      return [null, a];
    };
    const k = p.unit === "in" ? 1 : 1 / 2.54;
    const [sa, sv] = vol(p.from_shape, p.from_shape !== "bundt" ? p.from_a * k : p.from_a * 14.4375, p.from_b * k, p.from_depth * k);
    const [ta, tv] = vol(p.to_shape, p.to_shape !== "bundt" ? p.to_a * k : p.to_a * 14.4375, p.to_b * k, p.to_depth * k);
    const vr = tv / sv;
    const d: Record<string, unknown> = {
      answer: `Your pan holds ${vr.toFixed(2)}x the volume: scale the recipe by ${vr.toFixed(2)}`,
      volumeRatio: vr.toFixed(3),
      recipeVolumeCubicInches: g1(sv, 0),
      yourVolumeCubicInches: g1(tv, 0),
      recipeVolumeCups: g1(sv / 14.4375, 1),
      yourVolumeCups: g1(tv / 14.4375, 1),
      scaleRecipeBy: vr.toFixed(2),
      ifSameBatterAmount: "",
    };
    if (sa && ta) {
      const ar = ta / sa, depthRatio = 1 / ar, t = p.minutes * depthRatio ** 0.75;
      d.areaRatio = ar.toFixed(3);
      d.ifSameBatterAmount = `Batter will be ${depthRatio.toFixed(2)}x as deep, so check about ${Math.round(t)} minutes (${fmtSign(Math.round(t) - p.minutes)}) at the same temperature.`;
    } else {
      d.ifSameBatterAmount = "Bundt pans need cup capacity; bake time depends on the batter depth around the tube. Start checking 5 to 10 minutes early.";
    }
    d.tip = "Fill pans one half to two thirds full. For dark or glass pans lower the temperature by 15 °C (25 °F).";
    return d;
  },

  "sourdough-hydration-levain-calculator": (p) => {
    const sf = (p.starter * 100) / (100 + p.starter_h), sw = p.starter - sf;
    const tf = p.flour + sf, tw = p.water + sw;
    const d: Record<string, unknown> = {
      answer: `True hydration ${((tw / tf) * 100).toFixed(1)}%, inoculation ${((p.starter / tf) * 100).toFixed(1)}%`,
      totalFlourGrams: g1(tf), totalWaterGrams: g1(tw),
      trueHydrationPercent: g1((tw / tf) * 100), inoculationPercent: g1((p.starter / tf) * 100),
      starterFlourGrams: g1(sf), starterWaterGrams: g1(sw),
      saltPercent: g1((p.salt / tf) * 100, 2),
      totalDoughGrams: g1(tf + tw + p.salt),
      fermentationHint: "Higher inoculation ferments faster. About 10 to 20% is common for an overnight rise.",
    };
    if (p.target > 0) {
      const need = (p.target / 100) * tf - sw;
      d.waterToAddForTarget = g1(Math.max(need, 0));
      d.waterChangeVsNow = fmtSign(need - p.water, 1);
    }
    return d;
  },

  "coffee-brew-ratio-calculator": (p) => {
    const COFFEE: Record<string, [number, string]> = {
      "pour-over": [16, "Medium grind, 92-96 °C water, 2:30-3:30 minutes"],
      espresso: [2, "Fine grind, 93 °C, 25-30 seconds"],
      "french-press": [15, "Coarse grind, 93-96 °C, 4 minutes"],
      aeropress: [13, "Medium-fine, 85-90 °C, 1:30-2 minutes"],
      "cold-brew": [8, "Coarse, cold water, 12-18 hours (concentrate: dilute 1:1)"],
      moka: [10, "Medium-fine, hot water in the base, medium heat"],
    };
    const [r, tip] = p.method === "custom" ? [p.ratio, "Adjust to taste: a smaller ratio is stronger."] : COFFEE[p.method];
    const [c, w] = p.start === "coffee" ? [p.amount, p.amount * r] : [p.amount / r, p.amount];
    return {
      answer: `${g1(c)} g coffee with ${g1(w, 0)} ml water (1:${fmtG(r)})`,
      coffeeGrams: g1(c), waterMl: g1(w, 0), ratio: `1:${fmtG(r)}`,
      coffeeTablespoons: g1(c / 5.3), waterCups: g1(w / 236.588), strengthPercentOfCoffee: g1(100 / (r + 1), 1), tip,
    };
  },

  "pizza-dough-ball-calculator": (p) => {
    const total = p.balls * p.weight * (1 + p.extra / 100);
    const pct = p.hydration + p.salt + p.yeast + p.oil + p.sugar;
    const flour = total / (1 + pct / 100);
    const mk = (x: number) => (flour * x) / 100;
    const rows = [
      { ingredient: "Flour", grams: g1(flour) },
      { ingredient: "Water", grams: g1(mk(p.hydration)) },
      { ingredient: "Salt", grams: g1(mk(p.salt), 1) },
      { ingredient: "Instant yeast", grams: g1(mk(p.yeast), 2) },
    ];
    if (p.oil) rows.push({ ingredient: "Olive oil", grams: g1(mk(p.oil)) });
    if (p.sugar) rows.push({ ingredient: "Sugar", grams: g1(mk(p.sugar)) });
    const y = mk(p.yeast);
    return {
      answer: `Flour ${g1(flour, 0)} g, water ${g1(mk(p.hydration), 0)} g for ${p.balls} balls`,
      totalDoughGrams: g1(total), flourGrams: g1(flour), waterGrams: g1(mk(p.hydration)),
      activeDryYeastGrams: g1((y * 4) / 3, 2), freshYeastGrams: g1(y * 3, 2), ingredients: rows,
      tip: "For a 24 hour cold ferment use about 0.1 to 0.2% instant yeast; for same-day dough use 0.5 to 1%.",
    };
  },

  "meat-roast-cooking-time-calculator": (p) => {
    const ROAST: Record<string, [number, number]> = { beef: [55, 25], lamb: [60, 25], pork: [60, 25], chicken: [44, 20], turkey: [40, 30], ham: [35, 15] };
    const TEMPS: Record<string, number> = { rare: 52, "medium-rare": 57, medium: 63, "medium-well": 68, "well-done": 71 };
    const ADJ: Record<string, number> = { rare: -0.25, "medium-rare": -0.12, medium: 0, "medium-well": 0.1, "well-done": 0.2 };
    const kg = p.weight * (p.unit === "lb" ? 0.45359237 : 1);
    const [perKg, base] = ROAST[p.meat];
    const poultry = p.meat === "chicken" || p.meat === "turkey";
    let done = poultry ? "well-done" : p.doneness;
    if (p.meat === "pork" && (done === "rare" || done === "medium-rare")) done = "medium";
    const adj = poultry || p.meat === "ham" ? 0 : ADJ[done];
    const t = (perKg * kg + base) * (1 + adj) * (80 / (p.oven - 100));
    const target = poultry ? 74 : p.meat === "ham" ? 60 : TEMPS[done];
    const pull = target - (!poultry && p.meat !== "ham" ? 5 : 3);
    const rest = kg < 2 ? 15 : kg < 4 ? 20 : 30;
    const h = Math.floor(t / 60), m = Math.round(t % 60);
    return {
      answer: `About ${h} h ${m} min at ${p.oven} °C, target ${target} °C`,
      cookingMinutes: Math.round(t), cookingTime: `${h} h ${String(m).padStart(2, "0")} min`,
      targetInternalTempC: target, targetInternalTempF: Math.round((target * 9) / 5 + 32), pullOutAtC: pull, restMinutes: rest, weightKg: kg.toFixed(2),
      doneness: poultry ? "safe temperature (poultry is always cooked through)" : done,
      tip: "Start checking 30 minutes early with a probe in the thickest part, not touching bone. Temperature rises 3 to 5 °C while resting.",
    };
  },

  "brine-cure-salt-ratio-calculator": (p) => {
    const spoon = ({ fine: 6, morton: 4.8, diamond: 2.8, flaky: 2 } as Record<string, number>)[p.salt_type];
    let salt: number, d: Record<string, unknown>;
    if (p.mode === "wet") {
      const w = p.water;
      salt = (w * p.salinity) / 100;
      const sugar = (w * p.sugar) / 100;
      d = {
        answer: `${g1(salt, 1)} g salt in ${fmtG(w)} ml water`,
        saltGrams: g1(salt), sugarGrams: g1(sugar),
        finalSaltPercentOfSolution: g1((salt / (w + salt + sugar)) * 100, 2),
        tip: "Chill the brine fully before adding meat. Poultry: 4 to 12 hours. Pork chops: 1 to 4 hours. Thin fish: 15 to 30 minutes.",
      };
    } else {
      const m = p.meat;
      salt = (m * p.dry_salt) / 100;
      const sugar = (m * p.sugar) / 100;
      d = {
        answer: `${g1(salt, 1)} g salt for ${fmtG(m)} g meat`,
        saltGrams: g1(salt), sugarGrams: g1(sugar), saltPerKgOfMeat: g1((salt / m) * 1000, 1),
        tip: "1 to 1.5% salt for a dry brine on steaks and poultry; 2 to 2.5% for curing. Never use more than the recipe says for curing salts (nitrite).",
      };
    }
    d.saltTeaspoons = g1(salt / spoon, 1);
    d.saltTablespoons = g1(salt / spoon / 3, 2);
    return d;
  },

  "ingredient-substitution-finder": (p) => {
    type Part = [number, string, string];
    const SUBS: Record<string, [Part[][], string]> = {
      "Buttermilk (1 cup)": [[[[1, "cup", "milk"], [1, "tbsp", "lemon juice or white vinegar (rest 5 minutes)"]], [[0.75, "cup", "plain yogurt"], [0.25, "cup", "milk"]]], "Works in baking; the acid makes it thick and tangy."],
      "Egg (1 large)": [[[[1, "tbsp", "ground flax"], [3, "tbsp", "water (rest 5 minutes)"]], [[0.25, "cup", "unsweetened applesauce"]], [[0.25, "cup", "mashed banana"]], [[3, "tbsp", "aquafaba (chickpea water)"]]], "Best for cakes, muffins and pancakes. Not for custards."],
      "Butter (1 cup)": [[[[0.875, "cup", "vegetable oil or olive oil"]], [[1, "cup", "margarine"]], [[0.5, "cup", "applesauce"], [0.5, "cup", "butter"]]], "Oil makes cakes moister but cookies flatter."],
      "Baking powder (1 tsp)": [[[[0.25, "tsp", "baking soda"], [0.5, "tsp", "cream of tartar"]], [[0.25, "tsp", "baking soda"], [0.5, "cup", "buttermilk (cut other liquid by the same amount)"]]], "Mix just before using."],
      "Cake flour (1 cup)": [[[[1, "cup", "all-purpose flour (take out 2 tbsp per cup)"], [2, "tbsp", "cornstarch (sift together)"]]], "Sift well for a tender crumb."],
      "Self-rising flour (1 cup)": [[[[1, "cup", "all-purpose flour"], [1.5, "tsp", "baking powder"], [0.25, "tsp", "salt"]]], ""],
      "Cornstarch (1 tbsp)": [[[[2, "tbsp", "all-purpose flour"]], [[1, "tbsp", "arrowroot"]], [[1, "tbsp", "potato starch"]]], "Flour needs longer cooking and makes sauces less clear."],
      "Brown sugar (1 cup)": [[[[1, "cup", "white sugar"], [1, "tbsp", "molasses"]], [[1, "cup", "white sugar"]]], "Plain white sugar works but is less moist."],
      "Powdered sugar (1 cup)": [[[[1, "cup", "white sugar"], [1, "tbsp", "cornstarch (blend until fine)"]]], ""],
      "Honey (1 cup)": [[[[1.25, "cup", "white sugar"], [0.25, "cup", "water"]], [[1, "cup", "maple syrup"]]], "Reduce the other liquid slightly with sugar."],
      "Heavy cream (1 cup)": [[[[0.75, "cup", "whole milk"], [0.33, "cup", "melted butter"]], [[1, "cup", "evaporated milk"]]], "Will not whip."],
      "Sour cream (1 cup)": [[[[1, "cup", "plain Greek yogurt"]], [[1, "cup", "cottage cheese blended smooth"]]], ""],
      "Milk (1 cup)": [[[[0.5, "cup", "evaporated milk"], [0.5, "cup", "water"]], [[1, "cup", "soy or oat milk"]], [[1, "cup", "water + 3 tbsp milk powder"]]], ""],
      "Vanilla extract (1 tsp)": [[[[1, "tsp", "vanilla bean paste"]], [[0.5, "tsp", "maple syrup"], [0.5, "tsp", "almond extract"]]], ""],
      "Lemon juice (1 tsp)": [[[[0.5, "tsp", "white vinegar"]], [[1, "tsp", "lime juice"]]], ""],
      "White wine (1 cup)": [[[[1, "cup", "chicken or vegetable stock"], [1, "tbsp", "white vinegar"]]], ""],
      "Soy sauce (1 tbsp)": [[[[1, "tbsp", "tamari"]], [[1, "tbsp", "coconut aminos"]], [[0.75, "tbsp", "Worcestershire sauce"]]], ""],
      "Tomato paste (1 tbsp)": [[[[3, "tbsp", "tomato sauce, simmered to thicken"]], [[1, "tbsp", "ketchup"]]], ""],
      "Fresh herbs (1 tbsp)": [[[[1, "tsp", "dried herbs"]]], "Dried herbs are about 3x stronger."],
      "Garlic (1 clove)": [[[[0.125, "tsp", "garlic powder"]], [[0.5, "tsp", "jarred minced garlic"]]], ""],
      "Onion (1 medium)": [[[[1, "tbsp", "onion powder"]], [[1, "cup", "chopped shallots or leeks"]]], ""],
      "Cream of tartar (1 tsp)": [[[[2, "tsp", "lemon juice or white vinegar"]]], "For stabilising egg whites."],
      "Active dry yeast (1 tsp)": [[[[0.75, "tsp", "instant yeast"]], [[2, "tsp", "fresh yeast, crumbled"]]], ""],
      "Allspice (1 tsp)": [[[[0.5, "tsp", "cinnamon"], [0.25, "tsp", "ground cloves"], [0.25, "tsp", "nutmeg"]]], ""],
      "Pumpkin pie spice (1 tsp)": [[[[0.5, "tsp", "cinnamon"], [0.25, "tsp", "ginger"], [0.125, "tsp", "nutmeg"], [0.125, "tsp", "cloves"]]], ""],
      "Worcestershire sauce (1 tbsp)": [[[[1, "tbsp", "soy sauce + a pinch of sugar and a dash of hot sauce"]]], ""],
      "Maple syrup (1 cup)": [[[[1, "cup", "honey"]], [[1, "cup", "brown sugar"], [0.25, "cup", "water"]]], ""],
      "Evaporated milk (1 cup)": [[[[1, "cup", "light cream"]], [[2.25, "cup", "milk, simmered down to the original amount"]]], ""],
      "Breadcrumbs (1 cup)": [[[[1, "cup", "crushed crackers"]], [[1, "cup", "rolled oats"]], [[1, "cup", "crushed cornflakes"]]], ""],
      "Mayonnaise (1 cup)": [[[[1, "cup", "plain Greek yogurt"]], [[1, "cup", "sour cream"]]], ""],
      "Vegetable oil (1 cup)": [[[[1, "cup", "melted butter"]], [[1, "cup", "applesauce (baking only)"]]], ""],
    };
    const [opts, note] = SUBS[p.ingredient];
    const k = p.amount;
    const fmtPart = (q: number, unit: string, name: string) => {
      const v = q * k;
      const u = ["cup", "clove", "egg"].includes(unit) && v > 1.0001 ? `${unit}s` : unit;
      return `${pretty(limitDen(parseFraction(String(Number(v.toPrecision(12)))), 16))} ${u} ${name}`;
    };
    const rows = opts.map((o, i) => ({ option: i + 1, substitute: o.map(([q, u, n]) => fmtPart(q, u, n)).join(" + ") }));
    return {
      answer: rows[0].substitute,
      ingredient: p.ingredient,
      scale: `${fmtG(k)} x`,
      note: note || "Taste and adjust. A substitute changes flavour or texture slightly.",
      substitutes: rows,
    };
  },

  "recipe-cost-per-serving-calculator": (p) => {
    const UN: Record<string, [string, number]> = {
      g: ["m", 1], kg: ["m", 1000], oz: ["m", 28.349523125], lb: ["m", 453.59237],
      ml: ["v", 1], l: ["v", 1000], tsp: ["v", 4.92892], tbsp: ["v", 14.7868], cup: ["v", 236.588], floz: ["v", 29.5735],
      pcs: ["c", 1], pc: ["c", 1], each: ["c", 1], dozen: ["c", 12],
    };
    const qty = (s: string, where: string): [string, number] => {
      const m = /^\s*(\d+(?:\.\d+)?)\s*([A-Za-z]+)\s*$/.exec(s);
      if (!m || !(m[2].toLowerCase() in UN)) {
        throw xErr("INVALID_QUANTITY", `${where}: '${s.trim().slice(0, 20)}' must be a number and a unit, like 500 g, 1 l or 12 pcs. Units: ${Object.keys(UN).join(", ")}.`);
      }
      const [fam, f] = UN[m[2].toLowerCase()];
      return [fam, Number(m[1]) * f];
    };
    const rows: Record<string, unknown>[] = [];
    let tot = 0;
    linesOf(p.lines, 100).forEach((ln, idx) => {
      const i = idx + 1;
      const parts = ln.split(",").map((x) => x.trim());
      if (parts.length !== 4) throw xErr("INVALID_LINE", `Line ${i}: use 4 parts separated by commas: name, pack price, pack size, amount used.`);
      const price = Number(parts[1]);
      if (parts[1] === "" || !Number.isFinite(price)) throw xErr("INVALID_NUMBER", `Line ${i}: the pack price '${parts[1].slice(0, 15)}' is not a number.`);
      const [f1, pack] = qty(parts[2], `Line ${i} pack size`);
      const [f2, used] = qty(parts[3], `Line ${i} amount used`);
      if (f1 !== f2) throw xErr("UNIT_MISMATCH", `Line ${i}: '${parts[0].slice(0, 20)}' pack is in a different kind of unit (weight, volume or count) than the amount used.`);
      if (pack <= 0 || price < 0) throw xErr("INVALID_NUMBER", `Line ${i}: the pack size must be above zero and the price cannot be negative.`);
      const c = (price * used) / pack;
      tot += c;
      rows.push({ ingredient: parts[0], "pack price": money(price), used: parts[3], cost: money(c) });
    });
    if (!rows.length) throw xErr("EMPTY_INPUT", "Please add at least one ingredient line.");
    tot += p.extra;
    const per = tot / p.servings;
    const menu = per / (p.food_cost / 100);
    return {
      answer: `${money(tot)} total, ${money(per)} per serving`,
      totalCost: money(tot), costPerServing: money(per), menuPriceAtTargetFoodCost: money(menu), grossProfitPerServing: money(menu - per), ingredients: rows,
    };
  },

  "food-nutrition-macro-per-serving-calculator": (p) => {
    const FOOD: Record<string, number[]> = {
      "chicken breast": [165, 31, 0, 3.6], "white rice cooked": [130, 2.7, 28, 0.3], "olive oil": [884, 0, 0, 100],
      egg: [143, 12.6, 0.7, 9.5], broccoli: [34, 2.8, 6.6, 0.4], "potato boiled": [87, 1.9, 20, 0.1],
      banana: [89, 1.1, 23, 0.3], "oats dry": [389, 16.9, 66, 6.9], "whole milk": [61, 3.2, 4.8, 3.3],
      "white bread": [265, 9, 49, 3.2], butter: [717, 0.9, 0.1, 81], sugar: [387, 0, 100, 0],
      apple: [52, 0.3, 14, 0.2], "salmon cooked": [206, 22, 0, 12], "ground beef cooked": [250, 26, 0, 15],
      "tofu firm": [144, 17.3, 2.8, 8.7], "lentils cooked": [116, 9, 20, 0.4], "pasta cooked": [158, 5.8, 31, 0.9],
      "cheddar cheese": [403, 25, 1.3, 33], "wheat flour": [364, 10, 76, 1], "plain yogurt": [61, 3.5, 4.7, 3.3],
      almonds: [579, 21, 22, 50], avocado: [160, 2, 9, 15], carrot: [41, 0.9, 10, 0.2], tomato: [18, 0.9, 3.9, 0.2], spinach: [23, 2.9, 3.6, 0.4],
    };
    const tot = [0, 0, 0, 0];
    const rows: Record<string, unknown>[] = [];
    linesOf(p.lines, 100).forEach((ln, idx) => {
      const i = idx + 1;
      const parts = ln.split(",").map((x) => x.trim());
      if (parts.length !== 2 && parts.length !== 6) {
        throw xErr("INVALID_LINE", `Line ${i}: use 'name, grams' for a built-in food or 'name, grams, kcal, protein, carbs, fat' (per 100 g).`);
      }
      const gr = Number(parts[1]);
      if (parts[1] === "" || !Number.isFinite(gr)) throw xErr("INVALID_NUMBER", `Line ${i}: amounts must be numbers.`);
      let vals: number[] | null = null;
      if (parts.length === 6) {
        vals = parts.slice(2).map((x) => {
          const n = Number(x);
          if (x === "" || !Number.isFinite(n)) throw xErr("INVALID_NUMBER", `Line ${i}: amounts must be numbers.`);
          return n;
        });
      } else {
        const key = parts[0].toLowerCase();
        if (!(key in FOOD)) {
          const first = key.split(/\s+/)[0];
          const near = Object.keys(FOOD).filter((k) => k.includes(first)).slice(0, 3);
          throw xErr("UNKNOWN_FOOD", `Line ${i}: '${parts[0].slice(0, 25)}' is not in the built-in list${near.length ? ` (did you mean ${near.join(", ")}?)` : ""}. Add its values per 100 g: name, grams, kcal, protein, carbs, fat.`);
        }
        vals = FOOD[key];
      }
      if (gr < 0 || vals.some((v) => v < 0)) throw xErr("INVALID_NUMBER", `Line ${i}: numbers cannot be negative.`);
      const c = vals.map((v) => (v * gr) / 100);
      for (let j = 0; j < 4; j++) tot[j] += c[j];
      rows.push({ ingredient: parts[0], grams: g1(gr, 0), kcal: g1(c[0], 0), "protein g": g1(c[1]), "carbs g": g1(c[2]), "fat g": g1(c[3]) });
    });
    if (!rows.length) throw xErr("EMPTY_INPUT", "Please add at least one ingredient line.");
    const per = tot.map((x) => x / p.servings);
    const kc = Math.max(per[1] * 4 + per[2] * 4 + per[3] * 9, 1e-9);
    const facts = [
      { nutrient: "Calories", "per serving": g1(per[0], 0), "whole recipe": g1(tot[0], 0) },
      { nutrient: "Protein (g)", "per serving": g1(per[1]), "whole recipe": g1(tot[1]) },
      { nutrient: "Carbohydrate (g)", "per serving": g1(per[2]), "whole recipe": g1(tot[2]) },
      { nutrient: "Fat (g)", "per serving": g1(per[3]), "whole recipe": g1(tot[3]) },
    ];
    return {
      answer: `${g1(per[0], 0)} kcal per serving: ${g1(per[1], 0)} g protein, ${g1(per[2], 0)} g carbs, ${g1(per[3], 0)} g fat`,
      kcalPerServing: g1(per[0], 0), proteinPerServingG: g1(per[1]), carbsPerServingG: g1(per[2]), fatPerServingG: g1(per[3]),
      totalKcal: g1(tot[0], 0),
      percentKcalFromProtein: g1(((per[1] * 4) / kc) * 100, 0),
      percentKcalFromCarbs: g1(((per[2] * 4) / kc) * 100, 0),
      percentKcalFromFat: g1(((per[3] * 9) / kc) * 100, 0),
      nutritionFacts: facts,
      ingredients: rows,
      note: "Built-in values are typical averages (USDA style) and vary by brand and cooking method.",
    };
  },

  "oven-convection-air-fryer-converter": (p) => {
    const dt = p.unit === "C" ? 20 : 25;
    const tf = ({ "conv-fan": 0.85, "conv-air": 0.8, "fan-conv": 1 / 0.85, "air-conv": 1 / 0.8 } as Record<string, number>)[p.direction];
    const newT = p.direction === "conv-fan" || p.direction === "conv-air" ? p.temp - dt : p.temp + dt;
    const newM = p.minutes * tf;
    const other = p.unit === "C" ? (newT * 9) / 5 + 32 : ((newT - 32) * 5) / 9;
    return {
      answer: `${newT.toFixed(0)} °${p.unit} for about ${newM.toFixed(0)} minutes`,
      newTemperature: Math.round(newT),
      newTemperatureOtherUnit: `${other.toFixed(0)} °${p.unit === "C" ? "F" : "C"}`,
      newMinutes: Math.round(newM),
      checkDoneAtMinutes: Math.round(newM * 0.85),
      tip: "Air fryers cook in a small space: do not crowd the basket and shake or turn halfway. Always check doneness early, because ovens differ.",
    };
  },

  "yeast-fresh-active-instant-converter": (p) => {
    const YEAST: Record<string, number> = { fresh: 1, active: 0.4, instant: 1 / 3 };
    const fresh = p.grams / YEAST[p.from];
    const g = { fresh: fresh * YEAST.fresh, active: fresh * YEAST.active, instant: fresh * YEAST.instant };
    return {
      answer: `${g.fresh.toFixed(1)} g fresh = ${g.active.toFixed(1)} g active dry = ${g.instant.toFixed(1)} g instant`,
      freshGrams: nRound(g.fresh), activeDryGrams: nRound(g.active), instantGrams: nRound(g.instant),
      activeDryTeaspoons: nRound(g.active / 3.1), instantTeaspoons: nRound(g.instant / 3),
      rule: "Fresh : active dry : instant is about 3 : 1.2 : 1. Active dry is best proofed in warm water first.",
      note: "Rising may take a little longer with less yeast. Adjust by feel.",
    };
  },

  "butter-oil-cup-stick-gram-converter": (p) => {
    const FAT: Record<string, Record<string, number>> = {
      butter: { cup: 226.8, stick: 113.4, tbsp: 14.175, tsp: 4.725, g: 1, oz: 28.3495 },
      oil: { cup: 218, stick: 109, tbsp: 13.6, tsp: 4.54, g: 1, oz: 28.3495 },
    };
    const t = FAT[p.fat], grams = p.amount * t[p.unit];
    return {
      answer: `${fmtG(p.amount)} ${p.unit} of ${p.fat} = ${grams.toFixed(0)} g`,
      grams: nRound(grams, 1),
      cups: nRound(grams / t.cup, 2), sticks: nRound(grams / t.stick, 2),
      tablespoons: nRound(grams / t.tbsp, 2), teaspoons: nRound(grams / t.tsp, 2), ounces: nRound(grams / t.oz, 2),
      milliliters: nRound(grams / (p.fat === "butter" ? 0.959 : 0.92), 0),
      note: "1 US stick of butter = 8 tbsp = 1/2 cup = 113 g. Oil weighs about 0.92 g per ml.",
    };
  },

  "sugar-sweetener-conversion-calculator": (p) => {
    const SWEET: [string, number, string][] = [
      ["White sugar", 1, "Baseline: 1 cup is about 200 g."],
      ["Brown sugar (packed)", 1, "Same amount, packed."],
      ["Powdered sugar", 1.75, "Not good for most baking."],
      ["Honey", 0.75, "Cut other liquid by 1/4 cup and lower the oven 15 C (25 F)."],
      ["Maple syrup", 0.75, "Cut other liquid by 3 tbsp."],
      ["Agave syrup", 0.67, "Cut other liquid by 1/4 cup."],
      ["Coconut sugar", 1, "Same amount, slightly less sweet."],
      ["Stevia (pure powder)", 1 / 48, "About 1 tsp per cup of sugar. Needs a bulking ingredient."],
    ];
    const cups = p.unit === "cup" ? p.amount : p.amount / 200;
    const rows = SWEET.map(([n, f, note]) => {
      const c = cups * f;
      return { sweetener: n, cups: nRound(c, 3), tablespoons: nRound(c * 16, 1), teaspoons: nRound(c * 48, 1), tip: note };
    });
    return {
      answer: `${fmtG(cups)} cup of sugar = ${Number((cups * 0.75).toPrecision(3))} cup of honey`,
      sugarCups: nRound(cups, 3), sugarGrams: Math.round(cups * 200), replacements: rows,
      note: "Sweetness differs between products. Taste and adjust.",
    };
  },

  "pasta-rice-dry-to-cooked-calculator": (p) => {
    const DRY: Record<string, [number, number, string, number]> = {
      pasta: [2.25, 85, "Dry pasta", 10], "rice-white": [3, 75, "White rice", 1.8], "rice-brown": [2.7, 75, "Brown rice", 2.2],
      couscous: [2.5, 60, "Couscous", 1.2], quinoa: [3, 70, "Quinoa", 2], lentils: [2.5, 70, "Lentils", 2.5], oats: [2.5, 40, "Rolled oats", 2.5],
    };
    const [ratio, per, name, waterFactor] = DRY[p.food];
    const dry = p.mode === "cooked" ? p.value : p.value * per;
    const cooked = dry * ratio;
    return {
      answer: `${dry.toFixed(0)} g dry ${name.toLowerCase()} gives about ${cooked.toFixed(0)} g cooked`,
      dryGrams: nRound(dry, 0), cookedGrams: nRound(cooked, 0), yieldRatio: ratio,
      servings: nRound(dry / per, 1), gramsDryPerServing: per, waterMl: nRound(dry * waterFactor, 0),
      note: "Cooked weight varies with cooking time and brand. Use the water amount as a starting point.",
    };
  },

  "cocktail-batch-party-scaler": (p) => {
    const VOL: Record<string, number> = { oz: 29.5735, ml: 1, cl: 10, tbsp: 14.7868, tsp: 4.92892 };
    const k = p.guests;
    let totalMl = 0;
    const rows: Record<string, unknown>[] = [];
    const re = new RegExp(`^${Q_PAT}\\s*([A-Za-z]+)\\s+(.+)$`);
    linesOf(norm(p.recipe), 40).forEach((ln, idx) => {
      const m = re.exec(ln);
      const unit = m?.[2].toLowerCase() ?? "";
      if (!m || (!(unit in VOL) && !["dash", "dashes", "drop", "drops"].includes(unit))) {
        throw xErr("INVALID_LINE", `Line ${idx + 1} ('${ln.slice(0, 40)}') should look like: 2 oz gin (units: oz, ml, cl, tbsp, tsp, dash).`);
      }
      const q = parseQ(m[1]), name = m[3].trim();
      if (unit in VOL) totalMl += toNum(q) * VOL[unit];
      rows.push({
        ingredient: name,
        "one drink": `${pretty(q)} ${unit}`,
        batch: `${pretty(q.mul(new Fraction(BigInt(k))))} ${unit}`,
        batchMl: unit in VOL ? Math.round(toNum(q) * k * VOL[unit]) : null,
      });
    });
    if (!rows.length) throw xErr("EMPTY_INPUT", "Please add at least one ingredient line.");
    const pct = ({ shaken: 0.25, stirred: 0.2, none: 0 } as Record<string, number>)[p.style];
    const water = totalMl * pct * k, batchMl = totalMl * k + water;
    return {
      answer: `Batch of ${k}: ${(batchMl / 1000).toFixed(2)} L including ${water.toFixed(0)} ml water`,
      drinks: k, liquidMlPerDrink: nRound(totalMl, 1), dilutionWaterMl: nRound(water, 0),
      totalBatchMl: nRound(batchMl, 0), bottles750ml: nRound(batchMl / 750, 1), servingMl: nRound(totalMl * (1 + pct), 0),
      ingredients: rows,
      note: "Add fresh citrus juice the same day. Chill the batch and pour over ice. Drink responsibly.",
    };
  },

  "pressure-cooker-slow-cooker-converter": (p) => {
    const t = p.time, src = p.from;
    const oven = src === "oven" ? t
      : src === "low" ? (t <= 5.5 ? 30 : t <= 7.5 ? 60 : t <= 9.5 ? 120 : 180)
      : src === "high" ? (t <= 2.75 ? 30 : t <= 3.75 ? 60 : t <= 4.75 ? 120 : 180)
      : t * 3;
    const low = oven <= 30 ? 5 : oven <= 60 ? 7 : oven <= 120 ? 9 : 11;
    const press = Math.max(3, Math.round(oven / 3));
    return {
      answer: `Oven ${oven.toFixed(0)} min = slow cooker ${low} h LOW or ${fmtG(low / 2)} h HIGH = pressure cooker about ${press} min`,
      ovenOrStovetopMinutes: nRound(oven, 0), slowCookerLowHours: low, slowCookerHighHours: low / 2,
      pressureCookerMinutes: press, pressureCookerExtra: "Add 10 to 15 minutes to heat up and a natural release.",
      note: "Guide only. Cooking time depends on the cut and size. Check meat with a thermometer and keep at least the liquid your cooker requires.",
    };
  },

  "freezing-thawing-time-calculator": (p) => {
    const FOODS: Record<string, [string, number, number]> = {
      "ground-meat": ["Ground meat", 0.8, 3], "chicken-pieces": ["Chicken pieces", 1, 9], "whole-chicken": ["Whole chicken or turkey", 1.2, 12],
      steak: ["Steak or chops", 1, 8], roast: ["Roast", 1.2, 8], fish: ["Fish fillets", 0.6, 4],
      bread: ["Bread", 0.3, 3], soup: ["Soup or stew", 0.9, 3], berries: ["Berries", 0.4, 12],
    };
    const [name, f, months] = FOODS[p.food];
    const fridge = Math.max(6, 11 * p.kg * f), water = Math.max(0.5, 1.1 * p.kg * f);
    const h = p.method === "fridge" ? fridge : water;
    return {
      answer: `About ${h.toFixed(1)} hours in the ${p.method === "fridge" ? "fridge" : "cold water"}`,
      food: name, thawHours: nRound(h, 1), fridgeHours: nRound(fridge, 1), coldWaterHours: nRound(water, 1), bestFreezerMonths: months,
      tips: ["Never thaw on the counter.", "Cold water: use a sealed bag and change the water every 30 minutes.", "Cook food thawed in water right away. Do not refreeze raw food thawed that way."],
      note: "Keep the fridge at 5 C (41 F) or below. Frozen food stays safe indefinitely but quality drops after the months shown.",
    };
  },

  "meal-prep-grocery-list-aggregator": (p) => {
    const GU: Record<string, [string, number]> = { g: ["g", 1], kg: ["g", 1000], ml: ["ml", 1], l: ["ml", 1000] };
    const COUNT_U = new Set(["cup", "cups", "tbsp", "tsp", "oz", "lb", "clove", "cloves", "can", "cans", "slice", "slices", "bunch", "bunches", "pcs", "piece", "pieces", "stick", "sticks"]);
    const tot = new Map<string, { q: number; name: string; unit: string }>();
    const re = new RegExp(`^${Q_PAT}\\s*([A-Za-z]+)?\\s*(.*)$`);
    const lines = linesOf(norm(p.items), 300);
    lines.forEach((ln, idx) => {
      const m = re.exec(ln);
      if (!m) throw xErr("INVALID_LINE", `Line ${idx + 1} ('${ln.slice(0, 40)}') should start with an amount, like 2 cups rice.`);
      let q = toNum(parseQ(m[1])) * p.batches;
      const w = (m[2] ?? "").toLowerCase();
      let rest = m[3].trim(), unit = "";
      if (w in GU) { unit = GU[w][0]; q *= GU[w][1]; }
      else if (COUNT_U.has(w)) { unit = SG[w] ?? (w in PL ? w : w.replace(/s$/, "")); }
      else { rest = `${w} ${rest}`.trim(); }
      const name = rest.toLowerCase().replace(/\s+/g, " ");
      if (!name) throw xErr("INVALID_LINE", `Line ${idx + 1} ('${ln.slice(0, 40)}') is missing the item name.`);
      const stem = name.length > 3 && name.endsWith("s") && !name.endsWith("ss") ? name.slice(0, -1) : name;
      const key = `${stem}::${unit}`;
      const cur = tot.get(key);
      if (cur) cur.q += q;
      else tot.set(key, { q, name, unit });
    });
    if (!tot.size) throw xErr("EMPTY_INPUT", "Please paste at least one ingredient line.");
    const entries = Array.from(tot.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const out = entries.map(([, { q, name, unit }]) => {
      let amt: string;
      if (unit === "g" && q >= 1000) amt = `${fmtG(q / 1000)} kg`;
      else if (unit === "g" || unit === "ml") amt = `${fmtG(q)} ${unit}`;
      else {
        const u = unit in PL && q > 1 ? PL[unit] : unit;
        amt = `${pretty(q)}${u ? ` ${u}` : ""}`.trim();
      }
      return { item: name, total: amt };
    });
    return {
      answer: `${out.length} items on your shopping list`,
      items: out,
      lines: out.map((r) => `${r.total} ${r.item}`),
      inputLines: linesOf(p.items, 300).length,
      note: "Items match by name and unit. Write units the same way (for example always g, or always cups) for the best merge.",
    };
  },
});
