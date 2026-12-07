/* All 20 Engineering & Science Tools (100% browser-side, port of sci_tools.py). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/engineering-science-tools.json";
import { pyRound } from "../shared/py";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const G0 = 9.80665;
const R_GAS = 8.314462618;
const NA = 6.02214076e23;

const rPy = (x: number, nd = 0) => Number(pyRound(x, nd));
const fN = (x: number, nd: number) => rPy(x, nd).toFixed(nd);

function formatExp(x: number, dec: number, stripZeros: boolean): string {
  const s = x.toExponential(dec);
  const [mant, expStr] = s.split("e");
  const cleanMant = stripZeros ? mant.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "") : mant;
  const expNum = Number(expStr);
  const sign = expNum >= 0 ? "+" : "-";
  const absExp = String(Math.abs(expNum)).padStart(2, "0");
  return `${cleanMant}e${sign}${absExp}`;
}

function pyG(x: number, nd = 6): string {
  if (x === 0) return "0";
  if (!Number.isFinite(x)) return "n/a";
  const ax = Math.abs(x);
  if (ax >= 1e7 || ax < 1e-4) {
    return formatExp(x, nd - 1, false);
  }
  const rounded = Number(x.toPrecision(nd));
  const p = Math.floor(Math.log10(Math.abs(rounded)));
  if (p < -4 || p >= nd) {
    return formatExp(rounded, nd - 1, true);
  }
  const dec = Math.max(0, nd - 1 - p);
  return rounded.toFixed(dec).replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

function pyGenG(x: number, nd = 6): string {
  if (x === 0) return "0";
  if (!Number.isFinite(x)) return "n/a";
  const rounded = Number(x.toPrecision(nd));
  const p = Math.floor(Math.log10(Math.abs(rounded)));
  if (p < -4 || p >= nd) {
    return formatExp(rounded, nd - 1, true);
  }
  const dec = Math.max(0, nd - 1 - p);
  return rounded.toFixed(dec).replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

function optNum(p: Record<string, any>, name: string, label?: string): number | null {
  const raw = String(p[name] ?? "").trim();
  if (raw === "") return null;
  const cleaned = raw.replace(/,/g, "").replace(/ /g, "");
  const v = Number(cleaned);
  if (cleaned === "" || Number.isNaN(v)) {
    throw xErr("INVALID_NUMBER", `${label ?? name} must be a number like 12 or 1e-6 (got '${raw.slice(0, 20)}').`);
  }
  if (!Number.isFinite(v)) {
    throw xErr("INVALID_NUMBER", `${label ?? name} must be a finite number.`);
  }
  return v;
}

const COL: Record<string, number> = {
  black: 0, brown: 1, red: 2, orange: 3, yellow: 4, green: 5, blue: 6, violet: 7, purple: 7, grey: 8, gray: 8, white: 9,
};
const MULT: Record<string, number> = { ...COL, gold: -1, silver: -2 };
const TOL: Record<string, number> = { brown: 1, red: 2, green: 0.5, blue: 0.25, violet: 0.1, grey: 0.05, gold: 5, silver: 10 };
const TEMPCO: Record<string, number> = { brown: 100, red: 50, orange: 15, yellow: 25, blue: 10, violet: 5 };
const NAMES = ["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"];
const E96 = [
  100, 102, 105, 107, 110, 113, 115, 118, 121, 124, 127, 130, 133, 137, 140, 143, 147, 150, 154, 158, 162, 165, 169, 174,
  178, 182, 187, 191, 196, 200, 205, 210, 215, 221, 226, 232, 237, 243, 249, 255, 261, 267, 274, 280, 287, 294, 301, 309,
  316, 324, 332, 340, 348, 357, 365, 374, 383, 392, 402, 412, 422, 432, 442, 453, 464, 475, 487, 499, 511, 523, 536, 549,
  562, 576, 590, 604, 619, 634, 649, 665, 681, 698, 715, 732, 750, 768, 787, 806, 825, 845, 866, 887, 909, 931, 953, 976,
];
const E96_MUL: Record<string, number> = {
  Z: 0.001, Y: 0.01, R: 0.01, X: 0.1, S: 0.1, A: 1, B: 10, H: 10, C: 100, D: 1000, E: 10000, F: 100000,
};

function ohmText(v: number): string {
  for (const [lim, s] of [[1e9, "GΩ"], [1e6, "MΩ"], [1e3, "kΩ"]] as const) {
    if (v >= lim) return `${pyGenG(v / lim, 6)} ${s}`;
  }
  return `${pyGenG(v, 6)} Ω`;
}

const E12 = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
const E24 = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];

function nearestStd(v: number, series: number[], up = false): number {
  const dec = Math.floor(Math.log10(v));
  let best: number | null = null;
  for (const k of [dec - 1, dec, dec + 1]) {
    for (const s of series) {
      const c = s * 10 ** k;
      if (up && c < v * (1 - 1e-9)) continue;
      if (best === null || Math.abs(Math.log(c / v)) < Math.abs(Math.log(best / v))) best = c;
    }
  }
  return best ?? v;
}

const AMP: Record<number, number> = { 14: 15, 12: 20, 10: 30, 8: 40, 6: 55, 4: 70, 3: 85, 2: 95, 1: 110, 0: 125 };
const awgMm = (n: number) => 0.127 * 92 ** ((36 - n) / 39);
const awgArea = (n: number) => (Math.PI / 4) * awgMm(n) ** 2;

const P_MAP: Record<string, number> = {
  atm: 101325.0, kPa: 1000.0, bar: 1e5, Pa: 1.0, mmHg: 133.322387415, psi: 6894.757293168,
};
const V_MAP: Record<string, number> = { L: 1e-3, m3: 1.0, mL: 1e-6 };
const toKelvin = (v: number, u: string) => (u === "C" ? v + 273.15 : u === "F" ? ((v - 32) * 5) / 9 + 273.15 : v);

const EL: Record<string, number> = {
  H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Ne: 20.180,
  Na: 22.990, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, Ar: 39.95, K: 39.098, Ca: 40.078,
  Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938, Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38,
  Ga: 69.723, Ge: 72.630, As: 74.922, Se: 78.971, Br: 79.904, Kr: 83.798, Rb: 85.468, Sr: 87.62, Y: 88.906, Zr: 91.224,
  Nb: 92.906, Mo: 95.95, Tc: 98.0, Ru: 101.07, Rh: 102.91, Pd: 106.42, Ag: 107.87, Cd: 112.41, In: 114.82, Sn: 118.71,
  Sb: 121.76, Te: 127.60, I: 126.90, Xe: 131.29, Cs: 132.91, Ba: 137.33, La: 138.91, Ce: 140.12, Pr: 140.91, Nd: 144.24,
  Pm: 145.0, Sm: 150.36, Eu: 151.96, Gd: 157.25, Tb: 158.93, Dy: 162.50, Ho: 164.93, Er: 167.26, Tm: 168.93, Yb: 173.05,
  Lu: 174.97, Hf: 178.49, Ta: 180.95, W: 183.84, Re: 186.21, Os: 190.23, Ir: 192.22, Pt: 195.08, Au: 196.97, Hg: 200.59,
  Tl: 204.38, Pb: 207.2, Bi: 208.98, Po: 209.0, At: 210.0, Rn: 222.0, Fr: 223.0, Ra: 226.0, Ac: 227.0, Th: 232.04,
  Pa: 231.04, U: 238.03, Np: 237.0, Pu: 244.0, Am: 243.0, Cm: 247.0, Bk: 247.0, Cf: 251.0, Es: 252.0, Fm: 257.0,
  Md: 258.0, No: 259.0, Lr: 266.0, Rf: 267.0, Db: 268.0, Sg: 269.0, Bh: 270.0, Hs: 277.0, Mt: 278.0, Ds: 281.0,
  Rg: 282.0, Cn: 285.0, Nh: 286.0, Fl: 289.0, Mc: 290.0, Lv: 293.0, Ts: 294.0, Og: 294.0,
};

const SUB_MAP: Record<string, string> = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };

function parseFormula(f: string): Record<string, number> {
  let s = String(f).trim().replace(/[·•*]/g, ".").replace(/ /g, "");
  s = s.replace(/[₀-₉]/g, (ch) => SUB_MAP[ch] ?? ch);
  if (!s || s.length > 200) {
    throw xErr("INVALID_FORMULA", "Type a chemical formula of up to 200 characters, such as Ca(OH)2.");
  }
  const total: Record<string, number> = {};
  for (const part of s.split(".")) {
    const m = /^(\d+)(.*)$/.exec(part);
    const mult = m ? Number(m[1]) : 1;
    const body = m ? m[2] : part;
    if (!body) throw xErr("INVALID_FORMULA", "A hydrate dot must be followed by a formula, like CuSO4·5H2O.");
    const stack: Record<string, number>[] = [{}];
    let i = 0;
    while (i < body.length) {
      const c = body[i];
      if ("([{".includes(c)) {
        stack.push({});
        i += 1;
      } else if (")]}".includes(c)) {
        if (stack.length < 2) throw xErr("INVALID_FORMULA", "There is a closing bracket without an opening one.");
        i += 1;
        let j = i;
        while (j < body.length && /^\d$/.test(body[j])) j += 1;
        const k = Number(body.slice(i, j) || "1");
        const top = stack.pop()!;
        for (const [el, cnt] of Object.entries(top)) {
          stack[stack.length - 1][el] = (stack[stack.length - 1][el] ?? 0) + cnt * k;
        }
        i = j;
      } else if (/^[A-Z]$/.test(c)) {
        let j = i + 1;
        while (j < body.length && /^[a-z]$/.test(body[j])) j += 1;
        let el = body.slice(i, j);
        if (!(el in EL)) {
          if (el.length > 1 && el[0] in EL) {
            el = el[0];
            j = i + 1;
          } else {
            throw xErr("UNKNOWN_ELEMENT", `'${el}' is not a chemical element. Element symbols start with a capital letter, like Ca or Cl.`);
          }
        }
        const k0 = j;
        while (j < body.length && /^\d$/.test(body[j])) j += 1;
        stack[stack.length - 1][el] = (stack[stack.length - 1][el] ?? 0) + Number(body.slice(k0, j) || "1");
        i = j;
      } else {
        throw xErr("INVALID_FORMULA", `The character '${c}' is not allowed in a formula.`);
      }
    }
    if (stack.length !== 1) throw xErr("INVALID_FORMULA", "There is an opening bracket without a closing one.");
    for (const [el, cnt] of Object.entries(stack[0])) {
      total[el] = (total[el] ?? 0) + cnt * mult;
    }
  }
  return total;
}

const formulaMass = (f: string) => Object.entries(parseFormula(f)).reduce((acc, [e, n]) => acc + EL[e] * n, 0);

const T_UNIT: Record<string, number> = { s: 1.0, min: 60.0, h: 3600.0, d: 86400.0, y: 31557600.0 };

const FLUIDS: Record<string, [string, number, number]> = {
  water: ["Water 20 °C", 998.2, 1.002e-3],
  air: ["Air 20 °C", 1.204, 1.825e-5],
  oil: ["Light oil (SAE 10)", 870.0, 0.08],
  custom: ["Custom fluid", 0, 0],
};

export const SCI_ENGINES = xkitEngine(catalog, {
  "ohms-law-electrical-power-calculator": (p) => {
    let v = p.voltage || null;
    let i = p.current || null;
    let r = p.resistance || null;
    let w = p.power || null;
    const known = [v, i, r, w].filter((x) => Boolean(x));
    if (known.length !== 2) {
      throw xErr("NEED_TWO_VALUES", `Fill in exactly two of voltage, current, resistance and power (leave the others 0). You gave ${known.length}.`);
    }
    if (v && i) {
      r = v / i;
      w = v * i;
    } else if (v && r) {
      i = v / r;
      w = v * i;
    } else if (v && w) {
      i = w / v;
      r = v / i;
    } else if (i && r) {
      v = i * r;
      w = v * i;
    } else if (i && w) {
      v = w / i;
      r = v / i;
    } else {
      i = Math.sqrt(w! / r!);
      v = i * r!;
    }
    const d: Record<string, unknown> = {
      answer: `V = ${pyG(v!)} V, I = ${pyG(i!)} A, R = ${pyG(r!)} Ω, P = ${pyG(w!)} W`,
      voltageV: pyG(v!),
      currentA: pyG(i!),
      resistanceOhm: pyG(r!),
      powerW: pyG(w!),
      conductanceS: pyG(1 / r!),
    };
    if (p.phase !== "dc") {
      const k = p.phase === "three" ? Math.sqrt(3) : 1.0;
      const kva = (k * v! * i!) / 1000;
      d.apparentPowerKva = pyG(kva);
      d.realPowerKw = pyG(kva * p.pf);
      d.reactivePowerKvar = pyG(kva * Math.sqrt(1 - p.pf ** 2));
      d.powerFactor = p.pf;
      d.formula = k > 1 ? "S = √3 × V × I" : "S = V × I";
    }
    return d;
  },

  "resistor-color-code-smd-decoder": (p) => {
    if (p.mode === "bands") {
      const b = String(p.bands).trim().toLowerCase().split(/[\s,;-]+/).filter(Boolean);
      if (![4, 5, 6].includes(b.length)) throw xErr("INVALID_BANDS", "Give 4, 5 or 6 colour names separated by spaces.");
      const nd = b.length === 4 ? 2 : 3;
      let digitStr = "";
      for (const c of b.slice(0, nd)) {
        if (!(c in COL)) throw xErr("INVALID_COLOR", `'${c.slice(0, 15)}' is not a valid colour for that band.`);
        digitStr += String(COL[c]);
      }
      if (!(b[nd] in MULT)) throw xErr("INVALID_COLOR", `'${b[nd].slice(0, 15)}' is not a valid colour for that band.`);
      const digits = Number(digitStr);
      const mult = MULT[b[nd]];
      const tol = b.length > nd + 1 ? TOL[b[nd + 1]] : 20.0;
      if (tol === undefined) throw xErr("INVALID_COLOR", `'${b[nd + 1]}' is not a tolerance colour.`);
      const val = digits * 10 ** mult;
      const d: Record<string, unknown> = {
        answer: `${ohmText(val)} ±${pyGenG(tol)}%`,
        ohms: pyG(val, 8),
        readable: ohmText(val),
        tolerancePercent: pyG(tol),
        minOhms: pyG(val * (1 - tol / 100)),
        maxOhms: pyG(val * (1 + tol / 100)),
        bandCount: b.length,
      };
      if (b.length === 6) {
        const tc = TEMPCO[b[5]];
        if (tc === undefined) throw xErr("INVALID_COLOR", `'${b[5]}' is not a temperature-coefficient colour.`);
        d.tempcoPpmPerC = tc;
      }
      return d;
    }
    if (p.mode === "value") {
      const nd = p.count === "4" ? 2 : 3;
      const v = p.ohms;
      let exp = Math.floor(Math.log10(v)) - (nd - 1);
      let sig = rPy(v / 10 ** exp);
      if (sig >= 10 ** nd) {
        sig = Math.floor(sig / 10);
        exp += 1;
      }
      if (exp < -2 || exp > 9) throw xErr("OUT_OF_RANGE", "That value cannot be shown with colour bands (0.01 Ω to 99 GΩ).");
      const multCol = exp >= 0 ? NAMES[exp] : exp === -1 ? "gold" : "silver";
      const cols = [...String(sig)].map((c) => NAMES[Number(c)]).concat([multCol]);
      const tc = ({ "1": "brown", "2": "red", "5": "gold", "10": "silver" } as Record<string, string>)[p.tolerance];
      const exact = Math.abs(sig * 10 ** exp - v) < v * 1e-9;
      return {
        answer: [...cols, tc].join(" "),
        bands: [...cols, tc].join(" "),
        valueShown: ohmText(sig * 10 ** exp),
        exactMatch: exact ? "yes" : `no, nearest to ${pyG(v)} Ω`,
        tolerancePercent: p.tolerance,
      };
    }
    const code = String(p.smd).trim().toUpperCase().replace(/ /g, "");
    if (!code) throw xErr("EMPTY_INPUT", "Please type an SMD code such as 103.");
    let val: number;
    let kind: string;
    const mRkm = /^(\d*)([RKM])(\d*)$/.exec(code);
    if (mRkm && (mRkm[1] || mRkm[3])) {
      const mult = ({ R: 1, K: 1e3, M: 1e6 } as Record<string, number>)[mRkm[2]];
      val = Number(`${mRkm[1] || "0"}.${mRkm[3] || "0"}`) * mult;
      kind = "R/K/M notation";
    } else if (/^\d{2}[A-Z]$/.test(code)) {
      const n = Number(code.slice(0, 2));
      const ch = code[2];
      if (n < 1 || n > 96 || !(ch in E96_MUL)) {
        throw xErr("INVALID_SMD", "EIA-96 codes are 01 to 96 followed by a multiplier letter (Z, Y, X, A, B, C, D, E, F).");
      }
      val = E96[n - 1] * E96_MUL[ch];
      kind = "EIA-96 (1% precision)";
    } else if (/^\d{3,4}$/.test(code)) {
      val = Number(code.slice(0, -1)) * 10 ** Number(code.slice(-1));
      kind = code.length === 3 ? "3 digits (E24)" : "4 digits (precision)";
    } else {
      throw xErr("INVALID_SMD", "Use a code like 103, 1002, 4R7, R47 or 01C.");
    }
    return {
      answer: ohmText(val),
      ohms: pyG(val, 8),
      readable: ohmText(val),
      codeType: kind,
    };
  },

  "voltage-divider-led-resistor-calculator": (p) => {
    const vin = p.vin;
    if (p.mode === "led") {
      if (vin <= p.vf) throw xErr("VOLTAGE_TOO_LOW", "The supply voltage must be higher than the LED forward voltage.");
      const i = p.ma / 1000;
      const r = (vin - p.vf) / i;
      const e12 = nearestStd(r, E12, true);
      const e24 = nearestStd(r, E24, true);
      const iReal = (vin - p.vf) / e24;
      const diss2 = i * i * e24 * 2;
      return {
        answer: `${pyG(r)} Ω; use ${pyG(e24)} Ω (E24)`,
        exactResistorOhm: pyG(r),
        nearestE12AtOrAboveOhm: pyG(e12),
        nearestE24AtOrAboveOhm: pyG(e24),
        resistorPowerW: pyG(i * i * r),
        suggestedWattage: diss2 <= 0.125 ? "1/8 W" : diss2 <= 0.25 ? "1/4 W" : "1/2 W or more (twice the dissipation)",
        ledCurrentWithE24mA: fN(iReal * 1000, 2),
        ledPowerW: pyG(i * p.vf),
        supplyPowerW: pyG(i * vin),
      };
    }
    const out = (vin * p.r2) / (p.r1 + p.r2);
    const cur = vin / (p.r1 + p.r2);
    const d: Record<string, unknown> = {
      answer: `Vout = ${pyG(out)} V`,
      voutV: pyG(out),
      dividerCurrentMa: pyG(cur * 1000),
      r1PowerMw: pyG(cur ** 2 * p.r1 * 1000),
      r2PowerMw: pyG(cur ** 2 * p.r2 * 1000),
      ratio: pyG(out / vin),
    };
    if (p.target) {
      if (p.target >= vin) throw xErr("VOLTAGE_TOO_HIGH", "The target output must be below the input voltage.");
      const r2 = (p.r1 * p.target) / (vin - p.target);
      const n24 = nearestStd(r2, E24);
      d.r2NeededForTargetOhm = pyG(r2);
      d.nearestE24R2Ohm = pyG(n24);
      d.voutWithNearestE24V = pyG((vin * n24) / (p.r1 + n24));
    }
    return d;
  },

  "rc-rl-lc-filter-frequency-calculator": (p) => {
    const R = p.r;
    const C = p.c * 1e-6;
    const L = p.l * 1e-3;
    if (p.type === "rc") {
      const fc = 1 / (2 * Math.PI * R * C);
      const tau = R * C;
      return {
        answer: `Cutoff ${pyG(fc)} Hz, τ = ${pyG(tau * 1000)} ms`,
        cutoffHz: pyG(fc),
        timeConstantSeconds: pyG(tau),
        timeConstantMs: pyG(tau * 1000),
        angularCutoffRadS: pyG(2 * Math.PI * fc),
        riseTime10to90Ms: pyG(2.197 * tau * 1000),
        attenuationAtCutoffDb: "-3.01",
      };
    }
    if (p.type === "rl") {
      const fc = R / (2 * Math.PI * L);
      const tau = L / R;
      return {
        answer: `Cutoff ${pyG(fc)} Hz, τ = ${pyG(tau * 1000)} ms`,
        cutoffHz: pyG(fc),
        timeConstantSeconds: pyG(tau),
        timeConstantMs: pyG(tau * 1000),
        angularCutoffRadS: pyG(2 * Math.PI * fc),
        attenuationAtCutoffDb: "-3.01",
      };
    }
    const f0 = 1 / (2 * Math.PI * Math.sqrt(L * C));
    const q = Math.sqrt(L / C) / R;
    return {
      answer: `Resonant ${pyG(f0)} Hz, Q = ${pyG(q)}`,
      resonantHz: pyG(f0),
      qFactorSeries: pyG(q),
      bandwidthHz: pyG(f0 / q),
      characteristicImpedanceOhm: pyG(Math.sqrt(L / C)),
      reactanceAtResonanceOhm: pyG(2 * Math.PI * f0 * L),
    };
  },

  "wire-gauge-awg-voltage-drop-calculator": (p) => {
    let n = p.awg;
    if (p.area > 0) {
      let bestK = 0;
      let bestDiff = Infinity;
      for (let k = 0; k <= 40; k++) {
        const diff = Math.abs(awgArea(k) - p.area);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestK = k;
        }
      }
      n = bestK;
    }
    const a = awgArea(n);
    const rho = p.metal === "cu" ? 1.724e-8 : 2.82e-8;
    const rPerM = rho / (a * 1e-6);
    const k = p.system === "three" ? Math.sqrt(3) : 2.0;
    const drop = k * p.current * rPerM * p.length;
    const pct = (drop / p.volts) * 100;
    const d: Record<string, unknown> = {
      answer: `AWG ${n} = ${fN(a, 3)} mm², drop ${fN(drop, 2)} V (${fN(pct, 2)}%)`,
      awg: n,
      diameterMm: fN(awgMm(n), 4),
      areaMm2: fN(a, 4),
      resistanceOhmPerKm: fN(rPerM * 1000, 3),
      voltageDropV: fN(drop, 3),
      voltageDropPercent: fN(pct, 2),
      powerLossW: fN(p.current ** 2 * rPerM * p.length * (p.system === "three" ? 3 : 2), 2),
      dropAdvice: pct <= 3 ? "Within the common 3% limit." : "Above the common 3% limit. Use a thicker wire or a shorter run.",
    };
    if (n in AMP && p.metal === "cu") {
      d.typicalAmpacityA = AMP[n];
      d.ampacityNote = "Copper at 60 °C in conduit (NEC-style table). Check your local code.";
      d.currentWithinAmpacity = p.current <= AMP[n] ? "yes" : "NO: current is above the typical rating";
    } else {
      d.ampacityNote = "No standard ampacity listed for this gauge or metal. Check the cable maker's datasheet.";
    }
    return d;
  },

  "battery-runtime-solar-sizing-calculator": (p) => {
    const daily = p.wh / (p.eff / 100);
    const bankWh = (daily * p.autonomy) / (p.dod / 100);
    const ah = bankWh / p.volts;
    const pvW = daily / (p.sun * (1 - p.loss / 100));
    const panels = Math.ceil(pvW / p.panel - 1e-9);
    const d: Record<string, unknown> = {
      answer: `Battery ${pyG(bankWh)} Wh (${pyG(ah)} Ah at ${p.volts} V), solar ${pyG(pvW)} W (${panels} panels)`,
      dailyEnergyNeededWh: pyG(daily),
      batteryBankWh: pyG(bankWh),
      batteryBankAh: pyG(ah),
      solarArrayWatts: pyG(pvW),
      panelsNeeded: panels,
      installedSolarWatts: panels * p.panel,
      dailySolarYieldWh: pyG(panels * p.panel * p.sun * (1 - p.loss / 100)),
    };
    if (p.load_w > 0) {
      d.runtimeHoursAtLoad = pyG((bankWh * (p.dod / 100) * (p.eff / 100)) / p.load_w);
    }
    return d;
  },

  "capacitor-series-parallel-reactance-calculator": (p) => {
    const vals: number[] = [];
    for (const ln of String(p.values).replace(/,/g, "\n").split(/\r?\n/)) {
      const s = ln.trim();
      if (!s) continue;
      const v = Number(s);
      if (Number.isNaN(v) || !Number.isFinite(v)) throw xErr("INVALID_NUMBER", `'${s.slice(0, 20)}' is not a number.`);
      if (v <= 0) throw xErr("INVALID_NUMBER", "Every value must be above zero.");
      vals.push(v);
    }
    if (vals.length < 2) throw xErr("TOO_FEW_VALUES", "Give at least two values, one per line.");
    if (vals.length > 200) throw xErr("TOO_MANY_VALUES", "The limit is 200 values.");
    const cap = p.kind === "capacitor";
    const add = cap ? p.mode === "parallel" : p.mode === "series";
    const eq = add ? vals.reduce((a, b) => a + b, 0) : 1 / vals.reduce((a, v) => a + 1 / v, 0);
    const unit = ({ capacitor: "µF", resistor: "Ω", inductor: "mH" } as Record<string, string>)[p.kind];
    const d: Record<string, unknown> = {
      answer: `${pyG(eq)} ${unit}`,
      equivalent: pyG(eq),
      unit,
      count: vals.length,
    };
    const w = 2 * Math.PI * p.freq;
    if (cap) d.capacitiveReactanceOhm = pyG(1 / (w * eq * 1e-6));
    else if (p.kind === "inductor") d.inductiveReactanceOhm = pyG(w * eq * 1e-3);
    return d;
  },

  "decibel-rf-link-budget-calculator": (p) => {
    const fspl = 20 * Math.log10(p.km) + 20 * Math.log10(p.ghz * 1000) + 32.44;
    const rx = p.dbm + p.gt + p.gr - fspl - p.loss;
    const margin = rx - p.sens;
    const mw = 10 ** (p.dbm / 10);
    const lam = 299792458 / (p.ghz * 1e9);
    return {
      answer: `FSPL ${fN(fspl, 2)} dB, received ${fN(rx, 2)} dBm, margin ${fN(margin, 2)} dB`,
      transmitMilliwatts: pyG(mw),
      transmitWatts: pyG(mw / 1000),
      transmitDbw: fN(p.dbm - 30, 2),
      fsplDb: fN(fspl, 2),
      eirpDbm: fN(p.dbm + p.gt - p.loss, 2),
      receivedPowerDbm: fN(rx, 2),
      receivedPowerMilliwatts: pyG(10 ** (rx / 10)),
      linkMarginDb: fN(margin, 2),
      linkStatus:
        margin >= 10
          ? "OK"
          : margin >= 0
            ? "marginal (under 10 dB, little fade protection)"
            : "FAILS: below the receiver sensitivity",
      wavelengthM: pyG(lam),
      maxRangeAtZeroMarginKm: pyG(p.km * 10 ** (margin / 20)),
    };
  },

  "physics-kinematics-projectile-calculator": (p) => {
    if (p.mode === "projectile") {
      const v = p.speed;
      const th = (p.angle * Math.PI) / 180;
      const h0 = p.height;
      const gr = p.gravity;
      const vy = v * Math.sin(th);
      const vx = v * Math.cos(th);
      const t = (vy + Math.sqrt(vy * vy + 2 * gr * h0)) / gr;
      return {
        answer: `Range ${pyG(vx * t)} m, peak ${pyG(h0 + (vy * vy) / (2 * gr))} m, flight ${pyG(t)} s`,
        rangeM: pyG(vx * t),
        maxHeightM: pyG(h0 + (vy * vy) / (2 * gr)),
        flightTimeS: pyG(t),
        timeToPeakS: pyG(vy / gr),
        horizontalSpeed: pyG(vx),
        verticalSpeedAtLaunch: pyG(vy),
        impactSpeed: pyG(Math.hypot(vx, vy - gr * t)),
        impactAngleDeg: pyG(Math.abs((Math.atan2(vy - gr * t, vx) * 180) / Math.PI)),
      };
    }
    const k: Record<string, number | null> = {};
    for (const n of ["s", "u", "v", "a", "t"]) k[n] = optNum(p, n, n);
    const given = new Set(Object.entries(k).filter(([, x]) => x !== null).map(([n]) => n));
    if (given.size !== 3) {
      throw xErr("NEED_THREE_VALUES", `Fill in exactly three of s, u, v, a and t. You gave ${given.size}.`);
    }
    let s = k.s!;
    let u = k.u!;
    let v = k.v!;
    let a = k.a!;
    let t = k.t!;
    const has = (x: string, y: string, z: string) => given.has(x) && given.has(y) && given.has(z);
    if (has("u", "a", "t")) {
      v = u + a * t;
      s = u * t + (a * t * t) / 2;
    } else if (has("u", "v", "t")) {
      if (t === 0) throw xErr("NO_SOLUTION", "These values lead to a division by zero (for example time or acceleration of 0). Check them.");
      a = (v - u) / t;
      s = ((u + v) * t) / 2;
    } else if (has("u", "v", "a")) {
      if (a === 0) throw xErr("NO_SOLUTION", "These values lead to a division by zero (for example time or acceleration of 0). Check them.");
      t = (v - u) / a;
      s = (v * v - u * u) / (2 * a);
    } else if (has("u", "s", "t")) {
      if (t === 0) throw xErr("NO_SOLUTION", "These values lead to a division by zero (for example time or acceleration of 0). Check them.");
      a = (2 * (s - u * t)) / (t * t);
      v = u + a * t;
    } else if (has("u", "s", "a")) {
      const disc = u * u + 2 * a * s;
      if (disc < 0) throw xErr("NO_SOLUTION", "These values cannot happen together (the speed would be imaginary).");
      v = Math.sqrt(disc);
      if (a === 0) throw xErr("NO_SOLUTION", "These values lead to a division by zero (for example time or acceleration of 0). Check them.");
      t = (v - u) / a;
    } else if (has("u", "v", "s")) {
      if (s === 0 || u + v === 0) throw xErr("NO_SOLUTION", "These values lead to a division by zero (for example time or acceleration of 0). Check them.");
      a = (v * v - u * u) / (2 * s);
      t = (2 * s) / (u + v);
    } else if (has("v", "a", "t")) {
      u = v - a * t;
      s = v * t - (a * t * t) / 2;
    } else if (has("v", "s", "t")) {
      if (t === 0) throw xErr("NO_SOLUTION", "These values lead to a division by zero (for example time or acceleration of 0). Check them.");
      u = (2 * s) / t - v;
      a = (v - u) / t;
    } else if (has("v", "s", "a")) {
      const disc = v * v - 2 * a * s;
      if (disc < 0) throw xErr("NO_SOLUTION", "These values cannot happen together (the start speed would be imaginary).");
      u = Math.sqrt(disc);
      if (a === 0) throw xErr("NO_SOLUTION", "These values lead to a division by zero (for example time or acceleration of 0). Check them.");
      t = (v - u) / a;
    } else {
      if (t === 0) throw xErr("NO_SOLUTION", "These values lead to a division by zero (for example time or acceleration of 0). Check them.");
      u = (s - (a * t * t) / 2) / t;
      v = u + a * t;
    }
    const solvedFor = ["s", "u", "v", "a", "t"].filter((n) => !given.has(n)).sort().join(", ");
    return {
      answer: `s = ${pyG(s)} m, u = ${pyG(u)} m/s, v = ${pyG(v)} m/s, a = ${pyG(a)} m/s², t = ${pyG(t)} s`,
      distanceM: pyG(s),
      startSpeed: pyG(u),
      endSpeed: pyG(v),
      acceleration: pyG(a),
      timeS: pyG(t),
      solvedFor,
    };
  },

  "ideal-gas-law-calculator": (p) => {
    const P = optNum(p, "pressure", "Pressure");
    const V = optNum(p, "volume", "Volume");
    let n = optNum(p, "moles", "Amount");
    const T = optNum(p, "temp", "Temperature");
    const missing = [P, V, n, T].filter((x) => x === null).length;
    if (missing !== 1) {
      throw xErr("LEAVE_ONE_EMPTY", "Leave exactly one of pressure, volume, amount and temperature empty so it can be solved.");
    }
    let Pp = P !== null ? P * P_MAP[p.p_unit] : null;
    let Vv = V !== null ? V * V_MAP[p.v_unit] : null;
    let Tk = T !== null ? toKelvin(T, p.t_unit) : null;
    for (const [nm, x] of [["Pressure", Pp], ["Volume", Vv], ["Amount", n], ["Temperature (in kelvin)", Tk]] as const) {
      if (x !== null && x <= 0) throw xErr("INVALID_NUMBER", `${nm} must be above zero.`);
    }
    let res: [string, string];
    if (Pp === null) {
      Pp = (n! * R_GAS * Tk!) / Vv!;
      res = [`${pyG(Pp / P_MAP[p.p_unit])} ${p.p_unit}`, "pressure"];
    } else if (Vv === null) {
      Vv = (n! * R_GAS * Tk!) / Pp;
      res = [`${pyG(Vv / V_MAP[p.v_unit])} ${p.v_unit}`, "volume"];
    } else if (n === null) {
      n = (Pp * Vv) / (R_GAS * Tk!);
      res = [`${pyG(n)} mol`, "moles"];
    } else {
      Tk = (Pp * Vv) / (n * R_GAS);
      res = [`${pyG(Tk)} K (${pyG(Tk - 273.15)} °C)`, "temperature"];
    }
    return {
      answer: res[0],
      solvedFor: res[1],
      pressurePa: pyG(Pp!),
      pressureAtm: pyG(Pp! / 101325),
      volumeL: pyG(Vv! * 1000),
      volumeM3: pyG(Vv!),
      moles: pyG(n!),
      temperatureK: pyG(Tk!),
      temperatureC: pyG(Tk! - 273.15),
      gasConstantUsed: "8.314462618 J/(mol·K)",
    };
  },

  "molar-mass-formula-parser": (p) => {
    const comp = parseFormula(p.formula);
    const mm = Object.entries(comp).reduce((a, [e, n]) => a + EL[e] * n, 0);
    const rows = Object.entries(comp)
      .sort(([a], [b]) => {
        const ka = `${a !== "C" ? 1 : 0}_${a !== "H" ? 1 : 0}_${a}`;
        const kb = `${b !== "C" ? 1 : 0}_${b !== "H" ? 1 : 0}_${b}`;
        return ka < kb ? -1 : ka > kb ? 1 : 0;
      })
      .map(([e, n]) => ({
        element: e,
        atoms: n,
        "atomic mass": fN(EL[e], 4),
        "mass in formula": fN(EL[e] * n, 4),
        "percent by mass": fN(((EL[e] * n) / mm) * 100, 2),
      }));
    const totalAtoms = Object.values(comp).reduce((a, b) => a + b, 0);
    const d: Record<string, unknown> = {
      answer: `${fN(mm, 3)} g/mol`,
      molarMassGramsPerMol: fN(mm, 4),
      elements: Object.keys(comp).length,
      totalAtoms,
    };
    if (p.grams > 0) {
      d.molesFromGrams = pyG(p.grams / mm);
      d.moleculesFromGrams = pyG((p.grams / mm) * NA);
    }
    d.composition = rows;
    return d;
  },

  "chemistry-molarity-dilution-calculator": (p) => {
    const mw = () => {
      const raw = String(p.mw).trim();
      if (!raw) throw xErr("EMPTY_INPUT", "Please enter the molar mass or a formula.");
      const v = Number(raw);
      if (!Number.isNaN(v) && Number.isFinite(v)) {
        if (v <= 0) throw xErr("INVALID_NUMBER", "The molar mass must be above zero.");
        return v;
      }
      return formulaMass(raw);
    };
    if (p.mode === "molarity") {
      const m = optNum(p, "mass", "Mass");
      const V = optNum(p, "volume", "Volume");
      if (m === null || V === null || V <= 0 || m < 0) throw xErr("MISSING_OPTION", "Enter the mass and a volume above zero.");
      const w = mw();
      const mol = m / w;
      return {
        answer: `${pyG(mol / V)} mol/L`,
        molarityMolPerL: pyG(mol / V),
        moles: pyG(mol),
        molarMassUsed: pyG(w),
        millimolar: pyG((mol / V) * 1000),
        gramsPerLitre: pyG(m / V),
      };
    }
    if (p.mode === "mass") {
      const M = optNum(p, "molarity", "Molarity");
      const V = optNum(p, "volume", "Volume");
      if (M === null || V === null || M < 0 || V <= 0) throw xErr("MISSING_OPTION", "Enter the molarity and a volume above zero.");
      const w = mw();
      return {
        answer: `${pyG(M * V * w)} g`,
        gramsNeeded: pyG(M * V * w),
        moles: pyG(M * V),
        molarMassUsed: pyG(w),
      };
    }
    const k: Record<string, number | null> = {};
    for (const n of ["c1", "v1", "c2", "v2"]) k[n] = optNum(p, n, n.toUpperCase());
    const miss = Object.entries(k).filter(([, x]) => x === null).map(([n]) => n);
    if (miss.length !== 1) throw xErr("LEAVE_ONE_EMPTY", "Leave exactly one of C1, V1, C2 and V2 empty so it can be solved.");
    if (Object.values(k).some((x) => x !== null && x <= 0)) throw xErr("INVALID_NUMBER", "All values must be above zero.");
    let c1 = k.c1!;
    let v1 = k.v1!;
    let c2 = k.c2!;
    let v2 = k.v2!;
    if (miss[0] === "c1") c1 = (c2 * v2) / v1;
    else if (miss[0] === "v1") v1 = (c2 * v2) / c1;
    else if (miss[0] === "c2") c2 = (c1 * v1) / v2;
    else v2 = (c1 * v1) / c2;
    if (c2 > c1 * (1 + 1e-9)) throw xErr("NOT_A_DILUTION", "The final concentration cannot be higher than the stock concentration.");
    const solvedMap: Record<string, number> = { c1, v1, c2, v2 };
    return {
      answer: `${miss[0].toUpperCase()} = ${pyG(solvedMap[miss[0]])}`,
      c1: pyG(c1),
      v1: pyG(v1),
      c2: pyG(c2),
      v2: pyG(v2),
      solventToAdd: pyG(v2 - v1),
      dilutionFactor: pyG(c1 / c2),
    };
  },

  "ph-poh-buffer-henderson-calculator": (p) => {
    const KW = 1e-14;
    const mode = p.mode;
    if (mode === "buffer") {
      const pka = optNum(p, "pka", "pKa");
      const a = optNum(p, "base_conc", "[A-]");
      const ha = optNum(p, "acid_conc", "[HA]");
      if (pka === null || a === null || ha === null || a <= 0 || ha <= 0) {
        throw xErr("MISSING_OPTION", "Enter pKa and both concentrations above zero.");
      }
      const ph = pka + Math.log10(a / ha);
      const ratioNote =
        a / ha >= 0.1 && a / ha <= 10
          ? "Best buffering is within 1 pH unit of the pKa (ratio 0.1 to 10)."
          : "The ratio is outside 0.1 to 10, so the buffer is weak.";
      return {
        answer: `pH = ${fN(ph, 3)}`,
        pH: fN(ph, 3),
        pOH: fN(14 - ph, 3),
        ratioBaseToAcid: pyG(a / ha),
        bufferNote: ratioNote,
      };
    }
    const v = optNum(p, "value", "Value");
    if (v === null) throw xErr("EMPTY_INPUT", "Please enter a value.");
    let h: number;
    if (mode === "ph") h = 10 ** -v;
    else if (mode === "poh") h = KW / 10 ** -v;
    else if (mode === "h") {
      if (v <= 0) throw xErr("INVALID_NUMBER", "A concentration must be above zero.");
      h = v;
    } else if (mode === "oh") {
      if (v <= 0) throw xErr("INVALID_NUMBER", "A concentration must be above zero.");
      h = KW / v;
    } else if (mode === "acid") {
      if (v <= 0) throw xErr("INVALID_NUMBER", "A concentration must be above zero.");
      h = (v + Math.sqrt(v * v + 4 * KW)) / 2;
    } else {
      if (v <= 0) throw xErr("INVALID_NUMBER", "A concentration must be above zero.");
      h = KW / ((v + Math.sqrt(v * v + 4 * KW)) / 2);
    }
    const ph = -Math.log10(h);
    if (ph < -2 || ph > 16) throw xErr("OUT_OF_RANGE", "That gives a pH outside the practical range of -2 to 16.");
    return {
      answer: `pH ${fN(ph, 3)}`,
      pH: fN(ph, 3),
      pOH: fN(14 - ph, 3),
      hydrogenIonMolPerL: pyG(h),
      hydroxideIonMolPerL: pyG(KW / h),
      nature: ph < 6.9995 ? "acidic" : ph > 7.0005 ? "basic" : "neutral",
      assumption: "25 °C, Kw = 1e-14, strong acids and bases fully dissociate",
    };
  },

  "radioactive-half-life-decay-calculator": (p) => {
    const lam = Math.log(2) / (p.half * T_UNIT[p.unit]);
    const frac = 0.5 ** (p.t / p.half);
    const d: Record<string, unknown> = {
      answer: `${pyG(p.n0 * frac)} left (${pyGenG(frac * 100, 4)}%)`,
      remaining: pyG(p.n0 * frac),
      remainingPercent: pyGenG(frac * 100, 6),
      decayed: pyG(p.n0 * (1 - frac)),
      halfLivesElapsed: pyG(p.t / p.half),
      decayConstantPerSecond: pyG(lam),
      decayConstantPerUnit: pyG(lam * T_UNIT[p.unit]),
      meanLifeInUnit: pyG(p.half / Math.log(2)),
    };
    if (p.target > 0) d.timeToReachTarget = `${pyG(p.half * Math.log2(100 / p.target))} ${p.unit}`;
    if (p.molar > 0) {
      const atoms = (p.n0 / p.molar) * NA;
      const act = lam * atoms;
      d.initialAtoms = pyG(atoms);
      d.initialActivityBq = pyG(act);
      d.initialActivityCi = pyG(act / 3.7e10);
      d.activityNowBq = pyG(act * frac);
    }
    return d;
  },

  "gear-ratio-pulley-rpm-torque-calculator": (p) => {
    const ratio = p.driven / p.driver;
    const outRpm = p.rpm / ratio;
    const outT = (p.torque * ratio * p.eff) / 100;
    const d: Record<string, unknown> = {
      answer: `Ratio ${pyG(ratio)}:1, output ${pyG(outRpm)} RPM, ${pyG(outT)} N·m`,
      gearRatio: pyG(ratio),
      speedRatio: `1:${pyG(ratio)}`,
      outputRpm: pyG(outRpm),
      outputTorqueNm: pyG(outT),
      inputPowerKw: pyG((p.torque * p.rpm * 2 * Math.PI) / 60 / 1000),
      outputPowerKw: pyG((outT * outRpm * 2 * Math.PI) / 60 / 1000),
      type: ratio > 1 ? "speed reduction (more torque)" : ratio < 1 ? "speed increase (less torque)" : "1:1",
    };
    if (p.center > 0) {
      const D1 = p.driver;
      const D2 = p.driven;
      const C = p.center;
      if (C <= Math.abs(D1 - D2) / 2) {
        throw xErr("CENTRE_TOO_SMALL", "The centre distance must be larger than half the difference of the diameters.");
      }
      d.openBeltLength = pyG(2 * C + (Math.PI * (D1 + D2)) / 2 + (D1 - D2) ** 2 / (4 * C));
      d.wrapAngleSmallPulleyDeg = pyG(180 - 2 * ((Math.asin(Math.abs(D2 - D1) / (2 * C)) * 180) / Math.PI));
    }
    return d;
  },

  "fluid-reynolds-pipe-flow-calculator": (p) => {
    const [nm, rhoBase, muBase] = FLUIDS[p.fluid];
    const rho = p.fluid === "custom" ? p.density : rhoBase;
    const mu = p.fluid === "custom" ? p.viscosity : muBase;
    const D = p.diameter / 1000;
    const re_ = (rho * p.velocity * D) / mu;
    const regime = re_ < 2300 ? "laminar" : re_ <= 4000 ? "transitional" : "turbulent";
    const q = (p.velocity * Math.PI * D * D) / 4;
    const d: Record<string, unknown> = {
      answer: `Re = ${rPy(re_, 0).toLocaleString("en-US")}: ${regime}`,
      reynoldsNumber: fN(re_, 1),
      regime,
      fluid: nm,
      densityKgM3: pyG(rho),
      dynamicViscosityPaS: pyG(mu),
      kinematicViscosityM2S: pyG(mu / rho),
      flowRateM3S: pyG(q),
      flowRateLitresPerMin: pyG(q * 60000),
      flowRateM3H: pyG(q * 3600),
    };
    if (re_ > 0) {
      const f = re_ < 2300 ? 64 / re_ : re_ < 1e5 ? 0.316 * re_ ** -0.25 : 0.0032 + 0.221 * re_ ** -0.237;
      d.darcyFrictionFactor = pyG(f);
      d.frictionFactorMethod =
        re_ < 2300 ? "64/Re (laminar)" : re_ < 1e5 ? "Blasius (smooth pipe)" : "Nikuradse smooth-pipe fit";
      if (p.length > 0) {
        const dp = ((f * p.length) / D) * ((rho * p.velocity ** 2) / 2);
        d.pressureDropPa = pyG(dp);
        d.pressureDropKpa = pyG(dp / 1000);
        d.headLossM = pyG(dp / (rho * G0));
      }
    }
    if (regime === "transitional") d.note = "Between 2,300 and 4,000 the flow is unstable and results are uncertain.";
    return d;
  },

  "transformer-turns-ratio-calculator": (p) => {
    const a = p.vp / p.vs;
    const ns = p.np / a;
    const va = p.load_kind === "va" ? p.load : p.load * p.vs;
    const isec = va / p.vs;
    const pin = va / (p.efficiency / 100);
    const ip = pin / p.vp;
    const voltsPerTurn = p.vp / p.np;
    const ac = (p.vp / (4.44 * p.frequency * p.flux * p.np)) * 1e4;
    return {
      answer: `Turns ratio ${fN(a, 3)}:1, secondary ${fN(ns, 1)} turns, ${fN(isec, 2)} A out, ${fN(ip, 3)} A in`,
      turnsRatio: pyG(a),
      type: a > 1 ? "step-down" : a < 1 ? "step-up" : "isolation (1:1)",
      secondaryTurns: pyG(ns),
      secondaryTurnsRounded: rPy(ns),
      voltsPerTurn: pyG(voltsPerTurn),
      secondaryCurrentA: pyG(isec),
      primaryCurrentA: pyG(ip),
      outputVA: pyG(va),
      inputVA: pyG(pin),
      lossesW: pyG(pin - va),
      impedanceRatio: pyG(a * a),
      coreAreaNeededCm2: pyG(ac),
      note: "Transformer equation: V = 4.44 x f x N x B x A. Real designs add margin for losses and regulation.",
    };
  },

  "three-phase-power-factor-correction-calculator": (p) => {
    if (p.pf_target <= p.pf_now) {
      throw xErr("INVALID_TARGET", "The target power factor must be higher than the present one.");
    }
    const P = p.kw;
    const q1 = P * Math.tan(Math.acos(p.pf_now));
    const q2 = P * Math.tan(Math.acos(p.pf_target));
    const qc = q1 - q2;
    const w = 2 * Math.PI * p.frequency;
    const V = p.voltage;
    const cDelta = ((qc * 1000) / (3 * w * V * V)) * 1e6;
    const cStar = ((qc * 1000) / (w * V * V)) * 1e6;
    const i1 = (P * 1000) / (Math.sqrt(3) * V * p.pf_now);
    const i2 = (P * 1000) / (Math.sqrt(3) * V * p.pf_target);
    return {
      answer: `Install ${fN(qc, 2)} kvar; line current falls from ${fN(i1, 1)} A to ${fN(i2, 1)} A`,
      capacitorBankKvar: pyG(qc),
      capacitorPerPhaseDeltaMicroF: pyG(cDelta),
      capacitorPerPhaseStarMicroF: pyG(cStar),
      apparentPowerBeforeKva: pyG(P / p.pf_now),
      apparentPowerAfterKva: pyG(P / p.pf_target),
      kvaFreed: pyG(P / p.pf_now - P / p.pf_target),
      reactivePowerBeforeKvar: pyG(q1),
      reactivePowerAfterKvar: pyG(q2),
      lineCurrentBeforeA: pyG(i1),
      lineCurrentAfterA: pyG(i2),
      currentReductionPercent: fN((1 - i2 / i1) * 100, 1),
      copperLossReductionPercent: fN((1 - (i2 / i1) ** 2) * 100, 1),
      tip: "Check for harmonics before adding capacitors; a detuned reactor may be needed.",
    };
  },

  "torque-horsepower-rpm-calculator": (p) => {
    const pk = ({ kw: 1.0, hp: 0.7456998716, ps: 0.73549875 } as Record<string, number>)[p.power_unit];
    const tk = ({ nm: 1.0, lbft: 1.3558179483 } as Record<string, number>)[p.torque_unit];
    let kw: number;
    let tq: number;
    let rpm: number;
    if (p.solve === "power") {
      tq = p.torque * tk;
      rpm = p.rpm;
      kw = (tq * rpm * 2 * Math.PI) / 60 / 1000;
    } else if (p.solve === "torque") {
      kw = p.power * pk;
      rpm = p.rpm;
      tq = (kw * 1000 * 60) / (2 * Math.PI * rpm);
    } else {
      kw = p.power * pk;
      tq = p.torque * tk;
      rpm = (kw * 1000 * 60) / (2 * Math.PI * tq);
    }
    return {
      answer: `${pyG(kw)} kW = ${pyG(kw / 0.7456998716)} hp at ${pyG(rpm)} rpm with ${pyG(tq)} N·m`,
      powerKw: pyG(kw),
      powerHp: pyG(kw / 0.7456998716),
      powerPs: pyG(kw / 0.73549875),
      powerWatts: pyG(kw * 1000),
      torqueNm: pyG(tq),
      torqueLbFt: pyG(tq / 1.3558179483),
      speedRpm: pyG(rpm),
      angularSpeedRadS: pyG((rpm * 2 * Math.PI) / 60),
      checkFormula: "hp = lb·ft x rpm / 5252; kW = N·m x rpm / 9549.3",
      solved: p.solve,
    };
  },

  "stoichiometry-limiting-reactant-calculator": (p) => {
    const eq = String(p.equation).replace(/→|=>/g, "->");
    if (!eq.includes("->")) throw xErr("INVALID_EQUATION", "Write the reaction with an arrow, like 2H2 + O2 -> 2H2O.");
    const [lhs, rhs] = eq.split("->", 2);
    const side = (s: string): [number, string][] => {
      const out: [number, string][] = [];
      for (const rawT of s.split("+")) {
        const t = rawT.trim();
        if (!t) throw xErr("INVALID_EQUATION", "A '+' has nothing on one side of it.");
        const m = /^(\d+)?\s*(.+)$/.exec(t)!;
        out.push([Number(m[1] || "1"), m[2].trim()]);
      }
      return out;
    };
    const L = side(lhs);
    const R = side(rhs);
    const tl: Record<string, number> = {};
    const tr: Record<string, number> = {};
    for (const [tot, terms] of [[tl, L], [tr, R]] as const) {
      for (const [c, f] of terms) {
        for (const [el, n] of Object.entries(parseFormula(f))) {
          tot[el] = (tot[el] ?? 0) + c * n;
        }
      }
    }
    const allEls = Array.from(new Set([...Object.keys(tl), ...Object.keys(tr)])).sort();
    const diffs = allEls.filter((e) => (tl[e] ?? 0) !== (tr[e] ?? 0));
    if (diffs.length) {
      throw xErr("UNBALANCED", `The equation is not balanced: ${diffs.map((e) => `${e} ${tl[e] ?? 0} vs ${tr[e] ?? 0}`).join(", ")}.`);
    }
    const given: Record<string, number> = {};
    const amLines = linesOf(p.amounts, 20);
    for (let idx = 0; idx < amLines.length; idx++) {
      const i = idx + 1;
      const ln = amLines[idx];
      if (!ln.includes("=")) throw xErr("INVALID_LINE", `Line ${i} ('${ln.slice(0, 30)}') needs: formula = grams.`);
      const [f, v] = ln.split("=", 2);
      const val = Number(v.trim());
      if (v.trim() === "" || Number.isNaN(val) || !Number.isFinite(val)) {
        throw xErr("INVALID_NUMBER", `The grams on line ${i} must be a number.`);
      }
      if (val < 0) throw xErr("INVALID_NUMBER", `The grams on line ${i} cannot be negative.`);
      given[f.trim()] = val;
    }
    const missing = L.map(([, f]) => f).filter((f) => !(f in given));
    if (missing.length) throw xErr("MISSING_AMOUNT", `Give the grams of: ${missing.join(", ")}.`);
    const rows: Record<string, unknown>[] = [];
    let best: [number, string] | null = null;
    for (const [c, f] of L) {
      const mm = formulaMass(f);
      const mol = given[f] / mm;
      const ratio = mol / c;
      rows.push({
        reactant: f,
        coefficient: c,
        "molar mass": fN(mm, 3),
        grams: pyG(given[f]),
        moles: pyG(mol),
        "moles per coefficient": pyG(ratio),
      });
      if (best === null || ratio < best[0]) best = [ratio, f];
    }
    const extent = best![0];
    const left: Record<string, unknown>[] = [];
    for (const [c, f] of L) {
      const mm = formulaMass(f);
      const rem = given[f] - extent * c * mm;
      left.push({
        reactant: f,
        "used grams": pyG(extent * c * mm),
        "left over grams": pyG(Math.max(rem, 0.0)),
      });
    }
    const prods = R.map(([c, f]) => ({
      product: f,
      "molar mass": fN(formulaMass(f), 3),
      "moles formed": pyG(extent * c),
      "theoretical yield grams": pyG(extent * c * formulaMass(f)),
    }));
    const d: Record<string, unknown> = {
      answer: `Limiting reactant: ${best![1]}; ${prods.map((x) => `${x.product} ${x["theoretical yield grams"]} g`).join(", ")}`,
      limitingReactant: best![1],
      reactionExtentMol: pyG(extent),
      reactants: rows,
      usedAndLeftOver: left,
      products: prods,
    };
    if (p.actual > 0) {
      const pr = String(p.product).trim() || R[0][1];
      const t = prods.find((x) => x.product === pr);
      if (!t) throw xErr("UNKNOWN_PRODUCT", `'${pr}' is not a product in the equation.`);
      const coeff = R.find(([, f]) => f === pr)![0];
      const theo = extent * coeff * formulaMass(pr);
      d.percentYield = theo ? fN((p.actual / theo) * 100, 2) : "n/a";
    }
    return d;
  },
});
