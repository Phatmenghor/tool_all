/* Allow-list maths evaluator for the scientific calculator (port of calc_math.safe_eval).
 * The text is tokenised and parsed by our own recursive-descent parser into a tiny AST; nothing is ever passed to
 * eval()/Function(). Only numbers, + - * / // % ** (and ^), brackets, pi/e/tau and the listed functions exist.
 * Python semantics are kept: whole numbers are exact BigInts ("int"), everything else is a double ("float"). */
import { ClientToolError } from "../shared/report";
import { D, HALF_EVEN } from "../shared/decimal";
import { babs, bfloordiv, bgcd, bmod } from "../shared/fraction";
import { runtimeT } from "@/i18n/runtime";

export type Val = bigint | number;

const MAX_EXPR_LEN = 500;
const MAX_DEPTH = 40;
const MAX_NODES = 250;
const MAX_BITS = 14_000;
const MAX_FLOAT_EXP = 10_000;
const MAX_FACT = 1_500;

const CONST: Record<string, number> = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };

const bad = (msg: string) => new ClientToolError("INVALID_EXPRESSION", msg);
const big = () => new ClientToolError("NUMBER_TOO_LARGE", runtimeT("engineErrors.calc.theResultIsTooLarge"));
const divZero = (msg = runtimeT("engineErrors.calc.divisionByZero")) => new ClientToolError("DIVISION_BY_ZERO", msg);
/** Raised by a function when Python would raise ValueError (the caller turns it into a friendly message). */
class DomainError extends Error {}

const isInt = (v: Val): v is bigint => typeof v === "bigint";
const bitLength = (v: bigint) => (v === 0n ? 0 : babs(v).toString(2).length);

/** Python `float(x)`; an int too large for a double is an OverflowError there. */
function toF(v: Val): number {
  if (typeof v === "number") return v;
  const n = Number(v);
  if (!Number.isFinite(n)) throw big();
  return n;
}

function guard(v: Val): Val {
  if (isInt(v)) {
    if (bitLength(v) > MAX_BITS) throw big();
    return v;
  }
  if (Number.isNaN(v)) throw new DomainError();
  if (!Number.isFinite(v)) throw big();
  return v;
}

function pow(a: Val, b: Val): Val {
  if (isInt(a) && isInt(b) && b >= 0n) {
    if (a === 0n || a === 1n || a === -1n) return a ** b;
    if (b * BigInt(Math.max(1, bitLength(a))) > BigInt(MAX_BITS)) throw big();
    return a ** b;
  }
  if ((isInt(b) ? babs(b) : Math.abs(b)) > MAX_FLOAT_EXP) throw big();
  if ((isInt(a) ? a === 0n : a === 0) && (isInt(b) ? b < 0n : b < 0)) {
    throw divZero(runtimeT("engineErrors.calc.0CannotBeRaisedTo"));
  }
  const r = toF(a) ** toF(b);
  if (Number.isNaN(r)) throw bad(runtimeT("engineErrors.calc.aNegativeNumberRaisedTo"));
  if (!Number.isFinite(r)) throw big();
  return r;
}

function intArg(x: Val, name: string): bigint {
  if (isInt(x)) return x;
  if (!Number.isInteger(x)) throw bad(runtimeT("engineErrors.calc.needsWholeNumbers", { name }));
  return BigInt(x);
}

function factorial(x: Val): bigint {
  const n = intArg(x, "factorial");
  if (n < 0n) throw bad(runtimeT("engineErrors.calc.factorialNeedsANumberThat"));
  if (n > BigInt(MAX_FACT)) throw big();
  let r = 1n;
  for (let i = 2n; i <= n; i++) r *= i;
  return r;
}

function comb(nv: Val, kv: Val): bigint {
  const n = intArg(nv, "comb");
  const k = intArg(kv, "comb");
  if (n < 0n || k < 0n) throw bad(runtimeT("engineErrors.calc.combNKNeedsWhole"));
  if (n > 5000n) throw big();
  if (k > n) return 0n;
  const kk = k < n - k ? k : n - k;
  let r = 1n;
  for (let i = 1n; i <= kk; i++) r = (r * (n - kk + i)) / i;
  return r;
}

function perm(nv: Val, kv: Val): bigint {
  const n = intArg(nv, "perm");
  const k = intArg(kv, "perm");
  if (n < 0n || k < 0n) throw bad(runtimeT("engineErrors.calc.permNKNeedsWhole"));
  if (n > 2000n) throw big();
  if (k > n) return 0n;
  let r = 1n;
  for (let i = n - k + 1n; i <= n; i++) r *= i;
  return r;
}

