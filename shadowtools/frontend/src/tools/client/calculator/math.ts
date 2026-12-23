/* Calculator Tools - maths (6), ported from shadowtools-worker/app/tools/calc_math.py. */
import { ClientToolError, choice, noFiles, optStr, type Options, type ReportData, type ReportEngine } from "../shared/report";
import { D, commas, dec, div, need, num, pct, plain, q2, money, type Dec } from "../shared/decimal";
import { Fraction, babs, bgcd, blcm } from "../shared/fraction";
import { isWhole, safeEval, show } from "./expression";
import { runtimeT } from "@/i18n/runtime";

// ------------------------------------------------------------------------------------------------- scientific
export const scientificCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const expr = optStr(o, "expression", null, 2000);
  if (expr === null) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.calc.expressionIsRequired"));
  const angle = choice(o, "angle", ["deg", "rad"] as const, "deg");
  const v = safeEval(expr, angle);
  return { expression: expr.trim(), angleUnit: angle === "deg" ? "degrees" : "radians", answer: show(v), isWholeNumber: isWhole(v) };
};

// ------------------------------------------------------------------------------------------------- percentage
export const percentageCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const mode = choice(o, "mode", ["percentOf", "whatPercent", "change", "increase", "decrease", "reverse"] as const, "percentOf");
  const a = need(dec(o, "valueA", { label: "the first number" }), "the first number");
  const b = need(dec(o, "valueB", { label: "the second number" }), "the second number");
  let r: Dec;
  let f: string;
  let unit = "";
  if (mode === "percentOf") {
    r = a.mul(b).div(100);
    f = `${plain(a)}% of ${plain(b)}`;
  } else if (mode === "whatPercent") {
    r = div(a, b, "the second number").mul(100);
    f = `${plain(a)} is what % of ${plain(b)}`;
    unit = "%";
  } else if (mode === "change") {
    r = div(b.sub(a), a.abs(), "the starting number").mul(100);
    f = `change from ${plain(a)} to ${plain(b)}`;
    unit = "%";
  } else if (mode === "increase") {
    r = b.mul(a.div(100).add(1));
    f = `${plain(b)} increased by ${plain(a)}%`;
  } else if (mode === "decrease") {
    r = b.mul(new D(1).sub(a.div(100)));
    f = `${plain(b)} decreased by ${plain(a)}%`;
  } else {
    r = div(a.mul(100), b, "the percentage");
    f = `${plain(a)} is ${plain(b)}% of what number`;
  }
  const out: ReportData = { question: f, answer: plain(r, 6) + unit, resultValue: num(r, 6) };
  if (mode === "increase" || mode === "decrease") out.difference = num(r.sub(b), 6);
  if (mode === "change") {
    out.direction = b.gt(a) ? "increase" : b.lt(a) ? "decrease" : "no change";
    out.difference = num(b.sub(a), 6);
  }
  return out;
};

// ------------------------------------------------------------------------------------------------- fractions
const FR = /^\s*([+-]?)(?:(\d{1,30})\s+(\d{1,30})\s*\/\s*(\d{1,30})|(\d{1,30})\s*\/\s*(\d{1,30})|(\d{1,30}(?:\.\d{1,30})?|\.\d{1,30}))\s*$/;

export function parseFraction(text: string, label: string): Fraction {
  const m = FR.exec(text ?? "");
  if (!m) throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.calc.mustLookLike34", { label }));
  const sign = m[1] === "-" ? -1n : 1n;
  if (m[2] !== undefined) {
    const den = BigInt(m[4]);
    if (den === 0n) throw new ClientToolError("DIVISION_BY_ZERO", runtimeT("engineErrors.calc.hasADenominatorOf0", { label }));
    return new Fraction(BigInt(m[2])).add(new Fraction(BigInt(m[3]), den)).mul(new Fraction(sign));
  }
  if (m[5] !== undefined) {
    const den = BigInt(m[6]);
    if (den === 0n) throw new ClientToolError("DIVISION_BY_ZERO", runtimeT("engineErrors.calc.hasADenominatorOf0", { label }));
    return new Fraction(sign * BigInt(m[5]), den);
  }
  return Fraction.parse(m[7]).mul(new Fraction(sign));
}

const fstr = (f: Fraction) => (f.den === 1n ? f.num.toString() : `${f.num}/${f.den}`);

function mixed(f: Fraction): string {
  const n = babs(f.num);
  const d = f.den;
  if (d === 1n || n < d) return fstr(f);
  const w = n / d;
  const r = n % d;
  const sign = f.isNeg() ? "-" : "";
  return r ? `${sign}${w} ${r}/${d}` : `${sign}${w}`;
}

