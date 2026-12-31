/* A safe regex-subset string generator. The pattern is parsed by hand into a tree and strings are built from that tree, so a user pattern is
 * never run through RegExp, never backtracks, and its work is bounded before the first string is made. */
import { randomInt } from "./bytes";
import { fail } from "./errors";
import { isUnsafeCodePoint } from "./random";

type Range = [number, number];
type Node =
  | { t: "lit"; s: string }
  | { t: "set"; r: Range[]; n: number }
  | { t: "seq"; k: Node[] }
  | { t: "alt"; k: Node[] }
  | { t: "rep"; k: Node; lo: number; hi: number };

export const REGEX_LIMITS = { pattern: 500, nodes: 400, depth: 20, repeat: 256, length: 4096, visits: 20_000 } as const;

const PRINTABLE: Range[] = [[0x21, 0x7e]];
const DIGIT: Range[] = [[48, 57]];
const WORD: Range[] = [
  [48, 57],
  [65, 90],
  [95, 95],
  [97, 122],
];
/** Never produced: controls, line separators, surrogates. */
const BANNED: Range[] = [
  [0, 0x1f],
  [0x7f, 0x9f],
  [0x2028, 0x2029],
  [0xd800, 0xdfff],
];

function merge(r: Range[]): Range[] {
  const sorted = r.map((x) => [...x] as Range).sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const x of sorted) {
    const last = out[out.length - 1];
    if (last && x[0] <= last[1] + 1) last[1] = Math.max(last[1], x[1]);
    else out.push(x);
  }
  return out;
}

function subtract(a: Range[], b: Range[]): Range[] {
  const cut = merge(b);
  const out: Range[] = [];
  for (const [from, hi] of merge(a)) {
    let lo = from;
    for (const [bl, bh] of cut) {
      if (bh < lo || bl > hi) continue;
      if (bl > lo) out.push([lo, bl - 1]);
      lo = bh + 1;
      if (lo > hi) break;
    }
    if (lo <= hi) out.push([lo, hi]);
  }
  return out;
}

class Parser {
  private i = 0;
  private nodes = 0;

  constructor(
    private readonly s: string[],
    private readonly cap: number,
  ) {}

  parse(): Node {
    const tree = this.alt(0);
    if (this.i < this.s.length) fail("invalidPattern");
    return tree;
  }

  private node<T extends Node>(n: T): T {
    this.nodes += 1;
    if (this.nodes > REGEX_LIMITS.nodes) fail("patternTooLarge");
    return n;
  }

  private alt(depth: number): Node {
    const branches = [this.seq(depth)];
    while (this.s[this.i] === "|") {
      this.i += 1;
      branches.push(this.seq(depth));
    }
    return branches.length === 1 ? branches[0] : this.node({ t: "alt", k: branches });
  }

  private seq(depth: number): Node {
    const kids: Node[] = [];
    while (this.i < this.s.length) {
      const c = this.s[this.i];
      if (c === "|" || c === ")") break;
      if (depth === 0 && c === "^" && this.i === 0) this.i += 1;
      else if (depth === 0 && c === "$" && this.i === this.s.length - 1) this.i += 1;
      else kids.push(this.quantified(this.atom(depth)));
    }
    return kids.length === 1 ? kids[0] : this.node({ t: "seq", k: kids });
  }

  private atom(depth: number): Node {
    const c = this.s[this.i];
    this.i += 1;
    switch (c) {
      case "(": {
        if (depth >= REGEX_LIMITS.depth) fail("patternTooLarge");
        if (this.s[this.i] === "?") {
          if (this.s[this.i + 1] !== ":") fail("invalidPattern");
          this.i += 2;
        }
        const inner = this.alt(depth + 1);
        if (this.s[this.i] !== ")") fail("invalidPattern");
        this.i += 1;
        return inner;
      }
      case "[":
        return this.klass();
      case ".":
        return this.set(PRINTABLE);
      case "\\": {
        const e = this.s[this.i];
        this.i += 1;
        if (e === undefined) fail("invalidPattern");
        if (e === "d") return this.set(DIGIT);
        if (e === "w") return this.set(WORD);
        return this.lit(e, true);
      }
      case "*":
      case "+":
      case "?":
      case "{":
      case "^":
      case "$":
        return fail("invalidPattern");
      default:
        return this.lit(c, false);
    }
  }

  private lit(c: string, escaped: boolean): Node {
    if (escaped && /[A-Za-z0-9]/.test(c)) fail("invalidPattern");
    if (isUnsafeCodePoint(c.codePointAt(0)!)) fail("invalidPattern");
    return this.node({ t: "lit", s: c });
  }

  private set(r: Range[]): Node {
    const ranges = subtract(r, BANNED);
    const n = ranges.reduce((a, [lo, hi]) => a + hi - lo + 1, 0);
    if (n === 0) fail("invalidPattern");
    return this.node({ t: "set", r: ranges, n });
  }

  /** One class member: a code point, or ranges for \d and \w. */
  private member(c: string | undefined): number | Range[] {
    if (c === undefined) return fail("invalidPattern");
    if (c === "\\") {
      const e = this.s[this.i];
      this.i += 1;
      if (e === undefined) fail("invalidPattern");
      if (e === "d") return DIGIT;
      if (e === "w") return WORD;
      if (/[A-Za-z0-9]/.test(e)) fail("invalidPattern");
      return this.point(e);
    }
    return this.point(c);
  }

  private point(c: string): number {
    const cp = c.codePointAt(0)!;
    if (isUnsafeCodePoint(cp)) fail("invalidPattern");
    return cp;
  }