/** Natural log that also works for whole numbers far beyond the double range (Python's math.log does). */
function ln(x: Val): number {
  if (isInt(x)) {
    const n = Number(x);
    if (Number.isFinite(n)) return Math.log(n);
    const s = x.toString();
    return Math.log(Number(`0.${s.slice(0, 17)}`)) + s.length * Math.LN10;
  }
  return Math.log(x);
}

function log(x: Val, base?: Val): number {
  if (x <= 0) throw bad(runtimeT("engineErrors.calc.aLogarithmNeedsANumber"));
  if (base === undefined) return ln(x);
  if (base <= 0 || base === 1 || base === 1n) throw bad(runtimeT("engineErrors.calc.aLogarithmBaseMustBe"));
  return ln(x) / ln(base);
}

/** Python `round()`: half-even on the double's exact binary value. */
function roundFloat(x: number, nd: number): number {
  const exact = new D(x.toPrecision(100));
  if (nd >= 0) return exact.toDecimalPlaces(nd, HALF_EVEN).toNumber();
  return exact.toNearest(new D(10).pow(-nd), HALF_EVEN).toNumber();
}

function round(x: Val, ndv?: Val): Val {
  const nd = ndv === undefined ? 0n : intArg(ndv, "round");
  if (nd < -15n || nd > 15n) throw bad(runtimeT("engineErrors.calc.roundXDigitsNeedsDigits"));
  if (nd === 0n) return isInt(x) ? x : BigInt(roundFloat(x, 0));
  if (isInt(x)) {
    if (nd > 0n) return x;
    const q = 10n ** -nd;
    const lo = bfloordiv(x, q) * q;
    const rem = x - lo;
    if (rem * 2n > q || (rem * 2n === q && (lo / q) % 2n !== 0n)) return lo + q;
    return lo;
  }
  return roundFloat(x, Number(nd));
}

const sqrt = (x: Val) => {
  if (x < 0) throw bad(runtimeT("engineErrors.calc.theSquareRootOfA"));
  return Math.sqrt(toF(x));
};

type Fn = [(...a: Val[]) => Val, number, number];

function functions(angle: "deg" | "rad"): Record<string, Fn> {
  const deg = angle === "deg";
  const tr = (x: Val) => (deg ? (toF(x) * Math.PI) / 180 : toF(x));
  const fr = (x: number) => (deg ? (x * 180) / Math.PI : x);
  const dom = (f: (x: number) => number, lo: number, hi: number, nm: string) => (x: Val) => {
    if (!(lo <= x && x <= hi)) throw bad(runtimeT("engineErrors.calc.needsANumberBetweenAnd", { nm, lo, hi }));
    return fr(f(toF(x)));
  };
  const capped = (f: (x: number) => number, ok: (x: number) => boolean) => (x: Val) => {
    const v = toF(x);
    if (!ok(v)) throw big();
    return f(v);
  };
  const floorish = (f: (x: number) => number) => (x: Val) => (isInt(x) ? x : BigInt(f(x)));
  const gcd = (a: Val, b: Val) => bgcd(intArg(a, "gcd"), intArg(b, "gcd"));
  const lcm = (a: Val, b: Val) => {
    const x = intArg(a, "lcm");
    const y = intArg(b, "lcm");
    return x === 0n || y === 0n ? 0n : babs(x * y) / bgcd(x, y);
  };
  const pick =
    (better: (a: Val, b: Val) => boolean) =>
    (...xs: Val[]) =>
      xs.reduce((m, v) => (better(v, m) ? v : m));
  return {
    sin: [(x) => Math.sin(tr(x)), 1, 1],
    cos: [(x) => Math.cos(tr(x)), 1, 1],
    tan: [(x) => Math.tan(tr(x)), 1, 1],
    asin: [dom(Math.asin, -1, 1, "asin"), 1, 1],
    acos: [dom(Math.acos, -1, 1, "acos"), 1, 1],
    atan: [(x) => fr(Math.atan(toF(x))), 1, 1],
    sinh: [capped(Math.sinh, (v) => Math.abs(v) < 700), 1, 1],
    cosh: [capped(Math.cosh, (v) => Math.abs(v) < 700), 1, 1],
    tanh: [(x) => Math.tanh(toF(x)), 1, 1],
    sqrt: [sqrt, 1, 1],
    cbrt: [(x) => Math.sign(toF(x)) * Math.abs(toF(x)) ** (1 / 3), 1, 1],
    exp: [capped(Math.exp, (v) => v < 700), 1, 1],
    ln: [(x) => log(x), 1, 1],
    log: [(x, b) => log(x, b), 1, 2],
    log10: [(x) => log(x, 10n), 1, 1],
    log2: [(x) => log(x, 2n), 1, 1],
    abs: [(x) => (isInt(x) ? babs(x) : Math.abs(x)), 1, 1],
    floor: [floorish(Math.floor), 1, 1],
    ceil: [floorish(Math.ceil), 1, 1],
    round: [round, 1, 2],
    trunc: [floorish(Math.trunc), 1, 1],
    sign: [(x) => (x > 0 ? 1n : x < 0 ? -1n : 0n), 1, 1],
    fact: [factorial, 1, 1],
    factorial: [factorial, 1, 1],
    comb: [comb, 2, 2],
    perm: [perm, 2, 2],
    gcd: [gcd, 2, 2],
    lcm: [lcm, 2, 2],
    pow: [pow, 2, 2],
    min: [pick((a, b) => a < b), 2, 8],
    max: [pick((a, b) => a > b), 2, 8],
    hypot: [(a, b) => Math.hypot(toF(a), toF(b)), 2, 2],
    radians: [(x) => (toF(x) * Math.PI) / 180, 1, 1],
    degrees: [(x) => (toF(x) * 180) / Math.PI, 1, 1],
  };
}