/** (rounded decimal text, repeating notation such as 0.(3)) by long division. */
function decimalText(f: Fraction, maxDigits = 60): [string, string] {
  const n = babs(f.num);
  const d = f.den;
  const whole = n / d;
  let rem = n % d;
  const digits: string[] = [];
  const seen = new Map<bigint, number>();
  while (rem && !seen.has(rem) && digits.length < maxDigits) {
    seen.set(rem, digits.length);
    rem *= 10n;
    digits.push((rem / d).toString());
    rem %= d;
  }
  const sign = f.isNeg() ? "-" : "";
  if (!rem) {
    const txt = `${sign}${whole}` + (digits.length ? "." + digits.join("") : "");
    return [txt, txt];
  }
  if (seen.has(rem)) {
    const i = seen.get(rem)!;
    const rep = `${sign}${whole}.` + digits.slice(0, i).join("") + "(" + digits.slice(i).join("") + ")";
    return [`${sign}${whole}.` + [...digits, ...digits, ...digits].slice(0, 12).join(""), rep];
  }
  const txt = `${sign}${whole}.` + digits.slice(0, 12).join("");
  return [txt, txt + "…"];
}

function fracOut(f: Fraction): ReportData {
  const [decTxt, rep] = decimalText(f);
  return {
    result: fstr(f),
    asMixedNumber: mixed(f),
    asDecimal: decTxt,
    decimalPattern: rep,
    asPercent: plain(new D(f.num.toString()).div(f.den.toString()).mul(100), 6) + "%",
  };
}

/** Exact Fraction of a Decimal (like `Fraction(Decimal(...))`). */
const fracOfDec = (d: Dec) => Fraction.parse(d.toFixed());

export const fractionRatioCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const mode = choice(
    o,
    "mode",
    ["add", "subtract", "multiply", "divide", "simplify", "toDecimal", "fromDecimal", "ratioSimplify", "ratioSplit"] as const,
    "add",
  );
  if (mode === "ratioSimplify" || mode === "ratioSplit") {
    const raw = (optStr(o, "ratio", "", 200) ?? "").trim();
    if (!raw) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.calc.pleaseEnterARatioSuch"));
    const terms = raw.split(/\s*[:/,;]\s*|\s+/).filter(Boolean);
    if (terms.length < 2 || terms.length > 10) throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.calc.aRatioNeeds2To"));
    const fr = terms.map((t) => parseFraction(t, "Each ratio part"));
    if (fr.some((x) => x.isNeg())) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.ratioPartsCannotBeNegative"));
    const l = fr.reduce((acc, x) => blcm(acc, x.den), 1n);
    const ints = fr.map((x) => (x.num * l) / x.den);
    const g = ints.reduce((acc, x) => bgcd(acc, x), 0n) || 1n;
    const simple = ints.map((i) => i / g);
    const out: ReportData = { ratio: simple.join(":"), divisor: Number(g), parts: simple.length };
    if (mode === "ratioSplit") {
      const total = need(dec(o, "total", { label: "the total to split", nonneg: true }), "the total to split");
      const s = simple.reduce((a, b) => a + b, 0n);
      if (s === 0n) throw new ClientToolError("DIVISION_BY_ZERO", runtimeT("engineErrors.calc.theRatioPartsAddUp"));
      const sd = new D(s.toString());
      out.total = money(total);
      out.shares = simple.map((p, i) => ({
        part: i + 1,
        ratio: Number(p),
        share: money(q2(total.mul(p.toString()).div(sd))),
        percent: pct(new D(p.toString()).div(sd).mul(100)),
      }));
    }
    return out;
  }
  if (mode === "fromDecimal") {
    const d = need(dec(o, "decimal", { label: "the decimal" }), "the decimal");
    return { input: plain(d, 12), ...fracOut(fracOfDec(d)) };
  }
  const aText = optStr(o, "fractionA", "", 80) ?? "";
  if (!aText.trim()) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.calc.pleaseEnterTheFirstFraction"));
  const a = parseFraction(aText, "The first fraction");
  if (mode === "simplify" || mode === "toDecimal") return { input: aText.trim(), ...fracOut(a) };
  const bText = optStr(o, "fractionB", "", 80) ?? "";
  if (!bText.trim()) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.calc.pleaseEnterTheSecondFraction"));
  const b = parseFraction(bText, "The second fraction");
  let r: Fraction;
  let sym: string;
  if (mode === "add") [r, sym] = [a.add(b), "+"];
  else if (mode === "subtract") [r, sym] = [a.sub(b), "-"];
  else if (mode === "multiply") [r, sym] = [a.mul(b), "×"];
  else {
    if (b.isZero()) throw new ClientToolError("DIVISION_BY_ZERO", runtimeT("engineErrors.calc.youCannotDivideBy0"));
    [r, sym] = [a.div(b), "÷"];
  }
  return { calculation: `${fstr(a)} ${sym} ${fstr(b)}`, ...fracOut(r) };
};