  private klass(): Node {
    const negate = this.s[this.i] === "^";
    if (negate) this.i += 1;
    const acc: Range[] = [];
    for (let first = true; ; first = false) {
      const c = this.s[this.i];
      this.i += 1;
      if (c === undefined) fail("invalidPattern");
      if (c === "]") {
        if (first) fail("invalidPattern");
        break;
      }
      const a = this.member(c);
      if (typeof a !== "number") {
        acc.push(...a);
      } else if (this.s[this.i] === "-" && this.s[this.i + 1] !== undefined && this.s[this.i + 1] !== "]") {
        this.i += 1;
        const d = this.s[this.i];
        this.i += 1;
        const b = this.member(d);
        if (typeof b !== "number" || b < a) fail("invalidPattern");
        acc.push([a, b]);
      } else acc.push([a, a]);
    }
    return this.set(negate ? subtract(PRINTABLE, acc) : acc);
  }

  private num(): number {
    let digits = "";
    while (/[0-9]/.test(this.s[this.i] ?? "") && digits.length < 4) {
      digits += this.s[this.i];
      this.i += 1;
    }
    if (digits === "") fail("invalidPattern");
    return Number(digits);
  }

  private quantified(k: Node): Node {
    const c = this.s[this.i];
    let lo: number;
    let hi: number;
    if (c === "?") [lo, hi] = [0, 1];
    else if (c === "*") [lo, hi] = [0, this.cap];
    else if (c === "+") [lo, hi] = [1, this.cap];
    else if (c === "{") {
      this.i += 1;
      lo = this.num();
      if (this.s[this.i] === ",") {
        this.i += 1;
        hi = this.s[this.i] === "}" ? Math.min(lo + this.cap, REGEX_LIMITS.repeat) : this.num();
      } else hi = lo;
      if (this.s[this.i] !== "}") fail("invalidPattern");
      if (hi < lo || hi > REGEX_LIMITS.repeat) fail("invalidPattern");
    } else return k;
    this.i += 1;
    // Lazy and possessive quantifiers make no sense for generation and are refused.
    if (this.s[this.i] === "?" || this.s[this.i] === "+") fail("invalidPattern");
    return this.node({ t: "rep", k, lo, hi });
  }
}

interface Metrics {
  len: number;
  visits: number;
  bits: number;
}
const SAT = 1e9;
const lse2 = (xs: number[]) => {
  const m = Math.max(...xs);
  return m + Math.log2(xs.reduce((a, x) => a + 2 ** (x - m), 0));
};

function measure(n: Node): Metrics {
  switch (n.t) {
    case "lit":
      return { len: 1, visits: 1, bits: 0 };
    case "set":
      return { len: 1, visits: 1, bits: Math.log2(n.n) };
    case "seq": {
      const ms = n.k.map(measure);
      return {
        len: Math.min(
          SAT,
          ms.reduce((a, m) => a + m.len, 0),
        ),
        visits: Math.min(SAT, 1 + ms.reduce((a, m) => a + m.visits, 0)),
        bits: ms.reduce((a, m) => a + m.bits, 0),
      };
    }
    case "alt": {
      const ms = n.k.map(measure);
      return {
        len: Math.max(...ms.map((m) => m.len)),
        visits: 1 + Math.max(...ms.map((m) => m.visits)),
        bits: lse2(ms.map((m) => m.bits)),
      };
    }
    case "rep": {
      const m = measure(n.k);
      const terms: number[] = [];
      for (let c = n.lo; c <= n.hi; c += 1) terms.push(c * m.bits);
      return { len: Math.min(SAT, n.hi * m.len), visits: Math.min(SAT, 1 + n.hi * m.visits), bits: lse2(terms) };
    }
  }
}

function build(n: Node, out: string[]): void {
  switch (n.t) {
    case "lit":
      out.push(n.s);
      return;
    case "set": {
      let k = randomInt(n.n);
      for (const [lo, hi] of n.r) {
        const size = hi - lo + 1;
        if (k < size) {
          out.push(String.fromCodePoint(lo + k));
          return;
        }
        k -= size;
      }
      return;
    }
    case "seq":
      for (const c of n.k) build(c, out);
      return;
    case "alt":
      build(n.k[randomInt(n.k.length)], out);
      return;
    case "rep": {
      const times = n.lo + randomInt(n.hi - n.lo + 1);
      for (let i = 0; i < times; i += 1) build(n.k, out);
    }
  }
}

export interface CompiledRegex {
  generate(): string;
  /** Longest possible result in characters. */
  maxLength: number;
  /** Worst-case work units per generated string. */
  visits: number;
  /** log2 of the number of distinct strings (an upper bound: overlapping branches are counted twice). */
  bits: number;
}

/** Compiles the supported subset: literals, `.`, classes (ranges, negation, \d \w), groups, `|`, `? * + {n} {n,} {n,m}`; `*` and `+` stop at `unboundedCap`. */
export function compileRegex(source: string, unboundedCap = 8): CompiledRegex {
  if (source === "") fail("invalidPattern");
  if (source.length > REGEX_LIMITS.pattern) fail("patternTooLarge");
  const tree = new Parser([...source], Math.min(Math.max(unboundedCap, 1), 64)).parse();
  const m = measure(tree);
  if (m.len > REGEX_LIMITS.length || m.visits > REGEX_LIMITS.visits) fail("patternTooLarge");
  if (m.len === 0) fail("invalidPattern");
  return {
    maxLength: m.len,
    visits: m.visits,
    bits: m.bits,
    generate() {
      const out: string[] = [];
      build(tree, out);
      return out.join("");
    },
  };
}