// ---------------------------------------------------------------------------------------------------- parser
type Node =
  | { t: "num"; v: Val }
  | { t: "name"; id: string }
  | { t: "unary"; op: "+" | "-"; a: Node }
  | { t: "bin"; op: string; a: Node; b: Node }
  | { t: "call"; fn: string; args: Node[] };

type Tok = { k: "num" | "name" | "op"; s: string };

const syntax = () => bad(runtimeT("engineErrors.calc.thatIsNotAValid"));

function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  const re =
    /\s+|(0[xX][0-9a-fA-F_]+|0[oO][0-7_]+|0[bB][01_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?)|([A-Za-z_][A-Za-z0-9_]*)|(\*\*|\/\/|[-+*/%(),])/y;
  let i = 0;
  while (i < s.length) {
    re.lastIndex = i;
    const m = re.exec(s);
    if (!m) throw syntax();
    i = re.lastIndex;
    if (m[1] !== undefined) out.push({ k: "num", s: m[1] });
    else if (m[2] !== undefined) out.push({ k: "name", s: m[2] });
    else if (m[3] !== undefined) out.push({ k: "op", s: m[3] });
  }
  // a number glued to a name ("2pi", "3e") is an invalid literal in Python
  for (let k = 1; k < out.length; k++) if (out[k - 1].k === "num" && out[k].k === "name") throw syntax();
  return out;
}

function literal(s: string): Val {
  if (/__|_$|_\.|\._|_[eE]|[eE]_/.test(s)) throw syntax();
  const clean = s.replace(/_/g, "");
  if (/^0[xXoObB]/.test(clean)) return BigInt(clean);
  if (/[.eE]/.test(clean)) return Number(clean);
  if (/^0+[1-9]/.test(clean)) throw syntax(); // leading zeros are not allowed in Python integers
  return BigInt(clean);
}

function parse(tokens: Tok[]): Node {
  let p = 0;
  const peek = () => tokens[p];
  const isOp = (...ops: string[]) => peek()?.k === "op" && ops.includes(peek().s);
  const expect = (op: string) => {
    if (!isOp(op)) throw syntax();
    p++;
  };
  const sum = (): Node => {
    let a = term();
    while (isOp("+", "-")) {
      const op = tokens[p++].s;
      a = { t: "bin", op, a, b: term() };
    }
    return a;
  };
  const term = (): Node => {
    let a = factor();
    while (isOp("*", "/", "//", "%")) {
      const op = tokens[p++].s;
      a = { t: "bin", op, a, b: factor() };
    }
    return a;
  };
  const factor = (): Node => {
    if (isOp("+", "-")) {
      const op = tokens[p++].s as "+" | "-";
      return { t: "unary", op, a: factor() };
    }
    return power();
  };
  const power = (): Node => {
    const a = primary();
    if (isOp("**")) {
      p++;
      return { t: "bin", op: "**", a, b: factor() };
    }
    return a;
  };
  const primary = (): Node => {
    const tk = peek();
    if (!tk) throw syntax();
    if (tk.k === "num") {
      p++;
      return { t: "num", v: literal(tk.s) };
    }
    if (tk.k === "name") {
      p++;
      if (isOp("(")) {
        p++;
        const args: Node[] = [];
        if (!isOp(")")) {
          args.push(sum());
          while (isOp(",")) {
            p++;
            if (isOp(")")) break; // Python allows a trailing comma
            args.push(sum());
          }
        }
        expect(")");
        return { t: "call", fn: tk.s, args };
      }
      return { t: "name", id: tk.s };
    }
    if (isOp("(")) {
      p++;
      const e = sum();
      expect(")");
      return e;
    }
    throw syntax();
  };
  const root = sum();
  if (p !== tokens.length) throw syntax();
  return root;
}