// ------------------------------------------------------------------------------------------------- statistics
const MAX_NUMBERS = 10_000;

export function numbersIn(o: Options, name: string, label: string, minimum = 1, maximum = MAX_NUMBERS): Dec[] {
  const raw = optStr(o, name, "", 400_000) ?? "";
  const toks = raw
    .trim()
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (toks.length < minimum) {
    throw new ClientToolError(
      "MISSING_OPTION",
      minimum > 1
        ? runtimeT("engineErrors.calc.pleaseEnterAtLeast", { label, minimum })
        : runtimeT("engineErrors.calc.pleaseEnterLabel", { label }),
    );
  }
  if (toks.length > maximum) {
    throw new ClientToolError(
      "INVALID_RANGE",
      runtimeT("engineErrors.calc.pleaseEnterAtMostNumbers", { maximum: commas(maximum), toks: commas(toks.length) }),
    );
  }
  return toks.map((t) => dec({ x: t }, "x", { label: `'${t.slice(0, 20)}'`, required: true }) as Dec);
}

function quantile(s: Dec[], p: Dec): Dec {
  if (s.length === 1) return s[0];
  const pos = p.mul(s.length - 1);
  const lo = pos.floor().toNumber();
  const frac = pos.sub(lo);
  return lo + 1 >= s.length ? s[lo] : s[lo].add(s[lo + 1].sub(s[lo]).mul(frac));
}

export const averageStatisticsCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const xs = numbersIn(o, "numbers", "your numbers");
  const n = xs.length;
  const s = [...xs].sort((a, b) => a.cmp(b));
  const total = xs.reduce((acc, x) => acc.add(x), new D(0));
  const mean = total.div(n);
  const med = quantile(s, new D("0.5"));
  const ss = xs.reduce((acc, x) => acc.add(x.sub(mean).pow(2)), new D(0));
  const pvar = ss.div(n);
  const svar = n > 1 ? ss.div(n - 1) : null;
  const counts = new Map<string, { v: Dec; c: number }>();
  for (const x of xs) {
    const k = x.toString();
    const e = counts.get(k);
    if (e) e.c += 1;
    else counts.set(k, { v: x, c: 1 });
  }
  const entries = [...counts.values()];
  const top = Math.max(...entries.map((e) => e.c));
  const modes =
    top > 1
      ? entries
          .filter((e) => e.c === top)
          .map((e) => e.v)
          .sort((a, b) => a.cmp(b))
      : [];
  const q1 = quantile(s, new D("0.25"));
  const q3 = quantile(s, new D("0.75"));
  const allPos = xs.every((x) => x.gt(0));
  const raw: ReportData = {
    count: n,
    sum: num(total, 8),
    mean: num(mean, 8),
    median: num(med, 8),
    mode: modes.length
      ? modes
          .slice(0, 20)
          .map((m) => plain(m))
          .join(", ")
      : "none (every value is different)",
    min: num(s[0]),
    max: num(s[n - 1]),
    range: num(s[n - 1].sub(s[0]), 8),
    populationVariance: num(pvar, 8),
    populationStdDev: num(pvar.sqrt(), 8),
    sampleVariance: svar ? num(svar, 8) : null,
    sampleStdDev: svar ? num(svar.sqrt(), 8) : null,
    q1: num(q1, 8),
    q3: num(q3, 8),
    iqr: num(q3.sub(q1), 8),
    geometricMean: allPos
      ? num(
          xs
            .reduce((acc, x) => acc.add(x.ln()), new D(0))
            .div(n)
            .exp(),
          8,
        )
      : null,
    harmonicMean: allPos ? num(new D(n).div(xs.reduce((acc, x) => acc.add(new D(1).div(x)), new D(0))), 8) : null,
  };
  const out: ReportData = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== null));
  const freq = [...entries].sort((a, b) => b.c - a.c || a.v.cmp(b.v)).slice(0, 20);
  out.frequency = freq.map((e) => ({ value: plain(e.v), times: e.c, percent: pct(new D(e.c).mul(100).div(n)) }));
  return out;
};

