/* Generates strings that match a (practical subset of) regular expression with the seeded generator: literals, classes, groups, alternation, quantifiers. */
import type { Rng } from "./rng";
import { fail } from "./spec";

type Node =
  | { t: "lit"; c: string }
  | { t: "set"; chars: string[] }
  | { t: "seq"; items: Node[] }
  | { t: "alt"; options: Node[] }
  | { t: "rep"; node: Node; min: number; max: number };

const DIGITS = [..."0123456789"];
const WORD = [..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_"];
const SPACE = [" ", "\t"];
const PRINTABLE = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
const without = (all: string[], bad: string[]) => all.filter((c) => !bad.includes(c));

const escapeSet = (c: string): string[] | null =>
  c === "d"
    ? DIGITS
    : c === "w"
      ? WORD
      : c === "s"
        ? SPACE
        : c === "D"
          ? without(PRINTABLE, DIGITS)
          : c === "W"
            ? without(PRINTABLE, WORD)
            : c === "S"
              ? without(PRINTABLE, SPACE)
              : null;
const escapeChar = (c: string): string => (c === "n" ? "\n" : c === "t" ? "\t" : c === "r" ? "\r" : c);

class Parser {
  i = 0;
  constructor(readonly src: string) {}
  eof() {
    return this.i >= this.src.length;
  }
  alt(): Node {
    const opts: Node[] = [this.seq()];
    while (this.src[this.i] === "|") {
      this.i++;
      opts.push(this.seq());
    }
    return opts.length === 1 ? opts[0] : { t: "alt", options: opts };
  }
  seq(): Node {
    const items: Node[] = [];
    while (!this.eof() && this.src[this.i] !== "|" && this.src[this.i] !== ")") {
      const a = this.atom();
      if (a) items.push(this.quant(a));
    }
    return { t: "seq", items };
  }
  quant(node: Node): Node {
    const c = this.src[this.i];
    let min = -1;
    let max = -1;
    if (c === "*") [min, max] = [0, 8];
    else if (c === "+") [min, max] = [1, 8];
    else if (c === "?") [min, max] = [0, 1];
    else if (c === "{") {
      const m = /^\{(\d+)(?:(,)(\d*))?\}/.exec(this.src.slice(this.i));
      if (!m) return node;
      min = +m[1];
      max = m[2] ? (m[3] === "" ? min + 8 : +m[3]) : min;
      this.i += m[0].length - 1;
    } else return node;
    this.i++;
    if (this.src[this.i] === "?") this.i++;
    if (max < min || max > 1000) fail("invalidPattern", { detail: "{}" });
    return this.quant({ t: "rep", node, min, max });
  }
  atom(): Node | null {
    const c = this.src[this.i++];
    if (c === "^" || c === "$") return null;
    if (c === "(") {
      if (this.src.startsWith("?:", this.i)) this.i += 2;
      const n = this.alt();
      if (this.src[this.i] !== ")") fail("invalidPattern", { detail: "(" });
      this.i++;
      return n;
    }
    if (c === "[") return this.cls();
    if (c === ".") return { t: "set", chars: PRINTABLE };
    if (c === "\\") {
      const e = this.src[this.i++];
      if (e === undefined) fail("invalidPattern", { detail: "\\" });
      const s = escapeSet(e);
      return s ? { t: "set", chars: s } : { t: "lit", c: escapeChar(e) };
    }
    return { t: "lit", c };
  }
  cls(): Node {
    let neg = false;
    if (this.src[this.i] === "^") {
      neg = true;
      this.i++;
    }
    const chars: string[] = [];
    let first = true;
    while (!this.eof() && (this.src[this.i] !== "]" || first)) {
      first = false;
      let c = this.src[this.i++];
      if (c === "\\") {
        const e = this.src[this.i++];
        const s = escapeSet(e);
        if (s) {
          chars.push(...s);
          continue;
        }
        c = escapeChar(e);
      }
      if (this.src[this.i] === "-" && this.src[this.i + 1] !== "]" && this.i + 1 < this.src.length) {
        this.i++;
        let end = this.src[this.i++];
        if (end === "\\") end = escapeChar(this.src[this.i++]);
        if (end.codePointAt(0)! < c.codePointAt(0)!) fail("invalidPattern", { detail: "[]" });
        for (let k = c.codePointAt(0)!; k <= end.codePointAt(0)!; k++) chars.push(String.fromCodePoint(k));
      } else chars.push(c);
    }
    if (this.src[this.i] !== "]") fail("invalidPattern", { detail: "[" });
    this.i++;
    const set = neg ? without(PRINTABLE, chars) : chars;
    if (!set.length) fail("invalidPattern", { detail: "[]" });
    return { t: "set", chars: [...new Set(set)] };
  }
}

function gen(n: Node, r: Rng): string {
  switch (n.t) {
    case "lit":
      return n.c;
    case "set":
      return r.pick(n.chars);
    case "seq":
      return n.items.map((x) => gen(x, r)).join("");
    case "alt":
      return gen(r.pick(n.options), r);
    case "rep": {
      const k = r.int(n.min, n.max);
      let s = "";
      for (let i = 0; i < k; i++) s += gen(n.node, r);
      return s;
    }
  }
}

/** Compiles a pattern once; the returned function draws one matching string per call. */
export function regexGenerator(pattern: string): (r: Rng) => string {
  if (pattern.length > 2000) fail("invalidPattern", { detail: "length" });
  const p = new Parser(pattern);
  const ast = p.alt();
  if (!p.eof()) fail("invalidPattern", { detail: ")" });
  return (r) => gen(ast, r);
}

/** DSL used by the pattern tools: 9 digit, A upper, a lower, X upper-alnum, x lower-alnum, h/H hex, * any alnum, \\ escapes. */
export function patternGenerator(pattern: string): (r: Rng) => string {
  const sets: Record<string, string> = {
    "9": "0123456789",
    A: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    a: "abcdefghijklmnopqrstuvwxyz",
    X: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
    x: "abcdefghijklmnopqrstuvwxyz0123456789",
    h: "0123456789abcdef",
    H: "0123456789ABCDEF",
    "*": "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
  };
  const parts: (string | string[])[] = [];
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\" && i + 1 < pattern.length) parts.push(pattern[++i]);
    else parts.push(sets[c] ? [...sets[c]] : c);
  }
  return (r) => parts.map((p) => (typeof p === "string" ? p : r.pick(p))).join("");
}