function walk(node: Node, fns: Record<string, Fn>, depth: number, counter: { n: number }): Val {
  counter.n += 1;
  if (counter.n > MAX_NODES) throw bad(runtimeT("engineErrors.calc.theExpressionIsTooComplicated", { MAX_NODES }));
  if (depth > MAX_DEPTH) throw bad(runtimeT("engineErrors.calc.theExpressionIsNestedToo", { MAX_DEPTH }));
  switch (node.t) {
    case "num":
      return guard(node.v);
    case "name":
      if (node.id in CONST) return CONST[node.id];
      throw bad(runtimeT("engineErrors.calc.isNotAllowedYouCan", { id: node.id }));
    case "unary": {
      const v = walk(node.a, fns, depth + 1, counter);
      return guard(node.op === "-" ? (isInt(v) ? -v : -v) : v);
    }
    case "bin": {
      const a = walk(node.a, fns, depth + 1, counter);
      const b = walk(node.b, fns, depth + 1, counter);
      return guard(binary(node.op, a, b));
    }
    case "call": {
      const spec = fns[node.fn];
      if (!spec) throw bad(runtimeT("engineErrors.calc.onlyTheListedMathsFunctions"));
      const [f, lo, hi] = spec;
      if (node.args.length < lo || node.args.length > hi) {
        throw bad(
          runtimeT("engineErrors.calc.needsNumbers", {
            fn: node.fn,
            count: lo === hi ? lo : runtimeT("engineErrors.calc.rangeLoToHi", { lo, hi }),
          }),
        );
      }
      const args = node.args.map((a) => walk(a, fns, depth + 1, counter));
      try {
        return guard(f(...args));
      } catch (e) {
        if (e instanceof DomainError) throw bad(runtimeT("engineErrors.calc.cannotBeCalculatedForThat", { fn: node.fn }));
        throw e;
      }
    }
  }
}

function binary(op: string, a: Val, b: Val): Val {
  const zero = isInt(b) ? b === 0n : b === 0;
  if (op === "**") return pow(a, b);
  if ((op === "/" || op === "//" || op === "%") && zero) throw divZero(runtimeT("engineErrors.calc.divisionByZeroTheDivisor"));
  if (isInt(a) && isInt(b)) {
    switch (op) {
      case "+":
        return a + b;
      case "-":
        return a - b;
      case "*":
        return a * b;
      case "/":
        return new D(a.toString()).div(b.toString()).toNumber();
      case "//":
        return bfloordiv(a, b);
      case "%":
        return bmod(a, b);
    }
  }
  const x = toF(a);
  const y = toF(b);
  switch (op) {
    case "+":
      return x + y;
    case "-":
      return x - y;
    case "*":
      return x * y;
    case "/":
      return x / y;
    case "//":
      return Math.floor(x / y);
    case "%": {
      let r = x % y;
      if (r !== 0 && r < 0 !== y < 0) r += y;
      return r;
    }
  }
  throw syntax();
}

/** Evaluate `expr` with the allow-list evaluator. */
export function safeEval(expr: string, angle: "deg" | "rad" = "deg"): Val {
  let s = expr.trim();
  if (!s) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.calc.pleaseTypeAnExpressionFor"));
  if (s.length > MAX_EXPR_LEN) throw bad(runtimeT("engineErrors.calc.theExpressionIsTooLong", { MAX_EXPR_LEN }));
  s = s.replace(/\^/g, "**").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  if (s.includes("__") || /[[\]{}'"`;:\\@#$&|~=<>!]/.test(s)) throw bad(runtimeT("engineErrors.calc.thatExpressionContainsCharactersThat"));
  const tree = parse(tokenize(s));
  // the Python walker counts the root `Expression` node too
  return walk(tree, functions(angle), 1, { n: 1 });
}

/** Python `f"{v:.12g}"`. */
export function formatG(v: number, sig = 12): string {
  const [mant, expS] = v.toExponential(sig - 1).split("e");
  const exp = Number(expS);
  if (exp < -4 || exp >= sig) {
    const m = mant.includes(".") ? mant.replace(/0+$/, "").replace(/\.$/, "") : mant;
    return `${m}e${exp < 0 ? "-" : "+"}${String(Math.abs(exp)).padStart(2, "0")}`;
  }
  const fixed = v.toFixed(Math.max(0, sig - 1 - exp));
  return fixed.includes(".") ? fixed.replace(/0+$/, "").replace(/\.$/, "") : fixed;
}

/** `_show`: how the scientific calculator prints an answer. */
export function show(v: Val): string {
  if (isInt(v)) {
    const s = babs(v).toString();
    if (s.length <= 60) return v.toString();
    return `${v < 0n ? "-" : ""}${s[0]}.${s.slice(1, 13)}e+${s.length - 1}`;
  }
  if (Math.abs(v) < 1e-12) return "0";
  return formatG(v, 12);
}

export const isWhole = (v: Val) => isInt(v) || Number.isInteger(v);