// ------------------------------------------------------------------------------------------------- primes
const MAX_PRIME_N = 10n ** 18n;
const SMALL = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];

function modPow(b: bigint, e: bigint, m: bigint): bigint {
  let r = 1n;
  b %= m;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return r;
}

export function isPrime(n: bigint): boolean {
  if (n < 2n) return false;
  for (const p of SMALL) if (n % p === 0n) return n === p;
  let d = n - 1n;
  let r = 0;
  while (d % 2n === 0n) {
    d /= 2n;
    r += 1;
  }
  outer: for (const a of SMALL) {
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    for (let i = 0; i < r - 1; i++) {
      x = (x * x) % n;
      if (x === n - 1n) continue outer;
    }
    return false;
  }
  return true;
}

const tooHard = () => new ClientToolError("NUMBER_TOO_LARGE", runtimeT("engineErrors.calc.thisNumberIsTooHard"));

function rho(n: bigint, deadline: number): bigint {
  if (n % 2n === 0n) return 2n;
  let c = 1n;
  for (;;) {
    let x = 2n;
    let y = 2n;
    let d = 1n;
    let it = 0;
    while (d === 1n) {
      x = (x * x + c) % n;
      y = (y * y + c) % n;
      y = (y * y + c) % n;
      d = bgcd(x - y, n);
      it += 1;
      if (it % 2048 === 0 && performance.now() > deadline) throw tooHard();
    }
    if (d !== n) return d;
    c += 1n;
  }
}

/** Prime factorisation as an ordered map prime -> exponent. */
export function factorize(input: bigint): Map<bigint, number> {
  const deadline = performance.now() + 3000;
  const f = new Map<bigint, number>();
  const bump = (p: bigint) => f.set(p, (f.get(p) ?? 0) + 1);
  let n = input;
  for (const p of SMALL) {
    while (n % p === 0n) {
      bump(p);
      n /= p;
    }
  }
  let p = 41n;
  while (p < 20_000n && p * p <= n) {
    while (n % p === 0n) {
      bump(p);
      n /= p;
    }
    p += 2n;
  }
  const stack = n > 1n ? [n] : [];
  while (stack.length) {
    const m = stack.pop()!;
    if (m === 1n) continue;
    if (isPrime(m)) {
      bump(m);
      continue;
    }
    const d = rho(m, deadline);
    stack.push(d, m / d);
  }
  return new Map([...f.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}

/** A JSON number when it is exact in JavaScript, otherwise its exact digits as text. */
const jsonInt = (n: bigint): number | string =>
  n <= BigInt(Number.MAX_SAFE_INTEGER) && n >= -BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : n.toString();

function intIn(o: Options, name: string, label: string, hi: bigint = MAX_PRIME_N, lo: bigint = 1n): bigint {
  const d = need(dec(o, name, { label, integer: true, cap: "1e19" }), label);
  const n = BigInt(d.toFixed(0));
  const L = label.charAt(0).toUpperCase() + label.slice(1);
  if (n > hi) throw new ClientToolError("NUMBER_TOO_LARGE", runtimeT("engineErrors.calc.isTooLargeTheLimit", { L, hi: commas(hi) }));
  if (n < lo) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.mustBeOrMore", { L, lo: commas(lo) }));
  return n;
}

const powerText = (f: Map<bigint, number>) => [...f.entries()].map(([p, e]) => (e > 1 ? `${p}^${e}` : `${p}`)).join(" × ");

export const primeGcdLcmCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const mode = choice(o, "mode", ["primeCheck", "factorize", "gcdLcm", "primesUpTo", "divisors"] as const, "primeCheck");
  if (mode === "gcdLcm") {
    const xs = numbersIn(o, "numbers", "two or more whole numbers", 2, 20);
    const ints = xs.map((x) => {
      if (!x.isInteger() || x.lte(0) || x.gt(MAX_PRIME_N.toString())) {
        throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.eachNumberMustBeA", { MAX_PRIME_N: commas(MAX_PRIME_N) }));
      }
      return BigInt(x.toFixed(0));
    });
    const g = ints.reduce((a, b) => bgcd(a, b), 0n);
    const l = ints.reduce((a, b) => blcm(a, b), 1n);
    return { numbers: ints.join(", "), gcd: jsonInt(g), lcm: l.toString(), coprime: g === 1n };
  }
  if (mode === "primesUpTo") {
    const n = Number(intIn(o, "number", "the limit", 1_000_000n, 2n));
    const sieve = new Uint8Array(n + 1).fill(1);
    sieve[0] = 0;
    sieve[1] = 0;
    for (let i = 2; i * i <= n; i++) if (sieve[i]) for (let j = i * i; j <= n; j += i) sieve[j] = 0;
    const ps: number[] = [];
    for (let i = 2; i <= n; i++) if (sieve[i]) ps.push(i);
    const shown = ps.slice(0, 2000);
    return {
      upTo: n,
      primeCount: ps.length,
      largestPrime: ps[ps.length - 1],
      primes: shown.join(", ") + (ps.length > shown.length ? " …" : ""),
      shown: shown.length,
    };
  }
  if (mode === "divisors") {
    const n = intIn(o, "number", "the number", 10n ** 12n);
    const f = factorize(n);
    let divs = [1n];
    for (const [p, e] of f) {
      const next: bigint[] = [];
      for (const d of divs) for (let k = 0; k <= e; k++) next.push(d * p ** BigInt(k));
      divs = next;
    }
    divs.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return {
      number: jsonInt(n),
      divisorCount: divs.length,
      sumOfDivisors: jsonInt(divs.reduce((a, b) => a + b, 0n)),
      primeFactors: powerText(f) || "1",
      divisors: divs.slice(0, 2000).join(", ") + (divs.length > 2000 ? " …" : ""),
    };
  }
  const n = intIn(o, "number", "the number", MAX_PRIME_N, mode === "factorize" ? 1n : 0n);
  if (mode === "factorize") {
    const f = n > 1n ? factorize(n) : new Map<bigint, number>();
    return {
      number: jsonInt(n),
      isPrime: isPrime(n),
      primeFactors: powerText(f) || "1 has no prime factors",
      distinctPrimes: f.size,
      factorsTable: [...f.entries()].map(([p, e]) => ({ prime: jsonInt(p), power: e })),
    };
  }
  let nxt = n + 1n;
  while (!isPrime(nxt)) nxt += 1n;
  let prv = n - 1n;
  while (prv >= 2n && !isPrime(prv)) prv -= 1n;
  const prime = isPrime(n);
  const out: ReportData = { number: jsonInt(n), isPrime: prime, nextPrime: jsonInt(nxt), previousPrime: prv >= 2n ? jsonInt(prv) : "none" };
  if (n >= 2n && !prime) out.smallestFactor = jsonInt(factorize(n).keys().next().value as bigint);
  return out;
};

// ------------------------------------------------------------------------------------------------- quadratic
const cplx = (re: Dec, im: Dec) => `${plain(re, 8)} ${im.gte(0) ? "+" : "-"} ${plain(im.abs(), 8)}i`;

export const quadraticEquationSolver: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const a = need(dec(o, "a", { label: "a (the number with x²)" }), "a");
  const b = dec(o, "b", { label: "b", def: 0 }) ?? new D(0);
  const c = dec(o, "c", { label: "c", def: 0 }) ?? new D(0);
  if (a.isZero()) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.aCannotBe0With"));
  const disc = b.mul(b).sub(a.mul(c).mul(4));
  const vx = b.neg().div(a.mul(2));
  const vy = a.mul(vx).mul(vx).add(b.mul(vx)).add(c);
  let kind: string;
  let x1: string;
  let x2: string;
  if (disc.gt(0)) {
    const sq = disc.sqrt();
    const qv = b.gte(0) ? b.add(sq).neg().div(2) : b.sub(sq).neg().div(2);
    let r1 = qv.div(a);
    let r2 = !qv.isZero() ? c.div(qv) : b.neg().add(sq).div(a.mul(2));
    if (r2.lt(r1)) [r1, r2] = [r2, r1];
    [kind, x1, x2] = ["two different real roots", plain(r1, 10), plain(r2, 10)];
  } else if (disc.isZero()) {
    [kind, x1, x2] = ["one repeated real root", plain(vx, 10), plain(vx, 10)];
  } else {
    const im = disc.neg().sqrt().div(a.abs().mul(2));
    [kind, x1, x2] = ["two complex roots", cplx(vx, im), cplx(vx, im.neg())];
  }
  return {
    equation: `${plain(a)}x² + ${plain(b)}x + ${plain(c)} = 0`,
    discriminant: num(disc, 10),
    rootType: kind,
    x1,
    x2,
    vertexX: num(vx, 10),
    vertexY: num(vy, 10),
    axisOfSymmetry: `x = ${plain(vx, 10)}`,
    yIntercept: num(c),
    opens: a.gt(0) ? "upwards (minimum)" : "downwards (maximum)",
  };
};
